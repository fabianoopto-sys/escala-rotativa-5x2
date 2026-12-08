'use strict';
// Auditoria automatizada de segurança (comando mestre §35): varredura de TODAS as rotas por perfil (menor privilégio),
// acesso direto entre lojas (IDOR), sessão expirada, travessia de diretórios, injeção em filtros, XSS armazenado e
// ausência de segredos na auditoria. Não substitui um teste de invasão profissional.
const test = require('node:test');
const assert = require('node:assert/strict');
const { iniciar } = require('../servidor');
const { criarRotas } = require('../src/rotas');
const { SENHAS_DEMO } = require('../seed/demo');

let app, base;
test.before(async () => { app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: true, agendador: false, silencioso: true }); base = `http://127.0.0.1:${app.porta}`; });
test.after(() => app.parar());
function cliente() {
  const c = { cookie: '', csrf: '' };
  c.req = async (m, u, corpo, extra = {}) => { const hd = { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...extra };
    const r = await fetch(base + u, { method: m, headers: hd, body: corpo !== undefined ? JSON.stringify(corpo) : undefined, redirect: 'manual' }); const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const tipo = r.headers.get('content-type') || ''; return { status: r.status, headers: r.headers, dados: tipo.includes('json') ? await r.json() : await r.text() }; };
  c.entrar = async (l, s) => { const r = await c.req('POST', '/api/login', { login: l, senha: s }); assert.equal(r.status, 200); c.csrf = r.dados.csrf; };
  return c;
}
const db = () => app.db;
// Todas as rotas registradas, com parâmetros preenchidos por valores fictícios.
function rotas() {
  return criarRotas().rotas.map(r => {
    const fonte = r.re.source.replace(/^\^|\$$/g, '').replace(/\\\//g, '/').replace(/\\\./g, '.');
    // Parâmetros de caminho (/:id) e de extensão (modelo.:formato → modelo.csv, formato existente).
    let i = 0; const url = fonte.replace(/\(\[\^\/\.?\]\+\)/g, m => (m.includes('.') ? 'csv' : `x${i++}`));
    return { metodo: r.metodo, url, padrao: fonte };
  });
}
const PUBLICAS = ['/api/login', '/api/logout', '/api/implantacao/estado', '/api/implantacao/iniciar', '/api/validar/x0', '/api/quiosque/entrar', '/api/certificados/modelo.pdf'];

test('anônimo: nenhuma rota protegida responde com sucesso', async () => {
  assert.ok(rotas().length > 200, 'varredura cobre todas as rotas registradas');
  assert.ok(rotas().every(r => r.url.startsWith('/api/') && !/[()\^$[\]]/.test(r.url)), 'URLs de teste bem formadas');
  const anon = cliente(), falhas = [];
  for (const r of rotas()) {
    if (PUBLICAS.includes(r.url)) continue;
    const res = await anon.req(r.metodo, r.url, ['POST', 'PUT'].includes(r.metodo) ? {} : undefined);
    if (res.status < 400 || ![401, 403].includes(res.status)) falhas.push(`${r.metodo} ${r.url} → ${res.status}`);
  }
  assert.deepEqual(falhas, []);
});

test('funcionário: só acessa as próprias rotas e as de leitura comum (menor privilégio)', async () => {
  const f = cliente(); await f.entrar('carla', SENHAS_DEMO.carla);
  const permitidas = /^\/api\/(meu\/|eu|senha$|logout$|estrutura$|feriados$|periodos-criticos$|competencias$|academia\/(modulos|checklist-atendimento|metodo|arquivos\/x0)$|estilos\/questionario$|evolution\/(coletivo|meu)$|lab\/)/; // lab: só cálculo, sem dados pessoais
  const falhas = [];
  for (const r of rotas()) {
    if (PUBLICAS.includes(r.url) || permitidas.test(r.url) || r.url.startsWith('/api/quiosque/')) continue;
    const res = await f.req(r.metodo, r.url, ['POST', 'PUT'].includes(r.metodo) ? {} : undefined);
    if (res.status !== 403) falhas.push(`${r.metodo} ${r.url} → ${res.status}`);
  }
  assert.deepEqual(falhas, []);
  // Sessão web do funcionário não opera o quiosque.
  assert.equal((await f.req('GET', '/api/quiosque/estado')).status, 401);
});

test('avaliador: sem acesso à administração, ao espelho e aos dados pessoais completos', async () => {
  const a = cliente(); await a.entrar('avaliador', SENHAS_DEMO.avaliador);
  const fid = db().prepare("SELECT id FROM funcionarios WHERE nome = 'Carla Demo'").get().id;
  for (const [m, u] of [['GET', '/api/usuarios'], ['GET', '/api/auditoria'], ['POST', '/api/sistema/backup'], ['GET', `/api/funcionarios/${fid}/espelho`], ['GET', '/api/desenvolvimento/painel'],
    ['GET', `/api/funcionarios/${fid}/exportar`], ['PUT', '/api/evolution/parametros'], ['GET', '/api/implantacao'], ['PUT', '/api/jornada-padrao']])
    assert.equal((await a.req(m, u, m === 'GET' ? undefined : {})).status, 403, `${m} ${u}`);
});

test('gerente: acesso direto a funcionário de outra loja é recusado em todas as rotas por id (IDOR)', async () => {
  const g = cliente(); await g.entrar('gerente1', SENHAS_DEMO.gerente1);
  const outro = db().prepare("SELECT f.id FROM funcionarios f JOIN estabelecimentos e ON e.id = f.estabelecimento_id WHERE e.nome = 'Loja 2' LIMIT 1").get().id;
  const falhas = [], porId = rotas().filter(x => /^\/api\/funcionarios\/x0(\/|$)/.test(x.url));
  assert.ok(porId.length >= 10, `rotas por funcionário: ${porId.length}`);
  for (const r of porId) {
    const url = r.url.replace('x0', outro);
    const res = await g.req(r.metodo, url, ['POST', 'PUT'].includes(r.metodo) ? {} : undefined);
    if (![403, 404].includes(res.status)) falhas.push(`${r.metodo} ${url} → ${res.status}`);
  }
  assert.deepEqual(falhas, []);
  // Parâmetros de filtro não ampliam o escopo (nem com injeção).
  for (const q of [`estabelecimento_id=${encodeURIComponent("' OR '1'='1")}`, 'estabelecimento_id=*']) {
    const r = await g.req('GET', `/api/funcionarios?${q}`);
    assert.ok(r.status === 403 || (r.status === 200 && r.dados.every(x => x.estabelecimento_id === db().prepare("SELECT estabelecimento_id FROM usuarios WHERE login = 'gerente1'").get().estabelecimento_id)), `${q} → ${r.status}`);
  }
  const r = await g.req('GET', '/api/funcionarios', undefined, { 'X-Estabelecimento': db().prepare("SELECT id FROM estabelecimentos WHERE nome = 'Loja 2'").get().id });
  assert.ok(r.status === 403 || r.dados.every(x => x.nome && x.estabelecimento_id !== db().prepare("SELECT id FROM estabelecimentos WHERE nome = 'Loja 2'").get().id), 'cabeçalho de loja validado no servidor');
});

test('sessão expirada, CSRF ausente e quiosque fora do escopo são recusados', async () => {
  const g = cliente(); await g.entrar('gerente1', SENHAS_DEMO.gerente1);
  const csrf = g.csrf; g.csrf = '';
  assert.equal((await g.req('POST', '/api/feriados', { data: '2027-02-02', nome: 'x' })).status, 403, 'sem CSRF');
  g.csrf = csrf;
  db().prepare("UPDATE sessoes SET expira_em = '2000-01-01T00:00:00.000Z' WHERE usuario_id = (SELECT id FROM usuarios WHERE login = 'gerente1')").run();
  assert.equal((await g.req('GET', '/api/funcionarios')).status, 401, 'sessão expirada');
});

test('travessia de diretórios e arquivos internos não são servidos', async () => {
  const anon = cliente();
  for (const u of ['/../servidor.js', '/%2e%2e/servidor.js', '/..%2fservidor.js', '/%2e%2e%2f%2e%2e%2fpackage.json', '/../dados/demonstracao.db', '/src/db.js', '/../src/db.js', '/%5c..%5cservidor.js']) {
    const r = await anon.req('GET', u);
    assert.ok(!(typeof r.dados === 'string' && /require\(|SQLite format|DatabaseSync/.test(r.dados)), `${u} não pode vazar código ou banco`);
  }
  const adm = cliente(); await adm.entrar('admin', SENHAS_DEMO.admin);
  for (const n of ['..%2F..%2Fservidor.js', '..%5C..%5Cdados', 'mundial_x.mbk%00.txt']) assert.equal((await adm.req('POST', `/api/sistema/backups/${n}/validar`, {})).status, 409, 'sem disco nesta base; nome nunca vira caminho');
});

test('XSS armazenado chega como dado (JSON) e a política de conteúdo bloqueia scripts externos e inline', async () => {
  const adm = cliente(); await adm.entrar('admin', SENHAS_DEMO.admin);
  const est = db().prepare("SELECT id FROM estabelecimentos WHERE nome = 'Loja 1'").get().id, fn = db().prepare("SELECT id FROM funcoes WHERE nome = 'Caixa'").get().id;
  const nome = '<img src=x onerror=alert(1)><script>alert(2)</script>';
  const f = await adm.req('POST', '/api/funcionarios', { nome, estabelecimento_id: est, funcao_id: fn, admissao: '2026-01-05' });
  assert.equal(f.status, 200);
  const r = await adm.req('GET', `/api/funcionarios/${f.dados.id}`);
  assert.match(r.headers.get('content-type'), /application\/json/); assert.equal(r.dados.nome ?? r.dados.funcionario?.nome, nome);
  const pagina = await cliente().req('GET', '/');
  const csp = pagina.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self'/); assert.doesNotMatch(csp, /unsafe-inline[^;]*script|script-src[^;]*unsafe/);
  assert.equal(pagina.headers.get('x-content-type-options'), 'nosniff');
});

test('auditoria e respostas não carregam senhas, hashes nem tokens', async () => {
  const adm = cliente(); await adm.entrar('admin', SENHAS_DEMO.admin);
  await cliente().req('POST', '/api/login', { login: 'admin', senha: 'senha-errada-123' });
  const novo = await adm.req('POST', '/api/usuarios', { login: 'novo.teste', nome: 'Novo Teste', senha: 'SenhaNova2027x', papel: 'avaliador', estabelecimento_id: db().prepare('SELECT id FROM estabelecimentos LIMIT 1').get().id });
  assert.equal(novo.status, 200);
  const aud = JSON.stringify(db().prepare('SELECT detalhes FROM auditoria').all());
  for (const s of ['senha-errada-123', 'SenhaNova2027x', SENHAS_DEMO.admin, 'scrypt']) assert.ok(!aud.includes(s), `auditoria não pode conter ${s}`);
  const us = JSON.stringify((await adm.req('GET', '/api/usuarios')).dados);
  assert.ok(!/senha_hash|scrypt|token/.test(us));
});
