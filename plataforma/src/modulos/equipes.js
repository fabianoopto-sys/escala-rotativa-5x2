'use strict';
// Inteligência de equipes: sugestão de Equipe A / Equipe B (almoço; valores internos '1'/'2' preservados) com explicação, sempre sujeita à aprovação.
// Ordem de prioridade: (1) legal (2) disponibilidade (3) cobertura mínima (4) liderança (5) autonomia/competências
// (6) mentoria (7) equilíbrio (8) preferências. Não usa questionários de estilo nem "compatibilidade psicológica".
const CR = require('./competencias_regras');
const EQ = t => ({ 1: 'A', 2: 'B' })[t] || t;   // rótulo visível da equipe de almoço

function avaliarDivisao(pessoas, divisao, essenciais) {
  const times = ['1', '2'].map(t => pessoas.filter(p => divisao[p.id] === t));
  const motivos = [], conflitos = [];
  let pontos = 0;
  // (4) Liderança: cada equipe com alguém da gerência (a outra equipe fica com a loja durante o almoço).
  const lid = times.map(t => t.filter(p => p.gerencia).length);
  if (lid.every(n => n >= 1)) { pontos += 1000; motivos.push('Há alguém da gerência em cada equipe (cobertura teórica pela composição; a presença efetiva depende da escala, folgas, férias e ausências).'); }
  else if (pessoas.filter(p => p.gerencia).length >= 2) conflitos.push('A gerência está concentrada em uma só equipe.');
  // (5) Autonomia: competências essenciais com pessoa autônoma em cada time.
  for (const c of essenciais) {
    const cob = times.map(t => t.some(p => p.autonomas.has(c)));
    if (cob.every(Boolean)) pontos += 60; else if (pessoas.filter(p => p.autonomas.has(c)).length >= 2) conflitos.push(`"${c}" sem autônomo em uma das equipes.`);
  }
  // (6) Mentoria: novatos com mentor na mesma equipe.
  for (const t of times) for (const n of t.filter(p => p.novato)) {
    if (t.some(p => p.mentor && p.id !== n.id)) pontos += 40; else conflitos.push(`${n.nome} (novato) sem mentor na mesma equipe.`);
  }
  // (7) Equilíbrio de tamanho e de novatos.
  pontos -= 25 * Math.abs(times[0].length - times[1].length);
  pontos -= 15 * Math.abs(times[0].filter(p => p.novato).length - times[1].filter(p => p.novato).length);
  // (8) Preferências declaradas (peso baixo, nunca supera as anteriores).
  for (const p of pessoas) if (p.preferencia && p.preferencia === divisao[p.id]) pontos += 2;
  return { pontos, motivos, conflitos };
}

// §15 Comparativo por equipe. Durante o almoço de uma equipe, quem atende é a outra: a "faixa" mostra quem fica na loja.
// Teórica = composição; efetiva = composição menos quem está em férias, ausência ou folga (escala importada) na data.
function resumoEquipes(pessoas, div, essenciais, ausentes = new Set()) {
  return ['1', '2'].map(t => {
    const todos = pessoas.filter(p => div[p.id] === t), presentes = todos.filter(p => !ausentes.has(p.id));
    const medir = grupo => {
      const cobertas = essenciais.filter(c => grupo.some(p => p.autonomas.has(c)));
      const alertas = [];
      if (!grupo.some(p => p.gerencia)) alertas.push('Sem gerência na composição');
      if (grupo.some(p => p.novato) && !grupo.some(p => p.mentor)) alertas.push('Novato sem mentor habilitado na mesma equipe');
      return { pessoas: grupo.length, gerencia: grupo.filter(p => p.gerencia).length, mentores: grupo.filter(p => p.mentor).length, novatos: grupo.filter(p => p.novato).length,
        autonomos: grupo.filter(p => p.autonomas.size).length, cobertura: essenciais.length ? Math.round(1000 * cobertas.length / essenciais.length) / 10 : null,
        cobertas: cobertas.length, total: essenciais.length, descobertas: essenciais.filter(c => !cobertas.includes(c)), alertas };
    };
    return { time: t, rotulo: `Equipe ${EQ(t)}`, almocoDe: `Equipe ${EQ(t === '1' ? '2' : '1')}`, teorica: medir(todos), efetiva: medir(presentes),
      ausentes: todos.filter(p => ausentes.has(p.id)).map(p => p.nome) };
  });
}
function ausentesEm(db, estabelecimentoId, data) {
  const ids = db.prepare(`SELECT a.funcionario_id AS id FROM ausencias a JOIN funcionarios f ON f.id = a.funcionario_id WHERE f.estabelecimento_id = ? AND a.inicio <= ? AND a.fim >= ?
    UNION SELECT fe.funcionario_id FROM ferias fe JOIN funcionarios f ON f.id = fe.funcionario_id WHERE f.estabelecimento_id = ? AND fe.status <> 'cancelada' AND fe.inicio <= ? AND date(fe.inicio, '+' || (fe.dias - 1) || ' days') >= ?
    UNION SELECT funcionario_id FROM escala_dias WHERE estabelecimento_id = ? AND data = ? AND situacao IN ('folga', 'feriado', 'ferias', 'ausencia')`) /* BETA 0.5: folgas da escala importada */
    .all(estabelecimentoId, data, data, estabelecimentoId, data, data, estabelecimentoId, data);
  return new Set(ids.map(x => x.id));
}

