"""Testes da v2.55 (dados fictícios): destaque da aba/etapa acompanha a tela aberta (hover discreto, transição, foco por teclado)
e leitura única dos intervalos (almoço e jantar vazios ou zerados = sem intervalo; um campo só = informação incompleta).
Os horários abaixo são só dados de teste; a aplicação não fixa horário nenhum.
Uso: python -X utf8 testes/v255_testes.py   (sobe o servidor local sozinho)
"""
import os, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

def estado():
    emps = [{"id": "e1", "name": "Ana Teste", "store": "Local", "role": "Vendedor", "hours": 42, "days": 5, "in": "08:00", "out": "18:00", "break": 96,
             "lunchStart": "11:00", "lunchEnd": "12:36", "team": "", "admission": "2020-01-01", "vacations": []}]
    cfg = {"open": [True] * 6 + [False], "minimum": {"Vendedor": 0}, "maxOff": 0, "legalLimit": "auto",
           "teams": {"enabled": True, "roles": ["Vendedor"], "noviceMonths": 6}}
    return {"employees": emps, "roles": [{"name": "Vendedor", "group": "individual"}], "configs": {"Local": cfg}, "weeks": {}, "_savedAt": "2026-12-16T12:00:00Z"}

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p)
    for vw, vh, nome in ((1366, 900, "PC"), (390, 844, "celular")):
        pg = b.new_page(viewport={"width": vw, "height": vh}); pg.on("dialog", lambda d: d.accept())
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL)
        pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", estado())
        pg.reload(); pg.wait_for_timeout(700)
        ok_all, det = True, []
        for tab in ("team", "scale", "month", "hours", "rules", "team"):
            pg.click(f'.tabs [data-tab="{tab}"]'); pg.wait_for_timeout(250)
            st = pg.evaluate("""()=>({act:[...document.querySelectorAll('.tabs button.active')].map(b=>b.dataset.tab),cur:[...document.querySelectorAll('.tabs [aria-current]')].map(b=>b.dataset.tab),
              step:[...document.querySelectorAll('#stepsBar .st-cur')].map(b=>b.dataset.step)})""")
            exp_step = [tab] if tab in ("team", "hours", "scale", "month") else []
            good = st['act'] == [tab] and st['cur'] == [tab] and st['step'] == exp_step
            ok_all &= good; det.append(f"{tab}:{st}" if not good else tab)
        check(f"T1 [{nome}] só a aba aberta fica destacada (menu e barra de etapas) em todas as abas", ok_all, str(det))
        pg.click('.tabs [data-tab="hours"]'); pg.wait_for_timeout(300)
        eq = pg.evaluate("getComputedStyle(document.querySelector('#stepsBar [data-step=\"team\"]')).boxShadow")
        hr = pg.evaluate("getComputedStyle(document.querySelector('#stepsBar [data-step=\"hours\"]')).boxShadow")
        check(f"T2 [{nome}] contorno azul sai da Equipe e vai para Horários", eq == 'none' and '96, 165, 250' in hr, f"equipe={eq[:40]} horários={hr[:40]}")
        if nome == "PC":
            pg.hover('.tabs [data-tab="month"]'); pg.wait_for_timeout(350)
            hv = pg.evaluate("getComputedStyle(document.querySelector('.tabs [data-tab=\"month\"]')).boxShadow")
            check("T3 passar o mouse em outra aba mostra indicação discreta", hv != 'none', hv[:60])
            tr = pg.evaluate("getComputedStyle(document.querySelector('.tabs button')).transitionProperty")
            check("T4 transição suave do destaque", 'box-shadow' in tr and 'background-color' in tr, tr)
            pg.mouse.move(5, 880); pg.focus('.tabs [data-tab="scale"]'); pg.keyboard.press('Shift+Tab'); pg.keyboard.press('Tab'); pg.wait_for_timeout(200)
            fo = pg.evaluate("(()=>{const a=document.activeElement,s=getComputedStyle(a);return [a.dataset.tab,s.outlineStyle,s.outlineWidth]})()")
            check("T5 navegação por teclado: foco visível na aba", fo[0] == 'scale' and fo[1] == 'solid' and fo[2] != '0px', str(fo))
            pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
            check("T6 Enter no teclado abre a aba e move o destaque", pg.evaluate("document.querySelector('.tabs button.active').dataset.tab") == 'scale')
        else:
            check("T7 [celular] abas sem rolagem lateral da página", not pg.evaluate("document.documentElement.scrollWidth>innerWidth"))
        if nome == "celular":
            pg.close(); continue

        # ---------- Intervalos ----------
        I = pg.evaluate("""()=>{const D=(i,o,x={})=>calcDay({in:i,out:o,...x},'1');const f=r=>({w:r.work,e:r.errs.join(';'),warn:r.warns.join(';'),l:r.lunch,d:r.dinner,law:dayChecks(r,504).map(x=>x[1]).filter(m=>m.includes('art. 71')).join(';')});
          return {zero:f(D('09:00','14:00',{l1a:'00:00',l1b:'00:00',d1a:'00:00',d1b:'00:00'})),sem:f(D('09:00','13:00')),q15:f(D('09:00','14:00',{l1a:'11:00',l1b:'11:15'})),
           a833:f(D('08:00','18:03',{l1a:'12:00',l1b:'13:30'})),n10:f(D('09:00','22:00',{l1a:'11:00',l1b:'13:00',d1a:'18:00',d1b:'19:00'})),
           pl:f(D('09:00','18:00',{l1a:'12:00'})),pd:f(D('09:00','18:00',{l1a:'12:00',l1b:'13:00',d1b:'17:00'})),
           fora:f(D('08:00','18:00',{l1a:'19:00',l1b:'20:00'})),sob:f(D('09:00','22:00',{l1a:'12:00',l1b:'14:00',d1a:'13:00',d1b:'15:00'})),
           eq:[calcDay({in:'08:00',out:'18:00',l1a:'11:00',l1b:'12:00',l2a:'12:00',l2b:'14:00'},'1').work,calcDay({in:'08:00',out:'18:00',l1a:'11:00',l1b:'12:00',l2a:'12:00',l2b:'14:00'},'2').work],
           sab:satCalc({in:'09:00',out:'13:00',la:'00:00',lb:'00:00'}),sabp:satCalc({in:'09:00',out:'15:00',la:'12:00',lb:''}),
           ind:[lunchSpan('00:00','00:00','09:00','14:00'),lunchSpan('','','09:00','13:00'),lunchSpan('12:00','','09:00','18:00')]}}""")
        check("I1 09h–14h com almoço e jantar zerados = 5h, sem erro de horário, com alerta legal de intervalo (CLT, art. 71)", I['zero']['w'] == 300 and I['zero']['e'] == '' and I['zero']['warn'] == '' and '15 min' in I['zero']['law'], str(I['zero']))
        check("I2 09h–13h sem almoço e jantar = 4h, sem alertas", I['sem']['w'] == 240 and I['sem']['e'] == '' and I['sem']['law'] == '', str(I['sem']))
        check("I3 09h–14h com 15 min = 5h (lanche pago, CCT cl. 23ª — v2.58)", I['q15']['w'] == 300 and I['q15']['law'] == '', str(I['q15']))
        check("I4 08h–18h03 com 1h30 de almoço, sem jantar = 8h33", I['a833']['w'] == 513 and I['a833']['d'] == 0, str(I['a833']))
        check("I5 09h–22h com 2h de almoço e 1h de jantar = 10h", I['n10']['w'] == 600, str(I['n10']))
        check("I6 almoço ou jantar com um campo só = informação incompleta (aviso, sem desconto, sem erro)", I['pl']['e'] == '' and 'incompleta' in I['pl']['warn'] and I['pl']['w'] == 540 and I['pd']['e'] == '' and 'incompleta' in I['pd']['warn'] and I['pd']['w'] == 480, str([I['pl'], I['pd']]))
        check("I7 intervalo fora do expediente e intervalos sobrepostos = erro", 'fora do expediente' in I['fora']['e'] and 'sobrepõem' in I['sob']['e'], str([I['fora']['e'], I['sob']['e']]))
        check("I8 Equipes 1 e 2 com intervalos diferentes (1h × 2h)", I['eq'] == [540, 480], str(I['eq']))
        check("I9 sábado individual: almoço zerado = sem intervalo; um campo só = informação incompleta", I['sab'] and I['sab']['work'] == 240 and I['sabp']['errs'] and 'incompleta' in I['sabp']['errs'][0], str([I['sab'], I['sabp']]))
        check("I10 cadastro individual: zerado e vazio = 0 min; um campo só = inválido (não salva)", I['ind'][0] == 0 and I['ind'][1] == 0 and I['ind'][2] != I['ind'][2], str(I['ind']))
        # cadastro individual pela tela: 09–14 com almoço zerado
        pg.click('.tabs [data-tab="team"]'); pg.wait_for_timeout(200)
        pg.fill('#empName', 'Meio Periodo'); pg.select_option('#empRole', 'Vendedor'); pg.select_option('#empHours', '42'); pg.select_option('#empTeam', '')
        pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(700)
        # v2.56: a jornada diferenciada fica na aba Horários → Exceções individuais
        mid = pg.evaluate("state.employees.find(e=>e.name==='Meio Periodo').id")
        pg.click('.tabs [data-tab="hours"]'); pg.wait_for_timeout(300); pg.click(f'[data-exc-edit="{mid}"]'); pg.wait_for_timeout(200)
        pg.fill('#empIn', '09:00'); pg.fill('#empOut', '14:00'); pg.fill('#empLunchA', '00:00'); pg.fill('#empLunchB', '00:00'); pg.wait_for_timeout(200)
        hint = pg.inner_text('#empLunchHint')
        pg.click('#excSave'); pg.wait_for_timeout(700)
        mp = pg.evaluate("state.employees.find(e=>e.name==='Meio Periodo')")
        check("I11 cadastro: almoço 00:00–00:00 aceito como 'sem almoço' e salvo com intervalo 0", 'Sem almoço' in hint and mp and mp['break'] == 0 and pg.evaluate("workMinutes(state.employees.find(e=>e.name==='Meio Periodo'))") == 300, hint[:80])
        lw = pg.evaluate("employeeCompliance(state.employees.find(e=>e.name==='Meio Periodo'),weekPhase('2027-01-04')).warn.join(';')")
        check("I12 alerta trabalhista separado: 5h sem intervalo avisa os 15 min (CLT, art. 71, §1º)", '15 min' in lw, lw[:120])
        check("I13 dados existentes preservados: cadastro antigo continua 8h24 (1h36 de almoço)", pg.evaluate("workMinutes(state.employees.find(e=>e.id==='e1'))") == 504)
        pg.click('.tabs [data-tab="hours"]'); pg.wait_for_timeout(300)
        sr = pg.evaluate("schedResult({in:'09:00',out:'14:00',l1a:'00:00',l1b:'00:00',l2a:'00:00',l2b:'00:00'})")
        check("I14 aba Horários: zerado mostra 5h e o alerta ⚖ da lei (não erro de horário)", '5h00' in sr and '⚖' in sr and 'c-bad' not in sr, sr[:160])
        check("I15 sem erros de JS", not errs, "; ".join(errs[:2]))
        pg.close()
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.55 aprovadas")
sys.exit(0 if ok == len(results) else 1)
