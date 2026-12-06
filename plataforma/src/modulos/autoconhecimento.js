'use strict';
// Metodologia Mundial de Autoconhecimento — Meu Espelho Profissional, feedback educativo, reflexões, reautoavaliação e painel gerencial.
// Regras puras em autoconhecimento_regras.js; metodologia em docs/METODOLOGIA_AUTOCONHECIMENTO.md.
const AR = require('./autoconhecimento_regras');
const CONT = require('../../conteudo/autoconhecimento');
const BASE = require('../../conteudo');
const CR = require('./competencias_regras');
const D = require('../util/datas');
const { agora, novoId, json, transacao, obterConfig, gravarConfig } = require('../db');
const { erro } = require('../http');

const parametros = db => AR.mesclar(obterConfig(db, 'autoconhecimento', {}));
function salvarParametros(db, p) {
  const atual = obterConfig(db, 'autoconhecimento', {}), novo = { ...atual, ...p };
  const e = AR.validarParametros(novo); if (e.length) throw erro(422, 'Parâmetros inválidos.', { erros: e });
  novo.versao = (AR.mesclar(atual).versao || 1) + 1; novo.provisorio = true;
  gravarConfig(db, 'autoconhecimento', novo);
  return AR.mesclar(novo);
}

// ---------- Competências: código ↔ id (pelo nome da base) e checklist → competência ----------
const NOME_COD = new Map([...BASE.COMPETENCIAS_ATENDIMENTO, ...BASE.COMPETENCIAS_CULTURA].map(([cod, nome]) => [nome, cod]));
const CHECK = Object.fromEntries((BASE.checklistAtendimento.itens || []).map(i => [i.id, i.competencia]));
function codigos(db) {
  const idDe = {}, codDe = {};
  for (const c of db.prepare('SELECT id, nome FROM competencias').all()) { const cod = NOME_COD.get(c.nome); if (cod) { idDe[cod] = c.id; codDe[c.id] = cod; } }
  return { idDe, codDe };
}
function funcionario(db, id) { const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(id); if (!f) throw erro(404, 'Funcionário não encontrado.'); return f; }

// Competências aplicáveis à função/loja (nunca as "não aplicáveis"); sem modelo cadastrado, todas as ativas (sem meta).
function aplicaveis(db, f) {
  const comps = db.prepare('SELECT id, nome FROM competencias WHERE ativo = 1').all(), { codDe } = codigos(db);
  const reqs = CR.requisitosEfetivos(f, db.prepare('SELECT * FROM requisitos').all(), db.prepare('SELECT * FROM requisitos_individuais').all());
  const lista = reqs.length ? reqs.filter(r => r.classificacao !== 'nao_aplicavel').map(r => ({ ...comps.find(c => c.id === r.competencia_id), meta: r.meta, classificacao: r.classificacao })).filter(c => c.id)
    : comps.map(c => ({ ...c, meta: null, classificacao: null }));
  return lista.map(c => ({ ...c, codigo: codDe[c.id] || null }));
}
function filtrarCompetencias(db, comps, { competencia_id, escola_id, curso_id } = {}) {
  let r = comps;
  if (competencia_id) r = r.filter(c => c.id === competencia_id);
  if (escola_id || curso_id) {
    const ids = new Set();
    const nos = curso_id ? db.prepare('SELECT competencias FROM acad_nos WHERE id = ? OR pai_id = ?').all(curso_id, curso_id) : db.prepare('SELECT competencias FROM acad_nos WHERE escola_id = ?').all(escola_id);
    for (const n of nos) for (const id of json(n.competencias, [])) ids.add(id);
    r = r.filter(c => ids.has(c.id));
  }
  return r;
}

// ---------- Instrumento ----------
function garantirInstrumento(db) {
  const I = CONT.INSTRUMENTO;
  if (!db.prepare('SELECT 1 FROM auto_instrumentos WHERE codigo = ? AND versao = ?').get(I.codigo, I.versao))
    db.prepare('INSERT INTO auto_instrumentos (id, codigo, versao, titulo, orientacao, itens, status, criado_em) VALUES (?,?,?,?,?,?,?,?)')
      .run(novoId(), I.codigo, I.versao, I.titulo, I.orientacao, JSON.stringify(I.itens), 'rascunho', agora());
}
const instrumentoAprovado = db => db.prepare("SELECT * FROM auto_instrumentos WHERE status = 'aprovado' ORDER BY versao DESC LIMIT 1").get() || null;
const instrumentoDe = (db, id) => db.prepare('SELECT * FROM auto_instrumentos WHERE id = ?').get(id);
function instrumentos(db) { return db.prepare('SELECT id, codigo, versao, titulo, status, aprovado_por, aprovado_em, criado_em, itens FROM auto_instrumentos ORDER BY versao DESC').all().map(i => ({ ...i, itens: json(i.itens, []) })); }
function aprovarInstrumento(db, id, usuario) {
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração aprova o instrumento de autoavaliação.');
  const i = instrumentoDe(db, id); if (!i) throw erro(404, 'Instrumento não encontrado.');
  if (i.status !== 'rascunho') throw erro(409, 'O instrumento já foi aprovado ou arquivado.');
  transacao(db, () => {
    db.prepare("UPDATE auto_instrumentos SET status = 'arquivado' WHERE status = 'aprovado'").run();
    db.prepare("UPDATE auto_instrumentos SET status = 'aprovado', aprovado_por = ?, aprovado_em = ? WHERE id = ?").run(usuario.nome || usuario.id, agora(), id);
  });
  return { id, status: 'aprovado' };
}

