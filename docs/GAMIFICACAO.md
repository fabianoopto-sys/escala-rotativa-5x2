# MUNDIAL EVOLUTION — metodologia (gamificação e comparação entre lojas)

Código: `plataforma/src/modulos/evolution_regras.js` (regras puras, testadas) e `evolution.js` (banco). Interface: `publico/evolution.js`.
Todos os parâmetros abaixo são **PROVISÓRIOS** (versão 0) até validação administrativa; alteráveis em *Configurar Evolution*, sempre com nova versão, justificativa e responsável.

> **MISSÃO MUNDIAL** — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”. O lema não substitui a declaração formal de missão da empresa (pendente de validação).
> Filosofia: Eu evoluo. Minha equipe evolui. A Mundial evolui.

## 1. Três conceitos separados

| Conceito | Para quê | Entra na classificação entre lojas? |
|---|---|---|
| Pontos individuais | reconhecimento, nível, medalhas | **Não** (mostrados em absoluto e por participante) |
| Pontos e conquistas coletivas | missões da loja | Não (missões têm metas proporcionais) |
| **IEM** (Índice de Excelência Mundial) | comparar lojas | **Sim** — só ele, e só entre lojas classificáveis |

## 2. Elegibilidade (competição entre lojas)

- Padrão: Gerente, Sub Gerente, Vendedor, Caixa. Demais funções: desenvolvimento individual (Academia, medalhas, certificados), fora do índice.
- Ordem de decisão: registro individual vigente → registro da função vigente → padrão por função.
- Funcionário com várias funções (`funcionario_funcoes`): elegível se qualquer função for; **conta uma única vez**; competências de todas as funções.
- Registro (`ev_elegibilidade`, somente inclusão): alvo, participa, início, encerramento, loja, função, justificativa, responsável, data. **Início não pode ser anterior a hoje** (impede exclusão retroativa para manipular resultado).
- Fora do denominador, sem penalidade: em integração (admissão há menos de 60 dias), participação efetiva < 50% do período (férias, licença, afastamento, atestado descontados dia a dia), função não elegível.
- Lotação histórica (BETA 0.3, §13): cada pessoa conta **uma vez** por período, na loja onde passou mais dias ativos; função = a vigente no último dia ativo. Desligado entra nos períodos em que esteve ativo (com dados até o último dia de vínculo) e sai dos posteriores. Readmitido volta em integração.

## 3. Indicadores por participante (0–100)

Estados: `ok` (valor), `pendente` (avaliação ainda não feita), `sem_dado` (nada a medir no período), `nao_aplicavel`. **Só `ok` entra na média; nunca vira zero.**

| Indicador | Peso | Fórmula | Fonte |
|---|---|---|---|
| Atendimento presencial | 25 | % da última avaliação prática concluída (atende = 1, parcial = 0,5, não observado excluído) | `avaliacoes_observadas` |
| Conhecimento da função | 20 | min(100, nota ÷ 70 × 100) da prova mais recente (exceto cultura) | `provas` |
| Evolução (Marco Zero) | 20 | média por módulo de max(ganho, manutenção) — ver §4 | `provas` |
| Planos de estudo | 15 | reavaliações feitas até a data prevista ÷ planos com prazo no período (prazo caído em férias/afastamento sai da base) | `planos` |
| Cobertura de competências | 10 | competências na meta ÷ aplicáveis; `pendente` se menos de 50% avaliadas | matriz |
| Cultura e história | 5 | nota da prova de cultura mais recente | `provas` |
| Colaboração comprovada | 5 | min(100, 50 × colaborações validadas como responsável). Sem registro = **zero real** | `ev_colaboracoes` |

## 4. Marco Zero e evolução

