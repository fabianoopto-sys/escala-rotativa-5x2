'use strict';
// Metodologia Mundial de Autoconhecimento — regras puras (sem banco). Metodologia em docs/METODOLOGIA_AUTOCONHECIMENTO.md.
// ICP = competência demonstrada (0–100). IAP = alinhamento entre autopercepção e competência demonstrada (0–100).
// Princípios: dado ausente nunca vira zero; a autoavaliação nunca altera o ICP; diferenças são agregadas em valor absoluto;
// IAP é pedagógico (não usar para remuneração, promoção, desligamento, disciplina ou ranking); nada é diagnóstico psicológico.
const C = require('../../conteudo/autoconhecimento');

const COMPONENTES = { teorico: 'Conhecimento teórico', pratica: 'Aplicação prática', situacional: 'Julgamento situacional', lideranca: 'Observação da liderança' };
const PARAMETROS_PADRAO = {
  versao: 1, provisorio: true,
  pesos: { teorico: 30, pratica: 35, situacional: 20, lideranca: 15 },
  pesosPorFuncao: {}, pesosPorCompetencia: {},          // { id: { teorico, pratica, situacional, lideranca } } — peso 0 = modalidade não aplicável
  // Metodologia específica (preliminar) para competências de conhecimento factual, sem observação prática aplicável.
  pesosPorCodigo: { CU01: { teorico: 70, situacional: 30, pratica: 0, lideranca: 0 }, CU02: { teorico: 70, situacional: 30, pratica: 0, lideranca: 0 } },
  obrigatorios: ['teorico', 'pratica'],                 // sem elas o ICP é "parcial"
  coberturaMinima: 50,                                  // % do peso aplicável com evidência; abaixo disso, "inconclusivo"
  limites: { proximo: 10, prioridade: 20 },             // |d| ≤ 10 próxima; 10 < |d| < 20 reflexão; ≥ 20 prioridade
  limitesPorCompetencia: {},
  minimoComparaveis: 3,                                 // IAP individual conclusivo só com ≥ 3 competências comparáveis
  minimoGrupo: 5,                                       // agregados coletivos só com ≥ 5 pessoas (privacidade)
  prazoAcompanhamentoDias: 30,
  medalha: { reflexoes: 2, ganhoMinimo: 5, manutencao: 75 },
  modelos: {},                                          // textos de feedback editáveis (sobrepõem C.MODELOS_FEEDBACK)
};
const r1 = v => Math.round(v * 10) / 10;
const media = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;

function mesclar(p) {
  const P = { ...PARAMETROS_PADRAO, ...(p || {}) };
  P.pesos = { ...PARAMETROS_PADRAO.pesos, ...(p?.pesos || {}) };
  P.limites = { ...PARAMETROS_PADRAO.limites, ...(p?.limites || {}) };
  P.medalha = { ...PARAMETROS_PADRAO.medalha, ...(p?.medalha || {}) };
  P.modelos = { ...(p?.modelos || {}) };
  return P;
}
function validarPesos(pesos, rotulo) {
  const e = [];
  for (const k of Object.keys(COMPONENTES)) { const v = Number(pesos?.[k] ?? 0); if (!(v >= 0 && v <= 100)) e.push(`${rotulo}: peso de ${COMPONENTES[k]} deve ficar entre 0 e 100.`); }
  const soma = Object.keys(COMPONENTES).reduce((s, k) => s + Number(pesos?.[k] ?? 0), 0);
  if (Math.abs(soma - 100) > 0.01) e.push(`${rotulo}: os pesos devem somar 100 (somam ${r1(soma)}).`);
  return e;
}
function validarParametros(p) {
  const P = mesclar(p), e = validarPesos(P.pesos, 'Padrão');
  for (const [id, w] of Object.entries(P.pesosPorFuncao || {})) e.push(...validarPesos(w, `Função ${id}`));
  for (const [id, w] of Object.entries(P.pesosPorCompetencia || {})) e.push(...validarPesos(w, `Competência ${id}`));
  for (const [id, w] of Object.entries(P.pesosPorCodigo || {})) e.push(...validarPesos(w, `Competência ${id}`));
  if (!(P.limites.proximo > 0 && P.limites.prioridade > P.limites.proximo && P.limites.prioridade <= 100)) e.push('Limites: "próxima" deve ser menor que "prioridade".');
  if (!(Number.isInteger(P.minimoComparaveis) && P.minimoComparaveis >= 1)) e.push('Mínimo de competências comparáveis inválido.');
  if (!(Number.isInteger(P.minimoGrupo) && P.minimoGrupo >= 3)) e.push('Grupo mínimo para agregados deve ser ≥ 3.');
  if (!(P.coberturaMinima >= 0 && P.coberturaMinima <= 100)) e.push('Cobertura mínima inválida.');
  if (!(P.obrigatorios || []).every(k => COMPONENTES[k])) e.push('Modalidade obrigatória inválida.');
  return e;
}

