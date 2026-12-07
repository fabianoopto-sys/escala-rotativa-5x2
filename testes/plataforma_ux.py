"""Auditoria automática de UX/UI da Plataforma Mundial (padrão em docs/PADRAO_VISUAL.md).

Percorre todas as telas e diálogos com cada perfil em notebook, iPad, Galaxy Tab A9/A9+ e celular e verifica:
- rolagem lateral da página e das tabelas;
- botões com texto quebrado ou alvo de toque menor que 40 px (telas de toque);
- datas, horários, valores, percentuais e códigos de certificado quebrados em mais de uma linha;
- tabela larga no INSTANTE da inserção (antes do ResizeObserver) — causa da rolagem intermitente investigada na BETA 0.6;
- erros de JavaScript.
Uso: python -X utf8 testes/plataforma_ux.py [--detalhar]
Sobe um servidor de demonstração próprio (porta 8792, banco temporário).
"""
import os, sys, time, tempfile, subprocess, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import RAIZ, abrir_navegador
from playwright.sync_api import sync_playwright

PORTA = int(os.environ.get("PLATAFORMA_PORTA", "8794"))
BASE = f"http://127.0.0.1:{PORTA}"
SENHAS = {"admin": "demo-admin-2026", "gerente1": "demo-gerente-2026", "avaliador": "demo-avaliador-2026", "carla": "demo-func-2026"}
# Larguras CSS: notebook, notebook pequeno, iPad (retrato/paisagem), Galaxy Tab A9 8,7" (~600×1000 CSS) e A9+ 11" (800×1280 CSS), celular.
APARELHOS = [("notebook", 1366, 768, False), ("notebook1280", 1280, 800, False), ("ipad_retrato", 820, 1180, True), ("ipad_paisagem", 1180, 820, True),
             ("a9_retrato", 600, 1000, True), ("a9_paisagem", 1000, 600, True), ("a9mais_retrato", 800, 1280, True), ("a9mais_paisagem", 1280, 800, True), ("celular", 390, 844, True),
             ("minimo320", 320, 640, True), ("tablet901", 901, 1000, True), ("monitor1920", 1920, 1080, False)]

MEDIR = r"""(toque) => {
  const prob = [], doc = document.documentElement, vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && (!el.checkVisibility || el.checkVisibility()); }; // checkVisibility: ignora conteúdo de <details> fechado
  const lh = el => { const cs = getComputedStyle(el); return parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.45; };
  const raiz = document.querySelector('dialog[open]') || document.body;
  if ((window.__trans || 0) > 1) prob.push('tabela larga no instante da inserção (' + window.__trans + 'px)'); window.__trans = 0;
  if (doc.scrollWidth - doc.clientWidth > 1) prob.push('página com rolagem lateral de ' + (doc.scrollWidth - doc.clientWidth) + 'px');
  raiz.querySelectorAll('.tabela-rolagem').forEach(t => { if (vis(t) && t.scrollWidth - t.clientWidth > 1) prob.push('tabela com rolagem lateral de ' + (t.scrollWidth - t.clientWidth) + 'px'); });
  raiz.querySelectorAll('button, a.botao, select, input:not([type=checkbox]):not([type=radio]):not([type=file]):not(.oculto)').forEach(b => {
    if (!vis(b)) return; const r = b.getBoundingClientRect();
    if (b.tagName === 'BUTTON' && !b.hasAttribute('data-multilinha') && r.height > Math.max(52, lh(b) * 2.2)) prob.push('botão quebrado: "' + b.textContent.trim().slice(0, 30) + '"');
    if (toque && r.height < 40) prob.push('alvo de toque pequeno (' + Math.round(r.height) + 'px): ' + b.tagName.toLowerCase() + ' "' + (b.textContent || b.value || '').trim().slice(0, 25) + '"');
  });
  const padrao = /^(\d{2}\/\d{2}\/\d{4}( \d{2}:\d{2})?|\d{2}:\d{2}|AM-\d{4}-\d{6}|\d+([.,]\d+)?\s?(%|h|dias?)|\d+ \/ \d+( dias)?)$/;
  const walker = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const vistos = new Set();
  while (walker.nextNode()) {
    const t = walker.currentNode.textContent.trim(); if (!t) continue;
    for (const m of walker.currentNode.textContent.matchAll(/\d{2}\/\d{2}\/\d{4}|AM-\d{4}-\d{6}/g)) { // posição no texto ORIGINAL do nó (não no aparado)
      const el = walker.currentNode.parentElement; if (vistos.has(el) || !vis(el)) continue; vistos.add(el);
      const rng = document.createRange(); rng.setStart(walker.currentNode, m.index); rng.setEnd(walker.currentNode, m.index + m[0].length);
      if (rng.getClientRects().length > 1) prob.push('quebrado: "' + m[0] + '"');
    }
    const el = walker.currentNode.parentElement;
    if (padrao.test(t) && vis(el) && !vistos.has(el)) { vistos.add(el); const rng = document.createRange(); rng.selectNodeContents(walker.currentNode); if ([...rng.getClientRects()].length > 1) prob.push('quebrado: "' + t + '"'); }
  }
  // Contraste WCAG AA: 4,5:1 (texto normal) ou 3:1 (≥ 18,66 px negrito / 24 px).
  const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
  const fundo = el => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] > .5)) return c; } return [255, 255, 255]; };
  raiz.querySelectorAll('.selo, .muted, .detalhe, th, button, a, label, .kpi-rotulo, .aviso, nav.lateral a').forEach(el => {
    if (!vis(el) || !el.textContent.trim() || el.disabled) return;
    const cs = getComputedStyle(el), a = lum(rgb(cs.color)), b = lum(fundo(el)), razao = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    const grande = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
    if (razao < (grande ? 3 : 4.5)) prob.push('contraste ' + razao.toFixed(2) + ':1 em ' + el.tagName.toLowerCase() + '.' + (el.className || '') + ' "' + el.textContent.trim().slice(0, 25) + '"');
  });
  if (toque) raiz.querySelectorAll('td a, .linha-acoes > a, nav.lateral a').forEach(a => { if (vis(a) && a.getBoundingClientRect().height < 40) prob.push('link pequeno para toque (' + Math.round(a.getBoundingClientRect().height) + 'px): "' + a.textContent.trim().slice(0, 25) + '"'); });
  return [...new Set(prob)];
}"""

