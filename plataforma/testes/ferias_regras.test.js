'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/modulos/ferias_regras');

const periodo = { id: 'p1', inicio: '2024-03-10', fim: '2025-03-09', faltas_injustificadas: 0 }; // concessivo até 09/03/2026
const base = { periodo, hoje: '2026-01-02', feriados: new Set(['2026-12-25', '2027-01-01', '2026-04-21']) };
const val = (nova, extra = {}) => R.validarProgramacao({ ...base, nova: { concordancia_fracionamento: 1, ...nova }, ...extra });

test('art. 130: dias de direito por faltas injustificadas', () => {
  for (const [f, d] of [[0, 30], [5, 30], [6, 24], [14, 24], [15, 18], [23, 18], [24, 12], [32, 12], [33, 0]]) assert.equal(R.diasDireitoPorFaltas(f), d, `faltas ${f}`);
});

test('períodos aquisitivo e concessivo', () => {
  const ps = R.periodosAquisitivos('2024-03-10', '2026-12-05');
  assert.equal(ps.length, 3);
  assert.deepEqual([ps[0].inicio, ps[0].fim, ps[0].concessivoFim], ['2024-03-10', '2025-03-09', '2026-03-09']);
  assert.equal(R.periodosAquisitivos('2024-02-29', '2025-03-01')[1].inicio, '2025-02-28');
});

test('art. 134 §3: início vedado nos 2 dias anteriores ao DSR ou feriado', () => {
  assert.match(val({ inicio: '2026-02-06', dias: 30 }).erros.join(), /134, §3º/); // sexta (domingo 2 dias depois)
  assert.match(val({ inicio: '2026-02-07', dias: 30 }).erros.join(), /134, §3º/); // sábado
  assert.equal(val({ inicio: '2026-02-02', dias: 30 }).erros.length, 0, 'segunda-feira permitida');
  const natal = R.validarProgramacao({ periodo: { id: 'p2', inicio: '2026-03-10', fim: '2027-03-09', faltas_injustificadas: 0 }, hoje: '2026-10-01', feriados: base.feriados, nova: { inicio: '2026-12-23', dias: 30 } });
  assert.match(natal.erros.join(), /feriado de 25\/12\/2026/);
});

test('art. 134 §1: fracionamento', () => {
  const ex = [{ id: 'a', periodo_id: 'p1', inicio: '2026-02-02', dias: 14, abono_dias: 0, status: 'programada', concordancia_fracionamento: 1 },
              { id: 'b', periodo_id: 'p1', inicio: '2026-02-23', dias: 10, abono_dias: 0, status: 'programada', concordancia_fracionamento: 1 }];
  assert.equal(val({ inicio: '2026-03-02', dias: 6 }, { existentes: ex, hoje: '2026-01-02' }).erros.filter(e => /134/.test(e)).length, 0, '14+10+6 válido');
  const quatro = [...ex, { id: 'c', periodo_id: 'p1', inicio: '2026-01-19', dias: 5, status: 'programada', concordancia_fracionamento: 1 }];
  assert.match(val({ inicio: '2026-03-02', dias: 1 }, { existentes: quatro }).erros.join(), /no máximo 3 períodos/);
  const dezDez = [{ id: 'a', periodo_id: 'p1', inicio: '2026-02-02', dias: 10, status: 'programada', concordancia_fracionamento: 1 },
                  { id: 'b', periodo_id: 'p1', inicio: '2026-02-16', dias: 10, status: 'programada', concordancia_fracionamento: 1 }];
  assert.match(val({ inicio: '2026-03-02', dias: 10 }, { existentes: dezDez }).erros.join(), /14 dias corridos/);
  assert.match(val({ inicio: '2026-03-02', dias: 4 }, { existentes: ex.slice(0, 1) }).erros.join(), /menos de 5 dias/);
  const semConc = R.validarProgramacao({ ...base, existentes: ex.slice(0, 1), nova: { inicio: '2026-03-02', dias: 16, concordancia_fracionamento: 0 } });
  assert.match(semConc.erros.join(), /concordância/);
});

test('art. 143: abono limitado a 1/3', () => {
  assert.match(val({ inicio: '2026-02-02', dias: 19, abono_dias: 11 }).erros.join(), /1\/3/);
  assert.equal(val({ inicio: '2026-02-02', dias: 20, abono_dias: 10 }).erros.length, 0);
});

test('arts. 135 e 145: comunicação e pagamento', () => {
  const r = val({ inicio: '2026-02-02', dias: 30 }, { hoje: '2026-01-10' });
  assert.match(r.erros.join(), /art\. 135/);
  assert.match(val({ inicio: '2026-02-02', dias: 30, aviso_em: '2026-01-02', pagamento_em: '2026-02-01' }).erros.join(), /art\. 145/);
  const ok = val({ inicio: '2026-02-02', dias: 30, aviso_em: '2026-01-02', pagamento_em: '2026-01-30' });
  assert.equal(ok.erros.length, 0);
  assert.equal(ok.calculado.comunicarAte, '2026-01-03');
  assert.equal(ok.calculado.pagarAte, '2026-01-31');
});

test('art. 137: término após o concessivo é impedimento', () => {
  assert.match(val({ inicio: '2026-02-23', dias: 30 }).erros.join(), /pagamento em dobro/);
});

test('período comercial crítico é só alerta; ausência coincidente exige revisão', () => {
  const r = val({ inicio: '2026-02-02', dias: 30 }, { periodosCriticos: [{ nome: 'Carnaval (teste)', inicio: '2026-02-14', fim: '2026-02-17' }], ausencias: [{ tipo: 'licenca', inicio: '2026-02-10', fim: '2026-02-11' }] });
  assert.equal(r.erros.length, 0);
  assert.match(r.alertas.join(), /crítico/);
  assert.match(r.revisao.join(), /licenca|licença/);
});

test('última data segura e nível de alerta', () => {
  const info = R.ultimaDataSegura(periodo, [], { hoje: '2025-12-01', feriados: base.feriados });
  assert.equal(info.inicio, '2026-02-02'); // 09/03/2026 − 29 dias = domingo 08/02 → segunda anterior
  assert.equal(info.comunicarAte, '2026-01-03');
  assert.equal(R.nivelAlertaVencimento(info).cor, 'laranja');
  assert.equal(R.nivelAlertaVencimento({ ...info, diasAteComunicacao: 20 }).cor, 'vermelho');
  assert.equal(R.nivelAlertaVencimento({ ...info, diasAteComunicacao: 170 }).cor, 'azul');
  assert.equal(R.nivelAlertaVencimento({ ...info, diasAteComunicacao: 400 }), null);
  assert.equal(R.nivelAlertaVencimento({ ...info, diasAteVencimento: -1 }).faixa, 'vencido');
  const parcial = R.ultimaDataSegura(periodo, [{ periodo_id: 'p1', dias: 20, abono_dias: 0, status: 'gozada' }], { hoje: '2025-12-01' });
  assert.equal(parcial.saldo, 10);
});
