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
const MODO = (process.env.MODO || 'sonda').toLowerCase();
const TIPO = { ROTERIZ: 'prim', EXTRA: 'prim', MKT: 'mkt', RECOLHA: 'mkt', RECARGA: 'rec', NOTURNA: 'not' };
export const merc = p => { const x = String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[A-Z]{3}\d{4}$/.test(x) ? x.slice(0, 4) + 'ABCDEFGHIJ'[+x[4]] + x.slice(5) : x; };
// '2026-10-03T07:12:00', '2026-10-03 07:12', '03/10/2026 07:12' ou o número de série do Excel (46298.3) → '2026-10-03 07:12:00'
// (hora local, sem fuso). Data impossível ('0000-00-00 00:00:00', mês 13, ano fora de 2000 a 2100) devolve null: o Postgres recusa.
const _dh = (a, mo, d, h, mi, se) => { a = +a; mo = +mo; d = +d; h = +(h || 0); mi = +(mi || 0); se = +(se || 0);
  if (!(a >= 2000 && a <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && h < 24 && mi < 60 && se < 60)) return null;
  const t = new Date(Date.UTC(a, mo - 1, d)); if (t.getUTCMonth() !== mo - 1) return null;   // 31/02 não existe
  const p = n => String(n).padStart(2, '0'); return `${a}-${p(mo)}-${p(d)} ${p(h)}:${p(mi)}:${p(se)}`; };
