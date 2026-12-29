"""Testes da v2.66 (dados fictícios): jornada semanal contratual livre (horas e minutos), separação entre jornada contratual,
calculada pela escala e referência da CCT, alertas sem débito e sem bloqueio, e cores Ótica Mundial 60-30-10 com contraste.
Uso: python -X utf8 testes/v266_testes.py
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))
def estado():
    ppl = [("Gerente Um", "Gerente", "1", "balcao", 1), ("Sub Dois", "Sub Gerente", "2", "balcao", 2), ("Bia Teste", "Vendedor", "1", "balcao", 3),
           ("Joao Teste", "Vendedor", "2", "balcao", 4), ("Otto Teste", "Ourives", "", "ourivesaria", None)]
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "team": t, "admission": "2020-01-01",
             "vacations": [], "sector": s, "sectorTeam": st, "in": "", "out": "", "break": "", "sched": "store" if t else "own"} for i, (n, r, t, s, st) in enumerate(ppl)]
    emps[4].update({"in": "08:00", "out": "16:00", "break": 60, "lunchStart": "12:00", "lunchEnd": "13:00"})
    cfg = {"open": [True] * 6 + [False], "minimum": {"Gerente": 0, "Sub Gerente": 0, "Vendedor": 0, "Ourives": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"], "noviceMonths": 6}, "sectors": {"start": "2027-01-04"}}
    return {"employees": emps, "roles": [{"name": x, "group": "individual"} for x in ("Gerente", "Sub Gerente", "Vendedor", "Ourives")],
            "configs": {"Local": cfg}, "weeks": {}, "noOffWeekdays": [False] * 5 + [True, True], "_savedAt": "2026-12-29T12:00:00Z"}
AUD = r"""()=>{const P=c=>{const m=c.match(/[\d.]+/g);return m?m.map(Number):[0,0,0,0]};const L=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
 const bgOf=el=>{for(let x=el;x;x=x.parentElement){const c=P(getComputedStyle(x).backgroundColor);if((c.length>3?c[3]:1)>0.5)return c.slice(0,3)}return [244,241,234]};const out=[];
 for(const el of document.querySelectorAll('body *')){if(!el.offsetParent&&getComputedStyle(el).position!=='fixed')continue;const t=[...el.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim()).map(n=>n.textContent.trim()).join(' ');if(!t)continue;
  const cs=getComputedStyle(el);if(cs.visibility==='hidden'||Number(cs.opacity)<.5)continue;const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;const a=L(P(cs.color)),b=L(bgOf(el)),cr=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  const big=parseFloat(cs.fontSize)>=18.6||(parseFloat(cs.fontSize)>=14&&Number(cs.fontWeight)>=700);if(cr<(big?3:4.5))out.push(cr.toFixed(2)+' «'+t.slice(0,30)+'»')}return out}"""

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    pg.clock.set_system_time("2027-01-12T10:00:00"); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", estado())
    pg.reload(); pg.wait_for_timeout(1500)
    v = pg.evaluate("document.querySelector('meta[name=version]').content")
    check("V1 versão ≥ 2.66 (meta, título e selo)", float(v) >= 2.66 and v in pg.title() and f"versão {v}" in pg.content(), v)
    # jornada contratual livre
    pr = pg.evaluate("['42h00','35h00','35:30','35h30','42','40,5','7h05','abc','35h75',''].map(parseHrs)")
    import math
    check("J1 leitura de horas e minutos (42h00, 35h00, 35:30, 35h30, 42, 40,5, 7h05; inválidos → vazio)",
          pr[:6] == [42, 35, 35.5, 35.5, 42, 40.5] and abs(pr[6] - (7 + 5 / 60)) < 1e-3 and all(x is None or math.isnan(x) for x in pr[7:]), str(pr))
    check("J2 campo livre com 42h00 como padrão para novo cadastro", pg.evaluate("$('empHours').tagName") == "INPUT" and pg.input_value('#empHours') == "42h00")
    pg.click('[data-edit="e4"]'); pg.wait_for_timeout(300)
    check("J3 cadastro existente mostra a jornada gravada sem mudá-la (42h00)", pg.input_value('#empHours') == "42h00" and pg.evaluate("state.employees[4].hours") == 42)
    info = pg.inner_text('#empHrInfo')
    check("J4 três referências separadas: contratual, calculada pela escala e referência da CCT", "Contratual" in info and "Calculada pela escala" in info and "Referência da CCT" in info and "42 h/semana" in info, info.replace("\n", " / "))
    check("J5 35h00 calculadas contra contratual 42h00: aviso informativo, sem débito", "7h00 abaixo da contratual" in info and "sem débito" in info, info.replace("\n", " / "))
    pg.fill('#empHours', '35h00'); pg.wait_for_timeout(200)
    info = pg.inner_text('#empHrInfo')
    check("J6 contratual 35h00 e escala 35h00 → “cumpre a contratual”", "Contratual 35h00" in info and "✓ cumpre a contratual" in info and "abaixo da contratual" not in info, info.replace("\n", " / "))
    pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(900)
    check("J7 salva 35h00 (horários e setor não mudam)", pg.evaluate("(e=>[e.hours,e.in,e.out,e.break,e.sector])(state.employees[4])") == [35, "08:00", "16:00", 60, "ourivesaria"])
    check("J8 quadro mostra a contratual cumprida", "Contratual 35h00" in pg.inner_text('#rosterBody') and "✓ cumpre a contratual" in pg.inner_text('#rosterBody'))
    pg.click('[data-edit="e4"]'); pg.wait_for_timeout(300); pg.fill('#empHours', '45h00'); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(500)
    check("J9 contratual acima de 44h00 é recusada com mensagem clara", "até 44h00" in pg.inner_text('#empNotice') and pg.evaluate("state.employees[4].hours") == 35)
    pg.click('#cancelEmployeeEdit'); pg.wait_for_timeout(200)
    pg.fill('#empName', 'Nova Teste'); pg.select_option('#empRole', 'Vendedor'); pg.select_option('#empTeam', '1'); pg.fill('#empHours', '40h30'); pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(900)
    check("J10 novo cadastro com jornada livre 40h30", pg.evaluate("(state.employees.find(e=>e.name==='Nova Teste')||{}).hours") == 40.5)
    # alertas da semana: contratual x limite legal, sem bloqueio
    al = pg.evaluate("""(()=>{const w='2027-01-11',rows={};for(const e of state.employees)rows[e.id]=['T','T','T','T','T','T','F'];rows.e4=['T','T','T','T','T','F','F'];
       const e4=state.employees[4];e4.hours=42;const r1=evaluateCore(rows,'Local',w);e4.hours=35;const r2=evaluateCore(rows,'Local',w);return [r1.alerts.filter(x=>x.includes('Otto')),r2.alerts.filter(x=>x.includes('Otto'))]})()""")
    check("A1 contratual 42h com horário de 35h: aviso ℹ abaixo da contratual (sem débito); contratual 35h: sem aviso",
          any("abaixo da contratual" in x and "sem débito" in x for x in al[0]) and not any("contratual" in x for x in al[1]), str(al))
    # cores 60-30-10
    cs = pg.evaluate("[getComputedStyle(document.body).backgroundColor,getComputedStyle(document.querySelector('header')).backgroundColor,getComputedStyle(document.querySelector('header')).borderBottomColor,getComputedStyle(document.querySelector('.tabs button.active')).backgroundColor,getComputedStyle(document.querySelector('.tabs button.active')).borderTopColor]")
    check("C1 fundo off-white, cabeçalho azul Mundial com linha dourada, aba ativa azul com contorno azul",
          cs[0] == "rgb(244, 241, 234)" and cs[1] == "rgb(23, 45, 77)" and cs[2] == "rgb(181, 138, 69)" and cs[3] == "rgb(23, 45, 77)" and cs[4] == "rgb(59, 130, 246)", str(cs))
    tot = []
    for tab in ("team", "hours", "month", "scale", "conf", "print", "rules"):
        pg.evaluate(f"showTab('{tab}')"); pg.wait_for_timeout(700); tot += [tab + ": " + x for x in pg.evaluate(AUD)]
    check("C2 contraste de leitura (WCAG AA) em todas as abas", not tot, str(tot[:6]))
    pg.evaluate("state.employees=state.employees.filter(e=>e.name!=='Nova Teste')")  # sem setor: fora da regra por setor (2.62)
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', '11/01/2027'); pg.fill('#rangeEnd', '17/01/2027'); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(4000)
    pg.evaluate("showTab('month')"); pg.wait_for_timeout(1000)
    k = pg.evaluate("(()=>{const g=(s,p='backgroundColor')=>{const e=document.querySelector(s);return e?getComputedStyle(e)[p]:''};return [g('.cal-cell.k-closed'),g('.cal-cell.is-today'),g('.cal-cell.is-today .cal-name:not(.cal-vac)'),g('.cal-cell.is-today .cal-name:not(.cal-vac)','borderLeftColor'),g('.cal-cell.is-today .cal-date')]})()")
    check("C3 calendário: domingo azul Mundial, dia de trabalho off-white, folga azul claro com marca dourada, hoje marcado em azul",
          k == ["rgb(23, 45, 77)", "rgb(244, 241, 234)", "rgb(226, 233, 243)", "rgb(181, 138, 69)", "rgb(23, 45, 77)"], str(k))
    sec = pg.evaluate("[...document.querySelectorAll('.sec-tag')].map(e=>getComputedStyle(e).borderLeftColor)")
    check("C4 setores sem cor própria (etiqueta + ícone)", sec and len(set(sec)) == 1 and sec[0] == "rgb(23, 45, 77)", str(set(sec)))
    pg.emulate_media(media="print"); pg.wait_for_timeout(200)
    check("C5 impressão não muda (fundo branco)", pg.evaluate("getComputedStyle(document.body).backgroundColor") in ("rgb(255, 255, 255)", "rgba(0, 0, 0, 0)"), pg.evaluate("getComputedStyle(document.body).backgroundColor"))
    pg.emulate_media(media="screen")
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(300)
    act = pg.locator('.tabs button.active').bounding_box()
    check("M1 celular: sem rolagem lateral e aba ativa visível", pg.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0 and act and act["x"] + act["width"] <= 390, str(act))
    pg.evaluate("showTab('team')"); pg.wait_for_timeout(400)
    wn = pg.evaluate("[...document.querySelectorAll('#rosterBody td[data-label]')].map(td=>td.getBoundingClientRect().width)")
    check("M2 celular: quadro de funcionários com conteúdo em largura total (sem texto espremido)", wn and min(wn) > 250, str(wn[:6]))
    check("E1 sem erros de JavaScript", not errs, str(errs[:3]))
    b.close()
ok = sum(1 for _, c in results if c); print(f"\n{ok}/{len(results)} testes passaram")
sys.exit(0 if ok == len(results) else 1)
