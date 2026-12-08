'use strict';
// Assistente inicial de implantação (BETA 0.8) e separação demonstração × produção.
// - Base de PRODUÇÃO vazia: o servidor gera um token de uso único (exibido no console e gravado em dados/TOKEN_IMPLANTACAO.txt),
//   exigido para criar o primeiro administrador. Sem token não há como "tomar posse" da instalação pela rede.
// - A estrutura inicial (funções, competências, feriados nacionais, conteúdo) entra SEMPRE em rascunho; nada de demonstração.
// - Etapas com progresso salvo; a produção só é marcada como ativa por confirmação expressa da administração.
// - Marcador de ambiente na própria base: impede abrir uma base de demonstração como produção (e vice-versa).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { agora, obterConfig, gravarConfig, transacao } = require('../db');
const { erro } = require('../http');

const sha = t => crypto.createHash('sha256').update(String(t)).digest('hex');
const HORAS_TOKEN = 24;

// ---------- Ambiente ----------
function conferirAmbiente(db, demo, ambiente = demo ? 'demonstracao' : 'producao') {
  const marca = obterConfig(db, 'ambiente_base', null), temUsuarios = !!db.prepare('SELECT 1 FROM usuarios LIMIT 1').get();
  // Ambiente de testes da Academia: só abre a base marcada como tal; e essa base nunca abre como demonstração ou produção.
  if (ambiente === 'academia_testes') { if (marca !== 'academia_testes') throw new Error('Separação de ambientes: esta base não é do ambiente de testes da Academia e não pode ser aberta nele.'); return; }
  if (marca === 'academia_testes') throw new Error('Separação de ambientes: esta base é do AMBIENTE DE TESTES DA ACADEMIA (dados fictícios) e não pode ser aberta como demonstração nem como produção.');
  if (demo && marca === 'producao') throw new Error('Esta base é de PRODUÇÃO e não pode ser aberta no modo demonstração.');
  if (!demo && marca === 'demonstracao') throw new Error('Esta base é de DEMONSTRAÇÃO (dados fictícios) e não pode ser aberta como produção. Use outra pasta/arquivo de banco.');
  if (!marca && (temUsuarios || !demo)) gravarConfig(db, 'ambiente_base', demo ? 'demonstracao' : 'producao');
}
function senhaDeDemonstracao(senha) { return Object.values(require('../../seed/demo').SENHAS_DEMO).includes(String(senha)); }

// ---------- Token de implantação ----------
const necessaria = db => !db.prepare('SELECT 1 FROM usuarios LIMIT 1').get();
function prepararToken(db, dirDados) {
  if (!necessaria(db)) { limparToken(db, dirDados); return null; }
  const token = crypto.randomBytes(18).toString('base64url');
  gravarConfig(db, 'implantacao_token', { hash: sha(token), expira: new Date(Date.now() + HORAS_TOKEN * 3600e3).toISOString(), tentativas: 0 });
  if (dirDados) fs.writeFileSync(path.join(dirDados, 'TOKEN_IMPLANTACAO.txt'), `Token de implantação da Plataforma Mundial (uso único, válido por ${HORAS_TOKEN} h):\n${token}\n\nApague este arquivo depois de concluir a implantação (ele é apagado automaticamente ao criar o administrador).\n`, { mode: 0o600 });
  return token;
}
function limparToken(db, dirDados) {
  db.prepare("DELETE FROM config WHERE chave = 'implantacao_token'").run();
  if (dirDados) fs.rmSync(path.join(dirDados, 'TOKEN_IMPLANTACAO.txt'), { force: true });
}
function conferirToken(db, token) {
  const t = obterConfig(db, 'implantacao_token', null);
  if (!t) throw erro(409, 'Implantação indisponível: reinicie o servidor para gerar um novo token.');
  if (t.expira < agora()) throw erro(410, 'Token de implantação expirado. Reinicie o servidor para gerar outro.');
  if (t.tentativas >= 10) throw erro(429, 'Tentativas demais com token incorreto. Reinicie o servidor para gerar outro token.');
  const a = Buffer.from(sha(token || '')), b = Buffer.from(t.hash);
  if (!crypto.timingSafeEqual(a, b)) { gravarConfig(db, 'implantacao_token', { ...t, tentativas: t.tentativas + 1 }); throw erro(403, 'Token de implantação incorreto.'); }
}

