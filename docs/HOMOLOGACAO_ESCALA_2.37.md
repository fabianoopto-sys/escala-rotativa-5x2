# Homologação operacional — Escala 2.37/2.38 (roteiro curto, ~20 min)

Endereço: https://fabianoopto-sys.github.io/escala-rotativa-5x2/ (versão oficial, com dados reais). Confira a versão no selo do topo.

**Antes de começar:** em cada aparelho, toque em **💾 Backup** (passo a passo no topo da tela) e guarde o arquivo fora do GitHub.

| # | Onde | O que fazer | Resultado esperado |
|---|---|---|---|
| 1 | 👥 Equipe | Abrir a lista e editar uma vendedora | Aparece **"Equipe 1/2"** (não "Time"); cadastros e escalas antigas iguais |
| 2 | 👥 Equipe → Equipes de intervalo | Conferir quem está em cada equipe e salvar | Equipes salvas; avisos de novatas e de gerência coerentes |
| 3 | 🕘 Horários | Preencher **segunda**: entrada, saída, almoço Equipe 1 e Equipe 2 (e jantar, se houver) | Tabela começa em branco; "Trabalho no dia" calcula na hora (ex.: 08–18 com 1h36 = **8h24**) |
| 4 | 🕘 Horários | **⧉ Copiar p/ dias abertos**, ajustar o sábado e **Salvar horários** | Dias abertos preenchidos, domingo fechado em branco; mensagem "Horários salvos" |
| 5 | 🕘 Horários → Períodos especiais | Criar **Natal** com as datas reais, **Copiar do horário normal** e ajustar entrada, saída, almoço e jantar; salvar | Total do dia por equipe correto (ex.: 09–22 com 2 h + 1 h = **10h00**, em amarelo) |
| 6 | 📅 Gerar escala | Gerar **dezembro e janeiro** | Semanas salvas; cabeçalho mostra o horário do dia; coluna Horas com o total real |
| 7 | 🕘 Horários → Calculadora | Escolher dezembro e abrir 2 ou 3 pessoas | Total do mês, semanas, diferença e excedente coerentes; **vermelho** só em violação (ex.: menos de 11 h entre jornadas) |
| 8 | 🗓 Calendário / 📅 Gerar escala | **Imprimir mês** e **CSV** | Impressão e planilha sem erro (formato igual à 2.36) |
| 9 | Celular | Repetir os passos 3 e 7 no celular | Tabela vira cartões, sem rolagem lateral |

**Aprovado se:** passos 1–9 sem divergência. Anote qualquer diferença com a data e o nome da pessoa (fora do repositório) e envie pelo `/retorno`.

**Atenção para liberar:**
- Horas acima da jornada normal aparecem em **amarelo** (hora extra ou compensação). A validação da convenção coletiva ou do acordo de compensação é do RH/contador: marque "acordo/convenção de compensação" na aba *⚖ Lei* só depois de confirmar.
- Os horários valem para quem está na **Equipe 1 ou 2**. Caixa, Escritório e outros cargos fora das equipes seguem o horário do próprio cadastro, inclusive no Natal.
- A impressão e o CSV ainda **não mostram os horários** de almoço e jantar (previsto para a 2.38). Para afixar os horários do Natal, imprima a aba *🕘 Horários*.
