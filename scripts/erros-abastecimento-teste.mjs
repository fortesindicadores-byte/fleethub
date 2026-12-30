// Erros de Abastecimento (/combustivel/erros-abastecimento/): abre o painel no Chromium com o banco dublado
// (abast_api com teto de 1.000 linhas, Ativos do Ginfo) e confere os cards, o gráfico mensal, o ranking por
// abastecedor e por unidade, a visão Tanques, o recorte por unidade de quem não é admin, a base sem a coluna
// motorista e as telas sem rolagem. As regras são conferidas com casos de resposta conhecida.
// Uso: SBJS=<supabase UMD> CHART_JS=<chart.umd.js> DATALABELS=<…> [SHOT_DIR=…] node scripts/erros-abastecimento-teste.mjs
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SBJS = process.env.SBJS || '', CHART = process.env.CHART_JS || '', DL = process.env.DATALABELS || '', SHOT = process.env.SHOT_DIR || '';
let ok = 0, falha = 0;
const t = (nome, cond, extra = '') => { if (cond) ok++; else falha++; console.log(`${cond ? 'ok ' : 'FALHA'} ${nome}${extra ? ' — ' + extra : ''}`); };

// ── base sintética: 2 unidades, 4 placas 26.260 (275 L, 3 km/L), 40 abastecimentos cada em out e nov/2026 ──
const dia = n => new Date(Date.UTC(2026, 9, 1 + n)).toISOString().slice(0, 10);
const A = []; let id = 1;
const PL = [['AAA1A11', 'RON', 'JOAO SILVA'], ['BBB1B11', 'RON', 'MARIA SOUZA'], ['CCC1C11', 'PIR', 'PEDRO LIMA'], ['DDD1D11', 'PIR', 'ANA COSTA']];
PL.forEach(([pl, uni, mot], k) => { for (let i = 0; i < 40; i++) A.push({ sistema: k % 2 ? 'GASOLA' : 'PROFROTAS', id_origem: String(id++), item: 1, data: dia(i) + 'T10:00:00Z', dia: dia(i), unidade: uni, placa: pl, produto: 'DIESEL S10', litros: 150, hodometro: 100000 + i * 450, motorista: mot, valido: true }); });
const de = (pl, i) => A.find(x => x.placa === pl && x.dia === dia(i));
// erros plantados: JOAO 2 (menor que o anterior em out; salto de 10 mil em nov) · MARIA 1 (400 L num tanque de 275, nov) · ANA 1 (repetido em outro dia, out)
de('AAA1A11', 10).hodometro -= 1000;
de('AAA1A11', 35).hodometro += 10000;
de('BBB1B11', 36).litros = 400;
de('DDD1D11', 12).hodometro = de('DDD1D11', 11).hodometro;
// Arla e inválido não contam
A.push({ sistema: 'PROFROTAS', id_origem: 'arla', item: 2, data: dia(3) + 'T10:00:00Z', dia: dia(3), unidade: 'RON', placa: 'AAA1A11', produto: 'ARLA 32', litros: 20, hodometro: 1, motorista: 'JOAO SILVA', valido: true });
const GINFO = PL.map(([pl, , ], k) => ({ Placa: pl, Marca: 'VOLKSWAGEN', Modelo: 'VW CONSTELLATION 26.260', Projeto: k < 2 ? 'ROTA' : 'EMPURRADA', 'Ano Fabricação': 2023 }));
const TETO = 1000;

