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
const evolution = require('../src/modulos/evolution');
const H = require('../src/modulos/historico');

const SENHAS_DEMO = { admin: 'demo-admin-2026', gerente1: 'demo-gerente-2026', avaliador: 'demo-avaliador-2026', carla: 'demo-func-2026', hugo: 'demo-func-2026' };

function popular(db, { hoje = D.hoje() } = {}) {
  const b = carregarBase(db, { aprovarDemo: true });
  gravarConfig(db, 'ambiente_base', 'demonstracao'); // marcador: esta base nunca pode ser aberta como produção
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
    ['Priscila Demo', 'loja2', 'Vendedor', anos(4), '2', 1, 0, 0],
    ['Rita Demo', 'loja2', 'Caixa', anos(3, 20), '', 0, 0, 0], ['Sara Demo', 'loja2', 'Ourives', anos(6), '', 0, 0, 0],
    ['Otávio Demo', 'loja1', 'Vendedor', anos(1, -100), '2', 0, 0, 0],
    ['Tales Demo', 'loja2', 'Vendedor', anos(2), '1', 0, 0, 0], ['Ulisses Demo', 'loja1', 'Vendedor', anos(3), '2', 0, 0, 0],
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
  const nivelPara = { Ana: 4, Bruno: 4, Diego: 4, Fábio: 3, Gabi: 3, Carla: 3, Elisa: 2, Kleber: 4, Marcos: 4, Priscila: 4, Nina: 3, Otávio: 2, Joana: 3, Lia: 3, Rita: 3, Sara: 3 };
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
  popularAgenda(db, { hoje, est1, est2: db.prepare('SELECT id FROM estabelecimentos WHERE id <> ? ORDER BY nome LIMIT 1').get(est1).id, adminId });
  popularTreinamentos(db, { hoje, est1, adminId });
  alertas.gerar(db, hoje);
  popularEvolution(db, { hoje, ids, b, adminId, provaDiego: p1.id });
  return { ids, senhas: SENHAS_DEMO };
}

