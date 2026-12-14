# TESTES

## Executar tudo

```bash
python -X utf8 testes/rodar_todos.py
```

### Bateria rápida (durante o trabalho; 14/12/2026)

```bash
python -X utf8 testes/rodar_todos.py --so escala       # só a Escala (~3 min)
python -X utf8 testes/rodar_todos.py --so plataforma   # Node + fluxos da plataforma, sem UX nem navegadores
python -X utf8 testes/rodar_todos.py --so node         # só os testes Node
```

A bateria completa continua obrigatória antes de cada entrega.
Em 14/12/2026, dois testes Node dependiam da data de hoje e passaram a falhar sem que nenhuma regra tivesse mudado:
- `integracao`: as férias usavam um início fixo em 11/01/2027, e o prazo de 30 dias (art. 135) venceu em 12/12. O início agora é calculado a partir de hoje.
- `beta05`: a disponibilidade "insuficiente" usava a próxima segunda-feira, mas desde 16/12/2026 vale a jornada padrão provisória. O teste agora confere os dois lados da vigência.

O ambiente Python dos testes fica em `~/.venvs/mundial-testes`, fora da pasta temporária, porque uma limpeza automática apagou o anterior.

Requisitos: Node.js ≥ 22.5; Python 3 com Playwright (`pip install playwright`; para Firefox e WebKit: `python -m playwright install firefox webkit`). O navegador padrão é o Chrome/Edge instalado (ou o Chromium do Playwright); escolha outro com a variável `NAVEGADOR` = `chromium`, `chrome`, `edge`, `firefox` ou `webkit`. `python -X utf8 testes/rodar_todos.py --navegadores` roda o fluxo completo nos cinco e grava as versões em `testes/capturas/navegadores.json`. Capturas em `testes/capturas/` (ignorado pelo Git).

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
| `plataforma/testes/autoconhecimento.test.js` | BETA 0.7 + RC1 §6 (o IAP não alimenta carreira, IEM, Evolution, equipes nem provas): autoavaliação antes do Marco Zero e imutável, sem oportunidade ≠ zero, não aplicáveis, equivalência, independência (ICP idêntico com/sem autoavaliação), ICP (estados e pesos configuráveis), IAP com diferenças absolutas e cobertura, interpretação por faixa, feedback em 8 partes imutável com ciência única, reflexões, reautoavaliação com resultado retido, histórico sem lacunas, planos adaptativos, painel sem ranking com grupos protegidos, medalha, cenários demonstrativos, permissões HTTP e auditoria das consultas | 20/20 |
| `plataforma/testes/backup.test.js` | BETA 0.8 + RC1 §7: backup cifrado (adulteração, chave errada, hashes, limites, esquema mais novo), restauração com falhas simuladas e reversão, teste isolado, retenção, procedimento da chave (`chave_backup.js`, recusa de chave nova com backups existentes) | 9/9 |
| `plataforma/testes/beta08.test.js` | BETA 0.8: jornada padrão (cálculo, vigência, disponibilidade), implantação com token, separação demonstração × produção, reset exclusivo da demonstração (inclusive base legada) | 6/6 |
| `plataforma/testes/fluxos.test.js` | Fluxos 1, 3 e 4 pela API real (admissão → certificado; férias → reagendamento; transferência → permissões) | 3/3 |
| `plataforma/testes/seguranca.test.js` | Varredura de todas as rotas por perfil, IDOR do gerente, CSRF, sessão expirada, travessia, XSS/CSP, segredos | 8/8 |
| `plataforma/testes/auditoria_a1.test.js` | RC1 §1 (A1): escala (duplicidades, divergências, vínculo sem gravação parcial, reimportação idempotente), cadastro (identificação única, atualização parcial, desligamento/readmissão, migração 5×2), histórico (correção auditável, imutável, temporada encerrada), férias (edição restrita, importação validada) | 7/7 |
| `plataforma/testes/revisao_independente.test.js` | RC1 §3 (A3): regressão de cada achado das rodadas da revisão independente (cookie/URL malformados, admissão × períodos, importação sem sobreposição, aparelho compartilhado, IDOR, alertas por loja, senha provisória, último admin, prazo legal, abono, CSV sem fórmula, exportação do titular, gerente sem loja, limite de login por aparelho, feriados, gatilhos 409…) | 20/20 |
| `plataforma/testes/lancadores.test.js` | RC1 §9: porta ocupada (código 2), base danificada ou mais nova (3), separação de ambientes (4), base ausente com backups, reset com cópia, arquivos .bat | 6/6 |
| `plataforma/testes/carga_escrita.test.js` | RC1 §10: escritas concorrentes (logins, cadastros homônimos, certificados, provas, fechamento do IEM, agenda, escala, backups) sem duplicidade e com integridade | 1/1 |
| `plataforma/testes/matriz_pedagogica.test.js` | Matriz: regras iniciais, precedência, vigência, validação, imutabilidade, API; conteúdo preliminar em rascunho e idempotente | 5/5 |
| `plataforma/testes/questoes_auditoria.test.js` | Banco de questões sem erros objetivos, gabarito balanceado, versões preservadas, controle de repetição e exposição | 5/5 |
| `testes/plataforma_e2e.py` | Navegador: todas as telas por perfil, simulação de férias, quiosque, passaporte, validação pública, layout de férias, **seletor global (separação, persistência após recarregar, Evolution filtrado) em 320/390/768/901/1024/1280/1366/1920 px**, Missão Mundial com o lema, galeria, reconhecimentos, **histórico do IEM (linhas, meta, metodologia, dica, 5 agregações), Marco Zero, fechamentos, linha do tempo funcional**, painel coletivo sem nomes, seletor fixo do gerente, **BETA 0.4: tela cheia e atualização do coletivo, Missão Mundial A × B no painel, indicador clicável, volta ao topo, menu recolhível e persistente, nomenclatura Equipe, comparativo A × B, mapa da matriz (6 ordenações e detalhe), Central de treinamentos (6 etapas, filtro, programar), férias Cartões com preferência salva, passaporte com trajetória/trilhas/lema**, **BETA 0.5: agenda diária/semanal/mensal, situação da escala, nova atividade com sugestão, horários provisórios, parâmetros, integração da escala, 3 signatários**, **BETA 0.6: sincronização e versão da escala, legenda DSR e classificação, grade horária, detalhe com situação atual, Academia Mundial (9 escolas, editor, prévia de importação), Minha Academia (carla) e marcar como estudada**, **BETA 0.7: painel de desenvolvimento, espelho do funcionário pela liderança, feedback em 8 partes, Meu Espelho Profissional (destaques, medalha, aviso, reflexão)**, **BETA 0.8: matriz pedagógica (regras, justificativa obrigatória), backup criado e validado pela interface, implantação na demonstração, jornada padrão com barras**, sem erros de JS | 203/203 |
| `plataforma/testes/academia_fase3.test.js` | Preparação da Fase 3: ambiente de testes da Academia (marca, esquema 14, conteúdo igual ao canônico, usuários fictícios, isolamento nos dois sentidos com hashes, backups próprios, recusa de `plataforma.db`), permissões D-A7 (22 rotas de escrita × gerência/avaliador/colaborador/anônimo, leitura sem gabarito), liberação em lote (filtros, exclusões, 409 por alteração, registros, imutabilidade), dependências bloqueadas, termos institucionais (falsos positivos e negativos), propostas de melhoria, exportação com identificação da base, reimportação idempotente, backup e restauração | 7/7 |
| `plataforma/testes/academia_v2.test.js` | Academia 1.3 (branch `academia-1.3-fundamentos`): Fase 1 (chaves e códigos imutáveis, revisão humana, AT-9001, importador /1 sem duplicar) e importador v2 T1–T15 (idempotência, `versao_base`, conflito de três vias, aprovado intocado, colisões, portões, rollback, reversão, permissões, backup obrigatório, simulação, concorrência), mesclagem AT-0073 e Fundadores | 19/19 |
| `testes/plataforma_ux.py` | Auditoria de UX (docs/PADRAO_VISUAL.md): todas as telas e diálogos por perfil, também com uma loja selecionada, em 12 aparelhos (notebooks, iPad, Galaxy Tab A9/A9+, celular, 320, 901, 1920 px): rolagem lateral, botões quebrados, alvos de toque, datas/códigos/valores quebrados, contraste AA, erros de JS e (BETA 0.6) **tabela larga no instante da inserção** (observador de mutações captura o quadro transitório antes do ResizeObserver) | 681 verificações, 0 problemas (inclui matriz pedagógica, backup e implantação) |

