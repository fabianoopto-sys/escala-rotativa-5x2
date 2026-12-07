'use strict';
// BETA 0.6 — Organização pedagógica da Academia Mundial:
// Academia → Escola → Trilha → Curso → Módulo → Aula → Atividade → Avaliação → Certificação.
// • Estrutura editável, versionada (histórico imutável), com revisão e aprovação SOMENTE humana pela administração.
// • Conteúdos e questões existentes continuam nas próprias tabelas (com versões e status); a estrutura apenas os VINCULA.
// • Funcionário só vê o que está aprovado em toda a cadeia (escola ativa, nós e materiais aprovados) e aplicável à sua função.
// • Progresso de estudo é autodeclarado: não conclui treinamento, não altera nível de competência e não emite certificado.
// • Nenhum conteúdo especializado ou histórico é criado aqui: escolas e modelos nascem vazios / com marcadores "[ ... ]".
const { agora, novoId, transacao, json, obterConfig, gravarConfig } = require('../db');
const { erro } = require('../http');
const MP = require('./matriz_pedagogica');

const ESCOLAS = [
  ['cultura', 'Escola de Cultura Mundial'], ['atendimento', 'Escola de Atendimento'], ['vendas', 'Escola de Vendas'],
  ['optica', 'Escola de Óptica'], ['joalheria', 'Escola de Joalheria'], ['relojoaria', 'Escola de Relojoaria'],
  ['home', 'Escola Mundial Home'], ['operacoes', 'Escola de Operações'], ['lideranca', 'Escola de Liderança'],
];
const ESCOLA_MODELOS = 'modelos';
const NIVEIS = { trilha: 'Trilha', curso: 'Curso', modulo: 'Módulo', aula: 'Aula', atividade: 'Atividade', avaliacao: 'Avaliação', certificacao: 'Certificação' };
// Pais permitidos (null = diretamente na escola).
const PAIS = { trilha: [null], curso: ['trilha'], modulo: ['curso'], aula: ['modulo'], atividade: ['aula'], avaliacao: ['aula', 'modulo', 'curso'], certificacao: ['curso', 'trilha'] };
const STATUS = ['rascunho', 'revisao', 'aprovado', 'arquivado'];
const TRANSICOES = { rascunho: ['revisao', 'arquivado'], revisao: ['rascunho', 'aprovado', 'arquivado'], aprovado: ['revisao', 'arquivado'], arquivado: ['rascunho'] };
// Organização PROVISÓRIA dos módulos antigos da biblioteca nas novas escolas (a revisar pela equipe pedagógica).
const MODULO_PARA_ESCOLA = { atendimento: 'atendimento', cultura: 'cultura', etica: 'cultura', vendas: 'vendas', tecnico: 'operacoes', erp: 'operacoes', posvenda: 'atendimento', lideranca: 'lideranca' };
// Módulo da biblioteca usado para conteúdos/questões criados a partir de uma escola (o banco de questões exige um módulo).
const ESCOLA_PARA_MODULO = { cultura: 'cultura', atendimento: 'atendimento', vendas: 'vendas', optica: 'tecnico', joalheria: 'tecnico', relojoaria: 'tecnico', home: 'tecnico', operacoes: 'erp', lideranca: 'lideranca' };
const CAMPOS = ['titulo', 'descricao', 'objetivos', 'carga_min', 'criterios', 'ordem'];
const LISTAS = ['prerequisitos', 'funcoes', 'competencias', 'obrigatoria_para'];

const lista = v => Array.isArray(v) ? v.map(String).filter(Boolean) : [];
const obterNo = (db, id) => { const n = db.prepare('SELECT * FROM acad_nos WHERE id = ?').get(id); if (!n) throw erro(404, 'Item da estrutura não encontrado.'); return n; };
function versionar(db, id, evento, usuario, loteId = null) {
  const n = db.prepare('SELECT * FROM acad_nos WHERE id = ?').get(id);
  db.prepare('INSERT INTO acad_no_versoes (no_id, versao, evento, snapshot, quando, usuario_id, lote_id) VALUES (?,?,?,?,?,?,?)').run(id, n.versao, evento, JSON.stringify(n), agora(), usuario?.id || null, loteId || null);
}

// ---------- Estrutura inicial (idempotente) ----------
function garantirEstrutura(db) {
  const t = agora();
  transacao(db, () => {
    ESCOLAS.forEach(([codigo, nome], i) => {
      if (!db.prepare('SELECT 1 FROM acad_escolas WHERE codigo = ?').get(codigo))
        db.prepare('INSERT INTO acad_escolas (id, codigo, nome, descricao, ordem, ativo, criado_em, atualizado_em) VALUES (?,?,?,?,?,1,?,?)')
          .run(novoId(), codigo, nome, 'Estrutura editável. Conteúdos dependem da equipe pedagógica e de aprovação administrativa.', i + 1, t, t);
    });
    if (!db.prepare('SELECT 1 FROM acad_escolas WHERE codigo = ?').get(ESCOLA_MODELOS))
      db.prepare('INSERT INTO acad_escolas (id, codigo, nome, descricao, ordem, ativo, criado_em, atualizado_em) VALUES (?,?,?,?,99,0,?,?)')
        .run(novoId(), ESCOLA_MODELOS, 'Modelos de cursos', 'Modelos estruturais (sem conteúdo) para criar novos cursos.', t, t);
  });
  if (!obterConfig(db, 'acad_modelos_v1', null)) { criarModelos(db); gravarConfig(db, 'acad_modelos_v1', { em: t }); }
  if (!obterConfig(db, 'acad_migracao_v1', null)) { const r = organizarExistentes(db); gravarConfig(db, 'acad_migracao_v1', { em: t, ...r }); }
}
const escolaId = (db, codigo) => db.prepare('SELECT id FROM acad_escolas WHERE codigo = ?').get(codigo)?.id;

