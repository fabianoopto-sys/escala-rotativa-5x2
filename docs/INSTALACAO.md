# INSTALAÇÃO FUTURA — Plataforma Mundial (base privada)

Roteiro para quem for instalar a plataforma num computador ou servidor da empresa. Nada disto foi executado em infraestrutura real: nenhuma instalação em servidor, nenhuma porta aberta, nenhuma publicação.

## 1. Requisitos

| Item | Recomendação | Observação |
|---|---|---|
| Node.js | Versão **LTS atual**, no mínimo a 22.13 | O módulo `node:sqlite` exige a 22.5 ou superior (até a 22.12, só com uma opção experimental). Testado nesta etapa com Node v26.13.1 no Windows 11. |
| Sistema | Windows 10/11 ou Windows Server com suporte da versão de Node escolhida | **Windows Server 2016:** não presuma compatibilidade. Confira a tabela de plataformas suportadas da versão de Node antes de instalar. Se não houver suporte, use Windows Server 2019/2022, um Windows 10/11 dedicado ou um servidor Linux. |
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
- **Chave de cifra:** `dados/chaves/backup.key`, ou a variável `MUNDIAL_CHAVE_BACKUP` / `MUNDIAL_ARQUIVO_CHAVE_BACKUP`. **Guarde uma cópia separada** (pendrive no cofre, por exemplo). Sem a chave, nenhum backup pode ser lido.
- **Cópia externa privada (futura):** copie periodicamente a pasta `dados/backups` para um disco externo ou um compartilhamento privado da empresa. A chave fica num local diferente dos backups. Nada foi enviado para nuvem.
- **Restaurar:** Usuários e sistema › Backup e restauração. Antes de restaurar, use "Testar restauração", que recupera tudo numa pasta temporária isolada. A restauração exige digitar RESTAURAR; se algo falhar, a base anterior é mantida.
- **Perdeu a chave?** Os backups antigos não podem ser abertos. Gere uma nova chave e faça um backup novo imediatamente: o sistema cria a chave no primeiro backup se o arquivo não existir.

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
