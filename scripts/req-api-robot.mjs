// ============================================================================
// ROBÔ DA CARTA PELA API DA TI (Renan, 17/12/2026: "Agora vamos para a API Requisições")
//
// Lê GET /api/v1/benner/requisicoes-frota (a API só responde do Brasil: vai pela ponte do
// banco, dre_api_pede/dre_api_resposta, como o DRE e a Manutenção) para cada filial, com as
// RCs incluídas nos últimos REQ_MESES meses (padrão 12: a NF de uma RC entra meses depois), e grava em req_api_item um item por RC:
//   · fora: item ou RC cancelados, projeto vazio ou de fora da operação (CVD, CRP, Terceiros)
//     e conta financeira que não é do pacote de Manutenção nem de Pneus (a mesma régua do DRE);
//   · a unidade e o tier saem do projeto ('ROTA - CBA' → CBA T2; 'EMPURRADA - MCC' → MCC T1);
//   · o mês (vigencia) é a ENTRADA DA NF ("Data de entrada da NF"); sem NF, o mês da RC;
//   · o mesmo item vem repetido quando a NF entrou em partes: fica uma linha, com a entrada mais nova;
//   · grupo_sug = grupo da Carta sugerido pelo nome da peça ou do serviço (a unidade troca).
// Item que sumiu da API (cancelado depois) sai da tabela, só nas filiais que responderam.
// MODO=gravar grava (o padrão, ensaio, só lê); REQ_ARQUIVOS=<pasta> lê req-*.json locais (teste).
// O log leva só contagens.
// ============================================================================
import fs from 'node:fs';

const SB = 'https://lozwipoeacpvplgkrxkq.supabase.co';
const KEY = process.env.GEM_SUPABASE_SERVICE_KEY || '';
const MESES = Math.max(1, Math.min(12, +process.env.REQ_MESES || 12));
const SECO = (process.env.MODO || 'ensaio') !== 'gravar';   // ensaio (padrão) só lê
const ARQ = process.env.REQ_ARQUIVOS || '';
const log = (...a) => console.log(...a);

// filiais do Benner (handle) → sigla da filial
export const FIL = { 2: 'CBA', 16: 'FLP', 18: 'GNA', 19: 'GRL', 21: 'CGR', 23: 'MCC', 38: 'BLC', 73: 'RON', 76: 'PLT', 144: 'PIR', 177: 'NFR', 3097: 'ANG', 3163: 'UDC' };

const NK = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
// conta financeira da API → conta gerencial da Carta (a mesma régua do DRE: scripts/dre-api-mapa.mjs)
const CONTA = {
  'MANUTENCAO DE VEICULOS E EMPILHADEIRAS': 'Manutenção de Veículos e Equip.',
  'LUBRIFICANTES E ADITIVOS': 'Manutenção de Veículos e Equip.',
  'MANUTENCAO DE MAQUINAS E EQUIPAMENTOS': 'Manutenção de Veículos e Equip.',
  'MANUTENCAO DE VEICULOS E EMPILHADEIRAS - REVITALIZACAO DA FROTA': 'Manutenção de Veículos e Equip.',
  'AVARIAS COM VEICULOS E EMPILHADEIRAS': 'Manutenção de Veículos e Equip.',
  'AVARIAS COM VEICULOS E EMPILHADEIRAS - GRANDE PORTE': 'Manutenção de Veículos e Equip.',
  'MANUTENCAO MECANICA - CARRETA': 'Manutenção de Veículos e Equip.',
  'MANUTENCAO DE CARROCERIAS': 'Manutenção de Carrocerias',
  'MATERIAIS E FERRAMENTAS DE OFICINA': 'Materiais e Ferramentas de Oficina',
  'LAVACAO DE VEICULOS E EQUIPAMENTOS': 'Lavação de Veículos',
  'PERSONALIZACAO/PADRONIZACAO DE VEICULOS': 'Personalização/Padronização',
  'CONTRATOS DE MANUTENCAO FABRICANTE': 'Contratos de Manutenção Fabricante',
  'CONSERTOS E RECAPAGENS DE PNEUS': 'Recapagens e Outros Serviços',
  'PNEUS E CAMARAS': 'Pneus Novos'
};
export const contaDe = c => CONTA[NK(c).replace(/^CUSTO - /, '')] || null;

