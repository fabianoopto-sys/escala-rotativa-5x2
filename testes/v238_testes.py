"""Testes da v2.38 (simplificação; dados fictícios): passo a passo, avançado recolhido,
horário da equipe no cadastro (um lugar só) e nomes curtos das abas.
Uso: python -X utf8 testes/v238_testes.py   (sobe o servidor local sozinho)
"""
import os, sys, types; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
import json
from playwright.sync_api import sync_playwright
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "v237_testes.py"), encoding="utf-8").read().split("\nservidor()")[0]
W = types.ModuleType("v237"); W.__dict__["__file__"] = __file__; exec(_src, W.__dict__)

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))

    # S — passo a passo
    W.load(pg, W.state()); pg.wait_for_timeout(200)
    t = pg.inner_text('#stepsBar')
    check("S1 passo a passo com 4 etapas e backup", all(x in t for x in ("1. Equipe", "2. Horários", "3. Gerar escala", "4. Conferir e imprimir", "Backup")), t[:160])
    check("S2 equipe ✓ e horários pendentes destacados", pg.locator('[data-step="team"].st-ok').count() == 1 and pg.locator('[data-step="hours"].st-todo.st-next').count() == 1)
    pg.click('[data-step="hours"]'); pg.wait_for_timeout(200)
    check("S3 clicar na etapa abre a aba", not pg.locator('#hours').get_attribute('class').count('hidden'))
    pg.click('#stepBackup'); pg.wait_for_timeout(200)  # v2.56: Backup num lugar só
    check("S4 botão Backup abre a área de backup (guardar e restaurar)", pg.is_visible('#exportBackup') and pg.is_visible('#importBackupBtn') and pg.locator('#stepBackup.st-cur').count() == 1)
    W.load(pg, W.state(schedule={"base": W.BASE, "periods": []}, weeks={"Local|2026-12-14": W.wk("2026-12-14", "TTTTFTF", "TTTTFTF"), "Local|2099-01-05": W.wk("2099-01-05", "TTTTTFF", "TTTTTFF")}))
    check("S5 com horários e escala futura, etapas ✓", pg.locator('[data-step="hours"].st-ok').count() == 1 and pg.locator('[data-step="scale"].st-ok').count() == 1)

    # H — horário da equipe no cadastro (um lugar só)
    pg.evaluate("showTab('team')"); pg.click('[data-edit="e1"]'); pg.wait_for_timeout(200)
    # v2.56: o cadastro só informa a origem do horário; os horários ficam na aba Horários
    check("H1 pessoa da Equipe 1: cadastro sem campos de horário, informa 'Horários gerais • Equipe 1'", pg.locator('#employeeForm #empIn').count() == 0 and "Horários gerais • Equipe 1" in pg.inner_text('#empSchedInfo'))
    check("H2 conta da equipe na lista (8h24/dia, 42h00)", "42h00" in pg.inner_text('#rosterBody'))
    pg.select_option('#empTeam', ''); pg.wait_for_timeout(100)
    check("H3 sem equipe: passa a jornada diferenciada (aba Horários)", "Jornada diferenciada" in pg.inner_text('#empSchedInfo'))
    pg.click('[data-edit="e2"]'); pg.wait_for_timeout(100)
    check("H4 cargo fora das equipes (Caixa) usa a própria jornada, listada em Exceções individuais", "Jornada diferenciada: 08:00" in pg.inner_text('#empSchedInfo') and 'data-exc-edit="e2"' in pg.evaluate("(renderExc(),$('excList').innerHTML)"))


    # R — 2.39: horários na impressão e no CSV (inclusive período especial)
    natal = [W.day("09:00", "22:00", "11:00-13:00", "13:00-15:00", "18:00-19:00", "19:00-20:00")] * 4 + [W.day()] * 3
    sched = {"base": W.BASE, "periods": [{"id": "n", "name": "Natal", "start": "2026-12-14", "end": "2026-12-23", "days": natal}]}
    pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept()); pg.on("pageerror", lambda e: errs.append(str(e)))  # aba limpa
    st = W.state(schedule=sched, weeks={"Local|2026-12-14": W.wk("2026-12-14", "TTTTFTF", "TTTTFTF")})
    for w in st["weeks"].values(): w["openSnapshot"] = st["configs"]["Local"]["open"]; w["rosterSnapshot"] = st["employees"]  # como o app grava
    W.load(pg, st)
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '14/12/2026'); pg.fill('#rangeEnd', '20/12/2026')
    pg.evaluate("showTab('month')"); pg.wait_for_timeout(200)  # v2.56: CSV em Conferir e imprimir
    with pg.expect_download() as dl: pg.click('#csvBtn')
    csv = open(dl.value.path(), encoding="utf-8-sig").read().splitlines()
    check("R1 CSV com colunas Equipe, Entrada, Saída, Almoço, Jantar e Horas", csv[0].replace('"', '') == "Data;Dia;Funcionário;Cargo;Situação;Equipe;Entrada;Saída;Almoço;Jantar;Horas no dia;Data especial", csv[0])  # v2.59: + Data especial
    ana = [l for l in csv if '"14/12/2026"' in l and '"Ana"' in l]
    check("R2 CSV no Natal: Equipe 1, 09:00–22:00, almoço e jantar, 10h00", ana and all(x in ana[0] for x in ('"Equipe 1"', '"09:00"', '"22:00"', '"11:00–13:00"', '"18:00–19:00"', '"10h00"')), ana[:1])
    bia = [l for l in csv if '"14/12/2026"' in l and '"Bia"' in l]
    check("R3 CSV de quem está fora das equipes usa o cadastro (8h24)", bia and '"08:00"' in bia[0] and '"8h24"' in bia[0], bia[:1])
    sab = [l for l in csv if '"19/12/2026"' in l and '"Ana"' in l]
    check("R4 sábado fora do período usa o horário normal (7h00)", sab and '"08:00"' in sab[0] and '"7h00"' in sab[0], sab[:1])
    html = pg.evaluate("reportData('2026-12-01','2026-12-31')")
    check("R5 impressão coletiva sem horários nem quantidade de presentes (v2.56: só folgas)", "09:00–22:00" not in html and "jantar" not in html and "presentes" not in html and "report-names" in html)
    check("R6 relação individual compacta, sem horas, cargo ou integridade (v2.56)", "Folgas por funcionário" in html and "report-item" in html and "Horas no período" not in html and "47h00" not in html and "Integridade" not in html)

    # T — 2.40: sábado diferente para quem está fora das equipes (ex.: CCT 9h–14h sem intervalo)
    pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept()); pg.on("pageerror", lambda e: errs.append(str(e)))
    st = W.state(schedule={"base": W.BASE, "periods": []}, weeks={"Local|2026-12-14": W.wk("2026-12-14", "TTTTFTF", "TTTTFTF")})
    for w in st["weeks"].values(): w["openSnapshot"] = st["configs"]["Local"]["open"]; w["rosterSnapshot"] = st["employees"]
    W.load(pg, st); pg.evaluate("showTab('hours')"); pg.wait_for_timeout(200)
    check("T1 pessoa de equipe não aparece nas exceções (segue os horários gerais)", pg.locator('[data-exc-edit="e1"]').count() == 0 and pg.locator('[data-exc-edit="e2"]').count() == 1)
    pg.click('[data-exc-edit="e2"]'); pg.wait_for_timeout(150)
    check("T2 quem está fora das equipes vê 'Sábado diferente'", pg.is_visible('#empSatBox'))
    pg.fill('#empSatIn', '09:00'); pg.fill('#empSatOut', '14:00')
    h = pg.inner_text('#empSatHint')
    check("T3 9h–14h sem intervalo = 5h00, com aviso dos 15 min (CLT/CCT)", "5h00" in h and "sem intervalo" in h and "15 min" in h, h)
    pg.click('#excSave'); pg.wait_for_timeout(500)
    bia = [e for e in json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["employees"] if e["id"] == "e2"][0]
    check("T4 sábado gravado no cadastro (campo novo, aditivo)", bia.get("sat") == {"in": "09:00", "out": "14:00", "la": "", "lb": ""} and bia["in"] == "08:00", json.dumps(bia.get("sat")))
    wsum = pg.evaluate("auditEmp(state.employees.find(e=>e.id==='e2'),'2026-12-14','2026-12-20',schedCfg()).weeks[0].sum")
    check("T5 semana com sábado curto fica abaixo de 42 h, sem bloquear (4×8h24 + 5h = 38h36)", wsum == 38 * 60 + 36, str(wsum))
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '14/12/2026'); pg.fill('#rangeEnd', '20/12/2026')
    pg.evaluate("showTab('month')"); pg.wait_for_timeout(200)  # v2.56: CSV em Conferir e imprimir
    with pg.expect_download() as dl: pg.click('#csvBtn')
    csv = open(dl.value.path(), encoding="utf-8-sig").read().splitlines()
    sab = [l for l in csv if '"19/12/2026"' in l and '"Bia"' in l]; seg = [l for l in csv if '"14/12/2026"' in l and '"Bia"' in l]
    check("T6 CSV: sábado 09:00–14:00 sem intervalo (5h00); segunda segue 8h24", sab and '"09:00";"14:00";"sem intervalo";"";"5h00"' in sab[0] and seg and '"8h24"' in seg[0], (sab + seg)[:2])

    # U — 2.41: rodízio de sábados (longo, longo, curto, curto), tudo em branco até preencher
    pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept()); pg.on("pageerror", lambda e: errs.append(str(e)))
    W.load(pg, W.state()); pg.evaluate("showTab('hours')"); pg.wait_for_timeout(150)
    check("U1 rodízio começa desligado e sem tabela extra", not pg.is_checked('#rotOn') and pg.locator('[data-blk="alt"]').count() == 0)
    pg.check('#rotOn'); pg.wait_for_timeout(150)
    vals = pg.eval_on_selector_all('[data-blk="alt"]', 'x=>x.map(i=>i.value).filter(Boolean)')
    check("U2 ao ligar, a semana de sábado curto aparece em branco", pg.locator('[data-blk="alt"]').count() == 70 and vals == [])
    check("U3 prévia dos próximos sábados (longo/curto)", "longo" in pg.inner_text('#rotPreview') and "curto" in pg.inner_text('#rotPreview'))
    L = [W.day("08:00", "18:00", "11:00-12:00", "12:00-13:00")] * 5 + [W.day("08:00", "17:00", "11:00-12:00", "12:00-13:00"), W.day()]
    C = [W.day("08:00", "18:00", "11:00-12:30", "12:30-14:00")] * 5 + [W.day("09:00", "14:00"), W.day()]
    st = W.state(schedule={"base": L, "periods": [], "rot": {"on": True, "alt": C}},
                 weeks={"Local|2026-12-14": W.wk("2026-12-14", "TTTTFTF", "TTTTFTF"), "Local|2026-12-28": W.wk("2026-12-28", "TTTTFTF", "TTTTFTF")})
    for w in st["weeks"].values(): w["openSnapshot"] = st["configs"]["Local"]["open"]; w["rosterSnapshot"] = st["employees"]
    st["cctAuto"] = {"2027-01-02": "teste"}  # v2.59: 02/01 é feriado municipal; aqui o teste mede o sábado longo, então a data fica aberta
    st["employees"][1]["sat"] = {"in": "08:00", "out": "17:00", "la": "12:00", "lb": "13:00"}; st["employees"][1]["satShort"] = {"in": "09:00", "out": "14:00", "la": "", "lb": ""}
    pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept()); pg.on("pageerror", lambda e: errs.append(str(e)))
    W.load(pg, st)
    r = pg.evaluate("""()=>{const s=schedCfg();return ['2026-12-05','2026-12-12','2026-12-19','2026-12-26','2026-12-28','2027-01-09','2027-01-16','2027-01-30'].map(d=>weekType(d,s))}""")
    check("U4 1º e 2º sábados do mês longos, demais curtos (semana de 28/12 segue o sábado 02/01)", r == ["L", "L", "C", "C", "L", "L", "C", "C"], str(r))
    a = pg.evaluate("""()=>{const e=state.employees,s=schedCfg(),A=auditEmp(e[0],'2026-12-14','2027-01-03',s),B=auditEmp(e[1],'2026-12-14','2027-01-03',s);
        return {a:A.weeks.map(w=>formatMinutes(w.sum)),b:B.weeks.map(w=>formatMinutes(w.sum)),al:A.alerts.filter(x=>x.date==='2026-12-28').map(x=>x.c+':'+x.msg)}}""")
    check("U5 equipe: semana de sábado curto (19/12) 39h00 e de sábado longo (02/01) 44h00", a["a"][0] == "39h00" and a["a"][2] == "44h00", str(a["a"]))
    check("U6 44 h vira amarelo de excedente (2h00), não bloqueio", any(x.startswith("yel") and "2h00 acima" in x for x in a["al"]), str(a["al"])[:200])
    check("U7 fora das equipes: sábado longo 8h00 e sábado curto 5h00 pelo cadastro", a["b"][0] == "38h36" and a["b"][2] == "41h36", str(a["b"]))
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '14/12/2026'); pg.fill('#rangeEnd', '20/12/2026')
    pg.evaluate("showTab('month')"); pg.wait_for_timeout(200)  # v2.56: CSV em Conferir e imprimir
    with pg.expect_download() as dl: pg.click('#csvBtn')
    csv = open(dl.value.path(), encoding="utf-8-sig").read().splitlines()
    ana = [l for l in csv if '"19/12/2026"' in l and '"Ana"' in l]; seg = [l for l in csv if '"14/12/2026"' in l and '"Ana"' in l]
    check("U8 CSV no sábado curto 09:00–14:00 (5h00) e segunda com almoço de 1h30 (8h30)", ana and '"09:00";"14:00"' in ana[0] and '"sem intervalo"' in ana[0] and '"5h00"' in ana[0] and seg and '"11:00–12:30"' in seg[0] and '"8h30"' in seg[0], (ana + seg)[:2])
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(200); pg.click('[data-exc-edit="e2"]'); pg.wait_for_timeout(150)
    check("U9 exceção individual mostra Sábado longo e Sábado curto com os valores", pg.is_visible('#empSat2Row') and pg.input_value('#empSat2In') == "09:00" and "Sábado longo" in pg.inner_text('#empSatBox'))

    # V — 2.42: cadastro novo salva mesmo quando os horários não fecham a jornada escolhida (só avisa)
    pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept()); pg.on("pageerror", lambda e: errs.append(str(e)))
    base = [W.day("08:00", "18:00", "11:00-12:30", "12:30-14:00")] * 5 + [W.day("08:00", "17:00", "11:00-12:00", "12:00-13:00"), W.day()]
    W.load(pg, W.state(schedule={"base": base, "periods": []})); pg.evaluate("showTab('team')")
    def novo(nome, role, team, i="", o="", la="", lb=""):
        pg.fill('#empName', nome); pg.select_option('#empRole', role); pg.select_option('#empTeam', team); pg.select_option('#empHours', '42')
        pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(600); msg = pg.inner_text('#empNotice')
        if i:  # v2.56: jornada diferenciada em Horários → Exceções individuais
            eid = pg.evaluate(f"state.employees.find(e=>e.name==='{nome}').id")
            pg.evaluate("showTab('hours')"); pg.wait_for_timeout(200); pg.click(f'[data-exc-edit="{eid}"]'); pg.wait_for_timeout(150)
            for k, v in (('#empIn', i), ('#empOut', o), ('#empLunchA', la), ('#empLunchB', lb)): pg.fill(k, v)
            pg.click('#excSave'); pg.wait_for_timeout(600); msg = pg.inner_text('#excNotice'); pg.evaluate("showTab('team')"); pg.wait_for_timeout(150)
        return msg, [e["name"] for e in json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["employees"]]
    msg, nomes = novo("Nova Equipe", "Vendedor", "1")
    check("V1 pessoa nova da Equipe 1 salva com horário da equipe que não fecha 42 h (42h30)", "Nova Equipe" in nomes and "42h30" in msg and "Atenção" in msg, msg[:160])
    msg, nomes = novo("Nova Caixa", "Caixa", "", "08:00", "17:00", "12:00", "13:00")
    check("V2 pessoa nova fora das equipes salva com aviso (40h00 em vez de 42 h)", "Nova Caixa" in nomes and "40h00" in msg, msg[:160])
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '04/01/2027'); pg.fill('#rangeEnd', '17/01/2027'); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(2500)
    n = pg.inner_text('#periodNotice')
    check("V3 a escala é gerada mesmo com horários que não fecham 42 h", "semana(s) salvas" in n and "não completam" not in n, n[:200])

    # N — 2.43: Natal/datas comemorativas — fechamento para compensar horas e saldo do período especial
    pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept()); pg.on("pageerror", lambda e: errs.append(str(e)))
    nat = [W.day("09:00", "22:00", "11:00-13:00", "13:00-15:00", "18:00-20:00", "20:00-22:00")] * 5 + [W.day("09:00", "17:00", "11:00-13:00", "13:00-15:00"), W.day()]
    st = W.state(schedule={"base": W.BASE, "periods": [{"id": "n", "name": "Natal", "start": "2026-12-14", "end": "2026-12-23", "days": nat}]},
                 weeks={"Local|2026-12-14": W.wk("2026-12-14", "TTTTTFF", "TTTTTFF"), "Local|2026-12-21": W.wk("2026-12-21", "TTTTHHF", "TTTTHHF")})
    for w in st["weeks"].values(): w["openSnapshot"] = st["configs"]["Local"]["open"]; w["rosterSnapshot"] = st["employees"]
    W.load(pg, st)
    pg.evaluate("showTab('month')"); pg.fill('#monthSpecialDate', '26/12/2026'); pg.dispatch_event('#monthSpecialDate', 'change')
    pg.fill('#monthSpecialName', 'Compensação Natal'); pg.select_option('#monthSpecialMode', 'comp'); pg.click('#saveSpecialDate'); pg.wait_for_timeout(600)
    sd = json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))
    check("N1 26/12/2026 salvo como “Fechado para compensar horas”", (sd.get("specialModes") or {}).get("2026-12-26") == "comp")
    check("N2 ninguém trabalha no dia de compensação", pg.evaluate("noWorkSpecial('2026-12-26')&&holidayClosed('2026-12-26')"))
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300)
    sal = pg.inner_text('#saldoResult')
    ana = [l for l in sal.splitlines() if l.startswith("Ana")]
    check("N3 saldo lista o 26/12 como fechamento de compensação", "26/12/2026" in sal, sal[:200])
    rows = pg.evaluate("state.weeks['Local|2026-12-21'].rows.e1.join('')")
    check("N4 fechamento refaz a semana: 25 e 26/12 fechados, 2 folgas, 3 dias de trabalho", rows[4:6] == "HH" and rows.count("T") == 3 and rows.count("F") == 2, rows)
    dias = int(ana[0].split("\t")[1]) if ana else 0; mais = dias * 36
    check("N5 Ana: +36 min por dia de 9h00 no período, −16h48 compensado (26/12 e 08/02/2027, CCT — v2.59), saldo = diferença", ana and f"+{mais//60}h{mais%60:02d}" in ana[0] and "−16h48 (2 dias)" in ana[0] and f"{(1008-mais)//60}h{(1008-mais)%60:02d} devendo" in ana[0], ana[:1])
    pg.fill('#jMonth', '2026-12'); pg.dispatch_event('#jMonth', 'change'); pg.wait_for_timeout(300)
    jt = pg.text_content('#jornadaResult')
    check("N6 alerta amarelo próprio do período especial (flexibilização, entra no saldo)", "flexibilização do período especial “Natal”" in jt)
    check("N7 9h00 no dia e 11 h entre jornadas (22h→9h) não ficam em vermelho", "acima de 10 h" not in jt and "mínimo de 11 h" not in jt)
    # A — avançado recolhido, abas curtas
    check("A1 backup, detalhes da escala e simulação começam recolhidos", pg.evaluate("['advScale','advSim'].every(i=>!document.getElementById(i).open)"))
    tabs = pg.eval_on_selector_all('.tabs button', 'b=>b.map(x=>x.innerText.trim())')
    check("A2 abas com nomes curtos", tabs == ["👥 Equipe", "📅 Gerar escala", "🗓 Calendário", "🕘 Horários", "⚖ Lei"], str(tabs))
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(200)
    check("A3 celular sem rolagem lateral com o passo a passo", pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    check("A4 sem erros de JS", not errs, str(errs[:2]))
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.38–2.43 aprovadas")
sys.exit(0 if ok == len(results) else 1)
