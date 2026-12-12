'use strict';
// Academia 2.4 — acessos em lote: login próprio para cada funcionário (decisão de 11/12/2026: formato nome.sobrenome).
// A senha provisória é mostrada UMA vez (folha de primeiro acesso) e nunca é gravada em texto; a troca é obrigatória no 1º acesso.
const crypto = require('node:crypto');
const auth = require('../auth');
const { transacao } = require('../db');
const { erro } = require('../http');

const PARTICULAS = new Set(['da', 'de', 'do', 'das', 'dos', 'e', 'di', 'du', 'del', 'van', 'von']);
const LOGIN_VALIDO = /^[a-z0-9._-]{3,40}$/;

// "Maria das Graças Silva" → "maria.silva"; "Ana" → "ana"; nunca usa documento.
function loginBase(nome) {
  const partes = String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const uteis = partes.filter(p => !PARTICULAS.has(p));
  const lista = uteis.length ? uteis : partes;
  if (!lista.length) return '';
  const base = lista.length > 1 ? `${lista[0]}.${lista[lista.length - 1]}` : lista[0];
  return base.slice(0, 36).replace(/\.+$/, '');
}

// Sufixo numérico quando o login já existe (no banco ou no próprio lote): maria.silva, maria.silva2, maria.silva3…
function loginUnico(base, ocupados) {
  let b = base.length >= 3 ? base : (base + 'usr').slice(0, 3);
  if (!ocupados.has(b)) return b;
  for (let n = 2; n < 1000; n++) { const c = `${b}${n}`; if (!ocupados.has(c)) return c; }
  throw erro(409, `Não foi possível gerar login único para "${base}".`);
}

// Senha provisória: 4 números (decisão de 12/12/2026), diferente para cada pessoa do lote e sem sequências óbvias
// (0000, 1111, 1234, 4321, 2580…). Vale só até a troca obrigatória no 1º acesso; a conta trava após 10 tentativas erradas (auth.js).
const OBVIAS = new Set(['1234', '4321', '0123', '3210', '2580', '0852', '1212', '2121', '1122', '1004', '2000', '1010', '6969', '1984']);
function pinFraco(p) {
  if (/^(\d)\1{3}$/.test(p) || OBVIAS.has(p)) return true;
  const d = [...p].map(Number), passo = d[1] - d[0];
  return Math.abs(passo) === 1 && d.every((x, i) => i === 0 || x - d[i - 1] === passo);
}
function senhaProvisoria(usadas = new Set()) {
  for (;;) {
    const p = String(crypto.randomInt(0, 10000)).padStart(4, '0');
    if (!pinFraco(p) && !usadas.has(p)) { usadas.add(p); return p; }
  }
}

// Funcionários ativos sem login, no escopo de loja pedido; com o login que seria gerado.
function previa(db, { lojas = null } = {}) {
  const ocupados = new Set(db.prepare('SELECT lower(login) l FROM usuarios').all().map(r => r.l));
  const args = [], filtroLoja = lojas ? `AND f.estabelecimento_id IN (${lojas.map(() => '?').join(',')})` : '';
  if (lojas) args.push(...lojas);
  const semLogin = db.prepare(`SELECT f.id, f.nome, f.estabelecimento_id, e.nome loja, fn.nome funcao FROM funcionarios f
    JOIN estabelecimentos e ON e.id = f.estabelecimento_id LEFT JOIN funcoes fn ON fn.id = f.funcao_id
    WHERE f.ativo = 1 AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.funcionario_id = f.id) ${filtroLoja}
    ORDER BY e.nome, f.nome`).all(...args);
  const comLogin = db.prepare(`SELECT COUNT(*) n FROM funcionarios f WHERE f.ativo = 1 AND EXISTS (SELECT 1 FROM usuarios u WHERE u.funcionario_id = f.id) ${filtroLoja}`).get(...args).n;
  const itens = semLogin.map(f => { const base = loginBase(f.nome); const login = base ? loginUnico(base, ocupados) : null; if (login) ocupados.add(login); return { ...f, login }; });
  return { itens, ja_com_login: comLogin, formato: 'nome.sobrenome (número acrescentado se repetir)' };
}

// Cria os acessos dos funcionários escolhidos. Devolve as senhas provisórias UMA vez; a auditoria guarda só quem e quantos.
function criar(db, { funcionario_ids, lojas = null }, ctx) {
  if (!Array.isArray(funcionario_ids) || !funcionario_ids.length) throw erro(400, 'Selecione pelo menos um funcionário.');
  if (funcionario_ids.length > 500) throw erro(400, 'No máximo 500 acessos por vez.');
  const p = previa(db, { lojas }), porId = new Map(p.itens.map(i => [i.id, i]));
  const faltando = funcionario_ids.filter(id => !porId.has(id));
  if (faltando.length) throw erro(409, 'Algum funcionário escolhido já tem login, foi desligado ou está fora da loja selecionada. Gere a prévia de novo.');
  const usadas = new Set();
  return transacao(db, () => {
    const criados = funcionario_ids.map(id => {
      const f = porId.get(id);
      if (!f.login || !LOGIN_VALIDO.test(f.login)) throw erro(400, `Não foi possível gerar login para "${f.nome}". Crie este acesso individualmente.`);
      const senha = senhaProvisoria(usadas);
      const usuarioId = auth.criarUsuario(db, { login: f.login, nome: f.nome, senha, papel: 'funcionario', funcionarioId: f.id, estabelecimentoId: f.estabelecimento_id, trocarSenha: true });
      return { usuario_id: usuarioId, funcionario_id: f.id, nome: f.nome, loja: f.loja, funcao: f.funcao, login: f.login, senha_provisoria: senha };
    });
    auth.registrar(db, ctx, 'acessos_lote_criados', 'usuario', null, { quantidade: criados.length, usuarios: criados.map(c => c.usuario_id) });
    return { criados, aviso: 'As senhas provisórias aparecem só agora. Imprima ou entregue a folha de primeiro acesso; cada pessoa troca a senha ao entrar.' };
  });
}

module.exports = { loginBase, loginUnico, senhaProvisoria, pinFraco, previa, criar };
