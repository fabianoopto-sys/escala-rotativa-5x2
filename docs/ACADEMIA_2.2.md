# Academia 2.2 — Excelência pedagógica e preparação para homologação

Branch local `academia-2.2-excelencia-pedagogica` (a partir de `faf2881`), versão técnica `1.1.0-dev.academia22`, esquema 15 (sem migração nova). Selo da interface: "Academia 2.2 · homologação". A versão oficial da Plataforma continua 1.0 RC1. Nada foi enviado ao GitHub; não houve merge, deploy, migração de bases existentes nem publicação.

## 1. Código (commit `1dce287`)

- **Mundial Lab:** 9 ferramentas novas.
  - **Matemáticas:** desconto e margem de contribuição; giro e cobertura; curva ABC; ponto de equilíbrio; composição nominal de ouro e prata.
  - **Demonstrativas, sempre com aviso:** distância e vergência; ponto remoto; espessura de lente; resistência à água.
  - As 4 ferramentas da 2.1 foram preservadas e dão os mesmos resultados.
  - **Não implementadas por falta de fonte validada:** canetas (sem catálogo) e fundamentos de multifocais (falta o roteiro de um especialista).
- **Mundial Cinema:** bloco `sequencia` (storyboard animado nativo).
  - Os pictogramas vêm de uma lista fechada, desenhados pelo próprio código.
  - A narração aparece por quadro e há transcrição completa.
  - Avisa que não é vídeo gravado; respeita "reduzir movimento".
  - Sem HTML, script ou URL. CSP inalterada.
- **Identidade educacional:**
  - cores #2A3A7E e #76724E;
  - Merriweather e Open Sans só se instaladas no aparelho (nenhuma fonte externa);
  - sem fotos.
- **Testes:** `plataforma/testes/academia22.test.js`.

## 2. Conteúdo e pacotes (fora do repositório)

Entregues em `Aplicações Loja/Academia Mundial/ACADEMIA_MUNDIAL_RETORNO_2.2.zip`:

- 12 apostilas revisadas (108 alterações registradas);
- 34 aulas com 2 decisões cada;
- trilha "Administração Comercial e Financeira" em rascunho (Escola de Operações, sem 10ª escola);
- 12 roteiros convertidos em `sequencia`, com portão institucional ou jurídico;
- pacote de proposta v2;
- relatórios de segurança, de backup e de testes.

As **questões com gabarito** vão em um pacote **restrito separado**, nunca no repositório nem no pacote compartilhável.

## 3. Ambiente de homologação 2.2

`BANCO=dados/academia_testes_22/academia_testes.db node servidor.js --academia-testes --porta 8098`

- O banco fica em uma pasta própria, ignorada pelo Git, com dados fictícios e marca `academia_testes`.
- Os ambientes 8095 (2.1) e 8080 (RC1) não foram alterados.

## 4. Riscos registrados

- **Data de revisão humana:** a aplicação de pacote com questões preenche `revisao_humana_em`. Registre quem revisou cada questão antes de aplicar.
- **Gabaritos na exportação:** `semGabaritos()` limpa planos e lotes, mas **não** o formato de exportação. A versão compartilhável da exportação foi limpa à parte. Corrigir na 2.3.
- **Exclusão sem gatilho:** `tal_respostas`, `tal_reflexoes` e `tal_pdi` não têm gatilho contra exclusão. Decidir na política de retenção, que depende do jurídico.