function sugerirTimes(db, estabelecimentoId, { funcoesAtendimento = null, data = new Date().toISOString().slice(0, 10) } = {}) {
  const funcs = db.prepare('SELECT f.*, fu.nome AS funcao, fu.gerencia FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1').all(estabelecimentoId);
  const elegiveis = funcs.filter(f => funcoesAtendimento ? funcoesAtendimento.includes(f.funcao_id) : (f.gerencia || /vend|consult|atend/i.test(f.funcao || '')));
  const dados = { requisitos: db.prepare('SELECT * FROM requisitos').all(), individuais: db.prepare('SELECT * FROM requisitos_individuais').all(), registros: db.prepare('SELECT * FROM niveis_demonstrados').all(), competencias: db.prepare('SELECT * FROM competencias WHERE ativo = 1').all() };
  const pessoas = elegiveis.map(f => {
    const a = CR.analisarIndividual(f, dados);
    return { id: f.id, nome: f.nome, gerencia: !!f.gerencia, novato: !!f.necessita_acompanhamento, mentor: !!f.habilitado_mentoria,
      autonomas: new Set(a.itens.filter(i => i.autonomo && i.classificacao === 'essencial').map(i => i.competencia)),
      preferencia: (/(?:time|equipe)\s*([12ab])/i.exec(f.preferencias_escala || '') || [])[1]?.replace(/a/i, '1').replace(/b/i, '2') || null, atual: f.time_almoco || '' };
  });
  if (pessoas.length < 2) return { sugestao: {}, explicacao: ['Pessoas insuficientes para dividir em duas equipes.'], conflitos: [] };
  const essenciais = [...new Set(pessoas.flatMap(p => [...p.autonomas]))];
  // Busca local determinística: parte de uma divisão alternada e troca pessoas enquanto melhorar.
  const ordem = [...pessoas].sort((a, b) => b.gerencia - a.gerencia || b.mentor - a.mentor || a.novato - b.novato || a.nome.localeCompare(b.nome));
  const div = {}; ordem.forEach((p, i) => { div[p.id] = i % 2 ? '2' : '1'; });
  let melhor = avaliarDivisao(pessoas, div, essenciais);
  for (let rodada = 0, melhorou = true; melhorou && rodada < 50; rodada++) {
    melhorou = false;
    for (const a of pessoas) for (const b of pessoas) {
      if (div[a.id] === div[b.id]) continue;
      [div[a.id], div[b.id]] = [div[b.id], div[a.id]];
      const r = avaliarDivisao(pessoas, div, essenciais);
      if (r.pontos > melhor.pontos) { melhor = r; melhorou = true; } else [div[a.id], div[b.id]] = [div[b.id], div[a.id]];
    }
  }
  const atual = pessoas.every(p => p.atual) ? avaliarDivisao(pessoas, Object.fromEntries(pessoas.map(p => [p.id, p.atual])), essenciais) : null;
  return {
    sugestao: div,
    times: ['1', '2'].map(t => ({ time: t, rotulo: `Equipe ${EQ(t)}`, pessoas: pessoas.filter(p => div[p.id] === t).map(p => ({ id: p.id, nome: p.nome, gerencia: p.gerencia, novato: p.novato, mentor: p.mentor, muda: p.atual && p.atual !== t })) })),
    explicacao: [...melhor.motivos, `Competências essenciais com autônomo nas duas equipes: ${essenciais.filter(c => ['1', '2'].every(t => pessoas.some(p => div[p.id] === t && p.autonomas.has(c)))).length} de ${essenciais.length}.`],
    conflitos: melhor.conflitos,
    comparacaoAtual: atual ? { conflitosAtuais: atual.conflitos } : null,
    data, comparativo: resumoEquipes(pessoas, div, essenciais, ausentesEm(db, estabelecimentoId, data)),
    comparativoAtual: pessoas.some(p => p.atual) ? resumoEquipes(pessoas, Object.fromEntries(pessoas.map(p => [p.id, p.atual])), essenciais, ausentesEm(db, estabelecimentoId, data)) : null,
    observacao: 'Sugestão gerada por regras objetivas (liderança, autonomia comprovada, mentoria e equilíbrio). Requer aprovação da gerência antes de aplicar.',
  };
}

module.exports = { sugerirTimes, avaliarDivisao, resumoEquipes };
