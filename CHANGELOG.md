# Changelog — Escala Rotativa 5×2

## 2.70 — 30/12/2026 — Feriado + DSR e impressão de vários meses

Base: 2.69 (tag `escala-2.69`, ponto de recuperação). Mesmo endereço e mesma chave de armazenamento; regras, cálculos, cadastros, horários e backups sem mudança.

- **🌴 Feriado + DSR:** quando a folga rotativa coincide com um feriado, o dia mostra os nomes dessas pessoas (um por linha) no calendário da tela, no calendário impresso, na lista do mês, na lista de folgas por funcionário e no calendário individual (H🌴), nas duas lojas. Só identificação: não gera 3º DSR, não desloca o rodízio e não altera escalas aprovadas. Fechamento para compensação mantém a identificação própria. Feriado continua em azul.
- **Títulos compactos** do feriado no calendário (nome completo na dica).
- **Células do mesmo tamanho** no calendário da tela; com muitos nomes, "+N" e a lista completa ao tocar no dia.
- **Impressão A4:** um mês por folha, linhas iguais, tamanho dos nomes ajustado ao mês (duas colunas quando são muitos), sem cortar nem omitir nomes e sem folha em branco, inclusive em períodos de vários meses. Sem novo botão nem nova modalidade.
- Testes: `testes/v270_testes.py` (dados fictícios); v257 R3 e v269 V1 ajustados.

## 2.69 — 30/12/2026 — Cadastro em ordem alfabética

Base: 2.68 (tag `escala-2.68`, ponto de recuperação). Mesmo endereço, mesma chave de armazenamento; backups existentes continuam valendo.

- **Quadro de funcionários (aba Equipe e setores) em ordem alfabética** pelo nome completo, nas duas lojas, inclusive após incluir, editar ou excluir alguém.
- Só a exibição muda: a ordem gravada (que define o rodízio), setores, duplas e escalas não são alterados.
- Testes: `testes/v269_testes.py` (dados fictícios).

## 2.68 — 29/12/2026 — Loja 2 e gestão centralizada

Base: 2.67 (tag `escala-2.67`, ponto de recuperação). Mesma aplicação, mesmo endereço e mesma chave de armazenamento.

- **Duas lojas, bases independentes:** seletor **Loja 1 / Loja 2** no cabeçalho (loja ativa em destaque; abre sempre na Loja 1). Cada loja tem seus funcionários, cargos, setores, equipes de intervalo, horários, rodízio, férias, ausências, escalas e relatórios.
- **Migração sem conversão:** os dados da 2.67 continuam exatamente como estavam e passam a ser a Loja 1. A Loja 2 fica num bloco separado da mesma base.
- **Cadastro único** para as duas lojas: feriados, fechamentos, horários especiais e limite legal da CCT. Funcionamento, horários gerais, cobertura e setores são de cada loja. A Loja 2 começa com os horários gerais aprovados da Loja 1 (42h00 no sábado longo e no curto).
- **Rodízio individual da Loja 2 (setor Vendas):** uma folga por dia a partir de segunda (4 pessoas: seg–qui; 5: seg–sex); cada pessoa anda um dia por semana e a última volta para segunda. Quem entra começa um ciclo novo na semana de entrada. Feriados, fechamentos, férias e ausências não deslocam o ciclo. Acima de 5 participantes: alerta, sem regra automática. Ajustes manuais preservados.
- **Folga fixa aos sábados** (setor próprio da Loja 2) para quem tem horário próprio, fora do rodízio.
- **Backup único** com as duas lojas identificadas. Restaurar as duas, só a Loja 1 ou só a Loja 2. Backup anterior à 2.68 restaura só a Loja 1 e mantém a Loja 2. Arquivo "somente Loja 2" nunca altera a Loja 1.
- **Relatórios e CSV** com a loja no cabeçalho e no nome do arquivo; legenda e filtros mostram só os setores da loja ativa.
- Nomes reais da Loja 2 só na base privada (fora do repositório).
- Testes: `testes/v268_testes.py` (32 verificações, dados fictícios) + regressão completa da Escala.

## 2.67 — 29/12/2026 — Ajustes de apresentação e impressão

Base: 2.66 (tag `escala-2.66`, ponto de recuperação). Gerador de escalas, cálculos de jornada e regras de negócio sem mudança. Nenhuma chave de armazenamento mudou; os dados de cada aparelho continuam valendo, sem nova importação.

- **Imprimir e exportar reorganizada:** escolha entre **Mês completo** e **Período personalizado**, aparecendo só os campos da opção escolhida; campos De e Até alinhados, com a mesma altura e largura. Estabelecimento e filtro por setor preservados.
- **Escolha do relatório:** Calendário de folgas (padrão), Lista de folgas por funcionário ou Ambos. Um só botão Imprimir respeita a modalidade, o período e o setor. Exportar CSV preservado.
- **Calendário impresso como na tela:** marca 🌴 e um nome por linha (sem vírgulas), sem cortar nomes; feriados, domingos e fechamentos continuam identificados. Diagramação A4 mais compacta: um mês de seis semanas cabe numa folha, sem página em branco no fim; sem fundos coloridos (economia de tinta).
- **Nome de exibição (opcional) no cadastro:** sem ele, o calendário usa o primeiro nome; nomes iguais ganham o sobrenome necessário (ou o nome completo). Pode ser editado (apelidos). Calendário na tela e impresso usam o nome de exibição; cadastro, lista individual de folgas e CSV usam o nome completo. Alterá-lo não muda folgas, setores, duplas, horários nem histórico.
- Testes: `testes/v267_testes.py` (30 verificações, dados fictícios); v256, v258 e v261 ajustados à escolha do relatório; v250 e v257 ao novo rótulo 🌴 Folga.

## 2.66 — 29/12/2026 — Jornada contratual livre e cores Ótica Mundial (60-30-10)

Base: 2.65 (tag `escala-2.65`, ponto de recuperação). Nenhuma chave de armazenamento mudou.

- **Jornada semanal contratual de preenchimento livre** (horas e minutos: 42h00, 40h30, 35h00…). Padrão 42h00 para novos cadastros; jornadas já gravadas não mudam. Acima de 44h00 é recusada (limite da Constituição).
- **Três referências separadas** no cadastro e no quadro: **Contratual** (da pessoa), **Calculada pela escala** (dias trabalhados × horário de cada dia, sábado longo e curto) e **Referência da CCT** (42 h no período). Escala igual à contratual aparece como "✓ cumpre a contratual".
- **Alertas:**
  - Abaixo da contratual ou da referência da CCT: só aviso, sem débito automático e sem bloquear geração ou aprovação.
  - Acima da contratual: aviso para conferir o horário.
  - Acima do limite legal ou convencional: alerta próprio, que continua valendo mesmo com jornada contratual diferente.
  - Horário próprio passa a ser somado dia a dia, com o sábado do cadastro incluído (antes: horas do dia × dias).
- **Cores Ótica Mundial 60-30-10** (só na tela; a impressão não muda):
  - 60% off-white `#F4F1EA` nos fundos.
  - 30% azul Mundial `#172D4D` no cabeçalho, títulos, botões principais, seleção e texto.
  - 10% dourado `#B58A45` só em detalhes (linha do cabeçalho, selo da versão, marca de folga, marcador de hoje); texto dourado usa `#7A551F`.
  - Calendário: trabalho em off-white; folga em azul claro com marca dourada; domingo, feriado e fechamento em azul Mundial; vermelho só em aviso.
  - Setores: etiqueta e ícone, sem cor própria.
  - Contraste conferido automaticamente em todas as abas (WCAG AA).
- **Referências de aplicativos de escala:** marcador do dia de hoje no calendário; abas fixas no topo ao rolar (PC/tablet); no celular as abas quebram em duas linhas e a aba ativa fica sempre visível.
- **Correção:** no celular, o quadro de funcionários mostrava nome, botões e horário espremidos letra por letra (vinha da 2.64). Agora o rótulo fica em cima e o conteúdo usa a largura toda.
- **Testes:**
  - `testes/v266_testes.py` (20 verificações).
  - Testes antigos ajustados ao campo livre e às novas cores.

## 2.65 — 29/12/2026 — Uma única conta de jornada, horários gerais definitivos e "Copiar para Seg–Sex"

Base: 2.64 (tag `escala-2.64`, ponto de recuperação). Nenhuma chave de armazenamento mudou.

- **Jornada semanal com uma única conta:**
  - Cadastro, quadro de funcionários, ajuste manual e Conferir jornadas usam a mesma função: dias efetivamente trabalhados × horário de cada dia, com o sábado (longo ou curto) incluído. Considera setor, folga do setor, equipe de almoço/jantar e horário próprio.
  - Acabou a estimativa "horas do dia × dias", que mostrava 46h15 quando o certo era 42h00.
  - O cadastro e o quadro mostram as referências da semana de **sábado longo** e de **sábado curto** (semanas sem feriado) e, havendo escala salva, a jornada prevista da semana consultada (avisa quando a semana tem feriado). Atualiza na hora ao mudar horário, equipe, setor ou cargo.
- **Horários gerais pré-preenchidos** (só quando a loja ainda não tem horários salvos; tudo editável):
  - Sábado longo: seg–sex 08:00–18:00, almoço Eq. 1 11:00–12:15 e Eq. 2 13:00–14:15 (8h45/dia) + sábado 09:00–17:00, almoço 11:00–12:00 e 13:00–14:00 (7h00) = **42h00**.
  - Sábado curto: seg–sex 08:00–18:15, almoço Eq. 1 11:00–12:00 e Eq. 2 13:00–14:00 (9h15/dia) + sábado 08:00–13:00 só com o lanche pago de 15 min (5h00) = **42h00**.
- **Botão "Copiar para Seg–Sex"** (substitui "Copiar p/ dias abertos" e "Copiar da tabela de cima"): copia entrada, saída, almoço e jantar só de segunda a sexta. Sábado, domingo, a outra semana-modelo e os períodos especiais nunca mudam.
- **Legibilidade:** quadro de totais da semana com texto escuro e maior; "Excluir" afastado de "Editar" no quadro.
- **Testes:** `testes/v265_testes.py` (21 verificações) + regressão.

## 2.64 — 29/12/2026 — Horário no próprio cadastro e quadro de funcionários mais prático (correções da 2.63 no uso real)

- **Horário de trabalho no cadastro do funcionário:**
  - Escolha entre "horários gerais da equipe" ou "horário próprio" (entrada, saída, almoço ou intervalo em minutos).
  - Grava os mesmos dados da aba Horários e regras: alterar num lugar muda no outro (antes era preciso fazer duas vezes).
  - Cadastros antigos que tinham horário próprio gravado mas seguiam os horários gerais agora mostram claramente qual horário vale.
  - Pessoa ainda sem horário pode ser editada normalmente; horário incompleto é recusado com mensagem clara.
- **Quadro de funcionários:**
  - **Editar** e Excluir ao lado do nome. Antes, ficavam numa coluna fora da tela.
  - A coluna "Horário e jornada" mostra o horário que vale de fato. A semana aparece como estimativa; a conta exata fica em Conferir jornadas.