- Marco Zero = primeira prova **diagnóstica** finalizada e corrigida de cada módulo. Resultado atual = a mais recente posterior. Repetições não acumulam; nova diagnóstica não redefine o Marco Zero.
- Ganho normalizado = (atual − inicial) ÷ (100 − inicial), limitado a 0–1 → quem parte de 40 e chega a 70 conquista 50%; partir baixo não dá vantagem desproporcional.
- Manutenção = resultado atual, se atual ≥ 85 e não caiu mais que 5 em relação ao Marco Zero → quem já é excelente não é prejudicado.
- Indicador = max(ganho × 100, manutenção). Enquanto `marcoZeroConcluido = falso`, todo IEM é **preliminar**.
- Rebaixar de propósito o Marco Zero não compensa (ganho limitado; manutenção exige ≥ 85). Provas equivalentes vêm do mesmo banco aprovado, por competência e dificuldade.

## 5. IEM da loja

Para cada indicador: média dos participantes elegíveis com dado; cobertura = com dado ÷ denominador (elegíveis aos quais o indicador se aplica).
`IEM = Σ peso × média ÷ 100`, somente com indicadores que têm dado. **Pesos de indicadores sem dado não são redistribuídos.**

| Status | Condição |
|---|---|
| Sem participantes | nenhum elegível |
| Sem dados | nenhum indicador com dado |
| Não classificável (provisório) | < 2 elegíveis, ou algum indicador sem dado, ou cobertura < 60% em algum indicador |
| Preliminar | classificável, Marco Zero não concluído |
| Oficial | classificável e Marco Zero concluído |

Exibidos: participantes, elegíveis, exclusões por motivo, por indicador (média, n, denominador, cobertura, pendentes, não aplicável, contribuição), pesos com dados, confiabilidade (alta ≥ 80% de cobertura média e mínima ≥ 60%; média ≥ 60%; baixa), período, versão dos parâmetros e resultado por função (quando a composição difere).
Faixas da loja (pelo IEM classificável): Em formação < 50 ≤ Bronze < 65 ≤ Prata < 80 ≤ Ouro < 90 ≤ Excelência.

## 6. Reconhecimentos entre lojas

Excelência Mundial (IEM **padronizado por função** quando `comparacaoPorFuncao` — §15), Superação Mundial (evolução), Equipe do Conhecimento (planos), Excelência em Atendimento, Equipe Multiplicadora (colaboração), Missão Cumprida (todas as missões da loja concluídas).
Só lojas com dado comparável (cobertura ≥ mínima e ≥ 2 elegíveis; IEM apenas se classificável). Menos de duas → "sem dados comparáveis". Diferença < 3 pontos → **empate técnico** (todas recebem). Conquistas simultâneas permitidas. Histórico em `ev_conquistas`; estrutura pronta para troféus físicos itinerantes.

## 7. Pontos (individuais)

| Regra | Pontos | Chave única (sem duplicidade) |
|---|---|---|
| Concluir módulo | 100 | funcionário + módulo (uma vez) |
| Meta de conhecimento (nota ≥ 70) | 150 | funcionário + módulo + temporada |
| Evolução validada (ganho ≥ 30%) | 100 | funcionário + módulo + temporada |
| Plano concluído no prazo | 100 | plano |
| Nova competência prática (avaliação prática, nível ≥ 3 ou autônomo, com evidência) | 200 | funcionário + competência |
| Certificação | 300 | número do certificado |
| Mentoria validada | 150 | colaboração |
| Desafio coletivo (missão concluída) | 500 (para a loja) | missão + loja + temporada |
| Cobertura técnica / toda a equipe no módulo obrigatório | 500 / 1.000 | parâmetros preparados (sem regra automática ainda) |

`ev_pontos`: identificador, participante, loja, temporada, origem, atividade, data, pontos, regra, evidência, validação, chave. Imutável (gatilho); correção só por **estorno justificado** (lançamento negativo vinculado). Eventos datados em temporada encerrada não geram pontos depois do encerramento.
Níveis individuais: Bronze 0 • Prata 2.500 • Ouro 5.000 • Platina 10.000 • Diamante 20.000 • Excelência Mundial 35.000. **Não se confundem com Júnior/Pleno/Sênior.**

## 8. Missões (metas proporcionais)

Academia em Dia (≥ 80% sem plano vencido) • Nossa História, Nosso Orgulho (≥ 80% com cultura ≥ 70) • Atendimento Nota 90 (média ≥ 90) • Equipe Preparada (cobertura média ≥ 80) • Conhecimento Compartilhado (colaborações ÷ participantes ≥ 34%) • Superação Mundial (evolução média ≥ 50).
Exemplo: Loja 1 com 8 de 10 (80%) e Loja 2 com 3 de 3 (100%) conquistam a mesma missão.

