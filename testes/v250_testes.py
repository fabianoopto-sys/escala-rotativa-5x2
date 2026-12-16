"""Testes da v2.50 (dados fictícios, com a mesma estrutura da loja real): o período selecionado vale para todas as telas,
cálculos e relatórios; escalas antigas continuam guardadas e consultáveis.
Cenário real reproduzido: dezembro inteiro gerado antes, depois nova geração de 13/12 a 31/12/2026; 23 e 24/12 sem folga; 25/12 feriado.
Uso: python -X utf8 testes/v250_testes.py   (sobe o servidor local sozinho)
"""
import os, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

def estado():
    ppl = [("Ger", "Gerente", "1"), ("Sub", "Sub Gerente", "2"), ("VA", "Vendedor", "1"), ("VB", "Vendedor", "2"), ("VC", "Vendedor", "1"), ("VD", "Vendedor", "2"),
           ("VE", "Vendedor", "2"), ("VF", "Vendedor", "1"), ("VG", "Vendedor", ""), ("CA", "Caixa", "1"), ("CB", "Caixa", "2")]
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "in": "08:00", "out": "18:00", "break": 96,
             "team": t, "admission": "2020-01-01", "vacations": []} for i, (n, r, t) in enumerate(ppl)]
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 6, "Caixa": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Caixa")], "configs": {"Local": cfg},
            "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "noOffDates": {"2026-12-23": True, "2026-12-24": True}, "_savedAt": "2026-12-16T12:00:00Z"}

