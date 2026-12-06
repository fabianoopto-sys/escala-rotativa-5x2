# DECISÕES ADMINISTRATIVAS — Plataforma Mundial 1.0 RC1

Documento único com as decisões que dependem da empresa. Assuntos parecidos estão agrupados: cada bloco pode ser respondido de uma vez. Os números entre parênteses remetem aos itens de [PENDENCIAS.md](PENDENCIAS.md).

**Nenhuma configuração foi alterada para preparar este documento.** Os valores em "Configuração atual" são os padrões provisórios da RC1, todos editáveis pela administração nas telas indicadas.

**Validação necessária:** 🧾 contábil/trabalhista • 🎓 pedagógica • 🏛️ administrativa • 🔧 técnica (infraestrutura)

## Resumo para responder

| Bloco | Assunto | Validação | Prioridade |
|---|---|---|---|
| D1 | Jornada padrão e horários de almoço | 🧾 🏛️ | Alta (vale a partir de 16/12/2026) |
| D2 | Férias, DSR e correção de admissão | 🧾 | Alta |
| D3 | Feriados e períodos comerciais críticos | 🏛️ | Média |
| D4 | Identidade institucional e certificados | 🏛️ | Média (impressão física depende disto) |
| D5 | Conteúdo pedagógico e matriz de obrigatoriedade | 🎓 | Alta (nada aparece ao funcionário antes) |
| D6 | Metodologia de autoconhecimento (ICP, IAP, medalha) | 🎓 🏛️ | Média |
| D7 | Mundial Evolution (IEM, elegibilidade, Marco Zero) | 🏛️ 🎓 | Média |
| D8 | Agenda, cobertura e confirmação humana | 🏛️ | Média |
| D9 | Provas | 🎓 | Baixa |
| D10 | Infraestrutura, HTTPS e chave do backup | 🔧 🏛️ | Alta, antes da produção (ver [INFRAESTRUTURA_COMPARATIVO_RC1.md](INFRAESTRUTURA_COMPARATIVO_RC1.md)) |
| D11 | Integrações (escala, Easydots, ERP, WhatsApp) | 🏛️ 🔧 | Baixa (a plataforma funciona sem elas) |
| D12 | Dados reais, migração e privacidade | 🏛️ | Alta, antes da produção |

---

## D1. Jornada padrão e horários de almoço (48, 27, 41)

- **Configuração atual:**
  - **Jornada:** 08h–18h, intervalo de 96 min, 5 dias, 42 h semanais.
  - **Almoço por equipe:** Equipe A 11h00–12h36; Equipe B 12h36–14h12.
  - **Vigência:** a partir de 16/12/2026, marcada como **provisória** e condicionada à CCT definitiva.
  - **Sem horário específico:** usa o padrão provisório (11–13 / 13–15), sinalizado na tela.
  - **Precedência:** escala importada > calendário especial > funcionário > equipe e dia > equipe > loja > padrão.
- **Alternativas:**
  1. Confirmar como está.
  2. Ajustar horários, intervalo ou data de início.
  3. Cadastrar horários diferentes por loja ou por dia da semana. A tela já permite.
- **Recomendação técnica:** confirmar com o escritório contábil depois da CCT e, em seguida, cadastrar os horários reais por loja (Agenda › Horários de almoço). Enquanto for provisória, a jornada nunca confirma disponibilidade sozinha.
- **Impacto:** disponibilidade para treinamentos, sugestões de horário, comparativo das equipes A e B e cobertura no almoço.
- **Validação:** 🧾 CCT/contábil • 🏛️ horários reais.

## D2. Férias, DSR e correção de admissão (1, 28, 58, 65)

- **Configuração atual:**
  - **Regras:** CLT arts. 130–145.
  - **Comunicação:** aviso de **30 dias**.
  - **Pagamento:** até 2 dias antes do início.
  - **Alertas:** 180, 120, 90, 60 e 30 dias.
  - **Dia preferencial de início:** segunda-feira.
  - **DSR considerado nas restrições de início:** **domingo**.
  - **Semana parcial de férias na escala:** "proporcional" (provisória, com revisão administrativa).
  - **Folgas importadas da escala:** chegam como "folga não identificada" até alguém classificá-las como DSR ou segundo dia de folga.
  - **Correção de admissão:** é **recusada** quando há férias registradas, inclusive canceladas.
