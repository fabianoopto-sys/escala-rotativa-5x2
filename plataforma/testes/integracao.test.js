'use strict';
// Integração ponta a ponta via HTTP: servidor real, base de demonstração em memória (dados fictícios).
const test = require('node:test');
const assert = require('node:assert/strict');
const { iniciar } = require('../servidor');
const { SENHAS_DEMO } = require('../seed/demo');
const D = require('../src/util/datas');

let app, base;
test.before(async () => { app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: true, agendador: false, silencioso: true }); base = `http://127.0.0.1:${app.porta}`; });
test.after(() => app.parar());

// Cliente com cookie de sessão e token CSRF.
function cliente() {
  const c = { cookie: '', csrf: '' };
  c.req = async (metodo, url, corpo, extra = {}) => {
    const h = { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(extra.headers || {}) };
    let body;
    if (corpo instanceof Buffer || typeof corpo === 'string') body = corpo;
    else if (corpo !== undefined) { body = JSON.stringify(corpo); h['Content-Type'] = 'application/json'; }
    const r = await fetch(base + url, { method: metodo, headers: h, body, redirect: 'manual' });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const tipo = r.headers.get('content-type') || '';
    const dados = tipo.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
    return { status: r.status, dados, headers: r.headers };
  };
  c.entrar = async (login, senha) => { const r = await c.req('POST', '/api/login', { login, senha }); assert.equal(r.status, 200, JSON.stringify(r.dados)); c.csrf = r.dados.csrf; return r; };
  return c;
}
const db = () => app.db;
const idDe = nome => db().prepare('SELECT id FROM funcionarios WHERE nome = ?').get(nome).id;

