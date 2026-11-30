// Teste do preenchimento retroativo da gav_diario (scripts/gav-retro.mjs): as contas puras com dados
// sintéticos — disponibilidade pela foto do dia e pela reserva (ativos + eventos abertos), pneus com
// as réguas do pneusStats (aferição 30 dias, milimetragem, calibragem só com pressão, empilhadeira fora),
// mensal do Frota de Elite (de-para de unidade, OS crítica binária) e a linha montada (score, f, retro).
import { dispDia, pneusDia, mensalDe, montaDia, mesclaDia, somaD } from './gav-retro.mjs';
let ok = 0, falha = 0;
const t = (nome, cond, info) => { if (cond) ok++; else { falha++; console.log('FALHA', nome, info ?? ''); } };
const perto = (a, b) => a != null && Math.abs(a - b) < 0.05;

/* ── disponibilidade ── */
const snap = [
  { data: '2026-11-10', unidade: 'CGR', ativos: 100, indisponiveis: 4 }, { data: '2026-11-10', unidade: 'CGR', ativos: 20, indisponiveis: 0 },
  { data: '2026-11-10', unidade: 'PIR', ativos: 50, indisponiveis: 5 },
];
const ev = [
  { unidade: 'CGR', placa: 'A', data_parada: '2026-11-11', data_retorno: null },
  { unidade: 'CGR', placa: 'B', data_parada: '2026-11-05', data_retorno: '2026-11-12' },
  { unidade: 'CGR', placa: 'C', data_parada: '2026-11-13', data_retorno: null },
  { unidade: 'PIR', placa: '', data_parada: '2026-11-11', data_retorno: null },
];
let d = dispDia('2026-11-10', snap, ev);
t('disp do dia soma as linhas da unidade', perto(d.CGR, 116 / 120 * 100) && perto(d.PIR, 90), d);
d = dispDia('2026-11-12', snap, ev);
t('sem foto: ativos da última foto + eventos abertos no dia (retorno no dia não conta)', perto(d.CGR, (120 - 1) / 120 * 100) && perto(d.PIR, 100), d);
t('antes de qualquer foto não há valor', Object.keys(dispDia('2026-11-01', snap, ev)).length === 0);

/* ── pneus ── */
const I = (tireId, veiculoId, dia, menorMM, pM, pI, desv, cod = 'CGR', placa = 'PLACA1', posicao = 1) => ({ tireId, veiculoId, dataInspecao: dia + 'T12:00:00', menorMM, pressaoMedida: pM, pressaoIdeal: pI, desvioPressao: desv, _cod: cod, placa, posicao });
const M = {
  vehicles: [{ id: 1, placa: 'PLACA1', tipo: 'CAMINHAO' }, { id: 2, placa: 'PLACA2', tipo: 'CAMINHAO' }, { id: 3, placa: 'EMP0001', tipo: 'EMPILHADEIRA' }],
  tires: [{ id: 10, status: 'INSTALLED', _cod: 'CGR' }, { id: 11, status: 'INSTALLED', _cod: 'CGR' }, { id: 12, status: 'INSTALLED', _cod: 'CGR' }, { id: 13, status: 'INSTALLED', _cod: 'CGR' }],
  inspections: [
    I(10, 1, '2026-10-01', 8, 100, 100, 0, 'CGR', 'PLACA1', 1),      // bom, pressão certa
    I(10, 1, '2026-11-15', 2.5, 100, 100, 0, 'CGR', 'PLACA1', 1),    // em 15/11 a média cai para 5,25 (Regular)
    I(11, 2, '2026-11-05', 2, 80, 100, -20, 'CGR', 'PLACA2', 1),     // Recapar/Bloquear e fora da pressão
    I(12, 3, '2026-11-05', 9, 0, 0, -100, 'CGR', 'EMP0001', 1),      // empilhadeira: fora da calibragem
    I(13, 2, '2026-11-20', 1, 100, 100, 0, 'CGR', 'PLACA2', 2),      // em 20/11, 2º pneu da placa 2
  ],
};
let p = pneusDia('2026-11-04', M).CGR;
t('04/11: só o pneu de 01/10 conta', perto(p.mm, 100) && perto(p.ca, 100), p);
t('04/11: aferição vencida (34 dias) → 0%', perto(p.af, 0), p);
p = pneusDia('2026-11-10', M).CGR;
t('10/11: 3 veículos, 2 aferidos nos 30 dias', perto(p.af, 2 / 3 * 100), p);
t('10/11: milimetragem 2 de 3 pneus fora de Recapar/Bloquear', perto(p.mm, 2 / 3 * 100), p);
t('10/11: calibragem sem a empilhadeira: 1 de 2 dentro', perto(p.ca, 50), p);
p = pneusDia('2026-11-20', M).CGR;
t('20/11: média do pneu 10 (8 e 2,5 → 5,25) é Regular; 4 pneus, 2 críticos', perto(p.mm, 50), p);
t('20/11: aferição 100% (todos nos 30 dias)', perto(p.af, 100), p);
t('a inspeção depois do dia não entra', pneusDia('2026-11-19', M).CGR.mm !== p.mm);

