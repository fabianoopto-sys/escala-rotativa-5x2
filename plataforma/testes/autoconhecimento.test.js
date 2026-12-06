'use strict';
// Metodologia Mundial de Autoconhecimento — ICP, IAP, autoavaliação imutável antes do Marco Zero, independência das avaliações,
// equivalência, reautoavaliação, feedback educativo, planos adaptativos, histórico, painel sem ranking, medalha, permissões e privacidade.
// Somente dados fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir, agora, novoId } = require('../src/db');
const { iniciar } = require('../servidor');
const demo = require('../seed/demo');
const AE = require('../src/modulos/academia_estrutura');
const AC = require('../src/modulos/autoconhecimento');
const AR = require('../src/modulos/autoconhecimento_regras');
const avaliacao = require('../src/modulos/avaliacao');

const P = AR.mesclar({});
const comp = (v, n = 1) => ({ valor: v, n, data: '2026-01-01' });
function baseDemo({ aprovar = true } = {}) {
  const db = abrir(':memory:'); demo.popular(db); AE.garantirEstrutura(db); AC.garantirInstrumento(db); AC.garantirUnidade(db);
  if (aprovar) demo.prepararAutoconhecimentoDemo(db);
  return db;
}
const fid = (db, n) => db.prepare('SELECT id FROM funcionarios WHERE nome = ?').get(n + ' Demo').id;
const respostasTodas = (db, id, v = 3) => Object.fromEntries(AC.questionario(db, id).competencias.flatMap(c => c.itens.map(i => [i.id, v])));

// ---------- Regras puras ----------
test('ICP: pesos 30/35/20/15; parcial, inconclusivo e não avaliado (ausente nunca vira zero); modalidade com peso 0 não se aplica', () => {
  const todos = AR.icp({ teorico: comp(80), pratica: comp(60), situacional: comp(70), lideranca: comp(90) }, P.pesos, P);
  assert.equal(todos.estado, 'completo'); assert.equal(todos.valor, AR.r1((80 * 30 + 60 * 35 + 70 * 20 + 90 * 15) / 100));
  const semPratica = AR.icp({ teorico: comp(80), situacional: comp(70), lideranca: comp(90) }, P.pesos, P);
  assert.equal(semPratica.estado, 'parcial'); assert.deepEqual(semPratica.faltaObrigatoria, ['pratica']);
  assert.equal(semPratica.valor, AR.r1((80 * 30 + 70 * 20 + 90 * 15) / 65), 'renormaliza só pelos pesos disponíveis');
  const so = AR.icp({ lideranca: comp(90) }, P.pesos, P);
  assert.equal(so.estado, 'inconclusivo'); assert.equal(so.cobertura, 15);
  const nada = AR.icp({}, P.pesos, P);
  assert.equal(nada.valor, null); assert.equal(nada.estado, 'nao_avaliado');
  const factual = AR.icp({ teorico: comp(70), situacional: comp(90) }, { teorico: 70, situacional: 30, pratica: 0, lideranca: 0 }, P);
  assert.equal(factual.estado, 'completo', 'metodologia específica: prática e liderança não aplicáveis'); assert.equal(factual.valor, 76);
});

test('pesos configuráveis por competência > função > padrão; validação exige soma 100', () => {
  const Q = AR.mesclar({ pesosPorFuncao: { f1: { teorico: 50, pratica: 50, situacional: 0, lideranca: 0 } }, pesosPorCompetencia: { c1: { teorico: 10, pratica: 70, situacional: 10, lideranca: 10 } } });
  assert.equal(AR.pesosPara(Q, { competenciaId: 'c1', funcaoId: 'f1' }).origem, 'competencia');
  assert.equal(AR.pesosPara(Q, { competenciaId: 'c2', funcaoId: 'f1' }).origem, 'funcao');
  assert.equal(AR.pesosPara(Q, { competenciaId: 'c2', funcaoId: 'f2' }).origem, 'padrao');
  assert.equal(AR.pesosPara(P, { codigo: 'CU01' }).origem, 'metodologia_especifica');
  assert.ok(AR.validarParametros({ pesos: { teorico: 30, pratica: 30, situacional: 20, lideranca: 15 } }).some(e => /somar 100/.test(e)));
  assert.deepEqual(AR.validarParametros({}), []);
  assert.ok(AR.validarParametros({ limites: { proximo: 25, prioridade: 20 } }).length);
});

