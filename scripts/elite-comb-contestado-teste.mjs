// ============================================================
// Frota de Elite · consumo remunerado em contestação (Renan, 15/12/2026)
// Com load({contestado:true}) o Combustível do CDD Rio de Janeiro é medido,
// de abr/26 em diante, contra o Km/L remunerado médio de cada projeto no
// 1º trimestre. Roda o assets/gerot-base.js de verdade (vm), com a aba Km/L
// dublada. Sem a opção nada muda; as outras unidades nunca mudam.
// ============================================================
import fs from 'node:fs'; import vm from 'node:vm';
let ok = 0, ruim = 0;
const t = (c, m, x) => { c ? ok++ : ruim++; console.log((c ? '  ok   ' : '  ✗    ') + m + (c ? '' : '  → ' + JSON.stringify(x))); };
const perto = (a, b, tol = 0.05) => a != null && Math.abs(a - b) <= tol;
function linha(vig, proj, km, lit, rem) { const c = []; c[0] = { v: `Date(${vig.slice(0, 4)},${+vig.slice(5) - 1},1)` }; c[4] = { v: rem }; c[14] = { v: proj }; c[22] = { v: km }; c[23] = { v: lit }; return { c }; }
const ROWS = [];
const poe = (vig, proj, n, km, lit, rem) => { for (let i = 0; i < n; i++) ROWS.push(linha(vig, proj, km / n, lit / n, rem)); };
// Rio: 1º tri com o remunerado validado (ROTA 3,00 · 3,10 · 3,20 → média 3,10; AS 2,50 nos três)
poe('2026-01', 'ROTA - CGR', 10, 100000, 33000, 3.00); poe('2026-02', 'ROTA - CGR', 10, 100000, 33000, 3.10); poe('2026-03', 'ROTA - CGR', 10, 100000, 33000, 3.20);
poe('2026-01', 'AUTO SERVIÇO - CGR', 4, 20000, 8000, 2.50); poe('2026-02', 'AUTO SERVIÇO - CGR', 4, 20000, 8000, 2.50); poe('2026-03', 'AUTO SERVIÇO - CGR', 4, 20000, 8000, 2.50);
// abril em diante: o remunerado oficial sobe (ROTA 3,50 · AS 3,00) e entra a VAN, que não existia na base
poe('2026-04', 'ROTA - CGR', 10, 100000, 35000, 3.50); poe('2026-04', 'AUTO SERVIÇO - CGR', 4, 20000, 8000, 3.00); poe('2026-04', 'VAN - CGR', 2, 6000, 1000, 7.00);
poe('2026-05', 'ROTA - CGR', 10, 90000, 30000, 3.50);
// outra unidade, com o remunerado subindo do mesmo jeito: não pode mudar
poe('2026-01', 'ROTA - GRL', 5, 50000, 16000, 3.00); poe('2026-04', 'ROTA - GRL', 5, 50000, 16000, 3.50);

async function roda(opt) {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout });
  vm.runInContext('globalThis.window = globalThis;', ctx);
  const vazio = { data: [], error: null };
  const q = { select() { return q; }, eq() { return q; }, in() { return q; }, order() { return q; }, range() { return q; }, limit() { return q; }, gte() { return q; }, lte() { return q; }, maybeSingle() { return Promise.resolve({ data: null, error: null }); }, then(r) { return Promise.resolve(vazio).then(r); } };
  ctx.fetch = async () => ({ ok: false, status: 0, json: async () => [], text: async () => '' });
  ctx.supabase = { createClient: () => ({ from: () => q }) };
  ctx.document = { createElement: () => ({ remove() {} }), head: { appendChild(el) {
    const fn = (el.src.match(/responseHandler:([A-Za-z0-9_$]+)/) || [])[1];
    const aba = decodeURIComponent((el.src.match(/[?&]sheet=([^&]*)/) || [])[1] || '');
    setTimeout(() => ctx[fn] && ctx[fn]({ status: 'ok', table: { rows: aba === 'Km/L' ? ROWS : [] } }), 0);
  } } };
  vm.runInContext(fs.readFileSync(new URL('../assets/gerot-base.js', import.meta.url), 'utf8'), ctx);
  const recs = (await ctx.window.GerotBase.load(opt)).filter(r => r.field === 'comb');
  const de = (u, v) => recs.find(r => r.unit === u && r.vig === v);
  const ac = vs => ctx.window.GerotBase.acumFor(vs).filter(r => r.field === 'comb');
  return { de, ac };
}
const RIO = 'CDD RIO DE JANEIRO', GRL = 'CDD GUARULHOS';
const A = await roda({ fundir: true }), B = await roda({ fundir: true, contestado: true });

