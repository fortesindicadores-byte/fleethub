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
// antes de 2026-10 a conta só foi conferida em ensaio: gravar esses meses troca o DRE do portal inteiro e fica travado até decisão
if (DESDE < '2026-10' && (process.env.MODO || 'ensaio') === 'gravar' && process.env.DESDE_GRAVAR !== '1') { console.log('::error::DESDE anterior a 2026-10 só em ensaio'); process.exit(1); }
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
/* Meses SÓ DO INDICADOR da Diretoria (Renan, 28/12/2026: "Ligar API jan a set"): antes de DESDE a API é lida só para o Resultado
   Operacional do Painel de Metas da Diretoria (linha ebitda do dre_api_indicador). O DRE do portal (dre_api_gerencial, monta)
   desses meses NÃO é tocado. Na rodada padrão entram os meses do ano do mês anterior, de DIR_DESDE até antes de DESDE. */
const DIR_DESDE = process.env.DIR_DESDE || '2026-01';
function mesesSoIndicador() {
  const ant = mesesPadrao()[0], ano = ant.slice(0, 4), out = [];
  for (let m = 1; m <= 12; m++) { const ym = ano + '-' + String(m).padStart(2, '0'); if (ym >= DIR_DESDE && ym < DESDE && ym < ant) out.push(ym); }
  return out;
}
const lista = (MESES.length ? MESES : [...mesesSoIndicador(), ...mesesPadrao()]).filter(m => m >= (DESDE < DIR_DESDE ? DESDE : DIR_DESDE)).sort();
const feitosDir = new Set();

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
if (!lg || lg.status !== 200) {
  // o motivo da recusa (só o campo de mensagem da resposta, nunca o corpo inteiro)
  let motivo = '';
  try { const j = JSON.parse(lg.corpo || '{}'); const m = j.detail ?? j.message ?? j.error ?? ''; motivo = (typeof m === 'string' ? m : JSON.stringify(m)).slice(0, 140); } catch (e) {}
  log(`login: HTTP ${lg && lg.status}${motivo ? ' · ' + motivo : ''}`); process.exit(1);
}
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

// remunerado e realizado do EBITDA da aba (sh_dre_ebitda) sem o Corporativo, por mês: reserva do remunerado quando o mês não tem Bússola
const abaEb = {};
for (const r of await tudo('sh_dre_ebitda', 'vigencia,unidade,remunerado,realizado', '&vigencia=like.*2026', 'linha')) {
  if (/CORPORAT/i.test(String(r.unidade || ''))) continue;
  const m = String(r.vigencia || '').match(/^(\d{2})\/(\d{4})$/); if (!m) continue;
  const o = abaEb[m[2] + '-' + m[1]] || (abaEb[m[2] + '-' + m[1]] = { rem: 0, real: 0 });
  o.rem += Number(r.remunerado) || 0; o.real += Number(r.realizado) || 0;
}

const projApi = await pede('/api/v1/projects', 'projetos');
const PROJ = projetosDe(projApi, bus);
const contas = await pede('/api/v1/benner/plano-contas', 'plano de contas');
const NOME_CONTA = Object.fromEntries(contas.map(c => [String(c.handle), c.nome]));

