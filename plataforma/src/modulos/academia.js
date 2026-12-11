'use strict';
// Mundial Academia: banco de questões e biblioteca com versionamento, revisão, aprovação e arquivamento.
const { agora, novoId, json, transacao } = require('../db');
const { erro } = require('../http');

const MODULOS = {
  atendimento: 'Excelência no atendimento presencial', cultura: 'Nossa história e cultura empresarial', etica: 'Ética e procedimentos internos',
  vendas: 'Atendimento consultivo, vendas e negociação', tecnico: 'Conhecimentos técnicos por segmento', erp: 'ERP e processos operacionais',
  posvenda: 'Pós-venda e assistência técnica', lideranca: 'Liderança e mentoria',
};
const STATUS = ['rascunho', 'revisao', 'aprovado', 'arquivado'];
// Tipos de material (BETA 0.6: + exemplo prático, checklist prático, referência; "foto" = imagem).
const TIPOS_CONTEUDO = ['texto', 'pdf', 'video', 'foto', 'link', 'manual', 'catalogo', 'procedimento', 'estudo_caso', 'exercicio', 'presencial', 'exemplo', 'checklist', 'referencia'];
const TIPOS_ROTULO = { texto: 'Texto', pdf: 'PDF', video: 'Vídeo', foto: 'Imagem', link: 'Link', manual: 'Manual', catalogo: 'Catálogo', procedimento: 'Procedimento', estudo_caso: 'Estudo de caso',
  exercicio: 'Exercício', presencial: 'Atividade presencial', exemplo: 'Exemplo prático', checklist: 'Checklist prático', referencia: 'Referência' };
const TRANSICOES = { rascunho: ['revisao', 'arquivado'], revisao: ['rascunho', 'aprovado', 'arquivado'], aprovado: ['arquivado', 'revisao'], arquivado: ['rascunho'] };

function validarQuestao(q) {
  const e = [];
  if (!MODULOS[q.modulo]) e.push('Módulo inválido.');
  if (!String(q.enunciado || '').trim()) e.push('Enunciado obrigatório.');
  if (![1, 2, 3].includes(Number(q.dificuldade))) e.push('Dificuldade deve ser 1, 2 ou 3.');
  const alts = q.alternativas || [];
  if (['multipla', 'situacional'].includes(q.tipo)) {
    if (!Array.isArray(alts) || alts.length < 3 || alts.some(a => !String(a).trim())) e.push('Informe pelo menos 3 alternativas preenchidas.');
    if (!Number.isInteger(q.gabarito) || q.gabarito < 0 || q.gabarito >= alts.length) e.push('Gabarito deve indicar uma das alternativas.');
    if (new Set(alts.map(a => String(a).trim().toLowerCase())).size !== alts.length) e.push('Há alternativas repetidas.');
  } else if (q.tipo === 'vf') { if (typeof q.gabarito !== 'boolean') e.push('Gabarito de verdadeiro/falso deve ser verdadeiro ou falso.'); }
  else if (q.tipo === 'associacao') { if (!Array.isArray(alts) || alts.length < 3 || alts.some(a => !a?.esquerda || !a?.direita)) e.push('Associação precisa de pelo menos 3 pares completos.'); }
  else if (!['aberta', 'pratica'].includes(q.tipo)) e.push('Tipo de questão inválido.');
  if (['multipla', 'situacional', 'vf'].includes(q.tipo) && !String(q.justificativa || '').trim()) e.push('Toda questão objetiva precisa de justificativa da resposta.');
  return e;
}

function proximoCodigo(db, modulo) {
  const pref = { atendimento: 'AT', cultura: 'CU', etica: 'ET', vendas: 'VE', tecnico: 'TE', erp: 'ER', posvenda: 'PV', lideranca: 'LI', autoconhecimento: 'AU' }[modulo] || 'QQ';
  const ult = db.prepare("SELECT codigo FROM questoes WHERE codigo LIKE ? ORDER BY codigo DESC LIMIT 1").get(pref + '-%');
  return `${pref}-${String((ult ? parseInt(ult.codigo.slice(3), 10) : 0) + 1).padStart(4, '0')}`;
}

