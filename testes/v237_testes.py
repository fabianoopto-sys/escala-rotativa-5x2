"""Testes da v2.37 (dados fictícios): Equipe 1/2, horários por dia e período especial,
calculadora de jornada (dia, semana e mês) e alertas de conformidade.
Casos de aceitação de docs/KAIZEN_INTERVALOS_CALCULADORA_JORNADA.md.
Uso: python -X utf8 testes/v237_testes.py   (sobe o servidor local sozinho)
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
import json
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

def day(i="", o="", l1="", l2="", d1="", d2=""):
    sp = lambda x: x.split("-") if x else ["", ""]
    (a1, b1), (a2, b2), (c1, e1), (c2, e2) = sp(l1), sp(l2), sp(d1), sp(d2)
    return {"in": i, "out": o, "l1a": a1, "l1b": b1, "l2a": a2, "l2b": b2, "d1a": c1, "d1b": e1, "d2a": c2, "d2b": e2}

BASE = [day("08:00", "18:00", "11:00-12:36", "12:36-14:12")] * 5 + [day("08:00", "16:00", "11:00-12:00", "12:00-13:00"), day()]
NATAL = [day("09:00", "22:00", "11:00-13:00", "13:00-15:00", "18:00-19:00", "19:00-20:00")] * 4 + [day(), day(), day()]

def state(schedule=None, weeks=None, teams=None):
    emps = [{"id": "e1", "name": "Ana", "store": "Local", "role": "Vendedor", "hours": 42, "days": 5, "in": "08:00", "out": "18:00", "break": 96,
             "team": "1", "admission": "2020-01-01", "vacations": []},
            {"id": "e2", "name": "Bia", "store": "Local", "role": "Caixa", "hours": 42, "days": 5, "in": "08:00", "out": "18:00", "break": 96,
             "team": "", "admission": "2020-01-01", "vacations": []}]
    cfg = {"open": [True] * 6 + [False], "minimum": {"Vendedor": 0, "Caixa": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": teams or {"enabled": True, "roles": ["Vendedor"], "noviceMonths": 6}}
    if schedule is not None: cfg["schedule"] = schedule
    return {"employees": emps, "roles": [{"name": "Vendedor", "group": "individual"}, {"name": "Caixa", "group": "individual"}],
            "configs": {"Local": cfg}, "weeks": weeks or {}, "_savedAt": "2026-12-15T12:00:00Z"}

def wk(mon, a, b):
    return {"week": mon, "store": "Local", "rows": {"e1": list(a), "e2": list(b)}, "issues": [], "adjustments": [], "status": "planejada", "savedAt": "2026-12-15T12:00:00Z"}

def load(pg, st):
    pg.goto(URL)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st)
    pg.reload(); pg.wait_for_timeout(500)

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))

    # C — cálculo de um dia (minutos inteiros, exibição HhMM)
    load(pg, state())
    f = lambda d, t: pg.evaluate("([d,t])=>{const r=calcDay(d,t);return [formatMinutes(r.work),r.errs.join('|')]}", [d, t])
    check("C1 08–18 menos 1h36 = 8h24 (Equipe 1)", f(BASE[0], "1")[0] == "8h24")
    check("C2 Equipe 2 com almoço 12:36–14:12 também 8h24", f(BASE[0], "2")[0] == "8h24")
    check("C3 Natal 09–22 menos 2h almoço e 1h jantar = 10h00", f(NATAL[0], "1")[0] == "10h00")
    check("C4 09–17 menos 1h = 7h00", f(day("09:00", "17:00", "12:00-13:00"), "1")[0] == "7h00")
    check("C5 09–13 sem intervalo = 4h00", f(day("09:00", "13:00"), "1")[0] == "4h00")
    check("C6 08–13 com lanche de 15 min pago = 5h00 (CCT cl. 23ª — v2.58)", f(day("08:00", "13:00", "10:00-10:15"), "1")[0] == "5h00")
    check("C7 almoço e jantar sobrepostos acusam erro", "sobrepõem" in f(day("09:00", "22:00", "11:00-13:00", "", "12:00-14:00"), "1")[1])
    check("C8 intervalo fora do expediente acusa erro", "fora do expediente" in f(day("08:00", "18:00", "19:00-20:00"), "1")[1])
    check("C9 virada de dia: 22:00–06:00 menos 1h = 7h00", f(day("22:00", "06:00", "02:00-03:00"), "1")[0] == "7h00")

    # N — nada pré-preenchido; almoço antigo preservado
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(200)
    vals = pg.eval_on_selector_all('#schedBase input[type=time]', 'x=>x.map(i=>i.value).filter(Boolean)')
    # v2.65: loja sem horários salvos começa com os horários gerais informados pela Mundial (só gravam ao salvar)
    check("N1 horários gerais da Mundial pré-preenchidos e ainda não gravados", vals[:4] == ['08:00', '18:00', '11:00', '12:15'] and pg.evaluate("!config().schedule"), str(vals[:4]))
    check("N2 rótulo do almoço sem horário inventado", pg.evaluate("lunchLabel('1')") == "a preencher")
    load(pg, state(teams={"enabled": True, "roles": ["Vendedor"], "lunch": {"1": "11:00-13:00", "2": "13:00-15:00"}, "noviceMonths": 6}))
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(200)
    check("N3 almoço salvo na 2.36 é preservado como ponto de partida", pg.input_value('[data-blk="base"][data-d="0"][data-f="l1a"]') == "11:00" and pg.input_value('[data-blk="base"][data-d="6"][data-f="l1a"]') == "")

    # E — editor: preencher, copiar para os dias abertos, calcular na hora e salvar
    load(pg, state()); pg.evaluate("showTab('hours')"); pg.wait_for_timeout(200)
    for fld, v in [("in", "08:00"), ("out", "18:00"), ("l1a", "11:00"), ("l1b", "12:36"), ("l2a", "12:36"), ("l2b", "14:12")]:
        pg.fill(f'[data-blk="base"][data-d="0"][data-f="{fld}"]', v)
    check("E1 cálculo imediato antes de salvar", "8h24" in pg.inner_text('#sr-base-0'))
    pg.click('[data-copy="base"][data-d="0"]')
    check("E2 copiar preenche segunda a sexta e não mexe no sábado nem no domingo (v2.65)", pg.input_value('[data-blk="base"][data-d="4"][data-f="l1b"]') == "12:36" and pg.input_value('[data-blk="base"][data-d="5"][data-f="in"]') == "09:00" and pg.input_value('[data-blk="base"][data-d="6"][data-f="in"]') == "")
    pg.fill('#spName', 'Natal'); pg.fill('#spStart', '2026-12-14'); pg.fill('#spEnd', '2026-12-23'); pg.click('#spAdd')
    check("E3 período especial adicionado", "Natal" in pg.inner_text('#schedPeriods'))
    pg.click('#saveSched'); pg.wait_for_timeout(600)
    saved = json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["configs"]["Local"].get("schedule") or {}
    check("E4 horários gravados por dia da semana", saved.get("base", [{}])[4].get("l2b") == "14:12" and len([x for x in saved.get("periods", []) if not str(x.get("id", "")).startswith("cct-")]) == 1,  # v2.60: sem os pré-configurados da CCT
 json.dumps(saved)[:150])
    check("E5 equipes ainda gravadas sem almoço inventado", "lunch" not in json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["configs"]["Local"]["teams"])

    # J — calculadora do mês e alertas (escala injetada)
    natal = [day("09:00", "22:00", "11:00-13:00", "13:00-15:00", "18:00-19:00", "19:00-20:00")] * 4 + [day()] * 3
    sched = {"base": BASE, "periods": [{"id": "n", "name": "Natal", "start": "2026-12-14", "end": "2026-12-23", "days": natal}]}
    weeks = {"Local|2026-12-14": wk("2026-12-14", "TTTTFTF", "TTTTFTF"),     # 4×10h + sábado 7h = 47h
             "Local|2026-12-21": wk("2026-12-21", "TTTTHFF", "TTTTHFF")}     # 23/12 sai 22h, 24/12 entra 08h
    load(pg, state(schedule=sched, weeks=weeks))
    # semana inválida de propósito (interjornada): ao abrir, a aplicação a refaz; aqui auditamos exatamente a escala injetada
    pg.evaluate("ws=>{for(const [k,w] of Object.entries(ws))state.weeks[k].rows=w.rows}", weeks)
    a = pg.evaluate("""()=>{const e=state.employees[0],r=auditEmp(e,'2026-12-14','2026-12-27',schedCfg());
        return {total:formatMinutes(r.total),w:r.weeks.map(x=>formatMinutes(x.sum)+'/'+x.lim/60),level:r.level,al:r.alerts.map(x=>x.c+':'+x.date+':'+x.msg),excess:formatMinutes(r.excess),h:r.hDays}}""")
    check("J1 semana de 14/12: 4×10h + sábado 7h = 47h00 sob limite de 42 h", a["w"][0] == "47h00/42", str(a["w"]))
    check("J2 excedente semanal de 5h00 em amarelo (não infração automática)", any(x.startswith("yel:2026-12-14") and "5h00 acima" in x for x in a["al"]), str(a["al"])[:300])
    check("J3 10 h no Natal é amarelo (hora extra), não vermelho", not any(x.startswith("red:2026-12-14") or x.startswith("red:2026-12-15") for x in a["al"]))
    check("J4 interjornada 22h→08h = 10h00 em vermelho em 24/12", any(x.startswith("red:2026-12-24") and "10h00" in x for x in a["al"]), str(a["al"])[:300])
    check("J5 feriado dispensado não conta como hora nem débito", a["h"] == 1)
    check("J6 nível vermelho por causa da interjornada", a["level"] == "red")
    m = pg.evaluate("""()=>{const e=state.employees[0];const r=auditEmp(e,'2026-12-01','2026-12-31',schedCfg());return [formatMinutes(r.total),r.tDays,r.noScale]}""")
    check("J7 mês civil soma só as datas do mês e acusa dias sem escala", m[1] == 9 and m[2] > 0, str(m))
    c = pg.evaluate("auditEmp(state.employees[1],'2026-12-14','2026-12-20',schedCfg()).weeks[0].sum")
    check("J8 quem não tem equipe segue o horário do cadastro (5×8h24 = 42h)", c == 42 * 60, str(c))
    pg.evaluate("showTab('conf')"); pg.fill('#jMonth', '2026-12'); pg.dispatch_event('#jMonth', 'change'); pg.wait_for_timeout(300)
    t = pg.inner_text('#jornadaResult')
    check("J9 calculadora mostra cores, referência da CCT e detalhamento (v2.58)", "Irregularidade" in t and "CCT" in t and "Ana" in t, t[:200])
    pg.evaluate("showTab('hours')"); pg.fill('[data-blk="0"][data-d="0"][data-f="out"]', '23:00'); pg.wait_for_timeout(200)
    check("J10 alteração não salva recalcula na hora (prévia)", "Prévia com horários ainda não salvos" in pg.inner_text('#jornadaResult'))

    # W — escala semanal e validação
    r = pg.evaluate("""()=>{const v=evaluate(state.weeks['Local|2026-12-21'].rows,'Local','2026-12-21');return [v.issues.join('|'),v.alerts.join('|')]}""")
    check("W1 interjornada < 11 h vira alerta 🔴 sem bloquear (v2.58)", "descanso entre jornadas" not in r[0] and "🔴" in r[1] and "descanso entre jornadas" in r[1], r[1][:200])
    r = pg.evaluate("""()=>{const v=evaluate(state.weeks['Local|2026-12-14'].rows,'Local','2026-12-14');return [v.issues.join('|'),v.alerts.join('|')]}""")
    check("W2 47 h programadas viram alerta, não bloqueio por horário", "acima de 42 h" in r[1] and "ultrapassam 10 h" not in r[0], r[1][:200])


    # M — 2.37.1: cadastro e simulador com almoço manual; única escolha 42 h ou 40 h; sem ajuste automático
    pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept()); pg.on("pageerror", lambda e: errs.append(str(e)))  # aba limpa: sem horários de cenários anteriores
    load(pg, state()); pg.evaluate("showTab('team')")
    check("M1 jornada semanal só 42 h ou 40 h", pg.eval_on_selector_all('#empHours option', 'o=>o.map(x=>x.value)') == ["", "42", "40"])
    check("M2 sem modelos prontos nem botão de ajuste automático", pg.locator('#jornadaModels, #fitEmployeeHours, #autoBreak, #apply42').count() == 0)
    pg.fill('#empName', 'Caio'); pg.select_option('#empRole', 'Vendedor'); pg.select_option('#empHours', '42'); pg.select_option('#empTeam', '')
    pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(500)
    # v2.56: a jornada individual é preenchida em Horários → Exceções individuais
    cid = pg.evaluate("state.employees.find(e=>e.name==='Caio').id")
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300); pg.click(f'[data-exc-edit="{cid}"]'); pg.wait_for_timeout(200)
    pg.fill('#empIn', '08:00'); pg.fill('#empOut', '18:00'); pg.fill('#empLunchA', '11:00'); pg.fill('#empLunchB', '12:36')
    pv = pg.inner_text('#empHoursPreview')
    check("M3 calcula almoço 1h36, 8h24/dia e 42h00 na semana", "1h36" in pg.inner_text('#empLunchHint') and "8h24" in pv and "42h00" in pv and "coincide" in pv.lower(), pv[:120])
    pg.evaluate(f"state.employees.find(e=>e.id==='{cid}').hours=40;renderEmployeePreview()"); pv = pg.inner_text('#empHoursPreview')
    check("M4 jornada contratual 40 h não mexe no almoço: só mostra a diferença", pg.input_value('#empLunchB') == "12:36" and "Diferença" in pv and "2h00" in pv, pv[:160])
    pg.evaluate(f"state.employees.find(e=>e.id==='{cid}').hours=42"); pg.click('#excSave'); pg.wait_for_timeout(500)
    e = [x for x in json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["employees"] if x["name"] == "Caio"]
    check("M5 cadastro salvo com almoço e intervalo calculado", e and e[0]["break"] == 96 and e[0]["lunchStart"] == "11:00" and e[0]["hours"] == 42, json.dumps(e)[:160])
    pg.evaluate("openExc('e1',false)"); pg.wait_for_timeout(100)
    check("M6 colaborador antigo: mantém o intervalo já salvo (sem redigitar) e permite trocar pelo almoço", "Intervalo cadastrado: 1h36 (mantido)" in pg.inner_text('#empLunchHint') and pg.input_value('#empBreak') == "96")
    pg.evaluate("closeExc()")
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(200); pg.click('#advSim > summary')
    check("M7 simulador só 42 h ou 40 h", pg.eval_on_selector_all('#calcTarget option', 'o=>o.map(x=>x.value)') == ["", "42", "40"])
    pg.fill('#calcIn', '08:00'); pg.fill('#calcOut', '18:00'); pg.fill('#calcLunchA', '11:00'); pg.fill('#calcLunchB', '12:36'); pg.select_option('#calcTarget', '42')
    r = pg.inner_text('#calcResult')
    check("M8 simulador faz as contas (8h24/dia, 42h00)", "8h24" in r and "42h00" in r and "Total exato" in r, r[:120])
    pg.fill('#calcLunchB', '10:00'); r = pg.inner_text('#calcResult')
    check("M9 almoço com fim antes do início é recusado", "fim depois do início" in r)
    # L — rótulos e armazenamento
    pg.evaluate("showTab('team')")
    body = pg.inner_text('#teamsPanel') + pg.inner_text('#rosterBody')
    check("L1 interface usa Equipe 1/Equipe 2 (sem 'Time')", "Equipe 1" in body and "Time 1" not in body)
    check("L2 chaves de armazenamento preservadas", pg.evaluate("!!localStorage.getItem('mundial_escalas_v2')"))
    pg.set_viewport_size({"width": 390, "height": 844}); pg.evaluate("showTab('hours')"); pg.wait_for_timeout(200)
    check("L3 celular sem rolagem lateral na aba Horários", pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    check("L4 sem erros de JS", not errs, str(errs[:2]))
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.37 aprovadas")
sys.exit(0 if ok == len(results) else 1)
