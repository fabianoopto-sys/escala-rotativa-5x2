'use strict';
// BETA 0.4 — Central de treinamentos, comparativo das equipes de almoço, nomenclatura "Equipe", Missão Mundial (A × B) e linha do tempo.
// Somente dados fictícios (base de demonstração em memória).
const test = require('node:test');
const assert = require('node:assert/strict');
const { iniciar } = require('../servidor');
const { SENHAS_DEMO } = require('../seed/demo');
const D = require('../src/util/datas');
const A = require('../src/modulos/aprendizagem_regras');
const T = require('../src/modulos/treinamentos');
const EQ = require('../src/modulos/equipes');
const R = require('../src/modulos/evolution_regras');
const H = require('../src/modulos/horarios');

// ---------- Regras puras ----------
test('horário: várias faixas de almoço são todas evitadas e o treino fica dentro da jornada', () => {
  const h = A.sugerirHorario({ aPartirDe: '2026-12-07', duracaoMin: 60, jornada: { entrada: '09:00', saida: '15:00' }, almoco: ['10:00-11:00', '11:00-12:00'] });
  // jornada 09–15 → janela útil 10:00–14:00; almoços 10–12 → primeiro horário livre 12:00
  assert.equal(h.inicio, '2026-12-07T12:00'); assert.equal(h.fim, '2026-12-07T13:00');
  assert.equal(A.sugerirHorario({ aPartirDe: '2026-12-07', duracaoMin: 30, almoco: '11:00-13:00', indisponivel: () => true }), null);
});

test('modalidade: quantidade de participantes e lojas é validada', () => {
  const p = (id, l) => ({ id, estabelecimento_id: l });
  assert.throws(() => T.validarModalidade('individual', [p(1, 'a'), p(2, 'a')]), /exatamente 1/);
  assert.throws(() => T.validarModalidade('dupla', [p(1, 'a')]), /exatamente 2/);
  assert.throws(() => T.validarModalidade('coletivo', [p(1, 'a'), p(2, 'a')]), /ao menos 3/);
  assert.throws(() => T.validarModalidade('coletivo', [p(1, 'a'), p(2, 'a'), p(3, 'b')]), /entre lojas/);
  assert.throws(() => T.validarModalidade('entre_lojas', [p(1, 'a'), p(2, 'a')]), /duas lojas/);
  T.validarModalidade('entre_lojas', [p(1, 'a'), p(2, 'b')]);
  T.validarModalidade('dupla', [p(1, 'a'), p(2, 'a')]);
});

test('equipes: cobertura teórica × efetiva desconta ausentes e aponta competências descobertas', () => {
  const pessoas = [
    { id: 'g1', nome: 'G1', gerencia: true, mentor: false, novato: false, autonomas: new Set(['Lentes']) },
    { id: 'v1', nome: 'V1', gerencia: false, mentor: true, novato: false, autonomas: new Set(['Armações']) },
    { id: 'g2', nome: 'G2', gerencia: true, mentor: false, novato: false, autonomas: new Set(['Lentes', 'Armações']) },
    { id: 'n1', nome: 'N1', gerencia: false, mentor: false, novato: true, autonomas: new Set() },
  ];
  const r = EQ.resumoEquipes(pessoas, { g1: '1', v1: '1', g2: '2', n1: '2' }, ['Lentes', 'Armações'], new Set(['v1']));
  assert.equal(r[0].rotulo, 'Equipe A'); assert.equal(r[0].almocoDe, 'Equipe B');
  assert.equal(r[0].teorica.cobertura, 100); assert.equal(r[0].efetiva.cobertura, 50);
  assert.deepEqual(r[0].efetiva.descobertas, ['Armações']); assert.deepEqual(r[0].ausentes, ['V1']);
  assert.ok(r[1].teorica.alertas.some(a => /Novato sem mentor/.test(a)));
});

