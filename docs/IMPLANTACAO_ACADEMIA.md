# Implantação da Academia Mundial — da homologação ao uso real

Este guia leva o conteúdo homologado até os colaboradores. Ele é para quem administra a Plataforma Mundial.

> **Regra de ouro:** a situação de aprovação **nunca** viaja entre bases. A exportação leva só o conteúdo. Por isso, as decisões tomadas no ambiente de testes (liberações de portão, revisões e aprovações) são um **ensaio**. Na base real, as mesmas decisões são registradas de novo, por pessoas, e ficam na auditoria daquela base.

## 0. Pré-requisitos (uma vez)

1. **Plataforma 1.0 RC1 homologada**, ou seja, o roteiro `ROTEIRO_HOMOLOGACAO.md` concluído.
2. **Decisão formal de implantação:**
   - publicar a branch da Academia, o que exige a aprovação explícita do Fabiano para o merge;
   - iniciar a base real com `iniciar_producao.bat`.
3. **Chave do backup** gerada e com uma cópia guardada fora do computador.

## 1. Preparar o conteúdo no ambiente de testes (porta 8098)

1. Revisar e ajustar o conteúdo (apostilas, aulas, roteiros e questões), registrando as decisões das pendências:
   - fundadores;
   - pareceres do jurídico;
   - pareceres dos especialistas.
2. Ensaiar a importação dos pacotes, as liberações e as aprovações. O menu **Prontidão da Academia** mostra o que ainda falta.
3. **Aprove na homologação** só o que deve ir para a produção. A aprovação funciona como **filtro**.
4. Use **Academia › Exportar aprovados (para produção)**. O arquivo leva só os itens aprovados, com gabaritos.
   - Guarde-o como documento restrito.
   - A situação de aprovação não viaja: na produção, tudo é aprovado de novo.
   - Para revisores externos, use **Exportar sem gabaritos**. Essa versão não pode ser reimportada: a plataforma recusa.

## 2. Carregar na base real (produção)

1. **Backup** da base real (Sistema › Backup e restauração).
2. **Academia › Importar (v2):** envie o pacote de aprovados e gere o plano. O aviso "preparado a partir de outra base" é esperado.
   - Os itens que já existem na produção com **outra versão** aparecem como conflito.
   - Para transferir, marque **"Transferência entre bases: adotar o conteúdo do pacote nos conflitos que são só de versão"** e gere o plano de novo.
   - Itens **aprovados** na produção continuam em conflito: decida um a um.
   - Itens com erro de conteúdo também continuam em conflito.
3. **Liberações de portão:** o pacote de aprovados sai sem portão, porque os pareceres já foram exigidos na homologação. A produção ainda bloqueia, de forma automática, o que menciona temas institucionais (por exemplo, fundadores e fundação).
   - Libere esses itens um a um, com a decisão da direção em mãos.
4. **Aplicar.** A plataforma faz um backup antes e tudo entra como **rascunho**: nada fica visível ainda.
5. **Questões:** abra cada questão importada (Biblioteca e questões) e clique em **Registrar revisão humana**, descrevendo o que foi conferido. Só depois disso a aprovação é aceita.
6. **Aprovar**, na ordem:
   1. a estrutura (trilha → curso → módulo → aula);
   2. os materiais;
   3. as questões (só questões aprovadas entram em provas).
7. **Matriz pedagógica:** crie as regras de aplicação (função ou loja → curso). Sem regra vigente, nenhum colaborador recebe cursos.
8. **Certificação (opcional):**
   - cadastre e aprove os requisitos de cada curso;
   - configure os signatários do certificado em **Certificados › Identidade**. Decisão da direção (12/12/2026): **2 signatários**, com os nomes e cargos informados pela direção. Os nomes não ficam neste repositório público: são digitados na plataforma. A imagem de assinatura é opcional e nunca vai para o Git;
   - no cadastro, use o mesmo cargo **"Vendedor"** nas duas lojas (decisão de 12/12/2026), para que a seleção por cargo funcione;
   - complete os sobrenomes **antes** de criar os acessos em lote: o login nome.sobrenome é gerado na criação e não muda depois.
9. **Prontidão da Academia:** confira que não há item "Pendente" e leia os itens de "Atenção".
10. **Backup final**, com a nova base já em uso.

## 3. Primeira semana de uso

- Siga o roteiro de `GUIA_PILOTO_ACADEMIA.md` (uma loja e um curso, critérios para ampliar).
- Acompanhe uma loja-piloto: o colaborador entra, encontra a Minha Academia, estuda uma aula e responde às decisões.
- Gerência: matrícula, acompanhamento e prática observada.
- Erros de conteúdo: a gerência registra **Propor melhoria** (o colaborador avisa a gerência); a correção volta pelo fluxo de revisão. Nunca edite em produção sem registrar.

## 4. O que nunca fazer

- Usar a base do ambiente de testes como produção: a plataforma recusa.
- Compartilhar a exportação restrita ou o pacote de questões.
- Aprovar em lote o que não foi lido.
- Exportar "completa" para levar à produção: use sempre "aprovados", senão vão rascunhos e itens com parecer pendente.
- Ligar certificado a salário, comissão ou promoção. A plataforma não faz isso, e a decisão é da direção, com o jurídico.
