'use strict';
// Fase 4 — matrículas, retomada de atividades, prática observada com rubrica, requisitos de certificação e propostas de certificação.
// Estados SEPARADOS (critérios do lote 1.4, 06_FASES_4_5):
//   estudo concluído  = autodeclarado (acad_progresso) — nunca certifica sozinho;
//   avaliação aprovada = prova finalizada (snapshot imutável) com nota ≥ mínimo dos requisitos aprovados;
//   prática validada   = observação concluída por pessoa autorizada; P (sem oportunidade) fica PENDENTE e nunca vira zero; NA não conta;
//   apto               = requisitos APROVADOS do curso, todos atendidos agora.
// Certificado: só por proposta → conferência administrativa (outra pessoa) → emissão pela administração (numeração transacional).
// Nada aqui altera carreira, salário, promoção ou nível Júnior/Pleno/Sênior.
const AE = require('./academia_estrutura');
const certificados = require('./certificados');
const ACAD = require('./academia');
const D = require('../util/datas');
const { agora, novoId, json, transacao } = require('../db');
const { erro } = require('../http');

const NIVEIS_RUBRICA = [0, 1, 2, 'P', 'NA'];
const DIAS_REVISAO = [1, 3, 7, 15, 30];

function curso(db, id) {
  const c = db.prepare("SELECT * FROM acad_nos WHERE id = ? AND nivel = 'curso'").get(id);
  if (!c) throw erro(404, 'Curso não encontrado.');
  return c;
}
const cursoVisivel = (db, fid, cursoId) => AE.experiencia(db, fid).cursos.find(c => c.id === cursoId) || null;

// ---------- Matrículas ----------
function matricular(db, fid, cursoId, { origem, usuarioId }) {
  const c = curso(db, cursoId);
  if (c.status !== 'aprovado') throw erro(409, 'Só é possível matricular em curso aprovado.');
  if (origem === 'voluntaria' && !cursoVisivel(db, fid, cursoId)) throw erro(403, 'Curso não disponível para a sua função.');
  return transacao(db, () => {
    const atual = db.prepare("SELECT id, versao_curso FROM acad_matriculas WHERE funcionario_id = ? AND curso_id = ? AND status = 'ativa'").get(fid, cursoId);
    if (atual) return { id: atual.id, versao_curso: atual.versao_curso, ja_existia: true }; // reenvio idempotente
    const id = novoId();
    db.prepare('INSERT INTO acad_matriculas (id, funcionario_id, curso_id, versao_curso, origem, criada_por, criada_em) VALUES (?,?,?,?,?,?,?)').run(id, fid, cursoId, c.versao, origem, usuarioId || null, agora());
    return { id, versao_curso: c.versao, ja_existia: false };
  });
}
function encerrarMatricula(db, id, { fid = null, motivo }) {
  const m = db.prepare('SELECT * FROM acad_matriculas WHERE id = ?').get(id);
  if (!m || (fid && m.funcionario_id !== fid)) throw erro(404, 'Matrícula não encontrada.');
  if (m.status !== 'ativa') throw erro(409, 'Matrícula já encerrada.');
  if (fid && m.origem !== 'voluntaria') throw erro(403, 'Matrícula definida pela gestão: converse com a liderança.');
  db.prepare("UPDATE acad_matriculas SET status = 'encerrada', encerrada_em = ?, motivo_encerramento = ? WHERE id = ?").run(agora(), String(motivo || '').slice(0, 300) || null, id);
  return { id, status: 'encerrada' };
}
const matriculas = (db, fid) => db.prepare(`SELECT m.*, n.titulo AS curso, n.versao AS versao_atual FROM acad_matriculas m JOIN acad_nos n ON n.id = m.curso_id WHERE m.funcionario_id = ? ORDER BY m.criada_em DESC`).all(fid)
  .map(m => ({ ...m, curso_atualizado: m.status === 'ativa' && m.versao_atual !== m.versao_curso }));

