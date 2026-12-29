"""Testes da v2.62 (dados fictícios) — calendário único da loja com setores e regras de folga por setor:
1. Importação da configuração de setores: casamento de nomes (igual / parecido / apelido / novo), sem duplicar, exige backup,
   prévia, aplicação, desfazer e restauração do backup.
2. Regras: Balcão e Caixa (fila de 5 equipes), Ótica (seg/ter alternando), Relojoaria (seg/qui alternando), Ourivesaria (sáb+dom),
   Financeiro (manual com alertas de 42 h e de dois descansos). Gerente e Sub Gerente nunca de folga no mesmo dia.
3. Feriado, loja fechada, férias e exceção manual não deslocam os ciclos; feriado na folga não gera 3º DSR.
4. Calendário com filtros (setor, equipe, funcionário), impressão completa e por setor, CSV com coluna Setor, lembrete de backup.
Uso: python -X utf8 testes/v262_testes.py   (sobe o servidor local sozinho)
"""
import os, sys, json, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor, CAPTURAS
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

# Cadastro fictício com a mesma estrutura da loja (11 pessoas; os novos setores vêm pelo arquivo).
PPL = [("Gerente Um", "Gerente", "1"), ("Sub Dois", "Sub Gerente", "2"), ("Bia Teste", "Vendedor", "1"), ("Joao Teste", "Vendedor", "2"),
       ("Jade Teste", "Vendedor", "1"), ("Mel Teste", "Vendedor", "2"), ("Suza Teste", "Vendedor", "1"), ("Ana Teste", "Vendedor", "2"),
       ("Rita Teste", "Vendedor", "1"), ("Eva Teste", "Caixa", "2"), ("Leo Teste", "Caixa", "1")]
def estado():
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "team": t, "sched": "store",
             "admission": "2020-01-01", "vacations": []} for i, (n, r, t) in enumerate(PPL)]
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 4, "Caixa": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6},
           "schedule": {"base": LONGA, "rot": {"on": True, "alt": CURTA}, "periods": []}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Caixa", "Ourives", "Relojoeiro", "Óticos")],
            "configs": {"Local": cfg}, "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "_savedAt": "2026-12-16T12:00:00Z"}

CONF = {"tipo": "escala-setores", "inicio": "2027-01-04",
        "setores": {"balcao": {"equipes": [["Gerente Um", "Jade Teste"], ["João Teste", "Bia Teste"], ["Sub Dois", "Melina Teste"],
                                           ["Suzana Teste", "Ana Teste"], ["Ritinha Teste", "Leonor Teste"]]},
                    "otica": {"dupla": ["Teo Teste", "Ivo Teste"]}, "relojoaria": {"dupla": ["Otto Teste", "Davi Teste"]},
                    "ourivesaria": {"pessoas": ["Caio Teste"]},
                    "financeiro": {"pessoas": ["Eva Teste", "Nina Teste"], "horario": {"entrada": "08:00", "saida": "18:00", "intervalo": 120}}},
        "apelidos": {"Ritinha Teste": ["Rita Teste"]},
        "cargosNovos": {"Teo Teste": "Óticos", "Ivo Teste": "Óticos", "Otto Teste": "Relojoeiro", "Davi Teste": "Relojoeiro", "Caio Teste": "Ourives", "Nina Teste": "Financeiro"}}

def carregar(pg, st):
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st)
    pg.reload(); pg.wait_for_timeout(1500)

def gerar(pg, ini, fim):
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', ini); pg.fill('#rangeEnd', fim); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(6000)

