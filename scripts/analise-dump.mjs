// ============================================================
// DUMP CIFRADO PARA ANÁLISE (só leitura)
//
// Lê do banco o que a análise do Freightech precisa cruzar e grava em
// /tmp/analise-dump/*.ndjson.gz, uma linha JSON por registro:
//   ft-<CANAL>   — ft_linha inteira do canal ({t,v,l,u,p,d}), com os rótulos
//                  de cada tabela × vigência em ft-layout
//   sh-<slug>    — as abas do Sheets no banco (DRE Frota, Receita, Dispersão
//                  de km, Km/L, R$/L), com os rótulos de sh_base.colunas
//   tb-<tabela>  — tabelas do portal (dispersao_km, balanco_massa) e os
//                  Ativos do Ginfo
// O workflow cifra tudo com a chave PÚBLICA de scripts/analise-dump.pub.pem
// antes de publicar (o repositório é público): só quem tem a chave privada lê.
// Nada vai para o log além de contagens.
// ============================================================
import fs from 'node:fs';
import zlib from 'node:zlib';

const SB_URL = 'https://lozwipoeacpvplgkrxkq.supabase.co';
const KEY = process.env.GEM_SUPABASE_SERVICE_KEY;
if (!KEY) { console.error('GEM_SUPABASE_SERVICE_KEY ausente'); process.exit(1); }
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
const OUT = process.env.DUMP_DIR || '/tmp/analise-dump';
fs.mkdirSync(OUT, { recursive: true });
// DUMP_SO=dre (input `so` do workflow): só as três abas do DRE (Frota, Receita,
// EBITDA), para conferir um export do ERP sem carregar o Freightech inteiro.
const SO = (process.env.DUMP_SO || '').trim().toLowerCase();
const SO_DRE = SO === 'dre';
// DUMP_SO=km: só o que explica o km remunerado mês a mês (Dispersão de km da aba e
// do banco, placas e viagens, balanço de massa, DRE Frota, Km/L e o FT de ago/26 em diante)
const SO_KM = SO === 'km';
// DUMP_SO=comb: as tabelas de combustível do FT desde 2025 (preço pago, ANP e preço
// com crédito de imposto), o DRE Frota do banco e o balanço de massa, para medir o
// crédito de imposto que o FT desconta no diesel
const SO_COMB = SO === 'comb';
// DUMP_SO=mix: o cadastro de caminhão e van da Rota e do AS em 2026 (ativo, Km/L e
// modelo por placa e quinzena), o Resumo, o Km/L automático, a Dispersão e o DRE Frota,
// para medir quanto a escolha das placas ativas mexeu no Km/L remunerado
const SO_MIX = SO === 'mix';
// DUMP_SO=manut: os lançamentos de manutenção por placa (aba Manutenção), o cadastro
// das vans no FT (Van e ResumoVan, todas as quinzenas), o Km/L e os Ativos do Ginfo,
// para montar o R$/km de manutenção das vans pela idade do veículo
const SO_MANUT = SO === 'manut';
const FT_MIX = ['Caminhao', 'Van', 'CaminhaoAS', 'Resumo', 'ResumoVan', 'ResumoAS', 'ParametrosGeraisRota', 'CombustivelRota', 'CombustivelListaAS'];
const FT_COMB = ['CombustivelEmpurrada', 'CombustivelInsumos', 'CombustivelRota', 'CombustivelListaAS', 'Combustivel', 'CombustivelAS'];
console.log('recorte:', SO || 'tudo');
// DUMP_SO=ginfo: só as exportações do Ginfo (ginfo_snapshot inteiro: CIFV, stress test,
// preventivas, OS…), para montar tabelas por unidade com os dados do Gestão à Vista
if (SO === 'ginfo') {
  const g = await tudo('ginfo_snapshot', 'chave');
  grava('ginfo', g.map(r => ({ chave: r.chave, updated_at: r.updated_at, data: r.data })));
  process.exit(0);
}

