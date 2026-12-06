'use strict';
// Cadastro central de funcionários, acompanhamento inicial, migração da Escala 5×2 e passaporte profissional.
const D = require('../util/datas');
const { agora, novoId, json, transacao, gravarConfig } = require('../db');
const { erro } = require('../http');
const CR = require('./competencias_regras');

const CAMPOS = ['nome', 'estabelecimento_id', 'funcao_id', 'admissao', 'experiencia_anterior_meses', 'nivel_carreira', 'time_almoco', 'jornada_entrada', 'jornada_saida', 'jornada_intervalo_min',
  'habilitado_mentoria', 'habilitado_responder_loja', 'necessita_acompanhamento', 'restricoes_escala', 'preferencias_escala', 'whatsapp_optin', 'telefone', 'ativo'];
const MARCOS = [30, 60, 90, 180];

function validar(d) {
  const e = [];
  if (!String(d.nome || '').trim()) e.push('Nome obrigatório.');
  if (!d.estabelecimento_id) e.push('Estabelecimento obrigatório.');
  if (d.admissao && !D.valida(d.admissao)) e.push('Data de admissão inválida.');
  if (d.nivel_carreira && !['junior', 'pleno', 'senior'].includes(d.nivel_carreira)) e.push('Nível de carreira inválido.');
  if (d.time_almoco && !['1', '2'].includes(String(d.time_almoco))) e.push('Equipe de almoço deve ser A ou B.');
  if (d.telefone && !/^\+?\d{10,14}$/.test(String(d.telefone).replace(/\D/g, ''))) e.push('Telefone inválido.');
  for (const h of ['jornada_entrada', 'jornada_saida']) if (d[h] && !/^\d{2}:\d{2}$/.test(d[h])) e.push('Horário de jornada inválido.');
  return e;
}