- **Painel de setores:** os nomes das pessoas nas duplas estavam ilegíveis (texto claro sobre fundo claro) e agora aparecem.
- **Testes:**
  - `testes/v264_testes.py` (16 verificações).
  - Regressão do que mudou: v236, v261, v262, v263, e2e e tamanhos de tela.

## 2.63 — 29/12/2026 — Equipe primeiro, cargos editáveis e importação completa da configuração

Base: 2.62 (tag `escala-2.62`, ponto de recuperação). Nenhuma chave de armazenamento mudou.

- **Abas reorganizadas:** **Equipe e setores** → **Horários e regras** → **Escala e conferência** → ⚙ Configurações. O app abre na aba Equipe e setores. Depois de gerar um período, ele continua levando ao calendário.
- **Cargos:**
  - Incluir (já existia) e agora também **renomear**: funcionários, mínimos de cobertura e equipes acompanham o novo nome; as escalas salvas não mudam.
  - Gerente e Sub Gerente não podem ser renomeados (são usados na regra da gerência).
- **Importação completa da configuração** (arquivo privado, sem nomes no código), no topo da aba Equipe:
  - Cria a lista de cargos do arquivo.
  - Pessoas novas entram com cargo, horário e equipe de intervalo do arquivo, quando informados.
  - Quem já está cadastrado pode ter cargo, horário e equipe atualizados conforme o arquivo. Cada mudança aparece na prévia ("Atualiza: …") e pode ser desmarcada.
  - As equipes de almoço e jantar de quem já existe são preservadas, salvo quando o arquivo as informa.
- **Escala já salva a partir da data de início** (ex.: janeiro):
  - A importação mostra quantas semanas existem (com ajustes manuais e divulgação) e **exige confirmar a substituição**.
  - Ao aplicar, as semanas são refeitas pelas regras dos setores, na hora. Antes, eram refeitas sem aviso no carregamento seguinte.
  - "Desfazer configuração de setores" restaura cadastro, cargos e essas semanas.
- **Testes:**
  - `testes/v263_testes.py` (24 verificações, nomes fictícios).
  - v261 (N1, N2) e v262 (V1) atualizados para a nova ordem das abas e a nova versão.

## 2.62 — 29/12/2026 — Calendário único da Loja 1 com setores e regras de folga por setor

Base: 2.61 (`2770c71`). Nenhuma chave de armazenamento mudou. Antes da data de início (04/01/2027) vale o rodízio anterior, sem mudança.

- **Setores e regras** (o ciclo é calculado pela data, em semanas desde o início):
  - **Balcão e Caixa:** fila de 5 equipes de folga, de segunda a sexta. A dupla folga junta; a cada semana cada equipe anda um dia (sexta volta para segunda). Sábado todos trabalham.
  - **Ótica:** dupla alternando segunda e terça; **Relojoaria:** dupla alternando segunda e quinta. Invertem toda semana; sábado os dois trabalham.
  - **Ourivesaria:** folga fixa sábado e domingo.
  - **Financeiro:** sem rotação automática (proposta inicial sábado + domingo, editável em "Ajustar folgas"). Alerta 🔴 sem dois descansos e alerta acima de 42 h.
  - Domingo continua o 1º DSR de todos.
- **Feriado, loja fechada, férias e exceção manual não deslocam nenhum ciclo.** Feriado no dia da folga não gera 3º DSR; nunca há compensação automática.
- **Ajustar folgas para quem tem setor:**
  - **Somente nesta semana:** exceção pontual; o ciclo não muda.
  - **Nesta semana e nos próximos rodízios:** muda de forma permanente a equipe de folga (Balcão e Caixa) ou o dia na dupla (Ótica e Relojoaria). Inclui prévia, recálculo das semanas seguintes salvas e desfazer. Gerente e Sub Gerente nunca ficam na mesma equipe.
  - Ourivesaria e Financeiro não têm rodízio: só nesta semana (ou pelo cadastro).
- O painel antigo "Grupos de folga (rodízio)" some sozinho quando as regras por setor já valem para todos (a partir da data de início).
- **Validação nas semanas por setor:**
  - Gerente e Sub Gerente de folga no mesmo dia **bloqueia**.
  - Cobertura por cargo, equipes de intervalo e dias sem folga viram aviso 🟡.
  - Novo alerta de cobertura mínima por setor (mínimo configurável; Ótica e Relojoaria = 1).
  - Quem está sem horário cadastrado gera alerta 🔴.
- **Cadastro:** campo **Setor** e **Posição no ciclo** (equipe de folga ou dia da dupla); selo do setor na lista da equipe.
- **Painel "Setores e regras de folga"** (aba Equipe): data de início, regras, membros, mínimos e prévia das duas primeiras semanas.
- **Importar configuração de setores (arquivo JSON):** os nomes ficam num arquivo privado, nunca no código.
  - Nome igual (sem acento ou caixa) casa sozinho. Parecido ou apelido vira sugestão ⚠, que precisa ser confirmada. Inexistente: "cadastrar como nova" ou "não aplicar". Nunca duplica.
  - **Exige o backup JSON exportado** (sem alterações depois dele) antes de aplicar.
  - Pessoa nova entra na escala só a partir da data de início, sem invalidar semanas salvas.
  - **"Desfazer configuração de setores"** restaura cadastro e cargos; as escalas salvas não são apagadas.
- **Calendário:** filtros por setor, equipe (folga ou intervalo) e funcionário; cor do setor nos nomes e nos cartões; legenda.
- **Impressão:** completa (com a sigla do setor em cada nome) ou só de um setor.
- **CSV:** coluna **Setor** acrescentada no fim; as 12 colunas atuais foram mantidas.
- **Lembrete de backup:** faixa visível quando há alteração ainda não exportada neste aparelho, com o botão "Exportar backup agora".
- Cartão da pessoa: o intervalo de quem segue o horário da loja aparecia como "NaNhNaN"; agora mostra o intervalo efetivo.
- **Testes:**
  - `testes/v262_testes.py` (69 verificações, nomes fictícios).
  - `v236_testes.py` atualizado para a navegação da 2.61 (regra da semana parcial em ⚙ Configurações; tela inicial = calendário): 29/29.
  - v258/v259/v260 dependem da data (cenários de dezembro/2026): com o relógio do navegador em 18/12/2026 passam 45/45, 31/31 e 26/26, igual à 2.61.
  - `v261_testes.py` passou a fixar o relógio em 21/12/2026. Os cenários do Natal dependiam da data: depois de 27/12 a correção, que só vale de hoje em diante, não se aplica mais à semana do Natal.

## 2.61 — 21/12/2026 — Kaizen: Natal sem expediente (causa raiz), navegação em três abas, ajuste permanente de folgas e conferência sem falsos positivos

Problemas reproduzidos numa cópia privada do backup real (fora do repositório).

- **Natal com expediente — causa raiz corrigida:**
  - A opção antiga "Permitir expediente em feriados nacionais" (`allowNationalHolidayWork`), cuja redação parecia uma regra de segurança, abria **todos** os feriados nacionais. Com ela marcada, 25/12 aparecia como dia normal ("8 trabalhando, 2 de folga").
  - `keepOpen` também reabria a data no calendário.
  - Agora feriado é sempre sem expediente. Só abre numa data específica marcada como "Todos trabalham", com a confirmação da autorização dos sindicatos (CCT, cl. 28-A §7º). A opção antiga foi retirada da tela e é desligada uma vez, com registro.
  - Jornada salva em feriado nacional futuro: só a célula da data passa a "sem expediente", com cópia de segurança. O rodízio e os demais dias não mudam. Vale também para backup importado.
  - Jornada que restar num dia fechado aparece como **divergência** ("⚠ N com jornada — corrigir"), com o botão "Corrigir: sem expediente" e o desfazer. A semana não fica mais escondida.
- **Calendário coletivo:**
  - 25/12 = "Feriado nacional — Natal"; 26/12 = "Fechado — compensação de horas"; 27/12 = "Descanso semanal geral".
  - Dias de fechamento não mostram contador nem lista de folguistas.
  - Quem tinha a folga rotativa no feriado aparece como "Feriado nacional — Natal (coincidiu com a folga rotativa; não gera 3º DSR)". O termo "Feriado + DSR" saiu das telas, da impressão e do CSV.
- **Navegação:**
  - Três abas: **Escala** (Calendário — tela inicial —, Gerar e aprovar, Conferir jornadas, Imprimir e exportar), **Equipe** e **Horários**.
  - ⚙ Configurações discreto: lei, calendário da CCT, funcionamento, cobertura, backup e recuperação.
  - Barra "passo a passo" removida.
  - Impressão e CSV num só lugar, por mês ou por período.
- **Ajustar folgas** (botão destacado no calendário; toque no dia ou na folga da pessoa):
  - Transferir ou trocar, **somente nesta semana** ou **nesta semana e nos próximos rodízios**.
  - O permanente muda a composição dos grupos, e a folga continua rodando pelos dias, sem virar dia fixo. As semanas seguintes salvas são recalculadas; as anteriores e o histórico não mudam.
  - Prévia com cobertura, jornada, semanas afetadas, ajustes manuais substituídos e semanas já divulgadas. Desfazer restaura grupos e semanas.
  - Gerente e Sub Gerente continuam sem folgar juntos; nenhuma nova restrição fixa.
  - **Folgas passadas e semanas antigas (correção após o teste da loja):** o ajuste agora funciona também nas semanas passadas, nas datas guardadas de uma geração anterior e nos dias que já passaram (inclusive sábado). Cobertura mínima por cargo e equipes de intervalo viram aviso 🟡 e não bloqueiam; só Gerente + Sub juntos bloqueia. O ajuste aceito com aviso é mantido (a semana não é gerada de novo). O permanente nunca reescreve semanas passadas.
  - Data salva fora do período selecionado: o detalhe do dia orienta a marcar "Mostrar escalas fora do período", em vez de dizer "sem escala".
- **Conferência de jornadas:**
  - Falso positivo corrigido: a janela especial de dezembro **amplia** a normal. O horário normal (ex.: 08:00–18:15) num dia de horário especial não é mais 🔴. Só 24 e 31/12 têm a janela restrita (9h–16h).
  - 🔴 irregularidades e 🟡 pontos de atenção são contados separadamente.
  - Ocorrências iguais aparecem agrupadas, com as datas e os detalhes abertos por pessoa.
  - Divulgação registrada à parte ("Escala do mês divulgada em"); salvar não conta como divulgar, e a alteração depois da divulgação é sinalizada.
  - Saldo do período especial sem débito: dia mais curto não desconta, e o saldo nunca fica "devendo à loja".
- **Mantido:** feriado coincidente com a folga sem 3º DSR; feriado fora da folga = dois DSR + feriado; rodízio sem mudança automática; alerta jurídico das cláusulas divergentes; horário especial de dezembro; compensações de 26/12/2026 e 08/02/2027.

## 2.60 — 19/12/2026 — Calendário oficial da CCT e horário especial adotado pela Mundial

Regras revisadas pelo Fabiano em 19/12/2026. Datas conferidas no PDF da CCT (cl. 28-A, pág. 8 e 9).

- **Calendário de nov/2026 a out/2027:**
  - Entram os sábados de novembro (07 e 14/11/2026, das 9h às 17h) e os feriados nacionais desde 02/11/2026.
  - O calendário da CCT lista todas as datas, inclusive as que já passaram (em cinza).
