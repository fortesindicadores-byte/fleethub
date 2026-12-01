/* Hodômetro da telemetria (Geotab) → Supabase (tabela telemetria_hodometro).
 *
 * Renan, 01/12/2026: "Minha especialista precisa um local pra consultar o km atual das
 * placas… histórico de hodômetro diário, com uma coluna API Abastec. e outra Telemetria".
 * A coluna API sai da abast_api; esta é a outra: o hodômetro do rastreador no fim de
 * cada dia (Brasília), uma linha por placa × dia. A tela é a visão Hodômetro da
 * Integração Abastecimentos (/combustivel/postos/?vw=hodo).
 *
 * Como lê: o Geotab guarda o hodômetro como StatusData de dois diagnósticos
 *   DiagnosticOdometerAdjustmentId  (hodômetro ajustado, o que o MyGeotab mostra)
 *   DiagnosticOdometerId            (hodômetro cru do veículo)
 * em METROS. Pedindo com fromDate = toDate = um instante, a API devolve o valor do
 * veículo naquele instante. São duas chamadas por veículo e dia, em ExecuteMultiCall.
 * Vale o ajustado; sem ele, o cru.
 *
 * Modos (HODO_MODO): sonda (não grava; só contagens) · gravar.
 * Período: HODO_DIAS (padrão 3 = os 3 últimos dias fechados) ou HODO_DE/HODO_ATE.
 * O log do Actions é público: nenhuma placa é impressa, só contagens.
 */
const SB_URL = 'https://lozwipoeacpvplgkrxkq.supabase.co';
const SB_KEY = process.env.GEM_SUPABASE_SERVICE_KEY;
const GT_USER = process.env.GEOTAB_USER, GT_PASS = process.env.GEOTAB_PASS;
const GT_DB = process.env.GEOTAB_DB || 'ambev', GT_SERVER = process.env.GEOTAB_SERVER || 'my.geotab.com';
const MODO = (process.env.HODO_MODO || 'sonda').trim();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function rpc(metodo, params, cred) {
  const host = cred?.path && cred.path !== 'ThisServer' ? cred.path : GT_SERVER;
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`https://${host}/apiv1`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: metodo, params: cred ? { ...params, credentials: cred } : params }) });
      const js = await r.json();
      if (js.error) throw new Error(`${metodo}: ${js.error.message || JSON.stringify(js.error).slice(0, 200)}`);
      return js.result;
    } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 3000 * (i + 1))); }
  }
}
const MERC = 'ABCDEFGHIJ';
const limpa = p => String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const ehPlaca = p => /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(p);
const merc = p => /^[A-Z]{3}\d{4}$/.test(p) ? p.slice(0, 4) + MERC[+p[4]] + p.slice(5) : p;
const iso = d => d.toISOString().slice(0, 10);
const soma = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
const hojeBR = () => iso(new Date(Date.now() - 3 * 3600e3));

// tabela vazia = primeira carga: traz o histórico desde HODO_DESDE; tabela ausente = avisa e sai sem erro
let DESDE = '';
async function estadoTabela() {
  const r = await fetch(`${SB_URL}/rest/v1/telemetria_hodometro?select=dia&limit=1`, { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY } });
  if (!r.ok) { const t = (await r.text()).slice(0, 200); return /PGRST205|does not exist|schema cache/.test(t) ? 'ausente' : 'erro: ' + r.status + ' ' + t; }
  return (await r.json()).length ? 'com dados' : 'vazia';
}
function dias() {
  const ontem = soma(hojeBR(), -1);
  let de = process.env.HODO_DE || DESDE, ate = process.env.HODO_ATE || '';
  if (!de) { const n = Math.max(1, +(process.env.HODO_DIAS || 3)); ate = ate || ontem; de = soma(ate, -(n - 1)); }
  if (!ate) ate = ontem;
  if (ate > ontem) ate = ontem;                      // só dia fechado
  const out = []; for (let d = de; d <= ate; d = soma(d, 1)) out.push(d);
  return out;
}

async function grava(linhas) {
  let n = 0;
  for (let i = 0; i < linhas.length; i += 500) {
    const r = await fetch(`${SB_URL}/rest/v1/telemetria_hodometro?on_conflict=placa,dia,fonte`, { method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(linhas.slice(i, i + 500)) });
    if (!r.ok) { const t = (await r.text()).slice(0, 300); throw new Error(`telemetria_hodometro HTTP ${r.status}: ${t}${/PGRST205|does not exist|schema cache/.test(t) ? ' — a tabela ainda não existe: rodar scripts/telemetria-hodometro.sql' : ''}`); }
    n += Math.min(500, linhas.length - i);
  }
  return n;
}

