'use strict';
// Integração de LEITURA com a Escala 5×2 (BETA 0.5): importação e sincronização controlada a partir do backup JSON exportado pela escala.
// A escala oficial e seus dados não são alterados. Não cria cadastros (sem duplicidade): correspondência por identificador da escala;
// nome igual só gera SUGESTÃO, que o administrador confirma. Divergências e registros sem correspondência são listados.
// Códigos dos dias na escala: T trabalho • F folga (a escala não distingue DSR do segundo dia de folga) • H dispensado por feriado
// • V férias • L licença/afastamento • A dispensa/banco de horas/treinamento externo.
const crypto = require('node:crypto');
const { agora, novoId, transacao, json, obterConfig } = require('../db');
const { erro } = require('../http');
const D = require('../util/datas');
const P = require('./parametros_agenda');

const CODIGOS = { T: 'trabalho', F: 'folga', H: 'feriado', V: 'ferias', L: 'ausencia', A: 'ausencia' };
const OCORRENCIA = { F: 'Folga (DSR ou segundo dia de folga — não distinguido pela escala)', H: 'Dispensado pelo feriado', V: 'Férias', L: 'Licença / afastamento', A: 'Dispensa autorizada / banco de horas / treinamento externo' };
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const HH = /^([01]\d|2[0-3]):[0-5]\d$/;

function lerBackup(texto) {
  let st;
  try { st = typeof texto === 'string' ? JSON.parse(texto) : texto; } catch { throw erro(400, 'Arquivo inválido: não é um JSON.'); }
  if (!st || !Array.isArray(st.employees) || typeof st.weeks !== 'object') throw erro(400, 'Arquivo não parece um backup da Escala 5×2 (faltam funcionários ou semanas).');
  return st;
}

