'use strict';
// Mundial Evolution — acesso ao banco: parâmetros versionados, temporadas, elegibilidade, participantes, pontos e conquistas.
const { agora, novoId, json, transacao } = require('../db');
const { erro } = require('../http');
const D = require('../util/datas');
const R = require('./evolution_regras');
const CR = require('./competencias_regras');
const H = require('./historico');

// ---------- Parâmetros (versionados; nunca alterados) ----------
function parametros(db) {
  const v = db.prepare('SELECT versao, parametros, criado_em, justificativa FROM ev_parametros ORDER BY versao DESC LIMIT 1').get();
  return v ? { versao: v.versao, ...R.mesclar(json(v.parametros, {})), vigenteDesde: v.criado_em, justificativa: v.justificativa } : { versao: 0, ...R.mesclar({}), vigenteDesde: null, justificativa: 'Parâmetros provisórios padrão' };
}
function salvarParametros(db, novos, { justificativa, usuarioId }) {
  if (!String(justificativa || '').trim()) throw erro(400, 'Informe a justificativa da alteração dos parâmetros.');
  const atual = parametros(db), p = R.mesclar({ ...atual, ...novos });
  delete p.versao; delete p.vigenteDesde; delete p.justificativa;
  const e = R.validarParametros(p); if (e.length) throw erro(400, e.join(' '));
  const versao = atual.versao + 1;
  db.prepare('INSERT INTO ev_parametros (versao, parametros, justificativa, criado_por, criado_em) VALUES (?,?,?,?,?)').run(versao, JSON.stringify(p), justificativa, usuarioId || null, agora());
  return { versao };
}
const historicoParametros = db => db.prepare('SELECT versao, justificativa, criado_por, criado_em, parametros FROM ev_parametros ORDER BY versao DESC').all().map(v => ({ ...v, parametros: json(v.parametros, {}) }));

// ---------- Temporadas ----------
const temporadas = db => db.prepare('SELECT id, nome, inicio, fim, status, parametros_versao, encerrada_em FROM ev_temporadas ORDER BY inicio DESC').all();
function temporada(db, id, hoje = D.hoje()) {
  const t = id ? db.prepare('SELECT * FROM ev_temporadas WHERE id = ?').get(id)
    : db.prepare("SELECT * FROM ev_temporadas WHERE status = 'aberta' AND inicio <= ? ORDER BY inicio DESC LIMIT 1").get(hoje) || db.prepare('SELECT * FROM ev_temporadas ORDER BY inicio DESC LIMIT 1').get();
  if (id && !t) throw erro(404, 'Temporada não encontrada.');
  return t || null;
}
function criarTemporada(db, { nome, inicio, fim }) {
  if (!String(nome || '').trim() || !D.valida(inicio) || !D.valida(fim) || inicio > fim) throw erro(400, 'Nome e período válidos são obrigatórios.');
  const sobrepoe = db.prepare("SELECT nome FROM ev_temporadas WHERE status <> 'encerrada' AND inicio <= ? AND fim >= ?").get(fim, inicio);
  if (sobrepoe) throw erro(409, `Período sobrepõe a temporada "${sobrepoe.nome}".`);
  const id = novoId();
  db.prepare("INSERT INTO ev_temporadas (id, nome, inicio, fim, status) VALUES (?,?,?,?, 'aberta')").run(id, nome.trim(), inicio, fim);
  return { id };
}
// Encerrar congela o resultado (snapshot) e a versão dos parâmetros: mudanças posteriores não alteram temporadas encerradas.
function encerrarTemporada(db, id, usuarioId) {
  const t = temporada(db, id);
  if (t.status === 'encerrada') throw erro(409, 'Temporada já encerrada.');
  const res = calcular(db, { temporadaId: id, lojas: null });
  transacao(db, () => {
    registrarConquistas(db, res);
    db.prepare("UPDATE ev_temporadas SET status = 'encerrada', parametros_versao = ?, resultado = ?, encerrada_em = ?, encerrada_por = ? WHERE id = ?").run(res.parametros.versao, JSON.stringify(resumoCongelado(res)), agora(), usuarioId || null, id);
  });
  return { ok: true };
}
const resumoCongelado = res => ({ calculadoEm: res.calculadoEm, parametrosVersao: res.parametros.versao, lojas: res.lojas.map(l => ({ id: l.id, nome: l.nome, cor: l.cor, idx: { ...l.idx, porFuncao: undefined }, missoes: l.missoes, pontos: l.pontos })), reconhecimentos: res.reconhecimentos, missaoMundial: res.missaoMundial });
// Registro estável do resultado de uma loja (fechamento mensal): denominadores, indicadores, pesos, cobertura e exclusões.
const resultadoLoja = (l, P) => ({ iem: l.idx.iem, status: l.idx.status, faixa: l.idx.faixa, confiabilidade: l.idx.confiabilidade, participantes: l.idx.participantes, elegiveis: l.idx.elegiveis,
  excluidos: l.idx.excluidos, avaliacoes: l.idx.avaliacoes, transferidos: l.idx.transferidos, desligadosNoPeriodo: l.idx.desligadosNoPeriodo, coberturaMedia: l.idx.coberturaMedia,
  pesosDisponiveis: l.idx.pesosDisponiveis, pesos: P.pesos, indicadores: l.idx.indicadores, padronizado: l.idx.padronizado || null,
  porFuncao: Object.fromEntries(Object.entries(l.idx.porFuncao || {}).map(([f, v]) => [f, { n: v.n, indice: v.indice }])) });

