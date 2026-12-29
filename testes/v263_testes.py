"""Testes da v2.63 (dados fictícios):
1. Abas na ordem Equipe e setores → Horários e regras → Escala e conferência; o app abre na Equipe.
2. Cargos: incluir e renomear (funcionários, mínimos e equipes acompanham); Gerente/Sub Gerente não são renomeáveis.
3. Importação completa (cargos, dados por pessoa, setores e duplas), sem recadastro manual: cria cargos, atualiza horário e cargo
   de quem já existe (opcional, mostrado na prévia), preserva equipes de almoço e jantar.
4. Escala já salva a partir do início: a importação pede confirmação, refaz as semanas pelos setores e o desfazer as restaura.
Uso: python -X utf8 testes/v263_testes.py
"""
import os, sys, json, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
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
CURTA = [dia("08:00", "18:15", "11:00-12:00", "12:00-13:00")] * 5 + [dia("08:00", "13:00", "10:00-10:15", "10:15-10:30"), {}]
PPL = [("Gerente Um", "Gerente", "1"), ("Sub Dois", "Sub Gerente", "2"), ("Bia Teste", "Vendedor", "1"), ("Joao Teste", "Vendedor", "2"),
       ("Jade Teste", "Vendedor", "1"), ("Mel Teste", "Vendedor", "2"), ("Suza Teste", "Vendedor", "1"), ("Ana Teste", "Vendedor", "2"),
       ("Rita Teste", "Vendedor", ""), ("Eva Teste", "Caixa", "2"), ("Leo Teste", "Caixa", "1")]
def estado():
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "team": t, "sched": "store",
             "admission": "2020-01-01", "vacations": []} for i, (n, r, t) in enumerate(PPL)]
    emps[9].update({"in": "08:00", "out": "18:00", "break": 96}); emps[8].update({"in": "08:00", "out": "18:00", "break": 96, "sched": "own"})
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 4, "Caixa": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6},
           "schedule": {"base": LONGA, "rot": {"on": True, "alt": CURTA}, "periods": []}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Caixa")],
            "configs": {"Local": cfg}, "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "_savedAt": "2026-12-16T12:00:00Z"}
CONF = {"tipo": "escala-setores", "inicio": "2027-01-04",
        "setores": {"balcao": {"equipes": [["João Teste", "Bia Teste"], ["Gerente Um", "Melina Teste"], ["Sub Dois", "Jade Teste"],
                                           ["Suzana Teste", "Ana Teste"], ["Ritinha Teste", "Leonor Teste"]]},
                    "otica": {"dupla": ["Teo Teste", "Ivo Teste"]}, "relojoaria": {"dupla": ["Otto Teste", "Davi Teste"]},
                    "ourivesaria": {"pessoas": ["Caio Teste"]},
                    "financeiro": {"pessoas": ["Eva Teste", "Nina Teste"], "horario": {"entrada": "08:00", "saida": "18:00", "intervalo": 120}}},
        "apelidos": {"Ritinha Teste": ["Rita Teste"]},
        "cargos": ["Gerente", "Sub Gerente", "Vendedor", "Caixa", "Óticos", "Relojoeiro", "Ourives", "Financeiro"],
        "pessoas": {"Teo Teste": {"cargo": "Óticos", "entrada": "08:00", "saida": "18:00", "intervalo": 90, "equipe": "1"}, "Ivo Teste": {"cargo": "Óticos"},
                    "Otto Teste": {"cargo": "Relojoeiro"}, "Davi Teste": {"cargo": "Relojoeiro"}, "Caio Teste": {"cargo": "Ourives"},
                    "Eva Teste": {"entrada": "08:00", "saida": "18:00", "intervalo": 120}, "Nina Teste": {"cargo": "Financeiro", "entrada": "08:00", "saida": "18:00", "intervalo": 120}}}
