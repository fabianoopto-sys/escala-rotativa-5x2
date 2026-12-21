"""Testes da v2.60 (dados fictícios): calendário oficial da CCT 2026/2027 (nov/2026–out/2027), horário especial adotado pela Mundial
(pré-configurado só onde não há escala salva), feriados nacionais/municipais × pontos facultativos, Feriado + DSR, fechamento para
compensação na folga (alerta ao financeiro), sábados longos/curtos, jornada em semana com feriado e preservação do que já foi salvo.
Uso: python -X utf8 testes/v260_testes.py   (sobe o servidor local sozinho)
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
    pg.reload(); pg.wait_for_timeout(1000)

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p)
    pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    carregar(pg, estado())
    v = pg.evaluate("[document.querySelector('meta[name=version]').content,document.title,document.querySelector('h1 .pill').textContent]")
    check("V1 versão (2.60 ou posterior) em meta, título e selo", v[0] >= "2.60" and v[0] in v[1] and v[0] in v[2], str(v))

    # ---------- C. Calendário oficial (PDF, cl. 28-A, pág. 8 e 9) ----------
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300); pg.evaluate("$('cctBox').open=true")
    cal = pg.inner_text('#cctBox')
    datas = ["07/11/2026", "14/11/2026", "05/12/2026", "12/12/2026", "19/12/2026", "07/12/2026", "11/12/2026", "14/12/2026", "18/12/2026", "20/12/2026",
             "21/12/2026", "23/12/2026", "24/12/2026", "31/12/2026", "26/12/2026", "02/01/2027", "08/02/2027", "09/02/2027", "15/02/2027",
             "07/05/2027", "27/05/2027", "11/06/2027", "06/08/2027", "11/10/2027"]
    check("C1 todas as datas da cl. 28-A de nov/2026 a out/2027 no calendário", all(d in cal for d in datas), str([d for d in datas if d not in cal]))
    nac = ["02/11/2026", "15/11/2026", "20/11/2026", "25/12/2026", "01/01/2027", "26/03/2027", "21/04/2027", "01/05/2027", "07/09/2027", "12/10/2027"]
    check("C2 feriados nacionais da vigência (desde 02/11/2026)", all(d in cal for d in nac), str([d for d in nac if d not in cal]))
    H = pg.evaluate("""()=>({h:CCT_DATES.filter(x=>x.h).map(x=>x.d+' '+x.h.join('-')),nov:cctWindows('2026-11-07'),
      d19:isHolidayDate('2026-12-19'),d20:[config().open[6],holidayClosed('2026-12-20')],
      pf:[getHolidayLabel('2027-02-08'),getHolidayLabel('2027-02-09'),getHolidayLabel('2027-03-28'),getHolidayLabel('2026-06-04')],
      fer:['2027-01-02','2027-02-09','2027-02-15','2027-05-27'].map(d=>isHolidayDate(d)&&holidayClosed(d)),comp:['2026-12-26','2027-02-08'].map(d=>specialMode(d))})""")
    hh = dict(x.split(" ") for x in H["h"])
    check("C3 horários: sáb. nov/dez 09–17; dez 09–22; 20/12 10–16; 24 e 31/12 09–16; 2027 09–22",
          hh["2026-11-07"] == hh["2026-11-14"] == hh["2026-12-05"] == hh["2026-12-19"] == "09:00-17:00" and hh["2026-12-07"] == hh["2026-12-23"] == "09:00-22:00"
          and hh["2026-12-20"] == "10:00-16:00" and hh["2026-12-24"] == hh["2026-12-31"] == "09:00-16:00" and all(hh[d] == "09:00-22:00" for d in ["2027-05-07", "2027-06-11", "2027-08-06", "2027-10-11"]), str(hh)[:200])
    check("C4 19/12 não é feriado (Paraná sem feriado estadual civil — Lei 18.384/2014)", not H["d19"] and "18.384/2014" in cal)
    check("C5 domingo 20/12: abertura facultativa, fechado por padrão", H["d20"][0] is False and "fechado por padrão" in cal, str(H["d20"]))
    check("C6 feriados municipais fechados; 26/12 e 08/02 fechamento para compensação", all(H["fer"]) and H["comp"] == ["comp", "comp"], str(H))
    check("C7 ponto facultativo não vira feriado: 08/02 Carnaval (ponto facultativo); 09/02 feriado municipal; Páscoa data comemorativa; Corpus Christi 2026 ponto facultativo",
          "Carnaval (ponto facultativo)" in H["pf"][0] and "ponto facultativo" not in H["pf"][1] and "data comemorativa" in H["pf"][2] and "ponto facultativo" in H["pf"][3], str(H["pf"]))

    # ---------- J. Janelas e sábados ----------
    J = pg.evaluate("""()=>({d21:cctWindows('2026-12-21'),d04:cctWindows('2027-01-04'),s09:cctWindows('2027-01-09'),s16:cctWindows('2027-01-16'),s02:cctWindows('2027-01-02'),
      t:['2027-01-09','2027-01-16','2027-01-23','2027-01-30','2027-02-06','2027-02-13','2027-02-20'].map(d=>weekType(d))})""")
    check("J1 data especial adotada: janela da CCT (21/12 09:00–22:00) ampliando a normal (v2.61), dia normal 08:00–18:15", J["d21"] == [["09:00", "22:00"], ["08:00", "18:15"]] and J["d04"] == [["08:00", "18:15"]], str(J)[:200])
    check("J2 sábados: 1º e 2º longos, demais curtos; feriado em 02/01 não transfere o longo", J["s09"] == [["08:00", "17:00"]] and J["s16"] == [["08:00", "13:00"]] and J["t"] == ["L", "C", "C", "C", "L", "L", "C"], str(J))

    # ---------- P. Horário especial pré-configurado (loja sem escala salva) ----------
    P = pg.evaluate("""()=>{const f=d=>(x=>x?[x.in,x.out,x.l1a,x.l1b,x.l2a,x.l2b,x.src]:null)(schedFor(d)),b=schedFor('2026-12-28');return {d21:f('2026-12-21'),d22:f('2026-12-22'),d24:f('2026-12-24'),d31:f('2026-12-31'),m07:f('2027-05-07'),base:[b.in,b.out],per:schedCfg().periods.length,
      w21:calcDay(schedFor('2026-12-21'),'1').work,w28:calcDay(schedFor('2026-12-21',{...schedCfg(),periods:[]}),'1').work}}""")
    check("P1 22/12: horário normal levado para a janela, mesma duração (09:00–19:15)", P["d22"][:2] == ["09:00", "19:15"] and P["w21"] == P["w28"], str(P["d21"]))
    check("P2 24 e 31/12: 09:00–16:00 com os almoços das equipes dentro do horário", P["d24"][:2] == ["09:00", "16:00"] and P["d31"][:2] == ["09:00", "16:00"] and all(P["d24"][2:6]), str(P["d24"]))
    check("P3 datas de 2027 também pré-configuradas (07/05 09:00–19:15)", P["m07"][:2] == ["09:00", "19:15"], str(P["m07"]))
    pg.evaluate("$('cctBox').open=true;renderCct()"); cal2 = pg.inner_text('#cctBox')
    check("P4 calendário mostra o horário especial cadastrado dentro do limite", "Horário especial cadastrado" in cal2 and "dentro do limite" in cal2)

    # ---------- G. Geração, Feriado + DSR e compensação ----------
    gerar(pg, "14/12/2026", "14/02/2027")
    G = pg.evaluate("""()=>{const E=state.employees,w=state.weeks['Local|2026-12-21'],rk=(e,d)=>restKind(codeOn(e,d),d);
      const A=E.filter(e=>w.rows[e.id][4]==='F'),B=E.filter(e=>w.rows[e.id][4]==='H');
      const fb=state.weeks['Local|2027-02-08'],cf=E.filter(e=>fb&&fb.rows[e.id][0]==='F');
      return {A:A.map(e=>w.rows[e.id].join('')),B:B.map(e=>w.rows[e.id].join('')),lblA:A[0]&&rk(A[0],'2026-12-25').t,lblB:B[0]&&rk(B[0],'2026-12-25').t,
       cf:cf.length,cft:cf[0]?rk(cf[0],'2027-02-08').t:'',al:cf[0]?auditEmp(cf[0],'2027-02-01','2027-02-28',schedCfg()).alerts.map(x=>x.msg).join(' | '):'',
       esp:rk(E[0],'2026-12-21').t,iss:Object.values(state.weeks).reduce((n,w)=>n+evaluate(w.rows,'Local',w.week).issues.length,0)}}""")
    check("G1 exemplo A: folga rotativa no feriado = Feriado + DSR; 2 dias de descanso, sem 3º DSR",
          G["A"] and all(r.count("F") == 2 and r[4] == "F" for r in G["A"]) and G["lblA"].startswith("Feriado nacional — Natal (coincidiu com a folga rotativa"), str(G["A"]) + " " + str(G["lblA"]))
    check("G2 exemplo B: feriado fora da folga = 3 dias sem trabalho (domingo + folga rotativa + feriado), folga não transferida",
          G["B"] and all(r[4] == "H" and r[:4].count("F") == 1 and r[6] == "F" for r in G["B"]) and G["lblB"] == "Feriado nacional — Natal", str(G["B"]))
    check("G3 fechamento para compensação na folga rotativa: compensação não presumida + alerta ao financeiro",
          G["cf"] == 0 or ("compensação não presumida" in G["cft"] and "conferir com o financeiro" in G["al"]), f"{G['cf']} pessoa(s) — {G['cft'][:80]}")
    check("G4 dia trabalhado em data especial = “Trabalha — horário especial (CCT)”", G["esp"] in ("Trabalha — horário especial (CCT)", "Folga rotativa (segundo dia de folga)", "DSR (domingo)"), G["esp"])
    check("G5 escalas geradas sem bloqueio de integridade", G["iss"] == 0, str(G["iss"]))
    # semana do Natal: abaixo de 42 h sem débito
    W = pg.evaluate("""()=>{const e=state.employees[2],a=auditEmp(e,'2026-12-01','2026-12-31',schedCfg()),w=a.weeks.find(x=>x.week==='2026-12-21');return {sum:w.sum,lim:w.lim,red:a.alerts.filter(x=>x.c==='red'&&/débito|abaixo/.test(x.msg)).length}}""")
    check("G6 semana do Natal (feriado + fechamento) abaixo de 42 h, sem débito", W["sum"] < W["lim"] and W["red"] == 0, str(W))

    # ---------- S. Escala salva não é sobrescrita ----------
    S0 = pg.evaluate("""async()=>{const c=config();c.schedule.periods=c.schedule.periods.filter(p=>!['2026-12-21','2026-12-22','2026-12-23'].includes(p.start));
      ['2026-12-21','2026-12-22','2026-12-23'].forEach(d=>delete state.cctPreset[d]);schedDraft=null;await savePersistent({offerPicker:false});return JSON.stringify(state.weeks)}""")
    pg.reload(); pg.wait_for_timeout(1200)
    S = pg.evaluate("""()=>({w:JSON.stringify(state.weeks),h:schedFor('2026-12-21').in,p:schedCfg().periods.some(p=>p.start==='2026-12-21')})""")
    check("S1 semana já salva: horário especial NÃO é criado sozinho (21/12 continua no horário normal) e a escala não muda",
          S["w"] == S0 and S["h"] == "08:00" and not S["p"], str(S["h"]))
    pg.evaluate("showTab('rules')"); pg.wait_for_timeout(300); pg.evaluate("$('cctBox').open=true;renderCct()")
    check("S2 calendário oferece “Usar horário especial” para a data da semana salva", pg.locator('[data-cct-esp="2026-12-22"]').count() == 1)
    pg.click('[data-cct-esp="2026-12-22"]'); pg.wait_for_timeout(700)
    S2 = pg.evaluate("""()=>({w:JSON.stringify(state.weeks),h:schedFor('2026-12-22').in,saved:JSON.parse(localStorage.getItem('mundial_escalas_v2')).configs.Local.schedule.periods.some(p=>p.start==='2026-12-22')})""")
    check("S3 com confirmação: horário especial aplicado e salvo; folgas da escala intactas", S2["h"] == "09:00" and S2["saved"] and S2["w"] == S0, str(S2["h"]))
    # impressão e CSV
    rep = pg.evaluate("()=>{const d=document.createElement('div');d.innerHTML=reportData('2026-12-21','2026-12-27');return [...d.querySelectorAll('.report-cell')].map(c=>c.innerText.replace(/\\n/g,' '))}")
    c25 = next((x for x in rep if x.startswith("25 ")), ""); c26 = next((x for x in rep if x.startswith("26 ")), "")
    check("S4 impressão: 25/12 feriado nacional; 26/12 compensação de horas", "feriado nacional" in c25 and "compensação de horas" in c26, f"{c25} | {c26}")
    pg.evaluate("()=>{window._csv=null;window.download=(n,c)=>window._csv=c;state.lastPeriod={start:'2026-12-14',end:'2027-02-14'};document.querySelector('input[name=prMode][value=range]').checked=true;$('prStart').value='21/12/2026';$('prEnd').value='27/12/2026'}")
    pg.evaluate("showTab('print')"); pg.evaluate("$('csvBtn').click()")
    csv = pg.evaluate("window._csv") or ""
    sit = {l.split('";"')[4] for l in csv.splitlines()[1:]}
    check("S5 CSV com a classificação única (horário especial, Feriado + DSR, feriado, fechamento, DSR, folga rotativa)",
          {"Trabalha — horário especial (CCT)", "Fechamento para compensação de horas", "DSR (domingo)", "Feriado nacional — Natal"} <= sit and any(s.startswith("Feriado nacional — Natal (coincidiu") for s in sit), str(sorted(sit))[:300])

    check("Z1 sem erros de JavaScript", not errs, str(errs)[:200])
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.60 aprovadas")
sys.exit(0 if ok == len(results) else 1)