// Cria a estrutura inicial em rascunho e o primeiro administrador.
function iniciar(db, { token, admin = {}, empresa = {}, lojas = [] }, { dirDados, ctx }) {
  if (!necessaria(db)) throw erro(409, 'A implantação inicial já foi feita.');
  conferirToken(db, token);
  const auth = require('../auth');
  const login = String(admin.login || '').trim().toLowerCase(), nome = String(admin.nome || '').trim();
  if (!/^[a-z0-9._-]{3,40}$/.test(login)) throw erro(400, 'Login do administrador: 3 a 40 caracteres (letras, números, ponto, hífen).');
  if (nome.length < 3) throw erro(400, 'Informe o nome do administrador.');
  if (senhaDeDemonstracao(admin.senha)) throw erro(400, 'Senhas de demonstração não são aceitas em produção.');
  if (!auth.senhaForte(admin.senha) || String(admin.senha).length < 12) throw erro(400, 'Senha do administrador: pelo menos 12 caracteres, com letras e números.');
  const nomeEmpresa = String(empresa.nome || '').trim().slice(0, 120), nomesLojas = lojas.map(l => String(l?.nome ?? l ?? '').trim().slice(0, 60));
  if (nomeEmpresa.length < 2) throw erro(400, 'Informe o nome da empresa.');
  if (nomesLojas.length !== 2 || nomesLojas.some(n => n.length < 2) || nomesLojas[0] === nomesLojas[1]) throw erro(400, 'Informe os nomes das duas lojas (diferentes). Novas lojas podem ser incluídas depois.');
  return transacao(db, () => {
    const b = require('../../seed/base').carregarBase(db, { aprovarDemo: false });
    db.prepare('UPDATE empresas SET nome = ? WHERE id = ?').run(nomeEmpresa, b.empresa);
    db.prepare('UPDATE estabelecimentos SET nome = ? WHERE id = ?').run(nomesLojas[0], b.loja1);
    db.prepare('UPDATE estabelecimentos SET nome = ? WHERE id = ?').run(nomesLojas[1], b.loja2);
    const id = auth.criarUsuario(db, { login, nome, senha: admin.senha, papel: 'admin' });
    gravarConfig(db, 'ambiente_base', 'producao');
    gravarConfig(db, 'implantacao', { iniciada_em: agora(), etapas: {}, ativa: false });
    limparToken(db, dirDados);
    auth.registrar(db, { ...ctx, usuario: { id } }, 'implantacao_iniciada', 'sistema', null, { empresa: nomeEmpresa, lojas: nomesLojas });
    return { ok: true, admin: login };
  });
}

// ---------- Etapas ----------
// detectar(db) → true quando há evidência objetiva no banco; o administrador ainda pode marcar "concluída" ou "provisória".
const conta = (db, sql, ...a) => db.prepare(sql).get(...a).n;
const ETAPAS = [
  { id: 'empresa', titulo: 'Empresa e lojas', tela: '#sistema', obrigatoria: true, detectar: db => conta(db, 'SELECT COUNT(*) n FROM estabelecimentos') >= 1 },
  { id: 'funcoes', titulo: 'Funções', tela: '#competencias', obrigatoria: true, detectar: db => conta(db, 'SELECT COUNT(*) n FROM funcoes') > 0 },
  { id: 'funcionarios', titulo: 'Importação ou cadastro dos funcionários', tela: '#funcionarios', obrigatoria: true, detectar: db => conta(db, 'SELECT COUNT(*) n FROM funcionarios') > 0 },
  { id: 'horarios', titulo: 'Jornada e horários de almoço', tela: '#agenda', obrigatoria: true, detectar: db => conta(db, 'SELECT COUNT(*) n FROM horarios_almoco') > 0 },
  { id: 'calendario', titulo: 'Calendário (feriados municipais/estaduais, datas especiais)', tela: '#implantacao', obrigatoria: true, detectar: db => conta(db, 'SELECT COUNT(*) n FROM feriados WHERE estabelecimento_id IS NOT NULL') > 0 },
  { id: 'escala', titulo: 'Integração com a escala (importação ou pasta)', tela: '#integracoes', obrigatoria: false, detectar: db => conta(db, 'SELECT COUNT(*) n FROM escala_importacoes') > 0 },
  { id: 'ferias', titulo: 'Férias e ausências (programação e saldos)', tela: '#ferias', obrigatoria: true, detectar: db => conta(db, 'SELECT COUNT(*) n FROM ferias') > 0 },
  { id: 'matriz', titulo: 'Matriz pedagógica (obrigatório, recomendado, opcional, não aplicável)', tela: '#academia_estrutura', obrigatoria: true, detectar: db => conta(db, 'SELECT COUNT(*) n FROM requisitos') > 0 },
  { id: 'competencias', titulo: 'Competências e metas por função', tela: '#competencias', obrigatoria: true, detectar: db => conta(db, 'SELECT COUNT(*) n FROM competencias WHERE ativo = 1') > 0 },
  { id: 'iem', titulo: 'Parâmetros do Mundial Evolution (IEM)', tela: '#evolution_config', obrigatoria: false, detectar: db => conta(db, 'SELECT COUNT(*) n FROM ev_parametros') > 0 },
  { id: 'certificados', titulo: 'Signatários e logo do certificado', tela: '#certificados', obrigatoria: false, detectar: db => (obterConfig(db, 'certificado_identidade', null)?.signatarios || []).some(s => s.nome) },
  { id: 'backup', titulo: 'Backup integral e cópia separada da chave', tela: '#sistema/backup', obrigatoria: true, detectar: db => !!obterConfig(db, 'backup_ultimo', null) },
  { id: 'permissoes', titulo: 'Usuários e permissões (gerentes, avaliadores, funcionários)', tela: '#sistema', obrigatoria: true, detectar: db => conta(db, 'SELECT COUNT(*) n FROM usuarios WHERE ativo = 1') > 1 },
  { id: 'revisao', titulo: 'Revisão final (pendências e parâmetros provisórios)', tela: '#implantacao', obrigatoria: true, detectar: () => false },
];
const SITUACOES = ['pendente', 'concluida', 'provisoria'];

