'use strict';
// Backup INTEGRAL e restauração (BETA 0.8).
// Conteúdo: banco (instantâneo consistente via VACUUM INTO) + arquivos privados dos materiais (dados/arquivos), com manifesto
// (versão do app e do esquema, data, ambiente, nomes, tamanhos e SHA-256) e contagem de registros por tabela.
// Logo, assinaturas autorizadas e configurações ficam no banco (tabela config) e entram no instantâneo.
// Cifra autenticada AES-256-GCM. A chave NUNCA é gravada no backup: vem de MUNDIAL_CHAVE_BACKUP (base64/hex de 32 bytes),
// de MUNDIAL_ARQUIVO_CHAVE_BACKUP ou, na falta, de dados/chaves/backup.key (fora da pasta de backups; guarde uma cópia separada).
// Controle de escrita: criação e restauração rodam de forma síncrona no processo do servidor, então nenhuma requisição grava
// no banco ou nos arquivos durante o instantâneo; a restauração ainda liga o modo de manutenção.
// Retenção: por padrão NADA é apagado; só com política explícita configurada pela administração.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { erro } = require('../http');
const { VERSAO_APP } = require('../versao');

const MAGICO = Buffer.from('MUNDIALBK1\n', 'latin1');
const FORMATO = 1;
const LIMITES = { entradas: 20000, totalBytes: 2 * 1024 ** 3, cabecalho: 64 * 1024, manifesto: 8 * 1024 * 1024 };
const NOME_BANCO = 'banco.db';
const NOME_ARQUIVO = /^arquivos\/[A-Za-z0-9-]{1,80}\.(png|jpg|webp|pdf)$/;
const NOME_BACKUP = /^mundial_[0-9TZ-]+_[a-z_]+_[0-9a-f]{6}\.mbk$/;
const MOTIVOS = { manual: 'Manual', diario: 'Diário (automático)', antes_migracao: 'Antes de atualização/migração', antes_restauracao: 'Antes de restauração', antes_importacao: 'Antes de importação pedagógica (Academia)' };
const POLITICA_PADRAO = { automatico: true, manterDias: null, manterMinimo: 10 };

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const pastaBackups = dirDados => path.join(dirDados, 'backups');
const pastaArquivos = dirDados => path.join(dirDados, 'arquivos');

// ---------- Chave ----------
function decodificarChave(txt) {
  const t = String(txt || '').trim();
  const b = /^[0-9a-f]{64}$/i.test(t) ? Buffer.from(t, 'hex') : Buffer.from(t, 'base64');
  if (b.length !== 32) throw erro(500, 'Chave de backup inválida (são necessários 32 bytes em base64 ou hexadecimal).');
  return b;
}
const impressao = k => sha(Buffer.concat([Buffer.from('mundial-backup-v1|'), k])).slice(0, 16);
function obterChave({ dirDados, criar = true, chave = null } = {}) {
  if (chave) return { chave, origem: 'informada', impressao: impressao(chave) };
  if (process.env.MUNDIAL_CHAVE_BACKUP) { const k = decodificarChave(process.env.MUNDIAL_CHAVE_BACKUP); return { chave: k, origem: 'variável de ambiente', impressao: impressao(k) }; }
  const arq = process.env.MUNDIAL_ARQUIVO_CHAVE_BACKUP || path.join(dirDados, 'chaves', 'backup.key');
  if (!fs.existsSync(arq)) {
    if (!criar) throw erro(409, 'Chave de backup não encontrada. Restaure a cópia separada da chave antes de continuar.');
    // Perda da chave com backups existentes: NUNCA criar outra em silêncio (os backups antigos ficariam ilegíveis sem aviso).
    const bk = dirDados && fs.existsSync(pastaBackups(dirDados)) ? fs.readdirSync(pastaBackups(dirDados)).filter(n => NOME_BACKUP.test(n)) : [];
    if (bk.length) throw erro(409, `Chave de backup não encontrada, mas existem ${bk.length} backup(s) cifrado(s). Restaure a cópia separada da chave ou, se ela foi perdida de vez, gere uma nova de forma explícita (node ferramentas/chave_backup.js gerar).`);
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(arq, crypto.randomBytes(32).toString('base64') + '\n', { flag: 'wx', mode: 0o600 });
  }
  const k = decodificarChave(fs.readFileSync(arq, 'utf8'));
  return { chave: k, origem: process.env.MUNDIAL_ARQUIVO_CHAVE_BACKUP ? 'arquivo indicado' : 'arquivo local (dados/chaves)', arquivo: arq, impressao: impressao(k) };
}