// DUMP_SO=bm: o hodômetro atual por chassi, para o balanço de massa do contrato Mercedes (Renan, 30/11/2026):
// o cadastro de caminhão e cavalo do FT de out/26 em diante (chassi × placa), os abastecimentos do ERP e das
// APIs desde set/26 (hodômetro por placa e dia) e os Ativos do Ginfo
if (SO === 'bm') {
  const lay = await tudo('ft_layout', 'canal,tabela,vigencia', '&ano=eq.2026&mes=gte.10&tabela=in.(CavaloEmpurrada,CavaloInsumos,Caminhao,CaminhaoAS,Van)');
  grava('ft-layout', lay.map(({ canal, tabela, vigencia, ano, mes, quinzena, colunas, linhas }) => ({ canal, tabela, vigencia, ano, mes, quinzena, colunas, linhas })));
  const partes = [];
  await emParalelo(lay, 6, async l => {
    const f = `&canal=eq.${encodeURIComponent(l.canal)}&tabela=eq.${encodeURIComponent(l.tabela)}&vigencia=eq.${encodeURIComponent(l.vigencia)}`;
    (await tudo('ft_linha', 'linha', f)).forEach(r => partes.push({ c: l.canal, t: r.tabela, v: r.vigencia, u: r.unidade, p: r.placa, d: r.dados }));
  });
  grava('ft-cad', partes);
  for (const [t, o, f] of [['erp_abastecimentos', 'data,ordem_servico', '&data=gte.2026-01-01'], ['abast_api', 'dia', '&dia=gte.2026-01-01']]) {
    try { grava(`tb-${t}`, await tudo(t, o, f)); } catch (e) { console.log(`${t}: falhou (${e.message})`); }
  }
  try { const [gs] = await rest('ginfo_snapshot?chave=eq.ativos&select=data,updated_at'); grava('tb-ginfo-ativos', [{ _updated_at: gs.updated_at }, ...gs.data]); } catch (e) { console.log(`ativos: falhou (${e.message})`); }
  process.exit(0);
}

// DUMP_SO=erp: os abastecimentos do ERP inteiros (todas as colunas, encerradas ou não) desde
// 2025, para a memória de cálculo do crédito de PIS/COFINS do diesel × reforma tributária
if (SO === 'erp') {
  grava('tb-erp_abastecimentos', await tudo('erp_abastecimentos', 'data,ordem_servico', '&data=gte.2025-01-01', '*'));
  process.exit(0);
}

// DUMP_SO=book: o texto do Book do Operador do FT (registros e anexos, sem os arquivos), para citar as regras
if (SO === 'book') {
  grava('tb-ft_book', await tudo('ft_book', 'uuid', '', 'uuid,titulo,categoria,texto,atualizado_em'));
  grava('tb-ft_book_anexo', await tudo('ft_book_anexo', 'id_storage', '', 'id_storage,registro,nome,tipo,texto'));
  process.exit(0);
}

