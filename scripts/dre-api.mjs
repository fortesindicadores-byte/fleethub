// DRE pela API da TI (Benner): sonda.
// A external-api só responde para dentro do Brasil, então todo pedido passa pela
// função public.dre_api do banco (scripts/dre-api.sql), chamada com a service key.
// Usuário e senha ficam no banco: aqui só vão os marcadores {{USER}}/{{PASS}}/{{BASIC}}.
// O log leva só forma (status, nomes de parâmetros e colunas, contagens);
// o conteúdo vai para OUT, que o workflow cifra quando publicar=true.
import fs from 'node:fs';

const SB = 'https://lozwipoeacpvplgkrxkq.supabase.co';
const KEY = process.env.GEM_SUPABASE_SERVICE_KEY || '';
const OUT = process.env.OUT || '/tmp/dre-api';
fs.mkdirSync(OUT, { recursive: true });
const ANO = process.env.ANO || '2026';
const MES = String(process.env.MES || '11');
const MM = MES.padStart(2, '0');
const log = (...a) => console.log(...a);
if (!KEY) { log('sem GEM_SUPABASE_SERVICE_KEY'); process.exit(1); }

async function api(metodo, caminho, { cab = {}, corpo = null, tipo = null } = {}) {
  const t0 = Date.now();
  const r = await fetch(SB + '/rest/v1/rpc/dre_api', {
    method: 'POST',
    headers: { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ p_metodo: metodo, p_caminho: caminho, p_cabecalhos: cab, p_corpo: corpo, p_tipo: tipo }),
    signal: AbortSignal.timeout(300000),
  });
  const txt = await r.text();
  if (!r.ok) { log(`${metodo} ${caminho} → banco HTTP ${r.status}: ${txt.slice(0, 300)}`); return null; }
  const j = JSON.parse(txt);
  const n = (j.corpo || '').length;
  log(`${metodo} ${caminho.replace(/\?.*/, '')} → HTTP ${j.status} · ${n} caracteres · ${Date.now() - t0} ms · ${j.tipo || ''}`);
  return j;
}

// 1) documentação
const d = await api('GET', '/openapi.json');
if (!d || d.status !== 200) { log('sem a documentação (rodou o scripts/dre-api.sql?)'); process.exit(1); }
fs.writeFileSync(OUT + '/openapi.json', d.corpo);
const spec = JSON.parse(d.corpo);
const paths = Object.keys(spec.paths || {});
log(`\nOpenAPI ${spec.openapi} · ${paths.length} rotas`);
const sec = spec.components?.securitySchemes || {};
for (const [k, v] of Object.entries(sec)) log(`segurança ${k}: ${v.type} ${v.scheme || ''} ${v.in || ''} ${v.name || ''} ${v.flows ? Object.entries(v.flows).map(([f, o]) => f + ' ' + (o.tokenUrl || '')).join(' ') : ''}`);
for (const p of paths) for (const [m, op] of Object.entries(spec.paths[p])) {
  const ps = (op.parameters || []).map(x => `${x.in === 'query' ? '' : x.in + ':'}${x.name}${x.required ? '*' : ''}:${x.schema?.type || x.schema?.anyOf?.map(a => a.type).join('|') || ''}`);
  const body = op.requestBody ? Object.keys(op.requestBody.content || {}).join(',') : '';
  log(`${m.toUpperCase()} ${p} · ${(op.tags || []).join(',')} · params ${ps.join(' ') || '-'}${body ? ' · body ' + body : ''}`);
}

