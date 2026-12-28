// Dump das abas do workbook "Metas Diretor" para planejar o painel.
// Roda via GitHub Actions (o sandbox não alcança docs.google).
const ID = '1lZixK13JKO4zKUJZ5CwdqcPyPLKQDVGxa1o2v1t_tN8';

const TABS = [
  { name: 'Regras',       q: 'gid=0' },
  { name: 'Indicador 1',  q: 'gid=410676465' },
  { name: 'Indicador 2',  q: 'gid=1177655149' },
  { name: 'Indicador 3',  q: 'gid=1358349252' },
  { name: 'Indicador 4',  q: 'gid=1055877945' },
  { name: 'Indicador 5',  q: 'gid=523073816' },
  { name: 'Ebitda',       q: 'sheet=' + encodeURIComponent('Ebitda') },
  { name: 'Perdas',       q: 'sheet=' + encodeURIComponent('Perdas') },
];

function parse(txt) {
  const s = txt.indexOf('{');
  const e = txt.lastIndexOf('}');
  return JSON.parse(txt.slice(s, e + 1));
}

function cellVal(c) {
  if (!c) return '';
  if (c.v == null) return '';
  return String(c.v);
}

async function dump(tab) {
  const url = `https://docs.google.com/spreadsheets/d/${ID}/gviz/tq?${tab.q}&tqx=out:json`;
  console.log('\n\n============================================================');
  console.log(`ABA: ${tab.name}   (${tab.q})`);
  console.log('============================================================');
  let r;
  try {
    r = await fetch(url);
  } catch (e) {
    console.log('  ERRO fetch:', e.message);
    return;
  }
  if (!r.ok) { console.log('  HTTP', r.status); return; }
  const txt = await r.text();
  let j;
  try { j = parse(txt); } catch (e) { console.log('  ERRO parse:', e.message, '\n  raw:', txt.slice(0, 300)); return; }
  if (j.status !== 'ok') { console.log('  status:', j.status, JSON.stringify(j.errors || {})); return; }
  const cols = (j.table.cols || []).map((c, i) => `[${i}] ${c.label || c.id || ''}${c.type ? ' <' + c.type + '>' : ''}`);
  console.log('COLUNAS (', cols.length, '):');
  cols.forEach(c => console.log('   ', c));
  const rows = j.table.rows || [];
  console.log('LINHAS:', rows.length);
  const n = Math.min(rows.length, 25);
  console.log(`\nPRIMEIRAS ${n} LINHAS:`);
  for (let i = 0; i < n; i++) {
    const cells = (rows[i].c || []).map(cellVal);
    console.log(`  r${i}: ` + cells.map((v, idx) => v !== '' ? `${idx}=${v}` : null).filter(Boolean).join(' | '));
  }
}

