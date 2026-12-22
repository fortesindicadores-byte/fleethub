// DRE realizado pela API da TI (Benner, /api/v1/benner/lancamentos-dre): do balancete
// contábil (conta × projeto × mês) para as três abas do portal (Frota, Receita Líquida,
// EBITDA), no mesmo recorte do export DRE Gerencial da Bússola.
// Conferido contra o export de nov/26 (12/2026):
//   Frota: 278 de 278 casas ao centavo (out/26: 271 de 271)
//   Receita Líquida: 50 de 50 projetos
//   EBITDA (499): 50 de 50 projetos · EBITDA AJUSTADO (350): 49 de 50 (CGR: ajuste
//   manual da Bússola na reclamatória trabalhista, que não existe na contabilidade)
// Funções puras: o robô (dre-api-robot.mjs) e o teste usam as mesmas.

// conta contábil (estrutura) → código e nome da conta gerencial de frota
export const FROTA = {
  '4.1.02.02.001': '170', '4.1.02.02.015': '171', '4.1.02.02.002': '173', '4.1.02.02.016': '174',
  '4.1.02.02.003': '176', '4.1.02.02.019': '176', '4.1.02.02.014': '176', '4.1.02.02.020': '176',
  '4.1.02.02.021': '176', '4.1.02.02.022': '176', '4.1.02.02.023': '176', '4.1.02.02.004': '177',
  '4.1.02.02.024': '178', '4.1.02.02.008': '180', '4.1.02.02.007': '181', '4.1.02.02.005': '183',
  '4.1.02.02.009': '185', '4.1.02.02.010': '186', '4.1.02.02.026': '186', '5.2.01.03.009': '398',
  '6.1.01.01.010': '572', '6.1.01.01.011': '572',
};
export const NOME = {
  '170': 'Combustíveis', '171': 'Arla', '173': 'Pneus Novos', '174': 'Recapagens e Outros Serviços',
  '176': 'Manutenção de Veículos e Equipamentos', '177': 'Manutenção de Carrocerias',
  '178': 'Contratos de Manutenção Fabricante', '180': 'Personalização e Padronização de Veículos',
  '181': 'Lavação de Veículos', '183': 'Materiais e Ferramentas de Oficina',
  '185': 'Seguro de Veículos e Equipamentos', '186': 'IPVA e Licenciamento de Veículos',
  '398': 'Estorno de ICMS não Aproveitado', '572': 'ICMS Crédito Presumido',
  '31': '( = ) Receita Líquida', '350': '( = ) EBITDA',
};

// Receita Líquida (31) = grupo 3 + perdas com emissões errôneas
export const ehReceita = e => e.startsWith('3.') || e === '4.1.04.01.026';

// EBITDA (499) = grupos 3 a 6 menos o que a Bússola põe abaixo dele
export const FORA_EBITDA = [
  '4.1.03',          // depreciações e amortizações (351)
  '5.2.01.01', '5.2.01.02',   // resultado financeiro (368)
  '5.2.01.03.008',   // despesa não dedutível de IR (399)
  '4.1.02.01.023',   // aluguel de equipamentos do grupo (412)
  '6.1.01.01.008',   // venda de sucata (407/408)
  '6.1.01.01.050', '6.1.01.01.051', '6.1.01.01.052',   // PIS/COFINS/ICMS sobre outras receitas
];
// EBITDA AJUSTADO (350) = 499 sem as contingências de períodos anteriores (493)
export const FORA_AJUSTADO = ['4.1.04.01.005'];   // reclamatória trabalhista

const fora = (e, lista) => lista.some(p => e === p || e.startsWith(p + '.'));
export const ehEbitda = (e, ajustado = true) =>
  '3456'.includes(e[0]) && !fora(e, FORA_EBITDA) && !(ajustado && fora(e, FORA_AJUSTADO));

// Rateio gerencial da Bússola: o projeto "RATEIOS GERENCIAIS - CRP" junta sistemas e
// comunicação de dados, e a Bússola reparte por peso fixo de projeto (iguais em out e nov/26).
// Sistemas divide por 1.332,75 (o peso de toda a empresa); comunicação por ~1.627.
export const RATEIO_PROJ = /^RATEIOS GERENCIAIS/i;
export const RATEIO_CONTA = { '4.1.02.04.028': 1332.75, '4.1.02.04.009': 1627 };
export const PESO = {
  'ROTA - CGR': 169.5, 'EMPURRADA - PIR': 85.5, 'ROTA - GRL': 80, 'ROTA - CBA': 75.5, 'APOIO - CBA': 64.5,
  'ROTA - MCC': 51, 'ROTA - FLP': 45, 'ROTA - BLC': 41, 'ROTA - PLT': 39.5, 'DISTRIBUIÇÃO URBANA - ANG': 31,
  'ROTA - NFR': 27, 'ROTA - RON': 24.5, 'APOIO - GRL': 23.5, 'AUTO SERVIÇO - CGR': 22, 'APOIO - FLP': 18,
  'APOIO - PLT': 15, 'EMPURRADA - MCC': 13.5, 'INSUMOS - PIR': 11.5, 'APOIO - BLC': 11.5, 'APOIO - RON': 11,
  'APOIO - NFR': 8.5, 'EMPURRADA - CBA': 7.5, 'AUTO SERVIÇO - FLP': 6, 'AUTO SERVIÇO - BLC': 2, 'AUTO SERVIÇO - CBA': 1,
};