// DUMP_SO=vw: o contrato de manutenção VW por placa (Renan, 02/12/2026, e-mail das cartas de reajuste):
// a fatura da VW por chassi desde 2025, o contrato da Carta, o que o FT paga de manutenção por placa
// (Caminhao, CaminhaoAS, Van, Resumo, ResumoAS, ResumoVan, as tabelas de manutenção) desde 2025 e o DRE Frota
if (SO === 'vw') {
  const FT_VW = ['Caminhao', 'CaminhaoAS', 'Van', 'Resumo', 'ResumoAS', 'ResumoVan', 'ManutencaoBid', 'ManutencaoBidAS', 'ManutencaoCavalo', 'ManutencaoCavaloAS'];
  const lay = [...await tudo('ft_layout', 'canal,tabela,vigencia', `&ano=gte.2025&tabela=in.(${FT_VW.join(',')})`),
    ...await tudo('ft_layout', 'canal,tabela,vigencia', `&ano=gte.2025&tabela=ilike.*anutenc*&tabela=not.in.(${FT_VW.join(',')})`)];
  grava('ft-layout', lay.map(({ canal, tabela, vigencia, ano, mes, quinzena, colunas, linhas }) => ({ canal, tabela, vigencia, ano, mes, quinzena, colunas, linhas })));
  const partes = [];
  await emParalelo(lay, 8, async l => {
    const f = `&canal=eq.${encodeURIComponent(l.canal)}&tabela=eq.${encodeURIComponent(l.tabela)}&vigencia=eq.${encodeURIComponent(l.vigencia)}`;
    (await tudo('ft_linha', 'linha', f)).forEach(r => partes.push({ c: l.canal, t: r.tabela, v: r.vigencia, u: r.unidade, p: r.placa, d: r.dados }));
  });
  grava('ft-vw', partes);
  for (const [t, o, f] of [['vw_contrato_km', 'vigencia,contrato,chassi', ''], ['contratos_placa', 'placa', ''], ['custo_vigencia_mv', 'placa', '&vig_km=gte.2025-01'], ['ca_dre_frota', 'vigencia,linha', '']]) {
    try { grava(`tb-${t}`, await tudo(t, o, f)); } catch (e) { console.log(`${t}: falhou (${e.message})`); }
  }
  try { const [gs] = await rest('ginfo_snapshot?chave=eq.ativos&select=data,updated_at'); grava('tb-ginfo-ativos', [{ _updated_at: gs.updated_at }, ...gs.data]); } catch (e) { console.log(`ativos: falhou (${e.message})`); }
  process.exit(0);
}

// DUMP_SO=carencia: a carência de manutenção por placa no FT (Renan, 03/12/2026: "levantamento de todos os ativos, T1 e T2,
// que possuem plano… entrada, período de carência, fim, meses zerados, km rodado após carência, R$/km pago, impacto"):
// o cadastro de Caminhão, Caminhão AS, Van e Cavalos (Empurrada e Insumos) e os Resumos desde 2024, o contrato por placa,
// a fatura por placa (custo_vigencia_mv) e o km por placa do consumo automático
if (SO === 'carencia') {
  const FT_C = ['Caminhao', 'CaminhaoAS', 'Van', 'Resumo', 'ResumoAS', 'ResumoVan', 'CavaloEmpurrada', 'CavaloInsumos', 'ParametroManutencaoEmpurrada', 'ParametroManutencaoInsumos'];
  const lay = await tudo('ft_layout', 'canal,tabela,vigencia', `&ano=gte.2024&tabela=in.(${FT_C.join(',')})`);
  grava('ft-layout', lay.map(({ canal, tabela, vigencia, ano, mes, quinzena, colunas, linhas }) => ({ canal, tabela, vigencia, ano, mes, quinzena, colunas, linhas })));
  const partes = [];
  await emParalelo(lay, 8, async l => {
    const f = `&canal=eq.${encodeURIComponent(l.canal)}&tabela=eq.${encodeURIComponent(l.tabela)}&vigencia=eq.${encodeURIComponent(l.vigencia)}`;
    (await tudo('ft_linha', 'linha', f)).forEach(r => partes.push({ c: l.canal, t: r.tabela, v: r.vigencia, u: r.unidade, p: r.placa, d: r.dados }));
  });
  grava('ft-car', partes);
  for (const [t, o, f] of [['contratos_placa', 'placa', ''], ['custo_vigencia_mv', 'placa', '&vig_km=gte.2024-01'], ['ca_consumo_km_litro', 'linha', ''], ['sh_consumo_km_litro', 'linha', '']]) {
    try { grava(`tb-${t}`, await tudo(t, o, f)); } catch (e) { console.log(`${t}: falhou (${e.message})`); }
  }
  try { const [gs] = await rest('ginfo_snapshot?chave=eq.ativos&select=data,updated_at'); grava('tb-ginfo-ativos', [{ _updated_at: gs.updated_at }, ...gs.data]); } catch (e) { console.log(`ativos: falhou (${e.message})`); }
  process.exit(0);
}

