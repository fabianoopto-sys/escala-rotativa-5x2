'use strict';
// Serviço de férias e ausências (persistência, importação, calendário e simulação de impacto).
const R = require('./ferias_regras');
const D = require('../util/datas');
const { agora, novoId, obterConfig, gravarConfig, transacao } = require('../db');
const { erro } = require('../http');
const CR = require('./competencias_regras');

const TIPOS_AUSENCIA = { licenca: 'Licença', afastamento: 'Afastamento', dispensa: 'Dispensa autorizada', banco_horas: 'Folga de banco de horas', treinamento: 'Treinamento externo', atestado: 'Atestado', outra: 'Outra ausência justificada' };

// Feriados nacionais renovados automaticamente (revisão independente RC1): os mesmos da carga inicial, para o ano atual e os
// dois seguintes. Datas fixas + Sexta-feira Santa (Páscoa − 2, algoritmo de Meeus/Jones/Butcher). Municipais/estaduais: cadastrar.
const FIXOS = [['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência do Brasil'], ['10-12', 'Nossa Senhora Aparecida'],
  ['11-02', 'Finados'], ['11-15', 'Proclamação da República'], ['11-20', 'Dia Nacional de Zumbi e da Consciência Negra'], ['12-25', 'Natal']];
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
const feriadosNacionais = ano => [...FIXOS.map(([md, n]) => [`${ano}-${md}`, n]), [D.somarDias(pascoa(ano), -2), 'Sexta-feira Santa']].sort();
function garantirFeriadosNacionais(db, hoje = D.hoje()) {
  const ano = Number(hoje.slice(0, 4)); let n = 0;
  const existe = db.prepare('SELECT 1 FROM feriados WHERE data = ? AND estabelecimento_id IS NULL'), ins = db.prepare('INSERT INTO feriados (id, data, nome) VALUES (?,?,?)');
  const excluidos = new Set(obterConfig(db, 'feriados_nacionais_excluidos', [])); // exclusões da administração não são desfeitas pela rotina diária
  for (const a of [ano, ano + 1, ano + 2]) for (const [data, nome] of feriadosNacionais(a)) if (!excluidos.has(data) && !existe.get(data)) { ins.run(novoId(), data, nome); n++; }
  return n;
}
// Exclusão de feriado: se for um nacional gerado automaticamente, a data fica registrada para não voltar sozinha.
function excluirFeriado(db, f) {
  transacao(db, () => {
    db.prepare('DELETE FROM feriados WHERE id = ?').run(f.id);
    if (!f.estabelecimento_id && feriadosNacionais(Number(f.data.slice(0, 4))).some(([d]) => d === f.data)) {
      const l = new Set(obterConfig(db, 'feriados_nacionais_excluidos', [])); l.add(f.data); gravarConfig(db, 'feriados_nacionais_excluidos', [...l].sort());
    }
  });
}
// Cadastro manual de um feriado na mesma data desfaz a exclusão registrada.
function liberarFeriadoNacional(db, data) {
  const l = obterConfig(db, 'feriados_nacionais_excluidos', []);
  if (l.includes(data)) gravarConfig(db, 'feriados_nacionais_excluidos', l.filter(d => d !== data));
}
function configFerias(db) { return { ...R.PADRAO, ...obterConfig(db, 'ferias', {}) }; }
function feriadosDe(db, estabelecimentoId) {
  return new Set(db.prepare('SELECT data FROM feriados WHERE estabelecimento_id IS NULL OR estabelecimento_id = ?').all(estabelecimentoId || null).map(r => r.data));
}