const BASES = new Set(['ANG', 'BLC', 'CBA', 'CGR', 'FLP', 'GNA', 'GRL', 'MCC', 'NFR', 'PIR', 'PLT', 'RON']);
// 'ROTA - CBA' → { projeto:'ROTA', unidade:'CBA T2' }; fora da operação → null
export function unidadeDe(nv3) {
  const m = NK(nv3).replace(/\s*\(INATIVO\)$/, '').match(/^(.+?) - ([A-Z]{3})$/); if (!m) return null;
  let pj = m[1].replace(/^ROTA \(VAN\)$/, 'VAN'), b = m[2] === 'GOI' ? 'GNA' : m[2];
  if (!BASES.has(b)) return null;   // só as unidades do portal (CVD = carros parados para venda, CRP = rateios)
  if (/^(PARADOS|RATEIOS|TERCEIROS|ADMINISTRATIVO|MOBILIZACAO|CORPORATIVO)/.test(pj)) return null;
  pj = pj.replace('SERVICO', 'SERVIÇO').replace('DISTRIBUICAO', 'DISTRIBUIÇÃO');
  let u = b;
  if (b === 'CBA') u = /EMPURRADA|INSUMOS/.test(pj) ? 'CBA T1' : /APOIO|ARMAZ/.test(pj) ? 'CBA T1 WH' : 'CBA T2';
  else if (b === 'MCC') u = /EMPURRADA|INSUMOS/.test(pj) ? 'MCC T1' : 'MCC T2';
  return { projeto: pj, unidade: u };
}
// placa antiga → chave Mercosul (só para cruzar)
export const merc = p => { const x = String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[A-Z]{3}\d{4}$/.test(x) ? x.slice(0, 4) + 'ABCDEFGHIJ'[+x[4]] + x.slice(5) : x; };

// grupo da Carta sugerido pelo texto da peça ou do serviço
const REGRAS = [
  [/REVITALIZ/, 'Revitalização'], [/GUINCHO/, 'Guincho'], [/ARLA|ADBLUE|DOSADORA|CATALI[SZ]ADOR/, 'Escapamento'],
  [/TANQUE (DE )?COMBUST|COMBUSTIVEL/, 'Combustível'], [/FLUIDO REFRIG|GAS REFRIG|NITROGENIO|VISOR LIQUIDO/, 'Climatização'],
  [/GEOMETRIA|ALINHAMENTO|BALANCEAMENTO|RODA\/ARO|CUBO DE RODA/, 'Rodagem'], [/MARCHA|ENGATE/, 'Transmissão'],
  [/PARACHOQUE|PARA-CHOQUE|PARA CHOQUE|MACANETA|PORTA/, 'Funilaria'], [/SOCORRO|TECNICO EM MECANICA|DIAGNOSTICO/, 'Corretiva'], [/FREIO|LONA DE|PASTILHA|TAMBOR|SAPATA|LONAS/, 'Freios'],
  [/EMBREAG|PLATO|DISCO DE EMBR|ATUADOR DA EMB/, 'Embreagem'], [/CAMBIO|TRANSMISS|CAIXA DE MARCHA/, 'Transmissão'], [/DIFERENCIAL|COROA|PINHAO/, 'Diferencial'],
  [/INJETOR|BICO INJ|BOMBA INJ|INJECAO/, 'Injeção'], [/RADIADOR|ARREFEC|BOMBA D.?AGUA|VALVULA TERMOST|RESERVATORIO DE AGUA/, 'Arrefecimento'],
  [/AR CONDICIONADO|CLIMATIZ|EVAPORADOR|CONDENSADOR/, 'Climatização'], [/TURBO|CABECOTE|BIELA|PISTAO|VIRABREQUIM|MOTOR(?! DE PARTIDA| ELETR)/, 'Motor'],
  [/ELETRIC|BATERIA|LAMPADA|ALTERNADOR|MOTOR DE PARTIDA|FAROL|LANTERNA|CHICOTE|FUSIVEL|RELE|SENSOR/, 'Elétrica'],
  [/AMORTEC|SUSPENS|MOLA|FEIXE|BUCHA|BALANCIM|TIRANTE/, 'Suspensão'], [/DIRECAO|TERMINAL DE DIR|BARRA DE DIR|CAIXA DE DIR/, 'Direção'],
  [/ESCAPAMENTO|SILENCIOSO|CATALISADOR/, 'Escapamento'], [/PARABRISA|PARA-BRISA|VIDRO|RETROVISOR|ESPELHO/, 'Vidros'],
  [/HIDRAUL/, 'Hidráulico'], [/PNEUMAT|SECADOR|VALVULA DE AR|AR COMPRIMIDO|CUICA/, 'Pneumático'],
  [/FUNILARIA/, 'Funilaria'], [/PINTURA|TINTA/, 'Pintura'], [/SOLDA/, 'Solda'], [/TELEMETR|RASTREAD/, 'Telemetria'],
  [/OLEO|LUBRIFIC|GRAXA|ADITIVO|ENGRAXADEIRA/, 'Lubrificação'], [/FILTRO/, 'Preventiva'], [/REVISAO|PREVENTIV/, 'Preventiva'],
  [/PNEU|RODIZIO|BORRACHAR/, 'Rodagem'], [/LAVAGEM|LAVACAO/, 'Lavação'], [/FERRAMENTA|CHAVE |ESTOPA|LUVA/, 'Ferramentas']
];
const PNEU = [[/RECAP/, 'Recapagens'], [/RODIZIO/, 'Rodízio'], [/VULCAN/, 'Vulcanização'], [/MANCHAO/, 'Manchão'], [/VALVULA/, 'Válvula'], [/CAMARA/, 'Câmara'],
  [/ALINHAM/, 'Alinhamento'], [/BALANCE/, 'Balanceamento'], [/DESCARTE/, 'Descarte'], [/REPARO|CONSERTO/, 'Reparo'], [/BORRACH|TROCAR PNEU/, 'Borracharia']];
