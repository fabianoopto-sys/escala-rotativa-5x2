'use strict';
// Mundial Talentos (proposta 1.6) — preferências de trabalho voluntárias, reflexões privadas, compartilhamento granular e revogável,
// PDI escolhido pelo colaborador e pedidos de esclarecimento.
// Garantias de desenho (testes T01–T18 em testes/talentos_fase4.test.js):
// • nada é obrigatório; pular não gera nota, pendência ou penalidade; ausência nunca vira zero;
// • respostas são DESCRITIVAS: sem soma, pontuação, tipo, perfil ou recomendação de cargo;
// • nenhuma informação daqui entra em ICP/IAP/IEM, ranking, promoção, salário, disciplina ou desligamento (não há fluxo nem API);
// • a liderança (gerência da loja da pessoa ou administração) só vê o que foi compartilhado e enquanto estiver compartilhado;
// • reflexões são sempre privadas; a trilha de acesso não registra conteúdo.
const T = require('../../conteudo/talentos');
const { agora, novoId, json, transacao } = require('../db');
const { erro } = require('../http');

const VALORES_ESPECIAIS = { depende: 'Depende da situação', nao_responder: 'Prefiro não responder' };
const ESCOPOS = ['preferencias', 'pdi'];
const CAMPOS_PDI = [
  ['objetivo', 'Objetivo escolhido por mim', true],
  ['comportamento', 'Comportamento observável e situação', false],
  ['evidencia_inicial', 'Evidência inicial e quantidade de oportunidades', false],
  ['apoio', 'Apoio e recursos que desejo receber', false],
  ['acao_prazo', 'Ação e prazo combinados', false],
  ['criterio_revisao', 'Critério de revisão e nova evidência', false],
];
const AVISO = 'Participação voluntária. Estas perguntas ajudam a combinar formas de trabalho e de aprendizagem; não são teste psicológico, '
  + 'não medem personalidade e não entram em notas, indicadores, ranking, promoção, salário ou disciplina. Você pode pular qualquer item, '
  + 'mudar respostas (a versão anterior fica no seu histórico) e decidir o que compartilhar com a liderança — e revogar quando quiser. '
  + 'Não registre informações de saúde, religião, vida familiar ou outros dados sensíveis.';

function garantirInstrumento(db) {
  const P = T.PREFERENCIAS;
  if (!db.prepare('SELECT 1 FROM tal_instrumentos WHERE codigo = ? AND versao = ?').get(P.instrumento, P.versao))
    db.prepare('INSERT INTO tal_instrumentos (id, codigo, versao, titulo, conteudo, status, criado_em) VALUES (?,?,?,?,?,?,?)')
      .run(novoId(), P.instrumento, P.versao, 'Preferências de trabalho (proposta 1.6)', JSON.stringify(P), 'rascunho', agora());
}
const instrumentoAprovado = db => { garantirInstrumento(db); const r = db.prepare("SELECT * FROM tal_instrumentos WHERE status = 'aprovado' ORDER BY aprovado_em DESC LIMIT 1").get(); return r ? { ...r, conteudo: json(r.conteudo) } : null; };
function instrumentos(db) {
  garantirInstrumento(db);
  return db.prepare('SELECT id, codigo, versao, titulo, status, aprovado_por, aprovado_em, criado_em, conteudo FROM tal_instrumentos ORDER BY criado_em DESC').all().map(i => ({ ...i, conteudo: json(i.conteudo) }));
}
// Aprovação: só a administração, com registro de que a validação jurídica/LGPD foi feita (texto livre, obrigatório).
function aprovarInstrumento(db, id, usuario, validacao) {
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração aprova o instrumento.');
  if (String(validacao || '').trim().length < 10) throw erro(422, 'Informe a validação jurídica/LGPD registrada (mínimo de 10 caracteres).');
  return transacao(db, () => {
    const i = db.prepare('SELECT * FROM tal_instrumentos WHERE id = ?').get(id);
    if (!i) throw erro(404, 'Instrumento não encontrado.');
    if (i.status !== 'rascunho') throw erro(409, 'Instrumento já aprovado ou arquivado.');
    db.prepare("UPDATE tal_instrumentos SET status = 'arquivado' WHERE codigo = ? AND status = 'aprovado'").run(i.codigo);
    db.prepare("UPDATE tal_instrumentos SET status = 'aprovado', aprovado_por = ?, aprovado_em = ? WHERE id = ?").run(usuario.nome || usuario.id, agora(), id);
    return { id, status: 'aprovado' };
  });
}

