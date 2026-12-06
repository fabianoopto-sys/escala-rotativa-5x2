# RELATÓRIO DE AUDITORIA — Plataforma Mundial 1.0 RC1

Data: 06/12/2026. Branch local `v2.36-plataforma`. Não houve push, merge na `main` nem publicação. A escala oficial não foi alterada (2.34 na `main`, 2.36 em BETA). Todos os dados usados são fictícios.

**RC1 é uma versão candidata para homologação. Ela não autoriza a produção** (ver §6).

## 1. Escopo auditado

- **Comando de conclusão da RC1** (§1–§15), aplicado sobre a BETA 0.8.0 (§1–48 e Anexo A).
- Requisitos das BETAs 0.1 a 0.8, conferidos em `MATRIZ_RASTREABILIDADE.md` (seções "BETA 0.8" e "Ciclo RC1").

## 2. Resultado das baterias

| Bateria | Resultado |
|---|---|
| Node (`plataforma/testes/`, 19 arquivos) | 183/183 |
| Navegador (`testes/plataforma_e2e.py`) | 203/203, sem erros de JS |
| Auditoria de UX (`testes/plataforma_ux.py`, 12 aparelhos) | 681 verificações, 0 problemas, em cada um dos 5 navegadores |
| Escala (e2e, v236, check_auto, check_teams, repro_dez, sizes, beta_check) | aprovados (e2e 48/48, v236 29/29; arquivos da escala sem alteração) |
| Carga de leitura (`ferramentas/carga.js`) | 60 usuários: p95 de 550 ms, 0 erros |
| Escritas concorrentes (`ferramentas/carga_escrita.js`) | Paralelismo 20 e 60: os 8 cenários aprovados, sem duplicidade, `integrity_check` ok |
| Banco de questões (`ferramentas/auditar_questoes.js`) | 123 questões, 0 erros objetivos, 0 alertas |

## 3. Auditorias do ciclo RC1

### A1: escala, cadastro, histórico e férias (§1)

O arquivo `auditoria_a1.test.js` (7 testes) cobre:

- **Escala:**
  - duplicidades, divergências e identificadores; nada é vinculado automaticamente, e a sugestão por nome exige confirmação;
  - um vínculo inválido desfaz a operação inteira, sem gravação parcial;
  - a reimportação é idempotente e preserva o DSR classificado por uma pessoa.
- **Cadastro:**
  - identificação única;
  - atualização parcial sem perda de dados;
  - desligamento e readmissão auditados;
  - a migração da 5×2 ignora registros inválidos, duplicados e divergentes.
- **Histórico:**
  - correção auditável (anula sem apagar);
  - eventos imutáveis e vigência validada;
  - temporada encerrada não é recalculada.
- **Férias:**
  - só a própria programação em aberto pode ser editada;
  - a importação recusa dias, abono e sobreposição inválidos.

Nenhuma interpretação trabalhista foi inventada. Os pontos que dependem de validação contábil estão nas PENDÊNCIAS 1, 28, 48 e 58.

### A2: navegadores (§2)

Fluxo completo (203 verificações) em cada navegador, com Playwright 1.65.3, instalado localmente com autorização:

| Navegador | Versão | e2e | Observação |
|---|---|---|---|
| Chromium | 159.0.8154.6 | 203/203 | UX 681/0 |
| Google Chrome | 158.0.8127.108 | 203/203 | UX 681/0. Também é o navegador padrão das baterias |
| Microsoft Edge | 158.0.4370.61 | 203/203 | UX 681/0 |
| Firefox | 159.0 | 203/203 | UX 681/0 |
| WebKit | 27.2 | 203/203 | UX 681/0. **Não é o Safari.** O teste físico em iPhone e iPad continua pendente |

Durante a A2 foram corrigidas duas instabilidades dos próprios testes, sem afrouxar nenhuma verificação:
- **WebKit:** o teste esperava qualquer `select`; passou a esperar o `select` do conteúdo da tela.
- **Firefox:** o teste calculava a posição das datas sobre o texto já aparado; passou a calcular sobre o texto original.