// DUMP_SO=pneuft: as tabelas de pneu do FT e o cadastro de equipamento, só na última vigência de cada tabela
// (Renan, 29/12/2026: tabela Unidade · Projeto · Medida · Tipo · Pneu novo · Recapagem · Vida útil, em Excel)
if (SO === 'pneuft') {
  const todos = await tudo('ft_layout', 'canal,tabela,vigencia', '&ano=gte.2026&mes=gte.10');
  const quer = l => !/^FORMULA/.test(l.tabela) && (/pneu/i.test(l.tabela) || /^(Caminhao|CaminhaoAS|Van|CavaloEmpurrada|CavaloInsumos|CarretaEmpurrada|CarretaInsumos|Cavalo|Carreta)$/.test(l.tabela) || /ParametrosGerais/i.test(l.tabela));
  const ult = {};
  for (const l of todos.filter(quer)) { const k = l.canal + '|' + l.tabela, o = l.ano * 100 + l.mes * 10 + (l.quinzena || 1); if (!ult[k] || o > ult[k].o) ult[k] = { o, l }; }
  const lay = Object.values(ult).map(x => x.l);
  grava('ft-layout', lay.map(({ canal, tabela, tabela_nome, vigencia, ano, mes, quinzena, colunas, linhas }) => ({ canal, tabela, tabela_nome, vigencia, ano, mes, quinzena, colunas, linhas })));
  const partes = [];
  await emParalelo(lay, 6, async l => {
    const f = `&canal=eq.${encodeURIComponent(l.canal)}&tabela=eq.${encodeURIComponent(l.tabela)}&vigencia=eq.${encodeURIComponent(l.vigencia)}`;
    (await tudo('ft_linha', 'linha', f)).forEach(r => partes.push({ c: l.canal, t: r.tabela, v: r.vigencia, u: r.unidade, p: r.placa, d: r.dados }));
  });
  grava('ft-pneu', partes);
  process.exit(0);
}

// DUMP_SO=dreger: o DRE da Bússola importado (dre_gerencial) de out/26 em diante, para conferir o DRE da API da TI
if (SO === 'dreger') {
  const g = await tudo('dre_gerencial', 'id', '&ano=eq.2026&mes=gte.10');
  grava('dre-gerencial', g.map(({ id, arquivo, updated_by, ...r }) => r));
  // o balancete da API da TI dos mesmos meses (conta × projeto × filial), para achar em que conta do razão mora uma estrutura
  try { const c = await tudo('dre_api_conta', 'id', '&ano=eq.2026&mes=gte.10'); grava('dre-api-conta', c.map(({ id, carregado_em, ...r }) => r)); } catch (e) { console.log(`dre_api_conta: falhou (${e.message})`); }
  process.exit(0);
}

// DUMP_SO=usuarios: os usuários ativos do portal (nome, e-mail, situação, unidade e perfil), para montar convite de
// reunião no Outlook (Renan, 28/12/2026). Sai cifrado; o log só mostra a contagem.
if (SO === 'usuarios') {
  grava('tb-user_approvals', await tudo('user_approvals', 'user_id', '', 'user_id,name,email,status'));
  try { grava('tb-fca_profiles', await tudo('fca_profiles', 'user_id', '', 'user_id,unidade,is_admin,cargo,time_frota')); }
  catch (e) { grava('tb-fca_profiles', await tudo('fca_profiles', 'user_id', '', 'user_id,unidade,is_admin')); }
  process.exit(0);
}

// DUMP_SO=plano: o que está salvo no Plano de Trabalho (plano_trabalho), para conferir o conteúdo antes de mexer nos slides
if (SO === 'plano') {
  const g = await tudo('plano_trabalho', 'chave');
  grava('plano-trabalho', g.map(({ chave, valor, updated_at }) => ({ chave, valor, updated_at })));
  process.exit(0);
}

