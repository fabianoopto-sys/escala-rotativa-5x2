'use strict';
// Academia 2.4 — Minha Jornada: linha do tempo única do desenvolvimento de cada funcionário (decisão de 11/12/2026).
// Somente leitura e sem regra nova: junta o que já existe (trajetória funcional, estudo, provas, prática, devolutivas,
// certificados, medalhas) e os próximos passos. Visões: 'propria' (o colaborador), 'lideranca' (gerência, só a própria loja:
// sem autoavaliação e reflexões) e 'administracao' (decisão de 12/12/2026: a administração vê todos os dados da jornada, inclusive
// as datas de autoavaliação e reflexões). Conteúdo do Mundial Talentos continua regido pelo consentimento, na tela própria.
const { erro } = require('../http');
const CICLO = require('./ciclo_avaliacao');
const { MEDALHAS } = require('./evolution_regras');

const NOME_MEDALHA = Object.fromEntries(MEDALHAS.map(([c, n]) => [c, n]));
const TIPO_PROVA = { diagnostica: 'Avaliação diagnóstica (Marco Zero)', direcionada: 'Prova direcionada', manutencao: 'Prova de manutenção', equivalente: 'Prova equivalente' };
const HIST = { admissao: 'Admissão', transferencia: 'Transferência de loja', funcao: 'Mudança de função', carreira: 'Nível de carreira registrado', readmissao: 'Readmissão', desligamento: 'Desligamento' };
const NIVEL = { junior: 'Júnior', pleno: 'Pleno', senior: 'Sênior' };

