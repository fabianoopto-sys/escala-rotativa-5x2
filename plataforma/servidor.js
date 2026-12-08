'use strict';
// Plataforma Mundial — servidor local (Node.js 22.5+ sem dependências externas).
// Uso: node servidor.js [--demo] [--porta 8080]
const http = require('node:http');
const path = require('node:path');
const { abrir } = require('./src/db');
const { criarManipulador } = require('./src/http');
const { criarRotas } = require('./src/rotas');
const comunicacao = require('./src/modulos/comunicacao');
const avaliacao = require('./src/modulos/avaliacao');
const alertas = require('./src/modulos/alertas');

function iniciar({ porta = 8080, host = '127.0.0.1', arquivoBanco, demo = false, academiaTestes = false, pastaEscala = null, agendador = true, adaptadorMensagens = new comunicacao.SimuladorWhatsApp(), silencioso = false } = {}) {
  if (demo && academiaTestes) throw new Error('Separação de ambientes: escolha demonstração OU ambiente de testes da Academia.');
  const dirDados = arquivoBanco === ':memory:' ? null : path.dirname(arquivoBanco), ambiente = academiaTestes ? 'academia_testes' : demo ? 'demonstracao' : 'producao';
  // Ambiente de testes da Academia (Academia 1.3): base, pasta de dados, backups e porta próprios; nunca abre (nem migra) base de outro ambiente.
  if (academiaTestes) require('./seed/academia_testes').conferirAntesDeAbrir(arquivoBanco);
  const BK = require('./src/modulos/backup');
  // Atualização com migração pendente numa base existente: backup integral ANTES de alterar o esquema.
  const db = abrir(arquivoBanco, { antesDeMigrar: dirDados ? d => { const r = BK.criar(d, { dirDados, motivo: 'antes_migracao', ambiente, aplicarRetencao: false }); if (!silencioso) console.log(`Backup antes da migração: ${r.arquivo}`); } : null });
  if (demo && !db.prepare('SELECT 1 FROM empresas LIMIT 1').get()) require('./seed/demo').popular(db);
  // Ambiente de testes da Academia NOVO: marcado já na criação; a carga segue a ordem de uma implantação real (ver abaixo).
  const novaAcademia = academiaTestes && !db.prepare('SELECT 1 FROM empresas LIMIT 1').get();
  if (novaAcademia) require('./src/db').gravarConfig(db, 'ambiente_base', 'academia_testes');
  const IMP = require('./src/modulos/implantacao');
  try { IMP.conferirAmbiente(db, demo, ambiente); } catch (e) { db.close(); throw e; } // separação demonstração × produção
  if (!demo && !academiaTestes) { const tk = IMP.prepararToken(db, dirDados); if (tk && !silencioso) console.log(`
IMPLANTAÇÃO INICIAL: abra o endereço do sistema e informe o token de uso único (válido por 24 h):
  ${tk}
(também gravado em ${dirDados ? path.join(dirDados, 'TOKEN_IMPLANTACAO.txt') : 'memória'})
`); }
  const prepararBase = () => {
    require('./src/modulos/academia_identidade').garantirChaves(db); // Academia 1.3: chaves estáveis dos itens já existentes (migração 013), antes de criar novos
    require('./src/modulos/academia_estrutura').garantirEstrutura(db); // escolas, modelos e organização dos materiais existentes (idempotente)
    require('./src/modulos/matriz_pedagogica').garantirRegrasIniciais(db); // matriz pedagógica inicial PRELIMINAR (uma vez)
    require('./src/modulos/horarios').garantirPadraoJornada(db); // jornada padrão provisória (vigência futura, sem retroatividade)
    { const AC = require('./src/modulos/autoconhecimento'); AC.garantirInstrumento(db); AC.garantirUnidade(db); } // autoconhecimento: instrumento e unidade em RASCUNHO
    require('./src/modulos/ferias').garantirFeriadosNacionais(db); // feriados nacionais do ano atual e dos dois seguintes (idempotente)
    require('./src/modulos/banco_questoes').revisar(db); // banco de questões revisado: nova versão só do que mudou (avaliações realizadas intocadas)
    require('./src/modulos/conteudo_preliminar').garantir(db); // curso de atendimento, identidade da cultura e estrutura das demais escolas (RASCUNHO, uma vez)
    require('./src/modulos/banco_questoes').vincularAutoconhecimento(db); // questões de compreensão do autoconhecimento (sem nota)
  };
  prepararBase();
  // Implantação real = estrutura criada na base vazia → carga base → reinício. O ambiente de testes da Academia repete essa ordem,
  // para que a sua Academia seja igual à de uma implantação real (e não à organização da demonstração).
  if (novaAcademia) { require('./src/modulos/academia_identidade').garantir(db); require('./src/db').transacao(db, () => require('./seed/academia_testes').popular(db, { dirDados, porta })); prepararBase(); }
  if (demo) require('./seed/demo').prepararAcademiaDemo(db);       // somente demonstração (dados fictícios)
  if (demo) require('./seed/demo').prepararAutoconhecimentoDemo(db); // cenários fictícios do Meu Espelho Profissional
  require('./src/modulos/academia_identidade').garantir(db); // Academia 1.3: códigos permanentes dos materiais e snapshots iniciais de questões (idempotente)
  // HTTPS nativo opcional: MUNDIAL_TLS_CERT e MUNDIAL_TLS_CHAVE (arquivos PEM, fora do Git). HTTPS=1 também vale atrás de proxy reverso com TLS.
  const tls = process.env.MUNDIAL_TLS_CERT && process.env.MUNDIAL_TLS_CHAVE ? { cert: require('node:fs').readFileSync(process.env.MUNDIAL_TLS_CERT), key: require('node:fs').readFileSync(process.env.MUNDIAL_TLS_CHAVE) } : null;
  const https = !!tls || process.env.HTTPS === '1';
  if (dirDados) require('./src/db').gravarConfig(db, 'backup_monitorar', true);
  const contexto = { db, demo, ambiente, https, dirDados, arquivoBanco, pastaEscala, adaptadorMensagens, limiteCorpo: 10 * 1024 * 1024, manutencao: false };
  // Restauração da base em uso: modo de manutenção, troca consistente e reabertura (desfeita em caso de falha).
  contexto.restaurarBase = nome => {
    contexto.manutencao = true;
    try { const r = BK.restaurar({ db: contexto.db, arquivoBanco, dirDados, nome, ambiente }); contexto.db = r.db; return r; }
    catch (e) { if (e.dbAnterior) contexto.db = e.dbAnterior; throw e; }
    finally { contexto.manutencao = false; }
  };
  const manipulador = criarManipulador({ roteador: criarRotas(), raizPublica: path.join(__dirname, 'publico'), https, contexto });
  const servidor = tls ? require('node:https').createServer({ ...tls, minVersion: 'TLSv1.2' }, manipulador) : http.createServer(manipulador);
  let timer = null, ultimoDia = null, ultimaPasta = 0;
  const tarefas = async () => {
    if (contexto.manutencao) return;
    const db = contexto.db;
    try {
      avaliacao.disponibilizarProvas(db);
      const hoje = require('./src/util/datas').hoje(); // data LOCAL (não UTC): a rotina diária vira o dia à meia-noite local
      if (ultimoDia !== hoje) {
        require('./src/modulos/ferias').garantirFeriadosNacionais(db, hoje);
        alertas.gerar(db);
        const H = require('./src/modulos/historico'), E = require('./src/modulos/evolution');
        H.garantirAdmissao(db); H.aplicarTodos(db);           // eventos com vigência futura entram em vigor no dia
        E.sincronizarPontos(db); E.fecharPendentes(db, { origem: 'agendador' });   // fechamento mensal automático (idempotente)
        require('./src/modulos/agenda').rotinaDiaria(db);                         // avisos de pendência e plano de estudo (simulados, sem duplicidade)
        if (dirDados && BK.politica(db).automatico && String(require('./src/db').obterConfig(db, 'backup_ultimo', {}).em || '').slice(0, 10) !== new Date().toISOString().slice(0, 10)) {
          try { BK.criar(db, { dirDados, motivo: 'diario', ambiente }); } catch (e) { console.error('[backup diário]', e.message); require('./src/db').gravarConfig(db, 'backup_falha', { em: new Date().toISOString(), erro: e.message }); }
        }
        ultimoDia = hoje;
      }
      // Sincronização semiautomática da escala (somente leitura): detecta versões novas e as deixa PENDENTES de confirmação humana.
      if (pastaEscala) {
        const P = require('./src/modulos/parametros_agenda'), { obterConfig } = require('./src/db');
        const intervalo = Math.max(1, Number({ ...P.ESCALA_PADRAO, ...obterConfig(db, 'escala', {}) }.intervaloMin) || 15) * 60e3;
        if (Date.now() - ultimaPasta >= intervalo) { ultimaPasta = Date.now(); require('./src/modulos/escala_sincronizacao').verificarPasta(db, pastaEscala); }
      }
      await comunicacao.processarFila(db, adaptadorMensagens);
    } catch (e) { console.error('[agendador]', e.message); }
  };
  return new Promise((resolve, reject) => { servidor.once('error', e => { try { contexto.db.close(); } catch { /* já fechado */ } reject(e); }); servidor.listen(porta, host, () => {
    if (agendador) { tarefas(); timer = setInterval(tarefas, 60e3); timer.unref(); }
    if (!silencioso) console.log(`Plataforma Mundial em ${tls ? 'https' : 'http'}://${host === '0.0.0.0' ? 'localhost' : host}:${servidor.address().port}${demo ? '  (DEMONSTRAÇÃO — dados fictícios)' : academiaTestes ? '  (AMBIENTE DE TESTES DA ACADEMIA — dados fictícios)' : ''}`);
    resolve({ servidor, get db() { return contexto.db; }, contexto, porta: servidor.address().port, parar: () => new Promise(r => { clearInterval(timer); servidor.close(() => { try { contexto.db.close(); } catch { /* já fechado */ } r(); }); }) });
  }); });
}

