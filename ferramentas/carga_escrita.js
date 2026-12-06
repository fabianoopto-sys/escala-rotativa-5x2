'use strict';
// Teste local de CONCORRÊNCIA COM ESCRITAS (RC1 §10). Somente dados fictícios, em pasta temporária; nunca toca plataforma/dados.
// Uso: node ferramentas/carga_escrita.js [paralelismo=20]
// Cenários disparados em paralelo contra o servidor real (HTTP): logins, cadastro (inclusive homônimos simultâneos), certificados
// (numeração), provas completas no quiosque, fechamento do IEM repetido, agendamentos com o mesmo horário, importação da escala
// repetida, backups simultâneos e relatórios lidos durante as escritas. Mede duração, operações, latência, erros, bloqueios do
// banco, duplicidades e recursos do processo; confere a integridade ao final. Código de saída 1 se alguma verificação falhar.
const os = require('node:os'), fs = require('node:fs'), path = require('node:path');
const { iniciar } = require('../plataforma/servidor');
const { SENHAS_DEMO } = require('../plataforma/seed/demo');
const D = require('../plataforma/src/util/datas');

const N = Number(process.argv[2]) || 20;
const pct = (a, p) => (a.length ? +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1) : null);

async function executar({ paralelismo = N, log = console.log } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm_carga_escrita_'));
  const app = await iniciar({ porta: 0, arquivoBanco: path.join(dir, 'demonstracao.db'), demo: true, agendador: false, silencioso: true });
  const base = `http://127.0.0.1:${app.porta}`, db = () => app.db;
  const cliente = () => {
    const c = { cookie: '', csrf: '' };
    c.req = async (m, u, corpo) => {
      const r = await fetch(base + u, { method: m, headers: { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
      const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
      const tipo = r.headers.get('content-type') || ''; return { status: r.status, dados: tipo.includes('json') ? await r.json() : await r.text() };
    };
    c.entrar = async (l, s) => { const r = await c.req('POST', '/api/login', { login: l, senha: s }); if (r.status === 200) c.csrf = r.dados.csrf; return r; };
    return c;
  };
  const cenarios = [], uso0 = process.resourceUsage(), t00 = Date.now();
  let memMax = process.memoryUsage().rss;
  const amostra = setInterval(() => { memMax = Math.max(memMax, process.memoryUsage().rss); }, 50);
  // Executa `ops` funções em paralelo e registra as métricas do cenário.
  async function cenario(nome, ops, verificar) {
    const lat = [], erros = {}; let bloqueios = 0;
    const t0 = Date.now();
    const res = await Promise.all(ops.map(async f => {
      const a = performance.now(); let r;
      try { r = await f(); } catch (e) { r = { status: 0, dados: String(e.message) }; }
      lat.push(performance.now() - a);
      if (r.status >= 400 || r.status === 0) { const k = `${r.status}`; erros[k] = (erros[k] || 0) + 1; if (/locked|busy/i.test(JSON.stringify(r.dados))) bloqueios++; }
      return r;
    }));
    lat.sort((x, y) => x - y);
    const v = verificar(res);
    const item = { cenario: nome, operacoes: ops.length, duracaoMs: Date.now() - t0, p50: pct(lat, 0.5), p95: pct(lat, 0.95), max: pct(lat, 1), respostas: erros, bloqueiosBanco: bloqueios, ...v };
    cenarios.push(item); log(`${v.ok ? '✔' : '✖'} ${nome}: ${ops.length} op. em ${item.duracaoMs} ms (p95 ${item.p95} ms) ${v.nota || ''}`);
    return res;
  }
  const loja = n => db().prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(n).id;
  const vend = db().prepare("SELECT id FROM funcoes WHERE nome = 'Vendedor'").get().id;
  const adm = cliente(), ger = cliente(); await adm.entrar('admin', SENHAS_DEMO.admin); await ger.entrar('gerente1', SENHAS_DEMO.gerente1);
  try {
    // 1. Logins simultâneos (todos os perfis de demonstração).
    const logins = Object.entries(SENHAS_DEMO);
    await cenario('logins simultâneos', Array.from({ length: paralelismo * 2 }, (_, k) => () => cliente().entrar(...logins[k % logins.length])),
      r => ({ ok: r.every(x => x.status === 200), nota: `${r.filter(x => x.status === 200).length} sessões` }));

    // 2. Cadastro: pessoas distintas + homônimos simultâneos (só um pode passar sem confirmação).
    const distintos = Array.from({ length: paralelismo }, (_, k) => () => ger.req('POST', '/api/funcionarios', { nome: `Carga Pessoa ${k} Demo`, estabelecimento_id: loja('Loja 1'), funcao_id: vend, admissao: D.somarDias(D.hoje(), -30), time_almoco: String(1 + (k % 2)) }));
    const homonimos = Array.from({ length: 10 }, () => () => ger.req('POST', '/api/funcionarios', { nome: 'Carga Homônimo Demo', estabelecimento_id: loja('Loja 1'), funcao_id: vend, admissao: D.hoje(), time_almoco: '1' }));
    const cad = await cenario('cadastro simultâneo (distintos + 10 homônimos)', [...distintos, ...homonimos], r => {
      const hom = r.slice(paralelismo), unicos = db().prepare("SELECT COUNT(*) n FROM funcionarios WHERE nome = 'Carga Homônimo Demo'").get().n;
      const ev = db().prepare("SELECT COUNT(*) n FROM funcionario_historico h JOIN funcionarios f ON f.id = h.funcionario_id WHERE f.nome LIKE 'Carga %' AND h.tipo = 'admissao'").get().n;
      return { ok: r.slice(0, paralelismo).every(x => x.status === 200) && unicos === 1 && hom.filter(x => x.status === 409).length === 9 && ev === paralelismo + 1, nota: `homônimo gravado ${unicos}×, ${hom.filter(x => x.status === 409).length} recusados; admissões no histórico ${ev}` };
    });
    const novos = cad.slice(0, paralelismo).map(x => x.dados.id);

    // 3. Certificados emitidos em paralelo: numeração sem duplicidade.
    await cenario('certificados (numeração)', Array.from({ length: paralelismo * 2 }, (_, k) => () => adm.req('POST', '/api/certificados', { funcionario_id: novos[k % novos.length], titulo: 'Carga escrita fictícia', categoria: 'atendimento', natureza: 'participacao', carga_horaria: 1, concluido_em: D.hoje() })), r => {
      const nums = db().prepare("SELECT numero FROM certificados WHERE titulo = 'Carga escrita fictícia'").all().map(x => x.numero);
      return { ok: r.every(x => x.status === 200) && nums.length === r.length && new Set(nums).size === nums.length, nota: `${nums.length} números, ${new Set(nums).size} únicos` };
    });

    // 4. Avaliações: provas completas no quiosque ao mesmo tempo (autoavaliação → prova → respostas → finalização).
    const K = Math.min(paralelismo, novos.length, 12), quiosques = [];
    for (let k = 0; k < K; k++) {
      await adm.req('POST', '/api/usuarios', { login: `carga.${k}`, nome: `Carga Pessoa ${k} Demo`, senha: 'SenhaCarga2027x', papel: 'funcionario', funcionario_id: novos[k] });
      const p = await ger.req('POST', '/api/provas', { funcionario_id: novos[k], tipo: 'diagnostica', modulo: 'atendimento' });
      db().prepare("UPDATE provas SET status = 'disponivel', disponivel_em = ? WHERE id = ? AND status = 'agendada'").run(D.hoje(), p.dados.id);
      const s = await ger.req('POST', '/api/sessoes-avaliacao', { funcionario_id: novos[k], prova_id: p.dados.id });
      quiosques.push({ prova: p.dados.id, codigo: s.dados.codigo });
    }
    await cenario('provas no quiosque em paralelo', quiosques.map(qq => async () => {
      const q = cliente(), ent = await q.req('POST', '/api/quiosque/entrar', { codigo: qq.codigo, senha: 'SenhaCarga2027x' }); if (ent.status !== 200) return ent; q.csrf = ent.dados.csrf;
      const est = (await q.req('GET', '/api/quiosque/estado')).dados;
      const resp = Object.fromEntries(est.autoconhecimento.competencias.flatMap(c => c.itens.map(it => [it.id, 3])));
      for (const [m, u, c] of [['POST', '/api/quiosque/autoconhecimento', { respostas: resp }], ['POST', '/api/quiosque/prova/iniciar']]) { const r = await q.req(m, u, c); if (r.status !== 200) return r; }
      const n = JSON.parse(db().prepare('SELECT itens FROM provas WHERE id = ?').get(qq.prova).itens).length;
      for (let i = 0; i < n; i++) { const r = await q.req('PUT', '/api/quiosque/prova/resposta', { item: i, resposta: 0 }); if (r.status !== 200) return r; }
      const fim = await q.req('POST', '/api/quiosque/prova/finalizar'); await q.req('POST', '/api/quiosque/encerrar'); return fim;
    }), r => {
      const fin = db().prepare(`SELECT COUNT(*) n FROM provas WHERE id IN (${quiosques.map(() => '?').join(',')}) AND status = 'finalizada'`).get(...quiosques.map(q => q.prova)).n;
      return { ok: r.every(x => x.status === 200) && fin === quiosques.length, nota: `${fin}/${quiosques.length} finalizadas` };
    });

    // 5. Fechamento mensal do IEM disparado várias vezes ao mesmo tempo: idempotente (um fechamento por mês e loja).
    const mes = D.somarMeses(D.hoje(), -1).slice(0, 7);
    await cenario('fechamento do IEM repetido', Array.from({ length: 10 }, () => () => adm.req('POST', '/api/evolution/fechamentos', { mes })), r => {
      const dup = db().prepare('SELECT COUNT(*) n FROM (SELECT mes, estabelecimento_id, COUNT(*) c FROM ev_iem_mensal GROUP BY mes, estabelecimento_id HAVING c > 1)').get().n;
      return { ok: dup === 0 && r.some(x => x.status === 200), nota: `duplicidades ${dup}` };
    });

    // 6. Agendamento: muitas atividades pedidas para a mesma pessoa no mesmo horário → nunca dois compromissos sobrepostos.
    const resp = db().prepare("SELECT f.id FROM funcionarios f JOIN usuarios u ON u.funcionario_id = f.id WHERE u.login = 'gerente1'").get()?.id || novos[1];
    const inicio = `${D.somarDias(D.hoje(), 20)}T10:00`;
    await cenario('agendamentos no mesmo horário', Array.from({ length: 10 }, (_, k) => () => ger.req('POST', '/api/agenda/atividades', { tipo: 'feedback', titulo: `Carga agenda ${k}`, participantes: [novos[0]], responsavel_id: resp, duracao_min: 30, inicio })), r => {
      const ok200 = r.filter(x => x.status === 200).length;
      return { ok: ok200 <= 1 && r.every(x => x.status === 200 || x.status === 409 || x.status === 422), nota: `${ok200} aceito(s), ${r.length - ok200} recusado(s) por conflito` };
    });

    // 7. Importação da escala repetida em paralelo: idempotente, sem dias duplicados.
    const seg = D.somarDias(D.hoje(), -((D.diaSemana(D.hoje()) + 6) % 7));
    const pessoa = db().prepare('SELECT id, nome FROM funcionarios WHERE id = ?').get(novos[2]);
    db().prepare("UPDATE funcionarios SET id_escala_5x2 = 'carga1' WHERE id = ?").run(pessoa.id);
    const arq = JSON.stringify({ employees: [{ id: 'carga1', name: pessoa.nome, role: 'Vendedor', team: '1', in: '09:00', out: '18:00', break: 60 }], weeks: { [`Local|${seg}`]: { week: seg, rows: { carga1: ['T', 'T', 'F', 'T', 'T', 'T', 'F'] } } } });
    await cenario('importação da escala repetida', Array.from({ length: 6 }, () => () => adm.req('POST', '/api/escala/aplicar', { conteudo: arq, estabelecimento_id: loja('Loja 1') })), r => {
      const dias = db().prepare('SELECT COUNT(*) n, COUNT(DISTINCT data) d FROM escala_dias WHERE funcionario_id = ?').get(pessoa.id);
      return { ok: r.every(x => x.status === 200) && dias.n === 7 && dias.d === 7, nota: `${dias.n} dias gravados` };
    });

    // 8. Backups simultâneos (com leituras de relatório durante a escrita).
    const leituras = Array.from({ length: paralelismo }, (_, k) => () => ger.req('GET', ['/api/relatorios/painel', '/api/evolution/painel', '/api/funcionarios', '/api/alertas'][k % 4]));
    await cenario('backups simultâneos + relatórios', [...Array.from({ length: 3 }, () => () => adm.req('POST', '/api/sistema/backup', {})), ...leituras], r => {
      const bk = r.slice(0, 3).filter(x => x.status === 200).map(x => x.dados.arquivo);
      return { ok: bk.length === 3 && new Set(bk).size === 3 && r.slice(3).every(x => x.status === 200), nota: `${bk.length} backups distintos; ${r.length - 3} leituras` };
    });
  } finally {
    clearInterval(amostra);
  }
  const uso = process.resourceUsage();
  const r = {
    ambiente: { node: process.version, so: `${os.type()} ${os.release()}`, cpu: os.cpus()[0]?.model, nucleos: os.cpus().length, memoriaGB: Math.round(os.totalmem() / 2 ** 30) },
    paralelismo, duracaoTotalMs: Date.now() - t00, cpuMs: Math.round((uso.userCPUTime + uso.systemCPUTime - uso0.userCPUTime - uso0.systemCPUTime) / 1000), memoriaMaxMB: Math.round(memMax / 2 ** 20),
    integridade: db().prepare('PRAGMA integrity_check').get().integrity_check, chavesEstrangeiras: db().prepare('PRAGMA foreign_key_check').all().length,
    cenarios,
  };
  r.aprovado = r.integridade === 'ok' && r.chavesEstrangeiras === 0 && cenarios.every(c => c.ok);
  await app.parar(); fs.rmSync(dir, { recursive: true, force: true });
  return r;
}

if (require.main === module) executar().then(r => { console.log(JSON.stringify(r, null, 2)); if (!r.aprovado) process.exitCode = 1; });
module.exports = { executar };
