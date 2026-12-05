import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright
import json,sys
VAC=len(sys.argv)>1 and sys.argv[1]=="ferias"
people=[("Silvania","Gerente","1","2012-03-01"),("Vend A","Vendedor","1","2019-05-10"),("Vend B","Vendedor","1","2021-02-01"),("Vend C","Vendedor","1","2023-08-15"),("Layane","Vendedor","1","2026-10-04"),
        ("Paula","Sub Gerente","2","2016-07-01"),("Vend D","Vendedor","2","2020-01-20"),("Vend E","Vendedor","2","2024-03-11"),("Novata","Vendedor","2","2026-11-20"),
        ("Kai","Caixa","",""),("Elvira","Caixa","",""),("Margareth","Escritório","",""),("Toninho","Ótico","",""),("Ótico 2","Ótico","",""),("Ourives 1","Ourives","",""),("Ourives 2","Ourives","",""),("Relojoeiro","Relojoeiro","","")]
emps=[{"id":f"e{i}","name":n,"store":"Local","role":r,"hours":42,"days":5,"in":"08:00","out":"18:00","break":96,"team":t,"admission":a,"vacations":([{"start":"2026-12-14","end":"2026-12-27"}] if (VAC and n=="Vend A") else [])} for i,(n,r,t,a) in enumerate(people)]
mins={"Gerente":1,"Vendedor":5,"Caixa":1,"Escritório":1,"Ótico":1,"Relojoeiro":0,"Ourives":1,"Sub Gerente":0}
st={"employees":emps,"roles":[{"name":r,"group":"individual"} for r in mins],"configs":{"Local":{"open":[True]*6+[False],"minimum":mins,"maxOff":0,"block":True,"legalLimit":"42"}},"weeks":{},"_savedAt":"2026-12-04T12:00:00Z"}
info={e["id"]:e for e in emps}
def novice(e,date): return e["admission"]>="2026-06-04" and date < {"2026-10-04":"2027-04-04","2026-11-20":"2027-05-20"}.get(e["admission"],"0")
import datetime as dt
servidor()
with sync_playwright() as p:
    b=abrir_navegador(p);pg=b.new_page(viewport={"width":1366,"height":900});pg.on("dialog",lambda d:d.accept());errs=[];pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(URL);pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}",st);pg.reload();pg.wait_for_timeout(500)
    print("Painel dos times:\n ",pg.inner_text('#teamsBoard').replace('\n',' | ')[:600])
    pg.click('[data-tab="scale"]');pg.fill('#periodStart','01/12/2026');pg.fill('#rangeEnd','31/01/2027');pg.click('#generatePeriod');pg.wait_for_selector('#legalDisclaimer[open]');pg.click('#legalConfirm');pg.wait_for_timeout(2500)
    print("\nAVISO:\n"+pg.inner_text('#periodNotice'))
    data=json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))
    holidays={"2026-12-25","2027-01-01"}
    probs=[];coinc=0
    for w in sorted(data["weeks"].values(),key=lambda x:x["week"]):
        base=dt.date.fromisoformat(w["week"])
        for d in range(6):
            date=(base+dt.timedelta(days=d)).isoformat()
            if date in holidays: continue
            for t in ("1","2"):
                mem=[k for k,e in info.items() if e["team"]==t]
                ab=[k for k in mem if w["rows"][k][d] in "FV"]
                if len(ab)>1: coinc+=1; probs.append((date,f"Time {t} ausentes",[info[k]["name"]+":"+w["rows"][k][d] for k in ab]))
                work=[k for k in mem if w["rows"][k][d]=="T"]
                if work and all(novice(info[k],date) for k in work): probs.append((date,f"Time {t} só novatas"))
            g=[k for k in info if info[k]["role"] in("Gerente","Sub Gerente") and w["rows"][k][d]=="F"]
            if len(g)>1: probs.append((date,"gerência folga junta"))
        for k,row in w["rows"].items():
            e=info[k]
            if VAC and e["name"]=="Vend A":
                continue
            if row.count("F")!=2 or row.count("T")+row.count("H")!=5: probs.append((w["week"],"5x2",e["name"],"".join(row)))
    va=[ (w["week"],"".join(w["rows"]["e1"])) for w in sorted(data["weeks"].values(),key=lambda x:x["week"]) if "V" in w["rows"]["e1"]]
    print(f"\nSemanas salvas: {len(data['weeks'])} | dias com 2 ausentes no mesmo time: {coinc}")
    print("Coincidências/problemas (com férias no time são esperadas e devem estar explicadas no aviso):",probs[:8] or "nenhum")
    if VAC: print("Linhas da Vend A (férias):",va)
    print("Erros JS:",errs)
    pg.click('[data-tab="team"]');pg.locator('#teamsPanel').screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)),"capturas",f"v235_times{'_ferias' if VAC else ''}.png"))
    pg.click('[data-tab="month"]');pg.evaluate("monthShown='2026-12';monthView='grid';drawMonth()");pg.wait_for_timeout(300);pg.locator('.month-main').screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)),"capturas",f"v235_cal{'_ferias' if VAC else ''}.png"))
    b.close()
