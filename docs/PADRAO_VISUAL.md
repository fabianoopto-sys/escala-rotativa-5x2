# PADRÃO VISUAL — Plataforma Mundial

Fonte única: `plataforma/publico/estilo.css` (tokens + componentes) e `plataforma/publico/comum.js` (componentes JS). Não criar CSS por tela; reutilizar os componentes abaixo.

## 1. Tokens (cores e espaçamento)

| Uso | Token | Observação |
|---|---|---|
| Texto / secundário | `--tinta` / `--suave` (#5f5849) | contraste ≥ 4,5:1 sobre o papel |
| Institucional Mundial | `--ouro`, `--ouro-escuro` | marca, botões de ação, Missão Mundial |
| Loja 1 / Loja 2 | `--loja-1` #2563EB / `--loja-2` #0D9488 | identidade da loja; **nunca** usadas como cor de alerta |
| Prioridade de alerta | `--vermelho` urgente • `--laranja` atenção • `--azul` informativo • `--verde` em dia | semântica fixa, com rótulo textual sempre |
| Fundos claros | `--fundo-*` | selos e cartões coloridos |
| Espaço | `--esp-1..5` (.25 → 1,5 rem) | não usar valores soltos |
| Alvo de toque | `--alvo` 40 px (44 px em `pointer: coarse`) | botões, selects, links de tabela |

Cor do estabelecimento vem do cadastro (`estabelecimentos.cor`) e é aplicada pela variável `--cor-loja` no elemento (`style="--cor-loja: …"`). Sempre acompanhada do nome da loja.

## 2. Tipografia

Fonte do sistema, 15 px, `line-height 1.45`. h1 1,35 rem • h2 1,12 rem • h3 1 rem. Secundário: `.muted` (0,85 rem) e `.detalhe` (0,75 rem).

## 3. Valores que nunca quebram

`.data` (DD/MM/AAAA), horários HH:MM, `.codigo` (AM-AAAA-NNNNNN, monoespaçado), `.nowrap`, números com `tabular-nums`. Períodos: `span.periodo` com duas `.data` (quebra só entre as datas). Valores monetários: `R$ 1.234,56` em `.nowrap`.

## 4. Botões

| Classe | Uso |
|---|---|
| `button` / `a.botao` | padrão (inline-flex, uma linha, altura `--alvo`) |
| `.primario` | ação principal do formulário/diálogo |
| `.perigo` | cancelar/excluir |
| `.botao-acao` (via `botaoAcao()`) | ação de linha de tabela; largura mínima 118 px |

## 5. Selos e alertas

- `etiqueta(texto, cor)` → `span.selo.selo-{vermelho|laranja|azul|verde|neutro}`: texto curto; o texto longo vai em `detalhe()` logo abaixo.
- Alerta: `alertaCartao()` — borda pela prioridade, selo da prioridade + selo da categoria, título, descrição, sugestão. Central de alertas agrupa por prioridade (Urgente → Em dia) e filtra por prioridade e categoria.

## 6. Tabela padrão (`tabela(colunas, linhas, aoClicar, opcoes)`)

O tipo da coluna é inferido pelo título (ou `tipo:` explícito): `principal` (1ª), `data`, `periodo`, `num`, `codigo`, `status`, `acao`, `texto`. Datas/números/códigos ficam centralizados e sem quebra; ação ocupa a largura mínima.

Cartões automáticos (`.modo-cartao`) quando a **largura do contêiner** fica abaixo do limite do porte: `largo` (≥ 6 colunas) < 1000 px • `medio` (4–5) < 720 px • `curto` (≤ 3) < 460 px. Em cartão, cada célula mostra o rótulo (`data-rotulo`) e o valor na mesma linha; conteúdo longo (com `.detalhe`, listas, barras ou `.col-longo`) empilha.

## 7. Formulários, filtros e diálogos

`campo(rótulo, elemento)` para todo campo. Barra de filtros: `div.linha-acoes.filtros` (selects flexíveis 200–320 px). Diálogo: `dialogo(título, corpo, ações)`; altura máx. 92 vh, rodapé de ações fixo (sticky).

## 8. Estabelecimentos e Evolution

- Seletor global no cabeçalho (`select#seletor-loja`): Consolidado / cada loja. Persistido em `localStorage` (`pm_estabelecimento`) e na preferência do usuário no servidor.
- Bloco por loja: `section.bloco-loja` com faixa superior na cor da loja, título com escudo (`.escudo`) e nome; recolhível (`details`).
- Evolution: anel de progresso (`.anel`, `conic-gradient`), barra (`.barra-progresso`), medalha (`.medalha`, bloqueada em cinza com rótulo "Bloqueada"), nível (`.nivel-{bronze…excelencia}`). Animações só com `prefers-reduced-motion: no-preference`.
- Intensidade: alta (Evolution, Academia, Passaporte), moderada (Painel), discreta (Férias, Ponto, Sistema — sem elementos de jogo).

## 8b. Gráficos (BETA 0.3)

`publico/historico.js`: SVG desenhado na largura real do contêiner (texto legível do celular ao monitor). Uma escala (IEM 0–100); linhas 2 px; marcadores ≥ 8 px; Loja 1 azul, Loja 2 verde-petróleo, consolidado cinza com marcador quadrado; **meta institucional em linha tracejada dourada (#b8860b) com rótulo de texto**; mudança de metodologia em linha pontilhada rotulada; mês simulado (só demonstração) com marcador vazado; lacunas nunca interpoladas. Legenda sempre presente + rótulos diretos no fim das linhas (≥ 520 px); cursor com dica (mouse, toque e setas do teclado); tabela equivalente em `details`. Faixa de evolução do Marco Zero (`.faixa-evolucao`): inicial vazado, atual cheio, meta em traço dourado. Linha do tempo funcional: `.linha-tempo` com marcador pela categoria do evento e selo "Anulado".

## 8c. Componentes da BETA 0.4

- **Atalho de indicador** (`.kpi-atalho`): número + rótulo + detalhe, leva à tela filtrada (`irPara(tela, filtros)`); estático (`.estatico`) quando não navega.
- **Menu**: ícone SVG próprio + rótulo; categorias `.grupo` com `aria-expanded`; barra compacta `body.menu-compacto`; preferências `pm_menu_grupos`, `pm_menu_compacto`.
- **Alternância de exibição** (`.alternar-modo`): Automático / Tabela / Cartões; telas < 520 px sempre em cartões.
- **Barra segmentada** (`.mapa-barra`): verde autônomos, verde-claro na meta sem autonomia, laranja abaixo da meta, cinza não avaliado; sempre com números ao lado e legenda.
- **Insígnias, medalhas e troféus**: vetoriais, sóbrios (ouro `--ouro`), sem estética infantil; animação `.celebra` só com `prefers-reduced-motion: no-preference`.
- **Botões compostos** (cartões clicáveis, cabeçalhos de categoria) usam `data-multilinha` e ficam fora da regra "botão em uma linha" da auditoria.

## 8d. Componentes da BETA 0.5

- **Agenda:** barra ‹ / Hoje / › com rótulo do período e alternador Diária/Semanal/Mensal (`.alternar-modo`, `aria-pressed`); itens `.agenda-item` com a cor da loja (`--cor-loja`) **e** rótulo de texto (tipo, loja, situação); cor de loja nunca substitui cor de alerta. Cabeçalhos de dia (`.ag-dia-link`) e links de pendência (`button.link`) com alvo de toque ≥ 44 px.
- **Faixa da escala** (`.faixa-escala`): data e origem da última importação por loja; desatualizada/incompleta em aviso amarelo, nunca omitida.
- **Disponibilidade:** etiqueta com texto do estado (confirmada, prevista, informação insuficiente, conflito, revisão).
- **Parâmetros provisórios** (`.param-grade`) sempre com selo "Provisório".
- **Identidade do certificado:** prévias de imagem (`.previa-img`) só para o administrador; signatário sem dados aparece como "(a configurar)".

## 8e. Componentes da BETA 0.6

- **Dia da escala** (`.dia-escala`): DSR (`desc-dsr`), segundo dia de folga (`desc-segunda`) e folga não identificada (`desc-nao-ident`, tracejado) — sempre com texto, legenda `.legenda-descansos`.
- **Grade horária** (`.grade-horaria`): colunas por dia, blocos posicionados pelo horário com a cor da loja e texto; sobreposições em faixas; até 760 px mostra um dia por vez com abas.
- **Academia** (`.acad-*`): cartões de escola e itens da árvore são botões de várias linhas e levam `data-multilinha` (a auditoria aceita a quebra); selos de status com texto (Rascunho, Em revisão, Aprovado, Arquivado).
- **Minha Academia** (`.curso-card`, `.proxima-aula`, `.aula-lista`): aplicação (obrigatório/recomendado/opcional) sempre em texto; barra de progresso com valor.
- **Tabelas:** nascem em modo cartão conforme a largura da janela e são ajustadas de forma síncrona por `trocar`/`dialogo` (`ajustarTabelas`), nunca só pelo ResizeObserver.

## 8f. Componentes da BETA 0.7 (Meu Espelho Profissional)

- **Séries:**
  - autopercepção `#2a64a6` e competência demonstrada `#b0782a`, validadas no verificador de paleta (CVD ΔE 22, contraste ≥ 3:1);
  - sempre com legenda, rótulo e valor em texto;
  - meta tracejada neutra.
- **Barras comparativas** (`.esp-barras`): duas barras por competência, meta como linha tracejada no trilho, etiquetas de tipo e de estado do ICP.
- **Anéis:** ICP e IAP (`anel`). **Radar** só com ≥ 3 competências comparáveis (`.esp-radar`), com os mesmos valores das barras.
- **Gráfico histórico:** um eixo (0–100), pontos ≥ 9 px com dica, tabela "Ver dados do gráfico", sem preencher datas vazias.
- **Questionário:** botões de opção `.escala-opcao` com várias linhas (`data-multilinha`) e `aria-pressed`; um cartão por pergunta.
- **Destaques** em quatro cartões com borda colorida **e** título (pontos fortes, oportunidades, potencial, evidências insuficientes).
- **Filtros** em grade compacta (`.filtros-esp`). Em modo cartão, títulos de coluna curtos (ex.: "A desenvolver"), pois o rótulo do cartão não quebra.

## 9. Acessibilidade e toque

Contraste WCAG AA (verificado automaticamente); `:focus-visible` com contorno azul de 3 px; linhas clicáveis acessíveis por teclado (Enter); alvos ≥ 44 px em telas de toque; nada depende só da cor.

## 10. Aparelhos de referência e teste

Notebook 1366×768 e 1280×800 • iPad 820×1180 / 1180×820 • Galaxy Tab A9 ~600×1000 (e paisagem) • A9+ ~800×1280 (e paisagem) • celular 390×844 • 320 px mínimo • 901 px • monitor 1920 px. Telas também auditadas com uma loja selecionada no seletor global.

`python -X utf8 testes/plataforma_ux.py [--detalhar]` percorre todas as telas e diálogos por perfil nesses aparelhos e reprova: rolagem lateral, botão quebrado, alvo de toque < 40 px, data/código/valor quebrado, contraste < AA, erro de JavaScript e (BETA 0.6) tabela mais larga que a tela no instante da inserção. Faz parte de `testes/rodar_todos.py`.
