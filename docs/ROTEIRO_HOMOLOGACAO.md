# ROTEIRO DE HOMOLOGAÇÃO — Plataforma Mundial BETA 0.6

Use a **base de demonstração** (dados fictícios): dê dois cliques em `iniciar_plataforma.bat` e abra `http://localhost:8080`.
Usuários: `admin / demo-admin-2026`, `gerente1 / demo-gerente-2026`, `avaliador / demo-avaliador-2026`, `carla / demo-func-2026`.
Para o iPhone, o iPad e o Galaxy Tab, use o endereço do computador na rede local (ex.: `http://192.168.x.x:8080`), com o computador e o aparelho na mesma rede.

**Legenda da coluna "Já verificado":**
- **A**: automatizado (`testes/rodar_todos.py`).
- **E**: emulado no Chrome (tamanho, toque e lentidão simulados).
- **F**: pendente de teste físico; só o Fabiano pode fazer.

Nenhum teste físico foi feito pelo desenvolvimento.

Marque OK ou anote o problema (aparelho, tela e o que aconteceu). Se puder, tire uma foto da tela.

## 1. Aparelhos

| # | Aparelho / navegador | O que conferir | Já verificado | Resultado |
|---|---|---|---|---|
| 1.1 | Windows + Chrome (1366 e 1920 px) | Entrar com os 4 usuários. Percorrer todo o menu. Nenhuma rolagem lateral, nenhum texto cortado. | A + E | |
| 1.2 | iPhone + Safari (retrato e paisagem) | Entrar com `carla`: abrir Minha Academia, Passaporte e Agenda. Com `gerente1`, abrir a ficha de um funcionário e rolar até o fim **várias vezes**, entrando e saindo rápido (caso da rolagem lateral intermitente). | E (Chrome, não Safari) | F |
| 1.3 | iPad + Safari (retrato e paisagem) | Painel, Agenda › Grade horária, Academia Mundial (árvore e editor), Integrações › Escala. | E (Chrome, não Safari) | F |
| 1.4 | Galaxy Tab A9 / A9+ (retrato e paisagem) | Os mesmos itens do iPad. Quiosque de avaliação (código de 8 dígitos) com toque. | E (tamanho e toque) | F |

## 2. Fluxos

| # | Fluxo | Passos | Já verificado | Resultado |
|---|---|---|---|---|
| 2.1 | Impressão física do certificado | Como admin: Certificados › Identidade institucional, cadastrar logo, signatários e assinaturas (só na base local). Emitir um certificado de teste e imprimir em A4 paisagem no papel definitivo. Conferir margens, cores, QR e validação pública. | A (geração do PDF) | F |
| 2.2 | Avaliação completa de um funcionário | `gerente1` agenda a avaliação. O funcionário entra no quiosque com o código e responde, com autoavaliação e prova. Conferir o resultado, o plano de estudo e a reavaliação. | A | F (em tablet) |
| 2.3 | Programação de treinamento | Central de treinamentos › programar. Conferir formato e duração, disponibilidade, conflitos e impacto na cobertura (aprovação justificada). Ver na Agenda (diária, semanal, mensal e grade horária) e abrir o detalhe ("Situação agora"). Registrar só após a data. | A | |
| 2.4 | Integração da escala: manual | Na escala 2.36, exportar o backup JSON. Como admin: Integrações › Escala › enviar, conferir a prévia (vínculos, sugestões, duplicidades, não vinculados) e aplicar. Conferir a versão, a data de atualização na fonte e o período. | A | |
| 2.5 | Integração da escala: pasta | Iniciar com `node servidor.js --pasta-escala <pasta>`. Mapear o arquivo de cada loja e clicar em "Verificar agora". Alterar a escala, exportar de novo e conferir a sincronização **pendente** (alterações e divergências). Aplicar uma vez e descartar outra, com motivo. | A | |
| 2.6 | DSR × segundo dia de folga | Integrações › Escala › Folgas a classificar. Classificar uma folga como DSR e a outra da semana como segundo dia de folga, com justificativa. Conferir os selos na Agenda e no detalhe. Conferir que não aceita dois DSR na mesma semana. | A | |
| 2.7 | Academia | Academia Mundial: conferir as 9 escolas. Criar trilha, curso, módulo e aula, ou usar um modelo. Editar o material (texto, PDF, imagem, link de vídeo). Enviar para revisão e aprovar (somente admin). Usar "Ver como funcionário". Importar estrutura (JSON) com prévia. | A | |
| 2.8 | Minha Academia | Como `carla`: conferir que aparecem só cursos aprovados e aplicáveis à função, a próxima aula e o progresso. Marcar uma aula como estudada e conferir que **não** gera certificado nem conclusão. | A | |

## 3. Permissões por perfil