function salvarQuestao(db, dados, usuario) {
  const q = { ...dados, dificuldade: Number(dados.dificuldade), gabarito: dados.tipo === 'vf' ? dados.gabarito === true || dados.gabarito === 'true' : ['multipla', 'situacional'].includes(dados.tipo) ? Number(dados.gabarito) : dados.tipo === 'associacao' ? null : null };
  const e = validarQuestao(q);
  if (e.length) throw erro(422, 'Questão inválida.', { erros: e });
  const t = agora();
  return transacao(db, () => {
    if (q.id) {
      const atual = db.prepare('SELECT * FROM questoes WHERE id = ?').get(q.id);
      if (!atual) throw erro(404, 'Questão não encontrada.');
      // Provas já aplicadas guardam o snapshot da versão antiga; a edição gera nova versão e, se aprovada, volta para revisão.
      const novaVersao = atual.versao + 1;
      // Edição humana (Academia 1.3, R4): marca revisao_humana_em — o banco preliminar do código não sobrescreve mais esta questão.
      db.prepare(`UPDATE questoes SET modulo=?, competencia_id=?, subcompetencia=?, dificuldade=?, tipo=?, enunciado=?, alternativas=?, gabarito=?, justificativa=?, referencia=?, versao=?, status=?, revisao_humana_em=?, revisao_humana_por=?, atualizado_em=? WHERE id=?`)
        .run(q.modulo, q.competencia_id || null, q.subcompetencia || null, q.dificuldade, q.tipo, q.enunciado, JSON.stringify(q.alternativas || []), JSON.stringify(q.gabarito), q.justificativa || null, q.referencia || null, novaVersao, atual.status === 'aprovado' ? 'revisao' : atual.status, t, usuario?.nome || null, t, q.id);
      versionar(db, q.id, usuario);
      return { id: q.id, versao: novaVersao, voltouParaRevisao: atual.status === 'aprovado' };
    }
    const id = novoId();
    // Código informado e já existente: conflito explícito (antes: erro genérico de UNIQUE). O código nunca é reaproveitado.
    if (dados.codigo && db.prepare('SELECT 1 FROM questoes WHERE codigo = ?').get(dados.codigo)) throw erro(409, `Já existe uma questão com o código ${dados.codigo}. Edite a existente ou use outro código.`);
    db.prepare(`INSERT INTO questoes (id, codigo, modulo, competencia_id, subcompetencia, dificuldade, tipo, enunciado, alternativas, gabarito, justificativa, referencia, autor, status, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'rascunho',?,?)`)
      .run(id, dados.codigo || proximoCodigo(db, q.modulo), q.modulo, q.competencia_id || null, q.subcompetencia || null, q.dificuldade, q.tipo, q.enunciado, JSON.stringify(q.alternativas || []), JSON.stringify(q.gabarito), q.justificativa || null, q.referencia || null, dados.autor || usuario?.nome || 'Sistema', t, t);
    versionar(db, id, usuario);
    return { id, versao: 1 };
  });
}
function versionar(db, id, usuario) {
  const q = db.prepare('SELECT * FROM questoes WHERE id = ?').get(id);
  db.prepare('INSERT OR IGNORE INTO questao_versoes (questao_id, versao, snapshot, quando, usuario_id) VALUES (?,?,?,?,?)').run(id, q.versao, JSON.stringify(q), agora(), usuario?.id || null);
}

