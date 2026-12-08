# Academia 2.1 — Mundial Talentos, Fase 4 (formação e certificação) e Fase 5 (Aula Mundial e Mundial Lab)

Branch local `academia-2.1-homologacao-integrada` (a partir de `37c747a`), versão `1.1.0-dev.academia21`, esquema **15** (migração `015_talentos_fase4_aula.sql`, aditiva). Sem push, sem merge, sem publicação. A RC1 (`v2.36-plataforma`) não abre uma base migrada para o esquema 15.

## 1. Mundial Talentos (`src/modulos/talentos.js`, `conteudo/talentos.js`)

O instrumento de preferências (24 itens, 8 dimensões) e as reflexões T01–T08 foram transcritos sem alteração do pacote TALENTOS 1.6. O instrumento chega em **rascunho**: só a administração o aprova, e precisa registrar uma justificativa de validação de pelo menos 10 caracteres.

O que vale para o titular:

- **Participação:** é **voluntária**. Cada resposta grava uma nova versão; as anteriores não são alteradas (gatilho no banco).
- **Escala de resposta:** de 1 a 5, com as opções "depende" e "prefiro não responder".
- **Resultado:** literal, sem pontuação, perfil ou diagnóstico psicológico. O aviso fixo da tela diz isso.
- **Reflexões:** são sempre privadas e nunca são compartilhadas.
- **Compartilhamento:** granular (`preferencias` ou `pdi`) e revogável uma única vez. Só pode haver um compartilhamento ativo por escopo.
- **PDI:** versionado e imutável. O campo `objetivo` é obrigatório.

O que vale para a liderança:

- vê **somente** o que foi compartilhado. A consulta é auditada sem o conteúdo;
- só comenta um PDI compartilhado;
- o colaborador pode pedir esclarecimento.

**Proibição:** nenhuma informação do Talentos alimenta salário, disciplina, promoção, desligamento, IEM ou certificação. Não existe essa integração no código.

## 2. Fase 4 — Matrícula, prática, requisitos e certificação (`src/modulos/formacao.js`)

### Matrícula

- Registra a versão do curso. A origem é `voluntaria` ou `gestao`.
- Só pode haver uma matrícula ativa por pessoa e curso, e o encerramento acontece uma única vez.

### Atividades formativas

- A pessoa retoma de onde parou, por versão do material.
- Se o material mudou, a tela avisa.
- Nada disso é nota certificadora.

### Prática supervisionada

- **Rubrica:** 0, 1, 2, P (pendente) ou NA. **P não é zero**: a falta de oportunidade fica pendente. NA não conta.
- **Conclusão:** só vale com todos os critérios avaliados e uma evidência de pelo menos 10 caracteres. Depois de concluída, a prática é imutável.

### Requisitos de certificação

- São versionados e imutáveis depois da aprovação, que é exclusiva da administração.
- Os elementos possíveis são estudo, prova (nota mínima de 50 a 100), prática (nível 1 ou 2) e certificado (título, categoria, natureza e carga horária).
- Uma certificação de competência exige prova ou prática.

### Estado da pessoa no curso

O estado é calculado em quatro partes separadas: estudo, avaliação, prática e apto. Ele vem acompanhado da lista do que falta.

### Proposta de certificação

Fluxo: proposta → conferência → emissão, ou recusa.

- **Proposta:**
  - feita pela gerência ou pela administração, nunca para si mesmo;
  - exige que a pessoa esteja apta;
  - é idempotente.
- **Conferência:**
  - feita pela administração, por **outra pessoa** que não a proponente;
  - reconfere se a pessoa está apta.
- **Emissão:**
  - usa a numeração existente (`AM-AAAA-NNNNNN`), com a validação pública e o livro de registro;
  - é idempotente.
- **Recusa:** exige um motivo de pelo menos 10 caracteres.
- **Transições:** um gatilho no banco garante a ordem das etapas.
- **Efeitos:** a certificação não altera salário, promoção nem a classificação Júnior/Pleno/Sênior. A classificação continua sendo apenas uma sugestão, como na RC1.

### Revisões espaçadas (Mundial Recall)

São programadas pela própria pessoa nos dias 1, 3, 7, 15 e 30 depois do estudo.

## 3. Fase 5 — Aula Mundial e Mundial Lab

### Aula Mundial (`src/modulos/aula_mundial.js`)

