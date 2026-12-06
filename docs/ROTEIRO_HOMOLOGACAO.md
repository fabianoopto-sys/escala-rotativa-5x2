# ROTEIRO DE HOMOLOGAÇÃO — Plataforma Mundial 1.0 (ciclo RC1)

Roteiro único para a homologação feita pelo Fabiano. Substitui os roteiros parciais das BETA 0.6 a 0.8.
**Homologar não autoriza a produção.** A produção só começa depois da parte G e das pendências administrativas de [PENDENCIAS.md](PENDENCIAS.md).

## Como preparar

1. Dê dois cliques em `iniciar_plataforma.bat` e abra `http://localhost:8080`. É a **base de demonstração**, só com dados fictícios.
2. Para recomeçar do zero, use `resetar_demonstracao.bat`. Antes de apagar, ele guarda uma cópia da demonstração anterior em `plataforma/dados/descartes_demonstracao/` (ficam as 3 mais recentes). Ele recusa qualquer base que não prove ser de demonstração.
3. Nos tablets e no celular, use o endereço do computador na rede local (ex.: `http://192.168.x.x:8080`), com o computador e o aparelho na mesma rede.

**Usuários de demonstração** (senhas fictícias, recusadas na produção):

| Login | Senha | Perfil |
|---|---|---|
| `admin` | `demo-admin-2026` | Administrador |
| `gerente1` | `demo-gerente-2026` | Gerente (Ana, Loja 1) |
| `avaliador` | `demo-avaliador-2026` | Avaliador (Kleber, Loja 1) |
| `carla` | `demo-func-2026` | Funcionária |
| `hugo` | `demo-func-2026` | Funcionário |

**Capturas de tela:** guarde-as em `testes/capturas/`. A pasta é persistente (não é temporária) e fica fora do repositório, porque está no `.gitignore`. Os testes automáticos também gravam lá, inclusive `navegadores.json`, com as versões testadas. Não coloque capturas com dados reais em nenhum lugar do repositório.

**Coluna "Verificado"** (o que o desenvolvimento já conferiu):
- **A**: automatizado (`python -X utf8 testes/rodar_todos.py`).
- **N**: fluxo completo testado em Chromium, Chrome, Edge, Firefox e WebKit (`--navegadores`). O WebKit do Playwright **não é o Safari**.
- **E**: emulado (tamanho de tela, toque).
- **F**: depende de teste físico ou de decisão do Fabiano. O desenvolvimento não fez nenhum teste físico.

Marque OK ou anote o problema (perfil, aparelho, tela e o que aconteceu).

---

## A. Administrador (`admin`)

| # | Cenário | Passos | Verificado | Resultado |
|---|---|---|---|---|
| A1 | Navegação geral | Percorrer todo o menu no Windows + Chrome a 1366 e 1920 px, com o seletor de loja em "Todas", "Loja 1" e "Loja 2". Nenhuma rolagem lateral, nenhum texto cortado. | A + N | |
| A2 | Usuários | Usuários e sistema › criar um gerente (a loja é obrigatória) e um funcionário (o vínculo com o cadastro é obrigatório). Tentar um login repetido: deve recusar. Redefinir a senha de um usuário: no próximo acesso ele é obrigado a trocá-la, e as sessões abertas dele são encerradas. Tentar desativar o único administrador ativo: deve recusar. | A | |
| A3 | Cadastro | Funcionários › cadastrar, editar só um campo e registrar um desligamento (data e motivo). Importar planilha: conferir a prévia (novos, atualizações, duplicidades, erros) antes de aplicar. | A | |
| A4 | Escala (integração) | Na escala 2.36, exportar o backup JSON. Integrações › Escala › enviar, conferir a prévia e aplicar. Só as semanas presentes no arquivo são substituídas. Conferir a versão, a data na fonte e o período. | A | |
| A5 | Escala (pasta) | Iniciar com `node servidor.js --pasta-escala <pasta>`. Mapear o arquivo de cada loja e usar "Verificar agora". Alterar a escala e conferir a sincronização **pendente**. Aplicar uma vez e descartar outra, com motivo. | A | |
| A6 | DSR × segundo dia de folga | Integrações › Escala › Folgas a classificar. Classificar uma folga como DSR e a outra como segundo dia de folga, com justificativa. Não deve aceitar dois DSR na mesma semana. | A | |
| A7 | Férias | Férias › programar com fracionamento e abono. Conferir os bloqueios: saldo que sobra sem possibilidade de gozo, período menor que 5 dias, abono acima do limite, início em feriado ou véspera de DSR, aviso menor que a antecedência configurada. Usar "Simular" antes de gravar. | A | F (validação trabalhista: [PENDENCIAS.md](PENDENCIAS.md)) |
| A8 | Feriados | Implantação › Feriados: os nacionais dos próximos anos aparecem sozinhos, inclusive a Sexta-feira Santa. Cadastrar um feriado municipal; um repetido deve ser recusado. Excluir o feriado local. | A | F (feriados municipais e estaduais reais) |
| A9 | Academia | Academia Mundial: as 9 escolas. Criar trilha, curso, módulo e aula, ou usar um modelo. Enviar para revisão e aprovar (só o administrador aprova). Usar "Ver como funcionário". Matriz pedagógica: criar uma regra (a justificativa é obrigatória), encerrar a vigência e usar "Prévia por funcionário". | A | |
| A10 | Banco de questões | Rodar `node plataforma/ferramentas/auditar_questoes.js` e ler os alertas. As questões revisadas guardam a versão anterior. | A | F (aprovação pedagógica) |
| A11 | Metodologia (Marco Zero) | Desenvolvimento profissional › Metodologia: o instrumento e os pesos. Salvar uma alteração gera uma nova versão. O IAP é só para autoconhecimento: não aparece em classificação, remuneração, promoção nem disciplina. | A | F (ler os textos) |
| A12 | Evolution | Mundial Evolution: temporada, fechamento mensal e auditoria de metodologia. Painel sem ranking individual público. Lema exato no topo. | A | |
| A13 | Comunicação | Comunicação › "Endereço da plataforma": gravar um endereço `https://…` (um endereço sem http(s) é recusado). A fila mostra os envios **simulados**: nenhuma mensagem real sai. | A | |
| A14 | Alertas | Painel › alertas: resolver ou descartar um alerta vermelho exige comentário. Um alerta resolvido cuja causa continua volta a abrir sozinho. | A | |
| A15 | Backup | Usuários e sistema › Backup: "Fazer backup agora", "Validar" e "Testar restauração" (numa pasta isolada). "Restaurar" (digitar RESTAURAR) faz um backup preventivo e, se falhar, mantém a base anterior. | A | F (numa cópia da demonstração) |
| A16 | Titular (LGPD) | Ficha do funcionário › exportar dados do titular. O arquivo deve trazer os registros dele, sem senhas, tokens ou gabaritos. | A | |

