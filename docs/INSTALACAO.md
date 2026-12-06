# INSTALAÇÃO FUTURA — Plataforma Mundial (base privada)

Roteiro para quem for instalar a plataforma num computador ou servidor da empresa. Nada disto foi executado em infraestrutura real: nenhuma instalação em servidor, nenhuma porta aberta, nenhuma publicação.

## 1. Requisitos

| Item | Recomendação | Observação |
|---|---|---|
| Node.js | Versão **LTS atual**, no mínimo a 22.13 | O módulo `node:sqlite` exige a 22.5 ou superior (até a 22.12, só com uma opção experimental). Testado nesta etapa com Node v26.13.1 no Windows 11. |
| Sistema | Windows 10/11, Windows Server 2019/2022/2025 ou Linux | **Windows Server 2016:** suportado pelo Node 22/24 só enquanto a Microsoft o suportar, até **13/01/2027**. Não recomendado para uma instalação nova: veja a seção 11. |
| Disco | Unidade local com espaço para o banco, os materiais e os backups | Os backups ocupam algumas vezes o tamanho do banco somado ao dos materiais. |
| Rede | Rede interna das duas lojas, ou VPN entre elas | Não exponha a porta na internet sem proxy, HTTPS e avaliação de segurança. |

O sistema não tem dependências externas (`npm install` não é necessário).

## 2. Ambientes separados

| Ambiente | Banco | Como iniciar |
|---|---|---|
| Demonstração | `plataforma/dados/demonstracao.db` (marcado como demonstração) | `iniciar_plataforma.bat`; para recriar do zero, `resetar_demonstracao.bat` |
| Homologação/produção | `plataforma/dados/plataforma.db` ou o arquivo indicado na variável `BANCO` | `iniciar_producao.bat` (porta 8090) ou `node servidor.js --porta <porta>` |

O servidor recusa abrir uma base de demonstração como produção, e vice-versa. Na produção, senhas de demonstração não são aceitas. Para homologação, use uma pasta própria (`BANCO=D:\Mundial\homologacao\plataforma.db`).

## 3. Primeira execução (implantação)

1. Inicie o servidor no modo produção. A janela mostra o **token de implantação**, de uso único e válido por 24 h; ele também fica gravado em `dados/TOKEN_IMPLANTACAO.txt`.
2. Abra o endereço no navegador, informe o token, a empresa, as lojas e o primeiro administrador (senha com no mínimo 12 caracteres).
3. Siga **Implantação** no menu. Cada etapa mostra se há registros no sistema e pode ser marcada como concluída ou provisória, com justificativa.
4. A operação real só é ativada com a confirmação "ATIVAR", depois de tratadas todas as etapas obrigatórias.

## 4. HTTPS

- **Opção A, HTTPS nativo:** defina `MUNDIAL_TLS_CERT` e `MUNDIAL_TLS_CHAVE` com os arquivos PEM do certificado, guardados fora do repositório. O servidor passa a aceitar só HTTPS (TLS 1.2 ou superior), com HSTS e cookies `Secure`.
  - Testado localmente com certificado autoassinado: resposta 200 por HTTPS, HTTP puro recusado, `Strict-Transport-Security` presente e cookie `Secure`.
- **Opção B, proxy reverso** (IIS, Caddy, nginx) com o certificado da empresa: defina `HTTPS=1` para cookies `Secure` e HSTS, e mantenha o Node escutando só em `127.0.0.1`.
- O certificado e o domínio reais dependem da implantação (pendência administrativa).
- Para os tablets, o certificado precisa ser confiável no aparelho: autoassinado gera alerta.

## 5. Acesso pelas duas lojas e por tablets

- Por padrão o servidor escuta só em `127.0.0.1`.
- Para a rede interna, use `--host 0.0.0.0` **somente** com HTTPS (opção A ou B) e libere a porta apenas para a rede das lojas. A regra de firewall depende de autorização administrativa.
- O quiosque de avaliação (`/avaliacao`) funciona no navegador do tablet, com código de 8 dígitos e senha individual.

## 6. Inicialização automática e agendador

- O agendador interno roda a cada minuto enquanto o servidor estiver aberto. Ele cuida de alertas, fechamento mensal, rotina da agenda, backup diário, fila de mensagens simuladas e verificação da pasta da escala.
- Para iniciar com o Windows, use o Agendador de Tarefas ("ao iniciar o computador", executando `iniciar_producao.bat` com um usuário de serviço). Isso exige permissão administrativa e não foi configurado.

## 7. Backups e recuperação

- **Automáticos:**
  - um backup diário integral (banco, materiais, logo, assinaturas e configurações, cifrado);
  - um backup antes de cada atualização com migração;
  - um backup antes de cada restauração.
