'use strict';
// Academia 2.3 — S1 (importada ≠ revisada por pessoa), S6 (exportação compartilhável sem gabaritos) e painel de prontidão.
// Sempre em bases TEMPORÁRIAS com dados fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { iniciar } = require('../servidor');
const AX = require('../src/modulos/academia_intercambio');
const A = require('../src/modulos/academia');
const PR = require('../src/modulos/academia_prontidao');
const BQ = require('../src/modulos/banco_questoes');
const { gravarConfig } = require('../src/db');

const ADMIN = { id: 'adm-teste', nome: 'Administração (teste)', papel: 'admin' }, GERENTE = { id: 'ger-teste', nome: 'Gerência (teste)', papel: 'gerente' };
const temporarios = [], abertos = [];
test.after(() => { for (const a of abertos) try { a.parar(); } catch { /* já parado */ } for (const d of temporarios) try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* preso no Windows */ } });
async function base() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'acad23_')); temporarios.push(d);
  const arq = path.join(d, 'b.db');
  let app = await iniciar({ porta: 0, arquivoBanco: arq, demo: false, agendador: false, silencioso: true });
  require('../seed/base').carregarBase(app.db, { aprovarDemo: false }); app.parar();
  app = await iniciar({ porta: 0, arquivoBanco: arq, demo: false, agendador: false, silencioso: true }); abertos.push(app);
  return { db: app.db, ctx: { dirDados: d, ambiente: 'producao' } };
}
const vazio = extra => ({ formato: 'academia-mundial/2', pacote: { id: 'TESTE-23', versao: '1', gerado_em: '2026-12-11', autor: 'teste', base_esperada: null, descricao: 'fictício' }, ...extra });
function aplicarJustificativa(db, ctx, codigo, texto) {
  const q = db.prepare('SELECT * FROM questoes WHERE codigo = ?').get(codigo);
  const pk = vazio({ questoes: [{ codigo, versao_base: q.versao, mesclar: true, justificativa: texto, portao: null }] });
  const p = AX.planejar(db, pk); AX.aplicar(db, pk, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx });
  return db.prepare('SELECT * FROM questoes WHERE id = ?').get(q.id);
}

test('S1: pacote marca importada_em (não revisão humana); aprovação exige revisão humana registrada depois da importação', async () => {
  const { db, ctx } = await base();
  const q = aplicarJustificativa(db, ctx, 'AT-0010', 'Justificativa revisada por pacote (fictícia).');
  assert.ok(q.importada_em); assert.equal(q.revisao_humana_em, null);
  assert.equal(A.listarQuestoes(db, {}, { comGabarito: true }).find(x => x.id === q.id).revisao_pendente, true);
  // Banco preliminar do código continua sem sobrescrever a versão importada.
  gravarConfig(db, 'banco_questoes_rev', { impressao: 'forcar' }); BQ.revisar(db);
  assert.equal(db.prepare('SELECT justificativa FROM questoes WHERE id = ?').get(q.id).justificativa, 'Justificativa revisada por pacote (fictícia).');
  // rascunho → revisão → aprovado: recusado sem revisão humana
  A.mudarStatus(db, 'questoes', q.id, 'revisao', ADMIN);
  assert.throws(() => A.mudarStatus(db, 'questoes', q.id, 'aprovado', ADMIN), e => e.status === 409 && /revisão humana/.test(e.message));
  // Registro de revisão: só administração; nota obrigatória
  assert.throws(() => A.registrarRevisaoHumana(db, q.id, GERENTE, 'Conferi enunciado e alternativas.'), e => e.status === 403);
  assert.throws(() => A.registrarRevisaoHumana(db, q.id, ADMIN, 'ok'), e => e.status === 422);
  const r = A.registrarRevisaoHumana(db, q.id, ADMIN, 'Conferi enunciado, alternativas, gabarito e explicações (teste).');
  assert.equal(r.revisao_humana_por, ADMIN.nome);
  assert.equal(db.prepare('SELECT status FROM questoes WHERE id = ?').get(q.id).status, 'revisao', 'registrar revisão não aprova');
  assert.equal(A.mudarStatus(db, 'questoes', q.id, 'aprovado', ADMIN).status, 'aprovado');
  // Nova importação posterior → revisão volta a ficar pendente (aprovada vira conflito no plano; testa em outra questão em rascunho)
  const q2 = aplicarJustificativa(db, ctx, 'AT-0011', 'Primeira versão por pacote (fictícia).');
  A.registrarRevisaoHumana(db, q2.id, ADMIN, 'Revisão registrada antes da segunda importação.');
  const q3 = aplicarJustificativa(db, ctx, 'AT-0011', 'Segunda versão por pacote (fictícia).');
  assert.equal(A.listarQuestoes(db, {}, { comGabarito: true }).find(x => x.id === q3.id).revisao_pendente, true, 'importação posterior exige nova revisão');
});

