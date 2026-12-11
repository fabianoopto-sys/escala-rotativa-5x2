'use strict';
// Academia 1.3 — Fases 1 e 2: identidade estável (migração 013), proteção da revisão humana e intercâmbio "academia-mundial/2".
// Testes T1–T15 do plano de importação idempotente, sempre em bases TEMPORÁRIAS com conteúdo preliminar do código e dados fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { iniciar } = require('../servidor');
const { SENHAS_DEMO } = require('../seed/demo');
const AX = require('../src/modulos/academia_intercambio');
const AI = require('../src/modulos/academia_identidade');
const AE = require('../src/modulos/academia_estrutura');
const A = require('../src/modulos/academia');
const BQ = require('../src/modulos/banco_questoes');
const { gravarConfig } = require('../src/db');

const ADMIN = { id: 'adm-teste', nome: 'Administração (teste)', papel: 'admin' }, GERENTE = { id: 'ger-teste', nome: 'Gerência (teste)', papel: 'gerente' };
const temporarios = [];
const pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'acad_v2_')); temporarios.push(d); return d; };
const abertos = [];
test.after(() => { for (const a of abertos) try { a.parar(); } catch { /* já parado */ } for (const d of temporarios) try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* arquivo preso no Windows */ } });

// Base canônica: montada como numa implantação real (carga base + inicialização completa), sem dados da demonstração.
async function baseCanonica() {
  const arq = path.join(pasta(), 'canonica.db');
  let app = await iniciar({ porta: 0, arquivoBanco: arq, demo: false, agendador: false, silencioso: true });
  require('../seed/base').carregarBase(app.db, { aprovarDemo: false }); app.parar();
  app = await iniciar({ porta: 0, arquivoBanco: arq, demo: false, agendador: false, silencioso: true }); abertos.push(app);
  return { app, db: app.db, ctx: { dirDados: path.dirname(arq), ambiente: 'producao' } };
}
async function baseDemo() {
  const arq = path.join(pasta(), 'demo.db');
  const app = await iniciar({ porta: 0, arquivoBanco: arq, demo: true, agendador: false, silencioso: true }); abertos.push(app);
  return { app, db: app.db, ctx: { dirDados: path.dirname(arq), ambiente: 'demonstracao' } };
}
const TABELAS = ['acad_nos', 'acad_no_versoes', 'conteudos', 'conteudo_versoes', 'questoes', 'questao_versoes', 'acad_materiais', 'acad_vinculos_historico', 'acad_matriz', 'acad_importacoes', 'acad_progresso', 'provas', 'respostas', 'certificados', 'auditoria', 'config'];
// Impressão digital do conteúdo completo das tabelas (não só a contagem).
const digital = db => Object.fromEntries(TABELAS.map(t => [t, crypto.createHash('sha256').update(JSON.stringify(db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all())).digest('hex')]));
const clone = o => JSON.parse(JSON.stringify(o));
const vazio = extra => ({ formato: AX.FORMATO, pacote: { id: 'SINTETICO-TESTE', versao: '0.0.1', gerado_em: '2026-12-07', autor: 'Teste automatizado (fictício)' }, nos: [], materiais: [], questoes: [], matriz: [], arquivar: [], ...extra });
const aplicarTudo = (db, ctx, pacote, op = {}) => { const p = AX.planejar(db, pacote, op); return AX.aplicar(db, pacote, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx, ...op }); };
const AULA_CULTURA = db => db.prepare("SELECT n.* FROM acad_nos n JOIN acad_escolas e ON e.id = n.escola_id WHERE e.codigo = 'cultura' AND n.nivel = 'aula' AND n.modelo = 0 ORDER BY n.chave LIMIT 1").get();

// Pacote sintético: trilha → curso → módulo → aula novos, 2 materiais (1 na aula nova, 1 numa aula existente), 1 questão nova vinculada.
function pacoteSintetico(db) {
  const aulaExistente = AULA_CULTURA(db);
  const T = 'atendimento/trilha:trilha-sintetica-de-teste';
  return vazio({
    nos: [
      { chave: T, pai: null, escola: 'atendimento', nivel: 'trilha', versao_base: null, titulo: 'Trilha sintética de teste', ordem: 50 },
      { chave: `${T}/curso:curso-sintetico`, pai: T, nivel: 'curso', versao_base: null, titulo: 'Curso sintético', carga_min: 30, competencias: ['AP01'], funcoes: ['Vendedor'] },
      { chave: `${T}/curso:curso-sintetico/modulo:modulo-sintetico`, pai: `${T}/curso:curso-sintetico`, nivel: 'modulo', versao_base: null, titulo: 'Módulo sintético' },
      { chave: `${T}/curso:curso-sintetico/modulo:modulo-sintetico/aula:aula-sintetica`, pai: `${T}/curso:curso-sintetico/modulo:modulo-sintetico`, nivel: 'aula', versao_base: null, titulo: 'Aula sintética', carga_min: 10 },
    ],
    materiais: [
      { codigo: 'MAT-AT-T001', versao_base: null, tipo: 'texto', titulo: 'Texto sintético', corpo: 'Conteúdo fictício para teste.', minutos: 5, vinculos: [{ no: `${T}/curso:curso-sintetico/modulo:modulo-sintetico/aula:aula-sintetica`, ordem: 1 }] },
      { codigo: 'MAT-CU-T002', versao_base: null, tipo: 'exercicio', titulo: 'Atividade sintética', corpo: 'Critérios fictícios.', vinculos: [{ no: aulaExistente.chave, ordem: 9 }] },
    ],
    questoes: [{ codigo: 'AT-T001', versao_base: null, banco: 'atendimento', tipo: 'multipla', dificuldade: 1, competencia: 'AP01', enunciado: 'Pergunta fictícia de teste?', alternativas: ['Alternativa A', 'Alternativa B', 'Alternativa C'], gabarito: 1, justificativa: 'Justificativa fictícia.',
      vinculos: [{ no: `${T}/curso:curso-sintetico/modulo:modulo-sintetico/aula:aula-sintetica`, ordem: 100 }] }],
  });
}