function mudarStatus(db, tabela, id, novo, usuario) {
  if (!['questoes', 'conteudos'].includes(tabela)) throw erro(400, 'Tabela inválida.');
  const item = db.prepare(`SELECT * FROM ${tabela} WHERE id = ?`).get(id);
  if (!item) throw erro(404, 'Item não encontrado.');
  if (!STATUS.includes(novo) || !TRANSICOES[item.status].includes(novo)) throw erro(409, `Não é possível passar de "${item.status}" para "${novo}".`);
  if (novo === 'aprovado' && usuario.papel !== 'admin') throw erro(403, 'Somente a administração aprova conteúdos e questões.');
  // Academia 2.3 (S1): questão que veio de pacote só é aprovada depois de uma revisão humana registrada APÓS a importação.
  if (tabela === 'questoes' && novo === 'aprovado' && item.importada_em && !(item.revisao_humana_em && item.revisao_humana_em >= item.importada_em))
    throw erro(409, 'Esta questão veio de um pacote de importação: registre a revisão humana (quem leu e conferiu) antes de aprovar.');
  db.prepare(`UPDATE ${tabela} SET status = ?, revisor = CASE WHEN ? = 'aprovado' THEN ? ELSE revisor END, atualizado_em = ? WHERE id = ?`).run(novo, novo, usuario.nome, agora(), id);
  if (tabela === 'conteudos' && novo === 'aprovado') db.prepare('UPDATE conteudos SET aprovado_em = ? WHERE id = ?').run(agora(), id);
  return { id, status: novo };
}

