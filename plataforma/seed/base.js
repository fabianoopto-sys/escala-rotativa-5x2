'use strict';
// Estrutura inicial comum (empresa, lojas, funções, segmentos, competências, feriados, períodos críticos e conteúdo).
// O conteúdo educacional entra SEMPRE como rascunho; somente a base de DEMONSTRAÇÃO simula aprovação.
const { agora, novoId, transacao, gravarConfig } = require('../src/db');
const C = require('../conteudo');

const SEGMENTOS_LOJA = ['Ótica', 'Lentes oftálmicas', 'Armações', 'Relógios', 'Joias', 'Semijoias', 'Presentes', 'Utilidades domésticas', 'Serviços técnicos', 'Atendimento comercial', 'Comércio eletrônico', 'Processos administrativos'];
const FUNCOES = [['Gerente', 1], ['Sub Gerente', 1], ['Vendedor', 0], ['Caixa', 0], ['Financeiro', 0], ['Ótico', 0], ['Relojoeiro', 0], ['Ourives', 0], ['Assistência técnica', 0], ['Escritório', 0]];
// Feriados nacionais (Lei 662/1949 e alterações; Consciência Negra pela Lei 14.759/2023). Municipais/estaduais: cadastrar.
const FERIADOS = [['2026-01-01', 'Confraternização Universal'], ['2026-04-03', 'Sexta-feira Santa'], ['2026-04-21', 'Tiradentes'], ['2026-05-01', 'Dia do Trabalho'], ['2026-09-07', 'Independência do Brasil'], ['2026-10-12', 'Nossa Senhora Aparecida'], ['2026-11-02', 'Finados'], ['2026-11-15', 'Proclamação da República'], ['2026-11-20', 'Dia Nacional de Zumbi e da Consciência Negra'], ['2026-12-25', 'Natal'],
  ['2027-01-01', 'Confraternização Universal'], ['2027-03-26', 'Sexta-feira Santa'], ['2027-04-21', 'Tiradentes'], ['2027-05-01', 'Dia do Trabalho'], ['2027-09-07', 'Independência do Brasil'], ['2027-10-12', 'Nossa Senhora Aparecida'], ['2027-11-02', 'Finados'], ['2027-11-15', 'Proclamação da República'], ['2027-11-20', 'Dia Nacional de Zumbi e da Consciência Negra'], ['2027-12-25', 'Natal']];
// Períodos comerciais críticos: datas PROVISÓRIAS e editáveis (só geram alerta; nunca impedem obrigação legal).
const CRITICOS = [['Natal 2026', '2026-12-01', '2026-12-24'], ['Dia das Mães 2027', '2027-04-26', '2027-05-09'], ['Dia dos Namorados 2027', '2027-06-01', '2027-06-12'], ['Dia dos Pais 2027', '2027-07-26', '2027-08-08'],
  ['Aniversário da empresa 2027', '2027-10-12', '2027-10-19'], ['Black Friday 2027', '2027-11-22', '2027-11-28'], ['Natal 2027', '2027-12-01', '2027-12-24']];

