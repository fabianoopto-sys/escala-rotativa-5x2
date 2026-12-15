"""Testes da v2.38 (simplificação; dados fictícios): passo a passo, avançado recolhido,
horário da equipe no cadastro (um lugar só) e nomes curtos das abas.
Uso: python -X utf8 testes/v238_testes.py   (sobe o servidor local sozinho)
"""
import os, sys, types; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, URL, servidor
import json
from playwright.sync_api import sync_playwright
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "v237_testes.py"), encoding="utf-8").read().split("\nservidor()")[0]
W = types.ModuleType("v237"); W.__dict__["__file__"] = __file__; exec(_src, W.__dict__)

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))

servidor()
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True); pg.on("dialog", lambda d: d.accept())
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))

    # S — passo a passo
    W.load(pg, W.state()); pg.wait_for_timeout(200)
    t = pg.inner_text('#stepsBar')
    check("S1 passo a passo com 4 etapas e backup", all(x in t for x in ("1. Equipe", "2. Horários", "3. Gerar escala", "4. Conferir e imprimir", "Backup")), t[:160])
    check("S2 equipe ✓ e horários pendentes destacados", pg.locator('[data-step="team"].st-ok').count() == 1 and pg.locator('[data-step="hours"].st-todo.st-next').count() == 1)
    pg.click('[data-step="hours"]'); pg.wait_for_timeout(200)
    check("S3 clicar na etapa abre a aba", not pg.locator('#hours').get_attribute('class').count('hidden'))
    with pg.expect_download() as dl: pg.click('#stepBackup')
    check("S4 botão Backup baixa a cópia dos dados", dl.value.suggested_filename.endswith('.json'))
    W.load(pg, W.state(schedule={"base": W.BASE, "periods": []}, weeks={"Local|2026-12-14": W.wk("2026-12-14", "TTTTFTF", "TTTTFTF"), "Local|2099-01-05": W.wk("2099-01-05", "TTTTTFF", "TTTTTFF")}))
    check("S5 com horários e escala futura, etapas ✓", pg.locator('[data-step="hours"].st-ok').count() == 1 and pg.locator('[data-step="scale"].st-ok').count() == 1)

    # H — horário da equipe no cadastro (um lugar só)
    pg.click('[data-tab="team"]'); pg.click('[data-edit="e1"]'); pg.wait_for_timeout(200)
    check("H1 pessoa da Equipe 1: horário vem da aba Horários e fica travado", pg.is_disabled('#empIn') and pg.input_value('#empIn') == "08:00" and pg.input_value('#empLunchB') == "12:36" and "Horário da Equipe 1" in pg.inner_text('#empLunchHint'))
    check("H2 conta da equipe no cadastro (8h24/dia, 42h00)", "42h00" in pg.inner_text('#empHoursPreview'))
    pg.select_option('#empTeam', ''); pg.wait_for_timeout(100)
    check("H3 sem equipe: campos liberados para o horário individual", not pg.is_disabled('#empIn'))
    pg.click('[data-edit="e2"]'); pg.wait_for_timeout(100)
    check("H4 cargo fora das equipes (Caixa) usa o próprio cadastro", not pg.is_disabled('#empIn') and pg.input_value('#empIn') == "08:00")

    # A — avançado recolhido, abas curtas
    check("A1 backup, detalhes da escala e simulação começam recolhidos", pg.evaluate("['advStorage','advScale','advSim'].every(i=>!document.getElementById(i).open)"))
    tabs = pg.eval_on_selector_all('.tabs button', 'b=>b.map(x=>x.innerText.trim())')
    check("A2 abas com nomes curtos", tabs == ["👥 Equipe", "📅 Gerar escala", "🗓 Calendário", "🕘 Horários", "⚖ Lei"], str(tabs))
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(200)
    check("A3 celular sem rolagem lateral com o passo a passo", pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    check("A4 sem erros de JS", not errs, str(errs[:2]))
    b.close()

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} verificações v2.38 aprovadas")
sys.exit(0 if ok == len(results) else 1)
