'use strict';
// Matriz pedagógica (BETA 0.8): define, com vigência e justificativa, se uma escola, trilha ou curso é obrigatório, recomendado,
// opcional ou não aplicável para uma função, loja, função + loja ou pessoa.
// Precedência (da mais específica): pessoa > função + loja > função > loja > todos; e, no mesmo alvo, curso > trilha > escola;
// empate → regra mais recente. Sem regra, vale a configuração do próprio curso (funções/obrigatório/competências).
// Opcional e não aplicável nunca penalizam: não entram em pendências nem em indicadores de cumprimento.
const { agora, novoId, obterConfig, gravarConfig, transacao } = require('../db');
const { erro } = require('../http');
const D = require('../util/datas');

const APLICACOES = { obrigatorio: 'Obrigatório', recomendado: 'Recomendado', opcional: 'Opcional', nao_aplicavel: 'Não aplicável' };

function validar(db, r) {
  if (!APLICACOES[r.aplicacao]) throw erro(400, 'Aplicação inválida (obrigatório, recomendado, opcional ou não aplicável).');
  if (!!r.escola_id === !!r.no_id) throw erro(400, 'Informe a escola OU a trilha/curso.');
  if (r.escola_id && !db.prepare('SELECT 1 FROM acad_escolas WHERE id = ?').get(r.escola_id)) throw erro(400, 'Escola inexistente.');
  if (r.no_id) { const n = db.prepare('SELECT nivel, modelo FROM acad_nos WHERE id = ?').get(r.no_id); if (!n || n.modelo || !['trilha', 'curso'].includes(n.nivel)) throw erro(400, 'Escolha uma trilha ou um curso (não modelos).'); }
  if (r.funcao_id && !db.prepare('SELECT 1 FROM funcoes WHERE id = ?').get(r.funcao_id)) throw erro(400, 'Função inexistente.');
  if (r.estabelecimento_id && !db.prepare('SELECT 1 FROM estabelecimentos WHERE id = ?').get(r.estabelecimento_id)) throw erro(400, 'Loja inexistente.');
  if (r.funcionario_id && !db.prepare('SELECT 1 FROM funcionarios WHERE id = ?').get(r.funcionario_id)) throw erro(400, 'Funcionário inexistente.');
  if (r.funcionario_id && (r.funcao_id || r.estabelecimento_id)) throw erro(400, 'Regra individual vale só para a pessoa (não combine com função ou loja).');
  if (!D.valida(r.vigencia_inicio || '')) throw erro(400, 'Informe o início da vigência.');
  if (String(r.justificativa || '').trim().length < 10) throw erro(400, 'Justifique a regra (pelo menos 10 caracteres).');
}
function salvar(db, r, usuario, { preliminar = false } = {}) {
  validar(db, r);
  const id = novoId();
  db.prepare(`INSERT INTO acad_matriz (id, escola_id, no_id, funcao_id, estabelecimento_id, funcionario_id, aplicacao, vigencia_inicio, justificativa, preliminar, criado_por, criado_em)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, r.escola_id || null, r.no_id || null, r.funcao_id || null, r.estabelecimento_id || null, r.funcionario_id || null, r.aplicacao,
    r.vigencia_inicio, String(r.justificativa).trim().slice(0, 500), preliminar ? 1 : 0, usuario?.id || null, agora());
  return db.prepare('SELECT * FROM acad_matriz WHERE id = ?').get(id);
}
function encerrar(db, id, fim, usuario) {
  const r = db.prepare('SELECT * FROM acad_matriz WHERE id = ?').get(id); if (!r) throw erro(404, 'Regra não encontrada.');
  if (r.vigencia_fim) throw erro(409, 'Regra já encerrada.');
  if (!D.valida(fim || '') || fim < r.vigencia_inicio) throw erro(400, 'Data de encerramento inválida.');
  db.prepare('UPDATE acad_matriz SET vigencia_fim = ?, encerrado_por = ?, encerrado_em = ? WHERE id = ?').run(fim, usuario?.id || null, agora(), id);
  return db.prepare('SELECT * FROM acad_matriz WHERE id = ?').get(id);
}
function listar(db) {
  return db.prepare(`SELECT m.*, e.nome AS escola, n.titulo AS no_titulo, n.nivel AS no_nivel, fu.nome AS funcao, es.nome AS loja, f.nome AS funcionario
    FROM acad_matriz m LEFT JOIN acad_escolas e ON e.id = m.escola_id LEFT JOIN acad_nos n ON n.id = m.no_id LEFT JOIN funcoes fu ON fu.id = m.funcao_id
    LEFT JOIN estabelecimentos es ON es.id = m.estabelecimento_id LEFT JOIN funcionarios f ON f.id = m.funcionario_id ORDER BY m.vigencia_fim IS NOT NULL, m.criado_em DESC`).all();
}

// Regra vigente para uma pessoa e um curso numa data. f: funcionário (com funções), curso: nó; cadeia: ids [curso, trilha...].
function resolver(db, f, funcoes, curso, cadeia, data = D.hoje()) {
  const regras = db.prepare(`SELECT * FROM acad_matriz WHERE vigencia_inicio <= ? AND (vigencia_fim IS NULL OR vigencia_fim >= ?) AND (escola_id = ? OR no_id IN (${cadeia.map(() => '?').join(',')}))`)
    .all(data, data, curso.escola_id, ...cadeia);
  let melhor = null, pontos = -1;
  for (const r of regras) {
    if (r.funcionario_id && r.funcionario_id !== f.id) continue;
    if (r.funcao_id && !funcoes.has(r.funcao_id)) continue;
    if (r.estabelecimento_id && r.estabelecimento_id !== f.estabelecimento_id) continue;
    const alvo = r.funcionario_id ? 1000 : (r.funcao_id && r.estabelecimento_id ? 300 : r.funcao_id ? 200 : r.estabelecimento_id ? 100 : 0);
    const objeto = r.no_id ? (r.no_id === curso.id ? 30 : 20) : 10;
    const p = alvo + objeto;
    if (p > pontos || (p === pontos && (r.vigencia_inicio > melhor.vigencia_inicio || (r.vigencia_inicio === melhor.vigencia_inicio && r.criado_em > melhor.criado_em)))) { melhor = r; pontos = p; }
  }
  return melhor;
}

// Regras iniciais PRELIMINARES (§12), criadas uma única vez e sinalizadas; sujeitas à validação pedagógica.
function garantirRegrasIniciais(db) {
  if (obterConfig(db, 'acad_matriz_v1', null)) return;
  const esc = Object.fromEntries(db.prepare('SELECT codigo, id FROM acad_escolas').all().map(e => [e.codigo, e.id]));
  const fn = Object.fromEntries(db.prepare('SELECT nome, id FROM funcoes').all().map(f => [f.nome, f.id]));
  const lojas = db.prepare('SELECT id, segmentos FROM estabelecimentos').all();
  if (!esc.cultura || !lojas.length) return; // estrutura ainda não criada (implantação)
  const vig = '2026-01-01', J = 'Regra inicial preliminar (matriz pedagógica §12), sujeita à validação pedagógica.';
  const r = (o) => salvar(db, { vigencia_inicio: vig, justificativa: J, ...o }, null, { preliminar: true });
  transacao(db, () => {
    r({ escola_id: esc.cultura, aplicacao: 'obrigatorio' });       // universal: todas as funções
    r({ escola_id: esc.atendimento, aplicacao: 'obrigatorio' });   // universal: todas as funções
    for (const f of ['Gerente', 'Sub Gerente']) if (fn[f]) r({ escola_id: esc.lideranca, funcao_id: fn[f], aplicacao: 'obrigatorio' });
    for (const e of ['vendas', 'optica', 'joalheria', 'relojoaria']) for (const f of ['Vendedor', 'Gerente', 'Sub Gerente']) if (esc[e] && fn[f]) r({ escola_id: esc[e], funcao_id: fn[f], aplicacao: 'recomendado' });
    // Mundial Home (decoração/UD): não aplicável onde a loja não tem o segmento — nunca obrigar segmento inexistente.
    for (const l of lojas) {
      const temDecoracao = (JSON.parse(l.segmentos || '[]') || []).includes('Decoração');
      if (esc.home) r({ escola_id: esc.home, estabelecimento_id: l.id, aplicacao: temDecoracao ? 'recomendado' : 'nao_aplicavel' });
    }
  });
  gravarConfig(db, 'acad_matriz_v1', { em: agora() });
}

module.exports = { APLICACOES, validar, salvar, encerrar, listar, resolver, garantirRegrasIniciais };