(async () => {
  if (!GT_USER || !GT_PASS) { console.log('::error::GEOTAB_USER / GEOTAB_PASS não configurados'); process.exit(1); }
  if (MODO === 'gravar' && !SB_KEY) { console.log('::error::GEM_SUPABASE_SERVICE_KEY não configurado'); process.exit(1); }
  if (MODO === 'gravar') { const e = await estadoTabela();
    if (e === 'ausente') { console.log('::warning::a tabela telemetria_hodometro ainda não existe (rodar scripts/telemetria-hodometro.sql): nada gravado'); return; }
    if (e === 'vazia' && !process.env.HODO_DE) { DESDE = process.env.HODO_DESDE || '2026-01-01'; log(`tabela vazia: primeira carga desde ${DESDE}`); }
    else log('tabela: ' + e); }
  const au = await rpc('Authenticate', { userName: GT_USER, password: GT_PASS, database: GT_DB });
  const cred = { ...au.credentials, path: au.path };
  const devs = await rpc('Get', { typeName: 'Device' }, cred);
  const lista = devs.map(d => ({ id: d.id, orig: limpa(d.licensePlate) || limpa(d.name) })).filter(d => ehPlaca(d.orig));
  log(`modo ${MODO} · Geotab: ${devs.length} veículo(s) visíveis · ${lista.length} com placa reconhecível`);
  const DD = dias(); log(`dias: ${DD[0]} → ${DD[DD.length - 1]} (${DD.length})`);
  const DIAGS = ['DiagnosticOdometerAdjustmentId', 'DiagnosticOdometerId'];
  let gravadas = 0;
  for (const dia of DD) {
    const T = new Date(new Date(soma(dia, 1) + 'T03:00:00.000Z').getTime() - 1000).toISOString();   // 23:59:59 de Brasília
    const melhor = new Map(); const cont = { aj: 0, cru: 0, velho: 0 };
    for (let i = 0; i < lista.length; i += 60) {
      const lote = lista.slice(i, i + 60);
      const calls = []; lote.forEach(d => DIAGS.forEach(g => calls.push({ method: 'Get', params: { typeName: 'StatusData',
        search: { deviceSearch: { id: d.id }, diagnosticSearch: { id: g }, fromDate: T, toDate: T } } })));
      const res = await rpc('ExecuteMultiCall', { calls }, cred);
      lote.forEach((d, k) => {
        const le = j => { const a = res[k * 2 + j]; const r = Array.isArray(a) && a.length ? a[a.length - 1] : null; const km = r ? +r.data / 1000 : 0; return km > 0 ? { km, t: r.dateTime } : null; };
        const aj = le(0), cru = le(1), v = aj || cru; if (!v) return;
        if (aj) cont.aj++; else cont.cru++;
        // leitura mais antiga que 45 dias do dia pedido = rastreador parado: não vale como hodômetro do dia
        if (v.t && new Date(T) - new Date(v.t) > 45 * 864e5) { cont.velho++; return; }
        const p = merc(d.orig), o = melhor.get(p); if (!o || v.km > o.hodometro) melhor.set(p, { placa: p, placa_origem: d.orig, dia, hodometro: Math.round(v.km * 10) / 10, lido_em: v.t || null, fonte: 'GEOTAB' });
      });
    }
    const L = [...melhor.values()], kms = L.map(x => x.hodometro).sort((a, b) => a - b);
    log(`${dia}: ${L.length} placa(s) com hodômetro · ajustado ${cont.aj} · só o cru ${cont.cru} · leitura velha fora ${cont.velho}`
      + (L.length ? ` · km mín ${Math.round(kms[0])} · mediana ${Math.round(kms[kms.length >> 1])} · máx ${Math.round(kms[kms.length - 1])}` : ''));
    if (MODO === 'gravar' && L.length) gravadas += await grava(L);
  }
  log(MODO === 'gravar' ? `gravadas ${gravadas} linha(s) em telemetria_hodometro` : 'sonda: nada gravado');
})().catch(e => { console.log('::error::' + (e && e.message || e)); process.exit(1); });
