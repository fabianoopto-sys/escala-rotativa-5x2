'use strict';
// Academia 2.1 — Aula Mundial (renderização nativa e segura), Mundial Lab, Meus Talentos, formação (matrícula, situação, prática, propostas de certificação).
// Segurança: todo texto vindo do servidor entra como nó de texto (h() usa createTextNode); nunca innerHTML. Sem URLs externas: vídeo e legenda só da biblioteca.
/* global TELAS, EU, recarregar */
const { api: apiF, h: hF, toast: toastF, erroTexto: errF, dialogo: dlgF, etiqueta: etqF, detalhe: detF, botaoAcao: btnF, tabela: tabF, campo: cmpF, br: brF, opcoes: opcF } = PM;

// ---------- Mundial Lab ----------
// Campos, rótulos, tipo (matemático × demonstrativo), hipóteses e portão vêm do catálogo do servidor (uma única fonte).
let LAB_CAT = null;
const catalogoLab = () => (LAB_CAT = LAB_CAT || apiF('GET', '/api/lab/simuladores').catch(e => { LAB_CAT = null; throw e; }));
const LAB_TIPO = { matematico: ['Simulador matemático', 'azul'], demonstrativo: ['Ferramenta demonstrativa', 'laranja'] };
const fmtNum = v => typeof v === 'number' ? v.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) : String(v);
function valorLab(k, v) {
  if (v === null || v === undefined) return '—';
  if (k === 'transposta' && typeof v === 'object') return `esf. ${fmtNum(v.esferico)} • cil. ${fmtNum(v.cilindrico)} • eixo ${v.eixo}`;
  if (k === 'classes' && Array.isArray(v)) return hF('ul', { class: 'lista-simples' }, v.map(c => hF('li', {}, `Classe ${c.classe}: ${c.itens} item(ns), ${fmtNum(c.participacao)}% do total`)));
  if (k === 'itens' && Array.isArray(v)) return hF('div', { class: 'tabela-rolagem' }, hF('table', { class: 'tabela lab-tabela' }, hF('thead', {}, hF('tr', {}, ['Item', 'Valor', '%', '% acumulado', 'Classe'].map(t => hF('th', { scope: 'col' }, t)))),
    hF('tbody', {}, v.map(x => hF('tr', {}, hF('td', {}, x.nome), hF('td', {}, fmtNum(x.valor)), hF('td', {}, fmtNum(x.participacao)), hF('td', {}, fmtNum(x.acumulado)), hF('td', {}, x.classe))))));
  if (typeof v === 'object') return JSON.stringify(v);
  return fmtNum(v);
}
function formLab(s) {
  const saida = hF('div', { class: 'lab-saida', 'aria-live': 'polite' }), ins = {};
  const campos = s.campos.map(c => {
    const el = c.tipo === 'texto' ? hF('textarea', { rows: 6, spellcheck: false, autocomplete: 'off' })
      : c.tipo === 'opcao' ? hF('select', {}, c.opcoes.map(([v, t]) => hF('option', { value: v }, t)))
      : hF('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off' });
    ins[c.k] = el;
    return hF('label', { class: `lab-campo${c.tipo === 'texto' ? ' lab-campo-largo' : ''}` }, hF('span', {}, c.rotulo), el);
  });
  const calcular = async ev => { ev.preventDefault();
    const dados = Object.fromEntries(Object.entries(ins).filter(([, el]) => el.value.trim() !== '').map(([k, el]) => [k, el.value.trim()]));
    try { const r = await apiF('POST', `/api/lab/${s.id}`, dados);
      saida.replaceChildren(hF('dl', { class: 'lab-resultado' }, Object.entries(r.resultado).flatMap(([k, v]) => k === 'original' ? [] : [hF('dt', {}, s.rotulos?.[k] || k), hF('dd', {}, valorLab(k, v))])));
    } catch (e) { saida.replaceChildren(hF('p', { class: 'erro-texto', role: 'alert' }, errF(e))); } };
  const [tipoTxt, tipoCor] = LAB_TIPO[s.tipo] || ['Simulador', 'neutro'];
  return hF('form', { class: 'lab-form', onsubmit: calcular }, hF('h3', {}, s.titulo),
    hF('p', {}, etqF(tipoTxt, tipoCor), ' ', s.portao !== 'editorial' ? etqF(`Em validação (${s.portao === 'especialista' ? 'especialista' : s.portao})`, 'neutro') : null),
    hF('details', { class: 'lab-hipoteses' }, hF('summary', {}, 'Hipóteses e limites do cálculo'), hF('ul', {}, (s.hipoteses || []).map(t => hF('li', {}, t)))),
    hF('div', { class: 'grade-form' }, campos), hF('div', { class: 'linha-acoes' }, hF('button', { type: 'submit', class: 'primario' }, 'Calcular')), saida);
}
// Usado dentro da aula (bloco "lab"): monta o formulário assim que o catálogo chega.
function simuladorLab(id) {
  const caixa = hF('div', { class: 'lab-caixa' }, hF('p', { class: 'muted' }, 'Carregando simulador…'));
  catalogoLab().then(cat => { const s = cat.find(x => x.id === id); caixa.replaceChildren(s ? formLab(s) : hF('p', { class: 'muted' }, 'Simulador indisponível.')); })
    .catch(e => caixa.replaceChildren(hF('p', { class: 'erro-texto', role: 'alert' }, errF(e))));
  return caixa;
}
TELAS.lab = async function () {
  const sims = await catalogoLab();
  const grupo = (tipo, titulo, texto) => { const xs = sims.filter(s => s.tipo === tipo); return xs.length ? [hF('h2', {}, titulo), hF('p', { class: 'muted' }, texto), ...xs.map(s => hF('section', { class: 'cartao' }, formLab(s)))] : []; };
  return [hF('h1', {}, 'Mundial Lab'), hF('p', { class: 'muted' }, 'Simuladores para praticar cálculos e conceitos do dia a dia. Os resultados são educativos: não substituem a tabela de preços, a política comercial, o manual do fabricante nem a orientação de um profissional habilitado.'),
    ...grupo('matematico', 'Simuladores matemáticos', 'Cálculo exato a partir dos dados informados.'),
    ...grupo('demonstrativo', 'Ferramentas demonstrativas', 'Modelos simplificados para entender um conceito. Leia as hipóteses: não servem para indicar produto, prometer resultado ou interpretar receita.')];
};

