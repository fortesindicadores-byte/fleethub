// Toda tabela ordena clicando em qualquer cabeçalho (Renan, 23/12/2026: "ainda tem painéis que não consigo clicar no
// tipo do cabeçalho e ordenar?"). Abre cada painel, visão por visão, clica em CADA cabeçalho de cada tabela à vista e
// reprova o que não reage. Com dados reais o log leva só o painel, a visão, o id da tabela e o nº da coluna.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { execSync } from 'child_process';
const ROOT = process.cwd();
const arqs = ((process.env.ARQS || '').trim() ? process.env.ARQS.split(',') : execSync(`grep -rlE 'assets/mobile\\.js' --include=*.html .`, { cwd: ROOT }).toString().trim().split('\n'))
  .map(s => s.replace(/^\.\//, '')).filter(a => !/node_modules|_template|financeiro-pessoal|controle-ficticio|scripts\/|docs\//.test(a)).sort();
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]).replace(/^\//, ''); if (!u || u.endsWith('/')) u += 'index.html';
  const f = path.join(ROOT, u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.css') ? 'text/css' : u.endsWith('.svg') ? 'image/svg+xml' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port;
const REAL = !!process.env.GEM_SUPABASE_SERVICE_KEY && process.env.REAL === '1', KEY = process.env.GEM_SUPABASE_SERVICE_KEY;
const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
// com dados reais o log NÃO leva texto da tela (placas, valores): só o seletor do elemento
async function liga(ctx) {
  if (!REAL) { await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort()); return; }
  await ctx.route('**/assets/build-check.js*', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await ctx.route('https://lozwipoeacpvplgkrxkq.supabase.co/**', async r => {
    const u = r.request().url(), rq = r.request();
    const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range,content-profile' };
    if (/\/rest\/v1\/fca_profiles/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(/vnd\.pgrst\.object/.test(rq.headers()['accept'] || '') ? { is_admin: true, nome: 'Check' } : [{ is_admin: true, nome: 'Check' }]) });
    if (/\/auth\/v1\//.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ id: 'check', email: process.env.DONO_EMAIL || 'check@x' }) });
    if (rq.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS, body: '' });
    if (rq.method() !== 'GET' && rq.method() !== 'HEAD' && !/\/rpc\//.test(u)) return r.fulfill({ status: 403, headers: CORS, body: '{"message":"check: só leitura"}' });
    const hin = rq.headers(), h = { apikey: KEY, authorization: 'Bearer ' + KEY };
    ['accept', 'prefer', 'range', 'range-unit', 'content-type', 'accept-profile', 'content-profile'].forEach(k => { if (hin[k]) h[k] = hin[k]; });
    try { const resp = await fetch(u, { method: rq.method(), headers: h, body: ['GET', 'HEAD'].includes(rq.method()) ? undefined : rq.postDataBuffer() });
      const out = { ...CORS, 'content-type': resp.headers.get('content-type') || 'application/json' }; if (resp.headers.get('content-range')) out['content-range'] = resp.headers.get('content-range');
      return r.fulfill({ status: resp.status, headers: out, body: Buffer.from(await resp.arrayBuffer()) }); } catch (e) { return r.fulfill({ status: 599, headers: CORS, body: String(e) }); } });
  await ctx.addInitScript(em => { const exp = Math.floor(Date.now() / 1000) + 86400 * 30;
    localStorage.setItem('sb-lozwipoeacpvplgkrxkq-auth-token', JSON.stringify({ access_token: 'x.eyJzdWIiOiJjaGVjayJ9.x', refresh_token: 'r', token_type: 'bearer', expires_in: 86400 * 30, expires_at: exp, user: { id: 'check', email: em, aud: 'authenticated', role: 'authenticated' } })); }, process.env.DONO_EMAIL || 'check@x');
}
const VP = ((process.env.VP || '').trim() || '1600x900').split(',').map(s => s.split('x').map(Number));
let nTab = 0, nCol = 0; const falhas = [];
const fila = arqs.slice();
async function umaPagina(a) {
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: VP[0][0], height: VP[0][1] } });
  await liga(ctx);
  await ctx.addInitScript(() => { try { sessionStorage.setItem('gem_hub', '1'); } catch (e) {} });
  const pg = await ctx.newPage(); pg.on('dialog', d => d.dismiss().catch(() => {}));
  await pg.goto(`http://localhost:${port}/${a}${process.env.Q || ''}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await pg.waitForTimeout(REAL ? 12000 : 900);
  const visoes = await pg.evaluate(() => [...document.querySelectorAll('.side .s-item')].map((e, i) => ({ i, oc: e.getAttribute('onclick') || '', dv: e.dataset.vw || e.dataset.v || '' })).filter(x => /setVw|vw\(|trocaVw|mostra/.test(x.oc) || x.dv).map(x => x.i)).catch(() => []);
  for (const vi of (visoes.length ? visoes : [-1])) {
    if (vi >= 0) { await pg.evaluate(i => { const e = document.querySelectorAll('.side .s-item')[i]; e && e.click(); }, vi).catch(() => {}); await pg.waitForTimeout(REAL ? 2500 : 200); }
    const m = await pg.evaluate(async () => {
      const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      const out = [];
      const tabs = [...document.querySelectorAll('table')].filter(t => vis(t) && t.querySelector('th') && !t.closest('.ms-panel,.gate,#gate'));
      for (let k = 0; k < tabs.length; k++) {
        const nome = tabs[k].id || (tabs[k].className || 'table').split(/\s+/).slice(0, 2).join('.') + '[' + k + ']';
        const vivo = () => tabs[k].id ? document.getElementById(tabs[k].id) : (tabs[k].isConnected ? tabs[k] : [...document.querySelectorAll('table')].filter(t => vis(t) && t.querySelector('th') && !t.closest('.ms-panel,.gate,#gate'))[k]);
        const corpo = t => [...t.tBodies].flatMap(b => [...b.rows]).filter(r => r.cells.length > 1 && !/total/i.test(r.className));
        if (corpo(tabs[k]).length < 2) continue;
        const cab = t => { const h = t.tHead ? [...t.tHead.rows] : [t.rows[0]]; return h.flatMap((r, ri) => [...r.cells].filter(c => c.tagName === 'TH' && c.colSpan === 1 && c.textContent.trim() && (ri + (c.rowSpan || 1) >= h.length))); };
        const n = cab(tabs[k]).length, mortas = [];
        for (let i = 0; i < n; i++) {
          let mudou = false;
          for (let v = 0; v < 2 && !mudou; v++) {
            const t = vivo(); if (!t) break; const c = cab(t)[i]; if (!c) break;
            const foto = x => corpo(x).slice(0, 80).map(r => r.textContent).join('\n') + '§' + [...x.querySelectorAll('th')].map(h => h.className + h.textContent).join('|');
            const antes = foto(t); c.click(); await new Promise(r => setTimeout(r, 25)); const d = vivo(); mudou = !!d && foto(d) !== antes;
          }
          if (!mudou) mortas.push(i + 1);
        }
        out.push({ nome, n, mortas, trava: tabs[k].dataset.noSort != null });
      }
      return out;
    }).catch(e => [{ nome: 'erro ' + e.message.slice(0, 80), n: 0, mortas: [0] }]);
    m.forEach(t => { nTab++; nCol += t.n; if (t.mortas.length) falhas.push(`${a} [visão ${vi}] ${t.nome}: ${t.mortas.length} de ${t.n} coluna(s) não ordenam (${t.mortas.slice(0, 12).join(',')})${t.trava ? ' · travada' : ''}`); });
  }
  await ctx.close();
}
await Promise.all([1, 2, 3, 4].map(async () => { while (fila.length) await umaPagina(fila.shift()).catch(e => falhas.push('página: ' + e.message.slice(0, 80))); }));
await b.close(); srv.close();
falhas.sort().forEach(f => console.log('FALHA', f));
console.log(`\n${arqs.length} página(s) · ${nTab} tabela(s) · ${nCol} coluna(s) · ${falhas.length} tabela(s) com coluna que não ordena`); process.exit(falhas.length ? 1 : 0);
