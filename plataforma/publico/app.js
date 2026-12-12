'use strict';
// Plataforma Mundial — interface administrativa (SPA por hash, sem bibliotecas).
const { trocar, api, h, br, brHora, toast, erroTexto, dialogo, etiqueta, detalhe, botaoAcao, tabela, campo, opcoes, icone } = PM;
const VERSAO = '1.1.0-dev.academia24';
const ACADEMIA_HOMOLOGACAO = '2.4'; // selo interno da Academia (homologação); a versão oficial da Plataforma continua 1.0 RC1
let EU = null, ESTRUTURA = null;
const raiz = () => document.getElementById('raiz');
// Equipes de almoço: rótulo visível A/B (valor interno '1'/'2' preservado por compatibilidade com a Escala 5×2).
const equipeRotulo = t => `Equipe ${({ 1: 'A', 2: 'B' })[t] || t}`;
const COR_ROTULO = { vermelho: 'Urgente', laranja: 'Atenção', azul: 'Informativo', verde: 'Em dia' };
const SIT = { atinge: ['Atinge a meta', 'verde'], abaixo_da_meta: ['Abaixo da meta', 'laranja'], nao_avaliado: ['Não avaliado', null], nao_se_aplica: ['Não se aplica', null] };
const CLASS = { essencial: 'Essencial', operacional: 'Operacional', desejavel: 'Desejável', nao_aplicavel: 'Não aplicável' };
// Situações distintas (apresentação; as regras da CLT não mudam): concessivo vencido ≠ prazo de comunicação ultrapassado ≠ risco de vencimento.
const SIT_FERIAS = { vencido: { rotulo: 'Concessivo vencido', cor: 'vermelho' }, prazo: { rotulo: 'Prazo de comunicação ultrapassado', cor: 'vermelho' }, atencao: { rotulo: 'Risco de vencimento', cor: 'laranja' },
  revisao: { rotulo: 'Revisão necessária', cor: 'azul' }, regular: { rotulo: 'Regular', cor: 'verde' }, aquisicao: { rotulo: 'Em aquisição', cor: 'neutro' } };
const SIT_FERIAS_ORDEM = ['vencido', 'prazo', 'atencao', 'revisao', 'regular', 'aquisicao'];
function situacaoFerias(p) {
  const revisao = (p.ferias || []).some(f => f.revisao_administrativa && f.status !== 'cancelada');
  const a = p.alerta;
  let chave;
  if (a && a.faixa === 'vencido') chave = 'vencido';
  else if (a && a.faixa === 'prazo_ultrapassado') chave = 'prazo';
  else if (a) chave = 'atencao';
  else if (revisao) chave = 'revisao';
  else chave = p.completo ? 'regular' : 'aquisicao';
  const detalhe = [a?.texto, revisao && chave !== 'revisao' ? 'Há programação aguardando revisão administrativa.' : null, chave === 'revisao' ? 'Programação com ponto ambíguo: confirme com o escritório contábil.' : null].filter(Boolean).join(' ');
  return { chave, ordem: SIT_FERIAS_ORDEM.indexOf(chave), detalhe };
}
const STATUS_Q = { rascunho: 'Rascunho', revisao: 'Em revisão', aprovado: 'Aprovado', arquivado: 'Arquivado' };

// Quatro pilares integrados (um cadastro, uma infraestrutura): Gestão • Academia • Intelligence • Evolution.
const MENU = [
  { grupo: 'Minha área' },
  { id: 'meu', titulo: 'Meu passaporte', papeis: ['funcionario'] },
  { id: 'jornada', titulo: 'Minha Jornada', papeis: ['funcionario'] },
  { id: 'aprender', titulo: 'Minha Academia', papeis: ['funcionario'] },
  { id: 'espelho', titulo: 'Meu Espelho Profissional', papeis: ['funcionario'] },
  { id: 'talentos', titulo: 'Meus Talentos', papeis: ['funcionario'] },
  { id: 'lab', titulo: 'Mundial Lab', papeis: ['funcionario'] },
  { grupo: 'Mundial Gestão', dica: 'Organização e eficiência' },
  { id: 'painel', titulo: 'Painel', papeis: ['admin', 'gerente', 'avaliador'] },
  { id: 'alertas', titulo: 'Central de alertas', papeis: ['admin', 'gerente'] },
  { id: 'funcionarios', titulo: 'Funcionários', papeis: ['admin', 'gerente', 'avaliador'] },
  { id: 'acompanhamento', titulo: 'Acompanhamento da equipe', papeis: ['admin', 'gerente'] },
  { id: 'ferias', titulo: 'Férias e ausências', papeis: ['admin', 'gerente'] },
  { id: 'equipes', titulo: 'Equipes de almoço', papeis: ['admin', 'gerente'] },
  { grupo: 'Mundial Academia', dica: 'Conhecimento e desenvolvimento' },
  { id: 'academia_estrutura', titulo: 'Academia Mundial', papeis: ['admin', 'gerente'] },
  { id: 'academia_matriz', titulo: 'Matriz pedagógica', papeis: ['admin', 'gerente'] },
  { id: 'academia_prontidao', titulo: 'Prontidão da Academia', papeis: ['admin'] },
  { id: 'academia', titulo: 'Biblioteca e questões', papeis: ['admin', 'gerente'] },
  { id: 'avaliacoes', titulo: 'Avaliações', papeis: ['admin', 'gerente', 'avaliador'] },
  { id: 'treinamentos', titulo: 'Central de treinamentos', papeis: ['admin', 'gerente'] },
  { id: 'agenda', titulo: 'Agenda Mundial', papeis: ['admin', 'gerente'] },
  { id: 'certificados', titulo: 'Certificados', papeis: ['admin', 'gerente'] },
  { id: 'cert_propostas', titulo: 'Propostas de certificação', papeis: ['admin', 'gerente'] },
  { id: 'lab', titulo: 'Mundial Lab', papeis: ['admin', 'gerente', 'avaliador'] },
  { grupo: 'Mundial Intelligence', dica: 'Análise e inteligência gerencial' },
  { id: 'competencias', titulo: 'Matriz de competências', papeis: ['admin', 'gerente'] },
  { id: 'desenvolvimento', titulo: 'Desenvolvimento profissional', papeis: ['admin', 'gerente'] },
  { id: 'lideranca', titulo: 'Painel de liderança', papeis: ['admin', 'gerente'] },
  { id: 'relatorios', titulo: 'Relatórios', papeis: ['admin', 'gerente'] },
  { grupo: 'Mundial Evolution', dica: 'Motivação, conquistas e evolução coletiva' },
  { id: 'evolution', titulo: 'Evolution e comparativo', papeis: ['admin', 'gerente'] },
  { id: 'coletivo', titulo: 'Painel coletivo', papeis: ['admin', 'gerente', 'avaliador', 'funcionario'] },
  { id: 'evolution_config', titulo: 'Configurar Evolution', papeis: ['admin'] },
  { grupo: 'Sistema' },
  { id: 'comunicacao', titulo: 'Comunicação', papeis: ['admin'] },
  { id: 'integracoes', titulo: 'Integrações', papeis: ['admin', 'gerente'] },
  { id: 'sistema', titulo: 'Usuários e sistema', papeis: ['admin'] },
  { id: 'implantacao', titulo: 'Implantação', papeis: ['admin'] },
];

// ---------- Inicialização e login ----------
async function iniciar() {
  try { const r = await api('GET', '/api/eu'); EU = r; PM.definirCsrf(r.csrf); await montar(); }
  catch (e) {
    if (e.status === 403 && e.detalhes?.trocarSenha) return telaTrocaObrigatoria(null);
    const est = await api('GET', '/api/implantacao/estado').catch(() => null);
    if (est?.necessaria) telaImplantacaoInicial(); else telaLogin();
  }
}
// Primeiro acesso de uma base de PRODUÇÃO vazia: cria a estrutura (em rascunho) e o primeiro administrador com o token de uso único.
function telaImplantacaoInicial() {
  const inp = (attrs = {}) => h('input', { required: true, ...attrs });
  const token = inp({ autocomplete: 'off' }), empresa = inp({ value: 'Óticas Mundial' }), l1 = inp({ value: 'Loja 1' }), l2 = inp({ value: 'Loja 2' });
  const nome = inp({ autocomplete: 'name' }), login = inp({ autocomplete: 'username' }), senha = inp({ type: 'password', autocomplete: 'new-password', minlength: 12 }), senha2 = inp({ type: 'password', autocomplete: 'new-password' });
  const aviso = h('div', { class: 'oculto', role: 'alert' });
  const form = h('form', { class: 'cartao caixa-login caixa-implantacao', onsubmit: async ev => {
    ev.preventDefault(); aviso.className = 'oculto';
    if (senha.value !== senha2.value) { aviso.textContent = 'As senhas não conferem.'; aviso.className = 'aviso erro'; return; }
    try { await api('POST', '/api/implantacao/iniciar', { token: token.value.trim(), empresa: { nome: empresa.value }, lojas: [{ nome: l1.value }, { nome: l2.value }], admin: { nome: nome.value, login: login.value, senha: senha.value } });
      toast('Implantação iniciada. Entre com o administrador criado.'); location.hash = '#implantacao'; telaLogin(); }
    catch (e) { aviso.textContent = erroTexto(e); aviso.className = 'aviso erro'; }
  } }, h('h1', {}, 'Implantação da Plataforma Mundial'),
    h('p', {}, 'Base de produção vazia. Informe o token de uso único exibido na janela do servidor (também gravado em dados/TOKEN_IMPLANTACAO.txt).'),
    h('div', { class: 'aviso' }, 'A estrutura inicial (funções, competências, feriados nacionais e materiais) entra em rascunho. Nenhum dado de demonstração é copiado, e a operação real só é ativada depois da revisão das etapas.'),
    campo('Token de implantação', token), h('h2', {}, 'Empresa e lojas'), campo('Empresa', empresa), campo('Loja 1', l1), campo('Loja 2', l2),
    h('h2', {}, 'Primeiro administrador'), campo('Nome', nome), campo('Login', login), campo('Senha (mínimo 12, letras e números)', senha), campo('Repita a senha', senha2),
    aviso, h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', type: 'submit' }, 'Criar estrutura e administrador')));
  trocar(raiz(), h('div', { class: 'centro' }, form)); token.focus();
}
function telaLogin(msg) {
  const login = h('input', { autocomplete: 'username', required: true }), senha = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const aviso = h('div', { class: msg ? 'aviso erro' : 'oculto' }, msg || '');
  const form = h('form', { class: 'cartao caixa-login', onsubmit: async ev => {
    ev.preventDefault(); aviso.className = 'oculto';
    try { const r = await api('POST', '/api/login', { login: login.value.trim(), senha: senha.value }); PM.definirCsrf(r.csrf);
      // Senha provisória: o servidor só libera a troca de senha; a troca vem antes de qualquer outra tela.
      if (r.usuario?.trocarSenha) return telaTrocaObrigatoria(senha.value);
      EU = await api('GET', '/api/eu'); PM.definirCsrf(EU.csrf); await montar(); }
    catch (e) { aviso.textContent = erroTexto(e); aviso.className = 'aviso erro'; senha.value = ''; senha.focus(); }
  } }, h('h1', {}, 'Plataforma Mundial'), h('p', { class: 'muted' }, 'Gestão de Pessoas, Academia e Inteligência Operacional'),
    campo('Usuário', login), campo('Senha', senha), aviso, h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', type: 'submit' }, 'Entrar')),
    h('p', { class: 'muted' }, 'Para fazer uma avaliação, use o endereço ', h('a', { href: '/avaliacao' }, '/avaliacao'), ' com o código fornecido pela gerência.'));
  trocar(raiz(), h('div', { class: 'centro' }, form)); login.focus();
}
// Primeiro acesso (ou senha redefinida pela administração): troca obrigatória antes de entrar.
// A senha provisória digitada no login fica só na memória desta tela, para não pedir de novo.
function telaTrocaObrigatoria(provisoria) {
  const atual = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const nova = h('input', { type: 'password', autocomplete: 'new-password', required: true }), nova2 = h('input', { type: 'password', autocomplete: 'new-password', required: true });
  const aviso = h('div', { class: 'oculto', role: 'alert' });
  const form = h('form', { class: 'cartao caixa-login', onsubmit: async ev => {
    ev.preventDefault(); aviso.className = 'oculto';
    if (nova.value !== nova2.value) { aviso.textContent = 'As duas senhas novas não conferem.'; aviso.className = 'aviso erro'; return; }
    try {
      await api('POST', '/api/senha', { atual: provisoria ?? atual.value, nova: nova.value });
      provisoria = null; EU = await api('GET', '/api/eu'); PM.definirCsrf(EU.csrf); toast('Senha definida. Bem-vindo(a)!'); await montar();
    } catch (e) { aviso.textContent = erroTexto(e); aviso.className = 'aviso erro'; nova.value = ''; nova2.value = ''; nova.focus(); }
  } }, h('h1', {}, 'Defina sua senha'),
    h('p', {}, 'Este é o seu primeiro acesso (ou a sua senha foi redefinida). Crie uma senha pessoal para continuar.'),
    provisoria == null ? campo('Senha provisória (recebida na folha de acesso)', atual) : null,
    campo('Nova senha (mín. 10 caracteres, com letras e números)', nova), campo('Repita a nova senha', nova2), aviso,
    h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', type: 'submit' }, 'Salvar e entrar'),
      h('button', { type: 'button', onclick: async () => { await api('POST', '/api/logout', {}).catch(() => {}); location.reload(); } }, 'Sair')),
    h('p', { class: 'muted' }, 'A senha é pessoal: não compartilhe.'));
  trocar(raiz(), h('div', { class: 'centro' }, form)); (provisoria == null ? atual : nova).focus();
}
async function montar() {
  ESTRUTURA = await api('GET', '/api/estrutura');
  const nav = montarMenu();
  const topo = h('header', { class: 'topo', id: 'topo' },
    h('button', { class: 'menu-botao', 'aria-label': 'Abrir menu', 'aria-controls': 'nav', onclick: () => nav.classList.toggle('aberto') }, '☰'),
    h('div', { class: 'marca' }, 'Óticas Mundial', h('small', {}, 'Gestão • Academia • Intelligence • Evolution')),
    h('span', { class: 'selo-versao', title: `Versão candidata ${VERSAO}: homologação, não autorizada para produção` }, '1.0 RC1'),
    h('span', { class: 'selo-academia', title: `Academia Mundial ${ACADEMIA_HOMOLOGACAO} em homologação (versão técnica ${VERSAO}). A versão oficial da Plataforma Mundial continua 1.0 RC1.` },
      h('span', { class: 'selo-longo' }, `Academia ${ACADEMIA_HOMOLOGACAO} · homologação`), h('span', { class: 'selo-curto' }, `Acad. ${ACADEMIA_HOMOLOGACAO}`)),
    h('span', { class: 'espaco' }),
    seletorLoja(),
    h('span', { class: 'muted nome-usuario' }, `${EU.usuario.nome}`),
    h('button', { onclick: trocarSenha }, 'Senha'),
    h('button', { onclick: async () => { await api('POST', '/api/logout', {}).catch(() => {}); location.hash = ''; location.reload(); } }, 'Sair'));
  trocar(raiz(), ...(EU.demo ? [h('div', { class: 'demo-faixa' }, 'DEMONSTRAÇÃO — todos os dados são fictícios. Conteúdos marcados como aprovados usam aprovação simulada.')] : []),
    ...(EU.ambiente === 'academia_testes' ? [h('div', { class: 'demo-faixa testes-academia-faixa', role: 'note' }, 'AMBIENTE DE TESTES DA ACADEMIA — dados fictícios, base própria. Não use dados reais; este ambiente nunca vira produção.')] : []),
    topo, h('div', { class: 'layout' }, nav, h('main', { id: 'conteudo', tabIndex: -1 })));
  aplicarCorLoja();
  // Altura real do cabeçalho fixo (varia com a quebra em telas estreitas): evita conteúdo escondido atrás dele.
  const altura = () => document.documentElement.style.setProperty('--altura-topo', `${Math.round(topo.getBoundingClientRect().height)}px`);
  altura(); if (typeof ResizeObserver === 'function') new ResizeObserver(altura).observe(topo);
  if (EU.usuario.trocarSenha) trocarSenha(true);
  // Gerente/avaliador sem loja vinculada (cadastro antigo): o servidor recusa os dados; explicar uma única vez em vez de telas com erro.
  if (['gerente', 'avaliador'].includes(EU.usuario.papel) && !EU.usuario.estabelecimento_id) {
    trocar(document.getElementById('conteudo'), h('div', { class: 'cartao' }, h('h1', {}, 'Usuário sem loja vinculada'),
      h('p', {}, 'Seu usuário não está vinculado a nenhuma loja, por isso nenhum dado pode ser exibido. Peça à administração para vincular a sua loja em Usuários e sistema.')));
    return;
  }
  window.onhashchange = rotear; rotear();
}
// ---------- Menu lateral: ícones, grupos recolhíveis e menu compacto (preferências salvas no navegador) ----------
const PREF = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('pm_' + k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem('pm_' + k, JSON.stringify(v)) };
function montarMenu() {
  const itens = MENU.filter(m => m.grupo || m.papeis.includes(EU.usuario.papel));
  const grupos = [];
  for (const m of itens) { if (m.grupo) grupos.push({ ...m, filhos: [] }); else grupos.at(-1).filhos.push(m); }
  const recolhidos = PREF.get('menu_grupos', {});
  const nav = h('nav', { class: 'lateral', id: 'nav', 'aria-label': 'Módulos' });
  for (const g of grupos.filter(x => x.filhos.length)) {
    const chave = g.grupo, lista = h('div', { class: 'grupo-itens', id: 'grupo-' + chave.replace(/\W+/g, '-') });
    const botao = h('button', { type: 'button', class: 'grupo', 'data-multilinha': '', 'aria-expanded': String(!recolhidos[chave]), 'aria-controls': lista.id, title: g.dica || null,
      onclick: () => { const ab = botao.getAttribute('aria-expanded') !== 'true'; botao.setAttribute('aria-expanded', String(ab)); secao.classList.toggle('recolhido', !ab); recolhidos[chave] = !ab; PREF.set('menu_grupos', recolhidos); } },
      h('span', { class: 'grupo-nome' }, g.grupo), g.dica ? h('small', {}, g.dica) : null, icone('seta', 'icone seta'));
    for (const m of g.filhos) lista.append(h('a', { href: '#' + m.id, dataset: { id: m.id }, title: m.titulo }, icone(m.id), h('span', { class: 'rotulo' }, m.titulo)));
    const secao = h('div', { class: `grupo-menu${recolhidos[chave] ? ' recolhido' : ''}` }, botao, lista);
    nav.append(secao);
  }
  const compacto = () => document.body.classList.contains('menu-compacto');
  const alternar = h('button', { type: 'button', class: 'menu-alternar', 'aria-pressed': String(PREF.get('menu_compacto', false)), title: 'Recolher ou expandir o menu',
    onclick: () => { document.body.classList.toggle('menu-compacto'); alternar.setAttribute('aria-pressed', String(compacto())); PREF.set('menu_compacto', compacto()); } }, icone('recolher'), h('span', { class: 'rotulo' }, 'Recolher menu'));
  nav.append(alternar);
  document.body.classList.toggle('menu-compacto', !!PREF.get('menu_compacto', false));
  return nav;
}
// Navegação por atalho (indicadores clicáveis): seleciona a loja (se permitido) e abre a tela com filtros na URL.
function irPara(tela, { loja, ...filtros } = {}) {
  if (loja !== undefined && !lojaFixa()) { PM.definirLoja(loja); localStorage.setItem('pm_estabelecimento', loja); const s = document.getElementById('seletor-loja'); if (s) s.value = loja; aplicarCorLoja(); api('POST', '/api/eu/preferencias', { estabelecimento_id: loja }).catch(() => {}); }
  const q = new URLSearchParams(filtros).toString();
  const alvo = `#${tela}${q ? '?' + q : ''}`;
  if (location.hash === alvo) rotear(); else location.hash = alvo;
}
const filtrosDaRota = () => Object.fromEntries(new URLSearchParams((location.hash.split('?')[1] || '')));

