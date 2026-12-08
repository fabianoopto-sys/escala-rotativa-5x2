'use strict';
// Mundial Talentos — PROPOSTA 1.6 (pacote ACADEMIA_MUNDIAL_TALENTOS_1.6, 01_PREFERENCIAS.json e 03_REFLEXOES.json), transcrita sem alteração de texto.
// Instrumento DESCRITIVO de preferências de trabalho: sem soma, pontuação, ranking, tipo ou inferência de personalidade.
// Não é teste psicológico. Entra na base como RASCUNHO; só a administração aprova (depois da validação jurídica/LGPD registrada).
// Preferências não entram em ICP/IAP/IEM nem em decisões de salário, promoção, disciplina ou desligamento.
const PREFERENCIAS = {
 "versao": "1.6-proposta",
 "instrumento": "preferencias_trabalho_mundial",
 "escala": {
  "1": "Discordo totalmente",
  "2": "Discordo",
  "3": "Neutro",
  "4": "Concordo",
  "5": "Concordo totalmente"
 },
 "opcoes_adicionais": [
  "Depende da situação",
  "Prefiro não responder"
 ],
 "dimensoes": {
  "comunicacao": {
   "nome": "Comunicação",
   "dica": "Combine o canal e o formato das orientações."
  },
  "organizacao": {
   "nome": "Organização",
   "dica": "Ofereça listas, prazos e prioridades claras quando a preferência for alta."
  },
  "colaboracao": {
   "nome": "Colaboração",
   "dica": "Equilibre tarefas em dupla e individuais."
  },
  "aprendizagem": {
   "nome": "Aprendizagem",
   "dica": "Varie o formato: prática, leitura, vídeo e acompanhamento."
  },
  "adaptabilidade": {
   "nome": "Adaptabilidade",
   "dica": "Antecipe mudanças de rotina sempre que possível."
  },
  "orientacoes": {
   "nome": "Forma de receber orientações",
   "dica": "Pergunte se a pessoa prefere orientação detalhada ou autonomia com acompanhamento."
  },
  "iniciativa": {
   "nome": "Iniciativa",
   "dica": "Defina claramente o que pode ser decidido sem consulta."
  },
  "preferencias": {
   "nome": "Preferências de trabalho",
   "dica": "Considere preferências na distribuição de tarefas quando não houver prejuízo operacional."
  }
 },
 "itens": [
  {
   "id": "c1",
   "dimensao": "comunicacao",
   "texto": "Prefiro receber orientações importantes por escrito."
  },
  {
   "id": "c2",
   "dimensao": "comunicacao",
   "texto": "Prefiro conversar pessoalmente para tirar dúvidas."
  },
  {
   "id": "c3",
   "dimensao": "comunicacao",
   "texto": "Gosto de receber retorno frequente sobre o meu trabalho."
  },
  {
   "id": "o1",
   "dimensao": "organizacao",
   "texto": "Trabalho melhor com uma lista de prioridades do dia."
  },
  {
   "id": "o2",
   "dimensao": "organizacao",
   "texto": "Gosto de planejar antes de começar uma tarefa."
  },
  {
   "id": "o3",
   "dimensao": "organizacao",
   "texto": "Prefiro concluir uma tarefa antes de iniciar outra."
  },
  {
   "id": "l1",
   "dimensao": "colaboracao",
   "texto": "Prefiro realizar tarefas em dupla ou em grupo."
  },
  {
   "id": "l2",
   "dimensao": "colaboracao",
   "texto": "Gosto de ajudar colegas quando termino minhas tarefas."
  },
  {
   "id": "l3",
   "dimensao": "colaboracao",
   "texto": "Sinto-me à vontade pedindo ajuda aos colegas."
  },
  {
   "id": "a1",
   "dimensao": "aprendizagem",
   "texto": "Aprendo melhor praticando com acompanhamento."
  },
  {
   "id": "a2",
   "dimensao": "aprendizagem",
   "texto": "Aprendo bem lendo materiais com calma."
  },
  {
   "id": "a3",
   "dimensao": "aprendizagem",
   "texto": "Vídeos curtos me ajudam a aprender."
  },
  {
   "id": "d1",
   "dimensao": "adaptabilidade",
   "texto": "Lido bem com mudanças de última hora na rotina."
  },
  {
   "id": "d2",
   "dimensao": "adaptabilidade",
   "texto": "Prefiro saber com antecedência das mudanças."
  },
  {
   "id": "d3",
   "dimensao": "adaptabilidade",
   "texto": "Gosto de experimentar novas formas de trabalhar."
  },
  {
   "id": "r1",
   "dimensao": "orientacoes",
   "texto": "Prefiro orientações detalhadas, passo a passo."
  },
  {
   "id": "r2",
   "dimensao": "orientacoes",
   "texto": "Prefiro saber o objetivo e decidir como fazer."
  },
  {
   "id": "r3",
   "dimensao": "orientacoes",
   "texto": "Gosto que me corrijam na hora, de forma reservada."
  },
  {
   "id": "i1",
   "dimensao": "iniciativa",
   "texto": "Costumo propor melhorias sem que me peçam."
  },
  {
   "id": "i2",
   "dimensao": "iniciativa",
   "texto": "Prefiro confirmar antes de tomar decisões fora da rotina."
  },
  {
   "id": "i3",
   "dimensao": "iniciativa",
   "texto": "Sinto-me confortável assumindo novas responsabilidades."
  },
  {
   "id": "p1",
   "dimensao": "preferencias",
   "texto": "Prefiro atividades de atendimento direto ao cliente."
  },
  {
   "id": "p2",
   "dimensao": "preferencias",
   "texto": "Prefiro atividades internas e de organização."
  },
  {
   "id": "p3",
   "dimensao": "preferencias",
   "texto": "Gosto de atividades técnicas e detalhadas."
  }
 ],
 "interpretacao": "Descritiva por item, sem soma, ranking, tipo ou inferência de personalidade. Preferências não limitam oportunidades."
};
const REFLEXOES = [
 {
  "id": "T01",
  "pergunta": "Qual atividade recente você realizou com satisfação?",
  "apoio": "Descreva a tarefa e o que ajudou a realizá-la.",
  "opcional": true
 },
 {
  "id": "T02",
  "pergunta": "Que habilidade você gostaria de praticar mais?",
  "apoio": "Escolha uma oportunidade concreta.",
  "opcional": true
 },
 {
  "id": "T03",
  "pergunta": "Que conquista profissional recente você reconhece?",
  "apoio": "Registre uma evidência sem nomes de clientes.",
  "opcional": true
 },
 {
  "id": "T04",
  "pergunta": "Que recurso facilitaria seu próximo aprendizado?",
  "apoio": "Ex.: demonstração, checklist, tempo de prática.",
  "opcional": true
 },
 {
  "id": "T05",
  "pergunta": "Qual orientação gostaria de combinar com a liderança?",
  "apoio": "Compartilhe apenas o que desejar.",
  "opcional": true
 },
 {
  "id": "T06",
  "pergunta": "Que barreira no processo de trabalho pode ser reduzida?",
  "apoio": "Descreva a condição de trabalho, não informações de saúde.",
  "opcional": true
 },
 {
  "id": "T07",
  "pergunta": "Qual contribuição gostaria de oferecer à equipe?",
  "apoio": "Escolha livremente, sem compromisso de mudança de função.",
  "opcional": true
 },
 {
  "id": "T08",
  "pergunta": "Qual objetivo deseja experimentar nos próximos 30 dias?",
  "apoio": "Defina uma ação observável e apoio necessário.",
  "opcional": true
 }
];
module.exports = { PREFERENCIAS, REFLEXOES };
