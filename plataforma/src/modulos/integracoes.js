'use strict';
/*
 * Integrações de ponto (Easydots) e ERP (Five).
 * NENHUM endpoint, formato ou permissão de API foi presumido: aguardamos a documentação oficial dos fornecedores.
 * Disponível agora: importação Excel/CSV com modelo próprio, correspondência de funcionários e comparação escala × ponto.
 * Os registros oficiais de ponto NUNCA são alterados; ausência de marcação NUNCA é tratada como falta injustificada.
 */
const D = require('../util/datas');
const { agora, novoId, transacao, obterConfig } = require('../db');
const { erro } = require('../http');

// Contrato que qualquer adaptador de ponto deve cumprir.
class AdaptadorPonto {
  get nome() { return 'abstrato'; }
  async listarRegistros(/* inicio, fim */) { throw new Error('Não implementado'); }
}
class AdaptadorEasydotsApi extends AdaptadorPonto {
  get nome() { return 'easydots_api'; }
  async listarRegistros() { throw new Error('Integração por API da Easydots aguardando documentação oficial do fornecedor (endpoints, autenticação e formato).'); }
}
class AdaptadorPontoArquivo extends AdaptadorPonto {
  constructor(linhas) { super(); this.linhas = linhas; }
  get nome() { return 'arquivo'; }
  async listarRegistros() { return lerLinhasPonto(this.linhas); }
}
class AdaptadorErpFive {
  get nome() { return 'erp_five'; }
  async consultar() { throw new Error('Integração com o ERP Five aguardando documentação; nenhum acesso ao banco real é feito.'); }
}

const COLUNAS_PONTO = ['matricula_externa', 'data', 'marcacoes'];
const modeloPonto = () => [COLUNAS_PONTO, ['1001', '02/03/2026', '08:00;12:00;13:36;18:00'], ['1002', '02/03/2026', '']];

function lerLinhasPonto(linhas) {
  if (!linhas.length) throw erro(400, 'Arquivo vazio.');
  const cab = linhas[0].map(c => String(c).trim().toLowerCase());
  for (const c of COLUNAS_PONTO) if (!cab.includes(c)) throw erro(400, `Coluna obrigatória ausente: ${c}. Use o modelo de importação.`);
  return linhas.slice(1).map((l, i) => {
    const v = n => String(l[cab.indexOf(n)] ?? '').trim();
    const data = D.valida(v('data')) ? v('data') : D.deBr(v('data'));
    const marcacoes = v('marcacoes') ? v('marcacoes').split(/[;|\s]+/).filter(Boolean) : [];
    const erros = [];
    if (!v('matricula_externa')) erros.push('Matrícula vazia.');
    if (!data) erros.push('Data inválida.');
    if (marcacoes.some(m => !/^([01]\d|2[0-3]):[0-5]\d$/.test(m))) erros.push('Marcação com horário inválido.');
    return { linha: i + 2, externo: v('matricula_externa'), data, marcacoes, erros };
  });
}

function importarPonto(db, registros, { sistema = 'easydots', aplicar = false } = {}) {
  const lote = novoId(), mapa = new Map(db.prepare('SELECT externo_id, funcionario_id FROM ponto_mapeamento WHERE sistema = ?').all(sistema).map(r => [r.externo_id, r.funcionario_id]));
  const linhas = registros.map(r => ({ ...r, funcionario_id: mapa.get(r.externo) || null, situacao: r.erros.length ? 'erro' : !mapa.get(r.externo) ? 'sem_correspondencia' : 'ok' }));
  const vistos = new Set();
  for (const r of linhas.filter(x => x.situacao === 'ok')) {
    const k = `${r.funcionario_id}|${r.data}`;
    if (vistos.has(k) || db.prepare('SELECT 1 FROM ponto_registros WHERE funcionario_id = ? AND data = ? AND origem = ?').get(r.funcionario_id, r.data, sistema)) r.situacao = 'duplicado';
    vistos.add(k);
  }
  const resumo = Object.fromEntries(['ok', 'erro', 'sem_correspondencia', 'duplicado'].map(s => [s, linhas.filter(l => l.situacao === s).length]));
  if (!aplicar) return { previa: true, resumo, linhas };
  transacao(db, () => {
    for (const r of linhas.filter(x => x.situacao === 'ok'))
      db.prepare('INSERT INTO ponto_registros (id, funcionario_id, data, marcacoes, origem, situacao, importado_em, lote) VALUES (?,?,?,?,?,?,?,?)')
        .run(novoId(), r.funcionario_id, r.data, JSON.stringify(r.marcacoes), sistema, r.marcacoes.length % 2 ? 'sincronizacao_pendente' : 'importado', agora(), lote);
  });
  return { previa: false, resumo, lote };
}

