"""Testes da v2.36 (dados fictícios): férias no meio da semana, avisos fiéis ao algoritmo,
tipos de ausência, novatas, gerência, feriados e composição desequilibrada dos times.
Uso: python -X utf8 testes/v236_testes.py   (sobe o servidor local sozinho)
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
import json, datetime as dt
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

PEOPLE = [("Sonia", "Gerente", "1", "2012-03-01"), ("Vend A", "Vendedor", "1", "2019-05-10"), ("Vend B", "Vendedor", "1", "2021-02-01"),
          ("Vend C", "Vendedor", "1", "2023-08-15"), ("Luana", "Vendedor", "1", "2026-10-04"),
          ("Patricia", "Sub Gerente", "2", "2016-07-01"), ("Vend D", "Vendedor", "2", "2020-01-20"), ("Vend E", "Vendedor", "2", "2024-03-11"),
          ("Novata", "Vendedor", "2", "2026-11-20"), ("Kelly", "Caixa", "", ""), ("Edna", "Caixa", "", ""), ("Marta", "Escritório", "", ""),
          ("Tiago", "Ótico", "", ""), ("Ótico 2", "Ótico", "", ""), ("Ourives 1", "Ourives", "", ""), ("Ourives 2", "Ourives", "", ""), ("Relojoeiro", "Relojoeiro", "", "")]
MINS = {"Gerente": 1, "Vendedor": 5, "Caixa": 1, "Escritório": 1, "Ótico": 1, "Relojoeiro": 0, "Ourives": 1, "Sub Gerente": 0}

def state(vac=None, absn=None, extra=None, people=PEOPLE, mins=MINS):
    vac, absn = vac or {}, absn or {}
    emps = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "in": "08:00", "out": "18:00", "break": 96,
             "team": t, "admission": a, "vacations": vac.get(n, []), "absences": absn.get(n, [])} for i, (n, r, t, a) in enumerate(people)]
    cfg = {"open": [True] * 6 + [False], "minimum": mins, "maxOff": 0, "block": True, "legalLimit": "42"}
    cfg.update(extra or {})
    return {"employees": emps, "roles": [{"name": r, "group": "individual"} for r in mins], "configs": {"Local": cfg}, "weeks": {}, "_savedAt": "2026-12-04T12:00:00Z"}

def load(pg, st):
    pg.goto(URL)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", st)
    pg.reload(); pg.wait_for_timeout(400)

def generate(pg, start="01/12/2026", end="31/01/2027"):
    pg.evaluate("showTab('scale')"); pg.fill('#periodStart', start); pg.fill('#rangeEnd', end); pg.click('#generatePeriod')
    pg.wait_for_selector('#legalDisclaimer[open]'); pg.click('#legalConfirm'); pg.wait_for_timeout(2500)
    return json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')")), pg.inner_text('#periodNotice')

def ids(st):
    return {e["name"]: e["id"] for e in st["employees"]}

def week(data, mon):
    return data["weeks"].get("Local|" + mon)

HOL = {"2026-12-25", "2026-12-26", "2027-01-01", "2027-01-02"}  # v2.59: 26/12 compensação e 02/01 feriado municipal (CCT)

def team_audit(data, st):
    """Para cada dia com 2+ ausentes no mesmo time, o aviso da semana precisa citar esse dia."""
    info = {e["id"]: e for e in st["employees"]}; bad = []
    for w in data["weeks"].values():
        base = dt.date.fromisoformat(w["week"]); notes = " ".join(w.get("adjustments") or [])
        for d in range(6):
            date = (base + dt.timedelta(days=d)).isoformat()
            if date in HOL: continue
            for t in ("1", "2"):
                ab = [k for k, e in info.items() if e["team"] == t and w["rows"][k][d] in "FVLA"]
                tag = date[8:10] + "/" + date[5:7]
                if len(ab) > 1 and not (f"Equipe {t}: ausências no mesmo dia" in notes and tag in notes):
                    bad.append((date, t, [info[k]["name"] + ":" + w["rows"][k][d] for k in ab]))
        for n in w.get("adjustments") or []:
            if "não coincidiu" in n:
                t = n.split(":")[0].split()[-1]
                for d in range(6):
                    date = (base + dt.timedelta(days=d)).isoformat()
                    if date in HOL: continue
                    if sum(1 for k, e in info.items() if e["team"] == t and w["rows"][k][d] in "FVLA") > 1:
                        bad.append(("aviso falso", w["week"], n[:60]))
    return bad

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}); pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))

    # V1 — férias de quarta a domingo, regra proporcional (padrão)
    st = state(vac={"Vend A": [{"start": "2026-12-09", "end": "2026-12-22"}], "Patricia": [{"start": "2026-12-16", "end": "2026-12-18"}]})
    load(pg, st); data, notice = generate(pg); I = ids(st)
    w1 = week(data, "2026-12-07"); row = "".join(w1["rows"][I["Vend A"]]) if w1 else ""
    check("V1 semana de 07/12 salva", w1 is not None, notice[:120])
    check("V1 férias a partir de quarta: não dá 2 folgas nos 2 dias restantes", row.count("F") == 1 and row.count("T") == 1 and row[2:] == "VVVVV", row)
    check("V1 semana parcial gera revisão administrativa", any("Revisão administrativa" in n and "Vend A" in n for n in (w1 or {}).get("adjustments", [])))
    check("V1 retorno no meio da semana (21/12): trabalha após as férias", "".join(week(data, "2026-12-21")["rows"][I["Vend A"]])[:2] == "VV" and "T" in "".join(week(data, "2026-12-21")["rows"][I["Vend A"]])[2:])
    check("V1 todas as 9 semanas salvas", len(data["weeks"]) == 9, str(len(data["weeks"])))
    bad = team_audit(data, st)
    check("V2 toda coincidência no time é explicada no aviso, e nenhum aviso afirma o que não ocorreu", not bad, str(bad[:3]))
    w14 = week(data, "2026-12-14"); n14 = " ".join(w14["adjustments"])
    check("V2 aviso não promete 'continua sem coincidir' (texto antigo)", "continua sem coincidir" not in json.dumps(data, ensure_ascii=False))
    check("V2 aviso explica o motivo com números", "inevitável" in n14 or "ampliado" in n14, n14[:200])
    check("V2 sem erros de JS", not errs, str(errs[:2]))

    # V3 — regra integral (comportamento da 2.35) continua disponível por configuração
    st3 = state(vac={"Vend A": [{"start": "2026-12-09", "end": "2026-12-22"}]}, extra={"partialRest": "integral"})
    load(pg, st3); data3, _ = generate(pg, "07/12/2026", "13/12/2026")
    r3 = "".join(week(data3, "2026-12-07")["rows"][ids(st3)["Vend A"]])
    check("V3 regra 'integral' selecionável (2 descansos nos dias restantes)", r3 == "FFVVVVV", r3)
    pg.evaluate("showTab('rules')")  # v2.61: a regra da semana parcial fica em ⚙ Configurações
    check("V3 seletor da regra de semana parcial mostra a regra gravada", pg.eval_on_selector('#partialRest', 'e=>e.value') == "integral")
    pg.select_option('#partialRest', 'proporcional'); pg.wait_for_timeout(600)
    cfg = json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["configs"]["Local"]
    check("V3 troca da regra é gravada", cfg.get("partialRest") == "proporcional")

    # V4 — ausência justificada (dispensa) não substitui descanso; V5 — licença tira do rodízio
    st4 = state(absn={"Vend B": [{"start": "2026-12-17", "end": "2026-12-17", "type": "dispensa"}],
                      "Tiago": [{"start": "2026-12-14", "end": "2026-12-16", "type": "licenca"}]})
    load(pg, st4); data4, n4 = generate(pg, "14/12/2026", "20/12/2026"); I4 = ids(st4); w4 = week(data4, "2026-12-14")
    check("V4 semana com dispensa e licença salva", w4 is not None, n4[:200])
    if w4:
        rb = "".join(w4["rows"][I4["Vend B"]]); rt = "".join(w4["rows"][I4["Tiago"]])
        check("V4 dispensa (A) mantém 2 descansos próprios e 5 dias de expediente", rb[3] == "A" and rb.count("F") == 2 and rb.count("T") + rb.count("A") == 5, rb)
        check("V5 licença (L) tira do rodízio e segue a regra de semana parcial", rt[:3] == "LLL" and rt.count("F") == 1 and rt.count("T") == 3, rt)
        check("V5 licença parcial gera revisão administrativa", any("Revisão administrativa" in n and "Tiago" in n for n in w4["adjustments"]))
    pg.evaluate("showTab('month')"); pg.evaluate("monthShown='2026-12';monthView='grid';drawMonth()"); pg.wait_for_timeout(300)
    check("V4 calendário mostra a etiqueta de ausência", "ausência" in pg.inner_text('.month-main').lower())

    # V6 — veteranas do Time 2 de férias: novata sem veterana vira alerta (não bloqueia a semana)
    st6 = state(vac={n: [{"start": "2026-12-14", "end": "2026-12-20"}] for n in ("Vend D", "Vend E")},
                mins={**MINS, "Vendedor": 3})
    load(pg, st6); data6, n6 = generate(pg, "14/12/2026", "20/12/2026"); w6 = week(data6, "2026-12-14")
    check("V6 semana salva mesmo com veteranas de férias", w6 is not None, n6[:200])
    pg.evaluate("showTab('scale')"); pg.wait_for_timeout(200)
    alerts = pg.inner_text('#alerts') if pg.locator('#alerts').count() else ""
    check("V6 alerta de novata acompanhando sem veterana do time (ou gerência cobre)", w6 is not None and ("só com novatas" in alerts or all(
        not (w6["rows"][ids(st6)["Novata"]][d] == "T" and w6["rows"][ids(st6)["Patricia"]][d] != "T") for d in range(6))), alerts[:200])

    # V7 — gerente de férias: Sub Gerente segura a gerência; aviso de dia sem gerência quando inevitável
    st7 = state(vac={"Sonia": [{"start": "2026-12-14", "end": "2026-12-20"}]})
    load(pg, st7); data7, n7 = generate(pg, "14/12/2026", "20/12/2026"); w7 = week(data7, "2026-12-14")
    check("V7 semana com gerente de férias salva", w7 is not None, n7[:200])
    check("V7 aviso de gerência explica as férias", w7 is not None and any("Gerência" in n and "Sonia" in n for n in w7["adjustments"]), str((w7 or {}).get("adjustments"))[:200])

    # V8 — férias simultâneas na semana do Natal + composição desequilibrada (Time 1 com 7, Time 2 com 2)
    ppl = [(n, r, ("1" if n in ("Vend D", "Vend E") else t) if t else t, a) for n, r, t, a in PEOPLE]
    st8 = state(people=ppl, vac={"Vend A": [{"start": "2026-12-21", "end": "2026-12-27"}], "Vend B": [{"start": "2026-12-21", "end": "2026-12-27"}]})
    load(pg, st8); data8, n8 = generate(pg, "21/12/2026", "27/12/2026"); w8 = week(data8, "2026-12-21")
    blocked = json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')")).get("periodBlocks") or {}
    check("V8 Natal + 2 férias + times desequilibrados: salva ou bloqueia com motivo claro", (w8 is not None) or bool(blocked), n8[:200])
    if w8:
        check("V8 coincidências explicadas", not team_audit(data8, st8), str(team_audit(data8, st8)[:2]))
    pg.evaluate("showTab('team')")
    check("V8 painel avisa time com mais de 6 pessoas", "6 dias" in pg.inner_text('#teamsBoard'))

    # V9 — cadastro pela interface: tipo de ausência
    load(pg, state())
    opts = pg.eval_on_selector_all('#vacType option', 'o=>o.map(x=>x.value)')
    check("V9 tipos de ausência no cadastro", opts == ["ferias", "licenca", "dispensa", "banco", "treinamento", "atestado", "outra"], str(opts))
    pg.evaluate("showTab('team')")  # v2.61: a tela inicial é o calendário
    pg.click('[data-edit="e2"]'); pg.select_option('#vacType', 'banco'); pg.fill('#vacStart', '2027-01-12'); pg.fill('#vacEnd', '2027-01-12'); pg.click('#vacAdd')
    pg.select_option('#vacType', 'ferias'); pg.fill('#vacStart', '2027-02-01'); pg.fill('#vacEnd', '2027-02-14'); pg.click('#vacAdd')
    check("V9 lista mostra os dois registros", "banco de horas" in pg.inner_text('#vacList').lower() and "férias" in pg.inner_text('#vacList').lower())
    pg.click('#saveEmployeeBtn'); pg.wait_for_timeout(700)
    e2 = [e for e in json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))["employees"] if e["id"] == "e2"][0]
    check("V9 férias e ausências gravadas separadas (compatível com a 2.35)", e2.get("vacations") == [{"start": "2027-02-01", "end": "2027-02-14"}] and e2.get("absences") == [{"start": "2027-01-12", "end": "2027-01-12", "type": "banco"}], json.dumps(e2.get("absences")))
    check("V9 chaves de armazenamento preservadas", pg.evaluate("!!localStorage.getItem('mundial_escalas_v2')"))
    check("V9 sem erros de JS", not errs, str(errs[:2]))
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.36 aprovadas")
sys.exit(0 if ok == len(results) else 1)