// BETA 0.5 (fictício): backup da Escala 5×2 GERADO a partir da equipe fictícia da Loja 1 (sem dados reais), horários de almoço
// provisórios na Loja 2 (inclui um calendário especial) e atividades da Agenda Inteligente.
function popularAgenda(db, { hoje, est1, est2, adminId }) {
  const ESC = require('../src/modulos/escala_integracao'), H = require('../src/modulos/horarios'), AG = require('../src/modulos/agenda');
  const loja1 = db.prepare('SELECT f.*, fu.nome AS funcao FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1 ORDER BY f.nome').all(est1);
  const seg0 = D.somarDias(hoje, -((D.diaSemana(hoje) + 6) % 7) - 7);
  const pessoas = loja1.slice(0, -1); // a última pessoa fica fora da escala (exemplo de cadastro sem correspondência)
  const employees = pessoas.map((f, k) => ({ id: `demo-esc-${k + 1}`, name: f.nome, role: f.funcao || 'Vendedor', team: f.time_almoco || '', in: '09:00', out: '18:00', break: 60, store: 'Local',
    vacations: k === 2 ? [{ start: D.somarDias(hoje, 40), end: D.somarDias(hoje, 49) }] : [], absences: [] }));
  employees.push({ id: 'demo-esc-99', name: 'Pessoa Temporária Demo', role: 'Vendedor', team: '1', in: '09:00', out: '18:00', break: 60, store: 'Local', vacations: [], absences: [] });
  const weeks = {};
  for (let w = 0; w < 5; w++) {
    const seg = D.somarDias(seg0, 7 * w), rows = {};
    employees.forEach((e, k) => { rows[e.id] = Array.from({ length: 7 }, (_, i) => i === 6 || i === (k + w) % 6 ? 'F' : 'T'); });
    weeks[`Local|${seg}`] = { week: seg, rows, status: w === 4 ? 'revisar' : 'planejada', savedAt: `${seg}T12:00:00.000Z` };
  }
  const backup = JSON.stringify({ employees, roles: [], configs: { Local: { teams: { enabled: true, lunch: { '1': '11:00-12:00', '2': '12:00-13:00' } } } }, weeks, specialDays: { [D.somarDias(hoje, 12)]: 'Feriado local fictício' } });
  const prev = ESC.analisar(db, backup, { estabelecimentoId: est1 });
  ESC.aplicar(db, backup, { estabelecimentoId: est1, usuarioId: adminId, vinculos: Object.fromEntries(prev.pessoas.filter(p => p.situacao === 'sugerido').map(p => [p.idEscala, p.funcionario_id])) });
  const mes = hoje.slice(0, 8) + '01', u = { id: adminId };
  H.salvar(db, { estabelecimento_id: est2, equipe: '1', inicio: '11:00', fim: '12:00', vigencia_inicio: mes, observacao: 'Fictício (demonstração) — aguarda validação' }, u);
  H.salvar(db, { estabelecimento_id: est2, equipe: '2', inicio: '12:00', fim: '13:00', vigencia_inicio: mes, observacao: 'Fictício (demonstração) — aguarda validação' }, u);
  H.salvar(db, { estabelecimento_id: est2, equipe: '1', data_especial: D.somarDias(hoje, 10), inicio: '11:30', fim: '12:30', vigencia_inicio: mes, observacao: 'Calendário especial fictício' }, u);
  const l2 = db.prepare('SELECT f.id, fu.gerencia FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1 ORDER BY f.nome').all(est2);
  const ger = l2.find(x => x.gerencia), outros = l2.filter(x => !x.gerencia);
  const tenta = c => { try { AG.criar(db, { id: adminId, papel: 'admin' }, c); } catch { /* sem horário na base fictícia */ } };
  if (ger && outros.length >= 2) {
    tenta({ tipo: 'feedback', titulo: 'Feedback individual (demonstração)', participantes: [outros[0].id], responsavel_id: ger.id, duracao_min: 20, a_partir_de: D.somarDias(hoje, 1) });
    tenta({ tipo: 'mentoria', titulo: 'Mentoria de vendas (demonstração)', participantes: [outros[1].id], responsavel_id: ger.id, duracao_min: 30, a_partir_de: D.somarDias(hoje, 3) });
  }
  const sem = loja1.filter(f => !db.prepare('SELECT 1 FROM funcionario_funcoes WHERE funcionario_id = ?').get(f.id)).slice(4, 6);
  if (sem.length === 2) tenta({ tipo: 'integracao', titulo: 'Integração de novos colaboradores (demonstração)', participantes: [sem[0].id], responsavel_id: sem[1].id, duracao_min: 45, a_partir_de: D.somarDias(hoje, 2) });
}

// Mundial Evolution: temporadas trimestrais, Marco Zero, reavaliações, avaliações práticas, planos e colaborações — tudo FICTÍCIO.
// Lojas de tamanhos e composições diferentes (Loja 1: 10 elegíveis + integração + funções fora da competição; Loja 2: 5 elegíveis + ourives).
// Central de treinamentos (fictício): um realizado com resultado medido e um programado dentro da jornada.
function popularTreinamentos(db, { hoje, est1, adminId }) {
  const T = require('../src/modulos/treinamentos');
  const pessoas = db.prepare("SELECT f.id FROM funcionarios f JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1 AND fu.gerencia = 0 ORDER BY f.nome").all(est1).map(x => x.id);
  const comp = db.prepare('SELECT id, nome FROM competencias WHERE ativo = 1 ORDER BY nome LIMIT 1').get();
  if (pessoas.length < 4 || !comp) return;
  const dia = D.somarDias(hoje, -20), id = novoId(), quando = `${dia}T15:00:00.000Z`;
  db.prepare(`INSERT INTO treinamentos (id, estabelecimento_id, competencia_id, titulo, modalidade, formato, confirmacao, prioridade, duracao_min, inicio, fim, status, evidencia, reavaliar_em, criado_por, criado_em, registrado_por, registrado_em)
    VALUES (?,?,?,?,?,'dupla','confirmada',?,?,?,?,?,?,?,?,?,?,?)`).run(id, est1, comp.id, `Treinamento em dupla: ${comp.nome} (demonstração)`, 'dupla', 'moderada', 45, `${dia}T10:00`, `${dia}T10:45`, 'realizado',
    'Lista de presença fictícia e prática supervisionada.', D.somarDias(dia, 14), adminId, quando, adminId, quando);
  for (const fid of pessoas.slice(0, 2)) {
    db.prepare('INSERT INTO treinamento_participantes (treinamento_id, funcionario_id, presenca, nivel_antes) VALUES (?,?,?,?)').run(id, fid, 'presente', 2);
    db.prepare("INSERT INTO niveis_demonstrados (id, funcionario_id, competencia_id, estado, nivel, autonomo, fonte, avaliador_id, evidencia, registrado_em) VALUES (?,?,?,'avaliado',?,?,'gerencia',?,?,?)")
      .run(novoId(), fid, comp.id, fid === pessoas[0] ? 3 : 2, fid === pessoas[0] ? 1 : 0, adminId, 'Reavaliação fictícia após treinamento.', `${D.somarDias(dia, 15)}T12:00:00.000Z`);
  }
  try { T.programar(db, { id: adminId }, { titulo: 'Treinamento em dupla: abordagem ao cliente (demonstração)', modalidade: 'dupla', prioridade: 'critica', participantes: pessoas.slice(2, 4), duracao_min: 30, a_partir_de: D.somarDias(hoje, 2) }); } catch { /* sem horário comum na base fictícia */ }
}

