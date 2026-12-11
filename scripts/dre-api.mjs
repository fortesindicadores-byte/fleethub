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

// 3) as rotas do DRE, um mês
function caminhoDe(p, op) {
  const q = new URLSearchParams();
  const fim = new Date(+ANO, +MES, 0).getDate();
  for (const x of op.parameters || []) {
    if (x.in !== 'query') continue;
    const n = x.name.toLowerCase();
    let v = null;
    if (/^ano|year/.test(n)) v = ANO;
    else if (/^mes|month/.test(n)) v = MES;
    else if (/compet|period|vigen/.test(n)) v = `${ANO}-${MM}`;
    else if (/inicio|inicial|ini|from|start|^de$|_de$/.test(n)) v = `${ANO}-${MM}-01`;
    else if (/fim|final|to$|end|ate$/.test(n)) v = `${ANO}-${MM}-${fim}`;
    else if (x.schema?.default != null) v = x.schema.default;
    if (v != null) q.set(x.name, v);
    else if (x.required) log(`  parâmetro obrigatório sem valor: ${x.name}`);
  }
  return p + (q.toString() ? '?' + q : '');
}
for (const p of paths.filter(p => /dre|razao/i.test(p))) {
  const op = spec.paths[p].get; if (!op) continue;
  const c = caminhoDe(p, op);
  log(`\n${p} com ${c.split('?')[1] || '(sem parâmetros)'}`);
  const r = await api('GET', c, { cab: H });
  if (!r) continue;
  const nome = p.split('/').filter(Boolean).pop();
  log(`  cabeçalhos: ${Object.keys(r.cab || {}).filter(k => /content|disposition|length|total|page/i.test(k)).map(k => k + '=' + String(r.cab[k]).slice(0, 60)).join(' · ')}`);
  fs.writeFileSync(`${OUT}/${nome}.txt`, r.corpo || '');
  if (r.status !== 200) { log(`  corpo: ${(r.corpo || '').slice(0, 200)}`); continue; }
  try {
    const j = JSON.parse(r.corpo);
    const arr = Array.isArray(j) ? j : (j.data || j.items || j.registros || j.result || j.lancamentos || null);
    log(`  forma: ${Array.isArray(j) ? 'lista' : 'objeto com ' + Object.keys(j).join(', ')}`);
    if (Array.isArray(arr)) log(`  ${arr.length} linhas · colunas: ${Object.keys(arr[0] || {}).join(', ')}`);
  } catch {
    const linhas = (r.corpo || '').split(/\r?\n/);
    log(`  texto: ${linhas.length} linhas · 1ª linha: ${linhas[0].slice(0, 300)}`);
  }
}
