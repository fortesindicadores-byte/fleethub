// Preventivas Seara: Resumo no padrão (cards com farol e MoM/Evol., filtros do topo, gráfico com meta) e a visão Alinhamento,
// com o banco dublado (números conhecidos), em 1366/1600/1920/1934 e nos dois temas.
// CHART_JS=… DATALABELS=… node scripts/preventivas-seara-teste.mjs   (SHOT_DIR= salva os prints)
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
const RAIZ = process.cwd(), SHOT = process.env.SHOT_DIR || '/tmp';
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(RAIZ, u); if (u.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(0);
const PORT = srv.address().port;
// "hoje" = 22/12/2026. 10 veículos (2 modelos). Montadora: 6 lançadas em 2026 (no prazo), 4 nunca. Frio: 5 em 01/11 (no prazo), 2 em 05/09 (venceram em 04/12), 3 nunca.
// Alinhamento: 3 em 01/10 (no prazo), 7 nunca.
const PL = Array.from({ length: 10 }, (_, i) => 'SEA' + i + 'A' + String(10 + i));
const VEICS = PL.map((p, i) => ({ placa: p, modelo: i < 6 ? 'VW 11.180' : 'VW 9.170', tipo_veiculo: 'Caminhão', unidade: 'ANG' }));
let id = 0; const L = [];
PL.slice(0, 6).forEach(p => L.push({ id: ++id, unidade: 'ANG', placa: p, escopo: 'montadora', tipo: 'L', data: '2026-09-10', km: 50000, obs: null }));
PL.slice(0, 5).forEach(p => L.push({ id: ++id, unidade: 'ANG', placa: p, escopo: 'frio', tipo: 'Básica', data: '2026-11-01', km: null, obs: null }));
PL.slice(5, 7).forEach(p => L.push({ id: ++id, unidade: 'ANG', placa: p, escopo: 'frio', tipo: 'Básica', data: '2026-09-05', km: null, obs: null }));
PL.slice(0, 3).forEach(p => L.push({ id: ++id, unidade: 'ANG', placa: p, escopo: 'alinhamento', tipo: null, data: '2026-10-01', km: null, obs: null }));
const HOD = PL.slice(0, 8).flatMap(p => [{ placa: p, km: 50000, data: '2026-09-10' }, { placa: p, km: 56000, data: '2026-12-20' }]);
const SB = `window.__ins=[];window.supabase={createClient:function(){
  var T={ativos_manual:${JSON.stringify(VEICS)},preventiva_lanc:${JSON.stringify(L)},hodometro_leitura:${JSON.stringify(HOD)}};
  function q(t){ var op='sel',pay=null; var o={select:function(){return o;},eq:function(){return o;},in:function(){return o;},order:function(){return o;},limit:function(){return o;},
    insert:function(p){op='ins';pay=p;return o;},update:function(p){op='upd';pay=p;return o;},
    maybeSingle:async function(){ return {data:t==='fca_profiles'?{nome:'TESTE',unidade:'ANG',is_admin:true}:null,error:null}; },
    then:function(ok,er){ var r; if(op==='ins'){ if(window.__semSql&&pay.escopo==='alinhamento') r={data:null,error:{message:'new row violates check constraint "preventiva_lanc_escopo_check"'}}; else { pay.id=9000+T[t].length; T[t].push(pay); window.__ins.push(pay); r={data:null,error:null}; } }
      else r={data:(T[t]||[]).slice().sort(function(a,b){return String(a.data||'').localeCompare(String(b.data||''));}),error:null}; return Promise.resolve(r).then(ok,er); }}; return o; }
  return {auth:{getSession:async function(){return {data:{session:{user:{id:'u1',email:'x@y.z'}}}};}},from:q}; }};`;
const nav = await chromium.launch(); const out = {};
async function abre(w, h, tema) {
  const ctx = await nav.newContext({ viewport: { width: +w, height: +h }, serviceWorkers: 'block', timezoneId: 'America/Sao_Paulo' });
  await ctx.addInitScript(([t]) => { try { sessionStorage.setItem('gem_hub', '1'); localStorage.setItem('bi_theme', t); } catch (e) { }
    const R = Date, T0 = new R('2026-12-22T15:00:00Z').getTime(), d0 = R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(T0 + (R.now() - d0)); } static now() { return T0 + (R.now() - d0); } } window.Date = D; }, [tema]);
  await ctx.route('**/*', async r => { const u = r.request().url();
    if (u.startsWith('http://localhost')) return r.continue();
    if (u.includes('supabase-js')) return r.fulfill({ contentType: 'text/javascript', body: SB });
    if (u.includes('chart.js') && process.env.CHART_JS) return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.CHART_JS, 'utf8') });
    if (u.includes('datalabels') && process.env.DATALABELS) return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.DATALABELS, 'utf8') });
    return r.abort(); });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await pg.goto(`http://localhost:${PORT}/preventivas-seara/index.html`);
  try { await pg.waitForFunction(() => /%/.test(document.getElementById("gAder").textContent), null, { timeout: 15000 }); } catch (e) { console.log("NÃO CARREGOU", errs.join(" | "), await pg.evaluate(() => document.getElementById("cols").innerText.slice(0, 300))); throw e; }
  await pg.waitForTimeout(900);
  return { pg, ctx, errs };
}
const res = pg => pg.evaluate(() => { const g = id => document.getElementById(id), tx = id => g(id).textContent.trim(), ks = [...document.querySelectorAll('#psKpis .kpi')];
  const r = e => e.getBoundingClientRect(), top = document.querySelector('.top'), ft = [...top.querySelectorAll('.ms-wrap')].filter(x => getComputedStyle(x).display !== 'none');
  const cT = r(g('tit')), yc = cT.top + cT.height / 2;
  return { tit: tx('tit'), sub: tx('titSub'), ader: tx('gAder'), mont: tx('gMont'), frio: tx('gFrio'), alin: tx('gAlin'), ven: tx('gVen'), ate: tx('gAte'), ok: tx('gOk'), sem: document.getElementById('gSem') ? 'tem' : 'saiu', montM: tx('gMontM'), frioM: tx('gFrioM'), alinM: tx('gAlinM'),
    pe: ['peAder', 'peMont', 'peFrio', 'peAlin', 'peVen', 'peAte', 'peOk'].map(tx), km: tx('gAderM'),
    larg: ks.map(k => Math.round(r(k).width)), alt: ks.map(k => Math.round(r(k).height)), est: ks.some(k => [...k.children].some(c => c.scrollWidth > c.clientWidth + 1 && !/ellipsis/.test(getComputedStyle(c).textOverflow))), estQ: ks.flatMap(k => [...k.children].filter(c => c.scrollWidth > c.clientWidth + 1 && !/ellipsis/.test(getComputedStyle(c).textOverflow)).map(c => c.className + ' ' + c.scrollWidth + '>' + c.clientWidth + ' fs' + getComputedStyle(c).fontSize)),
    corV: (getComputedStyle(g('gAder')).color.match(/\d+/g) || []).slice(0, 3).map(Number), farol: g('gAder').classList.contains('dk-far'),
    filtros: ft.map(x => x.querySelector('.ms-btn').textContent.replace(/\d+/g, '').trim()), fTop: ft.map(x => Math.round(r(x).top)), fDy: ft.map(x => Math.round(Math.abs(r(x).top + r(x).height / 2 - yc))),
    graf: (() => { const c = Chart.getChart(g('gGraf')); return c ? { n: c.data.datasets.length, tipos: c.data.datasets.map(d => d.type || 'bar'), cor: c.data.datasets.map(d => d.borderColor), yMin: c.options.scales.y.min, yMax: c.options.scales.y.max, dez: c.data.datasets.map(d => d.data[11]), nov: c.data.datasets.map(d => d.data[10]), jul: c.data.datasets.map(d => d.data[6]), labels: c.data.labels } : null; })(),
    sel: [...document.querySelectorAll('#psInd option')].map(o => o.textContent).join(),
    grafI: (() => { const o = {}, sl = g('psInd'); if (!sl) return o; for (const k of ['mont', 'frio', 'alin']) { sl.value = k; sl.onchange(); const c = Chart.getChart(g('gGraf')); o[k] = { dez: c.data.datasets[0].data[11], nov: c.data.datasets[0].data[10] }; } sl.value = 'ader'; sl.onchange(); return o; })(),
    menu: [...document.querySelectorAll('.side .s-item')].map(b => (b.querySelector('.n2') || b).textContent.trim().replace(/\s+/g, ' ')), buscaY: Math.round(r(g('busca')).top), voltaY: Math.round(r(document.querySelector('.s-volta a')).top),
    sy: document.documentElement.scrollHeight > innerHeight + 1, sx: document.documentElement.scrollWidth > innerWidth + 1, temaX: Math.round(r(g('btTema')).left), fimF: ft.length ? Math.round(r(ft[ft.length - 1]).right) : 0 }; });
