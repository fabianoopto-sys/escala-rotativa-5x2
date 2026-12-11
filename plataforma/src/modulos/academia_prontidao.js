'use strict';
// Academia 2.3 — painel de homologação e prontidão para implantação (SOMENTE LEITURA).
// Resume o que falta para a Academia funcionar para os colaboradores: estrutura e materiais aprovados, regras de aplicação
// (quem vê o quê), questões aprovadas por módulo (provas possíveis), revisões humanas pendentes, certificação, backup e lotes.
// Não aprova, não libera e não altera nada: cada pendência aponta a decisão humana correspondente.
const { obterConfig } = require('../db');

const OBJETIVAS = "('multipla','vf','situacional','associacao')";
const QUESTOES_POR_COMPETENCIA = 4; // mesmo valor usado na montagem da prova diagnóstica (avaliacao.js, blueprintDiagnostico)

function contarPorStatus(db, sql, ...args) {
  const out = { rascunho: 0, revisao: 0, aprovado: 0, arquivado: 0 };
  for (const r of db.prepare(sql).all(...args)) out[r.status] = r.n;
  return out;
}
const diasDesde = iso => iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) : null;

function prontidao(db) {
  const A = require('./academia');
  const nos = contarPorStatus(db, 'SELECT status, COUNT(*) n FROM acad_nos WHERE modelo = 0 GROUP BY status');
  const porNivel = db.prepare("SELECT nivel, SUM(status = 'aprovado') aprovados, COUNT(*) total FROM acad_nos WHERE modelo = 0 AND status <> 'arquivado' GROUP BY nivel").all()
    .reduce((o, r) => (o[r.nivel] = { aprovados: r.aprovados, total: r.total }, o), {});
  const materiais = contarPorStatus(db, 'SELECT status, COUNT(*) n FROM conteudos GROUP BY status');
  const questoes = contarPorStatus(db, 'SELECT status, COUNT(*) n FROM questoes GROUP BY status');
  // Aula pronta para o colaborador = aula aprovada com pelo menos um material aprovado vinculado.
  const aulasProntas = db.prepare(`SELECT COUNT(*) n FROM acad_nos n WHERE n.nivel = 'aula' AND n.status = 'aprovado' AND n.modelo = 0
    AND EXISTS (SELECT 1 FROM acad_materiais m JOIN conteudos c ON c.id = m.ref_id WHERE m.no_id = n.id AND m.tipo = 'conteudo' AND c.status = 'aprovado')`).get().n;
  const aulasAprovadasSemMaterial = db.prepare(`SELECT n.titulo FROM acad_nos n WHERE n.nivel = 'aula' AND n.status = 'aprovado' AND n.modelo = 0
    AND NOT EXISTS (SELECT 1 FROM acad_materiais m JOIN conteudos c ON c.id = m.ref_id WHERE m.no_id = n.id AND m.tipo = 'conteudo' AND c.status = 'aprovado') ORDER BY n.titulo LIMIT 20`).all().map(r => r.titulo);
  const regrasVigentes = db.prepare("SELECT COUNT(*) n FROM acad_matriz WHERE (encerrado_em IS NULL) AND (vigencia_fim IS NULL OR vigencia_fim >= date('now'))").get().n;
  // Questões por módulo: provas possíveis (pelo menos uma competência com questões aprovadas objetivas).
  const bancos = Object.entries(A.MODULOS).map(([id, nome]) => {
    const comps = db.prepare(`SELECT competencia_id, COUNT(*) n FROM questoes WHERE modulo = ? AND status = 'aprovado' AND competencia_id IS NOT NULL AND tipo IN ${OBJETIVAS} GROUP BY competencia_id`).all(id);
    const aprovadas = db.prepare(`SELECT COUNT(*) n FROM questoes WHERE modulo = ? AND status = 'aprovado'`).get(id).n;
    const total = db.prepare(`SELECT COUNT(*) n FROM questoes WHERE modulo = ? AND status <> 'arquivado'`).get(id).n;
    return { modulo: id, nome, total, aprovadas, competencias_com_aprovadas: comps.length,
      competencias_completas: comps.filter(c => c.n >= QUESTOES_POR_COMPETENCIA).length, prova_possivel: comps.length > 0 };
  }).filter(b => b.total > 0);
  const revisaoPendente = db.prepare("SELECT COUNT(*) n FROM questoes WHERE status <> 'arquivado' AND importada_em IS NOT NULL AND (revisao_humana_em IS NULL OR revisao_humana_em < importada_em)").get().n;
  const cursos = db.prepare("SELECT n.id, n.titulo, n.status, (SELECT status FROM acad_requisitos_cert r WHERE r.curso_id = n.id ORDER BY versao DESC LIMIT 1) req FROM acad_nos n WHERE n.nivel = 'curso' AND n.modelo = 0 AND n.status <> 'arquivado' ORDER BY n.titulo").all();
  const certificacao = { cursos: cursos.length, com_requisitos_aprovados: cursos.filter(c => db.prepare("SELECT 1 FROM acad_requisitos_cert WHERE curso_id = ? AND status = 'aprovado'").get(c.id)).length,
    com_requisitos_em_rascunho: cursos.filter(c => c.req === 'rascunho').length };
  const instrumentos = db.prepare("SELECT status, COUNT(*) n FROM tal_instrumentos GROUP BY status").all().reduce((o, r) => (o[r.status] = r.n, o), {});
  const liberacoes = db.prepare('SELECT portao, COUNT(*) n FROM acad_liberacoes GROUP BY portao').all().reduce((o, r) => (o[r.portao] = r.n, o), {});
  const lotes = { aplicados: db.prepare("SELECT COUNT(*) n FROM acad_importacoes WHERE tipo = 'aplicacao'").get().n,
    revertidos: db.prepare("SELECT COUNT(*) n FROM acad_importacoes WHERE tipo = 'aplicacao' AND revertido_em IS NOT NULL").get().n,
    ultimo: db.prepare("SELECT pacote_id, criado_em, usuario_nome FROM acad_importacoes WHERE tipo = 'aplicacao' ORDER BY criado_em DESC LIMIT 1").get() || null };
  const backup = obterConfig(db, 'backup_ultimo', null);
  const ambiente = obterConfig(db, 'ambiente_base', null);
  const ident = obterConfig(db, 'certificado_identidade', null);
  const signatarios = (ident?.signatarios || []).filter(s => s && String(s.nome || '').trim()).length;

  // Lista de verificação: cada item diz o que falta e quem decide. "ok" só descreve fatos do banco; nunca aprova.
  const L = [];
  const TELA = { 'Backup cifrado recente': 'sistema/backup', 'Cursos aprovados': 'academia_estrutura', 'Aulas prontas para o colaborador': 'academia_estrutura',
    'Materiais aprovados': 'academia_estrutura', 'Regras de aplicação (quem estuda o quê)': 'academia_matriz', 'Questões com revisão humana pendente': 'academia',
    'Provas possíveis': 'academia', 'Requisitos de certificação aprovados': 'academia_estrutura', 'Assinaturas do certificado': 'certificados', 'Lotes de importação': 'academia_estrutura' };
  const item = (grupo, titulo, situacao, detalhe, decide) => L.push({ grupo, titulo, situacao, detalhe, decide, tela: TELA[titulo] || null });
  item('Ambiente', 'Ambiente desta base', ambiente === 'producao' || !ambiente ? 'info' : 'info',
    ({ academia_testes: 'Ambiente de testes da Academia (dados fictícios): serve para homologar; nunca vira produção.', demonstracao: 'Demonstração (dados fictícios).' })[ambiente] || 'Base de produção ou sem marca de ambiente.', null);
  item('Segurança', 'Backup cifrado recente', backup ? (diasDesde(backup.em) <= 7 ? 'ok' : 'atencao') : 'pendente',
    backup ? `Último backup há ${diasDesde(backup.em)} dia(s) (${backup.motivo}).` : 'Nenhum backup registrado nesta base.', 'Administração');
  item('Estrutura', 'Cursos aprovados', (porNivel.curso?.aprovados || 0) > 0 ? 'ok' : 'pendente',
    `${porNivel.curso?.aprovados || 0} de ${porNivel.curso?.total || 0} cursos aprovados (estrutura: ${nos.aprovado} nós aprovados, ${nos.rascunho + nos.revisao} em rascunho ou revisão).`, 'Administração');
  item('Estrutura', 'Aulas prontas para o colaborador', aulasProntas > 0 ? 'ok' : 'pendente',
    `${aulasProntas} aula(s) aprovada(s) com material aprovado.${aulasAprovadasSemMaterial.length ? ` Aprovadas sem material aprovado: ${aulasAprovadasSemMaterial.length}.` : ''}`, 'Administração');
  item('Estrutura', 'Materiais aprovados', materiais.aprovado > 0 ? 'ok' : 'pendente', `${materiais.aprovado} aprovados; ${materiais.rascunho + materiais.revisao} em rascunho ou revisão.`, 'Administração (após liberações de portão)');
  item('Aplicação', 'Regras de aplicação (quem estuda o quê)', regrasVigentes > 0 ? 'ok' : 'pendente',
    `${regrasVigentes} regra(s) vigente(s) na matriz pedagógica. Sem regra vigente, nenhum colaborador recebe cursos.`, 'Administração');
  item('Avaliação', 'Questões com revisão humana pendente', revisaoPendente ? 'atencao' : 'ok',
    revisaoPendente ? `${revisaoPendente} questão(ões) vieram de pacote e aguardam o registro de quem leu e conferiu.` : 'Nenhuma questão importada aguardando revisão.', 'Administração');
  item('Avaliação', 'Provas possíveis', bancos.some(b => b.prova_possivel) ? 'ok' : 'pendente',
    bancos.map(b => `${b.nome}: ${b.aprovadas}/${b.total} aprovadas${b.prova_possivel ? '' : ' (sem prova possível)'}`).join(' • ') || 'Sem banco de questões.', 'Administração');
  item('Certificação', 'Requisitos de certificação aprovados', certificacao.com_requisitos_aprovados > 0 ? 'ok' : 'pendente',
    `${certificacao.com_requisitos_aprovados} de ${certificacao.cursos} cursos com requisitos aprovados (${certificacao.com_requisitos_em_rascunho} em rascunho).`, 'Administração (direção decide notas e validade)');
  item('Certificação', 'Assinaturas do certificado', signatarios > 0 ? 'ok' : 'pendente', `${signatarios} signatário(s) com nome configurado.`, 'Direção');
  item('Talentos', 'Instrumento do Mundial Talentos', instrumentos.aprovado ? 'ok' : 'info',
    instrumentos.aprovado ? 'Instrumento aprovado.' : 'Nenhum instrumento aprovado (o Talentos fica indisponível; é opcional para a implantação).', 'Administração, com validação registrada');
  item('Integração', 'Lotes de importação', lotes.aplicados ? 'info' : 'info', `${lotes.aplicados} aplicado(s), ${lotes.revertidos} revertido(s). Liberações: ${Object.entries(liberacoes).map(([k, v]) => `${k} ${v}`).join(', ') || 'nenhuma'}.`, null);

  const bloqueantes = L.filter(i => i.situacao === 'pendente').length;
  return {
    gerado_em: new Date().toISOString(), ambiente, resumo: { bloqueantes, atencao: L.filter(i => i.situacao === 'atencao').length,
      pronta: bloqueantes === 0, texto: bloqueantes ? `Faltam ${bloqueantes} decisão(ões) para a Academia funcionar para os colaboradores.` : 'Requisitos mínimos atendidos: a Academia pode ser usada pelos colaboradores (confira os itens de atenção).' },
    verificacoes: L, estrutura: { nos, por_nivel: porNivel, aulas_prontas: aulasProntas, aulas_aprovadas_sem_material: aulasAprovadasSemMaterial },
    materiais, questoes: { ...questoes, revisao_humana_pendente: revisaoPendente, bancos }, certificacao, talentos: instrumentos, liberacoes, lotes,
    backup: backup ? { em: backup.em, motivo: backup.motivo, dias: diasDesde(backup.em) } : null,
    observacao: 'Painel somente leitura. "Pronta" significa que os requisitos mínimos existem no banco; não substitui a homologação nem a decisão de implantação.',
  };
}

module.exports = { prontidao, QUESTOES_POR_COMPETENCIA };
