# ARQUITETURA — Plataforma Mundial

## Princípios

- **Zero dependências externas.** Só Node.js ≥ 22.5 (módulos nativos `node:http`, `node:sqlite`, `node:crypto`, `node:zlib`, `node:test`). Nada de `npm install`, nada de serviço pago.
- **Dados privados fora do repositório.** O banco fica em `plataforma/dados/` (ignorado pelo Git). O repositório só tem código, conteúdo em rascunho e dados fictícios de demonstração.
- **A Escala 5×2 continua independente.** O `index.html` da escala não depende da plataforma; a integração é por importação do backup JSON (`/api/integracoes/escala5x2/importar`). As chaves `mundial_escalas_v2` e `escala_rotativa_dados_local_2_8` nunca são tocadas.
- **Regras puras separadas de E/S.** Arquivos `*_regras.js` não acessam o banco e têm testes unitários; os módulos com banco orquestram.

## Estrutura

```
plataforma/
  servidor.js              inicia HTTP + agendador (60 s): libera provas, gera alertas 1×/dia, processa fila
  src/
    db.js                  abrir/migrar (SQLite WAL), transacao (BEGIN IMMEDIATE; reentrante com SAVEPOINT desde a 0.6), config, backup (VACUUM INTO)
    http.js                roteador, cabeçalhos de segurança (CSP), cookies, JSON, estáticos, erros
    auth.js                scrypt, sessões, CSRF, bloqueio, papéis e escopo, auditoria
    rotas.js               ~90 endpoints REST (/api/...)
    migracoes/001..004     esquema versionado (triggers de imutabilidade)
    modulos/               cadastro, ferias(+_regras), competencias_regras, academia, provas_regras,
                           avaliacao, aprendizagem_regras, carreira_regras, certificados, alertas,
                           comunicacao, integracoes, equipes,
                           escala_integracao (leitura do backup JSON da escala), horarios (almoço com precedência),
                           disponibilidade (estados e impacto na cobertura), agenda (visões, atividades, lembretes),
                           parametros_agenda (regras puras e parâmetros provisórios),
                           escala_sincronizacao (pasta monitorada, pendências, situação, DSR), academia_estrutura (hierarquia,
                           versões, aprovação, modelos, importação, Minha Academia), arquivos (PNG/JPEG/WebP/PDF privados),
                           movimento (ponto de integração futura com o ERP; inativo)
    util/                  datas, qr (QR próprio, verificado com OpenCV), pdf (gerador próprio; imagens PNG/JPEG para logo e assinaturas), planilhas (CSV/XLSX)
  conteudo/                competências, método, checklist, estilos, 100 questões (RASCUNHO)
  seed/base.js             estrutura inicial (empresa, lojas, funções, competências, feriados nacionais, conteúdo)
  seed/demo.js             16 funcionários fictícios + usuários de demonstração
  publico/                 index.html + app.js (painel), agenda.js (Agenda com grade horária, Integrações › Escala, Identidade do certificado), academia.js (Academia Mundial, Minha Academia), avaliacao.html/js (quiosque), validar.html/js, estilo.css
  testes/                  node --test (unitários + integração HTTP)
```

## Papéis e escopo

| Papel | Vê | Pode |
|---|---|---|
| `admin` | tudo | aprovar conteúdo/questões, emitir/cancelar certificados, usuários, importações, decisões de carreira, backup |
| `gerente` | só o próprio estabelecimento | cadastro, férias, provas, códigos de quiosque, alertas, times (com aprovação), relatórios de equipe |
| `avaliador` | só o próprio estabelecimento (campos mínimos) | avaliação prática/observada e níveis de competência |
| `funcionario` | só os próprios dados | passaporte, plano, agenda, certificados, pedido de revisão |
| sessão de **quiosque** | só a própria avaliação | autoavaliação, prova, estilos; expira em 2 h e encerra por inatividade (10 min) |

## Fluxo da avaliação

1. Gerente gera prova (`POST /api/provas`) — só questões **aprovadas**; alternativas embaralhadas por prova.
2. Gerente gera código de 8 dígitos (30 min, uso único, 5 tentativas).
3. Funcionário entra em `/avaliacao` com código + senha própria → sessão de quiosque.
4. Autoavaliação → prova (itens sem gabarito/justificativa) → respostas salvas a cada clique (retomável).
5. Finalização idempotente → correção → plano adaptativo → agendamentos dentro da jornada → notificações na fila.
6. Nota fica imutável no banco (trigger); itens abertos vão para correção humana.

## Agendador

`servidor.js` roda a cada 60 s: `disponibilizarProvas` (provas agendadas cuja data chegou; cancela se alguma questão deixou de ser aprovada), `alertas.gerar` uma vez por dia e `comunicacao.processarFila` com o adaptador configurado (padrão: simulador). Desde a BETA 0.5, a rotina diária também chama `agenda.rotinaDiaria` (lembretes de atividades pendentes e de planos de estudo, com chave única contra duplicidade).

