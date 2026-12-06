'use strict';
// Auditoria automática do banco de questões preliminar (§14): aponta problemas OBJETIVOS (erros) e sinais que pedem
// revisão humana (alertas). Não corrige nem aprova nada: a decisão pedagógica é sempre da equipe responsável.
// Uso: node ferramentas/auditar_questoes.js [--json]
const C = require('../conteudo');

const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const palavras = s => new Set(norm(s).split(' ').filter(w => w.length > 3));
const jaccard = (a, b) => { const A = palavras(a), B = palavras(b); if (!A.size || !B.size) return 0; let i = 0; for (const w of A) if (B.has(w)) i++; return i / (A.size + B.size - i); };
const ABSOLUTOS = /\b(sempre|nunca|jamais|somente|apenas|qualquer|nenhum|todos?|todas?)\b/;

function auditar(bancos = { atendimento: C.questoesAtendimento, cultura: C.questoesCultura, autoconhecimento: C.questoesAutoconhecimento }) {
  const compsValidas = new Set([...C.COMPETENCIAS_ATENDIMENTO, ...C.COMPETENCIAS_CULTURA].map(c => c[0]));
  const erros = [], alertas = [], resumo = {};
  const todas = [];
  for (const [modulo, lista] of Object.entries(bancos)) {
    const posicoes = [0, 0, 0, 0], porComp = {};
    lista.forEach((q, i) => {
      const { c: comp, d: dif, t: tipo, e: enunciado, a: alts = [], g: gab, j: just } = q, id = `${modulo}#${i + 1}`;
      todas.push({ id, enunciado, comp });
      porComp[comp] = (porComp[comp] || 0) + 1;
      if (![1, 2, 3].includes(dif)) erros.push({ id, problema: 'Dificuldade fora de 1–3' });
      if (!String(just || '').trim()) erros.push({ id, problema: 'Sem justificativa da resposta' });
      if (!String(q.obj || '').trim()) erros.push({ id, problema: 'Sem objetivo' });
      if (!String(q.ref || '').trim()) erros.push({ id, problema: 'Sem referência ao material didático' });
      if (modulo === 'autoconhecimento' ? comp != null : !compsValidas.has(comp)) erros.push({ id, problema: modulo === 'autoconhecimento' ? 'Autoconhecimento não pode ter competência técnica (não é nota)' : 'Competência inexistente' });
      if (String(enunciado).trim().length < 15) erros.push({ id, problema: 'Enunciado curto demais' });
      if (tipo !== 'vf' && Array.isArray(alts) && Number.isInteger(gab)) {
        if (!Array.isArray(q.inc) || q.inc.length !== alts.length || alts.some((_, k) => k !== gab && !String(q.inc[k] || '').trim())) erros.push({ id, problema: 'Falta explicação de alguma alternativa incorreta' });
        const lc = String(alts[gab] || '').length;
        alts.forEach((a, k) => { if (k !== gab && lc > 20 && a.length < 0.45 * lc) alertas.push({ id, problema: `Alternativa ${k + 1} muito curta perto da correta (pode parecer absurda)`, enunciado }); });
      }
      if (tipo === 'vf' && !String(q.inc || '').trim()) erros.push({ id, problema: 'V/F sem explicação da alternativa incorreta' });
      if (tipo === 'vf') {
        if (typeof gab !== 'boolean') erros.push({ id, problema: 'Verdadeiro/falso sem gabarito booleano' });
        if (alts.length) erros.push({ id, problema: 'Verdadeiro/falso com alternativas' });
        if (ABSOLUTOS.test(norm(enunciado))) alertas.push({ id, problema: 'V/F com termo absoluto (sempre, nunca, todos...): costuma entregar a resposta', enunciado });
        return;
      }
      if (!Array.isArray(alts) || alts.length < 3) { erros.push({ id, problema: 'Menos de 3 alternativas' }); return; }
      if (!Number.isInteger(gab) || gab < 0 || gab >= alts.length) { erros.push({ id, problema: 'Gabarito fora das alternativas' }); return; }
      const n = alts.map(norm);
      if (new Set(n).size !== n.length) erros.push({ id, problema: 'Alternativas repetidas' });
      if (n.some(a => /todas as (anteriores|alternativas)|nenhuma das (anteriores|alternativas)/.test(a))) alertas.push({ id, problema: '"Todas/nenhuma das anteriores": evite', enunciado });
      posicoes[gab] = (posicoes[gab] || 0) + 1;
      // Resposta óbvia: a correta é muito mais longa que a média das demais.
      const len = alts.map(a => a.length), outras = len.filter((_, k) => k !== gab), media = outras.reduce((s, x) => s + x, 0) / outras.length;
      if (len[gab] > 1.9 * media && len[gab] - media > 25) alertas.push({ id, problema: `Correta ${(len[gab] / media).toFixed(1)}× mais longa que as erradas (pista de resposta)`, enunciado });
      // Pista lexical: a correta repete palavras do enunciado que nenhuma errada repete.
      const pe = palavras(enunciado), comum = k => [...palavras(alts[k])].filter(w => pe.has(w)).length;
      if (comum(gab) >= 2 && outras.length && alts.every((_, k) => k === gab || comum(k) === 0)) alertas.push({ id, problema: 'Só a correta repete palavras do enunciado (pista lexical)', enunciado });
      // Ambiguidade: alternativa errada quase igual à correta.
      alts.forEach((a, k) => { if (k !== gab && palavras(alts[gab]).size >= 3 && jaccard(a, alts[gab]) >= 0.7) alertas.push({ id, problema: `Alternativa ${k + 1} quase igual à correta (possível ambiguidade)`, enunciado }); });
      if (/(^|[^\p{L}])(NÃO|EXCETO|incorreta|contrária)([^\p{L}]|$)/u.test(enunciado)) alertas.push({ id, problema: 'Enunciado negativo (NÃO/EXCETO/incorreta): destacar ou reescrever', enunciado });
    });
    const totalPos = posicoes.reduce((s, x) => s + x, 0);
    resumo[modulo] = { questoes: lista.length, porCompetencia: porComp, posicaoGabarito: posicoes };
    if (totalPos >= 20) posicoes.forEach((p, k) => { if (p / totalPos > 0.45) alertas.push({ id: modulo, problema: `Gabarito concentrado na alternativa ${String.fromCharCode(65 + k)} (${p} de ${totalPos})` }); });
  }
  // Duplicadas (exatas = erro; muito parecidas = alerta), inclusive entre bancos.
  for (let i = 0; i < todas.length; i++) for (let j = i + 1; j < todas.length; j++) {
    const a = todas[i], b = todas[j];
    if (norm(a.enunciado) === norm(b.enunciado)) erros.push({ id: `${a.id} e ${b.id}`, problema: 'Enunciado duplicado' });
    else if (jaccard(a.enunciado, b.enunciado) >= 0.75) alertas.push({ id: `${a.id} e ${b.id}`, problema: 'Enunciados muito parecidos (possível duplicata)', enunciado: a.enunciado });
  }
  return { erros, alertas, resumo };
}

if (require.main === module) {
  const r = auditar();
  if (process.argv.includes('--json')) { console.log(JSON.stringify(r, null, 2)); process.exit(r.erros.length ? 1 : 0); }
  for (const [m, x] of Object.entries(r.resumo)) console.log(`${m}: ${x.questoes} questões; gabarito por posição A–D: ${x.posicaoGabarito.join('/')}`);
  console.log(`\nErros objetivos: ${r.erros.length}`); r.erros.forEach(e => console.log(`  ✗ ${e.id}: ${e.problema}`));
  console.log(`\nAlertas para revisão humana: ${r.alertas.length}`); r.alertas.forEach(e => console.log(`  ! ${e.id}: ${e.problema}${e.enunciado ? ` — "${e.enunciado.slice(0, 90)}"` : ''}`));
  process.exit(r.erros.length ? 1 : 0);
}
module.exports = { auditar };
