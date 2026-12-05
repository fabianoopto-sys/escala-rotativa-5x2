'use strict';
// Gerador mínimo de PDF (texto, linhas, retângulos) com fontes-padrão Times/Helvetica e codificação WinAnsi.
// Larguras das fontes (métricas AFM padrão, em 1/1000 em) para centralizar o texto.
const LARG = {
  Times: { ' ': 250, a: 444, b: 500, c: 444, d: 500, e: 444, f: 333, g: 500, h: 500, i: 278, j: 278, k: 500, l: 278, m: 778, n: 500, o: 500, p: 500, q: 500, r: 333, s: 389, t: 278, u: 500, v: 500, w: 722, x: 500, y: 500, z: 444,
    A: 722, B: 667, C: 667, D: 722, E: 611, F: 556, G: 722, H: 722, I: 333, J: 389, K: 722, L: 611, M: 889, N: 722, O: 722, P: 556, Q: 722, R: 667, S: 556, T: 611, U: 722, V: 722, W: 944, X: 722, Y: 722, Z: 611,
    '.': 250, ',': 250, '-': 333, ':': 278, '/': 278, '(': 333, ')': 333, '—': 1000, '–': 500, 'º': 310, '"': 408, "'": 180, '°': 400, '•': 350, '&': 778 },
  Helvetica: { ' ': 278, a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
    A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
    '.': 278, ',': 278, '-': 333, ':': 278, '/': 278, '(': 333, ')': 333, '—': 1000, '–': 556, 'º': 365, '•': 350, '&': 667 },
};
const FONTES = { F1: ['Times-Roman', 'Times', 1], F2: ['Times-Bold', 'Times', 1.06], F3: ['Times-Italic', 'Times', 0.98], F4: ['Helvetica', 'Helvetica', 1], F5: ['Helvetica-Bold', 'Helvetica', 1.05] };
const base = c => c.normalize('NFD').replace(/[̀-ͯ]/g, '');

function largura(texto, fonte, tamanho) {
  const [, familia, fator] = FONTES[fonte];
  let w = 0;
  for (const ch of String(texto)) w += LARG[familia][ch] ?? LARG[familia][base(ch)] ?? (/[0-9]/.test(ch) ? (familia === 'Times' ? 500 : 556) : 500);
  return w * fator * tamanho / 1000;
}

// WinAnsi (cp1252) para os caracteres usados em português.
const CP1252 = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };
function codificar(texto) {
  const out = [];
  for (const ch of String(texto)) {
    const c = ch.codePointAt(0);
    if (CP1252[ch]) out.push(CP1252[ch]);
    else if (c < 256) out.push(c);
    else out.push(0x3f);
  }
  return Buffer.from(out).toString('latin1').replace(/([\\()])/g, '\\$1');
}