// ---------- Mundial Cinema: storyboard animado (pictogramas nativos; o conteúdo só escolhe o nome) ----------
const PICTO = {
  loja: [['rect', { x: 20, y: 30, width: 80, height: 42 }], ['path', { d: 'M14 30 L24 12 H96 L106 30 Z' }], ['rect', { x: 50, y: 46, width: 20, height: 26 }], ['rect', { x: 28, y: 40, width: 14, height: 12 }], ['rect', { x: 78, y: 40, width: 14, height: 12 }]],
  atendimento: [['circle', { cx: 40, cy: 26, r: 9 }], ['path', { d: 'M24 68 C24 48 56 48 56 68' }], ['circle', { cx: 82, cy: 26, r: 9 }], ['path', { d: 'M66 68 C66 48 98 48 98 68' }], ['path', { d: 'M54 40 H68', class: 'seq-anim' }]],
  conversa: [['path', { d: 'M12 14 H64 V44 H34 L24 54 V44 H12 Z' }], ['path', { d: 'M56 34 H108 V64 H96 V74 L86 64 H56 Z', class: 'seq-anim' }]],
  lente: [['ellipse', { cx: 60, cy: 40, rx: 12, ry: 30 }], ['path', { d: 'M6 22 L48 34 M6 40 H48 M6 58 L48 46' }], ['path', { d: 'M72 34 L112 40 M72 40 H112 M72 46 L112 40', class: 'seq-anim' }]],
  oculos: [['circle', { cx: 36, cy: 42, r: 18 }], ['circle', { cx: 84, cy: 42, r: 18 }], ['path', { d: 'M54 40 Q60 32 66 40 M18 38 L6 30 M102 38 L114 30' }]],
  relogio: [['rect', { x: 50, y: 4, width: 20, height: 14 }], ['rect', { x: 50, y: 62, width: 20, height: 14 }], ['circle', { cx: 60, cy: 40, r: 24 }], ['path', { d: 'M60 40 V24', class: 'seq-anim seq-gira' }], ['path', { d: 'M60 40 H72' }]],
  joia: [['circle', { cx: 60, cy: 50, r: 20 }], ['path', { d: 'M48 26 L54 14 H66 L72 26 L60 36 Z', class: 'seq-anim' }]],
  presente: [['rect', { x: 26, y: 32, width: 68, height: 40 }], ['rect', { x: 20, y: 22, width: 80, height: 12 }], ['path', { d: 'M60 22 V72 M60 22 C48 6 36 16 60 22 C84 16 72 6 60 22', class: 'seq-anim' }]],
  caneta: [['path', { d: 'M30 66 L88 12 L100 24 L42 78 Z' }], ['path', { d: 'M30 66 L24 84 L42 78', class: 'seq-anim' }]],
  casa: [['path', { d: 'M16 40 L60 8 L104 40' }], ['rect', { x: 28, y: 38, width: 64, height: 36 }], ['rect', { x: 52, y: 52, width: 16, height: 22 }]],
  grafico: [['path', { d: 'M14 8 V72 H110' }], ['rect', { x: 26, y: 48, width: 14, height: 24 }], ['rect', { x: 50, y: 34, width: 14, height: 38 }], ['rect', { x: 74, y: 20, width: 14, height: 52, class: 'seq-anim' }]],
  documento: [['path', { d: 'M34 6 H76 L90 20 V76 H34 Z' }], ['path', { d: 'M44 30 H80 M44 42 H80 M44 54 H70', class: 'seq-anim' }]],
  equipe: [['circle', { cx: 30, cy: 30, r: 8 }], ['circle', { cx: 60, cy: 24, r: 9 }], ['circle', { cx: 90, cy: 30, r: 8 }], ['path', { d: 'M16 66 C16 48 44 48 44 66 M44 62 C44 40 76 40 76 62 M76 66 C76 48 104 48 104 66' }]],
  alerta: [['path', { d: 'M60 8 L108 72 H12 Z' }], ['path', { d: 'M60 30 V50 M60 58 V62', class: 'seq-anim' }]],
  confere: [['circle', { cx: 60, cy: 40, r: 30 }], ['path', { d: 'M44 40 L56 52 L78 28', class: 'seq-anim' }]],
  calendario: [['rect', { x: 22, y: 14, width: 76, height: 60 }], ['path', { d: 'M22 30 H98 M40 8 V20 M80 8 V20' }], ['rect', { x: 34, y: 40, width: 12, height: 10, class: 'seq-anim' }], ['rect', { x: 54, y: 40, width: 12, height: 10 }], ['rect', { x: 74, y: 40, width: 12, height: 10 }]],
};
function pictograma(nome) {
  const s = PM.svg;
  return s('svg', { viewBox: '0 0 120 86', class: 'seq-picto', 'aria-hidden': 'true', focusable: 'false' }, (PICTO[nome] || PICTO.documento).map(([t, a]) => s(t, a)));
}
const PLANO_TXT = { geral: 'Plano geral', medio: 'Plano médio', detalhe: 'Detalhe' };
function sequenciaView(b, aoAvancar) {
  let atual = 0;
  const palco = hF('div', { class: 'seq-palco', 'aria-live': 'polite' }), contador = hF('span', { class: 'detalhe' });
  const ant = hF('button', { type: 'button', onclick: () => ir(atual - 1) }, '◀ Anterior'), prox = hF('button', { type: 'button', class: 'primario', onclick: () => ir(atual + 1) }, 'Próximo ▶');
  const ir = i => { atual = Math.max(0, Math.min(b.quadros.length - 1, i)); const q = b.quadros[atual];
    palco.replaceChildren(hF('figure', { class: `seq-quadro seq-${q.plano || 'medio'}` }, pictograma(q.visual),
      hF('figcaption', {}, hF('strong', {}, q.titulo), q.legenda ? hF('span', { class: 'seq-legenda' }, q.legenda) : null, hF('span', { class: 'detalhe' }, PLANO_TXT[q.plano || 'medio'])),
      hF('p', { class: 'seq-narracao' }, q.narracao)));
    contador.textContent = `Quadro ${atual + 1} de ${b.quadros.length}`; ant.disabled = atual === 0; prox.disabled = atual === b.quadros.length - 1;
    if (atual === b.quadros.length - 1) aoAvancar(); };
  ir(0);
  return [hF('h3', {}, b.titulo), hF('p', { class: 'detalhe' }, 'Storyboard animado: não é um vídeo gravado. Avance no seu ritmo; a narração de cada quadro aparece em texto.'), palco,
    hF('div', { class: 'linha-acoes seq-controles' }, ant, contador, prox),
    hF('details', {}, hF('summary', {}, 'Transcrição completa'), hF('ol', {}, b.quadros.map(q => hF('li', {}, hF('strong', {}, q.titulo), ' — ', q.narracao))))];
}

