'use strict';
// Seletor global de estabelecimento e Mundial Evolution via HTTP real (base de demonstração em memória, dados fictícios).
const test = require('node:test');
const assert = require('node:assert/strict');
const { iniciar } = require('../servidor');
const { SENHAS_DEMO } = require('../seed/demo');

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
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, dados: tipo.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()).toString('utf8') };
  };
  c.entrar = async login => { const r = await c.req('POST', '/api/login', { login, senha: SENHAS_DEMO[login] }); assert.equal(r.status, 200); c.csrf = r.dados.csrf; };
  return c;
}
const db = () => app.db;
const loja = nome => db().prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(nome).id;
const idDe = nome => db().prepare('SELECT id FROM funcionarios WHERE nome = ?').get(nome).id;

test('seletor global: consolidado soma as lojas; cada loja vê só os próprios registros', async () => {
  const c = cliente(); await c.entrar('admin');
  const todos = (await c.req('GET', '/api/funcionarios')).dados;
  c.loja = loja('Loja 1'); const l1 = (await c.req('GET', '/api/funcionarios')).dados;
  c.loja = loja('Loja 2'); const l2 = (await c.req('GET', '/api/funcionarios')).dados;
  assert.equal(l1.length + l2.length, todos.length);
  assert.ok(l2.every(f => f.estabelecimento_id === loja('Loja 2')));
  const p1 = (await c.req('GET', '/api/relatorios/painel')).dados; c.loja = loja('Loja 1'); const p2 = (await c.req('GET', '/api/relatorios/painel')).dados; c.loja = '';
  const pt = (await c.req('GET', '/api/relatorios/painel')).dados;
  assert.equal(p1.funcionarios + p2.funcionarios, pt.funcionarios, 'indicadores consolidados = soma das lojas');
  c.loja = loja('Loja 2');
  assert.ok((await c.req('GET', '/api/ferias/painel')).dados.every(f => f.estabelecimento_id === loja('Loja 2')));
  assert.ok((await c.req('GET', '/api/certificados')).dados.every(x => x.estabelecimento_id === loja('Loja 2')));
  c.loja = 'inexistente'; assert.equal((await c.req('GET', '/api/funcionarios')).status, 400);
});

test('persistência da seleção no servidor e validação do acesso', async () => {
  const c = cliente(); await c.entrar('admin');
  assert.equal((await c.req('POST', '/api/eu/preferencias', { estabelecimento_id: loja('Loja 2') })).status, 200);
  assert.equal((await c.req('GET', '/api/eu')).dados.usuario.prefEstabelecimento, loja('Loja 2'));
  await c.req('POST', '/api/eu/preferencias', { estabelecimento_id: '' });
  const g = cliente(); await g.entrar('gerente1');
  assert.equal((await g.req('POST', '/api/eu/preferencias', { estabelecimento_id: loja('Loja 2') })).status, 403);
});

test('gerente não acessa outra loja por cabeçalho, parâmetro ou exportação; consolidado é só da administração', async () => {
  const g = cliente(); await g.entrar('gerente1');
  g.loja = loja('Loja 2');
  assert.equal((await g.req('GET', '/api/funcionarios')).status, 403);
  assert.equal((await g.req('GET', '/api/evolution/painel')).status, 403);
  g.loja = '';
  assert.equal((await g.req('GET', `/api/relatorios/exportar/ferias?estab=${loja('Loja 2')}`)).status, 403);
  assert.equal((await g.req('GET', '/api/funcionarios?estab=todos')).status, 403);
  const csv = (await g.req('GET', '/api/relatorios/exportar/ferias')).dados;
  assert.ok(!csv.includes('Loja 2'), 'exportação do gerente sem a outra loja');
  const evo = (await g.req('GET', '/api/evolution/painel')).dados;
  assert.deepEqual(evo.lojas.map(l => l.nome), ['Loja 1']);
  assert.ok(evo.comparativo.every(l => !('participantes' in l) && !('indicadoresIndividuais' in l)), 'comparativo coletivo sem pessoas');
  assert.equal(evo.participantes, undefined);
});

