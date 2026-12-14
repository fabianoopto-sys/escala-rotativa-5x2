---
description: Roda a bateria rápida de testes de uma área (escala, plataforma ou node) e resume o resultado
argument-hint: escala | plataforma | node | completa
---

Rode os testes da área: **$ARGUMENTS** (se vazio, escolha pela área dos arquivos alterados em `git status`; na dúvida, `plataforma`).

1. Se a área for `escala` e não houver `BETA_*.html` na raiz, gere antes: `python -I -X utf8 ferramentas/build_beta.py index.html BETA_Escala_5x2_v<versão do index.html>.html`.
2. Execute, em segundo plano se demorar:
   - `escala` | `plataforma` | `node` → `python -X utf8 testes/rodar_todos.py --so <área>`
   - `completa` → `python -X utf8 testes/rodar_todos.py`
3. Responda em português, em no máximo 5 linhas: aprovado ou não, contagens (pass/fail) e, se falhou, o nome de cada teste com a causa provável em uma frase.
4. Se falhar, investigue a causa antes de mexer no código. Teste que depende da data de hoje é defeito do teste, não da regra: corrija o teste.
5. Não altere regras de negócio para fazer um teste passar.