## B. Gerente (`gerente1`)

| # | Cenário | Passos | Verificado | Resultado |
|---|---|---|---|---|
| B1 | Escopo da loja | Só a Loja 1 aparece. Tentar abrir, pelo endereço, um funcionário da Loja 2: deve recusar. | A | |
| B2 | Equipe e ficha | Abrir a ficha de um funcionário e rolar até o fim várias vezes, entrando e saindo rápido (caso da rolagem lateral intermitente no iPhone). | A + E | F (iPhone) |
| B3 | Avaliação | Agendar uma avaliação para um funcionário. Não deve conseguir avaliar a si mesmo (Ana). Não deve mudar o nível de carreira no cadastro. | A | |
| B4 | Treinamentos | Central de treinamentos › programar: formato, duração, conflitos e impacto na cobertura (com aprovação justificada). Na Agenda (diária, semanal, mensal e grade horária), abrir "Situação agora". Registrar a presença só depois da data. Num treinamento com outras lojas, vê só os próprios participantes. | A | |
| B5 | Jornada padrão | Agenda › "Horários de almoço": 08h–18h, 96 min, Equipe A 11h–12h36, Equipe B 12h36–14h12, 42 h em 5 dias, provisória. | A | F (parâmetros: [PENDENCIAS.md](PENDENCIAS.md)) |
| B6 | Espelho e feedback | Desenvolvimento profissional › Abrir espelho (Fábio, Gabi, Bruno). Barras, radar, evolução e "Preparar feedback" (8 partes editáveis). Registrar um feedback. Nenhuma nota individual de divergência aparece no painel. | A | |
| B7 | Restrições | Não consegue aprovar material, classificar DSR, aplicar a sincronização da escala, criar usuários nem alterar a configuração do sistema. | A | |

## C. Avaliador (`avaliador`)

| # | Cenário | Passos | Verificado | Resultado |
|---|---|---|---|---|
| C1 | Avaliação observada | Aplicar uma avaliação observada de um funcionário da Loja 1. Não consegue usar o tipo "gerência", continuar a avaliação de outro avaliador nem alterar uma avaliação concluída. | A | |
| C2 | Quiosque | Gerar o código de 8 dígitos de uma sessão e acompanhar o funcionário no quiosque. | A | F (tablet) |
| C3 | Restrições | Não acessa a Academia, os arquivos de materiais, o espelho nem os dados de gestão. Não avalia a si mesmo. | A | |

## D. Funcionário (`carla` ou `hugo`)

