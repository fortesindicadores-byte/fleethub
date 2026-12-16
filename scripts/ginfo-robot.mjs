// ============================================================================
// Robô Ginfo (Power BI) — coleta automática para o Farol
// Roda no GitHub Actions (.github/workflows/ginfo-robot.yml), com Playwright.
//
// Modos (env GINFO_MODE): login · mapa (reconhecimento do portal) · run
//   login  (padrão) → só valida o login e salva screenshots em ./ginfo-artifacts/
//   run             → login + exporta os visuais de ABAS e grava no Supabase
//
// Env (Secrets no repositório):
//   GINFO_USER / GINFO_PASS      credenciais do bi.ginfo.app.br
//   GINFO_URL                    (opcional) URL de entrada/login — default abaixo
//   GEM_SUPABASE_SERVICE_KEY     service_role do projeto do portal (só p/ escrever)
//
// As ABAS são preenchidas conforme o mapeamento (aba a aba com o Renan):
//   { chave:'stress-test', url:'https://bi.ginfo.app.br/bi/<id>?...', visual:'<título do visual>' }
// A exportação usa o menu "..." → "Exportar dados" do próprio Power BI
// (baixa o xlsx completo do visual — a tabela na tela é virtualizada).
// ============================================================================
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const MODE  = (process.env.GINFO_MODE || 'login').trim();
const USER  = (process.env.GINFO_USER || '').trim();
const PASS  = (process.env.GINFO_PASS || '').trim();
const ENTRY = (process.env.GINFO_URL  || 'https://bi.ginfo.app.br/login').trim();
const EMPRESA = (process.env.GINFO_EMPRESA || 'CONLOG').trim();   // o login exige selecionar a Empresa
const SB_URL = 'https://lozwipoeacpvplgkrxkq.supabase.co';
const SB_KEY = (process.env.GEM_SUPABASE_SERVICE_KEY || '').trim();

/* ── conferência (não muda o run diário) ──────────────────────────────────
   GINFO_ABA  roda só uma chave (ex.: checklist-031120)
   GINFO_MES  força o mês do slicer (ex.: julho) — para usar um mês conhecido
              como CONTROLE: se o mês de controle traz o número esperado pelo
              mesmo caminho, a mecânica está boa e o mês magro é real.
   GINFO_DRY  não grava no Supabase; só imprime o resumo do que veio.
   O resumo NUNCA imprime coluna de pessoa (o repositório é público).        */
const SO_ABA    = (process.env.GINFO_ABA || '').trim();
const MES_FORCA = (process.env.GINFO_MES || '').trim();
const DRY       = process.env.GINFO_DRY === '1';
const COL_PESSOA = /motorista|mecânico|mecanico|avaliador|placa|chassis|condutor|nome/i;

