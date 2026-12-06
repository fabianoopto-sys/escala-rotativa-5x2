'use strict';
/*
 * Regras de férias individuais — CLT (Decreto-Lei 5.452/1943), redação vigente consultada em
 * https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm
 *
 *  art. 130     dias de férias conforme faltas injustificadas no período aquisitivo
 *  art. 133     perda do direito (licença remunerada > 30 dias, afastamento > 6 meses etc.): informado manualmente
 *  art. 134     concessão nos 12 meses seguintes (período concessivo)
 *  art. 134 §1  fracionamento em até 3 períodos, com concordância do empregado: um ≥ 14 dias corridos e os demais ≥ 5
 *  art. 134 §3  vedado o início nos 2 dias que antecedem feriado ou dia de repouso semanal remunerado
 *  art. 135     comunicação por escrito com antecedência mínima de 30 dias
 *  art. 137     férias concedidas após o período concessivo: pagamento em dobro
 *  art. 143     abono pecuniário de 1/3; requerimento até 15 dias antes do fim do período aquisitivo (§1)
 *  art. 145     pagamento até 2 dias antes do início
 *
 * Exceções convencionais (CCT) e situações especiais (menor estudante, férias coletivas, art. 133)
 * NÃO são presumidas: geram "revisão administrativa".
 */
const D = require('../util/datas');

const PADRAO = { dsrDiasSemana: [0], avisoDias: 30, pagamentoDiasAntes: 2, alertas: [180, 120, 90, 60, 30], diaPreferencial: 1 };

function diasDireitoPorFaltas(faltas) {
  const f = Number(faltas) || 0;
  if (f <= 5) return 30;
  if (f <= 14) return 24;
  if (f <= 23) return 18;
  if (f <= 32) return 12;
  return 0;
}

// Períodos aquisitivos a partir da admissão até a data de referência (inclui o período em curso).
function periodosAquisitivos(admissao, ate) {
  if (!D.valida(admissao)) return [];
  const out = [];
  for (let i = 0; i < 80; i++) {
    const inicio = D.somarMeses(admissao, 12 * i);
    if (inicio > ate) break;
    const fim = D.somarDias(D.somarMeses(admissao, 12 * (i + 1)), -1);
    out.push({ numero: i + 1, inicio, fim, concessivoFim: fimConcessivo(fim) });
  }
  return out;
}
// Fim do período concessivo: 12 meses após o término do aquisitivo.
function fimConcessivo(fimAquisitivo) { return D.somarDias(D.somarMeses(D.somarDias(fimAquisitivo, 1), 12), -1); }

function diasDireito(periodo) {
  if (periodo.dias_direito_manual != null) return Number(periodo.dias_direito_manual);
  return diasDireitoPorFaltas(periodo.faltas_injustificadas);
}

function saldo(periodo, ferias) {
  const usadas = ferias.filter(f => f.status !== 'cancelada' && f.periodo_id === periodo.id)
    .reduce((a, f) => a + Number(f.dias) + Number(f.abono_dias || 0), 0);
  return diasDireito(periodo) - usadas;
}

function restricaoInicio(inicio, { feriados = new Set(), dsrDiasSemana = PADRAO.dsrDiasSemana } = {}) {
  // art. 134 §3: o início não pode cair nos 2 dias que antecedem feriado ou DSR.
  for (const k of [1, 2]) {
    const dia = D.somarDias(inicio, k);
    if (feriados.has(dia)) return `começa ${k === 1 ? 'na véspera' : 'dois dias antes'} do feriado de ${D.br(dia)} (CLT, art. 134, §3º)`;
    if (dsrDiasSemana.includes(D.diaSemana(dia))) return `começa ${k === 1 ? 'na véspera' : 'dois dias antes'} do repouso semanal (${D.NOMES_DIA[D.diaSemana(dia)]}, ${D.br(dia)}) (CLT, art. 134, §3º)`;
  }
  return null;
}

/**
 * Valida uma programação de férias.
 * @returns {{erros: string[], alertas: string[], revisao: string[], calculado: object}}
 *   erros   = impedimento legal (vermelho) — bloqueia a gravação
 *   alertas = risco ou recomendação (laranja/azul)
 *   revisao = situações ambíguas que exigem revisão administrativa
 */
