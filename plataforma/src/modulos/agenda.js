'use strict';
// Agenda Inteligente Mundial (BETA 0.5): calendário integrado de desenvolvimento profissional.
// Fontes: treinamentos (todos os formatos), atividades da agenda (mentoria, avaliação, reavaliação, feedback, integração)
// e agendamentos do plano (estudo, reavaliação, acompanhamento). Nada é confirmado automaticamente quando faltam dados essenciais;
// impacto na cobertura da loja exige aprovação gerencial explícita. Lembretes passam pela central de notificações (simulador).
const D = require('../util/datas');
const P = require('./parametros_agenda');
const DISP = require('./disponibilidade');
const { agora, novoId, json, transacao, obterConfig } = require('../db');
const { erro } = require('../http');

const TIPOS = {
  microtreinamento: 'Microtreinamento', revisao: 'Revisão', individual: 'Treinamento individual', dupla: 'Treinamento em dupla', coletivo: 'Treinamento coletivo',
  especializacao: 'Especialização técnica', formacao_externa: 'Formação externa', mentoria: 'Mentoria', avaliacao: 'Avaliação', reavaliacao: 'Reavaliação',
  feedback: 'Feedback', integracao: 'Integração', estudo: 'Estudo (plano)', acompanhamento: 'Acompanhamento', pratica: 'Prática',
};
const ATIVIDADES = ['mentoria', 'avaliacao', 'reavaliacao', 'feedback', 'integracao'];
const STATUS = { proposta: 'Proposta (aguarda confirmação)', aguardando_aprovacao: 'Aguardando aprovação gerencial', confirmada: 'Confirmada', realizada: 'Realizada', cancelada: 'Cancelada',
  programado: 'Programado', realizado: 'Realizado', cancelado: 'Cancelado', agendado: 'Agendado' };
const cfgDe = (db, chave, padrao) => ({ ...padrao, ...obterConfig(db, chave, {}) });
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const somarMin = (inicio, minutos) => { const [h, m] = inicio.slice(11, 16).split(':').map(Number); return `${inicio.slice(0, 10)}T${hm(h * 60 + m + minutos)}`; };
const RE_INI = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

// ---------- Lembretes (simulados; duplicidade impedida pela chave única) ----------
function lembretes(db, { origem, id, tipo, titulo, inicio, pessoas }) {
  const cfg = cfgDe(db, 'lembretes', P.LEMBRETES_PADRAO), C = require('./comunicacao');
  const grupo = ['avaliacao'].includes(tipo) ? 'avaliacao' : tipo === 'reavaliacao' ? 'reavaliacao' : 'treinamento';
  const c = { ...P.LEMBRETES_PADRAO[grupo], ...(cfg[grupo] || {}) };
  if (!c.ativo) return 0;
  const dia = inicio.slice(0, 10), quando = `${D.br(dia)} às ${inicio.slice(11, 16)}`, modelo = grupo === 'avaliacao' ? 'avaliacao_agendada' : grupo === 'reavaliacao' ? 'reavaliacao_programada' : 'treinamento_programado';
  let n = 0;
  for (const fid of new Set(pessoas)) {
    if (C.enfileirar(db, { funcionarioId: fid, modelo, chave: `ag5:${origem}:${id}:${inicio}:${fid}:criado`, dados: { quando, atividade: TIPOS[tipo] || 'atividade' } }) === 'enfileirada') n++;
    for (const d of c.diasAntes || []) {
      const data = D.somarDias(dia, -d); if (data < D.hoje()) continue;
      if (C.enfileirar(db, { funcionarioId: fid, modelo: 'lembrete', chave: `ag5:${origem}:${id}:${inicio}:${fid}:${d}d`, dados: { quando: d ? `em ${quando}` : `hoje às ${inicio.slice(11, 16)}` }, agendadaPara: `${data}T08:00:00.000Z` }) === 'enfileirada') n++;
    }
  }
  return n;
}
function cancelarLembretes(db, origem, id) {
  return db.prepare("UPDATE notificacoes SET status = 'cancelada', ultimo_erro = 'Substituída por alteração ou cancelamento' WHERE chave LIKE ? AND status IN ('pendente', 'aguardando_janela')").run(`ag5:${origem}:${id}:%`).changes;
}
function avisar(db, grupo, modelo, { origem, id, pessoas, dados, sufixo }) {
  const cfg = cfgDe(db, 'lembretes', P.LEMBRETES_PADRAO);
  if ((cfg[grupo] || P.LEMBRETES_PADRAO[grupo])?.ativo === false) return 0;
  const C = require('./comunicacao'); let n = 0;
  for (const fid of new Set(pessoas)) if (C.enfileirar(db, { funcionarioId: fid, modelo, chave: `aviso:${origem}:${id}:${sufixo}:${fid}`, dados }) === 'enfileirada') n++;
  return n;
}

