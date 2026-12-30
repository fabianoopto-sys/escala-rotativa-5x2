"""Testes da v2.68 (dados fictícios): Loja 1 e Loja 2 na mesma aplicação, com bases independentes.
Migração sem mudança da Loja 1, seletor no cabeçalho, rodízio individual da Loja 2 (4 e 5 participantes, ciclo novo na
entrada), folga fixa aos sábados com horário próprio, 42h00, feriados e cadastro único da CCT, impressão por loja,
backup único com restauração das duas lojas ou de uma só, e compatibilidade com backups antigos.
Uso: python -X utf8 testes/v268_testes.py
"""
import os, sys, json, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))
def loja1():
    ppl = [("Gerente Um", "Gerente", "1", "balcao", 1), ("Sub Dois", "Sub Gerente", "2", "balcao", 2), ("Bia Teste", "Vendedor", "1", "balcao", 3),
           ("Joao Teste", "Vendedor", "2", "balcao", 4), ("Otto Teste", "Ourives", "", "ourivesaria", None)]
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "team": t, "admission": "2020-01-01",
             "vacations": [], "sector": s, "sectorTeam": st, "in": "", "out": "", "break": "", "sched": "store" if t else "own"} for i, (n, r, t, s, st) in enumerate(ppl)]
    emps[4].update({"in": "08:00", "out": "16:00", "break": 60, "lunchStart": "12:00", "lunchEnd": "13:00"})
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 0, "Ourives": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6}, "sectors": {"start": "2027-01-04"}, "printTitle": ""}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Ourives")],
            "configs": {"Local": cfg}, "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "specialDays": {"2027-01-02": "Feriado municipal (teste)"},
            "localHolidays": {"2027-01-02": True}, "_savedAt": "2026-12-29T12:00:00Z"}
# Loja 2 (fictícia): 4 no rodízio individual + 1 com folga fixa aos sábados e horário próprio
L2 = [("Carla Um", "1", 1), ("Dora Dois", "1", 2), ("Elis Tres", "2", 3), ("Fabi Quatro", "2", 4)]
ADD_L2 = """(L)=>{const c=config();c.sectors={start:'2026-12-28'};if(!state.roles.some(r=>r.name==='Vendedor'))state.roles.push({name:'Vendedor',group:'individual'});
 L.forEach(([n,t,p],i)=>state.employees.push({id:'v'+i,name:n,nick:n.split(' ')[0],store:'Local',role:'Vendedor',hours:42,days:5,team:t,sched:'store',admission:'2025-01-01',vacations:[],sector:'vendas',sectorTeam:p,scaleFrom:'2026-12-28',in:'',out:'',break:''}));
 state.employees.push({id:'g1',name:'Gil Cinco',nick:'Gil',store:'Local',role:'Vendedor',hours:42,days:5,team:'',sched:'own',admission:'2025-01-01',vacations:[],sector:'fixosab',scaleFrom:'2026-12-28',in:'08:00',out:'18:00',break:96,lunchStart:'13:00',lunchEnd:'14:36'});
 return savePersistent({offerPicker:false})}"""
ROW = "([k,id])=>state.weeks['Local|'+k]?.rows?.[id]"
def offday(pg, week):  # quem folga em cada dia útil (seg..sáb) na Loja ativa
    return pg.evaluate("""(w)=>{const r=state.weeks['Local|'+w]?.rows||{};return [0,1,2,3,4,5].map(d=>state.employees.filter(e=>r[e.id]?.[d]==='F').map(e=>e.name.split(' ')[0]).sort().join(','))}""", week)
def gerar(pg, a, b):
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', a); pg.fill('#rangeEnd', b); pg.click('#generatePeriod')
    try: pg.wait_for_selector('#legalDisclaimer[open]', timeout=4000); pg.click('#legalConfirm')
    except Exception: pass
    pg.wait_for_timeout(4500)
def importar(pg, data, scope):
    f = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8'); json.dump(data, f); f.close()
    pg.evaluate("s=>{$('importScope').value=s}", scope); pg.set_input_files('#importBackup', f.name); pg.wait_for_timeout(1500); os.unlink(f.name)