// Resumo LITERAL: para cada dimensão, os itens respondidos com o texto da resposta. Sem números agregados, sem classificação.
function resumoLiteral(instr, respostas) {
  const C = instr.conteudo, r = respostas || {};
  return Object.entries(C.dimensoes).map(([cod, d]) => ({
    dimensao: d.nome, dica_lideranca: d.dica,
    itens: C.itens.filter(i => i.dimensao === cod && r[i.id] != null).map(i => ({ texto: i.texto, resposta: VALORES_ESPECIAIS[r[i.id]] || C.escala[String(r[i.id])] })),
  })).filter(d => d.itens.length);
}
function validarRespostas(instr, respostas) {
  if (!respostas || typeof respostas !== 'object' || Array.isArray(respostas)) throw erro(400, 'Respostas inválidas.');
  const ids = new Set(instr.conteudo.itens.map(i => i.id)), out = {};
  for (const [k, v] of Object.entries(respostas)) {
    if (!ids.has(k)) throw erro(422, `Item desconhecido: ${String(k).slice(0, 20)}.`);
    if (v === null || v === '' || v === undefined) continue; // pulado
    if (!(Number.isInteger(v) && v >= 1 && v <= 5) && !VALORES_ESPECIAIS[v]) throw erro(422, 'Use 1 a 5, "depende" ou "nao_responder".');
    out[k] = v;
  }
  if (!Object.keys(out).length) throw erro(422, 'Nenhuma resposta para registrar. Pular não exige envio.');
  return out;
}
function responder(db, fid, respostas) {
  const instr = instrumentoAprovado(db);
  if (!instr) throw erro(409, 'O questionário de preferências ainda não foi disponibilizado pela administração.');
  const r = validarRespostas(instr, respostas);
  return transacao(db, () => {
    const v = (db.prepare('SELECT MAX(versao) v FROM tal_respostas WHERE funcionario_id = ? AND instrumento_id = ?').get(fid, instr.id).v || 0) + 1;
    db.prepare('INSERT INTO tal_respostas (id, funcionario_id, instrumento_id, versao, respostas, registrado_em) VALUES (?,?,?,?,?,?)').run(novoId(), fid, instr.id, v, JSON.stringify(r), agora());
    return { versao: v, respondidos: Object.keys(r).length };
  });
}
const ultimaResposta = (db, fid) => db.prepare('SELECT r.*, i.conteudo, i.versao AS versao_instrumento FROM tal_respostas r JOIN tal_instrumentos i ON i.id = r.instrumento_id WHERE r.funcionario_id = ? ORDER BY r.registrado_em DESC, r.versao DESC LIMIT 1').get(fid);

function refletir(db, fid, pergunta, texto) {
  if (!T.REFLEXOES.some(q => q.id === pergunta)) throw erro(422, 'Pergunta inválida.');
  const t = String(texto || '').trim();
  if (!t) throw erro(422, 'Escreva a reflexão ou simplesmente pule: ela é opcional.');
  if (t.length > 2000) throw erro(422, 'Reflexão muito longa (máximo de 2000 caracteres).');
  return transacao(db, () => {
    const v = (db.prepare('SELECT MAX(versao) v FROM tal_reflexoes WHERE funcionario_id = ? AND pergunta = ?').get(fid, pergunta).v || 0) + 1;
    db.prepare('INSERT INTO tal_reflexoes (id, funcionario_id, pergunta, versao, texto, registrado_em) VALUES (?,?,?,?,?,?)').run(novoId(), fid, pergunta, v, t, agora());
    return { pergunta, versao: v };
  });
}

