"""Testes da v2.58 (dados fictícios): adequação à CCT 2026/2027 do comércio (Cornélio Procópio).
42 h exatas/acima/abaixo com sugestões, lanche de 15 min pago (cl. 23ª), intervalos (cl. 28.1 §8º), janela de horários (cl. 28ª §3º),
sábados longos/curtos, feriado na folga sem 3º descanso, Natal, calendário da cl. 28-A aplicado sem refazer escalas salvas,
alertas sem bloqueio, Gerente × Sub, divulgação, férias (cl. 9ª), relatório/CSV e preservação dos dados.
Os horários abaixo são só dados de teste; a aplicação não fixa horário nenhum.
Uso: python -X utf8 testes/v258_testes.py   (sobe o servidor local sozinho)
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

# Semana de sábado longo: 4 × 8h45 + 8h = 43 h (1 h acima). Semana de sábado curto: 4 × 9h15 + 5h (lanche de 15 min pago) = 42 h.
LONGA = [dia("08:00", "18:15", "11:00-12:30", "12:30-14:00")] * 5 + [dia("08:00", "17:00", "11:00-12:00", "12:00-13:00"), {}]
CURTA = [dia("08:00", "18:15", "11:00-12:00", "12:00-13:00")] * 5 + [dia("09:00", "14:00", "12:00-12:15", "12:00-12:15"), {}]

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

def gerar(pg, ini, fim):
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', ini); pg.fill('#rangeEnd', fim); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(4500)

def carregar(pg, st):
    pg.goto(URL)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st)
    pg.reload(); pg.wait_for_timeout(700)

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True)
    pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    carregar(pg, estado())
    original = pg.evaluate("JSON.parse(localStorage.getItem('mundial_escalas_v2'))")

    # ---------- V. Versão ----------
    v = pg.evaluate("[document.querySelector('meta[name=version]').content,document.title,document.querySelector('h1 .pill').textContent]")
    check("V1 versão (2.58 ou posterior) em meta, título e selo", v[0] >= "2.58" and v[0] in v[1] and v[0] in v[2], str(v))

    # ---------- H. Horas: 42 h exatas, acima e abaixo, com sugestões ----------
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300)
    lg, ct = pg.inner_text('#ss-base'), pg.inner_text('#ss-alt')
    check("H1 sábado curto: 4 × 9h15 + 5h (lanche de 15 min pago) = 42h00 exatas", "42h00" in ct and "fecha 42 h" in ct, ct[:200])
    check("H2 sábado longo: 4 × 8h45 + 8h = 43h00, 1h00 acima de 42 h", "43h00" in lg and "1h00 acima de 42 h" in lg, lg[:200])
    check("H3 sugestão: saída 15 min mais cedo (08:00–18:00, 4 × 8h30 + 8h)", "08:00–18:00" in lg and "8h30" in lg, lg)
    check("H4 sugestão: almoço de 1h30 para 1h45 (até 2 h) sem deixar a loja sem equipe", "de 1h30 para 1h45" in lg and "Equipe 2 passa a começar às 12:45" in lg, lg)
    check("H5 sugestão: sábado com 7h00 (saída às 16:00) e hora extra pela cl. 22ª", "sábado com 7h00" in lg and "16:00" in lg and "cl. 22ª" in lg, lg)
    check("H6 sábado curto 09:00–14:00 fora da janela 08:00–13:00 (cl. 28ª §3º), com sugestão da mesma duração", "fora da janela" in ct and "08:00–13:00" in ct, ct)
    below = pg.evaluate("""()=>{schedDraft.rot.alt[5]={...schedDraft.rot.alt[5],in:'08:00',out:'12:45',l1a:'',l1b:'',l2a:'',l2b:''};const t=document.createElement('div');t.innerHTML=weekSumHtml('alt');schedDraft=null;renderSched();return t.innerText}""")
    check("H7 abaixo de 42 h: diferença mostrada e sem débito (cl. 28ª §3º-B)", "0h15 abaixo de 42 h" in below and "não gera débito" in below, below[:300])
    # v2.60: os períodos especiais da CCT são pré-configurados numa loja sem escala salva; as sugestões não mudam o horário geral
    nochange = pg.evaluate("JSON.stringify([config().schedule.base,config().schedule.rot])") == json.dumps([original["configs"]["Local"]["schedule"]["base"], original["configs"]["Local"]["schedule"]["rot"]], separators=(",", ":"))
    check("H8 nenhuma sugestão altera horário sozinha", nochange)

    # ---------- I. Intervalos ----------
    I = pg.evaluate("""()=>{const c=d=>calcDay(d,'1'),k=r=>cctIntervalChecks({...r,in:'08:00'}).map(x=>x[0]+':'+x[1]).join(' | ');
      const sat=c({in:'09:00',out:'14:00',l1a:'12:00',l1b:'12:15'}),zero=c({in:'08:00',out:'17:00',l1a:'00:00',l1b:'00:00'}),vazio=c({in:'08:00',out:'17:00'}),
        dois=c({in:'09:00',out:'22:00',l1a:'11:00',l1b:'13:00',d1a:'18:00',d1b:'19:00'}),meia=c({in:'08:00',out:'16:00',l1a:'12:00',l1b:'12:40'});
      return {sat:[sat.work,sat.snack,sat.rest],zero:[zero.work,zero.rest,k(zero)],vazio:[vazio.work,vazio.rest],dois:[dois.rest,k(dois)],meia:k(meia)}}""")
    check("I1 lanche de 15 min integra a jornada (cl. 23ª): 09:00–14:00 = 5h00", I["sat"] == [300, 15, 0], str(I["sat"]))
    check("I2 intervalo zerado (00:00–00:00) = sem intervalo, sem desconto e 🔴 acima de 6 h", I["zero"][0] == 540 and I["zero"][1] == 0 and "red:jornada acima de 6 h sem intervalo" in I["zero"][2], str(I["zero"]))
    check("I3 intervalo vazio = sem intervalo presumido (não desconta nada)", I["vazio"] == [540, 0], str(I["vazio"]))
    check("I4 almoço + jantar somando 3 h: 🔴 acima de 2 h e 🟡 jornada fracionada (cl. 28.1 §8º)", I["dois"][0] == 180 and "red:intervalos somam 3h00" in I["dois"][1] and "yel:almoço e jantar" in I["dois"][1], str(I["dois"]))
    check("I5 intervalo de 40 min: 🟡 só com acordo escrito (cl. 23ª, parágrafo único)", I["meia"].startswith("yel:intervalo de 0h40") and "acordo escrito" in I["meia"], I["meia"])

    # ---------- G. Geração, rodízio, gerência, feriados e Natal ----------
    gerar(pg, "14/12/2026", "31/01/2027")
    n = pg.inner_text('#periodNotice')
    check("G1 escala gerada normalmente (alertas não bloqueiam)", "semana(s) salvas" in n, n[:160])
    G = pg.evaluate("""()=>{const W=Object.values(state.weeks).filter(w=>w.store==='Local').sort((a,b)=>a.week.localeCompare(b.week)),emps=state.employees;
      const id=r=>emps.find(e=>e.role===r).id;let gs=[];W.forEach(w=>{for(let d=0;d<5;d++)if(w.rows[id('Gerente')][d]==='F'&&w.rows[id('Sub Gerente')][d]==='F')gs.push(w.week+'/'+d)});
      const w21=state.weeks['Local|2026-12-21'],maxF=Math.max(...emps.map(e=>w21.rows[e.id].filter(x=>x==='F').length)),natal=emps.map(e=>w21.rows[e.id][4]);
      let dbl=0;emps.forEach(e=>{for(let dt='2027-01-01';dt<='2027-01-31';dt=move(dt,1))if(codeOn(e,dt)==='F'&&codeOn(e,move(dt,-1))==='F')dbl++});
      const sats=['2027-01-02','2027-01-09','2027-01-16','2027-01-23','2027-01-30'].map(d=>weekType(d));
      const iss=W.map(w=>evaluate(w.rows,'Local',w.week).issues.length).reduce((a,b)=>a+b,0);
      return {weeks:W.length,gs,maxF,natal:[...new Set(natal)],dbl,sats,iss}}""")
    check("G2 Gerente e Sub nunca com o segundo dia de folga no mesmo dia", G["gs"] == [], str(G["gs"]))
    check("G3 Natal (25/12): ninguém trabalha", "T" not in G["natal"], str(G["natal"]))
    check("G4 feriado na folga não gera 3º descanso (no máximo 2 F na semana do Natal)", G["maxF"] <= 2, str(G["maxF"]))
    check("G5 rodízio gera folgas consecutivas (domingo + segunda) em janeiro", G["dbl"] > 0, str(G["dbl"]))
    check("G6 sábados de janeiro: 1º e 2º longos, demais curtos", G["sats"] == ["L", "L", "C", "C", "C"], str(G["sats"]))
    check("G7 escalas salvas sem bloqueios de integridade", G["iss"] == 0, str(G["iss"]))
    A = pg.evaluate("""()=>{const a=evaluate(state.weeks['Local|2026-12-21'].rows,'Local','2026-12-21').alerts,t=evaluate(state.weeks['Local|2026-12-14'].rows,'Local','2026-12-14').alerts,
      dec=state.employees.map(e=>auditEmp(e,'2026-12-01','2026-12-31',schedCfg()).alerts.map(x=>x.msg).join(' | ')).join(' || ');
      return {a:a.join(' || '),t14:t.filter(x=>/14\\/12|15\\/12/.test(x)&&/janela|CCT/.test(x)),t19:t.filter(x=>x.includes('19/12/2026')).join(' || '),dec}}""")
    sp24 = pg.evaluate("(x=>x?x.in+'–'+x.out+' '+x.src:'')(schedFor('2026-12-24'))")
    check("G8 (2.60) 24/12 em escala nova: horário especial pré-configurado 09:00–16:00, sem alerta de janela", sp24.startswith("09:00–16:00") and "24/12/2026: horário" not in A["a"], sp24)
    check("G9 transição: 14 e 15/12 sem regra da CCT (sem aplicação retroativa)", A["t14"] == [], str(A["t14"]))
    check("G10 feriado coincidente com a folga: 🟡 conferir com os sindicatos, sem criar outro descanso", "coincidiu com o segundo dia de folga" in A["dec"] and "28.1 §5º × 28-A §5º" in A["dec"], A["dec"][:200])

    # ---------- B. Alertas não bloqueiam ----------
    B = pg.evaluate("""()=>{const sv=JSON.parse(JSON.stringify(config().schedule));config().schedule.periods=[{id:'x',name:'Teste',start:'2027-01-04',end:'2027-01-08',days:[{in:'08:00',out:'22:00',l1a:'12:00',l1b:'13:00'},{},{},{},{},{},{}]}];
      const r=evaluate(state.weeks['Local|2027-01-04'].rows,'Local','2027-01-04');config().schedule=sv;return {i:r.issues.length,a:r.alerts.filter(x=>x.startsWith('🔴')).join(' || ')}}""")
    check("B1 13 h no dia e fora da janela: 🔴 alertas, nenhum bloqueio", B["i"] == 0 and ("ultrapassam 10 h" in B["a"] or "acima de 10 h" in B["a"]) and "fora da janela" in B["a"], str(B)[:300])
    pg.evaluate("showTab('scale')"); pg.wait_for_timeout(200)
    al = pg.inner_text('#alerts') if pg.locator('#alerts').count() else ''
    check("B2 aviso: alertas não impedem salvar e a aprovação não regulariza a irregularidade", ("não regulariza" in al) if "conferência legal" in al else ("a aprovação pelo gestor não regulariza" in pg.content()), al[:160])

    # ---------- C. Calendário da CCT ----------
    pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300); pg.evaluate("$('cctBox').open=true")
    cal = pg.inner_text('#cctBox')
    check("C1 calendário pré-configurado: 26/12 compensação, 02/01 e 09/02 feriados municipais, 24/12 especial facultativo",
          all(x in cal for x in ["26/12/2026", "02/01/2027", "09/02/2027", "15/02/2027", "27/05/2027", "08/02/2027", "24/12/2026"]) and "Compensação" in cal and "Feriado municipal" in cal and "facultativo" in cal, cal[:200])
    check("C2 (2.59) compensação de 26/12 aplicada automaticamente: a Mundial usou horário especial em dezembro", "Aplicado automaticamente" in cal and "horário especial em dezembro" in cal)
    check("C3 (2.60) horário especial adotado pela Mundial; domingo facultativo fechado por padrão", "adotado pela Mundial" in cal and "fechado por padrão" in cal)
    # 2.59: as datas vêm aplicadas. O caminho do botão "Aplicar" vale quando o gestor desfaz uma data: simula isso em 02/01.
    pg.evaluate("async()=>{state.specialModes['2027-01-02']='info';delete state.localHolidays['2027-01-02'];await savePersistent({offerPicker:false})}")
    gerar(pg, "28/12/2026", "03/01/2027"); pg.evaluate("showTab('rules')"); pg.wait_for_timeout(300); pg.evaluate("$('cctBox').open=true;renderCct()")
    before = pg.evaluate("JSON.stringify(state.weeks['Local|2026-12-28'].rows)")
    pg.click('[data-cct="2027-01-02"]'); pg.wait_for_timeout(600)
    C = pg.evaluate("""()=>{const w=state.weeks['Local|2026-12-28'],r=evaluate(w.rows,'Local','2026-12-28');return {rows:JSON.stringify(w.rows),mode:specialMode('2027-01-02'),i:r.issues.length,a:r.alerts.filter(x=>x.includes('divergência')).length,txt:$('cctBox').innerText}}""")
    check("C4 aplicar 02/01: vira feriado e a escala salva NÃO é refeita", C["mode"] == "holiday" and C["rows"] == before, C["mode"])
    check("C5 escala salva com trabalho no feriado aplicado: 🔴 divergência, sem bloqueio (v2.61)", C["i"] == 0 and C["a"] == 1, str({k: C[k] for k in ("i", "a")}))
    pg.reload(); pg.wait_for_timeout(900)
    after = pg.evaluate("JSON.stringify(state.weeks['Local|2026-12-28'].rows)")
    exp = json.loads(before); [r.__setitem__(5, "H") for r in exp.values() if r[5] == "T"]
    check("C6 após recarregar: só a célula de 02/01 (data futura) passa a sem expediente; rodízio e demais dias iguais (v2.61)", json.loads(after) == exp)
    gerar(pg, "28/12/2026", "03/01/2027")
    sat = pg.evaluate("[...new Set(state.employees.map(e=>state.weeks['Local|2026-12-28'].rows[e.id][5]))]")
    check("C7 gerando a semana de novo, 02/01 vira feriado (H) para todos", sat == ["H"], str(sat))
    S = pg.evaluate("""()=>{const sv=JSON.parse(JSON.stringify(config().schedule)),f=d=>cctSituation(CCT_AT[d]);
      config().schedule.periods=[{id:'n',name:'Natal',start:'2026-12-21',end:'2026-12-24',days:[{in:'09:00',out:'22:00'},{},{},{in:'08:00',out:'18:15'},{},{},{}]}];
      const r=[f('2026-12-21'),f('2026-12-24')];config().schedule=sv;return r}""")
    check("C8 horário especial dentro do limite = 🟢; acima do limite (24/12 até 18:15) = 🔴 exige acordo coletivo", S[0][0] == "grn" and S[1][0] == "red" and "acordo coletivo" in S[1][1], str(S)[:240])

    # ---------- D. Calculadora: divulgação, férias, folga dupla ----------
    pg.evaluate("async()=>{state.lastPeriod={start:'2026-12-14',end:'2027-01-31'};$('periodStart').value='14/12/2026';$('rangeEnd').value='31/01/2027';await savePersistent({offerPicker:false})}")
    D = pg.evaluate("""()=>{const e=state.employees[2],a=auditEmp({...e,vacations:[{start:'2027-01-08',end:'2027-01-17'}]},'2027-01-01','2027-01-31',schedCfg());
      const jan=cctMonthNotes(2027,1,schedCfg()).map(x=>x[0]+':'+x[1]).join(' | '),dez=cctMonthNotes(2026,12,schedCfg()).map(x=>x[0]+':'+x[1]).join(' | '),nov=cctMonthNotes(2027,11,schedCfg()).map(x=>x[1]).join(' | ');
      const dd=state.employees.map(x=>{const r=auditEmp(x,'2027-01-01','2027-01-31',schedCfg());return [r.doubles,r.alerts.some(y=>y.msg.startsWith('nenhuma folga dupla'))]});
      return {fer:a.alerts.filter(x=>x.msg.includes('cl. 9ª')).map(x=>x.c+':'+x.tip).join(),jan,dez,nov,dd}}""")
    check("D1 férias iniciando na sexta (08/01): 🔴 cl. 9ª com sugestão de início em 11/01", D["fer"].startswith("red:") and "11/01/2027" in D["fer"], D["fer"])
    check("D2 divulgação (v2.61): salvar não é divulgar — sem registro, 🟡 com o prazo (20/12 e 11/12)", "Divulgação do mês não registrada" in D["jan"] and "20/12/2026" in D["jan"] and "11/12/2026" in D["dez"], D["jan"][:120] + " / " + D["dez"][:120])
    check("D3 após 31/10/2027: alerta de vigência da CCT", "terminou em 31/10/2027" in D["nov"], D["nov"][:120])
    check("D4 folga dupla mensal: alerta 🟡 só para quem não teve nenhuma no mês (rodízio inalterado)", all((d == 0) == m for d, m in D["dd"]), str(D["dd"]))
    pg.evaluate("showTab('conf');$('jMonth').value='2027-01';renderJornada()")
    jt = pg.inner_text('#jornadaResult')
    check("D5 calculadora: referência 42 h, diferença acima/abaixo e 'aprovação não regulariza'", "Acima de 42 h" in jt and "sem débito" in jt and "não regulariza" in jt, jt[:200])
    lei = pg.evaluate("document.getElementById('rules').textContent")
    check("D6 aba Lei resume a CCT 2026/2027 e os alertas sem bloqueio", "CCT 2026/2027" in lei and "não bloqueiam" in lei)

    # ---------- R. Relatório, CSV e preservação ----------
    pg.evaluate("showTab('print');document.querySelector('input[name=prMode][value=range]').checked=true;$('prStart').value=$('periodStart').value;$('prEnd').value=$('rangeEnd').value"); pg.wait_for_timeout(200)
    with pg.expect_download() as dl: pg.click('#csvBtn')
    csv = open(dl.value.path(), encoding="utf-8-sig").read()
    check("R1 CSV exportado normalmente", '"Entrada"' in csv.splitlines()[0] and csv.count("\n") > 100, csv.splitlines()[0][:80])
    pg.evaluate("window.print=()=>{};document.querySelector('input[name=prKind][value=both]').checked=true"); pg.click('#printMonthReport'); pg.wait_for_timeout(200)  # v2.67: escolha do relatório
    rep = pg.inner_text('#printReport')
    check("R2 impressão simplificada da 2.57 preservada (sem horários)", 'Folgas por funcionário' in rep and "18:15" not in rep)
    pg.evaluate("document.body.classList.remove('report-mode')")
    keep = pg.evaluate("""o=>{const s=JSON.parse(localStorage.getItem('mundial_escalas_v2'));return [JSON.stringify(s.employees)===JSON.stringify(o.employees),JSON.stringify(s.configs.Local.schedule)===JSON.stringify(o.configs.Local.schedule),!!s.mundial_escalas_v2]}""", original)
    check("R3 cadastros e horários preservados (nada alterado sozinho)", keep[0] and keep[1], str(keep))
    pg.set_viewport_size({"width": 390, "height": 844}); pg.evaluate("showTab('hours')"); pg.wait_for_timeout(300); pg.evaluate("$('cctBox').open=true")
    sw = pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1")
    check("R4 celular: aba Horários com o calendário da CCT sem rolagem lateral", sw)
    check("R5 sem erros de JS", not errs, "; ".join(errs)[:200])
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.58 aprovadas")
sys.exit(0 if ok == len(results) else 1)