# Observa, a cada lote de mutações (antes do ResizeObserver), se alguma tabela visível recém-inserida transborda.
TRANSITORIO = """window.__trans = 0; new MutationObserver(rs => { if (!rs.some(r => [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches?.('.tabela-rolagem') || n.querySelector?.('.tabela-rolagem'))))) return;
  for (const t of document.querySelectorAll('.tabela-rolagem')) if (t.offsetParent) window.__trans = Math.max(window.__trans, t.scrollWidth - t.clientWidth); }).observe(document, { childList: true, subtree: true });"""
TELAS = {"admin": ["painel", "alertas", "funcionarios", "ferias", "competencias", "equipes", "academia", "avaliacoes", "treinamentos", "agenda", "certificados", "comunicacao", "integracoes", "relatorios", "sistema", "academia_estrutura", "agenda?visao=grade",
                   "evolution", "coletivo", "lideranca", "evolution_config", "desenvolvimento", "academia_matriz", "sistema/backup", "implantacao"],
         "gerente1": ["painel", "funcionarios", "ferias", "avaliacoes", "agenda", "evolution", "lideranca", "coletivo", "academia_estrutura", "agenda?visao=grade", "desenvolvimento"], "avaliador": ["painel", "funcionarios", "avaliacoes", "coletivo"], "carla": ["meu", "aprender", "coletivo", "espelho"]}
# Telas reauditadas com o seletor global numa loja específica (o consolidado é o padrão do administrador).
TELAS_LOJA = ["painel", "funcionarios", "ferias", "evolution", "agenda"]
# Diálogos: (tela, texto do botão que abre)
DIALOGOS = [("funcionarios", "Novo funcionário"), ("ferias", "Programar"), ("academia", "Método de atendimento"), ("academia", "Checklist de observação"),
            ("certificados", "Emitir certificado"), ("certificados", "Livro de registro"), ("sistema", "Novo usuário"), ("agenda", "Nova atividade"), ("treinamentos", "Programar treinamento avulso"),
            ("academia_estrutura", "Importar estrutura nova (JSON)"), ("academia_estrutura", "Atualização pedagógica (v2)"), ("academia_estrutura", "Ver como funcionário"), ("academia_estrutura", "+ Trilha"), ("academia_matriz", "Nova regra")]
DIALOGOS_FUNC = ["Editar cadastro", "Registrar ausência", "Registrar evento", "Registrar nível de competência", "Avaliação prática (checklist)"]