function carregarBase(db, { aprovarDemo = false } = {}) {
  return transacao(db, () => {
    const empresa = novoId(), t = agora();
    db.prepare('INSERT INTO empresas (id, nome, fundacao, municipio, criado_em) VALUES (?,?,?,?,?)').run(empresa, 'Óticas Mundial', '1979-10-19', 'Cornélio Procópio/PR', t);
    const loja1 = novoId(), loja2 = novoId();
    // Identidade inicial (configurável): Loja 1 azul, Loja 2 verde-petróleo; o dourado é institucional (Mundial).
    db.prepare('INSERT INTO estabelecimentos (id, empresa_id, nome, segmentos, criado_em, cor, ordem) VALUES (?,?,?,?,?,?,?)').run(loja1, empresa, 'Loja 1', JSON.stringify(SEGMENTOS_LOJA), t, '#2563EB', 1);
    db.prepare('INSERT INTO estabelecimentos (id, empresa_id, nome, segmentos, criado_em, cor, ordem) VALUES (?,?,?,?,?,?,?)').run(loja2, empresa, 'Loja 2', JSON.stringify([...SEGMENTOS_LOJA, 'Decoração']), t, '#0D9488', 2);
    const funcoes = {};
    for (const [nome, g] of FUNCOES) { funcoes[nome] = novoId(); db.prepare('INSERT INTO funcoes (id, empresa_id, nome, gerencia) VALUES (?,?,?,?)').run(funcoes[nome], empresa, nome, g); }
    const seg = nome => { const id = novoId(); db.prepare('INSERT INTO segmentos (id, empresa_id, nome, estabelecimentos) VALUES (?,?,?,?)').run(id, empresa, nome, JSON.stringify(nome === 'Decoração' ? [loja2] : [])); return id; };
    const segAt = seg('Atendimento presencial'), segCu = seg('Cultura empresarial');
    const comp = {};
    for (const [cod, nome, desc, critica] of C.COMPETENCIAS_ATENDIMENTO) { comp[cod] = novoId(); db.prepare('INSERT INTO competencias (id, segmento_id, nome, descricao, critica) VALUES (?,?,?,?,?)').run(comp[cod], segAt, nome, desc, critica); }
    for (const [cod, nome, desc, critica] of C.COMPETENCIAS_CULTURA) { comp[cod] = novoId(); db.prepare('INSERT INTO competencias (id, segmento_id, nome, descricao, critica) VALUES (?,?,?,?,?)').run(comp[cod], segCu, nome, desc, critica); }
    // Demais segmentos: estrutura preparada, competências técnicas a detalhar pela equipe especializada.
    for (const nome of [...SEGMENTOS_LOJA.filter(s => s !== 'Atendimento comercial'), 'Decoração', 'ERP e processos operacionais', 'Pós-venda e assistência técnica', 'Liderança e mentoria']) {
      const s = seg(nome);
      db.prepare('INSERT INTO competencias (id, segmento_id, nome, descricao, ativo) VALUES (?,?,?,?,0)').run(novoId(), s, `${nome}: conhecimentos técnicos (a detalhar)`, 'Estrutura preparada. Conteúdo técnico depende de validação da equipe especializada.');
    }
    // Modelos de competências por função.
    const req = (funcao, cod, cls, meta) => db.prepare('INSERT INTO requisitos (id, funcao_id, competencia_id, classificacao, meta) VALUES (?,?,?,?,?)').run(novoId(), funcoes[funcao], comp[cod], cls, meta);
    const atendimentoEssencial = ['AP01', 'AP02', 'AP03', 'AP04', 'AP09', 'AP10'], atendimentoOperacional = ['AP05', 'AP06', 'AP07', 'AP08'];
    for (const f of ['Gerente', 'Sub Gerente']) { for (const c of [...atendimentoEssencial, ...atendimentoOperacional]) req(f, c, 'essencial', 4); for (const c of ['CU01', 'CU02', 'CU03']) req(f, c, 'essencial', 4); }
    for (const c of atendimentoEssencial) req('Vendedor', c, 'essencial', 3);
    for (const c of atendimentoOperacional) req('Vendedor', c, 'operacional', 3);
    for (const c of ['CU01', 'CU02', 'CU03']) req('Vendedor', c, 'operacional', 3);
    for (const f of ['Caixa', 'Ótico', 'Relojoeiro', 'Ourives', 'Assistência técnica', 'Financeiro', 'Escritório']) {
      for (const c of ['AP01', 'AP02', 'AP03', 'AP09', 'AP10']) req(f, c, 'essencial', 3);
      for (const c of ['AP04', 'AP07']) req(f, c, 'operacional', 3);
      for (const c of ['CU01', 'CU02', 'CU03']) req(f, c, 'operacional', 3);
    }
    for (const [data, nome] of FERIADOS) db.prepare('INSERT INTO feriados (id, data, nome) VALUES (?,?,?)').run(novoId(), data, nome);
    for (const [nome, ini, fim] of CRITICOS) db.prepare('INSERT INTO periodos_criticos (id, nome, inicio, fim) VALUES (?,?,?,?)').run(novoId(), nome, ini, fim);
    // Banco de questões (rascunho; aprovação simulada só na demonstração).
    const status = aprovarDemo ? 'aprovado' : 'rascunho', revisor = aprovarDemo ? 'Aprovação simulada (somente demonstração)' : null;
    const ins = db.prepare(`INSERT INTO questoes (id, codigo, modulo, competencia_id, dificuldade, tipo, enunciado, alternativas, gabarito, justificativa, referencia, autor, revisor, status, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    const carregar = (lista, modulo, pref) => lista.forEach((q, i) => {
      const [cod, dif, tipo, enunciado, alts, gab, just] = q;
      ins.run(novoId(), `${pref}-${String(i + 1).padStart(4, '0')}`, modulo, comp[cod], dif, tipo, enunciado, JSON.stringify(alts), JSON.stringify(gab), just,
        modulo === 'cultura' ? 'Fatos informados pela empresa (rascunho)' : 'Método Mundial de Atendimento (rascunho) — validar com referências públicas de atendimento (ex.: Sebrae)', 'Gerado como rascunho preliminar', revisor, status, t, t);
    });
    carregar(C.questoesAtendimento, 'atendimento', 'AT'); carregar(C.questoesCultura, 'cultura', 'CU');
    for (const q of db.prepare('SELECT * FROM questoes').all()) db.prepare('INSERT INTO questao_versoes (questao_id, versao, snapshot, quando) VALUES (?,?,?,?)').run(q.id, 1, JSON.stringify(q), t);
    // Exemplo de questão aberta (correção humana), sempre em rascunho.
    db.prepare(`INSERT INTO questoes (id, codigo, modulo, competencia_id, dificuldade, tipo, enunciado, justificativa, autor, status, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,'rascunho',?,?)`)
      .run(novoId(), 'AT-9001', 'atendimento', comp.AP09, 2, 'aberta', 'Descreva, em poucas linhas, como você conduziria o atendimento de um cliente que retorna à loja insatisfeito com um prazo não cumprido.', 'Critérios: acolhe o cliente; reconhece o problema; não culpa terceiros; propõe solução concreta; registra e acompanha.', 'Gerado como rascunho preliminar', t, t);
    // Manual Digital de Excelência no Atendimento: um conteúdo por etapa do método (rascunho).
    for (const e of C.metodo.etapas) {
      const corpo = `Etapa ${e.n} — ${e.nome}\n\nObjetivo: ${e.objetivo}\n\nComportamentos esperados:\n${e.comportamentos.map(x => '• ' + x).join('\n')}\n\nEvite:\n${e.evitar.map(x => '• ' + x).join('\n')}\n\n(Rascunho para aprovação administrativa.)`;
      db.prepare(`INSERT INTO conteudos (id, modulo, competencia_id, titulo, tipo, corpo, dificuldade, minutos, autor, revisor, status, aprovado_em, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(novoId(), 'atendimento', comp[e.competencia], `Manual de Atendimento — Etapa ${e.n}: ${e.nome}`, 'manual', corpo, 1, 10, 'Gerado como rascunho preliminar', revisor, status, aprovarDemo ? t : null, t, t);
    }
    db.prepare(`INSERT INTO conteudos (id, modulo, competencia_id, titulo, tipo, corpo, dificuldade, minutos, autor, revisor, status, aprovado_em, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(novoId(), 'atendimento', comp.AP09, 'Reclamações: acolher, resolver e registrar', 'texto', 'Ouça sem interromper, reconheça o transtorno, foque na solução possível, envolva a gerência quando a política exigir, registre e confirme o desfecho com o cliente. (Rascunho.)', 2, 8, 'Gerado como rascunho preliminar', revisor, status, aprovarDemo ? t : null, t, t);
    db.prepare(`INSERT INTO conteudos (id, modulo, competencia_id, titulo, tipo, corpo, dificuldade, minutos, autor, status, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?, 'rascunho', ?, ?)`)
      .run(novoId(), 'cultura', comp.CU01, 'Nossa história (estrutura a completar)', 'texto', `Fatos confirmados:\n${C.institucional.fatosConfirmados.map(f => `• ${f.campo}: ${f.valor}`).join('\n')}\n\nSeções aguardando conteúdo oficial:\n${C.institucional.secoesPendentes.map(s => '• ' + s).join('\n')}`, 1, 5, 'Gerado como rascunho preliminar', t, t);
    gravarConfig(db, 'times', { '1': '11:00-13:00', '2': '13:00-15:00' });
    return { empresa, loja1, loja2, funcoes, comp };
  });
}

module.exports = { carregarBase, SEGMENTOS_LOJA, FUNCOES };