| # | Cenário | Passos | Verificado | Resultado |
|---|---|---|---|---|
| D1 | Minha Academia | Aparecem só os cursos aprovados e aplicáveis à função, a próxima aula e o progresso. Marcar uma aula como estudada **não** gera certificado nem conclusão. Um material fora do plano não abre pelo endereço. | A | |
| D2 | Autoavaliação inicial | No quiosque ou no Meu Espelho: 6 opções, rascunho e envio. Depois de enviada, não dá para alterar. | A | F (tablet) |
| D3 | Feedback e reflexão | Registrar a ciência de um feedback, uma reflexão e um pedido de esclarecimento. Conferir a medalha e os critérios. | A | |
| D4 | Prova no quiosque | Entrar com o código, responder e conferir que o resultado vai para o gerente. | A | F (tablet) |
| D5 | Passaporte e Agenda | Passaporte, Agenda e os próprios dados. Não vê os outros funcionários. | A | |
| D6 | Troca de senha | Com uma senha redefinida pelo administrador, o sistema obriga a trocá-la antes de qualquer outra tela. Não aceita repetir a senha atual. | A | |

## E. Equipamentos físicos

Nenhum destes itens foi testado em aparelho físico pelo desenvolvimento. A emulação do Chrome e o WebKit do Playwright não substituem o Safari.

| # | Aparelho | O que conferir | Verificado | Resultado |
|---|---|---|---|---|
| E1 | iPhone + Safari (retrato e paisagem) | D1, D3 e D5 com `carla`; B2 com `gerente1`. | E + N (WebKit) | F |
| E2 | iPad + Safari (retrato e paisagem) | Painel, Agenda › Grade horária, Academia (árvore e editor), Integrações › Escala. | E + N (WebKit) | F |
| E3 | Galaxy Tab A9 / A9+ (retrato e paisagem) | Os mesmos itens do iPad; C2, D2 e D4 com toque. | E | F |
| E4 | Computadores das lojas | O Chrome ou o Edge instalados abrem a plataforma sem rolagem lateral. Anote a versão do navegador. | N | F |
| E5 | Rede local | Celular e tablets acessam pelo endereço do computador. Se o Firewall do Windows bloquear, **não altere** a configuração por conta própria: anote e trate com quem administra a rede. | — | F |

## F. Impressão do certificado

| # | Passos | Verificado | Resultado |
|---|---|---|---|
| F1 | Como admin: Certificados › Identidade institucional. Cadastrar o logo, os signatários e as assinaturas **somente na base local** (nunca no repositório). | A | F |
| F2 | Emitir um certificado de teste (a data de conclusão não pode ser futura). Imprimir em A4 paisagem no papel definitivo. Conferir margens, cores e QR. | A (geração do PDF) | F |
| F3 | Ler o QR com o celular e conferir a página pública de validação. Ela só funciona fora do computador com o "Endereço da plataforma" (A13) configurado. | A | F |
| F4 | Registrar uma reimpressão e uma entrega. Conferir o histórico de eventos. | A | |

## G. Configuração de produção

Faça esta parte só depois das partes A a F e das decisões administrativas. Use uma pasta separada da demonstração.

| # | Passo | Verificado | Resultado |
|---|---|---|---|
| G1 | `iniciar_producao.bat` (porta 8090) mostra o token de implantação, de uso único, e abre o assistente. Senhas de demonstração são recusadas. Se a porta estiver ocupada, a base estiver danificada ou a pasta for da demonstração, ele para com uma mensagem clara e não mexe nos dados. | A | F |
| G2 | **Chave do backup:** rodar `node plataforma/ferramentas/chave_backup.js impressao` e anotar a impressão digital. Copiar `plataforma/dados/chaves/backup.key` para um pendrive guardado em local separado (cofre). Rodar `… chave_backup.js listar` para conferir quais backups a chave abre. Nunca envie a chave por mensagem nem a grave no repositório. Procedimento completo: [INSTALACAO.md](INSTALACAO.md) §7.1. | A | F |
| G3 | Fazer um backup, restaurá-lo em uma cópia e conferir os dados. | A | F |
| G4 | HTTPS: seguir [INSTALACAO.md](INSTALACAO.md) §4 com o certificado real. Configurar o "Endereço da plataforma" (A13). | A (certificado autoassinado) | F |
| G5 | Servidor: o Windows Server 2016 **não** tem compatibilidade comprovada (investigação em [INSTALACAO.md](INSTALACAO.md) §11). Não instale no servidor real antes de decidir a infraestrutura. | — | F |
| G6 | Cadastrar as lojas, os usuários reais (cada um troca a senha no primeiro acesso) e os parâmetros provisórios revisados. | — | F |

---

## Ao terminar

Envie a lista dos itens com problema e as respostas às pendências de [PENDENCIAS.md](PENDENCIAS.md), principalmente as impeditivas e as administrativas.