function salvarConteudo(db, dados, usuario) {
  const TIPOS = TIPOS_CONTEUDO;
  const e = [];
  if (!MODULOS[dados.modulo]) e.push('Módulo inválido.');
  if (!String(dados.titulo || '').trim()) e.push('Título obrigatório.');
  if (!TIPOS.includes(dados.tipo)) e.push('Tipo de conteúdo inválido.');
  if (dados.url && !/^https:\/\//i.test(dados.url)) e.push('Links precisam usar https://.');
  if (dados.arquivo_id && !db.prepare('SELECT 1 FROM acad_arquivos WHERE id = ?').get(dados.arquivo_id)) e.push('Arquivo não encontrado.');
  if (dados.minutos != null && dados.minutos !== '' && !(Number.isInteger(Number(dados.minutos)) && Number(dados.minutos) > 0 && Number(dados.minutos) <= 6000)) e.push('Carga horária em minutos inteiros (1 a 6000).');
  if (e.length) throw erro(422, 'Conteúdo inválido.', { erros: e });
  // Aula Mundial (Fase 5): estrutura em blocos validada no servidor; undefined = mantém, null/'' = remove.
  const estrutura = dados.estrutura === undefined ? undefined : (dados.estrutura === null || dados.estrutura === '' ? null
    : JSON.stringify(require('./aula_mundial').validar(dados.estrutura, { arquivoExiste: id => !!db.prepare('SELECT 1 FROM acad_arquivos WHERE id = ?').get(id) })));
  const t = agora();
  return transacao(db, () => {
    if (dados.id) {
      const atual = db.prepare('SELECT * FROM conteudos WHERE id = ?').get(dados.id);
      if (!atual) throw erro(404, 'Conteúdo não encontrado.');
      db.prepare('INSERT INTO conteudo_versoes (conteudo_id, versao, snapshot, quando, usuario_id) VALUES (?,?,?,?,?)').run(atual.id, atual.versao, JSON.stringify(atual), t, usuario?.id || null);
      db.prepare(`UPDATE conteudos SET modulo=?, competencia_id=?, titulo=?, tipo=?, corpo=?, url=?, dificuldade=?, funcoes=?, minutos=?, arquivo_id=?, objetivos=?, referencias=?, versao=versao+1, status=CASE WHEN status='aprovado' THEN 'revisao' ELSE status END, atualizado_em=? WHERE id=?`)
        .run(dados.modulo, dados.competencia_id || null, dados.titulo, dados.tipo, dados.corpo || null, dados.url || null, Number(dados.dificuldade || 1), JSON.stringify(dados.funcoes || []), dados.minutos ? Number(dados.minutos) : null,
          dados.arquivo_id === undefined ? atual.arquivo_id : (dados.arquivo_id || null), dados.objetivos ?? atual.objetivos ?? null, dados.referencias ?? atual.referencias ?? null, t, dados.id);
      if (estrutura !== undefined) db.prepare('UPDATE conteudos SET estrutura = ? WHERE id = ?').run(estrutura, dados.id);
      return { id: dados.id, voltouParaRevisao: atual.status === 'aprovado' };
    }
    const id = novoId();
    db.prepare(`INSERT INTO conteudos (id, codigo, modulo, competencia_id, titulo, tipo, corpo, url, dificuldade, funcoes, minutos, arquivo_id, objetivos, referencias, autor, status, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'rascunho', ?, ?)`)
      .run(id, require('./academia_identidade').proximoCodigoMaterial(db, dados.modulo), dados.modulo, dados.competencia_id || null, dados.titulo, dados.tipo, dados.corpo || null, dados.url || null, Number(dados.dificuldade || 1), JSON.stringify(dados.funcoes || []), dados.minutos ? Number(dados.minutos) : null,
        dados.arquivo_id || null, dados.objetivos || null, dados.referencias || null, dados.autor || usuario?.nome || 'Sistema', t, t);
    if (estrutura) db.prepare('UPDATE conteudos SET estrutura = ? WHERE id = ?').run(estrutura, id);
    return { id, codigo: db.prepare('SELECT codigo FROM conteudos WHERE id = ?').get(id).codigo };
  });
}

// Lista de questões para a administração. O gabarito só é incluído para quem pode editar o banco.
function listarQuestoes(db, filtros = {}, { comGabarito = false } = {}) {
  const cond = [], args = [];
  for (const k of ['modulo', 'status', 'competencia_id', 'tipo']) if (filtros[k]) { cond.push(`${k} = ?`); args.push(filtros[k]); }
  return db.prepare(`SELECT * FROM questoes ${cond.length ? 'WHERE ' + cond.join(' AND ') : ''} ORDER BY codigo`).all(...args).map(q => {
    const out = { ...q, alternativas: json(q.alternativas, []), gabarito: json(q.gabarito),
      revisao_pendente: !!q.importada_em && !(q.revisao_humana_em && q.revisao_humana_em >= q.importada_em) };
    if (!comGabarito) { delete out.gabarito; delete out.justificativa; delete out.explicacoes; }
    return out;
  });
}

// Academia 2.3 (S1): registro explícito de revisão humana (leitura e conferência por uma pessoa identificada). Não aprova nada.
function registrarRevisaoHumana(db, id, usuario, nota) {
  // Só a administração vê gabarito, justificativa e explicações: revisar a questão inteira exige esse acesso.
  if (usuario?.papel !== 'admin') throw erro(403, 'Somente a administração registra a revisão de questões (é preciso ver o gabarito).');
  const txt = String(nota || '').trim();
  if (txt.length < 10) throw erro(422, 'Descreva o que foi conferido (mínimo de 10 caracteres).');
  const q = db.prepare('SELECT id, codigo, status, versao FROM questoes WHERE id = ?').get(id);
  if (!q) throw erro(404, 'Questão não encontrada.');
  if (q.status === 'arquivado') throw erro(409, 'Questão arquivada.');
  const t = agora();
  db.prepare('UPDATE questoes SET revisao_humana_em = ?, revisao_humana_por = ? WHERE id = ?').run(t, usuario.nome, id);
  return { id, codigo: q.codigo, versao: q.versao, revisao_humana_em: t, revisao_humana_por: usuario.nome, nota: txt.slice(0, 1000) };
}

module.exports = { registrarRevisaoHumana, MODULOS, STATUS, TIPOS_CONTEUDO, TIPOS_ROTULO, validarQuestao, salvarQuestao, mudarStatus, salvarConteudo, listarQuestoes, proximoCodigo };