// ---------- HTTP (demonstração) ----------
let app, base;
test.before(async () => { app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: true, agendador: false, silencioso: true }); base = `http://127.0.0.1:${app.porta}`; });
test.after(() => app.parar());
function cliente() {
  const c = { cookie: '', csrf: '', loja: '' };
  c.req = async (metodo, url, corpo) => {
    const h = { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(c.loja ? { 'X-Estabelecimento': c.loja } : {}) };
    let body; if (corpo !== undefined) { body = JSON.stringify(corpo); h['Content-Type'] = 'application/json'; }
    const r = await fetch(base + url, { method: metodo, headers: h, body });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    return { status: r.status, dados: (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.text() };
  };
  c.entrar = async login => { const r = await c.req('POST', '/api/login', { login, senha: SENHAS_DEMO[login] }); assert.equal(r.status, 200); c.csrf = r.dados.csrf; };
  return c;
}
const db = () => app.db;
const loja = nome => db().prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(nome).id;
const ativosDe = l => db().prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome').all(l);

test('central: programa dentro da jornada de todos, fora do almoço, e não conclui sozinho', async () => {
  const c = cliente(); await c.entrar('admin');
  const nec = await c.req('GET', '/api/treinamentos/necessidades'); assert.equal(nec.status, 200); assert.ok(Array.isArray(nec.dados));
  const [p1, p2] = ativosDe(loja('Loja 1'));
  const r = await c.req('POST', '/api/treinamentos', { titulo: 'Treino fictício de abordagem', modalidade: 'dupla', prioridade: 'critica', participantes: [p1.id, p2.id], duracao_min: 45 });
  assert.equal(r.status, 200, JSON.stringify(r.dados));
  const t = r.dados; assert.equal(t.status, 'programado'); assert.equal(t.participantes.length, 2);
  const hm = t.inicio.slice(11, 16); assert.ok(hm >= '09:00' && t.fim.slice(11, 16) <= '17:00', 'fora da jornada útil');
  // Almoço efetivo resolvido pela plataforma (escala importada > horários configurados > padrão provisório).
  const almocos = [p1, p2].map(p => H.resolver(db(), p, t.inicio.slice(0, 10))).filter(a => a && a.inicio).map(a => [a.inicio, a.fim]);
  assert.equal(almocos.length, 2, 'almoço não resolvido');
  for (const [a, b] of almocos) assert.ok(!(hm < b && t.fim.slice(11, 16) > a), 'choca com almoço');
  assert.ok(t.inicio.slice(0, 10) > D.hoje());
  assert.equal(db().prepare("SELECT COUNT(*) n FROM agendamentos WHERE referencia = ? AND status = 'agendado'").get('treinamento:' + t.id).n, 2);
  // Registro antes da data é recusado (nada é concluído automaticamente nem antecipadamente).
  const cedo = await c.req('POST', `/api/treinamentos/${t.id}/registrar`, { presencas: { [p1.id]: 'presente', [p2.id]: 'presente' }, evidencia: 'Lista de presença assinada (fictícia).' });
  assert.equal(cedo.status, 409);
  // Cancelamento exige motivo e libera os agendamentos.
  assert.equal((await c.req('POST', `/api/treinamentos/${t.id}/cancelar`, {})).status, 400);
  const can = await c.req('POST', `/api/treinamentos/${t.id}/cancelar`, { motivo: 'Teste fictício' }); assert.equal(can.dados.status, 'cancelado');
  assert.equal(db().prepare("SELECT COUNT(*) n FROM agendamentos WHERE referencia = ? AND status = 'agendado'").get('treinamento:' + t.id).n, 0);
});

test('central: registro humano com presença e evidência, reavaliação agendada e evolução só após nova avaliação', async () => {
  const c = cliente(); await c.entrar('admin');
  const [p1, p2, p3] = ativosDe(loja('Loja 2'));
  const comp = db().prepare('SELECT id FROM competencias WHERE ativo = 1 LIMIT 1').get().id;
  const r = await c.req('POST', '/api/treinamentos', { titulo: 'Coletivo fictício', modalidade: 'coletivo', competencia_id: comp, participantes: [p1.id, p2.id, p3.id], duracao_min: 30 });
  assert.equal(r.status, 200, JSON.stringify(r.dados));
  const id = r.dados.id;
  db().exec("DROP TRIGGER trein_realizado_imutavel"); // simula a passagem do tempo: desloca a data para hoje
  db().prepare('UPDATE treinamentos SET inicio = ?, fim = ? WHERE id = ?').run(D.hoje() + 'T10:00', D.hoje() + 'T10:30', id);
  db().exec("CREATE TRIGGER trein_realizado_imutavel BEFORE UPDATE ON treinamentos WHEN OLD.status <> 'programado' BEGIN SELECT RAISE(ABORT, 'treinamento já registrado ou cancelado não pode ser alterado'); END;");
  const pres = { [p1.id]: 'presente', [p2.id]: 'presente', [p3.id]: 'ausente' };
  assert.equal((await c.req('POST', `/api/treinamentos/${id}/registrar`, { presencas: pres, evidencia: 'curta' })).status, 400);
  assert.equal((await c.req('POST', `/api/treinamentos/${id}/registrar`, { presencas: { [p1.id]: 'presente' }, evidencia: 'Lista de presença fictícia.' })).status, 400);
  const ok = await c.req('POST', `/api/treinamentos/${id}/registrar`, { presencas: pres, evidencia: 'Lista de presença fictícia e foto do quadro.', reavaliar_dias: 30 });
  assert.equal(ok.status, 200, JSON.stringify(ok.dados));
  assert.equal(ok.dados.status, 'realizado'); assert.equal(ok.dados.etapa, 'reavaliacao');
  assert.equal(ok.dados.reavaliar_em, D.somarDias(D.hoje(), 30));
  const reav = db().prepare("SELECT COUNT(*) n FROM agendamentos WHERE referencia = ? AND tipo = 'reavaliacao'").get('treinamento:' + id).n;
  assert.equal(reav, 2); // somente presentes
  assert.ok(ok.dados.participantes.every(p => p.evolucao == null)); // sem nova avaliação, não há evolução presumida
  // Registro é definitivo.
  assert.equal((await c.req('POST', `/api/treinamentos/${id}/registrar`, { presencas: pres, evidencia: 'Lista de presença fictícia.' })).status, 409);
  assert.throws(() => db().prepare("UPDATE treinamentos SET titulo = 'x' WHERE id = ?").run(id), /não pode ser alterado/);
  assert.throws(() => db().prepare('DELETE FROM treinamentos WHERE id = ?').run(id), /não são excluídos/);
  const lista = await c.req('GET', '/api/treinamentos?modalidade=coletivo'); assert.ok(lista.dados.some(t => t.id === id));
});

test('central: gerente não programa com participante de outra loja', async () => {
  const c = cliente(); await c.entrar('gerente1');
  const me = await c.req('GET', '/api/eu');
  const outra = db().prepare('SELECT id FROM estabelecimentos WHERE id <> ? LIMIT 1').get(me.dados.usuario.estabelecimento_id).id;
  const [x] = ativosDe(outra), [y] = ativosDe(me.dados.usuario.estabelecimento_id);
  const r = await c.req('POST', '/api/treinamentos', { titulo: 'Indevido', modalidade: 'entre_lojas', participantes: [x.id, y.id] });
  assert.equal(r.status, 403);
});

test('Missão Mundial: objetivos cumpridos (A) e avanço em direção às metas (B) são medidas distintas e coerentes', async () => {
  const c = cliente(); await c.entrar('admin');
  const r = await c.req('GET', '/api/evolution/painel'); assert.equal(r.status, 200);
  const mm = r.dados.missaoMundial;
  const desbloq = mm.desafios.filter(d => d.desbloqueada).length;
  assert.equal(mm.objetivosCumpridos, Math.round(1000 * desbloq / mm.desafios.length) / 10);
  assert.equal(mm.progresso, mm.objetivosCumpridos);
  assert.ok(mm.avancoMeta == null || (mm.avancoMeta >= mm.objetivosCumpridos - 0.1 && mm.avancoMeta <= 100));
  for (const d of mm.desafios) for (const x of d.porLoja) { if (x.cumpriu) assert.equal(x.avanco, 100); if (x.avanco != null) assert.ok(x.avanco >= 0 && x.avanco <= 100); }
  assert.equal(mm.trofeuUniao.conquistado, desbloq === mm.desafios.length);
  assert.equal(mm.lema, 'Juntos Somos Mais Fortes, Unidos Somos Invencíveis');
});

test('equipes: API traz comparativo por faixa, com rótulos Equipe A/B', async () => {
  const c = cliente(); await c.entrar('admin');
  const r = await c.req('GET', `/api/equipes/sugestao?estabelecimento_id=${loja('Loja 1')}&data=${D.hoje()}`);
  assert.equal(r.status, 200);
  assert.deepEqual(r.dados.times.map(t => t.rotulo), ['Equipe A', 'Equipe B']);
  assert.equal(r.dados.comparativo.length, 2); assert.ok('efetiva' in r.dados.comparativo[0] && 'teorica' in r.dados.comparativo[0]);
  assert.ok(!JSON.stringify(r.dados).match(/\bTime [12]\b/));
});

test('linha do tempo inclui certificações emitidas', async () => {
  const c = cliente(); await c.entrar('admin');
  const cert = db().prepare("SELECT funcionario_id FROM certificados WHERE status = 'emitido' LIMIT 1").get();
  if (!cert) return; // base sem certificado emitido
  const r = await c.req('GET', `/api/funcionarios/${cert.funcionario_id}/historico`);
  assert.equal(r.status, 200);
  assert.ok(r.dados.itens.some(i => i.tipo === 'certificacao'));
});
