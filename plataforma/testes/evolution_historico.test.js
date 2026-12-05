'use strict';
// BETA 0.3 — histórico funcional, lotação, fechamento mensal do IEM, séries históricas, Marco Zero e índice padronizado por função.
// Somente dados fictícios (base de demonstração em memória e cenários sintéticos).
const test = require('node:test');
const assert = require('node:assert/strict');
const { iniciar } = require('../servidor');
const { SENHAS_DEMO } = require('../seed/demo');
const { abrir, novoId, agora } = require('../src/db');
const D = require('../src/util/datas');
const H = require('../src/modulos/historico');
const R = require('../src/modulos/evolution_regras');
const E = require('../src/modulos/evolution');

// ---------- Regras puras ----------
const ev = (tipo, vigencia, extra = {}) => ({ id: novoId(), tipo, vigencia, registrado_em: vigencia + 'T10:00:00Z', ...extra });
const F = { id: 'x', admissao: '2025-01-01', estabelecimento_id: 'L1', funcao_id: 'V', ativo: 1 };

test('lotação: transferência no meio do período conta uma única vez, na loja majoritária', () => {
  const segs = H.segmentos([ev('admissao', '2025-01-01', { estabelecimento_id: 'L1', funcao_id: 'V' }), ev('transferencia', '2026-02-10', { estabelecimento_id: 'L2' })], F);
  const lot = H.lotacaoPeriodo(segs, '2026-01-01', '2026-03-31');
  assert.equal(lot.estabelecimento_id, 'L2');           // 40 dias na L1, 50 na L2
  assert.deepEqual(lot.diasPorLoja, { L1: 40, L2: 50 });
  assert.equal(lot.transferido, true);
  assert.equal(H.lotacaoEm(segs, '2026-02-09').estabelecimento_id, 'L1');
  assert.equal(H.lotacaoEm(segs, '2026-02-10').estabelecimento_id, 'L2');
  // Empate em dias: prevalece a lotação mais recente.
  const emp = H.lotacaoPeriodo(H.segmentos([ev('admissao', '2025-01-01', { estabelecimento_id: 'L1' }), ev('transferencia', '2026-01-11', { estabelecimento_id: 'L2' })], F), '2026-01-01', '2026-01-20');
  assert.equal(emp.estabelecimento_id, 'L2');
});

test('lotação: desligamento e readmissão respeitam a janela ativa; correção anula sem apagar', () => {
  const adm = ev('admissao', '2025-01-01', { estabelecimento_id: 'L1', funcao_id: 'V' });
  const des = ev('desligamento', '2026-01-31'), rea = ev('readmissao', '2026-03-01', { estabelecimento_id: 'L1', funcao_id: 'C' });
  const segs = H.segmentos([adm, des, rea], F);
  assert.equal(H.lotacaoEm(segs, '2026-01-31').ativo, true);   // último dia de vínculo
  assert.equal(H.lotacaoEm(segs, '2026-02-01').ativo, false);
  const lot = H.lotacaoPeriodo(segs, '2026-01-01', '2026-03-31');
  assert.equal(lot.diasAtivos, 31 + 31);
  assert.equal(lot.funcao_id, 'C');                               // função vigente no último dia ativo
  assert.equal(lot.ativoEm('2026-02-15'), false);
  // Correção: o evento anulado continua registrado, mas sai da trajetória.
  const cor = ev('correcao', des.vigencia, { corrige_id: des.id });
  const segs2 = H.segmentos([adm, des, rea, cor], F);
  assert.equal(H.lotacaoEm(segs2, '2026-02-15').ativo, true);
  assert.equal(H.validos([adm, des, rea, cor]).length, 2);
});

