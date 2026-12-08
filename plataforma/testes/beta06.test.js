'use strict';
// BETA 0.6 — DSR × segundo dia de folga, sincronização semiautomática (leitura), situação da escala sem depender só do prazo,
// estrutura pedagógica da Academia, editor/versionamento/aprovação humana, importação estruturada, experiência do funcionário,
// arquivos privados, transações aninhadas, verificação atual da agenda, permissões e privacidade. Somente dados fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { abrir, transacao } = require('../src/db');
const { iniciar } = require('../servidor');
const { SENHAS_DEMO, popular } = require('../seed/demo');
const D = require('../src/util/datas');
const ESC = require('../src/modulos/escala_integracao');
const ES = require('../src/modulos/escala_sincronizacao');
const DISP = require('../src/modulos/disponibilidade');
const AE = require('../src/modulos/academia_estrutura');
const ACAD = require('../src/modulos/academia');

const segunda = D.somarDias(D.hoje(), -((D.diaSemana(D.hoje()) + 6) % 7));
function base() {
  const db = abrir(':memory:'); popular(db); AE.garantirEstrutura(db);
  const loja = n => db.prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(n).id;
  return { db, l1: loja('Loja 1'), l2: loja('Loja 2') };
}
// Semana 5×2 fictícia: folgas na quarta (i=2) e no domingo (i=6).
function backup(pessoas, { semanas = 3, inicio = segunda, codigo = (k, i) => (i === 2 || i === 6 ? 'F' : 'T'), extra = {} } = {}) {
  const weeks = {};
  for (let w = 0; w < semanas; w++) {
    const seg = D.somarDias(inicio, 7 * w), rows = {};
    pessoas.forEach((p, k) => { rows[p.id] = Array.from({ length: 7 }, (_, i) => codigo(k, i, w)); });
    weeks[`Local|${seg}`] = { week: seg, rows, status: 'planejada', savedAt: `${D.somarDias(D.hoje(), -1)}T10:00:00.000Z` };
  }
  return JSON.stringify({ employees: pessoas, configs: { Local: { teams: { enabled: true, lunch: { '1': '11:00-12:00', '2': '12:00-13:00' } } } }, weeks, ...extra });
}
const emp = (id, name) => ({ id, name, role: 'Vendedor', team: '1', in: '09:00', out: '18:00', break: 60, vacations: [], absences: [] });
const usuarioAdm = { id: null, nome: 'Admin teste', papel: 'admin' }, usuarioGer = { id: null, nome: 'Gerente teste', papel: 'gerente' };

// ---------- §1 DSR × segundo dia de folga ----------
test('descanso: folga importada fica "não identificada" (nunca presumida); classificação humana justificada, imutável e sem dois DSR na semana', () => {
  const { db, l2 } = base();
  const f = db.prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome').get(l2);
  ESC.aplicar(db, backup([emp('e1', f.nome)]), { estabelecimentoId: l2, vinculos: { e1: f.id } });
  const quarta = D.somarDias(segunda, 9), domingo = D.somarDias(segunda, 13);
  const dias = ES.anotarDescansos(db, db.prepare("SELECT * FROM escala_dias WHERE funcionario_id = ? AND situacao = 'folga'").all(f.id));
  assert.ok(dias.length >= 6 && dias.every(d => d.descanso_efetivo === 'nao_identificada' && d.descanso_origem === 'escala'));
  // Disponibilidade continua "conflito", com o texto de folga não identificada (revisão solicitada).
  const disp = DISP.consultar(db, f.id, `${quarta}T10:00`, `${quarta}T10:30`);
  assert.equal(disp.estado, 'conflito'); assert.match(disp.motivos.join(' '), /folga não identificada/);
  assert.throws(() => ES.classificar(db, { funcionario_id: f.id, data: quarta, descanso: 'dsr', justificativa: 'curta' }, usuarioAdm), /Justifique/);
  assert.throws(() => ES.classificar(db, { funcionario_id: f.id, data: D.somarDias(segunda, 8), descanso: 'dsr', justificativa: 'Conferido com o escritório contábil.' }, usuarioAdm), /folga/); // dia de trabalho
  const r = ES.classificar(db, { funcionario_id: f.id, data: domingo, descanso: 'dsr', justificativa: 'Conferido com o escritório contábil.', complementar: true }, usuarioAdm);
  assert.deepEqual(r.classificados.map(c => c.descanso), ['dsr', 'segunda_folga']);
  assert.equal(ES.descansoEfetivo(db, f.id, quarta).descanso, 'segunda_folga');
  assert.match(DISP.consultar(db, f.id, `${domingo}T10:00`, `${domingo}T10:30`).motivos.join(' '), /DSR/);
  assert.match(DISP.consultar(db, f.id, `${quarta}T10:00`, `${quarta}T10:30`).motivos.join(' '), /segundo dia de folga/);
  // Dois DSR na mesma semana: recusado (reclassificar o outro dia antes).
  assert.throws(() => ES.classificar(db, { funcionario_id: f.id, data: quarta, descanso: 'dsr', justificativa: 'Tentativa de segundo DSR na semana.' }, usuarioAdm), /Já existe um DSR/);
  // Imutável: nem alteração nem exclusão.
  assert.throws(() => db.prepare("UPDATE escala_descansos SET descanso = 'dsr'").run(), /imutável/);
  assert.throws(() => db.prepare('DELETE FROM escala_descansos').run(), /não pode ser excluída/);
  // Reimportação preserva a classificação humana (tabela própria).
  ESC.aplicar(db, backup([emp('e1', f.nome)]), { estabelecimentoId: l2 });
  assert.equal(ES.descansoEfetivo(db, f.id, domingo).descanso, 'dsr');
  // Complemento ambíguo (3 folgas na semana) não é aplicado: aviso.
  const g = db.prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome LIMIT 1 OFFSET 1').get(l2);
  ESC.aplicar(db, backup([emp('e1', f.nome), emp('e2', g.nome)], { codigo: (k, i) => (k === 1 && [0, 2, 6].includes(i)) || (k === 0 && (i === 2 || i === 6)) ? 'F' : 'T' }), { estabelecimentoId: l2, vinculos: { e2: g.id } });
  const amb = ES.classificar(db, { funcionario_id: g.id, data: domingo, descanso: 'dsr', justificativa: 'Conferido com o escritório contábil.', complementar: true }, usuarioAdm);
  assert.equal(amb.classificados.length, 1); assert.match(amb.avisos.join(' '), /classifique cada uma/);
  const pend = ES.pendenciasDescanso(db, l2, { inicio: segunda });
  assert.ok(pend.total.dsr >= 2 && pend.total.nao_identificada > 0);
});

