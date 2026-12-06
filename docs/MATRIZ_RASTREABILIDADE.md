# MATRIZ DE RASTREABILIDADE — Plataforma Mundial

Atualizada em 06/12/2026 (BETA 0.8). Serve de fila de trabalho: só conta como concluído o que tem fluxo completo, persistência e teste automatizado.

**Legenda**
- ✅ implementado e testado
- 🟡 implementado parcialmente
- 🧪 implementado, mas com pouco teste
- ⛔ não implementado
- 🏛️ depende de decisão administrativa
- 🔌 depende de fornecedor externo
- 📱 depende de equipamento físico

**Siglas das baterias de teste:** N = Node (`plataforma/testes/`); E = navegador (`testes/plataforma_e2e.py`); U = auditoria de UX (`testes/plataforma_ux.py`).

## Fundamentos e segurança

| Requisito | Situação | Evidência | Observação |
|---|---|---|---|
| Escala 5×2 independente; chaves de armazenamento intocadas | ✅ | `beta_check.py`, e2e da escala | 2.36 em BETA; `main` = 2.34 |
| Servidor local sem dependências, banco SQLite privado, migrações versionadas | ✅ | N (todas) | `dados/` fora do Git |
| Autenticação (scrypt, sessões, CSRF, bloqueio) e papéis com escopo por loja | ✅ | N `integracao` | |
| Seletor global de loja validado no servidor | ✅ | N `evolution_integracao`, E | |
| Auditoria imutável | ✅ | N `integracao` | Inclui consultas ao espelho (0.7) |
| Backup integral cifrado (banco, materiais, configurações), manifesto com hashes, chave separada, retenção, diário, antes de migrar e antes de restaurar | ✅ | N `backup` (8), E | Formato `.mbk`, AES-256-GCM |
| Restauração validada, isolada (teste) e com reversão automática | ✅ | N `backup` (falhas simuladas em preparo, troca e reabertura), E | Tela Backup e restauração; confirmação RESTAURAR |
| HTTPS na rede local (tablets) | ✅ 🏛️ | Teste manual local (autoassinado): 200, HSTS, cookie `Secure`, HTTP recusado | Certificado/domínio reais pendentes |
| Separação demonstração × produção | ✅ | N (base sem demo não aprova nada) | Aprovações da demo marcadas "Demonstração" |

## Mundial Gestão

| Requisito | Situação | Evidência | Observação |
|---|---|---|---|
| Cadastro central, funções, lojas, histórico funcional | ✅ | N `evolution_historico`, E | |
| Férias e ausências (CLT arts. 130–145) | ✅ | N `ferias_regras` | Semana parcial: 🏛️ (PENDENCIAS 1) |
| Feriados municipais e estaduais | 🏛️ | — | Só os nacionais carregados |
| Equipes de almoço (Equipe A/B) e sugestão | ✅ | N `beta04`, E | |
| Integração com a escala: importação manual (somente leitura) | ✅ | N `beta05` | |
| Sincronização semiautomática por pasta, com confirmação | ✅ | N `beta06` | Pasta real: 🏛️ |
| DSR × segundo dia de folga (classificação humana) | ✅ | N `beta06` | Regra da empresa: 🏛️ |
| Exportar férias e ausências para a escala | ⛔ | — | Roadmap |
| Horários de almoço configuráveis (provisórios) | ✅ | N `beta05` | Horários reais: 🏛️ |
| Agenda (diária/semanal/mensal/grade), disponibilidade e impacto | ✅ | N `beta05`, `beta06`; E | |
| Movimento comercial na agenda | 🔌 | N `beta06` (stub) | Aguarda documentação do ERP |
| Controle de ponto (importação de arquivo) | ✅ | N `integracao` | API Easydots: 🔌 |

## Mundial Academia

