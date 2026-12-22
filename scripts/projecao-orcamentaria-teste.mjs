// Projeção Orçamentária: a matriz com DRE, receita e km dublados (números conhecidos), em 1366/1934/1600 e nos dois temas.
// node scripts/projecao-orcamentaria-teste.mjs   (SHOT_DIR= salva os prints)
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
const RAIZ = process.cwd(), SHOT = process.env.SHOT_DIR || '/tmp';
const EM = fs.readFileSync(path.join(RAIZ, 'fca-automatico/index.html'), 'utf8').match(/DONO_EMAIL='([^']+)'/)[1];
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(RAIZ, u); if (u.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(0);
const PORT = srv.address().port;
// dados: 2 unidades, jan/25 → dez/26 (dez/26 parcial), custo = taxa × km
const UN = [['ROTA - CGR', 3.0, 100000], ['AUTO SERVIÇO - CGR', 2.0, 30000], ['ROTA - PIR', 2.5, 50000], ['EMPURRADA - PIR', 4.0, 300000], ['APOIO - CBA', 0, 0], ['ROTA (VAN) - GRL', 1.0, 8000], ['DISTRIBUIÇÃO URBANA - ANG', 2.2, 110000]];
const CT = [['Combustíveis Veiculos e Equipamentos', .6], ['Fluídos (Arla)', .02], ['Manutenção de Veículos e Equipamentos', .2], ['Contratos de Manutenção Fabricante', .08], ['Pneus Novos', .06], ['Recapagens e Outros Serviços', .04]];
const fr = [], re = [], km = [];
for (let y = 2025; y <= 2026; y++) for (let m = 0; m < 12; m++) {
  const saz = 1 + 0.1 * Math.sin(m), parc = (y === 2026 && m === 11) ? 0.5 : 1;
  for (const [nv3, tx, kmB] of UN) {
    const k = kmB * saz * parc, vig = `Date(${y},${m},1)`;
    if (kmB && !(y === 2026 && m === 11)) { const r = Array(40).fill(null); r[0] = vig; r[14] = nv3.toUpperCase(); r[31] = k * .9; r[32] = k; km.push(r); }
    for (const [c, p] of CT) fr.push([0, 0, kmB ? -(tx * p * k) : -(c.startsWith('Manut') ? 20000 * parc : 0), null, null, null, null, null, null, vig, 'X', nv3, c]);
    fr.push([0, 0, m === 0 ? -50000 : 0, null, null, null, null, null, null, vig, 'X', nv3, 'IPVA e Licenciamento de Veículos']);
    re.push([0, 0, (kmB ? tx * k * 3 : 200000) * parc, null, null, null, null, null, null, vig, 'X', nv3, 'Receita Líquida']);
  }
}
const HD = ['ORÇADO', 'REMUNERADO', 'REALIZADO', 'c3', 'c4', 'KM REM', 'KM REAL', 'c7', 'c8', 'Vigência', 'UNIDADE', 'NÍVEL 3', 'CONTA GERENCIAL'];
const gv = (hd, rows) => ({ status: 'ok', table: { cols: hd.map((l, i) => ({ id: String.fromCharCode(65 + i), label: l, type: 'string' })), rows: rows.map(r => ({ c: r.map(v => v == null ? null : { v }) })) } });
const nav = await chromium.launch();
const out = {};
for (const [w, h, tema] of (process.env.TAM ? [process.env.TAM.split(',')] : [[1366, 768, 'dark'], [1934, 940, 'dark'], [1856, 910, 'dark'], [1600, 900, 'light']])) {
  const ctx = await nav.newContext({ viewport: { width: +w, height: +h }, serviceWorkers: 'block', timezoneId: 'America/Sao_Paulo' });
  await ctx.addInitScript(([t]) => { try { sessionStorage.setItem('gem_hub', '1'); localStorage.setItem('bi_theme', t); } catch (e) { }
    const R = Date, T0 = new R('2026-12-22T15:00:00Z').getTime(), d0 = R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(T0 + (R.now() - d0)); } static now() { return T0 + (R.now() - d0); } } window.Date = D; }, [tema === 'light' ? 'light' : 'dark']);
  await ctx.route('**/*', async r => { const u = r.request().url();
    if (u.startsWith('http://localhost')) return r.continue();
    if (u.includes('supabase-js')) return r.fulfill({ contentType: 'text/javascript', body: `window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{email:${JSON.stringify(process.env.OUTRO ? 'x@y.z' : EM)}}}}})},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null})}),order:()=>({range:async()=>({data:[],error:{message:'x'}})})})})})};` });
    if (u.includes('docs.google.com')) { const s = decodeURIComponent(u); const j = s.includes('sheet=Frota') ? gv(HD, fr) : s.includes('Receita') ? gv(HD, re) : s.includes('Dispers') ? gv(Array(40).fill(''), km) : s.includes('gid=1982300845') ? gv(Array(12).fill(''), []) : gv([], []);
      const mh = s.match(/responseHandler:([\w.]+)/); return r.fulfill({ contentType: 'text/javascript', body: (mh ? mh[1] : 'google.visualization.Query.setResponse') + '(' + JSON.stringify(j) + ');' }); }
    return r.abort(); });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await pg.goto(`http://localhost:${PORT}/projecao-orcamentaria/index.html`);
  await pg.waitForFunction(() => /realizado|proje|restrito|Erro|Sem/i.test(document.getElementById('titSub').textContent), null, { timeout: 60000 });
  await pg.waitForTimeout(1200);
  const le = async () => pg.evaluate(() => { const t = document.getElementById('po-tab'), w = t.closest('.twrap') || t.parentElement; const rs = [...t.querySelectorAll('tbody tr')];
    const tx = r => [...r.children].map(c => c.textContent.trim());
    const st = c => getComputedStyle(c), ap = rs.find(r => /APOIO/.test(r.textContent)), i0 = rs.indexOf(ap), cg = rs.find(r => /^CGR/.test(r.textContent.trim()));
    return { sub: document.getElementById('titSub').textContent, tit: document.getElementById('tit').textContent, n: rs.length, l0: ap && tx(ap), l1: ap && tx(rs[i0 + 1]), tot: rs.length && tx(rs[rs.length - 1]),
      subs: rs.filter(r => r.classList.contains('sub')).map(r => r.cells[0].textContent.trim()), subBg: (rs.find(r => r.classList.contains('sub')) || {}).cells ? st(rs.find(r => r.classList.contains('sub')).cells[0]).backgroundColor : '',
      vl: cg ? [...cg.cells].map(c => parseFloat(st(c).borderRightWidth) > 0 ? 1 : 0).join('') : '', vlTot: [...rs[rs.length - 1].cells].some(c => parseFloat(st(c).borderRightWidth) > 0),
      gFim: cg ? [st(cg.cells[0]).borderBottomColor, st(cg.cells[3]).borderBottomColor] : [], cls: t.className, filtros: ['ms-pac', 'ms-cta'].map(i => getComputedStyle(document.getElementById(i)).display), hd: [...t.querySelectorAll('thead th')].map(x => x.textContent),
      tabW: t.scrollWidth, wrapW: w.clientWidth, sx: w.scrollWidth > w.clientWidth + 1, bodySx: document.documentElement.scrollWidth > innerWidth + 1, bodySy: document.documentElement.scrollHeight > innerHeight + 1,
      fs: getComputedStyle(t.querySelector('tbody td')).fontSize, thBg: getComputedStyle(t.querySelector('thead th')).backgroundColor, card: getComputedStyle(t.closest('.card')).backgroundColor,
      topH: document.querySelector('.top').getBoundingClientRect().height, anoSel: [...document.getElementById('ms-ano')._sel] }; });
  const ab = await pg.evaluate(() => ({ tit: document.getElementById('tit').textContent, menu: [...document.querySelectorAll('.s-item[data-vw]')].map(b => b.textContent.trim()).join(' · ') }));
  await pg.evaluate(() => setVw('nominal')); await pg.waitForTimeout(300);
  const o = { nominal: await le(), ab };
  await pg.screenshot({ path: `${SHOT}/po-${w}-${tema}.png` });
  await pg.evaluate(() => setVw('av')); await pg.waitForTimeout(300); o.av = await le();
  await pg.evaluate(() => setVw('rskm')); await pg.waitForTimeout(300); o.rskm = await le();
  await pg.evaluate(() => setVw('rec')); await pg.waitForTimeout(300); o.rec = await le();
  await pg.evaluate(() => setVw('km')); await pg.waitForTimeout(300); o.km = await le(); await pg.screenshot({ path: `${SHOT}/po-${w}-${tema}-km.png` });
  await pg.evaluate(() => { setVw('nominal'); const w = document.getElementById('ms-ano'); w._sel = new Set(['2026']); w._render(''); atualizar(); }); await pg.waitForTimeout(300); o.a2026 = await le();
  await pg.evaluate(() => { const w = document.getElementById('ms-uni'); w._sel = new Set(['PIR']); w._render(''); cascata(); atualizar(); }); await pg.waitForTimeout(300); o.pir = await le();
  o.projOpts = await pg.evaluate(() => document.getElementById('ms-proj')._items);
  await pg.screenshot({ path: `${SHOT}/po-${w}-${tema}-pir.png` });
  o.errs = errs; out[w + 'x' + h + ' ' + tema] = o; await ctx.close();
}
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log('  FALHA:', n); } };
for (const [k, o] of Object.entries(out)) {
  t(k + ' sem erro de página', !o.errs.length);
  for (const v of ['nominal', 'av', 'rskm', 'km', 'rec', 'a2026', 'pir']) { t(`${k} ${v} sem rolagem lateral na tabela (${o[v].tabW}/${o[v].wrapW} ${o[v].cls})`, !o[v].sx); t(`${k} ${v} sem rolagem de página`, !o[v].bodySx && !o[v].bodySy); t(`${k} ${v} filtros numa linha`, o[v].topH < 110); }
  t(k + ' abre no ano a projetar (2027)', o.nominal.anoSel[0] === '2027' && /proje/.test(o.nominal.sub));
  t(k + ' 17 colunas: Unidade, Projeto, Pacote, Conta, Acum e os 12 meses', o.nominal.hd.length === 17 && o.nominal.hd[4] === 'Acum' && o.nominal.hd[5] === 'JAN/27');
  t(k + ' menu na ordem e abre na 1ª (' + o.ab.menu + ')', o.ab.tit === 'Receita Líquida' && o.ab.menu === 'Receita Líquida · Custo Nominal · AV · Km · R$/km');
  t(k + ' linha Total no fim', o.nominal.tot[0] === 'Total' && /mi$/.test(o.nominal.tot[1]));
  t(k + ' totalizador de cada unidade (' + o.nominal.subs.join(' · ') + ')', o.nominal.subs.length === 5 && o.nominal.subs.includes('Total CGR') && o.nominal.subs.includes('Total PIR'));
  t(k + ' totalizador no tom do cabeçalho', o.nominal.subBg === o.nominal.thBg);
  t(k + ' linhas verticais em Unidade, Projeto, Pacote, Conta e Acum (' + o.nominal.vl + ')', o.nominal.vl.startsWith('11111') && !o.nominal.vl.slice(5).includes('1'));
  t(k + ' sem linha vertical por cima do Total', !o.nominal.vlTot);
  t(k + ' a unidade não tem filete por dentro do grupo', o.nominal.gFim[0] !== o.nominal.gFim[1]);
  t(k + ' com uma unidade só não há totalizador de unidade', o.pir.subs.length === 0);
  t(k + ' Armazém sem km: média mensal no nominal e traço no R$/km', o.nominal.l0[5] === '20.000' && o.rskm.l0[5] === '—');
  t(k + ' IPVA projetado só no mês do ano anterior', o.nominal.l1[5] === '50.000' && o.nominal.l1[6] === '—');
  t(k + ' AV em %', /%$/.test(o.av.tot[1]));
  t(k + ' Km: Unidade, Projeto, Acum e os 12 meses, sem Pacote e Conta', o.km.hd.length === 15 && o.km.hd[2] === 'Acum' && o.km.tit === 'Km' && o.km.filtros.join() === 'none,none' && o.nominal.filtros.join() !== 'none,none');
  t(k + ' Receita Líquida: Unidade, Projeto, Acum e os 12 meses, com total geral e por unidade', o.rec.hd.length === 15 && o.rec.tit === 'Receita Líquida' && o.rec.filtros.join() === 'none,none' && o.rec.tot[0] === 'Total' && /mi$/.test(o.rec.tot[1]) && o.rec.subs.includes('Total PIR'));
  t(k + ' Receita Líquida: Armazém sem km sai pela média mensal (200.000)', o.rec.l0 && o.rec.l0[3] === '200.000');
  t(k + ' Km: total e totalizadores por unidade', o.km.tot[0] === 'Total' && o.km.subs.includes('Total CGR') && !/APOIO/.test(JSON.stringify(o.km.l0 || '')));
  t(k + ' 2026: realizado até NOV/26 e dezembro projetado', /realizado até NOV\/26 · projeção de DEZ\/26/.test(o.a2026.sub));
  t(k + ' filtro Unidade recorta as linhas e o filtro Projeto', o.pir.n < o.a2026.n && o.projOpts.join() === 'EMPURRADA,ROTA');
}
console.log(`${ok} ok · ${falha} falha(s)`); await nav.close(); srv.close(); process.exit(falha ? 1 : 0);
