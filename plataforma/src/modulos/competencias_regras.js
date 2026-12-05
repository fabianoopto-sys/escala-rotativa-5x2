'use strict';
// Matriz de competências: exigido × demonstrado. "Não avaliado" e "não se aplica" nunca viram zero,
// e a média geral nunca oculta uma deficiência em competência essencial.
const NIVEIS = { 1: 'Em formação', 2: 'Básico', 3: 'Independente', 4: 'Avançado', 5: 'Referência' };
const CLASSIFICACOES = { nao_aplicavel: 'Não aplicável', essencial: 'Essencial', operacional: 'Operacional', especialista: 'Especialista' };
const META_PADRAO = { essencial: 3, operacional: 3, especialista: 4 };
const NIVEL_AUTONOMO = 3;

// Requisito efetivo: individual > estabelecimento+função > função.
function requisitosEfetivos(funcionario, requisitos, individuais) {
  const mapa = new Map();
  for (const r of requisitos.filter(r => r.funcao_id === funcionario.funcao_id && !r.estabelecimento_id)) mapa.set(r.competencia_id, r);
  for (const r of requisitos.filter(r => r.funcao_id === funcionario.funcao_id && r.estabelecimento_id === funcionario.estabelecimento_id)) mapa.set(r.competencia_id, r);
  for (const r of individuais.filter(r => r.funcionario_id === funcionario.id)) mapa.set(r.competencia_id, { ...r, individual: true });
  return [...mapa.values()].map(r => ({ ...r, meta: r.meta || META_PADRAO[r.classificacao] || null }));
}

// Último registro por competência (prioridade de fonte em caso de mesma data: prática/gerência > prova).
function ultimosNiveis(registros) {
  const peso = { pratica: 3, gerencia: 3, importacao: 2, prova: 1 };
  const mapa = new Map();
  for (const r of registros) {
    const atual = mapa.get(r.competencia_id);
    if (!atual || r.registrado_em > atual.registrado_em || (r.registrado_em === atual.registrado_em && peso[r.fonte] > peso[atual.fonte])) mapa.set(r.competencia_id, r);
  }
  return mapa;
}

function analisarIndividual(funcionario, { requisitos, individuais = [], registros, competencias }) {
  const reqs = requisitosEfetivos(funcionario, requisitos, individuais).filter(r => r.classificacao !== 'nao_aplicavel');
  const niveis = ultimosNiveis(registros.filter(r => r.funcionario_id === funcionario.id));
  const nomeDe = id => competencias.find(c => c.id === id)?.nome || id;
  const itens = reqs.map(r => {
    const n = niveis.get(r.competencia_id);
    let situacao, gap = null;
    if (!n || n.estado === 'nao_avaliado') situacao = 'nao_avaliado';
    else if (n.estado === 'nao_se_aplica') situacao = 'nao_se_aplica';
    else { gap = r.meta - n.nivel; situacao = gap > 0 ? 'abaixo_da_meta' : 'atinge'; }
    const critica = situacao === 'abaixo_da_meta' && (r.classificacao === 'essencial' || competencias.find(c => c.id === r.competencia_id)?.critica);
    return { competencia_id: r.competencia_id, competencia: nomeDe(r.competencia_id), classificacao: r.classificacao, meta: r.meta,
      nivel: n?.estado === 'avaliado' ? n.nivel : null, autonomo: !!(n && n.estado === 'avaliado' && (n.nivel >= NIVEL_AUTONOMO || n.autonomo)),
      situacao, gap, critica: !!critica, fonte: n?.fonte || null, registrado_em: n?.registrado_em || null };
  }).sort((a, b) => (b.critica - a.critica) || ((b.gap ?? -9) - (a.gap ?? -9)));
  const avaliados = itens.filter(i => i.nivel != null);
  const media = avaliados.length ? Math.round(10 * avaliados.reduce((a, i) => a + i.nivel, 0) / avaliados.length) / 10 : null;
  const essenciaisAbaixo = itens.filter(i => i.critica);
  return {
    itens, media, avaliadas: avaliados.length, naoAvaliadas: itens.filter(i => i.situacao === 'nao_avaliado').length,
    essenciaisAbaixo: essenciaisAbaixo.map(i => i.competencia),
    // Regra de ouro: uma deficiência essencial nunca é compensada pela média.
    conclusao: essenciaisAbaixo.length ? 'deficiencia_essencial' : itens.some(i => i.situacao === 'abaixo_da_meta') ? 'abaixo_da_meta' : avaliados.length < itens.length ? 'avaliacao_incompleta' : 'atinge_metas',
  };
}

// Matriz coletiva (loja/função/segmento): autônomos, dependência de especialista, abaixo da meta e cobertura por horário.
function analisarColetivo(funcionarios, dados, { limiteDependencia = 1 } = {}) {
  const porComp = new Map();
  for (const f of funcionarios) {
    const a = analisarIndividual(f, dados);
    for (const i of a.itens) {
      if (!porComp.has(i.competencia_id)) porComp.set(i.competencia_id, { competencia_id: i.competencia_id, competencia: i.competencia, exigidaPor: 0, autonomos: [], abaixo: [], naoAvaliados: [], referencias: [], essencialPara: 0 });
      const c = porComp.get(i.competencia_id);
      c.exigidaPor++; if (i.classificacao === 'essencial') c.essencialPara++;
      if (i.autonomo) c.autonomos.push({ id: f.id, nome: f.nome, time: f.time_almoco || '' });
      if (i.nivel === 5) c.referencias.push(f.nome);
      if (i.situacao === 'abaixo_da_meta') c.abaixo.push(f.nome);
      if (i.situacao === 'nao_avaliado') c.naoAvaliados.push(f.nome);
    }
  }
  const linhas = [...porComp.values()].map(c => ({
    ...c, qtdAutonomos: c.autonomos.length,
    dependenciaEspecialista: c.autonomos.length <= limiteDependencia,
    necessidadeTreinamento: c.abaixo.length,
    coberturaAlmoco: ['1', '2'].map(t => ({ timeAlmocando: t, presentesAutonomos: c.autonomos.filter(a => a.time !== t).length })),
  })).sort((a, b) => b.essencialPara - a.essencialPara || a.qtdAutonomos - b.qtdAutonomos);
  return {
    linhas,
    criticas: linhas.filter(l => l.essencialPara && l.dependenciaEspecialista).map(l => l.competencia),
    semCoberturaNoAlmoco: linhas.flatMap(l => l.coberturaAlmoco.filter(x => x.presentesAutonomos === 0 && l.exigidaPor > 0).map(x => ({ competencia: l.competencia, timeAlmocando: x.timeAlmocando }))),
  };
}

module.exports = { NIVEIS, CLASSIFICACOES, META_PADRAO, NIVEL_AUTONOMO, requisitosEfetivos, ultimosNiveis, analisarIndividual, analisarColetivo };
