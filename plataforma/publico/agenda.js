'use strict';
// BETA 0.5 — Agenda Inteligente Mundial, disponibilidade efetiva, horários de almoço configuráveis, integração de leitura
// com a Escala 5×2 e identidade institucional dos certificados. Cores de loja identificam o estabelecimento; o tipo da
// atividade é sempre escrito (nunca só cor). Estados de disponibilidade e alertas usam as cores de alerta.
const DISP_COR = { confirmada: 'verde', prevista: 'azul', insuficiente: 'laranja', conflito: 'vermelho', revisao: 'laranja' };
const STATUS_AG_COR = { proposta: 'azul', aguardando_aprovacao: 'laranja', confirmada: 'verde', realizada: 'verde', cancelada: 'neutro', programado: 'azul', realizado: 'verde', cancelado: 'neutro', agendado: 'azul', reagendado: 'neutro' };
const CONF_ROT = { confirmada: 'Confirmada', pendente: 'Aguarda confirmação', aguardando_aprovacao: 'Aguarda aprovação gerencial' };
const DIAS_SEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_SEM_LONGO = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DUR_ATIV = { mentoria: 30, feedback: 20, avaliacao: 45, reavaliacao: 30, integracao: 60 };
let AGP = null;
const paramsAgenda = async () => AGP || (AGP = await api('GET', '/api/agenda/parametros'));
const isoDia = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDia(d); };
const diaSem = iso => new Date(iso + 'T12:00:00').getDay();
const segundaDe = iso => somaDias(iso, -((diaSem(iso) + 6) % 7));
const hhmm = iso => String(iso).slice(11, 16);
const MESES_AG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function selosDisponibilidade(d) {
  if (!d) return null;
  return h('div', { class: 'disp-painel' }, h('div', { class: 'resumo' }, etiqueta(AGP?.estadosDisponibilidade?.[d.estado] || d.estado, DISP_COR[d.estado])),
    h('ul', { class: 'lista-simples' }, (d.pessoas || []).map(p => h('li', {}, h('strong', {}, p.nome || '—'), ' ', etiqueta(p.rotulo || AGP?.estadosDisponibilidade?.[p.estado] || p.estado, DISP_COR[p.estado]),
      h('div', { class: 'detalhe' }, (p.motivos || []).join(' • '))))));
}
function avisoImpacto(imp) {
  const lista = (imp || []).filter(x => x.impacto);
  if (!lista.length) return null;
  return h('div', { class: 'aviso erro' }, h('strong', {}, 'Impacto na cobertura da loja: '), lista.map(x => `${nomeEst(x.loja)} — ${x.motivos.join(' ')}`).join(' | '),
    h('div', { class: 'detalhe' }, 'Profissionais essenciais não são retirados do atendimento sem aprovação gerencial explícita.'));
}

// ---------- Tela principal ----------
TELAS.agenda = async function () {
  const P = await paramsAgenda();
  const fr = filtrosDaRota();
  const [funcs, situ] = await Promise.all([api('GET', '/api/funcionarios'), api('GET', '/api/escala/situacao')]);
  let visao = ['dia', 'semana', 'grade', 'mes'].includes(fr.visao) ? fr.visao : PREF.get('agenda_visao', 'semana');
  let diaGrade = null; // celular: a grade horária mostra um dia por vez
  let ref = /^\d{4}-\d{2}-\d{2}$/.test(fr.data || '') ? fr.data : isoDia(new Date());
  const sel = (rot, lista, v, vazio) => h('select', { 'aria-label': rot }, opcoes(lista, v || '', vazio));
  const fFunc = sel('Funcionário', funcs.map(f => [f.id, f.nome]), fr.funcionario, 'Todos os funcionários');
  const fResp = sel('Responsável', funcs.map(f => [f.id, f.nome]), fr.responsavel, 'Todos os responsáveis');
  const fTipo = sel('Tipo', Object.entries(P.tipos), fr.tipo, 'Todos os tipos');
  const rotuloPeriodo = h('strong', { class: 'agenda-periodo', 'aria-live': 'polite' });
  const corpo = h('div', { class: 'agenda-corpo' }), pend = h('div');
  let desenhoVez = 0;
  const movimentoNota = h('p', { class: 'detalhe movimento-nota' });
  api('GET', '/api/agenda/movimento').then(m => { movimentoNota.textContent = m.disponivel ? `Movimento comercial: ${m.origem}.` : m.motivo; }).catch(() => {});
  const periodo = () => {
    if (visao === 'dia') return [ref, ref];
    if (visao === 'semana' || visao === 'grade') { const s = segundaDe(ref); return [s, somaDias(s, 6)]; }
    const ini = ref.slice(0, 8) + '01', s = segundaDe(ini), fimMes = somaDias(somaDias(ini, 32).slice(0, 8) + '01', -1);
    return [s, somaDias(segundaDe(fimMes), 6)];
  };
  const chip = i => {
    const loja = i.lojas?.[0];
    return h('button', { type: 'button', class: `agenda-item status-${i.status}${['cancelada', 'cancelado'].includes(i.status) ? ' cancelado' : ''}`, 'data-multilinha': '', style: `--cor-loja:${corLoja(loja)}`,
      onclick: () => verItemAgenda(i), 'aria-label': `${hhmm(i.inicio)} ${i.tipoRotulo}: ${i.titulo}. ${i.statusRotulo}` },
      h('span', { class: 'ag-hora' }, `${hhmm(i.inicio)}–${hhmm(i.fim)}`), h('span', { class: 'ag-tipo' }, i.tipoRotulo), h('span', { class: 'ag-titulo' }, i.titulo),
      h('span', { class: 'ag-meta' }, [consolidado() && loja ? siglaLoja(lojaPorId(loja) || { nome: '' }) : null, i.confirmacao && i.origem !== 'agendamento' && !['realizada', 'realizado', 'cancelada', 'cancelado'].includes(i.status) ? CONF_ROT[i.confirmacao] : i.statusRotulo].filter(Boolean).join(' • ')));
  };
  const desenhar = async () => {
    PREF.set('agenda_visao', visao);
    const [ini, fim] = periodo();
    const q = new URLSearchParams({ inicio: ini, fim });
    if (fFunc.value) q.set('funcionario_id', fFunc.value); if (fResp.value) q.set('responsavel_id', fResp.value); if (fTipo.value) q.set('tipo', fTipo.value);
    let itens, escalaDias = [];
    const vez = ++desenhoVez; // corrida: troca rápida de período/filtro descarta respostas antigas
    try {
      [itens, escalaDias] = await Promise.all([api('GET', '/api/agenda?' + q),
        fFunc.value && visao !== 'mes' ? api('GET', `/api/escala/semana?funcionario_id=${encodeURIComponent(fFunc.value)}&inicio=${ini}&fim=${fim}`).catch(() => []) : Promise.resolve([])]);
    } catch (e) { if (vez === desenhoVez) trocar(corpo, h('div', { class: 'aviso erro' }, erroTexto(e))); return; }
    if (vez !== desenhoVez) return;
    const diaEscala = d => { const x = escalaDias.find(e => e.data === d); return x ? seloDiaEscala(x) : null; };
    const porDia = d => itens.filter(i => i.inicio.slice(0, 10) === d);
    for (const b of seletorVisao.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === visao));
    if (visao === 'dia') {
      rotuloPeriodo.textContent = `${DIAS_SEM_LONGO[diaSem(ref)]}, ${br(ref)}`;
      const lista = porDia(ref);
      trocar(corpo, diaEscala(ref), lista.length ? h('ol', { class: 'agenda-dia' }, lista.map(i => h('li', {}, chip(i)))) : h('p', { class: 'muted' }, 'Nenhuma atividade neste dia.'));
    } else if (visao === 'semana') {
      rotuloPeriodo.textContent = `Semana de ${br(ini)} a ${br(fim)}`;
      trocar(corpo, h('div', { class: 'agenda-semana' }, Array.from({ length: 7 }, (_, k) => { const d = somaDias(ini, k), l = porDia(d);
        return h('section', { class: `ag-col${d === isoDia(new Date()) ? ' hoje' : ''}`, 'aria-label': `${DIAS_SEM_LONGO[diaSem(d)]} ${br(d)}` },
          h('h3', {}, h('button', { type: 'button', class: 'ag-dia-link', onclick: () => { visao = 'dia'; ref = d; desenhar(); } }, `${DIAS_SEM[diaSem(d)]} ${d.slice(8)}/${d.slice(5, 7)}`)), diaEscala(d),
          l.length ? l.map(chip) : h('p', { class: 'detalhe' }, '—')); })));
    } else if (visao === 'grade') {
      rotuloPeriodo.textContent = `Grade horária — ${br(ini)} a ${br(fim)}`;
      if (!diaGrade || diaGrade < ini || diaGrade > fim) diaGrade = ref >= ini && ref <= fim ? ref : ini;
      trocar(corpo, gradeHoraria(ini, itens, { diaEscala, diaAtivo: diaGrade, aoEscolherDia: d => { diaGrade = d; desenhar(); }, aoAbrirDia: d => { visao = 'dia'; ref = d; desenhar(); } }), movimentoNota);
    } else {
      rotuloPeriodo.textContent = `${MESES_AG[Number(ref.slice(5, 7)) - 1]} de ${ref.slice(0, 4)}`;
      const dias = []; for (let d = ini; d <= fim; d = somaDias(d, 1)) dias.push(d);
      trocar(corpo, h('div', { class: 'agenda-mes', role: 'grid', 'aria-label': rotuloPeriodo.textContent },
        ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(n => h('div', { class: 'ag-cab', role: 'columnheader' }, n)),
        dias.map(d => { const l = porDia(d), fora = d.slice(5, 7) !== ref.slice(5, 7);
          return h('div', { class: `ag-cel${fora ? ' fora' : ''}${d === isoDia(new Date()) ? ' hoje' : ''}`, role: 'gridcell' },
            h('button', { type: 'button', class: 'ag-dia-link', onclick: () => { visao = 'dia'; ref = d; desenhar(); }, 'aria-label': `Abrir ${br(d)} (${l.length} atividade(s))` }, String(Number(d.slice(8)))),
            l.slice(0, 3).map(i => h('button', { type: 'button', class: 'ag-mini', style: `--cor-loja:${corLoja(i.lojas?.[0])}`, onclick: () => verItemAgenda(i), title: `${hhmm(i.inicio)} ${i.tipoRotulo}: ${i.titulo}` }, `${hhmm(i.inicio)} ${i.tipoRotulo}`)),
            l.length > 3 ? h('span', { class: 'detalhe' }, `+${l.length - 3}`) : null); })));
    }
  };
  const mover = n => { ref = visao === 'dia' ? somaDias(ref, n) : visao === 'semana' || visao === 'grade' ? somaDias(ref, 7 * n) : (() => { const d = new Date(ref.slice(0, 8) + '15T12:00:00'); d.setMonth(d.getMonth() + n); return isoDia(d); })(); desenhar(); };
  const seletorVisao = h('div', { class: 'alternar-modo', role: 'group', 'aria-label': 'Visualização' }, [['dia', 'Diária'], ['semana', 'Semanal'], ['grade', 'Grade horária'], ['mes', 'Mensal']].map(([v, t]) =>
    h('button', { type: 'button', dataset: { v }, 'aria-pressed': String(v === visao), onclick: () => { visao = v; desenhar(); } }, t)));
  for (const f of [fFunc, fResp, fTipo]) f.onchange = desenhar;
  const carregarPend = async () => {
    const ps = await api('GET', '/api/agenda/pendencias');
    trocar(pend, h('section', { class: 'cartao' }, h('h2', {}, `Pendências da agenda (${ps.length})`),
      ps.length ? h('ul', { class: 'lista-pendencias' }, ps.slice(0, 30).map(i => h('li', {}, etiqueta(i.pendencia, /registro|vencida/.test(i.pendencia) ? 'vermelho' : /aprovação/.test(i.pendencia) ? 'laranja' : 'azul'), ' ',
        h('button', { type: 'button', class: 'link', onclick: () => verItemAgenda(i) }, `${brHora(i.inicio)} • ${i.tipoRotulo}: ${i.titulo}`)))) : h('p', { class: 'muted' }, 'Nenhuma pendência.')));
  };
  await Promise.all([desenhar(), carregarPend()]);
  const faixaEscala = h('div', { class: 'faixa-escala' }, situ.map(s => h('div', { class: `aviso${s.estado === 'atualizada' ? ' ok' : ''}`, style: `border-left-color:${corLoja(s.estabelecimento_id)}` },
    h('strong', {}, `${nomeEst(s.estabelecimento_id)}: ${s.rotulo}`), s.importadoEm ? ` — importada em ${brHora(s.importadoEm)} (${s.origem})${s.verificadoEm && s.verificadoEm !== s.importadoEm ? ` • fonte conferida em ${brHora(s.verificadoEm)}` : ''}` : '',
    s.modoRotulo ? h('div', { class: 'detalhe' }, s.modoRotulo) : null,
    (s.limitacoes || []).length ? h('div', { class: 'detalhe' }, s.limitacoes.join(' ')) : s.detalhe ? h('div', { class: 'detalhe' }, s.detalhe) : null)));
  return [tituloVisao('Agenda Mundial'),
    h('p', { class: 'muted' }, 'Calendário integrado de desenvolvimento: treinamentos (todos os formatos), mentorias, avaliações, reavaliações, feedbacks e integração. Disponibilidade calculada com jornada, almoço, escala, férias, ausências, feriados, outras atividades e cobertura da loja.'),
    faixaEscala,
    h('div', { class: 'linha-acoes agenda-barra' }, h('button', { type: 'button', onclick: () => mover(-1), 'aria-label': 'Período anterior' }, '‹'), h('button', { type: 'button', onclick: () => { ref = isoDia(new Date()); desenhar(); } }, 'Hoje'),
      h('button', { type: 'button', onclick: () => mover(1), 'aria-label': 'Próximo período' }, '›'), rotuloPeriodo, seletorVisao),
    h('div', { class: 'linha-acoes filtros' }, campo('Funcionário', fFunc), campo('Responsável', fResp), campo('Tipo', fTipo),
      h('button', { class: 'primario', type: 'button', onclick: () => novaAtividade(funcs) }, 'Nova atividade'), h('a', { class: 'botao', href: '#treinamentos' }, 'Programar treinamento')),
    h('section', { class: 'cartao' }, corpo, legendaDescansos(), h('p', { class: 'detalhe' }, consolidado() ? 'Visão consolidada: a cor da borda identifica a loja (sigla escrita); o tipo da atividade é sempre indicado em texto.' : 'O tipo da atividade é sempre indicado em texto; a situação aparece em cada item.')),
    pend, secaoHorarios(funcs), secaoParametros(P), secaoLembretes()];
};