// ---------- Empacotamento ----------
const aad = c => Buffer.from([c.formato, c.criadoEm, c.motivo, c.app, c.esquema, c.ambiente, c.impressaoChave, c.iv].join('|'));
function empacotar(entradas, meta, chave) {
  let desl = 0;
  const lista = entradas.map(e => { const it = { nome: e.nome, tamanho: e.dados.length, sha256: sha(e.dados), deslocamento: desl }; desl += e.dados.length; return it; });
  const manifesto = Buffer.from(JSON.stringify({ ...meta, formato: FORMATO, entradas: lista, totalBytes: desl }));
  const tam = Buffer.alloc(4); tam.writeUInt32BE(manifesto.length);
  const claro = Buffer.concat([tam, manifesto, ...entradas.map(e => e.dados)]);
  const iv = crypto.randomBytes(12);
  const cab = { formato: FORMATO, criadoEm: meta.criadoEm, motivo: meta.motivo, app: meta.app, esquema: meta.esquema, ambiente: meta.ambiente,
    cifra: 'aes-256-gcm', impressaoChave: impressao(chave), iv: iv.toString('base64'), entradas: lista.length, totalBytes: desl };
  const c = crypto.createCipheriv('aes-256-gcm', chave, iv); c.setAAD(aad(cab));
  const cifrado = Buffer.concat([c.update(claro), c.final()]);
  cab.tag = c.getAuthTag().toString('base64'); cab.tamanhoCifrado = cifrado.length; cab.sha256Cifrado = sha(cifrado);
  const cb = Buffer.from(JSON.stringify(cab)), tc = Buffer.alloc(4); tc.writeUInt32BE(cb.length);
  return Buffer.concat([MAGICO, tc, cb, cifrado]);
}

function lerCabecalho(buf) {
  if (buf.length < MAGICO.length + 4 || !buf.subarray(0, MAGICO.length).equals(MAGICO)) throw erro(400, 'O arquivo não é um backup da Plataforma Mundial.');
  const tc = buf.readUInt32BE(MAGICO.length);
  if (tc > LIMITES.cabecalho || MAGICO.length + 4 + tc > buf.length) throw erro(400, 'Cabeçalho do backup inválido ou truncado.');
  let cab; try { cab = JSON.parse(buf.subarray(MAGICO.length + 4, MAGICO.length + 4 + tc).toString('utf8')); } catch { throw erro(400, 'Cabeçalho do backup ilegível.'); }
  if (cab.formato !== FORMATO || cab.cifra !== 'aes-256-gcm') throw erro(400, `Formato de backup não suportado (${cab.formato}).`);
  return { cab, inicio: MAGICO.length + 4 + tc };
}

