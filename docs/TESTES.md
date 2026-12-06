# TESTES

## Executar tudo

```bash
python -X utf8 testes/rodar_todos.py
```

Requisitos: Node.js ≥ 22.5; Python 3 com Playwright (`pip install playwright`). O navegador é o Chrome/Edge instalado (ou o Chromium do Playwright). Capturas em `testes/capturas/` (ignorado pelo Git).

## Baterias

| Arquivo | O quê | Último resultado |
|---|---|---|
| `testes/e2e_testes.py` | Escala: fluxo completo, versão, regras legais, times, férias | 48/48 |
| `testes/v236_testes.py` | Escala 2.36: férias no meio da semana, tipos de ausência, avisos de time | 29/29 |
| `testes/check_auto.py`, `check_teams.py [ferias]`, `repro_dez.py` | Ajuste automático, times, dezembro com feriados | aprovados |
| `testes/sizes.py` | Escala sem rolagem lateral de 320 a 1920 px | aprovado |
| `testes/beta_check.py` | BETA usa chave isolada e não toca `mundial_escalas_v2` | aprovado |
| `plataforma/testes/ferias_regras.test.js` | CLT arts. 130–145, última data segura, alertas | 9/9 |
| `plataforma/testes/integracao.test.js` | HTTP real: cabeçalhos, bloqueio de login, CSRF, permissões por papel e loja, quiosque ponta a ponta sem gabarito, idempotência, nota imutável, 8 certificados simultâneos sem duplicidade, PDF, validação, cancelamento, férias inválidas, importação inválida, relatório sem notas, auditoria imutável, retentativas de mensagem, backup | 11/11 |
| `plataforma/testes/evolution_regras.test.js` | Evolution (regras puras): equipes de tamanhos diferentes, exemplo 800 × 900, composição funcional, loja sem participantes, avaliações insuficientes, zero × sem dado × pendente × não aplicável, competência não aplicável, Marco Zero (antimanipulação), repetição de provas, preliminar, férias/integração/inelegíveis, missões proporcionais, Missão Mundial cooperativa, empate técnico, medalhas, privacidade em equipe pequena, níveis e pesos | 16/16 |
| `plataforma/testes/evolution_integracao.test.js` | HTTP: seletor global (separação e consolidado = soma), persistência da preferência, permissões por loja (cabeçalho, parâmetro, exportação), exportação filtrada com denominadores, IEM proporcional na demonstração, função dupla contada uma vez, pontos sem duplicidade/imutáveis/estorno, elegibilidade sem retroatividade, versionamento dos pesos, temporada congelada, privacidade do painel coletivo, colaboração entre lojas, liderança por loja | 10/10 |
| `plataforma/testes/evolution_historico.test.js` | BETA 0.3: lotação (transferência conta uma vez na loja majoritária, empate), desligamento/readmissão, correção sem apagar, índice padronizado (duas lojas com desempenho igual por função e tamanhos/composições diferentes → mesmo índice e empate técnico), agregações sem preencher lacunas, períodos equivalentes e mudança de metodologia, Marco Zero e privacidade, fechamento mensal sem dados inventados/idempotente/imutável/conferência única, temporada encerrada intocada após transferência retroativa, desligado preservado, pontos na loja da data, permissões do histórico, cadastro gera evento, APIs de histórico/fechamentos/Marco Zero por perfil | 11/11 |
| `plataforma/testes/beta04.test.js` | BETA 0.4: horário com várias faixas de almoço, validação de modalidade, comparativo teórico × efetivo das equipes, Missão Mundial A × B, Central de treinamentos (jornada/almoço, sem registro antecipado, cancelamento com motivo, registro com presença e evidência, reavaliação só dos presentes, evolução só após nova avaliação, imutabilidade, escopo do gerente), API de equipes com rótulos A/B, certificações na linha do tempo | 9/9 |
| `plataforma/testes/beta05.test.js` | BETA 0.5: importação da escala (vínculo, sugestão por nome, duplicidades, divergências, não vinculados, sem criar funcionários, reimportação), horários (precedência, vigência, calendário especial), disponibilidade (folga, férias, feriado, ausência, revisão, desligado, escala desatualizada → prevista), conflitos, impacto na cobertura com aprovação, microtreinamento e durações, reavaliação adaptativa, coletivo por proporção, cobertura (5 estados), lembretes sem duplicidade e cancelamento, fechamento idempotente, permissões e privacidade da identidade do certificado | 16/16 |
| `plataforma/testes/beta06.test.js` | BETA 0.6: DSR (sem presunção, justificativa, um DSR por semana, complemento), situação da escala (pendente, desatualizada, verificar, incompleta), sincronização pela pasta (sem alteração, pendente, substituída, aplicar/descartar), estrutura da Academia (9 escolas, migração dos materiais preservando versões, hierarquia válida), versões/aprovação/modelos, importação JSON, Minha Academia por função, transações aninhadas, permissões HTTP (sincronização, descansos, arquivos, agenda/verificar, movimento) | 11/11 |
| `testes/plataforma_e2e.py` | Navegador: todas as telas por perfil, simulação de férias, quiosque, passaporte, validação pública, layout de férias, **seletor global (separação, persistência após recarregar, Evolution filtrado) em 320/390/768/901/1024/1280/1366/1920 px**, Missão Mundial com o lema, galeria, reconhecimentos, **histórico do IEM (linhas, meta, metodologia, dica, 5 agregações), Marco Zero, fechamentos, linha do tempo funcional**, painel coletivo sem nomes, seletor fixo do gerente, **BETA 0.4: tela cheia e atualização do coletivo, Missão Mundial A × B no painel, indicador clicável, volta ao topo, menu recolhível e persistente, nomenclatura Equipe, comparativo A × B, mapa da matriz (6 ordenações e detalhe), Central de treinamentos (6 etapas, filtro, programar), férias Cartões com preferência salva, passaporte com trajetória/trilhas/lema**, **BETA 0.5: agenda diária/semanal/mensal, situação da escala, nova atividade com sugestão, horários provisórios, parâmetros, integração da escala, 3 signatários**, **BETA 0.6: sincronização e versão da escala, legenda DSR e classificação, grade horária, detalhe com situação atual, Academia Mundial (9 escolas, editor, prévia de importação), Minha Academia (carla) e marcar como estudada**, sem erros de JS | 187/187 |
| `testes/plataforma_ux.py` | Auditoria de UX (docs/PADRAO_VISUAL.md): todas as telas e diálogos por perfil, também com uma loja selecionada, em 12 aparelhos (notebooks, iPad, Galaxy Tab A9/A9+, celular, 320, 901, 1920 px): rolagem lateral, botões quebrados, alvos de toque, datas/códigos/valores quebrados, contraste AA, erros de JS e (BETA 0.6) **tabela larga no instante da inserção** (observador de mutações captura o quadro transitório antes do ResizeObserver) | 615 verificações, 0 problemas |

