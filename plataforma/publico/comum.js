'use strict';
// Utilidades compartilhadas (sem dependências). Todo texto entra via textContent: nada de innerHTML com dados.
const PM = (() => {
  let csrf = '', loja = '';
  const definirCsrf = t => { csrf = t || ''; };
  // Estabelecimento do seletor global ('' = consolidado). Enviado em toda requisição; o servidor valida o acesso.
  const definirLoja = id => { loja = id || ''; };
  const lojaAtual = () => loja;
  const comLoja = url => loja ? url + (url.includes('?') ? '&' : '?') + 'estab=' + encodeURIComponent(loja) : url;
  async function api(metodo, url, corpo, opcoes = {}) {
    const h = { ...(csrf ? { 'X-CSRF': csrf } : {}) };
    const est = opcoes.loja !== undefined ? opcoes.loja : loja;
    if (est) h['X-Estabelecimento'] = est;
    let body;
    if (opcoes.arquivo) { body = opcoes.arquivo; h['X-Arquivo-Nome'] = opcoes.arquivo.name || 'arquivo'; h['Content-Type'] = 'application/octet-stream'; }
    else if (corpo !== undefined) { body = JSON.stringify(corpo); h['Content-Type'] = 'application/json'; }
    const r = await fetch(url, { method: metodo, headers: h, body, credentials: 'same-origin' });
    const tipo = r.headers.get('content-type') || '';
    const dados = tipo.includes('json') ? await r.json() : await r.text();
    if (!r.ok) { const e = new Error((dados && dados.erro) || `Erro ${r.status}`); e.status = r.status; e.detalhes = dados && dados.detalhes; throw e; }
    return dados;
  }
  function h(tag, attrs, ...filhos) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const f of filhos.flat(Infinity)) if (f != null && f !== false) el.append(f instanceof Node ? f : document.createTextNode(String(f)));
    return el;
  }
  // Carimbos com fuso (ex.: "…Z", gravados pelo servidor em UTC) são exibidos no horário LOCAL; datas e horários de agenda sem fuso, como estão.
  const local = iso => { const s = String(iso); if (!/T\d\d:\d\d.*(Z|[+-]\d\d:\d\d)$/.test(s)) return s; const d = new Date(s); return isNaN(d) ? s : new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  const br = iso => { if (!iso) return '—'; const [a, m, d] = local(iso).slice(0, 10).split('-'); return `${d}/${m}/${a}`; };
  const brHora = iso => iso ? `${br(iso)} ${local(iso).slice(11, 16)}` : '—';
  function toast(msg, ms = 3200) { const t = h('div', { class: 'toast', role: 'status' }, msg); document.body.append(t); setTimeout(() => t.remove(), ms); }
  function erroTexto(e) {
    const d = e.detalhes; const extra = d && (d.erros || []).map(x => typeof x === 'string' ? x : x.texto || JSON.stringify(x));
    return [e.message, ...(extra || [])].join(' • ');
  }
  function dialogo(titulo, conteudo, botoes = []) {
    const d = h('dialog', {}, h('h2', {}, titulo), conteudo, h('div', { class: 'linha-acoes' }, ...botoes, h('button', { onclick: () => d.close() }, 'Fechar')));
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal(); ajustarTabelas(d); return d;
  }
  // Selo único para situação/prioridade/categoria. Cores: vermelho (urgente), laranja (atenção), azul (informativo/revisão), verde (em dia), neutro.
  const etiqueta = (texto, cor) => h('span', { class: `selo selo-${cor || 'neutro'}` }, texto);
  const detalhe = texto => texto ? h('div', { class: 'detalhe' }, texto) : null;
  // Botão de ação dentro de tabela/cartão: não dispara o clique da linha, nunca quebra texto.
  const botaoAcao = (rotulo, fn, extra = {}) => h('button', { class: `botao-acao${extra.classe ? ' ' + extra.classe : ''}`, type: 'button', onclick: ev => { ev.stopPropagation(); fn(ev); } }, rotulo);
  // Tipo da coluna (define alinhamento, quebra e rótulo no modo cartão). Explícito em c.tipo ou deduzido do título.
  const TIPO_POR_TITULO = [
    [/^(quando|data|previsto|finalizada|disponível em|concluído em|emitido|fim do concessivo|último início seguro|comunicar até|admissão)$/i, 'data'],
    [/^(período|período aquisitivo)$/i, 'periodo'],
    [/^(nota|saldo|carga|tentativas|autônomos|abaixo da meta|não avaliados|exigida por|meta|nível|avaliadas|minutos|dif\.|time|marco)$/i, 'num'],
    [/^(número|código|login)$/i, 'codigo'],
    [/^(status|situação|alerta|risco|conclusão|necessidade|ativo|perfil|canal|tipo|classificação)$/i, 'status'],
    [/^(ação|)$/i, 'acao'],
  ];
  const tipoColuna = (c, i) => c.tipo || (i === 0 ? 'principal' : (TIPO_POR_TITULO.find(([re]) => re.test(c.titulo || '')) || [, 'texto'])[1]);
  // Tabela padrão. Quando o espaço disponível (não a tela) fica abaixo do limite do porte, vira cartões (classe .modo-cartao).
  // Porte: 'largo' (≥6 colunas, < 1000 px), 'medio' (4–5, < 720 px), 'curto' (≤3, < 460 px).
  const LIMITE_CARTAO = { largo: 1000, medio: 720, curto: 460 };
  // Decide tabela × cartões para a largura disponível. Também é chamado de forma SÍNCRONA logo após inserir a tabela
  // (trocar/dialogo): sem isso, entre a inserção e o 1º retorno do ResizeObserver (quadro seguinte) a tabela fica larga
  // por um instante — foi a causa da rolagem lateral intermitente de 355 px na ficha do funcionário (investigação BETA 0.6).
  function avaliarTabela(el, w) {
    if (el._largura === w) return; // só reavalia quando a LARGURA muda (evita laço do observador)
    el._largura = w;
    // Modo escolhido pelo usuário: 'cartoes' fixa cartões; 'tabela' mantém a tabela (com rolagem) exceto em telas muito estreitas (< 520 px).
    const modo = el.dataset.modo || 'auto';
    if (modo === 'cartoes') { el.classList.add('modo-cartao'); return; }
    if (modo === 'tabela') { el.classList.toggle('modo-cartao', w < 520); el.classList.toggle('rolagem-forcada', w >= 520); return; }
    el.classList.toggle('modo-cartao', w < LIMITE_CARTAO[el.dataset.porte]);
    // Salvaguarda: se ainda assim a tabela não couber (conteúdo largo), usa cartões em vez de rolagem lateral.
    if (!el.classList.contains('modo-cartao') && el.scrollWidth - el.clientWidth > 1) el.classList.add('modo-cartao');
  }
  const observador = typeof ResizeObserver === 'function' ? new ResizeObserver(itens => { for (const it of itens) avaliarTabela(it.target, Math.round(it.contentRect.width)); }) : null;
  // Ajuste síncrono das tabelas visíveis dentro de um elemento recém-preenchido (oculto: fica para o observador).
  function ajustarTabelas(raiz) {
    if (!raiz?.isConnected || !raiz.querySelector) return;
    for (const el of raiz.querySelectorAll('.tabela-rolagem')) if (el.offsetParent) avaliarTabela(el, Math.round(el.clientWidth));
  }
  function tabela(colunas, linhas, aoClicar, opcoes = {}) {
    const tipos = colunas.map(tipoColuna);
    const porte = opcoes.cartoes || (colunas.length >= 6 ? 'largo' : colunas.length >= 4 ? 'medio' : 'curto');
    const cls = (i) => [`col-${tipos[i]}`, colunas[i].classe].filter(Boolean).join(' ');
    const caixa = h('div', { class: 'tabela-rolagem', dataset: { porte, modo: opcoes.modo || 'auto' } }, h('table', { class: ['tabela', opcoes.classe].filter(Boolean).join(' ') },
      h('thead', {}, h('tr', {}, colunas.map((c, i) => h('th', { class: cls(i), scope: 'col' }, c.titulo)))),
      h('tbody', {}, linhas.length ? linhas.map(l => h('tr', { class: aoClicar ? 'clicavel' : null, tabIndex: aoClicar ? 0 : null, onclick: aoClicar ? () => aoClicar(l) : null, onkeydown: aoClicar ? ev => { if (ev.key === 'Enter') aoClicar(l); } : null },
        colunas.map((c, i) => h('td', { class: cls(i), 'data-rotulo': c.titulo || null }, c.valor(l))))) : h('tr', { class: 'vazio' }, h('td', { colSpan: colunas.length, class: 'muted' }, 'Nenhum registro.')))));
    // Estado inicial já coerente: a largura disponível nunca excede a da janela.
    const modoIni = opcoes.modo || 'auto', jan = window.innerWidth || 9999;
    if (modoIni === 'cartoes' || (modoIni === 'tabela' ? jan < 520 : jan < LIMITE_CARTAO[porte])) caixa.classList.add('modo-cartao');
    if (observador) observador.observe(caixa);
    return caixa;
  }
  function campo(rotulo, el) { return h('div', {}, h('label', {}, rotulo), el); }
  function opcoes(lista, valor, vazio) { return [vazio != null ? h('option', { value: '' }, vazio) : null, ...lista.map(([v, t]) => h('option', { value: v, selected: String(v) === String(valor ?? '') }, t))]; }
  // replaceChildren converteria null em texto "null": filtra antes.
  const trocar = (el, ...filhos) => { el.replaceChildren(...filhos.flat(Infinity).filter(x => x != null && x !== false)); ajustarTabelas(el); };
  // Ícones vetoriais próprios (traço 2 px, 24×24), decorativos: o texto do rótulo sempre acompanha.
  const ICONES = {
    painel: 'M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z', alertas: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
    funcionarios: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    ferias: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2',
    equipes: 'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6M5 14a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M19 14a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M8 22v-4a4 4 0 0 1 8 0v4M1 22v-2a3 3 0 0 1 5-2.2M23 22v-2a3 3 0 0 0-5-2.2',
    academia: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14M6.5 17A2.5 2.5 0 0 0 4 19.5 2.5 2.5 0 0 0 6.5 22H20v-5',
    avaliacoes: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 3h6v4H9zM9 14l2 2 4-4',
    treinamentos: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
    certificados: 'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14M8.2 13.9 7 23l5-3 5 3-1.2-9.1', competencias: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
    lideranca: 'M4 22V4M4 4h13l-2 4 2 4H4', relatorios: 'M3 3v18h18M7 16v-5M12 16V8M17 16v-8',
    evolution: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3', coletivo: 'M3 4h18v12H3zM8 20h8M12 16v4',
    evolution_config: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6', comunicacao: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
    integracoes: 'M12 22v-5M9 8V2M15 8V2M18 8v4a6 6 0 0 1-12 0V8z', sistema: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4',
    agenda: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M9 16l2 2 4-4',
    academia_estrutura: 'M22 10 12 5 2 10l10 5 10-5zM6 12v5c3 2 9 2 12 0v-5', jornada: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    acompanhamento: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8', talentos: 'M12 2l3 6 6 1-4.5 4.3 1 6.2L12 16.6 6.5 19.5l1-6.2L3 9l6-1z',
    lab: 'M9 2h6M10 2v6L4 19a2 2 0 0 0 1.7 3h12.6a2 2 0 0 0 1.7-3L14 8V2M7 15h10', cert_propostas: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9', academia_prontidao: 'M4 6l2 2 3-3M4 13l2 2 3-3M4 20l2 2 3-3M12 7h8M12 14h8M12 21h8', espelho: 'M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7M12 6v6M9 9h6', desenvolvimento: 'M3 3v18h18M7 15l4-4 3 3 5-6', aprender: 'M12 6.25C10.8 5.4 9 5 7 5s-3.8.4-5 1.25v13C3.2 18.4 5 18 7 18s3.8.4 5 1.25m0-13C13.2 5.4 15 5 17 5s3.8.4 5 1.25v13C20.8 18.4 19 18 17 18s-3.8.4-5 1.25m0-13v13',
    meu: 'M3 5h18v14H3zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4M5 16a3 3 0 0 1 6 0M14 9h4M14 13h4', seta: 'M6 9l6 6 6-6', recolher: 'M15 18l-6-6 6-6M20 18l-6-6 6-6',
    escudo: 'M12 2l8 3v6c0 5-3.5 9.3-8 11-4.5-1.7-8-6-8-11V5z', medalha: 'M12 22a6 6 0 1 0 0-12 6 6 0 0 0 0 12M8 10 5 2h5l2 4 2-4h5l-3 8', estrela: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  };
  function icone(nome, classe = 'icone') {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', classe); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONES[nome] || ICONES.painel); s.append(p); return s;
  }
  // Elemento SVG (componentes vetoriais leves: escudos, medalhas, troféus, gráficos).
  function svg(tag, attrs = {}, ...filhos) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v);
    for (const f of filhos.flat()) if (f != null) el.append(f instanceof Node ? f : document.createTextNode(String(f)));
    return el;
  }
  // Data de hoje no fuso LOCAL do navegador (toISOString usaria UTC: após 21h em Brasília já seria o dia seguinte).
  const hojeLocal = (somarDias = 0) => { const d = new Date(Date.now() + somarDias * 864e5); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  return { hojeLocal, svg, icone, trocar, api, h, br, brHora, toast, erroTexto, dialogo, etiqueta, detalhe, botaoAcao, tabela, ajustarTabelas, campo, opcoes, definirCsrf, definirLoja, lojaAtual, comLoja };
})();
