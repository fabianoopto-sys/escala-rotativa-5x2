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

function iniciar({ porta = 8080, host = '127.0.0.1', arquivoBanco, demo = false, pastaEscala = null, agendador = true, adaptadorMensagens = new comunicacao.SimuladorWhatsApp(), silencioso = false } = {}) {
  const dirDados = arquivoBanco === ':memory:' ? null : path.dirname(arquivoBanco), ambiente = demo ? 'demonstracao' : 'producao';
  const BK = require('./src/modulos/backup');
  // Atualização com migração pendente numa base existente: backup integral ANTES de alterar o esquema.
  const db = abrir(arquivoBanco, { antesDeMigrar: dirDados ? d => { const r = BK.criar(d, { dirDados, motivo: 'antes_migracao', ambiente, aplicarRetencao: false }); if (!silencioso) console.log(`Backup antes da migração: ${r.arquivo}`); } : null });
  if (demo && !db.prepare('SELECT 1 FROM empresas LIMIT 1').get()) require('./seed/demo').popular(db);
  const IMP = require('./src/modulos/implantacao');
  try { IMP.conferirAmbiente(db, demo); } catch (e) { db.close(); throw e; } // separação demonstração × produção
  if (!demo) { const tk = IMP.prepararToken(db, dirDados); if (tk && !silencioso) console.log(`
IMPLANTAÇÃO INICIAL: abra o endereço do sistema e informe o token de uso único (válido por 24 h):
  ${tk}
(também gravado em ${dirDados ? path.join(dirDados, 'TOKEN_IMPLANTACAO.txt') : 'memória'})
`); }
  require('./src/modulos/academia_estrutura').garantirEstrutura(db); // escolas, modelos e organização dos materiais existentes (idempotente)
  require('./src/modulos/matriz_pedagogica').garantirRegrasIniciais(db); // matriz pedagógica inicial PRELIMINAR (uma vez)
  require('./src/modulos/horarios').garantirPadraoJornada(db); // jornada padrão provisória (vigência futura, sem retroatividade)
  { const AC = require('./src/modulos/autoconhecimento'); AC.garantirInstrumento(db); AC.garantirUnidade(db); } // autoconhecimento: instrumento e unidade em RASCUNHO
  require('./src/modulos/banco_questoes').revisar(db); // banco de questões revisado: nova versão só do que mudou (avaliações realizadas intocadas)
  require('./src/modulos/conteudo_preliminar').garantir(db); // curso de atendimento, identidade da cultura e estrutura das demais escolas (RASCUNHO, uma vez)
  require('./src/modulos/banco_questoes').vincularAutoconhecimento(db); // questões de compreensão do autoconhecimento (sem nota)
  if (demo) require('./seed/demo').prepararAcademiaDemo(db);       // somente demonstração (dados fictícios)
  if (demo) require('./seed/demo').prepararAutoconhecimentoDemo(db); // cenários fictícios do Meu Espelho Profissional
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
  return new Promise(resolve => servidor.listen(porta, host, () => {
    if (agendador) { tarefas(); timer = setInterval(tarefas, 60e3); timer.unref(); }
    if (!silencioso) console.log(`Plataforma Mundial em ${tls ? 'https' : 'http'}://${host === '0.0.0.0' ? 'localhost' : host}:${servidor.address().port}${demo ? '  (DEMONSTRAÇÃO — dados fictícios)' : ''}`);
    resolve({ servidor, get db() { return contexto.db; }, contexto, porta: servidor.address().port, parar: () => new Promise(r => { clearInterval(timer); servidor.close(() => { try { contexto.db.close(); } catch { /* já fechado */ } r(); }); }) });
  }));
}

// Reset EXCLUSIVO da demonstração: só apaga um arquivo chamado demonstracao.db cuja base esteja marcada como demonstração.
function resetarDemonstracao(arquivo, demo) {
  const fs = require('node:fs');
  if (!demo || path.basename(arquivo) !== 'demonstracao.db') throw new Error('O reset só é permitido no modo --demo e no arquivo demonstracao.db.');
  if (fs.existsSync(arquivo)) {
    const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(arquivo, { readOnly: true });
    let marca = null, soDemo = false;
    try {
      marca = JSON.parse(d.prepare("SELECT valor FROM config WHERE chave = 'ambiente_base'").get()?.valor || 'null');
      // Base legada (anterior à marca de ambiente): aceita só se todos os usuários forem os logins de demonstração.
      const logins = d.prepare('SELECT login FROM usuarios').all().map(u => u.login), demoLogins = Object.keys(require('./seed/demo').SENHAS_DEMO);
      soDemo = logins.length > 0 && logins.every(l => demoLogins.includes(l));
    } catch { marca = null; } finally { d.close(); }
    if (marca !== 'demonstracao' && !(marca === null && soDemo)) throw new Error('Reset recusado: o arquivo não está marcado como base de demonstração.');
    for (const suf of ['', '-wal', '-shm']) fs.rmSync(arquivo + suf, { force: true });
    console.log('Demonstração reiniciada (dados fictícios recriados).');
  }
}

if (require.main === module) {
  const args = process.argv.slice(2), val = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  const demo = args.includes('--demo');
  const arquivoBanco = process.env.BANCO || path.join(__dirname, 'dados', demo ? 'demonstracao.db' : 'plataforma.db');
  if (args.includes('--resetar-demo')) resetarDemonstracao(arquivoBanco, demo);
  iniciar({ porta: Number(val('--porta') || process.env.PORTA || 8080), host: val('--host') || process.env.HOST || '127.0.0.1', demo,
    pastaEscala: val('--pasta-escala') || process.env.MUNDIAL_PASTA_ESCALA || null,
    arquivoBanco });
}

module.exports = { iniciar, resetarDemonstracao };