test('IAP: exemplo 95 × 65 → +30 e IAP 70; diferenças positivas e negativas não se anulam; agregação coletiva absoluta e protegida', () => {
  const l = AR.linha({ competencia: 'X', competenciaId: 'x', auto: { valor: 95 }, icp: { valor: 65, estado: 'completo', evidencias: 3 }, metaNivel: 4, P });
  assert.equal(l.diferenca, 30); assert.equal(l.iap, 70); assert.equal(l.faixa, 'prioridade'); assert.equal(l.tipo, 'acima');
  const mk = (id, a, i) => AR.linha({ competencia: id, competenciaId: id, auto: { valor: a }, icp: { valor: i, estado: 'completo', evidencias: 3 }, metaNivel: 3, P });
  const misto = [mk('a', 80, 60), mk('b', 40, 60), mk('c', 70, 70)];
  const iap = AR.iapIndividual(misto, P);
  assert.equal(iap.valor, AR.r1(100 - (20 + 20 + 0) / 3), 'média das diferenças ABSOLUTAS'); assert.notEqual(iap.valor, 100);
  assert.equal(iap.conclusivo, true);
  assert.equal(AR.iapIndividual(misto.slice(0, 2), P).conclusivo, false, 'poucas competências → não conclusivo');
  const pessoas = Array.from({ length: 5 }, (_, k) => ({ linhas: [mk('a', k % 2 ? 80 : 40, 60)] }));
  const g = AR.agregarGrupo(pessoas, P);
  assert.equal(g.competencias[0].diferencaMediaAbs, 20, '+20 e −20 não se anulam no coletivo'); assert.equal(g.iapGrupo, 80);
  const peq = AR.agregarGrupo(pessoas.slice(0, 4), P);
  assert.equal(peq.protegido, true); assert.equal(peq.competencias[0].protegido, true); assert.equal(peq.competencias[0].diferencaMediaAbs, undefined);
});

test('interpretação: ≤10 próxima, 11–19 reflexão, ≥20 prioridade; direção acima/abaixo; limites por competência', () => {
  assert.deepEqual(AR.classificar(10, P.limites), { faixa: 'proxima', tipo: 'alinhada' });
  assert.deepEqual(AR.classificar(-11, P.limites), { faixa: 'reflexao', tipo: 'abaixo' });
  assert.deepEqual(AR.classificar(19.9, P.limites), { faixa: 'reflexao', tipo: 'acima' });
  assert.deepEqual(AR.classificar(20, P.limites), { faixa: 'prioridade', tipo: 'acima' });
  const Q = AR.mesclar({ limitesPorCompetencia: { k: { proximo: 5 } } });
  assert.equal(AR.linha({ competencia: 'K', competenciaId: 'k', auto: { valor: 68 }, icp: { valor: 60, estado: 'completo', evidencias: 2 }, P: Q }).faixa, 'reflexao');
  const pot = AR.linha({ competencia: 'K', competenciaId: 'z', auto: { valor: 30 }, icp: { valor: 80, estado: 'completo', evidencias: 2 }, metaNivel: 4, P });
  assert.equal(pot.destaque, 'potencial');
});

test('equivalência: só itens comparáveis formam a autopercepção; confiança é à parte; "sem oportunidade" não vira zero; ICP inconclusivo não é comparado', () => {
  const itens = [{ id: 'f', competencia: 'A', dimensao: 'frequencia', comparavel: true }, { id: 'd', competencia: 'A', dimensao: 'dominio', comparavel: true }, { id: 'c', competencia: 'A', dimensao: 'confianca', comparavel: false }];
  const a = AR.autopercepcao(itens, { f: 5, d: 3, c: 1 }, 'A');
  assert.equal(a.valor, 75); assert.equal(a.porDimensao.confianca, 0); assert.equal(a.comparaveis, 2);
  const s = AR.autopercepcao(itens, { f: 'sem_oportunidade', d: 'sem_oportunidade', c: 4 }, 'A');
  assert.equal(s.valor, null, 'sem oportunidade nunca vira zero'); assert.equal(s.semOportunidade, 2);
  const l = AR.linha({ competencia: 'A', competenciaId: 'a', auto: { valor: 90 }, icp: { valor: 40, estado: 'inconclusivo' }, P });
  assert.equal(l.diferenca, null); assert.equal(l.tipo, 'insuficiente');
});

