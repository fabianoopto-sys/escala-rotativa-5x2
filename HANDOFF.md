# HANDOFF — Gestão de Escalas 5×2 (Ótica Mundial)

Documento de transferência para continuar o desenvolvimento no **Claude Code (VS Code)**.
Gerado em **05/12/2026**, a partir da conversa no claude.ai (16/11 a 05/12/2026).

---

> **Atualização (06/12/2026):** a plataforma chegou à **Plataforma Mundial 1.0 RC1**, uma versão candidata para homologação que não autoriza a produção. Para retomar rápido, leia **`docs/HANDOFF.md`**.
>
> **Atualização (05/12/2026, Claude Code):** a escala está na **2.36** (branch local `v2.36-plataforma`) e foi criada a **Plataforma Mundial BETA 0.1** em `plataforma/` (gestão de pessoas, férias CLT, competências, Academia, avaliações no quiosque, certificados, alertas). Estado atualizado, como executar e testes: **`docs/STATUS.md`**. Pendências: **`docs/PENDENCIAS.md`**. Nada foi enviado ao GitHub. As seções abaixo descrevem a escala até a 2.35 e continuam válidas como referência das regras.

> **Atualização (07/12/2026):** branch local `academia-1.3-fundamentos` — Academia 1.3, Fases 0–2 e preparação da Fase 3 (ambiente de testes da Academia `--academia-testes`, permissões D-A7, liberação em lote editorial, termos institucionais). Ver `docs/STATUS.md` (linhas 23 e 24) e `docs/ACADEMIA_1.3_DECISOES.md`. Sem carga pedagógica real.


## 1. Situação do projeto (em 05/12/2026)

| Item | Situação |
|---|---|
| Repositório | https://github.com/fabianoopto-sys/escala-rotativa-5x2 |
| Site publicado (GitHub Pages) | https://fabianoopto-sys.github.io/escala-rotativa-5x2/ |
| Branches | `main` = site publicado (2.34) • `v2.35-times-ferias` = desenvolvimento (2.35) |
| Último commit no GitHub | `f584780` — v2.34: etiqueta Folga nos dias do calendário |
| Versão publicada | **2.34** (em uso pela loja) |
| Versão em desenvolvimento | **2.35**, na branch **`v2.35-times-ferias`** (não publicada; a `main` continua na 2.34) |
| Testes | 48/48 verificações automáticas aprovadas na 2.35 |

### O que está na branch `v2.35-times-ferias` (e não está na `main`)
- `index.html` com a **v2.35** (times do atendimento, novatas, férias e termo "segundo dia de folga"). São 176 linhas novas e 42 removidas em relação à 2.34.
- `testes/e2e_testes.py` atualizado (48 verificações, incluindo os cenários G1–G4 de times e férias).
- `testes/check_teams.py`, `check_auto.py`, `repro_dez.py` e `sizes.py`: scripts de conferência usados no desenvolvimento.
- `ferramentas/build_beta.py`: gera o arquivo BETA isolado.
- `CLAUDE.md` e este `HANDOFF.md`.

> **Nada foi publicado da v2.35.** A `main` (site oficial) não foi alterada. Para publicar, é preciso fazer o merge da branch na `main`, **somente com a aprovação explícita do Fabiano**.
>
> Clonar no notebook: `git clone -b v2.35-times-ferias https://github.com/fabianoopto-sys/escala-rotativa-5x2.git`

---

## 2. O que é o app

- Aplicação **de um arquivo só** (`index.html`, cerca de 216 KB): HTML, CSS e JavaScript puro, sem build e sem dependências.
- Os dados ficam **no navegador** do usuário:
  - `localStorage`, na chave `mundial_escalas_v2`;
  - IndexedDB `escala_rotativa_dados_local_2_8`;
  - backup em JSON opcional.
- Não há servidor nem login. Cada aparelho tem os próprios dados, e quem recebe o link abre o app em branco.
- **Nunca mude as chaves de armazenamento.** Isso apagaria visualmente os dados da loja.
- O site é publicado pelo GitHub Pages direto da branch `main`. **Enviar para `main` = publicar.**
- `DOCUMENTO_UNICO_TRANSFERENCIA_CLAUDE_ESCALA_5X2.md` é o dossiê original, vindo do ChatGPT. Está no repositório; não apague.