| Requisito | Situação | Evidência | Observação |
|---|---|---|---|
| Hierarquia de Escola a Certificação (9 escolas) | ✅ | N `beta06`, E | |
| Editor: 14 tipos, arquivos privados, versões, aprovação só do admin | ✅ | N `beta06`, E | |
| Importação estruturada (JSON) | ✅ | N `beta06`, E | |
| Minha Academia filtrada pela função | ✅ | N `beta06`, E | |
| Quiosque de avaliação (código de 8 dígitos, sem gabarito) | ✅ | N `integracao`, E | |
| Provas, correção, revisão humana, plano e reavaliação | ✅ | N `integracao`, `beta04` | |
| Conteúdo pedagógico real das 9 escolas | 🏛️ | — | Só estrutura, modelos e a unidade preliminar |
| Unidade "Autoconhecimento e desenvolvimento contínuo" (preliminar) | ✅ | N (`garantirUnidade` no setup) | Rascunho, sujeito a aprovação |
| Certificados (numeração atômica, PDF, QR, validação pública) | ✅ | N `integracao` | Impressão física: 📱 |
| Identidade do certificado (só na base local) | ✅ | N `beta05` | Logo e assinaturas reais: 🏛️ |

## Metodologia de Autoconhecimento (complemento obrigatório)

| Requisito | Situação | Evidência (N `autoconhecimento.test.js`, salvo indicação) |
|---|---|---|
| §2 Autoavaliação antes da jornada; perguntas observáveis; 6 opções; 3 dimensões | ✅ | "autoavaliação inicial antes do Marco Zero", "equivalência" |
| §2 "Sem oportunidade" não vira zero | ✅ | "equivalência", cenários |
| §2 Registro versionado, imutável, sem alteração retroativa | ✅ | triggers + teste; HTTP 409 |
| §2 Competências não aplicáveis excluídas | ✅ | "competências não aplicáveis" |
| §3 Independência (liderança sem ver a autoavaliação antes da sua observação) | ✅ | "independência" |
| §4 ICP 30/35/20/15; parcial, inconclusivo, não avaliado; pesos configuráveis | ✅ | "ICP", "pesos configuráveis" |
| §4 Autoavaliação não altera o ICP | ✅ | "independência" (ICP idêntico) |
| §5 IAP com diferenças absolutas; cobertura; conclusivo com ≥ 3 | ✅ | "IAP" |
| §6 Faixas configuráveis por competência; direção | ✅ | "interpretação" |
| §7 Meu Espelho Profissional (barras, anéis, radar, histórico, destaques, filtros) | ✅ 🧪 | E (destaques, medalha, reflexão); filtro por curso e período com pouco teste |
| §8 Feedback determinístico em 8 partes, editável, imutável, ciência | ✅ | "feedback educativo", E (8 partes) |
| §9 Reflexões curtas em 7 momentos | ✅ | "reflexões", E |
| §10 Reautoavaliação antes da reavaliação; resultado retido; inicial preservada | ✅ | "reautoavaliação" |
| §11 Gráfico histórico sem lacunas inventadas; aviso de metodologia | ✅ | "histórico" |
| §12 Plano adaptativo por direção; mentoria nunca pela nota | ✅ | "planos adaptativos" |
| §13 Painel gerencial sem ranking; grupos pequenos protegidos; filtros | ✅ | "painel gerencial", HTTP, E |
| §14 Medalha (critérios de participação e evolução; fora do IEM) | ✅ | "medalha", cenários |
| §15 Confidencialidade (próprio, liderança da loja, administração) | ✅ | HTTP |
| §15 Acesso de avaliadores "quando necessário" | 🟡 🏛️ | Avaliador sem acesso nesta versão; definir quando liberar |
| §15 Pedido de esclarecimento ou revisão | ✅ | HTTP (`/api/meu/espelho/revisao`) |
| §16 Conteúdo preliminar (10 aulas, 2 estudos de caso, 2 exercícios) | ✅ 🏛️ | Rascunho; aprovação pedagógica pendente |
| §17 Cenários demonstrativos (alinhada, acima, abaixo, elevado, misto) | ✅ | "cenários demonstrativos" |
| Quiosque com o novo instrumento | ✅ | N `integracao` (quiosque), E |

