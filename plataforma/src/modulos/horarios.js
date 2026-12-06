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
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// Jornada padrão das semanas normais (configurável, PROVISÓRIA, condicionada à CCT definitiva). Sem retroatividade:
// vale só a partir de vigencia_inicio; antes disso continuam o cadastro, a escala e o padrão anterior.
const JORNADA_PADRAO = { vigencia_inicio: '2026-12-16', entrada: '08:00', saida: '18:00', intervaloMin: 96,
  equipes: { '1': '11:00-12:36', '2': '12:36-14:12' }, diasSemana: 5, provisorio: true,
  condicao: 'Previsto a partir de 16/12/2026, condicionado à convenção coletiva (CCT) definitiva.' };

function jornadaPadrao(db) {
  const c = { ...JORNADA_PADRAO, ...obterConfig(db, 'jornada_padrao', {}) };
  c.equipes = { ...JORNADA_PADRAO.equipes, ...(obterConfig(db, 'jornada_padrao', {}).equipes || {}) };
  const diaria = min(c.saida) - min(c.entrada) - c.intervaloMin;
  return { ...c, jornadaDiariaMin: diaria, jornadaSemanalMin: diaria * c.diasSemana, coberturaEquipes: cobertura(c) };
}

// Barras derivadas dos dados: quem atende em cada faixa do dia (nunca valores fixos na interface).
function cobertura(c) {
  const marcos = new Set([min(c.entrada), min(c.saida)]);
  const alm = Object.fromEntries(Object.entries(c.equipes).map(([k, v]) => { const [a, b] = v.split('-').map(min); marcos.add(a); marcos.add(b); return [k, [a, b]]; }));
  const pts = [...marcos].filter(m => m >= min(c.entrada) && m <= min(c.saida)).sort((a, b) => a - b), faixas = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const atendem = Object.keys(alm).filter(k => !(a >= alm[k][0] && b <= alm[k][1]));
    faixas.push({ inicio: hhmm(a), fim: hhmm(b), minutos: b - a, atendem, almoco: Object.keys(alm).filter(k => !atendem.includes(k)) });
  }
  return faixas;
}

function validarJornada(c) {
  const e = [];
  for (const k of ['entrada', 'saida']) if (!HH.test(c[k] || '')) e.push(`Horário de ${k} inválido.`);
  if (!D.valida(c.vigencia_inicio || '')) e.push('Início da vigência inválido.');
  if (!(Number(c.intervaloMin) >= 30 && Number(c.intervaloMin) <= 180)) e.push('Intervalo deve ficar entre 30 e 180 minutos.');
  for (const [k, v] of Object.entries(c.equipes || {})) {
    const [a, b] = String(v).split('-');
    if (!HH.test(a || '') || !HH.test(b || '') || min(a) >= min(b)) e.push(`Faixa de almoço da Equipe ${k === '1' ? 'A' : 'B'} inválida.`);
    else if (min(b) - min(a) !== Number(c.intervaloMin)) e.push(`A faixa da Equipe ${k === '1' ? 'A' : 'B'} (${v}) não corresponde ao intervalo de ${c.intervaloMin} min.`);
    else if (min(a) < min(c.entrada) || min(b) > min(c.saida)) e.push(`A faixa da Equipe ${k === '1' ? 'A' : 'B'} fica fora da jornada.`);
  }
  if (e.length) throw erro(400, e.join(' '));
}

// Cria (uma única vez) as faixas de almoço da jornada padrão em cada loja, com vigência futura e marcadas como provisórias.
function garantirPadraoJornada(db) {
  if (obterConfig(db, 'jornada_padrao_aplicada_v1', null)) return;
  const c = jornadaPadrao(db), lojas = db.prepare('SELECT id FROM estabelecimentos').all();
  if (!lojas.length) return; // sem lojas ainda (implantação): aplica quando houver
  for (const est of lojas)
    for (const [eq, faixa] of Object.entries(c.equipes)) {
      const [inicio, fim] = faixa.split('-');
      const ja = db.prepare('SELECT 1 FROM horarios_almoco WHERE estabelecimento_id = ? AND equipe = ? AND funcionario_id IS NULL AND data_especial IS NULL AND dia_semana IS NULL AND vigencia_inicio = ?').get(est.id, eq, c.vigencia_inicio);
      if (!ja) db.prepare(`INSERT INTO horarios_almoco (id, estabelecimento_id, equipe, inicio, fim, vigencia_inicio, provisorio, observacao, criado_em) VALUES (?,?,?,?,?,?,1,?,?)`)
        .run(novoId(), est.id, eq, inicio, fim, c.vigencia_inicio, `Jornada padrão das semanas normais (${c.entrada}–${c.saida}, intervalo ${c.intervaloMin} min). ${c.condicao}`, agora());
    }
  require('../db').gravarConfig(db, 'jornada_padrao_aplicada_v1', { em: agora() });
}

// Jornada de uma pessoa numa data: escala do dia > cadastro > padrão provisório (só dentro da vigência).
function resolverJornada(db, f, data, esc) {
  if (esc?.entrada && esc?.saida) return { entrada: esc.entrada, saida: esc.saida, origem: 'escala', provisorio: false };
  if (f.jornada_entrada && f.jornada_saida) return { entrada: f.jornada_entrada, saida: f.jornada_saida, origem: 'cadastro', provisorio: false };
  const c = jornadaPadrao(db);
  if (data >= c.vigencia_inicio) return { entrada: c.entrada, saida: c.saida, origem: 'padrao_provisorio', provisorio: true };
  return null;
}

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

module.exports = { salvar, encerrar, listar, resolver, validar, ORIGENS, PADRAO_TIMES, min, JORNADA_PADRAO, jornadaPadrao, validarJornada, garantirPadraoJornada, resolverJornada, cobertura };
