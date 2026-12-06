# DECISÕES TÉCNICAS

Registro curto de decisões que não estão óbvias no código. Formato: decisão, motivo e consequência.

## Plataforma (geral)

- **Node ≥ 22.5 sem dependências** (`node:sqlite`, `node:test`).
  - Motivo: custo zero, instalação simples no Windows da loja e nenhuma cadeia de suprimentos.
  - Consequência: gerador próprio de PDF, QR e XLSX.
- **Migrações SQL numeradas e imutáveis**; triggers garantem os registros imutáveis (auditoria, notas, autoavaliações, feedbacks, reflexões).
  - Consequência: correções sempre por novo registro.
- **`transacao` reentrante (SAVEPOINT)** desde a BETA 0.6, para compor módulos sem transações quebradas.
- **Tabelas viram cartões de forma síncrona** (`ajustarTabelas`) e na criação, conforme `window.innerWidth`.
  - Motivo: o ResizeObserver age um quadro depois e causava a rolagem lateral intermitente (BETA 0.6).
- **Datas de exibição em horário local** (`local()` em `br`/`brHora`); datas de negócio via `D.hoje()` local.
  - Pendente: algumas idades no servidor usam `slice(0,10)` de horário UTC, o que dá até 1 dia de diferença depois das 21 h.

## Metodologia de Autoconhecimento (BETA 0.7)

- **Novo instrumento em tabela própria** (`auto_*`), sem reaproveitar `autoavaliacoes` (que usa UPSERT e permitia alteração retroativa).
  - A autoavaliação antiga continua funcionando no quiosque enquanto o novo instrumento não for aprovado. Com ele aprovado, o quiosque usa o novo.
- **Trava antes das provas só com o instrumento aprovado.**
  - Motivo: a base real não pode exigir um instrumento que ainda está em rascunho.
  - Na demonstração, o instrumento é aprovado como "Demonstração (dados fictícios)" ao final do seed, depois das provas fictícias.
- **Normalização linear `(v − 1) × 25`** para todas as escalas de 5 pontos (autoavaliação e níveis observados); checklist 100/50/0.
  - Motivo: uma única conversão documentada, sem equivalências implícitas.
- **Equivalência:** só frequência (mesmos comportamentos do checklist) e domínio (mesmos 5 níveis da matriz) são comparáveis; confiança não é.
  - Motivo: o pedido proíbe converter percepção em competência sem equivalência documentada.
- **Mapeamento checklist → competência** pelo código do item (`conteudo/index.js`).
  - As observações novas gravam `competencia_id` no item. As antigas são mapeadas na leitura.
  - Observações sem identificação de item (dados antigos da demonstração) não entram no ICP por competência.
- **Sem dupla contagem:** questão situacional conta só no componente situacional; cada observação conta uma vez (prática ou liderança, conforme o tipo).
- **Evidência vigente:** a mais recente por competência e modalidade. Para o "início", vale a primeira depois da autoavaliação inicial.
- **Independência:** a autoavaliação fica oculta para a liderança até existir uma observação da gerência concluída depois do último envio. Vale também para a administração, que pode ser a avaliadora.
- **Reautoavaliação com "corte":** a data em que a reavaliação passou a estar programada. Enquanto pendente, o espelho do funcionário calcula tudo até o dia anterior ao corte.
  - Motivo: o funcionário não deve ver o novo resultado antes de registrar a percepção atual.
- **Feedback** em modelo determinístico (sem IA externa). A liderança edita antes de registrar; depois fica imutável, e só a ciência do funcionário pode ser registrada (uma vez, controlada por trigger).
- **Medalha fora do Evolution competitivo** (não entra em `MEDALHAS`/IEM); é calculada no espelho e exibida no passaporte e na Minha Academia.
- **Painel sem ranking:** listas individuais em ordem alfabética, sem números de divergência; agregados só com grupos ≥ 5 (`minimoGrupo`).
- **Avaliador sem acesso ao espelho nesta versão.** O pedido diz "quando necessário": a liberação depende de decisão (PENDENCIAS).
- **Metodologia específica para CU01/CU02** (teórico 70%, situacional 30%), porque não há observação prática aplicável a conhecimento factual. É preliminar.
- **Mudança de parâmetros gera nova versão**; o histórico avisa quando feedbacks anteriores usaram outra versão.

## Versão