test('cabeçalhos de segurança e API sem sessão', async () => {
  const c = cliente();
  const r = await c.req('GET', '/api/funcionarios');
  assert.equal(r.status, 401);
  assert.match(r.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
});

test('login: senha errada, bloqueio após 5 falhas e cookie HttpOnly', async () => {
  const c = cliente();
  for (let i = 0; i < 5; i++) assert.equal((await c.req('POST', '/api/login', { login: 'hugo', senha: 'errada-123456' })).status, 401);
  const r = await c.req('POST', '/api/login', { login: 'hugo', senha: SENHAS_DEMO.hugo });
  assert.equal(r.status, 429, 'conta deveria estar bloqueada temporariamente');
  db().prepare("UPDATE usuarios SET falhas = 0, bloqueado_ate = NULL WHERE login = 'hugo'").run();
  require('../src/auth').limparLimites('hugo'); // o bloqueio login+aparelho fica em memória
  const ok = await c.req('POST', '/api/login', { login: 'hugo', senha: SENHAS_DEMO.hugo });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
});

test('CSRF obrigatório em ações autenticadas', async () => {
  const c = cliente(); await c.entrar('admin', SENHAS_DEMO.admin);
  const tok = c.csrf; c.csrf = '';
  assert.equal((await c.req('POST', '/api/alertas/gerar', {})).status, 403, 'sem token: recusado');
  c.csrf = 'x'.repeat(tok.length);
  assert.equal((await c.req('POST', '/api/alertas/gerar', {})).status, 403, 'token errado: recusado');
  c.csrf = tok;
  assert.equal((await c.req('POST', '/api/alertas/gerar', {})).status, 200);
  assert.equal((await c.req('GET', '/api/funcionarios')).status, 200, 'leitura (GET) protegida por SameSite=Strict');
});

test('permissões: funcionário não vê outros, gerente fica na própria loja', async () => {
  const carla = cliente(); await carla.entrar('carla', SENHAS_DEMO.carla);
  assert.equal((await carla.req('GET', `/api/funcionarios/${idDe('Diego Demo')}`)).status, 403);
  assert.equal((await carla.req('GET', '/api/funcionarios')).status, 403);
  const pass = await carla.req('GET', '/api/meu/passaporte');
  assert.equal(pass.status, 200);
  assert.equal(pass.dados.funcionario.nome, 'Carla Demo');
  const ger = cliente(); await ger.entrar('gerente1', SENHAS_DEMO.gerente1);
  const lista = await ger.req('GET', '/api/funcionarios');
  assert.ok(lista.dados.length > 0 && lista.dados.every(f => f.estabelecimento_nome !== 'Loja 2'), 'gerente da Loja 1 não pode listar a Loja 2');
  assert.equal((await ger.req('GET', `/api/funcionarios/${idDe('Nina Demo')}`)).status, 403);
  assert.equal((await ger.req('POST', '/api/certificados', {})).status, 403, 'só admin emite certificado');
  // Certificado de outra pessoa não pode ser baixado pelo funcionário.
  const num = db().prepare('SELECT numero FROM certificados LIMIT 1').get().numero;
  assert.equal((await carla.req('GET', `/api/meu/certificados/${num}/pdf`)).status, 403);
});

test('fluxo do quiosque: autoavaliação → prova → correção → plano → agendamento, sem expor gabarito', async () => {
  const ger = cliente(); await ger.entrar('gerente1', SENHAS_DEMO.gerente1);
  const carlaId = idDe('Carla Demo');
  const prova = db().prepare("SELECT id FROM provas WHERE funcionario_id = ? AND status = 'disponivel'").get(carlaId);
  assert.ok(prova, 'a demonstração deixa uma prova disponível para Carla');
  const s = await ger.req('POST', '/api/sessoes-avaliacao', { funcionario_id: carlaId, prova_id: prova.id });
  assert.equal(s.status, 200, JSON.stringify(s.dados));
  assert.match(s.dados.codigo, /^\d{8}$/);
  const q = cliente();
  assert.equal((await q.req('POST', '/api/quiosque/entrar', { codigo: s.dados.codigo, senha: 'errada-0000' })).status, 401);
  const ent = await q.req('POST', '/api/quiosque/entrar', { codigo: s.dados.codigo, senha: SENHAS_DEMO.carla });
  assert.equal(ent.status, 200); q.csrf = ent.dados.csrf;
  // Sessão de quiosque não acessa a área administrativa nem a área do funcionário.
  assert.equal((await q.req('GET', '/api/meu/passaporte')).status, 403);
  // O mesmo código não pode ser reutilizado.
  assert.equal((await cliente().req('POST', '/api/quiosque/entrar', { codigo: s.dados.codigo, senha: SENHAS_DEMO.carla })).status, 401);
  const est = await q.req('GET', '/api/quiosque/estado');
  assert.equal(est.status, 200); assert.equal(est.dados.nome, 'Carla');
  assert.equal((await q.req('POST', '/api/quiosque/prova/iniciar')).status, 409, 'prova bloqueada antes da autoavaliação');
  // Com o instrumento da Metodologia de Autoconhecimento aprovado (demonstração), a etapa usa o novo questionário (imutável após o envio).
  const ak = est.dados.autoconhecimento;
  assert.ok(ak && ak.ativo, 'quiosque usa o instrumento aprovado');
  const resp = Object.fromEntries(ak.competencias.flatMap(c => c.itens.map((it, i) => [it.id, i === 0 ? 'sem_oportunidade' : 3])));
  assert.equal((await q.req('POST', '/api/quiosque/autoconhecimento', { respostas: resp })).status, 200);
  assert.equal((await q.req('POST', '/api/quiosque/autoconhecimento', { respostas: resp })).status, 409, 'sem alteração retroativa');
  const ini = await q.req('POST', '/api/quiosque/prova/iniciar');
  assert.equal(ini.status, 200);
  const txt = JSON.stringify(ini.dados);
  assert.ok(!/gabarito|justificativa/.test(txt), 'o navegador não pode receber gabarito nem justificativa antes da finalização');
  const reais = JSON.parse(db().prepare('SELECT itens FROM provas WHERE id = ?').get(prova.id).itens);
  // Responde metade certo; reenvio da mesma resposta não duplica.
  for (let i = 0; i < reais.length; i++) {
    const it = reais[i], certo = i % 2 === 0;
    const resp = it.tipo === 'vf' ? (certo ? it.gabarito : !it.gabarito) : (certo ? it.gabarito : (it.gabarito + 1) % it.alternativas.length);
    assert.equal((await q.req('PUT', '/api/quiosque/prova/resposta', { item: i, resposta: resp })).status, 200);
  }
  await q.req('PUT', '/api/quiosque/prova/resposta', { item: 0, resposta: reais[0].gabarito });
  // Interrupção e retomada: iniciar de novo devolve as respostas já salvas.
  const retomada = await q.req('POST', '/api/quiosque/prova/iniciar');
  assert.equal(Object.keys(retomada.dados.respostas).length, reais.length);
  const fim = await q.req('POST', '/api/quiosque/prova/finalizar');
  assert.equal(fim.status, 200, JSON.stringify(fim.dados));
  assert.equal(fim.dados.jaFinalizada, false);
  assert.ok(fim.dados.nota > 30 && fim.dados.nota < 70, `nota esperada perto de 50, veio ${fim.dados.nota}`);
  assert.ok(fim.dados.plano, 'plano de desenvolvimento gerado');
  // Reenvio (duplo clique / rede instável): idempotente.
  const fim2 = await q.req('POST', '/api/quiosque/prova/finalizar');
  assert.equal(fim2.dados.jaFinalizada, true);
  assert.equal(fim2.dados.nota, fim.dados.nota);
  assert.equal(db().prepare('SELECT COUNT(*) n FROM planos WHERE prova_id = ?').get(prova.id).n, 1);
  // Alterar resposta depois de finalizar é recusado e a nota é imutável no banco.
  assert.equal((await q.req('PUT', '/api/quiosque/prova/resposta', { item: 1, resposta: reais[1].gabarito })).status, 409);
  assert.throws(() => db().prepare('UPDATE provas SET nota = 100 WHERE id = ?').run(prova.id));
  const ag = db().prepare('SELECT COUNT(*) n FROM agendamentos WHERE funcionario_id = ?').get(carlaId).n;
  assert.ok(ag >= 1, 'estudo/reavaliação agendados');
  assert.equal((await q.req('POST', '/api/quiosque/encerrar')).status, 200);
  assert.equal((await q.req('GET', '/api/quiosque/estado')).status, 401);
});

test('certificados: numeração sequencial sem duplicidade, PDF válido e validação pública mínima', async () => {
  const adm = cliente(); await adm.entrar('admin', SENHAS_DEMO.admin);
  const fid = idDe('Gabi Demo');
  const corpo = { funcionario_id: fid, titulo: 'Atendimento — Módulo 2 (demonstração)', categoria: 'atendimento', natureza: 'conclusao', carga_horaria: 3, concluido_em: '2026-11-30' };
  const rs = await Promise.all(Array.from({ length: 8 }, () => adm.req('POST', '/api/certificados', corpo)));
  const nums = rs.map(r => { assert.equal(r.status, 200, JSON.stringify(r.dados)); return r.dados.numero; });
  assert.equal(new Set(nums).size, 8, 'números únicos mesmo em emissões simultâneas');
  for (const n of nums) assert.match(n, /^AM-\d{4}-\d{6}$/);
  const pdf = await adm.req('GET', `/api/certificados/${nums[0]}/pdf`);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.dados.subarray(0, 5).toString(), '%PDF-');
  assert.match(pdf.dados.subarray(-8).toString(), /%%EOF/);
  const tok = db().prepare('SELECT token FROM certificados WHERE numero = ?').get(nums[0]).token;
  const v = await cliente().req('GET', `/api/validar/${tok}`);
  assert.equal(v.status, 200);
  assert.equal(v.dados.numero, nums[0]);
  assert.ok(!('funcionario_id' in v.dados) && !('token' in v.dados), 'validação pública expõe só o mínimo');
  assert.equal((await cliente().req('GET', '/api/validar/token-inexistente')).dados.valido, false);
  // Cancelamento exige justificativa; certificado não pode ser apagado.
  assert.equal((await adm.req('POST', `/api/certificados/${nums[1]}/eventos`, { evento: 'cancelamento' })).status, 400);
  assert.equal((await adm.req('POST', `/api/certificados/${nums[1]}/eventos`, { evento: 'cancelamento', justificativa: 'Emitido em duplicidade (teste)' })).status, 200);
  assert.equal((await cliente().req('GET', `/api/validar/${db().prepare('SELECT token FROM certificados WHERE numero = ?').get(nums[1]).token}`)).dados.status, 'cancelado');
  assert.throws(() => db().prepare('DELETE FROM certificados WHERE numero = ?').run(nums[2]));
});

