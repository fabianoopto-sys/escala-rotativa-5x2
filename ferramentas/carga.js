'use strict';
// Teste local de carga e concorrência da Plataforma Mundial (comando mestre §36). Somente dados fictícios, em pasta temporária.
// Uso: node ferramentas/carga.js [usuarios=30] [segundos=20]
// Mede latência (p50/p95/p99/máx), vazão e erros com usuários simultâneos (gerentes lendo painéis, funcionários no passaporte,
// administração emitindo certificados em paralelo) e confere a integridade no fim (numeração sem duplicidade, banco íntegro).
const os = require('node:os'), fs = require('node:fs'), path = require('node:path');
const { iniciar } = require('../plataforma/servidor');
const { SENHAS_DEMO } = require('../plataforma/seed/demo');

const USUARIOS = Number(process.argv[2]) || 30, SEGUNDOS = Number(process.argv[3]) || 20;
const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : null;

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm_carga_'));
  const app = await iniciar({ porta: 0, arquivoBanco: path.join(dir, 'demonstracao.db'), demo: true, agendador: false, silencioso: true });
  const base = `http://127.0.0.1:${app.porta}`;
  const cliente = async (login, senha) => {
    const c = { cookie: '', csrf: '' };
    c.req = async (m, u, corpo) => { const r = await fetch(base + u, { method: m, headers: { Cookie: c.cookie, 'X-CSRF': c.csrf, ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
      const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0]; await r.arrayBuffer(); return r.status; };
    const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, senha }) });
    c.cookie = r.headers.get('set-cookie').split(';')[0]; c.csrf = (await r.json()).csrf; return c;
  };
  const fid = app.db.prepare("SELECT id FROM funcionarios WHERE nome = 'Gabi Demo'").get().id;
  const perfis = [
    ['gerente1', SENHAS_DEMO.gerente1, ['/api/relatorios/painel', '/api/funcionarios', `/api/agenda?inicio=${new Date().toISOString().slice(0, 10)}&fim=${new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 10)}`, '/api/evolution/painel', '/api/competencias/matriz', '/api/alertas']],
    ['carla', SENHAS_DEMO.carla, ['/api/meu/passaporte', '/api/meu/academia', '/api/meu/espelho', '/api/evolution/meu']],
    ['admin', SENHAS_DEMO.admin, ['/api/funcionarios', '/api/ferias/painel', '/api/certificados', '/api/desenvolvimento/painel']],
  ];
  const lat = [], porRota = {}, erros = {}; let emitidos = 0;
  const fim = Date.now() + SEGUNDOS * 1000;
  const trabalhador = async k => {
    const [l, s, urls] = perfis[k % perfis.length], c = await cliente(l, s);
    while (Date.now() < fim) {
      const escrever = l === 'admin' && Math.random() < 0.15;
      const u = escrever ? '/api/certificados' : urls[Math.floor(Math.random() * urls.length)], t0 = performance.now();
      const st = escrever ? await c.req('POST', u, { funcionario_id: fid, titulo: 'Carga fictícia', categoria: 'atendimento', natureza: 'participacao', carga_horaria: 1, concluido_em: '2026-11-30' }) : await c.req('GET', u);
      const ms = performance.now() - t0; lat.push(ms); (porRota[u] ||= []).push(ms);
      if (st >= 400) erros[`${st} ${u}`] = (erros[`${st} ${u}`] || 0) + 1; else if (escrever) emitidos++;
    }
  };
  const t0 = Date.now();
  await Promise.all(Array.from({ length: USUARIOS }, (_, k) => trabalhador(k)));
  const dur = (Date.now() - t0) / 1000;
  lat.sort((a, b) => a - b);
  const nums = app.db.prepare("SELECT numero FROM certificados WHERE titulo = 'Carga fictícia'").all().map(r => r.numero);
  const r = {
    ambiente: { node: process.version, so: `${os.type()} ${os.release()}`, cpu: os.cpus()[0]?.model, nucleos: os.cpus().length, memoriaGB: Math.round(os.totalmem() / 2 ** 30) },
    usuariosSimultaneos: USUARIOS, segundos: Math.round(dur), requisicoes: lat.length, porSegundo: Math.round(lat.length / dur),
    latenciaMs: { p50: +pct(lat, 0.5).toFixed(1), p95: +pct(lat, 0.95).toFixed(1), p99: +pct(lat, 0.99).toFixed(1), max: +lat.at(-1).toFixed(1) },
    p95PorRota: Object.fromEntries(Object.entries(porRota).map(([u, a]) => [u, +pct(a.sort((x, y) => x - y), 0.95).toFixed(1)])),
    erros, certificadosEmitidos: emitidos, numerosUnicos: new Set(nums).size === nums.length && nums.length === emitidos,
    integridade: app.db.prepare('PRAGMA integrity_check').get().integrity_check,
  };
  console.log(JSON.stringify(r, null, 2));
  await app.parar(); fs.rmSync(dir, { recursive: true, force: true });
  if (Object.keys(erros).length || !r.numerosUnicos || r.integridade !== 'ok') process.exitCode = 1;
})();
