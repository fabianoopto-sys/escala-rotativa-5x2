'use strict';
// Academia 2.1 — Mundial Talentos (T01–T18 automatizáveis), Fase 4 (matrículas, retomada, prática 0/1/2/P/NA, requisitos, proposta → conferência → emissão)
// e Fase 5 (Aula Mundial com validação contra XSS, Mundial Lab). Sempre em bases TEMPORÁRIAS do ambiente de testes da Academia, com dados fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { iniciar } = require('../servidor');
const auth = require('../src/auth');
const AX = require('../src/modulos/academia_intercambio');
const ACAD = require('../src/modulos/academia');
const { backup, abrir, novoId, agora } = require('../src/db');

const temporarios = [], abertos = [];
const pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'acad_21_')); temporarios.push(d); return d; };
test.after(() => { for (const a of abertos) try { a.parar(); } catch { /* já parado */ } for (const d of temporarios) try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* arquivo preso no Windows */ } });

async function ambiente() {
  const dir = path.join(pasta(), 'academia_testes'); fs.mkdirSync(dir, { recursive: true });
  const arq = path.join(dir, 'academia_testes.db');
  const app = await iniciar({ porta: 0, arquivoBanco: arq, academiaTestes: true, agendador: false, silencioso: true }); abertos.push(app);
  const db = app.db;
  const senhas = Object.fromEntries(fs.readFileSync(path.join(dir, 'ACESSO_INICIAL.txt'), 'utf8').split(/\r?\n/).map(l => l.trim().split(/\s+/)).filter(p => /\.academia$/.test(p[0] || '')).map(p => [p[0], p[1]]));
  // Usuários fictícios extras: gerência da Loja 2 e Colaborador B (Loja 2).
  const loja2 = db.prepare("SELECT id FROM estabelecimentos WHERE nome = 'Loja 2'").get().id;
  const fB = db.prepare("SELECT id FROM funcionarios WHERE nome = 'Colaborador B (teste)'").get().id;
  for (const u of [{ login: 'gerente2.academia', nome: 'Gerente Loja 2 (teste)', papel: 'gerente', estabelecimentoId: loja2 }, { login: 'colaboradorb.academia', nome: 'Colaborador B (teste)', papel: 'funcionario', funcionarioId: fB }]) {
    senhas[u.login] = 'SenhaFicticia2026x'; auth.criarUsuario(db, { ...u, senha: senhas[u.login] });
  }
  const base = `http://127.0.0.1:${app.porta}`;
  const cliente = () => { const c = { cookie: '', csrf: '' };
    c.req = async (m, u, corpo) => { const r = await fetch(base + u, { method: m, headers: { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
      const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0]; return { status: r.status, dados: await r.json().catch(() => null) }; };
    c.entrar = async l => { const r = await c.req('POST', '/api/login', { login: l, senha: senhas[l] }); assert.equal(r.status, 200, `login ${l}`); c.csrf = r.dados.csrf; }; return c; };
  const entrar = async l => { const c = cliente(); await c.entrar(l); return c; };
  const fA = db.prepare("SELECT id FROM funcionarios WHERE nome = 'Colaborador A (teste)'").get().id;
  return { app, db, dir, arq, entrar, fA, fB, loja2 };
}
// Aprova (só nesta base temporária) toda a estrutura e os materiais, para haver cursos visíveis ao colaborador.
function aprovarTudo(db) {
  db.prepare("UPDATE acad_nos SET status = 'aprovado'").run();
  db.prepare("UPDATE conteudos SET status = 'aprovado'").run();
}
const SEGREDO_REFLEXAO = 'Reflexao ficticia privada XYZ-7781';
const SEGREDO_PDI = 'Objetivo ficticio de PDI QWE-4410';

test('Mundial Talentos: instrumento só após aprovação administrativa; voluntário, versionado, sem pontuação; compartilhamento granular e revogável; liderança só vê o compartilhado (T01–T13, T17, T18)', async () => {
  const A = await ambiente(); const { db } = A;
  const colab = await A.entrar('colaborador.academia'), ger = await A.entrar('gerente.academia'), ger2 = await A.entrar('gerente2.academia'),
    adm = await A.entrar('admin.academia'), ava = await A.entrar('avaliador.academia');

  // Sem aprovação: nada a responder (e nada pendente).
  let meu = await colab.req('GET', '/api/meu/talentos'); assert.equal(meu.status, 200);
  assert.equal(meu.dados.instrumento, null); assert.match(meu.dados.aviso, /voluntária/); assert.match(meu.dados.aviso, /não são teste psicológico/);
  assert.equal((await colab.req('POST', '/api/meu/talentos/preferencias', { respostas: { c1: 5 } })).status, 409);
  // Aprovação: só administração e com validação jurídica/LGPD registrada.
  const instr = (await adm.req('GET', '/api/talentos/instrumentos')).dados[0];
  assert.equal(instr.status, 'rascunho'); assert.equal(instr.conteudo.itens.length, 24);
  assert.equal((await ger.req('POST', `/api/talentos/instrumentos/${instr.id}/aprovar`, { validacao: 'Validação fictícia de teste' })).status, 403);
  assert.equal((await adm.req('POST', `/api/talentos/instrumentos/${instr.id}/aprovar`, {})).status, 422);
  assert.equal((await adm.req('POST', `/api/talentos/instrumentos/${instr.id}/aprovar`, { validacao: 'Parecer fictício de teste (base temporária)' })).status, 200);
  assert.throws(() => db.prepare("UPDATE tal_instrumentos SET conteudo = '{}' WHERE id = ?").run(instr.id), /imutável/);

  // T01/T03/T04: pular tudo não gera pendência; Espelho e indicadores idênticos antes e depois das respostas.
  const espelhoAntes = (await colab.req('GET', '/api/meu/espelho')).dados;
  const academiaAntes = (await colab.req('GET', '/api/meu/academia')).dados;
  meu = (await colab.req('GET', '/api/meu/talentos')).dados;
  assert.equal(meu.respostas, null); assert.deepEqual(meu.historico_respostas, []);
  assert.equal((await colab.req('POST', '/api/meu/talentos/preferencias', { respostas: {} })).status, 422, 'envio vazio não registra nada');
  assert.equal((await colab.req('POST', '/api/meu/talentos/preferencias', { respostas: { c1: 7 } })).status, 422);
  assert.equal((await colab.req('POST', '/api/meu/talentos/preferencias', { respostas: { zz: 3 } })).status, 422);
  // T02: preferências opostas coexistem; "depende" e "prefiro não responder" aceitos; itens pulados não aparecem (não viram zero).
  let r = await colab.req('POST', '/api/meu/talentos/preferencias', { respostas: { c1: 5, c2: 5, o1: 'depende', o2: 'nao_responder', l1: null } });
  assert.equal(r.status, 200); assert.equal(r.dados.versao, 1); assert.equal(r.dados.respondidos, 4);
  meu = (await colab.req('GET', '/api/meu/talentos')).dados;
  const com = meu.respostas.resumo.find(d => d.dimensao === 'Comunicação');
  assert.deepEqual(com.itens.map(i => i.resposta), ['Concordo totalmente', 'Concordo totalmente']);
  assert.deepEqual(meu.respostas.resumo.find(d => d.dimensao === 'Organização').itens.map(i => i.resposta), ['Depende da situação', 'Prefiro não responder']);
  assert.ok(!meu.respostas.resumo.some(d => d.dimensao === 'Colaboração'), 'item pulado não aparece');
  // T05: nenhum perfil, tipo, pontuação ou classificação inferidos.
  const txt = JSON.stringify(meu.respostas);
  for (const proibido of ['perfil', 'tipo_', 'pontuacao', 'media', 'classificacao', 'ranking', 'score']) assert.ok(!txt.includes(proibido), proibido);
  assert.deepEqual((await colab.req('GET', '/api/meu/espelho')).dados, espelhoAntes, 'T04: Espelho (ICP/IAP) inalterado');
  assert.deepEqual((await colab.req('GET', '/api/meu/academia')).dados, academiaAntes);
  // T10: nova versão conserva a anterior.
  r = await colab.req('POST', '/api/meu/talentos/preferencias', { respostas: { c1: 2 } });
  assert.equal(r.dados.versao, 2);
  meu = (await colab.req('GET', '/api/meu/talentos')).dados;
  assert.equal(meu.historico_respostas.length, 2); assert.equal(db.prepare('SELECT COUNT(*) n FROM tal_respostas WHERE funcionario_id = ?').get(A.fA).n, 2);
  assert.throws(() => db.prepare("UPDATE tal_respostas SET respostas = '{}'").run(), /imutável/);
  // Reflexões: opcionais, privadas, versionadas.
  assert.equal((await colab.req('POST', '/api/meu/talentos/reflexoes', { pergunta: 'T01', texto: '' })).status, 422);
  assert.equal((await colab.req('POST', '/api/meu/talentos/reflexoes', { pergunta: 'T99', texto: 'x' })).status, 422);
  assert.equal((await colab.req('POST', '/api/meu/talentos/reflexoes', { pergunta: 'T01', texto: SEGREDO_REFLEXAO })).dados.versao, 1);
  assert.equal((await colab.req('POST', '/api/meu/talentos/reflexoes', { pergunta: 'T01', texto: SEGREDO_REFLEXAO + ' revisada' })).dados.versao, 2);

  // T06: gerência de outra loja → 403. Avaliador não tem a visão de Talentos.
  assert.equal((await ger2.req('GET', `/api/funcionarios/${A.fA}/talentos`)).status, 403);
  assert.equal((await ava.req('GET', `/api/funcionarios/${A.fA}/talentos`)).status, 403);
  // T07: gerência da própria loja, sem compartilhamento, não vê respostas nem reflexões.
  let vis = await ger.req('GET', `/api/funcionarios/${A.fA}/talentos`);
  assert.equal(vis.status, 200); assert.equal(vis.dados.preferencias, null); assert.equal(vis.dados.pdi, null);
  assert.ok(!JSON.stringify(vis.dados).includes('Concordo') && !JSON.stringify(vis.dados).includes(SEGREDO_REFLEXAO));
  // Administração também não tem acesso irrestrito por padrão.
  assert.equal((await adm.req('GET', `/api/funcionarios/${A.fA}/talentos`)).dados.preferencias, null);
  // Compartilhar preferências → liderança vê o resumo literal da última versão; reflexões nunca.
  assert.equal((await colab.req('POST', '/api/meu/talentos/compartilhamentos', { escopo: 'preferencias', ativo: true })).status, 200);
  vis = (await ger.req('GET', `/api/funcionarios/${A.fA}/talentos`)).dados;
  assert.equal(vis.compartilhado.preferencias, true); assert.equal(vis.preferencias.resumo[0].itens[0].resposta, 'Discordo');
  assert.ok(!JSON.stringify(vis).includes(SEGREDO_REFLEXAO));
  // T08: revogação impede nova consulta (e o registro da concessão é preservado).
  await colab.req('POST', '/api/meu/talentos/compartilhamentos', { escopo: 'preferencias', ativo: false });
  vis = (await ger.req('GET', `/api/funcionarios/${A.fA}/talentos`)).dados;
  assert.equal(vis.preferencias, null); assert.equal(vis.compartilhado.preferencias, false);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM tal_compartilhamentos WHERE funcionario_id = ? AND revogado_em IS NOT NULL').get(A.fA).n, 1);
  assert.throws(() => db.prepare('UPDATE tal_compartilhamentos SET revogado_em = NULL').run(), /revogação/);

  // T12: PDI escolhido e revisável pelo colaborador (versões); comentário da liderança só com PDI compartilhado.
  assert.equal((await colab.req('POST', '/api/meu/talentos/pdi', { campos: { objetivo: '' } })).status, 422);
  const p1 = (await colab.req('POST', '/api/meu/talentos/pdi', { campos: { objetivo: SEGREDO_PDI, acao_prazo: 'Praticar três simulações em 30 dias (fictício)' } })).dados;
  const p2 = (await colab.req('POST', '/api/meu/talentos/pdi', { pdi_id: p1.pdi_id, campos: { objetivo: SEGREDO_PDI + ' ajustado' } })).dados;
  assert.equal(p2.versao, 2);
  assert.equal((await colab.req('GET', '/api/meu/talentos')).dados.pdi.planos[0].versoes.length, 2);
  assert.equal((await ger.req('POST', `/api/funcionarios/${A.fA}/talentos/comentarios`, { pdi_id: p1.pdi_id, texto: 'Comentário fictício' })).status, 403);
  await colab.req('POST', '/api/meu/talentos/compartilhamentos', { escopo: 'pdi', ativo: true });
  vis = (await ger.req('GET', `/api/funcionarios/${A.fA}/talentos`)).dados;
  assert.equal(vis.pdi[0].campos.objetivo, SEGREDO_PDI + ' ajustado'); assert.equal(vis.preferencias, null, 'compartilhar PDI não compartilha preferências');
  assert.equal((await ger.req('POST', `/api/funcionarios/${A.fA}/talentos/comentarios`, { pdi_id: p1.pdi_id, texto: 'Comentário fictício da liderança' })).status, 200);
  assert.equal((await colab.req('POST', '/api/meu/talentos/esclarecimentos', { pdi_id: p1.pdi_id, texto: 'Pedido fictício de esclarecimento' })).status, 200);
  assert.equal((await ger.req('GET', `/api/funcionarios/${A.fA}/talentos`)).dados.mensagens.length, 2);
  // Outro colaborador não acessa o PDI alheio.
  const colB = await A.entrar('colaboradorb.academia');
  assert.equal((await colB.req('POST', '/api/meu/talentos/pdi', { pdi_id: p1.pdi_id, campos: { objetivo: 'tentativa fictícia' } })).status, 404);
  assert.equal((await colB.req('GET', '/api/meu/talentos')).dados.pdi.planos.length, 0);

  // T09: a exportação pedagógica v2 não leva nada do Talentos. T11: a auditoria não guarda conteúdo.
  const ex = JSON.stringify(AX.exportar(db, { usuario: { id: 'x', nome: 'Administração (teste)', papel: 'admin' } }));
  for (const s of [SEGREDO_REFLEXAO, SEGREDO_PDI, 'tal_', 'Prefiro receber orientações']) assert.ok(!ex.includes(s), `exportação contém ${s}`);
  const aud = JSON.stringify(db.prepare('SELECT * FROM auditoria').all());
  for (const s of [SEGREDO_REFLEXAO, SEGREDO_PDI, 'Concordo', 'Comentário fictício', 'Pedido fictício']) assert.ok(!aud.includes(s), `auditoria contém ${s}`);
  assert.ok(db.prepare("SELECT 1 FROM auditoria WHERE acao = 'talentos_consultado'").get(), 'trilha de acesso sem conteúdo');
  // T18: nenhum outro módulo lê dados do Talentos (indicadores, Evolution, carreira, avaliação, certificação).
  const dirMod = path.join(__dirname, '..', 'src', 'modulos');
  for (const f of fs.readdirSync(dirMod).filter(f => f.endsWith('.js') && f !== 'talentos.js')) {
    const s = fs.readFileSync(path.join(dirMod, f), 'utf8');
    assert.ok(!/tal_(respostas|reflexoes|pdi|compartilhamentos|mensagens)|require\(['"]\.\/talentos['"]\)/.test(s), `${f} acessa dados do Talentos`);
  }
  const rotasTal = fs.readFileSync(path.join(__dirname, '..', 'src', 'rotas.js'), 'utf8').split('\n').filter(l => /TAL\./.test(l));
  assert.ok(rotasTal.every(l => /\/api\/(meu\/talentos|funcionarios\/:id\/talentos|talentos\/instrumentos)/.test(l)), 'Talentos só em rotas próprias');
  // T17: backup e restauração preservam versões, compartilhamentos e PDI.
  const dest = path.join(pasta(), 'copia.db'); backup(db, dest);
  const cp = abrir(dest);
  for (const t of ['tal_respostas', 'tal_reflexoes', 'tal_compartilhamentos', 'tal_pdi', 'tal_mensagens', 'tal_instrumentos'])
    assert.deepEqual(cp.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all(), db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all(), t);
  cp.close();
});

test('Fase 4: matrícula com versão do curso, retomada formativa, prática 0/1/2/P/NA (P não é zero), requisitos aprovados, proposta → conferência por outra pessoa → emissão idempotente', async () => {
  const A = await ambiente(); const { db } = A;
  aprovarTudo(db);
  const colab = await A.entrar('colaborador.academia'), ger = await A.entrar('gerente.academia'), ger2 = await A.entrar('gerente2.academia'),
    adm = await A.entrar('admin.academia'), ava = await A.entrar('avaliador.academia');
  const exp = (await colab.req('GET', '/api/meu/academia')).dados;
  const curso = exp.cursos.find(c => c.aulas.length && c.aulas.some(a => a.materiais.length));
  assert.ok(curso, 'há curso visível com aula e material');

  // Matrícula voluntária, idempotente, com a versão do curso.
  let m = await colab.req('POST', '/api/meu/formacao/matriculas', { curso_id: curso.id });
  assert.equal(m.status, 200); assert.equal(m.dados.versao_curso, db.prepare('SELECT versao FROM acad_nos WHERE id = ?').get(curso.id).versao);
  assert.equal((await colab.req('POST', '/api/meu/formacao/matriculas', { curso_id: curso.id })).dados.ja_existia, true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM acad_matriculas WHERE funcionario_id = ?').get(A.fA).n, 1);
  // Matrícula pela gestão: só na própria loja.
  assert.equal((await ger.req('POST', `/api/funcionarios/${A.fB}/matriculas`, { curso_id: curso.id })).status, 403);
  assert.equal((await ger2.req('POST', `/api/funcionarios/${A.fB}/matriculas`, { curso_id: curso.id })).status, 200);
  assert.equal((await colab.req('POST', `/api/meu/formacao/matriculas/${m.dados.id}/encerrar`, {})).status, 200);
  assert.throws(() => db.prepare("UPDATE acad_matriculas SET status = 'ativa' WHERE id = ?").run(m.dados.id), /encerrar/);
  m = await colab.req('POST', '/api/meu/formacao/matriculas', { curso_id: curso.id }); assert.equal(m.dados.ja_existia, false, 'nova matrícula após encerrar');

  // Sem requisitos aprovados: nunca apto.
  let est = (await colab.req('GET', `/api/meu/formacao/cursos/${curso.id}`)).dados;
  assert.equal(est.apto, false); assert.match(est.faltando[0], /não aprovados/);
  // Requisitos: só a administração; competência exige avaliação ou prática.
  const crit = [{ id: 'c1', texto: 'Cumprimenta e identifica a necessidade (fictício)' }, { id: 'c2', texto: 'Confirma o entendimento antes da oferta (fictício)' }];
  const req = { estudo: true, prova: { modulo: 'atendimento', nota_min: 70 }, pratica: { nivel_min: 1, criterios: crit }, certificado: { titulo: 'Certificação fictícia de teste', categoria: 'atendimento', natureza: 'competencia_tecnica', carga_horaria: 4 } };
  assert.equal((await ger.req('POST', `/api/academia/cursos/${curso.id}/requisitos`, req)).status, 403);
  assert.equal((await adm.req('POST', `/api/academia/cursos/${curso.id}/requisitos`, { ...req, prova: null, pratica: null })).status, 422);
  const rq = (await adm.req('POST', `/api/academia/cursos/${curso.id}/requisitos`, req)).dados;
  assert.equal((await ger.req('POST', `/api/academia/requisitos/${rq.id}/aprovar`, {})).status, 403);
  assert.equal((await adm.req('POST', `/api/academia/requisitos/${rq.id}/aprovar`, {})).status, 200);
  assert.throws(() => db.prepare("UPDATE acad_requisitos_cert SET requisitos = '{}' WHERE id = ?").run(rq.id), /imutáveis/);
  // Proposta antes de cumprir: recusada com o que falta.
  let pr = await ger.req('POST', '/api/certificacao/propostas', { funcionario_id: A.fA, curso_id: curso.id });
  assert.equal(pr.status, 409); assert.ok(pr.dados.detalhes?.faltando?.length >= 3 || /Requisitos/.test(pr.dados.erro));

  // Retomada formativa: grava etapa e respostas, nunca nota.
  const mat = curso.aulas.find(a => a.materiais.length).materiais[0];
  const provasAntes = db.prepare('SELECT COUNT(*) n FROM provas').get().n;
  assert.equal((await colab.req('PUT', `/api/meu/atividades/${mat.id}`, { etapa: 9, total: 3 })).status, 422);
  assert.equal((await colab.req('PUT', `/api/meu/atividades/${mat.id}`, { etapa: 2, total: 5, respostas: { b3: 1 } })).status, 200);
  const at = (await colab.req('GET', `/api/meu/atividades/${mat.id}`)).dados;
  assert.equal(at.registro.etapa, 2); assert.deepEqual(at.registro.respostas_formativas, { b3: 1 });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM provas').get().n, provasAntes, 'atividade formativa não cria prova nem nota');
  const colB = await A.entrar('colaboradorb.academia');
  assert.equal((await colB.req('GET', `/api/meu/atividades/${mat.id}`)).dados.registro, null, 'cada pessoa vê só o próprio registro');

  // Estudo (autodeclarado) e avaliação (prova finalizada, snapshot fictício).
  for (const a of curso.aulas) assert.equal((await colab.req('POST', '/api/meu/academia/progresso', { no_id: a.id, status: 'concluida' })).status, 200);
  db.prepare("INSERT INTO provas (id, funcionario_id, tipo, modulo, status, itens, criada_em, finalizada_em, nota, resultado) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(novoId(), A.fA, 'diagnostica', 'atendimento', 'finalizada', '[]', agora(), agora(), 80, '{}');
  // Prática: avaliador da loja; ninguém avalia a si mesmo; P = sem oportunidade → PENDENTE (T13), não reprovação.
  const fAva = db.prepare("SELECT id FROM funcionarios WHERE nome = 'Avaliador (teste)'").get().id;
  assert.equal((await ava.req('POST', `/api/funcionarios/${fAva}/praticas`, { curso_id: curso.id })).status, 403);
  assert.equal((await ger2.req('POST', `/api/funcionarios/${A.fA}/praticas`, { curso_id: curso.id })).status, 403);
  let pt = (await ava.req('POST', `/api/funcionarios/${A.fA}/praticas`, { curso_id: curso.id })).dados;
  assert.equal((await ava.req('PUT', `/api/praticas/${pt.id}`, { niveis: { c1: 3 } })).status, 422);
  assert.equal((await ava.req('PUT', `/api/praticas/${pt.id}`, { niveis: { c1: 2 }, concluir: true, evidencias: 'Observação fictícia completa' })).status, 422, 'todos os critérios');
  assert.equal((await ava.req('PUT', `/api/praticas/${pt.id}`, { niveis: { c1: 2, c2: 'P' }, concluir: true, evidencias: 'curta' })).status, 422, 'evidência obrigatória');
  assert.equal((await ava.req('PUT', `/api/praticas/${pt.id}`, { niveis: { c1: 2, c2: 'P' }, concluir: true, evidencias: 'Simulação fictícia em 08/12: cumprimentou e identificou a necessidade.' })).status, 200);
  est = (await colab.req('GET', `/api/meu/formacao/cursos/${curso.id}`)).dados;
  assert.equal(est.estudo.concluido, true); assert.equal(est.avaliacao.aprovada, true);
  assert.equal(est.pratica.situacao, 'pendente'); assert.equal(est.apto, false); assert.ok(est.faltando.some(f => /não é reprovação/.test(f)));
  assert.equal((await ava.req('PUT', `/api/praticas/${pt.id}`, { niveis: { c1: 0 } })).status, 409, 'prática concluída é imutável');
  pt = (await ava.req('POST', `/api/funcionarios/${A.fA}/praticas`, { curso_id: curso.id })).dados;
  await ava.req('PUT', `/api/praticas/${pt.id}`, { niveis: { c1: 1, c2: 'NA' }, concluir: true, evidencias: 'Nova simulação fictícia: confirmou o entendimento.' });
  est = (await ger.req('GET', `/api/funcionarios/${A.fA}/formacao/cursos/${curso.id}`)).dados;
  assert.equal(est.pratica.situacao, 'validada'); assert.equal(est.apto, true);
  assert.equal((await ger2.req('GET', `/api/funcionarios/${A.fA}/formacao/cursos/${curso.id}`)).status, 403);

  // Proposta → conferência (outra pessoa) → emissão; colaborador não propõe; reenvio idempotente.
  assert.equal((await colab.req('POST', '/api/certificacao/propostas', { funcionario_id: A.fA, curso_id: curso.id })).status, 403);
  assert.equal((await ger2.req('POST', '/api/certificacao/propostas', { funcionario_id: A.fA, curso_id: curso.id })).status, 403);
  const funcAntes = JSON.stringify(db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(A.fA));
  pr = (await ger.req('POST', '/api/certificacao/propostas', { funcionario_id: A.fA, curso_id: curso.id })).dados;
  assert.equal(pr.status, 'proposta');
  assert.equal((await ger.req('POST', '/api/certificacao/propostas', { funcionario_id: A.fA, curso_id: curso.id })).dados.ja_existia, true);
  assert.equal((await ger.req('POST', `/api/certificacao/propostas/${pr.id}/conferir`, {})).status, 403);
  assert.equal((await adm.req('POST', `/api/certificacao/propostas/${pr.id}/emitir`, {})).status, 409, 'sem conferência não emite');
  assert.equal((await adm.req('POST', `/api/certificacao/propostas/${pr.id}/conferir`, {})).status, 200);
  const certAntes = db.prepare('SELECT COUNT(*) n FROM certificados').get().n;
  const em = (await adm.req('POST', `/api/certificacao/propostas/${pr.id}/emitir`, {})).dados;
  assert.match(em.numero, /^AM-\d{4}-\d{6}$/);
  const em2 = (await adm.req('POST', `/api/certificacao/propostas/${pr.id}/emitir`, {})).dados;
  assert.equal(em2.numero, em.numero); assert.equal(em2.ja_existia, true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM certificados').get().n, certAntes + 1);
  assert.ok(db.prepare("SELECT 1 FROM certificado_eventos WHERE numero = ? AND evento = 'aprovacao'").get(em.numero));
  assert.throws(() => db.prepare("UPDATE cert_propostas SET status = 'proposta' WHERE id = ?").run(pr.id), /transição inválida/);
  assert.equal(JSON.stringify(db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(A.fA)), funcAntes, 'certificação não altera cadastro, função ou carreira');
  // Segregação: quem propõe não confere.
  const pr2 = (await adm.req('POST', '/api/certificacao/propostas', { funcionario_id: A.fA, curso_id: curso.id })).dados;
  assert.equal((await adm.req('POST', `/api/certificacao/propostas/${pr2.id}/conferir`, {})).status, 403);
  assert.equal((await adm.req('POST', `/api/certificacao/propostas/${pr2.id}/recusar`, { motivo: 'curto' })).status, 422);
  assert.equal((await adm.req('POST', `/api/certificacao/propostas/${pr2.id}/recusar`, { motivo: 'Recusa fictícia de teste automatizado' })).status, 200);
  // Lista por loja: gerência da Loja 2 não vê a proposta da Loja 1.
  assert.equal((await ger2.req('GET', '/api/certificacao/propostas')).dados.length, 0);
  assert.equal((await ger.req('GET', '/api/certificacao/propostas')).dados.length, 2);

  // Revisões espaçadas opcionais.
  const aula = curso.aulas[0];
  assert.equal((await colab.req('POST', '/api/meu/revisoes', { no_id: aula.id, dias: [2] })).status, 422);
  const rv = (await colab.req('POST', '/api/meu/revisoes', { no_id: aula.id, dias: [1, 7, 7] })).dados;
  assert.equal(rv.length, 2);
  assert.equal((await colab.req('POST', `/api/meu/revisoes/${rv[0].id}/feita`, {})).status, 200);
  assert.equal((await colB.req('POST', `/api/meu/revisoes/${rv[1].id}/feita`, {})).status, 404);
});

test('Fase 5: Aula Mundial validada no servidor (sem HTML, scripts ou URLs), versionada e entregue como dados; Mundial Lab', async () => {
  const A = await ambiente(); const { db } = A;
  const adm = await A.entrar('admin.academia'), colab = await A.entrar('colaborador.academia'), ger = await A.entrar('gerente.academia');
  const aula = { formato: 'aula-mundial/1', blocos: [
    { tipo: 'introducao', texto: 'Introdução fictícia de teste.' },
    { tipo: 'objetivo', itens: ['Objetivo fictício 1'] },
    { tipo: 'decisao', pergunta: 'Pergunta fictícia?', opcoes: [{ texto: 'A', adequada: true, feedback: 'Feedback A' }, { texto: 'B', adequada: false, feedback: 'Feedback B' }] },
    { tipo: 'decisao', pergunta: 'Outra pergunta fictícia?', opcoes: [{ texto: 'C', adequada: false, feedback: 'Feedback C' }, { texto: 'D', adequada: true, feedback: 'Feedback D' }] },
    { tipo: 'recuperacao', pergunta: 'O que lembrar?', resposta: 'Resposta fictícia.' },
    { tipo: 'cartoes', cartoes: [{ frente: 'Frente', verso: 'Verso' }] },
    { tipo: 'lab', simulador: 'margem', orientacao: 'Calcule a margem (fictício).' },
    { tipo: 'revisao', pontos: ['Ponto fictício'] } ] };
  const val = await adm.req('POST', '/api/academia/aula-mundial/validar', { estrutura: aula });
  assert.equal(val.status, 200); assert.deepEqual(val.dados.componentes, ['Mundial Cards', 'Mundial Lab', 'Mundial Challenge', 'Mundial Recall']);
  assert.equal((await ger.req('POST', '/api/academia/aula-mundial/validar', { estrutura: aula })).status, 403);
  const ruins = [
    { formato: 'aula-mundial/1', blocos: [{ tipo: 'texto', paragrafos: ['<script>alert(1)</script>'] }] },
    { formato: 'aula-mundial/1', blocos: [{ tipo: 'texto', paragrafos: ['<img src=x onerror=alert(1)>'] }] },
    { formato: 'aula-mundial/1', blocos: [{ tipo: 'exemplo', texto: 'clique', url: 'https://exemplo.invalid' }] },
    { formato: 'aula-mundial/1', blocos: [{ tipo: 'texto', paragrafos: ['ok'] }], html: '<b>x</b>' },
    { formato: 'aula-mundial/1', blocos: [{ tipo: 'exemplo', texto: 'javascript:alert(1)' }] },
    { formato: 'aula-mundial/1', blocos: [{ tipo: 'video', titulo: 'V', arquivo_id: '00000000-0000-0000-0000-000000000000', transcricao: 'T' }] },
    { formato: 'aula-mundial/1', blocos: [{ tipo: 'video', titulo: 'V', arquivo_id: 'https://exemplo.invalid/v.mp4', transcricao: 'T' }] },
    { formato: 'aula-mundial/1', blocos: [{ tipo: 'decisao', pergunta: 'P', opcoes: [{ texto: 'A', adequada: false, feedback: 'F' }, { texto: 'B', adequada: false, feedback: 'F' }] }] },
    { formato: 'aula-mundial/1', blocos: [{ tipo: 'lab', simulador: 'eval', orientacao: 'x' }] },
    { formato: 'outro', blocos: [{ tipo: 'texto', paragrafos: ['ok'] }] },
    '{nao json',
  ];
  for (const r of ruins) assert.equal((await adm.req('POST', '/api/academia/aula-mundial/validar', { estrutura: r })).status, 422, JSON.stringify(r).slice(0, 80));
  // Texto comum com palavras parecidas não é recusado (sem falso positivo).
  assert.equal((await adm.req('POST', '/api/academia/aula-mundial/validar', { estrutura: { formato: 'aula-mundial/1', blocos: [{ tipo: 'texto', paragrafos: ['A condição = sem desconto; a montagem online foi feita; 2 < 3 e 5 > 4.'] }] } })).status, 200);
  // Gravação no material (versionada) e entrega ao colaborador como DADOS (o navegador renderiza só texto).
  const salvo = ACAD.salvarConteudo(db, { modulo: 'atendimento', titulo: 'Aula Mundial fictícia', tipo: 'texto', estrutura: aula }, { id: 'adm', nome: 'Administração (teste)' });
  assert.throws(() => ACAD.salvarConteudo(db, { id: salvo.id, modulo: 'atendimento', titulo: 'Aula Mundial fictícia', tipo: 'texto', estrutura: ruins[0] }, { id: 'adm' }), e => e.status === 422);
  ACAD.salvarConteudo(db, { id: salvo.id, modulo: 'atendimento', titulo: 'Aula Mundial fictícia v2', tipo: 'texto', estrutura: { ...aula, blocos: aula.blocos.slice(0, 2) } }, { id: 'adm' });
  const snap = JSON.parse(db.prepare('SELECT snapshot FROM conteudo_versoes WHERE conteudo_id = ? ORDER BY versao DESC').get(salvo.id).snapshot);
  assert.equal(JSON.parse(snap.estrutura).blocos.length, 8, 'versão anterior preservada com a estrutura');
  assert.equal(db.prepare('SELECT status FROM conteudos WHERE id = ?').get(salvo.id).status, 'rascunho', 'nada é aprovado automaticamente');
  // Vincular a uma aula visível e aprovar (base temporária) para o colaborador receber.
  aprovarTudo(db);
  const exp = (await colab.req('GET', '/api/meu/academia')).dados;
  const aulaVis = exp.cursos.flatMap(c => c.aulas)[0];
  db.prepare('INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?,?,?,?,?)').run(novoId(), aulaVis.id, 'conteudo', salvo.id, 99, agora());
  const c = (await colab.req('GET', `/api/meu/conteudos/${salvo.id}`)).dados;
  assert.equal(c.estrutura.formato, 'aula-mundial/1'); assert.equal(c.estrutura.blocos.length, 2); assert.equal(typeof c.versao, 'number');
  // Mundial Lab.
  const lab = async (s, d) => colab.req('POST', `/api/lab/${s}`, d);
  let r = (await lab('margem', { custo: 100, preco: 250, margem_desejada: 50 })).dados.resultado;
  assert.equal(r.markup, 2.5); assert.equal(r.margem_percentual, 60); assert.equal(r.preco_para_margem, 200); assert.equal(r.lucro_bruto, 150);
  r = (await lab('parcelamento', { valor: 1000, parcelas: 10, juros_mensal: 0 })).dados.resultado; assert.equal(r.parcela, 100); assert.equal(r.juros_total, 0);
  r = (await lab('parcelamento', { valor: 1000, parcelas: 10, juros_mensal: 2 })).dados.resultado; assert.equal(r.parcela, 111.33);
  r = (await lab('transposicao', { esferico: 1, cilindrico: -2, eixo: 180 })).dados.resultado;
  assert.deepEqual(r.transposta, { esferico: -1, cilindrico: 2, eixo: 90 }); assert.equal(r.equivalente_esferico, 0);
  assert.equal((await lab('transposicao', { esferico: -1.5, cilindrico: -0.75, eixo: 90 })).dados.resultado.transposta.eixo, 180);
  assert.equal((await lab('transposicao', { esferico: 1.1, cilindrico: -2, eixo: 10 })).status, 422);
  assert.equal((await lab('transposicao', { esferico: 1, cilindrico: -2, eixo: 181 })).status, 422);
  assert.equal((await lab('teor_ouro', { quilates: 18 })).dados.resultado.milesimos, 750);
  assert.equal((await lab('teor_ouro', { milesimos: 925 })).dados.resultado.percentual, 92.5);
  assert.equal((await lab('margem', { custo: 'abc', preco: 1 })).status, 422);
  assert.equal((await lab('desconhecido', {})).status, 404);
  assert.equal((await colab.req('GET', '/api/lab/simuladores')).dados.find(s => s.id === 'transposicao').portao, 'especialista');
  const anon = await fetch(`http://127.0.0.1:${A.app.porta}/api/lab/margem`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"custo":1,"preco":2}' });
  assert.ok([401, 403].includes(anon.status));
});

test('intercâmbio v2 aceita Aula Mundial (estrutura): validada, liberada, aplicada em rascunho, reimportação idempotente, reversão; materiais sem estrutura mantêm o hash', async () => {
  const A = await ambiente(); const { db } = A;
  const ADMIN = { id: 'adm-teste', nome: 'Administração (teste)', papel: 'admin' }, ctx = { dirDados: A.dir, ambiente: 'academia_testes' };
  const ex = AX.exportar(db, { usuario: ADMIN });
  assert.ok(ex.materiais.every(m => !('estrutura' in m)), 'exportação sem estrutura quando não há');
  const p0 = AX.planejar(db, ex); assert.equal(p0.total.IGNORAR, p0.itens.length, 'hash dos materiais existentes inalterado');
  const aula = db.prepare("SELECT n.chave FROM acad_nos n JOIN acad_escolas e ON e.id = n.escola_id WHERE e.codigo = 'vendas' AND n.nivel = 'aula' ORDER BY n.chave LIMIT 1").get().chave;
  const estrutura = { formato: 'aula-mundial/1', blocos: [{ tipo: 'introducao', texto: 'Introdução fictícia.' }, { tipo: 'decisao', pergunta: 'Pergunta fictícia?', opcoes: [{ texto: 'A', adequada: true, feedback: 'Fa' }, { texto: 'B', adequada: false, feedback: 'Fb' }] }] };
  const pk = { formato: AX.FORMATO, pacote: { id: 'SINTETICO-21', versao: '0.0.1', gerado_em: '2026-12-08', autor: 'Teste automatizado (fictício)' }, nos: [], questoes: [], matriz: [], arquivar: [],
    materiais: [{ codigo: 'MAT-VE-T21-A01', versao_base: null, modulo: 'vendas', tipo: 'texto', titulo: 'Aula Mundial fictícia', corpo: 'Resumo fictício.', minutos: 10, estrutura, vinculos: [{ no: aula, ordem: 1 }], portao: 'editorial' }] };
  const ruim = JSON.parse(JSON.stringify(pk)); ruim.materiais[0].estrutura.blocos[0].texto = '<script>alert(1)</script>';
  assert.ok(AX.validarEsquema(ruim).some(e => /Aula Mundial inválida/.test(e)), 'estrutura com script recusada no esquema');
  let p = AX.planejar(db, pk);
  const it = p.itens.find(x => x.id === 'MAT-VE-T21-A01'); assert.equal(it.acao, 'BLOQUEAR');
  AX.registrarLiberacao(db, { item_tipo: 'material', identificador: 'MAT-VE-T21-A01', portao: 'editorial', hash_conteudo: it.hash_proposto, justificativa: 'Liberação fictícia de teste automatizado.' }, ADMIN);
  p = AX.planejar(db, pk); assert.equal(p.itens.find(x => x.id === 'MAT-VE-T21-A01').acao, 'INSERIR');
  const ap = AX.aplicar(db, pk, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx });
  const c = db.prepare("SELECT * FROM conteudos WHERE codigo = 'MAT-VE-T21-A01'").get();
  assert.equal(c.status, 'rascunho'); assert.equal(JSON.parse(c.estrutura).blocos.length, 2);
  assert.equal(AX.planejar(db, pk).itens.find(x => x.id === 'MAT-VE-T21-A01').acao, 'IGNORAR', 'reimportação idempotente');
  const ex2 = AX.exportar(db, { usuario: ADMIN });
  assert.deepEqual(ex2.materiais.find(m => m.codigo === 'MAT-VE-T21-A01').estrutura, estrutura);
  // Atualização da estrutura (versao_base 1) e reversão do lote restauram a estrutura anterior.
  const pk2 = JSON.parse(JSON.stringify(pk)); pk2.pacote.versao = '0.0.2'; pk2.materiais[0].versao_base = 1; pk2.materiais[0].estrutura.blocos[0].texto = 'Introdução fictícia revisada.';
  let p2 = AX.planejar(db, pk2); const it2 = p2.itens.find(x => x.id === 'MAT-VE-T21-A01');
  assert.ok(it2.diff.some(d => d.campo === 'estrutura'));
  AX.registrarLiberacao(db, { item_tipo: 'material', identificador: 'MAT-VE-T21-A01', portao: 'editorial', hash_conteudo: it2.hash_proposto, justificativa: 'Liberação fictícia de teste automatizado.' }, ADMIN);
  p2 = AX.planejar(db, pk2);
  const ap2 = AX.aplicar(db, pk2, { hash_plano: p2.hash_plano, usuario: ADMIN, ...ctx });
  assert.match(JSON.parse(db.prepare("SELECT estrutura FROM conteudos WHERE codigo = 'MAT-VE-T21-A01'").get().estrutura).blocos[0].texto, /revisada/);
  AX.reverter(db, ap2.lote, { usuario: ADMIN, ...ctx });
  assert.equal(JSON.parse(db.prepare("SELECT estrutura FROM conteudos WHERE codigo = 'MAT-VE-T21-A01'").get().estrutura).blocos[0].texto, 'Introdução fictícia.');
  assert.ok(ap.lote);
});
