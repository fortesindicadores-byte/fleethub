// Robô do DRE realizado pela API da TI (Benner).
// A external-api só responde para dentro do Brasil: o pedido sai do banco pelo pg_net
// (public.dre_api / dre_api_pede / dre_api_resposta, scripts/dre-api.sql) e o robô só busca
// a resposta. O realizado do mês vai para public.dre_api_gerencial (no layout das abas) e
// public.dre_api_conta (o balancete contábil); public.dre_gerencial_monta() junta ao
// orçado e ao remunerado do import da Bússola (scripts/dre-api-realizado.sql).
// O log leva só contagens e percentuais, nunca valores (o log do Actions é público).
//   MODO=ensaio (padrão) só lê e compara · MODO=gravar grava e monta as abas
//   MESES=2026-11,2026-12 (padrão: o mês anterior e o corrente em Brasília) · DESDE=2026-10
import { monta, projetosDe, up, vigDe, NOME, indicadoresDir } from './dre-api-mapa.mjs';

const SB = 'https://lozwipoeacpvplgkrxkq.supabase.co';
const KEY = process.env.GEM_SUPABASE_SERVICE_KEY || '';
const MODO = (process.env.MODO || 'ensaio').toLowerCase();
const DESDE = process.env.DESDE || '2026-10';
const log = (...a) => console.log(...a);
if (!KEY) { log('sem GEM_SUPABASE_SERVICE_KEY'); process.exit(1); }
const H = { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json' };

function mesesPadrao() {
  const br = new Date(Date.now() - 3 * 3600e3);
  const a = br.getUTCFullYear(), m = br.getUTCMonth() + 1;
  const ant = m === 1 ? [a - 1, 12] : [a, m - 1];
  return [ant, [a, m]].map(([y, mm]) => y + '-' + String(mm).padStart(2, '0'));
}
const MESES = (process.env.MESES || '').split(',').map(s => s.trim()).filter(Boolean);
const lista = (MESES.length ? MESES : mesesPadrao()).filter(m => m >= DESDE).sort();

async function rpc(fn, args, ms = 120000) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify(args), signal: AbortSignal.timeout(ms) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn} HTTP ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
async function tudo(tabela, select, filtro = '', ordem = 'id') {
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

// ── API: login síncrono; as rotas pesadas pelo pg_net ─────────────────────────
const lg = await rpc('dre_api', { p_metodo: 'POST', p_caminho: '/api/v1/auth/login', p_cabecalhos: {},
  p_corpo: '{"username":"{{USER}}","password":"{{PASS}}"}', p_tipo: 'application/json' }, 300000);
if (!lg || lg.status !== 200) { log(`login: HTTP ${lg && lg.status}`); process.exit(1); }
const TOKEN = JSON.parse(lg.corpo).access_token;
if (!TOKEN) { log('login sem access_token'); process.exit(1); }
log('login ok');

async function pede(caminho, nome) {
  const t0 = Date.now();
  const id = await rpc('dre_api_pede', { p_caminho: caminho, p_token: TOKEN, p_timeout_ms: 600000 });
  while (Date.now() - t0 < 660000) {
    await new Promise(ok => setTimeout(ok, 4000));
    const r = await rpc('dre_api_resposta', { p_id: id });
    if (!r) continue;
    const seg = Math.round((Date.now() - t0) / 1000);
    if (r.status !== 200) throw new Error(`${nome}: HTTP ${r.status}${r.timed_out ? ' (tempo esgotado)' : ''}${r.erro ? ' · ' + r.erro : ''} em ${seg}s`);
    const j = JSON.parse(r.corpo);
    const arr = Array.isArray(j) ? j : (j.items || []);
    log(`${nome}: ${arr.length} itens em ${seg}s`);
    return arr;
  }
  throw new Error(`${nome}: sem resposta em 11 min`);
}

// ── de-paras: projeto (Bússola) e unidade (como as abas escrevem) ──────────────
const bus = await tudo('dre_gerencial', 'handle_projeto,projeto,unidade,ano,mes,cod_dre,nivel,realizado,remunerado', '', 'id');
const FIX = { RONDONOPOLIS: 'RONDONÓPOLIS', CUIABA: 'CUIABÁ', PIRAI: 'PIRAÍ', GOIANIA: 'GOIÂNIA' };
const unidadeDe = {};
for (const s of ['sh_dre_frota', 'sh_dre_receita', 'sh_dre_ebitda']) {
  for (const r of await tudo(s, 'nivel_3,unidade', '&vigencia=like.*2026', 'linha')) if (r.nivel_3 && r.unidade) unidadeDe[up(r.nivel_3)] = r.unidade;
}
for (const r of bus) { const u = up(r.unidade); unidadeDe[up(r.projeto)] = FIX[u] || u; }
log(`de-para: ${bus.length} linhas da Bússola · ${Object.keys(unidadeDe).length} projetos conhecidos nas abas`);

const projApi = await pede('/api/v1/projects', 'projetos');
const PROJ = projetosDe(projApi, bus);
const contas = await pede('/api/v1/benner/plano-contas', 'plano de contas');
const NOME_CONTA = Object.fromEntries(contas.map(c => [String(c.handle), c.nome]));

const CODS_FROTA = new Set(['170', '171', '173', '174', '176', '177', '178', '180', '181', '183', '185', '186', '398', '572']);
const pct = (a, b) => b ? ((a / b - 1) * 100).toFixed(2) + '%' : '—';
let falhas = 0;

for (const ym of lista) {
  const [ano, mes] = ym.split('-').map(Number);
  const vig = vigDe(ano, mes);
  try {
    const itens = await pede(`/api/v1/benner/lancamentos-dre?ano=${ano}&mes=${mes}`, `lançamentos ${vig}`);
    const real = itens.filter(x => !x.cenario || /realizado/i.test(x.cenario));
    if (real.length < 500) throw new Error(`só ${real.length} lançamentos de realizado: carga parcial, nada gravado`);
    const { linhas, pool, semProj, fora } = monta(real, PROJ, unidadeDe);
    const porAba = {};
    for (const l of linhas) porAba[l.aba] = (porAba[l.aba] || 0) + 1;
    log(`${vig}: ${real.length} lançamentos · ${linhas.length} linhas (${JSON.stringify(porAba)}) · rateio ${Object.keys(pool).length} conta(s) · ${fora.length} projetos fora das abas · ${semProj} sem projeto`);

    // conferência com o export da Bússola do mesmo mês (quando existir)
    const bm = bus.filter(r => r.ano === ano && r.mes === mes);
    if (bm.length) {
      const b = new Map();
      for (const r of bm) {
        let aba = null;
        if (r.nivel === 4 && CODS_FROTA.has(r.cod_dre)) aba = 'dre_frota';
        else if (r.cod_dre === '31') aba = 'dre_receita';
        else if (r.cod_dre === '350') aba = 'dre_ebitda';
        if (!aba) continue;
        const k = aba + '|' + up(r.projeto) + '|' + (aba === 'dre_frota' ? r.cod_dre : aba === 'dre_receita' ? '31' : '350');
        b.set(k, (b.get(k) || 0) + Number(r.realizado));
      }
      const a = new Map(linhas.map(l => [l.aba + '|' + l.nivel_3 + '|' + l.cod_dre, l.realizado]));
      const res = {};
      for (const k of new Set([...a.keys(), ...b.keys()])) {
        if (!a.has(k) && Math.abs(b.get(k) || 0) < 0.005) continue;
        const ab = k.split('|')[0];
        const o = res[ab] || (res[ab] = { iguais: 0, casas: 0, api: 0, bus: 0 });
        o.casas++; o.api += a.get(k) || 0; o.bus += b.get(k) || 0;
        if (Math.abs((a.get(k) || 0) - (b.get(k) || 0)) < 2) o.iguais++;
      }
      for (const [ab, o] of Object.entries(res)) log(`   × Bússola ${ab}: ${o.iguais} de ${o.casas} casas iguais · total ${pct(o.api, o.bus)}`);
    } else log('   (sem export da Bússola neste mês para conferir)');

    // indicadores do Painel de Metas da Diretoria: EBITDA (499) e Perdas Operacionais (237), total do recorte
    const dir = indicadoresDir(real, PROJ, unidadeDe);
    const somaM = m => Math.round([...m.values()].reduce((s, v) => s + v, 0) * 100) / 100;
    const busDe = (cod, campo) => { const m = new Map(); for (const r of bm) if (String(r.cod_dre) === cod) m.set(up(r.projeto), (m.get(up(r.projeto)) || 0) + (Number(r[campo]) || 0)); return m; };
    for (const [nome, cod, mapa] of [['EBITDA 499', '499', dir.ebitda], ['Perdas 237', '237', dir.perdas]]) {
      const b = busDe(cod, 'realizado');
      if (!b.size) { log(`   Diretoria · ${nome}: ${mapa.size} projetos (sem Bússola no mês para conferir)`); continue; }
      let ig = 0, cs = 0;
      for (const k of new Set([...mapa.keys(), ...b.keys()])) { const x = mapa.get(k) || 0, y = b.get(k) || 0; if (Math.abs(x) < 0.005 && Math.abs(y) < 0.005) continue; cs++; if (Math.abs(x - y) < 2) ig++; }
      log(`   Diretoria · ${nome} × Bússola: ${ig} de ${cs} projetos iguais · total ${pct(somaM(mapa), somaM(b))}`);
    }

    // Resultado Operacional do painel da Diretoria SEM o Corporativo (Renan, 28/12/2026: a régua do FP&A, que mostra só as unidades)
    const ehCorp = k => /CORPORAT/i.test(String(unidadeDe[k] || ''));
    const ebSC = new Map([...dir.ebitda].filter(([k]) => !ehCorp(k)));
    log(`   Diretoria · EBITDA 499 sem Corporativo: ${ebSC.size} projetos (${dir.ebitda.size - ebSC.size} do Corporativo fora) · sem ÷ com ${pct(somaM(ebSC), somaM(dir.ebitda))}`);

    if (MODO !== 'gravar') continue;
    const agora = new Date().toISOString();
    await apaga('dre_api_gerencial', `vigencia=eq.${encodeURIComponent(vig)}`);
    await grava('dre_api_gerencial', linhas.map(l => ({ vigencia: vig, ano, mes, ...l, carregado_em: agora })));
    await apaga('dre_api_conta', `vigencia=eq.${encodeURIComponent(vig)}`);
    await grava('dre_api_conta', real.map(x => ({
      vigencia: vig, ano, mes,
      handle_empresa: x.handle_empresa ?? null, handle_filial: x.handle_filial ?? null,
      handle_projeto: x.handle_projeto ?? null, projeto: x.handle_projeto != null ? (PROJ[String(x.handle_projeto)] || null) : null,
      handle_conta: x.handle_conta ?? null, estrutura: x.estrutura_balancete_conta, conta: NOME_CONTA[String(x.handle_conta)] || null,
      valor: Number(String(x.valor).replace(',', '.')) || 0, carregado_em: agora,
    })));
    await grava('dre_api_carga', [{ vigencia: vig, ano, mes, lancamentos: real.length, linhas: linhas.length, carregado_em: agora, erro: null,
      resumo: { por_aba: porAba, fora: fora.length, sem_projeto: semProj } }], 'vigencia');
    // total do mês dos dois indicadores da Diretoria (tabela dre_api_indicador; sem ela no banco, só avisa)
    try {
      const remDe = cod => { const m = busDe(cod, 'remunerado'); const s = somaM(m); return m.size && Math.abs(s) > 0.005 ? s : null; };
      await grava('dre_api_indicador', [
        { vigencia: vig, ano, mes, indicador: 'ebitda', cod_dre: '499', realizado: somaM(ebSC), remunerado: remDe('499'), projetos: ebSC.size, carregado_em: agora },
        { vigencia: vig, ano, mes, indicador: 'perdas', cod_dre: '237', realizado: somaM(dir.perdas), remunerado: remDe('237'), projetos: dir.perdas.size, carregado_em: agora },
      ], 'ano,mes,indicador');
    } catch (e) { log(`::warning::indicadores da Diretoria não gravados (rodar scripts/dre-api-indicador.sql?): ${e.message.slice(0, 160)}`); }
    log(`   gravado`);
  } catch (e) {
    falhas++;
    log(`::error::${vig}: ${e.message}`);
    if (MODO === 'gravar') { try { await grava('dre_api_carga', [{ vigencia: vig, ano, mes, erro: e.message.slice(0, 500), tentado_em: new Date().toISOString() }], 'vigencia'); } catch {} }
  }
}

if (MODO === 'gravar') {
  const r = await rpc('dre_gerencial_monta', {}, 300000);
  log('abas montadas: ' + JSON.stringify({ meses_api: r.meses_api, frota: r.dre_frota, receita: r.dre_receita, ebitda: r.dre_ebitda }));
}
if (falhas) process.exit(1);
