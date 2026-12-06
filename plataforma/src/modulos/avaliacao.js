'use strict';
// Avaliações: provas, modo quiosque, correção, plano individual, reavaliação e agendamentos.
const P = require('./provas_regras');
const A = require('./aprendizagem_regras');
const CR = require('./competencias_regras');
const D = require('../util/datas');
const { agora, novoId, json, transacao, obterConfig } = require('../db');
const { erro } = require('../http');
const auth = require('../auth');

const ciclo = (data = D.hoje()) => data.slice(0, 4); // ciclo anual
const parametros = db => ({ ...A.PARAMETROS_PADRAO, ...obterConfig(db, 'aprendizagem', {}) });

function dadosCompetencias(db) {
  return { requisitos: db.prepare('SELECT * FROM requisitos').all(), individuais: db.prepare('SELECT * FROM requisitos_individuais').all(),
    registros: db.prepare('SELECT * FROM niveis_demonstrados').all(), competencias: db.prepare('SELECT * FROM competencias WHERE ativo = 1').all() };
}
function funcionario(db, id) { const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(id); if (!f) throw erro(404, 'Funcionário não encontrado.'); return f; }

function usadasRecentemente(db, funcionarioId, n = 3) {
  const s = new Set();
  for (const p of db.prepare("SELECT itens FROM provas WHERE funcionario_id = ? AND status <> 'cancelada' ORDER BY criada_em DESC LIMIT ?").all(funcionarioId, n)) for (const it of json(p.itens, [])) s.add(it.questao_id);
  return s;
}

// Diagnóstico: competências do módulo exigidas para a função (ou todas do módulo, se não houver modelo).
function blueprintDiagnostico(db, funcionarioId, modulo, porCompetencia = 4) {
  const f = funcionario(db, funcionarioId);
  const comQuestoes = db.prepare("SELECT competencia_id, COUNT(*) n FROM questoes WHERE modulo = ? AND status = 'aprovado' AND competencia_id IS NOT NULL AND tipo IN ('multipla','vf','situacional','associacao') GROUP BY competencia_id").all(modulo);
  const reqs = CR.requisitosEfetivos(f, db.prepare('SELECT * FROM requisitos').all(), db.prepare('SELECT * FROM requisitos_individuais').all());
  const naoAplicaveis = new Set(reqs.filter(r => r.classificacao === 'nao_aplicavel').map(r => r.competencia_id));
  return comQuestoes.filter(c => !naoAplicaveis.has(c.competencia_id)).map(c => ({ competencia_id: c.competencia_id, quantidade: Math.min(porCompetencia, c.n) }));
}