// ---------- Leitura consolidada ----------
function pessoasTreino(db, id) { return db.prepare('SELECT f.id, f.nome FROM treinamento_participantes tp JOIN funcionarios f ON f.id = tp.funcionario_id WHERE tp.treinamento_id = ? ORDER BY f.nome').all(id); }
function pessoasAtiv(db, id) { return db.prepare('SELECT f.id, f.nome FROM agenda_participantes p JOIN funcionarios f ON f.id = p.funcionario_id WHERE p.atividade_id = ? ORDER BY f.nome').all(id); }

function listar(db, { inicio, fim, lojas = null, funcionarioId = null, responsavelId = null, tipo = null, limiteDias = 62 } = {}) {
  if (!D.valida(inicio || '') || !D.valida(fim || '') || fim < inicio) throw erro(400, 'Período inválido.');
  if (D.diasEntre(inicio, fim) > limiteDias) throw erro(400, `Período máximo de ${limiteDias} dias.`);
  const ate = `${fim}T23:59`, itens = [];
  const nomes = new Map(db.prepare('SELECT id, nome, estabelecimento_id FROM funcionarios').all().map(f => [f.id, f]));
  for (const t of db.prepare("SELECT * FROM treinamentos WHERE inicio >= ? AND inicio <= ?").all(inicio, ate)) {
    const ps = pessoasTreino(db, t.id), lojasT = t.estabelecimento_id ? [t.estabelecimento_id] : [...new Set(ps.map(p => nomes.get(p.id)?.estabelecimento_id))];
    itens.push({ id: t.id, origem: 'treinamento', tipo: t.formato, titulo: t.titulo, inicio: t.inicio, fim: t.fim, lojas: lojasT, participantes: ps,
      responsavel: t.mentor_id ? { id: t.mentor_id, nome: nomes.get(t.mentor_id)?.nome } : null, status: t.status, confirmacao: t.confirmacao, disponibilidade: json(t.disponibilidade, null), impacto: json(t.impacto, null),
      modalidade: t.modalidade, duracao_min: t.duracao_min });
  }
  for (const a of db.prepare('SELECT * FROM agenda_atividades WHERE inicio >= ? AND inicio <= ?').all(inicio, ate)) {
    const ps = pessoasAtiv(db, a.id);
    itens.push({ id: a.id, origem: 'atividade', tipo: a.tipo, titulo: a.titulo, inicio: a.inicio, fim: a.fim, lojas: a.estabelecimento_id ? [a.estabelecimento_id] : [...new Set(ps.map(p => nomes.get(p.id)?.estabelecimento_id))],
      participantes: ps, responsavel: a.responsavel_id ? { id: a.responsavel_id, nome: nomes.get(a.responsavel_id)?.nome } : null, status: a.status,
      confirmacao: a.status === 'confirmada' || a.status === 'realizada' ? 'confirmada' : a.status === 'aguardando_aprovacao' ? 'aguardando_aprovacao' : 'pendente',
      disponibilidade: json(a.disponibilidade, null), impacto: json(a.impacto, null), observacao: a.observacao, motivo_cancelamento: a.motivo_cancelamento });
  }
  for (const g of db.prepare(`SELECT * FROM agendamentos WHERE inicio >= ? AND inicio <= ? AND status IN ('agendado', 'realizado')
    AND (referencia IS NULL OR referencia NOT LIKE 'treinamento:%' OR tipo = 'reavaliacao')`).all(inicio, ate)) {
    const f = nomes.get(g.funcionario_id);
    itens.push({ id: g.id, origem: 'agendamento', tipo: g.tipo === 'treinamento_dupla' ? 'dupla' : g.tipo === 'treinamento_coletivo' ? 'coletivo' : g.tipo, titulo: g.titulo, inicio: g.inicio, fim: g.fim,
      lojas: [f?.estabelecimento_id], participantes: [{ id: g.funcionario_id, nome: f?.nome }], responsavel: null, status: g.status, confirmacao: 'pendente', somenteLeitura: true });
  }
  return itens.filter(i => (!lojas || i.lojas.some(l => lojas.includes(l))) && (!funcionarioId || i.participantes.some(p => p.id === funcionarioId) || i.responsavel?.id === funcionarioId)
    && (!responsavelId || i.responsavel?.id === responsavelId) && (!tipo || i.tipo === tipo))
    .map(i => ({ ...i, tipoRotulo: TIPOS[i.tipo] || i.tipo, statusRotulo: STATUS[i.status] || i.status }))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}

