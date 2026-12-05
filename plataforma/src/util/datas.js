'use strict';
// Datas ISO (AAAA-MM-DD) calculadas em UTC para evitar erros de fuso/horário de verão.
const RE = /^\d{4}-\d{2}-\d{2}$/;
const valida = s => typeof s === 'string' && RE.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && paraIso(paraData(s)) === s;
const paraData = s => new Date(s + 'T00:00:00Z');
const paraIso = d => d.toISOString().slice(0, 10);
const somarDias = (s, n) => { const d = paraData(s); d.setUTCDate(d.getUTCDate() + n); return paraIso(d); };
const diasEntre = (a, b) => Math.round((paraData(b) - paraData(a)) / 86400000); // b - a
function somarMeses(s, n) {
  const d = paraData(s), dia = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimo));
  return paraIso(d);
}
const diaSemana = s => paraData(s).getUTCDay(); // 0 = domingo
const hoje = () => paraIso(new Date(Date.now() - new Date().getTimezoneOffset() * 60000));
const br = s => (s && valida(s) ? s.split('-').reverse().join('/') : s || '');
function deBr(s) { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; }
const NOMES_DIA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
function intervalosSobrepoem(a1, a2, b1, b2) { return a1 <= b2 && b1 <= a2; }

module.exports = { valida, paraData, paraIso, somarDias, diasEntre, somarMeses, diaSemana, hoje, br, deBr, NOMES_DIA, intervalosSobrepoem };
