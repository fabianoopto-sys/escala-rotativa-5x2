# PENDÊNCIAS — dependem do Fabiano ou de terceiros

Nada aqui foi inventado no sistema: cada item aparece como campo vazio, alerta ou adaptador bloqueado.

## Decisões e confirmações

1. **Semana parcial de férias** na escala (proporcional × integral × mínimo): confirmar com o escritório contábil / CCT. Até lá, a escala exibe revisão administrativa.
2. **Feriados municipais de Cornélio Procópio** e estaduais do PR: cadastrar em Implantação › Feriados. Os nacionais (datas fixas e Sexta-feira Santa) são gerados sozinhos para o ano corrente e os dois seguintes; os municipais e estaduais não são inventados.
3. **Períodos comerciais críticos**: as datas carregadas são provisórias; ajustar.
4. **Missão, visão e valores** oficiais.
5. **Logo oficial, assinaturas, nomes completos e cargos dos signatários** dos certificados (hoje: "Signatário N (a configurar)" e "(assinatura pendente)"). Configurar só na base local — nunca no repositório público.
6. **Aprovação do conteúdo**: 100 questões e o Manual de Atendimento estão em rascunho; precisam de revisão humana antes de uso real.
7. **Onde hospedar** a plataforma (computador da loja com acesso pela rede, ou servidor) e HTTPS para os tablets.
8. **Composição real dos times** e datas de admissão (a escala já aceita pelo cadastro).

9. **Escala — cadastros com configuração própria** (três pessoas, uma sem equipe de horário e com sábado curto fora da janela da CCT; duas do Financeiro com 40h00): mantidos como estão até confirmação expressa do Fabiano.

## Escala — melhorias futuras (registradas no encerramento da 2.66; não iniciar sem pedido)

- **Backup automático na VPS** — próxima prioridade, depois da validação prática da 2.66.
- Celular muito estreito (320 px): sobra de 5–6 px de rolagem lateral (já existia na 2.67; não atrapalha o uso).
- Testes v258–v260 dependem da data do relógio (passam só com 18/12/2026): fixar o relógio dentro dos próprios testes.
- Plataforma: duas falhas antigas de teste, fora do escopo da Escala, a revisar quando a Plataforma for retomada.

## Mundial Evolution (parâmetros provisórios em uso)