test('feedback determinístico em 8 partes para os três perfis; modelos editáveis; sem esconder resultado abaixo da meta', () => {
  const mk = (a, i) => AR.linha({ competencia: 'Escuta', competenciaId: 'e', auto: { valor: a, porDimensao: { frequencia: a } }, icp: { valor: i, estado: 'completo', evidencias: 3 }, metaNivel: 4, P });
  const acima = AR.feedback(mk(95, 50), { P, prazo: '2026-12-31', evidencias: ['Aplicação prática: 50/100'] });
  assert.equal(Object.keys(acima.partes).length, 8);
  assert.match(acima.partes.significado, /confiança nesta competência/); assert.match(acima.partes.demonstrado, /faltam 25 pontos/);
  assert.match(acima.partes.prazo, /31\/12\/2026/);
  assert.match(AR.feedback(mk(30, 85), { P }).partes.significado, /superior à sua percepção inicial/);
  assert.match(AR.feedback(mk(70, 72), { P }).partes.significado, /próxima dos resultados/);
  const Q = AR.mesclar({ modelos: { alinhada: 'Texto institucional editado.' } });
  assert.equal(AR.feedback(mk(70, 72), { P: Q }).partes.significado, 'Texto institucional editado.');
  const ins = AR.feedback(AR.linha({ competencia: 'X', competenciaId: 'x', auto: null, icp: { valor: null, estado: 'nao_avaliado' }, P }), { P });
  assert.match(ins.partes.diferenca, /Não é possível/);
  for (const t of Object.values(acima.partes)) assert.doesNotMatch(t, /arrog|insegur|desonest|preguiç/i, 'sem linguagem acusatória ou diagnóstica');
});

test('planos adaptativos por direção; mentoria nunca concluída pela nota; evolução: queda da autopercepção após aprender não é regressão', () => {
  const mk = (a, i) => AR.linha({ competencia: 'K', competenciaId: 'k', auto: { valor: a }, icp: { valor: i, estado: 'completo', evidencias: 3 }, metaNivel: 3, P });
  const [acima] = AR.recomendacoes([mk(95, 50)]), [abaixo] = AR.recomendacoes([mk(30, 90)]);
  assert.ok(acima.acoes.some(a => /Revisão direcionada/.test(a))); assert.ok(acima.acoes.some(a => /Reavaliação/.test(a)));
  assert.ok(abaixo.acoes.some(a => /Consolidação/.test(a))); assert.match(abaixo.observacao, /validação de autonomia e aprovação gerencial/);
  const ev = AR.evolucaoAlinhamento(mk(95, 60), mk(75, 72));
  assert.equal(ev.situacao, 'reduziu'); assert.match(ev.nota, /não é regressão/);
});

test('medalha AUTOCONHECIMENTO: exige participação, reflexões, feedback, plano, prática e evolução — nunca só "diferença pequena"; fora do IEM', () => {
  const tudo = { inicial: true, reflexoes: 2, feedbackCiente: true, planoCumprido: true, praticaAposFeedback: true, icpInicial: 60, icpAtual: 70 };
  const m = AR.medalha(tudo, P);
  assert.equal(m.conquistada, true); assert.equal(m.foraDoIem, true); assert.equal(m.nome, 'AUTOCONHECIMENTO — CONHECER-SE PARA EVOLUIR');
  assert.equal(AR.medalha({ ...tudo, reflexoes: 1 }, P).conquistada, false);
  assert.equal(AR.medalha({ ...tudo, icpInicial: 80, icpAtual: 78 }, P).conquistada, true, 'manutenção da excelência (desempenho elevado desde o início)');
  assert.equal(AR.medalha({ ...tudo, icpInicial: 60, icpAtual: 62 }, P).conquistada, false);
  assert.ok(!AR.medalha(tudo, P).criterios.some(c => /diferença/i.test(c.rotulo)), 'critério nunca é a diferença entre autoavaliação e nota');
});