// ======================= Fase 1 =======================
test('F1: migração 013 — 151 chaves iguais ao cálculo da exportação RC1, únicas e imutáveis; renomear não muda a chave', async () => {
  const { db } = await baseCanonica();
  const r = AI.relatorioColisoes(db);
  assert.equal(r.nos, 151); assert.equal(r.distintas, 151); assert.equal(r.colisoes.length, 0);
  const nos = db.prepare('SELECT id, chave, titulo FROM acad_nos').all();
  assert.ok(nos.every(n => n.chave && AI.RE_CHAVE.test(n.chave)), 'todas as chaves preenchidas e válidas');
  assert.equal(new Set(nos.map(n => n.chave)).size, 151);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM acad_nos WHERE chave LIKE '%~%'").get().n, 0, 'sem sufixos de colisão');
  const aula = AULA_CULTURA(db);
  AE.editarNo(db, aula.id, { titulo: aula.titulo + ' (revisada)' }, ADMIN);
  assert.equal(db.prepare('SELECT chave FROM acad_nos WHERE id = ?').get(aula.id).chave, aula.chave, 'E7 corrigido: renomear não muda a chave');
  assert.throws(() => db.prepare('UPDATE acad_nos SET chave = ? WHERE id = ?').run('x/trilha:y', aula.id), /imutável/);
  // Novo item recebe a chave na criação; título repetido entre irmãos recebe sufixo ~2 (registrado).
  const pai = db.prepare('SELECT * FROM acad_nos WHERE id = ?').get(aula.pai_id);
  const n1 = AE.criarNo(db, { escola_id: pai.escola_id, pai_id: pai.id, nivel: 'aula', titulo: 'Aula repetida fictícia' }, ADMIN).id;
  const n2 = AE.criarNo(db, { escola_id: pai.escola_id, pai_id: pai.id, nivel: 'aula', titulo: 'Aula repetida fictícia' }, ADMIN).id;
  const k1 = db.prepare('SELECT chave FROM acad_nos WHERE id = ?').get(n1).chave, k2 = db.prepare('SELECT chave FROM acad_nos WHERE id = ?').get(n2).chave;
  assert.equal(k1, `${pai.chave}/aula:aula-repetida-ficticia`); assert.equal(k2, `${k1}~2`);
});

test('F1: códigos MAT permanentes, determinísticos entre bases, imutáveis; materiais novos recebem código na criação', async () => {
  const b1 = await baseCanonica(), b2 = await baseCanonica();
  const mapa = db => db.prepare("SELECT c.codigo, c.titulo, (SELECT n.chave FROM acad_materiais m JOIN acad_nos n ON n.id = m.no_id WHERE m.tipo = 'conteudo' AND m.ref_id = c.id ORDER BY n.chave LIMIT 1) AS no FROM conteudos c ORDER BY c.codigo").all();
  const m1 = mapa(b1.db), m2 = mapa(b2.db);
  assert.equal(m1.length, 60); assert.ok(m1.every(x => /^MAT-[A-Z]{2}-\d{4}$/.test(x.codigo)));
  assert.deepEqual(m1, m2, 'mesmo conteúdo → mesmos códigos em bases diferentes');
  const c = b1.db.prepare('SELECT id FROM conteudos LIMIT 1').get().id;
  assert.throws(() => b1.db.prepare('UPDATE conteudos SET codigo = ? WHERE id = ?').run('MAT-XX-9999', c), /imutável/);
  const novo = A.salvarConteudo(b1.db, { modulo: 'atendimento', titulo: 'Material fictício novo', tipo: 'texto', corpo: 'x' }, ADMIN);
  assert.match(novo.codigo, /^MAT-AT-\d{4}$/);
  A.salvarConteudo(b1.db, { id: novo.id, modulo: 'atendimento', titulo: 'Material fictício novo', tipo: 'texto', corpo: 'y' }, ADMIN); // gera a versão anterior no histórico
  assert.equal(b1.db.prepare('SELECT codigo FROM conteudos WHERE id = ?').get(novo.id).codigo, novo.codigo, 'edição não muda o código');
  assert.throws(() => b1.db.prepare('DELETE FROM conteudo_versoes').run(), /não pode ser excluído/);
  assert.throws(() => b1.db.prepare("UPDATE conteudo_versoes SET snapshot = '{}'").run(), /imutável/);
});

test('F1: revisão humana preservada (E8) — revisar() não sobrescreve questão editada por pessoa; AT-9001 com snapshot inicial; código repetido = 409', async () => {
  const { db } = await baseCanonica();
  const q = db.prepare("SELECT * FROM questoes WHERE codigo = 'AT-0001'").get();
  assert.equal(q.autor, BQ.AUTOR);
  A.salvarQuestao(db, { id: q.id, modulo: q.modulo, tipo: q.tipo, dificuldade: q.dificuldade, enunciado: 'Enunciado revisado por pessoa (fictício)?', alternativas: JSON.parse(q.alternativas), gabarito: JSON.parse(q.gabarito), justificativa: q.justificativa }, ADMIN);
  const editada = db.prepare('SELECT * FROM questoes WHERE id = ?').get(q.id);
  assert.ok(editada.revisao_humana_em, 'edição humana marcada');
  gravarConfig(db, 'banco_questoes_rev', { impressao: 'forcar-nova-revisao' }); // simula nova versão do banco preliminar no código
  const r = BQ.revisar(db);
  assert.ok(r.preservadas >= 1, 'revisão contou a preservação');
  assert.equal(db.prepare('SELECT enunciado FROM questoes WHERE id = ?').get(q.id).enunciado, 'Enunciado revisado por pessoa (fictício)?', 'texto humano permanece');
  assert.equal(db.prepare('SELECT versao FROM questoes WHERE id = ?').get(q.id).versao, editada.versao, 'nenhuma versão nova sobrescrevendo');
  const at9001 = db.prepare("SELECT * FROM questoes WHERE codigo = 'AT-9001'").get();
  assert.ok(db.prepare('SELECT 1 FROM questao_versoes WHERE questao_id = ? AND versao = ?').get(at9001.id, at9001.versao), 'AT-9001 com snapshot da versão vigente');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM questoes q WHERE NOT EXISTS (SELECT 1 FROM questao_versoes v WHERE v.questao_id = q.id AND v.versao = q.versao)').get().n, 0);
  assert.throws(() => A.salvarQuestao(db, { codigo: 'AT-0001', modulo: 'atendimento', tipo: 'aberta', dificuldade: 1, enunciado: 'Duplicada fictícia' }, ADMIN), e => e.status === 409 && /AT-0001/.test(e.message));
  assert.throws(() => db.prepare("UPDATE questoes SET codigo = 'AT-7777' WHERE id = ?").run(q.id), /imutável/);
});

