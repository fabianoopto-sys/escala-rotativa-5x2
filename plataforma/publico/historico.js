'use strict';
// BETA 0.3 — histórico funcional (linha do tempo), histórico do IEM (gráfico SVG), evolução desde o Marco Zero e fechamentos mensais.
// Gráficos: uma escala (IEM 0–100), linhas de 2 px, marcadores ≥ 8 px, lacunas nunca preenchidas, legenda + rótulos diretos,
// meta institucional em linha tracejada dourada com rótulo de texto, cursor com dica (valores via textContent) e tabela equivalente.
const COR_CONSOLIDADO = '#5f5849';
const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, ...filhos) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v);
  for (const f of filhos.flat()) if (f != null) el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return el;
}
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
// Rótulo legível do período: 2026-03 → mar/2026 • 2026-T1 → 1º tri/2026 • 2026-S2 → 2º sem/2026.
function rotuloPeriodo(p) {
  let r;
  if ((r = /^(\d{4})-(\d{2})$/.exec(p))) return `${MESES[Number(r[2]) - 1]}/${r[1]}`;
  if ((r = /^(\d{4})-T(\d)$/.exec(p))) return `${r[2]}º tri/${r[1]}`;
  if ((r = /^(\d{4})-S(\d)$/.exec(p))) return `${r[2]}º sem/${r[1]}`;
  return p;
}
const AGREGACOES_UI = [['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['semestral', 'Semestral'], ['anual', 'Anual'], ['marco_zero', 'Desde o Marco Zero']];
const corSerie = l => l.id === 'mundial' ? COR_CONSOLIDADO : (l.cor || COR_MUNDIAL);

// ---------- Gráfico de linhas (SVG) ----------
function graficoLinhas(dados) {
  const lojas = dados.lojas.filter(l => (dados.series[l.id] || []).length);
  const periodos = [...new Set(lojas.flatMap(l => dados.series[l.id].map(p => p.periodo)))].sort();
  const caixa = h('div', { class: 'grafico-hist' });
  if (!periodos.length) { caixa.append(h('p', { class: 'detalhe' }, 'Nenhum mês fechado ainda. O primeiro fechamento acontece automaticamente após o fim do primeiro mês com avaliações.')); return caixa; }
  const dica = h('div', { class: 'grafico-dica', role: 'status', 'aria-live': 'polite', hidden: true });
  const valorEm = (l, i) => dados.series[l.id].find(p => p.periodo === periodos[i]) || null;
  let indice = null, desenhar;
  const mostrar = (i, x, w) => {
    indice = i;
    if (i == null) { dica.hidden = true; desenhar(); return; }
    trocar(dica, h('strong', {}, rotuloPeriodo(periodos[i])), ...lojas.map(l => { const p = valorEm(l, i);
      return h('div', { class: 'dica-linha' }, h('span', { class: 'dica-cor', style: `background:${corSerie(l)}` }), h('span', { class: 'dica-valor' }, p?.valor == null ? 'sem dado' : fmt(p.valor)), ` ${l.nome}`,
        p && p.mesesNoPeriodo > 1 ? h('span', { class: 'detalhe' }, ` • ${p.mesesComDado}/${p.mesesNoPeriodo} meses com dado`) : null, p?.simulado ? h('span', { class: 'detalhe' }, ' • simulado') : null,
        p?.metodologiaMista ? h('span', { class: 'detalhe' }, ' • metodologias diferentes') : null); }),
      h('div', { class: 'detalhe' }, `Meta institucional: ${dados.meta}`));
    dica.hidden = false;
    desenhar();
    const larg = dica.offsetWidth, esq = Math.min(Math.max(0, x + 12), Math.max(0, w - larg));
    dica.style.left = `${x + 12 + larg > w ? Math.max(0, x - larg - 12) : esq}px`;
  };
  const area = h('div', { class: 'grafico-area' });
  desenhar = () => {
    const W = Math.max(280, Math.round(area.clientWidth || caixa.clientWidth || 640)), estreito = W < 520;
    const H = estreito ? 220 : 280, m = { t: 16, r: estreito ? 12 : 128, b: 34, l: 34 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const x = i => m.l + (periodos.length === 1 ? iw / 2 : (i * iw) / (periodos.length - 1));
    const y = v => m.t + ih - (v / 100) * ih;
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `Histórico do IEM (${dados.agregacao}). Use a tabela abaixo para todos os valores.`, tabindex: 0, class: 'grafico-svg' });
    // Grade e eixo (recessivos).
    for (const v of [0, 25, 50, 75, 100]) s.append(svg('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: 'grade' }), svg('text', { x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'eixo' }, v));
    const passo = Math.max(1, Math.ceil(periodos.length / Math.max(2, Math.floor(iw / (estreito ? 64 : 78)))));
    // Rótulos do eixo sem sobreposição: o último só aparece se houver espaço desde o anterior.
    const minDist = estreito ? 60 : 72; let ultimoX = -1e9;
    periodos.forEach((p, i) => { const fim = i === periodos.length - 1; if (!(i % passo === 0 || fim) || x(i) - ultimoX < minDist) return;
      ultimoX = x(i); s.append(svg('text', { x: x(i), y: H - 12, 'text-anchor': fim && estreito ? 'end' : 'middle', class: 'eixo' }, rotuloPeriodo(p))); });
    // Mudança de metodologia: linha vertical pontilhada com rótulo.
    for (const mu of dados.mudancasMetodologia || []) { const i = periodos.indexOf(mu.periodo); if (i < 0) continue;
      s.append(svg('line', { x1: x(i), x2: x(i), y1: m.t, y2: m.t + ih, class: 'marca-metodologia' }), svg('text', { x: x(i) > W - m.r - 110 ? x(i) - 4 : x(i) + 4, y: m.t + 10, 'text-anchor': x(i) > W - m.r - 110 ? 'end' : 'start', class: 'eixo rotulo-metodologia' }, estreito ? 'metodologia' : 'nova metodologia')); }
    // Meta institucional (dourado, tracejada, com rótulo — não depende só da cor).
    s.append(svg('line', { x1: m.l, x2: W - m.r, y1: y(dados.meta), y2: y(dados.meta), class: 'linha-meta' }),
      svg('text', { x: estreito ? m.l + 4 : W - m.r + 6, y: y(dados.meta) + (estreito ? -6 : 4), class: 'rotulo-meta' }, `Meta ${dados.meta}`));
    if (indice != null) s.append(svg('line', { x1: x(indice), x2: x(indice), y1: m.t, y2: m.t + ih, class: 'cursor-linha' }));
    // Séries: lacunas quebram a linha (nada é interpolado).
    const finais = [];
    for (const l of lojas) {
      const cor = corSerie(l), pts = periodos.map((p, i) => ({ i, p: valorEm(l, i) }));
      let d = '', aberto = false;
      for (const { i, p } of pts) { if (p?.valor == null) { aberto = false; continue; } d += `${aberto ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`; aberto = true; }
      if (d) s.append(svg('path', { d, fill: 'none', stroke: cor, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      for (const { i, p } of pts) {
        if (p?.valor == null) continue;
        const cx = x(i), cy = y(p.valor), r = indice === i ? 5.5 : 4;
        // Consolidado: marcador quadrado (codificação secundária além da cor); simulado: marcador vazado.
        s.append(l.id === 'mundial' ? svg('rect', { x: cx - r, y: cy - r, width: 2 * r, height: 2 * r, fill: p.simulado ? '#fff' : cor, stroke: '#fff', 'stroke-width': p.simulado ? 0 : 2, class: p.simulado ? 'marcador-simulado' : null, style: p.simulado ? `stroke:${cor};stroke-width:2` : null })
          : svg('circle', { cx, cy, r, fill: p.simulado ? '#fff' : cor, stroke: p.simulado ? cor : '#fff', 'stroke-width': 2 }));
      }
      const ult = [...pts].reverse().find(q => q.p?.valor != null);
      if (ult) finais.push({ l, cor, y: y(ult.p.valor), x: x(ult.i), v: ult.p.valor });
    }
    // Rótulos diretos no fim das linhas (afastados para não colidir), apenas quando há espaço.
    if (!estreito) {
      finais.sort((a, b) => a.y - b.y);
      for (let k = 1; k < finais.length; k++) if (finais[k].y - finais[k - 1].y < 15) finais[k].y = finais[k - 1].y + 15;
      for (const f of finais) s.append(svg('text', { x: W - m.r + 6, y: f.y + 4, class: 'rotulo-serie' }, `${f.l.id === 'mundial' ? 'Mundial' : f.l.nome} ${fmt(f.v)}`));
    }
    // Camada de interação: área de toque maior que as marcas.
    const alvo = svg('rect', { x: m.l - 10, y: 0, width: iw + 20, height: H, fill: 'transparent', class: 'grafico-alvo' });
    const perto = ev => { const r = s.getBoundingClientRect(), px = (ev.clientX - r.left) * (W / r.width); let best = 0; periodos.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; }); return best; };
    alvo.addEventListener('pointermove', ev => { const i = perto(ev); if (i !== indice) mostrar(i, x(i), W); });
    alvo.addEventListener('pointerdown', ev => { const i = perto(ev); mostrar(i, x(i), W); });
    s.addEventListener('pointerleave', () => mostrar(null));
    s.addEventListener('keydown', ev => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(ev.key)) return;
      ev.preventDefault();
      if (ev.key === 'Escape') return mostrar(null);
      const i = ev.key === 'Home' ? 0 : ev.key === 'End' ? periodos.length - 1 : Math.min(periodos.length - 1, Math.max(0, (indice ?? (ev.key === 'ArrowLeft' ? periodos.length : -1)) + (ev.key === 'ArrowLeft' ? -1 : 1)));
      mostrar(i, x(i), W); s.focus();
    });
    s.append(alvo);
    trocar(area, s);
  };
  caixa.append(area, dica);
  // Redesenha na largura real do contêiner (texto legível do celular ao monitor).
  let ultimaLargura = 0;
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { const w = Math.round(area.clientWidth); if (w && w !== ultimaLargura) { ultimaLargura = w; desenhar(); } }).observe(area);
  requestAnimationFrame(desenhar);
  return caixa;
}
function legendaGrafico(dados) {
  const item = (marca, texto) => h('li', {}, marca, texto);
  return h('ul', { class: 'legenda-grafico', 'aria-label': 'Legenda' },
    dados.lojas.filter(l => (dados.series[l.id] || []).length).map(l => item(h('span', { class: `leg-marca${l.id === 'mundial' ? ' leg-quadrado' : ''}`, style: `background:${corSerie(l)}` }), l.nome)),
    item(h('span', { class: 'leg-meta' }), `Meta institucional (${dados.meta})`),
    dados.mudancasMetodologia?.length ? item(h('span', { class: 'leg-metodologia' }), 'Mudança de metodologia') : null,
    dados.simulado ? item(h('span', { class: 'leg-simulado' }), 'Mês simulado (demonstração)') : null);
}
function tabelaHistorico(dados) {
  const lojas = dados.lojas.filter(l => (dados.series[l.id] || []).length);
  const periodos = [...new Set(lojas.flatMap(l => dados.series[l.id].map(p => p.periodo)))].sort().reverse();
  const cel = (l, per) => { const p = dados.series[l.id].find(x => x.periodo === per);
    if (!p || p.valor == null) return h('span', { class: 'muted' }, p?.status === 'suprimido' ? 'oculto (equipe pequena)' : 'sem dado');
    return h('span', {}, h('strong', {}, fmt(p.valor)), p.mesesNoPeriodo > 1 ? detalhe(`${p.mesesComDado}/${p.mesesNoPeriodo} meses`) : null, p.simulado ? detalhe('simulado') : null, p.metodologiaMista ? detalhe('metodologias diferentes') : null); };
  return tabela([{ titulo: 'Período', valor: per => rotuloPeriodo(per) }, ...lojas.map(l => ({ titulo: l.id === 'mundial' ? 'Mundial' : l.nome, tipo: 'num', valor: per => cel(l, per) }))], periodos);
}
// Comparação com o período equivalente do ano anterior: sinaliza o que não é diretamente comparável.
function tabelaEquivalentes(dados) {
  const linhas = [];
  for (const l of dados.lojas) for (const p of dados.series[l.id] || []) if (p.equivalente && p.valor != null) linhas.push({ l, p });
  if (!linhas.length) return h('p', { class: 'detalhe' }, 'Ainda não há períodos equivalentes (mesmo período do ano anterior) com dados para comparar.');
  linhas.sort((a, b) => b.p.periodo.localeCompare(a.p.periodo));
  return tabela([{ titulo: 'Período', valor: x => rotuloPeriodo(x.p.periodo) }, { titulo: 'Loja', valor: x => h('span', { class: 'nome-loja' }, x.l.id === 'mundial' ? 'Mundial' : x.l.nome) },
    { titulo: 'IEM', tipo: 'num', valor: x => fmt(x.p.valor) }, { titulo: 'Equivalente', valor: x => `${rotuloPeriodo(x.p.equivalente.periodo)}: ${fmt(x.p.equivalente.valor)}` },
    { titulo: 'Variação', tipo: 'num', valor: x => x.p.equivalente.variacao == null ? '—' : `${x.p.equivalente.variacao > 0 ? '+' : ''}${fmt(x.p.equivalente.variacao)}` },
    { titulo: 'Situação', valor: x => h('div', {}, etiqueta(x.p.equivalente.comparavel ? 'Comparável' : 'Não diretamente comparável', x.p.equivalente.comparavel ? 'verde' : 'laranja'), detalhe(x.p.equivalente.motivo)) }], linhas.slice(0, 24));
}
function secaoHistoricoIem() {
  const sec = h('section', { class: 'cartao secao-historico' }, h('h2', {}, 'Histórico do IEM'));
  const sel = h('select', { 'aria-label': 'Agregação do histórico' }, opcoes(AGREGACOES_UI, 'mensal'));
  const comparar = h('input', { type: 'checkbox' });
  const gerente = EU.usuario.papel !== 'admin';
  const cont = h('div', {}, h('p', { class: 'detalhe' }, 'Carregando histórico…'));
  const carregar = async () => {
    try {
      const d = await api('GET', `/api/evolution/historico?agregacao=${sel.value}${gerente && comparar.checked ? '&comparar=1' : ''}`);
      trocar(cont,
        d.simulado ? h('div', { class: 'aviso' }, 'Demonstração: os meses anteriores ao primeiro fechamento real são SIMULADOS (marcador vazado) apenas para ilustrar os gráficos. Fora da demonstração, meses sem dados ficam vazios.') : null,
        d.provisorio ? h('p', { class: 'detalhe' }, `Parâmetros provisórios até a homologação do Marco Zero. Valores mensais congelados no fechamento; ${sel.value === 'mensal' ? 'cada ponto é um mês fechado' : 'cada ponto é a média dos meses fechados com dado no período (sem preencher lacunas)'}.`) : null,
        legendaGrafico(d), graficoLinhas(d),
        h('details', { class: 'evo-detalhes' }, h('summary', {}, 'Ver tabela de valores'), tabelaHistorico(d)),
        sel.value !== 'marco_zero' ? h('details', { class: 'evo-detalhes' }, h('summary', {}, 'Comparação com períodos equivalentes'), tabelaEquivalentes(d)) : null,
        d.mudancasMetodologia?.length ? h('p', { class: 'detalhe' }, 'Mudanças de metodologia: ', d.mudancasMetodologia.map(mu => `${rotuloPeriodo(mu.mes)} (${mu.de.replace('#', ' v')} → ${mu.para.replace('#', ' v')})`).join(' • '), '. Períodos antes e depois não são diretamente comparáveis.') : null);
    } catch (e) { trocar(cont, h('p', { class: 'detalhe' }, erroTexto(e))); }
  };
  sel.onchange = carregar; comparar.onchange = carregar;
  sec.append(h('div', { class: 'linha-acoes filtros' }, campo('Visão', sel), gerente ? h('label', {}, comparar, ' Comparar com o índice coletivo das outras lojas') : null), cont);
  carregar();
  return sec;
}

// ---------- Evolução desde o Marco Zero ----------
// Faixa 0–100 por módulo: Marco Zero (vazado), atual (cheio, cor da loja) e meta (traço dourado). Valores também em texto e tabela.
const faixaEvolucao = (m, cor) => h('div', { class: 'faixa-evolucao', role: 'img', style: `--cor-loja:${cor}`, 'aria-label': `Marco Zero ${fmt(m.inicial)}, atual ${fmt(m.atual)}, meta ${m.meta}` },
  h('span', { class: 'fe-meta', style: `left:${m.meta}%` }),
  m.atual != null ? h('span', { class: 'fe-trilha', style: `left:${Math.min(m.inicial, m.atual)}%;width:${Math.abs(m.atual - m.inicial)}%` }) : null,
  h('span', { class: 'fe-inicial', style: `left:${m.inicial}%` }), m.atual != null ? h('span', { class: 'fe-atual', style: `left:${m.atual}%` }) : null);
const sinal = v => v == null ? '—' : `${v > 0 ? '+' : ''}${fmt(v)}`;
function tabelaMarcoZero(mods, cor, individual = false) {
  return tabela([{ titulo: 'Módulo', valor: m => h('div', {}, h('strong', {}, m.modulo), faixaEvolucao(m, cor)) },
    individual ? null : { titulo: 'Pessoas', tipo: 'num', valor: m => m.n },
    { titulo: 'Marco Zero', tipo: 'num', valor: m => fmt(m.inicial) }, { titulo: 'Anterior', tipo: 'num', valor: m => fmt(m.anterior) }, { titulo: 'Atual', tipo: 'num', valor: m => fmt(m.atual) },
    { titulo: 'Meta', tipo: 'num', valor: m => m.meta }, { titulo: 'Evolução acumulada', tipo: 'num', valor: m => sinal(m.acumulada) },
    { titulo: 'Ganho normalizado', tipo: 'num', valor: m => m.ganhoNormalizado == null ? '—' : `${fmt(m.ganhoNormalizado)}%` },
    individual ? { titulo: 'Na meta', tipo: 'status', valor: m => etiqueta(m.atingiuMeta ? 'Sim' : 'Ainda não', m.atingiuMeta ? 'verde' : null) } : { titulo: 'Na meta', tipo: 'num', valor: m => `${fmt(m.naMeta)}%` }].filter(Boolean), mods);
}
function blocoIemMarco(iem, cor) {
  if (!iem) return null;
  const item = (rot, v, extra) => h('div', { class: 'mz-item' }, h('div', { class: 'kpi-rotulo' }, rot), h('strong', { class: 'nowrap' }, v), extra ? detalhe(extra) : null);
  return h('div', { class: 'mz-iem', style: `--cor-loja:${cor}` }, item('IEM inicial', fmt(iem.inicial.valor), rotuloPeriodo(iem.inicial.mes)), item('Anterior', iem.anterior ? fmt(iem.anterior.valor) : '—', iem.anterior ? rotuloPeriodo(iem.anterior.mes) : null),
    item('Atual', fmt(iem.atual.valor), rotuloPeriodo(iem.atual.mes)), item('Meta', String(iem.meta)), item('Evolução acumulada', sinal(iem.acumulada), iem.comparavel ? null : 'metodologia mudou no período'));
}
function secaoMarcoZero() {
  const sec = h('section', { class: 'cartao secao-marco-zero' }, h('h2', {}, 'Evolução desde o Marco Zero'), h('p', { class: 'detalhe' }, 'Carregando…'));
  api('GET', '/api/evolution/marco-zero').then(mz => {
    const grupo = (g, cor) => g.suprimido ? h('p', { class: 'detalhe' }, g.aviso) : g.modulos.length ? tabelaMarcoZero(g.modulos, cor) : h('p', { class: 'detalhe' }, 'Sem Marco Zero registrado.');
    trocar(sec, h('h2', {}, 'Evolução desde o Marco Zero'),
      h('p', { class: 'detalhe' }, `Marco Zero = primeira avaliação diagnóstica de cada módulo. Compara inicial, anterior, atual e meta (${mz.meta}); ganho normalizado = (atual − inicial) ÷ (100 − inicial).${mz.preliminar ? ' Resultados preliminares até a homologação do Marco Zero.' : ''}`),
      mz.consolidado ? blocoLoja({ nome: 'Mundial (consolidado)', cor: COR_MUNDIAL }, `${mz.consolidado.pessoas} pessoa(s) com Marco Zero`, grupo(mz.consolidado, COR_MUNDIAL)) : null,
      mz.lojas.map(l => blocoLoja(l, l.suprimido ? 'equipe pequena' : `${l.pessoas} pessoa(s) com Marco Zero`, blocoIemMarco(l.iem, l.cor), l.iemSuprimido ? detalhe('IEM oculto: equipe pequena (privacidade).') : null, grupo(l, l.cor))));
  }).catch(e => trocar(sec, h('h2', {}, 'Evolução desde o Marco Zero'), h('p', { class: 'detalhe' }, erroTexto(e))));
  return sec;
}

// ---------- Linha do tempo funcional (ficha do funcionário) ----------
const COR_EVENTO = { admissao: 'verde', readmissao: 'verde', transferencia: 'azul', funcao: 'azul', carreira: 'azul', desligamento: 'vermelho', afastamento: 'laranja', retorno: 'verde', elegibilidade: 'neutro', correcao: 'neutro' };
function linhaDoTempoCartao(f) {
  const sec = h('section', { class: 'cartao' }, h('h2', {}, 'Histórico funcional'), h('p', { class: 'detalhe' }, 'Carregando…'));
  const admin = EU.usuario.papel === 'admin';
  const carregar = async () => {
    const t = await api('GET', `/api/funcionarios/${f.id}/historico`);
    const item = i => h('li', { class: `lt-item lt-${COR_EVENTO[i.tipo] || 'neutro'}${i.anulado ? ' lt-anulado' : ''}` },
      h('div', { class: 'lt-data' }, h('span', { class: 'data' }, br(i.data))),
      h('div', { class: 'lt-corpo' },
        h('div', { class: 'lt-titulo' }, h('strong', {}, i.rotulo), i.anulado ? etiqueta('Anulado', 'laranja') : null, i.tipo === 'correcao' ? etiqueta('Correção', 'neutro') : null),
        [i.estabelecimento && `Loja: ${i.estabelecimento}`, i.funcao && `Função: ${i.funcao}`, i.nivel && `Nível: ${i.nivel}`, i.fim && `até ${br(i.fim)}`].filter(Boolean).length ? h('div', {}, [i.estabelecimento && `Loja: ${i.estabelecimento}`, i.funcao && `Função: ${i.funcao}`, i.nivel && `Nível: ${i.nivel}`, i.fim && `até ${br(i.fim)}`].filter(Boolean).join(' • ')) : null,
        i.justificativa ? detalhe(`Justificativa: ${i.justificativa}`) : null,
        i.anulado ? detalhe(`Anulado em ${brHora(i.anulado.em)}: ${i.anulado.justificativa}`) : null,
        detalhe(`Responsável: ${i.responsavel || '—'} • registrado em ${brHora(i.registradoEm)}`),
        admin && i.origem === 'historico' && !i.anulado && i.tipo !== 'correcao' ? h('div', { class: 'linha-acoes' }, botaoAcao('Corrigir', () => corrigir(i))) : null));
    trocar(sec, h('h2', {}, 'Histórico funcional'),
      h('p', { class: 'detalhe' }, 'Trajetória preservada: nenhuma mudança sobrescreve o passado. Resultados do Evolution são atribuídos à loja e à função vigentes na data de cada evento.'),
      h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: registrar }, 'Registrar evento')),
      h('details', { class: 'evo-detalhes' }, h('summary', {}, 'Trajetória por período'),
        tabela([{ titulo: 'Período', tipo: 'periodo', valor: s => h('span', { class: 'periodo' }, h('span', { class: 'data' }, br(s.inicio)), h('span', { class: 'muted' }, ' a '), s.fim ? h('span', { class: 'data' }, br(s.fim)) : h('span', {}, 'atual')) },
          { titulo: 'Loja', valor: s => s.estabelecimento || '—' }, { titulo: 'Função', valor: s => s.funcao || '—' }, { titulo: 'Situação', valor: s => etiqueta(s.ativo ? 'Ativo' : 'Desligado', s.ativo ? 'verde' : 'neutro') }], [...t.segmentos].reverse())),
      h('ol', { class: 'linha-tempo' }, t.itens.map(item)));
    function registrar() {
      const tipos = Object.entries(t.tipos).filter(([k]) => k !== 'correcao' && k !== 'admissao' && (admin || ['funcao', 'carreira'].includes(k)));
      const tipo = h('select', {}, opcoes(tipos, tipos[0][0]));
      const vig = h('input', { type: 'date', value: new Date().toISOString().slice(0, 10) });
      const loja = h('select', {}, opcoes(ESTRUTURA.estabelecimentos.map(l => [l.id, l.nome]), ''));
      const funcao = h('select', {}, opcoes(ESTRUTURA.funcoes.map(x => [x.id, x.nome]), f.funcao_id));
      const nivel = h('select', {}, opcoes([['junior', 'Júnior'], ['pleno', 'Pleno'], ['senior', 'Sênior']], 'pleno'));
      const just = h('textarea', { placeholder: 'Justificativa (obrigatória)' });
      const cLoja = campo('Loja', loja), cFuncao = campo('Função', funcao), cNivel = campo('Nível de carreira', nivel);
      const ajustar = () => { const v = tipo.value; cLoja.hidden = !['transferencia', 'readmissao'].includes(v); cFuncao.hidden = !['funcao', 'readmissao'].includes(v); cNivel.hidden = v !== 'carreira'; };
      tipo.onchange = ajustar; ajustar();
      const d = dialogo(`Registrar evento — ${f.nome}`, h('div', {}, h('div', { class: 'duas-colunas' }, campo('Evento', tipo), campo('Vigência', vig)), cLoja, cFuncao, cNivel, campo('Justificativa', just),
        h('p', { class: 'detalhe' }, 'Eventos datados em temporada encerrada ou mês já fechado não alteram os resultados congelados.')),
        [h('button', { class: 'primario', onclick: async () => { try {
          const r = await api('POST', `/api/funcionarios/${f.id}/historico`, { tipo: tipo.value, vigencia: vig.value, estabelecimento_id: loja.value || null, funcao_id: funcao.value || null, nivel_carreira: nivel.value, justificativa: just.value });
          toast(['Evento registrado.', ...(r.avisos || [])].join(' ')); d.close(); recarregar();
        } catch (e) { toast(erroTexto(e)); } } }, 'Registrar')]);
    }
    function corrigir(i) {
      const just = h('textarea', { placeholder: 'Motivo da correção (obrigatório)' });
      const d = dialogo('Correção administrativa', h('div', {}, h('p', {}, `Anular "${i.rotulo}" de ${br(i.data)}? O registro original permanece visível e marcado como anulado.`), campo('Justificativa', just)),
        [h('button', { class: 'primario', onclick: async () => { try { await api('POST', `/api/funcionarios/${f.id}/historico`, { tipo: 'correcao', corrige_id: i.id, justificativa: just.value }); toast('Correção registrada.'); d.close(); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Registrar correção')]);
    }
  };
  carregar().catch(e => trocar(sec, h('h2', {}, 'Histórico funcional'), h('p', { class: 'detalhe' }, erroTexto(e))));
  return sec;
}

// ---------- Fechamentos mensais (configuração) ----------
const STATUS_FECH = { ...STATUS_IEM, suprimido: ['Oculto', 'neutro'] };
function secaoFechamentos() {
  const sec = h('section', { class: 'cartao' }, h('h2', {}, 'Fechamentos mensais do IEM'), h('p', { class: 'detalhe' }, 'Carregando…'));
  const carregar = async () => {
    const fs = await api('GET', '/api/evolution/fechamentos');
    const mes = h('input', { type: 'month', 'aria-label': 'Mês a fechar' });
    trocar(sec, h('h2', {}, 'Fechamentos mensais do IEM'),
      h('p', { class: 'detalhe' }, 'O agendador fecha automaticamente cada mês encerrado (um registro por loja e mês, sem duplicidade). O fechamento grava participantes, avaliações, denominadores, indicadores, pesos, cobertura, confiabilidade e versão da metodologia, e não pode ser alterado — apenas conferido.'),
      h('div', { class: 'linha-acoes filtros' }, campo('Mês', mes),
        h('button', { type: 'button', onclick: async () => { if (!mes.value) return toast('Escolha o mês.'); try { const r = await api('POST', '/api/evolution/fechamentos', { mes: mes.value }); toast(r.jaFechado ? 'Mês já fechado: nada foi alterado.' : `Mês fechado (${r.criados} loja(s)).`); carregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Fechar mês'),
        h('button', { type: 'button', onclick: async () => { try { const r = await api('POST', '/api/evolution/fechamentos', {}); toast(r.meses.length ? `Fechados: ${r.meses.join(', ')}.` : 'Nenhum mês pendente.'); carregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Fechar pendentes')),
      ...(() => { const cols = [{ titulo: 'Mês', valor: m => rotuloPeriodo(m.mes) }, { titulo: 'Loja', valor: m => h('span', { class: 'nome-loja nowrap' }, escudo({ nome: m.loja, cor: m.cor }, 'escudo-p'), m.loja) },
        { titulo: 'IEM', tipo: 'num', valor: m => fmt(m.iem) }, { titulo: 'Status', valor: m => etiqueta(...(STATUS_FECH[m.status] || [m.status, 'neutro'])) },
        { titulo: 'Elegíveis', tipo: 'num', valor: m => `${m.elegiveis} de ${m.participantes}` }, { titulo: 'Avaliações', tipo: 'num', valor: m => m.avaliacoes },
        { titulo: 'Cobertura', tipo: 'num', valor: m => m.cobertura == null ? '—' : `${fmt(m.cobertura)}%` }, { titulo: 'Metodologia', valor: m => h('span', { class: 'nowrap' }, `${m.metodologia} v${m.parametros_versao}`) },
        { titulo: 'Origem', valor: m => m.resultado?.simulado ? etiqueta('Simulado (demo)', 'laranja') : m.origem },
        { titulo: 'Conferência', valor: m => m.conferido_em ? h('div', {}, etiqueta('Conferido', 'verde'), detalhe(`${m.conferido_por_nome || '—'} • ${brHora(m.conferido_em)}${m.observacao ? ' • ' + m.observacao : ''}`))
          : botaoAcao('Conferir', () => { const obs = h('textarea', { placeholder: 'Observação da conferência (opcional)' }); const d = dialogo(`Conferir ${rotuloPeriodo(m.mes)} — ${m.loja}`, h('div', {}, h('p', {}, `IEM ${fmt(m.iem)} • ${m.elegiveis} elegíveis • ${m.avaliacoes} avaliações • cobertura ${m.cobertura == null ? '—' : fmt(m.cobertura) + '%'}.`), campo('Observação', obs)),
            [h('button', { class: 'primario', onclick: async () => { try { await api('POST', `/api/evolution/fechamentos/${m.id}/conferir`, { observacao: obs.value }); toast('Conferência registrada.'); d.close(); carregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Registrar conferência')]); }) }];
        // Últimos três meses à vista; o restante em seção recolhível.
        const meses = [...new Set(fs.map(m => m.mes))], recentes = new Set(meses.slice(0, 3));
        const antigos = fs.filter(m => !recentes.has(m.mes));
        return [fs.length ? tabela(cols, fs.filter(m => recentes.has(m.mes))) : h('p', { class: 'detalhe' }, 'Nenhum mês fechado ainda.'),
          antigos.length ? h('details', { class: 'evo-detalhes' }, h('summary', {}, `Meses anteriores (${antigos.length} registros)`), tabela(cols, antigos)) : null]; })());
  };
  carregar().catch(e => trocar(sec, h('h2', {}, 'Fechamentos mensais do IEM'), h('p', { class: 'detalhe' }, erroTexto(e))));
  return sec;
}

// ---------- Integração com as telas existentes ----------
const telaEvolutionBase = TELAS.evolution, telaConfigBase = TELAS.evolution_config;
TELAS.evolution = async function () { return [...await telaEvolutionBase(), secaoHistoricoIem(), secaoMarcoZero()]; };
TELAS.evolution_config = async function () { const base = await telaConfigBase(); return [...base.slice(0, 2), secaoFechamentos(), ...base.slice(2)]; };
const evolutionIndividualBase = evolutionIndividual;
// Passaporte e ficha: inclui a evolução individual desde o Marco Zero.
evolutionIndividual = function (ev) {
  const el = evolutionIndividualBase(ev);
  if (ev.marcoZero?.length) el.append(h('h3', {}, 'Evolução desde o Marco Zero'), h('p', { class: 'detalhe' }, 'Marco Zero (vazado), resultado atual (cheio) e meta (traço dourado) por módulo.'), tabelaMarcoZero(ev.marcoZero, ev.loja?.cor || COR_MUNDIAL, true));
  return el;
};