// ---------- §2 Situação e sincronização semiautomática ----------
test('situação: não depende só do prazo — versão pendente e período vencido = desatualizada; fonte confirmada renova; horizonte curto = incompleta', () => {
  const { db, l2 } = base();
  const fsL2 = db.prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome').all(l2);
  const idE = (f, i) => f.id_escala_5x2 || 'p' + i;
  const pessoas = fsL2.map((f, i) => emp(idE(f, i), f.nome)), vinc = Object.fromEntries(fsL2.filter(f => !f.id_escala_5x2).map(f => [idE(f, fsL2.indexOf(f)), f.id]));
  ESC.aplicar(db, backup(pessoas, { semanas: 4 }), { estabelecimentoId: l2, vinculos: vinc });
  let s = ES.situacao(db, l2);
  assert.equal(s.estado, 'atualizada', JSON.stringify(s.limitacoes));
  assert.ok(s.versaoRotulo.includes('Não informada')); assert.ok(s.atualizadoNaFonte);
  // Importação antiga, mas fonte conferida ontem (pasta): continua atualizada.
  db.prepare('UPDATE escala_importacoes SET importado_em = ?, verificado_em = ?').run(`${D.somarDias(D.hoje(), -20)}T10:00:00.000Z`, `${D.somarDias(D.hoje(), -1)}T10:00:00.000Z`);
  assert.equal(ES.situacao(db, l2).estado, 'atualizada');
  assert.ok(ES.confirmaDia(db, l2, D.somarDias(D.hoje(), 2)).atualizada);
  // Nova versão pendente → desatualizada, e a disponibilidade deixa de ser "confirmada".
  ES.registrarPendente(db, { estabelecimentoId: l2, origem: 'envio', texto: backup(pessoas, { semanas: 5 }) });
  s = ES.situacao(db, l2); assert.equal(s.estado, 'desatualizada'); assert.ok(s.pendente);
  assert.equal(ES.confirmaDia(db, l2, D.somarDias(D.hoje(), 2)).atualizada, false);
  // Horizonte não coberto → incompleta.
  const { db: db2, l2: m2 } = base();
  const f2 = db2.prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome').all(m2);
  ESC.aplicar(db2, backup(f2.map((f, i) => emp(idE(f, i), f.nome)), { semanas: 1 }), { estabelecimentoId: m2, vinculos: Object.fromEntries(f2.filter(f => !f.id_escala_5x2).map(f => [idE(f, f2.indexOf(f)), f.id])) });
  assert.equal(ES.situacao(db2, m2).estado, 'incompleta');
});

