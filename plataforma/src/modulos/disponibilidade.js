'use strict';
// Consulta central de disponibilidade (BETA 0.5). Integra cadastro, escala importada, férias, ausências, feriados, equipes de almoço,
// agenda de treinamentos/atividades e avaliações. Estados: confirmada • prevista • insuficiente • conflito • revisao.
// "Confirmada" só quando a escala importada (atualizada) cobre o dia e o horário de almoço não é provisório; caso contrário, no máximo "prevista".
// Futuro: Easydots (ponto) entra como mais uma fonte, sem mudar a interface desta consulta.
const D = require('../util/datas');
const P = require('./parametros_agenda');
const H = require('./horarios');
const { obterConfig } = require('../db');

const min = H.min;
const hhmm = iso => String(iso).slice(11, 16);
const sobrepoe = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;

function ocupacoes(db, fid, data, ignorar = {}) {
  const dia = `${data}%`, out = [];
  for (const a of db.prepare("SELECT id, titulo, inicio, fim, referencia FROM agendamentos WHERE funcionario_id = ? AND status = 'agendado' AND inicio LIKE ?").all(fid, dia)) {
    if (ignorar.treinamento && a.referencia === 'treinamento:' + ignorar.treinamento) continue;
    out.push({ origem: 'agendamento', titulo: a.titulo, inicio: a.inicio, fim: a.fim });
  }
  for (const a of db.prepare(`SELECT a.id, a.titulo, a.inicio, a.fim FROM agenda_atividades a WHERE a.status NOT IN ('cancelada', 'realizada') AND a.inicio LIKE ?
    AND (a.responsavel_id = ? OR EXISTS (SELECT 1 FROM agenda_participantes p WHERE p.atividade_id = a.id AND p.funcionario_id = ?))`).all(dia, fid, fid)) {
    if (ignorar.atividade === a.id) continue;
    out.push({ origem: 'atividade', titulo: a.titulo, inicio: a.inicio, fim: a.fim });
  }
  return out;
}

// BETA 0.6: a escala "confirma" um dia quando cobre a data, não há versão pendente na fonte e a fonte foi confirmada recentemente
// (com a pasta de sincronização, cada verificação sem mudanças renova a confirmação) — não apenas por um prazo fixo desde a importação.
function escalaAtualizada(db, estabelecimentoId, data, hoje = D.hoje()) { return require('./escala_sincronizacao').confirmaDia(db, estabelecimentoId, data, hoje); }