// Escala de 5 pontos → 0–100, linear (1 → 0; 5 → 100). Mesma conversão para autoavaliação e para níveis observados.
const normalizar = v => (Number.isInteger(v) && v >= 1 && v <= 5) ? (v - 1) * 25 : null;

// Autopercepção de uma competência: só itens COMPARÁVEIS entram no valor; confiança é exibida à parte; "sem oportunidade" é excluído.
function autopercepcao(itens, respostas, codigo) {
  const doComp = itens.filter(i => i.competencia === codigo);
  const porDim = {}, comparaveis = [];
  let semOportunidade = 0, respondidos = 0;
  for (const it of doComp) {
    const v = respostas?.[it.id];
    if (v == null) continue;
    respondidos++;
    if (v === 'sem_oportunidade') { semOportunidade++; continue; }
    const n = normalizar(Number(v)); if (n == null) continue;
    (porDim[it.dimensao] ||= []).push(n);
    if (it.comparavel) comparaveis.push(n);
  }
  const dims = Object.fromEntries(Object.entries(porDim).map(([k, a]) => [k, r1(media(a))]));
  return { valor: comparaveis.length ? r1(media(comparaveis)) : null, porDimensao: dims, respondidos, semOportunidade, itens: doComp.length, comparaveis: comparaveis.length };
}

function pesosPara(P, { competenciaId, funcaoId, codigo } = {}) {
  if (competenciaId && P.pesosPorCompetencia?.[competenciaId]) return { pesos: P.pesosPorCompetencia[competenciaId], origem: 'competencia' };
  if (codigo && P.pesosPorCodigo?.[codigo]) return { pesos: P.pesosPorCodigo[codigo], origem: 'metodologia_especifica' };
  if (funcaoId && P.pesosPorFuncao?.[funcaoId]) return { pesos: P.pesosPorFuncao[funcaoId], origem: 'funcao' };
  return { pesos: P.pesos, origem: 'padrao' };
}

// ICP de uma competência. componentes: { teorico: { valor, n, data } | null, ... }.
function icp(componentes, pesos, P) {
  const aplicaveis = Object.keys(COMPONENTES).filter(k => Number(pesos[k]) > 0);
  const disp = aplicaveis.filter(k => componentes?.[k]?.valor != null);
  const faltando = aplicaveis.filter(k => !disp.includes(k));
  if (!disp.length) return { valor: null, estado: 'nao_avaliado', cobertura: 0, faltando, evidencias: 0 };
  const somaAplic = aplicaveis.reduce((s, k) => s + Number(pesos[k]), 0);
  const somaDisp = disp.reduce((s, k) => s + Number(pesos[k]), 0);
  const valor = disp.reduce((s, k) => s + Number(pesos[k]) * componentes[k].valor, 0) / somaDisp;
  const cobertura = r1(100 * somaDisp / somaAplic);
  const faltaObrig = (P.obrigatorios || []).filter(k => aplicaveis.includes(k) && !disp.includes(k));
  const estado = cobertura < P.coberturaMinima ? 'inconclusivo' : (faltaObrig.length || faltando.length) ? 'parcial' : 'completo';
  return { valor: r1(valor), estado, cobertura, faltando, faltaObrigatoria: faltaObrig, evidencias: disp.reduce((s, k) => s + (componentes[k].n || 1), 0) };
}
const comparavel = (auto, ic) => auto?.valor != null && ic?.valor != null && (ic.estado === 'completo' || ic.estado === 'parcial');

