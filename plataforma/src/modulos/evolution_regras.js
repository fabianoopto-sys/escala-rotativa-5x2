'use strict';
// Mundial Evolution — regras puras (sem banco), documentadas em docs/GAMIFICACAO.md.
// Princípios: comparação entre lojas só por indicadores PROPORCIONAIS (médias por participante elegível), nunca pela soma de pontos;
// "sem dado", "pendente" e "não aplicável" nunca viram zero; sem redistribuição automática de pesos; sem vencedor artificial.

const INDICADORES = {
  atendimento: 'Excelência no atendimento presencial', conhecimento: 'Conhecimento exigido pela função', evolucao: 'Evolução em relação ao Marco Zero',
  planos: 'Cumprimento dos planos de estudo', cobertura: 'Cobertura de competências', cultura: 'Cultura e história empresarial', colaboracao: 'Colaboração comprovada',
};

// Parâmetros PROVISÓRIOS (aguardam validação administrativa) — versionados em ev_parametros.
const PARAMETROS_PADRAO = {
  provisorio: true,
  pesos: { atendimento: 25, conhecimento: 20, evolucao: 20, planos: 15, cobertura: 10, cultura: 5, colaboracao: 5 },
  funcoesElegiveis: ['Gerente', 'Sub Gerente', 'Vendedor', 'Caixa'],
  metaConhecimento: 70,          // nota que corresponde a 100% do indicador de conhecimento
  limiarExcelencia: 85,          // manutenção de alto desempenho no indicador de evolução
  toleranciaManutencao: 5,       // queda tolerada em relação ao Marco Zero para manter o reconhecimento
  marcoZeroConcluido: false,     // enquanto falso, todo resultado é "preliminar"
  coberturaMinima: 60,           // % mínimo de participantes com dado em cada indicador para classificar a loja
  minimoParticipantes: 2,
  margemEmpate: 3,               // diferença (pontos do índice) abaixo da qual há empate técnico
  participacaoMinima: 50,        // % mínimo de dias efetivamente disponíveis no período (férias e afastamentos não contam)
  diasIntegracao: 60,            // novos funcionários: só desenvolvimento individual nesse prazo
  privacidadeMinimo: 3,          // painéis coletivos: grupos menores que isso não mostram indicadores detalhados
  gerenteVeComparativo: true,    // gerente vê o índice coletivo das outras lojas (sem pessoas)
  comparacaoPorFuncao: true,     // reconhecimento pelo IEM usa o índice padronizado por função (neutraliza a composição da equipe)
  metodologia: 'IEM-0.3',        // identificação da metodologia gravada em cada fechamento mensal
  pontos: { modulo: 100, meta_conhecimento: 150, evolucao: 100, plano_prazo: 100, competencia_pratica: 200, certificacao: 300, mentoria: 150, desafio_coletivo: 500, cobertura_tecnica: 500, modulo_obrigatorio_equipe: 1000 },
  niveis: [['bronze', 'Bronze', 0], ['prata', 'Prata', 2500], ['ouro', 'Ouro', 5000], ['platina', 'Platina', 10000], ['diamante', 'Diamante', 20000], ['excelencia', 'Excelência Mundial', 35000]],
  faixasLoja: [['formacao', 'Em formação', 0], ['bronze', 'Bronze', 50], ['prata', 'Prata', 65], ['ouro', 'Ouro', 80], ['excelencia', 'Excelência', 90]],
  medalhas: { guardiao_historia: 80, mestre_atendimento: 90, aprendiz_continuo: 3, multiplicador: 2, superacao: 50, excelencia_coletiva: 85, embaixador_cultura: 90 },
  missoes: { academia_em_dia: 80, nossa_historia: 80, nossa_historia_nota: 70, atendimento_90: 90, equipe_preparada: 80, conhecimento_compartilhado: 34, superacao_mundial: 50, iem_mundial: 90 },
};
const PONTOS_ROTULO = { modulo: 'Concluir módulo de treinamento', meta_conhecimento: 'Atingir meta de conhecimento', evolucao: 'Demonstrar evolução validada', plano_prazo: 'Concluir plano de estudo no prazo',
  competencia_pratica: 'Demonstrar nova competência prática', certificacao: 'Obter certificação', mentoria: 'Realizar mentoria validada', desafio_coletivo: 'Concluir desafio coletivo',
  cobertura_tecnica: 'Atingir meta de cobertura técnica', modulo_obrigatorio_equipe: 'Toda a equipe concluir módulo obrigatório', estorno: 'Correção justificada' };

const r1 = v => Math.round(v * 10) / 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const media = arr => arr.length ? arr.reduce((a, v) => a + v, 0) / arr.length : null;
const mesclar = p => ({ ...PARAMETROS_PADRAO, ...(p || {}), pesos: { ...PARAMETROS_PADRAO.pesos, ...(p?.pesos || {}) }, pontos: { ...PARAMETROS_PADRAO.pontos, ...(p?.pontos || {}) },
  medalhas: { ...PARAMETROS_PADRAO.medalhas, ...(p?.medalhas || {}) }, missoes: { ...PARAMETROS_PADRAO.missoes, ...(p?.missoes || {}) } });

function validarParametros(p) {
  const e = [], soma = Object.keys(INDICADORES).reduce((a, k) => a + Number(p.pesos?.[k] ?? NaN), 0);
  if (Math.abs(soma - 100) > 1e-9) e.push(`A soma dos pesos do IEM deve ser 100 (atual: ${isNaN(soma) ? 'inválida' : soma}).`);
  for (const k of Object.keys(INDICADORES)) if (!(Number(p.pesos?.[k]) >= 0)) e.push(`Peso inválido: ${k}.`);
  for (const [k, v] of Object.entries(p.pontos || {})) if (!Number.isInteger(Number(v)) || Number(v) < 0) e.push(`Pontuação inválida: ${k}.`);
  const niv = p.niveis || [];
  if (niv.some((n, i) => i && !(n[2] > niv[i - 1][2]))) e.push('Os níveis precisam ter pontuação crescente.');
  return e;
}

