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

function iniciar({ porta = 8080, host = '127.0.0.1', arquivoBanco, demo = false, agendador = true, adaptadorMensagens = new comunicacao.SimuladorWhatsApp(), silencioso = false } = {}) {
  const db = abrir(arquivoBanco);
  if (demo && !db.prepare('SELECT 1 FROM empresas LIMIT 1').get()) require('./seed/demo').popular(db);
  const dirDados = arquivoBanco === ':memory:' ? null : path.dirname(arquivoBanco);
  const https = process.env.HTTPS === '1';
  const servidor = http.createServer(criarManipulador({ roteador: criarRotas(), raizPublica: path.join(__dirname, 'publico'), https,
    contexto: { db, demo, https, dirDados, adaptadorMensagens, limiteCorpo: 10 * 1024 * 1024 } }));
  let timer = null, ultimoDia = null;
  const tarefas = async () => {
    try {
      avaliacao.disponibilizarProvas(db);
      const hoje = new Date().toISOString().slice(0, 10);
      if (ultimoDia !== hoje) {
        alertas.gerar(db);
        const H = require('./src/modulos/historico'), E = require('./src/modulos/evolution');
        H.garantirAdmissao(db); H.aplicarTodos(db);           // eventos com vigência futura entram em vigor no dia
        E.sincronizarPontos(db); E.fecharPendentes(db, { origem: 'agendador' });   // fechamento mensal automático (idempotente)
        require('./src/modulos/agenda').rotinaDiaria(db);                         // avisos de pendência e plano de estudo (simulados, sem duplicidade)
        ultimoDia = hoje;
      }
      await comunicacao.processarFila(db, adaptadorMensagens);
    } catch (e) { console.error('[agendador]', e.message); }
  };
  return new Promise(resolve => servidor.listen(porta, host, () => {
    if (agendador) { tarefas(); timer = setInterval(tarefas, 60e3); timer.unref(); }
    if (!silencioso) console.log(`Plataforma Mundial em http://${host === '0.0.0.0' ? 'localhost' : host}:${servidor.address().port}${demo ? '  (DEMONSTRAÇÃO — dados fictícios)' : ''}`);
    resolve({ servidor, db, porta: servidor.address().port, parar: () => new Promise(r => { clearInterval(timer); servidor.close(() => { db.close(); r(); }); }) });
  }));
}

if (require.main === module) {
  const args = process.argv.slice(2), val = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  const demo = args.includes('--demo');
  iniciar({ porta: Number(val('--porta') || process.env.PORTA || 8080), host: val('--host') || process.env.HOST || '127.0.0.1', demo,
    arquivoBanco: process.env.BANCO || path.join(__dirname, 'dados', demo ? 'demonstracao.db' : 'plataforma.db') });
}

module.exports = { iniciar };