async function cenario({ vp = { width: 1366, height: 768 }, tema = 'dark', admin = true, unidade = '', semMot = false, extra = [] } = {}) {
  const A0 = A.concat(extra);
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block', timezoneId: 'America/Sao_Paulo' });
  const pg = await ctx.newPage();
  await pg.route(/fonts\.g/, r => r.fulfill({ status: 200, body: '', contentType: 'text/css' }));
  if (SBJS) await pg.route(/supabase-js@2/, r => r.fulfill({ status: 200, body: readFileSync(SBJS, 'utf8'), contentType: 'application/javascript' }));
  await pg.route(/chart\.js@4/, r => r.fulfill({ status: 200, body: CHART ? readFileSync(CHART, 'utf8') : 'window.Chart=function(){return{destroy(){},resize(){}}};', contentType: 'application/javascript' }));
  await pg.route(/chartjs-plugin-datalabels/, r => r.fulfill({ status: 200, body: DL ? readFileSync(DL, 'utf8') : '', contentType: 'application/javascript' }));
  await pg.route(/html2canvas|jspdf/, r => r.fulfill({ status: 200, body: '', contentType: 'application/javascript' }));
  await pg.route(/supabase\.co/, async r => {
    const u = new URL(r.request().url()); const p = u.pathname; const m = r.request().method(); const h = r.request().headers();
    const hd = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Range' };
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...hd, 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
    if (p.endsWith('/auth/v1/user')) return r.fulfill({ status: 200, body: JSON.stringify({ id: 'u1', email: 'x@conlogsa.com.br' }), contentType: 'application/json', headers: hd });
    if (p.includes('/rest/v1/fca_profiles')) return r.fulfill({ status: 200, body: JSON.stringify({ is_admin: admin, unidade }), contentType: 'application/json', headers: hd });
    if (p.includes('/rest/v1/ginfo_snapshot')) return r.fulfill({ status: 200, body: JSON.stringify({ data: GINFO }), contentType: 'application/json', headers: hd });
    if (p.includes('/rest/v1/abast_api')) {
      const sel = u.searchParams.get('select') || '';
      if (semMot && /motorista/.test(sel)) return r.fulfill({ status: 400, body: JSON.stringify({ code: '42703', message: 'column abast_api.motorista does not exist' }), contentType: 'application/json', headers: hd });
      let off = +(u.searchParams.get('offset') || 0), lim = +(u.searchParams.get('limit') || TETO);
      const rg = h['range']; if (rg) { const mm = rg.match(/(\d+)-(\d+)/); if (mm) { off = +mm[1]; lim = +mm[2] - off + 1; } }
      lim = Math.min(lim, 70);                                                  // teto pequeno: obriga a paginar
      const cols = sel.split(',');
      const fatia = A0.slice(off, off + lim).map(x => Object.fromEntries(cols.map(c => [c, x[c] ?? null])));
      return r.fulfill({ status: 200, body: JSON.stringify(fatia), contentType: 'application/json', headers: { ...hd, 'Content-Range': `${off}-${off + fatia.length - 1}/${A0.length}` } });
    }
    return r.fulfill({ status: 200, body: '[]', contentType: 'application/json', headers: hd });
  });
  await pg.addInitScript(t => { window.__tema = t; }, tema);
  await pg.addInitScript(() => {
    sessionStorage.setItem('gem_hub', '1'); localStorage.setItem('bi_theme', window.__tema || 'dark');
    localStorage.setItem('sb-lozwipoeacpvplgkrxkq-auth-token', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: 'u1', email: 'x@conlogsa.com.br', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } }));
  });
  const erros = []; pg.on('pageerror', e => erros.push(String(e)));
  await pg.goto('file://' + join(RAIZ, 'combustivel/erros-abastecimento/index.html'), { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => !/Carregando/.test(document.getElementById('titSub').textContent), null, { timeout: 20000 });
  await pg.waitForTimeout(700);
  /* o painel abre na vigência mais recente com dado; os testes de conta olham o ano inteiro */
  const abriu = await pg.evaluate(() => { const w = document.getElementById('ms-vig'); if (!w || !w._sel) return null; const v = [...w._sel], sub = document.getElementById('titSub').textContent; w._sel = new Set(); w._render(''); atualizar(); return { v, itens: w._items.slice(0, 2), sub }; });
  await pg.waitForTimeout(200);
  return { b, pg, erros, abriu };
}
const txt = (pg, s) => pg.locator(s).first().textContent();
const cards = pg => pg.evaluate(() => [...document.querySelectorAll('#cards .kpi')].map(k => ({ l: k.querySelector('.kl').textContent, v: k.querySelector('.kv').textContent, m: k.querySelector('.km').textContent, pe: k.querySelector('.pe').textContent, w: Math.round(k.getBoundingClientRect().width) })));
const semRolagem = pg => pg.evaluate(() => { const d = document.documentElement, c = document.querySelector('.vw.on'); return d.scrollHeight <= innerHeight + 1 && d.scrollWidth <= innerWidth + 1 && c.scrollWidth <= c.clientWidth + 1 && [...c.querySelectorAll('.twrap')].every(w => w.scrollWidth <= w.clientWidth + 1); });

