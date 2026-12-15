# Passagem de coordenação — Escala Rotativa 5×2 — 15/12/2026

A partir de 15/12/2026, a **coordenação** do projeto Escala fica com o **Muse** (assistente pessoal do Fabiano).
O **Claude Code** continua como **executor local** no VS Code: implementa, testa e gera o BETA **somente a partir de especificação aprovada**.
**Merge, push para `main` e publicação** só com autorização expressa do Fabiano. `main` = site publicado (GitHub Pages).

---

## 1. Estado atual

| Item | Valor |
|---|---|
| Ramo | `kaizen/escala-2.37` (no GitHub só para auditoria; **sem merge**) |
| Worktree local | `Escala 5x2/wt-kaizen-escala` (separado de `produtividade-dev` e da Academia) |
| Base | `origin/kaizen/especificacao-intervalos-jornada` (`1a7b959` = `main` 2.36 + especificação) |
| Commits sobre a base | `71f0f2f` e `36f550e` (ferramentas de produtividade trazidas do `produtividade-dev`: bateria `--so`, comandos `/testar`, `/entrega-beta`, `/fechar-dia`, `/retorno`; não alteram a Escala nem a Academia); `519d4de` (Escala 2.37); e este relatório |
| Versão da Escala | **2.37** (`<meta name="version">`, `<title>` e selo do cabeçalho) |
| No ar (`main`) | Escala **2.36** |

**Pronto na 2.37** (detalhes no `CHANGELOG.md`):
- **Equipe 1 e Equipe 2** na interface (antes "Time"). O campo `team` (`'1'|'2'|''`) não mudou.
- **Horários preenchidos pelo administrador**, sem nada pré-definido. Ficam em `configs.Local.schedule`:
  - `base[7]` (segunda a domingo) e `periods[]` (`{id,name,start,end,days[7]}`);
  - cada dia tem `in`, `out`, `l1a/l1b`, `l2a/l2b` (almoço das Equipes 1 e 2) e `d1a/d1b`, `d2a/d2b` (jantar).
  - Dentro de um período especial, os dias preenchidos substituem o horário normal e os dias em branco seguem o normal.
  - Botões "Copiar p/ dias abertos" e "Copiar do horário normal".
- **Calculadora de jornada planejada** (aba "Horários e jornada"):
  - dia, semana e mês civil, inclusive semanas que começam ou terminam em outro mês;
  - diferença para a jornada normal (limite semanal da etapa ÷ 5) e excedentes;
  - recalcula antes de salvar;
  - cálculo em minutos inteiros, exibição em HhMM.
- **Alertas** vermelho, amarelo e verde (seção 3), na calculadora e na validação da semana.
- A escala semanal mostra o horário do dia no cabeçalho, e a coluna "Horas" soma os horários reais de cada dia.
- **Cadastro de colaborador e simulador sem horário pré-preenchido.** O intervalo passou a ser obrigatório no cadastro.

**Falta:** a homologação operacional do Fabiano (roteiro em `docs/HOMOLOGACAO_ESCALA_2.37.md`, 9 passos, cerca de 20 min) e a autorização para publicar.

## 2. Testes executados (15/12/2026) e como repetir

| Bateria | Resultado |
|---|---|
| Escala: `e2e_testes.py` | 48/48 |
| Escala: `v236_testes.py` | 29/29 |
| Escala: `v237_testes.py` (novo; casos de aceitação da especificação) | 33/33 |
| Escala: `check_auto`, `check_teams` (inclusive férias), `repro_dez`, `sizes` | aprovados |
| `beta_check.py` (BETA 2.37) | aprovado |
| `v237_homologacao.py` (novo): preservação da 2.36, geração de dez/jan com Natal 09–22, equipes, CSV, impressão, cadastro em branco | 17/17 |
| Plataforma: Node | 235/235 |
| Plataforma: e2e | 220, 0 falhas |
| Plataforma: UX | 693 telas, 0 problemas |

Comandos (na raiz do worktree; ambiente Python em `~/.venvs/mundial-testes`):
```
python -X utf8 testes/rodar_todos.py --so escala     # rápida, só a Escala
python -X utf8 testes/rodar_todos.py                 # completa (antes de entregar)
python -X utf8 testes/v237_testes.py                 # só a 2.37
python -X utf8 testes/v237_homologacao.py            # homologação (fora da bateria padrão)
```

## 3. Decisões e regras aplicadas

**Decisões do Fabiano (15/12/2026):**
- Usar "Equipe 1 e Equipe 2", preservando o campo `team`; a mesma equipe vale para o almoço e o jantar.
- Nenhum horário fixo ou predefinido; tudo é preenchido pelo administrador, por loja, dia da semana e período especial, com cópia entre dias.
- Preservar o que já está cadastrado. O almoço salvo na 2.36 (`teams.lunch`) aparece como ponto de partida e não é sobrescrito.
- Nesta versão, só a jornada **planejada**. O ponto (horas realizadas) fica para depois.
- Acima de 8h24 **não é infração automática**: diferenciar jornada normal, hora extra, compensação autorizada e irregularidade.

