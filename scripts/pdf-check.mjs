// Gera o PDF de verdade em cada painel (dados reais) e confere página por página: página vazia,
// erro/alerta, e se saiu no layout novo (fundo do deck). O log leva só contagens, nada da tela.
// ARQS=a,b limita; Q='?x=1' acrescenta parâmetros.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { execSync } from 'child_process';
const ROOT = process.cwd(), TMP = fs.mkdtempSync('/tmp/pdfck-');
const arqs = ((process.env.ARQS || '').trim() ? process.env.ARQS.split(',') : execSync(`grep -rlE 'initPdfExport\\(' --include=*.html .`, { cwd: ROOT }).toString().trim().split('\n'))
  .map(s => s.trim().replace(/^\.\//, '')).filter(a => a && !/node_modules|financeiro-pessoal|controle-ficticio|scripts\/|docs\//.test(a)).sort();
const EXTRA = { 'gestao-a-vista/index.html': '?u=admin' };
const tipo = u => u.endsWith('.js') ? 'text/javascript; charset=utf-8' : u.endsWith('.css') ? 'text/css' : u.endsWith('.svg') ? 'image/svg+xml' : u.endsWith('.png') ? 'image/png' : u.endsWith('.jpg') ? 'image/jpeg' : u.endsWith('.json') ? 'application/json' : 'text/html; charset=utf-8';
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]).replace(/^\//, ''); if (!u || u.endsWith('/')) u += 'index.html';
  const f = path.join(ROOT, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': tipo(u) }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port, KEY = process.env.GEM_SUPABASE_SERVICE_KEY, PRINTS = process.env.PRINTS || '';
const b = await chromium.launch();
async function liga(ctx) {
  await ctx.route('**/assets/build-check.js*', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await ctx.route('https://lozwipoeacpvplgkrxkq.supabase.co/**', async r => {
    const u = r.request().url(), rq = r.request();
    const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range,content-profile' };
    if (/\/rest\/v1\/fca_profiles/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(/vnd\.pgrst\.object/.test(rq.headers()['accept'] || '') ? { is_admin: true, nome: 'Check', unidade: 'PIR' } : [{ is_admin: true, nome: 'Check', unidade: 'PIR' }]) });
    if (/\/auth\/v1\//.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ id: 'check', email: process.env.DONO_EMAIL || 'check@x' }) });
    if (rq.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS, body: '' });
    if (rq.method() !== 'GET' && rq.method() !== 'HEAD' && !/\/rpc\//.test(u)) return r.fulfill({ status: 403, headers: CORS, body: '{"message":"check: só leitura"}' });
    const hin = rq.headers(), h = { apikey: KEY, authorization: 'Bearer ' + KEY };
    ['accept', 'prefer', 'range', 'range-unit', 'content-type', 'accept-profile', 'content-profile'].forEach(k => { if (hin[k]) h[k] = hin[k]; });
    try { const resp = await fetch(u, { method: rq.method(), headers: h, body: ['GET', 'HEAD'].includes(rq.method()) ? undefined : rq.postDataBuffer() });
      const out = { ...CORS, 'content-type': resp.headers.get('content-type') || 'application/json' }; if (resp.headers.get('content-range')) out['content-range'] = resp.headers.get('content-range');
      return r.fulfill({ status: resp.status, headers: out, body: Buffer.from(await resp.arrayBuffer()) }); } catch (e) { return r.fulfill({ status: 599, headers: CORS, body: String(e) }); } });
  await ctx.addInitScript(em => { const exp = Math.floor(Date.now() / 1000) + 86400 * 30;
    localStorage.setItem('sb-lozwipoeacpvplgkrxkq-auth-token', JSON.stringify({ access_token: 'x.eyJzdWIiOiJjaGVjayJ9.x', refresh_token: 'r', token_type: 'bearer', expires_in: 86400 * 30, expires_at: exp, user: { id: 'check', email: em, aud: 'authenticated', role: 'authenticated' } }));
    try { sessionStorage.setItem('gem_hub', '1'); localStorage.setItem('bi_user_name', 'Check'); } catch (e) {} }, process.env.DONO_EMAIL || 'check@x');
}
// PGM (P5) → { w, h, px }
function pgm(f) { const buf = fs.readFileSync(f); let i = 0, tok = []; while (tok.length < 4) { while (/\s/.test(String.fromCharCode(buf[i]))) i++; if (buf[i] === 35) { while (buf[i] !== 10) i++; continue; } let s = ''; while (!/\s/.test(String.fromCharCode(buf[i]))) s += String.fromCharCode(buf[i++]); tok.push(s); } i++;
  return { w: +tok[1], h: +tok[2], px: buf.subarray(i) }; }
function mede({ w, h, px }) {
  const hist = new Array(256).fill(0); for (const v of px) hist[v]++; const bg = hist.indexOf(Math.max(...hist));
  let tinta = 0, n = 0; for (let y = Math.floor(h * .16); y < h; y++) for (let x = 0; x < w; x++) { n++; if (Math.abs(px[y * w + x] - bg) > 38) tinta++; }
  return { bg, tinta: tinta / n };
}
let ok = 0, ruim = 0; const linhas = [];
for (const a of arqs) {
  const t0 = Date.now(), ctx = await b.newContext({ serviceWorkers: 'block', acceptDownloads: true, viewport: { width: 1366, height: 768 } });
  await liga(ctx); const pg = await ctx.newPage(); const avisos = [];
  pg.on('dialog', d => { avisos.push('alerta: ' + d.message().slice(0, 90)); d.dismiss().catch(() => {}); });
  pg.on('pageerror', e => { if (/PDF|pdf|html2canvas|jspdf/i.test(e.message)) avisos.push('erro: ' + e.message.slice(0, 90)); });
  let res = '';
  try {
    await pg.goto(`http://localhost:${port}/${a}${EXTRA[a] || process.env.Q || ''}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await pg.waitForFunction(() => typeof window.exportarPDF === 'function', null, { timeout: 60000 });
    await pg.waitForTimeout(15000);
    const deck = await pg.evaluate(() => document.documentElement.classList.contains('deck'));
    if (PRINTS) { const d = path.join(PRINTS, a.replace(/\/index\.html$/, '').replace(/[\/.]/g, '_')); fs.mkdirSync(d, { recursive: true }); await pg.screenshot({ path: d + '/tela.png' }).catch(() => {}); }
    const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 600000 }), pg.evaluate(() => { window.exportarPDF('light'); })]);
    const f = path.join(TMP, 'x.pdf'); await dl.saveAs(f);
    const np = +(execSync(`pdfinfo ${f}`).toString().match(/Pages:\s+(\d+)/) || [])[1];
    fs.readdirSync(TMP).filter(x => x.startsWith('p')).forEach(x => fs.unlinkSync(path.join(TMP, x)));
    execSync(`pdftoppm -r 18 -gray ${f} ${TMP}/p`);
    const pgs = fs.readdirSync(TMP).filter(x => /^p-\d+\.pgm$/.test(x)).sort((x, y) => parseInt(x.slice(2)) - parseInt(y.slice(2))).map(x => mede(pgm(path.join(TMP, x))));
    const vazias = pgs.map((m, i) => i > 0 && m.tinta < 0.004 ? i + 1 : 0).filter(Boolean);
    const bg = pgs[1] ? pgs[1].bg : pgs[0].bg;
    // Layout: o canto superior direito da 2ª página é o fundo da página. No novo (deck claro) é #F3F2EE (≈242);
    // no antigo há a moldura .app recuada e o canto é o fundo #E1E2E5 (≈226).
    const pgN = np > 1 ? 2 : 1; execSync(`pdftoppm -r 72 -gray -f ${pgN} -l ${pgN} ${f} ${TMP}/c`);
    const cf = fs.readdirSync(TMP).find(x => /^c-\d+\.pgm$/.test(x)); const C = pgm(path.join(TMP, cf)); fs.unlinkSync(path.join(TMP, cf));
    let cs = 0, cn = 0; for (let y = C.h - 6; y < C.h - 2; y++) for (let x = C.w - 6; x < C.w - 2; x++) { cs += C.px[y * C.w + x]; cn++; }
    const canto = Math.round(cs / cn);
    const novo = deck && canto >= 239;
    if (PRINTS) { const d = path.join(PRINTS, a.replace(/\/index\.html$/, '').replace(/[\/.]/g, '_')); fs.mkdirSync(d, { recursive: true }); execSync(`pdftoppm -r 40 -png ${f} ${d}/p`); }
    const falhou = vazias.length || avisos.length || !novo;
    res = `${falhou ? 'PROBLEMA' : 'ok      '} ${a} · ${np} pág · ${Math.round((Date.now() - t0) / 1000)} s · layout ${novo ? 'novo' : 'ANTIGO (deck=' + deck + ', canto ' + canto + ')'}` + (vazias.length ? ` · VAZIAS: ${vazias.join(',')}` : '') + (avisos.length ? ' · ' + avisos.join(' | ') : '')
      + ` · tinta ${pgs.map(m => (m.tinta * 100).toFixed(1)).join('/')}`;
    falhou ? ruim++ : ok++;
  } catch (e) { ruim++; res = `PROBLEMA ${a} · não gerou: ${e.message.split('\n')[0].slice(0, 120)}${avisos.length ? ' · ' + avisos.join(' | ') : ''}`; }
  console.log(res); linhas.push(res);
  await ctx.close();
}
await b.close(); srv.close();
console.log(`\n${arqs.length} painel(is) · ${ok} ok · ${ruim} com problema`);
console.log(linhas.filter(l => l.startsWith('PROBLEMA')).join('\n'));
