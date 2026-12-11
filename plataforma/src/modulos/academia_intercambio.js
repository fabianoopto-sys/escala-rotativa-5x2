'use strict';
// Academia 1.3 — Fase 2: intercâmbio pedagógico "academia-mundial/2" (exportação, plano, simulação, aplicação, lotes e reversão).
// Princípios (06_PLANO_IMPORTACAO_IDEMPOTENTE):
//  1. A mesma entrada produz o mesmo resultado: reaplicar um pacote já aplicado não grava nada (tudo IGNORAR).
//  2. Nada é apagado: reversão é compensatória (nova versão com o conteúdo anterior; itens inseridos são arquivados).
//  3. Nada é aprovado pela importação: o pacote não pode trazer situação/aprovação; itens novos entram em rascunho;
//     item aprovado ou arquivado que o pacote altere é CONFLITO (decisão humana).
//  4. Na dúvida, para: versão-base divergente, edição local posterior, colisão, pai inexistente, modelo → CONFLITO;
//     portão sem liberação registrada e regras da matriz → BLOQUEAR. Nenhum dos dois é aplicado, nunca.
//  5. Tudo é rastreável: cada aplicação gera um lote (pacote, plano, contagens, itens, backup prévio, usuário).
const crypto = require('node:crypto');
const { agora, novoId, transacao, json } = require('../db');
const { erro } = require('../http');
const AI = require('./academia_identidade');

const FORMATO = 'academia-mundial/2';
const PORTOES = ['editorial', 'especialista', 'juridico', 'institucional'];
const ACOES = ['INSERIR', 'ATUALIZAR', 'IGNORAR', 'CONFLITO', 'BLOQUEAR'];
const TIPOS = ['no', 'material', 'questao', 'vinculo', 'matriz', 'arquivar'];
const RE_CODIGO_QUESTAO = /^[A-Z]{2,4}-[A-Z0-9]{1,12}(-[A-Z0-9]{1,12})?$/;
const RE_COMPETENCIA = /^[A-Z]{2}\d{2}$/;
const BANCOS_EXTRA = ['autoconhecimento']; // banco existente fora da lista de módulos da biblioteca

// Campos aceitos por tipo de item (qualquer outro é recusado: evita erros silenciosos e "status" contrabandeado).
const CAMPOS = {
  topo: ['formato', 'pacote', 'nos', 'materiais', 'questoes', 'matriz', 'arquivar', 'informativo', 'observacao'],
  pacote: ['id', 'versao', 'gerado_em', 'autor', 'base_esperada', 'descricao'],
  no: ['chave', 'pai', 'escola', 'nivel', 'versao_base', 'mesclar', 'titulo', 'descricao', 'objetivos', 'criterios', 'carga_min', 'ordem', 'funcoes', 'competencias', 'prerequisitos', 'obrigatoria_para', 'modelo', 'portao', 'origem_ref', 'observacao'],
  material: ['codigo', 'localizar', 'versao_base', 'mesclar', 'modulo', 'tipo', 'titulo', 'corpo', 'url', 'minutos', 'dificuldade', 'competencia', 'objetivos', 'referencias', 'funcoes', 'estrutura', 'vinculos', 'portao', 'origem_ref', 'observacao'],
  questao: ['codigo', 'versao_base', 'mesclar', 'banco', 'tipo', 'dificuldade', 'competencia', 'subcompetencia', 'enunciado', 'alternativas', 'gabarito', 'justificativa', 'explicacoes', 'objetivo', 'referencia', 'vinculos', 'portao', 'origem_ref', 'observacao'],
  matriz: ['escola', 'no', 'funcao', 'loja', 'aplicacao', 'vigencia_inicio', 'justificativa', 'origem_ref', 'observacao'],
  arquivar: ['tipo', 'chave', 'codigo', 'no', 'versao_base', 'motivo', 'origem_ref'],
};
// Campos de CONTEÚDO (entram no hash canônico e na comparação). Estrutura (pai, nível, escola, modelo) é conferida à parte.
const CONTEUDO = {
  no: ['titulo', 'descricao', 'objetivos', 'criterios', 'carga_min', 'ordem', 'funcoes', 'competencias', 'prerequisitos', 'obrigatoria_para'],
  material: ['modulo', 'tipo', 'titulo', 'corpo', 'url', 'minutos', 'dificuldade', 'competencia', 'objetivos', 'referencias', 'funcoes', 'estrutura'],
  questao: ['banco', 'tipo', 'dificuldade', 'competencia', 'subcompetencia', 'enunciado', 'alternativas', 'gabarito', 'justificativa', 'explicacoes', 'objetivo', 'referencia'],
};
const LISTAS_NO = ['funcoes', 'competencias', 'prerequisitos', 'obrigatoria_para'];
const PROIBIDOS = ['status', 'situacao', 'aprovado', 'aprovado_em', 'revisor', 'status_origem', 'versao', 'versao_origem', 'aprovado_por'];

// ---------- Normalização e hash canônico ----------
function norm(v) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string') { const s = v.replace(/\r\n?/g, '\n').normalize('NFC').trim(); return s === '' ? null : s; }
  if (Array.isArray(v)) return v.map(norm);
  if (typeof v === 'object') { const o = {}; for (const k of Object.keys(v).sort()) o[k] = norm(v[k]); return o; }
  return v;
}
const canon = v => JSON.stringify(norm(v));
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
// Aula Mundial (2.1): "estrutura" só entra no hash quando existe — materiais sem estrutura mantêm o hash anterior (liberações continuam válidas).
const hashConteudo = (tipo, obj) => sha(canon(Object.fromEntries(CONTEUDO[tipo].filter(k => !(k === 'estrutura' && obj[k] == null)).map(k => [k, ordenarListas(tipo, k, obj[k])]))));
// Listas sem ordem semântica (funções, competências, pré-requisitos) são comparadas ordenadas; alternativas/explicações mantêm a ordem.
function ordenarListas(tipo, k, v) {
  if (v == null) return (tipo === 'no' && LISTAS_NO.includes(k)) || (tipo === 'material' && k === 'funcoes') ? [] : null;
  if ((tipo === 'no' && LISTAS_NO.includes(k)) || (tipo === 'material' && k === 'funcoes')) return [...v].map(x => norm(x)).sort();
  // Explicações do V/F: texto único; a exportação RC1 o embrulhava numa lista de 1 item — mesma informação, mesma forma canônica.
  if (k === 'explicacoes' && Array.isArray(v)) return !v.length ? null : v.length === 1 && typeof v[0] === 'string' ? v[0] : v;
  return v;
}

// ---------- Dicionários estáveis (nada de ids internos no pacote) ----------
function dicionarios(db) {
  const C = require('../../conteudo'); // códigos AP01…/CU01… → nome (as competências não têm código próprio na base)
  const comps = db.prepare('SELECT id, nome FROM competencias').all();
  const porNome = new Map(comps.map(c => [c.nome, c.id]));
  const codParaId = new Map(), idParaCod = new Map();
  for (const [cod, nome] of [...C.COMPETENCIAS_ATENDIMENTO, ...C.COMPETENCIAS_CULTURA]) if (porNome.has(nome)) { codParaId.set(cod, porNome.get(nome)); idParaCod.set(porNome.get(nome), cod); }
  const nomeComp = new Map(comps.map(c => [c.id, c.nome]));
  const funcoes = db.prepare('SELECT id, nome FROM funcoes ORDER BY nome').all();
  const lojas = db.prepare('SELECT id, nome FROM estabelecimentos ORDER BY nome').all();
  const escolas = db.prepare('SELECT id, codigo FROM acad_escolas').all();
  const nos = db.prepare('SELECT id, chave FROM acad_nos').all();
  return {
    compRef: id => (id ? idParaCod.get(id) || nomeComp.get(id) || id : null),
    compId: ref => (ref == null ? null : RE_COMPETENCIA.test(ref) ? codParaId.get(ref) : porNome.get(ref)),
    funcNome: id => funcoes.find(f => f.id === id)?.nome || id,
    funcId: nome => funcoes.find(f => f.nome === nome)?.id,
    lojaNome: id => lojas.find(l => l.id === id)?.nome || id,
    lojaId: nome => lojas.find(l => l.nome === nome)?.id,
    escolaCod: id => escolas.find(e => e.id === id)?.codigo,
    escolaId: cod => escolas.find(e => e.codigo === cod)?.id,
    chaveDe: new Map(nos.map(n => [n.id, n.chave])), idDaChave: new Map(nos.map(n => [n.chave, n.id])),
  };
}

// ---------- Representação v2 do estado ATUAL da base ----------
function noV2(D, n) {
  return { chave: n.chave, pai: n.pai_id ? D.chaveDe.get(n.pai_id) : null, escola: D.escolaCod(n.escola_id), nivel: n.nivel, versao_base: n.versao,
    titulo: n.titulo, descricao: n.descricao, objetivos: n.objetivos, criterios: n.criterios, carga_min: n.carga_min, ordem: n.ordem,
    funcoes: json(n.funcoes, []).map(D.funcNome), competencias: json(n.competencias, []).map(D.compRef), prerequisitos: json(n.prerequisitos, []).map(id => D.chaveDe.get(id) || id),
    obrigatoria_para: json(n.obrigatoria_para, []).map(D.funcNome), modelo: !!n.modelo, portao: null };
}
function materialV2(D, c, vinculos) {
  return { codigo: c.codigo, versao_base: c.versao, modulo: c.modulo, tipo: c.tipo, titulo: c.titulo, corpo: c.corpo, url: c.url, minutos: c.minutos, dificuldade: c.dificuldade,
    competencia: D.compRef(c.competencia_id), objetivos: c.objetivos, referencias: c.referencias, funcoes: json(c.funcoes, []).map(D.funcNome),
    ...(c.estrutura ? { estrutura: json(c.estrutura) } : {}), vinculos: vinculos || [], portao: null };
}
function questaoV2(D, q, vinculos) {
  return { codigo: q.codigo, versao_base: q.versao, banco: q.modulo, tipo: q.tipo, dificuldade: q.dificuldade, competencia: D.compRef(q.competencia_id), subcompetencia: q.subcompetencia,
    enunciado: q.enunciado, alternativas: json(q.alternativas, []), gabarito: json(q.gabarito), justificativa: q.justificativa, explicacoes: json(q.explicacoes, []) ?? [],
    objetivo: q.objetivo, referencia: q.referencia, vinculos: vinculos || [], portao: null };
}
function vinculosDe(db, D, tipo, refId) {
  return db.prepare('SELECT no_id, ordem FROM acad_materiais WHERE tipo = ? AND ref_id = ? ORDER BY ordem').all(tipo, refId).map(v => ({ no: D.chaveDe.get(v.no_id), ordem: v.ordem }))
    .sort((a, b) => String(a.no).localeCompare(String(b.no)));
}
function regraV2(D, r) {
  return { escola: r.escola_id ? D.escolaCod(r.escola_id) : null, no: r.no_id ? D.chaveDe.get(r.no_id) : null, funcao: r.funcao_id ? D.funcNome(r.funcao_id) : null,
    loja: r.estabelecimento_id ? D.lojaNome(r.estabelecimento_id) : null, aplicacao: r.aplicacao, vigencia_inicio: r.vigencia_inicio, justificativa: r.justificativa };
}
const hashRegra = r => sha(canon({ escola: r.escola, no: r.no, funcao: r.funcao, loja: r.loja, aplicacao: r.aplicacao, vigencia_inicio: r.vigencia_inicio, justificativa: r.justificativa }));