const normNome = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function salvarFuncionario(db, dados, usuarioId = null) {
  // Atualização parcial: campos não enviados mantêm o valor atual (nunca apagam dados nem reativam um desligado por omissão).
  if (dados.id) {
    const atual = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(dados.id);
    if (!atual) throw erro(404, 'Funcionário não encontrado.');
    dados = { ...Object.fromEntries(CAMPOS.map(c => [c, atual[c]])), ...Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== undefined)) };
  } else if (!dados.confirmar_duplicidade) {
    // Identificação única: mesmo nome (sem acentos/maiúsculas) na mesma loja, ativo, é provável duplicidade.
    const iguais = db.prepare('SELECT id, nome, admissao FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1').all(dados.estabelecimento_id || '').filter(f => normNome(f.nome) === normNome(dados.nome));
    if (iguais.length) throw erro(409, `Já existe cadastro ativo com o nome "${iguais[0].nome}" nesta loja. Confirme que é outra pessoa para continuar.`, { duplicidade: iguais.map(f => ({ id: f.id, nome: f.nome, admissao: f.admissao })) });
  }
  const e = validar(dados);
  if (e.length) throw erro(422, 'Cadastro inválido.', { erros: e });
  const est = db.prepare('SELECT empresa_id FROM estabelecimentos WHERE id = ?').get(dados.estabelecimento_id);
  if (!est) throw erro(400, 'Estabelecimento inexistente.');
  const vals = CAMPOS.map(c => {
    const v = dados[c];
    if (['habilitado_mentoria', 'habilitado_responder_loja', 'necessita_acompanhamento', 'whatsapp_optin'].includes(c)) return v ? 1 : 0;
    if (c === 'ativo') return v === undefined ? 1 : v ? 1 : 0;
    if (['experiencia_anterior_meses', 'jornada_intervalo_min'].includes(c)) return v === '' || v == null ? (c === 'experiencia_anterior_meses' ? 0 : null) : Number(v);
    if (['nivel_carreira', 'time_almoco', 'restricoes_escala', 'preferencias_escala'].includes(c)) return v == null ? '' : String(v);
    return v === '' ? null : v ?? null;
  });
  const t = agora();
  return transacao(db, () => {
    let id = dados.id;
    const H = require('./historico'), hoje = D.hoje(), just = String(dados.justificativa_historico || '').trim() || 'Alteração registrada pelo cadastro';
    if (id) {
      const antes = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(id);
      if (!antes) throw erro(404, 'Funcionário não encontrado.');
      // A trajetória anterior nunca é sobrescrita: a mudança vira um evento datado no histórico funcional.
      H.garantirAdmissao(db);
      const novaAdm = vals[CAMPOS.indexOf('admissao')];
      if (antes.admissao && novaAdm && novaAdm !== antes.admissao && D.valida(novaAdm)) {
        // Revisão independente RC1 (R1/R1d): corrigir a admissão não pode apagar nem encobrir períodos com férias vinculadas, inclusive canceladas
        // (a sincronização mantém esses períodos; o realinhamento é decisão contábil — PENDÊNCIA 65).
        const FR = require('./ferias_regras'), grade = new Set(FR.periodosAquisitivos(novaAdm, hoje).map(p => `${p.inicio}|${p.fim}`));
        const presos = db.prepare("SELECT DISTINCT p.inicio, p.fim FROM periodos_aquisitivos p JOIN ferias fe ON fe.periodo_id = p.id WHERE p.funcionario_id = ? AND p.origem = 'calculado'").all(id)
          .filter(p => !grade.has(`${p.inicio}|${p.fim}`));
        if (presos.length) throw erro(409, `A nova data de admissão desalinha ${presos.length} período(s) aquisitivo(s) com férias já registradas, inclusive canceladas, (${presos.map(p => D.br(p.inicio) + ' a ' + D.br(p.fim)).join('; ')}). Nada foi alterado. Corrigir a admissão de quem já tem férias registradas exige realinhar essas férias aos novos períodos, o que depende de validação do escritório contábil e ainda não é feito pela plataforma (PENDÊNCIAS, item 65). Não importe períodos para contornar este aviso: isso pode duplicar o saldo.`, { periodos: presos });
      }
      db.prepare(`UPDATE funcionarios SET ${CAMPOS.map(c => c + ' = ?').join(', ')}, atualizado_em = ? WHERE id = ?`).run(...vals, t, id);
      const depois = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(id);
      if (antes.ativo && !depois.ativo) {
        const vig = D.valida(dados.desligamento || '') ? dados.desligamento : hoje;
        const entrada = H.entradaVigente(H.eventosDe(db, id), antes, hoje);
        if ((entrada && vig < entrada) || vig > D.somarMeses(hoje, 12)) throw erro(422, 'Data de desligamento inválida (antes da entrada vigente ou distante demais).');
        H.registrarAutomatico(db, id, 'desligamento', { vigencia: vig }, just, usuarioId);
      }
      else if (!antes.ativo && depois.ativo) H.registrarAutomatico(db, id, 'readmissao', { vigencia: hoje, estabelecimento_id: depois.estabelecimento_id, funcao_id: depois.funcao_id, nivel_carreira: depois.nivel_carreira }, just, usuarioId);
      else if (depois.ativo) {
        if (antes.estabelecimento_id !== depois.estabelecimento_id) H.registrarAutomatico(db, id, 'transferencia', { vigencia: hoje, estabelecimento_id: depois.estabelecimento_id }, just, usuarioId);
        if (antes.funcao_id !== depois.funcao_id && depois.funcao_id) H.registrarAutomatico(db, id, 'funcao', { vigencia: hoje, funcao_id: depois.funcao_id }, just, usuarioId);
        if ((antes.nivel_carreira || '') !== (depois.nivel_carreira || '') && depois.nivel_carreira) H.registrarAutomatico(db, id, 'carreira', { vigencia: hoje, nivel_carreira: depois.nivel_carreira }, just, usuarioId);
      }
      H.aplicarEstadoAtual(db, id, hoje);
    } else {
      id = novoId();
      db.prepare(`INSERT INTO funcionarios (id, empresa_id, ${CAMPOS.join(', ')}, criado_em, atualizado_em) VALUES (?, ?, ${CAMPOS.map(() => '?').join(', ')}, ?, ?)`).run(id, est.empresa_id, ...vals, t, t);
      const n = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(id);
      H.registrarAutomatico(db, id, 'admissao', { vigencia: n.admissao || hoje, estabelecimento_id: n.estabelecimento_id, funcao_id: n.funcao_id, nivel_carreira: n.nivel_carreira }, 'Admissão registrada no cadastro', usuarioId);
    }
    const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(id);
    // Marcos de acompanhamento só para quem ainda está no período de integração (marcos antigos de veteranos não geram pendência).
    if (D.valida(f.admissao)) for (const m of MARCOS) { const prev = D.somarDias(f.admissao, m); if (prev >= D.somarDias(D.hoje(), -60)) db.prepare('INSERT OR IGNORE INTO acompanhamentos (id, funcionario_id, marco_dias, previsto_em) VALUES (?,?,?,?)').run(novoId(), id, m, prev); }
    return f;
  });
}

