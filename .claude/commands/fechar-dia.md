---
description: Encerra o dia de trabalho - atualiza o STATUS curto, confere segurança e faz commit local (sem push)
---

Feche o dia de trabalho:

1. Veja o que mudou hoje: `git status` e `git log --oneline` do dia.
2. Atualize `docs/STATUS.md` mantendo-o **curto** (no ar • em andamento • testes • decisões pendentes • próximo passo). O que ficou concluído e não importa mais para o dia a dia vai para `docs/historico/` em uma linha.
3. Se uma versão mudou, confira se o `CHANGELOG.md` já tem a entrada.
4. Antes do commit, confira o diff: sem nomes reais de colaboradores, senhas, bancos (`*.db`), `plataforma/dados/` ou gabaritos. O repositório é público.
5. Faça commit local no ramo atual (nunca na `main`), com uma mensagem que resuma o dia.
6. Responda em até 6 linhas: o que foi feito, o que ficou pendente e qual é o próximo passo. Lembre que nada foi publicado.

**Nunca** faça push: publicar exige aprovação explícita do Fabiano.
