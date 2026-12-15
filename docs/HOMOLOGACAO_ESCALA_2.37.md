# Homologação operacional — Escala 2.37 (roteiro curto, ~20 min)

Arquivo: `BETA_Escala_5x2_v2.37.html`, aberto no **Chrome** a partir da pasta (não pela prévia do claude.ai).
O BETA usa armazenamento separado: não toca nos dados reais.

**Antes de começar:** na versão oficial, use **Exportar backup** e, no BETA, **Importar backup**. Assim o teste usa a equipe real sem risco.

| # | Onde | O que fazer | Resultado esperado |
|---|---|---|---|
| 1 | Equipe e cargos | Abrir a lista e editar uma vendedora | Aparece **"Equipe 1/2"** (não "Time"); cadastros e escalas antigas iguais |
| 2 | Equipe e cargos → Equipes de intervalo | Conferir quem está em cada equipe e salvar | Equipes salvas; avisos de novatas e de gerência coerentes |
| 3 | Horários e jornada | Preencher **segunda**: entrada, saída, almoço Equipe 1 e Equipe 2 (e jantar, se houver) | Tabela começa em branco; "Trabalho no dia" calcula na hora (ex.: 08–18 com 1h36 = **8h24**) |
| 4 | Horários e jornada | **⧉ Copiar p/ dias abertos**, ajustar o sábado e **Salvar horários** | Dias abertos preenchidos, domingo fechado em branco; mensagem "Horários salvos" |
| 5 | Horários e jornada → Períodos especiais | Criar **Natal** com as datas reais, **Copiar do horário normal** e ajustar entrada, saída, almoço e jantar; salvar | Total do dia por equipe correto (ex.: 09–22 com 2 h + 1 h = **10h00**, em amarelo) |
| 6 | Escala inteligente | Gerar **dezembro e janeiro** | Semanas salvas; cabeçalho mostra o horário do dia; coluna Horas com o total real |
| 7 | Horários e jornada → Calculadora | Escolher dezembro e abrir 2 ou 3 pessoas | Total do mês, semanas, diferença e excedente coerentes; **vermelho** só em violação (ex.: menos de 11 h entre jornadas) |
| 8 | Calendário mensal / Escala | **Imprimir mês** e **CSV** | Impressão e planilha sem erro (formato igual à 2.36) |
| 9 | Celular | Repetir os passos 3 e 7 no celular | Tabela vira cartões, sem rolagem lateral |

**Aprovado se:** passos 1–9 sem divergência. Anote qualquer diferença com a data e o nome da pessoa (fora do repositório) e envie pelo `/retorno`.

**Atenção para liberar:**
- Horas acima da jornada normal aparecem em **amarelo** (hora extra ou compensação). A validação da convenção coletiva ou do acordo de compensação é do RH/contador: marque "acordo/convenção de compensação" em *Lei 5×2 & conformidade* só depois de confirmar.
- Os horários valem para quem está na **Equipe 1 ou 2**. Caixa, Escritório e outros cargos fora das equipes seguem o horário do próprio cadastro, inclusive no Natal.
- A impressão e o CSV ainda **não mostram os horários** de almoço e jantar (previsto para a 2.38). Para afixar os horários do Natal, imprima a aba *Horários e jornada*.