AUD = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "v266_testes.py"), encoding="utf-8").read().split('AUD = r"""', 1)[1].split('"""', 1)[0]
STRIP = "x=>{const o=JSON.parse(x);delete o._savedAt;delete o.lojas;delete o.lojaNome;return JSON.stringify(o)}"

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    pg.clock.set_system_time("2027-01-12T10:00:00"); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    st1 = loja1()
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st1)
    pg.reload(); pg.wait_for_timeout(1500)
    v = pg.evaluate("document.querySelector('meta[name=version]').content")
    check("V1 versão ≥ 2.68 (meta, título e selo)", tuple(map(int, v.split("."))) >= (2, 68) and v in pg.title() and ("versão " + v) in pg.content(), v)
    check("S1 abre na Loja 1, destacada no cabeçalho", pg.evaluate("LOJA") == "1" and pg.get_attribute('[data-loja="1"]', 'aria-pressed') == "true" and pg.get_attribute('[data-loja="2"]', 'aria-pressed') == "false")
    gerar(pg, '04/01/2027', '31/01/2027')
    w1 = pg.evaluate("Object.keys(state.weeks).length")
    pg.evaluate("savePersistent({offerPicker:false})"); pg.wait_for_timeout(500)
    snap1 = pg.evaluate(f"({STRIP})(localStorage.getItem('mundial_escalas_v2'))")
    check("M1 dados da 2.67 migram para a Loja 1 sem conversão (mesma chave, raiz igual)", w1 >= 4 and json.loads(snap1)["employees"] == pg.evaluate("ROOT.employees") and "lojas" not in json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')")))
    # Loja 2
    pg.click('[data-loja="2"]'); pg.wait_for_timeout(800)
    check("S2 seletor troca para a Loja 2 (vazia), Loja 2 em destaque", pg.evaluate("LOJA") == "2" and pg.get_attribute('[data-loja="2"]', 'aria-pressed') == "true" and pg.evaluate("state.employees.length") == 0 and pg.evaluate("state!==ROOT"))
    check("S3 Loja 2 já começa com os horários gerais da Loja 1 (copiados) e setores próprios",
          pg.evaluate("JSON.stringify(config().schedule)===JSON.stringify(ROOT.configs.Local.schedule||MUNDIAL_SCHED)") and pg.evaluate("[...$('empSector').options].map(o=>o.value).join()") == ",vendas,fixosab")
    pg.evaluate(ADD_L2, [list(x) for x in L2]); pg.wait_for_timeout(500)
    gerar(pg, '28/12/2026', '31/01/2027')
    wk = pg.evaluate("Object.keys(state.weeks).sort()")
    check("G1 Loja 2 gerada de 28/12/2026 a 31/01/2027", len(wk) == 5, str(wk))
    o1, o2, o3 = offday(pg, '2026-12-28'), offday(pg, '2027-01-04'), offday(pg, '2027-01-11')
    check("R1 rodízio com 4: 28/12 seg Carla, ter Dora, qua Elis, qui Fabi", o1[:4] == ["Carla", "Dora", "Elis", "Fabi"], str(o1))
    check("R2 semana seguinte avança um dia: 04/01 seg Fabi, ter Carla, qua Dora, qui Elis", o2[:5] == ["Fabi", "Carla", "Dora", "Elis", ""], str(o2))
    check("R3 com 4 participantes sexta e sábado sem folga do rodízio (só a folga fixa)", o3[4] == "" and o3[5] == "Gil" and o2[5] == "Gil", str(o3))
    hol = pg.evaluate("['Carla Um','Dora Dois','Elis Tres','Fabi Quatro','Gil Cinco'].map(n=>{const e=state.employees.find(x=>x.name===n);return state.weeks['Local|2026-12-28'].rows[e.id].slice(4,6).join('')})")
    check("F1 feriados 01/01 e 02/01 (cadastro único) fecham para todos, sem deslocar o rodízio", all(x in ("HH", "HF", "FH", "FF") and "T" not in x for x in hol) and o2[0] == "Fabi", str(hol))
    hrs = pg.evaluate("""()=>['2027-01-04','2027-01-11'].map(w=>state.employees.map(e=>savedWeekMin(e,state.weeks['Local|'+w].rows,w)/60))""")
    check("H1 42h00 em semana de sábado longo (04/01) e curto (11/01) para todos, inclusive o horário próprio", all(x == 42 for row in hrs for x in row), str(hrs))
    gil = pg.evaluate("""()=>{const e=state.employees.find(x=>x.id==='g1');return [state.weeks['Local|2027-01-11'].rows.g1.join(''),dayTimes(e,'2027-01-12').work,dayTimes(e,'2027-01-12').in,dayTimes(e,'2027-01-12').out]}""")
    check("G2 folga fixa aos sábados e domingos, seg–sex 08:00–18:00 com 8h24/dia, fora do rodízio", gil[0] == "TTTTTFF" and gil[1] == 504 and gil[2:] == ["08:00", "18:00"], str(gil))
    std = pg.evaluate("""()=>{const r=state.weeks['Local|2027-01-11'].rows,e=state.employees[0];return [dayTimes(e,'2027-01-12').work,dayTimes(e,'2027-01-16').work,dayTimes(e,'2027-01-05').work,dayTimes(e,'2027-01-09').work]}""")
    check("H2 horários gerais na Loja 2: 9h15 + sábado curto 5h00; 8h45 + sábado longo 7h00", std == [555, 300, 525, 420], str(std))
    # independência
    pg.click('[data-loja="1"]'); pg.wait_for_timeout(800)
    snap1b = pg.evaluate(f"({STRIP})(JSON.stringify(ROOT))")
    a, b2 = json.loads(snap1), json.loads(snap1b)
    check("I1 Loja 1 intacta após cadastrar e gerar a Loja 2 (cadastro, escalas e configurações)", a["employees"] == b2["employees"] and a["weeks"] == b2["weeks"] and a["configs"] == b2["configs"])
    pg.evaluate("showTab('month')"); pg.wait_for_timeout(800)
    t = pg.inner_text('#month')
    check("I2 calendário da Loja 1 não mostra ninguém da Loja 2", "Carla" not in t and "Gil" not in t and pg.evaluate("state.employees.length") == 5)
    # cadastro único da CCT
    pg.evaluate("state.specialDays['2027-01-20']='Feriado teste';savePersistent({offerPicker:false})"); pg.wait_for_timeout(400)
    pg.click('[data-loja="2"]'); pg.wait_for_timeout(800)
    check("C1 feriado cadastrado na Loja 1 vale também na Loja 2 (cadastro único)", pg.evaluate("state.specialDays['2027-01-20']") == "Feriado teste")
    # 5 participantes: ciclo novo na semana de entrada
    before11 = offday(pg, '2027-01-11')
    pg.evaluate("state.employees.push({id:'v9',name:'Hana Seis',nick:'Hana',store:'Local',role:'Vendedor',hours:42,days:5,team:'1',sched:'store',admission:'2025-01-01',vacations:[],sector:'vendas',sectorTeam:5,scaleFrom:'2027-01-18',in:'',out:'',break:''});savePersistent({offerPicker:false})"); pg.wait_for_timeout(400)
    gerar(pg, '18/01/2027', '31/01/2027')
    o4, o5 = offday(pg, '2027-01-18'), offday(pg, '2027-01-25')
    check("R4 com 5: ciclo novo na semana de entrada (18/01 seg Carla … sex Hana) e sábado sem folga do rodízio", o4[:6] == ["Carla", "Dora", "Elis", "Fabi", "Hana", "Gil"], str(o4))
    check("R5 com 5 avança um dia por semana (25/01 seg Hana, ter Carla … sex Fabi)", o5[:5] == ["Hana", "Carla", "Dora", "Elis", "Fabi"], str(o5))
    check("R6 semanas anteriores à entrada não mudam", offday(pg, '2027-01-11') == before11)
    cap = pg.evaluate("""()=>{state.employees.push({id:'v8',name:'Ivo Sete',store:'Local',role:'Vendedor',hours:42,days:5,team:'2',sched:'store',sector:'vendas',sectorTeam:6,scaleFrom:'2027-02-01',vacations:[]});const m=makeWeek('2027-02-01',{});state.employees.pop();return (m?.issues||[]).join(' | ')}""")
    check("R7 acima da capacidade (6 no rodízio): alerta, sem criar regra extra", "comporta até 5" in cap, cap[:160])
    # impressão e CSV por loja
    rep2 = pg.evaluate("reportData('2027-01-01','2027-01-31','','both')")
    pg.evaluate("window._csv=null;window.download=(n,c)=>{window._csv=[n,c]};showTab('print');document.querySelector('input[name=prMode][value=range]').checked=true;prSync();$('prStart').value='04/01/2027';$('prEnd').value='10/01/2027'"); pg.click('#csvBtn'); pg.wait_for_timeout(300)
    csv2 = pg.evaluate("window._csv")
    check("P1 relatórios e CSV da Loja 2 identificam a loja e trazem só as pessoas dela", "Loja 2 •" in rep2 and "Carla" in rep2 and "Bia" not in rep2 and csv2 and "loja2" in csv2[0] and "Carla Um" in csv2[1] and "Bia Teste" not in csv2[1])
    pg.click('[data-loja="1"]'); pg.wait_for_timeout(700)
    rep1 = pg.evaluate("reportData('2027-01-04','2027-01-31','','cal')")
    check("P2 relatório da Loja 1 com 'Loja 1' no cabeçalho, sem a Loja 2", "Loja 1 •" in rep1 and "Carla" not in rep1 and "Bia" in rep1)
    # backup único
    pg.evaluate("window._bk=null;window.download=(n,c)=>{window._bk=c};exportBackupNow()")
    bk = json.loads(pg.evaluate("window._bk"))
    check("B1 backup único: Loja 1 na raiz e Loja 2 separada e identificada",
          bk.get("lojaNome") == "Loja 1" and bk["lojas"]["2"]["lojaNome"] == "Loja 2" and len(bk["employees"]) == 5 and len(bk["lojas"]["2"]["employees"]) == 6)
    pg.evaluate("ROOT.employees[0].name='Mudou Um';ROOT.lojas['2'].employees[0].name='Mudou Dois';savePersistent({offerPicker:false})"); pg.wait_for_timeout(400)
    pg.evaluate("showTab('rules')"); importar(pg, bk, '1')
    check("B2 restaurar só a Loja 1: Loja 1 volta, Loja 2 mantém a alteração", pg.evaluate("[ROOT.employees[0].name,ROOT.lojas['2'].employees[0].name]") == ["Gerente Um", "Mudou Dois"])
    importar(pg, bk, '2')
    check("B3 restaurar só a Loja 2: Loja 2 volta, Loja 1 não muda", pg.evaluate("[ROOT.employees[0].name,ROOT.lojas['2'].employees[0].name,LOJA]") == ["Gerente Um", "Carla Um", "2"])
    pg.evaluate("ROOT.employees[0].name='Mudou Um';ROOT.lojas['2'].employees[0].name='Mudou Dois';savePersistent({offerPicker:false})"); pg.wait_for_timeout(400)
    importar(pg, bk, 'both')
    check("B4 restaurar as duas lojas", pg.evaluate("[ROOT.employees[0].name,ROOT.lojas['2'].employees[0].name]") == ["Gerente Um", "Carla Um"])
    old = loja1(); old["employees"][0]["name"] = "Antigo Um"
    importar(pg, old, 'both')
    check("B5 backup antigo (2.67, só Loja 1) restaura só a Loja 1 e mantém a Loja 2", pg.evaluate("[ROOT.employees[0].name,ROOT.lojas['2'].employees.length]") == ["Antigo Um", 6])
    only2 = {"escopo": "2", "employees": [], "roles": [], "configs": {"Local": {}}, "weeks": {}, "lojas": {"2": bk["lojas"]["2"]}}
    pg.evaluate("ROOT.lojas['2'].employees[0].name='Mudou Dois';savePersistent({offerPicker:false})"); pg.wait_for_timeout(300)
    importar(pg, only2, 'both')
    check("B6 arquivo 'somente Loja 2' nunca substitui a Loja 1, mesmo com 'as duas lojas' escolhido", pg.evaluate("[ROOT.employees[0].name,ROOT.lojas['2'].employees[0].name]") == ["Antigo Um", "Carla Um"])
    pg.reload(); pg.wait_for_timeout(2000)
    check("D1 após atualizar a página: abre na Loja 1 e as duas lojas continuam gravadas", pg.evaluate("[LOJA,ROOT.employees.length,ROOT.lojas['2'].employees.length,Object.keys(ROOT.lojas['2'].weeks).length]") == ["1", 5, 6, 5])
    aud = pg.evaluate(AUD)
    check("L1 contraste (cabeçalho com o seletor de loja, 60-30-10)", not aud, "; ".join(aud[:5]))
    m = b.new_page(viewport={"width": 390, "height": 844}); m.on("pageerror", lambda e: errs.append(str(e)))
    m.clock.set_system_time("2027-01-12T10:00:00"); m.goto(URL); m.wait_for_timeout(1800); m.click('[data-loja="2"]'); m.wait_for_timeout(800)
    bx = m.locator('[data-loja="2"]').bounding_box()
    check("M1 celular: seletor visível e confortável (≥ 40 px), sem rolagem lateral", bx['height'] >= 39 and m.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0 and m.evaluate("LOJA") == "2")
    check("E1 sem erros de JavaScript", not errs, "; ".join(errs[:3]))
    b.close()
ok = sum(1 for _, c in results if c); print(f"\n{ok}/{len(results)} verificações aprovadas")
sys.exit(0 if ok == len(results) else 1)
