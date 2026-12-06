'use strict';
// Metodologia Mundial de Autoconhecimento e Desenvolvimento Profissional — conteúdo PRELIMINAR (rascunho para aprovação pedagógica).
// Não é instrumento psicológico. Perguntas sobre comportamentos observáveis; nada aqui é diagnóstico de personalidade.

// Escalas: frequência declarada, confiança (segurança) e domínio percebido são registradas separadamente.
const ESCALAS = {
  frequencia: { titulo: 'Com que frequência', opcoes: ['Raramente', 'Algumas vezes', 'Frequentemente', 'Quase sempre', 'Consistentemente'] },
  confianca: { titulo: 'Quanta segurança você sente', opcoes: ['Nenhuma segurança', 'Pouca segurança', 'Segurança razoável', 'Boa segurança', 'Total segurança'] },
  dominio: { titulo: 'Como você descreve seu domínio', opcoes: ['Ainda estou aprendendo', 'Conheço o básico', 'Faço sozinho(a)', 'Faço com excelência', 'Consigo ensinar outras pessoas'] },
};
const SEM_OPORTUNIDADE = 'Ainda não tive oportunidade de realizar esta atividade';

// Equivalência documentada (DECISOES_TECNICAS.md):
// - frequência: comparável quando o comportamento perguntado é o mesmo dos critérios do checklist prático da competência;
// - domínio: comparável porque as 5 opções correspondem aos 5 níveis da matriz (Em formação … Referência);
// - confiança: NÃO comparável (segurança declarada não é competência) — exibida à parte.
const F = (comp, n, enunciado, exemplo) => ({ id: `${comp}-F${n}`, competencia: comp, dimensao: 'frequencia', enunciado, exemplo, comparavel: true, equivalencia: `Critérios do checklist prático de ${comp}` });
const D = (comp, enunciado) => ({ id: `${comp}-D1`, competencia: comp, dimensao: 'dominio', enunciado, comparavel: true, equivalencia: 'Níveis 1–5 da matriz de competências' });
const C = (comp, enunciado) => ({ id: `${comp}-C1`, competencia: comp, dimensao: 'confianca', enunciado, comparavel: false, equivalencia: 'Não comparável (segurança declarada)' });