OFFS = """k=>{const w=state.weeks['Local|'+k];if(!w)return null;const o={};for(const e of state.employees){const r=w.rows[e.id];if(r)o[e.name]=r.join('')}return o}"""
offday = lambda r: [i for i, x in enumerate(r[:6]) if x == "F"]

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); ctx = b.new_context(viewport={"width": 1366, "height": 900}, accept_downloads=True)
    pg = ctx.new_page(); pg.on("dialog", lambda d: d.accept()); pg.clock.set_system_time("2026-12-29T10:00:00")
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", estado())
    pg.reload(); pg.wait_for_timeout(1500)
    v = pg.evaluate("[document.querySelector('meta[name=version]').content,document.title,document.querySelector('h1 .pill').textContent]")
    check("V1 versão 2.63+ em meta, título e selo", float(v[0]) >= 2.63 and v[0] in v[1] and v[0] in v[2], str(v))
    tabs = pg.evaluate("[...document.querySelectorAll('.tabs button')].map(b=>b.textContent.trim())")
    check("T1 abas: Equipe e setores → Horários e regras → Escala e conferência → Configurações", tabs[:3] == ["👥 Equipe e setores", "🕘 Horários e regras", "📅 Escala e conferência"] and "Configurações" in tabs[3], str(tabs))
    check("T2 o app abre na aba Equipe e setores", pg.is_visible('#team') and not pg.is_visible('#month') and pg.evaluate("document.querySelector('.tabs .active').dataset.tab") == "team")
    check("T3 painel de setores e importação completa no topo da Equipe", pg.evaluate("$('team').firstElementChild.id") == "sectorsPanel" and "configuração completa" in pg.inner_text('#secImportBtn'))
    teams0 = pg.evaluate("Object.fromEntries(state.employees.map(e=>[e.name,e.team||'']))")

    # cargos
    pg.fill('#newRoleName', 'Estoquista'); pg.click('#saveRoleBtn'); pg.wait_for_timeout(500)
    check("C1 incluir cargo novo", pg.evaluate("state.roles.some(r=>r.name==='Estoquista')"))
    r = pg.evaluate("async()=>await renameRole('Vendedor','Consultor de Vendas')")
    check("C2 renomear cargo: funcionários, mínimo e equipes acompanham", r["ok"] and pg.evaluate("state.employees.filter(e=>e.role==='Consultor de Vendas').length===7&&config().minimum['Consultor de Vendas']===4&&!('Vendedor' in config().minimum)&&config().teams.roles.includes('Consultor de Vendas')"), r["msg"])
    r2 = pg.evaluate("async()=>await renameRole('Gerente','Chefe')")
    check("C3 Gerente/Sub Gerente não são renomeáveis (regra de gerência)", not r2["ok"] and pg.evaluate("state.roles.some(r=>r.name==='Gerente')"))
    check("C4 botão Renomear na lista de cargos (exceto gerência)", pg.locator('[data-renrole="Caixa"]').count() == 1 and pg.locator('[data-renrole="Gerente"]').count() == 0)
    pg.evaluate("async()=>await renameRole('Consultor de Vendas','Vendedor')")

    # escala de janeiro já salva (rodízio anterior)
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '04/01/2027'); pg.fill('#rangeEnd', '31/01/2027'); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(5000)
    jan_antes = {k: pg.evaluate(OFFS, k) for k in ("2027-01-04", "2027-01-25")}
    check("S0 janeiro salvo no rodízio anterior", all(jan_antes.values()) and len(jan_antes["2027-01-04"]) == 11)

    # importação completa
    pg.evaluate("showTab('team')")
    f = os.path.join(tempfile.gettempdir(), "v263_conf.json"); open(f, "w", encoding="utf-8").write(json.dumps(CONF, ensure_ascii=False))
    pg.set_input_files('#secImportFile', f); pg.wait_for_timeout(400)
    ents = pg.evaluate("secImp.entries.map(x=>[x.name,x.choice])")
    for i, (n, c) in enumerate(ents):
        if not c: pg.select_option(f'[data-secimp="{i}"]', "new")
    pg.wait_for_timeout(200)
    prev = pg.inner_text('#secImport')
    check("I1 prévia mostra a atualização de horário de quem já existe", "Atualiza: horário 08:00–18:00, intervalo 96 min → 08:00–18:00, intervalo 120 min" in prev, prev[:200])
    check("I2 prévia avisa a escala já salva a partir de 04/01 e pede confirmação", "Já existe escala salva a partir de 04/01/2027: 4 semana(s)" in prev and pg.locator('#secReplace').count() == 1)
    with pg.expect_download(): pg.click('#secBackup')
    pg.wait_for_timeout(300); pg.check('#secConfirm'); pg.wait_for_timeout(200)
    check("I3 sem confirmar a substituição, Aplicar continua bloqueado", pg.evaluate("$('secApply').disabled"))
    pg.check('#secReplace'); pg.wait_for_timeout(200)
    check("I4 confirmada a substituição: Aplicar liberado", not pg.evaluate("$('secApply').disabled"))
    pg.click('#secApply'); pg.wait_for_timeout(2000)
    E = {e["name"]: e for e in pg.evaluate("state.employees.map(e=>({name:e.name,role:e.role,team:e.team||'',in:e.in||'',out:e.out||'',br:e.break||'',s:e.sector||'',t:e.sectorTeam||0}))")}
    check("I5 cargos da lista criados (Óticos, Relojoeiro, Ourives, Financeiro)", pg.evaluate("['Óticos','Relojoeiro','Ourives','Financeiro'].every(n=>state.roles.some(r=>r.name===n))"))
    check("I6 novos com cargo, horário e equipe do arquivo (Teo); sem horário quando o arquivo não traz (Ivo)", (E["Teo Teste"]["role"], E["Teo Teste"]["in"], E["Teo Teste"]["br"], E["Teo Teste"]["team"]) == ("Óticos", "08:00", 90, "1") and E["Ivo Teste"]["in"] == "" and E["Nina Teste"]["br"] == 120)
    check("I7 horário de quem já existia atualizado conforme o arquivo (Eva 120 min), cargo mantido", (E["Eva Teste"]["br"], E["Eva Teste"]["role"], E["Eva Teste"]["s"]) == (120, "Caixa", "financeiro"))
    check("I8 equipes de almoço e jantar preservadas", all(E[n]["team"] == t for n, t in teams0.items()), str({n: E[n]["team"] for n in teams0}))
    check("I9 composição das duplas do arquivo", E["Joao Teste"]["t"] == 1 and E["Gerente Um"]["t"] == 2 and E["Mel Teste"]["t"] == 2 and E["Sub Dois"]["t"] == 3 and E["Jade Teste"]["t"] == 3)
    j = {k: pg.evaluate(OFFS, k) for k in ("2027-01-04", "2027-01-25")}
    check("I10 janeiro refeito pelos setores (04/01: Dupla 1 seg … Dupla 5 sex; 25/01 válido)",
          offday(j["2027-01-04"]["Joao Teste"]) == [0] and offday(j["2027-01-04"]["Gerente Um"]) == [1] and offday(j["2027-01-04"]["Sub Dois"]) == [2] and offday(j["2027-01-04"]["Rita Teste"]) == [4]
          and pg.evaluate("['2027-01-04','2027-01-11','2027-01-18','2027-01-25'].every(k=>weekIsValidNow(state.weeks['Local|'+k])&&state.weeks['Local|'+k].sectorPlan)"))
    check("I11 relatório informa as semanas refeitas", "4 refeita(s)" in pg.inner_text('#sectorsNotice'))
    pg.reload(); pg.wait_for_timeout(1500)
    check("I12 após recarregar: janeiro continua pelos setores (sem regeração silenciosa)", pg.evaluate(OFFS, "2027-01-04") == j["2027-01-04"])
    pg.evaluate("showTab('team')"); pg.click('#secUndo'); pg.wait_for_timeout(1500)
    check("U1 desfazer: cadastro original e janeiro anterior restaurados", pg.evaluate("state.employees.length") == 11 and {k: pg.evaluate(OFFS, k) for k in jan_antes} == jan_antes)
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(300)
    check("M1 celular 390 px sem rolagem lateral na Equipe", pg.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0)
    check("E1 sem erros de JavaScript", not errs, str(errs[:3]))
    b.close()
ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.63 aprovadas")
sys.exit(0 if ok == len(results) else 1)
