'use strict';
// Central de treinamentos: necessidade → sugestão → programação → execução → registro → reavaliação → resultado.
// Regras: horário só dentro da jornada de TODOS (participantes e mentor), fora dos almoços, folgas, férias, ausências e feriados;
// nada é concluído automaticamente (registro humano com presença individual e evidência).
const A = require('./aprendizagem_regras');
const D = require('../util/datas');
const { agora, novoId, json, transacao, obterConfig } = require('../db');
const { erro } = require('../http');

const MODALIDADES = { individual: 'Individual', dupla: 'Em dupla', coletivo: 'Coletivo', entre_lojas: 'Entre lojas' };
const PRIORIDADES = { critica: 'Crítica', moderada: 'Moderada', pequena: 'Pequena' };
const TIPO_AGENDA = { individual: 'pratica', dupla: 'treinamento_dupla', coletivo: 'treinamento_coletivo', entre_lojas: 'treinamento_coletivo' };
const ORDEM_PRIO = { critica: 0, moderada: 1, pequena: 2 };

const nivelAtual = (db, fid, cid, ate = null) => db.prepare(`SELECT nivel, registrado_em FROM niveis_demonstrados WHERE funcionario_id = ? AND competencia_id = ? AND estado = 'avaliado'
  ${ate ? 'AND registrado_em <= ?' : ''} ORDER BY registrado_em DESC LIMIT 1`).get(...[fid, cid, ate].filter(Boolean)) || null;

// 1–2. Necessidades (planos ativos) e sugestão de formato, com mentores possíveis e conteúdos aprovados vinculados.
function necessidades(db, { sql, args }) {
  const planos = db.prepare(`SELECT p.*, fn.nome AS funcionario_nome FROM planos p JOIN funcionarios fn ON fn.id = p.funcionario_id WHERE p.status = 'ativo' AND fn.ativo = 1 AND ${sql}`).all(...args)
    .map(p => ({ ...p, itens: json(p.itens, []) }));
  const cfg = { ...A.PARAMETROS_PADRAO, ...obterConfig(db, 'aprendizagem', {}) };
  const info = new Map(db.prepare('SELECT f.id, f.estabelecimento_id, f.funcao_id, fu.nome AS funcao FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id').all().map(x => [x.id, x]));
  const programados = new Set(db.prepare("SELECT t.competencia_id || '|' || tp.funcionario_id AS k FROM treinamentos t JOIN treinamento_participantes tp ON tp.treinamento_id = t.id WHERE t.status = 'programado'").all().map(x => x.k));
  return A.sugerirTreinamentos(planos, { minimoColetivo: cfg.minimoColetivo }).map(g => {
    const pessoas = g.pessoas.map(p => ({ ...p, ...info.get(p.id), programado: programados.has(`${g.competencia_id}|${p.id}`) }));
    const lojas = [...new Set(pessoas.map(p => p.estabelecimento_id))];
    const mentores = db.prepare(`SELECT DISTINCT f.id, f.nome, f.estabelecimento_id FROM funcionarios f JOIN niveis_demonstrados n ON n.funcionario_id = f.id
      WHERE f.ativo = 1 AND f.habilitado_mentoria = 1 AND n.competencia_id = ? AND n.autonomo = 1 AND n.estado = 'avaliado'`).all(g.competencia_id).filter(m => !pessoas.some(p => p.id === m.id));
    const conteudos = db.prepare("SELECT id, titulo, tipo, minutos FROM conteudos WHERE competencia_id = ? AND status = 'aprovado'").all(g.competencia_id);
    return { ...g, pessoas, prioridade: pessoas.some(p => p.nivel === 'critica') ? 'critica' : 'moderada', lojas, funcoes: [...new Set(pessoas.map(p => p.funcao).filter(Boolean))],
      modalidadeSugerida: lojas.length > 1 && g.formato === 'coletivo' ? 'entre_lojas' : g.formato, mentores, conteudos, pendentes: pessoas.filter(p => !p.programado).length };
  }).sort((a, b) => ORDEM_PRIO[a.prioridade] - ORDEM_PRIO[b.prioridade] || b.pessoas.length - a.pessoas.length);
}

