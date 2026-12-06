'use strict';
// BETA 0.6 — Ponto de integração FUTURA com indicadores de movimento comercial (ERP). Não há conexão nesta etapa:
// nenhuma API real é chamada e nenhum dado é estimado ou inventado. Quando houver documentação oficial e autorização,
// um adaptador preencherá "faixas" (por loja, dia e hora) e a agenda poderá evitar horários de maior movimento.
const ADAPTADORES = {}; // { nome: { obter(db, estabelecimentoId, inicio, fim) => [{ data, hora, indice }] } }

function obter(db, estabelecimentoId, inicio, fim) {
  const nome = null; // nenhum adaptador configurado (aguardando documentação do ERP Five)
  if (!nome || !ADAPTADORES[nome]) return { disponivel: false, origem: null, faixas: [], motivo: 'Indicadores de movimento comercial ainda não integrados (aguardando documentação oficial do ERP). A agenda não considera movimento nesta etapa.' };
  return { disponivel: true, origem: nome, faixas: ADAPTADORES[nome].obter(db, estabelecimentoId, inicio, fim) };
}
module.exports = { obter, ADAPTADORES };