test('F1: importador /1 não duplica mais estrutura existente (recusa com orientação para o /2); vínculos removidos ficam no histórico', async () => {
  const { db } = await baseCanonica();
  const trilha = db.prepare("SELECT n.titulo FROM acad_nos n JOIN acad_escolas e ON e.id = n.escola_id WHERE e.codigo = 'atendimento' AND n.nivel = 'trilha' AND n.modelo = 0 LIMIT 1").get();
  const r = AE.importar(db, { formato: 'academia-mundial/1', escola: 'atendimento', trilhas: [{ titulo: trilha.titulo, cursos: [] }] }, { aplicar: true, usuario: ADMIN });
  assert.equal(r.aplicado, false); assert.ok(r.erros.some(e => /academia-mundial\/2/.test(e)));
  const m = db.prepare('SELECT * FROM acad_materiais LIMIT 1').get();
  AE.desvincular(db, m.id);
  const h = db.prepare("SELECT * FROM acad_vinculos_historico WHERE vinculo_id = ? ORDER BY id").all(m.id);
  assert.deepEqual(h.map(x => x.evento), ['criado', 'removido'], 'criação e remoção registradas');
  assert.throws(() => db.prepare('DELETE FROM acad_vinculos_historico').run(), /não pode ser excluído/);
});

// ======================= Fase 2: T1–T15 =======================
test('T1: exportação v2 da base canônica reimportada → 335 IGNORAR (151 + 60 + 124), sem inserir nem atualizar', async () => {
  const { db } = await baseCanonica();
  const ex = AX.exportar(db);
  const antes = digital(db);
  const p = AX.planejar(db, clone(ex));
  assert.ok(p.valido, JSON.stringify(p.erros));
  assert.equal(p.contagens.no.IGNORAR, 151); assert.equal(p.contagens.material.IGNORAR, 60); assert.equal(p.contagens.questao.IGNORAR, 124);
  assert.equal(p.contagens.no.IGNORAR + p.contagens.material.IGNORAR + p.contagens.questao.IGNORAR, 335);
  assert.equal(p.contagens.vinculo.IGNORAR, 56); assert.equal(p.contagens.matriz.IGNORAR, 18);
  assert.equal(p.total.INSERIR + p.total.ATUALIZAR + p.total.CONFLITO + p.total.BLOQUEAR, 0);
  assert.deepEqual(digital(db), antes, 'o plano não grava nada');
  // Exportação no formato da RC1 original (sem códigos de material) convertida pelo adaptador: mesmo resultado.
  const { converter } = require('../ferramentas/academia_rc1_para_v2');
  const rc1 = { versao_plataforma: '1.0.0-rc1', nos: ex.nos.map(n => ({ chave: n.chave, escola: n.escola, nivel: n.nivel, titulo: n.titulo, descricao: n.descricao, objetivos: n.objetivos, criterios: n.criterios, carga_min: n.carga_min, prerequisitos: [], funcoes: n.funcoes, competencias: n.competencias, versao: n.versao_base, status: 'rascunho', modelo: n.modelo, ordem: n.ordem })),
    materiais: ex.materiais.map(m => ({ titulo: m.titulo, modulo: m.modulo, tipo: m.tipo, corpo: m.corpo, url: m.url, minutos: m.minutos, competencia: m.competencia || '', versao: m.versao_base, status: 'rascunho', vinculado_a: m.vinculos.map(v => v.no) })),
    matriz: ex.matriz };
  const banco = { questoes: ex.questoes.map(q => ({ codigo: q.codigo, versao: q.versao_base, status: 'rascunho', banco: q.banco, competencia_codigo: q.competencia, subcompetencia: q.subcompetencia, dificuldade: q.dificuldade, tipo: q.tipo, objetivo: q.objetivo, enunciado: q.enunciado, alternativas: q.alternativas, gabarito: q.gabarito, justificativa: q.justificativa, explicacoes: q.explicacoes, referencia: q.referencia })) };
  const p2 = AX.planejar(db, converter(rc1, banco));
  assert.ok(p2.valido, JSON.stringify(p2.erros));
  assert.equal(p2.contagens.no.IGNORAR + p2.contagens.material.IGNORAR + p2.contagens.questao.IGNORAR, 335);
  assert.equal(p2.total.INSERIR + p2.total.ATUALIZAR + p2.total.CONFLITO + p2.total.BLOQUEAR, 0);
});

