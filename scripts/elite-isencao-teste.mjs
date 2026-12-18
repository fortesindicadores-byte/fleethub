// ============================================================
// Frota de Elite · isenções gravadas no banco (Renan, 18/12/2026, pleito de Pelotas)
// Placa na tabela elite_isencao conta SEM desconto no indicador e na vigência dela.
// Roda o assets/gerot-base.js de verdade (vm) com o banco dublado; placas fictícias.
// ============================================================
import fs from 'node:fs'; import vm from 'node:vm';
let ok = 0, ruim = 0;
const t = (c, m, x) => { c ? ok++ : ruim++; console.log((c ? '  ok   ' : '  ✗    ') + m + (c ? '' : '  → ' + JSON.stringify(x))); };
const civf = (pl, desc) => ({ 'Transportador': 'CONLOG', 'Filial Freightech': 'CDD PELOTAS', 'Veículo': pl, 'Projeto': 'ROTA', 'Status': desc ? 'Não Realizado' : 'Aprovado', 'Desconto Total': desc });
const ROWS = [civf('AAA1B11', 0), civf('AAA1B12', 0), civf('AAA1B13', 0), civf('XYZ1234', 350), civf('QWE5R67', 350)];
const ST = [{ 'Período': 46357, 'Filial Freightech': 'CDD PELOTAS', 'Placa Freightech': 'XYZ1234', 'Projeto': 'ROTA', 'Desconto': 500 }, { 'Período': 46357, 'Filial Freightech': 'CDD PELOTAS', 'Placa Freightech': 'AAA1B11', 'Projeto': 'ROTA', 'Desconto': 0 }];
async function roda(isenc) {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout });
  vm.runInContext('globalThis.window = globalThis;', ctx);
  const from = tb => { const f = {}; const q = { select() { return q; }, eq(k, v) { f[k] = v; return q; }, in() { return q; }, order() { return q; }, range() { return q; }, limit() { return q; }, gte() { return q; }, lte() { return q; },
    maybeSingle() { return Promise.resolve({ data: null, error: null }); },
    then(a, b) { let data = [];
      if (tb === 'elite_snapshot' && f.escopo === 'mes') data = [{ indicador: 'civf', vigencia: '12/2026', data: ROWS }, { indicador: 'stress-test-frota', vigencia: '12/2026', data: ST }];
      if (tb === 'elite_isencao') { if (isenc === 'sem') return Promise.resolve({ data: null, error: { message: 'relation elite_isencao does not exist' } }).then(a, b); data = isenc; }
      return Promise.resolve({ data, error: null }).then(a, b); } }; return q; };
  ctx.fetch = async () => ({ ok: false, status: 0, json: async () => [], text: async () => '' });
  ctx.supabase = { createClient: () => ({ from }) };
  ctx.document = { createElement: () => ({ remove() {} }), head: { appendChild(el) { const fn = (el.src.match(/responseHandler:([A-Za-z0-9_$]+)/) || [])[1]; setTimeout(() => ctx[fn] && ctx[fn]({ status: 'ok', table: { rows: [] } }), 0); } } };
  vm.runInContext(fs.readFileSync(new URL('../assets/gerot-base.js', import.meta.url), 'utf8'), ctx);
  const recs = await ctx.window.GerotBase.load({ fundir: true });
  return f => (recs.find(r => r.field === f && r.unit === 'CDD PELOTAS' && r.vig === '2026-12') || {}).atg;
}
const A = await roda([]), B = await roda([{ indicador: 'civf', id: 'XYZ-1234', de: '2026-12', ate: '2026-12' }, { indicador: 'civf', id: 'QWE5R67', de: '2026-12', ate: null }]);
const C = await roda('sem'), D = await roda([{ indicador: 'civf', id: 'XYZ1234', de: '2027-01', ate: null }]), E = await roda([{ indicador: 'stress-test-frota', id: 'XYZ1C34', de: '2026-12', ate: '2026-12' }]);
t(Math.abs(A('civf') - 60) < 0.01, 'sem isenção: 3 de 5 sem desconto = 60%', A('civf'));
t(Math.abs(B('civf') - 100) < 0.01, 'as duas placas do pleito isentas: 100% (placa com traço e grafia antiga casam pela Mercosul)', B('civf'));
t(Math.abs(C('civf') - 60) < 0.01, 'tabela ausente no banco: nada muda', C('civf'));
t(Math.abs(D('civf') - 60) < 0.01, 'isenção de outra vigência não vale', D('civf'));
t(Math.abs(E('stVeic') - 100) < 0.01 && Math.abs(E('civf') - 60) < 0.01, 'isenção do Stress Test (placa Mercosul) não mexe no CIVF', [E('stVeic'), E('civf')]);
console.log(`\n${ok} ok · ${ruim} falha(s)`); process.exit(ruim ? 1 : 0);
