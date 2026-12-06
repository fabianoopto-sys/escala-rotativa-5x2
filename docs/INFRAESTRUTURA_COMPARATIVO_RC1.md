# INFRAESTRUTURA PRIVADA — comparativo de alternativas para a implantação futura

Plataforma Mundial 1.0 RC1. Documento de apoio à decisão D10 de [DECISOES_ADMINISTRATIVAS_RC1.md](DECISOES_ADMINISTRATIVAS_RC1.md).

**Nada foi instalado, contratado, publicado ou modificado na infraestrutura real.** Os fatos de suporte vêm da investigação com fontes oficiais registrada em [INSTALACAO.md](INSTALACAO.md) §11, consultadas em 06/12/2026. Não há valores de compra ou licença: dependem de cotação da empresa.

## 1. O que a plataforma exige

- **Software:** Node.js 22.5 ou superior. O Node 24 LTS é o recomendado para instalação nova: o Node 22 tem fim de vida em 30/04/2027 e o Node 24 em 30/04/2028. Não há outras dependências: o banco SQLite vem embutido no Node.
- **Processo e capacidade:** um único processo atende as duas lojas. Medido localmente:
  - 60 usuários simultâneos com p95 de 550 ms em leituras;
  - escritas concorrentes sem duplicidade;
  - memória máxima de 237 MB.
  
  Ver [INSTALACAO.md](INSTALACAO.md) §10.
- **Disco:** a pasta `plataforma/dados` precisa estar protegida, com acesso só do usuário de serviço e dos administradores. É lá que ficam a base, os arquivos e os backups cifrados. A chave do backup deve ficar **fora** do mesmo disco dos backups.
- **Rede:** os tablets e as duas lojas acessam pela rede interna ou por VPN. Use HTTPS (nativo ou por proxy). A RC1 foi validada **sem proxy**; atrás de um proxy, todos os aparelhos dividiriam o limite de tentativas de login.
- **Rotina:** iniciar automaticamente com o sistema, por exemplo pelo Agendador de Tarefas ou por um serviço. Isso exige permissão administrativa.

## 2. Alternativas

| Critério | A. Windows Server 2019/2022/2025 (licença já existente) | B. Computador dedicado com Windows 11 Pro | C. Servidor Linux LTS (ex.: Ubuntu Server LTS) | D. Windows Server 2016 (situação atual) |
|---|---|---|---|---|
| Suporte do sistema | Dentro do ciclo da Microsoft (conferir a data da versão escolhida) | Dentro do suporte enquanto atualizado | Versão LTS com suporte vigente | **Suporte estendido até 13/01/2027**; depois, só com ESU pago |
| Suporte do Node.js | Sim (Tier 1) | Sim (Tier 1) | Sim (Tier 1) | Hoje sim; **deixa de ter** quando a Microsoft encerrar o suporte |
| Compatibilidade da plataforma | Esperada; não testada em servidor real | Esperada; o desenvolvimento usa Windows 11 | Esperada (Node e SQLite multiplataforma); não testada | **Não declarada** |
| Custo | Nenhuma licença nova se já existir; mão de obra de configuração | Compra do equipamento e licença Pro | Sem licença; exige conhecimento de Linux | Sem custo imediato; ESU pago depois de 13/01/2027 |
| Complexidade para a equipe | Baixa a média (ambiente Windows conhecido) | Baixa | Média a alta (administração Linux) | Baixa, mas com prazo curto |
| Inicialização automática | Agendador de Tarefas ou serviço | Agendador de Tarefas | systemd | Agendador de Tarefas |
| HTTPS | Nativo da plataforma ou proxy IIS (TLS 1.2/1.3 conforme a versão) | Nativo da plataforma | Nativo ou proxy (ex.: nginx) | Nativo da plataforma (TLS do Node). Pelo proxy IIS, o Schannel do 2016 **não tem TLS 1.3** |
| Backup e cópia externa | `.mbk` cifrado + pasta ou disco da empresa | Idem + disco externo | Idem | Idem |
| Recomendação | **Preferida**, se a licença existir | **Boa opção** para duas lojas, se não houver servidor suportado | Opção válida, se houver quem administre Linux | **Não usar em produção.** No máximo homologação até 13/01/2027 |

## 3. Recomendação técnica

1. **Primeira opção: A.** Windows Server 2019, 2022 ou 2025, se a empresa já tiver a licença. Aproveita o conhecimento da equipe e mantém o suporte.
2. **Segunda opção: B.** Um computador dedicado com Windows 11 Pro, com nobreak, disco com cópia externa e acesso físico restrito. É suficiente para a carga das duas lojas.
3. **Terceira opção: C.** Linux LTS, somente se houver quem o administre.
4. **D (Windows Server 2016):** não instalar a produção. Se for a única opção temporária, usar só para homologação até 13/01/2027, com Node 24 LTS e backups externos, e planejar a migração antes dessa data.

## 4. Passos antes de qualquer instalação (dependem de autorização)

1. Escolher a alternativa e o responsável técnico.
2. Definir o endereço interno e, se houver acesso entre as lojas, a VPN.
3. Obter o certificado HTTPS da empresa ou do domínio interno.
4. Definir a guarda da chave do backup e o destino da cópia externa dos backups.
5. Seguir a parte G do [ROTEIRO_HOMOLOGACAO.md](ROTEIRO_HOMOLOGACAO.md) numa cópia, nunca direto na base real.
6. Testar a restauração de um backup no equipamento escolhido antes de iniciar a operação.

Nenhum destes passos foi executado.