// ---------- Elegibilidade (histórico somente de inclusão; sem efeito retroativo) ----------
function registrarElegibilidade(db, c, usuarioId, hoje = D.hoje()) {
  if (!['funcao', 'funcionario'].includes(c.alvo_tipo) || !c.alvo_id) throw erro(400, 'Informe a função ou o funcionário.');
  if (!String(c.justificativa || '').trim()) throw erro(400, 'A justificativa da inclusão ou exclusão é obrigatória.');
  const inicio = c.inicio || hoje;
  if (!D.valida(inicio)) throw erro(400, 'Data de início inválida.');
  // Proibido retroagir: impede excluir alguém de um período já transcorrido para alterar resultados.
  if (inicio < hoje) throw erro(409, 'Alterações de elegibilidade não podem ter efeito retroativo. Use a data de hoje ou futura.');
  if (c.fim && (!D.valida(c.fim) || c.fim < inicio)) throw erro(400, 'Data de encerramento inválida.');
  let est = null, funcao = null;
  if (c.alvo_tipo === 'funcionario') { const f = db.prepare('SELECT estabelecimento_id, funcao_id FROM funcionarios WHERE id = ?').get(c.alvo_id); if (!f) throw erro(404, 'Funcionário não encontrado.'); est = f.estabelecimento_id; funcao = f.funcao_id; }
  else { if (!db.prepare('SELECT 1 FROM funcoes WHERE id = ?').get(c.alvo_id)) throw erro(404, 'Função não encontrada.'); funcao = c.alvo_id; }
  const id = novoId();
  db.prepare('INSERT INTO ev_elegibilidade (id, alvo_tipo, alvo_id, participa, inicio, fim, estabelecimento_id, funcao_id, justificativa, responsavel_id, registrado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, c.alvo_tipo, c.alvo_id, c.participa ? 1 : 0, inicio, c.fim || null, est, funcao, c.justificativa.trim(), usuarioId || null, agora());
  return { id };
}
function vigente(regs, data) { return regs.filter(r => r.inicio <= data && (!r.fim || r.fim >= data)).sort((a, b) => b.inicio.localeCompare(a.inicio) || b.registrado_em.localeCompare(a.registrado_em))[0]; }
// Regra: registro individual vigente > registro da função vigente > parâmetro padrão por nome de função. Múltiplas funções: elegível se
// qualquer uma for elegível — e a pessoa conta UMA vez (o participante é o funcionário, não a função).
function elegibilidade(f, funcoesDele, regsEleg, P, data) {
  const ind = vigente(regsEleg.filter(r => r.alvo_tipo === 'funcionario' && r.alvo_id === f.id), data);
  if (ind) return { elegivel: !!ind.participa, origem: 'individual', motivo: ind.participa ? null : `Excluído individualmente: ${ind.justificativa}` };
  for (const fu of funcoesDele) {
    const rf = vigente(regsEleg.filter(r => r.alvo_tipo === 'funcao' && r.alvo_id === fu.id), data);
    if (rf ? rf.participa : P.funcoesElegiveis.includes(fu.nome)) return { elegivel: true, origem: rf ? 'funcao' : 'padrao', motivo: null };
  }
  return { elegivel: false, origem: 'padrao', motivo: 'Função não participa da competição entre lojas (participa do desenvolvimento individual)' };
}

// ---------- Participantes ----------
function lojasVisiveis(db, ids) {
  const todas = db.prepare('SELECT id, nome, cor, ordem FROM estabelecimentos WHERE ativo = 1 ORDER BY ordem, nome').all();
  return ids ? todas.filter(l => ids.includes(l.id)) : todas;
}
// Dias efetivamente disponíveis no período (até hoje): desconta férias e afastamentos/licenças/atestados — ninguém é penalizado por eles.
// Com lotação (histórico): só contam os dias de vínculo ativo — admissão, desligamento e readmissão respeitados.
function participacao(db, f, ini, fim, lot = null) {
  const a = lot ? (lot.primeiroDiaAtivo > ini ? lot.primeiroDiaAtivo : ini) : f.admissao && f.admissao > ini ? f.admissao : ini;
  const b = lot ? (lot.ultimoDiaAtivo < fim ? lot.ultimoDiaAtivo : fim) : fim;
  if (a > b) return { fracao: 0, dias: 0, total: D.diasEntre(ini, fim) + 1 };
  const total = D.diasEntre(ini, fim) + 1;
  const fora = new Set();
  if (lot) for (let d = a; d <= b; d = D.somarDias(d, 1)) if (!lot.ativoEm(d)) fora.add(d);
  const janela = D.diasEntre(a, b) + 1;
  const marcar = (i, n) => { for (let d = i, k = 0; k < n; k++, d = D.somarDias(d, 1)) if (d >= a && d <= b) fora.add(d); };
  for (const fe of db.prepare("SELECT inicio, dias FROM ferias WHERE funcionario_id = ? AND status <> 'cancelada'").all(f.id)) marcar(fe.inicio, fe.dias);
  for (const au of db.prepare("SELECT inicio, fim FROM ausencias WHERE funcionario_id = ? AND tipo IN ('licenca','afastamento','atestado')").all(f.id)) marcar(au.inicio, D.diasEntre(au.inicio, au.fim) + 1);
  const dias = Math.max(0, janela - fora.size);
  return { fracao: total ? dias / total : 0, dias, total, ausente: fora.size };
}
// Participantes por LOTAÇÃO HISTÓRICA: cada pessoa conta uma única vez no período, na loja onde passou mais dias ativos
// (transferência no meio da temporada não duplica), com a função vigente no último dia ativo. Desligados entram nos períodos em que
// estiveram ativos (resultados preservados), com os dados até o último dia de vínculo.
function montarParticipantes(db, t, lojaIds, P, hoje = D.hoje()) {
  const ref = t ? (t.fim < hoje ? t.fim : hoje) : hoje, ini = t ? t.inicio : D.somarMeses(hoje, -3);
  const lojas = lojasVisiveis(db, lojaIds), idsLojas = new Set(lojas.map(l => l.id));
  const historicos = H.carregarTodos(db);
  const funcoes = db.prepare('SELECT * FROM funcoes').all(), fnome = id => funcoes.find(x => x.id === id);
  const extras = db.prepare('SELECT * FROM funcionario_funcoes').all();
  const regsEleg = db.prepare('SELECT * FROM ev_elegibilidade').all();
  const comps = db.prepare('SELECT c.*, s.nome AS segmento FROM competencias c JOIN segmentos s ON s.id = c.segmento_id').all();
  const dados = { requisitos: db.prepare('SELECT * FROM requisitos').all(), individuais: db.prepare('SELECT * FROM requisitos_individuais').all(), registros: db.prepare('SELECT * FROM niveis_demonstrados').all(), competencias: comps };
  const segDe = id => comps.find(c => c.id === id)?.segmento;
  const out = [];
  const pessoas = [];
  for (const f0 of db.prepare('SELECT * FROM funcionarios ORDER BY nome').all()) {
    const ev = historicos[f0.id] || [], lot = H.lotacaoPeriodo(H.segmentos(ev, f0), ini, ref);
    if (!lot || !idsLojas.has(lot.estabelecimento_id)) continue;
    pessoas.push({ f: { ...f0, estabelecimento_id: lot.estabelecimento_id, funcao_id: lot.funcao_id || f0.funcao_id, admissao: H.entradaVigente(ev, f0, lot.ultimoDiaAtivo) }, lot });
  }
  for (const loja of lojas) for (const { f, lot } of pessoas.filter(x => x.f.estabelecimento_id === loja.id)) {
    const refP = lot.ultimoDiaAtivo < ref ? lot.ultimoDiaAtivo : ref;   // dados até o último dia de vínculo no período
    const funcoesDele = [fnome(f.funcao_id), ...extras.filter(x => x.funcionario_id === f.id).map(x => fnome(x.funcao_id))].filter(Boolean);
    const el = elegibilidade(f, funcoesDele, regsEleg, P, refP);
    const comp = CR.analisarIndividual(f, { ...dados, requisitos: dados.requisitos.filter(r => funcoesDele.some(fu => fu.id === r.funcao_id)).map(r => ({ ...r, funcao_id: f.funcao_id })) });
    comp.itens = comp.itens.map(i => ({ ...i, segmento: segDe(i.competencia_id) }));
    const provas = db.prepare("SELECT id, tipo, modulo, status, nota, pendente_revisao, substr(finalizada_em, 1, 10) AS data FROM provas WHERE funcionario_id = ? AND status = 'finalizada' AND substr(finalizada_em, 1, 10) <= ?").all(f.id, refP);
    const pratica = db.prepare("SELECT itens FROM avaliacoes_observadas WHERE funcionario_id = ? AND tipo = 'pratica' AND status = 'concluida' AND substr(concluida_em, 1, 10) <= ? ORDER BY concluida_em DESC LIMIT 1").get(f.id, refP);
    const praticasNoPeriodo = db.prepare("SELECT COUNT(*) n FROM avaliacoes_observadas WHERE funcionario_id = ? AND status = 'concluida' AND substr(concluida_em, 1, 10) BETWEEN ? AND ?").get(f.id, ini, refP).n;
    const pctPratica = pratica ? (() => { const its = json(pratica.itens, []).filter(i => i.resultado && i.resultado !== 'nao_observado'); return its.length ? 100 * its.reduce((a, i) => a + (i.resultado === 'atende' ? 1 : i.resultado === 'parcial' ? 0.5 : 0), 0) / its.length : null; })() : null;
    // Planos: devidos = reavaliação prevista dentro do período; no prazo = reavaliação finalizada até a data prevista.
    // Prazo que caiu durante férias/afastamento sai do denominador (não penaliza).
    let noPrazo = 0, devidos = 0, atrasados = 0;
    for (const pl of db.prepare("SELECT id, reavaliar_em FROM planos WHERE funcionario_id = ? AND reavaliar_em IS NOT NULL AND reavaliar_em BETWEEN ? AND ?").all(f.id, ini, refP)) {
      if (participacao(db, f, pl.reavaliar_em, pl.reavaliar_em, lot).dias === 0) continue;
      devidos++;
      const feita = db.prepare("SELECT 1 FROM provas WHERE plano_origem_id = ? AND status = 'finalizada' AND substr(finalizada_em, 1, 10) <= ?").get(pl.id, pl.reavaliar_em);
      if (feita) noPrazo++; else atrasados++;
    }
    const colaboracoes = db.prepare("SELECT COUNT(*) n FROM ev_colaboracoes WHERE mentor_id = ? AND validado_em IS NOT NULL AND data BETWEEN ? AND ?").get(f.id, ini, refP).n;
    const p = {
      id: f.id, nome: f.nome, estabelecimento_id: loja.id, funcao: fnome(f.funcao_id)?.nome || '—', funcoes: funcoesDele.map(x => x.nome),
      elegivel: el.elegivel, origemElegibilidade: el.origem, motivoInelegivel: el.motivo,
      integracao: !!(f.admissao && D.diasEntre(f.admissao, refP) < P.diasIntegracao),
      participacao: participacao(db, f, ini, ref, lot).fracao,
      lotacao: { diasPorLoja: lot.diasPorLoja, transferido: lot.transferido, desligadoNoPeriodo: !lot.ativoNoFim, ultimoDiaAtivo: lot.ultimoDiaAtivo },
      pratica: pctPratica, provas, planos: { noPrazo, devidos, atrasados }, competencias: comp, colaboracoes,
      provasNoPeriodo: provas.filter(x => x.data >= ini).length,
      avaliacoesNoPeriodo: provas.filter(x => x.data >= ini).length + praticasNoPeriodo,
      certificados: db.prepare("SELECT COUNT(*) n FROM certificados WHERE funcionario_id = ? AND status = 'emitido'").get(f.id).n,
      segmentos: [...new Set(comp.itens.map(i => i.segmento).filter(Boolean))],
    };
    p.indicadores = R.indicadoresParticipante(p, P);
    out.push(p);
  }
  return { lojas, participantes: out, inicio: ini, referencia: ref };
}

// ---------- Cálculo consolidado ----------
function calcular(db, { temporadaId = null, lojas: lojaIds = null, hoje = D.hoje(), periodo = null } = {}) {
  // periodo: cálculo de um intervalo livre (fechamento mensal), sem temporada.
  const t = periodo ? { id: null, nome: periodo.nome || `${periodo.inicio} a ${periodo.fim}`, inicio: periodo.inicio, fim: periodo.fim, status: 'periodo' } : temporada(db, temporadaId, hoje);
  // Temporada encerrada: devolve o resultado congelado (mudanças posteriores de parâmetros ou dados não o alteram).
  if (t && t.status === 'encerrada' && t.resultado) {
    const snap = json(t.resultado, {}), P = versaoParametros(db, snap.parametrosVersao);
    return { temporada: t, congelado: true, parametros: { versao: P.versao, provisorio: P.provisorio, marcoZeroConcluido: P.marcoZeroConcluido, pesos: P.pesos }, periodo: { inicio: t.inicio, referencia: t.fim },
      calculadoEm: snap.calculadoEm, lojas: (snap.lojas || []).filter(l => !lojaIds || lojaIds.includes(l.id)), participantes: [], missaoMundial: snap.missaoMundial, reconhecimentos: snap.reconhecimentos, P };
  }
  const P = parametros(db);
  const { lojas, participantes, inicio, referencia } = montarParticipantes(db, t, lojaIds, P, hoje);
  const todas = lojasVisiveis(db, null);
  // Mentoria recebida: conta para a loja em que o aprendiz estava lotado na data da colaboração.
  const lojaNaData = lojaEmFn(db);
  const colabsEntre = db.prepare("SELECT aprendiz_id, data FROM ev_colaboracoes WHERE entre_lojas = 1 AND validado_em IS NOT NULL AND aprendiz_id IS NOT NULL AND data BETWEEN ? AND ?").all(inicio, referencia);
  const mentoriasRecebidas = id => colabsEntre.filter(c => lojaNaData(c.aprendiz_id, c.data) === id).length;
  const resLojas = lojas.map(l => {
    const ps = participantes.filter(p => p.estabelecimento_id === l.id);
    const idx = R.indiceLoja(ps, P);
    idx.avaliacoes = ps.reduce((a, p) => a + (p.avaliacoesNoPeriodo || 0), 0);
    idx.avaliacoesAcumuladas = ps.reduce((a, p) => a + (p.provas || []).length, 0) + ps.filter(p => p.pratica != null).length;
    idx.transferidos = ps.filter(p => p.lotacao?.transferido).length;
    idx.desligadosNoPeriodo = ps.filter(p => p.lotacao?.desligadoNoPeriodo).length;
    const missoes = R.missoesLoja(ps, idx, P);
    const pts = db.prepare('SELECT COALESCE(SUM(pontos), 0) total, COALESCE(SUM(CASE WHEN funcionario_id IS NULL THEN pontos END), 0) coletivos FROM ev_pontos WHERE estabelecimento_id = ? AND ' + (periodo ? 'data BETWEEN ? AND ?' : '(temporada_id IS ? OR ? IS NULL)')).get(l.id, ...(periodo ? [periodo.inicio, periodo.fim] : [t?.id || null, t?.id || null]));
    const individuais = pts.total - pts.coletivos;
    return { id: l.id, nome: l.nome, cor: l.cor, idx, missoes, mentoriasEntreLojas: mentoriasRecebidas(l.id),
      // Pontos: exibidos em valor absoluto E por participante elegível — nunca usados para classificar lojas.
      pontos: { individuais, coletivos: pts.coletivos, porParticipante: idx.elegiveis ? Math.round(individuais / idx.elegiveis) : null },
      conquistas: db.prepare("SELECT tipo, codigo, desbloqueada_em FROM ev_conquistas WHERE estabelecimento_id = ? AND funcionario_id IS NULL AND (temporada_id IS ? OR ? IS NULL) ORDER BY desbloqueada_em DESC").all(l.id, t?.id || null, t?.id || null) };
  });
  // Missão Mundial e reconhecimentos sempre consideram todas as lojas (dados coletivos, sem pessoas).
  let completas = resLojas;
  if (lojaIds && lojaIds.length < todas.length) {
    completas = calcular(db, { temporadaId, lojas: null, hoje, periodo }).lojas;
    for (const l of resLojas) l.idx.padronizado = completas.find(c => c.id === l.id)?.idx.padronizado || null;
  } else {
    // Auditoria de metodologia: índice padronizado pela composição de funções comum às lojas comparadas.
    const pad = R.padronizarPorFuncao(resLojas, P);
    for (const l of resLojas) l.idx.padronizado = pad[l.id];
  }
  return { temporada: t, parametros: { versao: P.versao, provisorio: P.provisorio, marcoZeroConcluido: P.marcoZeroConcluido, pesos: P.pesos }, periodo: { inicio, referencia },
    calculadoEm: agora(), lojas: resLojas, participantes, missaoMundial: R.missaoMundial(completas, P), reconhecimentos: R.reconhecimentos(completas, P), P };
}
function versaoParametros(db, versao) {
  const v = db.prepare('SELECT parametros FROM ev_parametros WHERE versao = ?').get(versao);
  return { versao, ...R.mesclar(json(v?.parametros, {})) };
}

// Loja de lotação de um funcionário numa data (histórico), com cache dos segmentos.
function lojaEmFn(db) {
  const hist = H.carregarTodos(db), cache = {};
  return (fid, data) => {
    if (!cache[fid]) { const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(fid); cache[fid] = f ? { f, segs: H.segmentos(hist[fid] || [], f) } : null; }
    const c = cache[fid]; if (!c) return null;
    const s = H.lotacaoEm(c.segs, data);
    return s?.estabelecimento_id || c.f.estabelecimento_id;
  };
}

// ---------- Pontos (lançamentos idempotentes) ----------
function lancar(db, l) {
  const r = db.prepare('INSERT INTO ev_pontos (id, funcionario_id, estabelecimento_id, temporada_id, origem, atividade, regra, pontos, data, evidencia, validado_por, chave, corrige_id, justificativa, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(chave) DO NOTHING')
    .run(novoId(), l.funcionario_id || null, l.estabelecimento_id, l.temporada_id || null, l.origem, l.atividade, l.regra, l.pontos, l.data, l.evidencia, l.validado_por || null, l.chave, l.corrige_id || null, l.justificativa || null, agora());
  return r.changes > 0;
}
const temporadaDe = (db, data) => db.prepare('SELECT id, status FROM ev_temporadas WHERE inicio <= ? AND fim >= ? ORDER BY inicio DESC LIMIT 1').get(data, data) || null;
// Deriva os pontos das evidências do sistema. Cada conquista tem chave única: repetir provas fáceis ou reprocessar não duplica pontos.
function sincronizarPontos(db, hoje = D.hoje()) {
  const P = parametros(db), pt = P.pontos;
  let novos = 0;
  // Eventos datados em temporada ENCERRADA não geram pontos depois do encerramento (sem efeito retroativo).
  // Loja do lançamento = lotação do funcionário NA DATA do evento (transferências não levam pontos passados para a nova loja).
  const lojaEm = lojaEmFn(db);
  const L = (o) => { const t = o.temporada_id; if (t && t.status === 'encerrada') return; const est = o.funcionario_id ? lojaEm(o.funcionario_id, o.data) || o.estabelecimento_id : o.estabelecimento_id; if (lancar(db, { ...o, estabelecimento_id: est, temporada_id: t?.id ?? t ?? null })) novos++; };
  transacao(db, () => {
    for (const c of db.prepare("SELECT c.numero, c.funcionario_id, c.titulo, substr(c.emitido_em, 1, 10) data, f.estabelecimento_id FROM certificados c JOIN funcionarios f ON f.id = c.funcionario_id WHERE c.status = 'emitido'").all())
      L({ funcionario_id: c.funcionario_id, estabelecimento_id: c.estabelecimento_id, temporada_id: temporadaDe(db, c.data), origem: 'certificados', atividade: c.titulo, regra: 'certificacao', pontos: pt.certificacao, data: c.data, evidencia: `Certificado ${c.numero}`, chave: `cert:${c.numero}` });
    const provas = db.prepare("SELECT p.id, p.funcionario_id, p.modulo, p.tipo, p.nota, substr(p.finalizada_em, 1, 10) data, f.estabelecimento_id FROM provas p JOIN funcionarios f ON f.id = p.funcionario_id WHERE p.status = 'finalizada' AND p.pendente_revisao = 0 ORDER BY p.finalizada_em").all();
    for (const p of provas) {
      const tid = temporadaDe(db, p.data);
      L({ funcionario_id: p.funcionario_id, estabelecimento_id: p.estabelecimento_id, temporada_id: tid, origem: 'academia', atividade: `Módulo ${p.modulo}`, regra: 'modulo', pontos: pt.modulo, data: p.data, evidencia: `Prova ${p.id.slice(0, 8)}`, chave: `modulo:${p.funcionario_id}:${p.modulo}` });
      if (p.nota >= P.metaConhecimento) L({ funcionario_id: p.funcionario_id, estabelecimento_id: p.estabelecimento_id, temporada_id: tid, origem: 'academia', atividade: `Meta de conhecimento — ${p.modulo}`, regra: 'meta_conhecimento', pontos: pt.meta_conhecimento, data: p.data, evidencia: `Prova ${p.id.slice(0, 8)} (nota ${p.nota})`, chave: `meta:${p.funcionario_id}:${p.modulo}:${tid?.id || '-'}` });
      const marco = provas.find(x => x.funcionario_id === p.funcionario_id && x.modulo === p.modulo && x.tipo === 'diagnostica');
      if (marco && marco.id !== p.id && marco.data <= p.data && R.evolucaoModulo(marco.nota, p.nota, P).ganho >= 30)
        L({ funcionario_id: p.funcionario_id, estabelecimento_id: p.estabelecimento_id, temporada_id: tid, origem: 'academia', atividade: `Evolução validada — ${p.modulo}`, regra: 'evolucao', pontos: pt.evolucao, data: p.data, evidencia: `Marco Zero ${marco.nota} → ${p.nota}`, chave: `evol:${p.funcionario_id}:${p.modulo}:${tid?.id || '-'}` });
    }
    for (const pl of db.prepare("SELECT pl.id, pl.funcionario_id, pl.reavaliar_em, f.estabelecimento_id, (SELECT substr(MIN(finalizada_em), 1, 10) FROM provas WHERE plano_origem_id = pl.id AND status = 'finalizada') feita FROM planos pl JOIN funcionarios f ON f.id = pl.funcionario_id WHERE pl.reavaliar_em IS NOT NULL").all())
      if (pl.feita && pl.feita <= pl.reavaliar_em) L({ funcionario_id: pl.funcionario_id, estabelecimento_id: pl.estabelecimento_id, temporada_id: temporadaDe(db, pl.feita), origem: 'academia', atividade: 'Plano de estudo concluído no prazo', regra: 'plano_prazo', pontos: pt.plano_prazo, data: pl.feita, evidencia: `Plano ${pl.id.slice(0, 8)}`, chave: `plano:${pl.id}` });
    for (const n of db.prepare("SELECT n.id, n.funcionario_id, n.competencia_id, substr(n.registrado_em, 1, 10) data, n.evidencia, f.estabelecimento_id FROM niveis_demonstrados n JOIN funcionarios f ON f.id = n.funcionario_id WHERE n.estado = 'avaliado' AND n.fonte = 'pratica' AND (n.autonomo = 1 OR n.nivel >= 3) AND n.evidencia IS NOT NULL").all())
      L({ funcionario_id: n.funcionario_id, estabelecimento_id: n.estabelecimento_id, temporada_id: temporadaDe(db, n.data), origem: 'competencias', atividade: 'Nova competência prática demonstrada', regra: 'competencia_pratica', pontos: pt.competencia_pratica, data: n.data, evidencia: n.evidencia, chave: `comp:${n.funcionario_id}:${n.competencia_id}` });
    for (const c of db.prepare("SELECT c.*, f.estabelecimento_id FROM ev_colaboracoes c JOIN funcionarios f ON f.id = c.mentor_id WHERE c.validado_em IS NOT NULL").all())
      L({ funcionario_id: c.mentor_id, estabelecimento_id: c.estabelecimento_id, temporada_id: temporadaDe(db, c.data), origem: 'colaboracao', atividade: c.descricao, regra: 'mentoria', pontos: pt.mentoria, data: c.data, evidencia: `Colaboração ${c.id.slice(0, 8)} validada`, validado_por: c.validado_por, chave: `colab:${c.id}` });
  });
  // Desafios coletivos da temporada aberta: pontos da LOJA (sem funcionário), um por missão concluída.
  const t = temporada(db, null, hoje);
  if (t && t.status !== 'encerrada') {
    const res = calcular(db, { temporadaId: t.id, hoje });
    transacao(db, () => {
      for (const l of res.lojas) for (const m of l.missoes.filter(m => m.concluida))
        L({ funcionario_id: null, estabelecimento_id: l.id, temporada_id: t.id, origem: 'missoes', atividade: `Missão ${m.nome}`, regra: 'desafio_coletivo', pontos: pt.desafio_coletivo, data: hoje, evidencia: `${m.numerador}/${m.denominador} (meta ${m.meta}${m.unidade === '%' ? '%' : ''})`, chave: `missao:${m.codigo}:${l.id}:${t.id}` });
      registrarConquistas(db, res);
    });
  }
  return { novos };
}
function registrarConquistas(db, res) {
  const tid = res.temporada?.id || null, ins = db.prepare('INSERT INTO ev_conquistas (id, tipo, codigo, funcionario_id, estabelecimento_id, temporada_id, desbloqueada_em, evidencia) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING');
  for (const l of res.lojas) {
    for (const m of l.missoes.filter(m => m.concluida)) ins.run(novoId(), 'missao', m.codigo, null, l.id, tid, agora(), `${m.numerador}/${m.denominador}`);
    if (l.idx.classificavel && l.idx.iem >= res.P.medalhas.excelencia_coletiva) ins.run(novoId(), 'medalha', 'excelencia_coletiva', null, l.id, tid, agora(), `IEM ${l.idx.iem}`);
  }
  for (const d of res.missaoMundial.desafios.filter(d => d.desbloqueada)) ins.run(novoId(), 'missao_mundial', d.codigo, null, null, tid, agora(), d.descricao);
  for (const r of res.reconhecimentos) for (const v of r.vencedores) ins.run(novoId(), 'reconhecimento', r.codigo, null, v, tid, agora(), r.situacao);
  for (const p of res.participantes) {
    const loja = res.lojas.find(l => l.id === p.estabelecimento_id);
    for (const m of R.medalhasParticipante(p, { iem: loja?.idx.iem, classificavel: loja?.idx.classificavel, missoesConcluidas: loja?.missoes.filter(x => x.concluida).length }, res.P).filter(m => m.conquistada && m.codigo !== 'excelencia_coletiva'))
      ins.run(novoId(), 'medalha', m.codigo, p.id, p.estabelecimento_id, tid, agora(), m.criterio);
  }
}
// Estorno justificado: preserva o lançamento original e cria um lançamento negativo vinculado.
function estornar(db, id, justificativa, usuarioId) {
  if (!String(justificativa || '').trim()) throw erro(400, 'Justificativa obrigatória.');
  const o = db.prepare('SELECT * FROM ev_pontos WHERE id = ?').get(id); if (!o) throw erro(404, 'Lançamento não encontrado.');
  if (o.corrige_id) throw erro(409, 'Um estorno não pode ser estornado.');
  if (!lancar(db, { ...o, pontos: -o.pontos, regra: 'estorno', origem: 'correcao', atividade: `Estorno: ${o.atividade}`, data: D.hoje(), evidencia: o.evidencia, validado_por: usuarioId, chave: `estorno:${o.id}`, corrige_id: o.id, justificativa })) throw erro(409, 'Este lançamento já foi estornado.');
  return { ok: true };
}
function registrarColaboracao(db, c, usuario) {
  if (!['mentoria', 'treinamento_ministrado', 'compartilhamento'].includes(c.tipo) || !c.mentor_id || !String(c.descricao || '').trim() || !D.valida(c.data)) throw erro(400, 'Tipo, responsável, data e descrição são obrigatórios.');
  if (c.aprendiz_id && c.aprendiz_id === c.mentor_id) throw erro(400, 'Mentor e aprendiz devem ser pessoas diferentes.');
  const m = db.prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(c.mentor_id), a = c.aprendiz_id ? db.prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(c.aprendiz_id) : null;
  if (!m || (c.aprendiz_id && !a)) throw erro(404, 'Funcionário não encontrado.');
  // Revisão independente RC1: sem data futura, sem validar a própria colaboração (conflito de interesse) e sem duplicidade.
  if (c.data > D.hoje()) throw erro(400, 'A colaboração só pode ser validada depois de realizada (data futura).');
  if (usuario.funcionario_id && [c.mentor_id, c.aprendiz_id].includes(usuario.funcionario_id)) throw erro(403, 'Quem participou da colaboração não pode validá-la.');
  if (db.prepare("SELECT 1 FROM ev_colaboracoes WHERE tipo = ? AND mentor_id = ? AND COALESCE(aprendiz_id, '') = ? AND data = ?").get(c.tipo, c.mentor_id, c.aprendiz_id || '', c.data)) throw erro(409, 'Esta colaboração já foi registrada nesta data.');
  const id = novoId();
  db.prepare('INSERT INTO ev_colaboracoes (id, tipo, mentor_id, aprendiz_id, competencia_id, data, descricao, entre_lojas, validado_por, validado_em, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, c.tipo, c.mentor_id, c.aprendiz_id || null, c.competencia_id || null, c.data, c.descricao.trim(), a && a.estabelecimento_id !== m.estabelecimento_id ? 1 : 0, usuario.id, agora(), agora());
  return { id };
}

// ---------- Fechamento mensal do IEM (persistente; um por loja e mês; sem duplicidade) ----------
const mesDe = data => data.slice(0, 7);
const mesSeguinte = mes => D.somarMeses(mes + '-01', 1).slice(0, 7);
const ultimoMesFechavel = hoje => D.somarMeses(mesDe(hoje) + '-01', -1).slice(0, 7);
const limitesMes = mes => ({ inicio: mes + '-01', fim: D.somarDias(D.somarMeses(mes + '-01', 1), -1) });
function fecharMes(db, mes, { origem = 'agendador', usuarioId = null, hoje = D.hoje(), observacao = null } = {}) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(mes))) throw erro(400, 'Mês inválido (use AAAA-MM).');
  if (mes > ultimoMesFechavel(hoje)) throw erro(409, 'Só é possível fechar meses já encerrados.');
  const lojas = lojasVisiveis(db, null);
  const pend = lojas.filter(l => !db.prepare('SELECT 1 FROM ev_iem_mensal WHERE estabelecimento_id = ? AND mes = ?').get(l.id, mes));
  if (!pend.length) return { mes, criados: 0, jaFechado: true };
  const { inicio, fim } = limitesMes(mes);
  const res = calcular(db, { periodo: { inicio, fim, nome: `Mês ${mes}` }, hoje });
  const P = res.P; let criados = 0;
  const ins = db.prepare(`INSERT INTO ev_iem_mensal (id, estabelecimento_id, mes, inicio, fim, iem, status, confiabilidade, elegiveis, participantes, avaliacoes, cobertura, pesos_disponiveis, resultado,
    parametros_versao, metodologia, origem, fechado_em, fechado_por, observacao) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(estabelecimento_id, mes) DO NOTHING`);
  transacao(db, () => {
    for (const l of res.lojas.filter(x => pend.some(p => p.id === x.id))) {
      const r = resultadoLoja(l, P);
      // Nenhuma avaliação registrada até o fim do mês: "sem dados" — nunca um IEM inventado (colaboração zero sozinha não forma índice).
      const semEvidencia = !l.idx.avaliacoesAcumuladas;
      const status = semEvidencia && l.idx.status !== 'sem_participantes' ? 'sem_dados' : l.idx.status;
      const iem = semEvidencia ? null : l.idx.iem;
      criados += ins.run(novoId(), l.id, mes, inicio, fim, iem, status, semEvidencia ? null : l.idx.confiabilidade, l.idx.elegiveis, l.idx.participantes, l.idx.avaliacoes,
        semEvidencia ? null : l.idx.coberturaMedia, semEvidencia ? 0 : l.idx.pesosDisponiveis, JSON.stringify({ ...r, iem, status }), P.versao, P.metodologia, origem, agora(), usuarioId, observacao).changes;
    }
  });
  return { mes, criados };
}
// Fecha todos os meses encerrados ainda sem registro, desde o primeiro mês com avaliação (Marco Zero). Idempotente.
function fecharPendentes(db, { origem = 'agendador', usuarioId = null, hoje = D.hoje() } = {}) {
  const primeiro = db.prepare("SELECT MIN(d) d FROM (SELECT substr(MIN(finalizada_em), 1, 10) d FROM provas WHERE status = 'finalizada' UNION ALL SELECT substr(MIN(concluida_em), 1, 10) FROM avaliacoes_observadas WHERE status = 'concluida')").get().d;
  if (!primeiro) return { meses: [] };
  const ate = ultimoMesFechavel(hoje), meses = [];
  let mes = mesDe(primeiro);
  if (mes < D.somarMeses(ate + '-01', -35).slice(0, 7)) mes = D.somarMeses(ate + '-01', -35).slice(0, 7);
  const n = lojasVisiveis(db, null).length;
  for (; mes <= ate; mes = mesSeguinte(mes)) {
    if (db.prepare('SELECT COUNT(*) n FROM ev_iem_mensal WHERE mes = ?').get(mes).n >= n) continue;
    const r = fecharMes(db, mes, { origem, usuarioId, hoje }); if (r.criados) meses.push(mes);
  }
  return { meses };
}
function conferirMes(db, id, usuarioId, observacao) {
  const r = db.prepare('UPDATE ev_iem_mensal SET conferido_em = ?, conferido_por = ?, observacao = COALESCE(?, observacao) WHERE id = ? AND conferido_em IS NULL').run(agora(), usuarioId || null, String(observacao || '').trim() || null, id);
  if (!r.changes) throw erro(db.prepare('SELECT 1 FROM ev_iem_mensal WHERE id = ?').get(id) ? 409 : 404, 'Fechamento inexistente ou já conferido.');
  return { ok: true };
}
const fechamentos = (db, lojaIds) => db.prepare(`SELECT m.id, m.estabelecimento_id, e.nome AS loja, e.cor, m.mes, m.iem, m.status, m.confiabilidade, m.elegiveis, m.participantes, m.avaliacoes, m.cobertura,
  m.pesos_disponiveis, m.parametros_versao, m.metodologia, m.origem, m.fechado_em, m.conferido_em, m.observacao, u.nome AS conferido_por_nome, m.resultado
  FROM ev_iem_mensal m JOIN estabelecimentos e ON e.id = m.estabelecimento_id LEFT JOIN usuarios u ON u.id = m.conferido_por ORDER BY m.mes DESC, e.ordem`).all()
  .filter(m => !lojaIds || lojaIds.includes(m.estabelecimento_id)).map(m => ({ ...m, resultado: json(m.resultado, {}) }));

