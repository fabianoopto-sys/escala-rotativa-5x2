"""Testes da v2.44 (dados fictícios): rodízio fixo do segundo dia de folga.
Regras do Fabiano: o segundo dia de folga anda um dia por semana (seg→sex), sábado sem folga, domingo fechado;
ninguém sai da ordem por férias de colega; feriado no dia do rodízio conta como a folga da pessoa (não gera outro dia).
Uso: python -X utf8 testes/v244_testes.py   (sobe o servidor local sozinho)
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

def estado(n, ferias={}, novata=None):
    n1 = (n + 1) // 2
    emps = [{"id": f"v{i}", "name": f"V{i+1}", "store": "Local", "role": "Vendedor", "hours": 42, "days": 5, "in": "08:00", "out": "18:00", "break": 96,
             "team": "1" if i < n1 else "2", "admission": "2020-01-01", "vacations": []} for i in range(n)]
    for i, (a, b) in ferias.items(): emps[i]["vacations"] = [{"start": a, "end": b, "type": "ferias"}]
    if novata is not None: emps[novata]["admission"] = "2027-07-01"
    for r, i in (("Gerente", "g"), ("Sub Gerente", "s")):
        emps.append({"id": i, "name": r, "store": "Local", "role": r, "hours": 42, "days": 5, "in": "08:00", "out": "18:00", "break": 96, "team": "", "admission": "2020-01-01", "vacations": []})
    cfg = {"open": [True] * 6 + [False], "minimum": {"Vendedor": 0, "Gerente": 0, "Sub Gerente": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Vendedor"], "noviceMonths": 6}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Vendedor", "Gerente", "Sub Gerente")], "configs": {"Local": cfg}, "weeks": {},
            "noOffWeekdays": [False] * 5 + [True, False], "noOffDates": {}, "_savedAt": "2026-12-15T12:00:00Z"}

def gerar(b, st, ini="09/08/2027", fim="17/10/2027"):   # 10 semanas, com 07/09 e 12/10 (terças)
    pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept()); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st)
    pg.reload(); pg.wait_for_timeout(400)
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', ini); pg.fill('#rangeEnd', fim); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(4000)
    return pg, errs, pg.evaluate("Object.keys(state.weeks).sort().map(k=>state.weeks[k].rows)")

def analisa(wk, ids):
    base, fora, sab, dupla, h_rot = {}, [], 0, {}, 0
    for w, rows in enumerate(wk):
        for i in ids:
            r = rows[i]
            if any(c in "VLA" for c in r[:6]): continue
            if r[5] == "F": sab += 1
            f = [d for d in range(5) if r[d] == "F"]
            if i not in base and f: base[i] = (f[0] - w) % 5
            if i in base:
                e = (base[i] + w) % 5
                if f != [e]: fora.append((w, i, "".join(r)))
                if f == [0]: dupla[i] = dupla.get(i, 0) + 1
    return fora, sab, dupla

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p)
    for n, desc, fer in ((8, "sem férias", {}), (10, "2 de férias na mesma equipe", {0: ("2027-08-23", "2027-09-05"), 1: ("2027-08-23", "2027-09-05")}),
                         (9, "férias em equipes diferentes", {0: ("2027-08-23", "2027-09-05"), 8: ("2027-08-30", "2027-09-12")})):
        st = estado(n, fer); pg, errs, wk = gerar(b, st)
        ids = [e["id"] for e in st["employees"]]
        fora, sab, dupla = analisa(wk, ids)
        check(f"R1 {n} vendedores, {desc}: 10 semanas salvas (inclusive as de feriado)", len(wk) == 10, str(len(wk)))
        check(f"R2 {n} vendedores, {desc}: ninguém sai da ordem do rodízio", not fora, str(fora[:3]))
        check(f"R3 {n} vendedores, {desc}: ninguém folga no sábado", sab == 0)
        semf = [i for i in ids if not any(any(c in "VLA" for c in rows[i]) for rows in wk)]
        check(f"R4 {n} vendedores, {desc}: folgas duplas iguais para quem não tirou férias (2 em 10 semanas)", {dupla.get(i, 0) for i in semf} == {2}, str(dupla))
        check(f"R5 {n} vendedores, {desc}: sem erros de JS", not errs, "; ".join(errs[:2]))
        if not fer:
            w4 = wk[4]  # semana de 06/09/2027, feriado na terça 07/09
            fer_rot = [i for i in ids if w4[i][1] == "F"]
            check("R6 feriado no dia do rodízio vale como a folga (sem outro dia na semana)", fer_rot and all(w4[i].count("F") == 2 and w4[i][6] == "F" for i in fer_rot), str({i: "".join(w4[i]) for i in fer_rot}))
            check("R7 os demais têm o feriado (H) e mantêm a própria folga", all(w4[i][1] == "H" and w4[i][:6].count("F") == 1 for i in ids if i not in fer_rot))
            pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '09/08/2027'); pg.dispatch_event('#periodStart', 'change'); pg.wait_for_timeout(400)
        pg.close()
    # Novata: marca só na tela, nunca na impressão
    st = estado(8, novata=2); pg, errs, wk = gerar(b, st)
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '09/08/2027'); pg.dispatch_event('#periodStart', 'change'); pg.wait_for_timeout(500)
    tela = pg.locator('.nov-mark').count() > 0 and pg.locator('.nov-mark').first.is_visible()
    pg.emulate_media(media="print"); pg.wait_for_timeout(200)
    imp = all(not el.is_visible() for el in pg.locator('.nov-mark, .badge.novice').all())
    check("N1 marca de novata aparece na tela", tela)
    check("N2 marca de novata não sai na impressão", imp)
    # v2.45 — autorização de folga junta na mesma equipe (6 numa equipe → coincidência inevitável)
    st = estado(12); pg, errs, wk = gerar(b, st, "09/08/2027", "22/08/2027")
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '09/08/2027'); pg.dispatch_event('#periodStart', 'change'); pg.wait_for_timeout(500)
    box = pg.inner_text('.coinc-box') if pg.locator('.coinc-box').count() else ""
    n_btn = pg.locator('[data-coinc]').count()
    check("A1 com 6 na equipe, a semana mostra 💡 folga junta pelo rodízio com botão Autorizar", "Folga junta na mesma equipe" in box and "folgam juntas pelo rodízio" in box and n_btn >= 1, box[:200])
    antes = pg.evaluate("JSON.stringify(state.weeks['Local|2027-08-09'].rows)")
    pg.locator('[data-coinc]').first.click(); pg.wait_for_timeout(500)
    depois = pg.evaluate("JSON.stringify(state.weeks['Local|2027-08-09'].rows)")
    auth = pg.evaluate("JSON.parse(localStorage.getItem('mundial_escalas_v2')).weeks['Local|2027-08-09'].authCoinc||{}")
    check("A2 autorizar grava quando e não muda a escala", len(auth) == 1 and antes == depois, str(auth))
    check("A3 item autorizado aparece como ✓ Autorizado", "✓ Autorizado" in pg.inner_text('.coinc-box') and pg.locator('[data-coinc]').count() == n_btn - 1)
    pg.emulate_media(media="print"); pg.wait_for_timeout(150)
    check("A4 quadro de autorização não sai na impressão", not pg.locator('.coinc-box').is_visible())
    pg.emulate_media(media="screen")
    check("A5 sem erros de JS", not errs, "; ".join(errs[:2]))
    pg.close()
    st = estado(10, {0: ("2027-08-09", "2027-08-22")}); pg, errs, wk = gerar(b, st, "09/08/2027", "22/08/2027")
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '09/08/2027'); pg.dispatch_event('#periodStart', 'change'); pg.wait_for_timeout(500)
    check("A6 férias de uma colega não pedem autorização (o dia só fica vago)", pg.locator('.coinc-box').count() == 0)
    pg.close()
    # v2.45 — 💡 sugestões na calculadora e folgas duplas
    st = estado(8); pg, errs, wk = gerar(b, st, "09/08/2027", "05/09/2027")
    pg.evaluate("""()=>{const e=()=>({in:'',out:'',l1a:'',l1b:'',l2a:'',l2b:'',d1a:'',d1b:'',d2a:'',d2b:''});config().schedule={base:[0,1,2,3,4].map(()=>({...e(),in:'08:00',out:'20:00',l1a:'12:00',l1b:'13:00',l2a:'13:00',l2b:'14:00'})).concat([{...e(),in:'08:00',out:'14:00'},e()]),periods:[]}}""")
    pg.evaluate("showTab('conf')"); pg.fill('#jMonth', '2027-08'); pg.dispatch_event('#jMonth', 'change'); pg.wait_for_timeout(400)
    jt = pg.text_content('#jornadaResult')
    check("S1 dia de 11h: 💡 saída até 19:00 para ficar em 10h00", "💡 saída até 19:00 para ficar em 10h00" in jt, jt[:200])
    check("S2 semana acima de 42 h: 💡 quanto reduzir por dia", "a menos por dia trabalhado" in jt)
    check("S3 contador de 💡 sugestões e de folgas duplas no mês", "💡 Sugestões" in jt and "Folgas duplas" in jt)
    dup = pg.evaluate("auditEmp(state.employees[0],'2027-08-09','2027-09-05',schedCfg()).doubles")
    check("S4 folga dupla (domingo + segunda) contada no período", dup >= 1, str(dup))
    pg.close()
    # v2.46 — escala começando num domingo (13/12/2026): a semana de 07/12 só vale a partir do domingo 13 (1º descanso semanal)
    st = estado(8); pg, errs, wk = gerar(b, st, "13/12/2026", "31/12/2026")
    w = pg.evaluate("state.weeks['Local|2026-12-07']")
    check("P1 semana de 07/12 guarda o início em 13/12 e o domingo 13 é descanso de todos", w and w.get("from") == "2026-12-13" and all(r[6] == "F" for r in w["rows"].values()), str(w and w.get("from")))
    d7 = pg.evaluate("[dayState('2026-12-07',getDaySchedule('2026-12-07')).label,getDaySchedule('2026-12-13').saved,getDaySchedule('2026-12-14').saved]")
    check("P2 calendário: 07/12 'Fora do período'; 13 e 14/12 dentro da escala", d7 == ["Fora do período", True, True], str(d7))
    au = pg.evaluate("auditEmp(state.employees[0],'2026-12-01','2026-12-31',schedCfg()).alerts.map(a=>a.msg).join('|')")
    check("P3 calculadora não cobra os dias antes do início (sem 'dias sem escala' na semana de 07/12)", "07/12/2026 com" not in au, au[:200])
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '13/12/2026'); pg.dispatch_event('#periodStart', 'change'); pg.wait_for_timeout(400)
    check("P4 tabela da semana marca os 6 dias antes do início como 'fora do período'", pg.locator('#scheduleHead >> text=fora do período').count() == 6)
    check("P5 sem erros de JS", not errs, "; ".join(errs[:2]))
    pg.close()
    # v2.47 — total da semana por equipe na aba Horários (sábados longos e curtos)
    def dia(i="", o="", l1="", l2=""):
        a1, b1 = (l1.split("-") if l1 else ["", ""]); a2, b2 = (l2.split("-") if l2 else ["", ""])
        return {"in": i, "out": o, "l1a": a1, "l1b": b1, "l2a": a2, "l2b": b2, "d1a": "", "d1b": "", "d2a": "", "d2b": ""}
    st = estado(8)
    st["configs"]["Local"]["schedule"] = {"base": [dia("08:00", "18:00", "11:30-13:00", "13:00-14:30")] * 5 + [dia("08:00", "17:00", "11:00-12:00", "12:00-13:00"), dia()],
                                          "periods": [], "rot": {"on": True, "start": "", "alt": [dia("08:00", "18:00", "12:00-13:00", "13:00-14:00")] * 5 + [dia("09:00", "14:00"), dia()]}}
    pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept()); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st)
    pg.reload(); pg.wait_for_timeout(400); pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300)
    sb, sa = pg.inner_text('#ss-base'), pg.inner_text('#ss-alt')
    check("H1 semana de sábado longo: 4×8h30 + sábado 8h00 = 42h00 ✓ (por equipe)", sb.count("42h00") >= 2 and "fecha 42 h" in sb, sb[:200])
    check("H2 semana de sábado curto: 4×9h00 + 5h00 = 41h00, 1h00 abaixo, sem débito (CCT cl. 28ª §3º-B — v2.58)", "41h00" in sa and "1h00 abaixo de 42 h" in sa and "não gera débito" in sa, sa[:250])
    pg.fill('[data-blk="alt"][data-d="5"][data-f="out"]', '15:00'); pg.wait_for_timeout(200)
    check("H3 total recalcula na hora ao mudar um horário (sábado curto até 15h → 42h00)", "fecha 42 h" in pg.inner_text('#ss-alt'))
    pg.fill('[data-blk="base"][data-d="0"][data-f="in"]', ''); pg.wait_for_timeout(200)
    check("H4 dia aberto sem horário: pede para preencher antes de somar", "preencha entrada e saída" in pg.inner_text('#ss-base'))
    check("H5 sem erros de JS", not errs, "; ".join(errs[:2]))
    pg.close()
    # v2.48 — nível (Sênior/Júnior/Treinamento) e grupos de folga
    st = estado(8)
    lv = ["S", "S", "J", "J", "S", "S", "T", "J"]  # v0 e v5 (grupo 1) Sênior juntos
    for e, l in zip([x for x in st["employees"] if x["role"] == "Vendedor"], lv): e["level"] = l
    pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept()); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st)
    pg.reload(); pg.wait_for_timeout(400); pg.evaluate("showTab('team')"); pg.wait_for_timeout(300)
    g0 = pg.evaluate("rotGroups()")
    lvl = dict(zip([x["id"] for x in st["employees"] if x["role"] == "Vendedor"], lv))
    # v2.56: a divisão padrão espalha os experientes (v5 troca com v7, da mesma equipe); o resto segue a ordem do cadastro
    check("G1 grupos padrão: 5 grupos, no máximo 1 experiente por grupo, demais na ordem do cadastro", len(g0) == 5 and all(sum(1 for i in g if lvl.get(i) == "S") <= 1 for g in g0) and g0[0][0] == "v0" and g0[3] == ["v3", "g"], str(g0))
    check("G2 quadro mostra os grupos e avisa conflitos (ex.: 2 experientes na mesma folga)", pg.locator('.grp-card').count() == 5 and "experientes na mesma folga" in pg.evaluate("groupWarns(['v0','v1']).map(w=>w[1]).join(';')") and "Experiente" in pg.inner_text('#groupsBoard'))
    pg.click('#grpAuto'); pg.wait_for_timeout(200)
    ga = pg.evaluate("groupsDraft.map(g=>groupWarns(g).filter(w=>w[1].includes('Sênior')||w[1].includes('Júnior')||w[1].includes('Gerente')).length)")
    gs = pg.evaluate("groupsDraft.map(g=>g.length)")
    check("G3 organizar automaticamente: sem Gerente+Sub juntos e sem nível repetido nos grupos", sum(ga) == 0 and max(gs) - min(gs) <= 1, f"{ga} {gs}")
    pg.click('#grpSave'); pg.wait_for_timeout(600)
    saved = pg.evaluate("JSON.parse(localStorage.getItem('mundial_escalas_v2')).configs.Local.rotGroups")
    check("G4 salvar grava os grupos", saved and len(saved) == 5)
    # mover a pessoa v1 para o grupo do Gerente e gerar: os dois folgam juntos todas as semanas
    gi = pg.evaluate("rotGroups().findIndex(g=>g.includes('g'))")
    pg.select_option('[data-grp-move="v1"]', str(gi)); pg.wait_for_timeout(150)
    pg.click('#grpSave'); pg.wait_for_timeout(600)
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '09/08/2027'); pg.fill('#rangeEnd', '12/09/2027'); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(4000)
    wk = pg.evaluate("Object.keys(state.weeks).sort().map(k=>state.weeks[k].rows)")
    junto = all([d for d in range(5) if r["v1"][d] == "F"] == [d for d in range(5) if r["g"][d] == "F"] for r in wk)
    fora, sab, dupla = analisa(wk, [e["id"] for e in st["employees"]])
    check("G5 mover de grupo vale para todas as semanas (mesmo dia de folga) e o rodízio segue em ordem", len(wk) == 5 and junto and not fora, f"{len(wk)} sem., fora={fora[:2]}")
    pg.evaluate("showTab('team')"); pg.wait_for_timeout(200)
    check("G6 selo do nível aparece na tela", pg.locator('#rosterBody .badge.lvl').count() >= 8)
    pg.emulate_media(media="print"); pg.wait_for_timeout(150)
    check("G7 nível e grupos não saem na impressão", all(not x.is_visible() for x in pg.locator('.badge.lvl').all()) and not pg.locator('#groupsPanel').is_visible())
    pg.emulate_media(media="screen")
    pg.click('[data-edit="v2"]'); pg.wait_for_timeout(200)
    check("G8 editar funcionário carrega o nível no cadastro", pg.input_value("#empLevel") == "J")
    check("G9 sem erros de JS", not errs, "; ".join(errs[:2]))
    pg.close()
    # v2.49 — gerar de novo a partir de 13/12 por cima de uma escala antiga que começava em 07/12
    st = estado(8); pg, errs, wk = gerar(b, st, "07/12/2026", "31/12/2026")
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '13/12/2026'); pg.fill('#rangeEnd', '31/12/2026'); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(4000)
    w = pg.evaluate("state.weeks['Local|2026-12-07']")
    d = pg.evaluate("[dayState('2026-12-07',getDaySchedule('2026-12-07')).label,dayState('2026-12-12',getDaySchedule('2026-12-12')).label,getDaySchedule('2026-12-13').saved]")
    check("Q1 gerar 13/12–31/12 por cima de escala antiga (07/12): 07 a 12/12 ficam 'Fora do período'", w and w.get("from") == "2026-12-13" and d[:2] == ["Fora do período"] * 2 and d[2], f"{w and w.get('from')} {d}")
    pg.evaluate("showTab('month')"); pg.evaluate("monthShown='2026-12';drawMonth()"); pg.wait_for_timeout(300)
    check("Q2 calendário do mês mostra 'Fora do período' em 07/12", "Fora do período" in pg.inner_text('#monthDays'))
    check("Q3 sem erros de JS", not errs, "; ".join(errs[:2]))
    pg.close()
    b.close()

ok = sum(1 for _, r in results if r)
print(f"\n{ok}/{len(results)} verificações v2.44–2.49 aprovadas")
sys.exit(0 if ok == len(results) else 1)
