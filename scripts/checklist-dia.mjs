// ============================================================================
// Checklist dia a dia para a RPS (Renan, 29/11/2026: "ali é Gestão à Vista. Melhor
// ter dia a dia. Se quiser olhar semana, olho semana").
//
// O robô do Elite (modo `dia`) exporta as três telas de aderência do Ginfo com a
// data inicial = final = o dia: 1.3 ADERÊNCIA FROTA - 031120 (T2, coluna Aderência),
// 1.3 ADERÊNCIA EMPURRADA (T1, Aderência Saída) e 1.3 ADERÊNCIA ARMAZÉM (empilhadeira,
// Aderência). As linhas cruas vão para ginfo_hist (chave `checklist-<t2|t1|wh>-dia`,
// dia = o dia do resultado) e o valor por unidade entra em gav_diario.dados.ind.ch.
// A mesma régua do gerot-base (colunas, tier pelo projeto, peso por viagens).
// ============================================================================
export const CHK_TELAS = {
  'checklist-t2': { col: ['Aderência'], peso: ['Viagens'], proj: '' },
  'checklist-t1': { col: ['Aderência Saída'], peso: ['Viagens'], proj: 'EMPURRADA' },
  'checklist-wh': { col: ['Aderência'], peso: ['Realizados'], proj: 'APOIO' },
  // a mesma tela 1.3 - ADERÊNCIA FROTA - 031120 com o filtro Tipo = Retorno (Renan, 16/12/2026: "Checklist pode ter saída, retorno e
  // quantidade de anomalias"). Fica fora do `ch` e do `chf` (que são a saída, como o Frota de Elite): vira o IV chr.
  'checklist-t2-ret': { col: ['Aderência'], peso: ['Viagens'], proj: '', extra: true },
};
const NK = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const FIL2COD = {
  'CDD CAMBORIU': 'BLC', 'BALNEARIO CAMBORIU': 'BLC',
  'CDD CUIABA': 'CBA T2', 'CUIABA': 'CBA T1 WH', 'CUIABA EMPURRADA': 'CBA T1',
  'CDD RIO DE JANEIRO': 'CGR', 'CAMPO GRANDE': 'CGR',
  'CDD FLORIANOPOLIS': 'FLP', 'FLORIANOPOLIS': 'FLP',
  'CDD GUARULHOS': 'GRL', 'GUARULHOS': 'GRL',
  'CDI MACACU': 'MCC T2', 'MACACU EMPURRADA': 'MCC T1', 'CACHOEIRAS DE MACACU': 'MCC T2', 'MACACU': 'MCC T2',
  'CDD NOVA FRIBURGO': 'NFR', 'NOVA FRIBURGO': 'NFR',
  'PIRAI EMPURRADA': 'PIR', 'PIRAI': 'PIR',
  'CDD PELOTAS': 'PLT', 'PELOTAS': 'PLT',
  'CDD RONDONOPOLIS': 'RON', 'RONDONOPOLIS': 'RON',
  'CDD GOIANIA': 'GNA', 'GOIANIA': 'GNA',
};
function refine(cod, proj) {
  if (!cod) return cod; const p = NK(proj);
  if (cod.startsWith('CBA')) { if (/EMPURRAD/.test(p)) return 'CBA T1'; if (/APOIO|EMPILHADEIRA|\bWH\b/.test(p)) return 'CBA T1 WH'; if (/ROTA|CDD|AUTO SERVICO/.test(p)) return 'CBA T2'; }
  if (cod.startsWith('MCC')) { if (/EMPURRAD/.test(p)) return 'MCC T1'; if (/ROTA|CDI|CDD|AUTO SERVICO/.test(p)) return 'MCC T2'; }
  return cod;
}
export const codDaFilial = (filial, proj) => refine(FIL2COD[NK(filial)] || null, proj);
const kOf = (r, ...ns) => { const ks = Object.keys(r); for (const n of ns) { const k = ks.find(x => NK(x) === NK(n)); if (k) return k; } return null; };
function numVal(v) { if (v == null || v === '') return null; if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).replace(/[%\s]/g, ''); if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.'); const n = parseFloat(s); return isFinite(n) ? n : null; }
/* "00:04:48" → 4,8 minutos */
const minVal = v => { if (v == null || v === '') return null; const m = String(v).match(/(\d+):(\d+)(?::(\d+))?/); if (m) return (+m[1]) * 60 + (+m[2]) + (+(m[3] || 0)) / 60; const n = numVal(v); return n == null ? null : n <= 1 ? n * 1440 : n; };
const pctVal = v => { const n = numVal(v); return n == null ? null : Math.abs(n) <= 1.5 ? n * 100 : n; };

