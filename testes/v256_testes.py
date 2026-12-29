"""Testes da v2.56 (dados fictícios): um lugar para cada função (impressão/CSV só em Conferir e imprimir, backup num lugar só),
horários só na aba Horários (gerais, especiais e exceções individuais), sábados longos/curtos pela posição no mês,
experiência como critério flexível, impressão enxuta (calendário só com folgas; lista individual compacta) e integridade.
Os horários abaixo são só dados de teste; a aplicação não fixa horário nenhum.
Uso: python -X utf8 testes/v256_testes.py   (sobe o servidor local sozinho)
"""
import os, sys, json, re; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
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

BASE = [dia("08:00", "18:00", "11:00-12:36", "12:36-14:12")] * 5 + [dia("08:00", "17:00", "11:00-12:00", "12:00-13:00"), {}]
CURTA = [{}] * 5 + [dia("09:00", "14:00", "", ""), {}]   # semana de sábado curto: só o sábado muda (sem almoço, 5 h)
NATAL = [dia("09:00", "22:00", "11:00-13:00", "13:00-15:00", "18:00-19:00", "19:00-20:00")] * 5 + [dia("09:00", "17:00", "11:00-12:00", "12:00-13:00"), {}]

def estado():
    ppl = [("Gerente Um", "Gerente", "1", None), ("Sub Dois", "Sub Gerente", "2", None), ("Vend A", "Vendedor", "1", None), ("Vend B", "Vendedor", "2", None),
           ("Vend C", "Vendedor", "1", None), ("Vend D", "Vendedor", "2", None), ("Vend E", "Vendedor", "2", None), ("Vend F", "Vendedor", "1", None),
           ("Vend G", "Vendedor", "1", None), ("Caixa Antiga", "Caixa", "1", None), ("Caixa Nova", "Caixa", "2", "store"), ("Individual Teste", "Vendedor", "2", "own")]
    emps = []
    for i, (n, r, t, s) in enumerate(ppl):
        e = {"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "in": "08:00", "out": "18:00", "break": 96,
             "team": t, "admission": "2020-01-01", "vacations": []}
        if s: e["sched"] = s
        emps.append(e)
    emps[-1].update({"in": "09:00", "out": "18:24", "break": 60, "sat": {"in": "09:00", "out": "13:00", "la": "", "lb": ""}})
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 5, "Caixa": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6},
           "schedule": {"base": BASE, "rot": {"on": True, "alt": CURTA}, "periods": [{"id": "natal", "name": "Natal", "start": "2026-12-14", "end": "2026-12-24", "days": NATAL}]}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Caixa")], "configs": {"Local": cfg},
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
    E = lambda i: f"state.employees.find(e=>e.id==='e{i}')"
    original = pg.evaluate("JSON.parse(localStorage.getItem('mundial_escalas_v2')).employees")

    # ---------- N. Um lugar para cada função ----------
    loc = pg.evaluate("""()=>{const where=sel=>[...document.querySelectorAll(sel)].map(x=>x.closest('main > section')?.id||'fora');
      return {print:where('#printMonthReport,#printRangeReport'),csv:where('#csvBtn'),exp:where('#exportBackup'),imp:where('#importBackupBtn'),file:where('#connectDataFile,#openDataFile'),
        gone:['printBtn','weekLimit','quickBackup','advStorage'].filter(i=>document.getElementById(i)),scaleTxt:document.getElementById('scale').innerText}}""")
    check("N1 imprimir e CSV só em Conferir e imprimir; backup só na área de Backup; duplicados removidos",
          set(loc['print']) == {'print'} and loc['csv'] == ['print'] and loc['exp'] == ['rules'] and loc['imp'] == ['rules'] and set(loc['file']) == {'rules'} and loc['gone'] == [], str({k: v for k, v in loc.items() if k != 'scaleTxt'}))
    check("N2 aba Gerar escala sem botões Imprimir/Exportar e sem o limite semanal repetido (fica na aba Lei)", 'Imprimir' not in loc['scaleTxt'] and 'Exportar' not in loc['scaleTxt'] and pg.locator('#rules #legalLimitSetting').count() == 1)
    gerar(pg, "14/12/2026", "31/01/2027")
    n = pg.inner_text('#periodNotice')
    check("N3 gerar escala normalmente", "semana(s) salvas" in n, n[:120])
    pg.evaluate("showTab('print');document.querySelector('input[name=prMode][value=range]').checked=true;$('prStart').value=$('periodStart').value;$('prEnd').value=$('rangeEnd').value"); pg.wait_for_timeout(200)
    with pg.expect_download() as dl: pg.click('#csvBtn')
    csv = open(dl.value.path(), encoding="utf-8-sig").read()
    check("N4 CSV administrativo exportado em Conferir e imprimir (com horários, como antes)", '"Entrada"' in csv.splitlines()[0] and csv.count("\n") > 200 and '"Trabalha"' in csv, csv.splitlines()[0][:100])
    pg.evaluate("window.print=()=>{};document.querySelector('input[name=prKind][value=both]').checked=true"); pg.click('#printMonthReport'); pg.wait_for_timeout(200)  # v2.67: escolha do relatório
    check("N5 imprimir relatório do mês", 'Folgas por funcionário' in pg.inner_text('#printReport'))
    pg.evaluate("document.body.classList.remove('report-mode')")
    pg.click('.tabs [data-tab="rules"]'); pg.wait_for_timeout(250)  # v2.61: backup em ⚙ Configurações
    vis = pg.evaluate("[...document.querySelectorAll('main > section')].filter(s=>!s.classList.contains('hidden')).map(s=>s.id)")
    check("N6 ⚙ Configurações abre a área de backup e fica destacado", vis == ['rules'] and pg.is_visible('#exportBackup') and pg.locator('.tabs button.active').get_attribute('data-tab') == 'rules', str(vis))
    with pg.expect_download() as dl: pg.click('#exportBackup')
    bk = json.load(open(dl.value.path(), encoding='utf-8'))
    check("N7 baixar backup (JSON completo com escalas)", len(bk['employees']) == 12 and len(bk['weeks']) >= 7, f"{len(bk['weeks'])} semanas")
    pg.evaluate("state.employees[2].name='Alterado'")
    pg.set_input_files('#importBackup', dl.value.path()); pg.wait_for_timeout(800)
    check("N8 restaurar backup devolve os dados", pg.evaluate("state.employees[2].name") == 'Vend A' and pg.evaluate("Object.keys(state.weeks).length") == len(bk['weeks']))
    pg.click('.tabs [data-tab="month"]'); pg.wait_for_timeout(200)
    check("N9 destaque azul segue a aba aberta (Calendário) e sai do Backup", pg.locator('.tabs button.active').get_attribute('data-tab') == 'month' and pg.locator('#escSub [data-tab="month"].active').count() == 1)

    # ---------- H. Horários centralizados ----------
    pg.click('.tabs [data-tab="team"]'); pg.wait_for_timeout(200)
    check("H1 cadastro sem campos de entrada, saída, almoço, jantar e sábado", pg.locator('#employeeForm').locator('#empIn,#empOut,#empLunchA,#empLunchB,#empSatIn,#empSat2In,#empUseStore').count() == 0)
    h = pg.evaluate("""()=>{const w=(i,d)=>{const e=state.employees.find(x=>x.id===i),r=empDay(e,d);return [r.work,r.src]};
      return {ger:w('e2','2027-01-11'),eq2:w('e3','2027-01-11'),ind:w('e11','2027-01-11'),antiga:w('e9','2027-01-11'),natal:w('e2','2026-12-15'),indNatal:w('e11','2026-12-15')}}""")
    check("H2 horário geral (Equipe 1) = 8h24", h['ger'][0] == 504 and 'Equipe 1' in h['ger'][1], str(h['ger']))
    check("H3 Equipes 1 e 2 com intervalos próprios = 8h24 cada", h['eq2'][0] == 504 and 'Equipe 2' in h['eq2'][1], str(h['eq2']))
    check("H4 jornada diferenciada existente preservada (09–18h24 − 1h)", h['ind'][0] == 504 and 'individual' in h['ind'][1].lower() and h['indNatal'][0] == 504, str(h['ind']))
    check("H5 cadastro antigo (Caixa sem a opção) continua no horário individual", 'individual' in h['antiga'][1].lower(), str(h['antiga']))
    check("H6 horário especial (Natal 09–22, 2h + 1h) = 10h", h['natal'][0] == 600 and 'Natal' in h['natal'][1], str(h['natal']))
    pg.click('.tabs [data-tab="hours"]'); pg.wait_for_timeout(300)
    lst = pg.inner_text('#excList')
    check("H7 aba Horários em três seções e exceções listadas (individual e cadastro antigo)", all(x in pg.inner_text('#hours') for x in ('1. Horários gerais', '2. Horários especiais', '3. Exceções individuais')) and 'Individual Teste' in lst and 'Caixa Antiga' in lst and 'Vend A' not in lst, lst[:160])
    pg.select_option('#excNew', 'e5'); pg.click('#excNewBtn'); pg.wait_for_timeout(200)
    pre = [pg.input_value(x) for x in ('#empIn', '#empOut', '#empLunchA', '#empLunchB')]
    check("H8 criar exceção parte dos horários gerais da equipe (sem inventar)", pre == ['08:00', '18:00', '12:36', '14:12'], str(pre))
    pg.fill('#empOut', '17:00'); pg.fill('#empLunchA', '00:00'); pg.fill('#empLunchB', '00:00'); pg.wait_for_timeout(150)
    hint = pg.inner_text('#empLunchHint')
    pg.fill('#empLunchA', '12:00'); pg.fill('#empLunchB', '13:00'); pg.click('#excSave'); pg.wait_for_timeout(700)
    e5 = pg.evaluate(f"(()=>{{const e={E('5')};return {{s:e.sched,i:e.in,o:e.out,b:e.break,w:empDay(e,'2027-01-12').work,t:dayTimes(e,'2027-01-12').work}}}})()")
    check("H9 almoço zerado aceito como 'sem almoço'; exceção salva (08–17 − 1h = 8h) e usada no cálculo e na tabela", 'Sem almoço' in hint and e5['s'] == 'own' and e5['w'] == 480 and e5['t'] == 480, str(e5))
    gen = pg.evaluate("(()=>{const w=state.weeks['Local|2027-01-11'];return w?evaluate(w.rows,'Local','2027-01-11').issues.filter(x=>x.includes('Vend D')):['sem semana']})()")
    check("H10 geração/validação usa a mesma fonte (sem erro de horário para a exceção)", not any('horário' in x for x in gen), str(gen[:2]))
    pg.reload(); pg.wait_for_timeout(700); pg.click('.tabs [data-tab="hours"]'); pg.wait_for_timeout(300)
    check("H11 persistência após fechar e reabrir", pg.evaluate(f"{E('5')}.sched") == 'own' and 'Vend D' in pg.inner_text('#excList'))
    pg.click('[data-exc-store="e5"]'); pg.wait_for_timeout(700)
    e5b = pg.evaluate(f"(()=>{{const e={E('5')};return [e.sched,e.in,e.out,empDay(e,'2027-01-12').work]}})()")
    check("H12 voltar aos horários gerais: usa a equipe e guarda o horário individual antigo", e5b == ['store', '08:00', '17:00', 504], str(e5b))
    pg.click('.tabs [data-tab="team"]'); pg.click('[data-edit="e11"]'); pg.wait_for_timeout(150); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(600)
    pg.click('[data-edit="e2"]'); pg.wait_for_timeout(150); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(600)
    keep = pg.evaluate("JSON.parse(localStorage.getItem('mundial_escalas_v2')).employees")
    same = lambda a, b, ks: all((a.get(k) or None) == (b.get(k) or None) or (k == 'sched' and not b.get(k) and a.get(k) == 'store') for k in ks)  # v2.64+: almoço vazio ('') = sem almoço; cadastro antigo que já seguia os horários gerais passa a gravar sched='store' (mesma conta)
    ks = ('in', 'out', 'break', 'sat', 'satShort', 'sched', 'team', 'hours', 'lunchStart', 'lunchEnd')
    check("H13 editar e salvar no cadastro não mexe nos horários gravados (individual e geral)", same(keep[11], original[11], ks) and same(keep[2], original[2], ks), str([(k, original[i].get(k), keep[i].get(k)) for i in (11, 2) for k in ks if (original[i].get(k) or None) != (keep[i].get(k) or None)]))
    pg.fill('#empName', 'Pessoa Nova'); pg.select_option('#empRole', 'Vendedor'); pg.fill('#empHours', '42h00'); pg.select_option('#empTeam', '2'); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(700)
    nv = pg.evaluate("(()=>{const e=state.employees.find(x=>x.name==='Pessoa Nova');return [e.sched,e.in,workMinutes(e),empDay(e,'2027-01-12').work,employeeCompliance(e,weekPhase('2027-01-11')).block.length]})()")
    check("H14 pessoa nova da equipe: sem horário individual, segue os horários gerais em todos os cálculos", nv == ['store', '', 504, 504, 0], str(nv))
    pid = pg.evaluate("state.employees.find(x=>x.name==='Pessoa Nova').id"); pg.click(f'[data-remove="{pid}"]'); pg.wait_for_timeout(800)
    rv = pg.evaluate("Object.values(state.weeks).filter(w=>w.needsRegeneration).length")
    check("H15 excluir a pessoa nova pelo cadastro mantém as escalas válidas", rv == 0 and pg.evaluate("state.employees.length") == 12, str(rv))

    # ---------- S. Sábados longos e curtos ----------
    s = pg.evaluate("""()=>{const t=d=>weekType(d);return {dez:['2026-12-05','2026-12-12','2026-12-19','2026-12-26'].map(t),jan:['2027-01-02','2027-01-09','2027-01-16','2027-01-23','2027-01-30'].map(t),virada:t('2026-12-28')}}""")
    check("S1 mês com 4 sábados: longo, longo, curto, curto", s['dez'] == ['L', 'L', 'C', 'C'], str(s['dez']))
    check("S2 mês com 5 sábados: longo, longo, curto, curto, curto", s['jan'] == ['L', 'L', 'C', 'C', 'C'], str(s['jan']))
    check("S3 semana que atravessa a virada (28/12–02/01) segue o seu sábado (1º de janeiro = longo)", s['virada'] == 'L')
    hol = pg.evaluate("""()=>{const r={};for(const d of ['2027-01-02','2027-01-09']){state.localHolidays={[d]:'Feriado teste'};r[d]=[holidayClosed(d),weekType('2027-01-02'),weekType('2027-01-09'),weekType('2027-01-16')]}state.localHolidays={};return r}""")
    check("S4 1º sábado feriado com loja fechada: continua na posição; o 3º segue curto", hol['2027-01-02'] == [True, 'L', 'L', 'C'], str(hol['2027-01-02']))
    check("S5 2º sábado feriado com loja fechada: o longo não passa para o 3º", hol['2027-01-09'] == [True, 'L', 'L', 'C'], str(hol['2027-01-09']))
    sat = pg.evaluate("""()=>{const c=(d,t)=>calcDay(schedFor(d),t).work;return {L1:c('2027-01-09','1'),L2:c('2027-01-09','2'),C1:c('2027-01-16','1'),C2:c('2027-01-16','2'),segC:c('2027-01-11','1')}}""")
    check("S6 sábado longo 08–17 (Equipes 1 e 2: 8h) e curto 09–14 sem almoço (5h); dias da semana iguais", sat == {'L1': 480, 'L2': 480, 'C1': 300, 'C2': 300, 'segC': 504}, str(sat))
    tot = pg.evaluate(f"""()=>{{const e={E('2')},a=auditEmp(e,'2027-01-01','2027-01-31',schedCfg()),day=d=>codeOn(e,d)==='T'?empDay(e,d).work:0;let s=0;for(let d='2027-01-01';d<='2027-01-31';d=move(d,1))s+=day(d);
      const wk=a.weeks.map(w=>{{let t=0;for(let i=0;i<7;i++)t+=day(move(w.week,i));return [w.sum,t]}});return {{tot:a.total,soma:s,wk,dias:a.tDays}}}}""")
    check("S7 totais diários, semanais e mensais batem (janeiro com 5 sábados; semana = soma dos 7 dias)", tot['tot'] == tot['soma'] > 0 and len(tot['wk']) >= 5 and all(x == y for x, y in tot['wk']), str(tot))

    # ---------- E. Experiência ----------
    opts = pg.eval_on_selector_all('#empLevel option', 'o=>o.map(x=>x.textContent)')
    check("E1 classificação facultativa: Experiente, Intermediário, Em desenvolvimento", all(any(k in o for o in opts) for k in ('Experiente', 'Intermediário', 'Em desenvolvimento')), str(opts))
    g0 = pg.evaluate("rotGroups()")
    raw = pg.evaluate("(()=>{const emps=state.employees.filter(e=>e.store===STORE),L=rotDaysCfg().length,def=rotDefaultOrder(emps);let G=Array.from({length:L},()=>[]);def.forEach((e,i)=>G[i%L].push(String(e.id)));return splitGer(G)})()")
    check("E2 sem classificação: grupos padrão idênticos aos da 2.55", g0 == raw, str(g0))
    lv = pg.evaluate("""()=>{const L={e2:'S',e4:'S',e7:'S',e3:'J',e5:'T'};state.employees.forEach(e=>{if(L[e.id])e.level=L[e.id]});const G=rotGroups(),lvOf=id=>state.employees.find(e=>String(e.id)===id).level||'';
      return {G,S:G.map(g=>g.filter(id=>lvOf(id)==='S').length),ger:G.map(g=>g.filter(id=>['e0','e1'].includes(id)).length),sizes:G.map(g=>g.length)}}""")
    check("E3 com classificação: no máximo 1 experiente por grupo de folga (quando possível)", max(lv['S']) <= 1, str(lv['G']))
    check("E4 Gerente e Sub continuam em grupos diferentes; tamanhos dos grupos mantidos", max(lv['ger']) <= 1 and sorted(lv['sizes']) == sorted(len(g) for g in raw), str(lv))
    teams_before = pg.evaluate("state.employees.map(e=>e.team).join(',')")
    pg.evaluate("state.employees.forEach(e=>{if(['e2','e4','e7','e8'].includes(e.id))e.level='S'});renderTeamsPanel()")
    sug = pg.inner_text('#teamsBoard') if pg.locator('#teamsBoard').count() else ''
    check("E5 desequilíbrio entre Equipe 1 e 2: só sugere, não troca ninguém", 'considere trocar' in sug and pg.evaluate("state.employees.map(e=>e.team).join(',')") == teams_before, sug[sug.find('💡'):][:140])
    many = pg.evaluate("""()=>{state.employees.forEach(e=>{if(!['e0','e1'].includes(e.id))e.level='S'});const G=rotGroups();return {n:G.flat().length,w:G.map(g=>groupWarns(g).map(x=>x[0]))}}""")
    check("E6 equilíbrio perfeito impossível (todos experientes): grupos montados, só alerta amarelo", many['n'] == 12 and all(c != 'red' for w in many['w'] for c in w), str(many['w']))
    pg.evaluate("state.employees.forEach(e=>{delete e.level})")
    gs = pg.evaluate("Object.values(state.weeks).flatMap(w=>[0,1,2,3,4,5].filter(d=>w.rows.e0?.[d]==='F'&&w.rows.e1?.[d]==='F').map(d=>w.week+':'+d))")
    cov = pg.evaluate("Object.values(state.weeks).filter(w=>w.week>='2026-12-28').map(w=>evaluate(w.rows,'Local',w.week).issues.length)")
    check("E7 escalas geradas: Gerente e Sub nunca juntos; cobertura e regras sem pendências", gs == [] and all(x == 0 for x in cov), str((gs, cov)))

    # ---------- P. Impressão ----------
    pg.evaluate("config().printTitle='Loja Teste'")
    rep = pg.evaluate("reportData('2026-12-14','2026-12-31')")
    cal = rep[:rep.find('Folgas por funcionário')]
    check("P1 calendário coletivo: estabelecimento, período, nomes e feriado discreto", 'Loja Teste' in cal and 'Período: 14/12/2026 a 31/12/2026' in cal and 'report-names' in cal and '⚑ Natal' in cal)
    check("P2 calendário sem horários, intervalos, totais, presentes ou dados técnicos", not re.search(r'\d{2}:\d{2}', cal) and 'presentes' not in cal and 'jantar' not in cal.lower() and 'Fonte:' not in cal and not re.search(r'\d+h\d{2}', cal))
    lst = rep[rep.find('Folgas por funcionário'):]
    check("P3 lista individual compacta: sem cargo, horas, dias trabalhados, integridade ou férias", lst.count('report-item') == 12 and not any(x in lst for x in ('Cargo', 'Horas', 'trabalhados', 'Integridade', 'Férias', 'Vendedor')), str(lst.count('report-item')))
    exp = pg.evaluate("""()=>{const e=state.employees.find(x=>x.id==='e3'),o=[],p=[],st=d=>getDaySchedule(d).saved?dayRows(d)?.rows?.[e.id]?.[(dateAt(d).getDay()+6)%7]:null,f=d=>DAYS[(dateAt(d).getDay()+6)%7].slice(0,3).toLowerCase()+' '+brDate(d).slice(0,5);
      for(let d='2026-12-14';d<='2026-12-31';d=move(d,1)){if(st(d)!=='F')continue;if(getDaySchedule(d).opened)o.push(f(d));const n=move(d,1);if(n<='2026-12-31'&&st(n)==='F')p.push(f(d)+' + '+f(n))}return {o,p}}""")
    item = re.search(r'<b>Vend B</b>(.*?)</div></div>', lst)
    txt = re.sub('<[^>]+>', ' ', item.group(1)) if item else ''
    check("P4 datas das folgas corretas (dias de loja fechada e feriados fora da lista)", item and all(d in txt for d in exp['o']) and 'dom 20/12' not in txt.split('Consecutivas')[0] and 'sex 25/12' not in txt.split('Consecutivas')[0], txt[:160])
    check("P5 folgas consecutivas identificadas (ex.: domingo + segunda)", (not exp['p'] and 'Consecutivas' not in txt) or all(x in txt for x in exp['p']), str(exp['p'])[:120])
    rep2 = pg.evaluate("reportData('2026-12-21','2026-12-27')")
    l2 = rep2[rep2.find('Folgas por funcionário'):]
    outside = [d for d in re.findall(r'\d{2}/12', re.sub('<[^>]+>', ' ', l2)) if not 21 <= int(d[:2]) <= 27]
    check("P6 período selecionado respeitado (só 21 a 27/12)", outside == [], str(outside[:5]))
    pg.evaluate("state.employees.push({...state.employees[3],id:'x1',name:'Ana Paula Rodrigues'},{...state.employees[3],id:'x2',name:'Ana Paula Godoi'})")
    nm = pg.evaluate("(()=>{const m=printNames(state.employees);return [m.get('x1'),m.get('x2')]})()")
    check("P7 nome e sobrenome na impressão (Ana Rodrigues / Ana Godoi)", nm == ['Ana Rodrigues', 'Ana Godoi'], str(nm))
    pg.evaluate("state.employees=state.employees.filter(e=>!['x1','x2'].includes(e.id))")
    pg.evaluate("(()=>{$('printReport').innerHTML=reportData('2026-12-01','2027-01-31');document.body.classList.add('report-mode')})()")
    pg.emulate_media(media="print"); pg.wait_for_timeout(200)
    bi = pg.evaluate("getComputedStyle(document.querySelector('.report-item')).breakInside")
    check("P8 nenhum funcionário dividido entre páginas (break-inside: avoid)", bi in ('avoid', 'avoid-page'), bi)
    pdf_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'capturas', 'v256_impressao_A4.pdf')
    os.makedirs(os.path.dirname(pdf_path), exist_ok=True)
    try:
        pdf = pg.pdf(path=pdf_path, format='A4', print_background=True); pages = pdf.count(b'/Type /Page') - pdf.count(b'/Type /Pages')
        check("P9 A4: 2 meses + 1 página de lista (sem páginas em branco)", pages == 3, f"{pages} páginas • {pdf_path}")
    except Exception as ex:
        check("P9 A4 (PDF só no Chromium)", True, f"pulado: {str(ex)[:60]}")
    pg.emulate_media(media="screen"); pg.evaluate("document.body.classList.remove('report-mode')")

    # ---------- I. Integridade ----------
    keys = pg.evaluate("[!!localStorage.getItem('mundial_escalas_v2'),document.documentElement.outerHTML.includes('escala_rotativa_dados_local_2_8')]")
    check("I1 chaves de armazenamento preservadas", keys == [True, True])
    now = pg.evaluate("JSON.parse(localStorage.getItem('mundial_escalas_v2')).employees")
    check("I2 cadastros preservados (12 pessoas, mesmos ids e nomes)", [(e['id'], e['name']) for e in now] == [(e['id'], e['name']) for e in original])
    vv = pg.evaluate("(()=>{const v=document.querySelector('meta[name=version]').content;return [v>='2.56',document.title.endsWith('Versão '+v),document.querySelector('header').innerText.includes('versão '+v)]})()")
    check("I3 versão igual no selo, título e meta (2.56 ou posterior)", vv == [True, True, True], str(vv))
    pg.set_viewport_size({"width": 390, "height": 844}); pg.click('.tabs [data-tab="hours"]'); pg.wait_for_timeout(300)
    check("I4 celular: aba Horários (com exceções) sem rolagem lateral", not pg.evaluate("document.documentElement.scrollWidth>innerWidth"))
    pg.click('.tabs [data-tab="month"]'); pg.wait_for_timeout(300)
    check("I5 celular: Conferir e imprimir sem rolagem lateral", not pg.evaluate("document.documentElement.scrollWidth>innerWidth"))
    check("I6 sem erros de JS", not errs, "; ".join(errs[:2]))
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.56 aprovadas")
sys.exit(0 if ok == len(results) else 1)