// Cria os períodos aquisitivos que faltam a partir da admissão (não altera períodos informados pelo contador).
// Correção da admissão (RC1, revisão independente): períodos CALCULADOS que não correspondem mais à admissão e não têm férias
// vinculadas são removidos; nenhum período novo é criado sobrepondo um período mantido (importado ou com férias), evitando saldo em dobro.
function sincronizarPeriodos(db, funcionarioId, hoje = D.hoje()) {
  const f = db.prepare('SELECT id, admissao FROM funcionarios WHERE id = ?').get(funcionarioId);
  if (!f || !D.valida(f.admissao)) return [];
  const esperados = R.periodosAquisitivos(f.admissao, hoje), chave = p => `${p.inicio}|${p.fim}`, setEsp = new Set(esperados.map(chave));
  transacao(db, () => {
    for (const p of db.prepare("SELECT p.* FROM periodos_aquisitivos p WHERE p.funcionario_id = ? AND p.origem = 'calculado'").all(f.id)) {
      if (setEsp.has(chave(p))) continue;
      if (!db.prepare('SELECT 1 FROM ferias WHERE periodo_id = ?').get(p.id)) db.prepare('DELETE FROM periodos_aquisitivos WHERE id = ?').run(p.id);
    }
    const mantidos = db.prepare('SELECT inicio, fim FROM periodos_aquisitivos WHERE funcionario_id = ?').all(f.id);
    const ins = db.prepare('INSERT OR IGNORE INTO periodos_aquisitivos (id, funcionario_id, inicio, fim) VALUES (?,?,?,?)');
    for (const p of esperados) {
      if (mantidos.some(m => m.inicio === p.inicio && m.fim === p.fim)) continue;
      if (mantidos.some(m => m.inicio <= p.fim && m.fim >= p.inicio)) continue; // sobreposição: o período mantido prevalece
      ins.run(novoId(), f.id, p.inicio, p.fim);
    }
  });
  return db.prepare('SELECT * FROM periodos_aquisitivos WHERE funcionario_id = ? ORDER BY inicio').all(f.id);
}

function situacaoFuncionario(db, f, hoje = D.hoje()) {
  const cfg = configFerias(db), feriados = feriadosDe(db, f.estabelecimento_id);
  const periodos = sincronizarPeriodos(db, f.id, hoje);
  const ferias = db.prepare('SELECT * FROM ferias WHERE funcionario_id = ? ORDER BY inicio').all(f.id);
  return periodos.map(p => {
    const completo = p.fim < hoje;
    const info = completo ? R.ultimaDataSegura(p, ferias, { hoje, feriados, dsrDiasSemana: cfg.dsrDiasSemana, avisoDias: cfg.avisoDias }) : null;
    return { ...p, completo, direito: R.diasDireito(p), saldo: R.saldo(p, ferias), fimConcessivo: R.fimConcessivo(p.fim),
      ultimaDataSegura: info, alerta: completo ? R.nivelAlertaVencimento(info, cfg.alertas) : null,
      ferias: ferias.filter(x => x.periodo_id === p.id) };
  });
}

