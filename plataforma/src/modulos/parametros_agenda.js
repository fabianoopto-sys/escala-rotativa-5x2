'use strict';
// BETA 0.5 — Regras puras e PARÂMETROS PROVISÓRIOS (configuráveis em Configurações; valores reais dependem de validação administrativa):
// duração por formato, reavaliação adaptativa, cobertura/concentração de competências, treinamentos coletivos e lembretes.

const FORMATOS = {
  microtreinamento: { rotulo: 'Microtreinamento', min: 5, max: 15 },
  revisao: { rotulo: 'Revisão', min: 15, max: 30 },
  individual: { rotulo: 'Individual', min: 20, max: 45 },
  dupla: { rotulo: 'Em dupla', min: 30, max: 60 },
  coletivo: { rotulo: 'Coletivo', min: 30, max: 90 },
  especializacao: { rotulo: 'Especialização técnica', min: 60, max: 240 },
  formacao_externa: { rotulo: 'Formação externa', min: 15, max: null }, // duração configurável (sem teto sugerido)
};
const LIMITE_ABSOLUTO = { min: 5, max: 960 };
const DURACOES_PADRAO = Object.fromEntries(Object.entries(FORMATOS).map(([k, v]) => [k, { min: v.min, max: v.max }]));
// Prazos de reavaliação (dias) por gravidade da deficiência; "consolidado" = competência já na meta (manutenção).
const REAVALIACAO_PADRAO = { critica: 15, moderada: 30, pequena: 60, consolidado: 180, porCompetencia: {} };
// Cobertura: mínimo de autônomos por loja e por equipe de almoço (a outra equipe fica na loja durante o almoço).
const COBERTURA_PADRAO = {
  critica: { minLoja: 2, minPorEquipe: 1 },   // competência crítica: pode exigir mais de um autônomo
  essencial: { minLoja: 2, minPorEquipe: 0 },
  demais: { minLoja: 1, minPorEquipe: 0 },
  minimoAvaliadosPct: 50,                     // abaixo disso (com poucos autônomos) → dados insuficientes
  minimoPresentes: 2,                         // pessoas que precisam permanecer no atendimento durante uma atividade
  margemJornadaMin: 60,                       // sugestões evitam a primeira e a última hora da jornada (abertura e fechamento)
  porCompetencia: {},                         // { competencia_id: { minLoja, minPorEquipe } }
};
// Treinamento coletivo: proporção (não número absoluto igual para lojas de tamanhos diferentes) + mínimo de pessoas.
const COLETIVO_PADRAO = { minimoPessoas: 3, proporcaoMinimaPct: 30, proporcaoCriticaPct: 20 };
const LEMBRETES_PADRAO = {
  treinamento: { ativo: true, diasAntes: [1, 0] }, avaliacao: { ativo: true, diasAntes: [3, 0] }, reavaliacao: { ativo: true, diasAntes: [7, 1] },
  alteracao: { ativo: true }, cancelamento: { ativo: true }, plano: { ativo: true }, pendente: { ativo: true, diasAtraso: 1 }, certificacao: { ativo: true },
};
// Escala (BETA 0.6): validadeDias = prazo SEM CONFIRMAÇÃO da fonte (com a pasta de sincronização, cada verificação renova a confirmação);
// horizonteDias = quantos dias à frente a escala importada deve cobrir; intervaloMin = frequência de verificação da pasta.
const ESCALA_PADRAO = { validadeDias: 7, horizonteDias: 14, intervaloMin: 15 };

const com = (padrao, cfg) => ({ ...padrao, ...(cfg || {}) });
const arred5 = n => Math.max(5, Math.round(n / 5) * 5);

function faixa(formato, duracoes = DURACOES_PADRAO) {
  if (!FORMATOS[formato]) throw new Error('Formato inválido.');
  return { ...FORMATOS[formato], ...(duracoes[formato] || {}) };
}

// Sugestão de duração conforme formato, complexidade, prioridade e conteúdo vinculado (sempre dentro da faixa do formato).
function sugerirDuracao(formato, { complexidade = 'media', prioridade = 'moderada', minutosConteudo = null, pessoas = 1 } = {}, duracoes = DURACOES_PADRAO) {
  const f = faixa(formato, duracoes), max = f.max ?? Math.max(f.min, 120);
  let base = f.min + (max - f.min) * ({ baixa: 0.2, media: 0.5, alta: 0.9 }[complexidade] ?? 0.5);
  if (prioridade === 'critica') base *= 1.15; else if (prioridade === 'pequena') base *= 0.85;
  if (minutosConteudo) base = Math.max(base, Number(minutosConteudo) + (formato === 'microtreinamento' ? 0 : 10)); // estudo + prática/discussão
  if (pessoas > 4 && ['coletivo', 'especializacao'].includes(formato)) base += 10;
  const min = Math.min(Math.max(arred5(base), f.min), max);
  return { minutos: min, faixa: { min: f.min, max: f.max }, motivo: `${f.rotulo}: ${f.min}–${f.max ?? 'livre'} min; complexidade ${complexidade}${minutosConteudo ? `, conteúdo de ${minutosConteudo} min` : ''}.` };
}

// Fora da faixa só com justificativa (exceção registrada); nunca fora do limite absoluto.
function validarDuracao(formato, minutos, justificativa, duracoes = DURACOES_PADRAO) {
  const f = faixa(formato, duracoes), m = Number(minutos);
  if (!Number.isInteger(m) || m < LIMITE_ABSOLUTO.min || m > LIMITE_ABSOLUTO.max) return { ok: false, erro: `Duração entre ${LIMITE_ABSOLUTO.min} e ${LIMITE_ABSOLUTO.max} minutos.` };
  const fora = m < f.min || (f.max != null && m > f.max);
  if (fora && String(justificativa || '').trim().length < 10) return { ok: false, erro: `${f.rotulo}: ${f.min}–${f.max ?? 'livre'} min. Fora da faixa, justifique a exceção (ao menos 10 caracteres).` };
  return { ok: true, excecao: fora };
}

const formatoPadrao = modalidade => ({ individual: 'individual', dupla: 'dupla', coletivo: 'coletivo', entre_lojas: 'coletivo' })[modalidade] || 'individual';

// Prazo adaptativo de reavaliação: por competência (se configurado) > por gravidade; ajustes por oportunidade de prática.
function prazoReavaliacao({ prioridade = 'moderada', consolidado = false, competenciaId = null, precisaPratica = false, semConteudo = false }, cfg = REAVALIACAO_PADRAO) {
  const c = com(REAVALIACAO_PADRAO, cfg), chave = consolidado ? 'consolidado' : (['critica', 'moderada', 'pequena'].includes(prioridade) ? prioridade : 'moderada');
  const especifico = competenciaId && c.porCompetencia?.[competenciaId]?.[chave];
  let dias = Number(especifico || c[chave]);
  const motivos = [especifico ? 'prazo específico da competência' : `deficiência ${chave === 'consolidado' ? 'consolidada (manutenção)' : chave}`];
  if (!consolidado && precisaPratica) { dias += 7; motivos.push('+7 dias para prática supervisionada'); }
  if (!consolidado && semConteudo) { dias += 7; motivos.push('+7 dias: sem conteúdo aprovado para estudo'); }
  return { dias, motivo: motivos.join('; ') };
}

// Concentração/cobertura por competência numa loja. autonomos: [{ id, equipe }]; exigidaPor: pessoas que precisam da competência.
const ESTADOS_COBERTURA = { sem_autonomo: 'Sem profissional autônomo', dependencia_unica: 'Dependência de um único profissional', insuficiente: 'Cobertura insuficiente', adequada: 'Cobertura adequada', dados_insuficientes: 'Dados insuficientes' };
function classificarCobertura({ autonomos = [], exigidaPor = 0, avaliados = 0, critica = false, essencial = false, competenciaId = null }, cfg = COBERTURA_PADRAO) {
  const c = com(COBERTURA_PADRAO, cfg);
  const regra = { ...(critica ? c.critica : essencial ? c.essencial : c.demais), ...(competenciaId && c.porCompetencia?.[competenciaId] || {}) };
  const minLoja = Math.min(regra.minLoja, Math.max(1, exigidaPor)); // nunca exigir mais autônomos do que pessoas que precisam da competência
  const n = autonomos.length, pctAval = exigidaPor ? 100 * avaliados / exigidaPor : 0;
  const porEquipe = ['1', '2'].map(e => autonomos.filter(a => a.equipe === e).length);
  const semEquipe = autonomos.filter(a => !['1', '2'].includes(a.equipe)).length;
  const base = { minimo: minLoja, minPorEquipe: regra.minPorEquipe, autonomos: n, porEquipe, avaliadosPct: Math.round(pctAval) };
  if (!exigidaPor) return { ...base, estado: 'dados_insuficientes', motivo: 'Ninguém com a competência exigida no cadastro.' };
  if (n < minLoja && pctAval < c.minimoAvaliadosPct) return { ...base, estado: 'dados_insuficientes', motivo: `Só ${Math.round(pctAval)}% das pessoas avaliadas: não é possível concluir.` };
  if (n === 0) return { ...base, estado: 'sem_autonomo', motivo: 'Nenhuma pessoa autônoma registrada.' };
  if (n === 1 && minLoja >= 1 && exigidaPor > 1) return { ...base, estado: 'dependencia_unica', motivo: 'Apenas uma pessoa autônoma: férias, folga ou desligamento deixam a loja descoberta.' };
  if (n < minLoja) return { ...base, estado: 'insuficiente', motivo: `${n} autônomo(s); mínimo configurado: ${minLoja}.` };
  if (regra.minPorEquipe && exigidaPor >= 2 && semEquipe === 0 && porEquipe.some(x => x < regra.minPorEquipe)) return { ...base, estado: 'insuficiente', motivo: `Uma equipe de almoço fica sem autônomo (A: ${porEquipe[0]}, B: ${porEquipe[1]}).` };
  return { ...base, estado: 'adequada', motivo: `${n} autônomo(s) para ${exigidaPor} pessoa(s).` };
}

// Coletivo: considera quantidade E proporção dos afetados (lojas de tamanhos diferentes) e criticidade.
function avaliarColetivo({ afetados = 0, exigidaPor = 0, critica = false, lojas = 1 }, cfg = COLETIVO_PADRAO) {
  const c = com(COLETIVO_PADRAO, cfg), prop = exigidaPor ? Math.round(100 * afetados / exigidaPor) : 0;
  const limite = critica ? c.proporcaoCriticaPct : c.proporcaoMinimaPct;
  if (afetados >= c.minimoPessoas && prop >= limite) return { formato: 'coletivo', proporcao: prop, motivo: `${afetados} pessoas (${prop}% de quem precisa da competência${lojas > 1 ? ', em mais de uma loja' : ''}) com deficiência semelhante: um treinamento coletivo evita repetição.` };
  if (afetados >= c.minimoPessoas) return { formato: 'dupla', proporcao: prop, motivo: `${afetados} pessoas, mas só ${prop}% de quem precisa da competência (limite ${limite}%): turmas menores ou mentoria.` };
  if (afetados === 2) return { formato: 'dupla', proporcao: prop, motivo: 'Duas pessoas com a mesma necessidade: treinamento em dupla.' };
  return { formato: 'individual', proporcao: prop, motivo: 'Necessidade individual.' };
}

// Combinação de estados de disponibilidade (o pior prevalece).
const ESTADOS_DISP = { confirmada: 'Disponibilidade confirmada', prevista: 'Disponibilidade prevista', insuficiente: 'Informação insuficiente', conflito: 'Conflito identificado', revisao: 'Revisão administrativa necessária' };
const GRAVIDADE_DISP = { confirmada: 0, prevista: 1, insuficiente: 2, revisao: 3, conflito: 4 };
const piorEstado = estados => estados.reduce((a, b) => GRAVIDADE_DISP[b] > GRAVIDADE_DISP[a] ? b : a, 'confirmada');

module.exports = { FORMATOS, LIMITE_ABSOLUTO, DURACOES_PADRAO, REAVALIACAO_PADRAO, COBERTURA_PADRAO, COLETIVO_PADRAO, LEMBRETES_PADRAO, ESCALA_PADRAO,
  ESTADOS_COBERTURA, ESTADOS_DISP, GRAVIDADE_DISP, faixa, sugerirDuracao, validarDuracao, formatoPadrao, prazoReavaliacao, classificarCobertura, avaliarColetivo, piorEstado };
