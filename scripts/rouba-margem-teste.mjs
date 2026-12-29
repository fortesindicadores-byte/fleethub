// Rouba Margem: a matriz unidade × mês com as quatro fontes dubladas (números conhecidos), em 1366/1600/1920/1934 e nos dois temas.
// node scripts/rouba-margem-teste.mjs   (SHOT_DIR= salva os prints)
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
const RAIZ = process.cwd(), SHOT = process.env.SHOT_DIR || '/tmp';
const EM = fs.readFileSync(path.join(RAIZ, 'fca-automatico/index.html'), 'utf8').match(/DONO_EMAIL='([^']+)'/)[1];
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(RAIZ, u); if (u.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(0);
const PORT = srv.address().port;
// dados: jan → nov/26. CGR: dispersão 10.000 + stress veículos 1.000 + CIVF 100. A indisponibilidade saiu do painel (29/12/2026): o dublê ainda serve o dre_gerencial para provar que ele não entra na conta
const MM = Array.from({ length: 11 }, (_, i) => String(i + 1).padStart(2, '0'));
const enche = Array.from({ length: 5 }, () => ({ 'Filial Freightech': 'CDD GUARULHOS', 'Filial GINFO': 'GUARULHOS', Projeto: 'ROTA', Desconto: 0, 'Desc. Total': 0, 'Desconto Total': 0 }));
const ELITE = {
  'stress-test-frota': MM.map(m => ({ vigencia: m + '/2026', data: [{ 'Filial Freightech': 'CDD RIO DE JANEIRO', Projeto: 'ROTA', Desconto: 400 }, { 'Filial Freightech': 'CDD RIO DE JANEIRO', Projeto: 'AS', Desconto: 600 }, { 'Filial Freightech': 'PIRAI EMPURRADA', Projeto: 'EMPURRADA', Desconto: 0 }, ...enche] })),
  'stress-test-empilhadeira': MM.map(m => ({ vigencia: m + '/2026', data: [{ 'Filial GINFO': 'CUIABA', Desconto: 200, 'Desc. Total': 500 }, ...enche] })),
  'civf': MM.map(m => ({ vigencia: m + '/2026', data: [{ 'Filial Freightech': 'CDD CUIABA', Projeto: 'ROTA', 'Desconto Manutenção': 150, 'Desconto Lavagem': 100, 'Desconto Total': 250 }, { 'Filial Freightech': 'CDD RIO DE JANEIRO', Projeto: 'VANS', 'Desconto Manutenção': 0, 'Desconto Lavagem': 100, 'Desconto Total': 100 }, ...enche] })) };
const DRE = [10, 11].flatMap((m, i) => [{ id: i * 2 + 1, ano: 2026, mes: m, projeto: 'Rota - CGR', unidade: 'RIO DE JANEIRO', remunerado: -2000 }, { id: i * 2 + 2, ano: 2026, mes: m, projeto: 'Empurrada - PIR', unidade: 'PIRAI', remunerado: -3000 }]);
const KMA = MM.flatMap(m => [[m + '/2026', 'CGR', 10000, 'ROTA'], [m + '/2026', 'PIR', -4000, 'EMPURRADA']]), KMS = MM.map(m => [m + '/2026', 'x', 1500]);
const HD = ['ORÇADO', 'REMUNERADO', 'REALIZADO', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'Vigência', 'UNIDADE', 'NÍVEL 3', 'CONTA GERENCIAL'];
const re = []; for (let m = 0; m < 12; m++) for (const nv3 of ['ROTA - CGR', 'EMPURRADA - PIR', 'ROTA - CBA', 'DISTRIBUIÇÃO URBANA - ANG', 'ROTA - GRL']) re.push([2500000, 1000000, 900000, null, null, null, null, null, null, `Date(2026,${m},1)`, 'X', nv3, 'Receita Líquida']);
const gv = (hd, rows) => ({ status: 'ok', table: { cols: hd.map((l, i) => ({ id: String.fromCharCode(65 + i), label: l, type: 'string' })), rows: rows.map(r => ({ c: r.map(v => v == null ? null : { v }) })) } });
const painel = all => `<!doctype html><html><body><div id="titSub">NOV/26</div><script>var ALL=${JSON.stringify(all)}.map(function(r){return {vig:r[0],und:r[1],imp:r[2],proj:r[3]};});</script></body></html>`;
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
    if (u.includes('chart.umd') && process.env.CHART_JS) return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.CHART_JS) });
    if (u.includes('datalabels') && process.env.DATALABELS) return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.DATALABELS) });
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
  await pg.evaluate(() => { setRef('rem'); setModo('brl'); }); await pg.waitForTimeout(350);
  // o Resumo Gerencial de verdade: cards por item, evolução mensal e ranking por unidade
  const leRes = () => pg.evaluate(() => { const vw = document.getElementById('vw-resumo'), cs = [...document.querySelectorAll('#cards .kpi')], rc = cs.map(c => c.getBoundingClientRect());
    const g = [...document.querySelectorAll('#vw-resumo .gr2 > .gcard')].map(x => x.getBoundingClientRect());
    return { on: vw.classList.contains('on') && !document.getElementById('vw-mat').classList.contains('on'), tit: document.getElementById('tit').textContent,
      cards: cs.map(c => [c.querySelector('.kl').textContent.trim(), c.querySelector('.kv').textContent.trim(), c.querySelector('.km').textContent.trim(), c.querySelector('.pe').textContent.replace(/\s+/g, ' ').trim(), c.querySelector('.kv').className]),
      larg: rc.map(r => Math.round(r.width)), alt: rc.map(r => Math.round(r.height)), estoura: cs.some(c => c.scrollWidth > c.clientWidth + 1 || [...c.children].some(e => !e.classList.contains('kab') && e.getBoundingClientRect().bottom > c.getBoundingClientRect().bottom + 1)),
      dq: [...document.querySelectorAll('#dstq .dstq-l')].map(l => [l.querySelector('.dstq-u').textContent, l.querySelector('.dstq-s').textContent, l.querySelector('.dstq-s').className.replace('dstq-s ', ''), l.classList.contains('on') ? 'on' : l.classList.contains('off') ? 'off' : '']),
      graf: typeof Chart !== 'undefined' && !!Chart.getChart('ch-temp') ? Chart.getChart('ch-temp').data.datasets[0].data.map(v => v == null ? null : Math.round(v * 100) / 100) : null,
      alinha: g.length === 2 && rc.length === 5 ? [Math.abs(g[0].left - rc[0].left) <= 1, Math.abs(g[0].right - rc[2].right) <= 1, Math.abs(g[1].left - rc[3].left) <= 1, Math.abs(g[1].right - rc[4].right) <= 1] : [],
      bodySx: document.documentElement.scrollWidth > innerWidth + 1, bodySy: document.documentElement.scrollHeight > innerHeight + 1, vwSy: vw.scrollHeight > vw.clientHeight + 1, tg: document.querySelectorAll('.rm-bar .dimb').length }; });
  o.rg = await leRes(); await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}-resumo.png` });
  await pg.evaluate(() => setModo('av')); await pg.waitForTimeout(250); o.rgAv = await leRes(); await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}-resumo-av.png` }); await pg.evaluate(() => setModo('brl'));
  await pg.evaluate(() => { document.getElementById('ch-ind').value = 'disp'; chSelInd('disp'); }); await pg.waitForTimeout(250); o.rgDisp = await leRes(); await pg.evaluate(() => chSelInd('total'));
  await pg.evaluate(() => { const x = document.getElementById('ms-uni'); x._sel = new Set(['PIR']); x._render(''); atualizar(); }); await pg.waitForTimeout(250); o.rgUni = await leRes(); await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}-resumo-uni.png` });
  await pg.evaluate(() => { const x = document.getElementById('ms-uni'); x._sel = new Set(); x._render(''); atualizar(); });
  await pg.evaluate(() => setVw('total')); await pg.waitForTimeout(250);
  o.res = await le(pg); await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}.png` });
  await pg.evaluate(() => setModo('av')); await pg.waitForTimeout(200); o.av = await le(pg);
  await pg.evaluate(() => setRef('orc')); await pg.waitForTimeout(200); o.avOrc = await le(pg); await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}-av.png` });
  await pg.evaluate(() => setModo('brl')); await pg.waitForTimeout(200); o.brlOrc = await le(pg);
  await pg.evaluate(() => setRef('rem'));
  for (const v of ['disp', 'stv', 'ste', 'civf']) { await pg.evaluate(x => setVw(x), v); await pg.waitForTimeout(200); o[v] = await le(pg); }
  await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}-civf.png` });
  const tipoVis = () => pg.evaluate(() => { const x = document.getElementById('ms-tipo'); return { vis: getComputedStyle(x).display !== 'none', ops: (x._items || []).join(), sub: document.getElementById('titSub').textContent }; });
  o.tpCivf = await tipoVis();
  await pg.evaluate(() => { const x = document.getElementById('ms-tipo'); x._sel = new Set(['Lavação']); x._render(''); atualizar(); }); await pg.waitForTimeout(250); o.civfLav = await le(pg); o.tpLav = await tipoVis();
  await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}-civf-tipo.png` });
  await pg.evaluate(() => { const x = document.getElementById('ms-tipo'); x._sel = new Set(['Manutenção']); x._render(''); atualizar(); }); await pg.waitForTimeout(200); o.civfMan = await le(pg);
  await pg.evaluate(() => setVw('total')); await pg.waitForTimeout(200); o.totTipo = await le(pg); o.tpTot = await tipoVis();
  await pg.evaluate(() => { const x = document.getElementById('ms-tipo'); x._sel = new Set(); x._render(''); setVw('civf'); }); await pg.waitForTimeout(200);
  // Projeto (todas as visões) e Quinzena (só empilhadeiras)
  const fil = id => pg.evaluate(i => { const x = document.getElementById(i); return { vis: getComputedStyle(x).display !== 'none', ops: (x._items || []).join() }; }, id);
  const marca = (id, vs) => pg.evaluate(([i, v]) => { const x = document.getElementById(i); x._sel = new Set(v); x._render(''); atualizar(); }, [id, vs]);
  o.pjCivf = await fil('ms-proj'); o.qzCivf = await fil('ms-qz');
  await pg.evaluate(() => setVw('stv')); await marca('ms-proj', ['AUTO SERVIÇO']); await pg.waitForTimeout(200); o.stvAs = await le(pg); o.subPj = await pg.evaluate(() => document.getElementById('titSub').textContent);
  await pg.evaluate(() => setVw('total')); await marca('ms-proj', ['ROTA']); await pg.waitForTimeout(200); o.totRota = await le(pg);
  await pg.evaluate(() => setModo('av')); await pg.waitForTimeout(200); o.totRotaAv = await le(pg); await pg.evaluate(() => setModo('brl'));
  await pg.evaluate(() => setVw('resumo')); await pg.waitForTimeout(250); o.rgRota = await leRes(); await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}-resumo-proj.png` });
  await marca('ms-proj', []);
  await pg.evaluate(() => setVw('ste')); await pg.waitForTimeout(200); o.qzSte = await fil('ms-qz');
  await marca('ms-qz', ['1ª quinzena']); await pg.waitForTimeout(200); o.ste1 = await le(pg); await pg.screenshot({ path: `${SHOT}/rm-${w}-${tema}-ste-qz.png` });
  await marca('ms-qz', ['2ª quinzena']); await pg.waitForTimeout(200); o.ste2 = await le(pg);
  await pg.evaluate(() => setVw('total')); await pg.waitForTimeout(200); o.totQz = await le(pg);
  await marca('ms-qz', []); await pg.evaluate(() => setVw('civf')); await pg.waitForTimeout(200);
  await pg.evaluate(() => { setVw('total'); const x = document.getElementById('ms-uni'); x._sel = new Set(['CGR', 'PIR']); x._render(''); atualizar(); }); await pg.waitForTimeout(200); o.uni = await le(pg);
  await pg.evaluate(() => { const x = document.getElementById('ms-uni'); x._sel = new Set(); x._render(''); const v = document.getElementById('ms-vig'); v._sel = new Set(['NOV/26']); v._render(''); atualizar(); }); await pg.waitForTimeout(200); o.vig = await le(pg);
  o.vigOpts = await pg.evaluate(() => document.getElementById('ms-vig')._items);
  await pg.evaluate(() => { const v = document.getElementById('ms-vig'); v._sel = new Set(); v._render(''); atualizar(); });
  await pg.click('#rm-tab thead th:nth-child(1)'); await pg.waitForTimeout(250); o.ordA = await le(pg);
  o.errs = errs; out[w + 'x' + h + ' ' + tema] = o; await ctx.close();
}
{ const { pg, ctx } = await abre(1600, 900, 'dark', { outro: true }); out.gate = await pg.evaluate(() => ({ sub: document.getElementById('titSub').textContent, corpo: document.getElementById('rm-body').textContent, tg: getComputedStyle(document.querySelector('.rm-bar')).display })); await ctx.close(); }
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log('  FALHA:', n); } };
for (const [k, o] of Object.entries(out)) { if (k === 'gate') continue;
  t(k + ' sem erro de página ' + o.errs.join(' | '), !o.errs.length);
  for (const v of ['res', 'av', 'avOrc', 'disp', 'stv', 'ste', 'civf', 'uni', 'vig']) { t(`${k} ${v} sem rolagem lateral na tabela`, !o[v].sx); t(`${k} ${v} sem rolagem de página`, !o[v].bodySx && !o[v].bodySy); t(`${k} ${v} filtros numa linha (${o[v].fb})`, Math.max(...o[v].fb) - Math.min(...o[v].fb) <= 2 && o[v].f0 > o[v].titR); }
  t(k + ' menu: Resumo Gerencial e os quatro, sem a indisponibilidade (' + o.menu + ')', o.menu === 'Resumo Gerencial · Total Frota · Dispersão de Km · Stress Test Veículos · Stress Test Empilhadeiras · CIVF' && o.res.tit === 'Total Frota');
  // Resumo Gerencial: jan→nov, todas as unidades. Total = 9.350 × 11 = 102.850; dispersão (10.000 − 4.000 + 1.500) × 11 = 82.500;
  // stress veículos 1.000 × 11; empilhadeiras 500 × 11; CIVF 350 × 11. Receita rem. = 5 × 1 mi × 11 → AV do total 0,19%
  t(k + ' Resumo Gerencial abre primeiro, com a visão dele (' + o.rg.tit + ')', o.rg.on && o.rg.tit === 'Resumo Gerencial');
  t(k + ' Resumo: 5 cards (' + o.rg.cards.map(c => c[0] + ' ' + c[1]).join(' · ') + ')', o.rg.cards.map(c => c[0]).join() === 'Total Frota,Dispersão de Km,Stress Test Veículos,Stress Test Empilhadeiras,CIVF' && o.rg.cards.map(c => c[1]).join() === '-102.850,-82.500,-11.000,-5.500,-3.850');
  t(k + ' Resumo: card com o farol vermelho no débito e o AV na linha pequena (' + o.rg.cards[0][2] + ')', / r$/.test(o.rg.cards[0][4]) && /^-0,19% da receita/.test(o.rg.cards[0][2]));
  t(k + ' Resumo: MoM e Evol. no pé de todo card (' + o.rg.cards[0][3] + ')', o.rg.cards.every(c => /^MoM .+Evol\. .+/.test(c[3])));
  t(k + ' Resumo: cards do mesmo tamanho e nada estoura (' + o.rg.larg.join(',') + ' × ' + o.rg.alt.join(',') + ')', Math.max(...o.rg.larg) - Math.min(...o.rg.larg) <= 1 && Math.max(...o.rg.alt) - Math.min(...o.rg.alt) <= 1 && !o.rg.estoura);
  t(k + ' Resumo: gráfico e ranking nas colunas dos cards', o.rg.alinha.length === 4 && o.rg.alinha.every(Boolean));
  t(k + ' Resumo: evolução mensal do Total, 12 meses, dezembro sem dado (' + (o.rg.graf || []).slice(0, 3) + ')', !!o.rg.graf && o.rg.graf.length === 12 && o.rg.graf[0] === 9350 && o.rg.graf[10] === 9350 && o.rg.graf[11] == null);
  t(k + ' Resumo: por unidade do pior para o melhor (' + o.rg.dq.slice(0, 2).map(x => x.join(' ')).join(' · ') + ' … ' + o.rg.dq[o.rg.dq.length - 1].join(' ') + ')', o.rg.dq[0][0] === 'CGR' && o.rg.dq[0][1] === '-122.100' && o.rg.dq[0][2] === 'r' && o.rg.dq[o.rg.dq.length - 1][0] === 'PIR' && o.rg.dq[o.rg.dq.length - 1][1] === '44.000' && o.rg.dq[o.rg.dq.length - 1][2] === 'g');
  t(k + ' Resumo em AV: MoM e Evol. em pp em todo card (' + o.rgAv.cards.map(c => c[3]).join(' | ') + ')', !o.rgAv.estoura && o.rgAv.cards.every(c => /^MoM [▲▼] \d+,\d\d pp ?Evol\. [▲▼] \d+,\d\d pp$/.test(c[3])));
  t(k + ' Resumo em AV: card em % e o R$ na linha pequena (' + o.rgAv.cards[0][1] + ' · ' + o.rgAv.cards[0][2] + ')', o.rgAv.cards[0][1] === '-0,19%' && o.rgAv.cards[0][2] === '-102.850');
  t(k + ' Resumo: o seletor troca o item do gráfico e do ranking (' + (o.rgDisp.graf || []).slice(0, 1) + ' · ' + o.rgDisp.dq[0].join(' ') + ')', !!o.rgDisp.graf && o.rgDisp.graf[0] === 7500 && o.rgDisp.dq[0][0] === 'CGR' && o.rgDisp.dq[0][1] === '-110.000');
  t(k + ' Resumo com a unidade filtrada: o ranking mantém todas e só PIR fica em evidência; os cards seguem o filtro (' + o.rgUni.dq.map(x => x[0] + (x[3] ? ':' + x[3] : '')).join(' ') + ' · ' + o.rgUni.cards[0][1] + ')', o.rgUni.dq.length === o.rg.dq.length && o.rgUni.dq.filter(x => x[3] === 'on').map(x => x[0]).join() === 'PIR' && o.rgUni.dq.filter(x => x[3] === 'off').length === o.rg.dq.length - 1 && o.rgUni.cards[0][1] === '44.000');
  t(k + ' Resumo sem rolagem e com os 4 toggles na barra', !o.rg.bodySx && !o.rg.bodySy && !o.rg.vwSy && o.rg.tg === 4);
  t(k + ' 14 colunas: Unidade, os 12 meses e o Acum no fim', o.res.hd.length === 14 && o.res.hd[0] === 'Unidade' && o.res.hd[1] === 'JAN/26' && o.res.hd[12] === 'DEZ/26' && o.res.hd[13] === 'Acum');
  t(k + ' Resumo soma tudo: CGR jan 11.100 · nov 11.100 · acum 122.100 (' + [o.res.L.CGR[1], o.res.L.CGR[11], o.res.L.CGR[13]] + ')', o.res.L.CGR[1] === '-11.100' && o.res.L.CGR[11] === '-11.100' && o.res.L.CGR[13] === '-122.100');
  t(k + ' dezembro sem dado = traço', o.res.L.CGR[12] === '—');
  t(k + ' dispersão a favor entra positiva, crédito (PIR nov ' + o.res.L.PIR[11] + ')', o.res.L.PIR[11] === '4.000' && o.res.L.PIR[1] === '4.000');
  t(k + ' Total no fim: nov 9.350 (' + (o.res.L.Total || [])[11] + ')', o.res.ordem[o.res.ordem.length - 1] === 'Total' && o.res.L.Total[11] === '-9.350');
  t(k + ' do pior para o melhor (' + o.res.ordem.slice(0, 5).join(' ') + ')', o.res.ordem[0] === 'CGR' && o.res.ordem.indexOf('PIR') > o.res.ordem.indexOf('GRL'));
  t(k + ' Total no tom do cabeçalho', o.res.totBg === o.res.thBg);
  t(k + ' negrito só nas totalizadoras: mês ' + o.res.peso[0] + ' · Acum ' + o.res.peso[1] + ' · Total ' + o.res.peso[2], +o.res.peso[0] <= 400 && +o.res.peso[1] >= 700 && +o.res.peso[2] >= 700);
  t(k + ' perda em vermelho (' + o.res.cor[0] + ')', o.res.cor[0] !== o.res.cor[1] && /^rgb\(255, ?(0|82)/.test(o.res.cor[0]));
  t(k + ' unidade pela sigla da tela (ANH, GOI)', !!o.res.L.ANH && !!o.res.L.GOI && !o.res.L.ANG);
  t(k + ' AV vs Rem.: CGR nov 1,11% (' + o.av.L.CGR[11] + ')', o.av.L.CGR[11] === '-1,11%' && o.av.tg.filter(x => x[2]).map(x => x[3]).join() === 'vs Rem.,AV');
  t(k + ' AV vs Orç.: CGR nov 0,44% (' + o.avOrc.L.CGR[11] + ')', o.avOrc.L.CGR[11] === '-0,44%' && o.avOrc.tg.filter(x => x[2]).map(x => x[3]).join() === 'vs Orç.,AV');
  t(k + ' AV do Total: 9.350 ÷ 12,5 mi = 0,07% (' + o.avOrc.L.Total[11] + ')', o.avOrc.L.Total[11] === '-0,07%');
  t(k + ' Δ BRL não muda com a referência', o.brlOrc.L.CGR[11] === '-11.100');
  t(k + ' toggles: quatro, do mesmo tamanho em cada grupo (' + o.res.tg.map(x => x[0] + 'x' + x[1]).join(' ') + ')', o.res.tg.length === 4 && o.res.tg[0][0] === o.res.tg[1][0] && o.res.tg[2][0] === o.res.tg[3][0] && new Set(o.res.tg.map(x => x[1])).size === 1 && o.res.tg.map(x => x[3]).join() === 'vs Rem.,vs Orç.,Δ BRL,AV');
  t(k + ' Dispersão de Km: CGR 10.000, PIR -4.000 e a Seara 1.500', o.disp.tit === 'Dispersão de Km' && o.disp.L.CGR[5] === '-10.000' && o.disp.L.PIR[5] === '4.000' && o.disp.L.ANH[5] === '-1.500' && o.disp.L.CBA[5] === '—');
  t(k + ' Stress Test Veículos: CGR 1.000, PIR 0 (teve dado, sem desconto), CBA sem dado', o.stv.L.CGR[3] === '-1.000' && o.stv.L.PIR[3] === '0' && o.stv.L.CBA[3] === '—' && o.stv.L.CGR[13] === '-11.000');
  t(k + ' Stress Test Empilhadeiras: CBA 500', o.ste.L.CBA[3] === '-500' && o.ste.L.CGR[3] === '—');
  t(k + ' CIVF: filtro Tipo só na visão CIVF, com Manutenção e Lavação (' + o.tpCivf.ops + ')', o.tpCivf.vis && o.tpCivf.ops === 'Manutenção,Lavação' && !o.tpTot.vis);
  t(k + ' CIVF · Lavação: CBA 100 e CGR 100, e o subtítulo diz o tipo (' + o.civfLav.L.CBA[3] + ' · ' + o.civfLav.L.CGR[3] + ')', o.civfLav.L.CBA[3] === '-100' && o.civfLav.L.CGR[3] === '-100' && /Lavação/.test(o.tpLav.sub) && Math.max(...o.civfLav.fb) - Math.min(...o.civfLav.fb) <= 2);
  t(k + ' CIVF · Manutenção: CBA 150 e CGR 0 (' + o.civfMan.L.CBA[3] + ' · ' + o.civfMan.L.CGR[3] + ')', o.civfMan.L.CBA[3] === '-150' && o.civfMan.L.CGR[3] === '0');
  t(k + ' Total Frota não muda com o Tipo marcado no CIVF', JSON.stringify(o.totTipo.L) === JSON.stringify(o.res.L));
  t(k + ' Projeto no topo de toda visão, na ordem do portal (' + o.pjCivf.ops + ')', o.pjCivf.vis && o.pjCivf.ops === 'ROTA,VAN,AUTO SERVIÇO,EMPURRADA,ARMAZÉM,DISTRIBUIÇÃO URBANA');
  t(k + ' Stress Test Veículos · Auto Serviço: CGR 600 e quem não tem o projeto fica sem dado (' + o.stvAs.L.CGR[3] + ' · ' + o.stvAs.L.GRL[3] + ' · ' + o.subPj + ')', o.stvAs.L.CGR[3] === '-600' && o.stvAs.L.GRL[3] === '—' && /AUTO SERVIÇO/.test(o.subPj) && Math.max(...o.stvAs.fb) - Math.min(...o.stvAs.fb) <= 2 && !o.stvAs.sx);
  t(k + ' Total Frota · Rota: CGR = dispersão 10.000 + stress 400 (' + o.totRota.L.CGR[3] + '), CBA só o CIVF 250 (' + o.totRota.L.CBA[3] + ') e PIR sem dado (' + o.totRota.L.PIR[3] + ')', o.totRota.L.CGR[3] === '-10.400' && o.totRota.L.CBA[3] === '-250' && o.totRota.L.PIR[3] === '—');
  t(k + ' Total Frota · Rota em AV: a receita é a do projeto (' + o.totRotaAv.L.CGR[3] + ')', o.totRotaAv.L.CGR[3] === '-1,04%');
  t(k + ' Resumo · Rota: card Total Frota e a lista Por unidade seguem o projeto (' + o.rgRota.cards[0][1] + ' · ' + o.rgRota.dq.map(x => x[0]).join(' ') + ')', o.rgRota.cards[0][1] === '-117.150' && o.rgRota.dq[0][0] === 'CGR' && !o.rgRota.estoura);
  t(k + ' Quinzena só no Stress Test Empilhadeiras (' + o.qzSte.ops + ')', o.qzSte.vis && o.qzSte.ops === '1ª quinzena,2ª quinzena' && !o.qzCivf.vis);
  t(k + ' Empilhadeiras · 1ª quinzena 200 e 2ª quinzena 300 em CBA (' + o.ste1.L.CBA[3] + ' · ' + o.ste2.L.CBA[3] + ')', o.ste1.L.CBA[3] === '-200' && o.ste2.L.CBA[3] === '-300' && Math.max(...o.ste1.fb) - Math.min(...o.ste1.fb) <= 2);
  t(k + ' Total Frota não muda com a Quinzena marcada nas empilhadeiras', JSON.stringify(o.totQz.L) === JSON.stringify(o.res.L));
  t(k + ' CIVF: CBA 250 e CGR 100', o.civf.L.CBA[3] === '-250' && o.civf.L.CGR[3] === '-100');
  t(k + ' filtro Unidade recorta as linhas (' + o.uni.ordem.join(' ') + ')', o.uni.ordem.join() === 'CGR,PIR,Total');
  t(k + ' filtro Vigência: os meses continuam e só o marcado tem dado', o.vig.hd.length === 14 && o.vig.L.CGR[11] === '-11.100' && o.vig.L.CGR[10] === '—' && o.vig.L.CGR[13] === '-11.100');
  t(k + ' Vigência do mais recente ao mais antigo, só meses com dado (' + o.vigOpts.slice(0, 2) + ')', o.vigOpts[0] === 'NOV/26' && o.vigOpts.length === 11);
  t(k + ' ordena pelo cabeçalho com o Total no pé (' + o.ordA.ordem.join(' ') + ')', o.ordA.ordem[o.ordA.ordem.length - 1] === 'Total' && o.ordA.ordem.join() !== o.res.ordem.join());
  t(k + ' subtítulo curto (' + o.res.sub + ')', o.res.sub === '2026 · todas as vigências · todas as unidades');
}
t('quem não é admin cai no gate', /restrito/i.test(out.gate.sub) && /administradores/.test(out.gate.corpo) && out.gate.tg === 'none');
console.log(`${ok} ok · ${falha} falha(s)`); await nav.close(); srv.close(); process.exit(falha ? 1 : 0);