17. **Validar a metodologia** de `GAMIFICACAO.md`: pesos do IEM, meta de conhecimento (70), limiar de excelência (85), cobertura mínima (60%), margem de empate (3), participação mínima (50%), integração (60 dias), mínimo de privacidade (3), pontos, níveis, faixas e metas das missões.
18. **Elegibilidade**: confirmar que Gerente, Sub Gerente, Vendedor e Caixa são as funções da competição inicial.
19. **Marco Zero**: definir quando se considera concluído e calibrado (até lá, resultados preliminares).
20. **Transferências e desligamentos**: histórico funcional implementado (BETA 0.3). Validar: loja majoritária no período como regra de atribuição (empate → lotação mais recente), readmitido volta em integração, data de desligamento = último dia de vínculo.
22. **Fechamento mensal do IEM**: validar a regra provisória (mês sem nenhuma avaliação registrada = "sem dados"; IEM mensal = situação ao fim do mês) e quem faz a conferência administrativa.
23. **Comparação por função**: validar o índice padronizado por função (`comparacaoPorFuncao`) como critério do reconhecimento Excelência Mundial e o que fazer com funções exclusivas de uma loja (hoje ficam fora da comparação, sinalizadas).
24. **Identidade do certificado (BETA 0.5)**: logo, nomes, cargos e imagens de assinatura dos três signatários (Fundador e dois Diretores) são inseridos **pelo administrador, só na base local** (Certificados › Identidade institucional). Nada disso está no repositório; nenhuma assinatura foi criada. Pendente: o administrador cadastrar os dados e as imagens autorizadas e conferir a impressão no papel definitivo.
25. **Parâmetros provisórios da agenda (BETA 0.5)** — editáveis em Agenda › Parâmetros: durações por formato (micro 5–15, revisão 15–30, individual 20–45, dupla 30–60, coletivo 30–90, especialização 60–240, externa livre; limite absoluto 5–960); reavaliação 15/30/60/180 dias (+7 com prática supervisionada, +7 sem conteúdo aprovado); cobertura (crítica: 2 autônomos e 1 por equipe; essencial: 2; demais: 1; mínimo de 2 pessoas no atendimento; sugestões evitam a 1ª e a última hora da jornada); coletivo (≥3 pessoas e ≥30% de quem precisa da competência, 20% se crítica); lembretes (treinamento 1 e 0 dias antes; avaliação 3 e 0; reavaliação 7 e 1); escala desatualizada após 7 dias. Todos precisam de validação.
26. **Integração com a escala (BETA 0.5/0.6)**: somente leitura. Importação manual aceita provisoriamente; na 0.6 há sincronização **semiautomática**: o servidor confere uma pasta (`--pasta-escala` ou `MUNDIAL_PASTA_ESCALA`) a cada 15 min e registra alterações como **pendentes** — só o administrador aplica ou descarta. Pendente: definir a pasta e o arquivo de backup de cada loja e a rotina de exportação na escala. A 2.34 oficial não foi tocada.
27. **Horários de almoço**: prioridade escala importada > calendário especial > funcionário > Equipe e dia > Equipe > loja > padrão provisório 11–13 / 13–15 (sinalizado como "Provisório"). Cadastrar os horários reais por loja.
28. **DSR × segundo dia de folga (BETA 0.6)**: a escala não distingue os dois; a plataforma marca toda folga importada como **"folga não identificada"** e pede revisão. A classificação é feita pelo administrador, com justificativa, em Integrações › Escala › Folgas a classificar (no máximo um DSR por semana). Nada é presumido e nenhum cálculo trabalhista mudou. Pendente: confirmar a regra da empresa (qual folga é o DSR) para eventualmente vir já identificada da escala.
29. **Feriados**: só os dias especiais da escala importada são considerados; feriados sem marcação na escala aparecem como divergência para revisão.
30. **Impacto na cobertura**: atividade que deixa a loja sem gerente, com menos de 2 pessoas, ou sem autônomo presente em competência crítica/essencial exige aprovação do gerente com justificativa. Validar esses critérios.
31. **Confirmação humana**: sem escala atualizada ou com almoço provisório, a disponibilidade fica "prevista" e a atividade só é confirmada com verificação humana registrada. Validar quem pode confirmar (hoje: admin e gerente da loja).
32. **Lembretes**: apenas simulados (fila do simulador de comunicação); nenhum envio real.
33. **Mentoria entre lojas**: o mentor precisa estar no escopo do usuário que programa; validar regras para mentoria cruzada.
34. **Mapeamento módulo → escola (provisório)**: os 8 módulos existentes foram colocados nas escolas por aproximação (ex.: atendimento → Escola de Atendimento), numa trilha "Fundamentos — organização inicial (a revisar)", tudo em **rascunho**. Revisar a distribuição.
35. **Conteúdo pedagógico das 9 escolas**: nenhum conteúdo foi inventado; só estrutura e 3 modelos de curso com campos entre colchetes. Depende da equipe técnica escrever e do administrador aprovar.
36. **Aprovação pedagógica**: somente o administrador aprova; material não aprovado nunca aparece ao funcionário. Na **demonstração** alguns itens da Escola de Atendimento aparecem aprovados como "Demonstração (dados fictícios)" para ilustrar a tela; na base real tudo começa em rascunho.
37. **Progresso declarado**: "Marcar como estudada" é declaração do funcionário; não conclui treinamento, não gera certificado nem pontos. Validar se deseja exigir exercício ou confirmação do responsável.
38. **Aplicabilidade por função**: curso sem funções definidas aparece como opcional para todos; "obrigatório" só para as funções marcadas. Definir as obrigatoriedades reais.
39. **Arquivos de materiais**: PNG/JPEG/WebP/PDF até 5 MB, guardados na pasta de dados (fora do repositório); vídeos só por link https. Confirmar se atende.
40. **Movimento comercial na agenda**: apenas ponto de integração preparado ("aguardando documentação oficial do ERP"); nenhuma conexão foi feita.
41. **Horários de almoço reais e parâmetros da agenda** continuam provisórios; calibração após o Marco Zero.
21. **Declaração formal de missão** da empresa (o lema da Missão Mundial não a substitui).

