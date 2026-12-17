// Robô da Manutenção pela API da TI (Renan, 15/12/2026).
// A planilha de Manutenção (sh_manutencao) é o razão das contas de manutenção da frota e
// parou em set/26. Este robô lê o mesmo razão pela API (download-razao-dre), de TODA filial
// que tem lançamento no mês (os pares filial × conta saem do balancete, lancamentos-dre),
// e grava public.manut_api_linha no formato da planilha; public.manut_api_monta() monta
// ca_manutencao (API nos meses carregados, planilha nos outros), que o painel passa a ler
// (scripts/manut-api.sql). A API só responde para dentro do Brasil: o balancete sai pelo
// pg_net do banco e o Excel do razão pela Edge Function (smart-function), como na sonda.
// O log leva só contagens, nunca valores (o log do Actions é público).
//   MODO=ensaio (padrão) só lê e compara · MODO=gravar grava e monta
//   MESES=2026-11,2026-12 (padrão: mês anterior e corrente em Brasília) · DESDE=2026-10
import { FROTA, NOME, up, vigDe } from './dre-api-mapa.mjs';

const SB = 'https://lozwipoeacpvplgkrxkq.supabase.co';
const KEY = process.env.GEM_SUPABASE_SERVICE_KEY || '';
// MANUT_GER=173,174,181: só lê outras contas gerenciais (Pneus Novos, Recapagens, Lavação) e mede a forma; nunca grava
/* MANUT_DESTINO=carta (Renan, 17/12/2026: "Lavação e Recapagens acho que vem direto como OC e Pneus Novos é baixa de estoque"):
   as contas que não passam pela RC (Pneus Novos 173, Recapagens 174, Lavação 181) saem do razão para req_api_razao,
   que a Carta · API lê no lugar das requisições dessas contas. Não mexe em manut_api_linha. */
