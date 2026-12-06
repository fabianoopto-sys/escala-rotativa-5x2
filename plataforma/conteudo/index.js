'use strict';
/*
 * CONTEÚDO PRELIMINAR — RASCUNHO. Nada aqui é oficial até aprovação administrativa/técnica.
 * - Não há fatos históricos além dos informados pela empresa (fundação 19/10/1979, fundadores Kazumiti e Rosa,
 *   Cornélio Procópio/PR, dois estabelecimentos, segmentos e a seção de decoração na Loja 2).
 * - Missão, visão e valores NÃO foram redigidos: são espaços editáveis.
 * - Avaliação de comportamentos observáveis; nunca aparência física, idade, peso ou condições pessoais.
 */
const atendimento = require('./questoes_atendimento');
const cultura = require('./questoes_cultura');
const autoconhecimentoQ = require('./questoes_autoconhecimento');

// Referência ao material didático por competência (curso "Excelência no Atendimento Presencial — O Padrão Mundial de Atender").
const CURSO_AT = 'Curso Excelência no Atendimento Presencial';
const REF_COMPETENCIA = {
  AP01: `${CURSO_AT} › Antes do atendimento`, AP02: `${CURSO_AT} › Comunicação que gera confiança › Cumprimento e recepção`,
  AP03: `${CURSO_AT} › Comunicação que gera confiança › Escuta ativa e empatia`, AP04: `${CURSO_AT} › Comunicação que gera confiança › Descoberta de necessidades`,
  AP05: `${CURSO_AT} › Comunicação que gera confiança › Atendimento consultivo e demonstração`, AP06: `${CURSO_AT} › Decisão, negociação e situações difíceis`,
  AP07: `${CURSO_AT} › Encerramento e relacionamento › Encerramento com clareza`, AP08: `${CURSO_AT} › Encerramento e relacionamento › Pós-venda e compromissos`,
  AP09: `${CURSO_AT} › Decisão, negociação e situações difíceis › Estudo de caso: reclamação na frente de outros clientes`,
  AP10: `${CURSO_AT} › Ética, inclusão e privacidade`,
};
// Posição do gabarito balanceada (auditoria §14): só a ORDEM das alternativas muda, de forma determinística; textos, resposta,
// justificativa e explicações acompanham. A correta vai para (k × 3 + 1) mod n (k conta só as questões com alternativas).
// Nas provas, as alternativas ainda são embaralhadas por prova (provas_regras.js), então nenhuma posição é previsível.
function balancear(lista) {
  let k = 0;
  return lista.map(q => {
    if (q.t === 'vf' || !Array.isArray(q.a) || q.a.length < 2 || !Number.isInteger(q.g)) return q;
    const alvo = (k++ * 3 + 1) % q.a.length, ordem = q.a.map((_, i) => i).filter(i => i !== q.g);
    ordem.splice(alvo, 0, q.g);
    return { ...q, a: ordem.map(i => q.a[i]), g: alvo, inc: Array.isArray(q.inc) ? ordem.map(i => q.inc[i] ?? null) : q.inc };
  });
}
const normalizar = lista => balancear(lista.map(q => ({ ...q, a: q.a || [], ref: q.ref || REF_COMPETENCIA[q.c] || '' })));

const COMPETENCIAS_ATENDIMENTO = [
  ['AP01', 'Preparação e apresentação profissional', 'Uniforme completo e conservado, higiene, pontualidade, posto preparado e organização.', 1],
  ['AP02', 'Recepção e conexão', 'Cumprimento, apresentação, postura e expressão receptiva na chegada do cliente.', 1],
  ['AP03', 'Comunicação e escuta ativa', 'Linguagem adequada, escuta ativa e empatia.', 1],
  ['AP04', 'Investigação de necessidades', 'Perguntas abertas, confirmação do entendimento e identificação da real necessidade.', 1],
  ['AP05', 'Orientação consultiva e demonstração', 'Recomendação fundamentada e demonstração adequada dos produtos.', 0],
  ['AP06', 'Negociação e tratamento de objeções', 'Segurança na decisão do cliente, condições claras e respeito às objeções.', 0],
  ['AP07', 'Encerramento e cumprimento de compromissos', 'Confirmação do combinado, prazos realistas e despedida.', 0],
  ['AP08', 'Relacionamento e pós-venda', 'Retorno ao cliente, acompanhamento e fidelização.', 0],
  ['AP09', 'Reclamações e situações difíceis', 'Acolhimento, solução e registro de reclamações.', 1],
  ['AP10', 'Ética, privacidade, inclusão e cooperação', 'Ética comercial, proteção de dados, acessibilidade, uso do celular e cooperação entre colegas.', 1],
];
const COMPETENCIAS_CULTURA = [
  ['CU01', 'História e fundação', 'Fatos confirmados sobre a origem da empresa.', 0],
  ['CU02', 'Estabelecimentos e segmentos', 'Conhecimento das lojas e dos segmentos de atuação.', 0],
  ['CU03', 'Cultura aplicada ao dia a dia', 'Como representar a empresa no atendimento e na convivência.', 0],
];

