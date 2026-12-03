// Nada sai do lugar em tela nenhuma de desktop (Renan, 03/12/2026: "É sério que não adapta ao tamanho da tela? ...
// Isso deve valer pra todos painéis, tudo (tabela, card, texto, menu etc)"). Abre cada painel em várias janelas e
// reprova: rolagem lateral da página; texto que transborda a própria caixa sem reticências; elemento que sai do
// card, do menu ou da tela. Sem banco: mede a casca e o que o painel desenha sem dados (os testes de casca de cada
// painel, com dados dublados, cobrem o miolo). ARQS=a,b limita; VP=1229x650 troca as janelas.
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
const VP = ((process.env.VP || '').trim() || '1100x700,1229x650,1366x768,1536x730,1920x1080').split(',').map(s => s.split('x').map(Number));
let ok = 0, fail = 0; const falhas = [];
for (const a of arqs) {
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  await liga(ctx);
  await ctx.addInitScript(() => { try { sessionStorage.setItem('gem_hub', '1'); } catch (e) {} });
  const pg = await ctx.newPage();
  if (REAL) await pg.addInitScript(() => { window.__semTxt = true; });
  await pg.setViewportSize({ width: VP[0][0], height: VP[0][1] });
  await pg.goto(`http://localhost:${port}/${a}${process.env.Q || ''}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await pg.waitForTimeout(REAL ? 9000 : 900);
  const visoes = REAL ? await pg.evaluate(() => [...document.querySelectorAll('.side .s-item')].map((e, i) => ({ i, oc: e.getAttribute('onclick') || '', dv: e.dataset.vw || e.dataset.v || '' })).filter(x => /setVw|vw\(|trocaVw|mostra/.test(x.oc) || x.dv).map(x => x.i)).catch(() => []) : [];
  for (const vi of (visoes.length ? visoes : [-1])) {
  if (vi >= 0) { await pg.evaluate(i => { const e = document.querySelectorAll('.side .s-item')[i]; e && e.click(); }, vi).catch(() => {}); await pg.waitForTimeout(2500); }
  const rot = vi >= 0 ? ` [visão ${vi}: ${await pg.evaluate(i => (document.querySelectorAll('.side .s-item')[i] || {}).textContent?.trim().slice(0, 30) || '', vi).catch(() => '')}]` : '';
  for (const [w, h] of VP) {
    await pg.setViewportSize({ width: w, height: h });
    await pg.waitForTimeout(REAL ? 700 : 350);
    const m = await pg.evaluate(() => {
      const out = [], W = innerWidth;
      const vis = e => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false; } return true; };
      const SEMTXT = window.__semTxt; const nome = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + (SEMTXT ? '' : ' "' + (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '"');
      if (document.documentElement.scrollWidth > W + 1 && getComputedStyle(document.body).overflowX !== 'hidden') out.push('rolagem lateral da página (' + document.documentElement.scrollWidth + ' > ' + W + ')');
      // elemento fora da tela
      const cand = [...document.querySelectorAll('.app *, .board *, body > *')].filter(e => !e.closest('.gate,#gate,.ms-panel,.dica,[hidden],svg,canvas,.modal,.overlay,[class*="ov"],.mdl,.drawer') && e.children.length < 40);
      const recorta = e => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) return x; } return null; };
      let nFora = 0, nTxt = 0;
      for (const e of cand) {
        if (!vis(e)) continue;
        const r = e.getBoundingClientRect();
        if (r.right > W + 1 && !recorta(e)) { if (nFora++ < 3) out.push('sai da tela: ' + nome(e) + ' (' + Math.round(r.right) + ' > ' + W + ')'); continue; }
        // texto que transborda a própria caixa sem reticências (só folhas de texto)
        if (e.children.length === 0 && (e.textContent || '').trim().length > 1) {
          const s = getComputedStyle(e);
          if (s.display === 'inline' || s.textOverflow === 'ellipsis' || /(auto|scroll|hidden|clip)/.test(s.overflowX)) continue;
          if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0) {
            const c = recorta(e); if (c && getComputedStyle(c).textOverflow === 'ellipsis') continue;
            // o excesso precisa ficar visível (não recortado por um pai) para contar
            const cr = c ? c.getBoundingClientRect() : { right: W };
            if (r.left + e.scrollWidth > cr.right + 1 && c) continue;
            if (nTxt++ < 4) out.push('texto transborda: ' + nome(e) + ' (' + e.scrollWidth + ' > ' + e.clientWidth + ')');
          }
        }
      }
      // card: filho que sai pela direita do card
      for (const c of document.querySelectorAll('.kpi,.dkc .c,.card,.gcard,.hcard,.s-item,.uc')) { if (!vis(c)) continue; const cr = c.getBoundingClientRect();
        if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(c).overflowX)) continue;
        for (const e of c.querySelectorAll('*')) { if (!vis(e) || e.closest('.ms-panel,.dica')) continue; const r = e.getBoundingClientRect(); if (r.right > cr.right + 2 && !recorta(e)?.contains?.(c) && !(recorta(e) && c.contains(recorta(e)))) { out.push('sai do card: ' + nome(e) + ' em ' + nome(c)); break; } } }
      return out.slice(0, 8);
    }).catch(e => ['erro: ' + e.message.slice(0, 80)]);
    if (!m.length) ok++; else { fail++; falhas.push(`${a}${rot} ${w}×${h}:\n    ` + m.join('\n    ')); }
  }
  }
  await ctx.close();
}
await b.close(); srv.close();
falhas.forEach(f => console.log('FALHA', f));
console.log(`\n${arqs.length} página(s) · ${ok} ok · ${fail} falha(s)`); process.exit(fail ? 1 : 0);