def gerar(pg, ini, fim):
    pg.click('[data-tab="scale"]'); pg.fill('#periodStart', ini); pg.fill('#rangeEnd', fim); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(4000)

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", estado())
    pg.reload(); pg.wait_for_timeout(500)
    gerar(pg, "01/12/2026", "31/12/2026")           # escala antiga: mês inteiro (inclui a semana de 30/11)
    antiga8 = pg.evaluate("JSON.stringify(state.weeks['Local|2026-12-07'].rows)")
    gerar(pg, "13/12/2026", "31/12/2026")           # nova geração por cima
    st = pg.evaluate("state")
    check("C1 escalas antigas continuam guardadas (semana de 30/11 intacta; semana de 07/12 com o histórico)", "Local|2026-11-30" in st["weeks"] and json.dumps(st["weeks"]["Local|2026-12-07"].get("hist", {}).get("rows"), separators=(',', ':')) == antiga8.replace(' ', ''))
    lab = pg.evaluate("['2026-12-01','2026-12-05','2026-12-08','2026-12-12'].map(d=>dayState(d,getDaySchedule(d)).label)")
    check("C2 calendário: 01 a 12/12 'Fora do período' (antigas não aparecem)", lab == ["Fora do período"] * 4, str(lab))
    pg.click('[data-tab="month"]'); pg.evaluate("monthShown='2026-12';drawMonth()"); pg.wait_for_timeout(300)
    ms = pg.inner_text('#monthOpenSummary')
    check("C3 ajustes automáticos do mês sem as semanas de 30/11 e 07/12", "30/11/2026" not in ms and "07/12/2026" not in ms and "13/12/2026 a 31/12/2026" in ms, ms[:300])
    check("C4 contagem do mês só com dias do período", pg.evaluate("[...Array(12)].every((_,i)=>!getDaySchedule('2026-12-'+String(i+1).padStart(2,'0')).saved)"))
    au = pg.evaluate("(()=>{const r=auditEmp(state.employees[2],'2026-12-01','2026-12-31',schedCfg());return {min:r.days.map(d=>d.date).sort()[0],al:r.alerts.map(a=>a.date).sort()[0]||''}})()")
    check("C5 calculadora do mês só conta a partir de 13/12", au["min"] >= "2026-12-13" and (not au["al"] or au["al"] >= "2026-12-07"), str(au))
    pg.click('[data-tab="scale"]'); pg.fill('#periodStart', '13/12/2026'); pg.fill('#rangeEnd', '31/12/2026')
    with pg.expect_download() as dl: pg.click('#csvBtn')
    csv = open(dl.value.path(), encoding="utf-8-sig").read()
    check("C6 CSV de 13 a 31/12 sem datas anteriores", "/12/2026" in csv and not any(f'"{d:02d}/12/2026"' in csv for d in range(1, 13)))
    rep = pg.evaluate("reportData('2026-12-13','2026-12-31')")
    check("C7 impressão de 13 a 31/12: dias anteriores 'Fora do período'", "Fora do período" in rep)
    rep2 = pg.evaluate("reportData('2026-12-01','2026-12-31')")
    check("C8 impressão do mês inteiro (pedido): mostra também as escalas antigas de 01 a 12/12", rep2.count("Fora do período") == 0 and rep2.count("presentes") >= 31)
    # histórico sob demanda
    pg.click('[data-tab="month"]'); pg.check('#histToggle'); pg.wait_for_timeout(300)
    h = pg.evaluate("['2026-12-01','2026-12-08'].map(d=>getDaySchedule(d).saved)")
    check("C9 'Mostrar histórico' exibe as escalas antigas (01/12 e 08/12)", h == [True, True], str(h))
    pg.uncheck('#histToggle'); pg.wait_for_timeout(200)
    check("C10 desmarcar volta ao período selecionado", not pg.evaluate("getDaySchedule('2026-12-08').saved"))
    pg.click('[data-tab="scale"]'); pg.fill('#periodStart', '01/12/2026'); pg.fill('#rangeEnd', '31/12/2026'); pg.click('#viewPeriodBtn'); pg.wait_for_timeout(400)
    v = pg.evaluate("[state.lastPeriod.start,getDaySchedule('2026-12-01').saved,getDaySchedule('2026-12-08').saved,getDaySchedule('2026-12-15').saved]")
    check("C11 'Ver só este período' com o mês inteiro mostra o mês inteiro (antigas de 01–12 e novas de 13–31)", v == ["2026-12-01", True, True, True], str(v))
    pg.fill('#periodStart', '13/12/2026'); pg.fill('#rangeEnd', '31/12/2026'); pg.click('#viewPeriodBtn'); pg.wait_for_timeout(300)
    # 26/12 fechado para compensar
    pg.click('[data-tab="month"]'); pg.fill('#monthSpecialDate', '26/12/2026'); pg.press('#monthSpecialDate', 'Tab'); pg.wait_for_timeout(200)
    pg.select_option('#monthSpecialMode', 'comp'); pg.fill('#monthSpecialName', 'Compensação'); pg.click('#saveSpecialDate'); pg.wait_for_timeout(1200)
    d26 = pg.evaluate("[dayState('2026-12-26',getDaySchedule('2026-12-26')).label,getDaySchedule('2026-12-26').working.length]")
    check("C12 26/12 marcado como fechado para compensar: ninguém trabalha", d26[1] == 0 and "compensa" in d26[0].lower(), str(d26))
    # 23 e 24/12 sem folga: quem tinha o rodízio nesses dias é espalhado (sem amontoar na segunda)
    w21 = pg.evaluate("Object.values(state.weeks['Local|2026-12-21'].rows)")
    fol = [sum(1 for r in w21 if r[d] == "F") for d in range(7)]
    check("C13 semana de 21/12: ninguém de folga em 23 e 24/12 e folgas espalhadas entre seg e ter", fol[2] == 0 and fol[3] == 0 and abs(fol[0] - fol[1]) <= 2, str(fol))
    # v2.51 — fila do rodízio: dia bloqueado empurra para frente, na ordem
    pg2 = b.new_page(viewport={"width": 1366, "height": 900}); pg2.on("dialog", lambda d: d.accept()); pg2.on("pageerror", lambda e: errs.append(str(e)))
    pg2.goto(URL)
    pg2.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", estado())
    pg2.reload(); pg2.wait_for_timeout(500)
    gerar(pg2, "13/12/2026", "10/01/2027")
    q = pg2.evaluate("""()=>{const G=rotGroups(),dayOf=(w,g)=>{const r=state.weeks['Local|'+w].rows[G[g][0]];return r.slice(0,5).findIndex(x=>x==='F')};
      const W=['2026-12-14','2026-12-21','2026-12-28','2027-01-04'];return W.map(w=>G.map((_,g)=>dayOf(w,g)))}""")
    s14, s21, s28, s04 = q
    blocked = [g for g in range(5) if s14[g] in (1, 2)]          # grupos que, avançando 1 dia, cairiam em 23 e 24/12 (qua/qui)
    check("F1 semana de 21/12: ninguém de folga em 23 e 24/12", all(d not in (2, 3) for d in s21), str(s21))
    check("F2 grupos do dia 23/24 são empurrados e o feriado 25/12 é o descanso deles", all(s21[g] == 4 for g in blocked), f"bloqueados={blocked} 21/12={s21}")
    check("F3 semana de 28/12: a fila continua na ordem (todos andam 2 posições: os empurrados abrem a semana)", sorted(s28[g] for g in blocked) == [0, 1], f"28/12={s28}")
    check("F4 semana de 04/01: cada grupo avança 1 dia em relação a 28/12", all((s28[g] + 1) % 5 == s04[g] for g in range(5)), f"28/12={s28} 04/01={s04}")
    seis = pg2.evaluate("Object.values(state.weeks).flatMap(w=>Object.entries(w.rows).filter(([id,r])=>r.filter(x=>x==='T').length>5).map(([id])=>w.week))")
    check("F5 ninguém trabalha 6 dias em nenhuma semana", not seis, str(seis[:3]))
    # semana sem feriado com 1 dia bloqueado: aperta na própria semana e não desloca a fila
    pg2.evaluate("state.noOffDates['2027-08-11']=true")
    gerar(pg2, "02/08/2027", "22/08/2027")
    a = pg2.evaluate("""()=>{const G=rotGroups(),dayOf=(w,g)=>state.weeks['Local|'+w].rows[G[g][0]].slice(0,5).findIndex(x=>x==='F');return ['2027-08-02','2027-08-09','2027-08-16'].map(w=>G.map((_,g)=>dayOf(w,g)))}""")
    check("F6 semana sem feriado: ninguém de folga no dia bloqueado e ninguém trabalha 6 dias", all(d != 2 for d in a[1]) and all(d >= 0 for d in a[1]), str(a[1]))
    check("F7 semana seguinte volta ao rodízio normal (+1 dia por grupo em relação à semana anterior ao bloqueio, +2 semanas)", all((a[0][g] + 2) % 5 == a[2][g] for g in range(5)), str(a))
    pg2.close()
    check("C14 sem erros de JS", not errs, "; ".join(errs[:2]))
    b.close()

ok = sum(1 for _, r in results if r)
print(f"\n{ok}/{len(results)} verificações v2.50–2.51 aprovadas")
sys.exit(0 if ok == len(results) else 1)