function validarModalidade(modalidade, pessoas) {
  if (!MODALIDADES[modalidade]) throw erro(400, 'Modalidade inválida.');
  const n = pessoas.length, lojas = new Set(pessoas.map(p => p.estabelecimento_id)).size;
  if (modalidade === 'individual' && n !== 1) throw erro(400, 'Treinamento individual tem exatamente 1 participante.');
  if (modalidade === 'dupla' && n !== 2) throw erro(400, 'Treinamento em dupla tem exatamente 2 participantes.');
  if (modalidade === 'coletivo' && n < 3) throw erro(400, 'Treinamento coletivo exige ao menos 3 participantes.');
  if (modalidade === 'coletivo' && lojas > 1) throw erro(400, 'Participantes de lojas diferentes: use a modalidade "entre lojas".');
  if (modalidade === 'entre_lojas' && (n < 2 || lojas < 2)) throw erro(400, 'Treinamento entre lojas exige participantes de ao menos duas lojas.');
}

// Horário comum: interseção das jornadas, todas as faixas de almoço e indisponibilidades de cada pessoa (incluindo o mentor).
function horarioComum(db, pessoas, { aPartirDe, duracaoMin }) {
  const av = require('./avaliacao');
  const min = h => { const [a, b] = String(h).split(':').map(Number); return a * 60 + b; };
  const entrada = pessoas.map(p => p.jornada_entrada || '08:00').sort((a, b) => min(b) - min(a))[0];
  const saida = pessoas.map(p => p.jornada_saida || '18:00').sort((a, b) => min(a) - min(b))[0];
  if (min(saida) - min(entrada) < duracaoMin + 120) return null; // jornadas sem sobreposição útil
  const indisp = pessoas.map(p => av.indisponibilidade(db, p));
  const ocupados = pessoas.flatMap(p => db.prepare("SELECT inicio, fim FROM agendamentos WHERE funcionario_id = ? AND status = 'agendado'").all(p.id));
  return A.sugerirHorario({ aPartirDe, duracaoMin, jornada: { entrada, saida }, almoco: [...new Set(pessoas.map(p => av.almocoDe(db, p)).filter(Boolean))], ocupados, indisponivel: dia => indisp.some(f => f(dia)) });
}

