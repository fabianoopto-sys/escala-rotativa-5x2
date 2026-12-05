# STATUS — Projeto Mundial

Atualizado em **05/12/2026**. Branch local: **`v2.36-plataforma`**. Nada foi enviado ao GitHub; `main` intocada (site publicado = 2.34).

## Resumo

| Frente | Situação | Testes |
|---|---|---|
| Escala 5×2 — versão **2.36** (`index.html`) | Pronta para avaliação via BETA (`BETA_Escala_5x2_v2.36.html`, não versionado) | e2e 48/48 • v236 29/29 • check_auto, check_teams, repro_dez, sizes, beta_check aprovados |
| Plataforma Mundial — **BETA 0.1.0** (`plataforma/`) | Funcional em modo demonstração (dados fictícios) | Node: 20/20 (9 unitários de férias + 11 de integração HTTP) • Navegador: 60/60 (`testes/plataforma_e2e.py`) |

## Fases do pedido

| # | Fase | Situação |
|---|---|---|
| 1 | Correções 2.35 → BETA 2.36 | ✅ Concluída (commit `d586e9e`) |
| 2 | Arquitetura, banco privado, autenticação, cadastro central | ✅ Servidor Node sem dependências, SQLite com migrações, sessões seguras, papéis e escopo por loja |
| 3 | Férias e ausências (CLT), competências | ✅ Regras arts. 130–145, alertas 180/120/90/60/30/vencido, simulação de impacto, importação Excel/CSV, matriz de competências |
| 4 | Academia | ✅ Estrutura, 8 módulos, manual por etapa do método, checklist observável, questionário de estilos (sem diagnóstico), **100 questões em rascunho** (80 atendimento + 20 cultura) |
| 5 | Avaliações | ✅ Quiosque com código de 8 dígitos, autoavaliação, prova sem gabarito no navegador, correção automática, correção humana, avaliação prática/gerência |
| 6 | Aprendizagem adaptativa | ✅ Plano por necessidade, reavaliação, agendamento dentro da jornada (evita almoço/folgas/férias), passaporte, treinamentos coletivos sugeridos |
| 7 | Inteligência gerencial | ✅ Matriz individual/coletiva, autonomia, dependência de especialista, cobertura no almoço, carreira Júnior/Pleno/Sênior (pesos 30/30/20/10/10, só sugestão), sugestão de times |
| 8 | Certificados | ✅ AM-AAAA-NNNNNN atômico, PDF A4 paisagem marfim/dourado, QR, validação pública mínima, livro de registro, 2ª via, cancelamento justificado |
| 9 | Comunicação | ✅ Central de alertas (4 cores), fila com janela de horário e retentativas, simulador de WhatsApp (envio real bloqueado) |
| 10 | Integrações Easydots/ERP | ✅ Adaptadores por arquivo; APIs **aguardando documentação** (nada inventado) |
| 11 | Homologação | ⏳ Depende do Fabiano: testar a BETA, aprovar conteúdo, informar pendências (ver `PENDENCIAS.md`) |

## Commits locais (não enviados)

- `d586e9e` v2.36: férias no meio da semana, tipos de ausência, avisos fiéis dos times e testes portáveis
- `ff6eadb` Plataforma: servidor local, banco, autenticação e módulos (BETA, dados fictícios)
- (este pacote) Plataforma: interface web, quiosque, validação, iniciador Windows, testes de navegador e documentação

## Como executar

- **Plataforma (demonstração):** dar dois cliques em `iniciar_plataforma.bat` (precisa do Node.js 22.5+). Abre `http://localhost:8080`.
  Usuários: `admin / demo-admin-2026`, `gerente1 / demo-gerente-2026`, `avaliador / demo-avaliador-2026`, `carla / demo-func-2026`.
- **Escala 2.36 (BETA):** `python ferramentas/build_beta.py index.html BETA_Escala_5x2_v2.36.html` e abrir o arquivo no Chrome.
- **Testes:** `python -X utf8 testes/rodar_todos.py` (precisa de Playwright: `pip install playwright`).

## Próximo passo

Fabiano testar as duas BETAs e responder às pendências de `PENDENCIAS.md` (principalmente: regra de semana parcial com o contador, aprovação do conteúdo, logo/assinaturas e onde hospedar).
