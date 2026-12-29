"""Testes da v2.67 (dados fictícios): tela Imprimir e exportar (mês completo × período personalizado, campos alinhados),
escolha do relatório (calendário, lista ou ambos) com um só botão Imprimir, A4 sem página em branco, e nome de exibição
(calendário) × nome completo (cadastro, lista individual e CSV), sem mexer em folgas, setores, horários ou histórico.
Uso: python -X utf8 testes/v267_testes.py
"""
import os, re, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))
def estado():
    ppl = [("Ana Paula Rodrigues", "Gerente", "1", "balcao", 1), ("Ana Lopes", "Sub Gerente", "2", "balcao", 2),
           ("José Carlos Souza", "Vendedor", "1", "balcao", 3), ("Joao Silva", "Vendedor", "2", "balcao", 4), ("Joao Pereira", "Ourives", "", "ourivesaria", None)]
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "team": t, "admission": "2020-01-01",
             "vacations": [], "sector": s, "sectorTeam": st, "in": "", "out": "", "break": "", "sched": "store" if t else "own"} for i, (n, r, t, s, st) in enumerate(ppl)]
    emps[4].update({"in": "08:00", "out": "16:00", "break": 60, "lunchStart": "12:00", "lunchEnd": "13:00"})
    emps[2]["nick"] = "Zeca"
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 0, "Ourives": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6}, "sectors": {"start": "2027-01-04"}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Ourives")],
            "configs": {"Local": cfg}, "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "_savedAt": "2026-12-29T12:00:00Z"}