// Séries históricas por loja (+ consolidado), agregadas. privadas: lojas cujo IEM o usuário vê só de forma coletiva (suprimidas se equipe pequena).
function historico(db, { lojaIds = null, agregacao = 'mensal', hoje = D.hoje(), coletivas = [] } = {}) {
  const P = parametros(db), todas = lojasVisiveis(db, null), lojas = lojasVisiveis(db, lojaIds);
  const linhas = fechamentos(db, null);
  const meses = linhas.filter(m => lojas.some(l => l.id === m.estabelecimento_id)).map(m => {
    const sup = coletivas.includes(m.estabelecimento_id) && m.elegiveis < P.privacidadeMinimo;
    return { estabelecimento_id: m.estabelecimento_id, mes: m.mes, iem: sup ? null : m.iem, status: sup ? 'suprimido' : m.status, metodologia: m.metodologia, parametros_versao: m.parametros_versao, simulado: !!m.resultado.simulado };
  });
  // Consolidado Mundial: média ponderada pelos elegíveis, somente nos meses em que TODAS as lojas com participantes têm IEM (sem preencher lacunas).
  if (!lojaIds || lojaIds.length === todas.length) {
    for (const mes of [...new Set(linhas.map(m => m.mes))]) {
      const doMes = linhas.filter(m => m.mes === mes && m.status !== 'sem_participantes');
      const ok = doMes.length && doMes.every(m => m.iem != null) && new Set(doMes.map(m => m.metodologia + m.parametros_versao)).size === 1;
      const el = doMes.reduce((a, m) => a + m.elegiveis, 0);
      meses.push({ estabelecimento_id: 'mundial', mes, iem: ok && el ? Math.round(10 * doMes.reduce((a, m) => a + m.iem * m.elegiveis, 0) / el) / 10 : null, status: ok ? 'consolidado' : 'incompleto',
        metodologia: doMes[0]?.metodologia, parametros_versao: doMes[0]?.parametros_versao, simulado: doMes.some(m => m.resultado.simulado) });
    }
  }
  const comDado = meses.filter(m => m.iem != null).map(m => m.mes).sort();
  const ag = R.agregarHistorico(meses, agregacao, { ultimoMes: ultimoMesFechavel(hoje), marcoZeroMes: comDado[0] });
  return { ...ag, lojas: [...lojas.map(l => ({ id: l.id, nome: l.nome, cor: l.cor })), ...(meses.some(m => m.estabelecimento_id === 'mundial') ? [{ id: 'mundial', nome: 'Mundial (consolidado)', cor: null }] : [])],
    meta: P.missoes.iem_mundial, marcoZeroMes: comDado[0] || null, ultimoMes: ultimoMesFechavel(hoje), simulado: meses.some(m => m.simulado), provisorio: P.provisorio, metodologiaAtual: P.metodologia + '#' + P.versao };
}