- **Feriados × pontos facultativos:**
  - Segunda de Carnaval e Corpus Christi (fora de Cornélio Procópio) aparecem como "ponto facultativo", e a Páscoa como "data comemorativa".
  - O Paraná não tem feriado estadual civil: 19/12 não é feriado (Lei estadual 18.384/2014).
  - Os feriados municipais seguem a lista da CCT para Cornélio Procópio.
- **Horário especial adotado pela Mundial:**
  - Nas datas especiais vale a janela da CCT (limite máximo).
  - Para as escalas novas, o período especial já vem configurado: é o horário normal levado para dentro da janela, com a mesma duração e os intervalos deslocados. Em 24 e 31/12, das 9h às 16h.
  - Escala já salva não muda sozinha: o calendário oferece "Usar horário especial", com confirmação.
  - Quem tem horário individual no cadastro é ajustado manualmente.
  - O domingo de abertura facultativa (20/12) fica fechado por padrão.
- **Feriado + DSR:**
  - A folga rotativa que cai no feriado aparece como "Feriado + DSR" (sem 3º DSR). Feriado fora da folga = três dias sem trabalho.
  - O rodízio não é transferido.
- **Fechamento para compensação na folga rotativa:** a compensação não é presumida. Aparece 🟡 para o financeiro conferir.
- **Classificação única em toda a aplicação:**
  - DSR, folga rotativa, feriado, Feriado + DSR, fechamento para compensação, horário especial ("Trabalha — horário especial (CCT)"), férias e afastamentos.
  - Vale para a grade, o calendário, o quadro individual, a impressão, o CSV e o relatório de horas.

## 2.59 — 19/12/2026 — Datas da CCT corrigidas e dias diferenciados (pedido do financeiro)

Datas conferidas diretamente no PDF da CCT 2026/2027 (cl. 28-A, itens 1 a 3). O PDF fica fora do repositório.

- **Natal (25/12/2026) como feriado nacional:**
  - Aparece como feriado na grade, no calendário, no quadro individual, na impressão, no CSV e no relatório de horas.
  - Quem tinha a folga rotativa nesse dia aparece como "Feriado — coincidiu com a folga rotativa (não gera 3º DSR)".
  - Antes, essas pessoas apareciam só como "Folga", e no CSV quem estava dispensado pelo feriado não aparecia.
- **26/12/2026 como compensação de horas (sem expediente):** a Mundial usou horário especial em dezembro/2026, então valem as compensações da CCT para Cornélio Procópio: 26/12/2026 e 08/02/2027.
- **Feriados e fechamentos da CCT integrados:**
  - Os feriados municipais de Cornélio Procópio (02/01, 09/02, 15/02 e 27/05/2027) e as compensações entram na escala sem precisar clicar em "Aplicar".
  - Os feriados nacionais da vigência aparecem no calendário da CCT para conferência.
  - Se o gestor desfizer ou mudar a regra de uma data, ela não volta sozinha.
- **Escalas aprovadas preservadas:**
  - Numa escala já salva, só muda quem estava "Trabalha" na própria data, que passa a "sem expediente".
  - O rodízio, as folgas e os outros dias não mudam.
  - A semana não é gerada de novo; uma cópia de segurança é guardada e a mudança fica registrada.
  - Datas já passadas não são reescritas.
- **Feriado × DSR × folga rotativa × compensação:**
  - Cada dia tem um nome próprio: H = feriado, D = DSR (domingo), F = folga rotativa (segundo dia de folga) e C = compensação.
  - No CSV, a coluna "Situação" usa esses nomes, e há uma coluna nova, "Data especial".
  - O relatório de horas conta à parte os feriados na folga rotativa e as compensações.
- **Regra mantida:** feriado que coincide com a folga não gera um terceiro DSR. A divergência na redação da CCT continua sinalizada para confirmar com os sindicatos.

## 2.58 — 18/12/2026 — Adequação à CCT 2026/2027 do comércio (Cornélio Procópio)

Regras decididas pelo Fabiano em 18/12/2026, a partir do quadro CCT × aplicação. O PDF da CCT fica fora do repositório.

- **Jornada:**
  - 42 h por semana de referência a partir de 16/12/2026, sem aplicação retroativa: 14 e 15/12 seguem a regra anterior. A transição legal para 40 h, em 16/12/2027, foi mantida.
  - Até 9h15 por dia é jornada normal; o que passar disso é hora extra (cl. 28ª §3º-A e 22ª).
  - Semana abaixo de 42 h é mostrada sem débito (cl. 28ª §3º-B e §4º).
- **Lanche de 15 min (cl. 23ª):** conta como trabalho. Exemplo: sábado de 09:00 às 14:00 com lanche = 5h00.
- **Intervalos:** campo zerado ou vazio significa que não há intervalo (nada é presumido). Os alertas seguem a CCT:
  - 🔴 sem intervalo acima de 6 h;
  - 🔴 intervalos acima de 2 h;
  - 🟡 intervalo abaixo de 1 h (só com acordo escrito);
  - 🟡 almoço + jantar (jornada contínua, cl. 28.1 §8º);
  - 🟡 trabalho após 19h30 (cl. 24ª).
- **Janela da CCT (cl. 28ª §3º):**
  - Segunda a sexta, das 8h às 18h15; 1º e 2º sábados, das 8h às 17h; demais sábados, das 8h às 13h, pela posição no mês (feriado não transfere o sábado longo).
  - Nas datas da cl. 28-A vale também o horário especial; em 24 e 31/12, só das 9h às 16h.
  - Fora da janela: 🔴 "exige acordo coletivo prévio" (o cadastro do horário não presume a autorização).
- **Sugestões para fechar 42 h** (aba Horários, só texto, nada muda sozinho): saída mais cedo, almoço maior (até 2 h, sem deixar a loja sem equipe), sábado menor ou hora extra.
- **Calendário da cl. 28-A** (aba Horários, já configurado):
  - Horários especiais de dezembro e de 2027 (facultativos, limite máximo).
  - Domingo 20/12 (abertura facultativa).
  - Compensações em 26/12/2026 e 08/02/2027 (só para quem usou horário especial em dezembro).
  - Feriados municipais: 02/01, 09/02, 15/02 e 27/05/2027.
  - "Aplicar" grava o feriado ou a compensação **sem refazer escalas já salvas**: a semana fica com alerta 🔴 até ser gerada de novo ou ajustada.
- **Alertas sem bloqueio:**
  - Acima de 10 h, interjornada abaixo de 11 h, domingos seguidos e horas semanais passaram a ser alertas 🔴/🟡 e não bloqueiam a aprovação. A aprovação não regulariza a irregularidade.
  - Continuam bloqueando: integridade (dias, folgas, cobertura, equipes) e a regra Gerente × Sub.
- **Calculadora:**
  - Acima de 42 h (+) e abaixo (− sem débito) por semana e no mês.
  - Folga dupla mensal (🟡 só alerta; o rodízio não muda).
  - Feriado na folga (🟡 conferir com os sindicatos; nenhum 3º descanso é criado).
  - Início de férias (🔴 cl. 9ª).
  - Prazo de divulgação (cl. 28.1 e 28-A §6º) e vigência da CCT (até 31/10/2027).
  - Certidão de Adesão para horários especiais e banco de horas (cl. 36ª §5º).
- Relatório, impressão, CSV, cadastros, rodízio e escalas salvas preservados.
- **Testes:**
  - Novo `testes/v258_testes.py`, com 45 verificações.
  - Ajustados v237, v244, v254, v255 e homologação para as regras novas (lanche pago, alertas sem bloqueio, intervalos da CCT).
  - Comparação 2.57 × 2.58 com os dados reais: escalas salvas, cadastros e geração idênticos.

## 2.57 — 17/12/2026 — Correção da impressão: dias sem escala dentro do período

- **Problema:** no relatório de dezembro, os dias 07 a 12/12 saíam em branco e sem contorno, enquanto 01 a 06/12 saíam como "Sem escala".
- **Causa:** a semana de 07/12 foi salva com início em 13/12. Os dias 07 a 12 estavam marcados como "fora do período da semana salva", e o relatório confundia essa marca com "fora do período pedido na impressão".
- **Agora:** todas as datas do período pedido aparecem com célula e contorno padronizados:
  - "Sem escala" (discreto) quando não há escala salva.
  - "Loja fechada" quando o estabelecimento está fechado.
  - "Sem folguistas" quando há escala salva e ninguém de folga.
  - Os nomes, quando há folguistas.
  - Datas fora do período pedido continuam discretas.
- Vale para o relatório do mês e para o do período. As escalas salvas não são alteradas nem geradas de novo, e o layout da 2.56 foi mantido.
- **Testes:** novo `testes/v257_testes.py`, com 9 verificações; v256, v250 e e2e passaram.

## 2.56 — 17/12/2026 — Simplificação: um lugar para cada função, horários só na aba Horários, impressão enxuta

- **Botões e funções duplicados:**
  - Imprimir e Exportar CSV saíram da aba Gerar escala; ficam só em Conferir e imprimir (o CSV usa o período selecionado).
  - O limite semanal saiu da aba Gerar escala; fica só na aba Lei (Parâmetros legais).
  - O backup fica num lugar só: o botão 💾 Backup da barra de etapas abre a área "Backup e dados deste aparelho" (vincular/abrir arquivo, exportar, importar e limpar). O botão "Baixar cópia de segurança", que repetia o "Exportar backup JSON", foi retirado.
  - Mantidos, por serem funções diferentes: imprimir o mês × imprimir o período; calculadora mensal × simulação livre; tabela da semana × ajuste manual do calendário.
- **Horários só na aba Horários**, em três seções: 1. Horários gerais do estabelecimento (com sábados longos e curtos), 2. Horários especiais por data ou período e 3. Exceções individuais (nova).
  - O cadastro do funcionário não tem mais os campos de entrada, saída, almoço e sábado; mostra só de onde vem o horário.
  - As jornadas diferenciadas já gravadas continuam valendo e aparecem em Exceções individuais. É possível criar uma exceção a partir dos horários gerais da equipe ou voltar aos horários gerais, e o horário individual antigo fica guardado.
  - Quem segue os horários gerais e não tem horário individual guardado usa os horários gerais da equipe em todos os cálculos (geração, alertas, calculadora, conferência, impressão e CSV). Nada é apagado.
- **Sábados longos e curtos:** a regra pela posição no mês ficou explícita na tela (1º e 2º longos; 3º, 4º e 5º curtos). O feriado não muda a posição, e na virada do mês a semana segue o seu sábado.
- **Experiência:** os níveis existentes passaram a se chamar Experiente, Intermediário e Em desenvolvimento (facultativos e só na tela).
  - Na divisão padrão dos grupos de folga, os experientes (e os em desenvolvimento) são espalhados, sem mexer em Gerente/Sub nem nas equipes.
  - Sem classificação, nada muda.
  - O quadro de equipes sugere equilibrar as Equipes 1 e 2, sem trocar ninguém automaticamente.
