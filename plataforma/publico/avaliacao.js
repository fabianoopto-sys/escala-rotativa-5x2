'use strict';
// Modo avaliação (quiosque): tablet/computador da loja. Sessão curta, sem acesso a outras áreas.
const { trocar, api, h, toast, erroTexto } = PM;
const raiz = () => document.getElementById('raiz');
let ESTADO = null, PROVA = null, atual = 0, ociosidade = null;

function tela(...filhos) { trocar(raiz(), h('main', {}, ...filhos)); window.scrollTo(0, 0); }
// Encerra sozinho após 10 minutos sem interação (aparelho compartilhado).
function vigiar() {
  clearTimeout(ociosidade);
  ociosidade = setTimeout(async () => { await api('POST', '/api/quiosque/encerrar', {}).catch(() => {}); entrada('Sessão encerrada por inatividade. As respostas já salvas foram preservadas.'); }, 10 * 60e3);
}
['click', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { if (ESTADO) vigiar(); }, { passive: true }));

function entrada(msg) {
  ESTADO = null; PROVA = null; PM.definirCsrf('');
  const codigo = h('input', { inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 9, placeholder: '0000 0000' });
  const senha = h('input', { type: 'password', autocomplete: 'current-password' });
  const aviso = h('div', { class: msg ? 'aviso' : 'oculto' }, msg || '');
  tela(h('div', { class: 'centro' }, h('form', { class: 'cartao caixa-login', onsubmit: async ev => {
    ev.preventDefault();
    try { const r = await api('POST', '/api/quiosque/entrar', { codigo: codigo.value.replace(/\D/g, ''), senha: senha.value }); PM.definirCsrf(r.csrf); await carregar(); }
    catch (e) { aviso.textContent = erroTexto(e); aviso.className = 'aviso erro'; senha.value = ''; }
  } }, h('h1', {}, 'Academia Mundial — Avaliação'), h('p', { class: 'muted' }, 'Digite o código recebido da gerência e a sua senha pessoal.'),
    h('label', {}, 'Código de acesso'), codigo, h('label', {}, 'Sua senha'), senha, aviso, h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', type: 'submit' }, 'Começar')))));
  codigo.focus();
}

async function carregar() {
  ESTADO = await api('GET', '/api/quiosque/estado'); PM.definirCsrf(ESTADO.csrf); vigiar();
  if (!ESTADO.autoavaliacaoFeita && ESTADO.autoconhecimento?.ativo) return autoconhecimento();
  if (ESTADO.etapas.includes('autoavaliacao') && !ESTADO.autoavaliacaoFeita) return autoavaliacao();
  if (ESTADO.prova && ESTADO.prova.status !== 'finalizada') return introProva();
  return fim();
}

// Metodologia de Autoconhecimento (instrumento aprovado): perguntas sobre comportamentos observáveis; imutável após o envio.
function autoconhecimento() {
  const q = ESTADO.autoconhecimento, resp = {};
  const blocos = q.competencias.flatMap(c => [h('h3', {}, c.nome), ...c.itens.map(it => {
    const esc = q.escalas[it.dimensao], valores = [...esc.opcoes.map((o, i) => [i + 1, o]), ['sem_oportunidade', q.semOportunidade]];
    const botoes = valores.map(([v, rot]) => h('button', { type: 'button', class: 'escala-opcao', 'aria-pressed': 'false', onclick: () => { resp[it.id] = v; botoes.forEach((b, i) => { const sel = valores[i][0] === v; b.classList.toggle('marcada', sel); b.setAttribute('aria-pressed', String(sel)); }); } }, rot));
    return h('div', { class: 'cartao auto-item' }, h('div', { class: 'muted' }, esc.titulo), h('p', { class: 'auto-pergunta' }, it.enunciado), it.exemplo ? h('p', { class: 'muted' }, it.exemplo) : null, h('div', { class: 'escala escala-6' }, botoes));
  })]);
  const total = q.competencias.reduce((s, c) => s + c.itens.length, 0);
  tela(h('h1', {}, `Olá, ${ESTADO.nome}!`), h('h2', {}, q.situacao?.tipo === 'reautoavaliacao' ? 'Etapa 1 — Autoavaliação (percepção atual)' : 'Etapa 1 — Autoavaliação inicial'),
    h('div', { class: 'aviso' }, q.instrumento.orientacao),
    ...blocos,
    h('div', { class: 'cartao' }, h('p', {}, 'Depois de enviada, a autoavaliação fica registrada e não pode ser alterada.'),
      h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: async () => {
        const faltam = total - Object.keys(resp).length;
        if (faltam) return toast(`Faltam ${faltam} pergunta(s).`);
        try { await api('POST', '/api/quiosque/autoconhecimento', { respostas: resp, enviar: true }); await carregar(); } catch (e) { toast(erroTexto(e)); }
      } }, 'Salvar e continuar'))));
}