function popularEvolution(db, { hoje, ids, b, adminId, provaDiego }) {
  const tri = Math.floor((Number(hoje.slice(5, 7)) - 1) / 3), iniT = `${hoje.slice(0, 4)}-${String(tri * 3 + 1).padStart(2, '0')}-01`;
  const fimT = D.somarDias(D.somarMeses(iniT, 3), -1), iniAnt = D.somarMeses(iniT, -3), fimAnt = D.somarDias(iniT, -1);
  const nomeT = i => `Temporada T${Math.floor((Number(i.slice(5, 7)) - 1) / 3) + 1}/${i.slice(0, 4)}`;
  const tAnt = evolution.criarTemporada(db, { nome: nomeT(iniAnt), inicio: iniAnt, fim: fimAnt }).id;
  evolution.criarTemporada(db, { nome: nomeT(iniT), inicio: iniT, fim: fimT });
  const ontem = D.somarDias(hoje, -1), dentro = k => { const d = D.somarDias(iniT, k); return d < hoje ? d : ontem; }, antes = k => D.somarDias(iniAnt, k);
  const ts = d => `${d}T14:00:00.000Z`;
  // Bruno acumula a função de Caixa (conta uma única vez no índice).
  db.prepare('INSERT INTO funcionario_funcoes (funcionario_id, funcao_id) VALUES (?,?)').run(ids.Bruno, b.funcoes.Caixa);
  const prova = (fid, modulo, tipo, acerto, data, planoOrigemId = null) => {
    const pr = avaliacao.criarProva(db, { funcionarioId: fid, modulo, tipo, planoOrigemId });
    const it = avaliacao.iniciarProva(db, pr.id, fid).itens, reais = JSON.parse(db.prepare('SELECT itens FROM provas WHERE id = ?').get(pr.id).itens);
    it.forEach((x, i) => { const g = reais[i].gabarito, certo = (i * 37 + fid.charCodeAt(0)) % 100 < acerto; avaliacao.salvarResposta(db, pr.id, fid, i, certo ? g : (x.tipo === 'vf' ? !g : (g + 1) % x.alternativas.length)); });
    avaliacao.finalizarProva(db, pr.id, fid);
    db.prepare('UPDATE provas SET criada_em = ?, disponivel_em = ?, iniciada_em = ?, finalizada_em = ? WHERE id = ?').run(ts(data), data, ts(data), ts(data), pr.id);
    return pr.id;
  };
  const pratica = (fid, pct, data) => {
    const atende = Math.floor(pct / 10), parcial = pct % 10 >= 5 ? 1 : 0;
    const itens = Array.from({ length: 10 }, (_, i) => ({ criterio: `Critério ${i + 1}`, resultado: i < atende ? 'atende' : i < atende + parcial ? 'parcial' : 'nao_atende', evidencia: i < atende ? '' : 'Observação fictícia de demonstração.' }));
    db.prepare("INSERT INTO avaliacoes_observadas (id, funcionario_id, tipo, avaliador_id, itens, observacoes, ciclo, status, criada_em, concluida_em) VALUES (?,?,'pratica',?,?,?,?,'concluida',?,?)")
      .run(novoId(), fid, adminId, JSON.stringify(itens), 'Avaliação fictícia de demonstração.', data.slice(0, 7), ts(data), ts(data));
  };
  // [nome, prática atual, Marco Zero atendimento, reavaliação, cultura, plano]  (null = não realizado → "pendente", nunca zero)
  const perfis = [
    ['Ana', 92, 80, 90, 88, 'prazo'], ['Bruno', 85, 70, 85, 75, 'prazo'], ['Carla', 70, null, null, null, null], ['Diego', 88, 'existente', 86, 80, 'prazo'],
    ['Elisa', 60, 45, null, null, 'atraso'], ['Fábio', 78, 60, 74, 70, 'prazo'], ['Gabi', 82, 72, 80, 82, null], ['Íris', 65, 55, null, null, null], ['Joana', 80, 65, 76, 72, 'prazo'],
    ['Kleber', 90, null, null, 85, null],
    ['Marcos', 94, 82, 93, 90, 'prazo'], ['Nina', 84, 65, 82, 85, 'prazo'], ['Otávio', 72, 48, 70, 60, 'prazo'], ['Priscila', 90, 88, 92, 86, 'prazo'], ['Rita', 86, 70, 84, 80, null],
  ];
  perfis.forEach(([nome, prat, marco, reav, cult, plano], i) => {
    const fid = ids[nome];
    if (prat != null) { pratica(fid, Math.max(40, prat - 8), antes(40 + i)); pratica(fid, prat, dentro(15 + i)); }
    let diag = null;
    if (marco === 'existente') { diag = provaDiego; db.prepare('UPDATE provas SET criada_em = ?, disponivel_em = ?, iniciada_em = ?, finalizada_em = ? WHERE id = ?').run(ts(antes(30)), antes(30), ts(antes(30)), ts(antes(30)), diag); }
    else if (marco != null) diag = prova(fid, 'atendimento', 'diagnostica', marco, antes(30 + i));
    if (diag) {
      const pl = db.prepare("SELECT id FROM planos WHERE prova_id = ?").get(diag);
      if (pl && plano) db.prepare('UPDATE planos SET reavaliar_em = ? WHERE id = ?').run(dentro(plano === 'prazo' ? 40 : 20), pl.id);
      if (reav != null) prova(fid, 'atendimento', 'direcionada', reav, dentro(30 + (i % 5)), pl?.id || null);
    }
    if (cult != null) prova(fid, 'cultura', 'diagnostica', cult, dentro(10 + i));
  });
  // Colaborações validadas (mentorias), inclusive entre lojas — evidência do indicador de colaboração e da Missão Mundial.
  const colab = (tipo, m, a, k, desc) => evolution.registrarColaboracao(db, { tipo, mentor_id: ids[m], aprendiz_id: a ? ids[a] : null, data: dentro(k), descricao: desc }, { id: adminId });
  colab('mentoria', 'Ana', 'Hugo', 5, 'Mentoria de integração: etapas do método de atendimento (fictícia).');
  colab('mentoria', 'Diego', 'Elisa', 12, 'Acompanhamento em atendimento consultivo (fictícia).');
  colab('mentoria', 'Priscila', 'Otávio', 9, 'Mentoria em pós-venda (fictícia).');
  colab('mentoria', 'Marcos', 'Carla', 18, 'Mentoria entre lojas: negociação (fictícia).');
  colab('mentoria', 'Ana', 'Nina', 21, 'Mentoria entre lojas: organização da loja (fictícia).');
  colab('compartilhamento', 'Kleber', null, 7, 'Treinamento rápido sobre lentes para a equipe (fictício).');
  colab('treinamento_ministrado', 'Nina', null, 14, 'Treinamento sobre a história da empresa (fictício).');
  // Histórico funcional (fictício): transferência no meio da temporada anterior, mudança de função, progressão, desligamento e readmissão.
  const adm = { id: adminId, papel: 'admin' };
  H.registrar(db, ids.Otávio, { tipo: 'transferencia', vigencia: antes(50), estabelecimento_id: b.loja2, justificativa: 'Transferência fictícia para reforço da equipe da Loja 2.' }, adm, hoje);
  H.registrar(db, ids.Joana, { tipo: 'funcao', vigencia: antes(10), funcao_id: b.funcoes.Vendedor, justificativa: 'Mudança fictícia de função (Caixa → Vendedor).' }, adm, hoje);
  H.registrar(db, ids.Joana, { tipo: 'funcao', vigencia: antes(25), funcao_id: b.funcoes.Caixa, justificativa: 'Retorno fictício à função de Caixa.' }, adm, hoje);
  H.registrar(db, ids.Gabi, { tipo: 'carreira', vigencia: dentro(3), nivel_carreira: 'pleno', justificativa: 'Progressão fictícia aprovada pela administração.' }, adm, hoje);
  // Tales: participou da temporada anterior e foi desligado perto do fim dela — o resultado do período em que foi elegível é preservado.
  pratica(ids.Tales, 76, antes(20)); prova(ids.Tales, 'atendimento', 'diagnostica', 58, antes(25)); prova(ids.Tales, 'cultura', 'diagnostica', 74, antes(35));
  H.registrar(db, ids.Tales, { tipo: 'desligamento', vigencia: antes(80), justificativa: 'Desligamento fictício (pedido de demissão).' }, adm, hoje);
  // Ulisses: desligado há um ano e readmitido recentemente (volta em integração: fora do índice até completar o prazo).
  H.registrar(db, ids.Ulisses, { tipo: 'desligamento', vigencia: anosAtras(hoje, 1), justificativa: 'Desligamento fictício.' }, adm, hoje);
  H.registrar(db, ids.Ulisses, { tipo: 'readmissao', vigencia: D.somarDias(hoje, -20), estabelecimento_id: b.loja1, funcao_id: b.funcoes.Vendedor, justificativa: 'Readmissão fictícia.' }, adm, hoje);
  evolution.sincronizarPontos(db, hoje);
  evolution.encerrarTemporada(db, tAnt, adminId);
  popularHistoricoIem(db, { hoje, b, adminId });
}
const anosAtras = (hoje, n) => D.somarMeses(hoje, -12 * n);

