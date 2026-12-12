'use strict';
// Academia 2.4 — Meu Plano Personalizado (decisão de 11/12/2026: "o Claude escreve, a plataforma executa").
// Regras e textos determinísticos, sem IA externa e sem envio de dados. Gerado na hora a partir do que já existe:
// devolutivas, provas, plano individual (pós-prova), cursos da matriz pedagógica, ciclo trimestral e agenda.
// Não conclui nada, não cria registro, não dá nota e não decide carreira: só organiza as próximas ações de cada pessoa.
const { json } = require('../db');
const CICLO = require('./ciclo_avaliacao');

const NOME_MOD = { atendimento: 'Atendimento', cultura: 'Cultura', etica: 'Ética', vendas: 'Vendas', tecnico: 'Técnico', erp: 'ERP e processos', posvenda: 'Pós-venda', lideranca: 'Liderança' };
const QUIOSQUE = 'A prova é aplicada no modo de avaliação, aberto pela gerência ou pelo avaliador: combine o horário.';
const META_CONSOLIDAR = 85; // mesma faixa "consolidada" do plano individual (aprendizagem_regras)
const primeiroNome = n => String(n || '').trim().split(/\s+/)[0] || '';
const diasAte = (data, hoje) => Math.round((Date.parse(String(data).slice(0, 10)) - Date.parse(hoje)) / 864e5);
// Visão da liderança: mesmo plano, em terceira pessoa (o texto original fala com o colaborador).
const TERCEIRA = [[/\bVocê já começou\b/g, 'A pessoa já começou'], [/\bvocê acertou\b/g, 'a pessoa acertou'], [/\bvocê está\b/g, 'a pessoa está'], [/\bVocê está\b/g, 'A pessoa está'],
  [/\bonde você está\b/g, 'onde a pessoa está'], [/\bque você está estudando\b/g, 'que a pessoa está estudando'], [/\ba sua função\b/g, 'a função'], [/\bsua função\b/g, 'a função'], [/\bseu plano\b/g, 'o plano'],
  [/\bReserve um momento tranquilo, sem interrupções\./g, 'Garanta um momento tranquilo, sem interrupções.'], [/\bpeça orientação à gerência\b/g, 'oriente a pessoa ou cadastre um material'],
  [/\bCombine um acompanhamento com a gerência\./g, 'Combine um acompanhamento.'], [/\bPeça à gerência a liberação\b/g, 'Libere'], [/\bcombine o horário\b/g, 'combine o horário com a pessoa'],
  [/^Ler a devolutiva da sua liderança$/, 'Devolutiva aguardando a ciência da pessoa'], [/^Ler as (\d+) devolutivas da sua liderança$/, '$1 devolutivas aguardando a ciência da pessoa'],
  [/Registrar a ciência mostra que você leu \(não significa concordar\)\./, 'A ciência é registrada pela própria pessoa.'], [/ Abra o Meu Espelho Profissional\./, ''], [/^Abra o Meu Espelho Profissional\.$/, '']];
const terceira = t => t == null ? t : TERCEIRA.reduce((s, [re, r]) => s.replace(re, r), t) || null;
const dataBr = d => d ? String(d).slice(0, 10).split('-').reverse().join('/') : '';

