"""Testes da v2.65 (dados fictícios): uma única conta de jornada semanal (cadastro, quadro, horários e escala salva),
horários gerais pré-preenchidos (sábado longo 42h00 e sábado curto 42h00), botão "Copiar para Seg–Sex" que nunca muda
sábado/domingo e legibilidade do quadro de totais.
Uso: python -X utf8 testes/v265_testes.py
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))
def estado(com_horarios):
    ppl = [("Gerente Um", "Gerente", "1", "balcao", 1), ("Sub Dois", "Sub Gerente", "2", "balcao", 2), ("Bia Teste", "Vendedor", "1", "balcao", 3),
           ("Joao Teste", "Vendedor", "2", "balcao", 4), ("Otto Teste", "Ourives", "", "ourivesaria", None)]
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42 if s != "ourivesaria" else 40, "days": 5, "team": t, "admission": "2020-01-01",
             "vacations": [], "sector": s, "sectorTeam": st, "in": "", "out": "", "break": "", "sched": "store" if t else "own"} for i, (n, r, t, s, st) in enumerate(ppl)]
    emps[4].update({"in": "08:00", "out": "18:00", "break": 120})
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 0, "Ourives": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6}, "sectors": {"start": "2027-01-04"}}
    st = {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Ourives")],
          "configs": {"Local": cfg}, "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "_savedAt": "2026-12-29T12:00:00Z"}
    return st

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    pg.clock.set_system_time("2026-12-29T10:00:00"); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", estado(False))
    pg.reload(); pg.wait_for_timeout(1500)
    v = pg.evaluate("document.querySelector('meta[name=version]').content")
    check("V1 versão >= 2.65 (meta, título e selo)", float(v) >= 2.65 and v in pg.title() and ("versão " + v) in pg.content(), v)
    # horários gerais pré-preenchidos (loja sem horários salvos)
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(400)
    d = pg.evaluate("[schedDraft.rot.on,schedDraft.base[0],schedDraft.base[5],schedDraft.rot.alt[0],schedDraft.rot.alt[5]]")
    check("P1 semana de sábado longo: seg–sex 08:00–18:00, almoço 11:00–12:15 / 13:00–14:15; sáb 09:00–17:00",
          d[0] and (d[1]["in"], d[1]["out"], d[1]["l1a"], d[1]["l1b"], d[1]["l2a"], d[1]["l2b"]) == ("08:00", "18:00", "11:00", "12:15", "13:00", "14:15")
          and (d[2]["in"], d[2]["out"], d[2]["l1a"], d[2]["l1b"], d[2]["l2a"], d[2]["l2b"]) == ("09:00", "17:00", "11:00", "12:00", "13:00", "14:00"), str(d[:3]))
    check("P2 semana de sábado curto: seg–sex 08:00–18:15, almoço 11:00–12:00 / 13:00–14:00; sáb 08:00–13:00 com lanche pago",
          (d[3]["in"], d[3]["out"], d[3]["l1a"], d[3]["l1b"], d[3]["l2a"], d[3]["l2b"]) == ("08:00", "18:15", "11:00", "12:00", "13:00", "14:00")
          and (d[4]["in"], d[4]["out"]) == ("08:00", "13:00"), str(d[3:]))
    dia = pg.evaluate("['1','2'].flatMap(t=>[calcDay(schedDraft.base[0],t).work,calcDay(schedDraft.base[5],t).work,calcDay(schedDraft.rot.alt[0],t).work,calcDay(schedDraft.rot.alt[5],t).work])")
    check("P3 dia: 8h45 (longa) • sáb 7h00 • 9h15 (curta) • sáb 5h00, nas duas equipes", dia == [525, 420, 555, 300] * 2, str(dia))
    sb, sa = pg.inner_text('#ss-base'), pg.inner_text('#ss-alt')
    check("P4 quadro de totais: 42h00 nas duas semanas e nas duas equipes", sb.count("42h00") >= 2 and sa.count("42h00") >= 2 and "abaixo" not in sb + sa and "acima" not in sb + sa, (sb + " | " + sa).replace("\n", " / "))
    pg.click('#saveSched'); pg.wait_for_timeout(900)
    check("P5 salvar grava os horários gerais", pg.evaluate("!!config().schedule&&config().schedule.rot.on&&config().schedule.base[0].in==='08:00'"))
    # uma única conta de jornada semanal
    r = pg.evaluate("(()=>{const R=refWeeks();return state.employees.map(e=>[e.name,empWeekMin(e,R.L),empWeekMin(e,R.C)])})()")
    check("J1 balcão (Equipes 1 e 2): 42h00 em semana de sábado longo e de sábado curto", all(x[1] == 2520 and x[2] == 2520 for x in r[:4]), str(r))
    check("J2 ourivesaria (folga no sábado, horário próprio 08–18 com 2h): 5 × 8h00 = 40h00", r[4][1] == 2400 and r[4][2] == 2400, str(r[4]))
    pg.evaluate("showTab('team')"); pg.wait_for_timeout(300)
    q = pg.inner_text('#rosterBody')
    check("J3 quadro de funcionários mostra sábado longo e curto com a mesma conta (sem a antiga estimativa)", q.count("Sábado longo: 42h00") >= 4 and q.count("Sábado curto: 42h00") >= 4 and "estimativa" not in q and "46h15" not in q, q[:300].replace("\n", " / "))
    pg.click('[data-edit="e2"]'); pg.wait_for_timeout(300)
    info = pg.inner_text('#empHrInfo')
    check("J4 cadastro: referências semanais de sábado longo e curto", "Sábado longo: 42h00" in info and "Sábado curto: 42h00" in info, info)
    pg.select_option('#empHrMode', 'own'); pg.fill('#empHrIn', '08:00'); pg.fill('#empHrOut', '17:00'); pg.fill('#empHrLa', '12:00'); pg.fill('#empHrLb', '13:00'); pg.wait_for_timeout(200)
    info2 = pg.inner_text('#empHrInfo')
    check("J5 atualiza na hora ao mudar o horário (próprio 8h00/dia → 40h00)", "8h00/dia" in info2 and "40h00" in info2, info2)
    pg.click('#cancelEmployeeEdit'); pg.wait_for_timeout(200)
    # escala salva: a mesma conta (dias T × horário do dia)
    m = pg.evaluate("""(()=>{const w=refWeeks().C,e=state.employees[2],rows={[e.id]:['F','T','T','T','T','T','F']};return [savedWeekMin(e,rows,w),empWeekMin(e,w),meWeekMin(e,w,rows)]})()""")
    check("J6 semana salva (folga na segunda) = conta do cadastro = ajuste manual", m[0] == m[1] == 2520 and (m[2] == 2520 or m[2] == 0), str(m))
    # feriado: a semana-modelo pula semanas com feriado/fechamento
    fer = pg.evaluate("(()=>{const R=refWeeks();return Object.values(R).every(w=>[0,1,2,3,4,5].every(d=>!holidayClosed(move(w,d))))})()")
    check("J7 semanas de referência sem feriado/fechamento", fer)
    # copiar para seg–sex
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300)
    nb = pg.evaluate("[document.querySelectorAll('[data-copy=\"base\"]').length,document.querySelectorAll('[data-copy=\"alt\"]').length,[...document.querySelectorAll('[data-copy]')].filter(b=>Number(b.dataset.d)>4).length]")
    check("B1 um botão “Copiar para Seg–Sex” por dia útil (nenhum no sábado/domingo)", nb == [5, 5, 0], str(nb))
    check("B2 sem “Copiar p/ dias abertos” nem “Copiar da tabela de cima”", "Copiar p/ dias abertos" not in pg.content() and pg.locator('#rotCopy').count() == 0)
    sat0 = pg.evaluate("JSON.stringify([schedDraft.base[5],schedDraft.base[6]])")
    pg.fill('[data-blk="base"][data-d="1"][data-f="in"]', '07:30'); pg.wait_for_timeout(150)
    pg.click('[data-copy="base"][data-d="1"]'); pg.wait_for_timeout(300)
    after = pg.evaluate("[schedDraft.base.slice(0,5).map(x=>x.in),JSON.stringify([schedDraft.base[5],schedDraft.base[6]]),schedDraft.rot.alt[0].in]")
    check("B3 copia só de segunda a sexta; sábado, domingo e a semana de sábado curto não mudam", after[0] == ["07:30"] * 5 and after[1] == sat0 and after[2] == "08:00", str(after))
    check("B4 aviso diz que sábado e domingo não mudaram", "Sábado e domingo não mudaram" in pg.inner_text('#schedNotice'))
    # legibilidade do quadro de totais
    col = pg.evaluate("[getComputedStyle(document.querySelector('.sched-sum')).color,getComputedStyle(document.querySelector('.sched-sum')).fontSize]")
    check("L1 quadro de totais com texto escuro e fonte 15px", col[0] in ("rgb(15, 23, 42)", "rgb(23, 45, 77)") and col[1] == "15px", str(col))
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(300)
    check("M1 celular (Horários): sem rolagem lateral da página", pg.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0)
    pg.evaluate("showTab('team')"); pg.wait_for_timeout(300)
    check("M2 celular (Equipe): sem rolagem lateral e Editar visível", pg.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0 and pg.locator('[data-edit="e0"]').is_visible())
    check("E1 sem erros de JavaScript", not errs, str(errs[:3]))
    b.close()
ok = sum(1 for _, c in results if c); print(f"\n{ok}/{len(results)} testes passaram")
sys.exit(0 if ok == len(results) else 1)
