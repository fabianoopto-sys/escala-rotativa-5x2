"""Base copiada da v2.56. Testes da v2.57 abaixo. Um lugar para cada função (impressão/CSV só em Conferir e imprimir, backup num lugar só),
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
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1123, "height": 794}); pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    carregar(pg, estado()); gerar(pg, "13/12/2026", "31/12/2026")   # semana de 07/12 salva a partir de 13/12 (caso da homologação)
    antes = pg.evaluate("JSON.stringify(state.weeks)")
    def celulas(rep, mes='2026-12'):
        return pg.evaluate("""([s,e])=>{const el=document.createElement('div');el.innerHTML=reportData(s,e);return [...el.querySelector('.report-month-grid').querySelectorAll('.report-cell')].filter(c=>!c.classList.contains('empty')).map(c=>({cls:c.className,t:c.innerText.replace(/\\s+/g,' ').trim()}))}""", rep)
    m = celulas(['2026-12-01', '2026-12-31'])
    out = [c for c in m if 'out' in c['cls'].split()]
    check("R1 mês: todos os 31 dias com célula padrão (nenhum apagado, 07 a 12 inclusive)", len(m) == 31 and not out, str([c['t'] for c in out][:6]))
    dia = {int(re.match(r'\d+', c['t']).group()): c['t'] for c in m}
    sem = [d for d in range(1, 13) if 'Sem escala' in dia[d]]
    check("R2 sem escala salva (01 a 12/12, dias abertos) = 'Sem escala'; nada inventado", sem == [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12] and not any('Folgas' in dia[d] for d in range(1, 13)), str({d: dia[d] for d in range(1, 13)}))
    check("R3 loja fechada (domingos 06 e 13) = 'Loja fechada'; Natal 25 fechado ou 🌴 Feriado + DSR (v2.70)", all('Loja fechada' in dia[d] for d in (6, 13, 20, 27)) and ('Loja fechada' in dia[25] or 'Feriado + DSR' in dia[25]) and 'Dispensados' not in dia[25], str([dia[d] for d in (6, 13, 25)]))
    check("R4 escala salva sem ninguém de folga (sábado 19) = 'Sem folguistas'; 26/12 = compensação (v2.59)", 'Sem folguistas' in dia[19] and 'compensação de horas' in dia[26], dia[19] + ' | ' + dia[26])
    check("R5 dias com folguistas mostram os nomes", all('🌴 Folga' in dia[d] for d in (14, 15, 16, 17, 18, 21)), dia[14])
    pr = celulas(['2026-12-10', '2026-12-20'])
    o2 = [int(re.match(r'\d+', c['t']).group()) for c in pr if 'out' in c['cls'].split()]
    d2 = {int(re.match(r'\d+', c['t']).group()): c['t'] for c in pr if 'out' not in c['cls'].split()}
    check("R6 período 10 a 20/12: fora dele discreto; 10 a 12 'Sem escala'; 13 em diante normal", o2 == list(range(1, 10)) + list(range(21, 32)) and all('Sem escala' in d2[d] for d in (10, 11, 12)) and '🌴 Folga' in d2[14], str(o2[:3]))
    check("R7 escalas salvas não foram alteradas pela impressão", pg.evaluate("JSON.stringify(state.weeks)") == antes and pg.evaluate("localStorage.getItem('mundial_escalas_v2')").count('"rows"') >= 3)
    lst = pg.evaluate("reportData('2026-12-01','2026-12-31')")
    check("R8 layout 2.56 preservado (sem horários nem presentes; lista compacta)", 'presentes' not in lst and not re.search(r'\d{2}:\d{2}', lst) and 'report-item' in lst)
    pg.evaluate("(()=>{$('printReport').innerHTML=reportData('2026-12-01','2026-12-31');document.body.classList.add('report-mode')})()")
    pg.emulate_media(media="print"); pg.wait_for_timeout(300)
    os.makedirs(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'capturas'), exist_ok=True)
    pg.locator('.report-page').first.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'capturas', 'v257_dezembro.png'))
    check("R9 sem erros de JS", not errs, "; ".join(errs[:2]))
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.57 aprovadas")
sys.exit(0 if ok == len(results) else 1)