// Fechamentos mensais: meses com avaliações são calculados de verdade (origem "demonstracao"); os 12 meses anteriores são SIMULADOS
// (marcados como simulados, metodologia "IEM-0.2") apenas para demonstrar gráficos anuais, comparação de períodos equivalentes e o
// marcador de mudança de metodologia. Fora da demonstração nada é simulado e meses sem dados ficam vazios.
function popularHistoricoIem(db, { hoje, b, adminId }) {
  const P = evolution.parametros(db);
  const primeiroReal = evolution.fecharPendentes(db, { origem: 'demonstracao', hoje }).meses[0];
  if (!primeiroReal) return;
  const ins = db.prepare(`INSERT INTO ev_iem_mensal (id, estabelecimento_id, mes, inicio, fim, iem, status, confiabilidade, elegiveis, participantes, avaliacoes, cobertura, pesos_disponiveis, resultado,
    parametros_versao, metodologia, origem, fechado_em, fechado_por, observacao) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'IEM-0.2', 'demonstracao', ?, NULL, 'Mês simulado para demonstração')`);
  const series = { [b.loja1]: [35, 36.2, 37.5, 37, 38.8, 39.5, 39.1, 40.6, 41.4, 42, 43.1, 43.8], [b.loja2]: [40, 41.2, 42.5, 43.4, 45, null, 46.1, 47.5, 48.6, 49.2, 50.4, 51.3] };
  for (let i = 12; i >= 1; i--) {
    const mes = D.somarMeses(primeiroReal + '-01', -i).slice(0, 7), ini = mes + '-01', fim = D.somarDias(D.somarMeses(ini, 1), -1);
    for (const [loja, vals] of Object.entries(series)) {
      const v = vals[12 - i], el = loja === b.loja1 ? 9 : 5;
      ins.run(novoId(), loja, mes, ini, fim, v, v == null ? 'sem_dados' : 'nao_classificavel', v == null ? null : 'média', el, el + (loja === b.loja1 ? 3 : 1), v == null ? 0 : el * 2, v == null ? null : 72, v == null ? 0 : 100,
        JSON.stringify({ simulado: true, iem: v, status: v == null ? 'sem_dados' : 'nao_classificavel' }), P.versao, agora());
    }
  }
  // Uma conferência administrativa registrada (fictícia).
  const m = db.prepare("SELECT id FROM ev_iem_mensal WHERE mes = ? ORDER BY estabelecimento_id LIMIT 1").get(primeiroReal);
  if (m) evolution.conferirMes(db, m.id, adminId, 'Conferência fictícia: denominadores e cobertura verificados.');
}

