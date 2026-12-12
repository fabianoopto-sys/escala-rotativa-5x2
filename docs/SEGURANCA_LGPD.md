# SEGURANÇA E LGPD

## Medidas implementadas

- **Senhas**: scrypt com sal; mínimo 10 caracteres com letras e números. A troca é obrigatória no primeiro acesso e depois de uma redefinição pela administração: até trocar, o servidor recusa (403) qualquer rota que não seja a troca de senha ou a saída. A nova senha não pode repetir a atual. Trocar a senha encerra as outras sessões do usuário, e a redefinição encerra todas. Login inexistente leva o mesmo tempo de verificação (hash fictício).
- **Sessões**: cookie `HttpOnly; SameSite=Strict` (`Secure` com `HTTPS=1`); web 8 h, quiosque 2 h; token CSRF obrigatório em POST/PUT/DELETE. Mudança de perfil, loja ou desativação encerra as sessões do usuário.
- **Bloqueio** (15 min): 5 senhas erradas no mesmo login e aparelho; 20 no mesmo aparelho (IP); a conta só com 50 falhas de vários aparelhos (impede que alguém mantenha a conta de outra pessoa bloqueada). As recusas acontecem antes do scrypt e com a mesma resposta para login inexistente. Código de quiosque: 8 dígitos, 30 min, uso único, 5 tentativas.
- **Cabeçalhos**: CSP `default-src 'self'` (sem scripts inline), `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, `no-store` na API.
- **Escopo**: gerente/avaliador só a própria loja; funcionário só os próprios dados; quiosque só a própria avaliação. Ninguém avalia a si mesmo (nível, avaliação observada, prova, sessão). Alertas e detalhes de treinamento respeitam a loja.
- **Entradas**: endereço, cookie ou JSON malformado → 400 (nunca derruba o servidor); violação de restrição do banco → 400/409; planilhas exportadas neutralizam fórmulas (`=`, `+`, `-`, `@`).
- **Gabarito** nunca vai ao navegador antes da finalização; a nota é imutável no banco depois de definida.
- **Auditoria imutável** (triggers impedem UPDATE/DELETE) para login, cadastros, férias, provas, certificados, decisões de carreira, exportações e backups.
- **Certificados**: token de validação de 192 bits; validação pública com dados mínimos.
- **Interface**: todo dado entra por `textContent` (sem `innerHTML` com dados) — proteção contra XSS.
- **Backup**: cópia consistente (`VACUUM INTO`) cifrada com AES-256-GCM em arquivos `.mbk` (`plataforma/dados/backups/`). A chave fica em `dados/chaves/backup.key`; o sistema se recusa a criar uma chave nova se já houver backups (evita perder o acesso a eles). Ferramenta `ferramentas/chave_backup.js` (impressão digital, listar, conferir). Restauração bem-sucedida apaga a cópia temporária em texto aberto.
- **Reset da demonstração**: só com evidências (marcador de ambiente ou todos os usuários com as senhas e nomes fictícios); guarda uma cópia antes de apagar; recusa a base de produção.

## LGPD

- Base de dados **local e privada**; `plataforma/dados/` e `*.db` estão no `.gitignore`.
- **Repositório público só com código, conteúdo em rascunho e dados fictícios.** Proibido versionar dados pessoais, credenciais, assinaturas ou gabaritos confidenciais.
- Minimização: atestado sem CID; telefone só com consentimento (opt-in de WhatsApp).
- Direito de acesso: exportação dos dados do titular (`/api/funcionarios/:id/exportar`, só administração, auditado).
- Nenhum dado é enviado a serviços externos de IA ou mensageria nesta etapa.
- Decisões trabalhistas nunca exclusivamente automatizadas; estilos e autoavaliação não entram em decisões.
- **Autoconhecimento (BETA 0.7):** autoavaliação, ICP, IAP, feedbacks e reflexões são dados individuais protegidos. Acesso: o próprio funcionário, o gerente da loja (escopo validado no servidor) e a administração; o avaliador não acessa. Cada consulta da liderança ao espelho é registrada na auditoria (`espelho_consultado`). Painéis coletivos sem ranking e com grupos mínimos de 5. Uso exclusivamente pedagógico.

## Antes de usar com dados reais

1. Definir onde roda a base real e quem tem acesso físico ao computador.
2. Ativar HTTPS se houver acesso pela rede (tablets).
3. Trocar todas as senhas; não usar a base de demonstração.
4. Guardar a chave de backup (`dados/chaves/backup.key`) separada dos backups e definir a cópia externa privada dos arquivos `.mbk`.
5. Revisar o aviso de privacidade aos colaboradores.

**Já implementado (BETA 0.8 e ciclo RC1):**
- backups cifrados (AES-256-GCM), autenticados e verificados por hash;
- restauração só pelo administrador, com a palavra RESTAURAR, backup preventivo e reversão;
- produção criada só com token de uso único;
- senhas de demonstração recusadas na produção;
- varredura automatizada de todas as rotas por perfil (`plataforma/testes/seguranca.test.js`);
- revisão independente com testes de regressão (`plataforma/testes/revisao_independente.test.js`).

**Limitações conhecidas** (registradas em [PENDENCIAS.md](PENDENCIAS.md) 57–64): atrás de um proxy, todos os aparelhos compartilham o limite por IP; pedidos feitos durante uma restauração recebem 503; a prova não tem limite de tempo; planilhas `.xlsx` não têm limite próprio de descompactação.

Os testes não comprovam conformidade legal integral com a LGPD.

## Academia 2.4 — acompanhamento individual

- **Acessos em lote:**
  - a senha provisória é mostrada uma única vez (folha de primeiro acesso) e guardada só como hash;
  - a auditoria não guarda senha;
  - a troca no primeiro acesso é exigida no servidor;
  - a senha provisória tem 4 números (decisão de 12/12/2026). Para compensar o tamanho, a conta ainda não ativada trava após 10 tentativas erradas, até a administração gerar outra; continuam valendo os limites por aparelho. A senha definitiva exige 10 caracteres com letras e números.
- **Jornada na visão da administração (12/12/2026):** visão completa, de todas as lojas, com as datas de autoavaliação e reflexões, nunca o texto. O Mundial Talentos continua dependendo do compartilhamento feito pelo colaborador. Cada consulta é auditada.
- **Revisão semestral do plano com IA:** usa só indicadores agregados e anônimos, nunca dados individuais.
- **Jornada na visão da gerência:**
  - sem autoavaliação, reflexões ou Mundial Talentos;
  - restrita à loja da gerência;
  - cada consulta é auditada (`jornada_consultada`).
- **Plano personalizado:** gerado localmente, com regras fixas. Nenhum dado é enviado a serviço externo de IA.
- **Testes psicológicos:** não são aplicados nem armazenados (decisão de 11/12/2026). Exigem psicólogo e instrumento aprovado no SATEPSI, e o resultado é dado sensível.
