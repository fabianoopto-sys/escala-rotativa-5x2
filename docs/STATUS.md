# STATUS — Projeto Mundial

Atualizado em **06/12/2026**. Branch local: **`v2.36-plataforma`**. Nada foi enviado ao GitHub; `main` intocada (site publicado = 2.34).

## Resumo

| Frente | Situação | Testes |
|---|---|---|
| Escala 5×2 — versão **2.36** (`index.html`) | Pronta para avaliação via BETA (`BETA_Escala_5x2_v2.36.html`, não versionado) | e2e 48/48 • v236 29/29 • check_auto, check_teams, repro_dez, sizes, beta_check aprovados |
| Plataforma Mundial — **BETA 0.7.0** (`plataforma/`) | Funcional em modo demonstração (dados fictícios). Na 0.7: **Metodologia Mundial de Autoconhecimento** (autoavaliação inicial antes do Marco Zero, ICP, IAP, Meu Espelho Profissional, feedback em 8 partes, reflexões, reautoavaliação, painel de desenvolvimento sem ranking, medalha fora do IEM), matriz de rastreabilidade e relatório de auditoria. Desde antes: quatro pilares, seletor global de loja, Mundial Evolution, histórico funcional, Central de treinamentos, integração somente leitura com a escala, Agenda Inteligente, identidade do certificado e, na 0.6, **DSR × segundo dia de folga, sincronização semiautomática da escala (com confirmação), grade horária da agenda, hierarquia da Academia (9 escolas), editor de materiais com versão/aprovação, Minha Academia do funcionário e correção da rolagem lateral intermitente** | Node: 112/112 • Navegador: 195/195 (`plataforma_e2e.py`) • Auditoria de UX: 633 verificações em 12 aparelhos, 0 problemas (`plataforma_ux.py`) |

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
| 12 | Padrão visual global + auditoria automática de UX | ✅ `docs/PADRAO_VISUAL.md`, `testes/plataforma_ux.py` |
| 13 | Seletor global de estabelecimento (Consolidado / Loja 1 / Loja 2), blocos por loja, cores das lojas | ✅ aplicado a Painel, Funcionários, Férias, Alertas, Competências, Times, Avaliações, Treinamentos, Certificados, Relatórios/exportações, Comunicação, Integrações e Evolution |
| 14 | Mundial Evolution: elegibilidade, IEM normalizado, Marco Zero, pontos, níveis, medalhas, missões, temporadas, Missão Mundial, reconhecimentos, liderança, painel coletivo, configuração | ✅ parâmetros **provisórios** (ver `GAMIFICACAO.md` e `PENDENCIAS.md` 17–21) |
| 15 | BETA 0.3 — histórico funcional (linha do tempo com vigência, responsável, justificativa e correções), lotação histórica no Evolution, fechamento mensal persistente do IEM (agendador + conferência), gráficos mensal/trimestral/semestral/anual/desde o Marco Zero, evolução desde o Marco Zero, auditoria de metodologia (índice padronizado por função) | ✅ parâmetros **provisórios** (ver `GAMIFICACAO.md` §13–15) |
| 16 | BETA 0.4 — nomenclatura **Equipe** (Equipe A/B, Equipes de almoço, Equipe Loja 1/2), painel reorganizado com indicadores clicáveis e lojas lado a lado, menu com ícones/categorias/barra recolhíveis e preferências salvas, volta ao topo, férias Tabela/Cartões/Automático, certificações e treinamentos na linha do tempo, medalhas/insígnias/troféus vetoriais e próxima conquista, Missão Mundial com objetivos (A) × avanço (B) separados e Troféu da União, mapa da matriz de competências, comparativo Equipe A × B (teórico × efetivo, por faixa), **Central de treinamentos** (necessidade → resultado), passaporte com trajetória e trilhas, comparativo de liderança por pessoa, painel coletivo em tela cheia com atualização a cada 5 min, selo e lema no certificado | ✅ (ver `ESPECIFICACAO_MESTRE.md` §BETA 0.4) |
| 17 | BETA 0.5 — **integração com a escala** (importação controlada do backup JSON da 2.36, vínculo seguro por id com sugestão por nome, duplicidades, divergências e não vinculados, data/origem da última atualização, dados desatualizados/incompletos sinalizados; nunca cria funcionários), **horários de almoço** (loja, Equipe A/B, dia da semana, funcionário, vigência, calendário especial; a escala tem prioridade), **Agenda Inteligente Mundial** (diária/semanal/mensal, por loja/funcionário/responsável/tipo, cores das lojas com texto, criar/editar/reagendar/cancelar/registrar mentoria, avaliação, reavaliação, feedback e integração), **disponibilidade efetiva** (confirmada/prevista/insuficiente/conflito/revisão; nada é confirmado sem dados), **impacto na cobertura** com aprovação gerencial justificada, **formatos e durações** (micro a especialização, exceção justificada), **reavaliação adaptativa** 15/30/60/180 dias, **cobertura/concentração** com 5 estados, coletivos por proporção e criticidade, combinação de necessidades, **lembretes simulados** configuráveis sem duplicidade, **identidade do certificado** (logo, 3 signatários, imagens de assinatura, modelo e impressão — só na base local) | ✅ parâmetros **provisórios** (ver `PENDENCIAS.md` 24–33) |
| 18 | BETA 0.6 — **DSR × segundo dia de folga** (classificação só humana, com justificativa; sem dado = "folga não identificada" + revisão), **sincronização semiautomática somente leitura** (pasta monitorada ou envio; versão, atualização na fonte, período, alterações e divergências; aplicar/descartar com confirmação; situação além da regra fixa de 7 dias), **grade horária semanal** da agenda e detalhe com situação atual, ponto de integração futura com movimento comercial (sem ERP), **Academia → Escola → Trilha → Curso → Módulo → Aula → Atividade → Avaliação → Certificação** com 9 escolas, modelos editáveis, materiais existentes organizados (rascunho) preservando versões, **editor** (14 tipos, arquivos PNG/JPEG/WebP/PDF privados, versões, revisão e aprovação só do administrador), importação estruturada (JSON), **Minha Academia** filtrada por função, investigação e correção da **rolagem lateral intermitente** (ver `TESTES.md`), datas exibidas em horário local, roteiro de homologação (`ROTEIRO_HOMOLOGACAO.md`) | ✅ conteúdo pedagógico **pendente** (ver `PENDENCIAS.md` 34–41) |
| 19 | BETA 0.7 — **Metodologia Mundial de Autoconhecimento e Desenvolvimento Profissional** (`METODOLOGIA_AUTOCONHECIMENTO.md`), matriz de rastreabilidade (`MATRIZ_RASTREABILIDADE.md`), decisões técnicas, relatório de auditoria. **Não declarada 1.0 RC1** (ver `RELATORIO_AUDITORIA.md`) | ✅ instrumento, pesos e unidade **preliminares** (ver `PENDENCIAS.md` 42–47) |
| 11 | Homologação | ⏳ Depende do Fabiano: testar a BETA, aprovar conteúdo, informar pendências (ver `PENDENCIAS.md`) |