test('exportação do Evolution respeita o filtro e traz período, denominadores e data de emissão', async () => {
  const c = cliente(); await c.entrar('admin');
  const tudo = (await c.req('GET', '/api/evolution/exportar?formato=csv')).dados;
  assert.match(tudo, /Emitido em/); assert.match(tudo, /Denominador/); assert.match(tudo, /Loja 1/); assert.match(tudo, /Loja 2/);
  const so2 = (await c.req('GET', `/api/evolution/exportar?formato=csv&estab=${loja('Loja 2')}`)).dados;
  assert.ok(so2.includes('Loja 2') && !so2.includes('Loja 1'));
});

test('IEM proporcional na base de demonstração (lojas de tamanhos diferentes) e funcionário com duas funções conta uma vez', async () => {
  const c = cliente(); await c.entrar('admin');
  const evo = (await c.req('GET', '/api/evolution/painel')).dados;
  const [l1, l2] = ['Loja 1', 'Loja 2'].map(n => evo.lojas.find(l => l.nome === n));
  assert.ok(l1.idx.elegiveis > l2.idx.elegiveis, 'equipes de tamanhos diferentes');
  assert.ok(l1.pontos.individuais > l2.pontos.individuais && l2.pontos.porParticipante > l1.pontos.porParticipante, 'pontos absolutos e proporcionais divergem');
  const nomes = db().prepare("SELECT COUNT(*) n FROM funcionario_funcoes").get().n;
  assert.equal(nomes, 1);
  assert.equal(l1.idx.participantes, db().prepare('SELECT COUNT(*) n FROM funcionarios WHERE ativo = 1 AND estabelecimento_id = ?').get(loja('Loja 1')).n);
});

test('pontos: sem duplicidade ao reprocessar, imutáveis e corrigidos só por estorno justificado', async () => {
  const c = cliente(); await c.entrar('admin');
  const antes = db().prepare('SELECT COUNT(*) n FROM ev_pontos').get().n;
  assert.equal((await c.req('POST', '/api/evolution/sincronizar', {})).dados.novos, 0);
  assert.equal(db().prepare('SELECT COUNT(*) n FROM ev_pontos').get().n, antes);
  const um = db().prepare("SELECT id FROM ev_pontos WHERE pontos > 0 LIMIT 1").get();
  assert.throws(() => db().prepare('UPDATE ev_pontos SET pontos = 9999 WHERE id = ?').run(um.id), /imutáveis/);
  assert.equal((await c.req('POST', `/api/evolution/pontos/${um.id}/estorno`, {})).status, 400);
  assert.equal((await c.req('POST', `/api/evolution/pontos/${um.id}/estorno`, { justificativa: 'Lançamento de teste' })).status, 200);
  assert.equal((await c.req('POST', `/api/evolution/pontos/${um.id}/estorno`, { justificativa: 'De novo' })).status, 409);
  const g = cliente(); await g.entrar('gerente1');
  assert.equal((await g.req('POST', `/api/evolution/pontos/${um.id}/estorno`, { justificativa: 'x' })).status, 403);
});

test('elegibilidade: sem efeito retroativo, com justificativa e histórico imutável', async () => {
  const c = cliente(); await c.entrar('admin');
  const ontem = new Date(Date.now() - 86400000 * 2).toISOString().slice(0, 10);
  assert.equal((await c.req('POST', '/api/evolution/elegibilidade', { alvo_tipo: 'funcionario', alvo_id: idDe('Nina Demo'), participa: false, inicio: ontem, justificativa: 'Teste' })).status, 409);
  assert.equal((await c.req('POST', '/api/evolution/elegibilidade', { alvo_tipo: 'funcionario', alvo_id: idDe('Nina Demo'), participa: false })).status, 400);
  const r = await c.req('POST', '/api/evolution/elegibilidade', { alvo_tipo: 'funcionario', alvo_id: idDe('Lia Demo'), participa: true, justificativa: 'Inclusão fictícia de teste' });
  assert.equal(r.status, 200);
  const el = (await c.req('GET', '/api/evolution/elegibilidade')).dados;
  assert.equal(el.participantes.find(p => p.nome === 'Lia Demo').elegivel, true);
  assert.ok(el.historico.some(h => h.justificativa === 'Inclusão fictícia de teste' && h.responsavel));
  assert.throws(() => db().prepare('DELETE FROM ev_elegibilidade').run(), /imutável/);
});

