"""RC1 §2 (A2) — Executa os fluxos completos da Plataforma (plataforma_e2e.py e plataforma_ux.py) em cada navegador.

Navegadores (decisão de 12/12/2026): Chrome e Edge (instalados) e Safari, representado pelo WebKit do Playwright. WebKit é o
motor do Safari, mas NÃO é o Safari: a homologação em iPhone/iPad/Mac real continua necessária. Chromium e Firefox deixaram de
fazer parte da bateria padrão (ainda podem ser pedidos pelo nome: plataforma_navegadores.py firefox).
Uso: python -X utf8 testes/plataforma_navegadores.py [navegador ...]
Grava o resumo (versões e resultados) em testes/capturas/navegadores.json (pasta local, fora do Git).
"""
import os, sys, re, json, subprocess, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import CAPTURAS

AQUI = os.path.dirname(os.path.abspath(__file__))
NAVS = sys.argv[1:] or ["chrome", "edge", "webkit"]
resultado, falhou = [], False
for i, nav in enumerate(NAVS):
    item = {"navegador": nav}
    for script in ("plataforma_e2e.py", "plataforma_ux.py"):
        env = {**os.environ, "NAVEGADOR": nav, "PLATAFORMA_PORTA": str(8800 + i)}
        r = subprocess.run([sys.executable, "-X", "utf8", os.path.join(AQUI, script)], env=env, capture_output=True, text=True, encoding="utf-8", errors="replace")
        saida = r.stdout + r.stderr
        m = re.search(r"Navegador: \S+ (\S+) (\S+)", saida)
        if m:
            item["motor"], item["versao"] = m.group(1), m.group(2)
        ap = re.search(r"(\d+) aprovados?, (\d+) falhas?", saida) or re.search(r"\d+ telas/diálogos auditados.*", saida)
        item[script] = {"codigo": r.returncode, "resumo": ap.group(0) if ap else saida.strip().splitlines()[-1:] }
        bom = r.returncode == 0 and "Traceback" not in saida
        falhou |= not bom
        print(f"{'✔' if bom else '✖'} {nav} {item.get('versao', '')} — {script}: {item[script]['resumo']}", flush=True)
        if not bom:
            print(saida[-2500:])
    resultado.append(item)
with open(os.path.join(CAPTURAS, "navegadores.json"), "w", encoding="utf-8") as f:
    json.dump({"executado_em": datetime.datetime.now().isoformat(timespec="seconds"), "resultados": resultado,
               "observacao": "WebKit (Playwright) não é o Safari; Chrome/Edge são as versões instaladas neste computador."}, f, ensure_ascii=False, indent=2)
sys.exit(1 if falhou else 0)