function classificar(diferenca, limites) {
  const a = Math.abs(diferenca);
  const faixa = a <= limites.proximo ? 'proxima' : a < limites.prioridade ? 'reflexao' : 'prioridade';
  const tipo = faixa === 'proxima' ? 'alinhada' : diferenca > 0 ? 'acima' : 'abaixo';
  return { faixa, tipo };
}
const FAIXAS = { proxima: 'Percepção próxima do desempenho demonstrado', reflexao: 'Oportunidade de reflexão', prioridade: 'Prioridade de investigação e desenvolvimento' };
const TIPOS = { alinhada: 'Percepção alinhada', acima: 'Oportunidade de aproximar confiança e competência', abaixo: 'Potencial ainda pouco reconhecido', insuficiente: 'Evidências insuficientes' };

// Linha de uma competência no Espelho.
function linha({ competencia, auto, icp: ic, metaNivel, P, competenciaId }) {
  const limites = { ...P.limites, ...(P.limitesPorCompetencia?.[competenciaId] || {}) };
  const metaPct = normalizar(metaNivel);
  const base = { competencia, competencia_id: competenciaId, auto, icp: ic, meta: metaPct };
  if (!comparavel(auto, ic)) return { ...base, diferenca: null, iap: null, faixa: null, tipo: 'insuficiente', destaque: 'insuficiente' };
  const diferenca = r1(auto.valor - ic.valor), c = classificar(diferenca, limites);
  const destaque = c.tipo === 'abaixo' ? 'potencial' : (c.tipo === 'alinhada' && metaPct != null && ic.valor >= metaPct) || (c.tipo === 'alinhada' && metaPct == null && ic.valor >= 75) ? 'ponto_forte' : 'oportunidade';
  return { ...base, diferenca, iap: r1(100 - Math.abs(diferenca)), faixa: c.faixa, tipo: c.tipo, destaque, indicativo: ic.estado === 'parcial' || (ic.evidencias || 0) < 2 };
}

// IAP individual: média das diferenças ABSOLUTAS (positivas e negativas não se anulam).
function iapIndividual(linhas, P) {
  const comp = linhas.filter(l => l.diferenca != null);
  const limitacoes = [];
  if (!comp.length) return { valor: null, comparaveis: 0, aplicaveis: linhas.length, cobertura: 0, conclusivo: false, limitacoes: ['Ainda não há competências comparáveis (autoavaliação e evidências equivalentes).'] };
  const valor = r1(100 - media(comp.map(l => Math.abs(l.diferenca))));
  const conclusivo = comp.length >= P.minimoComparaveis;
  if (!conclusivo) limitacoes.push(`Apenas ${comp.length} competência(s) comparável(is); são necessárias ${P.minimoComparaveis} para um resultado conclusivo.`);
  if (comp.some(l => l.indicativo)) limitacoes.push('Algumas competências têm evidências parciais (resultado indicativo).');
  limitacoes.push('Medida descritiva preliminar de alinhamento; não é escala psicológica validada.');
  return { valor, comparaveis: comp.length, aplicaveis: linhas.length, cobertura: r1(100 * comp.length / (linhas.length || 1)), conclusivo, limitacoes };
}

