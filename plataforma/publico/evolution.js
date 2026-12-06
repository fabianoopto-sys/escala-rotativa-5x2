'use strict';
// Mundial Evolution — telas e componentes visuais (anel, barra, medalha, troféu, Missão Mundial). Usa os auxiliares de comum.js e app.js.
// Intensidade alta aqui, no passaporte e no painel coletivo; moderada no Painel; nenhuma em Férias, Ponto e Sistema.
const fmt = v => v == null ? '—' : String(Math.round(v * 10) / 10).replace('.', ',');
const mil = n => Number(n || 0).toLocaleString('pt-BR');
const STATUS_IEM = { oficial: ['Oficial', 'verde'], preliminar: ['Preliminar (Marco Zero)', 'azul'], nao_classificavel: ['Não classificável (provisório)', 'laranja'], sem_dados: ['Sem dados', 'neutro'], sem_participantes: ['Sem participantes', 'neutro'] };
const iniciais = nome => nome.replace(/\b(da|do|de|em|e|no|na)\b/gi, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
// Evidência com códigos de certificado protegidos contra quebra de linha.
const evidencia = t => String(t || '').split(/(AM-\d{4}-\d{6})/).map(x => /^AM-\d{4}-\d{6}$/.test(x) ? h('span', { class: 'codigo' }, x) : x);
const par = (rot, val) => [h('dt', {}, rot), h('dd', {}, val)];
const lojaDe = (lojas, id) => (lojas || []).find(l => l.id === id) || lojaPorId(id) || { nome: '—', cor: COR_MUNDIAL };

function anel(valor, { cor, rotulo, tamanho = 'm', sufixo = '' } = {}) {
  const pct = valor == null ? 0 : Math.max(0, Math.min(100, valor));
  return h('div', { class: `anel anel-${tamanho}${valor == null ? ' anel-vazio' : ''}`, style: `--pct:${pct};--cor-anel:${cor || COR_MUNDIAL}`, role: 'img', 'aria-label': `${rotulo || ''}: ${valor == null ? 'sem dados' : fmt(valor) + sufixo}` },
    h('div', { class: 'anel-centro' }, h('strong', {}, valor == null ? '—' : fmt(valor) + sufixo), rotulo ? h('small', {}, rotulo) : null));
}
const barraProgresso = (pct, cor) => h('div', { class: 'barra-progresso', role: 'progressbar', 'aria-valuenow': Math.round(pct || 0), 'aria-valuemin': 0, 'aria-valuemax': 100 },
  h('span', { style: `width:${Math.max(0, Math.min(100, pct || 0))}%;${cor ? `background:${cor}` : ''}` }));
// ---------- Componentes vetoriais (escudos, medalhas, níveis, troféus) ----------
const S = PM.svg;
// Ícone próprio de cada medalha (identidade) — o nome escrito sempre acompanha.
const ICONE_MEDALHA = { guardiao_historia: 'academia', mestre_atendimento: 'estrela', especialista_optico: 'competencias', especialista_joias: 'competencias', mestre_tempo: 'ferias',
  especialista_home: 'competencias', aprendiz_continuo: 'treinamentos', multiplicador: 'equipes', superacao: 'relatorios', missao_cumprida: 'lideranca', excelencia_coletiva: 'evolution', embaixador_mundial: 'escudo', autoconhecimento: 'espelho' };
const caminhoIcone = nome => { const i = PM.icone(nome); return i.firstChild.getAttribute('d'); };
function discoMedalha(codigo, conquistada) {
  return S('svg', { viewBox: '0 0 64 70', class: `medalha-svg${conquistada ? '' : ' bloqueada'}`, 'aria-hidden': 'true', focusable: 'false' },
    S('path', { d: 'M18 2h11l7 22H25z', class: 'fita fita-a' }), S('path', { d: 'M46 2H35l-7 22h11z', class: 'fita fita-b' }),
    S('circle', { cx: 32, cy: 44, r: 22, class: 'disco-borda' }), S('circle', { cx: 32, cy: 44, r: 18, class: 'disco' }), S('circle', { cx: 32, cy: 44, r: 15, class: 'disco-anel' }),
    S('g', { transform: 'translate(22 34) scale(.84)' }, S('path', { d: caminhoIcone(ICONE_MEDALHA[codigo] || 'estrela'), class: 'disco-icone' })));
}
// Insígnia do nível individual (hexágono; uma marca por degrau). Níveis de evolução ≠ Júnior/Pleno/Sênior.
const DEGRAU = { bronze: 1, prata: 2, ouro: 3, platina: 4, diamante: 5, excelencia: 6 };
function insigniaNivel(codigo, tamanho = 64) {
  const n = DEGRAU[codigo] || 1;
  return S('svg', { viewBox: '0 0 64 64', width: tamanho, height: tamanho, class: `insignia insignia-${codigo}`, 'aria-hidden': 'true', focusable: 'false' },
    S('path', { d: 'M32 2 58 17v30L32 62 6 47V17z', class: 'ins-campo' }), S('path', { d: 'M32 8 53 20v24L32 56 11 44V20z', class: 'ins-borda' }),
    codigo === 'excelencia' ? S('path', { d: 'M32 18l4.2 8.6 9.4 1.4-6.8 6.6 1.6 9.4L32 39.6 23.6 44l1.6-9.4-6.8-6.6 9.4-1.4z', class: 'ins-marca' })
      : Array.from({ length: n }, (_, i) => S('circle', { cx: 32 + (i - (n - 1) / 2) * 7, cy: 32, r: 2.6, class: 'ins-marca' })));
}
const trofeuSvg = (ativo, classe = '') => S('svg', { viewBox: '0 0 48 52', class: `trofeu-svg ${classe}${ativo ? ' ativo' : ''}`, 'aria-hidden': 'true', focusable: 'false' },
  S('path', { d: 'M13 4h22v12a11 11 0 0 1-22 0z', class: 'taca' }), S('path', { d: 'M13 8H6v4a7 7 0 0 0 7 7M35 8h7v4a7 7 0 0 1-7 7', class: 'alca' }),
  S('path', { d: 'M21 27h6v9h-6z', class: 'haste' }), S('path', { d: 'M14 44h20v6H14zM17 36h14v8H17z', class: 'base' }), S('path', { d: 'M24 9l1.6 3.3 3.6.5-2.6 2.5.6 3.6L24 17.2l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z', class: 'brilho-estrela' }));
const nomeEquipe = l => `Equipe ${l.nome}`;
function medalha(m) {
  return h('div', { class: `medalha ${m.conquistada ? 'conquistada' : 'bloqueada'}` },
    discoMedalha(m.codigo, m.conquistada), h('div', { class: 'medalha-nome' }, m.nome), h('div', { class: 'detalhe' }, m.criterio),
    m.conquistada ? etiqueta('Conquistada', 'verde') : h('div', { class: 'medalha-progresso' }, barraProgresso(m.progresso), h('span', { class: 'detalhe' }, `Bloqueada • ${fmt(m.progresso)}%`)));
}
function heroEvolution(titulo, sub) {
  return h('header', { class: 'hero-evo' }, h('div', { class: 'hero-texto' }, h('div', { class: 'hero-marca' }, 'Mundial Evolution'), h('h1', {}, titulo), sub ? h('p', {}, sub) : null),
    h('ul', { class: 'filosofia', 'aria-label': 'Nossa filosofia' }, ['Eu evoluo.', 'Minha equipe evolui.', 'A Mundial evolui.'].map(t => h('li', {}, t))));
}

// ---------- Blocos ----------
const cartaoLojaMini = l => h('div', { class: 'evo-loja-mini', style: `--cor-loja:${l.cor}` }, anel(l.idx.iem, { cor: l.cor, rotulo: 'IEM', tamanho: 'p' }),
  h('div', {}, h('div', { class: 'nome-loja' }, escudo(l, 'escudo-p'), l.nome), etiqueta(...STATUS_IEM[l.idx.status]), h('div', { class: 'detalhe' }, `${l.idx.elegiveis} participante(s) • cobertura ${fmt(l.idx.coberturaMedia)}%`)));
function evolutionResumo(evo) {
  return h('section', { class: 'cartao evo-resumo' }, h('div', { class: 'evo-cabeca' }, h('h2', {}, 'Mundial Evolution'), evo.temporada ? etiqueta(evo.temporada.nome) : null, evo.parametros.provisorio ? etiqueta('Parâmetros provisórios', 'azul') : null),
    h('div', { class: 'evo-lojas' }, evo.lojas.map(cartaoLojaMini), (evo.comparativo || []).map(l => h('div', { class: 'evo-loja-mini', style: `--cor-loja:${l.cor}` }, anel(l.iem, { cor: l.cor, rotulo: 'IEM', tamanho: 'p' }), h('div', {}, h('div', { class: 'nome-loja' }, escudo(l, 'escudo-p'), l.nome), h('div', { class: 'detalhe' }, l.aviso || 'Índice coletivo (comparativo autorizado)'))))),
    h('div', { class: 'mm-faixa' }, h('strong', {}, 'MISSÃO MUNDIAL'), h('span', { class: 'nowrap' }, `Objetivos cumpridos: ${fmt(evo.missaoMundial.objetivosCumpridos)}%`), h('span', { class: 'nowrap' }, `Avanço até as metas: ${evo.missaoMundial.avancoMeta == null ? '—' : fmt(evo.missaoMundial.avancoMeta) + '%'}`)),
    h('a', { href: '#evolution' }, 'Abrir Mundial Evolution →'));
}
function cartaoLojaEvo(l) {
  const i = l.idx;
  return h('article', { class: 'cartao evo-loja', style: `--cor-loja:${l.cor}` },
    h('div', { class: 'evo-loja-cabeca' }, escudo(l, 'escudo-g'), h('div', {}, h('h3', {}, nomeEquipe(l)), h('div', { class: 'resumo' }, etiqueta(...STATUS_IEM[i.status]), i.faixa ? etiqueta(`Faixa ${i.faixa.nome}`) : null))),
    h('div', { class: 'evo-loja-corpo' }, anel(i.iem, { cor: l.cor, rotulo: 'IEM', tamanho: 'g' }),
      h('dl', { class: 'evo-numeros' }, par('Participantes elegíveis', `${i.elegiveis} de ${i.participantes}`), par('Cobertura média', `${fmt(i.coberturaMedia)}%`), par('Confiabilidade', i.confiabilidade),
        par('Pesos com dados', `${i.pesosDisponiveis} de 100`), par('Pontos individuais', `${mil(l.pontos.individuais)} (${l.pontos.porParticipante == null ? '—' : mil(l.pontos.porParticipante)} por participante)`), par('Pontos coletivos', mil(l.pontos.coletivos)))),
    i.status === 'nao_classificavel' ? h('div', { class: 'aviso' }, 'Índice provisório: algum indicador está sem dados suficientes (cobertura abaixo do mínimo) ou faltam participantes. O peso não é redistribuído; a loja não entra na classificação.') : null,
    h('details', { class: 'evo-detalhes' }, h('summary', {}, 'Indicadores, denominadores e exclusões'),
      tabela([{ titulo: 'Indicador', valor: x => x.nome }, { titulo: 'Peso', tipo: 'num', valor: x => x.peso }, { titulo: 'Média', tipo: 'num', valor: x => fmt(x.media) },
        { titulo: 'Com dado / base', tipo: 'num', valor: x => `${x.n} / ${x.base}` }, { titulo: 'Cobertura', tipo: 'num', valor: x => x.cobertura == null ? '—' : `${fmt(x.cobertura)}%` },
        { titulo: 'Pendentes', tipo: 'num', valor: x => x.pendentes }, { titulo: 'Contribuição', tipo: 'num', valor: x => fmt(x.contribuicao) }], Object.values(i.indicadores)),
      Object.keys(i.excluidos || {}).length ? h('ul', { class: 'detalhe' }, Object.entries(i.excluidos).map(([m, n]) => h('li', {}, `${n} fora do índice — ${m}`))) : null,
      i.porFuncao ? h('p', { class: 'detalhe' }, 'Resultado por função (índice parcial com os indicadores disponíveis): ', Object.entries(i.porFuncao).map(([f, v]) => `${f} (${v.n}): ${fmt(v.indice)}`).join(' • ')) : null));
}
function comparativoIndicadores(lojas) {
  if (lojas.length < 2) return null;
  const linha = (rot, val) => h('div', { class: 'comp-linha' }, h('div', { class: 'comp-rotulo' }, rot), ...lojas.map(l => { const v = val(l); return h('div', { class: 'comp-barra' },
    h('span', { class: 'comp-loja' }, l.nome), barraProgresso(v, l.cor), h('span', { class: 'comp-valor' }, v == null ? 'sem dado' : fmt(v))); }));
  return h('div', { class: 'cartao' }, h('h2', {}, 'Comparativo proporcional entre lojas'),
    h('p', { class: 'detalhe' }, 'Médias por participante elegível: o tamanho da equipe não representa vantagem. Pontos acumulados não entram na comparação. Só há classificação entre lojas classificáveis.'),
    linha('IEM', l => l.idx.classificavel ? l.idx.iem : null), ...Object.keys(lojas[0].idx.indicadores).map(k => linha(lojas[0].idx.indicadores[k].nome, l => l.idx.indicadores[k].media)));
}
function reconhecimentosView(rs, lojas) {
  return h('div', { class: 'grade grade-trofeus' }, rs.map(r => h('div', { class: `cartao trofeu${r.vencedores.length ? ' com-vencedor' : ''}` },
    trofeuSvg(!!r.vencedores.length), h('h3', {}, r.nome), r.metrica ? h('div', { class: 'detalhe' }, r.metrica) : null,
    r.situacao === 'sem_dados_comparaveis' ? etiqueta('Sem dados comparáveis') : r.situacao === 'nao_atingido' ? etiqueta('Ainda não atingido') :
      h('div', { class: 'resumo' }, r.vencedores.map(id => { const l = lojaDe(lojas, id); return h('span', { class: 'nome-loja' }, escudo(l, 'escudo-p'), nomeEquipe(l)); }), r.situacao === 'empate' ? etiqueta('Empate técnico', 'azul') : null))));
}
function missoesLista(missoes, cor) {
  const feitas = missoes.filter(m => m.concluida).length;
  return h('div', {}, h('div', { class: 'missoes-resumo' }, h('strong', {}, `${feitas} de ${missoes.length} missões concluídas`), h('span', { class: 'detalhe' }, ` • ${missoes.length - feitas} em andamento`)),
    h('ul', { class: 'missoes' }, missoes.map(m => h('li', { class: `missao${m.concluida ? ' concluida celebra' : ''}` },
    h('div', { class: 'missao-topo' }, m.concluida ? discoMedalha('missao_cumprida', true) : null, h('strong', {}, m.nome), m.periodicidade ? h('span', { class: 'detalhe' }, m.periodicidade) : null, m.concluida ? etiqueta('Concluída', 'verde') : etiqueta('Em andamento')),
    m.valor !== undefined && m.valor !== null ? barraProgresso(m.unidade === '%' ? 100 * m.valor / Math.max(m.meta, 1) : 100 * m.valor / Math.max(m.meta, 1), cor) : null,
    h('div', { class: 'detalhe' }, m.valor == null ? (m.semParticipantes ? 'Sem participantes elegíveis' : `Meta: ${m.meta}${m.unidade === '%' ? '%' : ''}`)
      : m.unidade === '%' ? `${m.numerador ?? ''}${m.denominador != null ? ' de ' + m.denominador : ''} = ${fmt(m.valor)}% (meta ${m.meta}%)` : `Média ${fmt(m.valor)} (meta ${m.meta})${m.denominador != null ? ` • ${m.numerador} de ${m.denominador} com dado` : ''}`)))));
}
// Missão Mundial: A (objetivos cumpridos) e B (avanço em direção às metas) sempre separados e rotulados — nunca uma barra ambígua.
const indicadorDuplo = mm => h('div', { class: 'mm-duplo' },
  h('div', { class: 'mm-medida' }, anel(mm.objetivosCumpridos, { cor: COR_MUNDIAL, rotulo: 'objetivos', sufixo: '%' }), h('div', {}, h('strong', {}, 'Objetivos cumpridos'),
    detalhe(`${mm.desafios.filter(d => d.desbloqueada).length} de ${mm.desafios.length} desafios desbloqueados (todas as lojas cumpriram)`))),
  h('div', { class: 'mm-medida' }, anel(mm.avancoMeta, { cor: '#b8860b', rotulo: 'avanço', sufixo: '%' }), h('div', {}, h('strong', {}, 'Avanço em direção às metas'),
    detalhe(mm.avancoMeta == null ? 'Sem dados suficientes para medir o avanço.' : `Média do quanto cada loja já percorreu até a meta de cada desafio (limitado a 100%)${mm.avancoSemDado ? ` • ${mm.avancoSemDado} desafio(s) sem dado` : ''}`))));
function missaoMundialCompacta(mm, lojas, link = true) {
  return h('section', { class: 'missao-mundial compacta' },
    h('div', { class: 'mm-cabeca' }, h('div', { class: 'mm-escudos' }, (lojas || LOJAS()).slice(0, 4).map(l => escudo(l, 'escudo-g'))),
      h('div', { class: 'mm-textos' }, h('div', { class: 'mm-titulo' }, 'MISSÃO MUNDIAL'), h('div', { class: 'mm-lema' }, `“${mm.lema}”`)), indicadorDuplo(mm)),
    link ? h('a', { href: '#evolution', class: 'mm-link' }, 'Ver desafios cooperativos →') : null);
}
const valorMedida = x => x.valor == null ? 'sem dado' : `${fmt(x.valor)}${x.unidade}`;
function missaoMundialView(mm, lojas, historico) {
  return h('section', { class: `missao-mundial${mm.trofeuUniao?.conquistado ? ' celebra' : ''}` },
    h('div', { class: 'mm-cabeca' }, h('div', { class: 'mm-escudos' }, (lojas || LOJAS()).slice(0, 4).map(l => escudo(l, 'escudo-g'))),
      h('div', { class: 'mm-textos' }, h('div', { class: 'mm-titulo' }, 'MISSÃO MUNDIAL'), h('div', { class: 'mm-lema' }, `“${mm.lema}”`), h('div', { class: 'detalhe' }, 'Desafios cooperativos: cada conquista só é desbloqueada quando todas as lojas cumprem o critério.')),
      h('div', { class: 'mm-trofeu' }, trofeuSvg(!!mm.trofeuUniao?.conquistado, 'grande'), h('strong', {}, 'Troféu da União'), detalhe(mm.trofeuUniao?.conquistado ? 'Conquistado!' : mm.trofeuUniao?.criterio))),
    indicadorDuplo(mm),
    mm.observacao ? h('div', { class: 'aviso' }, mm.observacao) : null,
    h('ul', { class: 'mm-desafios' }, mm.desafios.map(d => h('li', { class: d.desbloqueada ? 'desbloqueada celebra' : '' },
      h('div', { class: 'mm-desafio-texto' }, h('strong', {}, d.nome), d.tema ? h('span', { class: 'detalhe' }, ` • ${d.tema}`) : null, h('div', { class: 'detalhe' }, `Critério de desbloqueio: ${d.descricao}`)),
      d.desbloqueada ? etiqueta('Conquista desbloqueada', 'verde') : etiqueta(`${d.cumpridas} de ${d.total} lojas cumpriram`),
      h('div', { class: 'mm-lojas' }, d.porLoja.map(x => { const l = lojaDe(lojas, x.estabelecimento_id);
        return h('div', { class: `mm-loja${x.cumpriu ? ' ok' : ''}`, style: `--cor-loja:${l.cor}` }, h('div', { class: 'mm-loja-topo' }, h('span', { class: 'nome-loja' }, escudo(l, 'escudo-p'), nomeEquipe(l)),
          h('span', { class: 'nowrap' }, x.cumpriu ? 'Cumpriu' : `${valorMedida(x)} de ${x.meta == null ? '—' : fmt(x.meta) + x.unidade}`)),
          x.avanco != null ? barraProgresso(x.avanco, l.cor) : null,
          h('div', { class: 'detalhe' }, x.cumpriu ? 'Meta atingida' : x.falta != null ? `Faltam ${fmt(x.falta)}${x.unidade}${x.nota ? ' • ' + x.nota : ''}` : x.nota || 'Sem dado suficiente')); }))))),
    historico?.length ? h('details', { class: 'evo-detalhes' }, h('summary', {}, 'Histórico da Missão Mundial'), h('ul', { class: 'lista-simples' }, historico.map(x => h('li', {}, h('strong', {}, x.nome || x.codigo), ` — ${x.temporada || 'sem temporada'} • `, h('span', { class: 'data' }, br(x.desbloqueada_em)))))) : null);
}
// §19 Painel coletivo: tela cheia (TV da loja) e atualização discreta a cada 5 minutos, só enquanto a tela estiver aberta e visível.
function telaCheiaColetivo() {
  document.body.classList.add('apresentacao');
  const el = document.documentElement;
  if (document.fullscreenElement) document.exitFullscreen?.(); else el.requestFullscreen?.().catch(() => {});
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.remove('apresentacao'); });
function agendarAtualizacaoColetivo() {
  clearInterval(window._timerColetivo);
  window._timerColetivo = setInterval(() => {
    if (!location.hash.startsWith('#coletivo')) { clearInterval(window._timerColetivo); return; }
    if (!document.hidden && !document.querySelector('dialog[open]')) recarregar();
  }, 5 * 60 * 1000);
}
// §18 Comparativo visual da liderança: somente indicadores POR PESSOA (a quantidade de pessoas/líderes não favorece nenhuma loja). Escala comum por indicador.
function comparativoLideranca(ls) {
  const ind = [['avaliacoes', 'Avaliações por pessoa'], ['feedbacks', 'Feedbacks por pessoa'], ['mentorias', 'Mentorias por pessoa']];
  return h('section', { class: 'cartao' }, h('h2', {}, 'Comparativo por pessoa'),
    h('p', { class: 'detalhe' }, 'Cada barra usa a mesma escala para todas as lojas do indicador. Não compõe o IEM e não é ranking de pessoas.'),
    h('div', { class: 'comp-lideranca' }, ind.map(([k, rot]) => { const max = Math.max(...ls.map(l => l.porPessoa[k] || 0)) || 1;
      return h('div', { class: 'comp-ind' }, h('h3', {}, rot), ls.map(l => h('div', { class: 'comp-barra' }, h('span', { class: 'nome-loja' }, escudo(l, 'escudo-p'), l.nome),
        h('span', { class: 'trilho' }, h('span', { style: `width:${l.porPessoa[k] == null ? 0 : Math.max(2, 100 * l.porPessoa[k] / max)}%;background:${l.cor}` })),
        h('span', { class: 'valor' }, l.porPessoa[k] == null ? '—' : fmt(l.porPessoa[k])))));
    })));
}
function galeriaCatalogo(medalhas, lojas) {
  return h('div', { class: 'galeria' }, medalhas.map(m => h('div', { class: `medalha ${m.total ? 'conquistada' : 'bloqueada'}` },
    discoMedalha(m.codigo, !!m.total), h('div', { class: 'medalha-nome' }, m.nome),
    h('div', { class: 'detalhe' }, m.total ? m.porLoja.map(x => `${lojaDe(lojas, x.estabelecimento_id).nome}: ${x.n}`).join(' • ') : 'Ainda não conquistada nesta temporada'))));
}
// Destaque da próxima conquista: a medalha aplicável ainda bloqueada com maior progresso.
function proximaConquista(ev) {
  const m = (ev.medalhas || []).filter(x => !x.conquistada && x.progresso != null).sort((a, b) => b.progresso - a.progresso)[0];
  if (!m) return null;
  return h('div', { class: 'proxima-conquista' }, discoMedalha(m.codigo, false), h('div', {}, h('div', { class: 'kpi-rotulo' }, 'Próxima conquista'), h('strong', {}, m.nome), detalhe(m.criterio),
    barraProgresso(m.progresso, COR_MUNDIAL), h('span', { class: 'detalhe' }, `${fmt(m.progresso)}% do critério`)));
}
// Passaporte: bloco individual (nível, pontos, medalhas aplicáveis, missões da loja, Missão Mundial, extrato).
function evolutionIndividual(ev) {
  const n = ev.nivel;
  return h('section', { class: 'cartao evo-individual' },
    h('div', { class: 'evo-cabeca' }, h('h2', {}, 'Mundial Evolution'), ev.temporada ? etiqueta(ev.temporada.nome) : null),
    h('div', { class: 'evo-nivel-linha' },
      h('div', { class: `nivel nivel-${n.codigo}` }, insigniaNivel(n.codigo), h('div', {}, h('div', { class: 'kpi-rotulo' }, 'Nível de evolução'), h('strong', {}, n.nome), detalhe(`Degrau ${DEGRAU[n.codigo] || 1} de 6`))),
      h('div', {}, h('div', { class: 'kpi' }, mil(n.pontos)), h('div', { class: 'kpi-rotulo' }, 'pontos acumulados'), h('div', { class: 'detalhe' }, `${mil(ev.pontosTemporada)} nesta temporada`)),
      h('div', { class: 'evo-proximo' }, n.proximo ? [h('div', { class: 'kpi-rotulo' }, `Próximo nível: ${n.proximo.nome}`), barraProgresso(n.progresso, COR_MUNDIAL), h('div', { class: 'detalhe' }, `Faltam ${mil(n.proximo.faltam)} pontos`)] : h('strong', {}, 'Nível máximo alcançado'))),
    proximaConquista(ev),
    h('div', { class: 'resumo' }, ev.participaCompeticao.conta ? etiqueta('Participa do índice entre lojas', 'verde') : etiqueta('Desenvolvimento individual')),
    ev.participaCompeticao.conta ? null : detalhe(ev.participaCompeticao.motivo),
    h('p', { class: 'detalhe' }, 'Níveis de evolução reconhecem aprendizado e conquistas. Não se confundem com a classificação Júnior/Pleno/Sênior e nunca são critério automático de remuneração, promoção ou medidas disciplinares.'),
    h('h3', {}, 'Medalhas'), h('div', { class: 'galeria' }, ev.medalhas.map(medalha)),
    ev.loja ? [h('h3', {}, `Missões da ${ev.loja.nome}`), ev.loja.aviso ? h('p', { class: 'detalhe' }, ev.loja.aviso) : null, missoesLista(ev.loja.missoes, ev.loja.cor)] : null,
    missaoMundialCompacta(ev.missaoMundial, null, false),
    h('details', { class: 'evo-detalhes' }, h('summary', {}, 'Ver os desafios cooperativos da Missão Mundial'), missaoMundialView(ev.missaoMundial)),
    h('h3', {}, 'Extrato de pontos'),
    tabela([{ titulo: 'Data', tipo: 'data', valor: x => br(x.data) }, { titulo: 'Atividade', valor: x => x.atividade }, { titulo: 'Pontos', tipo: 'num', valor: x => (x.pontos > 0 ? '+' : '') + mil(x.pontos) }, { titulo: 'Evidência', valor: x => evidencia(x.evidencia) }], ev.extrato));
}

