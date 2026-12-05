'use strict';
// Inteligência de equipes: sugestão de Time 1 / Time 2 (almoço) com explicação, sempre sujeita à aprovação.
// Ordem de prioridade: (1) legal (2) disponibilidade (3) cobertura mínima (4) liderança (5) autonomia/competências
// (6) mentoria (7) equilíbrio (8) preferências. Não usa questionários de estilo nem "compatibilidade psicológica".
const CR = require('./competencias_regras');

function avaliarDivisao(pessoas, divisao, essenciais) {
  const times = ['1', '2'].map(t => pessoas.filter(p => divisao[p.id] === t));
  const motivos = [], conflitos = [];
  let pontos = 0;
  // (4) Liderança: cada time com alguém da gerência (o outro time fica com a loja durante o almoço).
  const lid = times.map(t => t.filter(p => p.gerencia).length);
  if (lid.every(n => n >= 1)) { pontos += 1000; motivos.push('Há alguém da gerência em cada time: a loja nunca fica sem gerência no almoço.'); }
  else if (pessoas.filter(p => p.gerencia).length >= 2) conflitos.push('A gerência está concentrada em um só time.');
  // (5) Autonomia: competências essenciais com pessoa autônoma em cada time.
  for (const c of essenciais) {
    const cob = times.map(t => t.some(p => p.autonomas.has(c)));
    if (cob.every(Boolean)) pontos += 60; else if (pessoas.filter(p => p.autonomas.has(c)).length >= 2) conflitos.push(`"${c}" sem autônomo em um dos times.`);
  }
  // (6) Mentoria: novatos com mentor no mesmo time.
  for (const t of times) for (const n of t.filter(p => p.novato)) {
    if (t.some(p => p.mentor && p.id !== n.id)) pontos += 40; else conflitos.push(`${n.nome} (novato) sem mentor no mesmo time.`);
  }
  // (7) Equilíbrio de tamanho e de novatos.
  pontos -= 25 * Math.abs(times[0].length - times[1].length);
  pontos -= 15 * Math.abs(times[0].filter(p => p.novato).length - times[1].filter(p => p.novato).length);
  // (8) Preferências declaradas (peso baixo, nunca supera as anteriores).
  for (const p of pessoas) if (p.preferencia && p.preferencia === divisao[p.id]) pontos += 2;
  return { pontos, motivos, conflitos };
}

function sugerirTimes(db, estabelecimentoId, { funcoesAtendimento = null } = {}) {
  const funcs = db.prepare('SELECT f.*, fu.nome AS funcao, fu.gerencia FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1').all(estabelecimentoId);
  const elegiveis = funcs.filter(f => funcoesAtendimento ? funcoesAtendimento.includes(f.funcao_id) : (f.gerencia || /vend|consult|atend/i.test(f.funcao || '')));
  const dados = { requisitos: db.prepare('SELECT * FROM requisitos').all(), individuais: db.prepare('SELECT * FROM requisitos_individuais').all(), registros: db.prepare('SELECT * FROM niveis_demonstrados').all(), competencias: db.prepare('SELECT * FROM competencias WHERE ativo = 1').all() };
  const pessoas = elegiveis.map(f => {
    const a = CR.analisarIndividual(f, dados);
    return { id: f.id, nome: f.nome, gerencia: !!f.gerencia, novato: !!f.necessita_acompanhamento, mentor: !!f.habilitado_mentoria,
      autonomas: new Set(a.itens.filter(i => i.autonomo && i.classificacao === 'essencial').map(i => i.competencia)),
      preferencia: (/time\s*([12])/i.exec(f.preferencias_escala || '') || [])[1] || null, atual: f.time_almoco || '' };
  });
  if (pessoas.length < 2) return { sugestao: {}, explicacao: ['Pessoas insuficientes para dividir em dois times.'], conflitos: [] };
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
    times: ['1', '2'].map(t => ({ time: t, pessoas: pessoas.filter(p => div[p.id] === t).map(p => ({ id: p.id, nome: p.nome, gerencia: p.gerencia, novato: p.novato, mentor: p.mentor, muda: p.atual && p.atual !== t })) })),
    explicacao: [...melhor.motivos, `Competências essenciais com autônomo nos dois times: ${essenciais.filter(c => ['1', '2'].every(t => pessoas.some(p => div[p.id] === t && p.autonomas.has(c)))).length} de ${essenciais.length}.`],
    conflitos: melhor.conflitos,
    comparacaoAtual: atual ? { conflitosAtuais: atual.conflitos } : null,
    observacao: 'Sugestão gerada por regras objetivas (liderança, autonomia comprovada, mentoria e equilíbrio). Requer aprovação da gerência antes de aplicar.',
  };
}

module.exports = { sugerirTimes, avaliarDivisao };