// Migração segura do backup JSON da Escala 5×2 (prévia + aplicação). Não altera o app de escala.
function importarEscala5x2(db, backup, { estabelecimentoId, aplicar = false }) {
  let st; try { st = typeof backup === 'string' ? JSON.parse(backup) : backup; } catch { throw erro(400, 'Arquivo inválido: não é um JSON.'); }
  if (!st || !Array.isArray(st.employees)) throw erro(400, 'Arquivo não parece um backup da Escala 5×2.');
  if (!db.prepare('SELECT 1 FROM estabelecimentos WHERE id = ?').get(estabelecimentoId)) throw erro(400, 'Estabelecimento inválido.');
  const est = db.prepare('SELECT empresa_id FROM estabelecimentos WHERE id = ?').get(estabelecimentoId);
  const contId = new Map(), contNome = new Map();
  for (const e of st.employees) { contId.set(String(e.id), (contId.get(String(e.id)) || 0) + 1); contNome.set(normNome(e.name), (contNome.get(normNome(e.name)) || 0) + 1); }
  const daLoja = db.prepare('SELECT id, nome, id_escala_5x2 FROM funcionarios WHERE estabelecimento_id = ?').all(estabelecimentoId);
  const linhas = st.employees.map(e => {
    const idE = String(e.id ?? '');
    if (!idE || !String(e.name || '').trim()) return { idEscala: idE, nome: e.name || '', situacao: 'invalido', motivo: 'Sem identificador ou nome.' };
    if (contId.get(idE) > 1) return { idEscala: idE, nome: e.name, situacao: 'duplicado', motivo: 'Identificador repetido no arquivo.' };
    if (contNome.get(normNome(e.name)) > 1) return { idEscala: idE, nome: e.name, situacao: 'duplicado', motivo: 'Nome repetido no arquivo: cadastre manualmente.' };
    const porId = db.prepare('SELECT id, estabelecimento_id FROM funcionarios WHERE id_escala_5x2 = ?').get(idE);
    if (porId && porId.estabelecimento_id !== estabelecimentoId) return { idEscala: idE, nome: e.name, situacao: 'divergente', motivo: 'Identificador já vinculado a cadastro de outra loja.' };
    const existente = porId || daLoja.find(f => normNome(f.nome) === normNome(e.name) && !f.id_escala_5x2);
    return { idEscala: idE, nome: e.name, funcao: e.role, time: e.team || '', admissao: e.admission || null, entrada: e.in, saida: e.out, intervalo: e.break, situacao: existente ? 'atualizar' : 'novo', funcionario_id: existente?.id || null };
  });
  if (!aplicar) return { previa: true, linhas, semanas: Object.keys(st.weeks || {}).length };
  transacao(db, () => {
    const H = require('./historico');
    for (const l of linhas.filter(x => ['novo', 'atualizar'].includes(x.situacao))) {
      let funcao = db.prepare('SELECT id FROM funcoes WHERE empresa_id = ? AND nome = ?').get(est.empresa_id, l.funcao);
      if (!funcao && l.funcao) { const id = novoId(); db.prepare('INSERT INTO funcoes (id, empresa_id, nome, gerencia) VALUES (?,?,?,?)').run(id, est.empresa_id, l.funcao, /gerent|gerênc|supervis|encarreg|coordena|líder/i.test(l.funcao) ? 1 : 0); funcao = { id }; }
      const t = agora();
      if (l.funcionario_id) db.prepare('UPDATE funcionarios SET id_escala_5x2 = ?, time_almoco = ?, jornada_entrada = ?, jornada_saida = ?, jornada_intervalo_min = ?, atualizado_em = ? WHERE id = ?').run(l.idEscala, ['1', '2'].includes(l.time) ? l.time : '', l.entrada || null, l.saida || null, l.intervalo || null, t, l.funcionario_id);
      else {
        const nid = novoId(), adm = D.valida(l.admissao || '') ? l.admissao : null;
        db.prepare('INSERT INTO funcionarios (id, empresa_id, estabelecimento_id, nome, funcao_id, admissao, time_almoco, jornada_entrada, jornada_saida, jornada_intervalo_min, id_escala_5x2, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(nid, est.empresa_id, estabelecimentoId, l.nome, funcao?.id || null, adm, ['1', '2'].includes(l.time) ? l.time : '', l.entrada || null, l.saida || null, l.intervalo || null, l.idEscala, t, t);
        H.registrarAutomatico(db, nid, 'admissao', { vigencia: adm || D.hoje(), estabelecimento_id: estabelecimentoId, funcao_id: funcao?.id || null }, 'Admissão registrada pela migração da Escala 5×2', null);
      }
    }
    gravarConfig(db, `escala5x2_semanas:${estabelecimentoId}`, st.weeks || {}); // por loja: a importação de uma loja não sobrescreve a outra
  });
  return { previa: false, linhas: linhas.filter(x => ['novo', 'atualizar'].includes(x.situacao)).length, ignoradas: linhas.filter(x => !['novo', 'atualizar'].includes(x.situacao)), semanas: Object.keys(st.weeks || {}).length };
}

// Passaporte de desenvolvimento: somente os dados do próprio funcionário, sem ranking.
function passaporte(db, funcionarioId) {
  const f = db.prepare('SELECT f.id, f.nome, f.admissao, f.nivel_carreira, f.funcao_id, f.estabelecimento_id, fu.nome AS funcao, e.nome AS estabelecimento FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id JOIN estabelecimentos e ON e.id = f.estabelecimento_id WHERE f.id = ?').get(funcionarioId);
  if (!f) throw erro(404, 'Funcionário não encontrado.');
  const dados = { requisitos: db.prepare('SELECT * FROM requisitos').all(), individuais: db.prepare('SELECT * FROM requisitos_individuais').all(), registros: db.prepare('SELECT * FROM niveis_demonstrados WHERE funcionario_id = ?').all(f.id), competencias: db.prepare('SELECT * FROM competencias').all() };
  const provas = db.prepare("SELECT id, tipo, modulo, status, nota, disponivel_em, finalizada_em, pendente_revisao FROM provas WHERE funcionario_id = ? AND status <> 'cancelada' ORDER BY criada_em").all(f.id);
  const finalizadas = provas.filter(p => p.status === 'finalizada');
  const plano = db.prepare("SELECT * FROM planos WHERE funcionario_id = ? AND status = 'ativo' ORDER BY criado_em DESC LIMIT 1").get(f.id);
  const comps = CR.analisarIndividual(f, dados);
  // §17 Trilhas de aprendizagem = segmentos das competências exigidas; progresso = competências na meta ÷ exigidas (não avaliada não conta como zero, é mostrada à parte).
  const segDe = new Map(db.prepare('SELECT c.id, s.nome FROM competencias c JOIN segmentos s ON s.id = c.segmento_id').all().map(x => [x.id, x.nome]));
  const trilhas = new Map();
  for (const i of comps.itens) {
    const k = segDe.get(i.competencia_id) || 'Geral';
    if (!trilhas.has(k)) trilhas.set(k, { trilha: k, total: 0, naMeta: 0, autonomas: 0, naoAvaliadas: 0 });
    const t = trilhas.get(k); t.total++; if (i.situacao === 'atinge') t.naMeta++; if (i.autonomo) t.autonomas++; if (i.situacao === 'nao_avaliado') t.naoAvaliadas++;
  }
  const treinos = db.prepare("SELECT COUNT(*) n FROM treinamento_participantes WHERE funcionario_id = ? AND presenca = 'presente'").get(f.id).n;
  return {
    funcionario: { nome: f.nome, funcao: f.funcao, estabelecimento: f.estabelecimento, admissao: f.admissao, nivelCarreira: f.nivel_carreira },
    competencias: comps, trilhas: [...trilhas.values()].map(t => ({ ...t, progresso: t.total ? Math.round(1000 * t.naMeta / t.total) / 10 : null })), treinamentosRealizados: treinos,
    resultadoInicial: finalizadas[0] ? { nota: finalizadas[0].nota, data: finalizadas[0].finalizada_em } : null,
    resultadoAtual: finalizadas.length ? { nota: finalizadas.at(-1).nota, data: finalizadas.at(-1).finalizada_em } : null,
    historico: finalizadas.map(p => ({ data: p.finalizada_em, modulo: p.modulo, tipo: p.tipo, nota: p.nota })),
    proximasAvaliacoes: provas.filter(p => ['agendada', 'disponivel', 'em_andamento'].includes(p.status)).map(p => ({ id: p.id, modulo: p.modulo, tipo: p.tipo, status: p.status, disponivelEm: p.disponivel_em })),
    plano: plano ? { reavaliarEm: plano.reavaliar_em, itens: json(plano.itens, []), alertas: json(plano.alertas, []) } : null,
    agenda: db.prepare("SELECT tipo, titulo, inicio, fim, status FROM agendamentos WHERE funcionario_id = ? AND status = 'agendado' ORDER BY inicio").all(f.id),
    certificados: db.prepare('SELECT numero, titulo, categoria, carga_horaria, concluido_em, status FROM certificados WHERE funcionario_id = ? ORDER BY sequencia').all(f.id),
    revisoes: db.prepare('SELECT id, texto, status, resposta, criada_em FROM solicitacoes_revisao WHERE funcionario_id = ? ORDER BY criada_em DESC').all(f.id),
  };
}

// LGPD: exportação dos dados pessoais de um titular (art. 18).
function exportarDadosTitular(db, funcionarioId) {
  const um = (sql) => db.prepare(sql).all(funcionarioId);
  return {
    geradoEm: agora(), funcionario: db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(funcionarioId),
    ferias: um('SELECT * FROM ferias WHERE funcionario_id = ?'), ausencias: um('SELECT * FROM ausencias WHERE funcionario_id = ?'),
    competencias: um('SELECT * FROM niveis_demonstrados WHERE funcionario_id = ?'), autoavaliacoes: um('SELECT * FROM autoavaliacoes WHERE funcionario_id = ?'),
    provas: um('SELECT id, tipo, modulo, status, nota, criada_em, finalizada_em FROM provas WHERE funcionario_id = ?'),
    avaliacoesObservadas: um('SELECT * FROM avaliacoes_observadas WHERE funcionario_id = ?'), estilos: um('SELECT * FROM estilos_respostas WHERE funcionario_id = ?'),
    planos: um('SELECT * FROM planos WHERE funcionario_id = ?'), agendamentos: um('SELECT * FROM agendamentos WHERE funcionario_id = ?'),
    certificados: um('SELECT numero, titulo, categoria, carga_horaria, concluido_em, emitido_em, status FROM certificados WHERE funcionario_id = ?'),
    notificacoes: um('SELECT canal, modelo, texto, status, criada_em, enviada_em FROM notificacoes WHERE funcionario_id = ?'),
    ponto: um('SELECT data, marcacoes, origem, situacao FROM ponto_registros WHERE funcionario_id = ?'),
    usuario: db.prepare('SELECT login, nome, papel, ativo, criado_em FROM usuarios WHERE funcionario_id = ?').all(funcionarioId),
    // Completo por construção (revisão independente RC1): todas as demais tabelas com vínculo ao titular, sem segredos nem gabaritos.
    demaisRegistros: demaisDoTitular(db, funcionarioId),
  };
}
const JA_EXPORTADAS = new Set(['funcionarios', 'ferias', 'ausencias', 'niveis_demonstrados', 'autoavaliacoes', 'provas', 'avaliacoes_observadas', 'estilos_respostas', 'planos', 'agendamentos', 'certificados', 'notificacoes', 'ponto_registros', 'usuarios', 'sessoes']);
const COLUNAS_VINCULO = ['funcionario_id', 'mentor_id', 'aprendiz_id', 'participante_id'];
const COLUNA_SIGILOSA = /hash|token|csrf|senha|gabarito|^itens$|chave_acesso/i;
function demaisDoTitular(db, fid) {
  const out = {};
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND substr(name, 1, 1) <> '_' ORDER BY name").all()) {
    if (JA_EXPORTADAS.has(name)) continue;
    const cols = db.prepare(`PRAGMA table_info("${name}")`).all().map(c => c.name), vinc = cols.filter(c => COLUNAS_VINCULO.includes(c));
    if (!vinc.length) continue;
    const visiveis = cols.filter(c => !COLUNA_SIGILOSA.test(c)).map(c => `"${c}"`).join(', ');
    const linhas = db.prepare(`SELECT ${visiveis} FROM "${name}" WHERE ${vinc.map(c => `"${c}" = ?`).join(' OR ')}`).all(...vinc.map(() => fid));
    if (linhas.length) out[name] = linhas;
  }
  // Vínculos indiretos (revisão independente RC1, N1): elegibilidade por alvo, respostas e revisões das próprias provas,
  // atividades da agenda em que o titular é o responsável.
  const extra = {
    ev_elegibilidade: ["SELECT * FROM ev_elegibilidade WHERE alvo_tipo = 'funcionario' AND alvo_id = ?", [fid]],
    respostas: ['SELECT r.* FROM respostas r JOIN provas p ON p.id = r.prova_id WHERE p.funcionario_id = ? ORDER BY r.prova_id, r.item', [fid]],
    revisoes_humanas: ['SELECT r.prova_id, r.item, r.pontuacao, r.comentario, r.registrado_em FROM revisoes_humanas r JOIN provas p ON p.id = r.prova_id WHERE p.funcionario_id = ?', [fid]],
    agenda_atividades_responsavel: ['SELECT * FROM agenda_atividades WHERE responsavel_id = ?', [fid]],
  };
  for (const [nome, [sql, args]] of Object.entries(extra)) {
    try { const linhas = db.prepare(sql).all(...args); if (linhas.length) out[nome] = linhas; } catch { /* tabela ausente em base antiga */ }
  }
  return out;
}

// Semanas da migração legada da Escala 5×2 de uma loja (com leitura da chave global antiga, de bases anteriores).
function semanasLegado(db, estabelecimentoId) {
  const { obterConfig } = require('../db');
  return obterConfig(db, `escala5x2_semanas:${estabelecimentoId}`, null) || obterConfig(db, 'escala5x2_semanas', null);
}
module.exports = { semanasLegado, CAMPOS, MARCOS, salvarFuncionario, importarEscala5x2, passaporte, exportarDadosTitular };