function autoavaliacao() {
  const escolhas = {};
  const niveis = Object.entries(ESTADO.niveis);
  const blocos = ESTADO.competencias.map(c => {
    const botoes = niveis.map(([n, d]) => h('button', { type: 'button', title: d.descricao || '', onclick: () => { escolhas[c.id] = { nivel: Number(n) }; marcar(); } }, n));
    const naoSei = h('button', { type: 'button', onclick: () => { escolhas[c.id] = { nao_sei: true }; marcar(); } }, 'Não sei avaliar');
    const marcar = () => { botoes.forEach((b, i) => { b.classList.toggle('marcada', escolhas[c.id]?.nivel === i + 1); b.setAttribute('aria-pressed', String(escolhas[c.id]?.nivel === i + 1)); }); naoSei.classList.toggle('marcada', !!escolhas[c.id]?.nao_sei); naoSei.setAttribute('aria-pressed', String(!!escolhas[c.id]?.nao_sei)); };
    return h('div', { class: 'cartao' }, h('h3', {}, c.nome), c.descricao ? h('p', { class: 'muted' }, c.descricao) : null, h('div', { class: 'escala' }, botoes), h('div', { class: 'linha-acoes' }, naoSei));
  });
  tela(h('h1', {}, `Olá, ${ESTADO.nome}!`), h('h2', {}, 'Etapa 1 — Autoavaliação'),
    h('div', { class: 'aviso' }, 'Não existe resposta certa aqui. Indique como você percebe o seu próprio domínio hoje. A autoavaliação não entra em nota, promoção ou salário.'),
    h('div', { class: 'cartao' }, h('strong', {}, 'Escala: '), niveis.map(([n, d]) => h('div', { class: 'muted' }, `${n} — ${d.nome || d}`))),
    ...blocos,
    h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: async () => {
      const faltam = ESTADO.competencias.filter(c => !escolhas[c.id]);
      if (faltam.length) return toast(`Faltam ${faltam.length} competência(s).`);
      try { await api('POST', '/api/quiosque/autoavaliacao', { itens: ESTADO.competencias.map(c => ({ competencia_id: c.id, ...escolhas[c.id] })) }); await carregar(); } catch (e) { toast(erroTexto(e)); }
    } }, 'Salvar e continuar')));
}

