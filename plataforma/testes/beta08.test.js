'use strict';
// BETA 0.8 — Jornada padrão das semanas normais (provisória, sem retroatividade) e fluxos integrados do comando mestre.
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir, novoId, agora } = require('../src/db');
const { popular } = require('../seed/demo');
const H = require('../src/modulos/horarios');
const DISP = require('../src/modulos/disponibilidade');

function base() { const db = abrir(':memory:'); popular(db); return db; }
const lojas = db => db.prepare('SELECT id FROM estabelecimentos ORDER BY nome').all().map(l => l.id);
function pessoaSemJornada(db, equipe = '1') {
  const f = db.prepare('SELECT empresa_id, estabelecimento_id, funcao_id FROM funcionarios LIMIT 1').get(), id = novoId();
  db.prepare('INSERT INTO funcionarios (id, empresa_id, estabelecimento_id, nome, funcao_id, admissao, time_almoco, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, f.empresa_id, f.estabelecimento_id, 'Pessoa Fictícia Sem Jornada', f.funcao_id, '2026-01-05', equipe, agora(), agora());
  return db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(id);
}

test('jornada padrão: 08h–18h, 96 min, 8h24 por dia e 42h em cinco dias; barras derivadas dos dados', () => {
  const db = base(), j = H.jornadaPadrao(db);
  assert.equal(j.jornadaDiariaMin, 8 * 60 + 24); assert.equal(j.jornadaSemanalMin, 42 * 60);
  assert.equal(j.vigencia_inicio, '2026-12-16'); assert.equal(j.provisorio, true);
  assert.deepEqual(j.coberturaEquipes.map(f => [f.inicio, f.fim, f.atendem.join('')]), [
    ['08:00', '11:00', '12'], ['11:00', '12:36', '2'], ['12:36', '14:12', '1'], ['14:12', '18:00', '12']]);
  // Coerência: a faixa de cada equipe tem exatamente o intervalo; fora da jornada ou divergente é recusado.
  assert.throws(() => H.validarJornada({ ...j, equipes: { '1': '11:00-12:00', '2': '12:36-14:12' } }), /não corresponde/);
  assert.throws(() => H.validarJornada({ ...j, equipes: { '1': '07:00-08:36', '2': '12:36-14:12' } }), /fora da jornada/);
  assert.throws(() => H.validarJornada({ ...j, intervaloMin: 10 }), /entre 30 e 180/);
});

test('jornada padrão: faixas criadas uma vez por loja, com vigência futura e sem retroatividade', () => {
  const db = base();
  H.garantirPadraoJornada(db); H.garantirPadraoJornada(db);
  for (const l of lojas(db)) {
    const fx = db.prepare("SELECT equipe, inicio, fim, provisorio FROM horarios_almoco WHERE estabelecimento_id = ? AND vigencia_inicio = '2026-12-16' ORDER BY equipe").all(l);
    assert.deepEqual(fx.map(x => [x.equipe, x.inicio, x.fim, x.provisorio]), [['1', '11:00', '12:36', 1], ['2', '12:36', '14:12', 1]]);
  }
  const f = pessoaSemJornada(db, '1');
  assert.equal(H.resolver(db, f, '2026-12-15').inicio, '11:00'); assert.equal(H.resolver(db, f, '2026-12-15').fim, '13:00', 'antes da vigência: regra anterior');
  const depois = H.resolver(db, f, '2026-12-16'); assert.equal(depois.fim, '12:36'); assert.equal(depois.provisorio, true);
  const b = pessoaSemJornada(db, '2'); assert.deepEqual([H.resolver(db, b, '2027-01-04').inicio, H.resolver(db, b, '2027-01-04').fim], ['12:36', '14:12']);
  // Escala validada prevalece sobre o padrão.
  assert.equal(H.resolverJornada(db, f, '2027-01-04', { entrada: '09:00', saida: '19:00' }).origem, 'escala');
  assert.equal(H.resolverJornada(db, f, '2026-12-01'), null, 'sem jornada antes da vigência');
});

test('disponibilidade usa o padrão provisório só dentro da vigência e nunca o confirma', () => {
  const db = base(); H.garantirPadraoJornada(db);
  const f = pessoaSemJornada(db, '1');
  const antes = DISP.consultar(db, f.id, '2026-12-14T09:00', '2026-12-14T09:30', { hoje: '2026-12-10' });
  assert.equal(antes.estado, 'insuficiente');
  const depois = DISP.consultar(db, f.id, '2027-01-05T09:00', '2027-01-05T09:30', { hoje: '2026-12-10' });
  assert.notEqual(depois.estado, 'confirmada'); assert.ok(depois.motivos.some(m => /padrão provisória/.test(m)), JSON.stringify(depois));
  const almoco = DISP.consultar(db, f.id, '2027-01-05T11:30', '2027-01-05T12:00', { hoje: '2026-12-10' });
  assert.equal(almoco.estado, 'conflito'); assert.ok(almoco.motivos.some(m => /almoço \(11:00–12:36/.test(m)));
  const fora = DISP.consultar(db, f.id, '2027-01-05T18:00', '2027-01-05T18:30', { hoje: '2026-12-10' });
  assert.ok(fora.motivos.some(m => /Fora da jornada \(08:00–18:00\)/.test(m)));
});
