'use strict';
// Leitura e escrita de CSV e Excel (.xlsx) sem dependências (zip + XML mínimos).
const zlib = require('node:zlib');

function lerCsv(texto) {
  texto = String(texto).replace(/^﻿/, '');
  const primeira = texto.split(/\r?\n/)[0] || '';
  const sep = (primeira.match(/;/g) || []).length >= (primeira.match(/,/g) || []).length ? ';' : ',';
  const linhas = []; let campo = '', linha = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) { if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c; }
    else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && texto[i + 1] === '\n') i++; linha.push(campo); campo = ''; if (linha.some(x => x !== '')) linhas.push(linha); linha = []; }
    else campo += c;
  }
  linha.push(campo); if (linha.some(x => x !== '')) linhas.push(linha);
  return linhas;
}
function escreverCsv(linhas) {
  // Injeção de fórmula (CSV aberto no Excel): texto iniciado por = + - @ TAB ou CR recebe apóstrofo (números ficam como estão).
  const esc = v => { let s = v == null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s; return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '﻿' + linhas.map(l => l.map(esc).join(';')).join('\r\n') + '\r\n';
}

// ---- ZIP ----
const TAB_CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf) { let c = -1; for (const b of buf) c = TAB_CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; }

function lerZip(buf) {
  const arquivos = {};
  let fimDir = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { fimDir = i; break; }
  if (fimDir < 0) throw new Error('Arquivo não é um .xlsx válido.');
  const total = buf.readUInt16LE(fimDir + 10); let p = buf.readUInt32LE(fimDir + 16);
  for (let k = 0; k < total; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Estrutura .xlsx inválida.');
    const metodo = buf.readUInt16LE(p + 10), tamComp = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const nome = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    const ini = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const dados = buf.slice(ini, ini + tamComp);
    if (dados.length > 20 * 1024 * 1024) throw new Error('Planilha grande demais.');
    arquivos[nome] = metodo === 8 ? zlib.inflateRawSync(dados, { maxOutputLength: 50 * 1024 * 1024 }) : dados;
    p += 46 + nl + el + cl;
  }
  return arquivos;
}
function escreverZip(arquivos) {
  const locais = [], centrais = []; let off = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const dados = Buffer.from(conteudo), comp = zlib.deflateRawSync(dados), n = Buffer.from(nome), crc = crc32(dados);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(dados.length, 22); h.writeUInt16LE(n.length, 26);
    locais.push(h, n, comp);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(dados.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    centrais.push(c, n); off += 30 + n.length + comp.length;
  }
  const dir = Buffer.concat(centrais), fim = Buffer.alloc(22), qtd = Object.keys(arquivos).length;
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(qtd, 8); fim.writeUInt16LE(qtd, 10); fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(off, 16);
  return Buffer.concat([...locais, dir, fim]);
}

// ---- XLSX ----
const desescapar = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, '&');
const escaparXml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function colunaIndice(ref) { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; }
// Datas do Excel (série) → ISO.
function serialParaIso(n) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(n)) * 86400000); return d.toISOString().slice(0, 10); }

function lerXlsx(buf) {
  const z = lerZip(buf);
  const compart = [];
  const ss = z['xl/sharedStrings.xml']?.toString('utf8');
  if (ss) for (const si of ss.match(/<si>[\s\S]*?<\/si>/g) || []) compart.push(desescapar((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join('')));
  const estilosData = new Set();
  const st = z['xl/styles.xml']?.toString('utf8');
  if (st) { const xfs = (st.match(/<cellXfs[\s\S]*?<\/cellXfs>/) || [''])[0].match(/<xf [^>]*>/g) || []; xfs.forEach((x, i) => { const id = Number((x.match(/numFmtId="(\d+)"/) || [])[1]); if ((id >= 14 && id <= 22) || (id >= 164 && /yy|dd/i.test((st.match(new RegExp(`numFmtId="${id}" formatCode="([^"]+)"`)) || [])[1] || ''))) estilosData.add(i); }); }
  const nomePlanilha = Object.keys(z).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  if (!nomePlanilha) throw new Error('Planilha sem abas.');
  const xml = z[nomePlanilha].toString('utf8'), linhas = [];
  for (const row of xml.match(/<row[^>]*>[\s\S]*?<\/row>/g) || []) {
    const linha = [];
    for (const c of row.match(/<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []) {
      const ref = (c.match(/r="([A-Z]+\d+)"/) || [])[1], t = (c.match(/ t="(\w+)"/) || [])[1], s = Number((c.match(/ s="(\d+)"/) || [])[1]);
      const v = (c.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let valor = '';
      if (t === 's') valor = compart[Number(v)] ?? '';
      else if (t === 'inlineStr') valor = desescapar(((c.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1]) || '');
      else if (t === 'b') valor = v === '1' ? 'VERDADEIRO' : 'FALSO';
      else if (v != null) valor = estilosData.has(s) ? serialParaIso(v) : desescapar(v);
      linha[ref ? colunaIndice(ref) : linha.length] = valor;
    }
    linhas.push(Array.from(linha, x => x ?? ''));
  }
  return linhas.filter(l => l.some(x => String(x).trim() !== ''));
}

function escreverXlsx(linhas, nomeAba = 'Planilha') {
  const col = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const dadosXml = linhas.map((l, r) => `<row r="${r + 1}">${l.map((v, c) => typeof v === 'number' ? `<c r="${col(c)}${r + 1}"><v>${v}</v></c>` : `<c r="${col(c)}${r + 1}" t="inlineStr"${r === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${escaparXml(v ?? '')}</t></is></c>`).join('')}</row>`).join('');
  return escreverZip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escaparXml(nomeAba).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${dadosXml}</sheetData></worksheet>`,
  });
}

function lerPlanilha(buf, nome = '') {
  if (/\.xlsx$/i.test(nome) || (buf[0] === 0x50 && buf[1] === 0x4b)) return lerXlsx(buf);
  return lerCsv(buf.toString('utf8'));
}

module.exports = { lerCsv, escreverCsv, lerXlsx, escreverXlsx, lerPlanilha, crc32, serialParaIso };
