"""Testes da v2.70 (dados fictícios): folga rotativa que coincide com feriado aparece como "🌴 Feriado + DSR" no calendário
da tela, no impresso, na lista de folgas e no calendário individual; fechamento para compensação mantém a identificação
própria; escalas, rodízio e DSR não mudam; células do calendário com o mesmo tamanho; impressão com um mês por folha A4,
sem cortar nomes e sem folha em branco (inclusive períodos de vários meses).
Uso: python -X utf8 testes/v270_testes.py
"""
import os, sys, json, io, re; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright
from pypdf import PdfReader

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))
def base():
    ppl = [("Gerente Um", "Gerente", "1", "balcao", 1), ("Sub Dois", "Sub Gerente", "2", "balcao", 2), ("Bia Teste", "Vendedor", "1", "balcao", 3),
           ("Joao Teste", "Vendedor", "2", "balcao", 4), ("Otto Teste", "Ourives", "", "ourivesaria", None)]
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "team": t, "admission": "2020-01-01",
             "vacations": [], "sector": s, "sectorTeam": st, "in": "", "out": "", "break": "", "sched": "store" if t else "own"} for i, (n, r, t, s, st) in enumerate(ppl)]
    emps[4].update({"in": "08:00", "out": "16:00", "break": 60, "lunchStart": "12:00", "lunchEnd": "13:00", "hours": 35})
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 0, "Ourives": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6}, "sectors": {"start": "2026-12-28"}, "printTitle": ""}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Ourives")],
            "configs": {"Local": cfg}, "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "specialDays": {"2027-01-21": "Fechamento p/ compensação (teste)"},
            "specialModes": {"2027-01-21": "comp"}, "localHolidays": {}, "_savedAt": "2026-12-29T12:00:00Z"}
def gerar(pg, a, b):
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', a); pg.fill('#rangeEnd', b); pg.click('#generatePeriod')
    try: pg.wait_for_selector('#legalDisclaimer[open]', timeout=4000); pg.click('#legalConfirm')
    except Exception: pass
    pg.wait_for_timeout(4500)
MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
def paginas(pg, a, z, kind="cal"):
    pg.evaluate(f"(()=>{{$('printReport').innerHTML=reportData('{a}','{z}','','{kind}');document.body.classList.add('report-mode')}})()")
    r = PdfReader(io.BytesIO(pg.pdf(prefer_css_page_size=True, print_background=True))); pg.evaluate("document.body.classList.remove('report-mode')")
    return [x.extract_text() or "" for x in r.pages]