### Estrutura de dados (state)
- `employees[]`: `{id, name, store:'Local', role, hours, days:5, in, out, break}` e, a partir da v2.35, `team ('1'|'2'|'')`, `admission ('AAAA-MM-DD')` e `vacations [{start,end}]`.
- `roles[]`: `{name, group}`.
- `configs.Local`:
  - `open[7]` (segunda a domingo) e `minimum{cargo:n}`;
  - `maxOff`, `coverBy{cargo:substituto}` e `autoAdjust` (padrão `true`);
  - `legalLimit` (`'auto'|'44'|'42'|'40'`), `sundayRuleWeeks`, `dailyTolerance` e `cctCompensation`;
  - a partir da v2.35, `teams{enabled, roles[], lunch{'1':'11:00-13:00','2':'13:00-15:00'}, noviceMonths:6}`.
- `weeks{'Local|AAAA-MM-DD(segunda)': {rows{empId:[7 códigos]}, issues, adjustments, rosterSnapshot, openSnapshot, savedAt, status}}`.
- Códigos de dia: `T` trabalha, `F` folga, `H` feriado dispensado, `V` férias (v2.35).
- `specialDays`, `specialModes` (`all` = todos trabalham, `none` = ninguém trabalha, `holiday`), `localHolidays`, `periodBlocks` (semanas bloqueadas com o motivo) e `weekRepairBackups`.

---

## 3. Regras de negócio (todas implementadas)

### Lei e conformidade (EC 141/2026; STF, liminar nas ADIs 8041/8042)
- **Limite semanal pela data da semana:**
  - 44 h até 15/12/2026;
  - **42 h** de 16/12/2026 a 15/12/2027;
  - **40 h** a partir de 16/12/2027.
  - A semana que atravessa uma mudança usa o limite mais novo.
- **Jornada diária:**
  - até 8 h, sem alerta;
  - até 8h24 na transição, como **alerta** (liminar do STF, ainda pendente de referendo);
  - acima disso, só com acordo ou convenção de compensação;
  - acima de 10 h, a escala é bloqueada.
- **Intervalo de 1 h a 2 h** para jornada acima de 6 h (CLT, art. 71), como alerta. **Descanso entre jornadas de 11 h** (art. 66), com bloqueio.
- **Domingo no comércio** (Lei 10.101/2000): se a loja abrir aos domingos, cada pessoa folga 1 domingo a cada 3 semanas (configurável para 2).
- **Regime 5×2:** 5 dias de expediente (T+H) e 2 folgas próprias (F). **O feriado (H) não substitui a folga (F).**

### Escala da loja (pedidos do dono)
- A loja abre de segunda a sábado e fecha no domingo. O domingo é folga de todos, e o **"segundo dia de folga"** é distribuído de segunda a sábado. **Use sempre o termo "segundo dia de folga"**, nunca "2ª folga" nem "folga adicional".
- **Ajuste automático da cobertura** (`autoAdjust`, ligado por padrão):
  - **Gerência** (cargos que casam com `/gerent|gerênc|supervis|encarreg|coordena|líder/i`): nunca folga no mesmo dia, e sempre há alguém da gerência na loja.
  - **Cargo com uma só pessoa** (ex.: Escritório): fica sem ninguém no dia da folga dela. O dono aceita isso para o Escritório.
  - **Mínimo impossível na semana** (feriado ou férias): é reduzido só o necessário e somente nessa semana (ex.: Vendedor 5 → 4 no Natal e no Ano-Novo).
  - Todo ajuste aparece em "🤖 Ajustes automáticos aplicados".
- **Quem cobre na folga** (`coverBy`): substituto opcional por cargo. Só conta quem sobra além do mínimo do próprio cargo.
- **Semanas viáveis são salvas** e as impossíveis ficam bloqueadas, com o motivo e a sugestão de correção.
- **Times do atendimento (v2.35, não publicado):**
  - O setor de atendimento tem **9 pessoas**: Gerente, Sub Gerente e 7 vendedoras. Os cargos são configuráveis.
  - **Time 1 almoça das 11h às 13h e Time 2 das 13h às 15h.** Os rótulos são "Time 1" e "Time 2", não o horário.
  - **Segundo dia de folga:** nunca duas pessoas do mesmo time no mesmo dia. Férias contam como ausência; se não houver outra saída, o app amplia e explica.
  - **Novatas:** menos de **6 meses** de casa, contados pela data de admissão. A novata sempre trabalha com **pelo menos uma veterana do mesmo time**. O painel avisa se um time concentra novatas.
  - Hoje há duas novatas: uma com cerca de 2 meses e outra com cerca de 2 semanas (nomes fora do repositório público).
  - **O dono vai informar os nomes de cada time.** Sugestão já apresentada: Gerente no Time 1 e Sub Gerente no Time 2, uma novata em cada time.
  - **Férias:** períodos por pessoa. Os dias aparecem como `V` / "🏖 Férias" no calendário. A pessoa sai do rodízio e da cobertura. Em semana com férias, o descanso devido é min(2, dias fora das férias), e os dias fechados contam como folga. **Confirmar essa regra com o RH/contador.**