| # | Perfil | Deve conseguir | Não deve conseguir | Já verificado | Resultado |
|---|---|---|---|---|---|
| 3.1 | admin | Tudo, inclusive aprovar materiais, classificar folgas, aplicar ou descartar a sincronização e configurar a identidade do certificado. | — | A | |
| 3.2 | gerente1 | Ver e operar a própria loja; editar a Academia (sem aprovar); ver a situação da escala. | Ver outra loja, aprovar material, classificar DSR, aplicar a sincronização. | A | |
| 3.3 | avaliador | Aplicar avaliações. | Acessar a Academia, arquivos de materiais ou dados de gestão. | A | |
| 3.4 | carla (funcionária) | Minha Academia, Passaporte, os próprios dados. | Ver outros funcionários, materiais não aprovados ou cursos de outra função como obrigatórios. | A | |

## 3b. Metodologia de Autoconhecimento (BETA 0.7)

| # | Passos | Já verificado | Resultado |
|---|---|---|---|
| 3b.1 | Como admin: Desenvolvimento profissional › Metodologia. Ver o instrumento (aprovado como "Demonstração") e os pesos; salvar uma alteração e conferir a nova versão. | A | |
| 3b.2 | Como `carla`, no quiosque ou no Meu Espelho Profissional: fazer a autoavaliação inicial. Conferir as 6 opções, o rascunho e que, depois de enviada, não dá para alterar. | A | F (em tablet) |
| 3b.3 | Como `gerente1`: Desenvolvimento profissional › Abrir espelho (Fábio, Gabi, Bruno). Conferir barras, radar, evolução, destaques e "Preparar feedback" (8 partes editáveis). Registrar um feedback. | A | |
| 3b.4 | Como `carla`: registrar ciência de um feedback (se houver), uma reflexão e um pedido de esclarecimento. Conferir a medalha e os critérios. | A | |
| 3b.5 | Conferir que o painel não mostra ranking nem notas individuais de divergência, e que o avaliador não acessa o espelho. | A | |
| 3b.6 | Ler os textos do instrumento, dos feedbacks e da unidade de conteúdo e anotar ajustes de linguagem. | — | F |

## 3c. BETA 0.8 — jornada padrão, matriz pedagógica e conteúdo preliminar

| # | Passos | Já verificado | Resultado |
|---|---|---|---|
| 3c.1 | Como admin: Agenda › "Horários de almoço". Conferir a jornada padrão (08h–18h, 96 min, Equipe A 11h–12h36, Equipe B 12h36–14h12, 42 h em 5 dias), marcada como provisória e válida a partir de 16/12/2026. | A | |
| 3c.2 | Academia › Matriz pedagógica. Conferir as regras preliminares, a Mundial Home "não aplicável" na Loja 1, criar uma regra (a justificativa é obrigatória), encerrar a vigência e usar "Prévia por funcionário". | A | |
| 3c.3 | Academia Mundial › Escola de Atendimento › "Excelência no Atendimento Presencial — O Padrão Mundial de Atender". Ler módulos, prática supervisionada, rubrica e avaliação, todos em rascunho, e anotar ajustes. | — | F (aprovação pedagógica) |
| 3c.4 | Conferir as outras sete escolas: trilha, curso, módulos e avaliação com marcadores [entre colchetes] para a equipe especializada. | A | F |
| 3c.5 | Rodar `node plataforma/ferramentas/auditar_questoes.js` e revisar os alertas (alternativa correta mais longa que as demais, enunciados negativos). | A | F |

## 4. Backup, restauração e implantação

| # | Passo | Já verificado | Resultado |
|---|---|---|---|
| 4.1 | Como admin: Usuários e sistema › Backup e restauração › "Fazer backup agora". Conferir o arquivo `.mbk` em `plataforma/dados/backups/` e a impressão da chave. | A | |
| 4.2 | "Validar" e "Testar restauração" num backup: tudo é recuperado numa pasta temporária isolada, sem tocar na base. | A | |
| 4.3 | "Restaurar" (digitar RESTAURAR): o sistema faz um backup preventivo, troca a base e, se algo falhar, mantém a anterior. Conferir que os dados voltaram ao estado do backup. | A (teste automatizado com falhas simuladas) | F (em cópia da demonstração) |
| 4.4 | Copiar `plataforma/dados/chaves/backup.key` para um local separado (pendrive no cofre). Sem a chave, nenhum backup abre. | — | F |
| 4.5 | `resetar_demonstracao.bat`: recria só a demonstração e recusa outra base. `iniciar_producao.bat` (porta 8090): mostra o token de implantação, de uso único, e o assistente. Senhas de demonstração são recusadas. | A | F |
| 4.6 | HTTPS: seguir `INSTALACAO.md` §4 com um certificado de teste. | A (certificado autoassinado local) | F (certificado real) |

## 5. Ao terminar

Envie a lista de itens com problema e as respostas às pendências de `PENDENCIAS.md` (principalmente os itens 26, 28, 34–41, 42–46 e 48–56).