console.log('\n═══ sem a opção: o remunerado oficial, como sempre ═══');
const espOf = 100000 / 3.5 + 20000 / 3.0 + 6000 / 7.0, lit4 = 44000;
t(perto(A.de(RIO, '2026-04').atg, espOf / lit4 * 100), `Rio abr: ${(espOf / lit4 * 100).toFixed(1)}% contra o remunerado oficial`, A.de(RIO, '2026-04'));

console.log('\n═══ com contestado:true ═══');
const espVal = 100000 / 3.10 + 20000 / 2.50 + 6000 / 7.0;
t(perto(B.de(RIO, '2026-04').atg, espVal / lit4 * 100), `Rio abr: ${(espVal / lit4 * 100).toFixed(1)}% contra o remunerado do 1º tri (ROTA 3,10 · AS 2,50); a VAN, sem base, fica no do mês`, B.de(RIO, '2026-04'));
t(perto(B.de(RIO, '2026-04').real, A.de(RIO, '2026-04').real, 0.0001), 'o realizado não muda', [A.de(RIO, '2026-04').real, B.de(RIO, '2026-04').real]);
t(perto(B.de(RIO, '2026-04').real / B.de(RIO, '2026-04').meta * 100, B.de(RIO, '2026-04').atg), 'real ÷ meta = atingimento (o trio fecha)');
t(perto(B.de(RIO, '2026-05').atg, 90000 / 3.10 / 30000 * 100), 'Rio mai: mesma régua', B.de(RIO, '2026-05'));
for (const v of ['2026-01', '2026-02', '2026-03']) t(perto(B.de(RIO, v).atg, A.de(RIO, v).atg, 0.0001), `Rio ${v}: 1º trimestre igual ao oficial`, [A.de(RIO, v).atg, B.de(RIO, v).atg]);
for (const v of ['2026-01', '2026-04']) t(perto(B.de(GRL, v).atg, A.de(GRL, v).atg, 0.0001), `Guarulhos ${v}: não muda`, [A.de(GRL, v).atg, B.de(GRL, v).atg]);
const vs = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05'];
const espAc = 100000 / 3.0 + 100000 / 3.1 + 100000 / 3.2 + 3 * 20000 / 2.5 + espVal + 90000 / 3.10, litAc = 3 * 41000 + lit4 + 30000;
const acB = B.ac(vs).find(r => r.unit === RIO), acA = A.ac(vs).find(r => r.unit === RIO);
t(perto(acB.atg, espAc / litAc * 100), `Rio acumulado jan → mai: Σprevistos ÷ Σgastos = ${(espAc / litAc * 100).toFixed(1)}%`, acB.atg);
t(acB.atg > acA.atg, 'acumulado com a regra fica acima do oficial', [acA.atg, acB.atg]);
t(perto(B.ac(vs).find(r => r.unit === GRL).atg, A.ac(vs).find(r => r.unit === GRL).atg, 0.0001), 'Guarulhos acumulado: não muda');
console.log(`\n${ok} ok · ${ruim} falha(s)`); process.exit(ruim ? 1 : 0);
