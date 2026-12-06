'use strict';
// BETA 0.6 — Sincronização SEMIAUTOMÁTICA (somente leitura) com a Escala 5×2 e classificação humana de descansos.
// • A pasta de sincronização é definida por quem inicia o servidor (opção --pasta-escala ou variável MUNDIAL_PASTA_ESCALA), nunca pela web.
//   Nela ficam os arquivos JSON que a própria escala grava ("Vincular arquivo" ou "Baixar cópia de segurança"). A escala não é alterada.
// • Cada versão nova detectada vira uma sincronização PENDENTE, com alterações e divergências; só entra na plataforma após confirmação humana.
// • Situação da escala: considera cobertura do período, alterações pendentes na fonte, semanas em revisão, vínculos e a última CONFIRMAÇÃO
//   da fonte — não apenas um prazo fixo desde a importação.
// • DSR × segundo dia de folga: a 2.36 não distingue; a classificação é sempre humana, justificada e imutável (nada é presumido).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { agora, novoId, transacao, json, obterConfig, gravarConfig } = require('../db');
const { erro } = require('../http');
const D = require('../util/datas');
const P = require('./parametros_agenda');
const EI = require('./escala_integracao');

const LIMITE_ARQUIVO = 20 * 1024 * 1024;
const NOME_OK = /^[\w .()\-À-ÿ]{1,120}\.json$/i;
const cfgEscala = db => ({ ...P.ESCALA_PADRAO, ...obterConfig(db, 'escala', {}) });
const DESCANSOS = { dsr: 'DSR (descanso semanal remunerado)', segunda_folga: 'Segundo dia de folga', nao_identificada: 'Folga não identificada' };

// ---------- Pasta de sincronização ----------
function pastaInfo(pasta) {
  if (!pasta) return { configurada: false, motivo: 'Pasta de sincronização não configurada no servidor (opção --pasta-escala). A importação manual continua disponível.' };
  try { if (!fs.statSync(pasta).isDirectory()) throw new Error(); } catch { return { configurada: false, motivo: 'A pasta de sincronização configurada não está acessível.' }; }
  const arquivos = fs.readdirSync(pasta, { withFileTypes: true }).filter(e => e.isFile() && NOME_OK.test(e.name)).map(e => {
    const st = fs.statSync(path.join(pasta, e.name)); return { nome: e.name, tamanho: st.size, modificado_em: st.mtime.toISOString() };
  }).sort((a, b) => a.nome.localeCompare(b.nome));
  return { configurada: true, arquivos };
}
function lerArquivo(pasta, nome) {
  if (!pasta || !NOME_OK.test(nome) || path.basename(nome) !== nome) throw erro(400, 'Arquivo inválido.');
  const alvo = path.join(pasta, nome), st = fs.statSync(alvo);
  if (!st.isFile() || st.size > LIMITE_ARQUIVO) throw erro(400, 'Arquivo ausente ou maior que o limite (20 MB).');
  return { texto: fs.readFileSync(alvo, 'utf8'), modificado_em: st.mtime.toISOString() };
}
function mapeamento(db) { return obterConfig(db, 'escala_sinc', { arquivos: {} }); }
function salvarMapeamento(db, arquivos) {
  const ests = new Set(db.prepare('SELECT id FROM estabelecimentos').all().map(e => e.id)), limpo = {};
  for (const [nome, est] of Object.entries(arquivos || {})) {
    if (!NOME_OK.test(nome)) throw erro(400, `Nome de arquivo inválido: ${nome}`);
    if (est && !ests.has(est)) throw erro(400, 'Estabelecimento inválido.');
    if (est) limpo[nome] = est;
  }
  if (new Set(Object.values(limpo)).size !== Object.values(limpo).length) throw erro(409, 'Cada estabelecimento deve corresponder a um único arquivo.');
  gravarConfig(db, 'escala_sinc', { arquivos: limpo });
  return { arquivos: limpo };
}

