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
24. **Signatários do certificado (BETA 0.4)**: os nomes dos três signatários indicados **não** foram gravados no repositório público; são configurados apenas na base local (Configurar › Certificados). Confirmar cargos e enviar arquivos de assinatura autorizados — nenhuma assinatura foi criada.
25. **Central de treinamentos**: validar os limites provisórios (duração 15–240 min, reavaliação padrão em 30 dias, "necessidade coletiva" = metade ou mais das pessoas que precisam da competência abaixo da meta, mínimo 2; "concentração" = até 1 autônomo).
26. **Cobertura efetiva das equipes de almoço**: hoje desconta férias e ausências registradas; as folgas da escala oficial só entram se a escala for importada. Confirmar se deseja integrar a escala oficial à plataforma.
27. **Faixas de almoço**: o comparativo usa a lógica "durante o almoço de uma equipe, a outra fica na loja"; os horários das faixas vêm da configuração `times` (padrão provisório 11–13 / 13–15). Confirmar os horários reais.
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
