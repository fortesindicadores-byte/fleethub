// Teste da RPS de Frota (/rps/): slides da semana a partir da foto diária (gav_diario) e as ações no Plano de Ação.
// Chromium com o banco dublado. Uso: CHART_JS=chart.umd.js ECHARTS=echarts.min.js node scripts/rps-teste.mjs   (SHOT_DIR = prints)
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import http from 'http';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CHARTJS = process.env.CHART_JS ? fs.readFileSync(process.env.CHART_JS, 'utf8') : 'window.Chart=function(){return {destroy(){},update(){}}};Chart.register=function(){};';
const ECHARTS = process.env.ECHARTS ? fs.readFileSync(process.env.ECHARTS, 'utf8') : '';
const SHOT = process.env.SHOT_DIR || '';
let ok = 0, falha = 0;
const t = (c, m, x) => { if (c) { ok++; console.log('   ✓ ' + m); } else { falha++; console.log('   ✗ ' + m + (x !== undefined ? '  (' + JSON.stringify(x) + ')' : '')); } };

/* a foto diária: MCC T1 e MCC T2 de 15/11 a 25/11/2026 (semana da RPS = 22/11 a 28/11), CGR à parte */
const dias = []; for (let d = 15; d <= 25; d++) dias.push('2026-11-' + String(d).padStart(2, '0'));
const ind = (base, d) => ({
  dp: { v: d === '2026-11-24' ? base - 6 : base, n: 1, nf: 1, b: [{ Placa: 'ABC1D23', Projeto: 'ROTA', 'Dias da última': 3, Status: 'Vencida', _s: 'cr', _o: 3 }] },
  pv: { v: 100, n: 0, b: [] }, af: { v: 96, n: 0, b: [] }, mm: { v: 92, n: 0, b: [] }, ca: { v: 70, n: 2, b: [{ Placa: 'XYZ9A88', 'Desvio da pressão (%)': -18 }, { Placa: 'XYZ9A88', 'Desvio da pressão (%)': 14 }] },
  al: { v: 85, n: 0, b: [] }, sv: { v: 100, n: 0, b: [] }, se: { v: null, n: 0, b: [] }, cf: { v: 100, n: 0, b: [] }, os: { v: 88, n: 0, b: [] },
  ck: { v: 100, n: 0, b: [] }, conf: { v: 100, n: 0, b: [] }, blz: { v: 95, n: 0, b: [] }, fca: { v: 90, n: 0, b: [] }, docs: { v: 0, n: 0, b: [] },
  qg: { v: 1, n: 1, b: [{ Data: '18/11/2026', dia: '2026-11-18', Conta: 'Manutenção de Veículos', Grupo: 'Motor', Placa: 'ABC1D23', Fornecedor: 'Oficina X', Valor: 42000, 'Rem. da conta': 300000, '% do rem.': 14 }] },
});
const GD = [];
dias.forEach(d => { [['MCC T1', 98, 95], ['MCC T2', 96, 91], ['CGR', 80, 70]].forEach(([u, b, s]) => GD.push({ dia: d, unidade: u, dados: { score: s + (d === '2026-11-24' ? -4 : 0), ind: ind(b, d) } })); });
/* a unidade TEM empilhadeira: uma foto antiga (out/26) com leitura de Stress Test Empilhadeiras e Checklist Armazém. Sem leitura nenhuma nas fotos,
   as linhas de empilhadeira não aparecem no Gerot (Renan, 21/12/2026, Macacu de verdade: "Ainda sem dados?"); o CGR do dublê fica sem */
/* o Gerot só mostra o indicador que a unidade tem leitura em alguma foto: a foto antiga traz uma leitura de cada indicador do portal */
{ const i = {}; 'sv se svs svd se1 se2 tel docs conf cfs cfq cft blz dc7 dcp cf chf cha chr cko ckt ckp ckm cfn cfl cfm res ck dp ig rla rdv rcd r12 pvn pv7 pv sla os mttr mtbf fcp fcc fca af mm ca al qg'.split(' ').forEach(k => { i[k] = { v: /^(se1|se2|svs|dc7|dcp|cko|ckp|ckm|cfn|cfl|cfm|res|rla|rdv|rcd|r12|pvn|pv7|docs|qg)$/.test(k) ? 0 : /^(pv|sv|conf|cf|ck|blz)$/.test(k) ? 100 : 96 }; });
  GD.push({ dia: '2026-10-20', unidade: 'MCC T2', dados: { score: 90, ind: i } }); GD.push({ dia: '2026-10-20', unidade: 'MCC T1', dados: { score: 90, ind: { che: { v: 96 } } } }); }
/* Anhanguera (fora do Ginfo): só o que ela tem, com as preventivas abertas em Montadora, Frio e Alinhamento */
dias.forEach(d => GD.push({ dia: d, unidade: 'ANG', dados: { score: null, ind: { dp: { v: 74, n: 0, b: [] }, pv: { v: 52, n: 0, b: [] }, pvm: { v: 60, n: 0, b: [] }, pvf: { v: 44, n: 0, b: [] }, pva: { v: 0, n: 0, b: [] }, af: { v: 80, n: 0, b: [] }, mm: { v: 93, n: 0, b: [] }, ca: { v: 100, n: 0, b: [] } } } }));
/* hoje: a foto do dia que ainda não acabou não aparece */
const HOJE = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
['MCC T1', 'MCC T2'].forEach(u => GD.push({ dia: HOJE, unidade: u, dados: { score: 10, ind: ind(10, HOJE) } }));
/* reconstruído (scripts/gav-retro.mjs): dois dias da semana de 01/11 com os MESMOS valores da foto (as médias do mês não mudam), f por indicador e dados.retro */
['2026-11-03', '2026-11-04'].forEach(d => [['MCC T1', 98, 95], ['MCC T2', 96, 91]].forEach(([u, b, s]) => { const i0 = ind(b, d), i = {};
  ['dp', 'af', 'mm', 'ca', 'ch'].forEach(k => { if (i0[k]) i[k] = Object.assign({}, i0[k], { n: 0, nf: undefined, b: [], f: 'retro' }); });
  ['pv', 'sv', 'se', 'cf', 'conf', 'ck', 'blz'].forEach(k => { if (i0[k] && i0[k].v != null) i[k] = Object.assign({}, i0[k], { f: 'mes' }); });
  GD.push({ dia: d, unidade: u, dados: { score: s, retro: true, ind: i } }); }));
/* consumo: abastecimentos de diesel do ERP e o Km/L remunerado do projeto (consumo automático, dados até 24/11) */
const ERP = [
  { ordem_servico: 1, data: '2026-11-20', placa: 'MCC1A11', projeto_os: 'EMPURRADA - MCC', hodometro: 10000, km_rodado: null, litros: 300, tipo_combustivel: 'DIESEL S10' },
  { ordem_servico: 2, data: '2026-11-22', placa: 'MCC1A11', projeto_os: 'EMPURRADA - MCC', hodometro: 10400, km_rodado: 400, litros: 200, valor: 1200, tipo_combustivel: 'DIESEL S10' },
  { ordem_servico: 3, data: '2026-11-23', placa: 'MCC1A11', projeto_os: 'EMPURRADA - MCC', hodometro: 10800, km_rodado: 400, litros: 250, valor: 1500, tipo_combustivel: 'DIESEL S10' },
  { ordem_servico: 4, data: '2026-11-25', placa: 'MCC1A11', projeto_os: 'EMPURRADA - MCC', hodometro: 11200, km_rodado: 400, litros: 160, tipo_combustivel: 'DIESEL S10' },
  { ordem_servico: 5, data: '2026-11-21', placa: 'MCC2B22', projeto_os: 'ROTA - MCC', hodometro: 5000, km_rodado: null, litros: 90, tipo_combustivel: 'DIESEL S10' },
  { ordem_servico: 6, data: '2026-11-22', placa: 'MCC2B22', projeto_os: 'ROTA - MCC', hodometro: 5300, km_rodado: 300, litros: 100, tipo_combustivel: 'DIESEL S10' },
  { ordem_servico: 7, data: '2026-11-22', placa: 'MCC2B22', projeto_os: 'ROTA - MCC', hodometro: 5300, km_rodado: 0, litros: 20, tipo_combustivel: 'ARLA 32' },
  { ordem_servico: 8, data: '2026-11-22', placa: 'CGR3C33', projeto_os: 'ROTA - CGR', hodometro: 900, km_rodado: 300, litros: 50, tipo_combustivel: 'DIESEL S10' },
];
const KML = [
  { vigencia_orig: '2026-11-01', projeto: 'EMPURRADA - MCC', placa: 'MCC1A11', km_l_rem_medio: 2, linha: 1 },
  { vigencia_orig: '2026-11-01', projeto: 'ROTA - MCC', placa: 'MCC2B22', km_l_rem_medio: 3, linha: 2 },
  { vigencia_orig: '2026-11-01', projeto: 'ROTA - CGR', placa: 'CGR3C33', km_l_rem_medio: 3, linha: 3 },
];
const CAB = [{ slug: 'consumo_km_litro', tabela: 'ca_consumo_km_litro', linhas: 3, erro: null, resumo: { dados_ate: '2026-11-24' } }];
const PA = [
  { id: 'a1', unidade: 'MCC T2', vigencia: 'nov/26', origem: 'RPS', fato: 'Calibragem', projeto: null, fato_desvio: '18/11/2026 · 70% (meta 90%) · RPS de 15/11/2026', causa: null, acao: 'Calibrar a frota da Rota', responsavel: 'ERICK SILVA', prazo: '2026-11-20', status: 'Concluída', acompanhamento: null, created_at: '2026-11-16T12:00:00Z' },
  { id: 'a2', unidade: 'MCC T1', vigencia: 'nov/26', origem: 'RPS', fato: 'OS no prazo', projeto: null, fato_desvio: '17/11/2026 · 88% (meta 90%) · RPS de 15/11/2026', causa: null, acao: 'Fechar as OS abertas há mais de 8 dias', responsavel: 'ERICK SILVA', prazo: '2026-11-21', status: 'Em andamento', acompanhamento: null, created_at: '2026-11-16T12:00:00Z' },
  { id: 'a4', unidade: 'MCC T2', vigencia: 'nov/26', origem: 'Dia a dia', fato: 'Oficina', projeto: null, fato_desvio: '', causa: null, acao: 'Cobrar retorno da ABC1D23 da oficina', responsavel: 'ERICK SILVA', prazo: '2026-11-30', status: 'Em andamento', acompanhamento: null, created_at: '2026-11-20T12:00:00Z' },
  { id: 'a3', unidade: 'CGR', vigencia: 'nov/26', origem: 'RPS', fato: 'Preventivas', projeto: null, fato_desvio: '17/11/2026 · 80% · RPS de 15/11/2026', causa: null, acao: 'Outra unidade', responsavel: null, prazo: null, status: 'Não iniciada', acompanhamento: null, created_at: '2026-11-16T12:00:00Z' },
];

const FCA = [
  { id: 'f1', unidade: 'MCC T2', vigencia: 'out/26', origem: 'Custos', projeto: 'ROTA - MCC', fato: 'Combustíveis', acao: '1.1. Vistoriar as placas listadas', responsavel: 'ERICK SILVA', prazo: '2026-11-10', status: 'Não iniciada' },
  { id: 'f2', unidade: 'MCC T1', vigencia: 'out/26', origem: 'RPM', projeto: 'EMPURRADA - MCC', fato: 'Preventivas', acao: '1.1. Zerar as preventivas vencidas', responsavel: 'ERICK SILVA', prazo: '2026-12-20', status: 'Concluída' },
  { id: 'f3', unidade: 'MCC T2', vigencia: 'set/26', origem: 'Custos', projeto: 'ROTA - MCC', fato: 'Pneus', acao: '1.1. Ação de setembro', responsavel: 'ERICK SILVA', prazo: null, status: 'Em andamento' },
  { id: 'f4', unidade: 'MCC T2', vigencia: 'out/26', origem: 'Custos', projeto: 'ROTA - MCC', fato: 'Manutenções', acao: '', responsavel: null, prazo: null, status: 'Não iniciada' },
  { id: 'f5', unidade: 'CGR', vigencia: 'out/26', origem: 'Custos', projeto: 'ROTA - CGR', fato: 'Pneus', acao: '1.1. De outra unidade', responsavel: null, prazo: null, status: 'Não iniciada' },
  { id: 'f6', unidade: 'MCC T2', vigencia: 'nov/26', origem: 'Custos', projeto: 'ROTA - MCC', fato: 'Pneus', acao: '1.1. Do mês da própria semana', responsavel: null, prazo: null, status: 'Não iniciada' },
];

const BOOKT = [
  { versao: 'DPO', cod: '1.4.1', item: '1.4', nivel: 1, requisito: 'Requisito de checklist do DPO (dublê)', guia: null },
  { versao: 'DPO', cod: '1.4.2', item: '1.4', nivel: 2, requisito: 'Segundo requisito de checklist do DPO (dublê)', guia: null },
  { versao: 'VPO', cod: '1.4.1', item: '1.4', nivel: 1, requisito: 'Requisito de checklist do VPO (dublê)', guia: 'Tela de aderência do Ginfo (dublê)' },
  { versao: 'DPO', cod: '2.1.1', item: '2.1', nivel: 1, requisito: 'Requisito de disponibilidade (dublê)', guia: null }];