// Alterações entre o que está na plataforma e o arquivo (por pessoa e dia), sem gravar nada.
function alteracoes(db, texto, estabelecimentoId) {
  const st = EI.lerBackup(texto), novos = EI.diasDe(db, st, estabelecimentoId);
  if (!novos.length) return { incluidos: 0, alterados: 0, removidos: 0, exemplos: [] };
  const datas = novos.map(d => d.data).sort(), ini = datas[0], fim = datas[datas.length - 1];
  const atuais = new Map(db.prepare('SELECT d.*, f.nome FROM escala_dias d JOIN funcionarios f ON f.id = d.funcionario_id WHERE d.estabelecimento_id = ? AND d.data BETWEEN ? AND ?').all(estabelecimentoId, ini, fim).map(d => [d.funcionario_id + '|' + d.data, d]));
  const nomes = new Map(db.prepare('SELECT id, nome FROM funcionarios WHERE estabelecimento_id = ?').all(estabelecimentoId).map(f => [f.id, f.nome]));
  const out = { incluidos: 0, alterados: 0, removidos: 0, exemplos: [] }, vistos = new Set();
  const ex = (tipo, nome, data, texto) => { if (out.exemplos.length < 40) out.exemplos.push({ tipo, funcionario: nome, data, texto }); };
  const desc = d => `${d.situacao}${d.entrada ? ` ${d.entrada}–${d.saida}` : ''}`;
  for (const n of novos) {
    const k = n.funcionario_id + '|' + n.data; vistos.add(k);
    const a = atuais.get(k);
    if (!a) { out.incluidos++; ex('inclusao', nomes.get(n.funcionario_id), n.data, `Novo dia: ${desc(n)}.`); }
    else if (a.situacao !== n.situacao || (a.entrada || null) !== (n.entrada || null) || (a.saida || null) !== (n.saida || null) || (a.almoco_inicio || null) !== (n.almoco_inicio || null)) {
      out.alterados++; ex('alteracao', a.nome, n.data, `${desc(a)} → ${desc(n)}.`);
    }
  }
  // Remoção só dentro das semanas presentes no arquivo (as lacunas são preservadas na aplicação).
  const segDe = d => D.somarDias(d, -((D.diaSemana(d) + 6) % 7)), semanasArq = new Set(novos.map(n => segDe(n.data)));
  for (const [k, a] of atuais) if (!vistos.has(k) && semanasArq.has(segDe(a.data))) { out.removidos++; ex('remocao', a.nome, a.data, `Dia deixa de constar no arquivo (${desc(a)}).`); }
  return out;
}

function registrarPendente(db, { estabelecimentoId, origem, arquivo, texto, modificadoEm = null }) {
  const a = EI.analisar(db, texto, { estabelecimentoId });
  const resumo = { contagem: a.contagem, divergencias: a.divergencias.length, semEscala: a.semEscala.length, semanas: a.semanas, alteracoes: alteracoes(db, texto, estabelecimentoId),
    arquivoModificadoEm: modificadoEm };
  return transacao(db, () => {
    db.prepare("UPDATE escala_sincronizacoes SET status = 'substituida', decidido_em = ?, motivo = 'Nova versão detectada na fonte antes da confirmação.' WHERE estabelecimento_id = ? AND status = 'pendente'").run(agora(), estabelecimentoId);
    const id = novoId();
    db.prepare(`INSERT INTO escala_sincronizacoes (id, estabelecimento_id, origem, arquivo, hash, conteudo, versao_escala, atualizado_na_fonte, periodo_inicio, periodo_fim, resumo, status, detectado_em)
      VALUES (?,?,?,?,?,?,?,?,?,?,?, 'pendente', ?)`).run(id, estabelecimentoId, origem, arquivo || null, a.hash, texto, a.versaoEscala, a.atualizadoNaFonte || modificadoEm, a.periodo.inicio, a.periodo.fim, JSON.stringify(resumo), agora());
    return { id, ...resumo, hash: a.hash };
  });
}

// Verificação da pasta (agendador ou "Verificar agora"). Nunca aplica: só confirma a fonte ou registra pendências.
function verificarPasta(db, pasta) {
  const info = pastaInfo(pasta);
  if (!info.configurada) return { configurada: false, motivo: info.motivo, resultados: [] };
  const mapa = mapeamento(db).arquivos, resultados = [];
  for (const [nome, est] of Object.entries(mapa)) {
    try {
      const { texto, modificado_em } = lerArquivo(pasta, nome);
      const hash = crypto.createHash('sha256').update(texto).digest('hex');
      const ultima = db.prepare('SELECT id, hash FROM escala_importacoes WHERE estabelecimento_id = ? ORDER BY importado_em DESC LIMIT 1').get(est);
      if (ultima?.hash === hash) {
        db.prepare('UPDATE escala_importacoes SET verificado_em = ? WHERE id = ?').run(agora(), ultima.id);
        resultados.push({ arquivo: nome, estabelecimento_id: est, resultado: 'sem_alteracao' }); continue;
      }
      if (db.prepare("SELECT 1 FROM escala_sincronizacoes WHERE estabelecimento_id = ? AND hash = ? AND status = 'pendente'").get(est, hash)) { resultados.push({ arquivo: nome, estabelecimento_id: est, resultado: 'pendente' }); continue; }
      if (db.prepare("SELECT 1 FROM escala_sincronizacoes WHERE estabelecimento_id = ? AND hash = ? AND status = 'descartada'").get(est, hash)) { resultados.push({ arquivo: nome, estabelecimento_id: est, resultado: 'descartada_antes' }); continue; }
      const r = registrarPendente(db, { estabelecimentoId: est, origem: 'pasta', arquivo: nome, texto, modificadoEm: modificado_em });
      resultados.push({ arquivo: nome, estabelecimento_id: est, resultado: 'nova_pendencia', id: r.id });
    } catch (e) { resultados.push({ arquivo: nome, estabelecimento_id: est, resultado: 'erro', erro: e.message }); }
  }
  gravarConfig(db, 'escala_sinc_ultima', { em: agora(), resultados });
  return { configurada: true, resultados };
}