Só a plataforma: `cd plataforma && node --test testes/` (183 testes na RC1; 209 na branch `academia-1.3-fundamentos`).

**Navegadores (RC1 §2, A2)** — fluxo completo `plataforma_e2e.py` (203 verificações) e auditoria de UX `plataforma_ux.py` (681 telas e diálogos em 12 aparelhos) em cada navegador, 06/12/2026 (`--navegadores`, registro em `testes/capturas/navegadores.json`):

| Navegador | Versão | Resultado |
|---|---|---|
| Chromium (Playwright) | 159.0.8154.6 | e2e 203/203 • UX 681/0 |
| Google Chrome | 158.0.8127.108 | e2e 203/203 • UX 681/0 |
| Microsoft Edge | 158.0.4370.61 | e2e 203/203 • UX 681/0 |
| Firefox (Playwright) | 159.0 | e2e 203/203 • UX 681/0 |
| WebKit (Playwright) | 27.2 | e2e 203/203 • UX 681/0 |

O WebKit do Playwright **não é o Safari** do iPhone/iPad: o teste físico continua pendente (roteiro, parte E). Concorrência com escritas: `node ferramentas/carga_escrita.js [paralelismo]` (paralelismo 20 e 60 aprovados; ver `INSTALACAO.md` §10). Carga: `node ferramentas/carga.js [usuarios] [segundos]` (resultados em `INSTALACAO.md` §10).

