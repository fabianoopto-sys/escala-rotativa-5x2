"""Testes da v2.37-beta (Kaizen etapa 2, dados fictícios): equipes de intervalos 1/2.

Cobre: fim da falha silenciosa (seletor desabilitado p/ cargo fora das equipes),
seleção em massa + equilibrar, almoço+jantar e período especial (Natal) com
vigência, snapshot na semana, CSV com Equipe/Almoço/Jantar, relatório com
coluna Equipe/intervalos, pendência jurídica CCT (aparece sem cadastro e some
com CCT vigente), migração aditiva de estado antigo sem dinner/periods/cct,
8h24×5=42h e interjornada 22h→9h=11h.
Uso: python -X utf8 testes/teste_kaizen_equipes.py   (sobe o servidor local sozinho)
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
import json, datetime as dt
from playwright.sync_api import sync_playwright

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

# Estado ANTIGO (pré-2.37): teams só com lunch, sem dinner/periods e sem config.cct.
PEOPLE = [("Gerente Um", "Gerente", "1", "2015-03-01"), ("Sub Um", "Sub Gerente", "2", "2016-07-01"),
          ("Vend A", "Vendedor", "1", "2019-05-10"), ("Vend B", "Vendedor", "2", "2020-01-20"),
          ("Vend C", "Vendedor", "", "2021-02-01"), ("Vend D", "Vendedor", "", "2022-08-15"),
          ("Caixa Um", "Caixa", "", "2018-01-10"), ("Ourives Um", "Ourives", "", "2017-05-02")]
MINS = {"Gerente": 1, "Sub Gerente": 0, "Vendedor": 2, "Caixa": 0, "Ourives": 0}
EMPS = [{"id": f"e{i}", "name": n, "store": "Local", "role": r, "hours": 42, "days": 5, "in": "08:00",
         "out": "18:00", "break": 96, "team": t, "admission": a, "vacations": [], "absences": []}
        for i, (n, r, t, a) in enumerate(PEOPLE)]
CFG = {"open": [True] * 6 + [False], "minimum": MINS, "maxOff": 0, "block": True, "legalLimit": "42",
       "teams": {"enabled": True, "roles": ["Gerente", "Sub Gerente", "Vendedor"],
                 "lunch": {"1": "11:00-13:00", "2": "13:00-15:00"}, "noviceMonths": 6}}
ST = {"employees": EMPS, "roles": [{"name": r, "group": "individual"} for r in MINS],
      "configs": {"Local": CFG}, "weeks": {}, "_savedAt": "2026-12-04T12:00:00Z"}
ID = {e["name"]: e["id"] for e in EMPS}
PENDENCIA = "Pendência jurídica: CCT vigente não cadastrada"

def stored(pg):
    return json.loads(pg.evaluate("localStorage.getItem('mundial_escalas_v2')"))

def teams_of(data):
    return {e["name"]: e.get("team", "") for e in data["employees"]}

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900})
    pg.on("dialog", lambda d: d.accept()); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL)
    pg.evaluate("async st=>{localStorage.clear();localStorage.setItem('mundial_escalas_v2',JSON.stringify(st));await new Promise(r=>{const q=indexedDB.deleteDatabase('escala_rotativa_dados_local_2_8');q.onsuccess=q.onerror=q.onblocked=()=>r()})}", ST)
    pg.reload(); pg.wait_for_timeout(500)

    # --- Migração aditiva: estado antigo carrega, team preservado, padrões novos ---
    tc = pg.evaluate("teamCfg()")
    check("M1 migração: dinner padrão 18-19/19-20 e periods vazio",
          tc["dinner"] == {"1": "18:00-19:00", "2": "19:00-20:00"} and tc["periods"] == [], str(tc.get("dinner")))
    check("M2 migração: team antigo preservado",
          teams_of(stored(pg))["Gerente Um"] == "1" and teams_of(stored(pg))["Vend B"] == "2")
    check("M3 migração: sem CCT cadastrada (cctCfg vazio)", pg.evaluate("cctCfg()") == {"name": "", "start": "", "end": ""})
    check("M4 versão 2.37-beta na pill", "2.37" in pg.inner_text("header .pill"), pg.inner_text("header .pill"))

    # --- Pendência CCT no banner (sem cadastro) ---
    check("C1 banner mostra pendência jurídica CCT", PENDENCIA in pg.inner_text("#legalBanner"))

    # --- Fim da falha silenciosa: seletor desabilitado p/ cargo fora ---
    pg.select_option("#empRole", "Caixa"); pg.wait_for_timeout(150)
    check("S1 seletor de equipe desabilitado p/ Caixa (fora das equipes)",
          pg.is_disabled("#empTeam") and "fora das equipes" in pg.inner_text("#empTeamHint"),
          pg.inner_text("#empTeamHint")[:120])
    pg.select_option("#empRole", "Vendedor"); pg.wait_for_timeout(150)
    check("S2 seletor habilitado p/ Vendedor (nas equipes)", not pg.is_disabled("#empTeam"))

    # --- Seleção em massa: desabilitado+motivo, aplicar e persistir ---
    check("B1 massa: Caixa desabilitado com motivo",
          pg.is_disabled(f'[data-bulk-team="{ID["Caixa Um"]}"]') and "fora das equipes" in pg.inner_text("#bulkTeamList"))
    for name, t in [("Gerente Um", "1"), ("Sub Um", "2"), ("Vend A", "1"), ("Vend B", "2"), ("Vend C", "1"), ("Vend D", "2")]:
        pg.select_option(f'[data-bulk-team="{ID[name]}"]', t)
    pg.click("#applyBulkTeams"); pg.wait_for_timeout(700)
    saved = teams_of(stored(pg))
    check("B2 massa aplica e salva (Vend C=1, Vend D=2, Caixa sem equipe)",
          saved["Vend C"] == "1" and saved["Vend D"] == "2" and saved["Caixa Um"] == "", str(saved))
    pg.reload(); pg.wait_for_timeout(500)
    check("B3 massa persiste após recarregar",
          pg.input_value(f'[data-bulk-team="{ID["Vend C"]}"]') == "1"
          and pg.input_value(f'[data-bulk-team="{ID["Vend D"]}"]') == "2")

    # --- Equilibrar: só preenche, não salva; gerência dividida ---
    pg.evaluate("document.querySelectorAll('[data-bulk-team]').forEach(s=>{if(!s.disabled)s.value='1'})")
    before = teams_of(stored(pg))
    pg.click("#balanceTeams"); pg.wait_for_timeout(200)
    vals = pg.evaluate("Object.fromEntries([...document.querySelectorAll('[data-bulk-team]')].filter(s=>!s.disabled).map(s=>[s.dataset.bulkTeam,s.value]))")
    counts = {"1": list(vals.values()).count("1"), "2": list(vals.values()).count("2")}
    check("B4 equilibrar balanceia (diferença ≤1) e divide a gerência",
          abs(counts["1"] - counts["2"]) <= 1 and vals[ID["Gerente Um"]] != vals[ID["Sub Um"]], str(counts))
    check("B5 equilibrar NÃO salva sem aplicar", teams_of(stored(pg)) == before)
    pg.click("#applyBulkTeams"); pg.wait_for_timeout(700)

    # --- Jantar padrão editável + validação de horário ---
    pg.fill("#dinner1a", "18:30"); pg.fill("#dinner1b", "19:30")
    pg.click("#saveTeams"); pg.wait_for_timeout(700)
    check("J1 jantar da Equipe 1 salvo", stored(pg)["configs"]["Local"]["teams"]["dinner"]["1"] == "18:30-19:30")
    pg.fill("#lunch1a", "13:00"); pg.fill("#lunch1b", "12:00")
    pg.click("#saveTeams"); pg.wait_for_timeout(400)
    check("J2 horário início≥fim é recusado sem salvar",
          "Nada foi salvo" in pg.inner_text("#teamsNotice")
          and stored(pg)["configs"]["Local"]["teams"]["lunch"]["1"] == "11:00-13:00")
    pg.fill("#lunch1a", "11:00"); pg.fill("#lunch1b", "13:00"); pg.click("#saveTeams"); pg.wait_for_timeout(700)

    # --- Período especial Natal com vigência ---
    pg.fill("#teamPeriodName", "Natal"); pg.fill("#teamPeriodStart", "2026-12-21"); pg.fill("#teamPeriodEnd", "2026-12-24")
    for fid, v in [("#tpLunch1a", "10:30"), ("#tpLunch1b", "12:30"), ("#tpLunch2a", "12:30"), ("#tpLunch2b", "14:30"),
                   ("#tpDinner1a", "17:30"), ("#tpDinner1b", "18:30"), ("#tpDinner2a", "18:30"), ("#tpDinner2b", "19:30")]:
        pg.fill(fid, v)
    pg.click("#saveTeamPeriod"); pg.wait_for_timeout(700)
    natal = pg.evaluate("teamScheduleFor('2026-12-22')")
    padrao = pg.evaluate("teamScheduleFor('2026-12-14')")
    check("P1 período Natal resolve almoço/jantar na vigência",
          natal["name"] == "Natal" and natal["lunch"]["1"] == "10:30-12:30" and natal["dinner"]["2"] == "18:30-19:30", str(natal))
    check("P2 fora da vigência vale o padrão (jantar editado 18:30-19:30)",
          padrao["name"] == "Padrão" and padrao["dinner"]["1"] == "18:30-19:30", str(padrao))
    check("P3 intervalLabel mostra almoço+jantar do período",
          "10h30" in pg.evaluate("intervalLabel('1','2026-12-22')")
          and "17h30" in pg.evaluate("intervalLabel('1','2026-12-22')"),
          pg.evaluate("intervalLabel('1','2026-12-22')"))
    pg.fill("#teamPeriodName", "Inválido"); pg.fill("#teamPeriodStart", "2026-12-24"); pg.fill("#teamPeriodEnd", "2026-12-21")
    pg.click("#saveTeamPeriod"); pg.wait_for_timeout(400)
    check("P4 período início>fim é recusado sem salvar",
          "Nada foi salvo" in pg.inner_text("#teamPeriodNotice")
          and len(stored(pg)["configs"]["Local"]["teams"]["periods"]) == 1)

    # --- Gerar semanas: snapshot + exibição na escala + aviso CCT ---
    pg.click('[data-tab="scale"]'); pg.fill("#periodStart", "14/12/2026"); pg.fill("#rangeEnd", "27/12/2026")
    pg.click("#generatePeriod"); pg.wait_for_selector("#legalDisclaimer[open]"); pg.click("#legalConfirm")
    pg.wait_for_timeout(2500)
    data = stored(pg)
    wk_natal = data["weeks"].get("Local|2026-12-21") or {}
    wk_padrao = data["weeks"].get("Local|2026-12-14") or {}
    snap = wk_natal.get("teamsSnapshot") or {}
    check("G1 semana do Natal salva com teamsSnapshot do período",
          snap.get("periodName") == "Natal"
          and (snap.get("byDate") or {}).get("2026-12-22", {}).get("lunch", {}).get("1") == "10:30-12:30",
          str(snap)[:200])
    check("G2 semana padrão com snapshot padrão",
          (wk_padrao.get("teamsSnapshot") or {}).get("periodName") == "Padrão")
    pg.click('[data-tab="scale"]'); pg.fill("#periodStart", "21/12/2026")
    pg.locator("#periodStart").dispatch_event("change"); pg.wait_for_timeout(400)
    check("G3 tabela da escala mostra Equipe + almoço/jantar",
          "Equipe" in pg.inner_text("#scheduleBody") and "jantar" in pg.inner_text("#scheduleBody"))
    check("G4 aviso de pendência CCT na escala gerada", PENDENCIA in pg.inner_text("#alerts"))

    # --- CSV com Equipe/Almoço/Jantar resolvidos pela data (Natal) ---
    pg.fill("#periodStart", "21/12/2026"); pg.fill("#rangeEnd", "24/12/2026")
    with pg.expect_download() as dl:
        pg.click("#csvBtn")
    csv_text = open(dl.value.path(), encoding="utf-8-sig").read()
    check("X1 CSV tem colunas Equipe/Almoço/Jantar",
          '"Equipe";"Almoço";"Jantar"' in csv_text, csv_text.splitlines()[0] if csv_text else "")
    check("X2 CSV traz horários do Natal das duas equipes",
          "10:30-12:30" in csv_text and "12:30-14:30" in csv_text and "17:30-18:30" in csv_text)

    # --- Relatório de impressão: coluna Equipe/intervalos + aviso CCT ---
    report = pg.evaluate("reportData('2026-12-21','2026-12-24')")
    check("R1 relatório tem coluna Equipe/intervalos e horários",
          "Equipe/intervalos" in report and "jantar" in report)
    check("R2 relatório mostra pendência CCT no cabeçalho", PENDENCIA in report)

    # --- CCT vigente cadastrada: pendência some ---
    today = dt.date.today()
    pg.click('[data-tab="rules"]')
    pg.fill("#cctName", "CCT Teste 2026/2027")
    pg.fill("#cctStart", (today - dt.timedelta(days=30)).isoformat())
    pg.fill("#cctEnd", (today + dt.timedelta(days=300)).isoformat())
    pg.click("#saveCct"); pg.wait_for_timeout(700)
    check("C2 com CCT vigente, banner mostra nome/vigência sem pendência",
          "CCT Teste 2026/2027" in pg.inner_text("#legalBanner") and PENDENCIA not in pg.inner_text("#legalBanner"))
    report2 = pg.evaluate("reportData('2026-12-21','2026-12-24')")
    check("C3 relatório sem pendência e com a CCT", PENDENCIA not in report2 and "CCT Teste" in report2)
    # CCT inválida não salva
    pg.fill("#cctStart", (today + dt.timedelta(days=10)).isoformat())
    pg.fill("#cctEnd", today.isoformat())
    pg.click("#saveCct"); pg.wait_for_timeout(400)
    check("C4 CCT com vigência inválida é recusada sem salvar",
          "Nada foi salvo" in pg.inner_text("#cctNotice")
          and stored(pg)["configs"]["Local"]["cct"]["name"] == "CCT Teste 2026/2027")

    # --- 8h24×5=42h (simulador + função) e interjornada 22h→9h=11h ---
    # Cálculo documentado: 08:00–18:00 = 600min − 96min de intervalo = 504min = 8h24; ×5 = 2520min = 42h.
    check("H1 8h24×5=42h (workMinutes)", pg.evaluate("workMinutes({in:'08:00',out:'18:00',break:96})") == 504
          and 504 * 5 == 42 * 60)
    pg.click('[data-tab="hours"]')
    pg.fill("#calcIn", "08:00"); pg.fill("#calcOut", "18:00"); pg.fill("#calcBreak", "96")
    pg.fill("#calcDays", "5"); pg.select_option("#calcTarget", "42"); pg.wait_for_timeout(300)
    check("H2 simulador mostra 8h24/dia e 42h00/semana",
          "8h24" in pg.inner_text("#calcResult") and "42h00" in pg.inner_text("#calcResult"))
    # Interjornada: saída 22h → entrada 9h do dia seguinte = (24−22)+9 = 11h exatas (mínimo CLT art. 66).
    check("H3 interjornada 22h→9h = 11h (cálculo)", (24 * 60 - 22 * 60) + 9 * 60 == 660)
    ok11 = pg.evaluate("dailyCompliance(600,780,180,legalPhaseFor('2026-12-23')).block.join(' | ')")
    bad10 = pg.evaluate("dailyCompliance(660,840,180,legalPhaseFor('2026-12-23')).block.join(' | ')")
    check("H4 permanência 9h–22h (interjornada 11h) não bloqueia por descanso",
          "descanso entre jornadas" not in ok11, ok11)
    check("H5 permanência 8h–22h (interjornada 10h) bloqueia por descanso <11h",
          "descanso entre jornadas" in bad10 and "11 h" in bad10, bad10)

    check("Z1 sem erros JS", not errs, "; ".join(errs[:3]))
    b.close()

fails = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(fails)}/{len(results)} testes passaram" + (f" — FALHARAM: {fails}" if fails else ""))
sys.exit(1 if fails else 0)