// ---------- Seletor global de estabelecimento ----------
// Persistido no servidor (preferência do usuário) e no navegador; o servidor valida o acesso a cada requisição.
const LOJAS = () => ESTRUTURA.estabelecimentos.filter(e => e.ativo !== 0);
const lojaFixa = () => EU.usuario.papel !== 'admin' && EU.usuario.estabelecimento_id ? EU.usuario.estabelecimento_id : null;
const lojaPorId = id => ESTRUTURA.estabelecimentos.find(e => e.id === id);
const COR_MUNDIAL = '#b08d45';
const corLoja = id => lojaPorId(id)?.cor || COR_MUNDIAL;
const siglaLoja = l => (/\d+\s*$/.exec(l.nome) || [l.nome.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase()])[0].trim();
const consolidado = () => !PM.lojaAtual() && !lojaFixa();
const lojasDaVisao = () => PM.lojaAtual() ? LOJAS().filter(l => l.id === PM.lojaAtual()) : LOJAS();
function seletorLoja() {
  if (EU.usuario.papel === 'funcionario') return null;
  const fixa = lojaFixa(), validas = LOJAS().map(l => l.id);
  let inicial = fixa || EU.usuario.prefEstabelecimento || localStorage.getItem('pm_estabelecimento') || '';
  if (!validas.includes(inicial)) inicial = fixa || '';
  PM.definirLoja(inicial);
  const sel = h('select', { id: 'seletor-loja', class: 'seletor-loja', 'aria-label': 'Estabelecimento', title: 'Estabelecimento exibido em todos os módulos' },
    opcoes(LOJAS().filter(l => !fixa || l.id === fixa).map(l => [l.id, l.nome]), inicial, fixa ? null : 'Consolidado (todas as lojas)'));
  if (fixa) sel.disabled = true;
  sel.onchange = async () => {
    PM.definirLoja(sel.value); localStorage.setItem('pm_estabelecimento', sel.value); aplicarCorLoja();
    api('POST', '/api/eu/preferencias', { estabelecimento_id: sel.value }).catch(() => {});
    rotear();
  };
  return h('div', { class: 'seletor-loja-caixa' }, h('span', { class: 'escudo escudo-p', id: 'escudo-topo', 'aria-hidden': 'true' }, escudoSvg('M')), sel);
}
function aplicarCorLoja() {
  const l = lojaPorId(PM.lojaAtual()), e = document.getElementById('escudo-topo');
  document.documentElement.style.setProperty('--cor-loja', l?.cor || COR_MUNDIAL);
  if (e) trocar(e, escudoSvg(l ? siglaLoja(l) : 'M'));
}
// Escudo vetorial da loja: campo na cor da loja, borda interna clara, estrela institucional e a sigla (o nome sempre acompanha).
const escudoSvg = sigla => PM.svg('svg', { viewBox: '0 0 40 46', 'aria-hidden': 'true', focusable: 'false' },
  PM.svg('path', { d: 'M20 1 38 7v15c0 11-7.6 19.6-18 23C9.6 41.6 2 33 2 22V7z', class: 'esc-campo' }),
  PM.svg('path', { d: 'M20 5 34 9.6V22c0 8.6-5.8 15.4-14 18.4C11.8 37.4 6 30.6 6 22V9.6z', class: 'esc-borda' }),
  PM.svg('path', { d: 'M20 7.2l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z', class: 'esc-estrela' }),
  PM.svg('text', { x: 20, y: 31, 'text-anchor': 'middle', class: 'esc-sigla' }, sigla));
const escudo = (l, classe = '') => h('span', { class: `escudo ${classe}`, style: `--cor-loja:${l?.cor || COR_MUNDIAL}`, 'aria-hidden': 'true' }, escudoSvg(l ? siglaLoja(l) : 'M'));
// Bloco recolhível por loja (visão consolidada): faixa na cor da loja + escudo + nome (identificação textual sempre presente).
const blocoLoja = (l, resumo, ...conteudo) => h('details', { class: 'bloco-loja', open: true, style: `--cor-loja:${l.cor || COR_MUNDIAL}` },
  h('summary', {}, escudo(l), h('span', { class: 'bloco-titulo' }, l.nome), resumo ? h('span', { class: 'bloco-resumo' }, resumo) : null), h('div', { class: 'bloco-corpo' }, ...conteudo));
const tituloVisao = base => h('h1', {}, base, h('span', { class: 'visao-loja', style: `--cor-loja:${corLoja(PM.lojaAtual())}` }, consolidado() ? 'Consolidado' : (lojaPorId(PM.lojaAtual() || lojaFixa())?.nome || '')));