## Commits locais (não enviados)

- `d586e9e` v2.36: férias no meio da semana, tipos de ausência, avisos fiéis dos times e testes portáveis
- `ff6eadb` Plataforma: servidor local, banco, autenticação e módulos (BETA, dados fictícios)
- `bc1ee70` Plataforma: interface web, quiosque, validação, iniciador Windows, testes de navegador e documentação
- `295a73c` / `9bc3b6d` Layout da tela de férias
- `058a731` Padrão visual global e auditoria automática de UX
- `c59939b` Seletor global de estabelecimento e Mundial Evolution — BETA 0.2.0
- `40df415` Histórico funcional e evolução temporal do IEM — BETA 0.3.0
- `414c9fe` Aprimoramento visual, funcional, gerencial e motivacional — BETA 0.4.0
- `16feed9` Integração operacional e Agenda Inteligente — BETA 0.5.0
- `fda09c5` Estabilização, integração e preparação pedagógica — BETA 0.6.0
- `ff0e8d7` / `5ec8288` / `56a703d` Metodologia de Autoconhecimento — BETA 0.7.0 (servidor, interface, documentação)

## Como executar

- **Plataforma (demonstração):** dar dois cliques em `iniciar_plataforma.bat` (precisa do Node.js 22.5+). Abre `http://localhost:8080`.
  Usuários: `admin / demo-admin-2026`, `gerente1 / demo-gerente-2026`, `avaliador / demo-avaliador-2026`, `carla / demo-func-2026`.
- **Escala 2.36 (BETA):** `python ferramentas/build_beta.py index.html BETA_Escala_5x2_v2.36.html` e abrir o arquivo no Chrome.
- **Testes:** `python -X utf8 testes/rodar_todos.py` (precisa de Playwright: `pip install playwright`).

## Não implementado nesta etapa (sem dados ou decisão)

A escala segue no app próprio: a plataforma só **lê** o backup JSON (envio manual ou pasta monitorada com `--pasta-escala`); toda alteração detectada fica pendente até o administrador aplicar — não há sincronização automática nem escrita na escala. Conteúdo pedagógico real não foi criado (só estruturas e modelos). Controle de ponto só por importação de arquivo. Na demonstração, os 12 meses anteriores ao primeiro fechamento real são simulados e identificados como tais (somente para ilustrar gráficos e comparação de períodos equivalentes); fora da demonstração nada é simulado.

## Próximo passo

Fabiano homologar a BETA 0.7 (seção 3b do roteiro: Meu Espelho Profissional com `carla`, Desenvolvimento profissional com `gerente1` e `admin`), a BETA 0.6 seguindo `docs/ROTEIRO_HOMOLOGACAO.md` (Integrações › Escala: sincronização e folgas a classificar; Agenda › Grade horária; Academia Mundial; Minha Academia com o usuário carla), a BETA 0.5 (Agenda, Integrações › Escala, horários de almoço, Configurar › Certificados › Identidade, programação com formato/duração/disponibilidade/impacto), a BETA 0.4 (Painel, menu, Central de treinamentos, Equipes de almoço, Matriz de competências, Missão Mundial, passaporte, painel coletivo em tela cheia, certificado) e a BETA 0.3 (histórico funcional na ficha do funcionário, Histórico do IEM e Evolução desde o Marco Zero na tela Evolution, Fechamentos mensais em Configurar Evolution, Marco Zero no passaporte) além dos itens da BETA 0.2, validar os parâmetros provisórios do Evolution, testar as duas BETAs e responder às pendências de `PENDENCIAS.md` (principalmente: regra de semana parcial com o contador, aprovação do conteúdo, logo/assinaturas e onde hospedar).