test('T2: mesmo pacote aplicado duas vezes → a segunda não grava nada; zero duplicidades', async () => {
  const { db, ctx } = await baseCanonica();
  const pk = pacoteSintetico(db);
  const p1 = AX.planejar(db, pk);
  assert.equal(p1.total.INSERIR, 4 + 2 + 1 + 3, JSON.stringify(p1.contagens)); // 4 nós, 2 materiais, 1 questão, 3 vínculos
  const r1 = AX.aplicar(db, pk, { hash_plano: p1.hash_plano, usuario: ADMIN, ...ctx });
  assert.equal(r1.aplicado, true); assert.ok(r1.backup, 'backup prévio criado');
  assert.ok(fs.existsSync(path.join(ctx.dirDados, 'backups', r1.backup)));
  const depois1 = digital(db);
  const p2 = AX.planejar(db, pk);
  assert.equal(p2.total.INSERIR + p2.total.ATUALIZAR, 0); assert.equal(p2.total.IGNORAR, p1.total.INSERIR);
  assert.ok(p2.jaAplicado?.length === 1, 'informa que o pacote já foi aplicado');
  const r2 = AX.aplicar(db, pk, { hash_plano: p2.hash_plano, usuario: ADMIN, ...ctx });
  assert.equal(r2.nadaAFazer, true);
  assert.deepEqual(digital(db), depois1, 'segunda aplicação: nenhuma linha alterada');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM acad_nos WHERE chave LIKE 'atendimento/trilha:trilha-sintetica-de-teste%'").get().n, 4);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM conteudos WHERE titulo = 'Texto sintético'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM questoes WHERE codigo = 'AT-T001'").get().n, 1);
  // Tudo em rascunho: a importação nunca aprova.
  assert.ok(db.prepare("SELECT status FROM acad_nos WHERE chave LIKE 'atendimento/trilha:trilha-sintetica-de-teste%'").all().every(x => x.status === 'rascunho'));
  assert.equal(db.prepare("SELECT status FROM questoes WHERE codigo = 'AT-T001'").get().status, 'rascunho');
  const lote = db.prepare('SELECT * FROM acad_importacoes').all();
  assert.equal(lote.length, 1); assert.equal(lote[0].hash_plano, p1.hash_plano); assert.equal(lote[0].backup, r1.backup);
  assert.ok(db.prepare('SELECT COUNT(*) n FROM acad_no_versoes WHERE lote_id = ?').get(lote[0].id).n >= 4, 'versões com o lote');
});

test('T3/T4: versão-base desatualizada ou edição local posterior → CONFLITO com diff de três vias; nada aplicado sem decisão', async () => {
  const { db, ctx } = await baseCanonica();
  const ex = AX.exportar(db);
  const aula = AULA_CULTURA(db);
  AE.editarNo(db, aula.id, { objetivos: 'Objetivo editado localmente (fictício).' }, GERENTE); // edição local depois da exportação
  const no = clone(ex.nos.find(n => n.chave === aula.chave)); no.descricao = 'Descrição proposta pelo pacote (fictícia).';
  const pk = vazio({ nos: [no] });
  const p = AX.planejar(db, pk);
  const it = p.itens.find(i => i.tipo === 'no');
  assert.equal(it.acao, 'CONFLITO'); assert.match(it.motivos.join(' '), /edição na base depois da versão 1/);
  assert.ok(it.tres_vias?.base && it.tres_vias?.local && it.tres_vias?.pacote, 'diff de três vias');
  assert.equal(it.tres_vias.local.objetivos, 'Objetivo editado localmente (fictício).');
  assert.equal(it.tres_vias.pacote.descricao, 'Descrição proposta pelo pacote (fictícia).');
  const antes = digital(db);
  assert.throws(() => AX.aplicar(db, pk, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx }), e => e.status === 409 && /conflito/i.test(e.message));
  assert.deepEqual(digital(db), antes);
  // Resolução explícita "manter_atual": o conflito não é aplicado e o plano fica sem nada a gravar.
  const p2 = AX.planejar(db, pk, { resolucoes: { [`no:${aula.chave}`]: 'manter_atual' } });
  assert.equal(p2.conflitosPendentes.length, 0);
  const r = AX.aplicar(db, pk, { hash_plano: p2.hash_plano, resolucoes: { [`no:${aula.chave}`]: 'manter_atual' }, usuario: ADMIN, ...ctx });
  assert.equal(r.nadaAFazer, true);
  assert.equal(db.prepare('SELECT descricao FROM acad_nos WHERE id = ?').get(aula.id).descricao, aula.descricao, 'local preservado');
  // versao_base maior que a atual também é conflito.
  const no3 = { ...clone(ex.nos.find(n => n.chave === aula.chave)), versao_base: 99, descricao: 'Outra (fictícia).' };
  assert.equal(AX.planejar(db, vazio({ nos: [no3] })).itens[0].acao, 'CONFLITO');
});

test('T5: item APROVADO alterado pelo pacote → CONFLITO; situação inalterada; mesmo conteúdo → IGNORAR', async () => {
  const { db, ctx } = await baseCanonica();
  const ex = AX.exportar(db);
  const q = db.prepare("SELECT * FROM questoes WHERE codigo = 'CU-0001'").get();
  A.mudarStatus(db, 'questoes', q.id, 'revisao', ADMIN); A.mudarStatus(db, 'questoes', q.id, 'aprovado', ADMIN);
  const pq = clone(ex.questoes.find(x => x.codigo === 'CU-0001'));
  assert.equal(AX.planejar(db, vazio({ questoes: [pq] })).itens[0].acao, 'IGNORAR', 'aprovado sem alteração: nada a fazer');
  pq.enunciado = 'Enunciado alterado pelo pacote (fictício)?';
  const p = AX.planejar(db, vazio({ questoes: [pq] }));
  assert.equal(p.itens[0].acao, 'CONFLITO'); assert.match(p.itens[0].motivos.join(' '), /APROVADA/);
  assert.throws(() => AX.aplicar(db, vazio({ questoes: [pq] }), { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx }), /conflito/i);
  const depois = db.prepare('SELECT status, versao, enunciado FROM questoes WHERE id = ?').get(q.id);
  assert.equal(depois.status, 'aprovado'); assert.equal(depois.enunciado, q.enunciado);
  // Pacote não pode trazer situação/aprovação.
  const comStatus = vazio({ questoes: [{ ...pq, status: 'aprovado' }] });
  const inv = AX.planejar(db, comStatus);
  assert.equal(inv.valido, false); assert.ok(inv.erros.some(e => /"status" não é aceito/.test(e)));
});