test('pesos versionados e auditáveis; soma diferente de 100 é recusada; temporada encerrada fica congelada', async () => {
  const c = cliente(); await c.entrar('admin');
  const p0 = (await c.req('GET', '/api/evolution/parametros')).dados.atual;
  assert.equal((await c.req('PUT', '/api/evolution/parametros', { justificativa: 'x', parametros: { pesos: { ...p0.pesos, atendimento: 50 } } })).status, 400);
  assert.equal((await c.req('PUT', '/api/evolution/parametros', { parametros: { margemEmpate: 4 } })).status, 400);
  const ok = await c.req('PUT', '/api/evolution/parametros', { justificativa: 'Ajuste de teste', parametros: { pesos: { ...p0.pesos, atendimento: 30, colaboracao: 0 } } });
  assert.equal(ok.dados.versao, p0.versao + 1);
  const hist = (await c.req('GET', '/api/evolution/parametros')).dados.historico;
  assert.equal(hist[0].justificativa, 'Ajuste de teste');
  const encerrada = (await c.req('GET', '/api/evolution/temporadas')).dados.find(t => t.status === 'encerrada');
  const evo = (await c.req('GET', `/api/evolution/painel?temporada_id=${encerrada.id}`)).dados;
  assert.equal(evo.congelado, true);
  assert.equal(evo.parametros.versao, encerrada.parametros_versao, 'mantém a versão com que foi calculada');
  assert.throws(() => db().prepare("UPDATE ev_temporadas SET nome = 'x' WHERE id = ?").run(encerrada.id), /encerrada/);
  assert.equal((await c.req('POST', `/api/evolution/temporadas/${encerrada.id}/encerrar`, {})).status, 409);
  await c.req('PUT', '/api/evolution/parametros', { justificativa: 'Retorno ao padrão (teste)', parametros: { pesos: p0.pesos } });
});

test('privacidade: painel coletivo e passaporte não expõem notas individuais; funcionário só vê o próprio', async () => {
  const f = cliente(); await f.entrar('carla');
  const col = (await f.req('GET', '/api/evolution/coletivo')).dados;
  const texto = JSON.stringify(col);
  assert.ok(!/Demo/.test(texto), 'nenhum nome de pessoa no painel coletivo');
  assert.equal(col.lema, 'Juntos Somos Mais Fortes, Unidos Somos Invencíveis');
  const meu = (await f.req('GET', '/api/evolution/meu')).dados;
  assert.ok(meu.nivel && Array.isArray(meu.medalhas));
  assert.ok(meu.medalhas.every(m => m.aplicavel), 'só medalhas aplicáveis à função');
  assert.equal((await f.req('GET', `/api/evolution/funcionario/${idDe('Diego Demo')}`)).status, 403);
  assert.equal((await f.req('GET', '/api/evolution/painel')).status, 403);
  // Equipe pequena: indicadores suprimidos no painel coletivo.
  const c = cliente(); await c.entrar('admin');
  await c.req('PUT', '/api/evolution/parametros', { justificativa: 'Teste de privacidade', parametros: { privacidadeMinimo: 6 } });
  const col2 = (await f.req('GET', '/api/evolution/coletivo')).dados;
  const l2 = col2.lojas.find(l => l.nome === 'Loja 2');
  assert.equal(l2.suprimido, true); assert.equal(l2.iem, null);
  await c.req('PUT', '/api/evolution/parametros', { justificativa: 'Retorno (teste)', parametros: { privacidadeMinimo: 3 } });
});

test('colaboração entre lojas é identificada e gerente só registra mentor da própria loja', async () => {
  const g = cliente(); await g.entrar('gerente1');
  const hoje = new Date().toISOString().slice(0, 10);
  assert.equal((await g.req('POST', '/api/evolution/colaboracoes', { tipo: 'mentoria', mentor_id: idDe('Marcos Demo'), data: hoje, descricao: 'x' })).status, 403);
  const r = await g.req('POST', '/api/evolution/colaboracoes', { tipo: 'mentoria', mentor_id: idDe('Gabi Demo'), aprendiz_id: idDe('Rita Demo'), data: hoje, descricao: 'Mentoria fictícia' });
  assert.equal(r.status, 200);
  assert.equal(db().prepare('SELECT entre_lojas FROM ev_colaboracoes WHERE id = ?').get(r.dados.id).entre_lojas, 1);
  const li = (await g.req('GET', '/api/evolution/lideranca')).dados;
  assert.deepEqual(li.map(l => l.nome), ['Loja 1']);
});
