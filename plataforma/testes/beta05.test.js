'use strict';
// BETA 0.5 — integração de leitura com a Escala 5×2, horários configuráveis, disponibilidade efetiva, Agenda Inteligente,
// durações, reavaliação adaptativa, cobertura, coletivos, lembretes simulados, identidade dos certificados, permissões e privacidade.
// Somente dados fictícios (bases de demonstração em memória; backup da escala GERADO aqui).
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { abrir } = require('../src/db');
const { iniciar } = require('../servidor');
const { SENHAS_DEMO, popular } = require('../seed/demo');
const D = require('../src/util/datas');
const P = require('../src/modulos/parametros_agenda');
const H = require('../src/modulos/horarios');
const ESC = require('../src/modulos/escala_integracao');
const DISP = require('../src/modulos/disponibilidade');
const AG = require('../src/modulos/agenda');
const T = require('../src/modulos/treinamentos');
const PDF = require('../src/util/pdf');

// ---------- Regras puras ----------
test('duração: sugestão sempre dentro da faixa do formato; exceção só com justificativa; microtreinamento de 5 min', () => {
  for (const f of Object.keys(P.FORMATOS)) for (const cx of ['baixa', 'media', 'alta']) {
    const s = P.sugerirDuracao(f, { complexidade: cx, prioridade: 'critica', minutosConteudo: 50 });
    assert.ok(s.minutos >= P.FORMATOS[f].min && (P.FORMATOS[f].max == null || s.minutos <= P.FORMATOS[f].max), `${f}/${cx}: ${s.minutos}`);
  }
  assert.ok(P.validarDuracao('microtreinamento', 5).ok);
  assert.equal(P.validarDuracao('microtreinamento', 20).ok, false);
  assert.deepEqual(P.validarDuracao('microtreinamento', 20, 'Inclui prática supervisionada no balcão'), { ok: true, excecao: true });
  assert.equal(P.validarDuracao('individual', 3, 'justificativa longa o bastante').ok, false); // limite absoluto
  assert.ok(P.validarDuracao('formacao_externa', 480).ok);                                   // sem teto sugerido
});

test('reavaliação adaptativa: 15/30/60/180 dias, prazo por competência e ajustes por prática e conteúdo', () => {
  assert.equal(P.prazoReavaliacao({ prioridade: 'critica' }).dias, 15);
  assert.equal(P.prazoReavaliacao({ prioridade: 'moderada' }).dias, 30);
  assert.equal(P.prazoReavaliacao({ prioridade: 'pequena' }).dias, 60);
  assert.equal(P.prazoReavaliacao({ consolidado: true, precisaPratica: true }).dias, 180);
  assert.equal(P.prazoReavaliacao({ prioridade: 'critica', precisaPratica: true, semConteudo: true }).dias, 29);
  assert.equal(P.prazoReavaliacao({ prioridade: 'critica', competenciaId: 'c1' }, { porCompetencia: { c1: { critica: 10 } } }).dias, 10);
});

test('cobertura: diferencia sem autônomo, dependência única, insuficiente, adequada e dados insuficientes', () => {
  const a = (...eq) => eq.map((e, i) => ({ id: 'p' + i, equipe: e }));
  assert.equal(P.classificarCobertura({ autonomos: [], exigidaPor: 6, avaliados: 6 }).estado, 'sem_autonomo');
  assert.equal(P.classificarCobertura({ autonomos: a('1'), exigidaPor: 6, avaliados: 6 }).estado, 'dependencia_unica');
  assert.equal(P.classificarCobertura({ autonomos: a('1', '1'), exigidaPor: 6, avaliados: 6, critica: true }).estado, 'insuficiente'); // equipe B sem autônomo
  assert.equal(P.classificarCobertura({ autonomos: a('1', '2'), exigidaPor: 6, avaliados: 6, critica: true }).estado, 'adequada');
  assert.equal(P.classificarCobertura({ autonomos: a('1'), exigidaPor: 10, avaliados: 2, critica: true }).estado, 'dados_insuficientes');
  assert.equal(P.classificarCobertura({ autonomos: a('1', '2'), exigidaPor: 6, avaliados: 6, critica: true }, { critica: { minLoja: 3, minPorEquipe: 1 } }).estado, 'insuficiente');
  // Não exige mais autônomos do que pessoas que precisam da competência.
  assert.equal(P.classificarCobertura({ autonomos: a('1'), exigidaPor: 1, avaliados: 1, critica: true }).estado, 'adequada');
});

test('coletivos: proporção (não número absoluto) e criticidade', () => {
  assert.equal(P.avaliarColetivo({ afetados: 3, exigidaPor: 20 }).formato, 'dupla');      // 15% numa loja grande
  assert.equal(P.avaliarColetivo({ afetados: 3, exigidaPor: 6 }).formato, 'coletivo');    // 50% numa loja pequena
  assert.equal(P.avaliarColetivo({ afetados: 4, exigidaPor: 18, critica: true }).formato, 'coletivo'); // 22% ≥ 20% (crítica)
  assert.equal(P.avaliarColetivo({ afetados: 2, exigidaPor: 10 }).formato, 'dupla');
  assert.equal(P.avaliarColetivo({ afetados: 1, exigidaPor: 10 }).formato, 'individual');
});

