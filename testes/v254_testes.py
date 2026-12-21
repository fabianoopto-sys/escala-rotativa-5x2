"""Testes da v2.54 (dados fictícios): horários centralizados (uma só fonte), jantar facultativo, cálculos de jornada,
distribuição das folgas, gerência e ajuste manual no calendário (transferir, trocar, desfazer, persistir).
Os horários abaixo são só dados de teste; a aplicação não fixa horário nenhum.
Uso: python -X utf8 testes/v254_testes.py   (sobe o servidor local sozinho)
"""
import os, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

def dia(i, o, l1="", l2="", d1="", d2=""):
    sp = lambda x: x.split("-") if x else ["", ""]
    (a1, b1), (a2, b2), (c1, e1), (c2, e2) = sp(l1), sp(l2), sp(d1), sp(d2)
    return {"in": i, "out": o, "l1a": a1, "l1b": b1, "l2a": a2, "l2b": b2, "d1a": c1, "d1b": e1, "d2a": c2, "d2b": e2}

BASE = [dia("08:00", "18:00", "11:00-12:36", "12:36-14:12")] * 5 + [dia("08:00", "16:00", "11:00-12:00", "12:00-13:00"), {}]
NATAL = [dia("09:00", "22:00", "11:00-13:00", "13:00-15:00", "18:00-19:00", "19:00-20:00")] * 5 + [dia("09:00", "17:00", "11:00-12:00", "12:00-13:00"), {}]

def estado():
    ppl = [("Gerente Um", "Gerente", "1", None), ("Sub Dois", "Sub Gerente", "2", None), ("Vend A", "Vendedor", "1", None), ("Vend B", "Vendedor", "2", None),
           ("Vend C", "Vendedor", "1", None), ("Vend D", "Vendedor", "2", None), ("Vend E", "Vendedor", "2", None), ("Vend F", "Vendedor", "1", None),
           ("Vend G", "Vendedor", "1", None), ("Caixa Antiga", "Caixa", "1", None), ("Caixa Nova", "Caixa", "2", "store"), ("Individual", "Vendedor", "2", "own")]
    emps = []
    for i, (n, r, t, s) in enumerate(ppl):
        e = {"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "in": "08:00", "out": "18:00", "break": 96,
             "team": t, "admission": "2020-01-01", "vacations": []}
        if s: e["sched"] = s
        emps.append(e)
    emps[-1].update({"in": "09:00", "out": "18:24", "break": 60})
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 5, "Caixa": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6},
           "schedule": {"base": BASE, "periods": [{"id": "natal", "name": "Natal", "start": "2026-12-14", "end": "2026-12-24", "days": NATAL}]}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Caixa")], "configs": {"Local": cfg},
            "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "_savedAt": "2026-12-16T12:00:00Z"}

