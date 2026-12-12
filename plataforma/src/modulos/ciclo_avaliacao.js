'use strict';
// Academia 2.4 — ciclo de avaliação TRIMESTRAL por funcionário (decisão de 11/12/2026).
// Somente leitura: mostra, para cada trimestre, quais etapas já têm registro — prova, prática observada, observação da
// gerência e devolutiva (feedback educativo). Não calcula nota nova, não ranqueia e não altera o ICP nem a carreira.
const { erro } = require('../http');

const ETAPAS = [
  { id: 'prova', titulo: 'Prova', quem: 'Colaborador (prova liberada pela gestão)' },
  { id: 'pratica', titulo: 'Prática observada', quem: 'Gerência ou avaliador' },
  { id: 'observacao', titulo: 'Observação da gerência', quem: 'Gerência' },
  { id: 'devolutiva', titulo: 'Devolutiva (feedback)', quem: 'Gerência; o colaborador registra ciência' },
];

// '2026-12-11' → { id: '2026-T4', inicio: '2026-10-01', fim: '2026-12-31' }
function trimestre(data) {
  const m = /^(\d{4})-(\d{2})/.exec(String(data || ''));
  if (!m) throw erro(400, 'Data inválida.');
  const t = Math.floor((Number(m[2]) - 1) / 3) + 1;
  return periodo(`${m[1]}-T${t}`);
}
function periodo(id) {
  const m = /^(\d{4})-T([1-4])$/.exec(String(id || ''));
  if (!m) throw erro(400, 'Trimestre inválido (use AAAA-T1 a AAAA-T4).');
  const ano = Number(m[1]), t = Number(m[2]), mi = (t - 1) * 3 + 1, mf = mi + 2;
  const ultimo = new Date(Date.UTC(ano, mf, 0)).getUTCDate();
  const p2 = n => String(n).padStart(2, '0');
  return { id: `${ano}-T${t}`, inicio: `${ano}-${p2(mi)}-01`, fim: `${ano}-${p2(mf)}-${p2(ultimo)}`, rotulo: `${t}º trimestre de ${ano}` };
}
const anterior = id => { const m = /^(\d{4})-T([1-4])$/.exec(id); const t = Number(m[2]); return t === 1 ? `${Number(m[1]) - 1}-T4` : `${m[1]}-T${t - 1}`; };

// Etapas de um funcionário no trimestre (datas e quantidades; nunca notas nem conteúdo).
function etapasDe(db, funcionarioId, p) {
  const entre = 'BETWEEN ? AND ?', a = p.inicio, b = p.fim + 'T23:59:59.999Z';
  const um = (sql, ...x) => db.prepare(sql).get(...x);
  const prova = um(`SELECT COUNT(*) n, MAX(finalizada_em) ult FROM provas WHERE funcionario_id = ? AND status = 'finalizada' AND tipo <> 'diagnostica' AND finalizada_em ${entre}`, funcionarioId, a, b);
  const praticaAv = um(`SELECT COUNT(*) n, MAX(concluida_em) ult FROM avaliacoes_observadas WHERE funcionario_id = ? AND tipo = 'pratica' AND status = 'concluida' AND concluida_em ${entre}`, funcionarioId, a, b);
  const praticaCurso = um(`SELECT COUNT(*) n, MAX(concluida_em) ult FROM acad_praticas WHERE funcionario_id = ? AND status = 'concluida' AND concluida_em ${entre}`, funcionarioId, a, b);
  const obs = um(`SELECT COUNT(*) n, MAX(concluida_em) ult FROM avaliacoes_observadas WHERE funcionario_id = ? AND tipo = 'gerencia' AND status = 'concluida' AND concluida_em ${entre}`, funcionarioId, a, b);
  const fb = um(`SELECT COUNT(*) n, MAX(registrado_em) ult, SUM(CASE WHEN ciencia_em IS NULL THEN 1 ELSE 0 END) sem_ciencia FROM auto_feedbacks WHERE funcionario_id = ? AND registrado_em ${entre}`, funcionarioId, a, b);
  const maior = (...v) => v.filter(Boolean).sort().pop() || null;
  const e = {
    prova: { feito: prova.n > 0, quantidade: prova.n, ultima: prova.ult },
    pratica: { feito: praticaAv.n + praticaCurso.n > 0, quantidade: praticaAv.n + praticaCurso.n, ultima: maior(praticaAv.ult, praticaCurso.ult) },
    observacao: { feito: obs.n > 0, quantidade: obs.n, ultima: obs.ult },
    devolutiva: { feito: fb.n > 0, quantidade: fb.n, ultima: fb.ult, sem_ciencia: fb.sem_ciencia || 0 },
  };
  const feitas = ETAPAS.filter(x => e[x.id].feito).length;
  return { etapas: e, feitas, total: ETAPAS.length, situacao: feitas === ETAPAS.length ? 'completo' : feitas ? 'em_andamento' : 'nao_iniciado' };
}

// Painel da gestão: funcionários ativos do escopo de loja, situação do ciclo no trimestre. Sem números de desempenho.
function painel(db, { trimestre: id, lojas = null, hoje = new Date().toISOString().slice(0, 10) } = {}) {
  const p = id ? periodo(id) : trimestre(hoje);
  const args = [], f = lojas ? `AND f.estabelecimento_id IN (${lojas.map(() => '?').join(',')})` : '';
  if (lojas) args.push(...lojas);
  const pessoas = db.prepare(`SELECT f.id, f.nome, e.nome loja, fn.nome funcao FROM funcionarios f JOIN estabelecimentos e ON e.id = f.estabelecimento_id
    LEFT JOIN funcoes fn ON fn.id = f.funcao_id WHERE f.ativo = 1 AND (f.admissao IS NULL OR f.admissao <= ?) ${f} ORDER BY e.nome, f.nome`).all(p.fim, ...args);
  const linhas = pessoas.map(x => ({ ...x, ...etapasDe(db, x.id, p) }));
  const conta = s => linhas.filter(l => l.situacao === s).length;
  return {
    trimestre: p, anterior: anterior(p.id), periodicidade: 'trimestral', etapas: ETAPAS, linhas,
    resumo: { pessoas: linhas.length, completos: conta('completo'), em_andamento: conta('em_andamento'), nao_iniciados: conta('nao_iniciado'),
      devolutivas_sem_ciencia: linhas.reduce((s, l) => s + l.etapas.devolutiva.sem_ciencia, 0) },
    observacao: 'O ciclo mostra só quais etapas têm registro no trimestre. Não é nota, não é ranking e não decide promoção, salário ou desligamento.',
  };
}

// Visão do próprio colaborador: trimestre atual e anterior.
function meu(db, funcionarioId, { hoje = new Date().toISOString().slice(0, 10) } = {}) {
  const atual = trimestre(hoje), ant = periodo(anterior(atual.id));
  return { periodicidade: 'trimestral', etapas: ETAPAS, atual: { trimestre: atual, ...etapasDe(db, funcionarioId, atual) }, anterior: { trimestre: ant, ...etapasDe(db, funcionarioId, ant) } };
}

module.exports = { ETAPAS, trimestre, periodo, anterior, etapasDe, painel, meu };
