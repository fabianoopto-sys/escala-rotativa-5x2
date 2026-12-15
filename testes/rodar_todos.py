"""Executa a bateria de testes (Windows e Linux). Retorna código 1 se algum teste falhar.

Uso:
  python -X utf8 testes/rodar_todos.py                  bateria completa (antes de entregar)
  python -X utf8 testes/rodar_todos.py --navegadores    completa + Chrome, Edge e Safari/WebKit (~20 min)
  python -X utf8 testes/rodar_todos.py --so escala      rápida: só a Escala 5x2
  python -X utf8 testes/rodar_todos.py --so plataforma  rápida: Node + fluxos da plataforma (sem UX nem navegadores)
  python -X utf8 testes/rodar_todos.py --so node        rápida: só os testes Node da plataforma (segundos)

Sobe o servidor local na porta 8765 automaticamente.
"""
import os, sys, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import servidor

AQUI = os.path.dirname(os.path.abspath(__file__))
ESCALA = [["e2e_testes.py", "http://localhost:8765/index.html"], ["v236_testes.py"], ["v237_testes.py"],
          ["check_auto.py"], ["check_teams.py"], ["check_teams.py", "ferias"], ["repro_dez.py"], ["sizes.py"], ["beta_check.py"]]
PLATAFORMA = [["plataforma_e2e.py"]]
UX = [["plataforma_ux.py"]]

so = None
if "--so" in sys.argv:
    i = sys.argv.index("--so")
    so = sys.argv[i + 1] if i + 1 < len(sys.argv) else ""
    if so not in ("escala", "plataforma", "node"):
        sys.exit("Use --so escala | plataforma | node")

if so == "escala":
    BATERIA, rodar_node = ESCALA, False
elif so == "plataforma":
    BATERIA, rodar_node = PLATAFORMA, True
elif so == "node":
    BATERIA, rodar_node = [], True
else:
    BATERIA, rodar_node = ESCALA + PLATAFORMA + UX, True
    # Opcional (RC1 §2): --navegadores repete os fluxos da plataforma em Chrome, Edge e Safari/WebKit (decisão de 12/12/2026).
    if "--navegadores" in sys.argv:
        BATERIA.append(["plataforma_navegadores.py"])

srv = servidor() if BATERIA else None
falhas = []
if rodar_node:
    # Plataforma: testes unitários e de integração do servidor Node (sem navegador).
    print("=" * 70 + "\n▶ node --test plataforma/testes", flush=True)
    r = subprocess.run(["node", "--no-warnings", "--test", "testes/"], cwd=os.path.join(os.path.dirname(AQUI), "plataforma"), capture_output=True, text=True, encoding="utf-8", errors="replace")
    print("\n".join(l for l in (r.stdout + r.stderr).splitlines() if l.startswith(("✖", "ℹ pass", "ℹ fail")) or (so is None and l.startswith("✔"))))
    if r.returncode != 0:
        falhas.append("plataforma (node --test)")
for item in BATERIA:
    if not os.path.exists(os.path.join(AQUI, item[0])):
        continue
    print("=" * 70 + "\n▶ " + " ".join(item), flush=True)
    r = subprocess.run([sys.executable, "-X", "utf8", os.path.join(AQUI, item[0])] + item[1:],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    saida = r.stdout + r.stderr
    print(saida[-3000:] if so is None or r.returncode != 0 or "FAIL " in saida or "Traceback" in saida else saida[-400:])
    if r.returncode != 0 or "FAIL " in saida or "Traceback" in saida:
        falhas.append(" ".join(item))
print("=" * 70)
print("RESULTADO: " + ("todas as baterias aprovadas" if not falhas else "FALHAS em: " + ", ".join(falhas)))
if so:
    print("(bateria rápida --so " + so + ": antes de entregar, rode a bateria completa)")
sys.exit(1 if falhas else 0)