// ---------- Evolução (Marco Zero) ----------
// Ganho normalizado: quanto da margem disponível foi conquistado — quem parte de 40 e chega a 70 conquista 50% da margem;
// quem parte de 90 e chega a 95 conquista 50% também. Manutenção: quem já está em alto desempenho (≥ limiar) e não caiu além da tolerância
// recebe o próprio resultado, para não ser prejudicado pela pouca margem. O indicador é o MAIOR dos dois.
function evolucaoModulo(inicial, atual, P = PARAMETROS_PADRAO) {
  const ganho = inicial >= 100 ? (atual >= 100 ? 100 : 0) : clamp((atual - inicial) / (100 - inicial), 0, 1) * 100;
  const manutencao = atual >= P.limiarExcelencia && atual >= inicial - P.toleranciaManutencao ? atual : 0;
  return { ganho: r1(ganho), manutencao: r1(manutencao), valor: r1(Math.max(ganho, manutencao)) };
}
// Marco Zero = primeira prova DIAGNÓSTICA finalizada e corrigida de cada módulo; resultado atual = a mais recente posterior a ela (de qualquer tipo
// equivalente). Repetições não acumulam: vale apenas o par (marco zero, mais recente).
function paresEvolucao(provas) {
  const pares = {};
  const validas = provas.filter(p => p.status === 'finalizada' && !p.pendente_revisao && p.nota != null).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  for (const p of validas) {
    if (!pares[p.modulo]) { if (p.tipo === 'diagnostica') pares[p.modulo] = { inicial: p.nota, atual: null, dataInicial: p.data }; continue; }
    pares[p.modulo].atual = p.nota; pares[p.modulo].dataAtual = p.data;
  }
  return pares;
}

// ---------- Indicadores do participante ----------
// estado: ok (valor 0–100) • pendente (avaliação ainda não realizada) • sem_dado (nada a medir no período) • nao_aplicavel.
function indicadoresParticipante(p, Pin) {
  const P = mesclar(Pin), ind = {};
  ind.atendimento = p.pratica != null ? { estado: 'ok', valor: r1(p.pratica) } : { estado: 'pendente' };
  const validas = (p.provas || []).filter(x => x.status === 'finalizada' && !x.pendente_revisao && x.nota != null);
  const ultimaDe = pred => validas.filter(pred).sort((a, b) => (b.data || '').localeCompare(a.data || ''))[0];
  const con = ultimaDe(x => x.modulo !== 'cultura');
  ind.conhecimento = con ? { estado: 'ok', valor: r1(Math.min(100, 100 * con.nota / P.metaConhecimento)), nota: con.nota } : { estado: 'pendente' };
  const pares = Object.entries(paresEvolucao(p.provas || [])).filter(([, v]) => v.atual != null);
  if (pares.length) {
    const ev = pares.map(([m, v]) => ({ modulo: m, ...v, ...evolucaoModulo(v.inicial, v.atual, P) }));
    ind.evolucao = { estado: 'ok', valor: r1(media(ev.map(e => e.valor))), ganho: r1(media(ev.map(e => e.ganho))), detalhes: ev, preliminar: !P.marcoZeroConcluido };
  } else ind.evolucao = { estado: 'pendente', preliminar: !P.marcoZeroConcluido };
  const pl = p.planos || { noPrazo: 0, devidos: 0 };
  ind.planos = pl.devidos ? { estado: 'ok', valor: r1(100 * pl.noPrazo / pl.devidos), n: pl.noPrazo, base: pl.devidos } : { estado: 'sem_dado' };
  const comp = p.competencias;
  const aplicaveis = (comp?.itens || []).filter(i => i.situacao !== 'nao_se_aplica');
  if (!aplicaveis.length) ind.cobertura = { estado: 'nao_aplicavel' };
  else {
    const avaliadas = aplicaveis.filter(i => i.nivel != null), atinge = aplicaveis.filter(i => i.situacao === 'atinge');
    ind.cobertura = avaliadas.length / aplicaveis.length < 0.5 ? { estado: 'pendente', avaliadas: avaliadas.length, base: aplicaveis.length }
      : { estado: 'ok', valor: r1(100 * atinge.length / aplicaveis.length), n: atinge.length, base: aplicaveis.length, avaliadas: avaliadas.length };
  }
  const cul = ultimaDe(x => x.modulo === 'cultura');
  ind.cultura = cul ? { estado: 'ok', valor: r1(cul.nota) } : { estado: 'pendente' };
  // Colaboração: ausência de registro é resultado ZERO (o dado existe: nenhuma colaboração validada no período).
  ind.colaboracao = { estado: 'ok', valor: Math.min(100, (p.colaboracoes || 0) * 50), n: p.colaboracoes || 0 };
  return ind;
}

// ---------- Elegibilidade e denominadores ----------
function situacaoCompeticao(p, P) {
  if (!p.elegivel) return { conta: false, motivo: p.motivoInelegivel || 'Função não participa da competição entre lojas' };
  if (p.integracao) return { conta: false, motivo: 'Em integração (novo funcionário)' };
  if (p.participacao != null && p.participacao * 100 < P.participacaoMinima) return { conta: false, motivo: 'Participação efetiva insuficiente no período (férias/afastamento)' };
  return { conta: true };
}