// eventos do app de Indisponibilidade e a foto de ativos (IVs da Disponibilidade, 16/12/2026)
const EVI = [
  { unidade: 'MCC T2', placa: 'MCC9X99', tipo_veiculo: 'CAMINHÃO', grupo: 'CORRETIVA', status: 'Aguardando peça', data_parada: '2026-11-10', previsao_retorno: null, data_retorno: null },
  { unidade: 'MCC T2', placa: 'MCC9X99', tipo_veiculo: 'CAMINHÃO', grupo: 'CORRETIVA', status: 'Em execução', data_parada: '2026-11-01', previsao_retorno: '2026-11-04', data_retorno: '2026-11-05' },
  { unidade: 'MCC T1', placa: 'EMP0001', tipo_veiculo: 'EMPILHADEIRA', grupo: 'PREVENTIVA', status: 'Em execução', data_parada: '2026-11-20', previsao_retorno: '2026-11-30', data_retorno: null },
  { unidade: 'CGR', placa: 'CGR1A11', tipo_veiculo: 'CAMINHÃO', grupo: 'CORRETIVA', status: '', data_parada: '2026-11-22', previsao_retorno: null, data_retorno: null },
];
const EVS = [
  { data: '2026-11-24', unidade: 'MCC T2', tipo_veiculo: 'CAMINHÃO', ativos: 20, indisponiveis: 1 },
  { data: '2026-11-24', unidade: 'MCC T1', tipo_veiculo: 'EMPILHADEIRA', ativos: 5, indisponiveis: 1 },
];
const SHIM = `(${function (T0) {
  if (window.top !== window) return;
  sessionStorage.setItem('gem_hub', '1'); window.__T = T0; window.__ins = []; window.__upd = []; window.__del = [];
  window.confirm = () => true;
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'admin@conlogsa.com.br', user_metadata: { name: 'Renan' } } } } }) },
    rpc: async () => ({ data: [{ nome: 'ERICK SILVA', unidade: 'MCC T1,MCC T2', is_admin: false }, { nome: 'Renan Fortes', unidade: '', is_admin: true }], error: null }),
    from: (tab) => { const T = window.__T; let rows = (T[tab] || []).slice(), sel = '';
      const q = { then(ok) { ok({ data: rows, error: null }); }, select(s) { sel = s || ''; return q; }, order() { return q; }, or() { return q; }, lt(c, v) { rows = rows.filter(r => String(r[c]) < v); return q; },
        eq(c, v) { if (tab === 'fca_profiles') rows = [{ nome: 'Renan', unidade: '', is_admin: true }]; else rows = rows.filter(r => r[c] === v); return q; },
        in(c, vs) { rows = rows.filter(r => vs.includes(r[c])); return q; }, gte(c, v) { rows = rows.filter(r => String(r[c]) >= v); return q; },
        maybeSingle: async () => ({ data: rows[0] || null, error: null }),
        range: async (a, b) => { if (tab === 'rps_dado' && window.__semRps) return { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.rps_dado' in the schema cache" } }; let r = rows.slice(a, b + 1); if (/score:dados->score/.test(sel)) r = r.map(x => ({ dia: x.dia, unidade: x.unidade, score: x.dados.score })); const mj = sel.match(/v:dados->ind->(\w+)->v/); if (mj) r = r.map(x => ({ dia: x.dia, unidade: x.unidade, v: x.dados.ind[mj[1]] ? x.dados.ind[mj[1]].v : null })); if (/v:dados->score/.test(sel)) r = r.map(x => ({ dia: x.dia, unidade: x.unidade, v: x.dados.score })); return { data: JSON.parse(JSON.stringify(r)), error: null }; },
        insert: (r0) => { const r = Object.assign({ id: 'n' + (window.__ins.length + 1), created_at: new Date().toISOString() }, r0); window.__ins.push({ tab, r: r0 }); (T[tab] = T[tab] || []).push(r);
          const q2 = { select: () => q2, single: async () => ({ data: Object.assign({}, r), error: null }) }; return q2; },
        upsert: (r0) => { if (tab === 'rps_dado' && window.__semRps) return { error: { code: 'PGRST205', message: "Could not find the table 'public.rps_dado' in the schema cache" } }; const r = Object.assign({ id: 90 + window.__ins.length, updated_at: new Date().toISOString() }, r0); window.__ins.push({ tab, r: r0 }); (T[tab] = T[tab] || []).push(r);
          const q2 = { select: () => q2, single: async () => ({ data: Object.assign({}, r), error: null }) }; return q2; },
        update: (p) => ({ eq: async (c, v) => { window.__upd.push({ tab, p, id: v }); (T[tab] || []).filter(r => r[c] === v).forEach(r => Object.assign(r, p)); return { error: null }; } }),
        delete: () => ({ eq: async (c, v) => { window.__del.push({ tab, id: v }); T[tab] = (T[tab] || []).filter(r => r[c] !== v); return { error: null }; } }) };
      return q; } }) };
}})(${JSON.stringify({ gav_diario: GD, plano_acao: PA, fca: FCA, erp_abastecimentos: ERP, ca_consumo_km_litro: KML, consumo_auto_base: CAB, dpo_book: BOOKT, indisponibilidade: EVI, disp_snapshot: EVS })});`;

const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); let f = path.join(RAIZ, u); if (u.endsWith('/')) f = path.join(f, 'index.html');
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); }); });
await new Promise(r => srv.listen(8796, r));
const br = await chromium.launch({ executablePath: process.env.PW_CHROME || '/opt/pw-browsers/chromium' });