OFFS = """k=>{const w=state.weeks['Local|'+k];if(!w)return null;const o={};for(const e of state.employees){const r=w.rows[e.id];if(r)o[e.name]=r.join('')}return o}"""
def offday(rowstr):  # dias de folga (F) de segunda a sábado
    return [i for i, x in enumerate(rowstr[:6]) if x == "F"]

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p)
    ctx = b.new_context(viewport={"width": 1366, "height": 900}, accept_downloads=True)
    pg = ctx.new_page(); pg.on("dialog", lambda d: d.accept())
    pg.clock.set_system_time("2026-12-28T10:00:00")
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    carregar(pg, estado())
    v = pg.evaluate("[document.querySelector('meta[name=version]').content,document.title,document.querySelector('h1 .pill').textContent]")
    check("V1 versão 2.62+ em meta, título e selo", float(v[0]) >= 2.62 and v[0] in v[1] and v[0] in v[2], str(v))
    check("V2 sem setores configurados: nada muda (regra inativa)", pg.evaluate("!sectorRuleOn('2027-01-04')&&makeWeek('2027-01-04')?.sectorPlan!==true"))

    gerar(pg, "28/12/2026", "03/01/2027")
    antes = pg.evaluate(OFFS, "2026-12-28")
    check("V3 semana anterior ao início gerada pelo rodízio atual", antes is not None and len(antes) == 11, str(antes and len(antes)))

    # ---------- 1. Importação ----------
    pg.evaluate("showTab('team')"); pg.wait_for_timeout(300)
    check("I1 painel 'Setores e regras de folga' na aba Equipe", pg.is_visible('#sectorsPanel'))
    f = os.path.join(tempfile.gettempdir(), "v262_setores_ficticio.json"); open(f, "w", encoding="utf-8").write(json.dumps(CONF, ensure_ascii=False))
    pg.set_input_files('#secImportFile', f); pg.wait_for_timeout(400)
    how = pg.evaluate("secImp.entries.map(x=>[x.name,x.how,x.choice])")
    H = {n: (h, c) for n, h, c in how}
    check("I2 nome igual ignorando acento casa automático (João = Joao)", H["João Teste"] == ("igual", "e3"), str(H["João Teste"]))
    check("I3 nomes parecidos: sugestão a confirmar (Melina→Mel, Suzana→Suza, Leonor→Leo)", H["Melina Teste"] == ("parecido", "e5") and H["Suzana Teste"] == ("parecido", "e6") and H["Leonor Teste"] == ("parecido", "e10"), str([H[k] for k in ("Melina Teste", "Suzana Teste", "Leonor Teste")]))
    check("I4 apelido do arquivo casa (Ritinha→Rita)", H["Ritinha Teste"] == ("apelido", "e8"), str(H["Ritinha Teste"]))
    novos = [n for n in ("Teo Teste", "Ivo Teste", "Otto Teste", "Davi Teste", "Caio Teste", "Nina Teste")]
    check("I5 fora do cadastro: não casa nem duplica sozinho (fica 'escolha')", all(H[n] == ("não encontrado", "") for n in novos), str([H[n] for n in novos]))
    check("I6 Aplicar bloqueado sem escolha e sem backup", pg.evaluate("$('secApply').disabled") and "exporte o backup" in pg.inner_text('#secImport').lower())
    for i, (n, h, c) in enumerate(how):
        if n in novos:
            pg.select_option(f'[data-secimp="{i}"]', "new")
    pg.wait_for_timeout(200)
    check("I7 ainda bloqueado: falta backup", pg.evaluate("$('secApply').disabled"))
    with pg.expect_download() as dl:
        pg.click('#secBackup')
    bk = dl.value; bkpath = os.path.join(tempfile.gettempdir(), "v262_backup.json"); bk.save_as(bkpath)
    bkst = json.load(open(bkpath, encoding="utf-8"))
    check("I8 backup JSON exportado com o cadastro atual (11 pessoas)", len(bkst["employees"]) == 11 and "weeks" in bkst)
    pg.wait_for_timeout(300)
    check("I9 ainda bloqueado: falta conferir as correspondências ⚠", pg.evaluate("$('secApply').disabled"))
    pg.check('#secConfirm'); pg.wait_for_timeout(200)
    check("I10 com backup e conferência: Aplicar liberado", not pg.evaluate("$('secApply').disabled"))
    pg.click('#secApply'); pg.wait_for_timeout(1500)
    E = pg.evaluate("state.employees.map(e=>({id:e.id,n:e.name,r:e.role,s:e.sector||'',t:e.sectorTeam||0,f:e.scaleFrom||'',team:e.team||'',in:e.in||'',out:e.out||'',br:e.break||''}))")
    byn = {e["n"]: e for e in E}
    check("I11 17 pessoas, sem duplicar quem já existia", len(E) == 17 and len(set(e["n"] for e in E)) == 17, str(len(E)))
    check("I12 cadastro existente mantém nome, cargo e equipe de intervalo", byn["Mel Teste"]["s"] == "balcao" and byn["Mel Teste"]["t"] == 3 and byn["Mel Teste"]["team"] == "2" and byn["Eva Teste"]["s"] == "financeiro" and byn["Eva Teste"]["r"] == "Caixa")
    check("I13 novos: cargo do arquivo, setor, posição, início 04/01/2027, sem equipe de intervalo", byn["Teo Teste"]["r"] == "Óticos" and byn["Teo Teste"]["s"] == "otica" and byn["Teo Teste"]["t"] == 1 and byn["Ivo Teste"]["t"] == 2 and byn["Caio Teste"]["s"] == "ourivesaria" and all(byn[n]["f"] == "2027-01-04" and byn[n]["team"] == "" for n in novos))
    check("I14 Financeiro novo com horário 08:00–18:00 e 2 h de intervalo; demais novos sem horário (listados)", (byn["Nina Teste"]["in"], byn["Nina Teste"]["out"], byn["Nina Teste"]["br"]) == ("08:00", "18:00", 120) and byn["Teo Teste"]["in"] == "" and "SEM horário" in pg.inner_text('#sectorsNotice'))
    check("I15 cargo 'Financeiro' criado", pg.evaluate("state.roles.some(r=>r.name==='Financeiro')"))
    check("I16 registro para desfazer guardado e início configurado", pg.evaluate("!!state.sectorMigration&&state.sectorMigration.employees.length===11&&config().sectors.start==='2027-01-04'"))
    depois = pg.evaluate(OFFS, "2026-12-28")
    check("I17 semana anterior ao início intacta e válida (novos não são exigidos antes de 04/01)", {k: v for k, v in depois.items() if k in antes} == antes and pg.evaluate("weekIsValidNow(state.weeks['Local|2026-12-28'])"))
    pv = pg.inner_text('#sectorsBoard')
    check("I18 prévia da semana inicial no painel", "Semana de 04/01/2027" in pv and "Semana de 11/01/2027" in pv)

    # ---------- 2. Geração e regras ----------
    gerar(pg, "04/01/2027", "14/02/2027")
    weeks = ["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01", "2027-02-08"]
    W = {k: pg.evaluate(OFFS, k) for k in weeks}
    st = pg.evaluate("k=>{const w=state.weeks['Local|'+k];return w?{s:w.status,i:w.issues,sp:!!w.sectorPlan}:null}", "2027-01-04")
    check("R0 semana de 04/01 gerada pela regra por setor, sem bloqueio", st and st["sp"] and not st["i"], str(st))
    eq = [["Gerente Um", "Jade Teste"], ["Joao Teste", "Bia Teste"], ["Sub Dois", "Mel Teste"], ["Suza Teste", "Ana Teste"], ["Rita Teste", "Leo Teste"]]
    w1 = W["2027-01-04"]
    check("R1 04–08/01 Balcão e Caixa: Equipe 1 seg, 2 ter, 3 qua, 4 qui, 5 sex (dupla junta)", all(offday(w1[n]) == [t] for t, g in enumerate(eq) for n in g), str({n: w1[n] for g in eq for n in g}))
    check("R2 04/01 Ótica: Teo seg, Ivo ter", offday(w1["Teo Teste"]) == [0] and offday(w1["Ivo Teste"]) == [1])
    check("R3 04/01 Relojoaria: Otto seg, Davi qui", offday(w1["Otto Teste"]) == [0] and offday(w1["Davi Teste"]) == [3])
    check("R4 Ourivesaria: Caio seg–sex trabalha, folga sábado e domingo", w1["Caio Teste"] == "TTTTTFF", w1["Caio Teste"])
    w2 = W["2027-01-11"]
    check("R5 semana 11/01: Ótica inverte (Teo ter, Ivo seg)", offday(w2["Teo Teste"]) == [1] and offday(w2["Ivo Teste"]) == [0])
    check("R6 semana 11/01: Relojoaria inverte (Otto qui, Davi seg)", offday(w2["Otto Teste"]) == [3] and offday(w2["Davi Teste"]) == [0])
    check("R7 semana 11/01: cada equipe anda um dia (E1 ter … E5 seg)", all(offday(w2[g[0]]) == [(t + 1) % 5] for t, g in enumerate(eq)))
    w6 = W["2027-02-08"]
    check("R8 08/02/2027: Equipe 1 volta para segunda", offday(w6["Gerente Um"]) == [0] and offday(w6["Jade Teste"]) == [0] and offday(w6["Rita Teste"]) == [4], str(w6["Gerente Um"]))
    sat_ok = all(W[k][n][5] == "T" and W[k][n][6] == "F" for k in weeks for g in eq for n in g) and all(W[k][n][5] == "T" for k in weeks for n in ("Teo Teste", "Ivo Teste", "Otto Teste", "Davi Teste"))
    check("R9 sábado: Balcão/Ótica/Relojoaria trabalham; domingo: todos folgam", sat_ok and all(W[k][n][6] == "F" for k in weeks for n in W[k]))
    check("R10 exatamente 2 descansos por pessoa em todas as semanas", all(W[k][n].count("F") == 2 for k in weeks for n in W[k] if n != "Nina Teste" or True), str([(k, n, W[k][n]) for k in weeks for n in W[k] if W[k][n].count("F") != 2][:4]))
    check("R11 Gerente e Sub Gerente nunca de folga no mesmo dia", all(not set(offday(W[k]["Gerente Um"])) & set(offday(W[k]["Sub Dois"])) for k in weeks))
    check("R12 semanas 04/01 a 14/02 válidas (sem bloqueio)", pg.evaluate("ks=>ks.every(k=>weekIsValidNow(state.weeks['Local|'+k]))", weeks))
    gs = pg.evaluate("""()=>{const r={...state.weeks['Local|2027-01-04'].rows},g=state.employees.find(e=>e.role==='Gerente'),s=state.employees.find(e=>e.role==='Sub Gerente');
      r[g.id]=[...r[g.id]];r[s.id]=[...r[s.id]];r[g.id][2]='F';r[g.id][0]='T';return evaluate(r,STORE,'2027-01-04').issues}""")
    check("R13 Gerente + Sub de folga no mesmo dia bloqueia", any(i.startswith("Gerência: Gerente e Sub Gerente") for i in gs), str(gs[:2]))
    cov = pg.evaluate("""()=>{const r={...state.weeks['Local|2027-01-04'].rows},a=state.employees.find(e=>e.name==='Ivo Teste');r[a.id]=['F','F','T','T','T','T','F'];return evaluate(r,STORE,'2027-01-04').alerts.filter(x=>/Ótica com 0\\/1/.test(x))}""")
    check("R14 alerta de cobertura mínima por setor (Ótica 0/1)", len(cov) == 1, str(cov))

    # ---------- 3. Financeiro manual ----------
    fin = pg.evaluate("""()=>{const r={...state.weeks['Local|2027-01-04'].rows},m=state.employees.find(e=>e.name==='Nina Teste');r[m.id]=['T','T','T','T','T','T','F'];const ev=evaluate(r,STORE,'2027-01-04');return {i:ev.issues,a:ev.alerts}}""")
    fa = " | ".join(fin["a"])
    check("F1 Financeiro sem dois descansos: 🔴 alerta, não bloqueia", "Nina Teste" in fa and "dois descansos" in fa and not any("Nina" in i for i in fin["i"]), fa[:300])
    check("F2 Financeiro acima de 42 h: alerta", any("Nina Teste" in x and ("42" in x or "horas" in x.lower()) for x in fin["a"]), fa[:400])
    check("F3 Financeiro proposto com sábado e domingo de descanso (editável)", W["2027-01-04"]["Nina Teste"] == "TTTTTFF")

    # ---------- 4. Feriado, loja fechada, férias e exceção ----------
    pg.evaluate("async()=>{state.localHolidays={...(state.localHolidays||{}),'2027-01-13':true};state.specialModes={...(state.specialModes||{}),'2027-01-21':'none'};state.specialDays={...(state.specialDays||{}),'2027-01-21':'Loja fechada (teste)'};const e=state.employees.find(x=>x.name==='Bia Teste');e.vacations=[{start:'2027-01-25',end:'2027-01-31'}];await savePersistent({offerPicker:false})}")
    gerar(pg, "11/01/2027", "07/02/2027")
    X = {k: pg.evaluate(OFFS, k) for k in weeks[1:5]}
    w2b = X["2027-01-11"]
    check("H1 feriado 13/01 (qua): Equipe 2 com folga na data mantém F, sem 3º DSR", offday(w2b["Joao Teste"]) == [2] and w2b["Joao Teste"].count("F") == 2)
    check("H2 feriado 13/01: quem trabalharia fica dispensado (H) e o ciclo dos outros não muda", w2b["Gerente Um"][2] == "H" and all(offday(w2b[g[0]]) == offday(w2[g[0]]) for g in eq) and offday(w2b["Teo Teste"]) == [1])
    w3 = X["2027-01-18"]
    check("H3 loja fechada 21/01 (qui): folgas do ciclo mantidas (Equipe 2 e Davi) e ninguém desloca", offday(w3["Joao Teste"]) == [3] and offday(w3["Davi Teste"]) == [3] and w3["Gerente Um"][3] == "H" and offday(w3["Gerente Um"]) == [2])
    w4 = X["2027-01-25"]
    check("H4 férias (Bia 25–31/01): marcada V, dupla e demais seguem o ciclo", "V" in w4["Bia Teste"] and offday(w4["Joao Teste"]) == [4] and offday(w4["Gerente Um"]) == [3])
    check("H5 semana seguinte às férias segue a data (01/02: Equipe 2 seg)", offday(X["2027-02-01"]["Bia Teste"]) == [0])
    # exceção manual pela tela Ajustar folgas (só nesta semana)
    pg.evaluate("showTab('month');monthShown='2027-02';selectedMonthDay='2027-02-02';drawMonth();$('meBox').open=true"); pg.wait_for_timeout(300)
    jade = byn["Jade Teste"]["id"]
    ok = pg.evaluate("""id=>{$('meAct').value='move';$('meEmp').value=id;$('meEmp').dispatchEvent(new Event('change'));document.querySelector('input[name=meScope][value=week]').checked=true;for(const t of [...$('meTo').options]){if(!t.value)continue;$('meTo').value=t.value;$('meTo').dispatchEvent(new Event('change'));if(!$('meSave').disabled)return t.value}return null}""", jade)
    check("H7 exceção 'só nesta semana' permitida", ok is not None, str(ok))
    if ok is not None:
        pg.click('#meSave'); pg.wait_for_timeout(1200)
    after = pg.evaluate(OFFS, "2027-02-01")
    check("H8 exceção aplicada só para a pessoa e só nesta semana", after["Jade Teste"] != W["2027-02-01"]["Jade Teste"] and after["Gerente Um"] == W["2027-02-01"]["Gerente Um"])
    gerar(pg, "08/02/2027", "14/02/2027")
    check("H9 semana seguinte não é reiniciada pela exceção (08/02 Equipe 1 seg)", offday(pg.evaluate(OFFS, "2027-02-08")["Jade Teste"]) == [0])
    # alteração permanente da equipe/dupla de folga (nesta semana e nos próximos rodízios)
    ger = byn["Gerente Um"]["id"]
    g = pg.evaluate("id=>permPlan({week:'2027-01-25'},'move',id,null,0)", ger)
    check("P1 permanente: Gerente não pode ir para a equipe da Sub Gerente", "Gerente e Sub Gerente" in (g.get("err") or ""), str(g.get("err")))
    pg.evaluate("state.lastPeriod={start:'2027-01-04',end:'2027-02-14'};showTab('month');monthShown='2027-01';selectedMonthDay='2027-01-25';drawMonth();$('meBox').open=true"); pg.wait_for_timeout(300)
    prev = pg.evaluate("""id=>{$('meAct').value='move';$('meEmp').value=id;$('meEmp').dispatchEvent(new Event('change'));document.querySelector('input[name=meScope][value=perm]').checked=true;
      if(![...$('meTo').options].some(o=>o.value==='0'))return 'sem opção segunda';$('meTo').value='0';$('meTo').dispatchEvent(new Event('change'));return $('mePreview').innerText+' |save='+!$('meSave').disabled}""", jade)
    check("P2 permanente por setor: prévia mostra a nova equipe e as semanas recalculadas", "equipe de folga 3" in prev and "Permanente" in prev and "|save=true" in prev, prev[-300:])
    pg.click('#meSave'); pg.wait_for_timeout(1500)
    P = {k: pg.evaluate(OFFS, k) for k in ("2027-01-25", "2027-02-01", "2027-02-08")}
    check("P3 Jade passa à equipe 3 (cadastro) e folga com ela nas semanas seguintes", pg.evaluate("id=>state.employees.find(e=>e.id===id).sectorTeam", jade) == 3 and offday(P["2027-01-25"]["Jade Teste"]) == [0] and offday(P["2027-02-01"]["Jade Teste"]) == [1] and offday(P["2027-02-08"]["Jade Teste"]) == [2], str({k: v["Jade Teste"] for k, v in P.items()}))
    check("P4 demais pessoas e o ciclo não mudam", offday(P["2027-02-08"]["Gerente Um"]) == [0] and offday(P["2027-02-08"]["Sub Dois"]) == [2])
    pg.evaluate("state.lastPeriod={start:'2027-01-04',end:'2027-02-14'};showTab('month');monthShown='2027-01';selectedMonthDay='2027-01-25';drawMonth();$('meBox').open=true"); pg.wait_for_timeout(300)
    pg.click('#meUndo'); pg.wait_for_timeout(1500)
    check("P5 desfazer o permanente: volta à equipe 1 e às semanas anteriores", pg.evaluate("id=>state.employees.find(e=>e.id===id).sectorTeam", jade) == 1 and offday(pg.evaluate(OFFS, "2027-02-08")["Jade Teste"]) == [0])

    # ---------- 5. Calendário, filtros, impressão, CSV ----------
    pg.evaluate("state.lastPeriod={start:'2027-01-04',end:'2027-02-14'};showTab('month');monthShown='2027-01';selectedMonthDay='2027-01-04';drawMonth()"); pg.wait_for_timeout(400)
    check("C1 filtros de setor, equipe e funcionário no calendário", pg.is_visible('#cfSector') and pg.is_visible('#cfTeam') and pg.is_visible('#cfEmp'))
    check("C2 chips coloridos pelo setor", pg.locator('[data-month-day="2027-01-04"] .cal-sec').count() >= 3)
    pg.select_option('#cfSector', 'otica'); pg.wait_for_timeout(300)
    c4 = pg.inner_text('[data-month-day="2027-01-04"]'); c5 = pg.inner_text('[data-month-day="2027-01-05"]')
    check("C3 filtro Ótica: 04/01 só Teo, 05/01 só Ivo", "Teo" in c4 and "Gerente" not in c4 and "Otto" not in c4 and "Ivo" in c5, c4.replace("\n", " / "))
    pg.select_option('#cfSector', ''); pg.select_option('#cfTeam', 'f3'); pg.wait_for_timeout(300)
    c6 = pg.inner_text('[data-month-day="2027-01-06"]')
    check("C4 filtro Equipe 3 (folga): 06/01 Sub Dois e Mel", "Sub" in c6 and "Mel" in c6 and "Gerente" not in pg.inner_text('[data-month-day="2027-01-04"]'), c6.replace("\n", " / "))
    pg.select_option('#cfTeam', ''); pg.select_option('#cfEmp', byn["Caio Teste"]["id"]); pg.wait_for_timeout(300)
    check("C5 filtro por funcionário (Caio): só aparece nos sábados", "Caio" in pg.inner_text('[data-month-day="2027-01-09"]') and "Caio" not in pg.inner_text('[data-month-day="2027-01-04"]'))
    pg.click('#cfClear'); pg.wait_for_timeout(300)
    check("C6 limpar filtros volta ao calendário completo", "Gerente" in pg.inner_text('[data-month-day="2027-01-04"]'))
    pg.locator('#month').screenshot(path=os.path.join(CAPTURAS, "v262_calendario_jan2027.png"))
    full = pg.evaluate("reportData('2027-01-01','2027-01-31','')")
    rel = pg.evaluate("reportData('2027-01-01','2027-01-31','relojoaria')")
    check("C7 impressão completa: todos os setores com sigla", "(Ót)" in full and "(Rel)" in full and "(BC)" in full and "Caio" in full)
    check("C8 impressão por setor (Relojoaria): só Otto e Davi", "Relojoaria" in rel and "Otto" in rel and "Davi" in rel and "Teo" not in rel and "Gerente Um" not in rel)
    pg.evaluate("showTab('print')"); pg.fill('#prMonth', '2027-01'); pg.wait_for_timeout(100)
    pg.evaluate("()=>{window._dl=window.download;window.download=(n,c)=>window._csv=c}")
    pg.click('#csvBtn'); pg.wait_for_timeout(400)
    csv = (pg.evaluate("window._csv") or "").lstrip("\ufeff").splitlines()
    pg.evaluate("window.download=window._dl")
    import csv as _csv
    linhas = list(_csv.reader(csv, delimiter=";" if csv[0].count(";") > csv[0].count(",") else ","))
    hdr = linhas[0]
    check("C9 CSV: colunas atuais mantidas + 'Setor' no fim", hdr[:12] == ['Data', 'Dia', 'Funcionário', 'Cargo', 'Situação', 'Equipe', 'Entrada', 'Saída', 'Almoço', 'Jantar', 'Horas no dia', 'Data especial'] and hdr[12] == "Setor", str(hdr))
    toni = [l for l in linhas if "Teo Teste" in l]
    check("C10 CSV: linhas com o setor preenchido e 13 colunas", toni and all(l[-1] == "Ótica" for l in toni) and all(len(l) == 13 for l in linhas[1:] if l), str((toni[:1] or [''])[0]))
    pg.evaluate("$('prSector').value='otica'"); check("C11 seletor de setor na impressão", pg.evaluate("$('prSector').options.length===6"))

    # ---------- 6. Lembrete de backup, desfazer, restaurar ----------
    pg.evaluate("async()=>{state.employees[0].level='x';await savePersistent({offerPicker:false})}"); pg.wait_for_timeout(400)
    check("B1 lembrete de backup visível com alteração não exportada", pg.is_visible('#backupReminder') and "não exportadas" in pg.inner_text('#backupReminder'))
    with pg.expect_download():
        pg.click('#backupNow')
    pg.wait_for_timeout(300)
    check("B2 após exportar: lembrete some", not pg.is_visible('#backupReminder'))
    nweeks = pg.evaluate("Object.keys(state.weeks).length")
    pg.evaluate("showTab('team')"); pg.click('#secUndo'); pg.wait_for_timeout(1200)
    check("B3 desfazer: volta às 11 pessoas, sem setores, escalas salvas preservadas", pg.evaluate("state.employees.length===11&&!state.employees.some(e=>e.sector)&&!config().sectors?.start&&!state.sectorMigration") and pg.evaluate("Object.keys(state.weeks).length") == nweeks)
    pg.evaluate("async st=>{await loadExternalData(st)}", bkst); pg.wait_for_timeout(1200)
    check("B4 restauração do backup JSON exportado antes da migração", pg.evaluate("state.employees.length===11&&!state.employees.some(e=>e.sector)") and pg.evaluate(OFFS, "2026-12-28") == antes)

    # ---------- 7. Celular ----------
    pg.set_viewport_size({"width": 390, "height": 844})
    over = []
    for t in ("month", "team", "scale"):
        pg.evaluate(f"showTab('{t}')"); pg.wait_for_timeout(300)
        over.append(pg.evaluate("document.documentElement.scrollWidth-innerWidth"))
    check("M1 celular 390 px: sem rolagem lateral (calendário, equipe, escala)", all(x <= 0 for x in over), str(over))
    check("E1 sem erros de JavaScript", not errs, str(errs[:3]))
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.62 aprovadas")
sys.exit(0 if ok == len(results) else 1)