// Índice de Excelência Mundial da loja: média por indicador ENTRE os participantes elegíveis com dado, ponderada pelos pesos.
// Indicador sem dado não pontua e não tem o peso redistribuído: a loja fica "não classificável" (resultado provisório).
function indiceLoja(participantes, Pin) {
  const P = mesclar(Pin);
  const avaliados = participantes.map(p => ({ p, sit: situacaoCompeticao(p, P), ind: p.indicadores || indicadoresParticipante(p, P) }));
  const conta = avaliados.filter(a => a.sit.conta), N = conta.length;
  const excluidos = {};
  for (const a of avaliados) if (!a.sit.conta) excluidos[a.sit.motivo] = (excluidos[a.sit.motivo] || 0) + 1;
  const indicadores = {};
  let pontos = 0, pesosDisponiveis = 0, coberturaMin = 100, somaCob = 0, nCob = 0;
  for (const [k, nome] of Object.entries(INDICADORES)) {
    const base = conta.filter(a => a.ind[k].estado !== 'nao_aplicavel');
    const com = base.filter(a => a.ind[k].estado === 'ok');
    const m = media(com.map(a => a.ind[k].valor));
    const cobertura = base.length ? r1(100 * com.length / base.length) : null;
    const peso = P.pesos[k];
    indicadores[k] = { nome, peso, media: m == null ? null : r1(m), n: com.length, base: base.length, cobertura,
      pendentes: base.filter(a => a.ind[k].estado === 'pendente').length, semDado: base.filter(a => a.ind[k].estado === 'sem_dado').length,
      naoAplicavel: conta.length - base.length, contribuicao: m == null ? null : r1(peso * m / 100) };
    if (m != null) { pontos += peso * m / 100; pesosDisponiveis += peso; }
    if (base.length && peso > 0) { coberturaMin = Math.min(coberturaMin, cobertura); somaCob += cobertura; nCob++; }
  }
  const coberturaMedia = nCob ? r1(somaCob / nCob) : 0;
  let status;
  if (!N) status = 'sem_participantes';
  else if (!pesosDisponiveis) status = 'sem_dados';
  else if (N < P.minimoParticipantes || pesosDisponiveis < 100 || coberturaMin < P.coberturaMinima) status = 'nao_classificavel';
  else status = P.marcoZeroConcluido ? 'oficial' : 'preliminar';
  const classificavel = status === 'oficial' || status === 'preliminar';
  const iem = pesosDisponiveis ? r1(pontos) : null;
  return {
    participantes: participantes.length, elegiveis: N, excluidos, indicadores, iem, pesosDisponiveis, status, classificavel,
    coberturaMedia, confiabilidade: !N ? 'sem dados' : coberturaMedia >= 80 && coberturaMin >= P.coberturaMinima ? 'alta' : coberturaMedia >= 60 ? 'média' : 'baixa',
    faixa: classificavel ? faixaLoja(iem, P) : null,
    porFuncao: porFuncao(conta, P),
  };
}
// Resultados por função (para composições de equipe diferentes): IEM parcial só com os indicadores disponíveis do grupo.
function porFuncao(conta, P) {
  const g = {};
  for (const a of conta) (g[a.p.funcao || '—'] ||= []).push(a);
  return Object.fromEntries(Object.entries(g).map(([f, arr]) => {
    let pts = 0, pesos = 0; const indicadores = {};
    for (const k of Object.keys(INDICADORES)) {
      const m = media(arr.filter(a => a.ind[k].estado === 'ok').map(a => a.ind[k].valor));
      indicadores[k] = m == null ? null : m;
      if (m != null) { pts += P.pesos[k] * m / 100; pesos += P.pesos[k]; }
    }
    return [f, { n: arr.length, indice: pesos ? r1(100 * pts / pesos) : null, pesosDisponiveis: pesos, indicadores }];
  }));
}
// Índice padronizado por função (auditoria de metodologia): a média simples por pessoa favorece a loja cuja composição concentra funções
// com resultados naturalmente mais altos. Aqui cada loja é recalculada com a MESMA composição de referência — a soma das equipes nas funções
// comuns a todas as lojas comparadas — e com as médias de cada função dentro da própria loja. Lojas com desempenho equivalente em cada função
// obtêm o mesmo índice, independentemente do tamanho e da proporção de cada função. Retorna um objeto por loja (id → resultado).
function padronizarPorFuncao(lojas, Pin) {
  const P = mesclar(Pin);
  const comPF = lojas.filter(l => l.idx && l.idx.porFuncao && l.idx.elegiveis);
  const out = {};
  if (comPF.length < 2) { for (const l of lojas) out[l.id] = { iemPadronizado: null, funcoesComuns: [], motivo: 'menos de duas lojas com participantes' }; return out; }
  const comuns = Object.keys(comPF[0].idx.porFuncao).filter(f => comPF.every(l => l.idx.porFuncao[f]));
  const peso = Object.fromEntries(comuns.map(f => [f, comPF.reduce((a, l) => a + l.idx.porFuncao[f].n, 0)]));
  const total = comuns.reduce((a, f) => a + peso[f], 0);
  for (const l of lojas) {
    if (!comPF.includes(l) || !comuns.length) { out[l.id] = { iemPadronizado: null, funcoesComuns: comuns, motivo: comuns.length ? 'sem participantes' : 'nenhuma função em comum entre as lojas' }; continue; }
    let pts = 0, pesos = 0; const indicadores = {};
    for (const k of Object.keys(INDICADORES)) {
      const fs = comuns.filter(f => l.idx.porFuncao[f].indicadores[k] != null);
      const w = fs.reduce((a, f) => a + peso[f], 0);
      const m = w ? fs.reduce((a, f) => a + peso[f] * l.idx.porFuncao[f].indicadores[k], 0) / w : null;
      indicadores[k] = m == null ? null : r1(m);
      if (m != null) { pts += P.pesos[k] * m / 100; pesos += P.pesos[k]; }
    }
    const iemPad = pesos ? r1(pts) : null;
    const fora = Object.keys(l.idx.porFuncao).filter(f => !comuns.includes(f));
    const dif = iemPad != null && l.idx.iem != null ? r1(l.idx.iem - iemPad) : null;
    out[l.id] = { iemPadronizado: iemPad, pesosDisponiveis: pesos, indicadores, funcoesComuns: comuns, composicaoReferencia: Object.fromEntries(comuns.map(f => [f, r1(100 * peso[f] / total)])),
      funcoesForaDaComparacao: fora, diferenca: dif, influenciaComposicao: dif != null && Math.abs(dif) >= P.margemEmpate };
  }
  return out;
}
const faixaLoja = (iem, P = PARAMETROS_PADRAO) => { const f = [...P.faixasLoja].reverse().find(x => iem >= x[2]); return f ? { codigo: f[0], nome: f[1] } : null; };
function nivelIndividual(pontos, Pin) {
  const niv = mesclar(Pin).niveis; let i = 0;
  while (i + 1 < niv.length && pontos >= niv[i + 1][2]) i++;
  const prox = niv[i + 1];
  return { codigo: niv[i][0], nome: niv[i][1], pontos, minimo: niv[i][2], proximo: prox ? { codigo: prox[0], nome: prox[1], minimo: prox[2], faltam: prox[2] - pontos } : null,
    progresso: prox ? r1(100 * (pontos - niv[i][2]) / (prox[2] - niv[i][2])) : 100 };
}

