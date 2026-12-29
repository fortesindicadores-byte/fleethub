// ============================================================================
// GAV Diário — a foto do dia dos indicadores do Gestão à Vista, por unidade, para
// a RPS de Frota (Renan, 27/11/2026: "Todos os indicadores devem dar pra clicar no
// dia, e abrir detalhamento com gráfico, bottom etc." e "Custos, deve aparecer uma
// linha chamada Quebras Grandes, onde o lançamento na carta de custo superar 10% do
// Remunerado").
//
// Abre o Gestão à Vista (admin) com os dados reais (Supabase só leitura com a
// service key, o mesmo desenho do Apresentacao Check), roda DENTRO da página as
// MESMAS contas do Ranking (unitStats, confDoEscopo, blzPct…) e grava uma linha por
// unidade em public.gav_diario (dia em Brasília). Cada indicador leva o valor, a
// classe de cor do Ranking (cg/cy/cr) e as piores placas (bottom, até 15).
// GAV_SECO=1 só imprime. Sem placa nem valor no log: só contagens.
// ============================================================================
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const KEY = process.env.GEM_SUPABASE_SERVICE_KEY;
if (!KEY) { console.error('sem GEM_SUPABASE_SERVICE_KEY'); process.exit(1); }
const SB = 'https://lozwipoeacpvplgkrxkq.supabase.co';
const SECO = process.env.GAV_SECO === '1';
/* REFAZER UM DIA PASSADO (Renan, 18/12/2026: "Tem muito indicador sem dados ainda, resolva isso"): com GAV_HIST=1 e GAV_DIA,
   o Gestão à Vista lê a exportação do Ginfo DAQUELE dia (ginfo_hist) no lugar da foto de hoje; com GAV_SO (chaves separadas
   por vírgula) só esses indicadores entram, e só onde a foto do dia ainda não tem valor: nada já gravado é sobrescrito. */
const HIST = process.env.GAV_HIST === '1' && /^\d{4}-\d{2}-\d{2}$/.test(process.env.GAV_DIA || '');
const SO = (process.env.GAV_SO || '').split(',').map(x => x.trim()).filter(Boolean);
/* GAV_FORCAR=1 com GAV_SO: regrava os indicadores listados mesmo onde o dia já tem valor (conserto de regra, ex.: as
   preventivas que não contavam o status VENCIDA até 21/12/2026) */
