'use strict';
// Histórico funcional: a trajetória do funcionário é uma sequência de eventos com vigência, responsável e justificativa.
// Nada é sobrescrito: correções anulam um evento anterior por meio de um NOVO evento (o original continua visível e auditável).
// A lotação (loja, função, nível e situação) em qualquer data é derivada desses eventos — base da atribuição de resultados do Evolution.
const { agora, novoId } = require('../db');
const { erro } = require('../http');
const D = require('../util/datas');

const TIPOS = { admissao: 'Admissão', transferencia: 'Transferência de loja', funcao: 'Mudança de função', carreira: 'Progressão de carreira',
  desligamento: 'Desligamento', readmissao: 'Readmissão', correcao: 'Correção administrativa' };
const SO_ADMIN = ['transferencia', 'desligamento', 'readmissao', 'correcao', 'admissao'];
const INICIO_ABERTO = '0000-01-01', FIM_ABERTO = '9999-12-31';

// ---------- Regras puras ----------
// Eventos válidos (sem os anulados e sem as próprias correções), em ordem de vigência e registro.
function validos(eventos) {
  const anulados = new Set(eventos.filter(e => e.tipo === 'correcao' && e.corrige_id).map(e => e.corrige_id));
  return eventos.filter(e => e.tipo !== 'correcao' && !anulados.has(e.id))
    .sort((a, b) => a.vigencia.localeCompare(b.vigencia) || (a.tipo === 'admissao' ? -1 : b.tipo === 'admissao' ? 1 : 0) || a.registrado_em.localeCompare(b.registrado_em));
}
// Segmentos contínuos de situação: [{ inicio, fim, ativo, estabelecimento_id, funcao_id, nivel }].
// Sem eventos, usa o cadastro (compatibilidade com bases anteriores ao histórico): ativo da admissão até o desligamento, se houver.
function segmentos(eventos, f) {
  const ev = validos(eventos || []);
  if (!ev.length) {
    const ini = f.admissao || INICIO_ABERTO, est = f.estabelecimento_id, fun = f.funcao_id, niv = f.nivel_carreira || null;
    if (f.ativo) return [{ inicio: ini, fim: FIM_ABERTO, ativo: true, estabelecimento_id: est, funcao_id: fun, nivel: niv }];
    return f.desligamento ? [{ inicio: ini, fim: f.desligamento, ativo: true, estabelecimento_id: est, funcao_id: fun, nivel: niv }] : [];
  }
  const segs = [];
  let st = { ativo: false, estabelecimento_id: null, funcao_id: null, nivel: null };
  const mudar = (data, novo) => {
    const ult = segs.at(-1);
    if (ult && ult.inicio === data) { Object.assign(ult, novo); return; }
    if (ult) ult.fim = D.somarDias(data, -1);
    segs.push({ inicio: data, fim: FIM_ABERTO, ...novo });
  };
  for (const e of ev) {
    const n = { ...st };
    if (e.tipo === 'admissao' || e.tipo === 'readmissao') { n.ativo = true; n.estabelecimento_id = e.estabelecimento_id || st.estabelecimento_id; n.funcao_id = e.funcao_id || st.funcao_id; n.nivel = e.nivel_carreira ?? st.nivel; }
    else if (e.tipo === 'transferencia') n.estabelecimento_id = e.estabelecimento_id || st.estabelecimento_id;
    else if (e.tipo === 'funcao') n.funcao_id = e.funcao_id || st.funcao_id;
    else if (e.tipo === 'carreira') n.nivel = e.nivel_carreira ?? st.nivel;
    // Desligamento: a data é o último dia de vínculo; inativo a partir do dia seguinte.
    if (e.tipo === 'desligamento') { st = { ...st, ativo: false }; mudar(D.somarDias(e.vigencia, 1), st); continue; }
    st = n; mudar(e.vigencia, st);
  }
  return segs.filter(s => s.inicio <= s.fim);
}
const lotacaoEm = (segs, data) => segs.find(s => s.inicio <= data && s.fim >= data) || null;
// Lotação num período: dias ativos por loja, loja majoritária (conta UMA vez por período), função no último dia ativo, janela ativa.
function lotacaoPeriodo(segs, ini, fim) {
  const porLoja = {}; let primeiro = null, ultimo = null, ultSeg = null;
  for (const s of segs) {
    if (!s.ativo) continue;
    const a = s.inicio > ini ? s.inicio : ini, b = s.fim < fim ? s.fim : fim;
    if (a > b) continue;
    const dias = D.diasEntre(a, b) + 1;
    porLoja[s.estabelecimento_id] = (porLoja[s.estabelecimento_id] || 0) + dias;
    if (!primeiro || a < primeiro) primeiro = a;
    if (!ultimo || b >= ultimo) { ultimo = b; ultSeg = s; }
  }
  const lojas = Object.entries(porLoja);
  if (!lojas.length) return null;
  // Empate em dias: prevalece a loja do último dia ativo (lotação mais recente).
  const maior = Math.max(...lojas.map(([, d]) => d));
  const empatadas = lojas.filter(([, d]) => d === maior).map(([id]) => id);
  const loja = empatadas.includes(ultSeg.estabelecimento_id) ? ultSeg.estabelecimento_id : empatadas[0];
  return { estabelecimento_id: loja, funcao_id: ultSeg.funcao_id, nivel: ultSeg.nivel, diasPorLoja: porLoja, diasAtivos: lojas.reduce((a, [, d]) => a + d, 0),
    primeiroDiaAtivo: primeiro, ultimoDiaAtivo: ultimo, transferido: lojas.length > 1, ativoNoFim: ultimo === fim,
    ativoEm: d => segs.some(s => s.ativo && s.inicio <= d && s.fim >= d) };
}
// Data de entrada vigente (última admissão/readmissão até a data) — usada para o período de integração.
function entradaVigente(eventos, f, data) {
  const e = validos(eventos || []).filter(x => (x.tipo === 'admissao' || x.tipo === 'readmissao') && x.vigencia <= data).at(-1);
  return e ? e.vigencia : f.admissao;
}

