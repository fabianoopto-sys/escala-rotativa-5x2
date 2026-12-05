'use strict';
// Utilidades compartilhadas (sem dependências). Todo texto entra via textContent: nada de innerHTML com dados.
const PM = (() => {
  let csrf = '';
  const definirCsrf = t => { csrf = t || ''; };
  async function api(metodo, url, corpo, opcoes = {}) {
    const h = { ...(csrf ? { 'X-CSRF': csrf } : {}) };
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
  const etiqueta = (texto, cor) => h('span', { class: `etiqueta${cor ? ' etq-' + cor : ''}` }, texto);
  // opcoes.classe: classe extra da tabela (ex.: 'tabela-cartoes' vira cartões no celular). Coluna: { titulo, valor, classe }.
  function tabela(colunas, linhas, aoClicar, opcoes = {}) {
    return h('div', { class: 'tabela-rolagem' }, h('table', { class: opcoes.classe || null },
      h('thead', {}, h('tr', {}, colunas.map(c => h('th', { class: c.classe || null, scope: 'col' }, c.titulo)))),
      h('tbody', {}, linhas.length ? linhas.map(l => h('tr', { class: aoClicar ? 'clicavel' : null, onclick: aoClicar ? () => aoClicar(l) : null }, colunas.map(c => h('td', { class: c.classe || null, 'data-rotulo': c.titulo || null }, c.valor(l))))) : h('tr', {}, h('td', { colSpan: colunas.length, class: 'muted' }, 'Nenhum registro.')))));
  }
  function campo(rotulo, el) { return h('div', {}, h('label', {}, rotulo), el); }
  function opcoes(lista, valor, vazio) { return [vazio != null ? h('option', { value: '' }, vazio) : null, ...lista.map(([v, t]) => h('option', { value: v, selected: String(v) === String(valor ?? '') }, t))]; }
  // replaceChildren converteria null em texto "null": filtra antes.
  const trocar = (el, ...filhos) => el.replaceChildren(...filhos.flat(Infinity).filter(x => x != null && x !== false));
  return { trocar, api, h, br, brHora, toast, erroTexto, dialogo, etiqueta, tabela, campo, opcoes, definirCsrf };
})();
