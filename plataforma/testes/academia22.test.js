'use strict';
// Academia 2.2 — Mundial Lab ampliado (simuladores matemáticos e ferramentas demonstrativas) e bloco "sequencia" (Mundial Cinema).
const test = require('node:test');
const assert = require('node:assert/strict');
const LAB = require('../src/modulos/lab_regras');
const AULA = require('../src/modulos/aula_mundial');

const calc = (s, d) => LAB.calcular(s, d).resultado;
const recusa = (s, d, re) => assert.throws(() => LAB.calcular(s, d), e => e.status === 422 && (!re || re.test(e.message)), `${s} ${JSON.stringify(d)}`);

test('catálogo: os 4 simuladores da 2.1 preservados; cada simulador declara tipo, portão, campos, rótulos e hipóteses', () => {
  const cat = LAB.catalogo(), ids = cat.map(s => s.id);
  for (const id of ['margem', 'parcelamento', 'transposicao', 'teor_ouro']) assert.ok(ids.includes(id), id);
  assert.ok(cat.length >= 13);
  for (const s of cat) {
    assert.ok(['matematico', 'demonstrativo'].includes(s.tipo), s.id);
    assert.ok(['editorial', 'especialista', 'juridico', 'institucional'].includes(s.portao), s.id);
    assert.ok(Array.isArray(s.campos) && s.campos.length && s.campos.every(c => c.k && c.rotulo && ['numero', 'texto', 'opcao'].includes(c.tipo)), s.id);
    assert.ok(Array.isArray(s.hipoteses) && s.hipoteses.length, s.id);
    assert.ok(s.rotulos && typeof s.rotulos === 'object', s.id);
  }
  // Toda ferramenta demonstrativa passa pelo portão especialista (não vira orientação técnica sem validação).
  for (const s of cat.filter(x => x.tipo === 'demonstrativo')) assert.equal(s.portao, 'especialista', s.id);
});

test('2.1 preservado: mesmos resultados de margem, parcelamento, transposição e teor de ouro', () => {
  assert.deepEqual(calc('margem', { custo: '100', preco: '250' }), { custo: 100, preco: 250, markup: 2.5, margem_percentual: 60, lucro_bruto: 150 });
  assert.equal(calc('margem', { custo: 100, margem_desejada: 40 }).preco_para_margem, 166.67);
  assert.equal(calc('parcelamento', { valor: 1000, parcelas: 10 }).parcela, 100);
  assert.equal(calc('parcelamento', { valor: 1000, parcelas: 12, juros_mensal: 2 }).parcela, 94.56);
  assert.deepEqual(calc('transposicao', { esferico: -2, cilindrico: -1, eixo: 180 }).transposta, { esferico: -3, cilindrico: 1, eixo: 90 });
  assert.equal(calc('teor_ouro', { quilates: 18 }).milesimos, 750);
  assert.equal(calc('teor_ouro', { milesimos: 585 }).quilates, 14.04);
});

test('entrada numérica: vírgula decimal, separador de milhar e recusa de texto, infinito e fora dos limites', () => {
  assert.equal(calc('margem', { custo: '1.234,50', preco: '2.469,00' }).markup, 2);
  assert.equal(calc('margem', { custo: '10,5', preco: '21' }).markup, 2);
  recusa('margem', { custo: 'abc', preco: 10 }, /Custo/);
  recusa('margem', { custo: 'Infinity', preco: 10 });
  recusa('margem', { custo: 0, preco: 10 }, /entre/);
  recusa('margem', { custo: 10 }, /preço ou a margem/);
  recusa('parcelamento', { valor: 100, parcelas: 2.5 }, /inteiro/);
  recusa('parcelamento', { valor: 100, parcelas: 49 }, /entre/);
  recusa('transposicao', { esferico: -2.1, cilindrico: -1, eixo: 90 }, /0,25/);
  recusa('teor_ouro', {}, /quilates ou os milésimos/);
  assert.throws(() => LAB.calcular('inexistente', {}), e => e.status === 404);
});