// ---------- Banco ----------
test('instrumento em rascunho: nada é exigido nem aplicado; só a administração aprova', () => {
  const db = baseDemo({ aprovar: false }), carla = fid(db, 'Carla');
  assert.equal(AC.questionario(db, carla).ativo, false);
  assert.throws(() => AC.salvarAutoavaliacao(db, carla, {}, { enviar: true }), e => e.status === 409);
  const prova = db.prepare("SELECT id FROM provas WHERE funcionario_id = ? AND status = 'disponivel'").get(carla);
  const inst = db.prepare('SELECT id FROM auto_instrumentos').get().id;
  assert.throws(() => AC.aprovarInstrumento(db, inst, { papel: 'gerente' }), e => e.status === 403);
  assert.doesNotThrow(() => avaliacao.iniciarProva(db, prova.id, carla), 'sem instrumento aprovado não há trava');
});

test('autoavaliação inicial antes do Marco Zero: trava a diagnóstica; registro versionado, imutável e sem alteração retroativa', () => {
  const db = baseDemo(), carla = fid(db, 'Carla');
  const prova = db.prepare("SELECT id FROM provas WHERE funcionario_id = ? AND status = 'disponivel'").get(carla);
  assert.throws(() => avaliacao.iniciarProva(db, prova.id, carla), e => e.status === 409 && /autoavaliação inicial/.test(e.message));
  const resp = respostasTodas(db, carla);
  assert.throws(() => AC.salvarAutoavaliacao(db, carla, Object.fromEntries(Object.entries(resp).slice(1)), { enviar: true }), e => e.status === 422, 'incompleta não é enviada');
  AC.salvarAutoavaliacao(db, carla, { [Object.keys(resp)[0]]: 5 }, { enviar: false });
  const r = AC.salvarAutoavaliacao(db, carla, resp, { enviar: true });
  assert.equal(r.tipo, 'inicial'); assert.equal(r.antesMarcoZero, true);
  const row = db.prepare("SELECT * FROM auto_avaliacoes WHERE funcionario_id = ? AND status = 'enviada'").get(carla);
  assert.ok(row.enviada_em && row.instrumento_id);
  assert.throws(() => db.prepare("UPDATE auto_avaliacoes SET respostas = '{}' WHERE id = ?").run(row.id), /imutável/);
  assert.throws(() => db.prepare('DELETE FROM auto_avaliacoes WHERE id = ?').run(row.id), /não pode ser excluída/);
  assert.throws(() => AC.salvarAutoavaliacao(db, carla, resp, { enviar: true }), e => e.status === 409, 'sem nova autoavaliação fora da janela de reautoavaliação');
  assert.doesNotThrow(() => avaliacao.iniciarProva(db, prova.id, carla));
  assert.equal(db.prepare('SELECT respostas FROM auto_avaliacoes WHERE id = ?').get(row.id).respostas, JSON.stringify(resp), 'respostas originais preservadas');
});

test('competências não aplicáveis à função não aparecem e não são aceitas', () => {
  const db = baseDemo(), carla = fid(db, 'Carla');
  const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(carla);
  const c = AC.aplicaveis(db, f).find(x => x.codigo === 'AP08');
  db.prepare("INSERT INTO requisitos_individuais (funcionario_id, competencia_id, classificacao) VALUES (?,?,'nao_aplicavel')").run(carla, c.id);
  const q = AC.questionario(db, carla);
  assert.ok(!q.competencias.some(x => x.codigo === 'AP08'));
  assert.throws(() => AC.salvarAutoavaliacao(db, carla, { 'AP08-F1': 3 }, { enviar: false }), e => e.status === 400);
});

