"""Testes da v2.59 (dados fictícios): datas da CCT 2026/2027 integradas e dias diferenciados em todas as telas e relatórios.
Natal como feriado nacional, 26/12/2026 como compensação (sem expediente), feriados municipais e compensações de Cornélio Procópio
aplicados sem clicar em "Aplicar", escalas salvas preservadas (só a célula da própria data muda, com cópia de segurança),
feriado na folga rotativa sem 3º DSR, e a distinção feriado × DSR × folga rotativa × compensação em grade, calendário,
quadro individual, impressão, CSV e relatório de horas.
Uso: python -X utf8 testes/v259_testes.py   (sobe o servidor local sozinho)
"""
import os, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

# Mesma base fictícia da v2.58 (10 pessoas, equipes 1 e 2, sábado longo/curto).
def dia(i, o, l1="", l2="", d1="", d2=""):
    sp = lambda x: x.split("-") if x else ["", ""]
    (a1, b1), (a2, b2), (c1, e1), (c2, e2) = sp(l1), sp(l2), sp(d1), sp(d2)
    return {"in": i, "out": o, "l1a": a1, "l1b": b1, "l2a": a2, "l2b": b2, "d1a": c1, "d1b": e1, "d2a": c2, "d2b": e2}

# Semana de sábado longo: 4 × 8h45 + 8h = 43 h (1 h acima). Semana de sábado curto: 4 × 9h15 + 5h (lanche de 15 min pago) = 42 h.
LONGA = [dia("08:00", "18:15", "11:00-12:30", "12:30-14:00")] * 5 + [dia("08:00", "17:00", "11:00-12:00", "12:00-13:00"), {}]
CURTA = [dia("08:00", "18:15", "11:00-12:00", "12:00-13:00")] * 5 + [dia("09:00", "14:00", "12:00-12:15", "12:00-12:15"), {}]

def estado():
    ppl = [("Gerente Um", "Gerente", "1"), ("Sub Dois", "Sub Gerente", "2"), ("Vend A", "Vendedor", "1"), ("Vend B", "Vendedor", "2"),
           ("Vend C", "Vendedor", "1"), ("Vend D", "Vendedor", "2"), ("Vend E", "Vendedor", "2"), ("Vend F", "Vendedor", "1"),
           ("Vend G", "Vendedor", "1"), ("Vend H", "Vendedor", "2")]
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "team": t, "sched": "store",
             "admission": "2020-01-01", "vacations": []} for i, (n, r, t) in enumerate(ppl)]
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 4}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6},
           "schedule": {"base": LONGA, "rot": {"on": True, "alt": CURTA}, "periods": []}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor")], "configs": {"Local": cfg},
            "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "_savedAt": "2026-12-16T12:00:00Z"}

def gerar(pg, ini, fim):
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', ini); pg.fill('#rangeEnd', fim); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(4500)

def carregar(pg, st):
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st)
    pg.reload(); pg.wait_for_timeout(900)

