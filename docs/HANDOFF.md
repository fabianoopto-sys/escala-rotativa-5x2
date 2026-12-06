# HANDOFF — Plataforma Mundial (retomada rápida)

Para continuar o trabalho em uma nova sessão. Histórico completo da escala: `../HANDOFF.md`.

- **Estado:** BETA 0.8.0 na branch local `v2.36-plataforma`, sem push. `main` = escala 2.34 publicada.
- **Ler primeiro:**
  - `STATUS.md`
  - `RELATORIO_AUDITORIA.md` (§5: o que falta para a 1.0 RC1)
  - `MATRIZ_RASTREABILIDADE.md` (seção BETA 0.8)
  - `PENDENCIAS.md`
  - `DECISOES_TECNICAS.md`
  - `INSTALACAO.md`
- **Executar:**
  - demonstração: `iniciar_plataforma.bat` ou `cd plataforma && node servidor.js --demo --porta 8080`;
  - recriar a demonstração: `resetar_demonstracao.bat`;
  - produção/homologação: `iniciar_producao.bat` (porta 8090, token de implantação);
  - testes: `python -X utf8 testes/rodar_todos.py`;
  - auditoria de questões: `node plataforma/ferramentas/auditar_questoes.js`.
- **Usuários da demonstração:** `admin / demo-admin-2026`, `gerente1 / demo-gerente-2026`, `avaliador / demo-avaliador-2026`, `carla / demo-func-2026`.
- **Módulos novos da 0.8:**
  - `backup.js`, `implantacao.js`, `matriz_pedagogica.js`, `conteudo_preliminar.js`
  - `conteudo/curso_atendimento.js`
  - jornada padrão em `horarios.js`
  - migração `011`
- **Falta para a 1.0 RC1 (tecnicamente viável):**
  - auditorias dedicadas §8–11 (escala, cadastro, histórico, férias);
  - Firefox e WebKit automatizados (instalar os motores do Playwright) e Edge completo;
  - revisão final independente (§41).
- **Comando mínimo de retomada:** "Leia docs/HANDOFF.md e conclua os itens que faltam para a 1.0 RC1 (RELATORIO_AUDITORIA.md §5)."
