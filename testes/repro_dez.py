"""Reproduz a equipe das fotos de 03/12/2026 (16 pessoas, 42 h, 8h-18h, 1h36)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright
import json,sys
team=[("Silvania","Gerente"),("Paula","Sub Gerente"),("Bruna","Vendedor"),("Jordana","Vendedor"),("Vend3","Vendedor"),("Vend4","Vendedor"),("Vend5","Vendedor"),("Vend6","Vendedor"),
      ("Kai","Caixa"),("Elvira","Caixa"),("Margareth","Escritório"),("Toninho","Ótico"),("Otico2","Ótico"),("Ourives1","Ourives"),("Ourives2","Ourives"),("Relojoeiro1","Relojoeiro")]
emps=[{"id":f"e{i}","name":n,"store":"Local","role":r,"hours":42,"days":5,"in":"08:00","out":"18:00","break":96} for i,(n,r) in enumerate(team)]
mins={"Gerente":1,"Vendedor":5,"Caixa":1,"Escritório":1,"Ótico":1,"Relojoeiro":0,"Ourives":1,"Sub Gerente":0}
st={"employees":emps,"roles":[{"name":r,"group":"individual"} for r in mins],"configs":{"Local":{"open":[True]*6+[False],"minimum":mins,"maxOff":0,"block":True,"legalLimit":"42"}},"weeks":{},"_savedAt":"2026-12-03T12:00:00Z"}
if len(sys.argv)>1: st["configs"]["Local"]["minimum"].update(json.loads(sys.argv[1]))
if len(sys.argv)>2: st["configs"]["Local"]["coverBy"]=json.loads(sys.argv[2])
servidor()
with sync_playwright() as p:
    b=abrir_navegador(p);pg=b.new_page(viewport={"width":1366,"height":900});pg.on("dialog",lambda d:d.accept());errs=[];pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(URL);pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}",st);pg.reload();pg.wait_for_timeout(400)
    pg.click('[data-tab="scale"]');pg.fill('#periodStart','01/12/2026');pg.fill('#rangeEnd','31/12/2026');pg.click('#generatePeriod');pg.wait_for_selector('#legalDisclaimer[open]');pg.click('#legalConfirm');pg.wait_for_timeout(1200)
    print("AVISO:\n",pg.inner_text('#periodNotice')[:1500])
    data=json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))
    bad=[]
    for w in data["weeks"].values():
        for d in range(6):
            if not w["openSnapshot"][d]: continue
            work=[e for e in emps if w["rows"][e["id"]][d]=="T"]
            if not work: continue
            g=sum(1 for e in work if e["role"]=="Gerente"); sg=sum(1 for e in work if e["role"]=="Sub Gerente")
            if g+sg<1: bad.append((w["week"],d))
            if sum(1 for e in w["rows"].values() if e.count("F")!=2): bad.append((w["week"],"folgas"))
    print("verificação: dias sem Gerente/Sub Gerente ou folgas≠2 →",bad or "nenhum problema")
    print("semanas salvas:",len(json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["weeks"]),"| erros JS:",errs)
    pg.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)),"capturas","repro_dez.png"),full_page=False);b.close()
