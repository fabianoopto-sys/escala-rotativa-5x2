'use strict';
// RC1 §1 (A1) — Auditoria funcional da integração com a escala, do cadastro, do histórico funcional e das férias.
// Cada teste corresponde a um item auditado; falhas encontradas na auditoria estão corrigidas e protegidas aqui. Somente dados fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('../src/db');
const { popular } = require('../seed/demo');
const D = require('../src/util/datas');
const ESC = require('../src/modulos/escala_integracao');
const ES = require('../src/modulos/escala_sincronizacao');
const CAD = require('../src/modulos/cadastro');
const H = require('../src/modulos/historico');
const FER = require('../src/modulos/ferias');

const segunda = D.somarDias(D.hoje(), -((D.diaSemana(D.hoje()) + 6) % 7));
function base() {
  const db = abrir(':memory:'); popular(db);
  const loja = n => db.prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(n).id;
  return { db, l1: loja('Loja 1'), l2: loja('Loja 2'), fun: db.prepare('SELECT id FROM funcoes LIMIT 1').get().id };
}
function backup(pessoas, semanas = 2) {
  const weeks = {};
  for (let w = 0; w < semanas; w++) {
    const seg = D.somarDias(segunda, 7 * w), rows = {};
    pessoas.forEach(p => { rows[p.id] = Array.from({ length: 7 }, (_, i) => (i === 2 || i === 6 ? 'F' : 'T')); });
    weeks[`Local|${seg}`] = { week: seg, rows, status: 'planejada' };
  }
  return JSON.stringify({ employees: pessoas, configs: { Local: { teams: { enabled: true, lunch: { '1': '11:00-12:00', '2': '12:00-13:00' } } } }, weeks });
}
const emp = (id, name, extra = {}) => ({ id, name, role: 'Vendedor', team: '1', in: '09:00', out: '18:00', break: 60, vacations: [], absences: [], ...extra });
const adm = { id: null, nome: 'Admin teste', papel: 'admin' };
const novoFunc = (db, est, fun, nome, extra = {}) => CAD.salvarFuncionario(db, { nome, estabelecimento_id: est, funcao_id: fun, admissao: '2025-01-06', time_almoco: '1', ...extra });

// ---------- Escala ----------
test('escala: duplicidades, divergências e identificadores — nada é vinculado sozinho; sugestão por nome exige confirmação', () => {
  const { db, l1, l2, fun } = base();
  const a = novoFunc(db, l1, fun, 'Pessoa Auditoria Um'), b = novoFunc(db, l2, fun, 'Pessoa Auditoria Dois');
  db.prepare("UPDATE funcionarios SET id_escala_5x2 = 'x9' WHERE id = ?").run(b.id); // já vinculado em outra loja
  const r = ESC.analisar(db, backup([emp('e1', 'Pessoa Auditoria Um'), emp('d1', 'Repetida'), emp('d1', 'Repetida 2'), emp('n1', 'Nome Igual'), emp('n2', 'nome igual'), emp('x9', 'Outra Loja'), emp('', 'Sem Id')]), { estabelecimentoId: l1 });
  const sit = Object.fromEntries(r.pessoas.map(p => [p.idEscala + '|' + p.nome, p.situacao]));
  assert.equal(sit['e1|Pessoa Auditoria Um'], 'sugerido');
  assert.equal(sit['d1|Repetida'], 'duplicado'); assert.equal(sit['n1|Nome Igual'], 'duplicado');
  assert.equal(sit['x9|Outra Loja'], 'divergente'); assert.equal(sit['|Sem Id'], 'invalido');
  assert.equal(db.prepare('SELECT id_escala_5x2 FROM funcionarios WHERE id = ?').get(a.id).id_escala_5x2, null, 'análise nunca grava vínculo');
  // Aplicar sem confirmar a sugestão: nenhum dia é gravado para a pessoa sugerida.
  ESC.aplicar(db, backup([emp('e1', 'Pessoa Auditoria Um')]), { estabelecimentoId: l1 });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM escala_dias WHERE funcionario_id = ?').get(a.id).n, 0);
  assert.equal(db.prepare('SELECT id_escala_5x2 FROM funcionarios WHERE id = ?').get(a.id).id_escala_5x2, null);
  // Com confirmação humana: vínculo e dias gravados; divergência de jornada é sinalizada, não sobrescrita.
  ESC.aplicar(db, backup([emp('e1', 'Pessoa Auditoria Um')]), { estabelecimentoId: l1, vinculos: { e1: a.id } });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM escala_dias WHERE funcionario_id = ?').get(a.id).n, 14);
  db.prepare("UPDATE funcionarios SET jornada_entrada = '08:00' WHERE id = ?").run(a.id);
  const r2 = ESC.analisar(db, backup([emp('e1', 'Pessoa Auditoria Um')]), { estabelecimentoId: l1 });
  assert.ok(r2.pessoas[0].divergencias.some(d => /Entrada/.test(d)));
  assert.equal(db.prepare('SELECT jornada_entrada FROM funcionarios WHERE id = ?').get(a.id).jornada_entrada, '08:00');
});

