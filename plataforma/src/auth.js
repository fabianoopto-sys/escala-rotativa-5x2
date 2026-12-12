'use strict';
// Autenticação (scrypt), sessões com cookie HttpOnly, CSRF, papéis e escopo por estabelecimento.
const crypto = require('node:crypto');
const { erro } = require('./http');
const { agora, novoId } = require('./db');

const PAPEIS = ['admin', 'gerente', 'avaliador', 'funcionario'];
const HORAS_SESSAO = { web: 8, quiosque: 2 };
const MAX_FALHAS = 5, MINUTOS_BLOQUEIO = 15;
// Limites de tentativas (revisão independente RC1, item 30), conferidos ANTES do scrypt (protege a CPU):
// por aparelho (IP) e por par login+IP, em memória. O bloqueio da conta no banco só ocorre com muitas falhas vindas de vários aparelhos,
// para que alguém na rede não consiga manter a conta de outra pessoa bloqueada. Login inexistente segue as mesmas regras (não revela existência).
const MAX_POR_IP = 20, MAX_POR_PAR = MAX_FALHAS, MAX_CONTA = 50, JANELA_MS = MINUTOS_BLOQUEIO * 60e3;
// Senha provisória de 4 números (decisão de 12/12/2026, para facilitar o primeiro acesso). Só vale com troca obrigatória;
// por ser curta, a conta ainda não ativada é travada após poucas falhas até a administração gerar uma senha provisória nova.
const MAX_CONTA_PROVISORIA = 10, BLOQUEIO_ATE_REDEFINIR = '9999-12-31T23:59:59.999Z';
const pinProvisorio = s => typeof s === 'string' && /^\d{4}$/.test(s);
const limites = { ip: new Map(), par: new Map(), conhecidos: new Map() };
// Aparelho compartilhado (revisão RC1, L1): quem já entrou com sucesso deste aparelho nos últimos 30 dias não é barrado pelo limite do
// aparelho (só pelo próprio limite login+aparelho). Assim, chutes de terceiros num tablet compartilhado não impedem os colegas de entrar.
const CONHECIDO_MS = 30 * 24 * 3600e3;
const parConhecido = par => { const t = limites.conhecidos.get(par); return !!(t && Date.now() - t < CONHECIDO_MS); };
function limiteBloqueado(mapa, k) { const e = mapa.get(k); return !!(e && e.ate > Date.now()); }
function limiteFalha(mapa, k, max) {
  const agoraMs = Date.now();
  if (mapa.size > 10000) for (const [chave, v] of mapa) if (v.ate < agoraMs && agoraMs - v.inicio > JANELA_MS) mapa.delete(chave);
  let e = mapa.get(k);
  if (!e || (agoraMs - e.inicio > JANELA_MS && e.ate < agoraMs)) { e = { n: 0, inicio: agoraMs, ate: 0 }; mapa.set(k, e); }
  if (++e.n >= max) { e.ate = agoraMs + JANELA_MS; e.n = 0; e.inicio = agoraMs; }
}
// Redefinição de senha pela administração: libera o login em todos os aparelhos e zera os limites dos aparelhos (ação humana auditada).
function limparLimites(loginNome) {
  if (!loginNome) { limites.ip.clear(); limites.par.clear(); limites.conhecidos.clear(); return; }
  const prefixo = String(loginNome).toLowerCase() + '|';
  for (const k of limites.par.keys()) if (k.startsWith(prefixo)) limites.par.delete(k);
  limites.ip.clear();
}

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
  const ip = String(ctx?.ip || ''), par = String(loginNome || '').toLowerCase() + '|' + ip;
  const msgBloqueio = `Muitas tentativas incorretas. Por segurança, aguarde ${MINUTOS_BLOQUEIO} minutos ou peça à administração para redefinir a senha.`;
  if ((limiteBloqueado(limites.ip, ip) && !parConhecido(par)) || limiteBloqueado(limites.par, par)) throw erro(429, msgBloqueio);
  const u = db.prepare('SELECT * FROM usuarios WHERE login = ?').get(String(loginNome || ''));
  const falhar = () => { limiteFalha(limites.ip, ip, MAX_POR_IP); limiteFalha(limites.par, par, MAX_POR_PAR); throw erro(401, 'Usuário ou senha incorretos.'); };
  if (!u || !u.ativo) { conferirSenha(senha, HASH_FICTICIO()); falhar(); } // mesmo custo (um scrypt) para login inexistente
  const msgProvisoria = 'Este acesso provisório foi bloqueado por excesso de tentativas. Peça à administração uma nova senha provisória.';
  if (u.bloqueado_ate && u.bloqueado_ate > agora()) throw erro(429, u.bloqueado_ate === BLOQUEIO_ATE_REDEFINIR ? msgProvisoria : msgBloqueio);
  if (!conferirSenha(senha, u.senha_hash)) {
    const falhas = u.falhas + 1;
    const bloqueio = u.trocar_senha && falhas >= MAX_CONTA_PROVISORIA ? BLOQUEIO_ATE_REDEFINIR
      : falhas >= MAX_CONTA ? new Date(Date.now() + MINUTOS_BLOQUEIO * 60e3).toISOString() : null;
    db.prepare('UPDATE usuarios SET falhas = ?, bloqueado_ate = ? WHERE id = ?').run(bloqueio ? 0 : falhas, bloqueio, u.id);
    registrar(db, ctx, 'login_falhou', 'usuario', u.id, { falhas });
    falhar();
  }
  limites.par.delete(par);
  if (limites.conhecidos.size > 10000) limites.conhecidos.clear();
  limites.conhecidos.set(par, Date.now());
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
    // Gerente/avaliador sem loja vinculada (cadastros antigos): sem acesso até a administração vincular a loja (revisão RC1, N2).
    if (['gerente', 'avaliador'].includes(s.usuario.papel) && !s.usuario.estabelecimento_id && !['/api/senha', '/api/logout', '/api/eu'].includes(ctx.url?.pathname))
      throw erro(403, 'Seu usuário não está vinculado a nenhuma loja. Peça à administração para vincular a loja.', { semLoja: true });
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
  return !!usuario.estabelecimento_id && usuario.estabelecimento_id === f.estabelecimento_id; // sem loja vinculada = nenhuma loja
}
function garantirAcessoFuncionario(ctx, funcionarioId) {
  if (!podeVerFuncionario(ctx.db, ctx.usuario, funcionarioId)) throw erro(403, 'Sem acesso aos dados deste funcionário.');
}
function filtroEstabelecimento(usuario, coluna = 'f.estabelecimento_id') {
  if (usuario.papel === 'admin') return { sql: '1=1', args: [] };
  if (!usuario.estabelecimento_id) return { sql: '1=0', args: [] }; // sem loja vinculada = nenhuma loja
  return { sql: `${coluna} = ?`, args: [usuario.estabelecimento_id] };
}