const metodo = {
  nome: 'Método Mundial de Atendimento (rascunho para aprovação)',
  etapas: [
    { n: 1, nome: 'Preparação', competencia: 'AP01', objetivo: 'Estar pronto antes de o cliente chegar.', comportamentos: ['Chega no horário e registra o ponto corretamente.', 'Uniforme completo, limpo e conservado; crachá visível.', 'Posto organizado, produtos expostos e materiais de apoio à mão.', 'Conhece as campanhas e condições vigentes do dia.'], evitar: ['Arrumar o posto na frente do cliente.', 'Começar o expediente sem conferir agenda e pendências.'] },
    { n: 2, nome: 'Recepção', competencia: 'AP02', objetivo: 'Fazer o cliente se sentir bem-vindo nos primeiros segundos.', comportamentos: ['Interrompe tarefas internas para receber o cliente.', 'Cumprimenta com contato visual e se apresenta pelo nome.', 'Mantém postura aberta e expressão receptiva.'], evitar: ['Deixar o cliente esperando sem reconhecimento.', 'Abordagem insistente logo na entrada.'] },
    { n: 3, nome: 'Conexão', competencia: 'AP03', objetivo: 'Criar confiança por meio de escuta e respeito.', comportamentos: ['Escuta sem interromper e confirma o que entendeu.', 'Usa linguagem clara, sem gírias nem termos técnicos sem explicação.', 'Demonstra empatia com a situação do cliente.'], evitar: ['Pressupor necessidades pela aparência do cliente.', 'Usar o celular durante o atendimento.'] },
    { n: 4, nome: 'Investigação', competencia: 'AP04', objetivo: 'Descobrir a necessidade real antes de oferecer.', comportamentos: ['Faz perguntas abertas sobre uso, rotina e expectativas.', 'Consulta a receita/prescrição ou histórico quando aplicável.', 'Resume a necessidade e pede confirmação.'], evitar: ['Oferecer o produto mais caro antes de entender a necessidade.'] },
    { n: 5, nome: 'Orientação', competencia: 'AP05', objetivo: 'Recomendar com fundamento e demonstrar com cuidado.', comportamentos: ['Apresenta opções compatíveis com a necessidade e explica diferenças.', 'Demonstra o produto com cuidado e higiene.', 'Encaminha a um especialista quando a dúvida exige conhecimento técnico.'], evitar: ['Prometer resultado técnico sem confirmação de um especialista.'] },
    { n: 6, nome: 'Segurança', competencia: 'AP06', objetivo: 'Ajudar o cliente a decidir com tranquilidade.', comportamentos: ['Informa preço, condições, prazo e garantia de forma completa.', 'Trata objeções com respeito e informação, sem pressão.', 'Negocia dentro das políticas autorizadas.'], evitar: ['Omitir custos ou condições.', 'Desqualificar concorrentes.'] },
    { n: 7, nome: 'Encerramento', competencia: 'AP07', objetivo: 'Concluir com tudo claro e registrado.', comportamentos: ['Confirma itens, valores, prazos e responsáveis.', 'Registra corretamente no sistema.', 'Agradece e se despede, convidando a retornar.'], evitar: ['Prometer prazo que depende de terceiros sem confirmar.'] },
    { n: 8, nome: 'Relacionamento', competencia: 'AP08', objetivo: 'Manter o vínculo após a venda.', comportamentos: ['Faz o contato de pós-venda combinado.', 'Avisa proativamente sobre atrasos.', 'Registra preferências autorizadas pelo cliente.'], evitar: ['Contatar o cliente sem autorização ou fora do horário adequado.'] },
  ],
};