function detalhe(db, id) {
  const s = db.prepare('SELECT * FROM escala_sincronizacoes WHERE id = ?').get(id);
  if (!s) throw erro(404, 'Sincronização não encontrada.');
  const base = { ...s, conteudo: undefined, resumo: json(s.resumo, {}) };
  if (s.status !== 'pendente') return base;
  return { ...base, analise: EI.analisar(db, s.conteudo, { estabelecimentoId: s.estabelecimento_id }), alteracoes: alteracoes(db, s.conteudo, s.estabelecimento_id) };
}
function aplicarPendente(db, id, { usuarioId, vinculos }) {
  const s = db.prepare('SELECT * FROM escala_sincronizacoes WHERE id = ?').get(id);
  if (!s) throw erro(404, 'Sincronização não encontrada.');
  if (s.status !== 'pendente') throw erro(409, `Esta sincronização já está "${s.status}".`);
  const res = EI.aplicar(db, s.conteudo, { estabelecimentoId: s.estabelecimento_id, usuarioId, vinculos,
    origem: s.origem === 'pasta' ? `Escala 5×2 — pasta de sincronização (${s.arquivo})` : 'Escala 5×2 — backup JSON (envio manual)', sincronizacaoId: id });
  // Dados minimizados: após a decisão, o conteúdo bruto não é mais guardado (fica o hash e o resumo).
  db.prepare("UPDATE escala_sincronizacoes SET status = 'aplicada', decidido_por = ?, decidido_em = ?, importacao_id = ?, conteudo = '' WHERE id = ?").run(usuarioId, agora(), res.id, id);
  if (s.atualizado_na_fonte) db.prepare('UPDATE escala_importacoes SET atualizado_na_fonte = COALESCE(atualizado_na_fonte, ?) WHERE id = ?').run(s.atualizado_na_fonte, res.id);
  return res;
}
function descartar(db, id, { usuarioId, motivo }) {
  if (String(motivo || '').trim().length < 10) throw erro(400, 'Informe o motivo do descarte (ao menos 10 caracteres).');
  const s = db.prepare('SELECT status FROM escala_sincronizacoes WHERE id = ?').get(id);
  if (!s) throw erro(404, 'Sincronização não encontrada.');
  if (s.status !== 'pendente') throw erro(409, `Esta sincronização já está "${s.status}".`);
  db.prepare("UPDATE escala_sincronizacoes SET status = 'descartada', decidido_por = ?, decidido_em = ?, motivo = ?, conteudo = '' WHERE id = ?").run(usuarioId, agora(), String(motivo).trim(), id);
  return { id, status: 'descartada' };
}
function listar(db, lojas) {
  const cond = lojas ? `WHERE estabelecimento_id IN (${lojas.map(() => '?').join(',')})` : '';
  return db.prepare(`SELECT id, estabelecimento_id, origem, arquivo, versao_escala, atualizado_na_fonte, periodo_inicio, periodo_fim, resumo, status, detectado_em, decidido_em, motivo
    FROM escala_sincronizacoes ${cond} ORDER BY detectado_em DESC LIMIT 60`).all(...(lojas || [])).map(s => ({ ...s, resumo: json(s.resumo, {}) }));
}