## Mundial Intelligence e Evolution

| Requisito | Situação | Evidência | Observação |
|---|---|---|---|
| Matriz de competências (não avaliado ≠ zero; deficiência essencial não compensada) | ✅ | N, E | |
| Painel de liderança, relatórios e exportações filtradas | ✅ | N `evolution_integracao` | |
| IEM normalizado, elegibilidade, Marco Zero, temporadas, fechamento mensal | ✅ | N `evolution_*` | Parâmetros provisórios: 🏛️ |
| Missão Mundial A × B, medalhas, níveis, painel coletivo sem nomes | ✅ | N, E | |
| Painel coletivo em quiosque dedicado para monitores | ⛔ | — | Roadmap (tela cheia já existe) |
| Medalhas de especialista por segmento | 🏛️ | — | Competências técnicas inativas até validação |

## Comunicação e integrações

| Requisito | Situação | Observação |
|---|---|---|
| Central de alertas e fila com simulador | ✅ | N `integracao` |
| WhatsApp real | 🔌 🏛️ | API oficial, credenciais e autorização |
| Easydots e ERP Five (APIs) | 🔌 | Só importação por arquivo |

## Interface e aparelhos

| Requisito | Situação | Observação |
|---|---|---|
| Responsivo de 320 a 1920 px, alvos de 44 px, contraste AA, sem rolagem lateral (inclusive no instante da inserção) | ✅ | U: 633 verificações em 12 aparelhos, 0 problemas |
| iPhone/iPad com Safari, Galaxy Tab A9/A9+ físicos | 📱 | `ROTEIRO_HOMOLOGACAO.md` |
| Leitores de tela | 🧪 | Rótulos ARIA presentes; sem teste com leitor real |

## BETA 0.8 — comando mestre consolidado (§7–§43)