function introProva() {
  tela(h('h1', {}, 'Etapa 2 — Prova de conhecimentos'), h('div', { class: 'cartao' },
    h('ul', {}, h('li', {}, 'Cada resposta é salva automaticamente.'), h('li', {}, 'Se a conexão cair, peça um novo código: você continua de onde parou.'),
      h('li', {}, 'Revise antes de finalizar. Depois de finalizada, a prova não pode ser alterada.'), h('li', {}, 'O resultado serve para montar o seu plano de desenvolvimento.')),
    h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: iniciarProva }, ESTADO.prova.status === 'em_andamento' ? 'Continuar prova' : 'Iniciar prova'))));
}
async function iniciarProva() {
  try { PROVA = await api('POST', '/api/quiosque/prova/iniciar', {}); atual = PROVA.itens.findIndex((_, i) => PROVA.respostas[i] === undefined); if (atual < 0) atual = 0; questao(); }
  catch (e) { toast(erroTexto(e)); }
}
function questao() {
  const it = PROVA.itens[atual], n = PROVA.itens.length, resp = PROVA.respostas[atual];
  const alts = it.tipo === 'vf' ? [['Verdadeiro', true], ['Falso', false]] : it.alternativas.map((a, i) => [a, i]);
  const idx = atual;
  const responder = async v => {
    try { await api('PUT', '/api/quiosque/prova/resposta', { item: idx, resposta: v }); PROVA.respostas[idx] = v; if (atual === idx) questao(); }
    catch (e) { toast(erroTexto(e)); }
  };
  let corpo;
  if (it.tipo === 'aberta') {
    const t = h('textarea', { value: resp ?? '', maxLength: 3000 });
    corpo = h('div', {}, t, h('div', { class: 'linha-acoes' }, h('button', { onclick: () => responder(t.value) }, 'Salvar resposta')), h('p', { class: 'muted' }, 'Esta questão terá correção humana.'));
  } else corpo = h('div', {}, alts.map(([t, v], i) => h('button', { class: `alternativa${resp === v ? ' marcada' : ''}`, onclick: () => responder(v) }, `${String.fromCharCode(65 + i)}) ${t}`)));
  const respondidas = PROVA.itens.filter((_, i) => PROVA.respostas[i] !== undefined).length;
  tela(h('div', { class: 'linha-acoes' }, h('strong', {}, `Questão ${atual + 1} de ${n}`), h('span', { class: 'muted' }, `${respondidas} respondida(s)`)),
    h('div', { class: 'progresso' }, PROVA.itens.map((_, i) => h('button', { class: `${PROVA.respostas[i] !== undefined ? 'respondida' : ''}${i === atual ? ' atual' : ''}`, 'aria-label': `Ir para questão ${i + 1}`, onclick: () => { atual = i; questao(); } }, i + 1))),
    h('div', { class: 'cartao' }, h('h2', {}, it.enunciado), corpo),
    h('div', { class: 'linha-acoes' }, h('button', { disabled: atual === 0, onclick: () => { atual--; questao(); } }, '← Anterior'),
      atual < n - 1 ? h('button', { onclick: () => { atual++; questao(); } }, 'Próxima →') : null,
      h('span', { style: 'flex:1' }),
      h('button', { class: 'primario', onclick: finalizar }, 'Finalizar prova')));
}
async function finalizar() {
  const faltam = PROVA.itens.filter((_, i) => PROVA.respostas[i] === undefined).length;
  if (!confirm(faltam ? `Ainda há ${faltam} questão(ões) sem resposta. Finalizar mesmo assim?` : 'Finalizar a prova? Depois disso não será possível alterar as respostas.')) return;
  try { const r = await api('POST', '/api/quiosque/prova/finalizar', {}); resultado(r); }
  catch (e) { toast(erroTexto(e)); }
}
function resultado(r) {
  ESTADO.prova.status = 'finalizada';
  const mostrar = ESTADO.etapas.includes('resultado');
  tela(h('h1', {}, 'Prova finalizada'),
    mostrar ? h('div', { class: 'cartao' }, h('div', { class: 'kpi' }, r.pendenteRevisao ? 'Em correção' : `${r.nota}%`), r.pendenteRevisao ? h('p', { class: 'muted' }, 'Algumas respostas terão correção humana. O resultado final será liberado depois.') : null,
      h('h3', {}, 'Por competência'), ...r.competencias.map(c => h('div', {}, h('div', {}, `${c.competencia}: ${c.percentual}%`), h('div', { class: 'barra' }, h('span', { style: `width:${c.percentual}%` }))))) : h('div', { class: 'aviso ok' }, 'Respostas registradas com sucesso.'),
    mostrar && r.itens?.length ? h('div', { class: 'cartao' }, h('h3', {}, 'Revisão das questões'), h('ol', {}, r.itens.map(i => h('li', {}, i.pendente ? 'Aguardando correção humana' : i.acertou ? '✔ Correta' : '✘ Incorreta', i.justificativa ? h('div', { class: 'muted' }, i.justificativa) : null)))) : null,
    r.plano ? h('div', { class: 'cartao' }, h('h3', {}, 'Seu próximo passo'), h('p', {}, r.plano.reavaliarEm ? `Nova avaliação prevista para ${PM.br(r.plano.reavaliarEm)}.` : 'A gerência vai combinar os próximos passos com você.'),
      h('ul', {}, (r.plano.agendamentos || []).slice(0, 5).map(a => h('li', {}, `${PM.brHora(a.inicio)} — ${a.titulo}`)))) : null,
    h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: encerrar }, 'Encerrar e devolver o aparelho')));
}
function fim() {
  tela(h('h1', {}, 'Tudo certo!'), h('p', {}, 'Não há etapas pendentes nesta sessão.'), h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: encerrar }, 'Encerrar sessão')));
}
async function encerrar() { clearTimeout(ociosidade); await api('POST', '/api/quiosque/encerrar', {}).catch(() => {}); entrada('Sessão encerrada. Obrigado!'); }

document.addEventListener('DOMContentLoaded', async () => {
  try { await carregar(); } catch { entrada(); }
});