// ---------- Escala do dia (DSR × segundo dia de folga) ----------
// Identificação visual distinta e sempre escrita: DSR (contorno cheio), segundo dia de folga (tracejado), não identificada (aviso de revisão).
const DESC_CLASSE = { dsr: 'desc-dsr', segunda_folga: 'desc-segunda', nao_identificada: 'desc-nao-ident' };
const DESC_CURTO = { dsr: 'DSR', segunda_folga: 'Segundo dia de folga', nao_identificada: 'Folga não identificada' };
const SIT_ESCALA = { trabalho: 'Trabalho', feriado: 'Feriado (dispensado)', ferias: 'Férias', ausencia: 'Ausência', revisar: 'Semana em revisão na escala' };
function seloDiaEscala(x) {
  if (x.situacao === 'folga') {
    const ef = x.descanso_efetivo || 'nao_identificada';
    return h('div', { class: `dia-escala ${DESC_CLASSE[ef]}`, title: ef === 'nao_identificada' ? 'A escala não informa se é DSR ou segundo dia de folga: revisão solicitada.' : (x.descanso_classificacao?.justificativa || '') },
      h('span', { class: 'marca', 'aria-hidden': 'true' }), DESC_CURTO[ef], ef === 'nao_identificada' ? h('span', { class: 'sr' }, ' (revisão solicitada)') : null);
  }
  return h('div', { class: `dia-escala sit-${x.situacao}` }, x.situacao === 'trabalho' && x.entrada ? `Trabalho ${x.entrada}–${x.saida}` : SIT_ESCALA[x.situacao] || x.situacao);
}
const legendaDescansos = () => h('div', { class: 'legenda-descansos detalhe' }, 'Escala (ao filtrar um funcionário): ',
  ['dsr', 'segunda_folga', 'nao_identificada'].map(k => h('span', { class: `dia-escala ${DESC_CLASSE[k]}` }, h('span', { class: 'marca', 'aria-hidden': 'true' }), DESC_CURTO[k])),
  ' — a escala 2.36 não distingue os descansos; a classificação é feita pela administração (Integrações › Escala).');

