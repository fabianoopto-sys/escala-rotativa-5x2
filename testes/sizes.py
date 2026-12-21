import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright
import json
names=[("Ana Clara","Gerente"),("Sonia","Gerente"),("Kim","Caixa"),("Sabrina","Vendedor"),("Lia","Vendedor"),("Julio","Vendedor")]
emps=[{"id":f"e{i}","name":n,"store":"Local","role":r,"hours":40,"days":5,"in":"08:00","out":"18:00","break":120} for i,(n,r) in enumerate(names)]
st={"employees":emps,"roles":[{"name":r,"group":"individual"} for r in ["Gerente","Caixa","Vendedor"]],"configs":{"Local":{"open":[True]*6+[False],"minimum":{"Gerente":1,"Vendedor":1},"maxOff":0,"block":True}},"weeks":{},"_savedAt":"2026-11-16T12:00:00Z"}
sizes=[(320,568,"Android pequeno / iPhone SE 1ª"),(360,780,"Android comum"),(390,844,"iPhone 14/15"),(430,932,"iPhone Pro Max"),(844,390,"Celular deitado"),(768,1024,"iPad em pé"),(1024,768,"iPad deitado"),(1280,800,"Notebook"),(1920,1080,"PC Full HD")]
servidor()
with sync_playwright() as p:
    b=abrir_navegador(p);pg=b.new_page();pg.on("dialog",lambda d:d.accept())
    pg.goto(URL);pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}",st);pg.reload();pg.wait_for_timeout(300)
    pg.evaluate("showTab('scale')");pg.fill('#periodStart','01/12/2026');pg.fill('#rangeEnd','31/12/2026');pg.click('#generatePeriod');pg.wait_for_selector('#legalDisclaimer[open]');pg.click('#legalConfirm');pg.wait_for_timeout(800)
    for w,h,label in sizes:
        pg.set_viewport_size({"width":w,"height":h});worst=0
        for t in ["team","scale","month","hours","rules","conf","print"]:
            pg.evaluate(f"showTab('{t}')");pg.wait_for_timeout(120);worst=max(worst,pg.evaluate("document.documentElement.scrollWidth-innerWidth"))
        print(f"{label:32s} {w}x{h}: rolagem lateral {'nenhuma' if worst<=1 else str(worst)+'px'}")
    b.close()