- **Chave de cifra:** `dados/chaves/backup.key`, ou a variável `MUNDIAL_CHAVE_BACKUP` / `MUNDIAL_ARQUIVO_CHAVE_BACKUP`. Sem a chave, nenhum backup pode ser lido. O procedimento completo está na seção 7.1.
- **Cópia externa privada (futura):** copie periodicamente a pasta `dados/backups` para um disco externo ou um compartilhamento privado da empresa. A chave fica num local diferente dos backups. Nada foi enviado para nuvem.
- **Restaurar:** Usuários e sistema › Backup e restauração. Antes de restaurar, use "Testar restauração", que recupera tudo numa pasta temporária isolada. A restauração exige digitar RESTAURAR; se algo falhar, a base anterior é mantida.

### 7.1 Procedimento da chave de backup

A chave tem 32 bytes aleatórios e cifra os backups com AES-256-GCM. Ela nunca é gravada dentro do backup. A ferramenta `node ferramentas/chave_backup.js` mostra apenas a **impressão** da chave, um identificador de 16 caracteres que não revela a chave.

| Etapa | Como fazer |
|---|---|
| **Geração** | O primeiro backup cria `dados/chaves/backup.key`. Também é possível gerar antes, com `node ferramentas/chave_backup.js gerar`. A ferramenta nunca sobrescreve uma chave existente. |
| **Guarda** | Copie o arquivo da chave para uma mídia separada dos backups, como um pendrive no cofre da empresa. Anote a impressão junto. Não mantenha a chave na mesma pasta ou no mesmo disco externo dos backups, não a envie por mensagem ou e-mail e não a coloque no repositório. |
| **Verificação** | Use `node ferramentas/chave_backup.js impressao` e compare com a anotação. `listar` mostra cada backup e se ele abre com a chave atual (✔/✖). |
| **Teste** | Use `node ferramentas/chave_backup.js conferir <nome.mbk>`, ou "Testar restauração" na tela de Backup, que recupera tudo numa pasta isolada. Faça o teste uma vez por mês e depois de cada troca de chave. |
| **Recuperação** | Se o arquivo da chave sumir, o sistema **não cria outra chave em silêncio** quando já existem backups. O backup automático passa a falhar e aparece na Central de alertas. Devolva a cópia separada para `dados/chaves/backup.key` ou aponte `MUNDIAL_ARQUIVO_CHAVE_BACKUP` para ela. |
| **Rotação** (troca planejada ou suspeita de exposição) | 1) Teste um backup com a chave atual. 2) Mova a chave atual para a guarda separada e identifique-a pela impressão (ela continua necessária para ler os backups antigos). 3) Execute `gerar`. 4) Faça um backup manual e teste-o. 5) Guarde a cópia da chave nova. Para ler um backup antigo, aponte temporariamente `MUNDIAL_ARQUIVO_CHAVE_BACKUP` para a chave antiga. |
| **Perda definitiva** | Os backups cifrados com a chave perdida não podem ser abertos por ninguém. Gere uma chave nova de forma explícita (`gerar`), faça um backup imediatamente e revise onde as cópias são guardadas. |
| **Testes automatizados** | `plataforma/testes/backup.test.js` cobre chave errada, arquivo corrompido, truncado ou adulterado, restauração interrompida com reversão, perda da chave com backups existentes, rotação e conferência. |

## 8. Atualizações

1. Faça um backup manual e teste a restauração.
2. Pare o servidor, substitua os arquivos do programa (nunca a pasta `dados/`) e inicie de novo.
3. Migrações pendentes disparam um backup automático antes de alterar o banco.

Para voltar atrás: reinstale a versão anterior do programa e restaure o backup `antes_migracao`. O sistema recusa restaurar um backup de versão mais nova numa versão antiga.

## 9. Monitoramento

- A Central de alertas avisa quando não há backup há mais de 2 dias e quando o backup automático falha.
- O registro do servidor (janela ou arquivo, se redirecionado) mostra erros internos sem dados pessoais nem senhas.

## 10. Capacidade medida (teste local)

Medido com `node ferramentas/carga.js`: dados fictícios, um processo, Windows 11, i5-1135G7, 8 GB.

| Usuários simultâneos | Requisições/s | p50 | p95 | p99 | Erros |
|---|---|---|---|---|---|
| 30 | 140 | 200 ms | 300 ms | 368 ms | 0 |
| 60 | 131 | 391 ms | 550 ms | 613 ms | 0 |

Em ambos os casos, os certificados emitidos em paralelo saíram com números únicos e o banco ficou íntegro. Para duas lojas, a folga é ampla. Os números mudam conforme o equipamento real.

**Escritas concorrentes (RC1 §10)** — `node ferramentas/carga_escrita.js [paralelismo]`, 8 cenários simultâneos: logins, cadastro com 10 homônimos, emissão de certificados, provas no quiosque, fechamento do IEM repetido 10 vezes, agenda no mesmo horário, importação da escala 6 vezes, backups durante leituras.

| Paralelismo | Resultado | Observação |
|---|---|---|
| 20 | todos os cenários aprovados | logins: p95 de 2,1 s |
| 60 | todos os cenários aprovados | 120 logins em cerca de 6 s; memória máxima de 237 MB; `integrity_check` ok; sem números ou registros duplicados |

