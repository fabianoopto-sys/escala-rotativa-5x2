'use strict';
// Plataforma Mundial — interface administrativa (SPA por hash, sem bibliotecas).
const { trocar, api, h, br, brHora, toast, erroTexto, dialogo, etiqueta, detalhe, botaoAcao, tabela, campo, opcoes } = PM;
const VERSAO = '0.3.0-beta';
let EU = null, ESTRUTURA = null;
const raiz = () => document.getElementById('raiz');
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
  { grupo: 'Mundial Gestão', dica: 'Organização e eficiência' },
  { id: 'painel', titulo: 'Painel', papeis: ['admin', 'gerente', 'avaliador'] },
  { id: 'alertas', titulo: 'Central de alertas', papeis: ['admin', 'gerente'] },
  { id: 'funcionarios', titulo: 'Funcionários', papeis: ['admin', 'gerente', 'avaliador'] },
  { id: 'ferias', titulo: 'Férias e ausências', papeis: ['admin', 'gerente'] },
  { id: 'equipes', titulo: 'Times do almoço', papeis: ['admin', 'gerente'] },
  { grupo: 'Mundial Academia', dica: 'Conhecimento e desenvolvimento' },
  { id: 'academia', titulo: 'Biblioteca e questões', papeis: ['admin', 'gerente'] },
  { id: 'avaliacoes', titulo: 'Avaliações', papeis: ['admin', 'gerente', 'avaliador'] },
  { id: 'treinamentos', titulo: 'Treinamentos sugeridos', papeis: ['admin', 'gerente'] },
  { id: 'certificados', titulo: 'Certificados', papeis: ['admin', 'gerente'] },
  { grupo: 'Mundial Intelligence', dica: 'Análise e inteligência gerencial' },
  { id: 'competencias', titulo: 'Matriz de competências', papeis: ['admin', 'gerente'] },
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
];

