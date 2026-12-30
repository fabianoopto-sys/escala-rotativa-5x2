"""Testes da v2.69 (dados fictícios): quadro de funcionários (aba Equipe e setores) em ordem alfabética pelo nome
completo, nas duas lojas, sem mudar a ordem gravada (rodízio), setores, duplas e escalas. Inclusão, edição de horário
e exclusão não alteram as semanas já encerradas. Backups antigos continuam compatíveis.
Uso: python -X utf8 testes/v269_testes.py
"""
import os, sys, json, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))
def loja1():
    # ordem gravada propositalmente fora da ordem alfabética (é ela que define o rodízio)
    ppl = [("Zilda Mota", "Gerente", "1", "balcao", 1), ("Érico Dias", "Sub Gerente", "2", "balcao", 2), ("bruno Reis", "Vendedor", "1", "balcao", 3),
           ("Ana Clara Souza", "Vendedor", "2", "balcao", 4), ("Ágata Lima", "Ourives", "", "ourivesaria", None)]
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "team": t, "admission": "2020-01-01",
             "vacations": [], "sector": s, "sectorTeam": st, "in": "", "out": "", "break": "", "sched": "store" if t else "own"} for i, (n, r, t, s, st) in enumerate(ppl)]
    emps[4].update({"in": "08:00", "out": "16:00", "break": 60, "lunchStart": "12:00", "lunchEnd": "13:00", "hours": 35})
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 0, "Ourives": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6}, "sectors": {"start": "2027-01-04"}, "printTitle": ""}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Ourives")],
            "configs": {"Local": cfg}, "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "specialDays": {}, "localHolidays": {}, "_savedAt": "2026-12-29T12:00:00Z"}
def gerar(pg, a, b):
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', a); pg.fill('#rangeEnd', b); pg.click('#generatePeriod')
    try: pg.wait_for_selector('#legalDisclaimer[open]', timeout=4000); pg.click('#legalConfirm')
    except Exception: pass
    pg.wait_for_timeout(4500)
def importar(pg, data, scope):
    f = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8'); json.dump(data, f); f.close()
    pg.evaluate("s=>{$('importScope').value=s}", scope); pg.set_input_files('#importBackup', f.name); pg.wait_for_timeout(1500); os.unlink(f.name)