42. **Instrumento de autoavaliação (BETA 0.7)**: as 30 perguntas e as escalas são **preliminares**. A administração deve revisar e aprovar em Desenvolvimento profissional › Metodologia. Sem aprovação, nada é exigido. Na demonstração, ele aparece aprovado como "Demonstração".
43. **Pesos e limites do ICP/IAP**: 30/35/20/15; faixas 10/20; ≥ 3 competências comparáveis; grupo mínimo de 5; metodologia específica para CU01/CU02 (70/30). Calibrar após o Marco Zero.
44. **Acesso de avaliadores ao espelho**: hoje não têm acesso. Definir em quais casos ("quando necessário") e por quanto tempo.
45. **Unidade "Autoconhecimento e desenvolvimento contínuo"**: textos, estudos de caso e exercícios preliminares, em rascunho, para aprovação pedagógica.
46. **Critérios da medalha de autoconhecimento**: 2 reflexões; +5 no ICP ou manutenção ≥ 75. Validar.
47. ~~Comando mestre de conclusão~~: recebido integralmente (§1–48 + Anexo A) e incorporado na BETA 0.8.
48. **Jornada padrão (BETA 0.8)**: 08h–18h, 96 min, a partir de 16/12/2026, condicionada à CCT. Confirmar com o escritório contábil antes de usar como regra (hoje é provisória e nunca confirma disponibilidade sozinha).
49. **Matriz pedagógica**: as regras iniciais são preliminares (cultura e atendimento obrigatórios para todos; liderança para Gerente/Sub Gerente; vendas e segmentos recomendados; Mundial Home não aplicável na Loja 1). Validar ou encerrar cada uma.
50. **Curso "Excelência no Atendimento Presencial"** e estruturas das sete escolas: rascunho completo, para revisão e aprovação pedagógica. Nada aparece ao funcionário antes disso.
51. **Banco de questões** (reescrito no ciclo RC1): 97 de atendimento, 20 de cultura e 6 de autoconhecimento, cada uma com objetivo, explicação das alternativas incorretas e referência. A auditoria automática (`ferramentas/auditar_questoes.js`) aponta 0 erros objetivos e 0 alertas, com o gabarito equilibrado entre A–D. As versões anteriores ficam preservadas. **Continua em rascunho:** precisa de revisão e aprovação pedagógica humana antes do uso real.
52. **HTTPS real**: certificado e domínio da empresa, ou proxy reverso. Hoje só testado com certificado autoassinado local.
53. **Servidor definitivo**: investigação em `INSTALACAO.md` §11. O Windows Server 2016 sai do suporte estendido da Microsoft em 13/01/2027; depois disso, só com ESU pago, e o Node deixa de suportá-lo. **Recomendação: não usar o 2016 em produção.** Decidir entre Server 2019/2022/2025 (se houver licença), um computador dedicado com Windows suportado ou Linux LTS. Inicialização automática, ACL da pasta de dados e firewall exigem permissão administrativa.
54. **Guarda da chave de backup** (`dados/chaves/backup.key`): definir responsável e local separado. Cópia externa dos backups: definir destino privado.
55. **Feriados locais** de cada loja: cadastrar na tela Implantação (calendário local).
56. **Revisão humana dos alertas automáticos de backup** (atrasado > 2 dias, falha): definir quem recebe.

### Ciclo RC1: limitações técnicas conhecidas (não impedem a homologação)