async function abre({ w = 1600, h = 900, tema = 'dark', semRps = false, u = 'MCC' } = {}) {
  const ctx = await br.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  if (semRps) await pg.addInitScript(() => { window.__semRps = true; });
  await pg.addInitScript(SHIM);
  await pg.addInitScript(tm => { try { localStorage.setItem('bi_theme', tm); } catch (e) {} }, tema);
  await pg.route('**/cdn.jsdelivr.net/**', r => { const u = r.request().url(); r.fulfill({ status: 200, contentType: 'application/javascript', body: /supabase/.test(u) ? '/*dublê no initScript*/' : /chart\.js/.test(u) ? CHARTJS : /echarts/.test(u) ? ECHARTS : '/*stub*/' }); });
  await pg.route('**/fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await pg.route('**/assets/gviz-cache.js*', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await pg.route('**/assets/build-check.js*', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await pg.goto('http://localhost:8796/rps/index.html?u=' + u, { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => window.__apresPronto === true, null, { timeout: 30000 });
  await pg.waitForFunction(() => { const f = document.getElementById('prev'); return f && f.contentWindow && f.contentWindow.__deckPronto; }, null, { timeout: 20000 });
  await pg.waitForTimeout(500);
  await pg.evaluate(() => { _ICS_IV.forEach(k => IV_AB.add(k)); monta(); }); await pg.waitForTimeout(900);
  return { ctx, pg, errs };
}
const slideTxt = (pg, item) => pg.evaluate(it => { const s = DECK.find(d => d.item === it); if (!s) return ''; const d = document.createElement('div'); d.innerHTML = s.html; return d.textContent.replace(/\s+/g, ' '); }, item);
const vaiItem = (pg, item) => pg.evaluate(it => { POS = DECK.findIndex(d => d.item === it); mostra(); }, item);

console.log('1 · MCC (T1 + T2), semana de 22/11/2026');
{
  const { ctx, pg, errs } = await abre();
  const e = await pg.evaluate(() => ({ itens: DECK_X.map(d => d.item), tela: DECK.map(d => d.item), nums: [...document.querySelectorAll('#seq .sq .sq-n')].map(x => x.textContent), vig: VIG, cods: CODS.join(','), sub: document.getElementById('titSub').textContent }));
  t(!e.tela.includes('fim') && e.tela.length === e.itens.length - 1, 'o encerramento só no arquivo (PDF, PPT, Salvar): na tela não aparece', e.tela);
  t(e.nums[0] === '1.' && e.nums[1] === '2.' && e.nums[2] === '3.', 'Capa = 1., Sumário = 2. e o conteúdo segue do 3.', e.nums);
  t(JSON.stringify(e.itens.filter((x, i, a) => !(x === 'gerot' && a[i - 1] === 'gerot'))) === JSON.stringify(['capa', 'sumario', 'tor', 'tor', 'resumo', 'follow', 'follow', 'gerot', 'plano', 'acoes', 'fim']), 'capa · sumário · TOR e chamada (2) · Resumo · Follow-up S-1 · Gerot (um slide) · Calendário de manutenção e DTO · Ações · encerramento', e.itens);
  t(e.vig === '2026-11-22', 'abre na semana do último dia com foto (22/11)', e.vig);
  t(e.cods === 'MCC T1,MCC T2', 'MCC = T1 + T2 (CGR fora)', e.cods);
  t(/S48 · 22\/11 a 28\/11/.test(e.sub), 'subtítulo com a semana', e.sub);

  // Resumo
  const r = await slideTxt(pg, 'resumo');
  t(/Score da semana/.test(r) && /vs S-1/.test(r) && /Posição/.test(r) && /Quebras Grandes/.test(r), 'Resumo: score, vs S-1, posição e quebras', r.slice(0, 200));
  const sc = await pg.evaluate(() => [valSem('score', '2026-11-22'), valSem('score', '2026-11-15')]);
  // 22/11 a 25/11: (95+91)/2 = 93 em 22, 23, 25; 24/11 = 89 → (93*3+89)/4 = 92
  t(Math.abs(sc[0] - 92) < 0.01 && Math.abs(sc[1] - 93) < 0.01, 'score da semana = média dos dias (92) e da S-1 (93)', sc);
  t(/1º de 2/.test(r), 'posição entre as unidades (MCC 1º, CGR 2º)', r.match(/Posição.{0,30}/));

  // Gerot
  const mx = await pg.evaluate((HOJE) => { const d = document.getElementById('prev').contentDocument; const tb = d.querySelector('table.rps-mx'); if (!tb) return null;
    const dias = [...tb.querySelectorAll('tr.h2 th.dia:not(.sem)')].map(th => th.textContent.trim());
    const linha = n => [...tb.ownerDocument.querySelectorAll('table.rps-mx tbody tr')].find(tr => (tr.querySelector('td.ind .nome') || tr.querySelector('td.ind') || {}).textContent === n);
    const dp = linha('Disponibilidade'), qg = linha('Quebras Grandes'), scr = tb.ownerDocument.querySelector('table.rps-mx tr.score');
    const cel = (tr, dd) => { const c = tr && tr.querySelector(`td[data-d="${dd}"]`); return c ? { t: c.textContent, c: c.className } : null; };
    return { dias, sem: [...tb.querySelectorAll('th.sw')].map(x => x.textContent.trim()), dp24: cel(dp, '2026-11-24'), dp23: cel(dp, '2026-11-23'), qg18: (qg && qg.querySelector('td[data-w="2026-11-15"]') || {}).textContent, qg24: cel(qg, '2026-11-24'),
      sc24: cel(scr, '2026-11-24'), real: dp && dp.querySelectorAll('td')[2].textContent, temSep: !!tb.querySelector('tr.sep'),
      hoje: !!tb.querySelector(`td[data-d="${HOJE}"]`), nSem: tb.querySelectorAll('tr.h2 th.dia.sem').length,
      pvDl: (() => { const l = linha('Preventivas'); return l ? [l.querySelectorAll('td')[3].className, l.querySelectorAll('td')[4].className] : null; })(),
      cons: (() => { const l = linha('Consumo Km/L'); if (!l) return null; const td = l.querySelectorAll('td'); return { meta: td[1].textContent, real: td[2].textContent, dl: td[3].textContent, c22: cel(l, '2026-11-22'), c23: cel(l, '2026-11-23'), c25: cel(l, '2026-11-25'), sem: (l.querySelector('td.sem[data-w="2026-11-22"]') || {}).textContent }; })() }; }, HOJE);
  const cor = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, w = d.defaultView;
    const dia = d.querySelector('table.rps-mx td.v.cg:not(.sem)'), sem = d.querySelector('table.rps-mx td.v.sem.cg'), td = d.querySelector('table.rps-mx tbody td.v:not(.sem)');
    const cs = e => e ? { c: w.getComputedStyle(e).color, b: w.getComputedStyle(e).backgroundColor, l: w.getComputedStyle(e).boxShadow } : null; return { dia: cs(dia), sem: cs(sem), td: cs(td) }; });
  t(cor.dia && cor.dia.b === 'rgba(0, 0, 0, 0)' && cor.sem && cor.sem.b !== 'rgba(0, 0, 0, 0)' && /inset/.test(cor.td.l) && /inset/.test(cor.dia.l), 'dias só com a fonte colorida, Sem. só com o fundo, filete em toda linha', cor);
  t(mx && mx.dias.length === 7, 'a semana da RPS abre em 7 dias', mx && mx.dias);
  t(mx && mx.sem.some(s => /^S47/.test(s)), 'as semanas anteriores do mês vêm fechadas (S47)', mx && mx.sem);
  t(mx && mx.dp24 && mx.dp24.t === '91%' && /cr/.test(mx.dp24.c), 'Disponibilidade em 24/11: 91% (média T1 e T2) em vermelho', mx && mx.dp24);
  t(mx && mx.dp23 && mx.dp23.t === '97%' && /cg/.test(mx.dp23.c), 'Disponibilidade em 23/11: 97% em verde', mx && mx.dp23);
  t(mx && mx.qg18 === '2', 'Quebras Grandes contam no dia do lançamento (18/11, T1 e T2 = 2 na S47)', mx && mx.qg18);
  t(mx && mx.qg24 && mx.qg24.t === '0', 'Quebras Grandes: 0 nos outros dias', mx && mx.qg24);
  const qgSem = await pg.evaluate(() => ({ d10: valDia('qg', '2026-11-10'), w08: valSem('qg', '2026-11-08') }));
  t(qgSem.d10 === 0 && qgSem.w08 === 0, 'Quebras Grandes também nos dias e semanas sem foto do Gestão à Vista (pela lista do mês)', qgSem);
  t(mx && mx.sc24 && mx.sc24.t === '89,0', 'linha Score por dia', mx && mx.sc24);
  t(mx && !mx.temSep, 'sem a linha Custos no meio da tabela');
  t(mx && !mx.hoje, 'o dia de hoje não aparece (o dia entra quando acaba)', mx && mx.hoje);
  t(mx && mx.nSem === 4, 'Sem. nas três semanas fechadas e no fim da semana aberta', mx && mx.nSem);
  t(mx && mx.pvDl && mx.pvDl.every(c => /\bcg\b/.test(c)), '▲ zero (Preventivas 100% de 100%) em verde', mx && mx.pvDl);
  t(mx && mx.cons && mx.cons.c22 && mx.cons.c22.t === '2,33' && /cg/.test(mx.cons.c22.c), 'Consumo 22/11: 700 km ÷ 300 L = 2,33, no remunerado (verde)', mx && mx.cons);
  t(mx && mx.cons && mx.cons.c23 && mx.cons.c23.t === '1,60' && /cr/.test(mx.cons.c23.c), 'Consumo 23/11: 1,60 contra 2,00 (vermelho)', mx && mx.cons);
  t(mx && mx.cons && !mx.cons.c25, 'Consumo depois do último dia completo do ERP fica vazio', mx && mx.cons);
  t(mx && mx.cons && mx.cons.real === '2,00' && mx.cons.meta === '2,20' && mx.cons.dl === '-9%' && mx.cons.sem === '2,00', 'Consumo da semana: 1.100 km ÷ 550 L = 2,00 contra 2,20 de remunerado (régua de litros), Arla e CGR fora', mx && mx.cons);

  // cabeçalho alinhado com o conteúdo em toda tabela do deck (Renan, 29/11/2026: "cabeçalho desalinhado com o conteúdo? Isso é nosso padrão")
  const desal = await pg.evaluate(async () => { const out = []; for (let i = 0; i < DECK.length; i++) { POS = i; mostra(); await new Promise(r => setTimeout(r, 120));
    const d = document.getElementById('prev').contentDocument; d.querySelectorAll('table').forEach(tb => { const trs = [...tb.querySelectorAll('tr')], hr = trs.filter(r => r.querySelector('th') && !r.querySelector('td')).pop(), br = trs.find(r => !r.querySelector('th') && r.querySelectorAll('td').length > 2); if (!hr || !br) return;
      const hs = [...hr.children], bs = [...br.children]; if (hs.length !== bs.length) return;
      hs.forEach((h, j) => { const a = getComputedStyle(h).textAlign, b = getComputedStyle(bs[j]).textAlign; const n = x => x === 'start' ? 'left' : x === 'end' ? 'right' : x; if (n(a) !== n(b)) out.push(DECK[i].item + ':' + h.textContent.trim() + ' ' + a + '≠' + b); }); }); }
    return out; });
  t(!desal.length, 'todo cabeçalho de tabela alinhado com o conteúdo (Meta, Real, ▲, ▲% à direita)', desal);
  await vaiItem(pg, 'gerot'); await pg.waitForTimeout(200);
  // legenda do Gerot: mesma letra, peso e tom da coluna Meta; a dica em itálico (Renan, 29/11/2026)
  const lg = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, L = d.querySelector('.rps-leg span'), M = d.querySelector('table.rps-mx tbody tr td.n'), I = d.querySelector('.rps-leg span.li');
    if (!L || !M) return null; const a = getComputedStyle(L), b = getComputedStyle(M); return { cor: a.color === b.color, peso: a.fontWeight === b.fontWeight, tam: a.fontSize === b.fontSize, ita: !!I && getComputedStyle(I).fontStyle === 'italic', a: [a.color, a.fontWeight, a.fontSize], b: [b.color, b.fontWeight, b.fontSize] }; });
  t(lg && lg.cor && lg.tam && lg.ita, 'legenda do Gerot só com a dica, em itálico, na letra da Meta (a Meta em negrito, Renan 17/12/2026)', lg);
  // mouse no Gerot: linha e coluna em cinza claro, sem contorno laranja
  const hov = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, tb = d.querySelector('table.rps-mx'), r = tb.querySelectorAll('tbody tr')[2], td = r.children[6];
    td.dispatchEvent(new d.defaultView.MouseEvent('mouseover', { bubbles: true }));
    const hl = [...tb.querySelectorAll('td.hl')], lin = [...r.children].every(x => x.classList.contains('hl')), pint = [...r.children].every(x => /gradient/.test(getComputedStyle(x).backgroundImage)), col = [...tb.querySelectorAll('tbody tr:not(.score)')].every(x => !x.children[6] || x.children[6].classList.contains('hl'));
    return { n: hl.length, lin, col, pint, bg: getComputedStyle(td).backgroundImage.slice(0, 40), out: getComputedStyle(td).outlineStyle }; });
  t(hov.lin && hov.col && hov.pint && /gradient/.test(hov.bg) && hov.out === 'none', 'mouse no Gerot acende a linha e a coluna inteiras (cinza, também nas células coloridas), sem contorno laranja', hov);
  // botão direito no slide abre o menu de exportação do portal
  await pg.waitForFunction(() => { const d = document.getElementById('prev').contentDocument; return d && d.querySelector('script[src*="excel-export"]') && d.defaultView.H2CPrep; }, null, { timeout: 8000 }).catch(() => {});
  const xl = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, td = d.querySelector('table.rps-mx tbody td.ind'); td.dispatchEvent(new d.defaultView.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 50 })); const m = d.getElementById('xl-menu'); return m ? m.innerText.replace(/\s+/g, ' ') : null; });
  t(xl && /Exportar Excel/.test(xl) && /Exportar imagem/.test(xl), 'botão direito na tabela do slide: Exportar Excel e imagem', xl);
  await vaiItem(pg, 'resumo'); await pg.waitForTimeout(300);
  // layout novo (01/12/2026): o Resumo tem cards quadrados com filete de 1 px e fundo translúcido, sem as linhas soltas da versão branca
  const sep = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'), cs = [...s.querySelectorAll('.card')].filter(x => x.offsetParent);
    const g = cs[0] ? getComputedStyle(cs[0]) : null; return { n: cs.length, deck: d.body.classList.contains('est-deck'), brd: g ? g.borderTopWidth : '', raio: g ? g.borderTopLeftRadius : '', sombra: g ? g.boxShadow : '', linhas: d.querySelectorAll('.sep-l').length }; });
  t(!sep.deck && sep.n >= 2 && sep.raio === '0px' && sep.linhas > 0, 'Resumo na versão branca (02/12/2026): sem card atrás, blocos separados por linhas', sep);
  await vaiItem(pg, 'gerot'); await pg.waitForTimeout(200);
  const scd = await pg.evaluate(() => { const r = document.getElementById('prev').contentDocument.querySelector('table.rps-mx tr.score'); return [...r.children].slice(0, 5).map(x => [x.textContent, x.className]); });
  t(/%$/.test(scd[3][0]) && /%$/.test(scd[4][0]) && /\bb\b/.test(scd[3][1]) && /\bb\b/.test(scd[4][1]) && !/\bb\b/.test(scd[2][1]) && /c[gr]/.test(scd[3][1]), 'Score com ▲ % e ▲ YTD % inteiros e em negrito, Real sem negrito', scd);
  // foto do slide pelo html2canvas real (o mesmo do PDF/PPT): a sombra interna das linhas não pode virar bloco
  if (process.env.H2C && SHOT) for (const it of ['resumo', 'gerot']) { await vaiItem(pg, it); await pg.waitForTimeout(300);
    const png = await pg.evaluate(async src => { const f = document.getElementById('prev'), w = f.contentWindow, d = f.contentDocument; if (!w.html2canvas) { const sc = d.createElement('script'); sc.textContent = src; d.head.appendChild(sc); } d.documentElement.classList.add('h2c'); d.querySelectorAll('.hl').forEach(x => x.classList.remove('hl'));
      const sl = [...d.querySelectorAll('.slide')].find(x => x.offsetParent !== null && x.getBoundingClientRect().width > 0) || d.querySelector('.slide'); const c = await w.html2canvas(sl, { scale: 1, backgroundColor: '#ffffff', logging: false, windowWidth: 1280, windowHeight: 720 }); return c.toDataURL('image/png'); }, fs.readFileSync(process.env.H2C, 'utf8'));
    fs.writeFileSync(path.join(SHOT, 'h2c-' + it + '.png'), Buffer.from(png.split(',')[1], 'base64')); }
  if (process.env.H2C) await pg.evaluate(() => document.getElementById('prev').contentDocument.documentElement.classList.remove('h2c'));
  // detalhe do consumo
  await vaiItem(pg, 'gerot');
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; d.querySelector('td[data-k="cons"][data-d="2026-11-23"]').click(); });
  await pg.waitForTimeout(300);
  const dc = await pg.evaluate(() => ({ kp: document.getElementById('drK').innerText.replace(/\s+/g, ' '), bot: document.getElementById('drB').innerText.replace(/\s+/g, ' ') }));
  t(/Meta 2,00/i.test(dc.kp) && /MCC1A11/.test(dc.bot) && /1,78/.test(dc.bot), 'detalhe do consumo: meta do dia e as placas que abasteceram', dc);
  const dct = await pg.evaluate(() => { const tb = document.querySelector('#drB table'); if (!tb) return null; const tr = tb.querySelector('tbody tr'); return { cab: [...tb.querySelectorAll('th')].map(x => x.textContent), cel: [...tr.querySelectorAll('td')].map(x => [x.textContent, x.className]), trc: tr.className, n: tb.querySelectorAll('tbody tr:not(.mais)').length, tit: !!document.querySelector('#drB h5') }; });
  t(dct && dct.cab.join('|') === 'Placa|Unidade|Rem|Real|Δ|Δ %|Impacto' && !dct.tit, 'tabela do consumo só com Placa, (Unidade), Rem, Real, Δ, Δ% e Impacto, sem título em cima', dct && dct.cab);
  t(dct && dct.cel.map(c => c[0]).join('|') === 'MCC1A11|MCC T1|2,00|1,78|−0,22|−11,1%|+300' && dct.n === 2, 'acumulado de 01 a 23/11: MCC1A11 800 km ÷ 450 L = 1,78 contra 2,00, impacto +300 (50 L × R$ 6/L), e a placa de 21–22/11 entra', dct && dct.cel);
  t(dct && !dct.trc && !dct.cel[0][1] && !dct.cel[1][1] && dct.cel[2][1] === 'n' && dct.cel[3][1] === 'n' && dct.cel[4][1] === 'n cr' && dct.cel[5][1] === 'n cr' && dct.cel[6][1] === 'n cr', 'só ▲, ▲% e Impacto têm cor; a linha não pinta; número à direita e texto à esquerda', dct);
  await pg.evaluate(() => fechaDr());

  // detalhe + gerar ação
  await vaiItem(pg, 'gerot');
  // semana e acumulado abrem o detalhe da SEMANA, com o gráfico por semana (Renan, 29/11/2026)
  for (const [q, nome] of [['td.sem[data-k="dp"][data-w="2026-11-22"]', 'clicar na semana'], ['td.n[data-k="dp"][data-w="2026-11-22"]', 'clicar no Real do acumulado']]) {
    await pg.evaluate(q => { const d = document.getElementById('prev').contentDocument; d.querySelector(q).click(); }, q);
    await pg.waitForTimeout(300);
    const sw = await pg.evaluate(() => ({ t: document.getElementById('drT').textContent, kp: document.getElementById('drK').innerText.replace(/\s+/g, ' '), graf: !!document.querySelector('#drF canvas') }));
    t(/Disponibilidade · S\d+ · 22\/11 a 28\/11/.test(sw.t) && /Real da semana/.test(sw.kp) && /Média da rede/.test(sw.kp) && !/Semana anterior|Acumulado/.test(sw.kp) && !sw.graf, nome + ' abre o detalhe da semana: em cima só o Real e a média da rede', sw.t + ' ' + sw.kp);
    await pg.evaluate(() => fechaDr());
  }
  for (const k of ['cons', 'score', 'qg']) {
    const ok = await pg.evaluate(k => { const d = document.getElementById('prev').contentDocument, td = d.querySelector(`td.sem[data-k="${k}"]`); if (!td) return 'sem célula'; td.click(); const r = document.getElementById('drF').classList.contains('on') && /· S\d+ ·/.test(document.getElementById('drT').textContent); fechaDr(); return r; }, k);
    t(ok === true, 'semana de ' + k + ' abre o detalhe da semana', ok);
  }
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; d.querySelector('td[data-k="dp"][data-d="2026-11-24"]').click(); });
  await pg.waitForTimeout(300);
  const dr = await pg.evaluate(() => ({ on: document.getElementById('drF').classList.contains('on'), t: document.getElementById('drT').textContent, kp: document.getElementById('drK').innerText.replace(/\s+/g, ' '), linhas: document.querySelectorAll('#drB tbody tr').length, uni: document.getElementById('drU').value, donos: [...document.getElementById('drD').options].map(o => o.text) }));
  t(dr.on && /Disponibilidade · ter 24\/11\/2026/.test(dr.t), 'clicar no dia abre o detalhe do indicador', dr.t);
  t(!/MCC T1/.test(dr.kp) && /Real do dia/.test(dr.kp), 'em cima não repete as unidades (16/12: "muita informação")', dr.kp);
  t(dr.linhas === 2, 'bottom do dia (as placas paradas das duas unidades)', dr.linhas);
  await pg.waitForTimeout(400);
  const ex = await pg.evaluate(() => ({ q: document.getElementById('drK').innerText.replace(/\s+/g, ' '), tops: [...new Set([...document.getElementById('drK').children].map(e => Math.round(e.getBoundingClientRect().top / 4)))].length, kh: document.getElementById('drK').offsetHeight, kbg: [...document.getElementById('drK').children].map(e => getComputedStyle(e).backgroundColor).filter(c => !/rgba\(0, 0, 0, 0\)|transparent/.test(c)).length, dica: [...document.getElementById('drK').children].map(e => e.title).join(' '), ali: (() => { const tb = document.querySelector('#drB table'), hs = [...tb.tHead.rows[0].cells], cs = [...tb.tBodies[0].rows[0].cells]; return hs.every((h, i) => getComputedStyle(h).textAlign === getComputedStyle(cs[i]).textAlign); })(), ncard: document.getElementById('drK').children.length, graf: !!document.querySelector('#drF canvas'), rede: ((document.getElementById('drRede') || {}).innerText || '') + ' ' + ((document.getElementById('drRede') || {}).title || ''), bt: document.getElementById('drAbB').textContent, btv: getComputedStyle(document.getElementById('drAbB')).display !== 'none', vis: [...document.querySelectorAll('#drB tbody tr')].filter(r => r.offsetHeight > 0 && !r.classList.contains('mais')).length, thc: getComputedStyle(document.querySelector('#drB th')).backgroundColor, gav: (document.getElementById('drGav') || {}).href || '', th: document.querySelector('#drB thead').textContent, re: (document.querySelector('#drB tbody td:nth-child(3)') || {}).textContent }));
  t(/Real do dia/.test(ex.q) && /Meta \d/.test(ex.q) && /vs meta/.test(ex.q) && /Média da rede/.test(ex.q) && !/Semana ·|Acumulado|Para bater/.test(ex.q) && !ex.graf, 'em cima só o Real (meta e Δ) e a média da rede (Δ)', ex.q);
  t(ex.ncard === 2 && ex.kbg === 0 && ex.kh <= 48, 'sem cards: o resumo é uma linha de texto (até duas), sem caixa, e a altura fica para a tabela', [ex.ncard, ex.kbg, ex.kh, ex.tops]);
  t(ex.btv && /Verificar ações já abertas \(\d+\)/.test(ex.bt), 'botão "Verificar ações já abertas" no lugar da lista', ex.bt);
  t(ex.vis >= 1, 'a tabela das placas aparece com linhas', ex.vis);
  t((ex.thc === 'rgb(225, 223, 217)' || ex.thc === 'rgb(28, 33, 40)') && ex.ali, 'tabela das placas no padrão: cabeçalho no tom dos cabeçalhos do portal e alinhado com o conteúdo', [ex.thc, ex.ali]);
  const ob = await pg.evaluate(() => ({ mm: ordBot('mm', [{ Placa: 'A', 'Sulco (mm)': 1.8, _s: 'cr' }, { Placa: 'B', 'Sulco (mm)': 2.5, _s: 'cy' }, { Placa: 'C', 'Sulco (mm)': 0, _s: 'cr' }, { Placa: 'D', 'Sulco (mm)': 1.2, _s: 'cr' }, { Placa: 'E', 'Sulco (mm)': 2.1, _s: 'cy' }]).map(r => r.Placa).join(''),
    ca: ordBot('ca', [{ Placa: 'A', 'Desvio da pressão (%)': -12, _s: 'cy' }, { Placa: 'B', 'Desvio da pressão (%)': -35, _s: 'cr' }, { Placa: 'C', 'Desvio da pressão (%)': 28, _s: 'cr' }]).map(r => r.Placa).join(''),
    pv: ordBot('pv', [{ Placa: 'A', 'Dias p/ próxima': 3, _s: 'cy' }, { Placa: 'B', 'Dias p/ próxima': -20, _s: 'cr' }, { Placa: 'C', 'Dias p/ próxima': -45, _s: 'cr' }]).map(r => r.Placa).join(''),
    conf: ordBot('conf', [{ Placa: 'A', Vencimento: '10/11/2026', _s: 'cr' }, { Placa: 'B', Vencimento: '02/10/2026', _s: 'cr' }]).map(r => r.Placa).join('') }));
  t(ob.mm === 'CDAEB' && ob.ca === 'BCA' && ob.pv === 'CBA' && ob.conf === 'BA', 'bottom sempre do pior para o melhor: status e, dentro dele, a medida do indicador (menor sulco, maior desvio, mais vencido)', ob);
  if (SHOT) { await pg.screenshot({ path: path.join(SHOT, 'rps-drill-dia.png') });
    await pg.evaluate(() => { fechaDr(); const d = document.getElementById('prev').contentDocument; d.querySelector('td[data-k="ca"][data-d="2026-11-24"]').click(); }); await pg.waitForTimeout(700);
    await pg.screenshot({ path: path.join(SHOT, 'rps-drill-posicao.png') });
    await pg.evaluate(() => { fechaDr(); const d = document.getElementById('prev').contentDocument; d.querySelector('td[data-k="dp"][data-d="2026-11-24"]').click(); }); await pg.waitForTimeout(700); }
  await pg.evaluate(() => abreAbertas());
  const ab = await pg.evaluate(() => ({ on: document.getElementById('abF').classList.contains('on'), tx: document.getElementById('abB').innerText.replace(/\s+/g, ' ') }));
  t(ab.on && /Oficina/.test(ab.tx) && /ABC1D23/.test(ab.tx) && /Em andamento/.test(ab.tx), 'a caixa das ações já abertas lista as ações das placas do bottom', ab.tx);
  await pg.keyboard.press('Escape');
  t(await pg.evaluate(() => !document.getElementById('abF').classList.contains('on') && document.getElementById('drF').classList.contains('on')), 'Esc fecha só a caixa das ações abertas');
  t(/gestao-a-vista\/index\.html\?u=MCC%20T2&vw=disp/.test(ex.gav), 'link para a visão do indicador no Gestão à Vista', ex.gav);
  t(!/Últimas 4 sem\./.test(ex.th) && /^Placa/.test(ex.th) && /Status$/.test(ex.th), 'tabela do detalhe: a placa primeiro, o status no fim, sem a reincidência', ex.th);
  t(/Média da rede/.test(ex.rede) && /\d+%/.test(ex.rede) && /melhor unidade/.test(ex.rede), 'rede no resumo: média das unidades (a melhor unidade na dica)', ex.rede);
  await pg.evaluate(() => preenchePlacas());
  t(/ABC1D23/.test(await pg.inputValue('#drA')), 'preencher a ação com as placas do bottom');
  await pg.fill('#drA', '');
  const st = await pg.evaluate(() => { const td = document.querySelector('#drB td.st'); return td ? { t: td.textContent, i: td.querySelector('i').className, cor: getComputedStyle(td).color } : null; });
  t(st && st.t === 'Vencida' && st.i === 'cr' && /Dias da última/.test(await pg.evaluate(() => document.querySelector('#drB thead').textContent)), 'bottom com Dias da última e Status com farol redondo', st);
  t(dr.uni === 'MCC T2' && dr.donos[0] === 'ERICK SILVA', 'a ação vai para a unidade pior, com o gestor de frota primeiro', dr);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-detalhe.png') });
  const lj = await pg.evaluate(() => { const cx = document.querySelector('#drF .cx.dr'), lar = [...cx.querySelectorAll('*')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && /rgb\(249, 115, 22\)/.test(getComputedStyle(e).color)).map(e => e.textContent.trim()); return lar; });
  t(!lj.length, 'nenhum texto laranja no detalhe', lj);
  const scr = await pg.evaluate(() => { const tb = document.querySelector('#drB .dr-t tbody'), r = tb.querySelector('tr'); for (let i = 0; i < 40; i++) tb.appendChild(r.cloneNode(true)); ajustaDr(); const cx = document.querySelector('#drF .cx.dr'), tw = document.querySelector('#drB .dr-tw'); return { cx: cx.scrollHeight - cx.clientHeight, tw: tw.scrollHeight - tw.clientHeight, mais: (tb.querySelector('tr.mais') || {}).textContent || '', ov: getComputedStyle(cx).overflowY }; });
  t(scr.cx <= 1 && scr.tw <= 1 && /\+ \d+ linhas/.test(scr.mais) && scr.ov === 'hidden', 'detalhe sem barra de rolagem: com 42 linhas mostra as que cabem e diz quantas ficaram de fora', scr);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-detalhe-cheio.png') });
  await pg.fill('#drA', 'Cobrar a oficina pelas placas paradas');
  await pg.fill('#drP', '2026-12-01');
  await pg.evaluate(() => geraAcao()); await pg.waitForTimeout(500);
  const ins = await pg.evaluate(() => window.__ins.slice(-1)[0]);
  t(ins && ins.tab === 'plano_acao' && ins.r.origem === 'RPS' && ins.r.unidade === 'MCC T2' && ins.r.fato === 'Disponibilidade' && /^24\/11\/2026 · 91% \(meta 95%\) · RPS de 22\/11\/2026$/.test(ins.r.fato_desvio) && ins.r.prazo === '2026-12-01' && ins.r.vigencia === 'nov/26', 'Gerar ação grava no Plano de Ação (origem RPS)', ins);
  const ac = await slideTxt(pg, 'acoes');
  t(/Cobrar a oficina/.test(ac) && /24\/11/.test(ac) && /Disponibilidade/.test(ac), 'a ação entra no slide de Ações da semana', ac.slice(0, 300));
  t(await pg.evaluate(() => DECK[POS].item) === 'acoes', 'depois de gerar, a prévia vai para o slide de Ações');

  // follow-up S-1
  const fw = await slideTxt(pg, 'follow');
  t(!/Calibrar a frota/.test(fw) && /Fechar as OS/.test(fw) && !/Outra unidade/.test(fw) && /Concluídas\s*1/.test(fw), 'Follow-up da última RPS: só a ação em aberto na tabela (a concluída fica só na contagem)', fw.slice(0, 300));
  t(/15\/11 a 21\/11/.test(fw) && /última RPS/.test(fw), 'o follow-up diz de qual reunião são as ações (a última RPS com ação)');
  // follow-up da RPM: as ações do FCA do último mês tratado (out/26), num slide à parte
  const fr = await pg.evaluate(() => { const ss = DECK.filter(d => d.item === 'follow'); const d = document.createElement('div'); d.innerHTML = ss[1] ? ss[1].html : ''; return { n: ss.length, tx: d.textContent.replace(/\s+/g, ' '), linhas: [...d.querySelectorAll('tr[data-fca]')].map(r => r.dataset.fca), ac: [...d.querySelectorAll('tr[data-fca] td.rps-txt')].map(c => c.textContent) }; });
  if (SHOT) { await pg.evaluate(() => { POS = DECK.map(d => d.item).lastIndexOf('follow'); mostra(); }); await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(SHOT, 'rps-follow-rpm.png') }); await pg.evaluate(() => { POS = DECK.findIndex(d => d.item === 'follow'); mostra(); }); await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(SHOT, 'rps-follow-rpq.png') }); }
  t(fr.n === 2 && /ações da RPM · out\/26/.test(fr.tx), 'follow-up em dois slides: última RPS e ações da RPM (out/26)', fr.tx.slice(0, 160));
  t(JSON.stringify(fr.linhas) === JSON.stringify(['f1']), 'RPM: só as ações EM ABERTO da unidade no último mês tratado (sem a concluída, sem set/26, sem o mês da semana, sem fato sem ação, sem outra unidade)', fr.linhas);
  t(fr.ac[0] === 'Vistoriar as placas listadas' && /Ações da RPM\s*2\s*ações no total\s*Concluídas\s*150% das ações\s*Em aberto\s*150% das ações\s*Vencidas\s*1/.test(fr.tx), 'RPM: a ação sem o número, e as contagens (2 · 1 concluída · 1 em aberto · 1 vencida)', [fr.ac[0], fr.tx.slice(0, 200)]);
  t(!/Dono/.test(fr.tx) && /Fato\s*Ação\s*Prazo\s*Status/.test(fr.tx), 'follow-up enxuto: Fato · Ação · Prazo · Status, sem Dono', fr.tx.slice(0, 200));
  // clicar na ação da RPM abre a MESMA caixa do FCA (Renan, 16/12/2026: "quando abre abre igual FCA ou Plano de ação")
  await pg.evaluate(() => { abreFca('f1'); }); await pg.waitForTimeout(300);
  const cx = await pg.evaluate(() => { const o = document.getElementById('kmodal-ov'); return { vis: o && getComputedStyle(o).display !== 'none', so: o && o.classList.contains('so-acao'), causa: !!document.getElementById('km-causa') }; });
  t(cx.vis && !cx.so && cx.causa, 'a ação da RPM abre a caixa do FCA (com a causa)', cx);
  await pg.evaluate(() => { document.getElementById('km-status').value = 'Em andamento'; return gravaFca(); }); await pg.waitForTimeout(300);
  const uf = await pg.evaluate(() => window.__upd.filter(u => u.tab === 'fca').pop());
  t(uf && uf.id === 'f1' && uf.p.status === 'Em andamento', 'na caixa, o status grava na tabela fca', uf);
  await pg.evaluate(() => fechaFca()); await pg.waitForTimeout(200);
  await pg.evaluate(() => { abrePa('a2'); }); await pg.waitForTimeout(300);
  const cp = await pg.evaluate(() => { const o = document.getElementById('kmodal-ov'), c = document.getElementById('km-causa').closest('.ac-bd>div'); return { vis: getComputedStyle(o).display !== 'none', so: o.classList.contains('so-acao'), causaVis: c ? getComputedStyle(c).display !== 'none' : null, acao: document.getElementById('km-acao').value }; });
  t(cp.vis && cp.so && cp.causaVis === false && /Fechar as OS/.test(cp.acao), 'a ação da RPS abre a mesma caixa, só com a ação (como no Plano de Ação)', cp);
  await pg.evaluate(() => { document.getElementById('km-status').value = 'Em andamento'; return gravaFca(); }); await pg.waitForTimeout(300);
  const up2 = await pg.evaluate(() => window.__upd.filter(u => u.tab === 'plano_acao').pop());
  t(up2 && up2.id === 'a2' && up2.p.status === 'Em andamento' && !('causa' in up2.p), 'na caixa, a ação da RPS grava no plano_acao', up2);
  await pg.evaluate(() => fechaFca()); await pg.waitForTimeout(200);
  // IVs da Disponibilidade, dos eventos do app e da foto de ativos (dia 24/11, MCC T1 + T2)
  const ev = await pg.evaluate(() => ({ p7: valDia('p7', '2026-11-24'), pvv: valDia('pvv', '2026-11-24'), agp: valDia('agp', '2026-11-24'), rei: valDia('rei', '2026-11-24'), tmp: valDia('tmp', '2026-11-24'), dpu: valDia('dpu', '2026-11-24'), dpw: valDia('dpw', '2026-11-24'),
    linhas: (() => { const x = document.createElement('div'); x.innerHTML = DECK.filter(d => d.item === 'gerot').map(d => d.html).join(''); return [...x.querySelectorAll('tr.iv')].map(r => r.querySelector('.nome').textContent); })() }));
  t(ev.p7 === 1 && ev.pvv === 1 && ev.agp === 1 && ev.rei === 1 && ev.tmp === 9 && ev.dpu === 95 && ev.dpw === 80, 'IVs da Disponibilidade: +7 dias 1 · previsão vencida 1 · aguardando peça 1 · reincidência 1 · tempo médio 9 dias · DU 95% · WH 80%', ev);
  t(['Disponibilidade DU', 'Disponibilidade WH', 'Paradas +7 dias', 'Aguardando peça', 'Reincidência 30 dias'].every(n => ev.linhas.includes(n)), 'os IVs aparecem embaixo da Disponibilidade no Gerot', ev.linhas);
  await vaiItem(pg, 'gerot'); await pg.waitForTimeout(500);
  await pg.evaluate(() => abreDrill('p7', '2026-11-24')); await pg.waitForTimeout(400);
  const dp7 = await pg.evaluate(() => ({ tb: [...document.querySelectorAll('#drTb tbody tr')].map(r => r.textContent), th: [...document.querySelectorAll('#drTb th')].map(x => x.textContent) }));
  t(dp7.tb.length === 1 && /MCC9X99/.test(dp7.tb[0]) && /14/.test(dp7.tb[0]) && dp7.th.includes('Dias parada'), 'o detalhe lista o veículo parado há mais de 7 dias', dp7);
  await pg.evaluate(() => fechaDr()); await pg.waitForTimeout(200);

  // editar uma ação no slide
  await pg.evaluate(() => abreAc('a2')); await pg.evaluate(() => { document.getElementById('acSt').value = 'Concluída'; }); await pg.evaluate(() => salvaAc()); await pg.waitForTimeout(300);
  const up = await pg.evaluate(() => window.__upd.slice(-1)[0]);
  t(up && up.tab === 'plano_acao' && up.id === 'a2' && up.p.status === 'Concluída', 'editar a ação no slide grava no plano_acao', up);

  // justificar sem ação (Renan, 28/11/2026)
  await vaiItem(pg, 'gerot');
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; d.querySelector('td[data-k="dp"][data-d="2026-11-24"]').click(); });
  await pg.waitForTimeout(300);
  await pg.evaluate(() => drModo('jus'));
  const jm = await pg.evaluate(() => ({ dono: getComputedStyle(document.getElementById('drDw')).display, bt: document.getElementById('drGo').textContent }));
  t(jm.dono === 'none' && jm.bt === 'Justificar', 'Justificar sem ação esconde dono e prazo', jm);
  await pg.fill('#drA', 'Placa em reforma programada');
  await pg.evaluate(() => drGo()); await pg.waitForTimeout(800);
  const ji = await pg.evaluate(() => window.__ins.slice(-1)[0]);
  t(ji && ji.tab === 'rps_justifica' && ji.r.indicador === 'dp' && ji.r.dia === '2026-11-24' && ji.r.unidade === 'MCC T2' && /reforma/.test(ji.r.obs), 'justificativa grava em rps_justifica (unidade, indicador, dia, observação)', ji);
  const jc = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, c = d.querySelector('td[data-k="dp"][data-d="2026-11-24"]'); return c ? { c: c.className, ti: c.title } : null; });
  t(jc && /\bcj\b/.test(jc.c) && !/\bcr\b/.test(jc.c) && /reforma/.test(jc.ti), 'a célula justificada fica cinza, com a observação na dica', jc);
  const aj = await slideTxt(pg, 'acoes');
  t(/Justificado/.test(aj) && /reforma/.test(aj), 'a justificativa aparece no slide de Ações da semana', aj.slice(0, 300));

  // abrir a semana fechada
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; d.querySelector('th.sw[data-sem="2026-11-15"]').click(); });
  await pg.waitForFunction(() => { const f = document.getElementById('prev'); const d = f.contentDocument; return d && d.querySelector('table.rps-mx').querySelectorAll('tr.h2 th.dia:not(.sem)').length === 14; }, null, { timeout: 8000 }).catch(() => {});
  const n14 = await pg.evaluate(() => document.getElementById('prev').contentDocument.querySelector('table.rps-mx').querySelectorAll('tr.h2 th.dia:not(.sem)').length);
  t(n14 === 14, 'clicar na semana fechada abre os 7 dias dela', n14);
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; d.querySelector('th.sw[data-sem="2026-11-22"]').click(); });
  await pg.waitForFunction(() => { const d = document.getElementById('prev').contentDocument; return d && d.querySelector('table.rps-mx').querySelectorAll('tr.h2 th.dia:not(.sem)').length === 7; }, null, { timeout: 8000 }).catch(() => {});
  const n7 = await pg.evaluate(() => document.getElementById('prev').contentDocument.querySelector('table.rps-mx').querySelectorAll('tr.h2 th.dia:not(.sem)').length);
  t(n7 === 7, 'a semana vigente também fecha', n7);
  // todas as semanas fechadas: Indicadores ~22%, as 5 colunas de número iguais entre si e as colunas de dados (semanas) iguais entre si (Renan, 30/11/2026: "não parece distribuído igual os espaços das colunas com dados")
  const clk = w => pg.evaluate(w => { document.getElementById('prev').contentDocument.querySelector(`th.sw[data-sem="${w}"]`).click(); }, w);
  const ndia = n => pg.waitForFunction(n => { const d = document.getElementById('prev').contentDocument; return d && d.querySelector('table.rps-mx').querySelectorAll('tr.h2 th.dia:not(.sem)').length === n; }, n, { timeout: 8000 }).catch(() => {});
  await clk('2026-11-15'); await ndia(0); await pg.waitForTimeout(200);
  const dist = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, tb = d.querySelector('table.rps-mx'), ws = [...tb.querySelectorAll('tr.h2 th')].map(x => x.getBoundingClientRect().width); return { ind: ws[0] / tb.getBoundingClientRect().width, out: ws.slice(1) }; });
  const dNum = dist.out.slice(0, 4), dDad = dist.out.slice(4);
  t(dDad.length >= 4 && Math.max(...dNum.concat(dDad)) - Math.min(...dNum.concat(dDad)) < 1.5 && dist.ind > 0.18 && dist.ind < 0.34, 'semanas todas fechadas: TODAS as colunas de dado com a mesma largura', dist);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-gerot-fechado.png') });
  // filtros no cabeçalho do slide (Renan, 01/12/2026): a barra de cima some e o período do cabeçalho abre o menu no lugar
  { const cf = await pg.evaluate(async () => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none');
      const chip = s.querySelector('.cab .per .fbt[data-f="un-mes"]'), un = s.querySelector('.cab .un'), top = document.querySelector('.palco-top').getBoundingClientRect();
      if (!chip) return { chip: false };
      chip.click(); await new Promise(r => setTimeout(r, 80));
      const p = document.querySelector('#un-mes .ms-panel'), pr = p.getBoundingClientRect(), fr = document.getElementById('prev').getBoundingClientRect(), sc = fr.width / 1280, cr = chip.getBoundingClientRect();
      const o = { chip: true, un: un && un.classList.contains('fbt'), topo: top.height, aberto: p.classList.contains('open'), ops: p.querySelectorAll('.ms-opt').length,
        perto: Math.abs(pr.top - (fr.top + cr.bottom * sc + 4)) < 6 && pr.left >= 0 && pr.right <= innerWidth + 1 && pr.bottom <= innerHeight + 1, tema: !!document.querySelector('.palco-pe #btTema') };
      return o; });
    t(cf.chip && cf.un && cf.topo < 2 && cf.aberto && cf.ops > 1 && cf.perto && cf.tema, 'filtro no cabeçalho do slide: o período abre o menu de semanas logo abaixo dele, e a barra de cima não ocupa altura', JSON.stringify(cf)); // ok('filtro no cabeçalho do slide: o período abre o menu de semanas logo abaixo dele, e a barra de cima não ocupa altura', cf.chip && cf.un && cf.topo < 2 && cf.aberto && cf.ops > 1 && cf.perto && cf.tema, JSON.stringify(cf));
    if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-filtro-cab.png') });
    await pg.evaluate(() => fechaUn()); }
  const cab1 = await pg.evaluate(() => { const tb = document.getElementById('prev').contentDocument.querySelector('table.rps-mx'); return { h1: !!tb.querySelector('tr.h1'), sem: [...tb.querySelectorAll('tr.h2 th.sw')].map(x => x.textContent.trim()), alt: tb.getBoundingClientRect().height, card: tb.closest('.rps-mxw').getBoundingClientRect().height }; });
  t(!cab1.h1 && cab1.sem.length === 4 && /^S45\s*\+$/.test(cab1.sem[0]) && cab1.alt > cab1.card * 0.8, 'semanas fechadas: a semana com o + no cabeçalho (sem a data) e a tabela ocupando o card', cab1);
  await clk('2026-11-15'); await ndia(7);
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; d.querySelector('th.sw[data-sem="2026-11-22"]').click(); });
  await pg.waitForFunction(() => { const d = document.getElementById('prev').contentDocument; return d && d.querySelector('table.rps-mx').querySelectorAll('tr.h2 th.dia:not(.sem)').length === 14; }, null, { timeout: 8000 }).catch(() => {});
  t(await pg.evaluate(() => document.getElementById('prev').contentDocument.querySelector('table.rps-mx').querySelectorAll('tr.h2 th.dia:not(.sem)').length) === 14, 'e abre de novo');
  const fx = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; const fio = parseFloat(d.documentElement.style.getPropertyValue('--fio')) || 0;
    const l = [...d.querySelectorAll('table.rps-mx tbody tr')].find(tr => (tr.querySelector('td.ind .nome') || tr.querySelector('td.ind') || {}).textContent === 'Calibragem'); const real = l && l.querySelectorAll('td')[2];
    return { fio, realCor: real ? /\bc[gyr]\b/.test(real.className) : null }; });
  t(fx.fio > 1, 'o filete compensa a escala da prévia', fx);
  t(fx.realCor === false, 'Real sem a fonte pintada', fx);
  const lw = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument;
    const ws = [...d.querySelector('table.rps-mx').querySelectorAll('tr.h2 th.dia:not(.sem)')].map(th => Math.round(th.getBoundingClientRect().width * 10) / 10);
    const sc = [...d.querySelectorAll('table.rps-mx tr.score td.v')].filter(td => td.textContent.trim()), cs = d.defaultView.getComputedStyle.bind(d.defaultView);
    return { ws, min: Math.min(...ws), max: Math.max(...ws), scCor: sc.length && sc.every(td => /\bc[gyr]\b/.test(td.className) && cs(td).color !== 'rgb(255, 255, 255)'), thSh: cs(d.querySelector('table.rps-mx tr.h2 th')).boxShadow }; });
  t(lw.max - lw.min < 1, 'dias com a mesma largura', lw.ws);
  t(lw.scCor, 'Score com a fonte na cor da faixa', lw);
  t(lw.thSh && lw.thSh !== 'none', 'cabeçalho cobre a fresta entre as células', lw);

  // todas as semanas abertas: os dias têm largura, nenhum texto passa da célula e a coluna Indicadores não toma a tela (Renan, 30/11/2026: "olha o espaço que tem pro lado dos indicadores")
  await pg.evaluate(() => { ABERTAS = new Set(['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29']); VIG_FECHADA = false; monta(); }); await pg.waitForTimeout(400);
  await vaiItem(pg, 'gerot'); await pg.waitForTimeout(250);
  const abt = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; const tb = d.querySelector('table.rps-mx'); if (!tb) return null;
    const tw = tb.getBoundingClientRect().width, ind = tb.querySelector('tbody tr.iv td.ind').getBoundingClientRect().width;
    const vaza = [...tb.querySelectorAll('td,th')].filter(c => c.scrollWidth > c.clientWidth + 1).length, dias = tb.querySelectorAll('tr.h2 th.dia').length;
    const mi = tb.closest('.miolo'); return { abr: tb.classList.contains('abr'), dias, indPct: Math.round(ind / tw * 100), vaza, sw: mi.scrollWidth, cw: mi.clientWidth }; });
  t(abt && abt.abr && abt.dias >= 30, 'semanas abertas: grade em px', abt);
  t(abt && abt.indPct <= 18, 'Indicadores sem a sobra da tela', abt);
  t(abt && abt.vaza === 0 && abt.sw <= abt.cw + 2, 'nenhum texto passa da célula nem do slide', abt);
  // células reconstruídas (gav-retro): pontilhado discreto + dica; a foto de verdade fica sem marca (Renan, 30/11/2026: preenchimento retroativo)
  const rt = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; const tb = d.querySelector('table.rps-mx');
    const ths = [...tb.querySelectorAll('tr.h2 th')], dn = th => th.classList.contains('dia') && !th.classList.contains('sem') ? +th.textContent.replace(/\D/g, '') : 0, c03 = ths.findIndex(th => dn(th) === 3), c20 = ths.findIndex(th => dn(th) === 20);
    const row = n => [...tb.ownerDocument.querySelectorAll('table.rps-mx tbody tr')].find(tr => (tr.querySelector('td.ind .nome') || tr.querySelector('td.ind') || {}).textContent === n);
    const dp03 = row('Disponibilidade').children[c03], pv03 = row('Preventivas').children[c03], dp20 = row('Disponibilidade').children[c20], sc03 = tb.ownerDocument.querySelector('table.rps-mx tr.score').children[c03];
    const cs = d.defaultView.getComputedStyle(dp03);
    return { c03, c20, dpRt: dp03.classList.contains('rt'), dpTit: dp03.title, pvTit: pv03.title, dp20Rt: dp20.classList.contains('rt'), scRt: sc03.classList.contains('rt'), deco: cs.textDecorationLine + ' ' + cs.textDecorationStyle, leg: d.querySelector('.rps-leg span.li').textContent }; });
  t(rt && rt.c03 > 4 && rt.dpRt && /reconstru/.test(rt.dpTit) && /dotted/.test(rt.deco), 'dia reconstruído: pontilhado e dica', rt);
  t(rt && /mensal do Frota de Elite/.test(rt.pvTit), 'indicador mensal diz de onde veio', rt);
  t(rt && rt.scRt && !rt.dp20Rt, 'Score do dia reconstruído marcado; a foto de verdade sem marca', rt);
  t(rt && /pontilhado = reconstru/.test(rt.leg), 'legenda explica o pontilhado', rt);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-gerot-abertas.png') });
  await pg.evaluate(() => { ABERTAS = new Set(); monta(); }); await pg.waitForTimeout(200);
  // trocar de semana
  await pg.evaluate(() => { VIG = '2026-11-15'; ABERTAS = new Set(); filtros(); monta(); }); await pg.waitForTimeout(300);
  const fw2 = await slideTxt(pg, 'follow');
  t(/Nenhuma ação de RPS anterior a esta semana/.test(fw2), 'semana 15/11: não há RPS anterior com ação');
  t(!errs.length, 'sem erro de JavaScript', errs);
  await ctx.close();
}