| Seção | Requisito | Situação | Evidência |
|---|---|---|---|
| §7 | Jornada padrão 08h–18h, 96 min, A 11h–12h36, B 12h36–14h12, 42 h, a partir de 16/12/2026, configurável, sem retroatividade, barras derivadas dos dados | ✅ 🏛️ | N `beta08` (3), E |
| §8–11 | Auditorias da escala, do cadastro, do histórico e das férias | ✅ 🏛️ | RC1: N `auditoria_a1` (7) e `revisao_independente` (#2, #8, #9, #22, #31); validação trabalhista das regras de férias continua 🏛️ |
| §12 | Matriz pedagógica editável (escola/trilha/curso × função/loja/pessoa, vigência, justificativa, 4 aplicações; segmento inexistente nunca obrigatório) | ✅ 🏛️ | N `matriz_pedagogica` (5), E, U |
| §13 | Hierarquia da Academia | ✅ | N `beta06`, E |
| §14 | Curso "Excelência no Atendimento Presencial — O Padrão Mundial de Atender" em rascunho; auditoria do banco de questões | ✅ 🏛️ | N `matriz_pedagogica`, `questoes_auditoria` (3) |
| §15 | Cultura com fatos confirmados; lema separado da missão formal | ✅ 🏛️ | N `matriz_pedagogica` (marcador preenchido) |
| §16 | Sete escolas estruturadas com marcadores | ✅ 🏛️ | N `matriz_pedagogica` |
| §17–28 | Marco Zero, provas, Minha Academia, planos, treinamentos, agenda, competências, equipes, carreira, níveis, IEM, Missão Mundial | ✅ 🏛️ | Baterias das BETAs 0.2–0.7 |
| §29–32 | Certificados, notificações (simulador), adaptadores Easydots/Five, painel e relatórios | ✅ 🔌 | N `integracao`, `evolution_*` |
| §33–34 | Backup integral e restauração validada | ✅ | N `backup`, E |
| §35 | Auditoria de segurança/LGPD (rotas por perfil, IDOR, CSRF, sessão, travessia, XSS, segredos) | ✅ | N `seguranca` |
| §36 | Infraestrutura, carga e HTTPS | ✅ 🏛️ | `INSTALACAO.md`, `ferramentas/carga.js` |
| §37 | Assistente de implantação, separação demonstração × produção | ✅ | N `beta08` (3) |
| §38 | UX | ✅ | U |
| §39 | Fluxos integrados 1–9 | ✅ | N `fluxos` (1, 3, 4) e baterias anteriores (2, 5–9) |
| §41 | Revisão final independente | ✅ | RC1: cinco rodadas por agente separado; achados classificados e corrigidos (`RELATORIO_AUDITORIA.md` §4); N `revisao_independente` |
| §42 | Navegadores | ✅ 📱 | RC1: fluxo completo (E, 203 verificações) e UX (681/0) em Chromium 159, Chrome 158, Edge 158, Firefox 159 e WebKit 27.2 (`testes/plataforma_navegadores.py`). WebKit ≠ Safari; aparelhos físicos pendentes |
| §43 | Central de homologação (iniciadores, reset exclusivo da demonstração, credenciais só na demonstração) | ✅ | N `beta08`, `lancadores` (6); `iniciar_plataforma.bat`, `resetar_demonstracao.bat`, `iniciar_producao.bat` |

## Ciclo RC1 — comando de conclusão (§1–§15)

| Seção | Requisito | Situação | Evidência |
|---|---|---|---|
| §1 | Auditoria A1 (escala, cadastro, histórico, férias) | ✅ 🏛️ | N `auditoria_a1` (7); interpretação trabalhista não inventada (PENDÊNCIAS 1, 28, 48, 58) |
| §2 | A2: Chromium, Chrome, Edge, Firefox e WebKit com fluxos completos e versões registradas | ✅ 📱 | `testes/plataforma_navegadores.py` → `testes/capturas/navegadores.json`; 203/203 em cada um |
| §3 | A3: revisão independente, classificação, correção e nova revisão | ✅ | `RELATORIO_AUDITORIA.md` §4; N `revisao_independente` |
| §4 | Banco de questões reescrito, auditado e versionado | ✅ 🏛️ | 123 questões; `auditar_questoes.js`: 0 erros, 0 alertas; versão anterior preservada; aprovação pedagógica pendente |
| §5 | Geração de provas com controle de exposição | ✅ | N `questoes_auditoria` (repetição e exposição) |
| §6 | Marco Zero e autoconhecimento preservados; IAP fora de classificação, remuneração, promoção e disciplina | ✅ | N `autoconhecimento` (independência, painel sem ranking) |
| §7 | Procedimento da chave de backup; chave errada, backup corrompido, restauração interrompida e reversão | ✅ 🏛️ | N `backup`; `ferramentas/chave_backup.js`; `INSTALACAO.md` §7.1; guarda física 🏛️ |
| §8 | Windows Server 2016 com fontes oficiais | 🟡 🏛️ | `INSTALACAO.md` §11: sem compatibilidade declarada; recomendação de não usar em produção |
| §9 | Lançadores: porta ocupada, base danificada/incompatível, separação de ambientes, reset com evidências | ✅ | N `lancadores` (6), `beta08` |
| §10 | Concorrência com operações de escrita | ✅ | N `carga_escrita`; `ferramentas/carga_escrita.js` (paralelismo 20 e 60, integridade ok) |
| §11 | Parâmetros provisórios só para desenvolvimento | ✅ 🏛️ | Marcados como provisórios na interface; PENDÊNCIAS 17–33, 48 |
| §12 | Roteiro único de homologação A–G | ✅ | `ROTEIRO_HOMOLOGACAO.md` |
| §13 | Revisão da matriz | ✅ | Este documento |
| §14 | Bateria completa | ✅ | `RELATORIO_AUDITORIA.md` §2 |
