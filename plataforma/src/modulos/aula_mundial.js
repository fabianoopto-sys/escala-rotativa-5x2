'use strict';
// Fase 5 — "Aula Mundial": aula estruturada em blocos (JSON) validados no servidor e renderizados no navegador SOMENTE como texto
// (textContent; nunca innerHTML). Sem HTML, scripts, estilos ou URLs: vídeo e legenda só por arquivo local da biblioteca (acad_arquivos).
// A política CSP (script-src 'self') não muda. Respostas formativas nunca viram nota certificadora.
// Componentes: Mundial Cards (cartoes), Mundial Lab (lab), Mundial Challenge (sequência de decisões), Mundial Recall (recuperacao + revisões),
// Mundial Cinema (video com transcrição obrigatória; sequencia = storyboard/animação nativa com narração de cada quadro).
const { erro } = require('../http');
const LAB = require('./lab_regras');

const FORMATO = 'aula-mundial/1';
const LIM = { blocos: 60, texto: 4000, curto: 300, lista: 20, json: 120000 };
// tipo → campos permitidos: s = texto curto, t = texto longo, L = lista de textos, b = booleano, o = opções de decisão, c = cartões, x = simulador, a = arquivo
const BLOCOS = {
  introducao: { texto: 't' },
  objetivo: { itens: 'L' },
  texto: { titulo: 's?', paragrafos: 'L' },
  exemplo: { titulo: 's?', texto: 't' },
  decisao: { pergunta: 't', opcoes: 'o' },
  recuperacao: { pergunta: 't', resposta: 't' },
  exercicio: { enunciado: 't', criterios: 'L' },
  pratica: { descricao: 't', criterios: 'L' },
  revisao: { pontos: 'L' },
  cartoes: { titulo: 's?', cartoes: 'c' },
  lab: { simulador: 'x', orientacao: 't' },
  video: { titulo: 's', arquivo_id: 'a', legenda_arquivo_id: 'a?', transcricao: 't' },
  aviso: { texto: 't' },
  sequencia: { titulo: 's', quadros: 'q' },
};
// Pictogramas nativos da sequência (desenhados pelo próprio código no navegador; o conteúdo só escolhe o nome).
const VISUAIS = ['loja', 'atendimento', 'conversa', 'lente', 'oculos', 'relogio', 'joia', 'presente', 'caneta', 'casa', 'grafico', 'documento', 'equipe', 'alerta', 'confere', 'calendario'];
const PLANOS = ['geral', 'medio', 'detalhe'];
const PERIGOSO = /<\s*\/?\s*(script|iframe|object|embed|style|img|svg|link|meta)\b|javascript\s*:|data\s*:\s*text\/html|\bon[a-z]+\s*=/i;