// ---------- Banco ----------
const eventosDe = (db, fid) => db.prepare('SELECT * FROM funcionario_historico WHERE funcionario_id = ? ORDER BY vigencia, registrado_em').all(fid);
function carregarTodos(db) {
  const porF = {};
  for (const e of db.prepare('SELECT * FROM funcionario_historico').all()) (porF[e.funcionario_id] ||= []).push(e);
  return porF;
}
// Cadastros sem nenhum evento recebem o evento de admissão a partir do cadastro (idempotente).
function garantirAdmissao(db) {
  const sem = db.prepare('SELECT * FROM funcionarios f WHERE NOT EXISTS (SELECT 1 FROM funcionario_historico h WHERE h.funcionario_id = f.id)').all();
  const ins = db.prepare("INSERT INTO funcionario_historico (id, funcionario_id, tipo, vigencia, estabelecimento_id, funcao_id, nivel_carreira, justificativa, responsavel_id, registrado_em) VALUES (?,?, 'admissao', ?,?,?,?, 'Situação inicial a partir do cadastro', NULL, ?)");
  for (const f of sem) ins.run(novoId(), f.id, f.admissao || (f.criado_em || agora()).slice(0, 10), f.estabelecimento_id, f.funcao_id, f.nivel_carreira || null, agora());
  return sem.length;
}
// Sincroniza o cadastro com a lotação vigente hoje (o cadastro é a "foto atual"; a trajetória fica no histórico).
function aplicarEstadoAtual(db, fid, hoje = D.hoje()) {
  const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(fid);
  const ev = eventosDe(db, fid);
  if (!validos(ev).length) return;
  const segs = segmentos(ev, f), s = lotacaoEm(segs, hoje);
  const deslig = validos(ev).filter(e => e.tipo === 'desligamento' && e.vigencia < hoje).at(-1);
  if (s && s.ativo) db.prepare('UPDATE funcionarios SET estabelecimento_id = ?, funcao_id = ?, nivel_carreira = ?, ativo = 1, desligamento = NULL, atualizado_em = ? WHERE id = ?').run(s.estabelecimento_id, s.funcao_id, s.nivel || '', agora(), fid);
  else if (s || segs.length) {
    const ult = [...segs].reverse().find(x => x.inicio <= hoje) || segs[0];
    db.prepare('UPDATE funcionarios SET estabelecimento_id = ?, funcao_id = ?, ativo = 0, desligamento = ?, atualizado_em = ? WHERE id = ?').run(ult.estabelecimento_id || f.estabelecimento_id, ult.funcao_id || f.funcao_id, deslig ? deslig.vigencia : f.desligamento, agora(), fid);
  }
}
const aplicarTodos = (db, hoje = D.hoje()) => { for (const { id } of db.prepare('SELECT DISTINCT funcionario_id id FROM funcionario_historico').all()) aplicarEstadoAtual(db, id, hoje); };