const tab = pg => pg.evaluate(() => { const t = document.querySelector('table.tab'), w = document.getElementById('tabWrap'); const ft = [...document.querySelectorAll('.top .ms-wrap')].filter(x => getComputedStyle(x).display !== 'none');
  return { tit: document.getElementById('tit').textContent, hd: [...t.querySelectorAll('thead th')].map(x => x.textContent.trim()), n: t.querySelectorAll('tbody tr').length, l1: [...t.querySelector('tbody tr').children].map(c => c.textContent.trim()),
    sx: w.scrollWidth > w.clientWidth + 1, filtros: ft.map(x => x.querySelector('.ms-btn').textContent.replace(/\d+/g, '').trim()), badge: ['nMont', 'nFrio', 'nAlin'].map(i => document.getElementById(i).textContent) }; });
for (const [w, h, tema] of (process.env.TAM ? [process.env.TAM.split(',')] : [[1366, 768, 'dark'], [1600, 900, 'light'], [1920, 1080, 'dark'], [1934, 940, 'light']])) {
  const { pg, ctx, errs } = await abre(w, h, tema); const o = {};
  o.res = await res(pg); await pg.waitForTimeout(1300); await pg.screenshot({ path: `${SHOT}/ps-${w}-${tema}.png` });
  // filtros novos: Vigência (posição no fim do mês), Placa e Tipo
  const marca = (id, vs) => pg.evaluate(([i, v]) => { const x = document.getElementById(i); x._sel = new Set(v); x._render(''); atualizar(); }, [id, vs]);
  o.opc = await pg.evaluate(() => ({ vig: document.getElementById('ms-vig')._items, placa: document.getElementById('ms-placa')._items, tipo: document.getElementById('ms-tipo')._items }));
  await marca('ms-vig', ['NOV/26']); await pg.waitForTimeout(250); o.vig = await res(pg); o.vigFoco = await pg.evaluate(() => { const c = Chart.getChart(document.getElementById('gGraf')); return c.data.datasets[0].backgroundColor.map(x => String(x).slice(-2)); });
  await marca('ms-vig', []); await marca('ms-placa', [o.opc.placa[0]]); await pg.waitForTimeout(250); o.placa = await res(pg);
  await marca('ms-placa', []); await marca('ms-tipo', ['Básica', 'Completa']); await pg.waitForTimeout(250); o.tipo = await res(pg);
  await marca('ms-tipo', []); await pg.waitForTimeout(200);
  await pg.evaluate(() => { const x = document.getElementById('ms-mod'); x._sel = new Set(['VW 9.170']); x._render(''); atualizar(); }); await pg.waitForTimeout(250); o.mod = await res(pg);
  await pg.evaluate(() => { const x = document.getElementById('ms-mod'); x._sel = new Set(['VW 11.180']); x._render(''); atualizar(); }); await pg.waitForTimeout(250); o.mod2 = await res(pg);
  await pg.evaluate(() => { const x = document.getElementById('ms-mod'); x._sel = new Set(); x._render(''); atualizar(); setVw('montadora'); }); await pg.waitForTimeout(250); o.mont = await tab(pg);
  await pg.evaluate(() => setVw('frio')); await pg.waitForTimeout(200); o.frio = await tab(pg);
  await pg.evaluate(() => { const x = document.getElementById('ms-sit'); x._sel = new Set(['Vencidas']); x._render(''); atualizar(); }); await pg.waitForTimeout(200); o.frioV = await tab(pg);
  await pg.evaluate(() => { const x = document.getElementById('ms-sit'); x._sel = new Set(); x._render(''); atualizar(); setVw('alinhamento'); }); await pg.waitForTimeout(250); o.alin = await tab(pg);
  await pg.screenshot({ path: `${SHOT}/ps-${w}-${tema}-alin.png` });
  // lançar um alinhamento numa placa que nunca fez
  await pg.evaluate(() => abrirModal(LINHAS[0].placa)); await pg.waitForTimeout(200);
  o.modal = await pg.evaluate(() => ({ tit: document.getElementById('mTit').textContent, tipo: getComputedStyle(document.getElementById('fTipo')).display, km: getComputedStyle(document.getElementById('fKm')).display }));
  await pg.screenshot({ path: `${SHOT}/ps-${w}-${tema}-modal.png` });
  await pg.evaluate(() => salvar()); await pg.waitForTimeout(400);
  o.pos = await tab(pg); o.ins = await pg.evaluate(() => window.__ins.map(x => ({ escopo: x.escopo, tipo: x.tipo, data: x.data, unidade: x.unidade })));
  await pg.evaluate(() => setVw('resumo')); await pg.waitForTimeout(300); o.res2 = await res(pg);
  o.errs = errs; out[w + 'x' + h + ' ' + tema] = o; await ctx.close();
}
{ const { pg, ctx } = await abre(1600, 900, 'dark'); let msg = ''; pg.on('dialog', d => { msg = d.message(); d.accept(); });
  await pg.evaluate(() => { window.__semSql = true; setVw('alinhamento'); abrirModal(LINHAS[0].placa); }); await pg.evaluate(() => salvar()); await pg.waitForTimeout(300); out.semSql = msg; await ctx.close(); }
