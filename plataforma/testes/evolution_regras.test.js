'use strict';
// Mundial Evolution — regras puras: normalização entre lojas, IEM, Marco Zero, missões, Missão Mundial, reconhecimentos, medalhas e privacidade.
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/modulos/evolution_regras');

const P = { ...R.PARAMETROS_PADRAO, marcoZeroConcluido: true };
// Participante fictício completo: todos os indicadores com dado.
function pessoa(id, v, extra = {}) {
  const p = {
    id, nome: id, funcao: extra.funcao || 'Vendedor', elegivel: true, integracao: false, participacao: 1,
    pratica: v, provas: [{ modulo: 'atendimento', tipo: 'diagnostica', status: 'finalizada', nota: Math.max(0, v - 20), data: '2026-07-10' }, { modulo: 'atendimento', tipo: 'direcionada', status: 'finalizada', nota: v, data: '2026-10-20' },
      { modulo: 'cultura', tipo: 'diagnostica', status: 'finalizada', nota: v, data: '2026-10-21' }],
    planos: { noPrazo: 1, devidos: 1, atrasados: 0 }, colaboracoes: 2,
    competencias: { itens: [{ situacao: 'atinge', nivel: 4, segmento: 'Atendimento presencial' }, { situacao: v >= 70 ? 'atinge' : 'abaixo_da_meta', nivel: 3, segmento: 'Atendimento presencial' }] },
    ...extra,
  };
  p.indicadores = R.indicadoresParticipante(p, P);
  return p;
}
const loja = (id, ps) => { const idx = R.indiceLoja(ps, P); return { id, nome: id, cor: '#000000', idx, missoes: R.missoesLoja(ps, idx, P), mentoriasEntreLojas: 1 }; };

test('equipes de tamanhos diferentes com desempenho equivalente têm o MESMO IEM (soma de pontos não conta)', () => {
  const grande = Array.from({ length: 10 }, (_, i) => pessoa('g' + i, 80));
  const pequena = Array.from({ length: 3 }, (_, i) => pessoa('p' + i, 80));
  const a = R.indiceLoja(grande, P), b = R.indiceLoja(pequena, P);
  assert.equal(a.iem, b.iem);
  assert.equal(a.elegiveis, 10); assert.equal(b.elegiveis, 3);
});

test('exemplo do documento: menos pontos acumulados, melhor média → loja menor vence pelo índice proporcional', () => {
  const l1 = loja('L1', Array.from({ length: 10 }, (_, i) => pessoa('a' + i, 80)));
  const l2 = loja('L2', Array.from({ length: 3 }, (_, i) => pessoa('b' + i, 90)));
  const exc = R.reconhecimentos([l1, l2], P).find(r => r.codigo === 'excelencia_mundial');
  assert.deepEqual(exc.vencedores, ['L2']);
});

test('composição funcional diferente: resultados por função ficam separados', () => {
  const idx = R.indiceLoja([pessoa('v1', 80), pessoa('v2', 70), pessoa('c1', 90, { funcao: 'Caixa' })], P);
  assert.deepEqual(Object.keys(idx.porFuncao).sort(), ['Caixa', 'Vendedor']);
  assert.equal(idx.porFuncao.Caixa.n, 1);
});

test('loja sem participantes e avaliações insuficientes não são classificáveis (sem vencedor artificial)', () => {
  assert.equal(R.indiceLoja([], P).status, 'sem_participantes');
  const semPratica = [pessoa('x', 80, { pratica: null }), pessoa('y', 80, { pratica: null })].map(p => ({ ...p, indicadores: R.indicadoresParticipante(p, P) }));
  const idx = R.indiceLoja(semPratica, P);
  assert.equal(idx.status, 'nao_classificavel');
  assert.equal(idx.pesosDisponiveis, 75, 'peso do atendimento NÃO é redistribuído');
  assert.equal(idx.indicadores.atendimento.pendentes, 2);
  const r = R.reconhecimentos([loja('A', semPratica), loja('B', [pessoa('z1', 90), pessoa('z2', 90)])], P).find(x => x.codigo === 'excelencia_mundial');
  assert.equal(r.situacao, 'sem_dados_comparaveis');
});

