// Filtros do topo numa linha só, em toda largura de desktop (Renan, 02/12/2026: "quando olho no notebook os
// filtros descem pra baixo. Isso não pode acontecer em nenhum painel. Deve se adaptar aos tamanhos… Nunca").
// Abre cada painel com filtros no topo em várias janelas e reprova quando algum filtro ou botão do topo
// cai abaixo da linha do título, quebra em duas linhas ou sai da tela. LISTA=1 só imprime as medidas.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { execSync } from 'child_process';
const ROOT = process.cwd();
const arqs = (process.env.ARQS ? process.env.ARQS.split(',') : execSync(`grep -rlE 'class="(filtros|ms-wrap)' --include=*.html .`, { cwd: ROOT }).toString().trim().split('\n'))
  .map(s => s.replace(/^\.\//, '')).filter(a => !/node_modules|_template|financeiro-pessoal|controle-ficticio|scripts\//.test(a)).sort();
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]).replace(/^\//, ''); if (!u || u.endsWith('/')) u += 'index.html';
  const f = path.join(ROOT, u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.css') ? 'text/css' : u.endsWith('.svg') ? 'image/svg+xml' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const VP = (process.env.VP || '1024x640,1100x700,1229x650,1280x720,1366x768,1440x900,1536x730,1600x900,1920x1080').split(',').map(s => s.split('x').map(Number));
let ok = 0, fail = 0; const falhas = [];
for (const a of arqs) {
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await ctx.addInitScript(() => { try { sessionStorage.setItem('gem_hub', '1'); } catch (e) {} });
  const pg = await ctx.newPage();
  for (const [w, h] of VP) {
    await pg.setViewportSize({ width: w, height: h });
    if (w === VP[0][0]) { await pg.goto(`http://localhost:${port}/${a}${process.env.Q || ''}`, { waitUntil: 'domcontentloaded' }).catch(() => {}); await pg.waitForTimeout(700); }
    else await pg.waitForTimeout(250);
    const m = await pg.evaluate(() => {
      const top = [...document.querySelectorAll('.top')].find(t => t.offsetParent && t.getBoundingClientRect().height > 0);
      if (!top) return null;
      const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.closest('.ms-panel'); };
      const tit = top.querySelector('h1,h2') ; if (!tit || !vis(tit)) return { semTit: 1 };
      const tr = tit.getBoundingClientRect();
      const itens = [...top.querySelectorAll('.ms-wrap,.filtros > *,.top > button,.top > .acoes > *, .top > a')].filter(vis);
      if (!itens.length) return { semFiltro: 1 };
      const rs = itens.map(e => e.getBoundingClientRect());
      const tops = [...new Set(rs.map(r => Math.round(r.top / 6)))];
      const caiu = rs.some(r => r.top >= tr.bottom - 2);
      const fora = rs.some(r => r.right > innerWidth + 1) || document.documentElement.scrollWidth > innerWidth + 1;
      const linhas = Math.max(...rs.map(r => r.bottom)) - Math.min(...rs.map(r => r.top)) > Math.max(...rs.map(r => r.height)) * 1.6;
      // o texto do título e do subtítulo não pode passar por baixo dos filtros (Renan, 03/12/2026)
      const tw = tit.closest('.tit-wrap') || tit, rg = document.createRange(), tcs = top.classList.contains('tcs'); rg.selectNodeContents(tcs ? tit : tw);
      let tt = rg.getBoundingClientRect(); if (tcs) { const bw = tw.getBoundingClientRect(); tt = { width: tt.width, right: tt.right, bottom: bw.bottom }; if (bw.right > Math.min(...rs.map(r => r.left)) + 1) tt.right = bw.right; }
      const fl = Math.min(...rs.filter(r => r.top < tt.bottom).map(r => r.left));
      const cobre = tt.width > 0 && isFinite(fl) && tt.right > fl - 2;
      // filtros e tema na linha do título: mesmo centro, com folga de 2 px (Renan, 23/12/2026)
      const rt = document.createRange(); rt.selectNodeContents(tit); const tb = rt.getBoundingClientRect(), ct = (tb.top + tb.bottom) / 2;
      const bts = [...top.querySelectorAll('.ms-btn'), ...top.querySelectorAll(':scope > button')].filter(vis);
      const torto = document.documentElement.classList.contains('deck') ? Math.max(0, ...bts.map(e => { const r = e.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - ct); })) : 0;
      return { n: itens.length, torto, tfs: getComputedStyle(tit).fontSize, caiu, fora, linhas, cobre, fs: getComputedStyle(itens.find(e => e.classList.contains('ms-wrap')) ? top.querySelector('.ms-btn') || itens[0] : itens[0]).fontSize };
    }).catch(e => ({ erro: e.message.slice(0, 80) }));
    if (!m || m.semTit || m.semFiltro || m.erro) { if (w === VP[0][0]) console.log(`  (sem topo medível) ${a} ${m ? JSON.stringify(m) : ''}`); break; }
    const bom = m.torto <= 2 && !m.caiu && !m.fora && !m.linhas && !m.cobre;
    bom ? ok++ : (fail++, falhas.push(`${a} ${w}×${h}: ${m.torto > 2 ? 'fora da linha do título ' + m.torto.toFixed(1) + ' px ' : ''}${m.caiu ? 'filtro abaixo do título ' : ''}${m.linhas ? 'duas linhas ' : ''}${m.fora ? 'sai da tela ' : ''}${m.cobre ? 'filtro por cima do título ' : ''}(${m.n} itens, ${m.fs})`));
  }
  await ctx.close();
}
await b.close(); srv.close();
falhas.forEach(f => console.log('FALHA', f));
console.log(`\n${arqs.length} página(s) · ${ok} ok · ${fail} falha(s)`); process.exit(fail ? 1 : 0);
