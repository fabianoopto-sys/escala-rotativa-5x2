'use strict';
// BETA 0.8 — Backup integral (banco + arquivos, manifesto, hashes, cifra autenticada) e restauração validada/isolada/com reversão.
// Tudo em pastas temporárias isoladas, com dados fictícios. Nunca toca plataforma/dados.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { abrir, obterConfig } = require('../src/db');
const { iniciar } = require('../servidor');
const { popular, SENHAS_DEMO } = require('../seed/demo');
const BK = require('../src/modulos/backup');
const ARQ = require('../src/modulos/arquivos');

const CHAVE = crypto.randomBytes(32);
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
const PDF = Buffer.from('%PDF-1.4\n% material fictício\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const tmp = p => fs.mkdtempSync(path.join(os.tmpdir(), p));

// Popula em memória (rápido) e grava no disco uma única vez.
let MODELO = null;
function baseFicticia(arquivo) {
  if (!MODELO) { const m = abrir(':memory:'); popular(m); MODELO = path.join(tmp('pm_bk_modelo_'), 'modelo.db'); m.exec(`VACUUM INTO '${MODELO}'`); m.close(); }
  fs.copyFileSync(MODELO, arquivo); return abrir(arquivo);
}
function ambiente() {
  const dir = tmp('pm_bk_'), arquivoBanco = path.join(dir, 'plataforma.db');
  const db = baseFicticia(arquivoBanco);
  const a1 = ARQ.salvar(db, { nome: 'material.png', dataUrl: 'data:image/png;base64,' + PNG.toString('base64') }, { dirDados: dir });
  const a2 = ARQ.salvar(db, { nome: 'apostila.pdf', dataUrl: 'data:application/pdf;base64,' + PDF.toString('base64') }, { dirDados: dir });
  require('../src/db').gravarConfig(db, 'cert_identidade_teste', { logo: 'data:image/png;base64,' + PNG.toString('base64') });
  return { dir, arquivoBanco, db, a1, a2 };
}

test('backup integral: banco + arquivos com manifesto (versão, esquema, tamanhos, SHA-256) e cifra autenticada', () => {
  const { dir, db } = ambiente();
  const r = BK.criar(db, { dirDados: dir, chave: CHAVE });
  assert.equal(r.entradas, 3); assert.equal(r.arquivosMateriais, 2); assert.deepEqual(r.avisos, []);
  const buf = fs.readFileSync(path.join(dir, 'backups', r.arquivo));
  assert.ok(!buf.includes(Buffer.from('Carla')) && !buf.includes(Buffer.from('SQLite format')), 'conteúdo não pode ficar legível');
  assert.ok(!buf.includes(CHAVE) && !buf.includes(Buffer.from(CHAVE.toString('base64'))), 'a chave nunca vai no backup');
  const p = BK.abrirPacote(buf, CHAVE);
  assert.equal(p.manifesto.app, require('../src/versao').VERSAO_APP);
  assert.equal(p.manifesto.esquema, BK.esquemaAtual());
  for (const e of p.manifesto.entradas) assert.match(e.sha256, /^[0-9a-f]{64}$/);
  assert.equal(p.manifesto.contagens.funcionarios, db.prepare('SELECT COUNT(*) n FROM funcionarios').get().n);
  assert.equal(obterConfig(db, 'backup_ultimo', {}).arquivo, r.arquivo);
  const v = BK.validar(buf, { chave: CHAVE, ambiente: 'producao' });
  assert.ok(v.ok, JSON.stringify(v.erros)); assert.equal(v.resumo.arquivosMateriais, 2);
});

test('validação rejeita backup corrompido, truncado, adulterado, com outra chave ou de outro ambiente', () => {
  const { dir, db } = ambiente();
  const buf = fs.readFileSync(path.join(dir, 'backups', BK.criar(db, { dirDados: dir, chave: CHAVE }).arquivo));
  const corrompido = Buffer.from(buf); corrompido[corrompido.length - 100] ^= 0xff;
  assert.throws(() => BK.validar(corrompido, { chave: CHAVE }), /corrompido ou adulterado/);
  assert.throws(() => BK.validar(buf.subarray(0, buf.length - 10), { chave: CHAVE }), /incompleto/);
  assert.throws(() => BK.validar(buf.subarray(0, 20), { chave: CHAVE }), /truncado|inválido/);
  assert.throws(() => BK.validar(Buffer.from('PK\x03\x04 não é backup'), { chave: CHAVE }), /não é um backup/);
  assert.throws(() => BK.validar(buf, { chave: crypto.randomBytes(32) }), /outra chave/);
  // Cabeçalho adulterado (ex.: troca do ambiente para burlar a separação) quebra a autenticação.
  const txt = buf.toString('latin1').replace('"ambiente":"producao"', '"ambiente":"demonstr"'); // mesmo tamanho
  assert.throws(() => BK.validar(Buffer.from(txt, 'latin1'), { chave: CHAVE }), /adulterado|incompleto/);
  const v = BK.validar(buf, { chave: CHAVE, ambiente: 'demonstracao' });
  assert.equal(v.ok, false); assert.match(v.erros.join(), /demonstração × produção/);
});

test('validação rejeita travessia de diretórios, nomes perigosos, duplicidade, expansão abusiva e esquema incompatível', () => {
  const { dir, db } = ambiente();
  const banco = path.join(tmp('pm_bk_b_'), 'b.db'); db.exec(`VACUUM INTO '${banco}'`);
  const dados = fs.readFileSync(banco);
  const meta = { criadoEm: new Date().toISOString(), motivo: 'manual', app: 'x', esquema: BK.esquemaAtual(), ambiente: 'producao', contagens: {} };
  const pac = ents => BK.empacotar(ents, meta, CHAVE);
  for (const nome of ['../fora.png', 'arquivos/../../x.png', '/etc/passwd', 'C:\\Windows\\x.png', 'arquivos/link', 'arquivos/a.exe', 'arquivos/sub/a.png'])
    assert.throws(() => BK.abrirPacote(pac([{ nome: 'banco.db', dados }, { nome, dados: PNG }]), CHAVE), /nome não permitido/, nome);
  assert.throws(() => BK.abrirPacote(pac([{ nome: 'banco.db', dados }, { nome: 'arquivos/a.png', dados: PNG }, { nome: 'arquivos/a.png', dados: PNG }]), CHAVE), /repetida/);
  assert.throws(() => BK.abrirPacote(pac([{ nome: 'arquivos/a.png', dados: PNG }]), CHAVE), /sem o banco/);
  // Expansão abusiva: cabeçalho declarando tamanho acima do limite é recusado antes de decifrar.
  const grande = BK.empacotar([{ nome: 'banco.db', dados }], meta, CHAVE), tc = grande.readUInt32BE(11);
  const cab = JSON.parse(grande.subarray(15, 15 + tc).toString()); cab.totalBytes = BK.LIMITES.totalBytes + 1;
  const nc = Buffer.from(JSON.stringify(cab)), tl = Buffer.alloc(4); tl.writeUInt32BE(nc.length);
  const adulterado = Buffer.concat([grande.subarray(0, 11), tl, nc, grande.subarray(15 + tc)]);
  assert.throws(() => BK.abrirPacote(adulterado, CHAVE), /limite|incompleto/);
  // Backup de versão mais nova do sistema: recusado (compatibilidade).
  const novo = abrir(path.join(tmp('pm_bk_n_'), 'n.db')); novo.prepare('INSERT INTO _migracoes VALUES (999, ?, ?)').run('999_futuro.sql', new Date().toISOString());
  const bn = path.join(tmp('pm_bk_nb_'), 'n.db'); novo.exec(`VACUUM INTO '${bn}'`); novo.close();
  const v = BK.validar(BK.empacotar([{ nome: 'banco.db', dados: fs.readFileSync(bn) }], { ...meta, esquema: 999 }, CHAVE), { chave: CHAVE });
  assert.equal(v.ok, false); assert.match(v.erros.join(), /versão mais nova/);
  void dir;
});

test('restauração isolada recupera banco e arquivos byte a byte e funcionalmente (base em uso intocada)', () => {
  const { dir, db, a1, a2 } = ambiente();
  const buf = fs.readFileSync(path.join(dir, 'backups', BK.criar(db, { dirDados: dir, chave: CHAVE }).arquivo));
  const destino = path.join(tmp('pm_bk_iso_'), 'base');
  const r = BK.restaurarIsolado(buf, destino, { chave: CHAVE });
  assert.equal(Object.values(r.integridade)[0], 'ok');
  for (const a of [a1, a2]) {
    const orig = db.prepare('SELECT caminho FROM acad_arquivos WHERE id = ?').get(a.id).caminho;
    assert.ok(fs.readFileSync(path.join(destino, 'arquivos', orig)).equals(fs.readFileSync(path.join(dir, 'arquivos', orig))), 'arquivo idêntico byte a byte');
  }
  const copia = abrir(r.banco);
  const man = BK.abrirPacote(buf, CHAVE).manifesto.contagens;
  for (const t of ['funcionarios', 'usuarios', 'certificados', 'acad_arquivos', 'auditoria', 'config']) assert.equal(copia.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, man[t], t);
  assert.equal(man.funcionarios, db.prepare('SELECT COUNT(*) n FROM funcionarios').get().n);
  assert.ok(copia.prepare("SELECT valor FROM config WHERE chave = 'cert_identidade_teste'").get(), 'configurações (logo) restauradas');
  // Funcional: o módulo de arquivos lê o material na base restaurada.
  assert.ok(ARQ.ler(copia, a2.id, { dirDados: destino }).conteudo.equals(PDF));
  copia.close();
  assert.throws(() => BK.restaurarIsolado(buf, destino, { chave: CHAVE }), /vazia/, 'nunca sobrescreve uma pasta existente');
});

test('restauração da base: backup preventivo, troca consistente e reversão completa em falha', () => {
  const { dir, arquivoBanco, db } = ambiente();
  const nome = BK.criar(db, { dirDados: dir, chave: CHAVE }).arquivo;
  const antes = db.prepare('SELECT COUNT(*) n FROM funcionarios').get().n;
  db.prepare("UPDATE funcionarios SET nome = 'Alterado depois do backup' WHERE id = (SELECT id FROM funcionarios LIMIT 1)").run();
  fs.writeFileSync(path.join(dir, 'arquivos', '00000000-0000-0000-0000-000000000000.png'), PNG);
  // Falha simulada durante a troca: tudo volta como estava (inclusive o arquivo novo).
  let atual = db;
  for (const etapa of ['preparo', 'troca', 'reabertura']) {
    let falha;
    try { BK.restaurar({ db: atual, arquivoBanco, dirDados: dir, nome, ambiente: 'producao', chave: CHAVE, _falharEm: etapa }); } catch (e) { falha = e; }
    assert.ok(falha, etapa);
    if (falha.dbAnterior) { assert.match(falha.message, /desfeita/); atual = falha.dbAnterior; }
    assert.equal(atual.prepare("SELECT COUNT(*) n FROM funcionarios WHERE nome = 'Alterado depois do backup'").get().n, 1, 'base anterior mantida: ' + etapa);
    assert.ok(fs.existsSync(path.join(dir, 'arquivos', '00000000-0000-0000-0000-000000000000.png')), etapa);
  }
  const r = BK.restaurar({ db: atual, arquivoBanco, dirDados: dir, nome, ambiente: 'producao', chave: CHAVE });
  assert.equal(r.db.prepare("SELECT COUNT(*) n FROM funcionarios WHERE nome = 'Alterado depois do backup'").get().n, 0);
  assert.equal(r.db.prepare('SELECT COUNT(*) n FROM funcionarios').get().n, antes);
  assert.ok(!fs.existsSync(path.join(dir, 'arquivos', '00000000-0000-0000-0000-000000000000.png')), 'arquivos voltam ao estado do backup');
  assert.ok(BK.listar(dir).some(b => b.arquivo === r.preventivo && b.motivo === 'antes_restauracao'), 'backup preventivo criado');
  // O preventivo devolve o estado alterado (recuperação do engano).
  const p = BK.abrirPacote(fs.readFileSync(path.join(dir, 'backups', r.preventivo)), CHAVE);
  assert.ok(p.entradas.has('arquivos/00000000-0000-0000-0000-000000000000.png'));
  r.db.close();
});

test('retenção: nada é apagado sem política explícita; com política, mantém o mínimo', () => {
  const { dir, db } = ambiente();
  for (let i = 0; i < 4; i++) BK.criar(db, { dirDados: dir, chave: CHAVE });
  assert.equal(BK.listar(dir).length, 4);
  assert.throws(() => BK.validarPolitica({ automatico: true, manterDias: 1, manterMinimo: 3 }), /7 dias/);
  assert.throws(() => BK.validarPolitica({ automatico: true, manterDias: null, manterMinimo: 1 }), /mínimo 3/);
  require('../src/db').gravarConfig(db, 'backup', { automatico: true, manterDias: 7, manterMinimo: 3 });
  // Envelhece artificialmente os arquivos regravando o cabeçalho não é possível (autenticado): simula com relógio.
  const agora = Date.now; Date.now = () => agora() + 30 * 864e5;
  try { const r = BK.criar(db, { dirDados: dir, chave: CHAVE }); assert.equal(r.removidos.length, 2); } finally { Date.now = agora; }
  assert.equal(BK.listar(dir).length, 3);
});

test('migração pendente em base existente dispara o backup preventivo antes de alterar o esquema', () => {
  const dir = tmp('pm_bk_mig_'), arq = path.join(dir, 'plataforma.db');
  let db = baseFicticia(arq);
  db.exec('DROP TABLE auto_feedbacks; DROP TABLE auto_reflexoes; DROP TABLE auto_avaliacoes; DROP TABLE auto_instrumentos; DELETE FROM _migracoes WHERE versao = 10;');
  db.close();
  const chamadas = [];
  db = abrir(arq, { antesDeMigrar: (d, v) => { chamadas.push(v); BK.criar(d, { dirDados: dir, motivo: 'antes_migracao', chave: CHAVE }); } });
  assert.deepEqual(chamadas, [[10]]);
  const [b] = BK.listar(dir); assert.equal(b.motivo, 'antes_migracao'); assert.equal(b.esquema, BK.esquemaAtual(), 'esquema registrado antes de aplicar a 010');
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'auto_feedbacks'").get(), 'migração aplicada depois do backup');
  db.close();
  const novo = abrir(path.join(tmp('pm_bk_novo_'), 'p.db'), { antesDeMigrar: () => assert.fail('base nova não precisa de backup') }); novo.close();
});

test('HTTP: só a administração faz backup/validação/teste/restauração; confirmação obrigatória; manutenção e auditoria', async () => {
  const dir = tmp('pm_bk_http_'), env = process.env.MUNDIAL_CHAVE_BACKUP;
  process.env.MUNDIAL_CHAVE_BACKUP = CHAVE.toString('base64');
  const app = await iniciar({ porta: 0, arquivoBanco: path.join(dir, 'demonstracao.db'), demo: true, agendador: false, silencioso: true });
  const base = `http://127.0.0.1:${app.porta}`;
  const cli = () => { const c = { cookie: '', csrf: '' };
    c.req = async (m, u, corpo) => { const h = { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) };
      const r = await fetch(base + u, { method: m, headers: h, body: corpo ? JSON.stringify(corpo) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
      return { status: r.status, dados: await r.json() }; };
    c.entrar = async (l, s) => { const r = await c.req('POST', '/api/login', { login: l, senha: s }); assert.equal(r.status, 200); c.csrf = r.dados.csrf; };
    return c; };
  try {
    const adm = cli(), ger = cli(); await adm.entrar('admin', SENHAS_DEMO.admin); await ger.entrar('gerente1', SENHAS_DEMO.gerente1);
    assert.equal((await ger.req('POST', '/api/sistema/backup', {})).status, 403);
    assert.equal((await ger.req('GET', '/api/sistema/backups')).status, 403);
    const b = await adm.req('POST', '/api/sistema/backup', {}); assert.equal(b.status, 200, JSON.stringify(b.dados));
    const nome = b.dados.arquivo;
    assert.equal((await ger.req('POST', `/api/sistema/backups/${nome}/restaurar`, { confirmacao: 'RESTAURAR' })).status, 403);
    const l = await adm.req('GET', '/api/sistema/backups'); assert.equal(l.dados.lista[0].ambiente, 'demonstracao'); assert.equal(l.dados.politica.manterDias, null);
    assert.equal((await adm.req('POST', `/api/sistema/backups/${nome}/validar`, {})).dados.ok, true);
    const t = await adm.req('POST', `/api/sistema/backups/${nome}/testar`, {}); assert.equal(t.dados.integridade, 'ok');
    assert.equal((await adm.req('POST', '/api/sistema/backups/..%2F..%2Fsegredo.mbk/validar', {})).status, 400);
    assert.equal((await adm.req('POST', `/api/sistema/backups/${nome}/restaurar`, {})).status, 400, 'exige digitar RESTAURAR');
    app.db.prepare("UPDATE funcionarios SET nome = 'Depois do backup' WHERE nome = 'Carla Demo'").run();
    app.contexto.manutencao = true; assert.equal((await ger.req('GET', '/api/funcionarios')).status, 503); app.contexto.manutencao = false;
    const r = await adm.req('POST', `/api/sistema/backups/${nome}/restaurar`, { confirmacao: 'RESTAURAR' }); assert.equal(r.status, 200, JSON.stringify(r.dados));
    assert.equal(app.db.prepare("SELECT COUNT(*) n FROM funcionarios WHERE nome = 'Depois do backup'").get().n, 0);
    assert.ok(app.db.prepare("SELECT 1 FROM auditoria WHERE acao = 'restauracao'").get(), 'restauração auditada na base restaurada');
    const ap = await adm.req('GET', '/api/sistema/backups'); assert.ok([401, 200].includes(ap.status));
  } finally { await app.parar(); if (env == null) delete process.env.MUNDIAL_CHAVE_BACKUP; else process.env.MUNDIAL_CHAVE_BACKUP = env; }
});

test('chave de backup (RC1 §7): geração, impressão, perda com backups existentes, rotação explícita e conferência', () => {
  const CK = require('../ferramentas/chave_backup');
  const { dir, db } = ambiente(), log = () => {};
  const salvo = { a: process.env.MUNDIAL_CHAVE_BACKUP, b: process.env.MUNDIAL_ARQUIVO_CHAVE_BACKUP };
  delete process.env.MUNDIAL_CHAVE_BACKUP; delete process.env.MUNDIAL_ARQUIVO_CHAVE_BACKUP;
  try {
    // Geração: o primeiro backup cria a chave fora da pasta de backups; nunca a grava no pacote.
    const b1 = BK.criar(db, { dirDados: dir, motivo: 'manual' });
    const arqChave = path.join(dir, 'chaves', 'backup.key'), chave1 = fs.readFileSync(arqChave, 'utf8').trim();
    assert.equal(CK.executar(['impressao'], { dirDados: dir, log }), b1.impressaoChave);
    assert.ok(!fs.readFileSync(path.join(dir, 'backups', b1.arquivo)).includes(Buffer.from(chave1)), 'chave nunca dentro do backup');
    assert.throws(() => CK.executar(['gerar'], { dirDados: dir, log }), /não será sobrescrita/);
    // Teste/validação: conferência integral com a chave atual; nome com pasta é recusado.
    assert.ok(CK.executar(['conferir', b1.arquivo], { dirDados: dir, log }));
    assert.throws(() => CK.executar(['conferir', '../x.mbk'], { dirDados: dir, log }), /sem pasta/);
    // Perda: com backups existentes, o sistema NÃO cria outra chave em silêncio; backup e restauração falham com orientação.
    fs.renameSync(arqChave, arqChave + '.copia-separada');
    assert.throws(() => BK.criar(db, { dirDados: dir, motivo: 'manual' }), /existem 1 backup/);
    assert.ok(!fs.existsSync(arqChave));
    // Recuperação: devolver a cópia separada restabelece tudo.
    fs.renameSync(arqChave + '.copia-separada', arqChave);
    assert.ok(CK.executar(['conferir', b1.arquivo], { dirDados: dir, log }));
    // Rotação explícita: chave antiga arquivada (separada), chave nova gerada; backups antigos exigem a chave antiga.
    const antiga = path.join(tmp('pm_chave_antiga_'), 'backup-antiga.key'); fs.renameSync(arqChave, antiga);
    const nova = CK.executar(['gerar'], { dirDados: dir, log });
    assert.notEqual(nova, b1.impressaoChave);
    const b2 = BK.criar(db, { dirDados: dir, motivo: 'manual' });
    const lista = CK.executar(['listar'], { dirDados: dir, log });
    assert.deepEqual(lista.map(i => i.abre).sort(), [false, true], 'listar mostra qual backup abre com a chave atual');
    assert.throws(() => CK.executar(['conferir', b1.arquivo], { dirDados: dir, log }), /outra chave/);
    process.env.MUNDIAL_ARQUIVO_CHAVE_BACKUP = antiga; // chave antiga indicada só para ler o backup antigo
    assert.ok(CK.executar(['conferir', b1.arquivo], { dirDados: dir, log }));
    assert.throws(() => CK.executar(['conferir', b2.arquivo], { dirDados: dir, log }), /outra chave/);
  } finally {
    db.close();
    if (salvo.a === undefined) delete process.env.MUNDIAL_CHAVE_BACKUP; else process.env.MUNDIAL_CHAVE_BACKUP = salvo.a;
    if (salvo.b === undefined) delete process.env.MUNDIAL_ARQUIVO_CHAVE_BACKUP; else process.env.MUNDIAL_ARQUIVO_CHAVE_BACKUP = salvo.b;
  }
});
