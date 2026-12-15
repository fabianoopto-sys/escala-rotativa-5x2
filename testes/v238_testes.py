"""Testes da v2.38 (simplificação; dados fictícios): passo a passo, avançado recolhido,
horário da equipe no cadastro (um lugar só) e nomes curtos das abas.
Uso: python -X utf8 testes/v238_testes.py   (sobe o servidor local sozinho)
"""
import os, sys, types; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
import json
from playwright.sync_api import sync_playwright
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "v237_testes.py"), encoding="utf-8").read().split("\nservidor()")[0]
W = types.ModuleType("v237"); W.__dict__["__file__"] = __file__; exec(_src, W.__dict__)

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))

    # S — passo a passo
    W.load(pg, W.state()); pg.wait_for_timeout(200)
    t = pg.inner_text('#stepsBar')
    check("S1 passo a passo com 4 etapas e backup", all(x in t for x in ("1. Equipe", "2. Horários", "3. Gerar escala", "4. Conferir e imprimir", "Backup")), t[:160])
    check("S2 equipe ✓ e horários pendentes destacados", pg.locator('[data-step="team"].st-ok').count() == 1 and pg.locator('[data-step="hours"].st-todo.st-next').count() == 1)
    pg.click('[data-step="hours"]'); pg.wait_for_timeout(200)
    check("S3 clicar na etapa abre a aba", not pg.locator('#hours').get_attribute('class').count('hidden'))
    with pg.expect_download() as dl: pg.click('#stepBackup')
    check("S4 botão Backup baixa a cópia dos dados", dl.value.suggested_filename.endswith('.json'))
    W.load(pg, W.state(schedule={"base": W.BASE, "periods": []}, weeks={"Local|2026-12-14": W.wk("2026-12-14", "TTTTFTF", "TTTTFTF"), "Local|2099-01-05": W.wk("2099-01-05", "TTTTTFF", "TTTTTFF")}))
    check("S5 com horários e escala futura, etapas ✓", pg.locator('[data-step="hours"].st-ok').count() == 1 and pg.locator('[data-step="scale"].st-ok').count() == 1)

    # H — horário da equipe no cadastro (um lugar só)
    pg.click('[data-tab="team"]'); pg.click('[data-edit="e1"]'); pg.wait_for_timeout(200)
    check("H1 pessoa da Equipe 1: horário vem da aba Horários e fica travado", pg.is_disabled('#empIn') and pg.input_value('#empIn') == "08:00" and pg.input_value('#empLunchB') == "12:36" and "Horário da Equipe 1" in pg.inner_text('#empLunchHint'))
    check("H2 conta da equipe no cadastro (8h24/dia, 42h00)", "42h00" in pg.inner_text('#empHoursPreview'))
    pg.select_option('#empTeam', ''); pg.wait_for_timeout(100)
    check("H3 sem equipe: campos liberados para o horário individual", not pg.is_disabled('#empIn'))
    pg.click('[data-edit="e2"]'); pg.wait_for_timeout(100)
    check("H4 cargo fora das equipes (Caixa) usa o próprio cadastro", not pg.is_disabled('#empIn') and pg.input_value('#empIn') == "08:00")


    # R — 2.39: horários na impressão e no CSV (inclusive período especial)
    natal = [W.day("09:00", "22:00", "11:00-13:00", "13:00-15:00", "18:00-19:00", "19:00-20:00")] * 4 + [W.day()] * 3
    sched = {"base": W.BASE, "periods": [{"id": "n", "name": "Natal", "start": "2026-12-14", "end": "2026-12-23", "days": natal}]}
    pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept()); pg.on("pageerror", lambda e: errs.append(str(e)))  # aba limpa
    st = W.state(schedule=sched, weeks={"Local|2026-12-14": W.wk("2026-12-14", "TTTTFTF", "TTTTFTF")})
    for w in st["weeks"].values(): w["openSnapshot"] = st["configs"]["Local"]["open"]; w["rosterSnapshot"] = st["employees"]  # como o app grava
    W.load(pg, st)
    pg.click('[data-tab="scale"]'); pg.fill('#periodStart', '14/12/2026'); pg.fill('#rangeEnd', '20/12/2026')
    with pg.expect_download() as dl: pg.click('#csvBtn')
    csv = open(dl.value.path(), encoding="utf-8-sig").read().splitlines()
    check("R1 CSV com colunas Equipe, Entrada, Saída, Almoço, Jantar e Horas", csv[0].replace('"', '') == "Data;Dia;Funcionário;Cargo;Situação;Equipe;Entrada;Saída;Almoço;Jantar;Horas no dia", csv[0])
    ana = [l for l in csv if '"14/12/2026"' in l and '"Ana"' in l]
    check("R2 CSV no Natal: Equipe 1, 09:00–22:00, almoço e jantar, 10h00", ana and all(x in ana[0] for x in ('"Equipe 1"', '"09:00"', '"22:00"', '"11:00–13:00"', '"18:00–19:00"', '"10h00"')), ana[:1])
    bia = [l for l in csv if '"14/12/2026"' in l and '"Bia"' in l]
    check("R3 CSV de quem está fora das equipes usa o cadastro (8h24)", bia and '"08:00"' in bia[0] and '"8h24"' in bia[0], bia[:1])
    sab = [l for l in csv if '"19/12/2026"' in l and '"Ana"' in l]
    check("R4 sábado fora do período usa o horário normal (7h00)", sab and '"08:00"' in sab[0] and '"7h00"' in sab[0], sab[:1])
    html = pg.evaluate("reportData('2026-12-01','2026-12-31')")
    check("R5 impressão mostra o horário do dia no calendário (Natal com jantar)", "🕘 09:00–22:00 • E1: 11:00–13:00 / jantar 18:00–19:00" in html)
    check("R6 relação individual com horas no período (47h00, +5h00 sobre a normal)", "Horas no período" in html and "47h00" in html and "+5h00" in html)

    # T — 2.40: sábado diferente para quem está fora das equipes (ex.: CCT 9h–14h sem intervalo)
    pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept()); pg.on("pageerror", lambda e: errs.append(str(e)))
    st = W.state(schedule={"base": W.BASE, "periods": []}, weeks={"Local|2026-12-14": W.wk("2026-12-14", "TTTTFTF", "TTTTFTF")})
    for w in st["weeks"].values(): w["openSnapshot"] = st["configs"]["Local"]["open"]; w["rosterSnapshot"] = st["employees"]
    W.load(pg, st); pg.click('[data-tab="team"]'); pg.click('[data-edit="e1"]'); pg.wait_for_timeout(150)
    check("T1 pessoa de equipe não vê 'Sábado diferente' (segue a aba Horários)", not pg.is_visible('#empSatBox'))
    pg.click('[data-edit="e2"]'); pg.wait_for_timeout(150)
    check("T2 quem está fora das equipes vê 'Sábado diferente'", pg.is_visible('#empSatBox'))
    pg.fill('#empSatIn', '09:00'); pg.fill('#empSatOut', '14:00')
    h = pg.inner_text('#empSatHint')
    check("T3 9h–14h sem intervalo = 5h00, com aviso dos 15 min (CLT/CCT)", "5h00" in h and "sem intervalo" in h and "15 min" in h, h)
    pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(500)
    bia = [e for e in json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["employees"] if e["id"] == "e2"][0]
    check("T4 sábado gravado no cadastro (campo novo, aditivo)", bia.get("sat") == {"in": "09:00", "out": "14:00", "la": "", "lb": ""} and bia["in"] == "08:00", json.dumps(bia.get("sat")))
    wsum = pg.evaluate("auditEmp(state.employees.find(e=>e.id==='e2'),'2026-12-14','2026-12-20',schedCfg()).weeks[0].sum")
    check("T5 semana com sábado curto fica abaixo de 42 h, sem bloquear (4×8h24 + 5h = 38h36)", wsum == 38 * 60 + 36, str(wsum))
    pg.click('[data-tab="scale"]'); pg.fill('#periodStart', '14/12/2026'); pg.fill('#rangeEnd', '20/12/2026')
    with pg.expect_download() as dl: pg.click('#csvBtn')
    csv = open(dl.value.path(), encoding="utf-8-sig").read().splitlines()
    sab = [l for l in csv if '"19/12/2026"' in l and '"Bia"' in l]; seg = [l for l in csv if '"14/12/2026"' in l and '"Bia"' in l]
    check("T6 CSV: sábado 09:00–14:00 sem intervalo (5h00); segunda segue 8h24", sab and '"09:00";"14:00";"sem intervalo";"";"5h00"' in sab[0] and seg and '"8h24"' in seg[0], (sab + seg)[:2])
    # A — avançado recolhido, abas curtas
    check("A1 backup, detalhes da escala e simulação começam recolhidos", pg.evaluate("['advStorage','advScale','advSim'].every(i=>!document.getElementById(i).open)"))
    tabs = pg.eval_on_selector_all('.tabs button', 'b=>b.map(x=>x.innerText.trim())')
    check("A2 abas com nomes curtos", tabs == ["👥 Equipe", "📅 Gerar escala", "🗓 Calendário", "🕘 Horários", "⚖ Lei"], str(tabs))
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(200)
    check("A3 celular sem rolagem lateral com o passo a passo", pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    check("A4 sem erros de JS", not errs, str(errs[:2]))
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.38–2.40 aprovadas")
sys.exit(0 if ok == len(results) else 1)
