// ============================================================================
// GAV Retro — o PREENCHIMENTO RETROATIVO da foto diária (gav_diario) para as semanas
// anteriores a 27/11/2026 (Renan, 30/11/2026: "Pode fazer o preenchimento retroativo
// das semanas assim"). A foto diária só existe desde 27/11; aqui cada dia anterior é
// reconstruído a partir do que TEM histórico, e só isso:
//   · por dia (f:'retro'): Disponibilidade (disp_snapshot do dia; sem foto, a última
//     foto de ativos + os eventos abertos no dia), Aferições, Milimetragem e Calibragem
//     (inspeções do Prolog até o dia, com as réguas do pneusStats do farol-core) e o
//     Checklist do dia (ginfo_hist, como o gav-diario);
//   · por mês (f:'mes', o mesmo valor em todo dia do mês): Preventivas, Stress Test de
//     veículos e de empilhadeiras, CIVF, Conformidade, Saída com OS crítica e Blitz, do
//     Frota de Elite (elite_snapshot / Termômetro, pelo próprio assets/gerot-base.js).
// FICAM DE FORA, porque não há histórico que reproduza a régua do dia: Alinhamento, OS
// no prazo e Documentos (o Ginfo só tem a foto de hoje) e a Aderência ao FCA (a tabela
// fca guarda o status de hoje, não o de cada dia). Quebras Grandes a RPS já lê da
// Carta pelo dia do lançamento. O Score é a média dos indicadores do Ranking que existem.
// NUNCA sobrescreve indicador já gravado: na linha que existe (a foto, ou a parcial que o robô do Elite deixa só com o
// checklist do dia) entram só os indicadores que faltam, e o score só se estava vazio. Sem placa nem valor no log: só contagens.
// GAV_DE / GAV_ATE (AAAA-MM-DD) · GAV_SECO=1 só imprime.
// ============================================================================
import fs from 'node:fs';
import vm from 'node:vm';