// DUMP_SO=cgr: o consumo remunerado do CDD Rio de Janeiro (Renan, 02/12/2026, e-mail do limpa-pauta do
// Km/L benchmark): o cadastro de caminhão do FT da unidade desde 2024 (Km/L da placa, benchmark, perda por
// ano, fator região), o Resumo e o combustível do FT, o Km/L da aba e o automático, os abastecimentos do
// ERP da unidade e o DRE Frota
// DUMP_SO=carta: os lançamentos da Carta de Custos (2026), para comparar com as requisições de frota da API da TI
// (Renan, 17/12/2026: "Agora vamos para a API Requisições")
if (SO === 'carta') {
  try { grava('tb-carta_custos', await tudo('carta_custos', 'id', '&vigencia=gte.2026-01')); } catch (e) { console.log(`carta_custos: falhou (${e.message})`); }
  try { grava('tb-ginfo-ativos', await tudo('ginfo_snapshot', 'chave', '&chave=eq.ativos')); } catch (e) { console.log(`ativos: falhou (${e.message})`); }
  process.exit(0);
}
if (SO === 'lavagem') {
  // planilha de lavagem por unidade (Renan, 17/12/2026): razão (fornecedor), DRE (total), Carta e FT (lavagem paga)
  for (const [t, o, f] of [['ca_manutencao', 'linha', ''], ['ca_dre_frota', 'vigencia,linha', ''],
    ['carta_custos', 'id', '&vigencia=gte.2026-01&conta=ilike.*Lava*'], ['manut_api_linha', 'vigencia', '']]) {
    try { grava('tb-' + t, await tudo(t, o, f)); } catch (e) { console.log(`${t}: falhou (${e.message})`); }
  }
  process.exit(0);
}
if (SO === 'cgr') {
  const FT_CGR = ['Caminhao', 'CaminhaoAS', 'Van', 'Resumo', 'ResumoAS', 'ResumoVan', 'CombustivelRota', 'CombustivelListaAS'];
  const lay = await tudo('ft_layout', 'canal,tabela,vigencia', `&ano=gte.2024&tabela=in.(${FT_CGR.join(',')})`);
  grava('ft-layout', lay.map(({ canal, tabela, vigencia, ano, mes, quinzena, colunas, linhas }) => ({ canal, tabela, vigencia, ano, mes, quinzena, colunas, linhas })));
  const partes = [];
  await emParalelo(lay, 8, async l => {
    const f = `&canal=eq.${encodeURIComponent(l.canal)}&tabela=eq.${encodeURIComponent(l.tabela)}&vigencia=eq.${encodeURIComponent(l.vigencia)}&unidade=ilike.*RIO*`;
    (await tudo('ft_linha', 'linha', f)).forEach(r => partes.push({ c: l.canal, t: r.tabela, v: r.vigencia, u: r.unidade, p: r.placa, d: r.dados }));
  });
  grava('ft-cgr', partes);
  for (const [t, o, f] of [['sh_consumo_km_litro', 'linha', ''], ['ca_consumo_km_litro', 'linha', ''], ['sh_consumo_rs_litro', 'linha', ''],
    ['erp_abastecimentos', 'data,ordem_servico', '&data=gte.2025-01-01&projeto=ilike.*CGR*'], ['ca_dre_frota', 'vigencia,linha', ''], ['abast_api', 'dia', '&unidade=eq.CGR']]) {
    try { grava(`tb-${t}`, await tudo(t, o, f)); } catch (e) { console.log(`${t}: falhou (${e.message})`); }
  }
  process.exit(0);
}

