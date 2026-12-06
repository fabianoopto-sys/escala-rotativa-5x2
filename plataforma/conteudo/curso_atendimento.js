'use strict';
// Curso PRELIMINAR "Excelência no Atendimento Presencial — O Padrão Mundial de Atender" (RASCUNHO — exige revisão e aprovação
// pedagógica humana antes do uso real). Conteúdo geral de atendimento presencial: não traz especificações técnicas de produtos,
// políticas internas não fornecidas nem referências bibliográficas. Avalia comportamentos observáveis — nunca aparência física,
// idade, peso, beleza ou condições pessoais.
const CURSO = {
  titulo: 'Excelência no Atendimento Presencial — O Padrão Mundial de Atender',
  descricao: 'Curso universal (todas as funções) sobre o padrão de atendimento presencial da Mundial: preparação, Método Mundial em 8 etapas, comunicação, situações difíceis, ética, inclusão, privacidade, encerramento e relacionamento. Rascunho preliminar.',
  objetivos: 'Aplicar as 8 etapas do Método Mundial; comunicar-se com clareza e respeito; investigar necessidades antes de oferecer; conduzir objeções e reclamações sem pressão; proteger a privacidade do cliente; encerrar com compromissos claros e manter o relacionamento.',
  criterios: 'Estudo das aulas (não comprova domínio) + avaliação objetiva e situacional do banco aprovado + checklist prático observado por avaliador humano.',
};