// Reset EXCLUSIVO da demonstração: só apaga um arquivo chamado demonstracao.db cuja base esteja marcada como demonstração.
// Reset da demonstração (§9 RC1): exige EVIDÊNCIAS de que a base é de demonstração; em caso ambíguo, preserva os dados.
// - Marca 'producao' → sempre recusado. Marca 'demonstracao' (gravada só na criação da demo) → aceito.
// - Base legada sem marca → aceita somente se TODAS as evidências estiverem presentes: usuários exclusivamente com logins de
//   demonstração, cada senha ainda igual à senha pública de demonstração (nunca trocada = nunca usada de verdade) e todos os
//   funcionários com nomes fictícios "… Demo". A simples coincidência de nomes de usuário não basta.
// - Antes de remover, uma cópia de segurança é guardada em dados/descartes_demonstracao (as 3 mais recentes).
function evidenciasDemonstracao(arquivo) {
  const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(arquivo, { readOnly: true });
  const r = { marca: null, faltam: [] };
  try {
    try { r.marca = JSON.parse(d.prepare("SELECT valor FROM config WHERE chave = 'ambiente_base'").get()?.valor || 'null'); } catch { r.marca = null; }
    if (r.marca !== null) return r;
    const SENHAS = require('./seed/demo').SENHAS_DEMO, { conferirSenha } = require('./src/auth');
    let us = [], fs_ = [];
    try { us = d.prepare('SELECT login, senha_hash FROM usuarios').all(); fs_ = d.prepare('SELECT nome FROM funcionarios').all(); } catch { r.faltam.push('estrutura da plataforma não reconhecida'); return r; }
    if (!us.length || !us.every(u => SENHAS[u.login])) r.faltam.push('há usuários que não são de demonstração');
    else if (!us.every(u => conferirSenha(SENHAS[u.login], u.senha_hash))) r.faltam.push('senhas de demonstração foram trocadas (sinal de uso real)');
    if (!fs_.length || !fs_.every(f => / Demo$/.test(f.nome))) r.faltam.push('há funcionários sem nome fictício de demonstração');
    return r;
  } finally { d.close(); }
}
function resetarDemonstracao(arquivo, demo) {
  const fs = require('node:fs');
  if (!demo || path.basename(arquivo) !== 'demonstracao.db') throw new Error('O reset só é permitido no modo --demo e no arquivo demonstracao.db.');
  if (!fs.existsSync(arquivo)) return null;
  const ev = evidenciasDemonstracao(arquivo);
  if (ev.marca === 'producao') throw new Error('Reset recusado: o arquivo está marcado como base de PRODUÇÃO.');
  if (ev.marca !== 'demonstracao' && (ev.marca !== null || ev.faltam.length)) throw new Error(`Reset recusado: o arquivo não está marcado como base de demonstração${ev.faltam.length ? ` e faltam evidências (${ev.faltam.join('; ')})` : ''}. Os dados foram preservados.`);
  // Cópia de segurança antes de remover (nunca apaga sem guardar).
  const pasta = path.join(path.dirname(arquivo), 'descartes_demonstracao'); fs.mkdirSync(pasta, { recursive: true });
  const copia = path.join(pasta, `demonstracao-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(arquivo);
  try { d.exec(`VACUUM INTO '${copia.replace(/'/g, "''")}'`); } finally { d.close(); }
  for (const f of fs.readdirSync(pasta).filter(n => /^demonstracao-.*\.db$/.test(n)).sort().slice(0, -3)) fs.rmSync(path.join(pasta, f), { force: true });
  for (const suf of ['', '-wal', '-shm']) fs.rmSync(arquivo + suf, { force: true });
  console.log(`Demonstração reiniciada (dados fictícios recriados). Cópia da base anterior: ${copia}`);
  return copia;
}