const compartilhado = (db, fid, escopo) => !!db.prepare('SELECT 1 FROM tal_compartilhamentos WHERE funcionario_id = ? AND escopo = ? AND revogado_em IS NULL').get(fid, escopo);
function compartilhar(db, fid, escopo, ativo) {
  if (!ESCOPOS.includes(escopo)) throw erro(422, 'Escolha o que compartilhar: preferências ou PDI.');
  return transacao(db, () => {
    const atual = db.prepare('SELECT id FROM tal_compartilhamentos WHERE funcionario_id = ? AND escopo = ? AND revogado_em IS NULL').get(fid, escopo);
    if (ativo && !atual) db.prepare('INSERT INTO tal_compartilhamentos (id, funcionario_id, escopo, concedido_em) VALUES (?,?,?,?)').run(novoId(), fid, escopo, agora());
    if (!ativo && atual) db.prepare('UPDATE tal_compartilhamentos SET revogado_em = ? WHERE id = ?').run(agora(), atual.id);
    return { escopo, compartilhado: !!ativo };
  });
}

function validarPdi(campos) {
  const out = {};
  for (const [k, , obrig] of CAMPOS_PDI) {
    const v = String(campos?.[k] ?? '').trim();
    if (obrig && v.length < 5) throw erro(422, 'Descreva o objetivo que você escolheu (mínimo de 5 caracteres).');
    if (v.length > 1000) throw erro(422, 'Cada campo do PDI aceita até 1000 caracteres.');
    if (v) out[k] = v;
  }
  return out;
}
function salvarPdi(db, fid, { pdi_id, campos, situacao = 'ativo' } = {}) {
  if (!['ativo', 'concluido', 'encerrado'].includes(situacao)) throw erro(422, 'Situação inválida.');
  const c = validarPdi(campos);
  return transacao(db, () => {
    let id = pdi_id, v = 1;
    if (id) {
      const ult = db.prepare('SELECT MAX(versao) v, MAX(funcionario_id) f FROM tal_pdi WHERE pdi_id = ?').get(id);
      if (!ult.v || ult.f !== fid) throw erro(404, 'PDI não encontrado.');
      v = ult.v + 1;
    } else id = novoId();
    db.prepare('INSERT INTO tal_pdi (id, pdi_id, funcionario_id, versao, campos, situacao, registrado_em) VALUES (?,?,?,?,?,?,?)').run(novoId(), id, fid, v, JSON.stringify(c), situacao, agora());
    return { pdi_id: id, versao: v };
  });
}
function pdis(db, fid, { historico = false } = {}) {
  const todas = db.prepare('SELECT pdi_id, versao, campos, situacao, registrado_em FROM tal_pdi WHERE funcionario_id = ? ORDER BY registrado_em, versao').all(fid).map(p => ({ ...p, campos: json(p.campos, {}) }));
  const por = new Map(); for (const p of todas) { if (!por.has(p.pdi_id)) por.set(p.pdi_id, []); por.get(p.pdi_id).push(p); }
  return [...por.values()].map(vs => ({ ...vs[vs.length - 1], versoes: historico ? vs : vs.length }));
}
function mensagem(db, fid, { pdi_id = null, texto, tipo, autorId, papel }) {
  const t = String(texto || '').trim();
  if (t.length < 5 || t.length > 1000) throw erro(422, 'Escreva a mensagem (5 a 1000 caracteres).');
  if (pdi_id && !db.prepare('SELECT 1 FROM tal_pdi WHERE pdi_id = ? AND funcionario_id = ?').get(pdi_id, fid)) throw erro(404, 'PDI não encontrado.');
  const id = novoId();
  db.prepare('INSERT INTO tal_mensagens (id, funcionario_id, pdi_id, autor_id, papel, tipo, texto, criado_em) VALUES (?,?,?,?,?,?,?,?)').run(id, fid, pdi_id, autorId, papel, tipo, t, agora());
  return { id };
}
const mensagens = (db, fid) => db.prepare('SELECT id, pdi_id, papel, tipo, texto, criado_em FROM tal_mensagens WHERE funcionario_id = ? ORDER BY criado_em').all(fid);