// ---------- Situação (não depende exclusivamente do prazo fixo) ----------
function situacao(db, estabelecimentoId, hoje = D.hoje()) {
  const cfg = cfgEscala(db);
  const u = db.prepare('SELECT * FROM escala_importacoes WHERE estabelecimento_id = ? ORDER BY importado_em DESC LIMIT 1').get(estabelecimentoId);
  const pend = db.prepare("SELECT id, detectado_em, arquivo, origem FROM escala_sincronizacoes WHERE estabelecimento_id = ? AND status = 'pendente' ORDER BY detectado_em DESC LIMIT 1").get(estabelecimentoId);
  const sinc = mapeamento(db).arquivos, arquivoSinc = Object.keys(sinc).find(k => sinc[k] === estabelecimentoId) || null;
  const modo = arquivoSinc ? 'semiautomatica' : 'manual';
  const modoRotulo = arquivoSinc ? `Sincronização semiautomática pela pasta (${arquivoSinc}) — confirmação humana obrigatória` : 'Importação manual (sincronização automática não disponível)';
  if (!u) return { estado: pend ? 'pendente' : 'inexistente', rotulo: pend ? 'Versão da escala aguardando confirmação' : 'Escala não importada', modo, modoRotulo, pendente: pend || null,
    detalhe: 'Folgas da escala oficial não estão disponíveis: a disponibilidade fica "prevista", nunca confirmada.', limitacoes: [] };
  const resumo = json(u.resumo, {}), verificado = u.verificado_em || u.importado_em;
  const idadeVerif = D.diasEntre(verificado.slice(0, 10), hoje), horizonte = D.somarDias(hoje, cfg.horizonteDias);
  const limites = [], graves = [];
  if (pend) graves.push(`Há uma versão mais nova da escala aguardando confirmação (detectada em ${D.br(pend.detectado_em.slice(0, 10))}).`);
  if (!u.periodo_fim || u.periodo_fim < hoje) graves.push(u.periodo_fim ? `A escala importada termina em ${D.br(u.periodo_fim)}.` : 'Período da escala não identificado.');
  else if (u.periodo_inicio > hoje) graves.push(`A escala importada começa só em ${D.br(u.periodo_inicio)}.`);
  if (u.periodo_fim && u.periodo_fim >= hoje && u.periodo_fim < horizonte) limites.push(`Cobertura até ${D.br(u.periodo_fim)} (horizonte desejado: ${cfg.horizonteDias} dias).`);
  if (resumo.semanas?.revisar) limites.push(`${resumo.semanas.revisar} semana(s) marcada(s) para revisão na escala.`);
  if (resumo.pendentes?.length) limites.push(`${resumo.pendentes.length} pessoa(s) da escala sem vínculo confirmado.`);
  if (resumo.semEscala) limites.push(`${resumo.semEscala} cadastro(s) da loja sem correspondência na escala.`);
  const semConfirmacao = idadeVerif > cfg.validadeDias;
  if (semConfirmacao) limites.push(`Fonte não confirmada há ${idadeVerif} dias${arquivoSinc ? ' (verifique a pasta de sincronização)' : ' (reimporte para confirmar que não houve mudanças)'}.`);
  const estado = graves.length ? 'desatualizada' : semConfirmacao ? 'verificar' : limites.length ? 'incompleta' : 'atualizada';
  const ROT = { atualizada: 'Escala atualizada', desatualizada: 'Escala desatualizada', incompleta: 'Escala incompleta', verificar: 'Escala sem confirmação recente' };
  return { estado, rotulo: ROT[estado], modo, modoRotulo, importadoEm: u.importado_em, verificadoEm: verificado, atualizadoNaFonte: u.atualizado_na_fonte || null, origem: u.origem,
    versaoEscala: u.versao_escala || null, versaoRotulo: u.versao_escala || 'Não informada no arquivo (a escala 2.36 não grava a versão no backup)',
    periodo: { inicio: u.periodo_inicio, fim: u.periodo_fim }, idadeDias: D.diasEntre(u.importado_em.slice(0, 10), hoje), idadeVerificacaoDias: idadeVerif,
    pendente: pend || null, limitacoes: [...graves, ...limites], resumo };
}
// Usada pela disponibilidade: a escala só "confirma" um dia se cobre a data, não há versão pendente e a fonte foi confirmada recentemente.
function confirmaDia(db, estabelecimentoId, data, hoje = D.hoje()) {
  const s = situacao(db, estabelecimentoId, hoje);
  if (!s.importadoEm) return { existe: false, atualizada: false, motivo: s.rotulo };
  const cobre = s.periodo.inicio && s.periodo.inicio <= data && s.periodo.fim >= data;
  const ok = cobre && !s.pendente && s.idadeVerificacaoDias <= cfgEscala(db).validadeDias;
  return { existe: true, atualizada: ok, importadoEm: s.importadoEm, motivo: ok ? null : !cobre ? 'Dia fora do período da escala importada.' : s.pendente ? 'Versão mais nova da escala aguardando confirmação.' : 'Fonte da escala sem confirmação recente.' };
}