// ---------- Aula Mundial ----------
function renderAulaMundial(x) {
  const doc = x.estrutura, blocos = doc.blocos, respostas = {};
  let etapa = 0, salvarTimer = null;
  const progresso = hF('progress', { max: blocos.length, value: 0, 'aria-label': 'Progresso na aula' });
  const salvar = (concluir = false) => { clearTimeout(salvarTimer); salvarTimer = setTimeout(async () => {
    try { await apiF('PUT', `/api/meu/atividades/${x.id}`, { etapa, total: blocos.length, respostas, concluir }); if (concluir) toastF('Aula registrada como concluída. Bom trabalho!'); } catch (e) { toastF(errF(e)); } }, concluir ? 0 : 400); };
  const avancar = i => { if (i + 1 > etapa) { etapa = Math.min(i + 1, blocos.length); progresso.value = etapa; salvar(); } };
  const lista = t => hF('ul', {}, t.map(s => hF('li', {}, s)));
  const R = {
    introducao: b => [hF('p', { class: 'aula-intro' }, b.texto)],
    objetivo: b => [hF('h3', {}, 'Objetivos'), lista(b.itens)],
    texto: b => [b.titulo ? hF('h3', {}, b.titulo) : null, ...b.paragrafos.map(p => hF('p', {}, p))],
    exemplo: b => [hF('h3', {}, b.titulo || 'Exemplo'), hF('p', {}, b.texto)],
    aviso: b => [hF('p', { class: 'aula-aviso', role: 'note' }, b.texto)],
    decisao: (b, i) => { const fb = hF('p', { class: 'aula-feedback', 'aria-live': 'polite' });
      return [hF('h3', {}, 'Decisão'), hF('p', {}, b.pergunta), hF('div', { class: 'aula-opcoes', role: 'group', 'aria-label': b.pergunta }, b.opcoes.map((o, j) => hF('button', { type: 'button', class: 'aula-opcao',
        onclick: ev => { respostas[`b${i}`] = j; fb.replaceChildren(etqF(o.adequada ? 'Adequada' : 'Reveja', o.adequada ? 'verde' : 'laranja'), ' ', o.feedback);
          ev.currentTarget.parentNode.querySelectorAll('button').forEach(bt => bt.setAttribute('aria-pressed', String(bt === ev.currentTarget))); avancar(i); } }, o.texto))), fb,
        hF('p', { class: 'detalhe' }, 'Atividade formativa: serve para aprender, não gera nota.')]; },
    recuperacao: (b, i) => { const d = hF('details', { ontoggle: () => { if (d.open) avancar(i); } }, hF('summary', {}, 'Mostrar uma resposta possível'), hF('p', {}, b.resposta));
      return [hF('h3', {}, 'Recupere de memória'), hF('p', {}, b.pergunta), hF('p', { class: 'detalhe' }, 'Tente responder sozinho antes de abrir.'), d]; },
    exercicio: (b, i) => [hF('h3', {}, 'Exercício'), hF('p', {}, b.enunciado), hF('p', { class: 'detalhe' }, 'Confira a sua resposta com os critérios:'),
      hF('ul', { class: 'aula-criterios' }, b.criterios.map((c, j) => hF('li', {}, hF('label', {}, hF('input', { type: 'checkbox', onchange: ev => { respostas[`b${i}c${j}`] = ev.target.checked; avancar(i); } }), ' ', c))))],
    pratica: b => [hF('h3', {}, 'Prática observável'), hF('p', {}, b.descricao), lista(b.criterios), hF('p', { class: 'detalhe' }, 'A prática é observada e registrada pela liderança ou por avaliador autorizado, dentro da jornada.')],
    revisao: b => [hF('h3', {}, 'Revisão'), lista(b.pontos)],
    cartoes: (b, i) => [hF('h3', {}, b.titulo || 'Cartões de revisão'), hF('div', { class: 'aula-cartoes' }, b.cartoes.map(c => { const verso = hF('p', { class: 'cartao-verso', hidden: true }, c.verso);
      return hF('div', { class: 'aula-cartao' }, hF('p', { class: 'cartao-frente' }, c.frente), verso, hF('button', { type: 'button', onclick: ev => { verso.hidden = !verso.hidden; ev.currentTarget.textContent = verso.hidden ? 'Virar' : 'Ocultar'; avancar(i); } }, 'Virar')); }))],
    lab: b => [hF('p', {}, b.orientacao), simuladorLab(b.simulador)],
    video: b => [hF('h3', {}, b.titulo), hF('video', { controls: true, preload: 'metadata', class: 'aula-video', src: `/api/academia/arquivos/${b.arquivo_id}` },
      b.legenda_arquivo_id ? hF('track', { kind: 'captions', srclang: 'pt-BR', label: 'Português', src: `/api/academia/arquivos/${b.legenda_arquivo_id}`, default: true }) : null),
      hF('details', {}, hF('summary', {}, 'Transcrição'), hF('p', {}, b.transcricao))],
    sequencia: (b, i) => sequenciaView(b, () => avancar(i)),
  };
  const secoes = blocos.map((b, i) => hF('section', { class: `aula-bloco aula-${b.tipo}`, 'data-indice': i }, ...(R[b.tipo] ? R[b.tipo](b, i) : [])));
  const raiz = hF('div', { class: 'aula-mundial' }, hF('div', { class: 'aula-topo' }, progresso, hF('span', { class: 'detalhe' }, `Versão ${x.versao}`)), ...secoes,
    hF('div', { class: 'linha-acoes' }, hF('button', { type: 'button', class: 'primario', onclick: () => { etapa = blocos.length; progresso.value = etapa; salvar(true); } }, 'Concluir esta aula')));
  apiF('GET', `/api/meu/atividades/${x.id}`).then(r => {
    if (r.aviso) raiz.prepend(hF('p', { class: 'aula-aviso', role: 'note' }, r.aviso));
    if (r.registro) { etapa = r.registro.etapa; progresso.value = etapa; Object.assign(respostas, r.registro.respostas_formativas || {});
      if (etapa > 0 && etapa < blocos.length) raiz.prepend(hF('p', { class: 'detalhe' }, `Você parou na etapa ${etapa} de ${blocos.length}. `, hF('button', { type: 'button', onclick: () => secoes[Math.min(etapa, secoes.length - 1)].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, 'Continuar de onde parei'))); }
  }).catch(() => null);
  return raiz;
}

// ---------- Minha Academia: situação no curso, matrícula e revisões ----------
const SIT_PRATICA = { sem_registro: 'Ainda não observada', pendente: 'Pendente (sem oportunidade de observar)', em_desenvolvimento: 'Em desenvolvimento', validada: 'Validada', criterios_desatualizados: 'Critérios desatualizados', sem_criterio_aplicavel: 'Sem critério aplicável' };
function estadoCursoView(e) {
  const linha = (rot, ok, txt) => hF('li', {}, etqF(ok ? 'Atendido' : 'Pendente', ok ? 'verde' : 'neutro'), ' ', hF('strong', {}, rot), ' — ', txt);
  const R = e.requisitos;
  return hF('div', {}, hF('ul', { class: 'lista-simples' },
    linha('Estudo (autodeclarado)', e.estudo.concluido, `${e.estudo.concluidas} de ${e.estudo.aulas} aula(s)`),
    R?.prova ? linha('Avaliação', e.avaliacao.aprovada, e.avaliacao.nota == null ? 'ainda não realizada' : `nota ${String(e.avaliacao.nota).replace('.', ',')} (mínimo ${R.prova.nota_min})`) : null,
    R?.pratica ? linha('Prática observada', e.pratica.situacao === 'validada', SIT_PRATICA[e.pratica.situacao] || e.pratica.situacao) : null),
    hF('p', {}, e.apto ? etqF('Requisitos atendidos', 'verde') : etqF('Em formação', 'azul')), e.faltando.length ? hF('ul', { class: 'detalhe' }, e.faltando.map(f => hF('li', {}, f))) : null,
    hF('p', { class: 'detalhe' }, e.observacao));
}
async function minhaSituacaoCurso(c) {
  try {
    const e = await apiF('GET', `/api/meu/formacao/cursos/${c.id}`);
    const d = dlgF(`Minha situação — ${c.titulo}`, hF('div', {}, e.matricula ? hF('p', {}, etqF('Matriculado(a)', 'verde'), ` desde ${brF(e.matricula.criada_em)} (versão ${e.matricula.versao_curso} do curso)`) : hF('p', { class: 'muted' }, 'Você ainda não está matriculado(a) neste curso.'),
      estadoCursoView(e)), [!e.matricula ? hF('button', { class: 'primario', onclick: async () => { try { await apiF('POST', '/api/meu/formacao/matriculas', { curso_id: c.id }); toastF('Matrícula registrada.'); d.close(); } catch (er) { toastF(errF(er)); } } }, 'Matricular-me') : null]);
  } catch (er) { toastF(errF(er)); }
}
function programarRevisoes(aula) {
  const marc = [1, 3, 7, 15, 30].map(n => [n, hF('input', { type: 'checkbox', checked: [1, 7, 30].includes(n) })]);
  const d = dlgF(`Revisões — ${aula.titulo}`, hF('div', {}, hF('p', {}, 'Opcional: escolha quando quer revisar esta aula. As revisões aparecem na Minha Academia; não geram nota nem cobrança.'),
    hF('div', { class: 'linha-acoes' }, marc.map(([n, el]) => hF('label', { class: 'opcao-check' }, el, ` ${n} dia${n > 1 ? 's' : ''}`)))),
  [hF('button', { class: 'primario', onclick: async () => { try { await apiF('POST', '/api/meu/revisoes', { no_id: aula.id, dias: marc.filter(([, el]) => el.checked).map(([n]) => n) }); toastF('Revisões programadas.'); d.close(); } catch (er) { toastF(errF(er)); } } }, 'Programar')]);
}
async function cartaoRevisoes() {
  const f = await apiF('GET', '/api/meu/formacao').catch(() => null);
  if (!f) return null;
  const hoje = PM.hojeLocal(), pend = f.revisoes.filter(r => !r.feita_em);
  return hF('section', { class: 'cartao' }, hF('h2', {}, 'Minhas revisões e matrículas'),
    pend.length ? hF('ul', { class: 'lista-simples' }, pend.map(r => hF('li', {}, hF('strong', {}, r.titulo), ` — ${r.previsto_para <= hoje ? 'para hoje' : 'em ' + brF(r.previsto_para)} `,
      btnF('Revisei', async () => { try { await apiF('POST', `/api/meu/revisoes/${r.id}/feita`, {}); recarregar(); } catch (e) { toastF(errF(e)); } })))) : hF('p', { class: 'muted' }, 'Nenhuma revisão programada. Ao concluir uma aula, você pode programar revisões (opcional).'),
    f.matriculas.filter(m => m.status === 'ativa').length ? hF('p', { class: 'detalhe' }, `Matrículas ativas: ${f.matriculas.filter(m => m.status === 'ativa').map(m => m.curso + (m.curso_atualizado ? ' (curso atualizado)' : '')).join('; ')}`) : null);
}

// ---------- Meus Talentos (voluntário e privado) ----------
TELAS.talentos = async function () {
  const t = await apiF('GET', '/api/meu/talentos');
  const out = [hF('h1', {}, 'Meus Talentos'), hF('p', { class: 'aviso-privacidade' }, t.aviso)];
  // Compartilhamento granular e revogável.
  const chave = (escopo, rot) => hF('label', { class: 'opcao-check' }, hF('input', { type: 'checkbox', checked: t.compartilhamentos[escopo], onchange: async ev => {
    try { await apiF('POST', '/api/meu/talentos/compartilhamentos', { escopo, ativo: ev.target.checked }); toastF(ev.target.checked ? 'Compartilhado com a liderança.' : 'Compartilhamento revogado.'); } catch (e) { ev.target.checked = !ev.target.checked; toastF(errF(e)); } } }), ` ${rot}`);
  out.push(hF('section', { class: 'cartao' }, hF('h2', {}, 'O que a liderança pode ver'), hF('p', { class: 'detalhe' }, 'Nada é compartilhado sem a sua escolha. Reflexões são sempre privadas. Você pode revogar a qualquer momento.'),
    hF('div', { class: 'linha-acoes' }, chave('preferencias', 'Resumo das minhas preferências'), chave('pdi', 'Meu PDI'))));
  // Preferências.
  if (!t.instrumento) out.push(hF('section', { class: 'cartao' }, hF('h2', {}, 'Preferências de trabalho'), hF('p', { class: 'muted' }, 'O questionário ainda não foi disponibilizado pela administração.')));
  else {
    const atual = t.respostas?.valores || {}, sel = {};
    const opcoesItem = i => { const s = hF('select', { 'aria-label': i.texto }, hF('option', { value: '' }, 'Pular'), ...Object.entries(t.instrumento.escala).map(([v, r]) => hF('option', { value: v, selected: String(atual[i.id]) === v }, `${v} — ${r}`)),
      ...Object.entries(t.instrumento.opcoes_adicionais).map(([v, r]) => hF('option', { value: v, selected: atual[i.id] === v }, r))); sel[i.id] = s; return s; };
    const grupos = Object.entries(t.instrumento.dimensoes).map(([cod, d]) => hF('fieldset', { class: 'tal-grupo' }, hF('legend', {}, d.nome),
      t.instrumento.itens.filter(i => i.dimensao === cod).map(i => hF('div', { class: 'tal-item' }, hF('span', {}, i.texto), opcoesItem(i)))));
    out.push(hF('section', { class: 'cartao' }, hF('h2', {}, 'Preferências de trabalho'), hF('p', { class: 'detalhe' }, 'Responda só o que quiser. Não há respostas certas ou erradas, nem pontuação.'), ...grupos,
      hF('div', { class: 'linha-acoes' }, hF('button', { class: 'primario', onclick: async () => {
        const respostas = Object.fromEntries(Object.entries(sel).filter(([, s]) => s.value).map(([k, s]) => [k, /^\d$/.test(s.value) ? Number(s.value) : s.value]));
        try { const r = await apiF('POST', '/api/meu/talentos/preferencias', { respostas }); toastF(`Versão ${r.versao} registrada.`); recarregar(); } catch (e) { toastF(errF(e)); } } }, 'Registrar respostas')),
      t.respostas ? hF('div', {}, hF('h3', {}, `Resumo literal (versão ${t.respostas.versao}, ${brF(t.respostas.registrado_em)})`),
        hF('ul', { class: 'lista-simples' }, t.respostas.resumo.map(d => hF('li', {}, hF('strong', {}, d.dimensao), ': ', d.itens.map(i => `${i.texto} — ${i.resposta}`).join(' • '))))) : null,
      t.historico_respostas.length > 1 ? hF('p', { class: 'detalhe' }, `Histórico: ${t.historico_respostas.length} versões preservadas.`) : null));
  }
  // Reflexões privadas.
  out.push(hF('section', { class: 'cartao' }, hF('h2', {}, 'Reflexões (opcionais e privadas)'), hF('p', { class: 'detalhe' }, 'Somente você vê. Não registre dados de saúde, de clientes ou de terceiros.'),
    ...t.reflexoes.map(q => { const ult = q.versoes[q.versoes.length - 1], ta = hF('textarea', { rows: 2, maxlength: 2000, 'aria-label': q.pergunta }); ta.value = ult?.texto || '';
      return hF('div', { class: 'tal-reflexao' }, hF('label', {}, hF('strong', {}, q.pergunta)), detF(q.apoio), ta, hF('div', { class: 'linha-acoes' },
        btnF('Salvar reflexão', async () => { try { await apiF('POST', '/api/meu/talentos/reflexoes', { pergunta: q.id, texto: ta.value }); toastF('Reflexão salva (versão anterior preservada).'); } catch (e) { toastF(errF(e)); } }),
        q.versoes.length ? hF('span', { class: 'detalhe' }, `${q.versoes.length} versão(ões)`) : null)); })));
  // PDI.
  const formPdi = (plano = null) => { const ins = Object.fromEntries(t.pdi.campos.map(c => { const ta = hF('textarea', { rows: 2, maxlength: 1000 }); ta.value = plano?.campos[c.id] || ''; return [c.id, ta]; }));
    const sit = hF('select', {}, ...opcF([['ativo', 'Ativo'], ['concluido', 'Concluído'], ['encerrado', 'Encerrado']], plano?.situacao || 'ativo'));
    const d = dlgF(plano ? 'Revisar meu PDI' : 'Novo PDI', hF('div', { class: 'grade-form' }, t.pdi.campos.map(c => cmpF(c.rotulo + (c.obrigatorio ? ' *' : ''), ins[c.id])), cmpF('Situação', sit)),
      [hF('button', { class: 'primario', onclick: async () => { try { await apiF('POST', '/api/meu/talentos/pdi', { pdi_id: plano?.pdi_id, situacao: sit.value, campos: Object.fromEntries(Object.entries(ins).map(([k, el]) => [k, el.value])) }); toastF('PDI salvo (versão anterior preservada).'); d.close(); recarregar(); } catch (e) { toastF(errF(e)); } } }, 'Salvar')]); };
  out.push(hF('section', { class: 'cartao' }, hF('h2', {}, 'Meu PDI (plano de desenvolvimento individual)'), hF('p', { class: 'detalhe' }, 'Você escolhe o objetivo. Ciclo sugerido de 30/60/90 dias, com prazos flexíveis.'),
    t.pdi.planos.length ? hF('ul', { class: 'lista-simples' }, t.pdi.planos.map(p => hF('li', {}, hF('strong', {}, p.campos.objetivo), ` — ${p.situacao}, versão ${p.versao} (${brF(p.registrado_em)}) `, btnF('Revisar', () => formPdi(p)),
      btnF('Pedir esclarecimento', () => { const ta = hF('textarea', { rows: 3, maxlength: 1000 }); const d = dlgF('Pedido de esclarecimento', cmpF('O que você gostaria de esclarecer?', ta), [hF('button', { class: 'primario', onclick: async () => { try { await apiF('POST', '/api/meu/talentos/esclarecimentos', { pdi_id: p.pdi_id, texto: ta.value }); toastF('Pedido registrado.'); d.close(); recarregar(); } catch (e) { toastF(errF(e)); } } }, 'Enviar')]); })))) : hF('p', { class: 'muted' }, 'Nenhum PDI registrado.'),
    hF('div', { class: 'linha-acoes' }, hF('button', { onclick: () => formPdi() }, 'Novo PDI')),
    t.mensagens.length ? hF('div', {}, hF('h3', {}, 'Mensagens'), hF('ul', { class: 'lista-simples' }, t.mensagens.map(m => hF('li', {}, etqF(m.papel === 'lideranca' ? 'Liderança' : 'Você', m.papel === 'lideranca' ? 'azul' : 'neutro'), ` ${brF(m.criado_em)} — ${m.texto}`)))) : null));
  return out;
};

// ---------- Liderança: Talentos compartilhado, formação, prática e proposta ----------
async function cartaoTalentosLideranca(f) {
  const v = await apiF('GET', `/api/funcionarios/${f.id}/talentos`).catch(() => null);
  if (!v) return null;
  return hF('div', { class: 'cartao' }, hF('h2', {}, 'Talentos (somente o compartilhado)'), hF('p', { class: 'detalhe' }, v.aviso),
    !v.compartilhado.preferencias && !v.compartilhado.pdi ? hF('p', { class: 'muted' }, 'Nada compartilhado por esta pessoa.') : null,
    v.preferencias ? hF('div', {}, hF('h3', {}, 'Preferências'), hF('ul', { class: 'lista-simples' }, v.preferencias.resumo.map(d => hF('li', {}, hF('strong', {}, d.dimensao), ': ', d.itens.map(i => `${i.texto} — ${i.resposta}`).join(' • '), detF(`Dica: ${d.dica_lideranca}`))))) : null,
    v.pdi ? hF('div', {}, hF('h3', {}, 'PDI'), hF('ul', { class: 'lista-simples' }, v.pdi.map(p => hF('li', {}, hF('strong', {}, p.campos.objetivo), ` — ${p.situacao} (versão ${p.versao})`, p.campos.acao_prazo ? detF(`Ação e prazo: ${p.campos.acao_prazo}`) : null,
      btnF('Comentar', () => { const ta = hF('textarea', { rows: 3, maxlength: 1000 }); const d = dlgF('Comentário no PDI', cmpF('Comentário (descreva fatos e apoio; evite rótulos pessoais)', ta), [hF('button', { class: 'primario', onclick: async () => { try { await apiF('POST', `/api/funcionarios/${f.id}/talentos/comentarios`, { pdi_id: p.pdi_id, texto: ta.value }); toastF('Comentário registrado.'); d.close(); } catch (e) { toastF(errF(e)); } } }, 'Registrar')]); })))),
      v.mensagens.length ? hF('ul', { class: 'detalhe' }, v.mensagens.map(m => hF('li', {}, `${m.papel === 'lideranca' ? 'Liderança' : 'Colaborador'} (${brF(m.criado_em)}): ${m.texto}`))) : null) : null);
}
async function cartaoFormacaoLideranca(f) {
  const papel = EU.usuario.papel, fo = await apiF('GET', `/api/funcionarios/${f.id}/formacao`).catch(() => null);
  if (!fo) return null;
  const cursos = papel === 'avaliador' ? [] : (await apiF('GET', `/api/academia/experiencia/${f.id}`).catch(() => ({ cursos: [] }))).cursos;
  const situacao = async cursoId => { try { const e = await apiF('GET', `/api/funcionarios/${f.id}/formacao/cursos/${cursoId}`);
    dlgF(`Situação — ${e.curso.titulo}`, estadoCursoView(e), [e.apto && papel !== 'avaliador' ? hF('button', { class: 'primario', onclick: async () => { try { const r = await apiF('POST', '/api/certificacao/propostas', { funcionario_id: f.id, curso_id: cursoId }); toastF(r.ja_existia ? 'Já existe proposta em andamento.' : 'Proposta registrada: aguarda conferência da administração.'); } catch (er) { toastF(errF(er)); } } }, 'Propor certificação') : null,
      e.requisitos?.pratica ? hF('button', { onclick: () => registrarPratica(f, cursoId) }, 'Registrar prática observada') : null]); } catch (er) { toastF(errF(er)); } };
  return hF('div', { class: 'cartao' }, hF('h2', {}, 'Formação e certificação'),
    hF('p', { class: 'detalhe' }, 'Estudo, avaliação, prática e aptidão são estados separados. Certificado só por proposta, conferência e emissão da administração; nada altera carreira ou salário.'),
    tabF([{ titulo: 'Curso', valor: m => m.curso }, { titulo: 'Origem', valor: m => m.origem === 'gestao' ? 'Gestão' : 'Voluntária' }, { titulo: 'Situação', valor: m => etqF(m.status === 'ativa' ? 'Ativa' : 'Encerrada', m.status === 'ativa' ? 'verde' : 'neutro') },
      { titulo: '', valor: m => btnF('Ver situação', () => situacao(m.curso_id)) }], fo.matriculas),
    fo.praticas.length ? hF('p', { class: 'detalhe' }, `Práticas registradas: ${fo.praticas.length} (${fo.praticas.filter(p => p.status === 'rascunho').length} em rascunho).`) : null,
    cursos.length ? hF('div', { class: 'linha-acoes' }, (() => { const s = hF('select', { 'aria-label': 'Curso' }, ...opcF(cursos.map(c => [c.id, c.titulo]), '', 'Escolha um curso…'));
      return [s, btnF('Ver situação', () => s.value && situacao(s.value)), papel !== 'avaliador' ? btnF('Matricular', async () => { if (!s.value) return; try { await apiF('POST', `/api/funcionarios/${f.id}/matriculas`, { curso_id: s.value }); toastF('Matrícula registrada.'); recarregar(); } catch (e) { toastF(errF(e)); } }) : null]; })()) : null);
}
async function registrarPratica(f, cursoId) {
  try {
    const p = await apiF('POST', `/api/funcionarios/${f.id}/praticas`, { curso_id: cursoId });
    const fo = await apiF('GET', `/api/funcionarios/${f.id}/formacao`), pr = fo.praticas.find(x => x.id === p.id);
    const sel = Object.fromEntries(pr.criterios.itens.map(c => [c.id, hF('select', { 'aria-label': c.texto }, hF('option', { value: '' }, '—'), hF('option', { value: '0' }, '0 — não demonstrou'), hF('option', { value: '1' }, '1 — demonstrou com apoio'),
      hF('option', { value: '2' }, '2 — demonstrou com autonomia'), hF('option', { value: 'P' }, 'P — sem oportunidade (pendente, não é zero)'), hF('option', { value: 'NA' }, 'NA — não se aplica'))]));
    const ev = hF('textarea', { rows: 3, maxlength: 3000 });
    const niveis = () => Object.fromEntries(Object.entries(sel).filter(([, s]) => s.value !== '').map(([k, s]) => [k, /^\d$/.test(s.value) ? Number(s.value) : s.value]));
    const gravar = async concluir => { try { await apiF('PUT', `/api/praticas/${p.id}`, { niveis: niveis(), evidencias: ev.value, concluir }); toastF(concluir ? 'Prática concluída.' : 'Rascunho salvo.'); if (concluir) d.close(); } catch (e) { toastF(errF(e)); } };
    const d = dlgF('Prática observada', hF('div', {}, hF('p', { class: 'detalhe' }, 'Registre só comportamentos observáveis. Nunca avalie aparência, idade ou características pessoais. Sem dados de clientes.'),
      hF('div', { class: 'grade-form' }, pr.criterios.itens.map(c => cmpF(c.texto, sel[c.id])), cmpF('Evidência (situação, data, o que foi observado)', ev))),
      [hF('button', { onclick: () => gravar(false) }, 'Salvar rascunho'), hF('button', { class: 'primario', onclick: () => gravar(true) }, 'Concluir')]);
  } catch (e) { toastF(errF(e)); }
}
TELAS.cert_propostas = async function () {
  const papel = EU.usuario.papel, lista = await apiF('GET', '/api/certificacao/propostas');
  const acao = (rot, url, corpo) => btnF(rot, async () => { try { await apiF('POST', url, corpo ? corpo() : {}); toastF('Registrado.'); recarregar(); } catch (e) { toastF(errF(e)); } });
  const ST = { proposta: ['Proposta', 'azul'], conferida: ['Conferida', 'laranja'], emitida: ['Emitida', 'verde'], recusada: ['Recusada', 'neutro'] };
  return [hF('h1', {}, 'Propostas de certificação'), hF('p', { class: 'muted' }, 'Fluxo: a liderança propõe quando os requisitos aprovados são atendidos; outra pessoa da administração confere; a administração emite o certificado numerado. Nada é automático e nada altera carreira ou salário.'),
    hF('section', { class: 'cartao' }, tabF([{ titulo: 'Colaborador', valor: p => p.nome }, { titulo: 'Curso', valor: p => p.curso }, { titulo: 'Situação', valor: p => etqF(...ST[p.status]) }, { titulo: 'Data', valor: p => brF(p.proposta_em) },
      { titulo: 'Número', tipo: 'codigo', valor: p => p.certificado_numero || '—' },
      { titulo: '', valor: p => papel !== 'admin' ? '' : p.status === 'proposta' ? [acao('Conferir', `/api/certificacao/propostas/${p.id}/conferir`), acao('Recusar', `/api/certificacao/propostas/${p.id}/recusar`, () => ({ motivo: prompt('Motivo da recusa:') || '' }))]
        : p.status === 'conferida' ? [acao('Emitir certificado', `/api/certificacao/propostas/${p.id}/emitir`), acao('Recusar', `/api/certificacao/propostas/${p.id}/recusar`, () => ({ motivo: prompt('Motivo da recusa:') || '' }))] : '' }], lista))];
};
// Academia 2.3 — Prontidão da Academia (somente leitura): o que falta para os colaboradores usarem a Academia.
TELAS.academia_prontidao = async function () {
  const p = await apiF('GET', '/api/academia/prontidao');
  const SIT = { ok: ['Atendido', 'verde'], atencao: ['Atenção', 'laranja'], pendente: ['Pendente', 'laranja'], info: ['Informação', 'azul'] };
  const grupos = [...new Set(p.verificacoes.map(v => v.grupo))];
  return [hF('h1', {}, 'Prontidão da Academia'),
    hF('p', { class: 'muted' }, p.observacao),
    hF('div', { class: p.resumo.pronta ? 'aviso ok' : 'aviso' }, p.resumo.texto, p.resumo.atencao ? ` Itens de atenção: ${p.resumo.atencao}.` : ''),
    ...grupos.map(g => hF('section', { class: 'cartao' }, hF('h2', {}, g), tabF([
      { titulo: 'Verificação', valor: v => v.titulo }, { titulo: 'Situação', valor: v => etqF(...SIT[v.situacao]) },
      { titulo: 'Detalhe', valor: v => v.detalhe }, { titulo: 'Quem decide', valor: v => v.decide || '—' },
      { titulo: 'Onde resolver', valor: v => v.tela ? hF('a', { class: 'botao', href: `#${v.tela}` }, v.situacao === 'ok' ? 'Abrir' : 'Resolver') : '—' }], p.verificacoes.filter(v => v.grupo === g)))),
    hF('section', { class: 'cartao' }, hF('h2', {}, 'Banco de questões por módulo'), tabF([
      { titulo: 'Módulo', valor: b => b.nome }, { titulo: 'Aprovadas', valor: b => `${b.aprovadas} de ${b.total}` },
      { titulo: 'Competências com questões aprovadas', valor: b => `${b.competencias_com_aprovadas} (completas: ${b.competencias_completas})` },
      { titulo: 'Prova possível', valor: b => b.prova_possivel ? etqF('Sim', 'verde') : etqF('Não', 'laranja') }], p.questoes.bancos))];
};
// Requisitos de certificação de um curso (administração edita e aprova; gerência consulta).
async function requisitosCurso(no) {
  const papel = EU.usuario.papel, lista = await apiF('GET', `/api/academia/cursos/${no.id}/requisitos`);
  const vig = lista.find(r => r.status === 'aprovado'), rasc = lista.find(r => r.status === 'rascunho'), base = (rasc || vig)?.requisitos;
  const txt = hF('textarea', { rows: 14, class: 'mono', 'aria-label': 'Requisitos (JSON)', readOnly: papel !== 'admin' });
  txt.value = JSON.stringify(base || { estudo: true, prova: { modulo: 'atendimento', nota_min: 70 }, pratica: { nivel_min: 1, criterios: [{ id: 'c1', texto: 'Critério observável' }] },
    certificado: { titulo: no.titulo, categoria: 'atendimento', natureza: 'conclusao', carga_horaria: 1 } }, null, 2);
  const d = dlgF(`Requisitos de certificação — ${no.titulo}`, hF('div', {}, hF('p', { class: 'detalhe' }, vig ? `Versão aprovada: ${vig.versao} (${brF(vig.aprovado_em)}).` : 'Sem requisitos aprovados: ninguém fica apto neste curso.'),
    rasc ? hF('p', { class: 'detalhe' }, `Rascunho em edição: versão ${rasc.versao}.`) : null, txt,
    hF('p', { class: 'detalhe' }, 'Campos: estudo (sim/não), prova {modulo, nota_min 50–100}, pratica {nivel_min 1 ou 2, criterios [{id, texto}]}, certificado {titulo, categoria, natureza, carga_horaria}. Certificação de competência exige avaliação ou prática.')),
  papel !== 'admin' ? [] : [hF('button', { onclick: async () => { try { await apiF('POST', `/api/academia/cursos/${no.id}/requisitos`, JSON.parse(txt.value)); toastF('Rascunho salvo.'); d.close(); } catch (e) { toastF(e instanceof SyntaxError ? 'JSON inválido.' : errF(e)); } } }, 'Salvar rascunho'),
    rasc ? hF('button', { class: 'primario', onclick: async () => { try { await apiF('POST', `/api/academia/requisitos/${rasc.id}/aprovar`, {}); toastF('Requisitos aprovados.'); d.close(); } catch (e) { toastF(errF(e)); } } }, 'Aprovar rascunho') : null]);
}
