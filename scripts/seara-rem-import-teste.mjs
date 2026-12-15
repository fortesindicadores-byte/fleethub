/* Seara · km remunerado importado (Renan, 15/12/2026: "Quero importar, mais fácil").
   O shim gviz-cache.js serve as três consultas da aba `Remunerado` com o mês da tabela
   `seara_remunerado` (importação) no lugar do mês da aba; mês só da aba continua.
   Chromium com o Supabase dublado: aba jan→out/26, importação com out (substitui) e nov (novo).
   Uso: node scripts/seara-rem-import-teste.mjs */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let ok = 0, falhas = 0;
const t = (c, m, extra) => { console.log((c ? '  ✔ ' : '  ✘ ') + m + (c || extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 300))); c ? ok++ : falhas++; };
const WB = '1Rlwc0MZiupQI38gSN8VyBq_zMADgX9R_ZbfygNP-OXE';
const K = { placa: WB + '|s=Remunerado|g=|q=select A, B, D|h=1', km: WB + '|s=Remunerado|g=|q=select A, sum(D) group by A|h=', cte: WB + '|s=Remunerado|g=|q=select A, sum(C) group by A|h=' };
const url = (tq, h) => `https://docs.google.com/spreadsheets/d/${WB}/gviz/tq?sheet=Remunerado&tq=${encodeURIComponent(tq)}${h ? '&headers=1' : ''}&tqx=out:json`;

// a aba: 3 placas por mês, jan→out/26
const PL = ['AAA1A11', 'BBB2B22', 'CCC3C33'];
function fixtures(tipoVig) {
  const vig = m => tipoVig === 'date' ? `2026-${String(m).padStart(2, '0')}-01` : `${String(m).padStart(2, '0')}/2026`;
  const placa = [], km = [], cte = []; let n = 0;
  for (let m = 1; m <= 10; m++) { PL.forEach((p, i) => placa.push({ linha: ++n, vig: vig(m), placa: p, km: 1000 * (i + 1) })); km.push({ linha: m, vig: vig(m), s: 6000 }); cte.push({ linha: m, vig: vig(m), s: 90 }); }
  const cV = { i: 0, label: 'Vigência', col: 'vig', tipo: tipoVig };
  const base = [
    { slug: 'seara_rem_placa', gviz_chave: K.placa, colunas: [cV, { i: 1, label: 'Placa', col: 'placa', tipo: 'string' }, { i: 2, label: 'KM', col: 'km', tipo: 'number' }], linhas: placa.length, erro: null, carregado_em: new Date().toISOString() },
    { slug: 'seara_rem_vig', gviz_chave: K.km, colunas: [cV, { i: 1, label: 'sum KM', col: 's', tipo: 'number' }], linhas: 10, erro: null, carregado_em: new Date().toISOString() },
    { slug: 'seara_rem_cte_vig', gviz_chave: K.cte, colunas: [cV, { i: 1, label: 'sum CT-e', col: 's', tipo: 'number' }], linhas: 10, erro: null, carregado_em: new Date().toISOString() },
  ];
  return { base, tabs: { sh_seara_rem_placa: placa, sh_seara_rem_vig: km, sh_seara_rem_cte_vig: cte } };
}
// a importação: outubro com DUAS placas (uma saiu, valores novos) e novembro novo; uma linha de outra unidade fica fora
const IMP = [
  { unidade: 'ANG', vigencia: '2026-10', placa: 'AAA1A11', placa_origem: 'AAA1A11', cte: 40, km: 1500 },
  { unidade: 'ANG', vigencia: '2026-10', placa: 'DDD4D44', placa_origem: 'DDD4444', cte: 35, km: 2500 },
  { unidade: 'ANG', vigencia: '2026-11', placa: 'AAA1A11', placa_origem: 'AAA1A11', cte: 50, km: 1700 },
  { unidade: 'ANG', vigencia: '2026-11', placa: 'BBB2B22', placa_origem: 'BBB2B22', cte: 60, km: 2300 },
];

