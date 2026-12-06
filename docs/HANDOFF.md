# HANDOFF — Plataforma Mundial (retomada rápida)

Para continuar o trabalho em uma nova sessão. Histórico completo da escala: `../HANDOFF.md`.

- **Estado:** BETA 0.7.0 na branch local `v2.36-plataforma`, sem push. `main` = escala 2.34 publicada.
- **Ler primeiro:**
  - `STATUS.md`
  - `MATRIZ_RASTREABILIDADE.md` (fila de trabalho)
  - `PENDENCIAS.md`
  - `RELATORIO_AUDITORIA.md`
  - `DECISOES_TECNICAS.md`
- **Executar:**
  - demonstração: `cd plataforma && node servidor.js --demo --porta 8080`;
  - testes: `python -X utf8 testes/rodar_todos.py`.
- **Usuários da demonstração:** `admin / demo-admin-2026`, `gerente1 / demo-gerente-2026`, `avaliador / demo-avaliador-2026`, `carla / demo-func-2026`.
- **Módulos novos da 0.7:**
  - `src/modulos/autoconhecimento*.js`
  - `conteudo/autoconhecimento.js`
  - `publico/espelho.js`
  - migração `010`
  - documentação em `METODOLOGIA_AUTOCONHECIMENTO.md`
- **Falta para a 1.0 RC1:**
  - receber o restante do comando mestre (§5 em diante);
  - fazer os testes físicos;
  - obter as decisões 🏛️ da matriz.
- **Comando mínimo de retomada:** "Leia docs/HANDOFF.md e continue pela MATRIZ_RASTREABILIDADE.md, seguindo o comando mestre (seções 5+ anexas)."