test('T6: código colidindo com outro conteúdo (item tratado como novo) → CONFLITO; tipo inválido (aberta_formativa) recusado', async () => {
  const { db } = await baseCanonica();
  const cod = db.prepare('SELECT codigo FROM conteudos ORDER BY codigo LIMIT 1').get().codigo;
  const p = AX.planejar(db, vazio({ materiais: [{ codigo: cod, versao_base: null, tipo: 'texto', titulo: 'Outro material com o mesmo código', corpo: 'x' }],
    questoes: [{ codigo: 'AT-0001', versao_base: null, banco: 'atendimento', tipo: 'aberta', dificuldade: 1, enunciado: 'Outra questão com o mesmo código (fictícia)' }] }));
  assert.ok(p.itens.filter(i => ['material', 'questao'].includes(i.tipo)).every(i => i.acao === 'CONFLITO' && /tratad|trata/.test(i.motivos.join(' '))), JSON.stringify(p.itens.map(i => [i.id, i.acao, i.motivos])));
  const f = AX.planejar(db, vazio({ questoes: [{ codigo: 'CU-F001', versao_base: null, banco: 'cultura', tipo: 'aberta_formativa', dificuldade: 1, enunciado: 'Formativa' }] }));
  assert.equal(f.valido, false); assert.ok(f.erros.some(e => /aberta_formativa/.test(e) && /exercicio/.test(e)), 'orienta D-A11');
  // Mesmo identificador duas vezes no pacote.
  const d = AX.planejar(db, vazio({ materiais: [{ codigo: 'MAT-AT-D001', tipo: 'texto', titulo: 'a' }, { codigo: 'MAT-AT-D001', tipo: 'texto', titulo: 'b' }] }));
  assert.equal(d.valido, false); assert.ok(d.erros.some(e => /repetido/.test(e)));
});

test('T7: portão pendente → BLOQUEAR; aplicação exige reconhecer os bloqueios; liberação registrada (hash exato) libera só aquele conteúdo', async () => {
  const { db, ctx } = await baseCanonica();
  const aula = AULA_CULTURA(db);
  const pk = vazio({ materiais: [
    { codigo: 'MAT-CU-P001', tipo: 'texto', titulo: 'Material com portão jurídico (fictício)', corpo: 'Texto fictício.', portao: 'juridico', vinculos: [{ no: aula.chave, ordem: 20 }] },
    { codigo: 'MAT-CU-P002', tipo: 'texto', titulo: 'Material sem portão (fictício)', corpo: 'Texto fictício.', vinculos: [{ no: aula.chave, ordem: 21 }] }] });
  const p = AX.planejar(db, pk);
  const bloq = p.itens.find(i => i.id === 'MAT-CU-P001');
  assert.equal(bloq.acao, 'BLOQUEAR');
  assert.equal(p.itens.find(i => i.tipo === 'vinculo' && i.id.includes('MAT-CU-P001')).acao, 'BLOQUEAR', 'vínculo herda o bloqueio');
  assert.throws(() => AX.aplicar(db, pk, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx }), /bloqueado/);
  const r = AX.aplicar(db, pk, { hash_plano: p.hash_plano, aceitar_bloqueios: true, usuario: ADMIN, ...ctx });
  assert.equal(r.itensAplicados, 2, 'só o material livre e seu vínculo');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM conteudos WHERE codigo = 'MAT-CU-P001'").get().n, 0, 'bloqueado nunca é aplicado');
  assert.throws(() => AX.registrarLiberacao(db, { item_tipo: 'material', identificador: 'MAT-CU-P001', portao: 'juridico', hash_conteudo: bloq.hash_proposto, justificativa: 'Validado (fictício).' }, GERENTE), e => e.status === 403);
  AX.registrarLiberacao(db, { item_tipo: 'material', identificador: 'MAT-CU-P001', portao: 'juridico', hash_conteudo: bloq.hash_proposto, justificativa: 'Validação jurídica fictícia para teste.' }, ADMIN);
  const p2 = AX.planejar(db, pk);
  assert.equal(p2.itens.find(i => i.id === 'MAT-CU-P001').acao, 'INSERIR');
  // Outro texto com o mesmo código exige nova liberação.
  const outro = clone(pk); outro.materiais[0].corpo = 'Texto fictício ALTERADO.';
  assert.equal(AX.planejar(db, outro).itens.find(i => i.id === 'MAT-CU-P001').acao, 'BLOQUEAR');
  // Regra nova da matriz: sempre bloqueada (cadastro pela administração na tela da matriz).
  const m = AX.planejar(db, vazio({ matriz: [{ escola: 'vendas', no: null, funcao: 'Vendedor', loja: null, aplicacao: 'obrigatorio', vigencia_inicio: '2027-01-01', justificativa: 'Regra fictícia.' }] }));
  assert.equal(m.itens[0].acao, 'BLOQUEAR');
});

test('T8: falha no meio da aplicação → ROLLBACK integral; nenhum lote registrado', async () => {
  const { db, ctx } = await baseCanonica();
  const pk = pacoteSintetico(db), p = AX.planejar(db, pk);
  const antes = digital(db);
  assert.throws(() => AX.aplicar(db, pk, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx, _falharApos: 3 }), /Falha simulada/);
  const depois = digital(db);
  for (const t of TABELAS.filter(t => t !== 'config')) assert.equal(depois[t], antes[t], `tabela ${t} intacta`); // config muda só pelo registro do backup prévio
  assert.equal(db.prepare('SELECT COUNT(*) n FROM acad_importacoes').get().n, 0);
});