// ---------- Criação de atividades (não treinamento) ----------
function prepararHorario(db, ids, c, { ignorar = {} } = {}) {
  const duracao = Number(c.duracao_min);
  if (!Number.isInteger(duracao) || duracao < 5 || duracao > 480) throw erro(400, 'Duração entre 5 e 480 minutos.');
  let inicio = c.inicio;
  if (!inicio) {
    const s = DISP.sugerir(db, ids, { aPartirDe: D.valida(c.a_partir_de || '') ? c.a_partir_de : D.somarDias(D.hoje(), 1), duracaoMin: duracao, ignorar });
    if (!s) throw erro(409, 'Não há horário disponível nos próximos 30 dias para todos os envolvidos (jornada, almoço, folgas, férias, ausências, feriados, outras atividades e cobertura da loja).');
    inicio = s.inicio;
  }
  if (!RE_INI.test(inicio)) throw erro(400, 'Informe data e hora no formato AAAA-MM-DDTHH:MM.');
  const fim = somarMin(inicio, duracao);
  if (fim.slice(0, 10) !== inicio.slice(0, 10) || fim.slice(11) > '23:59') throw erro(400, 'A atividade precisa terminar no mesmo dia.');
  return { inicio, fim, duracao };
}
function avaliarImpacto(db, ids, inicio, fim, c, usuario) {
  const lojas = [...new Set(ids.map(id => db.prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(id)?.estabelecimento_id).filter(Boolean))];
  const imp = lojas.map(l => ({ loja: l, ...DISP.impactoCobertura(db, l, inicio, fim, ids) })).filter(x => x.impacto);
  if (!imp.length) return { impacto: null, aprovado: false };
  const justificativa = String(c.impacto_justificativa || '').trim();
  const aprovado = !!c.aprovar_impacto && justificativa.length >= 10 && ['admin', 'gerente'].includes(usuario.papel);
  return { impacto: imp, aprovado, justificativa: aprovado ? justificativa : null };
}

