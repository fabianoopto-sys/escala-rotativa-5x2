---
description: Organiza o retorno de quem testou (mensagens coladas) em defeitos, confusões, sugestões e dúvidas, com plano de correção
argument-hint: <cole aqui as mensagens recebidas>
---

Organize o retorno da validação abaixo, seguindo `docs/MODELO_RETORNO_VALIDACAO.md`:

$ARGUMENTS

1. Separe cada ponto em **Defeito**, **Confusão**, **Sugestão** ou **Dúvida**, com prioridade e a tela envolvida.
2. Para cada defeito, tente reproduzir antes de concluir: numa cópia da base ou nos testes, nunca no servidor da validação. Diga "reproduzido" ou "não reproduzido".
3. Mostre ao Fabiano uma tabela curta (tipo • tela • resumo • prioridade • proposta) e peça a decisão sobre as **sugestões** e sobre qualquer mudança de **regra de negócio** antes de alterar o código.
4. Não grave nomes nem dados pessoais de quem testou no repositório: só tela, tipo e resumo.
5. Depois da aprovação, corrija, rode `/testar` da área e só então diga que está resolvido.
