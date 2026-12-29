// Rouba Margem: a matriz unidade × mês com as cinco fontes dubladas (números conhecidos), em 1366/1600/1920/1934 e nos dois temas.
// node scripts/rouba-margem-teste.mjs   (SHOT_DIR= salva os prints)
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
const RAIZ = process.cwd(), SHOT = process.env.SHOT_DIR || '/tmp';
const EM = fs.readFileSync(path.join(RAIZ, 'fca-automatico/index.html'), 'utf8').match(/DONO_EMAIL='([^']+)'/)[1];
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(RAIZ, u); if (u.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(0);
const PORT = srv.address().port;
// dados: jan → nov/26. CGR: dispersão 10.000 + stress veículos 1.000 + CIVF 100 (+ indisponibilidade 2.000 em out e nov)
const MM = Array.from({ length: 11 }, (_, i) => String(i + 1).padStart(2, '0'));
const enche = Array.from({ length: 5 }, () => ({ 'Filial Freightech': 'CDD GUARULHOS', 'Filial GINFO': 'GUARULHOS', Desconto: 0, 'Desc. Total': 0, 'Desconto Total': 0 }));
const ELITE = {
  'stress-test-frota': MM.map(m => ({ vigencia: m + '/2026', data: [{ 'Filial Freightech': 'CDD RIO DE JANEIRO', Desconto: 400 }, { 'Filial Freightech': 'CDD RIO DE JANEIRO', Desconto: 600 }, { 'Filial Freightech': 'PIRAI EMPURRADA', Desconto: 0 }, ...enche] })),
  'stress-test-empilhadeira': MM.map(m => ({ vigencia: m + '/2026', data: [{ 'Filial GINFO': 'CUIABA', 'Desc. Total': 500 }, ...enche] })),
  'civf': MM.map(m => ({ vigencia: m + '/2026', data: [{ 'Filial Freightech': 'CDD CUIABA', 'Desconto Total': 250 }, { 'Filial Freightech': 'CDD RIO DE JANEIRO', 'Desconto Total': 100 }, ...enche] })) };
const DRE = [10, 11].flatMap((m, i) => [{ id: i * 2 + 1, ano: 2026, mes: m, projeto: 'Rota - CGR', unidade: 'RIO DE JANEIRO', remunerado: -2000 }, { id: i * 2 + 2, ano: 2026, mes: m, projeto: 'Empurrada - PIR', unidade: 'PIRAI', remunerado: -3000 }]);
const KMA = MM.flatMap(m => [[m + '/2026', 'CGR', 10000], [m + '/2026', 'PIR', -4000]]), KMS = MM.map(m => [m + '/2026', 'x', 1500]);
const HD = ['ORÇADO', 'REMUNERADO', 'REALIZADO', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'Vigência', 'UNIDADE', 'NÍVEL 3', 'CONTA GERENCIAL'];
const re = []; for (let m = 0; m < 12; m++) for (const nv3 of ['ROTA - CGR', 'EMPURRADA - PIR', 'ROTA - CBA', 'DISTRIBUIÇÃO URBANA - ANG', 'ROTA - GRL']) re.push([2500000, 1000000, 900000, null, null, null, null, null, null, `Date(2026,${m},1)`, 'X', nv3, 'Receita Líquida']);
const gv = (hd, rows) => ({ status: 'ok', table: { cols: hd.map((l, i) => ({ id: String.fromCharCode(65 + i), label: l, type: 'string' })), rows: rows.map(r => ({ c: r.map(v => v == null ? null : { v }) })) } });
const painel = all => `<!doctype html><html><body><div id="titSub">NOV/26</div><script>var ALL=${JSON.stringify(all)}.map(function(r){return {vig:r[0],und:r[1],imp:r[2]};});</script></body></html>`;
const SB = (email, adm) => `window.supabase={createClient:function(){
  var E=${JSON.stringify(ELITE)},D=${JSON.stringify(DRE)};
  function q(t){ var f={}; var o={select:function(){return o;},eq:function(c,v){f[c]=v;return o;},ilike:function(){return o;},order:function(){return o;},like:function(){return o;},
    range:async function(a){ return {data:t==='dre_gerencial'?D.slice(a,a+1000):[],error:null}; },
    maybeSingle:async function(){ return {data:t==='fca_profiles'?{is_admin:${adm ? 'true' : 'false'}}:null,error:null}; },
    then:function(ok,er){ return Promise.resolve({data:t==='elite_snapshot'?(E[f.indicador]||[]):[],error:null}).then(ok,er); }}; return o; }
  return {auth:{getSession:async function(){return {data:{session:{user:{id:'u1',email:${JSON.stringify(email)}}}}};}},from:q}; }};`;
const nav = await chromium.launch();
const out = {};
async function abre(w, h, tema, o = {}) {
  const ctx = await nav.newContext({ viewport: { width: +w, height: +h }, serviceWorkers: 'block', timezoneId: 'America/Sao_Paulo' });
  await ctx.addInitScript(([t]) => { try { sessionStorage.setItem('gem_hub', '1'); localStorage.setItem('bi_theme', t); } catch (e) { }
    const R = Date, T0 = new R('2026-12-22T15:00:00Z').getTime(), d0 = R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(T0 + (R.now() - d0)); } static now() { return T0 + (R.now() - d0); } } window.Date = D; }, [tema === 'light' ? 'light' : 'dark']);
  await ctx.route('**/*', async r => { const u = r.request().url();
    if (u.includes('/painel-km/index.html')) return r.fulfill({ contentType: 'text/html', body: painel(KMA) });
    if (u.includes('/seara-km/index.html')) return r.fulfill({ contentType: 'text/html', body: painel(KMS) });
    if (u.startsWith('http://localhost')) return r.continue();
    if (u.includes('supabase-js')) return r.fulfill({ contentType: 'text/javascript', body: SB(o.outro ? 'x@y.z' : EM, !o.outro) });
    if (u.includes('docs.google.com')) { const s = decodeURIComponent(u); const j = s.includes('Receita') ? gv(HD, re) : gv([], []);
      const mh = s.match(/responseHandler:([\w.]+)/); return r.fulfill({ contentType: 'text/javascript', body: (mh ? mh[1] : 'google.visualization.Query.setResponse') + '(' + JSON.stringify(j) + ');' }); }
    return r.abort(); });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await pg.goto(`http://localhost:${PORT}/rouba-margem/index.html`);
  await pg.waitForFunction(() => /restrito|Erro/i.test(document.getElementById('titSub').textContent) || (typeof KM_ST !== 'undefined' && (KM_ST === 'ok' || KM_ST === 'falhou')), null, { timeout: 60000 });
  await pg.waitForTimeout(900);
  return { pg, ctx, errs };
}
const le = pg => pg.evaluate(() => { const t = document.getElementById('rm-tab'), w = t.closest('.twrap') || t.parentElement, rs = [...t.querySelectorAll('tbody tr')], tx = r => [...r.children].map(c => c.textContent.trim());
  const L = {}; rs.forEach(r => { L[r.cells[0].textContent.trim()] = tx(r); }); const tg = [...document.querySelectorAll('.rm-tg .dimb')].map(b => { const x = b.getBoundingClientRect(); return [Math.round(x.width), Math.round(x.height), b.classList.contains('on') ? 1 : 0, b.textContent.trim()]; });
  const fb = [...document.querySelectorAll('.top .ms-wrap')].filter(x => getComputedStyle(x).display !== 'none').map(x => Math.round(x.getBoundingClientRect().top));
  return { sub: document.getElementById('titSub').textContent, tit: document.getElementById('tit').textContent, hd: [...t.querySelectorAll('thead th')].map(x => x.textContent.trim()), ordem: rs.map(r => r.cells[0].textContent.trim()), L, tg, fb,
    peso: rs.length ? [getComputedStyle(rs[0].cells[11]).fontWeight, getComputedStyle(rs[0].cells[13]).fontWeight, getComputedStyle(rs[rs.length - 1].cells[11]).fontWeight] : [],
    cor: rs[0] && rs[0].cells[11] ? [getComputedStyle(rs[0].cells[11]).color, getComputedStyle(document.body).color] : [],
    sx: w.scrollWidth > w.clientWidth + 1, bodySx: document.documentElement.scrollWidth > innerWidth + 1, bodySy: document.documentElement.scrollHeight > innerHeight + 1, thBg: getComputedStyle(t.querySelector('thead th')).backgroundColor, totBg: rs.length ? getComputedStyle(rs[rs.length - 1].cells[0]).backgroundColor : '',
    titR: Math.round(document.getElementById('tit').getBoundingClientRect().right), f0: Math.round((document.querySelector('.top .ms-wrap') || document.body).getBoundingClientRect().left) }; });