test('zero, ausência de dado, pendente e não aplicável são estados distintos', () => {
  const p = pessoa('a', 80, { colaboracoes: 0, planos: { noPrazo: 0, devidos: 0 }, pratica: null, competencias: { itens: [] } });
  const ind = R.indicadoresParticipante(p, P);
  assert.deepEqual([ind.colaboracao.estado, ind.colaboracao.valor], ['ok', 0]);
  assert.equal(ind.planos.estado, 'sem_dado');
  assert.equal(ind.atendimento.estado, 'pendente');
  assert.equal(ind.cobertura.estado, 'nao_aplicavel');
});

test('competência não aplicável não penaliza a cobertura', () => {
  const p = pessoa('a', 80, { competencias: { itens: [{ situacao: 'atinge', nivel: 4 }, { situacao: 'nao_se_aplica', nivel: null }] } });
  assert.equal(R.indicadoresParticipante(p, P).cobertura.valor, 100);
});

test('Marco Zero: quem parte baixo não tem vantagem desproporcional e quem já é excelente não é prejudicado', () => {
  const baixo = R.evolucaoModulo(40, 70, P), alto = R.evolucaoModulo(90, 92, P), excelenteEstavel = R.evolucaoModulo(95, 93, P);
  assert.equal(baixo.valor, 50);                    // 30 de 60 pontos de margem
  assert.equal(alto.valor, 92);                     // manutenção de alto desempenho
  assert.equal(excelenteEstavel.valor, 93);         // pequena queda dentro da tolerância
  assert.equal(R.evolucaoModulo(30, 30, P).valor, 0);
  // Redução proposital do resultado inicial não ultrapassa 100 e não supera quem mantém excelência
  assert.ok(R.evolucaoModulo(0, 60, P).valor < R.evolucaoModulo(85, 90, P).valor);
});

test('repetir provas não acumula: vale o par Marco Zero (1ª diagnóstica) → mais recente', () => {
  const pares = R.paresEvolucao([
    { modulo: 'atendimento', tipo: 'diagnostica', status: 'finalizada', nota: 50, data: '2026-07-01' },
    { modulo: 'atendimento', tipo: 'direcionada', status: 'finalizada', nota: 60, data: '2026-08-01' },
    { modulo: 'atendimento', tipo: 'direcionada', status: 'finalizada', nota: 70, data: '2026-09-01' },
    { modulo: 'atendimento', tipo: 'diagnostica', status: 'finalizada', nota: 20, data: '2026-09-15' }]);
  assert.equal(pares.atendimento.inicial, 50);
  assert.equal(pares.atendimento.atual, 20, 'nova diagnóstica não redefine o Marco Zero');
});

test('resultados ficam preliminares até a conclusão do Marco Zero', () => {
  const ps = [pessoa('a', 80), pessoa('b', 80)];
  assert.equal(R.indiceLoja(ps, { ...P, marcoZeroConcluido: false }).status, 'preliminar');
  assert.equal(R.indiceLoja(ps, P).status, 'oficial');
});

test('férias/afastamento, integração e inelegibilidade tiram a pessoa do denominador (sem penalizar)', () => {
  const ps = [pessoa('a', 80), pessoa('b', 80), pessoa('ferias', 10, { participacao: 0.2 }), pessoa('novo', 10, { integracao: true }), pessoa('otico', 10, { elegivel: false, funcao: 'Ótico' })];
  const idx = R.indiceLoja(ps, P);
  assert.equal(idx.elegiveis, 2);
  assert.equal(idx.iem, R.indiceLoja(ps.slice(0, 2), P).iem);
  assert.equal(Object.values(idx.excluidos).reduce((a, n) => a + n, 0), 3);
});