// ---------- Retomada de atividade (formativa) ----------
function conteudoDisponivel(db, fid, conteudoId) {
  const c = db.prepare("SELECT id, versao, estrutura FROM conteudos WHERE id = ? AND status = 'aprovado'").get(conteudoId);
  if (!c || !AE.materialPermitido(db, fid, conteudoId)) throw erro(404, 'Conteúdo não disponível.');
  return c;
}
function salvarAtividade(db, fid, { conteudo_id, etapa, total, respostas, concluir }) {
  const c = conteudoDisponivel(db, fid, conteudo_id);
  const et = Number(etapa), tt = Number(total);
  if (!Number.isInteger(et) || !Number.isInteger(tt) || et < 0 || tt < 0 || tt > 200 || et > tt) throw erro(422, 'Etapa inválida.');
  const resp = respostas == null ? {} : respostas;
  if (typeof resp !== 'object' || Array.isArray(resp)) throw erro(422, 'Respostas inválidas.');
  const txt = JSON.stringify(resp);
  if (txt.length > 20000) throw erro(413, 'Respostas formativas muito longas.');
  const t = agora();
  db.prepare(`INSERT INTO acad_atividade_registros (funcionario_id, conteudo_id, versao, etapa, total, respostas_formativas, concluida_em, iniciado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?)
    ON CONFLICT(funcionario_id, conteudo_id, versao) DO UPDATE SET etapa = excluded.etapa, total = excluded.total, respostas_formativas = excluded.respostas_formativas,
      concluida_em = COALESCE(acad_atividade_registros.concluida_em, excluded.concluida_em), atualizado_em = excluded.atualizado_em`)
    .run(fid, c.id, c.versao, et, tt, txt, concluir ? t : null, t, t);
  return { conteudo_id: c.id, versao: c.versao, etapa: et, total: tt, concluida: !!concluir };
}
function atividade(db, fid, conteudoId) {
  const c = conteudoDisponivel(db, fid, conteudoId);
  const r = db.prepare('SELECT * FROM acad_atividade_registros WHERE funcionario_id = ? AND conteudo_id = ? AND versao = ?').get(fid, c.id, c.versao);
  const anterior = !r && db.prepare('SELECT MAX(versao) v FROM acad_atividade_registros WHERE funcionario_id = ? AND conteudo_id = ?').get(fid, c.id).v;
  return { conteudo_id: c.id, versao: c.versao, registro: r ? { ...r, respostas_formativas: json(r.respostas_formativas, {}) } : null,
    aviso: anterior ? `Este material foi atualizado (sua versão anterior era a ${anterior}). Comece pela nova versão; o registro anterior fica preservado.` : null };
}

