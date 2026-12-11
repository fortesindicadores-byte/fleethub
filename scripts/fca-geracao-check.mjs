// O que a última geração do FCA de Custos mexeu (só leitura): linhas com auto_em desde DESDE,
// por vigência, e se alguma estava preenchida pela unidade (status, prazo ou acompanhamento).
// O log leva só contagens.
const SB = 'https://lozwipoeacpvplgkrxkq.supabase.co', KEY = process.env.GEM_SUPABASE_SERVICE_KEY;
const DESDE = process.env.DESDE || new Date(Date.now() - 864e5).toISOString().slice(0, 10);
const H = { apikey: KEY, authorization: 'Bearer ' + KEY };
const rows = [];
for (let de = 0; ; de += 1000) {
  const r = await fetch(`${SB}/rest/v1/fca?select=id,unidade,vigencia,origem,status,prazo,acompanhamento,auto_chave,auto_em,updated_at,created_at&origem=eq.Custos&order=id`, { headers: { ...H, Range: `${de}-${de + 999}` } });
  if (!r.ok) { console.log('fca HTTP', r.status, await r.text()); process.exit(1); }
  const p = await r.json(); rows.push(...p); if (p.length < 1000) break;
}
console.log(`fca Custos: ${rows.length} linhas · geração desde ${DESDE}`);
const mex = rows.filter(r => r.auto_em && r.auto_em >= DESDE);
const por = {};
mex.forEach(r => { const k = r.vigencia; const o = por[k] = por[k] || { linhas: 0, novas: 0, comStatus: 0, comPrazo: 0, comAcomp: 0 };
  o.linhas++; if (r.created_at >= DESDE) o.novas++;
  if (r.status && r.status !== 'Não iniciada') o.comStatus++; if (r.prazo) o.comPrazo++; if (String(r.acompanhamento || '').trim()) o.comAcomp++; });
console.log('linhas com auto_em na geração, por vigência:');
Object.entries(por).forEach(([k, o]) => console.log(`  ${k}: ${o.linhas} linhas (${o.novas} criadas agora, ${o.linhas - o.novas} reescritas) · status mexido ${o.comStatus} · prazo ${o.comPrazo} · acompanhamento ${o.comAcomp}`));
// linhas da unidade (sem auto_chave, com algo preenchido) mexidas na geração? updated_at desde DESDE sem auto_em
const mao = rows.filter(r => !r.auto_chave && r.updated_at >= DESDE);
console.log(`linhas sem auto_chave alteradas desde ${DESDE}: ${mao.length} (por vigência: ${JSON.stringify(mao.reduce((a, r) => (a[r.vigencia] = (a[r.vigencia] || 0) + 1, a), {}))})`);