- **Alternativas:**
  - **DSR:**
    - (a) domingo para todos;
    - (b) o DSR de cada pessoa vem da escala;
    - (c) classificação manual, como hoje.
  - **Semana parcial:** proporcional, integral ou somente dias fechados.
  - **Admissão com férias:**
    - (a) manter o bloqueio;
    - (b) criar uma operação administrativa, auditada, de realinhamento das férias aos novos períodos. Isso exige desenvolvimento depois da homologação.
- **Recomendação técnica:**
  - **DSR:** confirmar qual folga é o DSR na regra da empresa; enquanto isso, manter a classificação manual.
  - **Admissão:** manter o bloqueio até o escritório definir o critério de realinhamento.
  - **Antecedência do aviso:** não reduzir abaixo de 30 dias. O próprio sistema recusa.
- **Impacto:** cálculo da última data segura, alertas de férias vencidas, risco de pagamento em dobro (art. 137) e saldo de cada período.
- **Validação:** 🧾 obrigatória (escritório contábil e CCT).

## D3. Feriados e períodos comerciais críticos (2, 3, 29, 55)

- **Configuração atual:**
  - **Feriados nacionais:** gerados automaticamente para o ano corrente e os dois seguintes (datas fixas e Sexta-feira Santa).
  - **Feriados municipais e estaduais:** **nenhum cadastrado**.
  - **Períodos críticos:** 7 datas comerciais provisórias.
  - **Feriados não marcados na escala:** aparecem como divergência.
- **Alternativas:** cadastrar os feriados de Cornélio Procópio e do Paraná em Implantação › Feriados, ou deixar como está (só os nacionais).
- **Recomendação técnica:** cadastrar os municipais e estaduais com a lista oficial da prefeitura e do estado, e revisar as 7 datas críticas com a gerência.
- **Impacto:** restrições de início de férias, disponibilidade e agenda.
- **Validação:** 🏛️.

## D4. Identidade institucional e certificados (4, 5, 21, 24)

- **Configuração atual:**
  - **Missão, visão e valores formais:** **não redigidos**, com espaços editáveis.
  - **Fatos confirmados:** fundação em 19/10/1979, fundadores, município e lojas.
  - **Certificados:** saem com "Signatário N (a configurar)" e "(assinatura pendente)".
- **Alternativas:** a empresa redige a missão, a visão e os valores e cadastra o logo e os signatários, ou os certificados continuam sem identidade.
- **Recomendação técnica:**
  - cadastrar logo, nomes, cargos e imagens de assinatura **somente na base local** (Certificados › Identidade institucional), nunca no repositório;
  - fazer a impressão de teste em A4 paisagem, no papel definitivo (parte F do roteiro).
- **Impacto:** certificados emitidos, módulo de cultura e validação pública.
- **Validação:** 🏛️.

## D5. Conteúdo pedagógico e matriz de obrigatoriedade (6, 34–39, 49–51)

- **Configuração atual:**
  - **Situação geral:** todo o conteúdo está em **rascunho**: 151 itens de estrutura, 60 materiais e 124 questões (123 objetivas e 1 aberta de exemplo).
  - **Curso "Excelência no Atendimento Presencial":** completo, em rascunho.
  - **Sete escolas técnicas:** estrutura pronta, com marcadores para a equipe especializada.
  - **Matriz preliminar:**
    - cultura e atendimento obrigatórios para todos;
    - liderança para Gerente e Sub Gerente;
    - vendas e segmentos recomendados;
    - Mundial Home não aplicável na Loja 1.
  - **Materiais aceitos:** PNG, JPEG, WebP e PDF até 5 MB; vídeos só por link https.
  - **"Marcar como estudada":** é só uma declaração do funcionário.
