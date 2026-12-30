# STATUS — Projeto Mundial

Atualizado em **12/12/2026**. Branches locais: **`v2.36-plataforma`** (RC1 congelada), **`academia-1.3-fundamentos`** (Academia 1.3, Fases 0–2 e preparação da Fase 3, a partir de `cd062fa`) e **`academia-2.1-homologacao-integrada`** (Academia 2.1, a partir de `37c747a`) e **`academia-2.2-excelencia-pedagogica`** (Academia 2.2, a partir de `faf2881`) e **`academia-2.3-pronta-para-implantacao`** (Academia 2.3, a partir de `f381629`) e **`academia-2.4-acompanhamento-individual`** (Academia 2.4, a partir de `ed3682c`). **Publicado em 12/12/2026, com autorização do Fabiano:** a Academia 2.4 foi juntada na `main` (avanço direto) e enviada ao GitHub. O site da Escala passou para a **2.36**. A plataforma ainda não está instalada nas lojas: siga `IMPLANTACAO_ACADEMIA.md`.

> **30/12/2026 — Escala 2.70 (no ar):** 🌴 Feriado + DSR (folga rotativa no feriado) na tela, no impresso, nas listas e no calendário individual; células iguais; impressão com um mês por folha A4, sem cortes nem folha em branco, em períodos de vários meses. Base: 2.69 (quadro alfabético) e 2.68 (Loja 1 e Loja 2). Testes: v270 18/18 + testes relacionados. Recuperação: tag `escala-2.69`. Próximo: backup automático, histórico e sincronização na VPS da Locaweb (etapa conjunta).
> **29/12/2026 — Escala 2.67:** Imprimir e exportar reorganizada (mês completo × período personalizado; calendário, lista ou ambos), calendário impresso com 🌴 e um nome por linha em A4, e nome de exibição opcional (calendário) × nome completo (cadastro, lista e CSV). Testes: v267 30/30 + regressão da impressão. Recuperação: tag `escala-2.66`. Ciclo encerrado; aguardando uso prático e validação da gerência da loja.
> **29/12/2026 — Escala 2.66:** jornada contratual livre em horas e minutos; contratual × calculada × referência da CCT; cores Ótica Mundial 60-30-10 com contraste conferido. Testes: v266 20/20 + regressão afetada. Recuperação: tag `escala-2.65`. Próxima prioridade após a validação: backup automático na VPS. Só se reabre a Escala antes disso se houver problema que prejudique a operação.
> **29/12/2026 — Escala 2.65:** uma única conta de jornada semanal (sábado longo e curto, setor e horário próprio) no cadastro, no quadro e na conferência; horários gerais definitivos pré-preenchidos (42h00 nas duas semanas); botão "Copiar para Seg–Sex"; quadro de totais legível. Testes: v265 21/21 + bateria completa. Recuperação: tag `escala-2.64`.
> **29/12/2026 — Escala 2.64 (correções do uso real da 2.63):** horário editável no próprio cadastro (mesmos dados da aba Horários), Editar ao lado do nome no quadro, nomes legíveis no painel de setores. Testes: v264 16/16 + regressão do que mudou. Recuperação: tag `escala-2.63`.
>
> **29/12/2026 — Escala 2.63 PUBLICADA (autorizada pelo Fabiano):**
> - Abas na ordem Equipe e setores → Horários e regras → Escala e conferência; o app abre na Equipe.
> - Cargos com inclusão e renomeação.
> - Importação completa (cargos, pessoas, setores e duplas definitivas) com confirmação antes de substituir a escala já salva, e desfazer.
> - Testes: v263 24/24, v262 69/69, v261 50/50, e2e 48/48; migração conferida em cópia privada dos dados reais.
> - Ponto de recuperação: tag `escala-2.62`.
>
> **29/12/2026 — Escala 2.62 PUBLICADA (autorizada pelo Fabiano; validação prática pelo financeiro):** calendário único da Loja 1 com setores e regras de folga por setor a partir de 04/01/2027:
> - Balcão e Caixa em fila de 5 equipes; Ótica seg/ter e Relojoaria seg/qui alternando; Ourivesaria sáb+dom; Financeiro manual.
> - Ajuste pontual ou permanente das equipes e duplas.
> - Importação da configuração por arquivo privado (fora do Git), com casamento de nomes, backup obrigatório e desfazer.
> - Filtros no calendário, impressão por setor, coluna Setor no CSV e lembrete de backup.
> - Testes: `v262_testes.py` 69/69; `v261_testes.py` 50/50; e2e 48/48. Migração conferida numa cópia privada do backup real.
> - Ponto de recuperação: tag `escala-2.60`. Próxima etapa: backup automático na VPS da Locaweb, depois da validação prática.
>
> **21/12/2026 — Escala 2.61 (BETA para homologação):** Kaizen pedido pelo financeiro:
> - Natal sem expediente (causa raiz: opção antiga que abria todos os feriados nacionais + `keepOpen`), divergências com botão de correção.
> - Três abas (Escala, Equipe, Horários) + ⚙ Configurações; impressão única por mês ou período.
> - Ajustar folgas só na semana ou nos próximos rodízios (grupos).
> - Conferência sem o falso positivo da janela da CCT, 🔴/🟡 separados e agrupados, divulgação ≠ salvamento.
> - Testes: `v261_testes.py` 44/44. Ponto de recuperação: commit `4caffe6` (2.60).
>
> **19/12/2026 — Escala 2.60:** calendário oficial da CCT (nov/2026–out/2027) e horário especial adotado pela Mundial:
> - Período especial pré-configurado só onde não há escala salva.
> - Feriado + DSR; compensação na folga com alerta ao financeiro.
> - Pontos facultativos separados dos feriados.
>
> **19/12/2026 — Escala 2.59:** datas da CCT (pedido do financeiro):
> - Natal identificado como feriado nacional em todas as telas e relatórios.
> - 26/12/2026 e 08/02/2027 como compensação de horas (sem expediente).
> - Feriados municipais (02/01, 09/02, 15/02 e 27/05/2027) aplicados automaticamente.
> - Feriado, DSR, folga rotativa e compensação diferenciados em telas, impressão, CSV e relatório de horas.
> - Escalas salvas preservadas: só a célula da própria data muda, com cópia de segurança.
>
> **18/12/2026 — Escala 2.58:** adequação à CCT 2026/2027 (Cornélio Procópio):
> - 42 h e 9h15 diárias, lanche de 15 min pago, janela de horários e intervalos da CCT.
> - Calendário da cl. 28-A aplicado sem refazer escalas salvas.
> - Alertas 🔴/🟡 sem bloqueio e sugestões para fechar 42 h.
>
> **17/12/2026 — Escala 2.57:** correção da impressão — dias sem escala dentro do período (ex.: 07 a 12/12) com célula padrão e "Sem escala"; "Sem folguistas" e "Loja fechada" padronizados.
>
> **17/12/2026 — Escala 2.56:** simplificação — imprimir/CSV só em Conferir e imprimir, backup num lugar só, horários só na aba Horários (gerais, especiais e exceções individuais), experiência como critério flexível, impressão enxuta (calendário só com folgas; lista individual compacta). Pendentes: alteração individual por data, CCT, marcar 26/12 como compensação, sobrenomes no cadastro.
>
> **16/12/2026 — Escala 2.55:** destaque da aba/etapa acompanha a tela aberta; almoço e jantar com a mesma regra (vazio/zerado = sem intervalo; um campo = incompleto; falta de intervalo só como alerta da lei).
>
> **16/12/2026 — Escala 2.54:** horários centralizados ("Utilizar os horários gerais do estabelecimento"), jantar facultativo, Gerente/Sub nunca no mesmo grupo padrão (fim da concentração na segunda), ajuste manual no calendário (transferir/trocar/desfazer). Pendente: alteração individual por data (prioridade 1 da especificação) não foi criada; a CCT continua pendente.
>
> **16/12/2026 — Escala 2.53:** impressão do calendário com nome e sobrenome, "Loja fechada — descanso semanal de todos" no domingo e dias fora do período em branco.
>
> **16/12/2026 — Escala 2.52 (publicada):** datas selecionadas valem em todas as telas (antes e depois sem marcação, inclusive na tabela da semana); jantar em branco ou depois da saída não impede salvar.
>
> **16/12/2026 — Escala 2.51:** fila do rodízio (dia sem folga empurra o grupo e os seguintes para frente; com feriado, ele vira o descanso; sem feriado, aperta na semana).
>
> **16/12/2026 — Escala 2.50 (publicada):** período selecionado respeitado em calendário, calculadora, ajustes, impressão e CSV; histórico preservado e consultável; dias sem folga espalham quem sai do rodízio.
> **16/12/2026 — Escala 2.49:** correção — gerar de novo por cima de semana antiga respeita a data inicial (13/12 não volta a mostrar 07/12).
> **16/12/2026 — Escala 2.48:** nível Sênior/Júnior/Treinamento (só na tela) e 👥 Grupos de folga (organizar automaticamente ou mover à mão). Bateria completa: Escala toda verde; Plataforma com as 2 falhas antigas de datas vencidas (corrigidas no produtividade-dev).
> **16/12/2026 — Escala 2.47:** total da semana por equipe na aba Horários (sábado longo/curto), com 💡 de quanto ajustar.
> **16/12/2026 — Escala 2.46:** escala a partir da data escolhida (início no domingo 13/12 = 1º descanso semanal); dias fora do período não aparecem nem contam.
> **16/12/2026 — Escala 2.45 (no ar):** 💡 sugestões com as contas na calculadora, folgas duplas por pessoa e autorização de folga junta na mesma equipe (sem mudar o rodízio). Pendências: CCT homologada (regras e sugestões), hospedagem própria (PENDENCIAS).
> **15/12/2026 (noite) — Escala 2.44:** rodízio fixo do segundo dia de folga (seg→sex, sábado sem folga); férias não mexem na ordem; feriado no dia do rodízio = folga. Próximo (2.45): botão de autorização de folga junta (experientes, mesma equipe), 💡 sugestões acima de 42 h, indicador de folga dupla.
> **15/12/2026 (noite) — Escala 2.43:** Natal/datas comemorativas — dia "Fechado para compensar horas" no calendário e saldo de horas do período especial (aba Horários). Padrões a confirmar com o uso: fechamento = jornada normal do dia (8h24).
> **15/12/2026 (noite) — Escala 2.42:** correção — cadastro de funcionários novos voltou a salvar (diferença da jornada vira aviso, não bloqueio).
> **15/12/2026 (noite) — Escala 2.41:** 1º e 2º sábados do mês longos, demais curtos (movimento do pagamento); horários em branco até a CCT.
>
> **15/12/2026 (noite) — Escala 2.40:** sábado com horário diferente (equipes pela aba Horários; demais pelo cadastro). CCT ainda pendente.
>
> **15/12/2026 (noite) — Escala 2.39 publicada:** horários (equipe, entrada, saída, almoço, jantar, horas) na impressão e no CSV.
>
> **15/12/2026 (noite) — Escala 2.38 publicada** (2.37.1: almoço preenchido à mão, jornada só 42 h ou 40 h; 2.38: passo a passo, horário em um lugar só, avançado recolhido, abas curtas). Coordenação direto com o Fabiano.
>
> **15/12/2026 — Escala 2.37 publicada na `main`** (autorização do Fabiano): Equipe 1/2, horários por dia e período especial (almoço e jantar por equipe, preenchidos pelo administrador), calculadora de jornada e alertas vermelho/amarelo/verde. Homologação em uso real nas lojas. Ponto de recuperação: tag `escala-2.36` (`2bc84fc`). Pendência jurídica: CCT ainda não assinada. Detalhes: `CHANGELOG.md` e `docs/HOMOLOGACAO_ESCALA_2.37.md`; coordenação e pendências no ramo `kaizen/escala-2.37` (`docs/PASSAGEM_COORDENACAO_2026-12-15.md`).

