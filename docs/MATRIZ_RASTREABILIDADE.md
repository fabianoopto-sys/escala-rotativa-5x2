# MATRIZ DE RASTREABILIDADE — Plataforma Mundial

Atualizada em 06/12/2026 (BETA 0.7). Serve de fila de trabalho: só conta como concluído o que tem fluxo completo, persistência e teste automatizado.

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
| Backup | ✅ | N `integracao` | `VACUUM INTO` |
| Restauração de backup | 🟡 | roteiro 4.2 | Manual (copiar o arquivo); sem botão |
| HTTPS na rede local (tablets) | ⛔ 🏛️ | — | Depende de onde a base real vai rodar |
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