/* ── mensal ── */
const recs = [
  { field: 'prev', unit: 'CDD RIO DE JANEIRO', vig: '2026-11', real: 92.4 },
  { field: 'stVeic', unit: 'CDD RIO DE JANEIRO', vig: '2026-11', real: 100 },
  { field: 'osCritica', unit: 'CDD RIO DE JANEIRO', vig: '2026-11', real: 2 },
  { field: 'osCritica', unit: 'CDD CUIABA', vig: '2026-11', real: 0 },
  { field: 'conf', unit: 'MACACU EMPURRADA', vig: '2026-11', real: 95 },
  { field: 'blitz', unit: 'CDD CUIABA', vig: '2026-11', real: 100 },
  { field: 'prev', unit: 'CDD RIO DE JANEIRO', vig: '2026-10', real: 70 },
  { field: 'disp', unit: 'CDD RIO DE JANEIRO', vig: '2026-11', real: 96 },
];
const m = mensalDe(recs, '2026-11');
t('de-para do nome do Elite para o código', m.CGR && m['CBA T2'] && m['MCC T1'], Object.keys(m));
t('preventivas do mês, cor da régua', m.CGR.pv.v === 92.4 && m.CGR.pv.cls === 'cr' && m.CGR.pv.f === 'mes', m.CGR.pv);
t('OS crítica binária: 2 → 0 vermelho, 0 → 100 verde', m.CGR.ck.v === 0 && m.CGR.ck.cls === 'cr' && m['CBA T2'].ck.v === 100 && m['CBA T2'].ck.cls === 'cg');
t('conformidade 95 → amarelo (100/90)', m['MCC T1'].conf.cls === 'cy');
t('outro mês não entra; disponibilidade não vem do mensal', !m.CGR.pv_out && !m.CGR.dp && !Object.values(m).some(u => Object.values(u).some(o => o.v === 70)));

/* ── linha ── */
const l = montaDia('2026-11-10', 'CGR', { disp: { CGR: 96.67 }, pneus: pneusDia('2026-11-10', M), mensal: m, ch: { CGR: { v: 90 } } });
t('linha com retro e as fontes', l.dados.retro === true && l.dados.ind.dp.f === 'retro' && l.dados.ind.pv.f === 'mes' && l.dados.ind.ch.f === 'retro', l.dados.ind);
t('score = média dos indicadores do Ranking que existem (sv, pv, dp, af, mm, ca)', perto(l.dados.score, (100 + 92.4 + 96.7 + 66.7 + 66.7 + 50) / 6), l.dados.score);
t('cor da disponibilidade (93/97)', l.dados.ind.dp.cls === 'cy');
t('checklist 90 → amarelo', l.dados.ind.ch.cls === 'cy');
t('unidade sem nada não vira linha', montaDia('2026-11-10', 'GNA', { disp: {}, pneus: {}, mensal: {}, ch: null }) === null);
const a = montaDia('2026-11-10', 'ANG', { disp: {}, pneus: { ANG: { af: 80, mm: null, ca: 90 } }, mensal: {}, ch: null });
t('ANG só pneus, sem score', a && a.dados.score === null && a.dados.ind.af && !a.dados.ind.mm && a.dados.ind.ca);
t('somaD atravessa o mês', somaD('2026-10-31', 1) === '2026-11-01' && somaD('2026-11-01', -1) === '2026-10-31');

/* ── mescla com a linha que já existe ── */
const parcial = { dia: '2026-11-10', unidade: 'CGR', dados: { ind: { ch: { v: 97, cls: 'cg', n: 0, b: [] } } } };
const mx = mesclaDia(parcial, l);
t('linha parcial (só checklist): entram os que faltam, o checklist gravado fica', mx && mx.dados.ind.ch.v === 97 && !mx.dados.ind.ch.f && mx.dados.ind.dp && mx.dados.ind.pv && mx.dados.retro === true, mx && Object.keys(mx.dados.ind));
t('score da parcial calculado com o que entrou', perto(mx.dados.score, l.dados.score), mx.dados.score);
const cheia = { dia: '2026-11-28', unidade: 'CGR', dados: { score: 88, ind: Object.fromEntries(['dp', 'pv', 'af', 'mm', 'ca', 'al', 'sv', 'se', 'cf', 'os', 'ck', 'conf', 'blz', 'fca', 'docs', 'qg', 'ch'].map(k => [k, { v: 50, cls: 'cr', n: 0, b: [] }])) } };
t('a foto de verdade não é tocada', mesclaDia(cheia, l) === null);
const semV = { dia: '2026-11-10', unidade: 'CGR', dados: { score: 70, ind: { dp: { v: null, cls: 'mut', n: 0, b: [] }, pv: { v: 60, cls: 'cr', n: 0, b: [] } } } };
const mv = mesclaDia(semV, l);
t('indicador gravado com valor fica; o vazio é preenchido; o score gravado fica', mv.dados.ind.pv.v === 60 && mv.dados.ind.dp.v === l.dados.ind.dp.v && mv.dados.score === 70);

console.log(`${ok} ok · ${falha} falha(s)`);
process.exit(falha ? 1 : 0);