## Resumo

| Frente | Situação | Testes |
|---|---|---|
| Escala 5×2 — versão **2.36** (`index.html`) | Pronta para avaliação via BETA (`BETA_Escala_5x2_v2.36.html`, não versionado) | e2e 48/48 • v236 29/29 • check_auto, check_teams, repro_dez, sizes, beta_check aprovados |
| Plataforma Mundial — **1.0 RC1** (`1.0.0-rc1`, `plataforma/`) | **Versão candidata para homologação. Não autoriza a produção.** Funciona em modo demonstração, com dados fictícios. Ciclo RC1: auditorias A1 (escala, cadastro, histórico, férias), A2 (5 navegadores) e A3 (revisão independente em 5 rodadas, sem achado Crítico ou Alto em aberto); banco de questões reescrito e versionado; procedimento da chave do backup; lançadores robustos; carga com escritas concorrentes; investigação do Windows Server 2016; roteiro único A–G. Inclui tudo da BETA 0.8 (jornada padrão, backup cifrado, implantação, matriz pedagógica, conteúdo preliminar) e das versões anteriores | Node: 183/183 • Navegador: 203/203 e UX 681/0 (12 aparelhos) em cada um: Chromium, Chrome, Edge, Firefox e WebKit |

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
| 20 | BETA 0.8 — comando mestre consolidado (§1–48 + Anexo A): jornada padrão, matriz pedagógica, conteúdo preliminar, auditoria de questões, backup/restauração, implantação, segurança, fluxos, HTTPS, carga, instalação | ✅ parâmetros e conteúdo **preliminares** (ver `PENDENCIAS.md` 48–56) |
| 21 | **1.0 RC1**: comando de conclusão §1–§15 (A1, A2, A3, questões, provas, Marco Zero, chave do backup, Windows Server 2016, lançadores, concorrência, roteiro A–G, matriz) | ✅ ver `RELATORIO_AUDITORIA.md`; pendências 57–66 |
| 22 | **Congelamento da 1.0 RC1** para homologação (06/12/2026): tag local `plataforma-1.0.0-rc1` em `cd7bff8`; backup cifrado completo da demonstração (chave guardada à parte); central de homologação e pacote de revisão pedagógica fora do repositório (`../HOMOLOGACAO_MUNDIAL_RC1/`); `PENDENCIAS_CONSOLIDADAS_RC1.md`, `DECISOES_ADMINISTRATIVAS_RC1.md` e `INFRAESTRUTURA_COMPARATIVO_RC1.md` | ✅ **sem novas funcionalidades** até a homologação e a aprovação dos conteúdos |
| 23 | **Academia 1.3 — Fases 0, 1 e 2** (07/12/2026, branch `academia-1.3-fundamentos`, versão `1.1.0-dev.academia13`):
- **migração 013:**
  - chaves de `acad_nos` e códigos `MAT-` imutáveis;
  - históricos de versões e vínculos imutáveis;
  - lotes e liberações;