// ---------- Requisitos de certificação ----------
function validarRequisitos(r) {
  const e = [];
  if (!r || typeof r !== 'object') throw erro(422, 'Requisitos inválidos.');
  const cert = r.certificado || {};
  if (!String(cert.titulo || '').trim()) e.push('Informe o título do certificado.');
  if (!['institucional', 'atendimento', 'tecnico', 'lideranca'].includes(cert.categoria)) e.push('Categoria inválida.');
  if (!['participacao', 'conclusao', 'competencia_tecnica', 'excelencia_profissional'].includes(cert.natureza)) e.push('Natureza inválida.');
  if (!(Number(cert.carga_horaria) > 0 && Number(cert.carga_horaria) <= 200)) e.push('Carga horária entre 1 e 200 horas.');
  if (r.prova != null) {
    if (!ACAD.MODULOS[r.prova.modulo]) e.push('Módulo da avaliação inválido.');
    if (!(Number.isFinite(r.prova.nota_min) && r.prova.nota_min >= 50 && r.prova.nota_min <= 100)) e.push('Nota mínima da avaliação entre 50 e 100.');
  }
  if (r.pratica != null) {
    if (![1, 2].includes(r.pratica.nivel_min)) e.push('Nível mínimo da prática: 1 ou 2.');
    const cr = Array.isArray(r.pratica.criterios) ? r.pratica.criterios : [];
    if (cr.length < 1 || cr.length > 15) e.push('A prática precisa de 1 a 15 critérios observáveis.');
    const ids = new Set();
    for (const c of cr) { if (!/^[a-z0-9_-]{1,20}$/i.test(c?.id || '') || ids.has(c.id)) e.push('Critério com identificador inválido ou repetido.'); ids.add(c?.id); if (String(c?.texto || '').trim().length < 5) e.push('Descreva cada critério.'); }
  }
  // Competência não se atesta por autodeclaração: naturezas de competência exigem avaliação ou prática.
  if (['competencia_tecnica', 'excelencia_profissional'].includes(cert.natureza) && r.prova == null && r.pratica == null) e.push('Certificação de competência exige avaliação ou prática observada.');
  if (r.estudo !== true && r.prova == null && r.pratica == null) e.push('Defina pelo menos um requisito.');
  if (e.length) throw erro(422, 'Requisitos inválidos.', { erros: [...new Set(e)] });
  return { estudo: r.estudo === true, prova: r.prova ? { modulo: r.prova.modulo, nota_min: Number(r.prova.nota_min) } : null,
    pratica: r.pratica ? { nivel_min: r.pratica.nivel_min, criterios: r.pratica.criterios.map(c => ({ id: c.id, texto: String(c.texto).trim() })) } : null,
    certificado: { titulo: String(cert.titulo).trim(), categoria: cert.categoria, natureza: cert.natureza, carga_horaria: Number(cert.carga_horaria) } };
}
function salvarRequisitos(db, cursoId, requisitos, usuario) {
  curso(db, cursoId);
  const r = validarRequisitos(requisitos);
  return transacao(db, () => {
    const rasc = db.prepare("SELECT id FROM acad_requisitos_cert WHERE curso_id = ? AND status = 'rascunho'").get(cursoId);
    if (rasc) { db.prepare('UPDATE acad_requisitos_cert SET requisitos = ? WHERE id = ?').run(JSON.stringify(r), rasc.id); return { id: rasc.id }; }
    const v = (db.prepare('SELECT MAX(versao) v FROM acad_requisitos_cert WHERE curso_id = ?').get(cursoId).v || 0) + 1, id = novoId();
    db.prepare('INSERT INTO acad_requisitos_cert (id, curso_id, versao, requisitos, criado_por, criado_em) VALUES (?,?,?,?,?,?)').run(id, cursoId, v, JSON.stringify(r), usuario?.id || null, agora());
    return { id, versao: v };
  });
}
function aprovarRequisitos(db, id, usuario) {
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração aprova requisitos de certificação.');
  return transacao(db, () => {
    const r = db.prepare('SELECT * FROM acad_requisitos_cert WHERE id = ?').get(id);
    if (!r) throw erro(404, 'Requisitos não encontrados.');
    if (r.status !== 'rascunho') throw erro(409, 'Requisitos já aprovados ou arquivados.');
    db.prepare("UPDATE acad_requisitos_cert SET status = 'arquivado' WHERE curso_id = ? AND status = 'aprovado'").run(r.curso_id);
    db.prepare("UPDATE acad_requisitos_cert SET status = 'aprovado', aprovado_por = ?, aprovado_em = ? WHERE id = ?").run(usuario.id, agora(), id);
    return { id, status: 'aprovado' };
  });
}
const requisitosVigentes = (db, cursoId) => { const r = db.prepare("SELECT * FROM acad_requisitos_cert WHERE curso_id = ? AND status = 'aprovado'").get(cursoId); return r ? { ...r, requisitos: json(r.requisitos) } : null; };
const requisitosDoCurso = (db, cursoId) => db.prepare('SELECT * FROM acad_requisitos_cert WHERE curso_id = ? ORDER BY versao DESC').all(cursoId).map(r => ({ ...r, requisitos: json(r.requisitos) }));

// ---------- Prática observada ----------
function iniciarPratica(db, fid, cursoId, avaliador) {
  const req = requisitosVigentes(db, cursoId);
  if (!req?.requisitos.pratica) throw erro(409, 'O curso não tem prática observada nos requisitos aprovados.');
  const id = novoId();
  db.prepare('INSERT INTO acad_praticas (id, funcionario_id, curso_id, avaliador_id, criterios, criada_em) VALUES (?,?,?,?,?,?)')
    .run(id, fid, cursoId, avaliador.id, JSON.stringify({ requisitos_id: req.id, nivel_min: req.requisitos.pratica.nivel_min, itens: req.requisitos.pratica.criterios }), agora());
  return { id };
}
function registrarPratica(db, id, avaliador, { niveis, evidencias, concluir }) {
  const p = db.prepare('SELECT * FROM acad_praticas WHERE id = ?').get(id);
  if (!p) throw erro(404, 'Prática não encontrada.');
  if (p.status === 'concluida') throw erro(409, 'Prática concluída é imutável.');
  if (p.avaliador_id !== avaliador.id && avaliador.papel !== 'admin') throw erro(403, 'Somente quem iniciou a observação a registra.');
  const crit = json(p.criterios).itens, n = {};
  for (const c of crit) { const v = niveis?.[c.id]; if (v === undefined || v === null || v === '') continue; if (!NIVEIS_RUBRICA.includes(v)) throw erro(422, 'Use 0, 1, 2, P (sem oportunidade) ou NA (não se aplica).'); n[c.id] = v; }
  if (concluir) {
    if (crit.some(c => n[c.id] === undefined)) throw erro(422, 'Registre todos os critérios (use P quando não houve oportunidade).');
    if (String(evidencias || '').trim().length < 10) throw erro(422, 'Descreva a evidência observada (situação, data e o que foi visto), sem dados de clientes.');
  }
  db.prepare('UPDATE acad_praticas SET niveis = ?, evidencias = ?, status = ?, concluida_em = ? WHERE id = ?')
    .run(JSON.stringify(n), String(evidencias || '').slice(0, 3000) || null, concluir ? 'concluida' : 'rascunho', concluir ? agora() : null, id);
  return { id, status: concluir ? 'concluida' : 'rascunho' };
}
// Situação de uma prática concluída frente ao nível mínimo. P → pendente (não é reprovação nem zero); NA não conta.
function situacaoPratica(niveis, itens, nivelMin) {
  const vals = itens.map(c => niveis[c.id]), contam = vals.filter(v => v !== 'NA');
  if (!contam.length) return 'sem_criterio_aplicavel';
  if (contam.some(v => v === 'P')) return 'pendente';
  return contam.every(v => v >= nivelMin) ? 'validada' : 'em_desenvolvimento';
}

