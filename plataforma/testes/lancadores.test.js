'use strict';
// RC1 §9 — Lançadores (iniciar_plataforma.bat, resetar_demonstracao.bat, iniciar_producao.bat) e o servidor que eles chamam:
// iniciar/parar/reiniciar, porta ocupada, base ausente/danificada/incompatível, separação demonstração × produção,
// proteção contra exclusão acidental. Executa o servidor real em processos separados, com bases temporárias fictícias.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { abrir, gravarConfig } = require('../src/db');

const RAIZ = path.join(__dirname, '..'), SERVIDOR = path.join(RAIZ, 'servidor.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pm_lanc_'));
const hash = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const portaLivre = () => new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

// Executa o servidor; resolve quando sai (código + saída) ou quando anuncia o endereço (processo vivo).
function rodar(args, env = {}, { esperarInicio = false, limite = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['--no-warnings', SERVIDOR, ...args], { cwd: RAIZ, env: { ...process.env, ...env } });
    let saida = '';
    const fim = setTimeout(() => { p.kill(); reject(new Error('tempo esgotado: ' + saida)); }, limite);
    const ver = d => { saida += d; if (esperarInicio && /Plataforma Mundial em http/.test(saida)) { clearTimeout(fim); resolve({ processo: p, saida: () => saida }); } };
    p.stdout.on('data', ver); p.stderr.on('data', ver);
    p.on('exit', codigo => { clearTimeout(fim); resolve({ codigo, saida }); });
  });
}
const parar = p => new Promise(r => { p.once('exit', r); p.kill(); });

test('porta ocupada: mensagem clara, código 2, nenhuma base criada nem demonstração apagada', async () => {
  const dir = tmp(), ocupa = net.createServer(); await new Promise(r => ocupa.listen(0, '127.0.0.1', r));
  const porta = String(ocupa.address().port);
  try {
    const r = await rodar(['--porta', porta], { BANCO: path.join(dir, 'plataforma.db') });
    assert.equal(r.codigo, 2); assert.match(r.saida, /já está em uso/); assert.doesNotMatch(r.saida, /at .*node:/, 'sem pilha de erro');
    assert.ok(!fs.existsSync(path.join(dir, 'plataforma.db')), 'nada foi criado'); assert.doesNotMatch(r.saida, /TOKEN|token de uso único/);
    // Reset com a demonstração já aberta (porta ocupada): recusado ANTES de tocar no arquivo.
    const demo = path.join(dir, 'demonstracao.db'), d = abrir(demo); require('../seed/demo').popular(d); d.close();
    const r2 = await rodar(['--demo', '--resetar-demo', '--porta', porta], { BANCO: demo });
    assert.equal(r2.codigo, 2); assert.ok(fs.existsSync(demo));
  } finally { ocupa.close(); }
});

test('base danificada ou de versão mais nova: recusada sem alteração do arquivo (código 3)', async () => {
  const dir = tmp(), ruim = path.join(dir, 'plataforma.db');
  fs.writeFileSync(ruim, 'conteúdo que não é uma base SQLite '.repeat(200));
  const h = hash(ruim), r = await rodar(['--porta', String(await portaLivre())], { BANCO: ruim });
  assert.equal(r.codigo, 3); assert.match(r.saida, /danificado/); assert.equal(hash(ruim), h, 'arquivo intocado');
  const nova = path.join(dir, 'nova', 'plataforma.db'), db = abrir(nova); require('../seed/base').carregarBase(db);
  db.prepare("INSERT INTO _migracoes (versao, nome, aplicada_em) VALUES (999, '999_futura.sql', '2030-01-01')").run(); db.close();
  const r2 = await rodar(['--porta', String(await portaLivre())], { BANCO: nova });
  assert.equal(r2.codigo, 3); assert.match(r2.saida, /versão mais nova/);
  const d2 = abrir(nova.replace('plataforma.db', 'copia.db')); d2.close(); // abrir() de outra base segue funcionando
});