test('T9/T11: reversão compensatória sem perda de histórico; provas finalizadas, progresso e certificados intactos', async () => {
  const { db, ctx } = await baseDemo();
  // Questão usada numa prova finalizada da demonstração.
  const prova = db.prepare("SELECT * FROM provas WHERE status = 'finalizada' ORDER BY finalizada_em LIMIT 1").get();
  assert.ok(prova, 'demonstração tem prova finalizada');
  const qid = JSON.parse(prova.itens).map(x => x.questao_id || x.id).find(Boolean);
  const q = db.prepare('SELECT * FROM questoes WHERE id = ?').get(qid);
  assert.ok(q, 'questão da prova');
  db.prepare("UPDATE questoes SET status = 'revisao' WHERE id = ?").run(q.id); // reaberta para revisão (fictício), para o pacote poder atualizar
  const ex = AX.exportar(db);
  const pq = clone(ex.questoes.find(x => x.codigo === q.codigo)); pq.mesclar = true; pq.justificativa = 'Justificativa revisada pelo pacote (fictícia).';
  const pk = pacoteSintetico(db); pk.questoes.push(pq);
  const intactos = () => ({ provas: db.prepare('SELECT id, itens, nota, resultado, status FROM provas ORDER BY id').all(), progresso: db.prepare('SELECT * FROM acad_progresso ORDER BY funcionario_id, no_id').all(), certificados: db.prepare('SELECT * FROM certificados ORDER BY rowid').all() });
  const i0 = intactos();
  const p = AX.planejar(db, pk);
  assert.equal(p.itens.find(i => i.id === q.codigo).acao, 'ATUALIZAR');
  const r = AX.aplicar(db, pk, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx });
  assert.deepEqual(intactos(), i0, 'T11: prova finalizada com questão atualizada mantém o snapshot');
  assert.throws(() => db.prepare('UPDATE provas SET itens = ? WHERE id = ?').run('[]', prova.id), /imutável/);
  const versoesAntes = { no: db.prepare('SELECT COUNT(*) n FROM acad_no_versoes').get().n, q: db.prepare('SELECT COUNT(*) n FROM questao_versoes').get().n, c: db.prepare('SELECT COUNT(*) n FROM conteudo_versoes').get().n, v: db.prepare('SELECT COUNT(*) n FROM acad_vinculos_historico').get().n };
  const rv = AX.reverter(db, r.lote, { usuario: ADMIN, ...ctx });
  assert.equal(rv.revertido, true); assert.ok(rv.backup);
  assert.equal(db.prepare('SELECT justificativa FROM questoes WHERE id = ?').get(q.id).justificativa, q.justificativa, 'conteúdo anterior restaurado');
  assert.equal(db.prepare('SELECT revisao_humana_em FROM questoes WHERE id = ?').get(q.id).revisao_humana_em, q.revisao_humana_em ?? null);
  assert.equal(db.prepare('SELECT importada_em FROM questoes WHERE id = ?').get(q.id).importada_em, q.importada_em ?? null, 'reversão restaura importada_em');
  assert.ok(db.prepare("SELECT status FROM acad_nos WHERE chave LIKE 'atendimento/trilha:trilha-sintetica-de-teste%'").all().every(x => x.status === 'arquivado'), 'inseridos → arquivados (não apagados)');
  assert.equal(db.prepare("SELECT status FROM conteudos WHERE codigo = 'MAT-AT-T001'").get().status, 'arquivado');
  assert.equal(db.prepare("SELECT status FROM questoes WHERE codigo = 'AT-T001'").get().status, 'arquivado');
  assert.ok(db.prepare('SELECT COUNT(*) n FROM acad_no_versoes').get().n > versoesAntes.no, 'versões só aumentam');
  assert.ok(db.prepare('SELECT COUNT(*) n FROM questao_versoes').get().n > versoesAntes.q);
  assert.ok(db.prepare('SELECT COUNT(*) n FROM acad_vinculos_historico').get().n > versoesAntes.v, 'remoção dos vínculos registrada');
  assert.deepEqual(intactos(), i0, 'reversão não toca provas, progresso e certificados');
  const lote = AX.lote(db, r.lote);
  assert.ok(lote.revertido_em && lote.revertido_por === rv.reversao);
  assert.throws(() => AX.reverter(db, r.lote, { usuario: ADMIN, ...ctx }), /já foi revertido/);
  assert.throws(() => db.prepare('DELETE FROM acad_importacoes').run(), /não pode ser excluído/);
  // Reversão recusada se um item do lote foi editado depois.
  const pk2 = vazio({ materiais: [{ codigo: 'MAT-AT-R001', tipo: 'texto', titulo: 'Para editar depois (fictício)', corpo: 'x' }] });
  const r2 = aplicarTudo(db, ctx, pk2);
  const c = db.prepare("SELECT * FROM conteudos WHERE codigo = 'MAT-AT-R001'").get();
  A.salvarConteudo(db, { id: c.id, modulo: c.modulo, titulo: c.titulo, tipo: c.tipo, corpo: 'editado depois do lote' }, ADMIN);
  assert.throws(() => AX.reverter(db, r2.lote, { usuario: ADMIN, ...ctx }), e => e.status === 409 && /alterados depois do lote/.test(e.message));
});

test('T10: base divergente — o plano relata faltas e sobras sem presumir', async () => {
  const can = await baseCanonica(), demo = await baseDemo();
  const ex = AX.exportar(can.db);
  const p = AX.planejar(demo.db, clone(ex));
  assert.ok(p.valido);
  assert.equal(p.contagens.no.INSERIR + p.contagens.no.ATUALIZAR, 0, 'nada da canônica é recriado sobre a demonstração');
  // Item com versao_base de um nó que não existe nesta base: conflito explícito (base divergente).
  const pk = vazio({ nos: [{ chave: 'cultura/trilha:nao-existe-nesta-base', pai: null, escola: 'cultura', nivel: 'trilha', versao_base: 1, titulo: 'Não existe' },
    { chave: 'cultura/trilha:nao-existe-nesta-base/curso:filho', pai: 'cultura/trilha:nao-existe-nesta-base', nivel: 'curso', versao_base: null, titulo: 'Filho' }] });
  const pd = AX.planejar(demo.db, pk);
  assert.equal(pd.itens[0].acao, 'CONFLITO'); assert.match(pd.itens[0].motivos.join(' '), /base divergente/);
  assert.equal(pd.itens[1].acao, 'CONFLITO', 'filho de item não aplicado também para');
  const orfao = AX.planejar(demo.db, vazio({ nos: [{ chave: 'cultura/trilha:sem-pai/curso:x', pai: 'cultura/trilha:sem-pai', nivel: 'curso', titulo: 'Órfão' }] }));
  assert.match(orfao.itens[0].motivos.join(' '), /Item superior inexistente/);
});

