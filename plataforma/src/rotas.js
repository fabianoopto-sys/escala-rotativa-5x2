'use strict';
// Rotas da API. Papéis: admin • gerente (escopo do estabelecimento) • avaliador • funcionario (só os próprios dados).
const { Roteador, erro } = require('./http');
const auth = require('./auth');
const IMP = require('./modulos/implantacao');
const { agora, novoId, json, obterConfig, gravarConfig, transacao } = require('./db');
const D = require('./util/datas');
const PL = require('./util/planilhas');
const cadastro = require('./modulos/cadastro');
const ferias = require('./modulos/ferias');
const academia = require('./modulos/academia');
const avaliacao = require('./modulos/avaliacao');
const certificados = require('./modulos/certificados');
const alertas = require('./modulos/alertas');
const comunicacao = require('./modulos/comunicacao');
const integracoes = require('./modulos/integracoes');
const equipes = require('./modulos/equipes');
const treinos = require('./modulos/treinamentos');
const agenda = require('./modulos/agenda');
const DISP = require('./modulos/disponibilidade');
const horarios = require('./modulos/horarios');
const escalaInt = require('./modulos/escala_integracao');
const PA = require('./modulos/parametros_agenda');
const CR = require('./modulos/competencias_regras');
const A = require('./modulos/aprendizagem_regras');
const carreira = require('./modulos/carreira_regras');
const evolution = require('./modulos/evolution');
const ER = require('./modulos/evolution_regras');
const conteudoBase = require('../conteudo');
const AC = require('./modulos/autoconhecimento');
const ACR = require('./modulos/autoconhecimento_regras');
const TAL = require('./modulos/talentos');
const FOR = require('./modulos/formacao');
const LAB = require('./modulos/lab_regras');
const AULA = require('./modulos/aula_mundial');
const ACESSOS = require('./modulos/acessos');
const CICLO = require('./modulos/ciclo_avaliacao');
const JORNADA = require('./modulos/jornada');
const PLANO = require('./modulos/plano_personalizado');
const path = require('node:path');
const fs = require('node:fs');

const ADM = auth.exigir('admin'), GES = auth.exigir('admin', 'gerente'), AVA = auth.exigir('admin', 'gerente', 'avaliador'), TODOS = auth.exigir();
// Validação das configurações gravadas pela administração (revisão independente RC1): números finitos e não negativos,
// antecedência legal mínima das férias (CLT art. 135: 30 dias) e endereço público http(s).
function validarConfig(chave, v) {
  const ruins = [];
  const ver = (o, cam) => { for (const [k, x] of Object.entries(o)) { if (typeof x === 'number' && (!Number.isFinite(x) || x < 0)) ruins.push(cam + k); else if (x && typeof x === 'object') ver(x, cam + k + '.'); } };
  ver(v, '');
  if (ruins.length) throw erro(400, `Valores inválidos (use números não negativos): ${ruins.slice(0, 5).join(', ')}.`);
  if (chave === 'ferias' && v.avisoDias !== undefined && !(Number.isInteger(v.avisoDias) && v.avisoDias >= 30)) throw erro(400, 'A comunicação das férias exige pelo menos 30 dias de antecedência (CLT, art. 135).');
  if (chave === 'ferias' && v.dsrDiasSemana !== undefined && !(Array.isArray(v.dsrDiasSemana) && v.dsrDiasSemana.length >= 1 && v.dsrDiasSemana.every(d => Number.isInteger(d) && d >= 0 && d <= 6))) throw erro(400, 'Dias de DSR inválidos: informe pelo menos um dia da semana (0 = domingo a 6 = sábado).');
  if (chave === 'comunicacao' && v.linkBase !== undefined && v.linkBase !== '' && !/^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/.test(String(v.linkBase))) throw erro(400, 'Endereço público inválido (ex.: https://mundial.empresa.com.br).');
}
// Ninguém registra avaliação oficial (nível, observação) de si mesmo: conflito de interesse e independência do espelho.
function semAutoavaliacao(ctx, funcionarioId) {
  if (ctx.usuario.funcionario_id && ctx.usuario.funcionario_id === funcionarioId) throw erro(403, 'Ninguém registra avaliação oficial de si mesmo.');
}
const FUNC = auth.exigir('funcionario'), QUI = auth.exigirQuiosque();