async function rest(q) {
  for (let t = 1; ; t++) {
    const r = await fetch(`${SB_URL}/rest/v1/${q}`, { headers: H });
    if (r.ok) return r.json();
    if (t >= 4 || r.status < 500) throw new Error(`${r.status} ${q.split('?')[0]} ${(await r.text()).slice(0, 160)}`);
    await new Promise(x => setTimeout(x, 3000 * t));
  }
}
async function tudo(tabela, order, filtro = '', sel = '*') {
  const out = [];
  for (let off = 0; ; off += 1000) {
    const p = await rest(`${tabela}?select=${sel}${filtro}&order=${order}&offset=${off}&limit=1000`);
    out.push(...p);
    if (p.length < 1000) break;
  }
  return out;
}
function grava(nome, linhas) {
  const gz = zlib.gzipSync(linhas.map(x => JSON.stringify(x)).join('\n') + '\n', { level: 9 });
  fs.writeFileSync(`${OUT}/${nome}.ndjson.gz`, gz);
  console.log(`${nome}: ${linhas.length} registro(s) · ${(gz.length / 1048576).toFixed(1)} MB`);
}
async function emParalelo(itens, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < itens.length) { const k = i++; await fn(itens[k], k); } }));
}

// ── 1) Freightech ──
const layout = SO_DRE ? [] : SO_MANUT ? await tudo('ft_layout', 'canal,tabela,vigencia', '&canal=eq.ROTA&tabela=in.(Van,ResumoVan)')
  : false ? [] : await tudo('ft_layout', 'canal,tabela,vigencia', SO_KM ? '&ano=eq.2026&mes=gte.8'
  : SO_COMB ? `&ano=gte.2025&tabela=in.(${FT_COMB.join(',')})`
  : SO_MIX ? `&ano=eq.2026&canal=in.(ROTA,AS)&tabela=in.(${FT_MIX.join(',')})` : '');
if (!SO_DRE)
grava('ft-layout', layout.map(({ canal, tabela, vigencia, tabela_nome, ano, mes, quinzena, colunas, linhas, carregado_em }) =>
  ({ canal, tabela, vigencia, tabela_nome, ano, mes, quinzena, colunas, linhas, carregado_em })));
const canais = [...new Set(layout.map(x => x.canal))];
for (const canal of canais) {
  const ls = layout.filter(x => x.canal === canal);
  const partes = new Array(ls.length);
  await emParalelo(ls, 8, async (l, k) => {
    const f = `&canal=eq.${encodeURIComponent(canal)}&tabela=eq.${encodeURIComponent(l.tabela)}&vigencia=eq.${encodeURIComponent(l.vigencia)}`;
    const rows = await tudo('ft_linha', 'linha', f);
    partes[k] = rows.map(r => ({ t: r.tabela, v: r.vigencia, l: r.linha, u: r.unidade, p: r.placa, d: r.dados }));
  });
  grava(`ft-${canal}`, partes.flat());
}

// ── 2) abas do Sheets no banco ──
const SLUGS = SO_MANUT ? ['manutencao', 'consumo_km_litro']
  : SO_DRE ? ['dre_frota', 'dre_receita', 'dre_ebitda']
  : SO_KM ? ['dre_frota', 'dispersao_km', 'consumo_km_litro']
  : SO_COMB ? ['dre_frota']
  : SO_MIX ? ['dre_frota', 'dispersao_km', 'consumo_km_litro']
  : ['dre_frota', 'dre_receita', 'dre_ebitda', 'dispersao_km', 'consumo_km_litro', 'consumo_rs_litro', 'consumo_rem_modelo'];
for (const slug of SLUGS) {
  try {
    const [b] = await rest(`sh_base?select=slug,colunas,linhas,carregado_em,erro&slug=eq.${slug}`);
    const rows = await tudo(`sh_${slug}`, 'linha.asc');
    grava(`sh-${slug}`, [{ _base: b }, ...rows]);
  } catch (e) { console.log(`sh_${slug}: falhou (${e.message})`); }
}

