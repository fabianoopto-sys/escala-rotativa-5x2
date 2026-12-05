'use strict';
// Aprendizagem adaptativa determinística: diagnóstico → plano → reavaliação → agendamento.
// Sem material aprovado, o plano NÃO inventa recomendação: emite alerta.
const D = require('../util/datas');

const PARAMETROS_PADRAO = {
  faixas: { critica: 50, moderada: 70, pequena: 85 },        // % na prova
  reavaliarDias: { critica: 21, moderada: 30, pequena: 60, consolidada: 180 },
  estilosDias: 365, praticaDias: 90, carreiraDias: 182,
  minimoColetivo: 3, duracaoEstudoMin: 30,
  questoesPorCompetencia: { critica: 6, moderada: 5, pequena: 4, consolidada: 2 },
};

function classificar(percentual, faixas = PARAMETROS_PADRAO.faixas) {
  if (percentual == null) return 'sem_dados';
  if (percentual < faixas.critica) return 'critica';
  if (percentual < faixas.moderada) return 'moderada';
  if (percentual < faixas.pequena) return 'pequena';
  return 'consolidada';
}
const ORDEM = { critica: 0, moderada: 1, pequena: 2, consolidada: 3, sem_dados: 4 };

/**
 * @param resultado      saída de provas_regras.corrigir
 * @param requisitos     requisitos efetivos do funcionário [{competencia_id, classificacao, meta}]
 * @param conteudos      biblioteca (apenas aprovados são usados)
 * @param competencias   [{id, nome}]
 */
function gerarPlano({ resultado, requisitos = [], conteudos = [], competencias = [], hoje = D.hoje(), parametros = PARAMETROS_PADRAO, mentores = [] }) {
  const p = { ...PARAMETROS_PADRAO, ...parametros };
  const nome = id => competencias.find(c => c.id === id)?.nome || id;
  const alertas = [];
  const itens = Object.entries(resultado.competencias || {}).map(([cid, r]) => {
    const req = requisitos.find(x => x.competencia_id === cid);
    const nivel = classificar(r.percentual, p.faixas);
    const materiais = conteudos.filter(c => c.status === 'aprovado' && c.competencia_id === cid && c.tipo !== 'exercicio')
      .sort((a, b) => a.dificuldade - b.dificuldade).slice(0, nivel === 'critica' ? 4 : 2)
      .map(c => ({ id: c.id, titulo: c.titulo, tipo: c.tipo, minutos: c.minutos || null }));
    const exercicios = conteudos.filter(c => c.status === 'aprovado' && c.competencia_id === cid && c.tipo === 'exercicio').slice(0, 2).map(c => ({ id: c.id, titulo: c.titulo }));
    const precisaEstudo = nivel !== 'consolidada';
    if (precisaEstudo && !materiais.length) alertas.push({ cor: 'laranja', texto: `Sem material aprovado para "${nome(cid)}": o plano não recomenda estudo sem fundamento. Cadastre e aprove um conteúdo.`, competencia_id: cid });
    const essencial = req?.classificacao === 'essencial';
    const mentor = (nivel === 'critica' || (essencial && nivel === 'moderada')) ? mentores.find(m => m.competencias?.includes(cid)) : null;
    return { competencia_id: cid, competencia: nome(cid), percentual: r.percentual, nivel, essencial,
      prioridade: ORDEM[nivel] * 2 - (essencial ? 1 : 0), materiais, exercicios: precisaEstudo ? exercicios : [],
      acompanhamento: nivel === 'critica' || (essencial && nivel === 'moderada'), mentorSugerido: mentor ? { id: mentor.id, nome: mentor.nome } : null,
      reavaliarEm: D.somarDias(hoje, p.reavaliarDias[nivel] || p.reavaliarDias.consolidada) };
  }).sort((a, b) => a.prioridade - b.prioridade);
  for (const req of requisitos.filter(r => r.classificacao === 'essencial' && !resultado.competencias?.[r.competencia_id]))
    alertas.push({ cor: 'azul', texto: `"${nome(req.competencia_id)}" é essencial para a função e ainda não foi avaliada.`, competencia_id: req.competencia_id });
  const reavaliarEm = itens.length ? itens.map(i => i.reavaliarEm).sort()[0] : null;
  // Blueprint da nova prova direcionada: mais questões onde a deficiência é maior.
  const blueprint = itens.map(i => ({ competencia_id: i.competencia_id, quantidade: p.questoesPorCompetencia[i.nivel] || 2 }));
  return { itens, alertas, reavaliarEm, blueprint, resumo: resumoTexto(itens) };
}