// Lê, decifra e confere tudo. Rejeita: arquivo truncado/corrompido/adulterado, chave diferente, nomes perigosos (travessia de
// diretórios, caminhos absolutos, links), entradas repetidas, tamanhos incoerentes e expansão abusiva.
function abrirPacote(buf, chave) {
  if (buf.length > LIMITES.totalBytes + LIMITES.manifesto + LIMITES.cabecalho) throw erro(413, 'Backup acima do limite aceito.');
  const { cab, inicio } = lerCabecalho(buf);
  if (cab.impressaoChave !== impressao(chave)) throw erro(400, 'Este backup foi cifrado com outra chave. Use a cópia da chave correspondente.');
  const cifrado = buf.subarray(inicio);
  if (cifrado.length !== cab.tamanhoCifrado) throw erro(400, 'Backup incompleto (tamanho diferente do registrado).');
  if (!(cab.totalBytes >= 0 && cab.totalBytes <= LIMITES.totalBytes) || !(cab.entradas >= 1 && cab.entradas <= LIMITES.entradas)) throw erro(400, 'Backup recusado: tamanho ou quantidade de arquivos acima do limite.');
  let claro;
  try { const d = crypto.createDecipheriv('aes-256-gcm', chave, Buffer.from(cab.iv, 'base64')); d.setAAD(aad(cab)); d.setAuthTag(Buffer.from(cab.tag, 'base64')); claro = Buffer.concat([d.update(cifrado), d.final()]); }
  catch { throw erro(400, 'Backup corrompido ou adulterado (falha na verificação de autenticidade).'); }
  const tm = claro.readUInt32BE(0);
  if (tm > LIMITES.manifesto || 4 + tm > claro.length) throw erro(400, 'Manifesto inválido.');
  const man = JSON.parse(claro.subarray(4, 4 + tm).toString('utf8'));
  const corpo = claro.subarray(4 + tm), nomes = new Set(), entradas = new Map();
  if (!Array.isArray(man.entradas) || man.entradas.length !== cab.entradas || man.totalBytes !== corpo.length) throw erro(400, 'Manifesto incoerente com o conteúdo.');
  for (const e of man.entradas) {
    if (typeof e.nome !== 'string' || (e.nome !== NOME_BANCO && !NOME_ARQUIVO.test(e.nome))) throw erro(400, `Entrada recusada (nome não permitido): ${String(e.nome).slice(0, 80)}`);
    if (nomes.has(e.nome)) throw erro(400, `Entrada repetida: ${e.nome}`);
    if (!(Number.isInteger(e.tamanho) && Number.isInteger(e.deslocamento) && e.deslocamento >= 0 && e.deslocamento + e.tamanho <= corpo.length)) throw erro(400, `Tamanho incoerente: ${e.nome}`);
    const dados = corpo.subarray(e.deslocamento, e.deslocamento + e.tamanho);
    if (sha(dados) !== e.sha256) throw erro(400, `Hash diferente do manifesto: ${e.nome}`);
    nomes.add(e.nome); entradas.set(e.nome, dados);
  }
  if (!entradas.has(NOME_BANCO)) throw erro(400, 'Backup sem o banco de dados.');
  return { cab, manifesto: man, entradas };
}

// ---------- Criação ----------
const esquemaAtual = () => Math.max(...fs.readdirSync(path.join(__dirname, '..', 'migracoes')).filter(f => /^\d{3}_.+\.sql$/.test(f)).map(f => parseInt(f, 10)));
const contagens = db => Object.fromEntries(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()
  .map(t => [t.name, db.prepare(`SELECT COUNT(*) AS n FROM "${t.name.replace(/"/g, '""')}"`).get().n]));
const carimbo = () => new Date().toISOString().replace(/[:.]/g, '-');

