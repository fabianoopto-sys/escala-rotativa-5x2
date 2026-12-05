# PENDÊNCIAS — dependem do Fabiano ou de terceiros

Nada aqui foi inventado no sistema: cada item aparece como campo vazio, alerta ou adaptador bloqueado.

## Decisões e confirmações

1. **Semana parcial de férias** na escala (proporcional × integral × mínimo): confirmar com o escritório contábil / CCT. Até lá, a escala exibe revisão administrativa.
2. **Feriados municipais de Cornélio Procópio** e estaduais do PR: cadastrar em Férias (só os nacionais 2026/2027 foram carregados).
3. **Períodos comerciais críticos**: as datas carregadas são provisórias; ajustar.
4. **Missão, visão e valores** oficiais.
5. **Logo oficial, assinaturas, nomes completos e cargos dos signatários** dos certificados (hoje: "Signatário N (a configurar)" e "(assinatura pendente)"). Configurar só na base local — nunca no repositório público.
6. **Aprovação do conteúdo**: 100 questões e o Manual de Atendimento estão em rascunho; precisam de revisão humana antes de uso real.
7. **Onde hospedar** a plataforma (computador da loja com acesso pela rede, ou servidor) e HTTPS para os tablets.
8. **Composição real dos times** e datas de admissão (a escala já aceita pelo cadastro).

## Mundial Evolution (parâmetros provisórios em uso)

17. **Validar a metodologia** de `GAMIFICACAO.md`: pesos do IEM, meta de conhecimento (70), limiar de excelência (85), cobertura mínima (60%), margem de empate (3), participação mínima (50%), integração (60 dias), mínimo de privacidade (3), pontos, níveis, faixas e metas das missões.
18. **Elegibilidade**: confirmar que Gerente, Sub Gerente, Vendedor e Caixa são as funções da competição inicial.
19. **Marco Zero**: definir quando se considera concluído e calibrado (até lá, resultados preliminares).
20. **Transferências e desligamentos**: histórico funcional implementado (BETA 0.3). Validar: loja majoritária no período como regra de atribuição (empate → lotação mais recente), readmitido volta em integração, data de desligamento = último dia de vínculo.
22. **Fechamento mensal do IEM**: validar a regra provisória (mês sem nenhuma avaliação registrada = "sem dados"; IEM mensal = situação ao fim do mês) e quem faz a conferência administrativa.
23. **Comparação por função**: validar o índice padronizado por função (`comparacaoPorFuncao`) como critério do reconhecimento Excelência Mundial e o que fazer com funções exclusivas de uma loja (hoje ficam fora da comparação, sinalizadas).
24. **Identidade do certificado (BETA 0.5)**: logo, nomes, cargos e imagens de assinatura dos três signatários (Fundador e dois Diretores) são inseridos **pelo administrador, só na base local** (Certificados › Identidade institucional). Nada disso está no repositório; nenhuma assinatura foi criada. Pendente: o administrador cadastrar os dados e as imagens autorizadas e conferir a impressão no papel definitivo.
25. **Parâmetros provisórios da agenda (BETA 0.5)** — editáveis em Agenda › Parâmetros: durações por formato (micro 5–15, revisão 15–30, individual 20–45, dupla 30–60, coletivo 30–90, especialização 60–240, externa livre; limite absoluto 5–960); reavaliação 15/30/60/180 dias (+7 com prática supervisionada, +7 sem conteúdo aprovado); cobertura (crítica: 2 autônomos e 1 por equipe; essencial: 2; demais: 1; mínimo de 2 pessoas no atendimento; sugestões evitam a 1ª e a última hora da jornada); coletivo (≥3 pessoas e ≥30% de quem precisa da competência, 20% se crítica); lembretes (treinamento 1 e 0 dias antes; avaliação 3 e 0; reavaliação 7 e 1); escala desatualizada após 7 dias. Todos precisam de validação.
26. **Integração com a escala (BETA 0.5)**: somente leitura, por importação manual do backup JSON da escala 2.36 (Integrações › Escala). Não há sincronização automática nem escrita na escala; a 2.34 oficial não foi tocada. Confirmar se esse fluxo atende ou se deseja exportação periódica.
27. **Horários de almoço**: prioridade escala importada > calendário especial > funcionário > Equipe e dia > Equipe > loja > padrão provisório 11–13 / 13–15 (sinalizado como "Provisório"). Cadastrar os horários reais por loja.
28. **DSR × segundo dia de folga**: a escala não distingue o DSR do segundo dia de folga; a plataforma registra ambos como "folga". Definir se é necessário distinguir.
29. **Feriados**: só os dias especiais da escala importada são considerados; feriados sem marcação na escala aparecem como divergência para revisão.
30. **Impacto na cobertura**: atividade que deixa a loja sem gerente, com menos de 2 pessoas, ou sem autônomo presente em competência crítica/essencial exige aprovação do gerente com justificativa. Validar esses critérios.
31. **Confirmação humana**: sem escala atualizada ou com almoço provisório, a disponibilidade fica "prevista" e a atividade só é confirmada com verificação humana registrada. Validar quem pode confirmar (hoje: admin e gerente da loja).
32. **Lembretes**: apenas simulados (fila do simulador de comunicação); nenhum envio real.
33. **Mentoria entre lojas**: o mentor precisa estar no escopo do usuário que programa; validar regras para mentoria cruzada.
21. **Declaração formal de missão** da empresa (o lema da Missão Mundial não a substitui).

## Integrações

9. **Easydots**: documentação oficial da API e credenciais (hoje: importação por arquivo Excel/CSV com modelo próprio).
10. **ERP Five**: documentação/autorização de acesso (nenhum acesso ao banco real foi feito).
11. **WhatsApp**: API oficial da Meta exige número verificado, modelos aprovados, credenciais e autorização expressa. Enquanto isso, só o simulador.

## Dados reais

12. Relatório real de férias para importar (formato: botão "Modelo de importação").
13. Migração dos funcionários a partir do backup da Escala 5×2 (fazer em base real, nunca no repositório).

## Testes que não podem ser feitos aqui

14. iPhone/iPad com Safari e tablets Samsung A9 reais.
15. Impressão física do certificado em papel especial e do relatório da escala.

## Privacidade (atenção)

16. O `HANDOFF.md`, já publicado no repositório público em commits anteriores, contém **primeiros nomes de colaboradores reais**. Avaliar se deseja removê-los (exige decisão sua; reescrever histórico afeta o GitHub).
