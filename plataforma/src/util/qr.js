'use strict';
// Gerador de QR Code (ISO/IEC 18004) — modo byte, correção M, versões 1 a 10. Sem dependências.
// Baseado no algoritmo de referência público de Project Nayuki (MIT), reescrito de forma compacta.
const ECC_POR_BLOCO = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCOS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

function modulosDados(v) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
  return r;
}
const capacidade = v => Math.floor(modulosDados(v) / 8) - ECC_POR_BLOCO[v] * BLOCOS[v];

function mul(x, y) { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; }
function divisor(grau) {
  const r = new Array(grau).fill(0); r[grau - 1] = 1; let raiz = 1;
  for (let i = 0; i < grau; i++) { for (let j = 0; j < r.length; j++) { r[j] = mul(r[j], raiz); if (j + 1 < r.length) r[j] ^= r[j + 1]; } raiz = mul(raiz, 2); }
  return r;
}
function resto(dados, div) {
  const r = div.map(() => 0);
  for (const b of dados) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); }
  return r;
}

function gerarQr(texto) {
  const bytes = [...Buffer.from(String(texto), 'utf8')];
  let v = 1;
  while (v <= 10 && capacidade(v) < bytes.length + (v < 10 ? 2 : 3)) v++;
  if (v > 10) throw new Error('Texto longo demais para o QR Code (máx. versão 10).');
  // Fluxo de bits: modo byte (0100), contagem, dados, terminador e preenchimento.
  const bits = [];
  const push = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  push(4, 4); push(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => push(b, 8));
  const capBits = capacidade(v) * 8;
  push(0, Math.min(4, capBits - bits.length)); push(0, (8 - bits.length % 8) % 8);
  for (let p = 0xec; bits.length < capBits; p ^= 0xec ^ 0x11) push(p, 8);
  const dados = []; for (let i = 0; i < bits.length; i += 8) dados.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  // Blocos, correção de erros e intercalação.
  const nb = BLOCOS[v], ecc = ECC_POR_BLOCO[v], brutos = Math.floor(modulosDados(v) / 8);
  const curtos = nb - brutos % nb, tamCurto = Math.floor(brutos / nb), div = divisor(ecc);
  const blocos = []; let k = 0;
  for (let i = 0; i < nb; i++) {
    const d = dados.slice(k, k + tamCurto - ecc + (i < curtos ? 0 : 1)); k += d.length;
    const e = resto(d, div); if (i < curtos) d.push(0); blocos.push(d.concat(e));
  }
  const final = [];
  for (let i = 0; i < blocos[0].length; i++) for (let j = 0; j < blocos.length; j++) if (i !== tamCurto - ecc || j >= curtos) final.push(blocos[j][i]);

  const n = v * 4 + 17;
  const m = Array.from({ length: n }, () => new Array(n).fill(false));
  const fn = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, escuro) => { m[y][x] = escuro; fn[y][x] = true; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const localizador = (x, y) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const xx = x + dx, yy = y + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (xx >= 0 && xx < n && yy >= 0 && yy < n) set(xx, yy, d !== 2 && d !== 4); } };
  localizador(3, 3); localizador(n - 4, 3); localizador(3, n - 4);
  if (v > 1) {
    const qtd = Math.floor(v / 7) + 2, passo = Math.ceil((v * 4 + 4) / (qtd * 2 - 2)) * 2, pos = [6];
    for (let p = n - 7; pos.length < qtd; p -= passo) pos.splice(1, 0, p);
    for (let i = 0; i < qtd; i++) for (let j = 0; j < qtd; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === qtd - 1) || (i === qtd - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  const formato = mascara => {
    const d = (0 << 3) | mascara; let r = d; // nível M = 00
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  formato(0);
  if (v >= 7) {
    let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (v << 12) | r;
    for (let i = 0; i < 18; i++) { const bit = ((b >>> i) & 1) === 1, a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bit); set(c, a, bit); }
  }
  // Dados em zigue-zague.
  let i = 0;
  for (let dir = n - 1; dir >= 1; dir -= 2) {
    if (dir === 6) dir = 5;
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
      const x = dir - j, sobe = ((dir + 1) & 2) === 0, y = sobe ? n - 1 - vert : vert;
      if (!fn[y][x] && i < final.length * 8) { m[y][x] = ((final[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
    }
  }
  const MASCARAS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
    (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0];
  const aplicar = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fn[y][x] && MASCARAS[k](x, y)) m[y][x] = !m[y][x]; };
  const penalidade = () => {
    let p = 0;
    for (let y = 0; y < n; y++) for (const eixo of [0, 1]) { let run = 1; for (let x = 1; x <= n; x++) { const a = eixo ? m[x - 1]?.[y] : m[y][x - 1], b = x < n ? (eixo ? m[x][y] : m[y][x]) : null; if (b === a) run++; else { if (run >= 5) p += run - 2; run = 1; } } }
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
    const escuros = m.flat().filter(Boolean).length; p += Math.floor(Math.abs(escuros * 20 - n * n * 10) / (n * n)) * 10;
    return p;
  };
  let melhor = 0, menor = Infinity;
  for (let k = 0; k < 8; k++) { aplicar(k); formato(k); const p = penalidade(); if (p < menor) { menor = p; melhor = k; } aplicar(k); }
  aplicar(melhor); formato(melhor);
  return { tamanho: n, versao: v, modulos: m };
}

function qrSvg(texto, { escala = 4, margem = 4 } = {}) {
  const { tamanho, modulos } = gerarQr(texto), t = (tamanho + margem * 2) * escala;
  let caminho = '';
  for (let y = 0; y < tamanho; y++) for (let x = 0; x < tamanho; x++) if (modulos[y][x]) caminho += `M${(x + margem) * escala},${(y + margem) * escala}h${escala}v${escala}h-${escala}z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${t}" height="${t}" viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${caminho}" fill="#000"/></svg>`;
}

module.exports = { gerarQr, qrSvg };
