# Academia 2.4 — acompanhamento individual

Branch local `academia-2.4-acompanhamento-individual`, a partir de `ed3682c` (2.3). Versão `1.1.0-dev.academia24`. Esquema **16**, sem migração nova. Nada foi enviado ao GitHub.

## Decisões do Fabiano (11/12/2026)

| Tema | Decisão |
|---|---|
| Testes psicológicos | **Não incluir.** O teste psicológico é privativo de psicólogo (instrumento aprovado no SATEPSI/CFP), e o resultado é dado sensível (LGPD). Ficam o Meu Espelho e o Mundial Talentos, sem diagnóstico. |
| Avaliação de desempenho | Ciclo **trimestral** por funcionário. ICP, pesos e sugestão de carreira continuam iguais. |
| Login próprio | Criação em lote, login no formato **nome.sobrenome** |
| Jornada evolutiva | Tela única **Minha Jornada** |
| Acompanhamento personalizado | **"O Claude escreve, a plataforma executa":** regras e textos fixos, sem IA externa e sem envio de dados. A integração com IA não foi aprovada. |

## Ajustes do Fabiano (12/12/2026)

| Tema | Decisão |
|---|---|
| Senha provisória | **4 números**, diferente para cada pessoa do lote, só para o primeiro acesso. A troca continua obrigatória e a senha nova continua exigindo 10 caracteres com letras e números. |
| Jornada | Gerência: como estava (só a própria loja, sem autoconhecimento). **Administração: visão completa**, de todas as lojas, inclusive as datas de autoavaliação e reflexões. O texto das reflexões e o Mundial Talentos continuam regidos pelo consentimento do colaborador, nas telas próprias. |
| Criação de acessos | **Seleção por cargo** na janela de criação em lote |
| Revisão do plano | **Revisão semestral** das regras do plano, feita com o Claude a partir de indicadores agregados e anônimos. Se não houver necessidade de mudança, as regras atuais continuam. Nenhum dado individual sai da plataforma. Próxima revisão sugerida: **junho de 2027**. |
| Navegadores testados | **Chrome, Edge e Safari** (o Safari é representado pelo WebKit nos testes automáticos; a conferência em iPhone/iPad real continua necessária). Chromium e Firefox saíram da bateria padrão. |
| Primeiro acesso | **Defeito corrigido**, vindo da RC1: a troca obrigatória de senha travava na tela de login. Agora o login leva à tela "Defina sua senha" (encontrado pelo roteiro automatizado). |
| Conteúdo | O Fabiano declarou o conteúdo aprovado. A aprovação oficial de cada questão continua sendo registrada **na plataforma**, pela revisão humana com o login de quem aprova (regra da 2.3): não é feita por importação nem por decisão automatizada. |

## 1. Acessos em lote (`src/modulos/acessos.js`)

Fica em **Usuários e sistema › Criar acessos dos funcionários** e é exclusivo da administração.

- **Quem aparece:** funcionários ativos sem login, respeitando o seletor de loja.
- **Formato do login:** primeiro e último nome, sem acentos e sem partículas (da, de, dos…). Se o login já existir, recebe um número (`maria.silva2`). Nunca usa documento.
- **Senha provisória:**
  - 4 números (ajuste de 12/12/2026), diferentes dentro do lote e sem sequências óbvias (0000, 1234, 4321, 2580…);
  - a conta ainda não ativada **trava após 10 tentativas erradas** e só volta com uma senha provisória nova, gerada pela administração;
  - 4 números nunca valem como senha definitiva;
  - guardada só como hash;
  - mostrada **uma única vez**, na **folha de primeiro acesso** (imprimível, uma folha por pessoa);
  - troca obrigatória no primeiro acesso: o servidor bloqueia tudo até a troca.
- **Auditoria:** registra quem foi criado (`acessos_lote_criados`), nunca a senha.
- **Senha perdida:** redefina em Usuários e sistema, como antes.