// ---------- Base própria (demonstração) para integração com a escala ----------
function base() {
  const db = abrir(':memory:'); popular(db);
  const loja = n => db.prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(n).id;
  return { db, loja, l2: loja('Loja 2'), l1: loja('Loja 1') };
}
function backup(pessoas, { semanas = 2, inicio = D.somarDias(D.hoje(), -((D.diaSemana(D.hoje()) + 6) % 7)), codigo = () => 'T', revisar = false, lunch = { '1': '11:00-12:00', '2': '12:00-13:00' }, extra = {} } = {}) {
  const weeks = {};
  for (let w = 0; w < semanas; w++) {
    const seg = D.somarDias(inicio, 7 * w), rows = {};
    pessoas.forEach((p, k) => { rows[p.id] = Array.from({ length: 7 }, (_, i) => codigo(k, i, w)); });
    weeks[`Local|${seg}`] = { week: seg, rows, status: revisar ? 'revisar' : 'planejada' };
  }
  return JSON.stringify({ employees: pessoas, configs: { Local: { teams: { enabled: true, lunch } } }, weeks, ...extra });
}
const emp = (id, name, extra = {}) => ({ id, name, role: 'Vendedor', team: '1', in: '09:00', out: '18:00', break: 60, vacations: [], absences: [], ...extra });

test('escala: correspondência segura (sugestão por nome só com confirmação), sem duplicar cadastros, divergências e sincronização idempotente', () => {
  const { db, l2 } = base();
  const fs = db.prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome').all(l2);
  const totalAntes = db.prepare('SELECT COUNT(*) n FROM funcionarios').get().n;
  const pessoas = [emp('e1', fs[0].nome, { team: fs[0].time_almoco === '1' ? '2' : '1', vacations: [{ start: D.somarDias(D.hoje(), 30), end: D.somarDias(D.hoje(), 39) }] }), emp('e2', fs[1].nome.toUpperCase()), emp('e3', 'Pessoa Sem Cadastro Demo'),
    emp('e4', 'Nome Repetido Demo'), emp('e5', 'Nome Repetido Demo')];
  const txt = backup(pessoas);
  const a = ESC.analisar(db, txt, { estabelecimentoId: l2 });
  const sit = Object.fromEntries(a.pessoas.map(p => [p.idEscala, p.situacao]));
  assert.deepEqual(sit, { e1: 'sugerido', e2: 'sugerido', e3: 'sem_correspondencia', e4: 'duplicado', e5: 'duplicado' });
  assert.equal(a.dias, 0, 'sem vínculo confirmado, nenhum dia entra');
  // Identificador repetido no arquivo.
  assert.equal(ESC.analisar(db, backup([emp('x', 'A Demo'), emp('x', 'B Demo')]), { estabelecimentoId: l2 }).pessoas[0].situacao, 'duplicado');
  // Aplicação com vínculo confirmado (só e1 e e2).
  const r = ESC.aplicar(db, txt, { estabelecimentoId: l2, vinculos: { e1: fs[0].id, e2: fs[1].id } });
  assert.equal(r.dias, 28); assert.equal(r.vinculosConfirmados, 2);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM funcionarios').get().n, totalAntes, 'nenhum cadastro criado');
  const b = ESC.analisar(db, txt, { estabelecimentoId: l2 });
  const e1 = b.pessoas.find(p => p.idEscala === 'e1');
  assert.equal(e1.situacao, 'vinculado'); assert.ok(e1.divergencias.some(d => /Equipe de almoço/.test(d)));
  assert.ok(b.divergencias.some(d => d.tipo === 'ferias'));
  assert.ok(b.mesmoArquivo);
  // Reaplicar o mesmo arquivo não duplica dias.
  ESC.aplicar(db, txt, { estabelecimentoId: l2 });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM escala_dias WHERE estabelecimento_id = ?').get(l2).n, 28);
  // Vínculo duplicado e vínculo com outra loja são recusados.
  assert.throws(() => ESC.aplicar(db, txt, { estabelecimentoId: l2, vinculos: { e3: fs[0].id } }), /já está vinculado|duplicado/);
  const outra = db.prepare('SELECT id FROM funcionarios WHERE estabelecimento_id <> ? AND ativo = 1 LIMIT 1').get(l2).id;
  assert.throws(() => ESC.aplicar(db, txt, { estabelecimentoId: l2, vinculos: { e3: outra } }), /mesmo estabelecimento/);
  assert.throws(() => ESC.analisar(db, '{"x":1}', { estabelecimentoId: l2 }), /backup da Escala/);
});

