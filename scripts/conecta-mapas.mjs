// ============================================================================
// MAPAS DA FROTA PRÓPRIA PELA API DA TI (2art) — Renan, 18/12/2026: "comece com o 2art"
//
// GET /api/v1/conecta/mapas-frota-propria?data_inicial&data_final&cod_promax_filial
// (a API só responde do Brasil: vai pela ponte do banco, dre_api_pede/dre_api_resposta).
// Uma linha por MAPA, com data, entrega (Rota/AS), carga atual, frota, placa, mapa,
// km previsto do Roadshow, horários e valor faturado. Traz também CPF e matrícula do
// motorista e dos ajudantes: NUNCA são lidos para o log nem gravados.
//
// MODO=sonda (padrão): por filial e mês (CONECTA_MES, AAAA-MM), conta os mapas e os
// valores distintos dos campos de classificação e compara com o 2artd importado
// (remun_mapa) no mesmo mês. O log leva só contagens.
// ============================================================================
const SB = 'https://lozwipoeacpvplgkrxkq.supabase.co';
const KEY = process.env.GEM_SUPABASE_SERVICE_KEY || '';
const log = (...a) => console.log(...a);
const NK = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

// código Promax da filial (FT: Unidade - Promax UNB) → unidade do portal
export const PROMAX = { 926: 'BLC', 455: 'CBA', 50: 'FLP', 764: 'GRL', 85: 'NFR', 118: 'PLT', 36: 'CGR', 111: 'RON', 453: 'GNA' };
// campos de classificação (podem ir ao log com os valores); o resto só a forma
const CATEG = ['entrega', 'cargaatual', 'frota', 'classificacao_roadshow'];
const SENS = /cpf|matric/i;