test('separação de ambientes: demonstração não abre como produção e vice-versa (código 4)', async () => {
  const dir = tmp(), demo = path.join(dir, 'demonstracao.db'), d = abrir(demo); require('../seed/demo').popular(d); d.close();
  const r = await rodar(['--porta', String(await portaLivre())], { BANCO: demo });
  assert.equal(r.codigo, 4); assert.match(r.saida, /DEMONSTRAÇÃO/);
  const prod = path.join(dir, 'p', 'plataforma.db'), p = abrir(prod); require('../seed/base').carregarBase(p); gravarConfig(p, 'ambiente_base', 'producao'); p.close();
  const r2 = await rodar(['--demo', '--porta', String(await portaLivre())], { BANCO: prod });
  assert.equal(r2.codigo, 4); assert.match(r2.saida, /PRODUÇÃO/);
  // Reset no arquivo de produção (mesmo renomeado para demonstracao.db): recusado e preservado.
  const disfarce = path.join(dir, 'p', 'demonstracao.db'); fs.copyFileSync(prod, disfarce); const h = hash(disfarce);
  const r3 = await rodar(['--demo', '--resetar-demo', '--porta', String(await portaLivre())], { BANCO: disfarce });
  assert.equal(r3.codigo, 5); assert.match(r3.saida, /PRODUÇÃO/); assert.equal(hash(disfarce), h);
});

test('produção: base ausente com backups existentes gera alerta; iniciar, parar e reiniciar preservam a base', async () => {
  const dir = tmp(), banco = path.join(dir, 'plataforma.db');
  fs.mkdirSync(path.join(dir, 'backups')); fs.writeFileSync(path.join(dir, 'backups', 'mundial_20260101T000000Z_diario_abcdef.mbk'), 'x');
  const porta = String(await portaLivre());
  const a = await rodar(['--porta', porta], { BANCO: banco }, { esperarInicio: true });
  try {
    assert.match(a.saida(), /há backups/); assert.match(a.saida(), /token de uso único/);
    assert.equal((await fetch(`http://127.0.0.1:${porta}/`)).status, 200);
  } finally { await parar(a.processo); }
  const token1 = fs.readFileSync(path.join(dir, 'TOKEN_IMPLANTACAO.txt'), 'utf8');
  const b = await rodar(['--porta', porta], { BANCO: banco }, { esperarInicio: true });
  try {
    assert.doesNotMatch(b.saida(), /há backups/, 'base existe: sem alerta');
    // Antes da implantação, cada reinício emite um token novo e invalida o anterior (projeto: "reinicie para gerar outro").
    assert.notEqual(fs.readFileSync(path.join(dir, 'TOKEN_IMPLANTACAO.txt'), 'utf8'), token1);
  } finally { await parar(b.processo); }
  const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(banco, { readOnly: true });
  try { assert.equal(JSON.parse(d.prepare("SELECT valor FROM config WHERE chave = 'ambiente_base'").get().valor), 'producao', 'mesma base reaberta'); } finally { d.close(); }
});

test('demonstração: reset via lançador recria dados fictícios e guarda cópia da anterior', async () => {
  const dir = tmp(), demo = path.join(dir, 'demonstracao.db'), porta = String(await portaLivre());
  // Criar a demonstração no disco pode passar de 30 s em máquina carregada (medido em 14/12/2026): limite de 120 s por subida.
  const a = await rodar(['--demo', '--porta', porta], { BANCO: demo }, { esperarInicio: true, limite: 120000 }); await parar(a.processo);
  const b = await rodar(['--demo', '--resetar-demo', '--porta', porta], { BANCO: demo }, { esperarInicio: true, limite: 120000 });
  try { assert.match(b.saida(), /Cópia da base anterior/); } finally { await parar(b.processo); }
  assert.equal(fs.readdirSync(path.join(dir, 'descartes_demonstracao')).length, 1);
});

test('arquivos .bat: ambientes separados, credenciais só da demonstração, nenhum comando de exclusão', () => {
  const ler = n => fs.readFileSync(path.join(RAIZ, '..', n), 'utf8');
  const demo = ler('iniciar_plataforma.bat'), reset = ler('resetar_demonstracao.bat'), prod = ler('iniciar_producao.bat');
  assert.match(demo, /servidor\.js --demo --porta 8080/); assert.match(reset, /--demo --resetar-demo/);
  assert.match(prod, /servidor\.js --porta 8090/); assert.doesNotMatch(prod, /--demo|demo-admin|resetar/);
  for (const b of [demo, reset, prod]) {
    assert.match(b, /where node/); assert.doesNotMatch(b, /^\s*(del|erase|rd|rmdir)\b/im, 'nenhuma exclusão direta pelo .bat');
    assert.doesNotMatch(b, /reg add|sc create|schtasks|netsh|setx/i, 'nenhuma alteração administrativa do Windows');
  }
});