**Missão Mundial (cooperativa):** desbloqueia somente quando **todas** as lojas com participantes cumprem: IEM classificável ≥ 90; Nossa História; Atendimento; Academia em Dia; Equipe Preparada; mentoria entre lojas recebida por cada loja. Exige ao menos duas lojas.

## 9. Medalhas

**AUTOCONHECIMENTO — CONHECER-SE PARA EVOLUIR** (BETA 0.7): conquista individual **fora do IEM** e fora da competição entre lojas. Exige autoavaliação inicial, 2 reflexões, feedback com ciência, acompanhamento do plano, prática registrada após o feedback e evolução (+5 no ICP) ou manutenção da excelência (≥ 75). Nunca é concedida por diferença pequena entre autoavaliação e nota. Detalhes em `METODOLOGIA_AUTOCONHECIMENTO.md`.

Guardião da História (cultura ≥ 80) • Mestre do Atendimento (prática ≥ 90) • Especialista Óptico / em Joias / Mestre do Tempo / Especialista Home (todas as competências técnicas do segmento na meta — **só aparecem para quem tem essas competências ativas na função**) • Aprendiz Contínuo (3 avaliações na temporada) • Multiplicador (2 colaborações) • Superação (ganho ≥ 50%) • Missão Cumprida (loja concluiu missão) • Excelência Coletiva (IEM da loja ≥ 85) • Embaixador Mundial (certificação + cultura ≥ 90 + colaboração).

## 10. Privacidade

- Painel coletivo (tablets/monitores): só dados coletivos; nenhum nome, nota individual, avaliação comportamental, dado trabalhista ou ranking de pessoas. Equipes com menos de 3 elegíveis: indicadores suprimidos, só conquistas e progresso de missões.
- Gerente: a própria loja + índice coletivo das demais (parâmetro `gerenteVeComparativo`). Funcionário: os próprios dados e painéis coletivos.
- Permissões validadas no servidor, inclusive em exportações (`?estab=` / `X-Estabelecimento`).
- Proibido usar gamificação como critério automático de remuneração, promoção, demissão, medida disciplinar ou alteração contratual. Questionário de estilos não gera pontos.

## 11. Temporadas e versões

Temporadas trimestrais (demonstração). Encerrar congela o resultado (`ev_temporadas.resultado`) com a versão dos parâmetros; a linha não pode mais ser alterada (gatilho). Parâmetros: `ev_parametros`, somente inclusão.

## 12. Liderança (fora do IEM)

Por loja: avaliações realizadas, feedbacks (revisões respondidas), treinamentos agendados, planos acompanhados, integração (marcos realizados ÷ devidos), mentorias, cooperação entre lojas, cobertura de competências — totais e por pessoa da equipe.

## 13. Lotação histórica e atribuição de resultados (BETA 0.3)

- Fonte: `funcionario_historico` (somente inclusão; correção = evento que anula outro). Código: `src/modulos/historico.js`.
- Pontos: a loja do lançamento é a lotação do funcionário **na data do evento** (transferência não leva pontos antigos para a nova loja). Evento anterior a qualquer vínculo registrado usa a loja do cadastro.
- Temporada: participante na loja majoritária do período (empate em dias → lotação mais recente); participação efetiva conta só dias de vínculo ativo (menos férias/afastamentos).
- Mentoria entre lojas recebida: conta para a loja do aprendiz na data da colaboração.
- Temporadas encerradas e meses fechados **nunca** são recalculados: um evento retroativo registra aviso e só afeta períodos abertos. Correções administrativas ficam auditadas (responsável, justificativa, data).

## 14. Fechamento mensal do IEM

