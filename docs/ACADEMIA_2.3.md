# Academia 2.3 — pronta para implantação

Branch local `academia-2.3-pronta-para-implantacao`, criada a partir de `f381629` (2.2). Versão técnica `1.1.0-dev.academia23`. Esquema **16**. O selo mostra "Academia 2.3 · homologação". Nada foi enviado ao GitHub; o merge em `main` e a publicação exigem a aprovação explícita do Fabiano.

Objetivo: fechar os riscos achados na 2.2 e criar o caminho seguro da homologação até o uso real (`IMPLANTACAO_ACADEMIA.md`).

## 1. Revisão humana separada da importação (achado S1)

- **Migração 016:** cria `questoes.importada_em` e `questoes.revisao_humana_por`.
  - Os dados herdados são corrigidos: se a data de revisão coincide com uma versão criada por lote de importação e não houve edição humana depois, a data passa para `importada_em`.
- **Ao aplicar um pacote:** a plataforma grava `importada_em` e nunca `revisao_humana_em`. O banco preliminar do código continua sem sobrescrever a questão.
- **Reversão:** restaura `importada_em`. Lotes antigos continuam restaurando `revisao_humana_em`.
- **Registrar revisão humana** (`POST /api/questoes/:id/revisao-humana`):
  - só a administração registra, porque é preciso ver o gabarito;
  - a nota é obrigatória (pelo menos 10 caracteres);
  - fica na auditoria;
  - **não aprova** a questão.
- **Aprovação:** uma questão cuja última importação é posterior à última revisão humana **não pode ser aprovada** (409).
- **Edição na plataforma:** grava quem revisou.
- **Na interface:**
  - etiqueta "Revisão humana pendente" na lista;
  - histórico de importação e de revisão no detalhe da questão;
  - botão "Registrar revisão humana".

## 2. Exportações (achado S6)

| Botão | Rota | Conteúdo |
|---|---|---|
| Exportar completa (restrita) | `GET /api/academia/v2/exportar` | Tudo, com gabaritos. Descrição marcada "RESTRITA À ADMINISTRAÇÃO" |
| Exportar aprovados (para produção) | `?somente_aprovados=1` | Só itens aprovados, com gabaritos. É o pacote de transferência |
| Exportar sem gabaritos | `?compartilhavel=1` | Gabarito, justificativa e explicações trocados por "[restrito à administração]". **A importação recusa este arquivo** |

## 3. Transferência entre bases (homologação → produção)

- **O problema:** um pacote de outra base traz versões diferentes, e o plano marcava tudo como conflito. A única saída era "manter o atual", então a transferência era impossível.
- **Resolução `usar_pacote`:** só para conflito **exclusivamente de versão**. Não vale para item aprovado nem arquivado, nem para conteúdo inválido.
  - A decisão pode ser item a item ou para todos, com a chave `*:versao`.
  - A chave geral só é aceita se o pacote vier de **outra base**. Na mesma base, versão diferente significa edição concorrente.
- **Depois da resolução:** o item vira ATUALIZAR e continua passando pelos portões e pela detecção de termos institucionais.
- **Na interface:** a importação mostra a opção "Transferência entre bases" quando o aviso "outra base" aparece.

## 4. Prontidão da Academia

- **Menu:** novo item "Prontidão da Academia", só para a administração.
- **Rota:** `GET /api/academia/prontidao`, somente leitura.
- **O que o painel verifica:**
  - backup recente;
  - cursos aprovados;
  - aulas prontas (aprovadas e com material aprovado);
  - materiais aprovados;
  - regras de aplicação vigentes;
  - revisões humanas pendentes;
  - provas possíveis por módulo (com o mesmo critério de 4 questões por competência da prova diagnóstica);
  - requisitos de certificação;
  - signatários;
  - instrumento do Talentos;
  - lotes e liberações.
- **Classificação de cada item:** Atendido, Atenção, Pendente ou Informação. Cada item indica quem decide.
- **"Pronta"** significa apenas que os mínimos existem no banco. Não substitui a homologação.

## 5. Uso real

- **Painel de Prontidão:** cada verificação tem o botão "Onde resolver", que abre a tela correspondente.
- **Minha Academia:** orientação recolhível "Como usar a Minha Academia" para o primeiro acesso. Descreve só o que a plataforma faz.
- **Documentos:**
  - `IMPLANTACAO_ACADEMIA.md`: da homologação à base real;
  - `GUIA_PILOTO_ACADEMIA.md`: loja-piloto, roteiro por perfil e critérios para ampliar.

## 6. Testes

`plataforma/testes/academia23.test.js`: S1 (importada × revisada, bloqueio da aprovação, reimportação, edição, reversão), S6, prontidão (somente leitura) e transferência ponta a ponta entre duas bases.
