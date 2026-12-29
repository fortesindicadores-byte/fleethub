// Scorecard: os cards de DPO, pneus (saúde, pressão, aferições) e FCA seguem o filtro de vigência.
// Roda as funções DO PRÓPRIO scorecard/index.html em node:vm (extraídas pelo nome) com dados montados.
// Uso: node scripts/scorecard-periodo-teste.mjs
import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync(new URL('../scorecard/index.html', import.meta.url), 'utf8');
function fn(nome) {               // extrai "function nome(...){...}" casando chaves
  const i = html.indexOf('function ' + nome + '('); if (i < 0) throw new Error('sem ' + nome);
  let j = html.indexOf('{', i), d = 0;
  for (let k = j; k < html.length; k++) { const c = html[k]; if (c === '{') d++; else if (c === '}') { d--; if (!d) return html.slice(i, k + 1); } }
}
const linha = n => { const m = html.match(new RegExp('const ' + n + '=[^\\n]+')); return m[0]; };
const ctx = { console, Date, Set, Math, JSON, XPANEL: {} };
vm.createContext(ctx);
vm.runInContext([linha('MESES'), linha('UNI2COD'), linha('UNI2DPO'), linha('UNI2CONLOG'),
  fn('conlogMes'), fn('conlogU'), fn('compDPO'), fn('dpoSemDe'), fn('dpoNotaU'), fn('fcaSplitP'),
  'globalThis.T={conlogMes,conlogU,compDPO,dpoSemDe,dpoNotaU,fcaSplitP};'].join('\n'), ctx);
const T = ctx.T;
let ok = 0, falha = 0;
const conf = (nome, cond, extra = '') => { if (cond) { ok++; console.log('ok   ', nome); } else { falha++; console.log('FALHA', nome, extra); } };
const vk = (y, m) => y * 100 + m;

// ── pneus: PIR com inspeções em jun e jul/2026 ──
const ins = [];
const add = (dia, placa, tireId, mm, dsv) => ins.push({ unidade: 'PIR', placa, veiculoId: placa === 'PAL1' ? 99 : 1, dataInspecao: dia + 'T12:00:00Z', tireId, menorMM: mm, pressaoIdeal: 100, pressaoMedida: dsv === -100 ? 0 : 100 + dsv, desvioPressao: dsv });
add('2026-06-05', 'AAA1', 't1', 8, 5);  add('2026-06-05', 'AAA1', 't2', 2, 30);   // jun: 1 bom de 2, 1 calibrado de 2
add('2026-06-20', 'AAA1', 't2', 5, 0);                                              // última medida de t2 em jun: bom e calibrado
add('2026-07-10', 'AAA1', 't1', 3, 20); add('2026-07-10', 'AAA1', 't2', 7, 0);      // jul: 1 bom de 2, 1 calibrado de 2
add('2026-06-25', 'AAA1', 't1', 8, -100);                                           // só sulco (pressão 0): não conta na calibragem
add('2026-06-05', 'PAL1', 'p1', 1, 50);                                             // paleteira: fora
const mes = T.conlogMes({ vehicles: [{ id: 1, tipo: 'CAMINHAO' }, { id: 99, tipo: 'PALETEIRA ELETRICA' }], inspections: ins });
const jun = mes.PIR[vk(2026, 5)], jul = mes.PIR[vk(2026, 6)];
conf('jun: última medida de cada pneu no mês (2 de 2 bons)', jun.tBom === 2 && jun.tTot === 2, JSON.stringify(jun));
conf('jun: pressão 2 de 2 calibrados', jun.pOk === 2 && jun.pTot === 2, JSON.stringify(jun));
conf('jul: 1 de 2 bons, 1 de 2 calibrados', jul.tBom === 1 && jul.tTot === 2 && jul.pOk === 1 && jul.pTot === 2, JSON.stringify(jul));
conf('paleteira fora da conta', !Object.values(mes.PIR).some(o => o.tTot > 2), JSON.stringify(mes.PIR));
conf('aferição jun: última inspeção 20/06, fim do mês 30/06 → ok', jun.aOk === 1 && jun.aTot === 1, JSON.stringify(jun));
conf('aferição jul: última 10/07, fim 31/07 → 21 dias, ok', jul.aOk === 1 && jul.aTot === 1, JSON.stringify(jul));
const ago = mes.PIR[vk(2026, 7)];
conf('aferição ago: última 10/07 → mais de 30 dias no fim de agosto, vencida', ago && ago.aOk === 0 && ago.aTot === 1, JSON.stringify(ago));
ctx.XPANEL.conlog = { snap: { PIR: { saude: 11, pressao: 22, afer: 33 } }, mes };
const P = 'PIRAI EMPURRADA';
conf('card Saúde só jun = 100%', T.conlogU([P], 'saude', new Set([vk(2026, 5)])) === 100);
conf('card Saúde só jul = 50%', T.conlogU([P], 'saude', new Set([vk(2026, 6)])) === 50);
conf('card Saúde jun+jul = 75% (pneu-mês somado, não média)', T.conlogU([P], 'saude', new Set([vk(2026, 5), vk(2026, 6)])) === 75);
conf('cache antigo sem "mes" cai na foto de hoje', (() => { ctx.XPANEL.conlog = { PIR: { saude: 11 } }; const v = T.conlogU([P], 'saude', new Set([vk(2026, 5)])); ctx.XPANEL.conlog = { snap: {}, mes }; return v === 11; })());