test('escala: vínculo inválido desfaz tudo (sem gravação parcial); reimportação idempotente preserva DSR humano', () => {
  const { db, l1, l2, fun } = base();
  const a = novoFunc(db, l1, fun, 'Pessoa Rollback'), outra = novoFunc(db, l2, fun, 'Pessoa Loja Dois');
  const antes = db.prepare('SELECT COUNT(*) n FROM escala_importacoes').get().n;
  assert.throws(() => ESC.aplicar(db, backup([emp('e1', 'Pessoa Rollback'), emp('e2', 'Pessoa Loja Dois')]), { estabelecimentoId: l1, vinculos: { e1: a.id, e2: outra.id } }), /Vínculo inválido/);
  assert.equal(db.prepare('SELECT id_escala_5x2 FROM funcionarios WHERE id = ?').get(a.id).id_escala_5x2, null, 'primeiro vínculo desfeito');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM escala_importacoes').get().n, antes);
  // Um mesmo cadastro para dois identificadores: recusado.
  assert.throws(() => ESC.aplicar(db, backup([emp('e1', 'Pessoa Rollback'), emp('e3', 'Clone')]), { estabelecimentoId: l1, vinculos: { e1: a.id, e3: a.id } }), /duplicado|já está vinculado/);
  ESC.aplicar(db, backup([emp('e1', 'Pessoa Rollback')]), { estabelecimentoId: l1, vinculos: { e1: a.id } });
  const dom = D.somarDias(segunda, 6);
  ES.classificar(db, { funcionario_id: a.id, data: dom, descanso: 'dsr', justificativa: 'Conferido com o escritório contábil (fictício).' }, adm);
  const n1 = db.prepare('SELECT COUNT(*) n FROM escala_dias WHERE funcionario_id = ?').get(a.id).n;
  const r = ESC.aplicar(db, backup([emp('e1', 'Pessoa Rollback')]), { estabelecimentoId: l1 });
  assert.equal(r.mesmoArquivo, true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM escala_dias WHERE funcionario_id = ?').get(a.id).n, n1, 'sem dias duplicados');
  assert.equal(ES.descansoEfetivo(db, a.id, dom).descanso, 'dsr', 'classificação humana sobrevive à reimportação');
  // A escala não informa qual folga é o DSR: a outra folga continua "não identificada" (nunca presumida).
  const dia = ES.anotarDescansos(db, [db.prepare('SELECT * FROM escala_dias WHERE funcionario_id = ? AND data = ?').get(a.id, D.somarDias(segunda, 2))])[0];
  assert.equal(dia.descanso_efetivo, 'nao_identificada');
  // Arquivo malformado: recusado sem efeito.
  assert.throws(() => ESC.aplicar(db, '{"employees":', { estabelecimentoId: l1 }), /JSON/);
  assert.throws(() => ESC.analisar(db, JSON.stringify({ employees: [] }), { estabelecimentoId: l1 }), /backup da Escala/);
});

// ---------- Cadastro ----------
test('cadastro: identificação única, atualização parcial sem perda, desligamento e readmissão auditados', () => {
  const { db, l1, l2, fun } = base();
  const f = novoFunc(db, l1, fun, 'Fulana Auditoria', { telefone: '43999990000' });
  assert.throws(() => novoFunc(db, l1, fun, '  fulána   AUDITORIA '), e => e.status === 409 && e.extra?.duplicidade?.length === 1 || /Já existe cadastro/.test(e.message));
  assert.ok(novoFunc(db, l1, fun, 'Fulana Auditoria', { confirmar_duplicidade: true }).id, 'homônimo confirmado é permitido');
  assert.ok(novoFunc(db, l2, fun, 'Fulana Auditoria').id, 'mesmo nome em outra loja não bloqueia');
  // Atualização parcial: só o campo enviado muda.
  CAD.salvarFuncionario(db, { id: f.id, jornada_entrada: '10:00' });
  const g = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(f.id);
  assert.equal(g.telefone, '43999990000'); assert.equal(g.ativo, 1); assert.equal(g.jornada_entrada, '10:00');
  // Validações.
  assert.throws(() => CAD.salvarFuncionario(db, { id: f.id, time_almoco: '3' }), e => e.status === 422);
  assert.throws(() => CAD.salvarFuncionario(db, { id: f.id, ativo: false, desligamento: '2024-01-01' }), /desligamento inválida/);
  assert.equal(db.prepare('SELECT ativo FROM funcionarios WHERE id = ?').get(f.id).ativo, 1, 'falha não deixa desligamento parcial');
  // Desligamento e readmissão viram eventos do histórico.
  CAD.salvarFuncionario(db, { id: f.id, ativo: false, desligamento: D.somarDias(D.hoje(), -1), justificativa_historico: 'Desligamento fictício de teste' });
  CAD.salvarFuncionario(db, { id: f.id, ativo: true, justificativa_historico: 'Readmissão fictícia de teste' });
  const tipos = H.eventosDe(db, f.id).map(e => e.tipo);
  assert.deepEqual(tipos.filter(t => t !== 'admissao'), ['desligamento', 'readmissao']);
  // Transferência pelo cadastro: evento datado, lotação anterior preservada.
  CAD.salvarFuncionario(db, { id: f.id, estabelecimento_id: l2, justificativa_historico: 'Transferência fictícia' });
  const segs = H.segmentos(H.eventosDe(db, f.id), db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(f.id));
  assert.equal(H.lotacaoEm(segs, '2025-02-01').estabelecimento_id, l1);
  assert.equal(H.lotacaoEm(segs, D.hoje()).estabelecimento_id, l2);
});

test('cadastro: migração da Escala 5×2 ignora inválidos, duplicados e divergentes; admissão registrada', () => {
  const { db, l1, l2, fun } = base();
  const b = novoFunc(db, l2, fun, 'Vinculada Loja Dois');
  db.prepare("UPDATE funcionarios SET id_escala_5x2 = 'z1' WHERE id = ?").run(b.id);
  const arq = { employees: [emp('m1', 'Migrada Nova'), emp('m2', 'Repetida'), emp('m3', 'repetida'), emp('z1', 'Outra Loja'), emp('', 'Sem Id')], weeks: {} };
  const p = CAD.importarEscala5x2(db, arq, { estabelecimentoId: l1 });
  assert.deepEqual(p.linhas.map(l => l.situacao), ['novo', 'duplicado', 'duplicado', 'divergente', 'invalido']);
  const r = CAD.importarEscala5x2(db, arq, { estabelecimentoId: l1, aplicar: true });
  assert.equal(r.linhas, 1); assert.equal(r.ignoradas.length, 4);
  const nova = db.prepare("SELECT * FROM funcionarios WHERE id_escala_5x2 = 'm1'").get();
  assert.equal(nova.estabelecimento_id, l1);
  assert.deepEqual(H.eventosDe(db, nova.id).map(e => e.tipo), ['admissao']);
  assert.equal(db.prepare("SELECT estabelecimento_id FROM funcionarios WHERE id_escala_5x2 = 'z1'").get().estabelecimento_id, l2, 'divergente não é movido');
  // Reaplicar não duplica cadastros.
  CAD.importarEscala5x2(db, arq, { estabelecimentoId: l1, aplicar: true });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM funcionarios WHERE id_escala_5x2 = 'm1'").get().n, 1);
  assert.throws(() => CAD.importarEscala5x2(db, { foo: 1 }, { estabelecimentoId: l1 }), /backup da Escala/);
});

// ---------- Histórico ----------
test('histórico: correção auditável (anula sem apagar), eventos imutáveis, permissões e vigência validada', () => {
  const { db, l1, l2, fun } = base();
  const f = novoFunc(db, l1, fun, 'Histórico Auditoria');
  const ger = { id: null, nome: 'Gerente teste', papel: 'gerente' };
  assert.throws(() => H.registrar(db, f.id, { tipo: 'transferencia', vigencia: D.hoje(), estabelecimento_id: l2, justificativa: 'x' }, ger), e => e.status === 403);
  assert.throws(() => H.registrar(db, f.id, { tipo: 'transferencia', vigencia: D.hoje(), estabelecimento_id: l2, justificativa: '' }, adm), /justificativa/);
  assert.throws(() => H.registrar(db, f.id, { tipo: 'transferencia', vigencia: D.somarMeses(D.hoje(), 13), estabelecimento_id: l2, justificativa: 'Longe demais' }, adm), /distante/);
  assert.throws(() => H.registrar(db, f.id, { tipo: 'transferencia', vigencia: D.hoje(), estabelecimento_id: l1, justificativa: 'Mesma loja' }, adm), /já está lotado/);
  const t = H.registrar(db, f.id, { tipo: 'transferencia', vigencia: '2025-06-02', estabelecimento_id: l2, justificativa: 'Transferência fictícia' }, adm);
  assert.equal(db.prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(f.id).estabelecimento_id, l2);
  H.registrar(db, f.id, { tipo: 'correcao', corrige_id: t.id, justificativa: 'Lançada por engano (fictício)' }, adm);
  assert.equal(db.prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(f.id).estabelecimento_id, l1, 'correção restaura a lotação');
  assert.equal(H.eventosDe(db, f.id).length, 3, 'evento anulado continua registrado');
  assert.throws(() => H.registrar(db, f.id, { tipo: 'correcao', corrige_id: t.id, justificativa: 'De novo' }, adm), /já foi anulado/);
  const adm1 = H.eventosDe(db, f.id).find(e => e.tipo === 'admissao');
  assert.throws(() => H.registrar(db, f.id, { tipo: 'correcao', corrige_id: adm1.id, justificativa: 'Único evento' }, adm), /único evento/);
  assert.throws(() => db.prepare('UPDATE funcionario_historico SET vigencia = ? WHERE id = ?').run('2020-01-01', adm1.id));
  assert.throws(() => db.prepare('DELETE FROM funcionario_historico WHERE id = ?').run(adm1.id));
});

test('histórico: temporada encerrada não é recalculada — aviso explícito', () => {
  const { db, l1, l2, fun } = base();
  const f = novoFunc(db, l1, fun, 'Temporada Auditoria');
  db.prepare("INSERT INTO ev_temporadas (id, nome, inicio, fim, status, encerrada_em) VALUES ('t1', 'Temporada fictícia', '2025-01-01', '2025-12-31', 'encerrada', '2026-01-02')").run();
  const r = H.registrar(db, f.id, { tipo: 'transferencia', vigencia: '2025-06-02', estabelecimento_id: l2, justificativa: 'Retroativa fictícia' }, adm);
  assert.ok(r.avisos.some(a => /temporada encerrada/.test(a)));
});

// ---------- Férias ----------
test('férias: edição restrita à própria programação em aberto; importação rejeita dias, abono e sobreposição inválidos', () => {
  const { db, l1, fun } = base();
  const a = novoFunc(db, l1, fun, 'Férias Auditoria A', { admissao: '2023-01-02' }), b = novoFunc(db, l1, fun, 'Férias Auditoria B', { admissao: '2023-01-02' });
  FER.sincronizarPeriodos(db, a.id); FER.sincronizarPeriodos(db, b.id);
  const pa = db.prepare('SELECT * FROM periodos_aquisitivos WHERE funcionario_id = ? ORDER BY inicio').get(a.id);
  const pb = db.prepare('SELECT * FROM periodos_aquisitivos WHERE funcionario_id = ? ORDER BY inicio').get(b.id);
  const t = new Date().toISOString();
  db.prepare("INSERT INTO ferias (id, funcionario_id, periodo_id, inicio, dias, status, criado_em, atualizado_em) VALUES ('fa', ?, ?, '2024-03-04', 30, 'gozada', ?, ?)").run(a.id, pa.id, t, t);
  db.prepare("INSERT INTO ferias (id, funcionario_id, periodo_id, inicio, dias, status, criado_em, atualizado_em) VALUES ('fb', ?, ?, '2024-03-04', 30, 'programada', ?, ?)").run(b.id, pb.id, t, t);
  const ctx = { usuario: adm };
  assert.throws(() => FER.programar(db, ctx, { id: 'fb', funcionario_id: a.id, periodo_id: pa.id, inicio: '2024-03-04', dias: 30 }), e => e.status === 404, 'não edita férias de outra pessoa');
  assert.throws(() => FER.programar(db, ctx, { id: 'fa', funcionario_id: a.id, periodo_id: pa.id, inicio: '2024-03-04', dias: 30 }), e => e.status === 409, 'gozada é final');
  const cab = FER.COLUNAS_IMPORTACAO, lin = (dias, abono, inicio = '2024-03-11') => cab.map(c => ({ nome_funcionario: 'Férias Auditoria A', inicio_periodo_aquisitivo: pa.inicio, fim_periodo_aquisitivo: pa.fim, inicio_ferias: inicio, dias_ferias: dias, abono_dias: abono, situacao: 'programada' })[c] ?? '');
  const r = FER.importar(db, [cab, lin('45', '0', '2025-06-02'), lin('10', '15', '2025-08-04'), lin('10', '0')]);
  assert.match(r.linhas[0].erros.join(), /Dias de férias inválidos/);
  assert.match(r.linhas[1].erros.join(), /Abono inválido/);
  assert.match(r.linhas[2].erros.join(), /Sobrepõe/);
  const ap = FER.importar(db, [cab, lin('45', '0', '2025-06-02')], { aplicar: true });
  assert.equal(ap.aplicadas, 0, 'linha com erro nunca é aplicada');
});