function arquivo(ctx, nome, tipo, conteudo) {
  ctx.res.writeHead(200, { 'Content-Type': tipo, 'Content-Disposition': `attachment; filename="${nome}"`, 'Cache-Control': 'no-store' });
  ctx.res.end(conteudo);
}
function exportar(ctx, base, linhas, formato) {
  if (formato === 'xlsx') arquivo(ctx, base + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', PL.escreverXlsx(linhas));
  else arquivo(ctx, base + '.csv', 'text/csv; charset=utf-8', PL.escreverCsv(linhas));
}
const lerArquivo = ctx => PL.lerPlanilha(ctx.bruto, String(ctx.req.headers['x-arquivo-nome'] || ''));
const escopoFunc = (ctx, id) => auth.garantirAcessoFuncionario(ctx, id);
const log = (ctx, acao, ent, id, det) => auth.registrar(ctx.db, ctx, acao, ent, id, det);
// Seletor global de estabelecimento: cabeçalho X-Estabelecimento (ou ?estab= em downloads). Vazio = consolidado, só para quem acessa todas as lojas.
// Gerente/avaliador vinculado a uma loja fica sempre nela; pedir outra loja (URL, parâmetro ou requisição direta) é recusado no servidor.
function lojaSel(ctx) {
  const u = ctx.usuario, pedido = String(ctx.req.headers['x-estabelecimento'] || ctx.query.estab || '').trim();
  if (!u || u.papel === 'funcionario') return null;
  if (u.papel !== 'admin' && !u.estabelecimento_id) throw erro(403, 'Seu usuário não está vinculado a nenhuma loja.');
  if (u.papel !== 'admin') {
    if (pedido && pedido !== 'todos' && pedido !== u.estabelecimento_id) throw erro(403, 'Sem acesso a este estabelecimento.');
    if (pedido === 'todos') throw erro(403, 'Visão consolidada disponível apenas para a administração.');
    return u.estabelecimento_id;
  }
  if (!pedido || pedido === 'todos') return null;
  if (!ctx.db.prepare('SELECT 1 FROM estabelecimentos WHERE id = ?').get(pedido)) throw erro(400, 'Estabelecimento inválido.');
  return pedido;
}
const filtro = (ctx, col = 'f.estabelecimento_id') => { const s = lojaSel(ctx); return s ? { sql: `${col} = ?`, args: [s] } : { sql: '1=1', args: [] }; };
const lojasEscopo = ctx => { const s = lojaSel(ctx); return s ? [s] : null; };

function criarRotas() {
  const r = new Roteador();

  // ---------- Autenticação ----------
  r.post('/api/login', ctx => {
    const u = auth.login(ctx.db, ctx, ctx.corpo.login, ctx.corpo.senha);
    if (!ctx.demo && IMP.senhaDeDemonstracao(ctx.corpo.senha)) { log(ctx, 'login_senha_demo_recusada', 'usuario', u.id); throw erro(403, 'Senha de demonstração não é aceita em produção. Peça à administração uma nova senha.'); }
    const s = auth.criarSessao(ctx.db, u);
    auth.cookieSessao(ctx, s.token, s.expira);
    ctx.usuario = u; log(ctx, 'login', 'usuario', u.id);
    return { usuario: { nome: u.nome, papel: u.papel, trocarSenha: !!u.trocar_senha }, csrf: s.csrf };
  });
  // Implantação inicial (produção com base vazia): exige o token de uso único exibido no servidor.
  r.get('/api/implantacao/estado', ctx => ({ necessaria: !ctx.demo && IMP.necessaria(ctx.db), demo: !!ctx.demo }));
  const semProducaoEmTestes = ctx => { if (ctx.ambiente === 'academia_testes') throw erro(409, 'O ambiente de testes da Academia nunca vira produção.'); };
  r.post('/api/implantacao/iniciar', ctx => { semProducaoEmTestes(ctx); if (ctx.demo) throw erro(409, 'Indisponível na demonstração.'); return IMP.iniciar(ctx.db, ctx.corpo, { dirDados: ctx.dirDados, ctx }); });
  r.get('/api/implantacao', ADM, ctx => ({ ...IMP.situacao(ctx.db), demo: !!ctx.demo, ambiente: ctx.ambiente }));
  r.post('/api/implantacao/etapas/:id', ADM, ctx => { semProducaoEmTestes(ctx); if (ctx.demo) throw erro(409, 'Indisponível na demonstração.'); const s = IMP.marcar(ctx.db, ctx.params.id, ctx.corpo, ctx.usuario); log(ctx, 'implantacao_etapa', 'sistema', ctx.params.id, { situacao: ctx.corpo.situacao }); return s; });
  r.post('/api/implantacao/ativar', ADM, ctx => { semProducaoEmTestes(ctx); if (ctx.demo) throw erro(409, 'A demonstração nunca vira produção.'); const s = IMP.ativar(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'producao_ativada', 'sistema', null, {}); return s; });
  r.post('/api/logout', ctx => { auth.encerrarSessao(ctx.db, ctx); return { ok: true }; });
  r.get('/api/eu', ctx => {
    const s = auth.carregarSessao(ctx.db, ctx);
    if (!s || s.sessao.tipo !== 'web') throw erro(401, 'Não autenticado.');
    return { usuario: { nome: s.usuario.nome, papel: s.usuario.papel, estabelecimento_id: s.usuario.estabelecimento_id, funcionario_id: s.usuario.funcionario_id, trocarSenha: !!s.usuario.trocar_senha, prefEstabelecimento: s.usuario.pref_estabelecimento || '' }, csrf: s.sessao.csrf, demo: !!ctx.demo, ambiente: ctx.ambiente || null };
  });
  r.post('/api/eu/preferencias', TODOS, ctx => {
    const id = String(ctx.corpo.estabelecimento_id || '');
    ctx.req.headers['x-estabelecimento'] = id; lojaSel(ctx); // valida o acesso à loja pedida
    ctx.db.prepare('UPDATE usuarios SET pref_estabelecimento = ? WHERE id = ?').run(id || null, ctx.usuario.id); return { ok: true };
  });
  r.post('/api/senha', TODOS, ctx => {
    const u = ctx.db.prepare('SELECT * FROM usuarios WHERE id = ?').get(ctx.usuario.id);
    if (!auth.conferirSenha(ctx.corpo.atual, u.senha_hash)) throw erro(400, 'Senha atual incorreta.');
    if (!auth.senhaForte(ctx.corpo.nova)) throw erro(400, 'A nova senha precisa ter pelo menos 10 caracteres, com letras e números.');
    if (!ctx.demo && IMP.senhaDeDemonstracao(ctx.corpo.nova)) throw erro(400, 'Senhas de demonstração não são aceitas em produção.');
    if (auth.conferirSenha(ctx.corpo.nova, u.senha_hash)) throw erro(400, 'A nova senha precisa ser diferente da atual.');
    ctx.db.prepare('UPDATE usuarios SET senha_hash = ?, trocar_senha = 0 WHERE id = ?').run(auth.hashSenha(ctx.corpo.nova), u.id);
    ctx.db.prepare('UPDATE sessoes SET encerrada = 1 WHERE usuario_id = ? AND token_hash <> ?').run(u.id, ctx.sessao.token_hash); // outras sessões encerradas
    log(ctx, 'senha_alterada', 'usuario', u.id); return { ok: true };
  });

  // ---------- Estrutura e cadastro central ----------
  r.get('/api/estrutura', TODOS, ctx => ({
    empresas: ctx.db.prepare('SELECT * FROM empresas').all(),
    estabelecimentos: ctx.db.prepare('SELECT * FROM estabelecimentos ORDER BY ordem, nome').all().map(e => ({ ...e, segmentos: json(e.segmentos, []) })),
    funcoes: ctx.db.prepare('SELECT * FROM funcoes ORDER BY nome').all(),
  }));
  r.post('/api/estabelecimentos', ADM, ctx => {
    const c = ctx.corpo, emp = ctx.db.prepare('SELECT id FROM empresas LIMIT 1').get();
    if (!String(c.nome || '').trim()) throw erro(400, 'Nome obrigatório.');
    if (c.cor && !/^#[0-9a-fA-F]{6}$/.test(c.cor)) throw erro(400, 'Cor inválida (use #RRGGBB).');
    if (c.id) ctx.db.prepare('UPDATE estabelecimentos SET nome = ?, segmentos = ?, ativo = ?, cor = COALESCE(?, cor), ordem = COALESCE(?, ordem) WHERE id = ?').run(c.nome, JSON.stringify(c.segmentos || []), c.ativo === false ? 0 : 1, c.cor || null, c.ordem ?? null, c.id);
    else ctx.db.prepare('INSERT INTO estabelecimentos (id, empresa_id, nome, segmentos, criado_em, cor, ordem) VALUES (?,?,?,?,?,?,?)').run(c.id = novoId(), emp.id, c.nome, JSON.stringify(c.segmentos || []), agora(), c.cor || null, Number(c.ordem) || 99);
    log(ctx, 'estabelecimento_salvo', 'estabelecimento', c.id); return { id: c.id };
  });
  r.post('/api/funcoes', ADM, ctx => {
    const c = ctx.corpo, emp = ctx.db.prepare('SELECT id FROM empresas LIMIT 1').get();
    if (!String(c.nome || '').trim()) throw erro(400, 'Nome obrigatório.');
    if (c.id) ctx.db.prepare('UPDATE funcoes SET nome = ?, gerencia = ?, ativo = ? WHERE id = ?').run(c.nome, c.gerencia ? 1 : 0, c.ativo === false ? 0 : 1, c.id);
    else ctx.db.prepare('INSERT INTO funcoes (id, empresa_id, nome, gerencia) VALUES (?,?,?,?)').run(c.id = novoId(), emp.id, c.nome, c.gerencia ? 1 : 0);
    log(ctx, 'funcao_salva', 'funcao', c.id); return { id: c.id };
  });
  r.get('/api/funcionarios', AVA, ctx => {
    const f = filtro(ctx);
    const campos = ctx.usuario.papel === 'avaliador' ? 'f.id, f.nome, f.estabelecimento_id, f.funcao_id, f.time_almoco' : 'f.*';
    return ctx.db.prepare(`SELECT ${campos}, fu.nome AS funcao, e.nome AS estabelecimento FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id JOIN estabelecimentos e ON e.id = f.estabelecimento_id WHERE ${f.sql} ORDER BY f.nome`).all(...f.args);
  });
  r.get('/api/funcionarios/:id', GES, ctx => { escopoFunc(ctx, ctx.params.id); return ctx.db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(ctx.params.id); });
  r.post('/api/funcionarios', GES, ctx => {
    if (ctx.usuario.papel === 'gerente' && ctx.usuario.estabelecimento_id && ctx.corpo.estabelecimento_id !== ctx.usuario.estabelecimento_id) throw erro(403, 'Gerente só cadastra funcionários do próprio estabelecimento.');
    if (ctx.corpo.id) {
      escopoFunc(ctx, ctx.corpo.id);
      // Desligamento e readmissão são eventos funcionais exclusivos da administração (mesma regra do histórico funcional).
      const atual = ctx.db.prepare('SELECT ativo, nivel_carreira FROM funcionarios WHERE id = ?').get(ctx.corpo.id);
      if (ctx.usuario.papel !== 'admin' && atual && ctx.corpo.ativo !== undefined && Boolean(Number(ctx.corpo.ativo)) !== Boolean(atual.ativo)) throw erro(403, 'Somente a administração registra desligamentos e readmissões.');
      // Progressão de carreira só pela aprovação da administração (/carreira/aprovar, com justificativa), nunca pelo cadastro.
      if (ctx.usuario.papel !== 'admin' && atual && ctx.corpo.nivel_carreira !== undefined && (ctx.corpo.nivel_carreira || '') !== (atual.nivel_carreira || '')) throw erro(403, 'A progressão de carreira é aprovada pela administração.');
    }
    const f = cadastro.salvarFuncionario(ctx.db, ctx.corpo, ctx.usuario.id);
    log(ctx, ctx.corpo.id ? 'funcionario_alterado' : 'funcionario_criado', 'funcionario', f.id); return f;
  });
  r.get('/api/funcionarios/:id/exportar', ADM, ctx => { log(ctx, 'exportacao_titular', 'funcionario', ctx.params.id); arquivo(ctx, `dados_titular_${ctx.params.id.slice(0, 8)}.json`, 'application/json; charset=utf-8', JSON.stringify(cadastro.exportarDadosTitular(ctx.db, ctx.params.id), null, 2)); });
  r.get('/api/funcionarios/:id/acompanhamentos', GES, ctx => { escopoFunc(ctx, ctx.params.id); return ctx.db.prepare('SELECT * FROM acompanhamentos WHERE funcionario_id = ? ORDER BY marco_dias').all(ctx.params.id); });
  r.post('/api/acompanhamentos/:id', GES, ctx => {
    const a = ctx.db.prepare('SELECT * FROM acompanhamentos WHERE id = ?').get(ctx.params.id); if (!a) throw erro(404, 'Não encontrado.');
    escopoFunc(ctx, a.funcionario_id);
    const st = ['realizado', 'dispensado', 'previsto'].includes(ctx.corpo.status) ? ctx.corpo.status : 'realizado';
    ctx.db.prepare('UPDATE acompanhamentos SET status = ?, realizado_em = ?, observacao = ?, responsavel_id = ? WHERE id = ?').run(st, st === 'realizado' ? D.hoje() : null, ctx.corpo.observacao || null, ctx.usuario.id, a.id);
    log(ctx, 'acompanhamento', 'funcionario', a.funcionario_id, { marco: a.marco_dias, st }); return { ok: true };
  });
  r.get('/api/usuarios', ADM, ctx => ctx.db.prepare('SELECT id, login, nome, papel, funcionario_id, estabelecimento_id, ativo, criado_em FROM usuarios ORDER BY nome').all());
  r.post('/api/usuarios', ADM, ctx => {
    const c = ctx.corpo, papel = c.papel;
    if (!auth.PAPEIS.includes(papel)) throw erro(400, 'Papel inválido.');
    if (!String(c.nome || '').trim()) throw erro(400, 'Informe o nome.');
    if (papel === 'funcionario' && !c.funcionario_id) throw erro(400, 'Usuário de funcionário precisa estar vinculado ao cadastro.');
    // Gerente e avaliador atuam numa loja: sem loja definida teriam acesso a todas (SEGURANCA_LGPD).
    if (['gerente', 'avaliador'].includes(papel) && !c.estabelecimento_id) throw erro(400, 'Gerente e avaliador precisam estar vinculados a um estabelecimento.');
    if (c.estabelecimento_id && !ctx.db.prepare('SELECT 1 FROM estabelecimentos WHERE id = ?').get(c.estabelecimento_id)) throw erro(400, 'Estabelecimento inválido.');
    if (c.funcionario_id && !ctx.db.prepare('SELECT 1 FROM funcionarios WHERE id = ?').get(c.funcionario_id)) throw erro(400, 'Funcionário inválido.');
    const senhaNova = c.id ? c.nova_senha : c.senha;
    if (senhaNova !== undefined && senhaNova !== null && senhaNova !== '') {
      // Senha definida pela administração é sempre provisória (troca obrigatória): aceita 4 números (decisão de 12/12/2026).
      if (!auth.senhaForte(senhaNova) && !auth.pinProvisorio(senhaNova)) throw erro(400, auth.MSG_PROVISORIA);
      if (!ctx.demo && IMP.senhaDeDemonstracao(senhaNova)) throw erro(400, 'Senhas de demonstração não são aceitas em produção.');
    }
    if (c.id) {
      const atual = ctx.db.prepare('SELECT * FROM usuarios WHERE id = ?').get(c.id);
      if (!atual) throw erro(404, 'Usuário não encontrado.');
      const ativo = c.ativo === false ? 0 : 1;
      // Nunca deixar o sistema sem administrador ativo (inclusive rebaixando ou desativando a si mesmo).
      if (atual.papel === 'admin' && atual.ativo && (papel !== 'admin' || !ativo) && !ctx.db.prepare("SELECT 1 FROM usuarios WHERE papel = 'admin' AND ativo = 1 AND id <> ?").get(c.id))
        throw erro(409, 'É preciso manter pelo menos um administrador ativo.');
      if (senhaNova && c.id === ctx.usuario.id) throw erro(400, 'Para mudar a sua própria senha, use "Trocar senha" (exige a senha atual).');
      return transacao(ctx.db, () => {
        ctx.db.prepare('UPDATE usuarios SET nome = ?, papel = ?, funcionario_id = ?, estabelecimento_id = ?, ativo = ? WHERE id = ?').run(c.nome, papel, c.funcionario_id || null, c.estabelecimento_id || null, ativo, c.id);
        // Redefinição pela administração: senha provisória, troca obrigatória no próximo acesso e sessões abertas encerradas.
        if (senhaNova) { auth.limparLimites(atual.login); ctx.db.prepare('UPDATE usuarios SET senha_hash = ?, trocar_senha = 1, falhas = 0, bloqueado_ate = NULL WHERE id = ?').run(auth.hashSenha(senhaNova), c.id); ctx.db.prepare('UPDATE sessoes SET encerrada = 1 WHERE usuario_id = ?').run(c.id); }
        if (!ativo || papel !== atual.papel || (c.estabelecimento_id || null) !== atual.estabelecimento_id) ctx.db.prepare('UPDATE sessoes SET encerrada = 1 WHERE usuario_id = ?').run(c.id);
        log(ctx, senhaNova ? 'usuario_senha_redefinida' : 'usuario_alterado', 'usuario', c.id); return { id: c.id };
      });
    }
    if (!String(c.login || '').trim()) throw erro(400, 'Informe o login.');
    if (ctx.db.prepare('SELECT 1 FROM usuarios WHERE login = ? COLLATE NOCASE').get(String(c.login).trim())) throw erro(409, 'Este login já está em uso.');
    const id = auth.criarUsuario(ctx.db, { login: String(c.login).trim(), nome: c.nome, senha: c.senha, papel, funcionarioId: c.funcionario_id || null, estabelecimentoId: c.estabelecimento_id || null, trocarSenha: true });
    log(ctx, 'usuario_criado', 'usuario', id, { papel }); return { id };
  });

  // ---------- Férias e ausências ----------
  r.get('/api/ferias/painel', GES, ctx => {
    const f = filtro(ctx);
    return ctx.db.prepare(`SELECT f.* FROM funcionarios f WHERE f.ativo = 1 AND ${f.sql} ORDER BY f.nome`).all(...f.args)
      .map(x => ({ id: x.id, nome: x.nome, admissao: x.admissao, estabelecimento_id: x.estabelecimento_id, periodos: ferias.situacaoFuncionario(ctx.db, x) }));
  });
  r.get('/api/ferias/funcionario/:id', GES, ctx => { escopoFunc(ctx, ctx.params.id); return ferias.situacaoFuncionario(ctx.db, ctx.db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(ctx.params.id)); });
  r.post('/api/ferias/simular', GES, ctx => { escopoFunc(ctx, ctx.corpo.funcionario_id); return ferias.programar(ctx.db, ctx, ctx.corpo, { simular: true }); });
  r.post('/api/ferias', GES, ctx => { escopoFunc(ctx, ctx.corpo.funcionario_id); const res = ferias.programar(ctx.db, ctx, ctx.corpo); log(ctx, 'ferias_programadas', 'ferias', res.id, { inicio: ctx.corpo.inicio, dias: ctx.corpo.dias }); return res; });
  r.post('/api/ferias/:id/status', GES, ctx => {
    const fe = ctx.db.prepare('SELECT * FROM ferias WHERE id = ?').get(ctx.params.id); if (!fe) throw erro(404, 'Não encontrado.');
    escopoFunc(ctx, fe.funcionario_id);
    const st = ctx.corpo.status;
    // Revisão administrativa (conferência legal com o escritório contábil) é da administração; cancelada e gozada são finais.
    if (st === 'revisada' && ctx.usuario.papel !== 'admin') throw erro(403, 'Somente a administração conclui a revisão administrativa.');
    if (st !== 'revisada' && ['cancelada', 'gozada'].includes(fe.status) && st !== fe.status) throw erro(409, 'Férias canceladas ou gozadas não mudam de situação; programe um novo período.');
    if (st === 'revisada') ctx.db.prepare('UPDATE ferias SET revisao_administrativa = 0, observacao = ?, atualizado_em = ? WHERE id = ?').run(ctx.corpo.observacao || fe.observacao, agora(), fe.id);
    else if (['programada', 'aprovada', 'gozada', 'cancelada'].includes(st)) ctx.db.prepare('UPDATE ferias SET status = ?, atualizado_em = ? WHERE id = ?').run(st, agora(), fe.id);
    else throw erro(400, 'Status inválido.');
    log(ctx, 'ferias_status', 'ferias', fe.id, { st }); return { ok: true };
  });
  r.get('/api/ferias/calendario', GES, ctx => { const f = filtro(ctx); return ferias.calendarioAnual(ctx.db, Number(ctx.query.ano) || Number(D.hoje().slice(0, 4)), f.sql, f.args); });
  r.get('/api/ferias/impacto', GES, ctx => { escopoFunc(ctx, ctx.query.funcionario_id); return ferias.simularImpacto(ctx.db, { funcionarioId: ctx.query.funcionario_id, inicio: ctx.query.inicio, fim: ctx.query.fim }); });
  r.get('/api/ferias/modelo.:formato', GES, ctx => exportar(ctx, 'modelo_importacao_ferias', ferias.modeloImportacao(), ctx.params.formato));
  r.post('/api/ferias/importar', ADM, ctx => { const res = ferias.importar(ctx.db, lerArquivo(ctx), { aplicar: ctx.query.aplicar === '1', usuarioId: ctx.usuario.id }); if (!res.previa) log(ctx, 'ferias_importadas', 'ferias', null, res.resumo); return res; });
  r.get('/api/ausencias', GES, ctx => { escopoFunc(ctx, ctx.query.funcionario_id); return ctx.db.prepare('SELECT * FROM ausencias WHERE funcionario_id = ? ORDER BY inicio DESC').all(ctx.query.funcionario_id); });
  r.post('/api/ausencias', GES, ctx => { escopoFunc(ctx, ctx.corpo.funcionario_id); const res = ferias.registrarAusencia(ctx.db, ctx.corpo); log(ctx, 'ausencia_registrada', 'ausencia', res.id, { tipo: ctx.corpo.tipo }); return res; });
  r.get('/api/feriados', TODOS, ctx => ctx.db.prepare('SELECT * FROM feriados ORDER BY data').all());
  r.delete('/api/feriados/:id', ADM, ctx => { const f = ctx.db.prepare('SELECT * FROM feriados WHERE id = ?').get(ctx.params.id); if (!f) throw erro(404, 'Feriado não encontrado.'); require('./modulos/ferias').excluirFeriado(ctx.db, f); log(ctx, 'feriado_excluido', 'feriado', f.id, { data: f.data, nome: f.nome }); return { ok: true }; });
  r.post('/api/feriados', ADM, ctx => { if (!D.valida(ctx.corpo.data) || !String(ctx.corpo.nome || '').trim()) throw erro(400, 'Data e nome obrigatórios.');
    if (ctx.corpo.estabelecimento_id && !ctx.db.prepare('SELECT 1 FROM estabelecimentos WHERE id = ?').get(ctx.corpo.estabelecimento_id)) throw erro(400, 'Estabelecimento inválido.');
    if (ctx.db.prepare('SELECT 1 FROM feriados WHERE data = ? AND (estabelecimento_id IS NULL OR estabelecimento_id IS ?)').get(ctx.corpo.data, ctx.corpo.estabelecimento_id || null)) throw erro(409, 'Já existe feriado cadastrado nesta data para este âmbito.');
    const id = novoId(); ctx.db.prepare('INSERT INTO feriados (id, data, nome, estabelecimento_id) VALUES (?,?,?,?)').run(id, ctx.corpo.data, ctx.corpo.nome, ctx.corpo.estabelecimento_id || null); if (!ctx.corpo.estabelecimento_id) require('./modulos/ferias').liberarFeriadoNacional(ctx.db, ctx.corpo.data); log(ctx, 'feriado', 'feriado', id); return { id }; });
  r.get('/api/periodos-criticos', TODOS, ctx => ctx.db.prepare('SELECT * FROM periodos_criticos ORDER BY inicio').all());
  r.post('/api/periodos-criticos', ADM, ctx => {
    const c = ctx.corpo; if (!c.nome || !D.valida(c.inicio) || !D.valida(c.fim) || c.inicio > c.fim) throw erro(400, 'Nome e período válidos são obrigatórios.');
    const id = c.id || novoId();
    ctx.db.prepare('INSERT INTO periodos_criticos (id, estabelecimento_id, nome, inicio, fim, nivel, ativo) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, inicio=excluded.inicio, fim=excluded.fim, nivel=excluded.nivel, ativo=excluded.ativo, estabelecimento_id=excluded.estabelecimento_id')
      .run(id, c.estabelecimento_id || null, c.nome, c.inicio, c.fim, c.nivel === 'medio' ? 'medio' : 'alto', c.ativo === false ? 0 : 1);
    log(ctx, 'periodo_critico', 'periodo_critico', id); return { id };
  });
  r.get('/api/config/:chave', GES, ctx => {
    const padroes = { ferias: require('./modulos/ferias_regras').PADRAO, aprendizagem: A.PARAMETROS_PADRAO, comunicacao: comunicacao.CONFIG_PADRAO, times: { '1': '11:00-13:00', '2': '13:00-15:00' }, carreira: { pesos: carreira.PESOS_PADRAO, requisitos: carreira.REQUISITOS_PADRAO },
      duracoes: PA.DURACOES_PADRAO, reavaliacao: PA.REAVALIACAO_PADRAO, cobertura: PA.COBERTURA_PADRAO, coletivo: PA.COLETIVO_PADRAO, lembretes: PA.LEMBRETES_PADRAO, escala: PA.ESCALA_PADRAO };
    if (!padroes[ctx.params.chave]) throw erro(404, 'Configuração inexistente.');
    return { ...padroes[ctx.params.chave], ...obterConfig(ctx.db, ctx.params.chave, {}) };
  });
  r.put('/api/config/:chave', ADM, ctx => {
    if (!['ferias', 'aprendizagem', 'comunicacao', 'times', 'carreira', 'duracoes', 'reavaliacao', 'cobertura', 'coletivo', 'lembretes', 'escala'].includes(ctx.params.chave)) throw erro(404, 'Configuração inexistente.');
    if (ctx.corpo == null || typeof ctx.corpo !== 'object' || Array.isArray(ctx.corpo)) throw erro(400, 'Configuração inválida.');
    validarConfig(ctx.params.chave, ctx.corpo);
    gravarConfig(ctx.db, ctx.params.chave, ctx.corpo); log(ctx, 'config', 'config', ctx.params.chave, ctx.corpo); return { ok: true };
  });

  // ---------- Competências ----------
  r.get('/api/competencias', TODOS, ctx => ({
    segmentos: ctx.db.prepare('SELECT * FROM segmentos ORDER BY nome').all().map(s => ({ ...s, estabelecimentos: json(s.estabelecimentos, []) })),
    competencias: ctx.db.prepare('SELECT * FROM competencias ORDER BY nome').all(),
    requisitos: ctx.db.prepare('SELECT * FROM requisitos').all(), niveis: CR.NIVEIS, classificacoes: CR.CLASSIFICACOES,
  }));
  r.post('/api/segmentos', ADM, ctx => {
    const c = ctx.corpo, emp = ctx.db.prepare('SELECT id FROM empresas LIMIT 1').get(); if (!c.nome) throw erro(400, 'Nome obrigatório.');
    const id = c.id || novoId();
    ctx.db.prepare('INSERT INTO segmentos (id, empresa_id, nome, ativo, estabelecimentos) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, ativo=excluded.ativo, estabelecimentos=excluded.estabelecimentos').run(id, emp.id, c.nome, c.ativo === false ? 0 : 1, JSON.stringify(c.estabelecimentos || []));
    log(ctx, 'segmento', 'segmento', id); return { id };
  });
  r.post('/api/competencias', ADM, ctx => {
    const c = ctx.corpo; if (!c.nome || !c.segmento_id) throw erro(400, 'Nome e segmento obrigatórios.');
    const id = c.id || novoId();
    ctx.db.prepare('INSERT INTO competencias (id, segmento_id, pai_id, nome, descricao, critica, ativo) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, descricao=excluded.descricao, critica=excluded.critica, ativo=excluded.ativo, pai_id=excluded.pai_id')
      .run(id, c.segmento_id, c.pai_id || null, c.nome, c.descricao || null, c.critica ? 1 : 0, c.ativo === false ? 0 : 1);
    log(ctx, 'competencia', 'competencia', id); return { id };
  });
  r.post('/api/requisitos', ADM, ctx => {
    const c = ctx.corpo;
    if (!CR.CLASSIFICACOES[c.classificacao]) throw erro(400, 'Classificação inválida.');
    if (c.funcionario_id) {
      ctx.db.prepare('INSERT INTO requisitos_individuais (funcionario_id, competencia_id, classificacao, meta) VALUES (?,?,?,?) ON CONFLICT(funcionario_id, competencia_id) DO UPDATE SET classificacao=excluded.classificacao, meta=excluded.meta').run(c.funcionario_id, c.competencia_id, c.classificacao, c.meta || null);
    } else {
      const ex = ctx.db.prepare('SELECT id FROM requisitos WHERE funcao_id = ? AND competencia_id = ? AND estabelecimento_id IS ?').get(c.funcao_id, c.competencia_id, c.estabelecimento_id || null);
      if (ex) ctx.db.prepare('UPDATE requisitos SET classificacao = ?, meta = ? WHERE id = ?').run(c.classificacao, c.meta || null, ex.id);
      else ctx.db.prepare('INSERT INTO requisitos (id, funcao_id, estabelecimento_id, competencia_id, classificacao, meta) VALUES (?,?,?,?,?,?)').run(novoId(), c.funcao_id, c.estabelecimento_id || null, c.competencia_id, c.classificacao, c.meta || null);
    }
    log(ctx, 'requisito', 'competencia', c.competencia_id, c); return { ok: true };
  });
  r.post('/api/niveis', AVA, ctx => {
    const c = ctx.corpo; escopoFunc(ctx, c.funcionario_id); semAutoavaliacao(ctx, c.funcionario_id);
    const estado = ['avaliado', 'nao_avaliado', 'nao_se_aplica'].includes(c.estado) ? c.estado : 'avaliado';
    if (estado === 'avaliado' && !(Number(c.nivel) >= 1 && Number(c.nivel) <= 5)) throw erro(400, 'Nível entre 1 e 5.');
    if (estado === 'avaliado' && !String(c.evidencia || '').trim()) throw erro(400, 'Registre a evidência observada.');
    const id = novoId();
    ctx.db.prepare('INSERT INTO niveis_demonstrados (id, funcionario_id, competencia_id, estado, nivel, autonomo, fonte, avaliador_id, evidencia, registrado_em) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(id, c.funcionario_id, c.competencia_id, estado, estado === 'avaliado' ? Number(c.nivel) : null, c.autonomo ? 1 : 0, ['gerencia', 'pratica'].includes(c.fonte) ? c.fonte : 'gerencia', ctx.usuario.id, c.evidencia || null, agora());
    log(ctx, 'nivel_registrado', 'funcionario', c.funcionario_id, { competencia: c.competencia_id }); return { id };
  });
  r.get('/api/funcionarios/:id/competencias', GES, ctx => {
    escopoFunc(ctx, ctx.params.id);
    return CR.analisarIndividual(ctx.db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(ctx.params.id), avaliacao.dadosCompetencias(ctx.db));
  });
  r.get('/api/competencias/matriz', GES, ctx => {
    const f = filtro(ctx); const cond = [f.sql], args = [...f.args];
    if (ctx.query.estabelecimento_id) { cond.push('f.estabelecimento_id = ?'); args.push(ctx.query.estabelecimento_id); }
    if (ctx.query.funcao_id) { cond.push('f.funcao_id = ?'); args.push(ctx.query.funcao_id); }
    const funcs = ctx.db.prepare(`SELECT f.* FROM funcionarios f WHERE f.ativo = 1 AND ${cond.join(' AND ')}`).all(...args);
    const dados = avaliacao.dadosCompetencias(ctx.db);
    const coletivo = CR.analisarColetivo(funcs, dados);
    const seg = new Map(ctx.db.prepare('SELECT c.id, s.nome FROM competencias c JOIN segmentos s ON s.id = c.segmento_id').all().map(x => [x.id, x.nome]));
    for (const l of coletivo.linhas) l.segmento = seg.get(l.competencia_id) || null;
    // BETA 0.5: cobertura/concentração configurável, por loja (sem considerar só a quantidade absoluta).
    const cfgCob = { ...PA.COBERTURA_PADRAO, ...obterConfig(ctx.db, 'cobertura', {}) }, critica = new Map(ctx.db.prepare('SELECT id, critica FROM competencias').all().map(c => [c.id, !!c.critica]));
    const ORD = { sem_autonomo: 0, dependencia_unica: 1, insuficiente: 2, dados_insuficientes: 3, adequada: 4 };
    const porLoja = [...new Set(funcs.map(x => x.estabelecimento_id))].map(l => ({ l, linhas: CR.analisarColetivo(funcs.filter(x => x.estabelecimento_id === l), dados).linhas }));
    for (const lin of coletivo.linhas) {
      const est = porLoja.map(({ l, linhas }) => { const x = linhas.find(y => y.competencia_id === lin.competencia_id); if (!x) return null;
        return { loja: l, ...PA.classificarCobertura({ autonomos: x.autonomos.map(a => ({ id: a.id, equipe: a.time })), exigidaPor: x.exigidaPor, avaliados: x.exigidaPor - x.naoAvaliados.length, critica: critica.get(x.competencia_id), essencial: x.essencialPara > 0, competenciaId: x.competencia_id }, cfgCob) }; }).filter(Boolean);
      const pior = est.sort((a, b) => ORD[a.estado] - ORD[b.estado])[0];
      lin.cobertura = pior ? { estado: pior.estado, rotulo: PA.ESTADOS_COBERTURA[pior.estado], motivo: pior.motivo, porLoja: est.map(e => ({ ...e, rotulo: PA.ESTADOS_COBERTURA[e.estado] })) } : null;
      lin.critica = !!critica.get(lin.competencia_id);
    }
    return { coletivo, individual: funcs.map(x => ({ id: x.id, nome: x.nome, ...CR.analisarIndividual(x, dados) })) };
  });

  // ---------- Academia ----------
  r.get('/api/academia/modulos', TODOS, ctx => Object.entries(academia.MODULOS).map(([id, nome]) => ({ id, nome,
    questoes: ctx.db.prepare("SELECT status, COUNT(*) n FROM questoes WHERE modulo = ? GROUP BY status").all(id),
    conteudos: ctx.db.prepare("SELECT status, COUNT(*) n FROM conteudos WHERE modulo = ? GROUP BY status").all(id) })));
  // D-A7: gabaritos (gabarito, justificativa e explicações) só para a administração; a gerência consulta sem eles.
  r.get('/api/questoes', GES, ctx => academia.listarQuestoes(ctx.db, ctx.query, { comGabarito: ctx.usuario.papel === 'admin' }));
  r.post('/api/questoes', ADM, ctx => { const res = academia.salvarQuestao(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'questao_salva', 'questao', res.id, { versao: res.versao }); return res; });
  r.post('/api/questoes/:id/status', ADM, ctx => { const res = academia.mudarStatus(ctx.db, 'questoes', ctx.params.id, ctx.corpo.status, ctx.usuario); log(ctx, 'questao_status', 'questao', ctx.params.id, res); return res; });
  r.post('/api/questoes/:id/revisao-humana', ADM, ctx => { const res = academia.registrarRevisaoHumana(ctx.db, ctx.params.id, ctx.usuario, ctx.corpo.nota); log(ctx, 'questao_revisao_humana', 'questao', ctx.params.id, { versao: res.versao, nota: res.nota }); return res; });
  r.get('/api/questoes/:id/versoes', GES, ctx => ctx.db.prepare('SELECT versao, quando, snapshot FROM questao_versoes WHERE questao_id = ? ORDER BY versao').all(ctx.params.id).map(v => {
    const snap = json(v.snapshot); if (ctx.usuario.papel !== 'admin' && snap) for (const k of ['gabarito', 'justificativa', 'explicacoes']) delete snap[k];
    return { ...v, snapshot: snap }; }));
  r.get('/api/conteudos', GES, ctx => ctx.db.prepare(`SELECT * FROM conteudos ${ctx.query.modulo ? 'WHERE modulo = ?' : ''} ORDER BY modulo, titulo`).all(...(ctx.query.modulo ? [ctx.query.modulo] : [])));
  r.post('/api/conteudos', ADM, ctx => { const res = academia.salvarConteudo(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'conteudo_salvo', 'conteudo', res.id); return res; });
  r.post('/api/conteudos/:id/status', ADM, ctx => { const res = academia.mudarStatus(ctx.db, 'conteudos', ctx.params.id, ctx.corpo.status, ctx.usuario); log(ctx, 'conteudo_status', 'conteudo', ctx.params.id, res); return res; });
  // ---------- BETA 0.6: estrutura pedagógica, editor, importação e arquivos ----------
  // D-A7 (Academia 1.3): a gerência consulta, propõe melhorias e usa plano/simulação; toda escrita da Academia é da administração.
  const AE = require('./modulos/academia_estrutura'), ARQ = require('./modulos/arquivos');
  r.get('/api/academia/escolas', GES, ctx => AE.escolas(ctx.db, { incluirModelos: ctx.query.modelos === '1' }));
  r.get('/api/academia/escolas/:id/arvore', GES, ctx => AE.arvore(ctx.db, ctx.params.id, { incluirArquivados: ctx.query.arquivados !== '0' }));
  r.get('/api/academia/parametros', GES, () => ({ niveis: AE.NIVEIS, pais: AE.PAIS, tiposMaterial: academia.TIPOS_ROTULO, moduloPorEscola: AE.ESCOLA_PARA_MODULO, formatoImportacao: AE.FORMATO_IMPORTACAO }));
  r.get('/api/academia/nos/:id', GES, ctx => AE.detalheNo(ctx.db, ctx.params.id));
  r.post('/api/academia/nos', ADM, ctx => { const res = AE.criarNo(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'acad_no_criado', 'acad_no', res.id, { nivel: ctx.corpo.nivel }); return res; });
  r.post('/api/academia/nos/:id', ADM, ctx => { const res = AE.editarNo(ctx.db, ctx.params.id, ctx.corpo, ctx.usuario); log(ctx, 'acad_no_editado', 'acad_no', ctx.params.id, { versao: res.versao }); return res; });
  r.post('/api/academia/nos/:id/status', ADM, ctx => { const res = AE.mudarStatus(ctx.db, ctx.params.id, ctx.corpo.status, ctx.usuario); log(ctx, 'acad_no_status', 'acad_no', ctx.params.id, { status: res.status }); return res; });
  r.post('/api/academia/nos/:id/materiais', ADM, ctx => { const res = AE.vincular(ctx.db, ctx.params.id, ctx.corpo); log(ctx, 'acad_material_vinculado', 'acad_no', ctx.params.id, { tipo: ctx.corpo.tipo }); return res; });
  r.post('/api/academia/materiais/:id/remover', ADM, ctx => { const res = AE.desvincular(ctx.db, ctx.params.id); log(ctx, 'acad_material_desvinculado', 'acad_no', res.no_id, {}); return res; });
  r.post('/api/academia/modelos/:id/usar', ADM, ctx => { const res = AE.clonarModelo(ctx.db, ctx.params.id, ctx.corpo, ctx.usuario); log(ctx, 'acad_modelo_usado', 'acad_no', res.id, { modelo: ctx.params.id }); return res; });
  r.get('/api/academia/importacao/modelo', GES, () => AE.modeloImportacao());
  r.post('/api/academia/importacao', ADM, ctx => { const res = AE.importar(ctx.db, ctx.corpo.dados, { aplicar: ctx.corpo.aplicar === true, usuario: ctx.usuario }); if (res.aplicado) log(ctx, 'acad_importacao', 'academia', null, res.contagem); return res; });
  // Academia 1.3 — intercâmbio "academia-mundial/2": plano e simulação (gestão); aplicação, reversão, exportação com gabaritos e liberações (somente administração).
  const AX = require('./modulos/academia_intercambio');
  r.get('/api/academia/v2/modelo', GES, () => AX.modelo());
  const paraPerfil = (ctx, x) => ctx.usuario.papel === 'admin' ? x : AX.semGabaritos(x);
  r.post('/api/academia/v2/plano', GES, ctx => paraPerfil(ctx, AX.planejar(ctx.db, ctx.corpo.pacote, { resolucoes: ctx.corpo.resolucoes || {} })));
  r.post('/api/academia/v2/simular', GES, ctx => paraPerfil(ctx, AX.simular(ctx.db, ctx.corpo.pacote, { resolucoes: ctx.corpo.resolucoes || {}, usuario: ctx.usuario }))); // dry-run: nada gravado, sem auditoria
  r.post('/api/academia/v2/aplicar', ADM, ctx => {
    if (ctx.corpo.confirmar !== true) throw erro(400, 'Confirme explicitamente a aplicação do plano aprovado.');
    const res = AX.aplicar(ctx.db, ctx.corpo.pacote, { hash_plano: ctx.corpo.hash_plano, resolucoes: ctx.corpo.resolucoes || {}, aceitar_bloqueios: ctx.corpo.aceitar_bloqueios === true, usuario: ctx.usuario, dirDados: ctx.dirDados, ambiente: ctx.ambiente });
    if (res.aplicado) log(ctx, 'acad_v2_aplicado', 'acad_importacao', res.lote, { hash_plano: res.hash_plano, total: res.total, backup: res.backup });
    return res;
  });
  r.get('/api/academia/v2/lotes', GES, ctx => AX.lotes(ctx.db));
  r.get('/api/academia/v2/lotes/:id', GES, ctx => paraPerfil(ctx, AX.lote(ctx.db, ctx.params.id)));
  r.post('/api/academia/v2/lotes/:id/reverter', ADM, ctx => {
    if (ctx.corpo.confirmar !== true) throw erro(400, 'Confirme explicitamente a reversão do lote.');
    const res = AX.reverter(ctx.db, ctx.params.id, { usuario: ctx.usuario, dirDados: ctx.dirDados, ambiente: ctx.ambiente });
    log(ctx, 'acad_v2_revertido', 'acad_importacao', ctx.params.id, { reversao: res.reversao, itens: res.itens, backup: res.backup });
    return res;
  });
  r.get('/api/academia/prontidao', ADM, ctx => require('./modulos/academia_prontidao').prontidao(ctx.db));
  r.get('/api/academia/v2/exportar', ADM, ctx => { const comp = ctx.query.compartilhavel === '1', aprov = ctx.query.somente_aprovados === '1'; const p = AX.exportar(ctx.db, { usuario: ctx.usuario, compartilhavel: comp, somenteAprovados: aprov }); log(ctx, 'acad_v2_exportado', 'academia', null, { ...p.informativo.contagens, compartilhavel: comp, somente_aprovados: aprov }); return p; });
  r.get('/api/academia/v2/termos', GES, ctx => AX.termosConfig(ctx.db));
  r.post('/api/academia/v2/termos/testar', GES, ctx => ({ encontrados: AX.detectarTermos(ctx.db, String(ctx.corpo.texto || '').slice(0, 20000)) }));
  r.post('/api/academia/v2/termos/adicionais', ADM, ctx => { const res = AX.definirTermosAdicionais(ctx.db, ctx.corpo.adicionais, ctx.usuario); log(ctx, 'acad_v2_termos_adicionais', 'academia', null, { quantidade: res.adicionais.length }); return res; });
  r.post('/api/academia/v2/termos', ADM, ctx => { const res = AX.definirTermos(ctx.db, ctx.corpo.termos, ctx.usuario); log(ctx, 'acad_v2_termos', 'academia', null, res); return res; });
  r.get('/api/academia/v2/liberacoes', GES, ctx => AX.liberacoes(ctx.db));
  // Liberação em lote (RR4): só administração, só portão editorial, pré-visualização → seleção explícita → justificativa → confirmação.
  r.post('/api/academia/v2/liberacoes/lote/previa', ADM, ctx => AX.previaLiberacaoLote(ctx.db, ctx.corpo.pacote, ctx.corpo.filtros || {}));
  r.post('/api/academia/v2/liberacoes/lote', ADM, ctx => { const res = AX.liberarLote(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'acad_v2_liberacao_lote', 'acad_liberacao_lote', res.lote_id, { quantidade: res.quantidade, filtros: ctx.corpo.filtros, pacote: res.pacote }); return res; });
  r.get('/api/academia/v2/liberacoes/lotes', GES, ctx => AX.lotesLiberacao(ctx.db));
  r.get('/api/academia/v2/liberacoes/lotes/:id', GES, ctx => AX.loteLiberacao(ctx.db, ctx.params.id));
  // Propostas de melhoria (D-A7): gerência propõe; administração responde (acolher não altera conteúdo).
  const PROP = require('./modulos/academia_propostas');
  r.get('/api/academia/propostas', GES, ctx => PROP.listar(ctx.db, ctx.usuario, { status: ctx.query.status }));
  r.post('/api/academia/propostas', GES, ctx => { const res = PROP.propor(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'acad_proposta', 'acad_proposta', res.id, { item_tipo: ctx.corpo.item_tipo, item_ref: ctx.corpo.item_ref || null }); return res; });
  r.post('/api/academia/propostas/:id/responder', ADM, ctx => { const res = PROP.responder(ctx.db, ctx.params.id, ctx.corpo, ctx.usuario); log(ctx, 'acad_proposta_respondida', 'acad_proposta', ctx.params.id, { status: res.status }); return res; });
  r.post('/api/academia/v2/liberacoes', ADM, ctx => { const res = AX.registrarLiberacao(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'acad_v2_liberacao', 'acad_liberacao', res.id, { item_tipo: ctx.corpo.item_tipo, identificador: ctx.corpo.identificador, portao: ctx.corpo.portao }); return res; });
  r.get('/api/academia/experiencia/:fid', GES, ctx => { escopoFunc(ctx, ctx.params.fid); return AE.experiencia(ctx.db, ctx.params.fid); });
  r.get('/api/conteudos/:id', GES, ctx => { const c = ctx.db.prepare('SELECT * FROM conteudos WHERE id = ?').get(ctx.params.id); if (!c) throw erro(404, 'Conteúdo não encontrado.');
    return { ...c, arquivo: c.arquivo_id ? ctx.db.prepare('SELECT id, nome, mime, tamanho FROM acad_arquivos WHERE id = ?').get(c.arquivo_id) : null,
      versoes: ctx.db.prepare('SELECT versao, quando FROM conteudo_versoes WHERE conteudo_id = ? ORDER BY versao DESC LIMIT 20').all(c.id) }; });
  r.post('/api/academia/arquivos', ADM, ctx => { const a = ARQ.salvar(ctx.db, ctx.corpo, { dirDados: ctx.dirDados, usuario: ctx.usuario }); log(ctx, 'acad_arquivo_enviado', 'acad_arquivo', a.id, { mime: a.mime, tamanho: a.tamanho }); return a; });
  r.get('/api/academia/arquivos/:id', TODOS, ctx => {
    // Funcionário: só arquivo de material APROVADO e disponível para ele. Gestão: qualquer arquivo (pré-visualização para revisão).
    if (ctx.usuario.papel === 'funcionario') {
      const cs = ctx.db.prepare("SELECT id FROM conteudos WHERE arquivo_id = ? AND status = 'aprovado'").all(ctx.params.id);
      if (!cs.some(c => AE.materialPermitido(ctx.db, ctx.usuario.funcionario_id, c.id))) throw erro(404, 'Arquivo não disponível.');
    } else if (ctx.usuario.papel === 'avaliador') throw erro(403, 'Sem acesso.');
    ARQ.enviar(ctx, ARQ.ler(ctx.db, ctx.params.id, { dirDados: ctx.dirDados }));
  });
  r.get('/api/academia/checklist-atendimento', TODOS, () => conteudoBase.checklistAtendimento);
  r.get('/api/academia/metodo', TODOS, () => conteudoBase.metodo);
  r.get('/api/estilos/questionario', TODOS, () => conteudoBase.estilos);

  // ---------- Avaliações ----------
  r.post('/api/provas', GES, ctx => { escopoFunc(ctx, ctx.corpo.funcionario_id); semAutoavaliacao(ctx, ctx.corpo.funcionario_id); /* quem vê o banco de questões não gera prova para si */ const res = avaliacao.criarProva(ctx.db, { funcionarioId: ctx.corpo.funcionario_id, tipo: ctx.corpo.tipo || 'diagnostica', modulo: ctx.corpo.modulo, geradaPor: ctx.usuario.id }); log(ctx, 'prova_gerada', 'prova', res.id); return res; });
  r.get('/api/provas', AVA, ctx => {
    if (ctx.query.funcionario_id) escopoFunc(ctx, ctx.query.funcionario_id);
    const f = filtro(ctx);
    return ctx.db.prepare(`SELECT p.id, p.funcionario_id, fn.nome, p.tipo, p.modulo, p.status, p.nota, p.disponivel_em, p.finalizada_em, p.pendente_revisao FROM provas p JOIN funcionarios fn ON fn.id = p.funcionario_id JOIN funcionarios f ON f.id = p.funcionario_id WHERE ${f.sql} ${ctx.query.funcionario_id ? 'AND p.funcionario_id = ?' : ''} ORDER BY p.criada_em DESC LIMIT 300`).all(...f.args, ...(ctx.query.funcionario_id ? [ctx.query.funcionario_id] : []));
  });
  r.get('/api/provas/:id/revisao', AVA, ctx => {
    const p = ctx.db.prepare('SELECT * FROM provas WHERE id = ?').get(ctx.params.id); if (!p) throw erro(404, 'Não encontrada.');
    escopoFunc(ctx, p.funcionario_id);
    if (p.status !== 'finalizada') throw erro(409, 'A prova ainda não foi finalizada.');
    const resp = Object.fromEntries(ctx.db.prepare('SELECT item, resposta FROM respostas WHERE prova_id = ?').all(p.id).map(x => [x.item, json(x.resposta)]));
    return json(p.itens, []).map((it, i) => ({ item: i, tipo: it.tipo, enunciado: it.enunciado, criterio: it.justificativa, resposta: resp[i] ?? null })).filter(x => ['aberta', 'pratica'].includes(x.tipo));
  });
  r.post('/api/provas/:id/revisao', AVA, ctx => {
    const p = ctx.db.prepare('SELECT funcionario_id FROM provas WHERE id = ?').get(ctx.params.id); if (!p) throw erro(404, 'Não encontrada.');
    escopoFunc(ctx, p.funcionario_id);
    const res = avaliacao.revisaoHumana(ctx.db, { provaId: ctx.params.id, item: Number(ctx.corpo.item), pontuacao: Number(ctx.corpo.pontuacao), comentario: ctx.corpo.comentario, avaliadorId: ctx.usuario.id });
    log(ctx, 'revisao_humana', 'prova', ctx.params.id, { item: ctx.corpo.item }); return res;
  });
  r.post('/api/sessoes-avaliacao', GES, ctx => { escopoFunc(ctx, ctx.corpo.funcionario_id); semAutoavaliacao(ctx, ctx.corpo.funcionario_id); const res = avaliacao.criarSessaoAvaliacao(ctx.db, { funcionarioId: ctx.corpo.funcionario_id, provaId: ctx.corpo.prova_id || null, criadaPor: ctx.usuario.id, etapas: ctx.corpo.etapas }); log(ctx, 'sessao_avaliacao_criada', 'funcionario', ctx.corpo.funcionario_id); return res; });
  r.get('/api/avaliacoes-observadas', AVA, ctx => { escopoFunc(ctx, ctx.query.funcionario_id); return ctx.db.prepare('SELECT * FROM avaliacoes_observadas WHERE funcionario_id = ? ORDER BY criada_em DESC').all(ctx.query.funcionario_id).map(a => ({ ...a, itens: json(a.itens, []) })); });
  r.post('/api/avaliacoes-observadas', AVA, ctx => {
    const c = ctx.corpo; escopoFunc(ctx, c.funcionario_id);
    if (!['pratica', 'gerencia'].includes(c.tipo)) throw erro(400, 'Tipo inválido.');
    semAutoavaliacao(ctx, c.funcionario_id);
    // Observação da gerência (libera a comparação com a autoavaliação) só pela liderança, nunca pelo avaliador.
    if (c.tipo === 'gerencia' && !['admin', 'gerente'].includes(ctx.usuario.papel)) throw erro(403, 'A observação da gerência é registrada pela liderança.');
    if (c.id) { // continuar um rascunho: precisa ser do mesmo funcionário, do mesmo autor e ainda em aberto (sem IDOR)
      const ex = ctx.db.prepare('SELECT funcionario_id, avaliador_id, tipo, status FROM avaliacoes_observadas WHERE id = ?').get(c.id);
      if (!ex || ex.funcionario_id !== c.funcionario_id || ex.tipo !== c.tipo) throw erro(404, 'Avaliação não encontrada.');
      if (ex.avaliador_id !== ctx.usuario.id) throw erro(403, 'Somente quem iniciou a avaliação pode continuá-la.');
      if (ex.status === 'concluida') throw erro(409, 'Avaliação já concluída.');
    }
    if (!Array.isArray(c.itens) || !c.itens.length) throw erro(400, 'Preencha os critérios observados.');
    for (const it of c.itens) if (it.resultado && !['atende', 'parcial', 'nao_atende', 'nao_observado'].includes(it.resultado)) throw erro(400, 'Resultado de critério inválido.');
    const idComp = AC.codigos(ctx.db).idDe; c.itens = c.itens.map(it => it.competencia_id ? it : { ...it, competencia_id: idComp[(conteudoBase.checklistAtendimento.itens.find(x => x.id === it.id) || {}).competencia] || undefined });
    const id = c.id || novoId(), concluir = !!c.concluir;
    if (concluir && c.itens.some(i => ['parcial', 'nao_atende'].includes(i.resultado) && !String(i.evidencia || '').trim())) throw erro(400, 'Registre a evidência dos critérios parcialmente atendidos ou não atendidos.');
    ctx.db.prepare(`INSERT INTO avaliacoes_observadas (id, funcionario_id, tipo, avaliador_id, itens, observacoes, ciclo, status, criada_em, concluida_em) VALUES (?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET itens=excluded.itens, observacoes=excluded.observacoes, status=excluded.status, concluida_em=excluded.concluida_em WHERE avaliacoes_observadas.status <> 'concluida'`)
      .run(id, c.funcionario_id, c.tipo, ctx.usuario.id, JSON.stringify(c.itens), c.observacoes || null, avaliacao.ciclo(), concluir ? 'concluida' : 'rascunho', agora(), concluir ? agora() : null);
    log(ctx, 'avaliacao_observada', 'funcionario', c.funcionario_id, { tipo: c.tipo, concluir }); return { id, status: concluir ? 'concluida' : 'rascunho' };
  });
  r.get('/api/funcionarios/:id/comparativo', GES, ctx => { escopoFunc(ctx, ctx.params.id); return avaliacao.comparativo(ctx.db, ctx.params.id, ctx.usuario.id); });
  r.get('/api/funcionarios/:id/plano', GES, ctx => { escopoFunc(ctx, ctx.params.id); const pl = ctx.db.prepare("SELECT * FROM planos WHERE funcionario_id = ? AND status = 'ativo' ORDER BY criado_em DESC LIMIT 1").get(ctx.params.id); return pl ? avaliacao.planoPublico(ctx.db, pl) : null; });
  r.get('/api/treinamentos/sugestoes', GES, ctx => {
    const f = filtro(ctx, 'fn.estabelecimento_id');
    const planos = ctx.db.prepare(`SELECT p.*, fn.nome AS funcionario_nome FROM planos p JOIN funcionarios fn ON fn.id = p.funcionario_id WHERE p.status = 'ativo' AND ${f.sql}`).all(...f.args).map(p => ({ ...p, itens: json(p.itens, []) }));
    return A.sugerirTreinamentos(planos, { minimoColetivo: ({ ...A.PARAMETROS_PADRAO, ...obterConfig(ctx.db, 'aprendizagem', {}) }).minimoColetivo });
  });
  // Central de treinamentos (§16).
  r.get('/api/treinamentos/necessidades', GES, ctx => treinos.necessidades(ctx.db, filtro(ctx, 'fn.estabelecimento_id')));
  r.get('/api/treinamentos', GES, ctx => treinos.listar(ctx.db, filtro(ctx), ctx.query));
  r.post('/api/treinamentos', GES, ctx => {
    const t = treinos.programar(ctx.db, ctx.usuario, ctx.corpo, { escopo: ctx.usuario.papel === 'admin' ? null : (ctx.usuario.estabelecimento_id || lojaSel(ctx)) });
    log(ctx, 'treinamento_programado', 'treinamento', t.id, { modalidade: t.modalidade, participantes: t.participantes.length, inicio: t.inicio }); return t;
  });
  const escopoTreino = ctx => { const t = treinos.detalhe(ctx.db, ctx.params.id); if (!t) throw erro(404, 'Treinamento não encontrado.'); for (const p of t.participantes) if (ctx.usuario.papel !== 'admin') escopoFunc(ctx, p.funcionario_id); return t; };
  // Leitura: treinamento entre lojas aparece na lista do gerente; ele vê o detalhe com os participantes da própria loja.
  // Alterações (registrar, cancelar, reagendar, confirmar) continuam exigindo todos os participantes no escopo.
  r.get('/api/treinamentos/:id', GES, ctx => {
    const t = treinos.detalhe(ctx.db, ctx.params.id); if (!t) throw erro(404, 'Treinamento não encontrado.');
    if (ctx.usuario.papel === 'admin') return t;
    const pode = id => { try { escopoFunc(ctx, id); return true; } catch { return false; } };
    const meus = t.participantes.filter(p => pode(p.funcionario_id));
    if (!meus.length) throw erro(404, 'Treinamento não encontrado.');
    return { ...t, participantes: meus, outrasLojas: t.participantes.length - meus.length, somenteLeitura: meus.length < t.participantes.length };
  });
  r.post('/api/treinamentos/:id/registrar', GES, ctx => { escopoTreino(ctx); const t = treinos.registrar(ctx.db, ctx.usuario, ctx.params.id, ctx.corpo); log(ctx, 'treinamento_registrado', 'treinamento', t.id, { presentes: t.participantes.filter(p => p.presenca === 'presente').length }); return t; });
  r.post('/api/treinamentos/:id/cancelar', GES, ctx => { escopoTreino(ctx); const t = treinos.cancelar(ctx.db, ctx.params.id, ctx.corpo.motivo); log(ctx, 'treinamento_cancelado', 'treinamento', t.id, { motivo: ctx.corpo.motivo }); return t; });
  // ---------- BETA 0.5: Agenda Inteligente, disponibilidade, horários e integração com a escala ----------
  const escopoGes = ctx => ctx.usuario.papel === 'admin' ? null : (ctx.usuario.estabelecimento_id || lojaSel(ctx));
  const RE_INI = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  r.post('/api/treinamentos/:id/reagendar', GES, ctx => { escopoTreino(ctx); const t = agenda.reagendar(ctx.db, ctx.usuario, 'treinamento', ctx.params.id, ctx.corpo); log(ctx, 'treinamento_reagendado', 'treinamento', t.id, { inicio: t.inicio, motivo: ctx.corpo.motivo }); return t; });
  r.post('/api/treinamentos/:id/confirmar', GES, ctx => { escopoTreino(ctx); const t = agenda.confirmar(ctx.db, ctx.usuario, 'treinamento', ctx.params.id, ctx.corpo); log(ctx, 'treinamento_confirmado', 'treinamento', t.id, { impactoAprovado: !!ctx.corpo.aprovar_impacto }); return t; });
  r.get('/api/agenda/verificar/:origem/:id', GES, ctx => {
    const v = agenda.verificarAgora(ctx.db, ctx.params.origem, ctx.params.id);
    if (ctx.usuario.papel !== 'admin') { const ok = v.disponibilidade.pessoas.some(p => { try { escopoFunc(ctx, p.funcionario_id); return true; } catch { return false; } }); if (!ok) throw erro(403, 'Sem acesso a esta atividade.'); }
    return v;
  });
  r.get('/api/agenda/movimento', GES, ctx => require('./modulos/movimento').obter(ctx.db, lojaSel(ctx), ctx.query.inicio, ctx.query.fim));
  r.get('/api/agenda', GES, ctx => {
    if (ctx.query.funcionario_id) escopoFunc(ctx, ctx.query.funcionario_id);
    return agenda.listar(ctx.db, { inicio: ctx.query.inicio, fim: ctx.query.fim, lojas: lojasEscopo(ctx), funcionarioId: ctx.query.funcionario_id || null, responsavelId: ctx.query.responsavel_id || null, tipo: ctx.query.tipo || null });
  });
  r.get('/api/agenda/pendencias', GES, ctx => agenda.pendencias(ctx.db, { lojas: lojasEscopo(ctx) }));
  r.get('/api/agenda/parametros', GES, ctx => ({
    formatos: PA.FORMATOS, tipos: agenda.TIPOS, atividades: agenda.ATIVIDADES, estadosDisponibilidade: PA.ESTADOS_DISP, estadosCobertura: PA.ESTADOS_COBERTURA,
    duracoes: { ...PA.DURACOES_PADRAO, ...obterConfig(ctx.db, 'duracoes', {}) }, reavaliacao: { ...PA.REAVALIACAO_PADRAO, ...obterConfig(ctx.db, 'reavaliacao', {}) },
    cobertura: { ...PA.COBERTURA_PADRAO, ...obterConfig(ctx.db, 'cobertura', {}) }, coletivo: { ...PA.COLETIVO_PADRAO, ...obterConfig(ctx.db, 'coletivo', {}) },
    lembretes: { ...PA.LEMBRETES_PADRAO, ...obterConfig(ctx.db, 'lembretes', {}) }, escala: { ...PA.ESCALA_PADRAO, ...obterConfig(ctx.db, 'escala', {}) }, provisorios: true,
  }));
  r.get('/api/agenda/sugerir-duracao', GES, ctx => {
    const conteudo = ctx.query.conteudo_id ? ctx.db.prepare('SELECT minutos FROM conteudos WHERE id = ?').get(ctx.query.conteudo_id) : null;
    try { return PA.sugerirDuracao(String(ctx.query.formato || 'individual'), { complexidade: ctx.query.complexidade, prioridade: ctx.query.prioridade, minutosConteudo: conteudo?.minutos || null, pessoas: Number(ctx.query.pessoas) || 1 }, { ...PA.DURACOES_PADRAO, ...obterConfig(ctx.db, 'duracoes', {}) }); }
    catch (e) { throw erro(400, e.message); }
  });
  r.get('/api/disponibilidade', GES, ctx => {
    const ids = String(ctx.query.funcionarios || '').split(',').filter(Boolean);
    if (!ids.length || !RE_INI.test(ctx.query.inicio || '') || !RE_INI.test(ctx.query.fim || '')) throw erro(400, 'Informe funcionários, início e fim (AAAA-MM-DDTHH:MM).');
    for (const id of ids) escopoFunc(ctx, id);
    const d = DISP.consultarVarios(ctx.db, ids, ctx.query.inicio, ctx.query.fim);
    const lojas = [...new Set(ids.map(id => ctx.db.prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(id)?.estabelecimento_id).filter(Boolean))];
    return { ...d, rotulo: PA.ESTADOS_DISP[d.estado], cobertura: lojas.map(l => ({ loja: l, ...DISP.impactoCobertura(ctx.db, l, ctx.query.inicio, ctx.query.fim, ids) })) };
  });
  r.get('/api/agenda/sugerir-horario', GES, ctx => {
    const ids = String(ctx.query.funcionarios || '').split(',').filter(Boolean); for (const id of ids) escopoFunc(ctx, id);
    const dur = Number(ctx.query.duracao_min); if (!ids.length || !(dur >= 5 && dur <= 480)) throw erro(400, 'Informe participantes e duração.');
    return DISP.sugerir(ctx.db, ids, { aPartirDe: D.valida(ctx.query.a_partir_de || '') ? ctx.query.a_partir_de : D.somarDias(D.hoje(), 1), duracaoMin: dur }) || { inicio: null };
  });
  const escopoAtiv = ctx => { const a = agenda.obterAtividade(ctx.db, ctx.params.id); if (ctx.usuario.papel !== 'admin') for (const p of [...a.participantes.map(x => x.id), ...(a.responsavel_id ? [a.responsavel_id] : [])]) escopoFunc(ctx, p); return a; };
  r.post('/api/agenda/atividades', GES, ctx => { const a = agenda.criar(ctx.db, ctx.usuario, ctx.corpo, { escopo: escopoGes(ctx) }); log(ctx, 'atividade_agendada', 'atividade', a.id, { tipo: a.tipo, inicio: a.inicio, status: a.status }); return a; });
  r.get('/api/agenda/atividades/:id', GES, ctx => escopoAtiv(ctx));
  r.post('/api/agenda/atividades/:id/editar', GES, ctx => { escopoAtiv(ctx); const a = agenda.editar(ctx.db, ctx.params.id, ctx.corpo); log(ctx, 'atividade_editada', 'atividade', a.id); return a; });
  r.post('/api/agenda/atividades/:id/reagendar', GES, ctx => { escopoAtiv(ctx); const a = agenda.reagendar(ctx.db, ctx.usuario, 'atividade', ctx.params.id, ctx.corpo); log(ctx, 'atividade_reagendada', 'atividade', a.id, { inicio: a.inicio, motivo: ctx.corpo.motivo }); return a; });
  r.post('/api/agenda/atividades/:id/confirmar', GES, ctx => { escopoAtiv(ctx); const a = agenda.confirmar(ctx.db, ctx.usuario, 'atividade', ctx.params.id, ctx.corpo); log(ctx, 'atividade_confirmada', 'atividade', a.id, { impactoAprovado: !!ctx.corpo.aprovar_impacto }); return a; });
  r.post('/api/agenda/atividades/:id/cancelar', GES, ctx => { escopoAtiv(ctx); const a = agenda.cancelar(ctx.db, ctx.usuario, ctx.params.id, ctx.corpo.motivo); log(ctx, 'atividade_cancelada', 'atividade', a.id, { motivo: ctx.corpo.motivo }); return a; });
  r.post('/api/agenda/atividades/:id/registrar', GES, ctx => { escopoAtiv(ctx); const a = agenda.registrar(ctx.db, ctx.usuario, ctx.params.id, ctx.corpo); log(ctx, 'atividade_registrada', 'atividade', a.id); return a; });
  // Histórico de envio simulado dos lembretes da agenda (sem conteúdo confidencial).
  r.get('/api/agenda/lembretes', GES, ctx => { const f = filtro(ctx); return ctx.db.prepare(`SELECT n.id, n.chave, n.canal, n.modelo, n.texto, n.status, n.agendada_para, n.enviada_em, n.tentativas, f.nome FROM notificacoes n JOIN funcionarios f ON f.id = n.funcionario_id
    WHERE (n.chave LIKE 'ag5:%' OR n.chave LIKE 'aviso:%' OR n.chave LIKE 'pend:%' OR n.chave LIKE 'estudo:%') AND ${f.sql} ORDER BY n.agendada_para DESC LIMIT 300`).all(...f.args); });
  // Horários de almoço configuráveis.
  r.get('/api/horarios-almoco', GES, ctx => horarios.listar(ctx.db, lojaSel(ctx)).map(x => ({ ...x, origem: undefined })));
  r.post('/api/horarios-almoco', ADM, ctx => { const x = horarios.salvar(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'horario_almoco', 'horario_almoco', x.id, { inicio: x.inicio, fim: x.fim, vigencia: x.vigencia_inicio }); return x; });
  r.post('/api/horarios-almoco/:id/encerrar', ADM, ctx => { const x = horarios.encerrar(ctx.db, ctx.params.id, ctx.corpo.fim); log(ctx, 'horario_almoco_encerrado', 'horario_almoco', x.id, { fim: x.vigencia_fim }); return x; });
  // Matriz pedagógica (escola/trilha/curso × função/loja/pessoa, com vigência e justificativa).
  const MP = require('./modulos/matriz_pedagogica');
  r.get('/api/academia/matriz', GES, ctx => ({ regras: MP.listar(ctx.db), aplicacoes: MP.APLICACOES }));
  r.post('/api/academia/matriz', ADM, ctx => { const x = MP.salvar(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'matriz_pedagogica', 'acad_matriz', x.id, { aplicacao: x.aplicacao, justificativa: x.justificativa }); return x; });
  r.post('/api/academia/matriz/:id/encerrar', ADM, ctx => { const x = MP.encerrar(ctx.db, ctx.params.id, ctx.corpo.fim, ctx.usuario); log(ctx, 'matriz_pedagogica_encerrada', 'acad_matriz', x.id, { fim: x.vigencia_fim }); return x; });
  r.get('/api/jornada-padrao', GES, ctx => horarios.jornadaPadrao(ctx.db));
  r.put('/api/jornada-padrao', ADM, ctx => {
    const atual = horarios.jornadaPadrao(ctx.db), c = { vigencia_inicio: atual.vigencia_inicio, entrada: atual.entrada, saida: atual.saida, intervaloMin: atual.intervaloMin, equipes: atual.equipes, diasSemana: atual.diasSemana, condicao: atual.condicao };
    for (const k of ['vigencia_inicio', 'entrada', 'saida', 'condicao']) if (ctx.corpo[k] != null) c[k] = String(ctx.corpo[k]);
    if (ctx.corpo.intervaloMin != null) c.intervaloMin = Number(ctx.corpo.intervaloMin);
    if (ctx.corpo.equipes) c.equipes = { '1': String(ctx.corpo.equipes['1'] || c.equipes['1']), '2': String(ctx.corpo.equipes['2'] || c.equipes['2']) };
    horarios.validarJornada(c); gravarConfig(ctx.db, 'jornada_padrao', { ...c, provisorio: true });
    log(ctx, 'jornada_padrao', 'config', 'jornada_padrao', c); return horarios.jornadaPadrao(ctx.db);
  });
  r.get('/api/horarios-almoco/resolver', GES, ctx => { escopoFunc(ctx, ctx.query.funcionario_id); const f = ctx.db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(ctx.query.funcionario_id); if (!f || !D.valida(ctx.query.data || '')) throw erro(400, 'Funcionário e data obrigatórios.'); const a = horarios.resolver(ctx.db, f, ctx.query.data); return a ? { ...a, origemRotulo: horarios.ORIGENS[a.origem] } : null; });
  // Integração de leitura com a Escala 5×2.
  r.get('/api/escala/situacao', GES, ctx => (lojasEscopo(ctx) || ctx.db.prepare('SELECT id FROM estabelecimentos WHERE ativo = 1 ORDER BY nome').all().map(e => e.id)).map(id => ({ estabelecimento_id: id, ...escalaInt.situacao(ctx.db, id) })));
  r.post('/api/escala/analisar', ADM, ctx => { const a = escalaInt.analisar(ctx.db, String(ctx.corpo.conteudo || ''), { estabelecimentoId: ctx.corpo.estabelecimento_id }); return a; });
  r.post('/api/escala/aplicar', ADM, ctx => { const res = escalaInt.aplicar(ctx.db, String(ctx.corpo.conteudo || ''), { estabelecimentoId: ctx.corpo.estabelecimento_id, usuarioId: ctx.usuario.id, vinculos: ctx.corpo.vinculos || {} }); log(ctx, 'escala_sincronizada', 'escala', res.id, { dias: res.dias, vinculos: res.vinculosConfirmados, periodo: res.periodo }); return res; });
  r.get('/api/escala/importacoes', GES, ctx => { const f = filtro(ctx, 'i.estabelecimento_id'); return ctx.db.prepare(`SELECT i.id, i.estabelecimento_id, i.origem, i.versao_escala, i.periodo_inicio, i.periodo_fim, i.resumo, i.importado_em, i.verificado_em, i.atualizado_na_fonte, u.nome AS usuario FROM escala_importacoes i LEFT JOIN usuarios u ON u.id = i.importado_por WHERE ${f.sql} ORDER BY i.importado_em DESC LIMIT 50`).all(...f.args).map(i => ({ ...i, resumo: json(i.resumo, {}) })); });
  r.get('/api/escala/dias', GES, ctx => { escopoFunc(ctx, ctx.query.funcionario_id); return require('./modulos/escala_sincronizacao').anotarDescansos(ctx.db, ctx.db.prepare('SELECT * FROM escala_dias WHERE funcionario_id = ? AND data BETWEEN ? AND ? ORDER BY data').all(ctx.query.funcionario_id, ctx.query.inicio || '0000', ctx.query.fim || '9999')); });
  // ---------- BETA 0.6: sincronização semiautomática (leitura) e DSR × segundo dia de folga ----------
  const ES = require('./modulos/escala_sincronizacao');
  r.get('/api/escala/sincronizacao', GES, ctx => {
    const lojas = lojasEscopo(ctx), info = ES.pastaInfo(ctx.pastaEscala), admin = ctx.usuario.papel === 'admin';
    return { pasta: { configurada: info.configurada, motivo: info.motivo || null, arquivos: admin ? (info.arquivos || []) : undefined }, mapeamento: admin ? ES.mapeamento(ctx.db).arquivos : undefined,
      ultimaVerificacao: obterConfig(ctx.db, 'escala_sinc_ultima', null), sincronizacoes: ES.listar(ctx.db, lojas), automaticaDisponivel: false,
      observacao: 'Sincronização semiautomática: a plataforma detecta versões novas na pasta e aguarda confirmação humana. Não há sincronização automática nem escrita na escala.' };
  });
  r.put('/api/escala/sincronizacao/mapeamento', ADM, ctx => { const m = ES.salvarMapeamento(ctx.db, ctx.corpo.arquivos); log(ctx, 'escala_sinc_mapeamento', 'config', 'escala_sinc', { arquivos: Object.keys(m.arquivos).length }); return m; });
  r.post('/api/escala/sincronizacao/verificar', ADM, ctx => { const v = ES.verificarPasta(ctx.db, ctx.pastaEscala); log(ctx, 'escala_sinc_verificada', 'escala', null, { resultados: v.resultados.map(x => x.resultado) }); return v; });
  r.post('/api/escala/sincronizacao/enviar', ADM, ctx => { const x = ES.registrarPendente(ctx.db, { estabelecimentoId: ctx.corpo.estabelecimento_id, origem: 'envio', arquivo: String(ctx.corpo.arquivo || '').slice(0, 120) || null, texto: String(ctx.corpo.conteudo || '') }); log(ctx, 'escala_sinc_pendente', 'escala', x.id, {}); return x; });
  r.get('/api/escala/sincronizacoes/:id', ADM, ctx => ES.detalhe(ctx.db, ctx.params.id));
  r.post('/api/escala/sincronizacoes/:id/aplicar', ADM, ctx => { const res = ES.aplicarPendente(ctx.db, ctx.params.id, { usuarioId: ctx.usuario.id, vinculos: ctx.corpo.vinculos || {} }); log(ctx, 'escala_sincronizada', 'escala', res.id, { dias: res.dias, sincronizacao: ctx.params.id }); return res; });
  r.post('/api/escala/sincronizacoes/:id/descartar', ADM, ctx => { const res = ES.descartar(ctx.db, ctx.params.id, { usuarioId: ctx.usuario.id, motivo: ctx.corpo.motivo }); log(ctx, 'escala_sinc_descartada', 'escala', ctx.params.id, {}); return res; });
  r.get('/api/escala/semana', GES, ctx => {
    // Dias da escala (com descanso classificado) para a agenda: por loja (escopo) ou por funcionário.
    const ini = D.valida(ctx.query.inicio || '') ? ctx.query.inicio : D.hoje(), fim = D.valida(ctx.query.fim || '') ? ctx.query.fim : D.somarDias(ini, 6);
    if (D.diasEntre(ini, fim) > 42 || fim < ini) throw erro(400, 'Período máximo de 42 dias.');
    if (ctx.query.funcionario_id) { escopoFunc(ctx, ctx.query.funcionario_id); return ES.anotarDescansos(ctx.db, ctx.db.prepare('SELECT d.*, f.nome FROM escala_dias d JOIN funcionarios f ON f.id = d.funcionario_id WHERE d.funcionario_id = ? AND d.data BETWEEN ? AND ? ORDER BY d.data').all(ctx.query.funcionario_id, ini, fim)); }
    const f = filtro(ctx, 'd.estabelecimento_id');
    return ES.anotarDescansos(ctx.db, ctx.db.prepare(`SELECT d.*, f.nome FROM escala_dias d JOIN funcionarios f ON f.id = d.funcionario_id WHERE ${f.sql} AND d.data BETWEEN ? AND ? ORDER BY f.nome, d.data`).all(...f.args, ini, fim));
  });
  r.get('/api/escala/descansos', GES, ctx => (lojasEscopo(ctx) || ctx.db.prepare('SELECT id FROM estabelecimentos WHERE ativo = 1 ORDER BY nome').all().map(e => e.id)).map(id => ({ estabelecimento_id: id, ...ES.pendenciasDescanso(ctx.db, id, { inicio: D.valida(ctx.query.inicio || '') ? ctx.query.inicio : D.hoje() }) })));
  r.post('/api/escala/descansos', ADM, ctx => { escopoFunc(ctx, ctx.corpo.funcionario_id); const res = ES.classificar(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'descanso_classificado', 'funcionario', ctx.corpo.funcionario_id, { data: ctx.corpo.data, descanso: ctx.corpo.descanso, complementar: !!ctx.corpo.complementar }); return res; });
  r.get('/api/agendamentos', GES, ctx => { const f = filtro(ctx); return ctx.db.prepare(`SELECT a.*, f.nome FROM agendamentos a JOIN funcionarios f ON f.id = a.funcionario_id WHERE ${f.sql} ORDER BY a.inicio DESC LIMIT 300`).all(...f.args); });
  r.get('/api/funcionarios/:id/carreira', GES, ctx => {
    escopoFunc(ctx, ctx.params.id);
    const fu = ctx.db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(ctx.params.id), dados = avaliacao.dadosCompetencias(ctx.db);
    const an = CR.analisarIndividual(fu, dados), cfgC = { pesos: carreira.PESOS_PADRAO, requisitos: carreira.REQUISITOS_PADRAO, ...obterConfig(ctx.db, 'carreira', {}) };
    const provas = ctx.db.prepare("SELECT nota, modulo FROM provas WHERE funcionario_id = ? AND status = 'finalizada' AND pendente_revisao = 0 ORDER BY finalizada_em DESC").all(fu.id);
    const pratica = ctx.db.prepare("SELECT itens FROM avaliacoes_observadas WHERE funcionario_id = ? AND tipo = 'pratica' AND status = 'concluida' ORDER BY concluida_em DESC LIMIT 1").get(fu.id);
    const pctPratica = pratica ? (() => { const its = json(pratica.itens, []).filter(i => i.resultado && i.resultado !== 'nao_observado'); return its.length ? Math.round(100 * its.reduce((a, i) => a + (i.resultado === 'atende' ? 1 : i.resultado === 'parcial' ? 0.5 : 0), 0) / its.length) : null; })() : null;
    const dimensoes = { conhecimento: provas.find(p => p.modulo !== 'erp')?.nota ?? null, pratica: pctPratica, situacional: ctx.query.situacional ? Number(ctx.query.situacional) : null,
      processos: provas.find(p => p.modulo === 'erp')?.nota ?? null, autonomia: an.itens.length ? Math.round(100 * an.itens.filter(i => i.autonomo).length / an.itens.length) : null };
    return carreira.sugerirNivel({ dimensoes, essenciais: an.itens.filter(i => i.classificacao === 'essencial'), pesos: cfgC.pesos, requisitos: cfgC.requisitos });
  });
  r.post('/api/funcionarios/:id/carreira/aprovar', ADM, ctx => {
    if (!['junior', 'pleno', 'senior'].includes(ctx.corpo.nivel) || !String(ctx.corpo.justificativa || '').trim()) throw erro(400, 'Informe o nível e a justificativa da decisão administrativa.');
    const H = require('./modulos/historico');
    transacao(ctx.db, () => { H.garantirAdmissao(ctx.db); H.registrarAutomatico(ctx.db, ctx.params.id, 'carreira', { vigencia: D.hoje(), nivel_carreira: ctx.corpo.nivel }, `Progressão aprovada: ${ctx.corpo.justificativa}`, ctx.usuario.id); H.aplicarEstadoAtual(ctx.db, ctx.params.id); });
    log(ctx, 'carreira_decisao_humana', 'funcionario', ctx.params.id, ctx.corpo); return { ok: true };
  });
  r.get('/api/revisoes', GES, ctx => ctx.db.prepare('SELECT s.*, f.nome, f.estabelecimento_id FROM solicitacoes_revisao s JOIN funcionarios f ON f.id = s.funcionario_id ORDER BY s.criada_em DESC').all().filter(s => auth.podeVerFuncionario(ctx.db, ctx.usuario, s.funcionario_id) && (!lojaSel(ctx) || s.estabelecimento_id === lojaSel(ctx))));
  r.post('/api/revisoes/:id', GES, ctx => {
    const s = ctx.db.prepare('SELECT * FROM solicitacoes_revisao WHERE id = ?').get(ctx.params.id); if (!s) throw erro(404, 'Não encontrada.');
    escopoFunc(ctx, s.funcionario_id);
    ctx.db.prepare("UPDATE solicitacoes_revisao SET status = 'respondida', resposta = ?, respondida_em = ? WHERE id = ?").run(String(ctx.corpo.resposta || ''), agora(), s.id);
    log(ctx, 'revisao_respondida', 'funcionario', s.funcionario_id); return { ok: true };
  });

  // ---------- Modo avaliação (quiosque) ----------
  r.post('/api/quiosque/entrar', ctx => avaliacao.autenticarQuiosque(ctx.db, ctx, ctx.corpo.codigo, ctx.corpo.senha));
  r.get('/api/quiosque/estado', QUI, ctx => ({ ...avaliacao.estadoQuiosque(ctx.db, ctx.sessao), csrf: ctx.sessao.csrf }));
  r.post('/api/quiosque/autoavaliacao', QUI, ctx => avaliacao.salvarAutoavaliacao(ctx.db, ctx.funcionarioId, ctx.corpo.itens));
  const provaSessao = ctx => {
    const s = ctx.db.prepare('SELECT * FROM sessoes_avaliacao WHERE id = ?').get(ctx.sessao.sessao_avaliacao_id);
    if (!s.prova_id) throw erro(409, 'Nenhuma prova vinculada a esta sessão.');
    const est = avaliacao.estadoQuiosque(ctx.db, ctx.sessao);
    if (est.etapas.includes('autoavaliacao') && !est.autoavaliacaoFeita) throw erro(409, 'Conclua a autoavaliação antes da prova.');
    return s.prova_id;
  };
  r.post('/api/quiosque/prova/iniciar', QUI, ctx => avaliacao.iniciarProva(ctx.db, provaSessao(ctx), ctx.funcionarioId));
  r.put('/api/quiosque/prova/resposta', QUI, ctx => avaliacao.salvarResposta(ctx.db, provaSessao(ctx), ctx.funcionarioId, Number(ctx.corpo.item), ctx.corpo.resposta));
  r.post('/api/quiosque/prova/finalizar', QUI, ctx => { const res = avaliacao.finalizarProva(ctx.db, provaSessao(ctx), ctx.funcionarioId); log(ctx, 'prova_finalizada', 'prova', res.id, { jaFinalizada: res.jaFinalizada }); return res; });
  r.post('/api/quiosque/estilos', QUI, ctx => {
    const q = conteudoBase.estilos, resp = ctx.corpo.respostas || {};
    for (const it of q.itens) if (resp[it.id] != null && !(Number(resp[it.id]) >= 1 && Number(resp[it.id]) <= 5)) throw erro(400, 'Resposta inválida.');
    ctx.db.prepare('INSERT INTO estilos_respostas (id, funcionario_id, metodologia, versao, respostas, ciclo, registrado_em) VALUES (?,?,?,?,?,?,?) ON CONFLICT(funcionario_id, metodologia, ciclo) DO UPDATE SET respostas = excluded.respostas, registrado_em = excluded.registrado_em')
      .run(novoId(), ctx.funcionarioId, q.metodologia, q.versao, JSON.stringify(resp), avaliacao.ciclo(), agora());
    return { salvo: true, perfil: conteudoBase.resumoEstilos(resp) };
  });
  r.post('/api/quiosque/autoconhecimento', QUI, ctx => { const res = AC.salvarAutoavaliacao(ctx.db, ctx.funcionarioId, ctx.corpo.respostas, { enviar: ctx.corpo.enviar !== false }); log(ctx, 'autoavaliacao_' + res.status, 'funcionario', ctx.funcionarioId, { tipo: res.tipo }); return res; });
  r.post('/api/quiosque/encerrar', QUI, ctx => {
    ctx.db.prepare('UPDATE sessoes_avaliacao SET encerrada_em = ? WHERE id = ?').run(agora(), ctx.sessao.sessao_avaliacao_id);
    auth.encerrarSessao(ctx.db, ctx); return { ok: true };
  });

  // ---------- Área do funcionário ----------
  r.get('/api/meu/passaporte', FUNC, ctx => cadastro.passaporte(ctx.db, ctx.usuario.funcionario_id));
  r.post('/api/meu/revisao', FUNC, ctx => {
    if (!String(ctx.corpo.texto || '').trim()) throw erro(400, 'Descreva o pedido de revisão.');
    if (ctx.corpo.prova_id) avaliacao.provaDoFuncionario(ctx.db, ctx.corpo.prova_id, ctx.usuario.funcionario_id);
    const id = novoId(); ctx.db.prepare('INSERT INTO solicitacoes_revisao (id, funcionario_id, prova_id, texto, criada_em) VALUES (?,?,?,?,?)').run(id, ctx.usuario.funcionario_id, ctx.corpo.prova_id || null, String(ctx.corpo.texto).slice(0, 2000), agora());
    log(ctx, 'revisao_solicitada', 'funcionario', ctx.usuario.funcionario_id); return { id };
  });
  r.get('/api/meu/conteudos/:id', FUNC, ctx => { const c = ctx.db.prepare("SELECT id, titulo, tipo, corpo, url, minutos, arquivo_id, objetivos, referencias, versao, estrutura FROM conteudos WHERE id = ? AND status = 'aprovado'").get(ctx.params.id); if (!c) throw erro(404, 'Conteúdo não disponível.');
    // Só material da própria trilha (curso aplicável à função) ou indicado no próprio plano ativo (revisão independente RC1).
    const fid = ctx.usuario.funcionario_id, planos = ctx.db.prepare("SELECT itens FROM planos WHERE funcionario_id = ? AND status = 'ativo'").all(fid);
    const noPlano = planos.some(p => json(p.itens, []).some(i => [...(i.materiais || []), ...(i.exercicios || [])].some(m => m.id === c.id)));
    if (!noPlano && !AE.materialPermitido(ctx.db, fid, c.id)) throw erro(404, 'Conteúdo não disponível.');
    return { ...c, estrutura: json(c.estrutura), arquivo: c.arquivo_id ? ctx.db.prepare('SELECT id, nome, mime FROM acad_arquivos WHERE id = ?').get(c.arquivo_id) : null }; });
  // Metodologia Mundial de Autoconhecimento — Meu Espelho Profissional (dados individuais protegidos).
  const filtrosEspelho = q => ({ competencia_id: q.competencia_id || null, escola_id: q.escola_id || null, curso_id: q.curso_id || null, de: q.de || null, ate: q.ate || null });
  r.get('/api/meu/espelho', FUNC, ctx => AC.espelho(ctx.db, ctx.usuario.funcionario_id, { visao: 'funcionario', filtros: filtrosEspelho(ctx.query) }));
  r.get('/api/meu/espelho/historico', FUNC, ctx => AC.historico(ctx.db, ctx.usuario.funcionario_id, { visao: 'funcionario', competencia_id: ctx.query.competencia_id || null }));
  r.get('/api/meu/autoavaliacao', FUNC, ctx => AC.questionario(ctx.db, ctx.usuario.funcionario_id));
  r.put('/api/meu/autoavaliacao', FUNC, ctx => AC.salvarAutoavaliacao(ctx.db, ctx.usuario.funcionario_id, ctx.corpo.respostas, { enviar: false }));
  r.post('/api/meu/autoavaliacao', FUNC, ctx => { const res = AC.salvarAutoavaliacao(ctx.db, ctx.usuario.funcionario_id, ctx.corpo.respostas, { enviar: true }); log(ctx, 'autoavaliacao_enviada', 'funcionario', ctx.usuario.funcionario_id, { tipo: res.tipo }); return res; });
  r.post('/api/meu/reflexoes', FUNC, ctx => AC.registrarReflexao(ctx.db, ctx.usuario.funcionario_id, ctx.corpo));
  r.post('/api/meu/feedbacks/:id/ciencia', FUNC, ctx => AC.cienciaFeedback(ctx.db, ctx.usuario.funcionario_id, ctx.params.id));
  r.post('/api/meu/espelho/revisao', FUNC, ctx => {
    const t = String(ctx.corpo.texto || '').trim(); if (t.length < 10) throw erro(422, 'Explique o que gostaria de esclarecer ou revisar (mínimo de 10 caracteres).');
    const comp = ctx.corpo.competencia_id ? ctx.db.prepare('SELECT nome FROM competencias WHERE id = ?').get(ctx.corpo.competencia_id)?.nome : null;
    const id = novoId(); ctx.db.prepare('INSERT INTO solicitacoes_revisao (id, funcionario_id, prova_id, texto, criada_em) VALUES (?,?,?,?,?)').run(id, ctx.usuario.funcionario_id, null, `[Meu Espelho Profissional${comp ? ' — ' + comp : ''}] ${t.slice(0, 1500)}`, agora());
    log(ctx, 'revisao_solicitada', 'funcionario', ctx.usuario.funcionario_id, { origem: 'espelho' }); return { id };
  });
  r.get('/api/desenvolvimento/painel', GES, ctx => AC.painel(ctx.db, { lojaIds: lojasEscopo(ctx), funcaoId: ctx.query.funcao_id || null, competenciaId: ctx.query.competencia_id || null, de: ctx.query.de || null, ate: ctx.query.ate || null }));
  r.get('/api/funcionarios/:id/espelho', GES, ctx => { escopoFunc(ctx, ctx.params.id); log(ctx, 'espelho_consultado', 'funcionario', ctx.params.id); return AC.espelho(ctx.db, ctx.params.id, { visao: 'lideranca', filtros: filtrosEspelho(ctx.query) }); });
  r.get('/api/funcionarios/:id/espelho/historico', GES, ctx => { escopoFunc(ctx, ctx.params.id); return AC.historico(ctx.db, ctx.params.id, { visao: 'lideranca', competencia_id: ctx.query.competencia_id || null }); });
  r.get('/api/funcionarios/:id/feedback/previa', GES, ctx => { escopoFunc(ctx, ctx.params.id); return AC.previaFeedback(ctx.db, ctx.params.id, ctx.query.competencia_id); });
  r.post('/api/funcionarios/:id/feedbacks', GES, ctx => { escopoFunc(ctx, ctx.params.id); const res = AC.registrarFeedback(ctx.db, ctx.params.id, ctx.usuario, ctx.corpo); log(ctx, 'feedback_registrado', 'funcionario', ctx.params.id, { tipo: res.tipo }); return res; });
  r.post('/api/funcionarios/:id/feedbacks/:fb/acompanhamento', GES, ctx => { escopoFunc(ctx, ctx.params.id); const res = AC.registrarAcompanhamento(ctx.db, ctx.params.id, ctx.params.fb, ctx.corpo.texto); log(ctx, 'acompanhamento_registrado', 'funcionario', ctx.params.id); return res; });
  r.get('/api/autoconhecimento/parametros', GES, ctx => ({ parametros: AC.parametros(ctx.db), padrao: ACR.PARAMETROS_PADRAO, componentes: ACR.COMPONENTES }));
  r.put('/api/autoconhecimento/parametros', ADM, ctx => { const p = AC.salvarParametros(ctx.db, ctx.corpo); log(ctx, 'parametros_autoconhecimento', 'config', 'autoconhecimento', { versao: p.versao }); return p; });
  r.get('/api/autoconhecimento/instrumentos', GES, ctx => AC.instrumentos(ctx.db));
  r.post('/api/autoconhecimento/instrumentos/:id/aprovar', ADM, ctx => { const res = AC.aprovarInstrumento(ctx.db, ctx.params.id, ctx.usuario); log(ctx, 'instrumento_aprovado', 'auto_instrumento', ctx.params.id); return res; });
  // BETA 0.6: Minha Academia (somente aprovado e aplicável à função) e progresso de estudo autodeclarado.
  r.get('/api/meu/academia', FUNC, ctx => require('./modulos/academia_estrutura').experiencia(ctx.db, ctx.usuario.funcionario_id));
  r.post('/api/meu/academia/progresso', FUNC, ctx => require('./modulos/academia_estrutura').registrarProgresso(ctx.db, ctx.usuario.funcionario_id, ctx.corpo.no_id, ctx.corpo.status));
  r.get('/api/meu/certificados/:numero/pdf', FUNC, ctx => {
    const c = certificados.obter(ctx.db, ctx.params.numero);
    if (c.funcionario_id !== ctx.usuario.funcionario_id) throw erro(403, 'Sem acesso a este certificado.');
    arquivo(ctx, `${c.numero}.pdf`, 'application/pdf', certificados.gerarPdf(c, { urlValidacao: urlValidacao(ctx, c.token), identidade: certificados.obterIdentidade(ctx.db) }));
  });

  // ---------- Mundial Talentos (proposta 1.6) ----------
  // Pessoal: somente a própria pessoa. Liderança: só o que foi compartilhado (gerência da loja da pessoa ou administração; avaliador não).
  // A trilha de acesso NUNCA registra o conteúdo das respostas, reflexões ou PDI.
  r.get('/api/meu/talentos', FUNC, ctx => TAL.meu(ctx.db, ctx.usuario.funcionario_id));
  // ---------- Academia 2.4: acompanhamento individual ----------
  // Acessos em lote (login nome.sobrenome; senha provisória mostrada uma vez; troca obrigatória no 1º acesso).
  r.get('/api/acessos/previa', ADM, ctx => ACESSOS.previa(ctx.db, { lojas: lojasEscopo(ctx) }));
  r.post('/api/acessos/lote', ADM, ctx => ACESSOS.criar(ctx.db, { funcionario_ids: ctx.corpo.funcionario_ids, lojas: lojasEscopo(ctx) }, ctx));
  // Ciclo trimestral de avaliação (somente leitura; sem notas).
  r.get('/api/ciclo-avaliacao', GES, ctx => CICLO.painel(ctx.db, { trimestre: ctx.query.trimestre || null, lojas: lojasEscopo(ctx) }));
  r.get('/api/meu/ciclo', FUNC, ctx => CICLO.meu(ctx.db, ctx.usuario.funcionario_id));
  // Minha Jornada e Meu Plano Personalizado (regras fixas, sem IA externa).
  r.get('/api/meu/jornada', FUNC, ctx => JORNADA.jornada(ctx.db, ctx.usuario.funcionario_id, { visao: 'propria' }));
  r.get('/api/meu/plano-personalizado', FUNC, ctx => PLANO.plano(ctx.db, ctx.usuario.funcionario_id, { visao: 'propria' }));
  // Gerência: visão da liderança (só a própria loja). Administração: visão completa, todas as lojas (decisão de 12/12/2026). Consulta auditada.
  r.get('/api/funcionarios/:id/jornada', GES, ctx => { escopoFunc(ctx, ctx.params.id);
    const visao = ctx.usuario.papel === 'admin' ? 'administracao' : 'lideranca';
    log(ctx, 'jornada_consultada', 'funcionario', ctx.params.id, { visao });
    return { ...JORNADA.jornada(ctx.db, ctx.params.id, { visao }), plano: PLANO.plano(ctx.db, ctx.params.id, { visao }) }; });
  r.get('/api/acompanhamento/equipe', GES, ctx => PLANO.equipe(ctx.db, { lojas: lojasEscopo(ctx) }));
  r.post('/api/meu/talentos/preferencias', FUNC, ctx => { const res = TAL.responder(ctx.db, ctx.usuario.funcionario_id, ctx.corpo.respostas); log(ctx, 'talentos_preferencias', 'funcionario', ctx.usuario.funcionario_id, { versao: res.versao }); return res; });
  r.post('/api/meu/talentos/reflexoes', FUNC, ctx => TAL.refletir(ctx.db, ctx.usuario.funcionario_id, ctx.corpo.pergunta, ctx.corpo.texto));
  r.post('/api/meu/talentos/compartilhamentos', FUNC, ctx => { const res = TAL.compartilhar(ctx.db, ctx.usuario.funcionario_id, ctx.corpo.escopo, ctx.corpo.ativo === true); log(ctx, res.compartilhado ? 'talentos_compartilhou' : 'talentos_revogou', 'funcionario', ctx.usuario.funcionario_id, { escopo: res.escopo }); return res; });
  r.post('/api/meu/talentos/pdi', FUNC, ctx => { const res = TAL.salvarPdi(ctx.db, ctx.usuario.funcionario_id, ctx.corpo); log(ctx, 'talentos_pdi', 'funcionario', ctx.usuario.funcionario_id, { versao: res.versao }); return res; });
  r.post('/api/meu/talentos/esclarecimentos', FUNC, ctx => TAL.mensagem(ctx.db, ctx.usuario.funcionario_id, { pdi_id: ctx.corpo.pdi_id || null, texto: ctx.corpo.texto, tipo: 'esclarecimento', autorId: ctx.usuario.id, papel: 'colaborador' }));
  r.get('/api/funcionarios/:id/talentos', GES, ctx => { escopoFunc(ctx, ctx.params.id); log(ctx, 'talentos_consultado', 'funcionario', ctx.params.id); return TAL.visaoLideranca(ctx.db, ctx.params.id); });
  r.post('/api/funcionarios/:id/talentos/comentarios', GES, ctx => { escopoFunc(ctx, ctx.params.id); semAutoavaliacao(ctx, ctx.params.id); const res = TAL.comentarLideranca(ctx.db, ctx.params.id, ctx.usuario, ctx.corpo); log(ctx, 'talentos_comentario', 'funcionario', ctx.params.id); return res; });
  r.get('/api/talentos/instrumentos', ADM, ctx => TAL.instrumentos(ctx.db));
  r.post('/api/talentos/instrumentos/:id/aprovar', ADM, ctx => { const res = TAL.aprovarInstrumento(ctx.db, ctx.params.id, ctx.usuario, ctx.corpo.validacao); log(ctx, 'talentos_instrumento_aprovado', 'tal_instrumento', ctx.params.id); return res; });

  // ---------- Fase 4: matrículas, atividades, prática, requisitos e propostas de certificação ----------
  r.get('/api/meu/formacao', FUNC, ctx => ({ matriculas: FOR.matriculas(ctx.db, ctx.usuario.funcionario_id), revisoes: FOR.revisoes(ctx.db, ctx.usuario.funcionario_id) }));
  r.get('/api/meu/formacao/cursos/:id', FUNC, ctx => { if (!AE.experiencia(ctx.db, ctx.usuario.funcionario_id).cursos.some(c => c.id === ctx.params.id)) throw erro(404, 'Curso não disponível.'); return FOR.estado(ctx.db, ctx.usuario.funcionario_id, ctx.params.id); });
  r.post('/api/meu/formacao/matriculas', FUNC, ctx => FOR.matricular(ctx.db, ctx.usuario.funcionario_id, ctx.corpo.curso_id, { origem: 'voluntaria', usuarioId: ctx.usuario.id }));
  r.post('/api/meu/formacao/matriculas/:id/encerrar', FUNC, ctx => FOR.encerrarMatricula(ctx.db, ctx.params.id, { fid: ctx.usuario.funcionario_id, motivo: ctx.corpo.motivo }));
  r.get('/api/meu/atividades/:conteudo', FUNC, ctx => FOR.atividade(ctx.db, ctx.usuario.funcionario_id, ctx.params.conteudo));
  r.put('/api/meu/atividades/:conteudo', FUNC, ctx => FOR.salvarAtividade(ctx.db, ctx.usuario.funcionario_id, { ...ctx.corpo, conteudo_id: ctx.params.conteudo }));
  r.post('/api/meu/revisoes', FUNC, ctx => FOR.programarRevisoes(ctx.db, ctx.usuario.funcionario_id, ctx.corpo.no_id, ctx.corpo.dias));
  r.post('/api/meu/revisoes/:id/feita', FUNC, ctx => FOR.marcarRevisao(ctx.db, ctx.usuario.funcionario_id, ctx.params.id));
  r.get('/api/funcionarios/:id/formacao', AVA, ctx => { escopoFunc(ctx, ctx.params.id); return { matriculas: FOR.matriculas(ctx.db, ctx.params.id),
    praticas: ctx.db.prepare('SELECT p.id, p.curso_id, n.titulo AS curso, p.status, p.criada_em, p.concluida_em, p.criterios, p.niveis FROM acad_praticas p JOIN acad_nos n ON n.id = p.curso_id WHERE p.funcionario_id = ? ORDER BY p.criada_em DESC').all(ctx.params.id).map(p => ({ ...p, criterios: json(p.criterios), niveis: json(p.niveis, {}) })) }; });
  r.get('/api/funcionarios/:id/formacao/cursos/:curso', AVA, ctx => { escopoFunc(ctx, ctx.params.id); return FOR.estado(ctx.db, ctx.params.id, ctx.params.curso); });
  r.post('/api/funcionarios/:id/matriculas', GES, ctx => { escopoFunc(ctx, ctx.params.id); const res = FOR.matricular(ctx.db, ctx.params.id, ctx.corpo.curso_id, { origem: 'gestao', usuarioId: ctx.usuario.id }); log(ctx, 'matricula_gestao', 'funcionario', ctx.params.id, { curso_id: ctx.corpo.curso_id }); return res; });
  r.post('/api/matriculas/:id/encerrar', GES, ctx => { const m = ctx.db.prepare('SELECT funcionario_id FROM acad_matriculas WHERE id = ?').get(ctx.params.id); if (!m) throw erro(404, 'Matrícula não encontrada.'); escopoFunc(ctx, m.funcionario_id); const res = FOR.encerrarMatricula(ctx.db, ctx.params.id, { motivo: ctx.corpo.motivo }); log(ctx, 'matricula_encerrada', 'acad_matricula', ctx.params.id); return res; });
  r.post('/api/funcionarios/:id/praticas', AVA, ctx => { escopoFunc(ctx, ctx.params.id); semAutoavaliacao(ctx, ctx.params.id); const res = FOR.iniciarPratica(ctx.db, ctx.params.id, ctx.corpo.curso_id, ctx.usuario); log(ctx, 'pratica_iniciada', 'acad_pratica', res.id); return res; });
  r.put('/api/praticas/:id', AVA, ctx => { const p = ctx.db.prepare('SELECT funcionario_id FROM acad_praticas WHERE id = ?').get(ctx.params.id); if (!p) throw erro(404, 'Prática não encontrada.'); escopoFunc(ctx, p.funcionario_id); semAutoavaliacao(ctx, p.funcionario_id);
    const res = FOR.registrarPratica(ctx.db, ctx.params.id, ctx.usuario, ctx.corpo); if (res.status === 'concluida') log(ctx, 'pratica_concluida', 'acad_pratica', ctx.params.id); return res; });
  r.get('/api/academia/cursos/:id/requisitos', GES, ctx => FOR.requisitosDoCurso(ctx.db, ctx.params.id));
  r.post('/api/academia/cursos/:id/requisitos', ADM, ctx => { const res = FOR.salvarRequisitos(ctx.db, ctx.params.id, ctx.corpo, ctx.usuario); log(ctx, 'requisitos_cert_salvos', 'acad_no', ctx.params.id); return res; });
  r.post('/api/academia/requisitos/:id/aprovar', ADM, ctx => { const res = FOR.aprovarRequisitos(ctx.db, ctx.params.id, ctx.usuario); log(ctx, 'requisitos_cert_aprovados', 'acad_requisitos_cert', ctx.params.id); return res; });
  r.get('/api/certificacao/propostas', GES, ctx => FOR.propostas(ctx.db, { lojaId: lojaSel(ctx), status: ctx.query.status || null }));
  r.post('/api/certificacao/propostas', GES, ctx => { escopoFunc(ctx, ctx.corpo.funcionario_id); const res = FOR.propor(ctx.db, ctx.corpo.funcionario_id, ctx.corpo.curso_id, ctx.usuario); log(ctx, 'cert_proposta', 'cert_proposta', res.id); return res; });
  r.post('/api/certificacao/propostas/:id/conferir', ADM, ctx => { const res = FOR.conferir(ctx.db, ctx.params.id, ctx.usuario); log(ctx, 'cert_proposta_conferida', 'cert_proposta', ctx.params.id); return res; });
  r.post('/api/certificacao/propostas/:id/emitir', ADM, ctx => { const res = FOR.emitir(ctx.db, ctx.params.id, ctx.usuario, ctx.corpo); log(ctx, 'cert_proposta_emitida', 'cert_proposta', ctx.params.id, { numero: res.numero }); return res; });
  r.post('/api/certificacao/propostas/:id/recusar', ADM, ctx => { const res = FOR.recusar(ctx.db, ctx.params.id, ctx.usuario, ctx.corpo.motivo); log(ctx, 'cert_proposta_recusada', 'cert_proposta', ctx.params.id); return res; });

  // ---------- Fase 5: Aula Mundial e Mundial Lab ----------
  r.post('/api/academia/aula-mundial/validar', ADM, ctx => { const doc = AULA.validar(ctx.corpo.estrutura, { arquivoExiste: id => !!ctx.db.prepare('SELECT 1 FROM acad_arquivos WHERE id = ?').get(id) }); return { ok: true, blocos: doc.blocos.length, componentes: AULA.componentes(doc) }; });
  r.get('/api/lab/simuladores', TODOS, () => LAB.catalogo());
  r.post('/api/lab/:simulador', TODOS, ctx => LAB.calcular(ctx.params.simulador, ctx.corpo));

  // ---------- Certificados ----------
  // Endereço público (Comunicação › Endereço da plataforma). Na demonstração, sem configuração, usa o endereço acessado.
  const urlValidacao = (ctx, token) => {
    const cfg = obterConfig(ctx.db, 'comunicacao', {}).linkBase;
    const base = cfg || (ctx.demo && /^[\w.:-]+$/.test(ctx.req.headers.host || '') ? `${ctx.https ? 'https' : 'http'}://${ctx.req.headers.host}` : comunicacao.CONFIG_PADRAO.linkBase);
    return `${String(base).replace(/\/+$/, '')}/validar/${token}`;
  };
  // Identidade institucional dos certificados: configuração PRIVADA da administração (base local; imagens nunca vão para o log).
  r.get('/api/certificados/identidade', ADM, ctx => certificados.identidadePublica(certificados.obterIdentidade(ctx.db)));
  r.put('/api/certificados/identidade', ADM, ctx => {
    const id = certificados.salvarIdentidade(ctx.db, ctx.corpo || {});
    log(ctx, 'certificado_identidade', 'config', 'certificado_identidade', { logo: !!id.logo, signatarios: id.signatarios.map(s => ({ nome: !!s.nome, cargo: !!s.cargo, assinatura: !!s.assinatura })), modelo: id.modelo });
    return certificados.identidadePublica(id);
  });
  r.get('/api/certificados/modelo.pdf', ADM, ctx => {
    const c = { numero: 'AM-0000-000000', nome_funcionario: 'Nome do Colaborador (exemplo)', titulo: 'Certificação de exemplo', categoria: ['institucional', 'atendimento', 'tecnico', 'lideranca'].includes(ctx.query.categoria) ? ctx.query.categoria : 'institucional',
      natureza: 'conclusao', carga_horaria: 4, concluido_em: D.hoje(), emitido_em: agora(), status: 'emitido' };
    arquivo(ctx, 'modelo_certificado.pdf', 'application/pdf', certificados.gerarPdf(c, { urlValidacao: urlValidacao(ctx, 'modelo-sem-valor'), identidade: certificados.obterIdentidade(ctx.db), modelo: true }));
  });
  r.get('/api/certificados', GES, ctx => { const f = filtro(ctx); return ctx.db.prepare(`SELECT c.numero, c.sequencia, c.funcionario_id, c.nome_funcionario, c.titulo, c.categoria, c.natureza, c.carga_horaria, c.concluido_em, c.emitido_em, c.status, c.anterior_numero, f.estabelecimento_id FROM certificados c JOIN funcionarios f ON f.id = c.funcionario_id WHERE ${f.sql} ORDER BY c.sequencia DESC`).all(...f.args).filter(c => auth.podeVerFuncionario(ctx.db, ctx.usuario, c.funcionario_id)); });
  r.post('/api/certificados', ADM, ctx => {
    const c = ctx.corpo; const res = certificados.emitir(ctx.db, { funcionarioId: c.funcionario_id, titulo: c.titulo, categoria: c.categoria, natureza: c.natureza, cargaHoraria: c.carga_horaria, concluidoEm: c.concluido_em, anteriorNumero: c.anterior_numero || null, usuarioId: ctx.usuario.id, aprovadoPor: ctx.usuario.id });
    if (({ ...PA.LEMBRETES_PADRAO, ...obterConfig(ctx.db, 'lembretes', {}) }).certificacao?.ativo !== false) comunicacao.enfileirar(ctx.db, { funcionarioId: c.funcionario_id, modelo: 'certificado', chave: `cert:${res.numero}` });
    log(ctx, 'certificado_emitido', 'certificado', res.numero); return { numero: res.numero };
  });
  r.get('/api/certificados/livro', GES, ctx => { const f = filtro(ctx); return ctx.db.prepare(`SELECT e.*, c.nome_funcionario, c.titulo FROM certificado_eventos e JOIN certificados c ON c.numero = e.numero JOIN funcionarios f ON f.id = c.funcionario_id WHERE ${f.sql} ORDER BY e.id DESC LIMIT 500`).all(...f.args); });
  r.post('/api/certificados/:numero/eventos', ADM, ctx => { const res = certificados.registrarEvento(ctx.db, ctx.params.numero, ctx.corpo.evento, ctx.usuario.id, ctx.corpo.justificativa); log(ctx, 'certificado_evento', 'certificado', ctx.params.numero, { evento: ctx.corpo.evento }); return { numero: res.numero, status: res.status }; });
  r.get('/api/certificados/:numero/pdf', GES, ctx => {
    const c = certificados.obter(ctx.db, ctx.params.numero); escopoFunc(ctx, c.funcionario_id);
    const segunda = ctx.query.segunda_via === '1';
    if (segunda) certificados.registrarEvento(ctx.db, c.numero, 'reimpressao', ctx.usuario.id, 'Segunda via');
    arquivo(ctx, `${c.numero}.pdf`, 'application/pdf', certificados.gerarPdf(c, { urlValidacao: urlValidacao(ctx, c.token), identidade: certificados.obterIdentidade(ctx.db), segundaVia: segunda }));
  });
  r.get('/api/validar/:token', ctx => certificados.validar(ctx.db, ctx.params.token));

  // ---------- Alertas e comunicação ----------
  r.get('/api/alertas', GES, ctx => {
    const f = filtro(ctx, 'a.estabelecimento_id');
    const cond = [`(${f.sql} OR a.estabelecimento_id IS NULL)`], args = [...f.args];
    if (ctx.query.cor) { cond.push('a.cor = ?'); args.push(ctx.query.cor); }
    cond.push(ctx.query.status ? 'a.status = ?' : "a.status IN ('aberto','em_andamento')"); if (ctx.query.status) args.push(ctx.query.status);
    return ctx.db.prepare(`SELECT a.*, f.nome AS funcionario FROM alertas a LEFT JOIN funcionarios f ON f.id = a.funcionario_id WHERE ${cond.join(' AND ')} ORDER BY a.prioridade, a.atualizado_em DESC LIMIT 500`).all(...args);
  });
  // Escopo dos alertas: gerente só os da própria loja; alertas gerais (sistema, banco de questões) são da administração.
  const lojasAlerta = ctx => { if (ctx.usuario.papel === 'admin') { const s = lojaSel(ctx); return s ? [s, null] : null; } const s = lojaSel(ctx); return s ? [s] : null; };
  r.get('/api/alertas/:id/historico', GES, ctx => { alertas.obterNoEscopo(ctx.db, ctx.params.id, lojasAlerta(ctx)); return ctx.db.prepare('SELECT * FROM alerta_historico WHERE alerta_id = ? ORDER BY id').all(ctx.params.id); });
  r.post('/api/alertas/gerar', GES, ctx => alertas.gerar(ctx.db));
  r.post('/api/alertas/:id/status', GES, ctx => { const res = alertas.alterarStatus(ctx.db, ctx.params.id, ctx.corpo.status, ctx.usuario.id, ctx.corpo.comentario, lojasAlerta(ctx)); log(ctx, 'alerta_status', 'alerta', ctx.params.id, res); return res; });
  r.get('/api/notificacoes', ADM, ctx => { const f = filtro(ctx); return ctx.db.prepare(`SELECT n.*, f.nome FROM notificacoes n JOIN funcionarios f ON f.id = n.funcionario_id WHERE ${f.sql} ORDER BY n.criada_em DESC LIMIT 300`).all(...f.args); });
  r.post('/api/notificacoes/processar', ADM, async ctx => comunicacao.processarFila(ctx.db, ctx.adaptadorMensagens, { horaLocal: ctx.corpo.horaLocal }));

  // ---------- Integrações ----------
  r.get('/api/integracoes/status', GES, () => ({
    easydots: { arquivo: 'disponível (Excel/CSV com modelo próprio)', api: 'aguardando documentação oficial do fornecedor' },
    erpFive: { api: 'aguardando documentação; sem acesso ao banco real' },
    whatsapp: { envio: 'simulador (sem envio real nesta etapa)', apiOficial: 'preparada, bloqueada até credenciais e autorização' },
  }));
  r.get('/api/integracoes/ponto/modelo.:formato', GES, ctx => exportar(ctx, 'modelo_importacao_ponto', integracoes.modeloPonto(), ctx.params.formato));
  r.post('/api/integracoes/ponto/importar', ADM, ctx => { const res = integracoes.importarPonto(ctx.db, integracoes.lerLinhasPonto(lerArquivo(ctx)), { aplicar: ctx.query.aplicar === '1' }); if (!res.previa) log(ctx, 'ponto_importado', 'ponto', res.lote, res.resumo); return res; });
  r.post('/api/integracoes/ponto/mapear', ADM, ctx => { const res = integracoes.mapear(ctx.db, { externoId: ctx.corpo.externo_id, funcionarioId: ctx.corpo.funcionario_id }); log(ctx, 'ponto_mapeado', 'funcionario', ctx.corpo.funcionario_id); return res; });
  r.get('/api/integracoes/ponto/divergencias', GES, ctx => integracoes.divergencias(ctx.db, { inicio: ctx.query.inicio, fim: ctx.query.fim, estabelecimentoId: lojaSel(ctx) || ctx.query.estabelecimento_id || null }));
  r.post('/api/integracoes/escala5x2/importar', ADM, ctx => { const res = cadastro.importarEscala5x2(ctx.db, ctx.bruto.toString('utf8'), { estabelecimentoId: ctx.query.estabelecimento_id, aplicar: ctx.query.aplicar === '1' }); if (!res.previa) log(ctx, 'escala5x2_importada', 'funcionario', null, { linhas: res.linhas }); return res; });

  // ---------- Equipes ----------
  r.get('/api/equipes/sugestao', GES, ctx => equipes.sugerirTimes(ctx.db, lojaSel(ctx) || ctx.query.estabelecimento_id, /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.data || '') ? { data: ctx.query.data } : {}));
  r.post('/api/equipes/aplicar', GES, ctx => {
    const div = ctx.corpo.divisao || {};
    transacao(ctx.db, () => { for (const [id, t] of Object.entries(div)) { escopoFunc(ctx, id); if (!['1', '2', ''].includes(t)) throw erro(400, 'Equipe inválida.'); ctx.db.prepare('UPDATE funcionarios SET time_almoco = ?, atualizado_em = ? WHERE id = ?').run(t, agora(), id); } });
    log(ctx, 'times_aprovados', 'equipes', null, { divisao: div, aprovadoPor: ctx.usuario.nome }); return { ok: true };
  });

  // ---------- Relatórios ----------
  r.get('/api/relatorios/painel', GES, ctx => {
    const f = filtro(ctx), q = (sql, ...a) => ctx.db.prepare(sql).get(...f.args, ...a).n;
    return {
      funcionarios: q(`SELECT COUNT(*) n FROM funcionarios f WHERE f.ativo = 1 AND ${f.sql}`),
      alertas: Object.fromEntries(['vermelho', 'laranja', 'azul', 'verde'].map(c => [c, ctx.db.prepare(`SELECT COUNT(*) n FROM alertas a WHERE a.status IN ('aberto','em_andamento') AND a.cor = ? AND (${filtro(ctx, 'a.estabelecimento_id').sql} OR a.estabelecimento_id IS NULL)`).get(c, ...f.args).n])),
      provasPendentes: q(`SELECT COUNT(*) n FROM provas p JOIN funcionarios f ON f.id = p.funcionario_id WHERE p.status IN ('disponivel','em_andamento') AND ${f.sql}`),
      revisoesPendentes: q(`SELECT COUNT(*) n FROM provas p JOIN funcionarios f ON f.id = p.funcionario_id WHERE p.pendente_revisao = 1 AND ${f.sql}`),
      questoes: Object.fromEntries(ctx.db.prepare('SELECT status, COUNT(*) n FROM questoes GROUP BY status').all().map(x => [x.status, x.n])),
      certificados: q(`SELECT COUNT(*) n FROM certificados c JOIN funcionarios f ON f.id = c.funcionario_id WHERE c.status = 'emitido' AND ${f.sql}`),
      feriasProximas: q(`SELECT COUNT(*) n FROM ferias fe JOIN funcionarios f ON f.id = fe.funcionario_id WHERE fe.status IN ('programada','aprovada') AND fe.inicio BETWEEN date('now','localtime') AND date('now','localtime','+60 days') AND ${f.sql}`),
      // Atividades de desenvolvimento programadas (próximos 30 dias) e agenda resumida.
      treinamentos: q(`SELECT COUNT(*) n FROM agendamentos a JOIN funcionarios f ON f.id = a.funcionario_id WHERE a.status = 'agendado' AND substr(a.inicio, 1, 10) BETWEEN date('now','localtime') AND date('now','localtime','+30 days') AND ${f.sql}`),
      agenda: ctx.db.prepare(`SELECT a.id, a.tipo, a.titulo, a.inicio, a.funcionario_id, f.nome, f.estabelecimento_id FROM agendamentos a JOIN funcionarios f ON f.id = a.funcionario_id WHERE a.status = 'agendado' AND substr(a.inicio, 1, 10) >= date('now','localtime') AND ${f.sql} ORDER BY a.inicio LIMIT 6`).all(...f.args),
    };
  });
  // Relatório de equipe SEM notas individuais (apto a ser compartilhado).
  r.get('/api/relatorios/equipe', GES, ctx => {
    const f = filtro(ctx);
    const funcs = ctx.db.prepare(`SELECT f.* FROM funcionarios f WHERE f.ativo = 1 AND ${f.sql} ${ctx.query.estabelecimento_id ? 'AND f.estabelecimento_id = ?' : ''}`).all(...f.args, ...(ctx.query.estabelecimento_id ? [ctx.query.estabelecimento_id] : []));
    const col = CR.analisarColetivo(funcs, avaliacao.dadosCompetencias(ctx.db));
    return { pessoas: funcs.length, competencias: col.linhas.map(l => ({ competencia: l.competencia, exigidaPor: l.exigidaPor, autonomos: l.qtdAutonomos, abaixoDaMeta: l.abaixo.length, naoAvaliados: l.naoAvaliados.length, dependenciaEspecialista: l.dependenciaEspecialista })), criticas: col.criticas, semCoberturaNoAlmoco: col.semCoberturaNoAlmoco };
  });
  r.get('/api/relatorios/exportar/:tipo', GES, ctx => {
    const formato = ctx.query.formato === 'xlsx' ? 'xlsx' : 'csv', f = filtro(ctx);
    const funcs = ctx.db.prepare(`SELECT f.*, e.nome AS est FROM funcionarios f JOIN estabelecimentos e ON e.id = f.estabelecimento_id WHERE f.ativo = 1 AND ${f.sql} ORDER BY f.nome`).all(...f.args);
    let linhas;
    if (ctx.params.tipo === 'ferias') {
      linhas = [['Funcionário', 'Estabelecimento', 'Período aquisitivo', 'Direito', 'Saldo', 'Fim do concessivo', 'Última data segura', 'Comunicar até', 'Alerta']];
      for (const x of funcs) for (const p of ferias.situacaoFuncionario(ctx.db, x)) linhas.push([x.nome, x.est, `${D.br(p.inicio)} a ${D.br(p.fim)}`, p.direito, p.saldo, D.br(p.fimConcessivo), p.ultimaDataSegura ? D.br(p.ultimaDataSegura.inicio) : '', p.ultimaDataSegura ? D.br(p.ultimaDataSegura.comunicarAte) : '', p.alerta?.texto || '']);
    } else if (ctx.params.tipo === 'equipe') {
      const col = CR.analisarColetivo(funcs, avaliacao.dadosCompetencias(ctx.db));
      linhas = [['Competência', 'Exigida por', 'Autônomos', 'Abaixo da meta', 'Não avaliados', 'Dependência de especialista'], ...col.linhas.map(l => [l.competencia, l.exigidaPor, l.qtdAutonomos, l.abaixo.length, l.naoAvaliados.length, l.dependenciaEspecialista ? 'Sim' : 'Não'])];
    } else if (ctx.params.tipo === 'competencias-individual') {
      if (ctx.usuario.papel !== 'admin') throw erro(403, 'Relatório individual exportável somente pela administração.');
      const dados = avaliacao.dadosCompetencias(ctx.db);
      linhas = [['Funcionário', 'Competência', 'Classificação', 'Meta', 'Nível', 'Situação']];
      for (const x of funcs) for (const i of CR.analisarIndividual(x, dados).itens) linhas.push([x.nome, i.competencia, CR.CLASSIFICACOES[i.classificacao], i.meta, i.nivel ?? 'não avaliado', i.situacao]);
    } else throw erro(404, 'Relatório inexistente.');
    log(ctx, 'relatorio_exportado', 'relatorio', ctx.params.tipo, { formato });
    exportar(ctx, `relatorio_${ctx.params.tipo}_${D.hoje()}`, linhas, formato);
  });

  // ---------- Mundial Evolution ----------
  // Painel administrativo: índices por loja (sem lista de pessoas). Gerente: a própria loja + índice coletivo das demais, se autorizado.
  const semPessoas = res => ({ ...res, P: undefined, participantes: undefined, totalParticipantes: res.participantes.length });
  r.get('/api/evolution/painel', GES, ctx => {
    const escopo = lojasEscopo(ctx), res = evolution.calcular(ctx.db, { temporadaId: ctx.query.temporada_id || null, lojas: escopo });
    const out = semPessoas(res);
    if (ctx.usuario.papel !== 'admin' && escopo) {
      out.comparativo = res.P.gerenteVeComparativo ? evolution.calcular(ctx.db, { temporadaId: ctx.query.temporada_id || null }).lojas.filter(l => !escopo.includes(l.id)).map(l => ER.protegerColetivo(l, res.P)) : [];
    }
    out.temporadas = evolution.temporadas(ctx.db);
    out.missaoMundialHistorico = missaoMundialHistorico(ctx.db);
    // Galeria: contagem agregada por loja (sem nomes) das medalhas da temporada.
    const cont = ctx.db.prepare("SELECT codigo, estabelecimento_id, COUNT(*) n FROM ev_conquistas WHERE tipo = 'medalha' AND temporada_id IS ? GROUP BY codigo, estabelecimento_id").all(res.temporada?.id || null).filter(x => !escopo || escopo.includes(x.estabelecimento_id));
    out.medalhas = ER.MEDALHAS.map(([codigo, nome]) => { const porLoja = cont.filter(x => x.codigo === codigo); return { codigo, nome, porLoja, total: porLoja.reduce((a, x) => a + x.n, 0) }; });
    return out;
  });
  const missaoMundialHistorico = db => db.prepare("SELECT c.codigo, c.desbloqueada_em, t.nome AS temporada FROM ev_conquistas c LEFT JOIN ev_temporadas t ON t.id = c.temporada_id WHERE c.tipo = 'missao_mundial' ORDER BY c.desbloqueada_em DESC").all()
    .map(x => ({ ...x, nome: ER.MISSOES_MUNDIAIS.find(m => m.codigo === x.codigo)?.nome || x.codigo }));
  // Painel coletivo motivacional (tablets/monitores): somente dados coletivos protegidos; acessível a todos os perfis logados.
  r.get('/api/evolution/coletivo', TODOS, ctx => {
    const escopo = ctx.usuario.papel === 'funcionario' ? null : lojasEscopo(ctx);
    const res = evolution.calcular(ctx.db, {});
    const lojas = res.lojas.filter(l => !escopo || escopo.includes(l.id)).map(l => ER.protegerColetivo(l, res.P));
    return { lema: ER.LEMA, temporada: res.temporada && { nome: res.temporada.nome, inicio: res.temporada.inicio, fim: res.temporada.fim }, lojas,
      missaoMundial: res.missaoMundial, missaoMundialHistorico: missaoMundialHistorico(ctx.db), reconhecimentos: res.reconhecimentos.map(x => ({ codigo: x.codigo, nome: x.nome, situacao: x.situacao, vencedores: x.vencedores })) };
  });
  r.get('/api/evolution/meu', FUNC, ctx => evolution.individual(ctx.db, ctx.usuario.funcionario_id));
  r.get('/api/evolution/funcionario/:id', GES, ctx => { escopoFunc(ctx, ctx.params.id); return evolution.individual(ctx.db, ctx.params.id); });
  r.get('/api/evolution/lideranca', GES, ctx => evolution.lideranca(ctx.db, lojasEscopo(ctx)));
  r.get('/api/evolution/parametros', GES, ctx => ({ atual: evolution.parametros(ctx.db), historico: ctx.usuario.papel === 'admin' ? evolution.historicoParametros(ctx.db) : [], indicadores: ER.INDICADORES, rotulosPontos: ER.PONTOS_ROTULO, medalhas: ER.MEDALHAS, missoes: ER.MISSOES }));
  r.put('/api/evolution/parametros', ADM, ctx => { const res = evolution.salvarParametros(ctx.db, ctx.corpo.parametros || {}, { justificativa: ctx.corpo.justificativa, usuarioId: ctx.usuario.id }); log(ctx, 'evolution_parametros', 'evolution', String(res.versao), { justificativa: ctx.corpo.justificativa }); return res; });
  r.get('/api/evolution/temporadas', GES, ctx => evolution.temporadas(ctx.db));
  r.post('/api/evolution/temporadas', ADM, ctx => { const res = evolution.criarTemporada(ctx.db, ctx.corpo); log(ctx, 'temporada_criada', 'temporada', res.id); return res; });
  r.post('/api/evolution/temporadas/:id/encerrar', ADM, ctx => { const res = evolution.encerrarTemporada(ctx.db, ctx.params.id, ctx.usuario.id); log(ctx, 'temporada_encerrada', 'temporada', ctx.params.id); return res; });
  r.get('/api/evolution/elegibilidade', GES, ctx => {
    const P = evolution.parametros(ctx.db), t = evolution.temporada(ctx.db, null);
    const { participantes } = evolution.montarParticipantes(ctx.db, t, lojasEscopo(ctx), P);
    const f = filtro(ctx, 'e.estabelecimento_id');
    return { participantes: participantes.map(p => ({ id: p.id, nome: p.nome, estabelecimento_id: p.estabelecimento_id, funcao: p.funcao, funcoes: p.funcoes, elegivel: p.elegivel, origem: p.origemElegibilidade, situacao: ER.situacaoCompeticao(p, P), participacao: Math.round(100 * p.participacao) })),
      funcoesElegiveis: P.funcoesElegiveis,
      historico: ctx.db.prepare(`SELECT e.*, u.nome AS responsavel, COALESCE(fn.nome, fu.nome) AS alvo FROM ev_elegibilidade e LEFT JOIN usuarios u ON u.id = e.responsavel_id LEFT JOIN funcionarios fn ON fn.id = e.alvo_id LEFT JOIN funcoes fu ON fu.id = e.alvo_id WHERE (${f.sql} OR e.estabelecimento_id IS NULL) ORDER BY e.registrado_em DESC`).all(...f.args) };
  });
  r.post('/api/evolution/elegibilidade', ADM, ctx => { const res = evolution.registrarElegibilidade(ctx.db, ctx.corpo, ctx.usuario.id); log(ctx, 'elegibilidade', ctx.corpo.alvo_tipo, ctx.corpo.alvo_id, { participa: !!ctx.corpo.participa, justificativa: ctx.corpo.justificativa }); return res; });
  r.get('/api/evolution/pontos', GES, ctx => { const f = filtro(ctx, 'p.estabelecimento_id'); return ctx.db.prepare(`SELECT p.*, fn.nome FROM ev_pontos p LEFT JOIN funcionarios fn ON fn.id = p.funcionario_id WHERE ${f.sql} ORDER BY p.data DESC, p.criado_em DESC LIMIT 300`).all(...f.args); });
  r.post('/api/evolution/pontos/:id/estorno', ADM, ctx => { const res = evolution.estornar(ctx.db, ctx.params.id, ctx.corpo.justificativa, ctx.usuario.id); log(ctx, 'pontos_estorno', 'ev_pontos', ctx.params.id, { justificativa: ctx.corpo.justificativa }); return res; });
  r.post('/api/evolution/sincronizar', GES, ctx => { const res = evolution.sincronizarPontos(ctx.db); log(ctx, 'evolution_sincronizar', 'evolution', null, res); return res; });
  r.get('/api/evolution/colaboracoes', GES, ctx => { const f = filtro(ctx, 'm.estabelecimento_id'); return ctx.db.prepare(`SELECT c.*, m.nome AS mentor, a.nome AS aprendiz FROM ev_colaboracoes c JOIN funcionarios m ON m.id = c.mentor_id LEFT JOIN funcionarios a ON a.id = c.aprendiz_id WHERE ${f.sql} ORDER BY c.data DESC LIMIT 200`).all(...f.args); });
  r.post('/api/evolution/colaboracoes', GES, ctx => { escopoFunc(ctx, ctx.corpo.mentor_id); const res = evolution.registrarColaboracao(ctx.db, ctx.corpo, ctx.usuario); log(ctx, 'colaboracao_validada', 'funcionario', ctx.corpo.mentor_id, { tipo: ctx.corpo.tipo }); return res; });
  // Exportação com denominadores, critérios, período, estabelecimento e data de emissão — respeita o seletor e as permissões.
  // ---------- Histórico funcional ----------
  r.get('/api/funcionarios/:id/historico', GES, ctx => { escopoFunc(ctx, ctx.params.id); return require('./modulos/historico').linhaDoTempo(ctx.db, ctx.params.id); });
  r.post('/api/funcionarios/:id/historico', GES, ctx => {
    escopoFunc(ctx, ctx.params.id);
    const H = require('./modulos/historico');
    if (ctx.corpo.tipo === 'transferencia' && ctx.usuario.papel !== 'admin') throw erro(403, 'Somente a administração registra transferências.');
    const res = transacao(ctx.db, () => { H.garantirAdmissao(ctx.db); return H.registrar(ctx.db, ctx.params.id, ctx.corpo, ctx.usuario); });
    log(ctx, 'historico_funcional', 'funcionario', ctx.params.id, { tipo: ctx.corpo.tipo, vigencia: ctx.corpo.vigencia, justificativa: ctx.corpo.justificativa, corrige: ctx.corpo.corrige_id || null });
    return res;
  });
  // ---------- Fechamento mensal, histórico do IEM e Marco Zero ----------
  // Gerente: a própria loja e, se permitido, o índice coletivo das demais (suprimido em equipes pequenas).
  const escopoHistorico = ctx => {
    const escopo = lojasEscopo(ctx);
    if (ctx.usuario.papel === 'admin' || !escopo) return { lojaIds: escopo, coletivas: [] };
    const P = evolution.parametros(ctx.db);
    if (!P.gerenteVeComparativo || ctx.query.comparar !== '1') return { lojaIds: escopo, coletivas: [] };
    const todas = evolution.lojasVisiveis(ctx.db, null).map(l => l.id);
    return { lojaIds: todas, coletivas: todas.filter(id => !escopo.includes(id)) };
  };
  r.get('/api/evolution/historico', GES, ctx => evolution.historico(ctx.db, { ...escopoHistorico(ctx), agregacao: String(ctx.query.agregacao || 'mensal') }));
  r.get('/api/evolution/marco-zero', GES, ctx => evolution.marcoZero(ctx.db, { lojaIds: lojasEscopo(ctx) }));
  r.get('/api/evolution/fechamentos', GES, ctx => evolution.fechamentos(ctx.db, lojasEscopo(ctx)).map(m => ({ ...m, resultado: ctx.usuario.papel === 'admin' ? m.resultado : undefined })));
  r.post('/api/evolution/fechamentos', ADM, ctx => {
    const res = ctx.corpo.mes ? evolution.fecharMes(ctx.db, ctx.corpo.mes, { origem: 'manual', usuarioId: ctx.usuario.id, observacao: ctx.corpo.observacao || null }) : evolution.fecharPendentes(ctx.db, { origem: 'manual', usuarioId: ctx.usuario.id });
    log(ctx, 'iem_fechamento', 'evolution', ctx.corpo.mes || 'pendentes', res); return res;
  });
  r.post('/api/evolution/fechamentos/:id/conferir', ADM, ctx => { const res = evolution.conferirMes(ctx.db, ctx.params.id, ctx.usuario.id, ctx.corpo.observacao); log(ctx, 'iem_conferencia', 'ev_iem_mensal', ctx.params.id, { observacao: ctx.corpo.observacao || null }); return res; });
  r.get('/api/evolution/exportar', GES, ctx => {
    const res = evolution.calcular(ctx.db, { lojas: lojasEscopo(ctx) }), formato = ctx.query.formato === 'xlsx' ? 'xlsx' : 'csv';
    const linhas = [['Emitido em', D.br(D.hoje()), 'Período', `${D.br(res.periodo.inicio)} a ${D.br(res.periodo.referencia)}`, 'Parâmetros', `v${res.parametros.versao}${res.parametros.provisorio ? ' (provisórios)' : ''}`],
      ['Estabelecimento', 'Indicador', 'Peso', 'Média', 'Participantes com dado', 'Denominador', 'Cobertura %', 'Pendentes', 'Não aplicável', 'Contribuição']];
    for (const l of res.lojas) {
      for (const i of Object.values(l.idx.indicadores)) linhas.push([l.nome, i.nome, i.peso, i.media ?? 'sem dado', i.n, i.base, i.cobertura ?? '', i.pendentes, i.naoAplicavel, i.contribuicao ?? '']);
      linhas.push([l.nome, 'IEM', 100, l.idx.iem ?? 'sem dado', l.idx.elegiveis, l.idx.participantes, l.idx.coberturaMedia, '', '', `${l.idx.status} • confiabilidade ${l.idx.confiabilidade}`]);
    }
    log(ctx, 'relatorio_exportado', 'relatorio', 'evolution', { formato, estab: lojaSel(ctx) });
    exportar(ctx, `relatorio_evolution_${D.hoje()}`, linhas, formato);
  });

  // ---------- Sistema ----------
  r.get('/api/auditoria', ADM, ctx => ctx.db.prepare('SELECT a.*, u.nome AS usuario FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id ORDER BY a.id DESC LIMIT 500').all());
  // Backup INTEGRAL (banco + arquivos, manifesto com hashes, cifrado) e restauração validada — ver src/modulos/backup.js.
  const BK = require('./modulos/backup');
  const semDisco = ctx => { if (!ctx.dirDados) throw erro(409, 'Backup indisponível com banco em memória.'); };
  r.get('/api/sistema/backups', ADM, ctx => {
    semDisco(ctx); let chave = null;
    try { const k = BK.obterChave({ dirDados: ctx.dirDados, criar: false }); chave = { impressao: k.impressao, origem: k.origem }; } catch { chave = null; }
    return { lista: BK.listar(ctx.dirDados, ctx.ambiente), politica: BK.politica(ctx.db), ultimo: obterConfig(ctx.db, 'backup_ultimo', null), falha: obterConfig(ctx.db, 'backup_falha', null), chave, ambiente: ctx.ambiente, esquema: BK.esquemaAtual() };
  });
  r.post('/api/sistema/backup', ADM, ctx => {
    semDisco(ctx); const x = BK.criar(ctx.db, { dirDados: ctx.dirDados, motivo: 'manual', ambiente: ctx.ambiente });
    log(ctx, 'backup', 'sistema', null, { arquivo: x.arquivo, entradas: x.entradas, avisos: x.avisos.length }); return x;
  });
  r.put('/api/sistema/backup/politica', ADM, ctx => {
    const p = { ...BK.politica(ctx.db), ...ctx.corpo }; p.manterDias = p.manterDias === '' || p.manterDias == null ? null : Number(p.manterDias); p.manterMinimo = Number(p.manterMinimo);
    BK.validarPolitica(p); gravarConfig(ctx.db, 'backup', { automatico: p.automatico, manterDias: p.manterDias, manterMinimo: p.manterMinimo });
    log(ctx, 'backup_politica', 'config', 'backup', p); return BK.politica(ctx.db);
  });
  r.post('/api/sistema/backups/:nome/validar', ADM, ctx => {
    semDisco(ctx); const k = BK.obterChave({ dirDados: ctx.dirDados, criar: false });
    const v = BK.validar(fs.readFileSync(BK.caminhoBackup(ctx.dirDados, ctx.params.nome)), { chave: k.chave, ambiente: ctx.ambiente });
    log(ctx, 'backup_validado', 'sistema', null, { arquivo: ctx.params.nome, ok: v.ok }); return v;
  });
  // Teste de recuperação: restaura numa pasta temporária isolada, confere e apaga a cópia (a base em uso não é tocada).
  r.post('/api/sistema/backups/:nome/testar', ADM, ctx => {
    semDisco(ctx); const k = BK.obterChave({ dirDados: ctx.dirDados, criar: false });
    const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pm_teste_restauracao_'));
    try { const x = BK.restaurarIsolado(fs.readFileSync(BK.caminhoBackup(ctx.dirDados, ctx.params.nome)), path.join(tmp, 'base'), { chave: k.chave });
      log(ctx, 'backup_teste_restauracao', 'sistema', null, { arquivo: ctx.params.nome, ok: true }); return { ok: true, avisos: x.avisos, resumo: x.resumo, integridade: Object.values(x.integridade)[0] }; }
    finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
  r.post('/api/sistema/backups/:nome/restaurar', ADM, ctx => {
    semDisco(ctx);
    if (ctx.corpo.confirmacao !== 'RESTAURAR') throw erro(400, 'Digite RESTAURAR para confirmar. A base atual será substituída (um backup preventivo é feito antes).');
    if (!ctx.restaurarBase) throw erro(409, 'Restauração indisponível neste modo.');
    const quem = { usuario: ctx.usuario?.login, ip: ctx.ip };
    let x;
    try { x = ctx.restaurarBase(ctx.params.nome); }
    catch (e) { if (e.dbAnterior) auth.registrar(e.dbAnterior, ctx, 'restauracao_falhou', 'sistema', null, { arquivo: ctx.params.nome, erro: e.message, preventivo: e.preventivo }); throw e; }
    // Registra na base restaurada (a sessão anterior pode não existir nela: será preciso entrar de novo).
    auth.registrar(x.db, { ...ctx, usuario: null }, 'restauracao', 'sistema', null, { arquivo: ctx.params.nome, preventivo: x.preventivo, por: quem });
    return { ok: true, preventivo: x.preventivo, resumo: x.resumo, avisos: x.avisos, mensagem: 'Base restaurada. Entre novamente.' };
  });
  return r;
}

module.exports = { criarRotas };
