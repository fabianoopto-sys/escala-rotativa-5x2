'use strict';
// BETA 0.8 — Jornada padrão das semanas normais (provisória, sem retroatividade) e fluxos integrados do comando mestre.
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir, novoId, agora } = require('../src/db');
const { popular } = require('../seed/demo');
const H = require('../src/modulos/horarios');
const DISP = require('../src/modulos/disponibilidade');

function base() { const db = abrir(':memory:'); popular(db); return db; }
const lojas = db => db.prepare('SELECT id FROM estabelecimentos ORDER BY nome').all().map(l => l.id);
function pessoaSemJornada(db, equipe = '1') {
  const f = db.prepare('SELECT empresa_id, estabelecimento_id, funcao_id FROM funcionarios LIMIT 1').get(), id = novoId();
  db.prepare('INSERT INTO funcionarios (id, empresa_id, estabelecimento_id, nome, funcao_id, admissao, time_almoco, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, f.empresa_id, f.estabelecimento_id, 'Pessoa Fictícia Sem Jornada', f.funcao_id, '2026-01-05', equipe, agora(), agora());
  return db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(id);
}

test('jornada padrão: 08h–18h, 96 min, 8h24 por dia e 42h em cinco dias; barras derivadas dos dados', () => {
  const db = base(), j = H.jornadaPadrao(db);
  assert.equal(j.jornadaDiariaMin, 8 * 60 + 24); assert.equal(j.jornadaSemanalMin, 42 * 60);
  assert.equal(j.vigencia_inicio, '2026-12-16'); assert.equal(j.provisorio, true);
  assert.deepEqual(j.coberturaEquipes.map(f => [f.inicio, f.fim, f.atendem.join('')]), [
    ['08:00', '11:00', '12'], ['11:00', '12:36', '2'], ['12:36', '14:12', '1'], ['14:12', '18:00', '12']]);
  // Coerência: a faixa de cada equipe tem exatamente o intervalo; fora da jornada ou divergente é recusado.
  assert.throws(() => H.validarJornada({ ...j, equipes: { '1': '11:00-12:00', '2': '12:36-14:12' } }), /não corresponde/);
  assert.throws(() => H.validarJornada({ ...j, equipes: { '1': '07:00-08:36', '2': '12:36-14:12' } }), /fora da jornada/);
  assert.throws(() => H.validarJornada({ ...j, intervaloMin: 10 }), /entre 30 e 180/);
});

test('jornada padrão: faixas criadas uma vez por loja, com vigência futura e sem retroatividade', () => {
  const db = base();
  H.garantirPadraoJornada(db); H.garantirPadraoJornada(db);
  for (const l of lojas(db)) {
    const fx = db.prepare("SELECT equipe, inicio, fim, provisorio FROM horarios_almoco WHERE estabelecimento_id = ? AND vigencia_inicio = '2026-12-16' ORDER BY equipe").all(l);
    assert.deepEqual(fx.map(x => [x.equipe, x.inicio, x.fim, x.provisorio]), [['1', '11:00', '12:36', 1], ['2', '12:36', '14:12', 1]]);
  }
  const f = pessoaSemJornada(db, '1');
  assert.equal(H.resolver(db, f, '2026-12-15').inicio, '11:00'); assert.equal(H.resolver(db, f, '2026-12-15').fim, '13:00', 'antes da vigência: regra anterior');
  const depois = H.resolver(db, f, '2026-12-16'); assert.equal(depois.fim, '12:36'); assert.equal(depois.provisorio, true);
  const b = pessoaSemJornada(db, '2'); assert.deepEqual([H.resolver(db, b, '2027-01-04').inicio, H.resolver(db, b, '2027-01-04').fim], ['12:36', '14:12']);
  // Escala validada prevalece sobre o padrão.
  assert.equal(H.resolverJornada(db, f, '2027-01-04', { entrada: '09:00', saida: '19:00' }).origem, 'escala');
  assert.equal(H.resolverJornada(db, f, '2026-12-01'), null, 'sem jornada antes da vigência');
});

test('disponibilidade usa o padrão provisório só dentro da vigência e nunca o confirma', () => {
  const db = base(); H.garantirPadraoJornada(db);
  const f = pessoaSemJornada(db, '1');
  const antes = DISP.consultar(db, f.id, '2026-12-14T09:00', '2026-12-14T09:30', { hoje: '2026-12-10' });
  assert.equal(antes.estado, 'insuficiente');
  const depois = DISP.consultar(db, f.id, '2027-01-05T09:00', '2027-01-05T09:30', { hoje: '2026-12-10' });
  assert.notEqual(depois.estado, 'confirmada'); assert.ok(depois.motivos.some(m => /padrão provisória/.test(m)), JSON.stringify(depois));
  const almoco = DISP.consultar(db, f.id, '2027-01-05T11:30', '2027-01-05T12:00', { hoje: '2026-12-10' });
  assert.equal(almoco.estado, 'conflito'); assert.ok(almoco.motivos.some(m => /almoço \(11:00–12:36/.test(m)));
  const fora = DISP.consultar(db, f.id, '2027-01-05T18:00', '2027-01-05T18:30', { hoje: '2026-12-10' });
  assert.ok(fora.motivos.some(m => /Fora da jornada \(08:00–18:00\)/.test(m)));
});

// ---------- Implantação inicial e separação demonstração × produção ----------
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { iniciar } = require('../servidor');
const IMP = require('../src/modulos/implantacao');
function clienteHttp(base) {
  const c = { cookie: '', csrf: '' };
  c.req = async (m, u, corpo) => { const hd = { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) };
    const r = await fetch(base + u, { method: m, headers: hd, body: corpo ? JSON.stringify(corpo) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    return { status: r.status, dados: await r.json() }; };
  c.entrar = async (l, s) => { const r = await c.req('POST', '/api/login', { login: l, senha: s }); if (r.status === 200) c.csrf = r.dados.csrf; return r; };
  return c;
}

test('implantação: base de produção vazia exige token de uso único; estrutura em rascunho; sem dados nem senhas de demonstração', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm_imp_'));
  const app = await iniciar({ porta: 0, arquivoBanco: path.join(dir, 'plataforma.db'), agendador: false, silencioso: true });
  try {
    const c = clienteHttp(`http://127.0.0.1:${app.porta}`);
    assert.deepEqual((await c.req('GET', '/api/implantacao/estado')).dados, { necessaria: true, demo: false });
    const token = fs.readFileSync(path.join(dir, 'TOKEN_IMPLANTACAO.txt'), 'utf8').split('\n')[1].trim();
    const corpo = s => ({ token, empresa: { nome: 'Empresa Fictícia' }, lojas: [{ nome: 'Unidade A' }, { nome: 'Unidade B' }], admin: { nome: 'Administração Fictícia', login: 'gestor', senha: s } });
    assert.equal((await c.req('POST', '/api/implantacao/iniciar', { ...corpo('SenhaForte2027x'), token: 'errado' })).status, 403);
    assert.equal((await c.req('POST', '/api/implantacao/iniciar', corpo('demo-admin-2026'))).status, 400, 'senha de demonstração recusada');
    assert.equal((await c.req('POST', '/api/implantacao/iniciar', corpo('curta1'))).status, 400);
    const ok = await c.req('POST', '/api/implantacao/iniciar', corpo('SenhaForte2027x')); assert.equal(ok.status, 200, JSON.stringify(ok.dados));
    assert.ok(!fs.existsSync(path.join(dir, 'TOKEN_IMPLANTACAO.txt')), 'token apagado após o uso');
    assert.equal((await c.req('POST', '/api/implantacao/iniciar', corpo('SenhaForte2027x'))).status, 409, 'uso único');
    const db = app.db;
    assert.equal(db.prepare('SELECT COUNT(*) n FROM funcionarios').get().n, 0, 'nenhum funcionário fictício');
    assert.equal(db.prepare("SELECT COUNT(*) n FROM questoes WHERE status = 'aprovado'").get().n, 0, 'conteúdo sempre em rascunho');
    assert.equal(db.prepare("SELECT COUNT(*) n FROM usuarios").get().n, 1);
    assert.deepEqual(db.prepare('SELECT nome FROM estabelecimentos ORDER BY ordem').all().map(e => e.nome), ['Unidade A', 'Unidade B']);
    assert.equal((await c.entrar('admin', 'demo-admin-2026')).status, 401, 'credenciais de demonstração não existem em produção');
    assert.equal((await c.entrar('gestor', 'SenhaForte2027x')).status, 200);
    // Assistente: etapas, justificativas e ativação só com confirmação.
    let s = (await c.req('GET', '/api/implantacao')).dados; assert.equal(s.ativa, false); assert.ok(s.faltam.length > 3);
    assert.equal((await c.req('POST', '/api/implantacao/etapas/calendario', { situacao: 'concluida' })).status, 400, 'sem evidência exige descrição');
    assert.equal((await c.req('POST', '/api/implantacao/etapas/horarios', { situacao: 'provisoria', observacao: 'curta' })).status, 400);
    assert.equal((await c.req('POST', '/api/implantacao/ativar', { confirmacao: 'ATIVAR' })).status, 409, 'pendências impedem a ativação');
    for (const e of s.etapas.filter(x => x.obrigatoria)) {
      const r = await c.req('POST', `/api/implantacao/etapas/${e.id}`, { situacao: 'provisoria', observacao: 'Aguardando dados reais da empresa (teste).' }); assert.equal(r.status, 200, e.id);
    }
    assert.equal((await c.req('POST', '/api/implantacao/ativar', { confirmacao: 'sim' })).status, 400);
    s = (await c.req('POST', '/api/implantacao/ativar', { confirmacao: 'ATIVAR' })).dados; assert.equal(s.ativa, true);
    // Usuário criado depois não pode usar senha de demonstração.
    const r1 = await c.req('POST', '/api/usuarios', { login: 'x1', nome: 'X', senha: 'demo-gerente-2026', papel: 'gerente', estabelecimento_id: app.db.prepare('SELECT id FROM estabelecimentos LIMIT 1').get().id });
    assert.equal(r1.status, 400); assert.match(r1.dados.erro, /demonstração/);
  } finally { await app.parar(); }
  // Reabrir a mesma base: implantação não é mais necessária e nenhum token novo é gerado.
  const app2 = await iniciar({ porta: 0, arquivoBanco: path.join(dir, 'plataforma.db'), agendador: false, silencioso: true });
  try { assert.ok(!fs.existsSync(path.join(dir, 'TOKEN_IMPLANTACAO.txt'))); assert.equal((await clienteHttp(`http://127.0.0.1:${app2.porta}`).req('GET', '/api/implantacao/estado')).dados.necessaria, false); }
  finally { await app2.parar(); }
  // Base de produção não abre como demonstração (o reset da demonstração nunca atinge a produção).
  await assert.rejects(async () => iniciar({ porta: 0, arquivoBanco: path.join(dir, 'plataforma.db'), demo: true, agendador: false, silencioso: true }), /PRODUÇÃO/);
});

test('separação: base de demonstração não abre como produção; senha de demonstração recusada em produção', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm_sep_'));
  const demo = await iniciar({ porta: 0, arquivoBanco: path.join(dir, 'demonstracao.db'), demo: true, agendador: false, silencioso: true }); await demo.parar();
  await assert.rejects(async () => iniciar({ porta: 0, arquivoBanco: path.join(dir, 'demonstracao.db'), agendador: false, silencioso: true }), /DEMONSTRAÇÃO/);
  // Base de produção antiga (sem marcador) com um usuário que usa senha de demonstração: login recusado.
  const db = abrir(path.join(dir, 'prod.db')); require('../seed/base').carregarBase(db);
  require('../src/auth').criarUsuario(db, { login: 'antigo', nome: 'Antigo', senha: 'demo-admin-2026', papel: 'admin' }); db.close();
  const app = await iniciar({ porta: 0, arquivoBanco: path.join(dir, 'prod.db'), agendador: false, silencioso: true });
  try { assert.equal((await clienteHttp(`http://127.0.0.1:${app.porta}`).entrar('antigo', 'demo-admin-2026')).status, 403); assert.equal(require('../src/db').obterConfig(app.db, 'ambiente_base'), 'producao'); }
  finally { await app.parar(); }
  assert.equal(IMP.senhaDeDemonstracao('demo-func-2026'), true);
});

test('reset da demonstração: só no modo demo, só demonstracao.db e só se marcada como demonstração', async () => {
  const { resetarDemonstracao } = require('../servidor');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm_reset_'));
  assert.throws(() => resetarDemonstracao(path.join(dir, 'plataforma.db'), true), /só é permitido/);
  assert.throws(() => resetarDemonstracao(path.join(dir, 'demonstracao.db'), false), /só é permitido/);
  // Arquivo chamado demonstracao.db mas com base de produção dentro: recusado.
  const p = abrir(path.join(dir, 'demonstracao.db')); require('../src/db').gravarConfig(p, 'ambiente_base', 'producao'); p.close();
  assert.throws(() => resetarDemonstracao(path.join(dir, 'demonstracao.db'), true), /recusado/);
  assert.ok(fs.existsSync(path.join(dir, 'demonstracao.db')));
  const d = abrir(path.join(dir, 'demonstracao.db')); require('../src/db').gravarConfig(d, 'ambiente_base', 'demonstracao'); d.close();
  resetarDemonstracao(path.join(dir, 'demonstracao.db'), true);
  assert.ok(!fs.existsSync(path.join(dir, 'demonstracao.db')));
  // Base legada sem marca (§9 RC1): exige TODAS as evidências; coincidência de logins não basta.
  const { DatabaseSync } = require('node:sqlite'), { hashSenha } = require('../src/auth'), { SENHAS_DEMO: SD } = require('../seed/demo');
  const arq = path.join(dir, 'demonstracao.db'), apagar = () => { for (const s of ['', '-wal', '-shm']) fs.rmSync(arq + s, { force: true }); };
  const legada = (logins, { senha = l => SD[l] || 'Senha-Real-2026', funcionarios = ['Carla Demo'] } = {}) => {
    const x = abrir(arq); require('../seed/base').carregarBase(x);
    const e = x.prepare('SELECT id, empresa_id FROM estabelecimentos LIMIT 1').get();
    for (const l of logins) x.prepare("INSERT INTO usuarios (id, login, nome, senha_hash, papel, criado_em) VALUES (?,?,?,?,?,?)").run(novoId(), l, l, hashSenha(senha(l)), 'admin', agora());
    for (const n of funcionarios) x.prepare("INSERT INTO funcionarios (id, empresa_id, estabelecimento_id, nome, criado_em, atualizado_em) VALUES (?,?,?,?,?,?)").run(novoId(), e.empresa_id, e.id, n, agora(), agora());
    x.close(); const y = new DatabaseSync(arq); y.prepare("DELETE FROM config WHERE chave = 'ambiente_base'").run(); y.close(); };
  legada(['admin', 'pessoa.real']);
  assert.throws(() => resetarDemonstracao(arq, true), /usuários que não são de demonstração/, 'usuário não demonstrativo: recusado');
  apagar(); legada(['admin', 'carla'], { senha: () => 'Senha-Trocada-2026' });
  assert.throws(() => resetarDemonstracao(arq, true), /senhas de demonstração foram trocadas/, 'logins iguais, senhas trocadas: recusado');
  apagar(); legada(['admin', 'carla'], { funcionarios: ['Carla Demo', 'Pessoa Sem Sufixo'] });
  assert.throws(() => resetarDemonstracao(arq, true), /funcionários sem nome fictício/, 'funcionário possivelmente real: recusado');
  assert.ok(fs.existsSync(arq), 'dados preservados em caso ambíguo');
  apagar(); legada(['admin', 'carla']);
  const copia = resetarDemonstracao(arq, true);
  assert.ok(fs.existsSync(copia), 'cópia de segurança guardada antes de remover');
  assert.equal(new DatabaseSync(copia, { readOnly: true }).prepare('SELECT COUNT(*) n FROM usuarios').get().n, 2);
  assert.ok(!fs.existsSync(path.join(dir, 'demonstracao.db')));
});
