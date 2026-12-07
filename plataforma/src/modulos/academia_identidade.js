'use strict';
// Academia 1.3 — Fase 1: identidade estável (migração 013).
// • Itens da estrutura (acad_nos): chave = escola/nivel:slug(título)/… — o MESMO algoritmo da exportação pedagógica RC1
//   (chave_origem). Atribuída uma única vez e imutável (gatilho): renomear o título não muda a chave.
// • Materiais (conteudos): código permanente MAT-<prefixo>-NNNN, atribuído em ordem determinística
//   (chave do primeiro vínculo, ordem do vínculo, título, criação) — bases montadas pelo mesmo conteúdo recebem os mesmos códigos.
// • Colisões (dois irmãos com o mesmo título e nível): o primeiro, pela ordem e criação, fica com a chave simples; os demais
//   recebem o sufixo "~2", "~3"… e a ocorrência fica registrada em config (acad_identidade_colisoes) para conferência humana.
const { agora, transacao, obterConfig, gravarConfig } = require('../db');

const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const PREFIXO_MATERIAL = { atendimento: 'AT', cultura: 'CU', etica: 'ET', vendas: 'VE', tecnico: 'TE', erp: 'ER', posvenda: 'PV', lideranca: 'LI', autoconhecimento: 'AU' };
const prefixoMaterial = modulo => PREFIXO_MATERIAL[modulo] || 'XX';
const RE_CHAVE = /^[a-z0-9-]+(\/(trilha|curso|modulo|aula|atividade|avaliacao|certificacao):[a-z0-9-]{0,60}(~\d+)?)+$/;
const RE_CODIGO_MATERIAL = /^MAT-[A-Z0-9]{2,6}-[A-Z0-9-]{1,30}$/;

// Ordem estável entre irmãos — a mesma da exportação RC1 (ordem, criado_em), com o id como desempate final.
const ORDEM_IRMAOS = 'ORDER BY ordem, criado_em, id';

// Chave proposta para um novo item (sem gravar). Se colidir, devolve a próxima livre com sufixo ~n.
function chaveLivre(db, base, ignorarId = null) {
  if (!db.prepare('SELECT 1 FROM acad_nos WHERE chave = ? AND id IS NOT ?').get(base, ignorarId)) return { chave: base, colisao: false };
  for (let n = 2; ; n++) { const k = `${base}~${n}`; if (!db.prepare('SELECT 1 FROM acad_nos WHERE chave = ? AND id IS NOT ?').get(k, ignorarId)) return { chave: k, colisao: true }; }
}
function chaveBase(db, { escola_id, pai_id, nivel, titulo }) {
  if (pai_id) {
    const pai = db.prepare('SELECT * FROM acad_nos WHERE id = ?').get(pai_id);
    const kp = pai.chave || garantirChaveDe(db, pai);
    return `${kp}/${nivel}:${slug(titulo)}`;
  }
  const esc = db.prepare('SELECT codigo FROM acad_escolas WHERE id = ?').get(escola_id);
  return `${esc.codigo}/${nivel}:${slug(titulo)}`;
}
// Atribui (se ainda não tiver) a chave de um nó, garantindo antes a do pai.
function garantirChaveDe(db, n) {
  const atual = db.prepare('SELECT chave FROM acad_nos WHERE id = ?').get(n.id)?.chave;
  if (atual) return atual;
  const { chave, colisao } = chaveLivre(db, chaveBase(db, n), n.id);
  db.prepare('UPDATE acad_nos SET chave = ? WHERE id = ?').run(chave, n.id);
  if (colisao) registrarColisao(db, { tipo: 'no', id: n.id, chave });
  return chave;
}
function registrarColisao(db, c) {
  const lista = obterConfig(db, 'acad_identidade_colisoes', []);
  lista.push({ ...c, em: agora() });
  gravarConfig(db, 'acad_identidade_colisoes', lista.slice(-500));
}

// Backfill das chaves: de cima para baixo, irmãos na ordem estável. Idempotente (só preenche o que está vazio).
function garantirChaves(db) {
  const faltam = db.prepare('SELECT COUNT(*) n FROM acad_nos WHERE chave IS NULL').get().n;
  if (!faltam) return 0;
  let feitos = 0;
  transacao(db, () => {
    const escolas = db.prepare('SELECT id FROM acad_escolas ORDER BY ordem, codigo').all();
    const filhos = pai => db.prepare(`SELECT * FROM acad_nos WHERE pai_id = ? ${ORDEM_IRMAOS}`).all(pai);
    const visitar = n => { if (!n.chave) { garantirChaveDe(db, n); feitos++; } filhos(n.id).forEach(visitar); };
    for (const e of escolas) db.prepare(`SELECT * FROM acad_nos WHERE escola_id = ? AND pai_id IS NULL ${ORDEM_IRMAOS}`).all(e.id).forEach(visitar);
  });
  return feitos;
}

