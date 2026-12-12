'use strict';
// Academia 2.4 — acompanhamento individual: acessos em lote (nome.sobrenome), ciclo trimestral, Minha Jornada e
// Meu Plano Personalizado. Sempre em bases TEMPORÁRIAS do ambiente de testes da Academia, com dados fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { iniciar } = require('../servidor');
const auth = require('../src/auth');
const { novoId, agora } = require('../src/db');
const ACESSOS = require('../src/modulos/acessos');
const CICLO = require('../src/modulos/ciclo_avaliacao');
const PLANO = require('../src/modulos/plano_personalizado');

const temporarios = [], abertos = [];
test.after(() => { for (const a of abertos) try { a.parar(); } catch { /* já parado */ } for (const d of temporarios) try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* preso no Windows */ } });

async function ambiente() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'acad24_')); temporarios.push(raiz);
  const dir = path.join(raiz, 'academia_testes'); fs.mkdirSync(dir, { recursive: true });
  const app = await iniciar({ porta: 0, arquivoBanco: path.join(dir, 'academia_testes.db'), academiaTestes: true, agendador: false, silencioso: true }); abertos.push(app);
  const db = app.db;
  const senhas = Object.fromEntries(fs.readFileSync(path.join(dir, 'ACESSO_INICIAL.txt'), 'utf8').split(/\r?\n/).map(l => l.trim().split(/\s+/)).filter(p => /\.academia$/.test(p[0] || '')).map(p => [p[0], p[1]]));
  const loja2 = db.prepare("SELECT id FROM estabelecimentos WHERE nome = 'Loja 2'").get().id;
  senhas['gerente2.academia'] = 'SenhaFicticia2026x';
  auth.criarUsuario(db, { login: 'gerente2.academia', nome: 'Gerente Loja 2 (teste)', papel: 'gerente', estabelecimentoId: loja2, senha: senhas['gerente2.academia'] });
  const base = `http://127.0.0.1:${app.porta}`;
  const cliente = () => { const c = { cookie: '', csrf: '' };
    c.req = async (m, u, corpo) => { const r = await fetch(base + u, { method: m, headers: { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
      const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0]; return { status: r.status, dados: await r.json().catch(() => null) }; };
    c.entrar = async (l, s = senhas[l]) => { const r = await c.req('POST', '/api/login', { login: l, senha: s }); assert.equal(r.status, 200, `login ${l}`); c.csrf = r.dados.csrf; return r; }; return c; };
  const entrar = async (l, s) => { const c = cliente(); await c.entrar(l, s); return c; };
  return { app, db, entrar, loja2 };
}

test('acessos: login nome.sobrenome sem partículas nem acentos; sufixo quando repete; senha provisória de 4 números', () => {
  assert.equal(ACESSOS.loginBase('Maria das Graças Silva'), 'maria.silva');
  assert.equal(ACESSOS.loginBase('João  de Souza'), 'joao.souza');
  assert.equal(ACESSOS.loginBase('Ana'), 'ana');
  assert.equal(ACESSOS.loginBase('Colaborador B (teste)'), 'colaborador.teste');
  const ocupados = new Set(['maria.silva', 'maria.silva2']);
  assert.equal(ACESSOS.loginUnico('maria.silva', ocupados), 'maria.silva3');
  assert.equal(ACESSOS.loginUnico('al', new Set()).length >= 3, true);
  // Decisão de 12/12/2026: 4 números, sem sequências óbvias, diferentes dentro do lote.
  const usadas = new Set();
  for (let i = 0; i < 300; i++) { const s = ACESSOS.senhaProvisoria(usadas); assert.match(s, /^\d{4}$/); assert.ok(!ACESSOS.pinFraco(s), s); }
  assert.equal(usadas.size, 300, 'senhas diferentes no mesmo lote');
  for (const fraca of ['0000', '7777', '1234', '4321', '3456', '9876', '2580']) assert.ok(ACESSOS.pinFraco(fraca), fraca);
  assert.ok(!ACESSOS.pinFraco('4826'));
  // 4 números só valem como senha provisória (troca obrigatória); nunca como senha definitiva.
  assert.ok(auth.pinProvisorio('4826') && !auth.senhaForte('4826'));
});

test('acessos em lote: só administração; prévia por loja; senha aparece uma vez; troca obrigatória; sem duplicar; auditoria sem senha', async () => {
  const { db, entrar } = await ambiente();
  const adm = await entrar('admin.academia'), ger = await entrar('gerente.academia');
  assert.equal((await ger.req('GET', '/api/acessos/previa')).status, 403);
  const pv = (await adm.req('GET', '/api/acessos/previa')).dados;
  assert.ok(pv.itens.length >= 1, 'há funcionário sem login');
  for (const it of pv.itens) assert.match(it.login, /^[a-z0-9._-]{3,40}$/);
  assert.equal(new Set(pv.itens.map(i => i.login)).size, pv.itens.length, 'logins únicos no lote');
  const alvo = pv.itens[0];
  const r = await adm.req('POST', '/api/acessos/lote', { funcionario_ids: [alvo.id] });
  assert.equal(r.status, 200); assert.equal(r.dados.criados.length, 1);
  const cr = r.dados.criados[0]; assert.equal(cr.login, alvo.login); assert.match(cr.senha_provisoria, /^\d{4}$/);
  const u = db.prepare('SELECT * FROM usuarios WHERE login = ?').get(cr.login);
  assert.equal(u.papel, 'funcionario'); assert.equal(u.funcionario_id, alvo.id); assert.equal(u.trocar_senha, 1); assert.notEqual(u.senha_hash, cr.senha_provisoria);
  const aud = db.prepare("SELECT detalhes FROM auditoria WHERE acao = 'acessos_lote_criados'").get().detalhes;
  assert.ok(!aud.includes(cr.senha_provisoria), 'auditoria nunca guarda a senha');
  // Primeiro acesso: entra com a provisória, mas só consegue trocar a senha.
  const novo = await entrar(cr.login, cr.senha_provisoria);
  assert.equal((await novo.req('GET', '/api/meu/jornada')).status, 403);
  // Repetir o mesmo funcionário é recusado (já tem login).
  assert.equal((await adm.req('POST', '/api/acessos/lote', { funcionario_ids: [alvo.id] })).status, 409);
  assert.equal((await adm.req('POST', '/api/acessos/lote', { funcionario_ids: [] })).status, 400);
  assert.ok(!(await adm.req('GET', '/api/acessos/previa')).dados.itens.some(i => i.id === alvo.id));
  // A nova senha não pode ser de 4 números.
  assert.equal((await novo.req('POST', '/api/senha', { atual: cr.senha_provisoria, nova: '5937' })).status, 400);
});

test('senha provisória de 4 números: conta trava após 10 tentativas erradas até a administração gerar outra', async () => {
  const { db, entrar } = await ambiente();
  const adm = await entrar('admin.academia');
  const alvo = (await adm.req('GET', '/api/acessos/previa')).dados.itens[0];
  const cr = (await adm.req('POST', '/api/acessos/lote', { funcionario_ids: [alvo.id] })).dados.criados[0];
  const errada = cr.senha_provisoria === '9999' ? '8888' : '9999';
  // Aparelhos diferentes (para não esbarrar no limite por aparelho): é a trava da conta que interessa aqui.
  for (let i = 0; i < auth.MAX_CONTA_PROVISORIA; i++) assert.throws(() => auth.login(db, { ip: `10.9.0.${i}` }, cr.login, errada), e => e.status === 401);
  assert.throws(() => auth.login(db, { ip: '10.9.1.1' }, cr.login, cr.senha_provisoria), e => e.status === 429 && /nova senha provisória/.test(e.message));
  const u = db.prepare('SELECT id FROM usuarios WHERE login = ?').get(cr.login);
  const red = await adm.req('POST', '/api/usuarios', { id: u.id, nome: cr.nome, papel: 'funcionario', funcionario_id: alvo.id, nova_senha: '4826' });
  assert.equal(red.status, 200);
  assert.equal(auth.login(db, { ip: '10.9.1.2' }, cr.login, '4826').trocar_senha, 1);
  assert.equal((await adm.req('POST', '/api/usuarios', { id: u.id, nome: cr.nome, papel: 'funcionario', funcionario_id: alvo.id, nova_senha: '123' })).status, 400);
});

test('ciclo trimestral: períodos corretos; etapas por registro no trimestre; escopo de loja; colaborador vê só o seu', async () => {
  assert.deepEqual([CICLO.trimestre('2026-12-11').id, CICLO.trimestre('2026-12-11').inicio, CICLO.trimestre('2026-12-11').fim], ['2026-T4', '2026-10-01', '2026-12-31']);
  assert.equal(CICLO.periodo('2028-T1').fim, '2028-03-31'); assert.equal(CICLO.anterior('2027-T1'), '2026-T4');
  assert.throws(() => CICLO.periodo('2026-T5'));
  const { db, entrar } = await ambiente();
  const fA = db.prepare("SELECT id FROM funcionarios WHERE nome = 'Colaborador A (teste)'").get().id;
  const hoje = new Date().toISOString().slice(0, 10);
  const antes = CICLO.meu(db, fA, { hoje });
  assert.equal(antes.atual.etapas.devolutiva.feito, false);
  db.prepare('INSERT INTO auto_feedbacks (id, funcionario_id, autor_id, tipo, partes, dados, metodologia_versao, registrado_em) VALUES (?,?,?,?,?,?,?,?)')
    .run(novoId(), fA, 'teste', 'alinhada', '{}', '{}', 1, agora());
  const depois = CICLO.meu(db, fA, { hoje });
  assert.equal(depois.atual.etapas.devolutiva.feito, true); assert.equal(depois.atual.etapas.devolutiva.sem_ciencia, 1);
  const ger = await entrar('gerente.academia'), ger2 = await entrar('gerente2.academia'), col = await entrar('colaborador.academia');
  const p1 = (await ger.req('GET', '/api/ciclo-avaliacao')).dados, p2 = (await ger2.req('GET', '/api/ciclo-avaliacao')).dados;
  assert.ok(p1.linhas.some(l => l.id === fA)); assert.ok(!p2.linhas.some(l => l.id === fA), 'outra loja não vê');
  for (const l of p1.linhas) { assert.equal(l.nota, undefined); assert.ok(['completo', 'em_andamento', 'nao_iniciado'].includes(l.situacao)); }
  assert.equal((await col.req('GET', '/api/ciclo-avaliacao')).status, 403);
  assert.equal((await col.req('GET', '/api/meu/ciclo')).status, 200);
  assert.equal((await ger.req('GET', '/api/ciclo-avaliacao?trimestre=2026-T9')).status, 400);
});

test('Minha Jornada: própria com autoconhecimento; gerência sem reflexões; administração com visão completa; escopo e auditoria', async () => {
  const { db, entrar } = await ambiente();
  const fA = db.prepare("SELECT id FROM funcionarios WHERE nome = 'Colaborador A (teste)'").get().id;
  db.prepare("INSERT INTO auto_reflexoes (id, funcionario_id, momento, referencia, pergunta, resposta, registrado_em) VALUES (?,?,?,?,?,?,?)")
    .run(novoId(), fA, 'apos_conteudo', 'ref-24', 'O que você aplicou?', 'Texto fictício de reflexão.', agora());
  const col = await entrar('colaborador.academia'), ger = await entrar('gerente.academia'), ger2 = await entrar('gerente2.academia');
  const minha = (await col.req('GET', '/api/meu/jornada')).dados;
  assert.equal(minha.pessoa.id, fA); assert.equal(minha.visao, 'propria');
  assert.ok(minha.eventos.some(e => e.grupo === 'autoconhecimento'), 'reflexão aparece para o próprio');
  assert.ok(minha.eventos.some(e => e.grupo === 'trajetoria'), 'trajetória funcional');
  assert.ok(!JSON.stringify(minha).includes('Texto fictício de reflexão'), 'conteúdo da reflexão nunca vai para a jornada');
  const lid = await ger.req('GET', `/api/funcionarios/${fA}/jornada`);
  assert.equal(lid.status, 200); assert.equal(lid.dados.visao, 'lideranca');
  assert.ok(!lid.dados.eventos.some(e => e.grupo === 'autoconhecimento'), 'liderança não vê autoconhecimento');
  assert.ok(lid.dados.plano && Array.isArray(lid.dados.plano.acoes));
  assert.equal((await ger2.req('GET', `/api/funcionarios/${fA}/jornada`)).status, 403);
  assert.equal((await col.req('GET', `/api/funcionarios/${fA}/jornada`)).status, 403);
  assert.ok(db.prepare("SELECT 1 FROM auditoria WHERE acao = 'jornada_consultada' AND entidade_id = ?").get(fA));
  // Administração: todos os dados da jornada (decisão de 12/12/2026), em qualquer loja; o texto das reflexões continua fora.
  const adm = await entrar('admin.academia');
  const comp = (await adm.req('GET', `/api/funcionarios/${fA}/jornada`)).dados;
  assert.equal(comp.visao, 'administracao');
  assert.ok(comp.eventos.some(e => e.grupo === 'autoconhecimento'), 'administração vê autoconhecimento');
  assert.ok(!JSON.stringify(comp).includes('Texto fictício de reflexão'));
  assert.ok(!/\bvocê\b/i.test(comp.plano.acoes.map(a => a.titulo).join(' ')), 'plano em terceira pessoa');
});

test('Meu Plano Personalizado: prioridades a partir de devolutiva, plano pós-prova e ciclo; pontos fortes; nada é gravado', async () => {
  const { db, entrar } = await ambiente();
  const fA = db.prepare("SELECT id FROM funcionarios WHERE nome = 'Colaborador A (teste)'").get().id;
  const contar = () => ['planos', 'auto_feedbacks', 'agendamentos', 'acad_progresso', 'provas', 'certificados', 'auditoria'].map(t => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n).join(',');
  db.prepare('INSERT INTO auto_feedbacks (id, funcionario_id, autor_id, tipo, partes, dados, metodologia_versao, registrado_em, prazo) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(novoId(), fA, 'teste', 'alinhada', '{}', '{}', 1, agora(), '2027-01-15');
  db.prepare("INSERT INTO planos (id, funcionario_id, criado_em, itens, status) VALUES (?,?,?,?, 'ativo')").run(novoId(), fA, agora(), JSON.stringify([
    { competencia_id: 'c1', competencia: 'Escuta ativa', percentual: 40, nivel: 'critica', essencial: true, materiais: [{ id: 'm1', titulo: 'Aula fictícia de escuta', minutos: 15 }], acompanhamento: true, reavaliarEm: '2027-01-02' },
    { competencia_id: 'c2', competencia: 'Conhecimento de produto', percentual: 92, nivel: 'consolidada', essencial: false, materiais: [] }]));
  const antes = contar();
  const p = PLANO.plano(db, fA, { hoje: '2026-12-11' });
  assert.equal(contar(), antes, 'gerar o plano não grava nada');
  assert.equal(p.acoes[0].prioridade, 1);
  assert.ok(p.acoes.some(a => a.tipo === 'devolutiva' && /15\/01\/2027/.test(a.como)));
  const ref = p.acoes.find(a => a.tipo === 'reforco');
  assert.ok(ref && ref.prioridade === 1 && /40%/.test(ref.porque) && /essencial/.test(ref.porque) && /Aula fictícia de escuta/.test(ref.como));
  assert.ok(p.pontos_fortes.some(x => /Conhecimento de produto/.test(x)));
  assert.ok(p.acoes.some(a => a.tipo === 'ciclo'), 'etapas do trimestre que faltam');
  assert.ok(p.foco.length <= 3 && /prioritári/.test(p.abertura));
  assert.match(p.observacao, /sem inteligência artificial externa/);
  // Plano oculto ao funcionário não aparece na visão própria, mas aparece para a liderança.
  db.prepare("UPDATE planos SET visivel_funcionario = 0 WHERE funcionario_id = ?").run(fA);
  assert.ok(!PLANO.plano(db, fA, { hoje: '2026-12-11' }).acoes.some(a => a.tipo === 'reforco'));
  const lid = PLANO.plano(db, fA, { visao: 'lideranca', hoje: '2026-12-11' });
  assert.ok(lid.acoes.some(a => a.tipo === 'reforco'));
  assert.ok(!/\b[Vv]ocê\b|\bsua função\b|da sua liderança/.test(JSON.stringify(lid.acoes)), 'liderança lê o plano em terceira pessoa');
  assert.ok(lid.acoes.some(a => /a pessoa acertou 40%/.test(a.porque) && /essencial para a função\./.test(a.porque)));
  // Rotas: colaborador vê o seu; equipe só para gestão e com escopo de loja.
  const col = await entrar('colaborador.academia'), ger = await entrar('gerente.academia'), ger2 = await entrar('gerente2.academia');
  assert.equal((await col.req('GET', '/api/meu/plano-personalizado')).status, 200);
  assert.equal((await col.req('GET', '/api/acompanhamento/equipe')).status, 403);
  const eq = (await ger.req('GET', '/api/acompanhamento/equipe')).dados;
  assert.ok(eq.linhas.some(l => l.id === fA && l.prioritarias >= 1));
  assert.ok(!(await ger2.req('GET', '/api/acompanhamento/equipe')).dados.linhas.some(l => l.id === fA));
});