## Rolagem lateral intermitente na ficha do funcionário (BETA 0.6)

**Causa identificada (não só "parou de acontecer"):** as tabelas passam para o modo cartão no celular por um `ResizeObserver`, que só age um quadro depois da inserção. Nesse quadro a tabela de Férias da ficha media 355 px além da largura da tela (o mesmo valor relatado) e as do Evolution 466 px; se o usuário rolava nesse instante ou o aparelho estava lento, a página ficava deslocada. **Correção:** `tabela()` já nasce em modo cartão conforme `window.innerWidth` e `trocar`/`dialogo` ajustam as tabelas de forma síncrona. Medição no instante da inserção após a correção: 0 px em CPU normal e com lentidão 6× (Chrome emulado). A auditoria de UX passou a reprovar esse quadro transitório em todas as telas. Também revisado: corrida em redesenhos rápidos da agenda (guarda de versão), datas exibidas em UTC (agora horário local) e data padrão das equipes de almoço (usava UTC).

## Não coberto (manual)

Agenda e certificado com imagens reais de assinatura em impressora física; Safari/iOS real (WebKit do Playwright não substitui), tablets Samsung A9/A9+ físicos (ver `ROTEIRO_HOMOLOGACAO.md`, parte E) (só emulação de tamanho e toque), leitores de tela, impressão física, rede local com HTTPS.

## Branch `academia-1.3-fundamentos` (07/12/2026)

Bateria completa com `--navegadores`:
- **Node:** 202/202.
- **Escala:** 48/48 e 29/29; verificações da escala aprovadas.
- **Plataforma e2e:** 203/203.
- **UX:** 693 telas e diálogos, 0 problemas (a mais: o diálogo da atualização pedagógica v2).
- **Navegadores:** os 5 (Chromium 159, Chrome 158, Edge 158, Firefox 159, WebKit 27.2) com e2e 203/203 e UX 693/0.

**Teste `fluxo 3`:** agora estável em qualquer dia da semana (férias a ≥ 31 dias). Verificado com data simulada nos 7 dias.

**Grade da Agenda:**
- no máximo 3 faixas (2 em toque) e "+N" para o excesso;
- corrige blocos sobrepostos que já ocorriam na RC1 com muitas atividades simultâneas;
- 0 sobreposições em 1366, 800, 1024 (toque) e 390 px.

## Branch `academia-2.1-homologacao-integrada` (08/12/2026)

Bateria completa com `--navegadores`:

- **Node:** 213/213. Inclui `talentos_fase4.test.js`: Talentos T01–T13, T17 e T18; Fase 4; Fase 5 com XSS e Lab; intercâmbio com `estrutura`.
- **Escala:** 48/48 e 29/29; verificações da escala aprovadas.
- **Plataforma e2e:** 207/207. As 4 verificações a mais são as telas novas do menu (Meus Talentos, Mundial Lab, Propostas de certificação), percorridas automaticamente.
- **UX:** 693 telas e diálogos, 0 problemas.
- **Navegadores:** os 5 (Chromium 159, Chrome 158, Edge 158, Firefox 159, WebKit 27.2), com e2e 207/207 e UX 693/0 em cada um.

**Telas novas:** verificação dedicada com Playwright (fora do repositório, em servidor descartável com dados fictícios). Resultado: 52/52 em Chromium, Firefox e WebKit, em 390, 800 e 1366 px. A verificação cobre:

- aula exibida em blocos;
- marcação mostrada como texto literal;
- feedback das decisões;
- cartões;
- Lab dentro da aula;
- alvos de toque ≥ 44 px;
- retomada da aula;
- Talentos (aviso de voluntariedade, gerência vê só o compartilhado, avaliador sem acesso);
- 0 erros de console e 0 violações de CSP.

**Não executado:** aparelhos físicos (Samsung A9/A9+, iPhone/iPad).

## Branch `academia-2.2-excelencia-pedagogica` (08/12/2026)

Bateria completa com `--navegadores` no commit `1dce287`, o último commit funcional:

- **Node:** 223/223. Inclui `academia22.test.js`: catálogo do Lab, limites de entrada, ferramentas novas e bloco `sequencia`.
- **Escala:** verificações aprovadas.
- **Plataforma e2e:** 208/208.
- **UX:** 693 telas e diálogos, 0 problemas.
- **Navegadores:** os 5 (Chromium 159, Chrome 158, Edge 158, Firefox 159, WebKit 27.2), com e2e 208/208 e UX 693/0 em cada um.

