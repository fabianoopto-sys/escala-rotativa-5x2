'use strict';
// Questões PRELIMINARES de compreensão da unidade "Autoconhecimento e desenvolvimento contínuo" (RASCUNHO).
// Servem a exercícios de estudo. Não têm competência técnica associada, portanto NUNCA entram em provas diagnósticas,
// no ICP, no IAP ou no IEM: a autopercepção não é nota técnica (Metodologia de Autoconhecimento).
// Formato igual ao de questoes_atendimento.js (c = null).
const M = 'multipla', S = 'situacional', VF = 'vf';
const REF = 'Unidade Autoconhecimento e desenvolvimento contínuo (preliminar)';
module.exports = [
  { c: null, d: 1, t: M, e: 'Qual é a finalidade da autoavaliação antes do Marco Zero?', a: ['Definir a nota técnica inicial de cada competência', 'Registrar a própria percepção para comparar com as evidências', 'Classificar a equipe pelo nível de confiança declarado', 'Substituir a avaliação prática quando faltar tempo'], g: 1, ref: REF,
    j: 'A autoavaliação registra a percepção; ela é comparada com evidências, sem virar nota técnica.', obj: 'Compreender a finalidade da autoavaliação.', inc: ['A autopercepção não é nota técnica.', null, 'Não existe classificação pela autopercepção.', 'Não substitui nenhuma avaliação.'] },
  { c: null, d: 1, t: VF, e: 'Uma diferença entre a autopercepção e a competência demonstrada é um ponto de partida para o desenvolvimento, não uma punição.', g: true, ref: REF,
    j: 'A diferença orienta o plano de desenvolvimento; não gera penalidade.', obj: 'Interpretar a diferença de percepção.', inc: 'Falso estaria errado: o IAP não é usado para punição, remuneração ou promoção.' },
  { c: null, d: 2, t: S, e: 'Seu resultado mostra que você se avaliou abaixo do que demonstrou em recepção. Qual atitude é coerente?', a: ['Ignorar o resultado, pois a percepção é pessoal', 'Reconhecer a fortaleza e usá-la com mais segurança', 'Pedir que a avaliação prática seja refeita', 'Reduzir a autoavaliação nas próximas vezes'], g: 1, ref: REF,
    j: 'Fortalezas subestimadas devem ser reconhecidas e aproveitadas.', obj: 'Agir diante de uma fortaleza subestimada.', inc: ['Perde a chance de aprendizado.', null, 'A diferença não indica erro da avaliação.', 'A autoavaliação deve ser sincera, não estratégica.'] },
  { c: null, d: 2, t: M, e: 'Ao receber um feedback, qual postura favorece o desenvolvimento?', a: ['Ouvir, pedir exemplos e registrar uma reflexão', 'Explicar os motivos de cada ponto citado', 'Comparar o próprio resultado com o dos colegas', 'Aceitar sem comentar para encerrar a conversa'], g: 0, ref: REF,
    j: 'Ouvir, buscar exemplos e refletir transforma o feedback em ação.', obj: 'Receber feedback de forma produtiva.', inc: [null, 'Justificar antes de compreender limita o aprendizado.', 'Comparações não ajudam no plano individual.', 'Sem diálogo, o feedback não vira ação.'] },
  { c: null, d: 3, t: S, e: 'Faltam evidências suficientes para comparar sua percepção em uma competência. O que isso significa?', a: ['Que a competência foi avaliada como insuficiente', 'Que a comparação fica pendente até haver novas evidências', 'Que vale apenas a autoavaliação naquela competência', 'Que a competência deixa de fazer parte do plano'], g: 1, ref: REF,
    j: 'Sem evidências suficientes, não há conclusão: a comparação aguarda novos dados.', obj: 'Compreender o tratamento de informação insuficiente.', inc: ['Falta de dado não é nota baixa.', null, 'A autopercepção sozinha não conclui nada.', 'A competência continua no plano.'] },
  { c: null, d: 3, t: M, e: 'Qual exemplo descreve uma boa reflexão após um feedback?', a: ['"Vou cumprimentar cada cliente nos primeiros segundos, mesmo ocupado."', '"Preciso melhorar meu atendimento de forma geral."', '"Acho que fui avaliado num dia de muito movimento."', '"Vou me esforçar mais a partir de agora."'], g: 0, ref: REF,
    j: 'Uma reflexão útil descreve um comportamento observável e concreto.', obj: 'Reconhecer uma reflexão acionável.', inc: [null, 'Genérica demais para orientar uma ação.', 'Justificativa, não reflexão.', 'Intenção sem comportamento definido.'] },
];
