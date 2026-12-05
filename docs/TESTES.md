# TESTES

## Executar tudo

```bash
python -X utf8 testes/rodar_todos.py
```

Requisitos: Node.js ≥ 22.5; Python 3 com Playwright (`pip install playwright`). O navegador é o Chrome/Edge instalado (ou o Chromium do Playwright). Capturas em `testes/capturas/` (ignorado pelo Git).

## Baterias

| Arquivo | O quê | Último resultado |
|---|---|---|
| `testes/e2e_testes.py` | Escala: fluxo completo, versão, regras legais, times, férias | 48/48 |
| `testes/v236_testes.py` | Escala 2.36: férias no meio da semana, tipos de ausência, avisos de time | 29/29 |
| `testes/check_auto.py`, `check_teams.py [ferias]`, `repro_dez.py` | Ajuste automático, times, dezembro com feriados | aprovados |
| `testes/sizes.py` | Escala sem rolagem lateral de 320 a 1920 px | aprovado |
| `testes/beta_check.py` | BETA usa chave isolada e não toca `mundial_escalas_v2` | aprovado |
| `plataforma/testes/ferias_regras.test.js` | CLT arts. 130–145, última data segura, alertas | 9/9 |
| `plataforma/testes/integracao.test.js` | HTTP real: cabeçalhos, bloqueio de login, CSRF, permissões por papel e loja, quiosque ponta a ponta sem gabarito, idempotência, nota imutável, 8 certificados simultâneos sem duplicidade, PDF, validação, cancelamento, férias inválidas, importação inválida, relatório sem notas, auditoria imutável, retentativas de mensagem, backup | 11/11 |
| `testes/plataforma_e2e.py` | Navegador: todas as telas por perfil, simulação de férias, quiosque no tablet, passaporte no celular, validação pública, responsividade 320/768/1920 px, layout da tela de férias (botão, datas, cartões), sem erros de JS | 76/76 |

Só a plataforma: `cd plataforma && node --test testes/`.

## Não coberto (manual)

Safari/iOS real, tablets Samsung A9, impressão física, rede local com HTTPS.