const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/__min.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(MIN); }
  const f = path.join(RAIZ, u);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(fs.readFileSync(f));
}).listen(0);
const PORT = srv.address().port;
const MIN = `<!doctype html><meta charset="utf-8"><script src="/assets/gviz-cache.js?v=t"></script><script>
window.le = async u => { const txt = await (await fetch(u + '&t=' + Date.now())).text(); return JSON.parse(txt.match(/setResponse\\(([\\s\\S]*)\\);?$/)[1]); };
</script>`;
const json = (b, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(b) });
const nav = await chromium.launch({ executablePath: process.env.PW_CHROME || '/opt/pw-browsers/chromium' });
async function abre({ tipoVig = 'string', imp = IMP, semTabela = false, desliga = false } = {}) {
  const fx = fixtures(tipoVig);
  const ctx = await nav.newContext({ serviceWorkers: 'block' });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', e => erros.push(e.message));
  let google = 0;
  if (desliga) await pg.addInitScript(() => { window.__searaRemBanco = false; });
  await pg.route('**/docs.google.com/**', r => { google++; r.abort(); });
  await pg.route('**/*.supabase.co/**', r => {
    const u = new URL(r.request().url()); const tab = u.pathname.split('/').pop();
    const de = +((r.request().headers()['range'] || '0-999').split('-')[0]);
    const pag = rows => de > 0 ? [] : rows;
    if (tab === 'sh_base') return r.fulfill(json(fx.base));
    if (fx.tabs[tab]) return r.fulfill(json(pag(fx.tabs[tab])));
    if (tab === 'seara_remunerado') return semTabela ? r.fulfill(json({ code: 'PGRST205', message: 'Could not find the table' }, 404)) : r.fulfill(json(pag(imp)));
    return r.fulfill(json([]));
  });
  await pg.goto(`http://127.0.0.1:${PORT}/__min.html`);
  const le = async (tq, h) => (await pg.evaluate(u => window.le(u), url(tq, h))).table.rows.map(r => r.c.map(c => c && c.v));
  return { ctx, pg, erros, google: () => google, le };
}
const vk = v => { let m = String(v).match(/Date\((\d+),(\d+)/); if (m) return m[1] + '-' + String(+m[2] + 1).padStart(2, '0'); m = String(v).match(/^(\d{2})\/(\d{4})$/); return m ? m[2] + '-' + m[1] : String(v); };

for (const tipoVig of ['string', 'date']) {
  console.log(`═══ aba com a vigência em ${tipoVig === 'date' ? 'data' : 'texto MM/AAAA'} ═══`);
  const { ctx, erros, google, le, pg } = await abre({ tipoVig });
  const pl = await le('select A, B, D', true), km = await le('select A, sum(D) group by A'), ct = await le('select A, sum(C) group by A');
  t(!erros.length && google() === 0, 'sem erro de página e sem pedido ao Google', erros);
  const de = (rows, v) => rows.filter(r => vk(r[0]) === v);
  t(de(pl, '2026-09').length === 3 && de(pl, '2026-01').length === 3, 'mês só da aba continua como está (set/26 com as 3 placas)');
  const out = de(pl, '2026-10');
  t(out.length === 2 && out.some(r => r[1] === 'AAA1A11' && r[2] === 1500) && out.some(r => r[1] === 'DDD4444' && r[2] === 2500), 'out/26: a importação substitui o mês inteiro (2 placas, a placa como veio no arquivo)', out);
  const nov = de(pl, '2026-11');
  t(nov.length === 2 && nov.reduce((s, r) => s + r[2], 0) === 4000, 'nov/26 (que a aba não tem) entra pela importação', nov);
  t(String(nov[0][0]) === (tipoVig === 'date' ? 'Date(2026,10,1)' : '11/2026'), 'a vigência nova sai no formato da aba', nov[0] && nov[0][0]);
  const kmM = Object.fromEntries(km.map(r => [vk(r[0]), r[1]])), ctM = Object.fromEntries(ct.map(r => [vk(r[0]), r[1]]));
  t(kmM['2026-09'] === 6000 && kmM['2026-10'] === 4000 && kmM['2026-11'] === 4000 && km.length === 11, 'Σ km por mês: set da aba, out e nov da importação', kmM);
  t(ctM['2026-09'] === 90 && ctM['2026-10'] === 75 && ctM['2026-11'] === 110, 'Σ CT-e por mês: idem', ctM);
  const f = await pg.evaluate(() => Object.values(window.GvizCache.fontes));
  t(f.every(x => /banco \+ importação \(2026-10, 2026-11\)/.test(x)), 'GvizCache.fontes diz "banco + importação (2026-10, 2026-11)"', f);
  await ctx.close();
}
console.log('═══ tabela da importação ausente, vazia e desligada ═══');
for (const [nome, opt] of [['tabela ausente (404)', { semTabela: true }], ['tabela vazia (sem login)', { imp: [] }], ['window.__searaRemBanco = false', { desliga: true }]]) {
  const { ctx, erros, le } = await abre(opt);
  const pl = await le('select A, B, D', true), km = await le('select A, sum(D) group by A');
  t(!erros.length && pl.length === 30 && km.length === 10 && km.every(r => r[1] === 6000), nome + ': a aba vem como está', [pl.length, km.length]);
  await ctx.close();
}
await nav.close(); srv.close();
console.log(`\n${ok} ok · ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