test('missões proporcionais: 8 de 10 e 3 de 3 conquistam a mesma missão', () => {
  const l1 = [...Array.from({ length: 8 }, (_, i) => pessoa('a' + i, 80)), ...Array.from({ length: 2 }, (_, i) => pessoa('b' + i, 80, { planos: { noPrazo: 0, devidos: 1, atrasados: 1 } }))];
  const l2 = Array.from({ length: 3 }, (_, i) => pessoa('c' + i, 80));
  const m1 = R.missoesLoja(l1, R.indiceLoja(l1, P), P).find(m => m.codigo === 'academia_em_dia');
  const m2 = R.missoesLoja(l2, R.indiceLoja(l2, P), P).find(m => m.codigo === 'academia_em_dia');
  assert.deepEqual([m1.numerador, m1.denominador, m1.valor, m1.concluida], [8, 10, 80, true]);
  assert.deepEqual([m2.valor, m2.concluida], [100, true]);
});

test('Missão Mundial: só desbloqueia quando TODAS as lojas cumprem', () => {
  const forte = () => loja('A', [pessoa('a1', 95), pessoa('a2', 95)]), fraca = loja('B', [pessoa('b1', 60), pessoa('b2', 60)]);
  const mm1 = R.missaoMundial([forte(), fraca], P), mm2 = R.missaoMundial([forte(), { ...forte(), id: 'C' }], P);
  assert.equal(mm1.desafios.find(d => d.codigo === 'mm_iem').desbloqueada, false);
  assert.equal(mm2.desafios.find(d => d.codigo === 'mm_iem').desbloqueada, true);
  assert.equal(mm1.lema, 'Juntos Somos Mais Fortes, Unidos Somos Invencíveis');
  assert.ok(R.missaoMundial([forte()], P).observacao, 'exige ao menos duas lojas');
});

test('reconhecimentos: empate técnico dentro da margem e conquistas simultâneas', () => {
  const a = loja('A', [pessoa('a1', 80), pessoa('a2', 80)]), b = loja('B', [pessoa('b1', 81), pessoa('b2', 81)]);
  const r = R.reconhecimentos([a, b], P).find(x => x.codigo === 'excelencia_mundial');
  assert.equal(r.situacao, 'empate'); assert.deepEqual(r.vencedores.sort(), ['A', 'B']);
});

test('medalhas: segmentos não aplicáveis não aparecem como obrigação; critérios desbloqueiam', () => {
  const p = pessoa('a', 92, { colaboracoes: 2, certificados: 1 });
  const ms = R.medalhasParticipante(p, { iem: 90, classificavel: true, missoesConcluidas: 1 }, P);
  const m = c => ms.find(x => x.codigo === c);
  assert.equal(m('especialista_joias').aplicavel, false);
  assert.equal(m('mestre_atendimento').conquistada, true);
  assert.equal(m('multiplicador').conquistada, true);
  assert.equal(m('embaixador_mundial').conquistada, true);
  assert.equal(m('excelencia_coletiva').conquistada, true);
  const fora = R.medalhasParticipante({ ...p, elegivel: false }, { iem: 90, classificavel: true, missoesConcluidas: 1 }, P);
  assert.equal(fora.find(x => x.codigo === 'excelencia_coletiva').aplicavel, false);
});

test('privacidade: equipes pequenas não expõem indicadores no painel coletivo', () => {
  const pequena = loja('P', [pessoa('x1', 80), pessoa('x2', 40)]);
  const prot = R.protegerColetivo(pequena, P);
  assert.equal(prot.suprimido, true); assert.equal(prot.iem, null); assert.equal(prot.indicadores, null);
  assert.ok(prot.missoes.every(m => m.valor === null));
  assert.equal(R.protegerColetivo(loja('G', [pessoa('a', 80), pessoa('b', 80), pessoa('c', 80)]), P).suprimido, false);
});

test('níveis individuais e validação de pesos', () => {
  assert.equal(R.nivelIndividual(0, P).codigo, 'bronze');
  assert.equal(R.nivelIndividual(5000, P).codigo, 'ouro');
  assert.equal(R.nivelIndividual(40000, P).proximo, null);
  assert.equal(R.nivelIndividual(3750, P).progresso, 50);
  assert.ok(R.validarParametros({ ...P, pesos: { ...P.pesos, atendimento: 30 } }).length > 0);
  assert.deepEqual(R.validarParametros(P), []);
});