// Tela pessoal (somente a própria pessoa).
function meu(db, fid) {
  const instr = instrumentoAprovado(db), ult = ultimaResposta(db, fid);
  const refl = db.prepare('SELECT pergunta, versao, texto, registrado_em FROM tal_reflexoes WHERE funcionario_id = ? ORDER BY pergunta, versao').all(fid);
  return {
    aviso: AVISO,
    instrumento: instr ? { id: instr.id, versao: instr.versao, escala: instr.conteudo.escala, opcoes_adicionais: VALORES_ESPECIAIS, dimensoes: instr.conteudo.dimensoes, itens: instr.conteudo.itens } : null,
    respostas: ult ? { versao: ult.versao, versao_instrumento: ult.versao_instrumento, registrado_em: ult.registrado_em, valores: json(ult.respostas, {}), resumo: resumoLiteral({ conteudo: json(ult.conteudo) }, json(ult.respostas, {})) } : null,
    historico_respostas: db.prepare('SELECT versao, registrado_em FROM tal_respostas WHERE funcionario_id = ? ORDER BY registrado_em DESC, versao DESC').all(fid),
    reflexoes: T.REFLEXOES.map(q => ({ ...q, versoes: refl.filter(r => r.pergunta === q.id) })),
    compartilhamentos: Object.fromEntries(ESCOPOS.map(e => [e, compartilhado(db, fid, e)])),
    pdi: { campos: CAMPOS_PDI.map(([id, rotulo, obrigatorio]) => ({ id, rotulo, obrigatorio })), planos: pdis(db, fid, { historico: true }) },
    mensagens: mensagens(db, fid),
  };
}

// Visão da liderança: SOMENTE o que está compartilhado agora. Reflexões nunca aparecem.
function visaoLideranca(db, fid) {
  const f = db.prepare('SELECT id, nome FROM funcionarios WHERE id = ?').get(fid);
  if (!f) throw erro(404, 'Funcionário não encontrado.');
  const out = { funcionario: f, compartilhado: { preferencias: false, pdi: false }, preferencias: null, pdi: null, mensagens: [],
    aviso: 'Somente o que a pessoa decidiu compartilhar. Preferências orientam a combinação de tarefas e de aprendizagem; não são desempenho e não podem ser usadas em avaliação, ranking, promoção, salário ou disciplina.' };
  if (compartilhado(db, fid, 'preferencias')) {
    const ult = ultimaResposta(db, fid);
    out.compartilhado.preferencias = true;
    out.preferencias = ult ? { registrado_em: ult.registrado_em, resumo: resumoLiteral({ conteudo: json(ult.conteudo) }, json(ult.respostas, {})) } : null;
  }
  if (compartilhado(db, fid, 'pdi')) {
    out.compartilhado.pdi = true;
    out.pdi = pdis(db, fid);
    out.mensagens = mensagens(db, fid).filter(m => m.pdi_id);
  }
  return out;
}
function comentarLideranca(db, fid, usuario, { pdi_id, texto }) {
  if (!pdi_id) throw erro(422, 'Indique o PDI.');
  if (!compartilhado(db, fid, 'pdi')) throw erro(403, 'O PDI não está compartilhado.');
  return mensagem(db, fid, { pdi_id, texto, tipo: 'comentario', autorId: usuario.id, papel: 'lideranca' });
}

module.exports = { AVISO, CAMPOS_PDI, VALORES_ESPECIAIS, garantirInstrumento, instrumentos, aprovarInstrumento, resumoLiteral, responder, refletir, compartilhar,
  compartilhado, salvarPdi, pdis, mensagem, meu, visaoLideranca, comentarLideranca };