// Identificação da base (para o plano avisar quando um pacote foi preparado a partir de OUTRA base — RR3).
function identificacaoBase(db) {
  const { obterConfig, gravarConfig } = require('../db');
  let id = obterConfig(db, 'base_id', null);
  if (!id) { id = crypto.randomUUID(); gravarConfig(db, 'base_id', id); }
  return { id, ambiente: obterConfig(db, 'ambiente_base', null), esquema: db.prepare('SELECT MAX(versao) v FROM _migracoes').get().v, versao_app: require('../versao').VERSAO_APP, exportado_em: agora() };
}
// ---------- Exportação nativa (completa, para revisão pedagógica e para ida e volta) ----------
const MARCA_RESTRITO = '[restrito à administração]';
function exportar(db, { usuario, compartilhavel = false, somenteAprovados = false } = {}) {
  AI.garantir(db);
  const D = dicionarios(db);
  // Academia 2.3: "somente aprovados" = pacote de transferência para a produção (a aprovação humana na homologação é o filtro;
  // a situação NÃO viaja: na produção tudo entra como rascunho e é aprovado de novo, por pessoas).
  const filtro = somenteAprovados ? " WHERE status = 'aprovado'" : '';
  const nos = db.prepare(`SELECT * FROM acad_nos${filtro} ORDER BY chave`).all();
  const conteudos = db.prepare(`SELECT * FROM conteudos${filtro} ORDER BY codigo`).all();
  const questoes = db.prepare(`SELECT * FROM questoes${filtro} ORDER BY codigo`).all();
  const regras = db.prepare('SELECT * FROM acad_matriz WHERE funcionario_id IS NULL ORDER BY vigencia_inicio, criado_em, id').all(); // regras individuais (pessoas) nunca saem
  const situacao = {};
  for (const n of nos) situacao[`no:${n.chave}`] = { status: n.status, versao: n.versao, modelo: !!n.modelo };
  for (const c of conteudos) situacao[`material:${c.codigo}`] = { status: c.status, versao: c.versao, arquivo: c.arquivo_id ? db.prepare('SELECT nome, mime, sha256 FROM acad_arquivos WHERE id = ?').get(c.arquivo_id) : null };
  for (const q of questoes) situacao[`questao:${q.codigo}`] = { status: q.status, versao: q.versao, revisao_humana: !!q.revisao_humana_em, importada: !!q.importada_em };
  const base = identificacaoBase(db);
  const pacote = {
    formato: FORMATO,
    pacote: { id: `EXPORTACAO-${agora().slice(0, 10)}`, versao: require('../versao').VERSAO_APP, gerado_em: agora(), autor: `Exportação da Plataforma Mundial (${usuario?.nome || 'Sistema'})`, base_esperada: base.id,
      descricao: (somenteAprovados ? 'SOMENTE ITENS APROVADOS (transferência para a produção; lá tudo entra como rascunho e é aprovado de novo). ' : '')
        + (compartilhavel ? 'VERSÃO COMPARTILHÁVEL (sem gabaritos): serve para leitura e revisão de texto; não pode ser reimportada. ' : 'RESTRITA À ADMINISTRAÇÃO: contém gabaritos — não compartilhe; para revisores, use a exportação compartilhável. ')
        + 'Exportação completa da Academia Mundial. Para revisar: altere só o necessário, mantenha "chave" e "codigo", informe "versao_base" e nunca inclua situação/aprovação.' },
    nos: nos.map(n => noV2(D, n)),
    materiais: conteudos.map(c => materialV2(D, c, vinculosDe(db, D, 'conteudo', c.id))),
    // Academia 2.3 (S6): a exportação completa contém gabaritos (uso exclusivo da administração). A versão "compartilhável"
    // troca gabarito, justificativa e explicações por uma marca; um pacote com essa marca é recusado na importação.
    questoes: questoes.map(q => { const x = questaoV2(D, q, vinculosDe(db, D, 'questao', q.id)); if (compartilhavel) for (const k of CAMPOS_GABARITO) x[k] = MARCA_RESTRITO; return x; }),
    matriz: regras.map(r => regraV2(D, r)),
    arquivar: [],
    informativo: { observacao: 'Somente leitura: situação e versão atuais de cada item. A importação ignora este bloco e nunca altera a situação de aprovação.', situacao,
      base,
      contagens: { nos: nos.length, materiais: conteudos.length, questoes: questoes.length, vinculos: db.prepare('SELECT COUNT(*) n FROM acad_materiais').get().n, matriz: regras.length } },
  };
  return pacote;
}