test('sincronização: pasta detecta versões (pendente até confirmação), mesma versão só confirma a fonte, substituição, descarte justificado e aplicação', () => {
  const { db, l2 } = base();
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'pm_sinc_'));
  const f = db.prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome').get(l2);
  assert.equal(ES.verificarPasta(db, null).configurada, false);
  fs.writeFileSync(path.join(pasta, 'loja2.json'), backup([emp('e1', f.nome)]));
  fs.writeFileSync(path.join(pasta, 'nao-e-json.txt'), 'x');
  assert.deepEqual(ES.pastaInfo(pasta).arquivos.map(a => a.nome), ['loja2.json']);
  assert.throws(() => ES.salvarMapeamento(db, { '../segredo.json': l2 }), /inválido/);
  assert.throws(() => ES.lerArquivo(pasta, '../x.json'), /inválido/);
  ES.salvarMapeamento(db, { 'loja2.json': l2 });
  let v = ES.verificarPasta(db, pasta);
  assert.equal(v.resultados[0].resultado, 'nova_pendencia');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM escala_dias WHERE estabelecimento_id = ?').get(l2).n, 0, 'nada aplicado sem confirmação');
  assert.equal(ES.verificarPasta(db, pasta).resultados[0].resultado, 'pendente', 'sem duplicar pendências');
  // Nova versão antes da confirmação: a anterior é substituída.
  fs.writeFileSync(path.join(pasta, 'loja2.json'), backup([emp('e1', f.nome)], { semanas: 4 }));
  ES.verificarPasta(db, pasta);
  const lista = ES.listar(db);
  assert.deepEqual(lista.map(x => x.status).sort(), ['pendente', 'substituida']);
  const pend = lista.find(x => x.status === 'pendente');
  const det = ES.detalhe(db, pend.id);
  assert.ok(det.alteracoes.incluidos === 0 && det.analise.pessoas[0].situacao === 'sugerido', 'sem vínculo, nenhum dia entra');
  assert.throws(() => ES.descartar(db, pend.id, { motivo: 'curto' }), /motivo/);
  const r = ES.aplicarPendente(db, pend.id, { usuarioId: null, vinculos: { e1: f.id } });
  assert.equal(r.dias, 28);
  assert.equal(db.prepare('SELECT conteudo FROM escala_sincronizacoes WHERE id = ?').get(pend.id).conteudo, '', 'conteúdo bruto não é guardado após a decisão');
  assert.throws(() => ES.aplicarPendente(db, pend.id, {}), /já está/);
  // Mesmo arquivo: só confirma a fonte (verificado_em), sem nova pendência.
  db.prepare('UPDATE escala_importacoes SET verificado_em = ?').run('2000-01-01T00:00:00.000Z');
  assert.equal(ES.verificarPasta(db, pasta).resultados[0].resultado, 'sem_alteracao');
  assert.ok(db.prepare('SELECT verificado_em FROM escala_importacoes ORDER BY importado_em DESC').get().verificado_em > '2001');
  // Versão descartada não volta a ser pendência.
  fs.writeFileSync(path.join(pasta, 'loja2.json'), backup([emp('e1', f.nome)], { semanas: 2 }));
  const id2 = ES.verificarPasta(db, pasta).resultados[0].id;
  ES.descartar(db, id2, { usuarioId: null, motivo: 'Arquivo gerado por engano no teste.' });
  assert.equal(ES.verificarPasta(db, pasta).resultados[0].resultado, 'descartada_antes');
  fs.rmSync(pasta, { recursive: true, force: true });
});

