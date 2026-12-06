# RELATÓRIO DE AUDITORIA — Plataforma Mundial BETA 0.7.0

Data: 06/12/2026. Branch local `v2.36-plataforma`. Sem push, sem merge na `main` e sem publicação. A escala oficial (2.34 na `main`, 2.36 em BETA) não foi alterada. Somente dados fictícios.

## 1. Escopo auditado

- **Comando mestre de conclusão** (§1–§4). O texto recebido termina em "## 5. IDENTIDADE".
- **Complemento obrigatório:** Metodologia Mundial de Autoconhecimento (§1–§18).
- Requisitos das BETAs 0.1–0.6, conferidos na `MATRIZ_RASTREABILIDADE.md`.

## 2. Resultado das baterias

| Bateria | Resultado |
|---|---|
| Node (`plataforma/testes/`, 9 arquivos) | 112/112 |
| Navegador (`testes/plataforma_e2e.py`) | 195/195, sem erros de JS |
| Auditoria de UX (`testes/plataforma_ux.py`, 12 aparelhos) | 633 verificações, 0 problemas |
| Escala (e2e, v236, check_auto, check_teams, repro_dez, sizes, beta_check) | aprovados (arquivos da escala não alterados) |

## 3. Problemas encontrados e corrigidos nesta etapa

| # | Problema | Correção |
|---|---|---|
| 1 | Teste de reagendamento da agenda dependia da data (horário ocupado em 28/12/2026) | Data relativa ao início da atividade + 7 dias |
| 2 | O teste do quiosque usava o endpoint antigo de autoavaliação | Atualizado para o novo instrumento (o segundo envio retorna 409) |
| 3 | A reautoavaliação continuava pendente depois de a reavaliação do plano já ter sido realizada | Ignora planos com prova finalizada vinculada |
| 4 | Competências de cultura (CU01/CU02) ficavam sempre inconclusivas por não terem prática observável | Metodologia específica preliminar (teórico 70 / situacional 30) |
| 5 | Horário final do acompanhamento podia passar de 59 minutos | Cálculo em minutos com formatação |
| 6 | A tabela do painel de desenvolvimento ficava estreita (37 px) a 320 px por causa de um rótulo longo no modo cartão | Coluna renomeada para "A desenvolver"; sem rolagem lateral a 320 px |
| 7 | O mapeamento checklist → competência lia os itens como lista | Lido pelos campos `id`/`competencia` |

## 4. Por que não é "1.0 RC1"

O nome só pode ser usado se os critérios técnicos forem atendidos. Isso não ocorreu:

1. O comando mestre chegou cortado na seção 5 (Identidade), portanto os critérios de entrega da RC1 não foram recebidos.
2. Os testes físicos ainda não foram feitos (iPhone/iPad com Safari, Galaxy Tab A9/A9+, impressão) — `ROTEIRO_HOMOLOGACAO.md`.
3. Itens 🏛️ da matriz continuam abertos: HTTPS na rede local, conteúdo pedagógico real, instrumento e pesos do autoconhecimento, parâmetros do Evolution, logo e assinaturas.
4. Integrações 🔌 (WhatsApp, APIs Easydots/ERP) dependem de fornecedores.

A entrega é a **BETA 0.7.0**, a versão mais avançada possível sem essas definições.

## 5. Bloqueios restantes

Detalhes em `PENDENCIAS.md`:
- itens 1–7 (gerais);
- itens 17–21 (Evolution);
- itens 24–41 (operação e Academia);
- itens 42–47 (autoconhecimento e o restante do comando mestre).

## 6. Garantias verificadas

- As chaves de armazenamento da escala não foram tocadas; `index.html` e `main` também não.
- Registros imutáveis protegidos por triggers: autoavaliações enviadas, reflexões, feedbacks, notas e auditoria.
- Sem dado não vira zero, nem no ICP nem no IAP. Nenhum ranking individual. Grupos pequenos ficam protegidos.
- A autoavaliação e o IAP não entram no IEM nem em decisões trabalhistas.
- Nada foi aprovado automaticamente na base real. As aprovações da demonstração aparecem marcadas como "Demonstração (dados fictícios)".
- O repositório não contém dados pessoais, credenciais ou assinaturas.

## 7. Commits desta etapa

`ff0e8d7` servidor • `5ec8288` interface • `56a703d` documentação.