// Agregado coletivo: diferenças absolutas por pessoa e competência ANTES de agregar; grupos pequenos são protegidos.
function agregarGrupo(pessoas, P) {
  const porComp = new Map();
  for (const p of pessoas) for (const l of p.linhas || []) {
    if (l.diferenca == null) continue;
    const c = porComp.get(l.competencia_id) || { competencia_id: l.competencia_id, competencia: l.competencia, abs: [], acima: 0, abaixo: 0, alinhada: 0 };
    c.abs.push(Math.abs(l.diferenca)); c[l.tipo]++; porComp.set(l.competencia_id, c);
  }
  const competencias = [...porComp.values()].map(c => c.abs.length < P.minimoGrupo
    ? { competencia_id: c.competencia_id, competencia: c.competencia, pessoas: c.abs.length, protegido: true }
    : { competencia_id: c.competencia_id, competencia: c.competencia, pessoas: c.abs.length, protegido: false, diferencaMediaAbs: r1(media(c.abs)), acima: c.acima, abaixo: c.abaixo, alinhada: c.alinhada })
    .sort((a, b) => (a.protegido - b.protegido) || ((b.diferencaMediaAbs ?? 0) - (a.diferencaMediaAbs ?? 0)));
  const todas = pessoas.flatMap(p => (p.linhas || []).filter(l => l.diferenca != null).map(l => Math.abs(l.diferenca)));
  const nPessoas = pessoas.filter(p => (p.linhas || []).some(l => l.diferenca != null)).length;
  return { competencias, pessoas: nPessoas, protegido: nPessoas < P.minimoGrupo, iapGrupo: nPessoas >= P.minimoGrupo ? r1(100 - media(todas)) : null };
}

// Feedback determinístico em 8 partes (editável pela liderança antes de registrar).
function rotuloAuto(auto) {
  if (!auto || auto.valor == null) return auto?.semOportunidade ? 'Indicou que ainda não teve oportunidade de realizar as atividades desta competência.' : 'Não há autoavaliação comparável registrada.';
  const d = auto.porDimensao || {}, partes = [];
  if (d.frequencia != null) partes.push(`frequência declarada ${d.frequencia}/100`);
  if (d.dominio != null) partes.push(`domínio percebido ${d.dominio}/100`);
  if (d.confianca != null) partes.push(`segurança declarada ${d.confianca}/100 (não comparável)`);
  return `Autopercepção ${auto.valor}/100 (${partes.join('; ')}).`;
}
function feedback(l, { P, prazo, proximaAvaliacao, evidencias = [] }) {
  const tipo = l.tipo, modelos = { ...C.MODELOS_FEEDBACK, ...(P.modelos || {}) };
  const estadoIcp = { completo: 'completo', parcial: 'parcial (falta evidência obrigatória)', inconclusivo: 'inconclusivo', nao_avaliado: 'não avaliado' }[l.icp?.estado] || 'não avaliado';
  const dif = l.diferenca == null ? 'Não é possível calcular a diferença com segurança.'
    : `${l.diferenca > 0 ? '+' : ''}${l.diferenca} pontos (${FAIXAS[l.faixa]}${l.indicativo ? '; resultado indicativo' : ''}).`;
  const meta = l.meta != null && l.icp?.valor != null ? (l.icp.valor >= l.meta ? ` A meta (${l.meta}) foi atingida.` : ` A meta é ${l.meta}: ainda faltam ${r1(l.meta - l.icp.valor)} pontos.`) : '';
  return {
    tipo, competencia: l.competencia,
    partes: {
      declarou: rotuloAuto(l.auto),
      demonstrado: l.icp?.valor != null ? `Competência demonstrada ${l.icp.valor}/100 — ${estadoIcp}.${meta}` : 'Ainda não há competência demonstrada suficiente.',
      evidencias: evidencias.length ? evidencias.join(' • ') : 'Sem evidências registradas.',
      diferenca: dif,
      significado: modelos[tipo] || modelos.insuficiente,
      acoes: (C.ACOES[tipo] || C.ACOES.insuficiente).join('; ') + '.',
      prazo: prazo ? `Acompanhamento até ${prazo.split('-').reverse().join('/')}.` : 'Prazo a combinar com a liderança.',
      proxima: proximaAvaliacao ? `Próxima oportunidade de avaliação: ${proximaAvaliacao.split('-').reverse().join('/')}.` : 'Próxima oportunidade de avaliação: a definir com a liderança.',
    },
  };
}
const PARTES = { declarou: 'O que você declarou', demonstrado: 'Resultado demonstrado', evidencias: 'Evidências disponíveis', diferenca: 'Diferença observada', significado: 'Significado pedagógico', acoes: 'Ações recomendadas', prazo: 'Prazo de acompanhamento', proxima: 'Próxima oportunidade de avaliação' };