// ---------- §6–8 Academia ----------
test('academia: 9 escolas + modelos, materiais existentes organizados sem perder versões/status, hierarquia validada', () => {
  const { db } = base();
  const esc = AE.escolas(db);
  assert.deepEqual(esc.map(e => e.nome), ['Escola de Cultura Mundial', 'Escola de Atendimento', 'Escola de Vendas', 'Escola de Óptica', 'Escola de Joalheria', 'Escola de Relojoaria', 'Escola Mundial Home', 'Escola de Operações', 'Escola de Liderança']);
  const conts = db.prepare("SELECT COUNT(*) n FROM conteudos WHERE status <> 'arquivado'").get().n, qs = db.prepare("SELECT COUNT(*) n FROM questoes WHERE status <> 'arquivado' AND modulo <> 'autoconhecimento'").get().n; // autoconhecimento: vinculado pela unidade (questoes_auditoria)
  assert.equal(db.prepare("SELECT COUNT(*) n FROM acad_materiais WHERE tipo = 'conteudo'").get().n, conts);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM acad_materiais WHERE tipo = 'questao'").get().n, qs);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM acad_nos WHERE origem = 'migracao' AND status <> 'rascunho'").get().n, 0, 'organização inicial não aprova nada');
  // Idempotente.
  const n = db.prepare('SELECT COUNT(*) n FROM acad_nos').get().n; AE.garantirEstrutura(db);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM acad_nos').get().n, n);
  // Nenhum conteúdo especializado criado: escolas técnicas vazias; modelos só com marcadores.
  const optica = esc.find(e => e.nome === 'Escola de Óptica');
  assert.equal(AE.arvore(db, optica.id).nos.length, 0);
  assert.ok(db.prepare("SELECT titulo FROM acad_nos WHERE modelo = 1 AND nivel <> 'curso'").all().every(x => /\[.+\]/.test(x.titulo)));
  // Hierarquia.
  assert.throws(() => AE.criarNo(db, { escola_id: optica.id, nivel: 'curso', titulo: 'Curso solto' }, usuarioAdm), /precisa estar dentro/);
  const tr = AE.criarNo(db, { escola_id: optica.id, nivel: 'trilha', titulo: '[Trilha]' }, usuarioAdm).id;
  assert.throws(() => AE.criarNo(db, { escola_id: optica.id, pai_id: tr, nivel: 'aula', titulo: '[Aula]' }, usuarioAdm), /não pode ficar dentro/);
  const atend = esc.find(e => e.codigo === 'atendimento');
  assert.throws(() => AE.criarNo(db, { escola_id: atend.id, pai_id: tr, nivel: 'curso', titulo: '[Curso]' }, usuarioAdm), /outra escola/);
});

test('academia: versionamento, aprovação só da administração, edição de aprovado volta para revisão, modelo não é aprovado e gera curso em rascunho', () => {
  const { db } = base();
  const esc = AE.escolas(db).find(e => e.codigo === 'vendas');
  const tr = AE.criarNo(db, { escola_id: esc.id, nivel: 'trilha', titulo: '[Trilha de vendas]' }, usuarioGer).id;
  AE.mudarStatus(db, tr, 'revisao', usuarioGer);
  assert.throws(() => AE.mudarStatus(db, tr, 'aprovado', usuarioGer), /administração/);
  assert.throws(() => AE.mudarStatus(db, tr, 'arquivado', usuarioAdm) && AE.mudarStatus(db, tr, 'aprovado', usuarioAdm), /Não é possível/);
  AE.mudarStatus(db, tr, 'rascunho', usuarioAdm); AE.mudarStatus(db, tr, 'revisao', usuarioAdm); AE.mudarStatus(db, tr, 'aprovado', usuarioAdm);
  const e = AE.editarNo(db, tr, { titulo: '[Trilha de vendas — v2]' }, usuarioGer);
  assert.ok(e.voltouParaRevisao); assert.equal(db.prepare('SELECT status FROM acad_nos WHERE id = ?').get(tr).status, 'revisao');
  const versoes = db.prepare('SELECT evento FROM acad_no_versoes WHERE no_id = ? ORDER BY id').all(tr).map(v => v.evento);
  assert.ok(versoes.includes('criacao') && versoes.includes('edicao') && versoes.includes('status:aprovado'));
  assert.throws(() => db.prepare('DELETE FROM acad_no_versoes').run(), /não pode ser excluído/);
  const modelo = db.prepare("SELECT id FROM acad_nos WHERE modelo = 1 AND nivel = 'curso' LIMIT 1").get().id;
  AE.mudarStatus(db, modelo, 'revisao', usuarioAdm);
  assert.throws(() => AE.mudarStatus(db, modelo, 'aprovado', usuarioAdm), /Modelos não são aprovados/);
  const c = AE.clonarModelo(db, modelo, { escola_id: esc.id, pai_id: tr, titulo: '[Curso de vendas]' }, usuarioGer).id;
  const arv = AE.arvore(db, esc.id).nos[0].filhos.find(x => x.id === c);
  assert.equal(arv.titulo, '[Curso de vendas]'); assert.ok(arv.filhos.length >= 2);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM acad_nos WHERE escola_id = ? AND status <> 'rascunho' AND id <> ?").get(esc.id, tr).n, 0);
});