// Próximo código livre para um material novo (fora do backfill).
function proximoCodigoMaterial(db, modulo) {
  const pref = `MAT-${prefixoMaterial(modulo)}-`;
  const ult = db.prepare("SELECT codigo FROM conteudos WHERE codigo LIKE ? AND length(codigo) = ? ORDER BY codigo DESC LIMIT 1").get(pref + '%', pref.length + 4);
  return pref + String((ult ? parseInt(ult.codigo.slice(pref.length), 10) : 0) + 1).padStart(4, '0');
}
// Backfill dos códigos de materiais em ordem determinística. Idempotente.
function garantirCodigos(db) {
  const sem = db.prepare('SELECT * FROM conteudos WHERE codigo IS NULL').all();
  if (!sem.length) return 0;
  garantirChaves(db);
  const primeiro = db.prepare("SELECT n.chave, m.ordem FROM acad_materiais m JOIN acad_nos n ON n.id = m.no_id WHERE m.tipo = 'conteudo' AND m.ref_id = ? ORDER BY n.chave, m.ordem LIMIT 1");
  const chaveOrdem = c => { const p = primeiro.get(c.id); return [p ? 0 : 1, p?.chave || '', p?.ordem ?? 0, c.titulo || '', c.criado_em || '', c.id]; };
  const cmp = (a, b) => { for (let i = 0; i < a.length; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; };
  const ordenados = sem.map(c => ({ c, k: chaveOrdem(c) })).sort((x, y) => cmp(x.k, y.k)).map(x => x.c);
  transacao(db, () => { for (const c of ordenados) db.prepare('UPDATE conteudos SET codigo = ? WHERE id = ? AND codigo IS NULL').run(proximoCodigoMaterial(db, c.modulo), c.id); });
  return ordenados.length;
}

// Questões sem nenhuma versão registrada (ex.: AT-9001 da carga base): registra o snapshot da versão vigente. Idempotente.
function garantirSnapshotsQuestoes(db) {
  const sem = db.prepare('SELECT * FROM questoes q WHERE NOT EXISTS (SELECT 1 FROM questao_versoes v WHERE v.questao_id = q.id AND v.versao = q.versao)').all();
  if (!sem.length) return 0;
  const t = agora();
  transacao(db, () => { for (const q of sem) db.prepare('INSERT OR IGNORE INTO questao_versoes (questao_id, versao, snapshot, quando) VALUES (?,?,?,?)').run(q.id, q.versao, JSON.stringify(q), t); });
  return sem.length;
}

// Chamado na inicialização (depois de toda a carga preliminar) e antes de exportar/importar.
function garantir(db) {
  const nos = garantirChaves(db), materiais = garantirCodigos(db), snapshots = garantirSnapshotsQuestoes(db);
  if (nos || materiais || snapshots) gravarConfig(db, 'acad_identidade', { ...obterConfig(db, 'acad_identidade', {}), ultima: agora(), nos, materiais, snapshots });
  return { nos, materiais, snapshots };
}

// Relatório SOMENTE LEITURA de colisões (para conferir uma base antes da migração): calcula as chaves como a exportação RC1.
function relatorioColisoes(db) {
  const escolas = db.prepare('SELECT id, codigo FROM acad_escolas ORDER BY ordem, codigo').all();
  const nos = db.prepare(`SELECT id, escola_id, pai_id, nivel, titulo, ordem, criado_em, status, modelo FROM acad_nos ${ORDEM_IRMAOS}`).all();
  const filhos = new Map(); for (const n of nos) { const k = n.pai_id || ''; if (!filhos.has(k)) filhos.set(k, []); filhos.get(k).push(n); }
  const chave = new Map(), porChave = new Map();
  const marcar = (n, base) => { const k = `${base}/${n.nivel}:${slug(n.titulo)}`; chave.set(n.id, k); if (!porChave.has(k)) porChave.set(k, []); porChave.get(k).push(n); (filhos.get(n.id) || []).forEach(f => marcar(f, k)); };
  for (const e of escolas) (filhos.get('') || []).filter(n => n.escola_id === e.id).forEach(n => marcar(n, e.codigo));
  const colisoes = [...porChave.entries()].filter(([, l]) => l.length > 1).map(([k, l]) => ({ chave: k, itens: l.map(n => ({ nivel: n.nivel, titulo: n.titulo, status: n.status, modelo: !!n.modelo })) }));
  const orfaos = nos.filter(n => !chave.has(n.id)).length;
  const conteudos = db.prepare('SELECT COUNT(*) n FROM conteudos').get().n;
  return { nos: nos.length, chaves: chave.size, distintas: porChave.size, colisoes, orfaos, conteudos, questoes: db.prepare('SELECT COUNT(*) n FROM questoes').get().n };
}

module.exports = { slug, prefixoMaterial, RE_CHAVE, RE_CODIGO_MATERIAL, chaveLivre, chaveBase, garantirChaveDe, garantirChaves, proximoCodigoMaterial, garantirCodigos, garantirSnapshotsQuestoes, garantir, relatorioColisoes, registrarColisao };