// ---------- Grade horária semanal ----------
// Escala vertical: em telas de toque (tablets A9/A9+, celulares) a grade é mais alta e todo bloco tem pelo menos 44 px de altura;
// blocos curtos que, pela altura mínima, encostariam no seguinte vão para outra faixa (lado a lado), sem sobrepor controles.
const PX_MIN_PADRAO = 0.9, PX_MIN_TOQUE = 1.6, ALT_MIN = 30, ALT_MIN_TOQUE = 44, MAX_FAIXAS = 3, MAX_FAIXAS_TOQUE = 2;
const telaDeToque = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse), (any-pointer: coarse)').matches);
function gradeHoraria(ini, itens, { diaEscala, diaAtivo, aoEscolherDia, aoAbrirDia }) {
  const toque = telaDeToque(), PX_MIN = toque ? PX_MIN_TOQUE : PX_MIN_PADRAO, altMin = toque ? ALT_MIN_TOQUE : ALT_MIN;
  const minDe = iso => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
  const fimVisual = i => Math.max(minDe(i.fim), minDe(i.inicio) + Math.ceil((altMin + 2) / PX_MIN)); // minuto em que o bloco termina NA TELA
  const ativos = itens.filter(i => !['cancelada', 'cancelado'].includes(i.status));
  const comeco = Math.min(8 * 60, ...ativos.map(i => Math.floor(minDe(i.inicio) / 60) * 60)), fimG = Math.max(20 * 60, ...ativos.map(i => Math.ceil(minDe(i.fim) / 60) * 60));
  const alturaTotal = (fimG - comeco) * PX_MIN, hoje = isoDia(new Date());
  const horas = []; for (let m = comeco; m <= fimG; m += 60) horas.push(m);
  const dias = Array.from({ length: 7 }, (_, k) => somaDias(ini, k));
  const abas = h('div', { class: 'grade-abas', role: 'tablist', 'aria-label': 'Dia da grade' }, dias.map(d => h('button', { type: 'button', role: 'tab', 'aria-selected': String(d === diaAtivo), onclick: () => aoEscolherDia(d) }, `${DIAS_SEM[diaSem(d)]} ${d.slice(8)}`)));
  const coluna = d => {
    const l = itens.filter(i => i.inicio.slice(0, 10) === d).sort((a, b) => a.inicio.localeCompare(b.inicio));
    // Faixas para atividades simultâneas (lado a lado, sem sobrepor texto).
    const faixas = []; for (const i of l) { const ini = minDe(i.inicio); let k = faixas.findIndex(f => f <= ini); if (k < 0) { k = faixas.length; faixas.push(0); } faixas[k] = fimVisual(i); i._faixa = k; }
    // Muitas atividades simultâneas: no máximo MAX faixas visíveis; a última vira "+N" (abre o dia), para nenhum controle ficar estreito demais ou sobreposto.
    const MAX = toque ? MAX_FAIXAS_TOQUE : MAX_FAIXAS, excesso = faixas.length > MAX ? l.filter(i => i._faixa >= MAX - 1) : [];
    const grupos = []; for (const i of excesso) { const ini = minDe(i.inicio), g = grupos[grupos.length - 1]; if (g && ini < g.fim) { g.itens.push(i); g.fim = Math.max(g.fim, fimVisual(i)); } else grupos.push({ ini, fim: fimVisual(i), itens: [i] }); }
    const visiveis = excesso.length ? l.filter(i => i._faixa < MAX - 1) : l;
    const n = excesso.length ? MAX : Math.max(1, faixas.length);
    return h('section', { class: `grade-col${d === diaAtivo ? ' ativo' : ''}${d === hoje ? ' hoje' : ''}`, 'aria-label': `${DIAS_SEM_LONGO[diaSem(d)]} ${br(d)}` },
      h('div', { class: 'grade-cab' }, h('button', { type: 'button', class: 'ag-dia-link', onclick: () => aoAbrirDia(d) }, `${DIAS_SEM[diaSem(d)]} ${d.slice(8)}/${d.slice(5, 7)}`), diaEscala(d)),
      h('div', { class: 'grade-area', style: `height:${alturaTotal}px` }, horas.map(m => h('div', { class: 'grade-linha', style: `top:${(m - comeco) * PX_MIN}px` })),
        visiveis.map(i => { const top = (minDe(i.inicio) - comeco) * PX_MIN, alt = Math.max(altMin, (minDe(i.fim) - minDe(i.inicio)) * PX_MIN - 2), loja = i.lojas?.[0];
          return h('button', { type: 'button', 'data-multilinha': '', class: `grade-bloco status-${i.status}${['cancelada', 'cancelado'].includes(i.status) ? ' cancelado' : ''}`, style: `--cor-loja:${corLoja(loja)};top:${top}px;height:${alt}px;left:calc(${100 * i._faixa / n}% + 2px);width:calc(${100 / n}% - 4px)`,
            onclick: () => verItemAgenda(i), 'aria-label': `${hhmm(i.inicio)} a ${hhmm(i.fim)}, ${i.tipoRotulo}: ${i.titulo}${loja ? ', ' + nomeEst(loja) : ''}. ${i.statusRotulo}` },
            h('span', { class: 'ag-hora' }, `${hhmm(i.inicio)}–${hhmm(i.fim)}`), h('span', { class: 'ag-tipo' }, i.tipoRotulo), h('span', { class: 'ag-titulo' }, i.titulo),
            loja ? h('span', { class: 'ag-meta' }, siglaLoja(lojaPorId(loja) || { nome: '' })) : null); }),
        grupos.map(g => h('button', { type: 'button', class: 'grade-mais', 'data-multilinha': '', style: `top:${(g.ini - comeco) * PX_MIN}px;height:${Math.max(altMin, (g.fim - g.ini) * PX_MIN - 2)}px;left:calc(${100 * (MAX - 1) / n}% + 2px);width:calc(${100 / n}% - 4px)`,
          onclick: () => aoAbrirDia(d), 'aria-label': `Mais ${g.itens.length} atividade${g.itens.length > 1 ? 's' : ''} a partir de ${hhmm(g.itens[0].inicio)}: abrir o dia` }, `+${g.itens.length}`))));
  };
  return h('div', { class: 'grade-horaria' }, abas, h('div', { class: 'grade-corpo' },
    h('div', { class: 'grade-horas', 'aria-hidden': 'true' }, h('div', { class: 'grade-cab' }), h('div', { class: 'grade-area', style: `height:${alturaTotal}px` }, horas.map(m => h('span', { style: `top:${(m - comeco) * PX_MIN}px` }, `${String(m / 60).padStart(2, '0')}h`)))),
    dias.map(coluna)));
}

