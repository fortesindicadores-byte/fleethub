// Numeros Metodo: contagens agregadas para o material comercial (acessos,
// usuários, FCAs, ações do plano). Só imprime totais, nenhum nome ou e-mail.
const URL_SB = process.env.GEM_SUPABASE_URL || 'https://lozwipoeacpvplgkrxkq.supabase.co';
const K = process.env.GEM_SUPABASE_SERVICE_KEY || '';
if (!K) { console.error('Falta GEM_SUPABASE_SERVICE_KEY'); process.exit(1); }
const H = { apikey: K, Authorization: `Bearer ${K}` };
async function todos(tab, sel, filtro = '') {
  const out = []; for (let o = 0; ; o += 1000) {
    const r = await fetch(`${URL_SB}/rest/v1/${tab}?select=${sel}${filtro}&order=id&offset=${o}&limit=1000`, { headers: H });
    if (!r.ok) { console.log(tab, 'ERRO', r.status, (await r.text()).slice(0, 120)); return null; }
    const b = await r.json(); out.push(...b); if (b.length < 1000) return out;
  }
}
const mes = d => String(d).slice(0, 7);
const conta = (a, f) => a.reduce((m, x) => (m[f(x)] = (m[f(x)] || 0) + 1, m), {});
const br = n => n.toLocaleString('pt-BR');

const ac = await todos('access_log', 'id,user_id,painel,created_at');
if (ac) {
  const us = new Set(ac.map(x => x.user_id));
  const dias = new Set(ac.map(x => x.created_at.slice(0, 10)));
  console.log(`\n== ACESSOS (access_log)\ntotal ${br(ac.length)} · usuários distintos ${us.size} · dias com acesso ${dias.size}`);
  console.log('primeiro', ac.reduce((a, x) => x.created_at < a ? x.created_at : a, '9'), '· último', ac.reduce((a, x) => x.created_at > a ? x.created_at : a, ''));
  const pm = conta(ac, x => mes(x.created_at)); const um = {}; ac.forEach(x => (um[mes(x.created_at)] ??= new Set()).add(x.user_id));
  Object.keys(pm).sort().forEach(m => console.log(m, 'acessos', pm[m], 'usuários', um[m].size));
  const pp = conta(ac, x => x.painel || 'hub'); console.log('painéis distintos', Object.keys(pp).length);
  Object.entries(pp).sort((a, b) => b[1] - a[1]).slice(0, 15).forEach(([k, v]) => console.log('  ', k, v));
  const d12 = new Date(Date.now() - 365 * 864e5).toISOString(); const a12 = ac.filter(x => x.created_at >= d12);
  console.log('últimos 12 meses: acessos', br(a12.length), 'usuários', new Set(a12.map(x => x.user_id)).size);
}
const ua = await todos('user_approvals', 'id,status');
if (ua) console.log(`\n== USUÁRIOS (user_approvals) total ${ua.length}`, JSON.stringify(conta(ua, x => x.status)));
const fca = await todos('fca', 'id,origem,vigencia,acao,causa,status,created_at');
if (fca) {
  const acoes = fca.filter(x => (x.acao || '').trim());
  console.log(`\n== FCA linhas ${br(fca.length)} · com ação ${br(acoes.length)} · com causa ${br(fca.filter(x => (x.causa || '').trim()).length)}`);
  console.log('ações por origem', JSON.stringify(conta(acoes, x => x.origem)));
  console.log('ações por status', JSON.stringify(conta(acoes, x => x.status)));
  const d12 = new Date(Date.now() - 365 * 864e5).toISOString();
  console.log('ações criadas nos últimos 12 meses', br(acoes.filter(x => x.created_at >= d12).length));
  const pm = conta(acoes, x => mes(x.created_at)); Object.keys(pm).sort().forEach(m => console.log(' ', m, pm[m]));
  console.log('vigências', JSON.stringify(conta(acoes, x => x.vigencia)));
}
const pa = await todos('plano_acao', 'id,origem,acao,status');
if (pa) console.log(`\n== PLANO DE AÇÃO linhas ${pa.length}`, JSON.stringify(conta(pa.filter(x => (x.acao || '').trim()), x => x.origem)));
const pl = await todos('planner', 'id,status');
if (pl) console.log(`\n== PLANNER linhas ${pl.length}`, JSON.stringify(conta(pl, x => x.status)));
const cl = await todos('ce_app_log', 'id,tipo,chave');
if (cl) console.log(`\n== DRIVERPRO log ${cl.length}`, JSON.stringify(conta(cl, x => x.tipo)), 'motoristas', new Set(cl.map(x => x.chave)).size);
