# Academia Mundial — formato de intercâmbio `academia-mundial/2`

Branch `academia-1.3-fundamentos` (Fases 0 a 2 do plano de implementação da Academia 1.3). Este documento descreve o formato que o importador **realmente aceita**. O esquema JSON formal e um exemplo validado ficam no pacote de entrega, fora do repositório.

## 1. Identificadores estáveis (migração 013)

| Entidade | Identificador | Regra |
|---|---|---|
| Item da estrutura (`acad_nos`) | `chave` = `escola/nivel:slug(título)/…`. É o mesmo algoritmo da `chave_origem` da exportação RC1 | Atribuída uma única vez e **imutável** (gatilho). Renomear o título **não** muda a chave. Título repetido entre irmãos recebe o sufixo `~2`, `~3`… e fica registrado em `config.acad_identidade_colisoes` |
| Material (`conteudos`) | `codigo` = `MAT-<prefixo>-NNNN` (por exemplo, `MAT-AT-0001`) | Imutável. O preenchimento inicial segue uma ordem determinística (chave do primeiro vínculo, ordem, título): bases montadas pelo mesmo conteúdo recebem os mesmos códigos |
| Questão (`questoes`) | `codigo` (`AT-0001`…) | Já existia. Agora também é imutável (gatilho) |
| Vínculo | (chave do item, tipo, código) | Toda criação, remoção e reordenação fica em `acad_vinculos_historico` (imutável) |

A ferramenta `plataforma/ferramentas/academia_colisoes.js <base.db>` confere colisões **antes** da migração. Ela trabalha numa cópia temporária e não altera a base informada.

## 2. Estrutura do pacote

```json
{
  "formato": "academia-mundial/2",
  "pacote": { "id": "…", "versao": "…", "gerado_em": "AAAA-MM-DD", "autor": "…", "base_esperada": "…", "descricao": "…" },
  "nos": [], "materiais": [], "questoes": [], "matriz": [], "arquivar": [],
  "informativo": {}
}
```

- **Campos aceitos:** só os listados abaixo. Qualquer outro torna o pacote inválido.
- **Campos proibidos em itens:** `status`, `situacao`, `aprovado`, `aprovado_em`, `revisor`, `versao` e `*_origem`. **A situação e a aprovação são decididas só pelas pessoas, na plataforma.**
- **`informativo`:** a importação ignora este bloco. A exportação o usa para mostrar a situação e a versão atuais.

### Campos comuns (nós, materiais e questões)

| Campo | Significado |
|---|---|
| `versao_base` | Versão sobre a qual a alteração foi redigida. `null` indica item novo |
| `mesclar` | `true` mantém os campos ausentes com o valor atual. `false` ou ausente substitui o conteúdo inteiro |
| `portao` | `null`, `editorial`, `especialista`, `juridico` ou `institucional`. Um portão diferente de `null` **bloqueia** até existir uma liberação registrada para aquele conteúdo exato (hash) |
| `origem_ref`, `observacao` | Rastreabilidade (por exemplo, `AM-PROP-L02`). Não são identificadores |

### Nós

- **Obrigatórios:** `chave`, `titulo` (salvo com `mesclar`).
- **Opcionais:** `pai`, `escola`, `nivel`, `descricao`, `objetivos`, `criterios`, `carga_min`, `ordem`, `funcoes` e `obrigatoria_para` (nomes de função), `competencias` (código `AP01` ou nome), `prerequisitos` (chaves) e `modelo`.
- **Item novo:**
  - exige `nivel`;
  - exige `pai` (a chave do item superior) ou, no primeiro nível, `escola`;
  - a chave deve começar por `pai/nivel:`.
- **Mudança de posição:** alterar `pai`, `nivel`, `escola` ou `modelo` de um item existente é **conflito**, porque a chave é imutável.

### Materiais

- **Identificação:** `codigo` ou, **só na primeira conciliação de uma exportação RC1**, `localizar: { titulo, vinculos: [chaves] }`.
- **Campos:** `modulo`, `tipo` (tipos da biblioteca), `titulo`, `corpo`, `url` (só `https://`), `minutos`, `dificuldade`, `competencia`, `objetivos`, `referencias`, `funcoes`, `vinculos: [{ no, ordem }]`.
- **Material novo:** traz um código novo escolhido por quem prepara o pacote, por exemplo `MAT-CU-L001`. Assim a reaplicação o encontra e não duplica.

