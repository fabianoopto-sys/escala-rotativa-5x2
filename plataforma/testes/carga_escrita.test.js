'use strict';
// RC1 §10 — Concorrência com escritas (versão reduzida de ferramentas/carga_escrita.js): sem erros, duplicidades nem bloqueios.
const test = require('node:test');
const assert = require('node:assert/strict');
const { executar } = require('../../ferramentas/carga_escrita');

test('concorrência com escritas: logins, cadastro, certificados, quiosque, IEM, agenda, escala e backup em paralelo', async () => {
  const r = await executar({ paralelismo: 8, log: () => {} });
  for (const c of r.cenarios) { assert.ok(c.ok, `${c.cenario}: ${c.nota}`); assert.equal(c.bloqueiosBanco, 0, `${c.cenario}: bloqueio do banco`); }
  assert.equal(r.integridade, 'ok'); assert.equal(r.chavesEstrangeiras, 0); assert.ok(r.aprovado);
});