for (const [w, h, tema] of (process.env.TAM ? [process.env.TAM.split(',')] : [[1366, 768, 'dark'], [1600, 900, 'light'], [1920, 1080, 'dark'], [1934, 940, 'light']])) {
  const { pg, ctx, errs } = await abre(w, h, tema); const o = {};
  o.menu = await pg.evaluate(() => [...document.querySelectorAll('.s-item[data-vw]')].map(b => b.textContent.trim()).join(' · '));
  await pg.evaluate(() => { setRef('rem'); setModo('brl'); }); await pg.waitForTimeout(200);
  o.res = await le(pg); await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}.png` });
  await pg.evaluate(() => setModo('av')); await pg.waitForTimeout(200); o.av = await le(pg);
  await pg.evaluate(() => setRef('orc')); await pg.waitForTimeout(200); o.avOrc = await le(pg); await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}-av.png` });
  await pg.evaluate(() => setModo('brl')); await pg.waitForTimeout(200); o.brlOrc = await le(pg);
  await pg.evaluate(() => setRef('rem'));
  for (const v of ['disp', 'stv', 'ste', 'civf', 'indisp']) { await pg.evaluate(x => setVw(x), v); await pg.waitForTimeout(200); o[v] = await le(pg); }
  await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}-indisp.png` });
  await pg.evaluate(() => { setVw('resumo'); const x = document.getElementById('ms-uni'); x._sel = new Set(['CGR', 'PIR']); x._render(''); atualizar(); }); await pg.waitForTimeout(200); o.uni = await le(pg);
  await pg.evaluate(() => { const x = document.getElementById('ms-uni'); x._sel = new Set(); x._render(''); const v = document.getElementById('ms-vig'); v._sel = new Set(['NOV/26']); v._render(''); atualizar(); }); await pg.waitForTimeout(200); o.vig = await le(pg);
  o.vigOpts = await pg.evaluate(() => document.getElementById('ms-vig')._items);
  await pg.evaluate(() => { const v = document.getElementById('ms-vig'); v._sel = new Set(); v._render(''); atualizar(); });
  await pg.click('#rm-tab thead th:nth-child(1)'); await pg.waitForTimeout(250); o.ordA = await le(pg);
  o.errs = errs; out[w + 'x' + h + ' ' + tema] = o; await ctx.close();
}
{ const { pg, ctx } = await abre(1600, 900, 'dark', { outro: true }); out.gate = await pg.evaluate(() => ({ sub: document.getElementById('titSub').textContent, corpo: document.getElementById('rm-body').textContent, tg: getComputedStyle(document.querySelector('.thead-row')).display })); await ctx.close(); }
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log('  FALHA:', n); } };
for (const [k, o] of Object.entries(out)) { if (k === 'gate') continue;
  t(k + ' sem erro de página ' + o.errs.join(' | '), !o.errs.length);
  for (const v of ['res', 'av', 'avOrc', 'disp', 'stv', 'ste', 'civf', 'indisp', 'uni', 'vig']) { t(`${k} ${v} sem rolagem lateral na tabela`, !o[v].sx); t(`${k} ${v} sem rolagem de página`, !o[v].bodySx && !o[v].bodySy); t(`${k} ${v} filtros numa linha (${o[v].fb})`, Math.max(...o[v].fb) - Math.min(...o[v].fb) <= 2 && o[v].f0 > o[v].titR); }
  t(k + ' menu: Resumo Gerencial e os cinco (' + o.menu + ')', o.menu === 'Resumo Gerencial · Dispersão de Km · Stress Test Veículos · Stress Test Empilhadeiras · CIVF · Desconto Indisponibilidade' && o.res.tit === 'Resumo Gerencial');
  t(k + ' 14 colunas: Unidade, os 12 meses e o Acum no fim', o.res.hd.length === 14 && o.res.hd[0] === 'Unidade' && o.res.hd[1] === 'JAN/26' && o.res.hd[12] === 'DEZ/26' && o.res.hd[13] === 'Acum');
  t(k + ' Resumo soma tudo: CGR jan 11.100 · nov 13.100 · acum 126.100 (' + [o.res.L.CGR[1], o.res.L.CGR[11], o.res.L.CGR[13]] + ')', o.res.L.CGR[1] === '-11.100' && o.res.L.CGR[11] === '-13.100' && o.res.L.CGR[13] === '-126.100');
  t(k + ' dezembro sem dado = traço', o.res.L.CGR[12] === '—');
  t(k + ' dispersão a favor entra positiva, crédito (PIR nov ' + o.res.L.PIR[11] + ')', o.res.L.PIR[11] === '1.000' && o.res.L.PIR[1] === '4.000');
  t(k + ' Total no fim: nov 14.350 (' + (o.res.L.Total || [])[11] + ')', o.res.ordem[o.res.ordem.length - 1] === 'Total' && o.res.L.Total[11] === '-14.350');
  t(k + ' do pior para o melhor (' + o.res.ordem.slice(0, 5).join(' ') + ')', o.res.ordem[0] === 'CGR' && o.res.ordem.indexOf('PIR') > o.res.ordem.indexOf('GRL'));
  t(k + ' Total no tom do cabeçalho', o.res.totBg === o.res.thBg);
  t(k + ' negrito só nas totalizadoras: mês ' + o.res.peso[0] + ' · Acum ' + o.res.peso[1] + ' · Total ' + o.res.peso[2], +o.res.peso[0] <= 400 && +o.res.peso[1] >= 700 && +o.res.peso[2] >= 700);
  t(k + ' perda em vermelho (' + o.res.cor[0] + ')', o.res.cor[0] !== o.res.cor[1] && /^rgb\(255, ?(0|82)/.test(o.res.cor[0]));
  t(k + ' unidade pela sigla da tela (ANH, GOI)', !!o.res.L.ANH && !!o.res.L.GOI && !o.res.L.ANG);
  t(k + ' AV vs Rem.: CGR nov 1,31% (' + o.av.L.CGR[11] + ')', o.av.L.CGR[11] === '-1,31%' && o.av.tg.filter(x => x[2]).map(x => x[3]).join() === 'vs Rem.,AV');
  t(k + ' AV vs Orç.: CGR nov 0,52% (' + o.avOrc.L.CGR[11] + ')', o.avOrc.L.CGR[11] === '-0,52%' && o.avOrc.tg.filter(x => x[2]).map(x => x[3]).join() === 'vs Orç.,AV');
  t(k + ' AV do Total: 14.350 ÷ 12,5 mi = 0,11% (' + o.avOrc.L.Total[11] + ')', o.avOrc.L.Total[11] === '-0,11%');
  t(k + ' Δ BRL não muda com a referência', o.brlOrc.L.CGR[11] === '-13.100');
  t(k + ' toggles: quatro, do mesmo tamanho em cada grupo (' + o.res.tg.map(x => x[0] + 'x' + x[1]).join(' ') + ')', o.res.tg.length === 4 && o.res.tg[0][0] === o.res.tg[1][0] && o.res.tg[2][0] === o.res.tg[3][0] && new Set(o.res.tg.map(x => x[1])).size === 1 && o.res.tg.map(x => x[3]).join() === 'vs Rem.,vs Orç.,Δ BRL,AV');
  t(k + ' Dispersão de Km: CGR 10.000, PIR -4.000 e a Seara 1.500', o.disp.tit === 'Dispersão de Km' && o.disp.L.CGR[5] === '-10.000' && o.disp.L.PIR[5] === '4.000' && o.disp.L.ANH[5] === '-1.500' && o.disp.L.CBA[5] === '—');
  t(k + ' Stress Test Veículos: CGR 1.000, PIR 0 (teve dado, sem desconto), CBA sem dado', o.stv.L.CGR[3] === '-1.000' && o.stv.L.PIR[3] === '0' && o.stv.L.CBA[3] === '—' && o.stv.L.CGR[13] === '-11.000');
  t(k + ' Stress Test Empilhadeiras: CBA 500', o.ste.L.CBA[3] === '-500' && o.ste.L.CGR[3] === '—');
  t(k + ' CIVF: CBA 250 e CGR 100', o.civf.L.CBA[3] === '-250' && o.civf.L.CGR[3] === '-100');
  t(k + ' Indisponibilidade: só out e nov (CGR 2.000, PIR 3.000; set = traço; CBA 0)', o.indisp.L.CGR[10] === '-2.000' && o.indisp.L.PIR[11] === '-3.000' && o.indisp.L.CGR[9] === '—' && o.indisp.L.CBA[10] === '0' && o.indisp.L.Total[13] === '-10.000');
  t(k + ' filtro Unidade recorta as linhas (' + o.uni.ordem.join(' ') + ')', o.uni.ordem.join() === 'CGR,PIR,Total');
  t(k + ' filtro Vigência: os meses continuam e só o marcado tem dado', o.vig.hd.length === 14 && o.vig.L.CGR[11] === '-13.100' && o.vig.L.CGR[10] === '—' && o.vig.L.CGR[13] === '-13.100');
  t(k + ' Vigência do mais recente ao mais antigo, só meses com dado (' + o.vigOpts.slice(0, 2) + ')', o.vigOpts[0] === 'NOV/26' && o.vigOpts.length === 11);
  t(k + ' ordena pelo cabeçalho com o Total no pé (' + o.ordA.ordem.join(' ') + ')', o.ordA.ordem[o.ordA.ordem.length - 1] === 'Total' && o.ordA.ordem.join() !== o.res.ordem.join());
  t(k + ' subtítulo curto (' + o.res.sub + ')', o.res.sub === '2026 · todas as vigências · todas as unidades');
}
t('quem não é admin cai no gate', /restrito/i.test(out.gate.sub) && /administradores/.test(out.gate.corpo) && out.gate.tg === 'none');
console.log(`${ok} ok · ${falha} falha(s)`); await nav.close(); srv.close(); process.exit(falha ? 1 : 0);
