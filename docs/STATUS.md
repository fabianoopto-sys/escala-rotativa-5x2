# STATUS — Projeto Mundial

Atualizado em **15/12/2026**. Documento curto: só o estado atual e o próximo passo.
Histórico completo (fases 1–29, commits, RC1): `docs/historico/STATUS_ATE_2026-12-14.md`.
Regras e forma de trabalhar da Escala: `HANDOFF.md`.

## No ar

| O quê | Onde | Versão |
|---|---|---|
| Escala 5×2 | GitHub Pages, publicado da `main` | **2.36** |
| Plataforma Mundial (Gestão, Academia, Intelligence, Evolution) | Código na `main` (Academia 2.4, publicado em 12/12/2026 com autorização do Fabiano). **Não instalada nas lojas.** | `1.1.0-dev.academia24`, esquema 16 |

## Em andamento (ramos locais, sem push)

| Ramo | Conteúdo | Situação |
|---|---|---|
| `academia-2.5-primeiro-uso` | Tela "Comece por aqui" por perfil, `GUIA_PRIMEIRO_USO.md`, modo de validação livre (só demonstração, `--validacao-livre`) | Em validação externa por 4 colaboradores das duas lojas, em base de demonstração protegida, no servidor da Locaweb |
| `kaizen/escala-2.37` (worktree `wt-kaizen-escala`, a partir da `main` 2.36 + especificação `1a7b959`) | **Escala 2.37:** Equipe 1/2, horários por dia e período especial (almoço e jantar por equipe, nada pré-preenchido), calculadora de jornada (dia/semana/mês) e alertas vermelho/amarelo/verde. BETA `BETA_Escala_5x2_v2.37.html` | Testes aprovados (Escala e2e 48, v236 29, v237 33, homologação 17, beta_check; Node 235/235; e2e da plataforma 220/0). Roteiro: `docs/HOMOLOGACAO_ESCALA_2.37.md`. Aguardando homologação do Fabiano. Sem merge e sem publicação |
| `produtividade-dev` (a partir da 2.5) | STATUS curto, HANDOFF só da Escala, bateria rápida (`--so`), comandos `/testar`, `/entrega-beta`, `/fechar-dia`, `/retorno`, modelo de retorno da validação, testes sem datas vencidas | Aguardando revisão do Fabiano |

Ramos preservados (não apagar): `v2.36-plataforma` (RC1 congelada) e `academia-1.3` … `academia-2.4`.

## Testes (última bateria completa)

Node 238/238 • e2e da plataforma 224/224 • UX 693/0 • Chrome, Edge e Safari/WebKit aprovados • Escala: e2e, v236, check_*, repro_dez, sizes e beta_check aprovados. Detalhes: `TESTES.md`.

## Como executar

- **Testes rápidos:** `python -X utf8 testes/rodar_todos.py --so escala | plataforma | node`
- **Bateria completa (antes de entregar):** `python -X utf8 testes/rodar_todos.py [--navegadores]`
- **Demonstração:** `iniciar_plataforma.bat` ou `cd plataforma && node servidor.js --demo --porta 8080`
- **BETA da Escala:** `python -I -X utf8 ferramentas/build_beta.py index.html BETA_Escala_5x2_vX.YY.html`

## Decisões pendentes (do Fabiano)

1. **Hospedagem:** VPS Linux contratada na Locaweb (14/12/2026). A validação da 2.5 já roda nela, com HTTPS e endereço fixo provisório, serviço que volta sozinho e cópia diária do banco. Pendente: domínio próprio e decisão sobre a instalação real (dados reais só depois dos cuidados de LGPD).
2. **Academia:** sobrenomes da equipe (RH) antes de criar os acessos; cargos dos dois signatários do certificado.
3. **Homologação RC1:** `ROTEIRO_HOMOLOGACAO.md`, `PENDENCIAS_CONSOLIDADAS_RC1.md`, `DECISOES_ADMINISTRATIVAS_RC1.md`.
4. **Próxima etapa sugerida:** transformar a Escala e a Academia em app instalável (PWA). Registrado em `ROADMAP.md`.

## Próximo passo

0. **Coordenação da Escala com o Muse desde 15/12/2026** (passagem em `docs/PASSAGEM_COORDENACAO_2026-12-15.md`). **Escala 2.37:** Fabiano testa o BETA; com aprovação explícita, publicar na `main`. Pendências: pares de vendedores que não folgam juntos, horas realizadas (ponto), exportação dos horários e validação jurídica (CCT/acordo de compensação).
1. Recolher o retorno da validação externa da 2.5 e corrigir o que surgir.
2. Registrar um domínio próprio e apontá-lo para o servidor.
3. Publicar a 2.5 na `main` **somente com aprovação explícita do Fabiano**.
