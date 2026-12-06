# PENDÊNCIAS CONSOLIDADAS — Plataforma Mundial 1.0 RC1

Esta lista organiza as pendências para a homologação. Os números entre parênteses são os itens de [PENDENCIAS.md](PENDENCIAS.md), que continua sendo a lista completa. Os blocos D1–D12 são os de [DECISOES_ADMINISTRATIVAS_RC1.md](DECISOES_ADMINISTRATIVAS_RC1.md). Decisões parecidas foram agrupadas para serem respondidas de uma vez.

**Prioridades:**
- **Impeditiva:** sem ela não há produção.
- **Alta:** necessária para o uso real do módulo.
- **Média:** calibração ou ajuste.
- **Baixa:** melhoria ou conferência.

**Responsáveis:**
- **ADM:** Fabiano e a administração.
- **CONT:** escritório contábil ou jurídico (CCT).
- **PED:** equipe pedagógica.
- **TI:** infraestrutura.
- **TEC:** equipe técnica (Claude). Só age depois de aprovação.

## 1. Impeditivas da produção

| # | Grupo | Itens | Responsável | Bloco |
|---|---|---|---|---|
| I1 | **Servidor definitivo e HTTPS**: escolher a alternativa, o certificado e a rede ou VPN; ver [INFRAESTRUTURA_COMPARATIVO_RC1.md](INFRAESTRUTURA_COMPARATIVO_RC1.md) | (7), (52), (53), (63) | ADM + TI | D10 |
| I2 | **Guarda da chave do backup e cópia externa**: definir o responsável, o local separado e quem recebe os alertas | (54), (56) | ADM + TI | D10 |
| I3 | **Aprovação humana do conteúdo pedagógico**: 123 questões, Manual, escolas, autoconhecimento e instrumento de autoavaliação. Pacote em `REVISAO_PEDAGOGICA_MUNDIAL_RC1.zip` | (6), (35), (36), (42), (45), (50), (51) | PED → aprovação ADM | D5, D6 |
| I4 | **Regras trabalhistas**: jornada padrão, semana parcial de férias, DSR × segundo dia de folga e DSR das férias | (1), (28), (48), (58) | CONT | D1, D2 |
| I5 | **Dados reais**: relatório de férias, migração dos funcionários, composição das Equipes e admissões, sempre na base real e nunca no repositório | (8), (12), (13) | ADM | D12 |
| I6 | **Homologação pelo roteiro A–G**: inclui os aparelhos reais (iPhone/iPad e Samsung A9) e a impressão física | (14), (15), (64) | ADM | — |

## 2. Alta prioridade

| # | Grupo | Itens | Responsável | Bloco |
|---|---|---|---|---|
| A1 | **Calendário**: feriados municipais e estaduais, feriados locais e períodos comerciais críticos | (2), (3), (29), (55) | ADM | D3 |
| A2 | **Identidade institucional**: missão, visão, valores, logo, signatários e assinaturas. Só na base local | (4), (5), (21), (24) | ADM | D4 |
| A3 | **Matriz de obrigatoriedade e aplicabilidade por função**: inclui o mapeamento dos módulos para as escolas | (34), (38), (49) | PED + ADM | D5 |
| A4 | **Integração com a escala**: pasta e arquivo de cada loja, rotina de exportação e horários de almoço reais | (26), (27), (41) | ADM | D8 |
| A5 | **Usuários sem loja** cadastrados antes da RC1: vincular na implantação | (66) | ADM | — |
| A6 | **Privacidade do repositório**: primeiros nomes no histórico publicado. Reescrever o histórico depende de decisão | (16) | ADM | D12 |

## 3. Média prioridade (calibração, de preferência depois do Marco Zero)

| # | Grupo | Itens | Responsável | Bloco |
|---|---|---|---|---|
| M1 | **Metodologia do Evolution**: IEM, elegibilidade, Marco Zero, transferências, fechamento mensal e comparação por função | (17)–(20), (22), (23) | ADM (+ CONT na regra de desligamento) | D7 |
| M2 | **ICP/IAP e autoconhecimento**: pesos, faixas, grupo mínimo, medalha e acesso dos avaliadores ao espelho | (43), (44), (46) | ADM + PED | D6 |
| M3 | **Agenda**: critérios de cobertura, quem confirma e mentoria entre lojas | (30), (31), (33) | ADM | D8 |
| M4 | **Provas**: tempo máximo e se "marcar como estudada" deve exigir confirmação | (37), (60) | PED + ADM | D9 |
| M5 | **Materiais**: formatos e o limite de 5 MB | (39) | PED | D5 |
| M6 | **Correções de férias**: admissão com férias registradas e importação com deslocamento acima de meio ano | (65), (67) | CONT + ADM | D2 |

## 4. Baixa prioridade (conferência ou limitação aceita)

| # | Grupo | Itens | Responsável | Bloco |
|---|---|---|---|---|
| B1 | **Integrações externas**: Easydots, ERP Five, WhatsApp e movimento comercial. Dependem de documentação e autorização; até lá, só o simulador | (9), (10), (11), (32), (40) | ADM | D11 |
| B2 | **Limitações técnicas conhecidas**: restauração (503), `.xlsx` de origem conhecida, scrypt síncrono e funcionamento sem proxy | (57), (59), (61), (62) | TEC (só se aprovado) | D10 |

## 5. O que fica parado até a homologação

Nenhuma alteração funcional será feita antes da homologação e da aprovação dos conteúdos. As respostas a estes grupos voltam como pedidos formais. Cada regra de negócio é confirmada antes de mudar o código.
