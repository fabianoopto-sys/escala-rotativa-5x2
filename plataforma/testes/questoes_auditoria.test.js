'use strict';
// §14 — Auditoria do banco de questões preliminar: sem erros objetivos, gabarito balanceado e texto preservado.
const test = require('node:test');
const assert = require('node:assert/strict');
const { auditar } = require('../ferramentas/auditar_questoes');
const C = require('../conteudo');
const brutoAt = require('../conteudo/questoes_atendimento');

test('banco de questões: nenhum erro objetivo (duplicata, gabarito inválido, alternativa repetida, sem justificativa)', () => {
  const r = auditar();
  assert.deepEqual(r.erros, []);
  for (const [m, x] of Object.entries(r.resumo)) {
    const pos = x.posicaoGabarito, total = pos.reduce((s, v) => s + v, 0);
    assert.ok(Math.max(...pos) / total <= 0.35, `${m}: gabarito concentrado ${pos.join('/')}`);
  }
});

test('balanceamento só muda a ordem: mesma resposta correta, mesmas alternativas e mesma justificativa', () => {
  C.questoesAtendimento.forEach((q, i) => {
    const o = brutoAt[i];
    assert.equal(q[3], o[3]); assert.equal(q[6], o[6]);
    if (o[2] === 'vf') { assert.equal(q[5], o[5]); return; }
    assert.equal(q[4][q[5]], o[4][o[5]], 'mesma alternativa correta');
    assert.deepEqual([...q[4]].sort(), [...o[4]].sort());
  });
});

test('auditoria detecta duplicata e gabarito inválido (controle do próprio verificador)', () => {
  const q = ['AP01', 1, 'multipla', 'Pergunta fictícia de controle para a auditoria?', ['Um', 'Dois', 'Três', 'Quatro'], 1, 'Justificativa fictícia.'];
  const r = auditar({ x: [q, [...q], ['AP01', 1, 'multipla', 'Outra pergunta fictícia diferente?', ['A', 'B', 'C'], 7, 'J.']] });
  assert.ok(r.erros.some(e => /duplicado/.test(e.problema)) && r.erros.some(e => /Gabarito fora/.test(e.problema)));
});
