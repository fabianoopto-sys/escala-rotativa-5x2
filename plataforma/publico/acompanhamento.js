'use strict';
// Academia 2.4 — acompanhamento individual: Minha Jornada (com o Meu Plano Personalizado), Acompanhamento da equipe
// (ciclo trimestral + ação principal de cada pessoa) e criação de acessos em lote com folha de primeiro acesso.
(() => {
  const { api, h, toast, erroTexto, dialogo, etiqueta, tabela, br, trocar } = PM;
  const GRUPO = { trajetoria: ['Trajetória', 'neutro'], estudo: ['Estudo', 'azul'], avaliacao: ['Avaliação', 'laranja'], devolutiva: ['Devolutiva', 'azul'], reconhecimento: ['Reconhecimento', 'verde'], autoconhecimento: ['Autoconhecimento', 'neutro'] };
  const PRIO = { 1: ['Prioridade', 'laranja'], 2: ['Esta semana', 'azul'], 3: ['Quando puder', 'neutro'] };
  const SIT = { completo: ['Completo', 'verde'], em_andamento: ['Em andamento', 'azul'], nao_iniciado: ['Não iniciado', 'neutro'] };
  const dataBr = d => d ? br(d) : '';

  const acaoView = a => h('li', { class: 'plano-acao' }, h('div', {}, etiqueta(...PRIO[a.prioridade]), ' ', h('strong', {}, a.titulo)),
    h('p', { class: 'detalhe' }, a.porque), a.como ? h('p', {}, a.como) : null,
    a.tela ? h('a', { class: 'botao', href: `#${a.tela}` }, 'Ir para') : null);

  function planoView(p, { completo = true } = {}) {
    const lista = completo ? p.acoes : p.foco;
    return h('section', { class: 'cartao plano-personalizado' }, h('h2', {}, completo ? 'Meu plano personalizado' : 'Seu foco agora'),
      h('p', { class: 'plano-abertura' }, p.abertura),
      lista.length ? h('ol', { class: 'lista-simples plano-acoes' }, lista.map(acaoView)) : null,
      !completo && p.acoes.length > p.foco.length ? h('p', {}, h('a', { href: '#jornada' }, `Ver o plano completo (${p.acoes.length} ações)`)) : null,
      completo && p.pontos_fortes.length ? h('div', {}, h('h3', {}, 'Seus pontos fortes'), h('ul', { class: 'lista-simples' }, p.pontos_fortes.map(x => h('li', {}, etiqueta('Forte', 'verde'), ' ', x)))) : null,
      h('p', { class: 'detalhe' }, p.observacao));
  }
  function cicloView(c) {
    const at = c.atual || c;
    return h('section', { class: 'cartao' }, h('h2', {}, `Ciclo de avaliação — ${at.trimestre.rotulo}`),
      h('p', {}, etiqueta(...SIT[at.situacao]), ` ${at.feitas} de ${at.total} etapas registradas.`),
      h('ul', { class: 'lista-simples' }, c.etapas.map(e => { const x = at.etapas[e.id];
        return h('li', {}, etiqueta(x.feito ? 'Feito' : 'Falta', x.feito ? 'verde' : 'neutro'), ' ', h('strong', {}, e.titulo), x.ultima ? ` — ${dataBr(x.ultima)}` : '', h('span', { class: 'detalhe' }, ` (${e.quem})`)); })),
      h('p', { class: 'detalhe' }, 'O ciclo é trimestral. Ele mostra só quais etapas foram registradas: não é nota e não decide promoção.'));
  }
  function linhaTempo(j) {
    return h('section', { class: 'cartao' }, h('h2', {}, 'Linha do tempo'),
      j.eventos.length ? h('ol', { class: 'linha-tempo' }, j.eventos.map(e => h('li', {}, h('span', { class: 'data' }, dataBr(e.data)), ' ', etiqueta(...(GRUPO[e.grupo] || [e.grupo, 'neutro'])), ' ',
        h('strong', {}, e.titulo), e.detalhe ? h('span', { class: 'detalhe' }, ` — ${e.detalhe}`) : null))) : h('p', { class: 'muted' }, 'Sua jornada começa aqui: os registros aparecerão conforme você estudar e for avaliado.'),
      h('p', { class: 'detalhe' }, j.observacao));
  }
  const cabecalho = j => h('section', { class: 'cartao trajetoria' }, h('h2', {}, j.pessoa.nome),
    h('p', {}, [j.pessoa.funcao, j.pessoa.loja, j.pessoa.nivel_carreira ? `Nível ${j.pessoa.nivel_carreira}` : null, j.pessoa.admissao ? `Desde ${dataBr(j.pessoa.admissao)}` : null].filter(Boolean).join(' • ')),
    h('div', { class: 'grade-atalhos' }, [['Estudo', j.resumo.estudo], ['Avaliações', j.resumo.avaliacoes], ['Devolutivas', j.resumo.devolutivas], ['Reconhecimentos', j.resumo.reconhecimentos]]
      .map(([r, n]) => h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, r), h('strong', { class: 'kpi' }, n)))));

  // Colaborador: Minha Jornada.
  TELAS.jornada = async function () {
    const [j, p] = await Promise.all([api('GET', '/api/meu/jornada'), api('GET', '/api/meu/plano-personalizado')]);
    return [h('h1', {}, 'Minha Jornada'), h('p', { class: 'lema-discreto' }, 'MISSÃO MUNDIAL — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”'),
      cabecalho(j), planoView(p), cicloView(j.ciclo), linhaTempo(j)];
  };
  // Cartão resumido do plano para a Minha Academia.
  window.cartaoPlanoFoco = async () => { try { return planoView(await api('GET', '/api/meu/plano-personalizado'), { completo: false }); } catch { return null; } };

  // Gestão: jornada de uma pessoa. Gerência: sem autoconhecimento; administração: visão completa (definido no servidor).
  async function abrirJornada(id) {
    try {
      const j = await api('GET', `/api/funcionarios/${id}/jornada`);
      dialogo(`Jornada — ${j.pessoa.nome}`, h('div', {}, cabecalho(j),
        h('section', { class: 'cartao' }, h('h2', {}, 'Plano sugerido'), h('p', { class: 'plano-abertura' }, j.plano.abertura),
          j.plano.acoes.length ? h('ol', { class: 'lista-simples plano-acoes' }, j.plano.acoes.map(a => acaoView({ ...a, tela: null }))) : null,
          j.plano.pontos_fortes.length ? h('p', {}, h('strong', {}, 'Pontos fortes: '), j.plano.pontos_fortes.join(' • ')) : null),
        cicloView(j.ciclo), linhaTempo(j)), []);
    } catch (e) { toast(erroTexto(e)); }
  }
  window.abrirJornadaFuncionario = abrirJornada;

  TELAS.acompanhamento = async function () {
    const d = await api('GET', '/api/acompanhamento/equipe');
    const r = d.resumo;
    return [h('h1', {}, 'Acompanhamento da equipe'),
      h('p', { class: 'muted' }, `Ciclo trimestral — ${d.trimestre.rotulo} (${dataBr(d.trimestre.inicio)} a ${dataBr(d.trimestre.fim)}).`),
      h('div', { class: 'grade-atalhos' }, [['Pessoas', r.pessoas], ['Ciclo completo', r.completos], ['Em andamento', r.em_andamento], ['Não iniciado', r.nao_iniciados], ['Devolutivas sem ciência', r.devolutivas_sem_ciencia]]
        .map(([t, n]) => h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, t), h('strong', { class: 'kpi' }, n)))),
      h('section', { class: 'cartao' }, h('h2', {}, 'Cada pessoa'),
        tabela([{ titulo: 'Colaborador', valor: l => l.nome }, { titulo: 'Loja', valor: l => l.loja },
          { titulo: 'Ciclo', valor: l => [etiqueta(...SIT[l.ciclo.situacao]), ` ${l.ciclo.feitas}/${l.ciclo.total}`] },
          { titulo: 'Falta no trimestre', valor: l => d.etapas.filter(e => !l.ciclo.etapas[e.id].feito).map(e => e.titulo).join(', ') || '—' },
          { titulo: 'Ação principal', valor: l => l.principal ? [l.prioritarias ? etiqueta(`${l.prioritarias} prioritária(s)`, 'laranja') : null, ' ', l.principal.titulo] : 'Em dia' },
          { titulo: '', classe: 'col-acao', valor: l => h('button', { type: 'button', onclick: ev => { ev.stopPropagation(); abrirJornada(l.id); } }, 'Ver jornada') }], d.linhas, l => abrirJornada(l.id))),
      h('p', { class: 'detalhe' }, d.observacao)];
  };

  // Administração: criar acessos em lote e folha de primeiro acesso (senhas mostradas uma única vez).
  function folha(res) {
    const endereco = location.origin;
    return [h('h1', {}, 'Folha de primeiro acesso'),
      h('div', { class: 'aviso linha-acoes' }, res.aviso, ' Ao sair desta tela, as senhas provisórias não poderão ser vistas de novo (se alguém perder, redefina a senha em Usuários e sistema).'),
      h('div', { class: 'linha-acoes' }, h('button', { class: 'primario', onclick: () => print() }, 'Imprimir'), h('a', { class: 'botao', href: '#sistema' }, 'Voltar')),
      h('div', { class: 'folhas-acesso' }, res.criados.map(c => h('section', { class: 'cartao folha-acesso' },
        h('h2', {}, 'Plataforma Mundial — seu acesso'), h('p', {}, h('strong', {}, c.nome), ` — ${[c.funcao, c.loja].filter(Boolean).join(' • ')}`),
        h('p', {}, 'Endereço: ', h('span', { class: 'codigo' }, endereco)), h('p', {}, 'Login: ', h('span', { class: 'codigo' }, c.login)),
        h('p', {}, 'Senha provisória: ', h('span', { class: 'codigo' }, c.senha_provisoria)),
        h('ol', { class: 'detalhe' }, h('li', {}, 'A senha provisória tem 4 números e serve só para o primeiro acesso.'),
          h('li', {}, 'Ao entrar, a plataforma pede uma senha nova (pelo menos 10 caracteres, com letras e números).'),
          h('li', {}, 'A senha é pessoal: não compartilhe e não anote em local visível.'), h('li', {}, 'Depois de entrar, abra "Minha Jornada" e "Minha Academia".')))))];
  }
  window.criarAcessosLote = async () => {
    let pv; try { pv = await api('GET', '/api/acessos/previa'); } catch (e) { toast(erroTexto(e)); return; }
    if (!pv.itens.length) { toast(`Todos os funcionários ativos já têm login (${pv.ja_com_login}).`); return; }
    const marcas = new Map(pv.itens.map(i => [i.id, h('input', { type: 'checkbox', checked: true, 'aria-label': `Criar acesso de ${i.nome}` })]));
    const msg = h('div', { 'aria-live': 'polite' }), contador = h('p', { class: 'detalhe', 'aria-live': 'polite' });
    // Seleção por cargo (função): mostra só as pessoas do cargo escolhido e marca só esse grupo; dá para ajustar um a um.
    const cargoDe = i => i.funcao || 'Sem cargo definido';
    const cargos = [...new Set(pv.itens.map(cargoDe))].sort((x, y) => x.localeCompare(y, 'pt-BR'));
    const filtro = h('select', { 'aria-label': 'Cargo' }, h('option', { value: '' }, `Todos os cargos (${pv.itens.length})`),
      cargos.map(c => h('option', { value: c }, `${c} (${pv.itens.filter(i => cargoDe(i) === c).length})`)));
    const visiveis = () => pv.itens.filter(i => !filtro.value || cargoDe(i) === filtro.value);
    const atualizar = () => { contador.textContent = `${pv.itens.filter(i => i.login && marcas.get(i.id).checked).length} selecionado(s) para criar.`; };
    const lista = h('div');
    const desenhar = () => {
      trocar(lista, tabela([{ titulo: '', valor: i => marcas.get(i.id) }, { titulo: 'Funcionário', valor: i => i.nome }, { titulo: 'Cargo', valor: cargoDe }, { titulo: 'Loja', valor: i => i.loja },
        { titulo: 'Login', valor: i => i.login ? h('span', { class: 'codigo' }, i.login) : 'criar individualmente' }], visiveis()));
      atualizar();
    };
    const marcarVisiveis = v => { for (const i of visiveis()) marcas.get(i.id).checked = v; atualizar(); };
    filtro.addEventListener('change', () => { if (filtro.value) for (const i of pv.itens) marcas.get(i.id).checked = cargoDe(i) === filtro.value; desenhar(); });
    for (const m of marcas.values()) m.addEventListener('change', atualizar);
    desenhar();
    const dl = dialogo('Criar acessos dos funcionários', h('div', {},
      h('p', {}, `Formato do login: ${pv.formato}. ${pv.ja_com_login} funcionário(s) já têm login e não aparecem aqui.`),
      h('div', { class: 'linha-acoes selecao-cargo' }, h('label', {}, 'Cargo ', filtro),
        h('button', { type: 'button', onclick: () => marcarVisiveis(true) }, 'Marcar todos'), h('button', { type: 'button', onclick: () => marcarVisiveis(false) }, 'Desmarcar todos')),
      contador, lista,
      h('div', { class: 'aviso' }, 'Cada pessoa recebe uma senha provisória de 4 números, diferente para cada um, mostrada uma única vez na folha de primeiro acesso. A troca é obrigatória ao entrar.'), msg),
      [h('button', { class: 'primario', onclick: async () => {
        const ids = pv.itens.filter(i => i.login && marcas.get(i.id).checked).map(i => i.id);
        if (!ids.length) { trocar(msg, h('div', { class: 'aviso erro' }, 'Selecione pelo menos um funcionário.')); return; }
        try { const res = await api('POST', '/api/acessos/lote', { funcionario_ids: ids }); dl.close(); trocar(document.getElementById('conteudo'), ...folha(res)); }
        catch (e) { trocar(msg, h('div', { class: 'aviso erro' }, erroTexto(e))); }
      } }, 'Criar acessos')]);
  };
})();