// ── 3) tabelas do portal ──
if (SO_DRE) { console.log('só o DRE: Freightech e tabelas do portal ficaram fora'); process.exit(0); }
if (SO_MANUT) {
  try { grava('tb-ginfo-ativos', await tudo('ginfo_snapshot', 'chave', '&chave=eq.ativos')); } catch (e) { console.log(`ativos: falhou (${e.message})`); }
  console.log('recorte manut: o resto ficou fora'); process.exit(0);
}
if (SO_MIX) {
  for (const [t, o] of [['dispersao_km', 'vigencia,unidade,projeto'], ['balanco_massa', 'vigencia,unidade,projeto,conta'], ['ca_dre_frota', 'vigencia,linha'],
    ['ca_consumo_km_litro', 'vigencia,linha'], ['consumo_auto_base', 'slug']]) {
    try { grava(`tb-${t}`, await tudo(t, o)); } catch (e) { console.log(`${t}: falhou (${e.message})`); }
  }
  console.log('recorte mix: o resto ficou fora'); process.exit(0);
}
if (SO_COMB) {
  for (const [t, o] of [['balanco_massa', 'vigencia,unidade,projeto,conta'], ['ca_dre_frota', 'vigencia,linha']]) {
    try { grava(`tb-${t}`, await tudo(t, o)); } catch (e) { console.log(`${t}: falhou (${e.message})`); }
  }
  console.log('recorte comb: o resto ficou fora'); process.exit(0);
}
if (SO_KM) {
  for (const [t, o] of [['dispersao_km', 'vigencia'], ['dispersao_placa', 'vigencia'], ['dispersao_placa_viagem', 'vigencia'], ['balanco_massa', 'vigencia'],
    ['consumo_auto_base', 'slug'], ['ca_dre_frota', 'linha'], ['ca_consumo_km_litro', 'linha'], ['remun_viagem', 'vigencia']]) {
    try { grava(`tb-${t}`, await tudo(t, o)); } catch (e) { console.log(`${t}: falhou (${e.message})`); }
  }
  console.log('recorte km: o resto ficou fora'); process.exit(0);
}
for (const [t, o] of [['dispersao_km', 'vigencia'], ['balanco_massa', 'vigencia'], ['dispersao_placa_viagem', 'vigencia']]) {
  try { grava(`tb-${t}`, await tudo(t, o)); } catch (e) { console.log(`${t}: falhou (${e.message})`); }
}
// o que a VW cobra por placa, o contrato por placa da Carta, o diesel que pagamos
// (ERP, só encerradas) e as paradas por placa, para cruzar com o FT em 2026
const EXTRA = [
  ['vw_contrato_km', 'vigencia,contrato,chassi', '&vigencia=gte.2025-01', 'contrato,vigencia,chassi,placa,km_anterior,km_atual,faixa,km_rodado,valor'],
  ['custo_vigencia_mv', 'placa', '&vig_km=gte.2025-01', '*'],
  ['erp_abastecimentos', 'data,ordem_servico', '&encerrada=eq.S&data=gte.2025-01-01', 'data,placa,filial,projeto_os,litros,valor,tipo_combustivel'],
  ['indisponibilidade', 'data_parada', '&or=(data_retorno.is.null,data_retorno.gte.2025-12-01)', 'unidade,projeto,placa,modelo,grupo,local_manutencao,data_parada,previsao_retorno,data_retorno,status'],
  ['pneu_preco', 'medida', '', '*'],
];
for (const [t, o, f, s] of EXTRA) {
  try { grava(`tb-${t}`, await tudo(t, o, f, s)); } catch (e) { console.log(`${t}: falhou (${e.message})`); }
}
try {
  const [gs] = await rest('ginfo_snapshot?chave=eq.ativos&select=data,updated_at');
  grava('tb-ginfo-ativos', [{ _updated_at: gs.updated_at }, ...gs.data]);
} catch (e) { console.log(`ginfo ativos: falhou (${e.message})`); }