// handle → NÍVEL 3. Vale o de-para da Bússola (dre_gerencial: ela junta os projetos
// inativos, como "ADMINISTRATIVO T2 - CBA (INATIVO)", no projeto da operação); fora dele,
// o nome da API, menos os inativos (sem o de-para não há como saber para onde vão).
export function projetosDe(apiProj, bussola) {
  const m = {};
  for (const p of apiProj) if (!/\(INATIVO\)/i.test(p.nome)) m[String(p.id)] = p.nome;
  for (const r of bussola) if (r.handle_projeto && r.projeto) m[String(r.handle_projeto)] = r.projeto;
  return m;
}

export const up = s => String(s || '').trim().toUpperCase().replace(/\s+/g, ' ');
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const r2 = v => Math.round(v * 100) / 100;

// itens: os do lancamentos-dre (um mês). projetos: {handle → nome}. unidadeDe: {NÍVEL 3 → unidade}
// (só entram os projetos que as abas conhecem). Devolve as linhas das três abas + o resumo.
export function monta(itens, projetos, unidadeDe, { ajustado = true } = {}) {
  const nomeDe = h => up(projetos[String(h)] || '');
  const ac = new Map();   // aba|nível 3|cod → valor
  const pool = {};
  let semProj = 0;
  const soma = (aba, n3, cod, v) => { const k = aba + '|' + n3 + '|' + cod; ac.set(k, (ac.get(k) || 0) + v); };
  for (const x of itens) {
    if (x.cenario && !/realizado/i.test(x.cenario)) continue;
    const e = String(x.estrutura_balancete_conta || '');
    const v = Number(String(x.valor).replace(',', '.')) || 0;
    if (!v) continue;
    const n3 = nomeDe(x.handle_projeto);
    if (!n3) { semProj++; continue; }
    if (RATEIO_PROJ.test(n3)) { if (RATEIO_CONTA[e]) pool[e] = (pool[e] || 0) + v; continue; }
    if (FROTA[e]) soma('dre_frota', n3, FROTA[e], v);
    if (ehReceita(e)) soma('dre_receita', n3, '31', v);
    if (ehEbitda(e, ajustado)) soma('dre_ebitda', n3, '350', v);
  }
  for (const [e, den] of Object.entries(RATEIO_CONTA)) {
    const p = pool[e] || 0;
    if (!p) continue;
    for (const [n3, w] of Object.entries(PESO)) soma('dre_ebitda', n3, '350', p * w / den);
  }
  const linhas = [];
  const fora = new Set();
  for (const [k, v] of ac) {
    const [aba, n3, cod] = k.split('|');
    const un = unidadeDe[n3];
    if (!un) { fora.add(n3); continue; }
    if (Math.abs(v) < 0.005) continue;
    linhas.push({ aba, nivel_3: n3, unidade: un, cod_dre: cod, conta_gerencial: NOME[cod], realizado: r2(v) });
  }
  return { linhas, pool, semProj, fora: [...fora].sort() };
}

// ── Indicadores do Painel de Metas da Diretoria (Renan, 22/12/2026) ──────────────────────
// As abas-fonte do workbook Metas Diretor são o export da Bússola por estrutura:
//   Resultado Operacional = ( = ) EBITDA (499), realizado; a meta é o REMUNERADO da mesma estrutura
//   Perdas Operacionais   = ( - ) Perdas Operacionais (237), realizado; a meta é o realizado do ano anterior
// A 237 no balancete (medido em out e nov/26 contra o export, estrutura a estrutura, em proporção):
//   vales físico e financeiro · avarias com a carga · sinistros (com o reembolso de sinistros) ·
//   perdas com estoque · perdas operacionais · multas de trânsito e outras multas.
// Ficam FORA: reclamatória trabalhista (.005, contingências), provisão para processos (.017, estrutura 555),
// emissões errôneas (.026, é dedução da receita) e multas e juros sobre impostos.
export const PERDAS = new Set([
  '4.1.04.01.003', '4.1.04.01.004',                                    // 241 vales físico e financeiro
  '4.1.04.01.001', '4.1.04.01.002', '4.1.04.01.034', '4.1.04.01.011', '6.1.01.01.005',   // 246 sinistros e avarias
  '4.1.04.01.009', '4.1.04.01.019', '4.1.04.01.020', '4.1.04.01.021', '4.1.04.01.022', '4.1.04.01.023',
  '4.1.04.01.024', '4.1.04.01.025', '4.1.04.01.030', '4.1.04.01.032',  // 250 perda com estoque
  '4.1.04.01.006', '4.1.02.02.025', '6.1.01.02.013',                   // 251 perdas operacionais
  '5.2.01.03.002', '5.2.01.03.011',                                    // 490 multas de trânsito · 492 outras multas
]);
// → { ebitda: Map(NÍVEL 3 → realizado da 499), perdas: Map(NÍVEL 3 → realizado da 237) }, no recorte das abas
export function indicadoresDir(itens, projetos, unidadeDe) {
  const eb = new Map(monta(itens, projetos, unidadeDe, { ajustado: false }).linhas.filter(l => l.aba === 'dre_ebitda').map(l => [l.nivel_3, l.realizado]));
  const pe = new Map();
  for (const x of itens) {
    if (x.cenario && !/realizado/i.test(x.cenario)) continue;
    const e = String(x.estrutura_balancete_conta || '');
    if (!PERDAS.has(e)) continue;
    const v = Number(String(x.valor).replace(',', '.')) || 0;
    const n3 = up(projetos[String(x.handle_projeto)] || '');
    if (!v || !n3 || !unidadeDe[n3]) continue;
    pe.set(n3, (pe.get(n3) || 0) + v);
  }
  return { ebitda: eb, perdas: pe };
}

export const vigDe = (ano, mes) => String(mes).padStart(2, '0') + '/' + ano;
export const mesPt = m => MES[m - 1];