// ---------- Estado consolidado ----------
function estado(db, fid, cursoId) {
  const c = curso(db, cursoId), req = requisitosVigentes(db, cursoId);
  const aulas = db.prepare("WITH RECURSIVE d(id) AS (SELECT id FROM acad_nos WHERE pai_id = ? UNION ALL SELECT n.id FROM acad_nos n JOIN d ON n.pai_id = d.id) SELECT n.id FROM acad_nos n JOIN d ON d.id = n.id WHERE n.nivel = 'aula' AND n.status = 'aprovado'").all(cursoId).map(a => a.id);
  const feitas = aulas.length ? db.prepare(`SELECT COUNT(*) n FROM acad_progresso WHERE funcionario_id = ? AND status = 'concluida' AND no_id IN (${aulas.map(() => '?').join(',')})`).get(fid, ...aulas).n : 0;
  const estudo = { aulas: aulas.length, concluidas: feitas, concluido: aulas.length > 0 && feitas === aulas.length, natureza: 'autodeclarado' };
  const R = req?.requisitos;
  let avaliacao = { exigida: !!R?.prova, aprovada: false, nota: null, prova_id: null };
  if (R?.prova) {
    const p = db.prepare("SELECT id, nota, finalizada_em FROM provas WHERE funcionario_id = ? AND modulo = ? AND status = 'finalizada' AND pendente_revisao = 0 AND nota IS NOT NULL ORDER BY nota DESC, finalizada_em DESC LIMIT 1").get(fid, R.prova.modulo);
    if (p) avaliacao = { ...avaliacao, nota: p.nota, prova_id: p.id, finalizada_em: p.finalizada_em, aprovada: p.nota >= R.prova.nota_min };
  }
  let pratica = { exigida: !!R?.pratica, situacao: 'sem_registro', pratica_id: null };
  if (R?.pratica) {
    const p = db.prepare("SELECT * FROM acad_praticas WHERE funcionario_id = ? AND curso_id = ? AND status = 'concluida' ORDER BY concluida_em DESC LIMIT 1").get(fid, cursoId);
    if (p) { const cr = json(p.criterios); pratica = { ...pratica, pratica_id: p.id, concluida_em: p.concluida_em, situacao: cr.requisitos_id === req.id ? situacaoPratica(json(p.niveis, {}), cr.itens, cr.nivel_min) : 'criterios_desatualizados' }; }
  }
  const faltando = [];
  if (!req) faltando.push('Requisitos de certificação ainda não aprovados pela administração.');
  else {
    if (R.estudo && !estudo.concluido) faltando.push(`Estudo: ${feitas} de ${aulas.length} aulas concluídas.`);
    if (R.prova && !avaliacao.aprovada) faltando.push(avaliacao.prova_id ? `Avaliação abaixo do mínimo (${R.prova.nota_min}).` : 'Avaliação ainda não realizada.');
    if (R.pratica && pratica.situacao !== 'validada') faltando.push({ sem_registro: 'Prática observada ainda não registrada.', pendente: 'Prática pendente: há critério sem oportunidade de observação (não é reprovação).', em_desenvolvimento: 'Prática em desenvolvimento: algum critério abaixo do nível mínimo.', criterios_desatualizados: 'A prática registrada usa critérios de uma versão anterior.', sem_criterio_aplicavel: 'Nenhum critério aplicável foi observado.' }[pratica.situacao]);
  }
  const matr = db.prepare("SELECT id, versao_curso, origem, criada_em FROM acad_matriculas WHERE funcionario_id = ? AND curso_id = ? AND status = 'ativa'").get(fid, cursoId) || null;
  return { curso: { id: c.id, titulo: c.titulo, versao: c.versao }, matricula: matr, requisitos: req ? { id: req.id, versao: req.versao, ...R } : null,
    estudo, avaliacao, pratica, apto: !!req && !faltando.length, faltando,
    observacao: 'Estados independentes. "Apto" indica requisitos atendidos; o certificado só existe depois da proposta, da conferência e da emissão pela administração. Não altera carreira nem salário.' };
}