// ---------- Missões (metas proporcionais) ----------
const MISSOES = [
  { codigo: 'academia_em_dia', nome: 'Academia em Dia', periodicidade: 'mensal', descricao: 'Participantes sem plano de estudo vencido' },
  { codigo: 'nossa_historia', nome: 'Nossa História, Nosso Orgulho', periodicidade: 'trimestral', descricao: 'Participantes com avaliação de cultura na meta' },
  { codigo: 'atendimento_90', nome: 'Atendimento Nota 90', periodicidade: 'trimestral', descricao: 'Média de atendimento presencial da loja' },
  { codigo: 'equipe_preparada', nome: 'Equipe Preparada', periodicidade: 'trimestral', descricao: 'Cobertura média de competências da loja' },
  { codigo: 'conhecimento_compartilhado', nome: 'Conhecimento Compartilhado', periodicidade: 'trimestral', descricao: 'Colaborações validadas por participante' },
  { codigo: 'superacao_mundial', nome: 'Superação Mundial', periodicidade: 'anual', descricao: 'Evolução média em relação ao Marco Zero' },
];
function missoesLoja(participantes, idx, Pin) {
  const P = mesclar(Pin), M = P.missoes;
  const conta = participantes.filter(p => situacaoCompeticao(p, P).conta), N = conta.length, ind = idx.indicadores;
  const prop = (num, den, meta, unidade = '%') => ({ numerador: num, denominador: den, valor: den ? r1(100 * num / den) : null, meta, unidade, concluida: !!den && 100 * num / den >= meta });
  const media_ = (k, meta) => ({ numerador: ind[k].n, denominador: ind[k].base, valor: ind[k].media, meta, unidade: 'média', concluida: ind[k].media != null && ind[k].cobertura >= P.coberturaMinima && ind[k].media >= meta });
  const prog = {
    academia_em_dia: prop(conta.filter(p => !(p.planos?.atrasados > 0)).length, N, M.academia_em_dia),
    nossa_historia: prop(conta.filter(p => { const i = (p.indicadores || {}).cultura; return i?.estado === 'ok' && i.valor >= M.nossa_historia_nota; }).length, N, M.nossa_historia),
    atendimento_90: media_('atendimento', M.atendimento_90),
    equipe_preparada: media_('cobertura', M.equipe_preparada),
    conhecimento_compartilhado: prop(conta.reduce((a, p) => a + (p.colaboracoes || 0), 0), N, M.conhecimento_compartilhado),
    superacao_mundial: media_('evolucao', M.superacao_mundial),
  };
  return MISSOES.map(m => ({ ...m, tipo: 'loja', ...prog[m.codigo], semParticipantes: !N }));
}
// Missão Mundial: cooperativa — só é desbloqueada quando TODAS as lojas com participantes cumprem o critério.
const LEMA = 'Juntos Somos Mais Fortes, Unidos Somos Invencíveis';
// Desafios cooperativos: cada loja tem sua medida (valor atual × meta); a conquista só desbloqueia quando TODAS cumprem.
const mis = c => lj => { const m = lj.missoes.find(x => x.codigo === c); return m ? { valor: m.valor, meta: m.meta, unidade: m.unidade === '%' ? '%' : '' } : { valor: null, meta: null, unidade: '' }; };
const MISSOES_MUNDIAIS = [
  { codigo: 'mm_iem', nome: 'Excelência Mundial conjunta', tema: 'Desenvolvimento institucional', criterio: lj => lj.idx.classificavel && lj.idx.iem >= lj.P.missoes.iem_mundial,
    medida: lj => ({ valor: lj.idx.iem, meta: lj.P.missoes.iem_mundial, unidade: '', nota: lj.idx.classificavel ? null : 'IEM ainda não classificável' }), descricao: P => `Todas as lojas com IEM classificável ≥ ${P.missoes.iem_mundial}` },
  { codigo: 'mm_cultura', nome: 'Cultura de todos', tema: 'Cultura empresarial', criterio: lj => lj.missao('nossa_historia'), medida: mis('nossa_historia'), descricao: () => 'Todas as lojas concluírem a missão Nossa História, Nosso Orgulho' },
  { codigo: 'mm_atendimento', nome: 'Atendimento de excelência', tema: 'Atendimento', criterio: lj => lj.missao('atendimento_90'), medida: mis('atendimento_90'), descricao: () => 'Todas as lojas atingirem a meta de atendimento' },
  { codigo: 'mm_planos', nome: 'Academia em dia em todas as lojas', tema: 'Aprendizagem', criterio: lj => lj.missao('academia_em_dia'), medida: mis('academia_em_dia'), descricao: () => 'Todas as lojas cumprirem seus planos de estudo' },
  { codigo: 'mm_cobertura', nome: 'Cobertura ampliada', tema: 'Cobertura de competências', criterio: lj => lj.missao('equipe_preparada'), medida: mis('equipe_preparada'), descricao: () => 'Todas as lojas atingirem a cobertura de competências' },
  { codigo: 'mm_mentoria', nome: 'Mentoria entre lojas', tema: 'Mentoria', criterio: lj => lj.mentoriasEntreLojas > 0, medida: lj => ({ valor: lj.mentoriasEntreLojas || 0, meta: 1, unidade: '' }), descricao: () => 'Ao menos uma mentoria validada entre lojas, recebida por cada loja' },
  { codigo: 'mm_conhecimento', nome: 'Conhecimento compartilhado', tema: 'Conhecimento compartilhado', criterio: lj => lj.missao('conhecimento_compartilhado'), medida: mis('conhecimento_compartilhado'), descricao: () => 'Todas as lojas concluírem a missão Conhecimento Compartilhado' },
];
// A = objetivos cumpridos (desafios desbloqueados ÷ total) • B = avanço médio em direção às metas (cada loja limitada a 100%).
// São medidas diferentes e exibidas separadamente: dois objetivos com as lojas perto da meta podem ter 0% em A e 95% em B.
function missaoMundial(lojas, Pin) {
  const P = mesclar(Pin);
  const ativas = lojas.filter(l => l.idx.elegiveis > 0).map(l => ({ ...l, P, missao: c => !!l.missoes.find(m => m.codigo === c)?.concluida }));
  const desafios = MISSOES_MUNDIAIS.map(d => {
    const porLoja = ativas.map(l => { const m = d.medida(l), cumpriu = !!d.criterio(l);
      const avanco = cumpriu ? 100 : m.valor == null || !m.meta ? null : r1(clamp(100 * m.valor / m.meta, 0, 100));
      return { estabelecimento_id: l.id, cumpriu, valor: m.valor, meta: m.meta, unidade: m.unidade, falta: m.valor == null || m.meta == null || cumpriu ? (cumpriu ? 0 : null) : r1(Math.max(0, m.meta - m.valor)), avanco, nota: m.nota || null }; });
    const avs = porLoja.map(x => x.avanco).filter(v => v != null);
    return { codigo: d.codigo, nome: d.nome, tema: d.tema, descricao: d.descricao(P), porLoja, cumpridas: porLoja.filter(x => x.cumpriu).length, total: porLoja.length,
      avanco: avs.length === porLoja.length && avs.length ? r1(media(avs)) : null, desbloqueada: porLoja.length >= 2 && porLoja.every(x => x.cumpriu) };
  });
  const comAvanco = desafios.filter(d => d.avanco != null);
  const objetivosCumpridos = desafios.length ? r1(100 * desafios.filter(d => d.desbloqueada).length / desafios.length) : 0;
  return { nome: 'MISSÃO MUNDIAL', lema: LEMA, desafios,
    objetivosCumpridos, avancoMeta: comAvanco.length ? r1(media(comAvanco.map(d => d.avanco))) : null, avancoSemDado: desafios.length - comAvanco.length,
    progresso: objetivosCumpridos,   // compatibilidade: "progresso" = objetivos cumpridos (A)
    trofeuUniao: { conquistado: desafios.length > 0 && desafios.every(d => d.desbloqueada), criterio: 'Todos os desafios cooperativos desbloqueados na temporada' },
    observacao: ativas.length < 2 ? 'A Missão Mundial exige ao menos duas lojas com participantes elegíveis.' : null };
}