const CODS_FROTA = new Set(['170', '171', '173', '174', '176', '177', '178', '180', '181', '183', '185', '186', '398', '572']);
const pct = (a, b) => b ? ((a / b - 1) * 100).toFixed(2) + '%' : '—';
let falhas = 0;
const acDir = { real: 0, rem: 0, n: 0, abaReal: 0, abaRem: 0 };   // acumulado do Resultado Operacional nos meses da rodada (Σ realizado ÷ Σ remunerado)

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

    /* Resultado Operacional do painel da Diretoria = EBITDA AJUSTADO (350) SEM o Corporativo, a régua do FP&A
       (Renan, 28/12/2026: "Deixe sem corporativo" · "Use ajustado. Precisa ser igual ao FP&A").
       Realizado: o do export da Bússola do mês quando ele confere com a API (total a até 1%); se a API já anda à frente
       (lançamento depois do export), vale a API. Remunerado: o da Bússola (o Corporativo não tem). */
    const ehCorp = k => /CORPORAT/i.test(String(unidadeDe[k] || ''));
    const apiAj = new Map(linhas.filter(l => l.aba === 'dre_ebitda').map(l => [up(l.nivel_3), Number(l.realizado) || 0]));
    const apiSC = new Map([...apiAj].filter(([k]) => !ehCorp(k)));
    const b350 = bm.filter(r => String(r.cod_dre) === '350');
    const bSC = b350.filter(r => !/CORPORAT/i.test(String(r.unidade || '')));
    const sm = (rs, c) => Math.round(rs.reduce((t, r) => t + (Number(r[c]) || 0), 0) * 100) / 100;
    const busTot = sm(b350, 'realizado'), apiTot = somaM(apiAj);
    // mês só do indicador (antes de DESDE) com o DRE da Bússola importado: vale o export inteiro, que é o número do FP&A
    const usaBus = b350.length > 0 && Math.abs(busTot) > 0.005 && (ym < DESDE || Math.abs(apiTot - busTot) <= Math.abs(busTot) * 0.01);
    const real350 = usaBus ? sm(bSC, 'realizado') : somaM(apiSC);
    const remBus = bSC.length && Math.abs(sm(bSC, 'remunerado')) > 0.005 ? sm(bSC, 'remunerado') : null;
    const aE = abaEb[ym];
    const rem350 = remBus != null ? remBus : (aE && Math.abs(aE.rem) > 0.005 ? Math.round(aE.rem * 100) / 100 : null);
    if (rem350 != null) { acDir.real += real350; acDir.rem += rem350; acDir.n++; if (aE) { acDir.abaReal += aE.real; acDir.abaRem += aE.rem; } }
    log(`   Diretoria · EBITDA Ajustado 350 sem Corporativo: realizado ${usaBus ? 'da Bússola' : 'da API'} · API ÷ Bússola (total) ${b350.length ? pct(apiTot, busTot) : 'sem Bússola'} · ${apiSC.size} projetos (${apiAj.size - apiSC.size} do Corporativo fora) · remunerado ${rem350 == null ? 'sem Bússola nem aba no mês' : remBus != null ? 'da Bússola' : 'da aba'}${rem350 ? ' · atingimento ' + (real350 / rem350 * 100).toFixed(2) + '%' : ''}${aE && aE.real ? ' · aba hoje ' + (aE.real / aE.rem * 100).toFixed(2) + '% · realizado API ÷ aba ' + pct(somaM(apiSC), aE.real) : ''}`);

    if (MODO !== 'gravar') continue;
    const agora = new Date().toISOString();
    if (ym < DESDE) {   // mês só do indicador: grava a linha do Resultado Operacional e mais nada
      if (rem350 == null) { log(`   ${vig}: sem remunerado (nem Bússola nem aba), indicador não gravado`); continue; }
      await grava('dre_api_indicador', [{ vigencia: vig, ano, mes, indicador: 'ebitda', cod_dre: '350', realizado: real350, remunerado: rem350, projetos: apiSC.size, carregado_em: agora }], 'ano,mes,indicador');
      feitosDir.add(ym); log(`   indicador da Diretoria gravado (o DRE do portal deste mês não muda)`); continue;
    }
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
        { vigencia: vig, ano, mes, indicador: 'ebitda', cod_dre: '350', realizado: real350, remunerado: rem350, projetos: apiSC.size, carregado_em: agora },
        { vigencia: vig, ano, mes, indicador: 'perdas', cod_dre: '237', realizado: somaM(dir.perdas), remunerado: remDe('237'), projetos: dir.perdas.size, carregado_em: agora },
      ], 'ano,mes,indicador');
    } catch (e) { log(`::warning::indicadores da Diretoria não gravados (rodar scripts/dre-api-indicador.sql?): ${e.message.slice(0, 160)}`); }
    log(`   gravado`);
  } catch (e) {
    if (ym < DESDE) { log(`::warning::${vig} (só o indicador da Diretoria): ${e.message}`); continue; }
    falhas++;
    log(`::error::${vig}: ${e.message}`);
    if (MODO === 'gravar') { try { await grava('dre_api_carga', [{ vigencia: vig, ano, mes, erro: e.message.slice(0, 500), tentado_em: new Date().toISOString() }], 'vigencia'); } catch {} }
  }
}

if (acDir.n) log(`Diretoria · ACUMULADO dos ${acDir.n} meses da rodada (Σ realizado ÷ Σ remunerado, 350 sem Corporativo): ${(acDir.real / acDir.rem * 100).toFixed(2)}%${acDir.abaRem ? ' · pela aba nos mesmos meses ' + (acDir.abaReal / acDir.abaRem * 100).toFixed(2) + '%' : ''}`);

/* Meses que só existem no DRE da Bússola importado (antes de DESDE a API não é lida): o Resultado Operacional do painel da
   Diretoria sai do próprio export, EBITDA Ajustado (350) sem a unidade Corporativo. É o número do FP&A no dia do export. */
{
  const so = new Map();
  for (const r of bus) {
    if (String(r.cod_dre) !== '350') continue;
    const ym = r.ano + '-' + String(r.mes).padStart(2, '0');
    if (ym >= DESDE || feitosDir.has(ym) || /CORPORAT/i.test(String(r.unidade || ''))) continue;
    const o = so.get(ym) || { ano: r.ano, mes: r.mes, real: 0, rem: 0, n: 0 };
    o.real += Number(r.realizado) || 0; o.rem += Number(r.remunerado) || 0; o.n++; so.set(ym, o);
  }
  const linhasB = [...so.values()].filter(o => Math.abs(o.rem) > 0.005).map(o => ({ vigencia: vigDe(o.ano, o.mes), ano: o.ano, mes: o.mes, indicador: 'ebitda', cod_dre: '350',
    realizado: Math.round(o.real * 100) / 100, remunerado: Math.round(o.rem * 100) / 100, projetos: o.n, carregado_em: new Date().toISOString() }));
  log(`Diretoria · meses só da Bússola (antes de ${DESDE}): ${linhasB.length}${linhasB.length ? ' · ' + linhasB.map(l => l.vigencia + ' ' + (l.realizado / l.remunerado * 100).toFixed(2) + '%').join(' · ') : ''}`);
  if (MODO === 'gravar' && linhasB.length) { try { await grava('dre_api_indicador', linhasB, 'ano,mes,indicador'); } catch (e) { log(`::warning::indicador dos meses da Bússola não gravado: ${e.message.slice(0, 160)}`); } }
}

if (MODO === 'gravar') {
  const r = await rpc('dre_gerencial_monta', {}, 300000);
  log('abas montadas: ' + JSON.stringify({ meses_api: r.meses_api, frota: r.dre_frota, receita: r.dre_receita, ebitda: r.dre_ebitda }));
}
if (falhas) process.exit(1);