- **Impressão:**
  - O calendário traz só as datas, os nomes de folga, os feriados (discretos) e os fechamentos. Saíram os horários, os presentes e as informações técnicas.
  - A lista individual ficou compacta, em duas colunas: nome, folgas atribuídas e folgas consecutivas. Os dias de loja fechada não entram como folga. Nenhum funcionário é dividido entre páginas.
  - Nome do estabelecimento opcional no cabeçalho.
  - Sem fundo escuro ao imprimir com fundos.
  - O CSV administrativo continua completo.
- **Testes:**
  - Novo `testes/v256_testes.py`, com 53 verificações e dados fictícios.
  - Os testes antigos foram atualizados para os novos lugares dos botões e dos horários.
  - Comparação com o backup real: grupos, escalas, presentes e jornadas idênticos aos da 2.55.

## 2.55 — 16/12/2026 — Destaque da aba acompanha a tela; almoço e jantar com a mesma regra

- **Abas:**
  - **Problema:** o contorno azul da barra de etapas (1. Equipe → 4. Conferir) marcava a "próxima etapa pendente", e não a tela aberta, por isso ficava parado na Equipe.
  - **Agora:** o contorno acompanha a tela aberta, tanto no menu quanto na barra de etapas, e só a aba ativa fica destacada.
  - Passar o mouse mostra um contorno discreto, e a transição é suave (desligada para quem prefere menos movimento).
  - O foco por teclado continua visível, e a aba aberta recebe `aria-current`. A etapa pendente aparece com borda tracejada.
- **Intervalos (almoço e jantar):** uma só função interpreta qualquer intervalo, no cadastro individual, no sábado do cadastro, nos horários gerais, nos especiais, na calculadora, na geração, nos relatórios e na impressão.
  - Vazio ou zerado (00:00–00:00) significa que não há intervalo: nada é descontado e não aparece erro de horário.
  - Um campo só é tratado como informação incompleta (aviso nos horários gerais e especiais; no cadastro individual, pede para completar antes de salvar).
  - Os dois campos preenchidos são calculados e validados (dentro do expediente e sem sobreposição).
  - **Validação de horário separada da conformidade trabalhista:** a falta de intervalo gera só o alerta da lei (CLT, art. 71: 15 min entre 4 h e 6 h; 1 h acima de 6 h), nunca "horário inválido".
- **Testes:** `testes/v255_testes.py` (24 verificações). Abas no PC e no celular (destaque, hover, transição, teclado). Intervalos: 09–14 zerado = 5h com alerta legal; 09–13 = 4h; 15 min = 4h45; 08–18h03 com 1h30 = 8h33; 09–22 com 2h + 1h = 10h; campo único; fora do expediente; sobreposição; Equipes 1 e 2 diferentes; dados antigos preservados. Comparação 2.54 × 2.55 com o backup real: escalas e jornadas idênticas.

## 2.54 — 16/12/2026 — Horários num lugar só, jantar facultativo, folgas equilibradas e ajuste manual no calendário

Kaizen de simplificação operacional (homologação com dados reais).

- **Horários centralizados:** no cadastro, a nova opção **"Utilizar os horários gerais do estabelecimento"** vem marcada por padrão. Com ela, entrada, saída, almoço e jantar vêm da aba **Horários e jornada**, pela equipe de intervalo (1 ou 2), para qualquer cargo (inclusive Caixa, sem entrar nas regras de equipe do rodízio). Desmarcada, ou se o usuário digitar entrada e saída, vale a jornada individual diferenciada.
  - Prioridade única para escala, calculadora, alertas, impressão e CSV: jornada individual → horário especial do estabelecimento → horário geral.
  - A origem do horário aparece na lista da equipe e na calculadora.
  - **Migração:** cadastros antigos não mudam (quem já usava o horário da equipe continua; os demais seguem com o horário individual até o administrador marcar a opção).
- **Jantar facultativo:** em branco ou zerado (início = fim, ex.: 00:00–00:00) significa que não há jantar (sem alerta, sem desconto e sem aparecer nas escalas e relatórios). Só um dos campos preenchido gera aviso de informação incompleta, sem bloquear o salvamento. Jantar informado continua validado (sequência, dentro do expediente, sem sobrepor o almoço). O almoço continua obrigatório quando preenchido.
- **Folgas equilibradas (causa da concentração na segunda):**
  - Na divisão padrão dos grupos de folga, com 5 pessoas por equipe, Gerente e Sub caíam no mesmo grupo. O rodízio fixo falhava e o gerador caía no modo livre, que favorecia a folga dupla domingo+segunda e amontoava folgas na segunda.
  - Agora a divisão padrão nunca junta Gerente e Sub. Só troca quando há colisão: grupos já separados, como os da loja real, não mudam.
  - No rodízio fixo, o modo livre de reserva não favorece mais a segunda, porque a dupla domingo+segunda já vem pela ordem do rodízio.
- **Ajuste manual no calendário:** ao clicar no dia, use **"✏️ Ajustar folgas desta semana"** para transferir a segunda folga de um funcionário para outro dia ou trocar as folgas entre dois funcionários.
  - A prévia mostra os presentes por dia e as horas na semana (antes → depois). Um ajuste que viola uma regra (cobertura mínima, gerência, folgas, jornada, interjornada) aparece em vermelho e não pode ser salvo.
  - Salvar recalcula tudo, sem gerar o mês de novo e sem mexer em outros funcionários.
  - **"↩ Desfazer última alteração"** está disponível, e os ajustes persistem depois de fechar e abrir.
  - Gerar de novo por cima de uma semana com ajuste manual pede confirmação explícita.
- **Nomes na tela:** com primeiro nome repetido, o calendário mostra nome + sobrenome (antes, "Ana P." para as duas).
- **Testes:** `testes/v254_testes.py` (34 verificações: horários A1–A10, jantar B1–B7, cálculos C1–C3, folgas e ajuste manual D1–D11, integridade E1–E3). Também a comparação 2.53 × 2.54 com o backup real (grupos, escalas e jornadas idênticos; nada versionado).

## 2.53 — 16/12/2026 — Impressão do calendário: nome e sobrenome, domingo sem lista de nomes

- **Loja fechada:** no domingo (e em outro dia com a loja fechada e ninguém trabalhando) a impressão mostra só "Loja fechada — descanso semanal de todos" (no feriado, "Loja fechada — feriado"; no fechamento para compensar horas, "Loja fechada — compensação de horas"). A lista com o nome de todos foi retirada. Não se usa "DSR coletivo", porque o descanso semanal remunerado (Lei 605/1949) é um direito individual e "coletivas" lembra férias coletivas (CLT, art. 139), que é outro instituto.
- **Nomes de quem está de folga:** saem em negrito e em letra maior, no formato primeiro nome + último sobrenome (ex.: "Ana Paula Rodrigues" → "Ana Rodrigues"). Se dois nomes curtos ficarem iguais, a impressão usa o nome completo.
- **Cadastro:** aviso "⚠ inclua o sobrenome" (só na tela) quando duas pessoas têm o mesmo primeiro nome e uma delas foi cadastrada sem sobrenome.
- **Dias fora do período:** na impressão, aparecem só com o número do dia, sem horários e sem folgas.
- **Testes:** P1–P6 em `testes/v250_testes.py` (39/39) e conferência visual da impressão com o backup real (sem versionar).

## 2.52 — 16/12/2026 — Datas selecionadas valem em todas as telas; jantar do sábado opcional

- **Período selecionado:** ao informar a data inicial e a final, essa passa a ser a escala exibida em todas as telas, mesmo sem gerar de novo. Os dias antes e depois ficam sem nenhuma marcação, e a escolha continua valendo depois de fechar e abrir.
- **Tabela da semana (aba Escala):** dias fora do período aparecem com "—", sem T/F, sem horas e sem contagem de cobertura. Antes eles mostravam a marcação antiga com o aviso "fora do período".
- **Quadro por pessoa:** passa a ler a escala do dia pela mesma regra do calendário.
- **Histórico:** nada é apagado. As escalas anteriores continuam disponíveis em "Mostrar escalas fora do período (histórico)" ou ao selecionar o intervalo desejado.
- **Jantar:** em branco (ou com só um horário) significa que não há jantar. Jantar marcado para o horário da saída ou depois é ignorado, porque o expediente termina antes (ex.: sábado de Natal das 9h às 17h). O horário de Natal volta a salvar. O almoço continua obrigatório quando preenchido.
- **Testes:** 12 verificações novas (V1–V7 e J1–J5) em `testes/v250_testes.py` (33/33) e reprodução com o backup real (01 a 12/12 sem marcação).

## 2.51 — 16/12/2026 — Fila do rodízio: dia sem folga empurra a escala para frente, na ordem

Regra do Fabiano: quando um dia não pode ter folga (ex.: 23 e 24/12), o grupo daquele dia vai para o próximo dia regular, e todos os seguintes andam junto, sem pular ninguém, para não favorecer nem prejudicar ninguém.

- **Semana com feriado:** quem passa para a semana seguinte tem o feriado como segundo dia de folga, e a fila continua deslocada (ex.: 21/12, quem cairia em 23 ou 24 descansa no feriado de 25/12 e, na semana de 28/12, abre a segunda e a terça).
- **Semana sem feriado:** a escala aperta, e o grupo fica no último dia regular da mesma semana. Ninguém trabalha 6 dias, e a fila não se desloca.
- **CCT:** a opção "o segundo dia de folga pode ser dado até o fim do mês" fica para quando a CCT for homologada.
- **Escalas já salvas** não mudam sozinhas: para aplicar a fila, gere de novo o período.
- **Testes:** 7 verificações novas (F1–F7) em `testes/v250_testes.py` (21/21).

## 2.50 — 16/12/2026 — O período selecionado vale para todas as telas, cálculos e relatórios

Kaizen pedido pelo Fabiano após homologação com dados reais (13/12 a 31/12/2026): dias 01–05/12 com escalas antigas, ajustes automáticos de 30/11 e 07/12, calendário misturando gerações. Regra: o período selecionado é respeitado em todas as visualizações, cálculos e relatórios; as escalas anteriores continuam guardadas e disponíveis quando solicitado, sem interferir.

- **Origem:** o calendário, a calculadora e os avisos liam todas as semanas salvas do mês, inclusive as de gerações anteriores (30/11 e 07/12); a 2.49 só tratava a semana parcial.
- **Período em exibição:** o último período gerado (ou escolhido em **👁 Ver só este período**, sem gerar de novo). Fora dele: "Fora do período" no calendário, fora da calculadora, do saldo e dos ajustes automáticos/semanas bloqueadas do mês.
- **Histórico preservado:** nada é apagado. Semanas antigas ficam salvas; ao gerar por cima de uma semana parcial, a escala anterior desses dias é guardada (`hist`). Consulta: calendário → **"Mostrar escalas fora do período (histórico)"**, ou **Ver só este período** com o intervalo desejado (ex.: o mês inteiro).
- **Impressão e CSV:** usam exatamente o intervalo pedido.
- **Dias sem folga no rodízio (ex.: 23 e 24/12):** quem tinha o rodízio nesses dias vai para o dia permitido com menos folgas, o mais perto do seu dia (antes amontoava na segunda).
- **26/12:** nos dados reais não há marcação; o dia só fecha se marcado no Calendário como "Fechado para compensar horas" (teste confirma: marcado → ninguém trabalha).
- **Testes:** `testes/v250_testes.py` (14 verificações) com escala antiga e nova no mesmo mês; reprodução local com o backup real (sem versionar dados).