const CARTA = process.env.MANUT_DESTINO === 'carta';
// carta: todas as contas da Carta menos o contrato do fabricante (178, que a Carta trata pela fatura/prévia)
const GER_SO = CARTA && !process.env.MANUT_GER ? ['173', '174', '176', '177', '180', '181', '183'] : (process.env.MANUT_GER || '').split(',').map(s => s.trim()).filter(Boolean);
const MODO = GER_SO.length && !CARTA ? 'ensaio' : (process.env.MODO || 'ensaio').toLowerCase();
const DESDE = process.env.DESDE || (CARTA ? '2026-01' : '2026-10');
const FN = process.env.RAZAO_FN || 'smart-function';
const log = (...a) => console.log(...a);
if (!KEY) { log('sem GEM_SUPABASE_SERVICE_KEY'); process.exit(1); }
const H = { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json' };

// contas gerenciais do painel Manutenção (as mesmas da planilha)
const GER = new Set(GER_SO.length ? GER_SO : ['176', '177', '178', '180', '181', '183']);
const CONTA_GER = {};   // estrutura contábil → nome da conta gerencial
for (const [e, cod] of Object.entries(FROTA)) if (GER.has(cod)) CONTA_GER[e] = NOME[cod];

function mesesPadrao() {
  const br = new Date(Date.now() - 3 * 3600e3);
  const a = br.getUTCFullYear(), m = br.getUTCMonth() + 1;
  const ant = m === 1 ? [a - 1, 12] : [a, m - 1];
  return [ant, [a, m]].map(([y, mm]) => y + '-' + String(mm).padStart(2, '0'));
}
const MESES = (process.env.MESES || '').split(',').map(s => s.trim()).filter(Boolean);
let lista = (MESES.length ? MESES : mesesPadrao()).filter(m => m >= DESDE).sort();

async function rpc(fn, args, ms = 120000) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify(args), signal: AbortSignal.timeout(ms) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn} HTTP ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
async function tudo(tabela, select, filtro = '', ordem = 'linha') {
  const out = [];
  for (let de = 0; ; de += 1000) {
    const r = await fetch(`${SB}/rest/v1/${tabela}?select=${select}${filtro}&order=${ordem}`, { headers: { ...H, range: `${de}-${de + 999}` } });
    if (!r.ok) throw new Error(`${tabela} HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    out.push(...j);
    if (j.length < 1000) return out;
  }
}
async function grava(tabela, linhas, conflito = '') {
  for (let i = 0; i < linhas.length; i += 1000) {
    const r = await fetch(`${SB}/rest/v1/${tabela}${conflito ? '?on_conflict=' + conflito : ''}`, {
      method: 'POST', headers: { ...H, prefer: conflito ? 'resolution=merge-duplicates,return=minimal' : 'return=minimal' },
      body: JSON.stringify(linhas.slice(i, i + 1000)),
    });
    if (!r.ok) throw new Error(`${tabela} HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
  }
}
async function apaga(tabela, filtro) {
  const r = await fetch(`${SB}/rest/v1/${tabela}?${filtro}`, { method: 'DELETE', headers: { ...H, prefer: 'return=minimal' } });
  if (!r.ok) throw new Error(`${tabela} DELETE HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

// as tabelas existem? (antes do SQL rodar, o robô só avisa: não derruba a rodada do DRE)
if (MODO === 'gravar') {
  const t = await fetch(`${SB}/rest/v1/${CARTA ? 'req_api_razao' : 'manut_api_carga'}?select=vigencia&limit=1`, { headers: H });
  if (!t.ok && CARTA) { log(`::warning::req_api_razao não existe no banco (HTTP ${t.status}): rodar scripts/req-api.sql. Nada gravado.`); process.exit(0); }
  if (!t.ok) { log(`::warning::manut_api_carga não existe no banco (HTTP ${t.status}): rodar scripts/manut-api.sql. Nada gravado.`); process.exit(0); }
}
// sem MESES, o mês de DESDE em diante que ainda não tem carga boa entra junto (a 1ª rodada traz o histórico)
if (MODO === 'gravar' && !MESES.length && !CARTA) {
  const r = await fetch(`${SB}/rest/v1/manut_api_carga?select=vigencia,linhas,erro`, { headers: H });
  const ok = new Set((r.ok ? await r.json() : []).filter(c => !c.erro && c.linhas > 0).map(c => c.vigencia.slice(3) + '-' + c.vigencia.slice(0, 2)));
  const fim = mesesPadrao()[1]; const falta = [];
  for (let [a, m] = DESDE.split('-').map(Number); ; m === 12 ? (a++, m = 1) : m++) { const ym = a + '-' + String(m).padStart(2, '0'); if (ym > fim) break; if (!ok.has(ym)) falta.push(ym); }
  lista = [...new Set([...lista, ...falta])].sort();
  if (falta.length) log('meses sem carga: ' + falta.join(', '));
}
if (!lista.length) { log('nenhum mês a carregar (antes de ' + DESDE + ')'); process.exit(0); }

// ── API ───────────────────────────────────────────────────────────────────────
// o token da TI vence em ~45 min: numa carga longa (o ano da Carta) o pede() entra de novo no 401
async function entra() {
  const lg = await rpc('dre_api', { p_metodo: 'POST', p_caminho: '/api/v1/auth/login', p_cabecalhos: {},
    p_corpo: '{"username":"{{USER}}","password":"{{PASS}}"}', p_tipo: 'application/json' }, 300000);
  if (!lg || lg.status !== 200) throw new Error(`login: HTTP ${lg && lg.status}`);
  const t = JSON.parse(lg.corpo).access_token; if (!t) throw new Error('login sem access_token'); return t;
}
let TOKEN;
try { TOKEN = await entra(); } catch (e) { log(e.message); process.exit(1); }
log('login ok');

// 504 do gateway da TI (o balancete às vezes passa de 60 s): tenta de novo até 3 vezes
async function pede(caminho, nome) {
  // até 5 tentativas no 502/503/504 (espera crescente); o 401 só renova o token e não gasta tentativa
  let renov = 0;
  for (let t = 1; ; t++) {
    try { return await pede1(caminho, nome); }
    catch (e) { if (/HTTP 401/.test(e.message) && renov < 3) { renov++; t--; log(`   ${nome}: token vencido · entrando de novo`); TOKEN = await entra(); continue; }
      if (t >= 5 || !/HTTP 50[234]/.test(e.message)) throw e; log(`   ${nome}: ${e.message} · tentando de novo (${t + 1}/5)`); await new Promise(ok => setTimeout(ok, 30000 * t)); }
  }
}
async function pede1(caminho, nome) {
  const t0 = Date.now();
  const id = await rpc('dre_api_pede', { p_caminho: caminho, p_token: TOKEN, p_timeout_ms: 600000 });
  while (Date.now() - t0 < 660000) {
    await new Promise(ok => setTimeout(ok, 4000));
    const r = await rpc('dre_api_resposta', { p_id: id });
    if (!r) continue;
    const seg = Math.round((Date.now() - t0) / 1000);
    if (r.status !== 200) throw new Error(`${nome}: HTTP ${r.status}${r.timed_out ? ' (tempo esgotado)' : ''}${r.erro ? ' · ' + r.erro : ''} em ${seg}s`);
    const j = JSON.parse(r.corpo);
    const arr = Array.isArray(j) ? j : (j.items || j.data || []);
    log(`${nome}: ${arr.length} itens em ${seg}s`);
    return arr;
  }
  throw new Error(`${nome}: sem resposta em 11 min`);
}

const sr = await fetch(`${SB}/rest/v1/portal_segredo?select=valor&chave=eq.dre_ponte_token`, { headers: H });
const PONTE = ((await sr.json())[0] || {}).valor;
if (!PONTE) { log('sem dre_ponte_token'); process.exit(1); }
const XLSX = (await import('xlsx')).default;

async function razao(ano, mes, fil, hConta) {
  let ult = '';
  for (let t = 1; t <= 3; t++) {
    try {
      const r = await fetch(`${SB}/functions/v1/${FN}`, {
        method: 'POST', headers: { ...H, 'x-region': 'sa-east-1', 'x-ponte': PONTE },
        body: JSON.stringify({ caminho: `/api/v1/benner/download-razao-dre?ano=${ano}&mes=${mes}&handle_filial=${fil}&handle_conta=${hConta}` }),
        signal: AbortSignal.timeout(180000),
      });
      const buf = Buffer.from(await r.arrayBuffer());
      if (!r.ok) { ult = 'HTTP ' + r.status; continue; }
      const wb = XLSX.read(buf, { cellDates: true });
      return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null });
    } catch (e) { ult = String(e.message || e).slice(0, 80); }
    await new Promise(ok => setTimeout(ok, 3000 * t));
  }
  throw new Error(`razão filial ${fil} conta ${hConta}: ${ult}`);
}

// nome da conta gerencial (DRE) → nome da conta na Carta
const CONTA_CARTA = { 'Manutenção de Veículos e Equipamentos': 'Manutenção de Veículos e Equip.', 'Personalização e Padronização de Veículos': 'Personalização/Padronização' };
const nfKey = v => String(v == null ? '' : v).replace(/\D/g, '').replace(/^0+/, '');
const fKey = v => up(v || '').replace(/[^A-Z0-9]/g, '').slice(0, 12);
let RCNF = null, FILIAIS = null;
// números candidatos a NF de um lançamento do razão: o Número do Documento e o "Nº 12345" do complemento
const nfsDe = o => { const c = new Set(); const a = nfKey(o['Número do Documento']); if (a) c.add(a);
  for (const m of String(o['Complemento'] || '').matchAll(/N[º°O.]?\s*:?\s*(\d{2,})/gi)) c.add(nfKey(m[1]));
  for (const m of String(o['Complemento'] || '').matchAll(/\bNF\D{0,4}(\d{2,})/gi)) c.add(nfKey(m[1]));
  return [...c].filter(Boolean); };
// as linhas do razão das contas sem RC → req_api_razao (o mês inteiro é substituído)
async function paraCarta(ym, vig, todas, ini, fim) {
  const { unidadeDe, merc, grupoSug } = await import('./req-api-robot.mjs');
  /* O QUE NÃO VEIO DE RC (Renan, 17/12/2026: "Ferramentas, etc, também pode fazer isso. O que não vier de RC..."): o lançamento
     do razão cuja nota (Número do Documento) e fornecedor batem com um item de RC da API fica marcado com a RC (rc) e a
     Carta · API não o mostra, porque a requisição já está lá; o resto é compra sem RC (OC direta, baixa de estoque). */
  if (!RCNF) { RCNF = new Map(); try { for (const x of await tudo('req_api_item', 'rc,nf,fornecedor,unidade', '&nf=not.is.null', 'handle_req')) {
    const n = nfKey(x.nf); if (!n) continue; RCNF.set(n + '|' + fKey(x.fornecedor), x.rc); if (!RCNF.has(n + '|*')) RCNF.set(n + '|*', x.rc); } } catch (e) { log('   req_api_item não lida: ' + e.message); }
    log(`   notas de RC na API: ${RCNF.size}`); }
  const hash = t => { let h1 = 0x811c9dc5, h2 = 0; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = (Math.imul(h2, 31) + c) >>> 0; } return -((h2 % 2097152) * 4294967296 + h1) || -1; };
  const PLACA = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/, vistos = new Map(), linhas = [];
  for (const o of todas) {
    const u = unidadeDe(o['Projeto']); if (!u) continue;
    const conta = CONTA_CARTA[CONTA_GER[o._e]] || CONTA_GER[o._e];
    const cc = up(o['Centro de Custo'] || '').replace(/[\s-]/g, ''), placa = PLACA.test(cc) ? cc : null;
    const em = dia(o['Data de Emissão']), inc = dia(o['Data de Inclusão']), base = em || inc || ini;
    const doc = o['Documento Contábil'] != null ? String(o['Documento Contábil']).trim() : '';
    const hist = String(o['Complemento'] || '').trim(), baixa = !o['Fornecedor'] && (conta === 'Pneus Novos' || /CONSUMO|ESTOQUE/i.test(hist));   // consumo de estoque (via OS ou requisição)
    const chave = [vig, doc, cc, hist, num(o['Valor'])].join('|'), n = (vistos.get(chave) || 0) + 1; vistos.set(chave, n);
    linhas.push({ id: hash(chave + '|' + n), vigencia: ym, unidade: u.unidade, projeto: u.projeto, projeto_nv3: o['Projeto'] || null, conta,
      fornecedor: o['Fornecedor'] ? String(o['Fornecedor']).trim() : null, placa, placa_m: placa ? merc(placa) : null, centro_custo: o['Centro de Custo'] || null,
      documento: doc || null, num_documento: (() => { const m = hist.match(/N[º°O.]?\s*:?\s*(\d{2,})/i) || hist.match(/\bNF\D{0,4}(\d{2,})/i); return m ? nfKey(m[1]) : (o['Número do Documento'] != null ? String(o['Número do Documento']).trim() : null); })(),   // o número da nota está no complemento
      data: base < ini ? ini : base > fim ? fim : base, valor: r2(-num(o['Valor'])),   // no razão a despesa é negativa (como na planilha); na Carta, custo positivo
      historico: hist || null, tipo: baixa ? 'baixa' : 'nota', grupo_sug: grupoSug(conta, '', hist, ''), carregado_em: new Date().toISOString(),
      rc: (() => { for (const n of nfsDe(o)) { const r = RCNF.get(n + '|' + fKey(o['Fornecedor'])) || RCNF.get(n + '|*'); if (r) return r; } return null; })() });
  }
  // forma dos campos (só máscaras: dígito vira #)
  const mask = v => String(v == null ? '' : v).trim().replace(/[0-9]/g, '#').slice(0, 16) || '(vazio)';
  const topo = arr => { const m = {}; arr.forEach(x => { m[x] = (m[x] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + ' ' + v).join(' · '); };
  log('   Número do Documento: ' + topo(todas.map(o => mask(o['Número do Documento']))));
  log('   Complemento (início): ' + topo(todas.map(o => String(o['Complemento'] || '').replace(/[0-9]+/g, '#').replace(/[A-Z][A-Z .&/-]{12,}/g, 'TEXTO').slice(0, 40))));
  log('   NF das RCs na API: ' + topo([...RCNF.keys()].filter(k => k.endsWith('|*')).map(k => mask(k.slice(0, -2)))));
  const est = {}; linhas.forEach(l => { const e = est[l.conta] = est[l.conta] || { n: 0, rc: 0, v: 0, vrc: 0 }; e.n++; e.v += Math.abs(l.valor); if (l.rc) { e.rc++; e.vrc += Math.abs(l.valor); } });
  // o outro lado: RCs com NF neste mês cuja nota NÃO está no razão (compra para estoque? outro mês?) — se for grande, a Carta dobraria
  try { const its = await tudo('req_api_item', 'rc,nf,fornecedor,valor_oc,valor_req,conta', `&vigencia=eq.${ym}&nf=not.is.null`, 'handle_req');
    const noRaz = new Set(); todas.forEach(o => nfsDe(o).forEach(n => { noRaz.add(n + '|' + fKey(o['Fornecedor'])); noRaz.add(n + '|*'); }));
    let vt = 0, vf = 0, nf = 0; const porC = {};
    its.forEach(x => { const v = Math.abs(+(x.valor_oc ?? x.valor_req) || 0), n = nfKey(x.nf); vt += v; if (!noRaz.has(n + '|' + fKey(x.fornecedor)) && !noRaz.has(n + '|*')) { vf += v; nf++; porC[x.conta] = (porC[x.conta] || 0) + 1; } });
    const vRaz = linhas.reduce((t, l) => t + Math.abs(l.valor), 0), vSem = linhas.filter(l => !l.rc).reduce((t, l) => t + Math.abs(l.valor), 0);
    const cons = linhas.filter(l => /CONSUMO/i.test(l.historico || '')), vCons = cons.reduce((t, l) => t + Math.abs(l.valor), 0);
    log(`   RCs com NF no mês: ${its.length} itens · ${nf} com a nota fora do razão (${vt ? Math.round(vf / vt * 100) : 0}% do valor das RCs) · por conta ${Object.entries(porC).map(([k, v]) => k + ' ' + v).join(' · ')}`);
    log(`   razão do mês = 100% · sem RC ${vRaz ? Math.round(vSem / vRaz * 100) : 0}% · consumo de estoque ${cons.length} linhas (${vRaz ? Math.round(vCons / vRaz * 100) : 0}%) · RCs fora do razão equivalem a ${vRaz ? Math.round(vf / vRaz * 100) : 0}% do razão`);
  } catch (e) { log('   conferência RC × razão: ' + e.message); }
  log('   veio de RC (nota casada com a API): ' + Object.entries(est).map(([c, e]) => `${c} ${e.rc} de ${e.n} linhas (${e.v ? Math.round(e.vrc / e.v * 100) : 0}% do valor)`).join(' · '));
  const porC = {}; linhas.forEach(l => { porC[l.conta] = (porC[l.conta] || 0) + 1; });
  log(`   carta: ${linhas.length} linhas nas unidades do portal · ${Object.entries(porC).map(([k, v]) => k + ' ' + v).join(' · ')} · baixa de estoque ${linhas.filter(l => l.tipo === 'baixa').length} · com placa ${linhas.filter(l => l.placa).length} · com nº do documento ${linhas.filter(l => l.num_documento).length}`);
  if (MODO !== 'gravar') return;
  await apaga('req_api_razao', `vigencia=eq.${ym}`);
  await grava('req_api_razao', linhas);
  log('   gravado em req_api_razao');
}

// MANUT_GER: como cada conta aparece no razão (só contagens) e quanto das notas tem RC na API (req_api_item)
async function forma(ym, todas, linhas) {
  if (todas[0]) log('   colunas do razão: ' + Object.keys(todas[0]).filter(k => !k.startsWith('_')).join(' · '));
  let nfs = new Set();
  try { const r = await tudo('req_api_item', 'nf,conta', `&vigencia=eq.${ym}`, 'handle_req'); nfs = new Set(r.map(x => String(x.nf || '').replace(/\D/g, '').replace(/^0+/, '')).filter(Boolean)); } catch (e) { log('   req_api_item não lida: ' + e.message); }
  const PLACA = /^[A-Z]{3}-?\d[A-Z0-9]\d{2}$/;
  const grp = {}; for (const l of linhas) (grp[l.conta_gerencial] = grp[l.conta_gerencial] || []).push(l);
  for (const [c, ls] of Object.entries(grp)) {
    const n = ls.length, cnt = f => ls.filter(f).length;
    const docs = new Set(ls.map(l => String(l.documento || '').replace(/\D/g, '').replace(/^0+/, '')).filter(Boolean));
    const naApi = [...docs].filter(d => nfs.has(d)).length;
    const pal = {}; ls.forEach(l => { const h = up(l.historico); for (const w of ['BAIXA', 'REQUISICAO', 'ESTOQUE', 'TRANSFERENCIA', 'NF', 'NOTA', 'ORDEM', 'OC', 'DEVOLUCAO', 'ESTORNO', 'RATEIO', 'PROVISAO', 'CONSUMO', 'APLICACAO', 'SAIDA']) if (new RegExp('\\b' + w + '\\b').test(h)) pal[w] = (pal[w] || 0) + 1; });
    const forn = {}; ls.forEach(l => { const k = l.fornecedor ? 'com fornecedor' : 'sem fornecedor'; forn[k] = (forn[k] || 0) + 1; });
    log(`   ${c}: ${n} linhas · ${forn['com fornecedor'] || 0} com fornecedor · ${cnt(l => l.documento)} com documento (${docs.size} distintos, ${naApi} são NF de RC na API) · CC com cara de placa ${cnt(l => PLACA.test(up(l.desc_cc || '').replace(/\s/g, '')))} · CC outro ${cnt(l => l.desc_cc && !PLACA.test(up(l.desc_cc).replace(/\s/g, '')))} · crédito ${cnt(l => l.natureza === 'C')}`);
    log(`     palavras no histórico: ${Object.entries(pal).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(' · ') || 'nenhuma'}`);
    const tipos = {}; ls.forEach(l => { const k = String(l.documento || '').replace(/[0-9]/g, '#').slice(0, 12) || '(vazio)'; tipos[k] = (tipos[k] || 0) + 1; });
    log(`     formato do documento: ${Object.entries(tipos).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + ' ' + v).join(' · ')}`);
  }
}

// ── o que vem do banco: contas, projetos do portal, a planilha (para conferir) ───
const pc = await pede('/api/v1/benner/plano-contas', 'plano de contas');
const CONTAS = new Map();   // handle → {e, n}
for (const c of pc) if (CONTA_GER[String(c.estrutura || '')]) CONTAS.set(String(c.handle), { e: c.estrutura, n: c.nome });
log(`contas de manutenção no plano: ${CONTAS.size} de ${Object.keys(CONTA_GER).length}`);

const sh = await tudo('sh_manutencao', 'vigencia,nivel_3,conta_gerencial,realizado');
const PROJ = new Set(sh.map(r => up(r.nivel_3)).filter(Boolean));
for (const r of await tudo('sh_dre_frota', 'nivel_3', '&vigencia=like.*2026')) if (r.nivel_3) PROJ.add(up(r.nivel_3));
log(`projetos do portal: ${PROJ.size} · planilha: ${sh.length} linhas`);

const dia = v => { if (!v) return null; const d = v instanceof Date ? v : new Date(v); return isNaN(d) ? null : d.toISOString().slice(0, 10); };
const num = v => typeof v === 'number' ? v : (Number(String(v ?? '').replace(',', '.')) || 0);
const r2 = v => Math.round(v * 100) / 100;
let falhas = 0;

for (const ym of lista) {
  const [ano, mes] = ym.split('-').map(Number);
  const vig = vigDe(ano, mes);
  const ini = `${ym}-01`, fim = `${ym}-${String(new Date(ano, mes, 0).getDate()).padStart(2, '0')}`;
  try {
    /* o balancete do mês inteiro às vezes passa dos 60 s do gateway da TI (jun/26 deu 504 em todas as tentativas):
       aí pede filial por filial (handle_filial), que é bem mais leve */
    let bal;
    try { bal = await pede(`/api/v1/benner/lancamentos-dre?ano=${ano}&mes=${mes}`, `balancete ${vig}`); }
    catch (e) { if (!/HTTP 50[234]/.test(e.message)) throw e;
      log(`   balancete ${vig}: mês inteiro não passa · pedindo por filial`);
      if (!FILIAIS) FILIAIS = (await pede('/api/v1/benner/filiais', 'filiais')).map(f => f.handle ?? f.handle_filial).filter(x => x != null);
      bal = [];
      for (const f of FILIAIS) bal.push(...await pede(`/api/v1/benner/lancamentos-dre?ano=${ano}&mes=${mes}&handle_filial=${f}`, `balancete ${vig} · filial ${f}`));
    }
    const real = bal.filter(x => (!x.cenario || /realizado/i.test(x.cenario)) && CONTAS.has(String(x.handle_conta)) && x.handle_filial != null);
    const pares = new Map();   // filial|conta → soma do balancete
    for (const x of real) { const k = x.handle_filial + '|' + x.handle_conta; pares.set(k, (pares.get(k) || 0) + num(x.valor)); }
    if (!pares.size) throw new Error('balancete sem lançamento nas contas de manutenção: nada gravado');
    const fila = [...pares.keys()]; const todas = []; const somaPar = new Map();
    let i = 0, erro = null;
    const trab = async () => { while (i < fila.length && !erro) { const k = fila[i++]; const [fil, h] = k.split('|');
      try { const rows = await razao(ano, mes, fil, h); let s = 0;
        for (const o of rows) { s += num(o['Valor']); todas.push({ ...o, _fil: +fil, _e: CONTAS.get(h).e, _n: CONTAS.get(h).n }); }
        somaPar.set(k, s);
      } catch (e) { erro = e; } } };
    await Promise.all(Array.from({ length: 6 }, trab));
    if (erro) throw erro;

    // conferência 1: razão × balancete, par a par
    let iguais = 0; for (const [k, v] of pares) if (Math.abs(v - (somaPar.get(k) || 0)) < 0.02) iguais++;

    const linhas = [];
    for (const o of todas) {
      const n3 = up(o['Projeto']); if (!PROJ.has(n3)) continue;
      const em = dia(o['Data de Emissão']), inc = dia(o['Data de Inclusão']);
      const base = em || inc || ini;
      const nat = /^c/i.test(String(o['Natureza'] || '')) ? 'C' : 'D';
      linhas.push({
        vigencia: vig, ano, mes, handle_filial: o._fil, nivel_3: n3, estrutura: o._e,
        conta_contabil: o['Conta'] || o._n, conta_gerencial: CONTA_GER[o._e],
        fornecedor: o['Fornecedor'] ? String(o['Fornecedor']).trim() : null,
        historico: 'Valor Ref. - ' + String(o['Complemento'] || '').trim(),
        data: base < ini ? ini : base > fim ? fim : base, natureza: nat,
        documento: o['Documento Contábil'] != null ? String(o['Documento Contábil']).trim() : null,
        desc_cc: o['Centro de Custo'] != null ? String(o['Centro de Custo']).trim() : null,
        realizado: r2(num(o['Valor'])), data_emissao: em, data_inclusao: inc,
      });
    }
    if (GER_SO.length && !CARTA) await forma(ym, todas, linhas);
    if (CARTA) { await paraCarta(ym, vig, todas, ini, fim); continue; }
    const porConta = {}; for (const l of linhas) porConta[l.conta_gerencial] = (porConta[l.conta_gerencial] || 0) + 1;
    const filiais = new Set(fila.map(k => k.split('|')[0])).size;
    log(`${vig}: ${fila.length} pares filial × conta em ${filiais} filiais · ${todas.length} lançamentos · razão × balancete ${iguais} de ${pares.size} pares iguais · ${linhas.length} linhas nos projetos do portal · com placa/CC ${linhas.filter(l => l.desc_cc).length} · com fornecedor ${linhas.filter(l => l.fornecedor).length}`);
    log('   por conta: ' + Object.entries(porConta).map(([k, v]) => `${k} ${v}`).join(' · '));
    if (iguais < pares.size * 0.9) throw new Error(`razão diferente do balancete em ${pares.size - iguais} de ${pares.size} pares: nada gravado`);
    if (!linhas.length) throw new Error('nenhum lançamento nos projetos do portal: nada gravado');

    // conferência 2: com a planilha, quando ela tem o mês (conta gerencial × projeto)
    const pm = sh.filter(r => r.vigencia === vig);
    if (pm.length) {
      const a = new Map(), b = new Map();
      for (const l of linhas) { const k = l.conta_gerencial + '|' + l.nivel_3; a.set(k, (a.get(k) || 0) + l.realizado); }
      for (const r of pm) { const k = r.conta_gerencial + '|' + up(r.nivel_3); b.set(k, (b.get(k) || 0) + num(r.realizado)); }
      let ig = 0, tot = 0; for (const k of new Set([...a.keys(), ...b.keys()])) { if (Math.abs((a.get(k) || 0)) < 0.005 && Math.abs((b.get(k) || 0)) < 0.005) continue; tot++; if (Math.abs((a.get(k) || 0) - (b.get(k) || 0)) < 0.02) ig++; }
      log(`   × planilha: ${ig} de ${tot} casas conta × projeto iguais ao centavo`);
    } else log('   (a planilha não tem este mês)');

    if (MODO !== 'gravar') continue;
    const agora = new Date().toISOString();
    await apaga('manut_api_linha', `vigencia=eq.${encodeURIComponent(vig)}`);
    await grava('manut_api_linha', linhas.map(l => ({ ...l, carregado_em: agora })));
    await grava('manut_api_carga', [{ vigencia: vig, ano, mes, lancamentos: todas.length, linhas: linhas.length, carregado_em: agora, tentado_em: agora, erro: null,
      resumo: { pares: pares.size, filiais, pares_iguais: iguais, por_conta: porConta } }], 'vigencia');
    log('   gravado');
  } catch (e) {
    falhas++;
    log(`::error::${vig}: ${e.message}`);
    // a carga anterior do mês continua valendo: só registra a tentativa
    if (MODO === 'gravar') { try { await fetch(`${SB}/rest/v1/manut_api_carga?vigencia=eq.${encodeURIComponent(vig)}`, { method: 'PATCH', headers: { ...H, prefer: 'return=minimal' }, body: JSON.stringify({ tentado_em: new Date().toISOString() }) }); } catch {} }
  }
}

if (MODO === 'gravar' && !CARTA) {
  const r = await rpc('manut_api_monta', {}, 300000);
  log('base montada: ' + JSON.stringify(r));
}
if (falhas) process.exit(1);