/* { 'CBA T1': {v, peso, telas:[...]}, ... } a partir das linhas das três telas do dia */
export function chkPorUnidade(porTela) {
  const g = {};
  for (const [tela, rows] of Object.entries(porTela || {})) {
    const o = CHK_TELAS[tela]; if (!o || !Array.isArray(rows) || !rows.length) continue;
    const s = rows[0], kFil = kOf(s, 'Filial'), kVal = kOf(s, ...o.col), kPeso = kOf(s, ...o.peso), kOs = tela === 'checklist-t2' ? kOf(s, 'Checklist com OS') : null,
      kTm = tela === 'checklist-t2' ? kOf(s, 'Tempo Médio') : null, kSem = tela === 'checklist-t2' ? kOf(s, 'Placas sem Checklist') : null,
      kRap = tela === 'checklist-wh' ? kOf(s, 'Realizados < Tempo mín', 'Realizados < Tempo min') : null;
    if (!kFil || !kVal) continue;
    rows.forEach(r => {
      const cod = codDaFilial(r[kFil], o.proj), v = pctVal(r[kVal]); if (!cod || v == null) return;
      const p = kPeso ? numVal(r[kPeso]) : null;
      const x = g[cod] = g[cod] || { s: 0, sp: 0, vs: [], telas: [], por: {}, os: null, tm: 0, tmp: 0, sem: null, rap: null };
      // anomalias = checklists que abriram OS (coluna "Checklist com OS" da tela 031120)
      if (kOs) { const n = numVal(r[kOs]); if (n != null) x.os = (x.os || 0) + n; }
      /* tempo médio do checklist (ponderado pelas viagens) e placas sem checklist (tela 031120); no Armazém, os realizados abaixo do tempo mínimo */
      if (kTm) { const m = minVal(r[kTm]); if (m != null && m > 0) { const w = p != null && p > 0 ? p : 1; x.tm += m * w; x.tmp += w; } }
      if (kSem) { const n = numVal(r[kSem]); if (n != null) x.sem = (x.sem || 0) + n; }
      if (kRap) { const n = numVal(r[kRap]); if (n != null) x.rap = (x.rap || 0) + n; }
      if (!o.extra) { x.vs.push(v); x.telas.push(tela); if (p != null && p > 0) { x.s += v * p; x.sp += p; } }
      const t = x.por[tela] = x.por[tela] || { s: 0, sp: 0, vs: [] }; t.vs.push(v); if (p != null && p > 0) { t.s += v * p; t.sp += p; }
    });
  }
  const out = {};
  for (const [c, x] of Object.entries(g)) {
    const v = !x.vs.length ? null : x.sp > 0 && x.vs.length === x.telas.length ? x.s / x.sp : x.vs.reduce((a, b) => a + b, 0) / x.vs.length;
    const porTela = {};
    for (const [tela, t] of Object.entries(x.por)) { const tv = t.sp > 0 ? t.s / t.sp : t.vs.reduce((a, b) => a + b, 0) / t.vs.length; porTela[tela] = Math.round(tv * 10) / 10; }
    out[c] = { v: v == null ? null : Math.round(v * 10) / 10, peso: x.sp || null, telas: [...new Set(x.telas)], porTela, os: x.os, tm: x.tmp > 0 ? Math.round(x.tm / x.tmp * 10) / 10 : null, sem: x.sem, rap: x.rap };
  }
  return out;
}
/* o indicador no formato do gav_diario (meta 95%, faixas do Frota de Elite) */
export const chkInd = v => ({ v, cls: v == null ? 'mut' : v >= 95 ? 'cg' : v >= 85 ? 'cy' : 'cr', n: 0, b: [] });

/* O CHECKLIST DIVIDIDO COMO NO GINFO (Renan, 16/12/2026: "acho que pode dividir igual o Ginfo"): além do `ch` (as três telas juntas),
   a foto guarda um indicador por tela: chf = 1.3 Aderência Frota 031120 · cha = 1.3 Aderência Armazém · che = 1.3 Aderência Empurrada. */
export const CHK_IND = { 'checklist-t2': 'chf', 'checklist-wh': 'cha', 'checklist-t1': 'che', 'checklist-t2-ret': 'chr' };
/* as telas do Ginfo que o modo `dia` grava no ginfo_hist (chave `<tela>-dia`) */
export const CHK_HIST = ['checklist-t2-dia', 'checklist-t1-dia', 'checklist-wh-dia', 'checklist-t2-ret-dia'];
export function chkPoe(ind, o, extra) {
  if (!ind || !o) return ind;
  if (o.v != null && !(extra && extra.soFalta && ind.ch)) ind.ch = Object.assign(chkInd(o.v), extra && extra.f ? { f: extra.f } : {});
  for (const [tela, k] of Object.entries(CHK_IND)) { const v = o.porTela ? o.porTela[tela] : null; if (v == null) continue; if (extra && extra.soFalta && ind[k]) continue; ind[k] = Object.assign(chkInd(v), extra && extra.f ? { f: extra.f } : {}); }
  if (o.os != null && !(extra && extra.soFalta && ind.cko)) ind.cko = Object.assign({ v: o.os, cls: '', n: 0, b: [] }, extra && extra.f ? { f: extra.f } : {});
  /* ckt = tempo médio do checklist (min, meta 2) · ckp = placas sem checklist · ckm = Armazém, realizados abaixo do tempo mínimo */
  const qtd = (k, v, cls) => { if (v == null || (extra && extra.soFalta && ind[k])) return; ind[k] = Object.assign({ v, cls, n: 0, b: [] }, extra && extra.f ? { f: extra.f } : {}); };
  qtd('ckt', o.tm, o.tm == null ? 'mut' : o.tm >= 2 ? 'cg' : 'cr');
  qtd('ckp', o.sem, o.sem > 0 ? 'cr' : 'cg');
  qtd('ckm', o.rap, o.rap > 0 ? 'cr' : 'cg');
  return ind;
}