// BETA 0.6 (somente DEMONSTRAÇÃO, dados fictícios): aprova a trilha de Atendimento organizada a partir da biblioteca de demonstração,
// para ilustrar a experiência do funcionário. Na base real, nada é aprovado automaticamente.
function prepararAcademiaDemo(db) {
  const { obterConfig, gravarConfig } = require('../src/db');
  if (obterConfig(db, 'acad_demo_v1', null)) return;
  const AE = require('../src/modulos/academia_estrutura');
  const esc = db.prepare("SELECT id FROM acad_escolas WHERE codigo = 'atendimento'").get();
  const revisor = { nome: 'Demonstração (dados fictícios)', papel: 'admin' };
  const vend = db.prepare("SELECT id FROM funcoes WHERE nome = 'Vendedor'").get();
  const nos = db.prepare("SELECT * FROM acad_nos WHERE escola_id = ? AND origem = 'migracao' AND nivel IN ('trilha', 'curso', 'modulo', 'aula') ORDER BY CASE nivel WHEN 'trilha' THEN 0 WHEN 'curso' THEN 1 WHEN 'modulo' THEN 2 ELSE 3 END").all(esc.id);
  for (const n of nos) {
    if (n.nivel === 'aula' && !db.prepare("SELECT 1 FROM acad_materiais m JOIN conteudos c ON c.id = m.ref_id AND m.tipo = 'conteudo' WHERE m.no_id = ? AND c.status = 'aprovado'").get(n.id)) continue;
    if (n.nivel === 'curso' && vend) AE.editarNo(db, n.id, { obrigatoria_para: [vend.id], objetivos: 'Aplicar as etapas do método de atendimento (conteúdo de demonstração).' }, revisor);
    AE.mudarStatus(db, n.id, 'revisao', revisor); AE.mudarStatus(db, n.id, 'aprovado', revisor);
  }
  // Progresso fictício da Carla: primeira aula estudada.
  const carla = db.prepare("SELECT funcionario_id FROM usuarios WHERE login = 'carla'").get();
  const primeira = db.prepare("SELECT n.id FROM acad_nos n WHERE n.escola_id = ? AND n.nivel = 'aula' AND n.status = 'aprovado' ORDER BY n.ordem LIMIT 1").get(esc.id);
  if (carla && primeira) AE.registrarProgresso(db, carla.funcionario_id, primeira.id, 'concluida');
  gravarConfig(db, 'acad_demo_v1', { em: new Date().toISOString() });
}