// Imagens: JPEG embutido sem recompressão (DCTDecode); PNG (8 bits, sem entrelaçamento) decodificado e recomprimido, com transparência via SMask.
const zlib = require('node:zlib');
function lerImagem(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) throw new Error('Imagem inválida.');
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    for (let i = 2; i < buf.length - 9;) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xc2) {
        const comp = buf[i + 9];
        return { largura: buf.readUInt16BE(i + 7), altura: buf.readUInt16BE(i + 5), cor: comp === 1 ? 'DeviceGray' : comp === 4 ? 'DeviceCMYK' : 'DeviceRGB', filtro: 'DCTDecode', dados: buf, mime: 'image/jpeg' };
      }
      i += 2 + len;
    }
    throw new Error('JPEG sem cabeçalho de dimensões.');
  }
  if (buf.readUInt32BE(0) === 0x89504e47) {
    let i = 8, ihdr = null, plte = null, trns = null; const idat = [];
    while (i < buf.length) {
      const len = buf.readUInt32BE(i), tipo = buf.toString('latin1', i + 4, i + 8), d = buf.subarray(i + 8, i + 8 + len);
      if (tipo === 'IHDR') ihdr = { w: d.readUInt32BE(0), h: d.readUInt32BE(4), bits: d[8], tipo: d[9], entrelacado: d[12] };
      else if (tipo === 'PLTE') plte = d; else if (tipo === 'tRNS') trns = d; else if (tipo === 'IDAT') idat.push(d); else if (tipo === 'IEND') break;
      i += 12 + len;
    }
    if (!ihdr || ihdr.bits !== 8 || ihdr.entrelacado || ![0, 2, 3, 4, 6].includes(ihdr.tipo)) throw new Error('PNG não suportado (use 8 bits, sem entrelaçamento) ou envie JPEG.');
    const { w, h } = ihdr, bpp = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ihdr.tipo], stride = w * bpp;
    if (w > 4000 || h > 4000) throw new Error('Imagem grande demais (máximo 4000 px).');
    const raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(stride * h);
    for (let y = 0; y < h; y++) {
      const f = raw[y * (stride + 1)], lin = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
      for (let x = 0; x < stride; x++) {
        const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
        let v = lin[x];
        if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
        else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        px[y * stride + x] = v & 255;
      }
    }
    const n = w * h, cinza = ihdr.tipo === 0 || ihdr.tipo === 4, cor = Buffer.alloc(n * (cinza ? 1 : 3)), alfa = Buffer.alloc(n, 255); let temAlfa = false;
    for (let k = 0; k < n; k++) {
      if (ihdr.tipo === 0) cor[k] = px[k];
      else if (ihdr.tipo === 4) { cor[k] = px[2 * k]; alfa[k] = px[2 * k + 1]; }
      else if (ihdr.tipo === 2) px.copy(cor, 3 * k, 3 * k, 3 * k + 3);
      else if (ihdr.tipo === 6) { px.copy(cor, 3 * k, 4 * k, 4 * k + 3); alfa[k] = px[4 * k + 3]; }
      else { const idx = px[k]; if (!plte || 3 * idx + 2 >= plte.length) throw new Error('PNG com paleta inválida.'); plte.copy(cor, 3 * k, 3 * idx, 3 * idx + 3); if (trns && idx < trns.length) alfa[k] = trns[idx]; }
      if (alfa[k] !== 255) temAlfa = true;
    }
    return { largura: w, altura: h, cor: cinza ? 'DeviceGray' : 'DeviceRGB', filtro: 'FlateDecode', dados: zlib.deflateSync(cor), mascara: temAlfa ? zlib.deflateSync(alfa) : null, mime: 'image/png' };
  }
  throw new Error('Formato de imagem não suportado (use PNG ou JPEG).');
}

class Pagina {
  constructor(largura = 842, altura = 595) { this.l = largura; this.a = altura; this.ops = []; this.imagens = {}; }
  // Desenha a imagem dentro da caixa (x, y, larg, alt), mantendo a proporção e centralizando.
  imagem(chave, img, x, y, larg, alt) {
    const esc = Math.min(larg / img.largura, alt / img.altura), w = img.largura * esc, hh = img.altura * esc;
    this.imagens[chave] = img;
    this.ops.push(`q ${w.toFixed(2)} 0 0 ${hh.toFixed(2)} ${(x + (larg - w) / 2).toFixed(2)} ${(y + (alt - hh) / 2).toFixed(2)} cm /${chave} Do Q`);
    return this;
  }
  cor(r, g, b, preenchimento = true) { this.ops.push(`${r} ${g} ${b} ${preenchimento ? 'rg' : 'RG'}`); return this; }
  retangulo(x, y, w, h, { preencher = false, contorno = false, espessura = 1 } = {}) { this.ops.push(`${espessura} w ${x} ${y} ${w} ${h} re ${preencher && contorno ? 'B' : preencher ? 'f' : 'S'}`); return this; }
  linha(x1, y1, x2, y2, espessura = 1) { this.ops.push(`${espessura} w ${x1} ${y1} m ${x2} ${y2} l S`); return this; }
  tracejado(ativo) { this.ops.push(ativo ? '[3 3] 0 d' : '[] 0 d'); return this; }
  texto(x, y, txt, fonte = 'F1', tamanho = 12, { alinhar = 'esquerda', espacamento = 0 } = {}) {
    let w = largura(txt, fonte, tamanho) + espacamento * Math.max(0, [...String(txt)].length - 1);
    const xx = alinhar === 'centro' ? x - w / 2 : alinhar === 'direita' ? x - w : x;
    this.ops.push(`BT /${fonte} ${tamanho} Tf ${espacamento} Tc ${xx.toFixed(2)} ${y.toFixed(2)} Td (${codificar(txt)}) Tj ET`);
    return this;
  }
  // Quebra o texto em linhas que caibam na largura e centraliza.
  paragrafo(xCentro, y, txt, fonte, tamanho, larguraMax, entrelinha = tamanho * 1.35) {
    const palavras = String(txt).split(/\s+/); let linhaAtual = '', yy = y;
    for (const p of palavras) {
      const teste = linhaAtual ? linhaAtual + ' ' + p : p;
      if (largura(teste, fonte, tamanho) > larguraMax && linhaAtual) { this.texto(xCentro, yy, linhaAtual, fonte, tamanho, { alinhar: 'centro' }); yy -= entrelinha; linhaAtual = p; }
      else linhaAtual = teste;
    }
    if (linhaAtual) { this.texto(xCentro, yy, linhaAtual, fonte, tamanho, { alinhar: 'centro' }); yy -= entrelinha; }
    return yy;
  }
  qr(x, y, tamanhoPt, modulos) {
    const n = modulos.length, m = tamanhoPt / n;
    this.ops.push('0 0 0 rg');
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (modulos[r][c]) this.ops.push(`${(x + c * m).toFixed(2)} ${(y + (n - 1 - r) * m).toFixed(2)} ${m.toFixed(2)} ${m.toFixed(2)} re f`);
    return this;
  }
}

