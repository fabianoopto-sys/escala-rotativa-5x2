# SEGURANÇA E LGPD

## Medidas implementadas

- **Senhas**: scrypt com sal; mínimo 10 caracteres com letras e números; troca obrigatória no primeiro acesso de usuários criados pela administração.
- **Sessões**: cookie `HttpOnly; SameSite=Strict` (`Secure` com `HTTPS=1`); web 8 h, quiosque 2 h; token CSRF obrigatório em POST/PUT/DELETE.
- **Bloqueio**: 5 senhas erradas → 15 min. Código de quiosque: 8 dígitos, 30 min, uso único, 5 tentativas.
- **Cabeçalhos**: CSP `default-src 'self'` (sem scripts inline), `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, `no-store` na API.
- **Escopo**: gerente/avaliador só a própria loja; funcionário só os próprios dados; quiosque só a própria avaliação.
- **Gabarito** nunca vai ao navegador antes da finalização; a nota é imutável no banco depois de definida.
- **Auditoria imutável** (triggers impedem UPDATE/DELETE) para login, cadastros, férias, provas, certificados, decisões de carreira, exportações e backups.
- **Certificados**: token de validação de 192 bits; validação pública com dados mínimos.
- **Interface**: todo dado entra por `textContent` (sem `innerHTML` com dados) — proteção contra XSS.
- **Backup**: `VACUUM INTO` em `plataforma/dados/backups/`.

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

**BETA 0.8, já implementado:**
- backups cifrados (AES-256-GCM), autenticados e verificados por hash;
- restauração só pelo administrador, com a palavra RESTAURAR, backup preventivo e reversão;
- produção criada só com token de uso único;
- senhas de demonstração recusadas na produção;
- varredura automatizada de todas as rotas por perfil (`plataforma/testes/seguranca.test.js`).

Os testes não comprovam conformidade legal integral com a LGPD.
