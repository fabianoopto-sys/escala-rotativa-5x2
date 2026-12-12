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

## 1. Acessos em lote (`src/modulos/acessos.js`)

Fica em **Usuários e sistema › Criar acessos dos funcionários** e é exclusivo da administração.

- **Quem aparece:** funcionários ativos sem login, respeitando o seletor de loja.
- **Formato do login:** primeiro e último nome, sem acentos e sem partículas (da, de, dos…). Se o login já existir, recebe um número (`maria.silva2`). Nunca usa documento.
- **Senha provisória:**
  - 12 caracteres, com letras e números, sem caracteres ambíguos;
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
| Liderança | **Acompanhamento da equipe › Ver jornada**, só a loja da gerência | **Sem** autoavaliação, reflexões ou Talentos. Cada consulta fica na auditoria (`jornada_consultada`) |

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