async function main() {
  if (!KEY) { log('sem GEM_SUPABASE_SERVICE_KEY'); process.exit(1); }
  const H = { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json' };
  const rpc = async (fn, args) => { const r = await fetch(SB + '/rest/v1/rpc/' + fn, { method: 'POST', headers: H, body: JSON.stringify(args), signal: AbortSignal.timeout(300000) }); const t = await r.text(); if (!r.ok) throw new Error(`${fn} HTTP ${r.status}: ${t.slice(0, 200)}`); return t ? JSON.parse(t) : null; };
  // o token vence em ~20 min: novo login a cada 15 min e no 401
  let TOKEN = null, TOK_EM = 0;
  async function login() {
    const lg = await rpc('dre_api', { p_metodo: 'POST', p_caminho: '/api/v1/auth/login', p_cabecalhos: {}, p_corpo: '{"username":"{{USER}}","password":"{{PASS}}"}', p_tipo: 'application/json' });
    TOKEN = null; try { const j = JSON.parse(lg.corpo); TOKEN = j.access_token || j.token; } catch {}
    TOK_EM = Date.now(); log(`login: HTTP ${lg && lg.status} · ${TOKEN ? 'token ok' : 'SEM TOKEN'}`); if (!TOKEN) process.exit(1);
  }
  await login();
  // a documentação das rotas do Conecta (parâmetros e descrição; não tem dado)
  if (process.env.CONECTA_SPEC) {
    const d = await rpc('dre_api', { p_metodo: 'GET', p_caminho: '/openapi.json', p_cabecalhos: {}, p_corpo: null, p_tipo: null });
    try {
      const spec = JSON.parse(d.corpo);
      for (const [p, ops] of Object.entries(spec.paths || {})) if (/conecta|promax|mapa|frota|filia/i.test(p)) for (const [m, op] of Object.entries(ops)) {
        log(`${m.toUpperCase()} ${p} · ${op.summary || ''}`);
        if (op.description) log('  ' + op.description.replace(/\s+/g, ' ').slice(0, 600));
        (op.parameters || []).forEach(x => log(`  param ${x.name}${x.required ? '*' : ''} (${x.schema?.type || x.schema?.anyOf?.map(a => a.type).join('|') || ''}) ${x.description || ''}`));
      }
    } catch (e) { log('documentação: ' + e.message); }
  }

  async function pede(caminho) {
    for (let t = 1; t <= 3; t++) {
      if (Date.now() - TOK_EM > 15 * 60000) await login();
      const t0 = Date.now();
      const id = await rpc('dre_api_pede', { p_caminho: caminho, p_token: TOKEN, p_timeout_ms: 600000 });
      let r = null; while (Date.now() - t0 < 660000) { await new Promise(o => setTimeout(o, 3000)); r = await rpc('dre_api_resposta', { p_id: id }); if (r) break; }
      const seg = Math.round((Date.now() - t0) / 1000);
      if (r && r.status === 200) { try { const j = JSON.parse(r.corpo); return { a: Array.isArray(j) ? j : (j.items || j.data || []), seg, bytes: r.corpo.length }; } catch { return { erro: 'não é JSON', seg }; } }
      log(`    tentativa ${t}: ${r ? 'HTTP ' + r.status + (r.timed_out ? ' tempo esgotado' : '') : 'sem resposta'} em ${seg} s`);
      if (r && r.status === 401) { await login(); continue; }
      if (r && r.status && r.status < 500 && r.status !== 429) return { erro: 'HTTP ' + r.status, seg, corpo: (r.corpo || '').slice(0, 160).replace(/\d{11}/g, '***') };
    }
    return { erro: 'sem resposta' };
  }

  // filiais com o código Promax, se a API tiver (nome da filial e código não são sensíveis)
  if (process.env.CONECTA_FILIAIS) {
    const f = await pede('/api/v1/benner/filiais');
    if (f.a && f.a.length) {
      const cols = Object.keys(f.a[0]); log('filiais: colunas ' + cols.join(', '));
      const cProm = cols.find(c => /promax/i.test(c));
      if (cProm) f.a.filter(x => x[cProm] != null && x[cProm] !== '').forEach(x => log(`  ${x[cProm]} · ${x.nome || x.nome_filial || x.descricao || ''} · handle ${x.handle || x.handle_filial || ''}`));
    }
  }

  const mes = process.env.CONECTA_MES || '2026-11';
  const [A, M] = mes.split('-').map(Number), fim = new Date(Date.UTC(A, M, 0)).getUTCDate();
  const passo = Math.max(1, +process.env.CONECTA_DIAS || 8);
  const cods = (process.env.CONECTA_COD || Object.keys(PROMAX).join(',')).split(',').map(s => s.trim()).filter(Boolean);
  log(`mês ${mes} · filiais ${cods.join(',')} · pedidos de ${passo} dias`);

  // o 2artd importado no mesmo mês (remun_mapa), por unidade × tipo
  const r2 = {};
  for (let off = 0; ; off += 1000) {
    const r = await fetch(`${SB}/rest/v1/remun_mapa?select=unidade,projeto,tipo,frota&vigencia=eq.${mes}&order=id&offset=${off}&limit=1000`, { headers: H });
    if (!r.ok) { log('remun_mapa: HTTP ' + r.status); break; }
    const p = await r.json(); p.forEach(x => { const u = (r2[x.unidade] ||= { n: 0, tipo: {}, proj: {} }); u.n++; u.tipo[x.tipo] = (u.tipo[x.tipo] || 0) + 1; u.proj[x.projeto] = (u.proj[x.projeto] || 0) + 1; });
    if (p.length < 1000) break;
  }
  log(`2artd no banco (${mes}): ` + (Object.keys(r2).sort().map(u => `${u} ${r2[u].n}`).join(' · ') || 'nada'));

  const conta = (o, k) => { o[k] = (o[k] || 0) + 1; };
  for (const cod of cods) {
    const uni = PROMAX[cod] || ('?' + cod);
    const todos = []; let seg = 0, bytes = 0, erro = null;
    for (let d = 1; d <= fim; d += passo) {
      const de = `${mes}-${String(d).padStart(2, '0')}`, ate = `${mes}-${String(Math.min(fim, d + passo - 1)).padStart(2, '0')}`;
      const r = await pede(`/api/v1/conecta/mapas-frota-propria?data_inicial=${de}&data_final=${ate}` + (cod === '-' ? '' : `&cod_promax_filial=${cod}`));
      if (r.erro) { erro = `${de}..${ate}: ${r.erro}${r.corpo ? ' · ' + r.corpo : ''}`; break; }
      todos.push(...r.a); seg += r.seg; bytes += r.bytes;
    }
    if (erro) { log(`${uni} (${cod}): ERRO ${erro}`); continue; }
    const mapas = new Set(todos.map(x => x.mapa)).size;
    log(`${uni} (${cod}): ${todos.length} linhas · ${mapas} mapas distintos · ${Math.round(bytes / 1024)} KB · ${seg} s`);
    if (!todos.length) continue;
    if (cod === cods[0]) log('  colunas: ' + Object.keys(todos[0]).map(k => SENS.test(k) ? k + '(sensível)' : k).join(', '));
    for (const c of CATEG) { const o = {}; todos.forEach(x => conta(o, NK(x[c]) || '(vazio)')); log(`  ${c}: ` + Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')); }
    const cruz = {}; todos.forEach(x => conta(cruz, `${NK(x.entrega)}/${NK(x.frota)}/${NK(x.cargaatual)}`));
    log('  entrega/frota/carga: ' + Object.entries(cruz).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · '));
    const dias = {}; todos.forEach(x => conta(dias, String(x.data || '').slice(0, 10)));
    log(`  dias com mapa: ${Object.keys(dias).length} (${Object.keys(dias).sort()[0]} a ${Object.keys(dias).sort().pop()})`);
    const n = f => todos.filter(f).length;
    log(`  placas ${new Set(todos.map(x => NK(x.placa))).size} · com km previsto ${n(x => +x.kmprevistoroad > 0)} · com valor faturado ${n(x => +x.valorfaturado > 0)} · com saída ${n(x => x.hrsai)} · com entrega ${n(x => x.hrentr)}`);
    const tipos = {}; todos.forEach(x => { const t = { ROTERIZ: 'prim', EXTRA: 'prim', MKT: 'mkt', RECOLHA: 'mkt', RECARGA: 'rec', NOTURNA: 'not' }[NK(x.cargaatual)] || 'fora'; conta(tipos, t); });
    log('  tipo (regra do 2artd): ' + Object.entries(tipos).map(([k, v]) => `${k} ${v}`).join(' · '));
    const b = r2[uni];
    if (b) log(`  2artd: ${b.n} mapas · tipo ${Object.entries(b.tipo).map(([k, v]) => `${k} ${v}`).join(' · ')} · projeto ${Object.entries(b.proj).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  }
}
main().catch(e => { log('::error::' + (e && e.message || e)); process.exit(1); });