def gerar(pg, ini, fim):
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', ini); pg.fill('#rangeEnd', fim); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(4500)

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900})
    dialogs = []; pg.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", estado())
    pg.reload(); pg.wait_for_timeout(600)
    E = lambda i: f"state.employees.find(e=>e.id==='e{i}')"

    # ---------- A. Horários centralizados ----------
    a = pg.evaluate(f"""()=>{{const g=(i,dt)=>{{const r=empDay(state.employees.find(e=>e.id===i),dt);return {{w:r.work,src:r.src}}}};
      return {{ven1:g('e2','2027-01-11'),ven2:g('e3','2027-01-11'),ind:g('e11','2027-01-11'),indNatal:g('e11','2026-12-15'),natal:g('e2','2026-12-15'),
        caixaNova:g('e10','2027-01-11'),caixaAntiga:g('e9','2027-01-11'),cxTeam:empTeam({E('10')}),st:[schedTeam({E('2')}),schedTeam({E('9')}),schedTeam({E('10')}),schedTeam({E('11')})]}}}}""")
    check("A1 funcionário nos horários gerais (Equipe 1): 08–18 − 1h36 = 8h24, origem informada", a['ven1']['w'] == 504 and 'Equipe 1' in a['ven1']['src'], str(a['ven1']))
    check("A2 jornada individual diferenciada (09–18h24 − 1h) = 8h24, origem 'Cadastro individual'", a['ind']['w'] == 504 and 'individual' in a['ind']['src'].lower(), str(a['ind']))
    check("A3 Equipe 2 com intervalo próprio (12:36–14:12) também = 8h24", a['ven2']['w'] == 504 and 'Equipe 2' in a['ven2']['src'], str(a['ven2']))
    check("A4 período especial do estabelecimento (Natal 09–22, 2h almoço + 1h jantar) = 10h", a['natal']['w'] == 600 and 'Natal' in a['natal']['src'], str(a['natal']))
    check("A5 prioridade: jornada individual não é trocada pelo período especial", a['indNatal']['w'] == 504, str(a['indNatal']))
    check("A6 cargo fora das equipes do rodízio (Caixa) usando os horários gerais pela equipe de intervalo", a['caixaNova']['w'] == 504 and 'Equipe 2' in a['caixaNova']['src'] and a['cxTeam'] == '', str(a['caixaNova']))
    check("A7 cadastro antigo preservado: Caixa sem a opção continua no horário individual", 'individual' in a['caixaAntiga']['src'].lower() and a['st'] == ['1', '', '2', ''], str(a))
    pg.evaluate("state.configs.Local.schedule.base[0]={...state.configs.Local.schedule.base[0],out:'19:00'}")
    a8 = pg.evaluate(f"[empDay({E('2')},'2027-01-11').work,empDay({E('10')},'2027-01-11').work,empDay({E('11')},'2027-01-11').work]")
    check("A8 alterar o horário geral reflete em todos os vinculados (e não no individual)", a8 == [564, 564, 504], str(a8))
    pg.evaluate("state.configs.Local.schedule.base[0]={...state.configs.Local.schedule.base[0],out:'18:00'}")
    # formulário: novo funcionário sem preencher horários
    pg.evaluate("showTab('team')"); pg.wait_for_timeout(200)
    padrao = not pg.query_selector('#employeeForm #empIn')  # v2.56: o cadastro não tem mais campos de horário
    pg.fill('#empName', 'Nova Pessoa'); pg.select_option('#empRole', 'Caixa'); pg.select_option('#empHours', '42'); pg.select_option('#empTeam', '1'); pg.wait_for_timeout(200)
    pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(800)
    nova = pg.evaluate("(()=>{const e=state.employees.find(e=>e.name==='Nova Pessoa');return e&&{...e,work:empDay(e,'2027-01-11').work}})()")
    check("A9 cadastro novo com equipe: usa os horários gerais sem digitar horário (8h24)", padrao and nova and nova.get('sched') == 'store' and nova.get('work') == 504, str(nova and {k: nova.get(k) for k in ('sched', 'in', 'out', 'work')}))
    pg.fill('#empName', 'Sem Equipe'); pg.select_option('#empRole', 'Caixa'); pg.select_option('#empHours', '42'); pg.select_option('#empTeam', ''); pg.wait_for_timeout(200)
    pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(800)
    msg = pg.inner_text('#empNotice')
    check("A10 sem equipe de intervalo: salva e orienta a definir a jornada em Horários → Exceções individuais", 'Exceções individuais' in msg and pg.evaluate("state.employees.some(e=>e.name==='Sem Equipe'&&e.sched==='own')"), msg[:160])
    pg.evaluate("state.employees=state.employees.filter(e=>e.name!=='Sem Equipe')")
    pg.evaluate("state.employees=state.employees.filter(e=>e.name!=='Nova Pessoa')")
    pg.evaluate("resetEmployeeEditor()")

    # ---------- B. Jantar ----------
    j = pg.evaluate("""()=>{const c=d=>{const r=calcDay(d,'1');return {e:r.errs.join(';'),w:r.work,din:r.dinner,warn:(r.warns||[]).join(';')}};const D=(x)=>({in:'09:00',out:'22:00',l1a:'11:00',l1b:'13:00',...x});
      return {zero:c(D({d1a:'00:00',d1b:'00:00'})),vazio:c(D({})),um:c(D({d1a:'18:00'})),ok:c(D({d1a:'18:00',d1b:'19:00'})),inv:c(D({d1a:'19:00',d1b:'18:00'})),sob:c(D({d1a:'12:00',d1b:'14:00'}))}}""")
    check("B1 jantar zerado (00:00–00:00) = sem jantar, sem alerta, sem desconto (13h − 2h = 11h)", j['zero']['e'] == '' and j['zero']['warn'] == '' and j['zero']['din'] == 0 and j['zero']['w'] == 660, str(j['zero']))
    check("B2 jantar não preenchido = sem jantar, sem alerta", j['vazio']['e'] == '' and j['vazio']['warn'] == '' and j['vazio']['w'] == 660, str(j['vazio']))
    check("B3 só um campo do jantar = alerta de informação incompleta (sem bloquear, sem desconto)", j['um']['e'] == '' and 'incomplet' in j['um']['warn'] and j['um']['w'] == 660, str(j['um']))
    check("B4 jantar correto (18–19) desconta 1h → 10h", j['ok']['e'] == '' and j['ok']['w'] == 600 and j['ok']['din'] == 60, str(j['ok']))
    check("B5 jantar invertido e jantar sobreposto ao almoço = erro", j['inv']['e'] != '' and 'sobrepõem' in j['sob']['e'], str([j['inv']['e'], j['sob']['e']]))
    bt = pg.evaluate(f"[dayTimes({E('2')},'2026-12-11').dinner,dayTimes({E('2')},'2026-12-15').dinner,dayTimes({E('2')},'2026-12-28').dinner,empDay({E('2')},'2026-12-11').dinner,empDay({E('2')},'2026-12-28').dinner]")
    check("B6 normal sem jantar → Natal com jantar → volta ao normal sem jantar (sem exibir nem descontar)", bt == ['', '18:00–19:00', '', 0, 0], str(bt))
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300)
    sv = pg.evaluate("""async()=>{renderSched();schedDraft.periods[0].days[5]={...schedDraft.periods[0].days[5],d1a:'17:30',d1b:''};$('saveSched').click();await new Promise(r=>setTimeout(r,700));return $('schedNotice').innerText}""")
    check("B7 salvar horários com jantar incompleto: salva e mostra o aviso", 'Horários salvos' in sv and 'incomplet' in sv, sv[:160])

    # ---------- C. Cálculos ----------
    cc = pg.evaluate("""()=>{const w=(i,o,l)=>{const [a,b]=(l||'-').split('-');return calcDay({in:i,out:o,l1a:a||'',l1b:b||''},'1').work};
      return [w('08:00','18:00','11:00-12:36'),5*w('08:00','18:00','11:00-12:36'),calcDay({in:'09:00',out:'22:00',l1a:'11:00',l1b:'13:00',d1a:'18:00',d1b:'19:00'},'1').work,w('09:00','17:00','12:00-13:00'),w('09:00','13:00'),w('08:00','13:00','10:00-10:15')]}""")
    check("C1 8h24 • 42h • 10h • 7h • 4h • 5h (lanche de 15 min pago, CCT cl. 23ª — v2.58)", cc == [504, 2520, 600, 420, 240, 300], str(cc))
    gerar(pg, "14/12/2026", "10/01/2027")
    ij = pg.evaluate("""()=>{const W='2027-01-04',w=state.weeks['Local|'+W],sv=JSON.parse(JSON.stringify(config().schedule));const mk=(ent)=>{config().schedule.periods=[{id:'t',name:'Teste',start:'2027-01-04',end:'2027-01-10',days:[{in:'09:00',out:'22:00',l1a:'11:00',l1b:'13:00'},{in:ent,out:'17:00',l1a:'12:00',l1b:'13:00'},{},{},{},{},{}]}]};
      mk('08:00');const r1=evaluate(w.rows,'Local',W).alerts.filter(x=>x.includes('entre jornadas'));mk('09:00');const r2=evaluate(w.rows,'Local',W).alerts.filter(x=>x.includes('entre jornadas'));config().schedule=sv;return [r1.length,r2.length,r1[0]||'']}""")
    check("C2 saída 22h e entrada 08h = alerta de interjornada; entrada 09h = 11h, sem alerta", ij[0] > 0 and ij[1] == 0, str(ij))
    tot = pg.evaluate(f"""()=>{{const e={E('2')},a=auditEmp(e,'2026-12-14','2026-12-31',schedCfg());let s=0;for(let d='2026-12-14';d<='2026-12-31';d=move(d,1))if(codeOn(e,d)==='T')s+=empDay(e,d).work;return [a.total,s,a.weeks.length]}}""")
    check("C3 total mensal = soma dos dias (inclui semana parcial de 28 a 31/12)", tot[0] == tot[1] and tot[0] > 0, str(tot))

    # ---------- D. Folgas e ajuste manual ----------
    dist = pg.evaluate("""()=>Object.values(state.weeks).filter(w=>w.week>='2026-12-28').map(w=>{const r=Object.values(w.rows);return [0,1,2,3,4].map(d=>r.filter(x=>x[d]==='F').length)})""")
    check("D1 folgas distribuídas seg–sex (diferença máx. 2 por semana, segunda sem concentração)", dist and all(max(x) - min(x) <= 2 for x in dist) and all(x[0] <= max(x[1:]) + 1 for x in dist), str(dist))
    gs = pg.evaluate("""()=>Object.values(state.weeks).flatMap(w=>[0,1,2,3,4,5].filter(d=>w.rows.e0?.[d]==='F'&&w.rows.e1?.[d]==='F').map(d=>w.week+':'+d))""")
    check("D2 Gerente e Sub nunca de folga no mesmo dia", gs == [], str(gs))
    pg.evaluate("showTab('month')"); pg.wait_for_timeout(300)
    def abrir(d):
        pg.evaluate(f"()=>{{selectedMonthDay='{d}';monthShown='{d[:7]}';drawMonth();renderMonthDetails();document.getElementById('meBox').open=true}}"); pg.wait_for_timeout(150)
    abrir('2027-01-05')
    # procura uma transferência válida e uma inválida
    sc = pg.evaluate("""()=>{const out={ok:null,bad:null};const emp=$('meEmp');for(const o of [...emp.options]){emp.value=o.value;emp.onchange();for(const t of [...$('meTo').options]){$('meTo').value=t.value;$('meTo').onchange();
       const blocked=$('meSave').disabled,txt=$('mePreview').innerText;if(!blocked&&!out.ok)out.ok={emp:o.value,to:t.value,from:$('meFrom').value,txt};if(blocked&&txt.includes('Não pode')&&!out.bad)out.bad={emp:o.value,to:t.value,txt}}}return out}""")
    check("D3 transferência que viola regra é identificada e não pode ser salva", sc['bad'] is not None, (sc['bad'] or {}).get('txt', '')[:160])
    check("D4 prévia mostra cobertura por dia e horas antes → depois", sc['ok'] is not None and 'Presentes por dia' in sc['ok']['txt'] and 'Horas na semana' in sc['ok']['txt'], (sc['ok'] or {}).get('txt', '')[:200])
    antes = pg.evaluate("JSON.stringify(state.weeks['Local|2027-01-04'].rows)")
    ok = sc['ok']
    pg.evaluate(f"()=>{{$('meEmp').value='{ok['emp']}';$('meEmp').onchange();$('meFrom').value='{ok['from']}';$('meFrom').onchange();$('meTo').value='{ok['to']}';$('meTo').onchange()}}")
    pg.click('#meSave'); pg.wait_for_timeout(700)
    depois = pg.evaluate("state.weeks['Local|2027-01-04']")
    a0, a1 = json.loads(antes), depois['rows']
    mud = [k for k in a0 if a0[k] != a1[k]]
    check("D5 transferir a folga: só o funcionário escolhido muda, semana marcada como ajuste manual", mud == [ok['emp']] and len(depois.get('manual', [])) == 1, f"mudou={mud}")
    check("D6 recalculado: semana continua válida e o dia novo aparece na calculadora", pg.evaluate("evaluate(state.weeks['Local|2027-01-04'].rows,'Local','2027-01-04').issues.length") == 0)
    pg.reload(); pg.wait_for_timeout(800)
    check("D7 ajuste persiste após fechar e abrir", pg.evaluate("JSON.stringify(state.weeks['Local|2027-01-04'].rows)") == json.dumps(a1, separators=(',', ':')) and pg.evaluate("(state.manualLog||[]).length") == 1)
    pg.evaluate("showTab('month')"); pg.wait_for_timeout(300); abrir('2027-01-05')
    sw = pg.evaluate("""()=>{$('meAct').value='swap';const emp=$('meEmp');for(const o of [...emp.options]){emp.value=o.value;emp.onchange();for(const t of [...$('meTo').options]){if(!t.value)continue;$('meTo').value=t.value;$('meTo').onchange();if(!$('meSave').disabled)return {emp:o.value,to:t.value,from:$('meFrom').value}}}return null}""")
    if sw:
        pg.evaluate(f"()=>{{$('meAct').value='swap';$('meEmp').value='{sw['emp']}';$('meEmp').onchange();$('meFrom').value='{sw['from']}';$('meFrom').onchange();$('meTo').value='{sw['to']}';$('meTo').onchange()}}")
        before_sw = pg.evaluate("JSON.stringify(state.weeks['Local|2027-01-04'].rows)")
        pg.click('#meSave'); pg.wait_for_timeout(700)
        r2 = pg.evaluate("state.weeks['Local|2027-01-04'].rows"); r1 = json.loads(before_sw); oid, d2 = sw['to'].split('|'); f = int(sw['from']); d2 = int(d2)
        mud = sorted(k for k in r1 if r1[k] != r2[k])
        check("D8 trocar folgas entre dois funcionários (só os dois mudam, dias trocados)", mud == sorted([sw['emp'], oid]) and r2[sw['emp']][d2] == 'F' and r2[oid][f] == 'F', f"{mud}")
    else:
        check("D8 trocar folgas entre dois funcionários", False, "nenhuma troca válida encontrada")
    abrir('2027-01-05')
    pg.click('#meUndo'); pg.wait_for_timeout(700)
    check("D9 desfazer a última alteração volta exatamente ao estado anterior", pg.evaluate("JSON.stringify(state.weeks['Local|2027-01-04'].rows)") == json.dumps(a1, separators=(',', ':')), "")
    dialogs.clear()
    gerar(pg, "04/01/2027", "10/01/2027")
    check("D10 gerar de novo por cima de ajuste manual pede confirmação explícita", any('AJUSTES MANUAIS' in m for m in dialogs), str([m[:60] for m in dialogs]))

    sg = pg.evaluate("JSON.stringify(splitGer([['e0','e2','e9'],['e1','e3'],['e4','e5']]))")
    check("D11 grupos já separados (Gerente e Sub em grupos diferentes) não mudam", sg == '[["e0","e2","e9"],["e1","e3"],["e4","e5"]]', sg)
    # ---------- E. Integridade ----------
    keys = pg.evaluate("Object.keys(localStorage)")
    check("E1 chave de armazenamento preservada (mundial_escalas_v2)", 'mundial_escalas_v2' in keys, str(keys))
    check("E2 cadastros antigos preservados (sem a opção nova gravada à força)", pg.evaluate(f"!('sched' in {E('9')})&&{E('9')}.in==='08:00'"))
    check("E3 sem erros de JS", not errs, "; ".join(errs[:2]))
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.54 aprovadas")
sys.exit(0 if ok == len(results) else 1)