- `ev_iem_mensal`: um registro por loja e mês (`UNIQUE`), imutável (gatilho) exceto a conferência administrativa, registrada uma única vez.
- Grava: período, participantes, elegíveis, avaliações no mês, cobertura, pesos com dados, indicadores com denominadores, pesos aplicados, exclusões, resultado por função, índice padronizado, confiabilidade, IEM, status, versão dos parâmetros, metodologia (`IEM-0.3`), origem (agendador/manual/demonstração), data e responsável.
- IEM mensal = situação ao fim do mês com as evidências registradas até então. **Sem nenhuma avaliação registrada até o fim do mês → "sem dados" (IEM vazio)**; colaboração zero sozinha nunca forma índice.
- Agendador (diário): fecha todo mês encerrado ainda sem registro, a partir do primeiro mês com avaliação (no máximo 36 meses). Idempotente.
- Histórico (`/api/evolution/historico`): mensal, trimestral, semestral, anual e acumulado desde o Marco Zero. Período agregado = média dos meses com IEM; cobertura n/total informada; lacunas nunca preenchidas. Comparação com o mesmo período do ano anterior marcada **não diretamente comparável** quando muda a metodologia/versão ou a quantidade de meses com dado. Consolidado Mundial = média ponderada pelos elegíveis, só nos meses em que todas as lojas com participantes têm IEM da mesma metodologia.
- Demonstração: 12 meses anteriores ao primeiro fechamento real são **simulados** (metodologia `IEM-0.2`, marcador vazado e aviso). Fora da demonstração, nada é simulado.

## 15. Auditoria de metodologia (provisória até a homologação do Marco Zero)

Pergunta: o IEM remove vantagens indevidas? A média simples por pessoa **não basta** quando funções, oportunidades e critérios diferem.

| Fonte de vantagem | Tratamento | Situação |
|---|---|---|
| Tamanho da equipe | médias por participante; pontos nunca comparam lojas | ✅ |
| Composição de funções | **índice padronizado por função**: cada loja recalculada com a mesma composição de referência (soma das equipes nas funções comuns) e as médias de cada função dentro dela; diferença ≥ margem de empate sinaliza "influência da composição" | ✅ novo (teste: Loja A 1 gerente + 9 vendedores, Loja B 2 + 2, mesmo desempenho por função → IEM simples 72 × 80, padronizado igual, empate técnico) |
| Funções exclusivas de uma loja | ficam fora da comparação padronizada e são listadas | ✅ (validar — PENDÊNCIAS 23) |
| Quantidade de avaliações | vale a avaliação mais recente por indicador; repetir prova não acumula | ✅ |
| Oportunidades elegíveis | planos: só prazos dentro do período e fora de férias/afastamento; cobertura: só competências aplicáveis à função | ✅ |
| Segmentos não aplicáveis | "não aplicável" sai do denominador; medalhas de especialista só para quem tem o segmento | ✅ |
| Transferências | lotação majoritária, uma vez por período (§13) | ✅ novo |
| Desligamentos | preservados nos períodos elegíveis; fora dos posteriores | ✅ novo |
| Admissões | integração (60 dias) fora do índice; participação efetiva mínima | ✅ |
| Ausências justificadas | dias descontados; prazos caídos nelas fora da base | ✅ |
| Atividades repetidas | chave única por conquista; última avaliação por indicador | ✅ |

Limitações registradas: competências e provas ainda não têm critérios distintos por função além dos requisitos cadastrados; com poucas pessoas por função o índice padronizado tem baixa confiabilidade (exibir junto da cobertura). Todos os parâmetros continuam **provisórios** (versão 0).


## 16. Missão Mundial — duas medidas (BETA 0.4)

- **A — Objetivos cumpridos** = desafios desbloqueados ÷ desafios × 100 (desbloqueado = todas as lojas ativas cumpriram).
- **B — Avanço em direção às metas** = média, por desafio e loja, de min(100, valor ÷ meta × 100); desafios sem dado não entram (informados).
- Nunca uma barra única ambígua: as duas aparecem lado a lado e rotuladas. **Troféu da União** = todos os desafios desbloqueados na temporada.
- Por loja: valor, meta, quanto falta e critério de desbloqueio. Novo desafio cooperativo: **Conhecimento compartilhado**.
- Painel de liderança: comparativo só **por pessoa** (mesma escala por indicador), fora do IEM, sem ranking de pessoas.