### Questões

- **Campos:** `codigo`, `banco`, `tipo` (`multipla`, `vf`, `situacional`, `associacao`, `pratica` ou `aberta`), `dificuldade`, `competencia`, `subcompetencia`, `enunciado`, `alternativas`, `gabarito`, `justificativa`, `explicacoes` (lista alinhada às alternativas ou, no V/F, um texto), `objetivo`, `referencia` e `vinculos`.
- **Validação:** a questão resultante passa pela mesma validação do banco de questões.
- **Atividades formativas (D-A11):** **não** entram no banco de provas. Vêm como material do tipo `exercicio` dentro da aula, com critérios e feedback no texto. O tipo `aberta_formativa` é recusado com essa orientação.

### Matriz e arquivamento

- **`matriz`:**
  - **Campos:** `escola` ou `no`, `funcao`, `loja`, `aplicacao`, `vigencia_inicio` e `justificativa`.
  - **Regra existente:** é **ignorada**.
  - **Regra nova:** é **bloqueada**, porque altera a obrigatoriedade imediatamente. A administração a cadastra na tela da matriz.
- **`arquivar`:** `{ tipo: no|material|questao|vinculo, chave|codigo|(no+codigo), versao_base?, motivo }`.
  - **Nunca exclui:** muda a situação para "arquivado" ou remove o vínculo, que fica registrado no histórico.

## 3. Classificação do plano

| Situação | Ação |
|---|---|
| Conteúdo idêntico (hash canônico: Unicode NFC, espaços nas pontas, listas sem ordem semântica ordenadas) | **IGNORAR** (idempotência) |
| Item inexistente, com pai existente ou inserido pelo próprio pacote | **INSERIR** (em rascunho) |
| `versao_base` igual à versão atual, conteúdo diferente, item em rascunho ou revisão | **ATUALIZAR** (nova versão, com o snapshot da anterior) |
| `versao_base` diferente (houve edição local), item aprovado ou arquivado, código já existente com `versao_base` nula, mudança de posição, pai inexistente, modelo, referência desconhecida | **CONFLITO** (com diff; diff de três vias quando a base é conhecida) |
| Portão sem liberação, regra nova da matriz, arquivar questão usada em prova finalizada | **BLOQUEAR** |
| Filhos e vínculos de um item em conflito ou bloqueado | Herdam a mesma situação |
| Material ou questão **nova** cujos vínculos dependem todos de itens bloqueados ou em conflito | Herda a mesma situação (nada é inserido órfão) |

## 4. Fluxo

1. **Plano** (gestão: administração ou gerência; para a gerência, sem gabaritos nas diferenças). Mostra contagens por tipo e por ação, motivos, diferenças campo a campo, o hash do pacote e o **hash do plano**. Nada é gravado.
2. **Simulação** (gestão). Aplica tudo dentro de uma transação e **desfaz**. Não cria backup, lote nem auditoria.
3. **Aplicação** (somente administração). Exige:
   - o hash do plano aprovado;
   - confirmação explícita;
   - resolução de **cada** conflito (`manter_atual`);
   - o reconhecimento de que os bloqueados **não** serão aplicados.

   A aplicação segue estes passos:
   1. cria um backup cifrado (`antes_importacao`); se ele falhar, nada é aplicado;
   2. abre a transação `BEGIN IMMEDIATE`;
   3. recalcula o plano; se o hash mudou (edição concorrente), recusa;
   4. aplica só INSERIR e ATUALIZAR;
   5. grava as versões com `lote_id`;
   6. registra o lote em `acad_importacoes` e na auditoria;
   7. confirma a transação (`COMMIT`). Qualquer erro desfaz tudo (`ROLLBACK`).
4. **Reversão** (somente administração). É compensatória:
   - itens inseridos são **arquivados**;
   - itens atualizados recebem nova versão com o conteúdo anterior;
   - vínculos inseridos são removidos, e a remoção fica no histórico.

   Ela é recusada quando algum item do lote foi editado depois. Há backup prévio e um lote do tipo "reversão".
