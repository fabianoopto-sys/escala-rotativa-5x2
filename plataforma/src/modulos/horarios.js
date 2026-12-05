'use strict';
// Horários de almoço configuráveis (BETA 0.5). Precedência, do mais específico ao mais geral:
// 1) escala importada (equipe/intervalo do dia) • 2) calendário especial (data) do funcionário • 3) calendário especial da loja/equipe
// 4) funcionário • 5) equipe + dia da semana • 6) equipe • 7) padrão provisório da configuração "times" (sinalizado).
// Sempre dentro da vigência. Valores reais dependem de validação administrativa (nenhuma regra trabalhista é alterada aqui).
const { agora, novoId, obterConfig } = require('../db');
const { erro } = require('../http');
const D = require('../util/datas');

const HH = /^([01]\d|2[0-3]):[0-5]\d$/;
const PADRAO_TIMES = { '1': '11:00-13:00', '2': '13:00-15:00' };
const min = h => { const [a, b] = String(h).split(':').map(Number); return a * 60 + b; };

function validar(c) {
  if (!HH.test(c.inicio || '') || !HH.test(c.fim || '') || min(c.inicio) >= min(c.fim)) throw erro(400, 'Informe início e fim válidos (HH:MM, início antes do fim).');
  if (min(c.fim) - min(c.inicio) > 180) throw erro(400, 'Faixa de almoço acima de 3 horas: confira os horários.');
  if (!D.valida(c.vigencia_inicio || '')) throw erro(400, 'Informe o início da vigência.');
  if (c.vigencia_fim && (!D.valida(c.vigencia_fim) || c.vigencia_fim < c.vigencia_inicio)) throw erro(400, 'Fim da vigência inválido.');
  if (c.equipe && !['1', '2'].includes(String(c.equipe))) throw erro(400, 'Equipe inválida (A ou B).');
  if (c.dia_semana != null && c.dia_semana !== '' && !(Number(c.dia_semana) >= 0 && Number(c.dia_semana) <= 6)) throw erro(400, 'Dia da semana inválido.');
  if (c.data_especial && !D.valida(c.data_especial)) throw erro(400, 'Data especial inválida.');
  if (!c.estabelecimento_id && !c.funcionario_id) throw erro(400, 'Informe o estabelecimento ou o funcionário.');
}