console.log('3 · TOR e chamada, calendário de manutenção e DTO, indicadores personalizados e valor à mão (15/12/2026)');
{
  const { ctx, pg, errs } = await abre();
  const pronto = () => pg.waitForFunction(() => { const f = document.getElementById('prev'); return f && f.contentWindow && f.contentWindow.__deckPronto; }, null, { timeout: 20000 }).then(() => pg.waitForTimeout(350));
  const ups = () => pg.evaluate(() => window.__ins.filter(x => x.tab === 'rps_dado').map(x => x.r));
  const clicaNoSlide = (sel, n = 0) => pg.evaluate(([s, i]) => { const d = document.getElementById('prev').contentDocument, sl = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'), e = sl.querySelectorAll(s)[i]; if (!e) return false; e.click(); return true; }, [sel, n]);
  // TOR
  const tor = await pg.evaluate(() => { const ss = DECK.filter(d => d.item === 'tor').map(d => { const x = document.createElement('div'); x.innerHTML = d.html; return x.textContent.replace(/\s+/g, ' '); }); return ss; });
  t(tor.length === 2 && /TOR · Termos de Referência/.test(tor[0]) && /Objetivo/.test(tor[0]) && /Regras básicas/.test(tor[0]) && /Entradas \(input\)/.test(tor[0]) && /Saídas \(output\)/.test(tor[0]) && /60 minutos/.test(tor[0]) && !/\b11\s*KPIs/.test(tor[0]), 'TOR: slide com reunião, objetivo, dono, participantes, regras, entradas e saídas (60 minutos, sem numeração)', tor[0] && tor[0].slice(0, 120));
  t(/KPIs/.test(tor[0]) && /Disponibilidade/.test(tor[0]) && /Quebras Grandes/.test(tor[0]), 'TOR: os KPIs são os indicadores do Gerot');
  t(/Agenda e chamada/.test(tor[1]) && /Minuto de segurança/.test(tor[1]) && /Chamada dos participantes/.test(tor[1]) && /Plano de manutenção da semana/.test(tor[1]), 'Agenda e chamada: a agenda da reunião com quem conduz', tor[1] && tor[1].slice(0, 160));
  t(/Gestor de Frota · ERICK SILVA|Gestor de Frota/.test(tor[0]), 'TOR: o dono é o gestor de frota da unidade');
  // editar a TOR: participantes com nome
  await pg.evaluate(() => { abreTor(); poeLin('toPaL', [['ERICK SILVA', 'Gestor de Frota'], ['FULANO', 'GOD']]); addLin('toPaL'); document.querySelector('#toPaL .to-r:last-child .b').value = 'Time de Frota'; document.getElementById('toL').value = 'Sala da Frota'; return salvaTor(); }); await pronto();
  let u = await ups();
  t(u.some(r => r.sigla === 'MCC' && r.chave === 'tor' && r.dados.local === 'Sala da Frota' && r.dados.part.length === 3 && r.dados.part[1].n === 'FULANO' && r.dados.part[2].p === 'Time de Frota'), 'editar a TOR grava em rps_dado (sigla MCC, chave tor), participantes como Nome | Papel', u.map(r => r.chave));
  // chamada: clique marca presente → ausente
  await pg.evaluate(() => { POS = DECK.map(d => d.item).lastIndexOf('tor'); mostra(); }); await pg.waitForTimeout(250);
  t(await clicaNoSlide('tr[data-ch]', 1), 'a linha do participante é clicável'); await pronto();
  await pg.evaluate(() => { POS = DECK.map(d => d.item).lastIndexOf('tor'); mostra(); }); await pg.waitForTimeout(200);
  await clicaNoSlide('tr[data-ch]', 0); await pronto(); await pg.evaluate(() => { POS = DECK.map(d => d.item).lastIndexOf('tor'); mostra(); }); await pg.waitForTimeout(200);
  await clicaNoSlide('tr[data-ch]', 0); await pronto();
  u = await ups(); const ch = u.filter(r => r.chave === 'chamada|2026-11-22').pop();
  t(ch && ch.dados.p.FULANO === 'P' && ch.dados.p['ERICK SILVA'] === 'A', 'chamada da semana gravada (chamada|2026-11-22): 1 clique = presente, 2 = ausente', ch && ch.dados.p);
  const chTxt = await pg.evaluate(() => { const x = document.createElement('div'); x.innerHTML = DECK.filter(d => d.item === 'tor')[1].html; return x.textContent.replace(/\s+/g, ' '); });
  t(/Presentes\s*1/.test(chTxt) && /Ausentes\s*1/.test(chTxt) && /Presença\s*50%/.test(chTxt), 'cards da chamada: presentes, ausentes e % de presença', chTxt.slice(-260));
  // indicadores personalizados
  await pg.evaluate(() => { abrePers(); document.querySelector('#piL input.pi-on[value="docs"]').checked = false; maisPiX(); const x = document.querySelector('#piX .pi-x'); x.querySelector('.pi-n').value = 'Tempo de box (horas)'; x.querySelector('.pi-m').value = '8'; x.querySelector('.pi-u').value = 'num'; x.querySelector('.pi-s').value = '1'; return salvaPers(); }); await pronto();
  u = await ups(); const cfg = u.filter(r => r.chave === 'ind').pop();
  t(cfg && cfg.dados.off.join() === 'docs' && cfg.dados.extras.length === 1 && cfg.dados.extras[0].t === 'Tempo de box (horas)' && cfg.dados.extras[0].menor === true && cfg.dados.extras[0].un === 'num', 'personalizar: esconde Documentos vencidos e cria o indicador da unidade (rps_dado, chave ind)', cfg && cfg.dados);
  if (process.env.SHOT_DIR) { await pg.evaluate(() => abrePers()); await pg.waitForTimeout(300); await pg.screenshot({ path: process.env.SHOT_DIR + '/rps-personalizar.png' }); await pg.evaluate(() => fechaPers()); }
  { const pz = await pg.evaluate(() => { abrePers(); const c = document.querySelector('#piF .cx'), r = c.getBoundingClientRect(), w = document.querySelector('#piF .pi-w'); const o = { cabe: r.bottom <= innerHeight + 1 && r.top >= -1, rola: w.scrollHeight > w.clientHeight, lin: document.querySelectorAll('#piL tr.ic,#piL tr.iv').length }; fechaPers(); return o; });
    t(pz.cabe && pz.lin > 40, 'personalizar: uma tabela só, que cabe na tela e rola por dentro', pz); }
  const linhas = await pg.evaluate(() => { const x = document.createElement('div'); x.innerHTML = DECK.filter(d => d.item === 'gerot').map(d => d.html).join(''); return [...x.querySelectorAll('table.rps-mx tbody td.ind')].map(e => (e.querySelector('.nome') || e).textContent); });
  t(!linhas.includes('Documentos vencidos') && linhas.includes('Tempo de box (horas)') && linhas[linhas.length - 1] === 'Score', 'Gerot sem a linha escondida e com o indicador da unidade', linhas);
  // Gerot num slide só, na ordem do book, SEM linha de título: cada linha com o número do item e a classificação IC ou IV (Renan, 16/12/2026)
  const lerG = () => pg.evaluate(() => DECK.filter(d => d.item === 'gerot').map(g => { const x = document.createElement('div'); x.innerHTML = g.html; return { tit: [...x.querySelectorAll('table.rps-mx tbody tr')].filter(tr => tr.children.length < 5).length, ls: [...x.querySelectorAll('table.rps-mx tbody tr:not(.h1):not(.h2)')].map(tr => ({ n: (tr.querySelector('td.ind i.nm') || {}).textContent || '', tp: (tr.querySelector('td.ind i.tp') || {}).textContent || '', cl: tr.className, pm: (tr.querySelector('td.ind i.pm') || {}).textContent || '', t: (tr.querySelector('.nome') || tr.querySelector('td') || tr).textContent, sc: tr.classList.contains('score') })) }; }));
  const ord = await lerG();
  t(ord.length >= 1 && ord.every(o => o.tit === 0) && ord.every(o => o.ls.length <= 46), 'Gerot sem linha de título por item do book; com todos os IVs abertos divide em páginas que cabem', ord.map(o => [o.tit, o.ls.length]));
  const L = ord.flatMap(o => o.ls), nums = L.filter(l => l.n).map(l => l.n), ordOk = nums.every((n, i) => !i || nums[i - 1].localeCompare(n, 'pt', { numeric: true }) <= 0);
  t(ordOk && nums[0] === '1.1' && nums.includes('2.1') && nums.includes('3.4'), 'os indicadores seguem a ordem do book, cada um com o número do item ao lado', nums.join(' '));
  t(L.filter(l => !l.sc).every(l => (l.tp === 'IC' && /\bic\b/.test(l.cl)) || (l.tp === 'IV' && /\biv\b/.test(l.cl))), 'toda linha vem classificada como IC ou IV', L.filter(l => !l.sc && !l.tp));
  t(L.filter(l => l.n === '1.4').map(l => l.tp + ' ' + l.t).join(' ; ') === 'IC Checklist Frota 031120 ; IV Checklist de saída ; IV Saída com OS crítica ; IV Checklist de retorno ; IV Anomalias no checklist ; IV Tempo do checklist (min) ; IV Placas sem checklist ; IC Checklist Armazém ; IV Checklist WH < tempo mín. ; IC Checklist Empurrada', '1.4: os três checklists são ICs e a saída com OS crítica é IV do Checklist Frota, embaixo dele', L.filter(l => l.n === '1.4'));
  t(L.filter(l => l.n === '2.4').map(l => l.tp + ' ' + l.t).join(' ; ') === 'IC SLA de atendimento ; IV OS no prazo ; IV MTTR (horas) ; IV MTBF (horas) ; IV Quebras Grandes', '2.4: SLA é o IC; OS no prazo, MTTR, MTBF e Quebras Grandes são os IVs (quebra é corretiva)', L.filter(l => l.n === '2.4'));
  t(L.filter(l => l.n === '3.4').map(l => l.tp + ' ' + l.t).join(' ; ') === 'IC Aferições ; IV Milimetragem ; IV Calibragem ; IV Alinhamento' && L.filter(l => l.n === '2.1').map(l => l.tp + ' ' + l.t).join(' ; ') === 'IC Disponibilidade ; IV Indisp. Ginfo ; IV Disponibilidade DU ; IV Disponibilidade WH ; IV Paradas +7 dias ; IV Previsão vencida ; IV Aguardando peça ; IV Reincidência 30 dias ; IV Dias parado (média)', '3.4 e 2.1: IC com os IVs embaixo', L.filter(l => l.n === '3.4' || l.n === '2.1'));
  t(L[L.length - 1].sc && L[L.length - 2].t === 'Tempo de box (horas)' && L[L.length - 2].n === '' && L[L.length - 2].tp === 'IC', 'indicador da unidade sem item do book vai no fim, como IC, antes do Score', L.slice(-3));
  t(L.some(l => l.t === 'Aderência ao FCA' && l.n === '3.1' && l.tp === 'IC'), 'Aderência ao FCA no 3.1 Reuniões Semanais, como IC', L.filter(l => /FCA/.test(l.t)));
  // recolhido (o padrão): só os ICs à vista, com o "+N" dos IVs; clicar no IC abre os IVs dele; o link abre e recolhe todos
  await pg.evaluate(() => { IV_AB.clear(); monta(); }); await pronto();
  const rc = (await lerG()).flatMap(g => g.ls);
  t(rc.filter(l => l.tp === 'IV').length === 0 && rc.find(l => l.t === 'Aferições').pm === '+' && rc.find(l => l.t === 'SLA de atendimento').pm === '+' && rc.find(l => l.t === 'Preventivas').pm === '+', 'recolhido: só os ICs, com o +N dos IVs escondidos', rc.map(l => l.tp + ' ' + l.t + l.pm));
  await vaiItem(pg, 'gerot'); await pg.waitForTimeout(250);
  const alt = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.querySelector('table.rps-mx tr.score')), h = s && s.querySelector('table.rps-mx tbody tr.ic'), sc = s && s.querySelector('table.rps-mx tr.score'); return h && sc ? { h: Math.round(h.getBoundingClientRect().height), sc: Math.round(sc.getBoundingClientRect().height) } : null; });
  t(alt && Math.abs(alt.sc - alt.h) <= 3, 'a linha Score tem a altura de uma linha de indicador', alt);
  if (process.env.SHOT_DIR) await pg.screenshot({ path: process.env.SHOT_DIR + '/rps-gerot-recolhido.png' });
  if (process.env.FONTE) console.log('FONTE', JSON.stringify(await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'); const td = s.querySelector('table.rps-mx tbody tr.ic td.n'), nm = s.querySelector('table.rps-mx tbody tr.ic td.ind .nome'), th = s.querySelector('table.rps-mx tr.h2 th'); const f = e => e ? getComputedStyle(e).fontSize : null; return { k: getComputedStyle(s).getPropertyValue('--k'), numero: f(td), nome: f(nm), cab: f(th), slideW: s.getBoundingClientRect().width, slideOffW: s.offsetWidth }; })));
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-gerot-recolhido.png') });
  // Apresentar editável: a própria prévia ocupa a tela e o clique no dia abre o detalhe
  await pg.evaluate(() => apresentar()); await pg.waitForTimeout(400);
  const ap = await pg.evaluate(() => { const r = document.getElementById('tela').getBoundingClientRect(), q = document.getElementById('telaQ').getBoundingClientRect(); return { apr: document.body.classList.contains('apr'), w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, qw: q.width }; });
  t(ap.apr && Math.abs(ap.w - ap.vw) < 2 && Math.abs(ap.h - ap.vh) < 2 && ap.qw > ap.vw * 0.8, 'Apresentar: a prévia ocupa a tela inteira', ap);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-apresentar.png') });
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; d.querySelector('table.rps-mx td[data-k][data-d]').click(); }); await pg.waitForTimeout(300);
  t(await pg.evaluate(() => document.getElementById('drF').classList.contains('on')), 'Apresentar: clicar no dia abre o detalhe (dá para editar)');
  await pg.evaluate(() => { fechaDr(); sairApr(); }); await pg.waitForTimeout(200);
  t(await pg.evaluate(() => !document.body.classList.contains('apr')), 'Apresentar: sair volta à tela normal');
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; d.querySelector('table.rps-mx td.ind[data-ivs="af"] .nome').click(); }); await pronto();
  const ab1 = (await lerG()).flatMap(g => g.ls), pos1 = await pg.evaluate(() => DECK[POS].item);
  t(ab1.filter(l => l.tp === 'IV' && l.n === '3.4').length === 3 && ab1.find(l => l.t === 'Aferições').pm === '−' && ab1.filter(l => l.tp === 'IV' && l.n === '2.4').length === 0 && pos1 === 'gerot', 'clicar no IC abre só os IVs dele e a prévia fica no Gerot', ab1.filter(l => l.tp === 'IV').map(l => l.t));
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'); s.querySelector('[data-ivall]').click(); }); await pronto();
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'); s.querySelector('[data-ivall]').click(); }); await pronto();
  const ab2 = (await lerG()).flatMap(g => g.ls), lk = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'); return s.querySelector('[data-ivall]').textContent; });
  t(ab2.filter(l => l.tp === 'IV').length >= 10 && lk === 'Recolher os IVs', 'o link abre todos os IVs (e vira Recolher os IVs)', [ab2.filter(l => l.tp === 'IV').length, lk]);
  // indicador da unidade num item do book, marcado como crítico
  await pg.evaluate(() => { abrePers(); maisPiX(); const xs = document.querySelectorAll('#piX .pi-x'), x = xs[xs.length - 1]; x.querySelector('.pi-n').value = 'Checklist < 2min'; x.querySelector('.pi-p').value = 'chf'; x.querySelector('.pi-m').value = '5'; x.querySelector('.pi-s').value = '1'; x.querySelector('.pi-xc').checked = true; return salvaPers(); }); await pronto();
  u = await ups(); const cfg2 = u.filter(r => r.chave === 'ind').pop();
  t(cfg2 && cfg2.dados.crit.length === 1 && cfg2.dados.extras.some(e => e.t === 'Checklist < 2min' && e.pai === 'chf'), 'personalizar grava o indicador da unidade como IV do IC escolhido (Checklist Frota) e o IV crítico', cfg2 && cfg2.dados);
  /* o Gerot tem mais de um slide: vai ao que tem o bloco 1.4 (com os IVs da Conformidade, de 21/12/2026, ele passou ao Gerot 2) */
  await pg.evaluate(() => { for (const i of DECK.map((d, i) => d.item === 'gerot' ? i : -1).filter(i => i >= 0)) { POS = i; mostra();
    const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none');
    if (s && [...s.querySelectorAll('.nome')].some(n => n.textContent === 'Checklist < 2min')) break; } });
  await pg.waitForTimeout(250);
  const g2 = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'), tb = s.querySelector('table.rps-mx'), trs = [...tb.querySelectorAll('tbody tr')];
    const k = parseFloat(getComputedStyle(s).getPropertyValue('--k')) || 1, i = trs.findIndex(tr => (tr.querySelector('.nome') || {}).textContent === 'Checklist < 2min'), tr = trs[i];
    return { n: tr && tr.querySelector('i.nm').textContent, tp: tr && tr.querySelector('i.tp').textContent, antT: i > 0 ? trs[i - 1].querySelector('.nome').textContent : '', crit: !!(tr && tr.classList.contains('crit') && tr.querySelector('.ivc')), ant: i > 0 ? trs[i - 1].querySelector('i.nm').textContent : '', k, alt: Math.max(...trs.filter(x => !/\bh[12]\b/.test(x.className)).map(x => x.offsetHeight)), n1: trs.length, item: DECK[POS].item }; });
  t(g2.n === '1.4' && g2.tp === 'IV' && g2.crit && g2.ant === '1.4' && g2.antT === 'Placas sem checklist', 'o IV da unidade entra embaixo do IC Checklist Frota (depois do IV do portal), com o número 1.4 e a marca de crítico', g2);
  t(g2.alt <= 27 * g2.k + 2, 'a linha do Gerot não estica: no máximo 27 px × a escala do slide', g2);
  const mar = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, m = [...d.querySelectorAll('.cont .miolo:has(.rps-mxw)')].find(x => x.getBoundingClientRect().width > 0), r = m.getBoundingClientRect(), c = m.closest('.slide,.cont').getBoundingClientRect(), k = c.width / 1280; return [Math.round((r.left - c.left) / k), Math.round((r.top - c.top) / k)]; });
  t(mar[0] <= 26 && mar[1] <= 82, 'margens menores no Gerot: a tabela começa perto das bordas e do cabeçalho', mar);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-gerot-iv.png') });
  // todo slide aparece na lateral: o bloco com mais de um slide tem uma linha por slide, e clicar vai direto
  const lat = await pg.evaluate(() => ({ n: document.querySelectorAll('#seq .sq').length, deck: DECK.length, subs: [...document.querySelectorAll('#seq .sq.sub .sq-t b')].map(b => b.textContent), tor: [...document.querySelectorAll('#seq .sq[data-id="tor"] .sq-t b')].map(b => b.textContent) }));
  t(lat.n === lat.deck && lat.tor.join(' ; ') === 'TOR · Termos de Referência ; Agenda e chamada' && lat.subs.some(x => /Follow-up · RPM|ações da RPM/.test(x)), 'a lateral lista TODOS os slides (uma linha por slide: TOR, Agenda e chamada, os dois follow-ups)', lat);
  await pg.evaluate(() => { document.querySelector('#seq .sq.sub[data-id="tor"]').click(); }); await pg.waitForTimeout(200);
  const lat2 = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'); return { pos: POS, i0: DECK.findIndex(x => x.item === 'tor'), tit: (s.querySelector('.cab') || s).textContent.slice(0, 60), on: (document.querySelector('#seq .sq.on .sq-t b') || {}).textContent }; });
  t(lat2.pos === lat2.i0 + 1 && /Agenda e chamada/.test(lat2.tit) && lat2.on === 'Agenda e chamada', 'clicar na linha "Agenda e chamada" abre esse slide e marca a linha', lat2);
  // cards no padrão do layout novo: translúcido com filete, sem branco; status em texto com farol (sem pílula colorida)
  const kp = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'), c = s.querySelector('.rps-kp>div'), cs = getComputedStyle(c), st = s.querySelector('table.tor-ch .rps-st:not(.vz)'), ag = [...s.querySelectorAll('table.tor-ag tbody tr')];
    return { bg: cs.backgroundColor, raio: cs.borderRadius, sombra: cs.boxShadow, borda: cs.borderTopWidth, corNum: [...s.querySelectorAll('.rps-kp b')].map(b => getComputedStyle(b).color), stBg: st ? getComputedStyle(st).backgroundColor : null, stFar: !!(st && st.querySelector('i')), altAg: Math.max(...ag.map(r => r.offsetHeight)), minAg: Math.min(...ag.map(r => r.offsetHeight)), th: getComputedStyle(s.querySelector('table.tor-ag th')).backgroundColor }; });
  t(/rgba\(.*, 0\.0\d+\)/.test(kp.bg) && kp.raio === '0px' && kp.sombra === 'none' && new Set(kp.corNum).size === 1, 'cards da chamada no padrão: translúcidos, quadrados, sem sombra, número na cor do texto', kp);
  t(kp.stBg === 'rgba(0, 0, 0, 0)' && kp.stFar, 'status da chamada em texto com farol, sem pílula colorida', kp);
  t(kp.altAg === kp.minAg && (kp.th === 'rgb(42, 42, 42)' || kp.th === 'rgb(28, 33, 40)'), 'agenda sem quebra de linha (todas as linhas da mesma altura) e cabeçalho no padrão de tabela', kp);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-chamada.png') });
  await vaiItem(pg, 'gerot'); await pg.waitForTimeout(250);
  // clicar no número do item abre os requisitos do processo (DPO no T2, VPO no T1), com o guia do VPO como "como evidenciar"
  await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; d.querySelector('table.rps-mx i.nm[data-book="1.4"]').click(); }); await pg.waitForTimeout(400);
  const bk = await pg.evaluate(() => ({ on: document.getElementById('abF').classList.contains('on'), t: document.getElementById('abT').textContent, s: document.getElementById('abS').textContent, b: document.getElementById('abB').textContent, n: document.querySelectorAll('#abB table tbody tr').length }));
  t(bk.on && /1\.4 · Checklist de Frota/.test(bk.t) && /DPO/.test(bk.s) && bk.n === 2 && /Requisito de checklist do DPO/.test(bk.b) && /Tela de aderência do Ginfo/.test(bk.b) && /Indicadores deste item/.test(bk.b), 'o book do IC abre na caixa: requisitos do DPO, nível e como evidenciar', bk);
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-gerot-book.png') });
  await pg.evaluate(() => { document.getElementById('abF').classList.remove('on'); });
  const kpis = await pg.evaluate(() => { const x = document.createElement('div'); x.innerHTML = DECK.find(d => d.item === 'tor').html; return x.textContent; });
  t(!/Tempo de box \(horas\)/.test(kpis) && !/Documentos vencidos/.test(kpis) && !/Docs a vencer em 7 dias/.test(kpis) && /Blitz de Segurança/.test(kpis), 'os KPIs da TOR são só os IVs e acompanham os indicadores personalizados (IC escondido leva os IVs dele)');
  // valor à mão: célula sem leitura (Stress Test Empilhadeiras não tem leitura na fixture)
  await vaiItem(pg, 'gerot'); await pg.waitForTimeout(250);
  const vz = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; const c = d.querySelector('table.rps-mx td[data-mk="se"][data-d="2026-11-23"]'); if (!c) return null; c.click(); return { cls: c.className, aberto: document.getElementById('mnF').classList.contains('on'), tit: document.getElementById('mnT').textContent }; });
  t(vz && /vz/.test(vz.cls) && vz.aberto && /Stress Test Empilhadeiras/.test(vz.tit), 'célula sem leitura abre o lançamento do valor à mão', vz);
  await pg.evaluate(() => { document.getElementById('mnV').value = '97,5'; document.getElementById('mnO').value = 'tela do Ginfo'; salvaMan(); }); await pronto();
  u = await ups(); const mn = u.filter(r => r.chave === 'manual|2026-11').pop();
  t(mn && mn.dados.se['2026-11-23'].v === 97.5 && mn.dados.se['2026-11-23'].obs === 'tela do Ginfo' && mn.dados.se['2026-11-23'].por === 'Renan', 'valor à mão gravado (manual|2026-11) com a origem e quem lançou', mn && mn.dados);
  const cm = await pg.evaluate(() => { const x = document.createElement('div'); x.innerHTML = DECK.filter(d => d.item === 'gerot').map(d => d.html).join(''); const c = x.querySelector('td[data-mk="se"][data-d="2026-11-23"]'), lido = x.querySelector('td[data-k="dp"][data-d="2026-11-23"]'), w = [...x.querySelectorAll('td.sem.atual')].map(e => e.textContent); return { txt: c && c.textContent, tit: c && c.getAttribute('title'), lido: lido && lido.textContent, sem: w, vdia: valDia('se', '2026-11-23'), vl: valDiaL('se', '2026-11-23'), dpL: valDiaL('dp', '2026-11-23') === valDia('dp', '2026-11-23') }; });
  t(cm.txt === '98%*' && /Lançado à mão por Renan: tela do Ginfo/.test(cm.tit) && cm.vdia === 97.5 && cm.vl == null, 'a célula mostra o valor com * e a dica diz quem lançou e de onde veio', cm);
  t(cm.lido && !/\*/.test(cm.lido) && cm.dpL, 'célula lida continua abrindo o detalhe, sem *; o valor à mão não passa por cima da leitura', cm.lido);
  // indicador da unidade: valor da semana
  await pg.evaluate(() => { const k = cfgInd().extras[0].k; abreMan(k, null, VIG); document.getElementById('mnV').value = '6,5'; salvaMan(); }); await pronto();
  const ex = await pg.evaluate(() => { const k = cfgInd().extras[0].k; return { sem: valSem(k, VIG), mes: valMes(k, mesDe(VIG)), fmt: fmtV(k, valSem(k, VIG)), cl: clDe(k, valSem(k, VIG)), cl9: clDe(k, 9) }; });
  t(ex.sem === 6.5 && ex.mes === 6.5 && ex.fmt === '6,5' && ex.cl === 'g' && ex.cl9 === 'r', 'indicador da unidade: valor da semana lançado à mão, menor é melhor (6,5 verde, 9 vermelho contra a meta 8)', ex);
  // calendário de manutenção e DTO: clicar no dia abre a caixa do dia
  await vaiItem(pg, 'plano'); await pg.waitForTimeout(250);
  const cal0 = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'); return { dias: s.querySelectorAll('.cal .cc[data-dia]').length, sem: [...s.querySelectorAll('.cal .sw b')].map(e => e.textContent), cab: [...s.querySelectorAll('.cal .h')].map(e => e.textContent).join(' '), p: s.querySelector('.cal .cc').dataset.dia }; });
  t(cal0.dias === 35 && cal0.sem.join() === 'S48,S49,S50,S51,S52' && /Semana dom seg ter qua qui sex sáb/.test(cal0.cab) && cal0.p === '2026-11-22', 'calendário: cinco semanas a partir da semana da RPS, de domingo a sábado', cal0);
  t(await clicaNoSlide('.cal .cc[data-dia="2026-11-24"]'), 'o dia é clicável');
  const cx = await pg.evaluate(() => ({ on: document.getElementById('diF').classList.contains('on'), t: document.getElementById('diT').textContent, l: document.getElementById('diL').textContent }));
  t(cx.on && /ter 24\/11\/2026/.test(cx.t) && /Nada marcado/.test(cx.l), 'clicar no dia abre a caixa do dia, com + Manutenção e + DTO', cx);
  await pg.evaluate(() => { document.querySelector('#diF .bt.pri').click(); });
  const pre = await pg.evaluate(() => ({ on: document.getElementById('pmF').classList.contains('on'), dia: document.getElementById('pmDia').value, fechou: !document.getElementById('diF').classList.contains('on') }));
  t(pre.on && pre.dia === '2026-11-24' && pre.fechou, '+ Manutenção abre a caixa já com o dia clicado', pre);
  await pg.evaluate(() => { document.getElementById('pmPl').value = 'mcc1a11'; document.getElementById('pmSv').value = 'Revisão de 60 mil km'; document.getElementById('pmSt').value = 'Concluída'; return salvaPm(); }); await pronto();
  await pg.evaluate(() => sugerePm()); await pronto();
  u = await ups(); const pl = u.filter(r => r.chave === 'plano|2026-11-22').pop();
  t(pl && pl.dados.length === 2 && pl.dados[0].placa === 'MCC1A11' && pl.dados[0].tipo === 'Preventiva' && pl.dados[0].dia === '2026-11-24' && pl.dados[1].placa === 'ABC1D23' && pl.dados[1].tipo === 'Corretiva' && pl.dados[1].dia === '', 'manutenção gravada na semana do dia (plano|2026-11-22); a placa parada puxada do Gestão à Vista entra como corretiva, sem dia', pl && pl.dados.map(r => [r.placa, r.tipo, r.dia, r.status]));
  await pg.evaluate(() => sugerePm()); await pg.waitForTimeout(200);
  t((await ups()).filter(r => r.chave === 'plano|2026-11-22').pop().dados.length === 2, 'puxar de novo não duplica a placa');
  // DTO: o check do padrão do indicador ofensor, no dia clicado
  await pg.evaluate(() => { abreDia('2026-11-26'); document.querySelector('#diF .cx-pe .bt:nth-child(2)').click(); });
  const dpre = await pg.evaluate(() => ({ on: document.getElementById('dtF').classList.contains('on'), data: document.getElementById('dtDa').value, ops: [...document.getElementById('dtIn').options].map(o => o.text) }));
  t(dpre.on && dpre.data === '2026-11-26' && dpre.ops.includes('Checklist Frota 031120') && dpre.ops.includes('Outro') && !dpre.ops.includes('Documentos vencidos'), '+ DTO abre com o dia e a lista dos indicadores do Gerot da unidade', dpre);
  await pg.evaluate(() => { document.getElementById('dtIn').value = 'Checklist Frota 031120'; document.getElementById('dtTe').value = 'Checklist de saída no pátio'; document.getElementById('dtHo').value = '14:00'; document.getElementById('dtSt').value = 'Realizado'; return salvaDto(); }); await pronto();
  u = await ups(); const dto = u.filter(r => r.chave === 'dto').pop();
  t(dto && dto.dados.length === 1 && dto.dados[0].ind === 'Checklist Frota 031120' && dto.dados[0].tema === 'Checklist de saída no pátio' && dto.dados[0].data === '2026-11-26' && dto.dados[0].status === 'Realizado', 'DTO gravado na lista da unidade (chave dto), com o indicador ofensor', dto && dto.dados);
  await vaiItem(pg, 'plano'); await pg.waitForTimeout(250);
  const cal = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'), c = q => (s.querySelector(`.cal .cc[data-dia="${q}"]`) || {}).textContent || ''; return { t24: c('2026-11-24'), t26: c('2026-11-26'), ok24: !!s.querySelector('.cal .cc[data-dia="2026-11-24"] .cal-e.ok'), lado: s.querySelector('.cal-l').innerText.replace(/\s+/g, ' '), tit: s.querySelector('h2,.tit,.cab').textContent }; });
  t(/MCC1A11/.test(cal.t24) && /Revisão/.test(cal.t24) && cal.ok24 && /DTO/.test(cal.t26) && /Checklist/.test(cal.t26) && /14:00/.test(cal.t26), 'o calendário mostra a manutenção e o DTO no dia, resumidos (o concluído fica apagado)', [cal.t24, cal.t26]);
  t(/Preventivas 1/.test(cal.lado) && /Corretivas 0/.test(cal.lado) && /DTO 1/.test(cal.lado) && /2 de 2/.test(cal.lado) && /feitos na S48/.test(cal.lado) && /Sem dia definido/i.test(cal.lado) && /ABC1D23/.test(cal.lado), 'ao lado: a legenda com as contagens, os feitos da semana e o que ainda está sem dia', cal.lado);
  // encaixar a placa sem dia em outra semana: sai da semana antiga e entra na nova
  await pg.evaluate(() => { const r = planoTodos().find(x => x.placa === 'ABC1D23'); abrePm(r.id); document.getElementById('pmDia').value = '2026-12-01'; return salvaPm(); }); await pronto();
  u = await ups(); const a1 = u.filter(r => r.chave === 'plano|2026-11-22').pop(), a2 = u.filter(r => r.chave === 'plano|2026-11-29').pop();
  t(a1 && a1.dados.length === 1 && a1.dados[0].placa === 'MCC1A11' && a2 && a2.dados.length === 1 && a2.dados[0].placa === 'ABC1D23' && a2.dados[0].dia === '2026-12-01', 'dar dia a uma manutenção leva a linha para a semana do dia (plano|2026-11-29)', [a1 && a1.dados.length, a2 && a2.dados]);
  t(await clicaNoSlide('.cal .cc[data-dia="2026-12-01"] .cal-e[data-pm]') && await pg.evaluate(() => { const r = document.getElementById('pmF').classList.contains('on') && document.getElementById('pmPl').value === 'ABC1D23'; fechaPm(); return r; }), 'clicar no item do calendário abre o item');
  // arrastar o item para outro dia (Renan, 21/12/2026: "Deve dar pra arrastar pro calendário"): a manutenção muda de dia e de semana, o DTO troca a data
  const arrasta = (sel, dia) => pg.evaluate(([s, dd]) => { const d = document.getElementById('prev').contentDocument, w = d.defaultView, sl = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none');
    const it = sl.querySelector(s), c = sl.querySelector(`.cal .cc[data-dia="${dd}"]`); if (!it || !c) return { sem: true, it: !!it, c: !!c };
    const dt = new w.DataTransfer(), ev = (t, el) => el.dispatchEvent(new w.DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
    ev('dragstart', it); const over = ev('dragover', c), sobre = c.classList.contains('sobre'); ev('drop', c); ev('dragend', it);
    return { arr: it.getAttribute('draggable'), aceito: !over, sobre }; }, [sel, dia]);
  const ar1 = await arrasta('.cal .cc[data-dia="2026-12-01"] .cal-e[data-pm]', '2026-11-26'); await pronto();
  u = await ups(); const b1 = u.filter(r => r.chave === 'plano|2026-11-22').pop(), b2 = u.filter(r => r.chave === 'plano|2026-11-29').pop();
  t(ar1.arr === 'true' && ar1.aceito && ar1.sobre && b1 && b1.dados.length === 2 && b1.dados.some(x => x.placa === 'ABC1D23' && x.dia === '2026-11-26') && b2 && b2.dados.length === 0, 'arrastar a manutenção para outro dia grava o dia e leva a linha para a semana do dia', [ar1, b1 && b1.dados.map(x => x.dia), b2 && b2.dados.length]);
  const dtoAntes = await pg.evaluate(() => dtosDe().map(x => x.data));
  const ar2 = await arrasta('.cal-e[data-dto]', '2026-11-27'); await pronto();
  const dtoDep = await pg.evaluate(() => dtosDe().map(x => x.data));
  t(ar2.aceito && dtoDep.length === dtoAntes.length && dtoDep.includes('2026-11-27'), 'arrastar o DTO troca a data dele', [ar2, dtoAntes, dtoDep]);
  await pg.evaluate(() => { const r = planoTodos().find(x => x.placa === 'ABC1D23'); return movePm(r.id, '2026-12-01'); }); await pronto();
  // unidade sem empilhadeira no Ginfo (nenhuma leitura nas fotos): o Checklist Armazém e o IV dele não viram linha vazia
  const wh = await pg.evaluate(() => { const nomes = () => { const x = document.createElement('div'); x.innerHTML = DECK.filter(d => d.item === 'gerot').map(d => d.html).join(''); return [...x.querySelectorAll('table.rps-mx tbody tr td.ind .nome')].map(e => e.textContent.trim()); };
    const com = nomes(), g0 = GD; GD = GD.filter(r => r.dia !== '2026-10-20'); monta(); const sem = nomes(); GD = g0; monta(); return { com: com.filter(n => /Armazém|WH </.test(n)), sem: sem.filter(n => /Armazém|WH </.test(n)), n: [com.length, sem.length] }; });
  t(wh.com.length === 2 && wh.sem.length === 0 && wh.n[1] < wh.n[0], 'unidade sem leitura de empilhadeira nas fotos: Checklist Armazém e o IV dele saem do Gerot (com leitura, aparecem)', wh);
  await pronto();
  // a meta do tempo do checklist e do tempo médio da conformidade é da unidade (Renan, 21/12/2026: "A unidade define")
  const mu = await pg.evaluate(async () => { const linha = n => { const x = document.createElement('div'); x.innerHTML = DECK.filter(d => d.item === 'gerot').map(d => d.html).join(''); const tr = [...x.querySelectorAll('table.rps-mx tbody tr')].find(r => String((r.querySelector('td.ind .nome') || {}).textContent || '').trim() === n); return tr ? tr.children[1].textContent.trim() : null; };
    const antes = [linha('Tempo do checklist (min)'), linha('Tempo Médio (min)')]; abrePers(); const ins = [...document.querySelectorAll('#piL input.pi-mu')].map(i => i.dataset.k);
    document.querySelector('#piL input.pi-mu[data-k="ckt"]').value = '3'; document.querySelector('#piL input.pi-mu[data-k="cft"]').value = '7,5'; await salvaPers();
    return { antes, ins, depois: [linha('Tempo do checklist (min)'), linha('Tempo Médio (min)')], cl: [indDe('ckt').cl(2.5), indDe('ckt').cl(3), indDe('cft').cl(8)] }; });
  await pronto(); u = await ups(); const cfgI = u.filter(r => r.chave === 'ind').pop();
  t(mu.ins.join() === 'cft,ckt' || mu.ins.join() === 'ckt,cft', 'Personalizar: só o tempo do checklist e o tempo médio da conformidade têm o campo Meta', mu.ins);
  t(/^2(,0)?$/.test(mu.antes[0]) && mu.antes[1] === '—' && /^3(,0)?$/.test(mu.depois[0]) && /^7,5/.test(mu.depois[1]) && cfgI && cfgI.dados.metas && cfgI.dados.metas.ckt === 3 && cfgI.dados.metas.cft === 7.5, 'a meta definida pela unidade grava (ind.metas) e aparece na coluna Meta do Gerot', [mu.antes, mu.depois, cfgI && cfgI.dados.metas]);
  t(mu.cl.join() === 'r,g,g', 'a cor segue a meta da unidade (tempo mínimo: na meta ou acima = verde)', mu.cl);
  // Gerot num slide só quando a unidade tem poucos indicadores, e o IV Disponibilidade DU só com WH (Renan, 29/12/2026, Anhanguera)
  const um = await pg.evaluate(async () => { const guard = RD.ind, todos = indsUni().map(x => x.k), n0 = DECK.filter(d => d.item === 'gerot').length;
    RD.ind = Object.assign({}, guard || {}, { off: todos.slice(18), extras: [] }); monta(); await new Promise(r => setTimeout(r, 700));
    const g = DECK.filter(d => d.item === 'gerot'), x = document.createElement('div'); x.innerHTML = g.map(d => d.html).join('');
    const out = { n0, n1: g.length, linhas: x.querySelectorAll('table.rps-mx tbody tr').length, pag: /Gerot · [^<]* · \d de \d/.test(g[0].html), lat: g.map(d => d.lat || '').join('|') };
    RD.ind = Object.assign({}, guard || {}, { off: ['dpw'], extras: [] }); const semWh = indsUni().map(x => x.k);
    RD.ind = guard; const comWh = indsUni().map(x => x.k); monta(); await new Promise(r => setTimeout(r, 700));
    return Object.assign(out, { duSem: semWh.includes('dpu'), duCom: comWh.includes('dpu') && comWh.includes('dpw'), n2: DECK.filter(d => d.item === 'gerot').length }); });
  t(um.n0 === 3 && um.n1 === 1 && um.linhas <= 24 && !um.pag && um.lat === '' && um.n2 === 3, 'unidade com poucos indicadores (até 24 linhas com o Score): Gerot num slide só, sem "1 de 3"; com muitos, continuam os três', um);
  t(!um.duSem && um.duCom, 'IV Disponibilidade DU só aparece quando a unidade também tem Disponibilidade WH', um);
  // os links de edição não saem no PDF nem na apresentação
  const fin = await pg.evaluate(() => { const h = docAtual(true); return { final: /<body[^>]*class="[^"]*final/.test(h), regra: /body\.final \.mais,body\.final \.so-ed\{display:none!important\}/.test(h), links: (h.match(/class="[^"]*so-ed/g) || []).length }; });
  t(fin.final && fin.regra && fin.links >= 4, 'PDF e apresentação: os links de edição (so-ed) ficam escondidos', fin);
  // cabem no slide
  for (const it of ['tor', 'plano', 'gerot']) { await vaiItem(pg, it); await pg.waitForTimeout(250);
    const m = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; const s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'); const mi = s && s.querySelector('.miolo'); return mi ? { sh: mi.scrollHeight, ch: mi.clientHeight, sw: mi.scrollWidth, cw: mi.clientWidth } : null; });
    t(m && m.sh <= m.ch + 2 && m.sw <= m.cw + 2, `${it} cabe no slide`, m); }
  const av = await pg.evaluate(() => document.getElementById('avisos').textContent);
  t(!/rps_dado/.test(av), 'com a tabela no banco, sem aviso', av);
  t(!errs.length, 'sem erro de JavaScript', errs);
  await ctx.close();
}
{
  const { ctx, pg, errs } = await abre({ semRps: true });
  const r = await pg.evaluate(async () => { const a = document.getElementById('avisos').textContent; await gravaRD('dto', [{ id: 'z', tema: 'X', data: '2026-11-25', status: 'Planejada' }]); return { aviso: a, local: RD_LOCAL, ls: localStorage.getItem('rps_dado|MCC|dto'), ups: window.__ins.filter(x => x.tab === 'rps_dado').length }; });
  t(r.local && /só neste navegador/.test(r.aviso) && /"tema":"X"/.test(r.ls || '') && r.ups === 0, 'sem a tabela rps_dado no banco: a tela abre, guarda neste navegador e avisa', r);
  await pg.reload(); await pg.waitForFunction(() => window.__apresPronto === true, null, { timeout: 30000 });
  t(await pg.evaluate(() => dtosDe().length === 1 && dtosDe()[0].tema === 'X'), 'o que foi guardado no navegador volta depois do F5');
  t(!errs.length, 'sem erro de JavaScript', errs);
  await ctx.close();
}

