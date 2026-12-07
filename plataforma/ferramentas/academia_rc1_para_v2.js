'use strict';
// Academia 1.3 — converte a exportação pedagógica ORIGINAL da RC1 (REVISAO_PEDAGOGICA_MUNDIAL_RC1) para "academia-mundial/2".
// Só lê os arquivos informados e escreve um pacote novo; nunca altera os originais nem a base.
// • Nós: chave_origem → chave; versão → versao_base; "mesclar" (a exportação RC1 não traz todos os campos).
// • Materiais: a RC1 não tinha código; cada material vem com "localizar" (título + vínculos), resolvido uma única vez no plano.
// • Questões: codigo e versao_base; competência pelo código (AP01…).
// • Situação (status) da RC1 é descartada: a importação nunca recebe aprovação.
// Uso: node plataforma/ferramentas/academia_rc1_para_v2.js <conteudo_completo_rc1.json> <banco_de_questoes_rc1.json> <saida.json>
const fs = require('node:fs');

function converter(conteudo, banco, { id = 'RC1-ORIGINAL-ADAPTADO', gerado_em = new Date().toISOString().slice(0, 10) } = {}) {
  const cod = s => { const m = /^([A-Z]{2}\d{2}) — /.exec(s || ''); return m ? m[1] : (s || null); };
  const pai = chave => { const i = chave.lastIndexOf('/'); const p = chave.slice(0, i); return p.includes('/') || p.includes(':') ? p : null; };
  return {
    formato: 'academia-mundial/2',
    pacote: { id, versao: String(conteudo.versao_plataforma || ''), gerado_em, autor: 'Adaptador RC1 → v2 (ferramenta da plataforma)', base_esperada: 'plataforma-1.0.0-rc1',
      descricao: 'Exportação pedagógica original da RC1 convertida, sem alteração de conteúdo. Aplicada sobre a base canônica, deve resultar em IGNORAR para todos os itens.' },
    nos: conteudo.nos.map(n => ({ chave: n.chave, pai: pai(n.chave), escola: n.escola, nivel: n.nivel, versao_base: n.versao, mesclar: true,
      titulo: n.titulo, descricao: n.descricao, objetivos: n.objetivos, criterios: n.criterios, carga_min: n.carga_min, ordem: n.ordem,
      funcoes: n.funcoes || [], competencias: (n.competencias || []).map(cod), modelo: !!n.modelo })),
    materiais: conteudo.materiais.map(m => ({ localizar: { titulo: m.titulo, vinculos: m.vinculado_a || [] }, versao_base: m.versao, mesclar: true,
      modulo: m.modulo, tipo: m.tipo, titulo: m.titulo, corpo: m.corpo, url: m.url, minutos: m.minutos, competencia: cod(m.competencia) || null,
      vinculos: (m.vinculado_a || []).map(no => ({ no })) })),
    questoes: banco.questoes.map(q => ({ codigo: q.codigo, versao_base: q.versao, mesclar: true, banco: q.banco, tipo: q.tipo, dificuldade: q.dificuldade,
      competencia: q.competencia_codigo || null, subcompetencia: q.subcompetencia, enunciado: q.enunciado, alternativas: q.alternativas, gabarito: q.gabarito,
      justificativa: q.justificativa, explicacoes: q.explicacoes, objetivo: q.objetivo, referencia: q.referencia })),
    matriz: (conteudo.matriz || []).map(r => ({ escola: r.no ? null : r.escola, no: r.no, funcao: r.funcao, loja: r.loja, aplicacao: r.aplicacao, vigencia_inicio: r.vigencia_inicio, justificativa: r.justificativa })),
    arquivar: [],
  };
}

if (require.main === module) {
  const [a, b, saida] = process.argv.slice(2);
  if (!a || !b || !saida) { console.error('Uso: node academia_rc1_para_v2.js <conteudo_completo_rc1.json> <banco_de_questoes_rc1.json> <saida.json>'); process.exit(2); }
  const p = converter(JSON.parse(fs.readFileSync(a, 'utf8')), JSON.parse(fs.readFileSync(b, 'utf8')));
  fs.writeFileSync(saida, JSON.stringify(p, null, 2), 'utf8');
  console.log(JSON.stringify({ nos: p.nos.length, materiais: p.materiais.length, questoes: p.questoes.length, matriz: p.matriz.length }));
}
module.exports = { converter };
