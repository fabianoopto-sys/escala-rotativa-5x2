'use strict';
// Metodologia Mundial de Autoconhecimento — Meu Espelho Profissional (funcionário) e Desenvolvimento profissional (gestão).
// Pedagógico e reflexivo: não é diagnóstico psicológico; sem ranking; resultados individuais nunca aparecem em painéis coletivos.
const COR_AUTO = '#2a64a6', COR_ICP = '#b0782a';          // validadas (CVD/contraste) — sempre acompanhadas de texto
const SV = PM.svg;
const n1 = v => v == null ? '—' : String(Math.round(v * 10) / 10).replace('.', ',');
const ESTADO_ICP = { completo: ['Completo', 'verde'], parcial: ['Parcial', 'azul'], inconclusivo: ['Inconclusivo', 'laranja'], nao_avaliado: ['Não avaliado', 'neutro'] };
const TIPO_ESP = { alinhada: ['Percepção alinhada', 'verde'], acima: ['Aproximar confiança e competência', 'laranja'], abaixo: ['Potencial pouco reconhecido', 'azul'], insuficiente: ['Evidências insuficientes', 'neutro'] };
const FAIXA_ESP = { proxima: 'percepção próxima do desempenho', reflexao: 'oportunidade de reflexão', prioridade: 'prioridade de desenvolvimento' };
const COMP_ROT = { teorico: 'Conhecimento teórico', pratica: 'Aplicação prática', situacional: 'Julgamento situacional', lideranca: 'Observação da liderança' };
const MOMENTO_ROT = { antes_modulo: 'Antes de estudar', apos_conteudo: 'Após um conteúdo', apos_exercicio: 'Após um exercício', apos_avaliacao: 'Após uma avaliação', apos_pratica: 'Após uma atividade prática', apos_feedback: 'Após receber feedback', antes_reavaliacao: 'Antes da reavaliação' };
const PERGUNTAS_REFL = ['O que você acreditava dominar antes deste treinamento?', 'O que descobriu durante o estudo?', 'Qual comportamento precisa modificar?', 'Em qual competência deseja evoluir?', 'O que já consegue aplicar com maior segurança?', 'Qual evidência demonstra sua evolução?'];
const qsEsp = o => { const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v)); return p.toString() ? '?' + p : ''; };
const etq = (m, k) => etiqueta(...(m[k] || [k, 'neutro']));

// ---------- Questionário (autoavaliação inicial e reautoavaliação) ----------
function formAutoavaliacao(q, aoEnviar) {
  const resp = { ...(q.situacao?.rascunho || {}) };
  let salvarVez = null;
  const rascunho = () => { clearTimeout(salvarVez); salvarVez = setTimeout(() => api('PUT', '/api/meu/autoavaliacao', { respostas: resp }).catch(() => {}), 800); };
  const progresso = h('span', { class: 'nowrap', 'aria-live': 'polite' });
  const total = q.competencias.reduce((s, c) => s + c.itens.length, 0);
  const atualizar = () => { progresso.textContent = `${Object.keys(resp).length} de ${total} respondidas`; };
  const item = it => {
    const esc = q.escalas[it.dimensao], valores = [...esc.opcoes.map((o, i) => [i + 1, o]), ['sem_oportunidade', q.semOportunidade]];
    const botoes = valores.map(([v, rot]) => h('button', { type: 'button', class: 'escala-opcao', 'data-multilinha': '', 'aria-pressed': String(resp[it.id] === v), onclick: () => { resp[it.id] = v; marcar(); atualizar(); rascunho(); } }, rot));
    const marcar = () => botoes.forEach((b, i) => b.setAttribute('aria-pressed', String(resp[it.id] === valores[i][0])));
    return h('div', { class: 'cartao auto-item' }, h('div', { class: 'detalhe' }, esc.titulo), h('p', { class: 'auto-pergunta' }, it.enunciado), it.exemplo ? h('p', { class: 'detalhe' }, it.exemplo) : null,
      h('div', { class: 'escala', role: 'group', 'aria-label': it.enunciado }, botoes));
  };
  atualizar();
  return h('section', { class: 'auto-form' },
    h('div', { class: 'aviso' }, q.instrumento.orientacao),
    q.competencias.map(c => [h('h3', {}, c.nome), c.itens.map(item)]),
    h('div', { class: 'cartao' }, h('p', {}, h('strong', {}, 'Antes de enviar: '), 'depois de enviada, a autoavaliação fica registrada com a data de hoje e não pode ser alterada. Isso preserva a sua percepção original para comparar com a sua evolução.'),
      h('div', { class: 'linha-acoes' }, progresso, botaoAcao(q.situacao?.tipo === 'reautoavaliacao' ? 'Enviar reautoavaliação' : 'Enviar autoavaliação', async () => {
        const faltam = total - Object.keys(resp).length; if (faltam) return toast(`Faltam ${faltam} pergunta(s).`);
        try { clearTimeout(salvarVez); await api('POST', '/api/meu/autoavaliacao', { respostas: resp }); toast('Autoavaliação registrada. Obrigado pela sinceridade!'); aoEnviar(); } catch (e) { toast(erroTexto(e)); }
      }, { classe: 'primario' }))));
}