// ---------- Inicialização e login ----------
async function iniciar() {
  try { const r = await api('GET', '/api/eu'); EU = r; PM.definirCsrf(r.csrf); await montar(); }
  catch { telaLogin(); }
}
function telaLogin(msg) {
  const login = h('input', { autocomplete: 'username', required: true }), senha = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const aviso = h('div', { class: msg ? 'aviso erro' : 'oculto' }, msg || '');
  const form = h('form', { class: 'cartao caixa-login', onsubmit: async ev => {
    ev.preventDefault(); aviso.className = 'oculto';
    try { const r = await api('POST', '/api/login', { login: login.value.trim(), senha: senha.value }); PM.definirCsrf(r.csrf); EU = await api('GET', '/api/eu'); PM.definirCsrf(EU.csrf); await montar(); }
    catch (e) { aviso.textContent = erroTexto(e); aviso.className = 'aviso erro'; senha.value = ''; senha.focus(); }
  } }, h('h1', {}, 'Plataforma Mundial'), h('p', { class: 'muted' }, 'Gestão de Pessoas, Academia e Inteligência Operacional'),
    campo('Usuário', login), campo('Senha', senha), aviso, h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', type: 'submit' }, 'Entrar')),
    h('p', { class: 'muted' }, 'Para fazer uma avaliação, use o endereço ', h('a', { href: '/avaliacao' }, '/avaliacao'), ' com o código fornecido pela gerência.'));
  trocar(raiz(), h('div', { class: 'centro' }, form)); login.focus();
}
async function montar() {
  ESTRUTURA = await api('GET', '/api/estrutura');
  const itens = MENU.filter(m => m.grupo || m.papeis.includes(EU.usuario.papel));
  const nav = h('nav', { class: 'lateral', id: 'nav' }, itens.filter((m, i) => !m.grupo || (itens[i + 1] && !itens[i + 1].grupo)).map(m => m.grupo ? h('div', { class: 'grupo', title: m.dica || null }, m.grupo) : h('a', { href: '#' + m.id, dataset: { id: m.id } }, m.titulo)));
  const topo = h('header', { class: 'topo' },
    h('button', { class: 'menu-botao', 'aria-label': 'Menu', onclick: () => nav.classList.toggle('aberto') }, '☰'),
    h('div', { class: 'marca' }, 'Óticas Mundial', h('small', {}, 'Gestão • Academia • Intelligence • Evolution')),
    h('span', { class: 'selo-versao', title: 'Versão de avaliação' }, `BETA ${VERSAO}`),
    h('span', { class: 'espaco' }),
    seletorLoja(),
    h('span', { class: 'muted nome-usuario' }, `${EU.usuario.nome}`),
    h('button', { onclick: trocarSenha }, 'Senha'),
    h('button', { onclick: async () => { await api('POST', '/api/logout', {}).catch(() => {}); location.hash = ''; location.reload(); } }, 'Sair'));
  trocar(raiz(), ...(EU.demo ? [h('div', { class: 'demo-faixa' }, 'DEMONSTRAÇÃO — todos os dados são fictícios. Conteúdos marcados como aprovados usam aprovação simulada.')] : []),
    topo, h('div', { class: 'layout' }, nav, h('main', { id: 'conteudo', tabIndex: -1 })));
  aplicarCorLoja();
  if (EU.usuario.trocarSenha) trocarSenha(true);
  window.onhashchange = rotear; rotear();
}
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
  return h('div', { class: 'seletor-loja-caixa' }, h('span', { class: 'escudo escudo-p', id: 'escudo-topo', 'aria-hidden': 'true' }), sel);
}
function aplicarCorLoja() {
  const l = lojaPorId(PM.lojaAtual()), e = document.getElementById('escudo-topo');
  document.documentElement.style.setProperty('--cor-loja', l?.cor || COR_MUNDIAL);
  if (e) e.textContent = l ? siglaLoja(l) : 'M';
}
const escudo = (l, classe = '') => h('span', { class: `escudo ${classe}`, style: `--cor-loja:${l?.cor || COR_MUNDIAL}`, 'aria-hidden': 'true' }, l ? siglaLoja(l) : 'M');
// Bloco recolhível por loja (visão consolidada): faixa na cor da loja + escudo + nome (identificação textual sempre presente).
const blocoLoja = (l, resumo, ...conteudo) => h('details', { class: 'bloco-loja', open: true, style: `--cor-loja:${l.cor || COR_MUNDIAL}` },
  h('summary', {}, escudo(l), h('span', { class: 'bloco-titulo' }, l.nome), resumo ? h('span', { class: 'bloco-resumo' }, resumo) : null), h('div', { class: 'bloco-corpo' }, ...conteudo));
const tituloVisao = base => h('h1', {}, base, h('span', { class: 'visao-loja', style: `--cor-loja:${corLoja(PM.lojaAtual())}` }, consolidado() ? 'Consolidado' : (lojaPorId(PM.lojaAtual() || lojaFixa())?.nome || '')));