// ---------- DSR × segundo dia de folga ----------
function descansoEfetivo(db, fid, data) {
  const c = db.prepare('SELECT descanso, justificativa, classificado_por, classificado_em FROM escala_descansos WHERE funcionario_id = ? AND data = ? ORDER BY classificado_em DESC, rowid DESC LIMIT 1').get(fid, data);
  return c || null;
}
function anotarDescansos(db, dias) {
  return dias.map(d => {
    if (d.situacao !== 'folga') return { ...d, descanso_efetivo: null };
    const c = descansoEfetivo(db, d.funcionario_id, d.data);
    const ef = c?.descanso || d.descanso || 'nao_identificada';
    return { ...d, descanso_efetivo: ef, descanso_rotulo: DESCANSOS[ef], descanso_origem: c ? 'classificacao_humana' : 'escala', descanso_classificacao: c };
  });
}
const segundaDe = data => D.somarDias(data, -((new Date(data + 'T12:00:00Z').getUTCDay() + 6) % 7));
function classificar(db, { funcionario_id, data, descanso, justificativa, complementar = false }, usuario) {
  if (!DESCANSOS[descanso]) throw erro(400, 'Classificação inválida.');
  if (String(justificativa || '').trim().length < 10) throw erro(400, 'Justifique a classificação (ao menos 10 caracteres): ex.: confirmado com o escritório contábil.');
  const dia = db.prepare('SELECT * FROM escala_dias WHERE funcionario_id = ? AND data = ?').get(funcionario_id, data);
  if (!dia || dia.situacao !== 'folga') throw erro(409, 'Só é possível classificar um dia que conste como folga na escala importada.');
  const seg = segundaDe(data), dom = D.somarDias(seg, 6);
  const folgas = anotarDescansos(db, db.prepare("SELECT * FROM escala_dias WHERE funcionario_id = ? AND data BETWEEN ? AND ? AND situacao = 'folga' ORDER BY data").all(funcionario_id, seg, dom));
  if (descanso === 'dsr' && folgas.some(f => f.data !== data && f.descanso_efetivo === 'dsr')) throw erro(409, 'Já existe um DSR classificado nesta semana para esta pessoa. Reclassifique o outro dia antes.');
  const t = agora(), ins = db.prepare('INSERT INTO escala_descansos (id, funcionario_id, data, descanso, justificativa, classificado_por, classificado_em) VALUES (?,?,?,?,?,?,?)');
  const feitos = [{ data, descanso }], avisos = [];
  transacao(db, () => {
    ins.run(novoId(), funcionario_id, data, descanso, String(justificativa).trim(), usuario?.nome || null, t);
    // Complemento opcional, somente se pedido e sem ambiguidade (exatamente uma outra folga na semana).
    if (complementar && descanso !== 'nao_identificada') {
      const outras = folgas.filter(f => f.data !== data);
      if (outras.length === 1) {
        const comp = descanso === 'dsr' ? 'segunda_folga' : 'dsr';
        ins.run(novoId(), funcionario_id, outras[0].data, comp, `Complemento da classificação de ${D.br(data)} (decisão humana): ${String(justificativa).trim()}`, usuario?.nome || null, t);
        feitos.push({ data: outras[0].data, descanso: comp });
      } else avisos.push(outras.length ? `Há ${outras.length} outras folgas na semana: classifique cada uma individualmente.` : 'Não há outra folga nesta semana para complementar.');
    }
  });
  return { classificados: feitos, avisos };
}
function pendenciasDescanso(db, estabelecimentoId, { inicio = D.hoje(), fim = null } = {}) {
  const ate = fim || D.somarDias(inicio, 41);
  const dias = anotarDescansos(db, db.prepare(`SELECT d.*, f.nome FROM escala_dias d JOIN funcionarios f ON f.id = d.funcionario_id
    WHERE d.estabelecimento_id = ? AND d.situacao = 'folga' AND d.data BETWEEN ? AND ? ORDER BY d.data, f.nome`).all(estabelecimentoId, inicio, ate));
  const total = { dsr: 0, segunda_folga: 0, nao_identificada: 0 };
  for (const d of dias) total[d.descanso_efetivo]++;
  return { inicio, fim: ate, total, pendentes: dias.filter(d => d.descanso_efetivo === 'nao_identificada').slice(0, 200).map(d => ({ funcionario_id: d.funcionario_id, nome: d.nome, data: d.data, semana: segundaDe(d.data) })) };
}

module.exports = { DESCANSOS, LIMITE_ARQUIVO, pastaInfo, lerArquivo, mapeamento, salvarMapeamento, alteracoes, registrarPendente, verificarPasta, detalhe, aplicarPendente, descartar, listar,
  situacao, confirmaDia, descansoEfetivo, anotarDescansos, classificar, pendenciasDescanso, segundaDe };
