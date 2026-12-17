// Reuniões salvas (01/12/2026): a página /reunioes/salvas/ com o banco dublado,
// e o motor assets/reuniao-salva.js (salvar = PDF → bucket → linha; abrir, baixar, apagar).
//   SBJS=<supabase-js UMD> node scripts/reunioes-salvas-teste.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import fs from 'node:fs'; import path from 'node:path';
const RAIZ = process.env.RAIZ || '/home/user/gestao-em-movimento', SBJS = process.env.SBJS || '', SHOT = process.env.SHOT_DIR || '';
if (!SBJS) { console.error('SBJS= (o UMD do supabase-js) é obrigatório'); process.exit(2); }
let ok = 0, falha = 0; const af = (t, c, d) => { if (c) ok++; else { falha++; console.log('FALHA', t, d === undefined ? '' : JSON.stringify(d).slice(0, 300)); } };
const srv = createServer((q, r) => { const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0]));
  try { const b = fs.readFileSync(f.endsWith('/') ? f + 'index.html' : f); r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.svg') ? 'image/svg+xml' : 'text/html' }); r.end(b); } catch (e) { r.writeHead(404); r.end(); } });
await new Promise(r => srv.listen(0, r)); const BASE = 'http://127.0.0.1:' + srv.address().port;
const ROWS = [
  { id: 'a1', tipo: 'RPS', sigla: 'CGR', unidade: 'CGR', periodo: '2026-11-22', titulo: 'RPS de Frota', caminho: 'RPS/CGR/2026-11-22.pdf', paginas: 7, tamanho: 2400000, updated_at: '2026-11-28T14:05:00Z', updated_nome: 'MICHEL OLIVEIRA' },
  { id: 'a2', tipo: 'RPM', sigla: 'CGR', unidade: 'CGR', periodo: '2026-10', titulo: 'Reunião Mensal', caminho: 'RPM/CGR/2026-10.pdf', paginas: 26, tamanho: 9100000, updated_at: '2026-11-10T11:00:00Z', updated_nome: 'MICHEL OLIVEIRA' },
  { id: 'a3', tipo: 'RPS', sigla: 'PIR', unidade: 'PIR', periodo: '2026-11-15', titulo: '', caminho: 'RPS/PIR/2026-11-15.pdf', paginas: 6, tamanho: 1800000, updated_at: '2026-11-21T09:00:00Z', updated_nome: 'JEAN GOMES' },
];
const LOG = [];
async function pagina(b, { admin, w = 1366, tema = 'dark' }) {
  const ctx = await b.newContext({ viewport: { width: w, height: 768 }, serviceWorkers: 'block' }); const pg = await ctx.newPage();
  await pg.route(/fonts\.g/, r => r.fulfill({ status: 200, body: '', contentType: 'text/css' }));
  await pg.route(/cdn\.jsdelivr\.net/, r => r.fulfill({ status: 200, body: '', contentType: 'application/javascript' }));   // a última rota registrada vence: o supabase-js vem depois
  await pg.route(/supabase-js@2/, r => r.fulfill({ status: 200, body: fs.readFileSync(SBJS, 'utf8'), contentType: 'application/javascript' }));
  await pg.route(/assets\/(gviz-cache|build-check|ctrlk)\.js/, r => r.fulfill({ status: 200, body: '', contentType: 'application/javascript' }));
  await pg.route(/supabase\.co/, async r => { const u = new URL(r.request().url()), m = r.request().method(); LOG.push(m + ' ' + u.pathname + u.search + (m === 'POST' || m === 'PATCH' ? ' ' + (r.request().postData() || '') : ''));
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
    const j = (o, st = 200) => r.fulfill({ status: st, headers: H, contentType: 'application/json', body: JSON.stringify(o) });
    if (u.pathname.endsWith('/auth/v1/user')) return j({ id: 'u1', email: 'x@conlogsa.com.br', aud: 'authenticated', role: 'authenticated', user_metadata: { name: admin ? 'RENAN FORTES' : 'MICHEL OLIVEIRA' }, app_metadata: {} });
    if (u.pathname.includes('/rest/v1/fca_profiles')) return j({ is_admin: !!admin, unidade: admin ? '' : 'CGR' });
    if (u.pathname.includes('/rest/v1/reuniao_salva')) {
      if (m === 'GET') { let rs = admin ? ROWS : ROWS.filter(x => x.sigla === 'CGR'); const t = u.searchParams.get('tipo'), p = u.searchParams.get('periodo'); if (t) rs = rs.filter(x => x.tipo === t.replace('eq.', '')); if (p) rs = rs.filter(x => x.periodo === p.replace('eq.', '')); return r.request().headers()['accept']?.includes('object') ? j(rs[0] || null) : j(rs); }
      if (m === 'POST') { const b = JSON.parse(r.request().postData() || '{}'); return j([Object.assign({ id: 'novo', updated_at: '2026-12-01T12:00:00Z', updated_nome: 'MICHEL OLIVEIRA' }, b)], 201); }
      if (m === 'PATCH' || m === 'DELETE') return j([]);
    }
    if (u.pathname.includes('/storage/v1/object/sign/')) return j({ signedURL: '/object/sign/reunioes/x.pdf?token=t' });
    if (u.pathname.includes('/storage/v1/object/reunioes/')) { if (m === 'POST' || m === 'PUT') return j({ Key: 'reunioes/' + u.pathname.split('/object/reunioes/')[1] }); return r.fulfill({ status: 200, headers: H, contentType: 'application/pdf', body: '%PDF-1.4 dublê' }); }
    if (u.pathname.includes('/storage/v1/object/') && m === 'DELETE') return j([]);
    if (u.pathname.includes('/storage/v1/object/') && m === 'POST') return j([]);
    return j([]);
  });
  await pg.addInitScript(t0 => { sessionStorage.setItem('gem_hub', '1'); localStorage.setItem('bi_theme', t0);
    localStorage.setItem('sb-lozwipoeacpvplgkrxkq-auth-token', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: 'u1', email: 'x@conlogsa.com.br', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } })); }, tema);
  return { ctx, pg };
}
const browser = await chromium.launch();
// 1 · admin: lista tudo, filtra, abre, renomeia, apaga
for (const [w, tema] of [[1366, 'dark'], [1920, 'light']]) {
  const { ctx, pg } = await pagina(browser, { admin: true, w, tema });
  await pg.goto(BASE + '/reunioes/salvas/index.html', { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => document.querySelectorAll('#tab tr.rs').length > 0, null, { timeout: 15000 }).catch(() => {});
  const li = await pg.evaluate(() => [...document.querySelectorAll('#tab tr.rs')].map(tr => [...tr.cells].slice(0, 6).map(c => c.textContent.trim())));
  if (w === 1366) console.log(JSON.stringify(li));
  af('admin vê as 3 reuniões, a mais recente primeiro', li.length === 3 && li[0][0] === 'RPS' && li[0][1] === 'CGR', li);
  af('período da RPS = semana; da RPM = mês', li[0][2] === 'S48 · 22/11 a 28/11/2026' && li[1][2] === 'out/26', [li[0][2], li[1][2]]);
  af('sem título aparece "sem título"', li[2][3] === 'sem título', li[2][3]);
  af('cabeçalho com Unidade para o admin', await pg.evaluate(() => [...document.querySelectorAll('#tab th')].map(t => t.textContent)).then(h => h[1] === 'Unidade'));
  af('sem rolagem de página', await pg.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight) <= 1);
  af('tabela sem barra lateral', await pg.evaluate(() => { const w = document.getElementById('tab'); return w.scrollWidth - w.clientWidth; }) <= 1);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, `salvas-${w}-${tema}.png`) });
  // filtro Reunião = RPM
  await pg.click('#un-tipo .ms-btn'); await pg.click('#un-tipo input[data-v="RPM"]'); await pg.waitForTimeout(100);
  af('filtro RPM deixa 1 linha', await pg.evaluate(() => document.querySelectorAll('#tab tr.rs').length) === 1);
  await pg.click('#un-tipo .ms-btn'); await pg.click('#un-tipo input[data-v=""]'); await pg.waitForTimeout(100);
  // abrir = endereço assinado numa aba nova
  await pg.evaluate(() => { window.__aberto = null; window.open = u => { window.__aberto = u; }; });
  await pg.click('#tab tr.rs >> nth=0 >> td >> nth=2'); await pg.waitForTimeout(300);
  af('clicar na linha abre o PDF por endereço assinado', /object\/sign\/reunioes/.test(await pg.evaluate(() => window.__aberto || '')), await pg.evaluate(() => window.__aberto));
  af('o pedido de assinatura foi para o caminho da linha', LOG.some(l => /\/storage\/v1\/object\/sign\/reunioes\/RPS\/CGR\/2026-11-22\.pdf/.test(l)), LOG.filter(l => /sign/.test(l)));
  // renomear
  pg.once('dialog', d => d.accept('RPS semana 48')); await pg.click('#tab tr.rs >> nth=0 >> button[data-ac="tit"]'); await pg.waitForTimeout(200);
  af('renomear grava o título', LOG.some(l => /PATCH .*reuniao_salva\?id=eq\.a1 .*"titulo":"RPS semana 48"/.test(l)) && await pg.evaluate(() => document.querySelector('#tab tr.rs td.tit').textContent) === 'RPS semana 48', LOG.filter(l => /PATCH/.test(l)));
  // apagar
  pg.once('dialog', d => d.accept()); await pg.click('#tab tr.rs >> nth=2 >> button[data-ac="del"]'); await pg.waitForTimeout(250);
  af('apagar tira o arquivo do bucket e a linha', LOG.some(l => /DELETE .*\/storage\/v1\/object\/reunioes/.test(l) || /POST .*\/storage\/v1\/object\/reunioes.*/.test(l)) && LOG.some(l => /DELETE .*reuniao_salva\?id=eq\.a3/.test(l)) && await pg.evaluate(() => document.querySelectorAll('#tab tr.rs').length) === 2, LOG.filter(l => /DELETE/.test(l)));
  await ctx.close();
}
// 2 · unidade: só as dela, sem a coluna Unidade
{ const { ctx, pg } = await pagina(browser, { admin: false });
  await pg.goto(BASE + '/reunioes/salvas/index.html', { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => document.querySelectorAll('#tab tr.rs').length > 0, null, { timeout: 15000 }).catch(() => {});
  af('unidade vê só as dela', await pg.evaluate(() => document.querySelectorAll('#tab tr.rs').length) === 2);
  af('sem a coluna Unidade e sem o filtro', await pg.evaluate(() => [...document.querySelectorAll('#tab th')].map(t => t.textContent)[1] === 'Período' && document.getElementById('un-uni').style.display === 'none'));
  af('rodapé diz a unidade', await pg.evaluate(() => document.getElementById('papel').textContent) === 'CGR');
  await ctx.close(); }
// 3 · o motor: salvar = PDF (dublê) → upload com upsert → linha com onConflict; existente; baixar
{ const { ctx, pg } = await pagina(browser, { admin: false });
  await pg.goto(BASE + '/reunioes/salvas/index.html', { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(800);
  LOG.length = 0;
  const r = await pg.evaluate(async () => { window.ApresBase = { pdf: async (doc, nome, av, opt) => { av('Montando o PDF · 1/3'); return opt && opt.blob ? { n: 3, blob: new Blob(['%PDF-1.4 x'], { type: 'application/pdf' }) } : 3; } };
    const avs = []; const l = await ReuniaoSalva.salvar({ sb, tipo: 'RPS', sigla: 'CGR', unidade: 'CGR', periodo: '2026-11-29', titulo: 'RPS de Frota', doc: '<html></html>', aviso: t => avs.push(t), nome: 'RPS_CGR_2026-11-29.pdf' });
    const ex = await ReuniaoSalva.existente({ sb, tipo: 'RPS', sigla: 'CGR', periodo: '2026-11-22' }); const nao = await ReuniaoSalva.existente({ sb, tipo: 'RPM', sigla: 'CGR', periodo: '2026-12' });
    return { l, avs, ex: ex && ex.id, nao, p1: ReuniaoSalva.periodoTxt({ tipo: 'RPS', periodo: '2026-01-04' }), p2: ReuniaoSalva.periodoTxt({ tipo: 'RPM', periodo: '2026-12' }) }; });
  af('salvar: o PDF sobe para TIPO/SIGLA/PERIODO.pdf com upsert', LOG.some(l => /(POST|PUT) .*\/storage\/v1\/object\/reunioes\/RPS\/CGR\/2026-11-29\.pdf/.test(l)), LOG);
  af('salvar: a linha vai com onConflict tipo,sigla,periodo e os dados do PDF', LOG.some(l => /POST .*reuniao_salva\?on_conflict=tipo%2Csigla%2Cperiodo.*"paginas":3/.test(l)), LOG.filter(l => /reuniao_salva/.test(l)));
  af('salvar devolve a linha com id e quem salvou', r.l.id === 'novo' && r.l.caminho === 'RPS/CGR/2026-11-29.pdf' && r.l.updated_nome === 'MICHEL OLIVEIRA', r.l);
  af('o aviso passa pelo "Enviando ao portal…"', r.avs.includes('Enviando ao portal…'), r.avs);
  af('existente acha a semana salva e não inventa a que não há', r.ex === 'a1' && r.nao === null, [r.ex, r.nao]);
  af('rótulos do período', r.p1 === 'S2 · 04/01 a 10/01/2026' && r.p2 === 'dez/26', [r.p1, r.p2]);
  const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 5000 }).catch(() => null), pg.evaluate(() => ReuniaoSalva.baixar(sb, { tipo: 'RPS', sigla: 'CGR', periodo: '2026-11-22', caminho: 'RPS/CGR/2026-11-22.pdf' }))]);
  af('baixar entrega RPS_CGR_2026-11-22.pdf', !!dl && dl.suggestedFilename() === 'RPS_CGR_2026-11-22.pdf', dl && dl.suggestedFilename());
  await ctx.close(); }
// 4 · as duas reuniões têm o botão e o motor
{ const rps = fs.readFileSync(path.join(RAIZ, 'rps/index.html'), 'utf8'), rpm = fs.readFileSync(path.join(RAIZ, 'apresentacoes/index.html'), 'utf8');
  af('RPS: botão Salvar reunião nas Ações da lateral e o script', /id="btSalvar"[^>]*onclick="salvarReuniao\(\)"/.test(rps) && /reuniao-salva\.js/.test(rps) && /tipo:'RPS'/.test(rps));
  af('RPM: botão Salvar na barra do palco e o script', /id="btSalvar"[^>]*onclick="salvarReuniao\(\)"/.test(rpm) && /reuniao-salva\.js/.test(rpm) && /tipo:'RPM'/.test(rpm));
  af('card Reuniões salvas no sub-hub', /href="salvas\/"/.test(fs.readFileSync(path.join(RAIZ, 'reunioes/index.html'), 'utf8'))); }
await browser.close(); srv.close();
console.log(`${ok} ok · ${falha} falha(s)`); process.exit(falha ? 1 : 0);
