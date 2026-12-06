# ESPECIFICAÇÃO MESTRE — Projeto Mundial

Gestão de Pessoas, Academia e Inteligência Operacional para a Óticas Mundial (Cornélio Procópio/PR, 2 lojas).

## Objetivo

Uma plataforma modular, privada e de baixo custo que:
1. mantém a **Escala 5×2** (já em uso) como aplicação independente;
2. centraliza **cadastro de pessoas, férias/ausências e competências**;
3. oferece uma **Academia** com conteúdo aprovado, avaliações no tablet da loja e planos de desenvolvimento adaptativos;
4. dá à gerência **inteligência operacional** (matriz de competências, cobertura no almoço, dependência de especialista, sugestão de times e de nível de carreira) — sempre como **apoio à decisão humana**;
5. emite **certificados internos** verificáveis;
6. centraliza **alertas** e prepara a comunicação (WhatsApp) sem envio real nesta etapa.

## Módulos

| Módulo | Onde |
|---|---|
| Escala 5×2 | `index.html` (arquivo único, GitHub Pages) |
| Cadastro central, estrutura, usuários | `plataforma/src/modulos/cadastro.js`, `rotas.js` |
| Férias e ausências (CLT) | `ferias_regras.js`, `ferias.js` |
| Competências | `competencias_regras.js` |
| Academia (biblioteca, questões, método) | `academia.js`, `conteudo/` |
| Avaliações (quiosque, provas, correção) | `provas_regras.js`, `avaliacao.js`, `publico/avaliacao.*` |
| Aprendizagem adaptativa | `aprendizagem_regras.js` |
| Carreira | `carreira_regras.js` |
| Equipes (times do almoço) | `equipes.js` |
| Certificados | `certificados.js`, `util/pdf.js`, `util/qr.js`, `publico/validar.*` |
| Alertas e comunicação | `alertas.js`, `comunicacao.js` |
| Integrações | `integracoes.js`, `util/planilhas.js` |
| Seletor global de estabelecimento (consolidado / por loja) | `rotas.js` (`lojaSel`, `filtro`), `publico/app.js` (`seletorLoja`, `blocoLoja`) |
| Histórico funcional e evolução temporal (lotação, fechamentos mensais, gráficos, Marco Zero) | `historico.js`, `evolution.js` (`fecharMes`, `historico`, `marcoZero`), `publico/historico.js` |
| Metodologia de Autoconhecimento (Meu Espelho Profissional, ICP, IAP, feedback, reflexões, reautoavaliação, painel de desenvolvimento) | `autoconhecimento_regras.js`, `autoconhecimento.js`, `publico/espelho.js`, `conteudo/autoconhecimento.js` — metodologia em `METODOLOGIA_AUTOCONHECIMENTO.md` |
| Mundial Evolution (IEM, pontos, níveis, medalhas, missões, Missão Mundial, temporadas, liderança, painel coletivo) | `evolution_regras.js`, `evolution.js`, `publico/evolution.js` — metodologia em `GAMIFICACAO.md` |

Identidade: **Mundial Gestão** (organização e eficiência) • **Mundial Academia** (conhecimento e desenvolvimento) • **Mundial Intelligence** (análise gerencial) • **Mundial Evolution** (motivação, conquistas e evolução coletiva) — um cadastro e uma infraestrutura.

## BETA 0.4 — aprimoramento visual, funcional, gerencial e motivacional

Nomenclatura Equipe; painel na ordem cabeçalho → seletor → Missão Mundial → indicadores prioritários (clicáveis, abrem a tela filtrada) → lojas lado a lado → Evolution → alertas críticos → agenda, com indicadores secundários e institucionais (banco de questões) em áreas expansíveis; menu com ícones, categorias e barra recolhíveis (preferências no navegador), volta ao topo ao trocar de módulo; férias Tabela/Cartões/Automático; linha do tempo com certificações e treinamentos; Evolution com insígnias de nível, medalhas e troféus vetoriais, próxima conquista e celebrações discretas (respeita redução de movimento); Missão Mundial com **A = objetivos cumpridos** e **B = avanço em direção às metas** sempre separados, progresso por loja, quanto falta, critério de desbloqueio e Troféu da União; mapa da matriz de competências; comparativo Equipe A × B; Central de treinamentos; passaporte com trajetória e trilhas; comparativo de liderança por pessoa; painel coletivo em tela cheia; certificado com selo e lema discreto (assinaturas continuam como espaço reservado). Lema aparece no painel, Academia, Evolution, passaporte, certificado e painel coletivo.

## BETA 0.5 — integração operacional e agenda inteligente

