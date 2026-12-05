'use strict';
// Mundial Evolution — acesso ao banco: parâmetros versionados, temporadas, elegibilidade, participantes, pontos e conquistas.
const { agora, novoId, json, transacao } = require('../db');
const { erro } = require('../http');
const D = require('../util/datas');
const R = require('./evolution_regras');
const CR = require('./competencias_regras');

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
function participacao(db, f, ini, fim) {
  const a = f.admissao && f.admissao > ini ? f.admissao : ini;
  if (a > fim) return { fracao: 0, dias: 0, total: 0 };
  const total = D.diasEntre(ini, fim) + 1, janela = D.diasEntre(a, fim) + 1;
  const fora = new Set();
  const marcar = (i, n) => { for (let d = i, k = 0; k < n; k++, d = D.somarDias(d, 1)) if (d >= a && d <= fim) fora.add(d); };
  for (const fe of db.prepare("SELECT inicio, dias FROM ferias WHERE funcionario_id = ? AND status <> 'cancelada'").all(f.id)) marcar(fe.inicio, fe.dias);
  for (const au of db.prepare("SELECT inicio, fim FROM ausencias WHERE funcionario_id = ? AND tipo IN ('licenca','afastamento','atestado')").all(f.id)) marcar(au.inicio, D.diasEntre(au.inicio, au.fim) + 1);
  const dias = Math.max(0, janela - fora.size);
  return { fracao: total ? dias / total : 0, dias, total, ausente: fora.size };
}
function montarParticipantes(db, t, lojaIds, P, hoje = D.hoje()) {
  const ref = t ? (t.fim < hoje ? t.fim : hoje) : hoje, ini = t ? t.inicio : D.somarMeses(hoje, -3);
  const lojas = lojasVisiveis(db, lojaIds);
  const funcoes = db.prepare('SELECT * FROM funcoes').all(), fnome = id => funcoes.find(x => x.id === id);
  const extras = db.prepare('SELECT * FROM funcionario_funcoes').all();
  const regsEleg = db.prepare('SELECT * FROM ev_elegibilidade').all();
  const comps = db.prepare('SELECT c.*, s.nome AS segmento FROM competencias c JOIN segmentos s ON s.id = c.segmento_id').all();
  const dados = { requisitos: db.prepare('SELECT * FROM requisitos').all(), individuais: db.prepare('SELECT * FROM requisitos_individuais').all(), registros: db.prepare('SELECT * FROM niveis_demonstrados').all(), competencias: comps };
  const segDe = id => comps.find(c => c.id === id)?.segmento;
  const out = [];
  for (const loja of lojas) for (const f of db.prepare('SELECT * FROM funcionarios WHERE ativo = 1 AND estabelecimento_id = ? ORDER BY nome').all(loja.id)) {
    const funcoesDele = [fnome(f.funcao_id), ...extras.filter(x => x.funcionario_id === f.id).map(x => fnome(x.funcao_id))].filter(Boolean);
    const el = elegibilidade(f, funcoesDele, regsEleg, P, ref);
    const comp = CR.analisarIndividual(f, { ...dados, requisitos: dados.requisitos.filter(r => funcoesDele.some(fu => fu.id === r.funcao_id)).map(r => ({ ...r, funcao_id: f.funcao_id })) });
    comp.itens = comp.itens.map(i => ({ ...i, segmento: segDe(i.competencia_id) }));
    const provas = db.prepare("SELECT id, tipo, modulo, status, nota, pendente_revisao, substr(finalizada_em, 1, 10) AS data FROM provas WHERE funcionario_id = ? AND status = 'finalizada' AND substr(finalizada_em, 1, 10) <= ?").all(f.id, ref);
    const pratica = db.prepare("SELECT itens FROM avaliacoes_observadas WHERE funcionario_id = ? AND tipo = 'pratica' AND status = 'concluida' AND substr(concluida_em, 1, 10) <= ? ORDER BY concluida_em DESC LIMIT 1").get(f.id, ref);
    const pctPratica = pratica ? (() => { const its = json(pratica.itens, []).filter(i => i.resultado && i.resultado !== 'nao_observado'); return its.length ? 100 * its.reduce((a, i) => a + (i.resultado === 'atende' ? 1 : i.resultado === 'parcial' ? 0.5 : 0), 0) / its.length : null; })() : null;
    // Planos: devidos = reavaliação prevista dentro do período; no prazo = reavaliação finalizada até a data prevista.
    // Prazo que caiu durante férias/afastamento sai do denominador (não penaliza).
    let noPrazo = 0, devidos = 0, atrasados = 0;
    for (const pl of db.prepare("SELECT id, reavaliar_em FROM planos WHERE funcionario_id = ? AND reavaliar_em IS NOT NULL AND reavaliar_em BETWEEN ? AND ?").all(f.id, ini, ref)) {
      if (participacao(db, f, pl.reavaliar_em, pl.reavaliar_em).dias === 0) continue;
      devidos++;
      const feita = db.prepare("SELECT 1 FROM provas WHERE plano_origem_id = ? AND status = 'finalizada' AND substr(finalizada_em, 1, 10) <= ?").get(pl.id, pl.reavaliar_em);
      if (feita) noPrazo++; else atrasados++;
    }
    const colaboracoes = db.prepare("SELECT COUNT(*) n FROM ev_colaboracoes WHERE mentor_id = ? AND validado_em IS NOT NULL AND data BETWEEN ? AND ?").get(f.id, ini, ref).n;
    const p = {
      id: f.id, nome: f.nome, estabelecimento_id: loja.id, funcao: fnome(f.funcao_id)?.nome || '—', funcoes: funcoesDele.map(x => x.nome),
      elegivel: el.elegivel, origemElegibilidade: el.origem, motivoInelegivel: el.motivo,
      integracao: !!(f.admissao && D.diasEntre(f.admissao, ref) < P.diasIntegracao),
      participacao: participacao(db, f, ini, ref).fracao,
      pratica: pctPratica, provas, planos: { noPrazo, devidos, atrasados }, competencias: comp, colaboracoes,
      provasNoPeriodo: provas.filter(x => x.data >= ini).length,
      certificados: db.prepare("SELECT COUNT(*) n FROM certificados WHERE funcionario_id = ? AND status = 'emitido'").get(f.id).n,
      segmentos: [...new Set(comp.itens.map(i => i.segmento).filter(Boolean))],
    };
    p.indicadores = R.indicadoresParticipante(p, P);
    out.push(p);
  }
  return { lojas, participantes: out, inicio: ini, referencia: ref };
}