const ITENS = [
  F('AP01', 1, 'Antes de começar o atendimento, com que frequência seu uniforme, sua apresentação e seu posto de trabalho já estão prontos?', 'Ex.: uniforme completo, crachá visível, balcão organizado antes de o cliente chegar.'),
  D('AP01', 'Preparação e apresentação profissional.'),
  C('AP01', 'Realizar a preparação do posto sem precisar que alguém lembre você.'),
  F('AP02', 1, 'Quando um cliente entra, com que frequência você interrompe tarefas internas para recebê-lo com contato visual e cumprimento?', 'Ex.: parar a arrumação da vitrine para cumprimentar quem chega.'),
  D('AP02', 'Recepção e conexão com o cliente.'),
  C('AP02', 'Receber clientes mesmo em momentos de movimento intenso na loja.'),
  F('AP03', 1, 'Durante o atendimento, com que frequência você escuta o cliente até o fim e confirma o que entendeu antes de responder?', 'Ex.: “Então o senhor precisa de um óculos para leitura e para o computador, certo?”'),
  D('AP03', 'Comunicação e escuta ativa.'),
  C('AP03', 'Explicar informações com clareza para clientes com dúvidas ou pouca familiaridade com o produto.'),
  F('AP04', 1, 'Antes de apresentar um produto, com que frequência você procura compreender as necessidades específicas do cliente?', 'Ex.: perguntar sobre uso, rotina e expectativas antes de mostrar opções.'),
  D('AP04', 'Investigação de necessidades.'),
  C('AP04', 'Conduzir perguntas abertas sem parecer insistente.'),
  F('AP05', 1, 'Com que frequência você explica a diferença entre as opções e por que recomenda uma delas para aquela necessidade?', 'Ex.: comparar duas armações considerando conforto, uso e orçamento informado pelo cliente.'),
  D('AP05', 'Orientação consultiva e demonstração de produtos.'),
  F('AP06', 1, 'Quando o cliente apresenta uma objeção, com que frequência você responde com informação e respeito, sem pressionar?', 'Ex.: explicar condições e garantia quando o cliente diz que vai pensar.'),
  D('AP06', 'Negociação e tratamento de objeções.'),
  F('AP07', 1, 'Ao encerrar, com que frequência você confirma itens, valores, prazos e responsáveis com o cliente?', 'Ex.: repetir o prazo de entrega e registrar corretamente no sistema.'),
  D('AP07', 'Encerramento e cumprimento de compromissos.'),
  F('AP08', 1, 'Com que frequência você faz o contato de pós-venda combinado ou avisa o cliente sobre atrasos?', 'Ex.: avisar com antecedência que um pedido vai atrasar.'),
  D('AP08', 'Relacionamento e pós-venda.'),
  F('AP09', 1, 'Diante de uma reclamação, com que frequência você acolhe o cliente, busca solução e registra o ocorrido?', 'Ex.: ouvir sem interromper, oferecer encaminhamento e registrar a reclamação.'),
  D('AP09', 'Reclamações e situações difíceis.'),
  C('AP09', 'Lidar com um cliente insatisfeito sem precisar chamar outra pessoa.'),
  F('AP10', 1, 'Com que frequência você protege dados do cliente, evita o celular durante o atendimento e coopera com colegas quando precisam?', 'Ex.: não expor dados de cadastro na tela; ajudar um colega com fila.'),
  D('AP10', 'Ética, privacidade, inclusão e cooperação.'),
  C('AP10', 'Tomar decisões éticas em situações em que ninguém está observando.'),
  D('CU01', 'Conhecimento dos fatos confirmados sobre a origem da empresa.'),
  D('CU02', 'Conhecimento das lojas e dos segmentos de atuação.'),
  F('CU03', 1, 'Com que frequência você representa os valores da empresa no atendimento e na convivência com colegas?', 'Ex.: cordialidade com todos os clientes e cooperação entre equipes.'),
  D('CU03', 'Cultura aplicada ao dia a dia.'),
];

const INSTRUMENTO = {
  codigo: 'AM-AUTO', versao: 1, titulo: 'Autoavaliação inicial — Metodologia Mundial de Autoconhecimento (preliminar)',
  orientacao: 'Responda pensando no seu dia a dia real, não no que seria ideal. Não existe vantagem em exagerar nem em minimizar: as respostas servem apenas para você comparar sua percepção com os resultados das atividades e montar um plano de desenvolvimento justo. A autoavaliação não entra em nota, promoção, salário ou medida disciplinar. Se nunca teve oportunidade de fazer a atividade, escolha essa opção: ela não vira nota zero.',
  itens: ITENS,
};

// Momentos de reflexão (curtos e opcionais).
const MOMENTOS = {
  antes_modulo: 'Antes de estudar', apos_conteudo: 'Após um conteúdo importante', apos_exercicio: 'Após um exercício', apos_avaliacao: 'Após uma avaliação',
  apos_pratica: 'Após uma atividade prática', apos_feedback: 'Após receber feedback', antes_reavaliacao: 'Antes da reavaliação',
};
const PERGUNTAS_REFLEXAO = [
  'O que você acreditava dominar antes deste treinamento?', 'O que descobriu durante o estudo?', 'Qual comportamento precisa modificar?',
  'Em qual competência deseja evoluir?', 'O que já consegue aplicar com maior segurança?', 'Qual evidência demonstra sua evolução?',
];

