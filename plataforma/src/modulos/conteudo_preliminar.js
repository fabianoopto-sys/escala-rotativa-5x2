'use strict';
// Conteúdo pedagógico PRELIMINAR (BETA 0.8), criado uma única vez e sempre em RASCUNHO (aprovação só humana):
// - reorganiza o curso de atendimento existente como "Excelência no Atendimento Presencial — O Padrão Mundial de Atender",
//   preservando as aulas e versões já existentes (Método Mundial) e acrescentando os demais módulos, prática, avaliação e certificação;
// - acrescenta à Cultura Mundial um módulo de identidade só com fatos confirmados e espaços para preencher;
// - estrutura as outras sete escolas com trilhas, objetivos, cursos e avaliações, com marcadores para o conteúdo técnico,
//   que depende de fonte validada (nada de especificações de fabricante, procedimentos técnicos ou operações do ERP inventados).
const { agora, novoId, obterConfig, gravarConfig, transacao } = require('../db');
const AE = require('./academia_estrutura');
const C = require('../../conteudo/curso_atendimento');
const INST = require('../../conteudo').institucional;

const AUTOR = { nome: 'Conteúdo preliminar (rascunho para aprovação pedagógica)', papel: 'sistema' };
const MARCADOR = '[Conteúdo técnico a preencher com fonte validada — manuais, catálogos ou especialistas da empresa. Use Academia Mundial › Importar (JSON) ou o editor. Aprovação somente humana.]';

// Outras sete escolas: [código, trilha, [[curso, objetivos, [módulos]], ...]]
const ESCOLAS = [
  ['vendas', 'Vendas consultivas (preliminar)', [
    ['Fundamentos de vendas consultivas', 'Conduzir a venda a partir da necessidade do cliente, com ética e transparência; relacionar necessidade, opção e benefício; negociar dentro das políticas.', ['Da necessidade à recomendação', 'Negociação e fechamento responsáveis']],
    ['Relacionamento e recorrência', 'Construir relacionamento de longo prazo com pós-venda autorizado, compromissos cumpridos e registro correto.', ['Pós-venda que gera confiança']],
  ]],
  ['optica', 'Óptica para o atendimento (preliminar)', [
    ['Fundamentos de óptica para vendedores', 'Compreender, em nível de atendimento, os produtos ópticos da loja e quando encaminhar ao profissional técnico. ' + MARCADOR, ['Produtos ópticos da loja', 'Quando encaminhar ao especialista']],
  ]],
  ['joalheria', 'Joalheria para o atendimento (preliminar)', [
    ['Fundamentos de joias e semijoias', 'Apresentar joias e semijoias com informação correta sobre materiais, cuidados e garantia, conforme o material validado. ' + MARCADOR, ['Materiais e cuidados', 'Garantia e assistência']],
  ]],
  ['relojoaria', 'Relojoaria para o atendimento (preliminar)', [
    ['Fundamentos de relógios', 'Apresentar relógios com informação correta sobre funcionamento, cuidados, garantia e assistência, conforme o material validado. ' + MARCADOR, ['Tipos e funcionamento', 'Cuidados, garantia e assistência']],
  ]],
  ['home', 'Mundial Home — decoração e utilidades (preliminar)', [
    ['Atendimento em decoração e utilidades domésticas', 'Orientar o cliente na escolha de itens de decoração, presentes e utilidades domésticas. Aplicável somente às lojas com o segmento (matriz pedagógica). ' + MARCADOR, ['Linhas de produtos da seção', 'Montagem de presentes e sugestões']],
  ]],
  ['operacoes', 'Operações da loja (preliminar)', [
    ['Rotinas operacionais', 'Executar as rotinas operacionais da loja conforme os procedimentos internos aprovados. ' + MARCADOR + ' Operações do sistema de gestão (ERP) dependem de documentação oficial.', ['Abertura e fechamento', 'Registros e conferências']],
  ]],
  ['lideranca', 'Liderança e mentoria (preliminar)', [
    ['Liderança de equipes na loja', 'Organizar a equipe, a cobertura das Equipes A e B e as prioridades do dia; dar feedback baseado em comportamento observável; acompanhar planos individuais.', ['Organização da equipe e da cobertura', 'Feedback e acompanhamento']],
    ['Mentoria de novos colaboradores', 'Conduzir a integração de novatos (30/60/90/180 dias) com demonstração, prática supervisionada e validação de autonomia. Mentoria exige autonomia validada e autorização da gerência.', ['Integração e acompanhamento', 'Validação de autonomia']],
  ]],
];