// ---------- Reconhecimentos entre lojas ----------
const RECONHECIMENTOS = [
  { codigo: 'excelencia_mundial', nome: 'Excelência Mundial', metrica: 'maior IEM (padronizado por função quando configurado)', valor: l => !l.idx.classificavel ? null : l.P.comparacaoPorFuncao && l.idx.padronizado?.iemPadronizado != null ? l.idx.padronizado.iemPadronizado : l.idx.iem },
  { codigo: 'superacao_mundial', nome: 'Superação Mundial', metrica: 'maior evolução validada', valor: l => ok(l, 'evolucao') },
  { codigo: 'equipe_conhecimento', nome: 'Equipe do Conhecimento', metrica: 'melhor cumprimento das metas de aprendizagem', valor: l => ok(l, 'planos') },
  { codigo: 'excelencia_atendimento', nome: 'Excelência em Atendimento', metrica: 'melhor resultado comparável de atendimento', valor: l => ok(l, 'atendimento') },
  { codigo: 'equipe_multiplicadora', nome: 'Equipe Multiplicadora', metrica: 'colaboração comprovada por participante', valor: l => ok(l, 'colaboracao') },
];
const ok = (l, k) => { const i = l.idx.indicadores[k]; return i.media != null && i.cobertura >= l.P.coberturaMinima && l.idx.elegiveis >= l.P.minimoParticipantes ? i.media : null; };
function reconhecimentos(lojas, Pin) {
  const P = mesclar(Pin), L = lojas.map(l => ({ ...l, P }));
  const lista = RECONHECIMENTOS.map(r => {
    const vals = L.map(l => ({ id: l.id, valor: r.valor(l) })).filter(v => v.valor != null).sort((a, b) => b.valor - a.valor);
    if (vals.length < 2) return { codigo: r.codigo, nome: r.nome, metrica: r.metrica, situacao: 'sem_dados_comparaveis', vencedores: [], valores: vals };
    const topo = vals[0].valor, vencedores = vals.filter(v => topo - v.valor < P.margemEmpate).map(v => v.id);
    return { codigo: r.codigo, nome: r.nome, metrica: r.metrica, situacao: vencedores.length > 1 ? 'empate' : 'definido', vencedores, valores: vals };
  });
  // Missão Cumprida: toda loja que concluiu todas as suas missões ativas recebe (conquista simultânea permitida).
  const cumpridas = L.filter(l => l.idx.elegiveis && l.missoes.length && l.missoes.every(m => m.concluida)).map(l => l.id);
  lista.push({ codigo: 'missao_cumprida', nome: 'Missão Cumprida', metrica: 'todos os objetivos coletivos atingidos', situacao: cumpridas.length ? (cumpridas.length > 1 ? 'empate' : 'definido') : 'nao_atingido', vencedores: cumpridas, valores: [] });
  return lista;
}