// ---------- Propostas de certificação ----------
function propor(db, fid, cursoId, usuario) {
  if (usuario.funcionario_id && usuario.funcionario_id === fid) throw erro(403, 'Ninguém propõe a própria certificação.');
  return transacao(db, () => {
    const e = estado(db, fid, cursoId);
    if (!e.apto) throw erro(409, 'Requisitos não atendidos.', { faltando: e.faltando });
    const aberta = db.prepare("SELECT id, status FROM cert_propostas WHERE funcionario_id = ? AND curso_id = ? AND status IN ('proposta', 'conferida')").get(fid, cursoId);
    if (aberta) return { id: aberta.id, status: aberta.status, ja_existia: true };
    const id = novoId();
    db.prepare('INSERT INTO cert_propostas (id, funcionario_id, curso_id, requisitos_id, evidencias, proposta_por, proposta_em) VALUES (?,?,?,?,?,?,?)')
      .run(id, fid, cursoId, e.requisitos.id, JSON.stringify({ estudo: e.estudo, avaliacao: e.avaliacao, pratica: e.pratica, versao_curso: e.curso.versao }), usuario.id, agora());
    return { id, status: 'proposta', ja_existia: false };
  });
}
function proposta(db, id) { const p = db.prepare('SELECT * FROM cert_propostas WHERE id = ?').get(id); if (!p) throw erro(404, 'Proposta não encontrada.'); return p; }
function conferir(db, id, usuario) {
  if (usuario.papel !== 'admin') throw erro(403, 'Somente a administração confere propostas.');
  return transacao(db, () => {
    const p = proposta(db, id);
    if (p.status !== 'proposta') throw erro(409, `Proposta em situação "${p.status}".`);
    if (p.proposta_por === usuario.id) throw erro(403, 'A conferência precisa ser feita por outra pessoa da administração (segregação de funções).');
    const e = estado(db, p.funcionario_id, p.curso_id);
    if (!e.apto || e.requisitos.id !== p.requisitos_id) throw erro(409, 'Os requisitos deixaram de ser atendidos ou mudaram de versão. Recuse e registre nova proposta.', { faltando: e.faltando });
    db.prepare("UPDATE cert_propostas SET status = 'conferida', conferida_por = ?, conferida_em = ? WHERE id = ?").run(usuario.id, agora(), id);
    return { id, status: 'conferida' };
  });
}
function emitir(db, id, usuario, { concluido_em } = {}) {
  if (usuario.papel !== 'admin') throw erro(403, 'Somente a administração emite certificados.');
  return transacao(db, () => {
    const p = proposta(db, id);
    if (p.status === 'emitida') return { id, status: 'emitida', numero: p.certificado_numero, ja_existia: true }; // reenvio idempotente
    if (p.status !== 'conferida') throw erro(409, 'Só propostas conferidas podem ser emitidas.');
    const req = db.prepare('SELECT requisitos FROM acad_requisitos_cert WHERE id = ?').get(p.requisitos_id), C = json(req.requisitos).certificado;
    const anterior = db.prepare("SELECT c.numero FROM cert_propostas x JOIN certificados c ON c.numero = x.certificado_numero WHERE x.funcionario_id = ? AND x.curso_id = ? AND x.status = 'emitida' AND c.status = 'emitido' ORDER BY c.sequencia DESC LIMIT 1").get(p.funcionario_id, p.curso_id);
    const c = certificados.emitir(db, { funcionarioId: p.funcionario_id, titulo: C.titulo, categoria: C.categoria, natureza: C.natureza, cargaHoraria: C.carga_horaria,
      concluidoEm: concluido_em || D.hoje(), anteriorNumero: anterior?.numero || null, usuarioId: usuario.id, aprovadoPor: p.conferida_por });
    db.prepare("UPDATE cert_propostas SET status = 'emitida', decidida_por = ?, decidida_em = ?, certificado_numero = ? WHERE id = ?").run(usuario.id, agora(), c.numero, id);
    return { id, status: 'emitida', numero: c.numero };
  });
}
function recusar(db, id, usuario, motivo) {
  if (usuario.papel !== 'admin') throw erro(403, 'Somente a administração recusa propostas.');
  if (String(motivo || '').trim().length < 10) throw erro(422, 'Explique o motivo da recusa (mínimo de 10 caracteres).');
  const p = proposta(db, id);
  if (!['proposta', 'conferida'].includes(p.status)) throw erro(409, `Proposta em situação "${p.status}".`);
  db.prepare("UPDATE cert_propostas SET status = 'recusada', decidida_por = ?, decidida_em = ?, motivo = ? WHERE id = ?").run(usuario.id, agora(), String(motivo).trim().slice(0, 1000), id);
  return { id, status: 'recusada' };
}
function propostas(db, { lojaId = null, status = null } = {}) {
  const cond = ['1=1'], args = [];
  if (lojaId) { cond.push('f.estabelecimento_id = ?'); args.push(lojaId); }
  if (status) { cond.push('p.status = ?'); args.push(status); }
  return db.prepare(`SELECT p.id, p.funcionario_id, f.nome, f.estabelecimento_id, p.curso_id, n.titulo AS curso, p.status, p.proposta_em, p.conferida_em, p.decidida_em, p.certificado_numero, p.motivo, p.evidencias
    FROM cert_propostas p JOIN funcionarios f ON f.id = p.funcionario_id JOIN acad_nos n ON n.id = p.curso_id WHERE ${cond.join(' AND ')} ORDER BY p.proposta_em DESC LIMIT 300`).all(...args).map(p => ({ ...p, evidencias: json(p.evidencias, {}) }));
}