test('S1: edição humana na plataforma registra quem revisou; questão sem pacote aprova como antes', async () => {
  const { db } = await base();
  const q = db.prepare("SELECT * FROM questoes WHERE codigo = 'AT-0012'").get();
  A.mudarStatus(db, 'questoes', q.id, 'revisao', ADMIN);
  assert.equal(A.mudarStatus(db, 'questoes', q.id, 'aprovado', ADMIN).status, 'aprovado', 'sem importada_em, regra anterior');
  const atual = db.prepare('SELECT * FROM questoes WHERE id = ?').get(q.id);
  A.salvarQuestao(db, { id: q.id, modulo: atual.modulo, competencia_id: atual.competencia_id, dificuldade: atual.dificuldade, tipo: atual.tipo, enunciado: atual.enunciado + ' ',
    alternativas: JSON.parse(atual.alternativas), gabarito: JSON.parse(atual.gabarito), justificativa: atual.justificativa }, ADMIN);
  const d = db.prepare('SELECT revisao_humana_em, revisao_humana_por FROM questoes WHERE id = ?').get(q.id);
  assert.ok(d.revisao_humana_em); assert.equal(d.revisao_humana_por, ADMIN.nome);
});

test('S1: reversão de lote restaura importada_em', async () => {
  const { db, ctx } = await base();
  const q0 = db.prepare("SELECT * FROM questoes WHERE codigo = 'AT-0013'").get();
  const pk = vazio({ questoes: [{ codigo: 'AT-0013', versao_base: q0.versao, mesclar: true, justificativa: 'Revisada (fictícia).', portao: null }] });
  const p = AX.planejar(db, pk); const r = AX.aplicar(db, pk, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx });
  assert.ok(db.prepare('SELECT importada_em FROM questoes WHERE id = ?').get(q0.id).importada_em);
  AX.reverter(db, r.lote, { usuario: ADMIN, ...ctx });
  const d = db.prepare('SELECT importada_em, revisao_humana_em, justificativa FROM questoes WHERE id = ?').get(q0.id);
  assert.equal(d.importada_em, q0.importada_em ?? null); assert.equal(d.revisao_humana_em, q0.revisao_humana_em ?? null); assert.equal(d.justificativa, q0.justificativa);
});

test('S6: exportação compartilhável sem gabaritos; reimportá-la é recusado; exportação completa continua restrita', async () => {
  const { db } = await base();
  const comp = AX.exportar(db, { usuario: ADMIN, compartilhavel: true });
  assert.ok(comp.questoes.length > 0);
  for (const q of comp.questoes) for (const k of ['gabarito', 'justificativa', 'explicacoes']) assert.equal(q[k], '[restrito à administração]');
  assert.match(comp.pacote.descricao, /COMPARTILHÁVEL/);
  const erros = AX.validarEsquema(comp);
  assert.ok(erros.some(e => /exportação compartilhável/.test(e)), 'pacote com a marca é recusado');
  const completa = AX.exportar(db, { usuario: ADMIN });
  assert.match(completa.pacote.descricao, /RESTRITA À ADMINISTRAÇÃO/);
  assert.ok(completa.questoes.some(q => q.gabarito !== '[restrito à administração]' && q.gabarito != null));
});