// ---------- Medalhas individuais ----------
const SEG_MEDALHA = { especialista_optico: ['Ótica', 'Lentes oftálmicas', 'Armações'], especialista_joias: ['Joias', 'Semijoias'], mestre_tempo: ['Relógios'], especialista_home: ['Utilidades domésticas', 'Presentes', 'Decoração'] };
const MEDALHAS = [
  ['guardiao_historia', 'Guardião da História', 'história'], ['mestre_atendimento', 'Mestre do Atendimento', 'atendimento'], ['especialista_optico', 'Especialista Óptico', 'ótica'],
  ['especialista_joias', 'Especialista em Joias', 'joias'], ['mestre_tempo', 'Mestre do Tempo', 'relógios'], ['especialista_home', 'Especialista Home', 'casa'],
  ['aprendiz_continuo', 'Aprendiz Contínuo', 'estudo'], ['multiplicador', 'Multiplicador', 'mentoria'], ['superacao', 'Superação', 'evolução'],
  ['missao_cumprida', 'Missão Cumprida', 'missão'], ['excelencia_coletiva', 'Excelência Coletiva', 'equipe'], ['embaixador_mundial', 'Embaixador Mundial', 'cultura'],
];
function medalhasParticipante(p, ctxLoja, Pin) {
  const P = mesclar(Pin), T = P.medalhas, ind = p.indicadores || indicadoresParticipante(p, P);
  const segs = new Set(p.segmentos || []);
  const c = (aplicavel, conquistada, criterio, progresso) => ({ aplicavel, conquistada: aplicavel && conquistada, criterio, progresso: progresso == null ? null : r1(clamp(progresso, 0, 100)) });
  const v = k => ind[k].estado === 'ok' ? ind[k].valor : null;
  const regra = {
    guardiao_historia: c(true, v('cultura') >= T.guardiao_historia, `Avaliação de cultura ≥ ${T.guardiao_historia}`, v('cultura') == null ? 0 : 100 * v('cultura') / T.guardiao_historia),
    mestre_atendimento: c(true, v('atendimento') >= T.mestre_atendimento, `Avaliação prática de atendimento ≥ ${T.mestre_atendimento}%`, v('atendimento') == null ? 0 : 100 * v('atendimento') / T.mestre_atendimento),
    aprendiz_continuo: c(true, (p.provasNoPeriodo || 0) >= T.aprendiz_continuo, `${T.aprendiz_continuo} avaliações concluídas na temporada`, 100 * (p.provasNoPeriodo || 0) / T.aprendiz_continuo),
    multiplicador: c(true, (p.colaboracoes || 0) >= T.multiplicador, `${T.multiplicador} mentorias/colaborações validadas`, 100 * (p.colaboracoes || 0) / T.multiplicador),
    superacao: c(true, ind.evolucao.estado === 'ok' && ind.evolucao.ganho >= T.superacao, `Ganho de ${T.superacao}% da margem em relação ao Marco Zero`, ind.evolucao.estado === 'ok' ? 100 * ind.evolucao.ganho / T.superacao : 0),
    missao_cumprida: c(!!p.elegivel, (ctxLoja?.missoesConcluidas || 0) > 0, 'Fazer parte de uma loja que concluiu uma missão coletiva', ctxLoja?.missoesConcluidas ? 100 : 0),
    excelencia_coletiva: c(!!p.elegivel, !!(ctxLoja?.classificavel && ctxLoja.iem >= T.excelencia_coletiva), `Loja com IEM classificável ≥ ${T.excelencia_coletiva}`, ctxLoja?.iem == null ? 0 : 100 * ctxLoja.iem / T.excelencia_coletiva),
    embaixador_mundial: c(true, (p.certificados || 0) > 0 && v('cultura') >= T.embaixador_cultura && (p.colaboracoes || 0) > 0, `Certificação + cultura ≥ ${T.embaixador_cultura} + colaboração validada`,
      100 * ([(p.certificados || 0) > 0, v('cultura') >= T.embaixador_cultura, (p.colaboracoes || 0) > 0].filter(Boolean).length) / 3),
  };
  for (const [cod, nomes] of Object.entries(SEG_MEDALHA)) {
    // Só se aplica a quem tem competências técnicas ATIVAS do segmento exigidas pela função (não se apresenta como obrigação).
    const aplicavel = nomes.some(n => segs.has(n));
    const itens = (p.competencias?.itens || []).filter(i => nomes.includes(i.segmento));
    regra[cod] = c(aplicavel, aplicavel && itens.length > 0 && itens.every(i => i.situacao === 'atinge'), `Todas as competências técnicas de ${nomes.join('/')} na meta`, itens.length ? 100 * itens.filter(i => i.situacao === 'atinge').length / itens.length : 0);
  }
  return MEDALHAS.map(([codigo, nome, tema]) => ({ codigo, nome, tema, ...regra[codigo] }));
}

