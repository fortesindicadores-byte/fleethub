// ============================================================================
// Indicadores do Ginfo que a foto diária (gav_diario) passou a levar em 16/12/2026
// (Renan: "Faltam indicadores aí… Resíduos, MTBF e MTTR, Indisp. Manutenção (pode
// chamar de Indisp. Ginfo)" · "O que a sonda ainda não busca, faça entrar e buscar"):
//   res  = 1.5 Descarte de Resíduos: pendências (LO ou AF fora do OK, documentos de
//          fornecedor vencidos e CDF pendente), do ginfo_snapshot residuos-*
//   ig   = 2.1 Indisp. Ginfo: "Indisp. Total" da tela 2.1 Indisp. Manut. Veículos (mês corrente)
//   tel  = 1.1 % da frota sem telemetria (a parcela "% Telemetria" da mesma tela)
//   mttr · mtbf = 2.4 MTBF e MTTR do mês (elite_snapshot `disponibilidade`, em horas)
//   sla  = 2.4 SLA de atendimento do mês (elite_snapshot `sla-manutencao`)
// MTTR, MTBF e Indisp. Ginfo levam a meta `m` na própria foto: a regra do Termômetro,
// melhor que o 3º quartil das unidades no dia. Funções puras + uma leitura.
// ============================================================================
import { codDaFilial } from './checklist-dia.mjs';
const NK = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const kOf = (r, ...ns) => { const ks = Object.keys(r || {}); for (const n of ns) { const k = ks.find(x => NK(x) === NK(n)); if (k) return k; } return null; };
const num = v => { if (v == null || v === '') return null; if (typeof v === 'number') return isFinite(v) ? v : null; let s = String(v).replace(/[%\s]/g, ''); if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.'); const n = parseFloat(s); return isFinite(n) ? n : null; };
const pct = v => { const n = num(v); return n == null ? null : Math.abs(n) <= 1.5 ? n * 100 : n; };
/* duração do Ginfo → horas: "hh:mm:ss", fração de dia do Excel (≤ 2) ou segundos */
export const horas = v => { if (v == null || v === '') return null; const m = String(v).match(/(\d+):(\d+)(?::(\d+))?/); if (m) return (+m[1]) + (+m[2]) / 60 + (+(m[3] || 0)) / 3600; const n = num(v); if (n == null) return null; return Math.abs(n) <= 2 ? n * 24 : n / 3600; };
const r1 = v => v == null ? null : Math.round(v * 10) / 10;
/* quartil por interpolação (o do Excel) */
export function quartil(vs, q) { const a = vs.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); if (!a.length) return null; const p = (a.length - 1) * q, i = Math.floor(p); return a[i] + (a[Math.min(i + 1, a.length - 1)] - a[i]) * (p - i); }
/* meta "melhor que o 3º quartil": menor é melhor → abaixo do 1º quartil dos valores; maior é melhor → acima do 3º */
const metaQ = (vs, menor) => vs.filter(v => v != null).length >= 4 ? quartil(vs, menor ? 0.25 : 0.75) : null;
const clsQ = (v, m, menor) => v == null ? 'mut' : m == null ? '' : (menor ? v <= m : v >= m) ? 'cg' : 'cr';

/* { cod: { res:{…}, ig:{…}, tel:{…}, mttr:{…}, mtbf:{…}, sla:{…} } } */
/* MTTR e MTBF (horas) por unidade a partir das linhas da tela 2.4 do Ginfo; meta = o quartil das unidades.
   f = 'acum' (do dia 1 até o dia, Renan, 17/12/2026: "Sim, acumulado no dia") ou 'mes' (o mês do Elite) */