// Checklist prático — critérios OBSERVÁVEIS (atende / parcial / não atende / não observado) com evidência.
const checklistAtendimento = {
  nome: 'Checklist prático de excelência no atendimento (rascunho)',
  escala: { atende: 'Atende', parcial: 'Atende parcialmente', nao_atende: 'Não atende', nao_observado: 'Não observado' },
  aviso: 'Avalie apenas comportamentos observáveis. Não avalie beleza, peso, idade, características físicas ou condições pessoais.',
  itens: [
    ['uniforme', 'AP01', 'Uniforme completo e conservado', 'Usa todas as peças do uniforme definido, limpas e sem danos visíveis; crachá visível.'],
    ['higiene', 'AP01', 'Higiene e apresentação pessoal', 'Mãos limpas para manusear produtos; cuidados de higiene compatíveis com o atendimento próximo ao cliente.'],
    ['pontualidade', 'AP01', 'Pontualidade', 'Está no posto no horário previsto, inclusive no retorno do almoço.'],
    ['posto', 'AP01', 'Preparação do posto', 'Posto limpo, organizado e abastecido antes do atendimento.'],
    ['organizacao', 'AP01', 'Organização', 'Guarda produtos e materiais após o uso; mantém a exposição arrumada.'],
    ['postura', 'AP02', 'Postura profissional', 'Mantém postura voltada ao cliente, sem se apoiar no balcão ou dar as costas.'],
    ['expressao', 'AP02', 'Expressão receptiva', 'Recebe o cliente com expressão cordial e contato visual.'],
    ['recepcao', 'AP02', 'Recepção do cliente', 'Reconhece a chegada do cliente em poucos segundos, mesmo que esteja ocupado.'],
    ['cumprimento', 'AP02', 'Cumprimento e apresentação', 'Cumprimenta e se apresenta pelo nome.'],
    ['comunicacao', 'AP03', 'Comunicação', 'Fala de forma clara, em tom e volume adequados.'],
    ['linguagem', 'AP03', 'Linguagem adequada', 'Evita gírias e jargões; explica termos técnicos.'],
    ['escuta', 'AP03', 'Escuta ativa', 'Não interrompe; confirma o entendimento com as próprias palavras.'],
    ['empatia', 'AP03', 'Empatia', 'Reconhece sentimentos e preocupações expressos pelo cliente.'],
    ['necessidades', 'AP04', 'Identificação de necessidades', 'Faz pelo menos duas perguntas abertas antes de recomendar.'],
    ['consultivo', 'AP05', 'Atendimento consultivo', 'Recomenda opções coerentes com a necessidade informada e explica o porquê.'],
    ['demonstracao', 'AP05', 'Demonstração de produtos', 'Demonstra com cuidado, higiene e destacando benefícios relevantes ao cliente.'],
    ['negociacao', 'AP06', 'Negociação', 'Apresenta condições completas e negocia dentro da política autorizada.'],
    ['objecoes', 'AP06', 'Tratamento de objeções', 'Ouve a objeção, responde com informação e respeita a decisão do cliente.'],
    ['reclamacoes', 'AP09', 'Reclamações', 'Acolhe, não discute, busca solução e registra a ocorrência.'],
    ['celular', 'AP10', 'Uso adequado do celular', 'Não usa celular pessoal durante o atendimento ou à vista do cliente sem necessidade de trabalho.'],
    ['etica', 'AP10', 'Ética comercial', 'Informa a verdade sobre produtos, prazos e preços; não induz a erro.'],
    ['inclusao', 'AP10', 'Inclusão e acessibilidade', 'Adapta o atendimento a pessoas com deficiência, idosas ou com necessidades específicas, com respeito e autonomia.'],
    ['privacidade', 'AP10', 'Privacidade', 'Protege dados pessoais e receitas; não comenta informações de clientes com terceiros.'],
    ['cooperacao', 'AP10', 'Cooperação entre funcionários', 'Ajuda colegas e passa o atendimento corretamente quando necessário.'],
    ['encerramento', 'AP07', 'Encerramento do atendimento', 'Confirma o combinado, agradece e se despede.'],
    ['posvenda', 'AP08', 'Pós-venda', 'Realiza ou agenda o contato de pós-venda previsto.'],
    ['compromissos', 'AP07', 'Cumprimento de compromissos', 'Cumpre prazos e retornos combinados ou avisa antecipadamente.'],
  ].map(([id, competencia, tema, criterio]) => ({ id, competencia, tema, criterio })),
};