// ---------- Revisões espaçadas opcionais ----------
function programarRevisoes(db, fid, noId, dias) {
  const lista = [...new Set(Array.isArray(dias) ? dias : [])];
  if (!lista.length || lista.some(d => !DIAS_REVISAO.includes(d))) throw erro(422, 'Escolha entre 1, 3, 7, 15 e 30 dias.');
  const prog = db.prepare("SELECT concluido_em FROM acad_progresso WHERE funcionario_id = ? AND no_id = ? AND status = 'concluida'").get(fid, noId);
  if (!prog) throw erro(409, 'Conclua a aula antes de programar revisões.');
  const base = D.hoje(), t = agora();
  for (const d of lista) db.prepare('INSERT INTO acad_revisoes (id, funcionario_id, no_id, dias, previsto_para, criada_em) VALUES (?,?,?,?,?,?) ON CONFLICT(funcionario_id, no_id, dias) DO NOTHING').run(novoId(), fid, noId, d, D.somarDias(base, d), t);
  return revisoes(db, fid);
}
const revisoes = (db, fid) => db.prepare('SELECT r.id, r.no_id, n.titulo, r.dias, r.previsto_para, r.feita_em FROM acad_revisoes r JOIN acad_nos n ON n.id = r.no_id WHERE r.funcionario_id = ? ORDER BY r.previsto_para').all(fid);
function marcarRevisao(db, fid, id) {
  const r = db.prepare('SELECT * FROM acad_revisoes WHERE id = ? AND funcionario_id = ?').get(id, fid);
  if (!r) throw erro(404, 'Revisão não encontrada.');
  if (!r.feita_em) db.prepare('UPDATE acad_revisoes SET feita_em = ? WHERE id = ?').run(agora(), id);
  return { id, feita: true };
}

module.exports = { NIVEIS_RUBRICA, DIAS_REVISAO, matricular, encerrarMatricula, matriculas, salvarAtividade, atividade, validarRequisitos, salvarRequisitos, aprovarRequisitos,
  requisitosVigentes, requisitosDoCurso, iniciarPratica, registrarPratica, situacaoPratica, estado, propor, conferir, emitir, recusar, propostas, programarRevisoes, revisoes, marcarRevisao };