// inicio/fim: 'AAAA-MM-DDTHH:MM' (mesmo dia).
function consultar(db, fid, inicio, fim, { ignorar = {}, hoje = D.hoje() } = {}) {
  const f = db.prepare('SELECT f.*, fu.gerencia FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.id = ?').get(fid);
  const r = (estado, motivos, extra = {}) => ({ funcionario_id: fid, nome: f?.nome || null, estado, rotulo: P.ESTADOS_DISP[estado], motivos, ...extra });
  if (!f) return r('insuficiente', ['Funcionário não encontrado.']);
  const data = String(inicio).slice(0, 10), ini = min(hhmm(inicio)), fi = min(hhmm(fim));
  if (!D.valida(data) || !(fi > ini)) return r('insuficiente', ['Horário inválido.']);
  if (!f.ativo || (f.desligamento && f.desligamento < data)) return r('conflito', ['Cadastro inativo ou desligado na data.']);
  const conflitos = [], avisos = [], fontes = {};
  // Histórico funcional: desligamento/transferência com vigência futura já valem para a data consultada.
  const HI = require('./historico'), ev = HI.eventosDe(db, fid);
  if (HI.validos(ev).length) {
    const lot = HI.lotacaoEm(HI.segmentos(ev, f), data);
    if (!lot || !lot.ativo) return r('conflito', ['Sem vínculo ativo na data (histórico funcional).']);
    if (lot.estabelecimento_id && lot.estabelecimento_id !== f.estabelecimento_id) avisos.push('Transferência registrada: na data, a pessoa estará em outro estabelecimento.');
  }
  const aus = require('./ferias').ausente(db, fid, data);
  if (aus) conflitos.push(aus === 'ferias' ? 'Férias registradas na plataforma.' : `Ausência registrada (${aus}).`);
  if (require('./ferias').feriadosDe(db, f.estabelecimento_id).has(data)) conflitos.push('Feriado cadastrado.');
  const esc = db.prepare('SELECT * FROM escala_dias WHERE funcionario_id = ? AND data = ?').get(fid, data);
  const situacaoEsc = escalaAtualizada(db, f.estabelecimento_id, data, hoje);
  fontes.escala = esc ? { situacao: esc.situacao, ocorrencia: esc.ocorrencia, importadoEm: situacaoEsc.importadoEm, atualizada: situacaoEsc.atualizada } : { situacao: null, importadoEm: situacaoEsc.importadoEm || null };
  let revisao = false;
  if (esc) {
    if (esc.situacao === 'revisar') { revisao = true; avisos.push('Semana marcada para revisão na escala.'); }
    else if (esc.situacao === 'folga') {
      // DSR × segundo dia de folga: só a classificação humana distingue; sem ela, "folga não identificada" (nunca presumido).
      const c = require('./escala_sincronizacao').descansoEfetivo(db, fid, data), ef = c?.descanso || esc.descanso || 'nao_identificada';
      conflitos.push(`Escala: ${ef === 'dsr' ? 'DSR (descanso semanal remunerado)' : ef === 'segunda_folga' ? 'segundo dia de folga' : 'folga não identificada (DSR ou segundo dia de folga — revisão solicitada)'}.`);
      fontes.descanso = ef;
    } else if (esc.situacao !== 'trabalho') conflitos.push(`Escala: ${esc.ocorrencia || esc.situacao}.`);
  }
  // Jornada: escala do dia > cadastro. Sem nenhuma das duas, a informação é insuficiente.
  const jr = H.resolverJornada(db, f, data, esc), entrada = jr?.entrada, saida = jr?.saida;
  fontes.jornada = jr?.origem || null;
  let insuficiente = false;
  if (!entrada || !saida) { insuficiente = true; avisos.push('Jornada não cadastrada (nem na escala nem no cadastro).'); }
  else {
    if (ini < min(entrada) || fi > min(saida)) conflitos.push(`Fora da jornada (${entrada}–${saida}).`);
    if (jr.provisorio) avisos.push(`Jornada padrão provisória (${entrada}–${saida}), condicionada à CCT: confirme na escala.`);
  }
  const alm = H.resolver(db, f, data, { diaEscala: esc || null });
  fontes.almoco = alm ? { faixa: `${alm.inicio}–${alm.fim}`, origem: alm.origem, provisorio: alm.provisorio } : null;
  if (alm && sobrepoe(ini, fi, min(alm.inicio), min(alm.fim))) conflitos.push(`Durante o almoço (${alm.inicio}–${alm.fim}, ${H.ORIGENS[alm.origem]}).`);
  if (alm?.provisorio) avisos.push('Horário de almoço provisório (aguarda validação administrativa).');
  if (alm && !alm.posicaoExata) avisos.push(`Intervalo de ${alm.intervaloMin} min dentro da faixa ${alm.inicio}–${alm.fim}: posição exata não registrada (a faixa inteira foi bloqueada).`);
  for (const o of ocupacoes(db, fid, data, ignorar)) if (sobrepoe(ini, fi, min(hhmm(o.inicio)), min(hhmm(o.fim)))) conflitos.push(`Outra atividade: ${o.titulo} (${hhmm(o.inicio)}–${hhmm(o.fim)}).`);
  if (conflitos.length) return r('conflito', [...conflitos, ...avisos], { fontes });
  if (revisao) return r('revisao', avisos, { fontes });
  if (insuficiente) return r('insuficiente', avisos, { fontes });
  if (!esc) avisos.unshift(situacaoEsc.existe ? 'Dia fora da escala importada: folgas não confirmadas.' : 'Escala não importada: folgas não confirmadas.');
  else if (!situacaoEsc.atualizada) avisos.unshift(`Escala não confirma este dia: ${situacaoEsc.motivo || 'desatualizada'}`);
  const confirmada = esc && situacaoEsc.atualizada && !alm?.provisorio;
  return r(confirmada ? 'confirmada' : 'prevista', avisos.length ? avisos : ['Escala, jornada, almoço, férias, ausências e agenda verificados.'], { fontes });
}

function consultarVarios(db, ids, inicio, fim, opts = {}) {
  const pessoas = [...new Set(ids.filter(Boolean))].map(id => consultar(db, id, inicio, fim, opts));
  return { estado: P.piorEstado(pessoas.map(p => p.estado)), pessoas };
}