// Metodologia de Autoconhecimento (somente DEMONSTRAÇÃO, dados fictícios): aprova o instrumento como "Demonstração" e monta cenários
// completos — percepção alinhada, confiança acima do desempenho, potencial pouco reconhecido, desempenho elevado com reautoavaliação
// e medalha, e um caso misto (diferenças positivas e negativas). A unidade de conteúdo continua em RASCUNHO (aprovação pedagógica).
function prepararAutoconhecimentoDemo(db) {
  const { obterConfig, gravarConfig, json: J } = require('../src/db');
  if (obterConfig(db, 'auto_demo_v1', null)) return;
  const AC = require('../src/modulos/autoconhecimento'), AR = require('../src/modulos/autoconhecimento_regras');
  const base = require('../conteudo'), hoje = D.hoje(), ts = d => `${d}T14:00:00.000Z`;
  const instr = db.prepare("SELECT * FROM auto_instrumentos WHERE status = 'rascunho' ORDER BY versao LIMIT 1").get();
  if (!instr) return;
  AC.aprovarInstrumento(db, instr.id, { papel: 'admin', nome: 'Demonstração (dados fictícios)' });
  const itensInstr = J(instr.itens, []);
  const adminId = db.prepare("SELECT id FROM usuarios WHERE login = 'admin'").get().id;
  const gerente = db.prepare("SELECT id FROM usuarios WHERE login = 'gerente1'").get().id;
  const idDe = n => db.prepare('SELECT id FROM funcionarios WHERE nome = ?').get(n + ' Demo')?.id;
  const P = AC.parametros(db), lv = x => x == null ? 3 : Math.max(1, Math.min(5, Math.round(x / 25) + 1));
  const ck = base.checklistAtendimento.itens, { idDe: compDe } = AC.codigos(db);
  const observar = (fid, tipo, data, nivelPorComp) => {
    const itens = ck.map((it, i) => {
      const p = nivelPorComp(it.competencia), x = ((i * 37 + fid.charCodeAt(1)) % 100) / 100;
      const resultado = x < p ? 'atende' : x < p + 0.15 ? 'parcial' : 'nao_atende';
      return { id: it.id, texto: it.tema, competencia_id: compDe[it.competencia], resultado, evidencia: resultado === 'atende' ? '' : 'Observação fictícia de demonstração.' };
    });
    db.prepare("INSERT INTO avaliacoes_observadas (id, funcionario_id, tipo, avaliador_id, itens, observacoes, ciclo, status, criada_em, concluida_em) VALUES (?,?,?,?,?,?,?,'concluida',?,?)")
      .run(novoId(), fid, tipo, tipo === 'gerencia' ? gerente : adminId, JSON.stringify(itens), 'Avaliação fictícia de demonstração (autoconhecimento).', data.slice(0, 4), ts(data), ts(data));
  };
  const autoav = (fid, tipo, data, respostaPara) => {
    const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(fid), comps = AC.aplicaveis(db, f), cods = new Set(comps.map(c => c.codigo));
    const resp = {}; for (const it of itensInstr.filter(i => cods.has(i.competencia))) resp[it.id] = respostaPara(it);
    db.prepare("INSERT INTO auto_avaliacoes (id, funcionario_id, instrumento_id, tipo, estabelecimento_id, funcao_id, competencias, respostas, status, antes_marco_zero, iniciada_em, enviada_em) VALUES (?,?,?,?,?,?,?,?,'enviada',?,?,?)")
      .run(novoId(), fid, instr.id, tipo, f.estabelecimento_id, f.funcao_id, JSON.stringify(comps.map(c => c.id)), JSON.stringify(resp), tipo === 'inicial' ? 1 : 0, ts(data), ts(data));
  };
  const icpPorCod = (fid, de, ate, primeiras) => {
    const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(fid), ev = AC.evidencias(db, fid, { de, ate, primeiras }), r = {};
    for (const c of AC.aplicaveis(db, f)) r[c.codigo] = AR.icp(ev.get(c.id) || {}, AR.pesosPara(P, { competenciaId: c.id, funcaoId: f.funcao_id, codigo: c.codigo }).pesos, P).valor;
    return r;
  };
  const feedback = (fid, data, ciente) => {
    const e = AC.espelho(db, fid, { visao: 'lideranca', hoje: data });
    const l = e.linhas.filter(x => x.diferenca != null).sort((a, b) => Math.abs(b.diferenca) - Math.abs(a.diferenca))[0] || e.linhas[0];
    const prazo = D.somarDias(data, 20), fb = AR.feedback(l, { P, prazo, proximaAvaliacao: e.proximaAvaliacao, evidencias: l.evidencias });
    const id = novoId(), ag = novoId();
    db.prepare("INSERT INTO agendamentos (id, funcionario_id, tipo, titulo, inicio, fim, status, referencia, motivo, criado_em) VALUES (?,?,'acompanhamento',?,?,?,?,?,?,?)")
      .run(ag, fid, `Acompanhamento do feedback — ${l.competencia}`, `${prazo}T09:00`, `${prazo}T09:30`, prazo < hoje ? 'realizado' : 'agendado', 'feedback:' + id, prazo < hoje ? 'Acompanhamento fictício realizado: prática revisada com a gerência.' : null, ts(data));
    db.prepare('INSERT INTO auto_feedbacks (id, funcionario_id, autor_id, competencia_id, tipo, partes, acoes, dados, prazo, proxima_avaliacao, metodologia_versao, agendamento_id, registrado_em, ciencia_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, fid, gerente, l.competencia_id, fb.tipo, JSON.stringify(fb.partes), JSON.stringify(AR.recomendacoes([l])[0]?.acoes || []), JSON.stringify({ linha: { auto: l.auto?.valor ?? null, icp: l.icp?.valor ?? null, diferenca: l.diferenca }, icpMedio: e.icpMedio }),
        prazo, e.proximaAvaliacao, P.versao, ag, ts(data), ciente ? ts(D.somarDias(data, 1)) : null);
  };
  const reflexao = (fid, data, momento, ref, pergunta, resposta) => db.prepare('INSERT INTO auto_reflexoes (id, funcionario_id, momento, referencia, pergunta, resposta, registrado_em) VALUES (?,?,?,?,?,?,?)').run(novoId(), fid, momento, ref, pergunta, resposta, ts(data));
  const antesDe = d => d && d < hoje ? d : null;
  // [nome, prática, liderança, perfil] — perfil: alinhada | acima | abaixo | misto | elevado
  const cenarios = [['Bruno', 0.85, 0.85, 'elevado'], ['Diego', 0.75, 0.7, 'alinhada'], ['Fábio', 0.45, 0.5, 'acima'], ['Gabi', 0.85, 0.8, 'abaixo'], ['Joana', 0.65, 0.6, 'alinhada'], ['Otávio', null, null, 'misto']];
  for (const [nome, pp, pl, perfil] of cenarios) {
    const fid = idDe(nome); if (!fid) continue;
    const diag = db.prepare("SELECT substr(MIN(finalizada_em), 1, 10) d FROM provas WHERE funcionario_id = ? AND tipo = 'diagnostica' AND status = 'finalizada'").get(fid).d;
    if (!diag) continue;
    const dIni = D.somarDias(diag, -3), dObs = D.somarDias(diag, 5);
    const nivel = perfil === 'misto' ? (c => ['AP01', 'AP02', 'AP03', 'AP04', 'AP05'].includes(c) ? 0.92 : 0.25) : (() => pp);
    observar(fid, 'pratica', dObs, nivel); observar(fid, 'gerencia', D.somarDias(dObs, 1), perfil === 'misto' ? nivel : () => pl);
    const ic = icpPorCod(fid, dIni, hoje, true);
    const ajuste = { alinhada: 0, elevado: 0, acima: 2, abaixo: -2, misto: null }[perfil];
    autoav(fid, 'inicial', dIni, it => {
      if (perfil === 'abaixo' && it.competencia === 'AP08') return 'sem_oportunidade';
      if (it.dimensao === 'confianca') return perfil === 'acima' ? 5 : perfil === 'abaixo' ? 2 : 3;
      return ajuste == null ? 3 : Math.max(1, Math.min(5, lv(ic[it.competencia]) + ajuste));
    });
    if (perfil === 'acima' || perfil === 'abaixo') feedback(fid, D.somarDias(dObs, 3), perfil === 'abaixo');
    if (perfil === 'elevado') {
      const dFb = D.somarDias(dObs, 3); feedback(fid, dFb, true);
      reflexao(fid, D.somarDias(dFb, 2), 'apos_feedback', 'demo-fb', 'O que descobriu durante o estudo?', 'Percebi que faço perguntas abertas, mas nem sempre confirmo o entendimento com o cliente (reflexão fictícia).');
      reflexao(fid, D.somarDias(dFb, 9), 'apos_pratica', 'demo-pratica', 'O que já consegue aplicar com maior segurança?', 'Resumo a necessidade do cliente antes de mostrar opções (reflexão fictícia).');
      const reav = db.prepare("SELECT substr(MIN(finalizada_em), 1, 10) d FROM provas WHERE funcionario_id = ? AND tipo <> 'diagnostica' AND status = 'finalizada'").get(fid).d;
      const dRe = antesDe(reav && D.somarDias(reav, -2));
      if (dRe && dRe > D.somarDias(dFb, 10)) {
        const icAtual = icpPorCod(fid, null, dRe, false);
        autoav(fid, 'reautoavaliacao', dRe, it => it.dimensao === 'confianca' ? 4 : Math.max(1, lv(icAtual[it.competencia]) - (it.competencia === 'AP04' ? 1 : 0)));
        const dPos = antesDe(D.somarDias(reav, 2)) || D.somarDias(hoje, -1);
        observar(fid, 'gerencia', D.somarDias(reav, 1) < hoje ? D.somarDias(reav, 1) : D.somarDias(hoje, -1), () => 0.92);
        observar(fid, 'pratica', dPos, () => 0.95);
      }
    }
  }
  gravarConfig(db, 'auto_demo_v1', { em: new Date().toISOString() });
}

module.exports = { popular, prepararAcademiaDemo, prepararAutoconhecimentoDemo, SENHAS_DEMO };