function trocarSenha(obrigatorio) {
  const atual = h('input', { type: 'password', autocomplete: 'current-password' }), nova = h('input', { type: 'password', autocomplete: 'new-password' });
  const d = dialogo(obrigatorio === true ? 'Defina uma nova senha' : 'Alterar senha', h('div', {}, campo('Senha atual', atual), campo('Nova senha (mín. 10 caracteres, com letras e números)', nova)),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', '/api/senha', { atual: atual.value, nova: nova.value }); toast('Senha alterada.'); d.close(); } catch (e) { toast(erroTexto(e)); } } }, 'Salvar')]);
}
let rotaAnterior = null;
let rotaVez = 0;
async function rotear() {
  const [id, arg] = (location.hash.slice(1).split('?')[0] || '').split('/');
  const permitidos = MENU.filter(m => m.id && m.papeis.includes(EU.usuario.papel));
  const alvo = permitidos.find(m => m.id === id) || permitidos.find(m => m.id === (EU.usuario.papel === 'funcionario' ? 'meu' : 'painel')) || permitidos[0];
  document.querySelectorAll('nav.lateral a').forEach(a => { const at = a.dataset.id === alvo.id; a.classList.toggle('ativo', at); if (at) { a.setAttribute('aria-current', 'page'); const g = a.closest('.grupo-menu'); if (g?.classList.contains('recolhido')) g.querySelector('.grupo').click(); } else a.removeAttribute('aria-current'); });
  document.querySelectorAll('.grupo-menu').forEach(g => g.classList.toggle('contem-ativo', !!g.querySelector('a.ativo')));
  document.getElementById('nav').classList.remove('aberto');
  // Mudou de tela: volta ao início da área de conteúdo (recarregar a mesma tela preserva a posição).
  const rota = location.hash.split('?')[0];
  if (rotaAnterior !== null && rota !== rotaAnterior) window.scrollTo({ top: 0, behavior: 'instant' });
  rotaAnterior = rota;
  const main = document.getElementById('conteudo');
  trocar(main, h('p', { class: 'muted' }, 'Carregando…'));
  // Corrida: se outra navegação começou enquanto esta carregava, o resultado antigo é descartado (não sobrescreve a tela nova).
  const vez = ++rotaVez;
  try { const v = await TELAS[alvo.id](arg); if (vez !== rotaVez) return; trocar(main, ...[].concat(v)); }
  catch (e) { if (vez !== rotaVez) return; if (e.status === 401) return telaLogin('Sessão expirada. Entre novamente.'); trocar(main, h('div', { class: 'aviso erro' }, erroTexto(e))); }
  main.focus({ preventScroll: true });
}
const recarregar = () => rotear();
const nomeEst = id => ESTRUTURA.estabelecimentos.find(e => e.id === id)?.nome || '—';
const nomeFuncao = id => ESTRUTURA.funcoes.find(f => f.id === id)?.nome || '—';
const ORDEM_COR = ['vermelho', 'laranja', 'azul', 'verde'];
// Cartão de alerta padrão: borda e selo pela prioridade (cor), categoria em selo neutro, título, descrição e sugestão secundária.
const alertaCartao = (a, acoes) => h('article', { class: `cartao alerta cor-${a.cor}` },
  h('div', { class: 'alerta-cabeca' }, etiqueta(COR_ROTULO[a.cor], a.cor), etiqueta(a.categoria), a.status !== 'aberto' ? etiqueta(a.status.replace('_', ' ')) : null, a.estabelecimento_id && lojaPorId(a.estabelecimento_id) ? h('span', { class: 'nome-loja' }, escudo(lojaPorId(a.estabelecimento_id), 'escudo-p'), lojaPorId(a.estabelecimento_id).nome) : null, a.funcionario ? h('span', { class: 'muted' }, a.funcionario) : null),
  h('h3', {}, a.titulo), h('div', {}, a.descricao), a.sugestao ? detalhe('Sugestão: ' + a.sugestao) : null, acoes || null);

// ---------- Telas ----------
const TELAS = {
  // Dashboard: cabeçalho institucional → Missão Mundial → indicadores prioritários (atalhos) → lojas lado a lado → Evolution → alertas → agenda.
  async painel() {
    const gestor = EU.usuario.papel !== 'avaliador';
    const [geral, evo, fech, alertasLista] = await Promise.all([api('GET', '/api/relatorios/painel'), gestor ? api('GET', '/api/evolution/painel').catch(() => null) : null,
      gestor ? api('GET', '/api/evolution/fechamentos').catch(() => []) : [], gestor ? api('GET', '/api/alertas').catch(() => []) : []]);
    const lojas = lojasDaVisao();
    const porLoja = lojas.length > 1 ? await Promise.all(lojas.map(async l => ({ l, p: await api('GET', '/api/relatorios/painel', undefined, { loja: l.id }) }))) : lojas.map(l => ({ l, p: geral }));
    // Indicador clicável: abre a tela correspondente, filtrada pela loja quando informada.
    const atalho = (valor, rotulo, tela, { cor, loja, filtros, dica } = {}) => h('a', { class: `kpi-atalho${cor ? ' cor-' + cor : ''}`, href: `#${tela}`, title: dica || `Abrir ${rotulo.toLowerCase()}`,
      onclick: ev => { ev.preventDefault(); irPara(tela, { ...(loja !== undefined ? { loja } : {}), ...(filtros || {}) }); } }, h('span', { class: 'kpi' }, valor), h('span', { class: 'kpi-rotulo' }, rotulo));
    const pend = p => p.provasPendentes + p.revisoesPendentes;
    const deltaMes = id => { const ms = (fech || []).filter(m => m.estabelecimento_id === id && m.iem != null).sort((a, b) => b.mes.localeCompare(a.mes));
      return ms.length >= 2 && ms[0].metodologia === ms[1].metodologia && ms[0].parametros_versao === ms[1].parametros_versao ? Math.round(10 * (ms[0].iem - ms[1].iem)) / 10 : null; };
    const idx = id => evo?.lojas.find(x => x.id === id)?.idx;
    const cartaoLoja = ({ l, p }) => {
      const i = idx(l.id), d = deltaMes(l.id), lj = lojaFixa() ? undefined : l.id;
      return h('article', { class: 'cartao loja-resumo', style: `--cor-loja:${l.cor || COR_MUNDIAL}` },
        h('header', { class: 'loja-resumo-cabeca' }, escudo(l, 'escudo-g'), h('div', {}, h('h3', {}, l.nome), i ? etiqueta(...(STATUS_IEM[i.status] || ['—'])) : null),
          i ? anel(i.iem, { cor: l.cor, rotulo: 'IEM', tamanho: 'p' }) : null),
        h('div', { class: 'grade-atalhos' },
          atalho(p.funcionarios, 'Funcionários ativos', 'funcionarios', { loja: lj }), atalho(i ? i.elegiveis : '—', 'Elegíveis no IEM', 'evolution', { loja: lj }),
          atalho(p.alertas.vermelho, 'Alertas urgentes', 'alertas', { cor: 'vermelho', loja: lj, filtros: { cor: 'vermelho' } }), atalho(p.alertas.laranja, 'Alertas de atenção', 'alertas', { cor: 'laranja', loja: lj, filtros: { cor: 'laranja' } }),
          atalho(pend(p), 'Avaliações pendentes', 'avaliacoes', { loja: lj }), atalho(p.treinamentos, 'Treinamentos (30 dias)', 'treinamentos', { loja: lj }),
          atalho(i ? `${fmt(i.coberturaMedia)}%` : '—', 'Cobertura das avaliações', 'evolution', { loja: lj }), atalho(d == null ? '—' : `${d > 0 ? '+' : ''}${fmt(d)}`, 'IEM vs. mês anterior', 'evolution', { loja: lj, dica: 'Diferença entre os dois últimos meses fechados (mesma metodologia)' })),
        h('details', { class: 'evo-detalhes' }, h('summary', {}, 'Mais indicadores'), h('dl', { class: 'evo-numeros' },
          h('dt', {}, 'Férias nos próximos 60 dias'), h('dd', {}, p.feriasProximas), h('dt', {}, 'Provas disponíveis / em andamento'), h('dd', {}, p.provasPendentes),
          h('dt', {}, 'Correções humanas pendentes'), h('dd', {}, p.revisoesPendentes), h('dt', {}, 'Certificados emitidos'), h('dd', {}, p.certificados))));
    };
    const blocos = [h('header', { class: 'hero-painel' }, h('div', {}, h('div', { class: 'hero-marca' }, 'Plataforma Mundial'), tituloVisao('Painel'),
      h('ul', { class: 'pilares' }, [['Gestão', 'Organização e eficiência'], ['Academia', 'Conhecimento e desenvolvimento'], ['Intelligence', 'Análise gerencial'], ['Evolution', 'Conquistas e evolução coletiva']].map(([n, d]) => h('li', {}, h('strong', {}, `Mundial ${n}`), h('span', {}, d))))))];
    if (evo) blocos.push(missaoMundialCompacta(evo.missaoMundial, evo.lojas));
    else blocos.push(h('p', { class: 'lema-linha' }, h('strong', {}, 'MISSÃO MUNDIAL'), ' — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”'));
    const tot = geral;
    blocos.push(h('h2', {}, consolidado() ? 'Indicadores prioritários — todas as lojas' : 'Indicadores prioritários'),
      h('div', { class: 'grade-atalhos destaque' }, atalho(tot.funcionarios, 'Funcionários ativos', 'funcionarios'), atalho(tot.alertas.vermelho, 'Alertas urgentes', 'alertas', { cor: 'vermelho', filtros: { cor: 'vermelho' } }),
        atalho(tot.alertas.laranja, 'Alertas de atenção', 'alertas', { cor: 'laranja', filtros: { cor: 'laranja' } }), gestor ? atalho(pend(tot), 'Avaliações pendentes', 'avaliacoes') : null,
        gestor ? atalho(tot.treinamentos, 'Treinamentos (30 dias)', 'treinamentos') : null, gestor ? atalho(tot.feriasProximas, 'Férias (60 dias)', 'ferias') : null));
    if (gestor) blocos.push(h('h2', {}, lojas.length > 1 ? 'Lojas lado a lado' : 'Resumo da loja'), h('div', { class: 'grade-lojas grade-lojas-painel' }, porLoja.map(cartaoLoja)),
      h('p', { class: 'detalhe' }, 'Indicadores proporcionais: o IEM compara médias por participante elegível (tamanho da equipe não dá vantagem). Clique em um número para abrir a tela correspondente já filtrada.'));
    if (evo) blocos.push(evolutionResumo(evo));
    if (gestor) {
      const al = (alertasLista || []).filter(a => a.cor === 'vermelho' || a.cor === 'laranja').slice(0, 5);
      const agenda = tot.agenda || [];
      blocos.push(h('div', { class: 'duas-colunas painel-final' },
        h('section', { class: 'cartao' }, h('h2', {}, 'Alertas críticos e ações prioritárias'), al.length ? h('ul', { class: 'lista-alertas-compacta' }, al.map(a => h('li', { class: `cor-${a.cor}` }, etiqueta(COR_ROTULO[a.cor], a.cor), ' ',
          a.estabelecimento_id && lojaPorId(a.estabelecimento_id) ? h('span', { class: 'nome-loja' }, escudo(lojaPorId(a.estabelecimento_id), 'escudo-p'), lojaPorId(a.estabelecimento_id).nome) : null, h('div', {}, h('strong', {}, a.titulo)), a.sugestao ? detalhe(a.sugestao) : null))) : h('p', { class: 'muted' }, 'Nenhum alerta crítico.'),
          h('a', { href: '#alertas' }, 'Abrir a central de alertas →')),
        h('section', { class: 'cartao' }, h('h2', {}, 'Agenda de desenvolvimento'), agenda.length ? h('ul', { class: 'agenda-lista' }, agenda.map(a => h('li', {}, h('span', { class: 'data nowrap' }, `${br(a.inicio)} ${String(a.inicio).slice(11, 16)}`), h('div', {}, h('strong', {}, a.titulo), detalhe(`${a.nome} • ${nomeEst(a.estabelecimento_id)}`)))))
          : h('p', { class: 'muted' }, 'Nenhuma atividade programada.'), h('a', { href: '#treinamentos' }, 'Abrir a central de treinamentos →'))));
      // Indicadores institucionais compartilhados (não pertencem a uma loja).
      const q = tot.questoes || {};
      blocos.push(h('details', { class: 'cartao institucional' }, h('summary', {}, 'Indicadores institucionais compartilhados'),
        h('p', { class: 'detalhe' }, 'Banco de questões único para todas as lojas: não é resultado de um estabelecimento.'),
        h('div', { class: 'grade-atalhos' }, atalho(`${q.aprovado || 0} / ${Object.values(q).reduce((a, b) => a + b, 0)}`, 'Questões aprovadas / total', 'academia'))));
    }
    return blocos;
  },

  async alertas() {
    const filtro = h('select', { 'aria-label': 'Prioridade' }, opcoes(ORDEM_COR.map(c => [c, COR_ROTULO[c]]), filtrosDaRota().cor || '', 'Todas as prioridades'));
    const categoria = h('select', { 'aria-label': 'Categoria' }, opcoes([], '', 'Todas as categorias'));
    const lista = h('div');
    let todos = [];
    const desenhar = () => {
      const al = todos.filter(a => !categoria.value || a.categoria === categoria.value);
      // Agrupado por prioridade (vermelho → verde), mantendo a ordem do servidor dentro de cada grupo.
      trocar(lista, al.length ? ORDEM_COR.filter(c => al.some(a => a.cor === c)).map(c => h('section', { class: 'grupo-alertas' },
        h('h2', {}, `${COR_ROTULO[c]} `, h('span', { class: 'muted' }, `(${al.filter(a => a.cor === c).length})`)),
        al.filter(a => a.cor === c).map(a => alertaCartao(a, h('div', { class: 'linha-acoes' },
          a.funcionario_id ? h('a', { class: 'botao', href: `#funcionarios/${a.funcionario_id}` }, 'Abrir funcionário') : null,
          a.status === 'aberto' ? h('button', { type: 'button', onclick: () => mudar(a, 'em_andamento') }, 'Em andamento') : null,
          h('button', { type: 'button', onclick: () => mudar(a, 'resolvido') }, 'Resolvido'),
          h('button', { type: 'button', class: 'perigo', onclick: () => mudar(a, 'descartado') }, 'Descartar')))))) : h('p', { class: 'muted' }, 'Nenhum alerta aberto.'));
    };
    const carregar = async () => {
      todos = await api('GET', '/api/alertas' + (filtro.value ? `?cor=${filtro.value}` : ''));
      const atual = categoria.value, cats = [...new Set(todos.map(a => a.categoria))].sort();
      trocar(categoria, opcoes(cats.map(c => [c, c]), cats.includes(atual) ? atual : '', 'Todas as categorias'));
      desenhar();
    };
    const mudar = async (a, status) => {
      let comentario = '';
      if (status === 'descartado') { comentario = prompt(a.cor === 'vermelho' ? 'Descartar alerta urgente exige justificativa:' : 'Motivo (opcional):') || ''; if (a.cor === 'vermelho' && !comentario.trim()) return; }
      try { await api('POST', `/api/alertas/${a.id}/status`, { status, comentario }); toast('Alerta atualizado.'); carregar(); } catch (e) { toast(erroTexto(e)); }
    };
    filtro.onchange = carregar; categoria.onchange = desenhar; await carregar();
    return [tituloVisao('Central de alertas'), h('div', { class: 'linha-acoes filtros' }, filtro, categoria, h('button', { type: 'button', onclick: async () => { await api('POST', '/api/alertas/gerar', {}); toast('Alertas recalculados.'); carregar(); } }, 'Recalcular agora')), lista];
  },

  async funcionarios(id) {
    if (id) return telaFuncionario(id);
    const fs = await api('GET', '/api/funcionarios'), busca = h('input', { type: 'search', placeholder: 'Buscar por nome…' });
    const cont = h('div');
    // Visão consolidada: um bloco por loja (sem misturar equipes); ordenado por função de gerência e nome.
    const ordemFuncao = f => (ESTRUTURA.funcoes.find(x => x.id === f.funcao_id)?.gerencia ? 0 : 1);
    const tab = lista => tabela([
      { titulo: 'Nome', valor: f => f.nome }, { titulo: 'Função', valor: f => f.funcao || '—' },
      { titulo: 'Equipe', valor: f => f.time_almoco ? equipeRotulo(f.time_almoco) : '—' },
      { titulo: 'Situação', valor: f => [f.necessita_acompanhamento ? etiqueta('Em integração', 'azul') : null, f.habilitado_mentoria ? etiqueta('Mentor') : null, f.ativo === 0 ? etiqueta('Inativo') : null] },
    ], lista.sort((a, b) => ordemFuncao(a) - ordemFuncao(b) || a.nome.localeCompare(b.nome)), f => { location.hash = `funcionarios/${f.id}`; });
    const desenhar = () => {
      const vis = fs.filter(f => f.nome.toLowerCase().includes(busca.value.toLowerCase()));
      const lojas = lojasDaVisao().filter(l => vis.some(f => f.estabelecimento_id === l.id) || !consolidado());
      trocar(cont, ...(lojas.length > 1 ? lojas.map(l => { const d = vis.filter(f => f.estabelecimento_id === l.id); return blocoLoja(l, `${d.length} pessoa(s)`, tab(d)); }) : [tab(vis)]));
    };
    busca.oninput = desenhar; desenhar();
    return [tituloVisao('Funcionários'), h('div', { class: 'linha-acoes filtros' }, busca, EU.usuario.papel !== 'avaliador' ? h('button', { class: 'primario', onclick: () => editarFuncionario({}) }, 'Novo funcionário') : null), cont];
  },

  async ferias() {
    const painel = await api('GET', '/api/ferias/painel');
    const linhasDe = lista => {
      const linhas = [];
      for (const f of lista) for (const p of f.periodos.filter(p => p.saldo > 0 || !p.completo)) linhas.push({ f, p, sit: situacaoFerias(p) });
      // Mais urgente primeiro; depois, pela data limite de comunicação.
      return linhas.sort((a, b) => a.sit.ordem - b.sit.ordem || (a.p.ultimaDataSegura?.comunicarAte || '9999').localeCompare(b.p.ultimaDataSegura?.comunicarAte || '9999'));
    };
    const data = iso => h('span', { class: 'data' }, br(iso));
    // Resumo: diferencia FUNCIONÁRIOS de PERÍODOS AQUISITIVOS (uma pessoa pode ter mais de um período em aberto).
    const resumo = (lista, linhas) => {
      const conta = k => linhas.filter(x => x.sit.chave === k).length;
      const pend = new Set(linhas.filter(x => ['vencido', 'prazo', 'atencao', 'revisao'].includes(x.sit.chave)).map(x => x.f.id)).size;
      return h('div', {}, h('div', { class: 'resumo resumo-numeros' }, h('span', {}, h('strong', {}, lista.length), ' funcionário(s)'), h('span', {}, h('strong', {}, linhas.length), ' período(s) aquisitivo(s) em aberto'), h('span', {}, h('strong', {}, pend), ' funcionário(s) com pendência')),
        h('div', { class: 'resumo' }, ...SIT_FERIAS_ORDEM.filter(k => conta(k)).map(k => etiqueta(`${conta(k)} ${SIT_FERIAS[k].rotulo.toLowerCase()}`, SIT_FERIAS[k].cor))));
    };
    // §6: alternância Automático / Tabela / Cartões, com preferência salva no navegador (telas estreitas sempre em cartões).
    const modo = PREF.get('ferias_modo', 'auto');
    const alternarModo = h('div', { class: 'alternar-modo', role: 'group', 'aria-label': 'Forma de exibição' }, h('span', { class: 'kpi-rotulo' }, 'Exibir como'),
      [['auto', 'Automático'], ['tabela', 'Tabela'], ['cartoes', 'Cartões']].map(([v, t]) => h('button', { type: 'button', class: v === modo ? 'ativo' : '', 'aria-pressed': String(v === modo),
        onclick: () => { PREF.set('ferias_modo', v); recarregar(); } }, t)));
    const tab = linhas => tabela([
      { titulo: 'Funcionário', valor: x => h('a', { href: `#funcionarios/${x.f.id}` }, x.f.nome) },
      { titulo: 'Período aquisitivo', valor: x => h('span', { class: 'periodo' }, data(x.p.inicio), h('span', { class: 'muted' }, ' a '), data(x.p.fim)) },
      { titulo: 'Saldo', valor: x => x.p.completo ? h('span', { class: 'saldo' }, h('strong', {}, x.p.saldo), h('span', { class: 'muted' }, ` / ${x.p.direito} dias`)) : h('span', { class: 'muted' }, 'em aquisição') },
      { titulo: 'Fim do concessivo', valor: x => h('span', { class: x.sit.chave === 'vencido' ? 'data data-vencida' : 'data' }, br(x.p.fimConcessivo)) },
      { titulo: 'Último início seguro', valor: x => x.p.ultimaDataSegura ? data(x.p.ultimaDataSegura.inicio) : '—' },
      { titulo: 'Comunicar até', valor: x => x.p.ultimaDataSegura ? h('span', { class: x.sit.chave === 'prazo' || x.sit.chave === 'vencido' ? 'data data-vencida' : 'data' }, br(x.p.ultimaDataSegura.comunicarAte)) : '—' },
      { titulo: 'Situação', valor: x => h('div', {}, etiqueta(SIT_FERIAS[x.sit.chave].rotulo, SIT_FERIAS[x.sit.chave].cor), detalhe(x.sit.detalhe)) },
      { titulo: 'Ação', valor: x => x.p.completo && x.p.saldo > 0 ? botaoAcao('Programar', () => programarFerias(x.f, x.p)) : '' },
    ], linhas, null, { modo });
    const todas = linhasDe(painel), lojas = lojasDaVisao();
    const corpo = lojas.length > 1
      ? [h('h2', {}, 'Consolidado'), resumo(painel, todas), ...lojas.map(l => { const lista = painel.filter(f => f.estabelecimento_id === l.id), ls = linhasDe(lista); return blocoLoja(l, `${lista.length} funcionário(s) • ${ls.length} período(s)`, resumo(lista, ls), tab(ls)); })]
      : [resumo(painel, todas), tab(todas)];
    return [tituloVisao('Férias e ausências'),
      h('div', { class: 'aviso' }, 'Regras da CLT (arts. 130 a 145) aplicadas aos dados cadastrados. Situações ambíguas exigem revisão administrativa; confirme com o escritório contábil.'),
      h('div', { class: 'linha-acoes' }, h('a', { href: '/api/ferias/modelo.xlsx' }, 'Modelo de importação (Excel)'), h('a', { href: PM.comLoja('/api/relatorios/exportar/ferias?formato=xlsx') }, 'Exportar situação (Excel)'),
        EU.usuario.papel === 'admin' ? importador('/api/ferias/importar', 'Importar férias (prévia)') : null),
      alternarModo, ...corpo];
  },

  async competencias() {
    const est = h('select', { 'aria-label': 'Estabelecimento' }, opcoes(ESTRUTURA.estabelecimentos.map(e => [e.id, e.nome]), PM.lojaAtual() || EU.usuario.estabelecimento_id || '', EU.usuario.papel === 'admin' ? 'Todos' : null));
    if (PM.lojaAtual() || lojaFixa()) est.hidden = true;
    const cont = h('div');
    const carregar = async () => {
      const m = await api('GET', '/api/competencias/matriz' + (est.value ? `?estabelecimento_id=${est.value}` : ''));
      const comps = m.coletivo.linhas;
      trocar(cont, mapaCompetencias(comps),
        h('details', { class: 'cartao evo-detalhes' }, h('summary', {}, 'Leitura coletiva em tabela'),
          tabela([{ titulo: 'Competência', valor: l => l.competencia }, { titulo: 'Exigida por', valor: l => l.exigidaPor }, { titulo: 'Autônomos', valor: l => l.qtdAutonomos },
            { titulo: 'Abaixo da meta', valor: l => l.abaixo.length }, { titulo: 'Não avaliados', valor: l => l.naoAvaliados.length },
            { titulo: 'Risco', valor: l => l.dependenciaEspecialista ? etiqueta('Dependência de especialista', 'laranja') : '' }], comps),
          m.coletivo.semCoberturaNoAlmoco.length ? h('div', { class: 'aviso' }, 'Sem cobertura no almoço: ', m.coletivo.semCoberturaNoAlmoco.map(s => `${equipeRotulo(s.timeAlmocando)} — ${s.competencia}`).join('; ')) : null),
        h('div', { class: 'cartao' }, h('h2', {}, 'Quadro individual (uso gerencial, não divulgar)'),
          h('p', { class: 'muted' }, 'Competência não avaliada não conta como zero. Média geral nunca esconde deficiência em competência essencial.'),
          tabela([{ titulo: 'Funcionário', valor: i => h('a', { href: `#funcionarios/${i.id}` }, i.nome) },
            { titulo: 'Avaliadas', valor: i => `${i.avaliadas} de ${i.itens.length}` },
            { titulo: 'Conclusão', valor: i => ({ deficiencia_essencial: etiqueta('Essencial abaixo da meta', 'laranja'), abaixo_da_meta: etiqueta('Abaixo da meta em alguma'), avaliacao_incompleta: etiqueta('Avaliação incompleta', 'azul'), atinge_metas: etiqueta('Atinge as metas', 'verde') })[i.conclusao] },
            { titulo: 'Essenciais abaixo', valor: i => i.essenciaisAbaixo.join(', ') || '—' }], m.individual)));
    };
    est.onchange = carregar; await carregar();
    return [tituloVisao('Matriz de competências'), h('div', { class: 'linha-acoes filtros' }, est, h('a', { href: PM.comLoja('/api/relatorios/exportar/equipe?formato=xlsx') }, 'Exportar visão da equipe (sem notas individuais)')), cont];
  },

  async equipes() {
    const est = h('select', { 'aria-label': 'Estabelecimento' }, opcoes(ESTRUTURA.estabelecimentos.map(e => [e.id, e.nome]), PM.lojaAtual() || EU.usuario.estabelecimento_id || ESTRUTURA.estabelecimentos[0]?.id));
    if (EU.usuario.estabelecimento_id || PM.lojaAtual()) est.disabled = true;
    const data = h('input', { type: 'date', value: PM.hojeLocal(), 'aria-label': 'Data da cobertura efetiva' });
    const qual = h('select', { 'aria-label': 'Composição comparada' }, opcoes([['sugerida', 'Composição sugerida'], ['atual', 'Composição atual']], 'sugerida'));
    const cont = h('div');
    const carregar = async () => {
      const s = await api('GET', `/api/equipes/sugestao?estabelecimento_id=${est.value}&data=${data.value}`);
      const comp = qual.value === 'atual' && s.comparativoAtual ? s.comparativoAtual : s.comparativo;
      trocar(cont, h('div', { class: 'aviso' }, s.observacao || ''),
        comp ? comparativoEquipes(comp, s.data, qual.value === 'atual' && s.comparativoAtual ? 'atual' : 'sugerida') : null,
        h('div', { class: 'duas-colunas' }, ...(s.times || []).map(t => h('div', { class: 'cartao' }, h('h2', {}, t.rotulo || equipeRotulo(t.time)),
          h('ul', { class: 'lista-simples' }, t.pessoas.map(p => h('li', {}, p.nome, ' ', p.gerencia ? etiqueta('Gerência') : null, p.mentor ? etiqueta('Mentor') : null, p.novato ? etiqueta('Novato', 'azul') : null, p.muda ? etiqueta('muda de equipe', 'laranja') : null)))))),
        h('div', { class: 'cartao' }, h('h3', {}, 'Por que esta divisão'), h('ul', {}, (s.explicacao || []).map(x => h('li', {}, x))),
          s.conflitos?.length ? h('div', { class: 'aviso erro' }, 'Conflitos: ', s.conflitos.join('; ')) : h('div', { class: 'aviso ok' }, 'Sem conflitos nas regras configuradas.')),
        Object.keys(s.sugestao || {}).length ? h('button', { class: 'primario', onclick: async () => { if (!confirm('Aplicar esta composição de equipes? A decisão fica registrada na auditoria.')) return; await api('POST', '/api/equipes/aplicar', { divisao: s.sugestao }); toast('Equipes aplicadas.'); carregar(); } }, 'Aprovar e aplicar') : null);
    };
    est.onchange = carregar; data.onchange = carregar; qual.onchange = carregar; await carregar();
    return [tituloVisao('Composição das equipes de almoço'), h('div', { class: 'linha-acoes filtros' }, campo('Loja', est), campo('Comparar', qual), campo('Data (cobertura efetiva)', data)), cont];
  },

  async academia() {
    const mods = await api('GET', '/api/academia/modulos');
    const modulo = h('select', {}, opcoes(mods.map(m => [m.id, m.nome]), 'atendimento'));
    const status = h('select', {}, opcoes(Object.entries(STATUS_Q), '', 'Todos os status'));
    const cont = h('div');
    const carregar = async () => {
      const [qs, cs] = await Promise.all([api('GET', `/api/questoes?modulo=${modulo.value}${status.value ? '&status=' + status.value : ''}`), api('GET', `/api/conteudos?modulo=${modulo.value}`)]);
      trocar(cont, 
        h('div', { class: 'cartao' }, h('h2', {}, `Biblioteca (${cs.length})`),
          tabela([{ titulo: 'Título', valor: c => c.titulo }, { titulo: 'Tipo', valor: c => c.tipo }, { titulo: 'Minutos', valor: c => c.minutos || '—' }, { titulo: 'Status', valor: c => etiqueta(STATUS_Q[c.status], c.status === 'aprovado' ? 'verde' : null) },
            { titulo: '', valor: c => acoesStatus('conteudos', c, carregar) }], cs, c => dialogo(c.titulo, h('pre', { class: 'corpo' }, c.corpo || c.url || ''), EU.usuario.papel === 'gerente' && c.codigo ? [h('button', { type: 'button', onclick: () => proporMelhoria('material', c.codigo, c.titulo) }, 'Propor melhoria')] : undefined))),
        h('div', { class: 'cartao' }, h('h2', {}, `Banco de questões (${qs.length})`),
          h('p', { class: 'muted' }, 'Questões preliminares entram como rascunho. Somente a administração aprova; só questões aprovadas entram em provas.'),
          tabela([{ titulo: 'Código', valor: q => q.codigo }, { titulo: 'Dif.', valor: q => q.dificuldade }, { titulo: 'Tipo', valor: q => q.tipo },
            { titulo: 'Enunciado', valor: q => q.enunciado.length > 110 ? q.enunciado.slice(0, 110) + '…' : q.enunciado },
            { titulo: 'Status', valor: q => h('span', {}, etiqueta(STATUS_Q[q.status], q.status === 'aprovado' ? 'verde' : null), q.revisao_pendente ? [' ', etiqueta('Revisão humana pendente', 'laranja')] : null) },
            { titulo: '', valor: q => acoesStatus('questoes', q, carregar) }], qs, q => verQuestao(q, carregar))));
    };
    modulo.onchange = status.onchange = carregar; await carregar();
    return [h('h1', {}, 'Academia Mundial'), h('p', { class: 'lema-discreto' }, 'MISSÃO MUNDIAL — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”'), h('div', { class: 'linha-acoes filtros' }, modulo, status,
      h('button', { onclick: verMetodo }, 'Método de atendimento'), h('button', { onclick: verChecklist }, 'Checklist de observação')), cont];
  },

  async avaliacoes() {
    const [provas, fs] = await Promise.all([api('GET', '/api/provas'), api('GET', '/api/funcionarios')]);
    const blocos = [tituloVisao('Avaliações')];
    if (EU.usuario.papel !== 'avaliador') {
      const func = h('select', {}, opcoes(fs.map(f => [f.id, f.nome]), '', 'Selecione o funcionário'));
      const mod = h('select', {}, opcoes([['atendimento', 'Atendimento'], ['cultura', 'Cultura empresarial']], 'atendimento'));
      blocos.push(h('div', { class: 'cartao' }, h('h2', {}, 'Nova avaliação'), h('div', { class: 'duas-colunas' }, campo('Funcionário', func), campo('Módulo', mod)),
        h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: async () => {
          if (!func.value) return toast('Selecione o funcionário.');
          try { const p = await api('POST', '/api/provas', { funcionario_id: func.value, modulo: mod.value, tipo: 'diagnostica' }); await gerarCodigo(func.value, p.id); recarregar(); } catch (e) { toast(erroTexto(e)); }
        } }, 'Gerar prova e código de acesso')),
        h('p', { class: 'muted' }, 'O funcionário entra em /avaliacao no tablet ou computador da loja com o código de 8 dígitos (válido por 30 minutos) e a própria senha.')));
    }
    const pend = provas.filter(p => p.pendente_revisao);
    if (pend.length) blocos.push(h('div', { class: 'cartao cor-laranja' }, h('h2', {}, 'Correções humanas pendentes'), tabela([{ titulo: 'Funcionário', valor: p => p.nome }, { titulo: 'Finalizada', valor: p => brHora(p.finalizada_em) }], pend, corrigirProva)));
    blocos.push(h('div', { class: 'cartao' }, h('h2', {}, 'Provas'), tabela([
      { titulo: 'Funcionário', valor: p => p.nome }, { titulo: 'Módulo', valor: p => p.modulo }, { titulo: 'Tipo', valor: p => p.tipo },
      { titulo: 'Status', valor: p => etiqueta(p.status.replace('_', ' '), p.status === 'finalizada' ? 'verde' : p.status === 'agendada' ? 'azul' : null) },
      { titulo: 'Disponível em', valor: p => br(p.disponivel_em) }, { titulo: 'Nota', valor: p => EU.usuario.papel === 'avaliador' ? '—' : p.nota != null ? `${p.nota}%` : '—' },
      { titulo: '', valor: p => ['disponivel', 'em_andamento'].includes(p.status) && EU.usuario.papel !== 'avaliador' ? botaoAcao('Código de acesso', () => gerarCodigo(p.funcionario_id, p.id)) : '' },
    ], provas)));
    return blocos;
  },

  // §16 Central de treinamentos: necessidade → sugestão → programação → execução → registro → reavaliação → resultado.
  async treinamentos() {
    const [nec, lista, comps, funcs] = await Promise.all([api('GET', '/api/treinamentos/necessidades'), api('GET', '/api/treinamentos'), api('GET', '/api/competencias'), api('GET', '/api/funcionarios')]);
    const fr = filtrosDaRota();
    const sel = (rot, lista, v, vazio) => campo(rot, h('select', { 'aria-label': rot }, opcoes(lista, v || '', vazio)));
    const fComp = sel('Competência', comps.competencias.filter(c => c.ativo).map(c => [c.id, c.nome]), fr.competencia, 'Todas');
    const fFunc = sel('Função', ESTRUTURA.funcoes.map(f => [f.id, f.nome]), fr.funcao, 'Todas');
    const fPrio = sel('Prioridade', Object.entries(PRIO_TREINO), fr.prioridade, 'Todas');
    const fMod = sel('Modalidade', Object.entries(MOD_TREINO), fr.modalidade, 'Todas');
    const cont = h('div');
    const combinar = new Set();
    const botaoCombinar = h('button', { type: 'button', disabled: true, onclick: () => {
      const gs = nec.filter(g => combinar.has(g.competencia_id)), pessoas = [...new Map(gs.flatMap(g => g.pessoas).map(p => [p.id, p])).values()];
      const lojas = new Set(pessoas.map(p => p.estabelecimento_id)), n = pessoas.length;
      programarTreino({ combinado: true, competencia: gs.map(g => g.competencia).join(' + '), pessoas, prioridade: gs.some(g => g.prioridade === 'critica') ? 'critica' : 'moderada',
        modalidadeSugerida: n === 1 ? 'individual' : n === 2 ? 'dupla' : lojas.size > 1 ? 'entre_lojas' : 'coletivo', formatoSugerido: n === 1 ? 'individual' : n === 2 ? 'dupla' : 'coletivo',
        duracaoSugerida: Math.max(...gs.map(g => g.duracaoSugerida || 30)), mentores: [...new Map(gs.flatMap(g => g.mentores).map(m => [m.id, m])).values()], conteudos: gs.flatMap(g => g.conteudos) });
    } }, 'Programar combinado');
    const atualizarCombinar = () => { botaoCombinar.disabled = combinar.size < 2; botaoCombinar.textContent = combinar.size >= 2 ? `Programar combinado (${combinar.size})` : 'Programar combinado'; };
    const desenhar = () => {
      const [vc, vf, vp, vm] = [fComp, fFunc, fPrio, fMod].map(x => x.querySelector('select').value);
      const funcao = id => funcs.find(f => f.id === id)?.funcao_id;
      const necF = nec.filter(g => (!vc || g.competencia_id === vc) && (!vp || g.prioridade === vp) && (!vm || g.modalidadeSugerida === vm) && (!vf || g.pessoas.some(p => p.funcao_id === vf)));
      const lisF = lista.filter(t => (!vc || t.competencia_id === vc) && (!vp || t.prioridade === vp) && (!vm || t.modalidade === vm) && (!vf || t.participantes.some(p => funcao(p.funcionario_id) === vf)));
      const conta = e => lisF.filter(t => t.etapa === e).length;
      const etapas = [['Necessidades', necF.reduce((s, g) => s + g.pendentes, 0), 'pessoas sem treino programado'], ['Sugestões', necF.length, 'grupos por competência'],
        ['Programados', conta('programacao'), 'aguardando a data'], ['Execução', conta('execucao'), 'aguardando registro'], ['Reavaliação', conta('reavaliacao'), 'aguardando nova avaliação'], ['Resultado', conta('resultado'), 'com evolução medida']];
      trocar(cont,
        h('ol', { class: 'fluxo-treino', 'aria-label': 'Etapas do fluxo' }, etapas.map(([t, n, d]) => h('li', {}, h('strong', { class: 'kpi' }, n), h('span', {}, t), h('span', { class: 'detalhe' }, d)))),
        h('section', { class: 'cartao' }, h('h2', {}, `Necessidades e sugestões (${necF.length})`),
          h('p', { class: 'detalhe' }, 'A partir dos planos de desenvolvimento ativos (prioridades crítica e moderada). A sugestão de formato é apoio: a gerência decide e programa.'),
          necF.length ? h('div', { class: 'grade-treinos' }, necF.map(g => h('article', { class: `treino-card prio-${g.prioridade}` },
            h('div', { class: 'evo-cabeca' }, h('h3', {}, g.competencia || 'Competência'), etiqueta(PRIO_TREINO[g.prioridade], g.prioridade === 'critica' ? 'vermelho' : 'laranja')),
            h('div', { class: 'resumo' }, etiqueta(`Sugestão: ${MOD_TREINO[g.modalidadeSugerida]} • ${g.duracaoSugerida} min`, 'azul'), g.funcoes.length ? etiqueta(g.funcoes.join(', ')) : null, g.exigidaPor ? etiqueta(`${g.proporcao}% de quem precisa (${g.pessoas.length}/${g.exigidaPor})`) : null),
            h('p', { class: 'detalhe' }, g.justificativa),
            h('ul', { class: 'lista-simples' }, g.pessoas.map(p => h('li', {}, p.nome, ' ', etiqueta(p.nivel === 'critica' ? 'crítica' : 'moderada', p.nivel === 'critica' ? 'vermelho' : 'laranja'), p.programado ? etiqueta('já programado', 'verde') : null))),
            h('div', { class: 'detalhe' }, `Mentores possíveis: ${g.mentores.length ? g.mentores.slice(0, 3).map(m => m.nome).join(', ') + (g.mentores.length > 3 ? ` e mais ${g.mentores.length - 3}` : '') : 'nenhum habilitado e autônomo'} • Conteúdos aprovados: ${g.conteudos.length}`),
            g.pendentes ? h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: () => programarTreino(g) }, 'Programar'),
              h('label', { class: 'linha-check' }, h('input', { type: 'checkbox', checked: combinar.has(g.competencia_id), onchange: e => { e.target.checked ? combinar.add(g.competencia_id) : combinar.delete(g.competencia_id); atualizarCombinar(); } }), ' Combinar')) : etiqueta('Todos já programados', 'verde')))) : h('p', { class: 'muted' }, 'Nenhuma necessidade com os filtros atuais.'),
          h('div', { class: 'linha-acoes' }, botaoCombinar, h('button', { onclick: () => programarTreino(null) }, 'Programar treinamento avulso')),
          h('p', { class: 'detalhe' }, 'Combinar une necessidades semelhantes (ex.: competências do mesmo segmento) numa única atividade, evitando treinamentos redundantes.')),
        h('section', { class: 'cartao' }, h('h2', {}, `Treinamentos (${lisF.length})`),
          tabela([{ titulo: 'Data e hora', tipo: 'data', valor: t => h('span', { class: 'data' }, brHora(t.inicio)) }, { titulo: 'Treinamento', valor: t => h('div', {}, h('strong', {}, t.titulo), detalhe([t.competencia, t.conteudo ? `Conteúdo: ${t.conteudo}` : null].filter(Boolean).join(' • '))) },
            { titulo: 'Modalidade', valor: t => `${MOD_TREINO[t.modalidade]} • ${t.duracao_min} min` }, { titulo: 'Participantes', valor: t => t.participantes.map(p => p.nome + (p.presenca === 'ausente' ? ' (ausente)' : '')).join(', ') },
            { titulo: 'Mentor', valor: t => t.mentor || '—' }, { titulo: 'Etapa', valor: t => [etiqueta(...ETAPA_TREINO[t.etapa]), t.status === 'programado' && t.confirmacao !== 'confirmada' ? etiqueta(t.confirmacao === 'aguardando_aprovacao' ? 'Aguarda aprovação' : 'Aguarda confirmação', t.confirmacao === 'aguardando_aprovacao' ? 'laranja' : 'azul') : null] },
            { titulo: 'Ação', valor: t => t.etapa === 'execucao' ? botaoAcao('Registrar realização', () => registrarTreino(t)) : t.etapa === 'programacao' ? [
              t.confirmacao !== 'confirmada' ? botaoAcao(t.confirmacao === 'aguardando_aprovacao' ? 'Aprovar' : 'Confirmar', () => confirmarItem({ origem: 'treinamento', id: t.id }, t)) : null,
              botaoAcao('Reagendar', () => reagendarItem({ origem: 'treinamento', id: t.id }, t)), botaoAcao('Cancelar', () => cancelarTreino(t), { classe: 'perigo' })] : botaoAcao('Detalhes', () => verTreino(t)) }], lisF)));
    };
    for (const f of [fComp, fFunc, fPrio, fMod]) f.querySelector('select').onchange = desenhar;
    desenhar();
    return [tituloVisao('Central de treinamentos'),
      h('div', { class: 'aviso' }, 'Horários sugeridos somente dentro da jornada de todos os envolvidos, fora do almoço, folgas, férias, ausências, feriados e outras atividades, preservando a cobertura da loja. Nenhum treinamento é concluído automaticamente. Veja também a Agenda Mundial.'),
      h('div', { class: 'linha-acoes filtros' }, fComp, fFunc, fPrio, fMod), cont];
  },

  async certificados() {
    const lista = await api('GET', '/api/certificados');
    const blocos = [tituloVisao('Certificados'), h('p', { class: 'muted' }, 'Certificação interna e não acadêmica. Numeração global AM-AAAA-NNNNNN, sem reutilização. Validação pública mostra somente o mínimo necessário.')];
    if (EU.usuario.papel === 'admin') blocos.push(h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: emitirCertificado }, 'Emitir certificado'), h('button', { onclick: verLivro }, 'Livro de registro')));
    blocos.push(tabela([{ titulo: 'Número', tipo: 'codigo', valor: c => c.numero }, { titulo: 'Funcionário', valor: c => c.nome_funcionario }, { titulo: 'Certificação', valor: c => c.titulo },
      { titulo: 'Carga', valor: c => `${c.carga_horaria} h` }, { titulo: 'Status', valor: c => etiqueta(c.status === 'emitido' ? 'Emitido' : 'Cancelado', c.status === 'emitido' ? 'verde' : 'vermelho') },
      { titulo: '', valor: c => [h('a', { class: 'botao', href: `/api/certificados/${c.numero}/pdf`, target: '_blank', rel: 'noopener' }, 'PDF'), h('a', { class: 'botao', href: `/api/certificados/${c.numero}/pdf?segunda_via=1`, target: '_blank', rel: 'noopener' }, '2ª via'),
        EU.usuario.papel === 'admin' && c.status === 'emitido' ? botaoAcao('Cancelar', () => cancelarCertificado(c), { classe: 'perigo' }) : null] }], lista));
    return blocos;
  },

  async comunicacao() {
    const [ns, cfg] = await Promise.all([api('GET', '/api/notificacoes'), api('GET', '/api/config/comunicacao')]);
    const end = h('input', { type: 'url', value: cfg.linkBase && cfg.linkBase !== 'https://plataforma.local' ? cfg.linkBase : '', placeholder: 'https://endereco-da-plataforma', 'aria-label': 'Endereço público da plataforma' });
    const salvarEnd = async () => { await api('PUT', '/api/config/comunicacao', { ...cfg, linkBase: end.value.trim() }); toast('Endereço salvo.'); recarregar(); };
    return [h('h1', {}, 'Comunicação'), h('div', { class: 'aviso' }, 'Envio real desativado nesta etapa: as mensagens passam pelo simulador. A API oficial do WhatsApp fica bloqueada até credenciais, modelos aprovados e autorização.'),
      h('section', { class: 'cartao' }, h('h2', {}, 'Endereço da plataforma'), h('p', { class: 'muted' }, 'Usado no QR Code de validação dos certificados e nos links das mensagens. Defina o endereço pelo qual as lojas acessam a plataforma.'),
        h('div', { class: 'linha-acoes' }, end, botaoAcao('Salvar endereço', salvarEnd))),
      h('div', { class: 'linha-acoes' }, h('button', { onclick: async () => { const r = await api('POST', '/api/notificacoes/processar', {}); toast(`Fila processada: ${JSON.stringify(r)}`); recarregar(); } }, 'Processar fila agora (simulador)')),
      tabela([{ titulo: 'Quando', valor: n => brHora(n.criada_em) }, { titulo: 'Para', valor: n => n.nome }, { titulo: 'Canal', valor: n => n.canal }, { titulo: 'Mensagem', valor: n => n.texto },
        { titulo: 'Status', valor: n => etiqueta(n.status, n.status === 'enviada' ? 'verde' : n.status === 'falhou' ? 'vermelho' : null) }, { titulo: 'Tentativas', valor: n => n.tentativas }], ns)];
  },

  async integracoes() {
    const s = await api('GET', '/api/integracoes/status');
    const linha = (nome, obj) => h('div', { class: 'cartao' }, h('h3', {}, nome), h('ul', {}, Object.entries(obj).map(([k, v]) => h('li', {}, `${k}: ${v}`))));
    const est = h('select', {}, opcoes(ESTRUTURA.estabelecimentos.map(e => [e.id, e.nome]), ESTRUTURA.estabelecimentos[0]?.id));
    return [h('h1', {}, 'Integrações'), h('p', { class: 'muted' }, 'Nenhuma API foi inventada: integrações dependem de documentação oficial dos fornecedores.'),
      linha('Easydots (ponto)', s.easydots), linha('ERP Five', s.erpFive), linha('WhatsApp', s.whatsapp),
      h('div', { class: 'cartao' }, h('h3', {}, 'Ponto por arquivo (Excel/CSV)'), h('div', { class: 'linha-acoes' }, h('a', { href: '/api/integracoes/ponto/modelo.xlsx' }, 'Baixar modelo'),
        EU.usuario.papel === 'admin' ? importador('/api/integracoes/ponto/importar', 'Importar ponto (prévia)') : null)),
      EU.usuario.papel === 'admin' ? h('div', { class: 'cartao' }, h('h3', {}, 'Migrar funcionários da Escala 5×2'), h('p', { class: 'muted' }, 'Use o arquivo de backup (JSON) exportado pela Escala 5×2. O app de escala não é alterado.'),
        campo('Estabelecimento de destino', est), importador(() => `/api/integracoes/escala5x2/importar?estabelecimento_id=${est.value}`, 'Importar backup (prévia)')) : null];
  },

  async relatorios() {
    const link = (tipo, rot, base = '/api/relatorios/exportar/') => h('li', {}, rot, ': ', h('a', { href: PM.comLoja(`${base}${tipo}?formato=xlsx`) }, 'Excel'), ' · ', h('a', { href: PM.comLoja(`${base}${tipo}?formato=csv`) }, 'CSV'));
    const eq = await api('GET', '/api/relatorios/equipe');
    return [tituloVisao('Relatórios'), h('div', { class: 'cartao' }, h('ul', {}, link('ferias', 'Situação de férias'), link('equipe', 'Competências da equipe (sem notas individuais)'),
      EU.usuario.papel === 'admin' ? link('competencias-individual', 'Competências individuais (restrito à administração)') : null, link('exportar', 'Mundial Evolution — índice por loja com denominadores e critérios', '/api/evolution/'),
      h('li', { class: 'muted' }, `Filtro aplicado: ${consolidado() ? 'consolidado (todas as lojas autorizadas)' : lojaPorId(PM.lojaAtual() || lojaFixa())?.nome}. Cada arquivo traz período, estabelecimento e data de emissão.`))),
      h('div', { class: 'cartao' }, h('h2', {}, `Equipe (${eq.pessoas} pessoas)`), tabela([{ titulo: 'Competência', valor: l => l.competencia }, { titulo: 'Autônomos', valor: l => l.autonomos }, { titulo: 'Abaixo da meta', valor: l => l.abaixoDaMeta }, { titulo: 'Não avaliados', valor: l => l.naoAvaliados }], eq.competencias)),
      h('div', { class: 'linha-acoes' }, h('button', { onclick: () => print() }, 'Imprimir'))];
  },

  async sistema(arg) {
    if (arg === 'backup') return TELAS['sistema-backup']();
    const [us, aud] = await Promise.all([api('GET', '/api/usuarios'), api('GET', '/api/auditoria')]);
    return [h('h1', {}, 'Usuários e sistema'),
      h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: novoUsuario }, 'Novo usuário'),
        h('button', { type: 'button', onclick: () => window.criarAcessosLote() }, 'Criar acessos dos funcionários'),
        h('a', { class: 'botao', href: '#sistema/backup' }, 'Backup e restauração')),
      h('div', { class: 'cartao' }, h('h2', {}, 'Usuários'), tabela([{ titulo: 'Nome', valor: u => u.nome }, { titulo: 'Login', valor: u => u.login }, { titulo: 'Perfil', valor: u => u.papel }, { titulo: 'Loja', valor: u => u.estabelecimento_id ? nomeEst(u.estabelecimento_id) : 'Todas' }, { titulo: 'Ativo', valor: u => u.ativo ? 'Sim' : 'Não' }], us)),
      h('div', { class: 'cartao' }, h('h2', {}, 'Auditoria (registro imutável)'), tabela([{ titulo: 'Quando', valor: a => brHora(a.quando) }, { titulo: 'Usuário', valor: a => a.usuario || '—' }, { titulo: 'Ação', valor: a => a.acao }, { titulo: 'Entidade', valor: a => a.entidade || '' }], aud.slice(0, 100)))];
  },

  // Backup integral (banco + arquivos, cifrado) e restauração validada — somente administração.
  async 'sistema-backup'() {
    const d = await api('GET', '/api/sistema/backups');
    const tam = n => n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
    const saida = h('div', { 'aria-live': 'polite' });
    const relatorio = (titulo, r) => trocar(saida, h('div', { class: 'cartao' }, h('h3', {}, titulo),
      r.ok === false ? h('div', { class: 'aviso erro' }, (r.erros || []).join(' ')) : h('div', { class: 'aviso ok' }, 'Aprovado: autenticidade, hashes de todos os arquivos, integridade do banco, versão do esquema e contagens conferidas.'),
      r.resumo ? h('p', { class: 'detalhe' }, `Criado em ${brHora(r.resumo.criadoEm)} • ${r.resumo.arquivosMateriais} arquivo(s) de material • ${r.resumo.registros} registros • esquema ${r.resumo.esquema} • versão ${r.resumo.app}`) : null,
      r.avisos?.length ? h('ul', {}, ...r.avisos.map(a => h('li', {}, a))) : null));
    const acao = (rot, fn) => botaoAcao(rot, async () => { try { await fn(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } });
    const restaurar = b => {
      const conf = h('input', { autocomplete: 'off', 'aria-label': 'Digite RESTAURAR' }), msg = h('div');
      const dl = dialogo('Restaurar backup', h('div', {},
        h('div', { class: 'aviso' }, `A base atual será substituída pelo backup de ${brHora(b.criadoEm)}. Antes, o sistema faz um backup preventivo e valida o arquivo; se algo falhar, a base atual é mantida. Durante a troca o sistema fica em manutenção e todos precisarão entrar de novo.`),
        campo('Digite RESTAURAR para confirmar', conf), msg),
        [h('button', { class: 'perigo', onclick: async () => { try { const r = await api('POST', `/api/sistema/backups/${encodeURIComponent(b.arquivo)}/restaurar`, { confirmacao: conf.value.trim() });
          dl.close(); alert(`Base restaurada. Backup preventivo: ${r.preventivo}. Entre novamente.`); location.hash = ''; location.reload(); } catch (e) { trocar(msg, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Restaurar')]);
    };
    const pol = d.politica, auto = h('input', { type: 'checkbox', checked: pol.automatico }), dias = h('input', { type: 'number', min: 7, value: pol.manterDias ?? '', placeholder: 'nunca apagar' }), minimo = h('input', { type: 'number', min: 3, value: pol.manterMinimo });
    return [tituloVisao('Backup e restauração'),
      h('div', { class: 'aviso' }, 'Backup integral: banco de dados, arquivos dos materiais, logo, assinaturas autorizadas e configurações, com manifesto (versão, tamanhos e SHA-256) e cifra autenticada AES-256-GCM. Ambiente: ', h('strong', {}, d.ambiente === 'demonstracao' ? 'demonstração' : 'produção'), '.'),
      h('div', { class: 'cartao' }, h('h2', {}, 'Situação'),
        h('p', {}, d.ultimo ? `Último backup: ${brHora(d.ultimo.em)} (${d.ultimo.motivo === 'manual' ? 'manual' : d.ultimo.motivo === 'diario' ? 'diário' : d.ultimo.motivo.replace('_', ' ')})${d.ultimo.avisos ? ` • ${d.ultimo.avisos} aviso(s)` : ''}.` : 'Nenhum backup realizado ainda.'),
        d.falha && (!d.ultimo || d.falha.em > d.ultimo.em) ? h('div', { class: 'aviso erro' }, `Falha no backup automático em ${brHora(d.falha.em)}: ${d.falha.erro}`) : null,
        h('p', {}, d.chave ? ['Chave de cifra: ', h('span', { class: 'codigo' }, d.chave.impressao), ` (${d.chave.origem}).`] : 'A chave de cifra será criada no primeiro backup.'),
        h('div', { class: 'aviso' }, 'Guarde uma cópia da chave (dados/chaves/backup.key ou a variável MUNDIAL_CHAVE_BACKUP) em local separado dos backups, por exemplo um pendrive guardado no cofre. Sem a chave, nenhum backup pode ser lido.'),
        h('div', { class: 'linha-acoes' }, acao('Fazer backup agora', async () => { const r = await api('POST', '/api/sistema/backup', {}); toast(`Backup criado: ${r.arquivo}`); recarregar(); }))),
      h('div', { class: 'cartao' }, h('h2', {}, `Backups disponíveis (${d.lista.length})`),
        d.lista.length ? tabela([{ titulo: 'Criado em', valor: b => b.erro ? '—' : h('span', { class: 'data' }, brHora(b.criadoEm)) }, { titulo: 'Tipo', valor: b => b.erro ? etiqueta('Ilegível', 'vermelho') : b.motivoRotulo },
          { titulo: 'Tamanho', valor: b => h('span', { class: 'nowrap' }, tam(b.tamanho)) }, { titulo: 'Conteúdo', valor: b => b.erro ? b.erro : `banco + ${b.entradas - 1} arquivo(s) • esquema ${b.esquema}` },
          { titulo: 'Ações', valor: b => b.erro ? '' : h('div', { class: 'linha-acoes' },
            acao('Validar', async () => relatorio(`Validação — ${brHora(b.criadoEm)}`, await api('POST', `/api/sistema/backups/${encodeURIComponent(b.arquivo)}/validar`, {}))),
            acao('Testar restauração', async () => { const r = await api('POST', `/api/sistema/backups/${encodeURIComponent(b.arquivo)}/testar`, {}); relatorio(`Teste de restauração isolada — ${brHora(b.criadoEm)} (a base em uso não foi tocada)`, r); }),
            h('button', { type: 'button', class: 'perigo', onclick: () => restaurar(b) }, 'Restaurar')) }], d.lista)
          : h('p', { class: 'muted' }, 'Nenhum backup nesta instalação.'),
        h('p', { class: 'detalhe' }, 'Para restaurar um backup guardado fora, copie o arquivo .mbk para a pasta dados/backups. Backups de outro ambiente (demonstração × produção) são recusados.')),
      saida,
      h('div', { class: 'cartao' }, h('h2', {}, 'Política'),
        h('div', { class: 'form-grade' }, h('label', { class: 'linha-check largura-total' }, auto, ' Backup diário automático'), campo('Apagar backups com mais de (dias)', dias), campo('Manter sempre no mínimo', minimo)),
        h('p', { class: 'detalhe' }, 'Sem um prazo informado, nenhum backup é apagado. Backups também são feitos automaticamente antes de cada atualização do sistema e antes de cada restauração.'),
        h('div', { class: 'linha-acoes' }, acao('Salvar política', async () => { await api('PUT', '/api/sistema/backup/politica', { automatico: auto.checked, manterDias: dias.value === '' ? null : Number(dias.value), manterMinimo: Number(minimo.value) }); toast('Política salva.'); })))];
  },

  // Assistente de implantação: etapas com progresso salvo, evidência detectada no sistema e ativação só por confirmação expressa.
  async implantacao() {
    const [s, feriados] = await Promise.all([api('GET', '/api/implantacao'), api('GET', '/api/feriados')]);
    const ROT = { pendente: ['Pendente', 'laranja'], concluida: ['Concluída', 'verde'], provisoria: ['Provisória', 'azul'] };
    const marcar = e => {
      const sit = h('select', {}, opcoes([['concluida', 'Concluída'], ['provisoria', 'Provisória (com justificativa)'], ['pendente', 'Pendente']], e.situacao === 'pendente' ? 'concluida' : e.situacao));
      const obs = h('textarea', { rows: 3, maxlength: 500 }, e.observacao || ''), msg = h('div');
      const d = dialogo(`Etapa: ${e.titulo}`, h('div', {}, e.evidencia ? h('div', { class: 'aviso ok' }, 'Há registros desta etapa no sistema.') : h('div', { class: 'aviso' }, 'Sem registros desta etapa no sistema: descreva como foi concluída ou o que ficou provisório.'),
        campo('Situação', sit), campo('Observação', obs), msg),
        [h('button', { class: 'primario', onclick: async () => { try { await api('POST', `/api/implantacao/etapas/${e.id}`, { situacao: sit.value, observacao: obs.value }); d.close(); toast('Etapa atualizada.'); recarregar(); } catch (x) { trocar(msg, h('div', { class: 'aviso erro' }, erroTexto(x))); } } }, 'Salvar')]);
    };
    const fData = h('input', { type: 'date' }), fNome = h('input', { placeholder: 'Ex.: aniversário do município' }), fLoja = h('select', {}, opcoes(LOJAS().map(l => [l.id, l.nome]), LOJAS()[0]?.id)), fMsg = h('div');
    const locais = feriados.filter(f => f.estabelecimento_id);
    const conf = h('input', { autocomplete: 'off', 'aria-label': 'Digite ATIVAR' }), aMsg = h('div');
    return [tituloVisao('Implantação'),
      EU.demo ? h('div', { class: 'aviso' }, 'Ambiente de demonstração: as etapas são apenas ilustrativas e a demonstração nunca vira produção.') : null,
      EU.ambiente === 'academia_testes' ? h('div', { class: 'aviso' }, 'Ambiente de testes da Academia: as etapas são apenas ilustrativas e este ambiente nunca vira produção.') : null,
      s.ativa ? h('div', { class: 'aviso ok' }, `Produção ativada em ${brHora(s.ativadaEm)}.`) : h('div', { class: 'aviso' }, 'Implantação em andamento: a operação real só é ativada depois que todas as etapas obrigatórias estiverem concluídas ou marcadas como provisórias com justificativa.'),
      h('div', { class: 'cartao' }, h('h2', {}, 'Etapas'),
        tabela([{ titulo: 'Etapa', valor: e => [e.titulo, e.obrigatoria ? '' : h('span', { class: 'muted' }, ' (opcional)')] },
          { titulo: 'No sistema', valor: e => e.evidencia ? etiqueta('Com registros', 'verde') : etiqueta('Sem registros', 'neutro') },
          { titulo: 'Situação', valor: e => etiqueta(...ROT[e.situacao]) }, { titulo: 'Observação', valor: e => e.observacao || '—' },
          { titulo: 'Ações', valor: e => h('div', { class: 'linha-acoes' }, h('a', { class: 'botao', href: e.tela }, 'Abrir'), !s.ativa && !EU.demo && EU.ambiente !== 'academia_testes' ? h('button', { type: 'button', onclick: () => marcar(e) }, 'Marcar') : null) }], s.etapas)),
      h('div', { class: 'cartao' }, h('h2', {}, 'Calendário local (feriados municipais e estaduais)'),
        h('p', { class: 'detalhe' }, 'Os feriados nacionais já vêm cadastrados. Inclua os feriados municipais/estaduais de cada loja conforme o calendário oficial e a convenção coletiva vigente.'),
        locais.length ? tabela([{ titulo: 'Data', valor: f => h('span', { class: 'data' }, br(f.data)) }, { titulo: 'Feriado', valor: f => f.nome }, { titulo: 'Loja', valor: f => nomeEst(f.estabelecimento_id) },
          { titulo: 'Ação', valor: f => botaoAcao('Excluir', async () => { if (!confirm(`Excluir o feriado ${br(f.data)} (${f.nome})?`)) return; try { await api('DELETE', `/api/feriados/${f.id}`); toast('Feriado excluído.'); recarregar(); } catch (e) { toast(erroTexto(e)); } }) }], locais) : h('p', { class: 'muted' }, 'Nenhum feriado local cadastrado.'),
        h('div', { class: 'form-grade' }, campo('Data', fData), campo('Nome', fNome), campo('Loja', fLoja)), fMsg,
        h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: async () => { try { await api('POST', '/api/feriados', { data: fData.value, nome: fNome.value.trim(), estabelecimento_id: fLoja.value }); toast('Feriado incluído.'); recarregar(); } catch (e) { trocar(fMsg, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Incluir feriado'))),
      !s.ativa && !EU.demo && EU.ambiente !== 'academia_testes' ? h('div', { class: 'cartao' }, h('h2', {}, 'Ativar a operação real'),
        s.podeAtivar ? h('p', {}, 'Todas as etapas obrigatórias foram tratadas. Ativar registra a data e o responsável; parâmetros provisórios continuam sinalizados nas telas.') : h('div', { class: 'aviso' }, 'Pendentes: ' + s.faltam.join('; ') + '.'),
        campo('Digite ATIVAR para confirmar', conf), aMsg,
        h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', disabled: !s.podeAtivar, onclick: async () => { try { await api('POST', '/api/implantacao/ativar', { confirmacao: conf.value.trim() }); toast('Produção ativada.'); recarregar(); } catch (e) { trocar(aMsg, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Ativar produção'))) : null];
  },

  async meu() {
    const [p, ev, esp] = await Promise.all([api('GET', '/api/meu/passaporte'), api('GET', '/api/evolution/meu').catch(() => null), api('GET', '/api/meu/espelho').catch(() => null)]);
    const n = ev?.nivel, prox = p.agenda[0];
    const cert = p.certificados.filter(c => c.status === 'emitido').length;
    return [h('h1', {}, `Passaporte de desenvolvimento — ${p.funcionario.nome}`),
      h('p', { class: 'lema-discreto' }, 'MISSÃO MUNDIAL — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”'),
      // §17 Trajetória: visão motivacional do próprio desenvolvimento (somente dados da própria pessoa).
      h('section', { class: 'cartao trajetoria' }, h('h2', {}, 'Minha trajetória'),
        h('div', { class: 'grade-atalhos' },
          n ? h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Nível de evolução'), h('strong', { class: 'kpi' }, n.nome), detalhe(n.proximo ? `Faltam ${n.proximo.faltam} pontos para ${n.proximo.nome}` : 'Nível máximo')) : null,
          h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Treinamentos realizados'), h('strong', { class: 'kpi' }, p.treinamentosRealizados)),
          h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Certificações'), h('strong', { class: 'kpi' }, cert)),
          h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Medalhas'), h('strong', { class: 'kpi' }, ev ? ev.medalhas.filter(m => m.conquistada).length : '—')),
          h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Próxima atividade'), h('strong', {}, prox ? prox.titulo : 'Nenhuma agendada'), prox ? detalhe(brHora(prox.inicio)) : null)),
        p.trilhas?.length ? [h('h3', {}, 'Trilhas de aprendizagem'), h('ul', { class: 'trilhas' }, p.trilhas.map(t => h('li', {},
          h('div', { class: 'trilha-topo' }, h('strong', {}, t.trilha), h('span', { class: 'nowrap' }, `${t.naMeta} de ${t.total} na meta`)),
          barraProgresso(t.progresso || 0, 'var(--ouro-escuro)'),
          detalhe(`${t.autonomas} com autonomia${t.naoAvaliadas ? ` • ${t.naoAvaliadas} ainda não avaliada(s)` : ''}`))))] : null),
      ev ? evolutionIndividual(ev) : null,
      typeof cartaoEspelho === 'function' ? cartaoEspelho(esp) : null,
      h('div', { class: 'grade' },
        h('div', { class: 'cartao' }, h('div', { class: 'kpi-rotulo' }, 'Função'), h('div', {}, `${p.funcionario.funcao || '—'} • ${p.funcionario.estabelecimento}`)),
        h('div', { class: 'cartao' }, h('div', { class: 'kpi-rotulo' }, 'Resultado inicial'), h('div', { class: 'kpi' }, p.resultadoInicial ? `${p.resultadoInicial.nota}%` : '—')),
        h('div', { class: 'cartao' }, h('div', { class: 'kpi-rotulo' }, 'Resultado atual'), h('div', { class: 'kpi' }, p.resultadoAtual ? `${p.resultadoAtual.nota}%` : '—'))),
      h('div', { class: 'cartao' }, h('h2', {}, 'Meu plano de desenvolvimento'), planoView(p.plano)),
      h('div', { class: 'cartao' }, h('h2', {}, 'Agenda'), tabela([{ titulo: 'Quando', valor: a => brHora(a.inicio) }, { titulo: 'Atividade', valor: a => a.titulo }], p.agenda)),
      h('div', { class: 'cartao' }, h('h2', {}, 'Próximas avaliações'), tabela([{ titulo: 'Módulo', valor: x => x.modulo }, { titulo: 'Status', valor: x => x.status }, { titulo: 'Disponível em', valor: x => br(x.disponivelEm) }], p.proximasAvaliacoes)),
      h('div', { class: 'cartao' }, h('h2', {}, 'Certificados'), tabela([{ titulo: 'Número', tipo: 'codigo', valor: c => c.numero }, { titulo: 'Certificação', valor: c => c.titulo }, { titulo: '', valor: c => h('a', { class: 'botao', href: `/api/meu/certificados/${c.numero}/pdf`, target: '_blank', rel: 'noopener' }, 'Baixar PDF') }], p.certificados)),
      h('div', { class: 'cartao' }, h('h2', {}, 'Pedir revisão de um resultado'), (() => {
        const t = h('textarea', { placeholder: 'Explique o que você gostaria que fosse revisto.' });
        return h('div', {}, t, h('div', { class: 'linha-acoes' }, h('button', { onclick: async () => { try { await api('POST', '/api/meu/revisao', { texto: t.value }); toast('Pedido enviado.'); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Enviar pedido')),
          tabela([{ titulo: 'Data', valor: r => br(r.criada_em) }, { titulo: 'Pedido', valor: r => r.texto }, { titulo: 'Resposta', valor: r => r.resposta || (r.status === 'aberta' ? 'Aguardando' : '') }], p.revisoes));
      })())];
  },
};

// ---------- Funcionário (detalhe) ----------
async function telaFuncionario(id) {
  const papel = EU.usuario.papel, gestor = papel !== 'avaliador';
  const f = gestor ? await api('GET', `/api/funcionarios/${id}`) : (await api('GET', '/api/funcionarios')).find(x => x.id === id);
  const blocos = [h('a', { href: '#funcionarios' }, '← Funcionários'), h('h1', {}, f.nome),
    h('div', { class: 'linha-acoes' }, etiqueta(nomeEst(f.estabelecimento_id)), etiqueta(nomeFuncao(f.funcao_id)), f.time_almoco ? etiqueta(equipeRotulo(f.time_almoco)) : null,
      f.necessita_acompanhamento ? etiqueta('Em integração', 'azul') : null, f.nivel_carreira ? etiqueta(`Nível ${f.nivel_carreira}`) : null)];
  if (gestor) blocos.push(h('div', { class: 'linha-acoes' }, h('button', { onclick: () => editarFuncionario(f) }, 'Editar cadastro'), h('button', { onclick: () => registrarAusencia(f) }, 'Registrar ausência'),
    h('button', { onclick: async () => { try { const p = await api('POST', '/api/provas', { funcionario_id: f.id, modulo: 'atendimento', tipo: 'diagnostica' }); await gerarCodigo(f.id, p.id); } catch (e) { toast(erroTexto(e)); } } }, 'Nova avaliação'),
    papel === 'admin' ? h('a', { href: `/api/funcionarios/${f.id}/exportar` }, 'Exportar dados do titular (LGPD)') : null));
  blocos.push(h('div', { class: 'cartao' }, h('h2', {}, 'Avaliação observada'), h('p', { class: 'muted' }, 'Registre somente comportamentos observáveis no atendimento. Nunca avalie aparência, peso, idade ou características pessoais.'),
    h('div', { class: 'linha-acoes' }, h('button', { onclick: () => avaliacaoObservada(f, 'pratica') }, 'Avaliação prática (checklist)'), gestor ? h('button', { onclick: () => avaliacaoObservada(f, 'gerencia') }, 'Avaliação da gerência') : null,
      gestor ? h('a', { class: 'botao', href: `#desenvolvimento?funcionario=${f.id}` }, 'Espelho profissional') : null,
      h('button', { onclick: () => registrarNivel(f) }, 'Registrar nível de competência'))));
  const cForm = typeof cartaoFormacaoLideranca === 'function' ? await cartaoFormacaoLideranca(f) : null; if (cForm) blocos.push(cForm);
  if (!gestor) return blocos;
  const cTal = typeof cartaoTalentosLideranca === 'function' ? await cartaoTalentosLideranca(f) : null; if (cTal) blocos.push(cTal);
  const [comp, situ, plano, carreira, acomp] = await Promise.all([api('GET', `/api/funcionarios/${id}/competencias`), api('GET', `/api/ferias/funcionario/${id}`), api('GET', `/api/funcionarios/${id}/plano`),
    api('GET', `/api/funcionarios/${id}/carreira`).catch(() => null), api('GET', `/api/funcionarios/${id}/acompanhamentos`)]);
  blocos.push(h('div', { class: 'cartao' }, h('h2', {}, 'Competências'),
    tabela([{ titulo: 'Competência', valor: i => i.competencia }, { titulo: 'Classificação', valor: i => CLASS[i.classificacao] }, { titulo: 'Meta', valor: i => i.meta },
      { titulo: 'Nível', valor: i => i.nivel ?? '—' }, { titulo: 'Situação', valor: i => etiqueta(...SIT[i.situacao]) }], comp.itens)));
  blocos.push(h('div', { class: 'cartao' }, h('h2', {}, 'Plano de desenvolvimento'), planoView(plano)));
  blocos.push(linhaDoTempoCartao(f));
  const ev = await api('GET', `/api/evolution/funcionario/${id}`).catch(() => null);
  if (ev) blocos.push(evolutionIndividual(ev));
  blocos.push(h('div', { class: 'cartao' }, h('h2', {}, 'Férias'), tabela([{ titulo: 'Período', valor: p => h('span', { class: 'periodo' }, h('span', { class: 'data' }, br(p.inicio)), h('span', { class: 'muted' }, ' a '), h('span', { class: 'data' }, br(p.fim))) }, { titulo: 'Saldo', valor: p => p.completo ? `${p.saldo} / ${p.direito} dias` : 'em aquisição' },
    { titulo: 'Programadas', valor: p => p.ferias.filter(x => x.status !== 'cancelada').map(x => `${br(x.inicio)} (${x.dias}d, ${x.status})${x.revisao_administrativa ? ' ⚠ revisão' : ''}`).join('; ') || '—' },
    { titulo: 'Situação', valor: p => { const sit = situacaoFerias(p); return h('div', {}, etiqueta(SIT_FERIAS[sit.chave].rotulo, SIT_FERIAS[sit.chave].cor), detalhe(sit.detalhe)); } },
    { titulo: '', valor: p => p.completo && p.saldo > 0 ? botaoAcao('Programar', () => programarFerias(f, p)) : '' }], situ)));
  if (acomp.length) blocos.push(h('div', { class: 'cartao' }, h('h2', {}, 'Acompanhamento de integração'), tabela([{ titulo: 'Marco', valor: a => `${a.marco_dias} dias` }, { titulo: 'Previsto', valor: a => br(a.previsto_em) }, { titulo: 'Status', valor: a => a.status },
    { titulo: '', valor: a => a.status === 'previsto' ? botaoAcao('Registrar realizado', async () => { const obs = prompt('Observação do acompanhamento:') ?? ''; await api('POST', `/api/acompanhamentos/${a.id}`, { status: 'realizado', observacao: obs }); recarregar(); }) : '' }], acomp)));
  if (carreira) blocos.push(h('div', { class: 'cartao' }, h('h2', {}, 'Carreira (sugestão — decisão humana obrigatória)'), h('pre', { class: 'corpo' }, carreiraTexto(carreira)),
    papel === 'admin' ? h('button', { onclick: () => decidirCarreira(f) }, 'Registrar decisão administrativa') : null));
  return blocos;
}
// §14 Mapa visual da matriz: barra segmentada por competência (verde autônomos, laranja abaixo da meta, cinza não avaliados) + números.
// Sinais derivados só dos dados: concentração = até 1 autônomo; necessidade coletiva = metade ou mais dos que precisam abaixo da meta (mín. 2).
const ORDEM_MAPA = {
  risco: (a, b) => (b.essencialPara > 0 && b.dependenciaEspecialista) - (a.essencialPara > 0 && a.dependenciaEspecialista) || a.qtdAutonomos - b.qtdAutonomos,
  deficiencia: (a, b) => b.abaixo.length - a.abaixo.length, autonomia: (a, b) => a.qtdAutonomos / (a.exigidaPor || 1) - b.qtdAutonomos / (b.exigidaPor || 1),
  nao_avaliados: (a, b) => b.naoAvaliados.length - a.naoAvaliados.length, alfabetica: (a, b) => a.competencia.localeCompare(b.competencia, 'pt-BR'),
  segmento: (a, b) => (a.segmento || '').localeCompare(b.segmento || '', 'pt-BR') || a.competencia.localeCompare(b.competencia, 'pt-BR'),
};
const COB_COR = { sem_autonomo: 'vermelho', dependencia_unica: 'laranja', insuficiente: 'laranja', dados_insuficientes: 'azul', adequada: 'verde' };
function sinaisCompetencia(l) {
  const s = [];
  // BETA 0.5: cobertura configurável por loja/equipe (sem autônomo • dependência única • insuficiente • dados insuficientes).
  if (l.cobertura) { if (l.cobertura.estado !== 'adequada') s.push(['concentracao', l.cobertura.rotulo, COB_COR[l.cobertura.estado]]); }
  else if (l.exigidaPor && l.dependenciaEspecialista) s.push(['concentracao', l.qtdAutonomos ? `Concentração: só ${l.qtdAutonomos} autônomo` : 'Nenhum autônomo', 'laranja']);
  if (l.abaixo.length >= 2 && l.abaixo.length * 2 >= l.exigidaPor) s.push(['coletiva', 'Necessidade coletiva de treinamento', 'azul']);
  return s;
}
function mapaCompetencias(linhas) {
  const ordem = h('select', { 'aria-label': 'Ordenar por' }, opcoes([['risco', 'Risco (concentração em essenciais)'], ['deficiencia', 'Deficiência (abaixo da meta)'], ['autonomia', 'Menor autonomia'],
    ['nao_avaliados', 'Não avaliados'], ['alfabetica', 'Ordem alfabética'], ['segmento', 'Segmento']], PREF.get('mapa_ordem', 'risco')));
  const lista = h('ul', { class: 'mapa-comp' });
  const seg = (n, total, cls, rot) => n ? h('span', { class: `seg ${cls}`, style: `flex-grow:${n}`, title: `${rot}: ${n} de ${total}` }) : null;
  const desenhar = () => {
    PREF.set('mapa_ordem', ordem.value);
    trocar(lista, [...linhas].sort(ORDEM_MAPA[ordem.value] || ORDEM_MAPA.risco).map(l => {
      const aut = l.qtdAutonomos, ab = l.abaixo.length, na = l.naoAvaliados.length, resto = Math.max(0, l.exigidaPor - aut - ab - na);
      const abrir = () => dialogo(l.competencia, h('div', {}, l.segmento ? h('p', { class: 'muted' }, `Segmento: ${l.segmento}`) : null,
        h('p', {}, `Exigida para ${l.exigidaPor} pessoa(s)${l.essencialPara ? ` • essencial para ${l.essencialPara}` : ''}.`),
        ...sinaisCompetencia(l).map(([, t, c]) => etiqueta(t, c)),
        l.cobertura ? h('div', { class: 'detalhe' }, l.cobertura.porLoja.map(x => `${nomeEst(x.loja)}: ${x.rotulo} — ${x.motivo}`).join(' | ')) : null,
        h('h3', {}, `Autônomos (${aut})`), h('p', {}, l.autonomos.map(a => a.nome).join(', ') || '—'),
        h('h3', {}, `Abaixo da meta (${ab})`), h('p', {}, l.abaixo.join(', ') || '—'),
        h('h3', {}, `Não avaliados (${na})`), h('p', {}, l.naoAvaliados.join(', ') || '—'),
        h('p', { class: 'detalhe' }, 'Uso gerencial. Não avaliado não conta como zero.')));
      return h('li', {}, h('button', { type: 'button', class: 'mapa-linha', 'data-multilinha': '', onclick: abrir, 'aria-label': `${l.competencia}: ${aut} autônomos, ${ab} abaixo da meta, ${na} não avaliados de ${l.exigidaPor}` },
        h('span', { class: 'mapa-nome' }, h('strong', {}, l.competencia), l.segmento ? h('span', { class: 'detalhe' }, l.segmento) : null),
        h('span', { class: 'mapa-barra' }, seg(aut, l.exigidaPor, 'aut', 'Autônomos'), seg(resto, l.exigidaPor, 'meta', 'Na meta, sem autonomia'), seg(ab, l.exigidaPor, 'abaixo', 'Abaixo da meta'), seg(na, l.exigidaPor, 'na', 'Não avaliados')),
        h('span', { class: 'mapa-num' }, h('span', { class: 'n-aut' }, `${aut} aut.`), h('span', { class: 'n-ab' }, `${ab} abaixo`), h('span', { class: 'n-na' }, `${na} n/a`), h('span', { class: 'muted' }, `de ${l.exigidaPor}`)),
        h('span', { class: 'mapa-sinais' }, sinaisCompetencia(l).map(([, t, c]) => etiqueta(t, c)))));
    }));
  };
  ordem.onchange = desenhar; desenhar();
  const conc = linhas.filter(l => sinaisCompetencia(l).some(x => x[0] === 'concentracao')).length, col = linhas.filter(l => sinaisCompetencia(l).some(x => x[0] === 'coletiva')).length;
  return h('div', { class: 'cartao' }, h('div', { class: 'evo-cabeca' }, h('h2', {}, 'Mapa de competências'), campo('Ordenar por', ordem)),
    h('div', { class: 'legenda-mapa' }, h('span', {}, h('i', { class: 'seg aut' }), 'Autônomos'), h('span', {}, h('i', { class: 'seg meta' }), 'Na meta, sem autonomia'), h('span', {}, h('i', { class: 'seg abaixo' }), 'Abaixo da meta'), h('span', {}, h('i', { class: 'seg na' }), 'Não avaliados')),
    h('div', { class: 'resumo' }, etiqueta(`${conc} competência(s) com cobertura a atenção`, conc ? 'laranja' : 'verde'), etiqueta(`${col} com necessidade coletiva de treinamento`, col ? 'azul' : 'verde')),
    lista, h('p', { class: 'detalhe' }, 'Toque em uma competência para ver quem está em cada situação. Sinais calculados apenas a partir das avaliações registradas; mínimos de autônomos por loja e por equipe são parâmetros provisórios (Agenda Mundial › Parâmetros).'));
}
// §15 Comparativo visual Equipe A × B: por faixa de almoço (quem fica na loja), teórica (composição) × efetiva (descontadas férias/ausências da data).
function comparativoEquipes(comp, data, qual) {
  const linha = (rot, t, e, fmtv = v => v) => h('tr', {}, h('th', { scope: 'row' }, rot), h('td', {}, fmtv(t)), h('td', { class: t !== e ? 'difere' : '' }, fmtv(e)));
  const pct = v => v == null ? '—' : `${String(v).replace('.', ',')}%`;
  return h('section', { class: 'cartao' }, h('h2', {}, `Comparativo das equipes (${qual === 'atual' ? 'composição atual' : 'composição sugerida'})`),
    h('p', { class: 'detalhe' }, `Durante o almoço de uma equipe, a loja fica com a outra. "Teórica" considera só a composição; "efetiva em ${br(data)}" desconta férias e ausências registradas. Folgas entram quando a escala da loja está sincronizada (Integrações › Escala 5×2). A composição não garante presença da gerência em todos os momentos.`),
    h('div', { class: 'duas-colunas comparativo-equipes' }, comp.map(c => h('div', { class: 'equipe-faixa' },
      h('div', { class: 'evo-cabeca' }, h('h3', {}, `${c.rotulo} na loja`), h('span', { class: 'detalhe' }, `durante o almoço da ${c.almocoDe}`)),
      h('div', { class: 'faixa-cobertura' }, h('div', { class: 'kpi-rotulo' }, 'Cobertura técnica efetiva'), barraProgresso(c.efetiva.cobertura || 0, c.efetiva.cobertura === 100 ? 'var(--verde)' : '#d97a1a'),
        h('span', { class: 'detalhe' }, `${c.efetiva.cobertas} de ${c.efetiva.total} competências essenciais com autônomo presente (teórica: ${pct(c.teorica.cobertura)})`)),
      h('table', { class: 'tabela tabela-compacta' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', { scope: 'col' }, 'Teórica'), h('th', { scope: 'col' }, 'Efetiva'))),
        h('tbody', {}, linha('Pessoas', c.teorica.pessoas, c.efetiva.pessoas), linha('Gerência', c.teorica.gerencia, c.efetiva.gerencia), linha('Mentores', c.teorica.mentores, c.efetiva.mentores),
          linha('Autônomos (≥1 essencial)', c.teorica.autonomos, c.efetiva.autonomos), linha('Novatos', c.teorica.novatos, c.efetiva.novatos), linha('Cobertura técnica', c.teorica.cobertura, c.efetiva.cobertura, pct))),
      c.ausentes.length ? h('p', { class: 'detalhe' }, `Ausentes na data: ${c.ausentes.join(', ')}`) : null,
      c.efetiva.descobertas.length ? h('div', { class: 'aviso' }, h('strong', {}, 'Sem autônomo presente: '), c.efetiva.descobertas.join(', ')) : h('div', { class: 'aviso ok' }, 'Todas as competências essenciais com autônomo presente.'),
      c.efetiva.alertas.map(a => h('div', { class: 'aviso erro alerta-cobertura', role: 'status' }, a))))));
}
const MOD_TREINO = { individual: 'Individual', dupla: 'Em dupla', coletivo: 'Coletivo', entre_lojas: 'Entre lojas' };
const PRIO_TREINO = { critica: 'Crítica', moderada: 'Moderada', pequena: 'Pequena' };
const ETAPA_TREINO = { programacao: ['Programado', 'azul'], execucao: ['Aguardando registro', 'laranja'], reavaliacao: ['Aguardando reavaliação', 'azul'], resultado: ['Resultado medido', 'verde'], cancelado: ['Cancelado', 'neutro'] };
async function programarTreino(g) {
  const [funcs, P] = await Promise.all([api('GET', '/api/funcionarios'), paramsAgenda()]);
  const titulo = h('input', { value: g ? `Treinamento: ${g.competencia}` : '' });
  const modalidade = h('select', {}, opcoes(Object.entries(MOD_TREINO), g?.modalidadeSugerida || 'individual'));
  const formato = h('select', {}, opcoes(Object.entries(P.formatos).map(([k, f]) => [k, `${f.rotulo} (${P.duracoes[k]?.min ?? f.min}–${P.duracoes[k]?.max ?? 'livre'} min)`]), g?.formatoSugerido || 'individual'));
  const prioridade = h('select', {}, opcoes(Object.entries(PRIO_TREINO), g?.prioridade || 'moderada'));
  const complexidade = h('select', {}, opcoes([['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta']], 'media'));
  const duracao = h('input', { type: 'number', min: 5, max: 960, step: 5, value: g?.duracaoSugerida || 30 });
  const motivoDur = h('p', { class: 'detalhe largura-total' }, g?.duracaoMotivo || '');
  const justDur = h('input', { placeholder: 'Obrigatória se a duração ficar fora da faixa do formato' });
  const aPartir = h('input', { type: 'date', value: PM.hojeLocal(1) });
  const quando = h('input', { type: 'datetime-local', 'aria-label': 'Data e hora definidas (opcional)' });
  const mentor = h('select', {}, opcoes((g ? g.mentores : funcs.filter(f => f.habilitado_mentoria)).map(m => [m.id, m.nome]), '', 'Sem mentor'));
  const conteudo = h('select', {}, opcoes((g?.conteudos || []).map(c => [c.id, `${c.titulo}${c.minutos ? ` (${c.minutos} min)` : ''}`]), '', g?.conteudos?.length ? 'Nenhum' : 'Nenhum conteúdo aprovado vinculado'));
  const sugerirDur = async () => { try { const r = await api('GET', `/api/agenda/sugerir-duracao?formato=${formato.value}&complexidade=${complexidade.value}&prioridade=${prioridade.value}&pessoas=${marcados.size || 1}${conteudo.value ? '&conteudo_id=' + conteudo.value : ''}`); duracao.value = r.minutos; motivoDur.textContent = r.motivo; } catch (e) { toast(erroTexto(e)); } };
  formato.onchange = complexidade.onchange = sugerirDur;
  modalidade.onchange = () => { formato.value = ({ individual: 'individual', dupla: 'dupla', coletivo: 'coletivo', entre_lojas: 'coletivo' })[modalidade.value]; sugerirDur(); };
  const candidatos = g ? g.pessoas : funcs;
  const marcados = new Set(g ? g.pessoas.filter(p => !p.programado).map(p => p.id) : []);
  const caixas = h('div', { class: 'lista-marcar' }, candidatos.map(p => h('label', {}, h('input', { type: 'checkbox', checked: marcados.has(p.id), onchange: e => e.target.checked ? marcados.add(p.id) : marcados.delete(p.id) }), ' ', p.nome, p.programado ? ' (já programado)' : '')));
  const aprova = h('input', { type: 'checkbox' }), justImp = h('input');
  const saida = h('div');
  const d = dialogo(g?.combinado ? 'Programar treinamento combinado' : 'Programar treinamento', h('div', { class: 'form-grade' }, campo('Título', titulo), campo('Modalidade', modalidade), campo('Formato', formato), campo('Prioridade', prioridade),
    campo('Complexidade', complexidade), campo('Duração (min)', duracao), motivoDur, campo('Justificativa da duração (exceção)', justDur),
    campo('A partir de', aPartir), campo('Data e hora (opcional)', quando), campo('Mentor', mentor), campo('Conteúdo vinculado', conteudo), h('div', { class: 'largura-total' }, h('label', {}, 'Participantes'), caixas),
    h('details', { class: 'largura-total' }, h('summary', {}, 'Aprovação gerencial (se houver impacto na cobertura)'), h('label', { class: 'linha-check' }, aprova, ' Aprovo a saída simultânea destes profissionais'), campo('Justificativa', justImp)),
    h('p', { class: 'detalhe largura-total' }, 'Sem data definida, o sistema procura o primeiro horário dentro da jornada de todos (participantes e mentor), fora do almoço, folgas, férias, ausências, feriados e outras atividades, preservando a cobertura da loja. Sem dados confirmados, o treinamento fica "aguarda confirmação".'), saida),
    [h('button', { class: 'primario', onclick: async () => {
      try {
        const t = await api('POST', '/api/treinamentos', { titulo: titulo.value, modalidade: modalidade.value, formato: formato.value, prioridade: prioridade.value, duracao_min: Number(duracao.value), justificativa_duracao: justDur.value,
          a_partir_de: aPartir.value, inicio: quando.value ? quando.value.slice(0, 16) : null, mentor_id: mentor.value || null, conteudo_id: conteudo.value || null, competencia_id: g?.combinado ? null : g?.competencia_id || null,
          participantes: [...marcados], aprovar_impacto: aprova.checked, impacto_justificativa: justImp.value });
        toast(`Programado para ${brHora(t.inicio)} — ${({ confirmada: 'confirmado', pendente: 'aguarda confirmação', aguardando_aprovacao: 'aguarda aprovação gerencial' })[t.confirmacao]}.`); d.close(); recarregar();
      } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
    } }, 'Programar')]);
}
function registrarTreino(t) {
  const pres = {};
  const linhas = t.participantes.map(p => h('div', { class: 'linha-presenca' }, h('span', {}, p.nome), h('select', { 'aria-label': `Presença de ${p.nome}`, onchange: e => { pres[p.funcionario_id] = e.target.value; } }, opcoes([['presente', 'Presente'], ['ausente', 'Ausente']], '', 'Selecione'))));
  const evid = h('textarea', { rows: 3, placeholder: 'Ex.: lista de presença, atividade prática realizada, observação do mentor.' });
  const obs = h('textarea', { rows: 2 });
  const reav = h('input', { type: 'number', min: 7, max: 365, value: t.sugestaoReavaliacao?.dias || 30 });
  const saida = h('div');
  const d = dialogo(`Registrar realização — ${t.titulo}`, h('div', {}, h('p', { class: 'muted' }, `${brHora(t.inicio)} • ${MOD_TREINO[t.modalidade]}`), ...linhas,
    campo('Evidência (obrigatória)', evid), campo('Observação', obs), campo('Reavaliar os presentes em (dias)', reav), t.sugestaoReavaliacao ? h('p', { class: 'detalhe' }, `Prazo sugerido: ${t.sugestaoReavaliacao.dias} dias (${t.sugestaoReavaliacao.motivo}). Parâmetro provisório.`) : null, saida),
    [h('button', { class: 'primario', onclick: async () => {
      try { await api('POST', `/api/treinamentos/${t.id}/registrar`, { presencas: pres, evidencia: evid.value, observacao: obs.value, reavaliar_dias: Number(reav.value) }); toast('Realização registrada e reavaliação agendada.'); d.close(); recarregar(); }
      catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
    } }, 'Registrar')]);
}
async function cancelarTreino(t) {
  const motivo = prompt('Motivo do cancelamento:'); if (!motivo) return;
  try { await api('POST', `/api/treinamentos/${t.id}/cancelar`, { motivo }); toast('Treinamento cancelado.'); recarregar(); } catch (e) { toast(erroTexto(e)); }
}
function verTreino(t) {
  dialogo(t.titulo, h('div', {}, h('p', { class: 'muted' }, `${brHora(t.inicio)} • ${MOD_TREINO[t.modalidade]} • ${t.duracao_min} min${t.mentor ? ' • mentor: ' + t.mentor : ''}`),
    t.evidencia ? h('p', {}, h('strong', {}, 'Evidência: '), t.evidencia) : null, t.motivo_cancelamento ? h('p', {}, h('strong', {}, 'Cancelamento: '), t.motivo_cancelamento) : null,
    t.reavaliar_em ? h('p', {}, `Reavaliação a partir de ${br(t.reavaliar_em)}`) : null,
    tabela([{ titulo: 'Participante', valor: p => p.nome }, { titulo: 'Presença', valor: p => p.presenca }, { titulo: 'Nível antes', valor: p => p.nivel_antes ?? '—' },
      { titulo: 'Nível depois', valor: p => p.nivel_depois ?? (p.presenca === 'presente' ? 'aguardando reavaliação' : '—') },
      { titulo: 'Evolução', valor: p => p.evolucao == null ? '—' : etiqueta(`${p.evolucao > 0 ? '+' : ''}${p.evolucao}`, p.evolucao > 0 ? 'verde' : p.evolucao < 0 ? 'laranja' : 'neutro') }], t.participantes),
    h('p', { class: 'detalhe' }, 'A evolução só é calculada quando há uma nova avaliação registrada depois do treinamento.')));
}
function carreiraTexto(c) {
  const linhas = [`Situação: ${c.situacao || c.status || '—'}`, c.nivelSugerido ? `Nível sugerido: ${c.nivelSugerido}` : null, c.pontuacao != null ? `Pontuação ponderada: ${c.pontuacao}` : null];
  for (const m of c.motivos || c.explicacao || []) linhas.push('• ' + m);
  if (c.observacao) linhas.push(c.observacao);
  return linhas.filter(Boolean).join('\n');
}
function planoView(pl) {
  if (!pl) return h('p', { class: 'muted' }, 'Nenhum plano ativo.');
  return h('div', {}, pl.reavaliarEm ? h('p', {}, 'Próxima reavaliação: ', h('strong', {}, br(pl.reavaliarEm))) : null,
    ...(pl.alertas || []).map(a => h('div', { class: 'aviso' }, a.texto)),
    tabela([{ titulo: 'Competência', valor: i => i.competencia }, { titulo: 'Resultado', valor: i => h('div', {}, `${i.percentual}%`, h('div', { class: 'barra' }, h('span', { style: `width:${Math.max(0, Math.min(100, i.percentual))}%` }))) },
      { titulo: 'Necessidade', valor: i => etiqueta({ critica: 'Crítica', moderada: 'Moderada', leve: 'Leve', consolidada: 'Consolidada' }[i.nivel] || i.nivel, { critica: 'vermelho', moderada: 'laranja', leve: 'azul', consolidada: 'verde' }[i.nivel]) },
      { titulo: 'Estudar', valor: i => (i.materiais || []).map(m => m.titulo).join('; ') || '—' }, { titulo: 'Mentor sugerido', valor: i => i.mentorSugerido?.nome || '—' }], pl.itens || []));
}

// ---------- Diálogos ----------
function editarFuncionario(f) {
  const campos = {
    nome: h('input', { value: f.nome || '' }), estabelecimento_id: h('select', {}, opcoes(ESTRUTURA.estabelecimentos.map(e => [e.id, e.nome]), f.estabelecimento_id || PM.lojaAtual() || EU.usuario.estabelecimento_id)),
    funcao_id: h('select', {}, opcoes(ESTRUTURA.funcoes.map(x => [x.id, x.nome]), f.funcao_id, 'Selecione')), admissao: h('input', { type: 'date', value: f.admissao || '' }),
    time_almoco: h('select', {}, opcoes([['1', 'Equipe A'], ['2', 'Equipe B']], f.time_almoco, 'Sem equipe')), jornada_entrada: h('input', { type: 'time', value: f.jornada_entrada || '08:00' }),
    jornada_saida: h('input', { type: 'time', value: f.jornada_saida || '18:00' }), nivel_carreira: h('select', {}, opcoes([['junior', 'Júnior'], ['pleno', 'Pleno'], ['senior', 'Sênior']], f.nivel_carreira, 'Não definido')),
  };
  const marcas = { habilitado_mentoria: 'Habilitado para mentoria', habilitado_responder_loja: 'Pode responder pela loja', necessita_acompanhamento: 'Necessita acompanhamento (integração)', whatsapp_optin: 'Autorizou receber avisos por WhatsApp' };
  const cx = Object.fromEntries(Object.keys(marcas).map(k => [k, h('input', { type: 'checkbox', checked: !!f[k], style: 'width:auto;min-height:0' })]));
  const tel = h('input', { value: f.telefone || '', inputMode: 'tel', placeholder: 'Somente com autorização' });
  const d = dialogo(f.id ? 'Editar funcionário' : 'Novo funcionário', h('div', {},
    h('div', { class: 'duas-colunas' }, campo('Nome', campos.nome), campo('Estabelecimento', campos.estabelecimento_id), campo('Função', campos.funcao_id), campo('Admissão', campos.admissao),
      campo('Equipe de almoço', campos.time_almoco), campo('Nível de carreira (decisão humana)', campos.nivel_carreira), campo('Entrada', campos.jornada_entrada), campo('Saída', campos.jornada_saida)),
    ...Object.entries(marcas).map(([k, t]) => h('label', {}, cx[k], ' ', t)), campo('Telefone (WhatsApp)', tel)),
    [h('button', { class: 'primario', onclick: async () => {
      const dados = { id: f.id, ...Object.fromEntries(Object.entries(campos).map(([k, el]) => [k, el.value])), ...Object.fromEntries(Object.entries(cx).map(([k, el]) => [k, el.checked ? 1 : 0])), telefone: tel.value || null };
      try { const r = await api('POST', '/api/funcionarios', dados); toast('Cadastro salvo.'); d.close(); location.hash = `funcionarios/${r.id}`; recarregar(); } catch (e) { toast(erroTexto(e)); }
    } }, 'Salvar')]);
}
function programarFerias(f, p) {
  const inicio = h('input', { type: 'date', value: p.ultimaDataSegura?.inicio || '' }), dias = h('input', { type: 'number', min: 5, max: 30, value: Math.min(30, p.saldo) });
  const abono = h('input', { type: 'number', min: 0, max: 10, value: 0 }), concord = h('input', { type: 'checkbox', style: 'width:auto;min-height:0' });
  const saida = h('div');
  const corpo = () => ({ funcionario_id: f.id, periodo_id: p.id, inicio: inicio.value, dias: Number(dias.value), abono_dias: Number(abono.value), concordancia_fracionamento: concord.checked });
  let seq = 0;
  const simular = async () => {
    const meu = ++seq;
    try {
      const r = await api('POST', '/api/ferias/simular', corpo());
      if (meu !== seq) return; // resposta antiga: descarta
      trocar(saida, ...[
        ...r.erros.map(e => h('div', { class: 'aviso erro' }, e.texto || e)), ...r.alertas.map(a => h('div', { class: 'aviso' }, a.texto || a)), ...r.revisao.map(a => h('div', { class: 'aviso' }, '⚠ Revisão administrativa: ', a.texto || a)),
        r.calculado?.fim ? h('p', {}, `Término: ${br(r.calculado.fim)} • Comunicar até: ${br(r.calculado.comunicarAte)} • Pagar até: ${br(r.calculado.pagarAte)} • Saldo após: ${r.calculado.saldoApos} dia(s)`) : null,
        r.impacto?.resumo?.length ? h('div', {}, h('strong', {}, 'Impacto na equipe:'), h('ul', {}, r.impacto.resumo.map(x => h('li', {}, x)))) : null,
        !r.erros.length ? h('div', { class: 'aviso ok' }, 'Sem impedimentos legais nas regras cadastradas.') : null].filter(Boolean));
    } catch (e) { if (meu === seq) trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
  };
  inicio.onchange = dias.onchange = abono.onchange = concord.onchange = simular;
  const d = dialogo(`Programar férias — ${f.nome}`, h('div', {}, h('p', { class: 'muted' }, `Período aquisitivo ${br(p.inicio)} a ${br(p.fim)} • saldo ${p.saldo} dias`),
    h('div', { class: 'duas-colunas' }, campo('Início', inicio), campo('Dias de gozo', dias), campo('Abono pecuniário (dias)', abono)), h('label', {}, concord, ' Funcionário concordou com o fracionamento'), saida),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', '/api/ferias', corpo()); toast('Férias programadas.'); d.close(); recarregar(); } catch (e) { saida.prepend(h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Confirmar programação')]);
  if (inicio.value) simular();
}
function registrarAusencia(f) {
  const tipo = h('select', {}, opcoes([['licenca', 'Licença'], ['afastamento', 'Afastamento'], ['dispensa', 'Dispensa'], ['banco_horas', 'Folga de banco de horas'], ['treinamento', 'Treinamento externo'], ['atestado', 'Atestado'], ['outra', 'Outra']], 'atestado'));
  const ini = h('input', { type: 'date' }), fim = h('input', { type: 'date' }), obs = h('input', { placeholder: 'Sem dados de saúde: apenas o necessário' });
  const d = dialogo(`Registrar ausência — ${f.nome}`, h('div', {}, campo('Tipo', tipo), h('div', { class: 'duas-colunas' }, campo('Início', ini), campo('Fim', fim)), campo('Observação', obs)),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', '/api/ausencias', { funcionario_id: f.id, tipo: tipo.value, inicio: ini.value, fim: fim.value || ini.value, observacao: obs.value }); toast('Ausência registrada; agendamentos afetados foram remarcados.'); d.close(); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Salvar')]);
}
async function registrarNivel(f) {
  const c = await api('GET', '/api/competencias');
  const comp = h('select', {}, opcoes(c.competencias.filter(x => x.ativo).map(x => [x.id, x.nome]), '', 'Selecione'));
  const estado = h('select', {}, opcoes([['avaliado', 'Avaliado'], ['nao_avaliado', 'Não avaliado'], ['nao_se_aplica', 'Não se aplica']], 'avaliado'));
  const nivel = h('select', {}, opcoes(Object.entries(c.niveis).map(([k, v]) => [k, `${k} — ${v.nome || v}`]), '3'));
  const auto = h('input', { type: 'checkbox', style: 'width:auto;min-height:0' }), ev = h('textarea', { placeholder: 'Comportamento observado (fato, data, situação).' });
  const d = dialogo(`Nível de competência — ${f.nome}`, h('div', {}, campo('Competência', comp), h('div', { class: 'duas-colunas' }, campo('Estado', estado), campo('Nível demonstrado', nivel)), h('label', {}, auto, ' Executa com autonomia'), campo('Evidência', ev)),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', '/api/niveis', { funcionario_id: f.id, competencia_id: comp.value, estado: estado.value, nivel: Number(nivel.value), autonomo: auto.checked, evidencia: ev.value }); toast('Registrado.'); d.close(); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Salvar')]);
}
async function avaliacaoObservada(f, tipo) {
  const ck = await api('GET', '/api/academia/checklist-atendimento');
  const RES = [['atende', 'Atende'], ['parcial', 'Parcial'], ['nao_atende', 'Não atende'], ['nao_observado', 'Não observado']];
  const itens = (ck.itens || ck).map(it => ({ it, sel: h('select', {}, opcoes(RES, 'nao_observado')), ev: h('input', { placeholder: 'Evidência (obrigatória se parcial ou não atende)' }) }));
  const obs = h('textarea', { placeholder: 'Observações gerais' });
  const salvar = concluir => async () => {
    try { await api('POST', '/api/avaliacoes-observadas', { funcionario_id: f.id, tipo, concluir, observacoes: obs.value, itens: itens.map(x => ({ id: x.it.id, texto: x.it.texto, resultado: x.sel.value, evidencia: x.ev.value })) }); toast(concluir ? 'Avaliação concluída.' : 'Rascunho salvo.'); d.close(); }
    catch (e) { toast(erroTexto(e)); }
  };
  const d = dialogo(tipo === 'pratica' ? `Avaliação prática — ${f.nome}` : `Avaliação da gerência — ${f.nome}`, h('div', {},
    h('p', { class: 'muted' }, 'Somente comportamentos observáveis. "Não observado" não penaliza.'),
    ...itens.map(x => h('div', { class: 'cartao' }, h('div', {}, x.it.etapa ? h('strong', {}, `${x.it.etapa}: `) : null, x.it.texto), h('div', { class: 'duas-colunas' }, x.sel, x.ev))), campo('Observações', obs)),
    [h('button', { onclick: salvar(false) }, 'Salvar rascunho'), h('button', { class: 'primario', onclick: salvar(true) }, 'Concluir')]);
}
async function gerarCodigo(funcionarioId, provaId) {
  try {
    const s = await api('POST', '/api/sessoes-avaliacao', { funcionario_id: funcionarioId, prova_id: provaId });
    dialogo('Código de acesso à avaliação', h('div', {}, h('p', {}, 'Informe ao funcionário (válido por 30 minutos, uso único):'), h('div', { class: 'kpi', style: 'letter-spacing:.15em' }, s.codigo.replace(/(\d{4})(\d{4})/, '$1 $2')),
      h('p', { class: 'muted' }, `No tablet ou computador da loja, abra ${location.origin}/avaliacao, digite o código e a senha pessoal.`)));
  } catch (e) { toast(erroTexto(e)); }
}
async function corrigirProva(p) {
  const itens = await api('GET', `/api/provas/${p.id}/revisao`);
  const campos = itens.map(i => ({ i, pts: h('select', {}, opcoes([['1', 'Atende (1)'], ['0.5', 'Parcial (0,5)'], ['0', 'Não atende (0)']], '')), com: h('input', { placeholder: 'Comentário' }) }));
  const d = dialogo(`Correção humana — ${p.nome}`, h('div', {}, ...campos.map(c => h('div', { class: 'cartao' }, h('p', {}, h('strong', {}, c.i.enunciado)), h('pre', { class: 'corpo' }, c.i.resposta ?? '(sem resposta)'), h('p', { class: 'muted' }, 'Critério: ', c.i.criterio || '—'), h('div', { class: 'duas-colunas' }, c.pts, c.com)))),
    [h('button', { class: 'primario', onclick: async () => { try { for (const c of campos) if (c.pts.value !== '') await api('POST', `/api/provas/${p.id}/revisao`, { item: c.i.item, pontuacao: Number(c.pts.value), comentario: c.com.value }); toast('Correção registrada.'); d.close(); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Salvar correção')]);
}
function acoesStatus(tabela, item, depois) {
  const tr = { rascunho: ['revisao', 'arquivado'], revisao: ['rascunho', 'aprovado', 'arquivado'], aprovado: ['arquivado', 'revisao'], arquivado: ['rascunho'] }[item.status] || [];
  if (EU.usuario.papel !== 'admin') return ''; // D-A7: mudança de situação é da administração
  const ok = tr;
  if (!ok.length) return '';
  const sel = h('select', { onclick: ev => ev.stopPropagation(), onchange: async ev => { ev.stopPropagation(); if (!sel.value) return; try { await api('POST', `/api/${tabela}/${item.id}/status`, { status: sel.value }); toast('Status atualizado.'); depois(); } catch (e) { toast(erroTexto(e)); } } },
    opcoes(ok.map(s => [s, `→ ${STATUS_Q[s]}`]), '', 'Mudar…'));
  sel.style.minWidth = '120px'; return sel;
}
function verQuestao(q, depois) {
  let exps = q.explicacoes; if (typeof exps === 'string') { try { exps = JSON.parse(exps); } catch { exps = []; } } exps = exps ?? [];
  const alts = q.tipo === 'vf' ? [['Verdadeiro', true], ['Falso', false]] : (q.alternativas || []).map((a, i) => [a, i]);
  dialogo(`${q.codigo} — ${STATUS_Q[q.status]}`, h('div', {}, h('p', {}, h('strong', {}, q.enunciado)),
    q.objetivo ? h('p', { class: 'detalhe' }, 'Objetivo: ', q.objetivo) : null,
    h('ol', { type: 'A' }, alts.map(([t, v], i) => { const certa = JSON.stringify(v) === JSON.stringify(q.gabarito);
      return h('li', { style: certa ? 'font-weight:700;color:var(--verde)' : '' }, t, !certa && q.tipo !== 'vf' && exps[i] ? h('div', { class: 'detalhe', style: 'font-weight:400' }, 'Por que não: ', exps[i]) : null); })),
    q.tipo === 'vf' && typeof exps === 'string' && exps ? h('p', { class: 'detalhe' }, exps) : null,
    q.justificativa ? h('p', { class: 'muted' }, 'Justificativa: ', q.justificativa) : null, q.gabarito === undefined ? h('p', { class: 'detalhe' }, 'Gabarito, justificativa e explicações: restritos à administração.') : null, q.referencia ? h('p', { class: 'muted' }, 'Material: ', q.referencia) : null,
    h('p', { class: 'muted' }, `Autor: ${q.autor || '—'} • Revisor: ${q.revisor || '—'} • Versão ${q.versao || 1}`),
    q.importada_em ? h('p', { class: 'detalhe' }, `Importada por pacote em ${brHora(q.importada_em)}.`) : null,
    q.revisao_humana_em ? h('p', { class: 'detalhe' }, `Revisão humana registrada em ${brHora(q.revisao_humana_em)}${q.revisao_humana_por ? ' por ' + q.revisao_humana_por : ''}.`) : null,
    q.revisao_pendente ? h('div', { class: 'aviso' }, 'Esta questão veio de um pacote: antes de aprovar, uma pessoa da administração precisa ler a questão inteira (com o gabarito) e registrar a revisão.') : null),
    EU.usuario.papel === 'gerente' ? [h('button', { type: 'button', onclick: () => proporMelhoria('questao', q.codigo, q.enunciado) }, 'Propor melhoria')]
      : EU.usuario.papel === 'admin' && q.status !== 'arquivado' ? [h('button', { type: 'button', onclick: () => registrarRevisao(q, depois) }, 'Registrar revisão humana')] : undefined);
}
// Academia 2.3: registro explícito de quem leu e conferiu a questão (não aprova nada).
function registrarRevisao(q, depois) {
  const t = h('textarea', { maxlength: 1000, placeholder: 'O que foi conferido: enunciado, alternativas, gabarito, explicações, referência…', 'aria-label': 'O que foi conferido' });
  const d = dialogo(`Registrar revisão — ${q.codigo}`, h('div', {}, h('p', { class: 'detalhe' }, 'Registro humano e auditado. Não aprova a questão: a aprovação continua sendo uma decisão separada.'), t),
    [h('button', { class: 'primario', type: 'button', onclick: async () => { try { await api('POST', `/api/questoes/${q.id}/revisao-humana`, { nota: t.value }); toast('Revisão registrada.'); d.close(); depois && depois(); } catch (e) { toast(erroTexto(e)); } } }, 'Registrar')]);
}
async function verMetodo() {
  const m = await api('GET', '/api/academia/metodo');
  dialogo(m.titulo || 'Método de atendimento', h('div', {}, h('p', { class: 'muted' }, m.aviso || 'Rascunho para aprovação.'), ...m.etapas.map(e => h('div', { class: 'cartao' }, h('h3', {}, `${e.n}. ${e.nome}`), h('p', {}, e.objetivo), h('ul', {}, e.comportamentos.map(c => h('li', {}, c)))))));
}
async function verChecklist() {
  const c = await api('GET', '/api/academia/checklist-atendimento');
  dialogo('Checklist de observação do atendimento', h('ol', {}, (c.itens || c).map(i => h('li', {}, i.etapa ? `${i.etapa}: ` : '', i.texto))));
}
async function emitirCertificado() {
  const fs = await api('GET', '/api/funcionarios');
  const f = h('select', {}, opcoes(fs.map(x => [x.id, x.nome]), '', 'Selecione')), tit = h('input'), carga = h('input', { type: 'number', min: 1, value: 4 }), data = h('input', { type: 'date' });
  const cat = h('select', {}, opcoes([['atendimento', 'Atendimento'], ['cultura', 'Cultura empresarial'], ['tecnica', 'Técnica'], ['lideranca', 'Liderança'], ['processos', 'Processos']], 'atendimento'));
  const nat = h('select', {}, opcoes([['participacao', 'Participação'], ['conclusao', 'Conclusão'], ['competencia', 'Competência técnica'], ['excelencia', 'Excelência profissional']], 'conclusao'));
  const d = dialogo('Emitir certificado', h('div', {}, campo('Funcionário', f), campo('Nome da certificação', tit), h('div', { class: 'duas-colunas' }, campo('Categoria', cat), campo('Natureza', nat), campo('Carga horária realizada (h)', carga), campo('Concluído em', data)),
    h('p', { class: 'muted' }, 'Emita somente após conclusão comprovada. O número é definitivo e nunca reutilizado.')),
    [h('button', { class: 'primario', onclick: async () => { try { const r = await api('POST', '/api/certificados', { funcionario_id: f.value, titulo: tit.value, categoria: cat.value, natureza: nat.value, carga_horaria: Number(carga.value), concluido_em: data.value }); toast(`Certificado ${r.numero} emitido.`); d.close(); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Emitir')]);
}
async function cancelarCertificado(c) {
  const j = prompt(`Cancelar ${c.numero}? Informe a justificativa (obrigatória):`); if (!j || !j.trim()) return;
  try { await api('POST', `/api/certificados/${c.numero}/eventos`, { evento: 'cancelamento', justificativa: j }); toast('Certificado cancelado (o número não será reutilizado).'); recarregar(); } catch (e) { toast(erroTexto(e)); }
}
async function verLivro() {
  const l = await api('GET', '/api/certificados/livro');
  dialogo('Livro de registro de certificados', tabela([{ titulo: 'Quando', valor: e => brHora(e.quando) }, { titulo: 'Número', valor: e => e.numero }, { titulo: 'Evento', valor: e => e.tipo }, { titulo: 'Funcionário', valor: e => e.nome_funcionario }, { titulo: 'Justificativa', valor: e => e.justificativa || '' }], l));
}
function decidirCarreira(f) {
  const nivel = h('select', {}, opcoes([['junior', 'Júnior'], ['pleno', 'Pleno'], ['senior', 'Sênior']], f.nivel_carreira)), just = h('textarea', { placeholder: 'Fundamente a decisão em evidências observáveis.' });
  const d = dialogo('Decisão de carreira (administração)', h('div', {}, h('p', { class: 'muted' }, 'A sugestão do sistema não promove ninguém automaticamente. Estilos e autoavaliação não entram na decisão.'), campo('Nível', nivel), campo('Justificativa', just)),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', `/api/funcionarios/${f.id}/carreira/aprovar`, { nivel: nivel.value, justificativa: just.value }); toast('Decisão registrada.'); d.close(); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Registrar')]);
}
async function novoUsuario() {
  const fs = await api('GET', '/api/funcionarios');
  const login = h('input'), nome = h('input'), senha = h('input', { type: 'password', autocomplete: 'new-password' });
  const papel = h('select', {}, opcoes([['funcionario', 'Funcionário'], ['avaliador', 'Avaliador'], ['gerente', 'Gerente'], ['admin', 'Administração']], 'funcionario'));
  const func = h('select', {}, opcoes(fs.map(x => [x.id, x.nome]), '', 'Sem vínculo')), est = h('select', {}, opcoes(ESTRUTURA.estabelecimentos.map(e => [e.id, e.nome]), '', 'Todas as lojas'));
  const d = dialogo('Novo usuário', h('div', {}, h('div', { class: 'duas-colunas' }, campo('Login', login), campo('Nome', nome), campo('Senha provisória', senha), campo('Perfil', papel), campo('Funcionário vinculado', func), campo('Loja (escopo)', est)),
    h('p', { class: 'muted' }, 'A senha provisória pode ter 4 números (ou 10 caracteres com letras e números). A pessoa troca a senha no primeiro acesso.')),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', '/api/usuarios', { login: login.value.trim(), nome: nome.value, senha: senha.value, papel: papel.value, funcionario_id: func.value || null, estabelecimento_id: est.value || null }); toast('Usuário criado.'); d.close(); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Criar')]);
}
function importador(url, rotulo) {
  const inp = h('input', { type: 'file', accept: '.xlsx,.csv,.json', class: 'oculto' });
  inp.onchange = async () => {
    const arq = inp.files[0]; if (!arq) return;
    const destino = typeof url === 'function' ? url() : url, sep = destino.includes('?') ? '&' : '?';
    try {
      const prev = await api('POST', destino, undefined, { arquivo: arq });
      const resumo = h('pre', { class: 'corpo' }, JSON.stringify(prev.resumo || prev, null, 2).slice(0, 4000));
      const d = dialogo('Prévia da importação', h('div', {}, h('p', { class: 'muted' }, 'Nada foi gravado ainda. Confira e confirme.'), resumo),
        [h('button', { class: 'primario', onclick: async () => { try { await api('POST', destino + sep + 'aplicar=1', undefined, { arquivo: arq }); toast('Importação aplicada.'); d.close(); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Aplicar importação')]);
    } catch (e) { toast(erroTexto(e)); }
    inp.value = '';
  };
  return h('span', {}, inp, h('button', { onclick: () => inp.click() }, rotulo));
}

document.addEventListener('DOMContentLoaded', iniciar);
