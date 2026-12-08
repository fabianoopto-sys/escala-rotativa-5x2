'use strict';
// Mundial Lab — simuladores (regras puras, sem banco). Resultados educativos: não substituem a política comercial da loja,
// a tabela de preços vigente, o manual do fabricante nem a conduta de profissional habilitado.
// Cada simulador declara: tipo ('matematico' = cálculo exato a partir dos dados; 'demonstrativo' = modelo simplificado para
// ilustrar um conceito, com hipóteses explícitas), portão de validação, campos, rótulos, hipóteses e referências.
// Não há calculadora clínica: nada aqui prescreve, diagnostica ou indica produto.
const { erro } = require('../http');

const vazio = v => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const num = (v, nome, { min = -Infinity, max = Infinity, inteiro = false } = {}) => {
  const n = typeof v === 'string' ? Number(v.trim().replace(/\./g, (m, i, s) => (s.includes(',') ? '' : m)).replace(',', '.')) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) throw erro(422, `Valor inválido: ${nome}.`);
  if (n < min || n > max) throw erro(422, `${nome}: informe um valor entre ${String(min).replace('.', ',')} e ${String(max).replace('.', ',')}.`);
  if (inteiro && !Number.isInteger(n)) throw erro(422, `${nome}: número inteiro.`);
  return n;
};
const r2 = x => Math.round(x * 100) / 100;
const r3 = x => Math.round(x * 1000) / 1000;
const quarto = x => Math.round(x * 4) / 4; // dioptrias em passos de 0,25
const N = (k, rotulo, extra = {}) => ({ k, rotulo, tipo: 'numero', ...extra });