// FORMA=1: só a forma das abas-fonte (colunas, tipos, quantas células preenchidas), sem valor nenhum.
// FORMA_TXT=<aba>:<i,j>: valores distintos SÓ das colunas de texto escolhidas (nomes de conta e de estrutura).
async function forma(tab, cols) {
  const r = await fetch(`https://docs.google.com/spreadsheets/d/${ID}/gviz/tq?${tab.q}&tqx=out:json`);
  if (!r.ok) { console.log(tab.name, 'HTTP', r.status); return; }
  let j; try { j = parse(await r.text()); } catch (e) { console.log(tab.name, 'erro de leitura'); return; }
  if (j.status !== 'ok') { console.log(tab.name, 'status', j.status); return; }
  const rows = j.table.rows || [];
  console.log(`\nABA ${tab.name} · ${rows.length} linhas`);
  (j.table.cols || []).forEach((c, i) => {
    const n = rows.filter(x => x.c && x.c[i] && x.c[i].v != null && x.c[i].v !== '').length;
    let extra = '';
    if (cols && cols.includes(i) && (c.type === 'string' || /estrutura/i.test(c.label || ''))) {
      const ds = [...new Set(rows.map(x => x.c && x.c[i] && x.c[i].v != null ? String(x.c[i].v).slice(0, 60) : '').filter(Boolean))];
      extra = ` · ${ds.length} distintos: ` + ds.slice(0, 120).join(' | ');
    }
    if (c.type === 'date' || c.type === 'datetime') {
      const ds = [...new Set(rows.map(x => x.c && x.c[i] && x.c[i].v != null ? String(x.c[i].v) : '').filter(Boolean))];
      extra = ` · ${ds.length} datas distintas · ${ds.slice(0, 3).join(' ')} … ${ds.slice(-2).join(' ')}`;
    }
    console.log(`  [${i}] ${c.label || c.id || ''} <${c.type}> · ${n} preenchidas${extra}`);
  });
}
// FORMA=2: como os indicadores 4 (EBITDA) e 5 (Perdas) somam as abas-fonte, só em RAZÕES (indicador ÷ soma da aba), sem valor.
async function le(q) { const r = await fetch(`https://docs.google.com/spreadsheets/d/${ID}/gviz/tq?${q}&tqx=out:json`); const j = parse(await r.text()); return (j.table.rows || []).map(x => (x.c || []).map(c => c ? c.v : null)); }
const mesDe = v => { const m = String(v || '').match(/Date\((\d+),(\d+)/); return m ? m[1] + '-' + String(+m[2] + 1).padStart(2, '0') : null; };
const rz = (a, b) => b ? +(a / b).toFixed(4) : null;
// FORMA=3: quanto o Corporativo pesa no Indicador 4, mês a mês, só em % (realizado ÷ remunerado, com e sem a unidade Corporativo).
if (process.env.FORMA === '3') {
  const [i4, eb] = await Promise.all([le('gid=1055877945'), le('sheet=Ebitda')]);
  const N = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  const corp = r => /CORPORAT/.test(N(r[2]));
  const pc = (a, b) => b ? +(a / b * 100).toFixed(2) : null;
  console.log('unidades da aba Ebitda: ' + [...new Set(eb.map(r => N(r[2])))].sort().join(' · '));
  console.log('projetos da unidade Corporativo: ' + [...new Set(eb.filter(corp).map(r => N(r[3])))].sort().join(' · '));
  console.log('estruturas: ' + [...new Set(eb.map(r => r[1]))].join(' · '));
  const ind = {}; i4.forEach(r => { const k = mesDe(r[0]); if (k) ind[k] = r; });
  const meses = [...new Set(eb.map(r => mesDe(r[0])).filter(k => k && k.startsWith('2026')))].sort();
  const ac = { p: [0, 0], t: [0, 0], s: [0, 0], a: [0, 0] };
  for (const k of meses) {
    const cod = k >= '2026-08' ? 499 : 350;
    const S = (f) => { let re = 0, rm = 0; eb.forEach(r => { if (mesDe(r[0]) === k && f(r)) { re += +r[9] || 0; rm += +r[8] || 0; } }); return [re, rm]; };
    const t = S(r => +r[1] === cod), s = S(r => +r[1] === cod && !corp(r)), a = S(r => +r[1] === 350 && !corp(r)), c = S(r => +r[1] === cod && corp(r));
    const i = ind[k]; const temReal = i && i[2] != null && i[2] !== '' && t[0] !== 0;
    if (temReal && k <= '2026-11') { ac.p[0] += +i[2]; ac.p[1] += +i[1]; ac.t[0] += t[0]; ac.t[1] += t[1]; ac.s[0] += s[0]; ac.s[1] += s[1]; ac.a[0] += a[0]; ac.a[1] += a[1]; }
    console.log(`  ${k} · estrutura ${cod} · painel ${i ? pc(+i[2], +i[1]) : null} · aba com Corp ${pc(t[0], t[1])} · aba sem Corp ${pc(s[0], s[1])} · 350 sem Corp ${pc(a[0], a[1])} · Corp: ${pc(c[0], t[0])}% do realizado, remunerado ${c[1] !== 0 ? 'tem' : 'zero'} · indicador÷aba real ${i ? rz(+i[2], t[0]) : null} meta÷rem ${i ? rz(+i[1], t[1]) : null}`);
  }
  console.log(`\n  ACUMULADO (meses com realizado no painel) · painel ${pc(ac.p[0], ac.p[1])} · aba com Corp ${pc(ac.t[0], ac.t[1])} · aba sem Corp ${pc(ac.s[0], ac.s[1])} · 350 sem Corp o ano todo ${pc(ac.a[0], ac.a[1])}`);
  console.log('\nFIM.'); process.exit(0);
}
if (process.env.FORMA === '2') {
  const [i4, i5, eb, pe] = await Promise.all([le('gid=1055877945'), le('gid=523073816'), le('sheet=Ebitda'), le('sheet=Perdas')]);
  const soma = (rows, f) => { const m = {}; rows.forEach(r => { const k = mesDe(r[0]); if (!k || (f && !f(r))) return; const o = m[k] || (m[k] = { orc: 0, rem: 0, real: 0, n: 0 }); o.orc += +r[7] || 0; o.rem += +r[8] || 0; o.real += +r[9] || 0; o.n++; }); return m; };
  const e350 = soma(eb, r => +r[1] === 350), e499 = soma(eb, r => +r[1] === 499), pT = soma(pe);
  console.log('\nINDICADOR 4 (EBITDA) ÷ aba Ebitda');
  i4.forEach(r => { const k = mesDe(r[0]); if (!k) return; const a = e350[k] || {}, b = e499[k] || {};
    console.log(`  ${k} · real÷350 ${rz(+r[2], a.real)} · real÷499 ${rz(+r[2], b.real)} · meta÷orç350 ${rz(+r[1], a.orc)} · meta÷rem350 ${rz(+r[1], a.rem)} · meta÷orç499 ${rz(+r[1], b.orc)} · meta÷rem499 ${rz(+r[1], b.rem)} · linhas ${a.n || 0}/${b.n || 0}`); });
  console.log('\nINDICADOR 5 (Perdas) ÷ aba Perdas');
  i5.forEach(r => { const k = mesDe(r[1]), ly = mesDe(r[0]); if (!k) return; const a = pT[k] || {}, l = pT[ly] || {};
    console.log(`  ${k} · real÷real ${rz(+r[3], a.real)} · meta÷real do ano anterior ${rz(+r[2], l.real)} · meta÷orç ${rz(+r[2], a.orc)} · meta÷rem ${rz(+r[2], a.rem)} · linhas ${a.n || 0} (ano anterior ${l.n || 0})`); });
  const fat = (rows, k, f) => { const m = {}; let T = 0; rows.forEach(r => { if (mesDe(r[0]) !== k || (f && !f(r))) return; const u = String(r[2] || ''); m[u] = (m[u] || 0) + (+r[9] || 0); T += +r[9] || 0; }); return Object.keys(m).sort().map(u => u + ' ' + rz(m[u], T)).join(' · '); };
  console.log('\nFatia de cada unidade no realizado de 2026-10 · Ebitda 350: ' + fat(eb, '2026-10', r => +r[1] === 350));
  console.log('Fatia de cada unidade no realizado de 2026-10 · Perdas: ' + fat(pe, '2026-10'));
  console.log('\nFIM.'); process.exit(0);
}
if (process.env.FORMA) {
  const escolha = {};
  (process.env.FORMA_TXT || '').split(';').filter(Boolean).forEach(p => { const [a, c] = p.split(':'); escolha[a] = (c || '').split(',').map(Number); });
  for (const t of TABS) await forma(t, escolha[t.name]);
  console.log('\nFIM.'); process.exit(0);
}
for (const t of TABS) {
  await dump(t);
}
console.log('\n\nFIM.');