### A3: revisão independente (§3)

Um agente separado, sem acesso ao contexto do desenvolvimento, revisou o código e reproduziu cada achado com scripts próprios. Foram cinco rodadas: uma revisão completa e quatro conferências das correções, cada uma depois de correções significativas.

**1ª rodada (sobre a BETA 0.8 com as correções da A1):** 1 Crítica, 7 Altas, 11 Médias, 10 Baixas e 8 achados plausíveis.

| # | Gravidade | Achado | Situação |
|---|---|---|---|
| 1 | Crítica | Cookie ou URL malformados derrubavam o servidor com uma única requisição anônima | Corrigido: 400, o servidor continua no ar |
| 2 | Alta | Corrigir a admissão duplicava os períodos aquisitivos | Corrigido; a regressão R1 foi corrigida na 2ª rodada |
| 3 | Alta | IDOR na gravação da avaliação observada (avaliador de outra loja, autoria falsificada) | Corrigido: 404, exige o mesmo autor |
| 4 | Alta | Alertas sem escopo de loja; alerta vermelho "resolvido" sem justificativa e nunca reaberto | Corrigido: escopo, justificativa e reabertura automática |
| 5 | Alta | Avaliador via a autoavaliação e avaliava a si mesmo | Corrigido: comparativo só para a gerência; ninguém avalia a si mesmo |
| 6 | Alta | Sem redefinição de senha; troca obrigatória só no navegador | Corrigido: redefinição pela administração; troca exigida no servidor |
| 7 | Alta | Era possível ficar sem nenhum administrador | Corrigido: 409 |
| 8 | Alta | Campo `hoje` no corpo contornava o prazo legal de comunicação | Corrigido: a data vem só do servidor |
| 9–19 | Média | Fracionamento e abono, modelos `.xlsx/.csv` com 404, endereço público fixo, fórmula em CSV, carreira alterada pelo cadastro, alertas que nunca se encerravam, exportação do titular incompleta, importador legado, cópia sem cifra após restauração, colaboração com data futura, gerente sem loja | Corrigidos. O #16 foi documentado como migração inicial (`REGRAS_DE_NEGOCIO.md`). O #15 e o #19 foram completados na 2ª rodada |
| 20–29 | Baixa | Erros 500 em entradas inválidas, datas em UTC, feriados não renovados, certificado com data futura, sessões após troca de senha, conteúdo sem restrição, notificação a desligados, detalhe de treinamento, validação de configuração, documentação | Corrigidos |
| 30–37 | Plausíveis | Login sem limite por IP (#30), DSR fixo no domingo (#32), pedidos durante a restauração (#33), prova sem tempo (#34), descompactação de `.xlsx` (#35), gerente gerando prova para si (#36), cobertura do teste de IDOR (#37) | #30 corrigido na 2ª rodada; #36 corrigido; #37 ampliado; #32–#35 registrados nas PENDÊNCIAS 58–61 |

**2ª rodada (sobre o commit `78d2bad`):** 25 achados confirmados como corrigidos. Achados novos:

| # | Gravidade | Achado | Correção (commit `a13a195`) |
|---|---|---|---|
| R1 | **Alta** (regressão) | Corrigir a admissão apagava sem aviso um período com direito adquirido, quando ele se sobrepunha a um período com férias | A alteração passou a ser recusada (409), com orientação para conferir com o escritório contábil. Nenhum período é perdido |
| N1 | Média | Exportação do titular sem as respostas das provas, as revisões, a elegibilidade e a agenda como responsável | Incluídos |
| N2 | Média | Gerente ou avaliador antigo sem loja via todas as lojas | Sem loja vinculada = nenhuma loja (403) |
| N3 | Média | `dsrDiasSemana: []` desligava a verificação do art. 134 §3 | Exige pelo menos um dia |
| N4 | Baixa | Erro interno de JSON aparecia como 400; gatilho de imutabilidade aparecia como 500 | JSON tratado na origem; gatilho responde 409 |
| N5 | Baixa | Feriado nacional excluído era recriado pela rotina diária | A exclusão é respeitada; o cadastro manual a desfaz |
| N6 | Baixa | Admin que redefinia a própria senha era desconectado | Recusado: use "Trocar senha" |
| N7 | Baixa | Alerta vermelho "em andamento" sem comentário | Mantido: assumir um alerta não o encerra; resolver ou descartar continua exigindo justificativa |
| #30 | Média (Alta com acesso pela rede) | Bloqueio só por conta: qualquer pessoa na rede mantinha o admin bloqueado; o scrypt em rajada travava o servidor | Limite por aparelho (20) e por login no mesmo aparelho (5), conferido antes do scrypt; a conta só bloqueia com 50 falhas |

**3ª rodada (sobre o commit `a13a195`):** R1, N1 a N6 e #30 confirmados como corrigidos. Achados novos:

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| R1b | **Alta** | O 409 da admissão mandava importar os períodos corretos. A importação aceitava períodos sobrepostos, e o caminho sugerido inflava o saldo (de 60 para 210 dias no teste) | A importação recusa período sobreposto a outro importado ou com férias, e também linhas sobrepostas no mesmo arquivo. Um calculado sem férias é substituído. O texto do 409 não sugere mais a importação. O realinhamento de férias virou decisão contábil (PENDÊNCIA 65) |
| R1c | Média | Férias canceladas travavam a correção da admissão | Na 4ª rodada, ignorar as canceladas causou a regressão R1d. Elas voltaram a proteger o período, e o caso foi para a PENDÊNCIA 65 |
| L1 | Média (Alta atrás de proxy) | 20 erros de terceiros num aparelho compartilhado bloqueavam todos os logins dele, e a redefinição não liberava | Quem já entrou do aparelho continua entrando; a redefinição libera o aparelho. Proxy documentado como fora do escopo da RC1 |
| N2b | Baixa | Gerente sem loja via telas com erro | Cartão único explicando a situação |

**4ª rodada (sobre as correções da 3ª):** R1b e N2b confirmados como corrigidos; L1 corrigido em parte, de forma aceitável. Achados novos:

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| R1d | **Alta** (regressão do R1c) | Com férias canceladas, a admissão era aceita, mas a sincronização mantinha o período antigo. O prazo concessivo ficava errado, sem aviso | A correção volta a ser recusada (409), coerente com a sincronização. Caso registrado na PENDÊNCIA 65 |
| R1e | Média | A importação apagava também o período calculado vizinho, inclusive o período em curso | Só é substituído o calculado do mesmo ano aquisitivo (mais da metade dos dias em comum) |
| R1f | Baixa | Relatório com "fim = dia do aniversário" (1 dia em comum) era recusado | 1 dia em comum passou a ser aceito |
| L1b | Baixa | Um login válido zerava o contador do aparelho, o que permitia anular o teto | O login válido não zera mais o contador |

**5ª rodada (conferência final):** ver §4.

Cada achado corrigido tem um teste que reproduz o cenário de falha (`revisao_independente.test.js`, 20 testes).

### Demais seções

- **§4 e §5:** banco de questões reescrito (97 de atendimento, 20 de cultura, 6 de autoconhecimento), com objetivo, explicação das alternativas incorretas e referência. As versões anteriores ficam preservadas e as provas já aplicadas não mudam. A geração das provas controla repetição e exposição. Tudo continua em **rascunho**, aguardando aprovação pedagógica.
- **§6:** Marco Zero e metodologia de autoconhecimento preservados. Um teste novo comprova que o IAP não entra em carreira, IEM, Evolution, equipes nem provas.
- **§7:** procedimento da chave de backup (`ferramentas/chave_backup.js`: impressão digital, gerar, listar, conferir). O sistema se recusa a criar uma chave nova quando já existem backups. Testes cobrem: chave errada, backup corrompido, restauração interrompida com reversão e área temporária apagada após o sucesso.
- **§8:** Windows Server 2016 investigado com fontes oficiais (`INSTALACAO.md` §11). **A compatibilidade não foi declarada.** O suporte estendido termina em 13/01/2027; a recomendação é não usá-lo em produção.
- **§9:** lançadores com mensagens e códigos de saída para porta ocupada, base danificada ou incompatível e separação de ambientes. O reset da demonstração só acontece com evidências (marcador do ambiente, ou senhas e nomes fictícios) e guarda uma cópia antes de apagar.
- **§10:** escritas concorrentes medidas (ver §2).
- **§12:** roteiro único de homologação A–G (`ROTEIRO_HOMOLOGACAO.md`).

## 4. Revisão final (5ª rodada)

O revisor confirmou que R1d, R1e, R1f e L1b estão resolvidos. R1b continua resolvido com o limiar de 1 dia. Nos deslocamentos de 10, 100, 180 e 185 dias e no período prorrogado, o saldo não infla. **Conclusão do revisor: nenhum achado Crítico ou Alto em aberto; nada impede a RC1.**

Pontos que restaram:

| # | Gravidade | Achado | Tratamento |
|---|---|---|---|
| N7 | Média | Um período importado curto, contido num período calculado com início diferente, somava um segundo saldo (de 60 para 90 dias) | Corrigido depois da 5ª rodada: o caso é recusado na prévia. Há teste de regressão |
| N8 | Baixa | Com deslocamento acima de meio ano, a substituição troca os anos aquisitivos, mas o total de dias continua correto | PENDÊNCIA 67 |
| N9 | Baixa | Período que começa antes da admissão era aceito sem aviso | Corrigido: aviso na prévia |
| — | Limitação aceita | Os limites de login ficam em memória, e a RC1 vale só para servidor na rede local, sem proxy | PENDÊNCIA 57 e `INSTALACAO.md` §10 |

## 5. Decisão sobre "Plataforma Mundial 1.0 RC1" (§14)

Os critérios tecnicamente viáveis que faltavam na BETA 0.8 agora estão atendidos:

1. **Auditorias dedicadas** de escala, cadastro, histórico e férias (A1).
2. **Navegadores:** Chromium, Chrome, Edge, Firefox e WebKit automatizados, com as versões registradas (A2).
3. **Revisão independente,** com nova revisão após as correções significativas e nenhum achado Crítico ou Alto em aberto (A3).

Continuam válidos todos os critérios já atendidos na 0.8: matriz atualizada; fluxos, regressão e segurança aprovados; backup e restauração comprovados; documentação e limitações explícitas.

**Pendências que não impedem a RC1, mas bloqueiam a operação real** (`PENDENCIAS.md`):
- testes físicos (Safari, tablets, impressão);
- aprovação pedagógica;
- validação trabalhista dos parâmetros;
- servidor definitivo e HTTPS real;
- guarda da chave de backup;
- credenciais de integrações.

## 6. Garantias verificadas

- As chaves de armazenamento da escala, o `index.html` e a `main` não foram tocados.
- Nada foi aprovado automaticamente. O conteúdo preliminar e as questões continuam em rascunho, e treinamentos nunca são concluídos sozinhos.
- Não há ranking individual público. Ausência de dado não vira zero.
- Na produção, senhas de demonstração são recusadas e não há dados fictícios.
- O repositório não contém dados pessoais, credenciais, chaves ou assinaturas, e `plataforma/dados/` fica fora do Git. As capturas ficam em `testes/capturas/`, que é ignorada pelo Git.
- Nenhuma mensagem real foi enviada, nenhum serviço foi contratado e nada foi implantado.
- A RC1 não autoriza a produção.

## 7. Commits do ciclo RC1

- `050e2aa`: §1, §4 e §5.
- `44c3929`: §9.
- `78d2bad`: §2, §3, §7, §8 e §10.
- `a13a195`: correções da 2ª rodada do §3.
- Commit final de documentação e versão: ver `STATUS.md`.