function cenario(lojas) {
  // lojas: { id: [[funcao, valorDosIndicadores], ...] } → participantes sintéticos com todos os indicadores "ok" no mesmo valor.
  const P = R.mesclar({});
  return Object.entries(lojas).map(([id, pessoas]) => {
    const ps = pessoas.map(([funcao, v]) => ({ funcao, elegivel: true, participacao: 1,
      indicadores: Object.fromEntries(Object.keys(R.INDICADORES).map(k => [k, { estado: 'ok', valor: v }])) }));
    return { id, idx: R.indiceLoja(ps, P) };
  });
}
test('auditoria: lojas com desempenho equivalente por função e tamanhos/composições diferentes têm o mesmo índice padronizado', () => {
  // Gerentes 90 e vendedores 70 nas duas lojas. Loja A: 1 gerente + 9 vendedores (grande). Loja B: 2 gerentes + 2 vendedores (pequena).
  const lojas = cenario({ A: [['Gerente', 90], ...Array(9).fill(['Vendedor', 70])], B: [['Gerente', 90], ['Gerente', 90], ['Vendedor', 70], ['Vendedor', 70]] });
  const [A, B] = lojas;
  assert.equal(A.idx.iem, 72);  // média simples por pessoa favorece a composição com mais gerentes
  assert.equal(B.idx.iem, 80);
  const pad = R.padronizarPorFuncao(lojas, {});
  assert.equal(pad.A.iemPadronizado, pad.B.iemPadronizado, 'mesmo desempenho por função → mesmo índice padronizado');
  assert.equal(pad.B.influenciaComposicao, true);
  // O reconhecimento usa o índice padronizado: empate técnico, não vitória da loja com mais gerentes.
  for (const l of lojas) { l.idx.padronizado = pad[l.id]; l.idx.classificavel = true; l.missoes = []; }
  const exc = R.reconhecimentos(lojas, {}).find(r => r.codigo === 'excelencia_mundial');
  assert.equal(exc.situacao, 'empate');
  // Funções exclusivas de uma loja ficam fora da comparação (sinalizadas), sem distorcer o índice.
  const comExtra = cenario({ A: [['Vendedor', 70], ['Vendedor', 70]], B: [['Vendedor', 70], ['Ourives', 100]] });
  const p2 = R.padronizarPorFuncao(comExtra, {});
  assert.equal(p2.A.iemPadronizado, p2.B.iemPadronizado);
  assert.deepEqual(p2.B.funcoesForaDaComparacao, ['Ourives']);
});

test('histórico: agregações sem preencher lacunas, cobertura, mudança de metodologia e períodos equivalentes', () => {
  const m = (mes, iem, met = 'IEM-0.3') => ({ estabelecimento_id: 'L1', mes, iem, status: iem == null ? 'sem_dados' : 'preliminar', metodologia: met, parametros_versao: 0 });
  const meses = [m('2025-01', 60, 'IEM-0.2'), m('2025-02', 62, 'IEM-0.2'), m('2025-03', 64, 'IEM-0.2'), m('2026-01', 70), m('2026-02', null), m('2026-03', 74)];
  const mens = R.agregarHistorico(meses, 'mensal', { ultimoMes: '2026-03' });
  assert.equal(mens.series.L1.find(p => p.periodo === '2026-02').valor, null, 'mês sem dados continua vazio');
  const tri = R.agregarHistorico(meses, 'trimestral', { ultimoMes: '2026-03' }).series.L1;
  const t1 = tri.find(p => p.periodo === '2026-T1');
  assert.equal(t1.valor, 72); assert.equal(t1.mesesComDado, 2); assert.equal(t1.mesesNoPeriodo, 3);
  assert.equal(t1.equivalente.periodo, '2025-T1');
  assert.equal(t1.equivalente.comparavel, false);   // metodologia diferente e cobertura diferente
  assert.ok(R.agregarHistorico(meses, 'anual', {}).series.L1.every(p => ['2025', '2026'].includes(p.periodo)));
  assert.equal(R.agregarHistorico(meses, 'mensal', {}).mudancasMetodologia[0].mes, '2026-01');
  const mz = R.agregarHistorico(meses, 'marco_zero', {}).series.L1;
  assert.equal(mz.at(-1).valor, R.agregarHistorico(meses.filter(x => x.iem != null), 'marco_zero', {}).series.L1.at(-1).valor);
  assert.equal(mz.at(-1).metodologiaMista, true);
});

test('Marco Zero: inicial, anterior, atual, meta e acumulada; privacidade em grupos pequenos', () => {
  const pv = (modulo, tipo, nota, data) => ({ modulo, tipo, nota, data, status: 'finalizada', pendente_revisao: 0 });
  const ind = R.marcoZeroIndividual([pv('atendimento', 'diagnostica', 40, '2026-01-10'), pv('atendimento', 'direcionada', 55, '2026-02-10'), pv('atendimento', 'direcionada', 70, '2026-03-10')], {});
  assert.deepEqual([ind[0].inicial, ind[0].anterior, ind[0].atual, ind[0].acumulada, ind[0].ganhoNormalizado, ind[0].meta], [40, 55, 70, 30, 50, 70]);
  const g2 = R.marcoZeroGrupo([ind, ind], {});
  assert.equal(g2.suprimido, true); assert.equal(g2.modulos.length, 0);
  const g3 = R.marcoZeroGrupo([ind, ind, ind], {});
  assert.equal(g3.suprimido, false); assert.equal(g3.modulos[0].acumulada, 30);
});

