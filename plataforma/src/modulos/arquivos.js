'use strict';
// BETA 0.6 — Arquivos privados dos materiais pedagógicos (imagens PNG/JPEG/WebP e PDFs).
// Guardados na pasta de dados (fora do repositório), com nome aleatório; o tipo é conferido pelo conteúdo (não pela extensão).
// Vídeos: somente por link https (evita arquivos enormes no servidor local).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { agora, novoId } = require('../db');
const { erro } = require('../http');

const LIMITE = 5 * 1024 * 1024;
const TIPOS = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'application/pdf': '.pdf' };
function tipoReal(buf) {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (buf.length > 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  return null;
}
const pasta = dirDados => { const p = path.join(dirDados || path.join(os.tmpdir(), `pm_arquivos_${process.pid}`), 'arquivos'); fs.mkdirSync(p, { recursive: true }); return p; };
const nomeSeguro = n => String(n || 'arquivo').normalize('NFKC').replace(/[^\w .()\-À-ÿ]/g, '_').slice(0, 100) || 'arquivo';

function salvar(db, { nome, dataUrl }, { dirDados, usuario }) {
  const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!m) throw erro(400, 'Envie o arquivo como data URL (base64).');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) throw erro(400, 'Arquivo vazio.');
  if (buf.length > LIMITE) throw erro(413, 'Arquivo maior que 5 MB. Para vídeos, use um link https.');
  const real = tipoReal(buf);
  if (!real || !TIPOS[real]) throw erro(415, 'Tipo não aceito: envie PNG, JPEG, WebP ou PDF.');
  if (m[1] !== real) throw erro(415, 'O conteúdo do arquivo não corresponde ao tipo informado.');
  const id = novoId(), sha = crypto.createHash('sha256').update(buf).digest('hex');
  const caminho = path.join(pasta(dirDados), id + TIPOS[real]);
  fs.writeFileSync(caminho, buf, { flag: 'wx' });
  db.prepare('INSERT INTO acad_arquivos (id, nome, mime, tamanho, sha256, caminho, criado_por, criado_em) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, nomeSeguro(nome), real, buf.length, sha, path.basename(caminho), usuario?.id || null, agora());
  return { id, nome: nomeSeguro(nome), mime: real, tamanho: buf.length };
}
function ler(db, id, { dirDados }) {
  const a = db.prepare('SELECT * FROM acad_arquivos WHERE id = ?').get(id);
  if (!a) throw erro(404, 'Arquivo não encontrado.');
  const alvo = path.join(pasta(dirDados), path.basename(a.caminho));
  if (!fs.existsSync(alvo)) throw erro(404, 'Arquivo ausente no armazenamento.');
  return { ...a, conteudo: fs.readFileSync(alvo) };
}
function enviar(ctx, a) {
  ctx.res.writeHead(200, { 'Content-Type': a.mime, 'Content-Length': a.conteudo.length, 'Content-Disposition': `inline; filename="${encodeURIComponent(a.nome)}"`,
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" });
  ctx.res.end(a.conteudo);
}

module.exports = { LIMITE, TIPOS, tipoReal, salvar, ler, enviar };