## 2. Ciclo trimestral (`src/modulos/ciclo_avaliacao.js`)

Etapas registradas em cada trimestre (T1 = jan–mar … T4 = out–dez):

| Etapa | Registro | Quem faz |
|---|---|---|
| Prova | Prova finalizada que não seja a diagnóstica | Colaborador, no modo de avaliação aberto pela gestão |
| Prática observada | Checklist prático ou prática de curso concluída | Gerência ou avaliador |
| Observação da gerência | Observação estruturada concluída | Gerência |
| Devolutiva | Feedback educativo registrado (e a ciência) | Gerência; o colaborador registra a ciência |

O ciclo é **somente leitura**. Mostra quais etapas existem no trimestre: não é nota, não ordena por desempenho e não decide promoção, salário ou desligamento.

## 3. Minha Jornada (`src/modulos/jornada.js`)

Linha do tempo única, que junta:

- trajetória funcional (admissão, função, loja, nível);
- matrículas e aulas estudadas;
- provas, práticas e observações;
- devolutivas e ciência;
- certificados e medalhas;
- próximos passos.

| Visão | Quem vê | O que muda |
|---|---|---|
| Própria | Menu **Minha Jornada** (colaborador) | Inclui a autoavaliação e as reflexões (só as datas, nunca o conteúdo) |
| Gerência | **Acompanhamento da equipe › Ver jornada**, só a loja da gerência | **Sem** autoavaliação, reflexões ou Talentos. Cada consulta fica na auditoria (`jornada_consultada`) |
| Administração | **Acompanhamento da equipe › Ver jornada**, todas as lojas | Visão completa: inclui as datas de autoavaliação e reflexões (nunca o texto). Também auditada |

## 4. Meu Plano Personalizado (`src/modulos/plano_personalizado.js`)

Gerado na hora, para cada pessoa, a partir dos registros dela. Ordem de prioridade:

1. Devolutiva sem ciência.
2. Prova liberada ou em andamento. As provas abertas em até 14 dias aparecem como preparação.
3. **Plano individual pós-prova:** competências a reforçar, com o percentual, a meta de 85% e os materiais aprovados.
   - Uma competência crítica, ou essencial com resultado moderado, vira prioridade.
   - Sem material aprovado, o plano não inventa: pede orientação.
4. Cursos obrigatórios da matriz: continuar e começar. Depois, um curso recomendado.
5. Etapas do ciclo trimestral que faltam. A prioridade aumenta nos últimos 30 dias do trimestre.
6. Agenda dos próximos 7 dias.

**O que o plano também traz:**
- **Pontos fortes:** competências consolidadas, cursos concluídos, ciclo completo e certificados.
- **Foco:** as 3 primeiras ações, que aparecem também na Minha Academia.
- **Na visão da liderança:** o mesmo plano, em terceira pessoa.

**Limites:** o plano não grava nada, não conclui treinamento, não dá nota e não decide carreira. Respeita o plano marcado como oculto ao colaborador.

## 5. Acompanhamento da equipe

O menu **Acompanhamento da equipe** é para a administração e a gerência.

- **Resumo do trimestre:** pessoas, ciclo completo, em andamento, não iniciado e devolutivas sem ciência.
- **Uma linha por pessoa:** situação do ciclo, o que falta e a ação principal do plano.
- **Ordem:** primeiro quem tem mais ações prioritárias, para saber a quem apoiar primeiro. **Não é ranking de desempenho.**

## 6. Testes

- `plataforma/testes/academia24.test.js`, com 5 testes:
  - formato do login e senha;
  - criação em lote, primeiro acesso e auditoria sem senha;
  - ciclo e escopo de loja;
  - jornada própria × liderança;
  - plano personalizado: prioridades, terceira pessoa e o fato de não gravar nada.
- e2e: Acompanhamento da equipe, jornada da liderança, folha de primeiro acesso, foco na Minha Academia e Minha Jornada.