function inserirNo(db, d, usuario, origem = 'manual') {
  const id = novoId(), t = agora();
  db.prepare(`INSERT INTO acad_nos (id, escola_id, pai_id, nivel, titulo, descricao, objetivos, prerequisitos, carga_min, criterios, funcoes, competencias, obrigatoria_para, modelo, ordem, status, origem, autor, criado_em, atualizado_em)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'rascunho', ?,?,?,?)`).run(id, d.escola_id, d.pai_id || null, d.nivel, String(d.titulo).trim(), d.descricao || null, d.objetivos || null,
    JSON.stringify(lista(d.prerequisitos)), d.carga_min ? Number(d.carga_min) : null, d.criterios || null, JSON.stringify(lista(d.funcoes)), JSON.stringify(lista(d.competencias)),
    JSON.stringify(lista(d.obrigatoria_para)), d.modelo ? 1 : 0, Number(d.ordem) || 0, origem, d.autor || usuario?.nome || 'Sistema', t, t);
  // Chave estável (migração 013): informada pela importação v2 (já validada) ou calculada como na exportação RC1.
  if (d.chave_estavel) db.prepare('UPDATE acad_nos SET chave = ? WHERE id = ?').run(d.chave_estavel, id);
  else require('./academia_identidade').garantirChaveDe(db, { id, escola_id: d.escola_id, pai_id: d.pai_id || null, nivel: d.nivel, titulo: String(d.titulo).trim() });
  versionar(db, id, 'criacao', usuario, d.lote_id);
  return id;
}

// Conteúdos e questões já existentes: organizados por módulo antigo → escola, sem alterar seus status, versões ou vínculos.
function organizarExistentes(db) {
  const ACAD = require('./academia'), usuario = { nome: 'Organização inicial (BETA 0.6)' };
  const r = { cursos: 0, aulas: 0, questoes: 0 };
  transacao(db, () => {
    const trilhas = {};
    for (const [mod, nomeMod] of Object.entries(ACAD.MODULOS)) {
      const conts = db.prepare("SELECT id, titulo, minutos, competencia_id FROM conteudos WHERE modulo = ? AND status <> 'arquivado' ORDER BY criado_em, titulo").all(mod);
      const qs = db.prepare("SELECT id FROM questoes WHERE modulo = ? AND status <> 'arquivado' ORDER BY codigo").all(mod);
      if (!conts.length && !qs.length) continue;
      const esc = escolaId(db, MODULO_PARA_ESCOLA[mod] || 'operacoes');
      trilhas[esc] ||= inserirNo(db, { escola_id: esc, nivel: 'trilha', titulo: 'Fundamentos — organização inicial (a revisar)', descricao: 'Criada automaticamente para abrigar os materiais já existentes da biblioteca. Revise nomes e ordem.' }, usuario, 'migracao');
      const curso = inserirNo(db, { escola_id: esc, pai_id: trilhas[esc], nivel: 'curso', titulo: nomeMod, descricao: `Materiais do módulo "${nomeMod}" da biblioteca.`,
        competencias: [...new Set(conts.map(c => c.competencia_id).filter(Boolean))] }, usuario, 'migracao'); r.cursos++;
      if (conts.length) {
        const modulo = inserirNo(db, { escola_id: esc, pai_id: curso, nivel: 'modulo', titulo: 'Materiais existentes' }, usuario, 'migracao');
        conts.forEach((c, i) => {
          const aula = inserirNo(db, { escola_id: esc, pai_id: modulo, nivel: 'aula', titulo: c.titulo, carga_min: c.minutos, ordem: i + 1, competencias: c.competencia_id ? [c.competencia_id] : [] }, usuario, 'migracao');
          db.prepare('INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?,?,?,?,?)').run(novoId(), aula, 'conteudo', c.id, 1, agora()); r.aulas++;
        });
      }
      if (qs.length) {
        const av = inserirNo(db, { escola_id: esc, pai_id: curso, nivel: 'avaliacao', titulo: `Banco de questões — ${nomeMod}`, descricao: 'Questões existentes vinculadas (cada questão mantém seu próprio status de aprovação).', ordem: 90 }, usuario, 'migracao');
        qs.forEach((q, i) => db.prepare('INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?,?,?,?,?)').run(novoId(), av, 'questao', q.id, i + 1, agora()));
        r.questoes += qs.length;
      }
    }
  });
  return r;
}

