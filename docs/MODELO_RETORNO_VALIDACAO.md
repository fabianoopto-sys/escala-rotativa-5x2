# Modelo de retorno da validação

Para quem testa a Escala ou a Plataforma. Um retorno claro vira correção certa na primeira tentativa.

## Texto para enviar a quem testa (WhatsApp)

```
Quando encontrar algo, me mande assim (pode ser por áudio também):

📍 TELA: onde você estava (ex.: Minha Jornada, prova, login)
👆 O QUE FEZ: o que você tocou ou digitou
🤔 O QUE ESPERAVA: o que achou que ia acontecer
❌ O QUE ACONTECEU: o que apareceu de fato
📱 APARELHO: celular ou computador (e qual navegador, se souber)
📸 PRINT: se puder, mande um print da tela

Pode ser também uma SUGESTÃO ("seria bom se...") ou uma DÚVIDA ("não entendi...").
```

## Como o retorno é tratado

Cada retorno recebe uma classificação e uma prioridade:

| Tipo | O que é | Prioridade |
|---|---|---|
| **Defeito** | Algo não funciona como deveria | Alta, se impede o uso; média, se tem contorno |
| **Confusão** | Funciona, mas a pessoa não entendeu | Média: ajustar texto, ordem ou ajuda na tela |
| **Sugestão** | Algo novo ou diferente | Vai para avaliação do Fabiano (não entra direto) |
| **Dúvida** | Pergunta de uso | Responder; se repetir, vira ajuste de texto |

## Regras

- Retornos com nomes ou dados pessoais **não entram no repositório**: registre só a tela, o tipo e o resumo.
- Pedido que mexe em regra de negócio é confirmado com o Fabiano antes de qualquer mudança.
- Correção só é dada como feita depois de testada (`/testar`).
