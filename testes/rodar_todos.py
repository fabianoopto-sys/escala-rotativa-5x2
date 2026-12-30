"""Executa toda a bateria de testes da escala (Windows e Linux).
Uso: python -X utf8 testes/rodar_todos.py [--navegadores]
Sobe o servidor local na porta 8765 automaticamente. Retorna código 1 se algum teste falhar.
"""
import os, sys, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import servidor

AQUI = os.path.dirname(os.path.abspath(__file__))
# v2.61: v238 (passo a passo) e v255 (destaque das abas/etapas) testavam a navegação antiga, substituída pela v261 (N1–N5, M1).
BATERIA = [["e2e_testes.py", "http://localhost:8765/index.html"], ["v236_testes.py"], ["v237_testes.py"], ["v244_testes.py"], ["v250_testes.py"], ["v254_testes.py"], ["v256_testes.py"], ["v257_testes.py"], ["v258_testes.py"], ["v259_testes.py"], ["v260_testes.py"], ["v261_testes.py"], ["v262_testes.py"], ["v263_testes.py"], ["v264_testes.py"], ["v265_testes.py"], ["v266_testes.py"], ["v267_testes.py"], ["v268_testes.py"], ["v269_testes.py"], ["v270_testes.py"],
           ["check_auto.py"], ["check_teams.py"], ["check_teams.py", "ferias"], ["repro_dez.py"], ["sizes.py"], ["beta_check.py"], ["plataforma_e2e.py"], ["plataforma_ux.py"]]

# Opcional (RC1 §2): --navegadores repete os fluxos da plataforma em Chrome, Edge e Safari/WebKit (decisão de 12/12/2026; ~20 min).
if "--navegadores" in sys.argv:
    BATERIA.append(["plataforma_navegadores.py"])
srv = servidor()
falhas = []
# Plataforma: testes unitários e de integração do servidor Node (sem navegador).
print("=" * 70 + "\n▶ node --test plataforma/testes", flush=True)
r = subprocess.run(["node", "--no-warnings", "--test", "testes/"], cwd=os.path.join(os.path.dirname(AQUI), "plataforma"), capture_output=True, text=True, encoding="utf-8", errors="replace")
print("\n".join(l for l in (r.stdout + r.stderr).splitlines() if l.startswith(("✔", "✖", "ℹ pass", "ℹ fail"))))
if r.returncode != 0:
    falhas.append("plataforma (node --test)")
for item in BATERIA:
    if not os.path.exists(os.path.join(AQUI, item[0])):
        continue
    print("=" * 70 + "\n▶ " + " ".join(item), flush=True)
    r = subprocess.run([sys.executable, "-X", "utf8", os.path.join(AQUI, item[0])] + item[1:],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    saida = r.stdout + r.stderr
    print(saida[-3000:])
    if r.returncode != 0 or "FAIL " in saida or "Traceback" in saida:
        falhas.append(" ".join(item))
print("=" * 70)
print("RESULTADO: " + ("todas as baterias aprovadas" if not falhas else "FALHAS em: " + ", ".join(falhas)))
sys.exit(1 if falhas else 0)
