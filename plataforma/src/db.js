'use strict';
// Banco de dados privado (SQLite embutido no Node, sem dependências) com migrações versionadas.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DIR_MIGRACOES = path.join(__dirname, 'migracoes');

// antesDeMigrar(db, pendentes): chamado só quando uma base EXISTENTE tem migrações pendentes (ex.: backup preventivo).
function abrir(arquivo, { antesDeMigrar = null } = {}) {
  if (arquivo !== ':memory:') fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  if (arquivo !== ':memory:') db.exec('PRAGMA journal_mode=WAL;');
  if (antesDeMigrar) {
    const p = pendentes(db);
    if (p.existente && p.versoes.length) antesDeMigrar(db, p.versoes);
  }
  migrar(db);
  return db;
}
function pendentes(db) {
  const existe = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_migracoes'").get();
  const feitas = new Set(existe ? db.prepare('SELECT versao FROM _migracoes').all().map(r => r.versao) : []);
  const versoes = fs.readdirSync(DIR_MIGRACOES).filter(f => /^\d{3}_.+\.sql$/.test(f)).map(f => parseInt(f, 10)).filter(v => !feitas.has(v));
  return { existente: feitas.size > 0, versoes };
}

function migrar(db) {
  db.exec('CREATE TABLE IF NOT EXISTS _migracoes (versao INTEGER PRIMARY KEY, nome TEXT NOT NULL, aplicada_em TEXT NOT NULL)');
  const feitas = new Set(db.prepare('SELECT versao FROM _migracoes').all().map(r => r.versao));
  const arquivos = fs.readdirSync(DIR_MIGRACOES).filter(f => /^\d{3}_.+\.sql$/.test(f)).sort();
  // Base criada por uma versão MAIS NOVA da plataforma: não abrir (evita gravar com um esquema que esta versão não conhece).
  const conhecidas = new Set(arquivos.map(f => parseInt(f, 10))), estranhas = [...feitas].filter(v => !conhecidas.has(v));
  if (estranhas.length) { const e = new Error(`Base incompatível: criada por uma versão mais nova da plataforma (migrações ${estranhas.join(', ')} desconhecidas). Atualize a plataforma; os dados não foram alterados.`); e.code = 'BASE_INCOMPATIVEL'; throw e; }
  for (const f of arquivos) {
    const versao = parseInt(f, 10);
    if (feitas.has(versao)) continue;
    const sql = fs.readFileSync(path.join(DIR_MIGRACOES, f), 'utf8');
    transacao(db, () => {
      db.exec(sql);
      db.prepare('INSERT INTO _migracoes (versao, nome, aplicada_em) VALUES (?, ?, ?)').run(versao, f, agora());
    });
  }
}

// Transação exclusiva: garante, por exemplo, numeração de certificados sem duplicidade.
const profundidade = new WeakMap();
function transacao(db, fn) {
  // Reentrante: dentro de outra transação usa SAVEPOINT (desfaz só a parte interna em caso de erro).
  const nivel = profundidade.get(db) || 0;
  const sp = `sp_${nivel}`;
  db.exec(nivel ? `SAVEPOINT ${sp}` : 'BEGIN IMMEDIATE');
  profundidade.set(db, nivel + 1);
  try {
    const r = fn();
    db.exec(nivel ? `RELEASE ${sp}` : 'COMMIT');
    return r;
  } catch (e) {
    try { db.exec(nivel ? `ROLLBACK TO ${sp}; RELEASE ${sp}` : 'ROLLBACK'); } catch { /* já desfeita */ }
    throw e;
  } finally { profundidade.set(db, nivel); }
}

function agora() { return new Date().toISOString(); }
function novoId() { return crypto.randomUUID(); }
function json(v, padrao = null) { if (v == null || v === '') return padrao; try { return JSON.parse(v); } catch { return padrao; } }

function obterConfig(db, chave, padrao) {
  const r = db.prepare('SELECT valor FROM config WHERE chave = ?').get(chave);
  return r ? json(r.valor, padrao) : padrao;
}
function gravarConfig(db, chave, valor) {
  db.prepare('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(chave, JSON.stringify(valor));
}

// Backup consistente do arquivo do banco (VACUUM INTO) e restauração.
function backup(db, destino) {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  if (fs.existsSync(destino)) throw new Error('O arquivo de backup já existe: ' + destino);
  db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
  return destino;
}

module.exports = { abrir, pendentes, migrar, transacao, agora, novoId, json, obterConfig, gravarConfig, backup };