// Evolução desde o Marco Zero: por módulo (inicial, anterior, atual, meta, acumulada) por loja e consolidado, e o IEM (primeiro, anterior, atual mês fechado).
function marcoZero(db, { lojaIds = null, hoje = D.hoje(), privado = true } = {}) {
  const res = calcular(db, { hoje }), P = res.P;
  const ind = p => R.marcoZeroIndividual(p.provas, P);
  const mensal = fechamentos(db, null).filter(m => m.iem != null);
  const iemDe = id => { const ms = mensal.filter(m => m.estabelecimento_id === id).sort((a, b) => a.mes.localeCompare(b.mes)); if (!ms.length) return null;
    const ini = ms[0], at = ms.at(-1), ant = ms.length > 1 ? ms.at(-2) : null;
    return { inicial: { mes: ini.mes, valor: ini.iem }, anterior: ant && { mes: ant.mes, valor: ant.iem }, atual: { mes: at.mes, valor: at.iem }, meta: P.missoes.iem_mundial, acumulada: Math.round(10 * (at.iem - ini.iem)) / 10,
      comparavel: new Set(ms.map(m => m.metodologia + '#' + m.parametros_versao)).size === 1 }; };
  const lojas = lojasVisiveis(db, lojaIds).map(l => {
    const ps = res.participantes.filter(p => p.estabelecimento_id === l.id);
    const g = R.marcoZeroGrupo(ps.map(ind), P, { privado });
    const iem = iemDe(l.id), pequeno = privado && (res.lojas.find(x => x.id === l.id)?.idx.elegiveis || 0) < P.privacidadeMinimo;
    return { id: l.id, nome: l.nome, cor: l.cor, ...g, iem: pequeno ? null : iem, iemSuprimido: pequeno && !!iem };
  });
  const consolidado = !lojaIds || lojaIds.length === lojasVisiveis(db, null).length ? R.marcoZeroGrupo(res.participantes.map(ind), P, { privado }) : null;
  return { lojas, consolidado, meta: P.metaConhecimento, metaIem: P.missoes.iem_mundial, preliminar: !P.marcoZeroConcluido, parametrosVersao: P.versao };
}

