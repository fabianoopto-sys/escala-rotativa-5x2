'use strict';
// Academia 2.1 — Aula Mundial (renderização nativa e segura), Mundial Lab, Meus Talentos, formação (matrícula, situação, prática, propostas de certificação).
// Segurança: todo texto vindo do servidor entra como nó de texto (h() usa createTextNode); nunca innerHTML. Sem URLs externas: vídeo e legenda só da biblioteca.
/* global TELAS, EU, recarregar */
const { api: apiF, h: hF, toast: toastF, erroTexto: errF, dialogo: dlgF, etiqueta: etqF, detalhe: detF, botaoAcao: btnF, tabela: tabF, campo: cmpF, br: brF, opcoes: opcF } = PM;

// ---------- Mundial Lab ----------
const LAB_TITULOS = { margem: 'Margem e markup', parcelamento: 'Parcelamento', transposicao: 'Transposição de receita (cilindro)', teor_ouro: 'Teor do ouro (quilates e milésimos)' };
const LAB_CAMPOS = {
  margem: [['custo', 'Custo (R$)'], ['preco', 'Preço de venda (R$, opcional)'], ['margem_desejada', 'Margem desejada (%, opcional)']],
  parcelamento: [['valor', 'Valor (R$)'], ['parcelas', 'Parcelas'], ['juros_mensal', 'Juros ao mês (%; 0 = sem juros)']],
  transposicao: [['esferico', 'Esférico (D)'], ['cilindrico', 'Cilíndrico (D)'], ['eixo', 'Eixo (1 a 180)']],
  teor_ouro: [['quilates', 'Quilates (k)'], ['milesimos', 'ou milésimos']],
};
const LAB_ROTULO = { custo: 'Custo', preco: 'Preço', markup: 'Markup (×)', margem_percentual: 'Margem bruta (%)', lucro_bruto: 'Lucro bruto (R$)', preco_para_margem: 'Preço para a margem desejada (R$)',
  valor: 'Valor', parcelas: 'Parcelas', juros_mensal_percentual: 'Juros ao mês (%)', parcela: 'Parcela (R$)', total: 'Total pago (R$)', juros_total: 'Juros totais (R$)',
  equivalente_esferico: 'Equivalente esférico (D)', quilates: 'Quilates', milesimos: 'Milésimos', percentual: 'Ouro na liga (%)', aviso: 'Atenção' };
const fmtLab = v => typeof v === 'number' ? String(v).replace('.', ',') : typeof v === 'object' && v ? `esf. ${fmtLab(v.esferico)} • cil. ${fmtLab(v.cilindrico)} • eixo ${v.eixo}` : String(v);
function simuladorLab(id, titulo) {
  const campos = LAB_CAMPOS[id] || [], saida = hF('div', { class: 'lab-saida', 'aria-live': 'polite' });
  const ins = Object.fromEntries(campos.map(([k]) => [k, hF('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off' })]));
  const calcular = async ev => { ev.preventDefault();
    const dados = Object.fromEntries(Object.entries(ins).filter(([, el]) => el.value.trim() !== '').map(([k, el]) => [k, el.value.trim()]));
    try { const r = await apiF('POST', `/api/lab/${id}`, dados);
      saida.replaceChildren(hF('dl', { class: 'lab-resultado' }, Object.entries(r.resultado).flatMap(([k, v]) => k === 'original' ? [] : [hF('dt', {}, k === 'transposta' ? 'Receita transposta' : LAB_ROTULO[k] || k), hF('dd', {}, fmtLab(v))])));
    } catch (e) { saida.replaceChildren(hF('p', { class: 'erro-texto', role: 'alert' }, errF(e))); } };
  return hF('form', { class: 'lab-form', onsubmit: calcular }, hF('h3', {}, titulo || LAB_TITULOS[id] || id),
    id === 'transposicao' ? hF('p', { class: 'detalhe' }, 'Conteúdo técnico em validação por profissional habilitado (portão especialista). Exercício de cálculo: a receita é sempre do profissional que a prescreveu.') : null,
    hF('div', { class: 'grade-form' }, campos.map(([k, r]) => cmpF(r, ins[k]))), hF('div', { class: 'linha-acoes' }, hF('button', { type: 'submit', class: 'primario' }, 'Calcular')), saida);
}
TELAS.lab = async function () {
  const sims = await apiF('GET', '/api/lab/simuladores');
  return [hF('h1', {}, 'Mundial Lab'), hF('p', { class: 'muted' }, 'Simuladores para praticar cálculos do dia a dia. Os resultados são educativos: não substituem a tabela de preços, a política comercial nem a orientação de um profissional habilitado.'),
    ...sims.map(s => hF('section', { class: 'cartao' }, simuladorLab(s.id, s.titulo)))];
};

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