// ---------- Autoavaliação ----------
const enviadas = (db, fid) => db.prepare("SELECT * FROM auto_avaliacoes WHERE funcionario_id = ? AND status = 'enviada' ORDER BY enviada_em").all(fid);
const dia = ts => String(ts || '').slice(0, 10);

function itensPara(db, f, instrumento) {
  const comps = aplicaveis(db, f), cods = new Map(comps.filter(c => c.codigo).map(c => [c.codigo, c]));
  const itens = json(instrumento.itens, []).filter(i => cods.has(i.competencia));
  return { comps, itens, porComp: [...cods.values()].map(c => ({ id: c.id, nome: c.nome, codigo: c.codigo, itens: itens.filter(i => i.competencia === c.codigo) })).filter(c => c.itens.length) };
}

// Reautoavaliação pendente: há reavaliação programada (prova não diagnóstica disponível/agendada ou plano com reavaliação em até 7 dias)
// e nenhuma autoavaliação enviada desde o "corte". Enquanto pendente, o funcionário não vê resultados posteriores ao corte.
function reautoavaliacao(db, fid, hoje = D.hoje()) {
  const env = enviadas(db, fid); if (!env.length) return { pendente: false };
  const ultima = dia(env[env.length - 1].enviada_em);
  const cortes = [];
  for (const p of db.prepare("SELECT disponivel_em, criada_em FROM provas WHERE funcionario_id = ? AND tipo <> 'diagnostica' AND status IN ('agendada','disponivel','em_andamento')").all(fid)) cortes.push(dia(p.criada_em) < (p.disponivel_em || '9') ? dia(p.criada_em) : p.disponivel_em);
  for (const p of db.prepare("SELECT id, reavaliar_em FROM planos WHERE funcionario_id = ? AND status = 'ativo' AND reavaliar_em IS NOT NULL").all(fid)) {
    if (db.prepare("SELECT 1 FROM provas WHERE plano_origem_id = ? AND status = 'finalizada'").get(p.id)) continue; // reavaliação do plano já realizada
    if (p.reavaliar_em <= D.somarDias(hoje, 7)) cortes.push(D.somarDias(p.reavaliar_em, -7));
  }
  const corte = cortes.filter(c => c > ultima).sort()[0] || null;
  return { pendente: !!corte, corte, ultima };
}

function situacao(db, fid, hoje = D.hoje()) {
  const instr = instrumentoAprovado(db), env = enviadas(db, fid);
  const rascunho = db.prepare("SELECT * FROM auto_avaliacoes WHERE funcionario_id = ? AND status = 'rascunho' ORDER BY iniciada_em DESC LIMIT 1").get(fid) || null;
  const reauto = reautoavaliacao(db, fid, hoje);
  return { ativo: !!instr, instrumento: instr ? { id: instr.id, versao: instr.versao, titulo: instr.titulo } : null,
    inicial: env.find(e => e.tipo === 'inicial') || null, ultima: env[env.length - 1] || null, total: env.length,
    rascunho: rascunho ? { id: rascunho.id, respostas: json(rascunho.respostas, {}), tipo: rascunho.tipo } : null, reauto,
    podeResponder: !!instr && (!env.length || reauto.pendente), tipoProximo: env.length ? 'reautoavaliacao' : 'inicial' };
}

function questionario(db, fid) {
  const f = funcionario(db, fid), instr = instrumentoAprovado(db);
  if (!instr) return { ativo: false, motivo: 'O instrumento de autoavaliação aguarda aprovação da administração.' };
  const { porComp } = itensPara(db, f, instr), sit = situacao(db, fid);
  return { ativo: true, instrumento: { id: instr.id, versao: instr.versao, titulo: instr.titulo, orientacao: instr.orientacao }, escalas: CONT.ESCALAS, semOportunidade: CONT.SEM_OPORTUNIDADE,
    competencias: porComp, situacao: { podeResponder: sit.podeResponder, tipo: sit.tipoProximo, rascunho: sit.rascunho?.respostas || {}, reauto: sit.reauto, total: sit.total } };
}