// Modelos estruturais (marcadores entre colchetes: não são conteúdo).
const MODELOS = [
  { titulo: 'Modelo — Curso presencial com prática supervisionada', filhos: [
    { nivel: 'modulo', titulo: '[Título do módulo]', filhos: [{ nivel: 'aula', titulo: '[Título da aula]', filhos: [{ nivel: 'atividade', titulo: '[Prática supervisionada — checklist observável]' }] }] },
    { nivel: 'avaliacao', titulo: '[Avaliação prática com checklist]', criterios: '[Critérios de aprovação a definir]' },
    { nivel: 'certificacao', titulo: '[Certificação do curso]', criterios: '[Requisitos para certificação a definir]' }] },
  { titulo: 'Modelo — Sequência de microaulas (5 a 15 min)', filhos: [
    { nivel: 'modulo', titulo: '[Título do módulo]', filhos: [1, 2, 3].map(n => ({ nivel: 'aula', titulo: `[Microaula ${n}]`, carga_min: 10, filhos: [{ nivel: 'atividade', titulo: '[Exercício de fixação]' }] })) },
    { nivel: 'avaliacao', titulo: '[Questionário final]', criterios: '[Nota mínima a definir]' }] },
  { titulo: 'Modelo — Especialização técnica', filhos: [
    ...['[Fundamentos]', '[Aplicação prática]', '[Estudos de caso]'].map(t => ({ nivel: 'modulo', titulo: t, filhos: [{ nivel: 'aula', titulo: '[Título da aula]' }] })),
    { nivel: 'avaliacao', titulo: '[Avaliação teórica]', criterios: '[Critérios a definir]' }, { nivel: 'avaliacao', titulo: '[Avaliação prática]', criterios: '[Critérios a definir]' },
    { nivel: 'certificacao', titulo: '[Certificação de especialização]', criterios: '[Requisitos a definir]' }] },
];
function criarModelos(db) {
  const esc = escolaId(db, ESCOLA_MODELOS), usuario = { nome: 'Sistema (modelos estruturais)' };
  const criar = (n, pai, ordem) => { const id = inserirNo(db, { ...n, escola_id: esc, pai_id: pai, modelo: 1, ordem }, usuario, 'modelo'); (n.filhos || []).forEach((f, i) => criar(f, id, i + 1)); return id; };
  transacao(db, () => MODELOS.forEach((m, i) => criar({ nivel: 'curso', ...m }, null, i + 1)));
}