{
  const { b, pg, erros, abriu } = await cenario();
  const mt = await pg.evaluate(() => ({ linha: chT.data.datasets.filter(d => d.type === 'line').map(d => [d.data[0], (d.borderDash || []).length]), cores: [...document.querySelectorAll('#rk-body tr:not(.total) td.pc')].map(td => [parseFloat(td.textContent.replace(',', '.')), getComputedStyle(td).color]), total: getComputedStyle(document.querySelector('#rk-body tr.total td.pc')).color, txt: getComputedStyle(document.querySelector('#rk-body tr.total td')).color }));
  const br = await pg.evaluate(() => { const d = chT.data.datasets.find(x => x.type !== 'line'); return d.data.map((v, i) => [v, d.backgroundColor[i], d.borderColor[i]]).filter(x => x[0] != null); });
  t('barras pintadas pela meta: vermelha acima de 1%, verde na meta ou abaixo', br.length > 1 && br.every(([v, bg, bd]) => (v > 1 ? /^#FF5252/i : /^#3BB33B/i).test(bg) && (v > 1 ? /^#FF5252$/i : /^#3BB33B$/i).test(bd)), JSON.stringify(br));
  await pg.evaluate(() => chSelInd('seq')); await pg.waitForTimeout(150);
  const br2 = await pg.evaluate(() => { const d = chT.data.datasets; return { linha: d.filter(x => x.type === 'line').length, cor: d[0].data.map((v, i) => [v, d[0].backgroundColor[i]]).filter(x => x[0] != null).every(x => /^#F97316/i.test(x[1])) }; });
  t('tipo de erro (sem meta): sem linha de meta e barras laranja', br2.linha === 0 && br2.cor, JSON.stringify(br2));
  await pg.evaluate(() => chSelInd('total')); await pg.waitForTimeout(150);
  t('gráfico com a linha de meta de 1% tracejada', mt.linha.length === 1 && mt.linha[0][0] === 1 && mt.linha[0][1] === 2, JSON.stringify(mt.linha));
  t('% erro: vermelho acima de 1%, verde na meta ou abaixo, Total sem cor', mt.cores.length > 1 && mt.cores.every(([v, c]) => v > 1 ? /255, 82, 82|255, 0, 0/.test(c) : /59, 179, 59|0, 179, 0/.test(c)) && mt.total === mt.txt, JSON.stringify(mt));
  t('abre na vigência mais recente com dado', abriu && abriu.v.length === 1 && abriu.v[0] === abriu.itens[0] && abriu.sub.includes(abriu.v[0]), JSON.stringify(abriu));
  t('sem erro de página', !erros.length, erros.join(' | '));
  const c = await cards(pg);
  t('5 cards do mesmo tamanho', c.length === 5 && new Set(c.map(x => x.w)).size === 1, JSON.stringify(c.map(x => x.w)));
  t('% de erro = 4 de 160 = 2,5%', c[0].l === '% de erro' && c[0].v === '2,5%' && /4 de 160/.test(c[0].m), JSON.stringify(c[0]));
  t('fora de sequência 2 · muito alto 1 · muito baixo 0 · acima do tanque 1', /2 de 160/.test(c[1].m) && /1 de 160/.test(c[2].m) && /0 de 160/.test(c[3].m) && /1 de 160/.test(c[4].m), JSON.stringify(c.map(x => x.m)));
  t('pé com MoM em pp e seta', /MoM ▲ 0,0 pp|MoM [▲▼] \d/.test(c[0].pe), c[0].pe);
  t('Arla não conta', /160/.test(c[0].m));
  const rk = await pg.evaluate(() => [...document.querySelectorAll('#rk-body tr')].map(r => [...r.cells].map(x => x.textContent)));
  const lg = await pg.evaluate(() => { const td = document.querySelector('#rk-body td.nm'), o = td.textContent; td.textContent = 'FRANCISCO DE ASSIS NASCIMENTO ALBUQUERQUE CAVALCANTI DOS SANTOS FILHO'; const w = document.querySelector('#ea-rkcard .twrap'), r = { est: w.scrollWidth > w.clientWidth + 1, corta: td.scrollWidth > td.clientWidth }; td.textContent = o; return r; });
  t('nome longo corta com reticências e a tabela não passa do card', !lg.est && lg.corta, JSON.stringify(lg));
  t('ranking por abastecedor, do maior % para o menor', rk[0][0] === 'JOAO SILVA' && rk[0][4] === '5,0%' && rk[1][4] === '2,5%' && rk[3][4] === '0,0%' && rk[4][0] === 'Total', JSON.stringify(rk));
  t('unidade do abastecedor em coluna própria', rk[0][1] === 'RON');
  await pg.click('#tg-rk .dimb[data-rk=uni]'); await pg.waitForTimeout(200);
  const ru = await pg.evaluate(() => [...document.querySelectorAll('#rk-body tr')].map(r => [...r.cells].map(x => x.textContent)));
  t('toggle Unidade: RON 3 de 80 = 3,8% · PIR 1 de 80 = 1,3%', ru[0][0] === 'RON' && ru[0][3] === '3,8%' && ru[1][0] === 'PIR' && ru[1][3] === '1,3%', JSON.stringify(ru));
  const tg = await pg.evaluate(() => [...document.querySelectorAll('#tg-rk .dimb')].map(x => Math.round(x.getBoundingClientRect().width)));
  t('toggles do mesmo tamanho', tg[0] === tg[1], JSON.stringify(tg));
  // filtro Unidade: a tabela por unidade mantém todas e destaca a filtrada; os cards seguem o filtro
  await pg.evaluate(() => { const w = document.getElementById('ms-uni'); w._sel = new Set(['PIR']); w._render(''); cascata('ms-uni'); atualizar(); });
  const c2 = await cards(pg);
  t('filtro Unidade PIR: 1 de 80', /1 de 80/.test(c2[0].m), c2[0].m);
  t('por unidade mantém as duas, PIR em evidência', await pg.evaluate(() => { const r = [...document.querySelectorAll('#rk-body tr')]; return r.length === 3 && r.find(x => x.cells[0].textContent === 'PIR').classList.contains('on') && r.find(x => x.cells[0].textContent === 'RON').classList.contains('off'); }));
  t('placas do filtro seguem a unidade', await pg.evaluate(() => document.getElementById('ms-placa')._items.join() === 'CCC1C11,DDD1D11'));
  await pg.evaluate(() => { const w = document.getElementById('ms-uni'); w._sel = new Set(); w._render(''); cascata('ms-uni'); document.getElementById('ms-vig')._sel = new Set(['NOV/26']); document.getElementById('ms-vig')._render(''); atualizar(); });
  const c3 = await cards(pg);
  t('Vigência NOV/26: 2 erros (salto e tanque)', /^2 de /.test(c3[0].m), c3[0].m);
  const gf = await pg.evaluate(() => { const d = chT.data.datasets[0]; return { n: d.data.filter(v => v != null).length, bg: d.backgroundColor.slice(9, 11) }; });
  t('gráfico com a Vigência filtrada: os outros meses continuam, mais fracos', gf.n >= 2 && /33$/.test(gf.bg[0]) && /D9$/.test(gf.bg[1]), gf);
  t('card com um mês só tem base no Evol.', !/Evol\. —/.test(c3[0].pe), c3[0].pe);
  await pg.evaluate(() => { document.getElementById('ms-vig')._sel = new Set(); document.getElementById('ms-vig')._render(''); document.getElementById('ch-ind').value = 'tanque'; chSelInd('tanque'); setRk('mot'); });
  const rt = await pg.evaluate(() => [...document.querySelectorAll('#rk-body tr')].map(r => [...r.cells].map(x => x.textContent)));
  t('seletor do tipo vale no ranking: MARIA primeiro em Litros acima do tanque', rt[0][0] === 'MARIA SOUZA' && rt[0][3] === '1', JSON.stringify(rt[0]));
  t('gráfico desenhado', await pg.evaluate(() => typeof Chart === 'undefined' || !Chart.getChart || !!Chart.getChart('ch-temp')));
  t('Resumo sem rolagem (1366×768)', await semRolagem(pg));
  t('1366: nenhum título de card cortado', await pg.evaluate(() => [...document.querySelectorAll('#cards .kl')].every(e => e.scrollWidth <= e.clientWidth + 1)));
  if (SHOT) await pg.screenshot({ path: join(SHOT, 'ea-resumo-1366.png') });
  await pg.click('.s-item[data-vw=tanques]'); await pg.waitForTimeout(300);
  const tq = await pg.evaluate(() => [...document.querySelectorAll('#tq-body tr')].map(r => [...r.cells].map(x => x.textContent)));
  t('Tanques: 4 placas, 275 L da ficha do fabricante, Km/L 3,00', tq.length === 4 && tq[2][5] === '275' && tq[2][6] === 'Fabricante' && tq[2][10] === '3,00', JSON.stringify(tq[2]));
  t('Tanques: Ano, Vigência e Sistema somem', await pg.evaluate(() => ['ms-ano', 'ms-vig', 'ms-sis'].every(i => getComputedStyle(document.getElementById(i)).display === 'none')));
  t('Tanques sem rolagem', await semRolagem(pg));
  t('ordena no cabeçalho', await pg.evaluate(async () => { const th = document.querySelectorAll('#tq-head th')[0]; th.click(); th.click(); await new Promise(r => setTimeout(r, 150)); return document.querySelector('#tq-body tr td').textContent === 'DDD1D11'; }));
  if (SHOT) await pg.screenshot({ path: join(SHOT, 'ea-tanques-1366.png') });
  await b.close();
}
for (const [w, h, tema] of [[1600, 900, 'light'], [1920, 1080, 'dark'], [1934, 940, 'light']]) {
  const { b, pg, erros } = await cenario({ vp: { width: w, height: h }, tema });
  t(`${w}×${h} ${tema}: sem erro e sem rolagem`, !erros.length && await semRolagem(pg), erros.join('|'));
  t(`${w}×${h}: nenhum título de card cortado`, await pg.evaluate(() => [...document.querySelectorAll('#cards .kl')].every(e => e.scrollWidth <= e.clientWidth + 1)));
  t(`${w}×${h}: filtros numa linha, na altura do título`, await pg.evaluate(() => { const f = [...document.querySelectorAll('.top .ms-wrap')].filter(e => getComputedStyle(e).display !== 'none').map(e => Math.round(e.getBoundingClientRect().top)); return Math.max(...f) - Math.min(...f) <= 2; }));
  if (SHOT) await pg.screenshot({ path: join(SHOT, `ea-resumo-${w}-${tema}.png`) });
  await b.close();
}
{ // quem não é admin: só as unidades do perfil
  const { b, pg, erros } = await cenario({ admin: false, unidade: 'PIR' });
  const c = await cards(pg);
  t('gestor de PIR: só PIR (1 de 80)', !erros.length && /1 de 80/.test(c[0].m), c[0] && c[0].m);
  t('gestor de uma unidade: filtro Unidade some', await pg.evaluate(() => getComputedStyle(document.getElementById('ms-uni')).display === 'none'));
  await b.close();
}
{ const { b, pg } = await cenario({ admin: false, unidade: '' });
  t('sem unidade no perfil: aviso', /Sem unidade/.test(await txt(pg, '#titSub')), await txt(pg, '#titSub'));
  await b.close(); }
{ // banco ainda sem a coluna motorista: os números saem e o ranking por abastecedor avisa
  const { b, pg, erros } = await cenario({ semMot: true });
  const c = await cards(pg);
  t('sem a coluna motorista: cards iguais', !erros.length && c[0].v === '2,5%', c[0] && c[0].v);
  await pg.evaluate(() => setRk('mot'));
  t('sem a coluna motorista: o ranking avisa', /nome do motorista/.test(await txt(pg, '#rk-body')), await txt(pg, '#rk-body'));
  await pg.evaluate(() => setRk('uni'));
  t('sem a coluna motorista: por unidade funciona', /RON/.test(await txt(pg, '#rk-body')));
  await b.close();
}
{ // Campo Grande só entra de 01/01/2027 em diante e só pelo Gasola; dez/26 do Gasola serve de hodômetro anterior
  const d2 = (m, n) => new Date(Date.UTC(2026, m, 1 + n)).toISOString().slice(0, 10);
  const extra = [], lin = (sis, idp, m, i, h) => ({ sistema: sis, id_origem: idp + i, item: 1, data: d2(m, i) + 'T10:00:00Z', dia: d2(m, i), unidade: 'CGR', placa: 'EEE1E11', produto: 'DIESEL S10', litros: 150, hodometro: h, motorista: 'JOSE ALVES', valido: true });
  for (let i = 0; i < 10; i++) extra.push(lin('PROFROTAS', 'cn', 10, i, 150000 + i * 450));   // nov/26, posto externo: fora
  for (let i = 0; i < 12; i++) extra.push(lin('GASOLA', 'cd', 11, i, 204500 + i * 450));      // dez/26, Gasola: só referência
  for (let i = 0; i < 8; i++) extra.push(lin('GASOLA', 'cj', 12, i, 209900 + i * 450));       // jan/27, Gasola: entra
  for (let i = 0; i < 3; i++) extra.push(lin('PROFROTAS', 'cp', 12, i, 500000 + i * 450));    // jan/27, outro sistema: fora
  const { b, pg, erros } = await cenario({ extra });
  const r = await pg.evaluate(() => { const c = A.filter(a => a.unidade === 'CGR'); return { cgr: c.length, antes: c.filter(a => a.dia < '2027-01-01').length, outro: c.filter(a => a.sistema !== 'GASOLA').length, err: c.filter(a => a.e).length, ron: A.filter(a => a.unidade === 'RON').length, tq: !!(Array.isArray(TQ) ? TQ.find(t => t.placa === 'EEE1E11') : TQ['EEE1E11']) }; });
  t('Campo Grande: só o Gasola de 01/01/2027 em diante entra (8 de 33)', !erros.length && r.cgr === 8 && r.antes === 0 && r.outro === 0, JSON.stringify(r));
  t('Campo Grande: o 1º de janeiro é conferido contra o Gasola de dezembro, sem salto falso', r.err === 0, JSON.stringify(r));
  t('Campo Grande: as outras unidades não mudam e a placa continua em Tanques', r.ron === 80 && r.tq, JSON.stringify(r));
  await b.close();
}
console.log(`\n${ok} ok · ${falha} falha(s)`);
process.exit(falha ? 1 : 0);