// ── ABAS DO GINFO (preencher conforme o mapeamento aba a aba) ──
// chave = linha em ginfo_snapshot · url = deep-link do relatório · visual = título do
// visual (opcional; sem título, o robô exporta a PRIMEIRA tabela da página).
// Regra: o dado fica SÓ no Supabase — o arquivo baixado é apagado após gravar.
const MES_LBL = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MES_FULL = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesSlicer = d => MES_LBL[d.getMonth()] + '-' + String(d.getFullYear()).slice(2);   // ex.: 'Jul-26'
// até o 3º dia ÚTIL do mês (seg–sex)? — corte do Checklist/OS crítica
function ateTerceiroDiaUtil(d) {
  let uteis = 0;
  for (let dia = 1; dia <= d.getDate(); dia++) {
    const w = new Date(d.getFullYear(), d.getMonth(), dia).getDay();
    if (w >= 1 && w <= 5) uteis++;
  }
  return uteis <= 3;
}
const ABAS = [
  // 1.1 DOCUMENTOS → drill-through "Detalhes Veículos" → tabela = base ATIVOS
  // (Filial | Projeto | Placa | Marca | Modelo | Tipo Veículo | Estado | Ano Fabricação)
  { chave: 'ativos', reportId: '99029b42-f690-451b-95b1-9fad2c9b670d',
    menu: ['FROTA', '1.1 - DOCUMENTOS'], drill: { card: 'VEÍCULOS', item: 'Detalhes Veículos' } },
  // 1.1 DOCUMENTOS → a página principal (sem o drill dos veículos), para a
  // visão Documentos do Gestão à Vista (Renan, 19/10/2026). `mapear` = ainda
  // em reconhecimento pelo modo `tabelas`: fica FORA do run diário até a
  // tabela certa ser escolhida (rodar só ela com GINFO_ABA=documentos).
  { chave: 'documentos', reportId: '99029b42-f690-451b-95b1-9fad2c9b670d',
    menu: ['FROTA', '1.1 - DOCUMENTOS'], mapear: true, opcional: true,
    sondaDrill: ['VENCIDOS', 'VENCENDO 30 DIAS', 'DOC. PENDENTE', 'CONFORMES'] },
  // TELAS QUE O ROBÔ AINDA NÃO BUSCAVA (Renan, 16/12/2026: "O que a sonda ainda não busca, faça entrar e buscar.
  // É a mesma lógica de todos outros indicadores"): 1.4 Resíduos, 2.1 Indisp. Manut. Veículos e 2.4 MTBF e MTTR.
  // `mapear` = em reconhecimento pelo modo `tabelas` (fora do run diário até a tabela certa ser escolhida).
  { chave: 'residuos', menu: ['FROTA', '1.4 - RESÍDUOS'], mapear: true, opcional: true },
  { chave: 'indisp-manut', menu: ['FROTA', '2.1 - INDISP. MANUT. VEÍCULOS'], mapear: true, opcional: true },
  // 1.4 RESÍDUOS (reportId 847e1eac…): por filial, a situação da LO e da AF e os documentos de fornecedor vencidos e a vencer;
  // por filial, MTR · NF · CDF · CDF pendente; e as duas listas de detalhe (documentos de fornecedor e CDF pendente).
  { chave: 'residuos-filial', reportId: '847e1eac-4687-4c23-948c-5c9846c74c9c', menu: ['FROTA', '1.4 - RESÍDUOS'], header: 'Status LO', opcional: true },
  { chave: 'residuos-cdf-filial', reportId: '847e1eac-4687-4c23-948c-5c9846c74c9c', menu: ['FROTA', '1.4 - RESÍDUOS'], headers: ['Filial', 'MTR', 'CDF PENDENTE'], opcional: true },
  { chave: 'residuos-fornecedores', reportId: '847e1eac-4687-4c23-948c-5c9846c74c9c', menu: ['FROTA', '1.4 - RESÍDUOS'], header: 'Aprovado', opcional: true, mapear: true },   // o "..." fica atrás da rolagem do visual: ainda não exporta
  { chave: 'residuos-cdf', reportId: '847e1eac-4687-4c23-948c-5c9846c74c9c', menu: ['FROTA', '1.4 - RESÍDUOS'], header: 'Data Cadastro', opcional: true, mapear: true },
  // 2.1 INDISP. MANUT. VEÍCULOS (reportId 98188cba…, mês atual por padrão): a tabela por filial (Ginfo · Freightech · Indisp. Total ·
  // Indisp. Contratada · % Stress Test · % Telemetria · % Manutenção) e a lista por placa e dia (Horas Manutenção, Dias Sem Telemetria…).
  { chave: 'indisp-manut-filial', reportId: '98188cba-ab03-42f6-89c5-ad7680275db8', menu: ['FROTA', '2.1 - INDISP. MANUT. VEÍCULOS'], headers: ['Filial', 'Freightech Ativo'], opcional: true },
  { chave: 'indisp-manut-placas', reportId: '98188cba-ab03-42f6-89c5-ad7680275db8', menu: ['FROTA', '2.1 - INDISP. MANUT. VEÍCULOS'], header: 'Dias Sem Telemetria', opcional: true },
  { chave: 'mtbf-mttr', menu: ['FROTA', '2.4 - MTBF E MTTR'], mapear: true, opcional: true },
  // 2.4 MTBF E MTTR (reportId 3da3aed9…): por filial e por placa (Executadas · Tempo Indisponível · MTTR · MTBF · Disponibilidade Veículos)
  { chave: 'mtbf-mttr-filial', reportId: '3da3aed9-7def-4ab5-b070-c907ceead10e', menu: ['FROTA', '2.4 - MTBF E MTTR'], headers: ['Filial', 'MTTR Veículos'], opcional: true, mapear: true },
  { chave: 'mtbf-mttr-placas', reportId: '3da3aed9-7def-4ab5-b070-c907ceead10e', menu: ['FROTA', '2.4 - MTBF E MTTR'], headers: ['Placa', 'MTTR Veículos'], opcional: true, mapear: true },
  // STRESS TEST FROTA → tabela detalhada por placa (a de mais colunas da página).
  // Regra de período: até o dia 10, Mês = mês anterior e Quinzena = Segunda.
  // (Do dia 11 em diante: regra a confirmar com o Renan — por ora fica o padrão da página.)
  { chave: 'stress-test-frota', reportId: 'ce4f37f8-1c4c-499f-a80c-3a3ce80594cb',
    menu: ['STRESS TEST', 'STRESS TEST FROTA'],
    slicers: () => {
      const h = new Date();
      if (h.getDate() > 10) return [];
      const ant = new Date(h.getFullYear(), h.getMonth() - 1, 1);
      return [{ campo: 'Mês', valor: mesSlicer(ant) }, { campo: 'Quinzena', valor: 'Segunda' }];
    } },
  // STRESS TEST EMPILHADEIRA → tabela detalhada "Análise Descontos", achada
  // pela coluna "Chassis" (única dela na página — as tabelas por Transportador/
  // Filial não têm; mirar pelo TÍTULO não funciona: o container tem caixa 0x0).
  // Regra de período: até o dia 10, só Mês = mês anterior (não tem slicer de Quinzena).
  { chave: 'stress-test-empilhadeira', reportId: 'd1cead3d-e28a-487b-a1bd-8b72cdd6da55',
    menu: ['STRESS TEST', 'STRESS TEST EMPILHADEIRA'],
    header: 'Chassis',
    slicers: () => {
      const h = new Date();
      if (h.getDate() > 10) return [];
      const ant = new Date(h.getFullYear(), h.getMonth() - 1, 1);
      return [{ campo: 'Mês', valor: mesSlicer(ant) }];
    } },
  // CIVF → última tabela da página (detalhada por veículo: Transportador | Filial
  // Freightech | Veículo | Projeto | Data CIVF | Status | Manutenção | Lavação |
  // Desconto Manutenção | Desconto Lavagem | Desconto Total) = aba CIFV do Farol.
  // Regra de período: até o dia 10, só Mês = mês anterior.
  { chave: 'civf', reportId: '5bd5e3ac-7ebc-4c7b-963e-1c3d20ba4acd',
    menu: ['CIVF', 'CIVF'], ultima: true,
    slicers: () => {
      const h = new Date();
      if (h.getDate() > 10) return [];
      const ant = new Date(h.getFullYear(), h.getMonth() - 1, 1);
      return [{ campo: 'Mês', valor: mesSlicer(ant) }];
    } },
  // 2.2 PREVENTIVAS → 3ª tabela da página (ordem visual, de cima p/ baixo) = aba
  // Preventivas do Farol (colunas E–U; A–D da planilha são fórmulas: Placa
  // Mercosul/Projeto/Unidade = join com a base 'ativos' pela placa; Aderência =
  // regra da planilha — o LEITOR recalcula; o robô grava só o que o Ginfo traz).
  { chave: 'preventivas', menu: ['FROTA', '2.2 - PREVENTIVAS'], indice: 3 },
  // 3.4 PNEUS → tabela de Alinhamentos (Filial | Placa | Próx. Even. | Status |
  // Dias | Documento) — achada pela coluna "Documento" = aba Alinhamentos do Farol.
  { chave: 'alinhamentos', reportId: '3ab8927b-b1c5-4f10-8f36-dad6bb8a8a22',
    menu: ['FROTA', '3.4 - PNEUS'], header: 'Documento' },
  // ADERÊNCIA DE AFERIÇÃO POR PLACA (16/12/2026: GRL de nov/26 saía 49% pelo Prolog, que está incompleto em Guarulhos,
  // e o Ginfo mostra 100%). Botão direito no card ADERÊNCIA AFERIÇÃO → Drill-through → "Detalhes Aderência Pneus": o mesmo
  // detalhe colado à mão na aba Pneus do Frota de Elite (o ano inteiro). Vai para ginfo_snapshot 'pneus-afericao', que o
  // gerot-base usa nos meses que a aba ainda não tem.
  { chave: 'pneus-afericao', reportId: '3ab8927b-b1c5-4f10-8f36-dad6bb8a8a22', menu: ['FROTA', '3.4 - PNEUS'], opcional: true,
    drill: { card: 'ADERÊNCIA AFERIÇÃO', item: 'Detalhes Aderência Pneus' } },
  // reconhecimento da 3.4 PNEUS (16/12/2026): onde mora o detalhe da aferição por placa (o export
  // "detalhes" que hoje é colado à mão na aba Pneus do Frota de Elite). Só o modo tabelas lê.
  { chave: 'pneus-pag', reportId: '3ab8927b-b1c5-4f10-8f36-dad6bb8a8a22', menu: ['FROTA', '3.4 - PNEUS'], mapear: true,
    sondaDrill: ['ADERÊNCIA AFERIÇÃO', 'ADERÊNCIA', 'AFERIÇÃO', 'CALIBRAGEM', 'MILIMETRAGEM'] },
  // 2.4 ORDEM SERVIÇO → botão direito no card "NÃO EXECUTADAS" → Drill-through →
  // "Detalhes Ordem Serviço" → tabela (Nº OS | Data | Status | Filial | Origem |
  // Tipo | Criticidade | SLAs | Segmento | Fornecedor | Mecânico | Motorista |
  // Placa) = aba OS em Aberto do Farol. "Dias em Aberto" (col. A da planilha) é
  // fórmula = AGORA() − Data, mínimo 0 — o leitor recalcula na hora de exibir.
  { chave: 'os-em-aberto', reportId: '81e8f48c-09f2-4bc7-a84e-0718378732c9',
    menu: ['FROTA', '2.4 - ORDEM SERVIÇO'], drill: { card: 'NÃO EXECUTADAS', item: 'Detalhes Ordem Serviço' } },
  // 1.3 ADERÊNCIA FROTA - 031120 → única tabela da página, com o ano todo
  // (Mapa | Data do mapa | Data OS | Início/Fim técnico | Problema | Nº OS |
  // Tipo Checklist | Status | Filial | Motorista | Placa | Tipo Veículo |
  // Projeto). Alimenta o farol NOVO "Checklist" (Saída com OS Crítica do mês).
  // 1.3 ADERÊNCIA FROTA - 031120 → botão direito no card "SAÍDAS COM OS
  // CRÍTICA" → Drill-through → "Detalhes Saídas Com OS Crítica" → na página de
  // detalhe, slicer Mês (nome completo, ex. "julho") → exportar a tabela
  // detalhada (Mapa | Data do mapa | Data OS | Início/Fim técnico | Problema |
  // Nº OS | Tipo Checklist | Status | Filial | Motorista | Placa | Tipo
  // Veículo | Projeto). Regra de período (Renan, 03/08/2026): até o 3º DIA
  // ÚTIL do mês ainda exporta o mês ANTERIOR; depois começa o mês atual.
  // a página principal da 1.3 - ADERÊNCIA FROTA - 031120, só para o modo `tabelas` (Renan, 16/12/2026: o Checklist
  // pode ter saída, retorno e quantidade de anomalias — ver quais cards, tabelas e slicers a página tem)
  { chave: 'checklist-031120-pag', reportId: '76e82774-d5d4-4cda-bb13-65a1a64387ef', mapear: true,
    menu: ['FROTA', '1.3 - ADERÊNCIA FROTA - 031120'] },
  { chave: 'checklist-031120', reportId: '76e82774-d5d4-4cda-bb13-65a1a64387ef',
    menu: ['FROTA', '1.3 - ADERÊNCIA FROTA - 031120'],
    drill: { card: 'SAÍDAS COM OS CRÍTICA', item: 'Detalhes Saídas Com OS Crítica' },
    semMes: 'vazio',             // mês fora da lista do slicer = zero saídas com OS crítica
    slicers: () => {
      const h = new Date();
      const ref = ateTerceiroDiaUtil(h) ? new Date(h.getFullYear(), h.getMonth() - 1, 1) : h;
      return [{ campo: 'Mês', valor: MES_FULL[ref.getMonth()] }];
    } },
  // SEGURANÇA → BLITZ DE SEGURANÇA → tabela "ADERÊNCIA MENSAL POR PLACA"
  // (Placa | Aderência | Nunca Realizado | Não Realizado | Realizado Fora
  // Prazo | Realizado Dentro Prazo | No Prazo | Tempo Médio). Achada pela
  // coluna "Nunca Realizado", que a tabela por Regional do topo da página não
  // tem — mirar por "Placa" ou "Aderência" pegaria a de cima.
  // O export NÃO traz filial: a unidade sai do join com a base 'ativos' pela
  // placa, exatamente como nas Preventivas.
  // Fica OPCIONAL enquanto a coleta não se prova estável: falha dela não
  // derruba as outras sete abas do run diário.
  // A PÁGINA TEM ANO E MÊS (Renan, 10/09/2026: "existe mês e ano..."). Sem
  // eles a tabela vem com o ANO INTEIRO — 555 blitz para 44 placas em Balneário
  // era o acumulado, não o mês. Gestão à Vista é o agora, então a coleta fixa
  // o mês corrente; slicer que não aplica ABORTA, como nas outras abas.
  // A DATA LIMITE ESTÁ NO DRILL (Renan, 10/09/2026: "no relatório tem data
  // limite" · "gere a blitz daqui"): botão direito no card ADERÊNCIA OK →
  // Drill-through → "Detalhes Aderência". A tabela da página principal
  // (Placa + as cinco contagens) não tem vencimento nenhum.
  // O MÊS NÃO CHEGA MAIS AO DRILL (10/11/2026): o Ginfo refez o painel
  // ("DASHBOARD BLITZ DE SEGURANÇA") e o "Detalhes Aderência" passou a herdar
  // só o Ano — com Mês = novembro aplicado e conferido no slicer, o export
  // vinha com o ano inteiro e o rodapé "Ano é 2026 | ds_empresa é CONLOG".
  // Então o robô aplica só o Ano, exporta o ano e guarda as linhas do mês
  // corrente e do anterior pela coluna Período (serial do xlsx, 1º dia do
  // mês); quem escolhe o mês é o leitor do Gestão à Vista (o corrente, ou o
  // anterior enquanto o corrente não tem blitz).
  { chave: 'blitz-seguranca', menu: ['SEGURANÇA', 'BLITZ DE SEGURANÇA'],
    drill: { card: 'ADERÊNCIA OK', item: 'Detalhes Aderência' },
    slicersAntes: true,          // o Ano fica na página principal
    opcional: true,
    slicers: () => [{ campo: 'Ano', valor: String(new Date().getFullYear()) }],
    filtra: linhas => {
      const h = new Date(), ym = d => d.getFullYear() * 100 + d.getMonth() + 1;
      const quer = new Set([ym(h), ym(new Date(h.getFullYear(), h.getMonth() - 1, 1))]);
      const mesDe = v => { if (v == null || v === '') return null; if (typeof v === 'number') { const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5); return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1; }
        const m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/) || String(v).match(/(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return null; return m[3] && m[3].length === 4 ? +m[3] * 100 + +m[2] : +m[1] * 100 + +m[2]; };
      const porMes = {}; linhas.forEach(l => { const k = mesDe(l['Período']); porMes[k] = (porMes[k] || 0) + 1; });
      log('blitz · linhas por Período (AAAAMM):', JSON.stringify(porMes), '· guardando', [...quer].join(' e '));
      return linhas.filter(l => quer.has(mesDe(l['Período'])));
    } },
  // DOCUMENTOS NO FIM DA FILA (10/11/2026): o Ginfo recalcula os painéis às
  // 04:00 BRT ("Horários de atualização 04:00"), a mesma hora em que o pg_cron
  // dispara o robô, e a página 1.1 ainda não tinha desenhado os cards quando
  // ele chegava, 1 min depois do login — "VENCENDO 30 DIAS" não encontrado
  // em todo run das 04:00 desde antes de 21/10, e em 10/11 às 10:03 BRT o
  // mesmo drill trouxe 308 linhas. No fim da fila ele chega ~20 min depois.
  // Os dois drills que a sonda achou (19/10/2026): VENCIDOS e CONFORMES não têm.
  // Alimentam a visão Documentos do Gestão à Vista. "Detalhes Vencimento" herda
  // o filtro do card (Prazo Vencimento = Vencendo 30 Dias).
  { chave: 'documentos-vencimento', reportId: '99029b42-f690-451b-95b1-9fad2c9b670d',
    menu: ['FROTA', '1.1 - DOCUMENTOS'], opcional: true,
    drill: { card: 'VENCENDO 30 DIAS', item: 'Detalhes Vencimento' } },
  { chave: 'documentos-pendentes', reportId: '99029b42-f690-451b-95b1-9fad2c9b670d',
    menu: ['FROTA', '1.1 - DOCUMENTOS'], opcional: true,
    drill: { card: 'DOC. PENDENTE', item: 'Detalhes Documentos Pendentes' } },
];