// ---------- Validação de esquema (estrutura do pacote, sem consultar a base) ----------
function validarEsquema(p) {
  const e = [];
  const naoPermitidos = (obj, lista, onde) => { for (const k of Object.keys(obj || {})) { if (PROIBIDOS.includes(k) && !lista.includes(k)) e.push(`${onde}: o campo "${k}" não é aceito — a situação e a aprovação são decididas somente pelas pessoas, na plataforma.`); else if (!lista.includes(k)) e.push(`${onde}: campo desconhecido "${k}".`); } };
  if (!p || typeof p !== 'object' || Array.isArray(p)) return ['O pacote precisa ser um objeto JSON.'];
  if (p.formato !== FORMATO) e.push(`Formato não reconhecido (esperado "${FORMATO}").`);
  naoPermitidos(p, CAMPOS.topo, 'Pacote');
  if (p.pacote != null) { if (typeof p.pacote !== 'object') e.push('"pacote" deve ser um objeto.'); else naoPermitidos(p.pacote, CAMPOS.pacote, 'pacote'); }
  for (const k of ['nos', 'materiais', 'questoes', 'matriz', 'arquivar']) if (p[k] != null && !Array.isArray(p[k])) e.push(`"${k}" deve ser uma lista.`);
  const str = (v, max) => v == null || (typeof v === 'string' && v.length <= max);
  const int = (v, min, max) => v == null || (Number.isInteger(v) && v >= min && v <= max);
  const listaStr = v => v == null || (Array.isArray(v) && v.every(x => typeof x === 'string' && x.trim()));
  const comum = (x, onde) => {
    if (x.versao_base != null && !int(x.versao_base, 1, 1e6)) e.push(`${onde}: "versao_base" deve ser um inteiro ≥ 1 ou null (item novo).`);
    if (x.mesclar != null && typeof x.mesclar !== 'boolean') e.push(`${onde}: "mesclar" deve ser true ou false.`);
    if (x.portao != null && !PORTOES.includes(x.portao)) e.push(`${onde}: portão inválido "${x.portao}" (use null, ${PORTOES.join(', ')}).`);
    if (!str(x.origem_ref, 300) || !str(x.observacao, 2000)) e.push(`${onde}: "origem_ref" (até 300) e "observacao" (até 2000) devem ser texto.`);
  };
  const vistos = new Set();
  const unico = (k, onde) => { if (vistos.has(k)) e.push(`${onde}: identificador repetido no pacote (${k}).`); vistos.add(k); };
  const A = require('./academia'), AE = require('./academia_estrutura');
  (p.nos || []).forEach((n, i) => {
    const onde = `nos[${i}]${n?.chave ? ` (${n.chave})` : ''}`;
    if (!n || typeof n !== 'object') { e.push(`${onde}: item inválido.`); return; }
    naoPermitidos(n, CAMPOS.no, onde); comum(n, onde);
    if (typeof n.chave !== 'string' || !AI.RE_CHAVE.test(n.chave)) e.push(`${onde}: "chave" obrigatória no formato escola/nivel:texto/… (minúsculas, números e hífens).`); else unico('no:' + n.chave, onde);
    if (n.nivel != null && !AE.NIVEIS[n.nivel]) e.push(`${onde}: nível inválido "${n.nivel}".`);
    if (!n.mesclar || n.titulo !== undefined) if (!(typeof n.titulo === 'string' && n.titulo.trim() && n.titulo.length <= 200)) e.push(`${onde}: "titulo" obrigatório (até 200 caracteres).`);
    if (!int(n.carga_min, 1, 100000)) e.push(`${onde}: "carga_min" deve ser inteiro entre 1 e 100000.`);
    if (!int(n.ordem, -100000, 100000)) e.push(`${onde}: "ordem" deve ser inteiro.`);
    for (const k of ['descricao', 'objetivos', 'criterios']) if (!str(n[k], 20000)) e.push(`${onde}: "${k}" deve ser texto (até 20000).`);
    for (const k of LISTAS_NO) if (!listaStr(n[k])) e.push(`${onde}: "${k}" deve ser uma lista de textos.`);
    if (n.modelo != null && typeof n.modelo !== 'boolean') e.push(`${onde}: "modelo" deve ser true ou false.`);
    if (n.pai != null && typeof n.pai !== 'string') e.push(`${onde}: "pai" deve ser a chave do item superior ou null.`);
  });
  (p.materiais || []).forEach((m, i) => {
    const onde = `materiais[${i}]${m?.codigo ? ` (${m.codigo})` : ''}`;
    if (!m || typeof m !== 'object') { e.push(`${onde}: item inválido.`); return; }
    naoPermitidos(m, CAMPOS.material, onde); comum(m, onde);
    if ((m.codigo == null) === (m.localizar == null)) e.push(`${onde}: informe "codigo" (MAT-…) ou, só na primeira conciliação de uma exportação RC1, "localizar".`);
    if (m.codigo != null) { if (typeof m.codigo !== 'string' || !AI.RE_CODIGO_MATERIAL.test(m.codigo)) e.push(`${onde}: código de material inválido (ex.: MAT-AT-0001).`); else unico('material:' + m.codigo, onde); }
    if (m.localizar != null && !(typeof m.localizar === 'object' && typeof m.localizar.titulo === 'string' && Array.isArray(m.localizar.vinculos) && m.localizar.vinculos.every(x => typeof x === 'string'))) e.push(`${onde}: "localizar" = { "titulo": texto, "vinculos": [chaves] }.`);
    if (m.tipo != null && !A.TIPOS_CONTEUDO.includes(m.tipo)) e.push(`${onde}: tipo de material inválido "${m.tipo}".`);
    if (!m.mesclar && !m.localizar && !(typeof m.titulo === 'string' && m.titulo.trim())) e.push(`${onde}: "titulo" obrigatório.`);
    if (m.url != null && !(typeof m.url === 'string' && /^https:\/\//i.test(m.url))) e.push(`${onde}: links precisam usar https://.`);
    if (!int(m.minutos, 1, 6000)) e.push(`${onde}: "minutos" deve ser inteiro entre 1 e 6000.`);
    if (!int(m.dificuldade, 1, 3)) e.push(`${onde}: "dificuldade" deve ser 1, 2 ou 3.`);
    if (m.modulo != null && !A.MODULOS[m.modulo] && !BANCOS_EXTRA.includes(m.modulo)) e.push(`${onde}: módulo da biblioteca inválido "${m.modulo}".`);
    if (!listaStr(m.funcoes)) e.push(`${onde}: "funcoes" deve ser uma lista de nomes de função.`);
    for (const k of ['titulo', 'corpo', 'objetivos', 'referencias', 'competencia']) if (!str(m[k], k === 'corpo' ? 200000 : 20000)) e.push(`${onde}: "${k}" deve ser texto.`);
    if (m.vinculos != null && !(Array.isArray(m.vinculos) && m.vinculos.every(v => v && typeof v.no === 'string' && int(v.ordem, 0, 100000)))) e.push(`${onde}: "vinculos" = [{ "no": chave, "ordem": inteiro }].`);
    // Aula Mundial: blocos validados pelo mesmo validador da plataforma (sem HTML, scripts ou URLs; vídeo só por arquivo local, fora do pacote).
    if (m.estrutura != null) { try { require('./aula_mundial').validar(m.estrutura); } catch (x) { e.push(`${onde}: estrutura da Aula Mundial inválida — ${(x.detalhes?.erros || [x.message]).slice(0, 5).join(' ')}`); } }
  });
  (p.questoes || []).forEach((q, i) => {
    const onde = `questoes[${i}]${q?.codigo ? ` (${q.codigo})` : ''}`;
    if (q && typeof q === 'object' && CAMPOS_GABARITO.some(k => q[k] === MARCA_RESTRITO)) e.push(`${onde}: veio de uma exportação compartilhável (gabarito removido) e não pode ser importada. Use a exportação restrita da administração ou remova os campos de gabarito e use "mesclar": true.`);
    if (!q || typeof q !== 'object') { e.push(`${onde}: item inválido.`); return; }
    naoPermitidos(q, CAMPOS.questao, onde); comum(q, onde);
    if (typeof q.codigo !== 'string' || !RE_CODIGO_QUESTAO.test(q.codigo)) e.push(`${onde}: "codigo" obrigatório (ex.: AT-0001).`); else unico('questao:' + q.codigo, onde);
    if (q.banco != null && !A.MODULOS[q.banco] && !BANCOS_EXTRA.includes(q.banco)) e.push(`${onde}: banco inválido "${q.banco}".`);
    if (q.tipo != null && !['multipla', 'vf', 'situacional', 'associacao', 'pratica', 'aberta'].includes(q.tipo)) e.push(`${onde}: tipo de questão inválido "${q.tipo}". Atividades formativas (D-A11) não entram no banco de provas: use um material do tipo "exercicio" dentro da aula.`);
    if (q.vinculos != null && !(Array.isArray(q.vinculos) && q.vinculos.every(v => v && typeof v.no === 'string' && int(v.ordem, 0, 100000)))) e.push(`${onde}: "vinculos" = [{ "no": chave, "ordem": inteiro }].`);
    if (q.alternativas != null && !Array.isArray(q.alternativas)) e.push(`${onde}: "alternativas" deve ser uma lista.`);
    if (q.explicacoes != null && !Array.isArray(q.explicacoes) && typeof q.explicacoes !== 'string') e.push(`${onde}: "explicacoes" deve ser uma lista (uma por alternativa; null na correta) ou, no V/F, um texto.`);
  });
  (p.matriz || []).forEach((r, i) => {
    const onde = `matriz[${i}]`;
    if (!r || typeof r !== 'object') { e.push(`${onde}: item inválido.`); return; }
    naoPermitidos(r, CAMPOS.matriz, onde);
    if ((r.escola == null) === (r.no == null)) e.push(`${onde}: informe "escola" ou "no" (um dos dois).`);
    if (!['obrigatorio', 'recomendado', 'opcional', 'nao_aplicavel'].includes(r.aplicacao)) e.push(`${onde}: aplicação inválida.`);
  });
  (p.arquivar || []).forEach((a, i) => {
    const onde = `arquivar[${i}]`;
    if (!a || typeof a !== 'object') { e.push(`${onde}: item inválido.`); return; }
    naoPermitidos(a, CAMPOS.arquivar, onde);
    if (!['no', 'material', 'questao', 'vinculo'].includes(a.tipo)) e.push(`${onde}: tipo deve ser no, material, questao ou vinculo.`);
    if (a.tipo === 'no' && typeof a.chave !== 'string') e.push(`${onde}: informe a "chave" do item da estrutura.`);
    if (['material', 'questao'].includes(a.tipo) && typeof a.codigo !== 'string') e.push(`${onde}: informe o "codigo".`);
    if (a.tipo === 'vinculo' && (typeof a.no !== 'string' || typeof a.codigo !== 'string')) e.push(`${onde}: vínculo = { "no": chave, "codigo": código do material ou da questão }.`);
    if (!(typeof a.motivo === 'string' && a.motivo.trim().length >= 10)) e.push(`${onde}: "motivo" obrigatório (mínimo 10 caracteres).`);
    if (a.tipo !== 'vinculo' && a.versao_base != null && !int(a.versao_base, 1, 1e6)) e.push(`${onde}: "versao_base" inválida.`);
  });
  return e;
}

// ---------- Termos sob validação institucional (D-A1/RR7; configuráveis pela administração; sem nomes próprios) ----------
// Lista-base preservada da Fase 2 (editável) + termos ADICIONAIS por categoria. Os adicionais padrão são EXPRESSÕES, não palavras
// soltas: "visão" e "valores" são vocabulário comum da óptica e do comércio; "lema" é comparado como palavra inteira ("problema" não conta).
// A detecção só marca o item para liberação "institucional": nenhuma divergência histórica é resolvida por inferência.
const TERMOS_PADRAO = ['fundador', 'fundadora', 'fundadores', 'fundadoras', 'fundação da empresa'];
const CATEGORIAS_TERMOS = { fundacao: 'Fundação', fundadores: 'Fundadores', historia: 'História empresarial', missao: 'Missão', visao: 'Visão', valores: 'Valores', lema: 'Lema', outro: 'Outro tema institucional' };
const TERMOS_ADICIONAIS_PADRAO = [
  ['fundada em', 'fundacao'], ['foi fundada', 'fundacao'], ['data de fundação', 'fundacao'], ['ano de fundação', 'fundacao'],
  ['fundou a empresa', 'fundadores'], ['fundou a ótica', 'fundadores'],
  ['história da empresa', 'historia'], ['nossa história', 'historia'], ['história da ótica', 'historia'], ['história da mundial', 'historia'], ['trajetória da empresa', 'historia'],
  ['missão da empresa', 'missao'], ['nossa missão', 'missao'], ['missão mundial', 'missao'],
  ['visão da empresa', 'visao'], ['nossa visão', 'visao'],
  ['valores da empresa', 'valores'], ['nossos valores', 'valores'], ['valores institucionais', 'valores'],
  ['lema', 'lema'], ['juntos somos mais fortes', 'lema'], ['unidos somos invencíveis', 'lema'],
].map(([termo, categoria]) => ({ termo, categoria, ativo: true }));
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Texto em "palavras": minúsculas, sem acento, qualquer separador vira um espaço (comparação sempre por palavras inteiras).
const palavras = s => ` ${semAcento(s).replace(/[^a-z0-9]+/g, ' ').trim()} `;
const textoPlano = v => v == null ? '' : typeof v === 'object' ? Object.values(v).map(textoPlano).join(' ') : String(v);
const RE_TERMO = /^[a-zà-ÿ0-9' -]{3,80}$/i;
const termosBase = db => require('../db').obterConfig(db, 'acad_v2_termos_institucionais', TERMOS_PADRAO);
const termosAdicionais = db => require('../db').obterConfig(db, 'acad_v2_termos_adicionais', TERMOS_ADICIONAIS_PADRAO);
// Lista efetiva (texto): base + adicionais ativos.
const termosInstitucionais = db => [...new Set([...termosBase(db), ...termosAdicionais(db).filter(t => t.ativo).map(t => t.termo)])];
const termosConfig = db => ({ termos: termosInstitucionais(db), base: termosBase(db), padrao: TERMOS_PADRAO, adicionais: termosAdicionais(db), adicionais_padrao: TERMOS_ADICIONAIS_PADRAO, categorias: CATEGORIAS_TERMOS });
function detectarTermos(db, texto, lista = termosInstitucionais(db)) {
  const alvo = palavras(textoPlano(texto));
  return lista.filter(t => { const p = palavras(t); return p.trim() && alvo.includes(p); });
}
function definirTermos(db, lista, usuario) {
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração define os termos sob validação institucional.');
  if (!Array.isArray(lista) || lista.some(t => typeof t !== 'string' || !RE_TERMO.test(t.trim())) || lista.length > 100) throw erro(422, 'Informe uma lista de termos (3 a 80 letras, números, espaços, hífen ou apóstrofo; até 100).');
  const l = [...new Set(lista.map(t => t.trim()))];
  require('../db').gravarConfig(db, 'acad_v2_termos_institucionais', l);
  return { termos: l };
}
function definirTermosAdicionais(db, lista, usuario) {
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração define os termos sob validação institucional.');
  const e = [];
  if (!Array.isArray(lista) || lista.length > 200) e.push('Informe uma lista de até 200 termos.');
  else lista.forEach((t, i) => {
    if (!t || typeof t.termo !== 'string' || !RE_TERMO.test(t.termo.trim())) e.push(`Termo ${i + 1}: use 3 a 80 letras, números, espaços, hífen ou apóstrofo.`);
    if (!CATEGORIAS_TERMOS[t?.categoria]) e.push(`Termo ${i + 1}: categoria inválida (use ${Object.keys(CATEGORIAS_TERMOS).join(', ')}).`);
    if (t && t.ativo !== undefined && typeof t.ativo !== 'boolean') e.push(`Termo ${i + 1}: "ativo" deve ser verdadeiro ou falso.`);
  });
  if (e.length) throw erro(422, 'Lista de termos inválida.', { erros: e });
  const vistos = new Set(), l = [];
  for (const t of lista) { const k = palavras(t.termo); if (vistos.has(k)) continue; vistos.add(k); l.push({ termo: t.termo.trim(), categoria: t.categoria, ativo: t.ativo !== false }); }
  require('../db').gravarConfig(db, 'acad_v2_termos_adicionais', l);
  return { adicionais: l };
}

// ---------- Plano ----------
function diffCampos(tipo, atual, proposto) {
  return CONTEUDO[tipo].filter(k => canon(ordenarListas(tipo, k, atual[k])) !== canon(ordenarListas(tipo, k, proposto[k]))).map(k => ({ campo: k, atual: atual[k] ?? null, proposto: proposto[k] ?? null }));
}
function snapshotV2(db, D, tipo, row, versao) {
  // Conteúdo da versão "versao" (para o diff de três vias): busca no histórico imutável.
  try {
    if (tipo === 'no') { const v = db.prepare('SELECT snapshot FROM acad_no_versoes WHERE no_id = ? AND versao = ? ORDER BY id DESC LIMIT 1').get(row.id, versao); return v ? noV2(D, JSON.parse(v.snapshot)) : null; }
    if (tipo === 'questao') { const v = db.prepare('SELECT snapshot FROM questao_versoes WHERE questao_id = ? AND versao = ? ORDER BY id DESC LIMIT 1').get(row.id, versao); return v ? questaoV2(D, JSON.parse(v.snapshot)) : null; }
    if (tipo === 'material') { const v = db.prepare('SELECT snapshot FROM conteudo_versoes WHERE conteudo_id = ? AND versao = ? ORDER BY id DESC LIMIT 1').get(row.id, versao); return v ? materialV2(D, JSON.parse(v.snapshot)) : null; }
  } catch { /* histórico ilegível: sem base */ }
  return null;
}
const liberado = (db, tipo, id, portao, hash) => !!db.prepare('SELECT 1 FROM acad_liberacoes WHERE item_tipo = ? AND identificador = ? AND portao = ? AND hash_conteudo = ?').get(tipo, id, portao, hash);
const estadoDe = (tipo, row) => row ? sha(canon({ tipo, id: row.id, versao: row.versao ?? null, status: row.status ?? null, atualizado_em: row.atualizado_em ?? null, ordem: row.ordem ?? null })) : null;

function planejar(db, pacote, { resolucoes = {} } = {}) {
  const errosEsquema = validarEsquema(pacote);
  if (errosEsquema.length) return { valido: false, erros: errosEsquema.slice(0, 200), totalErros: errosEsquema.length };
  const D = dicionarios(db);
  const A = require('./academia');
  const itens = [];
  const add = it => { itens.push(it); return it; };
  const resolucao = it => resolucoes[`${it.tipo}:${it.id}`] || null;
  const erros = [];

  // ----- Estrutura (pais antes dos filhos; o pai pode ser um item novo do próprio pacote) -----
  const pkgNos = [...(pacote.nos || [])].sort((a, b) => a.chave.split('/').length - b.chave.split('/').length || a.chave.localeCompare(b.chave));
  const destinoNo = new Map(); // chave → ação final (para dependências)
  const porChave = db.prepare('SELECT * FROM acad_nos WHERE chave = ?');
  for (const p of pkgNos) {
    const atual = porChave.get(p.chave);
    const it = { tipo: 'no', id: p.chave, acao: null, motivos: [], diff: [], portao: p.portao || null, origem_ref: p.origem_ref || null, estado: estadoDe('no', atual), versao_atual: atual?.versao ?? null, versao_base: p.versao_base ?? null, status_atual: atual?.status ?? null };
    const atualV2 = atual ? noV2(D, atual) : null;
    const prop = p.mesclar && atualV2 ? { ...atualV2, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) }
      : { titulo: p.titulo, descricao: p.descricao ?? null, objetivos: p.objetivos ?? null, criterios: p.criterios ?? null, carga_min: p.carga_min ?? null, ordem: p.ordem ?? 0,
        funcoes: p.funcoes || [], competencias: p.competencias || [], prerequisitos: p.prerequisitos || [], obrigatoria_para: p.obrigatoria_para || [] };
    it.hash_proposto = hashConteudo('no', prop); it._prop = prop; it._pkg = p; it._atual = atual;
    // Referências por nome/código que precisam existir.
    for (const f of [...(prop.funcoes || []), ...(prop.obrigatoria_para || [])]) if (!D.funcId(f)) it.motivos.push(`Função desconhecida: "${f}".`);
    for (const c of prop.competencias || []) if (!D.compId(c)) it.motivos.push(`Competência desconhecida: "${c}".`);
    for (const k of prop.prerequisitos || []) if (!D.idDaChave.has(k)) it.motivos.push(`Pré-requisito inexistente na base: "${k}".`);
    if (atual) {
      const estr = [];
      if (p.nivel != null && p.nivel !== atual.nivel) estr.push('nível');
      if (p.pai !== undefined && (p.pai || null) !== (atualV2.pai || null)) estr.push('item superior');
      if (p.escola != null && p.escola !== atualV2.escola) estr.push('escola');
      if (p.modelo != null && p.modelo !== !!atual.modelo) estr.push('modelo');
      it.diff = diffCampos('no', atualV2, prop);
      if (estr.length) { it.acao = 'CONFLITO'; it.motivos.push(`Mudança de ${estr.join(', ')} não é feita por importação (a chave é imutável).`); }
      else if (it.motivos.length) it.acao = 'CONFLITO';
      else if (!it.diff.length) it.acao = 'IGNORAR';
      else if (atual.modelo) { it.acao = 'CONFLITO'; it.motivos.push('Modelos estruturais não são alterados por importação.'); }
      else if (atual.status === 'aprovado') { it.acao = 'CONFLITO'; it.motivos.push('Item APROVADO: a alteração exige decisão humana (reabrir para revisão na plataforma e gerar novo pacote).'); }
      else if (atual.status === 'arquivado') { it.acao = 'CONFLITO'; it.motivos.push('Item ARQUIVADO: restaure-o na plataforma antes de atualizar.'); }
      else if (p.versao_base == null) { it.acao = 'CONFLITO'; it.motivos.push('A chave já existe e o pacote a trata como item novo (versao_base ausente).'); }
      else if (p.versao_base !== atual.versao) { it.acao = 'CONFLITO'; it._soVersao = true; it.motivos.push(p.versao_base < atual.versao ? `Houve edição na base depois da versão ${p.versao_base} (atual: ${atual.versao}).` : `versao_base ${p.versao_base} maior que a versão atual (${atual.versao}).`); it.tres_vias = { base: snapshotV2(db, D, 'no', atual, p.versao_base), local: atualV2, pacote: prop }; }
      else it.acao = 'ATUALIZAR';
    } else {
      const paiAcao = p.pai ? (D.idDaChave.has(p.pai) ? 'EXISTE' : destinoNo.get(p.pai)) : null;
      if (!p.nivel) it.motivos.push('Item novo sem "nivel".');
      if (p.modelo) it.motivos.push('Modelos estruturais não são criados por importação.');
      if (p.versao_base != null) it.motivos.push(`Item inexistente na base, mas o pacote informa versao_base ${p.versao_base} (base divergente?).`);
      if (p.pai) {
        if (!paiAcao) it.motivos.push(`Item superior inexistente: "${p.pai}".`);
        else if (!p.chave.startsWith(`${p.pai}/${p.nivel}:`)) it.motivos.push(`A chave de um item novo deve começar por "${p.pai}/${p.nivel}:".`);
        else {
          const nivelPai = D.idDaChave.has(p.pai) ? db.prepare('SELECT nivel, escola_id FROM acad_nos WHERE chave = ?').get(p.pai).nivel : pkgNos.find(x => x.chave === p.pai)?.nivel;
          const AE = require('./academia_estrutura');
          if (p.nivel && !AE.PAIS[p.nivel]?.includes(nivelPai)) it.motivos.push(`${AE.NIVEIS[p.nivel] || p.nivel} não pode ficar dentro de ${AE.NIVEIS[nivelPai] || nivelPai}.`);
        }
      } else {
        const AE = require('./academia_estrutura');
        if (!p.escola || !D.escolaId(p.escola) || p.escola === 'modelos') it.motivos.push('Item de primeiro nível sem escola válida.');
        else if (!p.chave.startsWith(`${p.escola}/${p.nivel}:`)) it.motivos.push(`A chave deve começar por "${p.escola}/${p.nivel}:".`);
        if (p.nivel && !AE.PAIS[p.nivel]?.includes(null)) it.motivos.push(`${AE.NIVEIS[p.nivel]} precisa de um item superior.`);
      }
      if (it.motivos.length) it.acao = 'CONFLITO';
      else if (paiAcao && paiAcao !== 'EXISTE' && paiAcao !== 'INSERIR') { it.acao = paiAcao; it.motivos.push(`Depende do item superior, que não será aplicado (${paiAcao}).`); }
      else it.acao = 'INSERIR';
    }
    destinoNo.set(p.chave, it.acao);
    add(it);
  }
  const noDisponivel = chave => D.idDaChave.has(chave) ? 'EXISTE' : destinoNo.get(chave) || null;

  // ----- Materiais -----
  const resolverLocalizar = m => {
    const cands = db.prepare('SELECT * FROM conteudos WHERE titulo = ?').all(norm(m.localizar.titulo) ?? m.localizar.titulo);
    const alvo = [...m.localizar.vinculos].sort().join('|');
    const ok = cands.filter(c => db.prepare("SELECT no_id FROM acad_materiais WHERE tipo = 'conteudo' AND ref_id = ?").all(c.id).map(v => D.chaveDe.get(v.no_id)).sort().join('|') === alvo);
    return ok;
  };
  const vincItens = [];
  for (const m of pacote.materiais || []) {
    let atual = null, id = m.codigo, motivoLoc = null;
    if (m.localizar) {
      const ok = resolverLocalizar(m);
      if (ok.length === 1) { atual = ok[0]; id = atual.codigo; }
      else motivoLoc = ok.length ? `Localização ambígua: ${ok.length} materiais com o mesmo título e vínculos.` : 'Material não localizado pelo título e vínculos (base divergente da exportação).';
    } else atual = db.prepare('SELECT * FROM conteudos WHERE codigo = ?').get(m.codigo);
    const it = { tipo: 'material', id: id || `localizar:${m.localizar?.titulo}`, acao: null, motivos: [], diff: [], portao: m.portao || null, origem_ref: m.origem_ref || null, estado: estadoDe('material', atual), versao_atual: atual?.versao ?? null, versao_base: m.versao_base ?? null, status_atual: atual?.status ?? null };
    if (motivoLoc) { it.acao = 'CONFLITO'; it.motivos.push(motivoLoc); add(it); continue; }
    if (itens.some(x => x.tipo === 'material' && x.id === it.id)) { it.acao = 'CONFLITO'; it.motivos.push('O mesmo material aparece mais de uma vez no pacote.'); add(it); continue; }
    const atualV2 = atual ? materialV2(D, atual) : null;
    const semVinc = Object.fromEntries(Object.entries(m).filter(([k, v]) => v !== undefined && !['vinculos', 'localizar', 'codigo'].includes(k)));
    const prop = m.mesclar && atualV2 ? { ...atualV2, ...semVinc }
      : { modulo: m.modulo ?? atualV2?.modulo ?? null, tipo: m.tipo, titulo: m.titulo ?? m.localizar?.titulo, corpo: m.corpo ?? null, url: m.url ?? null, minutos: m.minutos ?? null, dificuldade: m.dificuldade ?? 1,
        competencia: m.competencia ?? null, objetivos: m.objetivos ?? null, referencias: m.referencias ?? null, funcoes: m.funcoes || [], estrutura: m.estrutura ?? null };
    if (prop.estrutura != null) { try { prop.estrutura = require('./aula_mundial').validar(prop.estrutura); } catch { prop.estrutura = null; } }
    if (!prop.modulo) { const v0 = (m.vinculos || [])[0]; const esc = v0 ? v0.no.split('/')[0] : null; prop.modulo = esc ? require('./academia_estrutura').ESCOLA_PARA_MODULO[esc] || 'atendimento' : 'atendimento'; }
    it.hash_proposto = hashConteudo('material', prop); it._prop = prop; it._pkg = m; it._atual = atual;
    if (prop.competencia && !D.compId(prop.competencia)) it.motivos.push(`Competência desconhecida: "${prop.competencia}".`);
    for (const f of prop.funcoes || []) if (!D.funcId(f)) it.motivos.push(`Função desconhecida: "${f}".`);
    if (!A.TIPOS_CONTEUDO.includes(prop.tipo)) it.motivos.push(`Tipo de material inválido: "${prop.tipo}".`);
    if (!norm(prop.titulo)) it.motivos.push('Material sem título.');
    if (atual) {
      it.diff = diffCampos('material', atualV2, prop);
      if (it.motivos.length) it.acao = 'CONFLITO';
      else if (!it.diff.length) it.acao = 'IGNORAR';
      else if (atual.status === 'aprovado') { it.acao = 'CONFLITO'; it.motivos.push('Material APROVADO: a alteração exige decisão humana.'); }
      else if (atual.status === 'arquivado') { it.acao = 'CONFLITO'; it.motivos.push('Material ARQUIVADO: restaure-o antes de atualizar.'); }
      else if (m.versao_base == null) { it.acao = 'CONFLITO'; it.motivos.push('O código já existe e o pacote o trata como material novo (versao_base ausente).'); }
      else if (m.versao_base !== atual.versao) { it.acao = 'CONFLITO'; it._soVersao = true; it.motivos.push(m.versao_base < atual.versao ? `Houve edição na base depois da versão ${m.versao_base} (atual: ${atual.versao}).` : `versao_base ${m.versao_base} maior que a atual (${atual.versao}).`); it.tres_vias = { base: snapshotV2(db, D, 'material', atual, m.versao_base), local: atualV2, pacote: prop }; }
      else it.acao = 'ATUALIZAR';
    } else {
      if (m.versao_base != null) it.motivos.push(`Material inexistente na base, mas o pacote informa versao_base ${m.versao_base}.`);
      it.acao = it.motivos.length ? 'CONFLITO' : 'INSERIR';
    }
    add(it);
    for (const v of m.vinculos || []) vincItens.push({ dono: it, tipoRef: 'conteudo', v });
  }

  // ----- Questões -----
  for (const q of pacote.questoes || []) {
    const atual = db.prepare('SELECT * FROM questoes WHERE codigo = ?').get(q.codigo);
    const it = { tipo: 'questao', id: q.codigo, acao: null, motivos: [], diff: [], portao: q.portao || null, origem_ref: q.origem_ref || null, estado: estadoDe('questao', atual), versao_atual: atual?.versao ?? null, versao_base: q.versao_base ?? null, status_atual: atual?.status ?? null };
    const atualV2 = atual ? questaoV2(D, atual) : null;
    const semVinc = Object.fromEntries(Object.entries(q).filter(([k, v]) => v !== undefined && !['vinculos', 'codigo'].includes(k)));
    const prop = q.mesclar && atualV2 ? { ...atualV2, ...semVinc }
      : { banco: q.banco ?? null, tipo: q.tipo, dificuldade: q.dificuldade ?? null, competencia: q.competencia ?? null, subcompetencia: q.subcompetencia ?? null, enunciado: q.enunciado ?? null,
        alternativas: q.alternativas ?? [], gabarito: q.gabarito ?? null, justificativa: q.justificativa ?? null, explicacoes: q.explicacoes ?? [], objetivo: q.objetivo ?? null, referencia: q.referencia ?? null };
    it.hash_proposto = hashConteudo('questao', prop); it._prop = prop; it._pkg = q; it._atual = atual;
    const errosQ = A.validarQuestao({ ...prop, modulo: BANCOS_EXTRA.includes(prop.banco) ? 'cultura' : prop.banco, dificuldade: prop.dificuldade, gabarito: prop.gabarito });
    if (!A.MODULOS[prop.banco] && !BANCOS_EXTRA.includes(prop.banco)) errosQ.push('Banco (módulo) obrigatório.');
    if (errosQ.length) it.motivos.push(`Questão resultante inválida: ${[...new Set(errosQ)].join(' ')}`);
    if (prop.competencia && !D.compId(prop.competencia)) it.motivos.push(`Competência desconhecida: "${prop.competencia}".`);
    if (atual) {
      it.diff = diffCampos('questao', atualV2, prop);
      if (!it.diff.length) it.acao = 'IGNORAR';
      else if (it.motivos.length) it.acao = 'CONFLITO';
      else if (atual.status === 'aprovado') { it.acao = 'CONFLITO'; it.motivos.push('Questão APROVADA: a alteração exige decisão humana (provas aplicadas guardam o próprio snapshot).'); }
      else if (atual.status === 'arquivado') { it.acao = 'CONFLITO'; it.motivos.push('Questão ARQUIVADA: restaure-a antes de atualizar.'); }
      else if (q.versao_base == null) { it.acao = 'CONFLITO'; it.motivos.push('O código já existe e o pacote o trata como questão nova (versao_base ausente).'); }
      else if (q.versao_base !== atual.versao) { it.acao = 'CONFLITO'; it._soVersao = true; it.motivos.push(q.versao_base < atual.versao ? `Houve edição na base depois da versão ${q.versao_base} (atual: ${atual.versao}).` : `versao_base ${q.versao_base} maior que a atual (${atual.versao}).`); it.tres_vias = { base: snapshotV2(db, D, 'questao', atual, q.versao_base), local: atualV2, pacote: prop }; }
      else it.acao = 'ATUALIZAR';
    } else {
      if (q.versao_base != null) it.motivos.push(`Questão inexistente na base, mas o pacote informa versao_base ${q.versao_base}.`);
      it.acao = it.motivos.length ? 'CONFLITO' : 'INSERIR';
    }
    add(it);
    for (const v of q.vinculos || []) vincItens.push({ dono: it, tipoRef: 'questao', v });
  }

  // ----- Academia 2.3: transferência entre bases (homologação → produção) -----
  // Conflito SOMENTE de versão (item não aprovado, não arquivado, conteúdo válido) pode ser resolvido como "usar_pacote":
  // decisão humana explícita, item a item ou para todos com a chave "*:versao". Vira ATUALIZAR e passa pelos portões abaixo.
  // A chave geral "*:versao" só vale para pacote de OUTRA base; na mesma base, versão diferente = edição concorrente (decisão item a item).
  const deOutraBase = avisosBase(db, pacote).length > 0;
  if (resolucoes['*:versao'] && !deOutraBase) erros.push('"*:versao" só pode ser usado com pacote preparado a partir de outra base (transferência). Na mesma base, resolva cada conflito individualmente.');
  for (const it of itens) {
    if (it.acao !== 'CONFLITO' || !it._soVersao) continue;
    const r = resolucao(it) || (deOutraBase ? resolucoes['*:versao'] : null) || null;
    if (r === 'usar_pacote') { it.acao = 'ATUALIZAR'; it.resolucao = 'usar_pacote'; it.motivos.push('Resolução humana "usar_pacote": a versão da base é diferente (pacote de outra base), e o conteúdo do pacote foi adotado.'); }
  }

  // ----- Termos sob validação institucional (ex.: história e fundadores — D-A1): exigem portão "institucional" -----
  const termos = termosInstitucionais(db);
  if (termos.length) for (const it of itens) {
    if (!['INSERIR', 'ATUALIZAR'].includes(it.acao) || !it._prop) continue;
    const achados = detectarTermos(db, CONTEUDO[it.tipo].map(k => it._prop[k]), termos);
    if (achados.length) { it.termos = achados; if (!it.portao || it.portao === 'editorial') { it.portao = 'institucional'; it.motivos.push(`Menciona tema sob validação institucional (${achados.join(', ')}): exige liberação "institucional".`); } }
  }

  // ----- Portões (somente para o que mudaria algo) -----
  for (const it of itens) {
    if (!['INSERIR', 'ATUALIZAR'].includes(it.acao) || !it.portao) continue;
    if (liberado(db, it.tipo, it.id, it.portao, it.hash_proposto)) { it.liberacao = 'registrada'; continue; }
    it.acao = 'BLOQUEAR'; it.portao_pendente = true; it.motivos.push(`Portão "${it.portao}" sem liberação registrada para este conteúdo exato.`);
  }
  // Filhos de itens bloqueados/conflitantes herdam a situação (não podem ser criados sem o item superior).
  for (const it of itens.filter(x => x.tipo === 'no')) {
    const p = it._pkg;
    if (it.acao === 'INSERIR' && p.pai && !D.idDaChave.has(p.pai)) {
      const pai = itens.find(x => x.tipo === 'no' && x.id === p.pai);
      if (pai && !['INSERIR'].includes(pai.acao)) { it.acao = pai.acao; it.motivos.push(`Depende do item superior, que não será aplicado (${pai.acao}).`); }
    }
    destinoNo.set(it.id, it.acao);
  }

  // ----- Vínculos (aditivos; remoção só por "arquivar") -----
  for (const { dono, tipoRef, v } of vincItens) {
    const id = `${v.no}|${tipoRef === 'conteudo' ? 'material' : 'questao'}|${dono.id}`;
    const it = { tipo: 'vinculo', id, acao: null, motivos: [], diff: [], dono: `${dono.tipo}:${dono.id}`, no: v.no };
    const noId = D.idDaChave.get(v.no), refId = dono._atual?.id;
    const atual = noId && refId ? db.prepare('SELECT * FROM acad_materiais WHERE no_id = ? AND tipo = ? AND ref_id = ?').get(noId, tipoRef, refId) : null;
    it.estado = estadoDe('vinculo', atual); it._v = v; it._dono = dono; it._tipoRef = tipoRef; it._atual = atual;
    const disp = noDisponivel(v.no);
    if (atual) {
      if (v.ordem == null || v.ordem === atual.ordem) it.acao = 'IGNORAR';
      else { it.acao = 'ATUALIZAR'; it.diff = [{ campo: 'ordem', atual: atual.ordem, proposto: v.ordem }]; }
    } else if (!disp) { it.acao = 'CONFLITO'; it.motivos.push(`Item da estrutura inexistente: "${v.no}".`); }
    else if (disp !== 'EXISTE' && disp !== 'INSERIR') { it.acao = disp; it.motivos.push(`Depende do item da estrutura, que não será aplicado (${disp}).`); }
    else if (!['INSERIR', 'ATUALIZAR', 'IGNORAR'].includes(dono.acao)) { it.acao = dono.acao; it.motivos.push(`Depende do ${dono.tipo === 'questao' ? 'questão' : 'material'}, que não será aplicado (${dono.acao}).`); }
    else {
      const nivel = D.idDaChave.has(v.no) ? db.prepare('SELECT nivel FROM acad_nos WHERE chave = ?').get(v.no).nivel : (pacote.nos || []).find(x => x.chave === v.no)?.nivel;
      if (tipoRef === 'questao' && !['avaliacao', 'atividade', 'aula'].includes(nivel)) { it.acao = 'CONFLITO'; it.motivos.push('Questões são vinculadas a aulas, atividades ou avaliações.'); }
      else it.acao = 'INSERIR';
    }
    add(it);
  }

  // Material/questão NOVO cujos vínculos dependem todos de itens da estrutura que não serão aplicados: herda a situação (nada fica órfão).
  for (const dono of itens.filter(i => ['material', 'questao'].includes(i.tipo) && i.acao === 'INSERIR')) {
    const vs = itens.filter(v => v.tipo === 'vinculo' && v._dono === dono);
    if (vs.length && vs.every(v => ['BLOQUEAR', 'CONFLITO'].includes(v.acao) && v.motivos.some(m => m.startsWith('Depende do item da estrutura')))) {
      dono.acao = vs.some(v => v.acao === 'CONFLITO') ? 'CONFLITO' : 'BLOQUEAR';
      dono.motivos.push('Depende dos itens da estrutura a que está vinculado, que não serão aplicados (nada fica órfão).');
    }
  }
  // ----- Matriz pedagógica: comparação idempotente; regra nova é BLOQUEADA (efeito imediato na obrigatoriedade) -----
  const existentes = new Set(db.prepare('SELECT * FROM acad_matriz WHERE funcionario_id IS NULL').all().map(r => hashRegra(regraV2(D, r))));
  (pacote.matriz || []).forEach((r, i) => {
    const h = hashRegra(r), it = { tipo: 'matriz', id: `regra-${i + 1}:${h.slice(0, 12)}`, acao: null, motivos: [], diff: [], hash_proposto: h };
    if (existentes.has(h)) it.acao = 'IGNORAR';
    else { it.acao = 'BLOQUEAR'; it.motivos.push('Regras novas da matriz pedagógica são cadastradas pela administração na tela da matriz (vigência e justificativa), porque alteram a obrigatoriedade imediatamente.'); it.proposta = r; }
    add(it);
  });

  // ----- Arquivamentos explícitos -----
  (pacote.arquivar || []).forEach(a => {
    const id = a.tipo === 'no' ? a.chave : a.tipo === 'vinculo' ? `${a.no}|${a.codigo}` : a.codigo;
    const it = { tipo: 'arquivar', id: `${a.tipo}:${id}`, acao: null, motivos: [], diff: [], operacao: 'arquivar', alvo: a.tipo, motivo: a.motivo };
    let atual = null;
    if (a.tipo === 'no') atual = porChave.get(a.chave);
    if (a.tipo === 'material') atual = db.prepare('SELECT * FROM conteudos WHERE codigo = ?').get(a.codigo);
    if (a.tipo === 'questao') atual = db.prepare('SELECT * FROM questoes WHERE codigo = ?').get(a.codigo);
    if (a.tipo === 'vinculo') {
      const noId = D.idDaChave.get(a.no), c = db.prepare('SELECT id FROM conteudos WHERE codigo = ?').get(a.codigo), q = db.prepare('SELECT id FROM questoes WHERE codigo = ?').get(a.codigo);
      atual = noId ? db.prepare('SELECT * FROM acad_materiais WHERE no_id = ? AND ref_id = ?').get(noId, c?.id || q?.id || '') : null;
      it.estado = estadoDe('vinculo', atual); it._atual = atual;
      it.acao = atual ? 'ATUALIZAR' : 'IGNORAR'; if (!atual) it.motivos.push('Vínculo já inexistente.');
      add(it); return;
    }
    it.estado = estadoDe(a.tipo, atual); it._atual = atual; it.versao_atual = atual?.versao ?? null; it.versao_base = a.versao_base ?? null; it.status_atual = atual?.status ?? null;
    if (!atual) { it.acao = 'CONFLITO'; it.motivos.push('Item inexistente na base.'); }
    else if (atual.status === 'arquivado') it.acao = 'IGNORAR';
    else if (atual.status === 'aprovado') { it.acao = 'CONFLITO'; it.motivos.push('Item APROVADO: arquivar é decisão humana, feita na plataforma.'); }
    else if (a.versao_base != null && a.versao_base !== atual.versao) { it.acao = 'CONFLITO'; it.motivos.push(`Versão atual ${atual.versao} diferente da versao_base ${a.versao_base}.`); }
    else if (a.tipo === 'no' && db.prepare("SELECT 1 FROM acad_nos WHERE pai_id = ? AND status <> 'arquivado'").get(atual.id)) { it.acao = 'CONFLITO'; it.motivos.push('Há itens ativos abaixo deste item: arquive-os antes.'); }
    else if (a.tipo === 'no' && atual.modelo) { it.acao = 'CONFLITO'; it.motivos.push('Modelos estruturais não são arquivados por importação.'); }
    else if (a.tipo === 'questao' && db.prepare("SELECT 1 FROM provas WHERE status = 'finalizada' AND instr(itens, ?) > 0").get(atual.id)) { it.acao = 'BLOQUEAR'; it.motivos.push('Questão usada em prova finalizada: arquivar exige decisão da administração na plataforma.'); }
    else it.acao = 'ATUALIZAR';
    add(it);
  });

  // ----- Resoluções explícitas de conflito -----
  for (const it of itens) if (it.acao === 'CONFLITO') { const r = resolucao(it); if (r === 'manter_atual') it.resolucao = 'manter_atual'; else if (r === 'usar_pacote') erros.push(`${it.tipo}:${it.id}: "usar_pacote" só resolve conflito de versão em item não aprovado e não arquivado; este conflito exige "manter_atual" ou correção do pacote.`); else if (r) erros.push(`Resolução desconhecida para ${it.tipo}:${it.id} ("${r}"). Use "manter_atual" ou, só para conflito de versão, "usar_pacote".`); }

  // ----- Contagens e hashes -----
  const contagens = {};
  for (const t of TIPOS) contagens[t] = Object.fromEntries(ACOES.map(a => [a, 0]));
  for (const it of itens) contagens[it.tipo][it.acao]++;
  const total = Object.fromEntries(ACOES.map(a => [a, itens.filter(i => i.acao === a).length]));
  const hash_pacote = sha(canon({ ...pacote, informativo: undefined }));
  const hash_plano = sha(canon({ hash_pacote, itens: itens.map(i => [i.tipo, i.id, i.acao, i.estado || null, i.hash_proposto || null, i.resolucao || null]) }));
  const pendentes = itens.filter(i => i.acao === 'CONFLITO' && !i.resolucao).map(i => `${i.tipo}:${i.id}`);
  const ja = db.prepare("SELECT id, criado_em, revertido_em FROM acad_importacoes WHERE hash_pacote = ? AND tipo = 'aplicacao' ORDER BY criado_em DESC").all(hash_pacote);
  return {
    valido: !erros.length, erros, formato: FORMATO, pacote: pacote.pacote || null, hash_pacote, hash_plano, contagens, total,
    aplicaveis: total.INSERIR + total.ATUALIZAR, conflitosPendentes: pendentes, bloqueados: total.BLOQUEAR,
    jaAplicado: ja.length ? ja : null, avisos: avisosBase(db, pacote),
    itens: itens.map(({ _prop, _pkg, _atual, _v, _dono, _tipoRef, _soVersao, ...pub }) => pub),
    _interno: itens,
  };
}
// Pacote preparado a partir da exportação de OUTRA base (RR3): aviso explícito; a comparação por hash continua protegendo o conteúdo.
function avisosBase(db, pacote) {
  const esperada = pacote?.pacote?.base_esperada, atual = require('../db').obterConfig(db, 'base_id', null);
  if (typeof esperada === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(esperada) && esperada !== atual)
    return [`Este pacote foi preparado a partir da exportação de outra base (${esperada}). Códigos e versões podem não corresponder: confira os conflitos com atenção.`];
  return [];
}
const semInterno = p => { const { _interno, ...r } = p; return r; };

// ---------- Aplicação ----------
function contarTabelas(db) {
  const T = ['acad_nos', 'acad_no_versoes', 'conteudos', 'conteudo_versoes', 'questoes', 'questao_versoes', 'acad_materiais', 'acad_vinculos_historico', 'acad_matriz', 'acad_importacoes', 'acad_progresso', 'provas', 'certificados', 'auditoria'];
  return Object.fromEntries(T.map(t => { try { return [t, db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n]; } catch { return [t, null]; } }));
}
function aplicarItens(db, plano, { usuario, loteId, _falharApos = null }) {
  const D = dicionarios(db), t = agora(), feitos = [], AE = require('./academia_estrutura');
  const autor = `Importação ${FORMATO} (${usuario?.nome || 'Sistema'})`;
  const passo = () => { if (_falharApos != null && feitos.length >= _falharApos) throw new Error('Falha simulada no meio da aplicação (teste).'); };
  const idsNo = new Map(D.idDaChave);
  const lista = (v, f) => JSON.stringify((v || []).map(f).filter(Boolean));
  const camposNo = prop => ({ titulo: norm(prop.titulo), descricao: norm(prop.descricao), objetivos: norm(prop.objetivos), criterios: norm(prop.criterios), carga_min: prop.carga_min ?? null, ordem: prop.ordem ?? 0,
    funcoes: lista(prop.funcoes, D.funcId), competencias: lista(prop.competencias, D.compId), prerequisitos: lista(prop.prerequisitos, k => idsNo.get(k)), obrigatoria_para: lista(prop.obrigatoria_para, D.funcId) });
  for (const it of plano._interno) {
    if (!['INSERIR', 'ATUALIZAR'].includes(it.acao)) continue;
    passo();
    if (it.tipo === 'no') {
      const p = it._pkg, prop = it._prop;
      if (it.acao === 'INSERIR') {
        const paiId = p.pai ? idsNo.get(p.pai) : null;
        const escolaId = paiId ? db.prepare('SELECT escola_id FROM acad_nos WHERE id = ?').get(paiId).escola_id : D.escolaId(p.escola);
        const c = camposNo(prop);
        const id = AE._inserirNoImportado(db, { escola_id: escolaId, pai_id: paiId, nivel: p.nivel, chave_estavel: p.chave, lote_id: loteId, titulo: c.titulo, descricao: c.descricao, objetivos: c.objetivos, criterios: c.criterios, carga_min: c.carga_min, ordem: c.ordem,
          funcoes: JSON.parse(c.funcoes), competencias: JSON.parse(c.competencias), prerequisitos: JSON.parse(c.prerequisitos), obrigatoria_para: JSON.parse(c.obrigatoria_para), autor }, usuario);
        idsNo.set(p.chave, id);
        feitos.push({ tipo: 'no', id: p.chave, ref: id, acao: 'INSERIR', versao_depois: 1 });
      } else {
        const a = it._atual, c = camposNo(prop);
        db.prepare('UPDATE acad_nos SET titulo=?, descricao=?, objetivos=?, criterios=?, carga_min=?, ordem=?, funcoes=?, competencias=?, prerequisitos=?, obrigatoria_para=?, versao=versao+1, atualizado_em=? WHERE id=?')
          .run(c.titulo, c.descricao, c.objetivos, c.criterios, c.carga_min, c.ordem, c.funcoes, c.competencias, c.prerequisitos, c.obrigatoria_para, t, a.id);
        AE._versionarNo(db, a.id, 'importacao', usuario, loteId);
        feitos.push({ tipo: 'no', id: it.id, ref: a.id, acao: 'ATUALIZAR', versao_antes: a.versao, versao_depois: a.versao + 1, antes: { titulo: a.titulo, descricao: a.descricao, objetivos: a.objetivos, criterios: a.criterios, carga_min: a.carga_min, ordem: a.ordem, funcoes: a.funcoes, competencias: a.competencias, prerequisitos: a.prerequisitos, obrigatoria_para: a.obrigatoria_para } });
      }
    } else if (it.tipo === 'material') {
      const prop = it._prop;
      const v = { modulo: prop.modulo, tipo: prop.tipo, titulo: norm(prop.titulo), corpo: norm(prop.corpo), url: norm(prop.url), minutos: prop.minutos ?? null, dificuldade: prop.dificuldade ?? 1,
        competencia_id: prop.competencia ? D.compId(prop.competencia) : null, objetivos: norm(prop.objetivos), referencias: norm(prop.referencias), funcoes: lista(prop.funcoes, D.funcId),
        estrutura: prop.estrutura ? JSON.stringify(prop.estrutura) : null };
      if (it.acao === 'INSERIR') {
        const id = novoId();
        db.prepare(`INSERT INTO conteudos (id, codigo, modulo, competencia_id, titulo, tipo, corpo, url, dificuldade, funcoes, minutos, objetivos, referencias, estrutura, autor, status, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'rascunho', ?, ?)`)
          .run(id, it.id, v.modulo, v.competencia_id, v.titulo, v.tipo, v.corpo, v.url, v.dificuldade, v.funcoes, v.minutos, v.objetivos, v.referencias, v.estrutura, autor, t, t);
        db.prepare('INSERT INTO conteudo_versoes (conteudo_id, versao, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?)').run(id, 1, JSON.stringify(db.prepare('SELECT * FROM conteudos WHERE id = ?').get(id)), t, usuario?.id || null, loteId);
        it._atual = { id }; feitos.push({ tipo: 'material', id: it.id, ref: id, acao: 'INSERIR', versao_depois: 1 });
      } else {
        const a = it._atual;
        db.prepare('INSERT INTO conteudo_versoes (conteudo_id, versao, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?)').run(a.id, a.versao, JSON.stringify(a), t, usuario?.id || null, loteId);
        db.prepare('UPDATE conteudos SET modulo=?, competencia_id=?, titulo=?, tipo=?, corpo=?, url=?, dificuldade=?, funcoes=?, minutos=?, objetivos=?, referencias=?, estrutura=?, versao=versao+1, atualizado_em=? WHERE id=?')
          .run(v.modulo, v.competencia_id, v.titulo, v.tipo, v.corpo, v.url, v.dificuldade, v.funcoes, v.minutos, v.objetivos, v.referencias, v.estrutura, t, a.id);
        feitos.push({ tipo: 'material', id: it.id, ref: a.id, acao: 'ATUALIZAR', versao_antes: a.versao, versao_depois: a.versao + 1, antes: { modulo: a.modulo, competencia_id: a.competencia_id, titulo: a.titulo, tipo: a.tipo, corpo: a.corpo, url: a.url, dificuldade: a.dificuldade, funcoes: a.funcoes, minutos: a.minutos, objetivos: a.objetivos, referencias: a.referencias, estrutura: a.estrutura ?? null } });
      }
    } else if (it.tipo === 'questao') {
      const p = it._prop;
      const g = p.tipo === 'vf' ? p.gabarito === true : ['multipla', 'situacional'].includes(p.tipo) ? Number(p.gabarito) : null;
      const v = { modulo: p.banco, competencia_id: p.competencia ? D.compId(p.competencia) : null, subcompetencia: norm(p.subcompetencia), dificuldade: Number(p.dificuldade), tipo: p.tipo, enunciado: norm(p.enunciado),
        alternativas: JSON.stringify(norm(p.alternativas || [])), gabarito: JSON.stringify(g), justificativa: norm(p.justificativa), referencia: norm(p.referencia), objetivo: norm(p.objetivo), explicacoes: JSON.stringify(p.explicacoes == null ? [] : Array.isArray(p.explicacoes) ? p.explicacoes.map(x => norm(x)) : norm(p.explicacoes)) };
      if (it.acao === 'INSERIR') {
        const id = novoId();
        db.prepare(`INSERT INTO questoes (id, codigo, modulo, competencia_id, subcompetencia, dificuldade, tipo, enunciado, alternativas, gabarito, justificativa, referencia, objetivo, explicacoes, autor, status, importada_em, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'rascunho', ?,?,?)`)
          .run(id, it.id, v.modulo, v.competencia_id, v.subcompetencia, v.dificuldade, v.tipo, v.enunciado, v.alternativas, v.gabarito, v.justificativa, v.referencia, v.objetivo, v.explicacoes, autor, t, t, t);
        db.prepare('INSERT INTO questao_versoes (questao_id, versao, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?)').run(id, 1, JSON.stringify(db.prepare('SELECT * FROM questoes WHERE id = ?').get(id)), t, usuario?.id || null, loteId);
        it._atual = { id }; feitos.push({ tipo: 'questao', id: it.id, ref: id, acao: 'INSERIR', versao_depois: 1 });
      } else {
        const a = it._atual;
        db.prepare('INSERT OR IGNORE INTO questao_versoes (questao_id, versao, snapshot, quando) VALUES (?,?,?,?)').run(a.id, a.versao, JSON.stringify(a), t);
        // Academia 2.3 (S1): o pacote marca importada_em (protege contra o banco preliminar do código), NUNCA revisao_humana_em:
        // a revisão humana é registrada por pessoa, na plataforma, antes da aprovação.
        db.prepare('UPDATE questoes SET modulo=?, competencia_id=?, subcompetencia=?, dificuldade=?, tipo=?, enunciado=?, alternativas=?, gabarito=?, justificativa=?, referencia=?, objetivo=?, explicacoes=?, versao=versao+1, importada_em=?, atualizado_em=? WHERE id=?')
          .run(v.modulo, v.competencia_id, v.subcompetencia, v.dificuldade, v.tipo, v.enunciado, v.alternativas, v.gabarito, v.justificativa, v.referencia, v.objetivo, v.explicacoes, t, t, a.id);
        db.prepare('INSERT INTO questao_versoes (questao_id, versao, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?)').run(a.id, a.versao + 1, JSON.stringify(db.prepare('SELECT * FROM questoes WHERE id = ?').get(a.id)), t, usuario?.id || null, loteId);
        feitos.push({ tipo: 'questao', id: it.id, ref: a.id, acao: 'ATUALIZAR', versao_antes: a.versao, versao_depois: a.versao + 1, importada_antes: a.importada_em || null,
          antes: { modulo: a.modulo, competencia_id: a.competencia_id, subcompetencia: a.subcompetencia, dificuldade: a.dificuldade, tipo: a.tipo, enunciado: a.enunciado, alternativas: a.alternativas, gabarito: a.gabarito, justificativa: a.justificativa, referencia: a.referencia, objetivo: a.objetivo, explicacoes: a.explicacoes } });
      }
    } else if (it.tipo === 'vinculo') {
      if (it.acao === 'INSERIR') {
        const noId = idsNo.get(it._v.no), refId = it._dono._atual.id, id = novoId();
        const ordem = it._v.ordem ?? ((db.prepare('SELECT MAX(ordem) m FROM acad_materiais WHERE no_id = ?').get(noId).m || 0) + 1);
        db.prepare('INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?,?,?,?,?)').run(id, noId, it._tipoRef, refId, ordem, t);
        feitos.push({ tipo: 'vinculo', id: it.id, ref: id, acao: 'INSERIR' });
      } else {
        const a = it._atual;
        db.prepare('UPDATE acad_materiais SET ordem = ? WHERE id = ?').run(it._v.ordem, a.id);
        feitos.push({ tipo: 'vinculo', id: it.id, ref: a.id, acao: 'ATUALIZAR', antes: { ordem: a.ordem } });
      }
    } else if (it.tipo === 'arquivar') {
      const a = it._atual;
      if (it.alvo === 'vinculo') { db.prepare('DELETE FROM acad_materiais WHERE id = ?').run(a.id); feitos.push({ tipo: 'arquivar', alvo: 'vinculo', id: it.id, ref: a.id, acao: 'ATUALIZAR', antes: { no_id: a.no_id, tipo: a.tipo, ref_id: a.ref_id, ordem: a.ordem } }); continue; }
      if (it.alvo === 'no') { db.prepare("UPDATE acad_nos SET status = 'arquivado', versao = versao + 1, atualizado_em = ? WHERE id = ?").run(t, a.id); AE._versionarNo(db, a.id, 'status:arquivado', usuario, loteId); }
      if (it.alvo === 'material') { db.prepare('INSERT INTO conteudo_versoes (conteudo_id, versao, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?)').run(a.id, a.versao, JSON.stringify(a), t, usuario?.id || null, loteId); db.prepare("UPDATE conteudos SET status = 'arquivado', versao = versao + 1, atualizado_em = ? WHERE id = ?").run(t, a.id); }
      if (it.alvo === 'questao') { db.prepare("UPDATE questoes SET status = 'arquivado', versao = versao + 1, atualizado_em = ? WHERE id = ?").run(t, a.id); db.prepare('INSERT INTO questao_versoes (questao_id, versao, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?)').run(a.id, a.versao + 1, JSON.stringify(db.prepare('SELECT * FROM questoes WHERE id = ?').get(a.id)), t, usuario?.id || null, loteId); }
      feitos.push({ tipo: 'arquivar', alvo: it.alvo, id: it.id, ref: a.id, acao: 'ATUALIZAR', versao_antes: a.versao, versao_depois: a.versao + 1, antes: { status: a.status } });
    }
  }
  return feitos;
}

function conferirAplicavel(plano, { hash_plano, aceitar_bloqueios }) {
  if (!plano.valido) throw erro(422, 'Pacote inválido.', { erros: plano.erros });
  if (!hash_plano) throw erro(400, 'Informe o hash do plano aprovado (gere o plano, confira e aprove).');
  if (hash_plano !== plano.hash_plano) throw erro(409, 'A base ou o pacote mudou desde o plano aprovado. Gere e confira um novo plano.', { hash_atual: plano.hash_plano });
  if (plano.conflitosPendentes.length) throw erro(409, `Há ${plano.conflitosPendentes.length} conflito(s) sem resolução explícita. Resolva cada um como "manter_atual" (não aplicar) ou corrija o pacote.`, { conflitos: plano.conflitosPendentes.slice(0, 100) });
  if (plano.bloqueados && aceitar_bloqueios !== true) throw erro(409, `Há ${plano.bloqueados} item(ns) bloqueado(s) (portões ou matriz). Para aplicar o restante, confirme explicitamente que os bloqueados NÃO serão aplicados.`);
}

// Simulação (dry-run): executa a aplicação inteira dentro de uma transação e DESFAZ tudo. Sem backup, sem lote, sem auditoria.
const SIMULACAO = Symbol('simulacao');
function simular(db, pacote, { resolucoes = {}, usuario } = {}) {
  const plano = planejar(db, pacote, { resolucoes });
  if (!plano.valido) return { simulado: false, ...semInterno(plano) };
  const antes = contarTabelas(db);
  let durante = null, feitos = [];
  try {
    transacao(db, () => { feitos = aplicarItens(db, plano, { usuario, loteId: 'SIMULACAO' }); durante = contarTabelas(db); throw SIMULACAO; });
  } catch (e) { if (e !== SIMULACAO) return { simulado: false, falha: e.message, ...semInterno(plano) }; }
  const depois = contarTabelas(db);
  return { simulado: true, gravado: false, tabelas: { antes, simulacao: durante, depois }, inalterado: canon(antes) === canon(depois), aplicariam: feitos.length, ...semInterno(plano) };
}

function aplicar(db, pacote, { hash_plano, resolucoes = {}, aceitar_bloqueios = false, usuario, dirDados, ambiente, _falharApos = null } = {}) {
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração aplica pacotes pedagógicos.');
  let plano = planejar(db, pacote, { resolucoes });
  conferirAplicavel(plano, { hash_plano, aceitar_bloqueios });
  if (!plano.aplicaveis) return { aplicado: false, nadaAFazer: true, mensagem: 'Nada a aplicar: a base já corresponde ao pacote (idempotência).', hash_plano: plano.hash_plano, total: plano.total };
  // Backup cifrado obrigatório ANTES de qualquer gravação (a falha impede a aplicação).
  let backup;
  try { backup = require('./backup').criar(db, { dirDados, motivo: 'antes_importacao', ambiente, aplicarRetencao: false }); }
  catch (e) { throw erro(409, `Aplicação recusada: não foi possível criar o backup prévio obrigatório (${e.message}).`); }
  const loteId = novoId(), t = agora();
  const r = transacao(db, () => {
    // Dentro do bloqueio exclusivo: confere de novo se a base ainda corresponde ao plano aprovado (edição concorrente).
    plano = planejar(db, pacote, { resolucoes });
    conferirAplicavel(plano, { hash_plano, aceitar_bloqueios });
    const feitos = aplicarItens(db, plano, { usuario, loteId, _falharApos });
    const naoAplicados = plano.itens.filter(i => ['CONFLITO', 'BLOQUEAR'].includes(i.acao)).map(i => ({ tipo: i.tipo, id: i.id, acao: i.acao, resolucao: i.resolucao || null, motivos: i.motivos }));
    db.prepare(`INSERT INTO acad_importacoes (id, tipo, formato, pacote_id, pacote_versao, hash_pacote, hash_plano, contagens, itens, nao_aplicados, backup, usuario_id, usuario_nome, criado_em)
      VALUES (?, 'aplicacao', ?,?,?,?,?,?,?,?,?,?,?,?)`).run(loteId, FORMATO, pacote.pacote?.id || null, pacote.pacote?.versao || null, plano.hash_pacote, plano.hash_plano,
      JSON.stringify(plano.contagens), JSON.stringify(feitos), JSON.stringify(naoAplicados), backup.arquivo, usuario?.id || null, usuario?.nome || null, t);
    return { aplicado: true, lote: loteId, backup: backup.arquivo, itensAplicados: feitos.length, naoAplicados: naoAplicados.length, contagens: plano.contagens, total: plano.total, hash_plano: plano.hash_plano };
  });
  return r;
}

// ---------- Reversão compensatória (nada é apagado; histórico e provas intactos) ----------
function reverter(db, loteId, { usuario, dirDados, ambiente } = {}) {
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração reverte lotes.');
  const lote = db.prepare('SELECT * FROM acad_importacoes WHERE id = ?').get(loteId);
  if (!lote) throw erro(404, 'Lote não encontrado.');
  if (lote.tipo !== 'aplicacao') throw erro(409, 'Somente lotes de aplicação podem ser revertidos.');
  if (lote.revertido_em) throw erro(409, 'Este lote já foi revertido.');
  const itens = JSON.parse(lote.itens);
  const tabela = { no: 'acad_nos', material: 'conteudos', questao: 'questoes' };
  const conferir = () => {
    const divergentes = [];
    for (const it of itens) {
      const tipo = it.tipo === 'arquivar' ? it.alvo : it.tipo;
      if (tipo === 'vinculo') {
        if (it.tipo === 'vinculo' && it.acao === 'INSERIR' && !db.prepare('SELECT 1 FROM acad_materiais WHERE id = ?').get(it.ref)) divergentes.push(`${it.tipo}:${it.id} (vínculo já removido)`);
        continue;
      }
      const v = db.prepare(`SELECT versao FROM ${tabela[tipo]} WHERE id = ?`).get(it.ref)?.versao;
      if (v !== it.versao_depois) divergentes.push(`${tipo}:${it.id} (versão atual ${v}, aplicada ${it.versao_depois})`);
    }
    if (divergentes.length) throw erro(409, `Reversão recusada: ${divergentes.length} item(ns) foram alterados depois do lote. Reverta manualmente pela plataforma (decisão humana).`, { divergentes: divergentes.slice(0, 100) });
  };
  conferir();
  let backup;
  try { backup = require('./backup').criar(db, { dirDados, motivo: 'antes_importacao', ambiente, aplicarRetencao: false }); }
  catch (e) { throw erro(409, `Reversão recusada: não foi possível criar o backup prévio obrigatório (${e.message}).`); }
  const novo = novoId(), t = agora(), AE = require('./academia_estrutura'), feitos = [];
  return transacao(db, () => {
    conferir();
    for (const it of [...itens].reverse()) {
      const tipo = it.tipo === 'arquivar' ? it.alvo : it.tipo;
      if (it.tipo === 'vinculo') {
        if (it.acao === 'INSERIR') { db.prepare('DELETE FROM acad_materiais WHERE id = ?').run(it.ref); feitos.push({ ...it, acao: 'REMOVIDO' }); }
        else { db.prepare('UPDATE acad_materiais SET ordem = ? WHERE id = ?').run(it.antes.ordem, it.ref); feitos.push({ ...it, acao: 'ORDEM_RESTAURADA' }); }
        continue;
      }
      if (it.tipo === 'arquivar' && tipo === 'vinculo') {
        db.prepare('INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?,?,?,?,?)').run(novoId(), it.antes.no_id, it.antes.tipo, it.antes.ref_id, it.antes.ordem, t);
        feitos.push({ ...it, acao: 'VINCULO_RESTAURADO' }); continue;
      }
      const atual = db.prepare(`SELECT * FROM ${tabela[tipo]} WHERE id = ?`).get(it.ref);
      if (it.acao === 'INSERIR') {
        // Inserido pelo lote → arquivado (não apagado).
        if (tipo === 'no') { db.prepare("UPDATE acad_nos SET status = 'arquivado', versao = versao + 1, atualizado_em = ? WHERE id = ?").run(t, it.ref); AE._versionarNo(db, it.ref, 'reversao:arquivado', usuario, novo); }
        if (tipo === 'material') { db.prepare('INSERT INTO conteudo_versoes (conteudo_id, versao, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?)').run(atual.id, atual.versao, JSON.stringify(atual), t, usuario?.id || null, novo); db.prepare("UPDATE conteudos SET status = 'arquivado', versao = versao + 1, atualizado_em = ? WHERE id = ?").run(t, it.ref); }
        if (tipo === 'questao') { db.prepare("UPDATE questoes SET status = 'arquivado', versao = versao + 1, atualizado_em = ? WHERE id = ?").run(t, it.ref); db.prepare('INSERT INTO questao_versoes (questao_id, versao, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?)').run(it.ref, atual.versao + 1, JSON.stringify(db.prepare('SELECT * FROM questoes WHERE id = ?').get(it.ref)), t, usuario?.id || null, novo); }
        feitos.push({ tipo, id: it.id, ref: it.ref, acao: 'ARQUIVADO', versao_depois: atual.versao + 1 });
        continue;
      }
      // Atualizado (ou arquivado) pelo lote → nova versão com o conteúdo/situação anterior.
      const sets = Object.keys(it.antes), vals = sets.map(k => it.antes[k]);
      if (tipo === 'material') db.prepare('INSERT INTO conteudo_versoes (conteudo_id, versao, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?)').run(atual.id, atual.versao, JSON.stringify(atual), t, usuario?.id || null, novo);
      // Lotes 2.3+: restaura importada_em; lotes anteriores (2.2 e antes) gravaram revisao_humana_antes.
      const legado = 'revisao_humana_antes' in it;
      const extra = tipo === 'questao' && it.tipo !== 'arquivar' ? (legado ? ', revisao_humana_em = ?' : ', importada_em = ?') : '';
      const extraV = tipo === 'questao' && it.tipo !== 'arquivar' ? [legado ? it.revisao_humana_antes : it.importada_antes] : [];
      db.prepare(`UPDATE ${tabela[tipo]} SET ${sets.map(k => `${k} = ?`).join(', ')}${extra}, versao = versao + 1, atualizado_em = ? WHERE id = ?`).run(...vals, ...extraV, t, it.ref);
      if (tipo === 'no') AE._versionarNo(db, it.ref, 'reversao', usuario, novo);
      if (tipo === 'questao') db.prepare('INSERT INTO questao_versoes (questao_id, versao, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?)').run(it.ref, atual.versao + 1, JSON.stringify(db.prepare('SELECT * FROM questoes WHERE id = ?').get(it.ref)), t, usuario?.id || null, novo);
      feitos.push({ tipo, id: it.id, ref: it.ref, acao: 'RESTAURADO', versao_depois: atual.versao + 1 });
    }
    db.prepare(`INSERT INTO acad_importacoes (id, tipo, formato, pacote_id, pacote_versao, hash_pacote, hash_plano, contagens, itens, nao_aplicados, backup, usuario_id, usuario_nome, criado_em, reverte_id)
      VALUES (?, 'reversao', ?,?,?,?,?,?,?, '[]', ?,?,?,?,?)`).run(novo, lote.formato, lote.pacote_id, lote.pacote_versao, lote.hash_pacote, lote.hash_plano, JSON.stringify({ revertidos: feitos.length }), JSON.stringify(feitos), backup.arquivo, usuario?.id || null, usuario?.nome || null, t, lote.id);
    db.prepare('UPDATE acad_importacoes SET revertido_por = ?, revertido_em = ? WHERE id = ?').run(novo, t, lote.id);
    return { revertido: true, lote: lote.id, reversao: novo, itens: feitos.length, backup: backup.arquivo };
  });
}

// ---------- Lotes e liberações ----------
function lotes(db) {
  return db.prepare('SELECT id, tipo, formato, pacote_id, pacote_versao, hash_pacote, hash_plano, contagens, backup, usuario_nome, criado_em, reverte_id, revertido_por, revertido_em, json_array_length(itens) AS itens FROM acad_importacoes ORDER BY criado_em DESC').all()
    .map(l => ({ ...l, contagens: json(l.contagens, {}) }));
}
function lote(db, id) {
  const l = db.prepare('SELECT * FROM acad_importacoes WHERE id = ?').get(id);
  if (!l) throw erro(404, 'Lote não encontrado.');
  return { ...l, contagens: json(l.contagens, {}), itens: json(l.itens, []), nao_aplicados: json(l.nao_aplicados, []) };
}
function registrarLiberacao(db, d, usuario) {
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração registra liberações de portão.');
  const e = [];
  if (!['no', 'material', 'questao'].includes(d.item_tipo)) e.push('Tipo de item inválido.');
  if (!PORTOES.includes(d.portao)) e.push('Portão inválido.');
  if (!(typeof d.identificador === 'string' && d.identificador.trim())) e.push('Identificador (chave ou código) obrigatório.');
  if (!/^[a-f0-9]{64}$/.test(d.hash_conteudo || '')) e.push('Hash do conteúdo inválido (copie do plano).');
  if (!(typeof d.justificativa === 'string' && d.justificativa.trim().length >= 10)) e.push('Justificativa obrigatória (mínimo 10 caracteres): quem validou e com base em quê.');
  if (e.length) throw erro(422, 'Liberação inválida.', { erros: e });
  const id = novoId();
  db.prepare('INSERT INTO acad_liberacoes (id, item_tipo, identificador, portao, hash_conteudo, justificativa, liberado_por, liberado_por_id, criado_em) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, d.item_tipo, d.identificador.trim(), d.portao, d.hash_conteudo, d.justificativa.trim(), usuario?.nome || null, usuario?.id || null, agora());
  return { id };
}
const liberacoes = db => db.prepare('SELECT * FROM acad_liberacoes ORDER BY criado_em DESC').all();

// ---------- Liberação administrativa EM LOTE (RR4) ----------
// Só para importação (não aprova nem publica), só do portão "editorial", sempre a partir do plano do pacote enviado:
// pré-visualização por escola, curso, tipo e portão → seleção explícita (lista com o hash de cada item) → justificativa → confirmação.
// Cada item recebe a sua própria liberação, presa ao hash exato: se o conteúdo mudar, a liberação deixa de valer.
// Portões jurídico, institucional e de especialista NUNCA entram em lote (liberação individual, item a item).
const PORTOES_LOTE = ['editorial'];
const LIMITE_LOTE = 100;
const escolaDaChave = c => String(c || '').split('/')[0] || null;
const cursoDaChave = c => { const seg = String(c || '').split('/'), i = seg.findIndex(x => x.startsWith('curso:')); return i < 0 ? null : seg.slice(0, i + 1).join('/'); };
function contextoItem(db, pacote, it) {
  const chaves = new Set();
  if (it.tipo === 'no') chaves.add(it.id);
  else {
    const lista = it.tipo === 'material' ? pacote.materiais || [] : pacote.questoes || [];
    const pk = lista.find(x => x.codigo === it.id) || {};
    for (const v of pk.vinculos || []) if (v?.no) chaves.add(v.no);
    const tabela = it.tipo === 'material' ? 'conteudos' : 'questoes', atual = db.prepare(`SELECT id FROM ${tabela} WHERE codigo = ?`).get(it.id);
    if (atual) for (const r of db.prepare('SELECT n.chave FROM acad_materiais m JOIN acad_nos n ON n.id = m.no_id WHERE m.ref_id = ?').all(atual.id)) if (r.chave) chaves.add(r.chave);
  }
  return { escolas: [...new Set([...chaves].map(escolaDaChave).filter(Boolean))], cursos: [...new Set([...chaves].map(cursoDaChave).filter(Boolean))] };
}
function validarFiltrosLote(f = {}) {
  const e = [];
  if (!f || typeof f !== 'object') return ['Filtros obrigatórios.'];
  if (!(typeof f.escola === 'string' && f.escola.trim())) e.push('Escolha a escola (a liberação em lote nunca abrange a Academia inteira).');
  if (f.portao != null && !PORTOES_LOTE.includes(f.portao)) e.push(`O portão "${f.portao}" não pode ser liberado em lote: jurídico, institucional e de especialista exigem liberação individual, item a item.`);
  if (f.tipo != null && !['no', 'material', 'questao'].includes(f.tipo)) e.push('Tipo inválido (no, material ou questao).');
  if (f.curso != null && typeof f.curso !== 'string') e.push('Curso inválido (use a chave do curso).');
  return e;
}
function previaLiberacaoLote(db, pacote, filtros = {}) {
  const ef = validarFiltrosLote(filtros);
  if (ef.length) throw erro(422, 'Filtros inválidos para a liberação em lote.', { erros: ef });
  const plano = planejar(db, pacote);
  if (!plano.valido) throw erro(422, 'Pacote inválido.', { erros: plano.erros });
  const candidatos = [], fora = { portao_nao_editorial: 0, outra_escola_ou_curso: 0, outro_tipo: 0, ja_liberado: 0 };
  for (const it of plano._interno) {
    if (!['no', 'material', 'questao'].includes(it.tipo)) continue;
    if (it.liberacao === 'registrada') { fora.ja_liberado++; continue; }
    if (it.acao !== 'BLOQUEAR' || !it.portao_pendente) continue;
    if (!PORTOES_LOTE.includes(it.portao)) { fora.portao_nao_editorial++; continue; }
    if (filtros.tipo && it.tipo !== filtros.tipo) { fora.outro_tipo++; continue; }
    const ctx = contextoItem(db, pacote, it);
    if (!ctx.escolas.includes(filtros.escola) || (filtros.curso && !ctx.cursos.includes(filtros.curso))) { fora.outra_escola_ou_curso++; continue; }
    const titulo = it._prop?.titulo || it._prop?.enunciado || null;
    candidatos.push({ tipo: it.tipo, id: it.id, portao: it.portao, hash: it.hash_proposto, titulo: titulo ? String(titulo).slice(0, 160) : null, escolas: ctx.escolas, cursos: ctx.cursos, _it: it });
  }
  // Dependência (transitiva): o item só poderá ser aplicado quando o item superior (ou a aula vinculada) também puder.
  const cand = new Set(candidatos.map(c => `${c.tipo}:${c.id}`)), existe = ch => !!db.prepare('SELECT 1 FROM acad_nos WHERE chave = ?').get(ch);
  const acaoNo = new Map(plano._interno.filter(i => i.tipo === 'no').map(i => [i.id, i]));
  const memo = new Map();
  const noBloqueado = ch => {
    if (memo.has(ch)) return memo.get(ch);
    memo.set(ch, false);
    let r = false;
    if (!existe(ch)) { const n = acaoNo.get(ch); r = !n || (!['INSERIR', 'IGNORAR'].includes(n.acao) && !cand.has(`no:${ch}`)) || (n._pkg?.pai ? noBloqueado(n._pkg.pai) : false); }
    memo.set(ch, r); return r;
  };
  for (const c of candidatos) {
    const it = c._it; delete c._it;
    if (c.tipo === 'no') c.depende_de_bloqueado = !!(it._pkg?.pai && noBloqueado(it._pkg.pai));
    else { const lista = c.tipo === 'material' ? pacote.materiais || [] : pacote.questoes || []; const pk = lista.find(x => x.codigo === c.id) || {}; c.depende_de_bloqueado = (pk.vinculos || []).some(v => v?.no && noBloqueado(v.no)); }
  }
  return { finalidade: 'importacao', pacote: { id: pacote.pacote?.id || null, versao: pacote.pacote?.versao || null, hash: plano.hash_pacote }, filtros, candidatos, fora, limite: LIMITE_LOTE,
    observacao: 'Liberação para IMPORTAÇÃO somente: os itens continuam em rascunho; a aprovação pedagógica e a publicação são atos separados da administração.' };
}
function liberarLote(db, d = {}, usuario) {
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração registra liberações de portão.');
  if (d.confirmar !== true) throw erro(400, 'Confirme explicitamente a liberação em lote.');
  const e = validarFiltrosLote(d.filtros);
  if (!(typeof d.justificativa === 'string' && d.justificativa.trim().length >= 20)) e.push('Justificativa obrigatória (mínimo 20 caracteres): quem revisou, com base em quê e o alcance.');
  if (!Array.isArray(d.itens) || !d.itens.length) e.push('Selecione explicitamente os itens (lista da pré-visualização).');
  else if (d.itens.length > LIMITE_LOTE) e.push(`No máximo ${LIMITE_LOTE} itens por lote.`);
  else if (d.itens.some(x => !x || !['no', 'material', 'questao'].includes(x.tipo) || typeof x.id !== 'string' || !/^[a-f0-9]{64}$/.test(x.hash || ''))) e.push('Cada item selecionado precisa de tipo, identificador e hash (copie da pré-visualização).');
  if (e.length) throw erro(422, 'Liberação em lote inválida.', { erros: e });
  return transacao(db, () => {
    const prev = previaLiberacaoLote(db, d.pacote, d.filtros); // recalculada AGORA: conteúdo alterado depois da pré-visualização é recusado
    const cand = new Map(prev.candidatos.map(c => [`${c.tipo}:${c.id}`, c]));
    const vistos = new Set(), recusados = [];
    for (const x of d.itens) {
      const k = `${x.tipo}:${x.id}`, c = cand.get(k);
      if (vistos.has(k)) { recusados.push(`${k}: repetido na seleção.`); continue; }
      vistos.add(k);
      if (!c) recusados.push(`${k}: fora da pré-visualização (já liberado, outro portão, fora dos filtros ou não bloqueado).`);
      else if (c.hash !== x.hash) recusados.push(`${k}: o conteúdo mudou desde a pré-visualização (hash diferente).`);
    }
    if (recusados.length) throw erro(409, 'A seleção não corresponde à pré-visualização atual. Gere uma nova pré-visualização.', { erros: recusados });
    const id = novoId(), t = agora(), just = d.justificativa.trim();
    db.prepare('INSERT INTO acad_liberacao_lotes (id, finalidade, pacote_id, pacote_versao, hash_pacote, filtros, quantidade, justificativa, liberado_por, liberado_por_id, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, 'importacao', prev.pacote.id, prev.pacote.versao, prev.pacote.hash, JSON.stringify(d.filtros), d.itens.length, just, usuario?.nome || null, usuario?.id || null, t);
    const ins = db.prepare('INSERT INTO acad_liberacoes (id, item_tipo, identificador, portao, hash_conteudo, justificativa, liberado_por, liberado_por_id, criado_em, lote_id, finalidade) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
    for (const x of d.itens) { const c = cand.get(`${x.tipo}:${x.id}`); ins.run(novoId(), c.tipo, c.id, c.portao, c.hash, just, usuario?.nome || null, usuario?.id || null, t, id, 'importacao'); }
    return { lote_id: id, quantidade: d.itens.length, finalidade: 'importacao', pacote: prev.pacote };
  });
}
const lotesLiberacao = db => db.prepare('SELECT * FROM acad_liberacao_lotes ORDER BY criado_em DESC').all().map(l => ({ ...l, filtros: json(l.filtros, {}) }));
function loteLiberacao(db, id) {
  const l = db.prepare('SELECT * FROM acad_liberacao_lotes WHERE id = ?').get(id);
  if (!l) throw erro(404, 'Lote de liberação não encontrado.');
  return { ...l, filtros: json(l.filtros, {}), itens: db.prepare('SELECT item_tipo, identificador, portao, hash_conteudo, criado_em FROM acad_liberacoes WHERE lote_id = ? ORDER BY item_tipo, identificador').all(id) };
}

// ---------- D-A7: gabaritos são restritos à administração ----------
// A gerência consulta plano, simulação e lotes, mas nunca vê gabarito, justificativa do gabarito nem explicações das alternativas.
const CAMPOS_GABARITO = ['gabarito', 'justificativa', 'explicacoes'];
function semGabaritos(obj) {
  const limpar = o => { if (!o || typeof o !== 'object') return o; const c = { ...o }; for (const k of CAMPOS_GABARITO) if (k in c) c[k] = '[restrito à administração]'; return c; };
  const item = it => {
    if (!it || typeof it !== 'object') return it;
    const ehQuestao = it.tipo === 'questao';
    const r = { ...it };
    if (ehQuestao && Array.isArray(r.diff)) r.diff = r.diff.map(x => CAMPOS_GABARITO.includes(x.campo) ? { campo: x.campo, restrito: true } : x);
    if (ehQuestao && r.tres_vias) r.tres_vias = { base: limpar(r.tres_vias.base), local: limpar(r.tres_vias.local), pacote: limpar(r.tres_vias.pacote) };
    if (ehQuestao && r.antes) r.antes = limpar(r.antes);
    return r;
  };
  if (!obj || typeof obj !== 'object') return obj;
  const r = { ...obj };
  for (const k of ['itens', 'nao_aplicados', 'feitos']) if (Array.isArray(r[k])) r[k] = r[k].map(item);
  return r;
}

// Exemplo mínimo (sintético) do formato — material de referência para quem prepara pacotes.
function modelo() {
  return { formato: FORMATO, pacote: { id: 'EXEMPLO-SINTETICO', versao: '1.0.0', gerado_em: '2026-12-07', autor: '[autor do pacote]', descricao: '[descrição]' },
    nos: [{ chave: 'atendimento/trilha:exemplo-sintetico', pai: null, escola: 'atendimento', nivel: 'trilha', versao_base: null, titulo: 'Exemplo sintético', descricao: '[texto]', ordem: 99, portao: null }],
    materiais: [{ codigo: 'MAT-AT-EX01', versao_base: null, tipo: 'texto', titulo: '[Título do material]', corpo: '[Texto]', minutos: 10, vinculos: [], portao: 'editorial' }],
    questoes: [], matriz: [], arquivar: [] };
}

module.exports = { FORMATO, PORTOES, ACOES, CAMPOS, CONTEUDO, PROIBIDOS, norm, canon, hashConteudo, validarEsquema, exportar, planejar: (db, p, o) => semInterno(planejar(db, p, o)), _planejar: planejar,
  simular, aplicar, reverter, lotes, lote, registrarLiberacao, liberacoes, modelo, contarTabelas, previaLiberacaoLote, liberarLote, lotesLiberacao, loteLiberacao, semGabaritos, LIMITE_LOTE, PORTOES_LOTE, termosInstitucionais, termosConfig, detectarTermos, definirTermos, definirTermosAdicionais, TERMOS_PADRAO, TERMOS_ADICIONAIS_PADRAO, CATEGORIAS_TERMOS };