export const SB = 'https://lozwipoeacpvplgkrxkq.supabase.co';
export const PNEUS_BRANCH = { 1676: 'MCC T1', 1677: 'MCC T2', 37: 'CGR', 1906: 'CBA T1 WH', 1907: 'CBA T1', 1878: 'CBA T2', 20: 'FLP', 30: 'GRL', 24: 'BLC', 2517: 'NFR', 26: 'PLT', 38: 'PIR', 2277: 'RON', 2550: 'ANG', 3607: 'GNA' };
export const UNIDADES = ['BLC', 'CBA T1', 'CBA T1 WH', 'CBA T2', 'CGR', 'FLP', 'GRL', 'MCC T1', 'MCC T2', 'NFR', 'PIR', 'PLT', 'RON', 'GNA'];
// o nome da unidade no Frota de Elite (gerot-base) → código do portal
export const ELITE2COD = { 'CDD CAMBORIU': 'BLC', 'CDD CUIABA': 'CBA T2', 'CUIABA': 'CBA T1 WH', 'CUIABA EMPURRADA': 'CBA T1', 'CDD RIO DE JANEIRO': 'CGR', 'CDD FLORIANOPOLIS': 'FLP', 'CDD GUARULHOS': 'GRL', 'CDI MACACU': 'MCC T2', 'MACACU EMPURRADA': 'MCC T1', 'CDD NOVA FRIBURGO': 'NFR', 'PIRAI EMPURRADA': 'PIR', 'CDD PELOTAS': 'PLT', 'CDD RONDONOPOLIS': 'RON', 'CDD GOIANIA': 'GNA' };
// as cores do Ranking do Gestão à Vista (farol-core.js)
export const clsPctMeta = (p, g = 99.95, y = 95) => p == null ? 'mut' : p >= g ? 'cg' : p >= y ? 'cy' : 'cr';
export const dispCls = p => p == null ? 'mut' : p >= 97 ? 'cg' : p >= 93 ? 'cy' : 'cr';
export const avgA = a => { const v = a.filter(x => x != null && isFinite(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const r1 = v => v == null ? null : Math.round(v * 10) / 10;
const normP = s => (s == null ? '' : String(s)).trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const somaD = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const diaDe = s => String(s || '').slice(0, 10);

/* ── DISPONIBILIDADE no dia: a foto daquele dia (disp_snapshot, ativos e indisponíveis por unidade);
   sem foto, a última foto de ativos até o dia + os eventos de indisponibilidade abertos no dia ── */
export function dispDia(dia, snap, eventos) {
  const at = {}, ind = {};
  const doDia = snap.filter(r => diaDe(r.data) === dia);
  if (doDia.length) { doDia.forEach(r => { at[r.unidade] = (at[r.unidade] || 0) + (+r.ativos || 0); ind[r.unidade] = (ind[r.unidade] || 0) + (+r.indisponiveis || 0); }); }
  else {
    const dias = [...new Set(snap.map(r => diaDe(r.data)).filter(d => d < dia))].sort(); const d0 = dias[dias.length - 1];
    if (!d0) return {};
    snap.filter(r => diaDe(r.data) === d0).forEach(r => { at[r.unidade] = (at[r.unidade] || 0) + (+r.ativos || 0); });
    eventos.forEach(e => { const p = diaDe(e.data_parada), v = e.data_retorno ? diaDe(e.data_retorno) : null;
      if (p && p <= dia && (!v || v > dia) && e.unidade && e.placa) ind[e.unidade] = (ind[e.unidade] || 0) + 1; });
  }
  const out = {};
  Object.keys(at).forEach(u => { const a = at[u], i = ind[u] || 0; if (a > 0) out[u] = (a - i) / a * 100; });
  return out;
}

/* ── PNEUS no dia: as réguas do pneusStats do farol-core, com as inspeções até o dia ──
   aferição = veículo com inspeção nos 30 dias até o dia (ref = fim do dia); milimetragem = pneu cuja média de
   menorMM das leituras até o dia não dá Recapar/Bloquear; calibragem = média do desvio das leituras COM pressão
   até o dia dentro de ±10% (empilhadeira e paleteira fora). Cadastro (status em uso) e placa ativa são os de hoje. */
export function pneusDia(dia, M) {
  const fim = new Date(dia + 'T23:59:59.999Z').getTime();
  const ins = M.inspections.filter(i => i.tireId != null && diaDe(i.dataInspecao) <= dia);
  const stAmig = x => { const k = String(x || '').toUpperCase().trim(); return ({ INSTALLED: 'Em uso', RODANDO: 'Em uso', STOCK: 'Estoque', ESTOQUE: 'Estoque', SCRAP: 'Sucata', SUCATA: 'Sucata' })[k] || (k || 'Sem status'); };
  const cad = {}; M.tires.forEach(t => { if (t.id != null) cad[t.id] = t; });
  const avg = (arr, f) => { const v = arr.map(f).filter(x => typeof x === 'number' && !isNaN(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const tipoV = {}; M.vehicles.forEach(v => { if (v && v.id != null) tipoV[v.id] = normP(v.tipo); });
  const semPressao = (vid, placa) => /EMPILHADEIRA|PALETEIRA/.test(tipoV[vid] || '') || /^EMP\d/.test(normP(placa).replace(/[^A-Z0-9]/g, ''));
  const porPneu = {}; ins.forEach(i => { (porPneu[i.tireId] = porPneu[i.tireId] || []).push(i); });
  let lista = Object.entries(porPneu).map(([tid, arr]) => {
    const c = cad[tid] || {}, rec = arr.reduce((a, b) => new Date(b.dataInspecao) > new Date(a.dataInspecao) ? b : a);
    const arrP = semPressao(rec.veiculoId ?? c.veiculoId, rec.placa || c.placa) ? [] : arr.filter(i => +i.pressaoMedida > 0 && +i.pressaoIdeal > 0);
    const menor = avg(arr, i => i.menorMM), st = menor == null ? null : menor < 2 ? 'Bloquear' : menor <= 3 ? 'Recapar' : menor <= 6 ? 'Regular' : 'Bom';
    return { cod: c._cod || rec._cod, status: c.status || null, placa: rec.placa || c.placa || '', veiculoId: rec.veiculoId ?? c.veiculoId, posicao: rec.posicao ?? c.posicao, serial: rec.serial || c.serial || '', st, desv: avg(arrP, i => i.desvioPressao), pIdeal: avg(arrP, i => i.pressaoIdeal), dt: rec.dataInspecao };
  });
  const inUse = lista.filter(t => stAmig(t.status) === 'Em uso'); if (inUse.length) lista = inUse;
  const vAtivo = new Set(M.vehicles.map(v => v.id).filter(x => x != null)), plAtiva = new Set(M.vehicles.map(v => normP(v.placa)).filter(Boolean));
  const ativo = (id, placa) => id != null ? vAtivo.has(id) : plAtiva.has(normP(placa));
  if (vAtivo.size) { const so = lista.filter(t => ativo(t.veiculoId, t.placa)); if (so.length) lista = so; }
  const porPos = {}; lista.forEach(t => { const k = (t.veiculoId == null || t.posicao == null) ? ('sem|' + (t.serial || t.dt)) : (t.veiculoId + '|' + t.posicao); const cur = porPos[k]; if (!cur || new Date(t.dt) > new Date(cur.dt)) porPos[k] = t; });
  const tires = Object.values(porPos);
  const veic = {}; ins.forEach(i => { if (i.veiculoId == null) return; if (vAtivo.size && !vAtivo.has(i.veiculoId)) return;
    const d = new Date(i.dataInspecao).getTime(); const cur = veic[i.veiculoId]; if (!cur || d > cur.dt) veic[i.veiculoId] = { cod: i._cod, dt: d }; });
  const out = {};
  const cods = new Set([...tires.map(t => t.cod), ...Object.values(veic).map(v => v.cod)].filter(Boolean));
  cods.forEach(cod => {
    const ts = tires.filter(t => t.cod === cod), vs = Object.values(veic).filter(v => v.cod === cod);
    const af = vs.length ? vs.filter(v => (fim - v.dt) <= 30 * 864e5).length / vs.length * 100 : null;
    const cnt = { Bloquear: 0, Recapar: 0, Regular: 0, Bom: 0 }; ts.forEach(t => { if (t.st) cnt[t.st]++; });
    const totMM = ts.filter(t => t.st).length, crit = cnt.Bloquear + cnt.Recapar, mm = totMM ? (totMM - crit) / totMM * 100 : null;
    const comP = ts.filter(t => t.pIdeal > 0 && t.desv != null), ca = comP.length ? comP.filter(t => Math.abs(t.desv) <= 10).length / comP.length * 100 : null;
    out[cod] = { af, mm, ca };
  });
  return out;
}

/* ── MENSAL do Frota de Elite: os registros do gerot-base (field, unit, vig 'AAAA-MM', real) ── */
export function mensalDe(recs, mes) {
  const MAP = { prev: 'pv', stVeic: 'sv', stEmp: 'se', civf: 'cf', conf: 'conf', osCritica: 'ck', blitz: 'blz' };
  const CLS = { pv: v => clsPctMeta(v), sv: v => clsPctMeta(v), se: v => clsPctMeta(v), cf: v => clsPctMeta(v), conf: v => clsPctMeta(v, 100, 90), blz: v => clsPctMeta(v, 100, 90), ck: v => v == null ? 'mut' : v >= 100 ? 'cg' : 'cr' };
  const out = {};
  (recs || []).forEach(r => { const k = MAP[r.field]; if (!k || r.vig !== mes) return;
    const cod = ELITE2COD[r.unit] || (UNIDADES.includes(r.unit) ? r.unit : null); if (!cod || r.real == null || !isFinite(r.real)) return;
    const v = k === 'ck' ? (r.real === 0 ? 100 : 0) : r.real;
    (out[cod] = out[cod] || {})[k] = { v: r1(v), cls: CLS[k](v), n: 0, b: [], f: 'mes' }; });
  return out;
}

/* ── a linha de um dia × unidade ── */
export function montaDia(dia, cod, { disp, pneus, mensal, ch, extras }) {
  const ind = {};
  const put = (k, v, cls, f) => { if (v == null || !isFinite(v)) return; ind[k] = { v: r1(v), cls, n: 0, b: [], f }; };
  if (disp && disp[cod] != null) put('dp', disp[cod], dispCls(disp[cod]), 'retro');
  const p = pneus && pneus[cod];
  if (p) { put('af', p.af, clsPctMeta(p.af, 95, 85), 'retro'); put('mm', p.mm, clsPctMeta(p.mm, 90, 75), 'retro'); put('ca', p.ca, clsPctMeta(p.ca, 90, 75), 'retro'); }
  Object.entries((mensal && mensal[cod]) || {}).forEach(([k, o]) => { ind[k] = o; });
  if (ch && ch[cod] && ch[cod].v != null) ind.ch = { v: ch[cod].v, cls: ch[cod].v >= 95 ? 'cg' : ch[cod].v >= 85 ? 'cy' : 'cr', n: 0, b: [], f: 'retro' };
  /* o checklist por tela do Ginfo (Frota 031120 · Armazém · Empurrada), dia a dia */
  if (ch && ch[cod] && ch[cod].porTela) for (const [tela, k] of Object.entries({ 'checklist-t2': 'chf', 'checklist-wh': 'cha', 'checklist-t1': 'che', 'checklist-t2-ret': 'chr' })) { const v = ch[cod].porTela[tela]; if (v != null) ind[k] = { v, cls: v >= 95 ? 'cg' : v >= 85 ? 'cy' : 'cr', n: 0, b: [] }; }
  /* MTTR, MTBF e SLA do mês (elite_snapshot), na mesma régua da foto diária (scripts/gav-ginfo-extra.mjs) */
  Object.entries((extras && extras[cod]) || {}).forEach(([k, o]) => { if (['mttr', 'mtbf', 'sla'].includes(k)) ind[k] = o; });
  if (ch && ch[cod]) { const c = ch[cod];
    if (c.tm != null) ind.ckt = { v: c.tm, cls: c.tm >= 2 ? 'cg' : 'cr', n: 0, b: [], f: 'retro' };
    if (c.sem != null) ind.ckp = { v: c.sem, cls: c.sem > 0 ? 'cr' : 'cg', n: 0, b: [], f: 'retro' };
    if (c.rap != null) ind.ckm = { v: c.rap, cls: c.rap > 0 ? 'cr' : 'cg', n: 0, b: [], f: 'retro' }; }
  if (ch && ch[cod] && ch[cod].os != null) ind.cko = { v: ch[cod].os, cls: '', n: 0, b: [], f: 'retro' };   // anomalias: checklists que abriram OS
  if (!Object.keys(ind).length) return null;
  const score = cod === 'ANG' ? null : avgA(['sv', 'se', 'cf', 'pv', 'al', 'os', 'dp', 'af', 'mm', 'ca'].map(k => ind[k] ? ind[k].v : null));
  return { dia, unidade: cod, dados: { score: r1(score), ind, retro: true } };
}

/* ── linha que JÁ existe (a foto de verdade, ou a parcial que o robô do Elite grava só com o checklist do dia):
   nenhum indicador gravado é tocado; entram só os que faltam, e o score só se estava vazio ── */
export function mesclaDia(ex, novo) {
  if (!novo) return null;
  const d = ex && ex.dados ? ex.dados : null; if (!d) return novo;
  const ind = d.ind || {}; const add = Object.entries(novo.dados.ind).filter(([k]) => !ind[k] || ind[k].v == null && !ind[k].b?.length);
  if (!add.length) return null;
  const ind2 = { ...ind }; add.forEach(([k, o]) => { ind2[k] = o; });
  const score = d.score != null ? d.score : r1(avgA(['sv', 'se', 'cf', 'pv', 'al', 'os', 'dp', 'af', 'mm', 'ca'].map(k => ind2[k] ? ind2[k].v : null)));
  return { dia: novo.dia, unidade: novo.unidade, dados: { ...d, score: novo.unidade === 'ANG' ? (d.score ?? null) : score, ind: ind2, retro: true }, mesclada: add.length };
}

/* ── o gerot-base de verdade, num vm (o desenho do scorecard-ics-check) ── */
export async function carregaElite(KEY, raiz) {
  const ctx = vm.createContext({ console, fetch, setTimeout, clearTimeout });
  vm.runInContext('globalThis.window = globalThis;', ctx);
  ctx.supabase = { createClient: () => ({ from(tab) { const st = { tab, sel: '*', qs: [] };
    const run = async () => { const url = `${SB}/rest/v1/${st.tab}?select=${encodeURIComponent(st.sel)}` + (st.qs.length ? '&' + st.qs.join('&') : '');
      const r = await fetch(url, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
      if (!r.ok) return { data: null, error: new Error(r.status + ' ' + (await r.text()).slice(0, 200)) }; return { data: await r.json(), error: null }; };
    const api = { select(s) { st.sel = s; return api; }, eq(c, v) { st.qs.push(`${c}=eq.${encodeURIComponent(v)}`); return api; },
      in(c, arr) { st.qs.push(`${c}=in.(${arr.map(x => '"' + x + '"').join(',')})`); return api; },
      maybeSingle() { return { then: (res, rej) => run().then(o => ({ data: o.data ? (o.data[0] || null) : null, error: o.error })).then(res, rej) }; },
      then(res, rej) { return run().then(res, rej); } }; return api; } }) };
  ctx.document = { createElement: () => ({ remove() {} }), head: { appendChild(el) { fetch(el.src).then(r => (r.ok ? r.text() : Promise.reject(new Error('http ' + r.status)))).then(t => vm.runInContext(t, ctx)).catch(() => { if (el.onerror) el.onerror(); }); } } };
  vm.runInContext(fs.readFileSync(raiz + '/assets/gerot-base.js', 'utf8'), ctx);
  return ctx.window.GerotBase.load();
}

async function lePag(KEY, tab, qs, ord = 'id') {
  const out = [];
  for (let off = 0; off < 500000; off += 1000) {
    const r = await fetch(`${SB}/rest/v1/${tab}?${qs}&order=${ord}&offset=${off}&limit=1000`, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
    if (!r.ok) throw new Error(`${tab}: ${r.status} ${(await r.text()).slice(0, 160)}`);
    const j = await r.json(); out.push(...j); if (j.length < 1000) break;
  }
  return out;
}

export async function main() {
  const KEY = process.env.GEM_SUPABASE_SERVICE_KEY;
  if (!KEY) { console.error('sem GEM_SUPABASE_SERVICE_KEY'); process.exit(1); }
  const SECO = process.env.GAV_SECO === '1';
  const SO = String(process.env.GAV_SO || '').split(',').map(x => x.trim()).filter(Boolean);
  const RAIZ = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
  const brt = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const ok = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const DE = ok(process.env.GAV_DE) ? process.env.GAV_DE : '2026-11-01';
  const ATE = ok(process.env.GAV_ATE) ? process.env.GAV_ATE : somaD(brt, -1);
  if (ATE < DE) { console.log(`nada a fazer: ${DE} > ${ATE}`); return; }
  const dias = []; for (let d = DE; d <= ATE; d = somaD(d, 1)) dias.push(d);
  console.log(`retro ${DE} → ${ATE} (${dias.length} dias)${SECO ? ' · SECO' : ''}`);

  /* o que já existe não é tocado */
  const JA = {}; (await lePag(KEY, 'gav_diario', `select=dia,unidade,dados&dia=gte.${DE}&dia=lte.${ATE}`, 'dia,unidade')).forEach(r => { JA[`${diaDe(r.dia)}|${r.unidade}`] = r; });
  const jaKeys = {}; Object.values(JA).forEach(r => { const k = Object.keys((r.dados && r.dados.ind) || {}).sort().join(','); jaKeys[k] = (jaKeys[k] || 0) + 1; });
  console.log(`já na gav_diario no período: ${Object.keys(JA).length} dia × unidade` + Object.entries(jaKeys).map(([k, n]) => `\n  ${n} linha(s) com: ${k || '(sem indicador)'}`).join(''));

  /* fontes */
  const snap = await lePag(KEY, 'disp_snapshot', `select=id,data,unidade,ativos,indisponiveis&data=gte.${somaD(DE, -45)}&data=lte.${ATE}`);
  const eventos = await lePag(KEY, 'indisponibilidade', `select=id,unidade,placa,data_parada,data_retorno&or=(data_retorno.is.null,data_retorno.gte.${DE})`);
  console.log(`disp_snapshot: ${snap.length} linhas · eventos de indisponibilidade: ${eventos.length}`);
  const M = { vehicles: [], tires: [], inspections: [] };
  for (const bid of Object.keys(PNEUS_BRANCH)) {
    const r = await fetch(`${SB}/rest/v1/snapshot?branch_id=eq.${bid}&select=endpoint,data`, { headers: H });
    if (!r.ok) { console.log(`::warning::Prolog branch ${bid}: ${r.status}`); continue; }
    (await r.json()).forEach(x => { if (!M[x.endpoint]) return; (Array.isArray(x.data) ? x.data : []).forEach(rec => { rec._cod = PNEUS_BRANCH[bid]; M[x.endpoint].push(rec); }); });
  }
  console.log(`Prolog: ${M.vehicles.length} veículos · ${M.tires.length} pneus · ${M.inspections.length} medidas`);
  let recs = [];
  try { recs = await carregaElite(KEY, RAIZ); console.log(`Frota de Elite: ${recs.length} registros`); } catch (e) { console.log(`::warning::Frota de Elite não leu: ${e.message}`); }
  let chk = null; try { chk = await import('./checklist-dia.mjs'); } catch (e) {}
  let ext = null; try { ext = await import('./gav-ginfo-extra.mjs'); } catch (e) { console.log(`::warning::gav-ginfo-extra: ${e.message}`); }
  const extPorMes = {};
  const hist = chk ? await lePag(KEY, 'ginfo_hist', `select=dia,chave,data&dia=gte.${DE}&dia=lte.${ATE}&chave=in.(checklist-t2-dia,checklist-t1-dia,checklist-wh-dia,checklist-t2-ret-dia)`, 'dia,chave') : [];
  console.log(`checklist (ginfo_hist): ${hist.length} telas-dia`);

  /* monta */
  const linhas = [], cont = { retro: {}, mes: {} }, mensalPorMes = {}; let novas = 0, mescladas = 0, intactas = 0;
  for (const dia of dias) {
    const mes = dia.slice(0, 7);
    const mensal = mensalPorMes[mes] || (mensalPorMes[mes] = mensalDe(recs, mes));
    const disp = dispDia(dia, snap, eventos), pneus = pneusDia(dia, M);
    if (ext && !(mes in extPorMes)) { const vig = `${mes.slice(5, 7)}/${mes.slice(0, 4)}`;
      const fx = await ext.leExtras({ SB, KEY, vig }); extPorMes[mes] = ext.montaExtras({ disp: fx.disp, sla: fx.sla }); }
    const extras = ext ? extPorMes[mes] : null;
    let ch = null; if (chk) { const hs = hist.filter(h => diaDe(h.dia) === dia); if (hs.length) ch = chk.chkPorUnidade(Object.fromEntries(hs.map(h => [h.chave.replace(/-dia$/, ''), h.data]))); }
    for (const cod of [...UNIDADES, 'ANG']) {
      const n0 = montaDia(dia, cod, { disp, pneus, mensal, ch, extras }); if (!n0) continue;
      /* GAV_SO=chf,cha,che: completa SÓ esses indicadores (para não mexer no resto das fotos de verdade) */
      if (SO.length) { n0.dados.ind = Object.fromEntries(Object.entries(n0.dados.ind).filter(([k]) => SO.includes(k))); if (!Object.keys(n0.dados.ind).length) continue; }
      const ex = JA[`${dia}|${cod}`]; const l = ex ? mesclaDia(ex, n0) : n0;
      if (!l) { intactas++; continue; }
      if (ex) mescladas++; else novas++;
      const antes = ex && ex.dados && ex.dados.ind ? ex.dados.ind : {};
      Object.entries(l.dados.ind).forEach(([k, o]) => { if (!antes[k] && o.f) cont[o.f][k] = (cont[o.f][k] || 0) + 1; });
      delete l.mesclada;
      if (SO.length && ex) { if (ex.dados && ex.dados.retro) l.dados.retro = true; else delete l.dados.retro; }   /* completar a foto de verdade não a marca como reconstruída */
      l.updated_at = new Date().toISOString(); linhas.push(l);
    }
  }
  console.log(`linhas a gravar: ${linhas.length} (dia × unidade) em ${new Set(linhas.map(l => l.dia)).size} dias · ${novas} novas · ${mescladas} completadas (só os indicadores que faltavam) · ${intactas} já completas, intactas`);
  console.log('  por dia (retro): ' + Object.entries(cont.retro).map(([k, n]) => `${k} ${n}`).join(' · '));
  console.log('  mensal (Frota de Elite): ' + Object.entries(cont.mes).map(([k, n]) => `${k} ${n}`).join(' · '));
  const semScore = linhas.filter(l => l.unidade !== 'ANG' && l.dados.score == null).length; if (semScore) console.log(`  sem score: ${semScore}`);
  if (SECO || !linhas.length) { console.log(SECO ? 'seco: nada gravado' : 'nada a gravar'); return; }
  let grav = 0;
  for (let i = 0; i < linhas.length; i += 200) {
    const lote = linhas.slice(i, i + 200);
    const res = await fetch(`${SB}/rest/v1/gav_diario?on_conflict=dia,unidade`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(lote) });
    if (!res.ok) { console.log(`::error::gav_diario não gravou: ${res.status} ${(await res.text()).slice(0, 200)}`); process.exit(1); }
    grav += lote.length;
  }
  console.log(`gravado: ${grav} linhas`);
}

if (process.argv[1] && /gav-retro\.mjs$/.test(process.argv[1])) await main();
