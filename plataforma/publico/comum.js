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
  const br = iso => { if (!iso) return '—'; const [a, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${a}`; };
  const brHora = iso => iso ? `${br(iso)} ${String(iso).slice(11, 16)}` : '—';
  function toast(msg, ms = 3200) { const t = h('div', { class: 'toast', role: 'status' }, msg); document.body.append(t); setTimeout(() => t.remove(), ms); }
  function erroTexto(e) {
    const d = e.detalhes; const extra = d && (d.erros || []).map(x => typeof x === 'string' ? x : x.texto || JSON.stringify(x));
    return [e.message, ...(extra || [])].join(' • ');
  }
  function dialogo(titulo, conteudo, botoes = []) {
    const d = h('dialog', {}, h('h2', {}, titulo), conteudo, h('div', { class: 'linha-acoes' }, ...botoes, h('button', { onclick: () => d.close() }, 'Fechar')));
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal(); return d;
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
  const observador = typeof ResizeObserver === 'function' ? new ResizeObserver(itens => {
    for (const it of itens) {
      const el = it.target, w = Math.round(it.contentRect.width);
      if (el._largura === w) continue; // só reavalia quando a LARGURA muda (evita laço do observador)
      el._largura = w;
      el.classList.toggle('modo-cartao', w < LIMITE_CARTAO[el.dataset.porte]);
      // Salvaguarda: se ainda assim a tabela não couber (conteúdo largo), usa cartões em vez de rolagem lateral.
      if (!el.classList.contains('modo-cartao') && el.scrollWidth - el.clientWidth > 1) el.classList.add('modo-cartao');
    }
  }) : null;
  function tabela(colunas, linhas, aoClicar, opcoes = {}) {
    const tipos = colunas.map(tipoColuna);
    const porte = opcoes.cartoes || (colunas.length >= 6 ? 'largo' : colunas.length >= 4 ? 'medio' : 'curto');
    const cls = (i) => [`col-${tipos[i]}`, colunas[i].classe].filter(Boolean).join(' ');
    const caixa = h('div', { class: 'tabela-rolagem', dataset: { porte } }, h('table', { class: ['tabela', opcoes.classe].filter(Boolean).join(' ') },
      h('thead', {}, h('tr', {}, colunas.map((c, i) => h('th', { class: cls(i), scope: 'col' }, c.titulo)))),
      h('tbody', {}, linhas.length ? linhas.map(l => h('tr', { class: aoClicar ? 'clicavel' : null, tabIndex: aoClicar ? 0 : null, onclick: aoClicar ? () => aoClicar(l) : null, onkeydown: aoClicar ? ev => { if (ev.key === 'Enter') aoClicar(l); } : null },
        colunas.map((c, i) => h('td', { class: cls(i), 'data-rotulo': c.titulo || null }, c.valor(l))))) : h('tr', { class: 'vazio' }, h('td', { colSpan: colunas.length, class: 'muted' }, 'Nenhum registro.')))));
    if (observador) observador.observe(caixa);
    return caixa;
  }
  function campo(rotulo, el) { return h('div', {}, h('label', {}, rotulo), el); }
  function opcoes(lista, valor, vazio) { return [vazio != null ? h('option', { value: '' }, vazio) : null, ...lista.map(([v, t]) => h('option', { value: v, selected: String(v) === String(valor ?? '') }, t))]; }
  // replaceChildren converteria null em texto "null": filtra antes.
  const trocar = (el, ...filhos) => el.replaceChildren(...filhos.flat(Infinity).filter(x => x != null && x !== false));
  return { trocar, api, h, br, brHora, toast, erroTexto, dialogo, etiqueta, detalhe, botaoAcao, tabela, campo, opcoes, definirCsrf, definirLoja, lojaAtual, comLoja };
})();