// ---------- Detalhe e ações ----------
async function verItemAgenda(i) {
  let det = i;
  try { if (i.origem === 'atividade') det = { ...i, ...await api('GET', `/api/agenda/atividades/${i.id}`) }; else if (i.origem === 'treinamento') det = { ...i, ...await api('GET', `/api/treinamentos/${i.id}`) }; } catch { /* mostra o resumo */ }
  const aberto = i.origem === 'atividade' ? !['realizada', 'cancelada'].includes(det.status) : i.origem === 'treinamento' ? det.status === 'programado' : false;
  const conf = i.origem === 'atividade' ? ['proposta', 'aguardando_aprovacao'].includes(det.status) : i.origem === 'treinamento' && det.status === 'programado' && det.confirmacao !== 'confirmada';
  const participantes = (det.participantes || []).map(p => p.nome).join(', ');
  // Verificação no momento da consulta: conflitos e impacto podem ter surgido depois do agendamento (ex.: nova versão da escala).
  const verificacaoAtual = h('div', { class: 'verificacao-atual' }, h('p', { class: 'detalhe' }, 'Verificando conflitos e impacto agora…'));
  if (aberto && i.origem !== 'agendamento') api('GET', `/api/agenda/verificar/${i.origem}/${i.id}`).then(v => trocar(verificacaoAtual, h('h3', {}, 'Situação agora'),
    v.conflitos.length ? h('div', { class: 'aviso erro' }, h('strong', {}, 'Conflitos atuais: '), v.conflitos.map(c => `${c.nome}: ${c.motivos.join(' ')}`).join(' | ')) : h('p', {}, etiqueta('Sem conflitos no momento', 'verde')),
    selosDisponibilidade(v.disponibilidade), avisoImpacto(v.impacto), h('p', { class: 'detalhe' }, `Verificado em ${brHora(v.verificadoEm)}.`))).catch(e => trocar(verificacaoAtual, h('p', { class: 'detalhe' }, erroTexto(e))));
  const botoes = [];
  if (conf) botoes.push(h('button', { class: 'primario', onclick: () => { d.close(); confirmarItem(i, det); } }, det.status === 'aguardando_aprovacao' || det.confirmacao === 'aguardando_aprovacao' ? 'Aprovar impacto' : 'Confirmar'));
  if (aberto && i.origem !== 'agendamento') botoes.push(h('button', { onclick: () => { d.close(); reagendarItem(i, det); } }, 'Reagendar'));
  if (aberto && i.origem === 'atividade') botoes.push(h('button', { onclick: () => { d.close(); editarAtividade(det); } }, 'Editar'), h('button', { class: 'perigo', onclick: () => { d.close(); cancelarAtividade(det); } }, 'Cancelar'));
  if (i.origem === 'atividade' && det.status === 'confirmada' && det.inicio.slice(0, 10) <= isoDia(new Date())) botoes.push(h('button', { onclick: () => { d.close(); registrarAtividade(det); } }, 'Registrar realização'));
  if (i.origem === 'treinamento') botoes.push(h('a', { class: 'botao', href: '#treinamentos', onclick: () => d.close() }, 'Abrir na Central'));
  const d = dialogo(det.titulo, h('div', {},
    h('p', { class: 'muted' }, `${i.tipoRotulo} • ${brHora(det.inicio)}–${hhmm(det.fim)} • ${(i.lojas || []).map(nomeEst).join(', ') || '—'}`),
    h('div', { class: 'resumo' }, etiqueta(i.statusRotulo || det.status, STATUS_AG_COR[det.status]), det.confirmacao && i.origem !== 'agendamento' ? etiqueta(CONF_ROT[det.confirmacao], det.confirmacao === 'confirmada' ? 'verde' : det.confirmacao === 'aguardando_aprovacao' ? 'laranja' : 'azul') : null),
    h('p', {}, h('strong', {}, 'Duração: '), `${det.duracao_min || Math.round((new Date(det.fim) - new Date(det.inicio)) / 6e4)} min`, det.formatoRotulo ? ` • ${det.formatoRotulo}` : '', det.modalidade ? ` • modalidade ${det.modalidade.replace('_', ' ')}` : ''),
    det.competencia || det.conteudo ? h('p', {}, h('strong', {}, 'Conteúdo: '), [det.competencia ? `competência ${det.competencia}` : null, det.conteudo ? `material "${det.conteudo}"` : null].filter(Boolean).join(' • ')) : i.origem === 'treinamento' ? h('p', { class: 'detalhe' }, 'Sem material aprovado vinculado.') : null,
    h('p', {}, h('strong', {}, 'Participantes: '), participantes || '—'), det.responsavel || det.mentor ? h('p', {}, h('strong', {}, i.origem === 'treinamento' ? 'Mentor: ' : 'Responsável: '), det.responsavel?.nome || det.mentor) : null,
    det.observacao ? h('p', {}, h('strong', {}, 'Observações: '), det.observacao) : null, det.motivo_cancelamento ? h('p', {}, h('strong', {}, 'Cancelamento: '), det.motivo_cancelamento) : null,
    det.disponibilidade ? h('div', {}, h('h3', {}, 'Disponibilidade no momento do agendamento'), selosDisponibilidade(det.disponibilidade)) : null,
    aberto && i.origem !== 'agendamento' ? verificacaoAtual : null,
    avisoImpacto(det.impacto), det.impacto_justificativa ? h('p', { class: 'detalhe' }, `Impacto aprovado: ${det.impacto_justificativa}`) : null,
    (det.alteracoes || []).length ? h('div', {}, h('h3', {}, 'Histórico de horários'), h('ul', { class: 'lista-simples' }, det.alteracoes.map(a => h('li', {}, `${brHora(a.quando)}: ${brHora(a.de_inicio)} → ${brHora(a.para_inicio)} — ${a.motivo}`)))) : null,
    i.origem === 'agendamento' ? h('p', { class: 'detalhe' }, 'Agendamento do plano de desenvolvimento (gerenciado pela avaliação/plano).') : null), botoes);
}
const rotaAtiv = (i, acao) => i.origem === 'treinamento' ? `/api/treinamentos/${i.id}/${acao}` : `/api/agenda/atividades/${i.id}/${acao}`;
function confirmarItem(i, det) {
  const precisa = det.status === 'aguardando_aprovacao' || det.confirmacao === 'aguardando_aprovacao';
  const conf = h('textarea', { rows: 2, placeholder: 'Ex.: escala do dia conferida com a gerência.' }), aprova = h('input', { type: 'checkbox' }), just = h('textarea', { rows: 2 }), saida = h('div');
  const d = dialogo(precisa ? 'Aprovar impacto na cobertura' : 'Confirmar atividade', h('div', {}, avisoImpacto(det.impacto),
    precisa ? [h('label', { class: 'linha-check' }, aprova, ' Aprovo, como gerência, a saída simultânea destes profissionais do atendimento'), campo('Justificativa (obrigatória)', just)]
      : [h('p', { class: 'detalhe' }, 'A disponibilidade não foi confirmada pelos dados (escala não importada, desatualizada ou almoço provisório). Descreva a conferência feita.'), campo('Conferência', conf)], saida),
    [h('button', { class: 'primario', onclick: async () => {
      try { await api('POST', rotaAtiv(i, 'confirmar'), { conferencia: conf.value, aprovar_impacto: aprova.checked, impacto_justificativa: just.value }); toast('Confirmado.'); d.close(); recarregar(); }
      catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
    } }, precisa ? 'Aprovar' : 'Confirmar')]);
}
function reagendarItem(i, det) {
  const quando = h('input', { type: 'datetime-local', value: det.inicio }), motivo = h('input', { placeholder: 'Ex.: conflito com reunião da loja' });
  const aprova = h('input', { type: 'checkbox' }), just = h('input'), saida = h('div');
  const d = dialogo(`Reagendar — ${det.titulo}`, h('div', { class: 'form-grade' }, campo('Novo início', quando), campo('Motivo (obrigatório)', motivo),
    h('div', { class: 'largura-total' }, h('label', { class: 'linha-check' }, h('input', { type: 'checkbox', onchange: e => { quando.disabled = e.target.checked; } }), ' Sugerir o próximo horário disponível')),
    h('details', { class: 'largura-total' }, h('summary', {}, 'Se houver impacto na cobertura'), h('label', { class: 'linha-check' }, aprova, ' Aprovo o impacto (gerência)'), campo('Justificativa', just)), saida),
    [h('button', { class: 'primario', onclick: async () => {
      try { const r = await api('POST', rotaAtiv(i, 'reagendar'), { inicio: quando.disabled ? null : quando.value, motivo: motivo.value, aprovar_impacto: aprova.checked, impacto_justificativa: just.value }); toast(`Reagendado para ${brHora(r.inicio)}.`); d.close(); recarregar(); }
      catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
    } }, 'Reagendar')]);
}
function editarAtividade(a) {
  const titulo = h('input', { value: a.titulo }), obs = h('textarea', { rows: 3 }, a.observacao || ''), saida = h('div');
  const d = dialogo('Editar atividade', h('div', {}, campo('Título', titulo), campo('Observação', obs), saida), [h('button', { class: 'primario', onclick: async () => {
    try { await api('POST', `/api/agenda/atividades/${a.id}/editar`, { titulo: titulo.value, observacao: obs.value }); toast('Atividade atualizada.'); d.close(); recarregar(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
  } }, 'Salvar')]);
}
function cancelarAtividade(a) {
  const motivo = h('input'), saida = h('div');
  const d = dialogo('Cancelar atividade', h('div', {}, campo('Motivo (obrigatório)', motivo), h('p', { class: 'detalhe' }, 'Os envolvidos recebem aviso de cancelamento (simulado) e os lembretes pendentes são cancelados.'), saida), [h('button', { class: 'perigo', onclick: async () => {
    try { await api('POST', `/api/agenda/atividades/${a.id}/cancelar`, { motivo: motivo.value }); toast('Atividade cancelada.'); d.close(); recarregar(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
  } }, 'Cancelar atividade')]);
}
function registrarAtividade(a) {
  const reg = h('textarea', { rows: 3, placeholder: 'O que foi realizado, combinados e próximos passos (sem dados sensíveis).' }), saida = h('div');
  const d = dialogo(`Registrar realização — ${a.titulo}`, h('div', {}, campo('Registro (obrigatório)', reg), saida), [h('button', { class: 'primario', onclick: async () => {
    try { await api('POST', `/api/agenda/atividades/${a.id}/registrar`, { registro: reg.value }); toast('Realização registrada.'); d.close(); recarregar(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
  } }, 'Registrar')]);
}

// ---------- Nova atividade, com verificação de disponibilidade e cobertura ----------
function novaAtividade(funcs) {
  const P = AGP;
  const tipo = h('select', {}, opcoes(P.atividades.map(t => [t, P.tipos[t]]), 'feedback'));
  const titulo = h('input', { placeholder: 'Ex.: Feedback mensal' });
  const resp = h('select', {}, opcoes(funcs.map(f => [f.id, f.nome]), '', 'Sem responsável'));
  const dur = h('input', { type: 'number', min: 5, max: 480, step: 5, value: DUR_ATIV.feedback });
  const quando = h('input', { type: 'datetime-local' });
  const aPartir = h('input', { type: 'date', value: somaDias(isoDia(new Date()), 1) });
  const marcados = new Set();
  const busca = h('input', { type: 'search', placeholder: 'Filtrar nomes', 'aria-label': 'Filtrar participantes' });
  const caixas = h('div', { class: 'lista-marcar' });
  const desenharCaixas = () => trocar(caixas, funcs.filter(f => !busca.value || f.nome.toLowerCase().includes(busca.value.toLowerCase())).map(f => h('label', {}, h('input', { type: 'checkbox', checked: marcados.has(f.id), onchange: e => e.target.checked ? marcados.add(f.id) : marcados.delete(f.id) }), ' ', f.nome)));
  busca.oninput = desenharCaixas; desenharCaixas();
  tipo.onchange = () => { dur.value = DUR_ATIV[tipo.value] || 30; };
  const aprova = h('input', { type: 'checkbox' }), just = h('textarea', { rows: 2 }), painel = h('div'), saida = h('div');
  const envolvidos = () => [...marcados, ...(resp.value ? [resp.value] : [])];
  const verificar = async () => {
    trocar(painel); if (!envolvidos().length || !quando.value) { trocar(painel, h('p', { class: 'detalhe' }, 'Escolha participantes e data/hora (ou use "Sugerir horário").')); return; }
    const fim = (() => { const [hh, mm] = quando.value.slice(11, 16).split(':').map(Number), t = hh * 60 + mm + Number(dur.value); return `${quando.value.slice(0, 10)}T${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; })();
    try { const r = await api('GET', `/api/disponibilidade?funcionarios=${envolvidos().join(',')}&inicio=${quando.value.slice(0, 16)}&fim=${fim}`); trocar(painel, selosDisponibilidade(r), avisoImpacto(r.cobertura)); }
    catch (e) { trocar(painel, h('div', { class: 'aviso erro' }, erroTexto(e))); }
  };
  const sugerir = async () => {
    if (!envolvidos().length) { trocar(painel, h('div', { class: 'aviso' }, 'Selecione os participantes.')); return; }
    try { const r = await api('GET', `/api/agenda/sugerir-horario?funcionarios=${envolvidos().join(',')}&duracao_min=${dur.value}&a_partir_de=${aPartir.value}`);
      if (!r.inicio) { trocar(painel, h('div', { class: 'aviso erro' }, 'Nenhum horário disponível nos próximos 30 dias.')); return; }
      quando.value = r.inicio; await verificar(); }
    catch (e) { trocar(painel, h('div', { class: 'aviso erro' }, erroTexto(e))); }
  };
  const d = dialogo('Nova atividade', h('div', { class: 'form-grade' }, campo('Tipo', tipo), campo('Título', titulo), campo('Responsável', resp), campo('Duração (min)', dur),
    h('div', { class: 'largura-total' }, h('label', {}, 'Participantes'), busca, caixas),
    campo('A partir de (sugestão)', aPartir), campo('Data e hora', quando),
    h('div', { class: 'linha-acoes largura-total' }, h('button', { type: 'button', onclick: sugerir }, 'Sugerir horário'), h('button', { type: 'button', onclick: verificar }, 'Verificar disponibilidade')),
    h('div', { class: 'largura-total' }, painel),
    h('details', { class: 'largura-total' }, h('summary', {}, 'Aprovação gerencial (somente se houver impacto na cobertura)'), h('label', { class: 'linha-check' }, aprova, ' Aprovo a saída simultânea destes profissionais'), campo('Justificativa', just)),
    h('p', { class: 'detalhe largura-total' }, 'Sem disponibilidade confirmada pelos dados (escala importada e atualizada, almoço validado), a atividade fica como proposta até a confirmação humana. Conflitos impedem o agendamento.'), saida),
    [h('button', { class: 'primario', onclick: async () => {
      try { const a = await api('POST', '/api/agenda/atividades', { tipo: tipo.value, titulo: titulo.value || P.tipos[tipo.value], participantes: [...marcados], responsavel_id: resp.value || null, duracao_min: Number(dur.value),
        inicio: quando.value ? quando.value.slice(0, 16) : null, a_partir_de: aPartir.value, aprovar_impacto: aprova.checked, impacto_justificativa: just.value });
        toast(`${a.tipoRotulo} em ${brHora(a.inicio)} — ${a.statusRotulo}.`); d.close(); recarregar(); }
      catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
    } }, 'Agendar')]);
}

// ---------- Horários de almoço configuráveis ----------
function secaoHorarios(funcs) {
  const corpo = h('div');
  const det = h('details', { class: 'cartao evo-detalhes', ontoggle: async () => { if (!det.open || corpo.childNodes.length) return; await carregar(); } }, h('summary', {}, 'Horários de almoço (configuráveis por loja, equipe, dia, funcionário, vigência e calendário especial)'), corpo);
  const carregar = async () => {
    const [lista, jp] = await Promise.all([api('GET', '/api/horarios-almoco'), api('GET', '/api/jornada-padrao')]);
    const fFunc = h('select', {}, opcoes(funcs.map(f => [f.id, f.nome]), funcs[0]?.id)), fData = h('input', { type: 'date', value: isoDia(new Date()) }), res = h('div');
    const consultar = async () => { try { const r = await api('GET', `/api/horarios-almoco/resolver?funcionario_id=${fFunc.value}&data=${fData.value}`);
      trocar(res, r ? h('p', {}, `${r.inicio}–${r.fim} • origem: ${r.origemRotulo}${r.provisorio ? ' • provisório (aguarda validação)' : ''}${r.intervaloMin ? ` • intervalo de ${r.intervaloMin} min` : ''}`) : h('p', { class: 'muted' }, 'Sem equipe nem horário cadastrado para esta pessoa.')); }
      catch (e) { trocar(res, h('div', { class: 'aviso erro' }, erroTexto(e))); } };
    trocar(corpo, jornadaPadraoView(jp), h('h3', {}, 'Faixas cadastradas'), h('p', { class: 'detalhe' }, 'Precedência: escala importada › calendário especial › funcionário › equipe e dia › equipe › loja › padrão provisório (11–13 / 13–15). Os horários reais dependem de validação administrativa; nenhuma regra trabalhista é alterada.'),
      tabela([{ titulo: 'Abrangência', valor: x => [x.estabelecimento_id ? nomeEst(x.estabelecimento_id) : null, x.equipe ? equipeRotulo(x.equipe) : null, x.dia_semana != null ? DIAS_SEM_LONGO[x.dia_semana] : null, x.funcionario || null, x.data_especial ? `Especial ${br(x.data_especial)}` : null].filter(Boolean).join(' • ') || '—' },
        { titulo: 'Faixa', valor: x => `${x.inicio}–${x.fim}` }, { titulo: 'Vigência', valor: x => `${br(x.vigencia_inicio)} a ${x.vigencia_fim ? br(x.vigencia_fim) : 'em aberto'}` },
        { titulo: 'Situação', valor: x => etiqueta(x.provisorio ? 'Provisório' : 'Validado', x.provisorio ? 'azul' : 'verde') }, { titulo: 'Observação', valor: x => x.observacao || '—' },
        { titulo: 'Ação', valor: x => EU.usuario.papel === 'admin' && !x.vigencia_fim ? botaoAcao('Encerrar vigência', async () => { const fim = prompt('Último dia de vigência (AAAA-MM-DD):', isoDia(new Date())); if (!fim) return; try { await api('POST', `/api/horarios-almoco/${x.id}/encerrar`, { fim }); toast('Vigência encerrada.'); await carregar(); } catch (e) { toast(erroTexto(e)); } }) : '' }], lista),
      EU.usuario.papel === 'admin' ? h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: () => novoHorario(funcs, carregar) }, 'Novo horário')) : null,
      h('h3', {}, 'Consultar a faixa vigente'), h('div', { class: 'linha-acoes filtros' }, campo('Funcionário', fFunc), campo('Data', fData), h('button', { type: 'button', onclick: consultar }, 'Consultar')), res);
  };
  return det;
}
// Jornada padrão das semanas normais: números e barras calculados pelo servidor a partir da configuração (nada fixo na tela).
const horasMin = m => `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
function jornadaPadraoView(jp) {
  const minutos = hm => { const [a, b] = hm.split(':').map(Number); return a * 60 + b; }, total = minutos(jp.saida) - minutos(jp.entrada);
  const barra = eq => h('div', { class: 'jp-linha' }, h('span', { class: 'jp-rotulo' }, equipeRotulo(eq)),
    h('div', { class: 'jp-barra', role: 'img', 'aria-label': `${equipeRotulo(eq)}: ` + jp.coberturaEquipes.map(f => `${f.inicio}–${f.fim} ${f.atendem.includes(eq) ? 'atende' : 'almoço'}`).join('; ') },
      ...jp.coberturaEquipes.map(f => h('span', { class: 'jp-seg ' + (f.atendem.includes(eq) ? 'jp-atende' : 'jp-almoco'), style: `flex:${f.minutos}`, title: `${f.inicio}–${f.fim}: ${f.atendem.includes(eq) ? 'atendimento' : 'almoço'}` },
        f.minutos / total >= 0.25 ? `${f.inicio}–${f.fim}` : ''))));
  const quem = f => f.atendem.length === 2 ? 'Equipes A e B atendem' : f.atendem.length ? `${equipeRotulo(f.atendem[0])} atende (${f.almoco.map(equipeRotulo).join(', ')} em almoço)` : 'Ninguém atende';
  return h('div', { class: 'cartao jp' },
    h('h3', {}, 'Jornada padrão das semanas normais ', etiqueta('Provisória', 'azul')),
    h('p', {}, `${jp.entrada}–${jp.saida} • intervalo de ${jp.intervaloMin} min • jornada diária de ${horasMin(jp.jornadaDiariaMin)} • ${jp.diasSemana} dias = ${horasMin(jp.jornadaSemanalMin)} por semana • vigência a partir de ${br(jp.vigencia_inicio)} (sem retroatividade).`),
    h('p', { class: 'detalhe' }, jp.condicao + ' A escala validada prevalece; os intervalos nunca são reduzidos automaticamente.'),
    h('div', { class: 'jp-legenda' }, h('span', {}, h('i', { class: 'jp-seg jp-atende' }), ' Atendimento'), h('span', {}, h('i', { class: 'jp-seg jp-almoco' }), ' Almoço')),
    barra('1'), barra('2'),
    h('ul', { class: 'jp-faixas' }, ...jp.coberturaEquipes.map(f => h('li', {}, h('span', { class: 'nowrap' }, `${f.inicio}–${f.fim}`), ` — ${quem(f)}`))));
}
function novoHorario(funcs, depois) {
  const est = h('select', {}, opcoes(LOJAS().map(l => [l.id, l.nome]), PM.lojaAtual() || LOJAS()[0]?.id));
  const eq = h('select', {}, opcoes([['1', 'Equipe A'], ['2', 'Equipe B']], '', 'Todas as equipes'));
  const dia = h('select', {}, opcoes(DIAS_SEM_LONGO.map((n, i) => [i, n]), '', 'Todos os dias'));
  const func = h('select', {}, opcoes(funcs.map(f => [f.id, f.nome]), '', 'Nenhum (vale para a loja/equipe)'));
  const especial = h('input', { type: 'date' }), ini = h('input', { type: 'time', value: '11:00' }), fim = h('input', { type: 'time', value: '12:00' });
  const vIni = h('input', { type: 'date', value: isoDia(new Date()) }), vFim = h('input', { type: 'date' }), prov = h('input', { type: 'checkbox', checked: true }), obs = h('input'), saida = h('div');
  const d = dialogo('Novo horário de almoço', h('div', { class: 'form-grade' }, campo('Estabelecimento', est), campo('Equipe', eq), campo('Dia da semana', dia), campo('Funcionário', func), campo('Calendário especial (data)', especial),
    campo('Início', ini), campo('Fim', fim), campo('Vigência a partir de', vIni), campo('Vigência até (opcional)', vFim), h('label', { class: 'linha-check largura-total' }, prov, ' Provisório (aguarda validação administrativa)'), campo('Observação', obs), saida),
    [h('button', { class: 'primario', onclick: async () => {
      try { await api('POST', '/api/horarios-almoco', { estabelecimento_id: func.value ? null : est.value, equipe: eq.value || null, dia_semana: dia.value === '' ? null : Number(dia.value), funcionario_id: func.value || null, data_especial: especial.value || null,
        inicio: ini.value, fim: fim.value, vigencia_inicio: vIni.value, vigencia_fim: vFim.value || null, provisorio: prov.checked, observacao: obs.value }); toast('Horário salvo.'); d.close(); depois(); }
      catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
    } }, 'Salvar')]);
}

// ---------- Parâmetros provisórios ----------
function secaoParametros(P) {
  const adm = EU.usuario.papel === 'admin';
  const num = (v, attrs = {}) => h('input', { type: 'number', value: v ?? '', disabled: !adm, ...attrs });
  const salvar = async (chave, valor, rot) => { try { await api('PUT', `/api/config/${chave}`, valor); AGP = null; toast(`${rot}: parâmetros salvos.`); } catch (e) { toast(erroTexto(e)); } };
  const dur = Object.entries(P.formatos).map(([k, f]) => ({ k, f, min: num(P.duracoes[k]?.min, { min: 5, max: 960 }), max: num(P.duracoes[k]?.max, { min: 5, max: 960, placeholder: 'livre' }) }));
  const rv = Object.fromEntries(['critica', 'moderada', 'pequena', 'consolidado'].map(k => [k, num(P.reavaliacao[k], { min: 7, max: 365 })]));
  const cob = { cMin: num(P.cobertura.critica.minLoja, { min: 1, max: 10 }), cEq: num(P.cobertura.critica.minPorEquipe, { min: 0, max: 5 }), eMin: num(P.cobertura.essencial.minLoja, { min: 1, max: 10 }), dMin: num(P.cobertura.demais.minLoja, { min: 1, max: 10 }),
    aval: num(P.cobertura.minimoAvaliadosPct, { min: 0, max: 100 }), pres: num(P.cobertura.minimoPresentes, { min: 0, max: 20 }), marg: num(P.cobertura.margemJornadaMin, { min: 0, max: 180, step: 15 }) };
  const col = { min: num(P.coletivo.minimoPessoas, { min: 2, max: 30 }), prop: num(P.coletivo.proporcaoMinimaPct, { min: 1, max: 100 }), crit: num(P.coletivo.proporcaoCriticaPct, { min: 1, max: 100 }) };
  const lem = Object.entries(P.lembretes).map(([k, v]) => ({ k, ativo: h('input', { type: 'checkbox', checked: v.ativo !== false, disabled: !adm }), dias: v.diasAntes ? h('input', { value: v.diasAntes.join(', '), disabled: !adm, 'aria-label': `Dias antes (${k})` }) : null }));
  const val = num(P.escala.validadeDias, { min: 1, max: 60 });
  const LEM_ROT = { treinamento: 'Treinamento programado', avaliacao: 'Avaliação programada', reavaliacao: 'Reavaliação', alteracao: 'Alteração de horário', cancelamento: 'Cancelamento', plano: 'Plano de estudo', pendente: 'Atividade pendente', certificacao: 'Certificação conquistada' };
  const botao = (rot, fn) => adm ? h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: fn }, rot)) : null;
  return h('details', { class: 'cartao evo-detalhes' }, h('summary', {}, 'Parâmetros provisórios (duração, reavaliação, cobertura, coletivos, lembretes e escala)'),
    h('div', { class: 'aviso' }, 'Valores iniciais provisórios, claramente identificados: dependem de validação administrativa. Alterações ficam registradas na auditoria.'),
    h('h3', {}, 'Duração por formato (minutos)'),
    h('div', { class: 'param-grade' }, dur.map(x => h('div', { class: 'param-linha' }, h('span', {}, x.f.rotulo), campo('Mínimo', x.min), campo('Máximo', x.max)))),
    h('p', { class: 'detalhe' }, 'Fora da faixa, só com justificativa registrada (exceção). Formação externa: sem teto sugerido.'),
    botao('Salvar durações', () => salvar('duracoes', Object.fromEntries(dur.map(x => [x.k, { min: Number(x.min.value), max: x.max.value === '' ? null : Number(x.max.value) }])), 'Durações')),
    h('h3', {}, 'Reavaliação adaptativa (dias após o treinamento)'),
    h('div', { class: 'form-grade' }, campo('Deficiência crítica', rv.critica), campo('Deficiência moderada', rv.moderada), campo('Pequena deficiência', rv.pequena), campo('Conhecimento consolidado', rv.consolidado)),
    h('p', { class: 'detalhe' }, 'Ajustes automáticos: +7 dias quando há prática supervisionada; +7 dias sem conteúdo aprovado para estudo. A gerência pode informar outro prazo; resultados práticos continuam com aprovação humana.'),
    botao('Salvar prazos', () => salvar('reavaliacao', Object.fromEntries(Object.entries(rv).map(([k, v]) => [k, Number(v.value)])), 'Reavaliação')),
    h('h3', {}, 'Cobertura e concentração de competências'),
    h('div', { class: 'form-grade' }, campo('Crítica: mínimo de autônomos por loja', cob.cMin), campo('Crítica: mínimo por equipe de almoço', cob.cEq), campo('Essencial: mínimo por loja', cob.eMin), campo('Demais: mínimo por loja', cob.dMin),
      campo('Mínimo avaliado para concluir (%)', cob.aval), campo('Pessoas que permanecem no atendimento', cob.pres), campo('Evitar início/fim da jornada (min)', cob.marg)),
    botao('Salvar cobertura', () => salvar('cobertura', { critica: { minLoja: Number(cob.cMin.value), minPorEquipe: Number(cob.cEq.value) }, essencial: { minLoja: Number(cob.eMin.value), minPorEquipe: 0 }, demais: { minLoja: Number(cob.dMin.value), minPorEquipe: 0 },
      minimoAvaliadosPct: Number(cob.aval.value), minimoPresentes: Number(cob.pres.value), margemJornadaMin: Number(cob.marg.value) }, 'Cobertura')),
    h('h3', {}, 'Treinamentos coletivos'),
    h('div', { class: 'form-grade' }, campo('Mínimo de pessoas', col.min), campo('Proporção mínima dos afetados (%)', col.prop), campo('Proporção para competência crítica (%)', col.crit)),
    h('p', { class: 'detalhe' }, 'A proporção considera quantas pessoas precisam da competência em cada loja (lojas de tamanhos diferentes não usam o mesmo número absoluto).'),
    botao('Salvar coletivos', () => salvar('coletivo', { minimoPessoas: Number(col.min.value), proporcaoMinimaPct: Number(col.prop.value), proporcaoCriticaPct: Number(col.crit.value) }, 'Coletivos')),
    h('h3', {}, 'Lembretes (simulador; nenhum envio real)'),
    h('div', { class: 'param-grade' }, lem.map(x => h('div', { class: 'param-linha' }, h('label', { class: 'linha-check' }, x.ativo, ' ', LEM_ROT[x.k] || x.k), x.dias ? campo('Dias antes', x.dias) : null))),
    botao('Salvar lembretes', () => salvar('lembretes', Object.fromEntries(lem.map(x => [x.k, { ...P.lembretes[x.k], ativo: x.ativo.checked, ...(x.dias ? { diasAntes: x.dias.value.split(/[,;\s]+/).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 30) } : {}) }])), 'Lembretes')),
    h('h3', {}, 'Escala importada'), h('div', { class: 'form-grade' }, campo('Validade da importação (dias)', val)),
    botao('Salvar validade', () => salvar('escala', { validadeDias: Number(val.value) }, 'Escala')));
}

function secaoLembretes() {
  const corpo = h('div');
  const det = h('details', { class: 'cartao evo-detalhes', ontoggle: async () => { if (!det.open || corpo.childNodes.length) return;
    const ls = await api('GET', '/api/agenda/lembretes');
    trocar(corpo, h('p', { class: 'detalhe' }, 'Histórico de envio SIMULADO (sem disparo real). Mensagens contêm apenas nome, data/hora e link; a chave única impede duplicidade.'),
      tabela([{ titulo: 'Previsto', tipo: 'data', valor: n => brHora(n.agendada_para) }, { titulo: 'Para', valor: n => n.nome }, { titulo: 'Canal', valor: n => n.canal }, { titulo: 'Mensagem', valor: n => n.texto },
        { titulo: 'Status', valor: n => etiqueta(n.status, n.status === 'enviada' ? 'verde' : n.status === 'falhou' ? 'vermelho' : n.status === 'cancelada' ? 'neutro' : 'azul') }], ls));
  } }, h('summary', {}, 'Lembretes da agenda (envio simulado)'), corpo);
  return det;
}

// ---------- Integração com a Escala 5×2 (Integrações) ----------
const telaIntegracoesBase = TELAS.integracoes;
TELAS.integracoes = async function () { return [...await telaIntegracoesBase(), await secaoEscala(), await secaoSincronizacao(), await secaoDescansos()]; };
async function secaoEscala() {
  const [situ, hist] = await Promise.all([api('GET', '/api/escala/situacao'), api('GET', '/api/escala/importacoes')]);
  const est = h('select', { 'aria-label': 'Estabelecimento' }, opcoes(LOJAS().map(l => [l.id, l.nome]), PM.lojaAtual() || LOJAS()[0]?.id));
  const arq = h('input', { type: 'file', accept: 'application/json,.json', 'aria-label': 'Backup JSON da Escala 5×2' }), saida = h('div');
  let conteudo = null;
  const SIT = { vinculado: ['Vinculado', 'verde'], sugerido: ['Sugestão por nome (confirmar)', 'azul'], sem_correspondencia: ['Sem correspondência', 'laranja'], divergente: ['Divergente', 'vermelho'], duplicado: ['Duplicado', 'vermelho'], invalido: ['Inválido', 'vermelho'] };
  const analisar = async () => {
    if (!arq.files[0]) { trocar(saida, h('div', { class: 'aviso' }, 'Escolha o arquivo de backup exportado pela Escala 5×2.')); return; }
    conteudo = await arq.files[0].text();
    try {
      const a = await api('POST', '/api/escala/analisar', { conteudo, estabelecimento_id: est.value });
      const funcs = (await api('GET', '/api/funcionarios', undefined, { loja: est.value })).filter(f => f.estabelecimento_id === est.value);
      const vinc = {};
      const escolha = p => { if (!['sugerido', 'sem_correspondencia'].includes(p.situacao)) return p.funcionario_nome || '—';
        const s = h('select', { 'aria-label': `Cadastro para ${p.nome}`, onchange: e => { vinc[p.idEscala] = e.target.value || undefined; } }, opcoes(funcs.filter(f => !f.id_escala_5x2 || f.id_escala_5x2 === p.idEscala).map(f => [f.id, f.nome]), '', 'Não vincular'));
        return s; };
      trocar(saida, h('div', { class: 'resumo' }, Object.entries(a.contagem).filter(([, n]) => n).map(([k, n]) => etiqueta(`${SIT[k][0]}: ${n}`, SIT[k][1])), etiqueta(`${a.dias} dia(s) de escala`, 'azul'),
          a.periodo.inicio ? etiqueta(`Período ${br(a.periodo.inicio)} a ${br(a.periodo.fim)}`) : null, a.semanas.revisar ? etiqueta(`${a.semanas.revisar} semana(s) para revisão na escala`, 'laranja') : null, a.mesmoArquivo ? etiqueta('Mesmo arquivo da última sincronização') : null),
        h('p', { class: 'detalhe' }, 'Nenhum cadastro é criado (sem duplicidade). Sugestões por nome só valem depois que você escolher o cadastro na coluna "Cadastro". A escala oficial não é alterada.'),
        tabela([{ titulo: 'Escala', valor: p => h('div', {}, h('strong', {}, p.nome), detalhe(`id ${p.idEscala}${p.equipe ? ' • ' + equipeRotulo(p.equipe) : ''}${p.entrada ? ` • ${p.entrada}–${p.saida}` : ''}`)) },
          { titulo: 'Situação', valor: p => etiqueta(...SIT[p.situacao]) }, { titulo: 'Cadastro', valor: escolha }, { titulo: 'Divergências', valor: p => p.divergencias.join(' ') || '—' }], a.pessoas),
        a.divergencias.length ? h('div', { class: 'aviso' }, h('strong', {}, 'Divergências com a plataforma (nada é gravado automaticamente): '), h('ul', {}, a.divergencias.map(x => h('li', {}, (x.funcionario ? x.funcionario + ': ' : '') + x.texto)))) : null,
        a.semEscala.length ? h('div', { class: 'aviso' }, `Cadastros ativos da loja sem correspondência na escala: ${a.semEscala.map(x => x.nome).join(', ')}.`) : null,
        h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', type: 'button', onclick: async () => {
          try { const r = await api('POST', '/api/escala/aplicar', { conteudo, estabelecimento_id: est.value, vinculos: vinc }); toast(`Sincronizado: ${r.dias} dia(s), ${r.vinculosConfirmados} vínculo(s) confirmado(s).`); recarregar(); }
          catch (e) { toast(erroTexto(e)); }
        } }, 'Aplicar sincronização')));
    } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
  };
  return h('div', { class: 'cartao' }, h('h3', {}, 'Escala 5×2 — integração de leitura e sincronização controlada'),
    h('p', { class: 'muted' }, 'Lê o backup JSON exportado pela Escala 5×2 (jornada, entrada/saída, equipe de almoço, intervalo, folgas, férias, feriados e ausências por dia). A escala oficial e seus dados não são alterados. A escala não distingue o DSR do segundo dia de folga: ambos aparecem como folga.'),
    h('ul', { class: 'lista-simples' }, situ.map(s => h('li', {}, h('strong', {}, nomeEst(s.estabelecimento_id) + ': '), etiqueta(s.rotulo, s.estado === 'atualizada' ? 'verde' : s.estado === 'inexistente' ? 'neutro' : 'laranja'),
      s.importadoEm ? ` importada em ${brHora(s.importadoEm)} • ${s.origem}${s.periodo?.inicio ? ` • período ${br(s.periodo.inicio)} a ${br(s.periodo.fim)}` : ''}` : '',
      s.importadoEm ? h('div', { class: 'detalhe' }, `Versão da escala: ${s.versaoRotulo}. Atualização na fonte: ${s.atualizadoNaFonte ? brHora(s.atualizadoNaFonte) : 'não informada'}. Fonte conferida em ${brHora(s.verificadoEm)}. ${s.modoRotulo}.`) : h('div', { class: 'detalhe' }, s.modoRotulo || ''), (s.limitacoes || []).length ? h('div', { class: 'detalhe' }, s.limitacoes.join(' ')) : null))),
    EU.usuario.papel === 'admin' ? [h('div', { class: 'linha-acoes filtros' }, campo('Estabelecimento', est), campo('Arquivo', arq), h('button', { type: 'button', onclick: analisar }, 'Analisar (prévia)')), saida] : h('p', { class: 'detalhe' }, 'A sincronização é feita pela administração.'),
    hist.length ? h('details', {}, h('summary', {}, `Histórico de sincronizações (${hist.length})`), tabela([{ titulo: 'Quando', valor: x => brHora(x.importado_em) }, { titulo: 'Loja', valor: x => nomeEst(x.estabelecimento_id) },
      { titulo: 'Período', valor: x => x.periodo_inicio ? `${br(x.periodo_inicio)} a ${br(x.periodo_fim)}` : '—' }, { titulo: 'Dias', valor: x => x.resumo.dias ?? '—' }, { titulo: 'Pendências', valor: x => (x.resumo.pendentes || []).length }, { titulo: 'Por', valor: x => x.usuario || '—' }], hist)) : null);
}

// ---------- BETA 0.6: sincronização semiautomática (leitura) ----------
const SINC_COR = { pendente: 'laranja', aplicada: 'verde', descartada: 'neutro', substituida: 'neutro' };
const SINC_ROT = { pendente: 'Aguarda confirmação', aplicada: 'Aplicada', descartada: 'Descartada', substituida: 'Substituída por versão mais nova' };
async function secaoSincronizacao() {
  const s = await api('GET', '/api/escala/sincronizacao'), admin = EU.usuario.papel === 'admin';
  const pend = s.sincronizacoes.filter(x => x.status === 'pendente');
  const mapa = admin && s.pasta.configurada ? h('div', {}, h('h4', {}, 'Arquivos da pasta e estabelecimento correspondente'),
    s.pasta.arquivos.length ? h('div', { class: 'param-grade' }, s.pasta.arquivos.map(a => {
      const sel = h('select', { 'aria-label': `Estabelecimento do arquivo ${a.nome}`, dataset: { arquivo: a.nome } }, opcoes(LOJAS().map(l => [l.id, l.nome]), s.mapeamento[a.nome] || '', 'Não sincronizar'));
      return h('label', {}, h('span', {}, a.nome, h('span', { class: 'detalhe' }, ` • alterado em ${brHora(a.modificado_em)}`)), sel); })) : h('p', { class: 'muted' }, 'Nenhum arquivo JSON na pasta.'),
    h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: async ev => {
      const arquivos = {}; for (const sel of ev.target.closest('div').parentElement.querySelectorAll('select[data-arquivo]')) if (sel.value) arquivos[sel.dataset.arquivo] = sel.value;
      try { await api('PUT', '/api/escala/sincronizacao/mapeamento', { arquivos }); toast('Correspondência salva.'); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Salvar correspondência'),
      h('button', { type: 'button', class: 'primario', onclick: async () => { try { const v = await api('POST', '/api/escala/sincronizacao/verificar', {});
        const ROT = { sem_alteracao: 'sem alterações (fonte confirmada)', pendente: 'versão já pendente', nova_pendencia: 'nova versão detectada — aguarda confirmação', descartada_antes: 'versão descartada antes', erro: 'erro' };
        toast(v.resultados.length ? v.resultados.map(r => `${r.arquivo}: ${ROT[r.resultado]}${r.erro ? ` (${r.erro})` : ''}`).join(' | ') : 'Nenhum arquivo associado a um estabelecimento.'); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Verificar agora'))) : null;
  return h('div', { class: 'cartao' }, h('h3', {}, 'Escala 5×2 — sincronização semiautomática'),
    h('p', { class: 'muted' }, s.observacao),
    h('div', { class: `aviso${s.pasta.configurada ? ' ok' : ''}` }, s.pasta.configurada ? 'Pasta de sincronização configurada no servidor: versões novas são detectadas automaticamente e ficam pendentes de confirmação.' : s.pasta.motivo,
      s.ultimaVerificacao ? h('div', { class: 'detalhe' }, `Última verificação: ${brHora(s.ultimaVerificacao.em)}.`) : null),
    mapa,
    h('h4', {}, `Versões aguardando confirmação (${pend.length})`),
    pend.length ? h('ul', { class: 'lista-simples' }, pend.map(x => h('li', {}, h('strong', {}, nomeEst(x.estabelecimento_id)), ` — detectada em ${brHora(x.detectado_em)}${x.arquivo ? ` (${x.arquivo})` : ''} • `,
      `${x.resumo.alteracoes?.incluidos || 0} inclusão(ões), ${x.resumo.alteracoes?.alterados || 0} alteração(ões), ${x.resumo.alteracoes?.removidos || 0} remoção(ões) • ${x.resumo.divergencias || 0} divergência(s)`,
      admin ? [' ', botaoAcao('Revisar e confirmar', () => revisarSincronizacao(x.id))] : null))) : h('p', { class: 'muted' }, 'Nenhuma versão pendente.'),
    s.sincronizacoes.length ? h('details', {}, h('summary', {}, `Histórico de versões detectadas (${s.sincronizacoes.length})`), tabela([{ titulo: 'Detectada em', valor: x => brHora(x.detectado_em) }, { titulo: 'Loja', valor: x => nomeEst(x.estabelecimento_id) },
      { titulo: 'Origem', valor: x => x.origem === 'pasta' ? `Pasta (${x.arquivo})` : 'Envio manual' }, { titulo: 'Situação', valor: x => etiqueta(SINC_ROT[x.status], SINC_COR[x.status]) }, { titulo: 'Motivo', valor: x => x.motivo || '—' }], s.sincronizacoes)) : null);
}
async function revisarSincronizacao(id) {
  let x; try { x = await api('GET', `/api/escala/sincronizacoes/${id}`); } catch (e) { toast(erroTexto(e)); return; }
  const a = x.analise, alt = x.alteracoes, vinc = {}, saida = h('div'), motivo = h('textarea', { rows: 2, placeholder: 'Motivo do descarte (obrigatório para descartar).' });
  const funcs = (await api('GET', '/api/funcionarios', undefined, { loja: x.estabelecimento_id })).filter(f => f.estabelecimento_id === x.estabelecimento_id);
  const semVinculo = a.pessoas.filter(p => ['sugerido', 'sem_correspondencia'].includes(p.situacao));
  const d = dialogo(`Confirmar versão da escala — ${nomeEst(x.estabelecimento_id)}`, h('div', {},
    h('p', { class: 'muted' }, `Versão: ${a.versaoEscala || 'não informada no arquivo'} • atualização na fonte: ${a.atualizadoNaFonte ? brHora(a.atualizadoNaFonte) : 'não informada'} • período ${a.periodo.inicio ? `${br(a.periodo.inicio)} a ${br(a.periodo.fim)}` : '—'}`),
    h('div', { class: 'resumo' }, etiqueta(`${alt.incluidos} inclusão(ões)`, 'azul'), etiqueta(`${alt.alterados} alteração(ões)`, alt.alterados ? 'laranja' : 'neutro'), etiqueta(`${alt.removidos} remoção(ões)`, alt.removidos ? 'laranja' : 'neutro'),
      etiqueta(`${a.divergencias.length} divergência(s)`, a.divergencias.length ? 'laranja' : 'verde'), etiqueta(`${semVinculo.length} sem vínculo`, semVinculo.length ? 'laranja' : 'verde')),
    alt.exemplos.length ? h('details', { open: true }, h('summary', {}, 'Alterações (amostra)'), h('ul', { class: 'lista-simples' }, alt.exemplos.map(e => h('li', {}, `${e.funcionario || '—'} • ${br(e.data)}: ${e.texto}`)))) : null,
    a.divergencias.length ? h('details', {}, h('summary', {}, 'Divergências'), h('ul', { class: 'lista-simples' }, a.divergencias.map(v => h('li', {}, (v.funcionario ? v.funcionario + ': ' : '') + v.texto)))) : null,
    semVinculo.length ? h('div', {}, h('h4', {}, 'Funcionários da escala sem vínculo'), semVinculo.map(p => h('label', { class: 'linha-check' }, `${p.nome} (id ${p.idEscala}) → `,
      h('select', { 'aria-label': `Cadastro para ${p.nome}`, onchange: e => { vinc[p.idEscala] = e.target.value || undefined; } }, opcoes(funcs.filter(f => !f.id_escala_5x2).map(f => [f.id, f.nome]), '', 'Não vincular agora'))))) : null,
    a.semEscala.length ? h('p', { class: 'detalhe' }, `Cadastros da loja sem correspondência na escala: ${a.semEscala.map(p => p.nome).join(', ')}.`) : null,
    campo('Descartar esta versão', motivo), saida),
    [h('button', { class: 'primario', onclick: async () => { try { const r = await api('POST', `/api/escala/sincronizacoes/${id}/aplicar`, { vinculos: vinc }); toast(`Versão aplicada: ${r.dias} dia(s).`); d.close(); recarregar(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Confirmar e aplicar'),
     h('button', { class: 'perigo', onclick: async () => { try { await api('POST', `/api/escala/sincronizacoes/${id}/descartar`, { motivo: motivo.value }); toast('Versão descartada.'); d.close(); recarregar(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Descartar')]);
}

// ---------- BETA 0.6: DSR × segundo dia de folga (classificação humana) ----------
async function secaoDescansos() {
  const lojas = await api('GET', '/api/escala/descansos'), admin = EU.usuario.papel === 'admin';
  return h('div', { class: 'cartao' }, h('h3', {}, 'Descansos: DSR × segundo dia de folga'),
    h('p', { class: 'muted' }, 'A escala 2.36 registra as duas folgas da semana sem dizer qual é o DSR. A plataforma não presume: cada folga fica como "não identificada" até a administração classificar, com justificativa (ex.: conferência com o escritório contábil). Nenhum cálculo trabalhista é alterado.'),
    legendaDescansos(),
    lojas.map(l => h('div', {}, h('h4', {}, `${nomeEst(l.estabelecimento_id)} — ${br(l.inicio)} a ${br(l.fim)}`),
      h('div', { class: 'resumo' }, etiqueta(`DSR: ${l.total.dsr}`, 'azul'), etiqueta(`Segundo dia de folga: ${l.total.segunda_folga}`, 'azul'), etiqueta(`Não identificadas: ${l.total.nao_identificada}`, l.total.nao_identificada ? 'laranja' : 'verde')),
      l.pendentes.length ? h('details', {}, h('summary', {}, `Folgas a classificar (${l.pendentes.length})`), tabela([{ titulo: 'Funcionário', valor: x => x.nome }, { titulo: 'Data', valor: x => `${DIAS_SEM[diaSem(x.data)]} ${br(x.data)}` }, { titulo: 'Semana', valor: x => `de ${br(x.semana)}` },
        { titulo: '', valor: x => admin ? botaoAcao('Classificar', () => classificarDescanso(x)) : '' }], l.pendentes.slice(0, 40))) : h('p', { class: 'muted' }, l.total.dsr + l.total.segunda_folga ? 'Todas as folgas do período estão classificadas.' : 'Sem folgas importadas no período.'),
      l.pendentes.length > 40 ? h('p', { class: 'detalhe' }, `Mostrando 40 de ${l.pendentes.length}.`) : null)));
}
function classificarDescanso(x) {
  const tipo = h('select', { 'aria-label': 'Classificação' }, opcoes([['dsr', 'DSR (descanso semanal remunerado)'], ['segunda_folga', 'Segundo dia de folga'], ['nao_identificada', 'Manter não identificada']], 'dsr'));
  const just = h('textarea', { rows: 2, placeholder: 'Ex.: conferido com o escritório contábil em dd/mm.' }), comp = h('input', { type: 'checkbox' }), saida = h('div');
  const d = dialogo(`Classificar folga — ${x.nome}, ${br(x.data)}`, h('div', {}, campo('Classificação', tipo), campo('Justificativa (obrigatória)', just),
    h('label', { class: 'linha-check' }, comp, ' Classificar também a outra folga desta semana com o descanso complementar (somente se houver exatamente uma)'),
    h('p', { class: 'detalhe' }, 'A classificação fica registrada com autor e data, e não pode ser apagada; para corrigir, registre uma nova.'), saida),
    [h('button', { class: 'primario', onclick: async () => { try { const r = await api('POST', '/api/escala/descansos', { funcionario_id: x.funcionario_id, data: x.data, descanso: tipo.value, justificativa: just.value, complementar: comp.checked });
      toast(`Classificado: ${r.classificados.map(c => `${br(c.data)} ${DESC_CURTO[c.descanso]}`).join(', ')}${r.avisos.length ? ' • ' + r.avisos.join(' ') : ''}`); d.close(); recarregar(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Registrar')]);
}

// ---------- Identidade institucional dos certificados (administração; base local privada) ----------
const telaCertificadosBase = TELAS.certificados;
TELAS.certificados = async function () { const base = await telaCertificadosBase(); return EU.usuario.papel === 'admin' ? [...base, await secaoIdentidade()] : base; };
async function secaoIdentidade() {
  const id = await api('GET', '/api/certificados/identidade');
  const novo = { signatarios: [{}, {}, {}] };
  const lerArq = (inp, alvo, chave, previa) => { inp.onchange = () => { const f = inp.files[0]; if (!f) return; if (f.size > 700 * 1024) { toast('Imagem acima de 700 KB.'); inp.value = ''; return; }
    const r = new FileReader(); r.onload = () => { alvo[chave] = r.result; trocar(previa, h('img', { src: r.result, alt: 'Pré-visualização' })); }; r.readAsDataURL(f); }; };
  const instituicao = h('input', { value: id.instituicao || '', maxLength: 120 }), subtitulo = h('input', { value: id.subtitulo || '', maxLength: 60 });
  const modelo = h('select', {}, opcoes([['classico', 'Clássico (molduras e ornamentos)'], ['sobrio', 'Sóbrio (moldura simples)']], id.modelo));
  const margem = h('select', {}, opcoes([['padrao', 'Padrão'], ['ampliada', 'Ampliada (impressoras que cortam a borda)']], id.impressao.margem));
  const chk = (k, rot) => { const c = h('input', { type: 'checkbox', checked: id.impressao[k] !== false }); return [c, h('label', { class: 'linha-check' }, c, ' ', rot)]; };
  const [selos, selosL] = chk('selos', 'Selos de medalha'), [lema, lemaL] = chk('lema', 'Lema da Missão Mundial'), [orn, ornL] = chk('ornamentos', 'Ornamentos nos cantos');
  const imgBloco = (rot, atual, alvo, chave) => { const prev = h('div', { class: 'previa-img' }, atual ? h('img', { src: atual.previa, alt: rot }) : h('span', { class: 'detalhe' }, 'Nenhum arquivo')), inp = h('input', { type: 'file', accept: 'image/png,image/jpeg', 'aria-label': rot });
    lerArq(inp, alvo, chave, prev);
    return h('div', { class: 'img-campo' }, h('label', {}, rot), prev, inp, atual ? h('button', { type: 'button', class: 'link', onclick: () => { alvo[chave] = null; trocar(prev, h('span', { class: 'detalhe' }, 'Será removido ao salvar')); } }, 'Remover') : null); };
  const sigs = id.signatarios.map((s, i) => { const papel = h('input', { value: s.papel, maxLength: 40 }), nome = h('input', { value: s.nome, maxLength: 120, placeholder: 'Nome completo' }), cargo = h('input', { value: s.cargo, maxLength: 120 });
    return { papel, nome, cargo, el: h('fieldset', { class: 'signatario' }, h('legend', {}, `Signatário ${i + 1}`), campo('Papel', papel), campo('Nome completo', nome), campo('Cargo', cargo), imgBloco('Imagem da assinatura (autorizada)', s.assinatura, novo.signatarios[i], 'assinatura')) }; });
  const saida = h('div');
  return h('section', { class: 'cartao' }, h('h2', {}, 'Identidade institucional dos certificados'),
    h('div', { class: 'aviso' }, 'Configuração privada da administração: gravada apenas na base local, nunca no repositório público. Envie somente arquivos de assinatura autorizados — o sistema não cria assinaturas. Numeração, QR Code, histórico e livro de registros não mudam.'),
    id.pendencias.length ? h('p', { class: 'detalhe' }, `Pendente: ${id.pendencias.join('; ')}.`) : h('p', { class: 'detalhe' }, 'Identidade completa.'),
    h('div', { class: 'form-grade' }, campo('Instituição (rodapé)', instituicao), campo('Título superior', subtitulo), campo('Modelo visual', modelo), campo('Margem de impressão', margem), h('div', { class: 'largura-total linha-acoes' }, selosL, lemaL, ornL),
      h('div', { class: 'largura-total' }, imgBloco('Logomarca oficial', id.logo, novo, 'logo'))),
    h('div', { class: 'grade-signatarios' }, sigs.map(s => s.el)), saida,
    h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', type: 'button', onclick: async () => {
      try { await api('PUT', '/api/certificados/identidade', { instituicao: instituicao.value, subtitulo: subtitulo.value, modelo: modelo.value, impressao: { margem: margem.value, selos: selos.checked, lema: lema.checked, ornamentos: orn.checked },
          ...(novo.logo !== undefined ? { logo: novo.logo } : {}), signatarios: sigs.map((s, i) => ({ papel: s.papel.value, nome: s.nome.value, cargo: s.cargo.value, ...(novo.signatarios[i].assinatura !== undefined ? { assinatura: novo.signatarios[i].assinatura } : {}) })) });
        toast('Identidade salva.'); recarregar(); }
      catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
    } }, 'Salvar identidade'), h('a', { class: 'botao', href: '/api/certificados/modelo.pdf', target: '_blank', rel: 'noopener' }, 'Pré-visualizar PDF (modelo sem valor)')));
}