// [título do módulo, [[título da aula, texto, minutos], ...]]
const MODULOS = [
  ['Antes do atendimento', [
    ['Uniforme, higiene e apresentação profissional', 'O uniforme completo, limpo e conservado e o crachá visível mostram ao cliente que ele está diante de uma equipe preparada. Higiene das mãos antes de manusear produtos e cuidado com o posto fazem parte do padrão. O que se observa é o cumprimento do padrão combinado pela empresa (uniforme, crachá, higiene e organização) — nunca características pessoais como aparência física, idade, peso ou estilo. Se faltar algum item do uniforme, comunique a gerência antes de iniciar o atendimento.', 10],
    ['Pontualidade e preparação do dia', 'Chegar no horário, registrar o ponto corretamente e começar o dia conferindo agenda, pendências, campanhas e condições vigentes evita improviso na frente do cliente. A preparação inclui saber quem está de folga, quem está em almoço e quem pode ajudar em cada seção. Atrasos ou imprevistos devem ser comunicados o quanto antes, para que a equipe reorganize a cobertura.', 10],
    ['Organização do posto e da loja', 'Produtos expostos de forma limpa e ordenada, materiais de apoio à mão e áreas de circulação livres facilitam o atendimento e transmitem cuidado. Organize antes dos atendimentos e nos momentos sem cliente — nunca deixe o cliente esperando para arrumar o posto. Produtos que exigem cuidado especial devem ser manuseados conforme a orientação da gerência ou do especialista.', 10],
    ['Postura, linguagem corporal e uso do celular', 'Postura aberta, contato visual e expressão receptiva mostram disponibilidade. Conversas paralelas e o uso do celular pessoal durante o atendimento passam a mensagem de que o cliente não é prioridade. Quando o celular for ferramenta de trabalho (consulta de estoque, pedido), explique ao cliente o que está fazendo.', 8],
  ]],
  ['Comunicação que gera confiança', [
    ['Cumprimento e recepção', 'Os primeiros segundos definem a impressão do atendimento. Interrompa tarefas internas, cumprimente com cordialidade, apresente-se pelo nome e ofereça ajuda sem pressionar. Se estiver atendendo outra pessoa, reconheça quem chegou com um gesto ou uma frase curta ("Já vou atendê-lo") e cumpra o combinado.', 8],
    ['Escuta ativa e empatia', 'Escutar sem interromper, confirmar o que entendeu ("Então o senhor procura...") e reconhecer a situação do cliente constroem confiança. Empatia é compreender a necessidade do outro, não concordar com tudo. Evite pressupor necessidades ou capacidade de compra pela aparência do cliente.', 10],
    ['Descoberta de necessidades', 'Antes de oferecer, investigue: para que será usado, com que frequência, em que situações, o que já usou e o que espera. Perguntas abertas trazem informações que perguntas de sim ou não escondem. Ao final, resuma a necessidade e peça confirmação. Quando houver receita, prescrição ou histórico, consulte-os com cuidado.', 12],
    ['Atendimento consultivo e demonstração', 'Atender de forma consultiva é recomendar com fundamento: apresente opções compatíveis com a necessidade, explique as diferenças em linguagem clara e deixe o cliente experimentar. Demonstre os produtos com cuidado e higiene. Quando a dúvida exigir conhecimento técnico, encaminhe ao especialista — nunca prometa um resultado técnico sem confirmação.', 12],
  ]],
  ['Decisão, negociação e situações difíceis', [
    ['Negociação dentro das políticas', 'Informe preço, condições de pagamento, prazos e garantia de forma completa antes do fechamento. Negocie somente dentro das políticas autorizadas pela empresa e, quando uma condição exigir aprovação, explique ao cliente quem decide e em quanto tempo. Nunca omita custos nem desqualifique concorrentes.', 10],
    ['Objeções sem pressão', 'Objeção é um pedido de mais informação. Ouça até o fim, identifique o motivo (preço, prazo, dúvida, insegurança), responda com informação verdadeira e ofereça alternativas compatíveis. Respeite a decisão do cliente de pensar ou de não comprar: um atendimento respeitoso hoje abre portas para o retorno amanhã.', 10],
  ]],
  ['Ética, inclusão e privacidade', [
    ['Ética e honestidade no atendimento', 'Atender com ética é dizer a verdade sobre produtos, prazos e condições, cumprir o que foi combinado e corrigir erros assim que forem percebidos. Na dúvida sobre uma informação, confirme antes de responder. A confiança do cliente é construída em cada atendimento e pode ser perdida por uma promessa não cumprida.', 10],
    ['Inclusão e acessibilidade', 'Todo cliente deve ser atendido com o mesmo respeito. Pergunte como pode ajudar em vez de presumir; fale diretamente com a pessoa (e não apenas com o acompanhante); ofereça assento, tempo e informação em formato adequado quando necessário; mantenha passagens livres. Se não souber como ajudar, pergunte com respeito e peça apoio à equipe.', 10],
    ['Privacidade dos dados do cliente', 'Dados pessoais (nome, telefone, endereço, documentos, receitas e histórico) só devem ser pedidos quando necessários e usados para a finalidade informada. Não comente dados de clientes com outras pessoas, não deixe documentos expostos e não fotografe informações com o celular pessoal. Contatos de pós-venda só com autorização do cliente e em horário adequado.', 10],
    ['Cooperação entre colegas e equipes', 'O atendimento é coletivo: a cobertura do almoço das Equipes A e B, o apoio ao colega em dúvida técnica e a passagem de atendimento com contexto ("A cliente procura...") garantem que ninguém fique sem atendimento. Compartilhe conhecimento e peça ajuda quando necessário — isso é profissionalismo, não fraqueza.', 8],
  ]],
  ['Encerramento e relacionamento', [
    ['Encerramento com clareza', 'Antes de concluir, confirme itens, valores, prazos e responsáveis; registre tudo corretamente no sistema e entregue os comprovantes. Agradeça e convide o cliente a voltar. Prazos que dependem de terceiros só devem ser informados depois de confirmados.', 8],
    ['Pós-venda e compromissos', 'O relacionamento continua depois da venda: faça o contato combinado, avise com antecedência sobre atrasos e registre as preferências que o cliente autorizou. Cada compromisso assumido deve ter dono e prazo. Um problema resolvido com atenção costuma fortalecer a confiança do cliente.', 8],
  ]],
];