// ---------- Edição ----------
function validarPai(db, { nivel, pai_id, escola_id, modelo }) {
  if (!NIVEIS[nivel]) throw erro(400, 'Nível inválido.');
  if (!db.prepare('SELECT 1 FROM acad_escolas WHERE id = ?').get(escola_id)) throw erro(400, 'Escola inválida.');
  if (!pai_id) { if (!PAIS[nivel].includes(null) && !(modelo && nivel === 'curso')) throw erro(400, `${NIVEIS[nivel]} precisa estar dentro de: ${PAIS[nivel].filter(Boolean).map(p => NIVEIS[p]).join(', ')}.`); return null; }
  const pai = obterNo(db, pai_id);
  if (pai.escola_id !== escola_id) throw erro(400, 'O item superior pertence a outra escola.');
  if (!PAIS[nivel].includes(pai.nivel)) throw erro(400, `${NIVEIS[nivel]} não pode ficar dentro de ${NIVEIS[pai.nivel]}.`);
  return pai;
}
function validarCampos(d) {
  const e = [];
  if (!String(d.titulo || '').trim()) e.push('Título obrigatório.');
  if (String(d.titulo || '').length > 200) e.push('Título muito longo (máx. 200).');
  if (d.carga_min != null && d.carga_min !== '' && !(Number.isInteger(Number(d.carga_min)) && Number(d.carga_min) >= 1 && Number(d.carga_min) <= 100000)) e.push('Carga horária em minutos inteiros (1 a 100000).');
  if (e.length) throw erro(422, 'Dados inválidos.', { erros: e });
}
function criarNo(db, d, usuario) {
  validarCampos(d); validarPai(db, d);
  return transacao(db, () => ({ id: inserirNo(db, d, usuario, 'manual') }));
}
function editarNo(db, id, d, usuario) {
  const atual = obterNo(db, id); validarCampos({ ...atual, ...d });
  const sets = [], args = [];
  for (const k of CAMPOS) if (d[k] !== undefined) { sets.push(`${k} = ?`); args.push(k === 'carga_min' ? (d[k] ? Number(d[k]) : null) : k === 'ordem' ? Number(d[k]) || 0 : (d[k] === '' ? null : d[k])); }
  for (const k of LISTAS) if (d[k] !== undefined) { sets.push(`${k} = ?`); args.push(JSON.stringify(lista(d[k]))); }
  if (!sets.length) return { id, versao: atual.versao, voltouParaRevisao: false };
  return transacao(db, () => {
    db.prepare(`UPDATE acad_nos SET ${sets.join(', ')}, versao = versao + 1, status = CASE WHEN status = 'aprovado' THEN 'revisao' ELSE status END, atualizado_em = ? WHERE id = ?`).run(...args, agora(), id);
    versionar(db, id, 'edicao', usuario);
    return { id, versao: atual.versao + 1, voltouParaRevisao: atual.status === 'aprovado' };
  });
}
function mudarStatus(db, id, novo, usuario) {
  const n = obterNo(db, id);
  if (!STATUS.includes(novo) || !TRANSICOES[n.status].includes(novo)) throw erro(409, `Não é possível passar de "${n.status}" para "${novo}".`);
  if (novo === 'aprovado' && usuario?.papel !== 'admin') throw erro(403, 'Somente a administração aprova a estrutura pedagógica.');
  if (n.modelo && novo === 'aprovado') throw erro(409, 'Modelos não são aprovados para uso: crie um curso a partir do modelo.');
  return transacao(db, () => {
    db.prepare(`UPDATE acad_nos SET status = ?, revisor = CASE WHEN ? = 'aprovado' THEN ? ELSE revisor END, aprovado_em = CASE WHEN ? = 'aprovado' THEN ? ELSE aprovado_em END, atualizado_em = ? WHERE id = ?`)
      .run(novo, novo, usuario?.nome || null, novo, agora(), agora(), id);
    versionar(db, id, `status:${novo}`, usuario);
    const pend = novo === 'aprovado' ? materiais(db, id).filter(m => m.status !== 'aprovado').length : 0;
    return { id, status: novo, avisos: pend ? [`${pend} material(is) vinculado(s) ainda não aprovado(s): não aparecem para os funcionários.`] : [] };
  });
}
function vincular(db, id, { tipo, ref_id }) {
  const n = obterNo(db, id);
  if (!['conteudo', 'questao'].includes(tipo)) throw erro(400, 'Tipo de material inválido.');
  if (!db.prepare(`SELECT 1 FROM ${tipo === 'conteudo' ? 'conteudos' : 'questoes'} WHERE id = ?`).get(ref_id)) throw erro(404, 'Material não encontrado.');
  if (tipo === 'questao' && !['avaliacao', 'atividade', 'aula'].includes(n.nivel)) throw erro(400, 'Questões são vinculadas a aulas, atividades ou avaliações.');
  if (db.prepare('SELECT 1 FROM acad_materiais WHERE no_id = ? AND tipo = ? AND ref_id = ?').get(id, tipo, ref_id)) throw erro(409, 'Material já vinculado.');
  const ordem = (db.prepare('SELECT MAX(ordem) m FROM acad_materiais WHERE no_id = ?').get(id).m || 0) + 1;
  const mid = novoId(); db.prepare('INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?,?,?,?,?)').run(mid, id, tipo, ref_id, ordem, agora());
  return { id: mid };
}
function desvincular(db, materialId) {
  const m = db.prepare('SELECT * FROM acad_materiais WHERE id = ?').get(materialId);
  if (!m) throw erro(404, 'Vínculo não encontrado.');
  db.prepare('DELETE FROM acad_materiais WHERE id = ?').run(materialId); // o material em si continua intacto na biblioteca
  return { id: materialId, no_id: m.no_id };
}
function materiais(db, noId) {
  return db.prepare(`SELECT m.id, m.tipo, m.ref_id, m.ordem,
      CASE m.tipo WHEN 'conteudo' THEN c.titulo ELSE q.codigo || ' — ' || substr(q.enunciado, 1, 90) END AS titulo,
      CASE m.tipo WHEN 'conteudo' THEN c.status ELSE q.status END AS status, CASE m.tipo WHEN 'conteudo' THEN c.codigo ELSE q.codigo END AS codigo, c.tipo AS tipo_conteudo, c.minutos, c.versao AS versao_conteudo, q.versao AS versao_questao
    FROM acad_materiais m LEFT JOIN conteudos c ON m.tipo = 'conteudo' AND c.id = m.ref_id LEFT JOIN questoes q ON m.tipo = 'questao' AND q.id = m.ref_id
    WHERE m.no_id = ? ORDER BY m.ordem`).all(noId);
}
function clonarModelo(db, modeloId, { pai_id, escola_id, titulo }, usuario) {
  const m = obterNo(db, modeloId);
  if (!m.modelo || m.nivel !== 'curso') throw erro(400, 'Escolha um modelo de curso.');
  validarPai(db, { nivel: 'curso', pai_id, escola_id });
  const filhos = pai => db.prepare('SELECT * FROM acad_nos WHERE pai_id = ? ORDER BY ordem').all(pai);
  return transacao(db, () => {
    const copiar = (n, novoPai, raiz) => {
      const id = inserirNo(db, { ...n, escola_id, pai_id: novoPai, modelo: 0, titulo: raiz && titulo ? titulo : n.titulo, prerequisitos: [], funcoes: json(n.funcoes, []), competencias: json(n.competencias, []), obrigatoria_para: [] }, usuario, 'modelo');
      for (const f of filhos(n.id)) copiar(f, id, false);
      return id;
    };
    return { id: copiar(m, pai_id, true) };
  });
}