test('T12: permissões — plano e simulação: gestão; aplicação, reversão, exportação e liberações: só administração; demais perfis 403', async () => {
  const { app, db } = await baseDemo();
  const base = `http://127.0.0.1:${app.porta}`;
  const cliente = () => { const c = { cookie: '', csrf: '' };
    c.req = async (m, u, corpo) => { const r = await fetch(base + u, { method: m, headers: { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
      const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0]; return { status: r.status, dados: await r.json().catch(() => null) }; };
    c.entrar = async (l, s) => { const r = await c.req('POST', '/api/login', { login: l, senha: s }); assert.equal(r.status, 200); c.csrf = r.dados.csrf; }; return c; };
  const adm = cliente(), ger = cliente(), ava = cliente(), fun = cliente(), anon = cliente();
  await adm.entrar('admin', SENHAS_DEMO.admin); await ger.entrar('gerente1', SENHAS_DEMO.gerente1); await ava.entrar('avaliador', SENHAS_DEMO.avaliador); await fun.entrar('carla', SENHAS_DEMO.carla);
  const pk = vazio({ materiais: [{ codigo: 'MAT-AT-H001', tipo: 'texto', titulo: 'Material fictício (HTTP)', corpo: 'x' }] });
  const plano = await ger.req('POST', '/api/academia/v2/plano', { pacote: pk });
  assert.equal(plano.status, 200); assert.equal(plano.dados.total.INSERIR, 1);
  assert.equal((await ger.req('POST', '/api/academia/v2/simular', { pacote: pk })).status, 200);
  for (const c of [ava, fun, anon]) {
    assert.ok([401, 403].includes((await c.req('POST', '/api/academia/v2/plano', { pacote: pk })).status));
    assert.ok([401, 403].includes((await c.req('POST', '/api/academia/v2/aplicar', { pacote: pk, hash_plano: plano.dados.hash_plano, confirmar: true })).status));
    assert.ok([401, 403].includes((await c.req('GET', '/api/academia/v2/exportar')).status));
  }
  assert.equal((await ger.req('POST', '/api/academia/v2/aplicar', { pacote: pk, hash_plano: plano.dados.hash_plano, confirmar: true })).status, 403, 'gerente não aplica');
  assert.equal((await ger.req('GET', '/api/academia/v2/exportar')).status, 403, 'gerente não exporta gabaritos em massa');
  assert.equal((await ger.req('POST', '/api/academia/v2/liberacoes', {})).status, 403);
  assert.equal((await adm.req('POST', '/api/academia/v2/aplicar', { pacote: pk, hash_plano: plano.dados.hash_plano })).status, 400, 'exige confirmação explícita');
  const ap = await adm.req('POST', '/api/academia/v2/aplicar', { pacote: pk, hash_plano: plano.dados.hash_plano, confirmar: true });
  assert.equal(ap.status, 200, JSON.stringify(ap.dados)); assert.equal(ap.dados.aplicado, true);
  assert.equal((await ger.req('POST', `/api/academia/v2/lotes/${ap.dados.lote}/reverter`, { confirmar: true })).status, 403, 'gerente não reverte');
  assert.equal((await ger.req('GET', '/api/academia/v2/lotes')).status, 200);
  assert.equal((await adm.req('GET', '/api/academia/v2/exportar')).status, 200);
  assert.ok(db.prepare("SELECT 1 FROM auditoria WHERE acao = 'acad_v2_aplicado'").get(), 'aplicação auditada');
  const rv = await adm.req('POST', `/api/academia/v2/lotes/${ap.dados.lote}/reverter`, { confirmar: true });
  assert.equal(rv.status, 200, JSON.stringify(rv.dados));
});

test('T13: sem backup possível (base em memória) → aplicação recusada, nada gravado', async () => {
  const app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: false, agendador: false, silencioso: true }); abertos.push(app);
  require('../seed/base').carregarBase(app.db, { aprovarDemo: false });
  require('../src/modulos/academia_estrutura').garantirEstrutura(app.db); require('../src/modulos/conteudo_preliminar').garantir(app.db); AI.garantir(app.db);
  const pk = vazio({ materiais: [{ codigo: 'MAT-AT-B001', tipo: 'texto', titulo: 'Sem backup (fictício)', corpo: 'x' }] });
  const p = AX.planejar(app.db, pk), antes = digital(app.db);
  assert.throws(() => AX.aplicar(app.db, pk, { hash_plano: p.hash_plano, usuario: ADMIN, dirDados: null, ambiente: 'producao' }), e => e.status === 409 && /backup prévio obrigatório/.test(e.message));
  assert.deepEqual(digital(app.db), antes);
});

