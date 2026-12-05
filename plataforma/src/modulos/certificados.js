'use strict';
// Certificados internos de desenvolvimento profissional e livro digital de registro.
// Numeração AM-AAAA-NNNNNN: sequência global, crescente, sem reinício anual e sem reutilização.
const crypto = require('node:crypto');
const { transacao, agora } = require('../db');
const { erro } = require('../http');
const { Pagina, montarPdf } = require('../util/pdf');
const { gerarQr } = require('../util/qr');
const D = require('../util/datas');

const CATEGORIAS = {
  institucional: { rotulo: 'Institucional', cor: [0.62, 0.49, 0.22] },
  atendimento: { rotulo: 'Excelência no Atendimento', cor: [0.45, 0.12, 0.16] },
  tecnico: { rotulo: 'Conhecimento Técnico', cor: [0.07, 0.30, 0.36] },
  lideranca: { rotulo: 'Liderança e Mentoria', cor: [0.13, 0.32, 0.20] },
};
const NATUREZAS = {
  participacao: 'participou de', conclusao: 'concluiu', competencia_tecnica: 'demonstrou competência técnica em', excelencia_profissional: 'obteve reconhecimento de excelência profissional em',
};

function formatarNumero(ano, seq) { return `AM-${ano}-${String(seq).padStart(6, '0')}`; }