// 3. Programação.
function programar(db, usuario, c, { escopo = null } = {}) {
  const ids = [...new Set(c.participantes || [])];
  if (!ids.length) throw erro(400, 'Selecione os participantes.');
  const titulo = String(c.titulo || '').trim(); if (!titulo) throw erro(400, 'Informe o título.');
  const duracaoMin = Number(c.duracao_min) || 30; if (duracaoMin < 15 || duracaoMin > 240) throw erro(400, 'Duração entre 15 e 240 minutos.');
  if (c.prioridade && !PRIORIDADES[c.prioridade]) throw erro(400, 'Prioridade inválida.');
  const pessoas = ids.map(id => db.prepare('SELECT * FROM funcionarios WHERE id = ? AND ativo = 1').get(id) || (() => { throw erro(400, 'Participante inválido ou inativo.'); })());
  if (escopo && pessoas.some(p => p.estabelecimento_id !== escopo)) throw erro(403, 'Participante fora da sua loja.');
  validarModalidade(c.modalidade, pessoas);
  const mentor = c.mentor_id ? db.prepare('SELECT * FROM funcionarios WHERE id = ? AND ativo = 1').get(c.mentor_id) : null;
  if (c.mentor_id && !mentor) throw erro(400, 'Mentor inválido.');
  if (mentor && ids.includes(mentor.id)) throw erro(400, 'O mentor não pode ser participante do mesmo treinamento.');
  if (c.conteudo_id && !db.prepare("SELECT 1 FROM conteudos WHERE id = ? AND status = 'aprovado'").get(c.conteudo_id)) throw erro(400, 'Conteúdo vinculado precisa estar aprovado.');
  const aPartirDe = D.valida(c.a_partir_de || '') ? c.a_partir_de : D.somarDias(D.hoje(), 1);
  const todos = mentor ? [...pessoas, mentor] : pessoas;
  const hor = horarioComum(db, todos, { aPartirDe, duracaoMin });
  if (!hor) throw erro(409, 'Não há horário comum dentro da jornada de todos nos próximos 30 dias (fora de almoço, folga, férias, ausências e feriados).');
  const id = novoId(), lojas = new Set(pessoas.map(p => p.estabelecimento_id));
  transacao(db, () => {
    db.prepare(`INSERT INTO treinamentos (id, estabelecimento_id, competencia_id, titulo, modalidade, prioridade, mentor_id, conteudo_id, duracao_min, inicio, fim, criado_por, criado_em)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, lojas.size === 1 ? pessoas[0].estabelecimento_id : null, c.competencia_id || null, titulo, c.modalidade, c.prioridade || 'moderada',
      mentor?.id || null, c.conteudo_id || null, duracaoMin, hor.inicio, hor.fim, usuario.id, agora());
    const ag = (fid, t) => { const a = novoId(); db.prepare('INSERT INTO agendamentos (id, funcionario_id, tipo, titulo, inicio, fim, referencia, motivo, criado_em) VALUES (?,?,?,?,?,?,?,?,?)').run(a, fid, TIPO_AGENDA[c.modalidade], t, hor.inicio, hor.fim, 'treinamento:' + id, null, agora()); return a; };
    for (const p of pessoas) db.prepare('INSERT INTO treinamento_participantes (treinamento_id, funcionario_id, agendamento_id, nivel_antes) VALUES (?,?,?,?)')
      .run(id, p.id, ag(p.id, titulo), c.competencia_id ? nivelAtual(db, p.id, c.competencia_id)?.nivel ?? null : null);
    if (mentor) ag(mentor.id, `Mentoria: ${titulo}`);
  });
  return detalhe(db, id);
}

// 4–5. Execução e registro (somente humano): presença por participante + evidência obrigatória; reavaliação dos presentes.
function registrar(db, usuario, id, c) {
  const t = db.prepare('SELECT * FROM treinamentos WHERE id = ?').get(id); if (!t) throw erro(404, 'Treinamento não encontrado.');
  if (t.status !== 'programado') throw erro(409, 'Treinamento já registrado ou cancelado.');
  if (t.inicio.slice(0, 10) > D.hoje()) throw erro(409, 'O registro só pode ser feito na data do treinamento ou depois.');
  const evidencia = String(c.evidencia || '').trim(); if (evidencia.length < 10) throw erro(400, 'Descreva a evidência da realização (ao menos 10 caracteres).');
  const parts = db.prepare('SELECT * FROM treinamento_participantes WHERE treinamento_id = ?').all(id), pres = c.presencas || {};
  if (parts.some(p => !['presente', 'ausente'].includes(pres[p.funcionario_id]))) throw erro(400, 'Informe presente ou ausente para cada participante.');
  if (!parts.some(p => pres[p.funcionario_id] === 'presente')) throw erro(400, 'Sem nenhum presente, cancele o treinamento em vez de registrá-lo.');
  const dias = Math.min(120, Math.max(7, Number(c.reavaliar_dias) || 30)), reavaliar = c.reavaliar === false ? null : D.somarDias(t.inicio.slice(0, 10), dias);
  const av = require('./avaliacao');
  transacao(db, () => {
    for (const p of parts) {
      const ok = pres[p.funcionario_id] === 'presente';
      db.prepare('UPDATE agendamentos SET status = ?, motivo = ? WHERE id = ?').run(ok ? 'realizado' : 'cancelado', ok ? null : 'Ausente no treinamento', p.agendamento_id);
      let reav = null;
      if (ok && reavaliar) { const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(p.funcionario_id); reav = av.agendar(db, f, { tipo: 'reavaliacao', titulo: `Reavaliação: ${t.titulo}`, aPartirDe: reavaliar, referencia: 'treinamento:' + id })?.id || null; }
      db.prepare('UPDATE treinamento_participantes SET presenca = ?, reavaliacao_id = ? WHERE treinamento_id = ? AND funcionario_id = ?').run(pres[p.funcionario_id], reav, id, p.funcionario_id);
    }
    db.prepare("UPDATE agendamentos SET status = 'realizado' WHERE referencia = ? AND motivo IS NULL AND status = 'agendado' AND titulo LIKE 'Mentoria:%'").run('treinamento:' + id);
    db.prepare("UPDATE treinamentos SET status = 'realizado', evidencia = ?, observacao = ?, reavaliar_em = ?, registrado_por = ?, registrado_em = ? WHERE id = ?")
      .run(evidencia, String(c.observacao || '').trim() || null, reavaliar, usuario.id, agora(), id);
  });
  return detalhe(db, id);
}

function cancelar(db, id, motivo) {
  const t = db.prepare('SELECT * FROM treinamentos WHERE id = ?').get(id); if (!t) throw erro(404, 'Treinamento não encontrado.');
  if (t.status !== 'programado') throw erro(409, 'Somente treinamentos programados podem ser cancelados.');
  if (String(motivo || '').trim().length < 5) throw erro(400, 'Informe o motivo do cancelamento.');
  transacao(db, () => {
    db.prepare("UPDATE agendamentos SET status = 'cancelado', motivo = ? WHERE referencia = ? AND status = 'agendado'").run(`Treinamento cancelado: ${motivo}`, 'treinamento:' + id);
    db.prepare("UPDATE treinamentos SET status = 'cancelado', motivo_cancelamento = ? WHERE id = ?").run(String(motivo).trim(), id);
  });
  return detalhe(db, id);
}

// 6–7. Etapa e resultado: evolução só conta com nova avaliação registrada DEPOIS do treinamento (nunca presumida).
function etapa(t, parts) {
  if (t.status === 'cancelado') return 'cancelado';
  if (t.status === 'programado') return t.inicio.slice(0, 10) <= D.hoje() ? 'execucao' : 'programacao';
  if (parts.some(p => p.presenca === 'presente' && p.nivel_depois == null)) return 'reavaliacao';
  return 'resultado';
}
function detalhe(db, id) {
  const t = db.prepare(`SELECT t.*, c.nome AS competencia, m.nome AS mentor, ct.titulo AS conteudo, e.nome AS estabelecimento FROM treinamentos t
    LEFT JOIN competencias c ON c.id = t.competencia_id LEFT JOIN funcionarios m ON m.id = t.mentor_id LEFT JOIN conteudos ct ON ct.id = t.conteudo_id LEFT JOIN estabelecimentos e ON e.id = t.estabelecimento_id WHERE t.id = ?`).get(id);
  if (!t) return null;
  const parts = db.prepare('SELECT tp.*, f.nome, f.estabelecimento_id FROM treinamento_participantes tp JOIN funcionarios f ON f.id = tp.funcionario_id WHERE tp.treinamento_id = ? ORDER BY f.nome').all(id).map(p => {
    const depois = t.status === 'realizado' && t.competencia_id ? db.prepare(`SELECT nivel, registrado_em FROM niveis_demonstrados WHERE funcionario_id = ? AND competencia_id = ? AND estado = 'avaliado' AND registrado_em > ? ORDER BY registrado_em DESC LIMIT 1`).get(p.funcionario_id, t.competencia_id, t.registrado_em) : null;
    return { funcionario_id: p.funcionario_id, nome: p.nome, estabelecimento_id: p.estabelecimento_id, presenca: p.presenca, nivel_antes: p.nivel_antes, nivel_depois: depois?.nivel ?? null,
      evolucao: depois && p.nivel_antes != null ? depois.nivel - p.nivel_antes : null, reavaliado_em: depois?.registrado_em || null };
  });
  return { ...t, participantes: parts, etapa: etapa(t, parts) };
}
function listar(db, { sql, args }, filtros = {}) {
  const cond = [`(t.estabelecimento_id IS NULL OR ${sql.replace('f.estabelecimento_id', 't.estabelecimento_id')})`], a = [...args];
  if (filtros.competencia_id) { cond.push('t.competencia_id = ?'); a.push(filtros.competencia_id); }
  if (filtros.modalidade) { cond.push('t.modalidade = ?'); a.push(filtros.modalidade); }
  if (filtros.prioridade) { cond.push('t.prioridade = ?'); a.push(filtros.prioridade); }
  if (filtros.funcao_id) { cond.push('EXISTS (SELECT 1 FROM treinamento_participantes tp JOIN funcionarios f2 ON f2.id = tp.funcionario_id WHERE tp.treinamento_id = t.id AND f2.funcao_id = ?)'); a.push(filtros.funcao_id); }
  let lista = db.prepare(`SELECT t.id FROM treinamentos t WHERE ${cond.join(' AND ')} ORDER BY t.inicio DESC LIMIT 200`).all(...a).map(x => detalhe(db, x.id));
  // Entre lojas sem loja única: visível a quem tem participante da própria loja.
  if (sql !== '1=1') lista = lista.filter(t => t.estabelecimento_id || t.participantes.some(p => p.estabelecimento_id === args[0]));
  return lista;
}

module.exports = { MODALIDADES, PRIORIDADES, necessidades, programar, registrar, cancelar, listar, detalhe, validarModalidade, horarioComum };