function criar(db, { dirDados, motivo = 'manual', ambiente = 'producao', chave = null, aplicarRetencao = true } = {}) {
  if (!dirDados) throw erro(409, 'Backup indisponível com banco em memória.');
  if (!MOTIVOS[motivo]) throw erro(400, 'Motivo de backup inválido.');
  const k = obterChave({ dirDados, chave });
  const destDir = pastaBackups(dirDados); fs.mkdirSync(destDir, { recursive: true });
  const tmpDb = path.join(destDir, `.tmp_${crypto.randomUUID()}.db`), avisos = [];
  let banco;
  try { db.exec(`VACUUM INTO '${tmpDb.replace(/'/g, "''")}'`); banco = fs.readFileSync(tmpDb); } finally { fs.rmSync(tmpDb, { force: true }); }
  const entradas = [{ nome: NOME_BANCO, dados: banco }], pa = pastaArquivos(dirDados);
  const registrados = new Map();
  try { for (const a of db.prepare('SELECT caminho, sha256 FROM acad_arquivos').all()) registrados.set(path.basename(a.caminho), a.sha256); } catch { /* esquema antigo */ }
  if (fs.existsSync(pa)) for (const n of fs.readdirSync(pa).sort()) {
    const nome = 'arquivos/' + n, alvo = path.join(pa, n), st = fs.lstatSync(alvo);
    if (!st.isFile() || st.isSymbolicLink() || !NOME_ARQUIVO.test(nome)) { avisos.push(`Ignorado (não é arquivo de material): ${n}`); continue; }
    const dados = fs.readFileSync(alvo);
    if (registrados.has(n) && registrados.get(n) !== sha(dados)) avisos.push(`Arquivo diferente do registrado no banco: ${n}`);
    if (!registrados.has(n)) avisos.push(`Arquivo sem registro no banco (incluído mesmo assim): ${n}`);
    entradas.push({ nome, dados });
  }
  for (const n of registrados.keys()) if (!fs.existsSync(path.join(pa, n))) avisos.push(`Arquivo registrado no banco e ausente no armazenamento: ${n}`);
  const meta = { criadoEm: new Date().toISOString(), motivo, app: VERSAO_APP, esquema: db.prepare('SELECT MAX(versao) AS v FROM _migracoes').get().v, ambiente,
    contagens: contagens(db), avisos };
  const pacote = empacotar(entradas, meta, k.chave);
  const nome = `mundial_${carimbo()}_${motivo}_${crypto.randomBytes(3).toString('hex')}.mbk`, final = path.join(destDir, nome), tmp = final + '.parcial';
  fs.writeFileSync(tmp, pacote, { flag: 'wx' }); fs.renameSync(tmp, final);
  abrirPacote(fs.readFileSync(final), k.chave); // verificação imediata (leitura, autenticidade e hashes)
  const r = { arquivo: nome, tamanho: pacote.length, entradas: entradas.length, arquivosMateriais: entradas.length - 1, avisos, impressaoChave: k.impressao, origemChave: k.origem, criadoEm: meta.criadoEm, motivo };
  require('../db').gravarConfig(db, 'backup_ultimo', { em: meta.criadoEm, arquivo: nome, motivo, ambiente, avisos: avisos.length });
  if (aplicarRetencao) r.removidos = aplicarPolitica(db, dirDados, ambiente);
  return r;
}