if (process.env.ROTAS === 'lista') { log('só a lista de rotas'); process.exit(0); }
// 2) login
let H = null;
const rotaTok = Object.values(sec).map(s => s.flows?.password?.tokenUrl).find(Boolean);
const candidatos = [];
if (rotaTok) candidatos.push('/' + rotaTok.replace(/^\/+/, '').replace(/^external-api\//, ''));
for (const p of paths) if (/token|login|auth/i.test(p) && spec.paths[p].post) candidatos.push(p);
for (const c of [...new Set(candidatos)]) {
  const req = spec.paths[c]?.post?.requestBody?.content || {};
  const json = !!req['application/json'] && !req['application/x-www-form-urlencoded'];
  const r = json
    ? await api('POST', c, { corpo: '{"username":"{{USER}}","password":"{{PASS}}"}', tipo: 'application/json' })
    : await api('POST', c, { corpo: 'grant_type=password&username={{USER}}&password={{PASS}}', tipo: 'application/x-www-form-urlencoded' });
  if (r && r.status >= 200 && r.status < 300) {
    try {
      const j = JSON.parse(r.corpo);
      log('login: chaves da resposta ' + Object.keys(j).join(', '));
      const tok = j.access_token || j.token || j.accessToken || j.jwt;
      if (tok) { H = { Authorization: 'Bearer ' + tok }; break; }
    } catch {}
  }
}
if (!H) { log('sem rota de token: tentando Basic'); H = { Authorization: 'Basic {{BASIC}}' }; }

// 3) pedido demorado: o banco pede pelo pg_net e o robô busca a resposta
async function rpc(fn, args) {
  const r = await fetch(SB + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json' },
    body: JSON.stringify(args), signal: AbortSignal.timeout(120000),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn} HTTP ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const TOKEN = H && H.Authorization && H.Authorization.startsWith('Bearer ') ? H.Authorization.slice(7) : null;
async function longo(caminho, nome) {
  const t0 = Date.now();
  const id = await rpc('dre_api_pede', { p_caminho: caminho, p_token: TOKEN, p_timeout_ms: 600000 });
  let r = null;
  while (Date.now() - t0 < 660000) {
    await new Promise(ok => setTimeout(ok, 4000));
    r = await rpc('dre_api_resposta', { p_id: id });
    if (r) break;
  }
  const seg = Math.round((Date.now() - t0) / 1000);
  if (!r) { log(`${nome}: sem resposta em ${seg}s`); return null; }
  log(`${nome}: HTTP ${r.status} · ${(r.corpo || '').length} caracteres · ${seg}s${r.timed_out ? ' · TEMPO ESGOTADO' : ''}${r.erro ? ' · ' + r.erro : ''}`);
  fs.writeFileSync(`${OUT}/${nome}.json`, r.corpo || '');
  if (r.status !== 200) { log(`  corpo: ${(r.corpo || '').slice(0, 200)}`); return null; }
  try {
    const j = JSON.parse(r.corpo);
    const arr = Array.isArray(j) ? j : (j.items || j.data || null);
    log(`  ${Array.isArray(j) ? 'lista' : 'objeto ' + Object.keys(j).join(',') + (j.total != null ? ' · total ' + j.total : '')} · ${arr ? arr.length + ' itens · colunas ' + Object.keys(arr[0] || {}).join(', ') : ''}`);
    return arr;
  } catch (e) { log('  não é JSON'); return null; }
}
if (!TOKEN) { log('sem token: parei'); process.exit(1); }
// ROTAS=caminho;caminho → só essas rotas ({ANO}, {MES}, {MM}, {DE}, {ATE} trocados); o log leva só a forma (colunas, contagens)
if (process.env.ROTAS) {
  const de = process.env.DE || `${ANO}-${MM}-01`, ate = process.env.ATE || `${ANO}-${MM}-05`;
  for (const c0 of process.env.ROTAS.split(';').map(x => x.trim()).filter(Boolean)) {
    const c = c0.replace(/\{ANO\}/g, ANO).replace(/\{MES\}/g, MES).replace(/\{MM\}/g, MM).replace(/\{DE\}/g, de).replace(/\{ATE\}/g, ate);
    const nome = c.replace(/^\/api\/v1\//, '').replace(/\?.*/, '').replace(/[^\w]+/g, '-');
    const arr = await longo(c, nome);
    if (arr && arr.length) {
      const cols = Object.keys(arr[0]);
      for (const k of cols) { const vs = arr.map(x => x[k]); const nn = vs.filter(v => v != null && v !== '').length, dist = new Set(vs.map(v => typeof v === 'object' ? JSON.stringify(v) : v)).size;
        log(`    ${k}: ${typeof arr[0][k]} · preenchido ${nn}/${arr.length} · distintos ${dist}`); }
    }
  }
  process.exit(0);
}
// RAZAO=filial:conta,… → o razão (Excel) pela Edge Function dre-razao (o banco só guarda texto)
if (process.env.RAZAO) {
  const FN = process.env.RAZAO_FN || 'smart-function';
  const sr = await fetch(`${SB}/rest/v1/portal_segredo?select=valor&chave=eq.dre_ponte_token`, { headers: { apikey: KEY, authorization: 'Bearer ' + KEY } });
  const ponte = ((await sr.json())[0] || {}).valor;
  if (!ponte) { log('sem dre_ponte_token em portal_segredo (rodar o SQL da ponte)'); process.exit(1); }
  let XLSX = null; try { XLSX = (await import('xlsx')).default; } catch {}
  for (const par of process.env.RAZAO.split(',')) {
    const [fil, cta] = par.split(':');
    const nome = `razao-${fil}-${cta}`;
    const t0 = Date.now();
    const r = await fetch(`${SB}/functions/v1/${FN}`, {
      method: 'POST',
      headers: { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json', 'x-region': 'sa-east-1', 'x-ponte': ponte },
      body: JSON.stringify({ caminho: `/api/v1/benner/download-razao-dre?ano=${ANO}&mes=${MES}&handle_filial=${fil}&handle_conta=${cta}` }),
      signal: AbortSignal.timeout(300000),
    });
    const buf = Buffer.from(await r.arrayBuffer());
    log(`${nome}: HTTP ${r.status} · ${buf.length} bytes · ${Date.now() - t0} ms · região ${r.headers.get('x-sb-edge-region') || '?'} · ${r.headers.get('content-type') || ''}`);
    if (!r.ok) { log('  ' + buf.toString().slice(0, 300)); continue; }
    fs.writeFileSync(`${OUT}/${nome}.xlsx`, buf);
    if (!XLSX) continue;
    const wb = XLSX.read(buf);
    for (const sn of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: null });
      const iCab = rows.findIndex(x => x && x.some(c => /hist|complemento/i.test(String(c || ''))));
      const cab = iCab >= 0 ? rows[iCab] : rows[0];
      const iH = cab ? cab.findIndex(c => /hist|complemento/i.test(String(c || ''))) : -1;
      const bm = iH >= 0 ? rows.slice(iCab + 1).filter(x => x && /balan[cç]o\s+de\s+massa/i.test(String(x[iH] || ''))).length : 0;
      log(`  aba ${sn}: ${rows.length} linhas · cabeçalho na linha ${iCab + 1}: ${(cab || []).map(c => String(c ?? '')).join(' | ')}`);
      log(`  linhas com "balanço de massa" no histórico: ${bm}`);
      // descontos da Ambev (indisponibilidade, FA, estrutura contratada, CIVF, stress test): existem no razão? só contagem
      if (iH >= 0) {
        const hs = rows.slice(iCab + 1).filter(x => x).map(x => String(x[iH] || ''));
        const T = { indisponibilidade: /indispon/i, desconto: /descont/i, glosa: /glosa/i, 'estrutura contratada': /estrutura\s+contrat/i, FA: /(^|[^a-z])f\.?a\.?([^a-z]|$)/i, civf: /civf/i, 'stress test': /stress/i, abatimento: /abat/i };
        log('  histórico com termo de desconto: ' + Object.entries(T).map(([n, re]) => n + ' ' + hs.filter(h => re.test(h)).length).join(' · ') + ` · de ${hs.length} linhas`);
      }
    }
  }
  process.exit(0);
}
await longo('/api/v1/benner/filiais', 'filiais');
await longo('/api/v1/benner/plano-contas', 'plano-contas');
await longo('/api/v1/projects', 'projects');
const dre = await longo(`/api/v1/benner/lancamentos-dre?ano=${ANO}&mes=${MES}`, 'lancamentos-dre');
if (dre) {
  const cont = {};
  for (const x of dre) { cont[x.cenario] = (cont[x.cenario] || 0) + 1; }
  log('  linhas por cenário: ' + Object.entries(cont).map(([k, v]) => k + ' ' + v).join(' · '));
  log('  contas distintas ' + new Set(dre.map(x => x.handle_conta)).size + ' · projetos ' + new Set(dre.map(x => x.handle_projeto)).size + ' · filiais ' + new Set(dre.map(x => x.handle_filial)).size);
}
await longo(`/api/v1/benner/lancamento-dre-frota?ano=${ANO}&mes=${MES}`, 'lancamento-dre-frota');
await longo(`/api/v1/benner/km-realizado?ano=${ANO}&mes=${MES}`, 'km-realizado');