function garantir(db) {
  if (obterConfig(db, 'acad_preliminar_v1', null)) return null;
  const esc = Object.fromEntries(db.prepare('SELECT codigo, id FROM acad_escolas').all().map(e => [e.codigo, e.id]));
  if (!esc.atendimento) return null;
  const t = agora(), criados = { nos: 0, conteudos: 0 };
  const no = d => { criados.nos++; return AE.criarNo(db, { autor: AUTOR.nome, ...d }, AUTOR).id; };
  const conteudo = (modulo, titulo, tipo, corpo, minutos) => { criados.conteudos++; const id = novoId(); db.prepare("INSERT INTO conteudos (id, modulo, titulo, tipo, corpo, minutos, status, autor, criado_em, atualizado_em) VALUES (?,?,?,?,?,?, 'rascunho', ?,?,?)").run(id, modulo, titulo, tipo, corpo, minutos, AUTOR.nome, t, t); return id; };
  const vincular = (noId, ref) => db.prepare("INSERT INTO acad_materiais (id, no_id, tipo, ref_id, ordem, criado_em) VALUES (?,?,'conteudo',?,1,?)").run(novoId(), noId, ref, t);
  const aulaCom = (escola, modulo, pai, ordem, [titulo, texto, min], tipo = 'texto') => { const a = no({ escola_id: escola, pai_id: pai, nivel: 'aula', titulo, carga_min: min || 10, ordem }); vincular(a, conteudo(modulo, titulo, tipo, texto, min || 10)); return a; };
  transacao(db, () => {
    // ---- Atendimento: reorganiza o curso existente (versionado) e completa a estrutura ----
    let curso = db.prepare("SELECT n.* FROM acad_nos n WHERE n.escola_id = ? AND n.nivel = 'curso' AND n.modelo = 0 AND n.titulo LIKE 'Excelência no atendimento presencial%' ORDER BY n.criado_em LIMIT 1").get(esc.atendimento);
    if (curso) {
      AE.editarNo(db, curso.id, { titulo: C.CURSO.titulo, descricao: C.CURSO.descricao, objetivos: C.CURSO.objetivos, criterios: C.CURSO.criterios, carga_min: 480 }, AUTOR);
      const modMetodo = db.prepare("SELECT id FROM acad_nos WHERE pai_id = ? AND nivel = 'modulo' ORDER BY ordem LIMIT 1").get(curso.id);
      if (modMetodo) AE.editarNo(db, modMetodo.id, { titulo: 'Método Mundial de Atendimento (8 etapas)', ordem: 2 }, AUTOR);
    } else {
      const trilha = no({ escola_id: esc.atendimento, nivel: 'trilha', titulo: 'Formação universal — atendimento (preliminar)', ordem: 0 });
      curso = { id: no({ escola_id: esc.atendimento, pai_id: trilha, nivel: 'curso', titulo: C.CURSO.titulo, descricao: C.CURSO.descricao, objetivos: C.CURSO.objetivos, criterios: C.CURSO.criterios, carga_min: 480, ordem: 1 }) };
    }
    const ordemMod = { 'Antes do atendimento': 1, 'Comunicação que gera confiança': 3, 'Decisão, negociação e situações difíceis': 4, 'Ética, inclusão e privacidade': 5, 'Encerramento e relacionamento': 6 };
    for (const [titulo, aulas] of C.MODULOS) {
      const m = no({ escola_id: esc.atendimento, pai_id: curso.id, nivel: 'modulo', titulo, ordem: ordemMod[titulo] || 9 });
      aulas.forEach((a, i) => aulaCom(esc.atendimento, 'atendimento', m, i + 1, a));
    }
    const pratica = no({ escola_id: esc.atendimento, pai_id: curso.id, nivel: 'modulo', titulo: 'Prática supervisionada', descricao: 'Microtreinamentos de 5 a 15 minutos, estudos de caso e exercícios, dentro da jornada.', ordem: 7 });
    const micro = no({ escola_id: esc.atendimento, pai_id: pratica, nivel: 'aula', titulo: 'Microtreinamentos (5 a 15 min)', carga_min: 50, ordem: 1 });
    C.MICRO.forEach(([titulo, texto, min], i) => { const at = no({ escola_id: esc.atendimento, pai_id: micro, nivel: 'atividade', titulo, descricao: texto, carga_min: min, ordem: i + 1 }); vincular(at, conteudo('atendimento', titulo, 'exercicio', texto, min)); });
    [...C.CASOS.map(x => [...x, 15, 'estudo_caso']), ...C.EXERCICIOS.map(x => [...x, 15, 'exercicio'])].forEach(([titulo, texto, min, tipo], i) => aulaCom(esc.atendimento, 'atendimento', pratica, i + 2, [titulo, texto, min], tipo));
    aulaCom(esc.atendimento, 'atendimento', pratica, 20, ['Rubrica do checklist prático', C.RUBRICA, 5]);
    aulaCom(esc.atendimento, 'atendimento', pratica, 21, ['Autoavaliação e reflexão', 'Antes da avaliação diagnóstica, responda à autoavaliação do Meu Espelho Profissional (instrumento aprovado pela administração). Depois de cada etapa, registre uma reflexão curta: o que acreditava dominar, o que descobriu e qual será a próxima ação. A autoavaliação é pedagógica e nunca altera a nota.', 5]);
    no({ escola_id: esc.atendimento, pai_id: curso.id, nivel: 'avaliacao', titulo: 'Avaliação do curso (objetiva e situacional)', criterios: 'Prova montada do banco APROVADO de atendimento (questões objetivas e situacionais por competência), sem gabarito antes da finalização; checklist prático com avaliação humana. Sem banco suficiente, a avaliação fica pendente — nunca é fabricada.', ordem: 8 });
    no({ escola_id: esc.atendimento, pai_id: curso.id, nivel: 'certificacao', titulo: 'Certificação interna — Excelência no Atendimento Presencial', criterios: 'Estudo concluído + avaliação aprovada + checklist prático com avaliação humana. Certificação interna, sem equivalência acadêmica.', ordem: 9 });
    // ---- Cultura Mundial: fatos confirmados + espaços ----
    const cursoCultura = db.prepare("SELECT id FROM acad_nos WHERE escola_id = ? AND nivel = 'curso' AND modelo = 0 ORDER BY criado_em LIMIT 1").get(esc.cultura);
    if (cursoCultura) {
      const fund = INST.fatosConfirmados.find(f => f.campo === 'Fundadores')?.valor || '[a preencher]';
      const m = no({ escola_id: esc.cultura, pai_id: cursoCultura.id, nivel: 'modulo', titulo: C.CULTURA.modulo, ordem: 5 });
      C.CULTURA.aulas.forEach(([titulo, texto, min], i) => aulaCom(esc.cultura, 'cultura', m, i + 1, [titulo, texto.replace('{{FUNDADORES}}', fund), min]));
    }
    // ---- Demais escolas: estrutura com marcadores ----
    for (const [codigo, trilhaTitulo, cursos] of ESCOLAS) {
      if (!esc[codigo] || db.prepare("SELECT 1 FROM acad_nos WHERE escola_id = ? AND modelo = 0 LIMIT 1").get(esc[codigo])) continue; // não duplica o que já existe
      const tr = no({ escola_id: esc[codigo], nivel: 'trilha', titulo: trilhaTitulo, ordem: 1 });
      cursos.forEach(([titulo, objetivos, modulos], i) => {
        const c = no({ escola_id: esc[codigo], pai_id: tr, nivel: 'curso', titulo, objetivos, descricao: 'Estrutura preliminar. ' + MARCADOR, ordem: i + 1 });
        modulos.forEach((mt, j) => { const m = no({ escola_id: esc[codigo], pai_id: c, nivel: 'modulo', titulo: mt, descricao: MARCADOR, ordem: j + 1 }); no({ escola_id: esc[codigo], pai_id: m, nivel: 'aula', titulo: `${mt} — aula a preencher`, descricao: MARCADOR, ordem: 1 }); });
        no({ escola_id: esc[codigo], pai_id: c, nivel: 'avaliacao', titulo: `Avaliação — ${titulo}`, criterios: 'Banco de questões a elaborar e aprovar com especialista da área. Sem banco aprovado suficiente, nenhuma prova é gerada.', ordem: 90 });
      });
    }
  });
  gravarConfig(db, 'acad_preliminar_v1', { em: t, ...criados });
  return criados;
}

module.exports = { garantir, ESCOLAS, MARCADOR };