test('independência: a liderança só vê a autoavaliação após concluir a sua observação; a autoavaliação nunca altera o ICP', () => {
  const db = baseDemo(), carla = fid(db, 'Carla');
  const antes = AC.espelho(db, carla, { visao: 'lideranca' });
  AC.salvarAutoavaliacao(db, carla, respostasTodas(db, carla, 5), { enviar: true });
  const l = AC.espelho(db, carla, { visao: 'lideranca' });
  assert.equal(l.autoavaliacaoVisivel, false); assert.ok(l.linhas.every(x => x.auto == null)); assert.equal(l.iap, null);
  assert.throws(() => AC.previaFeedback(db, carla, l.linhas[0].competencia_id), e => e.status === 409);
  assert.equal(AC.espelho(db, carla, { visao: 'funcionario' }).autoavaliacaoVisivel, true, 'o próprio funcionário vê suas respostas');
  assert.deepEqual(l.linhas.map(x => x.icp.valor), antes.linhas.map(x => x.icp.valor), 'autoavaliação extrema não muda a competência demonstrada');
  const ger = db.prepare("SELECT id FROM usuarios WHERE login = 'gerente1'").get().id, ap03 = AC.codigos(db).idDe.AP03;
  db.prepare("INSERT INTO avaliacoes_observadas (id, funcionario_id, tipo, avaliador_id, itens, ciclo, status, criada_em, concluida_em) VALUES (?,?,'gerencia',?,?,'2026','concluida',?,?)")
    .run(novoId(), carla, ger, JSON.stringify([{ id: 'escuta', competencia_id: ap03, resultado: 'atende' }]), agora(), new Date(Date.now() + 1000).toISOString());
  assert.equal(AC.espelho(db, carla, { visao: 'lideranca' }).autoavaliacaoVisivel, true);
});

test('cenários demonstrativos: alinhada, confiança acima, potencial pouco reconhecido, desempenho elevado (medalha) e caso misto', () => {
  const db = baseDemo(), e = n => AC.espelho(db, fid(db, n), { visao: 'lideranca' });
  const contar = (x, t) => x.linhas.filter(l => l.tipo === t).length;
  const fabio = e('Fábio'), gabi = e('Gabi'), diego = e('Diego'), bruno = e('Bruno'), otavio = e('Otávio');
  assert.ok(contar(fabio, 'acima') > contar(fabio, 'abaixo'), 'autopercepção superior ao desempenho');
  assert.ok(contar(gabi, 'abaixo') > contar(gabi, 'acima'), 'desempenho superior à autopercepção'); assert.ok(gabi.destaques.potencial.length);
  assert.ok(diego.iap.valor > fabio.iap.valor && diego.iap.valor > gabi.iap.valor, 'percepção alinhada tem IAP maior');
  assert.ok(bruno.icpInicial >= 75, 'inicia com desempenho elevado'); assert.equal(bruno.medalha.conquistada, true);
  assert.equal(gabi.medalha.conquistada, false);
  const sinal = otavio.linhas.filter(l => l.diferenca != null).map(l => l.diferenca);
  assert.ok(sinal.some(d => d > 0) && sinal.some(d => d < 0), 'caso misto tem diferenças nos dois sentidos');
  assert.ok(100 - AR.media(sinal.map(Math.abs)) < 100 - Math.abs(AR.media(sinal)), 'agregação absoluta não esconde as diferenças');
  assert.equal(gabi.linhas.find(l => l.competencia.startsWith('Relacionamento')).tipo, 'insuficiente', '"sem oportunidade" não é comparado');
});