function plano(db, funcionarioId, { visao = 'propria', hoje = new Date().toISOString().slice(0, 10) } = {}) {
  const propria = visao === 'propria';
  const f = db.prepare('SELECT id, nome FROM funcionarios WHERE id = ?').get(funcionarioId);
  const acoes = [], fortes = [];
  const add = (prioridade, tipo, titulo, porque, como = null, tela = null) => acoes.push({ prioridade, tipo, titulo, porque, como, tela });

  // 1. Devolutiva sem ciência: é o combinado mais recente com a liderança.
  const semCiencia = db.prepare('SELECT COUNT(*) n, MIN(prazo) prazo FROM auto_feedbacks WHERE funcionario_id = ? AND ciencia_em IS NULL').get(funcionarioId);
  if (semCiencia.n) add(1, 'devolutiva', semCiencia.n === 1 ? 'Ler a devolutiva da sua liderança' : `Ler as ${semCiencia.n} devolutivas da sua liderança`,
    'A devolutiva traz o que foi observado, as ações combinadas e o prazo. Registrar a ciência mostra que você leu (não significa concordar).',
    semCiencia.prazo ? `Prazo das ações: ${dataBr(semCiencia.prazo)}. Abra o Meu Espelho Profissional.` : 'Abra o Meu Espelho Profissional.', 'espelho');

  // 2. Provas liberadas ou em andamento.
  for (const p of db.prepare("SELECT modulo, status, disponivel_em FROM provas WHERE funcionario_id = ? AND status IN ('disponivel','em_andamento','agendada') ORDER BY disponivel_em").all(funcionarioId)) {
    const mod = NOME_MOD[p.modulo] || p.modulo;
    if (p.status === 'em_andamento') add(1, 'prova', `Terminar a prova de ${mod}`, 'Você já começou esta prova; terminar libera o resultado e o seu plano de estudo.', QUIOSQUE, null);
    else if (p.status === 'disponivel') add(1, 'prova', `Fazer a prova de ${mod}`, 'A prova já está liberada. O resultado mostra onde você está forte e o que vale reforçar.', `${QUIOSQUE} Reserve um momento tranquilo, sem interrupções.`, null);
    else if (p.disponivel_em && diasAte(p.disponivel_em, hoje) <= 14) add(2, 'prova', `Preparar-se para a prova de ${mod}`, `A prova abre em ${dataBr(p.disponivel_em)}.`, 'Revise as aulas do módulo e os pontos do seu plano.', 'aprender');
  }

  // 3. Plano individual ativo (gerado pela última prova): competências a reforçar e pontos fortes.
  const pl = db.prepare(`SELECT itens, reavaliar_em FROM planos WHERE funcionario_id = ? AND status = 'ativo' ${propria ? 'AND visivel_funcionario = 1' : ''} ORDER BY criado_em DESC LIMIT 1`).get(funcionarioId);
  for (const it of pl ? json(pl.itens, []) : []) {
    const pct = it.percentual != null ? Math.round(it.percentual) : null;
    if (it.nivel === 'consolidada') { fortes.push(`${it.competencia}${pct != null ? ` (${pct}% na última prova)` : ''}`); continue; }
    if (!['critica', 'moderada', 'pequena'].includes(it.nivel)) continue;
    const prioridade = it.nivel === 'critica' || (it.essencial && it.nivel === 'moderada') ? 1 : it.nivel === 'moderada' ? 2 : 3;
    const mats = (it.materiais || []).slice(0, 2).map(m => `"${m.titulo}"${m.minutos ? ` (${m.minutos} min)` : ''}`);
    add(prioridade, 'reforco', `Reforçar: ${it.competencia}`,
      `${pct != null ? `Na última prova você acertou ${pct}% nesta competência; a meta para consolidar é ${META_CONSOLIDAR}%.` : 'A última prova indicou espaço para crescer aqui.'}${it.essencial ? ' Ela é essencial para a sua função.' : ''}`,
      [mats.length ? `Estude ${mats.join(' e ')}.` : 'Ainda não há material aprovado para esta competência: peça orientação à gerência.',
        it.acompanhamento ? 'Combine um acompanhamento com a gerência.' : null, it.reavaliarEm ? `Reavaliação prevista para ${dataBr(it.reavaliarEm)}.` : null].filter(Boolean).join(' '), 'meu');
  }

  // 4. Cursos da matriz pedagógica (obrigatórios primeiro).
  let exp = null;
  try { exp = require('./academia_estrutura').experiencia(db, funcionarioId); } catch { exp = null; }
  if (exp) {
    for (const c of exp.cursos.filter(c => c.aplicacao === 'obrigatorio' && c.situacao === 'em_andamento'))
      add(2, 'curso', `Continuar o curso ${c.titulo}`, `Curso obrigatório para a sua função. Você está em ${c.progresso}% (${c.aulasConcluidas} de ${c.totalAulas} aulas).`,
        exp.proximaAula?.curso_id === c.id ? `Próxima aula: ${exp.proximaAula.aula.titulo}.` : null, 'aprender');
    for (const c of exp.cursos.filter(c => c.aplicacao === 'obrigatorio' && c.situacao === 'nao_iniciado').slice(0, 2))
      add(2, 'curso', `Começar o curso ${c.titulo}`, `Curso obrigatório para a sua função${c.carga_min ? `, com cerca de ${c.carga_min} minutos` : ''}.`, c.prerequisitos.length ? `Antes, estude: ${c.prerequisitos.map(p => p.titulo).join(', ')}.` : null, 'aprender');
    const rec = exp.cursos.find(c => c.aplicacao === 'recomendado' && c.situacao === 'nao_iniciado');
    if (rec) add(3, 'curso', `Conhecer o curso ${rec.titulo}`, 'Recomendado para a sua função: um próximo passo quando os obrigatórios estiverem em dia.', null, 'aprender');
    const concluidos = exp.cursos.filter(c => c.situacao === 'estudo_concluido');
    if (concluidos.length) fortes.push(concluidos.length === 1 ? `Estudo concluído: ${concluidos[0].titulo}` : `${concluidos.length} cursos com estudo concluído`);
  }

  // 5. Ciclo trimestral: o que ainda falta neste trimestre.
  const ciclo = CICLO.meu(db, funcionarioId, { hoje });
  const faltam = CICLO.ETAPAS.filter(e => !ciclo.atual.etapas[e.id].feito);
  const restam = diasAte(ciclo.atual.trimestre.fim, hoje);
  if (faltam.length) {
    const prova = faltam.find(e => e.id === 'prova'), daGestao = faltam.filter(e => e.id !== 'prova').map(e => e.titulo.toLowerCase());
    const pr = restam <= 30 ? 2 : 3;
    if (prova && !acoes.some(a => a.tipo === 'prova')) add(pr, 'ciclo', 'Fazer uma prova neste trimestre', `O ciclo de avaliação é trimestral e faltam ${restam} dia(s) para o fim do ${ciclo.atual.trimestre.rotulo}.`, 'Peça à gerência a liberação da prova do módulo que você está estudando.', null);
    if (daGestao.length) add(pr, 'ciclo', propria ? 'Combinar com a gerência as etapas do trimestre' : `Registrar no trimestre: ${daGestao.join(', ')}`,
      `Ainda falta: ${daGestao.join(', ')}. Faltam ${restam} dia(s) para o fim do ${ciclo.atual.trimestre.rotulo}.`, propria ? 'Essas etapas são registradas pela liderança; você pode pedir o agendamento.' : null, propria ? null : 'funcionarios');
  } else fortes.push(`Ciclo do ${ciclo.atual.trimestre.rotulo} completo`);

  // 6. Agenda dos próximos 7 dias.
  const agenda = db.prepare("SELECT titulo, inicio FROM agendamentos WHERE funcionario_id = ? AND status = 'agendado' AND inicio >= ? AND inicio <= ? ORDER BY inicio LIMIT 3")
    .all(funcionarioId, hoje, new Date(Date.parse(hoje) + 8 * 864e5).toISOString().slice(0, 10));
  for (const a of agenda) add(2, 'agenda', `Agendado: ${a.titulo}`, `Marcado para ${dataBr(a.inicio)}${String(a.inicio).length > 10 ? ` às ${String(a.inicio).slice(11, 16)}` : ''}.`, null, 'meu');

  const certs = db.prepare("SELECT COUNT(*) n FROM certificados WHERE funcionario_id = ? AND status = 'emitido'").get(funcionarioId).n;
  if (certs) fortes.push(certs === 1 ? '1 certificado emitido' : `${certs} certificados emitidos`);

  acoes.sort((a, b) => a.prioridade - b.prioridade);
  if (!propria) for (const a of acoes) { a.titulo = terceira(a.titulo); a.porque = terceira(a.porque); a.como = terceira(a.como); }
  const nome = primeiroNome(f?.nome), altas = acoes.filter(a => a.prioridade === 1).length;
  const abertura = !acoes.length ? (propria ? `${nome}, você está em dia. Que tal conhecer um curso opcional ou ajudar um colega?` : `${nome} está em dia com o plano.`)
    : altas ? (propria ? `${nome}, há ${altas === 1 ? '1 ação prioritária' : `${altas} ações prioritárias`} para você. Comece por ela${altas === 1 ? '' : 's'}.` : `${nome} tem ${altas === 1 ? '1 ação prioritária' : `${altas} ações prioritárias`}.`)
      : (propria ? `${nome}, seu foco desta semana está abaixo. Um passo de cada vez.` : `${nome}: ações em andamento, nenhuma urgente.`);
  return {
    visao, gerado_em: new Date().toISOString(), abertura, foco: acoes.slice(0, 3), acoes, pontos_fortes: fortes,
    ciclo: { trimestre: ciclo.atual.trimestre, feitas: ciclo.atual.feitas, total: ciclo.atual.total, dias_restantes: restam },
    observacao: 'Plano gerado automaticamente pela plataforma a partir dos seus registros (regras fixas, sem inteligência artificial externa). Ele não conclui treinamentos, não dá nota e não decide carreira.',
  };
}

// Acompanhamento da equipe (gestão): uma linha por pessoa com a situação do ciclo e a ação mais importante do plano.
function equipe(db, { lojas = null, hoje = new Date().toISOString().slice(0, 10) } = {}) {
  const painel = CICLO.painel(db, { lojas, hoje });
  const linhas = painel.linhas.map(l => {
    const p = plano(db, l.id, { visao: 'lideranca', hoje });
    return { id: l.id, nome: l.nome, loja: l.loja, funcao: l.funcao, ciclo: { situacao: l.situacao, feitas: l.feitas, total: l.total, etapas: l.etapas },
      prioritarias: p.acoes.filter(a => a.prioridade === 1).length, total_acoes: p.acoes.length, principal: p.foco[0] || null };
  });
  linhas.sort((a, b) => b.prioritarias - a.prioritarias || a.nome.localeCompare(b.nome, 'pt-BR'));
  return { trimestre: painel.trimestre, etapas: painel.etapas, resumo: painel.resumo, linhas,
    observacao: 'Ordenado por quem tem mais ações prioritárias, para a liderança saber a quem apoiar primeiro. Não é ranking de desempenho.' };
}

module.exports = { plano, equipe };
