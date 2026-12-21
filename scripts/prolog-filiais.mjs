// Sonda do Prolog: quais filiais (branch offices) a conta enxerga, e quantos veículos cada uma tem.
// Serve para achar filial que não está na lista fixa do scripts/pneus-loader.mjs (ex.: Goiânia).
// Só leitura. O log leva id e nome da filial e contagens; nunca placa.
const TOKEN = (process.env.PROLOG_TOKEN || '').trim();
const BASE = 'https://prologapp.com/prolog/api/v3';
const CONHECIDAS = [1676, 1677, 37, 1906, 1907, 1878, 20, 30, 24, 2517, 26, 38, 2277, 2550];
const sleep = ms => new Promise(r => setTimeout(r, ms));
if (!TOKEN) { console.error('Falta PROLOG_TOKEN'); process.exit(1); }

async function pega(path, params) {
  const qs = new URLSearchParams(params || {}).toString();
  for (let t = 0; t < 4; t++) {
    let r; try { r = await fetch(`${BASE}${path}${qs ? '?' + qs : ''}`, { headers: { 'x-prolog-api-token': TOKEN } }); } catch (e) { await sleep(8000); continue; }
    if (r.status === 429) { await sleep(61000); continue; }
    let j = null; try { j = await r.json(); } catch (e) {}
    return { status: r.status, j };
  }
  return { status: 0, j: null };
}
const forma = o => o && typeof o === 'object' ? Object.keys(o).slice(0, 40).join(', ') : typeof o;

// 1) rotas candidatas de lista de filiais
for (const p of ['/branch-offices', '/branch-offices/all', '/branch-offices/37', '/users', '/tires']) {
  const r = await pega(p, { pageSize: 100, pageNumber: 0 });
  const lista = r.j && (Array.isArray(r.j) ? r.j : r.j.content);
  console.log(`${p}: HTTP ${r.status}` + (lista ? ` · ${lista.length} item(ns) · campos: ${forma(lista[0])}` : r.j ? ` · ${forma(r.j)}` : ''));
  if (r.status >= 400 && r.j && r.status !== 404) console.log('   recusa: ' + String(r.j.message || '').slice(0, 200) + ' | ' + String(r.j.detailedMessage || '').slice(0, 300) + ' | ' + JSON.stringify(r.j.violations || '').slice(0, 400));
  if (Array.isArray(lista) && lista.length && (lista[0].name || lista[0].id)) {
    lista.forEach(b => console.log(`   ${b.id} · ${b.name || b.branchOfficeName || ''}${b.groupName ? ' · ' + b.groupName : ''}${CONHECIDAS.includes(+b.id) ? '' : '   <-- FORA da lista do loader'}`));
  }
  await sleep(6500);
}

// 2) veículos sem filtro de filial: de que filial é cada um
const porF = {}; let campos = '', pag = 0, total = 0, st = 0;
for (; pag < 40; pag++) {
  const r = await pega('/vehicles', { pageSize: 100, pageNumber: pag, includeInactive: false }); st = r.status;
  const c = r.j && r.j.content; if (!c || !c.length) break;
  if (!campos) campos = forma(c[0]);
  c.forEach(v => { total++; const b = v.branchOffice || v.branchOffices || {}; const id = v.branchOfficeId || b.id || '?', nm = v.branchOfficeName || b.name || '';
    const k = id + ' · ' + nm; porF[k] = (porF[k] || 0) + 1; });
  if (r.j.lastPage) break; await sleep(6500);
}
console.log(`\n/vehicles sem filial: HTTP ${st} · ${total} veículo(s) em ${pag + 1} página(s)`);
console.log('campos do veículo: ' + campos);
Object.keys(porF).sort().forEach(k => console.log(`   ${k}: ${porF[k]}${CONHECIDAS.includes(+k.split(' · ')[0]) ? '' : '   <-- FORA da lista do loader'}`));