export function grupoSug(conta, conjunto, produto, familia) {
  const t = NK([conjunto, produto].join(' '));
  if (conta === 'Pneus Novos') return 'Pneus Novos';
  if (conta === 'Recapagens e Outros Serviços') { for (const [re, g] of PNEU) if (re.test(t)) return g; return 'Recapagens'; }
  if (conta === 'Lavação de Veículos') return 'Lavação';
  if (conta === 'Contratos de Manutenção Fabricante') return 'Contrato';
  if (conta === 'Materiais e Ferramentas de Oficina') return 'Ferramentas';
  for (const [re, g] of REGRAS) if (re.test(t)) return g;
  if (conta === 'Manutenção de Carrocerias') return 'Carroceria';
  if (/LUBRIFICANTE/.test(NK(familia))) return 'Lubrificação';
  return 'Diversos';
}

const d10 = s => s ? String(s).slice(0, 10) : null;
/* RC AINDA SEM OC (Renan, 23/12/2026: "RCs mesmo sem aprovação já aparecem na carta?"): a API manda a RC sem projeto e sem
   conta até a OC sair. O projeto vem da placa (a requisição mais nova dela que já tem projeto; senão o cadastro de Ativos do
   Ginfo) e a conta, do que o mesmo produto, a família e o conjunto costumam receber; sem histórico, Manutenção de Veículos.
   conta_financ fica vazia: é o sinal de conta sugerida. Quando a OC sai, projeto e conta passam a ser os do Benner. */