// Microtreinamentos (5 a 15 min), estudos de caso e exercícios — atividades práticas sob supervisão.
const MICRO = [
  ['Micro: abertura em 10 segundos', 'Em dupla, pratiquem cumprimento, apresentação pelo nome e oferta de ajuda sem pressão. Troquem de papel e deem um retorno com base no checklist (etapa Recepção).', 10],
  ['Micro: três perguntas abertas', 'Para um mesmo pedido do cliente ("Quero um presente"), formule três perguntas abertas que revelem uso, preferência e expectativa. Compare com perguntas fechadas.', 10],
  ['Micro: confirmar o que entendeu', 'Ouça um relato de um colega e resuma a necessidade em uma frase, pedindo confirmação. Avalie se o resumo foi fiel.', 5],
  ['Micro: resposta a uma objeção de preço', 'Pratique ouvir até o fim, identificar o motivo e responder com informação e alternativas, sem pressão nem desconto não autorizado.', 10],
  ['Micro: encerramento completo', 'Simule o fechamento confirmando itens, valores, prazos e responsáveis, registrando no sistema e agradecendo.', 10],
  ['Micro: passagem de atendimento', 'Simule a passagem de um cliente para o colega da outra equipe no horário de almoço, com o contexto completo e sem fazer o cliente repetir tudo.', 5],
];
const CASOS = [
  ['Estudo de caso: cliente com pressa e dúvida técnica', 'Uma cliente chega dizendo que tem cinco minutos e quer saber se um produto atende a uma necessidade técnica que você não domina. Quais são os passos adequados? (Reconhecer o tempo da cliente, registrar a necessidade, acionar o especialista ou combinar retorno com prazo confirmado, sem prometer resultado técnico.)'],
  ['Estudo de caso: reclamação na frente de outros clientes', 'Um cliente reclama em voz alta de um prazo não cumprido. Como acolher, investigar, envolver a gerência quando a política exigir, registrar e confirmar o desfecho — preservando a privacidade do cliente diante das outras pessoas?'],
  ['Estudo de caso: cliente com deficiência visual acompanhado', 'Um cliente com deficiência visual chega com um acompanhante. Como oferecer ajuda sem presumir, falar diretamente com o cliente, descrever os produtos e conduzir a demonstração com segurança?'],
];
const EXERCICIOS = [
  ['Exercício: mapa do meu atendimento', 'Escolha um atendimento recente e descreva o que foi feito em cada uma das 8 etapas do Método Mundial. Em qual etapa você se sente mais seguro? Em qual há mais oportunidade? Registre uma ação para a próxima semana.'],
  ['Exercício: o que eu digo × o que o cliente entende', 'Liste cinco termos técnicos ou expressões internas que você usa e reescreva cada um em linguagem clara para o cliente.'],
  ['Exercício: privacidade na prática', 'Identifique três situações da rotina em que dados de clientes podem ficar expostos e proponha como evitar cada uma.'],
];
const RUBRICA = 'Rubrica do checklist prático (observação humana): para cada critério observável do Checklist de excelência no atendimento, o avaliador registra "atende", "atende parcialmente", "não atende" ou "não observado" (que nunca vira zero). Somente comportamentos observáveis são avaliados — nunca aparência física, idade, peso, beleza ou condições pessoais. O resultado alimenta o plano individual; nenhuma decisão trabalhista é tomada automaticamente.';

// Cultura Mundial: somente fatos confirmados (conteudo/index.js › institucional) e espaços para preencher. Nada inventado.
const CULTURA = {
  modulo: 'Identidade Mundial (preliminar)',
  aulas: [
    ['Nossa origem', 'A Mundial foi fundada em 19/10/1979, em Cornélio Procópio, Paraná, pelos fundadores {{FUNDADORES}}. [Espaço para a equipe completar com a história oficial: motivação da fundação, primeiros anos e marcos — a preencher com fontes confirmadas.]', 10],
    ['Nossas lojas hoje', 'Hoje são dois estabelecimentos. A Loja 2 possui a seção de decoração (Mundial Home); a Loja 1 não. [Espaço para descrever endereços públicos, horários e especialidades de cada loja — a preencher pela administração.]', 8],
    ['Missão Mundial: o nosso lema', 'O lema aprovado é: MISSÃO MUNDIAL — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”. Ele expressa a cooperação entre as equipes e as lojas. Importante: o lema não substitui a missão formal da empresa, que ainda aguarda definição oficial.', 6],
    ['Missão, visão e valores', '[Aguardando definição oficial da empresa. Esta aula será preenchida somente após a aprovação da missão, da visão e dos valores.]', 5],
    ['Linha do tempo, fotos e depoimentos', '[Espaço para a linha do tempo da empresa, fotografias históricas autorizadas e depoimentos — a preencher com material fornecido e autorizado. Imagens e nomes de pessoas só entram na base local privada, com autorização.]', 5],
    ['Ética e reputação', 'A reputação construída desde 1979 depende de cada atendimento: honestidade nas informações, respeito a todos os clientes, cuidado com os dados pessoais e cumprimento dos compromissos. [Políticas internas específicas: a preencher pela administração.]', 8],
  ],
};

module.exports = { CURSO, MODULOS, MICRO, CASOS, EXERCICIOS, RUBRICA, CULTURA };