function analisar(db, texto, { estabelecimentoId }) {
  const est = db.prepare('SELECT id, nome FROM estabelecimentos WHERE id = ?').get(estabelecimentoId);
  if (!est) throw erro(400, 'Estabelecimento inválido.');
  const st = lerBackup(texto), bruto = typeof texto === 'string' ? texto : JSON.stringify(texto);
  const hash = crypto.createHash('sha256').update(bruto).digest('hex');
  const cfgLoja = st.configs?.Local || Object.values(st.configs || {})[0] || {};
  const lunch = cfgLoja.teams?.enabled === false ? {} : (cfgLoja.teams?.lunch || {});
  const funcs = db.prepare('SELECT f.*, fu.nome AS funcao FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id').all();
  const daLoja = funcs.filter(f => f.estabelecimento_id === estabelecimentoId && f.ativo);
  const contIds = new Map(), contNomes = new Map();
  for (const e of st.employees) { contIds.set(String(e.id), (contIds.get(String(e.id)) || 0) + 1); contNomes.set(norm(e.name), (contNomes.get(norm(e.name)) || 0) + 1); }

  const pessoas = st.employees.map(e => {
    const idEscala = String(e.id ?? ''), nome = String(e.name || '').trim();
    const r = { idEscala, nome, funcao: e.role || '', equipe: ['1', '2'].includes(String(e.team)) ? String(e.team) : '', entrada: HH.test(e.in || '') ? e.in : null, saida: HH.test(e.out || '') ? e.out : null,
      intervalo: Number.isFinite(Number(e.break)) && e.break !== '' ? Number(e.break) : null, situacao: null, funcionario_id: null, funcionario_nome: null, divergencias: [], sugestoes: [] };
    if (!idEscala || !nome) { r.situacao = 'invalido'; r.divergencias.push('Registro sem identificador ou nome.'); return r; }
    if (contIds.get(idEscala) > 1) { r.situacao = 'duplicado'; r.divergencias.push('Identificador repetido no arquivo da escala.'); return r; }
    const vinc = funcs.filter(f => f.id_escala_5x2 === idEscala);
    if (vinc.length > 1) { r.situacao = 'duplicado'; r.divergencias.push(`Identificador vinculado a ${vinc.length} cadastros na plataforma.`); return r; }
    if (vinc.length === 1) {
      const f = vinc[0];
      if (f.estabelecimento_id !== estabelecimentoId) { r.situacao = 'divergente'; r.funcionario_id = f.id; r.funcionario_nome = f.nome; r.divergencias.push('Vinculado a um cadastro de outro estabelecimento.'); return r; }
      r.situacao = 'vinculado'; r.funcionario_id = f.id; r.funcionario_nome = f.nome;
      if (!f.ativo) r.divergencias.push('Cadastro inativo/desligado na plataforma.');
      if (norm(f.nome) !== norm(nome)) r.divergencias.push(`Nome diferente: escala "${nome}" × plataforma "${f.nome}".`);
      if ((f.time_almoco || '') !== r.equipe) r.divergencias.push(`Equipe de almoço: escala ${r.equipe ? (r.equipe === '1' ? 'A' : 'B') : '—'} × plataforma ${f.time_almoco ? (f.time_almoco === '1' ? 'A' : 'B') : '—'}.`);
      if (r.entrada && f.jornada_entrada && f.jornada_entrada !== r.entrada) r.divergencias.push(`Entrada: escala ${r.entrada} × plataforma ${f.jornada_entrada}.`);
      if (r.saida && f.jornada_saida && f.jornada_saida !== r.saida) r.divergencias.push(`Saída: escala ${r.saida} × plataforma ${f.jornada_saida}.`);
      if (r.intervalo != null && f.jornada_intervalo_min != null && Number(f.jornada_intervalo_min) !== r.intervalo) r.divergencias.push(`Intervalo: escala ${r.intervalo} min × plataforma ${f.jornada_intervalo_min} min.`);
      if (r.funcao && f.funcao && norm(f.funcao) !== norm(r.funcao)) r.divergencias.push(`Função: escala "${r.funcao}" × plataforma "${f.funcao}".`);
      return r;
    }
    // Sem vínculo: sugestão por nome (somente se única e o cadastro ainda não tem identificador da escala). Nunca vincula sozinho.
    if (contNomes.get(norm(nome)) > 1) { r.situacao = 'duplicado'; r.divergencias.push('Nome repetido no arquivo da escala: vincule manualmente.'); return r; }
    const porNome = daLoja.filter(f => norm(f.nome) === norm(nome) && !f.id_escala_5x2);
    r.situacao = porNome.length === 1 ? 'sugerido' : 'sem_correspondencia';
    r.sugestoes = porNome.map(f => ({ id: f.id, nome: f.nome }));
    if (porNome.length === 1) { r.funcionario_id = porNome[0].id; r.funcionario_nome = porNome[0].nome; }
    return r;
  });

  // Dias das semanas salvas: somente pessoas com vínculo confirmado (sugestões entram depois da confirmação).
  const porId = new Map(pessoas.filter(p => p.funcionario_id && ['vinculado', 'sugerido'].includes(p.situacao)).map(p => [p.idEscala, p]));
  const especiais = st.specialDays || {}, semanas = { validas: 0, revisar: 0 };
  for (const [k, w] of Object.entries(st.weeks || {})) { const seg = w?.week || k.split('|')[1]; if (D.valida(seg || '') && w?.rows) semanas[w.needsRegeneration || w.status === 'revisar' ? 'revisar' : 'validas']++; }
  const dias = diasDe(db, st, estabelecimentoId);
  const datas = dias.map(d => d.data).sort();
  const periodo = { inicio: datas[0] || null, fim: datas[datas.length - 1] || null };

  // Divergências de férias/ausências e feriados entre a escala e a plataforma (somente sinalização; nada é gravado automaticamente).
  const divergencias = [];
  for (const e of st.employees) {
    const p = porId.get(String(e.id)); if (!p) continue;
    for (const v of (e.vacations || []).filter(v => D.valida(v.start || '') && D.valida(v.end || ''))) {
      const tem = db.prepare("SELECT 1 FROM ferias WHERE funcionario_id = ? AND status <> 'cancelada' AND inicio <= ? AND date(inicio, '+' || (dias - 1) || ' days') >= ?").get(p.funcionario_id, v.end, v.start);
      if (!tem) divergencias.push({ tipo: 'ferias', funcionario: p.funcionario_nome, texto: `Férias na escala (${D.br(v.start)} a ${D.br(v.end)}) sem programação correspondente na plataforma.` });
    }
    for (const a of (e.absences || []).filter(v => D.valida(v.start || '') && D.valida(v.end || ''))) {
      const tem = db.prepare('SELECT 1 FROM ausencias WHERE funcionario_id = ? AND inicio <= ? AND fim >= ?').get(p.funcionario_id, a.end, a.start);
      if (!tem) divergencias.push({ tipo: 'ausencia', funcionario: p.funcionario_nome, texto: `Ausência na escala (${a.type || 'outra'}, ${D.br(a.start)} a ${D.br(a.end)}) sem registro na plataforma.` });
    }
  }
  const feriadosPlat = require('./ferias').feriadosDe(db, estabelecimentoId);
  for (const [data, nome] of Object.entries(especiais)) if (D.valida(data) && /feriado/i.test(String(nome)) && !feriadosPlat.has(data)) divergencias.push({ tipo: 'feriado', texto: `Feriado na escala (${D.br(data)} — ${nome}) não cadastrado na plataforma.` });
  const ids = new Set(pessoas.map(p => p.funcionario_id).filter(Boolean));
  const semEscala = daLoja.filter(f => !ids.has(f.id)).map(f => ({ id: f.id, nome: f.nome }));

  const ultima = db.prepare('SELECT hash FROM escala_importacoes WHERE estabelecimento_id = ? ORDER BY importado_em DESC LIMIT 1').get(estabelecimentoId);
  const contagem = Object.fromEntries(['vinculado', 'sugerido', 'sem_correspondencia', 'divergente', 'duplicado', 'invalido'].map(s => [s, pessoas.filter(p => p.situacao === s).length]));
  return { estabelecimento: est, hash, mesmoArquivo: ultima?.hash === hash, versaoEscala: st.version || st.appVersion || null, periodo, semanas, pessoas, contagem,
    dias: dias.length, divergencias, semEscala, faixasEscala: lunch };
}