## Integração com a escala (BETA 0.5)

Somente leitura. O administrador envia o backup JSON da escala (Integrações › Escala) → `analisar` (prévia: vínculos por `id_escala_5x2`, sugestões por nome, duplicidades, divergências, não vinculados) → `aplicar` (confirma vínculos e grava `escala_dias` do período, registrando a importação em `escala_importacoes`). Nunca cria funcionários nem escreve na escala. Migração `008_integracao_agenda.sql`.

**BETA 0.6** (migração `009_academia_estrutura_dsr.sql`): `escala_dias.descanso` e `escala_descansos` (classificação DSR imutável); `escala_sincronizacoes` (pendente/aplicada/descartada/substituida, com hash, versão, período e resumo; o conteúdo é apagado após a decisão). `servidor.js --pasta-escala <pasta>` (ou `MUNDIAL_PASTA_ESCALA`) faz o agendador conferir a pasta a cada `intervaloMin` (15); o mapeamento arquivo → loja fica em config `escala_sinc`. Academia: `acad_escolas`, `acad_nos` (nível, pai, status, versão, origem), `acad_no_versoes` (imutável), `acad_materiais` (vínculo com `conteudos`/`questoes`), `acad_progresso`, `acad_arquivos` (arquivos em `dados/arquivos/`, nome aleatório, tipo conferido pelo conteúdo, servidos com `nosniff` e CSP `sandbox`). `garantirEstrutura` é idempotente (flags `acad_modelos_v1` e `acad_migracao_v1`).

## Metodologia de Autoconhecimento (BETA 0.7)

Migração `010_autoconhecimento.sql`:
- `auto_instrumentos`: versionado; os itens ficam imutáveis depois de aprovado.
- `auto_avaliacoes`: inicial e reautoavaliações; imutável depois de enviada.
- `auto_reflexoes`: imutável.
- `auto_feedbacks`: imutável, exceto a ciência do funcionário, registrada uma vez.

Regras puras em `autoconhecimento_regras.js`; fluxos em `autoconhecimento.js`. Pontos de integração:
- `avaliacao.iniciarProva` chama `exigirParaProva` (trava só com instrumento aprovado);
- `estadoQuiosque` entrega o questionário novo;
- `POST /api/avaliacoes-observadas` grava `competencia_id` em cada item do checklist.

Setup idempotente em `servidor.js`: `garantirInstrumento` e `garantirUnidade` (flag `acad_autoconhecimento_v1`). Na demonstração, `prepararAutoconhecimentoDemo` (flag `auto_demo_v1`).

Rotas:
- funcionário: `/api/meu/espelho`, `/api/meu/autoavaliacao`, `/api/meu/reflexoes` e `/api/meu/feedbacks/:id/ciencia`;
- gestão: `/api/desenvolvimento/painel`, `/api/funcionarios/:id/espelho` (e `/feedback/previa`, `/feedbacks`);
- administração: `/api/autoconhecimento/parametros` (PUT) e `/instrumentos/:id/aprovar`;
- quiosque: `/api/quiosque/autoconhecimento`.

Interface em `publico/espelho.js` (telas `espelho` e `desenvolvimento`).

## BETA 0.8

- `src/modulos/backup.js`: backup integral cifrado (`.mbk`) e restauração com preparação, troca atômica e reversão. Rotas `/api/sistema/backup*`; tela `#sistema/backup`. O contexto do servidor troca a conexão do banco depois de restaurar; durante a troca, toda requisição recebe 503 (manutenção).
- `src/db.js`: `abrir(arquivo, { antesDeMigrar })` faz backup antes de migrações pendentes.
- `src/modulos/implantacao.js`: token de implantação, assistente, etapas e ativação. Marca de ambiente `ambiente_base` (demonstração × produção).
- `src/modulos/matriz_pedagogica.js` + migração `011`: regras da matriz, usadas por `academia_estrutura.experiencia()`. Tela `academia_matriz`.
- `src/modulos/conteudo_preliminar.js` + `conteudo/curso_atendimento.js`: curso de atendimento, identidade da cultura e estrutura das sete escolas (rascunho, uma vez).
- `src/modulos/horarios.js`: jornada padrão (`jornada_padrao`) e `resolverJornada` (escala > cadastro > padrão).
- `ferramentas/auditar_questoes.js` (plataforma) e `ferramentas/carga.js` (raiz).

## Hospedagem (decisão pendente)

Hoje roda em um computador da loja (`127.0.0.1`). Para os tablets da rede local: `--host 0.0.0.0` com HTTPS nativo (`MUNDIAL_TLS_CERT`/`MUNDIAL_TLS_CHAVE`) ou proxy com `HTTPS=1`. Roteiro em `INSTALACAO.md`; pendências em `PENDENCIAS.md`.
