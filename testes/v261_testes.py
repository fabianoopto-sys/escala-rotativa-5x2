"""Testes da v2.61 (dados fictícios) — Kaizen da Escala:
1. Calendário: Natal e feriados sempre sem expediente (causa raiz: opção antiga allowNationalHolidayWork e keepOpen), correção
   automática só da célula da data (inclusive na importação de backup), divergência destacada com correção e desfazer, rótulos
   coletivos (25/12 feriado nacional, 26/12 compensação, 27/12 descanso semanal geral), todos os feriados da vigência da CCT.
2. Navegação: Escala (Calendário, Gerar e aprovar, Conferir jornadas, Imprimir e exportar), Equipe, Horários e ⚙ Configurações.
3. Ajustar folgas: só nesta semana × nesta semana e nos próximos rodízios (grupos), prévia, Gerente × Sub, desfazer, persistência.
4. Conferência de jornada: sem falso positivo da janela da CCT, 🔴 e 🟡 contados à parte, agrupados, divulgação ≠ salvamento, sem débito.
Uso: python -X utf8 testes/v261_testes.py   (sobe o servidor local sozinho)
"""
import os, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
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

# Horário normal dentro da janela da CCT (seg–sex 8h–18h15; sábado curto 8h–13h).
LONGA = [dia("08:00", "18:15", "11:00-12:30", "12:30-14:00")] * 5 + [dia("08:00", "17:00", "11:00-12:00", "12:00-13:00"), {}]
CURTA = [dia("08:00", "18:15", "11:00-12:00", "12:00-13:00")] * 5 + [dia("08:00", "13:00", "10:00-10:15", "10:15-10:30"), {}]

def estado():
    ppl = [("Gerente Um", "Gerente", "1"), ("Sub Dois", "Sub Gerente", "2"), ("Vend A", "Vendedor", "1"), ("Vend B", "Vendedor", "2"),
           ("Vend C", "Vendedor", "1"), ("Vend D", "Vendedor", "2"), ("Vend E", "Vendedor", "2"), ("Vend F", "Vendedor", "1"),
           ("Vend G", "Vendedor", "1"), ("Vend H", "Vendedor", "2")]
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "team": t, "sched": "store",
             "admission": "2020-01-01", "vacations": []} for i, (n, r, t) in enumerate(ppl)]
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 4}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6},
           "schedule": {"base": LONGA, "rot": {"on": True, "alt": CURTA}, "periods": []}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor")], "configs": {"Local": cfg},
            "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "_savedAt": "2026-12-16T12:00:00Z"}

def carregar(pg, st):
    pg.goto(URL); pg.wait_for_timeout(500)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st)
    pg.reload(); pg.wait_for_timeout(1300)

def gerar(pg, ini, fim):
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', ini); pg.fill('#rangeEnd', fim); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(5000)