## 2.49 — 16/12/2026 — Correção: gerar de novo respeita a data inicial

Problema relatado pelo Fabiano: mesmo indicando 13/12 a 31/12/2026, o calendário continuava a partir de 07/12. Causa: a semana de 07/12 já estava salva (gerada antes da 2.46) e, ao gerar de novo por cima, o intervalo antigo (semana inteira) era somado ao novo. Agora a geração nova define o intervalo da semana.

- **Testes:** 3 verificações novas em `testes/v244_testes.py` (51/51), reproduzindo o caso (escala antiga desde 07/12 e nova geração a partir de 13/12).

## 2.48 — 16/12/2026 — Nível (Sênior/Júnior/Treinamento) e grupos de folga

Pedido do Fabiano: marcar cada pessoa como Sênior, Júnior ou Treinamento (só na tela) e separar as folgas — evitar sênior com sênior, júnior com júnior, treinamento com treinamento, e Gerente com Sub —, podendo ajustar antes de divulgar (ex.: dois bons vendedores que caíram no mesmo dia de folga).

- **Cadastro:** campo **Nível** (Sênior, Júnior, Treinamento; em branco = Treinamento até 6 meses de casa). Selo na lista da equipe e nos grupos; **nunca sai na impressão**.
- **Aba Equipe → 👥 Grupos de folga:** no rodízio fixo, quem está no mesmo grupo folga sempre junto (só o dia muda a cada semana). O quadro mostra cada grupo, o dia de folga nesta semana e avisos (Gerente e Sub juntos, nível repetido, mesma equipe, cargo inteiro de folga). **✨ Organizar automaticamente** separa gerência, níveis, equipes e cargos; cada pessoa pode ser **movida de grupo** à mão. **💾 Salvar grupos** e gerar o período de novo (semanas já salvas só mudam se você confirmar a substituição).
- **Gerador:** o segundo dia de folga segue o grupo da pessoa. Sem grupos salvos, os grupos padrão são os mesmos da 2.44 (nada muda para quem não mexer).
- **Testes:** 9 verificações novas em `testes/v244_testes.py` (48/48).

## 2.47 — 16/12/2026 — Total da semana na aba Horários (sábados longos e curtos)

Pedido do Fabiano: ao preencher as semanas de sábado longo e curto, ver a soma das horas da semana para saber se precisa aumentar ou diminuir intervalo ou jornada.

- **Aba 🕘 Horários:** embaixo de cada tabela (horário normal / semana de sábado longo, semana de sábado curto e cada período especial) aparece **📊 Total da semana por pessoa**, para a Equipe 1 e a Equipe 2: os dias abertos menos o segundo dia de folga (seg–sex; o sábado sem folga não entra), comparado ao limite semanal (42 h). Mostra a faixa quando o total depende do dia da folga, e a 💡 sugestão de quanto aumentar ou diminuir por dia. Recalcula na hora.
- **Testes:** 5 verificações novas em `testes/v244_testes.py` (39/39).

## 2.46 — 16/12/2026 — Escala a partir da data escolhida (início no domingo)

Problema relatado pelo Fabiano: ao gerar a escala a partir de 13/12/2026 (domingo), o calendário mostrava desde 07/12. A escala é montada por semanas de segunda a domingo; para a loja fechada no domingo, contar a semana de domingo a sábado dá o mesmo resultado (o domingo é o descanso semanal e a pessoa trabalha 5 dias de segunda a sábado). Agora o 1º descanso semanal é o próprio domingo 13/12.

- **Semana salva guarda o intervalo escolhido** (`from`/`to`): dias antes do início ou depois do fim aparecem como **"Fora do período"** no calendário, ficam apagados na tabela da semana e na impressão, e não entram na calculadora.
- **Semana parcial** (início ou fim no meio da semana) não recebe cobrança semanal na calculadora.
- **Testes:** 5 verificações novas em `testes/v244_testes.py` (34/34).

## 2.45 — 16/12/2026 — 💡 Sugestões, folgas duplas e autorização de folga junta

Decisões do Fabiano: as sugestões são só texto, baseadas na lei (a CCT entra quando homologada), para conferir antes de decidir; a escala nunca muda sozinha. O único botão autoriza duas pessoas da mesma equipe a folgarem juntas quando o rodízio cai assim, sem mexer na ordem divulgada.

- **💡 Sugestões na calculadora (aba Horários):** cada alerta traz a conta pronta — dia acima de 10 h ("saída até 19:00 para ficar em 10h00"), dia acima da jornada normal (saída para ficar na jornada, ou hora extra/compensação), intervalo abaixo de 1 h, menos de 11 h entre jornadas ("entrada a partir de …"), semana acima de 42 h (quanto reduzir por dia trabalhado). No período especial, lembra que as horas entram no saldo. Contador "💡 Sugestões" no topo.
- **Folgas duplas:** cada pessoa mostra quantas folgas duplas (ex.: domingo + segunda) teve no mês.
- **Folga junta na mesma equipe (tela da escala):** quando o rodízio coloca duas pessoas da mesma equipe de folga no mesmo dia (equipe com mais de 5), aparece o quadro 💡 com o dia, os nomes e quantos vendedores ficam na loja, e o botão **Autorizar** (com confirmação). A escala não muda; fica registrado que foi autorizado e quando. Sem botão quando envolve novata ou fica abaixo do mínimo (ajuste manual). Férias não pedem autorização (o dia só fica vago). O quadro não sai na impressão.
- **Testes:** `testes/v244_testes.py` agora com 29 verificações (2.44–2.45).

## 2.44 — 15/12/2026 — Rodízio fixo do segundo dia de folga

Decisões do Fabiano: a escala é avisada com antecedência, então ninguém pode sair da ordem do rodízio. O segundo dia de folga de cada pessoa anda um dia por semana de segunda a sexta; no sábado todos trabalham (marcar o sábado como dia sem folga em Regras); o domingo é fechado. Com o rodízio, todos têm a mesma oportunidade de folga dupla (domingo + segunda). Férias de um colega não mexem na ordem dos demais. Feriado que cai no dia do rodízio da pessoa vale como a folga dela (não gera outro dia); os demais ganham o feriado e mantêm a própria folga.

- **Gerador:** quando a loja fecha um dia por semana e não há rodízio de domingo, o segundo dia de folga segue a ordem fixa (Equipe 1, Equipe 2 e os demais, na ordem do cadastro), andando um dia por semana nos dias permitidos. Se a semana não fechar assim (cobertura mínima, novatas), volta ao modo anterior e avisa "Rodízio fixo não coube nesta semana — confira antes de divulgar".
- **Feriado no dia do rodízio:** fica como F (folga) da pessoa; nos demais, H.
- **Novata:** a marca "novata" aparece só na tela, nunca na impressão.
- **Semanas já salvas e válidas não mudam.**
- **Simulação:** de 7 a 12 vendedores, com e sem férias e com 2 feriados no meio da semana, nenhuma pessoa saiu da ordem. Com 6 ou mais numa equipe, duas da mesma equipe folgam no mesmo dia (inevitável); o aviso aparece em "Ajustes automáticos". A autorização por botão fica para a próxima versão.
- **Testes:** `testes/v244_testes.py` (20 verificações). `e2e_testes.py` F2–F4 e `v237_testes.py` J/W atualizados para a nova regra.

## 2.43 — 15/12/2026 — Natal e datas comemorativas: fechamento para compensar horas e saldo do período

Pedido do Fabiano: no fim de ano a loja trabalha em horário estendido (ex.: 9h às 22h com 2 h de almoço e 2 h de jantar; sábados das 9h às 17h com 2 h de almoço, até 23/12) e fecha em dias que não são feriado para compensar as horas a mais (ex.: 26/12). Padrões adotados, ajustáveis com o uso: o fechamento vale a jornada normal do dia de cada pessoa (limite semanal ÷ 5; 42 h → 8h24); domingos, 24/12 e 31/12 são preenchidos pelo próprio administrador no período especial.

- **Calendário do mês:** novo tipo de data **"🟠 Fechado para compensar horas"** (ninguém trabalha; a escala da semana é refeita, como num feriado).
- **Aba 🕘 Horários:** novo quadro **"🎄 Saldo de horas — períodos especiais"**, com cada pessoa, os dias trabalhados no período, as horas a mais (trabalho do dia − jornada normal), o que foi compensado nos fechamentos (do início do período até 90 dias depois) e o saldo (a compensar/pagar ou devendo à loja). Férias ou afastamento no dia do fechamento não contam como compensação.
- **Alertas:** dentro do período especial, a jornada acima da normal aparece em amarelo como "flexibilização do período especial — entra no saldo de horas a compensar". O vermelho continua igual (mais de 10 h no dia, menos de 11 h entre jornadas, 7º dia seguido, descansos).
- **Compatível:** só acrescenta `specialModes = 'comp'`; dados antigos intactos.
- **Testes:** 7 verificações novas em `testes/v238_testes.py` (44/44).

## 2.42 — 15/12/2026 — Cadastro de novos funcionários volta a salvar

Problema relatado pelo Fabiano: não era possível salvar funcionários novos. O cadastro bloqueava quando "5 × horas do dia" não fechava exatamente a jornada escolhida (42 h ou 40 h), e, para quem entra em uma equipe, os campos ficam travados com o horário da equipe, então não havia como corrigir.

- **Cadastro:** salva sempre. Se os horários não fecham a jornada, aparece um aviso: "com esses horários a semana dá X, diferente das Y escolhidas — confira na calculadora (aba Horários)".
- **Equipes 1 e 2:** quando a aba Horários está preenchida, quem vale é o horário de cada dia; o horário do cadastro não bloqueia mais o gerador nem a validação. A diferença contratual vira alerta amarelo, não bloqueio. Os alertas vermelhos (mais de 10 h no dia, interjornada, 7º dia seguido, descansos) continuam valendo pelo horário do dia.
- **Testes:** 3 verificações novas em `testes/v238_testes.py` (37/37).

## 2.41 — 15/12/2026 — Sábados longos e curtos (CCT em negociação)

Decisões do Fabiano: o **1º e o 2º sábados do mês são longos** (o início do mês é mais movimentado e coincide com o pagamento); os **demais sábados são curtos**. Conta pela posição no calendário: se um dos dois primeiros for feriado, o mês fica com um longo só. A loja toda faz o mesmo tipo de sábado, e a semana inteira segue o tipo do seu sábado (ex.: 28/12 a 02/01 é semana de sábado longo, porque 02/01 é o 1º sábado de janeiro). Horários **em branco** para preencher quando a CCT sair. Exemplo informado (a confirmar): semana de sábado longo com almoço de 1h30 (seg–sex 8h30 + sábado 8h–17h com 1 h = 42h00); semana de sábado curto com almoço de 1 h (seg–sex 9h00 + sábado 9h–14h sem intervalo = 41h00).