def recarregar(pg):
    pg.evaluate("async()=>{await savePersistent({offerPicker:false})}"); pg.reload(); pg.wait_for_timeout(1200)

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p)
    # ---------- E. Base vazia: nada é gravado no primeiro acesso ----------
    pe = b.new_context().new_page(); pe.goto(URL); pe.wait_for_timeout(900)
    E = pe.evaluate("[!!state.cctAuto&&Object.keys(state.cctAuto).length,localStorage.getItem('mundial_escalas_v2')]")
    check("E1 base vazia: nenhuma data aplicada nem gravada no primeiro acesso", not E[0] and not E[1], str(E)[:80]); pe.close()

    pg = b.new_page(viewport={"width": 1366, "height": 900})
    pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    carregar(pg, estado())

    v = pg.evaluate("[document.querySelector('meta[name=version]').content,document.title,document.querySelector('h1 .pill').textContent]")
    check("V1 versão 2.59 em meta, título e selo", v[0] >= "2.59" and v[0] in v[1] and v[0] in v[2], str(v))

    # ---------- A. Datas da CCT integradas (conferidas no PDF, cl. 28-A itens 1 e 3) ----------
    A = pg.evaluate("""()=>Object.fromEntries(['2026-12-25','2026-12-26','2027-01-01','2027-01-02','2027-02-08','2027-02-09','2027-02-15','2027-05-27','2026-12-24','2026-12-19'].map(d=>[d,[specialMode(d),holidayClosed(d),dayTypeLabel(d)]]))""")
    check("A1 Natal (25/12/2026) = feriado nacional, loja fechada", A["2026-12-25"][1] and A["2026-12-25"][2] == "Feriado nacional — Natal", str(A["2026-12-25"]))
    check("A2 26/12/2026 = compensação de horas, sem expediente", A["2026-12-26"][0] == "comp" and A["2026-12-26"][1] and "compensação" in A["2026-12-26"][2], str(A["2026-12-26"]))
    check("A3 08/02/2027 = compensação (segunda de Carnaval)", A["2027-02-08"][0] == "comp" and A["2027-02-08"][1], str(A["2027-02-08"]))
    check("A4 feriados municipais de Cornélio Procópio: 02/01, 09/02, 15/02 e 27/05/2027",
          all(A[d][0] == "holiday" and A[d][1] and "municipal" in A[d][2] for d in ["2027-01-02", "2027-02-09", "2027-02-15", "2027-05-27"]), str({d: A[d] for d in ["2027-01-02", "2027-02-09"]}))
    check("A5 01/01/2027 = feriado nacional", A["2027-01-01"][1] and "nacional" in A["2027-01-01"][2], str(A["2027-01-01"]))
    check("A6 24/12 e 19/12 seguem abertos (horário especial facultativo, não é fechamento)", not A["2026-12-24"][1] and not A["2026-12-19"][1], str([A["2026-12-24"], A["2026-12-19"]]))
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300); pg.evaluate("$('cctBox').open=true")
    cal = pg.inner_text('#cctBox')
    check("A7 calendário da CCT lista feriados nacionais (Natal, 01/01, Paixão 26/03, 21/04, 01/05, 07/09, 12/10) e municipais",
          all(x in cal for x in ["25/12/2026", "01/01/2027", "26/03/2027", "21/04/2027", "01/05/2027", "07/09/2027", "12/10/2027", "02/01/2027", "26/12/2026"]) and "Feriado nacional" in cal, cal[:200])
    check("A8 calendário: nenhum botão “Aplicar” pendente para feriados e compensações", pg.locator('[data-cct]').count() == 0, str(pg.locator('[data-cct]').count()))

    # ---------- G. Geração: feriado na folga sem 3º DSR; 26/12 sem expediente ----------
    gerar(pg, "14/12/2026", "03/01/2027")
    G = pg.evaluate("""()=>{const w=state.weeks['Local|2026-12-21'],E=state.employees;
      return {maxF:Math.max(...E.map(e=>w.rows[e.id].filter(x=>x==='F').length)),natal:[...new Set(E.map(e=>w.rows[e.id][4]))],s26:[...new Set(E.map(e=>w.rows[e.id][5]))],
      iss:Object.values(state.weeks).reduce((n,w)=>n+evaluate(w.rows,'Local',w.week).issues.length,0)}}""")
    check("G1 feriado na folga não gera 3º DSR (no máximo 2 F na semana do Natal)", G["maxF"] <= 2, str(G))
    check("G2 25/12: ninguém trabalha; 26/12: todos sem expediente (H)", "T" not in G["natal"] and G["s26"] == ["H"], str(G))
    check("G3 escalas sem bloqueio de integridade", G["iss"] == 0, str(G["iss"]))

    # ---------- P. Escala salva antes da 2.59: só a célula da data muda ----------
    P0 = pg.evaluate("""async()=>{const k='Local|2026-12-21',w=state.weeks[k],E=state.employees;
      E.forEach(e=>w.rows[e.id][5]='T');w.manual=[];state.specialModes['2026-12-26']='info';delete state.cctAuto['2026-12-26'];
      const k2='Local|2026-12-28',w2=state.weeks[k2];E.forEach(e=>w2.rows[e.id][5]='T');w2.to='2026-12-31';w2.hist={rows:JSON.parse(JSON.stringify(w2.rows))};w2.manual=[];
      state.specialModes['2027-01-02']='info';delete state.localHolidays['2027-01-02'];delete state.cctAuto['2027-01-02'];
      delete (state.weekRepairBackups||{})[k];
      await savePersistent({offerPicker:false});return {r21:JSON.stringify(w.rows),r28:JSON.stringify(w2.rows)}}""")
    pg.reload(); pg.wait_for_timeout(1200)
    P = pg.evaluate("""()=>{const w=state.weeks['Local|2026-12-21'],w2=state.weeks['Local|2026-12-28'],E=state.employees;
      return {r21:JSON.stringify(w.rows),r28:JSON.stringify(w2.rows),h28:[...new Set(E.map(e=>w2.hist.rows[e.id][5]))],m21:(w.manual||[]).map(m=>m.desc).join('|'),m28:(w2.manual||[]).map(m=>m.desc).join('|'),
      bk:!!state.weekRepairBackups?.['Local|2026-12-21'],bkT:[...new Set(E.map(e=>state.weekRepairBackups['Local|2026-12-21'].original.rows[e.id][5]))],
      ok:[w,w2].map(x=>weekIsValidNow(x)),m26:specialMode('2026-12-26'),st:w.status}}""")
    exp21 = json.loads(P0["r21"]); [r.__setitem__(5, "H") for r in exp21.values()]
    exp28 = json.loads(P0["r28"]); [r.__setitem__(5, "H") for r in exp28.values()]
    check("P1 semana salva de 21/12: só 26/12 passa de “Trabalha” para sem expediente; rodízio e demais dias iguais", json.loads(P["r21"]) == exp21 and P["m26"] == "comp")
    check("P2 cópia de segurança da semana guardada antes da mudança (com o “Trabalha” original)", P["bk"] and P["bkT"] == ["T"], str(P["bkT"]))
    check("P3 registro da mudança na semana (v2.59, CCT cl. 28-A)", "v2.59: 26/12/2026" in P["m21"] and "demais dias sem alteração" in P["m21"], P["m21"][:120])
    check("P4 semana com datas guardadas da geração anterior (hist): 02/01 corrigido nas duas cópias, nada regerado",
          json.loads(P["r28"]) == exp28 and P["h28"] == ["H"] and "v2.59: 02/01/2027" in P["m28"], str(P["h28"]))
    check("P5 semanas continuam válidas (não são geradas de novo)", P["ok"] == [True, True] and P["st"] == "planejada", str(P["ok"]))
    pg.evaluate("async()=>{state.specialModes['2026-12-26']='info';await savePersistent({offerPicker:false})}"); pg.reload(); pg.wait_for_timeout(1000)
    check("P6 se o gestor desfizer a data, ela não volta sozinha", pg.evaluate("specialMode('2026-12-26')") == "info")
    pg.evaluate("async()=>{state.specialModes['2026-12-26']='comp';await savePersistent({offerPicker:false})}"); pg.reload(); pg.wait_for_timeout(1000)
    Q = pg.evaluate("""async()=>{state.specialModes['2027-02-15']='all';delete state.localHolidays['2027-02-15'];delete state.cctAuto['2027-02-15'];await savePersistent({offerPicker:false});return 1}""")
    pg.reload(); pg.wait_for_timeout(1000)
    check("P7 regra que o gestor já definiu para a data (ex.: todos trabalham) é respeitada", pg.evaluate("specialMode('2027-02-15')") == "all")

    # ---------- R. Telas e relatórios distinguem feriado, DSR, folga rotativa e compensação ----------
    pg.evaluate("async()=>{state.lastPeriod={start:'2026-12-14',end:'2027-01-03'};$('periodStart').value='14/12/2026';$('rangeEnd').value='03/01/2027';await savePersistent({offerPicker:false})}")
    pg.reload(); pg.wait_for_timeout(1000)
    K = pg.evaluate("""()=>{const E=state.employees,w=state.weeks['Local|2026-12-21'],f=E.find(e=>w.rows[e.id][4]==='F'),h=E.find(e=>w.rows[e.id][4]==='H'),wd=E.find(e=>w.rows[e.id].slice(0,4).includes('F'));
      const d=wd?'2026-12-2'+(1+w.rows[wd.id].indexOf('F')):null;
      return {f:!!f&&restKind('F','2026-12-25').t,h:!!h&&restKind('H','2026-12-25').t,c:restKind('H','2026-12-26').t,dsr:restKind('F','2026-12-27').t,rot:d&&restKind('F',d).t,hasF:!!f,hasH:!!h}}""")
    check("R1 Natal: quem tinha a folga rotativa aparece como feriado que coincidiu com a folga (sem 3º DSR); os demais como feriado",
          K["hasF"] and "coincidiu com a folga rotativa" in K["f"] and "não gera 3º DSR" in K["f"] and K["h"] == "Feriado nacional — Natal", str(K))
    check("R2 compensação, DSR (domingo) e folga rotativa com nomes próprios",
          K["c"] == "Fechamento para compensação de horas" and K["dsr"] == "DSR (domingo)" and K["rot"] == "Folga rotativa (segundo dia de folga)", str(K))
    # CSV
    pg.evaluate("()=>{window._csv=null;window.download=(n,c)=>window._csv=c}")
    pg.evaluate("showTab('scale')"); pg.evaluate("$('csvBtn').click()")
    csv = pg.evaluate("window._csv") or ""
    lin = [l.split('";"') for l in csv.splitlines()[1:]]
    by = lambda d: [x[4] for x in lin if x[0].strip('"﻿') == d]
    n = pg.evaluate("state.employees.length")
    check("R3 CSV: todos aparecem no Natal (ninguém some), com Feriado e Feriado na folga rotativa",
          len(by("25/12/2026")) == n and all(s.startswith("Feriado nacional — Natal") for s in by("25/12/2026")) and any("coincidiu" in s for s in by("25/12/2026")), str(by("25/12/2026"))[:200])
    check("R4 CSV: 26/12 = Compensação; domingo = DSR; coluna “Data especial”",
          by("26/12/2026") == ["Fechamento para compensação de horas"] * n and set(by("27/12/2026")) == {"DSR (domingo)"} and "Data especial" in csv.splitlines()[0], str(by("26/12/2026"))[:120])
    # Impressão
    t = pg.evaluate("()=>{const d=document.createElement('div');d.innerHTML=reportData('2026-12-14','2027-01-03');return [...d.querySelectorAll('.report-cell')].map(c=>c.innerText.replace(/\\n/g,' '))}")
    c25 = next((x for x in t if x.startswith("25 ")), ""); c26 = next((x for x in t if x.startswith("26 ")), "")
    check("R5 impressão: 25/12 “feriado nacional”; 26/12 “compensação de horas”", "feriado nacional" in c25 and "compensação de horas" in c26 and "feriado" not in c26.split("⚑")[-1].replace("Compensação de horas de dezembro", ""), f"{c25} | {c26}")
    # Calendário: quadro individual e detalhe do dia
    pg.evaluate("showTab('month')"); pg.evaluate("monthShown='2026-12';selectedMonthDay='2026-12-25';drawMonth()"); pg.wait_for_timeout(400)
    L = pg.evaluate("[...new Set([...document.querySelectorAll('.month-person .person-day[title]')].map(x=>x.textContent))].sort().join('')")
    det = pg.inner_text('#monthDayDetails')
    check("R6 quadro individual: letras T, F (folga rotativa), D (DSR), H (feriado) e C (compensação)", all(x in L for x in "TFDHC"), L)
    check("R7 detalhe de 25/12: feriado nacional e folga rotativa no feriado sem 3º DSR", "Feriado nacional — Natal" in det and "Sem expediente para toda a equipe" in det and "Não há folguistas" in det, det[:200])
    pg.evaluate("selectedMonthDay='2026-12-26';drawMonth()"); det2 = pg.inner_text('#monthDayDetails')
    check("R8 detalhe de 26/12: compensação de horas, sem expediente", "Fechado — compensação de horas" in det2 and "Sem expediente para toda a equipe" in det2, det2[:200])
    # Grade da semana
    pg.evaluate("showTab('scale')"); pg.evaluate("setSelectedDate('2026-12-25');loadWeek()"); pg.wait_for_timeout(500)
    hd = pg.inner_text('#scheduleHead'); bd = pg.evaluate("[...document.querySelectorAll('#scheduleBody select option:checked')].map(o=>o.textContent).join('|')")
    check("R9 grade da semana: cabeçalho com Natal e compensação; células “Folga • no feriado” e “Compensação • sem expediente”",
          "Feriado nacional — Natal" in hd and "Fechado — compensação de horas" in hd and "Feriado (na folga rotativa)" in bd and "Fechamento p/ compensação" in bd, hd[:160])
    # Relatório de horas
    pg.evaluate("showTab('conf')"); pg.evaluate("$('jMonth').value='2026-12';renderJornada()"); pg.wait_for_timeout(500)
    jr = pg.evaluate("$('jornadaResult').textContent")  # detalhes por pessoa ficam recolhidos
    check("R10 relatório de horas: feriado na folga rotativa e compensação contados à parte", "Feriado na folga rotativa" in jr and "Fechamento para compensação de horas" in jr, jr[:160])

    check("Z1 sem erros de JavaScript", not errs, str(errs)[:200])
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.59 aprovadas")
sys.exit(0 if ok == len(results) else 1)
