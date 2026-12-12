'use strict';
// BETA 0.6 — Academia Mundial: estrutura pedagógica (Escola → Trilha → Curso → Módulo → Aula → Atividade → Avaliação → Certificação),
// editor de conteúdos com versionamento/revisão/aprovação humana, modelos, importação estruturada e a experiência do funcionário.
// Nada é aprovado automaticamente; funcionário só vê o que está aprovado em toda a cadeia e aplicável à sua função.
const ST_ACAD = { rascunho: ['Rascunho', 'neutro'], revisao: ['Em revisão', 'azul'], aprovado: ['Aprovado', 'verde'], arquivado: ['Arquivado', 'neutro'] };
const FILHOS_PERMITIDOS = { escola: ['trilha'], trilha: ['curso', 'certificacao'], curso: ['modulo', 'avaliacao', 'certificacao'], modulo: ['aula', 'avaliacao'], aula: ['atividade', 'avaliacao'], atividade: [], avaliacao: [], certificacao: [] };
let ACADP = null;
const paramsAcad = async () => ACADP || (ACADP = await api('GET', '/api/academia/parametros'));
const seloAcad = st => etiqueta(...(ST_ACAD[st] || [st, 'neutro']));

TELAS.academia_estrutura = async function () {
  const P = await paramsAcad();
  const [escolas, modelosEsc, comp] = await Promise.all([api('GET', '/api/academia/escolas'), api('GET', '/api/academia/escolas?modelos=1'), api('GET', '/api/competencias')]);
  const fr = filtrosDaRota();
  let escolaSel = escolas.find(e => e.id === fr.escola)?.id || PREF.get('acad_escola', escolas[0]?.id), noSel = fr.no || null;
  const arvoreEl = h('div', { class: 'cartao' }), detalheEl = h('div', { class: 'cartao', id: 'acad-detalhe' });
  const grade = h('div', { class: 'acad-escolas', role: 'group', 'aria-label': 'Escolas' });
  let vez = 0;
  const desenharEscolas = () => trocar(grade, escolas.map(e => h('button', { type: 'button', class: 'acad-escola', 'data-multilinha': '', 'aria-pressed': String(e.id === escolaSel), onclick: () => { escolaSel = e.id; noSel = null; PREF.set('acad_escola', e.id); desenharEscolas(); carregar(); } },
    h('strong', {}, e.nome), h('div', { class: 'detalhe' }, `${e.cursos} curso(s) • ${e.cursos_aprovados} aprovado(s)`))));
  const carregar = async () => {
    const minha = ++vez;
    let a; try { a = await api('GET', `/api/academia/escolas/${escolaSel}/arvore`); } catch (e) { trocar(arvoreEl, h('div', { class: 'aviso erro' }, erroTexto(e))); return; }
    if (minha !== vez) return; // troca rápida de escola: descarta resposta antiga
    const item = n => h('li', {}, h('button', { type: 'button', class: 'acad-no', 'data-multilinha': '', 'aria-current': String(n.id === noSel), onclick: () => { noSel = n.id; carregar(); } },
      h('span', { class: 'nivel' }, P.niveis[n.nivel]), h('span', { class: 'titulo' }, n.titulo), seloAcad(n.status), n.materiais ? h('span', { class: 'detalhe' }, `${n.materiaisAprovados}/${n.materiais} material(is) aprovado(s)`) : null),
      n.filhos.length ? h('ul', {}, n.filhos.map(item)) : null);
    trocar(arvoreEl, h('h2', {}, a.escola.nome), h('p', { class: 'detalhe' }, a.escola.descricao || ''),
      EU.usuario.papel === 'admin' ? h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: () => novoNo({ nivel: 'escola', escola_id: a.escola.id }, P) }, '+ Trilha'),
        h('button', { type: 'button', onclick: () => usarModelo(a, modelosEsc) }, 'Criar curso a partir de modelo')) : null,
      a.nos.length ? h('ul', { class: 'acad-arvore' }, a.nos.map(item)) : h('p', { class: 'muted' }, 'Escola sem trilhas. Crie uma trilha ou importe uma estrutura.'));
    if (noSel) detalheNo(noSel, P, comp, () => carregar()); else trocar(detalheEl, h('p', { class: 'muted' }, 'Selecione um item da estrutura para ver e editar detalhes, materiais, versões e aprovação.'));
  };
  desenharEscolas(); await carregar();
  return [tituloVisao('Academia Mundial'),
    h('p', { class: 'lema-discreto' }, 'MISSÃO MUNDIAL — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”'),
    h('p', { class: 'muted' }, 'Academia → Escola → Trilha → Curso → Módulo → Aula → Atividade → Avaliação → Certificação. Estrutura editável e versionada. Nada é aprovado automaticamente: somente a administração aprova, e materiais não aprovados nunca aparecem para os funcionários.'),
    h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: () => atualizacaoPedagogica() }, 'Atualização pedagógica (v2)'),
      EU.usuario.papel === 'admin' ? h('button', { type: 'button', onclick: () => importarEstrutura(escolas) }, 'Importar estrutura nova (JSON)') : null,
      h('button', { type: 'button', onclick: () => listaPropostas() }, 'Propostas de melhoria'),
      h('button', { type: 'button', onclick: () => verComoFuncionario() }, 'Ver como funcionário'), h('a', { class: 'botao', href: '#academia' }, 'Biblioteca e questões')),
    grade, h('div', { class: 'acad-layout' }, arvoreEl, detalheEl)];

  async function detalheNo(id, P, comp, aoMudar) {
    let n; try { n = await api('GET', `/api/academia/nos/${id}`); } catch (e) { trocar(detalheEl, h('div', { class: 'aviso erro' }, erroTexto(e))); return; }
    const admin = EU.usuario.papel === 'admin';
    const titulo = h('input', { value: n.titulo, maxLength: 200, 'aria-label': 'Título' }), descricao = h('textarea', { rows: 2 }, n.descricao || ''), objetivos = h('textarea', { rows: 2 }, n.objetivos || '');
    const carga = h('input', { type: 'number', min: 1, value: n.carga_min || '', 'aria-label': 'Carga horária (min)' }), criterios = h('textarea', { rows: 2 }, n.criterios || ''), ordem = h('input', { type: 'number', value: n.ordem, 'aria-label': 'Ordem' });
    const multi = (rot, lista, marcados) => h('select', { multiple: true, size: Math.min(6, Math.max(3, lista.length)), 'aria-label': rot }, lista.map(([v, t]) => h('option', { value: v, selected: marcados.includes(v) }, t)));
    const funcoes = multi('Funções aplicáveis', ESTRUTURA.funcoes.map(f => [f.id, f.nome]), n.funcoes), obrig = multi('Obrigatório para', ESTRUTURA.funcoes.map(f => [f.id, f.nome]), n.obrigatoria_para);
    const comps = multi('Competências', comp.competencias.filter(c => c.ativo !== 0).map(c => [c.id, c.nome]), n.competencias);
    const valores = s => [...s.selectedOptions].map(o => o.value);
    if (!admin) for (const x of [titulo, descricao, objetivos, carga, criterios, ordem, funcoes, obrig, comps]) x.disabled = true; // D-A7: gerência consulta
    const saida = h('div');
    const salvar = async () => { try { const r = await api('POST', `/api/academia/nos/${id}`, { titulo: titulo.value, descricao: descricao.value, objetivos: objetivos.value, carga_min: carga.value || null, criterios: criterios.value, ordem: ordem.value,
      funcoes: valores(funcoes), obrigatoria_para: valores(obrig), competencias: valores(comps) }); toast(r.voltouParaRevisao ? 'Nova versão salva: voltou para revisão (aprovação necessária).' : `Versão ${r.versao} salva.`); aoMudar(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } };
    const status = novo => async () => { try { const r = await api('POST', `/api/academia/nos/${id}/status`, { status: novo }); toast(['Situação: ' + ST_ACAD[novo][0], ...(r.avisos || [])].join(' • ')); aoMudar(); } catch (e) { toast(erroTexto(e)); } };
    const TRANS = { rascunho: [['revisao', 'Enviar para revisão']], revisao: [['aprovado', 'Aprovar'], ['rascunho', 'Devolver ao rascunho']], aprovado: [['revisao', 'Reabrir revisão']], arquivado: [['rascunho', 'Restaurar como rascunho']] };
    const botoesStatus = !admin ? [] : (TRANS[n.status] || []).filter(([s]) => s !== 'aprovado' || (admin && !n.modelo)).map(([s, t]) => h('button', { type: 'button', class: s === 'aprovado' ? 'primario' : '', onclick: status(s) }, t));
    if (admin && n.status !== 'arquivado') botoesStatus.push(h('button', { type: 'button', class: 'perigo', onclick: status('arquivado') }, 'Arquivar'));
    const filhos = FILHOS_PERMITIDOS[n.nivel] || [];
    trocar(detalheEl, h('p', { class: 'acad-caminho' }, [...n.caminho.map(c => `${P.niveis[c.nivel]}: ${c.titulo}`), `${P.niveis[n.nivel]}`].join(' › ')),
      h('h2', {}, n.titulo), h('div', { class: 'resumo' }, seloAcad(n.status), etiqueta(`Versão ${n.versao}`), n.modelo ? etiqueta('Modelo', 'azul') : null, etiqueta({ manual: 'Criado manualmente', migracao: 'Organização inicial', importacao: 'Importado', modelo: 'Criado de modelo' }[n.origem] || n.origem),
        n.revisor && n.status === 'aprovado' ? etiqueta(`Aprovado por ${n.revisor}`, 'verde') : null),
      n.chave ? h('p', { class: 'detalhe acad-chave' }, 'Chave estável (não muda ao renomear): ', h('code', {}, n.chave)) : null,
      !admin ? h('div', { class: 'aviso' }, 'A gerência consulta e propõe melhorias; edição, aprovação e publicação são exclusivas da administração.',
        h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: () => proporMelhoria('no', n.chave || n.id, n.titulo) }, 'Propor melhoria'))) : null,
      h('div', { class: 'linha-acoes' }, botoesStatus),
      h('div', { class: 'grade-form' }, campo('Título', titulo), campo('Descrição', descricao), campo('Objetivos de aprendizagem', objetivos), campo('Carga horária (minutos)', carga),
        campo('Critérios de aprovação', criterios), campo('Ordem', ordem),
        ['curso', 'trilha'].includes(n.nivel) ? [campo('Funções aplicáveis (vazio = todas)', funcoes), campo('Obrigatório para', obrig)] : null, campo('Competências relacionadas', comps)),
      n.nivel === 'curso' && admin ? campoPrerequisitos(n) : null,
      n.nivel === 'curso' && typeof requisitosCurso === 'function' ? h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: () => requisitosCurso(n) }, 'Requisitos de certificação')) : null,
      admin ? h('div', { class: 'linha-acoes' }, h('button', { type: 'button', class: 'primario', onclick: salvar }, 'Salvar nova versão'), filhos.map(f => h('button', { type: 'button', onclick: () => novoNo(n, P, f) }, `+ ${P.niveis[f]}`))) : null, saida,
      h('h3', {}, 'Materiais vinculados'), h('p', { class: 'detalhe' }, 'Cada material mantém sua própria versão e aprovação na biblioteca. Desvincular não apaga o material.'),
      n.materiais.length ? tabela([{ titulo: 'Material', valor: m => h('div', {}, h('strong', {}, m.titulo || '—'), detalhe(m.tipo === 'conteudo' ? `${P.tiposMaterial[m.tipo_conteudo] || m.tipo_conteudo}${m.minutos ? ` • ${m.minutos} min` : ''} • v${m.versao_conteudo}` : `Questão • v${m.versao_questao}`)) },
        { titulo: 'Situação', valor: m => seloAcad(m.status) },
        { titulo: '', valor: m => !admin ? botaoAcao('Propor melhoria', () => proporMelhoria(m.tipo === 'conteudo' ? 'material' : 'questao', m.codigo || m.ref_id, m.titulo)) : h('div', { class: 'linha-acoes' }, m.tipo === 'conteudo' ? botaoAcao('Editar', () => editorConteudo({ id: m.ref_id }, n, aoMudar)) : null,
          botaoAcao('Desvincular', async () => { try { await api('POST', `/api/academia/materiais/${m.id}/remover`, {}); aoMudar(); } catch (e) { toast(erroTexto(e)); } })) }], n.materiais) : h('p', { class: 'muted' }, 'Nenhum material vinculado.'),
      !n.modelo && admin ? h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: () => editorConteudo(null, n, aoMudar) }, 'Novo material'), h('button', { type: 'button', onclick: () => vincularExistente(n, aoMudar) }, 'Vincular material existente')) : null,
      h('details', {}, h('summary', {}, `Histórico de versões (${n.versoes.length})`), h('ul', { class: 'lista-simples' }, n.versoes.map(v => h('li', {}, `${brHora(v.quando)} • versão ${v.versao} • ${v.evento.replace('status:', 'situação: ')}`)))));
  }
};