test('desconto e margem de contribuição: valores conferidos, desconto que elimina a margem e custo acima do preço', () => {
  const r = calc('desconto_contribuicao', { preco: 200, custo_variavel: 120, desconto: 10 });
  assert.equal(r.preco_com_desconto, 180); assert.equal(r.mc_original, 80); assert.equal(r.mc_original_percentual, 40);
  assert.equal(r.mc_com_desconto, 60); assert.equal(r.mc_com_desconto_percentual, 33.33); assert.equal(r.reducao_mc_percentual, 25);
  assert.equal(r.aumento_volume_necessario_percentual, 33.33); // 80 ÷ 60 − 1
  const z = calc('desconto_contribuicao', { preco: 200, custo_variavel: 120, desconto: 40 });
  assert.ok(z.aviso && !('aumento_volume_necessario_percentual' in z));
  const sem = calc('desconto_contribuicao', { preco: 100, custo_variavel: 40, desconto: 0 });
  assert.equal(sem.aumento_volume_necessario_percentual, 0);
  recusa('desconto_contribuicao', { preco: 100, custo_variavel: 100, desconto: 5 }, /não há margem/);
  recusa('desconto_contribuicao', { preco: 100, custo_variavel: 10, desconto: 101 }, /entre/);
});

test('giro e cobertura de estoque: giro, cobertura em dias e período sem vendas', () => {
  assert.deepEqual(calc('giro_cobertura', { custo_vendas: 120000, estoque_medio: 40000, dias_periodo: 360 }), { giro: 3, cobertura_dias: 120 });
  assert.deepEqual(calc('giro_cobertura', { custo_vendas: 50000, estoque_medio: 100000, dias_periodo: 365 }), { giro: 0.5, cobertura_dias: 730 });
  const z = calc('giro_cobertura', { custo_vendas: 0, estoque_medio: 1000, dias_periodo: 30 });
  assert.equal(z.giro, 0); assert.equal(z.cobertura_dias, null); assert.ok(z.aviso);
  recusa('giro_cobertura', { custo_vendas: 10, estoque_medio: 0, dias_periodo: 30 });
  recusa('giro_cobertura', { custo_vendas: 10, estoque_medio: 10, dias_periodo: 30.5 }, /inteiro/);
});

test('curva ABC: ordenação, acumulado, classes com limites usuais e personalizados, linhas inválidas', () => {
  const itens = 'Lente A; 5000\nArmação B; 3000\nSolar C; 1000\nEstojo D; 600\nFlanela E; 400';
  const r = calc('curva_abc', { itens });
  assert.equal(r.total, 10000);
  assert.deepEqual(r.itens.map(x => [x.nome, x.classe, x.acumulado]), [['Lente A', 'A', 50], ['Armação B', 'A', 80], ['Solar C', 'B', 90], ['Estojo D', 'B', 96], ['Flanela E', 'C', 100]]);
  assert.deepEqual(r.classes.map(c => c.itens), [2, 2, 1]);
  assert.equal(Math.round(r.classes.reduce((s, c) => s + c.participacao, 0)), 100);
  const p = calc('curva_abc', { itens, limite_a: 50, limite_b: 90 });
  assert.deepEqual(p.itens.map(x => x.classe), ['A', 'B', 'B', 'C', 'C']);
  assert.equal(calc('curva_abc', { itens: 'X;1.500,50\nY;499,50' }).total, 2000);
  recusa('curva_abc', { itens: 'só uma linha; 10' }, /2 a 300/);
  recusa('curva_abc', { itens: 'A 10\nB; 5' }, /Linha 1/);
  recusa('curva_abc', { itens: 'A; 0\nB; 0' }, /maior que zero/);
  recusa('curva_abc', { itens, limite_a: 90, limite_b: 80 }, /maior que o da classe A/);
});

test('ponto de equilíbrio: unidades arredondadas para cima, receita e margem inválida', () => {
  assert.deepEqual(calc('ponto_equilibrio', { custos_fixos: 30000, preco_medio: 250, custo_variavel: 150 }), { mc_unitaria: 100, mc_percentual: 40, unidades: 300, receita: 75000 });
  assert.equal(calc('ponto_equilibrio', { custos_fixos: 1000, preco_medio: 10, custo_variavel: 7 }).unidades, 334);
  recusa('ponto_equilibrio', { custos_fixos: 1000, preco_medio: 10, custo_variavel: 10 }, /não existe ponto de equilíbrio/);
});

test('composição nominal de ouro e prata: metal fino, liga, quilates e recusa de metal desconhecido', () => {
  const o = calc('composicao_metal', { metal: 'ouro', teor: 750, massa: 4 });
  assert.equal(o.massa_metal, 3); assert.equal(o.massa_liga, 1); assert.equal(o.quilates, 18); assert.ok(o.aviso);
  const p = calc('composicao_metal', { metal: 'prata', teor: 925, massa: '10,0' });
  assert.equal(p.massa_metal, 9.25); assert.equal(p.massa_liga, 0.75); assert.ok(!('quilates' in p));
  recusa('composicao_metal', { metal: 'platina', teor: 950, massa: 1 }, /ouro ou prata/);
  recusa('composicao_metal', { metal: 'ouro', teor: 1001, massa: 1 });
});