// Modelos determinísticos de feedback (editáveis em Desenvolvimento › Parâmetros). Sem IA externa.
const MODELOS_FEEDBACK = {
  acima: 'Você demonstra confiança nesta competência. Entretanto, os resultados das atividades indicam que existem aspectos importantes a desenvolver. Vamos trabalhar esses pontos para aproximar seu desempenho da excelência que você acredita poder alcançar.',
  abaixo: 'Seu desempenho demonstrado foi superior à sua percepção inicial. Você possui conhecimentos e habilidades que talvez ainda não reconheça plenamente. Vamos consolidar essas competências e fortalecer sua confiança.',
  alinhada: 'Sua percepção está próxima dos resultados demonstrados. Continue desenvolvendo suas competências e fortalecendo sua capacidade de reconhecer seus pontos fortes e oportunidades de melhoria.',
  insuficiente: 'Ainda não há evidências suficientes para comparar sua percepção com o desempenho nesta competência. A próxima atividade avaliativa trará essa informação.',
};
const ACOES = {
  acima: ['Revisão direcionada do conteúdo da competência', 'Estudo de caso comentado', 'Exercícios de fixação', 'Demonstração prática acompanhada', 'Mentoria com colega habilitado pela gerência', 'Conversa de feedback baseada nas evidências', 'Reavaliação no prazo combinado'],
  abaixo: ['Consolidação do que já foi demonstrado', 'Reconhecimento formal das competências demonstradas', 'Atividades progressivas de maior complexidade', 'Oportunidades de aplicação prática', 'Mentoria a colegas somente se a gerência validar a autonomia'],
  alinhada: ['Manter a prática da competência', 'Estabelecer um próximo desafio com a liderança', 'Reavaliação no ciclo normal'],
  insuficiente: ['Realizar a avaliação pendente (teórica, situacional ou prática)', 'Registrar a observação estruturada da liderança'],
};