function trocarSenha(obrigatorio) {
  const atual = h('input', { type: 'password', autocomplete: 'current-password' }), nova = h('input', { type: 'password', autocomplete: 'new-password' });
  const d = dialogo(obrigatorio === true ? 'Defina uma nova senha' : 'Alterar senha', h('div', {}, campo('Senha atual', atual), campo('Nova senha (mín. 10 caracteres, com letras e números)', nova)),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', '/api/senha', { atual: atual.value, nova: nova.value }); toast('Senha alterada.'); d.close(); } catch (e) { toast(erroTexto(e)); } } }, 'Salvar')]);
}
async function rotear() {
  const [id, arg] = (location.hash.slice(1) || '').split('/');
  const permitidos = MENU.filter(m => m.id && m.papeis.includes(EU.usuario.papel));
  const alvo = permitidos.find(m => m.id === id) || permitidos.find(m => m.id === (EU.usuario.papel === 'funcionario' ? 'meu' : 'painel')) || permitidos[0];
  document.querySelectorAll('nav.lateral a').forEach(a => a.classList.toggle('ativo', a.dataset.id === alvo.id));
  document.getElementById('nav').classList.remove('aberto');
  const main = document.getElementById('conteudo');
  trocar(main, h('p', { class: 'muted' }, 'Carregando…'));
  try { const v = await TELAS[alvo.id](arg); trocar(main, ...[].concat(v)); }
  catch (e) { if (e.status === 401) return telaLogin('Sessão expirada. Entre novamente.'); trocar(main, h('div', { class: 'aviso erro' }, erroTexto(e))); }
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
  async painel() {
    const kpi = (n, rot, cor) => h('div', { class: `cartao${cor ? ' cor-' + cor : ''}` }, h('div', { class: 'kpi' }, n), h('div', { class: 'kpi-rotulo' }, rot));
    const kpis = p => h('div', { class: 'grade' },
      kpi(p.funcionarios, 'Funcionários ativos'), kpi(p.alertas.vermelho, 'Alertas urgentes', 'vermelho'), kpi(p.alertas.laranja, 'Alertas de atenção', 'laranja'),
      kpi(p.provasPendentes, 'Provas disponíveis / em andamento'), kpi(p.revisoesPendentes, 'Correções humanas pendentes'), kpi(p.feriasProximas, 'Férias nos próximos 60 dias'),
      kpi(p.certificados, 'Certificados emitidos'), kpi(`${p.questoes.aprovado || 0} / ${Object.values(p.questoes).reduce((a, b) => a + b, 0)}`, 'Questões aprovadas / total'));
    const gestor = EU.usuario.papel !== 'avaliador';
    const [geral, evo] = await Promise.all([api('GET', '/api/relatorios/painel'), gestor ? api('GET', '/api/evolution/painel').catch(() => null) : null]);
    const blocos = [tituloVisao('Painel'), h('p', { class: 'lema-linha' }, h('strong', {}, 'MISSÃO MUNDIAL'), ' — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”')];
    blocos.push(h('h2', {}, consolidado() ? 'Indicadores gerais da empresa' : 'Indicadores administrativos'), kpis(geral));
    if (consolidado()) {
      // Bloco individual de cada loja + comparativo (absoluto e proporcional).
      const porLoja = await Promise.all(LOJAS().map(async l => ({ l, p: await api('GET', '/api/relatorios/painel', undefined, { loja: l.id }) })));
      for (const { l, p } of porLoja) blocos.push(blocoLoja(l, `${p.funcionarios} funcionários • ${p.alertas.vermelho} urgente(s)`, kpis(p)));
      const iem = id => evo?.lojas.find(x => x.id === id)?.idx;
      blocos.push(h('div', { class: 'cartao' }, h('h2', {}, 'Comparativo entre lojas'),
        tabela([{ titulo: 'Loja', valor: x => h('span', { class: 'nome-loja' }, escudo(x.l, 'escudo-p'), x.l.nome) },
          { titulo: 'Funcionários', tipo: 'num', valor: x => x.p.funcionarios }, { titulo: 'Alertas urgentes', tipo: 'num', valor: x => x.p.alertas.vermelho },
          { titulo: 'Urgentes por pessoa', tipo: 'num', valor: x => x.p.funcionarios ? (x.p.alertas.vermelho / x.p.funcionarios).toFixed(2).replace('.', ',') : '—' },
          { titulo: 'Férias em 60 dias', tipo: 'num', valor: x => x.p.feriasProximas }, { titulo: 'Provas pendentes', tipo: 'num', valor: x => x.p.provasPendentes },
          { titulo: 'IEM (Evolution)', tipo: 'num', valor: x => { const i = iem(x.l.id); return i?.iem == null ? '—' : h('span', {}, `${fmt(i.iem)}`, h('div', { class: 'detalhe' }, STATUS_IEM[i.status]?.[0] || '')); } }], porLoja)));
    }
    if (evo) blocos.push(evolutionResumo(evo));
    if (gestor) {
      // Alertas críticos de todas as lojas da visão (vermelhos primeiro), sempre com a loja identificada.
      const al = (await api('GET', '/api/alertas')).filter(a => a.cor === 'vermelho' || a.cor === 'laranja').slice(0, 8);
      blocos.push(h('h2', {}, 'Alertas críticos'), al.length ? al.map(a => alertaCartao(a)) : h('p', { class: 'muted' }, 'Nenhum alerta crítico.'), h('a', { href: '#alertas' }, 'Ver todos os alertas →'));
    }
    return blocos;
  },

  async alertas() {
    const filtro = h('select', { 'aria-label': 'Prioridade' }, opcoes(ORDEM_COR.map(c => [c, COR_ROTULO[c]]), '', 'Todas as prioridades'));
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
      { titulo: 'Time', valor: f => f.time_almoco ? `Time ${f.time_almoco}` : '—' },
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
    const tab = linhas => tabela([
      { titulo: 'Funcionário', valor: x => h('a', { href: `#funcionarios/${x.f.id}` }, x.f.nome) },
      { titulo: 'Período aquisitivo', valor: x => h('span', { class: 'periodo' }, data(x.p.inicio), h('span', { class: 'muted' }, ' a '), data(x.p.fim)) },
      { titulo: 'Saldo', valor: x => x.p.completo ? h('span', { class: 'saldo' }, h('strong', {}, x.p.saldo), h('span', { class: 'muted' }, ` / ${x.p.direito} dias`)) : h('span', { class: 'muted' }, 'em aquisição') },
      { titulo: 'Fim do concessivo', valor: x => h('span', { class: x.sit.chave === 'vencido' ? 'data data-vencida' : 'data' }, br(x.p.fimConcessivo)) },
      { titulo: 'Último início seguro', valor: x => x.p.ultimaDataSegura ? data(x.p.ultimaDataSegura.inicio) : '—' },
      { titulo: 'Comunicar até', valor: x => x.p.ultimaDataSegura ? h('span', { class: x.sit.chave === 'prazo' || x.sit.chave === 'vencido' ? 'data data-vencida' : 'data' }, br(x.p.ultimaDataSegura.comunicarAte)) : '—' },
      { titulo: 'Situação', valor: x => h('div', {}, etiqueta(SIT_FERIAS[x.sit.chave].rotulo, SIT_FERIAS[x.sit.chave].cor), detalhe(x.sit.detalhe)) },
      { titulo: 'Ação', valor: x => x.p.completo && x.p.saldo > 0 ? botaoAcao('Programar', () => programarFerias(x.f, x.p)) : '' },
    ], linhas);
    const todas = linhasDe(painel), lojas = lojasDaVisao();
    const corpo = lojas.length > 1
      ? [h('h2', {}, 'Consolidado'), resumo(painel, todas), ...lojas.map(l => { const lista = painel.filter(f => f.estabelecimento_id === l.id), ls = linhasDe(lista); return blocoLoja(l, `${lista.length} funcionário(s) • ${ls.length} período(s)`, resumo(lista, ls), tab(ls)); })]
      : [resumo(painel, todas), tab(todas)];
    return [tituloVisao('Férias e ausências'),
      h('div', { class: 'aviso' }, 'Regras da CLT (arts. 130 a 145) aplicadas aos dados cadastrados. Situações ambíguas exigem revisão administrativa; confirme com o escritório contábil.'),
      h('div', { class: 'linha-acoes' }, h('a', { href: '/api/ferias/modelo.xlsx' }, 'Modelo de importação (Excel)'), h('a', { href: PM.comLoja('/api/relatorios/exportar/ferias?formato=xlsx') }, 'Exportar situação (Excel)'),
        EU.usuario.papel === 'admin' ? importador('/api/ferias/importar', 'Importar férias (prévia)') : null),
      ...corpo];
  },

  async competencias() {
    const est = h('select', { 'aria-label': 'Estabelecimento' }, opcoes(ESTRUTURA.estabelecimentos.map(e => [e.id, e.nome]), PM.lojaAtual() || EU.usuario.estabelecimento_id || '', EU.usuario.papel === 'admin' ? 'Todos' : null));
    if (PM.lojaAtual() || lojaFixa()) est.hidden = true;
    const cont = h('div');
    const carregar = async () => {
      const m = await api('GET', '/api/competencias/matriz' + (est.value ? `?estabelecimento_id=${est.value}` : ''));
      const comps = m.coletivo.linhas;
      trocar(cont, 
        h('div', { class: 'cartao' }, h('h2', {}, 'Leitura coletiva'),
          tabela([{ titulo: 'Competência', valor: l => l.competencia }, { titulo: 'Exigida por', valor: l => l.exigidaPor }, { titulo: 'Autônomos', valor: l => l.qtdAutonomos },
            { titulo: 'Abaixo da meta', valor: l => l.abaixo.length }, { titulo: 'Não avaliados', valor: l => l.naoAvaliados.length },
            { titulo: 'Risco', valor: l => l.dependenciaEspecialista ? etiqueta('Dependência de especialista', 'laranja') : '' }], comps),
          m.coletivo.semCoberturaNoAlmoco.length ? h('div', { class: 'aviso' }, 'Sem cobertura no almoço: ', m.coletivo.semCoberturaNoAlmoco.map(s => `Time ${s.timeAlmocando} — ${s.competencia}`).join('; ')) : null),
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
    const cont = h('div');
    const carregar = async () => {
      const s = await api('GET', `/api/equipes/sugestao?estabelecimento_id=${est.value}`);
      trocar(cont, h('div', { class: 'aviso' }, s.observacao || ''),
        h('div', { class: 'duas-colunas' }, ...(s.times || []).map(t => h('div', { class: 'cartao' }, h('h2', {}, `Time ${t.time}`),
          h('ul', { class: 'lista-simples' }, t.pessoas.map(p => h('li', {}, p.nome, ' ', p.gerencia ? etiqueta('Gerência') : null, p.mentor ? etiqueta('Mentor') : null, p.novato ? etiqueta('Novato', 'azul') : null, p.muda ? etiqueta('muda de time', 'laranja') : null)))))),
        h('div', { class: 'cartao' }, h('h3', {}, 'Por que esta divisão'), h('ul', {}, (s.explicacao || []).map(x => h('li', {}, x))),
          s.conflitos?.length ? h('div', { class: 'aviso erro' }, 'Conflitos: ', s.conflitos.join('; ')) : h('div', { class: 'aviso ok' }, 'Sem conflitos nas regras configuradas.')),
        Object.keys(s.sugestao || {}).length ? h('button', { class: 'primario', onclick: async () => { if (!confirm('Aplicar esta divisão de times? A decisão fica registrada na auditoria.')) return; await api('POST', '/api/equipes/aplicar', { divisao: s.sugestao }); toast('Times aplicados.'); carregar(); } }, 'Aprovar e aplicar') : null);
    };
    est.onchange = carregar; await carregar();
    return [tituloVisao('Composição dos times do almoço'), h('div', { class: 'linha-acoes filtros' }, est), cont];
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
            { titulo: '', valor: c => acoesStatus('conteudos', c, carregar) }], cs, c => dialogo(c.titulo, h('pre', { class: 'corpo' }, c.corpo || c.url || '')))),
        h('div', { class: 'cartao' }, h('h2', {}, `Banco de questões (${qs.length})`),
          h('p', { class: 'muted' }, 'Questões preliminares entram como rascunho. Somente a administração aprova; só questões aprovadas entram em provas.'),
          tabela([{ titulo: 'Código', valor: q => q.codigo }, { titulo: 'Dif.', valor: q => q.dificuldade }, { titulo: 'Tipo', valor: q => q.tipo },
            { titulo: 'Enunciado', valor: q => q.enunciado.length > 110 ? q.enunciado.slice(0, 110) + '…' : q.enunciado },
            { titulo: 'Status', valor: q => etiqueta(STATUS_Q[q.status], q.status === 'aprovado' ? 'verde' : null) }, { titulo: '', valor: q => acoesStatus('questoes', q, carregar) }], qs, verQuestao)));
    };
    modulo.onchange = status.onchange = carregar; await carregar();
    return [h('h1', {}, 'Academia Mundial'), h('div', { class: 'linha-acoes filtros' }, modulo, status,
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

  async treinamentos() {
    const s = await api('GET', '/api/treinamentos/sugestoes');
    const grupos = Array.isArray(s) ? s : (s.sugestoes || []);
    return [tituloVisao('Treinamentos sugeridos'), h('p', { class: 'muted' }, 'Agrupamento por necessidade comum (individual, dupla ou coletivo), a partir dos planos ativos. Sugestão para a gerência decidir.'),
      grupos.length ? tabela([{ titulo: 'Competência', valor: g => g.competencia || g.competencia_id }, { titulo: 'Formato', valor: g => g.formato || g.tipo }, { titulo: 'Pessoas', valor: g => (g.pessoas || g.funcionarios || []).map(p => p.nome || p).join(', ') }], grupos)
        : h('p', { class: 'muted' }, 'Nenhum plano ativo com necessidade em comum.')];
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
    const ns = await api('GET', '/api/notificacoes');
    return [h('h1', {}, 'Comunicação'), h('div', { class: 'aviso' }, 'Envio real desativado nesta etapa: as mensagens passam pelo simulador. A API oficial do WhatsApp fica bloqueada até credenciais, modelos aprovados e autorização.'),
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

  async sistema() {
    const [us, aud] = await Promise.all([api('GET', '/api/usuarios'), api('GET', '/api/auditoria')]);
    return [h('h1', {}, 'Usuários e sistema'),
      h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: novoUsuario }, 'Novo usuário'),
        h('button', { onclick: async () => { try { const r = await api('POST', '/api/sistema/backup', {}); toast(`Backup criado: ${r.arquivo}`); } catch (e) { toast(erroTexto(e)); } } }, 'Fazer backup agora')),
      h('div', { class: 'cartao' }, h('h2', {}, 'Usuários'), tabela([{ titulo: 'Nome', valor: u => u.nome }, { titulo: 'Login', valor: u => u.login }, { titulo: 'Perfil', valor: u => u.papel }, { titulo: 'Loja', valor: u => u.estabelecimento_id ? nomeEst(u.estabelecimento_id) : 'Todas' }, { titulo: 'Ativo', valor: u => u.ativo ? 'Sim' : 'Não' }], us)),
      h('div', { class: 'cartao' }, h('h2', {}, 'Auditoria (registro imutável)'), tabela([{ titulo: 'Quando', valor: a => brHora(a.quando) }, { titulo: 'Usuário', valor: a => a.usuario || '—' }, { titulo: 'Ação', valor: a => a.acao }, { titulo: 'Entidade', valor: a => a.entidade || '' }], aud.slice(0, 100)))];
  },

  async meu() {
    const [p, ev] = await Promise.all([api('GET', '/api/meu/passaporte'), api('GET', '/api/evolution/meu').catch(() => null)]);
    return [h('h1', {}, `Passaporte de desenvolvimento — ${p.funcionario.nome}`),
      ev ? evolutionIndividual(ev) : null,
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
    h('div', { class: 'linha-acoes' }, etiqueta(nomeEst(f.estabelecimento_id)), etiqueta(nomeFuncao(f.funcao_id)), f.time_almoco ? etiqueta(`Time ${f.time_almoco}`) : null,
      f.necessita_acompanhamento ? etiqueta('Em integração', 'azul') : null, f.nivel_carreira ? etiqueta(`Nível ${f.nivel_carreira}`) : null)];
  if (gestor) blocos.push(h('div', { class: 'linha-acoes' }, h('button', { onclick: () => editarFuncionario(f) }, 'Editar cadastro'), h('button', { onclick: () => registrarAusencia(f) }, 'Registrar ausência'),
    h('button', { onclick: async () => { try { const p = await api('POST', '/api/provas', { funcionario_id: f.id, modulo: 'atendimento', tipo: 'diagnostica' }); await gerarCodigo(f.id, p.id); } catch (e) { toast(erroTexto(e)); } } }, 'Nova avaliação'),
    papel === 'admin' ? h('a', { href: `/api/funcionarios/${f.id}/exportar` }, 'Exportar dados do titular (LGPD)') : null));
  blocos.push(h('div', { class: 'cartao' }, h('h2', {}, 'Avaliação observada'), h('p', { class: 'muted' }, 'Registre somente comportamentos observáveis no atendimento. Nunca avalie aparência, peso, idade ou características pessoais.'),
    h('div', { class: 'linha-acoes' }, h('button', { onclick: () => avaliacaoObservada(f, 'pratica') }, 'Avaliação prática (checklist)'), gestor ? h('button', { onclick: () => avaliacaoObservada(f, 'gerencia') }, 'Avaliação da gerência') : null,
      h('button', { onclick: () => registrarNivel(f) }, 'Registrar nível de competência'))));
  if (!gestor) return blocos;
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
    time_almoco: h('select', {}, opcoes([['1', 'Time 1'], ['2', 'Time 2']], f.time_almoco, 'Sem time')), jornada_entrada: h('input', { type: 'time', value: f.jornada_entrada || '08:00' }),
    jornada_saida: h('input', { type: 'time', value: f.jornada_saida || '18:00' }), nivel_carreira: h('select', {}, opcoes([['junior', 'Júnior'], ['pleno', 'Pleno'], ['senior', 'Sênior']], f.nivel_carreira, 'Não definido')),
  };
  const marcas = { habilitado_mentoria: 'Habilitado para mentoria', habilitado_responder_loja: 'Pode responder pela loja', necessita_acompanhamento: 'Necessita acompanhamento (integração)', whatsapp_optin: 'Autorizou receber avisos por WhatsApp' };
  const cx = Object.fromEntries(Object.keys(marcas).map(k => [k, h('input', { type: 'checkbox', checked: !!f[k], style: 'width:auto;min-height:0' })]));
  const tel = h('input', { value: f.telefone || '', inputMode: 'tel', placeholder: 'Somente com autorização' });
  const d = dialogo(f.id ? 'Editar funcionário' : 'Novo funcionário', h('div', {},
    h('div', { class: 'duas-colunas' }, campo('Nome', campos.nome), campo('Estabelecimento', campos.estabelecimento_id), campo('Função', campos.funcao_id), campo('Admissão', campos.admissao),
      campo('Time do almoço', campos.time_almoco), campo('Nível de carreira (decisão humana)', campos.nivel_carreira), campo('Entrada', campos.jornada_entrada), campo('Saída', campos.jornada_saida)),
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
  const ok = tr.filter(s => s !== 'aprovado' || EU.usuario.papel === 'admin');
  if (!ok.length) return '';
  const sel = h('select', { onclick: ev => ev.stopPropagation(), onchange: async ev => { ev.stopPropagation(); if (!sel.value) return; try { await api('POST', `/api/${tabela}/${item.id}/status`, { status: sel.value }); toast('Status atualizado.'); depois(); } catch (e) { toast(erroTexto(e)); } } },
    opcoes(ok.map(s => [s, `→ ${STATUS_Q[s]}`]), '', 'Mudar…'));
  sel.style.minWidth = '120px'; return sel;
}
function verQuestao(q) {
  const alts = q.tipo === 'vf' ? [['Verdadeiro', true], ['Falso', false]] : (q.alternativas || []).map((a, i) => [a, i]);
  dialogo(`${q.codigo} — ${STATUS_Q[q.status]}`, h('div', {}, h('p', {}, h('strong', {}, q.enunciado)),
    h('ol', { type: 'A' }, alts.map(([t, v]) => h('li', { style: JSON.stringify(v) === JSON.stringify(q.gabarito) ? 'font-weight:700;color:var(--verde)' : '' }, t))),
    q.justificativa ? h('p', { class: 'muted' }, 'Justificativa: ', q.justificativa) : null, h('p', { class: 'muted' }, `Autor: ${q.autor || '—'} • Revisor: ${q.revisor || '—'} • Versão ${q.versao || 1}`)));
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
    h('p', { class: 'muted' }, 'A pessoa deverá trocar a senha no primeiro acesso.')),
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