- **revisão humana protegida** e snapshot da AT-9001;
- **testes e interface:** `fluxo 3` estável; Agenda com 44 px em toque e sem blocos sobrepostos;
- **importador e exportador `academia-mundial/2`:** plano, diff de três vias, simulação, aplicação administrativa com backup e transação única, reversão, portões com liberação por hash;
- **documentação:** decisões em `ACADEMIA_1.3_DECISOES.md`; formato em `ACADEMIA_INTERCAMBIO_V2.md` | ✅ Node 202/202 • e2e 203/203 • UX 693/0 • 5 navegadores. **Sem carga pedagógica real; Fases 3–6 não iniciadas.** A base migrada não abre na RC1 |
| 24 | **Academia 1.3 — preparação da Fase 3** (07/12/2026, mesma branch e versão):
- ambiente de testes da Academia exclusivo (base, dados, backups e porta 8095 próprios; dados fictícios; marca `academia_testes`);
- migração 014;
- permissões D-A7 nas telas antigas (gerência consulta sem gabarito e propõe; administração edita, aprova, importa e libera);
- liberação em lote só do portão editorial (RR4);
- termos institucionais adicionais (RR7);
- exportação v2 com identificação da base;
- mapas das 8 lacunas editoriais e do SER MUNDIAL entregues fora do repositório | ✅ Node 209/209 (ver `TESTES.md`). **Sem carga pedagógica real; Fases 4–6 não iniciadas** |
| 25 | **Academia 2.1 — Talentos, Fase 4 e Fase 5** (08/12/2026, branch `academia-2.1-homologacao-integrada`, versão `1.1.0-dev.academia21`, esquema 15):
- **Mundial Talentos:** voluntário, versionado, sem pontuação nem diagnóstico; compartilhamento granular e revogável; reflexões sempre privadas;
- **formação:** matrícula com versão do curso, retomada formativa, prática 0/1/2/P/NA, requisitos aprovados pela administração;
- **certificação:** proposta → conferência por outra pessoa → emissão;
- **Aula Mundial** (blocos validados, exibidos só como texto), **Mundial Lab** e **Mundial Recall**; intercâmbio v2 com `estrutura`;
- ver `ACADEMIA_2.1_FASES_4_5.md`. Conteúdo revisado (34 aulas 2.1, 16 materiais 1.4, revisão das 124 questões) entregue **fora do repositório**, como proposta | ✅ Node 213/213 (ver `TESTES.md`). **Nada aprovado, liberado ou publicado; instrumento Talentos e questões aguardam aprovação humana** |
| 26 | **Academia 2.2 — excelência pedagógica** (08/12/2026, branch `academia-2.2-excelencia-pedagogica`, versão `1.1.0-dev.academia22`, esquema 15):
- **Mundial Lab:** 9 ferramentas novas (matemáticas e demonstrativas);
- **Mundial Cinema:** bloco `sequencia`;
- identidade educacional e selo da Academia;
- ambiente de homologação 2.2 (porta 8098);
- ver `ACADEMIA_2.2.md`. Apostilas, aulas, roteiros, banco revisado (restrito), segurança, backup e certificação foram entregues **fora do repositório** | ✅ Node 223/223; e2e 208/208 e UX 693/0 nos 5 navegadores (ver `TESTES.md`). **Nada aprovado, liberado ou publicado** |
| 27 | **Academia 2.3 — pronta para implantação** (11/12/2026, branch `academia-2.3-pronta-para-implantacao`, versão `1.1.0-dev.academia23`, esquema 16):
- revisão humana separada da importação (S1);
- exportação sem gabaritos e exportação só de aprovados (S6);
- transferência homologação → produção;
- painel "Prontidão da Academia";
- guia `IMPLANTACAO_ACADEMIA.md`;
- ver `ACADEMIA_2.3.md` | ✅ ver `TESTES.md`. **Nada aprovado, liberado ou publicado** |
| 28 | **Academia 2.4 — acompanhamento individual** (11/12/2026, branch `academia-2.4-acompanhamento-individual`, versão `1.1.0-dev.academia24`, esquema 16):
- acessos em lote (`nome.sobrenome`);
- ciclo trimestral;
- Minha Jornada;
- Meu Plano Personalizado;
- Acompanhamento da equipe;
- sem testes psicológicos (decisão);
- ajustes de 12/12/2026: senha provisória de 4 números com trava da conta, jornada completa para a administração, seleção por cargo, revisão semestral do plano, navegadores Chrome/Edge/Safari;
- ver `ACADEMIA_2.4.md` | ✅ ver `TESTES.md`. **Nada publicado** |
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
- `bf3040d` docs da BETA 0.8 • `050e2aa` RC1 §1/§4/§5 • `44c3929` RC1 §9 • `78d2bad` RC1 §2/§3/§7/§8/§10 • `a13a195` 2ª rodada da revisão • commit final da RC1 (3ª e 4ª rodadas, versão e documentação)
- `f8e01ad` jornada • `8364a44` backup • `24a0fb6` implantação • `243d41b` fluxos • `d871d74` segurança • `93c5da3` HTTPS e carga • `74f2917` matriz, conteúdo e questões • `b27dbc6` instalação • commit final de interface e documentação — BETA 0.8.0

