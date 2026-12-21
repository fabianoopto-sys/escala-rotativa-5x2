"""Homologação 2.37 (dados fictícios da v236): geração com horários + Natal, preservação 2.36, CSV e impressão.
Uso: python -X utf8 testes/v237_homologacao.py   (sobe o servidor local sozinho)"""
import os, sys
REPO = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(REPO, "testes"))
from comum import abrir_navegador, URL, servidor
import types
def defs(nome):  # só as definições (até servidor()), sem rodar os testes
    src = open(os.path.join(REPO, "testes", nome), encoding="utf-8").read().split("\nservidor()")[0]
    m = types.ModuleType(nome); m.__dict__["__file__"] = os.path.join(REPO, "testes", nome); exec(src, m.__dict__); return m
V = defs("v236_testes.py"); W = defs("v237_testes.py"); BASE, day = W.BASE, W.day
import json
from playwright.sync_api import sync_playwright

R = []
def check(n, c, d=""):
    R.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" — {d}" if d else ""))

NATAL = [day("09:00", "22:00", "11:00-13:00", "13:00-15:00", "18:00-19:00", "19:00-20:00")] * 6 + [day()]
SCHED = {"base": BASE, "periods": [{"id": "n", "name": "Natal", "start": "2026-12-21", "end": "2026-12-24", "days": NATAL}]}

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))

    # P — estado 2.36 com escalas salvas: nada muda ao abrir a 2.37
    st = V.state(); V.load(pg, st); data, _ = V.generate(pg)
    before = {k: w["rows"] for k, w in data["weeks"].items()}
    emps_before = json.dumps(data["employees"], sort_keys=True); cfg_before = json.dumps(data["configs"], sort_keys=True)
    pg.reload(); pg.wait_for_timeout(600); pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300)
    after = json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))
    check("P1 escalas salvas da 2.36 intactas ao abrir a 2.37", before == {k: w["rows"] for k, w in after["weeks"].items()} and len(before) >= 8, f"{len(before)} semanas")
    check("P2 cadastros e configurações intactos (abrir a aba Horários não grava nada)", emps_before == json.dumps(after["employees"], sort_keys=True) and cfg_before == json.dumps(after["configs"], sort_keys=True))
    check("P3 sem horário salvo: tabela em branco", pg.eval_on_selector_all('#schedBase input[type=time]', 'x=>x.filter(i=>i.value).length') == 0)
    v = pg.evaluate("(()=>{const a=auditEmp(state.employees[1],'2026-12-01','2026-12-31',schedCfg());return [a.days.every(d=>d.work===504&&d.src==='Cadastro individual'),a.tDays]})()")
    check("P4 sem horário salvo, a calculadora usa o cadastro individual (8h24/dia)", v[0] and v[1] > 15, str(v))

    # G — geração com horários das equipes + Natal 09–22 (10 h) e distribuição por equipe
    st2 = V.state(extra={"schedule": SCHED}); V.load(pg, st2); data2, notice = V.generate(pg)
    w = V.week(data2, "2026-12-21")
    check("G1 semana do Natal (10 h/dia) gerada: 10 h é hora extra, não bloqueio", w is not None, notice[:160])
    check("G2 segundo dia de folga por equipe sem coincidência não explicada", not V.team_audit(data2, st2), str(V.team_audit(data2, st2)[:2]))
    check("G3 período gerado inteiro (dez/jan)", len(data2["weeks"]) >= 8, str(len(data2["weeks"])))
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '21/12/2026'); pg.fill('#rangeEnd', '27/12/2026'); pg.wait_for_timeout(300)
    head = pg.inner_text('#scheduleHead') if pg.locator('#scheduleHead').count() else ""
    check("G4 escala semanal mostra o horário do dia (Natal 09:00–22:00)", "09:00–22:00" in head, head[:120])
    pg.evaluate("showTab('conf')"); pg.fill('#jMonth', '2026-12'); pg.dispatch_event('#jMonth', 'change'); pg.wait_for_timeout(300)
    t = pg.inner_text('#jornadaResult')
    check("G5 calculadora do mês aponta 🔴 o Natal com 3 h de intervalos (CCT cl. 28.1 §8º — v2.58)", "🔴 Irregularidades" in t and "🔴 Irregularidades\n0" not in t, t[:160])

    # X — exportação e impressão (regressão; formato da 2.36)
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '01/12/2026'); pg.fill('#rangeEnd', '31/12/2026')
    pg.evaluate("showTab('print');document.querySelector('input[name=prMode][value=range]').checked=true;$('prStart').value='01/12/2026';$('prEnd').value='31/12/2026'"); pg.wait_for_timeout(200)  # v2.61
    with pg.expect_download() as dl: pg.click('#csvBtn')
    csv = open(dl.value.path(), encoding="utf-8-sig").read()
    check("X1 CSV exportado com equipe e dias", csv.count("\n") > 300 and "Trabalha" in csv, f"{csv.count(chr(10))} linhas")
    html = pg.evaluate("reportData('2026-12-01','2026-12-31')")
    check("X2 relatório de impressão do mês gerado", len(html) > 5000 and "Vend A" in html, f"{len(html)} caracteres")
    pg.evaluate("window.print=()=>{}"); pg.evaluate("showTab('print')"); pg.click('#printMonthReport'); pg.wait_for_timeout(200)
    check("X3 botão Imprimir mês prepara o relatório", len(pg.inner_text('#printReport')) > 500)
    pg.emulate_media(media="print"); pg.wait_for_timeout(200)
    check("X4 impressão sem rolagem lateral", pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    pg.emulate_media(media="screen"); pg.evaluate("document.body.classList.remove('report-mode')")
    pg.evaluate("showTab('team')"); pg.wait_for_timeout(200)
    check("M1 cadastro novo sem campos de horário (aba Horários) e sem jornada pré-escolhida", pg.locator('#employeeForm #empIn, #employeeForm #empOut').count() == 0 and pg.input_value('#empHours') == '')
    n0 = len(json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["employees"])
    pg.fill('#empName', 'Teste'); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(400)
    check("M2 cadastro incompleto (sem cargo e jornada) é recusado", len(json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["employees"]) == n0)
    check("M3 simulador livre em branco pede preenchimento", "Preencha entrada" in pg.evaluate("(showTab('hours'),$('calcResult').textContent)"))
    check("X5 sem erros de JS", not errs, str(errs[:2]))
    b.close()
print(f"\n{sum(R)}/{len(R)} homologação 2.37"); sys.exit(0 if all(R) else 1)
