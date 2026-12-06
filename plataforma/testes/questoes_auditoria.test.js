'use strict';
// §4–5 — Banco de questões (auditoria pedagógica, revisão versionada) e geração inteligente das provas. Dados fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const { auditar } = require('../ferramentas/auditar_questoes');
const C = require('../conteudo');
const P = require('../src/modulos/provas_regras');
const BQ = require('../src/modulos/banco_questoes');
const { abrir, gravarConfig } = require('../src/db');
const { popular } = require('../seed/demo');
const { carregarBase } = require('../seed/base');
const brutoAt = require('../conteudo/questoes_atendimento');

test('banco: nenhum erro objetivo nem alerta; metadados completos; gabarito balanceado', () => {
  const r = auditar();
  assert.deepEqual(r.erros, []);
  assert.deepEqual(r.alertas, [], JSON.stringify(r.alertas.slice(0, 3)));
  for (const [m, x] of Object.entries(r.resumo)) {
    const pos = x.posicaoGabarito, total = pos.reduce((s, v) => s + v, 0);
    if (total >= 12) assert.ok(Math.max(...pos) / total <= 0.35, `${m}: gabarito concentrado ${pos.join('/')}`);
  }
  // Temas exigidos pela auditoria pedagógica estão cobertos (todas as competências AP01–AP10 com ≥ 8 questões).
  for (const [c] of C.COMPETENCIAS_ATENDIMENTO) assert.ok(C.questoesAtendimento.filter(q => q.c === c).length >= 8, c);
  assert.ok(C.questoesAutoconhecimento.length >= 5 && C.questoesAutoconhecimento.every(q => q.c === null), 'autoconhecimento sem competência técnica');
});

test('balanceamento só muda a ordem: mesma correta, mesmas alternativas, explicações acompanham', () => {
  C.questoesAtendimento.forEach((q, i) => {
    const o = brutoAt[i];
    assert.equal(q.e, o.e); assert.equal(q.j, o.j);
    if (o.t === 'vf') { assert.equal(q.g, o.g); return; }
    assert.equal(q.a[q.g], o.a[o.g], 'mesma alternativa correta');
    assert.deepEqual([...q.a].sort(), [...o.a].sort());
    q.a.forEach((alt, k) => assert.equal(q.inc[k], o.inc[o.a.indexOf(alt)], 'explicação acompanha a alternativa'));
  });
});

test('auditoria detecta duplicata, gabarito inválido, falta de explicação e correta longa (controle do verificador)', () => {
  const base = { c: 'AP01', d: 1, t: 'multipla', e: 'Pergunta fictícia de controle para a auditoria?', a: ['Um', 'Dois', 'Três', 'Quatro'], g: 1, j: 'Justificativa fictícia.', obj: 'Objetivo.', ref: 'Ref.', inc: ['x', null, 'y', 'z'] };
  const r = auditar({ x: [base, { ...base }, { ...base, e: 'Outra pergunta fictícia diferente?', a: ['A', 'B', 'C'], g: 7 },
    { ...base, e: 'Terceira pergunta fictícia sem explicação?', inc: [] },
    { ...base, e: 'Quarta pergunta fictícia com resposta longa?', a: ['Curta', 'Uma alternativa correta muito, muito mais longa do que todas as outras', 'Breve', 'Pouca'] }] });
  assert.ok(r.erros.some(e => /duplicado/.test(e.problema)) && r.erros.some(e => /Gabarito fora/.test(e.problema)) && r.erros.some(e => /explicação/.test(e.problema)));
  assert.ok(r.alertas.some(e => /mais longa/.test(e.problema)));
});

test('revisão versionada: base antiga recebe nova versão, anterior preservada, prova aplicada intocada, aprovada volta para revisão', () => {
  const db = abrir(':memory:'); carregarBase(db, { aprovarDemo: false }); gravarConfig(db, 'ambiente_base', 'producao');
  const q1 = db.prepare("SELECT * FROM questoes WHERE codigo = 'AT-0001'").get();
  assert.equal(BQ.revisar(db).revisadas, 0, 'base nova já está na versão atual'); assert.equal(BQ.revisar(db), null, 'idempotente');
  // Simula base da revisão anterior: texto antigo, questão aprovada pela administração e uma prova já aplicada com ela.
  db.prepare("UPDATE questoes SET enunciado = 'Texto antigo fictício da questão?', status = 'aprovado', versao = 1 WHERE id = ?").run(q1.id);
  const snapshotProva = JSON.stringify([{ questao_id: q1.id, versao: 1, enunciado: 'Texto antigo fictício da questão?' }]);
  const e = db.prepare('SELECT id, empresa_id FROM estabelecimentos LIMIT 1').get(), fn = db.prepare('SELECT id FROM funcoes LIMIT 1').get();
  db.prepare("INSERT INTO funcionarios (id, empresa_id, estabelecimento_id, nome, funcao_id, admissao, time_almoco, criado_em, atualizado_em) VALUES ('f1',?,?,'Pessoa Fictícia',?,'2026-01-05','1','2026-01-05','2026-01-05')").run(e.empresa_id, e.id, fn.id);
  const f = { id: 'f1' };
  db.prepare("INSERT INTO provas (id, funcionario_id, tipo, modulo, status, itens, criada_em) VALUES ('p1', ?, 'diagnostica', 'atendimento', 'finalizada', ?, '2026-01-01')").run(f.id, snapshotProva);
  db.prepare("DELETE FROM config WHERE chave = 'banco_questoes_rev'").run();
  const r = BQ.revisar(db);
  assert.equal(r.revisadas, 1); assert.equal(r.voltaramParaRevisao, 1);
  const depois = db.prepare('SELECT * FROM questoes WHERE id = ?').get(q1.id);
  assert.equal(depois.versao, 2); assert.equal(depois.status, 'revisao', 'nunca aprovada automaticamente');
  assert.equal(depois.enunciado, C.questoesAtendimento[0].e); assert.ok(depois.objetivo && JSON.parse(depois.explicacoes).length === 4);
  const versoes = db.prepare('SELECT versao, snapshot FROM questao_versoes WHERE questao_id = ? ORDER BY versao').all(q1.id);
  assert.deepEqual(versoes.map(v => v.versao), [1, 2]); assert.match(JSON.parse(versoes[0].snapshot).enunciado, /Texto antigo|organizar/);
  assert.equal(db.prepare("SELECT itens FROM provas WHERE id = 'p1'").get().itens, snapshotProva, 'prova realizada não muda');
  // Questão assumida pela equipe (outro autor) não é sobrescrita.
  db.prepare("UPDATE questoes SET autor = 'Equipe pedagógica', enunciado = 'Versão da equipe?' WHERE codigo = 'AT-0002'").run();
  db.prepare("DELETE FROM config WHERE chave = 'banco_questoes_rev'").run(); BQ.revisar(db);
  assert.equal(db.prepare("SELECT enunciado FROM questoes WHERE codigo = 'AT-0002'").get().enunciado, 'Versão da equipe?');
});

