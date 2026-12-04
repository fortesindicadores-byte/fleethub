// Teste da visão Árvore do Custo do /arvores/ no Chromium, com o banco, o FT e a aba dublados
// e números conhecidos. Uso: SBJS=<supabase-js UMD> [SHOT_DIR=…] node scripts/arvores-custo-teste.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import fs from 'node:fs'; import path from 'node:path';
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SBJS = process.env.SBJS || '', SHOT = process.env.SHOT_DIR || '';
if (!SBJS) { console.error('SBJS = caminho do supabase-js UMD'); process.exit(2); }
const srv = createServer((q, r) => { const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0]));
  try { const b = fs.readFileSync(f.endsWith('/') ? f + 'index.html' : f); r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(b); } catch (e) { r.writeHead(404); r.end(); } });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const BASE = 'http://127.0.0.1:' + srv.address().port;

// ── DRE: out/26 e set/26 (Terceiros fica fora do recorte) ──
const dre = (vig, nv3, real, orc, rem = orc) => ({ vigencia: vig.slice(5, 7) + '/' + vig.slice(0, 4), vigencia_orig: vig, nivel_3: nv3, realizado: real, orcado: orc, remunerado: rem, linha: 1 });
const REC = [dre('2026-10-01', 'ROTA - CGR', 3000000, 2900000, 3100000), dre('2026-10-01', 'APOIO - CBA', 1000000, 1000000), dre('2026-10-01', 'AUTO SERVIÇO - GOI', 400000, 400000),
  dre('2026-10-01', 'TERCEIROS - BLC', 500000, 500000), dre('2026-09-01', 'ROTA - CGR', 2800000, 2800000)];
const EBD = [dre('2026-10-01', 'ROTA - CGR', 800000, 700000, 850000), dre('2026-10-01', 'APOIO - CBA', 200000, 200000), dre('2026-10-01', 'AUTO SERVIÇO - GOI', 70000, 70000),
  dre('2026-10-01', 'TERCEIROS - BLC', 90000, 90000), dre('2026-09-01', 'ROTA - CGR', 700000, 700000)];
// aba Frota do DRE (despesa negativa): CGR Rota out/26 · R$/km rem. = (30 + 10 + 2 mil) ÷ 20.700 km
const fr = (nv3, conta, real, orc, rem) => ({ vigencia: '10/2026', vigencia_orig: '2026-10-01', nivel_3: nv3, conta_gerencial: conta, realizado: real, orcado: orc, remunerado: rem, linha: 1 });
const FRT = [fr('ROTA - CGR', 'Combustíveis Veículos e Equipamentos', -33000, -31000, -30000), fr('ROTA - CGR', 'Manutenção de Veículos e Equipamentos', -9000, -10000, -10000),
  fr('ROTA - CGR', 'Pneus Novos', -2500, -2000, -2000), fr('ROTA - CGR', 'Seguro de Veículos e Equipamentos', -1000, -1000, -1000),
  fr('ROTA - CGR', 'Lavação de Veículos', -600, -500, -500)];
const DG = [{ ano: 2026, mes: 10, cod_dre: '351', projeto: 'Rota - CGR', realizado: -180000 }, { ano: 2026, mes: 10, cod_dre: '351', projeto: 'Apoio - CBA', realizado: -4000 },
  { ano: 2026, mes: 10, cod_dre: '351', projeto: 'Auto Serviço - GOI', realizado: -10000 }];
// ── FT: capital (serial do Excel: 45566 = 01/10/2024 · 42370 = 01/01/2016 · 45931 = 01/10/2025 · 45945 = 15/10/2026 (aprox.)) ──
const serial = d => Math.round((Date.UTC(...d) - Date.UTC(1899, 11, 30)) / 864e5);
const CAM = ['Unidade - Nome', 'Placa', 'Ativo', 'Data de Entrada', 'Valor de Compra Cavalo', 'Valor de Compra Carroceria', 'Manutenção R$/KM', 'manutencaoVidaMeses', 'freeMaintenance'];
const LAY = [], LIN = [];
for (const m of [9, 10]) {
  LAY.push({ canal: 'ROTA', tabela: 'Caminhao', vigencia: `ROTA_2_${m}_2026`, colunas: CAM });
  LIN.push({ canal: 'ROTA', tabela: 'Caminhao', vigencia: `ROTA_2_${m}_2026`, unidade: 'CDD RIO DE JANEIRO', dados: ['CDD RIO DE JANEIRO', 'AAA1A11', true, serial([2024, 9, 1]), 4000000, 1000000, 0.4, 25, 6] });
  LIN.push({ canal: 'ROTA', tabela: 'Caminhao', vigencia: `ROTA_2_${m}_2026`, unidade: 'CDD RIO DE JANEIRO', dados: ['CDD RIO DE JANEIRO', 'BBB2B22', false, serial([2016, 0, 1]), 3000000, 0, 0, 120, 6] });
}
LAY.push({ canal: 'ARMAZEM', tabela: 'EmpilhadeiraApoio', vigencia: 'ARMAZEM_1_10_2026', colunas: ['Unidade - Nome', 'chassi', 'ativoParado', 'mesanoEntrada', 'valorCompraNf', 'implementoValorImplemento'] });
LIN.push({ canal: 'ARMAZEM', tabela: 'EmpilhadeiraApoio', vigencia: 'ARMAZEM_1_10_2026', unidade: 'CUIABA', dados: ['CUIABA', 'X1', true, serial([2025, 9, 1]), 1000000, 0] });
LAY.push({ canal: 'AS', tabela: 'CaminhaoAS', vigencia: 'AS_2_10_2026', colunas: CAM });
LIN.push({ canal: 'AS', tabela: 'CaminhaoAS', vigencia: 'AS_2_10_2026', unidade: 'CDD GOIANIA', dados: ['CDD GOIANIA', 'CCC3C33', true, serial([2026, 9, 15]), 2000000, 0, 0, 1, 6] });
// parâmetros do FT para a revisão (km mensal da 1ª viagem: 2500 na 1ª quinzena, 2625 na 2ª)
for (const q of [1, 2]) {
  LAY.push({ canal: 'ROTA', tabela: 'ParametrosGeraisRota', vigencia: `ROTA_${q}_10_2026`, ano: 2026, colunas: ['Unidade - Nome', 'KM Mensal Primeira Viagem', 'kmMensalRemuneradoVan'] });
  LIN.push({ canal: 'ROTA', tabela: 'ParametrosGeraisRota', vigencia: `ROTA_${q}_10_2026`, ano: 2026, unidade: 'CDD RIO DE JANEIRO', dados: ['CDD RIO DE JANEIRO', q === 1 ? 2500 : 2625, 0] });
}
// ── aba Dispersão de km: CGR Rota out/26 ──
const L = (m, pc) => { const c = Array.from({ length: 33 }, () => null); c[0] = { v: `Date(2026,${m - 1},1)` }; c[14] = { v: pc };
  c[21] = { v: 10 }; c[22] = { v: 200 }; c[23] = { v: 100 }; c[25] = { v: 10 }; c[27] = { v: 300 }; c[28] = { v: 5 }; c[30] = { v: 400 }; c[31] = { v: 20700 }; c[32] = { v: 22000 }; return { c }; };
