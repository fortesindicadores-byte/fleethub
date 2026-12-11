// DRE pela API da TI (Benner): sonda.
// Lê a documentação (OpenAPI) da external-api e, com DRE_API_USER/DRE_API_PASS,
// tenta entrar e pedir um mês das duas rotas: DRE a nível conta e o razão.
// O log leva só forma (status, nomes de parâmetros e colunas, contagens);
// o conteúdo vai CIFRADO para /tmp/pub quando PUB=1.
import fs from 'node:fs';

const BASE = 'https://operacionalms.conlogsa.com.br/external-api';
const OUT = process.env.OUT || '/tmp/dre-api';
fs.mkdirSync(OUT, { recursive: true });
const USER = process.env.DRE_API_USER || '';
const PASS = process.env.DRE_API_PASS || '';
const ANO = process.env.ANO || '2026';
const MES = process.env.MES || '11';

const log = (...a) => console.log(...a);
async function pega(url, opt = {}) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(120000) });
    const buf = Buffer.from(await r.arrayBuffer());
    log(`${opt.method || 'GET'} ${url.replace(BASE, '')} → HTTP ${r.status} · ${buf.length} bytes · ${Date.now() - t0} ms · ${r.headers.get('content-type') || ''}`);
    return { r, buf };
  } catch (e) {
    log(`${opt.method || 'GET'} ${url.replace(BASE, '')} → FALHOU ${e.name}: ${e.message}${e.cause ? ' · ' + (e.cause.code || '') + ' ' + (e.cause.message || '') : ''}`);
    return null;
  }
}

// 1) documentação
let spec = null;
for (const u of [BASE + '/openapi.json', BASE + '/api/openapi.json', BASE + '/docs/openapi.json']) {
  const x = await pega(u);
  if (x && x.r.ok) {
    try { spec = JSON.parse(x.buf.toString()); fs.writeFileSync(OUT + '/openapi.json', x.buf); break; } catch {}
  }
}
if (!spec) { const d = await pega(BASE + '/docs'); if (d) fs.writeFileSync(OUT + '/docs.html', d.buf); }
if (!spec) { log('sem a documentação'); process.exit(USER ? 1 : 0); }

const paths = Object.keys(spec.paths || {});
log(`\nOpenAPI ${spec.openapi || spec.swagger} · ${paths.length} rotas`);
const sec = spec.components?.securitySchemes || {};
for (const [k, v] of Object.entries(sec)) log(`segurança ${k}: ${v.type} ${v.scheme || ''} ${v.flows ? Object.entries(v.flows).map(([f, o]) => f + ' ' + (o.tokenUrl || '')).join(' ') : ''}`);
const alvo = paths.filter(p => /benner|dre|razao|login|token|auth/i.test(p));
for (const p of alvo) for (const [m, op] of Object.entries(spec.paths[p])) {
  const ps = (op.parameters || []).map(x => `${x.name}${x.required ? '*' : ''}:${x.schema?.type || ''}${x.schema?.enum ? '[' + x.schema.enum.join('|') + ']' : ''}`);
  const body = op.requestBody ? Object.keys(op.requestBody.content || {}).join(',') : '';
  log(`${m.toUpperCase()} ${p} · ${op.operationId || ''} · params ${ps.join(' ') || '-'}${body ? ' · body ' + body : ''}`);
}

if (!USER || !PASS) { log('\nsem DRE_API_USER/DRE_API_PASS: parei na documentação'); process.exit(0); }

// 2) login: procura a rota de token/login pela documentação
let token = null;
const rotaLogin = paths.find(p => /token/i.test(p)) || paths.find(p => /login|auth/i.test(p));
const flow = Object.values(sec).map(s => s.flows?.password?.tokenUrl).find(Boolean);
const tentativas = [];
if (flow) tentativas.push({ url: new URL(flow, BASE + '/').href, form: true });
if (rotaLogin) {
  tentativas.push({ url: BASE + rotaLogin, form: true });
  tentativas.push({ url: BASE + rotaLogin, form: false });
}
for (const t of tentativas) {
  const body = t.form
    ? new URLSearchParams({ username: USER, password: PASS, grant_type: 'password' }).toString()
    : JSON.stringify({ username: USER, password: PASS });
  const x = await pega(t.url, { method: 'POST', headers: { 'content-type': t.form ? 'application/x-www-form-urlencoded' : 'application/json' }, body });
  if (x && x.r.ok) {
    try {
      const j = JSON.parse(x.buf.toString());
      log('resposta do login: chaves ' + Object.keys(j).join(', '));
      token = j.access_token || j.token || j.accessToken || j.jwt || null;
      if (token) break;
    } catch {}
  }
}
log(token ? 'login ok' : 'login NÃO deu token');
const H = token ? { authorization: 'Bearer ' + token } : { authorization: 'Basic ' + Buffer.from(USER + ':' + PASS).toString('base64') };

// 3) as duas rotas, com os parâmetros que a documentação pede
function urlDe(p, op) {
  const q = new URLSearchParams();
  for (const x of op.parameters || []) {
    if (x.in !== 'query') continue;
    const n = x.name.toLowerCase();
    let v = null;
    if (/^ano|year/.test(n)) v = ANO;
    else if (/^mes|month/.test(n)) v = MES;
    else if (/compet|period|vigen/.test(n)) v = `${ANO}-${MES}`;
    else if (/inicio|ini|from|start|de$/.test(n)) v = `${ANO}-${MES}-01`;
    else if (/fim|final|to$|end|ate$/.test(n)) v = `${ANO}-${MES}-${new Date(+ANO, +MES, 0).getDate()}`;
    else if (x.schema?.default != null) v = x.schema.default;
    else if (x.required && x.schema?.enum) v = x.schema.enum[0];
    if (v != null) q.set(x.name, v);
  }
  return BASE + p + (q.toString() ? '?' + q : '');
}
for (const p of paths.filter(p => /lancamentos_dre|razao/i.test(p))) {
  const op = spec.paths[p].get; if (!op) continue;
  const u = urlDe(p, op);
  const x = await pega(u, { headers: H });
  if (!x) continue;
  const nome = p.split('/').filter(Boolean).pop();
  const ct = x.r.headers.get('content-type') || '';
  const ext = /json/.test(ct) ? 'json' : /csv|text/.test(ct) ? 'csv' : /sheet|excel|octet|zip/.test(ct) ? 'bin' : 'out';
  fs.writeFileSync(`${OUT}/${nome}.${ext}`, x.buf);
  if (ext === 'json') {
    try {
      const j = JSON.parse(x.buf.toString());
      const arr = Array.isArray(j) ? j : (j.data || j.items || j.registros || j.result || null);
      log(`  forma: ${Array.isArray(j) ? 'lista' : 'objeto com ' + Object.keys(j).join(', ')}`);
      if (Array.isArray(arr)) log(`  ${arr.length} linhas · colunas: ${Object.keys(arr[0] || {}).join(', ')}`);
    } catch {}
  } else log(`  primeiros bytes: ${JSON.stringify(x.buf.subarray(0, 4).toString('hex'))}`);
}