if (process.env.DUMP) console.log(JSON.stringify(out, null, 1));
let ok = 0, falha = 0; const t = (n, c) => { if (c) ok++; else { falha++; console.log('  FALHA:', n); } };
for (const [k, o] of Object.entries(out)) { if (k === 'semSql') continue; const r = o.res;
  t(k + ' sem erro de página ' + o.errs.join(' | '), !o.errs.length);
  t(k + ' título = a visão e subtítulo curto (' + r.tit + ' · ' + r.sub + ')', r.tit === 'Resumo Gerencial' && r.sub === 'Posição em 22/12/2026');
  t(k + ' aderência 55,0% = 11 de 20 (' + r.ader + ' · ' + r.km + ')', r.ader === '55,0%' && /^11 de 20/.test(r.km));
  t(k + ' Montadora 60,0% · Frio 50,0% · Alinhamento 30,0% (' + [r.mont, r.frio, r.alin] + ')', r.mont === '60,0%' && r.frio === '50,0%' && r.alin === '30,0%');
  t(k + ' card Sem km na API fora do Resumo (' + r.sem + ')', r.sem === 'saiu');
  t(k + ' 7 cards do mesmo tamanho, sem o Sem km na API (' + r.larg.join(',') + ')', r.larg.length === 7 && Math.max(...r.larg) - Math.min(...r.larg) <= 1 && Math.max(...r.alt) - Math.min(...r.alt) <= 1);
  t(k + ' número na cor do texto com o farol ao lado (' + r.corV + ')', r.farol && Math.max(...r.corV) - Math.min(...r.corV) < 40);
  t(k + ' nada estoura o card (' + r.estQ + ')', !r.est);
  t(k + ' pé de todo card com MoM e Evol. e seta (' + r.pe[0] + ')', r.pe.every(x => /^MoM [▲▼] \d+%?\s*Evol\. [▲▼] \d+%?$/.test(x.replace(/\s+/g, ' '))));
  t(k + ' Frio: MoM contra nov (70%) = ▼ 29% (' + r.pe[2] + ')', /MoM ▼ 29%/.test(r.pe[2]));
  t(k + ' filtros do Resumo: Ano, Vigência, Modelo, Placa e Tipo, numa linha, na linha do título (' + r.filtros + ' ' + r.fDy + ')', r.filtros.join() === 'Ano,Vigência,Modelo,Placa,Tipo' && new Set(r.fTop).size === 1 && r.fDy.every(d => d <= 3));
  t(k + ' tema depois dos filtros', r.temaX >= r.fimF);
  t(k + ' Vigência: meses medidos do mais recente ao mais antigo (' + o.opc.vig.join(' ') + ')', o.opc.vig[0] === 'DEZ/26' && o.opc.vig[o.opc.vig.length - 1] === 'AGO/26');
  t(k + ' Vigência NOV/26 leva à posição do fim do mês (' + o.vig.sub + ' · Frio ' + o.vig.frio + ')', o.vig.sub === 'Posição em 30/11/2026' && o.vig.frio === '70,0%');
  t(k + ' Vigência: o mês marcado fica em foco no gráfico (' + o.vigFoco.slice(7).join(' ') + ')', o.vigFoco[10] === 'D9' && o.vigFoco[11] === '33');
  t(k + ' Placa: 10 placas e o recorte de uma só (' + o.placa.montM + ' · ' + o.placa.alinM + ')', o.opc.placa.length === 10 && /de 1 no prazo/.test(o.placa.montM) && /de 1 no prazo/.test(o.placa.alinM));
  t(k + ' Tipo: L · MP1 · MP2 · Básica · Completa; com os tipos do Frio marcados a Montadora e o Alinhamento saem (' + o.tipo.montM + ' · ' + o.tipo.frioM + ' · ' + o.tipo.alinM + ')', o.opc.tipo.join() === 'L,MP1,MP2,Básica,Completa' && /de 0 no prazo/.test(o.tipo.montM) && /de 10 no prazo/.test(o.tipo.frioM) && /de 0 no prazo/.test(o.tipo.alinM));
  t(k + ' gráfico: uma série de barra pintada pela faixa + meta, mês em caixa alta (' + (r.graf && r.graf.labels[7]) + ')', r.graf && r.graf.n === 2 && r.graf.tipos.join() === 'bar,line' && Array.isArray(r.graf.cor[0]) && r.graf.labels[7] === 'AGO/26' && r.sel === 'Aderência,Montadora,Frio,Alinhamento');
  t(k + ' gráfico: eixo cobre a meta (' + (r.graf && [r.graf.yMin, r.graf.yMax]) + ')', r.graf && r.graf.yMax >= 100);
  t(k + ' gráfico: dez = a posição de hoje (' + (r.graf && r.graf.dez) + ') e jul sem medição', r.graf && r.graf.dez[0] === 55 && r.grafI.mont.dez === 60 && r.grafI.frio.dez === 50 && r.grafI.alin.dez === 30 && r.graf.jul[0] == null);
  t(k + ' gráfico: nov reconstruído (Frio 70%)', r.grafI.frio.nov === 70);
  t(k + ' menu: Resumo Gerencial · Montadora · Frio · Alinhamento, Gerar PDF e Voltar ao Hub (' + r.menu + ')', r.menu.slice(0, 4).join() === 'Resumo Gerencial,Montadora,Frio,Alinhamento' && r.menu.some(x => /PDF/.test(x)) && /Voltar ao Hub/.test(r.menu[r.menu.length - 1]));
  t(k + ' busca de placa logo acima do Voltar ao Hub', r.buscaY < r.voltaY && r.voltaY - r.buscaY < 60);
  t(k + ' sem rolagem de página', !r.sy && !r.sx);
  t(k + ' filtro Modelo vale no Resumo (VW 9.170: Montadora ' + o.mod.mont + ' · Frio ' + o.mod.frio + ')', o.mod.mont === '0,0%' && o.mod.frio === '0,0%' && /de 8/.test(o.mod.km));
  t(k + ' Montadora: 12 colunas, 10 linhas, os filtros do Resumo + Situação', o.mont.tit === 'Montadora' && o.mont.hd.length === 12 && o.mont.n === 10 && o.mont.filtros.join() === 'Ano,Vigência,Modelo,Placa,Tipo,Situação' && !o.mont.sx);
  t(k + ' Frio: Situação = Vencidas deixa 5 (' + o.frioV.n + ')', o.frio.n === 10 && o.frioV.n === 5);
  t(k + ' Alinhamento: Placa · Modelo · Data Últ. · Data Próx. · Status · Dias (' + o.alin.hd + ')', o.alin.tit === 'Alinhamento' && o.alin.hd.join() === 'Placa,Modelo,Data Últ.,Data Próx.,Status,Dias' && o.alin.n === 10 && !o.alin.sx);
  t(k + ' Alinhamento: quem nunca fez vem primeiro, vencida (' + o.alin.l1 + ')', o.alin.l1[4] === 'Vencida' && o.alin.l1[2] === '—' && o.alin.badge[2] === '7');
  t(k + ' caixa do alinhamento sem Tipo e sem Km (' + JSON.stringify(o.modal) + ')', /^Alinhamento · /.test(o.modal.tit) && o.modal.tipo === 'none' && o.modal.km === 'none');
  t(k + ' lançou: escopo alinhamento, sem tipo, hoje, ANG', o.ins.length === 1 && o.ins[0].escopo === 'alinhamento' && o.ins[0].tipo == null && o.ins[0].data === '2026-12-22' && o.ins[0].unidade === 'ANG');
  t(k + ' depois de lançar: 6 vencidas e o card vai a 40,0% (' + o.pos.badge[2] + ' · ' + o.res2.alin + ')', o.pos.badge[2] === '6' && o.res2.alin === '40,0%');
  t(k + ' a aderência geral não muda com o alinhamento (' + o.res2.ader + ')', o.res2.ader === '55,0%');
}
t('sem o SQL do alinhamento a tela avisa (' + out.semSql + ')', /SQL do alinhamento/.test(out.semSql));
console.log(`\n${ok} ok · ${falha} falha(s)`); await nav.close(); srv.close(); process.exit(falha ? 1 : 0);