export function dataHora(v) {
  const s = String(v == null ? '' : v).trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/))) return _dh(m[1], m[2], m[3], m[4], m[5], m[6]);
  if ((m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/))) return _dh(m[3], m[2], m[1], m[4], m[5], m[6]);
  if (/^\d{5}(?:[.,]\d+)?$/.test(s)) { const n = +s.replace(',', '.'), seg = Math.round((n - 25569) * 86400), t = new Date(seg * 1000);   // série do Excel: dias desde 30/12/1899
    return isNaN(t) ? null : _dh(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes(), t.getUTCSeconds()); }
  return null;
}
const num = v => { if (v == null || v === '') return null; const n = typeof v === 'number' ? v : +String(v).replace(/\./g, (x, i, t) => /,/.test(t) ? '' : x).replace(',', '.'); return isFinite(n) ? n : null; };
// uma linha da API → a linha da conecta_mapa (sem CPF nem matrícula)
export function mapaDe(x, uni) {
  const dh = dataHora(x.data); if (!dh || x.mapa == null || x.mapa === '') return null;
  const dia = dh.slice(0, 10), d = +dia.slice(8, 10), carga = NK(x.cargaatual) || null, tipo = TIPO[carga] || 'outro';
  // hora de saída e de chegada só valem perto do dia do mapa (a API mistura formatos; um número solto poderia virar uma data qualquer)
  const perto = h => h && Math.abs(Date.parse(h.slice(0, 10) + 'T00:00:00Z') - Date.parse(dia + 'T00:00:00Z')) <= 5 * 864e5 ? h : null;
  const sai = perto(dataHora(x.hrsai)), ent = perto(dataHora(x.hrentr));
  return { unidade: uni, mapa: String(x.mapa).trim(), dia, vigencia: dia.slice(0, 7), quinzena: d > 15 ? 2 : 1,
    entrega: NK(x.entrega) || null, carga, tipo, frota: NK(x.frota) || null, classificacao: NK(x.classificacao_roadshow) || null,
    placa: x.placa ? merc(x.placa) : null, placa_origem: x.placa ? String(x.placa).trim() : null,
    entregas: num(x.entregas), cx_carreg: num(x.cxcarreg), cx_entreg: num(x.cxentreg), ocupacao: num(x.ocupacao),
    hl_carreg: num(x.qthlcarregados), hl_entreg: num(x.qthlentregues), peso_kg: num(x.pesocargakg),
    km_previsto: num(x.kmprevistoroad), valor_faturado: num(x.valorfaturado), hr_sai: sai, hr_entr: ent,
    virado: tipo !== 'not' && !!sai && !!ent && ent.slice(0, 10) > sai.slice(0, 10) };
}
const forma = v => String(v == null ? '' : v).replace(/\d/g, '9').replace(/[A-Za-z]/g, 'a').slice(0, 30);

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

  // meses: CONECTA_MES (um), senão o mês corrente e o anterior (em Brasília)
  const hoje = new Date(Date.now() - 3 * 3600e3), mm = d => d.toISOString().slice(0, 7);
  const MESES = process.env.CONECTA_MES ? process.env.CONECTA_MES.split(',').map(s => s.trim()) : [mm(new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 1, 1))), mm(hoje)];
  const GRAVA = MODO === 'gravar';
  if (GRAVA) {
    const t = await fetch(`${SB}/rest/v1/conecta_mapa?select=mapa&limit=1`, { headers: H });
    if (!t.ok) { const tx = await t.text(); log(/PGRST205|does not exist/.test(tx) || t.status === 404 ? '::warning::conecta_mapa não existe no banco: rodar scripts/conecta-mapa.sql' : 'conecta_mapa: HTTP ' + t.status); return; }
  }
  log(`modo ${GRAVA ? 'gravar' : 'sonda'} · meses ${MESES.join(', ')}`);
  let falhas = 0;
  for (const mes of MESES) await rodaMes(mes, GRAVA);
  async function rodaMes(mes, GRAVA) {
  const [A, M] = mes.split('-').map(Number), fim = new Date(Date.UTC(A, M, 0)).getUTCDate();
  const passo = Math.max(1, +process.env.CONECTA_DIAS || 31);
  const cods = (process.env.CONECTA_COD || Object.keys(PROMAX).join(',')).split(',').map(s => s.trim()).filter(Boolean);
  log(`mês ${mes} · filiais ${cods.join(',')} · pedidos de ${passo} dias`);

  // semana do mês (só contagem): é por ela que se vê se a API para no meio do mês
  const semana = d => { const n = +String(d || '').slice(8, 10); return !n ? 'sem data' : n <= 7 ? '01-07' : n <= 14 ? '08-14' : n <= 21 ? '15-21' : '22-fim'; };
  const fmtSem = o => ['01-07', '08-14', '15-21', '22-fim', 'sem data'].filter(k => o[k]).map(k => `${k}: ${o[k]}`).join(' · ') || 'nada';
  // o 2artd importado no mesmo mês (remun_mapa), por unidade × tipo
  const r2 = {};
  for (let off = 0; ; off += 1000) {
    const r = await fetch(`${SB}/rest/v1/remun_mapa?select=unidade,projeto,tipo,frota,placa,hr_sai&vigencia=eq.${mes}&order=id&offset=${off}&limit=1000`, { headers: H });
    if (!r.ok) { log('remun_mapa: HTTP ' + r.status); break; }
    const p = await r.json(); p.forEach(x => { const u = (r2[x.unidade] ||= { n: 0, tipo: {}, proj: {}, vans: new Set(), vanMapas: 0, semV: {}, semO: {} }); u.n++; u.tipo[x.tipo] = (u.tipo[x.tipo] || 0) + 1; u.proj[x.projeto] = (u.proj[x.projeto] || 0) + 1;
      const van = /van/i.test(x.projeto || ''), sm = semana(x.hr_sai); if (van) { u.vanMapas++; if (x.placa) u.vans.add(x.placa); u.semV[sm] = (u.semV[sm] || 0) + 1; } else u.semO[sm] = (u.semO[sm] || 0) + 1; });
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
    if (erro) { log(`${uni} (${cod}): ERRO ${erro}`); falhas++; continue; }
    const mapas = new Set(todos.map(x => x.mapa)).size;
    log(`${uni} (${cod}): ${todos.length} linhas · ${mapas} mapas distintos · ${Math.round(bytes / 1024)} KB · ${seg} s`);
    if (GRAVA) {
      const linhas = [], fora = {}; todos.forEach(x => { const r = mapaDe(x, uni); if (r) linhas.push(r); else conta(fora, 'sem data ou mapa'); });
      const um = new Map(); linhas.forEach(r => um.set(r.mapa, r)); const lin = [...um.values()].filter(r => r.vigencia === mes);
      if (!lin.length && !todos.length) { log('  nada no mês: não mexi no banco'); }
      else {
        const sem = { sai: lin.filter(r => !r.hr_sai).length, data: todos.length - linhas.length };
        if (sem.data) log(`  ::warning::${sem.data} linhas sem data ou mapa (forma da data: ${[...new Set(todos.slice(0, 50).map(x => forma(x.data)))].join(' | ')})`);
        if (sem.sai) log(`  ${sem.sai} mapas sem a hora de saída lida (forma: ${[...new Set(todos.slice(0, 50).map(x => forma(x.hrsai)))].join(' | ')})`);
        const del = await fetch(`${SB}/rest/v1/conecta_mapa?unidade=eq.${uni}&vigencia=eq.${mes}`, { method: 'DELETE', headers: H });
        let ok = del.ok, grav = 0, err = del.ok ? null : 'apagar HTTP ' + del.status;
        const agora = new Date().toISOString(); lin.forEach(r => { r.carregado_em = agora; });
        for (let i = 0; ok && i < lin.length; i += 500) {
          const r = await fetch(`${SB}/rest/v1/conecta_mapa?on_conflict=unidade,mapa`, { method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(lin.slice(i, i + 500)) });
          if (!r.ok) { ok = false; err = `gravar HTTP ${r.status} ${(await r.text()).slice(0, 160)}`; } else grav += Math.min(500, lin.length - i);
        }
        await fetch(`${SB}/rest/v1/conecta_mapa_carga`, { method: 'POST', headers: H, body: JSON.stringify({ vigencia: mes, unidade: uni, mapas: grav, erro: err }) });
        log(ok ? `  gravados ${grav} mapas` : `  ::error::${uni} ${mes}: ${err}`);
        if (!ok) falhas++;
      }
    }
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
    // por semana do mês, API × 2artd (Rota e AS × Van): mostra onde a API para e se as Vans vêm com outro nome de frota
    const semA = {}; todos.forEach(x => conta(semA, semana(dataHora(x.data))));
    log(`  por semana · API: ${fmtSem(semA)}`);
    if (b) { log(`  por semana · 2artd Rota e AS: ${fmtSem(b.semO)}`); log(`  por semana · 2artd Van: ${fmtSem(b.semV)}`);
      const naApi = todos.filter(x => x.placa && b.vans.has(merc(x.placa))), fr = {}; naApi.forEach(x => conta(fr, NK(x.frota) || '(vazio)'));
      log(`  Vans: ${b.vans.size} placas de Van no 2artd (${b.vanMapas} mapas) · ${new Set(naApi.map(x => merc(x.placa))).size} dessas placas aparecem na API, em ${naApi.length} mapas` + (naApi.length ? ` · frota na API: ${Object.entries(fr).map(([k, v]) => `${k} ${v}`).join(' · ')}` : '')); }
  }
  }
  if (falhas) { log(`::warning::${falhas} filial(is) com falha`); if (GRAVA) process.exitCode = 1; }
}
main().catch(e => { log('::error::' + (e && e.message || e)); process.exit(1); });