// Plano adaptativo: sugestões conforme a direção da diferença. Mentoria nunca é concluída só pela nota.
function recomendacoes(linhas) {
  return linhas.filter(l => l.tipo !== 'alinhada' || l.destaque !== 'ponto_forte').map(l => ({
    competencia_id: l.competencia_id, competencia: l.competencia, tipo: l.tipo, rotulo: TIPOS[l.tipo],
    acoes: C.ACOES[l.tipo] || C.ACOES.insuficiente,
    observacao: l.tipo === 'abaixo' ? 'Atuar como mentor exige validação de autonomia e aprovação gerencial.' : null,
  }));
}

// Evolução da diferença entre dois momentos comparáveis (|d| inicial × |d| atual). Tolerância de 3 pontos.
function evolucaoAlinhamento(inicial, atual) {
  if (inicial?.diferenca == null || atual?.diferenca == null) return { situacao: 'sem_comparacao' };
  const a = Math.abs(inicial.diferenca), b = Math.abs(atual.diferenca);
  const situacao = b < a - 3 ? 'reduziu' : b > a + 3 ? 'aumentou' : 'manteve';
  const nota = atual.auto?.valor != null && inicial.auto?.valor != null && atual.auto.valor < inicial.auto.valor && (atual.icp?.valor ?? 0) >= (inicial.icp?.valor ?? 0)
    ? 'A autopercepção diminuiu enquanto a competência demonstrada se manteve ou cresceu: pode indicar reconhecimento de novas limitações após o aprendizado — não é regressão profissional.' : null;
  return { situacao, antes: r1(a), depois: r1(b), nota };
}

// Medalha AUTOCONHECIMENTO — CONHECER-SE PARA EVOLUIR. Nunca depende de a diferença ser pequena; fora do IEM.
const MEDALHA = { codigo: 'autoconhecimento', nome: 'AUTOCONHECIMENTO — CONHECER-SE PARA EVOLUIR' };
function medalha(d, P) {
  const M = P.medalha;
  const evol = d.icpInicial != null && d.icpAtual != null && (d.icpAtual - d.icpInicial >= M.ganhoMinimo || (d.icpInicial >= M.manutencao && d.icpAtual >= M.manutencao));
  const criterios = [
    { rotulo: 'Participação na jornada reflexiva (autoavaliação inicial)', ok: !!d.inicial },
    { rotulo: `Reflexões registradas (${Math.min(d.reflexoes || 0, M.reflexoes)} de ${M.reflexoes})`, ok: (d.reflexoes || 0) >= M.reflexoes },
    { rotulo: 'Feedback recebido e com ciência registrada', ok: !!d.feedbackCiente },
    { rotulo: 'Cumprimento do plano individual (acompanhamento realizado)', ok: !!d.planoCumprido },
    { rotulo: 'Aplicação prática registrada após o feedback', ok: !!d.praticaAposFeedback },
    { rotulo: `Evolução comprovada (+${M.ganhoMinimo}) ou manutenção da excelência (≥ ${M.manutencao})`, ok: !!evol },
  ];
  const ok = criterios.filter(c => c.ok).length;
  return { ...MEDALHA, conquistada: ok === criterios.length, progresso: Math.round(100 * ok / criterios.length), criterios, foraDoIem: true };
}

module.exports = { COMPONENTES, PARAMETROS_PADRAO, FAIXAS, TIPOS, PARTES, MEDALHA, mesclar, validarParametros, normalizar, autopercepcao, pesosPara, icp, comparavel,
  classificar, linha, iapIndividual, agregarGrupo, feedback, recomendacoes, evolucaoAlinhamento, medalha, media, r1 };
