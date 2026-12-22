// node scripts/material-render.mjs <entrada.html> <saida.pdf>   (caminhos absolutos)
// Uma página 1920 × 1080 por slide. Avisa quando um slide ainda estoura depois do ajuste.
import { chromium } from 'playwright';
const [,, inp, out] = process.argv;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', e => console.log('PAGEERROR', e.message));
await p.goto('file://' + inp, { waitUntil: 'networkidle' }); await p.waitForFunction('window.__pronto===true'); await p.waitForTimeout(300);
console.log('Montserrat:', await p.evaluate(() => document.fonts.check('600 20px Montserrat')));
const r = await p.evaluate(() => [...document.querySelectorAll('.sl')].map((s, i) => { const c = s.querySelector('.corpo'); return { i: i + 1, k: s.style.getPropertyValue('--k') || '1', estoura: c ? c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1 : false }; }));
r.forEach(x => console.log('slide', x.i, 'k', x.k, x.estoura ? 'ESTOURA' : 'ok'));
if (process.env.SHOTS) for (let i = 0; i < r.length; i++) await (await p.$$('.sl'))[i].screenshot({ path: `${process.env.SHOTS}/m${i + 1}.png` });
await p.pdf({ path: out, width: '1920px', height: '1080px', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
console.log('ok', out, r.length, 'slides'); await b.close();