// Aplicação: confirma vínculos escolhidos pelo administrador e substitui os dias do período importado (sincronização idempotente).
function aplicar(db, texto, { estabelecimentoId, usuarioId = null, vinculos = {} }) {
  return transacao(db, () => {
    const usados = new Set();
    for (const [idEscala, fid] of Object.entries(vinculos || {})) {
      if (!fid) continue;
      const f = db.prepare('SELECT id, estabelecimento_id, id_escala_5x2 FROM funcionarios WHERE id = ? AND ativo = 1').get(fid);
      if (!f || f.estabelecimento_id !== estabelecimentoId) throw erro(400, 'Vínculo inválido: o funcionário precisa ser ativo e do mesmo estabelecimento.');
      if (f.id_escala_5x2 && f.id_escala_5x2 !== String(idEscala)) throw erro(409, 'Este funcionário já está vinculado a outro identificador da escala.');
      if (usados.has(fid) || db.prepare('SELECT 1 FROM funcionarios WHERE id_escala_5x2 = ? AND id <> ?').get(String(idEscala), fid)) throw erro(409, 'Vínculo duplicado: cada pessoa da escala corresponde a um único cadastro.');
      usados.add(fid);
      db.prepare('UPDATE funcionarios SET id_escala_5x2 = ?, atualizado_em = ? WHERE id = ?').run(String(idEscala), agora(), fid);
    }
    const a = analisar(db, texto, { estabelecimentoId }); // depois dos vínculos confirmados
    const id = novoId(), st = lerBackup(texto), dias = [];
    const resumo = { contagem: a.contagem, divergencias: a.divergencias.length, semEscala: a.semEscala.length, semanas: a.semanas, dias: 0, mesmoArquivo: a.mesmoArquivo, vinculosConfirmados: usados.size };
    db.prepare('INSERT INTO escala_importacoes (id, estabelecimento_id, origem, versao_escala, hash, periodo_inicio, periodo_fim, resumo, importado_por, importado_em) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(id, estabelecimentoId, 'Escala 5×2 — backup JSON', a.versaoEscala, a.hash, a.periodo.inicio, a.periodo.fim, '{}', usuarioId, agora());
    const lista = diasDe(db, st, estabelecimentoId);
    if (a.periodo.inicio) db.prepare('DELETE FROM escala_dias WHERE estabelecimento_id = ? AND data BETWEEN ? AND ?').run(estabelecimentoId, a.periodo.inicio, a.periodo.fim);
    const ins = db.prepare(`INSERT OR REPLACE INTO escala_dias (funcionario_id, estabelecimento_id, data, situacao, codigo, entrada, saida, intervalo_min, equipe, almoco_inicio, almoco_fim, ocorrencia, importacao_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    for (const d of lista) { ins.run(d.funcionario_id, estabelecimentoId, d.data, d.situacao, d.codigo, d.entrada, d.saida, d.intervalo_min, d.equipe, d.almoco_inicio, d.almoco_fim, d.ocorrencia, id); dias.push(d); }
    resumo.dias = dias.length;
    db.prepare('UPDATE escala_importacoes SET resumo = ? WHERE id = ?').run(JSON.stringify({ ...resumo, divergenciasLista: a.divergencias.slice(0, 50), pendentes: a.pessoas.filter(p => p.situacao !== 'vinculado').map(p => ({ idEscala: p.idEscala, nome: p.nome, situacao: p.situacao })) }), id);
    return { id, ...resumo, periodo: a.periodo };
  });
}
function diasDe(db, st, estabelecimentoId) {
  const cfgLoja = st.configs?.Local || Object.values(st.configs || {})[0] || {};
  const lunch = cfgLoja.teams?.enabled === false ? {} : (cfgLoja.teams?.lunch || {});
  const vinc = new Map(db.prepare('SELECT id, id_escala_5x2 FROM funcionarios WHERE estabelecimento_id = ? AND id_escala_5x2 IS NOT NULL').all(estabelecimentoId).map(f => [f.id_escala_5x2, f.id]));
  const emp = new Map(st.employees.map(e => [String(e.id), e]));
  const especiais = st.specialDays || {}, out = [];
  for (const [k, w] of Object.entries(st.weeks || {})) {
    const seg = w?.week || k.split('|')[1];
    if (!D.valida(seg || '') || !w?.rows) continue;
    const revisar = !!(w.needsRegeneration || w.status === 'revisar');
    for (const [idEsc, codigos] of Object.entries(w.rows)) {
      const fid = vinc.get(String(idEsc)), e = emp.get(String(idEsc));
      if (!fid || !e || !Array.isArray(codigos)) continue;
      const equipe = ['1', '2'].includes(String(e.team)) ? String(e.team) : null;
      const faixa = equipe && /^\d\d:\d\d-\d\d:\d\d$/.test(lunch[equipe] || '') ? lunch[equipe].split('-') : [null, null];
      codigos.forEach((cod, i) => {
        if (!CODIGOS[cod]) return;
        const data = D.somarDias(seg, i), trab = cod === 'T';
        out.push({ funcionario_id: fid, idEscala: String(idEsc), data, situacao: revisar ? 'revisar' : CODIGOS[cod], codigo: cod,
          entrada: trab && HH.test(e.in || '') ? e.in : null, saida: trab && HH.test(e.out || '') ? e.out : null, intervalo_min: trab && Number.isFinite(Number(e.break)) ? Number(e.break) : null,
          equipe, almoco_inicio: trab ? faixa[0] : null, almoco_fim: trab ? faixa[1] : null,
          ocorrencia: [revisar ? 'Semana marcada para revisão na escala' : null, OCORRENCIA[cod] || null, especiais[data] ? `Dia especial: ${especiais[data]}` : null].filter(Boolean).join(' • ') || null });
      });
    }
  }
  return out;
}

// Situação da integração: data/origem da última atualização e se está desatualizada ou incompleta.
function situacao(db, estabelecimentoId, hoje = D.hoje()) {
  const cfg = { ...P.ESCALA_PADRAO, ...obterConfig(db, 'escala', {}) };
  const u = db.prepare('SELECT * FROM escala_importacoes WHERE estabelecimento_id = ? ORDER BY importado_em DESC LIMIT 1').get(estabelecimentoId);
  if (!u) return { estado: 'inexistente', rotulo: 'Escala não importada', detalhe: 'Folgas da escala oficial não estão disponíveis: a disponibilidade fica "prevista", nunca confirmada.' };
  const idade = D.diasEntre(u.importado_em.slice(0, 10), hoje), resumo = json(u.resumo, {});
  const limites = [];
  if (idade > cfg.validadeDias) limites.push(`Importada há ${idade} dias (validade configurada: ${cfg.validadeDias}).`);
  if (u.periodo_fim && u.periodo_fim < hoje) limites.push(`A escala importada termina em ${D.br(u.periodo_fim)}.`);
  if (resumo.pendentes?.length) limites.push(`${resumo.pendentes.length} pessoa(s) da escala sem vínculo confirmado.`);
  if (resumo.semEscala) limites.push(`${resumo.semEscala} cadastro(s) da loja sem correspondência na escala.`);
  return { estado: limites.length ? (idade > cfg.validadeDias || (u.periodo_fim && u.periodo_fim < hoje) ? 'desatualizada' : 'incompleta') : 'atualizada',
    rotulo: { atualizada: 'Escala atualizada', desatualizada: 'Escala desatualizada', incompleta: 'Escala incompleta' }[limites.length ? (idade > cfg.validadeDias || (u.periodo_fim && u.periodo_fim < hoje) ? 'desatualizada' : 'incompleta') : 'atualizada'],
    importadoEm: u.importado_em, origem: u.origem, versaoEscala: u.versao_escala, periodo: { inicio: u.periodo_inicio, fim: u.periodo_fim }, idadeDias: idade, limitacoes: limites, resumo };
}

module.exports = { CODIGOS, lerBackup, analisar, aplicar, situacao, diasDe };