Só a plataforma: `cd plataforma && node --test testes/` (93 testes).

## Rolagem lateral intermitente na ficha do funcionário (BETA 0.6)

**Causa identificada (não só "parou de acontecer"):** as tabelas passam para o modo cartão no celular por um `ResizeObserver`, que só age um quadro depois da inserção. Nesse quadro a tabela de Férias da ficha media 355 px além da largura da tela (o mesmo valor relatado) e as do Evolution 466 px; se o usuário rolava nesse instante ou o aparelho estava lento, a página ficava deslocada. **Correção:** `tabela()` já nasce em modo cartão conforme `window.innerWidth` e `trocar`/`dialogo` ajustam as tabelas de forma síncrona. Medição no instante da inserção após a correção: 0 px em CPU normal e com lentidão 6× (Chrome emulado). A auditoria de UX passou a reprovar esse quadro transitório em todas as telas. Também revisado: corrida em redesenhos rápidos da agenda (guarda de versão), datas exibidas em UTC (agora horário local) e data padrão das equipes de almoço (usava UTC).

## Não coberto (manual)

Agenda e certificado com imagens reais de assinatura em impressora física; Safari/iOS real, tablets Samsung A9/A9+ físicos (ver `ROTEIRO_HOMOLOGACAO.md`) (só emulação de tamanho e toque no Chrome), leitores de tela, impressão física, rede local com HTTPS.