test('escala: data e origem da última atualização; desatualizada/incompleta é sinalizada', () => {
  const { db, l2 } = base();
  assert.equal(ESC.situacao(db, l2).estado, 'inexistente');
  const f = db.prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome').get(l2);
  ESC.aplicar(db, backup([emp('e1', f.nome)], { semanas: 3 }), { estabelecimentoId: l2, vinculos: { e1: f.id } });
  const s = ESC.situacao(db, l2);
  assert.ok(s.importadoEm && s.origem); assert.equal(s.estado, 'incompleta'); // outros cadastros da loja sem correspondência
  // BETA 0.6: a idade sozinha não basta — fonte sem confirmação há mais que a validade = "verificar"; período vencido = "desatualizada".
  db.prepare('UPDATE escala_importacoes SET importado_em = ?, verificado_em = ?').run(`${D.somarDias(D.hoje(), -10)}T10:00:00.000Z`, `${D.somarDias(D.hoje(), -10)}T10:00:00.000Z`);
  assert.equal(ESC.situacao(db, l2).estado, 'verificar');
  db.prepare('UPDATE escala_importacoes SET periodo_fim = ?').run(D.somarDias(D.hoje(), -1));
  assert.equal(ESC.situacao(db, l2).estado, 'desatualizada');
});

test('horários: precedência (escala › especial › funcionário › equipe+dia › equipe › padrão provisório) e alteração de vigência', () => {
  const { db, l2 } = base();
  const f = db.prepare("SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND time_almoco = '1' AND ativo = 1").get(l2);
  db.prepare('DELETE FROM horarios_almoco').run();
  const dia = D.somarDias(D.hoje(), 3), dow = D.diaSemana(dia), u = { id: 'adm' };
  const r0 = H.resolver(db, f, dia); assert.equal(r0.origem, 'padrao_provisorio'); assert.ok(r0.provisorio);
  const eq = H.salvar(db, { estabelecimento_id: l2, equipe: '1', inicio: '11:30', fim: '12:30', vigencia_inicio: D.hoje(), provisorio: false }, u);
  assert.deepEqual([H.resolver(db, f, dia).origem, H.resolver(db, f, dia).inicio, H.resolver(db, f, dia).provisorio], ['equipe', '11:30', false]);
  H.salvar(db, { estabelecimento_id: l2, equipe: '1', dia_semana: dow, inicio: '12:00', fim: '13:00', vigencia_inicio: D.hoje() }, u);
  assert.equal(H.resolver(db, f, dia).origem, 'equipe_dia');
  H.salvar(db, { funcionario_id: f.id, inicio: '13:00', fim: '14:00', vigencia_inicio: D.hoje() }, u);
  assert.equal(H.resolver(db, f, dia).origem, 'funcionario');
  H.salvar(db, { estabelecimento_id: l2, equipe: '1', data_especial: dia, inicio: '14:00', fim: '15:00', vigencia_inicio: D.hoje() }, u);
  assert.equal(H.resolver(db, f, dia).origem, 'calendario_especial');
  assert.equal(H.resolver(db, f, D.somarDias(dia, 7)).origem, 'funcionario'); // especial vale só na data
  // Vigência encerrada: volta ao nível anterior a partir do dia seguinte.
  H.encerrar(db, eq.id, D.hoje());
  const g = db.prepare("SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND time_almoco = '1' AND ativo = 1 AND id <> ?").get(l2, f.id);
  const outroDia = D.somarDias(dia, dow === D.diaSemana(D.somarDias(dia, 1)) ? 2 : 1);
  assert.equal(H.resolver(db, g, outroDia).origem, 'padrao_provisorio');
  assert.throws(() => H.salvar(db, { estabelecimento_id: l2, inicio: '13:00', fim: '12:00', vigencia_inicio: D.hoje() }, u), /HH:MM/);
  // Escala importada prevalece.
  ESC.aplicar(db, backup([emp('e1', f.nome, { team: '1' })], { lunch: { '1': '10:30-11:30' } }), { estabelecimentoId: l2, vinculos: { e1: f.id } });
  const hojeSeg = D.somarDias(D.hoje(), -((D.diaSemana(D.hoje()) + 6) % 7));
  assert.equal(H.resolver(db, f, D.somarDias(hojeSeg, 8)).origem, 'escala');
});