- **Aba 🕘 Horários:** opção **"🔁 Sábados longos e curtos"**. A tabela de cima vira "Semana de sábado longo", e aparece a tabela **"Semana de sábado curto"**, em branco, com o botão para copiar da de cima e a prévia dos próximos sábados. Dias em branco na semana curta seguem a tabela de cima; o período especial (Natal) continua com prioridade.
- **Cadastro de quem está fora das equipes:** com a opção ligada, "Sábado longo" e "Sábado curto".
- **Contas e alertas:** semana de sábado longo de 44 h fica em amarelo (excedente sobre 42 h; hora extra ou compensação), sem bloqueio; semana curta fica abaixo de 42 h, sem bloqueio.
- **CSV:** "sem intervalo" quando a equipe não tem almoço no dia.
- **Compatível:** `schedule.rot` e `satShort` só acrescentados; com a opção desligada, tudo funciona como antes.
- **Testes:** 9 verificações novas em `testes/v238_testes.py` (34/34).

## 2.40 — 15/12/2026 — Sábado com horário diferente (CCT em negociação)

Decisões do Fabiano: o sábado é o mesmo para a loja toda; a semana pode ficar abaixo de 42 h, sem bloqueio nem compensação automática.

- **Equipes 1 e 2:** o sábado já tem linha própria na aba 🕘 Horários (ex.: 08:00–14:00 com almoço de 1 h, ou 09:00–14:00 sem intervalo).
- **Quem está fora das equipes** (Caixa, Escritório etc.): novo campo **"Sábado diferente"** no cadastro, com entrada, saída e almoço opcional. Em branco, o sábado segue os outros dias. Usado na calculadora, na escala semanal, na impressão e no CSV.
- **9h–14h sem intervalo** (5 h): aviso amarelo, porque a CLT pede 15 min de intervalo entre 4 h e 6 h, salvo convenção coletiva. Não bloqueia.
- **Compatível:** campo `sat` só acrescentado ao cadastro; sem ele, nada muda.
- **Testes:** 6 verificações novas em `testes/v238_testes.py` (25/25).

## 2.39 — 15/12/2026 — Horários na impressão e no CSV (pedido do Fabiano)

- **CSV:** novas colunas **Equipe, Entrada, Saída, Almoço, Jantar e Horas no dia** para quem trabalha, calculadas pela data (horário normal ou período especial, como o Natal; quem está fora das equipes usa o próprio cadastro).
- **Impressão do mês:** cada dia mostra o horário (entrada–saída e almoço/jantar das Equipes 1 e 2). A relação individual ganhou a coluna **Horas no período**, com a jornada normal e o excedente.
- **Testes:** 6 verificações novas em `testes/v238_testes.py` (19/19).

## 2.38 — 15/12/2026 — Simplificação do uso (pedido do Fabiano: "está mais complexo do que eu gostaria")

Nenhuma regra, alerta ou dado salvo mudou; só a organização da tela.

- **Passo a passo no topo:** ① Equipe → ② Horários → ③ Gerar escala → ④ Conferir e imprimir, com ✓ no que já foi feito e destaque na próxima etapa, mais o botão **💾 Backup** (baixa a cópia dos dados).
- **Horário em um lugar só:** quem está na Equipe 1 ou 2 recebe no cadastro o horário da equipe (aba Horários), com os campos travados e a conta pronta. Só quem está fora das equipes (Caixa, Escritório etc.) preenche o horário no próprio cadastro.
- **Avançado recolhido:** backup e dados do aparelho, detalhes de cobertura e histórico da escala, e a simulação livre ficam fechados até alguém abrir.
- **Abas com nomes curtos:** 👥 Equipe • 📅 Gerar escala • 🗓 Calendário • 🕘 Horários • ⚖ Lei. Textos de ajuda encurtados.
- **Testes:** `testes/v238_testes.py` (13).

## 2.37.1 — 15/12/2026 — Correção pontual: horários e almoço preenchidos à mão (pedido do Fabiano)

- **Cadastro do colaborador:** sem modelos prontos e sem "ajustar intervalo para a meta". A pessoa preenche entrada, saída, **início e fim do almoço**; a única escolha é a **jornada semanal: 42 h ou 40 h**. A aplicação só faz as contas (almoço, horas por dia, total da semana) e mostra a diferença quando não fecha. Não corrige sozinha.
- **Simulação livre:** a mesma lógica (almoço com início e fim, jornada de 42 h ou 40 h, sem atalhos prontos).
- **Compatível:** o intervalo continua gravado em minutos (`break`), e os campos `lunchStart` e `lunchEnd` são só acrescentados. Colaboradores já cadastrados continuam iguais: ao editar (ex.: lançar férias), o intervalo salvo é mantido enquanto entrada e saída não mudarem; para trocar, basta informar o início e o fim do almoço.
- **Testes:** 9 verificações novas no `testes/v237_testes.py` (42/42).

## 2.37 — 15/12/2026 — Kaizen: equipes de intervalo, horários e calculadora de jornada (publicada na `main` em 15/12/2026 com autorização do Fabiano; desenvolvimento no ramo `kaizen/escala-2.37`)

Base: 2.36, sem reconstruir nada. Requisitos: `docs/KAIZEN_INTERVALOS_CALCULADORA_JORNADA.md` e decisões do Fabiano de 15/12/2026.

- **Equipe 1 e Equipe 2** na interface (antes "Time"). O campo `team` e os cadastros antigos continuam iguais.
- **Horários preenchidos pelo administrador**, sem nada pré-definido: entrada, saída, almoço e jantar de cada equipe, por dia da semana. **Períodos especiais** (ex.: Natal) substituem os dias preenchidos. Botão para copiar um dia para os outros dias abertos e para copiar o horário normal para o período. O almoço salvo na 2.36 é preservado como ponto de partida.
- **Calculadora de jornada (planejada)** na aba "Horários e jornada": permanência, almoço, jantar, intervalos e trabalho por dia; totais por semana e por mês civil (inclusive semanas parciais); diferença para a jornada normal (limite semanal da etapa ÷ 5) e horas excedentes. Recalcula na hora, antes de salvar. Cálculo em minutos inteiros, exibição em HhMM.
- **Alertas:** vermelho = violação da regra configurada (acima de 10 h no dia, descanso entre jornadas abaixo de 11 h, 7º dia seguido sem descanso, descansos semanais abaixo do exigido); amarelo = atenção (excedente diário ou semanal, intervalo intrajornada, horário não preenchido, dias sem escala); verde = verificações configuradas atendidas (não é garantia jurídica). Sem acordo/convenção de compensação informado, aparece a pendência jurídica.
- **Acima de 8h24 deixa de ser infração automática:** vira alerta de hora extra ou compensação autorizada. Continua bloqueado: acima de 10 h por dia e descanso entre jornadas abaixo de 11 h, agora também com os horários da equipe na validação da semana.
- Escala semanal: horário do dia no cabeçalho e coluna "Horas" somando os horários reais de cada dia.
- Simulador antigo mantido como "Simulação livre (não altera a escala)".
- **Sem horário pré-preenchido também no cadastro de colaborador e no simulador** (antes vinham 08:00–18:00, 2 h e 40 h). Os modelos de jornada ficam como atalho opcional. O cadastro passa a exigir o intervalo informado: em branco, ele virava 0 sem aviso.
- **Testes:** `testes/v237_testes.py` (33 verificações com os casos de aceitação da especificação) e `testes/v237_homologacao.py` (17: preservação da 2.36, geração de dez/jan com Natal 09–22, equipes, CSV, impressão e cadastro em branco). Roteiro: `docs/HOMOLOGACAO_ESCALA_2.37.md`.
- **Fica para a 2.38:** pares/grupos de vendedores que não podem folgar juntos, horas realizadas (ponto) e exportação dos horários.

## Plataforma Mundial `1.1.0-dev.academia24` — Academia 2.4: acompanhamento individual — 11/12/2026 (branch local `academia-2.4-acompanhamento-individual`, não publicada)

Esquema 16, sem migração nova. Decisões do Fabiano de 11/12/2026. Detalhes em `docs/ACADEMIA_2.4.md`.

- **Login próprio:** criação em lote no formato `nome.sobrenome`. A senha provisória aparece uma única vez, na folha de primeiro acesso, e a troca é obrigatória.
- **Ciclo de avaliação trimestral:** prova, prática observada, observação da gerência e devolutiva. Somente leitura, sem notas.
- **Minha Jornada:** linha do tempo única do colaborador. A visão da liderança não mostra autoconhecimento nem Talentos e fica auditada.
- **Meu Plano Personalizado:** regras e textos fixos, sem IA externa. Prioriza as ações de cada pessoa e mostra os pontos fortes. O foco aparece na Minha Academia.
- **Acompanhamento da equipe:** ciclo e ação principal de cada pessoa, para a gerência.
- **Testes psicológicos:** não incluídos, por decisão do Fabiano (privativos de psicólogo e dado sensível).
- **Testes:** `academia24.test.js` (5) e e2e das telas novas.

**Ajustes de 12/12/2026 (decisões do Fabiano):**

- senha provisória de **4 números**, diferente para cada pessoa, com trava da conta após 10 tentativas erradas;
- a **administração vê a jornada completa** (a gerência continua só com a própria loja e sem autoconhecimento);
- **seleção por cargo** na criação de acessos em lote;
- revisão **semestral** das regras do plano com o Claude, só com dados agregados e anônimos (próxima: junho de 2027);
- bateria de navegadores reduzida a **Chrome, Edge e Safari (WebKit)**;
- testes: `academia24.test.js` passa a ter 6 casos;
- **correção (defeito vindo da RC1):** quem tinha senha provisória não conseguia entrar pela tela de login. O servidor exige a troca antes de qualquer outra tela, mas a tela de entrada tentava abrir a plataforma e voltava ao login com a mensagem "Troque a senha provisória". Agora o login leva à tela **"Defina sua senha"**. Encontrado no roteiro automatizado de 12/12/2026; o e2e passou a cobrir esse primeiro acesso.

## Plataforma Mundial `1.1.0-dev.academia23` — Academia 2.3: pronta para implantação — 11/12/2026 (branch local `academia-2.3-pronta-para-implantacao`, não publicada)

**Migração 016 (aditiva; a base migrada não abre em versões anteriores).** RC1, Escala 5×2 e Mundial Alertas não foram alterados. Detalhes em `docs/ACADEMIA_2.3.md`; roteiro de uso real em `docs/IMPLANTACAO_ACADEMIA.md`.

- **Revisão humana separada da importação (S1):**
  - `importada_em` e `revisao_humana_por`;
  - a aplicação de pacote não conta mais como revisão;
  - a questão importada só é aprovada depois de uma revisão humana registrada (com nota e auditoria);
  - a etiqueta "Revisão humana pendente" aparece na lista.
- **Exportações (S6):**
  - completa (restrita);
  - só aprovados (para produção);
  - sem gabaritos, que a importação recusa.
- **Transferência homologação → produção:** a resolução `usar_pacote` vale só para conflitos exclusivamente de versão vindos de outra base. Portões e termos institucionais continuam valendo.
- **Prontidão da Academia:** painel da administração, somente leitura, com o que falta para o uso real e quem decide.
- **Uso real:**
  - "Onde resolver" em cada item da Prontidão;
  - orientação de primeiro acesso na Minha Academia;
  - guia da loja-piloto (`docs/GUIA_PILOTO_ACADEMIA.md`).
- **Testes:** `academia23.test.js` (6 cenários).

