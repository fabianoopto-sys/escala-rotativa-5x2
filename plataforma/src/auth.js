'use strict';
// Autenticação (scrypt), sessões com cookie HttpOnly, CSRF, papéis e escopo por estabelecimento.
const crypto = require('node:crypto');
const { erro } = require('./http');
const { agora, novoId } = require('./db');

const PAPEIS = ['admin', 'gerente', 'avaliador', 'funcionario'];
const HORAS_SESSAO = { web: 8, quiosque: 2 };
const MAX_FALHAS = 5, MINUTOS_BLOQUEIO = 15;

function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(senha), sal, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${sal.toString('base64')}$${h.toString('base64')}`;
}
function conferirSenha(senha, armazenado) {
  const [alg, sal, h] = String(armazenado || '').split('$');
  if (alg !== 'scrypt' || !sal || !h) return false;
  const calc = crypto.scryptSync(String(senha), Buffer.from(sal, 'base64'), 64, { N: 16384, r: 8, p: 1 });
  const esperado = Buffer.from(h, 'base64');
  return esperado.length === calc.length && crypto.timingSafeEqual(esperado, calc);
}
function senhaForte(s) { return typeof s === 'string' && s.length >= 10 && /[a-zA-Z]/.test(s) && /\d/.test(s); }
const sha256 = v => crypto.createHash('sha256').update(String(v)).digest('hex');
const tokenAleatorio = (n = 32) => crypto.randomBytes(n).toString('base64url');

function criarSessao(db, usuario, { tipo = 'web', funcionarioId = null, sessaoAvaliacaoId = null } = {}) {
  const token = tokenAleatorio(), csrf = tokenAleatorio(18);
  const expira = new Date(Date.now() + HORAS_SESSAO[tipo] * 3600e3).toISOString();
  db.prepare('INSERT INTO sessoes (token_hash, usuario_id, tipo, csrf, funcionario_id, sessao_avaliacao_id, criada_em, expira_em) VALUES (?,?,?,?,?,?,?,?)')
    .run(sha256(token), usuario.id, tipo, csrf, funcionarioId, sessaoAvaliacaoId, agora(), expira);
  return { token, csrf, expira };
}

function cookieSessao(ctx, token, expira) {
  const seguro = ctx.https ? '; Secure' : '';
  const valor = token ? `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Expires=${new Date(expira).toUTCString()}${seguro}` : `sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${seguro}`;
  ctx.res.setHeader('Set-Cookie', valor);
}

let hashFicticio = null;
const HASH_FICTICIO = () => (hashFicticio ||= hashSenha('senha-ficticia-para-tempo-constante'));
function login(db, ctx, loginNome, senha) {
  const u = db.prepare('SELECT * FROM usuarios WHERE login = ?').get(String(loginNome || ''));
  const falhar = () => { throw erro(401, 'Usuário ou senha incorretos.'); };
  if (!u || !u.ativo) { conferirSenha(senha, HASH_FICTICIO()); falhar(); } // mesmo custo (um scrypt) para login inexistente
  if (u.bloqueado_ate && u.bloqueado_ate > agora()) throw erro(429, `Acesso temporariamente bloqueado por tentativas incorretas. Tente após ${new Date(u.bloqueado_ate).toLocaleTimeString('pt-BR')}.`);
  if (!conferirSenha(senha, u.senha_hash)) {
    const falhas = u.falhas + 1;
    const bloqueio = falhas >= MAX_FALHAS ? new Date(Date.now() + MINUTOS_BLOQUEIO * 60e3).toISOString() : null;
    db.prepare('UPDATE usuarios SET falhas = ?, bloqueado_ate = ? WHERE id = ?').run(bloqueio ? 0 : falhas, bloqueio, u.id);
    registrar(db, ctx, 'login_falhou', 'usuario', u.id, { falhas });
    falhar();
  }
  db.prepare('UPDATE usuarios SET falhas = 0, bloqueado_ate = NULL WHERE id = ?').run(u.id);
  return u;
}

function carregarSessao(db, ctx) {
  const token = ctx.cookies.sid;
  if (!token) return null;
  const s = db.prepare('SELECT * FROM sessoes WHERE token_hash = ? AND encerrada = 0').get(sha256(token));
  if (!s || s.expira_em < agora()) return null;
  const u = db.prepare('SELECT id, login, nome, papel, funcionario_id, estabelecimento_id, ativo, trocar_senha, pref_estabelecimento FROM usuarios WHERE id = ?').get(s.usuario_id);
  if (!u || !u.ativo) return null;
  return { sessao: s, usuario: u };
}

function encerrarSessao(db, ctx) {
  if (ctx.cookies.sid) db.prepare('UPDATE sessoes SET encerrada = 1 WHERE token_hash = ?').run(sha256(ctx.cookies.sid));
  cookieSessao(ctx, null);
}

// Middleware: exige sessão web (não quiosque) e um dos papéis informados.
function exigir(...papeis) {
  return ctx => {
    const s = carregarSessao(ctx.db, ctx);
    if (!s) throw erro(401, 'Sessão expirada. Entre novamente.');
    if (s.sessao.tipo === 'quiosque') throw erro(403, 'Sessão de avaliação não tem acesso a esta área.');
    if (papeis.length && !papeis.includes(s.usuario.papel)) throw erro(403, 'Seu perfil não tem permissão para esta ação.');
    // Troca de senha obrigatória (senha provisória definida pela administração): exigida no SERVIDOR, não só na tela.
    if (s.usuario.trocar_senha && !['/api/senha', '/api/logout'].includes(ctx.url?.pathname)) throw erro(403, 'Troque a senha provisória antes de continuar.', { trocarSenha: true });
    conferirCsrf(ctx, s.sessao);
    ctx.usuario = s.usuario; ctx.sessao = s.sessao;
  };
}
// Middleware do modo avaliação: somente a sessão de quiosque do próprio funcionário.
function exigirQuiosque() {
  return ctx => {
    const s = carregarSessao(ctx.db, ctx);
    if (!s || s.sessao.tipo !== 'quiosque') throw erro(401, 'Sessão de avaliação encerrada ou expirada.');
    conferirCsrf(ctx, s.sessao);
    ctx.usuario = s.usuario; ctx.sessao = s.sessao; ctx.funcionarioId = s.sessao.funcionario_id;
  };
}
function conferirCsrf(ctx, sessao) {
  if (['POST', 'PUT', 'DELETE'].includes(ctx.req.method)) {
    const h = ctx.req.headers['x-csrf'] || '';
    const a = Buffer.from(String(h)), b = Buffer.from(sessao.csrf);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw erro(403, 'Token de segurança inválido. Recarregue a página.');
  }
}

// Escopo: admin vê tudo; gerente/avaliador com estabelecimento definido veem só o seu; funcionário só a si.
function podeVerFuncionario(db, usuario, funcionarioId) {
  if (usuario.papel === 'admin') return true;
  if (usuario.papel === 'funcionario') return usuario.funcionario_id === funcionarioId;
  const f = db.prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(funcionarioId);
  if (!f) return false;
  return !usuario.estabelecimento_id || usuario.estabelecimento_id === f.estabelecimento_id;
}
function garantirAcessoFuncionario(ctx, funcionarioId) {
  if (!podeVerFuncionario(ctx.db, ctx.usuario, funcionarioId)) throw erro(403, 'Sem acesso aos dados deste funcionário.');
}
function filtroEstabelecimento(usuario, coluna = 'f.estabelecimento_id') {
  if (usuario.papel === 'admin' || !usuario.estabelecimento_id) return { sql: '1=1', args: [] };
  return { sql: `${coluna} = ?`, args: [usuario.estabelecimento_id] };
}

function registrar(db, ctx, acao, entidade, entidadeId, detalhes) {
  db.prepare('INSERT INTO auditoria (quando, usuario_id, acao, entidade, entidade_id, detalhes, ip) VALUES (?,?,?,?,?,?,?)')
    .run(agora(), ctx?.usuario?.id || null, acao, entidade || null, entidadeId || null, detalhes ? JSON.stringify(detalhes) : null, ctx?.ip || null);
}

function criarUsuario(db, { login: l, nome, senha, papel, funcionarioId = null, estabelecimentoId = null, trocarSenha = false }) {
  if (!PAPEIS.includes(papel)) throw erro(400, 'Papel inválido.');
  if (!senhaForte(senha)) throw erro(400, 'A senha precisa ter pelo menos 10 caracteres, com letras e números.');
  const id = novoId();
  db.prepare('INSERT INTO usuarios (id, login, nome, senha_hash, papel, funcionario_id, estabelecimento_id, trocar_senha, criado_em) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, l, nome, hashSenha(senha), papel, funcionarioId, estabelecimentoId, trocarSenha ? 1 : 0, agora());
  return id;
}

module.exports = { PAPEIS, hashSenha, conferirSenha, senhaForte, sha256, tokenAleatorio, criarSessao, cookieSessao, login, carregarSessao,
  encerrarSessao, exigir, exigirQuiosque, podeVerFuncionario, garantirAcessoFuncionario, filtroEstabelecimento, registrar, criarUsuario };
