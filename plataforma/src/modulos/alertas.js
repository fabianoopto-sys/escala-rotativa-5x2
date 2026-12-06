'use strict';
// Central de alertas: vermelho (impedimento legal/risco crítico), laranja (risco operacional),
// azul (oportunidade de melhoria) e verde (validação). Nenhuma pontuação compensa um vermelho.
const { agora, novoId } = require('../db');
const D = require('../util/datas');
const CR = require('./competencias_regras');
const ferias = require('./ferias');
const { erro } = require('../http');

const PRIORIDADE = { vermelho: 1, laranja: 2, azul: 3, verde: 4 };

function upsert(db, a) {
  const t = agora(), existente = db.prepare('SELECT * FROM alertas WHERE chave = ?').get(a.chave);
  if (existente) {
    if (existente.status === 'descartado') return existente.id; // descartado com justificativa: não reabre (nova faixa = nova chave)
    // "Resolvido", mas a condição continua presente: reabre (um risco legal não some só porque foi marcado como resolvido).
    if (existente.status === 'resolvido') { db.prepare("UPDATE alertas SET status = 'aberto', atualizado_em = ? WHERE id = ?").run(t, existente.id); db.prepare('INSERT INTO alerta_historico (alerta_id, quando, status, comentario) VALUES (?,?,?,?)').run(existente.id, t, 'aberto', 'Reaberto automaticamente: a condição continua presente'); }
    db.prepare('UPDATE alertas SET titulo=?, descricao=?, sugestao=?, cor=?, prioridade=?, atualizado_em=? WHERE id=?').run(a.titulo, a.descricao, a.sugestao || null, a.cor, PRIORIDADE[a.cor], t, existente.id);
    return existente.id;
  }
  const id = novoId();
  db.prepare('INSERT INTO alertas (id, chave, categoria, cor, prioridade, titulo, descricao, funcionario_id, estabelecimento_id, responsavel, sugestao, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, a.chave, a.categoria, a.cor, PRIORIDADE[a.cor], a.titulo, a.descricao, a.funcionario_id || null, a.estabelecimento_id || null, a.responsavel || 'Administração', a.sugestao || null, t, t);
  db.prepare('INSERT INTO alerta_historico (alerta_id, quando, status, comentario) VALUES (?,?,?,?)').run(id, t, 'aberto', 'Gerado automaticamente');
  return id;
}

function gerar(db, hoje = D.hoje()) {
  const ativos = new Set();
  const add = a => { ativos.add(a.chave); upsert(db, a); };
  const funcs = db.prepare('SELECT * FROM funcionarios WHERE ativo = 1').all();
  let vermelhosFerias = 0;
  // 1) Férias: vencimento, prazo de comunicação e revisão administrativa.
  for (const f of funcs) {
    for (const p of ferias.situacaoFuncionario(db, f, hoje)) {
      if (p.alerta && p.saldo > 0) {
        if (p.alerta.cor === 'vermelho') vermelhosFerias++;
        add({ chave: `ferias:${p.id}:${p.alerta.faixa}`, categoria: 'Férias', cor: p.alerta.cor, titulo: `Férias de ${f.nome}: ${p.saldo} dia(s) a conceder`, descricao: `${p.alerta.texto} Período aquisitivo ${D.br(p.inicio)} a ${D.br(p.fim)}; concessivo até ${D.br(p.fimConcessivo)}.`,
          funcionario_id: f.id, estabelecimento_id: f.estabelecimento_id, sugestao: p.ultimaDataSegura ? `Última data segura de início: ${D.br(p.ultimaDataSegura.inicio)} (comunicar até ${D.br(p.ultimaDataSegura.comunicarAte)}).` : 'Programe as férias imediatamente e consulte o escritório contábil.' });
      }
    }
    for (const fe of db.prepare("SELECT * FROM ferias WHERE funcionario_id = ? AND revisao_administrativa = 1 AND status IN ('programada','aprovada')").all(f.id))
      add({ chave: `ferias_revisao:${fe.id}`, categoria: 'Férias', cor: 'laranja', titulo: `Revisão administrativa: férias de ${f.nome}`, descricao: `Programação de ${D.br(fe.inicio)} (${fe.dias} dias) tem ponto ambíguo que exige conferência.`, funcionario_id: f.id, estabelecimento_id: f.estabelecimento_id, sugestao: 'Confirme com o escritório contábil e marque como revisada.' });
  }
  if (funcs.length && !vermelhosFerias) add({ chave: `ferias_ok:${hoje.slice(0, 7)}`, categoria: 'Férias', cor: 'verde', titulo: 'Férias dentro dos prazos cadastrados', descricao: 'Nenhum período com prazo legal ultrapassado ou crítico, conforme os dados cadastrados.' });

  // 2) Competências: essencial abaixo da meta, dependência de especialista e cobertura no almoço.
  const dados = { requisitos: db.prepare('SELECT * FROM requisitos').all(), individuais: db.prepare('SELECT * FROM requisitos_individuais').all(), registros: db.prepare('SELECT * FROM niveis_demonstrados').all(), competencias: db.prepare('SELECT * FROM competencias WHERE ativo = 1').all() };
  for (const f of funcs) {
    const a = CR.analisarIndividual(f, dados);
    if (a.essenciaisAbaixo.length) add({ chave: `comp_essencial:${f.id}:${a.essenciaisAbaixo.join('|')}`, categoria: 'Competências', cor: 'laranja', titulo: `${f.nome}: competência essencial abaixo da meta`, descricao: a.essenciaisAbaixo.join(', '), funcionario_id: f.id, estabelecimento_id: f.estabelecimento_id, sugestao: 'Priorize no plano individual e defina acompanhamento por mentor.' });
  }
  for (const e of db.prepare('SELECT * FROM estabelecimentos WHERE ativo = 1').all()) {
    const col = CR.analisarColetivo(funcs.filter(f => f.estabelecimento_id === e.id), dados);
    for (const c of col.criticas) add({ chave: `dependencia:${e.id}:${c}`, categoria: 'Competências', cor: 'laranja', titulo: `${e.nome}: dependência de especialista em "${c}"`, descricao: `"${c}" é essencial e tem 1 ou nenhum profissional autônomo.`, estabelecimento_id: e.id, sugestao: 'Planeje treinamento para formar ao menos mais uma pessoa autônoma.' });
    const porTime = {};
    for (const s of col.semCoberturaNoAlmoco) (porTime[s.timeAlmocando] = porTime[s.timeAlmocando] || []).push(s.competencia);
    for (const [tm, lista] of Object.entries(porTime)) add({ chave: `almoco:${e.id}:${tm}:${lista.slice().sort().join('|')}`, categoria: 'Equipes', cor: 'laranja', titulo: `${e.nome}: sem cobertura no almoço da Equipe ${tm === '1' ? 'A' : tm === '2' ? 'B' : tm}`, descricao: `Durante o almoço da Equipe ${tm === '1' ? 'A' : tm === '2' ? 'B' : tm}, não há profissional autônomo em: ${lista.join(', ')}.`, estabelecimento_id: e.id, sugestao: 'Revise a composição das equipes ou forme mais profissionais.' });
  }
  // 3) Avaliações: revisão humana pendente e provas disponíveis não realizadas.
  for (const p of db.prepare("SELECT p.id, p.funcionario_id, f.nome, f.estabelecimento_id FROM provas p JOIN funcionarios f ON f.id = p.funcionario_id WHERE p.pendente_revisao = 1").all())
    add({ chave: `revisao_prova:${p.id}`, categoria: 'Avaliações', cor: 'azul', titulo: `Correção humana pendente: ${p.nome}`, descricao: 'Há questões abertas ou práticas aguardando avaliação.', funcionario_id: p.funcionario_id, estabelecimento_id: p.estabelecimento_id, sugestao: 'Corrija na área de Avaliações.' });
  for (const p of db.prepare("SELECT p.id, p.funcionario_id, p.disponivel_em, f.nome, f.estabelecimento_id FROM provas p JOIN funcionarios f ON f.id = p.funcionario_id WHERE p.status = 'disponivel' AND p.disponivel_em <= ?").all(D.somarDias(hoje, -7)))
    add({ chave: `prova_atrasada:${p.id}`, categoria: 'Avaliações', cor: 'azul', titulo: `Avaliação disponível há mais de 7 dias: ${p.nome}`, descricao: `Disponível desde ${D.br(p.disponivel_em)}.`, funcionario_id: p.funcionario_id, estabelecimento_id: p.estabelecimento_id, sugestao: 'Agende um horário dentro da jornada.' });
  // 4) Acompanhamento inicial atrasado.
  for (const a of db.prepare("SELECT a.*, f.nome, f.estabelecimento_id FROM acompanhamentos a JOIN funcionarios f ON f.id = a.funcionario_id WHERE a.status = 'previsto' AND a.previsto_em < ?").all(hoje))
    add({ chave: `acomp:${a.id}`, categoria: 'Pessoas', cor: 'laranja', titulo: `Acompanhamento de ${a.marco_dias} dias atrasado: ${a.nome}`, descricao: `Previsto para ${D.br(a.previsto_em)}.`, funcionario_id: a.funcionario_id, estabelecimento_id: a.estabelecimento_id, sugestao: 'Realize a conversa de acompanhamento e registre.' });
  // 5) Banco de questões insuficiente em competência exigida.
  for (const c of dados.competencias) {
    const exigida = dados.requisitos.some(r => r.competencia_id === c.id && r.classificacao !== 'nao_aplicavel');
    const n = db.prepare("SELECT COUNT(*) n FROM questoes WHERE competencia_id = ? AND status = 'aprovado'").get(c.id).n;
    if (exigida && n < 4) add({ chave: `banco:${c.id}:${n}`, categoria: 'Academia', cor: 'azul', titulo: `Poucas questões aprovadas: ${c.nome}`, descricao: `${n} questão(ões) aprovada(s). São recomendadas pelo menos 4 para provas equivalentes.`, sugestao: 'Revise e aprove questões do banco preliminar.' });
  }
  // 6) Backup (só em instalações com banco em disco): nenhum backup, atrasado (> 2 dias) ou última tentativa com falha.
  const { obterConfig } = require('../db');
  // 7) Produção sem endereço público: QR/links de certificados e mensagens apontariam para um endereço inexistente.
  if (obterConfig(db, 'ambiente_base', null) === 'producao' && !obterConfig(db, 'comunicacao', {}).linkBase)
    add({ chave: 'endereco_publico', categoria: 'Sistema', cor: 'laranja', titulo: 'Endereço público da plataforma não configurado', descricao: 'O QR Code de validação dos certificados e os links das mensagens usam esse endereço.', sugestao: 'Defina o endereço em Comunicação › Endereço da plataforma antes de emitir certificados.' });
  if (obterConfig(db, 'backup_monitorar', false)) {
    const ult = obterConfig(db, 'backup_ultimo', null), falha = obterConfig(db, 'backup_falha', null);
    const dias = ult ? D.diasEntre(ult.em.slice(0, 10), hoje) : null;
    if (!ult || dias > 2) add({ chave: 'backup_atrasado', categoria: 'Sistema', cor: 'vermelho', titulo: ult ? `Último backup há ${dias} dias` : 'Nenhum backup realizado', descricao: 'O backup integral protege banco, materiais, logo, assinaturas e configurações.', sugestao: 'Abra Usuários e sistema › Backup e restauração e faça um backup agora.' });
    if (falha && (!ult || falha.em > ult.em)) add({ chave: `backup_falha:${falha.em}`, categoria: 'Sistema', cor: 'vermelho', titulo: 'Falha no backup automático', descricao: String(falha.erro).slice(0, 200), sugestao: 'Verifique espaço em disco e a chave de backup; faça um backup manual.' });
  }
  // Condição que deixou de existir (ex.: férias programadas, funcionário desligado, backup feito): encerra automaticamente, com registro.
  const t = agora(); let encerrados = 0;
  for (const a of db.prepare("SELECT id, chave FROM alertas WHERE status IN ('aberto','em_andamento')").all()) {
    if (ativos.has(a.chave)) continue;
    db.prepare("UPDATE alertas SET status = 'resolvido', atualizado_em = ? WHERE id = ?").run(t, a.id);
    db.prepare('INSERT INTO alerta_historico (alerta_id, quando, status, comentario) VALUES (?,?,?,?)').run(a.id, t, 'resolvido', 'Encerrado automaticamente: a condição não existe mais');
    encerrados++;
  }
  return { gerados: ativos.size, encerrados };
}

// lojas: estabelecimentos permitidos (null = todos, administração). Alertas gerais (sem loja) só a administração altera.
function obterNoEscopo(db, id, lojas) {
  const a = db.prepare('SELECT * FROM alertas WHERE id = ?').get(id);
  if (!a || (lojas && !lojas.includes(a.estabelecimento_id))) throw erro(404, 'Alerta não encontrado.');
  return a;
}
function alterarStatus(db, id, status, usuarioId, comentario, lojas = null) {
  if (!['aberto', 'em_andamento', 'resolvido', 'descartado'].includes(status)) throw erro(400, 'Status inválido.');
  const a = obterNoEscopo(db, id, lojas);
  if (a.cor === 'vermelho' && ['descartado', 'resolvido'].includes(status) && !String(comentario || '').trim()) throw erro(400, 'Alertas vermelhos só podem ser resolvidos ou descartados com justificativa.');
  db.prepare('UPDATE alertas SET status = ?, atualizado_em = ? WHERE id = ?').run(status, agora(), id);
  db.prepare('INSERT INTO alerta_historico (alerta_id, quando, usuario_id, status, comentario) VALUES (?,?,?,?,?)').run(id, agora(), usuarioId, status, comentario || null);
  return { id, status };
}

module.exports = { PRIORIDADE, gerar, upsert, alterarStatus, obterNoEscopo };