test('reautoavaliação antes da reavaliação: resultado novo retido, trava a prova, preserva a inicial e compara a evolução', () => {
  const db = baseDemo(), diego = fid(db, 'Diego');
  const ini = db.prepare("SELECT * FROM auto_avaliacoes WHERE funcionario_id = ? AND tipo = 'inicial'").get(diego);
  const pr = avaliacao.criarProva(db, { funcionarioId: diego, modulo: 'atendimento', tipo: 'direcionada' });
  const sit = AC.situacao(db, diego);
  assert.equal(sit.reauto.pendente, true); assert.equal(sit.podeResponder, true);
  assert.equal(AC.espelho(db, diego, { visao: 'funcionario' }).situacao.resultadosRetidos, true);
  assert.throws(() => avaliacao.iniciarProva(db, pr.id, diego), e => e.status === 409 && /reautoavaliação/.test(e.message));
  const r = AC.salvarAutoavaliacao(db, diego, respostasTodas(db, diego, 4), { enviar: true });
  assert.equal(r.tipo, 'reautoavaliacao');
  assert.doesNotThrow(() => avaliacao.iniciarProva(db, pr.id, diego));
  assert.deepEqual(db.prepare('SELECT * FROM auto_avaliacoes WHERE id = ?').get(ini.id), ini, 'autoavaliação inicial intacta');
  const e = AC.espelho(db, diego, { visao: 'funcionario' });
  assert.equal(e.situacao.total, 2); assert.equal(e.situacao.resultadosRetidos, false);
  assert.ok(e.evolucao.some(v => v.situacao !== 'sem_comparacao'), 'compara inicial × atual');
});

test('feedback educativo: prévia com dados registrados, texto editável, registro imutável com acompanhamento agendado e ciência única', () => {
  const db = baseDemo(), fabio = fid(db, 'Fábio'), ger = db.prepare("SELECT * FROM usuarios WHERE login = 'gerente1'").get();
  const linha = AC.espelho(db, fabio, { visao: 'lideranca' }).linhas.find(l => l.tipo === 'acima');
  const pv = AC.previaFeedback(db, fabio, linha.competencia_id);
  assert.equal(pv.tipo, 'acima'); assert.match(pv.partes.declarou, /Autopercepção/); assert.ok(pv.partes.evidencias.length > 10);
  const r = AC.registrarFeedback(db, fabio, ger, { competencia_id: linha.competencia_id, partes: { significado: 'Texto revisado pela liderança, com respeito e objetividade.' } });
  const fb = db.prepare('SELECT * FROM auto_feedbacks WHERE id = ?').get(r.id);
  assert.match(fb.partes, /Texto revisado/);
  assert.equal(db.prepare('SELECT tipo FROM agendamentos WHERE id = ?').get(r.agendamento_id).tipo, 'acompanhamento');
  assert.throws(() => db.prepare("UPDATE auto_feedbacks SET partes = '{}' WHERE id = ?").run(r.id), /imutável/);
  const c1 = AC.cienciaFeedback(db, fabio, r.id), c2 = AC.cienciaFeedback(db, fabio, r.id);
  assert.ok(c1.ciencia_em); assert.equal(c2.ciencia_em, c1.ciencia_em);
  assert.throws(() => AC.registrarAcompanhamento(db, fabio, r.id, 'curto'), e => e.status === 422);
  assert.equal(AC.registrarAcompanhamento(db, fabio, r.id, 'Revisamos juntos três atendimentos (fictício).').status, 'realizado');
  assert.throws(() => AC.registrarFeedback(db, fabio, ger, { competencia_id: linha.competencia_id, prazo: '2000-01-01' }), e => e.status === 422);
});

test('reflexões curtas, opcionais e imutáveis; sem duplicar o mesmo momento', () => {
  const db = baseDemo(), carla = fid(db, 'Carla');
  assert.throws(() => AC.registrarReflexao(db, carla, { momento: 'x', pergunta: 'P', resposta: 'abc' }), e => e.status === 400);
  assert.throws(() => AC.registrarReflexao(db, carla, { momento: 'apos_conteudo', pergunta: 'P?', resposta: 'a'.repeat(601) }), e => e.status === 422);
  const r = AC.registrarReflexao(db, carla, { momento: 'apos_conteudo', referencia: 'aula1', pergunta: 'O que descobriu?', resposta: 'Que escutar até o fim muda a conversa.' });
  assert.throws(() => AC.registrarReflexao(db, carla, { momento: 'apos_conteudo', referencia: 'aula1', pergunta: 'P?', resposta: 'outra' }), e => e.status === 409);
  assert.throws(() => db.prepare("UPDATE auto_reflexoes SET resposta = 'x' WHERE id = ?").run(r.id), /imutável/);
});