function jornada(db, funcionarioId, { visao = 'propria', hoje = new Date().toISOString().slice(0, 10) } = {}) {
  const f = db.prepare(`SELECT f.id, f.nome, f.admissao, f.nivel_carreira, f.ativo, e.nome loja, fn.nome funcao FROM funcionarios f
    JOIN estabelecimentos e ON e.id = f.estabelecimento_id LEFT JOIN funcoes fn ON fn.id = f.funcao_id WHERE f.id = ?`).get(funcionarioId);
  if (!f) throw erro(404, 'Funcionário não encontrado.');
  const propria = visao === 'propria', autoconhecimento = propria || visao === 'administracao';
  const ev = [], add = (data, grupo, titulo, detalhe = null) => { if (data) ev.push({ data, grupo, titulo, detalhe }); };
  const todos = (sql, ...a) => db.prepare(sql).all(...a);

  // Trajetória funcional (histórico imutável; correções anulam o registro corrigido).
  const corrigidos = new Set(todos('SELECT corrige_id FROM funcionario_historico WHERE funcionario_id = ? AND corrige_id IS NOT NULL', funcionarioId).map(r => r.corrige_id));
  for (const h of todos(`SELECT h.*, e.nome loja, fn.nome funcao FROM funcionario_historico h LEFT JOIN estabelecimentos e ON e.id = h.estabelecimento_id
    LEFT JOIN funcoes fn ON fn.id = h.funcao_id WHERE h.funcionario_id = ? AND h.tipo <> 'correcao' ORDER BY h.vigencia`, funcionarioId)) {
    if (corrigidos.has(h.id)) continue;
    add(h.vigencia, 'trajetoria', HIST[h.tipo] || h.tipo, [h.loja, h.funcao, h.nivel_carreira ? NIVEL[h.nivel_carreira] : null].filter(Boolean).join(' • ') || null);
  }
  // Estudo: matrículas e cursos com estudo concluído (aulas agrupadas por curso para não poluir a linha do tempo).
  for (const m of todos(`SELECT m.criada_em, m.origem, n.titulo FROM acad_matriculas m JOIN acad_nos n ON n.id = m.curso_id WHERE m.funcionario_id = ?`, funcionarioId))
    add(m.criada_em, 'estudo', `Matrícula: ${m.titulo}`, m.origem === 'voluntaria' ? 'Por iniciativa própria' : 'Indicada pela gestão');
  for (const a of todos(`SELECT substr(p.concluido_em, 1, 10) dia, COUNT(*) n FROM acad_progresso p JOIN acad_nos n ON n.id = p.no_id
    WHERE p.funcionario_id = ? AND p.status = 'concluida' AND n.nivel = 'aula' GROUP BY dia`, funcionarioId))
    add(a.dia, 'estudo', a.n === 1 ? '1 aula estudada' : `${a.n} aulas estudadas`, 'Registro feito pelo próprio colaborador');
  // Avaliações.
  for (const p of todos(`SELECT tipo, modulo, nota, finalizada_em FROM provas WHERE funcionario_id = ? AND status = 'finalizada'`, funcionarioId))
    add(p.finalizada_em, 'avaliacao', `${TIPO_PROVA[p.tipo] || 'Prova'} — ${p.modulo}`, p.nota != null ? `Nota ${Math.round(p.nota)}` : 'Aguardando correção humana');
  for (const p of todos(`SELECT a.concluida_em, n.titulo FROM acad_praticas a JOIN acad_nos n ON n.id = a.curso_id WHERE a.funcionario_id = ? AND a.status = 'concluida'`, funcionarioId))
    add(p.concluida_em, 'avaliacao', `Prática observada — ${p.titulo}`);
  for (const o of todos(`SELECT tipo, concluida_em FROM avaliacoes_observadas WHERE funcionario_id = ? AND status = 'concluida'`, funcionarioId))
    add(o.concluida_em, 'avaliacao', o.tipo === 'gerencia' ? 'Observação da gerência' : 'Avaliação prática (checklist)');
  // Devolutivas.
  for (const d of todos(`SELECT registrado_em, ciencia_em, prazo FROM auto_feedbacks WHERE funcionario_id = ?`, funcionarioId)) {
    add(d.registrado_em, 'devolutiva', 'Devolutiva registrada pela liderança', d.prazo ? `Prazo das ações: ${d.prazo}` : null);
    add(d.ciencia_em, 'devolutiva', 'Ciência da devolutiva registrada');
  }
  // Reconhecimento.
  for (const c of todos(`SELECT numero, titulo, emitido_em, status FROM certificados WHERE funcionario_id = ?`, funcionarioId))
    add(c.emitido_em, 'reconhecimento', `Certificado: ${c.titulo}`, `${c.numero}${c.status === 'cancelado' ? ' (cancelado)' : ''}`);
  for (const m of todos(`SELECT codigo, tipo, desbloqueada_em FROM ev_conquistas WHERE funcionario_id = ?`, funcionarioId))
    add(m.desbloqueada_em, 'reconhecimento', m.tipo === 'medalha' ? `Medalha: ${NOME_MEDALHA[m.codigo] || m.codigo}` : `Conquista: ${m.codigo}`);
  // Autoconhecimento (só datas): o próprio colaborador e a administração; não aparece na visão da gerência.
  if (autoconhecimento) {
    for (const a of todos(`SELECT tipo, enviada_em FROM auto_avaliacoes WHERE funcionario_id = ? AND status = 'enviada'`, funcionarioId))
      add(a.enviada_em, 'autoconhecimento', a.tipo === 'inicial' ? 'Autoavaliação inicial enviada' : 'Reautoavaliação enviada');
    const refl = todos(`SELECT substr(registrado_em, 1, 10) dia, COUNT(*) n FROM auto_reflexoes WHERE funcionario_id = ? GROUP BY dia`, funcionarioId);
    for (const r of refl) add(r.dia, 'autoconhecimento', r.n === 1 ? 'Reflexão registrada' : `${r.n} reflexões registradas`);
  }
  // Mesmo evento repetido no mesmo dia (ex.: medalha registrada em duas temporadas) aparece uma vez só.
  const vistos = new Set();
  for (let i = ev.length - 1; i >= 0; i--) { const k = `${String(ev[i].data).slice(0, 10)}|${ev[i].titulo}`; if (vistos.has(k)) ev.splice(i, 1); else vistos.add(k); }
  ev.sort((a, b) => String(b.data).localeCompare(String(a.data)));

  // Próximos passos (fatos do banco; nada é criado aqui).
  const passos = [];
  const agendados = todos(`SELECT tipo, titulo, inicio FROM agendamentos WHERE funcionario_id = ? AND status = 'agendado' AND fim >= ? ORDER BY inicio LIMIT 5`, funcionarioId, hoje);
  for (const a of agendados) passos.push({ titulo: a.titulo, quando: a.inicio, tipo: a.tipo });
  const provas = todos(`SELECT tipo, modulo, disponivel_em, status FROM provas WHERE funcionario_id = ? AND status IN ('agendada','disponivel','em_andamento') ORDER BY disponivel_em LIMIT 5`, funcionarioId);
  for (const p of provas) passos.push({ titulo: `${TIPO_PROVA[p.tipo] || 'Prova'} — ${p.modulo}${p.status === 'em_andamento' ? ' (em andamento)' : ''}`, quando: p.disponivel_em, tipo: 'prova' });
  const semCiencia = db.prepare('SELECT COUNT(*) n FROM auto_feedbacks WHERE funcionario_id = ? AND ciencia_em IS NULL').get(funcionarioId).n;
  if (semCiencia) passos.push({ titulo: propria ? `Registrar ciência de ${semCiencia} devolutiva(s) no Meu Espelho` : `${semCiencia} devolutiva(s) aguardando a ciência do colaborador`, quando: null, tipo: 'devolutiva' });
  const ciclo = CICLO.meu(db, funcionarioId, { hoje });
  const faltam = CICLO.ETAPAS.filter(e => !ciclo.atual.etapas[e.id].feito).map(e => e.titulo);
  if (faltam.length) passos.push({ titulo: `Ciclo do ${ciclo.atual.trimestre.rotulo}: falta ${faltam.join(', ')}`, quando: ciclo.atual.trimestre.fim, tipo: 'ciclo' });

  const contagem = g => ev.filter(e => e.grupo === g).length;
  return {
    pessoa: { id: f.id, nome: f.nome, loja: f.loja, funcao: f.funcao, admissao: f.admissao, nivel_carreira: f.nivel_carreira ? NIVEL[f.nivel_carreira] : null, ativo: !!f.ativo },
    visao, eventos: ev, proximos: passos, ciclo,
    resumo: { estudo: contagem('estudo'), avaliacoes: contagem('avaliacao'), devolutivas: contagem('devolutiva'), reconhecimentos: contagem('reconhecimento') },
    observacao: propria
      ? 'Sua jornada reúne o que você estudou, as avaliações, as devolutivas e os reconhecimentos. Autoavaliação e reflexões aparecem só para você.'
      : visao === 'administracao'
        ? 'Visão da administração: todos os registros da jornada, inclusive as datas de autoavaliação e reflexões. Consulta registrada na auditoria. Serve para acompanhar e apoiar, não para classificar pessoas.'
        : 'Visão da gerência: sem autoavaliação, reflexões ou Mundial Talentos. Serve para acompanhar e apoiar, não para classificar pessoas.',
  };
}

module.exports = { jornada };