function validarProgramacao({ periodo, existentes = [], nova, hoje = D.hoje(), feriados = new Set(), dsrDiasSemana = PADRAO.dsrDiasSemana,
  ausencias = [], periodosCriticos = [], config = {} }) {
  const cfg = { ...PADRAO, ...config };
  const erros = [], alertas = [], revisao = [];
  const dias = Number(nova.dias), abono = Number(nova.abono_dias || 0);
  if (!D.valida(nova.inicio)) return { erros: ['Data de início inválida.'], alertas, revisao, calculado: {} };
  if (!Number.isInteger(dias) || dias < 1) return { erros: ['Informe a quantidade de dias de férias.'], alertas, revisao, calculado: {} };
  const fim = D.somarDias(nova.inicio, dias - 1);
  const direito = diasDireito(periodo);
  const fimConc = fimConcessivo(periodo.fim);
  const doPeriodo = existentes.filter(f => f.periodo_id === periodo.id && f.status !== 'cancelada' && f.id !== nova.id);
  const todas = [...doPeriodo, { ...nova, dias, abono_dias: abono }];

  if (direito === 0) erros.push('Sem direito a férias neste período aquisitivo (CLT, art. 130 ou 133). Confirme com o escritório contábil.');
  const usado = todas.reduce((a, f) => a + Number(f.dias) + Number(f.abono_dias || 0), 0);
  if (usado > direito) erros.push(`Os dias programados (${usado}, incluindo abono) excedem o direito de ${direito} dias deste período.`);

  // Fracionamento (art. 134 §1)
  if (todas.length > 3) erros.push('As férias podem ser divididas em no máximo 3 períodos (CLT, art. 134, §1º).');
  if (todas.length > 1) {
    if (todas.some(f => Number(f.dias) < 5)) erros.push('No fracionamento, nenhum período pode ter menos de 5 dias corridos (CLT, art. 134, §1º).');
    const saldoRestante = direito - usado;
    const temQuatorze = todas.some(f => Number(f.dias) >= 14);
    if (!temQuatorze && saldoRestante < 14) erros.push('No fracionamento, um dos períodos precisa ter pelo menos 14 dias corridos (CLT, art. 134, §1º).');
    // Saldo que sobraria (revisão independente RC1): no 3º período não há mais fração possível; antes dele, a sobra precisa caber em um período de 5+ dias.
    if (saldoRestante > 0 && todas.length >= 3) erros.push(`Sobrariam ${saldoRestante} dia(s) sem possibilidade de gozo: o limite é de 3 períodos (CLT, art. 134, §1º). Programe o saldo integral neste período.`);
    else if (saldoRestante > 0 && saldoRestante < 5) erros.push(`Sobrariam ${saldoRestante} dia(s): os demais períodos precisam ter pelo menos 5 dias corridos (CLT, art. 134, §1º).`);
    else if (!temQuatorze) alertas.push('Nenhum período tem 14 dias ainda: o saldo restante precisa ser programado com pelo menos 14 dias corridos.');
    if (!todas.every(f => Number(f.concordancia_fracionamento))) erros.push('O fracionamento exige a concordância do empregado (registre a concordância).');
  } else if (dias < direito - abono) {
    const restante = direito - abono - dias;
    if (dias < 14 && restante < 14) erros.push('Se as férias forem divididas, um período precisa ter pelo menos 14 dias corridos (CLT, art. 134, §1º).');
    if (restante > 0 && restante < 5) erros.push(`Sobrariam ${restante} dia(s): os demais períodos precisam ter pelo menos 5 dias corridos (CLT, art. 134, §1º).`);
    if (!Number(nova.concordancia_fracionamento)) alertas.push('Programação parcial: se as férias forem fracionadas, registre a concordância do empregado.');
  }

  // Abono pecuniário (art. 143)
  const abonoTotal = todas.reduce((a, f) => a + Number(f.abono_dias || 0), 0); // limite vale para a SOMA do abono no período
  if (abono > 0) {
    if (abonoTotal > Math.floor(direito / 3)) erros.push(`O abono pecuniário é limitado a 1/3 do período (${Math.floor(direito / 3)} dias) (CLT, art. 143).`);
    const limiteReq = D.somarDias(periodo.fim, -15);
    alertas.push(`Abono pecuniário: o requerimento do empregado deveria ocorrer até ${D.br(limiteReq)} (15 dias antes do fim do período aquisitivo, art. 143, §1º); depois disso depende de concordância do empregador.`);
  }

  // Início (art. 134 §3) e dia preferencial
  const restr = restricaoInicio(nova.inicio, { feriados, dsrDiasSemana });
  if (restr) erros.push('Início vedado: ' + restr + '.');
  if (feriados.has(nova.inicio) || dsrDiasSemana.includes(D.diaSemana(nova.inicio))) revisao.push('O início cai em feriado ou dia de repouso. Confirme o entendimento com o escritório contábil.');
  if (D.diaSemana(nova.inicio) !== cfg.diaPreferencial) alertas.push(`Início em ${D.NOMES_DIA[D.diaSemana(nova.inicio)]}: a segunda-feira é o dia preferencial da empresa.`);

  // Períodos aquisitivo e concessivo (arts. 134 e 137)
  if (nova.inicio <= periodo.fim) revisao.push('O início ocorre antes de completar o período aquisitivo (férias antecipadas): exige análise do escritório contábil.');
  if (fim > fimConc) erros.push(`As férias terminariam em ${D.br(fim)}, após o fim do período concessivo (${D.br(fimConc)}): risco de pagamento em dobro (CLT, art. 137).`);

  // Comunicação (art. 135) e pagamento (art. 145)
  const comunicarAte = D.somarDias(nova.inicio, -cfg.avisoDias), pagarAte = D.somarDias(nova.inicio, -cfg.pagamentoDiasAntes);
  if (nova.aviso_em) {
    if (!D.valida(nova.aviso_em)) erros.push('Data de comunicação inválida.');
    else if (nova.aviso_em > comunicarAte) erros.push(`A comunicação em ${D.br(nova.aviso_em)} não respeita a antecedência mínima de ${cfg.avisoDias} dias (CLT, art. 135). Comunicar até ${D.br(comunicarAte)}.`);
  } else if (hoje > comunicarAte) erros.push(`Não há mais prazo para a comunicação com ${cfg.avisoDias} dias de antecedência (CLT, art. 135): o prazo era ${D.br(comunicarAte)}.`);
  if (nova.pagamento_em && D.valida(nova.pagamento_em) && nova.pagamento_em > pagarAte) erros.push(`O pagamento precisa ocorrer até ${D.br(pagarAte)} (2 dias antes do início, CLT, art. 145).`);

  // Sobreposição com outras férias e ausências
  for (const f of existentes.filter(x => x.status !== 'cancelada' && x.id !== nova.id)) {
    const ff = D.somarDias(f.inicio, Number(f.dias) - 1);
    if (D.intervalosSobrepoem(nova.inicio, fim, f.inicio, ff)) erros.push(`Sobrepõe férias já programadas (${D.br(f.inicio)} a ${D.br(ff)}).`);
  }
  for (const a of ausencias) if (D.intervalosSobrepoem(nova.inicio, fim, a.inicio, a.fim)) revisao.push(`Coincide com ${a.tipo.replace('_', ' ')} de ${D.br(a.inicio)} a ${D.br(a.fim)}: verificar o tratamento com o escritório contábil.`);

  // Períodos comerciais críticos: apenas alerta operacional (nunca impede obrigação legal).
  for (const p of periodosCriticos.filter(p => p.ativo !== 0)) if (D.intervalosSobrepoem(nova.inicio, fim, p.inicio, p.fim)) alertas.push(`Coincide com período comercial crítico: ${p.nome} (${D.br(p.inicio)} a ${D.br(p.fim)}). Avalie o impacto na equipe.`);

  return { erros, alertas, revisao, calculado: { fim, direito, fimConcessivo: fimConc, comunicarAte, pagarAte, saldoApos: direito - usado } };
}