// Unidade preliminar da formação universal (§16). Textos educativos genéricos, sem fatos da empresa; status rascunho.
const UNIDADE = {
  curso: 'Autoconhecimento e desenvolvimento contínuo',
  descricao: 'Unidade preliminar da formação universal (todas as funções). Conteúdo em rascunho, sujeito à aprovação pedagógica.',
  objetivos: 'Diferenciar acreditar saber de demonstrar conhecimento; valorizar a escuta e o feedback; reconhecer pontos fortes e oportunidades; assumir responsabilidade pelo próprio desenvolvimento.',
  aulas: [
    ['Acreditar saber × demonstrar conhecimento', 'Todos nós temos uma imagem de como trabalhamos. Essa imagem é importante, mas é formada pelo que lembramos e pelo que sentimos — e nem sempre pelo que o cliente percebe. Demonstrar conhecimento é diferente de acreditar que se sabe: significa fazer, diante de uma situação real, aquilo que o procedimento pede, de forma consistente. Por isso a Academia compara três olhares: o seu, o das atividades e o da observação no atendimento. Quando eles concordam, ótimo. Quando discordam, não há culpado: há uma pista sobre onde investir sua energia.'],
    ['A importância da escuta', 'Escutar é a ferramenta mais simples e mais esquecida do atendimento. Quem escuta até o fim faz perguntas melhores, evita oferecer o produto errado e transmite respeito. O mesmo vale para o nosso desenvolvimento: escutar um feedback até o fim, sem preparar a defesa enquanto o outro fala, permite entender o que realmente foi observado. Experimente: na próxima conversa, resuma o que ouviu antes de responder.'],
    ['Abertura a feedbacks', 'Feedback é informação sobre um comportamento observado em uma situação específica. Ele não fala sobre quem você é, e sim sobre o que aconteceu. Um bom feedback descreve o fato, o efeito e uma sugestão. Receber bem não significa concordar com tudo: significa ouvir, perguntar o que não ficou claro e, se discordar, pedir a revisão com base em evidências. Na plataforma, você pode solicitar esclarecimento ou revisão sempre que achar necessário.'],
    ['Humildade profissional', 'Humildade profissional não é se diminuir. É reconhecer que sempre existe algo a aprender, inclusive com colegas mais novos e com os próprios clientes. Profissionais que admitem não saber algo e buscam a resposta transmitem mais confiança do que os que improvisam. Perguntar “posso confirmar essa informação e já retorno?” é sinal de responsabilidade.'],
    ['Reconhecer os próprios pontos fortes', 'Muitas pessoas fazem bem coisas que consideram comuns e por isso não percebem o próprio valor. Reconhecer um ponto forte não é vaidade: é saber em que você pode apoiar a equipe e o que deve continuar fazendo. Quando os resultados mostrarem que você está melhor do que imaginava, aproveite: use esse ponto forte com intenção e ajude a consolidar o método na loja.'],
    ['Aprender com os erros', 'Errar faz parte de aprender; repetir o mesmo erro sem refletir é que custa caro. Diante de um erro, três perguntas ajudam: o que aconteceu? O que eu faria diferente? O que preciso aprender ou combinar para não se repetir? Registrar a resposta em poucas linhas transforma o erro em aprendizado e mostra evolução nas próximas avaliações.'],
    ['Desenvolvimento contínuo', 'Competência não é um estado permanente: produtos mudam, clientes mudam e procedimentos são atualizados. O desenvolvimento contínuo acontece em ciclos curtos — estudar, praticar, receber retorno, ajustar. É por isso que a plataforma programa reavaliações: não para vigiar, mas para confirmar o que você já consolidou e indicar o próximo passo.'],
    ['Aplicação prática', 'Conhecimento que não chega ao atendimento não faz diferença para o cliente. Depois de estudar um conteúdo, escolha um comportamento específico para aplicar já no próximo atendimento e observe o resultado. A avaliação prática existe para reconhecer exatamente isso: o que você consegue fazer, de forma consistente, na rotina real da loja.'],
    ['Cooperação', 'Ninguém atende bem sozinho por muito tempo. Cobrir um colega no almoço, compartilhar uma dica sobre um produto ou pedir ajuda numa situação difícil são atitudes que fortalecem toda a equipe. Na Missão Mundial, a evolução é coletiva: o resultado da loja depende de cada pessoa e da forma como as pessoas se apoiam.'],
    ['Responsabilidade pelo próprio desenvolvimento', 'A empresa oferece conteúdos, avaliações e acompanhamento, mas a decisão de aprender é de cada um. Assumir o próprio desenvolvimento significa conhecer seu plano, cumprir os prazos combinados, pedir ajuda quando precisar e registrar suas reflexões. Seu Espelho Profissional mostra onde você está; o caminho até onde quer chegar é construído por você, com o apoio da liderança.'],
  ],
  estudosCaso: [
    ['Estudo de caso — “Eu já sei atender”', 'Uma vendedora experiente se avaliou com “consistentemente” em investigação de necessidades. Na avaliação prática, apresentou produtos antes de perguntar sobre o uso em três de cinco atendimentos observados. Na conversa de feedback, a gerente mostrou os registros, sem julgamentos, e combinou uma semana focada em perguntas abertas. Na reavaliação, o critério foi atendido em quatro de cinco atendimentos. Para refletir: o que mudou? Por que a primeira percepção não estava “errada”, mas incompleta?'],
    ['Estudo de caso — “Acho que não sou bom nisso”', 'Um colaborador recém-chegado marcou “algumas vezes” para o tratamento de reclamações. Nas situações observadas, acolheu os clientes, ofereceu solução e registrou tudo corretamente. O feedback destacou essas evidências e propôs atividades progressivas. Para refletir: como reconhecer um ponto forte que você ainda não percebe? Que evidências você usaria?'],
  ],
  exercicios: [
    ['Exercício — três evidências', 'Escolha uma competência em que você se considera forte. Escreva três situações concretas e recentes que demonstram isso (data aproximada, o que você fez, qual foi o resultado). Depois, escolha uma competência em que acredita precisar evoluir e escreva um comportamento específico que vai praticar nesta semana.'],
    ['Exercício — feedback em três partes', 'Pense em um feedback que você recebeu. Separe: (1) o fato observado; (2) o efeito desse fato; (3) a sugestão recebida. Se alguma parte estiver faltando, que pergunta você poderia fazer para completá-la?'],
  ],
};

module.exports = { ESCALAS, SEM_OPORTUNIDADE, INSTRUMENTO, MOMENTOS, PERGUNTAS_REFLEXAO, MODELOS_FEEDBACK, ACOES, UNIDADE };