// ── DPO por semestre ──
const rows = [['Unidade', '1H26', '2H26'], ['PIR', 'Nível 2', 'Nível 4'], ['BLC', 'Nível 3', ''], ['CBA T1', '', 'Nível 1']];
ctx.XPANEL.dpo = T.compDPO(rows);
conf('DPO PIR em jun/26 = 1H26 (Nível 2 → 60)', T.dpoNotaU([P], 2026, 5) === 60);
conf('DPO PIR em ago/26 = 2H26 (Nível 4 → 100)', T.dpoNotaU([P], 2026, 7) === 100);
conf('DPO BLC em ago/26 sem auditoria no 2H = continua 1H26 (80)', T.dpoNotaU(['CDD CAMBORIU'], 2026, 7) === 80);
conf('DPO CBA T1 em jun/26 sem auditoria no 1H = sem nota', T.dpoNotaU(['CUIABA EMPURRADA'], 2026, 5) === null);
conf('semestre do período: jul/26 → 2H26', (T.dpoSemDe(2026, 6) || {}).sem === '2H26');
conf('aba sem semestre no cabeçalho cai na regra antiga', (() => { ctx.XPANEL.dpo = T.compDPO([['Unidade', 'Auditoria'], ['PIR', 'Nível 3']]); return T.dpoNotaU([P], 2026, 5) === 80; })());

// ── FCA por período ──
const recs = [
  { k: vk(2026, 0), full: 'PIR', cod: 'PIR', concl: 'C', venc: false },
  { k: vk(2026, 5), full: 'PIR', cod: 'PIR', concl: 'N', venc: true },
  { k: vk(2026, 6), full: 'PIR', cod: 'PIR', concl: 'C', venc: false },
  { k: vk(2026, 6), full: 'CBA T1 WH', cod: 'CBA', concl: 'C', venc: false },
  { k: vk(2026, 6), cod: 'CBA', concl: 'N', venc: true },             // registro da aba antiga: casa pelo código-base
];
const jj = T.fcaSplitP(recs, new Set([vk(2026, 5), vk(2026, 6)]), [P]);
conf('FCA PIR jun+jul: janeiro fica fora (2 FCAs, 50% concluído)', jj.concl === 50 && jj.prazo === 50, JSON.stringify(jj));
const wh = T.fcaSplitP(recs, new Set([vk(2026, 6)]), ['CUIABA']);
conf('FCA CUIABA (WH) jul: casa CBA T1 WH do banco e CBA da aba antiga', wh.concl === 50, JSON.stringify(wh));
const emp = T.fcaSplitP(recs, new Set([vk(2026, 6)]), ['CUIABA EMPURRADA']);
conf('FCA CUIABA EMPURRADA jul: não pega o CBA T1 WH', emp.concl === 0, JSON.stringify(emp));

