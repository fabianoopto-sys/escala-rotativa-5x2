# METODOLOGIA MUNDIAL DE AUTOCONHECIMENTO E DESENVOLVIMENTO PROFISSIONAL

Status: **preliminar**. Pesos, limites e instrumento dependem de validação administrativa e pedagógica e serão calibrados após o Marco Zero.
Não é instrumento psicológico, não faz diagnóstico de personalidade e não substitui avaliação profissional humana.

Código: `plataforma/src/modulos/autoconhecimento_regras.js` (regras puras), `autoconhecimento.js` (banco/fluxos), `conteudo/autoconhecimento.js` (instrumento, modelos de feedback, unidade pedagógica), `publico/espelho.js` (telas).

## 1. Fluxo

Autoavaliação inicial → Marco Zero (avaliação diagnóstica) → Meu Espelho Profissional → feedback educativo → plano individual → treinamento → reflexões → reautoavaliação → reavaliação → evolução → reconhecimento.

## 2. Autoavaliação

- Instrumento versionado (`auto_instrumentos`), aprovado **somente pela administração**. Sem aprovação, nada é exigido nem aplicado.
- Perguntas sobre **comportamentos observáveis**, com exemplo concreto. Três dimensões registradas separadamente:
  - **frequência declarada**: Raramente … Consistentemente;
  - **confiança** (segurança): Nenhuma … Total segurança;
  - **domínio percebido**: Ainda estou aprendendo … Consigo ensinar outras pessoas.
- Sexta opção: "Ainda não tive oportunidade de realizar esta atividade". Ela é excluída do cálculo e **nunca vira zero**.
- Só aparecem as competências aplicáveis à função e à loja (requisito "não aplicável" exclui).
- A orientação explica que não há vantagem em exagerar nem em minimizar, e que a autoavaliação não entra em nota, promoção, salário ou disciplina.
- **Antes do Marco Zero:** com o instrumento aprovado, a prova diagnóstica só começa depois da autoavaliação inicial. O registro guarda `antes_marco_zero`.
- **Imutável depois do envio** (triggers impedem alteração e exclusão). O rascunho é salvo enquanto a pessoa responde.

## 3. Avaliações independentes

| Modalidade | Fonte | Observação |
|---|---|---|
| A. Autoavaliação | instrumento | nunca altera o ICP |
| B. Conhecimento teórico | questões objetivas das provas | múltipla escolha, V/F, associação |
| C. Julgamento situacional | questões situacionais das provas | itens distintos de B (sem dupla contagem) |
| D. Aplicação prática | avaliação prática (checklist) | item do checklist → competência |
| E. Observação da liderança | avaliação estruturada da gerência | mesma escala do checklist |

- **Independência:** a liderança só vê a autoavaliação depois de concluir a sua observação estruturada **posterior** a ela. Até lá, o espelho mostra "oculta" e o feedback comparativo é bloqueado.
- A percepção da liderança é uma das quatro fontes (15%), não a verdade absoluta. O funcionário pode pedir esclarecimento ou revisão no próprio espelho.

## 4. ICP — Índice de Competência Profissional (0–100)

- Pesos iniciais: teórico 30%, prática 35%, situacional 20%, liderança 15%. Configuráveis com precedência **competência > função > padrão**.
- Peso 0 significa modalidade não aplicável. Metodologia específica preliminar para CU01/CU02 (conhecimento factual): teórico 70% e situacional 30%.
- Conversão: escala de 5 pontos → `(v − 1) × 25`. Checklist: atende 100, parcial 50, não atende 0; "não observado" é excluído.
- Para cada competência e modalidade vale a evidência mais recente. Para o "início", vale a primeira posterior à autoavaliação inicial.
- O valor é a média ponderada das modalidades **com evidência**, renormalizada pelos pesos disponíveis.
- Estados possíveis:
  - **completo**: há evidência em todas as modalidades aplicáveis;
  - **parcial**: falta modalidade obrigatória (teórica ou prática) ou alguma outra;
  - **inconclusivo**: cobertura menor que 50% do peso;
  - **não avaliado**: sem evidência, valor nulo. **Ausência nunca vira zero.**

## 5. IAP — Índice de Autopercepção Profissional

- Competência comparável: autopercepção calculada só com itens **comparáveis** e ICP completo ou parcial.
- Equivalência documentada:
  - frequência: o comportamento perguntado é o mesmo dos critérios do checklist;
  - domínio: as 5 opções correspondem aos 5 níveis da matriz;
  - confiança: não comparável, exibida à parte.
