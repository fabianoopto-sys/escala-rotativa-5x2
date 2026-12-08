'use strict';
// Academia 1.3 — preparação da Fase 3: ambiente exclusivo de testes da Academia, permissões D-A7 (servidor), liberação em lote (RR4),
// termos institucionais (RR7), propostas de melhoria, exportação da base de destino, backup/restauração e integridade dos históricos.
// Sempre em bases TEMPORÁRIAS; pacotes sintéticos; pessoas e usuários fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { iniciar } = require('../servidor');
const AX = require('../src/modulos/academia_intercambio');
const PROP = require('../src/modulos/academia_propostas');
const BK = require('../src/modulos/backup');

const ADMIN = { id: 'adm-teste', nome: 'Administração (teste)', papel: 'admin' }, GERENTE = { id: 'ger-teste', nome: 'Gerência (teste)', papel: 'gerente' };
const temporarios = [], abertos = [];
const pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'acad_f3_')); temporarios.push(d); return d; };
test.after(() => { for (const a of abertos) try { a.parar(); } catch { /* já parado */ } for (const d of temporarios) try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* arquivo preso no Windows */ } });

const TABELAS = ['acad_nos', 'acad_no_versoes', 'conteudos', 'conteudo_versoes', 'questoes', 'questao_versoes', 'acad_materiais', 'acad_vinculos_historico', 'acad_matriz', 'acad_importacoes',
  'acad_liberacoes', 'acad_liberacao_lotes', 'acad_propostas', 'acad_arquivos'];
const digital = db => Object.fromEntries(TABELAS.map(t => [t, crypto.createHash('sha256').update(JSON.stringify(db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all())).digest('hex')]));
const vazio = extra => ({ formato: AX.FORMATO, pacote: { id: 'SINTETICO-F3', versao: '0.0.1', gerado_em: '2026-12-07', autor: 'Teste automatizado (fictício)' }, nos: [], materiais: [], questoes: [], matriz: [], arquivar: [], ...extra });
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

