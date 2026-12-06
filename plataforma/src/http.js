'use strict';
// Servidor HTTP mínimo: roteador, JSON, cookies, cabeçalhos de segurança e arquivos estáticos.
const fs = require('node:fs');
const path = require('node:path');

class ErroHttp extends Error {
  constructor(status, mensagem, detalhes) { super(mensagem); this.status = status; this.detalhes = detalhes; }
}
const erro = (status, msg, detalhes) => new ErroHttp(status, msg, detalhes);

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.pdf': 'application/pdf', '.csv': 'text/csv; charset=utf-8', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

function cabecalhosSeguranca(res, https) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if (https) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

function lerCookies(req) {
  const out = {};
  for (const parte of (req.headers.cookie || '').split(';')) {
    const i = parte.indexOf('=');
    if (i <= 0) continue;
    // Cookie malformado (ex.: "%E0%A4%A", gravado por outro aplicativo em localhost) é ignorado: nunca derruba o servidor.
    try { out[parte.slice(0, i).trim()] = decodeURIComponent(parte.slice(i + 1).trim()); } catch { /* ignorado */ }
  }
  return out;
}

function lerCorpo(req, limite = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const partes = []; let total = 0;
    req.on('data', c => { total += c.length; if (total > limite) { reject(erro(413, 'Arquivo ou requisição grande demais.')); req.destroy(); } else partes.push(c); });
    req.on('end', () => resolve(Buffer.concat(partes)));
    req.on('error', reject);
  });
}

class Roteador {
  constructor() { this.rotas = []; }
  adicionar(metodo, padrao, ...handlers) {
    const nomes = [];
    // Parâmetros depois de "/" ou de "." (ex.: /api/ferias/modelo.:formato); pontos literais são escapados.
    const re = new RegExp('^' + padrao.replace(/([/.]):([a-zA-Z_]+)|\./g, (m, sep, n) => { if (!n) return '\\.'; nomes.push(n); return sep === '.' ? '\\.([^/.]+)' : '/([^/]+)'; }) + '$');
    this.rotas.push({ metodo, re, nomes, handlers });
  }
  get(p, ...h) { this.adicionar('GET', p, ...h); }
  post(p, ...h) { this.adicionar('POST', p, ...h); }
  put(p, ...h) { this.adicionar('PUT', p, ...h); }
  delete(p, ...h) { this.adicionar('DELETE', p, ...h); }
  achar(metodo, caminho) {
    for (const r of this.rotas) {
      if (r.metodo !== metodo) continue;
      const m = r.re.exec(caminho);
      if (m) { const params = {}; try { r.nomes.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); }); } catch { throw erro(400, 'Endereço inválido.'); } return { rota: r, params }; }
    }
    return null;
  }
}

function enviarJson(res, status, dados) {
  const corpo = JSON.stringify(dados);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(corpo);
}

function servirEstatico(res, raiz, caminho) {
  const alvo = path.normalize(path.join(raiz, caminho === '/' ? 'index.html' : caminho));
  if (!alvo.startsWith(path.normalize(raiz))) return false; // impede ../
  if (!fs.existsSync(alvo) || !fs.statSync(alvo).isFile()) return false;
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(alvo).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(alvo).pipe(res);
  return true;
}

function criarManipulador({ roteador, raizPublica, https = false, contexto }) {
  return async (req, res) => {
    cabecalhosSeguranca(res, https);
    let url;
    try { url = new URL(req.url, 'http://local'); if (!req.url.startsWith('/')) throw new Error(); }
    catch { if (!res.headersSent) enviarJson(res, 400, { erro: 'Endereço inválido.' }); return; }
    const ctx = { req, res, url, query: Object.fromEntries(url.searchParams), cookies: lerCookies(req), ip: req.socket.remoteAddress, ...contexto };
    try {
      if (contexto.manutencao) throw erro(503, 'Sistema em manutenção (restauração de backup em andamento). Tente novamente em instantes.');
      const achado = roteador.achar(req.method, url.pathname);
      if (!achado) {
        if (req.method === 'GET' && !url.pathname.startsWith('/api/')) {
          if (servirEstatico(res, raizPublica, url.pathname)) return;
          // páginas da SPA
          const pagina = url.pathname.startsWith('/avaliacao') ? 'avaliacao.html' : url.pathname.startsWith('/validar') ? 'validar.html' : 'index.html';
          if (servirEstatico(res, raizPublica, '/' + pagina)) return;
        }
        throw erro(404, 'Não encontrado.');
      }
      ctx.params = achado.params;
      if (['POST', 'PUT', 'DELETE'].includes(req.method)) {
        const bruto = await lerCorpo(req, ctx.limiteCorpo);
        ctx.bruto = bruto;
        const tipo = req.headers['content-type'] || '';
        if (tipo.includes('application/json') && bruto.length) {
          try { ctx.corpo = JSON.parse(bruto.toString('utf8')); } catch { throw erro(400, 'JSON inválido.'); }
        } else ctx.corpo = {};
      }
      let resultado;
      for (const h of achado.rota.handlers) { resultado = await h(ctx); if (res.writableEnded) return; }
      if (!res.writableEnded) enviarJson(res, resultado && resultado.__status ? resultado.__status : 200, resultado && resultado.__status ? resultado.dados : (resultado ?? { ok: true }));
    } catch (e) {
      // Restrições do banco violadas por dado inválido (duplicidade, referência inexistente, valor fora do permitido): erro do pedido, não do servidor.
      if (!(e instanceof ErroHttp) && e?.code === 'ERR_SQLITE_ERROR' && /constraint failed/i.test(e.message || '')) {
        e = /UNIQUE/i.test(e.message) ? erro(409, 'Registro duplicado: já existe um item com estes dados.') : erro(400, /FOREIGN KEY/i.test(e.message) ? 'Referência inexistente (item relacionado não encontrado).' : 'Dados inválidos para este registro.');
      } else if (!(e instanceof ErroHttp) && e?.code === 'ERR_SQLITE_ERROR' && e.errcode === 1811) {
        e = erro(409, `Operação não permitida: ${e.message}.`); // gatilho de imutabilidade (RAISE): texto definido pela própria plataforma
      }
      const status = e instanceof ErroHttp ? e.status : 500;
      if (status === 500 && !process.env.SILENCIAR_ERROS) console.error('[erro]', e);
      if (!res.headersSent) enviarJson(res, status, { erro: status === 500 ? 'Erro interno. Consulte o registro do servidor.' : e.message, detalhes: e.detalhes });
      else res.end();
    }
  };
}

module.exports = { Roteador, criarManipulador, erro, ErroHttp, enviarJson, lerCookies };