test('geração de provas repetida: gabarito correto após embaralhar, sem padrão previsível, sem gabarito no navegador', () => {
  const db = abrir(':memory:'); popular(db);
  const questoes = db.prepare("SELECT * FROM questoes WHERE modulo = 'atendimento'").all();
  const comps = [...new Set(questoes.filter(q => q.competencia_id && q.status === 'aprovado').map(q => q.competencia_id))];
  const plano = comps.map(c => ({ competencia_id: c, quantidade: 4 }));
  const posicoes = [0, 0, 0, 0], sequencias = new Set(), porQuestao = new Map();
  for (let s = 0; s < 60; s++) {
    const g = P.gerarProva({ questoes, plano, semente: 'perfil-' + s });
    assert.equal(g.insuficiente, false);
    assert.equal(g.itens.length, plano.length * 4);
    // Distribuição por competência e por dificuldade respeitada.
    for (const c of comps) assert.equal(g.itens.filter(i => i.competencia_id === c).length, 4);
    const seq = [];
    for (const it of g.itens) {
      const q = questoes.find(x => x.id === it.questao_id);
      if (it.tipo === 'multipla' || it.tipo === 'situacional') {
        assert.equal(it.alternativas[it.gabarito], JSON.parse(q.alternativas)[JSON.parse(q.gabarito)], 'gabarito acompanha o embaralhamento');
        posicoes[it.gabarito]++; seq.push(it.gabarito);
      }
      porQuestao.set(it.questao_id, (porQuestao.get(it.questao_id) || 0) + 1);
    }
    sequencias.add(seq.join(''));
    const pub = JSON.stringify(P.visaoPublica(g.itens));
    assert.ok(!/gabarito|justificativa|"ordem"/.test(pub), 'navegador nunca recebe gabarito');
  }
  const total = posicoes.reduce((a, b) => a + b, 0);
  for (const p of posicoes) assert.ok(p / total > 0.15 && p / total < 0.35, `posições sem viés: ${posicoes}`);
  assert.equal(sequencias.size, 60, 'nenhuma sequência de gabarito se repete entre provas');
  // Mesma semente → mesma prova (reprodutível e auditável).
  assert.deepEqual(P.gerarProva({ questoes, plano, semente: 'x' }).itens.map(i => i.questao_id), P.gerarProva({ questoes, plano, semente: 'x' }).itens.map(i => i.questao_id));
  // Controle de repetição e exposição: com histórico recente, as questões usadas são evitadas quando há alternativas.
  const primeira = P.gerarProva({ questoes, plano: plano.slice(0, 2), semente: 'a' });
  const usadas = new Set(primeira.itens.map(i => i.questao_id));
  const segunda = P.gerarProva({ questoes, plano: plano.slice(0, 2), usadas, semente: 'b' });
  assert.ok(segunda.itens.filter(i => usadas.has(i.questao_id)).length <= 2, 'reavaliação evita repetir questões');
  const expostas = questoes.map(q => ({ ...q, usos: usadas.has(q.id) ? 50 : 0 }));
  const terceira = P.gerarProva({ questoes: expostas, plano: plano.slice(0, 2), semente: 'c' });
  assert.ok(terceira.itens.filter(i => usadas.has(i.questao_id)).length <= 2, 'questões muito expostas ficam por último');
  // Banco insuficiente é sinalizado, nunca completado com questões não aprovadas.
  const ins = P.gerarProva({ questoes, plano: [{ competencia_id: comps[0], quantidade: 999 }] });
  assert.equal(ins.insuficiente, true);
  // Formas equivalentes: mesmo plano, conjuntos disjuntos.
  const [fa, fb] = P.gerarEquivalentes({ questoes, plano: plano.slice(0, 3) });
  assert.equal(fa.itens.filter(i => fb.itens.some(j => j.questao_id === i.questao_id)).length, 0);
  // Ordem fixa preservada para alternativas numéricas.
  const num = { id: 'n', status: 'aprovado', tipo: 'multipla', competencia_id: 'k', dificuldade: 2, alternativas: JSON.stringify(['40 anos', '45 anos', '50 anos', '55 anos']), gabarito: '2' };
  const gn = P.gerarProva({ questoes: [num], plano: [{ competencia_id: 'k', quantidade: 1 }], semente: 'z' });
  assert.deepEqual(gn.itens[0].alternativas, ['40 anos', '45 anos', '50 anos', '55 anos']); assert.equal(gn.itens[0].gabarito, 2);
});