const ART = 'ginfo-artifacts';
fs.mkdirSync(ART, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
async function shot(page, nome) {
  try { await page.screenshot({ path: path.join(ART, nome + '.png'), fullPage: false }); log('screenshot:', nome); }
  catch (e) { log('screenshot falhou:', nome, e.message); }
}

/* O portal novo (GINFO Analytics, 08/2026) abre cada relatório numa ABA e
   MANTÉM as anteriores vivas no DOM: com duas abertas, os dois iframes do
   Power BI coexistem, cada um com suas tabelas. Varrer todos os frames faria
   o robô exportar a tabela da ABA ERRADA — sem erro nenhum, gravando dado
   trocado no Supabase. Por isso toda busca é restrita ao relatório da aba:
   pelo reportId quando conhecido (é o mesmo GUID dos antigos deep-links),
   senão o último iframe aberto, que é a aba recém-clicada.               */
function framesDaAba(page, aba) {
  const pbi = page.frames().filter(f => /app\.powerbi\.com\/reportEmbed/.test(f.url()));
  let alvo = null;
  if (aba && aba.reportId) alvo = pbi.find(f => f.url().includes(aba.reportId)) || null;
  if (!alvo) alvo = pbi[pbi.length - 1] || null;
  // o mainFrame entra porque menus e flyouts do portal renderizam fora do embed
  return alvo ? [alvo, page.mainFrame()] : page.frames();
}

// procura um locator nos frames da aba atual (o Power BI roda dentro de iframe)
async function emFrames(page, fazer, aba) {
  for (const fr of framesDaAba(page, aba)) {
    try { const r = await fazer(fr); if (r) return r; } catch (e) {}
  }
  return null;
}

// Campo "Empresa": dropdown pesquisável (não é <select> nativo necessariamente).
// Tenta select nativo → senão clica no combobox, digita e escolhe a opção.
async function preencherEmpresa(page) {
  const sel = page.locator('select').first();
  if (await sel.count()) {
    try { await sel.selectOption({ label: EMPRESA }); log('empresa via <select>:', EMPRESA); return true; } catch (e) {}
  }
  const combo = page.locator('[role="combobox"], .select__control, .vs__dropdown-toggle, .v-select, input[placeholder*="mpresa" i], input[aria-autocomplete="list"]').first();
  if (await combo.count()) {
    try {
      await combo.click({ timeout: 8000 });
      await page.keyboard.type(EMPRESA, { delay: 60 });
      await page.waitForTimeout(1500);
      const opt = page.locator(`[role="option"]:has-text("${EMPRESA}"), .select__option:has-text("${EMPRESA}"), li:has-text("${EMPRESA}")`).first();
      if (await opt.count()) await opt.click(); else await page.keyboard.press('Enter');
      log('empresa via combobox:', EMPRESA);
      return true;
    } catch (e) { log('empresa: combobox falhou:', e.message); }
  }
  log('empresa: não achei o campo — confira o screenshot 01-entrada.');
  return false;
}

async function login(page) {
  log('abrindo', ENTRY);
  await page.goto(ENTRY, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  await shot(page, '01-entrada');

  // ordem do form do Ginfo: Empresa (dropdown) → E-mail → Senha → Entrar
  await preencherEmpresa(page);
  const uInp = page.locator('input[type="email"], input[name*="mail" i], input[placeholder*="mail" i]').first();
  const pInp = page.locator('input[type="password"]').first();
  if (!(await pInp.count())) {
    log('não achei campo de senha — talvez já esteja logado (sessão) ou o login seja em outra URL.');
    await shot(page, '02-sem-form');
    return;
  }
  await uInp.fill(USER);
  await pInp.fill(PASS);
  await shot(page, '02-preenchido');
  const btn = page.locator('button:has-text("Entrar"), button[type="submit"], input[type="submit"], button:has-text("Login"), button:has-text("Acessar")').first();
  if (await btn.count()) await btn.click(); else await pInp.press('Enter');
  await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(6000);
  await shot(page, '03-pos-login');
  const url = page.url();
  log('pós-login em:', url);
  if (/\/login/i.test(url)) log('ATENÇÃO: continuamos na tela de login — confira Empresa/usuário/senha nos screenshots.');
}

// Seletores de tabela do Power BI (variam por versão do embed)
const SEL_TABELA = '[role="grid"], [role="table"], .tableEx, [class*="tableEx"], .pivotTable, [class*="pivotTable"]';
// espera a página do Power BI renderizar e acha o alvo (polling de até 60s).
// Modos (na ordem): visual = pelo TÍTULO · header = tabela que tem essa COLUNA ·
// indice = N-ésima tabela na ordem visual (de cima p/ baixo) · padrão = a tabela
// com MAIS COLUNAS (a detalhada da página). Só considera elementos VISÍVEIS —
// o embed mantém visuais fora de tela/ocultos que resolvem no seletor mas não clicam.
async function acharAlvo(page, aba) {
  // lista as TABELAS visíveis pelos [role=grid/table] — 1 elemento por tabela
  // real. (Os <visual-container> do embed têm caixa 0x0 — o conteúdo fica em
  // divs internas — então NÃO servem p/ medir posição/visibilidade.)
  const tabelasVisiveis = async () => {
    const tabs = [];
    for (const fr of framesDaAba(page, aba)) {
      try {
        const grids = fr.locator('[role="grid"], [role="table"]');
        const n = await grids.count();
        for (let i = 0; i < n; i++) {
          const g = grids.nth(i);
          const box = await g.boundingBox().catch(() => null);
          if (!box || box.width < 60 || box.height < 40) continue;   // oculto/decorativo
          if (tabs.some(t => Math.abs(t.x - box.x) < 8 && Math.abs(t.y - box.y) < 8)) continue;
          const cols = await g.locator('[role="columnheader"]').count();
          tabs.push({ fr, v: g, x: box.x, y: box.y, cols });
        }
      } catch (e) {}
    }
    tabs.sort((a, b) => (a.y - b.y) || (a.x - b.x));
    return tabs;
  };
  for (let tent = 0; tent < 12; tent++) {
    if (aba.visual) {
      // preferência: o CONTAINER do visual que tem o título E um grid dentro
      // (hover nele faz o botão "..." aparecer); só depois o título solto.
      const alvo = await emFrames(page, async fr => {
        let v = fr.locator(`visual-container:has([role="grid"]):has-text("${aba.visual}"), visual-container:has([role="table"]):has-text("${aba.visual}")`).filter({ visible: true }).first();
        if (!(await v.count())) v = fr.locator(`visual-container:has-text("${aba.visual}"), [aria-label*="${aba.visual}"], .visualTitle:has-text("${aba.visual}")`).filter({ visible: true }).first();
        return (await v.count()) ? { fr, v } : null;
      }, aba);
      if (alvo) return alvo;
    } else if (aba.ultima) {
      // "última tabela da página" (a detalhada fica embaixo) — espera pelo menos
      // 2 visuais de tabela p/ não pegar o resumo enquanto o resto ainda carrega
      const tabs = await tabelasVisiveis();
      if (tabs.length >= 2) {
        const t = tabs[tabs.length - 1];
        log(`última tabela escolhida (${tabs.length} na página, ${t.cols} colunas)`);
        return t;
      }
    } else if (aba.headers) {
      // a tabela que tem TODAS estas colunas (quando uma coluna só não separa: "Filial" existe em várias tabelas da página)
      const alvo = await emFrames(page, async fr => {
        let g = fr.locator(SEL_TABELA);
        for (const hd of aba.headers) g = g.filter({ has: fr.locator(`[role="columnheader"]:has-text("${hd}")`) });
        g = g.filter({ visible: true }).first();
        return (await g.count()) ? { fr, v: g } : null;
      }, aba);
      if (alvo) { log(`tabela com as colunas ${JSON.stringify(aba.headers)} encontrada`); return alvo; }
    } else if (aba.header) {
      for (const hd of (Array.isArray(aba.header) ? aba.header : [aba.header])) {
        const alvo = await emFrames(page, async fr => {
          const g = fr.locator(SEL_TABELA)
            .filter({ has: fr.locator(`[role="columnheader"]:has-text("${hd}")`) })
            .filter({ visible: true }).first();
          return (await g.count()) ? { fr, v: g } : null;
        }, aba);
        if (alvo) { log(`tabela com a coluna "${hd}" encontrada`); return alvo; }
      }
    } else if (aba.indice) {
      const tabs = await tabelasVisiveis();
      if (tabs.length >= aba.indice) {
        log(`tabela nº ${aba.indice} de ${tabs.length} escolhida (${tabs[aba.indice - 1].cols} colunas)`);
        return tabs[aba.indice - 1];
      }
      if (tabs.length) log(`aguardando: só ${tabs.length} tabela(s) visíveis (preciso de ${aba.indice})`);
    } else {
      const tabs = await tabelasVisiveis();
      if (tabs.length) {
        const best = tabs.reduce((a, b) => (b.cols > a.cols ? b : a));
        log(`tabela escolhida: ${best.cols} coluna(s)`);
        return best;
      }
    }
    await page.waitForTimeout(5000);
  }
  // diagnóstico: o que cada frame contém (sai no log do Actions)
  for (const fr of page.frames()) {
    try {
      const vc = await fr.locator('visual-container, [class*="visualContainer"], [class*="visual-container"]').count();
      const gr = await fr.locator('[role="grid"], [role="table"]').count();
      const rows = await fr.locator('[role="row"]').count();
      log('frame:', (fr.url() || '(sem url)').slice(0, 100), '| visuais:', vc, '| grids:', gr, '| rows:', rows);
    } catch (e) {}
  }
  return null;
}

// aplica um slicer dropdown do Power BI: abre o dropdown do campo e clica no item.
// No PBI, clicar num item de slicer de caixinhas SUBSTITUI a seleção (não soma).
/* O DROPDOWN MAIS PRÓXIMO DO RÓTULO NEM SEMPRE É O CERTO (bug real, 09/2026).
   No Stress Test de Empilhadeira o robô abria um dropdown cujos itens eram
   ["1ª QZ Stress Test"] e concluía que "Ago-26" não existia — o slicer de Mês
   era outro, ao lado. Falhou todo dia desde 04/09 por isso.
   Agora ele tenta TODOS os candidatos do campo, um a um, e fica com o que
   abrir uma lista que realmente tem o valor pedido. É a mesma ideia que o
   elite-robot já usava (candidatosSlicer). */
async function candidatosSlicer(page, campo) {
  const out = [];
  for (const fr of page.frames()) {
    try {
      // 1º o dropdown do PRÓPRIO slicer, pelo cabeçalho dele (.slicer-header-text):
      // ":below(:text(campo))" pegava o vizinho (na Blitz, o "Ano" abria o Função)
      const dono = fr.locator(`.slicer-container:has(.slicer-header-text:text-is("${campo}")) .slicer-dropdown-menu`);
      const d = Math.min(await dono.count(), 2);
      for (let i = 0; i < d; i++) out.push(dono.nth(i));
      const perto = fr.locator(`.slicer-dropdown-menu:below(:text("${campo}"))`);
      const n = Math.min(await perto.count(), 4);
      for (let i = 0; i < n; i++) out.push(perto.nth(i));
      const alt = fr.locator(`[aria-label="${campo}"]`);
      const m = Math.min(await alt.count(), 3);
      for (let i = 0; i < m; i++) out.push(alt.nth(i));
    } catch (e) {}
  }
  return out;
}
/* O POPUP DO SLICER É UMA LISTA VIRTUALIZADA (bug real, 11/2026): o dropdown
   Mês da Blitz abria mostrando janeiro…agosto e "novembro" só existia no DOM
   depois de rolar — o robô concluía "não tem" e abortava todo dia desde 01/11
   (o Checklist idem a partir do 3º dia útil). E a busca do item era global
   (span:text-is), então o "2026" do Ano casava com um rótulo de outro visual,
   o clique cross-filtrava o relatório e o log dizia "aplicado" com o slicer
   ainda em "Todos". Agora: (1) o item é procurado SÓ dentro do popup aberto
   (marcado com data-gem-popup), (2) a lista é rolada até o fim procurando o
   valor, e a caixa de pesquisa do popup, quando existe, é usada antes,
   (3) "aplicado" só depois de o slicer mostrar o valor escolhido.       */
async function popupSlicer(page, perto) {   // perto = {x,y} do dropdown clicado (o popup certo é o mais próximo dele)
  for (const fr of page.frames()) {
    try {
      const info = await fr.evaluate((perto) => {
        const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
        document.querySelectorAll('[data-gem-popup]').forEach(e => e.removeAttribute('data-gem-popup'));
        // prioridade: o popup do slicer → o ancestral rolável de "Selecionar tudo"
        // → .slicerBody com itens. Nunca um listbox genérico: a legenda do
        // gráfico da Blitz tem role="listbox" e itens role="option" (Aderência OK…)
        const html = e => e instanceof HTMLElement && vis(e);
        // sobe no máximo 6 níveis e só aceita caixa baixa (≤ 520 px): subir até o
        // relatório inteiro faria o item ser procurado na página toda de novo
        const rol = e => { let p = e.parentElement; for (let i = 0; p && i < 6; i++, p = p.parentElement) { if (p.scrollHeight > p.clientHeight + 4 && p.getBoundingClientRect().height <= 520) return p; } return null; };
        // O PBI mantém UM popup por slicer; só vale o que tem itens desenhados,
        // e entre vários o mais perto do dropdown que acabou de ser clicado
        // (o 1º da página podia ser um vazio ou o de outro filtro — Stress Test
        // de Frota, 10/11/2026: "itens: []" em todos os candidatos)
        const comItens = e => e.querySelector('.slicerItemContainer, .slicerText, [role="option"]') || /Selecionar tudo|Select all/i.test(e.textContent || '');
        const dist = e => { if (!perto) return 0; const r = e.getBoundingClientRect(); return Math.hypot(r.x - perto.x, r.y - perto.y); };
        let box = [...document.querySelectorAll('.slicer-dropdown-popup')].filter(e => html(e) && comItens(e) && getComputedStyle(e).opacity !== '0')
          .sort((a, b) => dist(a) - dist(b))[0] || null;
        if (!box) {
          const sel = [...document.querySelectorAll('span, div, label')].find(e => html(e) && /^(Selecionar tudo|Select all)$/i.test((e.textContent || '').trim()));
          if (sel) box = rol(sel) || (sel.parentElement && sel.parentElement.parentElement) || sel.parentElement;
        }
        if (!box) box = [...document.querySelectorAll('.slicerBody')].filter(e => html(e) && e.querySelector('.slicerItemContainer, .slicerText'))[0] || null;
        if (!box) return null;
        box.setAttribute('data-gem-popup', '1');
        // quem ROLA de verdade é o .slicerBody de dentro (lista virtualizada do
        // PBI: só o que está na janela + 2 itens existem no DOM); marca ele
        document.querySelectorAll('[data-gem-rola]').forEach(e => e.removeAttribute('data-gem-rola'));
        const rolavel = box.scrollHeight > box.clientHeight + 4 ? box
          : [...box.querySelectorAll('*')].find(e => e instanceof HTMLElement && e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible') || null;
        if (rolavel) rolavel.setAttribute('data-gem-rola', '1');
        const itens = [...box.querySelectorAll('*')].filter(e => vis(e) && !e.children.length && (e.textContent || '').trim())
          .slice(0, 40).map(e => (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30));
        const r = box.getBoundingClientRect();
        return { cls: String(box.className).slice(0, 60), rola: !!rolavel, cx: r.x + r.width / 2, cy: r.y + Math.min(r.height / 2, 120), itens };
      }, perto || null);
      if (info) return { fr, info };
    } catch (e) {}
  }
  return null;
}
async function slicerMostra(page, campo) {   // o que os slicers do campo estão mostrando (restatement), em todos os frames
  const out = [];
  for (const fr of page.frames()) {
    try {
      const r = fr.locator(`.slicer-container:has(.slicer-header-text:text-is("${campo}")) .slicer-restatement`);
      const n = Math.min(await r.count(), 4);
      for (let i = 0; i < n; i++) out.push((await r.nth(i).innerText().catch(() => '')).trim());
    } catch (e) {}
  }
  return out.length ? out : null;   // null = relatório sem esse desenho de slicer (sem conferência)
}
let ULT_ITENS = [];   // itens que o último slicer listou (diagnóstico e a regra do mês ausente)
async function aplicarSlicer(page, campo, valor) {
  // o slicer também pode demorar a aparecer com o portal lento (Blitz, 05/10:
  // "slicer Ano não encontrado" e, na tentativa seguinte, aplicado) — espera
  // até 60 s por ele antes de desistir
  let cands = await candidatosSlicer(page, campo);
  for (let t = 0; t < 12 && !cands.length; t++) { await page.waitForTimeout(5000); cands = await candidatosSlicer(page, campo); }
  if (!cands.length) { log(`slicer "${campo}" não encontrado`); return false; }
  const noPopup = async (fr) => {
    const i = fr.locator(`[data-gem-popup] .slicerItemContainer:has-text("${valor}"), [data-gem-popup] [role="option"]:has-text("${valor}"), [data-gem-popup] :text-is("${valor}")`).filter({ visible: true }).first();
    return (await i.count()) ? i : null;
  };
  let item = null, visto = [];
  for (let c = 0; c < cands.length && !item; c++) {
    let bb = null;
    try { bb = await cands[c].boundingBox(); await cands[c].click({ timeout: 10000 }); } catch (e) { continue; }
    const perto = bb ? { x: bb.x, y: bb.y + bb.height } : null;
    await page.waitForTimeout(2500);   // lista do dropdown pode levar um instante a mais p/ renderizar
    let pop = await popupSlicer(page, perto);
    for (let t = 0; t < 4 && !(pop && pop.info.itens.length); t++) { await page.waitForTimeout(1200); pop = await popupSlicer(page, perto); }
    if (pop) {
      visto = pop.info.itens;
      item = await noPopup(pop.fr);
      const guardaVistos = async () => { const p2 = await popupSlicer(page, perto).catch(() => null); if (p2 && p2.info.itens.length) p2.info.itens.forEach(x => { if (!visto.includes(x)) visto.push(x); }); };
      // caixa de pesquisa do popup, quando o relatório a tem
      if (!item) {
        try {
          const busca = pop.fr.locator('[data-gem-popup] input, .slicer-dropdown-popup input.searchInput, input.searchInput').filter({ visible: true }).first();
          if (await busca.count()) { await busca.fill(valor); await page.waitForTimeout(1500); item = await noPopup(pop.fr); }
        } catch (e) {}
      }
      // lista virtualizada: rola até o fim procurando o item (o scrollTop do
      // elemento rolável; se ele não anda, a roda do mouse sobre o popup)
      for (let r = 0; r < 16 && !item; r++) {
        const fim = await pop.fr.evaluate(() => {
          const b = document.querySelector('[data-gem-rola]') || document.querySelector('[data-gem-popup]'); if (!b) return true;
          const antes = b.scrollTop; b.scrollTop = antes + Math.max(60, b.clientHeight * 0.6); b.dispatchEvent(new Event('scroll', { bubbles: true }));
          return b.scrollTop === antes;
        }).catch(() => true);
        if (fim) { try { await page.mouse.move(pop.info.cx, pop.info.cy); await page.mouse.wheel(0, 120); } catch (e) {} }
        await page.waitForTimeout(700);
        item = await noPopup(pop.fr);
        await guardaVistos();
        if (fim && r >= 3) break;
      }
      if (!item) {
        const itens = (await popupSlicer(page, perto).catch(() => null) || pop).info.itens;
        log(`slicer "${campo}": o candidato ${c + 1} abriu uma lista sem "${valor}" (${pop.info.cls}; itens: ${JSON.stringify(itens.slice(0, 20))})${c + 1 < cands.length ? ' — tentando o próximo' : ''}`);
      }
    } else {
      log(`slicer "${campo}": o candidato ${c + 1} não abriu lista nenhuma${c + 1 < cands.length ? ' — tentando o próximo' : ''}`);
    }
    if (!item) {
      if (DRY) await shot(page, `12-slicer-${campo.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-cand${c + 1}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(800);
    }
  }
  ULT_ITENS = visto.slice();
  if (!item) {
    log(`item "${valor}" do slicer "${campo}" não encontrado em ${cands.length} candidato(s) — itens vistos: ${JSON.stringify(visto.slice(0, 20))}`);
    await page.keyboard.press('Escape');
    return false;
  }
  await item.click();
  await page.waitForTimeout(1500);
  // FECHAR O DROPDOWN DE VERDADE (11/2026): com o popup ainda aberto a seleção
  // fica no slicer (o restatement já diz "novembro") mas não entra no contexto
  // do relatório — o drill-through saiu com o ano inteiro e o rodapé do export
  // só com "Ano é 2026". Escape nem sempre chega ao iframe: fecha também
  // clicando no cabeçalho do próprio slicer e espera o popup sumir.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  const popupAberto = () => emFrames(page, async fr => { const p = fr.locator('.slicer-dropdown-popup').filter({ visible: true }); return (await p.count()) ? true : null; });
  for (let t = 0; t < 4 && await popupAberto(); t++) {
    try {
      const cab = await emFrames(page, async fr => { const h = fr.locator(`.slicer-container:has(.slicer-header-text:text-is("${campo}")) .slicer-header-text`).first(); return (await h.count()) ? h : null; });
      if (cab) await cab.click({ timeout: 3000 }); else await page.mouse.click(5, 5);
    } catch (e) {}
    await page.waitForTimeout(1200);
  }
  if (await popupAberto()) log(`slicer "${campo}": o popup continua aberto depois de fechar`);
  await page.waitForTimeout(4000);       // dá tempo dos visuais recarregarem
  // conferência: algum slicer do campo tem de MOSTRAR o valor (senão foi um
  // clique em outro lugar). Em todos os frames, porque as abas anteriores do
  // portal ficam vivas no DOM com os slicers delas.
  const bate = m => m !== null && m.some(t => t.toLowerCase().includes(valor.toLowerCase()));
  let mostra = await slicerMostra(page, campo);
  for (let t = 0; t < 3 && mostra !== null && !bate(mostra); t++) { await page.waitForTimeout(2000); mostra = await slicerMostra(page, campo); }
  if (mostra !== null && !bate(mostra)) {
    log(`slicer "${campo}": cliquei em "${valor}" mas o slicer mostra ${JSON.stringify(mostra)} — NÃO aplicado`);
    return false;
  }
  log(`slicer "${campo}" = "${valor}" aplicado${mostra !== null ? ` (mostra ${JSON.stringify(mostra)})` : ''}`);
  return true;
}

// O portal é um app Vue: deep-link recarrega o app e ele VOLTA para /bi/inicio.
// Caminho confiável = navegar pelo MENU lateral (seção → item), como um humano.
async function clicarMenu(page, secao, item) {
  if (secao === item) {   // ex.: CIVF > CIVF — expande a seção e clica na 2ª ocorrência
    try { await page.getByText(secao, { exact: true }).first().click({ timeout: 8000 }); await page.waitForTimeout(1200); } catch (e) {}
    await page.getByText(item, { exact: true }).last().click({ timeout: 15000 });
    await page.waitForTimeout(15000);
    return;
  }
  const itemLoc = () => page.getByText(item, { exact: false }).first();
  if (!(await itemLoc().isVisible().catch(() => false))) {
    // sidebar fechada? tenta o botão redondo (hambúrguer) e expande a seção
    if (!(await page.getByText(secao, { exact: true }).first().isVisible().catch(() => false))) {
      try { await page.locator('button').first().click({ timeout: 4000 }); await page.waitForTimeout(1000); } catch (e) {}
    }
    try { await page.getByText(secao, { exact: true }).first().click({ timeout: 8000 }); await page.waitForTimeout(1200); } catch (e) { log('seção', secao, 'não clicável (talvez já aberta)'); }
  }
  try {
    await itemLoc().click({ timeout: 15000 });
  } catch (e) {
    // DIAGNÓSTICO (11/11/2026): depois do reload do portal, "1.1 - DOCUMENTOS"
    // deu Timeout no clique em todas as tentativas, enquanto 1.3, STRESS TEST e
    // SEGURANÇA abriram normalmente pelo mesmo caminho. Antes de chutar, o log
    // diz o que o texto do item casou (quantos, visíveis, onde) e como está a
    // seção; depois tenta de novo com a seção aberta/fechada.
    const todos = page.getByText(item, { exact: false });
    const n = await todos.count().catch(() => 0);
    const det = [];
    for (let i = 0; i < Math.min(n, 6); i++) {
      const el = todos.nth(i);
      const box = await el.boundingBox().catch(() => null);
      det.push({ vis: await el.isVisible().catch(() => false), tag: await el.evaluate(x => x.tagName + (x.className && typeof x.className === 'string' ? '.' + x.className.split(' ')[0] : '')).catch(() => '?'),
                 box: box ? [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)] : null,
                 txt: (await el.innerText().catch(() => '')).trim().slice(0, 60) });
    }
    const secVis = await page.getByText(secao, { exact: true }).first().isVisible().catch(() => false);
    log(`menu "${item}": clique falhou (${e.message.split('\n')[0]}) · ${n} elemento(s) com o texto: ${JSON.stringify(det)} · seção "${secao}" visível: ${secVis}`);
    await shot(page, '09-menu-falhou-' + item.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    // 2ª tentativa: abre/fecha a seção (ela pode ter sido recolhida pelo 1º
    // clique, se já estava aberta depois do reload) e clica o item de novo
    try { await page.getByText(secao, { exact: true }).first().click({ timeout: 8000 }); await page.waitForTimeout(1500); } catch (e2) {}
    if (!(await itemLoc().isVisible().catch(() => false))) {
      try { await page.getByText(secao, { exact: true }).first().click({ timeout: 8000 }); await page.waitForTimeout(1500); } catch (e2) {}
    }
    await itemLoc().click({ timeout: 15000 });
    log(`menu "${item}": abriu na 2ª tentativa`);
  }
  await page.waitForTimeout(15000);           // embed do Power BI carrega
}
// drill-through: botão direito no card → (Drill through/Detalhamento) → página de detalhe
async function drillThrough(page, cardTexto, itemMenu) {
  // o card pode demorar a renderizar → polling de até 2 min. Eram 45 s, e na
  // virada de setembro para outubro o Ginfo ficou lento a ponto de o card do
  // Checklist só aparecer depois disso: de 01 a 05/10 o checklist-031120 falhou
  // em 7 de 9 runs com "card não encontrado", e nos que passaram o filtro de mês
  // sozinho levou 5 minutos. A tela não mudou — faltou paciência.
  // só nos frames do Power BI — o texto do card também existe no menu lateral
  // do portal (ex.: "VEÍCULOS" em "2.1 - INDISP. MANUT. VEÍCULOS") e clicar lá
  // é interceptado pelo iframe do relatório.
  const pbiFrames = () => page.frames().filter(f => /powerbi|reportEmbed/i.test(f.url()));
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // acha o RÓTULO EXATO do card, com caixa (case-sensitive): "NÃO EXECUTADAS"
  // (card) não pode casar com a coluna "Não Executadas" da tabela ao lado.
  let lbl = null;
  for (let t = 0; t < 24 && !lbl; t++) {
    for (const fr of pbiFrames()) {
      try {
        const l = fr.getByText(new RegExp('^\\s*' + escRe(cardTexto) + '\\s*$')).filter({ visible: true }).first();
        if (await l.count()) { lbl = l; break; }
      } catch (e) {}
    }
    if (!lbl) await page.waitForTimeout(5000);
  }
  if (!lbl) {
    // diagnóstico (11/2026, "VENCENDO 30 DIAS" sumiu): os rótulos curtos em caixa
    // alta que a página do Power BI está mostrando — é por aqui que se vê se o
    // card foi renomeado ou se a página nem desenhou
    const rot = new Set();
    for (const fr of pbiFrames()) {
      try {
        const ts = fr.locator('text=/^[A-ZÀ-Ü0-9][A-ZÀ-Ü0-9 .%\\/-]{2,40}$/').filter({ visible: true });
        const n = Math.min(await ts.count(), 60);
        for (let i = 0; i < n; i++) { const t = (await ts.nth(i).innerText().catch(() => '')).trim(); if (t && t === t.toUpperCase()) rot.add(t); }
      } catch (e) {}
    }
    log(`card "${cardTexto}" não encontrado · ${pbiFrames().length} frame(s) do Power BI · rótulos visíveis: ${JSON.stringify([...rot].slice(0, 60))}`);
    throw new Error(`card "${cardTexto}" não encontrado p/ drill-through`);
  }
  const buscarItem = () => emFrames(page, async fr => {
    const i = fr.locator(`[role="menuitem"]:has-text("${itemMenu}"), button:has-text("${itemMenu}"), [title*="${itemMenu}"]`).filter({ visible: true }).first();
    return (await i.count()) ? i : null;
  });
  let item = null;
  const OFFS = [28, 46, 64, 14];   // deslocamentos p/ acertar o NÚMERO abaixo do rótulo
  for (let t = 0; t < 4 && !item; t++) {   // até 4 tentativas de abrir o menu
    // botão direito POR COORDENADA logo abaixo do rótulo (onde fica o número
    // do card) — clicar no rótulo dá menu "(Nenhuma ação disponível)"
    const box = await lbl.boundingBox();
    if (!box) throw new Error(`rótulo do card "${cardTexto}" sem posição na tela`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height + OFFS[t], { button: 'right' });
    await page.waitForTimeout(1500);
    const drill = await emFrames(page, async fr => {
      const d = fr.locator('[role="menuitem"]:has-text("Drill"), [role="menuitem"]:has-text("Detalhamento")').filter({ visible: true }).first();
      return (await d.count()) ? d : null;
    });
    if (drill) {
      try { await drill.hover(); } catch (e) {}
      await page.waitForTimeout(1200);
      item = await buscarItem();
      if (!item) { try { await drill.click(); await page.waitForTimeout(1200); item = await buscarItem(); } catch (e) {} }
    } else {
      item = await buscarItem();   // alguns embeds põem o destino direto no menu
    }
    if (!item) {
      const its = [];
      for (const fr of page.frames()) {
        try {
          const ms = fr.locator('[role="menuitem"]').filter({ visible: true });
          const n = Math.min(await ms.count(), 15);
          for (let i = 0; i < n; i++) its.push((await ms.nth(i).innerText().catch(() => '')).trim().replace(/\s+/g, ' '));
        } catch (e) {}
      }
      log('menu do botão direito (tentativa ' + (t + 1) + '):', JSON.stringify(its.filter(Boolean)));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1500);
    }
  }
  if (!item) throw new Error(`item de drill "${itemMenu}" não encontrado`);
  await item.click();
  await page.waitForTimeout(15000);           // página de detalhe renderiza
}

// exporta os dados de UM visual: hover → menu "Mais opções (...)" → Exportar dados
async function exportarVisual(page, aba) {
  // O portal virou uma SPA: a URL é sempre /bi/inicio e o relatório abre numa
  // ABA. Os deep-links /bi/<guid> não existem mais (davam ERR_CONNECTION_
  // TIMED_OUT desde 20/08) — a navegação é SEMPRE pelo menu.
  const INICIO = 'https://bi.ginfo.app.br/bi/inicio';
  log('abrindo aba', aba.chave, '(menu:', (aba.menu || []).join(' → ') + ')');
  /* A ABA DO PORTAL FICA PRESA NA PÁGINA DE DRILL (bug real, 11/11/2026): o
     portal mantém cada relatório numa aba viva, e clicar o MESMO item do menu
     de novo só foca a aba que já existe. A aba `ativos` abre o 1.1 DOCUMENTOS
     e o deixa em "Detalhes Veículos"; horas depois `documentos-vencimento`
     clicava "1.1 - DOCUMENTOS", caía nessa mesma aba parada no drill (rótulos
     visíveis: TOTAL VEÍCULOS, IDADE MÉDIA e a tabela de placas) e "VENCENDO 30
     DIAS" não estava lá. Só passava nas rodadas em que a sessão tinha caído
     antes, porque o login refazia as abas. Com algum iframe do Power BI já
     aberto, recarrega o portal: o SPA nasce sem aba nenhuma, e de quebra os
     9 iframes acumulados da rodada vão embora. */
  const pbiAbertos = page.frames().filter(f => /app\.powerbi\.com\/reportEmbed/.test(f.url())).length;
  if (!/\/bi\/inicio/.test(page.url()) || pbiAbertos) {
    if (pbiAbertos) log(`recarregando o portal para fechar ${pbiAbertos} aba(s) de relatório aberta(s)`);
    await page.goto(INICIO, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForTimeout(8000);
  }
  if (/\/login/i.test(page.url())) {   // sessão derrubada (ex.: outro login no portal)
    log('sessão caiu — refazendo o login');
    await login(page);
    await page.goto(INICIO, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForTimeout(8000);
  }
  if (!aba.menu) throw new Error(`${aba.chave} sem caminho de menu — o portal novo não aceita deep-link`);
  log('navegando pelo menu:', aba.menu.join(' → '));
  await clicarMenu(page, aba.menu[0], aba.menu[1]);
  await shot(page, '10-' + aba.chave);
  /* ONDE MORA O SLICER DECIDE A ORDEM (bug real, 10/09/2026). O padrão é
     drill primeiro e slicer depois, porque no checklist-031120 o Mês está na
     página de DETALHE. Na Blitz é o contrário: Ano e Mês ficam na página
     PRINCIPAL e o drill herda o filtro — aplicar depois procurava um slicer
     que não existe ali e abortava a coleta. `slicersAntes: true` inverte. */
  const filtros = async () => {
    if (typeof aba.slicers !== 'function') return;
    for (let s of aba.slicers()) {
      if (MES_FORCA && /^m[eê]s$/i.test(s.campo)) {
        log(`mês forçado por GINFO_MES: "${s.valor}" → "${MES_FORCA}"`);
        s = { ...s, valor: MES_FORCA };
      }
      const ok = await aplicarSlicer(page, s.campo, s.valor);
      await shot(page, '11-' + aba.chave + '-' + s.campo.toLowerCase().replace(/[^a-z0-9]+/gi, '-'));
      // MÊS QUE NÃO ESTÁ NA LISTA = MÊS SEM LINHA (10/11/2026): o slicer Mês da
      // página de detalhe do Checklist só lista os meses que têm saída com OS
      // crítica; em novembro, sem nenhuma, "novembro" não existe e o robô
      // abortava todo dia (e o Farol ficava com outubro). Com `semMes:'vazio'`,
      // se a lista abriu e tem outros meses (prova de que o dropdown desenhou)
      // mas não o pedido, o mês vale ZERO linhas e o snapshot é gravado vazio.
      if (!ok && aba.semMes === 'vazio' && /^m[eê]s$/i.test(s.campo) && ULT_ITENS.some(x => MES_FULL.includes(String(x).trim().toLowerCase()))) {
        log(`${aba.chave}: "${s.valor}" não está na lista do Mês (${JSON.stringify(ULT_ITENS.filter(x => MES_FULL.includes(String(x).trim().toLowerCase())))}) — o mês não tem linhas: snapshot vazio`);
        const e = new Error('mês sem linhas'); e.vazio = true; throw e;
      }
      // slicer não aplicado = a tela ficou no filtro errado (ou sem filtro nenhum);
      // aborta em vez de exportar/gravar um snapshot incompleto por cima do bom.
      if (!ok) throw new Error(`slicer "${s.campo}"="${s.valor}" não aplicado em ${aba.chave} — abortando p/ não gravar dado incompleto`);
    }
  };
  if (aba.slicersAntes) await filtros();
  if (aba.drill) { await drillThrough(page, aba.drill.card, aba.drill.item); await shot(page, '10b-' + aba.chave); }
  if (!aba.slicersAntes) await filtros();

  const alvo = await acharAlvo(page, aba);
  if (!alvo) { await shot(page, '98-sem-visual-' + aba.chave); throw new Error(`visual ${aba.visual ? `"${aba.visual}"` : '(tabela)'} não encontrado em ${aba.chave}`); }
  // botão "..." (Mais opções) só aparece com o mouse sobre o visual — re-hover
  // com retry (~30s); procura primeiro DENTRO do visual, depois frame e página.
  const SEL_OPTS = '[aria-label*="Mais opções" i], [aria-label*="More options" i], [data-testid="visual-more-options-btn"], [title*="Mais opções" i], .vcMenuBtn';
  let opts = null;
  for (let t = 0; t < 10 && !opts; t++) {
    try { await alvo.v.hover(); } catch (e) {}
    await page.waitForTimeout(1200);
    for (const root of [alvo.v, alvo.fr, page]) {
      try {
        const b = root.locator(SEL_OPTS).filter({ visible: true }).first();
        if (await b.count()) { opts = b; break; }
      } catch (e) {}
    }
    if (!opts) await page.waitForTimeout(1800);
  }
  if (!opts) throw new Error('botão "Mais opções (...)" não apareceu ao pairar sobre o visual');
  await opts.click({ timeout: 15000 });
  await page.waitForTimeout(800);
  // item "Exportar dados" — o flyout pode renderizar no frame ou no topo do documento
  const SEL_ITEM = 'button:has-text("Exportar dados"), [role="menuitem"]:has-text("Exportar dados"), [role="menuitem"]:has-text("Export data"), [title*="Exportar dados" i]';
  const itemHit = await emFrames(page, async fr => {
    const i = fr.locator(SEL_ITEM).first();
    return (await i.count()) ? i : null;
  }) || page.locator(SEL_ITEM).first();
  await itemHit.click({ timeout: 15000 });
  await page.waitForTimeout(2500);
  await shot(page, '11-' + aba.chave + '-dialogo');
  // diálogo de exportação: confirmar (baixa .xlsx). O diálogo pode renderizar no
  // frame do PBI OU na página do portal, e pode demorar a montar → tenta por ~30s.
  const SEL_CONF = 'button:has-text("Exportar"), button:has-text("Export"), button:has-text("Baixar"), button:has-text("Download"), button:has-text("OK"), button:has-text("Continuar")';
  const dlPromise = page.waitForEvent('download', { timeout: 120000 });
  let confirmado = false;
  for (let t = 0; t < 12 && !confirmado; t++) {
    const tentar = async root => {
      try {
        const b = root.locator(SEL_CONF).filter({ visible: true }).filter({ hasNotText: 'Exportar dados' }).last();
        if (await b.count()) { await b.click({ timeout: 3000 }); return true; }
      } catch (e) {}
      return false;
    };
    confirmado = await tentar(page);
    if (!confirmado) for (const fr of page.frames()) { if (await tentar(fr)) { confirmado = true; break; } }
    if (!confirmado) await page.waitForTimeout(2500);
  }
  if (!confirmado) {
    // diagnóstico p/ o log: que botões existem na tela? (o download ainda pode vir direto)
    const textos = [];
    const coleta = async root => {
      try {
        const bs = root.locator('button').filter({ visible: true });
        const n = Math.min(await bs.count(), 40);
        for (let i = 0; i < n; i++) textos.push((await bs.nth(i).innerText().catch(() => '')).trim().replace(/\s+/g, ' ').slice(0, 40));
      } catch (e) {}
    };
    await coleta(page);
    for (const fr of page.frames()) await coleta(fr);
    log('sem botão de confirmação — botões visíveis:', JSON.stringify([...new Set(textos.filter(Boolean))]));
  }
  const download = await dlPromise;
  const arq = path.join(ART, aba.chave + '.xlsx');
  await download.saveAs(arq);
  log('baixado:', arq);
  return arq;
}

async function xlsxParaLinhas(arq) {
  const XLSX = (await import('xlsx')).default;
  const wb = XLSX.readFile(arq);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const linhas = XLSX.utils.sheet_to_json(ws, { defval: null });
  // O Power BI fecha o export com uma linha de RODAPÉ ("Filtros aplicados:" +
  // a lista de filtros do visual, tudo na 1ª coluna). Ela não é dado: gravada
  // no ginfo_snapshot, virava um registro fantasma que o Farol contava como
  // evento — no checklist de agosto era a ÚNICA linha, e o painel mostrava 1
  // saída com OS crítica onde não havia nenhuma.
  const ehRodape = l => {
    // só a linha do rodapé: tem conteúdo E todo esse conteúdo é o texto dos
    // filtros. Linha vazia não conta (every de lista vazia é true), e uma
    // linha de dado que por acaso comece com esse texto tem outras colunas.
    const vals = Object.values(l).filter(v => v != null && String(v).trim() !== '');
    return vals.length > 0 && vals.every(v => /^\s*filtros aplicados\s*:/i.test(String(v)));
  };
  const limpas = linhas.filter(l => !ehRodape(l));
  const cortadas = linhas.length - limpas.length;
  if (cortadas) {
    log(`rodapé "Filtros aplicados" descartado (${cortadas} linha)`);
    const rod = linhas.find(ehRodape);
    const txt = Object.values(rod).find(v => v != null && String(v).trim() !== '');
    log('   filtros que o visual estava usando:', String(txt).replace(/\s*\n\s*/g, ' | '));
  }
  return limpas;
}

async function gravarSupabase(chave, linhas) {
  if (DRY) { log(`[GINFO_DRY] ${chave}: ${linhas.length} linhas — NÃO gravado no Supabase`); return; }
  if (!SB_KEY) { log(`[dry-run] ${chave}: ${linhas.length} linhas (sem GEM_SUPABASE_SERVICE_KEY)`); return; }
  const res = await fetch(`${SB_URL}/rest/v1/ginfo_snapshot?on_conflict=chave`, {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify([{ chave, data: linhas, updated_at: new Date().toISOString() }]),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  log(`gravado no Supabase: ${chave} (${linhas.length} linhas)`);
  // HISTÓRICO DIÁRIO (Renan, 27/11/2026: a RPS de Frota mostra os indicadores dia a dia):
  // a foto do dia também vai para ginfo_hist (chave × dia em Brasília). Falha aqui só avisa.
  try {
    const dia = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    const rh = await fetch(`${SB_URL}/rest/v1/ginfo_hist?on_conflict=chave,dia`, {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify([{ chave, dia, data: linhas, linhas: linhas.length, updated_at: new Date().toISOString() }]),
    });
    if (rh.ok) log(`histórico: ${chave} · ${dia}`);
    else console.log(`::warning::histórico do Ginfo não gravou (${chave}): ${rh.status} ${(await rh.text()).slice(0, 160)}`);
  } catch (e) { console.log(`::warning::histórico do Ginfo: ${e.message}`); }
}

/* ── modo `mapa`: reconhecimento do portal ──────────────────────────────────
   Em 08/2026 o Ginfo trocou o layout do MENU (virou "GINFO Analytics", com
   busca Ctrl+K, abas no topo e a seção FROTA já expandida). Os PAINÉIS
   continuam iguais — só a navegação quebrou. Este modo não exporta nada:
   fotografa e DESCREVE a interface nova, para a navegação ser reescrita com
   base no que está na tela e não no que a gente imagina.                    */
async function mapa(page) {
  await shot(page, '00-home-nova');
  log('url após login:', page.url());

  // 1) tudo que parece item de menu na lateral
  const itens = await page.evaluate(() => {
    const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const out = [];
    document.querySelectorAll('a,button,li,div[role=button],[class*=menu] *,[class*=nav] *').forEach(e => {
      if (!vis(e)) return;
      const t = (e.textContent || '').trim();
      if (!t || t.length > 60) return;
      if (e.children.length > 2) return;                 // só folhas
      const r = e.getBoundingClientRect();
      if (r.left > 420) return;                          // lateral esquerda
      out.push({ t, tag: e.tagName.toLowerCase(), x: Math.round(r.left), y: Math.round(r.top),
                 href: e.getAttribute('href') || '' });
    });
    // dedupe por texto
    const visto = new Set();
    return out.filter(o => { const k = o.t + '|' + o.y; if (visto.has(k)) return false; visto.add(k); return true; })
              .sort((a, b) => a.y - b.y);
  });
  log(`itens na lateral (${itens.length}):`);
  itens.forEach(i => log(`   [${i.tag}] y=${i.y} ${i.href ? 'href=' + i.href + ' ' : ''}"${i.t}"`));

  // 2) a busca de relatório (Ctrl+K) seria a navegação mais robusta — existe?
  const temBusca = await page.getByPlaceholder(/buscar relat/i).count().catch(() => 0);
  log('campo "Buscar relatório" encontrado:', temBusca > 0);

  // 3) abrir um relatório conhecido e ver ONDE o Power BI renderiza agora
  for (const alvo of ['2.4 - ORDEM SERVIÇO', '1.3 - ADERÊNCIA FROTA - 031120']) {
    try {
      log(`--- abrindo "${alvo}" pelo menu ---`);
      await page.getByText(alvo, { exact: false }).first().click({ timeout: 15000 });
      await page.waitForTimeout(20000);
      log('   url:', page.url());
      await shot(page, '01-aberto-' + alvo.slice(0, 12).replace(/[^A-Za-z0-9]/g, ''));
      const frames = page.frames().length;
      log('   frames:', frames);
      // o portal novo abre cada relatório numa ABA no topo (com X para fechar):
      // o robô vai precisar saber trocar/fechar aba, senão elas acumulam
      const abasTopo = await page.evaluate(() => {
        const out = [];
        document.querySelectorAll('*').forEach(e => {
          const r = e.getBoundingClientRect();
          if (r.top > 60 || r.height < 18 || r.height > 60 || r.width < 40) return;
          const t = (e.textContent || '').trim();
          if (t && t.length < 50 && e.children.length <= 2) out.push({ t, x: Math.round(r.left) });
        });
        const visto = new Set();
        return out.filter(o => { if (visto.has(o.t)) return false; visto.add(o.t); return true; })
                  .sort((a, b) => a.x - b.x);
      });
      log('   abas no topo:', abasTopo.map(a => `"${a.t}"`).join(' · ') || '(nenhuma)');
      for (const fr of page.frames()) {
        const n = await fr.locator('[role=grid],[role=table]').count().catch(() => 0);
        const v = await fr.locator('visual-container,.visualContainer').count().catch(() => 0);
        if (n || v || fr !== page.mainFrame()) log(`   frame ${fr.url().slice(0, 70)} → grids:${n} visuais:${v}`);
      }
    } catch (e) { log('   falhou:', e.message.slice(0, 120)); }
  }
}

/* MODO TABELAS (10/09/2026): abre UMA aba de ABAS (GINFO_ABA) e diz o que a
   página tem — cada tabela visível com as suas COLUNAS, e os slicers/filtros
   que dá para ver. Não exporta nem grava nada.

   Nasceu da pergunta do Renan sobre a Blitz de Segurança: "dá para filtrar o
   mês? tem a data limite da próxima blitz?". A tabela que o robô já exporta
   não tem nem uma coisa nem outra — mas pode haver OUTRA tabela na mesma
   página que tenha, e chutar isso é o que faz o robô exportar o visual errado
   sem dar erro. Aqui a página responde. */
async function tabelas(page) {
  const aba = ABAS.find(a => a.chave === SO_ABA);
  if (!aba) { console.error(`GINFO_ABA="${SO_ABA}" não existe em ABAS`); process.exit(1); }
  log('modo tabelas ·', aba.chave, '· menu:', (aba.menu || []).join(' → '));
  await page.goto('https://bi.ginfo.app.br/bi/inicio', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(8000);
  await clicarMenu(page, aba.menu[0], aba.menu[1]);
  if (aba.drill) { await drillThrough(page, aba.drill.card, aba.drill.item); }
  /* ESPERA O RELATÓRIO DESENHAR (19/10/2026): com 8 s fixos a 1.1 - DOCUMENTOS
     voltou "nenhuma tabela, 0 cards" — o portal ainda não tinha pintado nada.
     Espera até 2 min por algum visual no iframe da aba e diz em qual procurou. */
  const visuais = async () => {
    let n = 0;
    for (const fr of framesDaAba(page, aba)) {
      try { n += await fr.locator('visual-container, [class*="visualContainer"]').count(); } catch (e) {}
    }
    return n;
  };
  for (let t = 0; t < 24 && !(await visuais()); t++) await page.waitForTimeout(5000);
  await page.waitForTimeout(6000);
  const pbi = page.frames().filter(f => /app\.powerbi\.com\/reportEmbed/.test(f.url()));
  log(`iframes do Power BI: ${pbi.length} · reportIds: ${JSON.stringify(pbi.map(f => (f.url().match(/reportId=([\w-]+)/) || [])[1] || '?'))} · visuais na aba: ${await visuais()}`);
  await shot(page, '20-tabelas-' + aba.chave);

  let n = 0;
  for (const fr of framesDaAba(page, aba)) {
    const grids = fr.locator('[role="grid"], [role="table"]');
    const q = await grids.count().catch(() => 0);
    for (let i = 0; i < q; i++) {
      const g = grids.nth(i);
      const box = await g.boundingBox().catch(() => null);
      if (!box || box.width < 60 || box.height < 40) continue;      // oculto/decorativo
      const hs = g.locator('[role="columnheader"]');
      const nh = await hs.count().catch(() => 0);
      const cols = [];
      for (let k = 0; k < nh; k++) cols.push((await hs.nth(k).innerText().catch(() => '')).trim().replace(/\s+/g, ' '));
      n++;
      log(`tabela ${n} · y=${Math.round(box.y)} x=${Math.round(box.x)}`
        + ` ${Math.round(box.width)}×${Math.round(box.height)} · ${nh} coluna(s)`);
      log(`   ${JSON.stringify(cols.filter(Boolean))}`);
    }
  }
  if (!n) log('nenhuma tabela visível — veja o screenshot nos artifacts');

  // os slicers dizem por quais campos a página deixa filtrar (o mês, no caso)
  const sl = [];
  for (const fr of framesDaAba(page, aba)) {
    try {
      const s = fr.locator('.slicer-dropdown-menu, .slicerContainer, [class*="slicer"]').filter({ visible: true });
      const q = Math.min(await s.count(), 30);
      for (let i = 0; i < q; i++) sl.push((await s.nth(i).innerText().catch(() => '')).trim().replace(/\s+/g, ' ').slice(0, 60));
    } catch (e) {}
  }
  log('filtros/slicers visíveis:', JSON.stringify([...new Set(sl.filter(Boolean))]));

  /* OS RÓTULOS DOS CARDS (10/09/2026): o drill-through mira num card pelo texto
     EXATO e em caixa alta ("NÃO EXECUTADAS"). Se o painel renomear o card, o
     robô só diz "não encontrado" e não há como adivinhar o nome novo sem ver a
     tela. Esta lista é o print em texto. */
  const cards = [];
  for (const fr of framesDaAba(page, aba)) {
    try {
      const t = await fr.evaluate(() => {
        const out = [];
        document.querySelectorAll('visual-container, [class*="visualContainer"]').forEach(v => {
          const r = v.getBoundingClientRect();
          if (r.width < 40 || r.height < 30) return;
          if (v.querySelector('[role="grid"], [role="table"]')) return;   // tabela não é card
          const txt = (v.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60);
          if (txt) out.push(txt);
        });
        return out;
      });
      cards.push(...t);
    } catch (e) {}
  }
  log(`cards da página (${cards.length}):`);
  [...new Set(cards)].slice(0, 30).forEach(c => log(`   "${c}"`));

  /* SONDA DO DRILL (19/10/2026): a 1.1 - DOCUMENTOS não tem tabela solta — o
     detalhe por placa mora num drill-through de card. Pedir um destino que não
     existe faz o drillThrough imprimir o menu do botão direito (com o submenu
     do Drill aberto), que é a lista de destinos possíveis. */
  for (const card of (aba.sondaDrill || [])) {
    log(`sonda do drill no card "${card}":`);
    try { await drillThrough(page, card, '__sonda__'); } catch (e) { log('   ' + e.message); }
    try { await page.keyboard.press('Escape'); } catch (e) {}
    await page.waitForTimeout(1500);
  }
}

/* resumo de conferência: quantas linhas e como se distribuem. Só colunas que
   não identificam pessoa nem veículo — o log do Actions é público. */
function resumo(chave, linhas) {
  log(`[GINFO_DRY] resumo de ${chave}: ${linhas.length} linha(s)`);
  if (!linhas.length) return;
  for (const col of Object.keys(linhas[0])) {
    if (COL_PESSOA.test(col)) continue;
    const vals = linhas.map(l => String(l[col] ?? '').trim()).filter(Boolean);
    const dist = [...new Set(vals)];
    if (!dist.length || dist.length > 25) continue;   // texto livre / alta cardinalidade
    /* coluna numérica (percentual, contagem, valor): só a forma, nunca os valores (o log do Actions é público) */
    if (dist.every(v => /^-?[\d.,]+(e-?\d+)?%?$/i.test(v))) { log(`   ${col}: numérica · ${vals.length} preenchida(s) · ${dist.length} valor(es) distinto(s)`); continue; }
    const cnt = {};
    vals.forEach(v => { cnt[v] = (cnt[v] || 0) + 1; });
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([v, n]) => `${v}=${n}`);
    log(`   ${col}: ${top.join(' · ')}`);
  }
}

async function main() {
  if (!USER || !PASS) { console.error('Faltam Secrets: GINFO_USER / GINFO_PASS'); process.exit(1); }
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1600, height: 900 }, locale: 'pt-BR' });
  const page = await ctx.newPage();
  try {
    await login(page);
    if (MODE === 'login') { log('modo login: só o teste de acesso. Veja os screenshots nos artifacts.'); return; }
    if (MODE === 'mapa')  { await mapa(page); return; }
    if (MODE === 'tabelas') { await tabelas(page); return; }
    if (!ABAS.length) { log('nenhuma aba configurada ainda em ABAS — mapeie as abas no scripts/ginfo-robot.mjs.'); return; }
    let erros = 0;
    const SO_LISTA = SO_ABA.split(',').map(x => x.trim()).filter(Boolean);   /* GINFO_ABA aceita várias chaves separadas por vírgula */
    const alvos = SO_ABA ? ABAS.filter(a => SO_LISTA.includes(a.chave)) : ABAS.filter(a => !a.mapear);
    if (SO_ABA && !alvos.length) { console.error(`GINFO_ABA="${SO_ABA}" não existe em ABAS`); process.exit(1); }
    if (SO_ABA) log(`rodando só a aba ${SO_ABA}`);
    for (const aba of alvos) {
      // 3 tentativas por aba — a sessão do Ginfo pode cair no meio (outro
      // login no portal derruba a anterior; a tentativa seguinte refaz o login)
      // e o portal anda lento a ponto de um card não renderizar a tempo.
      const TENT = 3;
      for (let tent = 1; tent <= TENT; tent++) {
        try {
          if (/\/login/i.test(page.url())) { log('sessão caiu — refazendo o login'); await login(page); }
          let arq;
          try { arq = await exportarVisual(page, aba); }
          catch (e) { if (!e.vazio) throw e; if (DRY) resumo(aba.chave, []); await gravarSupabase(aba.chave, []); break; }
          let linhas = await xlsxParaLinhas(arq);
          log('colunas de', aba.chave + ':', JSON.stringify(Object.keys(linhas[0] || {})));
          if (typeof aba.filtra === 'function') { const n = linhas.length; linhas = aba.filtra(linhas); log(`${aba.chave}: ${n} → ${linhas.length} linha(s) depois do filtro da aba`); }
          if (DRY) resumo(aba.chave, linhas);
          await gravarSupabase(aba.chave, linhas);
          // o dado fica SÓ no banco: apaga o arquivo baixado (sem service key,
          // é dry-run e o xlsx fica nos artifacts p/ conferência)
          if (SB_KEY) { try { fs.unlinkSync(arq); log('arquivo apagado (fica só no banco):', arq); } catch (e) {} }
          break;
        } catch (e) {
          log(`ERRO em ${aba.chave} (tentativa ${tent}):`, e.message);
          await shot(page, '99-erro-' + aba.chave + '-t' + tent);
          if (tent === TENT && !aba.opcional) erros++;
          if (tent === TENT && aba.opcional) log(`(${aba.chave} é opcional — não derruba o run)`);
        }
      }
    }
    if (erros) { console.error(`${erros} aba(s) com erro`); process.exit(1); }
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exit(1); });