// ---------- Visões ----------
function individual(db, funcionarioId, hoje = D.hoje()) {
  const res = calcular(db, { hoje });
  const p = res.participantes.find(x => x.id === funcionarioId);
  const total = db.prepare('SELECT COALESCE(SUM(pontos), 0) n FROM ev_pontos WHERE funcionario_id = ?').get(funcionarioId).n;
  const loja = p ? res.lojas.find(l => l.id === p.estabelecimento_id) : null;
  const medalhas = p ? R.medalhasParticipante(p, { iem: loja?.idx.iem, classificavel: loja?.idx.classificavel, missoesConcluidas: loja?.missoes.filter(m => m.concluida).length }, res.P) : [];
  return {
    lema: R.LEMA, temporada: res.temporada && { nome: res.temporada.nome, inicio: res.temporada.inicio, fim: res.temporada.fim },
    nivel: R.nivelIndividual(total, res.P), pontosTemporada: db.prepare('SELECT COALESCE(SUM(pontos), 0) n FROM ev_pontos WHERE funcionario_id = ? AND temporada_id IS ?').get(funcionarioId, res.temporada?.id || null).n,
    extrato: db.prepare('SELECT data, atividade, regra, pontos, evidencia FROM ev_pontos WHERE funcionario_id = ? ORDER BY data DESC, criado_em DESC LIMIT 50').all(funcionarioId),
    // Só medalhas aplicáveis à função (as demais não aparecem como obrigação).
    medalhas: medalhas.filter(m => m.aplicavel), participaCompeticao: p ? R.situacaoCompeticao(p, res.P) : { conta: false, motivo: 'Funcionário não encontrado' },
    historico: db.prepare('SELECT c.tipo, c.codigo, c.desbloqueada_em, t.nome AS temporada FROM ev_conquistas c LEFT JOIN ev_temporadas t ON t.id = c.temporada_id WHERE c.funcionario_id = ? ORDER BY c.desbloqueada_em DESC').all(funcionarioId),
    loja: loja ? R.protegerColetivo(loja, res.P) : null, missaoMundial: res.missaoMundial,
    // Marco Zero individual: todas as provas do funcionário (em qualquer loja da trajetória).
    marcoZero: R.marcoZeroIndividual(db.prepare("SELECT id, tipo, modulo, status, nota, pendente_revisao, substr(finalizada_em, 1, 10) AS data FROM provas WHERE funcionario_id = ? AND status = 'finalizada'").all(funcionarioId), res.P),
  };
}
// Liderança: indicadores de desenvolvimento da equipe, SEPARADOS do IEM; valores absolutos e por participante.
function lideranca(db, lojaIds, hoje = D.hoje()) {
  const t = temporada(db, null, hoje), ini = t ? t.inicio : D.somarMeses(hoje, -3), fim = t && t.fim < hoje ? t.fim : hoje;
  return lojasVisiveis(db, lojaIds).map(l => {
    const n = (sql, ...a) => db.prepare(sql).get(l.id, ...a).n;
    const pessoas = n('SELECT COUNT(*) n FROM funcionarios WHERE ativo = 1 AND estabelecimento_id = ?');
    const lideres = n("SELECT COUNT(*) n FROM funcionarios f JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.ativo = 1 AND f.estabelecimento_id = ? AND fu.gerencia = 1");
    const ind = {
      avaliacoes: n("SELECT COUNT(*) n FROM avaliacoes_observadas a JOIN funcionarios f ON f.id = a.funcionario_id WHERE f.estabelecimento_id = ? AND a.status = 'concluida' AND substr(a.concluida_em, 1, 10) BETWEEN ? AND ?", ini, fim),
      feedbacks: n("SELECT COUNT(*) n FROM solicitacoes_revisao s JOIN funcionarios f ON f.id = s.funcionario_id WHERE f.estabelecimento_id = ? AND s.status = 'respondida' AND substr(s.respondida_em, 1, 10) BETWEEN ? AND ?", ini, fim),
      treinamentos: n("SELECT COUNT(DISTINCT a.titulo || a.inicio) n FROM agendamentos a JOIN funcionarios f ON f.id = a.funcionario_id WHERE f.estabelecimento_id = ? AND substr(a.inicio, 1, 10) BETWEEN ? AND ?", ini, fim),
      planosAcompanhados: n("SELECT COUNT(*) n FROM planos p JOIN funcionarios f ON f.id = p.funcionario_id WHERE f.estabelecimento_id = ? AND p.status = 'ativo'"),
      integracaoRealizada: n("SELECT COUNT(*) n FROM acompanhamentos a JOIN funcionarios f ON f.id = a.funcionario_id WHERE f.estabelecimento_id = ? AND a.status = 'realizado'"),
      integracaoDevida: n("SELECT COUNT(*) n FROM acompanhamentos a JOIN funcionarios f ON f.id = a.funcionario_id WHERE f.estabelecimento_id = ? AND a.previsto_em <= ? AND a.status <> 'dispensado'", fim),
      mentorias: n("SELECT COUNT(*) n FROM ev_colaboracoes c JOIN funcionarios f ON f.id = c.mentor_id WHERE f.estabelecimento_id = ? AND c.validado_em IS NOT NULL AND c.data BETWEEN ? AND ?", ini, fim),
      cooperacaoEntreLojas: n("SELECT COUNT(*) n FROM ev_colaboracoes c JOIN funcionarios f ON f.id = c.mentor_id WHERE f.estabelecimento_id = ? AND c.entre_lojas = 1 AND c.validado_em IS NOT NULL AND c.data BETWEEN ? AND ?", ini, fim),
    };
    const dados = { requisitos: db.prepare('SELECT * FROM requisitos').all(), individuais: [], registros: db.prepare('SELECT * FROM niveis_demonstrados').all(), competencias: db.prepare('SELECT * FROM competencias').all() };
    const col = CR.analisarColetivo(db.prepare('SELECT * FROM funcionarios WHERE ativo = 1 AND estabelecimento_id = ?').all(l.id), dados);
    const cob = col.linhas.length ? Math.round(100 * col.linhas.filter(x => x.abaixo.length === 0 && x.naoAvaliados.length === 0).length / col.linhas.length) : null;
    return { id: l.id, nome: l.nome, cor: l.cor, pessoas, lideres, periodo: { inicio: ini, fim }, indicadores: ind, coberturaCompetencias: cob,
      porPessoa: Object.fromEntries(['avaliacoes', 'feedbacks', 'mentorias'].map(k => [k, pessoas ? Math.round(100 * ind[k] / pessoas) / 100 : null])),
      integracao: ind.integracaoDevida ? Math.round(100 * ind.integracaoRealizada / ind.integracaoDevida) : null };
  });
}

module.exports = { parametros, salvarParametros, historicoParametros, temporadas, temporada, criarTemporada, encerrarTemporada, registrarElegibilidade, elegibilidade,
  montarParticipantes, participacao, calcular, fecharMes, fecharPendentes, conferirMes, fechamentos, historico, marcoZero, ultimoMesFechavel, lancar, sincronizarPontos, estornar, registrarColaboracao, individual, lideranca, lojasVisiveis };
