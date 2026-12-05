'use strict';
// Central de treinamentos: necessidade → sugestão → programação → execução → registro → reavaliação → resultado.
// Regras: horário só dentro da jornada de TODOS (participantes e mentor), fora dos almoços, folgas, férias, ausências e feriados;
// nada é concluído automaticamente (registro humano com presença individual e evidência).
const A = require('./aprendizagem_regras');
const P = require('./parametros_agenda');
const DISP = require('./disponibilidade');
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
  const cfgCol = { ...P.COLETIVO_PADRAO, ...obterConfig(db, 'coletivo', {}) }, cfgDur = { ...P.DURACOES_PADRAO, ...obterConfig(db, 'duracoes', {}) };
  const ativos = db.prepare('SELECT f.* FROM funcionarios f WHERE f.ativo = 1').all();
  const dados = require('./avaliacao').dadosCompetencias(db), CR = require('./competencias_regras');
  const exigencia = new Map(); // competência|loja → quantas pessoas precisam dela (denominador da proporção)
  for (const f of ativos) for (const i of CR.analisarIndividual(f, dados).itens) { const k = `${i.competencia_id}|${f.estabelecimento_id}`; exigencia.set(k, (exigencia.get(k) || 0) + 1); }
  const comp = new Map(db.prepare('SELECT id, critica, segmento_id FROM competencias').all().map(c => [c.id, c]));
  return A.sugerirTreinamentos(planos, { minimoColetivo: cfg.minimoColetivo }).map(g => {
    const pessoas = g.pessoas.map(p => ({ ...p, ...info.get(p.id), programado: programados.has(`${g.competencia_id}|${p.id}`) }));
    const lojas = [...new Set(pessoas.map(p => p.estabelecimento_id))];
    const mentores = db.prepare(`SELECT DISTINCT f.id, f.nome, f.estabelecimento_id FROM funcionarios f JOIN niveis_demonstrados n ON n.funcionario_id = f.id
      WHERE f.ativo = 1 AND f.habilitado_mentoria = 1 AND n.competencia_id = ? AND n.autonomo = 1 AND n.estado = 'avaliado'`).all(g.competencia_id).filter(m => !pessoas.some(p => p.id === m.id));
    const conteudos = db.prepare("SELECT id, titulo, tipo, minutos FROM conteudos WHERE competencia_id = ? AND status = 'aprovado'").all(g.competencia_id);
    const critica = pessoas.some(p => p.nivel === 'critica') || !!comp.get(g.competencia_id)?.critica;
    const exigidaPor = lojas.reduce((s, l) => s + (exigencia.get(`${g.competencia_id}|${l}`) || 0), 0) || pessoas.length;
    const col = P.avaliarColetivo({ afetados: pessoas.length, exigidaPor, critica, lojas: lojas.length }, cfgCol);
    const modalidade = col.formato === 'coletivo' ? (lojas.length > 1 ? 'entre_lojas' : 'coletivo') : col.formato === 'dupla' && pessoas.length === 2 ? 'dupla' : pessoas.length === 1 ? 'individual' : col.formato === 'dupla' ? 'dupla' : 'individual';
    const formato = P.formatoPadrao(modalidade);
    const dur = P.sugerirDuracao(formato, { prioridade: critica ? 'critica' : 'moderada', minutosConteudo: conteudos[0]?.minutos || null, pessoas: pessoas.length }, cfgDur);
    return { ...g, pessoas, prioridade: critica ? 'critica' : 'moderada', lojas, funcoes: [...new Set(pessoas.map(p => p.funcao).filter(Boolean))], segmento_id: comp.get(g.competencia_id)?.segmento_id || null,
      modalidadeSugerida: modalidade, formatoSugerido: formato, duracaoSugerida: dur.minutos, duracaoMotivo: dur.motivo, proporcao: col.proporcao, exigidaPor,
      justificativa: col.motivo + (mentores.length ? ` Mentoria possível com ${mentores.length} pessoa(s) autônoma(s).` : ''),
      mentores, conteudos, pendentes: pessoas.filter(p => !p.programado).length };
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

// 3. Programação: formato e duração parametrizáveis (exceção justificada), horário pela consulta central de disponibilidade
// (jornada, almoço, escala, férias, ausências, feriados, outras atividades) e cobertura da loja. Sem dados confirmados → confirmação pendente.
function programar(db, usuario, c, { escopo = null } = {}) {
  const ids = [...new Set(c.participantes || [])];
  if (!ids.length) throw erro(400, 'Selecione os participantes.');
  const titulo = String(c.titulo || '').trim(); if (!titulo) throw erro(400, 'Informe o título.');
  const formato = c.formato || P.formatoPadrao(c.modalidade);
  if (!P.FORMATOS[formato]) throw erro(400, 'Formato inválido.');
  const cfgDur = { ...P.DURACOES_PADRAO, ...obterConfig(db, 'duracoes', {}) };
  const duracaoMin = Number(c.duracao_min) || P.sugerirDuracao(formato, { prioridade: c.prioridade }, cfgDur).minutos;
  const vd = P.validarDuracao(formato, duracaoMin, c.justificativa_duracao, cfgDur); if (!vd.ok) throw erro(400, vd.erro);
  if (c.prioridade && !PRIORIDADES[c.prioridade]) throw erro(400, 'Prioridade inválida.');
  const pessoas = ids.map(id => db.prepare('SELECT * FROM funcionarios WHERE id = ? AND ativo = 1').get(id) || (() => { throw erro(400, 'Participante inválido ou inativo.'); })());
  if (escopo && pessoas.some(p => p.estabelecimento_id !== escopo)) throw erro(403, 'Participante fora da sua loja.');
  validarModalidade(c.modalidade, pessoas);
  const mentor = c.mentor_id ? db.prepare('SELECT * FROM funcionarios WHERE id = ? AND ativo = 1').get(c.mentor_id) : null;
  if (c.mentor_id && !mentor) throw erro(400, 'Mentor inválido.');
  if (mentor && ids.includes(mentor.id)) throw erro(400, 'O mentor não pode ser participante do mesmo treinamento.');
  if (escopo && mentor && mentor.estabelecimento_id !== escopo) throw erro(403, 'Mentor fora da sua loja.');
  if (c.conteudo_id && !db.prepare("SELECT 1 FROM conteudos WHERE id = ? AND status = 'aprovado'").get(c.conteudo_id)) throw erro(400, 'Conteúdo vinculado precisa estar aprovado.');
  const aPartirDe = D.valida(c.a_partir_de || '') ? c.a_partir_de : D.somarDias(D.hoje(), 1);
  const todos = mentor ? [...ids, mentor.id] : ids;
  let hor;
  if (c.inicio) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(c.inicio)) throw erro(400, 'Início no formato AAAA-MM-DDTHH:MM.');
    hor = { inicio: c.inicio, fim: require('./agenda').somarMin(c.inicio, duracaoMin) };
  } else hor = DISP.sugerir(db, todos, { aPartirDe, duracaoMin });
  if (!hor) throw erro(409, 'Não há horário comum dentro da jornada de todos nos próximos 30 dias (fora de almoço, folga, férias, ausências, feriados, outras atividades e sem descobrir a loja).');
  const disp = DISP.consultarVarios(db, todos, hor.inicio, hor.fim);
  if (disp.estado === 'conflito') throw erro(409, 'Conflito: ' + disp.pessoas.filter(p => p.estado === 'conflito').map(p => `${p.nome}: ${p.motivos[0]}`).join(' | '));
  const lojasIds = [...new Set(todos.map(id => db.prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(id).estabelecimento_id))];
  const impacto = lojasIds.map(l => ({ loja: l, ...DISP.impactoCobertura(db, l, hor.inicio, hor.fim, todos) })).filter(x => x.impacto);
  const just = String(c.impacto_justificativa || '').trim(), aprovado = impacto.length && c.aprovar_impacto && just.length >= 10;
  const confirmacao = impacto.length && !aprovado ? 'aguardando_aprovacao' : disp.estado === 'confirmada' ? 'confirmada' : 'pendente';
  const id = novoId(), lojas = new Set(pessoas.map(p => p.estabelecimento_id));
  transacao(db, () => {
    db.prepare(`INSERT INTO treinamentos (id, estabelecimento_id, competencia_id, titulo, modalidade, formato, prioridade, mentor_id, conteudo_id, duracao_min, justificativa_duracao, inicio, fim,
      disponibilidade, confirmacao, impacto, impacto_aprovado_por, impacto_justificativa, criado_por, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, lojas.size === 1 ? pessoas[0].estabelecimento_id : null, c.competencia_id || null, titulo, c.modalidade, formato, c.prioridade || 'moderada',
      mentor?.id || null, c.conteudo_id || null, duracaoMin, vd.excecao ? String(c.justificativa_duracao).trim() : null, hor.inicio, hor.fim,
      JSON.stringify({ estado: disp.estado, pessoas: disp.pessoas.map(p => ({ id: p.funcionario_id, nome: p.nome, estado: p.estado, motivos: p.motivos })) }), confirmacao,
      impacto.length ? JSON.stringify(impacto) : null, aprovado ? usuario.id : null, aprovado ? just : null, usuario.id, agora());
    const ag = (fid, t) => { const a = novoId(); db.prepare('INSERT INTO agendamentos (id, funcionario_id, tipo, titulo, inicio, fim, referencia, motivo, criado_em) VALUES (?,?,?,?,?,?,?,?,?)').run(a, fid, TIPO_AGENDA[c.modalidade], t, hor.inicio, hor.fim, 'treinamento:' + id, null, agora()); return a; };
    for (const p of pessoas) db.prepare('INSERT INTO treinamento_participantes (treinamento_id, funcionario_id, agendamento_id, nivel_antes) VALUES (?,?,?,?)')
      .run(id, p.id, ag(p.id, titulo), c.competencia_id ? nivelAtual(db, p.id, c.competencia_id)?.nivel ?? null : null);
    if (mentor) ag(mentor.id, `Mentoria: ${titulo}`);
    if (confirmacao !== 'aguardando_aprovacao') require('./agenda').lembretes(db, { origem: 'treinamento', id, tipo: formato, titulo, inicio: hor.inicio, pessoas: todos });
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
  // Reavaliação adaptativa: prazo informado pela gerência ou sugerido pela gravidade/competência (parâmetros configuráveis).
  const sug = P.prazoReavaliacao({ prioridade: t.prioridade, competenciaId: t.competencia_id, precisaPratica: ['individual', 'dupla', 'especializacao'].includes(t.formato), semConteudo: !t.conteudo_id },
    { ...P.REAVALIACAO_PADRAO, ...obterConfig(db, 'reavaliacao', {}) });
  const dias = Math.min(365, Math.max(7, Number(c.reavaliar_dias) || sug.dias)), reavaliar = c.reavaliar === false ? null : D.somarDias(t.inicio.slice(0, 10), dias);
  const av = require('./avaliacao');
  transacao(db, () => {
    for (const p of parts) {
      const ok = pres[p.funcionario_id] === 'presente';
      db.prepare('UPDATE agendamentos SET status = ?, motivo = ? WHERE id = ?').run(ok ? 'realizado' : 'cancelado', ok ? null : 'Ausente no treinamento', p.agendamento_id);
      let reav = null;
      if (ok && reavaliar) { const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(p.funcionario_id); const ra = av.agendar(db, f, { tipo: 'reavaliacao', titulo: `Reavaliação: ${t.titulo}`, aPartirDe: reavaliar, referencia: 'treinamento:' + id }); reav = ra?.id || null;
        if (ra) require('./agenda').lembretes(db, { origem: 'agendamento', id: ra.id, tipo: 'reavaliacao', titulo: ra.titulo, inicio: ra.inicio, pessoas: [f.id] }); }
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
    const AG = require('./agenda'), ids = [...db.prepare('SELECT funcionario_id FROM treinamento_participantes WHERE treinamento_id = ?').all(id).map(x => x.funcionario_id), ...(t.mentor_id ? [t.mentor_id] : [])];
    AG.cancelarLembretes(db, 'treinamento', id);
    AG.avisar(db, 'cancelamento', 'cancelamento', { origem: 'treinamento', id, pessoas: ids, sufixo: 'cancel', dados: { atividade: t.titulo } });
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
  return { ...t, disponibilidade: json(t.disponibilidade, null), impacto: json(t.impacto, null), formatoRotulo: P.FORMATOS[t.formato]?.rotulo || t.formato, participantes: parts, etapa: etapa(t, parts),
    alteracoes: db.prepare("SELECT * FROM agenda_alteracoes WHERE origem = 'treinamento' AND ref_id = ? ORDER BY id").all(id),
    sugestaoReavaliacao: t.status === 'programado' ? P.prazoReavaliacao({ prioridade: t.prioridade, competenciaId: t.competencia_id, precisaPratica: ['individual', 'dupla', 'especializacao'].includes(t.formato), semConteudo: !t.conteudo_id }, { ...P.REAVALIACAO_PADRAO, ...obterConfig(db, 'reavaliacao', {}) }) : null };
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