// ---------- Cálculo consolidado ----------
function calcular(db, { temporadaId = null, lojas: lojaIds = null, hoje = D.hoje() } = {}) {
  const t = temporada(db, temporadaId, hoje);
  // Temporada encerrada: devolve o resultado congelado (mudanças posteriores de parâmetros ou dados não o alteram).
  if (t && t.status === 'encerrada' && t.resultado) {
    const snap = json(t.resultado, {}), P = versaoParametros(db, snap.parametrosVersao);
    return { temporada: t, congelado: true, parametros: { versao: P.versao, provisorio: P.provisorio, marcoZeroConcluido: P.marcoZeroConcluido, pesos: P.pesos }, periodo: { inicio: t.inicio, referencia: t.fim },
      calculadoEm: snap.calculadoEm, lojas: (snap.lojas || []).filter(l => !lojaIds || lojaIds.includes(l.id)), participantes: [], missaoMundial: snap.missaoMundial, reconhecimentos: snap.reconhecimentos, P };
  }
  const P = parametros(db);
  const { lojas, participantes, inicio, referencia } = montarParticipantes(db, t, lojaIds, P, hoje);
  const todas = lojasVisiveis(db, null);
  const mentoriasRecebidas = id => db.prepare("SELECT COUNT(*) n FROM ev_colaboracoes c JOIN funcionarios a ON a.id = c.aprendiz_id WHERE c.entre_lojas = 1 AND c.validado_em IS NOT NULL AND a.estabelecimento_id = ? AND c.data BETWEEN ? AND ?").get(id, inicio, referencia).n;
  const resLojas = lojas.map(l => {
    const ps = participantes.filter(p => p.estabelecimento_id === l.id);
    const idx = R.indiceLoja(ps, P);
    const missoes = R.missoesLoja(ps, idx, P);
    const pts = db.prepare('SELECT COALESCE(SUM(pontos), 0) total, COALESCE(SUM(CASE WHEN funcionario_id IS NULL THEN pontos END), 0) coletivos FROM ev_pontos WHERE estabelecimento_id = ? AND (temporada_id IS ? OR ? IS NULL)').get(l.id, t?.id || null, t?.id || null);
    const individuais = pts.total - pts.coletivos;
    return { id: l.id, nome: l.nome, cor: l.cor, idx, missoes, mentoriasEntreLojas: mentoriasRecebidas(l.id),
      // Pontos: exibidos em valor absoluto E por participante elegível — nunca usados para classificar lojas.
      pontos: { individuais, coletivos: pts.coletivos, porParticipante: idx.elegiveis ? Math.round(individuais / idx.elegiveis) : null },
      conquistas: db.prepare("SELECT tipo, codigo, desbloqueada_em FROM ev_conquistas WHERE estabelecimento_id = ? AND funcionario_id IS NULL AND (temporada_id IS ? OR ? IS NULL) ORDER BY desbloqueada_em DESC").all(l.id, t?.id || null, t?.id || null) };
  });
  // Missão Mundial e reconhecimentos sempre consideram todas as lojas (dados coletivos, sem pessoas).
  const completas = lojaIds && lojaIds.length < todas.length ? calcular(db, { temporadaId, lojas: null, hoje }).lojas : resLojas;
  return { temporada: t, parametros: { versao: P.versao, provisorio: P.provisorio, marcoZeroConcluido: P.marcoZeroConcluido, pesos: P.pesos }, periodo: { inicio, referencia },
    calculadoEm: agora(), lojas: resLojas, participantes, missaoMundial: R.missaoMundial(completas, P), reconhecimentos: R.reconhecimentos(completas, P), P };
}
function versaoParametros(db, versao) {
  const v = db.prepare('SELECT parametros FROM ev_parametros WHERE versao = ?').get(versao);
  return { versao, ...R.mesclar(json(v?.parametros, {})) };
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
  const L = (o) => { const t = o.temporada_id; if (t && t.status === 'encerrada') return; if (lancar(db, { ...o, temporada_id: t?.id ?? t ?? null })) novos++; };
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
  const id = novoId();
  db.prepare('INSERT INTO ev_colaboracoes (id, tipo, mentor_id, aprendiz_id, competencia_id, data, descricao, entre_lojas, validado_por, validado_em, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, c.tipo, c.mentor_id, c.aprendiz_id || null, c.competencia_id || null, c.data, c.descricao.trim(), a && a.estabelecimento_id !== m.estabelecimento_id ? 1 : 0, usuario.id, agora(), agora());
  return { id };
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
  montarParticipantes, participacao, calcular, lancar, sincronizarPontos, estornar, registrarColaboracao, individual, lideranca, lojasVisiveis };