function mapear(db, { sistema = 'easydots', externoId, funcionarioId }) {
  if (!externoId || !db.prepare('SELECT 1 FROM funcionarios WHERE id = ?').get(funcionarioId)) throw erro(400, 'Correspondência inválida.');
  db.prepare('INSERT INTO ponto_mapeamento (sistema, externo_id, funcionario_id) VALUES (?,?,?) ON CONFLICT(sistema, externo_id) DO UPDATE SET funcionario_id = excluded.funcionario_id').run(sistema, String(externoId), funcionarioId);
  return { ok: true };
}

// Divergências escala × ponto: somente para verificação (nunca conclusão automática de falta).
function divergencias(db, { inicio, fim, estabelecimentoId = null }) {
  const funcs = db.prepare(`SELECT * FROM funcionarios WHERE ativo = 1 ${estabelecimentoId ? 'AND estabelecimento_id = ?' : ''}`).all(...(estabelecimentoId ? [estabelecimentoId] : []));
  const times = obterConfig(db, 'times', { '1': '11:00-13:00', '2': '13:00-15:00' });
  const out = [];
  const semanas = {}, escalaDe = f => (semanas[f.estabelecimento_id] ??= require('./cadastro').semanasLegado(db, f.estabelecimento_id));
  for (const f of funcs) for (let d = inicio; d <= fim; d = D.somarDias(d, 1)) {
    const escala = escalaDe(f);
    const idx = (D.diaSemana(d) + 6) % 7, seg = D.somarDias(d, -idx);
    const previsto = escala && f.id_escala_5x2 ? escala['Local|' + seg]?.rows?.[f.id_escala_5x2]?.[idx] : null;
    if (!previsto) continue;
    const reg = db.prepare('SELECT * FROM ponto_registros WHERE funcionario_id = ? AND data = ?').get(f.id, d);
    const marc = reg ? JSON.parse(reg.marcacoes) : [];
    if (previsto === 'T' && !marc.length) out.push({ funcionario: f.nome, data: d, tipo: 'sem_marcacao', texto: 'Previsto para trabalhar e sem marcação importada: verificar sincronização, atestado ou justificativa. Não é falta presumida.' });
    if (previsto !== 'T' && marc.length) out.push({ funcionario: f.nome, data: d, tipo: 'marcacao_em_folga', texto: `Marcação em dia previsto como "${previsto}": verificar troca de folga autorizada.` });
    if (marc.length % 2) out.push({ funcionario: f.nome, data: d, tipo: 'marcacao_impar', texto: 'Número ímpar de marcações: registro pendente na origem.' });
    if (marc.length >= 4 && f.time_almoco && times[f.time_almoco]) {
      const [a, b] = times[f.time_almoco].split('-');
      if (marc[1] < a || marc[2] > b) out.push({ funcionario: f.nome, data: d, tipo: 'almoco_fora_da_faixa', texto: `Almoço ${marc[1]}–${marc[2]} fora da faixa da Equipe ${f.time_almoco === '1' ? 'A' : 'B'} (${a}–${b}).` });
    }
  }
  return out;
}

module.exports = { AdaptadorPonto, AdaptadorEasydotsApi, AdaptadorPontoArquivo, AdaptadorErpFive, COLUNAS_PONTO, modeloPonto, lerLinhasPonto, importarPonto, mapear, divergencias };
