'use strict';
// Banco de questões preliminar: carga inicial e REVISÃO VERSIONADA das bases já existentes (auditoria pedagógica §4).
// - Cada questão do conteúdo tem código estável (prefixo + posição): AT-0001…, CU-0001…, AU-0001….
// - Na revisão, a questão alterada ganha nova versão; a anterior fica em questao_versoes (nunca apagada).
// - Provas já aplicadas guardam o próprio snapshot: a revisão nunca altera avaliações realizadas.
// - Aprovação: nada é aprovado automaticamente. Uma questão aprovada que muda volta para "revisão" (produção);
//   na DEMONSTRAÇÃO, a aprovação simulada é mantida e identificada como tal.
const crypto = require('node:crypto');
const { novoId, agora, obterConfig, gravarConfig, transacao } = require('../db');
const C = require('../../conteudo');

const BANCOS = [
  { chave: 'questoesAtendimento', modulo: 'atendimento', pref: 'AT' },
  { chave: 'questoesCultura', modulo: 'cultura', pref: 'CU' },
  { chave: 'questoesAutoconhecimento', modulo: 'autoconhecimento', pref: 'AU' },
];
const AUTOR = 'Conteúdo preliminar (rascunho para aprovação pedagógica)';
// Competências não têm código próprio na base: o vínculo é feito pelo nome definido no conteúdo (AP01… → nome → id).
function mapaCompetencias(db) {
  const porNome = new Map(db.prepare('SELECT id, nome FROM competencias').all().map(c => [c.nome, c.id]));
  return Object.fromEntries([...C.COMPETENCIAS_ATENDIMENTO, ...C.COMPETENCIAS_CULTURA].filter(([, nome]) => porNome.has(nome)).map(([cod, nome]) => [cod, porNome.get(nome)]));
}
const codigo = (banco, i) => `${banco.pref}-${String(i + 1).padStart(4, '0')}`;
const campos = q => ({ dificuldade: q.d, tipo: q.t, enunciado: q.e, alternativas: JSON.stringify(q.a || []), gabarito: JSON.stringify(q.g),
  justificativa: q.j, referencia: q.ref || null, objetivo: q.obj || null, explicacoes: JSON.stringify(q.inc ?? []) });