function registrar(db, ctx, acao, entidade, entidadeId, detalhes) {
  db.prepare('INSERT INTO auditoria (quando, usuario_id, acao, entidade, entidade_id, detalhes, ip) VALUES (?,?,?,?,?,?,?)')
    .run(agora(), ctx?.usuario?.id || null, acao, entidade || null, entidadeId || null, detalhes ? JSON.stringify(detalhes) : null, ctx?.ip || null);
}

const MSG_PROVISORIA = 'A senha provisória precisa ter 4 números ou pelo menos 10 caracteres, com letras e números.';
function criarUsuario(db, { login: l, nome, senha, papel, funcionarioId = null, estabelecimentoId = null, trocarSenha = false }) {
  if (!PAPEIS.includes(papel)) throw erro(400, 'Papel inválido.');
  if (!senhaForte(senha) && !(trocarSenha && pinProvisorio(senha))) throw erro(400, trocarSenha ? MSG_PROVISORIA : 'A senha precisa ter pelo menos 10 caracteres, com letras e números.');
  const id = novoId();
  db.prepare('INSERT INTO usuarios (id, login, nome, senha_hash, papel, funcionario_id, estabelecimento_id, trocar_senha, criado_em) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, l, nome, hashSenha(senha), papel, funcionarioId, estabelecimentoId, trocarSenha ? 1 : 0, agora());
  return id;
}

module.exports = { limparLimites, PAPEIS, pinProvisorio, MSG_PROVISORIA, MAX_CONTA_PROVISORIA, hashSenha, conferirSenha, senhaForte, sha256, tokenAleatorio, criarSessao, cookieSessao, login, carregarSessao,
  encerrarSessao, exigir, exigirQuiosque, podeVerFuncionario, garantirAcessoFuncionario, filtroEstabelecimento, registrar, criarUsuario };
