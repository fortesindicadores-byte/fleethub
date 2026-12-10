// Quais abas do Sheets que o portal lê são preenchidas à mão e quais puxam de
// outra planilha. Baixa cada workbook como .xlsx (o export leva as fórmulas) e,
// por aba, conta células com valor e com fórmula e lista as funções de matriz
// (IMPORTRANGE, QUERY, FILTER, ARRAYFORMULA…) e onde estão. Só contagens no log.
import XLSX from 'xlsx';
import { WB, BASES } from './sheets-bases.mjs';

const ARR = /(IMPORTRANGE|QUERY|FILTER|ARRAYFORMULA|IMPORTDATA|IMPORTXML|IMPORTHTML|IMPORTFEED|SORT|UNIQUE|GOOGLEFINANCE|IMPORTJSON)\s*\(/gi;
const nomeWB = Object.fromEntries(Object.entries(WB).map(([k, v]) => [v, k]));
const usadas = {};
for (const b of BASES) { (usadas[b.id] ||= new Set()).add(b.sheet || ('gid:' + b.gid)); }

for (const [id, set] of Object.entries(usadas)) {
  let wb;
  try {
    const r = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`, { redirect: 'follow' });
    if (!r.ok) { console.log(`\n### ${nomeWB[id] || id}: export HTTP ${r.status}`); continue; }
    wb = XLSX.read(Buffer.from(await r.arrayBuffer()), { cellFormula: true, cellDates: false, sheetStubs: false });
  } catch (e) { console.log(`\n### ${nomeWB[id] || id}: ERRO ${e.message}`); continue; }
  console.log(`\n### ${nomeWB[id] || id} · abas no arquivo: ${wb.SheetNames.length} · o portal lê: ${[...set].join(' | ')}`);
  for (const nome of wb.SheetNames) {
    const usa = set.has(nome) ? ' ← PORTAL LÊ' : '';
    const ws = wb.Sheets[nome]; let val = 0, form = 0; const fun = {}; const ond = [];
    for (const k of Object.keys(ws)) {
      if (k[0] === '!') continue; const c = ws[k];
      if (c.f) {
        form++; const f = String(c.f); let m; ARR.lastIndex = 0;
        while ((m = ARR.exec(f))) { const n = m[1].toUpperCase(); fun[n] = (fun[n] || 0) + 1; if (ond.length < 6) ond.push(`${k}:${n}`); }
      } else if (c.v !== undefined && c.v !== '') val++;
    }
    const rng = ws['!ref'] || '-';
    const tipo = Object.keys(fun).length ? 'PUXA DE FÓRMULA' : (form > val * 0.5 && form > 20 ? 'fórmulas' : 'VALORES (digitado/colado)');
    console.log(`  ${nome}${usa} · ${rng} · valores ${val} · fórmulas ${form} · ${tipo}${Object.keys(fun).length ? ' · ' + Object.entries(fun).map(([a, b]) => a + '×' + b).join(' ') + ' em ' + ond.join(' ') : ''}`);
  }
}