function inserir(db, banco, q, i, { status = 'rascunho', revisor = null, quando = agora(), comp } = {}) {
  comp = comp || mapaCompetencias(db);
  const f = campos(q), id = novoId();
  db.prepare(`INSERT INTO questoes (id, codigo, modulo, competencia_id, dificuldade, tipo, enunciado, alternativas, gabarito, justificativa, referencia, objetivo, explicacoes, autor, revisor, status, criado_em, atualizado_em)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, codigo(banco, i), banco.modulo, q.c ? comp[q.c] || null : null, f.dificuldade, f.tipo, f.enunciado, f.alternativas, f.gabarito,
    f.justificativa, f.referencia, f.objetivo, f.explicacoes, AUTOR, revisor, status, quando, quando);
  return id;
}

const impressao = () => crypto.createHash('sha256').update(JSON.stringify(BANCOS.map(b => C[b.chave]))).digest('hex').slice(0, 16);

// Aplica a versão atual do conteúdo a uma base existente (uma vez por versão do conteúdo).
function revisar(db) {
  const imp = impressao();
  if (obterConfig(db, 'banco_questoes_rev', null)?.impressao === imp) return null;
  const demo = obterConfig(db, 'ambiente_base', null) === 'demonstracao';
  const comp = mapaCompetencias(db);
  if (!Object.keys(comp).length) return null; // estrutura ainda não criada (implantação)
  const r = { novas: 0, revisadas: 0, voltaramParaRevisao: 0 }, t = agora();
  transacao(db, () => {
    for (const banco of BANCOS) C[banco.chave].forEach((q, i) => {
      const atual = db.prepare('SELECT * FROM questoes WHERE codigo = ?').get(codigo(banco, i));
      if (!atual) {
        const id = inserir(db, banco, q, i, { status: demo ? 'aprovado' : 'rascunho', revisor: demo ? 'Aprovação simulada (somente demonstração)' : null, quando: t, comp });
        db.prepare('INSERT INTO questao_versoes (questao_id, versao, snapshot, quando) VALUES (?,?,?,?)').run(id, 1, JSON.stringify(db.prepare('SELECT * FROM questoes WHERE id = ?').get(id)), t);
        r.novas++; return;
      }
      if (atual.autor !== AUTOR && atual.autor !== 'Gerado como rascunho preliminar') return; // questão criada ou assumida pela equipe: não sobrescrever
      if (atual.revisao_humana_em || atual.importada_em) { r.preservadas = (r.preservadas || 0) + 1; return; } // Academia 1.3 (R4): revisada por pessoa ou por pacote pedagógico — nunca sobrescrever
      const f = campos(q);
      if (Object.keys(f).every(k => String(atual[k] ?? '') === String(f[k] ?? ''))) return;
      // Garante que a versão vigente esteja preservada antes de alterar.
      db.prepare('INSERT OR IGNORE INTO questao_versoes (questao_id, versao, snapshot, quando) VALUES (?,?,?,?)').run(atual.id, atual.versao, JSON.stringify(atual), t);
      const status = atual.status === 'aprovado' && !demo ? 'revisao' : atual.status;
      if (status !== atual.status) r.voltaramParaRevisao++;
      db.prepare(`UPDATE questoes SET dificuldade=?, tipo=?, enunciado=?, alternativas=?, gabarito=?, justificativa=?, referencia=?, objetivo=?, explicacoes=?, autor=?, versao=?, status=?, atualizado_em=? WHERE id=?`)
        .run(f.dificuldade, f.tipo, f.enunciado, f.alternativas, f.gabarito, f.justificativa, f.referencia, f.objetivo, f.explicacoes, AUTOR, atual.versao + 1, status, t, atual.id);
      db.prepare('INSERT INTO questao_versoes (questao_id, versao, snapshot, quando) VALUES (?,?,?,?)').run(atual.id, atual.versao + 1, JSON.stringify(db.prepare('SELECT * FROM questoes WHERE id = ?').get(atual.id)), t);
      r.revisadas++;
    });
    gravarConfig(db, 'banco_questoes_rev', { impressao: imp, em: t, ...r });
  });
  return r;
}

// Questões de compreensão do autoconhecimento: ficam numa avaliação (rascunho) dentro do curso da unidade, nunca em provas diagnósticas.
function vincularAutoconhecimento(db) {
  const curso = db.prepare("SELECT n.id, n.escola_id FROM acad_nos n JOIN acad_escolas e ON e.id = n.escola_id WHERE e.codigo = 'cultura' AND n.nivel = 'curso' AND n.modelo = 0 AND n.titulo = ?").get(require('../../conteudo/autoconhecimento').UNIDADE.curso);
  if (!curso) return 0;
  const qs = db.prepare("SELECT id FROM questoes q WHERE modulo = 'autoconhecimento' AND status <> 'arquivado' AND NOT EXISTS (SELECT 1 FROM acad_materiais m WHERE m.tipo = 'questao' AND m.ref_id = q.id) ORDER BY codigo").all();
  if (!qs.length) return 0;
  const titulo = 'Questões de compreensão (não entram em notas)', t = agora();
  let av = db.prepare("SELECT id FROM acad_nos WHERE pai_id = ? AND nivel = 'avaliacao' AND titulo = ?").get(curso.id, titulo)?.id;
  if (!av) av = require('./academia_estrutura').criarNo(db, { escola_id: curso.escola_id, pai_id: curso.id, nivel: 'avaliacao', titulo, ordem: 95,
    descricao: 'Exercícios de compreensão da unidade. Não fazem parte do Marco Zero, do ICP, do IAP nem do IEM.', autor: AUTOR }, { nome: AUTOR }).id;
  qs.forEach((q, i) => db.prepare("INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?, 'questao', ?,?,?)").run(novoId(), av, q.id, i + 1, t));
  return qs.length;
}

module.exports = { BANCOS, AUTOR, codigo, inserir, revisar, impressao, vincularAutoconhecimento };
