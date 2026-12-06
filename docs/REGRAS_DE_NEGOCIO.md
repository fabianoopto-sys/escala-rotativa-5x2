# REGRAS DE NEGÓCIO

Regras da Escala 5×2 (jornada, domingos, times, segundo dia de folga): ver `HANDOFF.md` §3 e `CHANGELOG.md` 2.36.

## Empresa (somente fatos confirmados)

Óticas Mundial — fundada em 19/10/1979 por Kazumiti e Rosa, em Cornélio Procópio/PR. Dois estabelecimentos; a Loja 2 possui decoração. Usa ERP Five e Easydots.
**Missão, visão e valores: campos editáveis vazios até a definição oficial.** Nada de história, nomes completos, valores ou assinaturas inventados.

## Férias (CLT)

| Regra | Artigo | Implementação |
|---|---|---|
| Dias de direito por faltas injustificadas (30/24/18/12/0) | 130 | `diasDireitoPorFaltas` |
| Período aquisitivo de 12 meses e concessivo nos 12 seguintes | 130/134 | `periodosAquisitivos`, `fimConcessivo` |
| Fracionamento em até 3 partes, uma ≥ 14 dias e demais ≥ 5, com concordância | 134 §1º | erro se violar |
| Início vedado nos 2 dias antes de feriado ou DSR | 134 §3º | erro (DSR padrão = domingo, configurável) |
| Comunicação com 30 dias de antecedência | 135 | alerta + data "comunicar até" |
| Gozo após o concessivo = pagamento em dobro | 137 | erro |
| Abono até 1/3, pedido até 15 dias antes do fim do aquisitivo | 143 | erro/alerta |
| Pagamento até 2 dias antes do início | 145 | data "pagar até" |

- **Última data segura**: último início possível que ainda permite comunicar com 30 dias e gozar o saldo dentro do concessivo.
- **Alertas**: azul ≤ 180 dias, laranja ≤ 120/90, vermelho ≤ 60/30, vencido ou prazo de comunicação ultrapassado.
- **Períodos comerciais críticos** (Natal, Dia das Mães etc.): só alertam, nunca impedem obrigação legal.
- **Revisão administrativa obrigatória**: importações, ausência coincidente e qualquer ponto ambíguo.
- **Semana parcial de férias na escala** (2.36): regra `proporcional` por padrão (`round(2N/7)` dias de descanso para N dias disponíveis), com alternativas `integral` e `mínimo`. **Pendente de confirmação do contador/CCT**; a escala mostra "⚠ Revisão administrativa".

## Ausências

Tipos: licença, afastamento, dispensa, banco de horas, treinamento, atestado, outra. Na escala: férias = `V`, licença/afastamento = `L`, demais = `A` (conta como expediente, como `H`, e não substitui a folga `F`). Atestado guarda só o necessário (sem CID nem dados de saúde).

## Competências

- Níveis 1–5; nível ≥ 3 com autonomia = profissional autônomo.
- Classificação por função: essencial, operacional, desejável, não aplicável (ajuste individual possível).
- **Não avaliado não é zero.** Média geral **nunca** esconde deficiência em competência essencial.
- Coletivo: dependência de especialista (≤ 1 autônomo em competência essencial) e cobertura no almoço (cada equipe precisa de autônomo enquanto a outra almoça).
- **Nomenclatura (BETA 0.4):** "Equipe A/B" (equipes de almoço) e "Equipe Loja 1/2" (Evolution). Identificadores internos preservados (`time_almoco` = '1'/'2').
- **Mapa da matriz:** concentração = até 1 autônomo; necessidade coletiva de treinamento = metade ou mais das pessoas que precisam da competência abaixo da meta (mín. 2). Sinais calculados só das avaliações registradas (nada inventado).
- **Comparativo das equipes de almoço:** teórica = composição; efetiva = composição menos férias e ausências registradas na data. A composição nunca garante presença da gerência em todos os momentos. Aplicar uma composição exige aprovação da gerência (registrada na auditoria).

## Central de treinamentos (BETA 0.4)

- Fluxo: necessidade (planos ativos) → sugestão (individual, dupla, coletivo ≥ mínimo, entre lojas) → programação → execução → registro → reavaliação → resultado.
- Horário: primeiro horário comum **dentro da jornada de todos** (participantes e mentor), fora de todas as faixas de almoço envolvidas, folgas da escala importada, férias, ausências e feriados; evita a primeira e a última hora da jornada.
- Modalidade: individual = 1; dupla = 2; coletivo ≥ 3 da mesma loja; entre lojas ≥ 2 de duas lojas ou mais (somente administração).
- **Nunca concluído automaticamente:** o registro só a partir da data, com presença de cada participante e evidência (≥ 10 caracteres); sem presentes → cancelar com motivo. Registro e cancelamento são definitivos (gatilhos no banco).
- Reavaliação agendada só para presentes (padrão 30 dias, 7–120). Evolução = nível da **nova** avaliação registrada após o treinamento − nível antes; sem nova avaliação, nada é presumido.