function texto(v, max, cam, e) {
  if (typeof v !== 'string' || !v.trim()) { e.push(`${cam}: texto obrigatório.`); return; }
  if (v.length > max) e.push(`${cam}: máximo de ${max} caracteres.`);
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(v)) e.push(`${cam}: caracteres de controle não são permitidos.`);
  if (PERIGOSO.test(v)) e.push(`${cam}: marcação ou código não é permitido (o texto é exibido literalmente).`);
}
function validar(estrutura, { arquivoExiste = () => false } = {}) {
  const e = [];
  let doc = estrutura;
  if (typeof doc === 'string') { if (doc.length > LIM.json) throw erro(413, 'Aula muito grande.'); try { doc = JSON.parse(doc); } catch { throw erro(422, 'Estrutura da aula: JSON inválido.'); } }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw erro(422, 'Estrutura da aula inválida.');
  if (JSON.stringify(doc).length > LIM.json) throw erro(413, 'Aula muito grande.');
  if (doc.formato !== FORMATO) e.push(`Formato deve ser "${FORMATO}".`);
  for (const k of Object.keys(doc)) if (!['formato', 'blocos'].includes(k)) e.push(`Campo não permitido: ${String(k).slice(0, 30)}.`);
  const blocos = Array.isArray(doc.blocos) ? doc.blocos : [];
  if (!blocos.length) e.push('A aula precisa de pelo menos um bloco.');
  if (blocos.length > LIM.blocos) e.push(`No máximo ${LIM.blocos} blocos.`);
  blocos.slice(0, LIM.blocos).forEach((b, i) => {
    const cam = `Bloco ${i + 1}`;
    const spec = b && typeof b === 'object' && !Array.isArray(b) ? BLOCOS[b.tipo] : null;
    if (!spec) { e.push(`${cam}: tipo inválido.`); return; }
    for (const k of Object.keys(b)) if (k !== 'tipo' && !(k in spec)) e.push(`${cam}: campo não permitido (${String(k).slice(0, 30)}).`);
    for (const [k, t0] of Object.entries(spec)) {
      const opcional = t0.endsWith('?'), t = t0.replace('?', ''), v = b[k], c = `${cam} (${b.tipo}.${k})`;
      if (v === undefined || v === null || v === '') { if (!opcional) e.push(`${c}: obrigatório.`); continue; }
      if (t === 's') texto(v, LIM.curto, c, e);
      else if (t === 't') texto(v, LIM.texto, c, e);
      else if (t === 'L') { if (!Array.isArray(v) || !v.length || v.length > LIM.lista) e.push(`${c}: lista de 1 a ${LIM.lista} itens.`); else v.forEach((x, j) => texto(x, LIM.texto, `${c}[${j + 1}]`, e)); }
      else if (t === 'o') {
        if (!Array.isArray(v) || v.length < 2 || v.length > 5) { e.push(`${c}: de 2 a 5 opções.`); continue; }
        v.forEach((o, j) => { if (!o || typeof o !== 'object') { e.push(`${c}[${j + 1}]: opção inválida.`); return; }
          for (const kk of Object.keys(o)) if (!['texto', 'adequada', 'feedback'].includes(kk)) e.push(`${c}[${j + 1}]: campo não permitido.`);
          texto(o.texto, LIM.curto * 2, `${c}[${j + 1}].texto`, e); texto(o.feedback, LIM.texto, `${c}[${j + 1}].feedback`, e);
          if (typeof o.adequada !== 'boolean') e.push(`${c}[${j + 1}].adequada: verdadeiro ou falso.`); });
        if (!v.some(o => o?.adequada === true)) e.push(`${c}: marque pelo menos uma opção adequada.`);
      } else if (t === 'c') {
        if (!Array.isArray(v) || !v.length || v.length > 30) { e.push(`${c}: de 1 a 30 cartões.`); continue; }
        v.forEach((x, j) => { if (!x || typeof x !== 'object') { e.push(`${c}[${j + 1}]: cartão inválido.`); return; }
          for (const kk of Object.keys(x)) if (!['frente', 'verso'].includes(kk)) e.push(`${c}[${j + 1}]: campo não permitido.`);
          texto(x.frente, LIM.curto, `${c}[${j + 1}].frente`, e); texto(x.verso, LIM.texto, `${c}[${j + 1}].verso`, e); });
      } else if (t === 'q') {
        if (!Array.isArray(v) || v.length < 2 || v.length > 20) { e.push(`${c}: de 2 a 20 quadros.`); continue; }
        v.forEach((x, j) => { if (!x || typeof x !== 'object') { e.push(`${c}[${j + 1}]: quadro inválido.`); return; }
          for (const kk of Object.keys(x)) if (!['titulo', 'narracao', 'visual', 'plano', 'legenda'].includes(kk)) e.push(`${c}[${j + 1}]: campo não permitido.`);
          texto(x.titulo, LIM.curto, `${c}[${j + 1}].titulo`, e); texto(x.narracao, LIM.texto, `${c}[${j + 1}].narracao`, e);
          if (x.legenda != null) texto(x.legenda, LIM.curto, `${c}[${j + 1}].legenda`, e);
          if (!VISUAIS.includes(x.visual)) e.push(`${c}[${j + 1}].visual: escolha um pictograma da lista (${VISUAIS.join(', ')}).`);
          if (x.plano != null && !PLANOS.includes(x.plano)) e.push(`${c}[${j + 1}].plano: geral, medio ou detalhe.`); });
      } else if (t === 'x') { if (!LAB.SIMULADORES[v]) e.push(`${c}: simulador desconhecido.`); }
      else if (t === 'a') { if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/i.test(v) || !arquivoExiste(v)) e.push(`${c}: arquivo da biblioteca não encontrado (vídeo e legenda só por arquivo local).`); }
    }
  });
  if (e.length) throw erro(422, 'Aula Mundial inválida.', { erros: [...new Set(e)].slice(0, 40) });
  return { formato: FORMATO, blocos: blocos.map(b => { const o = { tipo: b.tipo }; for (const k of Object.keys(BLOCOS[b.tipo])) if (b[k] !== undefined && b[k] !== null && b[k] !== '') o[k] = b[k]; return o; }) };
}
// Componentes presentes (inventário e etiqueta na interface).
function componentes(doc) {
  const tipos = new Set((doc?.blocos || []).map(b => b.tipo)), out = [];
  if (tipos.has('cartoes')) out.push('Mundial Cards');
  if (tipos.has('lab')) out.push('Mundial Lab');
  if ((doc?.blocos || []).filter(b => b.tipo === 'decisao').length >= 2) out.push('Mundial Challenge');
  if (tipos.has('recuperacao')) out.push('Mundial Recall');
  if (tipos.has('video')) out.push('Mundial Cinema');
  if (tipos.has('sequencia')) out.push('Mundial Cinema (storyboard animado)');
  if (tipos.has('pratica')) out.push('Mundial Practice');
  return out;
}

module.exports = { FORMATO, BLOCOS, LIM, VISUAIS, PLANOS, validar, componentes };
