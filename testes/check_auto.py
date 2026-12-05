import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright
import json
team=[("Silvania","Gerente"),("Paula","Sub Gerente")]+[(f"Vend{i}","Vendedor") for i in range(1,7)]+[("Kai","Caixa"),("Elvira","Caixa"),("Margareth","Escritório"),("Toninho","Ótico"),("Ótico2","Ótico"),("Ourives1","Ourives"),("Ourives2","Ourives"),("Relojoeiro1","Relojoeiro")]
emps=[{"id":f"e{i}","name":n,"store":"Local","role":r,"hours":42,"days":5,"in":"08:00","out":"18:00","break":96} for i,(n,r) in enumerate(team)]
mins={"Gerente":1,"Vendedor":5,"Caixa":1,"Escritório":1,"Ótico":1,"Relojoeiro":0,"Ourives":1,"Sub Gerente":0}
st={"employees":emps,"roles":[{"name":r,"group":"individual"} for r in mins],"configs":{"Local":{"open":[True]*6+[False],"minimum":mins,"maxOff":0,"block":True,"legalLimit":"42"}},"weeks":{},"_savedAt":"2026-12-03T12:00:00Z"}
role={e["id"]:e["role"] for e in emps}
servidor()
with sync_playwright() as p:
    b=abrir_navegador(p);pg=b.new_page(viewport={"width":1366,"height":900});pg.on("dialog",lambda d:d.accept());errs=[];pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(URL);pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}",st);pg.reload();pg.wait_for_timeout(400)
    print("Chave ajuste automático marcada:",pg.is_checked('#autoAdjust'))
    print("Regras detectadas:",pg.inner_text('#autoAdjustInfo').replace('\n',' | '))
    pg.click('[data-tab="scale"]');pg.fill('#periodStart','01/12/2026');pg.fill('#rangeEnd','31/01/2027');pg.click('#generatePeriod');pg.wait_for_selector('#legalDisclaimer[open]');pg.click('#legalConfirm');pg.wait_for_timeout(1500)
    print("\nAVISO APÓS GERAR:\n"+pg.inner_text('#periodNotice'))
    data=json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))
    probs=[];minVend=99;minVendHol=99;escZero=0
    for w in data["weeks"].values():
        for eid,row in w["rows"].items():
            if row.count("F")!=2 or row.count("T")+row.count("H")!=5: probs.append(("5x2",w["week"],eid))
        for d in range(6):
            work=[eid for eid,row in w["rows"].items() if row[d]=="T"]
            if not work: continue
            mg=[x for x in work if role[x] in("Gerente","Sub Gerente")]
            if not mg: probs.append(("sem gerência",w["week"],d))
            offmg=[eid for eid,row in w["rows"].items() if row[d]=="F" and role[eid] in("Gerente","Sub Gerente")]
            if len(offmg)>1: probs.append(("gerência folga junta",w["week"],d))
            v=sum(1 for x in work if role[x]=="Vendedor")
            if w["week"] in("2026-12-21","2026-12-28"): minVendHol=min(minVendHol,v)
            else: minVend=min(minVend,v)
            if not any(role[x]=="Escritório" for x in work): escZero+=1
            for r in("Caixa","Ótico","Ourives"):
                if not any(role[x]==r for x in work): probs.append((f"sem {r}",w["week"],d))
    print(f"\nSemanas salvas: {len(data['weeks'])} | problemas: {probs or 'nenhum'}")
    print(f"Vendedores em serviço — mínimo nas semanas normais: {minVend}; nas semanas de Natal/Ano-Novo: {minVendHol}")
    print(f"Dias sem Escritório (folga da Margareth): {escZero} | erros JS: {errs}")
    b.close()