// Evento gerado automaticamente por outra tela (cadastro, aprovação de carreira), sem as validações de lotação.
function registrarAutomatico(db, fid, tipo, { vigencia, estabelecimento_id = null, funcao_id = null, nivel_carreira = null }, justificativa, usuarioId = null) {
  db.prepare('INSERT INTO funcionario_historico (id, funcionario_id, tipo, vigencia, estabelecimento_id, funcao_id, nivel_carreira, justificativa, responsavel_id, registrado_em) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(novoId(), fid, tipo, vigencia, estabelecimento_id, funcao_id, nivel_carreira || null, justificativa, usuarioId, agora());
}
// Avisos (não bloqueiam): o evento cai em temporada encerrada ou mês já fechado — os resultados congelados NÃO são recalculados.
function avisos(db, vigencia) {
  const out = [];
  const t = db.prepare("SELECT nome FROM ev_temporadas WHERE status = 'encerrada' AND fim >= ? ORDER BY inicio").all(vigencia);
  if (t.length) out.push(`A vigência alcança temporada encerrada (${t.map(x => x.nome).join(', ')}): o resultado congelado não será alterado.`);
  const m = db.prepare('SELECT COUNT(DISTINCT mes) n FROM ev_iem_mensal WHERE mes >= ?').get(vigencia.slice(0, 7)).n;
  if (m) out.push(`${m} mês(es) de IEM já fechado(s) a partir da vigência: os fechamentos permanecem como registrados (correções só por conferência administrativa).`);
  return out;
}

function registrar(db, fid, c, usuario, hoje = D.hoje()) {
  const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(fid);
  if (!f) throw erro(404, 'Funcionário não encontrado.');
  if (!TIPOS[c.tipo]) throw erro(400, 'Tipo de evento inválido.');
  if (SO_ADMIN.includes(c.tipo) && usuario.papel !== 'admin') throw erro(403, 'Somente a administração registra transferências, desligamentos, readmissões e correções.');
  if (!String(c.justificativa || '').trim()) throw erro(400, 'A justificativa é obrigatória.');
  const ev = eventosDe(db, fid);
  if (c.tipo === 'correcao') {
    const alvo = ev.find(e => e.id === c.corrige_id);
    if (!alvo) throw erro(404, 'Evento a corrigir não encontrado.');
    if (alvo.tipo === 'correcao') throw erro(409, 'Uma correção não pode ser corrigida; registre o evento correto.');
    if (ev.some(e => e.tipo === 'correcao' && e.corrige_id === alvo.id)) throw erro(409, 'Este evento já foi anulado.');
    if (validos(ev).length === 1 && validos(ev)[0].id === alvo.id) throw erro(409, 'O único evento da trajetória não pode ser anulado; registre antes o evento correto.');
    c.vigencia = alvo.vigencia;
  }
  if (!D.valida(c.vigencia)) throw erro(400, 'Data de vigência inválida.');
  if (c.vigencia > D.somarMeses(hoje, 12)) throw erro(400, 'Vigência muito distante (máximo de 12 meses à frente).');
  const segs = segmentos(ev, f), s = lotacaoEm(segs, c.vigencia);
  let est = null, fun = null, niv = null;
  if (c.tipo === 'transferencia') {
    est = c.estabelecimento_id;
    if (!db.prepare('SELECT 1 FROM estabelecimentos WHERE id = ?').get(est || '')) throw erro(400, 'Informe o estabelecimento de destino.');
    if (!s || !s.ativo) throw erro(409, 'Funcionário não está ativo na data da transferência.');
    if (s.estabelecimento_id === est) throw erro(409, 'O funcionário já está lotado nesse estabelecimento na data informada.');
  } else if (c.tipo === 'funcao') {
    fun = c.funcao_id;
    if (!db.prepare('SELECT 1 FROM funcoes WHERE id = ?').get(fun || '')) throw erro(400, 'Informe a nova função.');
    if (!s || !s.ativo) throw erro(409, 'Funcionário não está ativo na data da mudança de função.');
    if (s.funcao_id === fun) throw erro(409, 'O funcionário já exerce essa função na data informada.');
  } else if (c.tipo === 'carreira') {
    niv = c.nivel_carreira;
    if (!['junior', 'pleno', 'senior'].includes(niv)) throw erro(400, 'Nível de carreira inválido.');
    if (!s || !s.ativo) throw erro(409, 'Funcionário não está ativo na data da progressão.');
  } else if (c.tipo === 'desligamento') {
    if (!s || !s.ativo) throw erro(409, 'Funcionário não está ativo na data do desligamento.');
  } else if (c.tipo === 'readmissao' || c.tipo === 'admissao') {
    if (s && s.ativo) throw erro(409, 'Funcionário já está ativo na data informada.');
    est = c.estabelecimento_id || f.estabelecimento_id; fun = c.funcao_id || f.funcao_id; niv = c.nivel_carreira || null;
  }
  const id = novoId();
  db.prepare('INSERT INTO funcionario_historico (id, funcionario_id, tipo, vigencia, estabelecimento_id, funcao_id, nivel_carreira, corrige_id, justificativa, responsavel_id, registrado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, fid, c.tipo, c.vigencia, est, fun, niv, c.tipo === 'correcao' ? c.corrige_id : null, c.justificativa.trim(), usuario.id || null, agora());
  aplicarEstadoAtual(db, fid, hoje);
  return { id, avisos: avisos(db, c.vigencia) };
}

// Linha do tempo: eventos funcionais (inclusive anulados, marcados), afastamentos/retornos e registros de elegibilidade.
function linhaDoTempo(db, fid) {
  const nomeU = id => id ? db.prepare('SELECT nome FROM usuarios WHERE id = ?').get(id)?.nome || '—' : 'Sistema';
  const nomeE = id => id ? db.prepare('SELECT nome FROM estabelecimentos WHERE id = ?').get(id)?.nome || null : null;
  const nomeF = id => id ? db.prepare('SELECT nome FROM funcoes WHERE id = ?').get(id)?.nome || null : null;
  const ev = eventosDe(db, fid);
  const anulados = new Map(ev.filter(e => e.tipo === 'correcao').map(e => [e.corrige_id, e]));
  const itens = ev.map(e => ({ id: e.id, origem: 'historico', tipo: e.tipo, rotulo: TIPOS[e.tipo], data: e.vigencia, estabelecimento: nomeE(e.estabelecimento_id), funcao: nomeF(e.funcao_id),
    nivel: e.nivel_carreira, justificativa: e.justificativa, responsavel: nomeU(e.responsavel_id), registradoEm: e.registrado_em, corrige: e.corrige_id,
    anulado: anulados.has(e.id) ? { em: anulados.get(e.id).registrado_em, justificativa: anulados.get(e.id).justificativa } : null }));
  for (const a of db.prepare("SELECT id, tipo, inicio, fim, observacao, criado_em FROM ausencias WHERE funcionario_id = ? AND tipo IN ('licenca','afastamento','atestado')").all(fid)) {
    const r = { licenca: 'Licença', afastamento: 'Afastamento', atestado: 'Atestado' }[a.tipo];
    itens.push({ id: a.id + ':i', origem: 'ausencia', tipo: 'afastamento', rotulo: `Início — ${r}`, data: a.inicio, justificativa: a.observacao || null, responsavel: '—', registradoEm: a.criado_em });
    itens.push({ id: a.id + ':r', origem: 'ausencia', tipo: 'retorno', rotulo: `Retorno — ${r}`, data: D.somarDias(a.fim, 1), justificativa: null, responsavel: '—', registradoEm: a.criado_em });
  }
  for (const e of db.prepare("SELECT * FROM ev_elegibilidade WHERE alvo_tipo = 'funcionario' AND alvo_id = ?").all(fid))
    itens.push({ id: e.id, origem: 'elegibilidade', tipo: 'elegibilidade', rotulo: e.participa ? 'Incluído na competição entre lojas' : 'Excluído da competição entre lojas', data: e.inicio, fim: e.fim,
      justificativa: e.justificativa, responsavel: nomeU(e.responsavel_id), registradoEm: e.registrado_em });
  // Certificações emitidas e treinamentos relevantes realizados (somente leitura: a origem continua sendo o registro de cada módulo).
  const NAT = { participacao: 'participação', conclusao: 'conclusão', competencia_tecnica: 'competência técnica', excelencia_profissional: 'excelência profissional' };
  for (const c of db.prepare("SELECT numero, titulo, natureza, carga_horaria, concluido_em, emitido_em FROM certificados WHERE funcionario_id = ? AND status = 'emitido'").all(fid))
    itens.push({ id: 'cert:' + c.numero, origem: 'certificado', tipo: 'certificacao', rotulo: `Certificação — ${c.titulo}`, data: c.concluido_em.slice(0, 10),
      justificativa: `Certificado ${c.numero} • ${NAT[c.natureza] || c.natureza} • ${c.carga_horaria} h`, responsavel: '—', registradoEm: c.emitido_em });
  const TREINO = { pratica: 'Prática supervisionada', treinamento_dupla: 'Treinamento em dupla', treinamento_coletivo: 'Treinamento coletivo' };
  for (const a of db.prepare("SELECT id, tipo, titulo, inicio, criado_em FROM agendamentos WHERE funcionario_id = ? AND status = 'realizado' AND tipo IN ('pratica','treinamento_dupla','treinamento_coletivo')").all(fid))
    itens.push({ id: 'trein:' + a.id, origem: 'treinamento', tipo: 'treinamento', rotulo: `${TREINO[a.tipo]} — ${a.titulo}`, data: a.inicio.slice(0, 10), justificativa: null, responsavel: '—', registradoEm: a.criado_em });
  itens.sort((a, b) => b.data.localeCompare(a.data) || b.registradoEm.localeCompare(a.registradoEm));
  const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(fid);
  const segs = segmentos(ev, f).map(s => ({ ...s, estabelecimento: nomeE(s.estabelecimento_id), funcao: nomeF(s.funcao_id), fim: s.fim === FIM_ABERTO ? null : s.fim }));
  return { itens, segmentos: segs, tipos: TIPOS };
}

module.exports = { registrarAutomatico, TIPOS, validos, segmentos, lotacaoEm, lotacaoPeriodo, entradaVigente, eventosDe, carregarTodos, garantirAdmissao, aplicarEstadoAtual, aplicarTodos, registrar, linhaDoTempo, avisos };
