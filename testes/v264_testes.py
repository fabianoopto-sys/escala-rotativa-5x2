"""Testes da v2.64 (dados fictícios): horário editável no próprio cadastro (mesmos dados da aba Horários e regras),
quadro de funcionários com Editar visível ao lado do nome e nomes legíveis no painel de setores.
Uso: python -X utf8 testes/v264_testes.py
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))
def dia(i, o, l1="", l2=""):
    sp = lambda x: x.split("-") if x else ["", ""]
    (a1, b1), (a2, b2) = sp(l1), sp(l2)
    return {"in": i, "out": o, "l1a": a1, "l1b": b1, "l2a": a2, "l2b": b2, "d1a": "", "d1b": "", "d2a": "", "d2b": ""}
LONGA = [dia("08:00", "18:15", "11:00-12:30", "12:30-14:00")] * 5 + [dia("08:00", "17:00", "11:00-12:00", "12:00-13:00"), {}]
def estado():
    ppl = [("Gerente Um", "Gerente", "1"), ("Sub Dois", "Sub Gerente", "2"), ("Bia Teste", "Vendedor", "1"), ("Joao Teste", "Vendedor", "2"), ("Eva Teste", "Caixa", "2"), ("Teo Teste", "Óticos", "")]
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "team": t, "admission": "2020-01-01", "vacations": [],
             "in": "08:00", "out": "18:00", "break": 96} for i, (n, r, t) in enumerate(ppl)]  # cadastro legado: horário próprio gravado e sem 'sched'
    emps[5].update({"in": "", "out": "", "break": "", "sched": "own", "sector": "otica", "sectorTeam": 1})
    emps[2].update({"sector": "balcao", "sectorTeam": 1})
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 0, "Caixa": 0, "Óticos": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6},
           "schedule": {"base": LONGA, "rot": {"on": False}, "periods": []}, "sectors": {"start": "2027-01-04"}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Caixa", "Óticos")],
            "configs": {"Local": cfg}, "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "_savedAt": "2026-12-16T12:00:00Z"}
EMP = "id=>(e=>({sched:e.sched||'',in:e.in||'',out:e.out||'',br:e.break,la:e.lunchStart||'',lb:e.lunchEnd||'',name:e.name}))(state.employees.find(e=>e.id===id))"

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    pg.clock.set_system_time("2026-12-29T10:00:00"); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", estado())
    pg.reload(); pg.wait_for_timeout(1500)
    v = pg.evaluate("document.querySelector('meta[name=version]').content")
    check("V1 versão >= 2.64", float(v) >= 2.64, v)
    # quadro: Editar visível sem rolar para o lado
    box = pg.locator('[data-edit="e0"]').bounding_box()
    check("Q1 botão Editar visível ao lado do nome (sem rolagem lateral)", box and box["x"] + box["width"] <= 1366 and pg.locator('[data-edit="e0"]').is_visible(), str(box))
    q = pg.inner_text('#rosterBody')
    check("Q2 quadro mostra o horário que vale de fato", "Horários gerais • Equipe 1: 08:00–18:15" in q and "Horário próprio: 08:00–18:00" in q and "Sem horário — clique em Editar" in q, q[:300].replace("\n", " / "))
    # nomes legíveis no painel de setores
    col = pg.evaluate("getComputedStyle(document.querySelector('.sec-m')).color")
    check("S1 nomes do painel de setores em cor escura sobre fundo claro (legíveis)", col in ("rgb(15, 23, 42)", "rgb(23, 45, 77)"), col)
    # editar horário pelo cadastro
    pg.click('[data-edit="e2"]'); pg.wait_for_timeout(300)
    check("H1 cadastro mostra o horário (Bia: horários gerais da Equipe 1)", pg.is_visible('#empHrBox') and pg.evaluate("$('empHrMode').value") == "store" and "Equipe 1 (08:00–18:15" in pg.evaluate("$('empHrMode').options[0].textContent"))
    pg.select_option('#empHrMode', 'own'); pg.fill('#empHrIn', '08:00'); pg.fill('#empHrOut', '18:00'); pg.fill('#empHrLa', '12:00'); pg.fill('#empHrLb', '13:36'); pg.wait_for_timeout(200)
    check("H2 intervalo calculado pelo almoço e jornada mostrada (8h24/dia • 42h00/semana)", pg.evaluate("$('empHrBreak').value") == "96" and "8h24/dia" in pg.inner_text('#empHrInfo') and "42h00/semana" in pg.inner_text('#empHrInfo'), pg.inner_text('#empHrInfo'))
    pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(1000)
    e2 = pg.evaluate(EMP, "e2")
    check("H3 salvo no cadastro: horário próprio 08:00–18:00, almoço 12:00–13:36", (e2["sched"], e2["in"], e2["out"], e2["br"], e2["la"], e2["lb"]) == ("own", "08:00", "18:00", 96, "12:00", "13:36"), str(e2))
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300)
    check("H4 mesma informação aparece na aba Horários e regras (exceções individuais)", "Bia Teste" in pg.inner_text('#excList') and "08:00–18:00" in pg.inner_text('#excList'))
    # alterar pela aba Horários → aparece no cadastro
    pg.evaluate("async()=>await saveEmpPatch('e2',{in:'08:30',out:'18:30',break:96,lunchStart:'12:30',lunchEnd:'14:06',sched:'own'},'excNotice')"); pg.wait_for_timeout(600)
    pg.evaluate("showTab('team')"); pg.click('[data-edit="e2"]'); pg.wait_for_timeout(300)
    check("H5 alterado na aba Horários → o cadastro já mostra o novo horário", pg.evaluate("[$('empHrIn').value,$('empHrOut').value,$('empHrLa').value]") == ["08:30", "18:30", "12:30"])
    pg.select_option('#empHrMode', 'store'); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(1000)
    check("H6 voltar aos horários gerais pelo cadastro", pg.evaluate(EMP, "e2")["sched"] == "store" and "Horários gerais • Equipe 1" in pg.inner_text('#rosterBody'))
    # legado sem mudar nada: salvar não altera o cálculo
    w0 = pg.evaluate("workMinutes(state.employees.find(e=>e.id==='e4'))")
    pg.click('[data-edit="e4"]'); pg.wait_for_timeout(300); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(900)
    check("H7 cadastro antigo salvo sem mudanças mantém o horário (Eva 08:00–18:00, 96 min)", pg.evaluate(EMP, "e4")["in"] == "08:00" and pg.evaluate("workMinutes(state.employees.find(e=>e.id==='e4'))") == w0)
    # pessoa sem horário pode ser editada sem bloquear
    pg.click('[data-edit="e5"]'); pg.wait_for_timeout(300); pg.fill('#empName', 'Teo Teste Silva'); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(900)
    check("H8 pessoa ainda sem horário pode ser editada (nome) sem bloquear", pg.evaluate(EMP, "e5")["name"] == "Teo Teste Silva")
    pg.click('[data-edit="e5"]'); pg.wait_for_timeout(300); pg.fill('#empHrIn', '09:00'); pg.fill('#empHrOut', '17:00'); pg.wait_for_timeout(100); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(600)
    check("H9 horário incompleto é recusado com mensagem clara", "Confira o horário de trabalho" in pg.inner_text('#empNotice') and pg.evaluate(EMP, "e5")["in"] == "")
    pg.click('#cancelEmployeeEdit'); pg.wait_for_timeout(200)
    # novo funcionário: equipe 1 → horários gerais
    pg.fill('#empName', 'Nova Teste'); pg.select_option('#empRole', 'Vendedor'); pg.select_option('#empTeam', '1'); pg.fill('#empHours', '42h00'); pg.wait_for_timeout(200)
    check("N1 novo funcionário com Equipe 1 vem em 'horários gerais'", pg.evaluate("$('empHrMode').value") == "store")
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(300)
    bx = pg.locator('[data-edit="e0"]').bounding_box()
    check("M1 celular: Editar visível e sem rolagem lateral", bx and bx["x"] + bx["width"] <= 390 and pg.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0, str(bx))
    check("E1 sem erros de JavaScript", not errs, str(errs[:3]))
    b.close()
ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.64 aprovadas")
sys.exit(0 if ok == len(results) else 1)