// Van de CGR em out/26: 2 ativos · 40 mapas × 50 km = 2.000 km rem · 2.600 rodados (+600)
const V = (m, pc) => { const c = Array.from({ length: 33 }, () => null); c[0] = { v: `Date(2026,${m - 1},1)` }; c[14] = { v: pc };
  c[21] = { v: 2 }; c[22] = { v: 40 }; c[23] = { v: 50 }; c[31] = { v: 2000 }; c[32] = { v: 2600 }; return { c }; };
const ABA = { status: 'ok', table: { cols: Array.from({ length: 33 }, (_, i) => ({ id: 'c' + i, label: '' })), rows: [L(10, 'ROTA - CGR'), L(9, 'ROTA - CGR'), V(10, 'ROTA (VAN) - CGR')] } };
// km rodado por placa (aba Km/L do consumo): a abertura por placa
const K1 = (projeto, placa, km, lit, tot, med, mod) => ({ vigencia: '10/2026', projeto, placa, modelo: 'VW', tipo_combustivel: 'DIESEL S10', km_rodado_horas_trabalhadas: km, qtd_total_de_litros: lit, totas_rs: tot, km_l_rem_medio: med, km_l_rem_modelo: mod });
const KML = [K1('ROTA - CGR', 'AAA1011', 12000, 4000, 24000, 3.2, 3.0), K1('ROTA - CGR', 'BBB2B22', 10000, 3500, 21700, 3.4, 3.4), K1('VAN - CGR', 'VAN0A01', 2600, 520, 3120, 6, 6)];
const RSL = [{ unidade_benner: 'ROTA - CGR', vigencia_data_3: '2026-10-01', precooperadora: 5.8, precoanp: 6.0, tipocombustivelshared: 'tipoCombustivel: DIESEL S10' }];
const FTM = [{ operacao: 'ROTA', unidade: 'CGR', vigencia: '2026-10', comb: 28000, manut: 9500, pneu: 1800, seguro: 900, km_teto: 25000 }];
const CARTA = [['Motor', 3000, 'Oficina A'], ['Freios', 1000, 'Oficina B'], ['Motor', 500, 'Oficina A']].map(([grupo, valor, fornecedor], i) => ({ id: i + 1, unidade: 'CGR', vigencia: '2026-10', projeto: 'ROTA', conta: 'Manutenção de Veículos e Equipamentos', grupo, valor, fornecedor, equipamento: 'AAA1A11', nf: i < 2 ? 'NF' + i : '', rc: 'RC', oc: 'OC', data: '2026-10-05', created_at: '2026-10-05' }));
CARTA.push({ id: 9, unidade: 'CGR', vigencia: '2026-10', projeto: 'ROTA', conta: 'Lavação de Veículos', grupo: 'Lavação', valor: 600, fornecedor: 'Lava Já', equipamento: 'AAA1A11', nf: 'NF9', rc: 'RC', oc: 'OC', data: '2026-10-06', created_at: '2026-10-06' });
const ANOM = [{ ym: '2026-10', unidade: 'CGR', projeto: 'ROTA - CGR', situacao: 'erro', impacto_rs: 800, impacto_l: 130 }, { ym: '2026-10', unidade: 'CGR', projeto: 'ROTA - CGR', situacao: 'ajustado', impacto_rs: 200, impacto_l: 30 }];
const GEROT = `window.GerotBase={FIL2COD:{'CDD RIO DE JANEIRO':'CGR','CDD GOIANIA':'GNA'},load:async()=>[
  {field:'sla',unit:'CDD RIO DE JANEIRO',vig:'10/2026',real:60,meta:75},{field:'prev',unit:'CDD RIO DE JANEIRO',vig:'10/2026',real:90,meta:100},
  {field:'disp',unit:'CDD RIO DE JANEIRO',vig:'10/2026',real:96,meta:95},{field:'mttr',unit:'CDD RIO DE JANEIRO',vig:'10/2026',real:36000,meta:28800},
  {field:'pneus',unit:'CDD RIO DE JANEIRO',vig:'10/2026',real:97,meta:100}]};`;

// ── Seara (Anhanguera): DRE em "DISTRIBUIÇÃO URBANA - ANG" e as abas da Seara pelo gviz ──
const SEA_REC = [dre('2026-10-01', 'DISTRIBUIÇÃO URBANA - ANG', 500000, 500000)], SEA_EBD = [dre('2026-10-01', 'DISTRIBUIÇÃO URBANA - ANG', 100000, 100000)];
const SEA_FRT = [fr('DISTRIBUIÇÃO URBANA - ANG', 'Combustíveis Veículos e Equipamentos', -12000, -11000, -10000), fr('DISTRIBUIÇÃO URBANA - ANG', 'Manutenção de Veículos e Equipamentos', -3000, -2500, -2500),
  fr('DISTRIBUIÇÃO URBANA - ANG', 'Pneus Novos', -800, -1000, -1000)];
const gv = (cols, rows) => ({ status: 'ok', table: { cols: cols.map((l, i) => ({ id: 'c' + i, label: l })), rows: rows.map(r => ({ c: r.map(v => v == null ? null : { v }) })) } });
const BREM_COLS = ['Vigencia', 'CnpjUnidade', 'NomeUnidade', 'Placa', 'Chassi', 'ModeloVeiculo', 'CapacidadeCarga', 'TipoEquipamento', 'EmpresaLocadora', 'Aluguel', 'Ravex', 'Manobrista', 'Custo Fixo', 'TotalReaisPorKm', 'ReaisPorKm', 'KmPorLitro',
  'TipoCombustivel', 'PrecoDiesel', 'PrecoArla', 'ReaisPorKmDiesel', 'ReaisPorKmArla', 'ReaisPorKmManuteção', 'TipoPneu', 'QuantidadePneus', 'Preco', 'QuantidadeRecapagens', 'PrecoRecapagem', 'VidaUtilPneu', 'VidaUtilRecapagem',
  'ReaisPorKmPneu', 'ReaisPorKmRecapagem', 'ReaisPorKmLubrificante', 'QuantidadeLavagens', 'PrecoLavagem', 'KmLavagem', 'ReaisPorKmLavagem'];
const brem = placa => { const r = BREM_COLS.map(() => null); r[0] = 'Date(2026,9,1)'; r[3] = placa; r[5] = 'VW 11.180'; r[15] = 4; r[17] = 7; r[19] = 1.75; r[20] = 0.05; r[21] = 0.40; r[29] = 0.10; r[30] = 0.05; r[31] = 0.02; r[35] = 0.03; return r; };
const comb = (placa, km, lit, tot) => [null, 'CONLOG', 'SEARA', 'ANHANGUERA', placa, 'outubro', 2026, 'VW 11.180', 'DIESEL S10', 'TOCO', km, lit, tot / lit, tot];
const seaGviz = u => { const q = new URL(u).searchParams, tq = q.get('tq') || '';
  if (/sum\(C\)/.test(tq)) return gv(['Vigência', 'sum CT-e'], [['10/2026', 50]]);
  if (q.get('sheet') === 'Remunerado') return gv(['Vigência', 'Placa', 'KM'], [['10/2026', 'SEA1A11', 3000], ['10/2026', 'SEA2B22', 2000]]);
  if (q.get('gid') === '1982300845') return gv(['Pode começa', 'Empresa', 'Projeto', 'Unidade', 'Placa', 'Mês Inicio OS', 'Ano Inicio OS', 'Modelo', 'Tipo Combustivel', 'Tipo Veiculo', 'KM Rodado / Horas trabalhadas', 'QTD Total de Litros', 'Valor Médio Litro', 'TOTAS R$'],
    [comb('SEA1A11', 3300, 900, 6300), comb('SEA2B22', 2200, 500, 3400)]);
  return gv(BREM_COLS, [brem('SEA1A11'), brem('SEA2B22')]); };