// ---------- Listagem e política ----------
function politica(db) { return { ...POLITICA_PADRAO, ...require('../db').obterConfig(db, 'backup', {}) }; }
function validarPolitica(p) {
  const e = [];
  if (p.manterDias != null && !(Number.isInteger(p.manterDias) && p.manterDias >= 7)) e.push('A retenção deve ser de pelo menos 7 dias (ou vazia para nunca apagar).');
  if (!(Number.isInteger(p.manterMinimo) && p.manterMinimo >= 3)) e.push('Mantenha no mínimo 3 backups.');
  if (typeof p.automatico !== 'boolean') e.push('Informe se o backup diário automático fica ligado.');
  if (e.length) throw erro(400, e.join(' '));
}
function listar(dirDados, ambiente = null) {
  const d = pastaBackups(dirDados); if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter(n => NOME_BACKUP.test(n)).map(n => {
    const alvo = path.join(d, n), st = fs.statSync(alvo);
    try {
      const fd = fs.openSync(alvo, 'r'), b = Buffer.alloc(Math.min(st.size, LIMITES.cabecalho + 64)); fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd);
      const { cab } = lerCabecalho(b);
      return { arquivo: n, tamanho: st.size, criadoEm: cab.criadoEm, motivo: cab.motivo, motivoRotulo: MOTIVOS[cab.motivo] || cab.motivo, app: cab.app, esquema: cab.esquema, ambiente: cab.ambiente, entradas: cab.entradas, impressaoChave: cab.impressaoChave };
    } catch (e) { return { arquivo: n, tamanho: st.size, erro: e.message }; }
  }).filter(b => !ambiente || b.ambiente === ambiente || b.erro).sort((a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')));
}
// Só apaga com política explícita (manterDias definido), mantendo sempre os N mais recentes válidos.
function aplicarPolitica(db, dirDados, ambiente) {
  const p = politica(db); if (p.manterDias == null) return [];
  const limite = Date.now() - p.manterDias * 864e5, validos = listar(dirDados, ambiente).filter(b => !b.erro), removidos = [];
  validos.slice(p.manterMinimo).forEach(b => { if (Date.parse(b.criadoEm) < limite) { fs.rmSync(path.join(pastaBackups(dirDados), b.arquivo)); removidos.push(b.arquivo); } });
  return removidos;
}
function caminhoBackup(dirDados, nome) {
  if (!NOME_BACKUP.test(String(nome || ''))) throw erro(400, 'Nome de backup inválido.');
  const alvo = path.join(pastaBackups(dirDados), path.basename(nome));
  if (!fs.existsSync(alvo)) throw erro(404, 'Backup não encontrado.');
  return alvo;
}

// ---------- Validação e restauração isolada ----------
// Extrai para uma pasta NOVA (nunca sobre a base em uso), abre o banco e confere integridade, esquema, contagens e vínculos.
function extrair(pacote, destino) {
  if (fs.existsSync(destino) && fs.readdirSync(destino).length) throw erro(409, 'A pasta de restauração isolada precisa estar vazia.');
  fs.mkdirSync(path.join(destino, 'arquivos'), { recursive: true });
  const raiz = path.resolve(destino);
  for (const [nome, dados] of pacote.entradas) {
    const alvo = path.resolve(raiz, nome);
    if (!alvo.startsWith(raiz + path.sep)) throw erro(400, `Entrada fora da pasta de destino: ${nome}`);
    fs.writeFileSync(alvo, dados, { flag: 'wx' });
  }
  return path.join(destino, NOME_BANCO);
}
function conferirBanco(arquivoDb, manifesto, entradas) {
  const erros = [], avisos = [];
  const db = new DatabaseSync(arquivoDb, { readOnly: true });
  try {
    const ic = db.prepare('PRAGMA integrity_check').all().map(r => Object.values(r)[0]);
    if (ic.join() !== 'ok') erros.push('Banco do backup falhou na verificação de integridade.');
    const tabelas = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(t => t.name));
    for (const t of ['_migracoes', 'usuarios', 'funcionarios', 'estabelecimentos', 'auditoria']) if (!tabelas.has(t)) erros.push(`Tabela essencial ausente: ${t}.`);
    if (tabelas.has('_migracoes')) {
      const v = db.prepare('SELECT MAX(versao) AS v FROM _migracoes').get().v;
      if (v > esquemaAtual()) erros.push(`Backup de uma versão mais nova do sistema (esquema ${v}; este sistema vai até ${esquemaAtual()}). Atualize o sistema antes de restaurar.`);
      if (v !== manifesto.esquema) erros.push('Versão do esquema diferente da registrada no manifesto.');
    }
    if (!erros.length) {
      const atual = contagens(db);
      for (const [t, n] of Object.entries(manifesto.contagens || {})) if (atual[t] !== n) erros.push(`Contagem divergente em ${t}: manifesto ${n}, banco ${atual[t]}.`);
      if (tabelas.has('acad_arquivos')) for (const a of db.prepare('SELECT caminho FROM acad_arquivos').all())
        if (!entradas.has('arquivos/' + path.basename(a.caminho))) avisos.push(`Material registrado sem arquivo no backup: ${path.basename(a.caminho)}`);
    }
  } finally { db.close(); }
  return { erros, avisos };
}
function validar(buf, { chave, ambiente = null }) {
  const pacote = abrirPacote(buf, chave), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pm_validacao_'));
  try {
    const { erros, avisos } = conferirBanco(extrair(pacote, tmp), pacote.manifesto, pacote.entradas);
    if (ambiente && pacote.cab.ambiente !== ambiente) erros.push(`Backup do ambiente "${pacote.cab.ambiente}" não pode ser restaurado no ambiente "${ambiente}" (separação demonstração × produção).`);
    return { ok: !erros.length, erros, avisos: [...(pacote.manifesto.avisos || []), ...avisos], resumo: resumo(pacote) };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
const resumo = p => ({ criadoEm: p.cab.criadoEm, motivo: p.cab.motivo, app: p.cab.app, esquema: p.cab.esquema, ambiente: p.cab.ambiente, entradas: p.cab.entradas,
  arquivosMateriais: p.cab.entradas - 1, totalBytes: p.cab.totalBytes, registros: Object.values(p.manifesto.contagens || {}).reduce((a, b) => a + b, 0) });

// Restauração isolada (teste de recuperação): extrai, aplica migrações pendentes numa cópia e confere tudo.
function restaurarIsolado(buf, destino, { chave }) {
  const pacote = abrirPacote(buf, chave), arqDb = extrair(pacote, destino);
  const { erros, avisos } = conferirBanco(arqDb, pacote.manifesto, pacote.entradas);
  if (erros.length) throw erro(400, erros.join(' '));
  const db = require('../db').abrir(arqDb); // aplica migrações pendentes somente na cópia isolada
  try { return { ok: true, avisos, resumo: resumo(pacote), banco: arqDb, contagens: contagens(db), integridade: db.prepare('PRAGMA integrity_check').get() }; }
  finally { db.close(); }
}

// ---------- Restauração da base em uso ----------
// 1) valida  2) backup preventivo  3) prepara em área separada (staging)  4) troca consistente  5) reabre; desfaz tudo em falha.
function restaurar({ db, arquivoBanco, dirDados, nome, ambiente, chave = null, _falharEm = null }) {
  const k = obterChave({ dirDados, chave, criar: false });
  const buf = fs.readFileSync(caminhoBackup(dirDados, nome));
  const v = validar(buf, { chave: k.chave, ambiente });
  if (!v.ok) throw erro(400, 'Backup recusado: ' + v.erros.join(' '));
  const preventivo = criar(db, { dirDados, motivo: 'antes_restauracao', ambiente, chave: k.chave, aplicarRetencao: false });
  const area = path.join(dirDados, 'restauracao', carimbo()), novo = path.join(area, 'novo'), anterior = path.join(area, 'anterior');
  restaurarIsolado(buf, novo, { chave: k.chave });
  if (_falharEm === 'preparo') throw erro(500, 'Falha simulada no preparo.');
  const pa = pastaArquivos(dirDados), movidos = [];
  let novoDbAberto = null, trocouArquivos = false;
  const mover = (de, para) => { if (fs.existsSync(de)) { fs.mkdirSync(path.dirname(para), { recursive: true }); fs.renameSync(de, para); movidos.push([de, para]); } };
  db.close();
  try {
    fs.mkdirSync(anterior, { recursive: true });
    for (const suf of ['', '-wal', '-shm']) mover(arquivoBanco + suf, path.join(anterior, path.basename(arquivoBanco) + suf));
    mover(pa, path.join(anterior, 'arquivos'));
    if (_falharEm === 'troca') throw new Error('Falha simulada durante a troca.');
    fs.renameSync(path.join(novo, NOME_BANCO), arquivoBanco);
    fs.renameSync(path.join(novo, 'arquivos'), pa); trocouArquivos = true;
    const novoDb = novoDbAberto = require('../db').abrir(arquivoBanco);
    if (_falharEm === 'reabertura') throw new Error('Falha simulada após a troca.');
    if (novoDb.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('Banco restaurado falhou na verificação de integridade.');
    // Sucesso: a área de trabalho (com a base anterior SEM cifra) é apagada; a base anterior fica preservada no backup
    // preventivo cifrado ("antes_restauracao"), conferido no momento da criação.
    try { fs.rmSync(area, { recursive: true, force: true }); } catch { /* limpeza best-effort; não afeta a restauração */ }
    return { db: novoDb, preventivo: preventivo.arquivo, area: null, resumo: v.resumo, avisos: v.avisos };
  } catch (e) {
    // Desfaz: devolve a base anterior exatamente como estava.
    try { novoDbAberto?.close(); } catch { /* já fechado */ }
    for (const suf of ['', '-wal', '-shm']) fs.rmSync(arquivoBanco + suf, { force: true }); // remove só o que a troca colocou (o original está em "anterior")
    if (trocouArquivos) fs.rmSync(pa, { recursive: true, force: true });
    for (const [de, para] of movidos.reverse()) fs.renameSync(para, de);
    const dbAnterior = require('../db').abrir(arquivoBanco);
    const falha = erro(500, `Restauração desfeita (a base anterior foi mantida): ${e.message}`); falha.dbAnterior = dbAnterior; falha.preventivo = preventivo.arquivo;
    throw falha;
  }
}

module.exports = { criar, listar, validar, restaurar, restaurarIsolado, abrirPacote, empacotar, obterChave, politica, validarPolitica, caminhoBackup,
  esquemaAtual, impressao, lerCabecalho, MOTIVOS, POLITICA_PADRAO, LIMITES, NOME_BANCO };