test('férias: simulação com alertas e bloqueio de programação inválida', async () => {
  const adm = cliente(); await adm.entrar('admin', SENHAS_DEMO.admin);
  const fid = idDe('Elisa Demo');
  const sit = await adm.req('GET', `/api/ferias/funcionario/${fid}`);
  assert.equal(sit.status, 200, JSON.stringify(sit.dados));
  // Início em véspera de feriado (24/12) deve ser recusado (art. 134, §3º).
  const periodo = db().prepare("SELECT p.id FROM periodos_aquisitivos p WHERE p.funcionario_id = ? AND NOT EXISTS (SELECT 1 FROM ferias f WHERE f.periodo_id = p.id) ORDER BY p.inicio LIMIT 1").get(fid);
  assert.ok(periodo, 'Elisa tem período em aberto na demonstração');
  const ruim = await adm.req('POST', '/api/ferias/simular', { funcionario_id: fid, periodo_id: periodo.id, inicio: '2026-12-24', dias: 20 });
  assert.equal(ruim.status, 200);
  assert.ok(ruim.dados.erros.length > 0, 'véspera de feriado deve gerar erro');
  const r = await adm.req('POST', '/api/ferias', { funcionario_id: fid, periodo_id: periodo.id, inicio: '2026-12-24', dias: 20 });
  assert.equal(r.status, 422);
  // Início válido: segunda-feira com mais de 30 dias de antecedência (art. 135), calculada a partir de hoje.
  let inicioBom = D.somarDias(D.hoje(), 40); while (D.diaSemana(inicioBom) !== 1) inicioBom = D.somarDias(inicioBom, 1);
  const bom = await adm.req('POST', '/api/ferias/simular', { funcionario_id: fid, periodo_id: periodo.id, inicio: inicioBom, dias: 30 });
  assert.deepEqual(bom.dados.erros, [], JSON.stringify(bom.dados.erros));
});

