'use strict';
// Central de notificações: caixa de saída, duplicidade, janela de horário, autorização, novas tentativas e falhas.
// Nesta etapa NÃO há envio real: o adaptador padrão é o simulador. A API oficial do WhatsApp Business
// (Cloud API) está preparada como adaptador, bloqueado até haver credenciais, autorização e aprovação.
const { agora, novoId, obterConfig } = require('../db');
const D = require('../util/datas');

const MODELOS = {
  plano_disponivel: d => `Olá, ${d.nome}! Seu plano individual de desenvolvimento está disponível na Academia Mundial. Acesse: ${d.link}`,
  avaliacao_agendada: d => `Olá, ${d.nome}! Você tem uma atividade da Academia Mundial em ${d.quando}. Detalhes: ${d.link}`,
  avaliacao_disponivel: d => `Olá, ${d.nome}! Uma avaliação da Academia Mundial está disponível para você. Acesse: ${d.link}`,
  lembrete: d => `Lembrete: atividade da Academia Mundial ${d.quando}. Detalhes: ${d.link}`,
  certificado: d => `Parabéns, ${d.nome}! Um novo certificado está disponível na Academia Mundial. Acesse: ${d.link}`,
  ferias_vencimento: d => `Aviso interno: há férias com prazo próximo para ${d.nome}. Consulte a plataforma: ${d.link}`,
  conflito_operacional: d => `Aviso interno: conflito operacional que precisa de revisão. Consulte: ${d.link}`,
  // BETA 0.5 — Agenda Inteligente (somente nome, data/hora e link; nunca notas ou avaliações).
  treinamento_programado: d => `Olá, ${d.nome}! ${d.atividade || 'Atividade'} da Academia Mundial programada para ${d.quando}. Detalhes: ${d.link}`,
  reavaliacao_programada: d => `Olá, ${d.nome}! Sua reavaliação da Academia Mundial está programada para ${d.quando}. Detalhes: ${d.link}`,
  alteracao_horario: d => `Olá, ${d.nome}! Uma atividade da Academia Mundial mudou de horário: agora em ${d.quando}. Detalhes: ${d.link}`,
  cancelamento: d => `Olá, ${d.nome}! A atividade "${d.atividade}" da Academia Mundial foi cancelada. Detalhes: ${d.link}`,
  plano_estudo: d => `Olá, ${d.nome}! Lembrete do seu plano de estudo: ${d.quando}. Acesse: ${d.link}`,
  atividade_pendente: d => `Aviso interno: a atividade "${d.atividade}" está pendente de registro. Consulte: ${d.link}`,
};
// Mensagens nunca contêm notas, avaliações comportamentais ou dados confidenciais (somente nome e link autenticado).
const CONFIG_PADRAO = { janela: { inicio: '08:00', fim: '20:00' }, maxTentativas: 3, esperaMinutos: 5, linkBase: 'https://plataforma.local', canalPadrao: 'whatsapp' };
const cfg = db => ({ ...CONFIG_PADRAO, ...obterConfig(db, 'comunicacao', {}) });

function enfileirar(db, { funcionarioId, modelo, chave, dados = {}, agendadaPara = null, canal = null }) {
  if (!MODELOS[modelo]) throw new Error('Modelo de mensagem inexistente: ' + modelo);
  const f = db.prepare('SELECT nome, whatsapp_optin FROM funcionarios WHERE id = ?').get(funcionarioId);
  if (!f) return null;
  const c = cfg(db), canalFinal = canal || (f.whatsapp_optin ? c.canalPadrao : 'interno');
  const texto = MODELOS[modelo]({ nome: f.nome.split(' ')[0], link: `${c.linkBase}/#meu`, ...dados });
  const r = db.prepare('INSERT OR IGNORE INTO notificacoes (id, chave, canal, funcionario_id, modelo, texto, agendada_para, criada_em) VALUES (?,?,?,?,?,?,?,?)')
    .run(novoId(), chave, canalFinal, funcionarioId, modelo, texto, agendadaPara || agora(), agora());
  return r.changes ? 'enfileirada' : 'duplicada';
}