// Questionário de estilos e preferências de trabalho — NÃO diagnóstico, sem validação psicométrica alegada.
const estilos = {
  metodologia: 'preferencias_trabalho_mundial', versao: '0.1-rascunho',
  aviso: 'Este questionário registra preferências declaradas de trabalho para apoiar comunicação e treinamento. Não é teste psicológico, não mede personalidade e não é usado para salário, promoção, demissão ou medidas disciplinares.',
  escala: { 1: 'Discordo totalmente', 2: 'Discordo', 3: 'Neutro', 4: 'Concordo', 5: 'Concordo totalmente' },
  dimensoes: {
    comunicacao: { nome: 'Comunicação', dica: 'Combine o canal e o formato das orientações.' },
    organizacao: { nome: 'Organização', dica: 'Ofereça listas, prazos e prioridades claras quando a preferência for alta.' },
    colaboracao: { nome: 'Colaboração', dica: 'Equilibre tarefas em dupla e individuais.' },
    aprendizagem: { nome: 'Aprendizagem', dica: 'Varie o formato: prática, leitura, vídeo e acompanhamento.' },
    adaptabilidade: { nome: 'Adaptabilidade', dica: 'Antecipe mudanças de rotina sempre que possível.' },
    orientacoes: { nome: 'Forma de receber orientações', dica: 'Pergunte se a pessoa prefere orientação detalhada ou autonomia com acompanhamento.' },
    iniciativa: { nome: 'Iniciativa', dica: 'Defina claramente o que pode ser decidido sem consulta.' },
    preferencias: { nome: 'Preferências de trabalho', dica: 'Considere preferências na distribuição de tarefas quando não houver prejuízo operacional.' },
  },
  itens: [
    ['c1', 'comunicacao', 'Prefiro receber orientações importantes por escrito.'], ['c2', 'comunicacao', 'Prefiro conversar pessoalmente para tirar dúvidas.'], ['c3', 'comunicacao', 'Gosto de receber retorno frequente sobre o meu trabalho.'],
    ['o1', 'organizacao', 'Trabalho melhor com uma lista de prioridades do dia.'], ['o2', 'organizacao', 'Gosto de planejar antes de começar uma tarefa.'], ['o3', 'organizacao', 'Prefiro concluir uma tarefa antes de iniciar outra.'],
    ['l1', 'colaboracao', 'Prefiro realizar tarefas em dupla ou em grupo.'], ['l2', 'colaboracao', 'Gosto de ajudar colegas quando termino minhas tarefas.'], ['l3', 'colaboracao', 'Sinto-me à vontade pedindo ajuda aos colegas.'],
    ['a1', 'aprendizagem', 'Aprendo melhor praticando com acompanhamento.'], ['a2', 'aprendizagem', 'Aprendo bem lendo materiais com calma.'], ['a3', 'aprendizagem', 'Vídeos curtos me ajudam a aprender.'],
    ['d1', 'adaptabilidade', 'Lido bem com mudanças de última hora na rotina.'], ['d2', 'adaptabilidade', 'Prefiro saber com antecedência das mudanças.'], ['d3', 'adaptabilidade', 'Gosto de experimentar novas formas de trabalhar.'],
    ['r1', 'orientacoes', 'Prefiro orientações detalhadas, passo a passo.'], ['r2', 'orientacoes', 'Prefiro saber o objetivo e decidir como fazer.'], ['r3', 'orientacoes', 'Gosto que me corrijam na hora, de forma reservada.'],
    ['i1', 'iniciativa', 'Costumo propor melhorias sem que me peçam.'], ['i2', 'iniciativa', 'Prefiro confirmar antes de tomar decisões fora da rotina.'], ['i3', 'iniciativa', 'Sinto-me confortável assumindo novas responsabilidades.'],
    ['p1', 'preferencias', 'Prefiro atividades de atendimento direto ao cliente.'], ['p2', 'preferencias', 'Prefiro atividades internas e de organização.'], ['p3', 'preferencias', 'Gosto de atividades técnicas e detalhadas.'],
  ].map(([id, dimensao, texto]) => ({ id, dimensao, texto })),
};
function resumoEstilos(respostas) {
  return Object.entries(estilos.dimensoes).map(([k, d]) => {
    const its = estilos.itens.filter(i => i.dimensao === k).map(i => ({ texto: i.texto, valor: Number(respostas[i.id]) })).filter(i => i.valor >= 1);
    return { dimensao: d.nome, preferenciasFortes: its.filter(i => i.valor >= 4).map(i => i.texto), dica: d.dica };
  });
}

// Estrutura institucional: espaços editáveis (sem conteúdo inventado).
const institucional = {
  fatosConfirmados: [
    { campo: 'Fundação', valor: '19/10/1979' }, { campo: 'Fundadores', valor: 'Kazumiti e Rosa' }, { campo: 'Município', valor: 'Cornélio Procópio, Paraná' },
    { campo: 'Estabelecimentos', valor: 'Dois estabelecimentos (a Loja 2 possui a seção de decoração)' },
  ],
  secoesPendentes: ['Linha do tempo', 'Fotografias históricas', 'Depoimentos', 'Evolução da marca', 'Missão (aguardando definição oficial)', 'Visão (aguardando definição oficial)', 'Valores (aguardando definição oficial)', 'Compromisso com clientes', 'Visão de futuro'],
};

module.exports = { COMPETENCIAS_ATENDIMENTO, COMPETENCIAS_CULTURA, metodo, checklistAtendimento, estilos, resumoEstilos, institucional, questoesAtendimento: normalizar(atendimento), questoesCultura: normalizar(cultura), questoesAutoconhecimento: normalizar(autoconhecimentoQ), balancear, REF_COMPETENCIA };
