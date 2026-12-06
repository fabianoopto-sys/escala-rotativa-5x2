'use strict';
// BETA 0.8 — Matriz pedagógica editável (§12) e conteúdo preliminar da Academia (§14–16). Dados fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir, novoId, agora } = require('../src/db');
const { popular, SENHAS_DEMO } = require('../seed/demo');
const AE = require('../src/modulos/academia_estrutura');
const MP = require('../src/modulos/matriz_pedagogica');
const CP = require('../src/modulos/conteudo_preliminar');
const { iniciar } = require('../servidor');

function base() { const db = abrir(':memory:'); popular(db); AE.garantirEstrutura(db); MP.garantirRegrasIniciais(db); CP.garantir(db); return db; }
const id = (db, sql, ...p) => db.prepare(sql).get(...p).id;
const loja = (db, n) => id(db, 'SELECT id FROM estabelecimentos WHERE nome = ?', n);
const funcao = (db, n) => id(db, 'SELECT id FROM funcoes WHERE nome = ?', n);
const escola = (db, c) => id(db, 'SELECT id FROM acad_escolas WHERE codigo = ?', c);
// Aprova (só no teste) toda a estrutura de uma escola, para que apareça na experiência do funcionário.
const aprovarEscola = (db, c) => db.prepare("UPDATE acad_nos SET status = 'aprovado' WHERE escola_id = ? AND modelo = 0").run(escola(db, c));
function pessoa(db, nomeLoja, nomeFuncao) {
  const x = novoId(), emp = db.prepare('SELECT id FROM empresas LIMIT 1').get().id;
  db.prepare('INSERT INTO funcionarios (id, empresa_id, estabelecimento_id, nome, funcao_id, admissao, time_almoco, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(x, emp, loja(db, nomeLoja), 'Pessoa Fictícia ' + x.slice(0, 4), funcao(db, nomeFuncao), '2026-01-05', '1', agora(), agora());
  return x;
}
const cursosDe = (db, fid, cod) => AE.experiencia(db, fid).cursos.filter(c => c.escola_id === escola(db, cod));

test('regras iniciais preliminares: universais, liderança por função e Mundial Home não aplicável na loja sem decoração', () => {
  const db = base(), regras = MP.listar(db);
  assert.ok(regras.length > 0 && regras.every(r => r.preliminar === 1 && r.justificativa.length >= 10));
  const home = regras.filter(r => r.escola_id === escola(db, 'home'));
  assert.equal(home.find(r => r.loja === 'Loja 1').aplicacao, 'nao_aplicavel', 'Loja 1 não tem decoração');
  assert.equal(home.find(r => r.loja === 'Loja 2').aplicacao, 'recomendado');
  MP.garantirRegrasIniciais(db); assert.equal(MP.listar(db).length, regras.length, 'idempotente');

  aprovarEscola(db, 'home'); aprovarEscola(db, 'lideranca'); aprovarEscola(db, 'cultura');
  const v1 = pessoa(db, 'Loja 1', 'Vendedor'), v2 = pessoa(db, 'Loja 2', 'Vendedor'), g1 = pessoa(db, 'Loja 1', 'Gerente');
  assert.equal(cursosDe(db, v1, 'home').length, 0, 'segmento inexistente nunca aparece nem obriga');
  assert.ok(cursosDe(db, v2, 'home').every(c => c.aplicacao === 'recomendado' && c.regraMatriz?.preliminar));
  assert.ok(cursosDe(db, v2, 'home').length > 0);
  assert.ok(cursosDe(db, g1, 'lideranca').every(c => c.obrigatorio), 'liderança obrigatória para gerente');
  assert.ok(cursosDe(db, v1, 'cultura').every(c => c.obrigatorio), 'cultura universal');
});

test('precedência: pessoa > função+loja > função > loja; curso > trilha > escola; vigência respeitada', () => {
  const db = base(); aprovarEscola(db, 'joalheria');
  const v1 = pessoa(db, 'Loja 1', 'Vendedor'), outra = pessoa(db, 'Loja 1', 'Vendedor');
  const curso = db.prepare("SELECT id, pai_id FROM acad_nos WHERE escola_id = ? AND nivel = 'curso' AND modelo = 0").get(escola(db, 'joalheria'));
  const J = 'Teste fictício de precedência da matriz.';
  const s = o => MP.salvar(db, { vigencia_inicio: '2026-01-01', justificativa: J, ...o }, null);
  const aplic = fid => cursosDe(db, fid, 'joalheria').find(c => c.id === curso.id)?.aplicacao ?? 'oculto';
  assert.equal(aplic(v1), 'recomendado', 'regra inicial por função');
  s({ escola_id: escola(db, 'joalheria'), estabelecimento_id: loja(db, 'Loja 1'), funcao_id: funcao(db, 'Vendedor'), aplicacao: 'opcional' });
  assert.equal(aplic(v1), 'opcional', 'função + loja vence função');
  s({ no_id: curso.pai_id, funcao_id: funcao(db, 'Vendedor'), estabelecimento_id: loja(db, 'Loja 1'), aplicacao: 'obrigatorio' });
  assert.equal(aplic(v1), 'obrigatorio', 'trilha vence escola no mesmo alvo');
  const ind = s({ no_id: curso.id, funcionario_id: v1, aplicacao: 'nao_aplicavel' });
  assert.equal(aplic(v1), 'oculto', 'regra individual vence tudo');
  assert.equal(aplic(outra), 'obrigatorio', 'regra individual não afeta colegas');
  MP.encerrar(db, ind.id, '2026-02-01', null);
  assert.equal(aplic(v1), 'obrigatorio', 'regra encerrada deixa de valer');
  s({ no_id: curso.id, funcionario_id: v1, aplicacao: 'opcional', vigencia_inicio: '2099-01-01' });
  assert.equal(aplic(v1), 'obrigatorio', 'regra futura ainda não vale');
});

test('validação e imutabilidade: justificativa, alvo coerente, sem exclusão, encerramento único', () => {
  const db = base(), esc = escola(db, 'vendas');
  assert.throws(() => MP.salvar(db, { escola_id: esc, aplicacao: 'obrigatorio', vigencia_inicio: '2026-01-01', justificativa: 'curta' }), /Justifique/);
  assert.throws(() => MP.salvar(db, { escola_id: esc, aplicacao: 'talvez', vigencia_inicio: '2026-01-01', justificativa: 'Justificativa suficiente.' }), /Aplicação inválida/);
  assert.throws(() => MP.salvar(db, { aplicacao: 'opcional', vigencia_inicio: '2026-01-01', justificativa: 'Justificativa suficiente.' }), /escola OU/);
  const aula = id(db, "SELECT id FROM acad_nos WHERE nivel = 'aula' AND modelo = 0 LIMIT 1");
  assert.throws(() => MP.salvar(db, { no_id: aula, aplicacao: 'opcional', vigencia_inicio: '2026-01-01', justificativa: 'Justificativa suficiente.' }), /trilha ou um curso/);
  const f = pessoa(db, 'Loja 2', 'Vendedor');
  assert.throws(() => MP.salvar(db, { escola_id: esc, funcionario_id: f, funcao_id: funcao(db, 'Vendedor'), aplicacao: 'opcional', vigencia_inicio: '2026-01-01', justificativa: 'Justificativa suficiente.' }), /individual/);
  const r = MP.salvar(db, { escola_id: esc, funcionario_id: f, aplicacao: 'opcional', vigencia_inicio: '2026-03-01', justificativa: 'Justificativa suficiente.' });
  assert.throws(() => db.prepare('DELETE FROM acad_matriz WHERE id = ?').run(r.id), /imutável/);
  assert.throws(() => db.prepare("UPDATE acad_matriz SET aplicacao = 'obrigatorio' WHERE id = ?").run(r.id), /imutável/);
  assert.throws(() => MP.encerrar(db, r.id, '2026-02-01'), /inválida/, 'fim antes do início');
  MP.encerrar(db, r.id, '2026-04-01');
  assert.throws(() => MP.encerrar(db, r.id, '2026-05-01'), /já encerrada/);
  assert.throws(() => db.prepare("UPDATE acad_matriz SET vigencia_fim = '2026-06-01' WHERE id = ?").run(r.id), /imutável/);
});

test('conteúdo preliminar: curso de atendimento completo, sete escolas estruturadas, tudo em rascunho e idempotente', () => {
  const db = base();
  const curso = db.prepare("SELECT * FROM acad_nos WHERE nivel = 'curso' AND modelo = 0 AND titulo = 'Excelência no Atendimento Presencial — O Padrão Mundial de Atender'").get();
  assert.ok(curso, 'curso renomeado (versionado)');
  const desc = db.prepare(`WITH RECURSIVE d(id, nivel, status) AS (SELECT id, nivel, status FROM acad_nos WHERE pai_id = ? UNION ALL SELECT n.id, n.nivel, n.status FROM acad_nos n JOIN d ON n.pai_id = d.id) SELECT nivel, status FROM d`).all(curso.id);
  const conta = nv => desc.filter(x => x.nivel === nv).length;
  assert.ok(conta('modulo') >= 6 && conta('aula') >= 30 && conta('avaliacao') >= 1 && conta('certificacao') === 1, JSON.stringify({ m: conta('modulo'), a: conta('aula') }));
  // Nenhum nó novo foi aprovado automaticamente: todo nó fora do curso de atendimento migrado continua em rascunho.
  for (const cod of ['vendas', 'optica', 'joalheria', 'relojoaria', 'home', 'operacoes', 'lideranca']) {
    const st = db.prepare("SELECT nivel, status FROM acad_nos WHERE escola_id = ? AND modelo = 0").all(escola(db, cod));
    assert.ok(['trilha', 'curso', 'modulo', 'aula', 'avaliacao'].every(nv => st.some(x => x.nivel === nv)), `${cod} estruturada`);
    assert.ok(st.every(x => x.status === 'rascunho'), `${cod} em rascunho`);
  }
  const cultura = db.prepare("SELECT n.titulo FROM acad_nos n WHERE n.escola_id = ? AND n.nivel = 'modulo' AND n.modelo = 0").all(escola(db, 'cultura')).map(x => x.titulo);
  assert.ok(cultura.some(t => /Identidade Mundial/.test(t)));
  const txt = db.prepare("SELECT GROUP_CONCAT(COALESCE(descricao,'') || ' ' || COALESCE(objetivos,''), ' ') t FROM acad_nos WHERE escola_id = ?").get(escola(db, 'cultura')).t;
  assert.ok(!/\{\{FUNDADORES\}\}/.test(txt), 'marcador preenchido com fatos confirmados');
  const cont = db.prepare("SELECT status, COUNT(*) n FROM conteudos WHERE autor LIKE 'Conteúdo preliminar%' GROUP BY status").all();
  assert.ok(cont.length === 1 && cont[0].status === 'rascunho' && cont[0].n >= 30, 'materiais preliminares nunca aprovados automaticamente: ' + JSON.stringify(cont));
  const total = db.prepare('SELECT COUNT(*) n FROM acad_nos').get().n;
  assert.equal(CP.garantir(db), null, 'segunda execução não faz nada'); assert.equal(db.prepare('SELECT COUNT(*) n FROM acad_nos').get().n, total);
});

test('API da matriz: leitura pela gestão, alteração só pelo administrador, com auditoria', async () => {
  const app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: true, agendador: false, silencioso: true });
  try {
    const base = `http://127.0.0.1:${app.porta}`;
    const entrar = async (l, s) => { const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: l, senha: s }) }); const j = await r.json(); return { Cookie: r.headers.get('set-cookie').split(';')[0], 'X-CSRF': j.csrf, 'Content-Type': 'application/json' }; };
    const adm = await entrar('admin', SENHAS_DEMO.admin), ger = await entrar('gerente1', SENHAS_DEMO.gerente1), fun = await entrar('carla', SENHAS_DEMO.carla);
    const lista = await fetch(base + '/api/academia/matriz', { headers: ger }); assert.equal(lista.status, 200);
    assert.ok((await lista.json()).regras.some(r => r.preliminar));
    assert.equal((await fetch(base + '/api/academia/matriz', { headers: fun })).status, 403);
    const esc = app.db.prepare("SELECT id FROM acad_escolas WHERE codigo = 'operacoes'").get().id;
    const corpo = JSON.stringify({ escola_id: esc, aplicacao: 'recomendado', vigencia_inicio: '2027-01-01', justificativa: 'Teste fictício de criação pela API.' });
    assert.equal((await fetch(base + '/api/academia/matriz', { method: 'POST', headers: ger, body: corpo })).status, 403, 'gerente não altera');
    const r = await fetch(base + '/api/academia/matriz', { method: 'POST', headers: adm, body: corpo }); assert.equal(r.status, 200);
    const x = await r.json();
    assert.equal((await fetch(base + `/api/academia/matriz/${x.id}/encerrar`, { method: 'POST', headers: adm, body: JSON.stringify({ fim: '2027-06-30' }) })).status, 200);
    assert.ok(app.db.prepare("SELECT 1 FROM auditoria WHERE acao = 'matriz_pedagogica' AND entidade_id = ?").get(x.id));
  } finally { app.parar(); }
});