function emitir(db, { funcionarioId, titulo, categoria, natureza, cargaHoraria, concluidoEm, anteriorNumero = null, usuarioId, aprovadoPor = null }) {
  if (!CATEGORIAS[categoria]) throw erro(400, 'Categoria inválida.');
  if (!NATUREZAS[natureza]) throw erro(400, 'Natureza inválida (participação, conclusão, competência técnica ou excelência profissional).');
  if (!(Number(cargaHoraria) > 0)) throw erro(400, 'Informe a carga horária efetivamente realizada.');
  if (!D.valida(concluidoEm)) throw erro(400, 'Data de conclusão inválida.');
  if (!String(titulo || '').trim()) throw erro(400, 'Informe o nome da certificação.');
  return transacao(db, () => {
    const f = db.prepare('SELECT id, nome FROM funcionarios WHERE id = ?').get(funcionarioId);
    if (!f) throw erro(404, 'Funcionário não encontrado.');
    if (anteriorNumero && !db.prepare('SELECT 1 FROM certificados WHERE numero = ?').get(anteriorNumero)) throw erro(400, 'Certificado anterior não encontrado.');
    // Incremento atômico dentro de BEGIN IMMEDIATE: impossível duplicar ou reutilizar o número.
    const seq = db.prepare("UPDATE sequencias SET valor = valor + 1 WHERE nome = 'certificado' RETURNING valor").get().valor;
    const emitidoEm = agora(), numero = formatarNumero(emitidoEm.slice(0, 4), seq);
    const token = crypto.randomBytes(24).toString('base64url'); // não previsível (192 bits)
    db.prepare(`INSERT INTO certificados (numero, sequencia, funcionario_id, nome_funcionario, titulo, categoria, natureza, carga_horaria, concluido_em, emitido_em, token, anterior_numero, aprovado_por, criado_por)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(numero, seq, f.id, f.nome, String(titulo).trim(), categoria, natureza, Number(cargaHoraria), concluidoEm, emitidoEm, token, anteriorNumero, aprovadoPor, usuarioId);
    evento(db, numero, anteriorNumero ? 'renovacao' : 'emissao', usuarioId, anteriorNumero ? `Renova o certificado ${anteriorNumero}` : null);
    if (aprovadoPor) evento(db, numero, 'aprovacao', aprovadoPor, null);
    return { numero, token, sequencia: seq };
  });
}

function evento(db, numero, tipo, usuarioId, justificativa) {
  db.prepare('INSERT INTO certificado_eventos (numero, evento, quando, usuario_id, justificativa) VALUES (?,?,?,?,?)').run(numero, tipo, agora(), usuarioId || null, justificativa || null);
}

function obter(db, numero) {
  const c = db.prepare('SELECT * FROM certificados WHERE numero = ?').get(numero);
  if (!c) throw erro(404, 'Certificado não encontrado.');
  return c;
}

function registrarEvento(db, numero, tipo, usuarioId, justificativa) {
  const c = obter(db, numero);
  if (['cancelamento', 'alteracao'].includes(tipo) && !String(justificativa || '').trim()) throw erro(400, 'Informe a justificativa.');
  if (tipo === 'cancelamento') {
    if (c.status === 'cancelado') throw erro(409, 'Certificado já cancelado.');
    transacao(db, () => { db.prepare("UPDATE certificados SET status = 'cancelado' WHERE numero = ?").run(numero); evento(db, numero, tipo, usuarioId, justificativa); });
  } else evento(db, numero, tipo, usuarioId, justificativa);
  return obter(db, numero);
}

// Consulta pública de autenticidade: somente o necessário (sem notas nem avaliações).
function validar(db, token) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(String(token || ''))) return { valido: false };
  const c = db.prepare('SELECT numero, nome_funcionario, titulo, categoria, carga_horaria, concluido_em, emitido_em, status FROM certificados WHERE token = ?').get(token);
  if (!c) return { valido: false };
  return { valido: c.status === 'emitido', status: c.status, numero: c.numero, nome: c.nome_funcionario, certificacao: c.titulo,
    categoria: CATEGORIAS[c.categoria].rotulo, cargaHoraria: c.carga_horaria, concluidoEm: c.concluido_em, emitidoEm: c.emitido_em.slice(0, 10) };
}

// PDF A4 horizontal, marfim e dourado discreto, pronto para papel especial.
function gerarPdf(c, { urlValidacao, assinaturas = [], segundaVia = false }) {
  const p = new Pagina(842, 595), cat = CATEGORIAS[c.categoria], dourado = [0.69, 0.55, 0.27];
  p.cor(0.992, 0.978, 0.94).retangulo(0, 0, 842, 595, { preencher: true });
  p.cor(...dourado, false).retangulo(22, 22, 798, 551, { espessura: 2.2 }).retangulo(30, 30, 782, 535, { espessura: 0.6 });
  p.cor(...cat.cor, false).retangulo(36, 36, 770, 523, { espessura: 0.4 });
  for (const [x, y, sx, sy] of [[30, 30, 1, 1], [812, 30, -1, 1], [30, 565, 1, -1], [812, 565, -1, -1]]) {
    p.cor(...dourado, false).linha(x, y + sy * 28, x + sx * 28, y, 0.8).linha(x + sx * 6, y + sy * 40, x + sx * 40, y + sy * 6, 0.4);
  }
  // Espaço reservado da logomarca oficial (não inventada).
  p.cor(...dourado, false).tracejado(true).retangulo(371, 488, 100, 52, { espessura: 0.6 }).tracejado(false);
  p.cor(0.55, 0.5, 0.42).texto(421, 511, 'Logomarca oficial', 'F4', 7.5, { alinhar: 'centro' }).texto(421, 501, '(arquivo pendente)', 'F4', 7, { alinhar: 'centro' });
  p.cor(...dourado).texto(421, 466, 'ACADEMIA MUNDIAL', 'F5', 11, { alinhar: 'centro', espacamento: 3 });
  p.cor(0.16, 0.13, 0.1).texto(421, 432, 'Certificado de Desenvolvimento Profissional Interno', 'F2', 24, { alinhar: 'centro' });
  p.cor(...cat.cor).texto(421, 410, cat.rotulo.toUpperCase(), 'F4', 9.5, { alinhar: 'centro', espacamento: 2 });
  p.cor(...dourado, false).linha(331, 400, 511, 400, 0.6);
  p.cor(0.25, 0.22, 0.18).texto(421, 372, 'Certificamos que', 'F3', 14, { alinhar: 'centro' });
  p.cor(0.12, 0.1, 0.08).texto(421, 336, c.nome_funcionario, 'F2', 30, { alinhar: 'centro' });
  const frase = `${NATUREZAS[c.natureza]} ${c.titulo}, com carga horária de ${String(c.carga_horaria).replace('.', ',')} hora(s) efetivamente realizada(s), concluído em ${D.br(c.concluido_em)}.`;
  p.cor(0.22, 0.2, 0.17).paragrafo(421, 302, frase, 'F1', 13.5, 560);
  // Assinaturas: somente espaços reservados até receber arquivos e autorizações oficiais.
  const sx = [190, 421, 652];
  assinaturas.slice(0, 3).forEach((a, i) => {
    p.cor(0.3, 0.27, 0.22, false).linha(sx[i] - 95, 168, sx[i] + 95, 168, 0.6);
    p.cor(0.55, 0.5, 0.42).texto(sx[i], 178, '(assinatura pendente)', 'F3', 8, { alinhar: 'centro' });
    p.cor(0.18, 0.15, 0.12).texto(sx[i], 154, a.nome || `Signatário ${i + 1} (a configurar)`, 'F2', 11, { alinhar: 'centro' });
    if (a.cargo) p.cor(0.35, 0.32, 0.27).texto(sx[i], 141, a.cargo, 'F1', 9.5, { alinhar: 'centro' });
  });
  // §20 Selo de medalha (desenho vetorial próprio, integrado à identidade das medalhas do Evolution) e lema discreto — sem assinaturas.
  for (const [cx, cy] of [[120, 470], [722, 470]]) {
    const pts = Array.from({ length: 8 }, (_, k) => [cx + 22 * Math.cos(k * Math.PI / 4 + Math.PI / 8), cy + 22 * Math.sin(k * Math.PI / 4 + Math.PI / 8)]);
    pts.forEach((a, k) => { const b = pts[(k + 1) % 8]; p.cor(...dourado, false).linha(a[0], a[1], b[0], b[1], 1.1); });
    const est = Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 5 : 12, ang = Math.PI / 2 + k * Math.PI / 5; return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)]; });
    est.forEach((a, k) => { const b = est[(k + 1) % 10]; p.cor(...dourado, false).linha(a[0], a[1], b[0], b[1], 0.8); });
    p.cor(...dourado, false).linha(cx - 9, cy - 21, cx - 14, cy - 40, 0.8).linha(cx + 9, cy - 21, cx + 14, cy - 40, 0.8);
  }
  p.cor(...dourado).texto(421, 120, 'MISSÃO MUNDIAL — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”', 'F3', 8.5, { alinhar: 'centro' });
  const qr = gerarQr(urlValidacao);
  p.qr(704, 52, 74, qr.modulos);
  p.cor(0.3, 0.27, 0.22).texto(58, 92, `Nº ${c.numero}`, 'F5', 10).texto(58, 78, `Emitido em ${D.br(c.emitido_em.slice(0, 10))}${segundaVia ? ' • Segunda via' : ''}`, 'F4', 8.5)
    .texto(58, 65, 'Autenticidade: aponte a câmera para o QR Code ou acesse o endereço de validação.', 'F4', 7.5)
    .texto(58, 54, urlValidacao, 'F4', 6.5);
  p.cor(0.45, 0.41, 0.35).texto(421, 44, 'Certificado interno de desenvolvimento profissional. Não constitui diploma, título acadêmico ou habilitação profissional regulamentada.', 'F3', 7.5, { alinhar: 'centro' });
  if (c.status === 'cancelado') p.cor(0.75, 0.1, 0.1).texto(421, 230, 'CANCELADO', 'F5', 60, { alinhar: 'centro', espacamento: 6 });
  return montarPdf([p], { titulo: `Certificado ${c.numero}`, autor: 'Academia Mundial' });
}

module.exports = { CATEGORIAS, NATUREZAS, formatarNumero, emitir, registrarEvento, validar, gerarPdf, obter };