const maisComum = m => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
export function aprende(brutos, ativos = {}) {
  const pl = new Map(), co = new Map();
  const soma = (k, c) => { if (!k) return; if (!co.has(k)) co.set(k, new Map()); const m = co.get(k); m.set(c, (m.get(c) || 0) + 1); };
  for (const r of brutos) {
    const p = merc(r.placa), d = String(r.data_inclusao_req_pai || '');
    if (p && r.nome_projeto && unidadeDe(r.nome_projeto) && (!pl.has(p) || pl.get(p).d < d)) pl.set(p, { d, nv3: r.nome_projeto });
    if (r.nome_conta_financ && contaDe(r.nome_conta_financ)) { const c = contaDe(r.nome_conta_financ);
      soma('p|' + NK(r.nome_prod_req), c); soma('f|' + NK(r.nome_familia_prod_req), c); soma('c|' + NK(r.desc_conjunto), c); }
  }
  const doAtivo = (p, sig) => { const g = NK(ativos[p]); if (!g || g === 'FRETEIRO') return null; const b = sig === 'UDC' ? 'GRL' : sig;
    const pj = b === 'ANG' ? 'DISTRIBUIÇÃO URBANA' : /VAN/.test(g) ? 'ROTA (VAN)' : g === 'AS' || /AUTO/.test(g) ? 'AUTO SERVIÇO' : /ARMAZ|APOIO/.test(g) ? 'APOIO' : /LATA|INSUMO/.test(g) ? 'INSUMOS' : /EMPURR/.test(g) ? 'EMPURRADA' : /ROTA/.test(g) ? 'ROTA' : null;
    return pj ? `${pj} - ${b}` : null; };
  return r => {
    const p = merc(r.placa), nv3 = (pl.get(p) || {}).nv3 || doAtivo(p, FIL[r.handle_filial]);
    const t = k => k.length > 2 && co.has(k) ? maisComum(co.get(k)) : null;
    return { nv3, conta: t('p|' + NK(r.nome_prod_req)) || t('f|' + NK(r.nome_familia_prod_req)) || t('c|' + NK(r.desc_conjunto)) || 'Manutenção de Veículos e Equip.' };
  };
}
// o item da API → a linha de req_api_item (null = fica fora; o motivo em por)
export function itemDe(r, por, sug) {
  const fora = m => { por[m] = (por[m] || 0) + 1; return null; };
  if (/^(CANCELADA|RECUSADA)$/.test(NK(r.status_req)) || NK(r.status_req_pai) === 'CANCELADA') return fora('cancelada ou recusada');
  // encerrada à mão sem OC: a RC acabou sem compra, nunca vai ter NF (Renan, 28/12/2026: "Pode tirar as encerradas manualmente")
  if (NK(r.status_req) === 'ENCERRADA MANUALMENTE' && !r.num_oc) return fora('encerrada à mão sem OC');
  const semOC = !r.num_oc && !r.nome_projeto, sg = semOC && sug ? sug(r) : null, nv3 = r.nome_projeto || (sg && sg.nv3) || null;
  const u = unidadeDe(nv3); if (!u) return fora(nv3 ? 'projeto fora da operação' : 'sem projeto');
  const conta = contaDe(r.nome_conta_financ) || (sg && !r.nome_conta_financ ? sg.conta : null); if (!conta) return fora('conta fora do pacote');
  const dnf = d10(r.dt_entrada_receb_fisico_pai), drc = d10(r.data_inclusao_req_pai);
  const valor_oc = r.val_tt_item_oc != null ? +r.val_tt_item_oc : null;
  return {
    handle_req: +r.handle_req, unidade: u.unidade, handle_filial: r.handle_filial != null ? +r.handle_filial : null,
    projeto: u.projeto, projeto_nv3: nv3, vigencia: (dnf || drc || '').slice(0, 7), conta, conta_financ: r.nome_conta_financ || null,
    rc: r.num_req_pai != null ? String(r.num_req_pai) : null, data_rc: drc, status_rc: r.status_req_pai || null, status_item: r.status_req || null,
    placa: r.placa || null, placa_m: r.placa ? merc(r.placa) : null, conjunto: r.desc_conjunto || null, produto: r.nome_prod_item_oc || r.nome_prod_req || null,
    familia: r.nome_familia_prod_req || null, qtd: r.qtd_item_oc != null ? +r.qtd_item_oc : (r.qtd_item_req != null ? +r.qtd_item_req : null),
    valor_req: r.val_item_req != null ? +r.val_item_req : null, oc: r.num_oc != null ? String(r.num_oc) : null, data_oc: d10(r.dt_oc), status_oc: r.status_oc || null,
    fornecedor: r.nome_fornec || null, valor_oc, nf: r.doc_receb_fisico ? String(r.doc_receb_fisico) : null, data_nf: dnf, data_nf_emissao: d10(r.dt_emissao_receb_fisico_pai),
    grupo_sug: grupoSug(conta, r.desc_conjunto, r.nome_prod_item_oc || r.nome_prod_req, r.nome_familia_prod_req)
  };
}
// a mesma RC repetida (NF em partes ou linha dobrada pelo join): uma linha, a da entrada mais nova
export function dedup(itens) {
  const m = new Map();
  for (const x of itens) { const a = m.get(x.handle_req); if (!a || String(x.data_nf || '') > String(a.data_nf || '')) m.set(x.handle_req, x); }
  return [...m.values()];
}