test('ferramentas demonstrativas: vergência, ponto remoto, espessura (sagita) e resistência à água, sempre com aviso', () => {
  assert.equal(calc('distancia_vergencia', { distancia_cm: 40 }).vergencia, 2.5);
  assert.equal(calc('distancia_vergencia', { distancia_cm: 66.7 }).vergencia, 1.5);
  recusa('distancia_vergencia', { distancia_cm: 5 });
  const m = calc('ponto_remoto', { esferico: -2 });
  assert.equal(m.ponto_remoto_cm, 50); assert.match(m.tipo_lente, /divergente/); assert.ok(m.aviso);
  assert.equal(calc('ponto_remoto', { esferico: 1.5 }).ponto_remoto_cm, null);
  recusa('ponto_remoto', { esferico: -2.1 }, /0,25/);
  // Espessura: maior índice → lente negativa mais fina na borda; maior diâmetro → mais espessa.
  const e150 = calc('espessura_lente', { poder: -4, indice: 1.5, diametro: 60, espessura_minima: 1 });
  const e167 = calc('espessura_lente', { poder: -4, indice: 1.67, diametro: 60, espessura_minima: 1 });
  const e150g = calc('espessura_lente', { poder: -4, indice: 1.5, diametro: 70, espessura_minima: 1 });
  assert.equal(e150.raio_mm, 125); assert.equal(e150.sagita_mm, 3.65); assert.equal(e150.espessura_borda_mm, 4.65); assert.equal(e150.espessura_centro_mm, 1);
  assert.ok(e167.espessura_borda_mm < e150.espessura_borda_mm); assert.ok(e150g.espessura_borda_mm > e150.espessura_borda_mm);
  const pos = calc('espessura_lente', { poder: 3, indice: 1.5, diametro: 60, espessura_minima: 1 });
  assert.ok(pos.espessura_centro_mm > pos.espessura_borda_mm); assert.ok(pos.aviso);
  recusa('espessura_lente', { poder: -20, indice: 1.5, diametro: 85, espessura_minima: 1 }, /modelo inválido/);
  const w = calc('resistencia_agua', { valor: 10, unidade: 'bar' });
  assert.equal(w.metros_coluna, 100); assert.match(w.leitura, /não autoriza/); assert.ok(w.aviso);
  assert.equal(calc('resistencia_agua', { valor: 50, unidade: 'm' }).bar, 5);
  assert.equal(calc('resistencia_agua', { valor: 5, unidade: 'atm' }).bar, 5.07);
  recusa('resistencia_agua', { valor: 10, unidade: 'pés' }, /Unidade/);
});

test('Aula Mundial: bloco "sequencia" (storyboard) validado; pictograma só da lista; sem marcação; aula com lab novo aceita', () => {
  const ok = { formato: 'aula-mundial/1', blocos: [{ tipo: 'sequencia', titulo: 'Recepção', quadros: [{ titulo: 'Chegada', narracao: 'O cliente entra.', visual: 'loja', plano: 'geral' }, { titulo: 'Acolhida', narracao: 'O consultor cumprimenta.', visual: 'atendimento', legenda: 'Olhe e sorria' }] },
    { tipo: 'lab', simulador: 'curva_abc', orientacao: 'Classifique os itens.' }] };
  const v = AULA.validar(ok);
  assert.equal(v.blocos[0].quadros.length, 2);
  assert.ok(AULA.componentes(v).includes('Mundial Cinema (storyboard animado)')); assert.ok(AULA.componentes(v).includes('Mundial Lab'));
  const ruim = q => assert.throws(() => AULA.validar({ formato: 'aula-mundial/1', blocos: [{ tipo: 'sequencia', titulo: 'T', quadros: q }] }), e => e.status === 422);
  ruim([{ titulo: 'a', narracao: 'b', visual: 'foto-externa' }, { titulo: 'a', narracao: 'b', visual: 'loja' }]);
  ruim([{ titulo: 'a', narracao: '<img src=x onerror=alert(1)>', visual: 'loja' }, { titulo: 'a', narracao: 'b', visual: 'loja' }]);
  ruim([{ titulo: 'a', narracao: 'b', visual: 'loja', svg: '<svg/>' }, { titulo: 'a', narracao: 'b', visual: 'loja' }]);
  ruim([{ titulo: 'a', narracao: 'b', visual: 'loja' }]);
  ruim([{ titulo: 'a', narracao: 'b', visual: 'loja', plano: 'drone' }, { titulo: 'a', narracao: 'b', visual: 'loja' }]);
});