test('disponibilidade: folga, férias, feriado, ausência, jornada, almoço e outras atividades; confirmada × prevista × revisão × insuficiente', () => {
  const { db, l2 } = base();
  const [f, g] = db.prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome').all(l2);
  const seg = D.somarDias(D.hoje(), 7 - ((D.diaSemana(D.hoje()) + 6) % 7)); // próxima segunda
  // Sem escala: no máximo "prevista".
  assert.equal(DISP.consultar(db, f.id, `${seg}T15:00`, `${seg}T15:30`).estado, 'prevista');
  // Escala: f folga na terça; demais dias trabalho; almoço vindo da escala (não provisório).
  ESC.aplicar(db, backup([emp('e1', f.nome, { team: '1' }), emp('e2', g.nome, { team: '2' })], { inicio: seg, codigo: (k, i) => (k === 0 && i === 1 ? 'F' : 'T') }), { estabelecimentoId: l2, vinculos: { e1: f.id, e2: g.id } });
  const c = DISP.consultar(db, f.id, `${seg}T15:00`, `${seg}T15:30`);
  assert.equal(c.estado, 'confirmada', JSON.stringify(c));
  assert.equal(DISP.consultar(db, f.id, `${D.somarDias(seg, 1)}T15:00`, `${D.somarDias(seg, 1)}T15:30`).estado, 'conflito'); // folga
  assert.match(DISP.consultar(db, f.id, `${seg}T11:15`, `${seg}T11:45`).motivos.join(' '), /almoço/);
  assert.match(DISP.consultar(db, f.id, `${seg}T07:00`, `${seg}T07:30`).motivos.join(' '), /jornada/);
  const qua = D.somarDias(seg, 2), qui = D.somarDias(seg, 3), sex = D.somarDias(seg, 4);
  db.prepare("INSERT INTO ausencias (id, funcionario_id, tipo, inicio, fim, criado_em) VALUES ('a1', ?, 'atestado', ?, ?, ?)").run(f.id, qua, qua, new Date().toISOString());
  assert.match(DISP.consultar(db, f.id, `${qua}T15:00`, `${qua}T15:30`).motivos.join(' '), /Ausência/);
  db.prepare("INSERT INTO feriados (id, data, nome) VALUES ('fx', ?, 'Feriado fictício')").run(qui);
  assert.match(DISP.consultar(db, f.id, `${qui}T15:00`, `${qui}T15:30`).motivos.join(' '), /Feriado/);
  db.prepare("INSERT INTO ferias (id, funcionario_id, periodo_id, inicio, dias, status, criado_em, atualizado_em) SELECT 'fe1', ?, id, ?, 5, 'programada', ?, ? FROM periodos_aquisitivos WHERE funcionario_id = ? LIMIT 1").run(g.id, sex, new Date().toISOString(), new Date().toISOString(), g.id);
  if (db.prepare("SELECT 1 FROM ferias WHERE id = 'fe1'").get()) assert.match(DISP.consultar(db, g.id, `${sex}T15:00`, `${sex}T15:30`).motivos.join(' '), /Férias/);
  // Outra atividade no mesmo horário.
  db.prepare("INSERT INTO agendamentos (id, funcionario_id, tipo, titulo, inicio, fim, criado_em) VALUES ('ag1', ?, 'estudo', 'Estudo fictício', ?, ?, ?)").run(g.id, `${seg}T16:00`, `${seg}T16:30`, new Date().toISOString());
  assert.match(DISP.consultar(db, g.id, `${seg}T16:15`, `${seg}T16:45`).motivos.join(' '), /Outra atividade/);
  // Semana marcada para revisão na escala → revisão administrativa.
  ESC.aplicar(db, backup([emp('e1', f.nome)], { inicio: D.somarDias(seg, 7), semanas: 1, revisar: true }), { estabelecimentoId: l2 });
  assert.equal(DISP.consultar(db, f.id, `${D.somarDias(seg, 7)}T15:00`, `${D.somarDias(seg, 7)}T15:30`).estado, 'revisao');
  // Sem jornada no cadastro nem na escala → informação insuficiente antes da jornada padrão provisória;
  // a partir da vigência dela (16/12/2026) a disponibilidade passa a "prevista", com o aviso de provisória.
  const h = db.prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 AND id NOT IN (?, ?) LIMIT 1').get(l2, f.id, g.id);
  db.prepare('UPDATE funcionarios SET jornada_entrada = NULL, jornada_saida = NULL WHERE id = ?').run(h.id);
  const antesPadrao = D.somarDias(H.JORNADA_PADRAO.vigencia_inicio, -1);
  assert.equal(DISP.consultar(db, h.id, `${antesPadrao}T15:00`, `${antesPadrao}T15:30`).estado, 'insuficiente');
  const depois = D.somarDias(H.JORNADA_PADRAO.vigencia_inicio, 5); // segunda-feira, 21/12/2026
  const cp = DISP.consultar(db, h.id, `${depois}T15:00`, `${depois}T15:30`);
  assert.equal(cp.estado, 'prevista', JSON.stringify(cp));
  assert.match(cp.motivos.join(' '), /provisória/);
});

test('desligamento e transferência: desligado fica indisponível; fechamentos pendentes são recuperados de forma idempotente', () => {
  const { db, l2 } = base();
  const HI = require('../src/modulos/historico'), E = require('../src/modulos/evolution');
  const f = db.prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome').get(l2);
  HI.registrar(db, f.id, { tipo: 'desligamento', vigencia: D.hoje(), justificativa: 'Teste fictício' }, { id: 'adm', papel: 'admin' });
  const dia = D.somarDias(D.hoje(), 3);
  assert.equal(DISP.consultar(db, f.id, `${dia}T15:00`, `${dia}T15:30`).estado, 'conflito');
  // Recuperação: apaga-se nada (imutável); simula meses faltantes numa base nova e verifica que um segundo fechamento não cria duplicatas.
  const r1 = E.fecharPendentes(db), r2 = E.fecharPendentes(db);
  assert.ok(Array.isArray(r1.meses)); assert.deepEqual(r2.meses, []);
  const porMes = db.prepare('SELECT mes, COUNT(*) n FROM ev_iem_mensal GROUP BY mes HAVING n > (SELECT COUNT(*) FROM estabelecimentos)').all();
  assert.equal(porMes.length, 0);
});

