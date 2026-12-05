'use strict';
// Ambiente de DEMONSTRAÇÃO com funcionários FICTÍCIOS. Nenhum dado real.
const { agora, novoId, gravarConfig } = require('../src/db');
const D = require('../src/util/datas');
const { carregarBase } = require('./base');
const auth = require('../src/auth');
const cadastro = require('../src/modulos/cadastro');
const ferias = require('../src/modulos/ferias');
const avaliacao = require('../src/modulos/avaliacao');
const certificados = require('../src/modulos/certificados');
const alertas = require('../src/modulos/alertas');

const SENHAS_DEMO = { admin: 'demo-admin-2026', gerente1: 'demo-gerente-2026', avaliador: 'demo-avaliador-2026', carla: 'demo-func-2026', hugo: 'demo-func-2026' };

function popular(db, { hoje = D.hoje() } = {}) {
  const b = carregarBase(db, { aprovarDemo: true });
  gravarConfig(db, 'comunicacao', { linkBase: 'http://localhost:8080' });
  const anos = (n, extraDias = 0) => D.somarDias(D.somarMeses(hoje, -12 * n), extraDias);
  // [nome, loja, função, admissão, time, mentor, novato, responde pela loja]
  const pessoas = [
    ['Ana Demo', 'loja1', 'Gerente', anos(9), '1', 1, 0, 1], ['Bruno Demo', 'loja1', 'Sub Gerente', anos(6), '2', 1, 0, 1],
    ['Carla Demo', 'loja1', 'Vendedor', anos(2, 40), '1', 0, 0, 0], ['Diego Demo', 'loja1', 'Vendedor', anos(4), '1', 1, 0, 0],
    ['Elisa Demo', 'loja1', 'Vendedor', anos(2, 150), '2', 0, 0, 0], ['Fábio Demo', 'loja1', 'Vendedor', anos(3), '2', 1, 0, 0],
    ['Gabi Demo', 'loja1', 'Vendedor', anos(5), '1', 0, 0, 0], ['Hugo Demo', 'loja1', 'Vendedor', D.somarDias(hoje, -21), '2', 0, 1, 0],
    ['Íris Demo', 'loja1', 'Vendedor', D.somarDias(hoje, -60), '1', 0, 1, 0], ['Joana Demo', 'loja1', 'Caixa', anos(2, -12), '', 0, 0, 0],
    ['Kleber Demo', 'loja1', 'Ótico', anos(10), '', 1, 0, 0], ['Lia Demo', 'loja1', 'Escritório', anos(7), '', 0, 0, 0],
    ['Marcos Demo', 'loja2', 'Gerente', anos(8), '1', 1, 0, 1], ['Nina Demo', 'loja2', 'Vendedor', anos(3), '1', 0, 0, 0],
    ['Otávio Demo', 'loja2', 'Vendedor', anos(1, -100), '2', 0, 0, 0], ['Priscila Demo', 'loja2', 'Vendedor', anos(4), '2', 1, 0, 0],
  ];
  const ids = {};
  for (const [nome, loja, funcao, admissao, time, mentor, novato, responde] of pessoas) {
    const f = cadastro.salvarFuncionario(db, { nome, estabelecimento_id: b[loja], funcao_id: b.funcoes[funcao], admissao, time_almoco: time, jornada_entrada: '08:00', jornada_saida: '18:00', jornada_intervalo_min: 96,
      habilitado_mentoria: mentor, necessita_acompanhamento: novato, habilitado_responder_loja: responde, nivel_carreira: novato ? 'junior' : '', whatsapp_optin: nome === 'Carla Demo' ? 1 : 0, telefone: nome === 'Carla Demo' ? '5543900000000' : null });
    ids[nome.split(' ')[0]] = f.id;
    // Férias de períodos antigos já gozadas (exceto quem deve mostrar alerta de prazo).
    const periodos = ferias.sincronizarPeriodos(db, f.id, hoje).filter(p => p.fim < hoje);
    const exibirAlerta = ['Carla', 'Elisa', 'Joana'].includes(nome.split(' ')[0]);
    for (const p of exibirAlerta ? periodos.slice(0, -1) : periodos) {
      const inicio = D.somarDias(p.fim, 60 + (D.diaSemana(D.somarDias(p.fim, 60)) === 1 ? 0 : (8 - D.diaSemana(D.somarDias(p.fim, 60))) % 7));
      if (inicio >= hoje) continue;
      db.prepare("INSERT INTO ferias (id, funcionario_id, periodo_id, inicio, dias, status, criado_em, atualizado_em) VALUES (?,?,?,?,30,'gozada',?,?)").run(novoId(), f.id, p.id, inicio, agora(), agora());
    }
  }
  // Níveis demonstrados (fictícios) com evidência, e algumas competências deliberadamente não avaliadas.
  const comps = Object.entries(b.comp);
  const nivelPara = { Ana: 4, Bruno: 4, Diego: 4, Fábio: 3, Gabi: 3, Carla: 3, Elisa: 2, Kleber: 4, Marcos: 4, Priscila: 4, Nina: 3, Otávio: 2, Joana: 3, Lia: 3 };
  for (const [nome, base] of Object.entries(nivelPara)) comps.forEach(([cod, cid], i) => {
    if ((nome === 'Elisa' && i > 6) || (nome === 'Otávio' && i % 3 === 0)) return; // não avaliadas: não viram zero
    const nivel = Math.max(1, Math.min(5, base + ((i * 7 + nome.length) % 9 === 0 ? -1 : (i * 5 + nome.length) % 4 === 0 ? 1 : 0)));
    db.prepare("INSERT INTO niveis_demonstrados (id, funcionario_id, competencia_id, estado, nivel, autonomo, fonte, evidencia, registrado_em) VALUES (?,?,?,'avaliado',?,?,'gerencia',?,?)")
      .run(novoId(), ids[nome], cid, nivel, nivel >= 3 ? 1 : 0, 'Observação fictícia de demonstração.', agora());
  });
  // Usuários de demonstração.
  const est1 = b.loja1;
  const adminId = auth.criarUsuario(db, { login: 'admin', nome: 'Administração (demo)', senha: SENHAS_DEMO.admin, papel: 'admin' });
  auth.criarUsuario(db, { login: 'gerente1', nome: 'Ana Demo — Gerente', senha: SENHAS_DEMO.gerente1, papel: 'gerente', estabelecimentoId: est1, funcionarioId: ids.Ana });
  auth.criarUsuario(db, { login: 'avaliador', nome: 'Kleber Demo — Avaliador', senha: SENHAS_DEMO.avaliador, papel: 'avaliador', estabelecimentoId: est1, funcionarioId: ids.Kleber });
  auth.criarUsuario(db, { login: 'carla', nome: 'Carla Demo', senha: SENHAS_DEMO.carla, papel: 'funcionario', funcionarioId: ids.Carla });
  auth.criarUsuario(db, { login: 'hugo', nome: 'Hugo Demo', senha: SENHAS_DEMO.hugo, papel: 'funcionario', funcionarioId: ids.Hugo });
  // Uma prova diagnóstica já realizada (Diego) e uma disponível (Carla), com plano, agenda e certificado.
  const p1 = avaliacao.criarProva(db, { funcionarioId: ids.Diego, modulo: 'atendimento', tipo: 'diagnostica' });
  const it = avaliacao.iniciarProva(db, p1.id, ids.Diego).itens;
  const itensReais = JSON.parse(db.prepare('SELECT itens FROM provas WHERE id = ?').get(p1.id).itens);
  it.forEach((x, i) => avaliacao.salvarResposta(db, p1.id, ids.Diego, i, i % 4 === 3 ? (x.tipo === 'vf' ? !itensReais[i].gabarito : (itensReais[i].gabarito + 1) % x.alternativas.length) : itensReais[i].gabarito));
  avaliacao.finalizarProva(db, p1.id, ids.Diego);
  avaliacao.criarProva(db, { funcionarioId: ids.Carla, modulo: 'atendimento', tipo: 'diagnostica' });
  certificados.emitir(db, { funcionarioId: ids.Diego, titulo: 'Excelência no Atendimento — Módulo 1 (demonstração)', categoria: 'atendimento', natureza: 'conclusao', cargaHoraria: 4, concluidoEm: hoje, usuarioId: adminId, aprovadoPor: adminId });
  db.prepare("INSERT INTO ausencias (id, funcionario_id, tipo, inicio, fim, observacao, criado_em) VALUES (?,?,?,?,?,?,?)").run(novoId(), ids.Fábio, 'treinamento', D.somarDias(hoje, 10), D.somarDias(hoje, 10), 'Treinamento externo fictício', agora());
  alertas.gerar(db, hoje);
  return { ids, senhas: SENHAS_DEMO };
}

module.exports = { popular, SENHAS_DEMO };