5. **Exportação** (somente administração, porque inclui os gabaritos). É completa, com chaves, códigos, `versao_base`, vínculos e matriz, sem regras individuais de pessoas. Fecha o ciclo de ida e volta: reimportada na mesma base, dá tudo **IGNORAR**.

**Revisão humana protegida:** uma questão editada por pessoa, ou atualizada por pacote, recebe `revisao_humana_em`. A partir daí, o banco preliminar do código nunca mais a sobrescreve.

## 5. Rotas

| Rota | Perfil |
|---|---|
| `GET /api/academia/v2/modelo` | administração e gerência |
| `POST /api/academia/v2/plano` `{ pacote, resolucoes }` | administração e gerência |
| `POST /api/academia/v2/simular` `{ pacote, resolucoes }` | administração e gerência |
| `POST /api/academia/v2/aplicar` `{ pacote, hash_plano, resolucoes, aceitar_bloqueios, confirmar: true }` | administração |
| `GET /api/academia/v2/lotes`, `GET /api/academia/v2/lotes/:id` | administração e gerência |
| `POST /api/academia/v2/lotes/:id/reverter` `{ confirmar: true }` | administração |
| `GET /api/academia/v2/exportar` | administração |
| `GET /api/academia/v2/liberacoes` / `POST` `{ item_tipo, identificador, portao, hash_conteudo, justificativa }` | leitura: gestão; registro: administração |
| `POST /api/academia/v2/liberacoes/lote/previa` `{ pacote, filtros: { escola, curso?, tipo?, portao? } }` | administração |
| `POST /api/academia/v2/liberacoes/lote` `{ pacote, filtros, itens: [{ tipo, id, hash }], justificativa, confirmar: true }` | administração |
| `GET /api/academia/v2/liberacoes/lotes`, `GET …/lotes/:id` | administração e gerência |
| `GET /api/academia/v2/termos`; `POST …/termos/testar` `{ texto }` | administração e gerência |
| `POST /api/academia/v2/termos` `{ termos }`; `POST …/termos/adicionais` `{ adicionais: [{ termo, categoria, ativo }] }` | administração |
| `GET`/`POST /api/academia/propostas`; `POST /api/academia/propostas/:id/responder` `{ status, resposta }` | propor: gestão; responder: administração |

**Interface:** Academia › Estrutura › **Atualização pedagógica (v2)**.

O importador antigo (`academia-mundial/1`) continua servindo para criar estruturas **novas**. Agora ele recusa trilhas cuja chave já existe na escola e indica o formato `/2`.

## 6. Preparação da Fase 3

- **Identificação da base:** a exportação traz `informativo.base` (`id` permanente da base, `ambiente`, `esquema`, `versao_app`, `exportado_em`) e preenche `pacote.base_esperada` com o `id`. Ao gerar o plano de um pacote cuja `base_esperada` (UUID) é de outra base, aparece um **aviso**, que não bloqueia.
- **Liberação em lote (portão editorial):**
  - **Seleção:** a prévia lista só os itens BLOQUEADOS pelo portão editorial ainda sem liberação, com escola e curso de cada um e a indicação de dependência de item bloqueado. A administração marca os itens um a um.
  - **Registro:** a gravação recalcula a prévia dentro da transação e recusa (409) se o conteúdo mudou. Cada item recebe uma liberação individual presa ao hash, com `lote_id`.
  - **Itens fora do lote:** jurídico, institucional e especialista nunca entram em lote.
- **Termos institucionais:**
  - a lista base preservada (fundador(es/as), fundação da empresa) mais os termos adicionais por categoria;
  - o texto que contém um termo ativo leva ao portão institucional, que exige liberação item a item;
  - para testar um texto: Academia › Estrutura › Atualização pedagógica › Termos institucionais.
- **Ambiente de testes da Academia:**
  - **Início:** `iniciar_academia_testes.bat` ou `node servidor.js --academia-testes` (porta 8095).
  - **Isolamento:** base exclusiva em `plataforma/dados/academia_testes/`, com dados fictícios, que nunca abre como produção nem como demonstração.
  - **Recriação:** apagar a pasta `dados/academia_testes` inteira e iniciar de novo.