// ---------- Leitura ----------
function escolas(db, { incluirModelos = false } = {}) {
  return db.prepare(`SELECT e.*, (SELECT COUNT(*) FROM acad_nos n WHERE n.escola_id = e.id AND n.nivel = 'curso') AS cursos,
      (SELECT COUNT(*) FROM acad_nos n WHERE n.escola_id = e.id AND n.status = 'aprovado' AND n.nivel = 'curso') AS cursos_aprovados
    FROM acad_escolas e ${incluirModelos ? '' : `WHERE e.codigo <> '${ESCOLA_MODELOS}'`} ORDER BY e.ordem`).all();
}
function arvore(db, escola, { incluirArquivados = true } = {}) {
  const e = db.prepare('SELECT * FROM acad_escolas WHERE id = ? OR codigo = ?').get(escola, escola);
  if (!e) throw erro(404, 'Escola não encontrada.');
  const nos = db.prepare(`SELECT * FROM acad_nos WHERE escola_id = ? ${incluirArquivados ? '' : "AND status <> 'arquivado'"} ORDER BY ordem, criado_em`).all(e.id);
  const mats = db.prepare(`SELECT m.no_id, COUNT(*) n, SUM(CASE WHEN COALESCE(c.status, q.status) = 'aprovado' THEN 1 ELSE 0 END) aprovados
    FROM acad_materiais m LEFT JOIN conteudos c ON m.tipo = 'conteudo' AND c.id = m.ref_id LEFT JOIN questoes q ON m.tipo = 'questao' AND q.id = m.ref_id
    JOIN acad_nos n ON n.id = m.no_id WHERE n.escola_id = ? GROUP BY m.no_id`).all(e.id);
  const mm = new Map(mats.map(x => [x.no_id, x])), porPai = new Map();
  for (const n of nos) { const k = n.pai_id || ''; if (!porPai.has(k)) porPai.set(k, []); porPai.get(k).push(n); }
  const montar = pai => (porPai.get(pai) || []).map(n => ({ ...n, prerequisitos: json(n.prerequisitos, []), funcoes: json(n.funcoes, []), competencias: json(n.competencias, []), obrigatoria_para: json(n.obrigatoria_para, []),
    materiais: mm.get(n.id)?.n || 0, materiaisAprovados: mm.get(n.id)?.aprovados || 0, filhos: montar(n.id) }));
  return { escola: e, nos: montar('') };
}
function detalheNo(db, id) {
  const n = obterNo(db, id);
  return { ...n, prerequisitos: json(n.prerequisitos, []), funcoes: json(n.funcoes, []), competencias: json(n.competencias, []), obrigatoria_para: json(n.obrigatoria_para, []),
    materiais: materiais(db, id), versoes: db.prepare('SELECT versao, evento, quando, usuario_id FROM acad_no_versoes WHERE no_id = ? ORDER BY id DESC LIMIT 30').all(id),
    caminho: caminho(db, n) };
}
function caminho(db, n) {
  const out = []; let p = n.pai_id ? db.prepare('SELECT id, nivel, titulo, pai_id FROM acad_nos WHERE id = ?').get(n.pai_id) : null;
  while (p) { out.unshift({ id: p.id, nivel: p.nivel, titulo: p.titulo }); p = p.pai_id ? db.prepare('SELECT id, nivel, titulo, pai_id FROM acad_nos WHERE id = ?').get(p.pai_id) : null; }
  return out;
}