// ---------- Histórico (fechamentos mensais) ----------
// Agrega meses fechados em períodos. Nunca preenche lacunas: o valor do período é a média dos meses COM IEM; a cobertura informa
// quantos meses do período (já transcorridos) têm dado. Período com metodologias diferentes é sinalizado como não diretamente comparável.
const AGREGACOES = ['mensal', 'trimestral', 'semestral', 'anual', 'marco_zero'];
function chavePeriodo(mes, ag) {
  const [a, m] = mes.split('-').map(Number);
  if (ag === 'mensal') return mes;
  if (ag === 'trimestral') return `${a}-T${Math.ceil(m / 3)}`;
  if (ag === 'semestral') return `${a}-S${m <= 6 ? 1 : 2}`;
  if (ag === 'anual') return String(a);
  return mes;
}
function mesesDoPeriodo(chave) {
  const lista = (a, de, ate) => Array.from({ length: ate - de + 1 }, (_, i) => `${a}-${String(de + i).padStart(2, '0')}`);
  let r;
  if ((r = /^(\d{4})-T(\d)$/.exec(chave))) return lista(r[1], 3 * r[2] - 2, 3 * r[2]);
  if ((r = /^(\d{4})-S(\d)$/.exec(chave))) return lista(r[1], r[2] === '1' ? 1 : 7, r[2] === '1' ? 6 : 12);
  if (/^\d{4}$/.test(chave)) return lista(chave, 1, 12);
  return [chave];
}
function equivalente(chave, ag) {
  // Período equivalente: o mesmo período no ano anterior (sazonalidade comparável).
  if (ag === 'marco_zero') return null;
  const ano = Number(chave.slice(0, 4)) - 1;
  return ag === 'anual' ? String(ano) : `${ano}${chave.slice(4)}`;
}
// meses: [{ estabelecimento_id, mes, iem, status, metodologia, parametros_versao }] (só meses FECHADOS). ultimoMes: último mês fechado possível.
function agregarHistorico(meses, ag, { ultimoMes, marcoZeroMes } = {}) {
  if (!AGREGACOES.includes(ag)) ag = 'mensal';
  const lojas = [...new Set(meses.map(m => m.estabelecimento_id))];
  const series = {};
  for (const id of lojas) {
    const dela = meses.filter(m => m.estabelecimento_id === id && (!marcoZeroMes || m.mes >= marcoZeroMes)).sort((a, b) => a.mes.localeCompare(b.mes));
    let pontos;
    if (ag === 'marco_zero') {
      // Acumulado desde o Marco Zero: em cada mês, média de todos os meses com IEM do Marco Zero até ele.
      const acc = [];
      pontos = dela.map(m => { if (m.iem != null) acc.push(m); const vers = [...new Set(acc.map(x => x.metodologia + '#' + x.parametros_versao))];
        return { periodo: m.mes, valor: acc.length ? r1(media(acc.map(x => x.iem))) : null, mesesComDado: acc.length, mesesNoPeriodo: dela.indexOf(m) + 1, metodologias: vers, metodologiaMista: vers.length > 1, simulado: acc.some(x => x.simulado) }; });
    } else {
      const g = {};
      for (const m of dela) (g[chavePeriodo(m.mes, ag)] ||= []).push(m);
      pontos = Object.entries(g).map(([k, arr]) => {
        const com = arr.filter(x => x.iem != null), vers = [...new Set(com.map(x => x.metodologia + '#' + x.parametros_versao))];
        const esperados = mesesDoPeriodo(k).filter(x => !ultimoMes || x <= ultimoMes).length || arr.length;
        return { periodo: k, valor: com.length ? r1(media(com.map(x => x.iem))) : null, mesesComDado: com.length, mesesNoPeriodo: esperados,
          parcial: com.length < mesesDoPeriodo(k).length, metodologias: vers, metodologiaMista: vers.length > 1,
          status: ag === 'mensal' ? arr[0].status : null, simulado: arr.some(x => x.simulado) };
      });
    }
    // Comparação com o período equivalente do ano anterior (mesma duração e sazonalidade).
    for (const p of pontos) {
      const ek = equivalente(p.periodo, ag), e = ek && pontos.find(x => x.periodo === ek);
      if (!ek) continue;
      if (!e || e.valor == null || p.valor == null) { p.equivalente = { periodo: ek, valor: e?.valor ?? null, comparavel: false, motivo: 'sem dado no período equivalente' }; continue; }
      const mesmaMet = p.metodologias.length === 1 && e.metodologias.length === 1 && p.metodologias[0] === e.metodologias[0];
      const coberturaIgual = p.mesesComDado === e.mesesComDado;
      p.equivalente = { periodo: ek, valor: e.valor, variacao: r1(p.valor - e.valor), comparavel: mesmaMet && coberturaIgual,
        motivo: !mesmaMet ? 'metodologia ou parâmetros diferentes' : !coberturaIgual ? 'quantidade de meses com dado diferente' : null };
    }
    series[id] = pontos;
  }
  // Marcadores de mudança de metodologia (versão de parâmetros ou identificação da metodologia), na ordem dos meses.
  const ordem = [...meses].filter(m => m.iem != null).sort((a, b) => a.mes.localeCompare(b.mes));
  const mudancas = []; let anterior = null;
  for (const m of ordem) { const v = m.metodologia + '#' + m.parametros_versao; if (anterior && v !== anterior && !mudancas.some(x => x.mes === m.mes)) mudancas.push({ mes: m.mes, periodo: chavePeriodo(m.mes, ag), de: anterior, para: v }); anterior = v; }
  return { agregacao: ag, series, mudancasMetodologia: mudancas };
}

