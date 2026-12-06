'use strict';
// Certificados internos de desenvolvimento profissional e livro digital de registro.
// Numeração AM-AAAA-NNNNNN: sequência global, crescente, sem reinício anual e sem reutilização.
const crypto = require('node:crypto');
const { transacao, agora } = require('../db');
const { erro } = require('../http');
const { Pagina, montarPdf, lerImagem } = require('../util/pdf');
const { obterConfig, gravarConfig } = require('../db');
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

// ---------- Identidade institucional (configuração administrativa PRIVADA, gravada só na base local; nunca no repositório) ----------
// Três signatários previstos (fundador e dois diretores), com nomes, cargos e imagens de assinatura configuráveis.
// Nenhuma assinatura é criada pelo sistema: sem imagem autorizada, o PDF mostra "(assinatura pendente)".
const IDENTIDADE_PADRAO = {
  instituicao: '', subtitulo: 'ACADEMIA MUNDIAL', modelo: 'classico',
  impressao: { margem: 'padrao', selos: true, lema: true, ornamentos: true },
  logo: null,
  signatarios: [{ papel: 'Fundador', nome: '', cargo: '', assinatura: null }, { papel: 'Diretor', nome: '', cargo: '', assinatura: null }, { papel: 'Diretor', nome: '', cargo: '', assinatura: null }],
};
const LIMITE_IMAGEM = 700 * 1024;
const texto = (v, max = 120) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
function validarImagem(dataUrl) {
  const m = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw erro(400, 'Imagem inválida: envie PNG ou JPEG.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > LIMITE_IMAGEM) throw erro(400, 'Imagem acima de 700 KB.');
  let img; try { img = lerImagem(buf); } catch (e) { throw erro(400, e.message); }
  if (img.mime !== m[1]) throw erro(400, 'O conteúdo da imagem não corresponde ao tipo informado.');
  return { mime: m[1], base64: m[2], largura: img.largura, altura: img.altura, bytes: buf.length };
}
function obterIdentidade(db) {
  const salvo = obterConfig(db, 'certificado_identidade', null) || {};
  const legado = obterConfig(db, 'assinaturas', []); // configuração anterior (somente nomes/cargos)
  const id = { ...IDENTIDADE_PADRAO, ...salvo, impressao: { ...IDENTIDADE_PADRAO.impressao, ...(salvo.impressao || {}) } };
  id.signatarios = IDENTIDADE_PADRAO.signatarios.map((p, i) => ({ ...p, nome: legado[i]?.nome || '', cargo: legado[i]?.cargo || '', ...(salvo.signatarios?.[i] || {}) }));
  return id;
}
// undefined = mantém a imagem atual; null = remove; texto data:… = substitui (validada).
function salvarIdentidade(db, c) {
  const atual = obterIdentidade(db);
  const img = (novo, velho) => novo === undefined ? velho : novo === null ? null : validarImagem(novo);
  if (c.modelo && !['classico', 'sobrio'].includes(c.modelo)) throw erro(400, 'Modelo visual inválido.');
  if (c.impressao?.margem && !['padrao', 'ampliada'].includes(c.impressao.margem)) throw erro(400, 'Margem de impressão inválida.');
  const id = {
    instituicao: texto(c.instituicao ?? atual.instituicao), subtitulo: texto(c.subtitulo ?? atual.subtitulo, 60) || IDENTIDADE_PADRAO.subtitulo, modelo: c.modelo || atual.modelo,
    impressao: { ...atual.impressao, ...Object.fromEntries(Object.entries(c.impressao || {}).map(([k, v]) => [k, k === 'margem' ? v : !!v])) },
    logo: img(c.logo, atual.logo),
    signatarios: atual.signatarios.map((s, i) => { const n = c.signatarios?.[i] || {}; return { papel: texto(n.papel ?? s.papel, 40) || s.papel, nome: texto(n.nome ?? s.nome), cargo: texto(n.cargo ?? s.cargo), assinatura: img(n.assinatura, s.assinatura) }; }),
  };
  gravarConfig(db, 'certificado_identidade', id);
  return id;
}
// Versão para a tela de configuração (administração): imagens como data URL para pré-visualização; nunca vai para o log.
function identidadePublica(id) {
  const im = x => x ? { presente: true, largura: x.largura, altura: x.altura, bytes: x.bytes, previa: `data:${x.mime};base64,${x.base64}` } : null;
  return { ...id, logo: im(id.logo), signatarios: id.signatarios.map(s => ({ ...s, assinatura: im(s.assinatura) })),
    pendencias: [!id.logo && 'Logomarca oficial', ...id.signatarios.flatMap((s, i) => [!s.nome && `Nome do signatário ${i + 1} (${s.papel})`, !s.cargo && `Cargo do signatário ${i + 1}`, !s.assinatura && `Assinatura autorizada do signatário ${i + 1}`])].filter(Boolean) };
}
const imagemPdf = x => { try { return x ? lerImagem(Buffer.from(x.base64, 'base64')) : null; } catch { return null; } };

function formatarNumero(ano, seq) { return `AM-${ano}-${String(seq).padStart(6, '0')}`; }

function emitir(db, { funcionarioId, titulo, categoria, natureza, cargaHoraria, concluidoEm, anteriorNumero = null, usuarioId, aprovadoPor = null }) {
  if (!CATEGORIAS[categoria]) throw erro(400, 'Categoria inválida.');
  if (!NATUREZAS[natureza]) throw erro(400, 'Natureza inválida (participação, conclusão, competência técnica ou excelência profissional).');
  if (!(Number(cargaHoraria) > 0)) throw erro(400, 'Informe a carga horária efetivamente realizada.');
  if (!D.valida(concluidoEm)) throw erro(400, 'Data de conclusão inválida.');
  if (concluidoEm > D.hoje()) throw erro(400, 'A data de conclusão não pode ser futura: o certificado atesta algo já realizado.');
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
  // Emissão e aprovação são registradas pelo próprio sistema no ato da emissão; manualmente, só os eventos posteriores.
  if (!['cancelamento', 'alteracao', 'reimpressao', 'entrega'].includes(tipo)) throw erro(400, 'Evento inválido para registro manual.');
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

// PDF A4 horizontal, marfim e dourado discreto, pronto para papel especial. Identidade configurável (logo, signatários, modelo, impressão).
function gerarPdf(c, { urlValidacao, identidade = null, assinaturas = [], segundaVia = false, modelo = false }) {
  const id = identidade || { ...IDENTIDADE_PADRAO, signatarios: IDENTIDADE_PADRAO.signatarios.map((s, i) => ({ ...s, ...(assinaturas[i] || {}) })) };
  const imp = { ...IDENTIDADE_PADRAO.impressao, ...(id.impressao || {}) }, sobrio = id.modelo === 'sobrio', m = imp.margem === 'ampliada' ? 10 : 0;
  const p = new Pagina(842, 595), cat = CATEGORIAS[c.categoria], dourado = [0.69, 0.55, 0.27];
  p.cor(0.992, 0.978, 0.94).retangulo(0, 0, 842, 595, { preencher: true });
  p.cor(...dourado, false).retangulo(22 + m, 22 + m, 798 - 2 * m, 551 - 2 * m, { espessura: sobrio ? 1.2 : 2.2 });
  if (!sobrio) {
    p.cor(...dourado, false).retangulo(30 + m, 30 + m, 782 - 2 * m, 535 - 2 * m, { espessura: 0.6 });
    p.cor(...cat.cor, false).retangulo(36 + m, 36 + m, 770 - 2 * m, 523 - 2 * m, { espessura: 0.4 });
  }
  if (imp.ornamentos && !sobrio) for (const [x, y, sx, sy] of [[30 + m, 30 + m, 1, 1], [812 - m, 30 + m, -1, 1], [30 + m, 565 - m, 1, -1], [812 - m, 565 - m, -1, -1]]) {
    p.cor(...dourado, false).linha(x, y + sy * 28, x + sx * 28, y, 0.8).linha(x + sx * 6, y + sy * 40, x + sx * 40, y + sy * 6, 0.4);
  }
  // Logomarca oficial: somente se cadastrada pela administração; caso contrário, espaço reservado (não inventada).
  const logo = imagemPdf(id.logo);
  if (logo) p.imagem('ImLogo', logo, 361, 484, 120, 60);
  else {
    p.cor(...dourado, false).tracejado(true).retangulo(371, 488, 100, 52, { espessura: 0.6 }).tracejado(false);
    p.cor(0.55, 0.5, 0.42).texto(421, 511, 'Logomarca oficial', 'F4', 7.5, { alinhar: 'centro' }).texto(421, 501, '(arquivo pendente)', 'F4', 7, { alinhar: 'centro' });
  }
  p.cor(...dourado).texto(421, 466, id.subtitulo || 'ACADEMIA MUNDIAL', 'F5', 11, { alinhar: 'centro', espacamento: 3 });
  p.cor(0.16, 0.13, 0.1).texto(421, 432, 'Certificado de Desenvolvimento Profissional Interno', 'F2', 24, { alinhar: 'centro' });
  p.cor(...cat.cor).texto(421, 410, cat.rotulo.toUpperCase(), 'F4', 9.5, { alinhar: 'centro', espacamento: 2 });
  p.cor(...dourado, false).linha(331, 400, 511, 400, 0.6);
  p.cor(0.25, 0.22, 0.18).texto(421, 372, 'Certificamos que', 'F3', 14, { alinhar: 'centro' });
  p.cor(0.12, 0.1, 0.08).texto(421, 336, c.nome_funcionario, 'F2', 30, { alinhar: 'centro' });
  const frase = `${NATUREZAS[c.natureza]} ${c.titulo}, com carga horária de ${String(c.carga_horaria).replace('.', ',')} hora(s) efetivamente realizada(s), concluído em ${D.br(c.concluido_em)}.`;
  p.cor(0.22, 0.2, 0.17).paragrafo(421, 302, frase, 'F1', 13.5, 560);
  // Assinaturas: imagem somente quando enviada e autorizada pela administração; caso contrário, espaço reservado.
  const sx = [190, 421, 652];
  id.signatarios.slice(0, 3).forEach((a, i) => {
    p.cor(0.3, 0.27, 0.22, false).linha(sx[i] - 95, 168, sx[i] + 95, 168, 0.6);
    const ass = imagemPdf(a.assinatura);
    if (ass) p.imagem(`ImAss${i}`, ass, sx[i] - 80, 170, 160, 44);
    else p.cor(0.55, 0.5, 0.42).texto(sx[i], 178, '(assinatura pendente)', 'F3', 8, { alinhar: 'centro' });
    p.cor(0.18, 0.15, 0.12).texto(sx[i], 154, a.nome || `${a.papel || 'Signatário ' + (i + 1)} (a configurar)`, 'F2', 11, { alinhar: 'centro' });
    if (a.cargo) p.cor(0.35, 0.32, 0.27).texto(sx[i], 141, a.cargo, 'F1', 9.5, { alinhar: 'centro' });
  });
  // §20 Selo de medalha (desenho vetorial próprio) e lema discreto.
  if (imp.selos) for (const [cx, cy] of [[120 + m, 470 - m], [722 - m, 470 - m]]) {
    const pts = Array.from({ length: 8 }, (_, k) => [cx + 22 * Math.cos(k * Math.PI / 4 + Math.PI / 8), cy + 22 * Math.sin(k * Math.PI / 4 + Math.PI / 8)]);
    pts.forEach((a, k) => { const b = pts[(k + 1) % 8]; p.cor(...dourado, false).linha(a[0], a[1], b[0], b[1], 1.1); });
    const est = Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 5 : 12, ang = Math.PI / 2 + k * Math.PI / 5; return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)]; });
    est.forEach((a, k) => { const b = est[(k + 1) % 10]; p.cor(...dourado, false).linha(a[0], a[1], b[0], b[1], 0.8); });
    p.cor(...dourado, false).linha(cx - 9, cy - 21, cx - 14, cy - 40, 0.8).linha(cx + 9, cy - 21, cx + 14, cy - 40, 0.8);
  }
  if (imp.lema) p.cor(...dourado).texto(421, 120, 'MISSÃO MUNDIAL — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”', 'F3', 8.5, { alinhar: 'centro' });
  if (id.instituicao) p.cor(0.4, 0.36, 0.3).texto(421, 106, id.instituicao, 'F4', 8, { alinhar: 'centro' });
  const qr = gerarQr(urlValidacao);
  p.qr(704 - m, 52 + m, 74, qr.modulos);
  p.cor(0.3, 0.27, 0.22).texto(58 + m, 92, `Nº ${c.numero}`, 'F5', 10).texto(58 + m, 78, `Emitido em ${D.br(c.emitido_em.slice(0, 10))}${segundaVia ? ' • Segunda via' : ''}`, 'F4', 8.5)
    .texto(58 + m, 65, 'Autenticidade: aponte a câmera para o QR Code ou acesse o endereço de validação.', 'F4', 7.5)
    .texto(58 + m, 54 + m / 2, urlValidacao, 'F4', 6.5);
  p.cor(0.45, 0.41, 0.35).texto(421, 44 + m, 'Certificado interno de desenvolvimento profissional. Não constitui diploma, título acadêmico ou habilitação profissional regulamentada.', 'F3', 7.5, { alinhar: 'centro' });
  if (c.status === 'cancelado') p.cor(0.75, 0.1, 0.1).texto(421, 230, 'CANCELADO', 'F5', 60, { alinhar: 'centro', espacamento: 6 });
  if (modelo) p.cor(0.8, 0.3, 0.2).texto(421, 250, 'MODELO — SEM VALOR', 'F5', 40, { alinhar: 'centro', espacamento: 4 });
  return montarPdf([p], { titulo: `Certificado ${c.numero}`, autor: id.instituicao || 'Academia Mundial' });
}

module.exports = { CATEGORIAS, NATUREZAS, IDENTIDADE_PADRAO, formatarNumero, emitir, registrarEvento, validar, gerarPdf, obter, obterIdentidade, salvarIdentidade, identidadePublica, validarImagem };