console.log('2 · telas');
for (const [w, h, tema] of [[1366, 768, 'dark'], [1920, 1080, 'light']]) {
  const { ctx, pg, errs } = await abre({ w, h, tema });
  for (const it of ['resumo', 'gerot', 'follow', 'acoes']) {
    await vaiItem(pg, it); await pg.waitForTimeout(250);
    const m = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument; const s = [...d.querySelectorAll('.slide')].find(x => x.style.display !== 'none'); const mi = s && s.querySelector('.miolo');
      return mi ? { sh: mi.scrollHeight, ch: mi.clientHeight, sw: mi.scrollWidth, cw: mi.clientWidth } : null; });
    t(m && m.sh <= m.ch + 2 && m.sw <= m.cw + 2, `${w}×${h} ${tema}: ${it} cabe no slide`, m);
    if (SHOT) await pg.screenshot({ path: path.join(SHOT, `rps-${it}-${w}-${tema}.png`) });
  }
  const pag = await pg.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth }));
  t(pag.sh <= pag.ih + 1 && pag.sw <= pag.iw + 1, `${w}×${h}: a página não rola`, pag);
  t(!errs.length, 'sem erro de JavaScript', errs);
  await ctx.close();
}
/* ANHANGUERA: fora do Ginfo. O bloco 1 aparece para lançar à mão e as Preventivas abrem em Montadora, Frio e Alinhamento (Renan, 29/12/2026) */
{
  const { ctx, pg, errs } = await abre({ u: 'ANG' });
  const g = await pg.evaluate(() => { const d = document.getElementById('prev').contentDocument, n = DECK.filter(x => x.item === 'gerot').length; POS = DECK.findIndex(x => x.item === 'gerot'); mostra();
    return new Promise(r => setTimeout(() => { const d2 = document.getElementById('prev').contentDocument, sl = [...d2.querySelectorAll('.slide')].find(x => x.querySelector('.rps-mx')), rs = [...sl.querySelectorAll('.rps-mx tbody tr')];
      const L = rs.map(tr => tr.cells[0].textContent.replace(/\s+/g, ' ').trim()), de = nome => rs.find(tr => new RegExp(nome).test(tr.cells[0].textContent));
      const ck = de('Checklist'), pvm = de('Montadora');
      r({ cods: CODS.join(), n, L, nm: sl.querySelectorAll('.rps-mx td.ind i.nm').length, leg: (sl.querySelector('.rps-leg') || {}).textContent || '', mk: ck ? ck.querySelectorAll('td[data-mk]').length : -1, kLido: pvm ? pvm.querySelectorAll('td[data-k]').length : -1, pvmCls: pvm ? pvm.className : '' }); }, 900)); });
  const tem = rx => g.L.some(x => rx.test(x)), pos = rx => g.L.findIndex(x => rx.test(x));
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'rps-gerot-ang.png') });
  t(!errs.length, 'Anhanguera: sem erro de página', errs);
  t(g.cods === 'ANG' && g.n === 1, 'Anhanguera: Gerot num slide só', [g.cods, g.n]);
  t(!tem(/Documentos vencidos|Conformidade|Checklist/), 'Anhanguera: indicador que ela ainda não tem não vira linha (bloco 1 fora)', g.L.slice(0, 4));
  t(g.nm === 0 && g.L.every(x => !/^\d\.\d/.test(x)) && !/no número/.test(g.leg), 'Anhanguera: sem a numeração do book do DPO/VPO', [g.nm, g.L.slice(0, 3), g.leg]);
  t(!tem(/Stress Test|CIVF|Resíduos/), 'Anhanguera: o que é só da Ambev não vira linha', g.L);
  t(pos(/IC\s*Preventivas/) >= 0 && pos(/IV\s*Montadora/) === pos(/IC\s*Preventivas/) + 1 && pos(/IV\s*Frio/) === pos(/IC\s*Preventivas/) + 2 && pos(/IV\s*Alinhamento/) === pos(/IC\s*Preventivas/) + 3, 'Anhanguera: Montadora, Frio e Alinhamento são IVs das Preventivas', g.L.filter(x => /Preventivas|Montadora|Frio|Alinhamento/.test(x)));
  t(g.kLido > 0, 'Anhanguera: os IVs das preventivas vêm da foto diária', g.kLido);
  await ctx.close();
}
{
  const { ctx, pg } = await abre();
  const m = await pg.evaluate(() => indsUni().map(x => x.k + ':' + x.t));
  t(m.some(x => /^chf:Checklist Frota 031120$/.test(x)) && !m.some(x => /^pv[mfa]:/.test(x)), 'unidade do Ginfo: o Checklist segue "Frota 031120" e não ganha os IVs da Seara', m.filter(x => /^(chf|pv)/.test(x)));
  await ctx.close();
}
await br.close(); srv.close();
console.log(`\n${ok} ok · ${falha} falha(s)`);
process.exit(falha ? 1 : 0);
