'use strict';
// Carreira Júnior/Pleno/Sênior: SUGESTÃO fundamentada em evidências; nunca promoção automática.
// Autoavaliação e preferências de trabalho NÃO entram no cálculo (não são aceitas como dimensão).
const PESOS_PADRAO = { conhecimento: 0.30, pratica: 0.30, situacional: 0.20, processos: 0.10, autonomia: 0.10 };
const REQUISITOS_PADRAO = {
  pleno: { pontuacaoMinima: 70, nivelMinimoEssenciais: 3 },
  senior: { pontuacaoMinima: 85, nivelMinimoEssenciais: 4 },
};
const PROIBIDAS = ['autoavaliacao', 'estilos', 'preferencias'];

function sugerirNivel({ dimensoes, essenciais = [], pesos = PESOS_PADRAO, requisitos = REQUISITOS_PADRAO }) {
  for (const k of Object.keys(dimensoes)) if (PROIBIDAS.includes(k)) throw new Error(`A dimensão "${k}" não pode compor a classificação de carreira.`);
  const faltando = Object.keys(pesos).filter(k => dimensoes[k] == null);
  if (faltando.length) return { nivel: null, situacao: 'dados_insuficientes', faltando, justificativa: `Faltam evidências: ${faltando.join(', ')}. Nenhuma sugestão é feita sem todas as dimensões.` };
  const soma = Object.values(pesos).reduce((a, b) => a + b, 0);
  const pontuacao = Math.round(10 * Object.entries(pesos).reduce((a, [k, w]) => a + w * dimensoes[k], 0) / soma) / 10;
  const menorEssencial = essenciais.length ? Math.min(...essenciais.map(e => e.nivel ?? 0)) : null;
  const motivos = [];
  const atende = r => {
    const okP = pontuacao >= r.pontuacaoMinima, okE = menorEssencial == null || menorEssencial >= r.nivelMinimoEssenciais;
    return { ok: okP && okE, okP, okE };
  };
  let nivel = 'junior';
  const s = atende(requisitos.senior), p = atende(requisitos.pleno);
  if (s.ok) nivel = 'senior';
  else if (p.ok) { nivel = 'pleno'; if (!s.okE) motivos.push(`Para sênior, todas as competências essenciais precisam estar no nível ${requisitos.senior.nivelMinimoEssenciais} ou acima.`); else if (!s.okP) motivos.push(`Para sênior, a pontuação mínima é ${requisitos.senior.pontuacaoMinima}.`); }
  else { if (!p.okE) motivos.push(`Competência essencial abaixo do nível ${requisitos.pleno.nivelMinimoEssenciais}: a pontuação não compensa essa deficiência.`); if (!p.okP) motivos.push(`Pontuação ${pontuacao} abaixo do mínimo de ${requisitos.pleno.pontuacaoMinima} para pleno.`); }
  return { nivel, pontuacao, situacao: 'sugestao_pendente_de_aprovacao', motivos,
    justificativa: `Pontuação ponderada ${pontuacao} (conhecimento ${dimensoes.conhecimento}, prática ${dimensoes.pratica}, situacional ${dimensoes.situacional}, processos ${dimensoes.processos}, autonomia ${dimensoes.autonomia}). Sugestão sujeita à aprovação administrativa.` };
}

module.exports = { PESOS_PADRAO, REQUISITOS_PADRAO, sugerirNivel };
