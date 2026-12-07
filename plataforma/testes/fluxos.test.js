'use strict';
// Testes de integração ponta a ponta (comando mestre §39), pela API HTTP real, com dados fictícios.
// Fluxos 2, 6 e 8 estão em beta04/beta06/evolution_*; o 7 (backup) em backup.test.js; o 9 (autoconhecimento) em autoconhecimento.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { iniciar } = require('../servidor');
const { SENHAS_DEMO } = require('../seed/demo');
const D = require('../src/util/datas');

let app, base;
test.before(async () => { app = await iniciar({ porta: 0, arquivoBanco: ':memory:', demo: true, agendador: false, silencioso: true }); base = `http://127.0.0.1:${app.porta}`; });
test.after(() => app.parar());
function cliente() {
  const c = { cookie: '', csrf: '' };
  c.req = async (m, u, corpo) => { const hd = { ...(c.cookie ? { Cookie: c.cookie } : {}), ...(c.csrf ? { 'X-CSRF': c.csrf } : {}), ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) };
    const r = await fetch(base + u, { method: m, headers: hd, body: corpo !== undefined ? JSON.stringify(corpo) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const tipo = r.headers.get('content-type') || ''; return { status: r.status, dados: tipo.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) }; };
  c.entrar = async (l, s) => { const r = await c.req('POST', '/api/login', { login: l, senha: s }); assert.equal(r.status, 200, JSON.stringify(r.dados)); c.csrf = r.dados.csrf; };
  return c;
}
const db = () => app.db;
const ok = (r, msg = '') => { assert.ok(r.status >= 200 && r.status < 300, `${msg} → ${r.status} ${JSON.stringify(r.dados).slice(0, 300)}`); return r.dados; };
const loja = n => db().prepare('SELECT id FROM estabelecimentos WHERE nome = ?').get(n).id;
const funcao = n => db().prepare('SELECT id FROM funcoes WHERE nome = ?').get(n).id;