// ---------- Marco Zero: inicial, anterior, atual, meta e evolução acumulada ----------
// Por participante e módulo: inicial = primeira diagnóstica; anterior = penúltima prova válida posterior; atual = a mais recente.
function marcoZeroIndividual(provas, Pin) {
  const P = mesclar(Pin);
  const validas = (provas || []).filter(p => p.status === 'finalizada' && !p.pendente_revisao && p.nota != null).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  const mods = {};
  for (const p of validas) {
    if (!mods[p.modulo]) { if (p.tipo === 'diagnostica') mods[p.modulo] = { modulo: p.modulo, inicial: p.nota, dataInicial: p.data, seq: [] }; continue; }
    mods[p.modulo].seq.push(p);
  }
  return Object.values(mods).map(m => {
    const atual = m.seq.at(-1), ant = m.seq.length > 1 ? m.seq.at(-2) : null;
    const ev = atual ? evolucaoModulo(m.inicial, atual.nota, P) : null;
    return { modulo: m.modulo, inicial: m.inicial, dataInicial: m.dataInicial, anterior: ant ? ant.nota : null, atual: atual ? atual.nota : null, dataAtual: atual?.data || null,
      meta: P.metaConhecimento, acumulada: atual ? r1(atual.nota - m.inicial) : null, ganhoNormalizado: ev ? ev.ganho : null, atingiuMeta: atual ? atual.nota >= P.metaConhecimento : m.inicial >= P.metaConhecimento };
  });
}
// Agregado de um grupo (loja ou consolidado): médias por módulo entre quem tem o dado; suprimido abaixo do mínimo de privacidade.
function marcoZeroGrupo(individuais, Pin, { privado = true } = {}) {
  const P = mesclar(Pin), mods = {};
  for (const lista of individuais) for (const m of lista) (mods[m.modulo] ||= []).push(m);
  const pessoas = individuais.filter(l => l.length).length;
  const suprimido = privado && pessoas < P.privacidadeMinimo;
  const modulos = suprimido ? [] : Object.entries(mods).map(([modulo, arr]) => {
    const com = arr.filter(x => x.atual != null), ant = arr.filter(x => x.anterior != null);
    return { modulo, n: arr.length, nComAtual: com.length, inicial: r1(media(arr.map(x => x.inicial))), anterior: ant.length ? r1(media(ant.map(x => x.anterior))) : null,
      atual: com.length ? r1(media(com.map(x => x.atual))) : null, meta: P.metaConhecimento,
      acumulada: com.length ? r1(media(com.map(x => x.acumulada))) : null, ganhoNormalizado: com.length ? r1(media(com.map(x => x.ganhoNormalizado))) : null,
      naMeta: r1(100 * arr.filter(x => x.atingiuMeta).length / arr.length) };
  }).sort((a, b) => a.modulo.localeCompare(b.modulo));
  return { pessoas, suprimido, aviso: suprimido ? `Menos de ${P.privacidadeMinimo} pessoas com Marco Zero: dados ocultos para preservar a privacidade.` : null, modulos };
}

// ---------- Privacidade dos painéis coletivos ----------
// Grupos menores que o mínimo não mostram indicadores (evita identificação indireta); só conquistas coletivas e progresso de missões.
function protegerColetivo(loja, Pin) {
  const P = mesclar(Pin), idx = loja.idx;
  const pequeno = idx.elegiveis < P.privacidadeMinimo;
  return {
    id: loja.id, nome: loja.nome, cor: loja.cor, suprimido: pequeno,
    aviso: pequeno ? 'Equipe pequena: indicadores detalhados ocultos para preservar a privacidade. Exibidas apenas conquistas coletivas.' : null,
    iem: pequeno ? null : idx.iem, status: pequeno ? null : idx.status, faixa: pequeno ? null : idx.faixa,
    indicadores: pequeno ? null : Object.fromEntries(Object.entries(idx.indicadores).map(([k, i]) => [k, { nome: i.nome, media: i.media, cobertura: i.cobertura }])),
    missoes: loja.missoes.map(m => ({ codigo: m.codigo, nome: m.nome, concluida: m.concluida, valor: pequeno ? null : m.valor, meta: m.meta, unidade: m.unidade })),
    conquistas: loja.conquistas || [],
  };
}

module.exports = { INDICADORES, PARAMETROS_PADRAO, PONTOS_ROTULO, MISSOES, MISSOES_MUNDIAIS, MEDALHAS, RECONHECIMENTOS, LEMA, mesclar, validarParametros, evolucaoModulo, paresEvolucao,
  indicadoresParticipante, situacaoCompeticao, indiceLoja, padronizarPorFuncao, agregarHistorico, chavePeriodo, marcoZeroIndividual, marcoZeroGrupo, AGREGACOES, faixaLoja, nivelIndividual, missoesLoja, missaoMundial, reconhecimentos, medalhasParticipante, protegerColetivo };