function programar(db, ctx, dados, { simular = false, hoje = D.hoje() } = {}) { // "hoje" nunca vem da requisição (prazo legal não pode ser contornado)
  const f = db.prepare('SELECT * FROM funcionarios WHERE id = ?').get(dados.funcionario_id);
  if (!f) throw erro(404, 'Funcionário não encontrado.');
  sincronizarPeriodos(db, f.id);
  const periodo = db.prepare('SELECT * FROM periodos_aquisitivos WHERE id = ? AND funcionario_id = ?').get(dados.periodo_id, f.id);
  if (!periodo) throw erro(400, 'Selecione o período aquisitivo.');
  if (dados.id) {
    // Edição: a programação precisa ser desta pessoa e ainda estar em aberto (gozada ou cancelada não se edita).
    const atual = db.prepare('SELECT funcionario_id, status FROM ferias WHERE id = ?').get(dados.id);
    if (!atual || atual.funcionario_id !== f.id) throw erro(404, 'Programação de férias não encontrada para este funcionário.');
    if (['gozada', 'cancelada'].includes(atual.status)) throw erro(409, 'Férias gozadas ou canceladas não podem ser alteradas; programe um novo período.');
  }
  const cfg = configFerias(db);
  const existentes = db.prepare('SELECT * FROM ferias WHERE funcionario_id = ?').all(f.id);
  const nova = { id: dados.id || null, periodo_id: periodo.id, inicio: dados.inicio, dias: Number(dados.dias), abono_dias: Number(dados.abono_dias || 0),
    concordancia_fracionamento: dados.concordancia_fracionamento ? 1 : 0, aviso_em: dados.aviso_em || null, pagamento_em: dados.pagamento_em || null };
  const ausencias = db.prepare('SELECT * FROM ausencias WHERE funcionario_id = ?').all(f.id);
  const criticos = db.prepare('SELECT * FROM periodos_criticos WHERE ativo = 1 AND (estabelecimento_id IS NULL OR estabelecimento_id = ?)').all(f.estabelecimento_id);
  const v = R.validarProgramacao({ periodo, existentes, nova, hoje, feriados: feriadosDe(db, f.estabelecimento_id), dsrDiasSemana: cfg.dsrDiasSemana, ausencias, periodosCriticos: criticos, config: cfg });
  const impacto = simularImpacto(db, { funcionarioId: f.id, inicio: nova.inicio, fim: v.calculado.fim || nova.inicio });
  if (simular) return { ...v, impacto };
  if (v.erros.length) throw erro(422, 'A programação não atende às regras legais.', { ...v, impacto });
  const id = nova.id || novoId(), t = agora();
  transacao(db, () => {
    if (nova.id) db.prepare(`UPDATE ferias SET periodo_id=?, inicio=?, dias=?, abono_dias=?, concordancia_fracionamento=?, aviso_em=?, pagamento_em=?, revisao_administrativa=?, observacao=?, atualizado_em=? WHERE id=?`)
      .run(nova.periodo_id, nova.inicio, nova.dias, nova.abono_dias, nova.concordancia_fracionamento, nova.aviso_em, nova.pagamento_em || v.calculado.pagarAte, v.revisao.length ? 1 : 0, dados.observacao || null, t, id);
    else db.prepare(`INSERT INTO ferias (id, funcionario_id, periodo_id, inicio, dias, abono_dias, concordancia_fracionamento, aviso_em, pagamento_em, revisao_administrativa, observacao, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, f.id, periodo.id, nova.inicio, nova.dias, nova.abono_dias, nova.concordancia_fracionamento, nova.aviso_em, nova.pagamento_em || v.calculado.pagarAte, v.revisao.length ? 1 : 0, dados.observacao || null, t, t);
  });
  const reagendados = require('./avaliacao').reagendarPorAusencia(db, f.id, nova.inicio, v.calculado.fim, 'férias');
  return { id, ...v, impacto, reagendados };
}

function registrarAusencia(db, dados) {
  if (!TIPOS_AUSENCIA[dados.tipo]) throw erro(400, 'Tipo de ausência inválido.');
  if (!D.valida(dados.inicio) || !D.valida(dados.fim) || dados.inicio > dados.fim) throw erro(400, 'Período da ausência inválido.');
  if (!db.prepare('SELECT 1 FROM funcionarios WHERE id = ?').get(dados.funcionario_id)) throw erro(404, 'Funcionário não encontrado.');
  const id = novoId();
  db.prepare('INSERT INTO ausencias (id, funcionario_id, tipo, inicio, fim, observacao, criado_em) VALUES (?,?,?,?,?,?,?)').run(id, dados.funcionario_id, dados.tipo, dados.inicio, dados.fim, dados.observacao || null, agora());
  const reagendados = require('./avaliacao').reagendarPorAusencia(db, dados.funcionario_id, dados.inicio, dados.fim, TIPOS_AUSENCIA[dados.tipo].toLowerCase());
  return { id, reagendados };
}

function ausente(db, funcionarioId, data) {
  const f = db.prepare("SELECT 1 FROM ferias WHERE funcionario_id = ? AND status <> 'cancelada' AND inicio <= ? AND date(inicio, '+' || (dias - 1) || ' days') >= ?").get(funcionarioId, data, data);
  if (f) return 'ferias';
  const a = db.prepare('SELECT tipo FROM ausencias WHERE funcionario_id = ? AND inicio <= ? AND fim >= ?').get(funcionarioId, data, data);
  return a ? a.tipo : null;
}

// Impacto de uma ausência na gerência, no time do almoço, nas novatas e nas competências essenciais.
function simularImpacto(db, { funcionarioId, inicio, fim }) {
  const f = db.prepare('SELECT f.*, fu.gerencia FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.id = ?').get(funcionarioId);
  if (!f || !D.valida(inicio) || !D.valida(fim)) return { dias: [], resumo: [] };
  const colegas = db.prepare('SELECT f.*, fu.gerencia FROM funcionarios f LEFT JOIN funcoes fu ON fu.id = f.funcao_id WHERE f.estabelecimento_id = ? AND f.ativo = 1').all(f.estabelecimento_id);
  const dados = { requisitos: db.prepare('SELECT * FROM requisitos').all(), individuais: db.prepare('SELECT * FROM requisitos_individuais').all(),
    registros: db.prepare('SELECT * FROM niveis_demonstrados').all(), competencias: db.prepare('SELECT * FROM competencias').all() };
  const autonomiaDe = new Map(colegas.map(c => [c.id, new Set(CR.analisarIndividual(c, dados).itens.filter(i => i.autonomo && i.classificacao === 'essencial').map(i => i.competencia))]));
  const meus = [...(autonomiaDe.get(f.id) || [])];
  const criticos = db.prepare('SELECT * FROM periodos_criticos WHERE ativo = 1 AND (estabelecimento_id IS NULL OR estabelecimento_id = ?)').all(f.estabelecimento_id);
  const resumo = new Set(), dias = [];
  for (let d = inicio, i = 0; d <= fim && i < 120; d = D.somarDias(d, 1), i++) {
    if (D.diaSemana(d) === 0) continue;
    const presentes = colegas.filter(c => c.id !== f.id && !ausente(db, c.id, d));
    const avisos = [];
    if (f.gerencia && !presentes.some(c => c.gerencia)) avisos.push('Sem ninguém da gerência presente.');
    if (f.time_almoco && presentes.filter(c => c.time_almoco === f.time_almoco).length < 2) avisos.push(`Equipe ${f.time_almoco === '1' ? 'A' : 'B'} com menos de 2 pessoas no almoço.`);
    for (const comp of meus) if (!presentes.some(c => autonomiaDe.get(c.id)?.has(comp))) avisos.push(`Sem profissional autônomo em "${comp}".`);
    if (f.habilitado_mentoria) {
      const novatos = presentes.filter(c => c.necessita_acompanhamento);
      if (novatos.length && !presentes.some(c => c.habilitado_mentoria)) avisos.push(`Novato(s) sem mentor: ${novatos.map(n => n.nome).join(', ')}.`);
    }
    for (const p of criticos) if (d >= p.inicio && d <= p.fim) avisos.push(`Período crítico: ${p.nome}.`);
    avisos.forEach(a => resumo.add(a));
    if (avisos.length) dias.push({ data: d, avisos });
  }
  return { dias, resumo: [...resumo] };
}

function calendarioAnual(db, ano, filtroSql = '1=1', args = []) {
  const ini = `${ano}-01-01`, fim = `${ano}-12-31`;
  const fs = db.prepare(`SELECT f.id, f.nome, e.nome AS estabelecimento FROM funcionarios f JOIN estabelecimentos e ON e.id = f.estabelecimento_id WHERE f.ativo = 1 AND ${filtroSql} ORDER BY e.nome, f.nome`).all(...args);
  return fs.map(f => ({
    ...f,
    ferias: db.prepare("SELECT id, inicio, dias, status, revisao_administrativa FROM ferias WHERE funcionario_id = ? AND status <> 'cancelada' AND inicio <= ? AND date(inicio, '+' || (dias - 1) || ' days') >= ?").all(f.id, fim, ini)
      .map(x => ({ ...x, fim: D.somarDias(x.inicio, x.dias - 1) })),
    ausencias: db.prepare('SELECT id, tipo, inicio, fim FROM ausencias WHERE funcionario_id = ? AND inicio <= ? AND fim >= ?').all(f.id, fim, ini),
  }));
}

// ---- Importação (Excel/CSV) com pré-visualização, validação e duplicidades ----
const diasComuns = (a1, a2, b1, b2) => Math.max(0, D.diasEntre(a1 > b1 ? a1 : b1, a2 < b2 ? a2 : b2) + 1);
const substitui = (calc, r) => diasComuns(calc.inicio, calc.fim, r.inicioPeriodo, r.fimPeriodo) * 2 > D.diasEntre(calc.inicio, calc.fim) + 1;
const COLUNAS_IMPORTACAO = ['nome_funcionario', 'inicio_periodo_aquisitivo', 'fim_periodo_aquisitivo', 'faltas_injustificadas', 'dias_direito', 'inicio_ferias', 'dias_ferias', 'abono_dias', 'situacao'];
function modeloImportacao() {
  return [COLUNAS_IMPORTACAO, ['Funcionária Exemplo (fictícia)', '01/03/2025', '28/02/2026', '0', '30', '04/05/2026', '20', '10', 'programada']];
}
const data = v => { const s = String(v || '').trim(); return D.valida(s) ? s : D.deBr(s); };

function importar(db, linhas, { aplicar = false, usuarioId = null } = {}) {
  if (!linhas.length) throw erro(400, 'Planilha vazia.');
  const cab = linhas[0].map(c => String(c).trim().toLowerCase());
  const faltando = COLUNAS_IMPORTACAO.slice(0, 3).filter(c => !cab.includes(c));
  if (faltando.length) throw erro(400, `Colunas obrigatórias ausentes: ${faltando.join(', ')}. Use o modelo de importação.`);
  const col = n => cab.indexOf(n);
  const funcs = db.prepare('SELECT id, nome FROM funcionarios').all();
  const vistos = new Set(), resultado = [];
  linhas.slice(1).forEach((l, i) => {
    const v = n => (col(n) >= 0 ? String(l[col(n)] ?? '').trim() : '');
    const r = { linha: i + 2, nome: v('nome_funcionario'), erros: [], avisos: [], situacao: 'ok' };
    const f = funcs.filter(x => x.nome.trim().toLowerCase() === r.nome.toLowerCase());
    if (!r.nome) r.erros.push('Nome do funcionário vazio.');
    else if (!f.length) r.erros.push('Funcionário não encontrado no cadastro central.');
    else if (f.length > 1) r.erros.push('Nome ambíguo: há mais de um funcionário com esse nome.');
    r.inicioPeriodo = data(v('inicio_periodo_aquisitivo')); r.fimPeriodo = data(v('fim_periodo_aquisitivo'));
    if (!r.inicioPeriodo || !r.fimPeriodo || r.inicioPeriodo >= r.fimPeriodo) r.erros.push('Período aquisitivo inválido.');
    r.faltas = v('faltas_injustificadas') === '' ? 0 : Number(v('faltas_injustificadas'));
    if (!Number.isInteger(r.faltas) || r.faltas < 0) r.erros.push('Faltas injustificadas inválidas.');
    r.diasDireito = v('dias_direito') === '' ? null : Number(v('dias_direito'));
    if (r.diasDireito != null && (!Number.isInteger(r.diasDireito) || r.diasDireito < 0 || r.diasDireito > 30)) r.erros.push('Dias de direito inválidos.');
    r.inicioFerias = v('inicio_ferias') ? data(v('inicio_ferias')) : null;
    r.dias = v('dias_ferias') ? Number(v('dias_ferias')) : null; r.abono = v('abono_dias') ? Number(v('abono_dias')) : 0;
    r.status = (v('situacao') || 'programada').toLowerCase();
    if (v('inicio_ferias') && !r.inicioFerias) r.erros.push('Data de início das férias inválida.');
    if (r.inicioFerias && !(Number.isInteger(r.dias) && r.dias >= 1 && r.dias <= 30)) r.erros.push('Dias de férias inválidos (inteiro de 1 a 30).');
    if (!Number.isInteger(r.abono) || r.abono < 0 || r.abono > 10) r.erros.push('Abono inválido (inteiro de 0 a 10).');
    if (!['programada', 'aprovada', 'gozada'].includes(r.status)) r.erros.push('Situação deve ser programada, aprovada ou gozada.');
    if (f.length === 1) {
      r.funcionario_id = f[0].id;
      const chave = `${r.funcionario_id}|${r.inicioPeriodo}|${r.inicioFerias || ''}`;
      if (vistos.has(chave)) { r.situacao = 'duplicado'; r.avisos.push('Linha repetida no arquivo.'); }
      vistos.add(chave);
      if (r.inicioFerias && db.prepare("SELECT 1 FROM ferias WHERE funcionario_id = ? AND inicio = ? AND status <> 'cancelada'").get(r.funcionario_id, r.inicioFerias)) { r.situacao = 'duplicado'; r.avisos.push('Férias já cadastradas com o mesmo início.'); }
      else if (r.inicioFerias && r.dias > 0) {
        const fimF = D.somarDias(r.inicioFerias, r.dias - 1);
        const sob = db.prepare("SELECT inicio, dias FROM ferias WHERE funcionario_id = ? AND status <> 'cancelada' AND inicio <= ? AND date(inicio, '+' || (dias - 1) || ' days') >= ?").get(r.funcionario_id, fimF, r.inicioFerias);
        if (sob) r.erros.push(`Sobrepõe férias já cadastradas (${D.br(sob.inicio)}, ${sob.dias} dias).`);
      }
      const p = db.prepare('SELECT * FROM periodos_aquisitivos WHERE funcionario_id = ? AND inicio = ?').get(r.funcionario_id, r.inicioPeriodo);
      if (p && p.fim !== r.fimPeriodo) r.avisos.push(`Período já existe com fim ${D.br(p.fim)}: será atualizado pelo relatório contábil.`);
      // Revisão independente RC1 (R1b): período que se sobrepõe a outro já registrado infla o saldo. Sobreposição com período importado
      // ou com férias = erro; com período apenas calculado (sem férias) = aviso, e o calculado é substituído pelo do relatório contábil.
      if (r.inicioPeriodo && r.fimPeriodo && r.inicioPeriodo < r.fimPeriodo) {
        // Um dia em comum é aceito (convenção "fim = dia do aniversário" de alguns relatórios); mais que isso é sobreposição real.
        const sobre = db.prepare(`SELECT p.*, EXISTS (SELECT 1 FROM ferias fe WHERE fe.periodo_id = p.id) AS com_ferias FROM periodos_aquisitivos p
          WHERE p.funcionario_id = ? AND p.inicio <> ? AND p.inicio <= ? AND p.fim >= ?`).all(r.funcionario_id, r.inicioPeriodo, r.fimPeriodo, r.inicioPeriodo)
          .filter(x => diasComuns(x.inicio, x.fim, r.inicioPeriodo, r.fimPeriodo) > 1);
        // N7 (5ª rodada): período importado contido em outro com início diferente somaria um segundo saldo dentro do mesmo ano.
        const firmes = sobre.filter(x => x.origem !== 'calculado' || x.com_ferias || (x.inicio < r.inicioPeriodo && x.fim >= r.fimPeriodo));
        const adm = db.prepare('SELECT admissao FROM funcionarios WHERE id = ?').get(r.funcionario_id)?.admissao;
        if (adm && r.inicioPeriodo < adm) r.avisos.push(`O período começa antes da admissão cadastrada (${D.br(adm)}): confira a data de admissão ou o relatório.`);
        if (firmes.length) r.erros.push(`Período aquisitivo sobrepõe outro já registrado (${firmes.map(x => D.br(x.inicio) + ' a ' + D.br(x.fim)).join('; ')}). Confira com o escritório contábil: períodos sobrepostos duplicam o saldo.`);
        else {
          const subst = sobre.filter(x => substitui(x, r)), parciais = sobre.length - subst.length;
          if (subst.length) r.avisos.push(`Substitui o período calculado ${subst.map(x => D.br(x.inicio) + ' a ' + D.br(x.fim)).join('; ')} (sem férias), que corresponde ao mesmo ano aquisitivo.`);
          if (parciais) r.avisos.push(`${parciais} período(s) calculado(s) vizinho(s) com poucos dias em comum foram mantidos; confira as datas com o escritório contábil.`);
        }
        const outro = resultado.find(o => o.funcionario_id === r.funcionario_id && o.inicioPeriodo && o.inicioPeriodo !== r.inicioPeriodo && o.inicioPeriodo <= r.fimPeriodo && o.fimPeriodo >= r.inicioPeriodo && diasComuns(o.inicioPeriodo, o.fimPeriodo, r.inicioPeriodo, r.fimPeriodo) > 1);
        if (outro) r.erros.push(`Período aquisitivo sobrepõe o da linha ${outro.linha} do mesmo arquivo.`);
      }
    }
    if (r.erros.length) r.situacao = 'erro';
    resultado.push(r);
  });
  const resumo = { total: resultado.length, ok: resultado.filter(r => r.situacao === 'ok').length, erros: resultado.filter(r => r.situacao === 'erro').length, duplicados: resultado.filter(r => r.situacao === 'duplicado').length };
  if (!aplicar) return { previa: true, resumo, linhas: resultado };
  const aplicadas = transacao(db, () => {
    let n = 0;
    for (const r of resultado.filter(x => x.situacao === 'ok')) {
      // Calculados sem férias sobrepostos ao período contábil saem (a sincronização não os recria: o importado prevalece).
      // Só o calculado do MESMO ano aquisitivo (mais da metade dos dias em comum) é substituído; vizinhos com poucos dias em comum ficam (R1e).
      for (const x of db.prepare("SELECT id, inicio, fim FROM periodos_aquisitivos p WHERE funcionario_id = ? AND origem = 'calculado' AND inicio <> ? AND inicio <= ? AND fim >= ? AND NOT EXISTS (SELECT 1 FROM ferias fe WHERE fe.periodo_id = p.id)").all(r.funcionario_id, r.inicioPeriodo, r.fimPeriodo, r.inicioPeriodo))
        if (substitui(x, r)) db.prepare('DELETE FROM periodos_aquisitivos WHERE id = ?').run(x.id);
      let p = db.prepare('SELECT * FROM periodos_aquisitivos WHERE funcionario_id = ? AND inicio = ?').get(r.funcionario_id, r.inicioPeriodo);
      if (p) db.prepare("UPDATE periodos_aquisitivos SET fim = ?, faltas_injustificadas = ?, dias_direito_manual = ?, origem = 'importado' WHERE id = ?").run(r.fimPeriodo, r.faltas, r.diasDireito, p.id);
      else { const id = novoId(); db.prepare("INSERT INTO periodos_aquisitivos (id, funcionario_id, inicio, fim, faltas_injustificadas, dias_direito_manual, origem) VALUES (?,?,?,?,?,?, 'importado')").run(id, r.funcionario_id, r.inicioPeriodo, r.fimPeriodo, r.faltas, r.diasDireito); p = { id }; }
      if (r.inicioFerias) {
        const t = agora();
        db.prepare('INSERT INTO ferias (id, funcionario_id, periodo_id, inicio, dias, abono_dias, status, revisao_administrativa, observacao, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
          .run(novoId(), r.funcionario_id, p.id, r.inicioFerias, r.dias, r.abono || 0, r.status, 1, 'Importado do relatório contábil — conferir', t, t);
      }
      n++;
    }
    return n;
  });
  return { previa: false, resumo, aplicadas, linhas: resultado, usuarioId };
}

module.exports = { pascoa, feriadosNacionais, garantirFeriadosNacionais, excluirFeriado, liberarFeriadoNacional, TIPOS_AUSENCIA, configFerias, feriadosDe, sincronizarPeriodos, situacaoFuncionario, programar, registrarAusencia, ausente, simularImpacto, calendarioAnual, COLUNAS_IMPORTACAO, modeloImportacao, importar };