// Cobertura operacional: quem permanece no atendimento se os envolvidos saírem. Essenciais = gerência e autônomos únicos em competências críticas/essenciais.
function impactoCobertura(db, estabelecimentoId, inicio, fim, removidos = [], { hoje = D.hoje() } = {}) {
  if (!estabelecimentoId) return { impacto: false, motivos: [], presentesDepois: null };
  const cfg = { ...P.COBERTURA_PADRAO, ...obterConfig(db, 'cobertura', {}) };
  const loja = db.prepare('SELECT f.id, f.nome, f.time_almoco, fu.gerencia FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1').all(estabelecimentoId);
  const fora = new Set(removidos);
  // Presentes no horário: não estão em conflito por folga/férias/ausência/almoço/jornada (ignora outras atividades, que também tiram a pessoa do atendimento → contam como ausentes).
  const presentes = loja.filter(p => !fora.has(p.id)).filter(p => consultar(db, p.id, inicio, fim, { hoje }).estado !== 'conflito');
  const removidosNaLoja = loja.filter(p => fora.has(p.id));
  const motivos = [];
  if (removidosNaLoja.some(p => p.gerencia) && !presentes.some(p => p.gerencia)) motivos.push('Nenhum profissional da gerência permanece no atendimento.');
  if (presentes.length < cfg.minimoPresentes) motivos.push(`Ficam ${presentes.length} pessoa(s) no atendimento (mínimo configurado: ${cfg.minimoPresentes}).`);
  const crit = db.prepare(`SELECT DISTINCT n.competencia_id, c.nome, n.funcionario_id FROM niveis_demonstrados n JOIN competencias c ON c.id = n.competencia_id
    WHERE n.estado = 'avaliado' AND (n.autonomo = 1 OR n.nivel >= 4) AND (c.critica = 1 OR EXISTS (SELECT 1 FROM requisitos r WHERE r.competencia_id = c.id AND r.classificacao = 'essencial'))`).all();
  const porComp = new Map();
  for (const x of crit) { if (!porComp.has(x.competencia_id)) porComp.set(x.competencia_id, { nome: x.nome, ids: new Set() }); porComp.get(x.competencia_id).ids.add(x.funcionario_id); }
  for (const c of porComp.values()) {
    const tirados = removidosNaLoja.filter(p => c.ids.has(p.id));
    if (tirados.length && !presentes.some(p => c.ids.has(p.id))) motivos.push(`Sem autônomo presente em "${c.nome}" durante a atividade.`);
  }
  return { impacto: motivos.length > 0, motivos, presentesDepois: presentes.length, essenciaisEnvolvidos: removidosNaLoja.filter(p => p.gerencia).map(p => p.nome) };
}

// Sugestão de horário: varre os próximos dias em passos de 15 min; prefere "confirmada" a "prevista" e horários sem impacto na cobertura;
// nunca sugere conflito. Se todo horário descobre a loja, devolve o primeiro marcado com impacto (a confirmação exige aprovação gerencial).
function sugerir(db, ids, { aPartirDe, duracaoMin, estabelecimentoId = null, limiteDias = 30, diasFechados = [0], hoje = D.hoje(), ignorar = {} }) {
  const lojaIds = estabelecimentoId ? [estabelecimentoId] : [...new Set(ids.map(id => db.prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(id)?.estabelecimento_id).filter(Boolean))];
  let prevista = null, comImpacto = null;
  // Sem escala atualizada em alguma loja, "confirmada" é impossível: fica com o primeiro horário previsto (sem varrer duas semanas).
  const margem = Number({ ...P.COBERTURA_PADRAO, ...obterConfig(db, 'cobertura', {}) }.margemJornadaMin) || 0;
  const podeConfirmar = lojaIds.length && lojaIds.every(l => escalaAtualizada(db, l, aPartirDe, hoje).atualizada);
  for (let i = 0; i < limiteDias; i++) {
    const dia = D.somarDias(aPartirDe, i);
    if (diasFechados.includes(D.diaSemana(dia))) continue;
    // Janela útil do dia: interseção das jornadas (escala do dia > cadastro), sem a primeira e a última hora (parâmetro configurável).
    const jornadas = ids.map(id => { const e = db.prepare('SELECT entrada, saida FROM escala_dias WHERE funcionario_id = ? AND data = ?').get(id, dia), f = db.prepare('SELECT jornada_entrada, jornada_saida FROM funcionarios WHERE id = ?').get(id);
      const jp = H.jornadaPadrao(db); return [e?.entrada || f?.jornada_entrada || jp.entrada, e?.saida || f?.jornada_saida || jp.saida].map(min); });
    const de = Math.max(...jornadas.map(j => j[0])) + margem, ate = Math.min(...jornadas.map(j => j[1])) - margem;
    for (let t = de; t + duracaoMin <= ate; t += 15) {
      const ini = `${dia}T${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`, fimMin = t + duracaoMin;
      const fim = `${dia}T${String(Math.floor(fimMin / 60)).padStart(2, '0')}:${String(fimMin % 60).padStart(2, '0')}`;
      const d = consultarVarios(db, ids, ini, fim, { hoje, ignorar });
      if (['conflito', 'insuficiente', 'revisao'].includes(d.estado)) continue;
      if (lojaIds.some(l => impactoCobertura(db, l, ini, fim, ids, { hoje }).impacto)) { if (!comImpacto) comImpacto = { inicio: ini, fim, disponibilidade: d, impacto: true }; continue; }
      if (d.estado === 'confirmada') return { inicio: ini, fim, disponibilidade: d };
      if (!prevista) prevista = { inicio: ini, fim, disponibilidade: d };
      if (!podeConfirmar) return prevista;
    }
    if (prevista && i >= 13) break; // após duas semanas sem horário confirmado, fica com o primeiro previsto
  }
  // Sem horário que preserve a cobertura: devolve o primeiro possível COM o impacto indicado (exige aprovação gerencial explícita).
  return prevista || comImpacto;
}

module.exports = { escalaAtualizada, consultar, consultarVarios, impactoCobertura, sugerir, ocupacoes };