function salvar(db, c, usuario) {
  validar(c);
  const id = novoId();
  db.prepare(`INSERT INTO horarios_almoco (id, estabelecimento_id, equipe, dia_semana, funcionario_id, data_especial, inicio, fim, vigencia_inicio, vigencia_fim, provisorio, observacao, criado_por, criado_em)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, c.estabelecimento_id || null, c.equipe ? String(c.equipe) : null, c.dia_semana === '' || c.dia_semana == null ? null : Number(c.dia_semana),
    c.funcionario_id || null, c.data_especial || null, c.inicio, c.fim, c.vigencia_inicio, c.vigencia_fim || null, c.provisorio === false ? 0 : 1, String(c.observacao || '').trim() || null, usuario?.id || null, agora());
  return db.prepare('SELECT * FROM horarios_almoco WHERE id = ?').get(id);
}

// Encerrar vigência (alteração de vigência sem apagar o histórico).
function encerrar(db, id, fim) {
  const h = db.prepare('SELECT * FROM horarios_almoco WHERE id = ?').get(id); if (!h) throw erro(404, 'Horário não encontrado.');
  if (!D.valida(fim || '') || fim < h.vigencia_inicio) throw erro(400, 'Data de encerramento inválida.');
  db.prepare('UPDATE horarios_almoco SET vigencia_fim = ? WHERE id = ?').run(fim, id);
  return db.prepare('SELECT * FROM horarios_almoco WHERE id = ?').get(id);
}

function listar(db, estabelecimentoId = null) {
  return db.prepare(`SELECT h.*, f.nome AS funcionario FROM horarios_almoco h LEFT JOIN funcionarios f ON f.id = h.funcionario_id
    WHERE ? IS NULL OR h.estabelecimento_id = ? OR f.estabelecimento_id = ? ORDER BY h.vigencia_inicio DESC, h.criado_em DESC`).all(estabelecimentoId, estabelecimentoId, estabelecimentoId);
}

// Resolve a faixa de almoço de um funcionário numa data. Retorna null se a pessoa não tem equipe nem horário próprio.
function resolver(db, f, data, { diaEscala } = {}) {
  const esc = diaEscala !== undefined ? diaEscala : db.prepare('SELECT * FROM escala_dias WHERE funcionario_id = ? AND data = ?').get(f.id, data);
  const intervalo = esc?.intervalo_min ?? f.jornada_intervalo_min ?? null;
  const fx = (inicio, fim, origem, provisorio, extra = {}) => ({ inicio, fim, origem, provisorio: !!provisorio, intervaloMin: intervalo, duracaoFaixa: min(fim) - min(inicio),
    posicaoExata: intervalo == null || intervalo >= min(fim) - min(inicio), ...extra });
  if (esc?.almoco_inicio && esc?.almoco_fim) return fx(esc.almoco_inicio, esc.almoco_fim, 'escala', false);
  const equipe = esc?.equipe || f.time_almoco || null;
  const cands = db.prepare(`SELECT * FROM horarios_almoco WHERE vigencia_inicio <= ? AND (vigencia_fim IS NULL OR vigencia_fim >= ?)
    AND (funcionario_id = ? OR (funcionario_id IS NULL AND estabelecimento_id = ?))`).all(data, data, f.id, f.estabelecimento_id);
  const dow = D.diaSemana(data);
  const nivel = h => {
    if (h.data_especial && h.data_especial !== data) return -1;
    if (h.dia_semana != null && h.dia_semana !== dow) return -1;
    if (h.equipe && h.equipe !== equipe) return -1;
    if (h.funcionario_id && h.data_especial) return 6;
    if (h.data_especial) return 5;
    if (h.funcionario_id) return 4;
    if (h.equipe && h.dia_semana != null) return 3;
    if (h.equipe) return 2;
    if (h.dia_semana != null) return 1;
    return 0;
  };
  const melhor = cands.map(h => ({ h, n: nivel(h) })).filter(x => x.n >= 0 && (x.h.equipe || x.h.funcionario_id || x.h.data_especial || equipe))
    .sort((a, b) => b.n - a.n || b.h.vigencia_inicio.localeCompare(a.h.vigencia_inicio) || b.h.criado_em.localeCompare(a.h.criado_em))[0];
  const ORIG = { 6: 'calendario_especial_funcionario', 5: 'calendario_especial', 4: 'funcionario', 3: 'equipe_dia', 2: 'equipe', 1: 'loja_dia', 0: 'loja' };
  if (melhor) return fx(melhor.h.inicio, melhor.h.fim, ORIG[melhor.n], melhor.h.provisorio, { horarioId: melhor.h.id });
  if (!equipe) return null;
  const t = { ...PADRAO_TIMES, ...obterConfig(db, 'times', {}) }[equipe];
  if (!t) return null;
  const [a, b] = t.split('-');
  return fx(a, b, 'padrao_provisorio', true);
}

const ORIGENS = { escala: 'Escala importada', calendario_especial_funcionario: 'Calendário especial (funcionário)', calendario_especial: 'Calendário especial', funcionario: 'Horário do funcionário',
  equipe_dia: 'Equipe e dia da semana', equipe: 'Equipe', loja_dia: 'Loja e dia da semana', loja: 'Loja', padrao_provisorio: 'Padrão provisório (11–13 / 13–15)' };

module.exports = { salvar, encerrar, listar, resolver, validar, ORIGENS, PADRAO_TIMES, min };