// ---------- Gráficos ----------
function legendaEsp() {
  const it = (cor, rot, tracejado) => h('span', { class: 'leg-item' }, h('span', { class: `leg-cor${tracejado ? ' tracejado' : ''}`, style: `--c:${cor}` }), rot);
  return h('div', { class: 'legenda-esp', role: 'list' }, it(COR_AUTO, 'Autopercepção'), it(COR_ICP, 'Competência demonstrada'), it('var(--suave)', 'Meta', true));
}
function barrasComparativas(linhas) {
  const barra = (v, cor, rot, meta) => h('div', { class: 'esp-barra' }, h('span', { class: 'esp-barra-rot' }, rot),
    h('div', { class: `esp-trilho${meta != null ? ' com-meta' : ''}`, style: meta != null ? `--meta:${meta}%` : null }, v == null ? null : h('span', { style: `width:${Math.max(1, v)}%;background:${cor}` })), h('strong', { class: 'esp-valor' }, n1(v)));
  return h('div', { class: 'esp-barras' }, linhas.map(l => h('div', { class: 'esp-linha' },
    h('div', { class: 'esp-topo' }, h('strong', {}, l.competencia), etq(TIPO_ESP, l.tipo), l.icp ? etq(ESTADO_ICP, l.icp.estado) : null),
    h('div', { class: 'esp-pares' }, barra(l.auto?.valor ?? null, COR_AUTO, 'Autopercepção', l.meta), barra(l.icp?.valor ?? null, COR_ICP, 'Demonstrada', l.meta)),
    h('div', { class: 'detalhe' }, l.diferenca != null ? `Diferença ${l.diferenca > 0 ? '+' : ''}${n1(l.diferenca)} • ${FAIXA_ESP[l.faixa]}${l.indicativo ? ' • resultado indicativo' : ''}${l.meta != null ? ` • meta ${n1(l.meta)}` : ''}`
      : l.auto?.semOportunidade && l.auto.valor == null ? 'Você indicou que ainda não teve oportunidade nesta competência (não vira zero).' : l.icp?.estado === 'inconclusivo' ? `Evidências insuficientes (${n1(l.icp.cobertura)}% do peso).` : 'Comparação indisponível nesta competência.'))));
}
function radar(linhas) {
  const ls = linhas.filter(l => l.diferenca != null).slice(0, 12);
  if (ls.length < 3) return null;
  const W = 340, c = W / 2, R = 120, ang = i => -Math.PI / 2 + 2 * Math.PI * i / ls.length;
  const pt = (i, v) => [c + Math.cos(ang(i)) * R * v / 100, c + Math.sin(ang(i)) * R * v / 100];
  const pol = (k, cor) => SV('polygon', { points: ls.map((l, i) => pt(i, k === 'auto' ? l.auto.valor : l.icp.valor).join(',')).join(' '), fill: cor, 'fill-opacity': '.12', stroke: cor, 'stroke-width': 2 });
  const curto = t => t.length > 16 ? t.slice(0, 15) + '…' : t;
  return h('figure', { class: 'esp-radar' }, SV('svg', { viewBox: `-50 -14 ${W + 100} ${W + 28}`, class: 'grafico-svg', role: 'img', 'aria-label': 'Radar: autopercepção e competência demonstrada por competência (os mesmos valores estão nas barras acima)' },
    [25, 50, 75, 100].map(v => SV('polygon', { points: ls.map((_, i) => pt(i, v).join(',')).join(' '), class: 'grade', fill: 'none' })),
    ls.map((l, i) => { const [x, y] = pt(i, 112); return [SV('line', { x1: c, y1: c, x2: pt(i, 100)[0], y2: pt(i, 100)[1], class: 'grade' }), SV('text', { x, y, class: 'eixo', 'text-anchor': x < c - 5 ? 'end' : x > c + 5 ? 'start' : 'middle', 'dominant-baseline': 'middle' }, SV('title', {}, l.competencia), curto(l.competencia))]; }),
    pol('icp', COR_ICP), pol('auto', COR_AUTO)), h('figcaption', { class: 'detalhe' }, 'Radar das competências comparáveis (escala 0–100).'));
}
function graficoHistorico(hs) {
  const pts = hs.pontos.filter(p => p.autopercepcao != null || p.icp != null);
  if (pts.length < 2) return h('p', { class: 'muted' }, 'O gráfico aparece quando houver pelo menos dois registros (sem preencher datas vazias).');
  const W = 640, H = 240, m = { l: 34, r: 12, t: 12, b: 28 };
  const t0 = Date.parse(pts[0].data), t1 = Date.parse(pts[pts.length - 1].data) || t0 + 1;
  const x = d => m.l + (W - m.l - m.r) * ((Date.parse(d) - t0) / Math.max(1, t1 - t0)), y = v => m.t + (H - m.t - m.b) * (1 - v / 100);
  const serie = (k, cor, rot) => { const s = pts.filter(p => p[k] != null); if (!s.length) return null;
    return [SV('path', { d: s.map((p, i) => `${i ? 'L' : 'M'}${x(p.data).toFixed(1)},${y(p[k]).toFixed(1)}`).join(''), fill: 'none', stroke: cor, 'stroke-width': 2 }),
      s.map(p => SV('circle', { cx: x(p.data), cy: y(p[k]), r: 4.5, fill: cor, stroke: 'var(--papel)', 'stroke-width': 2 }, SV('title', {}, `${rot}: ${n1(p[k])} em ${br(p.data)}`)))]; };
  return h('figure', { class: 'grafico-hist' }, legendaEsp(), SV('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafico-svg', role: 'img', 'aria-label': 'Evolução da autopercepção e da competência demonstrada (valores na tabela abaixo)' },
    [0, 25, 50, 75, 100].map(v => [SV('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: 'grade' }), SV('text', { x: m.l - 6, y: y(v) + 4, class: 'eixo', 'text-anchor': 'end' }, v)]),
    hs.meta != null ? SV('line', { x1: m.l, x2: W - m.r, y1: y(hs.meta), y2: y(hs.meta), stroke: 'var(--suave)', 'stroke-dasharray': '6 4', 'stroke-width': 1.5 }, SV('title', {}, `Meta média: ${n1(hs.meta)}`)) : null,
    hs.eventos.filter(e => e.data >= pts[0].data).map(e => SV('line', { x1: x(e.data), x2: x(e.data), y1: H - m.b, y2: H - m.b + 6, stroke: 'var(--suave)' }, SV('title', {}, `${e.rotulo} — ${br(e.data)}`))),
    [pts[0], pts[pts.length - 1]].map((p, i) => SV('text', { x: x(p.data), y: H - 6, class: 'eixo', 'text-anchor': i ? 'end' : 'start' }, br(p.data))),
    serie('icp', COR_ICP, 'Competência demonstrada'), serie('autopercepcao', COR_AUTO, 'Autopercepção')),
    h('details', {}, h('summary', {}, 'Ver dados do gráfico'), tabela([{ titulo: 'Data', valor: p => br(p.data) }, { titulo: 'Autopercepção', valor: p => n1(p.autopercepcao) }, { titulo: 'Competência', valor: p => n1(p.icp) }, { titulo: 'IAP', valor: p => n1(p.iap) }], hs.pontos)),
    hs.marcoZero ? h('p', { class: 'detalhe' }, `Marco Zero (primeira avaliação diagnóstica): ${br(hs.marcoZero)}. Metodologia ${hs.metodologia}.`) : null,
    hs.avisos.map(a => h('p', { class: 'detalhe' }, a)));
}

// ---------- Espelho (compartilhado entre funcionário e liderança) ----------
function espelhoView(e, hs, { modo = 'funcionario', recarregar: rec = recarregar } = {}) {
  const comp = e.linhas.filter(l => l.diferenca != null).length;
  const lista = (titulo, itens, vazio, cls) => h('div', { class: `cartao esp-destaque ${cls}` }, h('h3', {}, titulo), itens.length ? h('ul', { class: 'lista-simples' }, itens.map(i => h('li', {}, i))) : h('p', { class: 'muted' }, vazio));
  const detalheComp = l => h('details', { class: 'esp-detalhe' }, h('summary', {}, l.competencia),
    tabela([{ titulo: 'Modalidade', valor: k => COMP_ROT[k] }, { titulo: 'Resultado', valor: k => n1(l.icp?.componentes?.[k]?.valor ?? null) }, { titulo: 'Origem', valor: k => l.icp?.componentes?.[k] ? `${l.icp.componentes[k].origem} • ${br(l.icp.componentes[k].data)}` : 'Sem evidência' }], Object.keys(COMP_ROT)),
    l.auto ? h('p', { class: 'detalhe' }, `Frequência declarada ${n1(l.auto.porDimensao?.frequencia)} • domínio percebido ${n1(l.auto.porDimensao?.dominio)} • segurança declarada ${n1(l.auto.porDimensao?.confianca)} (não comparável)`) : null,
    l.icp?.faltando?.length ? h('p', { class: 'detalhe' }, `Faltam evidências de: ${l.icp.faltando.map(k => COMP_ROT[k]).join(', ')}.`) : null);
  const fbView = f => h('article', { class: 'cartao esp-feedback' }, h('div', { class: 'esp-topo' }, h('strong', {}, (e.linhas.find(l => l.competencia_id === f.competencia_id) || {}).competencia || 'Feedback'), etq(TIPO_ESP, f.tipo), h('span', { class: 'detalhe' }, `${brHora(f.registrado_em)}${f.autor ? ' • ' + f.autor : ''}`)),
    h('dl', { class: 'esp-partes' }, Object.entries({ declarou: 'O que você declarou', demonstrado: 'Resultado demonstrado', evidencias: 'Evidências', diferenca: 'Diferença observada', significado: 'Significado pedagógico', acoes: 'Ações recomendadas', prazo: 'Prazo de acompanhamento', proxima: 'Próxima avaliação' }).map(([k, r]) => [h('dt', {}, r), h('dd', {}, f.partes[k] || '—')])),
    modo === 'funcionario' ? (f.ciencia_em ? h('p', { class: 'detalhe' }, `Ciência registrada em ${brHora(f.ciencia_em)}.`) : h('div', { class: 'linha-acoes' }, botaoAcao('Registrar ciência', async () => { try { await api('POST', `/api/meu/feedbacks/${f.id}/ciencia`, {}); toast('Ciência registrada.'); rec(); } catch (x) { toast(erroTexto(x)); } }), botaoAcao('Refletir sobre este feedback', () => dialogoReflexao({ momento: 'apos_feedback', referencia: 'fb:' + f.id, competencia_id: f.competencia_id }, rec))))
      : h('div', { class: 'linha-acoes' }, f.ciencia_em ? etiqueta('Ciência do funcionário', 'verde') : etiqueta('Aguardando ciência', 'neutro'), botaoAcao('Registrar acompanhamento', () => dialogoAcompanhamento(e.funcionario.id, f, rec))));
  return [
    h('p', { class: 'detalhe' }, e.aviso),
    e.situacao.resultadosRetidos ? h('div', { class: 'aviso' }, 'Há uma reavaliação programada: registre primeiro a sua percepção atual. Os resultados mais recentes aparecem depois da reautoavaliação.') : null,
    e.avisoIndependencia ? h('div', { class: 'aviso' }, e.avisoIndependencia) : null,
    h('section', { class: 'cartao trajetoria' }, h('h2', {}, 'Visão geral'),
      h('div', { class: 'esp-kpis' },
        anel(e.icpMedio, { cor: COR_ICP, rotulo: 'Competência demonstrada (ICP)' }),
        anel(e.iap?.valor ?? null, { cor: COR_AUTO, rotulo: 'Alinhamento (IAP)' }),
        h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Competências comparáveis'), h('strong', { class: 'kpi' }, `${comp} de ${e.linhas.length}`),
          detalhe(e.iap ? (e.iap.conclusivo ? 'IAP conclusivo' : 'IAP preliminar (poucas evidências)') : 'Aguardando dados')),
        h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Próxima avaliação'), h('strong', {}, e.proximaAvaliacao ? br(e.proximaAvaliacao) : 'A definir'))),
      e.iap?.limitacoes?.length ? h('ul', { class: 'detalhe' }, e.iap.limitacoes.map(t => h('li', {}, t))) : null,
      h('p', { class: 'detalhe' }, `Pesos preliminares (v${e.parametros.versao}): teórico ${e.parametros.pesos.teorico}%, prática ${e.parametros.pesos.pratica}%, situacional ${e.parametros.pesos.situacional}%, liderança ${e.parametros.pesos.lideranca}%. A autoavaliação nunca altera a competência demonstrada.`)),
    h('div', { class: 'esp-destaques' },
      lista('Pontos fortes confirmados', e.destaques.pontosFortes, 'Ainda não há pontos fortes confirmados por evidências.', 'forte'),
      lista('Oportunidades de desenvolvimento', e.destaques.oportunidades, 'Nenhuma oportunidade identificada no momento.', 'oport'),
      lista('Potencial ainda pouco reconhecido', e.destaques.potencial, 'Nenhum caso no momento.', 'potencial'),
      lista('Evidências insuficientes', e.destaques.insuficientes, 'Todas as competências têm evidências.', 'insuf')),
    h('section', { class: 'cartao' }, h('h2', {}, 'Autopercepção × competência demonstrada'), legendaEsp(), barrasComparativas(e.linhas), radar(e.linhas),
      h('h3', {}, 'Evidências por competência'), e.linhas.map(detalheComp)),
    h('section', { class: 'cartao' }, h('h2', {}, 'Evolução'), graficoHistorico(hs),
      e.evolucao.some(v => v.situacao !== 'sem_comparacao') ? h('ul', { class: 'lista-simples' }, e.evolucao.filter(v => v.situacao !== 'sem_comparacao').map(v => h('li', {}, h('strong', {}, v.competencia), `: diferença ${v.situacao === 'reduziu' ? 'reduziu' : v.situacao === 'aumentou' ? 'aumentou' : 'se manteve'} (${n1(v.antes)} → ${n1(v.depois)})`, v.nota ? h('div', { class: 'detalhe' }, v.nota) : null)))
        : h('p', { class: 'detalhe' }, 'A comparação de evolução aparece após a reautoavaliação e a reavaliação.'),
      e.icpInicial != null ? h('p', { class: 'detalhe' }, `Competência demonstrada no início: ${n1(e.icpInicial)} • atual: ${n1(e.icpMedio)}.`) : null),
    h('section', { class: 'cartao' }, h('h2', {}, 'Feedbacks'), e.feedbacks.length ? e.feedbacks.map(fbView) : h('p', { class: 'muted' }, 'Nenhum feedback registrado ainda.'),
      modo === 'lideranca' ? h('div', { class: 'linha-acoes' }, botaoAcao('Preparar feedback', () => dialogoFeedback(e, rec), { classe: 'primario' })) : null),
    h('section', { class: 'cartao' }, h('h2', {}, 'Plano de desenvolvimento sugerido'), e.recomendacoes.length ? h('ul', { class: 'lista-simples' }, e.recomendacoes.map(r => h('li', {}, h('strong', {}, r.competencia), ' — ', etq(TIPO_ESP, r.tipo), h('div', { class: 'detalhe' }, r.acoes.join('; ') + '.'), r.observacao ? h('div', { class: 'detalhe' }, r.observacao) : null)))
      : h('p', { class: 'muted' }, 'As sugestões aparecem quando houver competências comparáveis.'), e.plano ? h('p', { class: 'detalhe' }, `Plano individual ativo${e.plano.reavaliar_em ? ` — reavaliação prevista para ${br(e.plano.reavaliar_em)}` : ''}.`) : null),
    h('section', { class: 'cartao' }, h('h2', {}, 'Reflexões'), modo === 'funcionario' ? h('div', { class: 'linha-acoes' }, botaoAcao('Registrar uma reflexão', () => dialogoReflexao({ momento: e.situacao.reauto?.pendente ? 'antes_reavaliacao' : 'apos_conteudo' }, rec))) : null,
      e.reflexoes.length ? h('ul', { class: 'lista-simples' }, e.reflexoes.map(r => h('li', {}, h('strong', {}, MOMENTO_ROT[r.momento] || r.momento), ` • ${br(r.registrado_em)} — ${r.pergunta}`, h('div', {}, r.resposta)))) : h('p', { class: 'muted' }, 'Reflexões curtas e opcionais ao longo da aprendizagem.')),
    h('section', { class: 'cartao esp-medalha' }, h('h2', {}, 'Conquista individual'), h('div', { class: 'esp-medalha-corpo' },
      typeof discoMedalha === 'function' ? discoMedalha('autoconhecimento', e.medalha.conquistada) : null,
      h('div', {}, h('strong', {}, e.medalha.nome), h('div', {}, e.medalha.conquistada ? etiqueta('Conquistada', 'verde') : `${e.medalha.progresso}% dos critérios`),
        h('ul', { class: 'lista-simples' }, e.medalha.criterios.map(c => h('li', {}, c.ok ? '✔ ' : '○ ', c.rotulo))),
        h('p', { class: 'detalhe' }, 'Reconhece participação, compromisso e evolução — nunca uma diferença pequena entre autoavaliação e nota. Não entra no cálculo do IEM.')))),
    modo === 'funcionario' ? h('section', { class: 'cartao' }, h('h2', {}, 'Pedir esclarecimento ou revisão'), (() => {
      const sel = h('select', {}, opcoes([['', 'Geral'], ...e.linhas.map(l => [l.competencia_id, l.competencia])], ''));
      const t = h('textarea', { placeholder: 'Explique o que gostaria de esclarecer ou revisar (por exemplo, uma evidência que considera insuficiente).' });
      return h('div', {}, campo('Competência', sel), t, h('div', { class: 'linha-acoes' }, botaoAcao('Enviar pedido', async () => { try { await api('POST', '/api/meu/espelho/revisao', { texto: t.value, competencia_id: sel.value || null }); toast('Pedido enviado à liderança.'); t.value = ''; } catch (x) { toast(erroTexto(x)); } })));
    })()) : null,
  ];
}
function filtrosEspelhoView(e, fr, base, extras = {}) {
  const sel = (nome, rotulo, ops) => { const s = h('select', { onchange: () => { location.hash = base + qsEsp({ ...fr, ...extras, [nome]: s.value }); } }, opcoes([['', 'Todas'], ...ops], fr[nome] || '')); return campo(rotulo, s); };
  const data = (nome, rotulo) => { const i = h('input', { type: 'date', value: fr[nome] || '', onchange: () => { location.hash = base + qsEsp({ ...fr, ...extras, [nome]: i.value }); } }); return campo(rotulo, i); };
  return h('div', { class: 'filtros-esp' }, sel('competencia_id', 'Competência', e.linhas.map(l => [l.competencia_id, l.competencia])),
    extras.escolas ? sel('escola_id', 'Escola', extras.escolas) : null, extras.cursos ? sel('curso_id', 'Curso', extras.cursos) : null, data('de', 'De'), data('ate', 'Até'));
}

function dialogoReflexao(base, aoSalvar) {
  const p = h('select', {}, opcoes(PERGUNTAS_REFL.map(q => [q, q]), PERGUNTAS_REFL[1])), t = h('textarea', { maxlength: 600, placeholder: 'Algumas linhas bastam.' });
  const d = dialogo('Reflexão rápida (opcional)', h('div', {}, h('p', { class: 'detalhe' }, `${MOMENTO_ROT[base.momento] || ''}. Reflexões são curtas, opcionais e ficam registradas no seu Espelho.`), campo('Pergunta', p), campo('Sua reflexão', t)),
    [h('button', { class: 'primario', type: 'button', onclick: async () => { try { await api('POST', '/api/meu/reflexoes', { ...base, pergunta: p.value, resposta: t.value }); toast('Reflexão registrada.'); d.close(); aoSalvar && aoSalvar(); } catch (x) { toast(erroTexto(x)); } } }, 'Registrar')]);
}
function dialogoAcompanhamento(fid, f, aoSalvar) {
  const t = h('textarea', { placeholder: 'O que foi feito no acompanhamento (fato, data, combinados).' });
  const d = dialogo('Registrar acompanhamento do plano', h('div', {}, h('p', { class: 'detalhe' }, 'Registro humano: nada é concluído automaticamente.'), t),
    [h('button', { class: 'primario', type: 'button', onclick: async () => { try { await api('POST', `/api/funcionarios/${fid}/feedbacks/${f.id}/acompanhamento`, { texto: t.value }); toast('Acompanhamento registrado.'); d.close(); aoSalvar(); } catch (x) { toast(erroTexto(x)); } } }, 'Registrar')]);
}
async function dialogoFeedback(e, aoSalvar) {
  const sel = h('select', {}, opcoes(e.linhas.map(l => [l.competencia_id, `${l.competencia} — ${(TIPO_ESP[l.tipo] || [l.tipo])[0]}`]), (e.linhas.find(l => l.tipo === 'acima' || l.tipo === 'abaixo') || e.linhas[0])?.competencia_id));
  const corpo = h('div'), prazo = h('input', { type: 'date' });
  let atual = null;
  const carregar = async () => {
    try { atual = await api('GET', `/api/funcionarios/${e.funcionario.id}/feedback/previa?competencia_id=${sel.value}`); } catch (x) { trocar(corpo, h('div', { class: 'aviso erro' }, erroTexto(x))); return; }
    prazo.value = atual.prazo;
    trocar(corpo, h('p', { class: 'detalhe' }, 'Texto gerado a partir dos dados registrados (modelo determinístico, sem IA externa). Revise e ajuste antes de registrar: depois de registrado, não pode ser alterado.'),
      Object.entries(atual.rotulos).map(([k, r]) => campo(r, h('textarea', { 'data-parte': k, rows: k === 'significado' || k === 'evidencias' ? 4 : 2 }, atual.partes[k]))), campo('Prazo de acompanhamento', prazo));
  };
  sel.onchange = carregar;
  const d = dialogo(`Feedback educativo — ${e.funcionario.nome}`, h('div', {}, campo('Competência', sel), corpo),
    [h('button', { class: 'primario', type: 'button', onclick: async () => {
      if (!atual) return;
      const partes = Object.fromEntries([...corpo.querySelectorAll('textarea[data-parte]')].map(t => [t.dataset.parte, t.value]));
      try { await api('POST', `/api/funcionarios/${e.funcionario.id}/feedbacks`, { competencia_id: sel.value, partes, prazo: prazo.value }); toast('Feedback registrado; acompanhamento agendado.'); d.close(); aoSalvar(); } catch (x) { toast(erroTexto(x)); }
    } }, 'Registrar feedback')]);
  await carregar();
  return d;
}

// ---------- Tela do funcionário ----------
TELAS.espelho = async function () {
  const fr = filtrosDaRota();
  const e = await api('GET', '/api/meu/espelho' + qsEsp(fr));
  const topo = [h('h1', {}, 'Meu Espelho Profissional'), h('p', { class: 'lema-discreto' }, 'Conhecer-se para evoluir • MISSÃO MUNDIAL — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”')];
  if (!e.situacao.ativo) return [...topo, h('div', { class: 'aviso' }, 'A autoavaliação ainda aguarda aprovação da administração. Assim que for aprovada, ela aparecerá aqui.')];
  if (!e.situacao.inicial) {
    const q = await api('GET', '/api/meu/autoavaliacao');
    return [...topo, h('section', { class: 'cartao' }, h('h2', {}, 'Autoavaliação inicial'), h('p', {}, 'Antes de começar a jornada de aprendizagem, conte como você percebe o seu trabalho hoje. Depois, as atividades e as observações mostrarão a sua competência demonstrada e você poderá comparar as duas visões.')),
      formAutoavaliacao(q, () => recarregar())];
  }
  const hs = await api('GET', '/api/meu/espelho/historico' + qsEsp({ competencia_id: fr.competencia_id }));
  const acad = await api('GET', '/api/meu/academia').catch(() => null);
  const escolas = acad ? [...new Map(acad.cursos.map(c => [c.escola_id, c.escola])).entries()] : null, cursos = acad ? acad.cursos.map(c => [c.id, c.titulo]) : null;
  const reauto = e.situacao.podeResponder && e.situacao.reauto?.pendente;
  const blocoReauto = reauto ? h('section', { class: 'cartao destaque-reauto' }, h('h2', {}, 'Reautoavaliação'), h('p', {}, 'Antes da sua reavaliação, registre como você percebe as suas competências agora. Suas respostas iniciais continuam preservadas.'),
    h('div', { class: 'linha-acoes' }, h('a', { class: 'botao primario', href: '#espelho?responder=1' }, 'Responder agora'))) : null;
  if (reauto && fr.responder) { const q = await api('GET', '/api/meu/autoavaliacao'); return [...topo, h('section', { class: 'cartao' }, h('h2', {}, 'Reautoavaliação'), h('p', {}, 'Responda pensando em como você atua hoje. Suas respostas anteriores continuam preservadas e não aparecem aqui para não influenciar.')), formAutoavaliacao(q, () => { location.hash = '#espelho'; })]; }
  return [...topo, blocoReauto, filtrosEspelhoView(e, fr, '#espelho', { escolas, cursos }), ...espelhoView(e, hs, { modo: 'funcionario' })];
};

// ---------- Gestão: painel de desenvolvimento e espelho do funcionário ----------
TELAS.desenvolvimento = async function () {
  const fr = filtrosDaRota();
  if (fr.funcionario) {
    const [e, hs, escolas] = await Promise.all([api('GET', `/api/funcionarios/${fr.funcionario}/espelho` + qsEsp({ ...fr, funcionario: null })), api('GET', `/api/funcionarios/${fr.funcionario}/espelho/historico` + qsEsp({ competencia_id: fr.competencia_id })), api('GET', '/api/academia/escolas').catch(() => [])]);
    return [h('a', { href: '#desenvolvimento' }, '← Desenvolvimento profissional'), h('h1', {}, `Espelho profissional — ${e.funcionario.nome}`),
      h('p', { class: 'detalhe' }, 'Informação individual protegida: acesso restrito ao próprio funcionário, à liderança autorizada e à administração. Consultas ficam registradas na auditoria.'),
      filtrosEspelhoView(e, fr, '#desenvolvimento', { funcionario: fr.funcionario, escolas: escolas.map(s => [s.id, s.nome]) }), ...espelhoView(e, hs, { modo: 'lideranca' })];
  }
  const [p, comp] = await Promise.all([api('GET', '/api/desenvolvimento/painel' + qsEsp(fr)), api('GET', '/api/competencias')]);
  const sel = (nome, rotulo, ops) => { const s = h('select', { onchange: () => { location.hash = '#desenvolvimento' + qsEsp({ ...fr, [nome]: s.value }); } }, opcoes([['', 'Todas'], ...ops], fr[nome] || '')); return campo(rotulo, s); };
  const data = (nome, rotulo) => { const i = h('input', { type: 'date', value: fr[nome] || '', onchange: () => { location.hash = '#desenvolvimento' + qsEsp({ ...fr, [nome]: i.value }); } }); return campo(rotulo, i); };
  const funcoes = (ESTRUTURA?.funcoes || []).map(f => [f.id, f.nome]);
  const c = p.cobertura;
  const blocos = [h('h1', {}, 'Desenvolvimento profissional'), h('p', { class: 'detalhe' }, p.aviso),
    h('div', { class: 'filtros-esp' }, sel('funcao_id', 'Função', funcoes), sel('competencia_id', 'Competência', comp.competencias.filter(x => x.ativo).map(x => [x.id, x.nome])), data('de', 'De'), data('ate', 'Até')),
    h('section', { class: 'cartao' }, h('h2', {}, 'Cobertura das avaliações'), h('div', { class: 'grade-atalhos' },
      [['Funcionários', c.funcionarios], ['Com autoavaliação inicial', c.comAutoavaliacaoInicial], ['Com competência demonstrada', c.comCompetenciaDemonstrada], ['Comparáveis', c.comparaveis], ['Aguardando observação da liderança', c.aguardandoObservacaoLideranca],
        ['Feedbacks no período', p.feedbacks], ['Planos ativos', p.planosAtivos], ['Reavaliações programadas', p.reavaliacoesProgramadas], ['Evidências no período', p.evidencias]]
        .map(([r, v]) => h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, r), h('strong', { class: 'kpi' }, v))))),
    h('section', { class: 'cartao' }, h('h2', {}, 'Competências com maiores diferenças de percepção (coletivo)'),
      p.grupoProtegido ? h('p', { class: 'muted' }, `Grupo com menos de ${p.parametros.minimoGrupo} pessoas comparáveis: agregados ocultos para proteger a privacidade.`) : null,
      tabela([{ titulo: 'Competência', valor: x => x.competencia }, { titulo: 'Pessoas', valor: x => x.pessoas }, { titulo: 'Diferença média (absoluta)', valor: x => x.protegido ? 'Grupo pequeno' : n1(x.diferencaMediaAbs) },
        { titulo: 'Confiança acima', valor: x => x.protegido ? '—' : x.acima }, { titulo: 'Potencial pouco reconhecido', valor: x => x.protegido ? '—' : x.abaixo }, { titulo: 'Alinhadas', valor: x => x.protegido ? '—' : x.alinhada }], p.competencias),
      p.iapGrupo != null ? h('p', { class: 'detalhe' }, `Alinhamento coletivo (IAP do grupo, diferenças absolutas): ${n1(p.iapGrupo)}.`) : null,
      p.evolucaoAutoconhecimento ? h('p', { class: 'detalhe' }, `Evolução do autoconhecimento do grupo: ${n1(p.evolucaoAutoconhecimento.inicial)} → ${n1(p.evolucaoAutoconhecimento.atual)}.`) : null),
    h('section', { class: 'cartao' }, h('h2', {}, 'Necessidades coletivas'), p.necessidadesColetivas.length ? h('ul', { class: 'lista-simples' }, p.necessidadesColetivas.map(x => h('li', {}, `${x.competencia}: ${x.acima} de ${x.pessoas} pessoas com confiança acima do demonstrado — sugere treinamento coletivo.`))) : h('p', { class: 'muted' }, 'Nenhuma necessidade coletiva identificada (ou grupo pequeno).')),
    h('section', { class: 'cartao' }, h('h2', {}, 'Necessidades individuais (ordem alfabética)'),
      tabela([{ titulo: 'Funcionário', valor: x => x.nome }, { titulo: 'Função', valor: x => x.funcao || '—' }, { titulo: 'A desenvolver', valor: x => x.necessidades.map(n => `${n.competencia} (${n.rotulo.toLowerCase()})`).join('; ') },
        { titulo: '', valor: x => h('a', { class: 'botao', href: `#desenvolvimento?funcionario=${x.funcionario_id}` }, 'Abrir espelho') }], p.necessidadesIndividuais)),
    h('section', { class: 'cartao' }, h('h2', {}, 'Pontos fortes pouco reconhecidos'), p.potencialPoucoReconhecido.length ? h('ul', { class: 'lista-simples' }, p.potencialPoucoReconhecido.map(x => h('li', {}, h('a', { href: `#desenvolvimento?funcionario=${x.funcionario_id}` }, x.nome), ` — ${x.competencias.join(', ')}`))) : h('p', { class: 'muted' }, 'Nenhum no momento.'))];
  if (EU.usuario.papel === 'admin') blocos.push(await secaoMetodologia());
  return blocos;
};