Formato `aula-mundial/1`, com até 60 blocos e chaves estritas. Tipos de bloco:

- introducao;
- objetivo;
- texto;
- exemplo;
- decisao (de 2 a 5 opções, com feedback e pelo menos uma adequada);
- recuperacao;
- exercicio;
- pratica;
- revisao;
- cartoes;
- lab;
- video;
- aviso.

O servidor rejeita:

- marcação (`script`, `iframe`, `img`, `svg`, `style`, `link`, `meta`, `object`, `embed`);
- `javascript:`, `data:text/html` e atributos `on*=`;
- caracteres de controle;
- chaves desconhecidas.

O navegador exibe o conteúdo **somente como texto** (nós de texto, nunca `innerHTML`). A CSP `script-src 'self'` não mudou.

O bloco `video` só aceita um arquivo local da biblioteca (`acad_arquivos`) e exige transcrição. A legenda também tem de ser um arquivo local.

### Mundial Lab (`src/modulos/lab_regras.js`)

Simuladores puros, sem dados pessoais:

- margem e markup;
- parcelamento (sistema Price);
- transposição de cilindro e equivalente esférico (exercício, com aviso de que a receita é do profissional habilitado);
- teor de ouro (k/24 × 1000).

### Intercâmbio v2

O material ganhou o campo opcional `estrutura`, validado na importação.

- **Hash:** o hash canônico de um material **sem** estrutura não mudou, então as exportações e liberações anteriores continuam válidas.
- **Reversão:** a reversão restaura a estrutura anterior.

## 4. Rotas novas

| Área | Rotas | Perfil |
|---|---|---|
| Talentos (titular) | `GET /api/meu/talentos` • `POST /api/meu/talentos/{preferencias,reflexoes,compartilhamentos,pdi,esclarecimentos}` | o próprio |
| Talentos (liderança) | `GET /api/funcionarios/:id/talentos` • `POST …/talentos/comentarios` | gerência, com escopo de loja; só o que foi compartilhado |
| Talentos (instrumento) | `GET /api/talentos/instrumentos` • `POST /api/talentos/instrumentos/:id/aprovar` | administração |
| Formação (titular) | `/api/meu/formacao` • `/api/meu/formacao/cursos/:id` • `/api/meu/formacao/matriculas` (+ `/:id/encerrar`) • `/api/meu/atividades/:conteudo` • `/api/meu/revisoes` (+ `/:id/feita`) | o próprio |
| Formação (gestão) | `/api/funcionarios/:id/formacao` (avaliador+) • `…/formacao/cursos/:curso` • `…/matriculas` • `/api/matriculas/:id/encerrar` • `/api/funcionarios/:id/praticas` • `PUT /api/praticas/:id` | gerência/avaliador com escopo |
| Requisitos | `GET/POST /api/academia/cursos/:id/requisitos` • `POST /api/academia/requisitos/:id/aprovar` | gerência consulta; administração edita e aprova |
| Certificação | `/api/certificacao/propostas` (GET/POST) • `/:id/conferir` • `/:id/emitir` • `/:id/recusar` | gerência propõe; administração confere, emite ou recusa |
| Aula Mundial | `POST /api/academia/aula-mundial/validar` | administração |
| Lab | `GET /api/lab/simuladores` • `POST /api/lab/:simulador` | qualquer pessoa autenticada (só cálculo) |

## 5. Testes

O arquivo `plataforma/testes/talentos_fase4.test.js` tem 4 testes:

- Talentos T01–T13, T17 e T18;
- fluxo completo da Fase 4;
- Fase 5, com XSS e Lab;
- intercâmbio com estrutura.

O teste de menor privilégio (`seguranca.test.js`) passou a aceitar `lab/` para o funcionário, porque essas rotas só fazem cálculo.

Veja `TESTES.md` para a bateria completa.

## 6. O que não foi feito (e por quê)

- **Talentos:** o instrumento não foi aprovado. Isso depende da administração e, na recomendação da entrega, de um parecer de profissional habilitado sobre o uso do instrumento.
- **Vídeos (Mundial Cinema):** nenhum foi produzido. Existem apenas roteiros e storyboards fora do repositório.
- **Carga pedagógica:** nenhuma foi aplicada em base real. A simulação de importação foi feita só em uma cópia descartável da base de testes.
- **Questões:** nenhuma foi aprovada. Sem banco aprovado, não há prova oficial.