const filtraBase = (rows, q) => rows.filter(r => [...q.entries()].every(([k, v]) => {
  if (['select', 'order', 'offset', 'limit'].includes(k) || !(k in (rows[0] || {})) && !['ano'].includes(k)) return true;
  const val = String(r[k] ?? ''); const [op, ...rest] = v.split('.'); const arg = rest.join('.');
  if (op === 'eq') return val === arg; if (op === 'in') return arg.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, '')).includes(val);
  if (op === 'gte') return val >= arg; return true; }));
const filtra = (rows, q) => filtraBase(rows, q);

const nav = await chromium.launch({ executablePath: process.env.PW_CHROME || '/opt/pw-browsers/chromium' });
let ok = 0, fa = 0; const af = (n, c, d = '') => { if (c) ok++; else { fa++; console.log('FALHA', n, d); } };
for (const [w, h, tema, sea] of [[1366, 768, 'dark'], [1920, 1080, 'light'], [1600, 900, 'dark', true]]) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join(' ')));
  await pg.route(/fonts\.g/, r => r.fulfill({ status: 200, body: '', contentType: 'text/css' }));
  await pg.route(/cdn\.jsdelivr\.net/, r => r.fulfill({ status: 200, body: '', contentType: 'application/javascript' }));
  await pg.route(/supabase-js@2/, r => r.fulfill({ status: 200, body: fs.readFileSync(SBJS, 'utf8'), contentType: 'application/javascript' }));
  await pg.route(/assets\/(gviz-cache|build-check)\.js/, r => r.fulfill({ status: 200, body: '', contentType: 'application/javascript' }));
  await pg.route(/assets\/gerot-base\.js/, r => r.fulfill({ status: 200, body: GEROT, contentType: 'application/javascript' }));
  await pg.route(/api\.bcb\.gov\.br/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ data: '01/10/2026', valor: '4,50' }]) }));
  await pg.route(/docs\.google\.com/, r => { const u = r.request().url(), eSea = /1Rlwc0MZiupQI38gSN8VyBq/.test(u);
    r.fulfill({ status: 200, contentType: 'application/javascript', body: `google.visualization.Query.setResponse(${JSON.stringify(eSea ? (sea ? seaGviz(u) : gv([], [])) : ABA)})` }); });
  await pg.route(/supabase\.co/, async r => {
    const u = new URL(r.request().url()), p = u.pathname, json = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) });
    if (p.endsWith('/auth/v1/user')) return json({ id: 'u1', email: 'x@conlogsa.com.br' });
    if (p.includes('/rest/v1/fca_profiles')) return json({ is_admin: true });
    const t = p.split('/rest/v1/')[1]; if (+(u.searchParams.get('offset') || 0) > 0) return json([]);
    const T = { sh_dre_receita: sea ? REC.concat(SEA_REC) : REC, sh_dre_ebitda: sea ? EBD.concat(SEA_EBD) : EBD, sh_dre_frota: sea ? FRT.concat(SEA_FRT) : FRT, dre_gerencial: DG, ft_layout: LAY, ft_linha: LIN, sh_consumo_km_litro: KML,
      sh_consumo_rs_litro: RSL, ft_rem_mes: FTM, carta_custos: CARTA, comb_anomalia: ANOM };
    return json(T[t] ? filtra(T[t], u.searchParams) : []);
  });
  await pg.addInitScript(t0 => { sessionStorage.setItem('gem_hub', '1'); localStorage.setItem('bi_theme', t0);
    localStorage.setItem('sb-lozwipoeacpvplgkrxkq-auth-token', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: 'u1', email: 'x@conlogsa.com.br', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } })); localStorage.setItem('gem_perfil_u1', JSON.stringify({ is_admin: true })); }, tema);
  await pg.goto(BASE + '/arvores/index.html?estilo=' + (process.env.ESTILO || 'classico'), { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => /Freightech/.test(document.getElementById('titSub').textContent), null, { timeout: 20000 }).catch(() => {});
  const um = w === 1366;
  // tudo aberto até o fim do combustível e da manutenção
  const abre = ids => pg.evaluate(ids0 => { ids0.forEach(i => CT_AB.add(i)); setVw('custo'); }, ids);
  const espera = () => pg.waitForFunction(() => !/carregando/.test(document.getElementById('titSub').textContent) && document.querySelectorAll('#arv-custo .tn').length > 2, null, { timeout: 15000 }).catch(() => {});
  await pg.evaluate(() => { CT_AB.clear(); CT_AB.add('tot'); setVw('custo'); }); await espera(); await pg.waitForTimeout(500);
  const nos = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#arv-custo .tn')].map(n => [n._no.id || n._no.t, { t: n._no.t, v: n.querySelector('.tn-v>span').textContent, cls: n.className,
    // nó com gap (30/11/2026): impacto em data-imp e subtítulo/linhas na dica (title, "rótulo: valor" por linha); nó sem gap segue com .tn-s e a tabela
    g: [...n.querySelectorAll('.tn-g b')].map(b => b.textContent), i: n.dataset.imp || '', rows: [...n.querySelectorAll('table:not(.tn-bot) td')].map(t => t.textContent).join('|') || (n.title || '').split('\n').filter(l => /: /.test(l)).map(l => l.replace(/: /, '|')).join('|'), s: (n.querySelector('.tn-s') || {}).textContent || (n.title || '').split('\n')[0] || '', bot: [...n.querySelectorAll('table.tn-bot td')].map(t => t.textContent).join('|'), bt: [...n.querySelectorAll('.tn-bt')].map(t => t.textContent).join('|') }])));
  let N = await nos(); if (um) console.log(JSON.stringify(Object.keys(N)));
  if (sea) {
    // Anhanguera: entra no custo e no km, fica fora do ROIC
    af('Seara: o custo total soma a Anhanguera (46,1 + 15,8 = R$ 62 mil)', N.tot && N.tot.v === 'R$ 62 mil' && /Pago FT e Seara/.test(N.tot.rows), JSON.stringify(N.tot));
    af('Seara: ROIC não muda com a Seara (sem capital no FT)', await pg.evaluate(() => { const a = roicDe(['2026-10'], () => true), b = roicDe(['2026-10'], op => op !== 'SEA'); return a.rec === b.rec && a.cap === b.cap && a.rec === 4400000; }));
    await pg.evaluate(() => { const w = document.getElementById('ms-op'); w._sel.clear(); w._sel.add('SEA'); w._render(''); render(); }); await espera(); await pg.waitForTimeout(400);
    await abre(['p:C', 'c:COMB', 'c:COMB|rk', 'c:COMB|rk|rsl', 'c:COMB|rk|kml', 'c:COMB|km', 'c:COMB|km|rem', 'p:M', 'c:MANV', 'c:MANV|rk', 'p:P']); await espera(); await pg.waitForTimeout(500); N = await nos();
    if (process.env.VER) console.log(JSON.stringify(Object.fromEntries(Object.entries(N).map(([k, x]) => [k, [x.v, x.g.join(' '), x.i, x.rows]])), null, 1));
    af('Seara só: custo R$ 16 mil, rem R$ 14 mil, pago pela tabela R$ 12.000', N.tot && N.tot.v === 'R$ 16 mil' && /Pago Seara \(tabela\)\|R\$ 12 mil/.test(N.tot.rows), JSON.stringify(N.tot));
    af('Seara: diesel R$ 12 mil contra R$ 10 mil e pago R$ 9.000', N['c:COMB'] && N['c:COMB'].v === 'R$ 12 mil' && /Pago Seara \(tabela\)\|R\$ 9\.000/.test(N['c:COMB'].rows), JSON.stringify(N['c:COMB']));
    af('Seara: km 5.500 rodados contra 5.000 remunerados', N['c:COMB|km'] && /5\.500/.test(N['c:COMB|km'].v) && N['c:COMB|km'].g[0] === '5.000', JSON.stringify(N['c:COMB|km']));
    af('Seara: o km remunerado abre nos CT-es (50 CT-es, 100 km cada)', N['c:COMB|km|sea'] && /CT-es\|50\|Km por CT-e\|100,0/.test(N['c:COMB|km|sea'].rows), JSON.stringify(N['c:COMB|km|sea']));
    const sk = await pg.evaluate(() => { const g = i => [...document.querySelectorAll('#arv-custo .tn')].find(x => x._no.id === i)._no.g.imp; return g('c:COMB|km') + g('c:COMB|rk'); });
    af('Seara: volume + taxa = ▲ do diesel (−2.000)', Math.abs(sk + 2000) < 0.01, sk);
    const B = await pg.evaluate(() => ctCombAgg(['2026-10'], (op, u) => op === 'SEA'));
    af('Seara: Km/L 3,93 contra 4,00 e R$/L 6,93 contra 7,00', B && Math.abs(B.kmLReal - 5500 / 1400) < 1e-6 && Math.abs(B.kmLRem - 4) < 1e-6 && Math.abs(B.rsLRem - 7) < 1e-6 && Math.abs(B.rsLReal - 9700 / 1400) < 1e-6, JSON.stringify(B));
    af('Seara: preço −100 e eficiência +173 (25 L a R$ 6,93)', B && Math.abs(B.preco + 100) < 0.01 && Math.abs(B.efic - 25 * 9700 / 1400) < 0.01, JSON.stringify(B));
    af('Seara: manutenção com o R$/km da tabela (0,42)', N['c:MANV|rk|ftp'] && /tabela da Seara/.test(N['c:MANV|rk|ftp'].t) && N['c:MANV|rk|ftp'].v === 'R$ 0,42', JSON.stringify(N['c:MANV|rk|ftp']));
    af('Seara: pneus com o pago da tabela (R$ 750)', N['p:P'] && /Pago Seara \(tabela\)\|R\$ 750/.test(N['p:P'].rows), JSON.stringify(N['p:P']));
    // até o ROIC a Seara sai
    await pg.evaluate(() => { const w = document.getElementById('ms-op'); w._sel.clear(); w._render(''); render(); }); await espera();
    await pg.click('#ct-roic'); await pg.waitForTimeout(500); N = await nos();
    af('Seara: até o ROIC o custo volta a R$ 46 mil e o subtítulo avisa', N.tot && N.tot.v === 'R$ 46 mil' && /Seara fora do caminho até o ROIC/.test(await pg.evaluate(() => document.getElementById('titSub').textContent)), JSON.stringify(N.tot));
    await pg.click('#ct-roic'); await pg.waitForTimeout(300);
    // árvore de km: a Seara entra com os CT-es
    await pg.evaluate(() => setVw('km')); await pg.waitForFunction(() => document.querySelectorAll('#arv-km .tn').length > 3, null, { timeout: 15000 }).catch(() => {});
    const km = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#arv-km .tn')].map(n => [n._no.t, n.querySelector('.tn-v>span').textContent])));
    af('Seara na Árvore de Km: 5.000 km dos CT-es e a dispersão soma a Anhanguera', km['Seara · km dos CT-es'] === '5.000 km' && /2\.400|\+2\.400/.test(km['Dispersão de km']), JSON.stringify(km));
    af('Seara: sem erro na página', !errs.length, errs.join(' | '));
    if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'custo-seara.png') });
    await ctx.close(); continue;
  }
  af('abre no custo total com os 4 pacotes', N.tot && N['p:C'] && N['p:M'] && N['p:P'] && N['p:O'] && Object.keys(N).length === 5, JSON.stringify(Object.keys(N)));
  af('custo total R$ 46 mil contra o remunerado R$ 44 mil (▲ +2.600)', N.tot && N.tot.v === 'R$ 46 mil' && N.tot.g[0] === 'R$ 44 mil' && N.tot.g[1] === 'R$ 2.600' && /gap\b/.test(N.tot.cls), JSON.stringify(N.tot));
  const ftTot = await pg.evaluate(() => ctFT(['2026-10'], () => true, ['comb', 'manut', 'carroc', 'pneu', 'lavagem_var', 'lavagem', 'seguro', 'ipva'])); if (um) console.log('FT', ftTot);
  af('FT ao lado do custo total: R$ 33.440', N.tot && /Pago FT \(reconstr\.\)\|R\$ 33 mil\|Real − FT\|\+R\$ 13 mil/.test(N.tot.rows) && Math.abs(await pg.evaluate(() => ctFT(['2026-10'], () => true, ['comb', 'manut', 'carroc', 'pneu', 'lavagem_var', 'lavagem', 'seguro', 'ipva'])) - 33440.4) < 0.5, N.tot && N.tot.rows);
  af('subtítulo diz a referência', /referência: remunerado, com o FT ao lado/.test(await pg.evaluate(() => document.getElementById('titSub').textContent)), await pg.evaluate(() => document.getElementById('titSub').textContent));
  // clique abre o pacote
  const clica = async (id, sel) => { const c = await pg.evaluate(([i, s]) => { const n = [...document.querySelectorAll('#arv-custo .tn')].find(x => x._no.id === i); const e = s ? n.querySelector(s) : n; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(10, r.height / 2) }; }, [id, sel]); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(250); };
  await clica('p:C', '.tn-x'); await pg.waitForTimeout(300); N = await nos();
  af('clique no pacote abre as contas', N['c:COMB'] && N['c:COMB'].v === 'R$ 33 mil', JSON.stringify(Object.keys(N)));
  af('conta diesel: rem R$ 30.000 · ▲ +R$ 3.000 · FT R$ 23.184', N['c:COMB'] && N['c:COMB'].g.slice(0, 3).join('|') === 'R$ 30 mil|R$ 3.000|10,0%' && /Pago FT \(reconstr\.\)\|R\$ 23 mil\|Real com o Arla − FT\|\+R\$ 9.816/.test(N['c:COMB'].rows), JSON.stringify(N['c:COMB']));
  await clica('p:C', '.tn-x'); await pg.waitForTimeout(300); N = await nos(); af('clique de novo recolhe', !N['c:COMB'], JSON.stringify(Object.keys(N)));
  // com zoom, abrir e recolher mantém a escala e o nó clicado no mesmo lugar
  const vista = () => pg.evaluate(() => { const tw = document.querySelector('#arv-custo .tw'), m = /scale\(([\d.]+)\)/.exec(tw.style.transform);
    const n = [...document.querySelectorAll('#arv-custo .tn')].find(x => x._no.id === 'p:C').getBoundingClientRect(); return { s: +m[1], x: Math.round(n.left), y: Math.round(n.top + n.height / 2) }; });
  const fit0 = await vista();
  await pg.click('#arv-custo .arv-zoom [data-z="+"]'); await pg.click('#arv-custo .arv-zoom [data-z="+"]'); await pg.waitForTimeout(150);
  const z0 = await vista(); await clica('p:C', '.tn-x'); await pg.waitForTimeout(300); const z1 = await vista();
  af('com zoom, abrir o + mantém a escala e o nó no lugar', Math.abs(z1.s - z0.s) < 1e-6 && Math.abs(z1.x - z0.x) <= 1 && Math.abs(z1.y - z0.y) <= 1 && z0.s > fit0.s * 1.5, JSON.stringify({ fit0, z0, z1 }));
  await clica('p:C', '.tn-x'); await pg.waitForTimeout(300); const z2 = await vista();
  af('com zoom, recolher também mantém', Math.abs(z2.s - z0.s) < 1e-6 && Math.abs(z2.x - z0.x) <= 1 && Math.abs(z2.y - z0.y) <= 1, JSON.stringify({ z0, z2 }));
  await pg.click('#arv-custo .arv-zoom [data-z="0"]'); await pg.waitForTimeout(150);
  await clica('p:C', '.tn-x'); await pg.waitForTimeout(300); const f1 = await vista(); await clica('p:C', '.tn-x'); await pg.waitForTimeout(300);
  af('sem zoom (Ajustar), abrir volta a caber inteira', Math.abs(f1.s - fit0.s) > 1e-6 || f1.s <= fit0.s + 1e-6, JSON.stringify({ fit0, f1 }));
  // Abrir tudo e Recolher, no canto do zoom
  await pg.click('#arv-custo .arv-zoom [data-x="tudo"]'); await espera(); await pg.waitForTimeout(500); N = await nos();
  af('Abrir tudo abre todos os nós', N['c:COMB|rk|kml|anom'] && N['c:MANV|rk|ind|resp|sla'] && Object.keys(N).length > 50, Object.keys(N).length);
  { const k = Object.keys(N).find(x => /\|ind\|prev\|prev$/.test(x)); af('indicador fora da meta mostra as piores unidades dentro do card', k && /Piores unidades/.test(N[k].bt) && /CGR/.test(N[k].bot) && /meta/.test(N[k].bot), k ? JSON.stringify(N[k]) : ''); }
  af('Abrir tudo cabe a árvore inteira na tela', await pg.evaluate(() => { const a = document.getElementById('arv-custo').getBoundingClientRect(); return [...document.querySelectorAll('#arv-custo .tn')].every(n => { const r = n.getBoundingClientRect(); return r.top >= a.top - 1 && r.bottom <= a.bottom + 1; }); }));
  await pg.click('#arv-custo .arv-zoom [data-x="nada"]'); await pg.waitForTimeout(500); N = await nos();
  af('Recolher volta ao custo total com os pacotes', Object.keys(N).length === 5 && N['p:C'], JSON.stringify(Object.keys(N)));
  await clica('p:C', '.tn-x'); await pg.waitForTimeout(300);
  af('o que está aberto não fica guardado no navegador', await pg.evaluate(() => localStorage.getItem('arvores_ct_abertos') === null));
  // combustível aberto até o fim
  await abre(['p:C', 'c:COMB', 'c:COMB|rk', 'c:COMB|rk|rsl', 'c:COMB|rk|kml', 'c:COMB|km']); await espera(); await pg.waitForTimeout(400); N = await nos();
  if (um) console.log(JSON.stringify(Object.fromEntries(Object.entries(N).filter(([k]) => /^c:COMB/.test(k)).map(([k, x]) => [k, [x.v, x.g.join(' '), x.i]]))));
  const km = N['c:COMB|km'], rk = N['c:COMB|rk'];
  af('Km: volume -R$ 2.511/mês', km && /-R\$ 2\.511\/mês/.test(km.i), km && km.i);
  af('R$/km: taxa -R$ 489/mês', rk && /-R\$ 489\/mês/.test(rk.i), rk && rk.i);
  const soma = await pg.evaluate(() => { const g = i => [...document.querySelectorAll('#arv-custo .tn')].find(x => x._no.id === i)._no.g.imp; return g('c:COMB|km') + g('c:COMB|rk'); });
  af('volume + taxa = ▲ da conta (-3.000)', Math.abs(soma + 3000) < 0.01, soma);
  af('R$/L: preço -R$ 2.304/mês', N['c:COMB|rk|rsl'] && /-R\$ 2\.304\/mês/.test(N['c:COMB|rk|rsl'].i), JSON.stringify(N['c:COMB|rk|rsl']));
  af('Km/L: eficiência -R$ 5.336/mês', N['c:COMB|rk|kml'] && /-R\$ 5\.336\/mês/.test(N['c:COMB|rk|kml'].i), JSON.stringify(N['c:COMB|rk|kml']));
  af('diferença DRE × bases -R$ 7.151', N['c:COMB|rk|dif'] && N['c:COMB|rk|dif'].v === '-R$ 7.151', JSON.stringify(N['c:COMB|rk|dif']));
  af('sem o card Preço pago × ANP', !N['c:COMB|rk|rsl|anp'], '');
  // o Km/L vai direto ao bottom (Renan, 04/12/2026): sem Informações adicionais, Régua do FT e Placas abaixo do modelo; o R$/L sem Informações adicionais
  { const vz = await pg.evaluate(() => [...document.querySelectorAll('#arv-custo .tn table.tn-bot td')].filter(td => td.scrollWidth > td.clientWidth + 1 || td.getBoundingClientRect().right > td.closest('.tn').getBoundingClientRect().right + 1).map(td => td.textContent));
    af('o bottom dentro do card não vaza do card', !vz.length, JSON.stringify(vz.slice(0, 5))); }
  af('Km/L e R$/L sem os cards auxiliares', !N['c:COMB|rk|kml|plab'] && !N['c:COMB|rk|kml|regua'] && !N['c:COMB|rk|kml|inf'] && !N['c:COMB|rk|rsl|inf'], JSON.stringify(Object.keys(N).filter(k => /kml\||rsl\|/.test(k))));
  af('Km/L com o Bottom 5 · R$ e o Bottom 5 · Km/L dentro do card', N['c:COMB|rk|kml'] && /Bottom 5 · R\$/.test(N['c:COMB|rk|kml'].bt) && /Bottom 5 · Km\/L/.test(N['c:COMB|rk|kml'].bt) && /rem\./.test(N['c:COMB|rk|kml'].bot), JSON.stringify(N['c:COMB|rk|kml']));
  // o bottom mora DENTRO do card do indicador final (Renan, 04/12/2026: "Direto pro bottom aqui. sem esses cards auxiliares")
  af('nenhum card de bottom à parte', !Object.keys(N).some(k => /\|bot2?$/.test(k)), JSON.stringify(Object.keys(N).filter(k => /\|bot2?$/.test(k))));
  af('o R$/L mostra o Bottom 5 · R$ dentro do card, com as placas em R$', N['c:COMB|rk|rsl'] && /Bottom 5 · R\$/.test(N['c:COMB|rk|rsl'].bt) && /\+R\$/.test(N['c:COMB|rk|rsl'].bot), JSON.stringify(N['c:COMB|rk|rsl']));
  { const kb = Object.keys(N).filter(k => /^c:COMB\|rk\|kml/.test(k) && N[k].bt); af('o galho do Km/L mostra o bottom dentro do card', kb.length > 0, JSON.stringify(kb)); }
  af('Km remunerado e o Km não ganham bottom (só o fim do galho)', !N['c:COMB|km|rem'].bt && !N['c:COMB|km'].bt, '');
  await abre(['p:M','c:LAV','c:LAV|lk','c:LAV|la','c:LAV|lk|rk','c:LAV|la|ra']); await espera(); await pg.waitForTimeout(500); N = await nos();
  af('Lavação: o R$/km mostra o bottom por placa no card', N['c:LAV|lk|rk'] && /AAA1A11/.test(N['c:LAV|lk|rk'].bot), JSON.stringify(N['c:LAV|lk|rk']));
  { const b = await pg.evaluate(() => { const x = ctUniBot('t', ['2026-10'], () => true, ['LAV'], null, 'km'); return x && x.rows.map(r => r.join('|')).join(';'); });
    af('sem placa, o R$/km abre nas unidades e projetos contra nós', /CGR · Rota\|\+R\$/.test(b || ''), b); }
  af('R$/km com os dois bottoms no card: Bottom 5 · R$/km e Bottom 5 · R$ (lavação, nas duas leituras)', ['c:LAV|lk|rk', 'c:LAV|la|ra'].every(k => N[k] && N[k].bt === 'Bottom 5 · R$/km|Bottom 5 · R$' && /R\$ 0,\d\d/.test(N[k].bot)), JSON.stringify(['c:LAV|lk|rk', 'c:LAV|la|ra'].map(k => N[k] && N[k].bt)));
  af('R$/km do diesel não mostra bottom (abre em R$/L e Km/L, que têm os bottoms)', !N['c:COMB|rk'].bt, N['c:COMB|rk'].bt);
  af('Lavação: o R$ por ativo mostra o bottom por placa no card', N['c:LAV|la|ra'] && /AAA1A11/.test(N['c:LAV|la|ra'].bot), JSON.stringify(N['c:LAV|la|ra']));
  af('abastecimento com erro: 1 em aberto', N['c:COMB|rk|kml|anom'] && N['c:COMB|rk|kml|anom'].v === '1 em aberto' && /Ajustadas pelas APIs\|1/.test(N['c:COMB|rk|kml|anom'].rows), JSON.stringify(N['c:COMB|rk|kml|anom']));
  af('km abre na composição (1ª viagem, recarga, noturna)', N['c:COMB|km|rem'] && N['c:COMB|km|real'], JSON.stringify(Object.keys(N).filter(k => /km\|/.test(k))));
  // ⊞ abre a tabela por unidade e projeto
  await clica('c:COMB', '.tn-tab');
  const A = await pg.evaluate(() => ({ on: document.getElementById('ab-ov').classList.contains('on'), t: document.getElementById('ab-t').textContent, th: [...document.querySelectorAll('#ab-tab thead th')].map(x => x.textContent), tr: [...document.querySelectorAll('#ab-tab tbody tr')].map(r => [...r.cells].map(x => x.textContent)) }));
  if (um) console.log(JSON.stringify(A));
  af('⊞ abre a tabela da conta com o FT', A.on && A.t === 'Combustíveis (diesel)' && A.th.includes('Pago FT') && A.tr[0][0] === 'CGR' && A.tr[0][1] === 'Rota' && A.tr[0][3] === 'R$ 33 mil', JSON.stringify(A));
  // a quebra Placa: todo nó que tem dado por placa oferece a opção (Renan, 01/12/2026)
  const lerAb = () => pg.evaluate(() => ({ on: document.getElementById('ab-ov').classList.contains('on'), q: [...document.querySelectorAll('#ab-q .dimb')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')), th: [...document.querySelectorAll('#ab-tab thead th')].map(x => x.textContent), tr: [...document.querySelectorAll('#ab-tab tbody tr')].map(r => [...r.cells].map(x => x.textContent)), pe: document.getElementById('ab-pe').textContent }));
  await pg.click('#ab-q [data-q="placa"]'); await pg.waitForTimeout(250);
  const P1 = await lerAb(); if (um) console.log(JSON.stringify(P1));
  af('Combustíveis: a abertura tem a quebra Placa com as placas do consumo', P1.q.join('|') === 'Unidade e projeto|Unidade|Projeto|Mês|Placa*' && P1.th[0] === 'Placa' && P1.th.includes('R$ abastecido') && P1.tr.length === 3 && P1.tr.some(r => r[0] === 'AAA1011' && r.includes('R$ 24 mil')) && /3 placas/.test(P1.pe), JSON.stringify(P1));
  await pg.click('#ab-q [data-q="up"]'); await pg.waitForTimeout(200);
  af('voltar para Unidade e projeto redesenha a tabela da conta', (await lerAb()).th[0] === 'Unidade', '');
  await pg.waitForTimeout(400);
  const quebraDe = () => pg.evaluate(() => [...document.querySelectorAll('#ab-tab th, #ab-tab td')].filter(c => { const r = document.createRange(); r.selectNodeContents(c); const ys = new Set([...r.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top))); return ys.size > 1; }).map(c => c.textContent));
  const quebra = await quebraDe();
  af('a tabela da abertura não quebra texto nas células depois de trocar a quebra', !quebra.length, JSON.stringify(quebra.slice(0, 8)));
  await pg.keyboard.press('Escape');
  // manutenção: pago × gasto e indicadores
  await abre(['p:M', 'c:MANV', 'c:MANV|rk', 'c:MANV|rk|ftp', 'c:MANV|rk|gas', 'c:MANV|rk|ind', 'c:MANV|rk|ind|prev', 'c:MANV|rk|ind|resp', 'c:MANV|rk|ind|conf']); await espera(); await pg.waitForTimeout(400); N = await nos();
  // nó que só existe por placa (Carta por placa): abre direto na Placa, com o km do ERP casado pela placa em Mercosul
  await clica('c:MANV|rk|gas', '.tn-tab');
  const P2 = await lerAb(); if (um) console.log(JSON.stringify(P2));
  af('Carta por placa: abre só com a quebra Placa, com grupo, fornecedor e o km da placa', P2.on && P2.q.join('|') === 'Placa*' && P2.th.includes('Grupo') && P2.th.includes('Rem.') && P2.th.includes('Impacto') && P2.tr.length === 1 && P2.tr[0][0] === 'AAA1A11' && P2.tr[0].includes('R$ 4.500') && P2.tr[0].includes('Motor') && P2.tr[0].includes('Oficina A') && P2.tr[0].includes('12.000'), JSON.stringify(P2));
  await pg.keyboard.press('Escape');
  await clica('c:MANV|rk', '.tn-tab'); await pg.waitForTimeout(150);
  const P3 = await lerAb();
  await pg.waitForTimeout(400); { const q3 = await quebraDe(); af('R$/km da manutenção: a tabela não quebra texto (aberta depois de outra)', !q3.length, JSON.stringify(q3.slice(0, 8))); }
  af('R$/km da manutenção: Placa entre as quebras, e a escolha anterior (Unidade e projeto) continua', P3.q.join('|') === 'Unidade e projeto*|Unidade|Projeto|Mês|Placa', JSON.stringify(P3.q));
  await pg.keyboard.press('Escape');
  await clica('c:MANV|rk|ftp', '.tn-tab'); await pg.waitForTimeout(150);
  const P4 = await lerAb(); if (um) console.log(JSON.stringify(P4));
  af('R$/km pago (FT): placa a placa com a situação', P4.q.join('|') === 'Placa*' && P4.th.includes('Situação') && P4.tr.length >= 1 && P4.tr.every(r => /Recebe|Carência|Zero/.test(r.join('|'))), JSON.stringify(P4));
  await pg.keyboard.press('Escape');
  if (um) console.log(JSON.stringify(Object.fromEntries(Object.entries(N).filter(([k]) => /^c:MANV/.test(k)).map(([k, x]) => [k, [x.v, x.g.join(' '), x.s]]))));
  af('manutenção abaixo do remunerado fica verde', N['c:MANV'] && /gap-ok/.test(N['c:MANV'].cls), N['c:MANV'] && N['c:MANV'].cls);
  af('FT da manutenção com o contrato: +R$ 1.134', N['c:MANV'] && /Real com o contrato − FT\|\+R\$ 1\.134/.test(N['c:MANV'].rows), N['c:MANV'] && N['c:MANV'].rows);
  af('pago FT por placa: R$ 0,40 e 1 placa recebendo', N['c:MANV|rk|ftp'] && N['c:MANV|rk|ftp'].v === 'R$ 0,40' && /Placas recebendo\|1/.test(N['c:MANV|rk|ftp'].rows), JSON.stringify(N['c:MANV|rk|ftp']));
  af('Carta por grupo: Motor R$ 3.500 (78%)', N['c:MANV|rk|gas'] && /Motor\|R\$ 3\.500 \(78%\)/.test(N['c:MANV|rk|gas'].rows) && /Maior fornecedor/.test(N['c:MANV|rk|gas'].rows) && !N['c:MANV|rk|gas|grp'], JSON.stringify(N['c:MANV|rk|gas']));
  af('SLA 60% contra a meta de 75%', N['c:MANV|rk|ind|resp|sla'] && N['c:MANV|rk|ind|resp|sla'].v === '60,0%' && /sinal/.test(N['c:MANV|rk|ind|resp|sla'].cls) && /gap\b/.test(N['c:MANV|rk|ind|resp|sla'].cls), JSON.stringify(N['c:MANV|rk|ind|resp|sla']));
  af('MTTR em horas (10,0 h)', N['c:MANV|rk|ind|resp|mttr'] && N['c:MANV|rk|ind|resp|mttr'].v === '10,0 h', JSON.stringify(N['c:MANV|rk|ind|resp|mttr']));
  af('ligação com poucos pontos avisa', N['c:MANV|rk|ind|resp|sla'] && /poucos pontos/.test(N['c:MANV|rk|ind|resp|sla'].s), N['c:MANV|rk|ind|resp|sla'] && N['c:MANV|rk|ind|resp|sla'].s);
  af('reincidência: 1 placa-grupo', N['c:MANV|rk|ind|conf|reinc'] && /^1 /.test(N['c:MANV|rk|ind|conf|reinc'].v), JSON.stringify(N['c:MANV|rk|ind|conf|reinc']));
  af('manutenção sem as famílias Frota e Compra, e o pago FT sem os filhos', !N['c:MANV|rk|ind|comp'] && !N['c:MANV|rk|ind|frota'] && !N['c:MANV|rk|ftp|car'] && !!N['c:MANV|rk|ind|conf|idade'], JSON.stringify(Object.keys(N).filter(k => /^c:MANV\|rk\|(ind|ftp)/.test(k))));
  // mista: lavação abre em duas leituras, cada uma fechando o ▲ da conta (−100)
  await abre(['c:LAV', 'c:LAV|lk', 'c:LAV|la']); await espera(); N = await nos();
  const mis = await pg.evaluate(() => { const g = i => { const n = [...document.querySelectorAll('#arv-custo .tn')].find(x => x._no.id === i); return n && n._no.g ? n._no.g.imp : null; };
    return { km: g('c:LAV|lk|km') + g('c:LAV|lk|rk'), at: g('c:LAV|la|ra') }; });
  af('lavação é mista: leitura por km e por ativo', N['c:LAV|lk'] && N['c:LAV|la'] && /lente/.test(N['c:LAV|lk'].cls), JSON.stringify(Object.keys(N).filter(k => /LAV/.test(k))));
  af('leitura por km fecha o ▲ da lavação (−100)', Math.abs(mis.km + 100) < 0.01, JSON.stringify(mis));
  af('leitura por ativo fecha o ▲ da lavação (−100)', Math.abs(mis.at + 100) < 0.01, JSON.stringify(mis));
  // fixo
  await abre(['p:O']); await espera(); N = await nos();
  const seg = Object.keys(N).find(k => /SEGURO/.test(k));
  await abre([seg]); await espera(); N = await nos();
  af('seguro é fixo: ativos e R$ por ativo, FT R$ 900', seg && N[seg + '|at'] && N[seg + '|ra'] && /Pago FT \(reconstr\.\)\|R\$ 900\|Real − FT\|\+R\$ 100/.test(N[seg].rows), JSON.stringify([seg, N[seg]]));
  // comparar com o FT
  await pg.click('#modo-custo [data-ccmp="ft"]'); await pg.waitForTimeout(400); N = await nos();
  af('contra o FT o custo total fica +R$ 13 mil', N.tot && N.tot.g[0] === 'R$ 33 mil' && N.tot.g[1] === 'R$ 13 mil', JSON.stringify(N.tot));
  await pg.click('#modo-custo [data-ccmp="rem"]'); await pg.waitForTimeout(300);
  // expandir até o ROIC
  await pg.click('#ct-roic'); await pg.waitForTimeout(400);
  const raiz = await pg.evaluate(() => document.querySelector('#arv-custo .tn.raiz .tn-t').textContent);
  af('expandir até o ROIC põe o ROIC na raiz', /ROIC anualizado/.test(raiz), raiz);
  await pg.click('#ct-roic'); await pg.waitForTimeout(300);
  const caixa = await pg.evaluate(() => { const a = document.getElementById('arv-custo').getBoundingClientRect(); return [...document.querySelectorAll('#arv-custo .tn')].every(n => { const r = n.getBoundingClientRect(); return r.left >= a.left - 1 && r.right <= a.right + 1 && r.top >= a.top - 1 && r.bottom <= a.bottom + 1; }); });
  af('árvore cabe na área', caixa);
  const enc = await pg.evaluate(() => { const a = document.getElementById('modo-custo').getBoundingClientRect(), z = document.querySelector('#arv-custo .arv-zoom').getBoundingClientRect(); return a.right <= z.left || a.bottom <= z.top; });
  af('a barra de cima não encosta no zoom', enc);
  af('sem rolagem', await pg.evaluate(() => { const v = document.querySelector('.vw.on'); return v.scrollHeight - v.clientHeight; }) <= 1);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, `custo-${w}-${tema}.png`) });
  // clicar no card abre a explicação sem abrir nem recolher o nó; o + segue abrindo (Renan, 03/12/2026: "tire o i. Deixe as informações apenas clicando no card")
  const nAntes = await pg.evaluate(() => document.querySelectorAll('#arv-custo .tn').length);
  af('nó sem o ícone i', await pg.evaluate(() => !document.querySelector('#arv-custo .tn-inf')));
  const ib = await pg.evaluate(() => { const v = document.querySelector('#arv-custo .tn.raiz .tn-v'); const r = v.getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; });
  await pg.mouse.click(ib.x, ib.y); await pg.waitForTimeout(250);
  const pop = await pg.evaluate(() => { const p = document.getElementById('tn-pop'); return p && p.classList.contains('on') ? p.textContent.slice(0, 60) : null; });
  af('clicar no card abre a explicação', !!pop && /Custo total|ROIC/.test(pop), pop);
  af('o clique no card não mexe na árvore', await pg.evaluate(() => document.querySelectorAll('#arv-custo .tn').length) === nAntes);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, `custo-${w}-${tema}-info.png`), clip: { x: Math.max(0, ib.x - 60), y: Math.max(0, ib.y - 160), width: 480, height: 360 } });
  await pg.mouse.click(ib.x, ib.y); await pg.waitForTimeout(200);
  af('clicar de novo no card fecha a explicação', await pg.evaluate(() => !document.getElementById('tn-pop').classList.contains('on')));
  await pg.mouse.click(ib.x, ib.y); await pg.waitForTimeout(200); await pg.mouse.click(5, 5); await pg.waitForTimeout(200);
  af('clicar em qualquer lugar fecha a explicação', await pg.evaluate(() => !document.getElementById('tn-pop').classList.contains('on')));
  await pg.keyboard.press('Escape');
  // balanço de massa: PIR Empurrada out/26, R$ 6.000 em Combustíveis sobre R$ 60 mil de remunerado e 30 mil km
  // → R$/km líquido = (60.000 − 6.000) ÷ 30.000 = 1,80 → 3.333 km de volta ao remunerado (a regra da Árvore de Combustível)
  const bm = await pg.evaluate(() => { const km0 = KM.slice(), fr0 = Object.assign({}, FRN), b0 = CT.bm;
    KM.push({ vig: '2026-10', uni: 'PIR', op: 'EMP', proj: 'EMPURRADA', frota: 30, vPrim: 100, kmPrim: 30000, vRec: 0, kmRec: 0, vNot: 0, kmNot: 0, rem: 30000, real: 33000 });
    FRN['2026-10|EMPURRADA - PIR'] = { 'COMBUSTIVEIS VEICULOS E EQUIPAMENTOS': { rem: 60000 } };
    CT.bm = { '10/2026|EMPURRADA - PIR': { COMBUSTIVEIS: 6000 } }; ctRecompoe(); const r = CT_BM['2026-10|PIR'];
    KM.length = 0; km0.forEach(x => KM.push(x)); Object.keys(FRN).forEach(k => delete FRN[k]); Object.assign(FRN, fr0); CT.bm = b0; ctRecompoe(); return r; });
  af('balanço de massa: 3.333 km a R$ 1,80', bm && Math.abs(bm.km - 3333.33) < 1 && Math.abs(bm.valor - 6000) < 0.01, JSON.stringify(bm));
  // contrato do fabricante por placa: R$/km da placa × o R$/km rem da conta na unidade e projeto, com o impacto (Renan, 03/12/2026)
  // CGR Rota out/26: rem CONT R$ 3.000 dividido com a Van pelo km (20.700 ÷ 22.700) → R$ 2.735,68 ÷ 20.700 km = R$ 0,1322/km;
  // placa AAA1A11 com R$ 3.000 em 10.000 km faturados = R$ 0,30/km → impacto (0,30 − 0,1322) × 10.000 = R$ 1.678
  const ctr = await pg.evaluate(() => { const c0 = CT.contr, k = '2026-10|ROTA|CGR', f0 = FRC[k] && FRC[k].CONT;
    CT.contr = [{ vig: '2026-10', vigKm: '2026-09', uni: 'CGR', op: 'ROTA', placa: 'AAA1A11', modelo: 'VW', tipo: 'Variável', contrato: 'V1', km: 10000, custo: 3000, taxa: 0.3, faixa: '1', previa: false, nota: true }];
    (FRC[k] = FRC[k] || {}).CONT = { real: 3000, rem: 3000, orc: 3000 };
    const r = ctPlRkContr(['2026-10'], (o, u) => passa(o, u));
    CT.contr = c0; if (f0) FRC[k].CONT = f0; else delete FRC[k].CONT;
    const d = document.createElement('table'); d.innerHTML = '<thead>' + r.head + '</thead><tbody>' + r.body + '</tbody>';
    return { th: [...d.querySelectorAll('th')].map(x => x.textContent), td: [...d.querySelectorAll('tbody td')].map(x => x.textContent) }; });
  af('contrato: R$/km Rem. = o pago pelo FT na placa (0,40), Real 0,30, impacto -1.000', ctr.th.includes('Real') && ctr.th.includes('Rem.') && ctr.th.includes('Impacto') && ctr.td.includes('0,30') && ctr.td.includes('0,40') && ctr.td.some(x => /^-1\.000$/.test(x)) && ctr.th.includes('Carência') && !ctr.td.some(x => /R\$/.test(x)), JSON.stringify(ctr));
  if (um) {
    // Árvore de Combustível: o mesmo motor com ?raiz=comb, sem lateral e sem topo, filtros por postMessage
    await pg.goto(BASE + '/arvores/index.html?raiz=comb&estilo=deck', { waitUntil: 'domcontentloaded' });
    await pg.waitForFunction(() => [...document.querySelectorAll('#arv-custo .tn')].length > 1, null, { timeout: 20000 }).catch(() => {});
    await pg.evaluate(() => window.postMessage({ gem: 'arvcomb-filtro', vigs: ['2026-10'], unis: ['CGR'], ops: ['ROTA'] }, '*')); await pg.waitForTimeout(800);
    const E = await pg.evaluate(() => ({ raiz: (document.querySelector('#arv-custo .tn.raiz') || {})._no?.id, side: getComputedStyle(document.querySelector('.side')).display, top: getComputedStyle(document.querySelector('.board>.top')).display,
      ids: [...document.querySelectorAll('#arv-custo .tn')].map(n => n._no.id), uni: [...document.getElementById('ms-uni')._sel], op: [...document.getElementById('ms-op')._sel] }));
    af('Árvore de Combustível: a árvore começa em Combustíveis, sem lateral nem topo', E.raiz === 'p:C' && E.side === 'none' && E.top === 'none' && !E.ids.includes('tot') && E.ids.includes('c:COMB'), JSON.stringify(E));
    af('Árvore de Combustível: os filtros da página chegam por postMessage', E.uni.join() === 'CGR' && E.op.join() === 'ROTA', JSON.stringify(E));
  }
  af('sem erro na página', !errs.length, errs.join(' | '));
  await ctx.close();
}
console.log(ok + ' ok · ' + fa + ' falha(s)'); await nav.close(); srv.close(); process.exit(fa ? 1 : 0);
