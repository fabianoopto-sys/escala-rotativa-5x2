---
description: Fecha uma nova versão da Escala 5x2 até o BETA para o Fabiano testar (sem push)
argument-hint: <nova versão, ex. 2.37>
---

Prepare a entrega da **Escala 5×2 versão $ARGUMENTS** (leia `HANDOFF.md` §4 antes). Siga na ordem e pare se algo falhar:

1. Confirme que as mudanças da versão estão no `index.html` e que `git status` não tem arquivos estranhos.
2. Atualize a versão nos 3 lugares do `index.html`: `<meta name="version">`, `<title>` e o selo do cabeçalho.
3. Acrescente a entrada da versão no topo do `CHANGELOG.md`, em português simples (o que muda para quem usa).
4. Gere o BETA: `python -I -X utf8 ferramentas/build_beta.py index.html BETA_Escala_5x2_v$ARGUMENTS.html`.
5. Rode a bateria completa: `python -X utf8 testes/rodar_todos.py`. Só continue com tudo aprovado.
6. Atualize a linha da Escala em `docs/STATUS.md` (curto).
7. Faça commit local no ramo atual (nunca na `main`) com a mensagem "Escala $ARGUMENTS — <resumo>".
8. Responda ao Fabiano: caminho completo do arquivo BETA, o que testar (3 a 6 itens) e o lembrete de que o BETA usa armazenamento separado e deve ser aberto no Chrome.

**Nunca** faça push nem merge na `main`: publicar exige aprovação explícita do Fabiano. Não mude as chaves de armazenamento.