test('histórico: só datas reais (sem lacunas inventadas), autopercepção × competência, Marco Zero e aviso de mudança de metodologia', () => {
  const db = baseDemo(), bruno = fid(db, 'Bruno');
  const h = AC.historico(db, bruno, { visao: 'lideranca' });
  const reais = new Set(db.prepare("SELECT substr(finalizada_em,1,10) d FROM provas WHERE funcionario_id = ? AND status = 'finalizada' UNION SELECT substr(concluida_em,1,10) FROM avaliacoes_observadas WHERE funcionario_id = ? AND status = 'concluida' UNION SELECT substr(enviada_em,1,10) FROM auto_avaliacoes WHERE funcionario_id = ? AND status = 'enviada'").all(bruno, bruno, bruno).map(r => r.d));
  assert.ok(h.pontos.length >= 3); assert.ok(h.pontos.every(p => reais.has(p.data)));
  assert.ok(h.pontos.filter(p => p.autoavaliacao).length >= 2, 'inicial e reautoavaliação');
  assert.ok(h.marcoZero); assert.ok(h.eventos.some(e => e.tipo === 'reavaliacao'));
  AC.salvarParametros(db, { limites: { proximo: 8, prioridade: 18 } });
  assert.ok(AC.historico(db, bruno, { visao: 'lideranca' }).avisos.some(a => /metodologia atual: v2/.test(a)));
});

test('painel gerencial: sem ranking (ordem alfabética), sem notas individuais de divergência, grupos pequenos protegidos', () => {
  const db = baseDemo(), l1 = db.prepare("SELECT estabelecimento_id e FROM funcionarios WHERE nome = 'Ana Demo'").get().e;
  const p = AC.painel(db, { lojaIds: [l1] });
  const nomes = p.necessidadesIndividuais.map(x => x.nome);
  assert.deepEqual(nomes, [...nomes].sort((a, b) => a.localeCompare(b)));
  assert.ok(p.necessidadesIndividuais.every(x => x.necessidades.every(n => n.diferenca === undefined && n.iap === undefined)), 'sem números individuais de divergência');
  assert.equal(p.grupoProtegido, false); assert.ok(p.competencias.some(c => !c.protegido));
  const caixa = db.prepare("SELECT id FROM funcoes WHERE nome = 'Caixa'").get().id;
  const pc = AC.painel(db, { lojaIds: [l1], funcaoId: caixa });
  assert.equal(pc.grupoProtegido, true); assert.ok(pc.competencias.every(c => c.protegido)); assert.equal(pc.iapGrupo, null);
});

// ---------- HTTP: permissões e privacidade ----------
let app, url;
test.before(async () => { app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: true, agendador: false, silencioso: true }); url = `http://127.0.0.1:${app.porta}`; });
test.after(async () => { await app.parar(); });
function cliente() {
  const c = { cookie: '', csrf: '' };
  c.req = async (metodo, u, corpo, hd0 = {}) => {
    const hd = { Cookie: c.cookie, 'X-CSRF': c.csrf, ...hd0 }; let body; if (corpo !== undefined) { body = JSON.stringify(corpo); hd['Content-Type'] = 'application/json'; }
    const r = await fetch(url + u, { method: metodo, headers: hd, body }); const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    return { status: r.status, dados: (r.headers.get('content-type') || '').includes('json') ? await r.json() : null };
  };
  c.entrar = async login => { const r = await c.req('POST', '/api/login', { login, senha: demo.SENHAS_DEMO[login] }); assert.equal(r.status, 200); c.csrf = r.dados.csrf; };
  return c;
}

