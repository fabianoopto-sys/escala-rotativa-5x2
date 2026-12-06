'use strict';
// Geração de provas (somente questões APROVADAS), embaralhamento, controle de repetição,
// provas equivalentes, correção objetiva e visão pública sem gabarito.
const crypto = require('node:crypto');

const OBJETIVAS = new Set(['multipla', 'vf', 'situacional', 'associacao']);
const DIST_PADRAO = { 1: 0.3, 2: 0.5, 3: 0.2 };

// Gerador pseudoaleatório reprodutível (semente registrada no snapshot da prova).
function rng(semente) {
  let h = crypto.createHash('sha256').update(String(semente)).digest().readUInt32LE(0) || 1;
  return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
}
function embaralhar(lista, r) { const a = [...lista]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// Alternativas que não podem ser embaralhadas sem perder o sentido: "todas/nenhuma das anteriores", "ambas" ou sequências
// numéricas/de datas (ordem crescente ajuda a leitura e não revela a resposta).
function ordemFixa(alts) {
  const txt = alts.map(a => String(a).toLowerCase());
  if (txt.some(a => /(todas|nenhuma) (as|das) (anteriores|alternativas)|ambas|as duas anteriores/.test(a))) return true;
  return alts.length > 1 && alts.every(a => /^[\d\s\/.,:–-]+(anos?)?$/i.test(String(a).trim()));
}

/**
 * @param questoes  banco (qualquer status — o filtro de aprovadas é aplicado aqui)
 * @param plano     [{competencia_id, quantidade}]
 * @param usadas    Set de questao_id já aplicadas recentemente a este funcionário
 * @param excluir   Set de questao_id a evitar (ex.: outra forma equivalente)
 */
function gerarProva({ questoes, plano, usadas = new Set(), excluir = new Set(), semente = crypto.randomUUID(), distribuicao = DIST_PADRAO, incluirNaoObjetivas = false }) {
  const r = rng(semente), avisos = [], escolhidas = [];
  const aprovadas = questoes.filter(q => q.status === 'aprovado' && (incluirNaoObjetivas || OBJETIVAS.has(q.tipo)));
  for (const { competencia_id, quantidade } of plano) {
    const doComp = aprovadas.filter(q => q.competencia_id === competencia_id && !excluir.has(q.id) && !escolhidas.some(e => e.id === q.id));
    if (doComp.length < quantidade) { avisos.push({ competencia_id, faltam: quantidade - doComp.length, disponiveis: doComp.length }); continue; }
    // Distribuição por dificuldade com preferência por questões não usadas recentemente.
    const alvo = { 1: Math.round(quantidade * distribuicao[1]), 3: Math.round(quantidade * distribuicao[3]) };
    alvo[2] = quantidade - alvo[1] - alvo[3];
    const sel = [];
    // Preferência: não usadas recentemente por esta pessoa; depois, menor exposição global (usos); empate → ordem aleatória.
    const faixa = q => Math.floor((q.usos || 0) / 5); // faixas de exposição evitam escolher sempre as mesmas questões
    const ordenar = lista => embaralhar(lista, r).sort((a, b) => (usadas.has(a.id) - usadas.has(b.id)) || (faixa(a) - faixa(b)));
    for (const d of [2, 1, 3]) sel.push(...ordenar(doComp.filter(q => q.dificuldade === d)).slice(0, alvo[d]));
    if (sel.length < quantidade) sel.push(...ordenar(doComp.filter(q => !sel.includes(q))).slice(0, quantidade - sel.length));
    if (sel.some(q => usadas.has(q.id))) avisos.push({ competencia_id, repetidas: sel.filter(q => usadas.has(q.id)).length });
    escolhidas.push(...sel);
  }
  const insuficiente = avisos.some(a => a.faltam);
  const itens = embaralhar(escolhidas, r).map(q => {
    const alts = JSON.parse(typeof q.alternativas === 'string' ? q.alternativas : JSON.stringify(q.alternativas || []));
    const gab = typeof q.gabarito === 'string' ? JSON.parse(q.gabarito) : q.gabarito;
    let ordem = alts.map((_, i) => i), gabarito = gab;
    if ((q.tipo === 'multipla' || q.tipo === 'situacional') && !ordemFixa(alts)) { ordem = embaralhar(ordem, r); gabarito = ordem.indexOf(gab); }
    if (q.tipo === 'associacao') { ordem = embaralhar(ordem, r); } // embaralha a coluna da direita
    return { questao_id: q.id, codigo: q.codigo, versao: q.versao, tipo: q.tipo, competencia_id: q.competencia_id, dificuldade: q.dificuldade,
      enunciado: q.enunciado, alternativas: q.tipo === 'associacao' ? alts : ordem.map(i => alts[i]), ordem, gabarito, justificativa: q.justificativa || '', referencia: q.referencia || '' };
  });
  return { itens, avisos, insuficiente, semente };
}

// Formas equivalentes: mesmo plano, conjuntos de questões o mais disjuntos possível.
function gerarEquivalentes(args, quantas = 2) {
  const formas = [], excluir = new Set(args.excluir || []);
  for (let i = 0; i < quantas; i++) {
    const p = gerarProva({ ...args, excluir, semente: `${args.semente || 'eq'}-${i}` });
    formas.push(p); p.itens.forEach(it => excluir.add(it.questao_id));
  }
  return formas;
}

// O navegador nunca recebe gabarito, justificativa nem a ordem original antes da finalização.
function visaoPublica(itens) {
  return itens.map((it, i) => ({ item: i, tipo: it.tipo, enunciado: it.enunciado,
    alternativas: it.tipo === 'associacao' ? { esquerda: it.alternativas.map(a => a.esquerda), direita: it.ordem.map(j => it.alternativas[j].direita) } : it.alternativas,
    dificuldade: it.dificuldade }));
}

function corrigirItem(it, resposta) {
  if (!OBJETIVAS.has(it.tipo)) return { pontos: null, pendente: true };
  if (resposta == null) return { pontos: 0 };
  if (it.tipo === 'vf') return { pontos: Boolean(resposta) === Boolean(it.gabarito) ? 1 : 0 };
  if (it.tipo === 'multipla' || it.tipo === 'situacional') return { pontos: Number(resposta) === it.gabarito ? 1 : 0 };
  if (it.tipo === 'associacao') {
    // resposta: para cada linha da esquerda, o índice escolhido na coluna da direita (já embaralhada)
    const certas = it.alternativas.reduce((a, _, i) => a + (it.ordem[Number(resposta[i])] === i ? 1 : 0), 0);
    return { pontos: Math.round(100 * certas / it.alternativas.length) / 100 };
  }
  return { pontos: 0 };
}

function corrigir(itens, respostas, revisoes = []) {
  const porComp = {}, detalhes = [];
  let soma = 0, max = 0, pendentes = 0;
  itens.forEach((it, i) => {
    let c = corrigirItem(it, respostas[i]);
    const rev = revisoes.find(r => r.item === i);
    if (c.pendente && rev) c = { pontos: rev.pontuacao };
    if (c.pendente) pendentes++;
    else { soma += c.pontos; max += 1; const pc = porComp[it.competencia_id] ||= { pontos: 0, total: 0 }; pc.pontos += c.pontos; pc.total += 1; }
    detalhes.push({ item: i, codigo: it.codigo, competencia_id: it.competencia_id, pontos: c.pendente ? null : c.pontos, pendente: !!c.pendente,
      gabarito: it.tipo === 'vf' ? it.gabarito : it.tipo === 'associacao' ? null : it.gabarito, justificativa: it.justificativa, referencia: it.referencia });
  });
  const competencias = Object.fromEntries(Object.entries(porComp).map(([k, v]) => [k, { ...v, percentual: Math.round(100 * v.pontos / v.total) }]));
  return { nota: max ? Math.round(1000 * soma / max) / 10 : null, competencias, detalhes, pendentes };
}

module.exports = { OBJETIVAS, DIST_PADRAO, rng, embaralhar, ordemFixa, gerarProva, gerarEquivalentes, visaoPublica, corrigirItem, corrigir };