test('academia: importação estruturada valida (prévia) e importa tudo em rascunho, inclusive questões; nada aprovado', () => {
  const { db } = base();
  const modelo = AE.modeloImportacao();
  const previa = AE.importar(db, modelo, { usuario: usuarioAdm });
  assert.ok(previa.valido && !previa.aplicado); assert.equal(previa.contagem.questoes, 1);
  const ruim = JSON.parse(JSON.stringify(modelo)); ruim.trilhas[0].cursos[0].modulos[0].aulas[0].materiais[1].url = 'http://inseguro';
  ruim.trilhas[0].cursos[0].modulos[0].aulas[0].questoes[0].gabarito = 9;
  const r = AE.importar(db, ruim, { aplicar: true, usuario: usuarioAdm });
  assert.equal(r.aplicado, false); assert.ok(r.erros.some(e => /https/.test(e)) && r.erros.some(e => /Gabarito/.test(e)));
  assert.equal(AE.importar(db, { formato: 'outro' }).valido, false);
  const qAntes = db.prepare('SELECT COUNT(*) n FROM questoes').get().n;
  const ok = AE.importar(db, modelo, { aplicar: true, usuario: usuarioAdm });
  assert.ok(ok.aplicado);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM questoes').get().n, qAntes + 1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM acad_nos WHERE origem = 'importacao' AND status <> 'rascunho'").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM conteudos WHERE autor LIKE 'Importação%' AND status <> 'rascunho'").get().n, 0);
});

test('experiência: só aprovado em toda a cadeia e aplicável à função; obrigatório × opcional; progresso autodeclarado não altera competências', () => {
  const { db } = base();
  const esc = AE.escolas(db).find(e => e.codigo === 'atendimento');
  const vend = db.prepare("SELECT id FROM funcoes WHERE nome = 'Vendedor'").get().id, caixa = db.prepare("SELECT id FROM funcoes WHERE nome = 'Caixa'").get().id;
  const fv = db.prepare('SELECT id FROM funcionarios WHERE funcao_id = ? AND ativo = 1 LIMIT 1').get(vend).id;
  const aprovar = id => { AE.mudarStatus(db, id, 'revisao', usuarioAdm); AE.mudarStatus(db, id, 'aprovado', usuarioAdm); };
  const tr = AE.criarNo(db, { escola_id: esc.id, nivel: 'trilha', titulo: '[Trilha]' }, usuarioAdm).id;
  const cObrig = AE.criarNo(db, { escola_id: esc.id, pai_id: tr, nivel: 'curso', titulo: '[Curso obrigatório]', obrigatoria_para: [vend] }, usuarioAdm).id;
  const cCaixa = AE.criarNo(db, { escola_id: esc.id, pai_id: tr, nivel: 'curso', titulo: '[Curso só do caixa]', funcoes: [caixa] }, usuarioAdm).id;
  const cOpc = AE.criarNo(db, { escola_id: esc.id, pai_id: tr, nivel: 'curso', titulo: '[Curso opcional]' }, usuarioAdm).id;
  const mod = AE.criarNo(db, { escola_id: esc.id, pai_id: cObrig, nivel: 'modulo', titulo: '[Módulo]' }, usuarioAdm).id;
  const aula = AE.criarNo(db, { escola_id: esc.id, pai_id: mod, nivel: 'aula', titulo: '[Aula]' }, usuarioAdm).id;
  const rasc = ACAD.salvarConteudo(db, { modulo: 'atendimento', titulo: '[Material em rascunho]', tipo: 'texto', corpo: 'x' }, usuarioAdm).id;
  AE.vincular(db, aula, { tipo: 'conteudo', ref_id: rasc });
  // Nada aprovado: nada aparece.
  assert.equal(AE.experiencia(db, fv).cursos.filter(c => c.titulo.startsWith('[')).length, 0);
  for (const id of [tr, cObrig, cCaixa, cOpc, mod]) aprovar(id);
  let e = AE.experiencia(db, fv), meus = e.cursos.filter(c => c.titulo.startsWith('['));
  assert.deepEqual(meus.map(c => [c.titulo, c.aplicacao]), [['[Curso obrigatório]', 'obrigatorio'], ['[Curso opcional]', 'opcional']], 'curso do caixa não aparece para vendedor');
  assert.equal(meus[0].totalAulas, 0, 'aula ainda não aprovada não aparece');
  aprovar(aula);
  e = AE.experiencia(db, fv); const ob = e.cursos.find(c => c.id === cObrig);
  assert.equal(ob.totalAulas, 1); assert.equal(ob.aulas[0].materiais.length, 0, 'material em rascunho nunca aparece');
  assert.equal(AE.materialPermitido(db, fv, rasc), false);
  const niveisAntes = db.prepare('SELECT COUNT(*) n FROM niveis_demonstrados WHERE funcionario_id = ?').get(fv).n;
  AE.registrarProgresso(db, fv, aula, 'concluida');
  e = AE.experiencia(db, fv);
  assert.equal(e.cursos.find(c => c.id === cObrig).situacao, 'estudo_concluido');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM niveis_demonstrados WHERE funcionario_id = ?').get(fv).n, niveisAntes, 'progresso não altera nível de competência');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM certificados WHERE funcionario_id = ? AND emitido_em > datetime('now', '-1 minute')").get(fv)?.n ?? 0, 0);
  // Curso não aplicável: progresso recusado.
  const modC = AE.criarNo(db, { escola_id: esc.id, pai_id: cCaixa, nivel: 'modulo', titulo: '[M]' }, usuarioAdm).id; aprovar(modC);
  const aulaC = AE.criarNo(db, { escola_id: esc.id, pai_id: modC, nivel: 'aula', titulo: '[A]' }, usuarioAdm).id; aprovar(aulaC);
  assert.throws(() => AE.registrarProgresso(db, fv, aulaC, 'concluida'), /não aplicável/);
  // Edição do curso aprovado volta para revisão e o curso some da experiência até nova aprovação.
  AE.editarNo(db, cObrig, { descricao: 'Nova descrição' }, usuarioGer);
  assert.ok(!AE.experiencia(db, fv).cursos.some(c => c.id === cObrig));
});