// 08:00 no horário LOCAL do servidor (não 08:00 UTC = 05:00 em Brasília).
const as8hLocal = data => new Date(`${data}T08:00:00`).toISOString();
// Lembretes: 7 dias antes, 3 dias antes e no dia (às 08:00 do dia correspondente).
function lembretesAgendamento(db, ag) {
  const dia = ag.inicio.slice(0, 10), quando = `${D.br(dia)} às ${ag.inicio.slice(11, 16)}`;
  enfileirar(db, { funcionarioId: ag.funcionario_id, modelo: 'avaliacao_agendada', chave: `ag:${ag.id}:criado`, dados: { quando } });
  for (const [k, rot] of [[7, '7d'], [3, '3d'], [0, 'dia']]) {
    const data = D.somarDias(dia, -k);
    if (data < D.hoje()) continue;
    enfileirar(db, { funcionarioId: ag.funcionario_id, modelo: 'lembrete', chave: `ag:${ag.id}:${rot}`, dados: { quando: k ? `em ${quando}` : `hoje às ${ag.inicio.slice(11, 16)}` }, agendadaPara: as8hLocal(data) });
  }
}

const dentroDaJanela = (hhmm, j) => hhmm >= j.inicio && hhmm < j.fim;

// Adaptadores de envio.
class SimuladorWhatsApp {
  constructor({ falharVezes = 0 } = {}) { this.falharVezes = falharVezes; this.enviadas = []; this.nome = 'simulador'; }
  async enviar(msg) {
    if (this.falharVezes > 0) { this.falharVezes--; throw new Error('Falha simulada de comunicação'); }
    this.enviadas.push(msg); return { idExterno: 'sim-' + novoId().slice(0, 8) };
  }
}
class WhatsAppCloudApiAdaptador {
  // Preparado para a API oficial (graph.facebook.com/{versão}/{phone-number-id}/messages) com modelos aprovados.
  // Bloqueado: exige credenciais, número verificado, modelos aprovados pela Meta e autorização expressa.
  constructor(opcoes = {}) { this.opcoes = opcoes; this.nome = 'whatsapp_cloud_api'; }
  async enviar() { throw new Error('Envio real desativado nesta etapa (sem credenciais e sem autorização).'); }
}

async function processarFila(db, adaptador, { agoraIso = agora(), horaLocal = null } = {}) {
  const c = cfg(db), res = { enviadas: 0, falhas: 0, adiadas: 0, internas: 0 };
  const hhmm = horaLocal || new Date(agoraIso).toTimeString().slice(0, 5);
  const fila = db.prepare("SELECT n.*, f.whatsapp_optin, f.telefone, f.ativo AS funcionario_ativo FROM notificacoes n JOIN funcionarios f ON f.id = n.funcionario_id WHERE n.status IN ('pendente','aguardando_janela') AND n.agendada_para <= ? AND (n.proxima_tentativa IS NULL OR n.proxima_tentativa <= ?) ORDER BY n.agendada_para LIMIT 100").all(agoraIso, agoraIso);
  for (const n of fila) {
    if (!n.funcionario_ativo) { db.prepare("UPDATE notificacoes SET status = 'cancelada', ultimo_erro = 'Funcionário desligado' WHERE id = ?").run(n.id); continue; }
    if (n.canal === 'interno') { db.prepare("UPDATE notificacoes SET status = 'enviada', enviada_em = ? WHERE id = ?").run(agoraIso, n.id); res.internas++; continue; }
    if (n.canal === 'whatsapp' && !n.whatsapp_optin) { db.prepare("UPDATE notificacoes SET status = 'cancelada', ultimo_erro = 'Sem autorização de recebimento (opt-in)' WHERE id = ?").run(n.id); continue; }
    if (!dentroDaJanela(hhmm, c.janela)) { db.prepare("UPDATE notificacoes SET status = 'aguardando_janela' WHERE id = ?").run(n.id); res.adiadas++; continue; }
    try {
      const r = await adaptador.enviar({ para: n.telefone, texto: n.texto, modelo: n.modelo });
      db.prepare("UPDATE notificacoes SET status = 'enviada', enviada_em = ?, id_externo = ?, tentativas = tentativas + 1 WHERE id = ? AND status <> 'enviada'").run(agoraIso, r.idExterno, n.id);
      res.enviadas++;
    } catch (e) {
      const t = n.tentativas + 1, falhou = t >= c.maxTentativas;
      const proxima = new Date(Date.parse(agoraIso) + c.esperaMinutos * 60e3 * 2 ** (t - 1)).toISOString();
      db.prepare('UPDATE notificacoes SET tentativas = ?, ultimo_erro = ?, status = ?, proxima_tentativa = ? WHERE id = ?').run(t, String(e.message).slice(0, 300), falhou ? 'falhou' : 'pendente', falhou ? null : proxima, n.id);
      res.falhas++;
    }
  }
  return res;
}

module.exports = { as8hLocal, MODELOS, CONFIG_PADRAO, enfileirar, lembretesAgendamento, processarFila, SimuladorWhatsApp, WhatsAppCloudApiAdaptador };
