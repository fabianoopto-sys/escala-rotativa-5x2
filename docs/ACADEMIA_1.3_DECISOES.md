# Academia 1.3 — decisões registradas (07/12/2026)

As decisões foram registradas a partir do comando "Implementação controlada pós-auditoria", com autorização do proprietário para as **Fases 0, 1 e 2**. O trabalho é feito na branch isolada `academia-1.3-fundamentos`, criada a partir de `v2.36-plataforma` (`cd062fa`). A tag `plataforma-1.0.0-rc1` (`cd7bff8`) foi preservada.

| ID | Decisão | Situação nesta execução |
|---|---|---|
| D-A9 | A primeira carga futura fica restrita às **oito lacunas editoriais** e aos conteúdos **não jurídicos** do SER MUNDIAL | Registrada. **Nenhuma carga pedagógica real foi feita**: os testes usam pacotes sintéticos |
| D-A10 | Implementar as Fases 0, 1 e 2 | Implementadas (ver `ACADEMIA_INTERCAMBIO_V2.md`) |
| D-A11 | As 18 questões abertas formativas viram **atividades dentro das aulas**, com critérios e feedback, fora do banco de provas certificadoras | Aplicada no formato: o tipo `aberta_formativa` é recusado e orienta o uso de material do tipo `exercicio` |
| D-A2 | **Proposta:** preservar AP01–AP08 e mapear as dez etapas operacionais nas oito competências, sem alterar os códigos | Registrada. Os códigos AP não foram alterados |
| D-A7 | A aprovação de conteúdo global fica restrita aos responsáveis autorizados; os gerentes propõem revisões; os gabaritos ficam restritos aos perfis autorizados | **Implementada na branch de desenvolvimento (preparação da Fase 3), também nas telas antigas:** criar, editar, aprovar, publicar, importar, arquivar e liberar portões é exclusivo da administração; a gerência consulta sem gabaritos (questões, histórico de versões, plano e simulação v2) e registra **propostas de melhoria** (imutáveis, resposta única da administração); o avaliador acessa só o necessário à avaliação; o colaborador vê só conteúdo disponibilizado e o próprio desempenho. Testes: `academia_fase3.test.js` (22 rotas de escrita) e `beta06` |
| Fundadores (D-A1) | Preservar os registros originais e bloquear conteúdos conflitantes | Nenhum fato institucional foi alterado. Conteúdo sobre os fundadores deve chegar com o portão `institucional`, que fica bloqueado até uma liberação registrada |
| Carreira (D-A3) | **Proposta:** conciliar Trainee, Júnior, Pleno e Sênior | Registrada. **Regras de carreira, salário, promoção, certificação e disciplina não foram alteradas** |
| Regulamento (D-A12) | O regulamento de abril de 2026 é a referência institucional informada | Registrada. Os conteúdos normativos chegam com o portão `juridico`, que fica bloqueado até a revisão jurídica e a adequação à CCT |

**Fora do escopo desta execução:**
- Fases 3 a 6;
- carga pedagógica real;
- Mundial Alertas;
- push, merge e publicação;
- alteração dos bancos reais.

## Preparação da Fase 3 (07/12/2026)

| Código | Decisão | Situação |
|---|---|---|
| RR1–RR3 | Ambiente exclusivo de homologação pedagógica, sem migrar `plataforma.db` nem `demonstracao.db` | Implementado: `--academia-testes` (base, dados, backups e porta 8095 próprios; marca `academia_testes`; dados fictícios; esquema 14). Colisões verificadas: nenhuma; 151 chaves iguais ao cálculo RC1 |
| RR4 | Liberação administrativa em lote | Somente o portão **editorial**; escola obrigatória; curso, tipo e pacote opcionais; prévia, seleção explícita, justificativa (≥ 20), confirmação; hash individual por item; responsável e data; até 100 itens; alteração depois da prévia → 409. Jurídico, institucional e especialista: só item a item. A liberação vale só para importação: aprovação pedagógica e publicação continuam atos separados |
| RR7 | Termos institucionais adicionais | Lista existente preservada. Adicionais por categoria (fundação, fundadores, história, missão, visão, valores, lema, outro), ativáveis pela administração. Detecção por palavra inteira, sem acento. O sistema só **sinaliza** o portão institucional; não decide fatos históricos (divergências não são resolvidas por inferência) |
| Plano v2 | Nada fica órfão | Material ou questão nova cujos vínculos dependem só de itens bloqueados ou em conflito herda a mesma situação |
| Exportação | Identificação da base | `informativo.base` (id permanente, ambiente, esquema, versão) e `pacote.base_esperada`; o plano avisa quando o pacote veio de outra base |