// Última data segura de início para gozar o saldo inteiro dentro do concessivo, respeitando o art. 134 §3.
function ultimaDataSegura(periodo, ferias, { hoje = D.hoje(), feriados = new Set(), dsrDiasSemana = PADRAO.dsrDiasSemana, avisoDias = PADRAO.avisoDias, preferirSegunda = true } = {}) {
  const s = saldo(periodo, ferias);
  if (s <= 0) return null;
  const fimConc = fimConcessivo(periodo.fim);
  let dia = D.somarDias(fimConc, -(s - 1));
  const permitido = d => !restricaoInicio(d, { feriados, dsrDiasSemana }) && !feriados.has(d) && !dsrDiasSemana.includes(D.diaSemana(d));
  let segura = null, qualquer = null;
  for (let i = 0; i < 400 && dia >= periodo.inicio; i++, dia = D.somarDias(dia, -1)) {
    if (!permitido(dia)) continue;
    if (!qualquer) qualquer = dia;
    if (!preferirSegunda || D.diaSemana(dia) === 1) { segura = dia; break; }
  }
  segura = segura || qualquer;
  if (!segura) return null;
  const comunicarAte = D.somarDias(segura, -avisoDias);
  return { inicio: segura, saldo: s, fimConcessivo: fimConc, comunicarAte, pagarAte: D.somarDias(segura, -2), diasAteComunicacao: D.diasEntre(hoje, comunicarAte), diasAteVencimento: D.diasEntre(hoje, fimConc) };
}

// Classificação do alerta de vencimento conforme os limites configurados.
function nivelAlertaVencimento(info, limites = PADRAO.alertas) {
  if (!info) return null;
  if (info.diasAteVencimento < 0) return { cor: 'vermelho', faixa: 'vencido', texto: 'Período concessivo vencido com saldo: risco de pagamento em dobro (CLT, art. 137).' };
  if (info.diasAteComunicacao < 0) return { cor: 'vermelho', faixa: 'prazo_ultrapassado', texto: 'Prazo para comunicar e conceder o saldo inteiro dentro do período concessivo já passou.' };
  const ord = [...limites].sort((a, b) => a - b);
  const faixa = ord.find(l => info.diasAteComunicacao <= l);
  if (faixa == null) return null;
  return { cor: faixa <= 30 ? 'vermelho' : faixa <= 90 ? 'laranja' : 'azul', faixa: String(faixa), texto: `Faltam ${info.diasAteComunicacao} dia(s) para a última data de comunicação (${D.br(info.comunicarAte)}).` };
}

module.exports = { PADRAO, diasDireitoPorFaltas, periodosAquisitivos, fimConcessivo, diasDireito, saldo, restricaoInicio, validarProgramacao, ultimaDataSegura, nivelAlertaVencimento };