def mes_por_pagina(pp): return [len(re.findall("Calendário de folgas — (" + "|".join(MESES) + ")", t)) for t in pp]
CORTES = """()=>({c:[...document.querySelectorAll('.report-month-page .report-cell')].filter(c=>c.scrollHeight>c.clientHeight+1||c.scrollWidth>c.clientWidth+1).length,
 p:[...document.querySelectorAll('.report-month-page')].filter(p=>p.scrollHeight>p.clientHeight+1).length})"""

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    pg.clock.set_system_time("2026-12-20T10:00:00"); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", base())
    pg.reload(); pg.wait_for_timeout(1500)
    v = pg.evaluate("document.querySelector('meta[name=version]').content")
    check("V1 versão 2.70 (meta, título e selo)", v == "2.70" and "2.70" in pg.title() and "versão 2.70" in pg.content(), v)
    gerar(pg, '28/12/2026', '28/02/2027'); pg.evaluate("savePersistent({offerPicker:false})"); pg.wait_for_timeout(500)
    # quem tem folga rotativa (F) num feriado nacional fechado; e quem tem F no fechamento para compensação
    fer = pg.evaluate("()=>{for(const d of ['2027-01-01','2027-02-16','2027-02-15']){const i=getDaySchedule(d);if(i.saved&&i.off.length&&ferDsrOn(d))return {d,ids:i.off.map(e=>e.id),nm:i.off.map(e=>e.name)}}return null}")
    if not fer:  # garante um caso: marca F na pessoa e na data do feriado (sem mexer no rodízio de mais ninguém)
        pg.evaluate("()=>{const w=state.weeks['Local|2026-12-28'];w.rows['e2'][4]='F';renderDayCache=null}")
        fer = pg.evaluate("()=>{const i=getDaySchedule('2027-01-01');return {d:'2027-01-01',ids:i.off.map(e=>e.id),nm:i.off.map(e=>e.name)}}")
    D, ids = fer["d"], fer["ids"]
    print("   feriado usado:", D, fer["nm"])
    rows0 = pg.evaluate("()=>JSON.stringify(Object.fromEntries(Object.entries(state.weeks).map(([k,w])=>[k,w.rows])))")
    check("F0 regra: folga no feriado continua F (sem 3º DSR, sem H no lugar)", ids and pg.evaluate("([d,id])=>dayRows(d).rows[id][(dateAt(d).getDay()+6)%7]", [D, ids[0]]) == "F")
    pg.evaluate("showTab('month')"); pg.evaluate(f"monthShown='{D[:7]}';monthView='grid';drawMonth()"); pg.wait_for_timeout(700)
    cel = pg.evaluate(f"document.querySelector('[data-month-day=\"{D}\"]').innerText")
    nomes = pg.evaluate("ids=>{const n=displayNames(state.employees);return ids.map(i=>n[i])}", ids)
    check("T1 tela: feriado mostra 🌴 Feriado + DSR e os nomes, um por linha", "FERIADO + DSR" in cel.upper() and all(n in cel for n in nomes) and "FOLGA\n" not in cel.upper(), cel.replace("\n", " | "))
    check("T2 tela: feriado continua azul (célula de feriado)", pg.evaluate(f"document.querySelector('[data-month-day=\"{D}\"]').classList.contains('k-holiday')||document.querySelector('[data-month-day=\"{D}\"]').classList.contains('k-none')"))
    check("T3 tela: título compacto do feriado (nome completo na dica)", pg.evaluate(f"(()=>{{const s=document.querySelector('[data-month-day=\"{D}\"] .cal-hol-short');return !!s&&s.title.length>=s.textContent.length&&!/^Feriado nacional —/.test(s.textContent)}})()"))
    hs = pg.evaluate("[...document.querySelectorAll('#monthDays .cal-cell:not(.empty)')].map(c=>Math.round(c.getBoundingClientRect().height)+'x'+Math.round(c.getBoundingClientRect().width))")
    check("T4 tela: todas as células do mês com o mesmo tamanho", len(set(hs)) == 1, sorted(set(hs)))
    pg.evaluate("monthShown='2027-01';drawMonth()"); pg.wait_for_timeout(500)
    comp = pg.evaluate("()=>{const d='2027-01-21';return {txt:document.querySelector('[data-month-day=\"'+d+'\"]')?.innerText||'',f:ferDsrOn(d),mode:specialMode(d)}}")
    pg.evaluate(f"monthShown='{D[:7]}';drawMonth()"); pg.wait_for_timeout(400)
    check("T5 fechamento para compensação mantém a identificação própria (sem Feriado + DSR)", comp["mode"] == "comp" and not comp["f"] and "DSR" not in comp["txt"].upper() and "COMPENSA" in comp["txt"].upper(), comp["txt"].replace("\n", " | "))
    pg.evaluate("monthView='list';drawMonth()"); pg.wait_for_timeout(500)
    ag = pg.evaluate(f"document.querySelector('.ag-row[data-month-day=\"{D}\"]').innerText")
    check("T6 lista do mês (celular): 🌴 Feriado + DSR com os nomes", "Feriado + DSR" in ag and all(n in ag for n in nomes), ag.replace("\n", " | "))
    pg.evaluate("monthView='grid';drawMonth()"); pg.wait_for_timeout(400)
    ind = pg.evaluate(f"(id=>{{const c=[...document.querySelectorAll('.month-person')].find(x=>x.querySelector('[data-pe=\"'+id+'\"][data-pd=\"{D}\"]'));const s=c&&c.querySelector('[data-pd=\"{D}\"]');return s?{{cls:s.className,t:s.title,txt:s.textContent}}:null}})", ids[0])
    check("I1 calendário individual identifica Feriado + DSR no dia", ind and "is-ferdsr" in ind["cls"] and "Feriado + DSR" in ind["t"] and "🌴" in ind["txt"], ind)
    check("R1 nenhuma escala mudou (rodízio, DSR e folgas iguais)", pg.evaluate("()=>JSON.stringify(Object.fromEntries(Object.entries(state.weeks).map(([k,w])=>[k,w.rows])))") == rows0)
    # impressão
    pg.set_viewport_size({"width": 1123, "height": 794})
    pp = paginas(pg, D[:7] + "-01", D[:7] + "-31")
    txt = pp[0]
    check("P1 impresso: feriado com Feriado + DSR e os nomes", "FERIADO + DSR" in txt.upper() and all(n in txt for n in nomes))
    pp3 = paginas(pg, "2026-12-01", "2027-02-28")
    check("P2 três meses: 3 folhas, um mês por folha, sem folha em branco", len(pp3) == 3 and mes_por_pagina(pp3) == [1, 1, 1], mes_por_pagina(pp3))
    pp6 = paginas(pg, "2026-11-01", "2027-04-30")
    check("P3 seis meses: 6 folhas, um mês por folha", len(pp6) == 6 and mes_por_pagina(pp6) == [1] * 6, mes_por_pagina(pp6))
    ppb = paginas(pg, "2026-12-01", "2027-02-28", "both")
    lista = " ".join(ppb[3:])
    check("P4 calendário + lista: meses em folhas próprias e lista com Feriado + DSR", mes_por_pagina(ppb)[:3] == [1, 1, 1] and "Feriado + DSR" in lista and "Folgas por funcionário" in lista)
    # muitos nomes num feriado (simulado só na tela de impressão): nada cortado, mês numa folha
    N = 8
    pg.emulate_media(media="print"); pg.set_viewport_size({"width": 1032, "height": 688})
    pg.evaluate(f"""()=>{{window.__orig=computeDaySchedule;const fake=Array.from({{length:{N}}},(_,i)=>({{id:'x'+i,name:'Pessoa '+(i+1),sector:''}}));
      computeDaySchedule=function(d){{const r=window.__orig(d);return d==='{D}'?{{...r,saved:true,off:fake,working:[],opened:false}}:r}};renderDayCache=null;
      $('printReport').innerHTML=reportData('{D[:7]}-01','{D[:7]}-28','','cal');document.body.classList.add('report-mode')}}""")
    pg.wait_for_timeout(300); ct = pg.evaluate(CORTES); nm = pg.evaluate(f"document.querySelectorAll('.report-month-page .report-nm').length")
    check(f"P5 {N} nomes no feriado: todos impressos, sem cortes, mês numa folha", ct == {"c": 0, "p": 0} and nm >= N, (ct, nm))
    pg.emulate_media(media="null"); pg.evaluate("document.body.classList.remove('report-mode')")
    pp1 = paginas(pg, D[:7] + "-01", D[:7] + "-28")
    check(f"P6 com {N} nomes: 1 folha e todos os nomes presentes", len(pp1) == 1 and all(re.search(rf"Pessoa {i}\b", pp1[0]) for i in range(1, N + 1)), len(pp1))
    pg.evaluate("computeDaySchedule=window.__orig;renderDayCache=null")
    N = 40
    pg.evaluate(f"""()=>{{const fake=Array.from({{length:{N}}},(_,i)=>({{id:'x'+i,name:'Pessoa '+(i+1),sector:''}}));
      computeDaySchedule=function(d){{const r=window.__orig(d);return d==='{D}'?{{...r,saved:true,off:fake,working:[],opened:false}}:r}};renderDayCache=null}}""")
    ppx = paginas(pg, D[:7] + "-01", D[:7] + "-28"); todos = " ".join(ppx)
    check(f"P7 caso extremo ({N} nomes num dia): nenhum nome omitido e sem folha em branco", all(re.search(rf"Pessoa {i}\b", todos) for i in range(1, N + 1)) and all(len(t.strip()) > 120 for t in ppx), len(ppx))
    pg.evaluate("computeDaySchedule=window.__orig;renderDayCache=null")
    check("E1 sem erros de JavaScript", not errs, "; ".join(errs[:3]))
    b.close()
ok = sum(1 for _, c in results if c)
print(f"\nRESULTADO v2.70: {ok}/{len(results)}")
sys.exit(0 if ok == len(results) else 1)
