"""E2E da Plataforma Mundial no navegador (base de demonstração temporária, dados fictícios).

Sobe `node plataforma/servidor.js --demo` com um banco temporário, percorre todas as telas
com cada perfil, executa o fluxo completo do quiosque, valida um certificado e confere
rolagem horizontal em celular, tablet e PC.
"""
import os, sys, re, time, tempfile, subprocess, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import RAIZ, CAPTURAS, abrir_navegador
from playwright.sync_api import sync_playwright

PORTA = int(os.environ.get("PLATAFORMA_PORTA", "8790"))
BASE = f"http://127.0.0.1:{PORTA}"
SENHAS = {"admin": "demo-admin-2026", "gerente1": "demo-gerente-2026", "avaliador": "demo-avaliador-2026", "carla": "demo-func-2026"}
falhas, ok = [], 0
LOG = []


def checar(cond, nome):
    global ok
    if cond:
        ok += 1
        print("  ✔", nome)
    else:
        falhas.append(nome)
        print("  ✖", nome)


def subir():
    pasta = tempfile.mkdtemp(prefix="pm_e2e_")
    env = {**os.environ, "BANCO": os.path.join(pasta, "demo.db")}
    proc = subprocess.Popen(["node", "--no-warnings", os.path.join(RAIZ, "plataforma", "servidor.js"), "--demo", "--porta", str(PORTA)], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(100):
        try:
            urllib.request.urlopen(BASE + "/", timeout=1)
            return proc
        except Exception:
            time.sleep(0.15)
    proc.kill()
    raise SystemExit("Servidor não subiu: " + proc.stdout.read().decode("utf-8", "replace"))


def entrar(pg, login):
    pg.goto(BASE + "/")
    pg.fill("input[autocomplete=username]", login)
    pg.fill("input[type=password]", SENHAS[login])
    pg.click("button[type=submit]")
    pg.wait_for_selector("nav.lateral a", state="attached", timeout=8000)


def percorrer(pg, perfil):
    ids = pg.eval_on_selector_all("nav.lateral a", "els => els.map(e => e.dataset.id)")
    for i in ids:
        pg.goto(f"{BASE}/#{i}")
        pg.wait_for_function("() => !document.querySelector('#conteudo p.muted') || document.querySelector('#conteudo').children.length > 1 || !/Carregando/.test(document.querySelector('#conteudo').textContent)", timeout=8000)
        erro = pg.query_selector("#conteudo .aviso.erro:not(.alerta-cobertura)")  # alertas de cobertura são dados, não erro de tela
        checar(erro is None, f"[{perfil}] tela {i} sem erro" + (f" ({erro.inner_text()[:120]})" if erro else ""))
    return ids


def main():
    proc = subir()
    try:
        with sync_playwright() as p:
            nav = abrir_navegador(p)
            print(f"Navegador: {os.environ.get('NAVEGADOR', 'padrao')} {nav.browser_type.name} {nav.version}")
            erros_console = []
            ctx = nav.new_context(viewport={"width": 1366, "height": 860})
            pg = ctx.new_page()
            pg.on("console", lambda m: erros_console.append(m.text) if m.type == "error" and "status of 401" not in m.text else None)
            pg.on("pageerror", lambda e: erros_console.append(str(e)))

            print("Administração")
            entrar(pg, "admin")
            checar(pg.is_visible(".demo-faixa"), "faixa de DEMONSTRAÇÃO visível")
            checar("RC1" in pg.inner_text(".selo-versao"), "selo da versão (1.0 RC1) no cabeçalho")
            checar("Academia 2.4" in (pg.text_content(".selo-academia") or "") and "1.0 RC1" in (pg.get_attribute(".selo-academia", "title") or ""), "selo da Academia 2.4 (homologação) sem alterar a versão oficial 1.0 RC1")
            ids = percorrer(pg, "admin")
            checar(len(ids) >= 13, f"admin vê os módulos ({len(ids)})")
            pg.goto(BASE + "/#painel"); pg.wait_for_selector(".kpi")
            pg.screenshot(path=os.path.join(CAPTURAS, "plataforma_painel.png"), full_page=True)
            # Detalhe de funcionário e simulação de férias.
            pg.goto(BASE + "/#ferias"); pg.wait_for_selector("table")
            botao = pg.query_selector("button:has-text('Programar')")
            checar(botao is not None, "há períodos com saldo para programar")
            if botao:
                botao.click(); pg.wait_for_selector("dialog[open]")
                pg.fill("dialog input[type=date]", "2026-12-24"); pg.dispatch_event("dialog input[type=date]", "change")
                try:
                    pg.wait_for_selector("dialog .aviso.erro:has-text('véspera')", timeout=8000)
                    recusou = True
                except Exception:
                    recusou = False
                checar(recusou, "simulação recusa início na véspera de feriado (art. 134, §3º)")
                pg.click("dialog button:has-text('Fechar')")
            pg.goto(BASE + "/#funcionarios"); pg.wait_for_selector("tr.clicavel")
            pg.click("tr.clicavel >> nth=0"); pg.wait_for_selector("h2:has-text('Competências')", timeout=8000)
            checar(pg.query_selector("#conteudo .aviso.erro") is None, "detalhe do funcionário abre")
            pg.screenshot(path=os.path.join(CAPTURAS, "plataforma_funcionario.png"), full_page=True)
            # Academia: questão com gabarito visível só aqui (gestão).
            pg.goto(BASE + "/#academia"); pg.wait_for_selector("tr.clicavel")
            checar(pg.locator("tr.clicavel").count() >= 80, "banco de atendimento listado")
            pg.goto(BASE + "/#academia_prontidao"); pg.wait_for_selector("#conteudo h1:has-text('Prontidão da Academia')", timeout=10000)  # espera a tela nova (não o h2 da anterior)
            checar("Prontidão" in pg.inner_text("#conteudo") and pg.query_selector("#conteudo .aviso.erro") is None, "prontidão da Academia abre (somente leitura) para a administração")
            # Academia 2.4: acompanhamento da equipe e acessos em lote (folha de primeiro acesso).
            pg.goto(BASE + "/#acompanhamento"); pg.wait_for_selector("#conteudo h1:has-text('Acompanhamento da equipe')", timeout=8000)
            checar("Ciclo trimestral" in pg.inner_text("#conteudo") and pg.query_selector("#conteudo .aviso.erro") is None, "acompanhamento da equipe: ciclo trimestral e ação principal de cada pessoa")
            if pg.query_selector("#conteudo button:has-text('Ver jornada')"):
                pg.click("#conteudo button:has-text('Ver jornada') >> nth=0"); pg.wait_for_selector("dialog[open] h2:has-text('Linha do tempo')", timeout=8000)
                checar("Visão da administração" in pg.inner_text("dialog[open]"), "jornada: a administração recebe a visão completa")
                pg.click("dialog[open] button:has-text('Fechar')")
            pg.goto(BASE + "/#sistema"); pg.wait_for_selector("button:has-text('Criar acessos dos funcionários')")
            pg.click("button:has-text('Criar acessos dos funcionários')")
            try:
                pg.wait_for_selector("dialog[open] h2:has-text('Criar acessos')", timeout=5000); abriu = True
            except Exception:
                abriu = False
            if abriu:
                # Seleção por cargo: escolhe o primeiro cargo, desmarca todos e marca só uma pessoa.
                pg.select_option("dialog[open] select[aria-label='Cargo']", index=1)
                checar("selecionado(s)" in pg.inner_text("dialog[open]"), "acessos em lote: seleção por cargo")
                pg.click("dialog[open] button:has-text('Desmarcar todos')")
                pg.locator("dialog[open] input[type=checkbox]").first.check()
                pg.click("dialog[open] button:has-text('Criar acessos')"); pg.wait_for_selector("h1:has-text('Folha de primeiro acesso')", timeout=8000)
                senha_folha = pg.inner_text(".folha-acesso p:has-text('Senha provisória') .codigo").strip()
                checar(pg.locator(".folha-acesso").count() == 1 and senha_folha.isdigit() and len(senha_folha) == 4, "acessos em lote: folha de primeiro acesso com login e senha provisória de 4 números")
                # Primeiro acesso real pela tela de login (defeito encontrado em 12/12/2026: a troca obrigatória travava no login).
                login_folha = pg.inner_text(".folha-acesso p:has-text('Login') .codigo").strip()
                ctx_novo = nav.new_context(viewport={"width": 390, "height": 800}); pn = ctx_novo.new_page()
                pn.goto(BASE + "/"); pn.fill("input[autocomplete=username]", login_folha); pn.fill("input[type=password]", senha_folha); pn.click("button[type=submit]")
                pn.wait_for_selector("h1:has-text('Defina sua senha')", timeout=8000)
                novas = pn.locator("input[autocomplete=new-password]"); novas.nth(0).fill("5937"); novas.nth(1).fill("5937"); pn.click("button:has-text('Salvar e entrar')")
                pn.wait_for_selector("[role=alert].erro", timeout=5000)
                novas.nth(0).fill("PrimeiroAcesso2026x"); novas.nth(1).fill("PrimeiroAcesso2026x"); pn.click("button:has-text('Salvar e entrar')")
                pn.wait_for_selector("nav.lateral a", state="attached", timeout=8000)
                checar(True, "primeiro acesso: tela 'Defina sua senha', recusa 4 números e entra com a senha nova")
                ctx_novo.close()
            else:
                checar(pg.is_visible(".toast"), "acessos em lote: todos já têm login (aviso)")
            # Certificado e validação pública.
            pg.goto(BASE + "/#certificados"); pg.wait_for_selector("a:has-text('PDF')")
            resp = ctx.request.get(BASE + pg.get_attribute("a:has-text('PDF') >> nth=0", "href"))
            checar(resp.ok and resp.body()[:5] == b"%PDF-", "PDF do certificado baixa")
            ctx.close()

            print("Gerente (Loja 1)")
            ctx = nav.new_context(viewport={"width": 1024, "height": 768}); pg = ctx.new_page()
            pg.on("pageerror", lambda e: erros_console.append(str(e)))
            entrar(pg, "gerente1")
            ids = percorrer(pg, "gerente")
            checar("sistema" not in ids and "comunicacao" not in ids, "gerente não vê usuários/sistema nem comunicação")
            pg.goto(BASE + "/#funcionarios"); pg.wait_for_selector("tr.clicavel")
            checar("Loja 2" not in pg.inner_text("#conteudo"), "gerente só lista a própria loja")
            # Gera prova + código de acesso para a Carla.
            pg.goto(BASE + "/#avaliacoes"); pg.wait_for_selector("#conteudo select")
            carla = pg.eval_on_selector("#conteudo select", "s => [...s.options].find(o => o.text === 'Carla Demo').value")
            pg.select_option("#conteudo select >> nth=0", carla)
            pg.click("button:has-text('Gerar prova e código')"); pg.wait_for_selector("dialog[open] .kpi")
            codigo = re.sub(r"\D", "", pg.inner_text("dialog .kpi"))
            checar(len(codigo) == 8, "código de 8 dígitos gerado")
            ctx.close()

            print("Quiosque (tablet)")
            ctx = nav.new_context(viewport={"width": 800, "height": 1280}, has_touch=True); pg = ctx.new_page()
            pg.on("pageerror", lambda e: erros_console.append(str(e)))
            pg.on("request", lambda r: LOG.append(r.method + " " + r.url.split("/api/")[-1]) if "/api/" in r.url else None)
            pg.goto(BASE + "/avaliacao")
            pg.fill("input[autocomplete=one-time-code]", codigo)
            pg.fill("input[type=password]", SENHAS["carla"])
            pg.click("button[type=submit]")
            pg.wait_for_selector("h2:has-text('Autoavaliação')", timeout=8000)
            checar(True, "quiosque abre na autoavaliação")
            for card in pg.query_selector_all(".cartao:has(.escala)"):
                card.query_selector(".escala button >> nth=2").click()
            pg.click("button:has-text('Salvar e continuar')")
            pg.wait_for_selector("button:has-text('Iniciar prova')"); pg.click("button:has-text('Iniciar prova')")
            pg.wait_for_selector(".alternativa")
            html = pg.content()
            checar("gabarito" not in html and "justificativa" not in html, "página da prova não contém gabarito")
            total = pg.locator(".progresso button").count()
            for i in range(total):
                pg.click(".alternativa >> nth=0")
                try:
                    pg.wait_for_selector(f".progresso button:nth-child({i + 1}).respondida", timeout=6000)
                except Exception:
                    print("    DEPURAÇÃO questão", i + 1, "| toast:", pg.inner_text(".toast") if pg.query_selector(".toast") else "-", "| tela:", pg.inner_text("main")[:300].replace(chr(10), " / "))
                    raise
                if i < total - 1:
                    pg.click("button:text-is('Próxima →')")
                    try:
                        pg.wait_for_selector(f"strong:has-text('Questão {i + 2} de')", timeout=5000)
                    except Exception:
                        print("    DEPURAÇÃO próxima", i + 2, "| tela:", pg.inner_text("main")[:120].replace(chr(10), " / "), "| log:", LOG[-6:])
                        raise
            pg.screenshot(path=os.path.join(CAPTURAS, "plataforma_quiosque.png"))
            pg.once("dialog", lambda d: d.accept())
            pg.click("button:text-is('Finalizar prova')")
            pg.wait_for_selector("h1:has-text('Prova finalizada')", timeout=8000)
            checar(pg.locator(".kpi").count() == 1, "resultado exibido após finalizar")
            pg.screenshot(path=os.path.join(CAPTURAS, "plataforma_resultado.png"), full_page=True)
            pg.click("button:has-text('Encerrar')"); pg.wait_for_selector("input[autocomplete=one-time-code]")
            checar(True, "sessão do quiosque encerrada")
            ctx.close()

            print("Funcionária (celular)")
            ctx = nav.new_context(viewport={"width": 375, "height": 740}, is_mobile=True, has_touch=True); pg = ctx.new_page()
            pg.on("pageerror", lambda e: erros_console.append(str(e)))
            pg.goto(BASE + "/")
            pg.fill("input[autocomplete=username]", "carla"); pg.fill("input[type=password]", SENHAS["carla"]); pg.click("button[type=submit]")
            pg.wait_for_selector("h1:has-text('Passaporte')", timeout=8000)
            checar(pg.query_selector("#conteudo .aviso.erro") is None, "passaporte abre no celular")
            checar("%" in pg.inner_text("#conteudo"), "passaporte mostra o resultado da prova")
            larg = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            checar(larg <= 1, f"sem rolagem horizontal no celular ({larg}px)")
            pg.screenshot(path=os.path.join(CAPTURAS, "plataforma_passaporte_celular.png"), full_page=True)
            r = ctx.request.get(BASE + "/api/funcionarios")
            checar(r.status == 403, "funcionária não acessa lista de funcionários pela API")
            ctx.close()

            print("Validação pública")
            ctx = nav.new_context(); pg = ctx.new_page()
            token = None
            for linha in proc_tokens():
                token = linha
            pg.goto(f"{BASE}/validar/{token}"); pg.wait_for_selector("h1")
            checar("válido" in pg.inner_text("h1").lower(), "página de validação confirma certificado")
            pg.goto(f"{BASE}/validar/inexistente-0000000000000"); pg.wait_for_selector("h1:has-text('não encontrado')")
            checar(True, "token inexistente informa não encontrado")
            ctx.close()

            print("Responsividade")
            for w, hgt in [(320, 640), (768, 1024), (1920, 1080)]:
                ctx = nav.new_context(viewport={"width": w, "height": hgt}); pg = ctx.new_page()
                entrar(pg, "admin")
                for tela in ["painel", "ferias", "academia", "competencias"]:
                    pg.goto(f"{BASE}/#{tela}"); pg.wait_for_timeout(400)
                    larg = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                    checar(larg <= 1, f"{w}px #{tela} sem rolagem horizontal da página ({larg}px)")
                ctx.close()

            print("Tela de férias (layout)")
            for w, hgt in [(390, 844), (768, 1024), (1024, 768), (1366, 768)]:
                ctx = nav.new_context(viewport={"width": w, "height": hgt}); pg = ctx.new_page()
                entrar(pg, "admin"); pg.goto(f"{BASE}/#ferias"); pg.wait_for_selector(".alternar-modo"); pg.wait_for_selector(".tabela-rolagem .botao-acao", state="attached"); pg.wait_for_timeout(600)
                m = pg.evaluate("""() => {
                  const lh = el => parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.45;
                  const bot = [...document.querySelectorAll('.botao-acao')], t = document.querySelector('.tabela-rolagem');
                  return { botaoQuebrado: bot.filter(b => b.getBoundingClientRect().height > 50).length, botaoEstreito: bot.filter(b => b.getBoundingClientRect().width < 110).length,
                           dataQuebrada: [...document.querySelectorAll('.data')].filter(d => d.getBoundingClientRect().height > lh(d) * 1.5).length,
                           rolagem: t.scrollWidth - t.clientWidth, selos: document.querySelectorAll('.col-status .selo').length };
                }""")
                checar(m["botaoQuebrado"] == 0 and m["botaoEstreito"] == 0, f"férias {w}px: botão Programar em uma linha e ≥110px")
                checar(m["dataQuebrada"] == 0, f"férias {w}px: nenhuma data quebrada")
                checar(m["rolagem"] <= 1, f"férias {w}px: sem rolagem lateral da tabela ({m['rolagem']}px)")
                checar(m["selos"] > 0, f"férias {w}px: situação em selos compactos")
                ctx.close()

            print("Seletor global de estabelecimento e Mundial Evolution")
            for w, hgt in [(320, 640), (390, 844), (768, 1024), (901, 1000), (1024, 768), (1280, 800), (1366, 768), (1920, 1080)]:
                ctx = nav.new_context(viewport={"width": w, "height": hgt}); pg = ctx.new_page()
                entrar(pg, "admin"); pg.goto(f"{BASE}/#ferias"); pg.wait_for_selector("#seletor-loja")
                pg.wait_for_selector(".alternar-modo"); pg.wait_for_selector("details.bloco-loja"); pg.wait_for_timeout(300); consol = pg.locator("details.bloco-loja").count()
                pg.select_option("#seletor-loja", label="Loja 2"); pg.wait_for_selector("h1 .visao-loja:text-is('Loja 2')")
                nomes = pg.evaluate("() => [...document.querySelectorAll('#conteudo a[href^=\"#funcionarios/\"]')].map(a => a.textContent)")
                pg.reload(); pg.wait_for_selector("h1 .visao-loja:text-is('Loja 2')")
                persistiu = pg.eval_on_selector("#seletor-loja", "s => s.options[s.selectedIndex].text") == "Loja 2"
                pg.goto(f"{BASE}/#evolution"); pg.wait_for_selector(".evo-loja")
                evo_lojas = pg.locator(".grade-lojas").first.locator(".evo-loja h3").all_text_contents()
                larg = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                pg.select_option("#seletor-loja", index=0); pg.wait_for_timeout(300)
                checar(consol == 2, f"{w}px: férias consolidadas em blocos por loja")
                checar(nomes and "Carla Demo" not in nomes and "Marcos Demo" in nomes, f"{w}px: Loja 2 mostra só a Loja 2")
                checar(persistiu, f"{w}px: seleção da loja persiste após recarregar")
                checar(evo_lojas == ["Equipe Loja 2"], f"{w}px: Evolution filtrado pela loja selecionada")
                checar(larg <= 1, f"{w}px: sem rolagem lateral com o seletor ({larg}px)")
                ctx.close()
            ctx = nav.new_context(viewport={"width": 1366, "height": 900}); pg = ctx.new_page()
            entrar(pg, "admin"); pg.goto(f"{BASE}/#evolution"); pg.wait_for_selector(".missao-mundial")
            checar("Juntos Somos Mais Fortes, Unidos Somos Invencíveis" in pg.inner_text(".missao-mundial"), "Missão Mundial com o lema aprovado")
            checar(pg.locator(".medalha").count() == 12, "galeria com as 12 medalhas")
            checar(pg.locator(".trofeu").count() == 6, "6 categorias de reconhecimento")
            # BETA 0.3: histórico do IEM, Marco Zero, fechamentos e linha do tempo funcional.
            pg.wait_for_selector(".grafico-svg path"); pg.wait_for_selector(".secao-marco-zero table")
            checar(pg.locator(".grafico-svg path").count() >= 3, "histórico do IEM: linhas das lojas e consolidado")
            checar("Meta institucional (90)" in pg.inner_text(".legenda-grafico"), "histórico: meta institucional na legenda")
            checar(pg.locator(".grafico-svg .marca-metodologia").count() >= 1, "histórico: mudança de metodologia sinalizada")
            pg.locator(".grafico-svg").scroll_into_view_if_needed(); box = pg.locator(".grafico-svg").bounding_box(); pg.mouse.move(box["x"] + box["width"] * .6, box["y"] + box["height"] / 2); pg.wait_for_timeout(200)
            checar(pg.locator(".grafico-dica:not([hidden])").count() == 1, "histórico: dica ao passar o cursor")
            for ag in ["trimestral", "semestral", "anual", "marco_zero"]:
                pg.select_option(".secao-historico select", ag); pg.wait_for_timeout(500)
                checar(pg.locator(".grafico-svg path").count() >= 1, f"histórico: agregação {ag}")
            checar("Mundial (consolidado)" in pg.inner_text(".secao-marco-zero"), "Marco Zero: visão consolidada e por loja")
            pg.goto(f"{BASE}/#evolution_config"); pg.wait_for_selector("text=Fechamentos mensais do IEM")
            conferir = pg.locator("section.cartao", has_text="Fechamentos mensais").locator("button:has-text('Conferir')")
            try:
                conferir.first.wait_for(timeout=8000)  # a lista de fechamentos carrega depois do título
            except Exception:
                pass
            checar(conferir.count() >= 1, "fechamentos mensais com conferência")
            fid = pg.evaluate("fetch('/api/funcionarios').then(r=>r.json()).then(l=>l.find(f=>f.nome==='Ulisses Demo').id)")
            pg.goto(f"{BASE}/#funcionarios/{fid}"); pg.wait_for_selector(".linha-tempo .lt-item")
            txt = pg.inner_text(".linha-tempo")
            checar(all(t in txt for t in ["Admissão", "Desligamento", "Readmissão"]), "linha do tempo funcional (admissão, desligamento, readmissão)")
            pg.goto(f"{BASE}/#coletivo"); pg.wait_for_selector(".coletivo-loja")
            checar("Demo" not in pg.inner_text("#conteudo"), "painel coletivo sem nomes de pessoas")
            # BETA 0.4: navegação, indicadores clicáveis, nomenclatura Equipe, Missão Mundial A×B, central de treinamentos, mapa e comparativos.
            checar(pg.locator("button:has-text('Tela cheia')").count() == 1 and "atualiza a cada 5 min" in pg.inner_text("#conteudo"), "coletivo: tela cheia e atualização periódica")
            pg.goto(f"{BASE}/#painel"); pg.wait_for_selector(".kpi-atalho")
            checar(pg.locator(".missao-mundial.compacta").count() == 1 and "Objetivos cumpridos" in pg.inner_text(".missao-mundial.compacta") and "Avanço em direção às metas" in pg.inner_text(".missao-mundial.compacta"), "painel: Missão Mundial com objetivos (A) e avanço (B) separados")
            pg.evaluate("window.scrollTo(0, 600)"); pg.locator(".kpi-atalho").first.click(); pg.wait_for_timeout(800)
            checar(pg.evaluate("location.hash") != "#painel", "painel: indicador clicável abre a tela correspondente")
            checar(pg.evaluate("window.scrollY") < 5, "troca de módulo volta ao topo")
            corpo_menu = pg.locator("nav .grupo").first; corpo_menu.click(); pg.wait_for_timeout(200)
            checar(corpo_menu.get_attribute("aria-expanded") == "false", "menu: categoria recolhível")
            corpo_menu.click(); pg.click(".menu-alternar"); pg.wait_for_timeout(200)
            checar(pg.evaluate("document.body.classList.contains('menu-compacto')"), "menu: barra lateral recolhível")
            pg.reload(); pg.wait_for_selector(".menu-alternar")
            checar(pg.evaluate("document.body.classList.contains('menu-compacto')"), "menu: preferência de recolhimento persistida")
            pg.click(".menu-alternar")
            nav_txt = pg.inner_text("nav")
            checar("Equipes de almoço" in nav_txt and "Times de almoço" not in nav_txt, "nomenclatura: Equipes de almoço")
            pg.goto(f"{BASE}/#equipes"); pg.wait_for_selector(".equipe-faixa")
            t = pg.inner_text("#conteudo")
            checar("Equipe A na loja" in t and "Teórica" in t and "Efetiva" in t and "Time 1" not in t, "equipes: comparativo A×B teórico × efetivo")
            checar("Aprovar e aplicar" in t and "não garante presença da gerência" in t, "equipes: aprovação da gerência e cobertura apresentada como teórica")
            pg.goto(f"{BASE}/#competencias"); pg.wait_for_selector(".mapa-linha")
            for o in ["deficiencia", "autonomia", "nao_avaliados", "alfabetica", "segmento", "risco"]:
                pg.select_option("select[aria-label='Ordenar por']", o); pg.wait_for_timeout(100)
            checar(pg.locator(".mapa-barra .seg").count() > 0, "matriz: mapa com barras segmentadas")
            pg.locator(".mapa-linha").first.click(); pg.wait_for_selector("dialog[open]")
            checar("Autônomos" in pg.inner_text("dialog[open]"), "matriz: detalhe ao clicar")
            pg.keyboard.press("Escape")
            pg.goto(f"{BASE}/#treinamentos"); pg.wait_for_selector(".fluxo-treino")
            checar(pg.locator(".fluxo-treino li").count() == 6, "central de treinamentos: fluxo em 6 etapas")
            checar(pg.locator(".treino-card").count() >= 1, "central: necessidades com sugestão de modalidade")
            pg.select_option("select[aria-label='Modalidade']", "entre_lojas"); pg.wait_for_timeout(200)
            checar(all("Entre lojas" in x for x in pg.locator(".treino-card").all_inner_texts()), "central: filtro por modalidade")
            pg.select_option("select[aria-label='Modalidade']", ""); pg.locator(".treino-card button.primario").first.click(); pg.wait_for_selector("dialog[open] .lista-marcar")
            pg.locator("dialog[open] button.primario").click()
            try: pg.wait_for_function("() => !document.querySelector('dialog[open]') || document.querySelector('dialog[open] .aviso.erro')", timeout=10000)
            except Exception: pass
            checar(pg.locator("dialog[open]").count() == 0 or pg.locator("dialog[open] .aviso.erro").count() == 1, "central: programar responde (agenda ou explica a falta de horário)")
            if pg.locator("dialog[open]").count(): pg.keyboard.press("Escape")
            pg.goto(f"{BASE}/#ferias"); pg.wait_for_selector(".alternar-modo")
            pg.click(".alternar-modo button:has-text('Cartões')"); pg.wait_for_timeout(800)
            checar(pg.locator(".tabela-rolagem.modo-cartao").count() == pg.locator(".tabela-rolagem").count(), "férias: modo cartões")
            pg.reload(); pg.wait_for_selector(".alternar-modo")
            checar(pg.locator(".alternar-modo button.ativo").inner_text() == "Cartões", "férias: preferência de exibição salva")
            pg.click(".alternar-modo button:has-text('Automático')"); pg.wait_for_timeout(500)
            # BETA 0.5: Agenda Mundial, integração com a escala, horários, parâmetros e identidade dos certificados.
            pg.goto(f"{BASE}/#agenda"); pg.wait_for_selector(".agenda-semana")
            checar(pg.locator(".agenda-semana .ag-col").count() == 7, "agenda: visão semanal com 7 dias")
            checar(pg.locator(".faixa-escala .aviso").count() >= 2, "agenda: situação da escala por loja (data/origem ou limitação)")
            pg.click(".agenda-barra .alternar-modo button:has-text('Mensal')"); pg.wait_for_selector(".agenda-mes")
            checar(pg.locator(".agenda-mes .ag-cel").count() >= 28, "agenda: visão mensal")
            pg.click(".agenda-barra button:has-text('›')"); pg.wait_for_timeout(600)
            pg.click(".agenda-barra .alternar-modo button:has-text('Diária')"); pg.wait_for_selector(".agenda-corpo .agenda-dia, .agenda-corpo p.muted", timeout=5000)
            checar(pg.locator(".agenda-barra .alternar-modo button[aria-pressed='true']").inner_text() == "Diária", "agenda: visão diária")
            pg.click(".agenda-barra button:has-text('Hoje')"); pg.click(".agenda-barra .alternar-modo button:has-text('Semanal')"); pg.wait_for_selector(".agenda-semana")
            pend = pg.locator(".lista-pendencias button.link")
            if pend.count():
                pend.first.click(); pg.wait_for_selector("dialog[open]")
                checar("Participantes" in pg.inner_text("dialog[open]"), "agenda: detalhe da atividade com participantes")
                pg.keyboard.press("Escape")
            pg.click("button:has-text('Nova atividade')"); pg.wait_for_selector("dialog[open] .lista-marcar")
            pg.locator("dialog[open] .lista-marcar input").first.check()
            pg.click("dialog[open] button:has-text('Sugerir horário')"); pg.wait_for_timeout(2500)
            checar(pg.locator("dialog[open] .disp-painel, dialog[open] .aviso").count() >= 1, "agenda: sugestão de horário com disponibilidade")
            pg.keyboard.press("Escape")
            for d in pg.locator("details.evo-detalhes").all(): d.evaluate("e => e.open = true")
            pg.wait_for_timeout(1500)
            checar("Provisório" in pg.inner_text(".agenda-corpo ~ *, body"), "agenda: horários de almoço com situação provisória")
            checar(pg.locator(".param-grade .param-linha").count() >= 7, "agenda: parâmetros provisórios editáveis")
            pg.goto(f"{BASE}/#integracoes"); pg.wait_for_selector("text=integração de leitura")
            txt = pg.inner_text("body")
            checar("importada em" in txt and "Versão da escala" in txt and "Fonte conferida" in txt, "integrações: escala com data, origem, versão e conferência da fonte")
            # BETA 0.6: sincronização semiautomática (sem pasta na demonstração) e DSR × segundo dia de folga.
            checar("sincronização semiautomática" in txt and "Pasta de sincronização não configurada" in txt, "integrações: sincronização semiautomática sem presumir automação")
            checar(pg.locator(".legenda-descansos .desc-dsr").count() >= 1 and pg.locator(".legenda-descansos .desc-segunda").count() >= 1 and "Não identificadas" in txt, "integrações: DSR, segundo dia de folga e não identificadas distintos")
            pg.locator("summary:has-text('Folgas a classificar')").first.click(); pg.locator("button:has-text('Classificar')").first.click(); pg.wait_for_selector("dialog[open]")
            pg.fill("dialog[open] textarea", "Conferido com o escritório contábil (teste)."); pg.click("dialog[open] button:has-text('Registrar')"); pg.wait_for_timeout(1500)
            checar(pg.locator("dialog[open]").count() == 0 and "DSR: 1" in pg.inner_text("body"), "integrações: classificação humana de DSR registrada")
            pg.goto(f"{BASE}/#certificados"); pg.wait_for_selector(".grade-signatarios")
            checar(pg.locator(".grade-signatarios fieldset").count() == 3, "certificados: três signatários configuráveis")
            # BETA 0.6: grade horária semanal com detalhes; escala com descanso ao filtrar funcionário.
            pg.goto(f"{BASE}/#agenda"); pg.wait_for_selector(".agenda-barra")
            pg.click(".agenda-barra .alternar-modo button:has-text('Grade horária')"); pg.wait_for_selector(".grade-horaria")
            checar(pg.locator(".grade-horaria .grade-col").count() == 7, "agenda: grade horária com 7 dias")
            for _ in range(5):
                if pg.locator(".grade-bloco").count(): break
                pg.click(".agenda-barra button[aria-label='Próximo período']"); pg.wait_for_timeout(700)
            if pg.locator(".grade-bloco").count():
                pg.locator(".grade-bloco").first.click(); pg.wait_for_selector("dialog[open]")
                pg.wait_for_function("() => !/Verificando conflitos/.test(document.querySelector('dialog[open]')?.textContent || '')", timeout=10000)
                t = pg.inner_text("dialog[open]")
                checar("Duração" in t and "Participantes" in t and ("Situação agora" in t or "Verificado" in t or "realizad" in t.lower()), "agenda: detalhe com duração, participantes e verificação atual")
                pg.keyboard.press("Escape")
            else: checar(False, "agenda: grade com atividades nas próximas semanas")
            funcs = pg.eval_on_selector("select[aria-label='Funcionário']", "s => [...s.options].map(o => o.value).filter(Boolean)")
            pg.click(".agenda-barra button:has-text('Hoje')"); pg.wait_for_timeout(500)
            pg.select_option("select[aria-label='Funcionário']", funcs[0]); pg.wait_for_timeout(1500)
            checar(pg.locator(".agenda-corpo .dia-escala").count() >= 1, "agenda: escala do funcionário (trabalho/DSR/segundo dia de folga/não identificada) na grade")
            # BETA 0.6: Academia Mundial (estrutura, editor, versões, modelos e importação).
            pg.goto(f"{BASE}/#academia_estrutura"); pg.wait_for_selector(".acad-escolas")
            checar(pg.locator(".acad-escola").count() == 9, "academia: nove escolas")
            pg.click(".acad-escola:has-text('Escola de Atendimento')"); pg.wait_for_selector(".acad-arvore")
            pg.locator(".acad-no:has-text('Excelência')").first.click(); pg.wait_for_selector("#acad-detalhe h2")
            t = pg.inner_text("#acad-detalhe")
            checar("Materiais vinculados" in t and "Histórico de versões" in t and "Objetivos de aprendizagem" in t, "academia: editor com materiais, objetivos e versões")
            pg.click("button:has-text('Importar estrutura nova (JSON)')"); pg.wait_for_selector("dialog[open] textarea")
            pg.click("dialog[open] button:has-text('Validar (prévia)')"); pg.wait_for_selector("dialog[open] .aviso")
            checar("Prévia válida" in pg.inner_text("dialog[open]"), "academia: importação estruturada com prévia")
            pg.keyboard.press("Escape")
            # BETA 0.8: matriz pedagógica, backup e restauração, implantação e jornada padrão.
            pg.goto(f"{BASE}/#academia_matriz"); pg.wait_for_selector("h2:has-text('Regras vigentes')")
            t = pg.inner_text("#conteudo")
            checar("Não aplicável" in t and "Preliminar" in t and "Loja: Loja 1" in t, "matriz: regras preliminares, Mundial Home não aplicável na Loja 1")
            pg.click("button:has-text('Nova regra')"); pg.wait_for_selector("dialog[open] textarea")
            pg.fill("dialog[open] textarea", "curta"); pg.click("dialog[open] button:has-text('Criar regra')"); pg.wait_for_selector("dialog[open] .aviso.erro")
            checar("Justifique" in pg.inner_text("dialog[open]"), "matriz: justificativa obrigatória")
            pg.keyboard.press("Escape")
            pg.goto(f"{BASE}/#sistema/backup"); pg.wait_for_selector("button:has-text('Fazer backup agora')")
            pg.click("button:has-text('Fazer backup agora')"); pg.wait_for_selector("button:has-text('Testar restauração')", timeout=20000); pg.wait_for_timeout(1500)
            pg.locator("button:has-text('Validar')").first.click(); pg.wait_for_selector(".aviso.ok", timeout=20000)
            checar("hashes" in pg.inner_text("#conteudo"), "backup: backup cifrado criado e validado pela interface")
            pg.goto(f"{BASE}/#implantacao"); pg.wait_for_selector("h2:has-text('Calendário local')")
            t = pg.inner_text("#conteudo")
            checar("Etapas" in t and "Ambiente de demonstração" in t and "Ativar a operação real" not in t, "implantação: etapas ilustrativas; demonstração nunca ativa produção")
            pg.goto(f"{BASE}/#agenda"); pg.wait_for_selector("summary:has-text('Horários de almoço')")
            pg.click("summary:has-text('Horários de almoço')"); pg.wait_for_selector(".jp-barra", timeout=15000)
            checar(pg.locator(".jp-barra").count() == 2 and "Jornada padrão das semanas normais" in pg.inner_text("#conteudo"), "agenda: jornada padrão com barras das duas equipes")
            ctx.close()
            ctx = nav.new_context(viewport={"width": 820, "height": 1180}); pg = ctx.new_page()
            entrar(pg, "gerente1"); pg.goto(f"{BASE}/#painel"); pg.wait_for_selector("#seletor-loja")
            checar(pg.eval_on_selector("#seletor-loja", "s => s.disabled && s.options.length === 1"), "gerente: seletor fixo na própria loja")
            # Metodologia de Autoconhecimento: painel gerencial (sem ranking) e espelho do funcionário com feedback educativo.
            pg.goto(f"{BASE}/#desenvolvimento"); pg.wait_for_selector("h2:has-text('Cobertura das avaliações')")
            t = pg.inner_text("#conteudo")
            checar("Sem ranking" in t and "Necessidades individuais (ordem alfabética)" in t and "Pontos fortes pouco reconhecidos" in t, "desenvolvimento: painel gerencial sem ranking")
            pg.locator("a:has-text('Abrir espelho')").first.click(); pg.wait_for_selector("h2:has-text('Autopercepção × competência demonstrada')")
            t = pg.inner_text("#conteudo")
            checar("Espelho profissional" in t and "Feedbacks" in t and "Evolução" in t, "desenvolvimento: espelho do funcionário para a liderança")
            pg.click("button:has-text('Preparar feedback')"); pg.wait_for_selector("dialog[open] textarea[data-parte='significado']", timeout=8000)
            checar(pg.locator("dialog[open] textarea[data-parte]").count() == 8, "feedback educativo: 8 partes editáveis")
            pg.keyboard.press("Escape")
            ctx.close()
            ctx = nav.new_context(viewport={"width": 390, "height": 844}); pg = ctx.new_page()
            entrar(pg, "carla"); pg.wait_for_selector(".evo-individual")
            checar(pg.locator("#seletor-loja").count() == 0, "funcionário: sem seletor de loja")
            checar(pg.locator(".evo-individual .nivel").count() == 1, "passaporte com nível e medalhas do Evolution")
            checar(pg.locator(".trajetoria .trilhas li").count() >= 1 and pg.locator(".lema-discreto").count() == 1, "passaporte: trajetória, trilhas e lema")
            checar(pg.locator(".proxima-conquista").count() <= 1, "passaporte: próxima conquista em destaque")
            # BETA 0.6: Minha Academia.
            pg.goto(f"{BASE}/#aprender"); pg.wait_for_selector(".curso-card")
            t = pg.inner_text("#conteudo")
            checar(all(x in t for x in ["Minhas escolas", "Cursos em andamento", "Próxima aula", "Exercícios", "Certificações", "Medalhas"]), "minha academia: escolas, cursos, próxima aula, exercícios, certificações e medalhas")
            checar(pg.query_selector("details.como-usar summary:has-text('Como usar a Minha Academia')") is not None, "minha academia: orientação de primeiro acesso (recolhível)")
            checar(pg.query_selector("#conteudo .plano-personalizado h2:has-text('Seu foco agora')") is not None, "minha academia: foco do plano personalizado")
            pg.goto(f"{BASE}/#jornada"); pg.wait_for_selector("#conteudo h1:has-text('Minha Jornada')", timeout=8000)
            tj = pg.inner_text("#conteudo")
            checar(all(x in tj for x in ["Meu plano personalizado", "Ciclo de avaliação", "Linha do tempo"]) and pg.query_selector("#conteudo .aviso.erro") is None, "minha jornada: plano personalizado, ciclo trimestral e linha do tempo")
            pg.goto(f"{BASE}/#aprender"); pg.wait_for_selector(".curso-card")
            checar("Obrigatório para você" in t and "autodeclarado" in t, "minha academia: aplicação (matriz pedagógica) e progresso autodeclarado")
            pg.locator(".curso-card button.primario").first.click(); pg.wait_for_selector("dialog[open] .aula-lista")
            antes = pg.locator("dialog[open] .aula-lista li.feita").count()
            pg.locator("dialog[open] button:has-text('Marcar como estudada')").first.click(); pg.wait_for_timeout(1500)
            pg.locator(".curso-card button.primario").first.click(); pg.wait_for_selector("dialog[open] .aula-lista")
            checar(pg.locator("dialog[open] .aula-lista li.feita").count() == antes + 1, "minha academia: registrar estudo de uma aula")
            pg.keyboard.press("Escape")
            # Meu Espelho Profissional (a autoavaliação inicial foi feita no quiosque, antes da prova diagnóstica).
            pg.goto(f"{BASE}/#espelho"); pg.wait_for_selector("h1:has-text('Meu Espelho Profissional')")
            pg.wait_for_selector("h2:has-text('Visão geral')", timeout=8000)
            t = pg.inner_text("#conteudo")
            checar(all(x in t for x in ["Pontos fortes confirmados", "Potencial ainda pouco reconhecido", "Evidências insuficientes", "Conquista individual", "AUTOCONHECIMENTO — CONHECER-SE PARA EVOLUIR"]), "espelho: destaques e medalha")
            checar("não é diagnóstico psicológico" in t, "espelho: aviso pedagógico (sem diagnóstico)")
            pg.click("button:has-text('Registrar uma reflexão')"); pg.wait_for_selector("dialog[open] textarea")
            pg.fill("dialog[open] textarea", "Percebi que preciso confirmar o que o cliente disse antes de oferecer (teste).")
            pg.click("dialog[open] button:has-text('Registrar')"); pg.wait_for_timeout(1500)
            checar("Percebi que preciso confirmar" in pg.inner_text("#conteudo"), "espelho: reflexão registrada")
            ctx.close()

            checar(not erros_console, "sem erros de JavaScript" + (f": {erros_console[:3]}" if erros_console else ""))
            nav.close()
    finally:
        proc.kill()
    print(f"\n{ok} aprovados, {len(falhas)} falhas")
    if falhas:
        print("Falhas:", *falhas, sep="\n - ")
        sys.exit(1)


def proc_tokens():
    """Token de um certificado emitido, lido da base temporária via API administrativa."""
    import json, http.cookiejar
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    req = urllib.request.Request(BASE + "/api/login", data=json.dumps({"login": "admin", "senha": SENHAS["admin"]}).encode(), headers={"Content-Type": "application/json"})
    op.open(req).read()
    # A API não expõe tokens; o PDF contém o link de validação no QR. Lemos o texto do link no PDF.
    lista = json.loads(op.open(BASE + "/api/certificados").read())
    pdf = op.open(f"{BASE}/api/certificados/{lista[-1]['numero']}/pdf").read().decode("latin-1")
    m = re.search(r"/validar/([A-Za-z0-9_-]{20,64})", pdf)
    return [m.group(1)] if m else []


if __name__ == "__main__":
    main()