// ── execução ──
async function main() {
  if (!KEY && !ARQ) { log('sem GEM_SUPABASE_SERVICE_KEY'); process.exit(1); }
  const H = { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json' };
  const rpc = async (fn, args) => { const r = await fetch(SB + '/rest/v1/rpc/' + fn, { method: 'POST', headers: H, body: JSON.stringify(args), signal: AbortSignal.timeout(300000) }); const t = await r.text(); if (!r.ok) throw new Error(`${fn} HTTP ${r.status}: ${t.slice(0, 200)}`); return t ? JSON.parse(t) : null; };
  const hoje = new Date(Date.now() - 3 * 3600e3), ini = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - (MESES - 1), 1));
  const DE = ini.toISOString().slice(0, 10), ATE = hoje.toISOString().slice(0, 10);
  log(`janela das RCs: ${DE} a ${ATE} (${MESES} meses) · ${SECO ? 'ensaio' : 'gravando'}${ARQ ? ' · arquivos locais' : ''}`);

  let TOKEN = null;
  if (!ARQ) {
    const lg = await rpc('dre_api', { p_metodo: 'POST', p_caminho: '/api/v1/auth/login', p_cabecalhos: {}, p_corpo: '{"username":"{{USER}}","password":"{{PASS}}"}', p_tipo: 'application/json' });
    try { const j = JSON.parse(lg.corpo); TOKEN = j.access_token || j.token; } catch {}
    log(`login: HTTP ${lg && lg.status} · ${TOKEN ? 'token ok' : 'SEM TOKEN'}`); if (!TOKEN) process.exit(1);
  }
  async function busca(fil) {
    if (ARQ) { const fs2 = fs.readdirSync(ARQ).filter(f => new RegExp(`^req-\\d+-${fil}\\.json$`).test(f)); if (!fs2.length) return null;
      return fs2.flatMap(f => { const j = JSON.parse(fs.readFileSync(ARQ + '/' + f, 'utf8')); return Array.isArray(j) ? j : (j.items || []); }); }
    for (let t = 1; t <= 3; t++) {
      const t0 = Date.now();
      const id = await rpc('dre_api_pede', { p_caminho: `/api/v1/benner/requisicoes-frota?data_inicial=${DE}&data_final=${ATE}&handle_filial=${fil}`, p_token: TOKEN, p_timeout_ms: 600000 });
      let r = null; while (Date.now() - t0 < 660000) { await new Promise(o => setTimeout(o, 3000)); r = await rpc('dre_api_resposta', { p_id: id }); if (r) break; }
      if (r && r.status === 200) { try { const j = JSON.parse(r.corpo); return Array.isArray(j) ? j : (j.items || []); } catch { log(`  ${FIL[fil]}: resposta não é JSON`); return null; } }
      log(`  ${FIL[fil]}: tentativa ${t} ${r ? 'HTTP ' + r.status : 'sem resposta'} em ${Math.round((Date.now() - t0) / 1000)} s`);
    }
    return null;
  }

  const ok = [], falhou = [], por = {}; let lidos = 0, itens = []; const bruto = [];
  const brutos = [], sit = {};   // situação da RC × tem OC × entra na Carta (só contagens)
  for (const fil of Object.keys(FIL)) {
    const a = await busca(fil);
    if (!a) { falhou.push(FIL[fil]); continue; }
    ok.push(+fil); lidos += a.length; a.forEach(r => { r.__fil = +fil; });
    if (process.env.REQ_DIAG) a.forEach(r => { const t = {}; const x = itemDe(r, t); bruto.push({ rc: r.num_req_pai, motivo: x ? 'entra' : Object.keys(t)[0], proj: r.nome_projeto || '', conta: r.nome_conta_financ || '', r }); });
    brutos.push(...a);
  }
  // cadastro de Ativos do Ginfo: placa → projeto (só para a RC sem OC de placa sem histórico)
  const ativos = {};
  if (KEY) try { const r = await fetch(`${SB}/rest/v1/ginfo_snapshot?select=data&chave=eq.ativos`, { headers: H }), j = await r.json(); ((j[0] || {}).data || []).forEach(x => { if (x.Placa) ativos[merc(x.Placa)] = x.Projeto; }); } catch (e) { log('Ativos do Ginfo sem resposta: ' + e.message); }
  // a RC sem OC entra (projeto pela placa, conta sugerida); ensaio de 28/12/2026: 282 itens. REQ_SEMOC=0 desliga
  const sug = process.env.REQ_SEMOC === '0' ? null : aprende(brutos, ativos);
  for (const fil of ok) {
    const a = brutos.filter(r => r.__fil === fil);
    const xs = a.map(r => itemDe(r, por, sug)).filter(Boolean);
    a.forEach(r => { const m = {}, x = itemDe(r, m, sug), k = [r.status_req_pai || '(vazio)', r.status_req || '(vazio)', r.num_oc ? 'com OC' : 'sem OC', x ? 'entra' : Object.keys(m)[0]].join(' / '); sit[k] = (sit[k] || 0) + 1; });
    log(`  ${FIL[fil]}: ${a.length} itens na API · ${xs.length} entram`);
    itens.push(...xs);
  }
  itens = dedup(itens);
  const porU = {}; itens.forEach(x => { const k = x.unidade + ' ' + x.vigencia; porU[k] = (porU[k] || 0) + 1; });
  log(`lidos ${lidos} · entram ${itens.length} (sem repetição) · fora: ${Object.entries(por).map(([k, v]) => `${k} ${v}`).join(' · ') || 'nada'}`);
  log(`sem OC (projeto pela placa e conta sugerida): ${itens.filter(x => !x.oc).length} · com NF: ${itens.filter(x => x.nf).length} · sem NF: ${itens.filter(x => !x.nf).length} · sem placa: ${itens.filter(x => !x.placa).length}`);
  log('por unidade e mês: ' + Object.keys(porU).sort().map(k => `${k} ${porU[k]}`).join(' · '));
  log('situação da RC / do item / OC / na Carta: ' + Object.entries(sit).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(' | '));
  if (falhou.length) log(`::warning::filiais sem resposta: ${falhou.join(', ')}`);
  if (process.env.REQ_DIAG && KEY) await diag(H, DE, itens, bruto);
  if (SECO || ARQ) { log('ensaio: nada gravado'); return; }

  // sem a tabela no banco (SQL ainda não rodado): avisa e não falha o passo do DRE API Robot
  const tem = await fetch(`${SB}/rest/v1/req_api_item?select=handle_req&limit=1`, { headers: H });
  if (!tem.ok) { const t = await tem.text(); if (tem.status === 404 || /PGRST205|does not exist/.test(t)) { log('::warning::req_api_item não existe no banco: rodar scripts/req-api.sql'); return; } }
  const agora = new Date().toISOString(); itens.forEach(x => { x.carregado_em = agora; });
  let grav = 0;
  for (let i = 0; i < itens.length; i += 500) {
    const r = await fetch(`${SB}/rest/v1/req_api_item?on_conflict=handle_req`, { method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(itens.slice(i, i + 500)) });
    if (!r.ok) { const t = await r.text(); log(`::error::req_api_item não gravou: HTTP ${r.status} ${t.slice(0, 200)}`); await fetch(`${SB}/rest/v1/req_api_carga`, { method: 'POST', headers: H, body: JSON.stringify({ de: DE, ate: ATE, filiais: ok.length, itens: itens.length, gravados: grav, erro: `HTTP ${r.status}` }) }); process.exit(1); }
    grav += Math.min(500, itens.length - i);
  }
  // o que estava no banco na janela, nas filiais que responderam, e não veio mais: sai
  const vivos = new Set(itens.map(x => x.handle_req)); let apagados = 0;
  if (ok.length) {
    const velhos = [];
    for (let off = 0; ; off += 1000) {
      const r = await fetch(`${SB}/rest/v1/req_api_item?select=handle_req&handle_filial=in.(${ok.join(',')})&data_rc=gte.${DE}&data_rc=lte.${ATE}&order=handle_req&offset=${off}&limit=1000`, { headers: H });
      const p = r.ok ? await r.json() : []; velhos.push(...p.map(x => +x.handle_req)); if (p.length < 1000) break;
    }
    const sai = velhos.filter(h => !vivos.has(h));
    for (let i = 0; i < sai.length; i += 200) {
      const r = await fetch(`${SB}/rest/v1/req_api_item?handle_req=in.(${sai.slice(i, i + 200).join(',')})`, { method: 'DELETE', headers: H });
      if (r.ok) apagados += Math.min(200, sai.length - i);
    }
  }
  await fetch(`${SB}/rest/v1/req_api_carga`, { method: 'POST', headers: H, body: JSON.stringify({ de: DE, ate: ATE, filiais: ok.length, itens: itens.length, gravados: grav, erro: falhou.length ? 'sem resposta: ' + falhou.join(', ') : null }) });
  log(`gravados ${grav} · saíram ${apagados} (canceladas ou fora da régua desde a última rodada)`);
}
// REQ_DIAG=1: por que as RCs lançadas na Carta não entram (só contagens e % do valor no log)
async function diag(H, DE, itens, bruto) {
  const N = x => String(x == null ? '' : x).replace(/\D/g, '').replace(/^0+/, '');
  const car = [];
  for (let off = 0; ; off += 1000) {
    const r = await fetch(`${SB}/rest/v1/carta_custos?select=unidade,vigencia,rc,valor,origem,conta,projeto&origem=is.null&vigencia=gte.${DE.slice(0, 7)}&order=id&offset=${off}&limit=1000`, { headers: H });
    const p = r.ok ? await r.json() : []; car.push(...p); if (p.length < 1000) break;
  }
  const entra = new Set(itens.map(x => N(x.rc))), por = new Map();
  bruto.forEach(b => { const k = N(b.rc); if (!k) return; const a = por.get(k) || []; a.push(b); por.set(k, a); });
  const T = {}, det = {}; let tv = 0;
  for (const r of car) {
    const k = N(r.rc), v = +r.valor || 0; tv += v;
    let m;
    if (!k) m = 'Carta sem número de RC (N/A)';
    else if (entra.has(k)) m = 'entra';
    else if (!por.has(k)) m = 'RC não veio da API (fora da janela ou outra filial)';
    else { const ms = [...new Set(por.get(k).map(b => b.motivo))]; m = 'na API, mas ' + ms.join(' + ');
      por.get(k).forEach(b => { if (b.motivo !== 'entra') { const d = b.motivo + ' · ' + (b.motivo === 'conta fora do pacote' ? b.conta : b.proj); det[d] = (det[d] || 0) + 1; } }); }
    T[m] = T[m] || { n: 0, v: 0 }; T[m].n++; T[m].v += v;
  }
  log(`diagnóstico: ${car.length} linhas manuais da Carta desde ${DE.slice(0, 7)}`);
  Object.entries(T).sort((a, b) => b[1].v - a[1].v).forEach(([m, o]) => log(`  ${m}: ${o.n} linhas · ${Math.round(o.v / tv * 100)}% do valor`));
  log('  detalhe das que a API tem e ficaram fora: ' + Object.entries(det).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${k} ${v}`).join(' | '));
  // o que os itens SEM PROJETO que casam com a Carta trazem (só contagens)
  const sp = bruto.filter(b => b.motivo === 'sem projeto' && car.some(c => N(c.rc) === N(b.rc)));
  const cnt = f => sp.filter(b => f(b.r)).length, top = f => Object.entries(sp.reduce((a, b) => { const k = f(b.r) || '(vazio)'; a[k] = (a[k] || 0) + 1; return a; }, {})).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, v]) => k + ' ' + v).join(' · ');
  log(`  sem projeto que casam com a Carta: ${sp.length} itens · com OC ${cnt(r => r.num_oc)} · com NF ${cnt(r => r.doc_receb_fisico)} · com conta ${cnt(r => r.nome_conta_financ)} · com centro de custo ${cnt(r => r.desc_centro_custo)} · com placa ${cnt(r => r.placa)} · com handle_projeto ${cnt(r => r.handle_projeto)}`);
  log(`    status RC/item/OC: ${top(r => [r.status_req_pai, r.status_req, r.status_oc].join('/'))}`);
  log(`    tipo de movimento: ${top(r => r.nome_tipo_mov)} · filial: ${top(r => FIL[r.handle_filial])}`);
  const naCarta = new Set(car.map(r => N(r.rc)).filter(Boolean)), so = itens.filter(x => x.nf && !naCarta.has(N(x.rc)));
  log(`  API com NF que não está na Carta: ${new Set(so.map(x => N(x.rc))).size} RCs · por conta ${Object.entries(so.reduce((a, x) => { a[x.conta] = (a[x.conta] || 0) + 1; return a; }, {})).map(([k, v]) => k + ' ' + v).join(' · ')}`);
}
if (process.argv[1] && /req-api-robot\.mjs$/.test(process.argv[1])) await main();
