'use strict';
// Mundial Lab — simuladores de cálculo (regras puras, sem banco). Resultados educativos: não substituem a política comercial da loja,
// a tabela de preços vigente nem a conduta de profissional habilitado.
// Fórmulas usadas (de conhecimento geral, sem valores comerciais da empresa):
// • margem e markup: markup = preço ÷ custo; margem bruta = (preço − custo) ÷ preço; preço para margem m = custo ÷ (1 − m);
// • parcelamento com juros (sistema Price): parcela = V·i ÷ (1 − (1 + i)^−n); sem juros, parcela = V ÷ n;
// • transposição de receita (óptica): esf' = esf + cil; cil' = −cil; eixo' = eixo ± 90 (no intervalo 1–180); equivalente esférico = esf + cil ÷ 2
//   — conteúdo técnico: portão ESPECIALISTA (validação por profissional habilitado antes de aprovar a aula);
// • teor do ouro: milésimos = quilates ÷ 24 × 1000 (ex.: 18 k = 750 milésimos).
const { erro } = require('../http');

const num = (v, nome, { min = -Infinity, max = Infinity } = {}) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw erro(422, `Valor inválido: ${nome}.`);
  return n;
};
const r2 = x => Math.round(x * 100) / 100;
const quarto = x => Math.round(x * 4) / 4; // dioptrias em passos de 0,25

const SIMULADORES = {
  margem: {
    titulo: 'Margem e markup',
    portao: 'editorial',
    calcular({ custo, preco, margem_desejada }) {
      const c = num(custo, 'custo', { min: 0.01, max: 1e7 });
      const out = { custo: r2(c) };
      if (preco !== undefined && preco !== '' && preco !== null) {
        const p = num(preco, 'preço', { min: 0.01, max: 1e8 });
        out.preco = r2(p); out.markup = Math.round((p / c) * 1000) / 1000; out.margem_percentual = r2(((p - c) / p) * 100); out.lucro_bruto = r2(p - c);
      }
      if (margem_desejada !== undefined && margem_desejada !== '' && margem_desejada !== null) {
        const m = num(margem_desejada, 'margem desejada (%)', { min: 0, max: 95 }) / 100;
        out.preco_para_margem = r2(c / (1 - m));
      }
      if (!('preco' in out) && !('preco_para_margem' in out)) throw erro(422, 'Informe o preço ou a margem desejada.');
      return out;
    },
  },
  parcelamento: {
    titulo: 'Parcelamento',
    portao: 'editorial',
    calcular({ valor, parcelas, juros_mensal }) {
      const v = num(valor, 'valor', { min: 0.01, max: 1e7 }), n = num(parcelas, 'parcelas', { min: 1, max: 48 });
      if (!Number.isInteger(n)) throw erro(422, 'Parcelas: número inteiro.');
      const i = num(juros_mensal ?? 0, 'juros ao mês (%)', { min: 0, max: 20 }) / 100;
      const parcela = i === 0 ? v / n : (v * i) / (1 - Math.pow(1 + i, -n));
      return { valor: r2(v), parcelas: n, juros_mensal_percentual: r2(i * 100), parcela: r2(parcela), total: r2(parcela * n), juros_total: r2(parcela * n - v) };
    },
  },
  transposicao: {
    titulo: 'Transposição de receita (cilindro)',
    portao: 'especialista',
    calcular({ esferico, cilindrico, eixo }) {
      const e = num(esferico, 'esférico', { min: -30, max: 30 }), c = num(cilindrico, 'cilíndrico', { min: -10, max: 10 }), x = num(eixo, 'eixo', { min: 1, max: 180 });
      if (!Number.isInteger(x)) throw erro(422, 'Eixo: número inteiro de 1 a 180.');
      if (quarto(e) !== e || quarto(c) !== c) throw erro(422, 'Use passos de 0,25 dioptria.');
      let novoEixo = x + 90 > 180 ? x - 90 : x + 90;
      if (novoEixo === 0) novoEixo = 180;
      return { original: { esferico: e, cilindrico: c, eixo: x }, transposta: { esferico: r2(e + c), cilindrico: r2(-c), eixo: novoEixo }, equivalente_esferico: r2(e + c / 2),
        aviso: 'Exercício de cálculo. A receita é do profissional que a prescreveu; qualquer dúvida sobre a receita é levada a ele.' };
    },
  },
  teor_ouro: {
    titulo: 'Teor do ouro (quilates e milésimos)',
    portao: 'editorial',
    calcular({ quilates, milesimos }) {
      if (quilates !== undefined && quilates !== '' && quilates !== null) { const k = num(quilates, 'quilates', { min: 1, max: 24 }); return { quilates: k, milesimos: Math.round((k / 24) * 1000), percentual: r2((k / 24) * 100) }; }
      const m = num(milesimos, 'milésimos', { min: 1, max: 1000 });
      return { milesimos: m, quilates: r2((m / 1000) * 24), percentual: r2(m / 10) };
    },
  },
};
function calcular(simulador, dados) {
  const s = SIMULADORES[simulador];
  if (!s) throw erro(404, 'Simulador desconhecido.');
  return { simulador, titulo: s.titulo, portao: s.portao, resultado: s.calcular(dados || {}) };
}
const catalogo = () => Object.entries(SIMULADORES).map(([id, s]) => ({ id, titulo: s.titulo, portao: s.portao }));

module.exports = { SIMULADORES, calcular, catalogo };