- Equipe real (fotos de 03/12/2026, 16 colaboradores; com 7 vendedoras são 17):
  - Uma pessoa em cada função de liderança e de apoio (Gerente, Sub Gerente, Caixa, Escritório, Ótico etc.), além dos vendedores. Os nomes reais ficam fora do repositório público.
  - Mínimos: Gerente 1, Vendedor 5, Caixa 1, Escritório 1, Ótico 1, Ourives 1, Relojoeiro 0, Sub Gerente 0.
  - Jornada: 42 h, das 8h às 18h, com 1h36 de intervalo.

### Interface
- O layout precisa ser **responsivo** (celular, tablet e PC). Foi testado de 320 a 1920 px, sem rolagem lateral.
- Calendário:
  - **Grade:** o dia fica pequeno no canto, o selo verde "👥 N" mostra quem trabalha e a etiqueta "🌴 FOLGA" fica acima dos nomes de quem folga.
  - **Lista:** é o padrão no celular.
  - O calendário do período é recolhível.
- **Funcionamento:** os dias são salvos na hora. O modelo selecionado fica em destaque verde, e cada dia mostra "Abre" (verde) ou "Fechado" (cinza).
- **Link compartilhável:** tem prévia (Open Graph) com `preview.jpg` e o ícone `apple-touch-icon.png`.
- Rodapé (manter): "© 2026 Fabiano Inoue - SICOV - Cornélio Procópio - PR".

---

## 4. Forma de trabalhar com o dono (Fabiano)

1. **Responder sempre em português**, de forma direta e com pouca linguagem técnica.
2. **Analisar e confirmar o entendimento antes de mudar** quando o pedido for de regra de negócio.
3. **Testar antes de dizer que funciona.** O dono pediu explicitamente: "só validar depois de ter certeza".
4. **Fluxo de entrega:**
   - gerar o **BETA** (`python3 ferramentas/build_beta.py index.html BETA_...html`);
   - o dono testa;
   - só depois de **aprovação explícita** fazer commit e push em `main`.
   - **Não publicar sem ordem.**
5. Atualizar o `CHANGELOG.md` a cada versão e a versão em 3 lugares do `index.html`: `<meta name="version">`, `<title>` e o selo `pill` do cabeçalho.
6. A beta usa armazenamento separado (`escala_5x2_BETA_2_30`), para não tocar nos dados reais.
7. A **prévia de arquivos do claude.ai bloqueia o armazenamento** e o `confirm()`. A beta deve ser testada no Chrome, abrindo o arquivo baixado.

---

## 5. Pendências e próximas etapas

1. **v2.35 (pronta e testada, na branch `v2.35-times-ferias`):**
   - gerar a BETA e o dono testar;
   - depois da aprovação explícita, fazer o merge na `main` (= publicar).
2. **Receber do dono a composição dos times** (nomes no Time 1 e no Time 2) e as **datas de admissão e de férias**. Ele mesmo pode preencher pelo app, em Equipe e cargos → Editar.
3. Confirmar com o RH a regra de **descanso em semana parcial de férias**.
4. Opcional, de robustez:
   - trocar `confirm()` e `alert()` nativos por diálogos do próprio app;
   - criar um "modo temporário" quando o armazenamento estiver bloqueado.
   - Esse trabalho foi iniciado só na análise e interrompido.
5. Testar em **iPhone real (Safari)** e a **impressão física** do relatório.
6. Depois de publicar a v2.35, orientar o dono a:
   - fazer o backup;
   - definir os times no cadastro;
   - gerar dezembro e janeiro novamente.

---

## 6. Como testar localmente

```bash
# servidor local (na pasta do projeto)
python -m http.server 8765
# testes automáticos (Python + Playwright)
pip install playwright && python -m playwright install chromium
python testes/e2e_testes.py http://localhost:8765/index.html testes/capturas
```

Os scripts foram escritos para Linux, com o Chrome em `/usr/bin/google-chrome`. No Windows, troque `executable_path="/usr/bin/google-chrome"` pelo Chromium do Playwright: basta remover o parâmetro `executable_path`. Crie a pasta de capturas antes de rodar.
