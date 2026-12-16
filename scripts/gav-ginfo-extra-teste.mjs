import { montaExtras, horas, quartil } from './gav-ginfo-extra.mjs';
const o = montaExtras({
  resFilial: [{ Filial: 'CDD FLORIANOPOLIS', 'Status LO': 'OK', 'Status AF': 'OK', 'Documentos Vencidos': 2, 'Vencendo 120 dias': 3 }, { Filial: 'PIRAI EMPURRADA', 'Status LO': 'Vencido', 'Status AF': 'OK' }, { Filial: 'CUIABA' , 'Status LO':'OK','Status AF':'OK'}],
  resCdf: [{ Filial: 'CDD FLORIANOPOLIS', MTR: 3, NF: 1, CDF: 2, 'CDF PENDENTE': 1 }],
  indFilial: [{ Filial: 'CDD FLORIANOPOLIS', 'Indisp. Total': 0.2, '% Telemetria': 0.1, '% Manutencao': 0.01, '% Stress Test': 0.09 }, { Filial: 'PIRAI EMPURRADA', 'Indisp. Total': 0.03, '% Telemetria': 0 }, { Filial: 'CDI MACACU', 'Indisp. Total': 0.1 }, { Filial: 'MACACU EMPURRADA', 'Indisp. Total': 0.15 }],
  indPlacas: [{ Filial: 'CDD FLORIANOPOLIS', Placa: 'AAA1A11', Projeto: 'ROTA', 'Tipo Veículo': 'TRUCK', 'Stress Test': 'NOK', 'Horas Manutenção': '12:30:00', 'Dias Sem Telemetria': 5, 'Indisp. Total': 0.4 }, { Filial: 'CDD FLORIANOPOLIS', Placa: 'BBB2B22', Projeto: 'ROTA', 'Indisp. Total': 0, 'Dias Sem Telemetria': 0 }],
  disp: [{ Filial: 'CDD FLORIANOPOLIS', 'MTTR Veículos': '04:30:00', 'MTBF Veículos': '120:00:00' }, { Filial: 'PIRAI EMPURRADA', 'MTTR Veículos': 0.1, 'MTBF Veículos': 1.5 }, { Filial: 'CDI MACACU', 'MTTR Veículos': '02:00:00', 'MTBF Veículos': '200:00:00' }, { Filial: 'CDD PELOTAS', 'MTTR Veículos': '08:00:00', 'MTBF Veículos': '50:00:00' }],
  sla: [{ Filial: 'CDD FLORIANOPOLIS', 'SLA Atendimento': 0.8 }] });
let ok = 0, f = 0; const t = (c, n, x) => { if (c) ok++; else { f++; console.log('✗', n, JSON.stringify(x)); } };
t(o.FLP.res.v === 3 && o.FLP.res.b.length === 3 && o.FLP.res.cls === 'cr', 'resíduos FLP: 2 vencidos + 1 CDF = 3, e a linha de a vencer', o.FLP.res);
t(o.PIR.res.v === 1 && o['CBA T1 WH'].res.v === 0 && o['CBA T1 WH'].res.cls === 'cg', 'LO vencida conta 1; sem pendência = 0 verde', [o.PIR.res, o['CBA T1 WH'].res]);
t(o.FLP.ig.v === 20 && o.FLP.ig.b.length === 1 && o.FLP.ig.b[0]['Horas manutenção'] === 12.5 && o.FLP.ig.ab.tel === 10, 'Indisp. Ginfo FLP 20% com a placa e a abertura', o.FLP.ig);
t(o.FLP.ig.m != null && o.FLP.ig.cls === 'cr' && o.PIR.ig.cls === 'cg', 'meta pelo quartil das unidades: FLP fora, PIR dentro', [o.FLP.ig.m, o.PIR.ig]);
t(o.FLP.tel.v === 10 && o.FLP.tel.b[0]['Dias sem telemetria'] === 5 && o.PIR.tel.cls === 'cg', 'telemetria', o.FLP.tel);
t(o.FLP.mttr.v === 4.5 && o.FLP.mtbf.v === 120 && o.PIR.mttr.v === 2.4 && o.PIR.mtbf.v === 36, 'MTTR e MTBF em horas (hh:mm:ss e fração de dia)', [o.FLP, o.PIR.mttr, o.PIR.mtbf]);
t(o.FLP.sla.v === 80 && o.FLP.sla.cls === 'cg', 'SLA de atendimento', o.FLP.sla);
t(horas('01:30:00') === 1.5 && quartil([1, 2, 3, 4], 0.25) === 1.75, 'horas e quartil', null);
console.log(`${ok} ok · ${f} falha(s)`);