export function mttrDe(disp, f = 'mes') {
  const MT = {}, out = {};
  (disp || []).forEach(r => { const c = codDaFilial(r[kOf(r, 'Filial')], ''); if (!c) return; MT[c] = { mttr: horas(r[kOf(r, 'MTTR Veículos')]), mtbf: horas(r[kOf(r, 'MTBF Veículos')]) }; });
  const mR = metaQ(Object.values(MT).map(o => o.mttr), true), mB = metaQ(Object.values(MT).map(o => o.mtbf), false);
  Object.entries(MT).forEach(([c, o]) => { const u = out[c] = {};
    if (o.mttr != null) u.mttr = { v: r1(o.mttr), m: r1(mR), cls: clsQ(o.mttr, mR, true), n: 0, b: [], f };
    if (o.mtbf != null) u.mtbf = { v: r1(o.mtbf), m: r1(mB), cls: clsQ(o.mtbf, mB, false), n: 0, b: [], f }; });
  return out;
}
export function montaExtras({ resFilial = [], resCdf = [], indFilial = [], indPlacas = [], disp = [], dispDia = [], sla = [] }, B = 25) {
  const out = {}, U = c => (out[c] = out[c] || {});
  /* ── Resíduos ── */
  const R = {};
  resFilial.forEach(r => { const c = codDaFilial(r[kOf(r, 'Filial')], ''); if (!c) return; const o = R[c] = R[c] || {};
    o.lo = String(r[kOf(r, 'Status LO')] ?? '').trim(); o.af = String(r[kOf(r, 'Status AF')] ?? '').trim();
    o.venc = (o.venc || 0) + (num(r[kOf(r, 'Documentos Vencidos')]) || 0); o.v120 = (o.v120 || 0) + (num(r[kOf(r, 'Vencendo 120 dias')]) || 0); o.tem = true; });
  resCdf.forEach(r => { const c = codDaFilial(r[kOf(r, 'Filial')], ''); if (!c) return; const o = R[c] = R[c] || {}; o.cdf = (o.cdf || 0) + (num(r[kOf(r, 'CDF PENDENTE', 'CDF Pendente')]) || 0); o.tem = true; });
  Object.entries(R).forEach(([c, o]) => { if (!o.tem) return; const b = [], ruim = s => s && NK(s) !== 'OK';
    if (ruim(o.lo)) b.push({ Item: 'Licença de Operação (LO)', 'Situação': o.lo, Quantidade: 1, Status: 'Vencida', _s: 'cr' });
    if (ruim(o.af)) b.push({ Item: 'Autorização de Funcionamento (AF)', 'Situação': o.af, Quantidade: 1, Status: 'Vencida', _s: 'cr' });
    if (o.venc) b.push({ Item: 'Documentos de fornecedor vencidos', 'Situação': 'Vencido', Quantidade: o.venc, Status: 'Vencida', _s: 'cr' });
    if (o.cdf) b.push({ Item: 'CDF pendente', 'Situação': 'Pendente', Quantidade: o.cdf, Status: 'Vencida', _s: 'cr' });
    const v = b.reduce((s, x) => s + x.Quantidade, 0);
    if (o.v120) b.push({ Item: 'Documentos vencendo em até 120 dias', 'Situação': 'A vencer', Quantidade: o.v120, Status: 'Atenção', _s: 'cy' });
    U(c).res = { v, cls: v > 0 ? 'cr' : 'cg', n: b.length, nf: v, b };
    /* IVs dos Resíduos (Renan, 17/12/2026): licenças, documentos de fornecedor, CDF e o que vence em 120 dias */
    const q = (k, val, cls, filtro) => { U(c)[k] = { v: val, cls, n: 0, b: b.filter(filtro) }; };
    q('rla', (ruim(o.lo) ? 1 : 0) + (ruim(o.af) ? 1 : 0), ruim(o.lo) || ruim(o.af) ? 'cr' : 'cg', x => /LO|AF/.test(x.Item));
    q('rdv', o.venc || 0, o.venc ? 'cr' : 'cg', x => /vencidos/.test(x.Item));
    q('rcd', o.cdf || 0, o.cdf ? 'cr' : 'cg', x => /CDF/.test(x.Item));
    q('r12', o.v120 || 0, o.v120 ? 'cy' : 'cg', x => /120/.test(x.Item)); });
  /* ── Indisp. Ginfo e telemetria ── */
  const IG = {};
  indFilial.forEach(r => { const c = codDaFilial(r[kOf(r, 'Filial')], ''); if (!c) return;
    IG[c] = { v: pct(r[kOf(r, 'Indisp. Total')]), tel: pct(r[kOf(r, '% Telemetria')]), man: pct(r[kOf(r, '% Manutencao', '% Manutenção')]), st: pct(r[kOf(r, '% Stress Test')]), con: pct(r[kOf(r, 'Indisp. Contratada')]) }; });
  const mIg = metaQ(Object.values(IG).map(o => o.v), true);
  const PL = {};
  indPlacas.forEach(r => { const c = codDaFilial(r[kOf(r, 'Filial')], r[kOf(r, 'Projeto')]); if (!c) return; (PL[c] = PL[c] || []).push(r); });
  Object.entries(IG).forEach(([c, o]) => { if (o.v == null) return; const rs = PL[c] || [], k = n => kOf(rs[0] || {}, n);
    const lin = rs.map(r => ({ Placa: r[k('Placa')], Projeto: r[k('Projeto')] ?? '', 'Tipo veículo': r[k('Tipo Veículo')] ?? '', 'Stress Test': r[k('Stress Test')] ?? '', 'Horas manutenção': r1(horas(r[k('Horas Manutenção')])) ?? 0, 'Dias sem telemetria': num(r[k('Dias Sem Telemetria')]) ?? 0, 'Indisp. (%)': r1(pct(r[k('Indisp. Total')])) ?? 0 }));
    const b = lin.filter(x => x['Indisp. (%)'] > 0).sort((x, y) => y['Indisp. (%)'] - x['Indisp. (%)']).map(x => Object.assign(x, { _s: 'cr' }));
    U(c).ig = { v: r1(o.v), m: r1(mIg), cls: clsQ(o.v, mIg, true), n: b.length, nf: b.length, b: b.slice(0, B), ab: { man: r1(o.man), tel: r1(o.tel), st: r1(o.st), con: r1(o.con) } };
    if (o.tel != null) { const bt = lin.filter(x => x['Dias sem telemetria'] > 0).sort((x, y) => y['Dias sem telemetria'] - x['Dias sem telemetria']).map(x => ({ Placa: x.Placa, Projeto: x.Projeto, 'Tipo veículo': x['Tipo veículo'], 'Dias sem telemetria': x['Dias sem telemetria'], _s: 'cr' }));
      U(c).tel = { v: r1(o.tel), cls: o.tel > 0.05 ? 'cr' : 'cg', n: bt.length, nf: bt.length, b: bt.slice(0, B) }; } });
  /* ── MTTR e MTBF (horas): acumulado do mês até o dia (dispDia), senão o do mês do Elite; SLA de atendimento, do mês ── */
  Object.entries(mttrDe(dispDia && dispDia.length ? dispDia : disp, dispDia && dispDia.length ? 'acum' : 'mes')).forEach(([c, o]) => Object.assign(U(c), o));
  sla.forEach(r => { const c = codDaFilial(r[kOf(r, 'Filial')], ''), v = pct(r[kOf(r, 'SLA Atendimento')]); if (!c || v == null) return; U(c).sla = { v: r1(v), cls: v >= 75 ? 'cg' : v >= 65 ? 'cy' : 'cr', n: 0, b: [], f: 'mes' }; });
  return out;
}
/* a leitura: as quatro tabelas do robô do Ginfo e o mês do Elite (vig = MM/AAAA) */
export async function leExtras({ SB, KEY, vig, dia, hist }) {
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
  /* hist = refazer um dia passado: a exportação daquele dia, guardada em ginfo_hist */
  const g = async ch => { try { const r = await fetch(hist && dia ? `${SB}/rest/v1/ginfo_hist?chave=eq.${ch}&dia=eq.${dia}&select=data` : `${SB}/rest/v1/ginfo_snapshot?chave=eq.${ch}&select=data`, { headers: H }); const j = r.ok ? await r.json() : []; return Array.isArray(j[0] && j[0].data) ? j[0].data : []; } catch (e) { return []; } };
  const e = async ind => { try { const r = await fetch(`${SB}/rest/v1/elite_snapshot?indicador=eq.${ind}&vigencia=eq.${encodeURIComponent(vig)}&escopo=eq.mes&select=data`, { headers: H }); const j = r.ok ? await r.json() : []; return Array.isArray(j[0] && j[0].data) ? j[0].data : []; } catch (x) { return []; } };
  const [resFilial, resCdf, indFilial, indPlacas, disp, sla] = await Promise.all([g('residuos-filial'), g('residuos-cdf-filial'), g('indisp-manut-filial'), g('indisp-manut-placas'), e('disponibilidade'), e('sla-manutencao')]);
  let dispDia = [];
  if (dia) try { const r = await fetch(`${SB}/rest/v1/ginfo_hist?chave=eq.mttr-acum-dia&dia=eq.${dia}&select=data`, { headers: H }); const j = r.ok ? await r.json() : []; dispDia = Array.isArray(j[0] && j[0].data) ? j[0].data : []; } catch (x) {}
  return { resFilial, resCdf, indFilial, indPlacas, disp, dispDia, sla };
}
