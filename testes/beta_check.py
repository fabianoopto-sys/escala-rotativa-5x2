"""Confere a BETA gerada: carrega sem erros, mostra a faixa BETA e grava só na chave separada."""
import os, sys, glob; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import abrir_navegador, servidor, RAIZ
from playwright.sync_api import sync_playwright
betas = sorted(glob.glob(os.path.join(RAIZ, "BETA_*.html")))
if not betas: print("FAIL nenhuma BETA gerada"); sys.exit(1)
nome = os.path.basename(betas[-1]); servidor(); ok = True
with sync_playwright() as p:
    b = abrir_navegador(p); pg = b.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("dialog", lambda d: d.accept())
    pg.goto("http://localhost:8765/" + nome); pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
    pg.click("#betaDemo"); pg.wait_for_timeout(800)
    keys = pg.evaluate("Object.keys(localStorage)")
    for nome_t, cond in [("BETA no título", "BETA" in pg.title()), ("faixa BETA visível", pg.is_visible(".beta-ribbon")),
                         ("grava em escala_5x2_BETA_2_30", "escala_5x2_BETA_2_30" in keys), ("não toca em mundial_escalas_v2", "mundial_escalas_v2" not in keys),
                         ("sem erros de JS", not errs)]:
        print(("PASS " if cond else "FAIL ") + nome_t); ok &= cond
    b.close()
sys.exit(0 if ok else 1)