// Porta livre? (verificado ANTES de abrir a base, resetar a demonstração ou gerar token de implantação)
function portaLivre(porta, host) {
  return new Promise(res => { const t = require('node:net').createServer(); t.once('error', e => res(e.code !== 'EADDRINUSE' && e.code !== 'EACCES')); t.listen(porta, host, () => t.close(() => res(true))); });
}
// Mensagens claras para os lançadores (.bat): sem pilha de erro; código de saída distinto por causa.
function mensagemFalha(e, { porta, arquivoBanco }) {
  if (e.code === 'EADDRINUSE' || e.code === 'PORTA_OCUPADA') return [2, `A porta ${porta} já está em uso. A plataforma provavelmente já está aberta (verifique outra janela) ou outro programa usa essa porta. Use --porta para escolher outra.`];
  if (e.code === 'BASE_INCOMPATIVEL') return [3, e.message];
  if (e.code === 'ERR_SQLITE_ERROR' && /not a database|malformed|corrupt/i.test(e.errstr || e.message)) return [3, `O arquivo da base (${arquivoBanco}) não é uma base válida ou está danificado. Ele NÃO foi alterado. Restaure o backup mais recente (docs/INSTALACAO.md, seção Backups).`];
  if (/Reset recusado|reset só é permitido/i.test(e.message)) return [5, e.message];
  if (/separação|demonstração|produção/i.test(e.message)) return [4, e.message];
  return [1, `Falha ao iniciar: ${e.message}`];
}
async function principal(argv = process.argv.slice(2), env = process.env) {
  const args = argv, val = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  const demo = args.includes('--demo'), academiaTestes = args.includes('--academia-testes');
  const arquivoBanco = env.BANCO || (academiaTestes ? path.join(__dirname, 'dados', 'academia_testes', 'academia_testes.db') : path.join(__dirname, 'dados', demo ? 'demonstracao.db' : 'plataforma.db'));
  const porta = Number(val('--porta') || env.PORTA || (academiaTestes ? 8095 : 8080)), host = val('--host') || env.HOST || '127.0.0.1';
  try {
    if (!(await portaLivre(porta, host))) throw Object.assign(new Error('porta ocupada'), { code: 'PORTA_OCUPADA' });
    if (academiaTestes && (demo || args.includes('--resetar-demo'))) throw new Error('Separação de ambientes: o ambiente de testes da Academia não se combina com a demonstração.');
    if (args.includes('--resetar-demo')) resetarDemonstracao(arquivoBanco, demo);
    const fs = require('node:fs'), dirBk = path.join(path.dirname(arquivoBanco), 'backups');
    if (academiaTestes) fs.mkdirSync(path.dirname(arquivoBanco), { recursive: true });
    if (!demo && !academiaTestes && !fs.existsSync(arquivoBanco) && fs.existsSync(dirBk) && fs.readdirSync(dirBk).some(n => /\.mbk$|\.db/.test(n)))
      console.log(`ATENÇÃO: a base ${arquivoBanco} não existe, mas há backups em ${dirBk}. Se a base foi perdida, restaure o backup em vez de começar uma implantação nova.`);
    return await iniciar({ porta, host, demo, academiaTestes, pastaEscala: val('--pasta-escala') || env.MUNDIAL_PASTA_ESCALA || null, arquivoBanco });
  } catch (e) {
    const [codigo, msg] = mensagemFalha(e, { porta, arquivoBanco });
    console.error(`
${msg}
`); process.exitCode = codigo; return null;
  }
}
if (require.main === module) principal();

module.exports = { iniciar, resetarDemonstracao, evidenciasDemonstracao, principal, mensagemFalha, portaLivre };