## Agenda e disponibilidade (BETA 0.5)

- **Migração inicial (Cadastro › Importar da Escala 5×2):** usada uma vez na implantação para criar os cadastros a partir do backup da escala. Mostra prévia; aplica só as linhas novas ou a atualizar; ignora inválidas, duplicadas (id ou nome repetido no arquivo) e divergentes (id já vinculado a outra loja); vincula a cadastro existente só quando o nome é único e o cadastro ainda não tem id da escala; registra a admissão no histórico; guarda as semanas por loja.
- **Escala (integração de leitura):** só leitura do backup importado; nunca cria funcionário; vínculo por id da escala (nome igual é apenas sugestão; repetições = duplicidade, bloqueiam o vínculo). A escala não distingue DSR do segundo dia de folga: toda folga importada é "folga não identificada" (revisão solicitada) até o administrador classificar como DSR ou segundo dia de folga, com justificativa (≥ 10 caracteres), no máximo um DSR por semana; a classificação é registro imutável (nova classificação substitui pela mais recente) e não altera nenhum cálculo trabalhista.
- **Sincronização (BETA 0.6):** semiautomática e somente leitura. A pasta monitorada (ou envio) gera uma sincronização **pendente** com versão, data de atualização na fonte, período, incluídos/alterados/removidos e divergências; o administrador aplica ou descarta (motivo ≥ 10 caracteres). Situação da escala: inexistente, pendente, desatualizada (há pendência ou o período terminou), verificar (fonte não conferida além do prazo), incompleta (horizonte curto, semanas em revisão, não vinculados) ou atualizada.
- **Disponibilidade:** "confirmada" só com dia na escala, importação atualizada (≤ 7 dias, provisório) e almoço não provisório; senão "prevista". Folga, férias, feriado, ausência, desligamento ou outra atividade = "conflito"; dia marcado para revisão na escala = "revisão"; sem jornada = "insuficiente". Atividade não confirmada exige verificação humana registrada.
- **Cobertura:** tirar do atendimento o único gerente, deixar menos de 2 pessoas ou nenhum autônomo presente em competência crítica/essencial = impacto → aguarda aprovação do gerente com justificativa (≥ 10 caracteres).
- **Durações:** faixa por formato; fora da faixa só com justificativa; nunca fora de 5–960 min.
- **Reavaliação adaptativa:** 15 (crítica) / 30 (moderada) / 60 (pequena) / 180 (consolidada) dias; +7 com prática supervisionada; +7 sem conteúdo aprovado; prazo por competência quando configurado; resultado sempre aprovado por pessoa.
- **Lembretes:** simulados, configuráveis por tipo, com chave única (sem duplicidade); cancelamento remove lembretes pendentes e avisa os participantes.
- Nada é concluído automaticamente: registro só após a data, com texto do responsável.

## Academia Mundial — estrutura (BETA 0.6)

- Hierarquia: Academia → Escola → Trilha → Curso → Módulo → Aula → Atividade → Avaliação → Certificação; 9 escolas fixas (Cultura Mundial, Atendimento, Vendas, Óptica, Joalheria, Relojoaria, Mundial Home, Operações, Liderança).
- Todo item nasce em **rascunho**; editar um item aprovado cria nova versão e volta para revisão; só o administrador aprova; modelos nunca são aprovados (só clonados).
- O funcionário só vê o que está aprovado em toda a cadeia, em escola ativa, e aplicável à sua função; obrigatório/recomendado/opcional vem da configuração do curso — curso não aplicável nunca aparece como obrigação.
- Materiais não aprovados nunca são exibidos ao funcionário; arquivos só são servidos se pertencerem a material aprovado e permitido.
- "Marcar como estudada" é progresso declarado: não conclui treinamento, não emite certificado e não gera pontos.
- Importação estruturada (formato `academia-mundial/1`): prévia obrigatória; tudo entra como rascunho.

## Metodologia de Autoconhecimento (BETA 0.7)

- A autoavaliação inicial vem **antes** da avaliação diagnóstica (Marco Zero) quando o instrumento está aprovado pela administração. É imutável depois de enviada; "sem oportunidade" nunca vira zero; só competências aplicáveis à função.
- Avaliações independentes: autoavaliação, teórica, situacional, prática e observação da liderança. A liderança só vê a autoavaliação depois de concluir a sua observação.
- ICP (0–100) = média ponderada das modalidades com evidência (30/35/20/15, configurável). Estados: completo, parcial, inconclusivo, não avaliado. A autoavaliação nunca altera o ICP.
- IAP = 100 − média das diferenças **absolutas** (só competências comparáveis). É pedagógico: proibido usar para remuneração, promoção, desligamento, disciplina, ranking ou competição entre lojas.
- Faixas: até 10 próxima; menos de 20 reflexão; 20 ou mais prioridade (configurável). Sem rótulos de personalidade.
- Feedback em 8 partes, determinístico, editável antes do registro e imutável depois; agenda acompanhamento; ciência do funcionário uma vez.
- Reautoavaliação antes de reavaliação programada; enquanto pendente, o funcionário não vê resultados posteriores e a prova não começa.
- Painel gerencial sem ranking e com grupos mínimos de 5; acesso: próprio funcionário, gerente da loja e administração.
- Medalha de autoconhecimento fora do IEM, por participação e evolução.