- A plataforma passou a **0.7.0-beta**. Não foi declarada **1.0 RC1**:
  - o comando mestre chegou cortado na seção 5, portanto os critérios de entrega não foram recebidos;
  - os testes físicos e as decisões administrativas da matriz seguem pendentes.

## BETA 0.8 (comando mestre consolidado)

- **Backup integral cifrado** (`.mbk`): cabeçalho com metadados, AES-256-GCM com os metadados como dados autenticados, manifesto com SHA-256 de cada arquivo, banco por `VACUUM INTO`, materiais e configurações. A chave fica separada dos backups (arquivo ou variável de ambiente). Toda criação é verificada logo em seguida. Retenção mínima de 10.
- **Restauração**: validação completa → backup preventivo → preparação numa pasta própria → troca atômica por renomeação → reabertura e verificação de integridade; em qualquer falha, a base anterior volta. "Testar restauração" recupera tudo numa pasta temporária isolada. Backup de esquema mais novo é recusado.
- **Backup antes de migrar**: o banco existente com migrações pendentes recebe um backup antes de qualquer alteração.
- **Implantação**: a base de produção nasce vazia e só é criada com um token de uso único (24 h, 10 tentativas, só o hash fica no banco). Senhas de demonstração são recusadas na produção. A base de demonstração é marcada e não abre como produção, e vice-versa.
- **Matriz pedagógica**: regras imutáveis (só o encerramento da vigência), com precedência pessoa > função + loja > função > loja > todos e, no mesmo alvo, curso > trilha > escola; empate pela regra mais recente. Sem regra, vale a configuração do curso. "Não aplicável" esconde o curso e não penaliza.
- **Jornada padrão** configurável (`jornada_padrao`), sem retroatividade; precedência: escala > cadastro > padrão. As barras de cobertura são calculadas da configuração.
- **Conteúdo preliminar** criado uma única vez (marcador na configuração), sempre em rascunho, com autor "Conteúdo preliminar"; a edição de um curso já aprovado gera nova versão em revisão.
- **Gabarito balanceado na carga**: só a ordem das alternativas muda (determinística); texto, resposta e justificativa ficam iguais.
- **HTTPS nativo opcional** (TLS 1.2+, HSTS, cookie `Secure`) ou proxy reverso com `HTTPS=1`.

## Versão 0.8

- **0.8.0-beta**, não **1.0 RC1**. Detalhes em `RELATORIO_AUDITORIA.md` §4.
## Ciclo RC1 (1.0.0-rc1)

- **Versão `1.0.0-rc1`** ("Plataforma Mundial 1.0 RC1"): os critérios técnicos viáveis estão atendidos (`RELATORIO_AUDITORIA.md` §5). A RC1 serve para homologação e não autoriza a produção.
- **Limites de login em memória** (por aparelho e por login+aparelho), conferidos antes do scrypt. A conta só é bloqueada no banco com 50 falhas. Quem já entrou de um aparelho não é barrado pelos erros de terceiros nesse aparelho. Não há leitura de `X-Forwarded-For`, porque um proxy confiável está fora do escopo da RC1. Reiniciar o servidor zera os limites, o que é aceitável para uma instalação local.
- **Correção da admissão com férias registradas é recusada** (409), em vez de recalcular ou realinhar automaticamente. Realinhar é decisão contábil (PENDÊNCIA 65). A importação recusa períodos sobrepostos, para não duplicar saldo.
- **Sem loja vinculada = nenhuma loja** para gerente e avaliador, decidido no servidor (`auth.exigir`, `podeVerFuncionario`, `filtroEstabelecimento`, `lojaSel`).
- **Gatilhos de imutabilidade respondem 409.** Os erros de JSON são tratados onde o JSON é lido; nunca há mapeamento genérico.
- **Feriados nacionais** são gerados para o ano corrente e os dois seguintes. As exclusões feitas pela administração ficam registradas (`feriados_nacionais_excluidos`).
- **IAP isolado:** só o módulo de autoconhecimento o calcula. Um teste estático impede o uso em carreira, IEM, Evolution, equipes e provas.
- **Reset da demonstração por evidências:** marcador de ambiente ou, numa base legada, todos os usuários com as senhas e os nomes fictícios. Antes de apagar, guarda uma cópia (`VACUUM INTO`) e mantém as 3 mais recentes.
- **Chave do backup:** o sistema não cria uma chave nova quando já existem backups, porque isso impediria abri-los. A ferramenta `chave_backup.js` nunca sobrescreve uma chave nem aceita caminhos.