function resumoTexto(itens) {
  const c = k => itens.filter(i => i.nivel === k).length;
  return `${c('critica')} prioridade(s) crítica(s), ${c('moderada')} moderada(s), ${c('pequena')} pequena(s) e ${c('consolidada')} consolidada(s).`;
}

// Quando várias pessoas têm a mesma deficiência: individual (1), em dupla (2) ou coletivo (≥ mínimo).
function sugerirTreinamentos(planos, { minimoColetivo = PARAMETROS_PADRAO.minimoColetivo, mentores = [] } = {}) {
  const porComp = new Map();
  for (const pl of planos) for (const it of pl.itens.filter(i => ['critica', 'moderada'].includes(i.nivel))) {
    if (!porComp.has(it.competencia_id)) porComp.set(it.competencia_id, { competencia_id: it.competencia_id, competencia: it.competencia, pessoas: [] });
    porComp.get(it.competencia_id).pessoas.push({ id: pl.funcionario_id, nome: pl.funcionario_nome, nivel: it.nivel });
  }
  return [...porComp.values()].map(g => ({
    ...g, formato: g.pessoas.length >= minimoColetivo ? 'coletivo' : g.pessoas.length === 2 ? 'dupla' : 'individual',
    mentores: mentores.filter(m => m.competencias?.includes(g.competencia_id) && !g.pessoas.some(p => p.id === m.id)).map(m => m.nome),
    justificativa: g.pessoas.length >= minimoColetivo ? `${g.pessoas.length} pessoas com a mesma necessidade: um treinamento coletivo economiza tempo e padroniza o conteúdo.` : g.pessoas.length === 2 ? 'Duas pessoas com a mesma necessidade: treinamento em dupla.' : 'Necessidade individual.',
  })).sort((a, b) => b.pessoas.length - a.pessoas.length);
}

/**
 * Sugere horário DENTRO da jornada, fora do almoço do time, de folgas, férias, ausências e feriados.
 * @param indisponivel(dataIso) → true se a pessoa não trabalha no dia (folga/férias/ausência/feriado)
 */
function sugerirHorario({ aPartirDe, duracaoMin = 30, jornada = { entrada: '08:00', saida: '18:00' }, almoco = null, ocupados = [], indisponivel = () => false, diasFechados = [0], limiteDias = 30 }) {
  const min = h => { const [a, b] = String(h).split(':').map(Number); return a * 60 + b; };
  const hh = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const ini = min(jornada.entrada) + 60, fimJ = min(jornada.saida) - 60; // evita abertura e fechamento da loja
  // almoco pode ser uma faixa ('11:00-13:00') ou várias (treino em grupo com pessoas de equipes diferentes).
  const janelas = (Array.isArray(almoco) ? almoco : [almoco]).filter(Boolean).map(x => x.split('-').map(min));
  for (let i = 0, dia = aPartirDe; i < limiteDias; i++, dia = D.somarDias(dia, 1)) {
    if (diasFechados.includes(D.diaSemana(dia)) || indisponivel(dia)) continue;
    for (let m = ini; m + duracaoMin <= fimJ; m += 30) {
      const fim = m + duracaoMin;
      if (janelas.some(([a0, a1]) => m < a1 && fim > a0)) continue;
      const choca = ocupados.some(o => o.inicio.slice(0, 10) === dia && min(o.inicio.slice(11, 16)) < fim && min(o.fim.slice(11, 16)) > m);
      if (!choca) return { inicio: `${dia}T${hh(m)}`, fim: `${dia}T${hh(fim)}` };
    }
  }
  return null;
}

module.exports = { PARAMETROS_PADRAO, classificar, gerarPlano, sugerirTreinamentos, sugerirHorario };