function situacao(db) {
  const imp = obterConfig(db, 'implantacao', null) || { etapas: {}, ativa: false };
  const etapas = ETAPAS.map(e => {
    const m = imp.etapas?.[e.id] || null, auto = (() => { try { return e.detectar(db); } catch { return false; } })();
    return { id: e.id, titulo: e.titulo, tela: e.tela, obrigatoria: e.obrigatoria, evidencia: auto, situacao: m?.situacao || 'pendente', observacao: m?.observacao || '', em: m?.em || null };
  });
  const faltam = etapas.filter(e => e.obrigatoria && e.situacao === 'pendente');
  return { iniciadaEm: imp.iniciada_em || null, ativa: !!imp.ativa, ativadaEm: imp.ativada_em || null, etapas, faltam: faltam.map(e => e.titulo), podeAtivar: !faltam.length && !imp.ativa };
}
function marcar(db, id, { situacao: s, observacao = '' }, usuario) {
  const e = ETAPAS.find(x => x.id === id); if (!e) throw erro(404, 'Etapa não encontrada.');
  if (!SITUACOES.includes(s)) throw erro(400, 'Situação inválida.');
  const obs = String(observacao || '').trim().slice(0, 500);
  if (s === 'provisoria' && obs.length < 10) throw erro(400, 'Explique o que ficou provisório (pelo menos 10 caracteres).');
  if (s === 'concluida' && !e.detectar(db) && obs.length < 10) throw erro(400, 'Não há evidência no sistema: descreva como a etapa foi concluída (pelo menos 10 caracteres).');
  const imp = obterConfig(db, 'implantacao', null) || { etapas: {} };
  if (imp.ativa) throw erro(409, 'A produção já foi ativada; ajustes seguem pelas telas normais.');
  imp.etapas = { ...(imp.etapas || {}), [id]: { situacao: s, observacao: obs, em: agora(), por: usuario?.id || null } };
  gravarConfig(db, 'implantacao', imp);
  return situacao(db);
}
function ativar(db, { confirmacao }, usuario) {
  const s = situacao(db);
  if (s.ativa) throw erro(409, 'A produção já está ativa.');
  if (!s.podeAtivar) throw erro(409, 'Etapas obrigatórias pendentes: ' + s.faltam.join('; ') + '.');
  if (confirmacao !== 'ATIVAR') throw erro(400, 'Digite ATIVAR para confirmar.');
  const imp = obterConfig(db, 'implantacao', null);
  gravarConfig(db, 'implantacao', { ...imp, ativa: true, ativada_em: agora(), ativada_por: usuario?.id || null });
  return situacao(db);
}

module.exports = { conferirAmbiente, senhaDeDemonstracao, necessaria, prepararToken, limparToken, iniciar, situacao, marcar, ativar, ETAPAS };