function salvarAutoavaliacao(db, fid, respostas, { enviar = false } = {}) {
  const f = funcionario(db, fid), instr = instrumentoAprovado(db);
  if (!instr) throw erro(409, 'O instrumento de autoavaliação ainda não foi aprovado pela administração.');
  const sit = situacao(db, fid);
  if (!sit.podeResponder) throw erro(409, sit.total ? 'Sua autoavaliação já foi registrada. Uma nova autoavaliação é aberta antes das reavaliações programadas.' : 'Autoavaliação indisponível.');
  const { comps, itens } = itensPara(db, f, instr);
  const validos = new Map(itens.map(i => [i.id, i]));
  const r = {};
  for (const [k, v] of Object.entries(respostas || {})) {
    if (!validos.has(k)) throw erro(400, 'Pergunta inválida para a sua função.');
    if (!(v === 'sem_oportunidade' || [1, 2, 3, 4, 5].includes(Number(v)))) throw erro(400, 'Resposta inválida.');
    r[k] = v === 'sem_oportunidade' ? v : Number(v);
  }
  if (enviar) { const faltam = itens.filter(i => r[i.id] == null).length; if (faltam) throw erro(422, `Faltam ${faltam} pergunta(s) para enviar.`); }
  return transacao(db, () => {
    const t = agora();
    let id = sit.rascunho?.id;
    if (id && sit.rascunho.tipo !== sit.tipoProximo) { db.prepare("DELETE FROM auto_avaliacoes WHERE id = ? AND status = 'rascunho'").run(id); id = null; }
    if (!id) { id = novoId(); db.prepare('INSERT INTO auto_avaliacoes (id, funcionario_id, instrumento_id, tipo, estabelecimento_id, funcao_id, competencias, respostas, iniciada_em) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(id, fid, instr.id, sit.tipoProximo, f.estabelecimento_id, f.funcao_id, JSON.stringify(comps.map(c => c.id)), '{}', t); }
    const antesMz = !db.prepare("SELECT 1 FROM provas WHERE funcionario_id = ? AND tipo = 'diagnostica' AND status = 'finalizada'").get(fid);
    db.prepare(`UPDATE auto_avaliacoes SET respostas = ?, instrumento_id = ?, competencias = ?${enviar ? ", status = 'enviada', enviada_em = ?, antes_marco_zero = ?" : ''} WHERE id = ?`)
      .run(...[JSON.stringify(r), instr.id, JSON.stringify(comps.map(c => c.id))], ...(enviar ? [t, antesMz ? 1 : 0] : []), id);
    return { id, status: enviar ? 'enviada' : 'rascunho', tipo: sit.tipoProximo, antesMarcoZero: enviar ? antesMz : undefined };
  });
}

// Trava antes das provas (somente com instrumento aprovado): diagnóstica exige a autoavaliação inicial;
// reavaliação exige uma autoavaliação registrada depois da última prova finalizada (perceção atual antes do novo resultado).
function exigirParaProva(db, fid, tipo) {
  if (!instrumentoAprovado(db)) return;
  const env = enviadas(db, fid);
  if (!env.length) throw erro(409, 'Antes da avaliação, faça a sua autoavaliação inicial (Meu Espelho Profissional).');
  if (tipo === 'diagnostica') return;
  const ult = db.prepare("SELECT MAX(finalizada_em) m FROM provas WHERE funcionario_id = ? AND status = 'finalizada'").get(fid).m;
  if (ult && env[env.length - 1].enviada_em < ult) throw erro(409, 'Antes da reavaliação, registre a sua percepção atual (reautoavaliação no Meu Espelho Profissional).');
}

// ---------- Evidências por competência (ICP) ----------
// Cada registro conta uma vez: questões objetivas → teórico; situacionais → julgamento situacional; observação prática → prática;
// observação estruturada da gerência → liderança. Por competência e modalidade vale a evidência mais recente (ou a primeira, para o Marco Zero).
function evidencias(db, fid, { de = null, ate = D.hoje(), primeiras = false } = {}) {
  const { idDe } = codigos(db), mapa = new Map();
  const por = id => { if (!mapa.has(id)) mapa.set(id, {}); return mapa.get(id); };
  const pôr = (id, k, v) => { const m = por(id); if (primeiras && m[k]) return; m[k] = v; };
  const provas = db.prepare(`SELECT id, tipo, itens, resultado, finalizada_em FROM provas WHERE funcionario_id = ? AND status = 'finalizada' AND substr(finalizada_em, 1, 10) <= ? ${de ? 'AND substr(finalizada_em, 1, 10) >= ?' : ''} ORDER BY finalizada_em`).all(fid, ate, ...(de ? [de] : []));
  for (const p of provas) {
    const itens = json(p.itens, []), det = json(p.resultado, {}).detalhes || [], acc = {};
    det.forEach(d => { if (d.pontos == null || !d.competencia_id) return; const tipo = itens[d.item]?.tipo === 'situacional' ? 'situacional' : 'teorico'; const a = acc[d.competencia_id + '|' + tipo] ||= { s: 0, n: 0 }; a.s += d.pontos; a.n++; });
    for (const [k, a] of Object.entries(acc)) { const [cid, tipo] = k.split('|'); pôr(cid, tipo, { valor: AR.r1(100 * a.s / a.n), n: a.n, data: dia(p.finalizada_em), origem: `prova ${p.tipo}`, ref: p.id }); }
  }
  const obs = db.prepare(`SELECT id, tipo, itens, concluida_em FROM avaliacoes_observadas WHERE funcionario_id = ? AND status = 'concluida' AND substr(concluida_em, 1, 10) <= ? ${de ? 'AND substr(concluida_em, 1, 10) >= ?' : ''} ORDER BY concluida_em`).all(fid, ate, ...(de ? [de] : []));
  for (const o of obs) {
    const acc = {};
    for (const it of json(o.itens, [])) {
      const cid = it.competencia_id || idDe[CHECK[it.id]]; if (!cid) continue;
      const v = Number.isInteger(it.nivel) ? AR.normalizar(it.nivel) : it.resultado === 'atende' ? 100 : it.resultado === 'parcial' ? 50 : it.resultado === 'nao_atende' ? 0 : null;
      if (v == null) continue; (acc[cid] ||= []).push(v);
    }
    const k = o.tipo === 'gerencia' ? 'lideranca' : 'pratica';
    for (const [cid, vs] of Object.entries(acc)) pôr(cid, k, { valor: AR.r1(AR.media(vs)), n: vs.length, data: dia(o.concluida_em), origem: o.tipo === 'gerencia' ? 'observação da liderança' : 'avaliação prática', ref: o.id });
  }
  return mapa;
}
const textoEvidencias = comp => Object.entries(AR.COMPONENTES).filter(([k]) => comp?.[k]).map(([k, r]) => `${r}: ${comp[k].valor}/100 (${comp[k].origem}, ${comp[k].data.split('-').reverse().join('/')}, ${comp[k].n} item(ns))`);

function linhas(db, f, comps, { auto, ev, P, instrItens }) {
  return comps.map(c => {
    const { pesos, origem } = AR.pesosPara(P, { competenciaId: c.id, funcaoId: f.funcao_id, codigo: c.codigo });
    const ic = { ...AR.icp(ev.get(c.id) || {}, pesos, P), pesosOrigem: origem, componentes: ev.get(c.id) || {} };
    const a = auto && c.codigo ? AR.autopercepcao(instrItens(auto), json(auto.respostas, {}), c.codigo) : null;
    return { ...AR.linha({ competencia: c.nome, competenciaId: c.id, auto: a, icp: ic, metaNivel: c.meta, P }), evidencias: textoEvidencias(ev.get(c.id)), classificacao: c.classificacao };
  });
}
const icpMedio = ls => { const v = ls.filter(l => l.icp?.valor != null && ['completo', 'parcial'].includes(l.icp.estado)).map(l => l.icp.valor); return v.length ? AR.r1(AR.media(v)) : null; };

// Independência: a liderança só vê a autoavaliação depois de concluir a sua observação estruturada posterior a ela.
function independenciaOk(db, fid, ultima) {
  if (!ultima) return true;
  return !!db.prepare("SELECT 1 FROM avaliacoes_observadas WHERE funcionario_id = ? AND tipo = 'gerencia' AND status = 'concluida' AND concluida_em >= ?").get(fid, ultima.enviada_em);
}

function espelho(db, fid, { visao = 'funcionario', hoje = D.hoje(), filtros = {} } = {}) {
  const f = funcionario(db, fid), P = parametros(db), sit = situacao(db, fid, hoje);
  const comps = filtrarCompetencias(db, aplicaveis(db, f), filtros);
  const cache = {}, instrItens = a => (cache[a.instrumento_id] ||= json(instrumentoDe(db, a.instrumento_id)?.itens, []));
  const retido = visao === 'funcionario' && sit.reauto.pendente;
  const ate = retido ? D.somarDias(sit.reauto.corte, -1) : (filtros.ate || hoje);
  const autoVisivel = visao === 'funcionario' || independenciaOk(db, fid, sit.ultima);
  const ev = evidencias(db, fid, { de: filtros.de || null, ate });
  const atual = linhas(db, f, comps, { auto: autoVisivel ? sit.ultima : null, ev, P, instrItens });
  const evIni = sit.inicial ? evidencias(db, fid, { de: dia(sit.inicial.enviada_em), ate, primeiras: true }) : new Map();
  const inicial = sit.inicial ? linhas(db, f, comps, { auto: autoVisivel ? sit.inicial : null, ev: evIni, P, instrItens }) : [];
  const evolucao = atual.map(l => ({ competencia_id: l.competencia_id, competencia: l.competencia, ...AR.evolucaoAlinhamento(inicial.find(i => i.competencia_id === l.competencia_id), sit.total > 1 ? l : null) }));
  const feedbacks = db.prepare('SELECT f.*, u.nome AS autor FROM auto_feedbacks f LEFT JOIN usuarios u ON u.id = f.autor_id WHERE f.funcionario_id = ? ORDER BY f.registrado_em DESC').all(fid)
    .map(x => ({ id: x.id, competencia_id: x.competencia_id, tipo: x.tipo, partes: json(x.partes, {}), acoes: json(x.acoes, []), prazo: x.prazo, proxima_avaliacao: x.proxima_avaliacao, registrado_em: x.registrado_em, ciencia_em: x.ciencia_em, autor: x.autor, metodologia_versao: x.metodologia_versao }));
  const reflexoes = db.prepare('SELECT id, momento, referencia, competencia_id, pergunta, resposta, registrado_em FROM auto_reflexoes WHERE funcionario_id = ? ORDER BY registrado_em DESC').all(fid);
  const plano = db.prepare("SELECT id, reavaliar_em, criado_em FROM planos WHERE funcionario_id = ? AND status = 'ativo' ORDER BY criado_em DESC LIMIT 1").get(fid) || null;
  const destaques = k => atual.filter(l => l.destaque === k).map(l => l.competencia);
  return {
    funcionario: { id: f.id, nome: f.nome }, visao, parametros: { versao: P.versao, provisorio: P.provisorio, pesos: P.pesos, limites: P.limites, minimoComparaveis: P.minimoComparaveis },
    situacao: { ativo: sit.ativo, inicial: sit.inicial ? { enviada_em: sit.inicial.enviada_em, antes_marco_zero: !!sit.inicial.antes_marco_zero } : null, total: sit.total,
      podeResponder: visao === 'funcionario' ? sit.podeResponder : false, tipoProximo: sit.tipoProximo, reauto: sit.reauto, resultadosRetidos: retido },
    autoavaliacaoVisivel: autoVisivel,
    avisoIndependencia: autoVisivel ? null : 'A autoavaliação fica oculta até a liderança concluir a sua observação estruturada (independência das avaliações).',
    linhas: atual, inicial, evolucao,
    iap: autoVisivel ? AR.iapIndividual(atual, P) : null, iapInicial: autoVisivel && inicial.length ? AR.iapIndividual(inicial, P) : null,
    icpMedio: icpMedio(atual), icpInicial: icpMedio(inicial),
    destaques: { pontosFortes: destaques('ponto_forte'), oportunidades: destaques('oportunidade'), potencial: autoVisivel ? destaques('potencial') : [], insuficientes: destaques('insuficiente') },
    recomendacoes: autoVisivel ? AR.recomendacoes(atual) : [], feedbacks, reflexoes, plano,
    proximaAvaliacao: proximaAvaliacao(db, fid, hoje),
    medalha: AR.medalha(dadosMedalha(db, fid, atual), P),
    aviso: 'Instrumento pedagógico e reflexivo: não é diagnóstico psicológico e não é usado para remuneração, promoção, desligamento, medidas disciplinares ou rankings.',
  };
}
function proximaAvaliacao(db, fid, hoje) {
  const p = db.prepare("SELECT MIN(disponivel_em) d FROM provas WHERE funcionario_id = ? AND status IN ('agendada','disponivel')").get(fid).d;
  const pl = db.prepare("SELECT MIN(reavaliar_em) d FROM planos WHERE funcionario_id = ? AND status = 'ativo' AND reavaliar_em >= ?").get(fid, hoje).d;
  return [p, pl].filter(Boolean).sort()[0] || null;
}
function dadosMedalha(db, fid, atual) {
  const fb = db.prepare('SELECT * FROM auto_feedbacks WHERE funcionario_id = ? ORDER BY registrado_em').all(fid);
  const primeiro = fb[0];
  return {
    inicial: !!db.prepare("SELECT 1 FROM auto_avaliacoes WHERE funcionario_id = ? AND tipo = 'inicial' AND status = 'enviada'").get(fid),
    reflexoes: db.prepare('SELECT COUNT(*) n FROM auto_reflexoes WHERE funcionario_id = ?').get(fid).n,
    feedbackCiente: fb.some(x => x.ciencia_em),
    planoCumprido: fb.some(x => x.agendamento_id && db.prepare("SELECT 1 FROM agendamentos WHERE id = ? AND status = 'realizado'").get(x.agendamento_id)),
    praticaAposFeedback: !!primeiro && !!db.prepare("SELECT 1 FROM avaliacoes_observadas WHERE funcionario_id = ? AND tipo = 'pratica' AND status = 'concluida' AND concluida_em > ?").get(fid, primeiro.registrado_em),
    icpInicial: primeiro ? json(primeiro.dados, {}).icpMedio ?? null : null, icpAtual: icpMedio(atual),
  };
}

// ---------- Histórico (autopercepção × competência × meta; IAP e ICP no tempo) ----------
function historico(db, fid, { visao = 'funcionario', competencia_id = null, hoje = D.hoje() } = {}) {
  const f = funcionario(db, fid), P = parametros(db), sit = situacao(db, fid, hoje);
  const comps = filtrarCompetencias(db, aplicaveis(db, f), { competencia_id });
  const retido = visao === 'funcionario' && sit.reauto.pendente, ate = retido ? D.somarDias(sit.reauto.corte, -1) : hoje;
  const autoVisivel = visao === 'funcionario' || independenciaOk(db, fid, sit.ultima);
  const env = enviadas(db, fid).filter(e => dia(e.enviada_em) <= ate);
  const datasEv = db.prepare(`SELECT DISTINCT d FROM (SELECT substr(finalizada_em, 1, 10) d FROM provas WHERE funcionario_id = ? AND status = 'finalizada'
    UNION SELECT substr(concluida_em, 1, 10) FROM avaliacoes_observadas WHERE funcionario_id = ? AND status = 'concluida') WHERE d <= ? ORDER BY d`).all(fid, fid, ate).map(r => r.d);
  const datas = [...new Set([...datasEv, ...env.map(e => dia(e.enviada_em))])].sort();
  const cache = {}, instrItens = a => (cache[a.instrumento_id] ||= json(instrumentoDe(db, a.instrumento_id)?.itens, []));
  const pontos = datas.map(d => {
    const auto = autoVisivel ? [...env].reverse().find(e => dia(e.enviada_em) <= d) || null : null;
    const ls = linhas(db, f, comps, { auto, ev: evidencias(db, fid, { ate: d }), P, instrItens });
    const autos = ls.filter(l => l.auto?.valor != null).map(l => l.auto.valor);
    const ia = AR.iapIndividual(ls, P);
    return { data: d, autopercepcao: autos.length ? AR.r1(AR.media(autos)) : null, icp: icpMedio(ls), iap: autoVisivel ? ia.valor : null, iapConclusivo: ia.conclusivo,
      autoavaliacao: env.some(e => dia(e.enviada_em) === d) };
  });
  const metas = comps.map(c => AR.normalizar(c.meta)).filter(v => v != null);
  const eventos = [
    ...db.prepare("SELECT substr(finalizada_em, 1, 10) data, tipo FROM provas WHERE funcionario_id = ? AND status = 'finalizada' AND substr(finalizada_em, 1, 10) <= ?").all(fid, ate)
      .map(p => ({ data: p.data, tipo: p.tipo === 'diagnostica' ? 'diagnostico' : 'reavaliacao', rotulo: p.tipo === 'diagnostica' ? 'Avaliação diagnóstica' : 'Reavaliação' })),
    ...db.prepare("SELECT substr(t.inicio, 1, 10) data, t.titulo FROM treinamentos t JOIN treinamento_participantes p ON p.treinamento_id = t.id WHERE p.funcionario_id = ? AND t.status = 'realizado' AND p.presenca = 'presente' AND substr(t.inicio, 1, 10) <= ?").all(fid, ate)
      .map(t => ({ data: t.data, tipo: 'treinamento', rotulo: t.titulo })),
    ...db.prepare('SELECT substr(registrado_em, 1, 10) data FROM auto_feedbacks WHERE funcionario_id = ?').all(fid).map(x => ({ data: x.data, tipo: 'feedback', rotulo: 'Feedback registrado' })),
  ].sort((a, b) => a.data.localeCompare(b.data));
  const marcoZero = db.prepare("SELECT MIN(substr(finalizada_em, 1, 10)) d FROM provas WHERE funcionario_id = ? AND tipo = 'diagnostica' AND status = 'finalizada'").get(fid).d;
  const avisos = [];
  if (new Set(env.map(e => e.instrumento_id)).size > 1) avisos.push('O instrumento de autoavaliação mudou de versão entre os registros: a comparação da autopercepção tem comparabilidade limitada.');
  if (db.prepare('SELECT 1 FROM auto_feedbacks WHERE funcionario_id = ? AND metodologia_versao <> ?').get(fid, P.versao)) avisos.push(`Os pesos ou limites mudaram desde feedbacks anteriores (metodologia atual: v${P.versao}). Os pontos são recalculados com a metodologia atual.`);
  avisos.push('Datas sem avaliação não são preenchidas: cada ponto corresponde a um registro real.');
  return { pontos, meta: metas.length ? AR.r1(AR.media(metas)) : null, eventos, marcoZero, metodologia: `v${P.versao}${P.provisorio ? ' (preliminar)' : ''}`, avisos, retido };
}

// ---------- Feedback ----------
function previaFeedback(db, fid, competenciaId, { hoje = D.hoje() } = {}) {
  const e = espelho(db, fid, { visao: 'lideranca', hoje });
  if (!e.autoavaliacaoVisivel) throw erro(409, 'Conclua a observação estruturada da liderança antes de preparar o feedback comparativo (independência das avaliações).');
  const l = e.linhas.find(x => x.competencia_id === competenciaId);
  if (!l) throw erro(400, 'Competência não aplicável a este funcionário.');
  const P = parametros(db), prazo = D.somarDias(hoje, P.prazoAcompanhamentoDias);
  return { ...AR.feedback(l, { P, prazo, proximaAvaliacao: e.proximaAvaliacao, evidencias: l.evidencias }), prazo, proxima_avaliacao: e.proximaAvaliacao, rotulos: AR.PARTES, icpMedio: e.icpMedio, linha: l };
}
function registrarFeedback(db, fid, autor, corpo, { hoje = D.hoje() } = {}) {
  const pv = previaFeedback(db, fid, corpo.competencia_id, { hoje });
  const partes = { ...pv.partes };
  for (const k of Object.keys(AR.PARTES)) if (corpo.partes?.[k] != null) {
    const t = String(corpo.partes[k]).trim(); if (!t) throw erro(422, `Preencha "${AR.PARTES[k]}".`); if (t.length > 1500) throw erro(422, 'Texto muito longo (máx. 1500 caracteres por parte).'); partes[k] = t;
  }
  const prazo = corpo.prazo || pv.prazo;
  if (!D.valida(prazo) || prazo < hoje) throw erro(422, 'Prazo de acompanhamento inválido.');
  const acoes = (Array.isArray(corpo.acoes) ? corpo.acoes : String(partes.acoes).split(';')).map(s => String(s).trim().replace(/\.$/, '')).filter(Boolean).slice(0, 12);
  const f = funcionario(db, fid);
  return transacao(db, () => {
    const id = novoId(), ag = novoId();
    db.prepare("INSERT INTO agendamentos (id, funcionario_id, tipo, titulo, inicio, fim, referencia, motivo, criado_em) VALUES (?,?,'acompanhamento',?,?,?,?,?,?)")
      .run(ag, f.id, `Acompanhamento do feedback — ${pv.competencia}`, `${prazo}T${hhmm(mins(f.jornada_entrada) + 60)}`, `${prazo}T${hhmm(mins(f.jornada_entrada) + 90)}`, 'feedback:' + id, null, agora());
    db.prepare('INSERT INTO auto_feedbacks (id, funcionario_id, autor_id, competencia_id, tipo, partes, acoes, dados, prazo, proxima_avaliacao, metodologia_versao, agendamento_id, registrado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, fid, autor.id, corpo.competencia_id, pv.tipo, JSON.stringify(partes), JSON.stringify(acoes), JSON.stringify({ linha: { auto: pv.linha.auto?.valor ?? null, icp: pv.linha.icp?.valor ?? null, estado: pv.linha.icp?.estado, diferenca: pv.linha.diferenca, faixa: pv.linha.faixa }, icpMedio: pv.icpMedio }),
        prazo, corpo.proxima_avaliacao || pv.proxima_avaliacao || null, parametros(db).versao, ag, agora());
    return { id, tipo: pv.tipo, agendamento_id: ag, prazo };
  });
}
const mins = h => { const m = /^(\d\d):(\d\d)$/.exec(h || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : 540; };
const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
function cienciaFeedback(db, fid, id) {
  const fb = db.prepare('SELECT * FROM auto_feedbacks WHERE id = ? AND funcionario_id = ?').get(id, fid); if (!fb) throw erro(404, 'Feedback não encontrado.');
  if (fb.ciencia_em) return { id, ciencia_em: fb.ciencia_em };
  const t = agora(); db.prepare('UPDATE auto_feedbacks SET ciencia_em = ? WHERE id = ?').run(t, id); return { id, ciencia_em: t };
}

// Acompanhamento do plano: registro humano (nunca automático), com evidência.
function registrarAcompanhamento(db, fid, feedbackId, texto) {
  const fb = db.prepare('SELECT * FROM auto_feedbacks WHERE id = ? AND funcionario_id = ?').get(feedbackId, fid); if (!fb) throw erro(404, 'Feedback não encontrado.');
  const t = String(texto || '').trim(); if (t.length < 10) throw erro(422, 'Descreva o acompanhamento realizado (mínimo de 10 caracteres).');
  const ag = db.prepare('SELECT * FROM agendamentos WHERE id = ?').get(fb.agendamento_id);
  if (!ag) throw erro(404, 'Acompanhamento não encontrado.');
  if (ag.status === 'realizado') throw erro(409, 'Acompanhamento já registrado.');
  db.prepare("UPDATE agendamentos SET status = 'realizado', motivo = ? WHERE id = ?").run(t.slice(0, 600), ag.id);
  return { id: ag.id, status: 'realizado' };
}

// ---------- Reflexões ----------
function registrarReflexao(db, fid, c) {
  if (!CONT.MOMENTOS[c.momento]) throw erro(400, 'Momento de reflexão inválido.');
  const pergunta = String(c.pergunta || '').trim(), resposta = String(c.resposta || '').trim();
  if (!pergunta || pergunta.length > 300) throw erro(400, 'Pergunta inválida.');
  if (resposta.length < 3) throw erro(422, 'Escreva sua reflexão (algumas palavras bastam).');
  if (resposta.length > 600) throw erro(422, 'Reflexões são curtas: até 600 caracteres.');
  if (c.competencia_id && !db.prepare('SELECT 1 FROM competencias WHERE id = ?').get(c.competencia_id)) throw erro(400, 'Competência inválida.');
  const ref = c.referencia ? String(c.referencia).slice(0, 80) : null;
  if (ref && db.prepare('SELECT 1 FROM auto_reflexoes WHERE funcionario_id = ? AND momento = ? AND referencia = ?').get(fid, c.momento, ref)) throw erro(409, 'Você já registrou uma reflexão para este momento.');
  const id = novoId();
  db.prepare('INSERT INTO auto_reflexoes (id, funcionario_id, momento, referencia, competencia_id, pergunta, resposta, registrado_em) VALUES (?,?,?,?,?,?,?,?)').run(id, fid, c.momento, ref, c.competencia_id || null, pergunta, resposta, agora());
  return { id };
}

// ---------- Painel gerencial (sem ranking; grupos pequenos protegidos) ----------
function painel(db, { lojaIds = null, funcaoId = null, competenciaId = null, de = null, ate = null, hoje = D.hoje() } = {}) {
  const P = parametros(db);
  const fs = db.prepare(`SELECT f.id, f.nome, f.funcao_id, f.estabelecimento_id, fn.nome AS funcao FROM funcionarios f LEFT JOIN funcoes fn ON fn.id = f.funcao_id
    WHERE f.ativo = 1 ${lojaIds ? `AND f.estabelecimento_id IN (${lojaIds.map(() => '?').join(',')})` : ''} ${funcaoId ? 'AND f.funcao_id = ?' : ''} ORDER BY f.nome`).all(...(lojaIds || []), ...(funcaoId ? [funcaoId] : []));
  const pessoas = [], individuais = [], fortes = [];
  let comInicial = 0, comIcp = 0, aguardandoObs = 0;
  for (const f of fs) {
    const e = espelho(db, f.id, { visao: 'lideranca', hoje, filtros: { competencia_id: competenciaId, de, ate } });
    if (e.situacao.inicial) comInicial++;
    if (e.icpMedio != null) comIcp++;
    if (!e.autoavaliacaoVisivel) { aguardandoObs++; continue; }
    pessoas.push({ linhas: e.linhas, linhasIniciais: e.inicial });
    const nec = e.linhas.filter(l => l.faixa && l.faixa !== 'proxima').map(l => ({ competencia: l.competencia, tipo: l.tipo, faixa: l.faixa, rotulo: AR.TIPOS[l.tipo] }));
    if (nec.length) individuais.push({ funcionario_id: f.id, nome: f.nome, funcao: f.funcao, necessidades: nec });
    const pot = e.linhas.filter(l => l.tipo === 'abaixo').map(l => l.competencia);
    if (pot.length) fortes.push({ funcionario_id: f.id, nome: f.nome, competencias: pot });
  }
  const atual = AR.agregarGrupo(pessoas, P), inicial = AR.agregarGrupo(pessoas.map(p => ({ linhas: p.linhasIniciais })), P);
  const ids = fs.map(f => f.id), em = ids.map(() => '?').join(',') || "''";
  const periodo = [de || '0000-01-01', ate || '9999-12-31'];
  const coletivas = atual.competencias.filter(c => !c.protegido && c.acima / c.pessoas >= 0.4).map(c => ({ competencia: c.competencia, pessoas: c.pessoas, acima: c.acima }));
  return {
    parametros: { versao: P.versao, provisorio: P.provisorio, minimoGrupo: P.minimoGrupo },
    cobertura: { funcionarios: fs.length, comAutoavaliacaoInicial: comInicial, comCompetenciaDemonstrada: comIcp, comparaveis: atual.pessoas, aguardandoObservacaoLideranca: aguardandoObs },
    competencias: atual.competencias, iapGrupo: atual.iapGrupo, grupoProtegido: atual.protegido,
    evolucaoAutoconhecimento: !atual.protegido && !inicial.protegido && atual.iapGrupo != null && inicial.iapGrupo != null ? { inicial: inicial.iapGrupo, atual: atual.iapGrupo } : null,
    necessidadesColetivas: coletivas, necessidadesIndividuais: individuais, potencialPoucoReconhecido: fortes,
    feedbacks: ids.length ? db.prepare(`SELECT COUNT(*) n FROM auto_feedbacks WHERE funcionario_id IN (${em}) AND substr(registrado_em, 1, 10) BETWEEN ? AND ?`).get(...ids, ...periodo).n : 0,
    planosAtivos: ids.length ? db.prepare(`SELECT COUNT(*) n FROM planos WHERE funcionario_id IN (${em}) AND status = 'ativo'`).get(...ids).n : 0,
    reavaliacoesProgramadas: ids.length ? db.prepare(`SELECT COUNT(*) n FROM planos WHERE funcionario_id IN (${em}) AND status = 'ativo' AND reavaliar_em >= ?`).get(...ids, hoje).n
      + db.prepare(`SELECT COUNT(*) n FROM provas WHERE funcionario_id IN (${em}) AND tipo <> 'diagnostica' AND status IN ('agendada','disponivel')`).get(...ids).n : 0,
    evidencias: ids.length ? db.prepare(`SELECT (SELECT COUNT(*) FROM provas WHERE funcionario_id IN (${em}) AND status = 'finalizada' AND substr(finalizada_em, 1, 10) BETWEEN ? AND ?) + (SELECT COUNT(*) FROM avaliacoes_observadas WHERE funcionario_id IN (${em}) AND status = 'concluida' AND substr(concluida_em, 1, 10) BETWEEN ? AND ?) n`).get(...ids, ...periodo, ...ids, ...periodo).n : 0,
    aviso: 'Sem ranking: pessoas em ordem alfabética, sem notas de divergência individuais. Agregados só com grupos de pelo menos ' + P.minimoGrupo + ' pessoas.',
  };
}

// ---------- Conteúdo pedagógico preliminar (§16) — rascunho, sujeito à aprovação ----------
function garantirUnidade(db) {
  if (obterConfig(db, 'acad_autoconhecimento_v1', null)) return;
  const esc = db.prepare("SELECT id FROM acad_escolas WHERE codigo = 'cultura'").get(); if (!esc) return;
  const U = CONT.UNIDADE, t = agora(), autor = 'Metodologia Mundial de Autoconhecimento (preliminar)';
  const no = (d, origem = 'manual') => {
    const id = novoId();
    db.prepare(`INSERT INTO acad_nos (id, escola_id, pai_id, nivel, titulo, descricao, objetivos, prerequisitos, carga_min, criterios, funcoes, competencias, obrigatoria_para, modelo, ordem, status, origem, autor, criado_em, atualizado_em)
      VALUES (?,?,?,?,?,?,?,'[]',?,?,'[]',?,'[]',0,?, 'rascunho', ?,?,?,?)`).run(id, esc.id, d.pai || null, d.nivel, d.titulo, d.descricao || null, d.objetivos || null, d.carga || null, d.criterios || null, JSON.stringify(d.competencias || []), d.ordem || 0, origem, autor, t, t);
    db.prepare('INSERT INTO acad_no_versoes (no_id, versao, evento, snapshot, quando, usuario_id) VALUES (?,?,?,?,?,?)').run(id, 1, 'criacao', JSON.stringify(db.prepare('SELECT * FROM acad_nos WHERE id = ?').get(id)), t, null);
    return id;
  };
  const conteudo = (titulo, tipo, corpo, minutos) => { const id = novoId(); db.prepare("INSERT INTO conteudos (id, modulo, titulo, tipo, corpo, minutos, status, autor, criado_em, atualizado_em) VALUES (?, 'cultura', ?, ?, ?, ?, 'rascunho', ?, ?, ?)").run(id, titulo, tipo, corpo, minutos, autor, t, t); return id; };
  const vincular = (noId, ref, ordem) => db.prepare("INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?,'conteudo',?,?,?)").run(novoId(), noId, ref, ordem, t);
  transacao(db, () => {
    const trilha = no({ nivel: 'trilha', titulo: 'Formação universal (preliminar)', descricao: 'Conteúdos para todas as funções. Em rascunho até a aprovação pedagógica.', ordem: 0 });
    const curso = no({ nivel: 'curso', pai: trilha, titulo: U.curso, descricao: U.descricao, objetivos: U.objetivos, carga: 120, ordem: 1 });
    const mod = no({ nivel: 'modulo', pai: curso, titulo: 'Conhecer-se para evoluir', ordem: 1 });
    U.aulas.forEach(([titulo, texto], i) => {
      const aula = no({ nivel: 'aula', pai: mod, titulo, carga: 10, ordem: i + 1, descricao: `Reflexão sugerida: ${CONT.PERGUNTAS_REFLEXAO[i % CONT.PERGUNTAS_REFLEXAO.length]}` });
      vincular(aula, conteudo(titulo, 'texto', texto, 10), 1);
    });
    const ativ = no({ nivel: 'modulo', pai: curso, titulo: 'Estudos de caso e exercícios', ordem: 2 });
    [...U.estudosCaso.map(x => [...x, 'estudo_caso']), ...U.exercicios.map(x => [...x, 'exercicio'])].forEach(([titulo, texto, tipo], i) => {
      const aula = no({ nivel: 'aula', pai: ativ, titulo, carga: 15, ordem: i + 1 });
      vincular(aula, conteudo(titulo, tipo, texto, 15), 1);
    });
  });
  gravarConfig(db, 'acad_autoconhecimento_v1', { em: t });
}

module.exports = { parametros, salvarParametros, codigos, aplicaveis, garantirInstrumento, instrumentoAprovado, instrumentos, aprovarInstrumento, situacao, questionario,
  salvarAutoavaliacao, exigirParaProva, registrarAcompanhamento, evidencias, espelho, historico, previaFeedback, registrarFeedback, cienciaFeedback, registrarReflexao, painel, garantirUnidade, reautoavaliacao, independenciaOk };