test('cobertura operacional: retirar toda a gerência indica impacto; sugestão evita início e fim da jornada', () => {
  const { db, l1 } = base();
  const ger = db.prepare('SELECT f.id FROM funcionarios f JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1 AND fu.gerencia = 1').all(l1).map(x => x.id);
  assert.ok(ger.length >= 1);
  const dia = D.somarDias(D.hoje(), 9);
  const imp = DISP.impactoCobertura(db, l1, `${dia}T15:00`, `${dia}T15:30`, ger);
  assert.ok(imp.impacto); assert.match(imp.motivos.join(' '), /gerência/);
  const s = DISP.sugerir(db, ger, { aPartirDe: D.somarDias(D.hoje(), 1), duracaoMin: 30 });
  assert.ok(s && s.impacto, 'sem horário que preserve a cobertura, a sugestão vem marcada com impacto');
});

// ---------- HTTP (demonstração) ----------
let app, url;
test.before(async () => { app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: true, agendador: false, silencioso: true }); url = `http://127.0.0.1:${app.porta}`; });
test.after(() => app.parar());
function cliente() {
  const c = { cookie: '', csrf: '' };
  c.req = async (metodo, u, corpo) => {
    const hd = { Cookie: c.cookie, 'X-CSRF': c.csrf };
    let body; if (corpo !== undefined) { body = JSON.stringify(corpo); hd['Content-Type'] = 'application/json'; }
    const r = await fetch(url + u, { method: metodo, headers: hd, body });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    return { status: r.status, dados: (r.headers.get('content-type') || '').includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  c.entrar = async login => { const r = await c.req('POST', '/api/login', { login, senha: SENHAS_DEMO[login] }); assert.equal(r.status, 200); c.csrf = r.dados.csrf; };
  return c;
}
const db = () => app.db;
const lojaId = n => db().prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(n).id;

test('agenda: cria proposta (sem confirmar automaticamente), recusa conflito, confirma com conferência, reagenda com histórico e avisos, cancela', async () => {
  const c = cliente(); await c.entrar('admin');
  const l2 = lojaId('Loja 2');
  const [p, r] = db().prepare('SELECT f.id FROM funcionarios f JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1 AND fu.gerencia = 0 ORDER BY f.nome').all(l2).map(x => x.id);
  const cria = await c.req('POST', '/api/agenda/atividades', { tipo: 'feedback', titulo: 'Feedback fictício', participantes: [p], responsavel_id: r, duracao_min: 20, a_partir_de: D.somarDias(D.hoje(), 14) });
  assert.equal(cria.status, 200, JSON.stringify(cria.dados));
  const a = cria.dados; assert.equal(a.status, 'proposta'); // Loja 2 sem escala importada → prevista, nunca confirmada
  assert.equal(a.disponibilidade.estado, 'prevista');
  // Conflito: mesmo horário para o mesmo participante.
  const conf = await c.req('POST', '/api/agenda/atividades', { tipo: 'mentoria', titulo: 'Choque', participantes: [p], duracao_min: 20, inicio: a.inicio });
  assert.equal(conf.status, 409);
  // Confirmar exige descrição da conferência.
  assert.equal((await c.req('POST', `/api/agenda/atividades/${a.id}/confirmar`, {})).status, 400);
  const ok = await c.req('POST', `/api/agenda/atividades/${a.id}/confirmar`, { conferencia: 'Escala do dia conferida com a gerência (fictício)' });
  assert.equal(ok.dados.status, 'confirmada');
  // Lembretes simulados sem duplicidade.
  const lemb = db().prepare("SELECT COUNT(*) n FROM notificacoes WHERE chave LIKE ?").get(`ag5:atividade:${a.id}:%`).n;
  assert.ok(lemb >= 2);
  assert.equal(AG.lembretes(db(), { origem: 'atividade', id: a.id, tipo: 'feedback', titulo: a.titulo, inicio: a.inicio, pessoas: [p, r] }), 0, 'reenvio não duplica');
  // Reagendar: motivo obrigatório; histórico; lembretes antigos cancelados; aviso de alteração; volta a "proposta".
  assert.equal((await c.req('POST', `/api/agenda/atividades/${a.id}/reagendar`, {})).status, 400);
  const re = await c.req('POST', `/api/agenda/atividades/${a.id}/reagendar`, { motivo: 'Reunião da loja (fictício)', a_partir_de: D.somarDias(a.inicio.slice(0, 10), 7) });
  assert.equal(re.status, 200, JSON.stringify(re.dados));
  assert.notEqual(re.dados.inicio, a.inicio); assert.equal(re.dados.alteracoes.length, 1); assert.equal(re.dados.status, 'proposta');
  assert.ok(db().prepare("SELECT COUNT(*) n FROM notificacoes WHERE chave LIKE ? AND status = 'cancelada'").get(`ag5:atividade:${a.id}:${a.inicio}:%`).n >= 1);
  assert.ok(db().prepare("SELECT COUNT(*) n FROM notificacoes WHERE modelo = 'alteracao_horario' AND chave LIKE ?").get(`aviso:atividade:${a.id}:%`).n >= 1);
  // Registro só confirmada e na data; cancelamento exige motivo e avisa.
  assert.equal((await c.req('POST', `/api/agenda/atividades/${a.id}/registrar`, { registro: 'Feedback realizado (fictício)' })).status, 409);
  assert.equal((await c.req('POST', `/api/agenda/atividades/${a.id}/cancelar`, {})).status, 400);
  const can = await c.req('POST', `/api/agenda/atividades/${a.id}/cancelar`, { motivo: 'Teste fictício' });
  assert.equal(can.dados.status, 'cancelada');
  assert.ok(db().prepare("SELECT COUNT(*) n FROM notificacoes WHERE modelo = 'cancelamento' AND chave LIKE ?").get(`aviso:atividade:${a.id}:%`).n >= 1);
  assert.throws(() => db().prepare('DELETE FROM agenda_atividades WHERE id = ?').run(a.id), /não são excluídas/);
  // Agenda consolidada mostra treinamentos e atividades; período inválido é recusado.
  const ag = await c.req('GET', `/api/agenda?inicio=${D.hoje()}&fim=${D.somarDias(D.hoje(), 30)}`); assert.equal(ag.status, 200);
  assert.ok(ag.dados.some(i => i.origem === 'atividade') && ag.dados.every(i => i.tipoRotulo));
  assert.equal((await c.req('GET', `/api/agenda?inicio=${D.hoje()}&fim=${D.somarDias(D.hoje(), 90)}`)).status, 400);
  assert.equal((await c.req('GET', '/api/agenda/pendencias')).status, 200);
});

test('agenda: impacto na cobertura exige aprovação gerencial explícita e justificada', async () => {
  const c = cliente(); await c.entrar('admin');
  const ger = db().prepare('SELECT f.id FROM funcionarios f JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1 AND fu.gerencia = 1').all(lojaId('Loja 1')).map(x => x.id);
  const r = await c.req('POST', '/api/agenda/atividades', { tipo: 'integracao', titulo: 'Reunião de gerência (fictício)', participantes: ger, duracao_min: 30, a_partir_de: D.somarDias(D.hoje(), 22) });
  assert.equal(r.status, 200, JSON.stringify(r.dados));
  assert.equal(r.dados.status, 'aguardando_aprovacao'); assert.ok(r.dados.impacto.length);
  assert.equal(db().prepare("SELECT COUNT(*) n FROM notificacoes WHERE chave LIKE ?").get(`ag5:atividade:${r.dados.id}:%`).n, 0, 'sem lembretes antes da aprovação');
  assert.equal((await c.req('POST', `/api/agenda/atividades/${r.dados.id}/confirmar`, { aprovar_impacto: true, impacto_justificativa: 'curta' })).status, 400);
  const ok = await c.req('POST', `/api/agenda/atividades/${r.dados.id}/confirmar`, { aprovar_impacto: true, impacto_justificativa: 'Reunião trimestral fictícia; loja coberta pela equipe' });
  assert.equal(ok.dados.status, 'confirmada'); assert.ok(ok.dados.impacto_aprovado_por);
});

test('microtreinamento e reavaliação adaptativa na Central de treinamentos', async () => {
  const c = cliente(); await c.entrar('admin');
  const [p] = db().prepare('SELECT f.id FROM funcionarios f JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1 AND fu.gerencia = 0 ORDER BY f.nome DESC').all(lojaId('Loja 2')).map(x => x.id);
  const corpo = { titulo: 'Micro fictício', modalidade: 'individual', formato: 'microtreinamento', prioridade: 'critica', participantes: [p], a_partir_de: D.somarDias(D.hoje(), 25) };
  assert.equal((await c.req('POST', '/api/treinamentos', { ...corpo, duracao_min: 3 })).status, 400);
  assert.equal((await c.req('POST', '/api/treinamentos', { ...corpo, duracao_min: 25 })).status, 400);
  const ok = await c.req('POST', '/api/treinamentos', { ...corpo, duracao_min: 10 });
  assert.equal(ok.status, 200, JSON.stringify(ok.dados));
  assert.equal(ok.dados.formato, 'microtreinamento'); assert.equal(ok.dados.duracao_min, 10); assert.notEqual(ok.dados.confirmacao, 'confirmada');
  const exc = await c.req('POST', '/api/treinamentos', { ...corpo, duracao_min: 25, justificativa_duracao: 'Inclui prática supervisionada (fictício)', a_partir_de: D.somarDias(D.hoje(), 28) });
  assert.equal(exc.status, 200); assert.ok(exc.dados.justificativa_duracao);
  // Reavaliação: sem prazo informado, usa o parâmetro (crítica 15 + 7 sem conteúdo aprovado; microtreinamento não exige prática supervisionada).
  const id = ok.dados.id;
  db().exec('DROP TRIGGER trein_realizado_imutavel');
  db().prepare('UPDATE treinamentos SET inicio = ?, fim = ? WHERE id = ?').run(D.hoje() + 'T10:00', D.hoje() + 'T10:10', id);
  db().exec("CREATE TRIGGER trein_realizado_imutavel BEFORE UPDATE ON treinamentos WHEN OLD.status <> 'programado' BEGIN SELECT RAISE(ABORT, 'treinamento já registrado ou cancelado não pode ser alterado'); END;");
  const reg = await c.req('POST', `/api/treinamentos/${id}/registrar`, { presencas: { [p]: 'presente' }, evidencia: 'Observação do mentor (fictício).' });
  assert.equal(reg.status, 200, JSON.stringify(reg.dados));
  assert.equal(reg.dados.reavaliar_em, D.somarDias(D.hoje(), P.prazoReavaliacao({ prioridade: 'critica', precisaPratica: false, semConteudo: true }).dias));
  // Reagendar e cancelar treinamento programado (avisos simulados).
  const t2 = exc.dados.id;
  const re = await c.req('POST', `/api/treinamentos/${t2}/reagendar`, { motivo: 'Ajuste fictício', a_partir_de: D.somarDias(D.hoje(), 35) });
  assert.equal(re.status, 200, JSON.stringify(re.dados)); assert.equal(re.dados.alteracoes.length, 1);
  assert.equal(db().prepare("SELECT inicio FROM agendamentos WHERE referencia = ? AND status = 'agendado'").get('treinamento:' + t2).inicio, re.dados.inicio);
  await c.req('POST', `/api/treinamentos/${t2}/cancelar`, { motivo: 'Teste fictício' });
  assert.ok(db().prepare("SELECT COUNT(*) n FROM notificacoes WHERE modelo = 'cancelamento' AND chave LIKE ?").get(`aviso:treinamento:${t2}:%`).n >= 1);
  // Necessidades trazem formato, duração sugerida e proporção.
  const nec = await c.req('GET', '/api/treinamentos/necessidades');
  for (const g of nec.dados) { assert.ok(g.formatoSugerido && g.duracaoSugerida); assert.ok(g.proporcao >= 0 && g.proporcao <= 100); }
});

test('permissões: escopo do gerente, configurações e identidade só para a administração, funcionário sem agenda', async () => {
  const g = cliente(); await g.entrar('gerente1');
  const me = (await g.req('GET', '/api/eu')).dados.usuario;
  const outra = db().prepare('SELECT id FROM funcionarios WHERE estabelecimento_id <> ? AND ativo = 1 LIMIT 1').get(me.estabelecimento_id).id;
  assert.equal((await g.req('POST', '/api/agenda/atividades', { tipo: 'feedback', titulo: 'Indevido', participantes: [outra], duracao_min: 20 })).status, 403);
  assert.equal((await g.req('PUT', '/api/config/cobertura', { minimoPresentes: 0 })).status, 403);
  assert.equal((await g.req('GET', '/api/certificados/identidade')).status, 403);
  assert.equal((await g.req('POST', '/api/escala/aplicar', { conteudo: '{}', estabelecimento_id: me.estabelecimento_id })).status, 403);
  assert.equal((await g.req('POST', '/api/horarios-almoco', {})).status, 403);
  assert.equal((await g.req('GET', `/api/disponibilidade?funcionarios=${outra}&inicio=2027-01-04T10:00&fim=2027-01-04T10:30`)).status, 403);
  const s = await g.req('GET', '/api/escala/situacao'); assert.equal(s.status, 200); assert.ok(s.dados.every(x => x.estabelecimento_id === me.estabelecimento_id));
  const f = cliente(); await f.entrar('carla');
  for (const u of ['/api/agenda?inicio=2027-01-01&fim=2027-01-07', '/api/agenda/pendencias', '/api/horarios-almoco', '/api/agenda/lembretes']) assert.equal((await f.req('GET', u)).status, 403, u);
  const a = cliente(); await a.entrar('admin');
  assert.equal((await a.req('PUT', '/api/config/cobertura', [])).status, 400);
  assert.equal((await a.req('PUT', '/api/config/cobertura', { ...P.COBERTURA_PADRAO, minimoPresentes: 3 })).status, 200);
  assert.equal((await a.req('GET', '/api/agenda/parametros')).dados.cobertura.minimoPresentes, 3);
  await a.req('PUT', '/api/config/cobertura', P.COBERTURA_PADRAO);
});

// PNG RGB 2×2 sem filtro, gerado aqui (nenhum arquivo externo).
function pngTeste() {
  const tab = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tab[n] = c >>> 0; }
  const crc = b => { let x = 0xffffffff; for (const v of b) x = tab[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(2, 0); ih.writeUInt32BE(2, 4); ih[8] = 8; ih[9] = 2;
  const raw = Buffer.from([0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 10, 20, 30]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]);
}

test('certificados: identidade privada (logo, 3 signatários, imagens validadas), PDF com imagens, sem assinatura inventada e sem imagem no log', async () => {
  const img = PDF.lerImagem(pngTeste());
  assert.deepEqual([img.largura, img.altura, img.cor, img.mascara], [2, 2, 'DeviceRGB', null]);
  assert.deepEqual([...zlib.inflateSync(img.dados)], [255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30]);
  const a = cliente(); await a.entrar('admin');
  const id0 = (await a.req('GET', '/api/certificados/identidade')).dados;
  assert.equal(id0.signatarios.length, 3); assert.deepEqual(id0.signatarios.map(s => s.papel), ['Fundador', 'Diretor', 'Diretor']);
  assert.ok(id0.pendencias.some(p => /Assinatura autorizada/.test(p)));
  // Sem imagens: PDF com espaço reservado.
  const pdf0 = (await a.req('GET', '/api/certificados/modelo.pdf')).dados.toString('latin1');
  assert.match(pdf0, /assinatura pendente/); assert.match(pdf0, /MODELO/); assert.doesNotMatch(pdf0, /\/XObject/);
  const dataUrl = 'data:image/png;base64,' + pngTeste().toString('base64');
  assert.equal((await a.req('PUT', '/api/certificados/identidade', { logo: 'data:image/jpeg;base64,' + pngTeste().toString('base64') })).status, 400, 'tipo divergente do conteúdo');
  assert.equal((await a.req('PUT', '/api/certificados/identidade', { logo: 'data:text/html;base64,PGI+' })).status, 400);
  const r = await a.req('PUT', '/api/certificados/identidade', { instituicao: 'Instituição Fictícia', modelo: 'sobrio', logo: dataUrl,
    signatarios: [{ nome: 'Signatário Fictício Um', cargo: 'Cargo Fictício', assinatura: dataUrl }, { nome: 'Signatário Fictício Dois' }, {}] });
  assert.equal(r.status, 200, JSON.stringify(r.dados)); assert.ok(r.dados.logo.presente); assert.ok(r.dados.signatarios[0].assinatura.presente);
  assert.equal(r.dados.signatarios[1].assinatura, null);
  const pdf = (await a.req('GET', '/api/certificados/modelo.pdf')).dados.toString('latin1');
  assert.match(pdf, /\/ImLogo/); assert.match(pdf, /\/ImAss0/); assert.doesNotMatch(pdf, /\/ImAss1/);
  assert.match(pdf, /assinatura pendente/); // signatários 2 e 3 continuam sem assinatura
  // Certificado real continua com numeração e QR (validação pública mínima).
  const cert = db().prepare('SELECT numero, token FROM certificados LIMIT 1').get();
  assert.equal((await a.req('GET', `/api/certificados/${cert.numero}/pdf`)).status, 200);
  assert.equal((await a.req('GET', `/api/validar/${cert.token}`)).dados.valido, true);
  // Privacidade: auditoria registra só presença das imagens, nunca o conteúdo.
  const log = db().prepare("SELECT detalhes FROM auditoria WHERE acao = 'certificado_identidade' ORDER BY id DESC LIMIT 1").get();
  assert.ok(log && !String(log.detalhes).includes('base64') && !String(log.detalhes).includes(pngTeste().toString('base64').slice(0, 20)));
  // Manter imagem quando o campo não é enviado; remover com null.
  const m = await a.req('PUT', '/api/certificados/identidade', { signatarios: [{ cargo: 'Outro cargo fictício' }] });
  assert.ok(m.dados.signatarios[0].assinatura.presente);
  const rm = await a.req('PUT', '/api/certificados/identidade', { logo: null, signatarios: [{ assinatura: null }] });
  assert.equal(rm.dados.logo, null); assert.equal(rm.dados.signatarios[0].assinatura, null);
});

test('privacidade: lembretes simulados contêm só nome, data/hora e link (sem notas, avaliações ou dados pessoais)', async () => {
  const a = cliente(); await a.entrar('admin');
  const ls = (await a.req('GET', '/api/agenda/lembretes')).dados;
  assert.ok(ls.length > 0);
  for (const n of ls) {
    assert.doesNotMatch(n.texto, /nota|pontua|nível|IEM|CPF|telefone|@/i, n.texto);
    assert.ok(['interno', 'whatsapp'].includes(n.canal));
  }
  // Envio real inexistente: o processamento usa o simulador.
  const r = await a.req('POST', '/api/notificacoes/processar', { horaLocal: '10:00' }); assert.equal(r.status, 200);
});
