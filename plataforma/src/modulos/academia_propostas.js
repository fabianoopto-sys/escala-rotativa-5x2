'use strict';
// Academia 1.3 (D-A7): a gerência CONSULTA e PROPÕE melhorias; edição, aprovação, publicação, importação e liberações são da administração.
// A proposta é um registro imutável (texto, autor, item); a administração responde uma única vez ("acolhida" ou "recusada").
// Acolher uma proposta NÃO altera conteúdo algum: a mudança, se houver, é feita pela administração no editor (nova versão, revisão e aprovação).
const { agora, novoId } = require('../db');
const { erro } = require('../http');

const TIPOS = ['no', 'material', 'questao', 'geral'];
const STATUS = { aberta: 'Aberta', acolhida: 'Acolhida', recusada: 'Recusada' };

function localizarItem(db, tipo, ref) {
  if (tipo === 'geral') return { ref: null, titulo: null };
  if (!(typeof ref === 'string' && ref.trim())) throw erro(422, 'Informe o item (chave do item da estrutura ou código do material/questão).');
  const r = ref.trim();
  const row = tipo === 'no' ? db.prepare('SELECT chave AS ref, titulo FROM acad_nos WHERE chave = ? OR id = ?').get(r, r)
    : tipo === 'material' ? db.prepare('SELECT codigo AS ref, titulo FROM conteudos WHERE codigo = ? OR id = ?').get(r, r)
      : db.prepare('SELECT codigo AS ref, enunciado AS titulo FROM questoes WHERE codigo = ? OR id = ?').get(r, r);
  if (!row || !row.ref) throw erro(404, 'Item não encontrado.');
  return { ref: row.ref, titulo: String(row.titulo || '').slice(0, 200) };
}

function propor(db, d = {}, usuario) {
  if (!['gerente', 'admin'].includes(usuario?.papel)) throw erro(403, 'Somente a gestão registra propostas de melhoria.');
  if (!TIPOS.includes(d.item_tipo)) throw erro(422, 'Tipo de item inválido.');
  const texto = typeof d.texto === 'string' ? d.texto.trim() : '';
  if (texto.length < 15 || texto.length > 4000) throw erro(422, 'Descreva a melhoria proposta (15 a 4.000 caracteres): o que mudar e por quê.');
  const it = localizarItem(db, d.item_tipo, d.item_ref);
  const id = novoId();
  db.prepare('INSERT INTO acad_propostas (id, item_tipo, item_ref, item_titulo, texto, autor_id, autor_nome, estabelecimento_id, criada_em) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, d.item_tipo, it.ref, it.titulo, texto, usuario.id, usuario.nome || null, usuario.estabelecimento_id || null, agora());
  return { id, status: 'aberta' };
}

// Administração: todas. Gerência: as próprias (não vê propostas de outras lojas).
function listar(db, usuario, { status } = {}) {
  const cond = [], args = [];
  if (usuario?.papel !== 'admin') { cond.push('autor_id = ?'); args.push(usuario?.id || ''); }
  if (status && STATUS[status]) { cond.push('status = ?'); args.push(status); }
  return db.prepare(`SELECT * FROM acad_propostas ${cond.length ? 'WHERE ' + cond.join(' AND ') : ''} ORDER BY criada_em DESC LIMIT 500`).all(...args);
}

function responder(db, id, d = {}, usuario) {
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração responde às propostas.');
  if (!['acolhida', 'recusada'].includes(d.status)) throw erro(422, 'Resposta inválida (acolhida ou recusada).');
  const resposta = typeof d.resposta === 'string' ? d.resposta.trim() : '';
  if (resposta.length < 10) throw erro(422, 'Registre a resposta (mínimo 10 caracteres).');
  const p = db.prepare('SELECT status FROM acad_propostas WHERE id = ?').get(id);
  if (!p) throw erro(404, 'Proposta não encontrada.');
  if (p.status !== 'aberta') throw erro(409, 'Esta proposta já foi respondida.');
  db.prepare('UPDATE acad_propostas SET status = ?, resposta = ?, respondida_por = ?, respondida_por_id = ?, respondida_em = ? WHERE id = ?')
    .run(d.status, resposta, usuario.nome || null, usuario.id, agora(), id);
  return { id, status: d.status };
}

module.exports = { TIPOS, STATUS, propor, listar, responder };