async function secaoMetodologia() {
  const [ins, par] = await Promise.all([api('GET', '/api/autoconhecimento/instrumentos'), api('GET', '/api/autoconhecimento/parametros')]);
  const P = par.parametros, num = (v, min = 0, max = 100) => h('input', { type: 'number', min, max, step: 1, value: v, inputmode: 'numeric' });
  const pesos = Object.fromEntries(Object.keys(par.componentes).map(k => [k, num(P.pesos[k])]));
  const prox = num(P.limites.proximo, 1, 99), prio = num(P.limites.prioridade, 2, 100), minC = num(P.minimoComparaveis, 1, 50), minG = num(P.minimoGrupo, 3, 50);
  return h('section', { class: 'cartao' }, h('h2', {}, 'Metodologia (administração)'),
    h('h3', {}, 'Instrumento de autoavaliação'),
    tabela([{ titulo: 'Instrumento', valor: i => `${i.titulo} (v${i.versao})` }, { titulo: 'Perguntas', valor: i => i.itens.length }, { titulo: 'Situação', valor: i => etiqueta(...({ rascunho: ['Rascunho', 'neutro'], aprovado: ['Aprovado', 'verde'], arquivado: ['Arquivado', 'neutro'] }[i.status])) },
      { titulo: '', valor: i => i.status === 'rascunho' ? botaoAcao('Aprovar', async () => { try { await api('POST', `/api/autoconhecimento/instrumentos/${i.id}/aprovar`, {}); toast('Instrumento aprovado.'); recarregar(); } catch (x) { toast(erroTexto(x)); } }) : (i.aprovado_por ? detalhe(`Aprovado por ${i.aprovado_por}`) : '') }], ins),
    h('h3', {}, `Pesos e limites (versão ${P.versao}, preliminar)`),
    h('div', { class: 'param-grade' }, Object.entries(par.componentes).map(([k, r]) => campo(`${r} (%)`, pesos[k])), campo('Diferença "próxima" até', prox), campo('Prioridade a partir de', prio), campo('Mínimo de competências comparáveis', minC), campo('Grupo mínimo para agregados', minG)),
    h('p', { class: 'detalhe' }, 'Os pesos devem somar 100. Pesos por função ou por competência e modelos de feedback podem ser configurados pela API de parâmetros. Calibrar após o Marco Zero.'),
    h('div', { class: 'linha-acoes' }, botaoAcao('Salvar parâmetros', async () => {
      try { await api('PUT', '/api/autoconhecimento/parametros', { pesos: Object.fromEntries(Object.entries(pesos).map(([k, i]) => [k, Number(i.value)])), limites: { proximo: Number(prox.value), prioridade: Number(prio.value) }, minimoComparaveis: Number(minC.value), minimoGrupo: Number(minG.value) }); toast('Parâmetros salvos (nova versão).'); recarregar(); }
      catch (x) { toast(erroTexto(x)); }
    }, { classe: 'primario' })));
}