const SIMULADORES = {
  margem: {
    titulo: 'Margem e markup', tipo: 'matematico', portao: 'editorial',
    campos: [N('custo', 'Custo (R$)'), N('preco', 'Preço de venda (R$, opcional)', { opcional: true }), N('margem_desejada', 'Margem desejada (%, opcional)', { opcional: true })],
    rotulos: { custo: 'Custo (R$)', preco: 'Preço (R$)', markup: 'Markup (×)', margem_percentual: 'Margem bruta (%)', lucro_bruto: 'Lucro bruto (R$)', preco_para_margem: 'Preço para a margem desejada (R$)' },
    hipoteses: ['Markup = preço ÷ custo; margem bruta = (preço − custo) ÷ preço.', 'Não considera impostos, comissões nem despesas: é a margem bruta sobre o custo informado.'],
    calcular({ custo, preco, margem_desejada }) {
      const c = num(custo, 'Custo', { min: 0.01, max: 1e7 });
      const out = { custo: r2(c) };
      if (!vazio(preco)) {
        const p = num(preco, 'Preço', { min: 0.01, max: 1e8 });
        out.preco = r2(p); out.markup = r3(p / c); out.margem_percentual = r2(((p - c) / p) * 100); out.lucro_bruto = r2(p - c);
      }
      if (!vazio(margem_desejada)) out.preco_para_margem = r2(c / (1 - num(margem_desejada, 'Margem desejada (%)', { min: 0, max: 95 }) / 100));
      if (!('preco' in out) && !('preco_para_margem' in out)) throw erro(422, 'Informe o preço ou a margem desejada.');
      return out;
    },
  },
  parcelamento: {
    titulo: 'Parcelamento', tipo: 'matematico', portao: 'editorial',
    campos: [N('valor', 'Valor (R$)'), N('parcelas', 'Parcelas'), N('juros_mensal', 'Juros ao mês (%; 0 = sem juros)', { opcional: true })],
    rotulos: { valor: 'Valor (R$)', parcelas: 'Parcelas', juros_mensal_percentual: 'Juros ao mês (%)', parcela: 'Parcela (R$)', total: 'Total pago (R$)', juros_total: 'Juros totais (R$)' },
    hipoteses: ['Sistema Price (parcelas iguais): parcela = V·i ÷ (1 − (1 + i)^−n); sem juros, parcela = V ÷ n.', 'Condições reais dependem da política comercial e da operadora.'],
    calcular({ valor, parcelas, juros_mensal }) {
      const v = num(valor, 'Valor', { min: 0.01, max: 1e7 }), n = num(parcelas, 'Parcelas', { min: 1, max: 48, inteiro: true });
      const i = num(vazio(juros_mensal) ? 0 : juros_mensal, 'Juros ao mês (%)', { min: 0, max: 20 }) / 100;
      const parcela = i === 0 ? v / n : (v * i) / (1 - Math.pow(1 + i, -n));
      return { valor: r2(v), parcelas: n, juros_mensal_percentual: r2(i * 100), parcela: r2(parcela), total: r2(parcela * n), juros_total: r2(parcela * n - v) };
    },
  },
  transposicao: {
    titulo: 'Transposição de receita (cilindro)', tipo: 'matematico', portao: 'especialista',
    campos: [N('esferico', 'Esférico (D)'), N('cilindrico', 'Cilíndrico (D)'), N('eixo', 'Eixo (1 a 180)')],
    rotulos: { transposta: 'Receita transposta', equivalente_esferico: 'Equivalente esférico (D)', aviso: 'Atenção' },
    hipoteses: ['esf′ = esf + cil; cil′ = −cil; eixo′ = eixo ± 90 (no intervalo 1–180); equivalente esférico = esf + cil ÷ 2.', 'A transposição só muda a forma de escrever a mesma receita.'],
    calcular({ esferico, cilindrico, eixo }) {
      const e = num(esferico, 'Esférico', { min: -30, max: 30 }), c = num(cilindrico, 'Cilíndrico', { min: -10, max: 10 }), x = num(eixo, 'Eixo', { min: 1, max: 180, inteiro: true });
      if (quarto(e) !== e || quarto(c) !== c) throw erro(422, 'Use passos de 0,25 dioptria.');
      let novoEixo = x + 90 > 180 ? x - 90 : x + 90;
      if (novoEixo === 0) novoEixo = 180;
      return { original: { esferico: e, cilindrico: c, eixo: x }, transposta: { esferico: r2(e + c), cilindrico: r2(-c), eixo: novoEixo }, equivalente_esferico: r2(e + c / 2),
        aviso: 'Exercício de cálculo. A receita é do profissional que a prescreveu; qualquer dúvida sobre a receita é levada a ele.' };
    },
  },
  teor_ouro: {
    titulo: 'Teor do ouro (quilates e milésimos)', tipo: 'matematico', portao: 'editorial',
    campos: [N('quilates', 'Quilates (k)', { opcional: true }), N('milesimos', 'ou milésimos', { opcional: true })],
    rotulos: { quilates: 'Quilates', milesimos: 'Milésimos', percentual: 'Ouro na liga (%)' },
    hipoteses: ['Milésimos = quilates ÷ 24 × 1000 (ex.: 18 k = 750).', 'Valor nominal: a marcação não comprova a autenticidade da peça.'],
    calcular({ quilates, milesimos }) {
      if (!vazio(quilates)) { const k = num(quilates, 'Quilates', { min: 1, max: 24 }); return { quilates: k, milesimos: Math.round((k / 24) * 1000), percentual: r2((k / 24) * 100) }; }
      if (vazio(milesimos)) throw erro(422, 'Informe os quilates ou os milésimos.');
      const m = num(milesimos, 'Milésimos', { min: 1, max: 1000 });
      return { milesimos: m, quilates: r2((m / 1000) * 24), percentual: r2(m / 10) };
    },
  },
  // ---------- 2.2 — Administração comercial e financeira ----------
  desconto_contribuicao: {
    titulo: 'Desconto e margem de contribuição', tipo: 'matematico', portao: 'editorial',
    campos: [N('preco', 'Preço de tabela (R$)'), N('custo_variavel', 'Custos variáveis por unidade (R$: produto + variáveis)'), N('desconto', 'Desconto (%)')],
    rotulos: { preco_com_desconto: 'Preço com desconto (R$)', mc_original: 'Margem de contribuição sem desconto (R$)', mc_original_percentual: 'Margem de contribuição sem desconto (%)',
      mc_com_desconto: 'Margem de contribuição com desconto (R$)', mc_com_desconto_percentual: 'Margem de contribuição com desconto (%)', reducao_mc_percentual: 'Redução da margem de contribuição por unidade (%)',
      aumento_volume_necessario_percentual: 'Aumento de vendas necessário para manter a contribuição total (%)', aviso: 'Atenção' },
    hipoteses: ['Margem de contribuição (MC) = preço − custos variáveis por unidade.', 'Volume necessário = MC sem desconto ÷ MC com desconto − 1 (mantém a contribuição total, com custos variáveis constantes).', 'Não inclui impostos sobre a venda se não estiverem nos custos variáveis informados.'],
    calcular({ preco, custo_variavel, desconto }) {
      const p = num(preco, 'Preço de tabela', { min: 0.01, max: 1e8 }), cv = num(custo_variavel, 'Custos variáveis', { min: 0, max: 1e8 }), d = num(desconto, 'Desconto (%)', { min: 0, max: 100 });
      if (cv >= p) throw erro(422, 'Os custos variáveis já igualam ou superam o preço de tabela: não há margem de contribuição a preservar.');
      const pd = p * (1 - d / 100), mc0 = p - cv, mc1 = pd - cv;
      const out = { preco_com_desconto: r2(pd), mc_original: r2(mc0), mc_original_percentual: r2((mc0 / p) * 100), mc_com_desconto: r2(mc1),
        mc_com_desconto_percentual: pd > 0 ? r2((mc1 / pd) * 100) : null, reducao_mc_percentual: r2(((mc0 - mc1) / mc0) * 100) };
      if (mc1 <= 0) out.aviso = 'Com este desconto a venda não cobre os custos variáveis: nenhum aumento de volume recupera a contribuição.';
      else out.aumento_volume_necessario_percentual = r2((mc0 / mc1 - 1) * 100);
      return out;
    },
  },
  giro_cobertura: {
    titulo: 'Giro e cobertura de estoque', tipo: 'matematico', portao: 'editorial',
    campos: [N('custo_vendas', 'Custo das mercadorias vendidas no período (R$)'), N('estoque_medio', 'Estoque médio a custo no período (R$)'), N('dias_periodo', 'Dias do período')],
    rotulos: { giro: 'Giro no período (vezes)', cobertura_dias: 'Cobertura média (dias)', aviso: 'Atenção' },
    hipoteses: ['Giro = custo das mercadorias vendidas ÷ estoque médio (ambos a custo, no mesmo período).', 'Cobertura (dias) = dias do período ÷ giro.', 'Estoque médio simples = (estoque inicial + estoque final) ÷ 2, quando não houver média melhor.'],
    calcular({ custo_vendas, estoque_medio, dias_periodo }) {
      const cmv = num(custo_vendas, 'Custo das mercadorias vendidas', { min: 0, max: 1e10 }), em = num(estoque_medio, 'Estoque médio', { min: 0.01, max: 1e10 }), d = num(dias_periodo, 'Dias do período', { min: 1, max: 3660, inteiro: true });
      if (cmv === 0) return { giro: 0, cobertura_dias: null, aviso: 'Sem vendas no período: o estoque não girou e a cobertura não é calculável.' };
      const g = cmv / em;
      return { giro: r2(g), cobertura_dias: Math.round(d / g) };
    },
  },
  curva_abc: {
    titulo: 'Curva ABC', tipo: 'matematico', portao: 'editorial',
    campos: [{ k: 'itens', rotulo: 'Itens: um por linha, no formato "nome; valor" (valor = vendas ou custo no período)', tipo: 'texto' },
      N('limite_a', 'Limite acumulado da classe A (%, usual 80)', { opcional: true }), N('limite_b', 'Limite acumulado da classe B (%, usual 95)', { opcional: true })],
    rotulos: { total: 'Total (R$)', classes: 'Resumo por classe', itens: 'Itens classificados' },
    hipoteses: ['Ordena os itens do maior para o menor valor e acumula o percentual.', 'O item entra na classe A enquanto o acumulado ANTES dele for menor que o limite A; idem para B.', 'Os limites 80/95 são uma convenção usual, não uma regra: ajuste conforme a análise.'],
    calcular({ itens, limite_a, limite_b }) {
      if (typeof itens !== 'string' || !itens.trim()) throw erro(422, 'Informe os itens (um por linha: nome; valor).');
      const linhas = itens.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (linhas.length < 2 || linhas.length > 300) throw erro(422, 'Informe de 2 a 300 itens.');
      const lista = linhas.map((l, i) => { const m = l.match(/^(.{1,80}?)\s*[;\t]\s*(.+)$/); if (!m) throw erro(422, `Linha ${i + 1}: use "nome; valor".`);
        return { nome: m[1].trim(), valor: num(m[2], `valor da linha ${i + 1}`, { min: 0, max: 1e10 }) }; });
      const A = vazio(limite_a) ? 80 : num(limite_a, 'Limite A (%)', { min: 1, max: 99 }), B = vazio(limite_b) ? 95 : num(limite_b, 'Limite B (%)', { min: 1, max: 100 });
      if (B <= A) throw erro(422, 'O limite da classe B deve ser maior que o da classe A.');
      const total = lista.reduce((s, x) => s + x.valor, 0);
      if (total <= 0) throw erro(422, 'A soma dos valores precisa ser maior que zero.');
      let acum = 0;
      const ord = [...lista].sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR')).map(x => {
        const antes = acum; acum += (x.valor / total) * 100;
        return { nome: x.nome, valor: r2(x.valor), participacao: r2((x.valor / total) * 100), acumulado: r2(acum), classe: antes < A ? 'A' : antes < B ? 'B' : 'C' };
      });
      const classes = ['A', 'B', 'C'].map(c => { const xs = ord.filter(x => x.classe === c); return { classe: c, itens: xs.length, participacao: r2(xs.reduce((s, x) => s + x.participacao, 0)) }; });
      return { total: r2(total), classes, itens: ord };
    },
  },
  ponto_equilibrio: {
    titulo: 'Ponto de equilíbrio', tipo: 'matematico', portao: 'editorial',
    campos: [N('custos_fixos', 'Custos fixos do período (R$)'), N('preco_medio', 'Preço médio de venda por unidade (R$)'), N('custo_variavel', 'Custos variáveis por unidade (R$)')],
    rotulos: { mc_unitaria: 'Margem de contribuição por unidade (R$)', mc_percentual: 'Margem de contribuição (%)', unidades: 'Ponto de equilíbrio (unidades, arredondado para cima)', receita: 'Ponto de equilíbrio (receita, R$)' },
    hipoteses: ['Ponto de equilíbrio (unidades) = custos fixos ÷ margem de contribuição por unidade.', 'Receita de equilíbrio = custos fixos ÷ margem de contribuição percentual.', 'Supõe preço, custo variável e mix constantes no período.'],
    calcular({ custos_fixos, preco_medio, custo_variavel }) {
      const cf = num(custos_fixos, 'Custos fixos', { min: 0, max: 1e10 }), p = num(preco_medio, 'Preço médio', { min: 0.01, max: 1e8 }), cv = num(custo_variavel, 'Custos variáveis', { min: 0, max: 1e8 });
      const mc = p - cv;
      if (mc <= 0) throw erro(422, 'O custo variável é igual ou maior que o preço: não existe ponto de equilíbrio com esses dados.');
      return { mc_unitaria: r2(mc), mc_percentual: r2((mc / p) * 100), unidades: Math.ceil(cf / mc - 1e-9), receita: r2(cf / (mc / p)) };
    },
  },
  composicao_metal: {
    titulo: 'Composição nominal de ouro e prata', tipo: 'matematico', portao: 'editorial',
    campos: [{ k: 'metal', rotulo: 'Metal', tipo: 'opcao', opcoes: [['ouro', 'Ouro'], ['prata', 'Prata']] }, N('teor', 'Teor em milésimos (ex.: 750, 925)'), N('massa', 'Massa da peça (g)')],
    rotulos: { metal: 'Metal', teor: 'Teor (milésimos)', percentual: 'Metal fino na liga (%)', massa_metal: 'Metal fino (g, nominal)', massa_liga: 'Outros metais da liga (g, nominal)', quilates: 'Equivalente em quilates', aviso: 'Atenção' },
    hipoteses: ['Metal fino (g) = massa × teor ÷ 1000.', 'Considera a peça inteira do mesmo metal: pedras, soldas, fechos e revestimentos não entram.', 'Valor nominal: a marcação e o cálculo não comprovam a autenticidade da peça.'],
    calcular({ metal, teor, massa }) {
      if (!['ouro', 'prata'].includes(metal)) throw erro(422, 'Metal: escolha ouro ou prata.');
      const t = num(teor, 'Teor (milésimos)', { min: 1, max: 1000 }), m = num(massa, 'Massa (g)', { min: 0.01, max: 10000 });
      const out = { metal, teor: t, percentual: r2(t / 10), massa_metal: r3((m * t) / 1000), massa_liga: r3(m - (m * t) / 1000) };
      if (metal === 'ouro') out.quilates = r2((t / 1000) * 24);
      out.aviso = 'Valor nominal para estudo. Não é avaliação nem cotação da peça.';
      return out;
    },
  },
  // ---------- 2.2 — Ferramentas demonstrativas (portão especialista) ----------
  distancia_vergencia: {
    titulo: 'Distância e vergência (fundamento de lentes de perto e ocupacionais)', tipo: 'demonstrativo', portao: 'especialista',
    campos: [N('distancia_cm', 'Distância de trabalho (cm)')],
    rotulos: { distancia_cm: 'Distância (cm)', vergencia: 'Vergência da luz que chega do objeto (D)', aviso: 'Atenção' },
    hipoteses: ['Vergência (D) = 1 ÷ distância em metros (ex.: 40 cm → 2,50 D).', 'Mostra por que tarefas mais próximas exigem mais esforço de focalização. Não calcula adição: a adição é prescrita pelo profissional habilitado.'],
    calcular({ distancia_cm }) {
      const d = num(distancia_cm, 'Distância (cm)', { min: 10, max: 600 });
      return { distancia_cm: d, vergencia: r2(100 / d), aviso: 'Ferramenta demonstrativa: não indica lente nem adição.' };
    },
  },
  ponto_remoto: {
    titulo: 'Ametropias: ponto remoto (demonstração)', tipo: 'demonstrativo', portao: 'especialista',
    campos: [N('esferico', 'Valor esférico (D), em passos de 0,25')],
    rotulos: { esferico: 'Esférico (D)', tipo_lente: 'Tipo de lente', interpretacao: 'Interpretação didática', ponto_remoto_cm: 'Ponto remoto sem correção (cm, modelo simplificado)', aviso: 'Atenção' },
    hipoteses: ['Modelo didático simplificado: olho sem acomodação, sem considerar a distância ao vértice nem o cilindro.', 'Na miopia, o ponto remoto fica a 1 ÷ |esférico| metro; na hipermetropia não há ponto remoto real à frente do olho.', 'Não diagnostica nem interpreta receita de cliente.'],
    calcular({ esferico }) {
      const e = num(esferico, 'Esférico', { min: -20, max: 20 });
      if (quarto(e) !== e) throw erro(422, 'Use passos de 0,25 dioptria.');
      const aviso = 'Ferramenta demonstrativa. Não diagnostica: dúvidas sobre visão são levadas ao profissional habilitado.';
      if (e === 0) return { esferico: e, tipo_lente: 'sem poder esférico', interpretacao: 'Valor zero: no modelo, a luz de longe já focaliza na retina.', ponto_remoto_cm: null, aviso };
      if (e < 0) return { esferico: e, tipo_lente: 'divergente (negativa)', interpretacao: 'Valor negativo é usado para miopia: sem correção, objetos distantes ficam desfocados.', ponto_remoto_cm: r2(100 / Math.abs(e)), aviso };
      return { esferico: e, tipo_lente: 'convergente (positiva)', interpretacao: 'Valor positivo é usado para hipermetropia: no modelo sem acomodação, não há ponto nítido à frente do olho.', ponto_remoto_cm: null, aviso };
    },
  },
  espessura_lente: {
    titulo: 'Espessura de lente: efeito do índice e do diâmetro (demonstração)', tipo: 'demonstrativo', portao: 'especialista',
    campos: [N('poder', 'Poder esférico (D)'), N('indice', 'Índice de refração (ex.: 1,50; 1,60; 1,67; 1,74)'), N('diametro', 'Diâmetro da lente (mm)'), N('espessura_minima', 'Espessura mínima no centro ou na borda (mm)')],
    rotulos: { raio_mm: 'Raio da superfície curva (mm)', sagita_mm: 'Sagita (mm)', espessura_centro_mm: 'Espessura no centro (mm, estimativa)', espessura_borda_mm: 'Espessura na borda (mm, estimativa)', aviso: 'Atenção' },
    hipoteses: ['Lente esférica plano-côncava (negativa) ou plano-convexa (positiva), com toda a curvatura em uma superfície; sem cilindro, prisma, descentração ou curva-base real.',
      'Raio r = (n − 1) ÷ |poder| (em metros); sagita s = r − √(r² − y²), com y = metade do diâmetro.', 'Negativa: borda = mínima + s. Positiva: centro = mínima + s.',
      'Serve só para comparar o efeito do índice e do diâmetro. Espessura real depende do desenho, da armação e da montagem: confirme com o laboratório.'],
    calcular({ poder, indice, diametro, espessura_minima }) {
      const P = num(poder, 'Poder (D)', { min: -20, max: 12 }), n = num(indice, 'Índice de refração', { min: 1.45, max: 1.95 }), D = num(diametro, 'Diâmetro (mm)', { min: 20, max: 85 }), t = num(espessura_minima, 'Espessura mínima (mm)', { min: 0.5, max: 6 });
      if (P === 0) return { raio_mm: null, sagita_mm: 0, espessura_centro_mm: r2(t), espessura_borda_mm: r2(t), aviso: 'Sem poder: no modelo, a espessura é uniforme.' };
      const r = ((n - 1) / Math.abs(P)) * 1000, y = D / 2;
      if (y >= r) throw erro(422, 'Com esses valores a superfície não cobre o diâmetro informado (modelo inválido): reduza o diâmetro ou o poder.');
      const s = r - Math.sqrt(r * r - y * y);
      return { raio_mm: r2(r), sagita_mm: r2(s), espessura_centro_mm: r2(P > 0 ? t + s : t), espessura_borda_mm: r2(P > 0 ? t : t + s),
        aviso: 'Estimativa demonstrativa. Não prometa espessura ao cliente sem a confirmação do laboratório.' };
    },
  },
  resistencia_agua: {
    titulo: 'Resistência à água: leitura da marcação (demonstração)', tipo: 'demonstrativo', portao: 'especialista',
    campos: [N('valor', 'Valor gravado no relógio'), { k: 'unidade', rotulo: 'Unidade gravada', tipo: 'opcao', opcoes: [['bar', 'bar'], ['atm', 'ATM'], ['m', 'metros (m)']] }],
    rotulos: { bar: 'Pressão de ensaio (bar)', atm: 'Pressão de ensaio (atm)', metros_coluna: 'Coluna de água equivalente (m, estática)', leitura: 'Como ler', aviso: 'Atenção' },
    hipoteses: ['Conversões físicas aproximadas: 1 atm = 1,01325 bar; 1 bar ≈ 10 m de coluna de água em repouso.', 'A marcação indica a pressão de um ensaio em condições controladas, não a profundidade de uso. Movimento, temperatura, impactos e o estado das vedações mudam a situação real.',
      'O uso permitido (chuva, natação, mergulho) é o que diz o manual do fabricante do modelo. Referência de contexto: ISO 22810 (relógios resistentes à água) e ISO 6425 (relógios de mergulho).'],
    calcular({ valor, unidade }) {
      const v = num(valor, 'Valor gravado', { min: 1, max: 2000 });
      const bar = unidade === 'bar' ? v : unidade === 'atm' ? v * 1.01325 : unidade === 'm' ? v / 10 : null;
      if (bar === null) throw erro(422, 'Unidade: bar, ATM ou metros.');
      return { bar: r2(bar), atm: r2(bar / 1.01325), metros_coluna: Math.round(bar * 10),
        leitura: 'O número gravado é uma pressão de ensaio. Ele não autoriza, sozinho, nadar ou mergulhar até essa profundidade.',
        aviso: 'Consulte o manual do fabricante do modelo antes de orientar o cliente sobre o uso na água.' };
    },
  },
};
function calcular(simulador, dados) {
  const s = SIMULADORES[simulador];
  if (!s) throw erro(404, 'Simulador desconhecido.');
  return { simulador, titulo: s.titulo, tipo: s.tipo, portao: s.portao, resultado: s.calcular(dados || {}) };
}
const catalogo = () => Object.entries(SIMULADORES).map(([id, s]) => ({ id, titulo: s.titulo, tipo: s.tipo, portao: s.portao, campos: s.campos, rotulos: s.rotulos, hipoteses: s.hipoteses }));

module.exports = { SIMULADORES, calcular, catalogo };