test('fluxo 1: admissão → matriz → autoavaliação → Marco Zero → espelho → plano → treinamento → reavaliação → certificado → passaporte', async () => {
  const adm = cliente(), ger = cliente(); await adm.entrar('admin', SENHAS_DEMO.admin); await ger.entrar('gerente1', SENHAS_DEMO.gerente1);
  // Admissão (cadastro central) e acesso individual.
  const f = ok(await ger.req('POST', '/api/funcionarios', { nome: 'Paula Fictícia', estabelecimento_id: loja('Loja 1'), funcao_id: funcao('Vendedor'), admissao: D.somarDias(D.hoje(), -10), time_almoco: '2' }), 'admissão');
  const fid = f.id;
  ok(await adm.req('POST', '/api/usuarios', { login: 'paula.ficticia', nome: 'Paula Fictícia', senha: 'SenhaPaula2027', papel: 'funcionario', funcionario_id: fid }), 'usuário');
  // Matriz: competências aplicáveis vêm da função (Vendedor), não avaliadas ≠ zero.
  const comp = ok(await ger.req('GET', `/api/funcionarios/${fid}/competencias`), 'matriz');
  const linhas = comp.itens;
  assert.ok(Array.isArray(linhas) && linhas.length > 0, 'competências aplicáveis');
  assert.ok(linhas.every(l => l.situacao === 'nao_avaliado'), 'recém-admitida: não avaliada (nunca zero)');
  // Marco Zero com autoavaliação obrigatória (instrumento aprovado na demonstração).
  const prova = ok(await ger.req('POST', '/api/provas', { funcionario_id: fid, tipo: 'diagnostica', modulo: 'atendimento' }), 'prova diagnóstica');
  db().prepare("UPDATE provas SET status = 'disponivel', disponivel_em = ? WHERE id = ? AND status = 'agendada'").run(D.hoje(), prova.id);
  const s = ok(await ger.req('POST', '/api/sessoes-avaliacao', { funcionario_id: fid, prova_id: prova.id }), 'sessão');
  const q = cliente(); const ent = ok(await q.req('POST', '/api/quiosque/entrar', { codigo: s.codigo, senha: 'SenhaPaula2027' }), 'quiosque'); q.csrf = ent.csrf;
  assert.equal((await q.req('POST', '/api/quiosque/prova/iniciar')).status, 409, 'prova só depois da autoavaliação');
  const est = ok(await q.req('GET', '/api/quiosque/estado'));
  const resp = Object.fromEntries(est.autoconhecimento.competencias.flatMap(c => c.itens.map(it => [it.id, 5]))); // percepção alta
  ok(await q.req('POST', '/api/quiosque/autoconhecimento', { respostas: resp }), 'autoavaliação');
  ok(await q.req('POST', '/api/quiosque/prova/iniciar'), 'iniciar');
  const itens = JSON.parse(db().prepare('SELECT itens FROM provas WHERE id = ?').get(prova.id).itens);
  for (let i = 0; i < itens.length; i++) { const it = itens[i]; ok(await q.req('PUT', '/api/quiosque/prova/resposta', { item: i, resposta: it.tipo === 'vf' ? !it.gabarito : (it.gabarito + 1) % it.alternativas.length })); }
  const fim = ok(await q.req('POST', '/api/quiosque/prova/finalizar'), 'finalizar');
  assert.ok(fim.nota < 40, 'desempenho baixo no diagnóstico'); assert.ok(fim.plano, 'plano gerado pelo diagnóstico');
  ok(await q.req('POST', '/api/quiosque/encerrar'));
  // Espelho: percepção (alta) × competência demonstrada (baixa) → oportunidade, sem alterar o ICP pela autoavaliação.
  const eu = cliente(); await eu.entrar('paula.ficticia', 'SenhaPaula2027');
  // Senha provisória: o servidor exige a troca antes de qualquer outra tela.
  assert.equal((await eu.req('GET', '/api/meu/espelho')).status, 403, 'troca de senha obrigatória exigida no servidor');
  ok(await eu.req('POST', '/api/senha', { atual: 'SenhaPaula2027', nova: 'SenhaPaula2028x' }), 'troca da senha provisória');
  const esp = ok(await eu.req('GET', '/api/meu/espelho'), 'espelho');
  assert.ok(esp.situacao?.inicial || esp.inicial || esp.autoavaliacao, 'autoavaliação inicial registrada');
  const comparaveis = (esp.linhas || esp.competencias || []).filter(l => l.icp?.valor != null && l.auto?.valor != null);
  assert.ok(comparaveis.length > 0, 'há competências comparáveis');
  assert.ok(comparaveis.some(l => l.diferenca > 0), 'percepção acima do demonstrado aparece como oportunidade');
  // Plano → treinamento dentro da jornada → presença/evidência → reavaliação programada.
  const plano = ok(await ger.req('GET', `/api/funcionarios/${fid}/plano`), 'plano');
  const compId = (plano.itens || plano.necessidades || plano.plano?.itens || [])[0]?.competencia_id || db().prepare('SELECT competencia_id FROM plano_itens pi JOIN planos p ON p.id = pi.plano_id WHERE p.funcionario_id = ? LIMIT 1').get(fid)?.competencia_id;
  const t = ok(await ger.req('POST', '/api/treinamentos', { titulo: 'Microtreinamento fictício de abordagem', modalidade: 'individual', prioridade: 'critica', participantes: [fid], competencia_id: compId, duracao_min: 30 }), 'treinamento');
  assert.ok(t.inicio, 'horário sugerido dentro da jornada');
  db().prepare('UPDATE treinamentos SET inicio = ?, fim = ? WHERE id = ?').run(`${D.hoje()}T09:00`, `${D.hoje()}T09:30`, t.id); // simula a chegada da data
  const reg = ok(await ger.req('POST', `/api/treinamentos/${t.id}/registrar`, { presencas: { [fid]: 'presente' }, evidencia: 'Registro de presença fictício para o teste.' }), 'registro');
  assert.equal(reg.participantes[0].presenca, 'presente');
  const reav = db().prepare("SELECT * FROM provas WHERE funcionario_id = ? AND tipo <> 'diagnostica'").all(fid);
  const agReav = db().prepare("SELECT COUNT(*) n FROM agendamentos WHERE funcionario_id = ?").get(fid).n;
  assert.ok(reav.length + agReav > 0, 'reavaliação programada (prova ou agendamento)');
  assert.equal(db().prepare("SELECT status FROM treinamentos WHERE id = ?").get(t.id).status, 'realizado', 'treinamento registrado por pessoa, nunca automático');
  // Certificação → número/PDF/QR → passaporte.
  const cert = ok(await adm.req('POST', '/api/certificados', { funcionario_id: fid, titulo: 'Atendimento — microtreinamento (fictício)', categoria: 'atendimento', natureza: 'participacao', carga_horaria: 1, concluido_em: D.hoje() }), 'certificado');
  assert.match(cert.numero, /^AM-\d{4}-\d{6}$/);
  const pas = ok(await eu.req('GET', '/api/meu/passaporte'), 'passaporte');
  assert.ok(JSON.stringify(pas).includes(cert.numero), 'certificado aparece no passaporte');
  assert.ok(ok(await eu.req('GET', `/api/meu/certificados/${cert.numero}/pdf`)).subarray(0, 5).toString() === '%PDF-');
  // Isolamento: Paula não acessa dados de outra pessoa nem a gestão.
  assert.equal((await eu.req('GET', `/api/funcionarios/${db().prepare("SELECT id FROM funcionarios WHERE nome = 'Carla Demo'").get().id}`)).status, 403);
  assert.equal((await eu.req('GET', '/api/desenvolvimento/painel')).status, 403);
});