- **Alternativas:**
  - aprovar como está;
  - revisar pelo pacote `REVISAO_PEDAGOGICA_MUNDIAL_RC1` e devolver as alterações mantendo os identificadores;
  - exigir exercício ou confirmação do responsável para registrar o estudo.
- **Recomendação técnica:** revisar pelo pacote exportado e aprovar item a item na Academia Mundial (aprovação só humana). Definir as obrigatoriedades reais por função antes de abrir a Minha Academia aos funcionários.
- **Impacto:** nada aparece ao funcionário antes da aprovação. Provas só usam questões aprovadas.
- **Validação:** 🎓 obrigatória.

## D6. Metodologia de autoconhecimento (42–46)

- **Configuração atual:**
  - **Pesos do ICP:** teórico 30, prática 35, situacional 20, liderança 15. Para CU01 e CU02: teórico 70 e situacional 30.
  - **Componentes obrigatórios:** teórico e prática.
  - **Cobertura mínima:** 50%.
  - **Faixas do IAP:** até 10 = próxima; até 20 = reflexão; 20 ou mais = prioridade.
  - **IAP conclusivo:** com 3 ou mais competências comparáveis.
  - **Grupo mínimo coletivo:** 5 pessoas.
  - **Acompanhamento:** 30 dias.
  - **Medalha:** 2 reflexões e ganho de 5 pontos no ICP, ou manutenção acima de 75.
  - **Acesso:** o avaliador não acessa o espelho.
  - **Instrumento:** 30 perguntas preliminares.
- **Alternativas:** aprovar, ajustar os pesos, faixas e critérios, ou liberar o acesso do avaliador a casos específicos e por tempo limitado.
- **Recomendação técnica:** aprovar o instrumento para o Marco Zero e só calibrar pesos e faixas depois de dados reais. Manter o avaliador sem acesso ao espelho até haver um critério escrito.
- **Impacto:** uso exclusivamente pedagógico. **O IAP nunca é usado para classificação, remuneração, promoção ou disciplina.**
- **Validação:** 🎓 instrumento e textos • 🏛️ acesso do avaliador.

## D7. Mundial Evolution: IEM, elegibilidade e Marco Zero (17–20, 22, 23)

- **Configuração atual:**
  - **Pesos do IEM:** atendimento 25, conhecimento 20, evolução 20, planos 15, cobertura 10, cultura 5, colaboração 5.
  - **Metas e limites:** meta de conhecimento 70; excelência 85; cobertura mínima 60%; participação mínima 50%; margem de empate 3.
  - **Prazos e privacidade:** integração de 60 dias; mínimo de 3 pessoas para exibir dados de privacidade.
  - **Elegíveis:** Gerente, Sub Gerente, Vendedor e Caixa.
  - **Marco Zero:** não concluído.
  - **Fechamento mensal:** "mês sem avaliação = sem dados".
  - **Comparação por função:** ativa.
- **Alternativas:** confirmar, ajustar pesos e metas, ou incluir e excluir funções da competição.
- **Recomendação técnica:** confirmar as funções elegíveis e os pesos para o primeiro ciclo. Definir quando o Marco Zero é considerado concluído e só calibrar depois dele.
- **Impacto:** pontuação das lojas, missões, medalhas e reconhecimentos. Não há ranking individual público.
- **Validação:** 🏛️ e 🎓.

## D8. Agenda, cobertura e confirmação humana (25, 30, 31, 33)

- **Configuração atual:**
  - **Durações:** micro 5–15 min, individual 20–45, coletivo 30–90 e especialização 60–240.
  - **Reavaliação:** 15, 30, 60 e 180 dias.
  - **Cobertura:**
    - competência crítica: 2 pessoas autônomas, sendo 1 por equipe;
    - mínimo de 2 pessoas no atendimento.
    - Uma atividade que fira esses limites exige aprovação do gerente, com justificativa.
  - **Confirmação humana de disponibilidade:** feita pelo admin ou pelo gerente da loja.
  - **Mentor:** precisa estar no escopo de quem programa a atividade.