def subir():
    env = {**os.environ, "BANCO": os.path.join(tempfile.mkdtemp(prefix="pm_ux_"), "demo.db")}
    proc = subprocess.Popen(["node", "--no-warnings", os.path.join(RAIZ, "plataforma", "servidor.js"), "--demo", "--porta", str(PORTA)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(100):
        try:
            urllib.request.urlopen(BASE + "/", timeout=1); return proc
        except Exception:
            time.sleep(0.15)
    proc.kill(); raise SystemExit("servidor não subiu")


def main():
    detalhar = "--detalhar" in sys.argv
    proc = subir(); problemas = {}; erros_js = []; verificacoes = 0
    def registrar(chave, lista):
        nonlocal verificacoes
        verificacoes += 1
        if lista: problemas.setdefault(chave, set()).update(lista)
    try:
        with sync_playwright() as p:
            nav = abrir_navegador(p)
            print(f"Navegador: {os.environ.get('NAVEGADOR', 'padrao')} {nav.browser_type.name} {nav.version}")
            for nome, w, h, toque in APARELHOS:
                for login, telas in TELAS.items():
                    if login != "admin" and nome not in ("notebook", "a9_retrato", "celular"): continue
                    ctx = nav.new_context(viewport={"width": w, "height": h}, has_touch=toque, is_mobile=toque and w < 700)
                    ctx.add_init_script(TRANSITORIO)
                    pg = ctx.new_page(); pg.on("pageerror", lambda e: erros_js.append(str(e)))
                    pg.goto(BASE + "/"); pg.fill("input[autocomplete=username]", login); pg.fill("input[type=password]", SENHAS[login]); pg.click("button[type=submit]")
                    pg.wait_for_selector("nav.lateral a", state="attached")
                    for t in telas:
                        pg.goto(f"{BASE}/#{t}"); pg.wait_for_function("() => !/Carregando/.test(document.querySelector('#conteudo')?.textContent || 'Carregando')", timeout=10000); pg.wait_for_timeout(150)
                        registrar(f"{nome} • {login} • #{t}", pg.evaluate(MEDIR, toque))
                    if login == "admin":
                        pg.goto(f"{BASE}/#painel"); pg.wait_for_selector("#seletor-loja"); pg.select_option("#seletor-loja", index=2); pg.wait_for_timeout(300)
                        for t in TELAS_LOJA:
                            pg.goto(f"{BASE}/#{t}"); pg.wait_for_function("() => !/Carregando/.test(document.querySelector('#conteudo')?.textContent || 'Carregando')", timeout=10000); pg.wait_for_timeout(150)
                            registrar(f"{nome} • admin (Loja 2) • #{t}", pg.evaluate(MEDIR, toque))
                        pg.select_option("#seletor-loja", index=0); pg.wait_for_timeout(300)
                        for t, rot in DIALOGOS:
                            pg.goto(f"{BASE}/#{t}"); pg.wait_for_function("() => !/Carregando/.test(document.querySelector('#conteudo')?.textContent || 'Carregando')"); pg.wait_for_timeout(100)
                            pg.click(f"#conteudo button:has-text('{rot}') >> nth=0"); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(400)
                            registrar(f"{nome} • diálogo {rot}", pg.evaluate(MEDIR, toque)); pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
                        pg.goto(f"{BASE}/#funcionarios"); pg.wait_for_selector("tr.clicavel"); pg.click("tr.clicavel >> nth=2"); pg.wait_for_selector("h2:has-text('Competências')")
                        registrar(f"{nome} • admin • detalhe do funcionário", pg.evaluate(MEDIR, toque))
                        for rot in DIALOGOS_FUNC:
                            pg.click(f"#conteudo button:has-text('{rot}') >> nth=0"); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(400)
                            registrar(f"{nome} • diálogo {rot}", pg.evaluate(MEDIR, toque)); pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
                    ctx.close()
                # Login, quiosque (entrada) e validação pública.
                ctx = nav.new_context(viewport={"width": w, "height": h}, has_touch=toque); pg = ctx.new_page(); pg.on("pageerror", lambda e: erros_js.append(str(e)))
                for url, rot in [("/", "login"), ("/avaliacao", "quiosque (entrada)"), ("/validar/inexistente-000000000000000", "validação")]:
                    pg.goto(BASE + url); pg.wait_for_timeout(500); registrar(f"{nome} • {rot}", pg.evaluate(MEDIR, toque))
                ctx.close()
            nav.close()
    finally:
        proc.kill()
    falhas = sum(len(v) for v in problemas.values())
    for k in sorted(problemas):
        print(f"✖ {k}")
        for x in sorted(problemas[k])[: (99 if detalhar else 6)]: print("    -", x)
    if erros_js: print("✖ erros de JavaScript:", erros_js[:5])
    print(f"\n{verificacoes} telas/diálogos auditados em {len(APARELHOS)} aparelhos; {falhas} problema(s){' + erros JS' if erros_js else ''}")
    sys.exit(1 if falhas or erros_js else 0)


if __name__ == "__main__":
    main()