## Plataforma Mundial `1.1.0-dev.academia22` — Academia 2.2: excelência pedagógica e preparação para homologação — 08/12/2026 (branch local `academia-2.2-excelencia-pedagogica`, não publicada)

Esquema 15, sem migração nova. RC1, Escala 5×2 e Mundial Alertas não foram alterados. Detalhes em `docs/ACADEMIA_2.2.md`.

- **Mundial Lab:** 9 ferramentas novas.
  - **Matemáticas (5):** contribuição, giro e cobertura, curva ABC, ponto de equilíbrio e composição de metais.
  - **Demonstrativas (4), sempre com aviso:** vergência, ponto remoto, espessura de lente e resistência à água.
  - Canetas e multifocais ficaram bloqueados por falta de fonte validada.
- **Mundial Cinema:**
  - bloco `sequencia` (storyboard animado nativo, sem HTML nem URL);
  - transcrição completa;
  - respeita "reduzir movimento".
- **Identidade educacional:** cores e fontes institucionais, sem fonte externa. O selo mostra "Academia 2.2 · homologação".
- **Homologação 2.2:** ambiente próprio na porta 8098, com banco próprio fora do Git.
- **Conteúdo fora do repositório (proposta, tudo em rascunho e com portão):**
  - apostilas revisadas;
  - 34 aulas com 2 decisões;
  - trilha "Administração Comercial e Financeira";
  - 12 roteiros convertidos;
  - banco de questões revisado, em pacote restrito separado.
- **Testes:** Node 223/223; e2e 208/208 e UX 693/0 em cada um dos 5 navegadores.

## Plataforma Mundial `1.1.0-dev.academia21` — Academia 2.1: Talentos, Fases 4 e 5 — 08/12/2026 (branch local `academia-2.1-homologacao-integrada`, não publicada)

Desenvolvimento integrado para homologação. Não houve carga pedagógica real nem aprovação simulada. RC1, Escala e Mundial Alertas não foram alterados. Detalhes em `docs/ACADEMIA_2.1_FASES_4_5.md`.

- **Migração 015 (aditiva; a base migrada não abre na RC1):**
  - Talentos;
  - matrículas, registros de atividade, práticas, requisitos de certificação e propostas de certificação;
  - coluna `estrutura` em `conteudos`;
  - revisões espaçadas.
- **Mundial Talentos:**
  - **Instrumento:** o instrumento 1.6 foi transcrito sem alterações. Só vale depois da aprovação administrativa.
  - **Participação e respostas:**
    - a participação é voluntária;
    - cada resposta é versionada e não se altera depois de gravada;
    - não há pontuação nem diagnóstico.
  - **Privacidade:**
    - as reflexões são sempre privadas;
    - o titular decide o que compartilhar e pode revogar;
    - a liderança só vê o que foi compartilhado e só comenta um PDI compartilhado.
  - **Limite de uso:** os dados não entram em salário, disciplina, promoção, desligamento, IEM ou certificação.
- **Fase 4:**
  - **Matrícula:** registra a versão do curso.
  - **Retomada formativa:** a pessoa continua de onde parou e é avisada quando a versão do material mudou.
  - **Prática supervisionada:** rubrica 0/1/2/P/NA, em que P fica pendente e não vale zero.
  - **Requisitos de certificação:** são versionados e só valem depois da aprovação administrativa.
  - **Estado da pessoa no curso:** estudo, avaliação, prática e apto aparecem separados.
  - **Proposta de certificação:**
    - o fluxo é proposta → conferência por outra pessoa → emissão (idempotente) ou recusa justificada;
    - não altera salário, promoção ou a classificação Júnior/Pleno/Sênior.
  - **Mundial Recall:** revisões espaçadas nos dias 1, 3, 7, 15 e 30.
- **Fase 5:**
  - **Aula Mundial (`aula-mundial/1`):**
    - é composta por blocos validados no servidor;
    - o servidor rejeita marcação, scripts, URLs e chaves desconhecidas;
    - a aula é exibida só como texto;
    - um vídeo só pode vir da biblioteca local e exige transcrição.
  - **Mundial Lab:** simuladores de margem, parcelamento, transposição e teor de ouro.
  - **CSP:** a política `script-src 'self'` não mudou.
- **Intercâmbio v2:**
  - o material aceita `estrutura`, que é validada na importação;
  - o hash dos materiais sem estrutura não mudou;
  - a reversão restaura a estrutura anterior.
- **Interface:**
  - **Funcionário:** "Meus Talentos" e "Mundial Lab".
  - **Gestão:**
    - "Propostas de certificação";
    - cartões de formação e Talentos na ficha do funcionário;
    - editor de requisitos do curso.
  - **Botões:** 44 px dentro das aulas e do Lab.
- **Testes:** novo `talentos_fase4.test.js` (4 testes); `academia_fase3` atualizado para o esquema 15; o teste de menor privilégio passa a aceitar `lab/`.
- **Resultado:** Node 213/213 • e2e 207/207 e UX 693/0 nos 5 navegadores • Escala 48/48 e 29/29.

## Plataforma Mundial `1.1.0-dev.academia13` — preparação da Fase 3 — 07/12/2026 (branch local `academia-1.3-fundamentos`, não publicada)

Ambiente de homologação pedagógica e itens técnicos residuais autorizados. Sem carga pedagógica real; Fases 4–6 não iniciadas; RC1, Escala e Mundial Alertas inalterados.

- **Ambiente de testes da Academia (RR1–RR3):**
  - `node servidor.js --academia-testes` (ou `iniciar_academia_testes.bat`);
  - base, pasta de dados e backups próprios em `plataforma/dados/academia_testes/` (fora do Git); porta 8095;
  - marca `academia_testes`: não abre como demonstração nem como produção, e o inverso também é recusado. Recusa os arquivos `plataforma.db` e `demonstracao.db`; um arquivo existente sem a marca não é aberto nem alterado;
  - conteúdo idêntico ao de uma implantação real: 151 nós, 60 materiais e 124 questões em rascunho, nada aprovado por simulação;
  - pessoas e usuários fictícios com senhas aleatórias (`ACESSO_INICIAL.txt`, só na pasta de dados);
  - faixa roxa de identificação; implantação/ativação de produção bloqueadas (409).
- **Migração 014 (aditiva):** lotes de liberação (`acad_liberacao_lotes`, imutáveis), `lote_id` e `finalidade` nas liberações, propostas de melhoria (`acad_propostas`, resposta única).
- **D-A7 / RR8 — permissões nas telas antigas da Academia:**
  - **Edição e aprovação:** criar, editar e aprovar conteúdos, questões, estrutura, modelos, importação e arquivos passa a ser exclusivo da administração.
  - **Gerência:** consulta sem gabaritos (inclusive no histórico de versões e no plano v2) e registra "Propostas de melhoria".
  - **Verificação:** servidor e interface.
- **RR4 — liberação administrativa em lote (portão editorial):**
  - filtros por escola (obrigatória), curso, tipo e pacote; prévia; seleção explícita; justificativa ≥ 20; confirmação;
  - hash individual por item; responsável e data; até 100 itens;
  - o conteúdo muda depois da prévia → 409;
  - jurídico, institucional e especialista nunca entram em lote;
  - a liberação vale só para importação: não aprova nem publica.
- **RR7 — termos institucionais:**
  - a lista existente foi preservada;
  - termos adicionais por categoria (fundação, fundadores, história, missão, visão, valores, lema), que a administração pode desativar ou ampliar;
  - detecção por palavra inteira, sem acento, e teste de texto na interface.
- **Plano v2:**
  - material ou questão nova cujos vínculos dependem só de itens bloqueados herda o bloqueio (nada fica órfão);
  - aviso quando `base_esperada` é de outra base;
  - exportação com `informativo.base` (id permanente, ambiente, esquema, versão).
- **Testes:** `academia_fase3.test.js` (7 testes). `beta06` atualizado para a regra D-A7: a gerência consulta e propõe, a administração edita.

## Plataforma Mundial `1.1.0-dev.academia13` — 07/12/2026 (branch local `academia-1.3-fundamentos`, não publicada)

Academia 1.3, Fases 0–2. Não substitui a RC1 em homologação.

- **Migração 013 (aditiva):**
  - chaves estáveis e imutáveis em `acad_nos`, iguais à `chave_origem` da exportação RC1;
  - códigos `MAT-XX-NNNN` permanentes nos materiais;
  - código de questão imutável;
  - históricos de versões e de vínculos imutáveis;
  - registro de lotes de importação e de liberações de portão.
- **Revisão humana:** marcada em `questoes.revisao_humana_em`; o banco preliminar não a sobrescreve mais. AT-9001 com snapshot inicial. Código de questão repetido → 409 com mensagem clara.
- **Importador `/1`:** não duplica estrutura existente; orienta usar o `/2`.
- **Intercâmbio `academia-mundial/2`:**
  - plano com diff de três vias e simulação sem persistência;
  - aplicação só pela administração, com confirmação explícita, backup prévio e transação única;
  - lotes e reversão compensatória;
  - portões com liberação por hash exato;
  - status do pacote recusado;
  - exportação completa;
  - interface em Academia › Estrutura.
- **Agenda:** grade com 1,6 px/min e blocos de 44 px em telas de toque. No máximo 3 faixas (2 em toque); o excesso vira "+N", que abre o dia. Corrige blocos sobrepostos com muitas atividades simultâneas, defeito já presente na RC1.
- **Testes:**
  - `fluxo 3` independente do dia da semana (regra de férias inalterada);
  - novos: `academia_v2.test.js` (19 testes).
- **Ferramentas:** `academia_colisoes.js` e `academia_rc1_para_v2.js`.

## Plataforma Mundial 1.0 RC1 (`1.0.0-rc1`) — 06/12/2026 (pasta `plataforma/`, branch local, não publicada)
- Versão candidata para **homologação**. Não autoriza a produção. A escala (`index.html`) não foi alterada.
- **Auditorias:** escala, cadastro, histórico e férias (A1); fluxos completos em Chromium, Chrome, Edge, Firefox e WebKit (A2); revisão independente em cinco rodadas, com todos os achados classificados e corrigidos ou registrados (A3).
- **Segurança:**
  - troca de senha obrigatória exigida pelo servidor e redefinição pela administração;
  - limite de tentativas de login por aparelho;
  - sem autoavaliação oficial;
  - alertas e treinamentos restritos à loja;
  - entradas malformadas nunca derrubam o servidor;
  - CSV sem fórmulas.
- **Férias:**
  - prazo legal calculado só pelo servidor;
  - regras de fracionamento e abono pela soma dos períodos;
  - feriados nacionais renovados todo ano;
  - importação sem períodos sobrepostos;
  - correção da admissão protegida.
- **Backup:** ferramenta da chave (`chave_backup.js`); o sistema não cria uma chave nova quando já existem backups.
- **Lançadores:** mensagens claras para porta ocupada, base danificada e ambiente trocado. O reset da demonstração exige evidências e guarda uma cópia.
- **Banco de questões** reescrito e versionado (123 questões, em rascunho). Geração de provas com controle de exposição.
- **Documentação:** roteiro único de homologação (A–G), investigação do Windows Server 2016 e carga com escritas concorrentes.