// ── maior evolução T1 e T2: período filtrado contra o anterior com o mesmo nº de meses ──
{
  const els = {};
  const SC = { 'PIRAI EMPURRADA': { 202607: 80, 202608: 90 }, 'MACACU EMPURRADA': { 202607: 85, 202608: 87 },
    'CDD PELOTAS': { 202607: 70, 202608: 75 }, 'CDD GUARULHOS': { 202607: 92, 202608: 90 }, 'CUIABA': { 202608: 60 } };
  const c2 = { console, Set, Math, Number, isFinite,
    document: { getElementById: id => (els[id] = els[id] || { textContent: '', style: {}, title: '' }) } };
  vm.createContext(c2);
  vm.runInContext([fn('n1'), html.match(/const UNI_T1=[^\n]+/)[0], fn('evoLista'), fn('heroEvolucao'),
    'globalThis.H={heroEvolucao,setT:(o,f)=>{globalThis.ICS=o;globalThis.SC=f;}};',
    'function vigKeyN(d){return d.k;}', 'function vigLbl(d){return String(d.k);}',
    'function unitScores(u,keys){const ks=[...keys];const v=ks.map(k=>(SC[u]||{})[k]).filter(x=>x!=null);return {v:v.length?v.reduce((a,b)=>a+b,0)/v.length:null};}',
    'function scoreFromNotes(n){return n.v;}'].join('\n'), c2);
  c2.H.setT([{ vigD: { k: 202607 } }, { vigD: { k: 202608 } }], SC);
  const rk = Object.keys(SC).map(uni => ({ uni, score: SC[uni][202608] }));
  c2.H.heroEvolucao(rk, [{ k: 202608 }]);
  conf('T1: Piraí +10,0 (Cuiabá sem ago-1 fica fora)', els['h-evo1'].textContent === 'PIRAI EMPURRADA · +10,0', els['h-evo1'].textContent);
  conf('T2: Pelotas +5,0 (Guarulhos caiu)', els['h-evo2'].textContent === 'CDD PELOTAS · +5,0', els['h-evo2'].textContent);
  c2.H.heroEvolucao(rk, [{ k: 202607 }]);
  conf('sem mês anterior com dado → traço', els['h-evo1'].textContent === '—' && els['h-evo2'].textContent === '—', els['h-evo1'].textContent);
  // todas as vigências marcadas (sem período anterior): último mês contra o primeiro
  const rkJan = Object.keys(SC).map(uni => ({ uni, score: 0 }));
  c2.H.heroEvolucao(rkJan, [{ k: 202607 }, { k: 202608 }]);
  conf('janela inteira: T1 Piraí +10,0 (ago contra jul)', els['h-evo1'].textContent === 'PIRAI EMPURRADA · +10,0', els['h-evo1'].textContent);
  conf('janela inteira: T2 Pelotas +5,0', els['h-evo2'].textContent === 'CDD PELOTAS · +5,0', els['h-evo2'].textContent);
  conf('janela inteira: a dica diz o que comparou', /202608 contra 202607/.test(els['h-evo1'].title), els['h-evo1'].title);
}
// ── ANHANGUERA no Scorecard (Renan, 29/12/2026): preventivas por mês, consumo da Seara e a linha de IC dela ──
{
  const c2 = { console, Date, Set, Map, Math, JSON, Object, String, Number, isFinite, parseFloat, XPANEL: {}, ICS: [] };
  vm.createContext(c2);
  const bloco = n => { const i = html.indexOf('const ' + n + '='); return html.slice(i, html.indexOf('\n', i)); };
  vm.runInContext([linha('MESES'), linha('UNI2COD'), linha('UNI2CONLOG'), bloco('ANG_UNI'), bloco('ANG_PREV'), bloco('_angP'), bloco('IC_ORDEM'), bloco('IC_PESOS'),
    fn('NK'), fn('vigKeyN'), fn('projMatchUni'), fn('kmlAtt'), fn('rlAtt'), fn('conlogU'), fn('angPrevMes'), fn('angCombRows'), fn('angICS'),
    'globalThis.A={angPrevMes,angCombRows,angICS,kmlAtt,rlAtt,projMatchUni,_angP,set(x){XPANEL=x.XPANEL;ICS=x.ICS;}};'].join('\n'), c2);
  const A = c2.A;
  // 2 veículos. Montadora: P1 em 10/09 (vale 365 dias). Frio: P1 em 05/09 (vale até 04/12), P2 em 20/10 (vale até 18/01)
  const pm = A.angPrevMes(['AAA1B11', 'AAA2B22'], [{ placa: 'AAA1B11', escopo: 'montadora', data: '2026-09-10' }, { placa: 'AAA1B11', escopo: 'frio', data: '2026-09-05' }, { placa: 'AAA2B22', escopo: 'frio', data: '2026-10-20' }], '2026-12-22');
  conf('Anhanguera · preventivas: ago 0% · set 50% · out e nov 75% · dez (hoje) 50%', pm['2026-08'] === 0 && pm['2026-09'] === 50 && pm['2026-10'] === 75 && pm['2026-11'] === 75 && pm['2026-12'] === 50, JSON.stringify(pm));
  conf('Anhanguera · preventivas: nada antes de ago/26 nem depois do mês corrente', !pm['2026-07'] && !pm['2027-01'] && Object.keys(pm).length === 5, Object.keys(pm).join());
  conf('placa antiga vira Mercosul para casar (ABC1234 → ABC1C34)', A._angP('abc-1234') === 'ABC1C34' && A._angP('ABC1C34') === 'ABC1C34');
  // consumo: 2 placas em nov/26, 1.000 km cada; uma faz 4,0 (rem 4,0) e a outra 2,5 (rem 4,0)
  const comb = { cols: ['a', 'b', 'c', 'd', 'Placa', 'Mês Inicio', 'Ano Inicio', 'Modelo', 'i', 'j', 'Km Rodado', 'Qtd Total', 'm', 'TOTAS R$'], rows: [[0, 0, 0, 0, 'AAA1B11', 'novembro', 2026, 'VW', 0, 0, 1000, 250, 0, 1750], [0, 0, 0, 0, 'AAA2B22', 'novembro', 2026, 'VW', 0, 0, 1000, 400, 0, 3200], [0, 0, 0, 0, 'AAA2B22', 'novembro', 2026, 'VW', 0, 0, 0, 10, 0, 70]] };
  const brem = { cols: ['Vigência', 'b', 'c', 'Placa', ...Array(11).fill('x'), 'KmPorLitro', 'q', 'PrecoDiesel'], rows: [['10/2026', 0, 0, 'AAA1B11', ...Array(11).fill(0), 4, 0, 7], ['11/2026', 0, 0, 'AAA2B22', ...Array(11).fill(0), 4, 0, 7]] };
  const rows = A.angCombRows(comb, brem);
  conf('Anhanguera · consumo: 2 linhas (sem km fica fora), no projeto da Seara e no mês certo', rows.length === 2 && rows.every(r => r.vk === 2026 * 100 + 10 && /ANG$/.test(r.proj)), JSON.stringify(rows));
  conf('placa sem a tabela no mês usa a do mês anterior', rows[0].remKmL === 4 && rows[0].rp === 7);
  A.set({ XPANEL: { kmlEf: rows.concat([{ vk: 2026 * 100 + 10, proj: 'ROTA - CGR', km: 5000, lit: 5000, remKmL: 3, tot: 1, rp: 6 }]), conlog: { mes: { ANG: { [2026 * 100 + 10]: { aOk: 8, aTot: 10 } } } } }, ICS: [{ vigD: new Date(2026, 10, 1), unidade: 'CDD PELOTAS' }, { vigD: new Date(2026, 9, 1), unidade: 'CDD PELOTAS' }] });
  const uf = o => A.projMatchUni('ANHANGUERA', o.proj), k = A.kmlAtt(new Set([2026 * 100 + 10]), uf), rl = A.rlAtt(new Set([2026 * 100 + 10]), uf);
  conf('Anhanguera · Km/L: 2.000 km ÷ 650 L = 3,08 contra 4,0 = 76,9% (a ROTA - CGR não entra)', Math.abs(k - 2000 / 650 / 4 * 100) < 1e-9, String(k));
  conf('Anhanguera · R$/L: 4.950 ÷ 650 = 7,62 contra 7,00 = 108,8%', Math.abs(rl - 4950 / 650 / 7 * 100) < 1e-9, String(rl));
  conf('Goiânia casa o projeto escrito GOI (DRE e Km/L) e o escrito GNA (Dispersão do banco)', A.projMatchUni('CDD GOIANIA', 'AUTO SERVIÇO - GOI') && A.projMatchUni('CDD GOIANIA', 'AUTO SERVIÇO - GNA') && !A.projMatchUni('CDD GOIANIA', 'ROTA - CGR') && !A.projMatchUni('CDD GUARULHOS', 'AUTO SERVIÇO - GOI'));
  conf('a ROTA - CGR não é da Anhanguera e a Seara não é do Rio', !A.projMatchUni('ANHANGUERA', 'ROTA - CGR') && !A.projMatchUni('CDD RIO DE JANEIRO', 'DISTRIBUIÇÃO URBANA - ANG'));
  const ics = A.angICS({ disp: { '2026-11': 74, '2026-10': 80 }, prev: { '2026-11': 52 }, comb: rows });
  const nov = ics.find(o => o.vigD.getMonth() === 10), out = ics.find(o => o.vigD.getMonth() === 9);
  // nov: disp 74 (20) · prev 52 (15) · comb 76,9 (10) · pneus 80 (10) → (14,8 + 7,8 + 7,69 + 8) ÷ 55
  conf('Anhanguera · linha de IC de nov: pontuação pela média ponderada dos ICs que ela tem', nov && nov.unidade === 'ANHANGUERA' && Math.abs(nov.pont - (0.2 * 74 + 0.15 * 52 + 0.1 * (2000 / 650 / 4 * 100) + 0.1 * 80) / 0.55) < 1e-6 && nov.ic[0] === 0.74 && nov.ic[1] === 0.52 && nov.ic[4] == null, JSON.stringify(nov));
  conf('Anhanguera · out: só a disponibilidade → pontuação 80', out && Math.abs(out.pont - 80) < 1e-9 && out.ic[1] == null, JSON.stringify(out));
  conf('Anhanguera · sem dado nenhum não vira linha', A.angICS({ disp: {}, prev: {}, comb: [] }).length === 0 && A.angICS(null).length === 0);
}
console.log(`\n${ok} ok · ${falha} falha(s)`);
process.exit(falha ? 1 : 0);