test('T14: simulação (dry-run) executa tudo e não altera nenhuma tabela, auditoria incluída', async () => {
  const { app, db } = await baseDemo();
  const pk = pacoteSintetico(db);
  const antes = digital(db);
  const s = AX.simular(db, pk, { usuario: ADMIN });
  assert.equal(s.simulado, true); assert.equal(s.inalterado, true); assert.equal(s.aplicariam, 10);
  assert.ok(s.tabelas.simulacao.acad_nos > s.tabelas.antes.acad_nos, 'durante a simulação os itens existiram');
  assert.deepEqual(digital(db), antes, 'conteúdo de todas as tabelas idêntico');
  // Pela API: também sem registro de auditoria.
  const r = await fetch(`http://127.0.0.1:${app.porta}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', senha: SENHAS_DEMO.admin }) });
  const cookie = r.headers.get('set-cookie').split(';')[0], csrf = (await r.json()).csrf;
  const aud = db.prepare('SELECT COUNT(*) n FROM auditoria').get().n;
  const sr = await fetch(`http://127.0.0.1:${app.porta}/api/academia/v2/simular`, { method: 'POST', headers: { Cookie: cookie, 'X-CSRF': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ pacote: pk }) });
  assert.equal(sr.status, 200); assert.equal((await sr.json()).inalterado, true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM auditoria').get().n, aud, 'simulação não gera auditoria');
});

test('T15: edição concorrente entre o plano e a aplicação → aplicação recusada, novo plano exigido', async () => {
  const { db, ctx } = await baseCanonica();
  const ex = AX.exportar(db);
  const aula = AULA_CULTURA(db);
  const no = clone(ex.nos.find(n => n.chave === aula.chave)); no.descricao = 'Descrição do pacote (fictícia).';
  const pk = vazio({ nos: [no] });
  const p = AX.planejar(db, pk);
  assert.equal(p.itens[0].acao, 'ATUALIZAR');
  AE.editarNo(db, aula.id, { criterios: 'Edição concorrente (fictícia).' }, GERENTE);
  const antes = digital(db);
  assert.throws(() => AX.aplicar(db, pk, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx }), e => e.status === 409 && /mudou desde o plano/.test(e.message));
  assert.deepEqual(digital(db), antes);
  // Somente administração aplica, mesmo chamando o módulo diretamente.
  assert.throws(() => AX.aplicar(db, pk, { hash_plano: p.hash_plano, usuario: GERENTE, ...ctx }), e => e.status === 403);
});

test('Mesclagem parcial (P2/AT-0073): só os campos enviados mudam; revisão do pacote fica protegida contra o banco preliminar', async () => {
  const { db, ctx } = await baseCanonica();
  const q = db.prepare("SELECT * FROM questoes WHERE codigo = 'AT-0073'").get();
  const pk = vazio({ questoes: [{ codigo: 'AT-0073', versao_base: q.versao, mesclar: true, justificativa: 'Justificativa revisada (fictícia).', portao: null }] });
  const p = AX.planejar(db, pk);
  assert.equal(p.itens[0].acao, 'ATUALIZAR'); assert.deepEqual(p.itens[0].diff.map(d => d.campo), ['justificativa']);
  AX.aplicar(db, pk, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx });
  const depois = db.prepare('SELECT * FROM questoes WHERE id = ?').get(q.id);
  assert.equal(depois.enunciado, q.enunciado); assert.equal(depois.gabarito, q.gabarito); assert.equal(depois.explicacoes, q.explicacoes);
  assert.equal(depois.versao, q.versao + 1);
  // Academia 2.3 (S1): o pacote marca importada_em (protege contra o banco preliminar), nunca a revisão humana.
  assert.ok(depois.importada_em); assert.equal(depois.revisao_humana_em, q.revisao_humana_em ?? null);
  gravarConfig(db, 'banco_questoes_rev', { impressao: 'forcar' }); BQ.revisar(db);
  assert.equal(db.prepare('SELECT justificativa FROM questoes WHERE id = ?').get(q.id).justificativa, 'Justificativa revisada (fictícia).');
});

test('Fundadores (D-A1): conteúdo novo ou alterado que mencione tema sob validação institucional é bloqueado até liberação "institucional"', async () => {
  const { db, ctx } = await baseCanonica();
  const aula = AULA_CULTURA(db);
  const pk = vazio({ materiais: [{ codigo: 'MAT-CU-H001', tipo: 'texto', titulo: 'História (fictício)', corpo: 'Texto fictício sobre os Fundadores da empresa.', portao: 'editorial', vinculos: [{ no: aula.chave, ordem: 30 }] }] });
  const p = AX.planejar(db, pk), it = p.itens.find(i => i.id === 'MAT-CU-H001');
  assert.equal(it.acao, 'BLOQUEAR'); assert.equal(it.portao, 'institucional'); assert.match(it.motivos.join(' '), /validação institucional/);
  // Conteúdo existente que já menciona o tema (CU-0001) e não muda: IGNORAR (nada é bloqueado sem necessidade).
  const ex = AX.exportar(db);
  assert.equal(AX.planejar(db, vazio({ questoes: [ex.questoes.find(q => q.codigo === 'CU-0001')] })).itens[0].acao, 'IGNORAR');
  // Termos configuráveis só pela administração.
  assert.throws(() => AX.definirTermos(db, ['outro termo'], GERENTE), e => e.status === 403);
  AX.definirTermos(db, ['termo ficticio'], ADMIN);
  // Lista trocada: o item deixa de ser institucional e volta ao portão declarado no pacote ("editorial"), que continua exigindo liberação.
  const semTermo = AX.planejar(db, pk).itens.find(i => i.id === 'MAT-CU-H001');
  assert.equal(semTermo.portao, 'editorial', 'lista trocada pela administração'); assert.equal(semTermo.acao, 'BLOQUEAR'); assert.doesNotMatch(semTermo.motivos.join(' '), /validação institucional/);
  AX.registrarLiberacao(db, { item_tipo: 'material', identificador: 'MAT-CU-H001', portao: 'institucional', hash_conteudo: it.hash_proposto, justificativa: 'Liberação institucional fictícia para teste.' }, ADMIN);
  AX.definirTermos(db, AX.TERMOS_PADRAO, ADMIN);
  assert.equal(AX.planejar(db, pk).itens.find(i => i.id === 'MAT-CU-H001').acao, 'INSERIR', 'liberado após registro institucional');
  void ctx;
});