// ---------- Importação estruturada (sempre em rascunho; nunca aprova) ----------
const FORMATO_IMPORTACAO = 'academia-mundial/1';
function modeloImportacao() {
  return { formato: FORMATO_IMPORTACAO, escola: 'atendimento', observacao: 'Modelo de estrutura. Substitua os textos entre colchetes. Tudo entra como RASCUNHO para revisão e aprovação.',
    trilhas: [{ titulo: '[Título da trilha]', cursos: [{ titulo: '[Título do curso]', objetivos: '[Objetivos de aprendizagem]', carga_min: 60, criterios: '[Critérios de aprovação]', prerequisitos: [],
      modulos: [{ titulo: '[Título do módulo]', aulas: [{ titulo: '[Título da aula]', carga_min: 15, objetivos: '[Objetivo da aula]',
        materiais: [{ tipo: 'texto', titulo: '[Título do material]', corpo: '[Texto]' }, { tipo: 'link', titulo: '[Referência]', url: 'https://exemplo.invalid/[endereco]' }],
        atividades: [{ titulo: '[Exercício]', descricao: '[Enunciado da atividade]' }],
        questoes: [{ tipo: 'multipla', enunciado: '[Enunciado]', alternativas: ['[A]', '[B]', '[C]'], gabarito: 0, justificativa: '[Justificativa]', dificuldade: 1 }] }],
        avaliacoes: [{ titulo: '[Avaliação do módulo]', criterios: '[Critérios]' }] }],
      certificacao: { titulo: '[Certificação]', criterios: '[Requisitos]' } }] }] };
}
const TIPOS_MATERIAL = ['texto', 'pdf', 'video', 'foto', 'link', 'manual', 'catalogo', 'procedimento', 'estudo_caso', 'exercicio', 'presencial', 'exemplo', 'checklist', 'referencia'];
function importar(db, dados, { aplicar = false, usuario } = {}) {
  const erros = [], cont = { trilhas: 0, cursos: 0, modulos: 0, aulas: 0, atividades: 0, avaliacoes: 0, certificacoes: 0, materiais: 0, questoes: 0 };
  if (!dados || dados.formato !== FORMATO_IMPORTACAO) erros.push(`Formato não reconhecido (esperado "${FORMATO_IMPORTACAO}").`);
  const esc = dados && db.prepare('SELECT * FROM acad_escolas WHERE codigo = ? AND codigo <> ?').get(dados.escola, ESCOLA_MODELOS);
  if (dados && !esc) erros.push('Escola inexistente (use o código: ' + ESCOLAS.map(e => e[0]).join(', ') + ').');
  const ACAD = require('./academia');
  const modulo = esc ? ESCOLA_PARA_MODULO[esc.codigo] : 'atendimento';
  const tit = (x, onde) => { if (!String(x?.titulo || '').trim()) erros.push(`${onde}: título obrigatório.`); };
  const trilhas = Array.isArray(dados?.trilhas) ? dados.trilhas : (erros.push('Informe "trilhas" (lista).'), []);
  trilhas.forEach((tr, a) => { tit(tr, `Trilha ${a + 1}`); cont.trilhas++;
    (tr.cursos || []).forEach((c, b) => { tit(c, `Curso ${a + 1}.${b + 1}`); cont.cursos++; if (c.certificacao) { tit(c.certificacao, `Certificação do curso ${a + 1}.${b + 1}`); cont.certificacoes++; }
      (c.modulos || []).forEach((m, k) => { tit(m, `Módulo ${a + 1}.${b + 1}.${k + 1}`); cont.modulos++;
        (m.avaliacoes || []).forEach((v, z) => { tit(v, `Avaliação ${a + 1}.${b + 1}.${k + 1}.${z + 1}`); cont.avaliacoes++; });
        (m.aulas || []).forEach((au, l) => { const onde = `Aula ${a + 1}.${b + 1}.${k + 1}.${l + 1}`; tit(au, onde); cont.aulas++;
          (au.atividades || []).forEach(x => { tit(x, onde + ' (atividade)'); cont.atividades++; });
          (au.materiais || []).forEach(x => { tit(x, onde + ' (material)'); cont.materiais++; if (!TIPOS_MATERIAL.includes(x.tipo)) erros.push(`${onde}: tipo de material inválido "${x.tipo}".`); if (x.url && !/^https:\/\//i.test(x.url)) erros.push(`${onde}: links precisam usar https://.`); });
          (au.questoes || []).forEach((q, i) => { cont.questoes++; const e = ACAD.validarQuestao({ ...q, modulo, dificuldade: Number(q.dificuldade || 1) }); if (e.length) erros.push(`${onde}, questão ${i + 1}: ${e.join(' ')}`); });
        });
      });
    });
  });
  // Academia 1.3: o formato /1 sempre CRIA itens. Para não duplicar, recusa trilhas cuja chave estável já existe nesta escola
  // (atualizações de estrutura existente usam o formato academia-mundial/2, com plano, simulação, lote e reversão).
  if (esc) {
    const AI = require('./academia_identidade');
    const repetidas = trilhas.filter(tr => String(tr?.titulo || '').trim() && db.prepare('SELECT 1 FROM acad_nos WHERE chave = ?').get(`${esc.codigo}/trilha:${AI.slug(tr.titulo)}`)).map(tr => tr.titulo);
    if (repetidas.length) erros.push(`Já existe(m) na escola a(s) trilha(s): ${repetidas.join('; ')}. O formato "${FORMATO_IMPORTACAO}" só cria itens novos e duplicaria o conteúdo; para atualizar, use o formato "academia-mundial/2".`);
  }
  if (erros.length || !aplicar) return { valido: !erros.length, erros: erros.slice(0, 100), contagem: cont, aplicado: false };
  const t = agora();
  transacao(db, () => {
    const no = (d, pai) => inserirNo(db, { ...d, escola_id: esc.id, pai_id: pai }, usuario, 'importacao');
    trilhas.forEach((tr, a) => { const trId = no({ nivel: 'trilha', titulo: tr.titulo, descricao: tr.descricao, ordem: a + 1 }, null);
      (tr.cursos || []).forEach((c, b) => { const cId = no({ nivel: 'curso', titulo: c.titulo, descricao: c.descricao, objetivos: c.objetivos, carga_min: c.carga_min, criterios: c.criterios, ordem: b + 1 }, trId);
        (c.modulos || []).forEach((m, k) => { const mId = no({ nivel: 'modulo', titulo: m.titulo, descricao: m.descricao, ordem: k + 1 }, cId);
          (m.aulas || []).forEach((au, l) => { const aId = no({ nivel: 'aula', titulo: au.titulo, objetivos: au.objetivos, carga_min: au.carga_min, ordem: l + 1 }, mId);
            (au.atividades || []).forEach((x, i) => no({ nivel: 'atividade', titulo: x.titulo, descricao: x.descricao, ordem: i + 1 }, aId));
            (au.materiais || []).forEach((x, i) => {
              const cid = novoId();
              db.prepare(`INSERT INTO conteudos (id, codigo, modulo, titulo, tipo, corpo, url, dificuldade, minutos, autor, status, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,1,?,?, 'rascunho', ?, ?)`)
                .run(cid, require('./academia_identidade').proximoCodigoMaterial(db, modulo), modulo, x.titulo, x.tipo, x.corpo || null, x.url || null, x.minutos || null, `Importação (${usuario?.nome || 'Sistema'})`, t, t);
              db.prepare('INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?,?,?,?,?)').run(novoId(), aId, 'conteudo', cid, i + 1, t);
            });
            (au.questoes || []).forEach((q, i) => {
              const r = ACAD.salvarQuestao(db, { ...q, modulo, autor: `Importação (${usuario?.nome || 'Sistema'})` }, usuario);
              db.prepare('INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?,?,?,?,?)').run(novoId(), aId, 'questao', r.id, 100 + i, t);
            });
          });
          (m.avaliacoes || []).forEach((v, z) => no({ nivel: 'avaliacao', titulo: v.titulo, criterios: v.criterios, ordem: 90 + z }, mId));
        });
        if (c.certificacao) no({ nivel: 'certificacao', titulo: c.certificacao.titulo, criterios: c.certificacao.criterios, ordem: 99 }, cId);
      });
    });
  });
  return { valido: true, erros: [], contagem: cont, aplicado: true };
}

// ---------- Experiência do funcionário ----------
function visiveis(db) {
  // Nós aprovados com toda a cadeia aprovada, em escolas ativas, fora dos modelos.
  const nos = db.prepare(`SELECT n.* FROM acad_nos n JOIN acad_escolas e ON e.id = n.escola_id WHERE e.ativo = 1 AND n.modelo = 0 AND n.status = 'aprovado' ORDER BY n.ordem, n.criado_em`).all();
  const porId = new Map(nos.map(n => [n.id, n])), ok = new Map();
  const valido = n => { if (ok.has(n.id)) return ok.get(n.id); const v = !n.pai_id || (porId.has(n.pai_id) && valido(porId.get(n.pai_id))); ok.set(n.id, v); return v; };
  return nos.filter(valido);
}
function experiencia(db, funcionarioId) {
  const f = db.prepare('SELECT f.*, fu.nome AS funcao FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.id = ?').get(funcionarioId);
  if (!f) throw erro(404, 'Funcionário não encontrado.');
  const funcoes = new Set([f.funcao_id, ...db.prepare('SELECT funcao_id FROM funcionario_funcoes WHERE funcionario_id = ?').all(f.id).map(x => x.funcao_id)].filter(Boolean));
  const compFuncao = new Set(db.prepare(`SELECT competencia_id FROM requisitos WHERE funcao_id IN (${[...funcoes].map(() => '?').join(',') || "''"})`).all(...funcoes).map(r => r.competencia_id));
  const nos = visiveis(db), filhos = new Map();
  for (const n of nos) { const k = n.pai_id || ''; if (!filhos.has(k)) filhos.set(k, []); filhos.get(k).push(n); }
  const desc = (id, nivel) => { const out = []; const ir = p => (filhos.get(p) || []).forEach(n => { if (!nivel || nivel.includes(n.nivel)) out.push(n); ir(n.id); }); ir(id); return out; };
  const prog = new Map(db.prepare('SELECT no_id, status, concluido_em FROM acad_progresso WHERE funcionario_id = ?').all(f.id).map(p => [p.no_id, p]));
  const matsAprov = noId => db.prepare(`SELECT m.tipo, c.id, c.titulo, c.tipo AS tipo_conteudo, c.minutos FROM acad_materiais m JOIN conteudos c ON m.tipo = 'conteudo' AND c.id = m.ref_id AND c.status = 'aprovado' WHERE m.no_id = ? ORDER BY m.ordem`).all(noId);
  const escolasMap = new Map(db.prepare('SELECT id, codigo, nome FROM acad_escolas').all().map(e => [e.id, e]));
  const cursos = [];
  for (const c of nos.filter(n => n.nivel === 'curso')) {
    // Matriz pedagógica (vigência + justificativa) prevalece; sem regra, vale a configuração do próprio curso.
    const cadeia = []; for (let n = c; n; n = n.pai_id ? db.prepare('SELECT id, pai_id FROM acad_nos WHERE id = ?').get(n.pai_id) : null) cadeia.push(n.id);
    const regra = MP.resolver(db, f, funcoes, c, cadeia);
    if (regra?.aplicacao === 'nao_aplicavel') continue; // não aplicável: não aparece e não penaliza
    const fx = json(c.funcoes, []);
    if (!regra && fx.length && !fx.some(x => funcoes.has(x))) continue; // não aplicável à função: não aparece
    const obrig = regra ? regra.aplicacao === 'obrigatorio' : json(c.obrigatoria_para, []).some(x => funcoes.has(x));
    const recomendado = regra ? regra.aplicacao === 'recomendado' : !obrig && json(c.competencias, []).some(x => compFuncao.has(x));
    const aulas = desc(c.id, ['aula']).map(a => ({ id: a.id, titulo: a.titulo, carga_min: a.carga_min, objetivos: a.objetivos, concluida: prog.get(a.id)?.status === 'concluida', iniciada: prog.has(a.id),
      materiais: matsAprov(a.id), atividades: desc(a.id, ['atividade']).map(x => ({ id: x.id, titulo: x.titulo, descricao: x.descricao, concluida: prog.get(x.id)?.status === 'concluida', materiais: matsAprov(x.id) })) }));
    const feitas = aulas.filter(a => a.concluida).length;
    const trilha = c.pai_id ? nos.find(n => n.id === c.pai_id) : null;
    const pre = json(c.prerequisitos, []);
    cursos.push({ id: c.id, titulo: c.titulo, descricao: c.descricao, objetivos: c.objetivos, carga_min: c.carga_min, criterios: c.criterios, escola: escolasMap.get(c.escola_id)?.nome, escola_id: c.escola_id,
      trilha: trilha ? { id: trilha.id, titulo: trilha.titulo } : null, obrigatorio: obrig, recomendado, aplicacao: obrig ? 'obrigatorio' : recomendado ? 'recomendado' : 'opcional',
      regraMatriz: regra ? { id: regra.id, justificativa: regra.justificativa, preliminar: !!regra.preliminar, vigencia_inicio: regra.vigencia_inicio } : null,
      aulas, totalAulas: aulas.length, aulasConcluidas: feitas, progresso: aulas.length ? Math.round(100 * feitas / aulas.length) : 0,
      situacao: !aulas.some(a => a.iniciada) ? 'nao_iniciado' : feitas === aulas.length && aulas.length ? 'estudo_concluido' : 'em_andamento',
      prerequisitos: pre.map(id => ({ id, titulo: nos.find(n => n.id === id)?.titulo || 'Item não disponível' })),
      avaliacoes: desc(c.id, ['avaliacao']).map(x => ({ id: x.id, titulo: x.titulo, criterios: x.criterios })), certificacao: desc(c.id, ['certificacao']).map(x => ({ id: x.id, titulo: x.titulo, criterios: x.criterios }))[0] || null });
  }
  const ordemAplic = { obrigatorio: 0, recomendado: 1, opcional: 2 };
  cursos.sort((a, b) => ordemAplic[a.aplicacao] - ordemAplic[b.aplicacao] || a.titulo.localeCompare(b.titulo, 'pt-BR'));
  const emAndamento = cursos.filter(c => c.situacao === 'em_andamento');
  const proxima = (() => { for (const c of [...emAndamento, ...cursos.filter(c => c.situacao === 'nao_iniciado' && c.aplicacao !== 'opcional')]) { const a = c.aulas.find(x => !x.concluida); if (a) return { curso: c.titulo, curso_id: c.id, aula: a }; } return null; })();
  const esc = new Map(), trs = new Map();
  for (const c of cursos) {
    if (!esc.has(c.escola_id)) esc.set(c.escola_id, { id: c.escola_id, nome: c.escola, cursos: 0, obrigatorios: 0 });
    const e = esc.get(c.escola_id); e.cursos++; if (c.obrigatorio) e.obrigatorios++;
    if (c.trilha) { if (!trs.has(c.trilha.id)) trs.set(c.trilha.id, { ...c.trilha, escola: c.escola, cursos: 0, concluidos: 0 }); const t = trs.get(c.trilha.id); t.cursos++; if (c.situacao === 'estudo_concluido') t.concluidos++; }
  }
  const exercicios = cursos.flatMap(c => c.aulas.flatMap(a => [...a.atividades.map(x => ({ curso: c.titulo, aula: a.titulo, ...x })),
    ...a.materiais.filter(m => ['exercicio', 'estudo_caso', 'checklist'].includes(m.tipo_conteudo)).map(m => ({ curso: c.titulo, aula: a.titulo, id: m.id, titulo: m.titulo, material: true }))])).slice(0, 30);
  const P = require('./cadastro').passaporte(db, f.id);
  return { funcionario: { id: f.id, nome: f.nome, funcao: f.funcao }, escolas: [...esc.values()], trilhas: [...trs.values()], cursos, emAndamento: emAndamento.map(c => c.id), proximaAula: proxima, exercicios,
    proximasAvaliacoes: P.proximasAvaliacoes, agenda: P.agenda.slice(0, 5), certificados: P.certificados,
    observacao: 'Progresso de estudo autodeclarado: não conclui treinamentos, não altera níveis de competência e não emite certificados.' };
}
function registrarProgresso(db, funcionarioId, noId, status) {
  if (!['iniciada', 'concluida'].includes(status)) throw erro(400, 'Situação inválida.');
  const n = visiveis(db).find(x => x.id === noId);
  if (!n || !['aula', 'atividade'].includes(n.nivel)) throw erro(404, 'Aula ou atividade não disponível.');
  // Aplicabilidade: o curso da aula precisa estar disponível para a pessoa.
  const exp = experiencia(db, funcionarioId);
  const disponivel = exp.cursos.some(c => c.aulas.some(a => a.id === noId || a.atividades.some(x => x.id === noId)));
  if (!disponivel) throw erro(403, 'Conteúdo não aplicável à sua função.');
  const t = agora(), atual = db.prepare('SELECT * FROM acad_progresso WHERE funcionario_id = ? AND no_id = ?').get(funcionarioId, noId);
  if (!atual) db.prepare('INSERT INTO acad_progresso (funcionario_id, no_id, status, iniciado_em, concluido_em) VALUES (?,?,?,?,?)').run(funcionarioId, noId, status, t, status === 'concluida' ? t : null);
  else if (status === 'concluida' && atual.status !== 'concluida') db.prepare("UPDATE acad_progresso SET status = 'concluida', concluido_em = ? WHERE funcionario_id = ? AND no_id = ?").run(t, funcionarioId, noId);
  return { no_id: noId, status: status === 'iniciada' && atual?.status === 'concluida' ? 'concluida' : status };
}
// Material acessível ao funcionário: aprovado e vinculado a aula/atividade visível de curso aplicável.
function materialPermitido(db, funcionarioId, conteudoId) {
  const exp = experiencia(db, funcionarioId);
  return exp.cursos.some(c => c.aulas.some(a => a.materiais.some(m => m.id === conteudoId) || a.atividades.some(x => x.materiais.some(m => m.id === conteudoId))));
}

module.exports = { ESCOLAS, NIVEIS, PAIS, STATUS, MODULO_PARA_ESCOLA, ESCOLA_PARA_MODULO, FORMATO_IMPORTACAO, TIPOS_MATERIAL, garantirEstrutura, organizarExistentes, criarNo, editarNo, mudarStatus,
  vincular, desvincular, materiais, clonarModelo, escolas, arvore, detalheNo, modeloImportacao, importar, visiveis, experiencia, registrarProgresso, materialPermitido,
  _inserirNoImportado: (db, d, usuario) => inserirNo(db, d, usuario, 'importacao'), _versionarNo: versionar };
