'use strict';
// 20 questões PRELIMINARES de cultura empresarial (RASCUNHO).
// Usam SOMENTE os fatos informados pela empresa. Não há missão, visão ou valores inventados:
// as questões de aplicação tratam de conduta profissional genérica e devem ser revisadas quando
// a missão, a visão e os valores oficiais forem definidos.
const M = 'multipla', S = 'situacional', VF = 'vf';
module.exports = [
  ['CU01', 1, M, 'Em que data a empresa foi fundada?', ['19/10/1979', '01/01/1980', '19/10/1989', '10/09/1979'], 0, 'Fato informado pela empresa: fundação em 19/10/1979.'],
  ['CU01', 1, M, 'Quem são os fundadores da empresa?', ['Kazumiti e Rosa', 'Kazumiti e Maria', 'José e Rosa', 'Paulo e Rosa'], 0, 'Fato informado pela empresa: os fundadores são Kazumiti e Rosa.'],
  ['CU01', 1, M, 'Em qual município a empresa está sediada?', ['Cornélio Procópio (PR)', 'Londrina (PR)', 'Curitiba (PR)', 'Maringá (PR)'], 0, 'Fato informado pela empresa: Cornélio Procópio, Paraná.'],
  ['CU01', 1, VF, 'A empresa foi fundada na década de 1970.', [], true, 'A fundação ocorreu em 1979.'],
  ['CU01', 2, M, 'Em 19/10/2029, a empresa completará quantos anos?', ['40 anos', '45 anos', '50 anos', '55 anos'], 2, 'De 19/10/1979 a 19/10/2029 são 50 anos.'],
  ['CU01', 2, VF, 'O aniversário da empresa é comemorado em outubro.', [], true, 'A data de fundação é 19 de outubro.'],
  ['CU01', 2, M, 'Quantos anos a empresa completou em 19/10/2026?', ['37', '47', '49', '57'], 1, 'De 1979 a 2026 são 47 anos.'],
  ['CU02', 1, M, 'Quantos estabelecimentos a empresa possui atualmente?', ['Um', 'Dois', 'Três', 'Quatro'], 1, 'Fato informado pela empresa: dois estabelecimentos.'],
  ['CU02', 1, VF, 'A seção de decoração está presente na Loja 2.', [], true, 'Fato informado pela empresa: a Loja 2 possui decoração.'],
  ['CU02', 2, VF, 'A Loja 1 e a Loja 2 possuem exatamente os mesmos segmentos.', [], false, 'A Loja 2 possui decoração, diferentemente da Loja 1.'],
  ['CU02', 2, M, 'Qual destes segmentos faz parte da atuação da empresa?', ['Ótica e lentes oftálmicas', 'Concessionária de veículos', 'Farmácia de manipulação', 'Material de construção'], 0, 'Ótica e lentes oftálmicas estão entre os segmentos informados pela empresa.'],
  ['CU02', 2, M, 'Além de ótica, a empresa atua em:', ['Relógios, joias, semijoias e presentes', 'Alimentos e bebidas', 'Combustíveis', 'Serviços bancários'], 0, 'Relógios, joias, semijoias e presentes estão entre os segmentos informados.'],
  ['CU02', 3, M, 'Qual destes itens também está entre os segmentos da empresa?', ['Utilidades domésticas e serviços técnicos', 'Planos de saúde', 'Imóveis', 'Turismo'], 0, 'Utilidades domésticas e serviços técnicos fazem parte dos segmentos informados.'],
  ['CU02', 3, VF, 'A empresa também atua no comércio eletrônico.', [], true, 'Comércio eletrônico está entre os segmentos informados pela empresa.'],
  ['CU03', 1, S, 'Um cliente pergunta há quanto tempo a empresa existe. Qual é a melhor resposta?', ['Dizer que não sabe', 'Informar que a empresa foi fundada em 1979, em Cornélio Procópio', 'Inventar uma história', 'Pedir que pesquise na internet'], 1, 'Conhecer os fatos da empresa transmite confiança ao cliente.'],
  ['CU03', 2, S, 'Um cliente pergunta por artigos de decoração na Loja 1. O que fazer?', ['Dizer que a empresa não trabalha com decoração', 'Informar que a decoração está na Loja 2 e oferecer ajuda para o cliente ser atendido lá', 'Mudar de assunto', 'Oferecer qualquer outro produto'], 1, 'Conhecer os estabelecimentos permite orientar o cliente corretamente.'],
  ['CU03', 2, S, 'Ao falar sobre a história da empresa com um cliente, qual cuidado é importante?', ['Acrescentar detalhes para deixar a história mais interessante', 'Contar apenas os fatos confirmados pela empresa', 'Falar sobre a vida pessoal dos fundadores', 'Evitar o assunto sempre'], 1, 'Somente informações confirmadas devem ser compartilhadas.'],
  ['CU03', 2, S, 'Um cliente elogia o atendimento que recebeu há anos de um dos fundadores. Como agir?', ['Ignorar o comentário', 'Agradecer, valorizar a lembrança e oferecer o mesmo cuidado no atendimento atual', 'Dizer que hoje é diferente', 'Pedir detalhes pessoais sobre os fundadores'], 1, 'Valorizar a história e manter a qualidade do atendimento fortalece a reputação.'],
  ['CU03', 3, S, 'Durante uma data de grande movimento, um colega novato está com dificuldade. Qual atitude representa bem a empresa?', ['Deixar que ele aprenda sozinho', 'Apoiá-lo sem expor o colega diante dos clientes', 'Reclamar com outros colegas', 'Assumir os clientes dele sem avisar'], 1, 'Cooperação e respeito entre colegas melhoram o atendimento e o clima da equipe.'],
  ['CU03', 3, S, 'Você percebe que uma informação institucional divulgada internamente está incorreta. O que fazer?', ['Corrigir por conta própria em público', 'Comunicar à administração para que a informação seja verificada e corrigida', 'Ignorar', 'Comentar nas redes sociais'], 1, 'Informações institucionais devem ser validadas pela administração.'],
];