// ---------- Telas ----------
Object.assign(TELAS, {
  async evolution() {
    const temps = await api('GET', '/api/evolution/temporadas');
    const sel = h('select', { 'aria-label': 'Temporada' }, opcoes(temps.map(t => [t.id, `${t.nome}${t.status === 'encerrada' ? ' (encerrada)' : ''}`]), (temps.find(t => t.status === 'aberta') || temps[0])?.id));
    const cont = h('div');
    const carregar = async () => {
      const evo = await api('GET', '/api/evolution/painel' + (sel.value ? `?temporada_id=${sel.value}` : ''));
      trocar(cont,
        evo.congelado ? h('div', { class: 'aviso' }, `Resultado congelado da temporada encerrada (parâmetros v${evo.parametros.versao}). Alterações posteriores não modificam este histórico.`)
          : h('div', { class: 'aviso' }, `Parâmetros ${evo.parametros.provisorio ? 'PROVISÓRIOS' : 'aprovados'} (versão ${evo.parametros.versao}) • período ${br(evo.periodo.inicio)} a ${br(evo.periodo.referencia)}${evo.parametros.marcoZeroConcluido ? '' : ' • Marco Zero em andamento: resultados preliminares.'}`),
        h('h2', {}, 'Índice de Excelência Mundial (IEM)'), h('div', { class: 'grade-lojas' }, evo.lojas.map(cartaoLojaEvo)),
        evo.comparativo?.length ? [h('h2', {}, 'Outras lojas (índice coletivo)'), h('div', { class: 'evo-lojas' }, evo.comparativo.map(l => h('div', { class: 'evo-loja-mini', style: `--cor-loja:${l.cor}` }, anel(l.iem, { cor: l.cor, rotulo: 'IEM', tamanho: 'p' }), h('div', {}, h('div', { class: 'nome-loja' }, escudo(l, 'escudo-p'), l.nome), h('div', { class: 'detalhe' }, l.aviso || 'Sem dados de pessoas'))))) ] : null,
        comparativoIndicadores(evo.lojas),
        h('h2', {}, 'Reconhecimentos entre lojas'), reconhecimentosView(evo.reconhecimentos, evo.lojas),
        h('h2', {}, 'Missões coletivas (metas proporcionais)'), h('div', { class: 'grade-lojas' }, evo.lojas.map(l => h('div', { class: 'cartao evo-loja', style: `--cor-loja:${l.cor}` }, h('h3', { class: 'nome-loja' }, escudo(l, 'escudo-p'), nomeEquipe(l)), missoesLista(l.missoes, l.cor)))),
        missaoMundialView(evo.missaoMundial, evo.lojas, evo.missaoMundialHistorico),
        h('h2', {}, 'Galeria de medalhas'), galeriaCatalogo(evo.medalhas || [], evo.lojas));
    };
    sel.onchange = carregar; await carregar();
    return [heroEvolution(consolidado() ? 'Evolução consolidada' : `Evolução — ${lojaPorId(PM.lojaAtual() || lojaFixa())?.nome || ''}`, 'Motivação, conquistas e evolução coletiva — com comparação justa entre lojas de tamanhos diferentes.'),
      h('div', { class: 'linha-acoes filtros' }, sel,
        h('button', { type: 'button', onclick: async () => { try { const r = await api('POST', '/api/evolution/sincronizar', {}); toast(`${r.novos} lançamento(s) novo(s) de pontos.`); carregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Atualizar pontuação'),
        h('a', { class: 'botao', href: PM.comLoja('/api/evolution/exportar?formato=xlsx') }, 'Exportar (Excel)'), h('a', { class: 'botao', href: '#coletivo' }, 'Painel coletivo')), cont];
  },

  async coletivo() {
    const c = await api('GET', '/api/evolution/coletivo');
    agendarAtualizacaoColetivo();
    const cartao = l => h('article', { class: 'cartao evo-loja coletivo-loja', style: `--cor-loja:${l.cor}` },
      h('div', { class: 'evo-loja-cabeca' }, escudo(l, 'escudo-g'), h('div', {}, h('h3', {}, nomeEquipe(l)), l.status ? etiqueta(...STATUS_IEM[l.status]) : null)),
      l.suprimido ? h('p', { class: 'detalhe' }, l.aviso) : h('div', { class: 'evo-loja-corpo' }, anel(l.iem, { cor: l.cor, rotulo: 'IEM', tamanho: 'g' }), l.faixa ? h('div', { class: 'faixa-loja' }, `Faixa ${l.faixa.nome}`) : null),
      h('h4', {}, 'Missões'), missoesLista(l.missoes, l.cor),
      h('div', { class: 'detalhe' }, `${l.conquistas.length} conquista(s) coletiva(s) nesta temporada`));
    return [heroEvolution('Painel coletivo', c.temporada ? `${c.temporada.nome} • ${br(c.temporada.inicio)} a ${br(c.temporada.fim)}` : 'Progresso coletivo das lojas'),
      h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: () => { document.body.classList.toggle('apresentacao'); } }, 'Modo apresentação'),
        h('button', { type: 'button', onclick: telaCheiaColetivo }, 'Tela cheia'),
        h('span', { class: 'detalhe', 'aria-live': 'polite' }, `Atualizado às ${new Date().toTimeString().slice(0, 5)} • atualiza a cada 5 min`),
        h('span', { class: 'detalhe' }, 'Somente conquistas e progresso coletivos: sem notas individuais, avaliações comportamentais, dados trabalhistas ou rankings de pessoas.')),
      h('div', { class: 'grade-lojas' }, c.lojas.map(cartao)),
      missaoMundialView(c.missaoMundial, c.lojas, c.missaoMundialHistorico), h('h2', {}, 'Reconhecimentos da temporada'), reconhecimentosView(c.reconhecimentos, c.lojas)];
  },

  async lideranca() {
    const ls = await api('GET', '/api/evolution/lideranca');
    return [tituloVisao('Painel de liderança'),
      h('div', { class: 'aviso' }, 'Indicadores do desenvolvimento conduzido por gerentes e subgerentes. Ficam separados do IEM competitivo e aparecem também por pessoa da equipe, para que a quantidade de líderes não favoreça nenhuma loja.'),
      h('div', { class: 'grade-lojas' }, ls.map(l => h('article', { class: 'cartao evo-loja', style: `--cor-loja:${l.cor}` },
        h('div', { class: 'evo-loja-cabeca' }, escudo(l, 'escudo-g'), h('div', {}, h('h3', {}, l.nome), h('div', { class: 'detalhe' }, `${l.pessoas} pessoas • ${l.lideres} líder(es) • `, h('span', { class: 'data' }, br(l.periodo.inicio)), ' a ', h('span', { class: 'data' }, br(l.periodo.fim))))),
        h('div', { class: 'evo-loja-corpo' }, anel(l.coberturaCompetencias, { cor: l.cor, rotulo: 'cobertura', sufixo: '%' }), anel(l.integracao, { cor: l.cor, rotulo: 'integração', sufixo: '%' })),
        tabela([{ titulo: 'Indicador', valor: x => x[0] }, { titulo: 'Total', tipo: 'num', valor: x => x[1] }, { titulo: 'Por pessoa', tipo: 'num', valor: x => x[2] == null ? '—' : fmt(x[2]) }], [
          ['Avaliações realizadas', l.indicadores.avaliacoes, l.porPessoa.avaliacoes], ['Feedbacks registrados', l.indicadores.feedbacks, l.porPessoa.feedbacks],
          ['Treinamentos organizados', l.indicadores.treinamentos, null], ['Planos individuais acompanhados', l.indicadores.planosAcompanhados, null],
          ['Integração (marcos realizados / devidos)', `${l.indicadores.integracaoRealizada} / ${l.indicadores.integracaoDevida}`, null],
          ['Mentorias realizadas', l.indicadores.mentorias, l.porPessoa.mentorias], ['Cooperação entre lojas', l.indicadores.cooperacaoEntreLojas, null]], null, { cartoes: 'curto' })))),
      ls.length > 1 ? comparativoLideranca(ls) : null];
  },

  async evolution_config() {
    const [par, temps, eleg, pontos, colabs, fs] = await Promise.all([api('GET', '/api/evolution/parametros'), api('GET', '/api/evolution/temporadas'), api('GET', '/api/evolution/elegibilidade'),
      api('GET', '/api/evolution/pontos'), api('GET', '/api/evolution/colaboracoes'), api('GET', '/api/funcionarios')]);
    const P = par.atual, entradas = {};
    const numero = (grupo, k, rot, v) => { const el = h('input', { type: 'number', min: 0, step: 'any', value: v, inputMode: 'decimal' }); (entradas[grupo] ||= {})[k] = el; return campo(rot, el); };
    const somaPesos = h('strong', {});
    const atualizarSoma = () => { const s = Object.values(entradas.pesos).reduce((a, el) => a + Number(el.value || 0), 0); somaPesos.textContent = `Soma dos pesos: ${fmt(s)} ${s === 100 ? '✓' : '(precisa ser 100)'}`; somaPesos.className = s === 100 ? 'ok-texto' : 'erro-texto'; };
    const pesos = h('div', { class: 'duas-colunas' }, Object.entries(par.indicadores).map(([k, nome]) => numero('pesos', k, `${nome} (%)`, P.pesos[k])));
    const pontosForm = h('div', { class: 'duas-colunas' }, Object.entries(P.pontos).map(([k, v]) => numero('pontos', k, par.rotulosPontos[k] || k, v)));
    const gerais = h('div', { class: 'duas-colunas' }, [['metaConhecimento', 'Nota que vale 100% no conhecimento'], ['limiarExcelencia', 'Limiar de manutenção de alto desempenho'], ['toleranciaManutencao', 'Tolerância de queda na manutenção'],
      ['coberturaMinima', 'Cobertura mínima por indicador (%)'], ['minimoParticipantes', 'Mínimo de participantes para classificar'], ['margemEmpate', 'Margem de empate técnico (pontos do IEM)'],
      ['participacaoMinima', 'Participação efetiva mínima (%)'], ['diasIntegracao', 'Dias de integração fora do índice'], ['privacidadeMinimo', 'Tamanho mínimo de grupo nos painéis coletivos']].map(([k, rot]) => numero('gerais', k, rot, P[k])));
    const marco = h('input', { type: 'checkbox', checked: !!P.marcoZeroConcluido }), comparativo = h('input', { type: 'checkbox', checked: !!P.gerenteVeComparativo });
    const funcs = ESTRUTURA.funcoes.map(f => [f, h('input', { type: 'checkbox', checked: P.funcoesElegiveis.includes(f.nome) })]);
    const just = h('textarea', { placeholder: 'Justificativa da alteração (obrigatória). Fica registrada com a versão, a data e o responsável.' });
    Object.values(entradas.pesos).forEach(el => { el.oninput = atualizarSoma; }); atualizarSoma();
    const salvar = async () => {
      const num = g => Object.fromEntries(Object.entries(entradas[g]).map(([k, el]) => [k, Number(el.value)]));
      try { const r = await api('PUT', '/api/evolution/parametros', { justificativa: just.value, parametros: { pesos: num('pesos'), pontos: num('pontos'), ...num('gerais'), marcoZeroConcluido: marco.checked, gerenteVeComparativo: comparativo.checked, funcoesElegiveis: funcs.filter(([, c]) => c.checked).map(([f]) => f.nome) } }); toast(`Parâmetros salvos (versão ${r.versao}).`); recarregar(); } catch (e) { toast(erroTexto(e)); }
    };
    const identidade = h('div', {}, ESTRUTURA.estabelecimentos.map(l => { const nome = h('input', { value: l.nome, 'aria-label': `Nome de ${l.nome}` }), cor = h('input', { type: 'color', value: l.cor || COR_MUNDIAL, 'aria-label': `Cor de ${l.nome}`, class: 'campo-cor' });
      return h('div', { class: 'linha-acoes' }, escudo(l), nome, cor, h('button', { type: 'button', onclick: async () => { try { await api('POST', '/api/estabelecimentos', { id: l.id, nome: nome.value, cor: cor.value, segmentos: l.segmentos }); toast('Identidade salva.'); location.reload(); } catch (e) { toast(erroTexto(e)); } } }, 'Salvar')); }));
    const novaTemp = { nome: h('input', { placeholder: 'Ex.: Temporada T1/2027' }), inicio: h('input', { type: 'date' }), fim: h('input', { type: 'date' }) };
    const nomeFunc = id => fs.find(f => f.id === id)?.nome || '—';
    return [h('h1', {}, 'Configurar Mundial Evolution'),
      h('div', { class: 'aviso' }, `Versão atual dos parâmetros: ${P.versao}${P.provisorio ? ' — PROVISÓRIOS, aguardando validação administrativa' : ''}. Toda alteração cria uma nova versão; temporadas encerradas mantêm a versão com que foram calculadas.`),
      h('section', { class: 'cartao' }, h('h2', {}, 'Identidade dos estabelecimentos'), h('p', { class: 'detalhe' }, 'Cores de identificação das lojas (não substituem as cores de alerta). O nome sempre acompanha a cor.'), identidade),
      h('section', { class: 'cartao' }, h('h2', {}, 'Pesos do IEM'), pesos, somaPesos),
      h('section', { class: 'cartao' }, h('h2', {}, 'Critérios, privacidade e elegibilidade'), gerais, h('label', {}, marco, ' Marco Zero concluído e calibrado (resultados deixam de ser preliminares)'), h('label', {}, comparativo, ' Gerentes veem o índice coletivo das outras lojas'),
        h('h3', {}, 'Funções que participam da competição entre lojas'), h('div', { class: 'duas-colunas' }, funcs.map(([f, c]) => h('label', {}, c, ' ', f.nome)))),
      h('section', { class: 'cartao' }, h('h2', {}, 'Pontuação'), pontosForm,
        h('h3', {}, 'Níveis individuais'), tabela([{ titulo: 'Nível', valor: n => n[1] }, { titulo: 'A partir de', tipo: 'num', valor: n => `${mil(n[2])} pontos` }], P.niveis)),
      h('section', { class: 'cartao' }, h('h2', {}, 'Salvar nova versão'), just, h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', type: 'button', onclick: salvar }, 'Salvar parâmetros')),
        par.historico.length ? tabela([{ titulo: 'Versão', tipo: 'num', valor: v => v.versao }, { titulo: 'Quando', valor: v => brHora(v.criado_em) }, { titulo: 'Justificativa', valor: v => v.justificativa }], par.historico) : h('p', { class: 'detalhe' }, 'Nenhuma alteração registrada: valem os parâmetros provisórios padrão (versão 0).')),
      h('section', { class: 'cartao' }, h('h2', {}, 'Temporadas'),
        tabela([{ titulo: 'Temporada', valor: t => t.nome }, { titulo: 'Início', valor: t => br(t.inicio) }, { titulo: 'Fim', valor: t => br(t.fim) }, { titulo: 'Situação', valor: t => etiqueta(t.status === 'encerrada' ? 'Encerrada (congelada)' : t.status === 'aberta' ? 'Aberta' : t.status, t.status === 'aberta' ? 'verde' : null) },
          { titulo: '', valor: t => t.status !== 'encerrada' ? botaoAcao('Encerrar', async () => { if (!confirm(`Encerrar ${t.nome}? O resultado será congelado.`)) return; try { await api('POST', `/api/evolution/temporadas/${t.id}/encerrar`, {}); toast('Temporada encerrada.'); recarregar(); } catch (e) { toast(erroTexto(e)); } }) : '' }], temps),
        h('div', { class: 'duas-colunas' }, campo('Nome', novaTemp.nome), campo('Início', novaTemp.inicio), campo('Fim', novaTemp.fim)),
        h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: async () => { try { await api('POST', '/api/evolution/temporadas', { nome: novaTemp.nome.value, inicio: novaTemp.inicio.value, fim: novaTemp.fim.value }); toast('Temporada criada.'); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Criar temporada'))),
      h('section', { class: 'cartao' }, h('h2', {}, 'Participantes e elegibilidade'), h('p', { class: 'detalhe' }, 'Alterações valem a partir de hoje ou de data futura (sem efeito retroativo) e exigem justificativa. Funcionário com várias funções conta uma vez.'),
        h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: () => alterarElegibilidade('funcao') }, 'Regra por função')),
        tabela([{ titulo: 'Funcionário', valor: p => p.nome }, { titulo: 'Loja', valor: p => lojaPorId(p.estabelecimento_id)?.nome || '—' }, { titulo: 'Funções', valor: p => p.funcoes.join(', ') },
          { titulo: 'Situação', valor: p => h('div', {}, etiqueta(p.situacao.conta ? 'No índice' : 'Fora do índice', p.situacao.conta ? 'verde' : null), p.situacao.conta ? null : detalhe(p.situacao.motivo)) },
          { titulo: 'Participação', tipo: 'num', valor: p => `${p.participacao}%` }, { titulo: '', valor: p => botaoAcao('Alterar', () => alterarElegibilidade('funcionario', p)) }], eleg.participantes),
        eleg.historico.length ? [h('h3', {}, 'Histórico'), tabela([{ titulo: 'Registrado em', valor: e => brHora(e.registrado_em) }, { titulo: 'Alvo', valor: e => `${e.alvo || '—'} (${e.alvo_tipo})` }, { titulo: 'Participa', valor: e => e.participa ? 'Sim' : 'Não' },
          { titulo: 'Início', valor: e => br(e.inicio) }, { titulo: 'Fim', valor: e => e.fim ? br(e.fim) : '—' }, { titulo: 'Justificativa', valor: e => e.justificativa }, { titulo: 'Responsável', valor: e => e.responsavel || '—' }], eleg.historico)] : null),
      h('section', { class: 'cartao' }, h('h2', {}, 'Colaborações e mentorias validadas'), formColaboracao(fs),
        tabela([{ titulo: 'Data', tipo: 'data', valor: c => br(c.data) }, { titulo: 'Tipo', valor: c => c.tipo.replace('_', ' ') }, { titulo: 'Responsável', valor: c => c.mentor }, { titulo: 'Aprendiz', valor: c => c.aprendiz || 'Equipe' },
          { titulo: 'Entre lojas', valor: c => c.entre_lojas ? etiqueta('Entre lojas', 'azul') : '—' }, { titulo: 'Descrição', valor: c => c.descricao }], colabs)),
      h('section', { class: 'cartao' }, h('h2', {}, 'Lançamentos de pontos (auditáveis)'), h('p', { class: 'detalhe' }, 'Cada conquista gera um único lançamento (sem duplicidade). Correções são feitas por estorno justificado; o lançamento original é preservado.'),
        tabela([{ titulo: 'Data', tipo: 'data', valor: x => br(x.data) }, { titulo: 'Participante', valor: x => x.nome || `Loja: ${lojaPorId(x.estabelecimento_id)?.nome || '—'}` }, { titulo: 'Atividade', valor: x => x.atividade },
          { titulo: 'Regra', valor: x => par.rotulosPontos[x.regra] || x.regra }, { titulo: 'Pontos', tipo: 'num', valor: x => (x.pontos > 0 ? '+' : '') + mil(x.pontos) }, { titulo: 'Evidência', valor: x => evidencia(x.evidencia) },
          { titulo: '', valor: x => x.pontos > 0 && !x.corrige_id && !pontos.some(y => y.corrige_id === x.id) ? botaoAcao('Estornar', async () => { const j = prompt('Justificativa do estorno (obrigatória):'); if (!j || !j.trim()) return; try { await api('POST', `/api/evolution/pontos/${x.id}/estorno`, { justificativa: j }); toast('Estorno registrado.'); recarregar(); } catch (e) { toast(erroTexto(e)); } }, { classe: 'perigo' }) : '' }], pontos))];
    function formColaboracao(lista) {
      const tipo = h('select', {}, opcoes([['mentoria', 'Mentoria'], ['treinamento_ministrado', 'Treinamento ministrado'], ['compartilhamento', 'Compartilhamento de conhecimento']], 'mentoria'));
      const mentor = h('select', {}, opcoes(lista.map(f => [f.id, `${f.nome} (${f.estabelecimento})`]), '', 'Selecione')), aprendiz = h('select', {}, opcoes(lista.map(f => [f.id, `${f.nome} (${f.estabelecimento})`]), '', 'Equipe / não se aplica'));
      const data = h('input', { type: 'date', value: new Date().toISOString().slice(0, 10) }), desc = h('input', { placeholder: 'O que foi ensinado ou compartilhado' });
      return h('div', {}, h('div', { class: 'duas-colunas' }, campo('Tipo', tipo), campo('Data', data), campo('Responsável (mentor)', mentor), campo('Aprendiz', aprendiz)), campo('Descrição (evidência)', desc),
        h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: async () => { try { await api('POST', '/api/evolution/colaboracoes', { tipo: tipo.value, mentor_id: mentor.value, aprendiz_id: aprendiz.value || null, data: data.value, descricao: desc.value }); toast('Colaboração validada.'); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Registrar e validar')));
    }
    function alterarElegibilidade(tipo, p) {
      const alvo = tipo === 'funcao' ? h('select', {}, opcoes(ESTRUTURA.funcoes.map(f => [f.id, f.nome]), '', 'Selecione a função')) : null;
      const participa = h('select', {}, opcoes([['1', 'Participa da competição'], ['0', 'Não participa (só desenvolvimento individual)']], p && !p.elegivel ? '1' : '0'));
      const hoje = new Date().toISOString().slice(0, 10), inicio = h('input', { type: 'date', value: hoje, min: hoje }), fim = h('input', { type: 'date' }), j = h('textarea', { placeholder: 'Justificativa (obrigatória)' });
      const d = dialogo(tipo === 'funcao' ? 'Regra de elegibilidade por função' : `Elegibilidade — ${p.nome}`, h('div', {}, alvo ? campo('Função', alvo) : null, campo('Situação', participa), h('div', { class: 'duas-colunas' }, campo('Início (hoje ou futuro)', inicio), campo('Encerramento (opcional)', fim)), campo('Justificativa', j)),
        [h('button', { class: 'primario', onclick: async () => { try { await api('POST', '/api/evolution/elegibilidade', { alvo_tipo: tipo, alvo_id: alvo ? alvo.value : p.id, participa: participa.value === '1', inicio: inicio.value, fim: fim.value || null, justificativa: j.value }); toast('Elegibilidade registrada.'); d.close(); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Registrar')]);
    }
  },
});