NOMES = "()=>{showTab('team');return [...document.querySelectorAll('#rosterBody td[data-label=\"Nome\"]')].map(td=>td.firstChild.textContent)}"
ORDEM = "()=>state.employees.map(e=>e.id)"
SALVA = "()=>JSON.parse(localStorage.getItem('mundial_escalas_v2')).employees.map(e=>e.id)"
ROWS = "()=>JSON.stringify(Object.fromEntries(Object.entries(state.weeks).map(([k,w])=>[k,w.rows])))"
PASSADA = "()=>JSON.stringify(state.weeks['Local|2027-01-04'])"  # semana encerrada (hoje = 12/01/2027)
ALFA = lambda xs: xs == sorted(xs, key=lambda s: s)  # conferido abaixo contra a lista esperada

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    pg.clock.set_system_time("2027-01-12T10:00:00"); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    st1 = loja1()
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st1)
    pg.reload(); pg.wait_for_timeout(1500)
    v = pg.evaluate("document.querySelector('meta[name=version]').content")
    check("V1 versão ≥ 2.69 (meta, título e selo)", tuple(map(int, v.split("."))) >= (2, 69) and v in pg.title() and ("versão " + v) in pg.content(), v)
    gerar(pg, '04/01/2027', '31/01/2027'); pg.evaluate("savePersistent({offerPicker:false})"); pg.wait_for_timeout(500)
    ordem0, rows0, passada0 = pg.evaluate(ORDEM), pg.evaluate(ROWS), pg.evaluate(PASSADA)
    nomes = pg.evaluate(NOMES)
    check("A1 quadro em ordem alfabética pelo nome completo (acentos e minúsculas)", nomes == ["Ágata Lima", "Ana Clara Souza", "bruno Reis", "Érico Dias", "Zilda Mota"], nomes)
    check("A2 ordem gravada (rodízio) não muda", pg.evaluate(ORDEM) == ["e0", "e1", "e2", "e3", "e4"] and pg.evaluate(SALVA) == ["e0", "e1", "e2", "e3", "e4"])
    check("A3 folgas, setores e duplas iguais depois de exibir o quadro", pg.evaluate(ROWS) == rows0 and pg.evaluate("JSON.stringify(state.employees.map(e=>[e.sector,e.sectorTeam,e.team]))") == json.dumps([[e["sector"], e["sectorTeam"], e["team"]] for e in st1["employees"]], separators=(",", ":")))
    check("A4 contador mostra todos", pg.inner_text('#headcount') == "5")
    # inclusão pelo formulário
    pg.evaluate("showTab('team')"); pg.fill('#empName', 'Ana Beatriz Rocha'); pg.select_option('#empRole', 'Vendedor'); pg.select_option('#empTeam', '1')
    pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(2500)
    nomes = pg.evaluate(NOMES); ordem = pg.evaluate(ORDEM)
    check("I1 nova pessoa entra no lugar alfabético do quadro", nomes == ["Ágata Lima", "Ana Beatriz Rocha", "Ana Clara Souza", "bruno Reis", "Érico Dias", "Zilda Mota"], nomes)
    check("I2 na ordem gravada, entra no fim (rodízio dos demais preservado)", ordem[:5] == ordem0 and len(ordem) == 6)
    check("I3 semana encerrada (04/01) intacta após inclusão", pg.evaluate(PASSADA) == passada0)
    # edição de horário (Ágata: saída 16:00 → 17:00)
    pg.click('[data-edit="e4"]'); pg.wait_for_timeout(600); pg.fill('#empHrOut', '17:00'); pg.fill('#empHours', '40h00'); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(2500)
    ag = pg.evaluate("state.employees.find(e=>e.id==='e4')")
    check("H1 horário alterado gravado", ag["out"] == "17:00" and abs(ag["hours"] - 40) < 1e-9, (ag["out"], ag["hours"]))
    check("H2 semana encerrada mantém o horário da época (saída 16:00)", pg.evaluate(PASSADA) == passada0 and pg.evaluate("state.weeks['Local|2027-01-04'].rosterSnapshot.find(e=>e.id==='e4').out") == "16:00")
    check("H3 quadro continua em ordem alfabética após editar", pg.evaluate(NOMES)[0] == "Ágata Lima" and pg.evaluate(ORDEM)[:5] == ordem0)
    # desligamento
    pg.evaluate("showTab('team')"); pg.click('[data-remove="e2"]'); pg.wait_for_timeout(2500)
    nomes = pg.evaluate(NOMES)
    check("D1 exclusão: quadro sem a pessoa e em ordem alfabética", nomes == ["Ágata Lima", "Ana Beatriz Rocha", "Ana Clara Souza", "Érico Dias", "Zilda Mota"], nomes)
    check("D2 semana encerrada (04/01) intacta: pessoa, folgas e jornadas da época", pg.evaluate(PASSADA) == passada0 and pg.evaluate("Object.keys(state.weeks['Local|2027-01-04'].rows).includes('e2')"))
    check("D3 ordem gravada dos demais preservada", pg.evaluate(ORDEM) == [x for x in ordem if x != "e2"])
    pg.reload(); pg.wait_for_timeout(2000)
    check("R1 após recarregar: semana encerrada e ordem do quadro mantidas", pg.evaluate(PASSADA) == passada0 and pg.evaluate(NOMES) == nomes)
    # Loja 2
    pg.click('[data-loja="2"]'); pg.wait_for_timeout(800)
    pg.evaluate("""()=>{[['Yara Pinto','1',1],['Ivo Melo','1',2],['Ísis Nunes','2',3],['Caio Lobo','2',4]].forEach(([n,t,s],i)=>state.employees.push({id:'v'+i,name:n,store:'Local',role:'Vendedor',hours:42,days:5,team:t,sched:'store',admission:'2025-01-01',vacations:[],sector:'vendas',sectorTeam:s,scaleFrom:'2026-12-28',in:'',out:'',break:''}));if(!state.roles.some(r=>r.name==='Vendedor'))state.roles.push({name:'Vendedor',group:'individual'});return savePersistent({offerPicker:false})}""")
    pg.evaluate("rebuildUI()"); pg.wait_for_timeout(600); n2 = pg.evaluate(NOMES)
    check("L1 Loja 2 também em ordem alfabética", n2 == ["Caio Lobo", "Ísis Nunes", "Ivo Melo", "Yara Pinto"], n2)
    check("L2 ordem gravada da Loja 2 preservada", pg.evaluate(ORDEM) == ["v0", "v1", "v2", "v3"])
    pg.click('[data-loja="1"]'); pg.wait_for_timeout(800)
    check("L3 Loja 1 continua igual ao alternar", pg.evaluate(NOMES) == nomes)
    # compatibilidade de backup (formato antigo, só Loja 1)
    importar(pg, loja1(), "1"); pg.wait_for_timeout(800)
    check("B1 backup antigo importado: quadro alfabético e ordem gravada original", pg.evaluate(NOMES) == ["Ágata Lima", "Ana Clara Souza", "bruno Reis", "Érico Dias", "Zilda Mota"] and pg.evaluate(ORDEM) == ["e0", "e1", "e2", "e3", "e4"])
    exp = json.loads(pg.evaluate("rootJSON(true)"))
    check("B2 backup exportado mantém a ordem gravada e a Loja 2", [e["id"] for e in exp["employees"]] == ["e0", "e1", "e2", "e3", "e4"] and [e["id"] for e in exp["lojas"]["2"]["employees"]] == ["v0", "v1", "v2", "v3"])
    check("E1 sem erros de JavaScript", not errs, "; ".join(errs[:3]))
    b.close()
ok = sum(1 for _, c in results if c)
print(f"\nRESULTADO v2.69: {ok}/{len(results)}")
sys.exit(0 if ok == len(results) else 1)
