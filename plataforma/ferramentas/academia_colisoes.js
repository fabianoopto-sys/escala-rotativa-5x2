'use strict';
// Academia 1.3 — verificação de colisões ANTES da migração 013, sempre numa CÓPIA temporária da base.
// A base informada é aberta somente para leitura (cópia consistente com VACUUM INTO); nada nela é alterado.
// Uso: node plataforma/ferramentas/academia_colisoes.js <arquivo.db> [--saida relatorio.json]
// Saída: contagens, colisões de chave (irmãos com o mesmo nível e título), e o resultado da migração aplicada na cópia
// (chaves e códigos atribuídos, sufixos ~n usados, conferência com o cálculo da exportação RC1).
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { DatabaseSync } = require('node:sqlite');

const arq = process.argv[2];
const iSaida = process.argv.indexOf('--saida'), saida = iSaida > 0 ? process.argv[iSaida + 1] : null;
if (!arq || !fs.existsSync(arq)) { console.error('Informe o arquivo .db existente.'); process.exit(2); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acad_colisoes_')), copia = path.join(tmp, 'copia.db');
try {
  const orig = new DatabaseSync(path.resolve(arq), { readOnly: true });
  orig.exec(`VACUUM INTO '${copia.replace(/'/g, "''")}'`);
  orig.close();
  const AI = require('../src/modulos/academia_identidade');
  const ro = new DatabaseSync(copia, { readOnly: true });
  const versoes = ro.prepare('SELECT versao FROM _migracoes ORDER BY versao').all().map(r => r.versao);
  const temChave = ro.prepare("SELECT 1 FROM pragma_table_info('acad_nos') WHERE name = 'chave'").get();
  const antes = AI.relatorioColisoes(ro); ro.close();
  // Migração e backfill aplicados SOMENTE na cópia.
  const { abrir } = require('../src/db');
  const db = abrir(copia);
  const r = AI.garantir(db);
  const depois = {
    migracoes: db.prepare('SELECT versao FROM _migracoes ORDER BY versao').all().map(x => x.versao),
    nosSemChave: db.prepare('SELECT COUNT(*) n FROM acad_nos WHERE chave IS NULL').get().n,
    materiaisSemCodigo: db.prepare('SELECT COUNT(*) n FROM conteudos WHERE codigo IS NULL').get().n,
    chavesComSufixo: db.prepare("SELECT chave FROM acad_nos WHERE chave LIKE '%~%' ORDER BY chave").all().map(x => x.chave),
    questoesSemSnapshot: db.prepare('SELECT COUNT(*) n FROM questoes q WHERE NOT EXISTS (SELECT 1 FROM questao_versoes v WHERE v.questao_id = q.id AND v.versao = q.versao)').get().n,
    questoesComRevisaoHumana: db.prepare('SELECT COUNT(*) n FROM questoes WHERE revisao_humana_em IS NOT NULL').get().n,
    atribuidos: r,
  };
  // Conferência: a chave gravada é a mesma calculada pela exportação RC1 (exceto os sufixos de colisão).
  const calc = new Map(); const ESC = db.prepare('SELECT id, codigo FROM acad_escolas ORDER BY ordem, codigo').all();
  const nos = db.prepare('SELECT id, escola_id, pai_id, nivel, titulo, chave FROM acad_nos ORDER BY ordem, criado_em, id').all();
  const filhos = new Map(); for (const n of nos) { const k = n.pai_id || ''; if (!filhos.has(k)) filhos.set(k, []); filhos.get(k).push(n); }
  const marcar = (n, base) => { const k = `${base}/${n.nivel}:${AI.slug(n.titulo)}`; calc.set(n.id, k); (filhos.get(n.id) || []).forEach(f => marcar(f, k)); };
  for (const e of ESC) (filhos.get('') || []).filter(n => n.escola_id === e.id).forEach(n => marcar(n, e.codigo));
  depois.iguaisAoCalculoRC1 = nos.filter(n => n.chave === calc.get(n.id)).length;
  depois.diferentesDoCalculoRC1 = nos.filter(n => n.chave !== calc.get(n.id)).map(n => ({ gravada: n.chave, calculada: calc.get(n.id) }));
  db.close();
  const rel = { base: path.basename(arq), conferido_em: new Date().toISOString(), migracoesAntes: versoes, jaMigrada: !!temChave, antes, depois,
    conclusao: antes.colisoes.length ? 'HÁ COLISÕES: os itens repetidos recebem sufixo ~n na cópia; revise os títulos repetidos antes de usar a base com a importação v2.' : 'Sem colisões: todas as chaves calculadas são únicas.' };
  const txt = JSON.stringify(rel, null, 2);
  if (saida) fs.writeFileSync(saida, txt, 'utf8');
  console.log(txt);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