const FORCAR = process.env.GAV_FORCAR === '1';
const RAIZ = path.resolve(new URL('..', import.meta.url).pathname);
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const srv = createServer((req, res) => { const f = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); }); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + srv.address().port;

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 1600, height: 900 }, serviceWorkers: 'block' });
await ctx.route('**/assets/build-check.js*', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
await ctx.route('**/assets/assistente-flutuante.js*', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
await ctx.route(SB + '/**', async r => {
  const u = r.request().url();
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range,content-profile' };
  if (/\/rest\/v1\/fca_profiles/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(/vnd\.pgrst\.object/.test(r.request().headers()['accept'] || '') ? { is_admin: true, nome: 'Robô' } : [{ is_admin: true, nome: 'Robô' }]) });
  if (/\/auth\/v1\//.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ id: 'robo', email: 'fortesindicadores@gmail.com' }) });
  const rq = r.request();
  if (rq.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS, body: '' });
  /* DIA PASSADO INTEIRO (Renan, 21/12/2026: "em todos"): além do Ginfo do dia, as outras bases também são as daquele dia:
     paradas abertas no dia, foto de ativos até o dia, conformidade até o mês do dia e inspeções de pneus até o dia. O relógio
     da página fica no dia (ctx.clock), então prazo, dias em aberto, mês de referência e mês do contrato saem como eram. */
  if (HIST && rq.method() === 'GET') {
    const D = process.env.GAV_DIA, get = async nu => fetch(nu, { headers: { apikey: KEY, authorization: 'Bearer ' + KEY, accept: rq.headers()['accept'] || 'application/json' } });
    const devolve = async (resp, body) => r.fulfill({ status: resp.status, headers: { ...CORS, 'content-type': resp.headers.get('content-type') || 'application/json' }, body: body ?? Buffer.from(await resp.arrayBuffer()) });
    try {
      if (/\/rest\/v1\/indisponibilidade\?/.test(u) && /data_retorno=is\.null/.test(u))
        return devolve(await get(u.replace(/data_retorno=is\.null/, `data_parada=lte.${D}&or=(data_retorno.is.null,data_retorno.gt.${D})`)));
      if (/\/rest\/v1\/disp_snapshot\?/.test(u)) return devolve(await get(u + `&data=lte.${D}`));
      if (/\/rest\/v1\/elite_snapshot\?/.test(u) && /select=vigencia(&|$)/.test(u)) {
        const resp = await get(u), j = await resp.json(), lim = D.slice(0, 4) + D.slice(5, 7), ord = v => { const m = String(v).match(/(\d{2})\/(\d{4})/); return m ? m[2] + m[1] : ''; };
        return devolve(resp, JSON.stringify(Array.isArray(j) ? j.filter(x => { const o = ord(x.vigencia); return o && o <= lim; }) : j));
      }
      if (/\/rest\/v1\/snapshot\?/.test(u) && /branch_id=/.test(u)) {
        const resp = await get(u), j = await resp.json(), fim = D + 'T23:59:59';
        if (Array.isArray(j)) j.forEach(x => { if (x.endpoint === 'inspections' && Array.isArray(x.data)) x.data = x.data.filter(i => String(i.dataInspecao || '').slice(0, 19) <= fim); x.updated_at = D + 'T15:00:00Z'; });
        return devolve(resp, JSON.stringify(j));
      }
    } catch (e) { return r.fulfill({ status: 599, headers: CORS, body: String(e) }); }
  }
  if (HIST && /\/rest\/v1\/ginfo_snapshot/.test(u)) {
    const nu = u.replace('/rest/v1/ginfo_snapshot', '/rest/v1/ginfo_hist') + (u.includes('?') ? '&' : '?') + 'dia=eq.' + process.env.GAV_DIA;
    const resp = await fetch(nu, { headers: { apikey: KEY, authorization: 'Bearer ' + KEY, accept: rq.headers()['accept'] || 'application/json' } });
    return r.fulfill({ status: resp.status, headers: { ...CORS, 'content-type': resp.headers.get('content-type') || 'application/json' }, body: Buffer.from(await resp.arrayBuffer()) });
  }
  if (rq.method() !== 'GET' && rq.method() !== 'HEAD' && !/\/rpc\//.test(u)) return r.fulfill({ status: 403, headers: CORS, body: '{"message":"robô: só leitura"}' });
  const hin = rq.headers(), h = { apikey: KEY, authorization: 'Bearer ' + KEY };
  ['accept', 'prefer', 'range', 'range-unit', 'content-type', 'accept-profile', 'content-profile'].forEach(k => { if (hin[k]) h[k] = hin[k]; });
  try {
    const resp = await fetch(u, { method: rq.method(), headers: h, body: ['GET', 'HEAD'].includes(rq.method()) ? undefined : rq.postDataBuffer() });
    const body = Buffer.from(await resp.arrayBuffer());
    const out = { ...CORS, 'content-type': resp.headers.get('content-type') || 'application/json' };
    if (resp.headers.get('content-range')) out['content-range'] = resp.headers.get('content-range');
    return r.fulfill({ status: resp.status, headers: out, body });
  } catch (e) { return r.fulfill({ status: 599, headers: CORS, body: String(e) }); }
});
if (HIST) { try { await ctx.clock.setFixedTime(new Date(process.env.GAV_DIA + 'T15:00:00Z')); } catch (e) { console.log('relógio do dia não aplicado:', e.message); } }
const pg = await ctx.newPage();
pg.on('pageerror', e => console.log('  [pageerror]', e.message));
await pg.addInitScript(() => {
  const exp = Math.floor(Date.now() / 1000) + 86400 * 30;
  localStorage.setItem('sb-lozwipoeacpvplgkrxkq-auth-token', JSON.stringify({ access_token: 'x.eyJzdWIiOiJyb2JvIn0.x', refresh_token: 'r', token_type: 'bearer', expires_in: 86400 * 30, expires_at: exp,
    user: { id: 'robo', email: 'fortesindicadores@gmail.com', aud: 'authenticated', role: 'authenticated' } }));
  sessionStorage.setItem('gem_hub', '1');
});
const t0 = Date.now();
await pg.goto(BASE + '/gestao-a-vista/index.html?u=admin', { waitUntil: 'domcontentloaded' });
await pg.waitForFunction('window.__gavPronto===true', null, { timeout: 300000, polling: 1000 });
console.log(`Gestão à Vista pronto em ${((Date.now() - t0) / 1000).toFixed(0)} s`);

/* roda dentro da página: as funções e os dados do próprio Gestão à Vista */
const FOTO = async () => {
  try { if (typeof PNEUS_OK !== 'undefined' && !PNEUS_OK && typeof loadPneus === 'function') await loadPneus(); } catch (e) {}
  /* ANHANGUERA (Renan, 29/11/2026: "no Gerot, ANH pode ter algumas coisas"): o Prolog tem a filial (branch 2550),
     que o Gestão à Vista deixa fora; aqui ela entra só para a foto da RPS (aferições, milimetragem e calibragem) */
  try { if (typeof PNEUS_BRANCH !== 'undefined' && !PNEUS_BRANCH[2550]) { PNEUS_BRANCH[2550] = 'ANG'; _pneusLidos = null; await loadPneus(); } } catch (e) {}
  const B = 25, dd = d => d instanceof Date && !isNaN(d) ? String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear() : (d || '');
  const nn = v => v == null || v === '' ? '' : v;
  const ord = (a, f) => a.slice().sort((x, y) => (f(y) || 0) - (f(x) || 0));
  const rows = (k, c) => { try { return (DATA[k] || []).filter(r => r.cod === c); } catch (e) { return []; } };
  const P = DATA.pneus || { tires: [], veic: [] };
  const placaDoVeic = {}; (P.tires || []).forEach(t => { if (t.veiculoId != null && t.placa) placaDoVeic[t.veiculoId] = t.placa; });
  const ref = P.ult || Date.now();
  /* TODO bottom traz "Dias da última" e "Status" (Vencida · Atenção · No prazo), do pior para o melhor
     (Renan, 28/11/2026: "Sempre nesses bottoms deve ter dias da última, e um status se está vencida, no prazo ou em atenção") */
  const H0 = new Date(); H0.setHours(0, 0, 0, 0);
  const dDe = d => d instanceof Date && !isNaN(d) ? Math.round((H0 - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5) : '';
  const ST = { cr: 'Vencida', cy: 'Atenção', cg: 'No prazo' }, ORD = { cr: 0, cy: 1, cg: 2 };
  const fx = (o, ult, cl) => Object.assign(o, { 'Dias da última': ult === '' || ult == null ? '—' : ult, Status: ST[cl] || '—', _s: cl });
  const pz = d => d == null || d === '' ? null : d < 0 ? 'cr' : d <= 7 ? 'cy' : 'cg';   /* dias até o limite */
  const piorPrimeiro = (a, f) => a.slice().sort((x, y) => (ORD[x._s] ?? 3) - (ORD[y._s] ?? 3) || (f ? (f(y) || 0) - (f(x) || 0) : 0));
  const BOT = {
    sv: c => piorPrimeiro(rows('stressV', c).filter(r => r.desc > 0).map(r => fx({ Placa: r.placa, Projeto: nn(r.proj), Viagens: nn(r.viagens), Desconto: r.desc, _o: r.desc }, dDe(r.ult), 'cr')), r => r._o),
    /* IVs do Stress Test (Renan, 17/12/2026: "pode criar os IVs do Stress Test"): veículos ainda sem saída no mês e dias desde a última saída */
    svs: c => piorPrimeiro(rows('stressV', c).filter(r => r.saida !== 'COM SAIDA').map(r => { const d = dDe(r.ult); return fx({ Placa: r.placa, Projeto: nn(r.proj), 'Última saída': r.ult ? dd(r.ult) : '—', _o: d === '' ? 9999 : d }, d, d === '' || d > 30 ? 'cr' : 'cy'); }), r => r._o),
    svd: c => piorPrimeiro(rows('stressV', c).filter(r => r.ult).map(r => { const d = dDe(r.ult); return fx({ Placa: r.placa, Projeto: nn(r.proj), 'Última saída': dd(r.ult), _o: d }, d, d > 30 ? 'cr' : d > 20 ? 'cy' : 'cg'); }), r => r._o),
    /* IVs de Preventivas, CIVF, Stress Test de empilhadeiras, Documentos e FCA (Renan, 17/12/2026: "Preventivas, CIVF, stress test
       empilhadeira, Resíduos, Aderência ao FCA e consumo com certeza também têm IVs") */
    pvn: c => piorPrimeiro(rows('prev', c).filter(r => r.ad != null && r.ad < 1).map(r => fx({ Placa: r.placa, Projeto: nn(r.proj), Modelo: nn(r.modelo), 'Dias p/ próxima': nn(r.dias), 'OS aberta': nn(r.os), _o: -(r.dias ?? 0) }, dDe(r.ult), 'cr')), r => r._o),
    pv7: c => piorPrimeiro(rows('prev', c).filter(r => !(r.ad != null && r.ad < 1) && r.dias != null && r.dias >= 0 && r.dias <= 7).map(r => fx({ Placa: r.placa, Projeto: nn(r.proj), Modelo: nn(r.modelo), 'Dias p/ próxima': r.dias, 'OS aberta': nn(r.os), _o: -r.dias }, dDe(r.ult), 'cy')), r => r._o),
    cfn: c => piorPrimeiro(rows('cifv', c).filter(r => /NAO REALIZ/.test(_n(r.st))).map(r => fx({ Placa: r.placa, Projeto: nn(r.proj), 'Situação Ginfo': nn(r.st) }, dDe(r.dcivf), 'cr'))),
    cfl: c => piorPrimeiro(rows('cifv', c).filter(r => r.dl > 0).map(r => fx({ Placa: r.placa, Projeto: nn(r.proj), 'Situação Ginfo': nn(r.st), 'Desconto lavagem': r.dl, _o: r.dl }, dDe(r.dcivf), 'cr')), r => r._o),
    cfm: c => piorPrimeiro(rows('cifv', c).filter(r => r.dm > 0).map(r => fx({ Placa: r.placa, Projeto: nn(r.proj), 'Situação Ginfo': nn(r.st), 'Desconto manutenção': r.dm, _o: r.dm }, dDe(r.dcivf), 'cr')), r => r._o),
    se1: c => rows('stressE', c).filter(r => r.contratada && r.d1 > 0).map(r => fx({ Placa: r.placa, Desconto: r.d1 }, '', 'cr')),
    se2: c => rows('stressE', c).filter(r => r.contratada && r.d2 > 0).map(r => fx({ Placa: r.placa, Desconto: r.d2 }, '', 'cr')),
    dc7: c => piorPrimeiro((DATA.docs || []).filter(r => r.cod === c && r.dias != null && r.dias >= 0 && r.dias <= 7).map(r => fx({ Placa: r.placa, Documento: r.doc, Vence: dd(r.prox), 'Dias p/ vencer': r.dias, _o: -(r.dias) }, dDe(r.ult), 'cy')), r => r._o),
    dcp: c => (DATA.docsPend || []).filter(r => r.cod === c).map(r => fx({ Placa: r.placa, 'Tipo veículo': nn(r.tipo), 'Documento não vinculado': nn(r.doc) }, '', 'cr')),
    fcv: c => { try { return (FCAR || []).filter(r => r.cod === c && r.sprazo === 'Vencida').map(r => fx({ Origem: nn(r.origem), Vigência: nn(r.vig), Fato: nn(r.fato), Prazo: r.prazoD ? dd(r.prazoD) : '—', Situação: nn(r.status) }, '', 'cr')); } catch (e) { return []; } },
    se: c => rows('stressE', c).filter(r => r.contratada && (r.d1 > 0 || r.d2 > 0)).map(r => fx({ Placa: r.placa, '1ª quinzena': r.d1, '2ª quinzena': r.d2 }, '', 'cr')),
    cf: c => piorPrimeiro(rows('cifv', c).filter(r => r.ad != null && r.ad < 1).map(r => fx({ Placa: r.placa, Projeto: nn(r.proj), 'Situação Ginfo': nn(r.st) }, dDe(r.dcivf), 'cr'))),
    pv: c => piorPrimeiro(rows('prev', c).filter(r => r.ad != null && r.ad < 1 || (r.dias != null && r.dias <= 7)).map(r => fx({ Placa: r.placa, Projeto: nn(r.proj), Modelo: nn(r.modelo), 'Dias p/ próxima': nn(r.dias), _o: -(r.dias ?? 0) }, dDe(r.ult), r.ad != null && r.ad < 1 ? 'cr' : pz(r.dias))), r => r._o),
    al: c => piorPrimeiro(rows('alinh', c).filter(r => _n(r.st) === 'VENCIDO' || (r.dias != null && r.dias <= 7)).map(r => fx({ Placa: r.placa, 'Próximo evento': dd(r.ev), Dias: nn(r.dias), _o: -(r.dias ?? 0) }, '', _n(r.st) === 'VENCIDO' ? 'cr' : pz(r.dias))), r => r._o),
    os: c => piorPrimeiro(rows('os', c).filter(r => (r.dias ?? 0) > OS_META * 0.7).map(r => fx({ OS: r.os, Placa: nn(r.placa), Tipo: nn(r.tipo), Criticidade: nn(r.crit), _o: r.dias }, nn(r.dias), (r.dias ?? 0) > OS_META ? 'cr' : 'cy')), r => r._o),
    ck: c => (DATA.chk || []).filter(r => r.cod === c && _n(r.tipo).includes('SAIDA')).map(r => fx({ Data: dd(r.dt), Placa: nn(r.placa), Problema: nn(r.prob), OS: nn(r.os) }, dDe(r.dt), 'cr')),
    dp: c => { const pv = s => { const m = String(s || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; };
      return piorPrimeiro((DATA.dispInd || []).filter(r => r.cod === c).map(r => { const p = pv(r.prev); return fx({ Placa: r.placa, Projeto: nn(r.proj), Grupo: nn(r.grupo), Parada: nn(r.dPar), Previsão: nn(r.prev), _o: r.dias }, nn(r.dias), !p ? 'cy' : p < H0 ? 'cr' : 'cg'); }), r => r._o); },
    af: c => piorPrimeiro((P.veic || []).filter(v => v.cod === c && (ref - v.dt.getTime()) > 20 * 864e5).map(v => { const d = Math.round((ref - v.dt.getTime()) / 864e5); return fx({ Placa: v.placa || placaDoVeic[v.veiculoId] || '—', 'Última aferição': dd(v.dt), _o: d }, d, d > 30 ? 'cr' : 'cy'); }), r => r._o),
    mm: c => piorPrimeiro((P.tires || []).filter(t => t.cod === c && (t.st === 'Bloquear' || t.st === 'Recapar')).map(t => fx({ Placa: t.placa, Posição: nn(t.nomePosicao), Situação: t.st, 'Sulco (mm)': t.menor == null ? '' : Math.round(t.menor * 10) / 10, _o: -(t.menor ?? 99) }, t.dt ? dDe(new Date(t.dt)) : '', t.st === 'Bloquear' ? 'cr' : 'cy')), r => r._o),
    ca: c => piorPrimeiro((P.tires || []).filter(t => t.cod === c && t.pIdeal > 0 && t.desv != null && Math.abs(t.desv) > 10).map(t => fx({ Placa: t.placa, Posição: nn(t.nomePosicao), 'Desvio da pressão (%)': Math.round(t.desv), _o: Math.abs(t.desv) }, t.dt ? dDe(new Date(t.dt)) : '', Math.abs(t.desv) > 20 ? 'cr' : 'cy')), r => r._o),
    conf: c => piorPrimeiro((typeof CONFD !== 'undefined' && CONFD ? CONFD : []).filter(r => r.cod === c && /NUNCA|NAO REALIZADO|NÃO REALIZADO/i.test(_n(r.status))).map(r => { const dv = r.venc instanceof Date ? -dDe(r.venc) : null; return fx({ Placa: r.placa, Projeto: nn(r.proj), Vencimento: dd(r.venc), _o: -(dv ?? 0) }, dDe(r.real), dv == null ? 'cr' : pz(dv)); }), r => r._o),
    blz: c => piorPrimeiro((DATA.blitz || []).filter(r => r.cod === c && ((r.nunca + r.nao + r.fora) > 0 || (r.dias != null && r.dias <= 7))).map(r => fx({ Placa: r.placa, 'Última blitz': dd(r.ult), Limite: dd(r.lim), 'Dias p/ limite': nn(r.dias), _o: -(r.dias ?? 0) }, dDe(r.ult), pz(r.dias) || 'cr')), r => r._o),
    docs: c => piorPrimeiro((DATA.docs || []).filter(r => r.cod === c && r.dias != null && r.dias <= 7).map(r => fx({ Placa: r.placa, Documento: r.doc, Vence: dd(r.prox), 'Dias p/ vencer': r.dias, _o: -(r.dias) }, dDe(r.ult), pz(r.dias))), r => r._o),
  };
  // QUEBRAS GRANDES: lançamento da Carta do mês acima de 10% do remunerado da conta na unidade, em qualquer etapa (RC, OC ou NF)
  let LANC = [], qErro = '';
  try {
    const sbc = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    const vig = CartaCalc.mesCorrenteBR();
    const r = await CartaCalc.lerLancamentos(sbc, Object.keys(UNIDADES), [vig]);
    if (r.erro) qErro = r.erro.message || String(r.erro); LANC = (r.data || []).filter(l => !l.origem);
  } catch (e) { qErro = e.message || String(e); }
  const canon = c => (CartaCalc.canonConta ? CartaCalc.canonConta(c) : c);
  /* QUEBRA GRANDE = lançamento acima de 10% do VALOR DO ATIVO no Freightech (Renan, 16/12/2026: "transforme em 10% do valor
     do ativo, e não 10% do remunerado. Valor do ativo no FT"). Valor = valor de compra do cavalo/caminhão + carroceria/
     implemento (empilhadeira: compra + implemento), da quinzena mais recente do mês (ou do mês anterior). Lançamento sem placa
     ou com placa fora do FT não entra. */
  const nuQ = v => String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  const merc = p => { p = nuQ(p).replace(/[^A-Z0-9]/g, ''); return /^[A-Z]{3}\d{4}$/.test(p) ? p.slice(0, 4) + 'ABCDEFGHIJ'[+p[4]] + p.slice(5) : p; };
  const numFT = v => { if (v == null || v === '' || typeof v === 'boolean') return 0; const x = typeof v === 'number' ? v : parseFloat(String(v).replace(/^[^:]*:\s*/, '').replace(',', '.')); return isFinite(x) ? x : 0; };
  const ATIVO = {};
  let qFt = '';
  try {
    const sbf = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    const hj = new Date(), mes = [[hj.getFullYear(), hj.getMonth() + 1]]; { const p = new Date(hj.getFullYear(), hj.getMonth() - 1, 1); mes.push([p.getFullYear(), p.getMonth() + 1]); }
    const EQ = [['ROTA', 'Caminhao'], ['ROTA', 'Van'], ['AS', 'CaminhaoAS'], ['EMPURRADA', 'CavaloEmpurrada'], ['EMPURRADA', 'CarretaEmpurrada'], ['INSUMOS', 'CavaloInsumos'], ['INSUMOS', 'CarretaInsumos'], ['ARMAZEM', 'EmpilhadeiraApoio']];
    await Promise.all(EQ.map(async ([c, t]) => {
      const vs = []; mes.forEach(([a, m]) => { if (c === 'ARMAZEM') vs.push(`ARMAZEM_1_${m}_${a}`); else vs.push(`${c}_2_${m}_${a}`, `${c}_1_${m}_${a}`); });
      const { data: lays, error } = await sbf.from('ft_layout').select('vigencia,colunas').eq('canal', c).eq('tabela', t).in('vigencia', vs);
      if (error) throw error; const lay = vs.map(v => (lays || []).find(l => l.vigencia === v)).find(Boolean); if (!lay) return;
      const ix = {}; (lay.colunas || []).forEach((k, i) => { const n = nuQ(k); if (!(n in ix)) ix[n] = i; });
      for (let off = 0; ; off += 1000) {
        const { data: rs, error: e2 } = await sbf.from('ft_linha').select('placa,dados').eq('canal', c).eq('tabela', t).eq('vigencia', lay.vigencia).order('linha').range(off, off + 999);
        if (e2) throw e2;
        (rs || []).forEach(r => { const g = (...ls) => { for (const l of ls) { const i = ix[nuQ(l)]; if (i != null) { const v = r.dados[i]; if (v != null && v !== '') return v; } } return null; };
          const pl = merc(r.placa || g('Placa', 'placa')); if (!pl) return;
          const v = numFT(g('Valor de Compra Cavalo', 'valorCompraCavalo', 'valorNfCompra', 'valorCompraNf')) + numFT(g('Valor de Compra Carroceria', 'valorCompraCarroceria', 'implementoValorImplemento'));
          if (v > 0) ATIVO[pl] = Math.max(ATIVO[pl] || 0, v); });
        if (!rs || rs.length < 1000) break;
      }
    }));
    if (!Object.keys(ATIVO).length) qFt = 'sem valor de ativo no Freightech';
  } catch (e) { qFt = e.message || String(e); }
  // etapa do lançamento na Carta: conta desde a RC; NF lançada → NF, OC preenchida → OC, senão RC (Renan, 29/11/2026)
  const etapa = l => String(l.nf || '').trim() ? 'NF' : String(l.oc || '').trim() ? 'OC' : 'RC';
  const out = {}, QG_ORC = new Set(['ANG']);
  Object.keys(UNIDADES).forEach(c => {
    const s = unitStats(c);
    const conf = typeof confDoEscopo === 'function' ? confDoEscopo(c) : null;
    const fca = typeof fcaDoEscopo === 'function' ? fcaDoEscopo(c) : null;
    const ab = (DATA.blitz || []).filter(r => r.cod === c), blz = ab.length && typeof blzPct === 'function' ? blzPct(ab) : null;
    const dv = (DATA.docs || []).filter(r => r.cod === c), dvenc = DATA.docs ? dv.filter(r => r.dias != null && r.dias < 0).length + (DATA.docsPend || []).filter(r => r.cod === c).length : null, d7 = dv.filter(r => r.dias != null && r.dias >= 0 && r.dias <= 7).length;
    const rem = {}; (DATA.custos || []).filter(x => x.cod === c).forEach(x => { rem[canon(x.conta)] = (rem[canon(x.conta)] || 0) + Math.abs(x.rem || 0); });
    const qb = LANC.filter(l => l.unidade === c).map(l => { const ct = canon(l.conta), va = ATIVO[merc(l.equipamento)] || 0; return { l, ct, va }; })
      .filter(x => x.va > 0 && Math.abs(+x.l.valor || 0) > 0.1 * x.va)
      .map(x => ({ Data: x.l.data ? String(x.l.data).slice(0, 10).split('-').reverse().join('/') : '', dia: x.l.data ? String(x.l.data).slice(0, 10) : '', Placa: x.l.equipamento || '', Conta: x.ct, Grupo: x.l.grupo || '', Fornecedor: x.l.fornecedor || '', Valor: Math.round(+x.l.valor || 0), 'Valor do ativo': Math.round(x.va), '% do ativo': Math.round(Math.abs(+x.l.valor || 0) / x.va * 100), Status: etapa(x.l) }))
      .sort((a, b) => b['% do ativo'] - a['% do ativo']);
    /* Anhanguera: não tem valor de ativo no Freightech, então a quebra grande dela é o lançamento acima de 10% do ORÇADO da conta
       na unidade no mês (Renan, 29/12/2026: "quebras grandes no caso deles, deve ser 10% do orçamento mesmo, pois não tem os valores dos ativos") */
    const qOrc = QG_ORC.has(c), orc = {}; (DATA.custos || []).filter(x => x.cod === c).forEach(x => { orc[canon(x.conta)] = (orc[canon(x.conta)] || 0) + Math.abs(x.orc || 0); });
    const qbO = !qOrc ? [] : LANC.filter(l => l.unidade === c).map(l => { const ct = canon(l.conta); return { l, ct, vo: orc[ct] || 0 }; })
      .filter(x => x.vo > 0 && Math.abs(+x.l.valor || 0) > 0.1 * x.vo)
      .map(x => ({ Data: x.l.data ? String(x.l.data).slice(0, 10).split('-').reverse().join('/') : '', dia: x.l.data ? String(x.l.data).slice(0, 10) : '', Placa: x.l.equipamento || '', Conta: x.ct, Grupo: x.l.grupo || '', Fornecedor: x.l.fornecedor || '', Valor: Math.round(+x.l.valor || 0), 'Orçado da conta': Math.round(x.vo), '% do orçado': Math.round(Math.abs(+x.l.valor || 0) / x.vo * 100), Status: etapa(x.l) }))
      .sort((a, b) => b['% do orçado'] - a['% do orçado']);
    const ind = {};
    /* nf = quantos itens do bottom derrubam o % (para o "quanto falta para a meta" da RPS): em Disponibilidade, Conformidade,
       pneus, Stress Test e CIVF todo item da lista conta; em Preventivas, Alinhamento, Aferições e OS só os vencidos (Atenção ainda está no prazo) */
    const NF_TODOS = new Set(['dp', 'conf', 'mm', 'ca', 'sv', 'se', 'cf']), NF_VENC = new Set(['pv', 'al', 'af', 'os']);
    const put = (k, v, cls, fn) => { let b = []; try { b = fn ? fn(c) : []; } catch (e) { b = []; }
      const nf = NF_TODOS.has(k) ? b.length : NF_VENC.has(k) ? b.filter(r => r._s === 'cr').length : undefined;
      ind[k] = { v: v == null ? null : Math.round(v * 10) / 10, cls, n: b.length, nf, b: b.slice(0, B) }; };
    put('dp', s.dp, dispCls(s.dp), BOT.dp);
    put('pv', s.pv, clsPctMeta(s.pv), BOT.pv);
    put('af', s.af, clsPctMeta(s.af, 95, 85), BOT.af);
    put('mm', s.mm, clsPctMeta(s.mm, 90, 75), BOT.mm);
    put('ca', s.ca, clsPctMeta(s.ca, 90, 75), BOT.ca);
    put('al', s.al, s.al == null ? 'mut' : s.al >= 80 ? 'cg' : 'cr', BOT.al);
    put('sv', s.sv, clsPctMeta(s.sv), BOT.sv);
    put('se', s.se, clsPctMeta(s.se), BOT.se);
    { const rv = rows('stressV', c); if (rv.length) {
        const sem = rv.filter(r => r.saida !== 'COM SAIDA').length; put('svs', sem, sem ? 'cr' : 'cg', BOT.svs);
        const ds = rv.filter(r => r.ult).map(r => dDe(r.ult)).filter(d => d !== ''); const mx = ds.length ? Math.max(...ds) : null;
        put('svd', mx, mx == null ? 'mut' : mx > 30 ? 'cr' : mx > 20 ? 'cy' : 'cg', BOT.svd); } }
    put('cf', s.cf, clsPctMeta(s.cf), BOT.cf);
    put('os', s.os, s.os == null ? 'mut' : s.os >= 90 ? 'cg' : s.os >= 70 ? 'cy' : 'cr', BOT.os);
    put('ck', s.ck, s.ck == null ? 'mut' : s.ck >= 100 ? 'cg' : 'cr', BOT.ck);
    put('conf', conf, clsPctMeta(conf, 100, 90), BOT.conf);
    /* IVs da Conformidade (Renan, 21/12/2026: "O IC é a Conformidade da realização. Os IVs podem ser Segurança, Qualidade, Tempo
       Médio e Blitz de Segurança"): a conformidade de fato dos itens checados e o tempo médio do check, da mesma exportação */
    { const cx = (typeof CONF !== 'undefined' && CONF ? CONF : []).filter(r => r.cod === c), md = f => { const a = cx.filter(r => r[f] != null), w = a.reduce((z, r) => z + (r.eq || 1), 0); return a.length && w ? a.reduce((z, r) => z + r[f] * (r.eq || 1), 0) / w : null; };
      const sg = md('seg'), ql = md('qual'), tm = md('tm');
      if (sg != null) put('cfs', sg, clsPctMeta(sg, 100, 90), null); if (ql != null) put('cfq', ql, clsPctMeta(ql, 100, 90), null); if (tm != null) put('cft', tm, 'mut', null); }
    put('blz', blz, clsPctMeta(blz, 100, 90), BOT.blz);
    put('fca', fca, fca == null ? 'mut' : fca < 70 ? 'cr' : fca < 85 ? 'cy' : 'cg', null);
    { const cnt = (k, cls) => { let b = []; try { b = BOT[k](c); } catch (e) {} return b; };
      const pr = rows('prev', c); if (pr.length) { const a = cnt('pvn'), b = cnt('pv7'); put('pvn', a.length, a.length ? 'cr' : 'cg', BOT.pvn); put('pv7', b.length, b.length ? 'cy' : 'cg', BOT.pv7); }
      const cv = rows('cifv', c); if (cv.length) { ['cfn', 'cfl', 'cfm'].forEach(k => { const n = cnt(k).length; put(k, n, n ? 'cr' : 'cg', BOT[k]); }); }
      const se = rows('stressE', c).filter(r => r.contratada); if (se.length) { ['se1', 'se2'].forEach(k => { const n = cnt(k).length; put(k, n, n ? 'cr' : 'cg', BOT[k]); }); }
      if (DATA.docs) { const n = cnt('dc7').length; put('dc7', n, n ? 'cy' : 'cg', BOT.dc7); }
      if (DATA.docsPend) { const n = cnt('dcp').length; put('dcp', n, n ? 'cr' : 'cg', BOT.dcp); }
      try { if (typeof FCAR !== 'undefined' && FCAR && typeof fcaMetrics === 'function') { const m = fcaMetrics(FCAR.filter(r => r.cod === c));
        if (m.tt) { put('fcp', m.pPrazo, m.pPrazo >= 85 ? 'cg' : m.pPrazo >= 70 ? 'cy' : 'cr', BOT.fcv); put('fcc', m.pConcl, m.pConcl >= 85 ? 'cg' : m.pConcl >= 70 ? 'cy' : 'cr', null); } } } catch (e) {} }
    put('docs', dvenc, dvenc == null ? 'mut' : dvenc ? 'cr' : d7 ? 'cy' : 'cg', BOT.docs);
    const qE = qOrc ? (qErro || (DATA.custos ? '' : 'sem o orçado da Carta')) : (qErro || qFt), qL = qOrc ? qbO : qb;
    ind.qg = { v: qE ? null : qL.length, cls: qE ? 'mut' : qL.length ? 'cr' : 'cg', n: qL.length, b: qL.slice(0, 40), erro: qE || undefined, regra: qOrc ? 'orcado' : 'ativo' };
    const score = avgA([s.sv, s.se, s.cf, s.pv, s.al, s.os, s.dp, s.af, s.mm, s.ca]);
    out[c] = { score: score == null ? null : Math.round(score * 10) / 10, ind };
  });
  try {
    const c = 'ANG', s = pneusStats(c), ind = {};
    const put = (k, v, cls, fn) => { let b = []; try { b = fn ? fn(c) : []; } catch (e) { b = []; } ind[k] = { v: v == null ? null : Math.round(v * 10) / 10, cls, n: b.length, nf: b.length, b: b.slice(0, B) }; };
    if (s.af != null) put('af', s.af, clsPctMeta(s.af, 95, 85), BOT.af);
    if (s.mm != null) put('mm', s.mm, clsPctMeta(s.mm, 90, 75), BOT.mm);
    if (s.ca != null) put('ca', s.ca, clsPctMeta(s.ca, 90, 75), BOT.ca);
    if (Object.keys(ind).length) out.ANG = { score: null, ind };
  } catch (e) {}
  /* o valor de cada card de cada visão (MoM · YTD · Evol. no pé dos cards do Gestão à Vista, Renan, 21/12/2026): por unidade
     e '*' = todas as unidades (a visão do admin sem filtro); a conta é a da própria tela (cardsDe) */
  try { if (typeof cardsDe === 'function') {
    for (const c of Object.keys(out)) { try { out[c].cards = await cardsDe(c); } catch (e) {} }
    try { out['*'] = { score: null, ind: {}, cards: await cardsDe(null) }; } catch (e) {}
  } } catch (e) {}
  return out;
};
const foto = await pg.evaluate(FOTO);
/* PREVENTIVAS DA ANHANGUERA: a aderência do painel Preventivas Seara (montadora + frio, pelo prazo) e as placas fora do prazo */
try {
  await pg.goto(BASE + '/preventivas-seara/index.html', { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction("typeof VEICS!=='undefined'&&VEICS.length>0&&typeof LANCS!=='undefined'&&document.getElementById('gAder')&&/%/.test(document.getElementById('gAder').textContent)", null, { timeout: 90000, polling: 1000 });
  const pv = await pg.evaluate(hist => {
    /* num dia passado (GAV_HIST, relógio da página no dia) só valem os lançamentos e o hodômetro até aquele dia */
    const hoje = hojeBRT(), L = e => hist && typeof linhasEm === 'function' ? linhasEm(e, hoje) : linhasDe(e);
    const M = L('montadora'), F = L('frio'), T = [...M, ...F];
    /* o Alinhamento (de 6 em 6 meses) é controlado no mesmo painel e é IV das Preventivas da Seara, com Montadora e Frio (Renan, 29/12/2026) */
    let A = []; try { A = L('alinhamento'); } catch (e) {}
    const ST = { vencida: ['Vencida', 'cr'], atencao: ['Atenção', 'cy'], prazo: ['No prazo', 'cg'] }, O = { cr: 0, cy: 1, cg: 2 };
    const bot = (ls, tipo) => ls.filter(l => !l.noPrazo || l.status !== 'prazo').map(l => ({ Placa: l.placa, Tipo: tipo(l), 'Próxima': l.tipoProx || '', 'Dias da última': l.dataUlt ? difDias(String(l.dataUlt).slice(0, 10), hoje) : '—', Status: ST[l.status][0], _s: l.noPrazo ? ST[l.status][1] : 'cr' }))
      .sort((x, y) => O[x._s] - O[y._s]);
    const um = (ls, tipo) => ({ v: aderencia(ls), nf: ls.filter(l => !l.noPrazo).length, b: bot(ls, () => tipo) });
    const b = bot(T, l => M.includes(l) ? 'Montadora' : 'Frio');
    return { v: aderencia(T), n: b.length, nf: T.filter(l => !l.noPrazo).length, b, m: um(M, 'Montadora'), f: um(F, 'Frio'), a: A.length ? um(A, 'Alinhamento') : null };
  }, !!HIST);
  if (pv.v != null) { foto.ANG = foto.ANG || { score: null, ind: {} };
    foto.ANG.ind.pv = { v: pv.v, cls: pv.v >= 100 ? 'cg' : pv.v >= 95 ? 'cy' : 'cr', n: pv.n, nf: pv.nf, b: pv.b.slice(0, 15) };
    const iv = (k, o, bom, at) => { if (o && o.v != null) foto.ANG.ind[k] = { v: o.v, cls: o.v >= bom ? 'cg' : o.v >= at ? 'cy' : 'cr', n: o.b.length, nf: o.nf, b: o.b.slice(0, 25) }; };
    iv('pvm', pv.m, 100, 95); iv('pvf', pv.f, 100, 95); iv('pva', pv.a, 80, 80); }
  console.log(`ANG preventivas: ${pv.v}% · ${pv.nf} fora do prazo · montadora ${pv.m && pv.m.v}% · frio ${pv.f && pv.f.v}% · alinhamento ${pv.a ? pv.a.v + '%' : 'sem'}`);
} catch (e) { console.log('ANG preventivas: não lidas', e.message); }
// A foto é o RESULTADO DO DIA (Renan, 27/11/2026: "o dia a dia é resultado do dia mesmo, então
// hoje não teria"): a rodada das 04:00 grava o dia ANTERIOR (o estado ao fim dele); rodada à mão
// depois do meio-dia grava o dia de hoje, que a RPS só mostra quando ele acabar. GAV_DIA força.
const brt = new Date(Date.now() - 3 * 3600e3);
const dia = /^\d{4}-\d{2}-\d{2}$/.test(process.env.GAV_DIA || '') ? process.env.GAV_DIA
  : brt.getUTCHours() < 12 ? new Date(brt.getTime() - 864e5).toISOString().slice(0, 10) : brt.toISOString().slice(0, 10);
// CHECKLIST DO DIA (Renan, 29/11/2026): o robô do Elite (modo `dia`) grava as três telas de aderência
// do dia em ginfo_hist; se já estiverem lá, entram na foto, senão o próprio robô do Elite junta depois.
try {
  const { chkPorUnidade, chkPoe } = await import('./checklist-dia.mjs');
  const r = await fetch(`${SB}/rest/v1/ginfo_hist?dia=eq.${dia}&chave=in.(checklist-t2-dia,checklist-t1-dia,checklist-wh-dia,checklist-t2-ret-dia)&select=chave,data`, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
  const hs = r.ok ? await r.json() : [];
  if (hs.length) { const val = chkPorUnidade(Object.fromEntries(hs.map(h => [h.chave.replace(/-dia$/, ''), h.data])));
    Object.entries(val).forEach(([c, o]) => { if (foto[c]) chkPoe(foto[c].ind, o); }); console.log(`checklist do dia: ${Object.keys(val).length} unidade(s)`); }
} catch (e) { console.log('checklist do dia: não lido', e.message); }
// INDICADORES NOVOS DO GINFO (Renan, 16/12/2026): Resíduos, Indisp. Ginfo, telemetria, MTTR, MTBF e SLA de atendimento
try {
  const { leExtras, montaExtras } = await import('./gav-ginfo-extra.mjs');
  const ex = montaExtras(await leExtras({ SB, KEY, vig: dia.slice(5, 7) + '/' + dia.slice(0, 4), dia, hist: HIST }), 25);
  let q = 0; Object.entries(ex).forEach(([c, ind]) => { if (!foto[c]) foto[c] = { score: null, ind: {} }; Object.assign(foto[c].ind, ind); q += Object.keys(ind).length; });
  console.log(`indicadores novos do Ginfo: ${q} em ${Object.keys(ex).length} unidade(s)`);
} catch (e) { console.log('indicadores novos do Ginfo: não lidos', e.message); }
let linhas = Object.entries(foto).map(([unidade, dados]) => ({ dia, unidade, dados, updated_at: new Date().toISOString() }));
if (SO.length) {   // só os indicadores pedidos, só onde o dia ainda não tem valor; o resto da linha gravada fica como está
  const rx = await fetch(`${SB}/rest/v1/gav_diario?dia=eq.${dia}&select=unidade,dados`, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
  const ant = Object.fromEntries((rx.ok ? await rx.json() : []).map(x => [x.unidade, x.dados || {}]));
  let n = 0;
  linhas = linhas.map(l => { const d = JSON.parse(JSON.stringify(ant[l.unidade] || { score: null, ind: {} })); d.ind = d.ind || {};
    SO.forEach(k => { const nv = l.dados.ind && l.dados.ind[k]; if (nv && nv.v != null && (FORCAR || !d.ind[k] || d.ind[k].v == null)) { d.ind[k] = nv; n++; } });
    /* 'cards' no GAV_SO: completa os cards das visões (MoM · YTD · Evol. dos cards por projeto, contadores e descontos; Renan,
       21/12/2026: "Sem dados?" · "Use a lógica" · "em todos"). Num dia passado (GAV_HIST) a página é montada com as bases e o
       relógio daquele dia (ver a rota acima), então todas as visões entram. */
    if (SO.includes('cards')) { const nc = l.dados.cards || {}; d.cards = d.cards || {};
      Object.keys(nc).forEach(k => { if (FORCAR || d.cards[k] == null) { d.cards[k] = nc[k]; n++; } }); }
    if (FORCAR && SO.includes('pv') && d.score != null) { const ks = ['sv', 'se', 'cf', 'pv', 'al', 'os', 'dp', 'af', 'mm', 'ca'], vs = ks.map(k => d.ind[k] && d.ind[k].v).filter(v => v != null && isFinite(v)); if (vs.length) d.score = Math.round(vs.reduce((a, b) => a + b, 0) / vs.length * 10) / 10; }
    return { ...l, dados: d }; });
  console.log(`só ${SO.join(',')}: ${n} valor(es) novo(s) em ${dia}${HIST ? ' (exportação do Ginfo do dia)' : ''}`);
}
for (const l of linhas) {
  // o log do Actions é público: só quais indicadores vieram com valor, nunca o valor
  const i = l.dados.ind, com = Object.keys(i).filter(k => i[k].v != null), sem = Object.keys(i).filter(k => i[k].v == null);
  console.log(`${l.unidade.padEnd(10)} score ${l.dados.score == null ? 'sem' : 'ok'} · ${com.length} com valor (${com.join(' ')})${sem.length ? ' · sem valor: ' + sem.join(' ') : ''}`);
}
if (SECO) console.log(`seco: ${linhas.length} unidades, nada gravado`);
else {
  const res = await fetch(`${SB}/rest/v1/gav_diario?on_conflict=dia,unidade`, { method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(linhas) });
  if (!res.ok) { console.log(`::error::gav_diario não gravou: ${res.status} ${(await res.text()).slice(0, 200)}`); await nav.close(); srv.close(); process.exit(1); }
  console.log(`gravado: ${linhas.length} unidades em ${dia}`);
}
await nav.close(); srv.close();