Integração somente leitura com a escala (backup JSON, vínculo seguro, divergências, data/origem da última atualização); horários de almoço configuráveis (loja, Equipe A/B, dia, funcionário, vigência, calendário especial; escala prevalece); Agenda Inteligente Mundial (diária/semanal/mensal; por loja, funcionário, responsável e tipo; cores das lojas com texto); atividades de mentoria, avaliação, reavaliação, feedback e integração; disponibilidade efetiva (confirmada/prevista/insuficiente/conflito/revisão) sem confirmação automática quando faltam dados; impacto na cobertura com aprovação gerencial justificada; formatos e durações sugeridos com exceção justificada; reavaliação adaptativa; cobertura/concentração com 5 estados; coletivos por proporção e criticidade; combinação de necessidades; lembretes simulados configuráveis; identidade do certificado (logo, 3 signatários, assinaturas, modelo e impressão) apenas na base local. Parâmetros provisórios em `PENDENCIAS.md` 24–33.

## BETA 0.6 — estabilização, integração e preparação pedagógica

DSR × segundo dia de folga com classificação humana justificada ("folga não identificada" quando a fonte não distingue); sincronização semiautomática somente leitura da escala (pasta monitorada ou envio, versão, atualização na fonte, período, alterações, divergências, aplicar/descartar com confirmação); grade horária semanal da agenda com detalhe completo e situação atual; ponto de integração futura com o movimento comercial; hierarquia da Academia (9 escolas) com modelos editáveis, migração dos materiais existentes em rascunho, editor com 14 tipos e arquivos privados, versões, revisão e aprovação; importação estruturada; Minha Academia por função integrada ao passaporte; correção da rolagem lateral intermitente; roteiro de homologação. Pendências em `PENDENCIAS.md` 34–41.

## BETA 0.7 — Metodologia Mundial de Autoconhecimento e Desenvolvimento Profissional

Autoavaliação inicial (antes do Marco Zero, imutável, comportamentos observáveis, 3 dimensões, "sem oportunidade" ≠ zero); avaliações independentes; ICP 0–100 com pesos configuráveis e estados parcial/inconclusivo/não avaliado; IAP descritivo com diferenças absolutas; faixas configuráveis; Meu Espelho Profissional (barras, anéis, radar, histórico, destaques, filtros) integrado à Minha Academia e ao Passaporte; feedback educativo determinístico em 8 partes; reflexões curtas; reautoavaliação antes das reavaliações; planos adaptativos; painel gerencial sem ranking; medalha AUTOCONHECIMENTO — CONHECER-SE PARA EVOLUIR (fora do IEM); unidade pedagógica preliminar em rascunho. Matriz em `MATRIZ_RASTREABILIDADE.md`; decisões em `DECISOES_TECNICAS.md`.

## Restrições permanentes

- Português em tudo; termo **"segundo dia de folga"**.
- Não alterar `main` nem publicar sem aprovação explícita do Fabiano; commits só locais nesta etapa.
- Não mudar as chaves `mundial_escalas_v2` e `escala_rotativa_dados_local_2_8`.
- Início das 42 h em **16/12/2026** não muda.
- Nada inventado: história, valores, nomes completos, assinaturas, endpoints ou dados de funcionários.
- Repositório público sem dados pessoais, credenciais, assinaturas ou gabaritos confidenciais; BETA só com dados fictícios.
- Sem serviços pagos, APIs de IA, envio real de mensagens ou mudanças administrativas no Windows sem autorização.
- Avaliação só de comportamento observável; sem diagnóstico psicológico; sem ranking público; sem notas individuais em relatórios de equipe; sem decisão trabalhista exclusivamente automatizada.

**BETA 0.8 (comando mestre consolidado):**
- jornada padrão provisória (08h–18h, 96 min, a partir de 16/12/2026);
- matriz pedagógica editável;
- curso "Excelência no Atendimento Presencial — O Padrão Mundial de Atender" e as estruturas das sete escolas, em rascunho;
- auditoria do banco de questões;
- backup integral cifrado e restauração validada;
- assistente de implantação e separação entre demonstração e produção;
- auditoria de segurança automatizada;
- fluxos ponta a ponta;
- HTTPS nativo opcional, teste de carga e roteiro de instalação (`INSTALACAO.md`).

Detalhes: `REGRAS_DE_NEGOCIO.md`, `INSTALACAO.md`, `ARQUITETURA.md`, `SEGURANCA_LGPD.md`, `TESTES.md`, `PENDENCIAS.md`, `ROADMAP.md`, `STATUS.md`.