function criarProva(db, { funcionarioId, tipo = 'diagnostica', modulo, blueprint, disponivelEm = null, geradaPor = null, planoOrigemId = null }) {
  funcionario(db, funcionarioId);
  const plano = blueprint || blueprintDiagnostico(db, funcionarioId, modulo);
  if (!plano.length) throw erro(422, 'Não há questões APROVADAS suficientes neste módulo para montar uma prova. Aprove questões no banco antes de aplicar.');
  const questoes = db.prepare('SELECT * FROM questoes WHERE modulo = ?').all(modulo);
  const g = P.gerarProva({ questoes, plano, usadas: usadasRecentemente(db, funcionarioId) });
  if (g.insuficiente) throw erro(422, 'Banco de questões aprovadas insuficiente para a prova solicitada.', { avisos: g.avisos });
  const id = novoId();
  const status = disponivelEm && disponivelEm > D.hoje() ? 'agendada' : 'disponivel';
  db.prepare('INSERT INTO provas (id, funcionario_id, tipo, modulo, status, itens, disponivel_em, criada_em, gerada_por, plano_origem_id) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(id, funcionarioId, tipo, modulo, status, JSON.stringify(g.itens), disponivelEm || D.hoje(), agora(), geradaPor, planoOrigemId);
  db.prepare(`UPDATE questoes SET usos = usos + 1 WHERE id IN (${g.itens.map(() => '?').join(',')})`).run(...g.itens.map(i => i.questao_id));
  return { id, status, questoes: g.itens.length, avisos: g.avisos };
}

function provaDoFuncionario(db, provaId, funcionarioId) {
  const p = db.prepare('SELECT * FROM provas WHERE id = ? AND funcionario_id = ?').get(provaId, funcionarioId);
  if (!p) throw erro(404, 'Prova não encontrada para este funcionário.');
  return p;
}

function iniciarProva(db, provaId, funcionarioId) {
  const p = provaDoFuncionario(db, provaId, funcionarioId);
  if (p.status === 'agendada') throw erro(409, `Esta prova estará disponível em ${D.br(p.disponivel_em)}.`);
  if (p.status === 'finalizada') throw erro(409, 'Esta prova já foi finalizada.');
  if (p.status === 'cancelada') throw erro(409, 'Prova cancelada.');
  if (p.status === 'disponivel') require('./autoconhecimento').exigirParaProva(db, funcionarioId, p.tipo); // autoavaliação antes da avaliação (instrumento aprovado)
  if (p.status === 'disponivel') db.prepare("UPDATE provas SET status = 'em_andamento', iniciada_em = ? WHERE id = ? AND status = 'disponivel'").run(agora(), p.id);
  const respostas = Object.fromEntries(db.prepare('SELECT item, resposta FROM respostas WHERE prova_id = ?').all(p.id).map(r => [r.item, json(r.resposta)]));
  return { id: p.id, modulo: p.modulo, itens: P.visaoPublica(json(p.itens, [])), respostas }; // nunca inclui gabarito
}

function salvarResposta(db, provaId, funcionarioId, item, resposta) {
  const p = provaDoFuncionario(db, provaId, funcionarioId);
  if (p.status !== 'em_andamento') throw erro(409, 'A prova não está em andamento.');
  const n = json(p.itens, []).length;
  if (!Number.isInteger(item) || item < 0 || item >= n) throw erro(400, 'Item inválido.');
  db.prepare('INSERT INTO respostas (prova_id, item, resposta, salvo_em) VALUES (?,?,?,?) ON CONFLICT(prova_id, item) DO UPDATE SET resposta = excluded.resposta, salvo_em = excluded.salvo_em')
    .run(p.id, item, JSON.stringify(resposta), agora());
  return { salvo: true };
}

function resultadoPublico(db, p) {
  const r = json(p.resultado, {}), comps = dadosCompetencias(db).competencias;
  const nome = id => comps.find(c => c.id === id)?.nome || id;
  return { id: p.id, nota: p.nota, pendenteRevisao: !!p.pendente_revisao, finalizadaEm: p.finalizada_em,
    competencias: Object.entries(r.competencias || {}).map(([k, v]) => ({ competencia: nome(k), percentual: v.percentual })),
    itens: (r.detalhes || []).map((d, i) => ({ item: i, acertou: d.pontos == null ? null : d.pontos >= 1, pontos: d.pontos, pendente: d.pendente, justificativa: d.justificativa })) };
}

// Finalização idempotente: reenviar não duplica correção, plano nem notificações.
function finalizarProva(db, provaId, funcionarioId) {
  const r = transacao(db, () => {
    const p = provaDoFuncionario(db, provaId, funcionarioId);
    if (p.status === 'finalizada') return { jaFinalizada: true, prova: p };
    if (p.status !== 'em_andamento') throw erro(409, 'A prova não está em andamento.');
    const itens = json(p.itens, []);
    const respostas = Object.fromEntries(db.prepare('SELECT item, resposta FROM respostas WHERE prova_id = ?').all(p.id).map(x => [x.item, json(x.resposta)]));
    const c = P.corrigir(itens, respostas);
    const upd = db.prepare("UPDATE provas SET status = 'finalizada', finalizada_em = ?, nota = ?, resultado = ?, pendente_revisao = ? WHERE id = ? AND status = 'em_andamento'")
      .run(agora(), c.nota, JSON.stringify(c), c.pendentes ? 1 : 0, p.id);
    if (!upd.changes) return { jaFinalizada: true, prova: db.prepare('SELECT * FROM provas WHERE id = ?').get(p.id) };
    return { jaFinalizada: false, prova: db.prepare('SELECT * FROM provas WHERE id = ?').get(p.id) };
  });
  let plano = db.prepare('SELECT * FROM planos WHERE prova_id = ?').get(provaId);
  if (!r.jaFinalizada && !plano) plano = gerarPlanoParaProva(db, provaId);
  return { ...resultadoPublico(db, r.prova), jaFinalizada: r.jaFinalizada, plano: plano ? planoPublico(db, plano) : null };
}

function gerarPlanoParaProva(db, provaId) {
  const p = db.prepare('SELECT * FROM provas WHERE id = ?').get(provaId);
  const f = funcionario(db, p.funcionario_id), dc = dadosCompetencias(db), par = parametros(db);
  const reqs = CR.requisitosEfetivos(f, dc.requisitos, dc.individuais);
  const mentores = db.prepare('SELECT id, nome FROM funcionarios WHERE habilitado_mentoria = 1 AND estabelecimento_id = ? AND id <> ?').all(f.estabelecimento_id, f.id)
    .map(m => ({ ...m, competencias: [...CR.ultimosNiveis(dc.registros.filter(r => r.funcionario_id === m.id)).values()].filter(n => n.nivel >= 4).map(n => n.competencia_id) }));
  const pl = A.gerarPlano({ resultado: json(p.resultado, {}), requisitos: reqs, conteudos: db.prepare("SELECT * FROM conteudos WHERE status = 'aprovado'").all(), competencias: dc.competencias, parametros: par, mentores });
  const id = novoId();
  transacao(db, () => {
    db.prepare("UPDATE planos SET status = 'substituido' WHERE funcionario_id = ? AND status = 'ativo'").run(f.id);
    db.prepare('INSERT INTO planos (id, funcionario_id, prova_id, criado_em, itens, alertas, reavaliar_em) VALUES (?,?,?,?,?,?,?)')
      .run(id, f.id, p.id, agora(), JSON.stringify(pl.itens), JSON.stringify(pl.alertas), pl.reavaliarEm);
  });
  // Nova prova direcionada (só se houver questões aprovadas suficientes) e agendamentos dentro da jornada.
  const extras = { provaDirecionada: null, alertas: [] };
  const deficientes = pl.blueprint.filter(b => pl.itens.find(i => i.competencia_id === b.competencia_id)?.nivel !== 'consolidada');
  if (pl.reavaliarEm && pl.blueprint.length) {
    try { extras.provaDirecionada = criarProva(db, { funcionarioId: f.id, tipo: deficientes.length ? 'direcionada' : 'manutencao', modulo: p.modulo, blueprint: deficientes.length ? deficientes : pl.blueprint, disponivelEm: pl.reavaliarEm, planoOrigemId: id }).id; }
    catch (e) { extras.alertas.push({ cor: 'azul', texto: 'Não há questões aprovadas suficientes para a reavaliação direcionada: ' + e.message }); }
  }
  const ag = [];
  const estudo = agendar(db, f, { tipo: 'estudo', titulo: 'Estudo do plano individual', aPartirDe: D.somarDias(D.hoje(), 1), duracaoMin: par.duracaoEstudoMin, referencia: id });
  if (estudo) ag.push(estudo);
  if (pl.reavaliarEm) { const re = agendar(db, f, { tipo: 'reavaliacao', titulo: 'Reavaliação direcionada', aPartirDe: pl.reavaliarEm, duracaoMin: 40, referencia: extras.provaDirecionada || id }); if (re) ag.push(re); }
  if (extras.alertas.length) db.prepare('UPDATE planos SET alertas = ? WHERE id = ?').run(JSON.stringify([...pl.alertas, ...extras.alertas]), id);
  const comunicacao = require('./comunicacao');
  comunicacao.enfileirar(db, { funcionarioId: f.id, modelo: 'plano_disponivel', chave: `plano:${id}` });
  for (const a of ag) comunicacao.lembretesAgendamento(db, a);
  return db.prepare('SELECT * FROM planos WHERE id = ?').get(id);
}

function planoPublico(db, pl) {
  const ags = db.prepare("SELECT tipo, titulo, inicio, fim, status FROM agendamentos WHERE funcionario_id = ? AND status = 'agendado' ORDER BY inicio").all(pl.funcionario_id);
  return { id: pl.id, criadoEm: pl.criado_em, reavaliarEm: pl.reavaliar_em, itens: json(pl.itens, []), alertas: json(pl.alertas, []), agendamentos: ags };
}

// ---- Agenda dentro da jornada ----
function indisponibilidade(db, f) {
  const feriados = require('./ferias').feriadosDe(db, f.estabelecimento_id);
  const escala = require('./cadastro').semanasLegado(db, f.estabelecimento_id);
  return dia => {
    if (feriados.has(dia) || require('./ferias').ausente(db, f.id, dia)) return true;
    const esc = db.prepare('SELECT situacao FROM escala_dias WHERE funcionario_id = ? AND data = ?').get(f.id, dia); // BETA 0.5: escala importada
    if (esc) return esc.situacao !== 'trabalho';
    if (escala && f.id_escala_5x2) { // folga na escala importada da Escala 5×2
      const seg = D.somarDias(dia, -((D.diaSemana(dia) + 6) % 7)), w = escala['Local|' + seg];
      const cod = w?.rows?.[f.id_escala_5x2]?.[(D.diaSemana(dia) + 6) % 7];
      if (cod && cod !== 'T') return true;
    }
    return false;
  };
}
// Faixa de almoço vigente (horários configuráveis; padrão provisório só na falta de cadastro).
function almocoDe(db, f, data = D.hoje()) { const a = require('./horarios').resolver(db, f, data); return a ? `${a.inicio}-${a.fim}` : null; }

function agendar(db, f, { tipo, titulo, aPartirDe, duracaoMin = 30, referencia = null, motivo = null }) {
  const ocupados = db.prepare("SELECT inicio, fim FROM agendamentos WHERE funcionario_id = ? AND status = 'agendado'").all(f.id);
  const h = A.sugerirHorario({ aPartirDe, duracaoMin, jornada: { entrada: f.jornada_entrada || '08:00', saida: f.jornada_saida || '18:00' }, almoco: almocoDe(db, f), ocupados, indisponivel: indisponibilidade(db, f) });
  if (!h) return null;
  const id = novoId();
  db.prepare('INSERT INTO agendamentos (id, funcionario_id, tipo, titulo, inicio, fim, referencia, motivo, criado_em) VALUES (?,?,?,?,?,?,?,?,?)').run(id, f.id, tipo, titulo, h.inicio, h.fim, referencia, motivo, agora());
  return db.prepare('SELECT * FROM agendamentos WHERE id = ?').get(id);
}

// Férias/ausência novas: agendamentos e provas agendadas no período são remarcados (nunca na folga ou nas férias).
function reagendarPorAusencia(db, funcionarioId, inicio, fim, motivo) {
  if (!D.valida(inicio) || !D.valida(fim)) return [];
  const f = funcionario(db, funcionarioId), out = [];
  const afetados = db.prepare("SELECT * FROM agendamentos WHERE funcionario_id = ? AND status = 'agendado' AND substr(inicio, 1, 10) BETWEEN ? AND ?").all(funcionarioId, inicio, fim);
  for (const a of afetados) {
    db.prepare("UPDATE agendamentos SET status = 'reagendado', motivo = ? WHERE id = ?").run(`Remarcado por ${motivo} (${D.br(inicio)} a ${D.br(fim)})`, a.id);
    const novo = agendar(db, f, { tipo: a.tipo, titulo: a.titulo, aPartirDe: D.somarDias(fim, 1), duracaoMin: Math.max(30, (Date.parse(a.fim) - Date.parse(a.inicio)) / 60000), referencia: a.referencia, motivo: `Remarcado de ${a.inicio.replace('T', ' ')}` });
    out.push({ de: a.inicio, para: novo?.inicio || null });
    if (novo) require('./comunicacao').lembretesAgendamento(db, novo);
  }
  db.prepare("UPDATE provas SET disponivel_em = ? WHERE funcionario_id = ? AND status = 'agendada' AND disponivel_em BETWEEN ? AND ?").run(D.somarDias(fim, 1), funcionarioId, inicio, fim);
  return out;
}

// Agendador: reavaliações que chegaram à data ficam disponíveis (somente provas com questões aprovadas).
function disponibilizarProvas(db, hoje = D.hoje()) {
  const prontas = db.prepare("SELECT id, funcionario_id FROM provas WHERE status = 'agendada' AND disponivel_em <= ?").all(hoje);
  for (const p of prontas) {
    const itens = json(db.prepare('SELECT itens FROM provas WHERE id = ?').get(p.id).itens, []);
    const reprovadas = itens.filter(it => db.prepare("SELECT status FROM questoes WHERE id = ?").get(it.questao_id)?.status !== 'aprovado');
    if (reprovadas.length) { db.prepare("UPDATE provas SET status = 'cancelada' WHERE id = ?").run(p.id); continue; } // questão saiu de aprovação: não aplicar
    db.prepare("UPDATE provas SET status = 'disponivel' WHERE id = ?").run(p.id);
    require('./comunicacao').enfileirar(db, { funcionarioId: p.funcionario_id, modelo: 'avaliacao_disponivel', chave: `prova_disp:${p.id}` });
  }
  return prontas.length;
}

function revisaoHumana(db, { provaId, item, pontuacao, comentario, avaliadorId }) {
  const p = db.prepare('SELECT * FROM provas WHERE id = ?').get(provaId);
  if (!p || p.status !== 'finalizada' || !p.pendente_revisao) throw erro(409, 'Não há revisão pendente nesta prova.');
  if (!(pontuacao >= 0 && pontuacao <= 1)) throw erro(400, 'Pontuação entre 0 e 1.');
  db.prepare('INSERT INTO revisoes_humanas (id, prova_id, item, pontuacao, comentario, avaliador_id, registrado_em) VALUES (?,?,?,?,?,?,?) ON CONFLICT(prova_id, item) DO UPDATE SET pontuacao=excluded.pontuacao, comentario=excluded.comentario')
    .run(novoId(), provaId, item, pontuacao, comentario || null, avaliadorId, agora());
  const c = P.corrigir(json(p.itens, []), Object.fromEntries(db.prepare('SELECT item, resposta FROM respostas WHERE prova_id = ?').all(provaId).map(x => [x.item, json(x.resposta)])), db.prepare('SELECT item, pontuacao FROM revisoes_humanas WHERE prova_id = ?').all(provaId));
  db.prepare('UPDATE provas SET nota = ?, resultado = ?, pendente_revisao = ? WHERE id = ?').run(c.nota, JSON.stringify(c), c.pendentes ? 1 : 0, provaId);
  return { nota: c.nota, pendentes: c.pendentes };
}

// ---- Modo avaliação em equipamento compartilhado ----
function criarSessaoAvaliacao(db, { funcionarioId, provaId = null, criadaPor, etapas = ['autoavaliacao', 'prova', 'resultado'] }) {
  funcionario(db, funcionarioId);
  if (!db.prepare("SELECT 1 FROM usuarios WHERE funcionario_id = ? AND papel = 'funcionario' AND ativo = 1").get(funcionarioId)) throw erro(422, 'O funcionário precisa de um acesso próprio (usuário com perfil funcionário) para se autenticar.');
  if (provaId) provaDoFuncionario(db, provaId, funcionarioId);
  const codigo = String(require('node:crypto').randomInt(0, 1e8)).padStart(8, '0');
  const id = novoId();
  db.prepare('INSERT INTO sessoes_avaliacao (id, funcionario_id, codigo_hash, prova_id, etapas, criada_por, criada_em, expira_em) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, funcionarioId, auth.sha256(codigo), provaId, JSON.stringify(etapas), criadaPor, agora(), new Date(Date.now() + 30 * 60e3).toISOString());
  return { id, codigo, expiraEmMinutos: 30 };
}

function autenticarQuiosque(db, ctx, codigo, senha) {
  const s = db.prepare('SELECT * FROM sessoes_avaliacao WHERE codigo_hash = ?').get(auth.sha256(String(codigo || '').trim()));
  if (!s || s.usada_em || s.encerrada_em || s.expira_em < agora() || s.tentativas >= 5) throw erro(401, 'Código inválido ou expirado. Peça um novo código à administração.');
  const u = db.prepare("SELECT * FROM usuarios WHERE funcionario_id = ? AND papel = 'funcionario' AND ativo = 1").get(s.funcionario_id);
  if (!u || !auth.conferirSenha(senha, u.senha_hash)) {
    db.prepare('UPDATE sessoes_avaliacao SET tentativas = tentativas + 1 WHERE id = ?').run(s.id);
    throw erro(401, 'Senha incorreta.');
  }
  db.prepare('UPDATE sessoes_avaliacao SET usada_em = ? WHERE id = ? AND usada_em IS NULL').run(agora(), s.id);
  const sess = auth.criarSessao(db, u, { tipo: 'quiosque', funcionarioId: s.funcionario_id, sessaoAvaliacaoId: s.id });
  auth.cookieSessao(ctx, sess.token, sess.expira);
  return { csrf: sess.csrf };
}

function estadoQuiosque(db, sessao) {
  const s = db.prepare('SELECT * FROM sessoes_avaliacao WHERE id = ?').get(sessao.sessao_avaliacao_id);
  const f = funcionario(db, sessao.funcionario_id), dc = dadosCompetencias(db);
  const reqs = CR.requisitosEfetivos(f, dc.requisitos, dc.individuais).filter(r => r.classificacao !== 'nao_aplicavel');
  const comps = (reqs.length ? reqs.map(r => r.competencia_id) : dc.competencias.map(c => c.id)).map(id => dc.competencias.find(c => c.id === id)).filter(Boolean);
  const feitas = db.prepare('SELECT competencia_id FROM autoavaliacoes WHERE funcionario_id = ? AND ciclo = ?').all(f.id, ciclo()).map(r => r.competencia_id);
  const prova = s.prova_id ? db.prepare('SELECT id, status, modulo, tipo FROM provas WHERE id = ?').get(s.prova_id) : null;
  // Metodologia de Autoconhecimento: com instrumento aprovado, a etapa de autoavaliação usa o novo instrumento (imutável após o envio).
  const AC = require('./autoconhecimento');
  if (AC.instrumentoAprovado(db)) {
    let necessaria = false;
    try { AC.exigirParaProva(db, f.id, prova?.tipo || 'diagnostica'); } catch { necessaria = true; }
    const q = necessaria ? AC.questionario(db, f.id) : null;
    return { nome: f.nome.split(' ')[0], etapas: json(s.etapas, []), autoavaliacaoFeita: !necessaria, autoconhecimento: necessaria ? q : null, prova, competencias: [], niveis: CR.NIVEIS };
  }
  return { nome: f.nome.split(' ')[0], etapas: json(s.etapas, []), autoavaliacaoFeita: comps.length > 0 && comps.every(c => feitas.includes(c.id)),
    competencias: comps.map(c => ({ id: c.id, nome: c.nome, descricao: c.descricao })), prova, niveis: CR.NIVEIS };
}

function salvarAutoavaliacao(db, funcionarioId, itens) {
  if (!Array.isArray(itens) || !itens.length) throw erro(400, 'Responda a autoavaliação.');
  transacao(db, () => {
    for (const it of itens) {
      const nivel = it.nao_sei ? null : Number(it.nivel);
      if (!it.nao_sei && !(nivel >= 1 && nivel <= 5)) throw erro(400, 'Nível inválido.');
      db.prepare('INSERT INTO autoavaliacoes (id, funcionario_id, competencia_id, nivel, nao_sei, ciclo, registrado_em) VALUES (?,?,?,?,?,?,?) ON CONFLICT(funcionario_id, competencia_id, ciclo) DO UPDATE SET nivel=excluded.nivel, nao_sei=excluded.nao_sei, registrado_em=excluded.registrado_em')
        .run(novoId(), funcionarioId, it.competencia_id, nivel, it.nao_sei ? 1 : 0, ciclo(), agora());
    }
  });
  return { salvo: itens.length };
}

// Comparativo percepção × conhecimento × prática: só depois que a avaliação da gerência do ciclo estiver concluída.
function comparativo(db, funcionarioId, avaliadorId) {
  const c = ciclo();
  const ger = db.prepare("SELECT * FROM avaliacoes_observadas WHERE funcionario_id = ? AND tipo = 'gerencia' AND ciclo = ? AND status = 'concluida'").get(funcionarioId, c);
  if (!ger) throw erro(403, 'O comparativo com a autoavaliação só é liberado depois que a avaliação independente da gerência deste ciclo for concluída.');
  const auto = db.prepare('SELECT * FROM autoavaliacoes WHERE funcionario_id = ? AND ciclo = ?').all(funcionarioId, c);
  const prova = db.prepare("SELECT resultado FROM provas WHERE funcionario_id = ? AND status = 'finalizada' ORDER BY finalizada_em DESC LIMIT 1").get(funcionarioId);
  const porComp = json(prova?.resultado, {}).competencias || {};
  const obs = Object.fromEntries(json(ger.itens, []).filter(i => i.competencia_id && i.nivel).map(i => [i.competencia_id, i.nivel]));
  const comps = dadosCompetencias(db).competencias;
  const nivelProva = pc => pc == null ? null : pc < 40 ? 1 : pc < 60 ? 2 : pc < 75 ? 3 : 4; // conhecimento teórico não demonstra nível 5
  return comps.filter(k => auto.some(a => a.competencia_id === k.id) || porComp[k.id] || obs[k.id]).map(k => {
    const a = auto.find(x => x.competencia_id === k.id);
    const linha = { competencia: k.nome, autoavaliacao: a?.nao_sei ? 'não sabe' : a?.nivel ?? null, conhecimento: nivelProva(porComp[k.id]?.percentual), gerencia: obs[k.id] ?? null };
    const nums = [linha.autoavaliacao, linha.conhecimento, linha.gerencia].filter(v => typeof v === 'number');
    linha.divergencia = nums.length >= 2 && Math.max(...nums) - Math.min(...nums) >= 2 ? 'Oportunidade de conversa e feedback: as percepções divergem em 2 níveis ou mais (não é diagnóstico de personalidade).' : null;
    return linha;
  });
}

module.exports = { ciclo, blueprintDiagnostico, criarProva, iniciarProva, salvarResposta, finalizarProva, gerarPlanoParaProva, planoPublico, resultadoPublico, agendar, reagendarPorAusencia,
  disponibilizarProvas, indisponibilidade, almocoDe, revisaoHumana, criarSessaoAvaliacao, autenticarQuiosque, estadoQuiosque, salvarAutoavaliacao, comparativo, dadosCompetencias, usadasRecentemente, provaDoFuncionario };