**Ensaios fora do repositório:**

| Ensaio | Onde | Resultado |
|---|---|---|
| Sondagem de segurança (sessão, papéis, gabaritos, loja, CSRF, CSP, Talentos) | 8098 | 55/55 |
| Backup cifrado, restauração completa, 3 falhas simuladas, 5 rejeições | Cópia descartável | 13/13 |
| Simulação dos pacotes de proposta e restrito: plano, liberação simulada, aplicação, reimportação idempotente, reversão exata | Cópia descartável | Sem erros |

**Não executado:**

- aparelhos físicos (roteiro entregue);
- leitor de tela real;
- certificação e aplicação dos pacotes na base 8098, que dependem de decisão humana.

## Branch `academia-2.3-pronta-para-implantacao` (11/12/2026)

Bateria completa com `--navegadores` no conteúdo do commit `ed3682c`:

- **Node:** 229/229. Inclui `academia23.test.js`: S1, S6, prontidão (somente leitura, com "Onde resolver") e transferência entre duas bases.
- **Escala:** verificações aprovadas.
- **Plataforma e2e:** 211/211. Inclui o selo 2.3, a tela de Prontidão e a orientação "Como usar a Minha Academia".
- **UX:** 693 telas e diálogos em 12 aparelhos, 0 problemas.
- **Navegadores:** os 5 (Chromium 159, Chrome 158, Edge 158, Firefox 159, WebKit 27.2), com e2e 211/211 e UX 693/0 em cada um.

**Não executado:** aparelhos físicos e leitor de tela real.

## Branch `academia-2.4-acompanhamento-individual` (12/12/2026)

Bateria completa com `--navegadores`:

- **Node:** 234/234. Inclui `academia24.test.js` (5 testes):
  - acessos em lote e primeiro acesso;
  - ciclo trimestral;
  - Minha Jornada (própria × liderança);
  - plano personalizado (terceira pessoa, não grava nada).
- **Escala:** verificações aprovadas.
- **Plataforma e2e:** 218/218. Inclui Acompanhamento da equipe, jornada da liderança, folha de primeiro acesso, foco do plano na Minha Academia e Minha Jornada.
- **UX:** 693 telas e diálogos em 12 aparelhos, 0 problemas.
- **Navegadores:** os 5 (Chromium 159, Chrome 159, Edge 159, Firefox 159, WebKit 27.2), com e2e 218/218 e UX 693/0 em cada um.

**Repetições na mesma bateria:**
- No Chromium e no Chrome, a auditoria de UX teve um tempo esgotado pontual. Repetida isoladamente, deu 693/0 nos dois.
- O e2e desses dois navegadores ficou fora do registro, que saiu cortado. Repetido isoladamente, deu 218/218.
- `beta_check` falhou só porque a worktree não tinha a BETA gerada. Depois de `build_beta.py`, deu 5/5.

**Não executado:** aparelhos físicos e leitor de tela real.

## Academia 2.4 — ajustes de 12/12/2026 (senha de 4 números, jornada da administração, seleção por cargo, navegadores)

Bateria completa (`rodar_todos.py --navegadores`, agora com Chrome, Edge e Safari/WebKit):

- Node: **235/235** (`academia24.test.js`: 6/6, com a trava da conta provisória);
- e2e: **219/219**; UX: 693 telas, 0 problemas;
- Chrome 159.0.8154.58 e Edge 159.0.4402.55: e2e 219/0 e UX 693/0;
- WebKit 27.2: UX 693/0. O e2e teve **1 falha** na bateria, não identificada no resumo. Repetido isoladamente **duas vezes**, deu 219/0 nas duas. É provável que seja uma instabilidade de tempo, mas isso não foi comprovado.

### Roteiro automatizado e correção do primeiro acesso (12/12/2026)

- **Roteiro de homologação automatizado** (Chrome, cópia do ambiente de testes da Academia, dados fictícios): 15/15. Cobre criação de acessos por cargo, folha com senha de 4 números, jornada do Admin e da gerência, primeiro acesso do funcionário, Minha Jornada e Minha Academia (PC e celular). Esse roteiro **encontrou o defeito do primeiro acesso**, que vinha da RC1 e foi corrigido.
- Bateria completa: Node 235/235; e2e 220/220 (agora com o primeiro acesso); UX 693/0; Chrome e Edge: e2e 220/0 e UX 693/0.
- WebKit: a falha intermitente era do próprio teste. Ao abrir a tela "Prontidão da Academia", ele lia o título da tela anterior. Agora espera o título da tela nova. Depois disso, o WebKit passou 220/0 três vezes (duas isoladas e uma pelo `plataforma_navegadores.py webkit`), com UX 693/0.
