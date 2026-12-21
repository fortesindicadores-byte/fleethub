// Sonda do Prolog: quais filiais (branch offices) a conta enxerga, e quantos veículos têm as que estão fora
// da lista fixa do scripts/pneus-loader.mjs (ex.: Goiânia). Só leitura.
// A API não tem rota que lista as filiais; a lista sai dos usuários (cada usuário traz a filial dele).
// O LOG É PÚBLICO: só id e nome de FILIAL e contagens. Nunca nome de pessoa, CPF ou placa.
const TOKEN = (process.env.PROLOG_TOKEN || '').trim();
const BASE = 'https://prologapp.com/prolog/api/v3';
const CONHECIDAS = [1676, 1677, 37, 1906, 1907, 1878, 20, 30, 24, 2517, 26, 38, 2277, 2550, 3607];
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

// 1) filiais pelos usuários (só a filial de cada um é lida)
const F = {}; let pag = 0, st = 0, total = 0;
for (; pag < 60; pag++) {
  const r = await pega('/users', { pageSize: 100, pageNumber: pag }); st = r.status;
  const c = r.j && r.j.content; if (!c || !c.length) break;
  c.forEach(u => { total++; const id = u.branchOfficeId; if (id == null) return; const o = F[id] = F[id] || { nome: String(u.branchOfficeName || ''), usuarios: 0 }; o.usuarios++; });
  if (r.j.lastPage) break; await sleep(6500);
}
console.log(`/users: HTTP ${st} · ${total} usuário(s) lidos em ${pag + 1} página(s) · ${Object.keys(F).length} filial(is)`);
for (const id of Object.keys(F).sort((a, b) => a - b)) {
  const fora = !CONHECIDAS.includes(+id); let extra = '';
  if (fora) { await sleep(6500); const b = await pega('/branch-offices/' + id); await sleep(6500);
    const v = await pega('/vehicles', { branchOfficesId: id, includeInactive: false, pageSize: 100, pageNumber: 0 });
    const n = v.j && v.j.content ? v.j.content.length + (v.j.lastPage === false ? '+' : '') : 'HTTP ' + v.status;
    extra = ` · ativa: ${b.j ? b.j.active : '?'} · grupo: ${b.j ? b.j.companyGroupName || '' : '?'} · veículos: ${n}   <-- FORA da lista do loader`; }
  console.log(`   ${id} · ${F[id].nome} · ${F[id].usuarios} usuário(s)${extra}`);
}