- **Alternativas:** confirmar, ajustar os limites, ou permitir mentoria entre lojas com regra própria.
- **Recomendação técnica:** confirmar os critérios de cobertura com as gerências. Manter a mentoria entre lojas só pela administração.
- **Impacto:** programação de treinamentos e alertas de cobertura.
- **Validação:** 🏛️.

## D9. Provas (60, 61)

- **Configuração atual:**
  - **Tempo:** a prova não tem cronômetro; a sessão do quiosque expira em 2 h.
  - **Importação de planilhas:** só de origem conhecida.
- **Alternativas:** manter sem limite de tempo, ou definir um tempo máximo por prova. Definir um tempo exige desenvolvimento depois da homologação.
- **Recomendação técnica:** manter sem cronômetro no Marco Zero, porque o objetivo é diagnóstico, e reavaliar depois.
- **Impacto:** experiência do funcionário no quiosque.
- **Validação:** 🎓.

## D10. Infraestrutura, HTTPS e chave do backup (7, 52, 53, 54, 56, 57, 59, 63)

- **Configuração atual:**
  - **Uso atual:** só computador local, em homologação.
  - **HTTPS:** testado apenas com certificado autoassinado.
  - **Backup:**
    - cifrado, diário, guardando no mínimo 10 cópias;
    - chave em `plataforma/dados/chaves/backup.key`;
    - alerta quando o backup atrasa mais de 2 dias.
  - **Rede:** a RC1 vale para rede interna, sem proxy.
- **Alternativas:** ver o comparativo em [INFRAESTRUTURA_COMPARATIVO_RC1.md](INFRAESTRUTURA_COMPARATIVO_RC1.md).
- **Recomendação técnica:**
  - **não usar o Windows Server 2016 em produção**, porque o suporte estendido termina em 13/01/2027;
  - definir o responsável pela chave e o local de guarda, separado dos backups (cofre ou pendrive);
  - definir o destino privado da cópia externa dos backups;
  - definir quem recebe os alertas de backup.
- **Impacto:** segurança dos dados, recuperação em caso de falha e acesso pelos tablets.
- **Validação:** 🔧 e 🏛️.

## D11. Integrações (9–11, 26, 40)

- **Configuração atual:**
  - **Escala:** só leitura do backup JSON, por envio manual ou pasta monitorada. As alterações ficam pendentes até a aplicação manual.
  - **Easydots e ERP Five:** só importação por arquivo.
  - **WhatsApp:** apenas simulador; nenhum envio real.
  - **Movimento comercial:** ponto de integração preparado, sem conexão.
- **Alternativas:**
  - **Escala:** definir a pasta e a rotina de exportação de cada loja.
  - **Easydots, ERP e WhatsApp:** obter documentação oficial, credenciais e autorização.
- **Recomendação técnica:** começar só pela escala (pasta monitorada). Easydots, ERP e WhatsApp ficam para depois da produção, com documentação oficial. Nada será inventado.
- **Impacto:** agenda com escala atualizada e lembretes reais.
- **Validação:** 🏛️ autorizações • 🔧 configuração.

## D12. Dados reais, migração e privacidade (8, 12, 13, 16, 66)

- **Configuração atual:**
  - **Dados:** a demonstração só tem dados fictícios; a base de produção é criada vazia, com token de uso único.
  - **Usuários antigos:** gerente ou avaliador sem loja vinculada fica sem acesso.
  - **Privacidade:** o `HANDOFF.md` publicado em commits antigos tem primeiros nomes de colaboradores reais.
- **Alternativas:**
  - **Migração:** feita a partir do backup da Escala 5×2 ou por cadastro manual.
  - **Nomes no histórico público:** manter, ou reescrever o histórico do GitHub. Reescrever afeta o site publicado e exige sua aprovação explícita.
- **Recomendação técnica:**
  - fazer a migração só na base de produção, depois da parte G do roteiro;
  - conferir composição das equipes e datas de admissão;
  - decidir sobre o histórico público separadamente.
- **Impacto:** início da operação real.
- **Validação:** 🏛️.