test('HTTP: funcionário vê só o próprio espelho; avaliador sem acesso; gerente só na própria loja; parâmetros e instrumento só pela administração', async () => {
  const c = cliente(); await c.entrar('carla');
  const g = cliente(); await g.entrar('gerente1');
  const av = cliente(); await av.entrar('avaliador');
  const a = cliente(); await a.entrar('admin');
  const id = n => app.db.prepare('SELECT id FROM funcionarios WHERE nome = ?').get(n + ' Demo').id;
  const meu = await c.req('GET', '/api/meu/espelho');
  assert.equal(meu.status, 200); assert.equal(meu.dados.situacao.inicial, null);
  assert.equal((await c.req('GET', `/api/funcionarios/${id('Fábio')}/espelho`)).status, 403);
  assert.equal((await c.req('GET', '/api/desenvolvimento/painel')).status, 403);
  const q = (await c.req('GET', '/api/meu/autoavaliacao')).dados;
  const resp = Object.fromEntries(q.competencias.flatMap(x => x.itens.map(i => [i.id, 'sem_oportunidade'])));
  assert.equal((await c.req('POST', '/api/meu/autoavaliacao', { respostas: resp })).status, 200);
  assert.equal((await c.req('POST', '/api/meu/autoavaliacao', { respostas: resp })).status, 409, 'sem alteração retroativa');
  assert.equal((await av.req('GET', `/api/funcionarios/${id('Fábio')}/espelho`)).status, 403);
  assert.equal((await av.req('GET', '/api/desenvolvimento/painel')).status, 403);
  assert.equal((await g.req('GET', `/api/funcionarios/${id('Fábio')}/espelho`)).status, 200);
  assert.equal((await g.req('GET', `/api/funcionarios/${id('Nina')}/espelho`)).status, 403, 'outra loja');
  const l2 = app.db.prepare("SELECT id FROM estabelecimentos WHERE nome = 'Loja 2'").get().id;
  assert.equal((await g.req('GET', '/api/desenvolvimento/painel', undefined, { 'X-Estabelecimento': l2 })).status, 403);
  const pg = await g.req('GET', '/api/desenvolvimento/painel');
  assert.equal(pg.status, 200); assert.ok(!JSON.stringify(pg.dados).includes('Nina Demo'), 'painel do gerente só com a própria loja');
  assert.equal((await g.req('PUT', '/api/autoconhecimento/parametros', { minimoGrupo: 4 })).status, 403);
  assert.equal((await a.req('PUT', '/api/autoconhecimento/parametros', { minimoGrupo: 4 })).status, 200);
  assert.equal((await a.req('PUT', '/api/autoconhecimento/parametros', { pesos: { teorico: 90, pratica: 35, situacional: 20, lideranca: 15 } })).status, 422);
  const ins = (await g.req('GET', '/api/autoconhecimento/instrumentos')).dados;
  assert.equal((await g.req('POST', `/api/autoconhecimento/instrumentos/${ins[0].id}/aprovar`, {})).status, 403);
  // Feedback pela liderança e ciência pelo funcionário (somente o próprio).
  const fab = id('Fábio'), linha = (await g.req('GET', `/api/funcionarios/${fab}/espelho`)).dados.linhas.find(l => l.diferenca != null);
  const r = await g.req('POST', `/api/funcionarios/${fab}/feedbacks`, { competencia_id: linha.competencia_id });
  assert.equal(r.status, 200, JSON.stringify(r.dados));
  assert.equal((await c.req('POST', `/api/meu/feedbacks/${r.dados.id}/ciencia`, {})).status, 404, 'não registra ciência por outra pessoa');
  assert.equal((await c.req('POST', '/api/meu/espelho/revisao', { texto: 'Gostaria de esclarecer uma evidência.' })).status, 200);
});

test('RC1 §6: o IAP nunca alimenta carreira, IEM, Evolution, equipes nem provas; a autoavaliação só é pré-requisito da prova', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const dir = path.join(__dirname, '..', 'src', 'modulos');
  for (const arq of ['carreira_regras.js', 'evolution.js', 'evolution_regras.js', 'equipes.js', 'competencias_regras.js', 'provas_regras.js', 'avaliacao.js', 'historico.js']) {
    const fonte = fs.readFileSync(path.join(dir, arq), 'utf8');
    assert.doesNotMatch(fonte, /\biap/i, `${arq} não pode usar o IAP`);
    // Únicas ligações permitidas: exigir que a autoavaliação tenha sido feita antes da prova e apresentar o questionário no quiosque.
    const usados = [...fonte.matchAll(/(?:require\('\.\/autoconhecimento(?:_regras)?'\)|\bAC)\.(\w+)/g)].map(m => m[1]);
    for (const u of usados) assert.ok(['exigirParaProva', 'instrumentoAprovado', 'questionario'].includes(u), `${arq} usa ${u} do autoconhecimento`);
  }
});