// Ambiente de testes da Academia numa pasta temporária (o mesmo código do lançador, porta livre).
async function ambiente() {
  const dir = path.join(pasta(), 'academia_testes'); fs.mkdirSync(dir, { recursive: true });
  const arq = path.join(dir, 'academia_testes.db');
  const app = await iniciar({ porta: 0, arquivoBanco: arq, academiaTestes: true, agendador: false, silencioso: true }); abertos.push(app);
  const senhas = Object.fromEntries(fs.readFileSync(path.join(dir, 'ACESSO_INICIAL.txt'), 'utf8').split(/\r?\n/).map(l => l.trim().split(/\s+/)).filter(p => /\.academia$/.test(p[0] || '')).map(p => [p[0], p[1]]));
  const base = `http://127.0.0.1:${app.porta}`;
  const cliente = () => { const c = { cookie: '', csrf: '' };
    c.req = async (m, u, corpo) => { const r = await fetch(base + u, { method: m, headers: { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
      const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0]; return { status: r.status, dados: await r.json().catch(() => null) }; };
    c.entrar = async l => { const r = await c.req('POST', '/api/login', { login: l, senha: senhas[l] }); assert.equal(r.status, 200, `login ${l}`); c.csrf = r.dados.csrf; }; return c; };
  return { app, db: app.db, dir, arq, senhas, cliente, ctx: { dirDados: dir, ambiente: 'academia_testes' } };
}
const aulaDe = (db, escola) => db.prepare("SELECT n.* FROM acad_nos n JOIN acad_escolas e ON e.id = n.escola_id WHERE e.codigo = ? AND n.nivel = 'aula' AND n.modelo = 0 ORDER BY n.chave LIMIT 1").get(escola);

test('ambiente de testes da Academia: base, pasta, backups e porta próprios; mesma Academia da implantação real; usuários fictícios; nunca vira produção', async () => {
  const A = await ambiente();
  const { db } = A;
  assert.equal(JSON.parse(db.prepare("SELECT valor FROM config WHERE chave = 'ambiente_base'").get().valor), 'academia_testes');
  assert.equal(db.prepare('SELECT MAX(versao) v FROM _migracoes').get().v, 14);
  // Academia igual à de uma implantação real (base canônica construída do mesmo jeito, sem a demonstração).
  const can = path.join(pasta(), 'canonica.db');
  let c = await iniciar({ porta: 0, arquivoBanco: can, demo: false, agendador: false, silencioso: true }); require('../seed/base').carregarBase(c.db, { aprovarDemo: false }); c.parar();
  c = await iniciar({ porta: 0, arquivoBanco: can, demo: false, agendador: false, silencioso: true }); abertos.push(c);
  const chaves = d => d.prepare('SELECT chave FROM acad_nos ORDER BY chave').all().map(r => r.chave).join('|');
  const codigos = (d, t) => d.prepare(`SELECT codigo, status FROM ${t} ORDER BY codigo`).all().map(r => `${r.codigo}:${r.status}`).join('|');
  assert.equal(chaves(db), chaves(c.db)); assert.equal(codigos(db, 'conteudos'), codigos(c.db, 'conteudos')); assert.equal(codigos(db, 'questoes'), codigos(c.db, 'questoes'));
  // Pessoas e usuários exclusivamente fictícios, senhas aleatórias fora do Git; sem token de implantação.
  assert.ok(db.prepare('SELECT nome FROM funcionarios').all().every(f => / \(teste\)$/.test(f.nome)));
  assert.deepEqual(db.prepare('SELECT login FROM usuarios ORDER BY login').all().map(u => u.login), ['admin.academia', 'avaliador.academia', 'colaborador.academia', 'gerente.academia']);
  assert.equal(Object.keys(A.senhas).length, 4); assert.ok(Object.values(A.senhas).every(s => s.length >= 10 && !/demo/.test(s)));
  assert.ok(!fs.existsSync(path.join(A.dir, 'TOKEN_IMPLANTACAO.txt')));
  assert.equal(db.prepare("SELECT valor FROM config WHERE chave = 'implantacao_token'").get(), undefined);
  // Identificação visual e bloqueio de produção.
  const adm = A.cliente(); await adm.entrar('admin.academia');
  const eu = await adm.req('GET', '/api/eu'); assert.equal(eu.dados.ambiente, 'academia_testes'); assert.equal(eu.dados.demo, false);
  assert.equal((await adm.req('POST', '/api/implantacao/ativar', { confirmacao: 'ATIVAR' })).status, 409);
  assert.equal((await adm.req('POST', '/api/implantacao/etapas/usuarios', { situacao: 'concluida' })).status, 409);
  // Backups independentes: na pasta do ambiente, marcados "academia_testes"; não restauram em produção nem na demonstração.
  const b = BK.criar(db, { dirDados: A.dir, motivo: 'manual', ambiente: 'academia_testes' });
  assert.ok(fs.existsSync(path.join(A.dir, 'backups', b.arquivo)));
  assert.ok(BK.listar(A.dir, 'academia_testes').some(x => x.arquivo === b.arquivo));
  const k = BK.obterChave({ dirDados: A.dir, criar: false });
  const buf = fs.readFileSync(BK.caminhoBackup(A.dir, b.arquivo));
  assert.ok(BK.validar(buf, { chave: k.chave, ambiente: 'producao' }).erros.some(e => /academia_testes/.test(e)));
  assert.equal(BK.validar(buf, { chave: k.chave, ambiente: 'academia_testes' }).erros.length, 0);
  A.app.parar();
  // Isolamento: a base da Academia não abre como demonstração nem como produção; e o modo Academia não abre (nem migra) outra base.
  const hArq = sha(fs.readFileSync(A.arq));
  await assert.rejects(async () => iniciar({ porta: 0, arquivoBanco: A.arq, demo: true, agendador: false, silencioso: true }), /Separação de ambientes/);
  await assert.rejects(async () => iniciar({ porta: 0, arquivoBanco: A.arq, demo: false, agendador: false, silencioso: true }), /Separação de ambientes/);
  assert.equal(sha(fs.readFileSync(A.arq)), hArq);
  const demoArq = path.join(pasta(), 'outra_demo.db');
  const d = await iniciar({ porta: 0, arquivoBanco: demoArq, demo: true, agendador: false, silencioso: true }); d.parar();
  const hDemo = sha(fs.readFileSync(demoArq));
  await assert.rejects(async () => iniciar({ porta: 0, arquivoBanco: demoArq, academiaTestes: true, agendador: false, silencioso: true }), /não é uma base do ambiente de testes da Academia/);
  assert.equal(sha(fs.readFileSync(demoArq)), hDemo, 'arquivo de outro ambiente não é aberto nem alterado');
  await assert.rejects(async () => iniciar({ porta: 0, arquivoBanco: path.join(pasta(), 'plataforma.db'), academiaTestes: true, agendador: false, silencioso: true }), /não usa o arquivo plataforma\.db/);
  await assert.rejects(async () => iniciar({ porta: 0, arquivoBanco: path.join(pasta(), 'x.db'), academiaTestes: true, demo: true, agendador: false, silencioso: true }), /Separação de ambientes/);
  // Reabre normalmente no próprio modo (sem recriar usuários nem senhas).
  const de = await iniciar({ porta: 0, arquivoBanco: A.arq, academiaTestes: true, agendador: false, silencioso: true }); abertos.push(de);
  assert.equal(de.db.prepare('SELECT COUNT(*) n FROM usuarios').get().n, 4);
  // Lançador próprio: porta 8095 e pasta exclusiva; nenhum comando de exclusão nem alteração administrativa do Windows.
  const bat = fs.readFileSync(path.join(__dirname, '..', '..', 'iniciar_academia_testes.bat'), 'utf8');
  assert.match(bat, /servidor\.js --academia-testes --porta 8095/); assert.doesNotMatch(bat, /--demo|demo-admin|resetar/);
  assert.doesNotMatch(bat, /^\s*(del|erase|rd|rmdir)\b/im); assert.doesNotMatch(bat, /reg add|sc create|schtasks|netsh|setx/i);
});

test('D-A7: permissões por perfil na Academia — servidor recusa a escrita da gerência, de avaliadores e de colaboradores; gabaritos só para a administração', async () => {
  const A = await ambiente();
  const { db } = A;
  const adm = A.cliente(), ger = A.cliente(), ava = A.cliente(), col = A.cliente(), anon = A.cliente();
  await adm.entrar('admin.academia'); await ger.entrar('gerente.academia'); await ava.entrar('avaliador.academia'); await col.entrar('colaborador.academia');
  const aula = aulaDe(db, 'atendimento'), q = db.prepare("SELECT * FROM questoes WHERE modulo = 'atendimento' ORDER BY codigo LIMIT 1").get();
  const c = db.prepare('SELECT * FROM conteudos ORDER BY codigo LIMIT 1').get(), mat = db.prepare('SELECT id FROM acad_materiais LIMIT 1').get();
  const modelo = db.prepare("SELECT n.id FROM acad_nos n WHERE n.modelo = 1 AND n.nivel = 'curso' LIMIT 1").get();
  const pk = vazio({ materiais: [{ codigo: 'MAT-AT-P001', tipo: 'texto', titulo: 'Material fictício', corpo: 'Texto fictício.', portao: 'editorial', vinculos: [{ no: aula.chave, ordem: 50 }] }] });
  const escritas = [
    ['POST', '/api/academia/nos', { escola_id: aula.escola_id, nivel: 'trilha', titulo: '[x]' }], ['POST', `/api/academia/nos/${aula.id}`, { titulo: '[x]' }],
    ['POST', `/api/academia/nos/${aula.id}/status`, { status: 'revisao' }], ['POST', `/api/academia/nos/${aula.id}/materiais`, { tipo: 'conteudo', ref_id: c.id }],
    ['POST', `/api/academia/materiais/${mat.id}/remover`, {}], ['POST', `/api/academia/modelos/${modelo.id}/usar`, { escola_id: aula.escola_id, pai_id: aula.id }],
    ['POST', '/api/academia/importacao', { dados: {} }], ['POST', '/api/academia/arquivos', { nome: 'a.png', dataUrl: 'data:image/png;base64,AA==' }],
    ['POST', '/api/questoes', { id: q.id, enunciado: 'x' }], ['POST', `/api/questoes/${q.id}/status`, { status: 'revisao' }],
    ['POST', '/api/conteudos', { id: c.id, titulo: 'x' }], ['POST', `/api/conteudos/${c.id}/status`, { status: 'revisao' }],
    ['POST', '/api/academia/v2/aplicar', { pacote: pk, hash_plano: 'x', confirmar: true }], ['GET', '/api/academia/v2/exportar'],
    ['POST', '/api/academia/v2/liberacoes', { item_tipo: 'material', identificador: 'MAT-AT-P001', portao: 'editorial', hash_conteudo: 'a'.repeat(64), justificativa: 'Liberação fictícia.' }],
    ['POST', '/api/academia/v2/liberacoes/lote/previa', { pacote: pk, filtros: { escola: 'atendimento' } }], ['POST', '/api/academia/v2/liberacoes/lote', { pacote: pk, filtros: { escola: 'atendimento' }, itens: [], confirmar: true }],
    ['POST', '/api/academia/v2/termos', { termos: ['fundador'] }], ['POST', '/api/academia/v2/termos/adicionais', { adicionais: [] }],
    ['POST', '/api/academia/propostas/x/responder', { status: 'acolhida', resposta: 'Resposta fictícia.' }], ['POST', '/api/academia/matriz', {}], ['POST', '/api/academia/v2/lotes/x/reverter', { confirmar: true }],
  ];
  const antes = digital(db);
  for (const [m, u, corpo] of escritas) {
    assert.equal((await ger.req(m, u, corpo)).status, 403, `gerência: ${m} ${u}`);
    assert.equal((await ava.req(m, u, corpo)).status, 403, `avaliador: ${m} ${u}`);
    assert.equal((await col.req(m, u, corpo)).status, 403, `colaborador: ${m} ${u}`);
    assert.ok([401, 403].includes((await anon.req(m, u, corpo)).status), `anônimo: ${m} ${u}`);
  }
  assert.deepEqual(digital(db), antes, 'nenhuma tentativa recusada gravou algo');
  // Gerência: consulta autorizada, plano e simulação — sem gabaritos.
  for (const u of ['/api/academia/escolas', `/api/academia/escolas/${aula.escola_id}/arvore`, `/api/academia/nos/${aula.id}`, '/api/conteudos', '/api/academia/v2/lotes', '/api/academia/v2/termos', '/api/academia/v2/liberacoes', '/api/academia/v2/liberacoes/lotes', '/api/academia/propostas', '/api/academia/matriz'])
    assert.equal((await ger.req('GET', u)).status, 200, `gerência consulta ${u}`);
  const qs = await ger.req('GET', '/api/questoes');
  assert.ok(qs.dados.length >= 100 && qs.dados.every(x => !('gabarito' in x) && !('justificativa' in x) && !('explicacoes' in x)));
  const vs = await ger.req('GET', `/api/questoes/${q.id}/versoes`);
  assert.ok(vs.dados.length >= 1 && vs.dados.every(v => !('gabarito' in v.snapshot) && !('justificativa' in v.snapshot)));
  assert.ok((await adm.req('GET', `/api/questoes/${q.id}/versoes`)).dados.some(v => 'gabarito' in v.snapshot));
  // Plano/simulação com alteração de questão: a gerência vê que o gabarito muda, mas não o valor; a administração vê.
  const ex = AX.exportar(db), qx = ex.questoes.find(x => x.codigo === q.codigo);
  const novoGab = q.tipo === 'vf' ? !JSON.parse(q.gabarito) : (JSON.parse(q.gabarito) + 1) % JSON.parse(q.alternativas).length;
  const pq = vazio({ questoes: [{ codigo: q.codigo, versao_base: qx.versao_base, mesclar: true, gabarito: novoGab, justificativa: 'Justificativa fictícia alterada.' }] });
  for (const rota of ['/api/academia/v2/plano', '/api/academia/v2/simular']) {
    const pg = (await ger.req('POST', rota, { pacote: pq })).dados.itens.find(i => i.tipo === 'questao');
    assert.ok(pg.diff.length >= 1 && pg.diff.every(d => d.restrito === true && !('atual' in d) && !('proposto' in d)), `${rota}: sem valores de gabarito para a gerência`);
    const pa = (await adm.req('POST', rota, { pacote: pq })).dados.itens.find(i => i.tipo === 'questao');
    assert.ok(pa.diff.some(d => d.campo === 'gabarito' && 'atual' in d));
  }
  // Lote aplicado: o estado anterior da questão aparece só para a administração.
  const plano = (await adm.req('POST', '/api/academia/v2/plano', { pacote: pq })).dados;
  const ap = await adm.req('POST', '/api/academia/v2/aplicar', { pacote: pq, hash_plano: plano.hash_plano, confirmar: true });
  assert.equal(ap.status, 200, JSON.stringify(ap.dados));
  const lg = (await ger.req('GET', `/api/academia/v2/lotes/${ap.dados.lote}`)).dados.itens.find(i => i.tipo === 'questao');
  assert.equal(lg.antes.gabarito, '[restrito à administração]');
  assert.notEqual((await adm.req('GET', `/api/academia/v2/lotes/${ap.dados.lote}`)).dados.itens.find(i => i.tipo === 'questao').antes.gabarito, '[restrito à administração]');
  // Avaliador: só o necessário às suas atribuições (provas para correção); nada da Academia editorial.
  for (const u of ['/api/questoes', '/api/conteudos', '/api/academia/escolas', '/api/academia/propostas', '/api/academia/v2/lotes']) assert.equal((await ava.req('GET', u)).status, 403, `avaliador ${u}`);
  assert.equal((await ava.req('POST', '/api/academia/v2/plano', { pacote: pk })).status, 403);
  assert.equal((await ava.req('GET', '/api/provas')).status, 200);
  // Colaborador: conteúdos disponibilizados e o próprio desempenho; nada de rascunho, banco de questões ou gestão.
  assert.equal((await col.req('GET', '/api/meu/academia')).status, 200);
  assert.equal((await col.req('GET', `/api/meu/conteudos/${c.id}`)).status, 404, 'material em rascunho não é visível');
  for (const u of ['/api/questoes', '/api/conteudos', '/api/academia/escolas', '/api/academia/v2/termos', '/api/provas']) assert.equal((await col.req('GET', u)).status, 403, `colaborador ${u}`);
});

test('RR4: liberação em lote — só editorial e só para importação; pré-visualização, seleção explícita, hash individual, invalidação e separação de aprovação/publicação', async () => {
  const A = await ambiente();
  const { db, ctx } = A;
  const aulaA = aulaDe(db, 'atendimento'), aulaC = aulaDe(db, 'cultura');
  const mat = (cod, portao, corpo, no) => ({ codigo: cod, tipo: 'texto', titulo: `Material ${cod} (fictício)`, corpo, minutos: 5, portao, vinculos: [{ no, ordem: 40 }] });
  const pk = vazio({
    materiais: [mat('MAT-AT-L001', 'editorial', 'Texto editorial fictício 1.', aulaA.chave), mat('MAT-AT-L002', 'editorial', 'Texto editorial fictício 2.', aulaA.chave),
      mat('MAT-AT-L003', 'juridico', 'Texto normativo fictício.', aulaA.chave), mat('MAT-AT-L004', 'editorial', 'Nossa missão é um tema institucional fictício.', aulaA.chave),
      mat('MAT-AT-L005', 'especialista', 'Texto técnico fictício.', aulaA.chave), mat('MAT-CU-L006', 'editorial', 'Texto editorial fictício de outra escola.', aulaC.chave)],
    questoes: [{ codigo: 'AT-L001', versao_base: null, banco: 'atendimento', tipo: 'vf', dificuldade: 1, competencia: 'AP01', enunciado: 'Afirmação fictícia de teste?', gabarito: true, justificativa: 'Justificativa fictícia.', portao: 'editorial', vinculos: [{ no: aulaA.chave, ordem: 41 }] }],
  });
  // Filtros obrigatórios e portões proibidos em lote.
  assert.throws(() => AX.previaLiberacaoLote(db, pk, {}), e => e.status === 422);
  for (const p of ['juridico', 'institucional', 'especialista']) assert.throws(() => AX.previaLiberacaoLote(db, pk, { escola: 'atendimento', portao: p }), e => e.status === 422 && /individual/.test(e.detalhes.erros.join(' ')));
  const pv = AX.previaLiberacaoLote(db, pk, { escola: 'atendimento' });
  assert.equal(pv.finalidade, 'importacao');
  assert.deepEqual(pv.candidatos.map(c => `${c.tipo}:${c.id}`).sort(), ['material:MAT-AT-L001', 'material:MAT-AT-L002', 'questao:AT-L001']);
  assert.ok(pv.candidatos.every(c => c.portao === 'editorial' && /^[a-f0-9]{64}$/.test(c.hash)));
  assert.equal(pv.fora.portao_nao_editorial, 3, 'jurídico, especialista e institucional (detectado pelo texto) ficam fora');
  assert.equal(pv.fora.outra_escola_ou_curso, 1);
  assert.deepEqual(AX.previaLiberacaoLote(db, pk, { escola: 'atendimento', tipo: 'questao' }).candidatos.map(c => c.id), ['AT-L001']);
  const sel = pv.candidatos.filter(c => c.tipo === 'material').map(c => ({ tipo: c.tipo, id: c.id, hash: c.hash }));
  const pedido = extra => ({ pacote: pk, filtros: { escola: 'atendimento' }, itens: sel, justificativa: 'Revisão editorial fictícia registrada pela administração (teste).', confirmar: true, ...extra });
  const antes = digital(db);
  assert.throws(() => AX.liberarLote(db, pedido(), GERENTE), e => e.status === 403);
  assert.throws(() => AX.liberarLote(db, pedido({ confirmar: undefined }), ADMIN), e => e.status === 400);
  assert.throws(() => AX.liberarLote(db, pedido({ justificativa: 'curta' }), ADMIN), e => e.status === 422);
  assert.throws(() => AX.liberarLote(db, pedido({ itens: [] }), ADMIN), e => e.status === 422);
  assert.throws(() => AX.liberarLote(db, pedido({ itens: Array.from({ length: 101 }, (_, i) => ({ tipo: 'material', id: `X${i}`, hash: 'a'.repeat(64) })) }), ADMIN), e => e.status === 422);
  assert.throws(() => AX.liberarLote(db, pedido({ itens: [{ ...sel[0], hash: 'b'.repeat(64) }] }), ADMIN), e => e.status === 409);
  const jur = AX._planejar(db, pk)._interno.find(i => i.id === 'MAT-AT-L003');
  assert.throws(() => AX.liberarLote(db, pedido({ itens: [{ tipo: 'material', id: 'MAT-AT-L003', hash: jur.hash_proposto }] }), ADMIN), e => e.status === 409, 'jurídico não entra em lote');
  assert.throws(() => AX.liberarLote(db, pedido({ itens: [sel[0], sel[0]] }), ADMIN), e => e.status === 409);
  assert.throws(() => AX.liberarLote(db, pedido({ filtros: { escola: 'atendimento', portao: 'juridico' } }), ADMIN), e => e.status === 422);
  assert.deepEqual(digital(db), antes, 'tentativas recusadas não gravam nada');
  // Concorrência: pré-visualização feita, conteúdo do pacote alterado antes de liberar → recusado.
  const pk2 = JSON.parse(JSON.stringify(pk)); pk2.materiais[0].corpo = 'Texto editorial fictício 1 (alterado depois da pré-visualização).';
  assert.throws(() => AX.liberarLote(db, { ...pedido(), pacote: pk2 }, ADMIN), e => e.status === 409 && /mudou/.test(e.detalhes.erros.join(' ')));
  // Liberação: um lote + uma liberação individual por item, presa ao hash, com responsável e data.
  const r = AX.liberarLote(db, pedido(), ADMIN);
  assert.equal(r.quantidade, 2); assert.equal(r.finalidade, 'importacao');
  const lote = AX.loteLiberacao(db, r.lote_id);
  assert.equal(lote.quantidade, 2); assert.equal(lote.liberado_por, ADMIN.nome); assert.ok(lote.criado_em); assert.deepEqual(lote.filtros, { escola: 'atendimento' });
  assert.deepEqual(lote.itens.map(i => [i.identificador, i.hash_conteudo]).sort(), sel.map(s => [s.id, s.hash]).sort());
  assert.ok(db.prepare('SELECT * FROM acad_liberacoes WHERE lote_id = ?').all(r.lote_id).every(l => l.finalidade === 'importacao' && l.portao === 'editorial'));
  const p = AX.planejar(db, pk), acao = id => p.itens.find(i => i.id === id).acao;
  assert.equal(acao('MAT-AT-L001'), 'INSERIR'); assert.equal(acao('MAT-AT-L002'), 'INSERIR');
  for (const id of ['MAT-AT-L003', 'MAT-AT-L004', 'MAT-AT-L005', 'MAT-CU-L006', 'AT-L001']) assert.equal(acao(id), 'BLOQUEAR', id);
  // Separação: aplicar não aprova nem publica — os itens entram em rascunho e não aparecem para colaboradores.
  const ap = AX.aplicar(db, pk, { hash_plano: p.hash_plano, aceitar_bloqueios: true, usuario: ADMIN, ...ctx });
  assert.ok(ap.aplicado);
  for (const cod of ['MAT-AT-L001', 'MAT-AT-L002']) assert.equal(db.prepare('SELECT status FROM conteudos WHERE codigo = ?').get(cod).status, 'rascunho');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM conteudos WHERE codigo IN ('MAT-AT-L003', 'MAT-AT-L004', 'MAT-AT-L005', 'MAT-CU-L006')").get().n, 0, 'bloqueados não entram');
  const col = A.cliente(); await col.entrar('colaborador.academia');
  assert.equal((await col.req('GET', `/api/meu/conteudos/${db.prepare("SELECT id FROM conteudos WHERE codigo = 'MAT-AT-L001'").get().id}`)).status, 404);
  // Invalidação: o mesmo item com outro texto volta a ser bloqueado (a liberação vale só para o hash liberado).
  const pk3 = vazio({ materiais: [{ ...pk.materiais[0], codigo: 'MAT-AT-L001', versao_base: 1, corpo: 'Texto editorial fictício 1, versão nova.' }] });
  const it3 = AX.planejar(db, pk3).itens.find(i => i.id === 'MAT-AT-L001');
  assert.equal(it3.acao, 'BLOQUEAR'); assert.ok(it3.portao_pendente);
  // Liberação individual (outros portões) continua disponível, item a item.
  AX.registrarLiberacao(db, { item_tipo: 'material', identificador: 'MAT-AT-L003', portao: 'juridico', hash_conteudo: jur.hash_proposto, justificativa: 'Parecer jurídico fictício (teste).' }, ADMIN);
  assert.equal(AX.planejar(db, pk).itens.find(i => i.id === 'MAT-AT-L003').acao, 'INSERIR');
  // Registros imutáveis.
  assert.throws(() => db.prepare('UPDATE acad_liberacao_lotes SET quantidade = 9').run(), /imutável/);
  assert.throws(() => db.prepare('DELETE FROM acad_liberacao_lotes').run(), /não pode ser excluído/);
  assert.throws(() => db.prepare('UPDATE acad_liberacoes SET hash_conteudo = ?').run('c'.repeat(64)), /imutável/);
  // Pela API: gerência vê os lotes de liberação, não cria; administração cria com auditoria.
  const adm = A.cliente(), ger = A.cliente(); await adm.entrar('admin.academia'); await ger.entrar('gerente.academia');
  assert.equal((await ger.req('GET', '/api/academia/v2/liberacoes/lotes')).dados.length, 1);
  const pvH = await adm.req('POST', '/api/academia/v2/liberacoes/lote/previa', { pacote: pk, filtros: { escola: 'atendimento', tipo: 'questao' } });
  assert.equal(pvH.status, 200);
  const lh = await adm.req('POST', '/api/academia/v2/liberacoes/lote', { pacote: pk, filtros: { escola: 'atendimento', tipo: 'questao' }, itens: pvH.dados.candidatos.map(c => ({ tipo: c.tipo, id: c.id, hash: c.hash })), justificativa: 'Revisão editorial fictícia da questão (teste HTTP).', confirmar: true });
  assert.equal(lh.status, 200);
  assert.ok(db.prepare("SELECT 1 FROM auditoria WHERE acao = 'acad_v2_liberacao_lote'").get());
});

test('dependências bloqueadas: liberar em lote o item inferior não aplica nada sem o superior', async () => {
  const A = await ambiente();
  const { db, ctx } = A;
  const T = 'atendimento/trilha:trilha-normativa-ficticia';
  const pk = vazio({
    nos: [{ chave: T, pai: null, escola: 'atendimento', nivel: 'trilha', versao_base: null, titulo: 'Trilha normativa fictícia', portao: 'juridico' },
      { chave: `${T}/curso:curso-ficticio`, pai: T, nivel: 'curso', versao_base: null, titulo: 'Curso fictício', portao: 'editorial' }],
    materiais: [{ codigo: 'MAT-AT-D001', tipo: 'texto', titulo: 'Material dependente (fictício)', corpo: 'Texto fictício.', portao: 'editorial', vinculos: [{ no: `${T}/curso:curso-ficticio`, ordem: 1 }] }],
  });
  const pv = AX.previaLiberacaoLote(db, pk, { escola: 'atendimento' });
  assert.deepEqual(pv.candidatos.map(c => c.id).sort(), [`${T}/curso:curso-ficticio`, 'MAT-AT-D001'].sort());
  assert.ok(pv.candidatos.every(c => c.depende_de_bloqueado), 'curso e material dependem da trilha jurídica');
  assert.equal(pv.fora.portao_nao_editorial, 1);
  assert.equal(AX.previaLiberacaoLote(db, pk, { escola: 'atendimento', curso: `${T}/curso:curso-ficticio` }).candidatos.length, 2, 'filtro por curso');
  AX.liberarLote(db, { pacote: pk, filtros: { escola: 'atendimento' }, itens: pv.candidatos.map(c => ({ tipo: c.tipo, id: c.id, hash: c.hash })), justificativa: 'Revisão editorial fictícia do curso e do material.', confirmar: true }, ADMIN);
  const p = AX.planejar(db, pk);
  for (const i of p.itens.filter(x => x.tipo !== 'vinculo')) assert.equal(i.acao, 'BLOQUEAR', i.id);
  assert.match(p.itens.find(i => i.id === `${T}/curso:curso-ficticio`).motivos.join(' '), /Depende do item superior/);
  assert.equal(p.itens.find(i => i.tipo === 'vinculo').acao, 'BLOQUEAR');
  const antes = digital(db);
  const r = AX.aplicar(db, pk, { hash_plano: p.hash_plano, aceitar_bloqueios: true, usuario: ADMIN, ...ctx });
  assert.ok(r.nadaAFazer || r.itensAplicados === 0 || r.aplicado === false, JSON.stringify(r).slice(0, 300));
  const depois = digital(db);
  for (const t of ['acad_nos', 'conteudos', 'acad_materiais']) assert.equal(depois[t], antes[t], t);
});

test('RR7: termos institucionais — lista-base preservada, adicionais por categoria, sem falsos positivos do vocabulário óptico e sem falsos negativos', async () => {
  const A = await ambiente();
  const { db } = A;
  const cfg = AX.termosConfig(db);
  assert.deepEqual(cfg.base, AX.TERMOS_PADRAO, 'lista existente preservada');
  for (const t of AX.TERMOS_PADRAO) assert.ok(cfg.termos.includes(t));
  assert.deepEqual(Object.keys(cfg.categorias).sort(), ['fundacao', 'fundadores', 'historia', 'lema', 'missao', 'outro', 'valores', 'visao']);
  for (const k of ['fundacao', 'fundadores', 'historia', 'missao', 'visao', 'valores', 'lema']) assert.ok(cfg.adicionais.some(t => t.categoria === k && t.ativo), `categoria ${k} com termo ativo`);
  const nada = ['O problema da visão de perto é comum depois dos 40 anos.', 'Confira os valores de lentes e armações na tabela.', 'Missão do dia: organizar a vitrine.',
    'A fundação do prédio foi reformada.', 'Registre a história clínica do cliente.', 'Um dilema comum no atendimento.', 'Visão monocular e binocular.', 'Valores de referência do exame.',
    'Fundadorismo não é uma palavra da lista.', 'A visão da lente multifocal.'];
  for (const t of nada) assert.deepEqual(AX.detectarTermos(db, t), [], `falso positivo: "${t}"`);
  const casos = [['Nossa missão é atender bem.', 'nossa missão'], ['NOSSOS VALORES', 'nossos valores'], ['A empresa foi fundada em [ano].', 'foi fundada'], ['Conheça os Fundadores.', 'fundadores'],
    ['O nosso lema guia a equipe.', 'lema'], ['Juntos somos mais fortes!', 'juntos somos mais fortes'], ['A historia da empresa (sem acento).', 'história da empresa'],
    ['MISSÃO\nMUNDIAL', 'missão mundial'], ['fundação-da-empresa', 'fundação da empresa'], ['A visão da empresa para 2030.', 'visão da empresa'], ['Nossa trajetória: a trajetória da empresa.', 'trajetória da empresa']];
  for (const [t, termo] of casos) assert.ok(AX.detectarTermos(db, t).includes(termo), `falso negativo: "${t}" → ${termo}`);
  // Administração mantém a lista; gerência não.
  assert.throws(() => AX.definirTermosAdicionais(db, [], GERENTE), e => e.status === 403);
  assert.throws(() => AX.definirTermosAdicionais(db, [{ termo: 'x', categoria: 'historia' }], ADMIN), e => e.status === 422);
  assert.throws(() => AX.definirTermosAdicionais(db, [{ termo: 'nosso legado', categoria: 'inventada' }], ADMIN), e => e.status === 422);
  const lista = cfg.adicionais.map(t => t.termo === 'lema' ? { ...t, ativo: false } : t);
  AX.definirTermosAdicionais(db, [...lista, { termo: 'nosso legado', categoria: 'historia', ativo: true }], ADMIN);
  assert.deepEqual(AX.detectarTermos(db, 'O nosso lema guia a equipe.'), []);
  assert.deepEqual(AX.detectarTermos(db, 'Nosso legado é fictício.'), ['nosso legado']);
  assert.deepEqual(AX.detectarTermos(db, 'Conheça os Fundadores.'), ['fundadores'], 'a lista-base continua valendo');
  // No plano: menção institucional vira portão "institucional"; sem menção, continua o portão declarado.
  const aula = aulaDe(db, 'cultura');
  const pk = vazio({ materiais: [{ codigo: 'MAT-CU-R001', tipo: 'texto', titulo: 'Texto fictício', corpo: 'Nossa missão é fictícia.', portao: 'editorial', vinculos: [{ no: aula.chave, ordem: 60 }] },
    { codigo: 'MAT-CU-R002', tipo: 'texto', titulo: 'Texto fictício 2', corpo: 'Ajuste de lentes para melhorar a visão.', portao: 'editorial', vinculos: [{ no: aula.chave, ordem: 61 }] }] });
  const p = AX.planejar(db, pk);
  assert.equal(p.itens.find(i => i.id === 'MAT-CU-R001').portao, 'institucional');
  assert.equal(p.itens.find(i => i.id === 'MAT-CU-R002').portao, 'editorial');
  // HTTP: teste de texto disponível à gestão; edição só da administração.
  const ger = A.cliente(); await ger.entrar('gerente.academia');
  assert.deepEqual((await ger.req('POST', '/api/academia/v2/termos/testar', { texto: 'Nossos valores' })).dados.encontrados, ['nossos valores']);
  assert.equal((await ger.req('POST', '/api/academia/v2/termos/adicionais', { adicionais: [] })).status, 403);
});

test('propostas de melhoria (D-A7): gerência propõe e vê as próprias; administração responde uma única vez; registro imutável e sem efeito no conteúdo', async () => {
  const A = await ambiente();
  const { db } = A;
  const ger = A.cliente(), adm = A.cliente(); await ger.entrar('gerente.academia'); await adm.entrar('admin.academia');
  const aula = aulaDe(db, 'atendimento');
  const antes = digital(db);
  assert.equal((await ger.req('POST', '/api/academia/propostas', { item_tipo: 'no', item_ref: aula.chave, texto: 'curta' })).status, 422);
  assert.equal((await ger.req('POST', '/api/academia/propostas', { item_tipo: 'no', item_ref: 'nao/existe', texto: 'Proposta fictícia para item inexistente.' })).status, 404);
  const p1 = await ger.req('POST', '/api/academia/propostas', { item_tipo: 'no', item_ref: aula.chave, texto: 'Proposta fictícia: incluir um exemplo prático nesta aula.' });
  assert.equal(p1.status, 200);
  const q = db.prepare('SELECT codigo FROM questoes ORDER BY codigo LIMIT 1').get();
  assert.equal((await ger.req('POST', '/api/academia/propostas', { item_tipo: 'questao', item_ref: q.codigo, texto: 'Proposta fictícia: revisar a clareza do enunciado.' })).status, 200);
  await adm.req('POST', '/api/academia/propostas', { item_tipo: 'geral', texto: 'Proposta fictícia da administração (geral).' });
  const minhas = (await ger.req('GET', '/api/academia/propostas')).dados;
  assert.equal(minhas.length, 2, 'a gerência vê só as próprias');
  assert.equal((await adm.req('GET', '/api/academia/propostas')).dados.length, 3);
  assert.equal((await ger.req('POST', `/api/academia/propostas/${p1.dados.id}/responder`, { status: 'acolhida', resposta: 'Resposta fictícia.' })).status, 403);
  assert.equal((await adm.req('POST', `/api/academia/propostas/${p1.dados.id}/responder`, { status: 'acolhida', resposta: 'Acolhida para a próxima revisão (fictício).' })).status, 200);
  assert.equal((await adm.req('POST', `/api/academia/propostas/${p1.dados.id}/responder`, { status: 'recusada', resposta: 'Segunda resposta (fictício).' })).status, 409);
  assert.throws(() => db.prepare('UPDATE acad_propostas SET texto = ? WHERE id = ?').run('alterado', p1.dados.id), /imutável/);
  assert.throws(() => db.prepare('DELETE FROM acad_propostas').run(), /não pode ser excluída/);
  const depois = digital(db);
  for (const t of ['acad_nos', 'acad_no_versoes', 'conteudos', 'questoes', 'questao_versoes', 'acad_materiais']) assert.equal(depois[t], antes[t], `proposta não altera ${t}`);
  assert.ok(db.prepare("SELECT 1 FROM auditoria WHERE acao = 'acad_proposta_respondida'").get());
  assert.throws(() => PROP.propor(db, { item_tipo: 'geral', texto: 'Proposta fictícia de avaliador.' }, { id: 'x', papel: 'avaliador' }), e => e.status === 403);
});

test('exportação v2 da base de destino: identificação da base, reimportação idempotente, aviso de pacote de outra base; backup e restauração preservam históricos e lotes', async () => {
  const A = await ambiente();
  const { db, ctx } = A;
  const ex = AX.exportar(db, { usuario: ADMIN });
  assert.match(ex.informativo.base.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.equal(ex.informativo.base.ambiente, 'academia_testes'); assert.equal(ex.informativo.base.esquema, 14); assert.ok(ex.informativo.base.versao_app);
  assert.equal(ex.pacote.base_esperada, ex.informativo.base.id);
  assert.equal(AX.exportar(db).informativo.base.id, ex.informativo.base.id, 'identificação estável');
  assert.equal(ex.nos.length, 151); assert.equal(ex.materiais.length, 60); assert.equal(ex.questoes.length, 124);
  const p = AX.planejar(db, ex);
  assert.equal(p.valido, true); assert.equal(p.total.IGNORAR, 151 + 60 + 124 + ex.informativo.contagens.vinculos + ex.matriz.length);
  for (const a of ['INSERIR', 'ATUALIZAR', 'CONFLITO', 'BLOQUEAR']) assert.equal(p.total[a], 0, a);
  assert.deepEqual(p.avisos, []);
  const outra = JSON.parse(JSON.stringify(ex)); outra.pacote.base_esperada = crypto.randomUUID();
  assert.equal(AX.planejar(db, outra).avisos.length, 1);
  const antes = digital(db);
  const r = AX.aplicar(db, ex, { hash_plano: p.hash_plano, usuario: ADMIN, ...ctx });
  assert.ok(r.nadaAFazer); assert.deepEqual(digital(db), antes, 'reimportação não grava nada');
  // Operações com histórico → backup → nova operação → restauração: volta ao estado do backup, históricos e lotes inteiros.
  const aula = aulaDe(db, 'atendimento');
  const pk = vazio({ materiais: [{ codigo: 'MAT-AT-B001', tipo: 'texto', titulo: 'Material fictício (backup)', corpo: 'Texto fictício.', vinculos: [{ no: aula.chave, ordem: 70 }] }] });
  const ap = AX.aplicar(db, pk, { hash_plano: AX.planejar(db, pk).hash_plano, usuario: ADMIN, ...ctx });
  assert.ok(ap.aplicado);
  const bk = BK.criar(db, { dirDados: A.dir, motivo: 'manual', ambiente: 'academia_testes' });
  const estado = digital(db);
  PROP.propor(db, { item_tipo: 'geral', texto: 'Proposta fictícia posterior ao backup.' }, { id: 'g', papel: 'gerente', nome: 'Gerente (teste)' });
  AX.reverter(db, ap.lote, { usuario: ADMIN, ...ctx });
  assert.notDeepEqual(digital(A.app.db), estado);
  A.app.contexto.restaurarBase(bk.arquivo);
  const rest = digital(A.app.db);
  for (const t of TABELAS) assert.equal(rest[t], estado[t], `restauração: ${t}`);
  assert.equal(A.app.db.prepare("SELECT COUNT(*) n FROM acad_importacoes WHERE tipo = 'aplicacao'").get().n, 1);
  // Históricos continuam imutáveis depois da restauração.
  assert.throws(() => A.app.db.prepare('DELETE FROM conteudo_versoes').run());
  assert.throws(() => A.app.db.prepare('DELETE FROM acad_vinculos_historico').run());
});