**Regras legais configuradas** (já existiam na 2.36 e continuam valendo):
- Limite semanal pela data da semana: 44 h até 15/12/2026; **42 h a partir de 16/12/2026** (transição da EC 141/2026); 40 h a partir de 16/12/2027. A semana que atravessa uma mudança usa o limite mais novo; a semana de 14 a 20/12/2026 já fica com 42 h.
- Jornada normal de referência = limite semanal ÷ 5 (8h24 com 42 h).
- **Pendência jurídica:** a **CCT ainda não está assinada**. Enquanto o acordo/convenção de compensação não for marcado em "Lei 5×2 & conformidade", horas além da jornada normal aparecem em amarelo, com o aviso de pendência. **Não marcar essa opção antes da confirmação do RH/contador.**

**Alertas:**
- **Vermelho** = violação da regra configurada; bloqueia a semana na validação:
  - mais de 10 h no dia (CLT, art. 59);
  - menos de 11 h de descanso entre jornadas (art. 66);
  - 7º dia seguido sem descanso (Lei 605/1949; art. 67);
  - descansos semanais abaixo do exigido (1 na regra anterior; 2 a partir da EC 141/2026).
- **Amarelo** = atenção:
  - excedente diário ou semanal (hora extra ou compensação autorizada; não se abate do mês);
  - intervalo de almoço (mínimo de 1 h acima de 6 h, almoço acima de 2 h, 15 min entre 4 e 6 h);
  - horário não preenchido (não conta como zero);
  - dias sem escala; mais de 5 dias trabalhados na semana.
- **Verde** = verificações configuradas atendidas. **Não é garantia jurídica.**

## 4. Pendências conhecidas

- **Impressão e CSV ainda não mostram os horários de almoço e jantar** (formato igual à 2.36). Paliativo: imprimir a aba "Horários e jornada", que sai na impressão sem os botões.
- **Quem está fora das equipes** (Caixa, Escritório, Ótico etc.) segue o horário do próprio cadastro, **inclusive no Natal**. Para aplicar o horário especial, inclua o cargo nas equipes (o que também aplica a regra do segundo dia de folga por equipe).
- **Itens da 2.38:**
  - vendedores que não podem folgar juntos (pares ou grupos configuráveis);
  - horas realizadas (ponto), com importação futura;
  - horários na exportação e na impressão.

## 5. BETA

```
python -I -X utf8 ferramentas/build_beta.py index.html BETA_Escala_5x2_v2.37.html
```
- O arquivo fica na raiz do worktree (`wt-kaizen-escala/BETA_Escala_5x2_v2.37.html`) e **não é versionado**.
- O BETA usa armazenamento próprio (`escala_5x2_BETA_2_30` e o banco `escala_rotativa_BETA_2_30`) e não toca nos dados reais.
- Testar no Chrome, abrindo o arquivo pela pasta (a prévia do claude.ai bloqueia o armazenamento e o `confirm()`).
- Atalho: comando `/entrega-beta`.

## 6. Riscos e cuidados

- **Chaves de armazenamento intocáveis:** `mundial_escalas_v2` (localStorage) e `escala_rotativa_dados_local_2_8` (IndexedDB). Mudar qualquer uma "apaga" os dados da loja na tela.
- **Migração só aditiva:** a 2.37 apenas acrescenta `configs.Local.schedule`. Sem esse campo, tudo funciona como na 2.36 (horário do cadastro individual). Testado: escalas, cadastros e configurações da 2.36 ficam idênticos ao abrir a 2.37.
- **Backup:** antes de instalar ou homologar com dados reais, use **Exportar backup** na versão oficial. Para testar no BETA, importe o backup lá.
- **Mudança de comportamento:** dias acima de 8h24 deixaram de bloquear a escala e viraram alerta amarelo. Isso exige a conferência do RH/contador enquanto a CCT não estiver assinada.
- **Repositório público:** só dados fictícios nos testes e nos documentos. Nomes da equipe real e pares de folga ficam fora do Git.
- **Ramo:** inclui os 2 commits de ferramentas trazidos do `produtividade-dev`. Nada da Academia 2.5 entrou.

## 7. Próximo passo recomendado

1. O **Muse** audita o diff de `kaizen/escala-2.37` contra a `main` no GitHub.
2. O **Fabiano** homologa o BETA pelo roteiro `docs/HOMOLOGACAO_ESCALA_2.37.md`, com backup da equipe real importado no BETA.
3. Se aprovado, com **autorização expressa do Fabiano**: merge em `main` (publicação no GitHub Pages) e conferência do site no ar.
4. Depois, especificar e aprovar a 2.38 (seção 4).