O login é o ponto mais lento, porque a verificação da senha (scrypt) é síncrona de propósito, para dificultar a adivinhação de senhas. Para duas lojas, isso é suficiente.

**Limites de tentativas de login (RC1):**
- **Por aparelho (IP):** 20 senhas erradas em 15 min bloqueiam o aparelho por 15 min.
- **Por login no mesmo aparelho:** 5 senhas erradas.
- **Na conta:** só fica bloqueada com 50 falhas, vindas de vários aparelhos.

As recusas acontecem antes do scrypt, sem gastar processamento.

**Aparelhos compartilhados:** quem já entrou com sucesso de um tablet nos últimos 30 dias continua entrando nele, mesmo que alguém tenha errado senhas ali. Para essa pessoa vale só o limite do próprio login. A redefinição de senha pela administração libera o aparelho.

**Proxy:** se os tablets passarem por um proxy, todos aparecem com o mesmo IP e passam a compartilhar o limite por aparelho. Por isso, a RC1 vale para acesso direto pela rede interna, sem proxy. A plataforma não lê `X-Forwarded-For`.

## 11. Windows Server 2016: investigação de compatibilidade (RC1 §8)

Esta seção não é uma declaração de compatibilidade. Ela registra o que dizem as fontes oficiais, consultadas em 06/12/2026. Nada foi instalado em servidor real.

| Item | Evidência oficial | Conclusão |
|---|---|---|
| Node.js 22 e 24 no Windows | Na tabela "Supported platforms" do `BUILDING.md` das linhas v22.x e v24.x, Windows x64 aparece como "≥ Windows 10/Server 2016", Tier 1. O mesmo documento diz: "Node.js does not support a platform version if a vendor has expired support for it" e "For production applications, run Node.js on supported platforms only". | Hoje o Node 22/24 suporta o Server 2016, mas só enquanto a Microsoft o suportar. |
| Ciclo de vida do Windows Server 2016 | Página de ciclo de vida da Microsoft: suporte principal encerrado em 12/01/2022; **suporte estendido até 13/01/2027**. Depois disso, só com ESU (Extended Security Updates), que é um serviço pago. | Daqui a cerca de 5 semanas o sistema deixa de receber atualizações de segurança gratuitas, e o Node deixa de suportá-lo. |
| Ciclo de vida do Node | Repositório nodejs/Release: Node 22 tem fim de vida em 30/04/2027; Node 24 em 30/04/2028. | O Node 24 LTS é a versão recomendada para uma instalação nova. |
| SQLite (`node:sqlite`) | Vem embutido no próprio Node, sem DLL nem serviço externo. | Funciona onde o Node funciona. |
| TLS | O HTTPS nativo da plataforma usa o OpenSSL embutido no Node (TLS 1.2 ou superior, configurado no código), não o Schannel do Windows. A tabela de protocolos Schannel da Microsoft mostra TLS 1.2 "Enabled" no Server 2016, mas isso vale para IIS e outros programas que usam Schannel. | Na opção A, não depende do Windows. Na opção B (proxy IIS), o Schannel do 2016 tem TLS 1.2 e **não tem TLS 1.3**. |
| Inicialização automática e agendador | Agendador de Tarefas do Windows, executando `iniciar_producao.bat` "ao iniciar o computador" com um usuário de serviço. O agendador interno roda dentro do processo Node. | Disponível no 2016. Exige configuração administrativa, que não foi feita. |
| Backup | O backup é feito pela própria plataforma (arquivos `.mbk` cifrados). A cópia externa depende de pasta ou disco da empresa. | Não depende da versão do Windows. |
| Permissões | A pasta `plataforma/dados` deve ser acessível só pelo usuário de serviço e pelos administradores (ACL NTFS). | Exige configuração administrativa, que não foi feita. |
| Duas lojas ao mesmo tempo | Um único processo atende as duas lojas pela rede interna ou VPN. A capacidade foi medida na seção 10. | Não depende da versão do Windows. |
| Atualizações de segurança | Depois de 13/01/2027, só com ESU pago. | **Bloqueio para produção** no Server 2016 sem ESU. |

**Recomendação:** não instalar a plataforma de produção no Windows Server 2016. Alternativas, sem contratar serviço nesta etapa:

1. Windows Server 2019, 2022 ou 2025, caso a empresa já tenha a licença.
2. Um computador dedicado com Windows 10/11 Pro dentro do suporte da Microsoft. Atenção ao ciclo de vida: o Windows 10 também já está fora do suporte comum.
3. Um servidor Linux com suporte, como Ubuntu LTS.
4. Se o Server 2016 for a única opção temporária, use-o apenas para homologação até 13/01/2027, com Node 24 LTS e backups externos. Planeje a migração antes dessa data.

O teste real em qualquer servidor depende de autorização administrativa (pendência administrativa).

Fontes: github.com/nodejs/node (BUILDING.md, ramos v22.x, v24.x e main), github.com/nodejs/Release, learn.microsoft.com/lifecycle/products/windows-server-2016 e learn.microsoft.com (Protocols in TLS/SSL, Schannel SSP).