// ---------- Banco: fechamento mensal sem dados inventados ----------
test('fechamento mensal: sem avaliações não há fechamento; mês sem evidência fica "sem dados"; idempotente e imutável', () => {
  const db = abrir(':memory:');
  require('../seed/base').carregarBase(db, { aprovarDemo: true });
  const hoje = '2026-06-15';
  assert.deepEqual(E.fecharPendentes(db, { hoje }).meses, [], 'nenhuma avaliação → nenhum mês fechado');
  const l1 = db.prepare("SELECT id FROM estabelecimentos ORDER BY ordem LIMIT 1").get().id, emp = db.prepare('SELECT id FROM empresas').get().id;
  const fun = db.prepare("SELECT id FROM funcoes WHERE nome = 'Vendedor'").get().id;
  for (const n of ['A', 'B']) db.prepare("INSERT INTO funcionarios (id, empresa_id, estabelecimento_id, nome, funcao_id, admissao, ativo, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,1,?,?)").run('f' + n, emp, l1, `Pessoa ${n} (fictícia)`, fun, '2024-01-01', agora(), agora());
  // Mês sem nenhuma avaliação: colaboração "zero" não pode virar índice.
  const r0 = E.fecharMes(db, '2026-03', { hoje });
  assert.equal(r0.criados >= 1, true);
  const m0 = db.prepare("SELECT * FROM ev_iem_mensal WHERE mes = '2026-03' AND estabelecimento_id = ?").get(l1);
  assert.equal(m0.iem, null); assert.equal(m0.status, 'sem_dados');
  const av = require('../src/auth').criarUsuario(db, { login: 'avaliador_teste', nome: 'Avaliador fictício', senha: 'senha-ficticia-2026', papel: 'admin' });
  db.prepare("INSERT INTO avaliacoes_observadas (id, funcionario_id, tipo, avaliador_id, itens, observacoes, ciclo, status, criada_em, concluida_em) VALUES (?,?,'pratica',?,?,?,?,'concluida',?,?)")
    .run(novoId(), 'fA', av, JSON.stringify([{ resultado: 'atende' }, { resultado: 'parcial' }]), 'fictícia', '2026-04', '2026-04-10T10:00:00Z', '2026-04-10T10:00:00Z');
  const r1 = E.fecharPendentes(db, { hoje });
  assert.deepEqual(r1.meses, ['2026-04', '2026-05'], 'fecha desde o primeiro mês com avaliação até o mês anterior');
  assert.deepEqual(E.fecharPendentes(db, { hoje }).meses, [], 'reprocessar não duplica');
  assert.equal(E.fecharMes(db, '2026-04', { hoje }).jaFechado, true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM ev_iem_mensal WHERE mes = ?').get('2026-04').n, db.prepare('SELECT COUNT(*) n FROM estabelecimentos WHERE ativo = 1').get().n);
  assert.throws(() => E.fecharMes(db, '2026-06', { hoje }), /encerrados/);
  const m = db.prepare("SELECT * FROM ev_iem_mensal WHERE mes = '2026-04' AND estabelecimento_id = ?").get(l1);
  assert.ok(m.iem != null && m.metodologia && m.parametros_versao === 0 && JSON.parse(m.resultado).indicadores.atendimento);
  assert.throws(() => db.prepare('UPDATE ev_iem_mensal SET iem = 99 WHERE id = ?').run(m.id), /imutável/);
  assert.throws(() => db.prepare('DELETE FROM ev_iem_mensal WHERE id = ?').run(m.id), /imutável/);
  E.conferirMes(db, m.id, null, 'ok');
  assert.throws(() => E.conferirMes(db, m.id, null, 'de novo'), /conferido/);
  assert.equal(H.garantirAdmissao(db), 2);
  assert.throws(() => db.prepare('DELETE FROM funcionario_historico').run(), /imutável/);
  db.close();
});

// ---------- HTTP (demonstração) ----------
let app, base;
test.before(async () => { app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: true, agendador: false, silencioso: true }); base = `http://127.0.0.1:${app.porta}`; });
test.after(() => app.parar());
function cliente() {
  const c = { cookie: '', csrf: '', loja: '' };
  c.req = async (metodo, url, corpo) => {
    const h = { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(c.loja ? { 'X-Estabelecimento': c.loja } : {}) };
    let body; if (corpo !== undefined) { body = JSON.stringify(corpo); h['Content-Type'] = 'application/json'; }
    const r = await fetch(base + url, { method: metodo, headers: h, body });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    return { status: r.status, dados: (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.text() };
  };
  c.entrar = async login => { const r = await c.req('POST', '/api/login', { login, senha: SENHAS_DEMO[login] }); assert.equal(r.status, 200); c.csrf = r.dados.csrf; };
  return c;
}
const db = () => app.db;
const loja = nome => db().prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(nome).id;
const idDe = nome => db().prepare('SELECT id FROM funcionarios WHERE nome = ?').get(nome).id;
const encerrada = () => E.temporadas(db()).find(t => t.status === 'encerrada');

test('temporada: transferido conta uma vez; desligado preservado no período em que foi elegível', () => {
  const t = encerrada();
  const ps = E.montarParticipantes(db(), t, null, E.parametros(db()), D.hoje()).participantes;
  assert.equal(ps.filter(p => p.nome === 'Otávio Demo').length, 1, 'transferido aparece uma única vez');
  const tales = ps.find(p => p.nome === 'Tales Demo');
  assert.ok(tales && tales.lotacao.desligadoNoPeriodo, 'desligado entra no período em que esteve ativo');
  assert.equal(tales.estabelecimento_id, loja('Loja 2'));
  const atual = E.calcular(db(), {}).participantes;
  assert.ok(!atual.some(p => p.nome === 'Tales Demo'), 'desligado não entra em períodos posteriores');
  const ulisses = atual.find(p => p.nome === 'Ulisses Demo');
  assert.ok(ulisses && ulisses.integracao, 'readmitido volta em integração');
});

test('pontos: atribuídos à loja de lotação na data do evento', () => {
  const pts = db().prepare('SELECT * FROM ev_pontos WHERE funcionario_id IS NOT NULL').all();
  assert.ok(pts.length > 10);
  // Fora de qualquer vínculo registrado (evento anterior à admissão), vale a loja do cadastro.
  const lojaEm = (fid, data) => { const f = db().prepare('SELECT * FROM funcionarios WHERE id = ?').get(fid); return H.lotacaoEm(H.segmentos(H.eventosDe(db(), fid), f), data)?.estabelecimento_id || f.estabelecimento_id; };
  const otavio = idDe('Otávio Demo');
  assert.ok(pts.some(p => p.funcionario_id === otavio && p.estabelecimento_id === loja('Loja 2')));

  for (const p of pts) assert.equal(p.estabelecimento_id, lojaEm(p.funcionario_id, p.data), `ponto ${p.chave} na loja da data`);
});

test('histórico funcional via API: permissões, justificativa, correção auditável e temporada encerrada intocada', async () => {
  const adm = cliente(); await adm.entrar('admin');
  const ger = cliente(); await ger.entrar('gerente1');
  const t = encerrada(), antes = db().prepare('SELECT resultado FROM ev_temporadas WHERE id = ?').get(t.id).resultado;
  const fabio = idDe('Fábio Demo');
  assert.equal((await ger.req('POST', `/api/funcionarios/${fabio}/historico`, { tipo: 'transferencia', vigencia: D.hoje(), estabelecimento_id: loja('Loja 2'), justificativa: 'x' })).status, 403);
  assert.equal((await adm.req('POST', `/api/funcionarios/${fabio}/historico`, { tipo: 'transferencia', vigencia: D.hoje(), estabelecimento_id: loja('Loja 2') })).status, 400);
  // Transferência retroativa dentro da temporada encerrada: aceita com aviso; o resultado congelado não muda.
  const r = await adm.req('POST', `/api/funcionarios/${fabio}/historico`, { tipo: 'transferencia', vigencia: D.somarDias(t.inicio, 5), estabelecimento_id: loja('Loja 2'), justificativa: 'Teste fictício' });
  assert.equal(r.status, 200); assert.ok(r.dados.avisos.some(a => /encerrada/.test(a)));
  assert.equal(db().prepare('SELECT resultado FROM ev_temporadas WHERE id = ?').get(t.id).resultado, antes);
  assert.equal(db().prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(fabio).estabelecimento_id, loja('Loja 2'));
  // Correção: anula a transferência (o registro permanece com a marca de anulado) e o cadastro volta à Loja 1.
  const c = await adm.req('POST', `/api/funcionarios/${fabio}/historico`, { tipo: 'correcao', corrige_id: r.dados.id, justificativa: 'Lançada por engano (teste)' });
  assert.equal(c.status, 200);
  assert.equal(db().prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(fabio).estabelecimento_id, loja('Loja 1'));
  const tl = (await adm.req('GET', `/api/funcionarios/${fabio}/historico`)).dados;
  const tr = tl.itens.find(i => i.id === r.dados.id);
  assert.ok(tr.anulado && tr.responsavel && tr.justificativa === 'Teste fictício');
  assert.equal((await adm.req('POST', `/api/funcionarios/${fabio}/historico`, { tipo: 'correcao', corrige_id: r.dados.id, justificativa: 'de novo' })).status, 409);
  // Gerente registra progressão de carreira na própria loja; não acessa funcionário de outra loja.
  assert.equal((await ger.req('POST', `/api/funcionarios/${fabio}/historico`, { tipo: 'carreira', vigencia: D.hoje(), nivel_carreira: 'pleno', justificativa: 'Teste fictício' })).status, 200);
  assert.equal((await ger.req('GET', `/api/funcionarios/${idDe('Nina Demo')}/historico`)).status, 403);
  // Linha do tempo inclui a trajetória com transferência e o desligamento/readmissão de quem os teve.
  const ul = (await adm.req('GET', `/api/funcionarios/${idDe('Ulisses Demo')}/historico`)).dados;
  assert.ok(['admissao', 'desligamento', 'readmissao'].every(tp => ul.itens.some(i => i.tipo === tp)));
  assert.ok(ul.segmentos.some(s => !s.ativo));
});

test('cadastro: mudança de loja/função pelo formulário vira evento datado (sem sobrescrever a trajetória)', async () => {
  const adm = cliente(); await adm.entrar('admin');
  const id = idDe('Lia Demo'), f = (await adm.req('GET', `/api/funcionarios/${id}`)).dados;
  const n0 = H.eventosDe(db(), id).length;
  const vend = db().prepare("SELECT id FROM funcoes WHERE nome = 'Vendedor'").get().id;
  assert.equal((await adm.req('POST', '/api/funcionarios', { ...f, funcao_id: vend, justificativa_historico: 'Teste fictício' })).status, 200);
  const evs = H.eventosDe(db(), id);
  assert.equal(evs.length, n0 + 1);
  assert.equal(evs.at(-1).tipo, 'funcao'); assert.equal(evs.at(-1).justificativa, 'Teste fictício');
  assert.equal(evs[0].tipo, 'admissao');
});

test('API: fechamentos, histórico agregado, Marco Zero e privacidade', async () => {
  const adm = cliente(); await adm.entrar('admin');
  const fs = (await adm.req('GET', '/api/evolution/fechamentos')).dados;
  assert.ok(fs.length >= 2 && fs.every(m => m.metodologia && m.parametros_versao != null));
  const mes = fs[0].mes;
  assert.equal((await adm.req('POST', '/api/evolution/fechamentos', { mes })).dados.jaFechado, true, 'sem fechamento duplicado');
  for (const ag of R.AGREGACOES) {
    const h = (await adm.req('GET', `/api/evolution/historico?agregacao=${ag}`)).dados;
    assert.equal(h.agregacao, ag); assert.equal(h.meta, 90);
    assert.ok(h.series[loja('Loja 1')].length && h.series.mundial, ag);
  }
  const mens = (await adm.req('GET', '/api/evolution/historico?agregacao=mensal')).dados;
  assert.ok(mens.mudancasMetodologia.length >= 1, 'marca a mudança de metodologia (simulado → atual)');
  assert.ok(mens.simulado, 'demonstração sinaliza meses simulados');
  assert.ok(mens.series[loja('Loja 2')].some(p => p.valor == null), 'lacuna mantida vazia');
  const mz = (await adm.req('GET', '/api/evolution/marco-zero')).dados;
  assert.ok(mz.consolidado.modulos.length && mz.lojas.length === 2);
  assert.ok(mz.lojas.every(l => l.iem && l.iem.inicial && l.iem.atual && l.iem.meta === 90));
  // Gerente: só a própria loja; com comparação, as demais aparecem apenas como índice coletivo.
  const ger = cliente(); await ger.entrar('gerente1');
  const hg = (await ger.req('GET', '/api/evolution/historico')).dados;
  assert.deepEqual(Object.keys(hg.series), [loja('Loja 1')]);
  assert.equal((await ger.req('POST', '/api/evolution/fechamentos', {})).status, 403);
  const hc = (await ger.req('GET', '/api/evolution/historico?comparar=1')).dados;
  assert.ok(hc.series[loja('Loja 2')]);
  const func = cliente(); await func.entrar('carla');
  assert.equal((await func.req('GET', '/api/evolution/historico')).status, 403);
  const meu = (await func.req('GET', '/api/evolution/meu')).dados;
  assert.ok(Array.isArray(meu.marcoZero));
});