test('transação aninhada: erro interno desfaz só o savepoint; erro externo desfaz tudo', () => {
  const db = abrir(':memory:');
  db.exec('CREATE TABLE t (v TEXT)');
  transacao(db, () => { db.prepare("INSERT INTO t VALUES ('a')").run(); try { transacao(db, () => { db.prepare("INSERT INTO t VALUES ('b')").run(); throw new Error('x'); }); } catch { /* esperado */ } });
  assert.deepEqual(db.prepare('SELECT v FROM t').all().map(r => r.v), ['a']);
  assert.throws(() => transacao(db, () => { transacao(db, () => db.prepare("INSERT INTO t VALUES ('c')").run()); throw new Error('y'); }), /y/);
  assert.deepEqual(db.prepare('SELECT v FROM t').all().map(r => r.v), ['a']);
});

// ---------- HTTP ----------
let app, url, pasta;
test.before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'pm_sinc_http_'));
  app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: true, agendador: false, silencioso: true, pastaEscala: pasta }); url = `http://127.0.0.1:${app.porta}`;
});
test.after(async () => { await app.parar(); fs.rmSync(pasta, { recursive: true, force: true }); });
function cliente() {
  const c = { cookie: '', csrf: '' };
  c.req = async (metodo, u, corpo) => {
    const hd = { Cookie: c.cookie, 'X-CSRF': c.csrf };
    let body; if (corpo !== undefined) { body = JSON.stringify(corpo); hd['Content-Type'] = 'application/json'; }
    const r = await fetch(url + u, { method: metodo, headers: hd, body });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    return { status: r.status, headers: r.headers, dados: (r.headers.get('content-type') || '').includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  c.entrar = async login => { const r = await c.req('POST', '/api/login', { login, senha: SENHAS_DEMO[login] }); assert.equal(r.status, 200); c.csrf = r.dados.csrf; };
  return c;
}
const db = () => app.db;
const lojaId = n => db().prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(n).id;

test('HTTP: sincronização e descansos — permissões (gerente lê, só admin decide), pasta só pelo servidor', async () => {
  const a = cliente(); await a.entrar('admin');
  const g = cliente(); await g.entrar('gerente1');
  const l2 = lojaId('Loja 2');
  const f = db().prepare('SELECT * FROM funcionarios WHERE estabelecimento_id = ? AND ativo = 1 ORDER BY nome').get(l2);
  fs.writeFileSync(path.join(pasta, 'escala_loja2.json'), backup([emp('h1', f.nome)]));
  let s = await a.req('GET', '/api/escala/sincronizacao');
  assert.equal(s.status, 200); assert.ok(s.dados.pasta.configurada); assert.ok(s.dados.pasta.arquivos.some(x => x.nome === 'escala_loja2.json')); assert.equal(s.dados.automaticaDisponivel, false);
  const sg = await g.req('GET', '/api/escala/sincronizacao');
  assert.equal(sg.status, 200); assert.equal(sg.dados.pasta.arquivos, undefined, 'gerente não vê nomes de arquivos do servidor');
  assert.equal((await g.req('PUT', '/api/escala/sincronizacao/mapeamento', { arquivos: { 'escala_loja2.json': l2 } })).status, 403);
  assert.equal((await a.req('PUT', '/api/escala/sincronizacao/mapeamento', { arquivos: { 'escala_loja2.json': l2 } })).status, 200);
  assert.equal((await g.req('POST', '/api/escala/sincronizacao/verificar', {})).status, 403);
  const v = await a.req('POST', '/api/escala/sincronizacao/verificar', {});
  assert.equal(v.dados.resultados[0].resultado, 'nova_pendencia');
  const id = v.dados.resultados[0].id;
  assert.equal((await g.req('POST', `/api/escala/sincronizacoes/${id}/aplicar`, {})).status, 403);
  assert.equal((await g.req('GET', `/api/escala/sincronizacoes/${id}`)).status, 403);
  const ap = await a.req('POST', `/api/escala/sincronizacoes/${id}/aplicar`, { vinculos: { h1: f.id } });
  assert.equal(ap.status, 200, JSON.stringify(ap.dados));
  const sit = (await a.req('GET', '/api/escala/situacao')).dados.find(x => x.estabelecimento_id === l2);
  assert.equal(sit.modo, 'semiautomatica'); assert.match(sit.origem, /pasta de sincronização/);
  // Descansos: lista para gerente, classificação só admin.
  const dom = D.somarDias(segunda, 13);
  assert.equal((await g.req('POST', '/api/escala/descansos', { funcionario_id: f.id, data: dom, descanso: 'dsr', justificativa: 'Conferido com o escritório contábil.' })).status, 403);
  const c = await a.req('POST', '/api/escala/descansos', { funcionario_id: f.id, data: dom, descanso: 'dsr', justificativa: 'Conferido com o escritório contábil.' });
  assert.equal(c.status, 200);
  const sem = await a.req('GET', `/api/escala/semana?funcionario_id=${f.id}&inicio=${D.somarDias(segunda, 7)}&fim=${D.somarDias(segunda, 13)}`);
  assert.equal(sem.dados.find(d => d.data === dom).descanso_efetivo, 'dsr');
  assert.equal(sem.dados.find(d => d.data === D.somarDias(segunda, 9)).descanso_efetivo, 'nao_identificada');
  const desc = await g.req('GET', '/api/escala/descansos');
  assert.equal(desc.status, 200);
  const f2 = cliente(); await f2.entrar('carla');
  assert.equal((await f2.req('GET', '/api/escala/sincronizacao')).status, 403);
});

test('HTTP: Academia — editor (D-A7: administração edita e aprova; gerência consulta sem gabarito e propõe), arquivos com tipo conferido, funcionário só acessa aprovado e aplicável', async () => {
  const a = cliente(); await a.entrar('admin');
  const g = cliente(); await g.entrar('gerente1');
  const carla = cliente(); await carla.entrar('carla');
  const escs = (await g.req('GET', '/api/academia/escolas')).dados;
  assert.equal(escs.length, 9);
  const esc = escs.find(e => e.codigo === 'atendimento');
  // D-A7 (Academia 1.3): a gerência não cria, edita, vincula, envia arquivo nem muda situação; consulta e propõe melhorias.
  assert.equal((await g.req('POST', '/api/academia/nos', { escola_id: esc.id, nivel: 'trilha', titulo: '[Trilha HTTP]' })).status, 403);
  const tr = await a.req('POST', '/api/academia/nos', { escola_id: esc.id, nivel: 'trilha', titulo: '[Trilha HTTP]' });
  assert.equal(tr.status, 200);
  assert.equal((await g.req('POST', `/api/academia/nos/${tr.dados.id}`, { titulo: '[Editado pela gerência]' })).status, 403);
  assert.equal((await g.req('POST', `/api/academia/nos/${tr.dados.id}/status`, { status: 'revisao' })).status, 403);
  assert.equal((await a.req('POST', `/api/academia/nos/${tr.dados.id}/status`, { status: 'revisao' })).status, 200);
  assert.equal((await carla.req('GET', '/api/academia/escolas')).status, 403);
  const qs = await g.req('GET', '/api/questoes?modulo=atendimento');
  assert.equal(qs.status, 200); assert.ok(qs.dados.length > 0);
  assert.ok(qs.dados.every(q => !('gabarito' in q) && !('justificativa' in q) && !('explicacoes' in q)), 'gerência consulta sem gabarito');
  assert.ok((await a.req('GET', '/api/questoes?modulo=atendimento')).dados.every(q => 'gabarito' in q), 'administração vê o gabarito');
  const prop = await g.req('POST', '/api/academia/propostas', { item_tipo: 'no', item_ref: tr.dados.id, texto: 'Sugestão fictícia: detalhar o objetivo da trilha.' });
  assert.equal(prop.status, 200);
  // Arquivo: PNG verdadeiro aceito; conteúdo que não corresponde ao tipo, recusado. Gerência não envia arquivos.
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
  assert.equal((await g.req('POST', '/api/academia/arquivos', { nome: 'figura.png', dataUrl: 'data:image/png;base64,' + png.toString('base64') })).status, 403);
  const up = await a.req('POST', '/api/academia/arquivos', { nome: 'figura.png', dataUrl: 'data:image/png;base64,' + png.toString('base64') });
  assert.equal(up.status, 200);
  assert.equal((await a.req('POST', '/api/academia/arquivos', { nome: 'falso.png', dataUrl: 'data:image/png;base64,' + Buffer.from('<script>x</script>').toString('base64') })).status, 415);
  assert.equal((await a.req('POST', '/api/academia/arquivos', { nome: 'x.pdf', dataUrl: 'data:image/png;base64,' + Buffer.from('%PDF-1.4 teste').toString('base64') })).status, 415);
  const arq = await g.req('GET', `/api/academia/arquivos/${up.dados.id}`);
  assert.equal(arq.status, 200); assert.equal(arq.headers.get('x-content-type-options'), 'nosniff'); assert.match(arq.headers.get('content-security-policy'), /sandbox/);
  // Material em rascunho com o arquivo: funcionário não acessa.
  assert.equal((await g.req('POST', '/api/conteudos', { modulo: 'atendimento', titulo: '[Figura]', tipo: 'foto', arquivo_id: up.dados.id })).status, 403);
  const cont = await a.req('POST', '/api/conteudos', { modulo: 'atendimento', titulo: '[Figura]', tipo: 'foto', arquivo_id: up.dados.id });
  assert.equal(cont.status, 200);
  assert.equal((await carla.req('GET', `/api/academia/arquivos/${up.dados.id}`)).status, 404);
  assert.equal((await carla.req('GET', `/api/meu/conteudos/${cont.dados.id}`)).status, 404);
  // Minha Academia (demonstração: trilha de Atendimento aprovada para ilustrar) e progresso.
  const me = await carla.req('GET', '/api/meu/academia');
  assert.equal(me.status, 200); assert.ok(me.dados.cursos.length >= 1); assert.match(me.dados.observacao, /autodeclarado/);
  const aula = me.dados.cursos[0].aulas.find(x => !x.concluida);
  assert.equal((await carla.req('POST', '/api/meu/academia/progresso', { no_id: aula.id, status: 'concluida' })).status, 200);
  assert.equal((await carla.req('POST', '/api/meu/academia/progresso', { no_id: tr.dados.id, status: 'concluida' })).status, 404);
  // Pré-visualização pela gestão respeita escopo.
  const fCarla = db().prepare("SELECT funcionario_id FROM usuarios WHERE login = 'carla'").get().funcionario_id;
  assert.equal((await a.req('GET', `/api/academia/experiencia/${fCarla}`)).status, 200);
  const outraLoja = db().prepare('SELECT f.id FROM funcionarios f WHERE f.estabelecimento_id <> (SELECT estabelecimento_id FROM usuarios WHERE login = ?) AND f.ativo = 1 LIMIT 1').get('gerente1');
  if (outraLoja) assert.equal((await g.req('GET', `/api/academia/experiencia/${outraLoja.id}`)).status, 403);
  // Importação pela API: prévia não grava.
  const modelo = (await g.req('GET', '/api/academia/importacao/modelo')).dados;
  const antes = db().prepare('SELECT COUNT(*) n FROM acad_nos').get().n;
  assert.equal((await g.req('POST', '/api/academia/importacao', { dados: modelo })).status, 403, 'importação /1 é da administração');
  const pv = await a.req('POST', '/api/academia/importacao', { dados: modelo });
  assert.ok(pv.dados.valido && !pv.dados.aplicado); assert.equal(db().prepare('SELECT COUNT(*) n FROM acad_nos').get().n, antes);
});

test('HTTP: agenda — verificação atual de conflitos/impacto e movimento comercial sem integração (nada inventado)', async () => {
  const a = cliente(); await a.entrar('admin');
  const mv = await a.req('GET', '/api/agenda/movimento');
  assert.equal(mv.status, 200); assert.equal(mv.dados.disponivel, false); assert.deepEqual(mv.dados.faixas, []);
  const at = db().prepare("SELECT id FROM agenda_atividades WHERE status NOT IN ('cancelada', 'realizada') LIMIT 1").get();
  assert.ok(at, 'demonstração tem atividades');
  const v = await a.req('GET', `/api/agenda/verificar/atividade/${at.id}`);
  assert.equal(v.status, 200); assert.ok(v.dados.disponibilidade.pessoas.length >= 1); assert.ok(Array.isArray(v.dados.impacto));
  assert.equal((await a.req('GET', `/api/agenda/verificar/outra/${at.id}`)).status, 400);
  const carla = cliente(); await carla.entrar('carla');
  assert.equal((await carla.req('GET', `/api/agenda/verificar/atividade/${at.id}`)).status, 403);
});
