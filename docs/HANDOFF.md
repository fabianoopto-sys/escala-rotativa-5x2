# HANDOFF — Plataforma Mundial (retomada rápida)

Para continuar o trabalho em uma nova sessão. Histórico completo da escala: `../HANDOFF.md`.

- **Estado:** **Plataforma Mundial 1.0 RC1** (`1.0.0-rc1`) na branch local `v2.36-plataforma`, sem push. A `main` continua com a escala 2.34 publicada. **A RC1 é para homologação: não autoriza a produção.**
- **Ler primeiro:**
  - `STATUS.md`;
  - `RELATORIO_AUDITORIA.md` (auditorias A1/A2/A3 e as rodadas da revisão independente);
  - `ROTEIRO_HOMOLOGACAO.md` (roteiro único, partes A–G);
  - `PENDENCIAS.md`: as impeditivas da produção e os itens 57–66 do ciclo RC1;
  - `MATRIZ_RASTREABILIDADE.md`: seção "Ciclo RC1";
  - `INSTALACAO.md`: §7.1 (chave do backup), §10 (capacidade e limites de login) e §11 (Windows Server 2016).
- **Executar:**
  - **demonstração:** `iniciar_plataforma.bat` ou `cd plataforma && node servidor.js --demo --porta 8080`;
  - **recriar a demonstração:** `resetar_demonstracao.bat`. Guarda uma cópia em `dados/descartes_demonstracao/` e só apaga uma base que prove ser de demonstração;
  - **produção/homologação:** `iniciar_producao.bat` (porta 8090, com token de implantação);
  - **chave do backup:** `node plataforma/ferramentas/chave_backup.js impressao|gerar|listar|conferir <nome.mbk>`;
  - **testes:** `python -X utf8 testes/rodar_todos.py` (acrescente `--navegadores` para Chromium, Chrome, Edge, Firefox e WebKit; leva cerca de 30 min);
  - **carga de escrita:** `node plataforma/ferramentas/carga_escrita.js 20`;
  - **auditoria de questões:** `node plataforma/ferramentas/auditar_questoes.js`.
- **Usuários da demonstração:** `admin / demo-admin-2026`, `gerente1 / demo-gerente-2026`, `avaliador / demo-avaliador-2026`, `carla / demo-func-2026`, `hugo / demo-func-2026`.
- **Novidades do ciclo RC1:**
  - **Módulos novos:** `ferramentas/chave_backup.js`, `ferramentas/carga_escrita.js`, `src/modulos/banco_questoes.js`, migração `012`.
  - **Testes novos:** `auditoria_a1`, `revisao_independente`, `lancadores`, `carga_escrita` e `testes/plataforma_navegadores.py`.
  - **Comportamentos novos:**
    - troca de senha obrigatória exigida pelo servidor;
    - redefinição de senha pela administração;
    - limite de login por aparelho;
    - gerente ou avaliador sem loja fica sem acesso;
    - a correção da admissão é bloqueada quando há férias registradas (PENDÊNCIA 65);
    - feriados nacionais renovados todo ano;
    - endereço público configurável em Comunicação.
- **Próximo passo:** o Fabiano homologa pelo `ROTEIRO_HOMOLOGACAO.md` e responde às pendências. Nada vai para a `main` nem para a produção sem a aprovação explícita dele.
- **Comando mínimo de retomada:** "Leia docs/HANDOFF.md e docs/STATUS.md e trate o retorno da homologação da 1.0 RC1."