function montarPdf(paginas, { titulo = 'Documento', autor = '' } = {}) {
  const objs = [];
  const add = s => { objs.push(s); return objs.length; };
  const catalogo = add(null), raizPaginas = add(null);
  const fontes = Object.fromEntries(Object.entries(FONTES).map(([k, [nome]]) => [k, add(`<< /Type /Font /Subtype /Type1 /BaseFont /${nome} /Encoding /WinAnsiEncoding >>`)]));
  const fontesRes = `/Font << ${Object.entries(fontes).map(([k, n]) => `/${k} ${n} 0 R`).join(' ')} >>`;
  const bin = b => b.toString('latin1');
  const filhos = paginas.map(p => {
    const xo = Object.entries(p.imagens || {}).map(([k, img]) => {
      const sm = img.mascara ? add(`<< /Type /XObject /Subtype /Image /Width ${img.largura} /Height ${img.altura} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${img.mascara.length} >>\nstream\n${bin(img.mascara)}\nendstream`) : null;
      const n = add(`<< /Type /XObject /Subtype /Image /Width ${img.largura} /Height ${img.altura} /ColorSpace /${img.cor} /BitsPerComponent 8 /Filter /${img.filtro}${sm ? ` /SMask ${sm} 0 R` : ''}${img.cor === 'DeviceCMYK' ? ' /Decode [1 0 1 0 1 0 1 0]' : ''} /Length ${img.dados.length} >>\nstream\n${bin(img.dados)}\nendstream`);
      return `/${k} ${n} 0 R`;
    });
    const recursos = `<< ${fontesRes}${xo.length ? ` /XObject << ${xo.join(' ')} >>` : ''} >>`;
    const fluxo = Buffer.from(p.ops.join('\n'), 'latin1');
    const c = add(`<< /Length ${fluxo.length} >>\nstream\n${fluxo.toString('latin1')}\nendstream`);
    return add(`<< /Type /Page /Parent ${raizPaginas} 0 R /MediaBox [0 0 ${p.l} ${p.a}] /Resources ${recursos} /Contents ${c} 0 R >>`);
  });
  objs[catalogo - 1] = `<< /Type /Catalog /Pages ${raizPaginas} 0 R >>`;
  objs[raizPaginas - 1] = `<< /Type /Pages /Kids [${filhos.map(f => f + ' 0 R').join(' ')}] /Count ${filhos.length} >>`;
  const info = add(`<< /Title (${codificar(titulo)}) /Author (${codificar(autor)}) /Producer (Plataforma Mundial) >>`);
  let saida = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const offsets = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(saida, 'latin1')); saida += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(saida, 'latin1');
  saida += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
  saida += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogo} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(saida, 'latin1');
}

module.exports = { Pagina, montarPdf, largura, codificar, lerImagem };
