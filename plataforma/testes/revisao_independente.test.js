'use strict';
// RC1 §3 (A3) — Regressão dos achados da revisão independente (cada teste reproduz o cenário de falha relatado e confirma a correção).
// Servidor real em memória, base de demonstração (dados fictícios).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { iniciar } = require('../servidor');
const { SENHAS_DEMO } = require('../seed/demo');
const D = require('../src/util/datas');
const { abrir } = require('../src/db');

let app, base;
test.before(async () => { app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: true, agendador: false, silencioso: true }); base = `http://127.0.0.1:${app.porta}`; });
test.after(() => app.parar());
const db = () => app.db;
function cliente() {
  const c = { cookie: '', csrf: '' };
  c.req = async (m, u, corpo, extra = {}) => {
    const r = await fetch(base + u, { method: m, headers: { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...extra }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const tipo = r.headers.get('content-type') || ''; return { status: r.status, dados: tipo.includes('json') ? await r.json() : await r.text() };
  };
  c.entrar = async (l, s) => { const r = await c.req('POST', '/api/login', { login: l, senha: s }); assert.equal(r.status, 200, `login ${l}`); c.csrf = r.dados.csrf; return c; };
  return c;
}
const func = n => db().prepare('SELECT * FROM funcionarios WHERE nome = ?').get(n);
const loja = n => db().prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(n).id;
// Requisição HTTP crua (URL e cabeçalhos que o fetch não permite).
const cru = (caminho, headers = {}) => new Promise((res, rej) => { const r = http.request({ host: '127.0.0.1', port: app.porta, path: caminho, headers }, x => { x.resume(); x.on('end', () => res(x.statusCode)); }); r.on('error', rej); r.end(); });

test('#1 crítica: cookie ou URL malformados não derrubam o servidor', async () => {
  for (const [cam, hd] of [['/api/eu', { Cookie: 'sid=%E0%A4%A' }], ['//x:99999/', {}], ['/api/funcionarios/%E0%A4%A', {}], ['/api/funcionarios', { Cookie: 'a=%; sid=%ZZ' }]]) {
    const st = await cru(cam, hd); assert.ok(st >= 400 && st < 500, `${cam} → ${st}`);
  }
  assert.equal((await fetch(base + '/')).status, 200, 'servidor continua no ar');
});

test('#2 alta: corrigir a admissão não duplica períodos aquisitivos', async () => {
  const adm = await cliente().entrar('admin', SENHAS_DEMO.admin), g = func('Gabi Demo');
  const antes = (await adm.req('GET', '/api/ferias/painel')).dados.find(x => x.id === g.id).periodos.length;
  const nova = D.somarMeses(g.admissao, -9);
  assert.equal((await adm.req('POST', '/api/funcionarios', { id: g.id, admissao: nova })).status, 200);
  const depois = (await adm.req('GET', '/api/ferias/painel')).dados.find(x => x.id === g.id).periodos;
  assert.ok(depois.length <= antes + 1, `períodos ${antes} → ${depois.length}`);
  for (let i = 1; i < depois.length; i++) assert.ok(depois[i].inicio > depois[i - 1].fim, 'sem períodos sobrepostos');
  await adm.req('POST', '/api/funcionarios', { id: g.id, admissao: g.admissao });
});

test('#3 e #5 alta: avaliação observada sem IDOR, sem autoavaliação e observação da gerência só pela liderança', async () => {
  const adm = await cliente().entrar('admin', SENHAS_DEMO.admin), ava = await cliente().entrar('avaliador', SENHAS_DEMO.avaliador);
  const nina = func('Nina Demo'), carla = func('Carla Demo'), kleber = func('Kleber Demo');
  const itens = [{ id: 'x', competencia_id: db().prepare('SELECT id FROM competencias LIMIT 1').get().id, resultado: 'atende' }];
  const r = await adm.req('POST', '/api/avaliacoes-observadas', { funcionario_id: nina.id, tipo: 'pratica', itens });
  assert.equal(r.status, 200);
  // Avaliador da Loja 1 tenta concluir o rascunho da Loja 2 informando o id dele com um funcionário da própria loja.
  assert.equal((await ava.req('POST', '/api/avaliacoes-observadas', { id: r.dados.id, funcionario_id: carla.id, tipo: 'pratica', itens, concluir: true })).status, 404);
  assert.equal(db().prepare('SELECT status FROM avaliacoes_observadas WHERE id = ?').get(r.dados.id).status, 'rascunho');
  const meu = await adm.req('POST', '/api/avaliacoes-observadas', { funcionario_id: carla.id, tipo: 'pratica', itens });
  assert.equal((await ava.req('POST', '/api/avaliacoes-observadas', { id: meu.dados.id, funcionario_id: carla.id, tipo: 'pratica', itens, concluir: true })).status, 403, 'rascunho de outro autor');
  assert.equal((await ava.req('POST', '/api/avaliacoes-observadas', { funcionario_id: carla.id, tipo: 'gerencia', itens })).status, 403, 'gerência só pela liderança');
  assert.equal((await ava.req('POST', '/api/avaliacoes-observadas', { funcionario_id: kleber.id, tipo: 'pratica', itens })).status, 403, 'ninguém avalia a si mesmo');
  assert.equal((await ava.req('POST', '/api/niveis', { funcionario_id: kleber.id, competencia_id: itens[0].competencia_id, nivel: 5, evidencia: 'Autoavaliação indevida' })).status, 403);
  assert.equal((await ava.req('GET', `/api/funcionarios/${carla.id}/comparativo`)).status, 403, 'avaliador não vê a autoavaliação');
});

test('#4 e #14: alertas com escopo de loja, vermelho exige justificativa, reabertura e encerramento automáticos', async () => {
  const adm = await cliente().entrar('admin', SENHAS_DEMO.admin), ger = await cliente().entrar('gerente1', SENHAS_DEMO.gerente1);
  await adm.req('POST', '/api/alertas/gerar');
  const l2 = db().prepare("SELECT id FROM alertas WHERE estabelecimento_id = ? AND status = 'aberto' LIMIT 1").get(loja('Loja 2'));
  if (l2) {
    assert.equal((await ger.req('GET', `/api/alertas/${l2.id}/historico`)).status, 404);
    assert.equal((await ger.req('POST', `/api/alertas/${l2.id}/status`, { status: 'resolvido' })).status, 404);
  }
  const geral = db().prepare("SELECT id FROM alertas WHERE estabelecimento_id IS NULL AND status = 'aberto' LIMIT 1").get();
  if (geral) assert.equal((await ger.req('POST', `/api/alertas/${geral.id}/status`, { status: 'resolvido' })).status, 404, 'alerta geral é da administração');
  // Vermelho fictício de férias: "resolvido" exige justificativa e reabre se a condição continua.
  const f = func('Carla Demo'), id = 'alerta-teste';
  db().prepare("INSERT INTO alertas (id, chave, categoria, cor, prioridade, titulo, descricao, funcionario_id, estabelecimento_id, criado_em, atualizado_em) VALUES (?, 'teste:vermelho', 'Férias', 'vermelho', 1, 'Teste', 'Teste', ?, ?, '2026-01-01', '2026-01-01')").run(id, f.id, f.estabelecimento_id);
  assert.equal((await ger.req('POST', `/api/alertas/${id}/status`, { status: 'resolvido' })).status, 400);
  assert.equal((await ger.req('POST', `/api/alertas/${id}/status`, { status: 'resolvido', comentario: 'Conferido (teste)' })).status, 200);
  const A = require('../src/modulos/alertas');
  A.upsert(db(), { chave: 'teste:vermelho', categoria: 'Férias', cor: 'vermelho', titulo: 'Teste', descricao: 'Teste' });
  assert.equal(db().prepare('SELECT status FROM alertas WHERE id = ?').get(id).status, 'aberto', 'condição persiste: reaberto');
  A.gerar(db());
  assert.equal(db().prepare('SELECT status FROM alertas WHERE id = ?').get(id).status, 'resolvido', 'condição inexistente: encerrado automaticamente');
  assert.ok(db().prepare("SELECT COUNT(*) n FROM alertas WHERE chave LIKE 'backup_atrasado:%'").get().n === 0, 'sem alerta de backup diário acumulado');
});

test('#6, #7, #19, #24: redefinição de senha, troca obrigatória no servidor, último administrador e loja obrigatória', async () => {
  const adm = await cliente().entrar('admin', SENHAS_DEMO.admin), est = loja('Loja 1');
  assert.equal((await adm.req('POST', '/api/usuarios', { login: 'ger.sem.loja', nome: 'Sem Loja', senha: 'SenhaTeste2027x', papel: 'gerente' })).status, 400);
  assert.equal((await adm.req('POST', '/api/usuarios', { login: 'ADMIN', nome: 'Dup', senha: 'SenhaTeste2027x', papel: 'admin' })).status, 409, 'login duplicado (maiúsculas) → 409, não 500');
  const u = await adm.req('POST', '/api/usuarios', { login: 'pessoa.teste', nome: 'Pessoa Teste', senha: 'SenhaTeste2027x', papel: 'avaliador', estabelecimento_id: est });
  assert.equal(u.status, 200);
  const p = await cliente().entrar('pessoa.teste', 'SenhaTeste2027x');
  assert.equal((await p.req('GET', '/api/funcionarios')).status, 403, 'senha provisória: troca exigida no servidor');
  assert.equal((await p.req('POST', '/api/senha', { atual: 'SenhaTeste2027x', nova: 'SenhaNova2028y' })).status, 200);
  assert.equal((await p.req('GET', '/api/funcionarios')).status, 200);
  const outra = await cliente().entrar('pessoa.teste', 'SenhaNova2028y');
  // Esqueceu a senha: a administração redefine; sessões abertas são encerradas e a troca volta a ser obrigatória.
  assert.equal((await adm.req('POST', '/api/usuarios', { id: u.dados.id, nome: 'Pessoa Teste', papel: 'avaliador', estabelecimento_id: est, nova_senha: 'Provisoria2029z' })).status, 200);
  assert.equal((await outra.req('GET', '/api/funcionarios')).status, 401, 'sessões anteriores encerradas');
  const p2 = await cliente().entrar('pessoa.teste', 'Provisoria2029z');
  assert.equal((await p2.req('GET', '/api/funcionarios')).status, 403);
  // Único administrador não pode se rebaixar nem se desativar.
  const admId = db().prepare("SELECT id FROM usuarios WHERE login = 'admin'").get().id;
  assert.equal((await adm.req('POST', '/api/usuarios', { id: admId, nome: 'Administração (demo)', papel: 'gerente', estabelecimento_id: est })).status, 409);
  assert.equal((await adm.req('POST', '/api/usuarios', { id: admId, nome: 'Administração (demo)', papel: 'admin', ativo: false })).status, 409);
  assert.equal((await adm.req('POST', '/api/usuarios', { id: admId, nome: '', papel: 'admin' })).status, 400, 'sem nome → 400, não 500');
});

test('#8 e #9: prazo legal não contornável pelo corpo; abono somado e sobra impossível de gozar', async () => {
  const R = require('../src/modulos/ferias_regras');
  const periodo = { id: 'p', inicio: '2025-01-06', fim: '2026-01-05', faltas_injustificadas: 0 };
  const base = { periodo, hoje: '2026-01-10', feriados: new Set(), dsrDiasSemana: [0], ausencias: [], periodosCriticos: [], config: R.PADRAO };
  const ex = (inicio, dias, abono, extra = {}) => ({ id: 'e' + inicio, periodo_id: 'p', inicio, dias, abono_dias: abono, status: 'programada', concordancia_fracionamento: 1, ...extra });
  const v1 = R.validarProgramacao({ ...base, existentes: [ex('2026-03-02', 14, 8)], nova: { periodo_id: 'p', inicio: '2026-06-01', dias: 5, abono_dias: 3, concordancia_fracionamento: 1 } });
  assert.ok(v1.erros.some(e => /1\/3/.test(e)), 'abono 8 + 3 > 10');
  const v2 = R.validarProgramacao({ ...base, existentes: [ex('2026-03-02', 14, 0)], nova: { periodo_id: 'p', inicio: '2026-06-01', dias: 12, abono_dias: 0, concordancia_fracionamento: 1 } });
  assert.ok(v2.erros.some(e => /Sobrariam 4/.test(e)), 'sobra de 4 dias');
  const v3 = R.validarProgramacao({ ...base, existentes: [ex('2026-03-02', 14, 0), ex('2026-05-04', 5, 0)], nova: { periodo_id: 'p', inicio: '2026-08-03', dias: 5, abono_dias: 0, concordancia_fracionamento: 1 } });
  assert.ok(v3.erros.some(e => /sem possibilidade de gozo/.test(e)), '3º período deixando 6 dias');
  // "hoje" no corpo é ignorado pelo servidor.
  const adm = await cliente().entrar('admin', SENHAS_DEMO.admin), x = (await adm.req('GET', '/api/ferias/painel')).dados.find(f => f.periodos.some(p => p.completo && p.saldo > 0));
  if (x) {
    const p = x.periodos.find(q => q.completo && q.saldo > 0), inicio = D.somarDias(D.hoje(), 3);
    const r = await adm.req('POST', '/api/ferias', { funcionario_id: x.id, periodo_id: p.id, inicio, dias: Math.min(p.saldo, 30), aviso_em: D.hoje(), hoje: '2000-01-01' });
    assert.equal(r.status, 422, 'comunicação com menos de 30 dias continua recusada'); assert.match(JSON.stringify(r.dados), /art\. 135/);
  }
});

test('#10, #11, #12, #28: modelos .xlsx/.csv, endereço público configurável, CSV sem fórmula e configuração validada', async () => {
  const adm = await cliente().entrar('admin', SENHAS_DEMO.admin), ger = await cliente().entrar('gerente1', SENHAS_DEMO.gerente1);
  for (const u of ['/api/ferias/modelo.xlsx', '/api/ferias/modelo.csv', '/api/integracoes/ponto/modelo.xlsx']) assert.equal((await adm.req('GET', u)).status, 200, u);
  assert.equal((await adm.req('PUT', '/api/config/comunicacao', { linkBase: 'javascript:alert(1)' })).status, 400);
  assert.equal((await adm.req('PUT', '/api/config/ferias', { avisoDias: -999 })).status, 400);
  assert.equal((await adm.req('PUT', '/api/config/ferias', { avisoDias: 10 })).status, 400, 'art. 135: mínimo 30 dias');
  assert.equal((await adm.req('PUT', '/api/config/comunicacao', { linkBase: 'https://mundial.exemplo.invalid' })).status, 200);
  const cert = await adm.req('POST', '/api/certificados', { funcionario_id: func('Carla Demo').id, titulo: 'Teste revisão', categoria: 'atendimento', natureza: 'participacao', carga_horaria: 1, concluido_em: D.hoje() });
  const pdf = await adm.req('GET', `/api/certificados/${cert.dados.numero}/pdf`);
  assert.match(pdf.dados, /mundial\.exemplo\.invalid\/validar\//, 'QR/URL usa o endereço configurado');
  // CSV: nome iniciado por "=" sai neutralizado.
  const c = func('Carla Demo');
  db().prepare("UPDATE funcionarios SET nome = '=HYPERLINK(\"http://x.invalid\")' WHERE id = ?").run(c.id);
  const csv = await adm.req('GET', '/api/relatorios/exportar/ferias?formato=csv');
  db().prepare('UPDATE funcionarios SET nome = ? WHERE id = ?').run(c.nome, c.id);
  assert.ok(csv.status === 200 && !/[;\n]"?=HYPERLINK/.test(csv.dados) && /'=HYPERLINK/.test(csv.dados), 'fórmula neutralizada');
  assert.equal((await ger.req('PUT', '/api/config/comunicacao', { linkBase: '' })).status, 403);
});

test('#13, #18, #23, #36: carreira só pela administração; colaboração e certificado sem data futura; sem conflito de interesse', async () => {
  const adm = await cliente().entrar('admin', SENHAS_DEMO.admin), ger = await cliente().entrar('gerente1', SENHAS_DEMO.gerente1);
  const carla = func('Carla Demo'), ana = func('Ana Demo');
  const nivel = carla.nivel_carreira === 'senior' ? 'pleno' : 'senior';
  assert.equal((await ger.req('POST', '/api/funcionarios', { id: carla.id, estabelecimento_id: carla.estabelecimento_id, nivel_carreira: nivel })).status, 403);
  const futura = D.somarDias(D.hoje(), 30);
  assert.equal((await ger.req('POST', '/api/evolution/colaboracoes', { tipo: 'mentoria', mentor_id: carla.id, aprendiz_id: func('Hugo Demo').id, data: futura, descricao: 'Teste' })).status, 400);
  assert.equal((await ger.req('POST', '/api/evolution/colaboracoes', { tipo: 'mentoria', mentor_id: ana.id, aprendiz_id: carla.id, data: D.hoje(), descricao: 'Teste' })).status, 403, 'gerente não valida a própria colaboração');
  const ok = { tipo: 'mentoria', mentor_id: carla.id, aprendiz_id: func('Hugo Demo').id, data: D.hoje(), descricao: 'Mentoria fictícia' };
  assert.equal((await ger.req('POST', '/api/evolution/colaboracoes', ok)).status, 200);
  assert.equal((await ger.req('POST', '/api/evolution/colaboracoes', ok)).status, 409, 'sem duplicidade');
  assert.equal((await adm.req('POST', '/api/certificados', { funcionario_id: carla.id, titulo: 'Futuro', categoria: 'atendimento', natureza: 'participacao', carga_horaria: 1, concluido_em: '2099-01-01' })).status, 400);
  const num = db().prepare('SELECT numero FROM certificados LIMIT 1').get().numero;
  assert.equal((await adm.req('POST', `/api/certificados/${num}/eventos`, { evento: 'emissao' })).status, 400);
  assert.equal((await ger.req('POST', '/api/provas', { funcionario_id: ana.id, tipo: 'diagnostica', modulo: 'atendimento' })).status, 403, 'gerente não gera prova para si');
});

test('#15, #17, #25, #26, #27: exportação do titular completa, sem cópia sem cifra, conteúdo restrito, avisos e treinamentos', async () => {
  const C = require('../src/modulos/cadastro'), carla = func('Carla Demo');
  const exp = C.exportarDadosTitular(db(), carla.id);
  assert.ok(exp.demaisRegistros.funcionario_historico?.length >= 1, 'histórico funcional incluído');
  assert.ok(!/scrypt|senha_hash|"gabarito"/.test(JSON.stringify(exp)), 'sem segredos nem gabarito');
  // Conteúdo aprovado fora da trilha da funcionária: não é servido.
  const outro = db().prepare("SELECT id FROM conteudos WHERE status = 'aprovado' LIMIT 1").get();
  if (outro) {
    db().prepare("INSERT INTO conteudos (id, modulo, titulo, tipo, corpo, status, criado_em, atualizado_em) VALUES ('c-fora', 'atendimento', 'Fora da trilha', 'texto', 'x', 'aprovado', '2026-01-01', '2026-01-01')").run();
    const eu = await cliente().entrar('carla', SENHAS_DEMO.carla);
    assert.equal((await eu.req('GET', '/api/meu/conteudos/c-fora')).status, 404);
  }
  // Mensagens: desligado não recebe; lembrete às 08:00 no horário local.
  const CM = require('../src/modulos/comunicacao');
  assert.equal(new Date(CM.as8hLocal('2026-12-10')).getHours(), 8);
  const hugo = func('Hugo Demo');
  db().prepare("INSERT INTO notificacoes (id, chave, canal, funcionario_id, modelo, texto, agendada_para, criada_em) VALUES ('n-des', 'teste:des', 'interno', ?, 'lembrete', 'x', '2026-01-01', '2026-01-01')").run(hugo.id);
  db().prepare('UPDATE funcionarios SET ativo = 0 WHERE id = ?').run(hugo.id);
  await CM.processarFila(db(), new CM.SimuladorWhatsApp());
  db().prepare('UPDATE funcionarios SET ativo = 1 WHERE id = ?').run(hugo.id);
  assert.equal(db().prepare("SELECT status FROM notificacoes WHERE id = 'n-des'").get().status, 'cancelada');
});

test('#22 e #31: feriados renovados, sem duplicata, com exclusão; reimportação preserva semanas fora do arquivo', async () => {
  const F = require('../src/modulos/ferias'), adm = await cliente().entrar('admin', SENHAS_DEMO.admin);
  F.garantirFeriadosNacionais(db(), '2028-06-01');
  assert.ok(db().prepare("SELECT 1 FROM feriados WHERE data = '2030-12-25'").get(), 'feriados até dois anos à frente');
  assert.ok(db().prepare("SELECT 1 FROM feriados WHERE data = '2029-03-30' AND nome = 'Sexta-feira Santa'").get(), 'Páscoa calculada');
  assert.equal(F.garantirFeriadosNacionais(db(), '2028-06-01'), 0, 'idempotente');
  assert.equal((await adm.req('POST', '/api/feriados', { data: '2030-12-25', nome: 'Natal' })).status, 409);
  const r = await adm.req('POST', '/api/feriados', { data: '2030-06-13', nome: 'Feriado municipal fictício', estabelecimento_id: loja('Loja 1') });
  assert.equal((await adm.req('DELETE', `/api/feriados/${r.dados.id}`)).status, 200);
  // Escala: arquivo só com a 3ª semana não apaga a 1ª.
  const ESC = require('../src/modulos/escala_integracao'), l1 = loja('Loja 1'), f = func('Joana Demo');
  db().prepare("UPDATE funcionarios SET id_escala_5x2 = 'rv1' WHERE id = ?").run(f.id);
  const seg = D.somarDias(D.hoje(), -((D.diaSemana(D.hoje()) + 6) % 7));
  const arq = semanas => JSON.stringify({ employees: [{ id: 'rv1', name: f.nome, team: '1' }], weeks: Object.fromEntries(semanas.map(s => [`Local|${s}`, { week: s, rows: { rv1: ['T', 'T', 'F', 'T', 'T', 'T', 'F'] } }])) });
  ESC.aplicar(db(), arq([seg, D.somarDias(seg, 7), D.somarDias(seg, 14)]), { estabelecimentoId: l1 });
  ESC.aplicar(db(), arq([seg, D.somarDias(seg, 14)]), { estabelecimentoId: l1 });
  assert.equal(db().prepare('SELECT COUNT(*) n FROM escala_dias WHERE funcionario_id = ? AND data BETWEEN ? AND ?').get(f.id, seg, D.somarDias(seg, 20)).n, 21, 'semana do meio preservada');
});

test('#20: entradas inválidas respondem 4xx (nunca 500)', async () => {
  const adm = await cliente().entrar('admin', SENHAS_DEMO.admin);
  const q = db().prepare('SELECT codigo, competencia_id FROM questoes WHERE codigo IS NOT NULL LIMIT 1').get();
  const r1 = await adm.req('POST', '/api/questoes', { codigo: q.codigo, modulo: 'atendimento', competencia_id: q.competencia_id, dificuldade: 1, tipo: 'vf', enunciado: 'Questão de teste duplicada?', gabarito: true, justificativa: 'Teste.' });
  assert.ok(r1.status >= 400 && r1.status < 500, `questão duplicada → ${r1.status}`);
  const r2 = await adm.req('POST', '/api/integracoes/escala5x2/importar', { conteudo: '{inválido', estabelecimento_id: loja('Loja 1') });
  assert.ok(r2.status >= 400 && r2.status < 500, `JSON inválido → ${r2.status}`);
  const r3 = await adm.req('POST', '/api/niveis', { funcionario_id: func('Carla Demo').id, competencia_id: 'inexistente', nivel: 3, evidencia: 'Teste' });
  assert.ok(r3.status >= 400 && r3.status < 500, `competência inexistente → ${r3.status}`);
});

test('base temporária: abrir() continua íntegro após as correções', () => { const d = abrir(':memory:'); assert.equal(d.prepare('PRAGMA integrity_check').get().integrity_check, 'ok'); d.close(); });