test('Prontidão: somente leitura; base nova = pendências; aula aprovada com material e regra vigente melhora o painel', async () => {
  const { db } = await base();
  const contar = () => db.prepare('SELECT (SELECT COUNT(*) FROM acad_nos) + (SELECT COUNT(*) FROM conteudos) + (SELECT COUNT(*) FROM questoes) + (SELECT COUNT(*) FROM auditoria) n').get().n;
  const antes = contar();
  const p = PR.prontidao(db);
  assert.equal(contar(), antes, 'não grava nada');
  assert.equal(p.resumo.pronta, false);
  assert.ok(p.resumo.bloqueantes >= 3);
  for (const v of p.verificacoes) assert.ok(['ok', 'atencao', 'pendente', 'info'].includes(v.situacao) && v.titulo && v.detalhe);
  assert.equal(p.verificacoes.find(v => v.titulo.startsWith('Regras de aplicação')).tela, 'academia_matriz'); assert.equal(p.verificacoes.find(v => v.titulo === 'Assinaturas do certificado').tela, 'certificados');
  assert.ok(p.questoes.bancos.length > 0 && p.questoes.bancos.every(b => b.prova_possivel === false), 'sem questões aprovadas, nenhuma prova possível');
  // aprova uma questão objetiva com competência → prova possível naquele módulo
  const q = db.prepare("SELECT id, modulo FROM questoes WHERE competencia_id IS NOT NULL AND tipo IN ('multipla','vf','situacional') LIMIT 1").get();
  A.mudarStatus(db, 'questoes', q.id, 'revisao', ADMIN); A.mudarStatus(db, 'questoes', q.id, 'aprovado', ADMIN);
  assert.equal(PR.prontidao(db).questoes.bancos.find(b => b.modulo === q.modulo).prova_possivel, true);
});

test('Transferência homologação → produção: exporta só aprovados; conflito só de versão resolvido com "usar_pacote" (explícito); tudo entra como rascunho com revisão pendente', async () => {
  const H = await base(), P = await base();
  // Homologação: revisão por pacote + revisão humana + aprovação
  const q = aplicarJustificativa(H.db, H.ctx, 'AT-0020', 'Justificativa homologada (fictícia).');
  A.registrarRevisaoHumana(H.db, q.id, ADMIN, 'Conferida na homologação (teste fictício).');
  A.mudarStatus(H.db, 'questoes', q.id, 'revisao', ADMIN); A.mudarStatus(H.db, 'questoes', q.id, 'aprovado', ADMIN);
  const pk = AX.exportar(H.db, { usuario: ADMIN, somenteAprovados: true });
  assert.deepEqual(pk.questoes.map(x => x.codigo), ['AT-0020'], 'só o aprovado'); assert.equal(pk.nos.length, 0);
  assert.match(pk.pacote.descricao, /SOMENTE ITENS APROVADOS/);
  // Produção: sem resolução → conflito de versão
  const p1 = AX.planejar(P.db, pk);
  assert.equal(p1.itens[0].acao, 'CONFLITO'); assert.ok(p1.avisos.some(a => /outra base/.test(a)));
  // Resolução geral só vale para pacote de outra base: na própria base H é recusada
  const ph = AX.planejar(H.db, AX.exportar(H.db, { usuario: ADMIN }), { resolucoes: { '*:versao': 'usar_pacote' } });
  assert.ok(ph.erros.some(e => /outra base/.test(e)));
  // Com a decisão explícita: ATUALIZAR, aplicado como rascunho, revisão humana pendente na produção
  const p2 = AX.planejar(P.db, pk, { resolucoes: { '*:versao': 'usar_pacote' } });
  assert.equal(p2.itens[0].acao, 'ATUALIZAR'); assert.equal(p2.itens[0].resolucao, 'usar_pacote');
  AX.aplicar(P.db, pk, { hash_plano: p2.hash_plano, resolucoes: { '*:versao': 'usar_pacote' }, usuario: ADMIN, ...P.ctx });
  const qp = P.db.prepare("SELECT * FROM questoes WHERE codigo = 'AT-0020'").get();
  assert.equal(qp.justificativa, 'Justificativa homologada (fictícia).'); assert.equal(qp.status, 'rascunho');
  assert.ok(qp.importada_em); assert.equal(qp.revisao_humana_em, null, 'a revisão da homologação não viaja');
  // Item aprovado na produção continua em conflito mesmo com "usar_pacote"
  const q2 = P.db.prepare("SELECT id FROM questoes WHERE codigo = 'AT-0021'").get();
  A.mudarStatus(P.db, 'questoes', q2.id, 'revisao', ADMIN); A.mudarStatus(P.db, 'questoes', q2.id, 'aprovado', ADMIN);
  const pq = { ...AX.exportar(H.db, { usuario: ADMIN }).questoes.find(x => x.codigo === 'AT-0021'), justificativa: 'Outra (fictícia).', versao_base: 5 };
  const p3 = AX.planejar(P.db, vazio({ questoes: [pq] }), { resolucoes: { '*:versao': 'usar_pacote' } });
  assert.equal(p3.itens[0].acao, 'CONFLITO');
});