function criar(db, usuario, c, { escopo = null } = {}) {
  if (!ATIVIDADES.includes(c.tipo)) throw erro(400, 'Tipo inválido (mentoria, avaliação, reavaliação, feedback ou integração). Treinamentos: Central de treinamentos.');
  const titulo = String(c.titulo || '').trim(); if (!titulo) throw erro(400, 'Informe o título.');
  const ids = [...new Set(c.participantes || [])]; if (!ids.length) throw erro(400, 'Selecione ao menos um participante.');
  const pessoas = ids.map(id => db.prepare('SELECT id, estabelecimento_id FROM funcionarios WHERE id = ? AND ativo = 1').get(id) || (() => { throw erro(400, 'Participante inválido ou inativo.'); })());
  const resp = c.responsavel_id ? db.prepare('SELECT id, estabelecimento_id FROM funcionarios WHERE id = ? AND ativo = 1').get(c.responsavel_id) : null;
  if (c.responsavel_id && !resp) throw erro(400, 'Responsável inválido.');
  if (resp && ids.includes(resp.id)) throw erro(400, 'O responsável não pode ser também participante.');
  if (escopo && [...pessoas, ...(resp ? [resp] : [])].some(p => p.estabelecimento_id !== escopo)) throw erro(403, 'Envolvido fora da sua loja.');
  const todos = resp ? [...ids, resp.id] : ids;
  const hor = prepararHorario(db, todos, c);
  const disp = DISP.consultarVarios(db, todos, hor.inicio, hor.fim);
  if (disp.estado === 'conflito') throw Object.assign(erro(409, 'Conflito: ' + disp.pessoas.filter(p => p.estado === 'conflito').map(p => `${p.nome}: ${p.motivos[0]}`).join(' | ')), { detalhes: disp });
  const imp = avaliarImpacto(db, todos, hor.inicio, hor.fim, c, usuario);
  const status = imp.impacto && !imp.aprovado ? 'aguardando_aprovacao' : disp.estado === 'confirmada' ? 'confirmada' : 'proposta';
  const id = novoId(), lojas = new Set(pessoas.map(p => p.estabelecimento_id));
  transacao(db, () => {
    db.prepare(`INSERT INTO agenda_atividades (id, estabelecimento_id, tipo, titulo, responsavel_id, inicio, fim, status, disponibilidade, impacto, impacto_aprovado_por, impacto_justificativa, observacao, criado_por, criado_em, atualizado_em)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, lojas.size === 1 ? pessoas[0].estabelecimento_id : null, c.tipo, titulo, resp?.id || null, hor.inicio, hor.fim, status,
      JSON.stringify({ estado: disp.estado, pessoas: disp.pessoas.map(p => ({ id: p.funcionario_id, nome: p.nome, estado: p.estado, motivos: p.motivos })) }),
      imp.impacto ? JSON.stringify(imp.impacto) : null, imp.aprovado ? usuario.id : null, imp.justificativa || null, String(c.observacao || '').trim() || null, usuario.id, agora(), agora());
    for (const fid of ids) db.prepare('INSERT INTO agenda_participantes (atividade_id, funcionario_id) VALUES (?,?)').run(id, fid);
    if (status !== 'aguardando_aprovacao') lembretes(db, { origem: 'atividade', id, tipo: c.tipo, titulo, inicio: hor.inicio, pessoas: todos });
  });
  return obterAtividade(db, id);
}

function obterAtividade(db, id) {
  const a = db.prepare('SELECT * FROM agenda_atividades WHERE id = ?').get(id); if (!a) throw erro(404, 'Atividade não encontrada.');
  return { ...a, participantes: pessoasAtiv(db, id), disponibilidade: json(a.disponibilidade, null), impacto: json(a.impacto, null), tipoRotulo: TIPOS[a.tipo], statusRotulo: STATUS[a.status],
    alteracoes: db.prepare("SELECT * FROM agenda_alteracoes WHERE origem = 'atividade' AND ref_id = ? ORDER BY id").all(id) };
}
// BETA 0.6: reverificação no momento da consulta (a escala, férias ou outras atividades podem ter mudado desde o agendamento).
function verificarAgora(db, origem, id) {
  if (!['atividade', 'treinamento'].includes(origem)) throw erro(400, 'Origem inválida.');
  const { item, ids } = envolvidos(db, origem, id);
  const DISP = require('./disponibilidade');
  const disp = DISP.consultarVarios(db, ids, item.inicio, item.fim, { ignorar: { [origem]: id } });
  const lojas = [...new Set(ids.map(x => db.prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(x)?.estabelecimento_id).filter(Boolean))];
  const impacto = lojas.map(l => ({ loja: l, ...DISP.impactoCobertura(db, l, item.inicio, item.fim, ids) }));
  return { verificadoEm: new Date().toISOString(), disponibilidade: disp, impacto, conflitos: disp.pessoas.filter(p => p.estado === 'conflito').map(p => ({ nome: p.nome, motivos: p.motivos })) };
}
function envolvidos(db, origem, id) {
  if (origem === 'atividade') { const a = obterAtividade(db, id); return { item: a, ids: [...a.participantes.map(p => p.id), ...(a.responsavel_id ? [a.responsavel_id] : [])] }; }
  const t = db.prepare('SELECT * FROM treinamentos WHERE id = ?').get(id); if (!t) throw erro(404, 'Treinamento não encontrado.');
  return { item: t, ids: [...pessoasTreino(db, id).map(p => p.id), ...(t.mentor_id ? [t.mentor_id] : [])] };
}

// Editar (título/observação) — somente atividades ainda abertas.
function editar(db, id, c) {
  const a = obterAtividade(db, id);
  if (['realizada', 'cancelada'].includes(a.status)) throw erro(409, 'Atividade encerrada não pode ser editada.');
  const titulo = String(c.titulo ?? a.titulo).trim(); if (!titulo) throw erro(400, 'Informe o título.');
  db.prepare('UPDATE agenda_atividades SET titulo = ?, observacao = ?, atualizado_em = ? WHERE id = ?').run(titulo, String(c.observacao ?? a.observacao ?? '').trim() || null, agora(), id);
  return obterAtividade(db, id);
}

// Reagendar: nova verificação completa; confirmação volta a "pendente" se não for confirmada pelos dados; histórico e aviso de alteração.
function reagendar(db, usuario, origem, id, c) {
  const { item, ids } = envolvidos(db, origem, id);
  const aberto = origem === 'atividade' ? !['realizada', 'cancelada'].includes(item.status) : item.status === 'programado';
  if (!aberto) throw erro(409, 'Somente atividades abertas podem ser reagendadas.');
  const motivo = String(c.motivo || '').trim(); if (motivo.length < 5) throw erro(400, 'Informe o motivo do reagendamento.');
  const duracao = Math.round((Date.parse(item.fim + ':00Z') - Date.parse(item.inicio + ':00Z')) / 60000) || item.duracao_min;
  const ignorar = origem === 'atividade' ? { atividade: id } : { treinamento: id };
  const hor = prepararHorario(db, ids, { ...c, duracao_min: duracao }, { ignorar });
  const disp = DISP.consultarVarios(db, ids, hor.inicio, hor.fim, { ignorar });
  if (disp.estado === 'conflito') throw erro(409, 'Conflito no novo horário: ' + disp.pessoas.filter(p => p.estado === 'conflito').map(p => `${p.nome}: ${p.motivos[0]}`).join(' | '));
  const imp = avaliarImpacto(db, ids, hor.inicio, hor.fim, c, usuario);
  const dispJson = JSON.stringify({ estado: disp.estado, pessoas: disp.pessoas.map(p => ({ id: p.funcionario_id, nome: p.nome, estado: p.estado, motivos: p.motivos })) });
  transacao(db, () => {
    db.prepare('INSERT INTO agenda_alteracoes (origem, ref_id, de_inicio, para_inicio, motivo, usuario_id, quando) VALUES (?,?,?,?,?,?,?)').run(origem, id, item.inicio, hor.inicio, motivo, usuario.id, agora());
    if (origem === 'atividade') {
      const status = imp.impacto && !imp.aprovado ? 'aguardando_aprovacao' : disp.estado === 'confirmada' ? 'confirmada' : 'proposta';
      db.prepare('UPDATE agenda_atividades SET inicio = ?, fim = ?, status = ?, disponibilidade = ?, impacto = ?, impacto_aprovado_por = ?, impacto_justificativa = ?, confirmado_por = NULL, confirmado_em = NULL, atualizado_em = ? WHERE id = ?')
        .run(hor.inicio, hor.fim, status, dispJson, imp.impacto ? JSON.stringify(imp.impacto) : null, imp.aprovado ? usuario.id : null, imp.justificativa || null, agora(), id);
    } else {
      const conf = imp.impacto && !imp.aprovado ? 'aguardando_aprovacao' : disp.estado === 'confirmada' ? 'confirmada' : 'pendente';
      db.prepare('UPDATE treinamentos SET inicio = ?, fim = ?, disponibilidade = ?, confirmacao = ?, confirmado_por = NULL, confirmado_em = NULL, impacto = ?, impacto_aprovado_por = ?, impacto_justificativa = ? WHERE id = ?')
        .run(hor.inicio, hor.fim, dispJson, conf, imp.impacto ? JSON.stringify(imp.impacto) : null, imp.aprovado ? usuario.id : null, imp.justificativa || null, id);
      db.prepare("UPDATE agendamentos SET inicio = ?, fim = ? WHERE referencia = ? AND status = 'agendado' AND tipo <> 'reavaliacao'").run(hor.inicio, hor.fim, 'treinamento:' + id);
    }
    cancelarLembretes(db, origem, id);
    avisar(db, 'alteracao', 'alteracao_horario', { origem, id, pessoas: ids, sufixo: 'alt:' + hor.inicio, dados: { quando: `${D.br(hor.inicio.slice(0, 10))} às ${hor.inicio.slice(11, 16)}` } });
    lembretes(db, { origem, id, tipo: origem === 'atividade' ? item.tipo : item.formato, titulo: item.titulo, inicio: hor.inicio, pessoas: ids });
  });
  return origem === 'atividade' ? obterAtividade(db, id) : require('./treinamentos').detalhe(db, id);
}

// Confirmação humana (ex.: gerência conferiu a escala do dia) ou aprovação do impacto na cobertura.
function confirmar(db, usuario, origem, id, c = {}) {
  const { item, ids } = envolvidos(db, origem, id);
  const aberto = origem === 'atividade' ? ['proposta', 'aguardando_aprovacao'].includes(item.status) : item.status === 'programado' && item.confirmacao !== 'confirmada';
  if (!aberto) throw erro(409, 'Nada a confirmar.');
  const ignorar = origem === 'atividade' ? { atividade: id } : { treinamento: id };
  const disp = DISP.consultarVarios(db, ids, item.inicio, item.fim, { ignorar });
  if (disp.estado === 'conflito') throw erro(409, 'Conflito identificado: reagende antes de confirmar.');
  const precisaAprovar = (origem === 'atividade' ? item.status : item.confirmacao) === 'aguardando_aprovacao';
  const justificativa = String(c.impacto_justificativa || '').trim();
  if (precisaAprovar && (!c.aprovar_impacto || justificativa.length < 10)) throw erro(400, 'Há impacto na cobertura da loja: marque a aprovação gerencial e justifique (ao menos 10 caracteres).');
  if (!precisaAprovar && disp.estado !== 'confirmada' && String(c.conferencia || '').trim().length < 5) throw erro(400, 'Disponibilidade não confirmada pelos dados: descreva a conferência feita (ex.: "escala do dia conferida com a gerência").');
  transacao(db, () => {
    if (origem === 'atividade') {
      db.prepare("UPDATE agenda_atividades SET status = 'confirmada', confirmado_por = ?, confirmado_em = ?, impacto_aprovado_por = COALESCE(?, impacto_aprovado_por), impacto_justificativa = COALESCE(?, impacto_justificativa), observacao = COALESCE(observacao || ' • ', '') || ?, atualizado_em = ? WHERE id = ?")
        .run(usuario.id, agora(), precisaAprovar ? usuario.id : null, precisaAprovar ? justificativa : null, precisaAprovar ? 'Impacto aprovado' : `Conferência: ${String(c.conferencia || 'dados confirmados').trim()}`, agora(), id);
      if (precisaAprovar) lembretes(db, { origem, id, tipo: item.tipo, titulo: item.titulo, inicio: item.inicio, pessoas: ids });
    } else {
      db.prepare("UPDATE treinamentos SET confirmacao = 'confirmada', confirmado_por = ?, confirmado_em = ?, impacto_aprovado_por = COALESCE(?, impacto_aprovado_por), impacto_justificativa = COALESCE(?, impacto_justificativa) WHERE id = ?")
        .run(usuario.id, agora(), precisaAprovar ? usuario.id : null, precisaAprovar ? justificativa : null, id);
    }
  });
  return origem === 'atividade' ? obterAtividade(db, id) : require('./treinamentos').detalhe(db, id);
}

function cancelar(db, usuario, id, motivo) {
  const a = obterAtividade(db, id);
  if (['realizada', 'cancelada'].includes(a.status)) throw erro(409, 'Atividade já encerrada.');
  if (String(motivo || '').trim().length < 5) throw erro(400, 'Informe o motivo do cancelamento.');
  transacao(db, () => {
    db.prepare("UPDATE agenda_atividades SET status = 'cancelada', motivo_cancelamento = ?, atualizado_em = ? WHERE id = ?").run(String(motivo).trim(), agora(), id);
    cancelarLembretes(db, 'atividade', id);
    avisar(db, 'cancelamento', 'cancelamento', { origem: 'atividade', id, pessoas: [...a.participantes.map(p => p.id), ...(a.responsavel_id ? [a.responsavel_id] : [])], sufixo: 'cancel', dados: { atividade: a.titulo } });
  });
  return obterAtividade(db, id);
}

// Registro humano da realização (nunca automático).
function registrar(db, usuario, id, c) {
  const a = obterAtividade(db, id);
  if (a.status !== 'confirmada') throw erro(409, 'Somente atividades confirmadas podem ser registradas como realizadas.');
  if (a.inicio.slice(0, 10) > D.hoje()) throw erro(409, 'O registro só pode ser feito na data da atividade ou depois.');
  const obs = String(c.registro || '').trim(); if (obs.length < 10) throw erro(400, 'Descreva o que foi realizado (ao menos 10 caracteres).');
  db.prepare("UPDATE agenda_atividades SET status = 'realizada', observacao = COALESCE(observacao || ' • ', '') || ?, atualizado_em = ? WHERE id = ?").run(`Realizada: ${obs}`, agora(), id);
  return obterAtividade(db, id);
}

// Pendências (alertas): atrasadas sem registro, propostas aguardando confirmação, aprovações e reavaliações vencidas.
function pendencias(db, { lojas = null, hoje = D.hoje() } = {}) {
  const ini = D.somarDias(hoje, -60), fim = D.somarDias(hoje, 30);
  const itens = listar(db, { inicio: ini, fim, lojas, limiteDias: 120 });
  const out = [];
  for (const i of itens) {
    const passou = i.inicio.slice(0, 10) < hoje;
    if (i.origem === 'treinamento' && i.status === 'programado' && passou) out.push({ ...i, pendencia: 'Aguardando registro de realização' });
    else if (i.origem === 'treinamento' && i.status === 'programado' && i.confirmacao === 'aguardando_aprovacao') out.push({ ...i, pendencia: 'Impacto na cobertura: aguarda aprovação gerencial' });
    else if (i.origem === 'treinamento' && i.status === 'programado' && i.confirmacao === 'pendente') out.push({ ...i, pendencia: 'Disponibilidade prevista: aguarda confirmação' });
    else if (i.origem === 'atividade' && ['proposta', 'aguardando_aprovacao', 'confirmada'].includes(i.status) && passou) out.push({ ...i, pendencia: 'Atividade passada sem registro' });
    else if (i.origem === 'atividade' && i.status === 'aguardando_aprovacao') out.push({ ...i, pendencia: 'Impacto na cobertura: aguarda aprovação gerencial' });
    else if (i.origem === 'atividade' && i.status === 'proposta') out.push({ ...i, pendencia: 'Disponibilidade prevista: aguarda confirmação' });
    else if (i.origem === 'agendamento' && i.status === 'agendado' && passou) out.push({ ...i, pendencia: `${i.tipoRotulo} vencida sem registro` });
  }
  return out;
}

// Rotina diária (agendador): avisos de atividade pendente ao responsável e lembrete de plano de estudo (simulados, sem duplicidade).
function rotinaDiaria(db, hoje = D.hoje()) {
  const cfg = cfgDe(db, 'lembretes', P.LEMBRETES_PADRAO), C = require('./comunicacao'); let n = 0;
  if (cfg.pendente?.ativo !== false) {
    const lim = D.somarDias(hoje, -(cfg.pendente?.diasAtraso ?? 1));
    for (const i of pendencias(db, { hoje }).filter(x => x.inicio.slice(0, 10) <= lim && /registro/.test(x.pendencia))) {
      const alvo = i.responsavel?.id || null; if (!alvo) continue;
      if (C.enfileirar(db, { funcionarioId: alvo, modelo: 'atividade_pendente', chave: `pend:${i.origem}:${i.id}`, dados: { atividade: i.titulo } }) === 'enfileirada') n++;
    }
  }
  if (cfg.plano?.ativo !== false) {
    for (const g of db.prepare("SELECT * FROM agendamentos WHERE tipo = 'estudo' AND status = 'agendado' AND substr(inicio, 1, 10) = ?").all(D.somarDias(hoje, 1)))
      if (C.enfileirar(db, { funcionarioId: g.funcionario_id, modelo: 'plano_estudo', chave: `estudo:${g.id}`, dados: { quando: `amanhã às ${g.inicio.slice(11, 16)}` } }) === 'enfileirada') n++;
  }
  return n;
}

module.exports = { verificarAgora, TIPOS, ATIVIDADES, STATUS, listar, criar, obterAtividade, editar, reagendar, confirmar, cancelar, registrar, pendencias, rotinaDiaria, lembretes, cancelarLembretes, avisar, somarMin };