test('fluxo 3: férias aprovadas → disponibilidade → reagendamento automático para fora das férias', async () => {
  const ger = cliente(); await ger.entrar('gerente1', SENHAS_DEMO.gerente1);
  const fid = db().prepare("SELECT id FROM funcionarios WHERE nome = 'Diego Demo'").get().id;
  // Terça-feira a pelo menos 31 dias: a regra exige aviso de 30 dias (CLT, art. 135). Com +28, o teste falhava às segundas e terças.
  let ini = D.somarDias(D.hoje(), 31); while (D.diaSemana(ini) !== 2) ini = D.somarDias(ini, 1);
  const per = ok(await ger.req('GET', `/api/ferias/funcionario/${fid}`)).find(p => p.saldo >= 10);
  ok(await ger.req('POST', '/api/ferias', { funcionario_id: fid, periodo_id: per.id, inicio: ini, dias: 10 }), 'programação de férias');
  const disp = ok(await ger.req('GET', `/api/disponibilidade?funcionarios=${fid}&inicio=${D.somarDias(ini, 2)}T10:00&fim=${D.somarDias(ini, 2)}T10:30`), 'disponibilidade');
  const pessoa = disp.pessoas ? disp.pessoas[0] : disp;
  assert.equal(pessoa.estado, 'conflito'); assert.ok(pessoa.motivos.some(m => /Férias/.test(m)));
  const sug = ok(await ger.req('GET', `/api/agenda/sugerir-horario?funcionarios=${fid}&a_partir_de=${ini}&duracao_min=30`), 'sugestão');
  const dia = (sug.inicio || sug.sugestao?.inicio || '').slice(0, 10);
  assert.ok(dia >= D.somarDias(ini, 10), `sugestão fora das férias (veio ${dia})`);
});

test('fluxo 4: transferência → permissões do gerente → atribuição histórica preservada', async () => {
  const adm = cliente(), g1 = cliente(); await adm.entrar('admin', SENHAS_DEMO.admin); await g1.entrar('gerente1', SENHAS_DEMO.gerente1);
  const f = db().prepare("SELECT id, estabelecimento_id FROM funcionarios WHERE nome = 'Elisa Demo'").get();
  const l1 = loja('Loja 1'), l2 = loja('Loja 2'); assert.equal(f.estabelecimento_id, l1);
  assert.equal((await g1.req('GET', `/api/funcionarios/${f.id}`)).status, 200, 'antes: gerente da Loja 1 vê');
  assert.equal((await g1.req('POST', `/api/funcionarios/${f.id}/historico`, { tipo: 'transferencia', vigencia: D.hoje(), estabelecimento_id: l2, justificativa: 'Teste fictício' })).status, 403, 'só a administração transfere');
  ok(await adm.req('POST', `/api/funcionarios/${f.id}/historico`, { tipo: 'transferencia', vigencia: D.hoje(), estabelecimento_id: l2, justificativa: 'Transferência fictícia para teste de integração.' }), 'transferência');
  assert.equal(db().prepare('SELECT estabelecimento_id FROM funcionarios WHERE id = ?').get(f.id).estabelecimento_id, l2, 'lotação atual atualizada');
  assert.equal((await g1.req('GET', `/api/funcionarios/${f.id}`)).status, 403, 'depois: gerente da Loja 1 perde o acesso');
  const hist = ok(await adm.req('GET', `/api/funcionarios/${f.id}/historico`));
  assert.ok(JSON.stringify(hist).includes('Transferência fictícia para teste de integração.'), 'evento registrado com data e justificativa');
  // Atribuição histórica: dias anteriores continuam na Loja 1.
  const H = require('../src/modulos/historico'), segs = H.segmentos(H.eventosDe(db(), f.id), db().prepare('SELECT * FROM funcionarios WHERE id = ?').get(f.id));
  assert.equal(H.lotacaoEm(segs, D.somarDias(D.hoje(), -30)).estabelecimento_id, l1);
  assert.equal(H.lotacaoEm(segs, D.hoje()).estabelecimento_id, l2);
});