- `diferença = autopercepção − ICP`; `IAP = 100 − |diferença|`. Exemplo: 95 − 65 = +30 → IAP 70.
- IAP individual e coletivo: **média das diferenças absolutas**, para que positivas e negativas não se anulem. A cobertura mostra comparáveis ÷ aplicáveis.
- Conclusivo só com ≥ 3 competências comparáveis. Abaixo disso, o resultado é preliminar, com as limitações listadas.
- **Uso exclusivamente pedagógico.** Não é usado para remuneração, promoção, desligamento, disciplina, ranking individual ou competição entre lojas. Não altera os pesos do IEM.

## 6. Interpretação (configurável por competência)

| Diferença absoluta | Faixa |
|---|---|
| até 10 pontos | percepção próxima do desempenho |
| de 10 a 20 pontos (exclusive) | oportunidade de reflexão |
| 20 pontos ou mais | prioridade de investigação e desenvolvimento |

- Diferença negativa → **potencial ainda pouco reconhecido**. Diferença positiva → **oportunidade de aproximar confiança e competência**.
- Resultado com evidência parcial é marcado como indicativo.
- Nenhum rótulo de personalidade (arrogância, insegurança, honestidade) é atribuído.

## 7. Feedback educativo

- Modelo determinístico em 8 partes:
  1. o que foi declarado;
  2. o resultado demonstrado;
  3. as evidências;
  4. a diferença;
  5. o significado pedagógico;
  6. as ações;
  7. o prazo;
  8. a próxima avaliação.
- Os textos de significado são os aprovados no pedido (acima, abaixo e alinhada). São editáveis em `parametros.modelos`.
- A liderança revisa e edita antes de registrar. Depois do registro, o feedback é imutável e agenda o acompanhamento. O funcionário registra ciência uma única vez.
- Resultados abaixo da meta aparecem com a distância até a meta. Sem IA externa.

## 8. Reflexões, reautoavaliação e histórico

- **Reflexões** curtas (até 600 caracteres), opcionais, em 7 momentos. Imutáveis, uma por momento e referência.
- **Reautoavaliação:** abre quando há reavaliação programada (prova não diagnóstica disponível ou agendada, ou plano com reavaliação em até 7 dias, ainda não realizada).
  - Enquanto pendente, o funcionário não vê resultados posteriores ao corte.
  - A prova de reavaliação só começa depois da reautoavaliação.
  - A autoavaliação inicial é preservada.
- **Evolução:** a diferença inicial é comparada com a atual (reduziu, manteve ou aumentou, com tolerância de 3 pontos). Queda da autopercepção com competência estável ou maior é sinalizada como possível reconhecimento de novas limitações, **não como regressão**.
- **Histórico:**
  - um ponto por data com registro real, sem preencher lacunas;
  - linhas de autopercepção e ICP, meta tracejada, eventos (diagnóstico, reavaliação, treinamento, feedback) e IAP na tabela;
  - avisos quando o instrumento muda de versão ou quando a metodologia (pesos e limites) mudou desde feedbacks anteriores.

## 9. Plano adaptativo

- **Confiança acima do demonstrado:** revisão direcionada, estudo de caso, exercícios, demonstração prática, mentoria, feedback com evidências, reavaliação.
- **Desempenho acima da autopercepção:** consolidação, reconhecimento, atividades progressivas, aplicação prática, mentoria **somente** com validação de autonomia e aprovação gerencial.

## 10. Medalha AUTOCONHECIMENTO — CONHECER-SE PARA EVOLUIR

- Exige seis critérios:
  1. autoavaliação inicial;
  2. 2 reflexões;
  3. feedback com ciência registrada;
  4. acompanhamento do plano realizado (registro humano);
  5. prática registrada depois do feedback;
  6. evolução de +5 no ICP ou manutenção ≥ 75 (casos de desempenho elevado desde o início).
- **Nunca** é concedida por uma diferença pequena entre autoavaliação e nota, o que evita respostas ajustadas.
- Não penaliza respostas honestas. Fica fora do IEM.

## 11. Painel gerencial e privacidade

- Acesso: o próprio funcionário, a liderança da loja (gerente) e a administração. Avaliadores não têm acesso ao espelho nesta versão. Consultas da liderança ficam registradas na auditoria.
- O painel mostra:
  - competências com maiores diferenças (agregado coletivo, só com ≥ 5 pessoas comparáveis);
  - necessidades individuais e pontos fortes pouco reconhecidos, em **ordem alfabética, sem números de divergência individuais**;
  - cobertura, evidências, feedbacks, planos e reavaliações.
- Filtros por loja (seletor global validado no servidor), função, competência e período.
- Nenhum resultado individual aparece em painéis coletivos.

## 12. Calibração após o Marco Zero

Revisar com dados reais:
- pesos por competência e função;
- limites 10/20;
- mínimo de 3 comparáveis e grupo mínimo de 5;
- metodologia específica de cultura;
- textos do instrumento e dos modelos de feedback;
- critérios da medalha.

Toda mudança de parâmetro gera nova versão, e o histórico avisa sobre a perda de comparabilidade.