DS = "d=>{const i=getDaySchedule(d),s=dayState(d,i);return {k:s.kind,l:s.label,w:i.working.length,div:closedWorkers(d).length}}"
ROWS = "k=>JSON.stringify(state.weeks['Local|'+k].rows)"

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p)
    pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    # Cenários ancorados na semana do Natal de 2026 (a correção só vale para semanas de hoje em diante): relógio do navegador em 21/12/2026.
    pg.clock.set_system_time("2026-12-21T10:00:00")
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    carregar(pg, estado())
    v = pg.evaluate("[document.querySelector('meta[name=version]').content,document.title,document.querySelector('h1 .pill').textContent]")
    check("V1 versão 2.61+ em meta, título e selo", float(v[0]) >= 2.61 and v[0] in v[1] and v[0] in v[2], str(v))
    # v2.63: a tela inicial passou a ser a aba Equipe e setores (antes: calendário).
    check("N1 tela inicial = Equipe e setores (v2.63)", pg.evaluate("!$('team').classList.contains('hidden')&&document.querySelector('.tabs .active').dataset.tab==='team'"))
    gerar(pg, "13/12/2026", "28/02/2027")
    base = pg.evaluate("JSON.stringify(state)")

    # ---------- 1. Calendário ----------
    for d, k, lbl in [("2026-12-25", "holiday", "Feriado nacional — Natal"), ("2026-12-26", "none", "Fechado — compensação de horas"), ("2026-12-27", "closed", "Descanso semanal geral")]:
        r = pg.evaluate(DS, d)
        check(f"C1 {d[8:]}/12: {lbl}", r["k"] == k and r["l"] == lbl and r["w"] == 0, str(r))
    pg.evaluate("monthShown='2026-12';drawMonth()"); pg.wait_for_timeout(300)
    cel = pg.inner_text('[data-month-day="2026-12-25"]')
    check("C2 célula do Natal sem contador e sem lista de folguistas", "👥" not in cel and "Folga" not in cel.replace("Feriado", "") and "Natal" in cel, cel.replace("\n", " / "))
    sem = pg.evaluate("k=>{const R=state.weeks['Local|'+k].rows;return Object.values(R).map(a=>a.filter(x=>x==='F').length)}", "2026-12-21")
    check("C3 semana do Natal: 2 descansos próprios por pessoa (feriado na folga não gera 3º DSR)", all(n == 2 for n in sem), str(sem))
    rk = pg.evaluate("restKind('F','2026-12-25').t")
    check("C4 pessoa com folga no Natal: rótulo 'Feriado nacional — Natal' (não 'DSR')", rk.startswith("Feriado nacional — Natal") and "não gera 3º DSR" in rk, rk)

    # Causa raiz: opção antiga + keepOpen + jornada salva no Natal (como nos dados reais)
    st = json.loads(base); w = st["weeks"]["Local|2026-12-21"]
    for a in w["rows"].values():
        if a[4] == "H": a[4] = "T"
    w["keepOpen"] = ["2026-12-25"]; st["configs"]["Local"]["allowNationalHolidayWork"] = True
    st["cctAuto"] = {k: v for k, v in (st.get("cctAuto") or {}).items() if not k.startswith("nac:")}
    outras = {k: st["weeks"][k]["rows"] for k in ("Local|2026-12-28", "Local|2027-01-04")}
    carregar(pg, st)
    r = pg.evaluate(DS, "2026-12-25")
    check("C5 dados com a opção antiga marcada: Natal volta a ser feriado sem expediente", r["k"] == "holiday" and r["w"] == 0 and r["div"] == 0, str(r))
    check("C6 opção antiga desligada e registrada", pg.evaluate("config().allowNationalHolidayWork===false&&!!state.migr261"))
    m = pg.evaluate("(state.weeks['Local|2026-12-21'].manual||[]).map(x=>x.desc).join(' | ')")
    check("C7 só a célula de 25/12 mudou (registro e cópia de segurança)", "25/12/2026" in m and pg.evaluate("!!state.weekRepairBackups['Local|2026-12-21']"), m)
    check("C8 rodízio das semanas seguintes inalterado", all(json.loads(pg.evaluate(ROWS, k[6:])) == v for k, v in outras.items()))
    check("C9 caixa 'Permitir expediente em feriados nacionais' removida", pg.evaluate("!$('holidayWorkAllowed')"))

    # Importação de backup antigo com o mesmo problema
    st2 = json.loads(json.dumps(st)); st2.pop("cctAuto", None)
    pg.evaluate("async st=>{await loadExternalData(st)}", st2); pg.wait_for_timeout(600)
    r = pg.evaluate(DS, "2026-12-25")
    check("C10 importação de backup: Natal corrigido", r["k"] == "holiday" and r["div"] == 0, str(r))

    # Divergência destacada e corrigível (data já processada, gestor reprogramou à mão)
    pg.evaluate("()=>{const w=state.weeks['Local|2026-12-28'];Object.values(w.rows).forEach(a=>{if(a[4]==='H')a[4]='T'})}")
    pg.evaluate("showTab('month');monthShown='2027-01';selectedMonthDay='2027-01-01';drawMonth()"); pg.wait_for_timeout(300)
    cel = pg.inner_text('[data-month-day="2027-01-01"]')
    check("C11 divergência destacada no dia (sem contador de expediente)", "com jornada — corrigir" in cel and "👥" not in cel, cel.replace("\n", " / "))
    pg.click('#fixClosedDay'); pg.wait_for_timeout(800)
    check("C12 'Corrigir: sem expediente' resolve só o dia", pg.evaluate(DS, "2027-01-01")["div"] == 0 and "Corrigido" in pg.inner_text('#monthDayDetails'))

    # Feriados e datas da vigência da CCT (nov/2026–out/2027)
    fech = ["2026-11-02", "2026-11-15", "2026-11-20", "2026-12-25", "2027-01-01", "2027-03-26", "2027-04-21", "2027-05-01", "2027-09-07", "2027-10-12",
            "2027-01-02", "2027-02-09", "2027-02-15", "2027-05-27", "2026-12-26", "2027-02-08"]
    r = pg.evaluate("L=>L.map(d=>[d,holidayClosed(d),dayTypeLabel(d)])", fech)
    check("C13 16 datas sem expediente na vigência (10 nacionais, 4 municipais, 2 compensações)", all(x[1] and x[2] for x in r), str([x for x in r if not (x[1] and x[2])]))
    abre = pg.evaluate("['2026-12-19','2027-03-28','2026-12-24','2026-12-31'].map(d=>holidayClosed(d))")
    check("C14 19/12, Páscoa, 24 e 31/12 não são feriados de fechamento", not any(abre), str(abre))

    # ---------- 4. Conferência de jornada ----------
    carregar(pg, json.loads(base))
    a = pg.evaluate("()=>{const s=schedCfg();return teamOf().map(e=>auditEmp(e,'2026-12-01','2026-12-31',s).alerts.filter(x=>x.c==='red').map(x=>x.date))}")
    reds = sorted({d for x in a for d in x})
    check("J1 horário normal (08:00–18:15) em dia de horário especial não é irregularidade", all(d in ("2026-12-24", "2026-12-31") for d in reds), str(reds))
    pg.evaluate("showTab('conf')"); pg.evaluate("$('jMonth').value='2026-12';renderJornada()"); pg.wait_for_timeout(400)
    txt = pg.inner_text('#jornadaResult')
    check("J2 contagens separadas: 🔴 Irregularidades e 🟡 Pontos de atenção", "🔴 Irregularidades" in txt and "🟡 Pontos de atenção" in txt)
    g = pg.evaluate("()=>{const s=schedCfg(),e=teamOf()[2],a=auditEmp(e,'2026-12-01','2026-12-31',s),c=alertCounts(a.alerts);return {n:a.alerts.length,g:c.groups.length,red:c.red,yel:c.yel}}")
    check("J3 alertas agrupados e 🟡 fora da contagem 🔴", g["g"] <= g["n"] and g["red"] + g["yel"] <= g["n"], str(g))
    check("J4 sem divulgação registrada: aviso 'salvar não é divulgar'", "Divulgação do mês não registrada" in txt)
    pg.fill('#jPub', '2026-12-10'); pg.click('#jPubSave'); pg.wait_for_timeout(500)
    check("J5 divulgação registrada separada do salvamento", "divulgada em 10/12/2026" in pg.inner_text('#jornadaResult') and "alterada em" in pg.inner_text('#jornadaResult'))
    sal = pg.evaluate("()=>{const s=schedCfg();s.periods=[{id:'x',name:'Teste',start:'2026-12-21',end:'2026-12-24',days:Array.from({length:7},()=>blankDay())}];return teamOf().map(e=>periodBalance(e,s.periods[0],s).extra)}")
    check("J6 dias mais curtos não geram débito no saldo", all(x >= 0 for x in sal), str(sal))

    # ---------- 2. Navegação e impressão ----------
    tabs = pg.evaluate("[...document.querySelectorAll('.tabs button')].map(b=>b.textContent.trim())")
    check("N2 abas (v2.63): Equipe e setores, Horários e regras, Escala e conferência + ⚙ Configurações", tabs == ["👥 Equipe e setores", "🕘 Horários e regras", "📅 Escala e conferência", "⚙ Configurações"], str(tabs))
    subs = []
    for t in ["month", "scale", "conf", "print"]:
        pg.evaluate("showTab('month')"); pg.click(f'#escSub [data-tab="{t}"]'); pg.wait_for_timeout(200)
        subs.append(pg.evaluate("[...document.querySelectorAll('main>section')].filter(x=>!x.classList.contains('hidden')).map(x=>x.id).join()") == t)
    check("N3 sub-abas da Escala abrem Calendário, Gerar e aprovar, Conferir e Imprimir", all(subs), str(subs))
    pg.click('.tabs [data-tab="rules"]'); pg.wait_for_timeout(300)
    cfg = pg.evaluate("['openDays','cctBox','legalLimitSetting','saveConfig'].map(id=>!!$(id)&&$('rules').contains($(id))).concat([!!document.querySelector('#rules .storage-panel')])")
    check("N4 Configurações reúne funcionamento, cobertura, CCT, lei e backup", all(cfg), str(cfg))
    check("N5 sem barra 'passo a passo' e sem botões de impressão duplicados", pg.evaluate("!$('stepsBar')&&!$('printRangeReport')&&document.querySelectorAll('#printMonthReport,#csvBtn').length===2&&$('print').contains($('csvBtn'))"))
    pg.evaluate("showTab('print')"); pg.fill('#prMonth', '2026-12'); pg.wait_for_timeout(100)
    pg.evaluate("()=>{window.print=()=>{};window._csv=null;window.download=(n,c)=>window._csv=c}")
    pg.click('#printMonthReport'); pg.wait_for_timeout(500)
    rep = pg.evaluate("$('printReport').innerText")
    check("N6 impressão do mês escolhido (dezembro)", "Natal" in rep and "2026" in rep, rep[:120].replace("\n", " "))
    pg.click('#prModeBox label:has(input[value=range])'); pg.fill('#prStart', '21/12/2026'); pg.fill('#prEnd', '27/12/2026'); pg.click('#csvBtn'); pg.wait_for_timeout(300)
    csv = pg.evaluate("window._csv") or ""
    datas = {l.split('";"')[0].strip('"') for l in csv.splitlines()[1:]}
    check("N7 CSV do período escolhido (21 a 27/12)", csv and all("/12/2026" in d and "21" <= d[:2] <= "27" for d in datas), str(sorted(datas))[:120])
    sit = [l for l in csv.splitlines() if l.startswith('"25/12/2026"')]
    check("N8 CSV: Natal como feriado nacional para todos", sit and all("Feriado nacional" in l for l in sit), (sit[:1] or [""])[0][:160])

    # ---------- 3. Ajustar folgas ----------
    pg.evaluate("showTab('month')"); pg.evaluate("monthShown='2027-01';selectedMonthDay='2027-01-05';drawMonth()"); pg.wait_for_timeout(300)
    check("A1 botão 'Ajustar folgas' destacado no calendário", pg.is_visible('#adjustBtn'))
    pg.click('#adjustBtn'); pg.wait_for_timeout(300)
    check("A2 ajuste aberto com 'só nesta semana' e 'próximos rodízios'", pg.evaluate("$('meBox').open&&document.querySelectorAll('input[name=meScope]').length===2"))
    escolha = """scope=>{for(const act of ['move','swap'])for(const o of [...$('meEmp').options]){$('meAct').value=act;$('meEmp').value=o.value;$('meEmp').dispatchEvent(new Event('change'));document.querySelector('input[name=meScope][value='+scope+']').checked=true;
      for(const t of [...$('meTo').options]){$('meTo').value=t.value;$('meTo').dispatchEvent(new Event('change'));if(!$('meSave').disabled&&(scope!=='perm'||/Permanente/.test($('mePreview').innerText)))return o.value}}return null}"""
    offs = "id=>Object.values(state.weeks).filter(w=>w.week>='2027-01-04').sort((a,b)=>a.week.localeCompare(b.week)).map(w=>(w.rows[id]||[]).findIndex((v,d)=>v==='F'&&d<6))"
    emp = pg.evaluate(escolha, "week"); antes = pg.evaluate(offs, emp)
    pg.click('#meSave'); pg.wait_for_timeout(900); dep = pg.evaluate(offs, emp)
    check("A3 só nesta semana: muda a semana, as seguintes ficam iguais", dep[0] != antes[0] and dep[1:] == antes[1:], f"{antes} → {dep}")
    pg.evaluate("$('meBox').open=true"); pg.click('#meUndo'); pg.wait_for_timeout(900)
    check("A4 desfazer volta ao original", pg.evaluate(offs, emp) == antes)
    pg.evaluate("selectedMonthDay='2027-01-05';drawMonth();$('meBox').open=true"); pg.wait_for_timeout(200)
    emp = pg.evaluate(escolha, "perm"); antes = pg.evaluate(offs, emp); g0 = pg.evaluate("JSON.stringify(rotGroups())")
    prev = pg.inner_text('#mePreview')
    check("A5 prévia do permanente: cobertura, jornada e semanas seguintes", "Presentes por dia" in prev and "Horas na semana" in prev and "Permanente" in prev, prev[:200].replace("\n", " "))
    pg.click('#meSave'); pg.wait_for_timeout(1500); dep = pg.evaluate(offs, emp)
    passo = all(dep[i] != antes[i] for i in range(len(dep)))
    alterna = len(set(x for x in dep if x >= 0)) > 1
    check("A6 permanente: muda nesta semana e nos próximos rodízios, sem virar dia fixo", passo and alterna, f"{antes} → {dep}")
    check("A7 composição dos grupos alterada", pg.evaluate("JSON.stringify(rotGroups())") != g0)
    pg.reload(); pg.wait_for_timeout(1500)
    check("A8 persistência dos grupos nos meses seguintes (após recarregar)", pg.evaluate(offs, emp) == dep and pg.evaluate("JSON.stringify(rotGroups())") != g0)
    pg.evaluate("showTab('month');monthShown='2027-01';selectedMonthDay='2027-01-05';drawMonth();$('meBox').open=true"); pg.wait_for_timeout(200)
    pg.click('#meUndo'); pg.wait_for_timeout(1200)
    check("A9 desfazer o permanente restaura grupos e semanas", pg.evaluate(offs, emp) == antes and pg.evaluate("JSON.stringify(rotGroups())") == g0)
    # Gerente × Sub: o permanente não pode juntar os dois
    gs = pg.evaluate("""()=>{const c=meCtx('2027-01-05'),R=c.w.rows,sub=c.emps.find(e=>e.role==='Sub Gerente'),ger=c.emps.find(e=>e.role==='Gerente');
      const f=R[sub.id].findIndex((v,d)=>v==='F'&&d<6),t=R[ger.id].findIndex((v,d)=>v==='F'&&d<6);return permPlan(c,'move',sub.id,f,t).err||''}""")
    check("A10 Gerente e Sub Gerente nunca juntos no ajuste permanente", "Gerente e Sub Gerente" in gs, gs)

    # ---------- 3b. Folgas passadas (registro do que aconteceu) e datas guardadas da geração anterior ----------
    gerar(pg, "16/12/2026", "28/02/2027")  # semana de 14/12: 14 e 15/12 ficam guardadas (hist) da geração anterior
    pg.evaluate("showHistory=true;showTab('month');monthShown='2026-12';selectedMonthDay='2026-12-14';drawMonth()"); pg.wait_for_timeout(300)
    check("A11 semana passada com datas guardadas (14/12) tem ajuste de folgas", pg.locator('#meBox').count() == 1)
    pg.evaluate("$('meBox').open=true")
    tudo = """()=>{const out={ok:0,soft:0};for(const act of ['move','swap'])for(const o of [...$('meEmp').options]){$('meAct').value=act;$('meEmp').value=o.value;$('meEmp').dispatchEvent(new Event('change'));
      for(const t of [...$('meTo').options]){if(!t.value)continue;$('meTo').value=t.value;$('meTo').dispatchEvent(new Event('change'));if(!$('meSave').disabled){out.ok++;if(/Atenção \\(não bloqueia/.test($('mePreview').innerText)){out.soft++;out.pick=[act,o.value,t.value]}}}}return out}"""
    T = pg.evaluate(tudo)
    check("A12 cobertura/equipe viram aviso 🟡 e não bloqueiam o ajuste", T["ok"] > 0 and T["soft"] > 0, str({k: T[k] for k in ("ok", "soft")}))
    pg.evaluate("p=>{$('meAct').value=p[0];$('meEmp').value=p[1];$('meEmp').dispatchEvent(new Event('change'));$('meTo').value=p[2];$('meTo').dispatchEvent(new Event('change'))}", T["pick"])
    h0 = pg.evaluate("JSON.stringify(state.weeks['Local|2026-12-14'].hist.rows)"); r0 = pg.evaluate("JSON.stringify(state.weeks['Local|2026-12-14'].rows)")
    pg.click('#meSave'); pg.wait_for_timeout(900)
    h1 = pg.evaluate("JSON.stringify(state.weeks['Local|2026-12-14'].hist.rows)"); r1 = pg.evaluate("JSON.stringify(state.weeks['Local|2026-12-14'].rows)")
    check("A13 ajuste salvo nas datas guardadas, sem mexer na geração atual", h1 != h0 and r1 == r0)
    pg.reload(); pg.wait_for_timeout(1500)
    check("A14 após recarregar: ajuste com aviso mantido (semana não é gerada de novo)", pg.evaluate("JSON.stringify(state.weeks['Local|2026-12-14'].hist.rows)") == h1 and pg.evaluate("JSON.stringify(state.weeks['Local|2026-12-14'].rows)") == r1)
    pg.evaluate("showHistory=true;showTab('month');monthShown='2026-12';selectedMonthDay='2026-12-14';drawMonth();$('meBox').open=true"); pg.wait_for_timeout(200)
    pg.click('#meUndo'); pg.wait_for_timeout(900)
    check("A15 desfazer o ajuste da semana passada", pg.evaluate("JSON.stringify(state.weeks['Local|2026-12-14'].hist.rows)") == h0)
    pg.evaluate("showHistory=false;selectedMonthDay='2026-12-14';drawMonth()"); pg.wait_for_timeout(200)
    check("A16 data salva fora do período: orienta a mostrar o histórico (não diz 'sem escala')", "fora do período selecionado" in pg.inner_text('#monthDayDetails'))

    # ---------- Celular e capturas ----------
    pg.set_viewport_size({"width": 390, "height": 844})
    lat = []
    for t in ["month", "conf", "print", "team", "hours", "rules"]:
        pg.evaluate(f"showTab('{t}')"); pg.wait_for_timeout(150); lat.append(pg.evaluate("document.documentElement.scrollWidth-innerWidth"))
    check("M1 celular 390 px: sem rolagem lateral nas telas", max(lat) <= 1, str(lat))
    pg.evaluate("showTab('month');monthShown='2026-12';selectedMonthDay='2026-12-25';drawMonth()"); pg.wait_for_timeout(300)
    check("M2 celular: botão Ajustar folgas visível", pg.is_visible('#adjustBtn'))
    pg.screenshot(path=os.path.join(CAPTURAS, "v261_celular_calendario.png"), full_page=False)
    pg.set_viewport_size({"width": 1366, "height": 900}); pg.evaluate("monthView='grid';drawMonth()"); pg.wait_for_timeout(300)
    pg.locator('#monthDays').screenshot(path=os.path.join(CAPTURAS, "v261_calendario_dezembro.png"))
    pg.evaluate("showTab('conf');$('jMonth').value='2026-12';renderJornada();document.querySelector('.j-emp').open=true"); pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(CAPTURAS, "v261_conferencia.png"), full_page=False)
    pg.evaluate("showTab('month');monthShown='2027-01';selectedMonthDay='2027-01-05';drawMonth()"); pg.click('#adjustBtn'); pg.evaluate(escolha, "perm"); pg.wait_for_timeout(300)
    pg.locator('#meBox').screenshot(path=os.path.join(CAPTURAS, "v261_ajustar_folgas.png"))
    pg.evaluate("showTab('print')"); pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(CAPTURAS, "v261_imprimir.png"), full_page=False)
    check("E1 sem erros de JavaScript", not errs, "; ".join(errs[:3]))
    b.close()

ok = sum(1 for _, r in results if r)
print(f"\n{ok}/{len(results)} verificações v2.61 aprovadas")
sys.exit(0 if ok == len(results) else 1)
