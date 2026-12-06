"""Utilidades comuns dos testes da Escala 5x2 (Windows e Linux).

- Saída em UTF-8 (o terminal do Windows usa cp1252 por padrão).
- Localiza o navegador: variável CHROME_PATH, Chromium do Playwright ou Chrome/Edge instalados.
- URL da aplicação: variável ESCALA_URL (padrão http://localhost:8765/index.html).
"""
import os, sys, shutil, threading, http.server, socketserver, functools

for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get("ESCALA_URL", "http://localhost:8765/index.html")
CAPTURAS = os.path.join(RAIZ, "testes", "capturas")
os.makedirs(CAPTURAS, exist_ok=True)

_CANDIDATOS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
]


def caminho_navegador():
    env = os.environ.get("CHROME_PATH")
    if env and os.path.exists(env):
        return env
    for c in _CANDIDATOS:
        if c and os.path.exists(c):
            return c
    for nome in ("google-chrome", "chromium", "chrome", "msedge"):
        achado = shutil.which(nome)
        if achado:
            return achado
    return None  # usa o Chromium baixado pelo Playwright


EDGE = [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"]
CHROME = _CANDIDATOS[:3]


def abrir_navegador(p, nome=None):
    """Abre o navegador de teste. NAVEGADOR (ou `nome`): padrao (Chrome/Edge instalado ou Chromium), chromium (Playwright),
    chrome, edge, firefox ou webkit (motor do Safari no Playwright — NÃO é o Safari)."""
    nome = (nome or os.environ.get("NAVEGADOR") or "padrao").lower()
    if nome == "firefox":
        return p.firefox.launch()
    if nome == "webkit":
        return p.webkit.launch()
    kw = {"args": ["--no-sandbox"]}
    exe = None
    if nome == "chrome":
        exe = next((c for c in CHROME if os.path.exists(c)), None) or SystemExit("Google Chrome não encontrado.")
    elif nome == "edge":
        exe = next((c for c in EDGE if os.path.exists(c)), None) or SystemExit("Microsoft Edge não encontrado.")
    elif nome == "padrao":
        exe = caminho_navegador()
    if isinstance(exe, SystemExit):
        raise exe
    if exe:
        kw["executable_path"] = exe
    return p.chromium.launch(**kw)


class _Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def servidor(porta=8765, pasta=RAIZ):
    """Sobe um servidor HTTP local em segundo plano (se a porta ainda estiver livre)."""
    handler = functools.partial(_Silencioso, directory=pasta)
    socketserver.TCPServer.allow_reuse_address = True
    try:
        srv = socketserver.ThreadingTCPServer(("127.0.0.1", porta), handler)
    except OSError:
        return None  # já existe um servidor nessa porta
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv
