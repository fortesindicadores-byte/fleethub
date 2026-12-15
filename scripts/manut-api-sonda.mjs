// Sonda da Manutenção pela API da TI (Renan, 11/12/2026): dá para trocar a planilha de Manutenção
// (sh_manutencao) pelo razão contábil (download-razao-dre) e pelas requisições de frota?
// Baixa, para cada mês de MESES e cada filial operacional, o razão das contas 4.1.02.02.* e as
// requisições de frota; lê também a sh_manutencao dos mesmos meses. O log leva só contagens;
// o conteúdo vai para OUT (o workflow cifra com scripts/analise-dump.pub.pem quando publicar=true).
import fs from 'node:fs';

const SB = 'https://lozwipoeacpvplgkrxkq.supabase.co';
const KEY = process.env.GEM_SUPABASE_SERVICE_KEY || '';
const OUT = process.env.OUT || '/tmp/manut-api';
const ANO = process.env.ANO || '2026';
const MESES = String(process.env.MESES || '10,11').split(',').map(s => +s.trim()).filter(Boolean);
const FN = process.env.RAZAO_FN || 'smart-function';
const TODAS = /^todas$/i.test(process.env.FILIAIS || '');
const SEM_REQ = process.env.SEM_REQ === '1';
const log = (...a) => console.log(...a);
fs.mkdirSync(OUT + '/razao', { recursive: true });
if (!KEY) { log('sem GEM_SUPABASE_SERVICE_KEY'); process.exit(1); }
const H = { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json' };

// filiais operacionais (handle_fil do Benner) → sigla do portal
const FIL = { 2: 'CBA', 16: 'FLP', 18: 'GNA', 19: 'GRL', 21: 'CGR', 23: 'MCC', 38: 'BLC', 73: 'RON', 76: 'PLT', 144: 'PIR', 177: 'NFR', 3097: 'ANG', 3163: 'UDC' };

async function rpc(fn, args) {
  const r = await fetch(SB + '/rest/v1/rpc/' + fn, { method: 'POST', headers: H, body: JSON.stringify(args), signal: AbortSignal.timeout(300000) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn} HTTP ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
// login pela função síncrona do banco (usuário e senha ficam em portal_segredo)
const lg = await rpc('dre_api', { p_metodo: 'POST', p_caminho: '/api/v1/auth/login', p_cabecalhos: {}, p_corpo: '{"username":"{{USER}}","password":"{{PASS}}"}', p_tipo: 'application/json' });
let TOKEN = null; try { const j = JSON.parse(lg.corpo); TOKEN = j.access_token || j.token; } catch {}
log(`login: HTTP ${lg && lg.status} · ${TOKEN ? 'token ok' : 'SEM TOKEN'}`);
if (!TOKEN) process.exit(1);

async function longo(caminho, nome) {
  const t0 = Date.now();
  const id = await rpc('dre_api_pede', { p_caminho: caminho, p_token: TOKEN, p_timeout_ms: 600000 });
  let r = null;
  while (Date.now() - t0 < 660000) { await new Promise(o => setTimeout(o, 3000)); r = await rpc('dre_api_resposta', { p_id: id }); if (r) break; }
  const seg = Math.round((Date.now() - t0) / 1000);
  if (!r) { log(`${nome}: sem resposta em ${seg}s`); return null; }
  if (r.status !== 200) { log(`${nome}: HTTP ${r.status} · ${seg}s · ${(r.corpo || '').slice(0, 160)}`); return null; }
  fs.writeFileSync(`${OUT}/${nome}.json`, r.corpo || '');
  try { const j = JSON.parse(r.corpo); const a = Array.isArray(j) ? j : (j.items || j.data || []); return a; } catch { log(`${nome}: não é JSON`); return null; }
}

// contas 4.1.02.02.* do plano de contas
const pc = await longo('/api/v1/benner/plano-contas', 'plano-contas');
const CONTAS = (pc || []).filter(c => String(c.estrutura || '').startsWith('4.1.02.02')).map(c => ({ h: String(c.handle), e: c.estrutura, n: c.nome }));
log(`contas 4.1.02.02: ${CONTAS.length}`);

const sr = await fetch(`${SB}/rest/v1/portal_segredo?select=valor&chave=eq.dre_ponte_token`, { headers: H });
const PONTE = ((await sr.json())[0] || {}).valor;
if (!PONTE) { log('sem dre_ponte_token'); process.exit(1); }
let XLSX = null; try { XLSX = (await import('xlsx')).default; } catch { log('sem xlsx: os arquivos vão crus'); }

async function razao(mes, fil, c) {
  for (let t = 1; t <= 3; t++) {
    try {
      const r = await fetch(`${SB}/functions/v1/${FN}`, {
        method: 'POST', headers: { ...H, 'x-region': 'sa-east-1', 'x-ponte': PONTE },
        body: JSON.stringify({ caminho: `/api/v1/benner/download-razao-dre?ano=${ANO}&mes=${mes}&handle_filial=${fil}&handle_conta=${c.h}` }),
        signal: AbortSignal.timeout(180000),
      });
      const buf = Buffer.from(await r.arrayBuffer());
      if (!r.ok) { if (t === 3) return { erro: `HTTP ${r.status}` }; continue; }
      if (!XLSX) { fs.writeFileSync(`${OUT}/razao/${mes}-${fil}-${c.h}.xlsx`, buf); return { linhas: -1 }; }
      const wb = XLSX.read(buf, { cellDates: true });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null });
      return { rows };
    } catch (e) { if (t === 3) return { erro: String(e.message || e).slice(0, 80) }; }
  }
}

const resumo = [];
for (const mes of MESES) {
  const todas = []; let fila = [];
  for (const fil of Object.keys(FIL)) for (const c of CONTAS) fila.push({ fil: +fil, c });
  // FILIAIS=todas: os pares filial × conta saem do balancete do mês (lancamentos-dre), que traz
  // TODA filial com lançamento nas contas 4.1.02.02, não só as 13 operacionais
  if (TODAS) {
    const bal = await longo(`/api/v1/benner/lancamentos-dre?ano=${ANO}&mes=${mes}`, `balancete-${String(mes).padStart(2, '0')}`);
    const real = (bal || []).filter(x => (!x.cenario || /realizado/i.test(x.cenario)) && String(x.estrutura_balancete_conta || '').startsWith('4.1.02.02'));
    const pares = new Map();
    for (const x of real) { if (x.handle_filial == null || x.handle_conta == null) continue; pares.set(x.handle_filial + '|' + x.handle_conta, 1); }
    const porH = new Map(CONTAS.map(c => [c.h, c]));
    const f2 = [...pares.keys()].map(k => { const [fil, h] = k.split('|'); return { fil: +fil, c: porH.get(h) }; }).filter(x => x.c);
    const fils = new Set(f2.map(x => x.fil));
    log(`balancete ${mes}/${ANO}: ${real.length} linhas 4.1.02.02 · ${f2.length} pares filial × conta · ${fils.size} filiais (${[...fils].filter(f => !FIL[f]).length} fora das 13 operacionais)`);
    if (f2.length) fila = f2;
  }
  let i = 0, erros = 0;
  const trab = async () => { while (i < fila.length) { const x = fila[i++]; const r = await razao(mes, x.fil, x.c);
    if (r.erro) { erros++; log(`  erro ${FIL[x.fil]} ${x.c.e}: ${r.erro}`); continue; }
    (r.rows || []).forEach(o => todas.push({ ...o, _fil: x.fil, _uni: FIL[x.fil] || ('F' + x.fil), _conta: x.c.e, _nome: x.c.n })); } };
  await Promise.all(Array.from({ length: 6 }, trab));
  fs.writeFileSync(`${OUT}/razao/razao-${ANO}-${String(mes).padStart(2, '0')}.json`, JSON.stringify(todas));
  const porConta = {}; todas.forEach(o => { porConta[o._conta] = (porConta[o._conta] || 0) + 1; });
  log(`\nrazão ${mes}/${ANO}: ${fila.length} pedidos · ${erros} erro(s) · ${todas.length} lançamentos · colunas ${Object.keys(todas[0] || {}).filter(k => !k.startsWith('_')).join(', ')}`);
  log('  lançamentos por conta: ' + Object.entries(porConta).sort().map(([k, v]) => k + ' ' + v).join(' · '));
  const porUni = {}; todas.forEach(o => { porUni[o._uni] = (porUni[o._uni] || 0) + 1; });
  log('  por filial: ' + Object.entries(porUni).map(([k, v]) => k + ' ' + v).join(' · '));

  if (SEM_REQ) { resumo.push({ mes, razao: todas.length }); continue; }
  // requisições de frota do mês, filial a filial
  const ult = new Date(+ANO, mes, 0).getDate(), mm = String(mes).padStart(2, '0');
  let req = [];
  for (const fil of Object.keys(FIL)) {
    const a = await longo(`/api/v1/benner/requisicoes-frota?data_inicial=${ANO}-${mm}-01&data_final=${ANO}-${mm}-${ult}&handle_filial=${fil}`, `req-${mm}-${fil}`);
    if (a) req = req.concat(a.map(o => ({ ...o, _uni: FIL[fil] })));
  }
  log(`requisições de frota ${mes}/${ANO}: ${req.length} itens · colunas ${Object.keys(req[0] || {}).filter(k => !k.startsWith('_')).join(', ')}`);
  resumo.push({ mes, razao: todas.length, req: req.length });
}

// a planilha de Manutenção que o painel lê hoje (sh_manutencao), paginada
const sh = []; for (let de = 0; ; de += 1000) {
  const r = await fetch(`${SB}/rest/v1/sh_manutencao?select=*&order=linha`, { headers: { ...H, Range: `${de}-${de + 999}` } });
  if (!r.ok) { log('sh_manutencao HTTP ' + r.status); break; }
  const p = await r.json(); sh.push(...p); if (p.length < 1000) break;
}
fs.writeFileSync(`${OUT}/sh_manutencao.json`, JSON.stringify(sh));
const base = await (await fetch(`${SB}/rest/v1/sh_base?select=slug,colunas,carregado_em&slug=eq.manutencao`, { headers: H })).json();
fs.writeFileSync(`${OUT}/sh_base_manutencao.json`, JSON.stringify(base));
const vigs = {}; sh.forEach(r => { const v = String(r.vigencia || '').slice(0, 7); vigs[v] = (vigs[v] || 0) + 1; });
log(`\nsh_manutencao: ${sh.length} linhas · por vigência ${Object.entries(vigs).sort().slice(-6).map(([k, v]) => k + ' ' + v).join(' · ')}`);
log('resumo: ' + JSON.stringify(resumo));
