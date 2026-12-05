"""Executa toda a bateria de testes da escala (Windows e Linux).
Uso: python -X utf8 testes/rodar_todos.py
Sobe o servidor local na porta 8765 automaticamente. Retorna código 1 se algum teste falhar.
"""
import os, sys, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import servidor

AQUI = os.path.dirname(os.path.abspath(__file__))
BATERIA = [["e2e_testes.py", "http://localhost:8765/index.html"], ["v236_testes.py"],
           ["check_auto.py"], ["check_teams.py"], ["check_teams.py", "ferias"], ["repro_dez.py"], ["sizes.py"], ["beta_check.py"]]

srv = servidor()
falhas = []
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
