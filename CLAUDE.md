# Instruções para o Claude Code — Projeto Mundial (Escala 5×2 + Plataforma)

- Leia **docs/STATUS.md** antes de qualquer tarefa (estado atual e pendências; documento curto). Leia **HANDOFF.md** só quando a tarefa for da Escala (regras e forma de trabalhar). Histórico antigo: `docs/historico/` (só quando for preciso).
- Responda sempre em **português**, de forma direta.
- **Escala:** arquivo único `index.html`. Não mude as chaves de armazenamento (`mundial_escalas_v2`, `escala_rotativa_dados_local_2_8`).
- **Plataforma:** `plataforma/` (Node ≥ 22.5, sem dependências). Banco em `plataforma/dados/` — nunca versionar dados reais.
- Mantenha o layout responsivo (celular, tablet e PC).
- Use o termo **"segundo dia de folga"**.
- Em pedidos de regra de negócio, confirme o entendimento antes de alterar o código.
- **Teste antes de afirmar que funciona.** Durante o trabalho, use a bateria rápida da área (`python -X utf8 testes/rodar_todos.py --so escala|plataforma|node`); antes de entregar, a completa (`python -X utf8 testes/rodar_todos.py`).
- **Não faça push em `main` sem aprovação explícita do Fabiano:** `main` é o site publicado (GitHub Pages). Entregue primeiro o BETA (`ferramentas/build_beta.py`).
- A cada versão da escala, atualize o `CHANGELOG.md` e o número da versão em `<meta name="version">`, `<title>` e no selo do cabeçalho.
- Repositório público: sem dados pessoais, credenciais, assinaturas ou gabaritos confidenciais. Nada inventado (história, valores, nomes, endpoints).

## Documentos (`docs/`)

`STATUS.md` (atualizar a cada etapa, mantendo-o curto: o que passou vai para `historico/`) • `ESPECIFICACAO_MESTRE.md` • `ARQUITETURA.md` • `REGRAS_DE_NEGOCIO.md` • `PENDENCIAS.md` • `TESTES.md` • `SEGURANCA_LGPD.md` • `ROADMAP.md` • `PADRAO_VISUAL.md` (componentes e auditoria de UX) • `GAMIFICACAO.md` (Mundial Evolution: IEM, fórmulas, denominadores, elegibilidade, lotação histórica, fechamento mensal e auditoria de metodologia)

- **Plataforma:** quatro pilares integrados — Mundial Gestão, Academia, Intelligence e Evolution. Seletor global de loja (`X-Estabelecimento`), validado no servidor. Cores de loja nunca substituem as cores de alerta. Use "Equipe A/B" e "Equipe Loja 1/2" (nunca "Time" na interface). Treinamentos nunca são concluídos automaticamente.
- Lema aprovado (texto exato): **MISSÃO MUNDIAL — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”**.

## Comandos do projeto (`.claude/commands/`)

`/testar <área>` (bateria rápida) • `/entrega-beta` (nova versão da Escala até o BETA) • `/fechar-dia` (atualiza STATUS e faz commit local, sem push) • `/retorno <mensagens>` (organiza o retorno de quem testou; modelo em `docs/MODELO_RETORNO_VALIDACAO.md`)