57. ~~Bloqueio de login só por conta~~ (#30): **corrigido na 2ª rodada**. Agora há limite por aparelho (20 falhas) e por login no mesmo aparelho (5), conferido antes do scrypt, e a conta só bloqueia com 50 falhas vindas de vários aparelhos. Na 3ª rodada (L1), quem já entrou de um aparelho compartilhado deixou de ser barrado pelos erros de terceiros. Restam três cuidados: a RC1 vale para acesso direto na rede interna, porque atrás de um proxy todos os aparelhos compartilham o limite (`INSTALACAO.md` §10); reiniciar o servidor zera a contagem, que fica em memória; e o login no quiosque tem limite próprio, de 5 tentativas por código.
58. **DSR das férias** (#32): as regras de início vedado consideram o domingo como DSR. Quando o DSR de alguém não for domingo (pendência 28), o resultado precisa de conferência humana. Exige validação trabalhista.
59. **Pedidos durante a restauração** (#33): recebem 503 ("Sistema em manutenção") e o usuário precisa repetir a operação depois. Restaure fora do horário de uso.
60. **Prova sem limite de tempo** (#34): a sessão do quiosque expira em 2 h, mas a prova não tem cronômetro. Definir se a prova deve ter tempo máximo.
61. **Planilhas `.xlsx` importadas** (#35): o tamanho do envio é limitado, mas não há limite próprio de descompactação. Importe só planilhas de origem conhecida.
62. **Login com scrypt síncrono**: na carga de 60 acessos simultâneos, 120 logins levaram cerca de 6 s (p95 de 2,1 s com 20). Suficiente para duas lojas; não é recomendado para muitos acessos ao mesmo tempo.
63. **Windows Server 2016**: ver pendência 53. Nenhum teste foi feito em servidor real.
64. **Safari real**: o WebKit do Playwright (27.2) passou nos fluxos completos, mas não é o Safari do iPhone/iPad. Ver itens E1–E2 do roteiro.
65. **Corrigir a admissão de quem já tem férias registradas** (revisão independente, R1/R1b): a plataforma recusa a correção (409) quando a nova data desalinha períodos aquisitivos com férias vinculadas, porque realinhar essas férias aos novos períodos é uma decisão contábil. A importação também recusa períodos que se sobrepõem a outros já registrados, para não duplicar saldo. **Decisão pendente:** definir com o escritório contábil como tratar esses casos, por exemplo com uma operação administrativa auditada que mova as férias para o período correto. Até lá, quem tem férias registradas mantém a admissão atual. Admissões sem nenhuma férias vinculada são corrigidas normalmente. Férias canceladas também contam, porque o período continua vinculado a elas.
66. **Usuários gerente/avaliador sem loja** (cadastros anteriores à RC1): ficam sem acesso aos dados até a administração vincular a loja em Usuários e sistema. Conferir na implantação.
67. **Importação de período com deslocamento acima de meio ano** (revisão independente, N8): o período calculado substituído é o do ano com mais dias em comum, e os anos aquisitivos podem ficar trocados (o total de dias continua correto). Isso só acontece quando a admissão cadastrada está errada em cerca de 6 meses, e a prévia avisa. Conferir com o escritório contábil.

## Escala: hospedagem própria (decidido por Fabiano em 15/12/2026: fazer depois da 2.44)

1. Publicar a Escala também em subdomínio interno da VPS (como a Academia), fora dos buscadores, mantendo o GitHub Pages em paralelo. Cada aparelho migra com Backup → Importar (o armazenamento do navegador é por endereço; sem isso os dados "somem").
2. Mais adiante: dados da escala no servidor (todos veem a mesma escala, com login e backup), integrada à Plataforma. Exige LGPD e autenticação.

## Integrações

9. **Easydots**: documentação oficial da API e credenciais (hoje: importação por arquivo Excel/CSV com modelo próprio).
10. **ERP Five**: documentação/autorização de acesso (nenhum acesso ao banco real foi feito).
11. **WhatsApp**: API oficial da Meta exige número verificado, modelos aprovados, credenciais e autorização expressa. Enquanto isso, só o simulador.

## Dados reais

12. Relatório real de férias para importar (formato: botão "Modelo de importação").
13. Migração dos funcionários a partir do backup da Escala 5×2 (fazer em base real, nunca no repositório).

## Testes que não podem ser feitos aqui

14. iPhone/iPad com Safari e tablets Samsung A9 reais (roteiro em `ROTEIRO_HOMOLOGACAO.md`, parte E).
15. Impressão física do certificado em papel especial (parte F do roteiro) e do relatório da escala.

## Privacidade (atenção)

16. O `HANDOFF.md`, já publicado no repositório público em commits anteriores, contém **primeiros nomes de colaboradores reais**. Avaliar se deseja removê-los (exige decisão sua; reescrever histórico afeta o GitHub).