AUD = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "v266_testes.py"), encoding="utf-8").read().split('AUD = r"""', 1)[1].split('"""', 1)[0]
REP = "()=>{const d=$('printReport');return {cal:d.querySelectorAll('.report-month-grid').length,list:d.querySelectorAll('.report-list').length,html:d.innerHTML}}"

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    pg.clock.set_system_time("2027-01-12T10:00:00"); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", estado())
    pg.reload(); pg.wait_for_timeout(1500)
    v = pg.evaluate("document.querySelector('meta[name=version]').content")
    check("V1 versão ≥ 2.67 (meta, título e selo)", float(v) >= 2.67 and v in pg.title() and f"versão {v}" in pg.content(), v)
    # nomes
    dn = pg.evaluate("displayNames(state.employees)")
    check("N1 nome de exibição: primeiro nome; repetido → nome + sobrenome; apelido definido é respeitado",
          dn == {"e0": "Ana Rodrigues", "e1": "Ana Lopes", "e2": "Zeca", "e3": "Joao Silva", "e4": "Joao Pereira"}, str(dn))
    dn2 = pg.evaluate("""()=>{const L=n=>n.map((x,i)=>({id:'x'+i,name:x[0],nick:x[1]||'',store:'Outra'}));return [displayNames(L([['Ana Rodrigues'],['Ana Paula Rodrigues']])),displayNames(L([['Maria Souza'],['Bia Lima','Maria']])),displayNames(L([['Carla Dias'],['Pedro Reis']]))]}""")
    check("N2 desempate: sobrenome igual → nome completo; apelido igual ao primeiro nome de outra → outra ganha o sobrenome; sem repetição → só o primeiro nome",
          [{k: v for k, v in d.items() if k.startswith('x')} for d in dn2] == [{"x0": "Ana Rodrigues", "x1": "Ana Paula Rodrigues"}, {"x0": "Maria Souza", "x1": "Maria"}, {"x0": "Carla", "x1": "Pedro"}], str(dn2))
    # gera janeiro
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '04/01/2027'); pg.fill('#rangeEnd', '31/01/2027'); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(4000)
    nweeks = pg.evaluate("Object.keys(state.weeks).length")
    check("G1 janeiro gerado (dados de teste)", nweeks >= 4, str(nweeks))
    pg.evaluate("showTab('month')"); pg.wait_for_timeout(800)
    chips = pg.evaluate("[...document.querySelectorAll('#monthDays .cal-name,.cal-names .cal-name')].map(c=>[c.textContent,c.title.split(' • ')[0]])")
    texts = {c[0] for c in chips}
    check("N3 calendário na tela mostra o nome de exibição (nome completo no balão de ajuda)",
          texts and texts <= {"Ana Rodrigues", "Ana Lopes", "Zeca", "Joao Silva", "Joao Pereira"} and any(c[0] == "Zeca" and c[1] == "José Carlos Souza" for c in chips), str(sorted(texts)))
    # tela de impressão
    pg.evaluate("showTab('print')"); pg.wait_for_timeout(300)
    vis = lambda sel: pg.is_visible(sel)
    check("P1 padrão: Mês completo, só o campo Mês visível; relatório padrão = Calendário de folgas",
          pg.evaluate("document.querySelector('input[name=prMode]:checked').value") == "month" and vis('#prMonth') and not vis('#prStart') and not vis('#prEnd')
          and pg.evaluate("document.querySelector('input[name=prKind]:checked').value") == "cal")
    pg.click('#prModeBox label:has(input[value=range])'); pg.wait_for_timeout(150)
    a, c = pg.locator('#prStart').bounding_box(), pg.locator('#prEnd').bounding_box()
    la, lc = pg.locator('label[for=prStart]').bounding_box(), pg.locator('label[for=prEnd]').bounding_box()
    check("P2 Período personalizado: só De e Até visíveis, mesma altura, mesma largura e títulos alinhados",
          vis('#prStart') and vis('#prEnd') and not vis('#prMonth') and abs(a['y'] - c['y']) < 1 and abs(a['height'] - c['height']) < 1 and abs(a['width'] - c['width']) < 2 and abs(la['y'] - lc['y']) < 1,
          f"{a} {c}")
    check("P3 Estabelecimento e Setor preservados; um só botão Imprimir e o Exportar CSV",
          vis('#printTitle') and vis('#prSector') and pg.evaluate("document.querySelectorAll('#printMonthReport').length===1&&!!$('csvBtn')&&$('print').querySelectorAll('button').length===2"))
    pg.click('#prModeBox label:has(input[value=month])'); pg.wait_for_timeout(100)
    check("P4 voltar para Mês completo esconde De e Até", vis('#prMonth') and not vis('#prStart'))
    pg.fill('#prMonth', '2027-01'); pg.fill('#printTitle', 'Loja Teste'); pg.evaluate("window.print=()=>{}")
    out = {}
    for k in ("cal", "list", "both"):
        pg.click(f'#prKindBox label:has(input[value={k}])'); pg.click('#printMonthReport'); pg.wait_for_timeout(300); out[k] = pg.evaluate(REP)
        pg.evaluate("document.body.classList.remove('report-mode')")
    check("R1 três modalidades no mesmo botão: calendário / lista / ambos",
          (out['cal']['cal'], out['cal']['list'], out['list']['cal'], out['list']['list'], out['both']['cal'], out['both']['list']) == (1, 0, 0, 1, 1, 1),
          str({k: (x['cal'], x['list']) for k, x in out.items()}))
    cal_html, list_html = out['cal']['html'], out['list']['html']
    check("R2 calendário impresso usa o nome de exibição", "Zeca" in cal_html and "Ana Rodrigues" in cal_html and "José Carlos Souza" not in cal_html and "Ana Paula Rodrigues" not in cal_html)
    vt = pg.evaluate("""()=>{const d=document.createElement('div');d.innerHTML=reportData('2027-01-01','2027-01-31','','cal');const c=[...d.querySelectorAll('.report-names')];
      return {n:c.length,comma:c.filter(x=>/,/.test(x.textContent)).length,palm:c.filter(x=>x.querySelector('.report-off-lbl')?.textContent.includes('🌴')).length,each:c.every(x=>x.querySelectorAll('.report-nm').length>=1),
       dom:d.innerHTML.includes('DSR (domingo)'),hol:d.innerHTML.includes('report-hol')}}""")
    check("R7 calendário impresso como na tela: 🌴 e um nome por linha (sem vírgulas); domingos e feriados identificados",
          vt['n'] > 0 and vt['comma'] == 0 and vt['palm'] == vt['n'] and vt['each'] and vt['dom'] and vt['hol'], str(vt))
    check("R3 lista individual usa o nome completo", "José Carlos Souza" in list_html and "Ana Paula Rodrigues" in list_html and ">Zeca<" not in list_html)
    check("R4 cabeçalho com o estabelecimento e o período do mês completo", "Loja Teste" in cal_html and "01/01/2027 a 31/01/2027" in cal_html)
    pg.select_option('#prSector', 'ourivesaria'); pg.click('#prKindBox label:has(input[value=both])'); pg.click('#printMonthReport'); pg.wait_for_timeout(300)
    so = pg.evaluate(REP); pg.evaluate("document.body.classList.remove('report-mode')")
    check("R5 filtro por setor respeitado (só a Ourivesaria)", "Joao Pereira" in so['html'] and "Ana Lopes" not in so['html'] and "José Carlos Souza" not in so['html'] and "Ourivesaria" in so['html'])
    pg.select_option('#prSector', ''); pg.click('#prModeBox label:has(input[value=range])'); pg.fill('#prStart', '11/01/2027'); pg.fill('#prEnd', '17/01/2027')
    pg.click('#prKindBox label:has(input[value=list])'); pg.click('#printMonthReport'); pg.wait_for_timeout(300)
    rg = pg.evaluate(REP); pg.evaluate("document.body.classList.remove('report-mode')")
    check("R6 período personalizado respeitado na impressão", "11/01/2027 a 17/01/2027" in rg['html'] and rg['cal'] == 0 and rg['list'] == 1)
    pg.evaluate("window._csv=null;window.download=(n,c)=>{window._csv=[n,c]}"); pg.click('#csvBtn'); pg.wait_for_timeout(300)
    csv = pg.evaluate("window._csv")
    check("C1 CSV preservado, no período escolhido e com o nome completo", csv and "2027-01-11-a-2027-01-17" in csv[0] and "José Carlos Souza" in csv[1] and '"Zeca"' not in csv[1] and "17/01/2027" in csv[1] and "18/01/2027" not in csv[1])
    # A4: páginas
    def pages(kind, s='2027-01-01', e='2027-01-31'):
        pg.evaluate(f"(()=>{{$('printReport').innerHTML=reportData('{s}','{e}','','{kind}');document.body.classList.add('report-mode')}})()")
        pdf = pg.pdf(prefer_css_page_size=True, print_background=True); pg.evaluate("document.body.classList.remove('report-mode')")
        return len(re.findall(rb"/Type\s*/Page[^s]", pdf))
    pc = {k: pages(k) for k in ("cal", "list", "both")}
    check("A1 A4 sem página em branco: calendário 1 página, lista 1, ambos 2", pc == {"cal": 1, "list": 1, "both": 2}, str(pc))
    p2 = pages("cal", '2027-01-01', '2027-02-28')
    check("A2 dois meses = duas páginas de calendário (sem folha extra no fim)", p2 == 2, str(p2))
    # cadastro: nome de exibição não mexe em nada além da apresentação
    # tudo menos o próprio campo do nome de exibição (que também vai na foto da equipe de cada semana)
    snap = "JSON.stringify({w:state.weeks,e:state.employees},(k,v)=>k==='nick'?undefined:v)"
    pg.evaluate("showTab('team')"); pg.click('[data-edit="e0"]'); pg.wait_for_timeout(300); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(900)  # salvar sem mudar nada (normalização da 2.66)
    before = pg.evaluate(snap); n0 = pg.evaluate("state.employees.length")
    pg.click('[data-edit="e0"]'); pg.wait_for_timeout(300)
    hint0 = pg.inner_text('#empNickHint')
    check("K1 cadastro: nome completo como identificação e sugestão automática do nome de exibição",
          pg.input_value('#empName') == "Ana Paula Rodrigues" and pg.input_value('#empNick') == "" and "Ana Rodrigues" in hint0 and "sugestão" in hint0, hint0)
    pg.fill('#empNick', 'Aninha'); pg.wait_for_timeout(100)
    check("K2 dica atualiza ao digitar", "Aninha" in pg.inner_text('#empNickHint'))
    pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(900)
    after = pg.evaluate(snap)
    check("K3 salvar o nome de exibição não muda folgas, setores, duplas, horários, histórico nem cria cadastro",
          before == after and pg.evaluate("state.employees.length") == n0 and pg.evaluate("state.employees[0].nick") == "Aninha" and pg.evaluate("state.employees[0].id") == "e0")
    check("K4 quadro de funcionários segue com o nome completo", "Ana Paula Rodrigues" in pg.inner_text('#rosterBody'))
    pg.reload(); pg.wait_for_timeout(1800)
    check("K5 após atualizar a página: dados e nome de exibição mantidos, sem nova importação",
          pg.evaluate("state.employees[0].nick") == "Aninha" and pg.evaluate(snap) == before)
    pg.evaluate("showTab('month')"); pg.wait_for_timeout(800)
    t2 = pg.evaluate("[...document.querySelectorAll('.cal-name')].map(c=>c.textContent)")
    check("K6 calendário na tela passa a mostrar o nome de exibição definido", "Aninha" in t2 and "Ana Rodrigues" not in t2)
    pg.evaluate("showTab('team')"); pg.click('[data-edit="e0"]'); pg.wait_for_timeout(300); pg.fill('#empNick', ''); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(900)
    check("K7 apagar o nome de exibição volta à sugestão automática", pg.evaluate("'nick' in state.employees[0]") is False and pg.evaluate("displayNames(state.employees).e0") == "Ana Rodrigues")
    # backup antigo (sem o campo) continua compatível: já coberto pelo estado inicial sem 'nick' nas demais pessoas
    check("K8 cadastros sem nome de exibição (backups anteriores) funcionam sem conversão", pg.evaluate("state.employees.filter(e=>!('nick' in e)).length") >= 4)
    pg.evaluate("showTab('print')"); pg.wait_for_timeout(300)
    aud = pg.evaluate(AUD)
    check("L1 contraste da tela Imprimir e exportar (60-30-10)", not aud, "; ".join(aud[:5]))
    m = b.new_page(viewport={"width": 390, "height": 844}); m.on("pageerror", lambda e: errs.append(str(e)))
    m.clock.set_system_time("2027-01-12T10:00:00"); m.goto(URL); m.wait_for_timeout(1500); m.evaluate("showTab('print')"); m.wait_for_timeout(300)
    m.click('#prModeBox label:has(input[value=range])'); m.wait_for_timeout(150)
    mw = m.evaluate("document.documentElement.scrollWidth-innerWidth"); bs = [m.locator(x).bounding_box() for x in ('#prStart', '#prEnd', '#prSector')]
    m.screenshot(path=os.path.join(os.environ.get("PRINTS267", os.path.dirname(os.path.abspath(__file__))), "_v267_cel_print.png")) if os.environ.get("PRINTS267") else None
    check("M1 celular: sem rolagem lateral, campos com altura confortável (≥ 44 px)", mw <= 0 and all(x['height'] >= 43 for x in bs), f"{mw} {[x['height'] for x in bs]}")
    if os.environ.get("PRINTS267"):
        pg.evaluate("scrollTo(0,0)"); pg.click('#prModeBox label:has(input[value=month])'); pg.screenshot(path=os.path.join(os.environ["PRINTS267"], "_v267_pc_print.png"), full_page=False)
    check("E1 sem erros de JavaScript", not errs, "; ".join(errs[:3]))
    b.close()
ok = sum(1 for _, c in results if c); print(f"\n{ok}/{len(results)} verificações aprovadas")
sys.exit(0 if ok == len(results) else 1)