## Academia e avaliações

- Todo conteúdo e questão nasce **rascunho** → revisão → **aprovado somente pela administração**. Questão aprovada editada volta para revisão (com versão).
- Prova usa só questões aprovadas, distribui dificuldade, evita repetir questões recentes, embaralha alternativas e **nunca envia gabarito ao navegador antes de finalizar**.
- Faixas do plano: < 50% crítica, < 70% moderada, < 85% leve, ≥ 85% consolidada. Reavaliação em 21/30/60/180 dias.
- Sem material aprovado, o plano **não recomenda estudo** — gera alerta para cadastrar conteúdo.
- Agendamento só dentro da jornada, fora do almoço do time, sem folga/férias/ausência/feriado.
- Avaliações observadas: só **comportamento observável**. Proibido julgar aparência, peso, idade ou características pessoais.
- Estilos de comportamento: autoconhecimento, **sem diagnóstico psicológico e sem validade psicométrica** (CFP/SATEPSI). Não entram em salário, promoção ou disciplina.
- Comparativo percepção × conhecimento × prática só após a avaliação da gerência concluída.

## Carreira

Júnior / Pleno / Sênior com pesos conhecimento 30, prática 30, situacional 20, processos 10, autonomia 10. Resultado é **sugestão** ("dados insuficientes" quando faltam dimensões). **Nenhuma promoção automática**: decisão humana com justificativa, registrada em auditoria.

## Certificados

Número global `AM-AAAA-NNNNNN`, sequência atômica, nunca reutilizado. Token de validação de 192 bits. Validação pública mostra só número, nome, certificação, categoria, carga, datas e status. Cancelamento exige justificativa; certificado não pode ser apagado. Natureza **interna e não acadêmica**. Assinaturas: espaços reservados até receber autorização e arquivos oficiais.

## Comunicação

Cores: vermelho (urgente), laranja (atenção), azul (informativo), verde (em dia). Descartar alerta vermelho exige justificativa. Fila com deduplicação por chave, janela 08:00–20:00, até 3 tentativas. WhatsApp só com consentimento (opt-in); **sem envio real nesta etapa**.

## Estabelecimentos

Seletor global: Consolidado (somente administração) ou uma loja; persiste na preferência do usuário e no navegador. Gerente/avaliador ficam presos à própria loja — pedido de outra loja por URL, parâmetro ou requisição direta é recusado (403), inclusive em exportações. Cores iniciais: Loja 1 #2563EB, Loja 2 #0D9488, Mundial dourado; configuráveis e sempre acompanhadas do nome. Na visão consolidada, cada loja aparece em bloco próprio (recolhível).

Férias (apresentação, sem mudar cálculos): concessivo vencido ≠ prazo de comunicação ultrapassado ≠ risco de vencimento ≠ revisão administrativa ≠ regular ≠ em aquisição; resumo separa funcionários de períodos aquisitivos.

## Mundial Evolution

Regras completas em `GAMIFICACAO.md`: lojas comparadas só pelo IEM proporcional (nunca pela soma de pontos), pesos versionados, sem redistribuição de pesos, sem vencedor artificial, elegibilidade sem efeito retroativo, pontos sem duplicidade e corrigidos por estorno, privacidade em equipes pequenas. Obrigações legais (férias, ponto, escalas) não são gamificadas.

## Histórico funcional (BETA 0.3)

A trajetória (admissão, transferência, função, carreira, desligamento, readmissão) é uma sequência de eventos com vigência, responsável e justificativa; nada é sobrescrito. Correção = novo evento que anula o anterior (o original fica visível). Transferência, desligamento, readmissão e correção: somente administração. O cadastro é a "foto atual" derivada do histórico. Afastamentos/retornos (ausências) e elegibilidade aparecem na mesma linha do tempo. Resultados do Evolution vão para a loja/função vigentes na data do evento; temporadas encerradas e meses fechados nunca são recalculados.

## Relatórios e decisões

Sem ranking público. Relatório de equipe **sem notas individuais**. Exportação individual só pela administração. Nenhuma decisão trabalhista exclusivamente automatizada. Gamificação nunca é critério automático de remuneração, promoção, demissão, medida disciplinar ou alteração contratual.