## Plataforma Mundial BETA 0.1.0 — 05/12/2026 (pasta `plataforma/`, branch local — não publicada)
- Nova aplicação separada da escala (a escala continua funcionando sozinha). Servidor local em Node.js, sem dependências; banco privado fora do repositório.
- Módulos: cadastro central, férias e ausências (CLT), competências, Academia (100 questões em rascunho), avaliações no tablet (quiosque), planos adaptativos, carreira (só sugestão), times do almoço, certificados com QR, central de alertas, fila de mensagens (simulador) e importações Excel/CSV.
- Iniciador `iniciar_plataforma.bat` com demonstração de dados fictícios. Detalhes em `docs/STATUS.md`.

## 2.36 — 05/12/2026 (branch local v2.36-plataforma — BETA, não publicada)

### Correções da 2.35
- **Férias que começam ou terminam no meio da semana:** a pessoa não recebe mais 2 descansos nos dias que sobram (ex.: férias de quarta a domingo davam "Folga, Folga, Férias…"). A regra de semana parcial agora é **configurável e provisória** (Funcionamento e cobertura): *Proporcional* (padrão: 2 descansos com 6 dias fora da ausência, 1 com 2 a 5 dias, nenhum com 1 dia; os dias fechados sempre contam como descanso), *Integral* (regra da 2.35) ou *Somente dias fechados*.
- **Revisão administrativa obrigatória:** toda semana parcial aparece como "⚠ Revisão administrativa", até a confirmação do escritório contábil e da CCT. As férias não são tratadas como substitutas automáticas do descanso.
- **Times:** o limite de ausências passou a ser **por dia**. A coincidência só acontece nos dias estritamente necessários e de preferência junto de uma ausência que já existe, não de outra folga. As férias já cadastradas nunca contam como violação.
- **Avisos fiéis ao algoritmo:** os avisos dos times são gerados a partir da escala final, com o dia, os nomes e o motivo (inevitável, com os números, ou ampliação necessária para a cobertura ou para as novatas). O texto antigo "continua sem coincidir" foi removido.
- **Novatas:** se as veteranas do time estiverem de férias ou afastadas, a semana não é mais bloqueada; aparece um alerta para a gerência acompanhar. Se a falta de veterana vier de uma folga, continua sendo erro.
- **Gerência:** o aviso cita quem está de férias quando o dia fica sem gerência.

### Tipos de ausência
- Cadastro de **Férias (V)**, **Licença / afastamento (L)** e ausências justificadas (**A**: dispensa autorizada, folga de banco de horas, treinamento externo, atestado e outra).
- Férias e licenças tiram a pessoa do rodízio. As ausências justificadas contam como dia de expediente, como o feriado dispensado, e **não substituem o descanso semanal**.
- Aparecem no calendário ("📋 Ausência"), na lista do dia, na escala semanal, no relatório e no CSV.
- Aviso quando as férias não começam numa segunda-feira (dia preferencial).
- Compatível com a 2.35: as férias continuam em `vacations`, e as demais ausências ficam no campo novo `absences`.

### Testes
- `testes/comum.py`: os testes rodam no Windows e no Linux (localiza o Chrome ou o Edge, saída em UTF-8 e servidor local automático).
- `testes/rodar_todos.py`: executa toda a bateria.
- `testes/v236_testes.py`: 29 verificações novas (férias no meio da semana, retorno de férias, regras configuráveis, dispensa, licença, novatas sem veterana, gerente de férias, Natal com férias simultâneas e times desequilibrados, cadastro pela interface).
- Os 48 testes originais continuam aprovados.

## 2.35 — 04/12/2026 (branch v2.35-times-ferias — ainda não publicada)

### Times do atendimento, novatas e férias
- **Time 1 e Time 2:** o almoço é identificado pelo time (Time 1 das 11h às 13h, Time 2 das 13h às 15h; horários configuráveis). Os cargos do atendimento entram nos times (padrão: Gerente, Sub Gerente e Vendedor).
- **Segundo dia de folga:** nunca duas pessoas do mesmo time no mesmo dia. Férias contam como ausência; se não houver outra saída, o app amplia e explica no aviso.
- **Novatas:** são consideradas novatas até 6 meses de casa (configurável), pela data de admissão. A novata sempre trabalha com pelo menos uma veterana do time. O painel avisa quando um time concentra novatas, quando um time está sem gerência ou quando alguém do atendimento está sem time.
- **Férias:** períodos por funcionário. Os dias aparecem como "🏖 Férias" (código V) no calendário, na escala semanal, no relatório e no CSV. A pessoa sai do rodízio e da cobertura, e o ajuste automático considera as férias.
- **Cadastro:** campos novos Time do almoço, Data de admissão e Férias. A lista da equipe mostra os selos Time, Novata e Férias.
- **Termo:** "folgas adicionais" passou a ser "segundo dia de folga".
- **Testes:** 48 verificações, incluindo times, novatas e férias (G1–G4).

## 2.34 — 03/12/2026
- Calendário: cada dia mostra a etiqueta "🌴 FOLGA" acima dos nomes, deixando claro que são os folguistas do dia. A legenda foi reforçada no mesmo sentido.

## 2.33 — 03/12/2026

### Ajuste automático da cobertura (ligado por padrão)
- **Gerência:** cargos de gerência (Gerente, Sub Gerente, Supervisor, Encarregado, Coordenador, Líder) nunca folgam no mesmo dia, e há sempre alguém da gerência na loja.
- **Cargo com uma só pessoa** (ex.: Escritório): no dia da folga dela, o cargo fica sem ninguém.
- **Mínimo impossível na semana** (ex.: 6 vendedores, mínimo 5, semana com feriado): é reduzido só o necessário (5 → 4) e somente nessa semana.
- Todo ajuste aparece em "🤖 Ajustes automáticos aplicados", no aviso de geração, no calendário e na escala da semana.
- A chave "Ajuste automático da cobertura" fica em Funcionamento e cobertura; desligada, os mínimos valem exatamente como foram informados.
- Testes: 43 verificações, incluindo a configuração original da equipe (dez/26–jan/27 inteiro gerado sem mudar nenhum mínimo).

## 2.32 — 03/12/2026

### Correção: calendário "Sem escala" (a geração não salvava nada)
- Causa 1: um cargo com uma só pessoa e mínimo 1 (Gerente, Escritório). Na 5×2 essa pessoa precisa folgar em dia aberto, então nenhuma semana fechava a conta.
- Causa 2: nas semanas com feriado em dia útil (Natal e Ano-Novo), sobram 5 dias para folga. Com 6 vendedores e mínimo de 5, não cabem as 6 folgas.
- Antes, uma única semana impossível descartava o período inteiro, e a mensagem falava em "50h24 excedem o limite", que não era a causa real.

### Novidades
- **Quem cobre na folga:** cada cargo pode ter um substituto (ex.: Sub Gerente cobre Gerente). O substituto só conta além do mínimo do próprio cargo.
- **As semanas viáveis são salvas** e as impossíveis ficam bloqueadas, com o motivo e a sugestão de correção (mínimo máximo possível, substituto ou mais pessoas). O calendário mostra o aviso e os dias "⚠ Bloqueada".
- **Aviso no cadastro de mínimos:** mostra quantas pessoas há em cada cargo e alerta quando o mínimo é igual ao número de pessoas.
- **Capacidade de folgas:** os feriados não contam mais como dias disponíveis para folga.
- **Testes:** 40 verificações, incluindo o cenário da equipe real.

## 2.31 — 17/11/2026

### Correção: sábado aparecia "Fechado" com a caixa marcada
- Causa: o calendário segue o funcionamento gravado, mas a caixa marcada (ou o botão "Segunda a sábado") só era gravada depois de tocar em "Salvar", bem mais abaixo na tela.
- Agora os dias de funcionamento são salvos na hora, as escalas futuras são refeitas automaticamente e aparece uma confirmação: "Funcionamento salvo: aberto Seg a Sáb • fechado: Dom".
- O calendário mostra "🏪 Loja aberta: … • fechada: …", com um atalho "alterar".
- O modelo de funcionamento gravado fica em destaque (fundo verde e “✓ Selecionado”). Nova opção “Segunda a domingo”. Cada dia vira um botão verde (“Abre”) ou cinza (“Fechado”).
- Cobertura mínima, folguistas e feriados: o botão fica laranja ("Salvar alterações pendentes") enquanto houver mudança não salva.

## 2.30 — 16/11/2026

Base: 2.29 (blob 97c50223498301c9d4883932aba18dea7d15b33f). Mesmas chaves de armazenamento (`mundial_escalas_v2` e `escala_rotativa_dados_local_2_8`): os dados já salvos continuam válidos.

### Conformidade legal (EC 141/2026)
- Limite semanal automático pela data de cada semana: 44 h até 15/12/2026, 42 h de 16/12/2026 a 15/12/2027 e 40 h a partir de 16/12/2027. A semana que atravessa uma mudança usa o limite mais novo. Também é possível fixar o limite em 44, 42 ou 40 h.
- Jornada diária: até 8 h sem alerta. Até 8h24 na transição gera alerta (liminar do STF nas ADIs 8041/8042, de 12/11/2026, ainda pendente de referendo). Acima disso, só com acordo ou convenção de compensação. Acima de 10 h, a escala é bloqueada.
- Intervalo para refeição (CLT, art. 71) gera alerta. Descanso entre jornadas abaixo de 11 h (CLT, art. 66) bloqueia a escala.
- Regra do domingo no comércio (Lei 10.101/2000, art. 6º): quando a loja abre aos domingos, folga no domingo ao menos 1 vez a cada 3 semanas, ou a cada 2 (quinzenal). Vale no gerador e na validação.
- Nova aba "Lei 5×2 & conformidade": linha do tempo, situação no STF, parâmetros legais e diagnóstico de transição por colaborador.

### Interface
- Faixa com a regra em vigor e a contagem de dias até a próxima etapa.
- Modelos de jornada: 40 h (8h–18h com 2 h; 9h–18h com 1 h) e 42 h (8h–18h com 1h36). O padrão de novo cadastro passa a ser 40 h com 8h–18h e 2 h.
- Atalhos de funcionamento (segunda a sábado; segunda a sexta) e de período (mês atual, próximo mês, 3 meses, transição).
- Calendário compacto: o dia fica separado da contagem de presentes (selo verde) e os nomes de quem folga aparecem em etiquetas. Novo modo Lista, padrão no celular. O calendário do período passa a ser recolhível.

### Correções
- Duas tags `<style>` soltas invalidavam regras de CSS do calendário.
- Escape de HTML em cargos e datas bloqueadas (XSS).
- Datas especiais salvas ou removidas reconferem as semanas futuras automaticamente.
- "Limpar dados locais" baixa um backup antes de apagar.
- Desempenho: cache por renderização. O calendário com 250 pessoas caiu de 4,3 s para 0,24 s.

### Testes
- `testes/e2e_v2_30.py` (Playwright + Chrome, dados fictícios): 34 verificações, todas aprovadas. Cobrem 5×2/F/H, 24/25/26 de dezembro, bloqueio de 44 h após 16/12/2026, regra do domingo, regressão 26/12→01/12, XSS, 250 funcionários e telas de 375/768/1440 px.
- Ainda não testado: iPhone real (Safari), impressão física e uso em várias abas ao mesmo tempo.