## Como executar

- **Plataforma (demonstração):** dar dois cliques em `iniciar_plataforma.bat` (recriar: `resetar_demonstracao.bat`; produção: `iniciar_producao.bat`, porta 8090) (precisa do Node.js 22.5+). Abre `http://localhost:8080`.
  Usuários: `admin / demo-admin-2026`, `gerente1 / demo-gerente-2026`, `avaliador / demo-avaliador-2026`, `carla / demo-func-2026`, `hugo / demo-func-2026`.
- **Escala 2.36 (BETA):** `python ferramentas/build_beta.py index.html BETA_Escala_5x2_v2.36.html` e abrir o arquivo no Chrome.
- **Testes:** `python -X utf8 testes/rodar_todos.py` (precisa de Playwright: `pip install playwright`). Use `--navegadores` para rodar nos 5 navegadores.

## Não implementado nesta etapa (sem dados ou decisão)

A escala segue no app próprio: a plataforma só **lê** o backup JSON (envio manual ou pasta monitorada com `--pasta-escala`); toda alteração detectada fica pendente até o administrador aplicar — não há sincronização automática nem escrita na escala. Conteúdo pedagógico real não foi criado (só estruturas e modelos). Controle de ponto só por importação de arquivo. Na demonstração, os 12 meses anteriores ao primeiro fechamento real são simulados e identificados como tais (somente para ilustrar gráficos e comparação de períodos equivalentes); fora da demonstração nada é simulado.

## Próximo passo

1. O Fabiano homologa a **1.0 RC1** pelo `ROTEIRO_HOMOLOGACAO.md`, nas partes A (Administrador), B (Gerente), C (Avaliador), D (Funcionário), E (Equipamentos físicos), F (Impressão do certificado) e G (Configuração de produção).
2. Responde às pendências agrupadas em `PENDENCIAS_CONSOLIDADAS_RC1.md` e às decisões D1–D12 de `DECISOES_ADMINISTRATIVAS_RC1.md`. Na lista completa de `PENDENCIAS.md`, as principais são:
   - validação trabalhista: 1, 28, 48, 58 e 65;
   - aprovação pedagógica: 6, 35, 42, 45, 50 e 51;
   - servidor: 53. O Windows Server 2016 não é recomendado;
   - chave do backup: 54.

A produção só começa com a aprovação explícita dele. Nada vai para a `main` sem essa aprovação.