test('importação inválida não grava nada', async () => {
  const adm = cliente(); await adm.entrar('admin', SENHAS_DEMO.admin);
  const antes = db().prepare('SELECT COUNT(*) n FROM ferias').get().n;
  const csv = 'nome;inicio;dias\nPessoa Inexistente;31/02/2027;45\n';
  const r = await adm.req('POST', '/api/ferias/importar?aplicar=1', Buffer.from(csv), { headers: { 'X-Arquivo-Nome': 'ferias.csv', 'Content-Type': 'text/csv' } });
  assert.ok([200, 400, 422].includes(r.status));
  assert.equal(db().prepare('SELECT COUNT(*) n FROM ferias').get().n, antes);
});

test('relatório de equipe não traz notas individuais; auditoria é imutável', async () => {
  const ger = cliente(); await ger.entrar('gerente1', SENHAS_DEMO.gerente1);
  const r = await ger.req('GET', '/api/relatorios/equipe');
  assert.equal(r.status, 200);
  assert.ok(!/"nota"/.test(JSON.stringify(r.dados)), 'sem notas individuais no relatório de equipe');
  assert.ok(db().prepare('SELECT COUNT(*) n FROM auditoria').get().n > 0);
  assert.throws(() => db().prepare('DELETE FROM auditoria').run());
  assert.throws(() => db().prepare("UPDATE auditoria SET acao = 'x'").run());
});

test('comunicação: falha temporária com novas tentativas e sem duplicidade', async () => {
  const { SimuladorWhatsApp, enfileirar, processarFila } = require('../src/modulos/comunicacao');
  const fid = idDe('Carla Demo');
  db().prepare("UPDATE notificacoes SET status = 'cancelada' WHERE status IN ('pendente', 'falhou', 'aguardando_janela')").run();
  enfileirar(db(), { funcionarioId: fid, modelo: 'certificado', chave: 'teste:retry' });
  enfileirar(db(), { funcionarioId: fid, modelo: 'certificado', chave: 'teste:retry' });
  assert.equal(db().prepare("SELECT COUNT(*) n FROM notificacoes WHERE chave = 'teste:retry'").get().n, 1);
  const sim = new SimuladorWhatsApp({ falharVezes: 1 });
  const t0 = new Date();
  await processarFila(db(), sim, { agoraIso: t0.toISOString(), horaLocal: '10:00' });
  let n = db().prepare("SELECT * FROM notificacoes WHERE chave = 'teste:retry'").get();
  assert.notEqual(n.status, 'enviada');
  await processarFila(db(), sim, { agoraIso: new Date(t0.getTime() + 10 * 60e3).toISOString(), horaLocal: '10:10' });
  n = db().prepare("SELECT * FROM notificacoes WHERE chave = 'teste:retry'").get();
  assert.equal(n.status, 'enviada');
  // Fora da janela de envio, aguarda.
  enfileirar(db(), { funcionarioId: fid, modelo: 'certificado', chave: 'teste:janela' });
  await processarFila(db(), new SimuladorWhatsApp(), { agoraIso: new Date().toISOString(), horaLocal: '22:30' });
  assert.notEqual(db().prepare("SELECT status FROM notificacoes WHERE chave = 'teste:janela'").get().status, 'enviada');
});

test('backup gera arquivo íntegro que pode ser reaberto', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { backup, abrir } = require('../src/db');
  const destino = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-')), 'copia.db');
  backup(db(), destino);
  const copia = abrir(destino);
  assert.equal(copia.prepare('SELECT COUNT(*) n FROM funcionarios').get().n, db().prepare('SELECT COUNT(*) n FROM funcionarios').get().n);
  assert.equal(copia.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  copia.close();
});
