# Instruções para o Claude Code — Escala Rotativa 5×2

- Leia **HANDOFF.md** antes de qualquer tarefa: ele traz o estado atual, as regras de negócio e as pendências.
- Responda sempre em **português**, de forma direta.
- App de arquivo único: `index.html`. Não mude as chaves de armazenamento (`mundial_escalas_v2`, `escala_rotativa_dados_local_2_8`).
- Mantenha o layout responsivo (celular, tablet e PC).
- Use o termo **"segundo dia de folga"**.
- Em pedidos de regra de negócio, confirme o entendimento antes de alterar o código.
- **Teste antes de afirmar que funciona** (`testes/e2e_testes.py`).
- **Não faça push em `main` sem aprovação explícita do Fabiano:** `main` é o site publicado (GitHub Pages). Entregue primeiro o BETA (`ferramentas/build_beta.py`).
- A cada versão, atualize o `CHANGELOG.md` e o número da versão em `<meta name="version">`, `<title>` e no selo do cabeçalho.