function campoPrerequisitos(n) {
  const sel = h('input', { 'aria-label': 'Pré-requisitos', value: (n.prerequisitos || []).join(', '), placeholder: 'Identificadores de cursos (opcional)' });
  return h('details', {}, h('summary', {}, `Pré-requisitos (${(n.prerequisitos || []).length})`), h('p', { class: 'detalhe' }, 'Informe os cursos que devem ser estudados antes (identificadores separados por vírgula). O funcionário vê o pré-requisito como orientação; nada é bloqueado automaticamente.'),
    sel, h('button', { type: 'button', onclick: async () => { try { await api('POST', `/api/academia/nos/${n.id}`, { prerequisitos: sel.value.split(',').map(x => x.trim()).filter(Boolean) }); toast('Pré-requisitos salvos (nova versão).'); recarregar(); } catch (e) { toast(erroTexto(e)); } } }, 'Salvar pré-requisitos'));
}
function novoNo(pai, P, nivelFixo) {
  const niveis = nivelFixo ? [nivelFixo] : FILHOS_PERMITIDOS[pai.nivel] || ['trilha'];
  const nivel = h('select', { 'aria-label': 'Nível' }, opcoes(niveis.map(n => [n, P.niveis[n]]), niveis[0])), titulo = h('input', { maxLength: 200, 'aria-label': 'Título' }), saida = h('div');
  const d = dialogo(`Novo item${pai.titulo ? ` em "${pai.titulo}"` : ''}`, h('div', {}, campo('Nível', nivel), campo('Título', titulo), h('p', { class: 'detalhe' }, 'Nasce como rascunho. Use marcadores [entre colchetes] para o que ainda depende da equipe pedagógica.'), saida),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', '/api/academia/nos', { escola_id: pai.escola_id, pai_id: pai.nivel === 'escola' ? null : pai.id, nivel: nivel.value, titulo: titulo.value }); d.close(); recarregar(); }
      catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Criar')]);
}
async function usarModelo(arv, modelosEsc) {
  const escModelos = modelosEsc.find(e => e.codigo === 'modelos');
  const mods = escModelos ? (await api('GET', `/api/academia/escolas/${escModelos.id}/arvore`)).nos.filter(n => n.nivel === 'curso') : [];
  const trilhas = arv.nos.filter(n => n.nivel === 'trilha');
  if (!trilhas.length) { toast('Crie primeiro uma trilha nesta escola.'); return; }
  const modelo = h('select', { 'aria-label': 'Modelo' }, opcoes(mods.map(m => [m.id, m.titulo]))), destino = h('select', { 'aria-label': 'Trilha de destino' }, opcoes(trilhas.map(t => [t.id, t.titulo])));
  const titulo = h('input', { maxLength: 200, placeholder: '[Título do novo curso]', 'aria-label': 'Título do curso' }), saida = h('div');
  const d = dialogo('Criar curso a partir de modelo', h('div', {}, campo('Modelo', modelo), campo('Trilha de destino', destino), campo('Título do curso', titulo),
    h('p', { class: 'detalhe' }, 'Copia apenas a estrutura (módulos, aulas, atividades, avaliações e certificação) com marcadores. Tudo nasce como rascunho.'), saida),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', `/api/academia/modelos/${modelo.value}/usar`, { escola_id: arv.escola.id, pai_id: destino.value, titulo: titulo.value || null }); toast('Curso criado em rascunho.'); d.close(); recarregar(); }
      catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Criar curso')]);
}
// Editor de material (conteúdo da biblioteca): texto, imagem, vídeo (link), PDF, link, exemplo prático, exercício, estudo de caso, checklist, referência…
async function editorConteudo(ref, no, aoMudar) {
  const P = await paramsAcad();
  const c = ref?.id ? await api('GET', `/api/conteudos/${ref.id}`) : { tipo: 'texto', dificuldade: 1 };
  const escola = (await api('GET', '/api/academia/escolas')).find(e => e.id === no.escola_id);
  const modulo = c.modulo || P.moduloPorEscola[escola?.codigo] || 'atendimento';
  const tipo = h('select', { 'aria-label': 'Tipo de material' }, opcoes(Object.entries(P.tiposMaterial), c.tipo));
  const titulo = h('input', { value: c.titulo || '', maxLength: 200, 'aria-label': 'Título' }), corpo = h('textarea', { rows: 6 }, c.corpo || ''), url = h('input', { type: 'url', value: c.url || '', placeholder: 'https://…' });
  const minutos = h('input', { type: 'number', min: 1, value: c.minutos || '', 'aria-label': 'Carga horária (min)' }), dif = h('select', {}, opcoes([[1, 'Básico'], [2, 'Intermediário'], [3, 'Avançado']], c.dificuldade));
  const objetivos = h('textarea', { rows: 2 }, c.objetivos || ''), referencias = h('textarea', { rows: 2 }, c.referencias || '');
  const arq = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,application/pdf', 'aria-label': 'Arquivo (imagem ou PDF)' }), previa = h('div', { class: 'previa-img' });
  let arquivoId = c.arquivo_id || null;
  if (c.arquivo) trocar(previa, h('a', { href: `/api/academia/arquivos/${c.arquivo.id}`, target: '_blank', rel: 'noopener' }, `${c.arquivo.nome} (${Math.round(c.arquivo.tamanho / 1024)} KB)`));
  arq.onchange = () => { const f = arq.files[0]; if (!f) return; if (f.size > 5 * 1024 * 1024) { toast('Arquivo acima de 5 MB. Para vídeos, use link https.'); arq.value = ''; return; }
    const r = new FileReader(); r.onload = async () => { try { const a = await api('POST', '/api/academia/arquivos', { nome: f.name, dataUrl: r.result }); arquivoId = a.id;
      trocar(previa, a.mime.startsWith('image/') ? h('img', { src: r.result, alt: `Pré-visualização de ${a.nome}` }) : h('span', {}, `${a.nome} enviado.`)); } catch (e) { toast(erroTexto(e)); arq.value = ''; } }; r.readAsDataURL(f); };
  const saida = h('div');
  const d = dialogo(ref?.id ? `Editar material (versão ${c.versao})` : `Novo material em "${no.titulo}"`, h('div', {},
    c.status ? h('div', { class: 'resumo' }, seloAcad(c.status), c.status === 'aprovado' ? h('span', { class: 'detalhe' }, ' Editar gera nova versão e devolve para revisão.') : null) : null,
    h('div', { class: 'grade-form' }, campo('Tipo', tipo), campo('Título', titulo), campo('Carga horária (minutos)', minutos), campo('Nível', dif)),
    campo('Texto / instruções / exemplo / enunciado / itens do checklist', corpo), campo('Link (vídeo, PDF externo ou referência — somente https)', url),
    campo('Arquivo: imagem ou PDF (até 5 MB)', arq), previa, campo('Objetivos de aprendizagem', objetivos), campo('Referências', referencias),
    h('p', { class: 'detalhe' }, 'Novo material nasce como rascunho. Só aparece para os funcionários depois de aprovado pela administração (e com a aula aprovada).'),
    (c.versoes || []).length ? h('details', {}, h('summary', {}, `Versões anteriores (${c.versoes.length})`), h('ul', { class: 'lista-simples' }, c.versoes.map(v => h('li', {}, `Versão ${v.versao} • ${brHora(v.quando)}`)))) : null, saida),
    [h('button', { class: 'primario', onclick: async () => {
      try {
        const r = await api('POST', '/api/conteudos', { id: ref?.id, modulo, competencia_id: c.competencia_id || null, tipo: tipo.value, titulo: titulo.value, corpo: corpo.value, url: url.value || null, minutos: minutos.value || null,
          dificuldade: Number(dif.value), arquivo_id: arquivoId, objetivos: objetivos.value, referencias: referencias.value });
        if (!ref?.id) await api('POST', `/api/academia/nos/${no.id}/materiais`, { tipo: 'conteudo', ref_id: r.id });
        toast(r.voltouParaRevisao ? 'Nova versão salva: voltou para revisão.' : 'Material salvo em rascunho.'); d.close(); aoMudar();
      } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
    } }, 'Salvar')]);
}
async function vincularExistente(no, aoMudar) {
  const [conts, qs] = await Promise.all([api('GET', '/api/conteudos'), ['avaliacao', 'atividade', 'aula'].includes(no.nivel) ? api('GET', '/api/questoes') : Promise.resolve([])]);
  const ja = new Set(no.materiais.map(m => m.ref_id)), busca = h('input', { type: 'search', placeholder: 'Filtrar por título ou código', 'aria-label': 'Filtrar materiais' }), lista = h('div'), saida = h('div');
  const opcoesLista = [...conts.filter(c => !ja.has(c.id)).map(c => ({ tipo: 'conteudo', id: c.id, texto: `${c.titulo}`, st: c.status })), ...qs.filter(q => !ja.has(q.id)).map(q => ({ tipo: 'questao', id: q.id, texto: `${q.codigo} — ${q.enunciado.slice(0, 80)}`, st: q.status }))];
  const desenhar = () => { const t = busca.value.toLowerCase(); trocar(lista, h('ul', { class: 'lista-simples' }, opcoesLista.filter(o => o.texto.toLowerCase().includes(t)).slice(0, 40).map(o => h('li', {}, o.tipo === 'questao' ? 'Questão: ' : 'Conteúdo: ', o.texto, ' ', seloAcad(o.st), ' ',
    botaoAcao('Vincular', async () => { try { await api('POST', `/api/academia/nos/${no.id}/materiais`, { tipo: o.tipo, ref_id: o.id }); toast('Vinculado.'); d.close(); aoMudar(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } }))))); };
  busca.oninput = desenhar; desenhar();
  const d = dialogo(`Vincular material em "${no.titulo}"`, h('div', {}, busca, lista, saida));
}
async function importarEstrutura(escolas) {
  const modelo = await api('GET', '/api/academia/importacao/modelo');
  const texto = h('textarea', { rows: 10, 'aria-label': 'Estrutura em JSON', spellcheck: false }, JSON.stringify(modelo, null, 2)), arq = h('input', { type: 'file', accept: 'application/json,.json', 'aria-label': 'Arquivo JSON' }), saida = h('div');
  arq.onchange = async () => { if (arq.files[0]) texto.value = await arq.files[0].text(); };
  const enviar = async aplicar => {
    let dados; try { dados = JSON.parse(texto.value); } catch { trocar(saida, h('div', { class: 'aviso erro' }, 'JSON inválido.')); return; }
    try { const r = await api('POST', '/api/academia/importacao', { dados, aplicar });
      trocar(saida, h('div', { class: `aviso${r.valido ? ' ok' : ' erro'}` }, h('strong', {}, r.aplicado ? 'Importado em rascunho: ' : r.valido ? 'Prévia válida: ' : 'Corrija antes de importar: '),
        Object.entries(r.contagem).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ') || 'nada a importar', r.erros.length ? h('ul', {}, r.erros.map(e => h('li', {}, e))) : null));
      if (r.aplicado) toast('Estrutura importada como rascunho.');
    } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
  };
  dialogo('Importar estrutura e conteúdos', h('div', {}, h('p', { class: 'muted' }, `Formato "${modelo.formato}". Escolas: ${escolas.map(e => e.codigo).join(', ')}. Tudo entra como RASCUNHO (estrutura, materiais e questões); a aprovação continua humana.`),
    campo('Arquivo JSON (opcional)', arq), texto, saida),
    [h('button', { onclick: () => enviar(false) }, 'Validar (prévia)'), h('button', { class: 'primario', onclick: () => enviar(true) }, 'Importar em rascunho'),
     h('button', { onclick: () => { const b = new Blob([JSON.stringify(modelo, null, 2)], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(b), download: 'modelo_importacao_academia.json' }); document.body.append(a); a.click(); a.remove(); } }, 'Baixar modelo')]);
}
// ---------- Academia 1.3: atualização pedagógica "academia-mundial/2" ----------
// Plano (contagens, motivos e diferenças) → simulação sem gravar → aplicação pela administração, com o hash do plano aprovado,
// backup prévio e lote reversível. Conflitos exigem resolução explícita; itens bloqueados nunca são aplicados.
const ACAO_V2 = { INSERIR: ['Inserir', 'verde'], ATUALIZAR: ['Atualizar', 'azul'], IGNORAR: ['Sem mudança', 'neutro'], CONFLITO: ['Conflito', 'laranja'], BLOQUEAR: ['Bloqueado', 'vermelho'] };
const TIPO_V2 = { no: 'Estrutura', material: 'Material', questao: 'Questão', vinculo: 'Vínculo', matriz: 'Matriz', arquivar: 'Arquivamento' };
const baixarJson = (obj, nome) => { const b = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(b), download: nome }); document.body.append(a); a.click(); a.remove(); };
async function atualizacaoPedagogica() {
  const admin = EU.usuario.papel === 'admin';
  const arq = h('input', { type: 'file', accept: 'application/json,.json', 'aria-label': 'Pacote academia-mundial/2 (JSON)' }), saida = h('div', { 'aria-live': 'polite' }), lotesEl = h('div');
  let pacote = null, plano = null; const resolucoes = {};
  const filtro = h('select', { 'aria-label': 'Mostrar itens' }, opcoes([['mudancas', 'Somente o que muda ou precisa de decisão'], ['todos', 'Todos os itens'], ['CONFLITO', 'Conflitos'], ['BLOQUEAR', 'Bloqueados']]));
  const valorTxt = v => v == null ? '—' : typeof v === 'string' ? (v.length > 160 ? v.slice(0, 160) + '…' : v) : JSON.stringify(v).slice(0, 160);
  const desenharPlano = () => {
    if (!plano) return;
    if (!plano.valido) { trocar(saida, h('div', { class: 'aviso erro' }, h('strong', {}, 'Pacote inválido: nada foi analisado. '), h('ul', {}, (plano.erros || []).slice(0, 60).map(e => h('li', {}, e))))); return; }
    const f = filtro.value, itens = plano.itens.filter(i => f === 'todos' ? true : f === 'mudancas' ? i.acao !== 'IGNORAR' : i.acao === f);
    const resumo = tabela([{ titulo: 'Tipo', valor: ([t]) => TIPO_V2[t] || t }, ...Object.keys(ACAO_V2).map(a => ({ titulo: ACAO_V2[a][0], tipo: 'numero', valor: ([, c]) => String(c[a]) }))],
      Object.entries(plano.contagens).filter(([, c]) => Object.values(c).some(Boolean)));
    const itemEl = i => h('li', { class: 'v2-item' }, etiqueta(...ACAO_V2[i.acao]), ' ', h('strong', {}, `${TIPO_V2[i.tipo] || i.tipo}: `), h('code', {}, i.id),
      i.versao_atual != null ? detalhe(`Versão atual ${i.versao_atual}${i.versao_base != null ? ` • versão-base do pacote ${i.versao_base}` : ''}${i.status_atual ? ` • situação: ${i.status_atual}` : ''}${i.portao ? ` • portão: ${i.portao}${i.liberacao ? ' (liberado)' : ''}` : ''}`) : i.portao ? detalhe(`Portão: ${i.portao}${i.liberacao ? ' (liberado)' : ''}`) : null,
      i.motivos?.length ? h('ul', {}, i.motivos.map(m => h('li', {}, m))) : null,
      i.diff?.length ? h('details', {}, h('summary', {}, `${i.diff.length} campo(s) diferente(s)`), h('dl', { class: 'v2-diff' }, i.diff.flatMap(d => [h('dt', {}, d.campo), h('dd', {}, h('div', {}, 'Atual: ', valorTxt(d.atual)), h('div', {}, 'Pacote: ', valorTxt(d.proposto)))]))) : null,
      i.acao === 'BLOQUEAR' && i.hash_proposto && i.portao ? detalhe(`Hash do conteúdo (para registrar a liberação): ${i.hash_proposto}`) : null,
      i.acao === 'CONFLITO' ? h('label', { class: 'v2-resolucao' }, h('input', { type: 'checkbox', checked: resolucoes[`${i.tipo}:${i.id}`] === 'manter_atual', onchange: ev => { if (ev.target.checked) resolucoes[`${i.tipo}:${i.id}`] = 'manter_atual'; else delete resolucoes[`${i.tipo}:${i.id}`]; } }), ' Manter o atual (não aplicar este item)') : null);
    trocar(saida, h('div', { class: `aviso${plano.conflitosPendentes.length ? '' : ' ok'}` }, h('strong', {}, `Plano: ${plano.total.INSERIR} a inserir, ${plano.total.ATUALIZAR} a atualizar, ${plano.total.IGNORAR} sem mudança, ${plano.total.CONFLITO} conflito(s), ${plano.total.BLOQUEAR} bloqueado(s).`),
        detalhe(`Hash do plano: ${plano.hash_plano}`), plano.jaAplicado ? detalhe(`Este pacote já foi aplicado antes (${plano.jaAplicado.length} vez(es)). Reaplicar só grava o que estiver diferente.`) : null,
        plano.conflitosPendentes.length ? detalhe('Conflitos precisam de decisão explícita: marque "Manter o atual" ou corrija o pacote. Depois, gere o plano de novo.') : null,
        (plano.avisos || []).map(a => h('div', { class: 'aviso' }, a)),
        // Academia 2.3: transferência homologação → produção (pacote de outra base). Decisão humana explícita, registrada no lote.
        (plano.avisos || []).some(a => /outra base/.test(a)) ? h('label', { class: 'v2-resolucao' }, h('input', { type: 'checkbox', checked: resolucoes['*:versao'] === 'usar_pacote',
          onchange: ev => { if (ev.target.checked) resolucoes['*:versao'] = 'usar_pacote'; else delete resolucoes['*:versao']; gerarPlano(); } }),
          ' Transferência entre bases: adotar o conteúdo do pacote nos conflitos que são só de versão (itens aprovados ou arquivados continuam em conflito; portões continuam valendo)') : null),
      resumo, campo('Mostrar', filtro), itens.length ? h('ul', { class: 'lista-simples v2-itens' }, itens.slice(0, 300).map(itemEl)) : h('p', { class: 'muted' }, 'Nenhum item neste filtro.'),
      itens.length > 300 ? h('p', { class: 'muted' }, `Mostrando 300 de ${itens.length}. Baixe o plano para ver todos.`) : null);
  };
  filtro.onchange = desenharPlano;
  const ler = async () => { if (!arq.files[0]) { trocar(saida, h('div', { class: 'aviso erro' }, 'Escolha o arquivo do pacote.')); return false; } try { pacote = JSON.parse(await arq.files[0].text()); return true; } catch { trocar(saida, h('div', { class: 'aviso erro' }, 'O arquivo não é um JSON válido.')); return false; } };
  const gerarPlano = async () => { if (!pacote && !(await ler())) return; try { plano = await api('POST', '/api/academia/v2/plano', { pacote, resolucoes }); desenharPlano(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } };
  arq.onchange = async () => { pacote = null; plano = null; Object.keys(resolucoes).forEach(k => delete resolucoes[k]); if (await ler()) gerarPlano(); };
  const simular = async () => { if (!pacote) return gerarPlano(); try { const r = await api('POST', '/api/academia/v2/simular', { pacote, resolucoes }); plano = r; desenharPlano();
    saida.prepend(h('div', { class: `aviso${r.simulado && r.inalterado ? ' ok' : ' erro'}` }, r.simulado ? `Simulação concluída: ${r.aplicariam} item(ns) seriam gravados; a base ${r.inalterado ? 'permaneceu inalterada' : 'MUDOU (avise a equipe técnica)'}.` : `Simulação não executada: ${r.falha || 'pacote inválido'}.`)); } catch (e) { toast(erroTexto(e)); } };
  const aplicar = async () => {
    if (!plano?.valido) return gerarPlano();
    if (plano.conflitosPendentes.length) { toast('Resolva os conflitos antes de aplicar.'); return; }
    if (!plano.aplicaveis) { toast('Nada a aplicar: a base já corresponde ao pacote.'); return; }
    const aceitar = h('input', { type: 'checkbox', id: 'v2-aceitar' });
    const d = dialogo('Aplicar atualização pedagógica', h('div', {}, h('p', {}, `Serão gravados ${plano.total.INSERIR} item(ns) novo(s) e ${plano.total.ATUALIZAR} atualização(ões), sempre em rascunho ou revisão — nada é aprovado. Um backup cifrado é criado antes; o lote pode ser revertido.`),
      plano.bloqueados ? h('label', {}, aceitar, ` Entendo que ${plano.bloqueados} item(ns) bloqueado(s) NÃO serão aplicados.`) : null, detalhe(`Hash do plano aprovado: ${plano.hash_plano}`)),
      [h('button', { class: 'primario', onclick: async () => { try { const r = await api('POST', '/api/academia/v2/aplicar', { pacote, resolucoes, hash_plano: plano.hash_plano, aceitar_bloqueios: aceitar.checked, confirmar: true });
        d.close(); toast(r.aplicado ? `Lote aplicado: ${r.itensAplicados} item(ns). Backup: ${r.backup}` : r.mensagem); plano = null; await gerarPlano(); carregarLotes(); } catch (e) { toast(erroTexto(e)); } } }, 'Aplicar plano aprovado')]);
  };
  const carregarLotes = async () => {
    let l; try { l = await api('GET', '/api/academia/v2/lotes'); } catch (e) { trocar(lotesEl, h('div', { class: 'aviso erro' }, erroTexto(e))); return; }
    trocar(lotesEl, h('h3', {}, 'Lotes aplicados'), l.length ? tabela([{ titulo: 'Quando', valor: x => brHora(x.criado_em) }, { titulo: 'Tipo', valor: x => x.tipo === 'reversao' ? 'Reversão' : 'Aplicação' },
      { titulo: 'Pacote', valor: x => x.pacote_id || '—' }, { titulo: 'Itens', tipo: 'numero', valor: x => String(x.itens) }, { titulo: 'Por', valor: x => x.usuario_nome || '—' },
      { titulo: 'Situação', valor: x => x.revertido_em ? etiqueta('Revertido', 'neutro') : x.tipo === 'aplicacao' && admin ? botaoAcao('Reverter', () => reverterLote(x)) : '—' }], l) : h('p', { class: 'muted' }, 'Nenhum lote aplicado.'));
  };
  const reverterLote = x => { const d = dialogo('Reverter lote', h('p', {}, 'A reversão é compensatória: itens inseridos pelo lote são ARQUIVADOS e itens atualizados recebem uma nova versão com o conteúdo anterior. Nada é apagado; históricos, provas e progresso ficam intactos. Um backup é criado antes. Itens editados depois do lote impedem a reversão automática.'),
    [h('button', { class: 'perigo', onclick: async () => { try { const r = await api('POST', `/api/academia/v2/lotes/${x.id}/reverter`, { confirmar: true }); d.close(); toast(`Lote revertido: ${r.itens} item(ns).`); carregarLotes(); } catch (e) { toast(erroTexto(e)); } } }, 'Reverter lote')]); };
  const modelo = await api('GET', '/api/academia/v2/modelo');
  dialogo('Atualização pedagógica (academia-mundial/2)', h('div', {},
    h('p', { class: 'muted' }, 'Envie um pacote no formato "academia-mundial/2". O plano mostra o que seria inserido, atualizado, ignorado, em conflito ou bloqueado, sem gravar nada. Só a administração aplica, com backup prévio e lote reversível. A importação nunca aprova conteúdo.'),
    campo('Pacote (JSON)', arq), saida, lotesEl),
    [h('button', { onclick: gerarPlano }, 'Gerar plano'), h('button', { onclick: simular }, 'Simular (sem gravar)'), h('button', { onclick: () => plano && baixarJson(plano, 'plano_academia_v2.json') }, 'Baixar plano'),
      admin ? h('button', { class: 'primario', onclick: aplicar }, 'Aplicar…') : null,
      admin ? h('button', { onclick: async () => { if (!pacote && !(await ler())) return; liberarEmLote(pacote, () => { plano = null; gerarPlano(); }); } }, 'Liberar em lote (editorial)…') : null,
      h('button', { onclick: () => termosDialogo() }, 'Termos institucionais'),
      admin ? h('button', { onclick: async () => { try { baixarJson(await api('GET', '/api/academia/v2/exportar'), `academia_mundial_v2_RESTRITA_${new Date().toISOString().slice(0, 10)}.json`); } catch (e) { toast(erroTexto(e)); } }, title: 'Com gabaritos: uso exclusivo da administração' }, 'Exportar completa (restrita)') : null,
      admin ? h('button', { onclick: async () => { try { baixarJson(await api('GET', '/api/academia/v2/exportar?somente_aprovados=1'), `academia_mundial_v2_APROVADOS_RESTRITA_${new Date().toISOString().slice(0, 10)}.json`); } catch (e) { toast(erroTexto(e)); } }, title: 'Somente itens aprovados, com gabaritos: pacote de transferência para a produção (restrito)' }, 'Exportar aprovados (para produção)') : null,
      admin ? h('button', { onclick: async () => { try { baixarJson(await api('GET', '/api/academia/v2/exportar?compartilhavel=1'), `academia_mundial_v2_sem_gabaritos_${new Date().toISOString().slice(0, 10)}.json`); } catch (e) { toast(erroTexto(e)); } }, title: 'Para revisores: sem gabaritos; não pode ser reimportada' }, 'Exportar sem gabaritos') : null,
      h('button', { onclick: () => baixarJson(modelo, 'exemplo_academia_v2.json') }, 'Baixar exemplo')].filter(Boolean));
  carregarLotes();
}
// ---------- RR4: liberação administrativa em lote (somente portão editorial; somente para importação) ----------
async function liberarEmLote(pacote, aoConcluir) {
  const escolas = await api('GET', '/api/academia/escolas');
  const escola = h('select', { 'aria-label': 'Escola' }, opcoes(escolas.map(e => [e.codigo, e.nome]), '', 'Escolha a escola'));
  const curso = h('input', { 'aria-label': 'Curso (chave, opcional)', placeholder: 'chave do curso (opcional)' });
  const tipo = h('select', { 'aria-label': 'Tipo de item' }, opcoes([['no', 'Itens da estrutura'], ['material', 'Materiais'], ['questao', 'Questões']], '', 'Todos os tipos'));
  const lista = h('div'), saida = h('div', { 'aria-live': 'polite' }), just = h('textarea', { rows: 3, 'aria-label': 'Justificativa' }), conf = h('input', { type: 'checkbox', id: 'lote-conf' });
  let prev = null; const marcados = new Set();
  const filtros = () => ({ escola: escola.value, curso: curso.value.trim() || null, tipo: tipo.value || null, portao: 'editorial' });
  const desenhar = () => {
    if (!prev) return;
    const f = prev.fora;
    trocar(lista, h('p', { class: 'detalhe' }, `${prev.candidatos.length} item(ns) elegível(is). Fora do lote: ${f.portao_nao_editorial} com portão jurídico, institucional ou de especialista (liberação individual), ${f.outra_escola_ou_curso} de outra escola ou curso, ${f.outro_tipo} de outro tipo, ${f.ja_liberado} já liberado(s).`),
      prev.candidatos.length ? h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: () => { prev.candidatos.slice(0, prev.limite).forEach(c => marcados.add(`${c.tipo}:${c.id}`)); desenhar(); } }, `Marcar os listados (até ${prev.limite})`),
        h('button', { type: 'button', onclick: () => { marcados.clear(); desenhar(); } }, 'Desmarcar todos')) : null,
      h('ul', { class: 'lista-simples v2-itens' }, prev.candidatos.map(c => { const k = `${c.tipo}:${c.id}`;
        return h('li', { class: 'v2-item' }, h('label', { class: 'v2-resolucao' }, h('input', { type: 'checkbox', checked: marcados.has(k), onchange: ev => { if (ev.target.checked) marcados.add(k); else marcados.delete(k); } }),
          ' ', h('strong', {}, `${TIPO_V2[c.tipo] || c.tipo}: `), h('code', {}, c.id)), c.titulo ? detalhe(c.titulo) : null, c.depende_de_bloqueado ? detalhe('Depende de item superior bloqueado: só será aplicado quando ele também puder.') : null, detalhe(`Hash: ${c.hash}`)); })));
  };
  const previa = async () => { marcados.clear(); try { prev = await api('POST', '/api/academia/v2/liberacoes/lote/previa', { pacote, filtros: filtros() }); trocar(saida); desenhar(); } catch (e) { prev = null; trocar(lista); trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } };
  const d = dialogo('Liberação em lote — portão editorial', h('div', {},
    h('div', { class: 'aviso' }, 'Somente para IMPORTAÇÃO: os itens continuam em rascunho. Aprovação pedagógica e publicação são atos separados. Portões jurídico, institucional e de especialista nunca entram em lote. Cada item fica liberado só para o conteúdo exato (hash): se mudar, a liberação deixa de valer.'),
    h('div', { class: 'grade-form' }, campo('Escola', escola), campo('Curso (chave, opcional)', curso), campo('Tipo', tipo)),
    h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: previa }, 'Pré-visualizar')), lista,
    campo('Justificativa (quem revisou, com base em quê e o alcance)', just), h('label', {}, conf, ' Confirmo que revisei os itens selecionados e que esta liberação vale somente para a importação.'), saida),
    [h('button', { class: 'primario', onclick: async () => {
      if (!prev) return toast('Gere a pré-visualização.');
      if (!marcados.size) return toast('Selecione os itens explicitamente.');
      if (!conf.checked) return toast('Confirme a liberação.');
      const itens = prev.candidatos.filter(c => marcados.has(`${c.tipo}:${c.id}`)).map(c => ({ tipo: c.tipo, id: c.id, hash: c.hash }));
      try { const r = await api('POST', '/api/academia/v2/liberacoes/lote', { pacote, filtros: filtros(), itens, justificativa: just.value, confirmar: true }); toast(`Liberação registrada: ${r.quantidade} item(ns).`); d.close(); aoConcluir?.(); }
      catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); }
    } }, 'Liberar selecionados')]);
}
// ---------- RR7: termos sob validação institucional (lista-base preservada + adicionais por categoria) ----------
async function termosDialogo() {
  const admin = EU.usuario.papel === 'admin';
  const cfg = await api('GET', '/api/academia/v2/termos');
  const linhas = cfg.adicionais.map(t => ({ ...t }));
  const cont = h('div'), saida = h('div', { 'aria-live': 'polite' }), teste = h('textarea', { rows: 3, 'aria-label': 'Texto para testar' }), res = h('div', { 'aria-live': 'polite' });
  const novo = h('input', { 'aria-label': 'Novo termo', maxLength: 80, placeholder: 'expressão (ex.: nossa trajetória)' }), cat = h('select', { 'aria-label': 'Categoria' }, opcoes(Object.entries(cfg.categorias), 'historia'));
  const desenhar = () => trocar(cont, tabela([{ titulo: 'Termo', valor: t => t.termo }, { titulo: 'Categoria', valor: t => cfg.categorias[t.categoria] || t.categoria },
    { titulo: 'Ativo', valor: t => admin ? h('input', { type: 'checkbox', checked: t.ativo, 'aria-label': `Ativo: ${t.termo}`, onchange: ev => { t.ativo = ev.target.checked; } }) : (t.ativo ? 'Sim' : 'Não') }], linhas));
  desenhar();
  dialogo('Termos sob validação institucional', h('div', {},
    h('p', { class: 'muted' }, 'Conteúdo novo ou alterado que mencione estes termos recebe o portão "institucional" e fica bloqueado até liberação individual. A comparação é por palavras inteiras, sem acento e sem diferenciar maiúsculas. Nenhuma divergência histórica é resolvida automaticamente.'),
    h('p', {}, h('strong', {}, 'Lista-base (preservada): '), cfg.base.join(', ')),
    h('h3', {}, 'Termos adicionais'), cont,
    admin ? h('div', { class: 'linha-acoes' }, novo, cat, h('button', { type: 'button', onclick: () => { if (novo.value.trim()) { linhas.push({ termo: novo.value.trim(), categoria: cat.value, ativo: true }); novo.value = ''; desenhar(); } } }, 'Incluir'),
      h('button', { type: 'button', class: 'primario', onclick: async () => { try { await api('POST', '/api/academia/v2/termos/adicionais', { adicionais: linhas }); trocar(saida, h('div', { class: 'aviso ok' }, 'Termos salvos.')); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Salvar termos')) : null,
    saida, h('h3', {}, 'Testar um texto'), teste,
    h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: async () => { try { const r = await api('POST', '/api/academia/v2/termos/testar', { texto: teste.value }); trocar(res, h('div', { class: `aviso${r.encontrados.length ? '' : ' ok'}` }, r.encontrados.length ? `Seria bloqueado (institucional): ${r.encontrados.join(', ')}` : 'Nenhum termo institucional encontrado.')); } catch (e) { trocar(res, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Testar')), res));
}
async function verComoFuncionario() {
  const funcs = await api('GET', '/api/funcionarios');
  const sel = h('select', { 'aria-label': 'Funcionário' }, opcoes(funcs.map(f => [f.id, f.nome]))), alvo = h('div');
  const carregar = async () => { try { const e = await api('GET', `/api/academia/experiencia/${sel.value}`); trocar(alvo, ...experienciaView(e, { previa: true })); } catch (err) { trocar(alvo, h('div', { class: 'aviso erro' }, erroTexto(err))); } };
  sel.onchange = carregar;
  dialogo('Ver como funcionário (somente leitura)', h('div', {}, campo('Funcionário', sel), alvo));
  carregar();
}

// ---------- Matriz pedagógica (BETA 0.8, §12) ----------
// Regras com vigência e justificativa: escola, trilha ou curso × função, loja, função + loja ou pessoa.
// Precedência: pessoa > função + loja > função > loja > todos; no mesmo alvo, curso > trilha > escola. Nunca apagadas: só encerradas.
const APLIC_MATRIZ = { obrigatorio: ['Obrigatório', 'laranja'], recomendado: ['Recomendado', 'azul'], opcional: ['Opcional', 'neutro'], nao_aplicavel: ['Não aplicável', 'neutro'] };
TELAS.academia_matriz = async function () {
  const admin = EU.usuario.papel === 'admin';
  const [m, escolas] = await Promise.all([api('GET', '/api/academia/matriz'), api('GET', '/api/academia/escolas')]);
  const alvo = r => r.funcionario ? `Pessoa: ${r.funcionario}` : [r.funcao ? `Função: ${r.funcao}` : null, r.loja ? `Loja: ${r.loja}` : null].filter(Boolean).join(' + ') || 'Todos';
  const objeto = r => r.escola ? `Escola: ${r.escola}` : `${r.no_nivel === 'curso' ? 'Curso' : 'Trilha'}: ${r.no_titulo}`;
  const vigentes = m.regras.filter(r => !r.vigencia_fim), encerradas = m.regras.filter(r => r.vigencia_fim);
  const colunas = [
    { titulo: 'Regra', valor: r => h('div', {}, h('strong', {}, objeto(r)), detalhe(alvo(r))) },
    { titulo: 'Aplicação', tipo: 'status', valor: r => h('div', { class: 'resumo' }, etiqueta(...APLIC_MATRIZ[r.aplicacao]), r.preliminar ? etiqueta('Preliminar', 'neutro') : null) },
    { titulo: 'Vigência', tipo: 'periodo', valor: r => `${br(r.vigencia_inicio)} a ${r.vigencia_fim ? br(r.vigencia_fim) : 'indeterminado'}` },
    { titulo: 'Justificativa', valor: r => r.justificativa },
    ...(admin ? [{ titulo: 'Ação', valor: r => r.vigencia_fim ? '' : botaoAcao('Encerrar', () => encerrarRegra(r)) }] : []),
  ];
  return [tituloVisao('Matriz pedagógica'),
    h('p', { class: 'muted' }, 'Define o que é obrigatório, recomendado, opcional ou não aplicável para cada função, loja ou pessoa. A regra mais específica prevalece: pessoa, depois função + loja, depois função, depois loja, depois todos; no mesmo alvo, curso vale mais que trilha, e trilha mais que escola. Opcional e não aplicável nunca penalizam. Regras não são apagadas: encerre a vigência e crie outra.'),
    h('div', { class: 'aviso' }, 'As regras marcadas como preliminares foram criadas como ponto de partida e dependem de validação pedagógica. Um segmento que a loja não tem (como decoração na Loja 1) nunca é obrigatório.'),
    h('div', { class: 'linha-acoes' }, admin ? h('button', { type: 'button', class: 'primario', onclick: () => novaRegra(escolas) }, 'Nova regra') : null,
      h('button', { type: 'button', onclick: () => verComoFuncionario() }, 'Prévia por funcionário'), h('a', { class: 'botao', href: '#academia_estrutura' }, 'Estrutura da Academia')),
    !admin ? h('p', { class: 'detalhe' }, 'Somente a administração cria ou encerra regras.') : null,
    h('section', { class: 'cartao' }, h('h2', {}, `Regras vigentes ou futuras (${vigentes.length})`), vigentes.length ? tabela(colunas, vigentes) : h('p', { class: 'muted' }, 'Nenhuma regra: vale a configuração de cada curso.')),
    encerradas.length ? h('details', { class: 'cartao' }, h('summary', {}, `Regras encerradas (${encerradas.length})`), tabela(colunas, encerradas)) : null];
};
async function novaRegra(escolas) {
  const funcs = await api('GET', '/api/funcionarios');
  const sEscola = h('select', { 'aria-label': 'Escola' }, opcoes(escolas.map(e => [e.id, e.nome])));
  const sObjeto = h('select', { 'aria-label': 'Abrangência' });
  const desenharObjeto = async () => {
    const a = await api('GET', `/api/academia/escolas/${sEscola.value}/arvore`), itens = [['', 'A escola inteira']];
    const ir = (nos, nv) => nos.forEach(n => { if (['trilha', 'curso'].includes(n.nivel)) itens.push([n.id, `${'— '.repeat(nv)}${n.nivel === 'curso' ? 'Curso' : 'Trilha'}: ${n.titulo}`]); ir(n.filhos || [], nv + 1); });
    ir(a.nos, 0); trocar(sObjeto, ...opcoes(itens, ''));
  };
  sEscola.onchange = desenharObjeto; await desenharObjeto();
  const sFuncao = h('select', { 'aria-label': 'Função' }, opcoes([['', 'Todas as funções'], ...ESTRUTURA.funcoes.map(f => [f.id, f.nome])], ''));
  const sLoja = h('select', { 'aria-label': 'Loja' }, opcoes([['', 'Todas as lojas'], ...LOJAS().map(l => [l.id, l.nome])], ''));
  const sPessoa = h('select', { 'aria-label': 'Pessoa' }, opcoes([['', 'Ninguém em particular'], ...funcs.map(f => [f.id, f.nome])], ''));
  const sAplic = h('select', { 'aria-label': 'Aplicação' }, opcoes(Object.entries(APLIC_MATRIZ).map(([k, v]) => [k, v[0]]), 'recomendado'));
  const inicio = h('input', { type: 'date', value: PM.hojeLocal(), 'aria-label': 'Início da vigência' });
  const just = h('textarea', { rows: 3, maxLength: 500, 'aria-label': 'Justificativa', placeholder: 'Por que esta regra existe (mínimo de 10 caracteres)' }), saida = h('div');
  const d = dialogo('Nova regra da matriz pedagógica', h('div', {}, h('div', { class: 'grade-form' }, campo('Escola', sEscola), campo('Abrangência', sObjeto), campo('Função', sFuncao), campo('Loja', sLoja),
    campo('Pessoa (regra individual)', sPessoa), campo('Aplicação', sAplic), campo('Início da vigência', inicio)), campo('Justificativa', just),
    h('p', { class: 'detalhe' }, 'Regra individual vale só para a pessoa: não combine com função ou loja. A regra não poderá ser editada nem apagada, apenas encerrada.'), saida),
    [h('button', { class: 'primario', onclick: async () => {
      const corpo = { aplicacao: sAplic.value, vigencia_inicio: inicio.value, justificativa: just.value, funcao_id: sFuncao.value || null, estabelecimento_id: sLoja.value || null, funcionario_id: sPessoa.value || null };
      if (sObjeto.value) corpo.no_id = sObjeto.value; else corpo.escola_id = sEscola.value;
      try { await api('POST', '/api/academia/matriz', corpo); d.close(); toast('Regra criada.'); recarregar(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Criar regra')]);
}
function encerrarRegra(r) {
  const fim = h('input', { type: 'date', value: PM.hojeLocal(), 'aria-label': 'Último dia de vigência' }), saida = h('div');
  const d = dialogo('Encerrar vigência', h('div', {}, h('p', {}, `${r.escola ? 'Escola ' + r.escola : r.no_titulo} — ${APLIC_MATRIZ[r.aplicacao][0]}`), campo('Último dia de vigência', fim),
    h('p', { class: 'detalhe' }, 'O encerramento é definitivo e fica registrado na auditoria.'), saida),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', `/api/academia/matriz/${r.id}/encerrar`, { fim: fim.value }); d.close(); toast('Vigência encerrada.'); recarregar(); } catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Encerrar')]);
}

// ---------- Minha Academia (funcionário) ----------
TELAS.aprender = async function () {
  const [e, ev] = await Promise.all([api('GET', '/api/meu/academia'), api('GET', '/api/evolution/meu').catch(() => null)]);
  const esp = await api('GET', '/api/meu/espelho').catch(() => null);
  const rev = typeof cartaoRevisoes === 'function' ? await cartaoRevisoes() : null;
  const foco = typeof window.cartaoPlanoFoco === 'function' ? await window.cartaoPlanoFoco() : null;
  return [h('h1', {}, 'Minha Academia'), h('p', { class: 'lema-discreto' }, 'MISSÃO MUNDIAL — “Juntos Somos Mais Fortes, Unidos Somos Invencíveis”'), comoUsarAcademia(), foco, cartaoEspelho(esp), ...experienciaView(e, { ev }), rev];
};
// Academia 2.3 — orientação de primeiro acesso (recolhível; descreve só o que a plataforma faz).
function comoUsarAcademia() {
  return h('details', { class: 'cartao como-usar' }, h('summary', {}, h('strong', {}, 'Como usar a Minha Academia')),
    h('ol', { class: 'lista-simples' },
      h('li', {}, 'Os cursos que aparecem aqui foram definidos para a sua função. "Obrigatório", "Recomendado" e "Opcional" indicam a prioridade.'),
      h('li', {}, 'Clique em "Começar" ou "Continuar" para abrir o curso e estudar as aulas. Você pode parar e voltar depois: o cartão "Próxima aula" leva você de volta.'),
      h('li', {}, 'Ao terminar uma aula, registre o estudo. Nada é concluído sozinho: o progresso é o que você registra.'),
      h('li', {}, 'As provas usam só questões aprovadas pela administração. A data da próxima avaliação aparece em "Meu desenvolvimento".'),
      h('li', {}, 'A certificação depende dos requisitos de cada curso, que podem incluir prova e prática observada pela gerência. Ela nunca é emitida automaticamente.'),
      h('li', {}, 'Achou um erro ou tem uma sugestão sobre o conteúdo? Avise a sua gerência, que registra a proposta de melhoria.')));
};
const MOD_NOME = { atendimento: 'Atendimento', cultura: 'Cultura', etica: 'Ética', vendas: 'Vendas', tecnico: 'Técnico', erp: 'ERP e processos', posvenda: 'Pós-venda', lideranca: 'Liderança' };
const APLIC = { obrigatorio: ['Obrigatório para você', 'laranja'], recomendado: ['Recomendado para você', 'azul'], opcional: ['Opcional', 'neutro'] };
const SIT_CURSO = { nao_iniciado: 'Não iniciado', em_andamento: 'Em andamento', estudo_concluido: 'Estudo concluído' };
function experienciaView(e, { previa = false, ev = null } = {}) {
  const andamento = e.cursos.filter(c => c.situacao === 'em_andamento'), disponiveis = e.cursos.filter(c => c.situacao !== 'em_andamento');
  const medalhas = ev ? ev.medalhas.filter(m => m.conquistada) : null;
  const cardCurso = c => h('article', { class: 'curso-card' }, h('div', { class: 'detalhe' }, `${c.escola}${c.trilha ? ' • ' + c.trilha.titulo : ''}`), h('h3', {}, c.titulo),
    h('div', { class: 'resumo' }, etiqueta(...APLIC[c.aplicacao]), c.regraMatriz?.preliminar ? etiqueta('Regra preliminar', 'neutro') : null, etiqueta(SIT_CURSO[c.situacao], c.situacao === 'estudo_concluido' ? 'verde' : c.situacao === 'em_andamento' ? 'azul' : 'neutro')),
    barraProgresso(c.progresso, 'var(--ouro-escuro)'), h('div', { class: 'detalhe' }, `${c.aulasConcluidas} de ${c.totalAulas} aula(s) estudada(s)${c.carga_min ? ` • ${c.carga_min} min` : ''}`),
    c.prerequisitos.length ? h('div', { class: 'detalhe' }, `Antes, estude: ${c.prerequisitos.map(p => p.titulo).join(', ')}`) : null,
    h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'primario', onclick: () => abrirCurso(c, previa) }, c.situacao === 'nao_iniciado' ? 'Começar' : 'Continuar')));
  return [
    h('section', { class: 'cartao trajetoria' }, h('h2', {}, 'Meu desenvolvimento'),
      h('div', { class: 'grade-atalhos' },
        h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Minhas escolas'), h('strong', { class: 'kpi' }, e.escolas.length)),
        h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Cursos em andamento'), h('strong', { class: 'kpi' }, andamento.length)),
        h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Certificações'), h('strong', { class: 'kpi' }, e.certificados.filter(c => c.status === 'emitido').length)),
        medalhas ? h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Medalhas'), h('strong', { class: 'kpi' }, medalhas.length)) : null,
        h('div', { class: 'kpi-atalho estatico' }, h('span', { class: 'kpi-rotulo' }, 'Próxima avaliação'), h('strong', {}, e.proximasAvaliacoes[0] ? (MOD_NOME[e.proximasAvaliacoes[0].modulo] || e.proximasAvaliacoes[0].modulo) : 'Nenhuma'), e.proximasAvaliacoes[0]?.disponivelEm ? detalhe(br(e.proximasAvaliacoes[0].disponivelEm)) : null)),
      h('p', { class: 'detalhe' }, e.observacao)),
    e.proximaAula ? h('section', { class: 'cartao proxima-aula' }, h('h2', {}, 'Próxima aula'), h('p', {}, h('strong', {}, e.proximaAula.aula.titulo), ` — ${e.proximaAula.curso}`),
      h('button', { type: 'button', class: 'primario', onclick: () => abrirCurso(e.cursos.find(c => c.id === e.proximaAula.curso_id), previa) }, 'Estudar agora')) : null,
    h('section', { class: 'cartao' }, h('h2', {}, 'Minhas escolas e trilhas'),
      e.escolas.length ? h('ul', { class: 'lista-simples' }, e.escolas.map(s => h('li', {}, h('strong', {}, s.nome), ` — ${s.cursos} curso(s)${s.obrigatorios ? `, ${s.obrigatorios} obrigatório(s) para sua função` : ''}`))) : h('p', { class: 'muted' }, 'Ainda não há cursos aprovados para a sua função. Novos cursos aparecerão aqui quando forem aprovados.'),
      e.trilhas.length ? h('ul', { class: 'trilhas' }, e.trilhas.map(t => h('li', {}, h('div', { class: 'trilha-topo' }, h('strong', {}, t.titulo), h('span', { class: 'nowrap' }, `${t.concluidos} de ${t.cursos} curso(s)`)), barraProgresso(t.cursos ? Math.round(100 * t.concluidos / t.cursos) : 0, 'var(--ouro-escuro)'), detalhe(t.escola)))) : null),
    andamento.length ? h('section', { class: 'cartao' }, h('h2', {}, 'Cursos em andamento'), h('div', { class: 'aprender-cursos' }, andamento.map(cardCurso))) : null,
    h('section', { class: 'cartao' }, h('h2', {}, 'Cursos disponíveis'), disponiveis.length ? h('div', { class: 'aprender-cursos' }, disponiveis.map(cardCurso)) : h('p', { class: 'muted' }, 'Nenhum outro curso disponível no momento.'),
      h('p', { class: 'detalhe' }, 'Cursos opcionais são convites, não obrigações. Cursos que não se aplicam à sua função não aparecem.')),
    h('section', { class: 'cartao' }, h('h2', {}, 'Exercícios'), e.exercicios.length ? h('ul', { class: 'lista-simples' }, e.exercicios.map(x => h('li', {}, h('strong', {}, x.titulo), ` — ${x.curso} › ${x.aula}`, x.concluida ? [' ', etiqueta('Feito', 'verde')] : null))) : h('p', { class: 'muted' }, 'Nenhum exercício disponível.')),
    h('section', { class: 'cartao' }, h('h2', {}, 'Certificações'), e.certificados.length ? tabela([{ titulo: 'Número', tipo: 'codigo', valor: c => c.numero }, { titulo: 'Certificação', valor: c => c.titulo }, { titulo: 'Situação', valor: c => c.status }], e.certificados) : h('p', { class: 'muted' }, 'Nenhuma certificação ainda.')),
    ev ? h('section', { class: 'cartao' }, h('h2', {}, 'Medalhas e conquistas'), medalhas.length ? h('ul', { class: 'lista-simples' }, medalhas.map(m => h('li', {}, h('strong', {}, m.nome)))) : h('p', { class: 'muted' }, 'Suas medalhas aparecerão aqui.'),
      h('p', { class: 'detalhe' }, 'Medalhas e níveis do Mundial Evolution. Veja a trajetória completa no '), h('a', { href: '#meu' }, 'Passaporte Profissional')) : null];
}
// Atalho para o Meu Espelho Profissional (autoavaliação antes da jornada; resultados individuais protegidos).
function cartaoEspelho(esp) {
  if (!esp || !esp.situacao?.ativo) return null;
  const s = esp.situacao, pend = !s.inicial ? 'Faça a sua autoavaliação inicial antes de começar a jornada.' : s.podeResponder && s.reauto?.pendente ? 'Há uma reautoavaliação aguardando você antes da próxima reavaliação.' : null;
  return h('section', { class: `cartao ${pend ? 'destaque-reauto' : ''}` }, h('h2', {}, 'Meu Espelho Profissional'),
    pend ? h('p', {}, pend) : h('p', {}, `Competência demonstrada: ${esp.icpMedio == null ? '—' : String(esp.icpMedio).replace('.', ',')} • Alinhamento (IAP): ${esp.iap?.valor == null ? '—' : String(esp.iap.valor).replace('.', ',')}${esp.iap && !esp.iap.conclusivo ? ' (preliminar)' : ''}`),
    h('a', { class: 'botao primario', href: '#espelho' }, pend ? 'Responder agora' : 'Abrir meu espelho'));
}
function abrirCurso(c, previa) {
  const marcar = async (id, status) => { if (previa) { toast('Pré-visualização: o progresso não é registrado.'); return; } try { await api('POST', '/api/meu/academia/progresso', { no_id: id, status }); toast(status === 'concluida' ? 'Estudo registrado. Continue assim!' : 'Bom estudo!'); d.close(); recarregar(); } catch (e) { toast(erroTexto(e)); } };
  const verMaterial = async m => { if (previa) { toast('Pré-visualização: abra o material pela Academia Mundial.'); return; }
    try { const x = await api('GET', `/api/meu/conteudos/${m.id}`);
      if (x.estrutura && typeof renderAulaMundial === 'function') { dialogo(x.titulo, renderAulaMundial(x)); return; }
      dialogo(x.titulo, h('div', {}, x.objetivos ? h('p', {}, h('strong', {}, 'Objetivos: '), x.objetivos) : null, x.corpo ? h('pre', { class: 'corpo' }, x.corpo) : null,
        x.url ? h('p', {}, h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir link externo')) : null,
        x.arquivo ? (x.arquivo.mime.startsWith('image/') ? h('img', { src: `/api/academia/arquivos/${x.arquivo.id}`, alt: x.titulo, style: 'max-width:100%' }) : h('p', {}, h('a', { href: `/api/academia/arquivos/${x.arquivo.id}`, target: '_blank', rel: 'noopener' }, `Abrir ${x.arquivo.nome}`))) : null,
        x.referencias ? h('p', { class: 'detalhe' }, `Referências: ${x.referencias}`) : null)); } catch (e) { toast(erroTexto(e)); } };
  const d = dialogo(c.titulo, h('div', {}, c.objetivos ? h('p', {}, h('strong', {}, 'Objetivos: '), c.objetivos) : null, c.criterios ? h('p', { class: 'detalhe' }, `Critérios de aprovação: ${c.criterios}`) : null,
    h('ol', { class: 'aula-lista' }, c.aulas.map(a => h('li', { class: a.concluida ? 'feita' : '' }, h('span', { class: 'aula-titulo' }, h('strong', {}, a.titulo), a.carga_min ? detalhe(`${a.carga_min} min`) : null),
      a.materiais.map(m => botaoAcao(`Abrir: ${m.titulo}`, () => verMaterial(m))),
      a.concluida ? [etiqueta('Estudada', 'verde'), !previa && typeof programarRevisoes === 'function' ? botaoAcao('Programar revisões', () => programarRevisoes(a)) : null] : botaoAcao('Marcar como estudada', () => marcar(a.id, 'concluida')),
      a.atividades.length ? h('div', { class: 'detalhe', style: 'flex-basis:100%' }, `Atividades: ${a.atividades.map(x => x.titulo + (x.concluida ? ' (feita)' : '')).join('; ')}`) : null))),
    c.avaliacoes.length ? h('p', { class: 'detalhe' }, `Avaliações do curso: ${c.avaliacoes.map(v => v.titulo).join('; ')} — aplicadas e corrigidas pela equipe (não automáticas).`) : null,
    c.certificacao ? h('p', { class: 'detalhe' }, `Certificação: ${c.certificacao.titulo}. Emitida somente pela administração após aprovação.`) : null,
    h('p', { class: 'detalhe' }, 'Marcar como estudada registra o seu estudo; não conclui treinamentos nem altera seu nível de competência.'),
    !previa && typeof minhaSituacaoCurso === 'function' ? h('div', { class: 'linha-acoes' }, botaoAcao('Minha situação e matrícula', () => minhaSituacaoCurso(c))) : null,
    !previa && typeof dialogoReflexao === 'function' ? h('div', { class: 'linha-acoes' }, botaoAcao('Reflexão rápida (opcional)', () => dialogoReflexao({ momento: 'apos_conteudo', referencia: 'curso:' + c.id + ':' + PM.hojeLocal() }))) : null));
}

// ---------- D-A7: propostas de melhoria (gerência propõe; administração responde; acolher não altera conteúdo) ----------
function proporMelhoria(tipo, ref, titulo) {
  const texto = h('textarea', { rows: 6, maxLength: 4000, 'aria-label': 'Melhoria proposta' }), saida = h('div', { 'aria-live': 'polite' });
  const d = dialogo('Propor melhoria', h('div', {},
    titulo ? h('p', {}, h('strong', {}, String(titulo).slice(0, 160))) : null, ref ? h('p', { class: 'detalhe acad-chave' }, h('code', {}, ref)) : null,
    campo('O que mudar e por quê (sem dados pessoais)', texto),
    h('p', { class: 'detalhe' }, 'A proposta fica registrada para a administração, que decide e, se for o caso, faz a alteração (nova versão, revisão e aprovação).'), saida),
    [h('button', { class: 'primario', onclick: async () => { try { await api('POST', '/api/academia/propostas', { item_tipo: tipo, item_ref: ref, texto: texto.value }); toast('Proposta registrada.'); d.close(); }
      catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Registrar proposta')]);
}
async function listaPropostas() {
  const admin = EU.usuario.papel === 'admin', cont = h('div');
  const ST = { aberta: ['Aberta', 'laranja'], acolhida: ['Acolhida', 'verde'], recusada: ['Recusada', 'neutro'] };
  const responder = p => {
    const st = h('select', { 'aria-label': 'Resposta' }, opcoes([['acolhida', 'Acolher'], ['recusada', 'Recusar']], 'acolhida')), txt = h('textarea', { rows: 3, 'aria-label': 'Resposta registrada' }), saida = h('div');
    const d = dialogo('Responder proposta', h('div', {}, h('p', {}, p.texto), campo('Decisão', st), campo('Resposta (fica registrada)', txt),
      h('p', { class: 'detalhe' }, 'Acolher não altera nenhum conteúdo: a mudança, se houver, é feita no editor (nova versão, revisão e aprovação).'), saida),
      [h('button', { class: 'primario', onclick: async () => { try { await api('POST', `/api/academia/propostas/${p.id}/responder`, { status: st.value, resposta: txt.value }); toast('Resposta registrada.'); d.close(); carregar(); }
        catch (e) { trocar(saida, h('div', { class: 'aviso erro' }, erroTexto(e))); } } }, 'Registrar resposta')]);
  };
  const carregar = async () => {
    let l; try { l = await api('GET', '/api/academia/propostas'); } catch (e) { trocar(cont, h('div', { class: 'aviso erro' }, erroTexto(e))); return; }
    trocar(cont, l.length ? tabela([{ titulo: 'Data', valor: p => brHora(p.criada_em) }, { titulo: 'Item', valor: p => h('div', {}, p.item_titulo || 'Proposta geral', p.item_ref ? h('div', { class: 'detalhe acad-chave' }, h('code', {}, p.item_ref)) : null) },
      { titulo: 'Proposta', valor: p => p.texto }, ...(admin ? [{ titulo: 'Autor', valor: p => p.autor_nome || '—' }] : []),
      { titulo: 'Situação', valor: p => h('div', {}, etiqueta(...ST[p.status]), p.resposta ? h('div', { class: 'detalhe' }, p.resposta) : null) },
      ...(admin ? [{ titulo: 'Ação', valor: p => p.status === 'aberta' ? botaoAcao('Responder', () => responder(p)) : '—' }] : [])], l) : h('p', { class: 'muted' }, 'Nenhuma proposta registrada.'));
  };
  dialogo('Propostas de melhoria', h('div', {}, h('p', { class: 'muted' }, admin ? 'Propostas da gerência. A resposta é registrada uma única vez.' : 'Suas propostas e as respostas da administração.'),
    !admin ? h('div', { class: 'linha-acoes' }, h('button', { type: 'button', onclick: () => proporMelhoria('geral', null, null) }, 'Nova proposta geral')) : null, cont));
  await carregar();
}
