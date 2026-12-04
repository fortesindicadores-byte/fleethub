/* ══════════════════════════════════════════════════════════════════════════
   ÁRVORE DO CUSTO (Renan, 21/11/2026)
   "A árvore do ROIC eu acho que pode aumentar… começando pelo custo total frota,
   abrindo pros pacotes, pacotes pras contas, contas pra R$/km em km" → proposta
   em PDF → "Existe uma lógica bem desenhada do combustível, na árvore do
   combustível. Essa lógica pode ser base. Manutenção… SLA, Conformidade, OS
   Vencidas etc" → decisões: (1) referência padrão = remunerado da DRE, com o FT
   sempre ao lado; (2) lavação, carroceria e materiais = contas mistas; (3) a
   Árvore do ROIC fica como está e o custo vira esta visão; (4) todas as fases.

   Custo total → pacote → conta → quadrante:
     · variável  = Km (volume) + R$/km (taxa)        Δ = os dois somados
     · fixa      = Ativos (volume) + R$/ativo (taxa)
     · mista     = as duas leituras do mesmo Δ (cada uma fecha sozinha)
   Combustíveis (diesel) = a lógica da Árvore de Combustível: km com o balanço de
   massa, R$/km → R$/L (preço) · Km/L (eficiência) · diferença DRE × bases, pela
   mesma ponte (assets/arvore-impacto.js). Manutenção: pago pelo FT × gasto na
   Carta, e os indicadores do Gerot/Ginfo por família, com a ligação de cada um
   com o desvio nas unidades (sinal, não soma). Clicar num nó abre ou recolhe;
   o ícone de tabela abre por unidade, projeto e mês.

   Este arquivo usa as globais do index.html (sb, KM, FR, FRC, CAP, agKm…).
   ══════════════════════════════════════════════════════════════════════════ */

/* ── estado ── */
let CT_CMP=(()=>{ try{ const v=localStorage.getItem('arvores_ct_cmp'); return v==='orc'||v==='ft'?v:'rem'; }catch(e){ return 'rem'; } })();
let CT_ROIC=(()=>{ try{ if(new URLSearchParams(location.search).get('raiz')==='comb') return false; return localStorage.getItem('arvores_ct_roic')==='1'; }catch(e){ return false; } })();
// o que está aberto vale só enquanto a página está aberta: entrar de novo começa do custo total com os pacotes
// (Renan, 21/11/2026: "Deve sempre voltar do início, ou ter um expandir e recolher tudo")
const CT_AB=new Set(['tot']); let CT_TUDO=false;
try{ localStorage.removeItem('arvores_ct_abertos'); }catch(e){}
const ctGuardaAb=()=>{};
const CT={cons:null,rsl:null,ft:null,ger:null,carta:null,contr:null,anom:null,ce:null,bm:null,api:{}};
const CT_P={}, CT_ERR={};
let CT_BM={}, CT_BM_INI=null, CT_CTX=null, _ctRedes=null, CT_YTD=null;   // CT_YTD = {vigs do ano até o mês, filtro}: a linha YTD % de cada nó com abertura (30/11/2026)
const CT_REF_ROT=()=>CT_CMP==='orc'?'Orç.':CT_CMP==='ft'?'FT':'Rem.';
const CT_REF_NOME=()=>CT_CMP==='orc'?'orçado':CT_CMP==='ft'?'pago do FT':'remunerado';

/* ── contas da aba Frota do DRE e o quadrante de cada uma ──
   q: comb (diesel, com a ponte do combustível) · var · manut · pneu · mis (mista) · fix · imp (imposto, sem abertura)
   ft: campos do ft_rem_mes que pagam a conta (o "FT pago" reconstruído) */
const CT_CTA=[
  {id:'COMB',nome:'Combustíveis (diesel)',pac:'C',q:'comb',ft:['comb'],fc:['COMB','ARLA'],rotFt:'Real com o Arla − FT',al:['COMBUSTIVEIS VEICULOS E EQUIPAMENTOS','COMBUSTIVEIS']},
  {id:'ARLA',nome:'Arla',pac:'C',q:'var',al:['FLUIDOS (ARLA)','ARLA']},
  {id:'MANV',nome:'Manutenção de veículos',pac:'M',q:'manut',ft:['manut'],fc:['MANV','CONT'],rotFt:'Real com o contrato − FT',al:['MANUTENCAO DE VEICULOS E EQUIPAMENTOS','MANUTENCAO DE VEICULOS E EQUIP.','MANUTENCAO DE VEICULOS']},
  {id:'CONT',nome:'Contratos do fabricante',pac:'M',q:'mis',al:['CONTRATOS DE MANUTENCAO FABRICANTE']},
  {id:'CARR',nome:'Manutenção de carrocerias',pac:'M',q:'mis',ft:['carroc'],al:['MANUTENCAO DE CARROCERIAS']},
  {id:'LAV',nome:'Lavação',pac:'M',q:'mis',ft:['lavagem_var','lavagem'],al:['LAVACAO DE VEICULOS']},
  {id:'MAT',nome:'Materiais de oficina',pac:'M',q:'mis',al:['MATERIAIS E FERRAMENTAS DE OFICINA']},
  {id:'PERS',nome:'Personalização',pac:'M',q:'fix',al:['PERSONALIZACAO/PADRONIZACAO DE VEICULOS','PERSONALIZACAO/PADRONIZACAO','PERSONALIZACAO E PADRONIZACAO DE VEICULOS']},
  {id:'PNEU',nome:'Pneus novos',pac:'P',q:'pneu',al:['PNEUS NOVOS','PNEUS E CAMARAS']},
  {id:'RECAP',nome:'Recapagens',pac:'P',q:'pneu',al:['RECAPAGENS E OUTROS SERVICOS','CONSERTOS E RECAPAGENS DE PNEUS']},
];
const CT_PAC_FT={C:['comb'],M:['manut','carroc','lavagem_var','lavagem'],P:['pneu'],O:['seguro','ipva']};
const CT_ALIAS={}; CT_CTA.forEach(c=>c.al.forEach(a=>{ CT_ALIAS[a]=c.id; }));
/* id da conta: as conhecidas pelo apelido; as outras pelo próprio nome (vão para "Demais contas") */
function ctId(nome){ const n=nu(nome); return CT_ALIAS[n]||'X:'+n; }
function ctDef(id){ const c=CT_CTA.find(x=>x.id===id); if(c) return c;
  const n=id.slice(2), imp=/ICMS|ESTORNO/.test(n), ftC=/IPVA|LICENCIAMENTO/.test(n)?['ipva']:/SEGURO/.test(n)?['seguro']:null;
  return {id,nome:CT_NOMES[id]||n,pac:PAC_FR[n]||'O',q:imp?'imp':'fix',ft:ftC}; }
const CT_NOMES={};

/* ── leituras (cada uma na sua vez; a árvore se redesenha quando cada uma chega) ── */
let _ctRe=null; function ctRedesenha(){ clearTimeout(_ctRe); _ctRe=setTimeout(()=>{ if(VW==='custo') renderCusto(); },60); }
function ctCarga(nome,fn){
  if(CT_P[nome]) return CT_P[nome];
  CT_P[nome]=fn().then(v=>{ CT[nome]=v; delete CT_ERR[nome]; ctRedesenha(); return v; })
    .catch(e=>{ console.warn('Árvore do Custo · '+nome+' indisponível:',e); CT_ERR[nome]=(e&&e.message)||String(e); ctRedesenha(); return null; });
  return CT_P[nome];
}
const ctVig=s=>{ s=String(s||''); let m=s.match(/^(\d{4})-(\d{2})/); if(m) return m[1]+'-'+m[2]; m=s.match(/^(\d{1,2})\/(\d{4})$/); if(m) return m[2]+'-'+m[1].padStart(2,'0');
  m=s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if(m) return m[3]+'-'+m[2].padStart(2,'0'); return ''; };
const ctBR=v=>v.slice(5,7)+'/'+v.slice(0,4);
const ctNf=s=>{ let x=String(s||''); const i=x.indexOf(':'); if(i>=0) x=x.slice(i+1); return nu(x); };
const CTA_ALIAS_BM={'COMBUSTIVEIS VEICULOS E EQUIPAMENTOS':'COMBUSTIVEIS','FLUIDOS (ARLA)':'ARLA',
  'PERSONALIZACAO/PADRONIZACAO DE VEICULOS':'PERSONALIZACAO/PADRONIZACAO','PERSONALIZACAO E PADRONIZACAO DE VEICULOS':'PERSONALIZACAO/PADRONIZACAO',
  'MANUTENCAO DE VEICULOS E EQUIPAMENTOS':'MANUTENCAO DE VEICULOS E EQUIP.','CONSERTOS E RECAPAGENS DE PNEUS':'RECAPAGENS E OUTROS SERVICOS','PNEUS E CAMARAS':'PNEUS NOVOS'};
const ctaNK=c=>{ const n=nu(c); return CTA_ALIAS_BM[n]||n; };

/* consumo (aba Km/L do ERP: placa × mês) — a mesma base da Árvore de Combustível e do painel Km/L */
const ctLeCons=()=>ctCarga('cons',async()=>{
  const t=await tabDre('consumo_km_litro');
  const rows=await todas(sb.from(t).select('vigencia,projeto,placa,modelo,tipo_combustivel,km_rodado_horas_trabalhadas,qtd_total_de_litros,totas_rs,km_l_rem_medio,km_l_rem_modelo').gte('vigencia_orig','2025-01-01'));
  const out=[]; rows.forEach(r=>{ const ou=opUni(r.projeto), vig=ctVig(r.vigencia); if(!ou||!vig) return;
    out.push({vig,op:ou.op,uni:ou.uni,n3:nu(r.projeto),placa:String(r.placa||'').toUpperCase(),modelo:r.modelo||'',fuel:ctNf(r.tipo_combustivel),
      km:+r.km_rodado_horas_trabalhadas||0,lit:+r.qtd_total_de_litros||0,tot:+r.totas_rs||0,remMed:+r.km_l_rem_medio||0,remMod:+r.km_l_rem_modelo||0}); });
  if(!out.length) throw new Error('a aba Km/L veio vazia');
  return out; });
/* R$/L remunerado (aba R$/L = Combustível do FT): preço da operadora e ANP por projeto × mês × combustível */
const ctLeRsl=()=>ctCarga('rsl',async()=>{
  const t=await tabDre('consumo_rs_litro');
  const rows=await todas(sb.from(t).select('unidade_benner,vigencia_data,vigencia_data_3,precooperadora,precoanp,tipocombustivelshared'));
  const L1=new Map(), L2=new Map(), A1=new Map(), A2=new Map();
  const add=(M,k,v)=>{ if(!(v>0)) return; const e=M.get(k)||{s:0,n:0}; e.s+=v; e.n++; M.set(k,e); };
  rows.forEach(r=>{ const p=nu(r.unidade_benner); const ym=ctVig(r.vigencia_data_3)||ctVig(r.vigencia_data); if(!p||!ym) return; const fu=ctNf(r.tipocombustivelshared);
    add(L1,p+'|'+ym+'|'+fu,+r.precooperadora); add(L2,p+'|'+ym,+r.precooperadora); add(A1,p+'|'+ym+'|'+fu,+r.precoanp); add(A2,p+'|'+ym,+r.precoanp); });
  return {L1,L2,A1,A2}; });
function ctPreco(M1,M2,r){ if(!M1) return null; const vr=n3=>{ let e=M1.get(n3+'|'+r.vig+'|'+r.fuel)||M2.get(n3+'|'+r.vig); return e&&e.n?e.s/e.n:null; };
  let p=vr(r.n3); if(p==null){ const m=r.n3.match(/^(?:ROTA \(VAN\)|VAN)\s*-\s*(.+)$/); if(m) p=vr('ROTA - '+m[1]); } return p; }
/* FT por mês (ft_rem_mes, montado do Freightech pelo robô): o pago de cada componente no km do FT */
const CT_FTOP={ROTA:'ROTA',UDC:'ROTA',VAN:'VAN',AS:'AS','AUTO SERVICO':'AS',EMPURRADA:'EMP',INSUMOS:'INS',ARMAZEM:'ARM'};
const ctLeFT=()=>ctCarga('ft',async()=>{
  const rows=await todas(sb.from('ft_rem_mes').select('*').gte('vigencia','2025-01'));
  const o={}; rows.forEach(r=>{ let op=CT_FTOP[nu(r.operacao)]; let u=nu(r.unidade); if(u==='GOI') u='GNA'; if(!op||!UNIS.includes(u)) return; if(op==='AS'&&u==='PLT') op='ROTA';
    const k=r.vigencia+'|'+op+'|'+u, x=o[k]=o[k]||{km:0};
    ['comb','manut','carroc','pneu','lavagem_var','lavagem','seguro','ipva','ativos','parados'].forEach(c=>{ x[c]=(x[c]||0)+(+r[c]||0); }); x.km+=+r.km_teto||0; });
  if(!Object.keys(o).length) throw new Error('ft_rem_mes vazia');
  return o; });
/* indicadores do Frota de Elite / Gerot (assets/gerot-base.js) */
const CT_IND={
  disp:{t:'Disponibilidade',fmt:'pct',dir:'higher'},prev:{t:'Preventivas · aderência',fmt:'pct',dir:'higher'},conf:{t:'Conformidade (preditiva)',fmt:'pct',dir:'higher'},
  checkT:{t:'Checklist T1 · T2',fmt:'pct',dir:'higher'},checkWH:{t:'Checklist WH',fmt:'pct',dir:'higher'},stVeic:{t:'Stress test veículos',fmt:'pct',dir:'higher'},
  stEmp:{t:'Stress test empilhadeiras',fmt:'pct',dir:'higher'},civf:{t:'CIVF',fmt:'pct',dir:'higher'},sla:{t:'SLA de manutenção',fmt:'pct',dir:'higher'},
  pneus:{t:'Aferição de pneus',fmt:'pct',dir:'higher'},mttr:{t:'MTTR',fmt:'time',dir:'lower'},mtbf:{t:'MTBF',fmt:'time',dir:'higher'},
  osVenc:{t:'OS vencida',fmt:'count',dir:'lower'},osCritica:{t:'Saída com OS crítica',fmt:'count',dir:'lower'},blitz:{t:'Blitz de segurança',fmt:'pct',dir:'higher'},
  pneuAmp:{t:'Amplitude dos pneus',fmt:'mm',dir:'lower'},pneuCalib:{t:'Calibragem OK',fmt:'pct',dir:'higher'}};
function ctOpsDoCod(cod){ const s=cod.split(' ')[0], tier=cod.slice(s.length).trim();
  if(tier==='T1') return ['EMP','INS']; if(tier==='T1 WH') return ['ARM']; if(s==='PIR') return ['EMP','INS']; return ['ROTA','VAN','AS']; }
const ctLeGer=()=>ctCarga('ger',async()=>{
  if(!window.GerotBase) throw new Error('assets/gerot-base.js não carregou');
  const recs=await GerotBase.load(), F=GerotBase.FIL2COD||{}, out=[];
  recs.forEach(r=>{ if(!CT_IND[r.field]||r.snapshot) return; const cod=F[nu(r.unit)]||F[r.unit]; if(!cod) return; const vig=ctVig(r.vig); if(!vig) return;
    const real=+r.real; if(!isFinite(real)) return;
    out.push({field:r.field,uni:cod.split(' ')[0],ops:ctOpsDoCod(cod),vig,real,meta:r.meta!=null&&isFinite(+r.meta)?+r.meta:null}); });
  return out; });
/* Carta de Custos: os lançamentos (grupo, placa, fornecedor, RC/OC/NF) */
const CT_CARTA_UNI=['ANG','BLC','CBA T1','CBA T1 WH','CBA T2','CGR','FLP','GNA','GRL','MCC T1','MCC T2','NFR','PIR','PLT','RON'];
const ctLeCarta=()=>ctCarga('carta',async()=>{
  if(!window.CartaCalc) throw new Error('assets/carta-calc.js não carregou');
  const vigs=VIGS.filter(v=>v>='2026-01');
  const r=await CartaCalc.lerLancamentos(sb,CT_CARTA_UNI,vigs); if(r.erro) throw r.erro;
  return r.data.map(l=>{ const s=String(l.unidade||'').split(' ')[0]; const ou=l.projeto?opUni(l.projeto+' - '+s):null;
    return {vig:l.vigencia,uni:s,op:ou?ou.op:null,cta:ctId(l.conta),grupo:l.grupo||'(sem grupo)',placa:String(l.equipamento||'').toUpperCase(),forn:l.fornecedor||'(sem fornecedor)',
      valor:+l.valor||0,nf:!!String(l.nf||'').trim(),rc:!!String(l.rc||'').trim(),oc:!!String(l.oc||'').trim(),robo:!!l.origem}; }); });
/* contrato de manutenção por placa (Renan, 02/12/2026: "Contrato ainda não consigo ver a nível de placa?"): a mesma base da
   Carta de Custos (custo_vigencia_mv: nota da VW, planilha de contratos ou km × R$/km), na vigência da cobrança */
const ctLeContr=()=>ctCarga('contr',async()=>{
  if(!window.CartaCalc||!CartaCalc.lerContratos) throw new Error('assets/carta-calc.js não carregou');
  const c=await CartaCalc.lerContratos(sb,{base:'vig_cobranca,vig_km,placa,placa_origem,unidade,projeto,tipo,taxa_km,km_vig,custo_vig,previa,modelo'});
  return (c.rows||[]).map(r=>{ const s=String(r.unidade||'').split(' ')[0]; const ou=r.projeto?opUni(r.projeto+' - '+s):null;
    return {vig:ctVig(r.vig_cobranca),vigKm:ctVig(r.vig_km),uni:s,op:ou?ou.op:null,placa:String(r.placa_origem||r.placa||'').toUpperCase(),modelo:r.modelo||'',
      tipo:String(r.tipo||'').toLowerCase().startsWith('f')?'Fixo':'Variável',contrato:r.contrato||'',km:r.km_vig==null?null:+r.km_vig,custo:+r.custo_vig||0,
      taxa:r.taxa_km==null?null:+r.taxa_km,faixa:r.faixa_vw||'',previa:!!r.previa,nota:r.valor_vw!=null}; }).filter(r=>r.vig); });
/* anomalias de combustível (placa × mês) */
const ctLeAnom=()=>ctCarga('anom',async()=>{
  const rows=await todas(sb.from('comb_anomalia').select('ym,unidade,projeto,situacao,impacto_rs,impacto_l,placa,placa_origem,modelo,km,litros,kml,ref_kml'));
  return rows.map(r=>{ const sea=nu(r.projeto)==='SEARA', ou=sea?{op:'SEA',uni:'ANG'}:opUni(r.projeto); let u=ou?ou.uni:nu(r.unidade); return {vig:r.ym,op:ou?ou.op:null,uni:u,sit:r.situacao||'erro',rs:+r.impacto_rs||0,l:+r.impacto_l||0,placa:String(r.placa_origem||r.placa||'').toUpperCase(),modelo:r.modelo||'',km:+r.km||0,lit:+r.litros||0,kml:r.kml==null?null:+r.kml,ref:r.ref_kml==null?null:+r.ref_kml}; }); });
/* DriverPro: nota mensal por motorista (só onde há telemetria com motorista) */
const CT_CE_UNI={PIRAI:'PIR',MACACU:'MCC',CUIABA:'CBA'};
const ctLeCe=()=>ctCarga('ce',async()=>{
  const rows=await todas(sb.from('ce_scores_mensais').select('competencia,unidade,km,pontuacao').gte('competencia','2025-01-01'));
  return rows.map(r=>{ const u=nu(r.unidade); const m=u.match(/^(EMP|INS)\s+(?:LATA\s+)?(.+)$/); const uni=m?CT_CE_UNI[m[2]]:null;
    return uni?{vig:String(r.competencia).slice(0,7),uni,op:m[1]==='INS'?'INS':'EMP',km:+r.km||0,nota:+r.pontuacao}:null; }).filter(x=>x&&isFinite(x.nota)); });
/* abastecimentos das APIs (Pró-Frotas, Gasola, SUMA) do mês */
function ctLeApi(vig){ const k='api:'+vig; if(CT_P[k]) return CT_P[k];
  const [a,m]=vig.split('-').map(Number), fim=m===12?(a+1)+'-01-01':a+'-'+String(m+1).padStart(2,'0')+'-01';
  CT_P[k]=todas(sb.from('abast_api').select('sistema,unidade,produto,litros,valor,placa,placa_origem').eq('valido',true).gte('dia',vig+'-01').lt('dia',fim))
    .then(rows=>{ CT.api[vig]=rows.filter(r=>/^DIESEL/.test(nu(r.produto))); ctRedesenha(); return CT.api[vig]; })
    .catch(e=>{ console.warn('abast_api indisponível:',e); CT_ERR.api=(e&&e.message)||String(e); CT.api[vig]=null; return null; });
  return CT_P[k]; }
/* balanço de massa: a MESMA conta da Árvore de Combustível e do Painel KM (assets/balanco-massa.js), conta a conta,
   rateada no ano pela diferença do mês. O km recomposto volta ao km remunerado das Empurradas. */
const ctLeBM=()=>ctCarga('bm',async()=>{
  const rows=await todas(sb.from('balanco_massa').select('unidade,projeto,vigencia,conta,valor'));
  if(!rows.length) throw new Error('a tabela balanco_massa veio vazia (login do hub vencido?)');
  const bal={}; rows.forEach(x=>{ const v=ctVig(x.vigencia); if(!v) return; const k=ctBR(v)+'|'+nu(x.projeto)+' - '+nu(x.unidade), c=ctaNK(x.conta);
    (bal[k]=bal[k]||{})[c]=(bal[k][c]||0)+(+x.valor||0); });
  return bal; });
function ctRecompoe(){ try{ ctRecompoe0(); }catch(e){ console.warn('Árvore do Custo: balanço de massa não recomposto',e); CT_BM={}; CT_ERR.bm=(e&&e.message)||String(e); } }
function ctRecompoe0(){
  CT_BM={}; const B=window.BalancoMassa, bal=CT.bm; if(!B||!bal||!KM) return;
  const ini=B.inicioDoBanco(bal,'08/2026'); CT_BM_INI=ini;
  const km0={}, kmRe={}, remCta={};
  KM.forEach(r=>{ if(r.op!=='EMP'&&r.op!=='INS') return; const k=ctBR(r.vig)+'|EMPURRADA - '+r.uni; km0[k]=(km0[k]||0)+r.rem; kmRe[k]=(kmRe[k]||0)+r.real; });
  Object.entries(FRN).forEach(([k,o])=>{ const [vig,n3]=k.split('|'); if(!/^EMPURRADA - /.test(n3)) return; const kk=ctBR(vig)+'|'+n3;
    Object.entries(o).forEach(([c,x])=>{ const cc=ctaNK(c); (remCta[kk]=remCta[kk]||{})[cc]=(remCta[kk][cc]||0)+x.rem; }); });
  const novC=B.comRealizado(bal,kmRe), nov=B.recompoe({bal:novC.bal,remCta,km0,inicio:ini}), anu=B.porAno([nov.porChave],km0,kmRe);
  Object.entries(anu.porChave||{}).forEach(([k,e])=>{ const i=k.indexOf('|'); const v=ctVig(k.slice(0,i)), u=k.slice(i+1).split(' - ').pop(); if(!v) return;
    const kk=v+'|'+u, o=CT_BM[kk]=CT_BM[kk]||{km:0,valor:0}; o.km+=+e.km||0; o.valor+=+e.valor||0; });
}

/* ── contas de um recorte ── */
const ctRf=()=>CT_CMP==='orc'?'orc':'rem';
/* custo das contas num recorte (vigências × filtro): real, ref (rem/orç) e o FT pago reconstruído */
function ctCusto(vigs,filtro,ids){
  const S={real:0,rem:0,orc:0}, rf=ctRf();
  Object.entries(FRC).forEach(([k,o])=>{ const [v,op,u]=k.split('|'); if(!vigs.includes(v)||!filtro(op,u)) return;
    Object.entries(o).forEach(([c,x])=>{ if(ids&&!ids.includes(c)) return; S.real+=x.real; S.rem+=x.rem; S.orc+=x.orc; }); });
  S.ref=S[rf]; return S; }
/* km remunerado da chave (com o balanço de massa nas Empurradas) */
function ctKmChave(v,op,u){ let km=0; (KM||[]).forEach(r=>{ if(r.vig===v&&r.op===op&&r.uni===u) km+=r.rem; }); if(op==='EMP'){ const b=CT_BM[v+'|'+u]; if(b) km+=b.km; } return km; }
/* FT pago reconstruído: R$/km do FT (componente ÷ km do FT) × km remunerado da Dispersão; sem km (Armazém, fixo) = o próprio componente */
const CT_FT_VAR=['comb','manut','carroc','pneu','lavagem_var'];   // variáveis por km; o resto é fixo do mês
/* a Seara não está no FT: o "pago" dela é a tabela da Base Remunerado (R$/km de cada placa × km remunerado da placa) */
const ctSea=()=>window.SEARA||(typeof SEARA!=='undefined'?SEARA:null);
const ctSoSea=filtro=>filtro('SEA','ANG')&&!OP_ROIC.some(op=>UNIS_ROIC.some(u=>filtro(op,u)));
let CT_PAGO='FT';      // rótulo do pago no desenho em curso: FT, Seara (só a Seara no recorte) ou FT e Seara
function ctFT(vigs,filtro,campos){
  const sea=ctSea(), mapa=CT.ft||sea?Object.assign({},CT.ft||{},sea?sea.ft:{}):null;
  if(!mapa||!campos||!campos.length) return null; let s=0, tem=false;
  // a conta mora em assets/rem-meta.js (RemMeta.pago), a mesma do Rem Meta × Rem DRE da Visão Financeira
  Object.keys(mapa).forEach(k=>{ const [v,op,u]=k.split('|'); if(!vigs.includes(v)||!filtro(op,u)) return;
    const p=RemMeta.pago(mapa,k,campos,ctKmChave); if(p==null) return; tem=true; s+=p; });
  return tem?s:null; }
/* a referência da comparação: remunerado, orçado ou o FT */
function ctRef(C,ft){ return CT_CMP==='ft'?ft:C.ref; }

/* volume × taxa em km: as linhas da Dispersão do recorte, o custo das contas nas mesmas chaves.
   A aba Frota do DRE lança o custo da Van dentro de "ROTA - X": sem custo próprio, Rota e Van
   dividem o custo da Rota na proporção do km remunerado. Nos meses da aba, Insumos fica dentro da Empurrada. */
function ctKm(vigs,filtro,ids){
  if(!KM) return null; const rf=ctRf();
  const L=KM.filter(r=>vigs.includes(r.vig)&&filtro(r.op,r.uni)); if(!L.length) return null;
  const temIns=new Set(KM.filter(r=>r.op==='INS').map(r=>r.vig+'|'+r.uni)), ch=new Set();
  const K={rem:0,real:0,bm:0,bmV:0,viag:0,frota:0,cReal:0,cRef:0,cRem:0,L,ids};
  L.forEach(r=>{ K.rem+=r.rem; K.real+=r.real; K.viag+=r.vPrim+r.vRec+r.vNot+(r.vSea||0); K.frota+=r.frota; ch.add(r.vig+'|'+r.op+'|'+r.uni); });
  const vu=new Set(); ch.forEach(k=>{ const [v,op,u]=k.split('|'); if(op==='EMP'&&!vu.has(v+u)){ vu.add(v+u); const b=CT_BM[v+'|'+u]; if(b){ K.bm+=b.km; K.bmV+=b.valor; } } });
  K.rem+=K.bm;
  const custo=k=>{ const o=FRC[k]; let real=0,ref=0,rem=0; if(o) Object.entries(o).forEach(([c,x])=>{ if(ids&&!ids.includes(c)) return; real+=x.real; ref+=x[rf]; rem+=x.rem; }); return {real,ref,rem}; };
  const kmDe=(v,op,u)=>KM.filter(r=>r.vig===v&&r.op===op&&r.uni===u).reduce((a,r)=>a+r.rem,0);
  const soma=(c,f)=>{ K.cReal+=c.real*f; K.cRef+=c.ref*f; K.cRem+=c.rem*f; };
  const feito=new Set();
  ch.forEach(k=>{ const [v,op,u]=k.split('|');
    if(op==='ROTA'||op==='VAN'){ const cv=custo(v+'|VAN|'+u);
      if(cv.real||cv.ref){ soma(custo(k),1); return; }               // Van com custo próprio
      if(feito.has(v+'|RV|'+u)) return; feito.add(v+'|RV|'+u);
      const kr=kmDe(v,'ROTA',u), kv=kmDe(v,'VAN',u), tot=kr+kv, cr=custo(v+'|ROTA|'+u); if(!tot){ soma(cr,op==='ROTA'?1:0); return; }
      const f=(ch.has(v+'|ROTA|'+u)?kr:0)/tot+(ch.has(v+'|VAN|'+u)?kv:0)/tot; soma(cr,f); return; }
    soma(custo(k),1); if(op==='EMP'&&!temIns.has(v+'|'+u)) soma(custo(v+'|INS|'+u),1); });
  return K.rem>0&&K.real>0?K:null; }
/* ativos do FT no recorte (média dos meses): equipamentos, operando e parados */
function ctAtivos(vigs,filtro){ let at=0,op=0,par=0,idade=0,n=0; const nv=vigs.length;
  vigs.forEach(v=>(CAP[v]||[]).forEach(e=>{ if(!filtro(e.op,e.uni)) return; at+=1/nv; if(e.ativo) op+=1/nv; else par+=1/nv; idade+=e.meses; n++; }));
  // Seara: as placas com km remunerado no mês (não há cadastro no FT)
  const sea=ctSea(); if(sea&&filtro('SEA','ANG')) vigs.forEach(v=>{ const m=sea.mes[v]; if(m&&m.placas.size){ at+=m.placas.size/nv; op+=m.placas.size/nv; } });
  return {at,op,par,idade:n?idade/n:null}; }

/* ── formatos ── */
const fR2=v=>v==null||!isFinite(v)?'—':'R$ '+br(v,2), fR3=v=>v==null||!isFinite(v)?'—':'R$ '+br(v,3);
function ctFmtInd(f){ return f==='pct'?(v=>v==null||!isFinite(v)?'—':br(v,1)+'%'):f==='time'?(v=>v==null||!isFinite(v)?'—':br(v/3600,1)+' h'):f==='mm'?(v=>v==null||!isFinite(v)?'—':br(v,1)+' mm'):f==='count'?(v=>v==null||!isFinite(v)?'—':br(v,Math.abs(v-Math.round(v))<1e-9?0:1)):(v=>v==null||!isFinite(v)?'—':br(v,1)); }
/* linhas do FT no nó: o pago e a diferença */
function ctFtRows(ft,real,n,rot){ if(ft==null||!isFinite(ft)) return [];
  const d=(real-ft)/n, P=CT_PAGO;
  return [[P==='FT'?'Pago FT (reconstr.)':P==='Seara'?'Pago Seara (tabela)':'Pago FT e Seara',fmtR(ft/n)],[P==='FT'?(rot||'Real − FT'):(rot||'Real − FT').replace(/FT$/,P==='Seara'?'Seara':'pago'),fmtSig(fmtR,d),corV(d,false)]]; }
/* gap de custo (menos é melhor): o impacto é o Δ com o sinal trocado */
function ctGapCusto(ref,real,n,R){ if(ref==null) return {ref:null,real:real/n,bom:false,rot:CT_REF_ROT()};
  const imp=-(real-ref)/n; return {ref:ref/n,real:real/n,bom:false,rot:CT_REF_ROT(),imp,pp:R&&R.cap?imp*(1-IR)*12/R.cap:null}; }

/* ── nó: id único, clique abre/recolhe; o ícone de tabela abre por unidade, projeto e mês ── */
/* o bottom mora DENTRO do card do indicador final, não num card à parte (Renan, 04/12/2026: "Direto pro bottom aqui. sem esses
   cards auxiliares"): cada seção = {tit, rows} desenhada embaixo do número, também nos cards com gap */
const ctSec=b=>b&&b.rows&&b.rows.length?{tit:b.t,rows:b.rows}:null;
const ctSecTop=o=>[o._top2F?{tit:'Bottom 5 · R$/km',rows:o._top2F.map(x=>[x[0],x[1],'cr',x[2]])}:null,o._topF?{tit:'Bottom 5 · R$',rows:o._topF.map(x=>[x[0],x[1],'cr'])}:null].filter(Boolean);
function ctNo(o,kidsFn){
  if(o.botNos){ const b=o.botNos.map(ctSec).filter(Boolean); if(b.length) o.bot=b; delete o.botNos; }
  o.ab=o.ab||(kidsFn||o.abv||o.abp?'x':null); o.kl=((o.kl||'')+' ctx').trim();
  if(o.abv&&o.g&&CT_YTD&&CT_YTD.vigs.length>1){ try{ const yy=o.abv(CT_YTD.vigs,CT_YTD.filtro); if(yy&&yy.ref!=null&&yy.real!=null) o.ytd={ref:yy.ref,real:yy.real}; }catch(e){} }
  const tab=o.abv||o.abp?`<span class="tn-tab" title="${o.abv?'Abrir por unidade, projeto e mês'+(o.abp?', e por placa':''):'Abrir por placa'}">⊞</span>`:'';
  // o fim de cada galho com dado por placa ganha um card "Maiores impactos" (as 4 placas que mais pesam contra nós, em R$),
  // aberto pelo + como os outros (Renan, 03/12/2026: "Deve ir abrindo até chegar na placa, não dentro dos cards… Deve sempre
  // checar em bottoms… E sempre focado no impacto financeiro"). Não entra no custo total, no pacote, na conta e nas lentes,
  // nem repete a lista que um filho já mostra (Km × Km rodado)
  const podeBot=!o.semBot&&o.abp&&CT_CTX&&!/\b(tot|pac|conta|lente)\b/.test(o.kl);
  const topDe=()=>{ if(o._topF!==undefined) return o._topF; let t=null; try{ const r=o.abp(CT_CTX.vigs,CT_CTX.filtro); if(r&&r.top&&r.top.length) t=r.top; o._top2F=r&&r.top2||null; }catch(e){} return o._topF=t; };
  if(!kidsFn&&podeBot&&topDe()) o.bot=(o.bot||[]).concat(ctSecTop(o));
  if(kidsFn){ if(CT_TUDO) CT_AB.add(o.id); const on=CT_AB.has(o.id); o.temKids=true; o.tag=`<span class="tn-x">${on?'−':'+'}</span>`+tab;
    if(on){ o.kids=kidsFn().filter(Boolean);
      // só o indicador FINAL ganha bottom: nó que ainda abre em outros indicadores (R$/km → R$/L e Km/L) deixa os bottoms para eles
      // (Renan, 03/12/2026: "não faz sentido abrir ainda os bottoms… Ideal vir do indicador final"); quem conta é filho com Δ contra uma referência (sinal, informação e composição não contam)
      const folha=!o.kids.some(k=>k.g&&k.g.ref!=null&&!/\bbot\b/.test(k.kl||''));
      if(podeBot&&folha){ const t=topDe(), j=t&&JSON.stringify(t); if(t&&!o.kids.some(k=>k._topF&&JSON.stringify(k._topF)===j)) o.bot=(o.bot||[]).concat(ctSecTop(o)); }
      if(!o.kids.length) delete o.kids; } }
  else o.tag=tab;
  return o; }
function ctBotNo(o,t){ return ctNo({id:o.id+'|bot',semBot:true,t:'Bottom 5 · R$',v:'',kl:'bot',s:'placas contra nós, em R$ por mês',rows:t.map(x=>[x[0],x[1],'cr']),abp:o.abp}); }

/* ═════ galho do km (composição: Dispersão de km, a mesma conta da Árvore de Km) ═════ */
function ctKmKids(px,vigs,filtro,K){
  const F=KM.filter(r=>vigs.includes(r.vig)&&filtro(r.op,r.uni)); if(!F.length) return [];
  const rev=CT_CTX&&CT_CTX.rev||{}, S=agKm(F,rev), n=S.n;
  const prim=ctNo({id:px+'|prim',t:'1ª viagem',v:fmtKm(S.kmPrim),s:'mapas × km por mapa do FT',rows:[['Mapas rodados',fmtN(S.vPrim)],['Km por mapa',S.vPrim?br(S.kmPrim/S.vPrim,1):'—'],['Mapas por ativo no mês',r1(dv(S.vPrim,S.frota))],...rowsPrev(S,'prim','mapa')],abp:(vv,ff)=>ctPlMapa(vv,ff,['prim','mkt'])},()=>[
    {id:px+'|teto',t:'Teto da 1ª viagem (T2)',v:fmtKm(S.tetoT2),s:`${MAPAS_MES} mapas × ativos × km por mapa`,g:{rot:'Teto',ref:S.tetoT2,real:S.kmPrimT2,bom:true,pot:true,fmt:fmtKmC,cols:['real','d','p'],imp:S.impNao/n,potRot:'Variável não recebido:'},rows:[['Ativos (média)',fmtN(S.frotaT2/n)],['Mapas possíveis',fmtN(S.possT2)]]},
    {id:px+'|nao',t:'Mapas que não rodaram (T2)',v:fmtKm(-S.kmNaoT2),cls:S.kmNaoT2>0?'cr':'',s:'possíveis − rodados, ao km por mapa',rows:[['Mapas',fmtN(S.naoT2)],['% dos possíveis',fmtP(S.possT2?S.naoT2/S.possT2:null)],['Por ativo no mês',r1(dv(S.naoT2,S.frotaT2))]]},
    {id:px+'|revi',t:'Revisão do km por mapa (T2)',v:S.mapRev?(S.revKm>=0?'+':'')+fmtKm(S.revKm):'—',cls:corV(S.revKm,true),s:'2ªQ − 1ªQ, sobre os mapas da 2ª quinzena',
      g:S.mapRev?{rot:'1ªQ',ref:S.km1,real:S.km2,bom:true,fmt:fmtKmC,cols:['ref','real','p'],imp:S.impRev/n}:null,rows:[['Km por mapa 1ªQ · 2ªQ',S.mapRev?br(S.km1/S.mapRev,1)+' · '+br(S.km2/S.mapRev,1):'—']]},
    {id:px+'|ptipo',t:'Rodado da 1ª viagem',v:'falta dado',kl:'falta',s:S.pv&&S.pv.prim&&S.pv.prim.np?'o hodômetro do mapa vem sem preenchimento: fica o km previsto pelo Roadshow, acima':'o hodômetro só aparece no abastecimento: sem o km rodado por tipo de viagem'}]);
  const remK=[prim,
    ctNo({id:px+'|rec',t:'Recarga',v:fmtKm(S.kmRec),rows:[['Recargas',fmtN(S.vRec)],['Km por recarga',S.vRec?br(S.kmRec/S.vRec,1):'—'],['Recargas por mapa',r2(dv(S.vRec,S.vPrim))],...rowsPrev(S,'rec','recarga')],abp:(vv,ff)=>ctPlMapa(vv,ff,['rec'])}),
    ctNo({id:px+'|not',t:'Noturna',v:fmtKm(S.kmNot),rows:[['Noturnas',fmtN(S.vNot)],['Km por noturna',S.vNot?br(S.kmNot/S.vNot,1):'—'],['Noturnas por mapa',r2(dv(S.vNot,S.vPrim))],...rowsPrev(S,'not','noturna')],abp:(vv,ff)=>ctPlMapa(vv,ff,['not'])})];
  if(K&&K.bm) remK.push({id:px+'|bm',t:'Balanço de massa',v:fmtKm(K.bm),s:'viagem sem CT-e, cobrada depois (Empurradas)',rows:[['Valor no remunerado',fmtR(K.bmV/n)],['R$/km do balanço',r2(dv(K.bmV,K.bm))],['Regra',`conta a conta desde ${CT_BM_INI||'—'}, rateado no ano`]]});
  if(S.kmSea>0) remK.push({id:px+'|sea',t:'Seara · km dos CT-es',v:fmtKm(S.kmSea),s:'aba Remunerado da Seara (por placa e mês)',rows:[['CT-es',fmtN(S.vSea)],['Km por CT-e',S.vSea?br(S.kmSea/S.vSea,1):'—']]});
  const outros=S.rem-S.kmPrim-S.kmRec-S.kmNot-S.kmSea; if(Math.abs(outros)>Math.max(1,S.rem*0.002)) remK.push({id:px+'|out',t:'Outros no remunerado',v:fmtKm(outros),s:'o que a Dispersão soma além de 1ª, recarga e noturna'});
  return [
    ctNo({id:px+'|rem',semBot:true,t:'Km remunerado',v:fmtKm(S.rem+(K?K.bm:0)),s:'o que o FT paga',rows:[['Ativos (média)',fmtN(S.frota/n)],['Por ativo no mês',fmtN(dv(S.rem,S.frota))],['Viagens por ativo no mês',r1(dv(S.viag,S.frota))],['Km por viagem',r1(dv(S.rem,S.viag))]],abp:ctPlKm},()=>remK),
    ctNo({id:px+'|real',abp:(vv,ff)=>ctPlKm(vv,ff,K&&K.ids),t:'Km rodado',v:fmtKm(S.real),s:'hodômetro do diesel (ERP) e a Dispersão'},
      ()=>[ctNo({id:px+'|real|inf',semBot:true,t:'Informações adicionais',v:'',kl:'bot',s:'o realizado contra o remunerado',rows:[['Por ativo no mês · rem.',fmtN(dv(S.real,S.frota))+' · '+fmtN(dv(S.rem,S.frota))],['Por viagem · rem.',r1(dv(S.real,S.viag))+' · '+r1(dv(S.rem,S.viag))],['Placas que rodaram · ativos',(S.plMes?r1(S.plMes/n):'—')+' · '+fmtN(S.frota/n)],['Km por placa no mês',fmtN(dv(S.plKm,S.plMes))]]})])];
}

/* bottom por unidade e projeto: quando a conta não tem dado por placa (lavação lançada sem placa, Arla…), o R$/km e o
   R$ por ativo abrem nas chaves que mais pesam contra nós (Renan, 03/12/2026: "Não tinha o bottom R$/km e R$?") */
function ctChaves(vigs,filtro){ const S=new Set(); (KM||[]).forEach(r=>{ if(vigs.includes(r.vig)&&filtro(r.op,r.uni)) S.add(r.op+'|'+r.uni); });
  vigs.forEach(v=>(CAP[v]||[]).forEach(e=>{ if(filtro(e.op,e.uni)) S.add(e.op+'|'+e.uni); })); return [...S].map(k=>k.split('|')); }
function ctUniBot(px,vigs,filtro,ids,ftC,modo){ const n=vigs.length, L=[];
  ctChaves(vigs,filtro).forEach(([op,u])=>{ const f=(o,uu)=>o===op&&uu===u; let imp=null;
    if(modo==='km'){ const K=ctKm(vigs,f,ids); if(!K||!(K.real>0)||!(K.rem>0)) return; const ref=CT_CMP==='ft'?(ftC?ctFT(vigs,f,ftC):null):K.cRef; if(ref==null) return;
      imp=(K.cReal/K.real-ref/K.rem)*K.real/n; }
    else { const a=ctAtivos(vigs,f), c=ctCusto(vigs,f,ids), r=ctRef(c,ftC?ctFT(vigs,f,ftC):null); if(!a.at||r==null) return; imp=(c.real-r)/n; }
    if(imp!=null&&isFinite(imp)&&imp>=0.5) L.push([u+' · '+(OPS[op]||op),imp]); });
  if(!L.length) return null; L.sort((a,b)=>b[1]-a[1]);
  return ctNo({id:px+'|bot',semBot:true,t:'Bottom 5 · R$',v:'',kl:'bot',s:'unidades e projetos contra nós, em R$ por mês',rows:L.slice(0,5).map(x=>[x[0],fmtSig(fmtR,x[1]),'cr'])}); }
const ctTemTop=(fn,vigs,filtro)=>{ if(!fn) return false; try{ const r=fn(vigs,filtro); return !!(r&&r.top&&r.top.length); }catch(e){ return false; } };
/* ═════ volume × taxa de uma conta variável ═════ */
function ctNoKm(px,vigs,filtro,ids,R,taxaKids,ftC,plRk){
  const K=ctKm(vigs,filtro,ids); if(!K) return null;
  const n=vigs.length, ref=CT_CMP==='ft'?(ftC?ctFT(vigs,filtro,ftC):null):K.cRef, rkR=ref!=null?ref/K.rem:null, rk=K.cReal/K.real, pp=v=>R&&R.cap?v*(1-IR)*12/R.cap:null;
  const iVol=rkR!=null?-(K.real-K.rem)*rkR/n:null, iPre=rkR!=null?-(rk-rkR)*K.real/n:null;
  const kmNo=ctNo({id:px+'|km',t:'Km',v:fmtKmG(K.real),s:`volume · Δ km × R$/km ${CT_REF_ROT().toLowerCase()}`,g:{ref:K.rem,real:K.real,bom:false,fmt:fmtKmC,rot:'Km rem.',cols:['ref','d','p'],imp:iVol,pp:iVol==null?null:pp(iVol)},
    rows:[['Viagens no mês',fmtN(K.viag/n)],['Km/viagem rem. · real',r1(dv(K.rem,K.viag))+' · '+r1(dv(K.real,K.viag))],...(K.bm?[['Balanço de massa no rem.',fmtKmG(K.bm)]]:[])],
    abv:(vv,ff)=>{ const k=ctKm(vv,ff,ids); return k?{ref:k.rem,real:k.real,fmt:fmtKmC,bom:false,rotRef:'Km rem.',rotReal:'Km rodado',km:true}:null; },abp:(vv,ff)=>ctPlKm(vv,ff,ids)},()=>ctKmKids(px+'|km',vigs,filtro,K));
  const rkNo=ctNo({id:px+'|rk',t:'R$/km',v:fR2(rk),s:'custo ÷ km rodado',g:{ref:rkR,real:rk,bom:false,fmt:fR2,rot:CT_REF_ROT(),imp:iPre,pp:iPre==null?null:pp(iPre)},
    rows:[[`R$/viagem ${CT_REF_ROT().toLowerCase()} · real`,K.viag&&ref!=null?fmtR(ref/K.viag).replace('R$ ','')+' · '+fmtR(K.cReal/K.viag).replace('R$ ',''):'—'],[`R$/ativo ${CT_REF_ROT().toLowerCase()} · real`,K.frota&&ref!=null?fmtR(ref/K.frota).replace('R$ ','')+' · '+fmtR(K.cReal/K.frota).replace('R$ ',''):'—']],
    abv:(vv,ff)=>{ const k=ctKm(vv,ff,ids); if(!k) return null; const rf=CT_CMP==='ft'?(ftC?ctFT(vv,ff,ftC):null):k.cRef; return {ref:rf!=null?rf/k.rem:null,real:k.cReal/k.real,fmt:fR2,bom:false}; },abp:plRk||undefined,botNos:taxaKids||ctTemTop(plRk,vigs,filtro)?null:[ctUniBot(px+'|rk',vigs,filtro,ids,ftC,'km')]},taxaKids?()=>taxaKids(K,px+'|rk'):null);
  return {K,kids:[kmNo,rkNo]}; }
/* ═════ volume × taxa de uma conta fixa: ativos × R$/ativo ═════ */
function ctNoAtivo(px,vigs,filtro,ids,ftC,plAt){
  const A=ctAtivos(vigs,filtro); if(!A.at) return null; const C=ctCusto(vigs,filtro,ids), n=vigs.length, ref=ctRef(C,ftC?ctFT(vigs,filtro,ftC):null);
  const ra=C.real/n/A.at, rr=ref!=null?ref/n/A.at:null;
  return [
    {id:px+'|at',t:'Ativos',v:fmtN(A.at),s:'equipamentos no FT (média do mês)',rows:[['Operando',fmtN(A.op)],['Parados ou inativos',fmtN(A.par)],['Idade média',A.idade==null?'—':br(A.idade/12,1)+' anos']]},
    ctNo({id:px+'|ra',t:'R$ por ativo',v:fmtR(ra),s:'custo do mês ÷ ativos',g:{ref:rr,real:ra,bom:false,fmt:fmtR,rot:CT_REF_ROT(),drv:true,imp:rr!=null?-(ra-rr)*A.at:null},
      abv:(vv,ff)=>{ const a=ctAtivos(vv,ff), c=ctCusto(vv,ff,ids), r=ctRef(c,ftC?ctFT(vv,ff,ftC):null); return a.at?{ref:r!=null?r/vv.length/a.at:null,real:c.real/vv.length/a.at,fmt:fmtR,bom:false}:null; },abp:plAt||undefined,botNos:ctTemTop(plAt,vigs,filtro)?null:[ctUniBot(px+'|ra',vigs,filtro,ids,ftC,'ativo')]})]; }

/* ═════ combustível: a lógica da Árvore de Combustível ═════ */
/* linhas do consumo: a aba Km/L (Ambev) e as placas da Seara (aba Combustível + Base Remunerado), no mesmo formato.
   Na Seara o Km/L e o preço remunerados são da PLACA (r.sea): Km/L rem = Σkm ÷ Σ(km ÷ KmPorLitro), a conta da Árvore da Seara */
function ctConsRows(){ const sea=ctSea(), ok=sea?new Set(sea.km.map(r=>r.vig)):null;
  const S=sea?sea.pl.filter(p=>ok.has(p.vig)).map(p=>({vig:p.vig,op:'SEA',uni:'ANG',n3:'DISTRIBUICAO URBANA - ANG',placa:p.orig||p.placa,modelo:p.modelo,fuel:'',km:p.km,lit:p.lit,tot:p.tot,remMed:p.kmL,remMod:p.kmL,pRem:p.pRem,sea:true})):[];
  if(!CT.cons&&!S.length) return null; return (CT.cons||[]).concat(S); }
function ctCombAgg(vigs,filtro){
  const C=ctConsRows(); if(!C) return null; const P=CT.rsl;
  let km=0,lit=0,tot=0,rxl=0,litR=0,nL=0; const proj={}, uni={}, SE={km:0,lit:0,totL:0,kmB:0,litB:0};
  C.forEach(r=>{ if(!vigs.includes(r.vig)||!filtro(r.op,r.uni)) return; nL++;
    km+=r.km; lit+=r.lit; if(r.tot>0) tot+=r.tot;
    const pr=r.sea?(r.pRem>0?r.pRem:null):P?ctPreco(P.L1,P.L2,r):null; if(pr>0){ rxl+=pr*r.lit; litR+=r.lit; }
    if(r.sea){ SE.km+=r.km; SE.lit+=r.lit; if(r.lit>0&&r.tot>0) SE.totL+=r.tot; if(r.remMed>0&&r.km>0){ SE.kmB+=r.km; SE.litB+=r.km/r.remMed; } return; }
    const pk=r.n3+'|'+r.vig, pp=proj[pk]=proj[pk]||{s:0,c:0,km:0}; if(r.remMed>0){ pp.s+=r.remMed; pp.c++; } pp.km+=r.km;
    const o=uni[r.uni]=uni[r.uni]||{km:0,lit:0,pkm:0,kmp:0,proj:{}}; o.km+=r.km; o.lit+=r.lit;
    const rsl=r.lit>0?r.tot/r.lit:0, prc=pr>0?pr:rsl; if(r.km>0&&prc>0){ o.pkm+=prc*r.km; o.kmp+=r.km; }
    const q=o.proj[pk]=o.proj[pk]||{s:0,c:0,km:0}; if(r.remMed>0){ q.s+=r.remMed; q.c++; } q.km+=r.km; });
  let litEsp=0; Object.values(proj).forEach(v=>{ const rp=v.c?v.s/v.c:null; if(rp>0&&v.km>0) litEsp+=v.km/rp; });
  let efic=0, nE=0; Object.values(uni).forEach(o=>{ let le=0; Object.values(o.proj).forEach(v=>{ const rp=v.c?v.s/v.c:null; if(rp>0&&v.km>0) le+=v.km/rp; });
    const pr=o.kmp>0?o.pkm/o.kmp:0; if(le>0&&o.lit>0&&o.km>0&&pr>0){ efic+=(o.lit-le)*pr; nE++; } });
  // Seara: litros previstos pelo Km/L de cada placa; a eficiência ao R$/L pago (a conta da Árvore da Seara)
  if(SE.litB>0){ const le=SE.km*SE.litB/SE.kmB; litEsp+=le; if(SE.lit>0&&SE.totL>0){ efic+=(SE.lit-le)*SE.totL/SE.lit; nE++; } }
  if(!nL&&!CT.cons) return null;
  return {km,lit,tot,kmLRem:litEsp>0?km/litEsp:null,kmLReal:lit>0?km/lit:null,rsLRem:litR>0?rxl/litR:null,rsLReal:lit>0?tot/lit:null,
    preco:litR>0?tot-rxl:null,efic:nE?efic:null}; }
function ctCombKids(px,vigs,filtro,K,R){
  const n=vigs.length, B=ctCombAgg(vigs,filtro);
  if(!B) return [{id:px+'|carr',t:'Km/L e R$/L',v:CT_ERR.cons?'sem leitura':'carregando…',s:CT_ERR.cons||'aba Km/L do consumo'}];
  const b=window.ArvImpacto?ArvImpacto.calc({custoRem:K.cRem,custoReal:K.cReal,kmRem:K.rem,kmReal:K.real,rsLRem:B.rsLRem,rsLReal:B.rsLReal,kmLRem:B.kmLRem,kmLReal:B.kmLReal,
    impPrecoBase:B.preco,impEficBase:B.efic,kmBase:B.km,litBase:B.lit,totBase:B.tot}):null;
  const pp=v=>R&&R.cap&&v!=null?v*(1-IR)*12/R.cap:null, im=v=>v==null?null:-v/n;
  const rsl=ctNo({id:px+'|rsl',t:'R$/L · preço',v:fR3(B.rsLReal),s:'R$ abastecido ÷ litros (ERP)',g:{ref:B.rsLRem,real:B.rsLReal,bom:false,fmt:fR3,rot:'Rem. FT',imp:im(b&&b.preco),pp:pp(im(b&&b.preco))},
    rows:[['Litros no mês',fmtN(B.lit/n)],['R$ abastecido no mês',fmtR(B.tot/n)]],abv:(vv,ff)=>{ const x=ctCombAgg(vv,ff); return x?{ref:x.rsLRem,real:x.rsLReal,fmt:fR3,bom:false}:null; },abp:ctPlRsl},()=>ctRslKids(px+'|rsl',vigs,filtro,B));
  const kml=ctNo({id:px+'|kml',t:'Km/L · eficiência',v:B.kmLReal==null?'—':br(B.kmLReal,2),s:'km ÷ litros (ERP) · rem. pela régua de litros',g:{ref:B.kmLRem,real:B.kmLReal,bom:true,fmt:x=>br(x,2),rot:'Rem. FT',imp:im(b&&b.efic),pp:pp(im(b&&b.efic))},
    rows:[['Km com abastecimento',fmtKmG(B.km/n)]],abv:(vv,ff)=>{ const x=ctCombAgg(vv,ff); return x?{ref:x.kmLRem,real:x.kmLReal,fmt:x2=>br(x2,2),bom:true}:null; },abp:ctPlKml},()=>ctKmlKids(px+'|kml',vigs,filtro,B));
  const out=[rsl,kml];
  if(b&&b.dif!=null&&(!ArvImpacto.ehAdmin||ArvImpacto.ehAdmin())) out.push({id:px+'|dif',t:'Diferença DRE × bases',v:fmtSig(fmtR,b.dif/n),cls:corV(-b.dif,true),s:'o que preço e eficiência não explicam no R$/km',
    rows:[['Lado remunerado',fmtSig(fmtR,b.difRem/n)],['Lado realizado',fmtSig(fmtR,b.difReal/n)],['R$/km pelas bases · rem.',r2(b.rkBaseRem)]]});
  return out; }
function ctRslKids(px,vigs,filtro,B){
  const n=vigs.length, C=ctConsRows(), P=CT.rsl, out=[];
  // sem o card Preço pago × ANP (Renan, 03/12/2026: "Pra que comparar com ANP, se o que importa é o que a Ambev nos remunera?")
  // informações do preço contra o remunerado (Renan, 03/12/2026: "Pode ter infos e bottom")
  { const L=ctPlCons(vigs,filtro)||[]; let nAc=0,lAc=0,lR=0,aS=0,aL=0; L.forEach(o=>{ aS+=o.anpS; aL+=o.anpL; const r=ctPrRem(o); if(r==null||!(o.litR>0)) return; lR+=o.litR; if(o.totR/o.litR>r){ nAc++; lAc+=o.litR; } });
    out.push(ctNo({id:px+'|inf',semBot:true,t:'Informações adicionais',v:'',kl:'bot',s:'o preço pago contra o remunerado',
      rows:[['Litros no mês',fmtKmC(B.lit/n)],['R$ abastecido no mês',fmtR(B.tot/n)],['R$/L pago · rem.',fR3(B.rsLReal)+' · '+fR3(B.rsLRem)],['ANP média',fR3(aL?aS/aL:null)],
        ['Placas acima do rem.',fmtN(nAc)+' de '+fmtN(L.filter(o=>o.litR>0).length)],['% dos litros acima do rem.',fmtP(lR?lAc/lR:null)]]})); }
  const unis=UNIS.filter(u=>OP_ORD.some(op=>filtro(op,u)));
  const api={}; let falta=false; vigs.forEach(v=>{ const a=CT.api[v]; if(a===undefined){ falta=true; ctLeApi(v); return; } (a||[]).forEach(r=>{ if(!unis.includes(r.unidade)) return; const s=r.sistema||'—', o=api[s]=api[s]||{l:0,v:0}; o.l+=+r.litros||0; o.v+=+r.valor||0; }); });
  const ss=Object.entries(api).sort((a,b)=>b[1].l-a[1].l);
  out.push(ctNo({abp:ctPlApi,id:px+'|api',t:'Por sistema de abastecimento',v:falta?'carregando…':ss.length?fmtN(ss.reduce((a,x)=>a+x[1].l,0)/n)+' L':'—',s:'Pró-Frotas · Gasola · SUMA (por unidade)',
    rows:ss.map(([s,o])=>[{PROFROTAS:'Pró-Frotas',GASOLA:'Gasola',SUMA:'SUMA'}[s]||s,fR3(o.l?o.v/o.l:null)+' · '+fmtN(o.l/n)+' L']),kl:'sinal'}));
  return out; }
function ctKmlKids(px,vigs,filtro,B){
  const n=vigs.length, C=ctConsRows(), out=[]; if(!C) return out;
  const pRem=B.rsLRem||B.rsLReal||0;
  // informações do consumo contra o remunerado
  { const L=ctPlCons(vigs,filtro)||[]; let nAb=0,nT=0; L.forEach(o=>{ if(!(o.litEsp>0)) return; nT++; if(o.litB>o.litEsp) nAb++; });
    const litEsp=B.kmLRem?B.km/B.kmLRem:null;
    out.push(ctNo({id:px+'|inf',semBot:true,t:'Informações adicionais',v:'',kl:'bot',s:'o consumo contra o remunerado',
      rows:[['Km com abastecimento',fmtKmC(B.km/n)],['Litros · previstos',fmtKmC(B.lit/n)+' · '+(litEsp==null?'—':fmtKmC(litEsp/n))],['Litros a mais',litEsp==null?'—':fmtSig(fmtKmC,(B.lit-litEsp)/n)],
        ['Km/L real · rem.',(B.kmLReal==null?'—':br(B.kmLReal,2))+' · '+(B.kmLRem==null?'—':br(B.kmLRem,2))],['Placas abaixo do rem.',fmtN(nAb)+' de '+fmtN(nT)]]})); }
  // a régua do FT (média simples das placas ativas do projeto) × o Km/L do modelo de cada placa que rodou
  let litMed=0, litMod=0; const proj={};
  C.forEach(r=>{ if(r.sea||!vigs.includes(r.vig)||!filtro(r.op,r.uni)) return; const pk=r.n3+'|'+r.vig, o=proj[pk]=proj[pk]||{s:0,c:0,km:0,lm:0,ok:true};
    if(r.remMed>0){ o.s+=r.remMed; o.c++; } o.km+=r.km; if(r.km>0){ if(r.remMod>0) o.lm+=r.km/r.remMod; else o.ok=false; } });
  Object.values(proj).forEach(o=>{ const rp=o.c?o.s/o.c:null; if(rp>0&&o.km>0&&o.ok){ litMed+=o.km/rp; litMod+=o.lm; } });
  if(litMed&&litMod){ const ef=(litMed-litMod)*pRem;
    out.push({id:px+'|regua',t:'Régua do FT (média simples)',v:fmtSig(fmtR,ef/n),cls:corV(ef,true),s:'litros pagos pela média × pelo modelo de cada placa que rodou',
      rows:[['Litros pela média simples',fmtN(litMed/n)],['Litros pelo modelo das placas',fmtN(litMod/n)]]}); }
  // placas que gastaram mais de 15% acima do Km/L do próprio modelo
  let nPl=0, kmPl=0, kmT=0, litA=0; const pls={};
  C.forEach(r=>{ if(!vigs.includes(r.vig)||!filtro(r.op,r.uni)||!(r.km>0)) return; kmT+=r.km; if(!(r.remMod>0)||!(r.lit>0)) return;
    const esp=r.km/r.remMod; if(r.lit>esp*1.15){ nPl++; kmPl+=r.km; litA+=r.lit-esp; const p=pls[r.placa]=pls[r.placa]||{l:0,m:r.modelo}; p.l+=r.lit-esp; } });
  const top=Object.entries(pls).sort((a,b)=>b[1].l-a[1].l).slice(0,3);
  out.push(ctNo({abp:ctPlAbaixo,id:px+'|plab',t:'Placas abaixo do modelo',v:fmtR(-litA*pRem/n),cls:litA>0?'cr':'',s:'Km/L real mais de 15% abaixo do modelo da placa',
    rows:[['Placa-mês',fmtN(nPl)],['% do km',fmtP(kmT?kmPl/kmT:null)],['Litros a mais no mês',fmtN(litA/n)]]}));
  // abastecimento com erro (Correção de Anomalias de Combustível)
  if(CT.anom){ let ab=0,aj=0,ok=0,rs=0; CT.anom.forEach(a=>{ if(!vigs.includes(a.vig)) return; if(a.op?!filtro(a.op,a.uni):!OP_ORD.some(op=>filtro(op,a.uni))) return;
      if(a.sit==='ajustado') aj++; else if(a.sit==='correto'||a.sit==='corrigido') ok++; else { ab++; rs+=a.rs; } });
    out.push(ctNo({abp:ctPlAnom,id:px+'|anom',t:'Abastecimento com erro',v:fmtN(ab)+' em aberto',cls:ab?'cr':'',s:'Km/L do mês fora de ±35% do modelo',rows:[['Ajustadas pelas APIs',fmtN(aj)],['Corrigidas ou certas',fmtN(ok)],['R$ em jogo (em aberto)',fmtR(rs)]],kl:'sinal'})); }
  // condução (DriverPro): só onde há telemetria com motorista
  const ce=(CT.ce||[]).filter(x=>vigs.includes(x.vig)&&filtro(x.op,x.uni));
  if(ce.length){ const km=ce.reduce((a,x)=>a+x.km,0), nota=km?ce.reduce((a,x)=>a+x.nota*x.km,0)/km:null;
    out.push({id:px+'|ce',t:'Condução (DriverPro)',v:nota==null?'—':br(nota,1),s:'nota média ponderada pelo km',g:{ref:75,real:nota,bom:true,rot:'Meta',fmt:x=>br(x,1),cols:['ref','d']},rows:[['Motorista-mês',fmtN(ce.length)]],kl:'sinal'}); }
  else out.push({id:px+'|ce',t:'Condução',v:'sem telemetria',kl:'falta',s:'DriverPro só na Empurrada de Piraí'});
  return out; }

/* ═════ indicadores (Gerot · Ginfo · Carta), com a ligação de cada um com o desvio do pacote nas unidades ═════ */
function ctIndAgg(field,vigs,filtro){ if(!CT.ger) return null;
  const L=CT.ger.filter(x=>x.field===field&&vigs.includes(x.vig)&&x.ops.some(op=>filtro(op,x.uni))); if(!L.length) return null;
  // contagem (OS vencida, saída com OS crítica): soma das unidades no mês, não a média (Renan, 03/12/2026: "Não é a quantidade?")
  const cont=(CT_IND[field]||{}).fmt==='count', div=cont?vigs.length:L.length, ms=L.filter(x=>x.meta!=null);
  const real=L.reduce((a,x)=>a+x.real,0)/div;
  return {real,meta:ms.length?ms.reduce((a,x)=>a+x.meta,0)/(cont?vigs.length:ms.length):null,n:L.length,L}; }
/* as unidades mais longe da meta no indicador (o ramo de baixo do indicador, como os maiores impactos das contas) */
function ctIndBot(px,field,A){ const d=CT_IND[field], f=ctFmtInd(d.fmt), cont=d.fmt==='count', G={};
  A.L.forEach(x=>{ const o=G[x.uni]=G[x.uni]||{s:0,m:0,nm:0,c:0}; o.s+=x.real; o.c++; if(x.meta!=null){ o.m+=x.meta; o.nm++; } });
  const L=Object.entries(G).map(([u,o])=>{ const real=cont?o.s/A.nv:o.s/o.c, meta=o.nm?(cont?o.m/A.nv:o.m/o.nm):null;
    const gap=meta==null?null:(d.dir==='higher'?meta-real:real-meta); return {u,real,meta,gap}; })
    .filter(x=>x.gap!=null&&x.gap>1e-9).sort((a,b)=>b.gap-a.gap).slice(0,5);
  if(!L.length) return null;
  return ctNo({id:px+'|bot',semBot:true,t:'Piores unidades',v:'',kl:'bot',s:'as mais longe da meta'+(cont?', em quantidade':''),rows:L.map(x=>[x.u,f(x.real)+(x.meta!=null?' · meta '+f(x.meta):''),'cr'])}); }
/* r de Pearson entre o indicador e o desvio do pacote, unidade × mês (todos os meses e unidades: a rede) */
function ctLiga(field,pac){
  _ctRedes=_ctRedes||{}; const k=field+'|'+pac; if(_ctRedes[k]!==undefined) return _ctRedes[k];
  if(!CT.ger||!window.Estat) return null;
  const x=[], y=[];
  CT.ger.filter(r=>r.field===field).forEach(r=>{ let real=0,rem=0; r.ops.forEach(op=>{ const o=FR[r.vig+'|'+op+'|'+r.uni]; if(o&&o[pac]){ real+=o[pac].real; rem+=o[pac].rem; } });
    if(rem>0){ x.push(r.real); y.push((real-rem)/rem); } });
  const p=x.length>=Estat.N_MIN?Estat.pearson(x,y):null;
  return _ctRedes[k]=p&&isFinite(p.r)?{r:p.r,n:p.n,p:p.p}:null; }
function ctLigaTxt(field,pac){ const L=ctLiga(field,pac), d=CT_IND[field]; if(!L) return 'ligação: poucos pontos';
  const a=Math.abs(L.r), f=a>=.5?'forte':a>=.3?'moderada':a>=.15?'fraca':'quase nenhuma';
  if(a<.15) return 'ligação com o desvio: quase nenhuma';
  const certo=d.dir==='higher'?L.r<0:L.r>0;
  return `ligação ${f} com o desvio${certo?'':' (sentido contrário)'}${L.p<0.05?'':' · pode ser acaso'}`; }
function ctNoInd(px,field,vigs,filtro,pac){ const d=CT_IND[field], A=ctIndAgg(field,vigs,filtro), f=ctFmtInd(d.fmt);
  if(!A) return {id:px+'|'+field,t:d.t,v:CT.ger?'sem dado':CT_ERR.ger?'sem leitura':'carregando…',kl:'sinal'};
  A.nv=vigs.length; const bot=ctIndBot(px+'|'+field,field,A);
  return ctNo({id:px+'|'+field,t:d.t,v:f(A.real),kl:'sinal',s:ctLigaTxt(field,pac),g:A.meta!=null?{ref:A.meta,real:A.real,bom:d.dir==='higher',rot:'Meta',fmt:f,cols:['ref','d']}:null,
    abv:(vv,ff)=>{ const x=ctIndAgg(field,vv,ff); return x?{ref:x.meta,real:x.real,fmt:f,bom:d.dir==='higher',ind:true}:null; },botNos:[bot]}); }
function ctFam(px,t,s,fields,vigs,filtro,pac,extra){ return ctNo({id:px,t,v:'',s,kl:'fam'},()=>[...fields.map(f=>ctNoInd(px,f,vigs,filtro,pac)),...(extra||[])]); }
/* Carta de Custos no recorte, nas contas pedidas */
function ctCarta(vigs,filtro,ids){ if(!CT.carta) return null;
  return CT.carta.filter(l=>vigs.includes(l.vig)&&(!ids||ids.includes(l.cta))&&(l.op?filtro(l.op,l.uni):OP_ORD.some(op=>filtro(op,l.uni)))); }
/* nome longo (fornecedor) abreviado para caber na linha do card; o nome inteiro fica na tabela do ⊞ */
const CT_ABV=[[/\b(LTDA|EIRELI|ME|EPP|S\.?\/?A)\b\.?/g,''],[/\bSERVI[CÇ]OS?\b/g,'SERV.'],[/\bSERVICE\b/g,'SERV.'],[/\bCOM[EÉ]RCIO\b/g,'COM.'],[/\bTRANSPORTES?\b/g,'TRANSP.'],
  [/\bMANUTEN[CÇ][AÃ]O\b/g,'MANUT.'],[/\bDISTRIBUIDORA\b/g,'DIST.'],[/\bAUTOMOTIVOS?\b/g,'AUTOM.'],[/\bPE[CÇ]AS\b/g,'PÇS'],[/\bVE[IÍ]CULOS\b/g,'VEÍC.'],[/\bCAMINH[OÕ]ES\b/g,'CAM.'],
  [/\bIND[UÚ]STRIA\b/g,'IND.'],[/\bEQUIPAMENTOS\b/g,'EQUIP.'],[/\bMEC[AÂ]NICA\b/g,'MEC.'],[/\bRETIFICA\b/g,'RET.'],[/\bBRASIL\b/g,'BR'],[/\b(DE|DA|DO|DOS|DAS|E)\b/g,'']];
const ctAbrev=(t,max=18)=>{ let x=String(t||''); if(x.length<=max) return x; const u=x.toUpperCase()===x;
  if(u) CT_ABV.forEach(([r,b])=>{ x=x.replace(r,b); }); x=x.replace(/\s+/g,' ').trim();
  if(x.length>max){ const w=x.split(' '); while(w.length>1&&w.join(' ').length>max) w.pop(); x=w.join(' '); if(x.length>max) x=x.slice(0,max-1)+'.'; }
  return x; };
const pl=(n,um,mais)=>fmtN(n)+' '+(Math.round(n)===1?um:mais);
const ctTop=(L,k,n)=>{ const g={}; L.forEach(l=>{ g[l[k]]=(g[l[k]]||0)+l.valor; }); return Object.entries(g).sort((a,b)=>b[1]-a[1]).slice(0,n); };
function ctCartaKids(px,vigs,filtro,ids,nome){ const n=vigs.length, L=ctCarta(vigs,filtro,ids);
  if(!L) return [{id:px+'|carta',t:'Carta de Custos',v:CT_ERR.carta?'sem leitura':'carregando…',s:CT_ERR.carta||''}];
  const tot=L.reduce((a,l)=>a+l.valor,0); if(!L.length) return [{id:px+'|carta',t:'Carta de Custos',v:'sem lançamento',s:'nada lançado no recorte'}];
  const pct=v=>tot?' ('+br(v/tot*100,0)+'%)':'';
  const abp=(vv,ff)=>ctPlCarta(vv,ff,ids,nome==='manutenção');
  return [ctNo({abp,id:px+'|grp',t:'Por grupo',v:fmtR(tot/n),s:`${nome} lançado na Carta`,rows:ctTop(L,'grupo',6).map(([g,v])=>[ctAbrev(g,22),fmtR(v/n)+pct(v)])}),
    ctNo({abp,id:px+'|pla',t:'Por placa',v:pl(new Set(L.map(l=>l.placa).filter(Boolean)).size,'placa','placas'),s:'as que mais custaram',rows:ctTop(L.filter(l=>l.placa),'placa',6).map(([p,v])=>[p,fmtR(v/n)+pct(v)])}),
    ctNo({abp,id:px+'|for',t:'Por fornecedor',v:pl(new Set(L.map(l=>l.forn)).size,'fornecedor','fornecedores'),s:'concentração e preço',rows:ctTop(L,'forn',5).map(([f,v])=>[ctAbrev(f),fmtR(v/n)+pct(v)])})]; }
/* pago pelo FT na manutenção, placa a placa: carência (FT paga zero), BID/contrato e zero fora da carência */
function ctManFT(px,vigs,filtro,K){ let car=0,rec=0,zero=0,soma=0,nv=vigs.length,tem=false;
  vigs.forEach(v=>(CAP[v]||[]).forEach(e=>{ if(!filtro(e.op,e.uni)||!e.ativo||e.man==null) return; tem=true;
    if(e.man>0){ rec+=1/nv; soma+=e.man/nv; } else if(e.free>0&&e.vida<=e.free) car+=1/nv; else zero+=1/nv; }));
  if(!tem){ const f=ctSoSea(filtro)?ctFT(vigs,filtro,['manut']):null;
    if(f!=null&&K&&K.rem) return {id:px+'|ftp',t:'R$/km pago (tabela da Seara)',v:fR2(f/K.rem),s:'manutenção e lubrificante da Base Remunerado × km remunerado',rows:[['Pago no mês',fmtR(f/nv)]]};
    return {id:px+'|ftp',t:'R$/km pago (FT)',v:'—',s:'sem o campo de manutenção no FT do recorte'}; }
  return ctNo({abp:(vv,ff)=>ctPlManFT(vv,ff),id:px+'|ftp',t:'R$/km pago (FT)',v:fR2(rec?soma/rec:null),s:'média das placas ativas que recebem',rows:[['Placas recebendo',fmtN(rec)],['Em carência (FT paga 0)',fmtN(car)],['Zero fora da carência',fmtN(zero),zero>0?'cr':'']]},
    ()=>[ctNo({abp:(vv,ff)=>ctPlManFT(vv,ff,'car'),id:px+'|ftp|car',t:'Carência',v:pl(car,'placa','placas'),s:'placa nova: o fabricante cobre, o FT paga zero'}),
      ctNo({abp:(vv,ff)=>ctPlManFT(vv,ff,'rec'),id:px+'|ftp|bid',t:'BID ou contrato',v:pl(rec,'placa','placas'),s:'o menor dos dois por placa (Book do Operador)',rows:[['R$/km médio pago',fR2(rec?soma/rec:null)]]}),
      ctNo({abp:(vv,ff)=>ctPlManFT(vv,ff,'zero'),id:px+'|ftp|zero',t:'Zero fora da carência',v:pl(zero,'placa','placas'),cls:zero>0?'cr':'',s:'ativas, depois da carência e sem R$/km de manutenção',kl:zero>0?'':'sinal'})]); }
function ctManKids(px,vigs,filtro,ids,K){
  const n=vigs.length, L=ctCarta(vigs,filtro,ids)||[], A=ctAtivos(vigs,filtro), C=ctCusto(vigs,filtro,ids);
  const reinc=(()=>{ const g={}; L.forEach(l=>{ if(!l.placa) return; const k=l.placa+'|'+l.grupo; g[k]=(g[k]||0)+1; }); return Object.values(g).filter(c=>c>1).length; })();
  const man=L.filter(l=>!l.robo), forn=ctTop(L,'forn',1)[0], tot=L.reduce((a,l)=>a+l.valor,0);
  const sin=(pf,id,t,v,s,rows,cls)=>({id:px+'|ind|'+pf+'|'+id,t,v,s,rows,cls,kl:'sinal'});
  return [ctManFT(px,vigs,filtro,K),
    ctNo({id:px+'|gas',t:'R$/km gasto (Carta)',v:fmtR(tot/n),s:'lançado na Carta de Custos no mês'},()=>ctCartaKids(px+'|gas',vigs,filtro,ids,'manutenção')),
    ctNo({id:px+'|ind',t:'Indicadores',v:'6 famílias',s:'sinal: não soma no R$, explica',kl:'fam'},()=>[
      ctFam(px+'|ind|prev','Prevenção','o que evita a quebra',['prev','conf','checkT','checkWH','osCritica'],vigs,filtro,'M'),
      ctFam(px+'|ind|resp','Resposta da oficina','quanto demora para voltar',['sla','mttr','osVenc'],vigs,filtro,'M'),
      ctFam(px+'|ind|conf','Confiabilidade','quanto o caminhão quebra',['mtbf','disp'],vigs,filtro,'M',[sin('conf','reinc','Reincidência',fmtN(reinc)+' placa-grupo','mesmo grupo 2 vezes ou mais na mesma placa (Carta)',null,reinc?'cr':'')]),
      ctNo({id:px+'|ind|frota',t:'Frota',v:'',s:'idade e custo por ativo',kl:'fam'},()=>[
        sin('frota','idade','Idade média',A.idade==null?'—':br(A.idade/12,1)+' anos','desde a entrada no FT'),
        sin('frota','cativo','Custo por ativo',fmtR(A.at?C.real/n/A.at:null),'R$ da conta por equipamento no mês',[['Ativos (média)',fmtN(A.at)]])]),
      ctNo({id:px+'|ind|comp',t:'Compra',v:'',s:'quanto pagamos',kl:'fam'},()=>[
        sin('comp','conc','Concentração de fornecedor',forn&&tot?br(forn[1]/tot*100,0)+'%':'—',forn?'maior: '+forn[0]:'Carta de Custos'),
        sin('comp','tick','Ticket médio',fmtR(man.length?man.reduce((a,l)=>a+l.valor,0)/man.length:null),'por lançamento (sem os de robô)',[['Lançamentos no mês',fmtN(man.length/n)]]),
        sin('comp','proc','Processo RC → OC → NF',fmtP(man.length?man.filter(l=>l.nf).length/man.length:null),'lançamentos com NF',[['Com RC',fmtP(man.length?man.filter(l=>l.rc).length/man.length:null)],['Com OC',fmtP(man.length?man.filter(l=>l.oc).length/man.length:null)]])]),
      ctFam(px+'|ind|cob','Cobrança da Ambev','desconto na receita da frota',['civf','stVeic','stEmp','blitz'],vigs,filtro,'M')])]; }
function ctPneuKids(px,vigs,filtro,ids,K){ const n=vigs.length;
  const ftp=ctFT(vigs,filtro,['pneu']);
  return [{id:px+'|ftp',t:'R$/km pago (FT)',v:fR2(ftp!=null&&K&&K.rem?ftp/K.rem:null),s:'(pneus × preço + recapes × preço do recape) ÷ vida em km',rows:[['Pago FT no mês (pacote)',fmtR(ftp==null?null:ftp/n)]]},
    ctNo({id:px+'|gas',t:'R$/km gasto (Carta)',v:'',s:'lançado na Carta de Custos'},()=>ctCartaKids(px+'|gas',vigs,filtro,ids,'pneu')),
    ctFam(px+'|ind','Indicadores','Prolog e Frota de Elite: vida do pneu',['pneus','pneuCalib','pneuAmp'],vigs,filtro,'P')]; }


/* ═════ abertura por PLACA: o menor nível de cada indicador (Renan, 01/12/2026: "Todo indicador que abrir e tiver
   nível de placa precisa ter a opção. A árvore é para identificarmos a causa raiz") ═════
   Cada nó leva abp(vigs, filtro) → {head, body, pe}. cols = [título, o=>valor, formato, classe(v,o), texto?] */
const ctMerc=p=>{ const D=window.DispersaoKm; return D&&D.merc?D.merc(p):String(p||'').toUpperCase().replace(/[^A-Z0-9]/g,''); };
const br2=v=>br(v,2);
/* imp (opcional) = impacto em R$ por mês da linha, positivo = contra nós: a tabela passa a ir do maior impacto
   contra nós para o maior a favor e devolve as 4 placas de maior impacto (top), que o card mostra (Renan, 03/12/2026:
   "Isso deveria ter em todos os indicadores finais das árvores. A última granularidade com o bottom 3 ou 4… E sempre
   focado no impacto financeiro" · "isso que importa na abertura") */
const CT_BOT=5;
function ctTopImp(L,imp){ const P=L.map(o=>({o,v:imp(o)})).filter(x=>x.v!=null&&isFinite(x.v)&&x.v>=0.5).sort((a,b)=>b.v-a.v);
  const t=P.slice(0,CT_BOT).map(x=>[x.o.placa||'(sem placa)',fmtSig(fmtR,x.v)]); t.soma=P.reduce((a,x)=>a+x.v,0); return t; }
/* o 2º bottom das taxas: as 5 placas com o R$/km mais acima da referência (Renan, 03/12/2026: "Bottom 5 R$/km e bottom 5 R$") */
// linha: placa · R$/km da placa (na cor do texto) · impacto em R$ (o que importa; a referência é a do projeto, já no card de cima)
function ctTopTaxa(L,tx,imp){ const P=L.map(o=>({o,g:tx.g(o)})).filter(x=>x.g!=null&&isFinite(x.g)&&x.g>=0.005).sort((a,b)=>b.g-a.g);
  return P.slice(0,CT_BOT).map(x=>{ const i=imp?imp(x.o):null; return [x.o.placa||'(sem placa)',i!=null&&isFinite(i)?fmtSig(fmtR,i):'—',fR2(tx.v(x.o))]; }); }
const ctEhPlaca=p=>/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(ctMerc(p));
function ctPlTab(L,cols,pe,ord,imp,tx){
  if(imp) L=L.slice().sort((a,b)=>{ const x=imp(a), y=imp(b); return (y==null?-1e15:y)-(x==null?-1e15:x); });
  else if(ord) L=L.slice().sort((a,b)=>ord(b)-ord(a));
  const mod=L.some(o=>o.modelo), n=L.length;
  // negrito só na placa e do Δ em diante (Renan, 03/12/2026: "Deixe só placa, e do Δ pra lá negrito")
  const bi=cols.findIndex(c=>/^[ΔΔ]/.test(c[0])), bw=i=>bi>=0&&i>=bi?'b':'nb';
  const head=`<tr><th>Placa</th>${mod?'<th>Modelo</th>':''}<th>Unidade</th><th>Projeto</th>${cols.map(c=>`<th${c[4]?'':' class="num"'}>${esc(c[0])}</th>`).join('')}</tr>`;
  const body=L.map(o=>`<tr><td class="conta b">${esc(o.placa||'(sem placa)')}</td>${mod?`<td class="conta nb mdl" title="${esc(o.modelo||'')}">${esc(o.modelo||'—')}</td>`:''}<td class="conta nb">${esc(o.uni||'—')}</td><td class="conta nb">${esc(OPS[o.op]||'—')}</td>`
    +cols.map((c,i)=>{ const v=c[1](o); if(c[4]) return `<td class="conta ${bw(i)} ${c[3]?c[3](v,o):''}">${esc(v==null||v===''?'—':v)}</td>`;
      const ok=v!=null&&isFinite(v); return `<td class="num ${bw(i)} ${ok&&c[3]?c[3](v,o):''}">${ok?esc(c[2](v)):'—'}</td>`; }).join('')+'</tr>').join('');
  const t2=tx?ctTopTaxa(L,tx,imp):null;
  return {head,body,pe:`${n} ${n===1?'placa':'placas'}. `+(pe||''),top:imp?ctTopImp(L,imp):null,top2:t2&&t2.length?t2:null}; }
const ctPorMes=n=>n>1?' Quantidades e R$ por mês (média do recorte).':'';
/* consumo por placa (aba Km/L do ERP e as placas da Seara): km, litros, R$, remunerado do projeto, do modelo e ANP */
function ctPlCons(vigs,filtro){ const C=ctConsRows(); if(!C) return null; const P=CT.rsl, G={};
  C.forEach(r=>{ if(!vigs.includes(r.vig)||!filtro(r.op,r.uni)||!r.placa) return; const k=r.placa+'|'+r.uni+'|'+r.op;
    const o=G[k]=G[k]||{placa:r.placa,modelo:r.modelo,uni:r.uni,op:r.op,km:0,lit:0,tot:0,kmB:0,litB:0,litEsp:0,kmM:0,litMod:0,rxl:0,litR:0,totR:0,anpS:0,anpL:0,anpT:0,acima:0,abN:0,abKm:0,abLit:0,abEsp:0};
    o.km+=r.km; o.lit+=r.lit; if(r.tot>0) o.tot+=r.tot; if(!o.modelo&&r.modelo) o.modelo=r.modelo;
    if(r.remMed>0&&r.km>0){ o.kmB+=r.km; o.litB+=r.lit; o.litEsp+=r.km/r.remMed; }
    if(r.remMod>0&&r.km>0){ o.kmM+=r.km; o.litMod+=r.km/r.remMod; if(r.lit>r.km/r.remMod*1.15){ o.abN++; o.abKm+=r.km; o.abLit+=r.lit; o.abEsp+=r.km/r.remMod; } }
    if(!(r.lit>0)) return;
    const pr=r.sea?(r.pRem>0?r.pRem:null):P?ctPreco(P.L1,P.L2,r):null; if(pr>0){ o.rxl+=pr*r.lit; o.litR+=r.lit; o.totR+=r.tot>0?r.tot:0; }
    const anp=!r.sea&&P?ctPreco(P.A1,P.A2,r):null; if(anp>0){ const pg=r.tot/r.lit; o.anpS+=anp*r.lit; o.anpL+=r.lit; o.anpT+=r.tot; if(pg>anp) o.acima+=(pg-anp)*r.lit; } });
  return Object.values(G); }
const ctPrRem=o=>o.litR>0?o.rxl/o.litR:null, ctPrReal=o=>o.lit>0&&o.tot>0?o.tot/o.lit:null, ctKmlRem=o=>o.litEsp>0?o.kmB/o.litEsp:null;
const ctSemCons=()=>({head:'',body:'',vazio:CT_ERR.cons?'Sem a leitura do consumo (aba Km/L).':'Carregando o consumo por placa…',pe:''});
function ctPlRsl(vv,ff){ const L=ctPlCons(vv,ff); if(!L) return ctSemCons(); const n=vv.length, d=o=>ctPrRem(o)==null?null:o.totR/o.litR-ctPrRem(o);
  return ctPlTab(L.filter(o=>o.lit>0),[['Litros',o=>o.lit/n,fmtN],['R$/L rem.',ctPrRem,fR3],['R$/L real',ctPrReal,fR3],['Δ',d,v=>fmtSig(fR3,v),v=>corV(v,false)],
    ['Δ%',o=>d(o)==null?null:d(o)/ctPrRem(o),fmtPs,v=>corV(v,false)],['Impacto R$',o=>o.litR>0?(o.totR-o.rxl)/n:null,v=>fmtSig(fmtR,v),v=>corV(v,false)]],
    'R$/L real = R$ abastecido ÷ litros de diesel (ERP). Impacto = (R$/L real − R$/L remunerado) × litros. Do maior impacto contra nós para o maior a favor.'+ctPorMes(n),null,o=>o.litR>0?(o.totR-o.rxl)/n:null); }
function ctPlKml(vv,ff){ const L=ctPlCons(vv,ff); if(!L) return ctSemCons(); const n=vv.length;
  const real=o=>o.lit>0?o.km/o.lit:null, mais=o=>o.litEsp>0?o.litB-o.litEsp:null, imp=o=>mais(o)==null?null:mais(o)*(ctPrRem(o)||ctPrReal(o)||0);
  return ctPlTab(L.filter(o=>o.lit>0||o.km>0),[['Km',o=>o.km/n,fmtN],['Litros',o=>o.lit/n,fmtN],['Km/L rem.',ctKmlRem,br2],['Km/L modelo',o=>o.litMod>0?o.kmM/o.litMod:null,br2],['Km/L real',real,br2],
    ['Δ%',o=>ctKmlRem(o)&&real(o)!=null?real(o)/ctKmlRem(o)-1:null,fmtPs,v=>corV(v,true)],['Litros a mais',o=>mais(o)==null?null:mais(o)/n,v=>fmtSig(fmtN,v),v=>corV(v,false)],
    ['Impacto R$',o=>imp(o)==null?null:imp(o)/n,v=>fmtSig(fmtR,v),v=>corV(v,false)]],
    'Km/L rem. = o remunerado do projeto da placa (FT; na Seara, o da própria placa). Litros a mais = litros abastecidos − km ÷ Km/L rem.; impacto ao R$/L remunerado. Do maior impacto contra nós para o maior a favor.'+ctPorMes(n),null,o=>imp(o)==null?null:imp(o)/n); }
function ctPlAnp(vv,ff){ const L=ctPlCons(vv,ff); if(!L) return ctSemCons(); const n=vv.length;
  return ctPlTab(L.filter(o=>o.anpL>0),[['Litros',o=>o.anpL/n,fmtN],['ANP',o=>o.anpS/o.anpL,fR3],['R$/L pago',o=>o.anpT/o.anpL,fR3],['Δ',o=>(o.anpT-o.anpS)/o.anpL,v=>fmtSig(fR3,v),v=>corV(v,false)],
    ['R$ acima da ANP',o=>o.acima/n,fmtR,v=>v>0?'cr':'']],'O FT paga o menor entre o nosso preço e a ANP: o que passa da ANP fica conosco. Só os abastecimentos acima da ANP somam.'+ctPorMes(n),null,o=>o.acima/n); }
function ctPlAbaixo(vv,ff){ const L=ctPlCons(vv,ff); if(!L) return ctSemCons(); const n=vv.length, pr=o=>ctPrRem(o)||ctPrReal(o)||0;
  return ctPlTab(L.filter(o=>o.abN>0),[['Meses abaixo',o=>o.abN,fmtN],['Km',o=>o.abKm/n,fmtN],['Km/L modelo',o=>o.abKm/o.abEsp,br2],['Km/L real',o=>o.abKm/o.abLit,br2],['Δ%',o=>o.abEsp/o.abLit-1,fmtPs,()=>'cr'],
    ['Litros a mais',o=>(o.abLit-o.abEsp)/n,fmtN,()=>'cr'],['R$',o=>(o.abLit-o.abEsp)*pr(o)/n,fmtR,()=>'cr']],
    'Só os meses em que a placa gastou mais de 15% acima do Km/L do próprio modelo. R$ ao R$/L remunerado.'+ctPorMes(n),null,o=>(o.abLit-o.abEsp)*pr(o)/n); }
/* Combustíveis em R$ (conta e pacote) e em R$/km, placa a placa */
function ctPlComb(vv,ff){ const L=ctPlCons(vv,ff); if(!L) return ctSemCons(); const n=vv.length;
  const rem=o=>o.litEsp>0&&ctPrRem(o)?o.litEsp*ctPrRem(o)*(o.km/o.kmB):null, d=o=>rem(o)==null?null:o.tot-rem(o);
  return ctPlTab(L.filter(o=>o.tot>0),[['Km',o=>o.km/n,fmtN],['Litros',o=>o.lit/n,fmtN],['R$ pelo rem.',o=>rem(o)==null?null:rem(o)/n,fmtR],['R$ abastecido',o=>o.tot/n,fmtR],
    ['Δ',o=>d(o)==null?null:d(o)/n,v=>fmtSig(fmtR,v),v=>corV(v,false)],['Δ%',o=>d(o)==null||!rem(o)?null:d(o)/rem(o),fmtPs,v=>corV(v,false)],['Km/L real',o=>o.lit>0?o.km/o.lit:null,br2],['R$/L real',ctPrReal,fR3]],
    'R$ abastecido = diesel no ERP (com impostos; a DRE é líquida e o Arla não tem placa). R$ pelo rem. = km ÷ Km/L remunerado × R$/L remunerado. Do maior Δ contra nós para o maior a favor.'+ctPorMes(n),null,o=>d(o)==null?null:d(o)/n); }
function ctPlRkComb(vv,ff){ const L=ctPlCons(vv,ff); if(!L) return ctSemCons(); const n=vv.length;
  const rem=o=>ctKmlRem(o)&&ctPrRem(o)?ctPrRem(o)/ctKmlRem(o):null, real=o=>o.km>0&&o.tot>0?o.tot/o.km:null, d=o=>rem(o)==null||real(o)==null?null:real(o)-rem(o);
  return ctPlTab(L.filter(o=>o.km>0),[['Km',o=>o.km/n,fmtN],['R$/km rem.',rem,fR2],['R$/km real',real,fR2],['Δ',d,v=>fmtSig(fR2,v),v=>corV(v,false)],['Δ%',o=>d(o)==null?null:d(o)/rem(o),fmtPs,v=>corV(v,false)],
    ['Impacto R$',o=>d(o)==null?null:d(o)*o.km/n,v=>fmtSig(fmtR,v),v=>corV(v,false)]],
    'R$/km real = R$ de diesel no ERP ÷ km da placa. R$/km rem. = R$/L remunerado ÷ Km/L remunerado. Impacto = Δ × km rodado.'+ctPorMes(n),null,o=>d(o)==null?null:d(o)*o.km/n,
    {g:o=>o.km/n>=300?d(o):null,v:real,r:rem}); }
/* km rodado × remunerado por placa: a mesma tabela da Árvore de Km */
function ctPlKm(vv,ff,ids){ if(typeof abPlaca!=='function'||!KM) return null; const RF={};
  // impacto da placa = dispersão km × R$/km de referência da(s) conta(s) na unidade e projeto dela (o mesmo do nó)
  const rkDe=(op,u)=>{ const k=op+'|'+u; if(k in RF) return RF[k]; const K=ctKm(vv,(o,uu)=>o===op&&uu===u,ids||null);
    const ref=K?(CT_CMP==='ft'?null:K.cRef/K.rem):null; return RF[k]=ref>0?ref:null; };
  return abPlaca(KM.filter(r=>vv.includes(r.vig)&&ff(r.op,r.uni)),rkDe,vv.length); }
/* mapas do 2art por placa (1ª viagem, recarga, noturna): lidos do banco quando a abertura pede */
function ctLeMapa(vig){ const k='mapa:'+vig; if(CT_P[k]) return CT_P[k]; CT.mapa=CT.mapa||{};
  CT_P[k]=todas(sb.from('remun_mapa').select('unidade,projeto,tipo,placa,placa_origem,km_ft,km_previsto,valor_pago,valor_ft,virado').eq('vigencia',vig))
    .then(rows=>{ CT.mapa[vig]=rows; ctRedesenha(); return rows; }).catch(e=>{ console.warn('remun_mapa indisponível:',e); CT.mapa[vig]=null; ctRedesenha(); return null; });
  return CT_P[k]; }
function ctPlMapa(vv,ff,tipos){ CT.mapa=CT.mapa||{}; let falta=false; const G={};
  vv.forEach(v=>{ const M=CT.mapa[v]; if(M===undefined){ falta=true; ctLeMapa(v); return; }
    (M||[]).forEach(r=>{ if(!tipos.includes(r.tipo)) return; const op=kmOp(r.projeto); let u=nu(r.unidade); if(u==='GOI') u='GNA'; if(!op||!ff(op,u)) return;
      const p=String(r.placa_origem||r.placa||'').toUpperCase(), o=G[p+'|'+u+'|'+op]=G[p+'|'+u+'|'+op]||{placa:p,uni:u,op,n:0,ft:0,np:0,prev:0,ftP:0,pago:0,vft:0,vir:0};
      o.n++; o.ft+=+r.km_ft||0; if(+r.km_previsto>0){ o.np++; o.prev+=+r.km_previsto; o.ftP+=+r.km_ft||0; } o.pago+=+r.valor_pago||0; o.vft+=+r.valor_ft||0; if(r.virado) o.vir++; }); });
  if(falta) return {head:'',body:'',vazio:'Carregando os mapas por placa…',pe:''};
  const n=vv.length, L=Object.values(G);
  if(!L.length) return {head:'',body:'',vazio:'Sem mapas por placa no recorte: só os meses importados pelo 2art (de out/26 em diante) e só Rota, Van e Auto Serviço.',pe:''};
  return ctPlTab(L,[['Mapas',o=>o.n/n,v=>fmtN(v,n>1?1:0)],['Km pago (FT)',o=>o.ft/n,fmtN],['Km por mapa',o=>o.n?o.ft/o.n:null,r1],['Km Roadshow',o=>o.np?o.prev/n:null,fmtN],
    ['Previsto − pago',o=>o.np?(o.prev-o.ftP)/n:null,v=>fmtSig(fmtN,v),v=>corV(v,false)],['Valor pago',o=>o.pago/n,fmtR],['Pago − FT',o=>o.vft?(o.pago-o.vft)/n:null,v=>fmtSig(fmtR,v),v=>corV(v,true)],['Virados',o=>o.vir/n,fmtN]],
    'Mapas do 2art da frota própria. Km pago = o km que o FT paga para o tipo na quinzena; previsto = o km do roteirizador, nos mapas que o trazem. Do maior valor a menos que o FT (FT − pago) para o maior a mais.'+ctPorMes(n),null,o=>o.vft?(o.vft-o.pago)/n:null); }
/* abastecimentos das APIs por placa e sistema */
function ctPlApi(vv,ff){ const unis=UNIS.filter(u=>OP_ORD.some(op=>ff(op,u))), G={}; let falta=false;
  vv.forEach(v=>{ const a=CT.api[v]; if(a===undefined){ falta=true; ctLeApi(v); return; } (a||[]).forEach(r=>{ if(!unis.includes(r.unidade)) return; const p=String(r.placa_origem||r.placa||'').toUpperCase();
    const o=G[p+'|'+r.unidade+'|'+r.sistema]=G[p+'|'+r.unidade+'|'+r.sistema]||{placa:p,uni:r.unidade,op:null,sis:r.sistema,l:0,v:0,n:0}; o.l+=+r.litros||0; o.v+=+r.valor||0; o.n++; }); });
  if(falta) return {head:'',body:'',vazio:'Carregando os abastecimentos das APIs…',pe:''};
  const n=vv.length, cons={}; (ctPlCons(vv,ff)||[]).forEach(o=>{ cons[ctMerc(o.placa)]=o; });
  const L=Object.values(G); L.forEach(o=>{ const c=cons[ctMerc(o.placa)]; if(c){ o.op=c.op; o.modelo=c.modelo; o.erp=c.lit; } });
  return ctPlTab(L,[['Sistema',o=>({PROFROTAS:'Pró-Frotas',GASOLA:'Gasola',SUMA:'SUMA'}[o.sis]||o.sis),null,null,true],['Abastecimentos',o=>o.n/n,v=>fmtN(v,n>1?1:0)],['Litros',o=>o.l/n,fmtN],['R$',o=>o.v/n,fmtR],['R$/L',o=>o.l?o.v/o.l:null,fR3],
    ['Litros no ERP',o=>o.erp==null?null:o.erp/n,fmtN],['API − ERP (L)',o=>o.erp==null?null:(o.l-o.erp)/n,v=>fmtSig(fmtN,v)]],
    'Diesel válido nas APIs (Pró-Frotas, Gasola, SUMA). Litros no ERP = o diesel da mesma placa na aba Km/L, para conferir o que entrou no ERP.'+ctPorMes(n),o=>o.l); }
/* abastecimento com erro: uma linha por placa e mês */
function ctPlAnom(vv,ff){ if(!CT.anom) return {head:'',body:'',vazio:'Carregando as anomalias…',pe:''};
  const SIT={erro:'Em aberto',ajustado:'Ajustada pelas APIs',corrigido:'Corrigida',correto:'Está correto'};
  const L=CT.anom.filter(a=>vv.includes(a.vig)&&(a.op?ff(a.op,a.uni):OP_ORD.some(op=>ff(op,a.uni)))).map(a=>({...a,sitT:SIT[a.sit]||a.sit}));
  return ctPlTab(L,[['Mês',o=>vigRot(o.vig),null,null,true],['Situação',o=>o.sitT,null,(v,o)=>o.sit==='erro'?'cr':'',true],['Km',o=>o.km,fmtN],['Litros',o=>o.lit,fmtN],['Km/L do mês',o=>o.kml,br2],['Km/L ref.',o=>o.ref,br2],
    ['Δ%',o=>o.ref&&o.kml!=null?o.kml/o.ref-1:null,fmtPs],['R$ em jogo',o=>o.rs,fmtR]],'Uma linha por placa e mês com o Km/L fora de ±35% da referência (painel Correção de Anomalias de Combustível). Em aberto primeiro, pelo R$ em jogo.',null,o=>o.sit==='erro'?Math.abs(o.rs):null); }
/* Carta de Custos por placa: lançamentos, R$, maior grupo e fornecedor, R$/km (km do ERP) e, na manutenção, o R$/km que o FT paga */
function ctPlFtMan(vv){ const M={}; vv.forEach(v=>(CAP[v]||[]).forEach(e=>{ if(!e.placa||e.man==null) return; const o=M[ctMerc(e.placa)]=M[ctMerc(e.placa)]||{s:0,c:0,vida:0,free:0,ativo:false,placa:e.placa,uni:e.uni,op:e.op};
  o.s+=e.man; o.c++; o.vida=Math.max(o.vida,e.vida||0); o.free=Math.max(o.free,e.free||0); if(e.ativo) o.ativo=true; })); return M; }
/* contrato do fabricante por placa, na lógica de sempre: R$/km Rem. (o da conta na unidade e projeto da placa, o mesmo do nó) ·
   R$/km Real (custo do contrato ÷ km faturado) · Δ · Impacto = Δ × km faturado (Renan, 03/12/2026: "use sempre nossa lógica de Rem,
   Real Δ impacto (fonte pode manter)"). O pago do FT fica ao lado com a situação da placa: em carência o FT paga ZERO de manutenção
   (o contrato do fabricante cobre a placa nova), por isso a maior parte das placas de contrato aparece com R$/km pago 0 */
function ctPlContrDe(vv,ff,completo){ if(!CT.contr) return {head:'',body:'',vazio:CT_ERR.contr?'Sem a leitura dos contratos: '+CT_ERR.contr:'Carregando os contratos…',pe:''};
  // R$/km Rem. = o que o FT paga de manutenção na PLACA (Renan, 03/12/2026: "traga apenas R$/km Rem, com o FT. Não invente um remunerado")
  const n=vv.length, G={};
  CT.contr.forEach(r=>{ if(!vv.includes(r.vig)||!(r.op?ff(r.op,r.uni):OP_ORD.some(op=>ff(op,r.uni)))) return;
    const k=ctMerc(r.placa)+'|'+r.uni, o=G[k]=G[k]||{placa:r.placa,modelo:r.modelo,uni:r.uni,op:r.op,tipo:r.tipo,contrato:r.contrato,km:0,kmN:0,custo:0,faixa:'',previa:false,nota:false};
    o.custo+=r.custo; if(r.km!=null){ o.km+=r.km; o.kmN++; } if(r.faixa) o.faixa=r.faixa; if(r.previa) o.previa=true; if(r.nota) o.nota=true; if(!o.contrato&&r.contrato) o.contrato=r.contrato; });
  const ft=ctPlFtMan(vv), L=Object.values(G);
  // média da unidade e projeto = o R$/km de manutenção que o FT paga nas placas ATIVAS (é o que o mapa paga)
  const MU={}; vv.forEach(v=>(CAP[v]||[]).forEach(e=>{ if(!e.ativo||e.man==null) return; const k=e.uni+'|'+e.op, x=MU[k]=MU[k]||{s:0,c:0}; x.s+=e.man; x.c++; }));
  const medUni=(u,op)=>{ const x=MU[u+'|'+op]; return x&&x.c?x.s/x.c:null; };
  L.forEach(o=>{ o.rk=o.kmN&&o.km>0?o.custo/o.km:null; const f=ft[ctMerc(o.placa)]; o.ref=f&&f.c?f.s/f.c:null;
    // placa inativa no FT recebe zero de manutenção e não entra na média da unidade: não é carência
    if(f&&f.c){ o.vida=f.vida; o.free=f.free; o.sit=!f.ativo?'Inativa no FT':o.ref>0?'Recebe':f.free>0&&f.vida<=f.free?'C/ Carência':'S/ Carência';
      // Rem. = a média da unidade quando a placa está inativa ou em carência; zero só na ativa zerada com a carência vencida
      // (Renan, 03/12/2026: "o R$/km deve ser o da unidade mesmo quando ela está inativa… só deve vir zero no caso de s/ carência, ativa e ainda zerada no FT")
      if(o.sit==='Inativa no FT'||o.sit==='C/ Carência'){ const m=medUni(f.uni,f.op); if(m!=null){ o.ref=m; o.refUni=true; } } }
    o.imp=o.rk!=null&&o.ref!=null?(o.rk-o.ref)*o.km:null; });
  // sem "R$" nos valores para caber (Renan, 03/12/2026: "Não coloque nada com R$ na frente pra otimizar espaço")
  const sR=f=>v=>String(f(v)).replace('R$ ',''), nR=sR(fmtR), n2=sR(fR2);
  // carência da placa no FT: meses que faltam ou há quanto venceu (Renan: "se a placa está com carência e passou o período, estamos sendo impactados na média")
  const carTxt=o=>o.free==null?'—':!(o.free>0)?'sem':o.vida<=o.free?'faltam '+fmtN(Math.max(0,Math.round(o.free-o.vida)))+' m':'venceu '+fmtN(Math.round(o.vida-o.free))+' m';
  const cols=[['Tipo',o=>o.tipo,null,null,true],
    ['Km',o=>o.kmN?o.km/n:null,fmtN],['Custo',o=>o.custo/n,nR],
    ['Rem.',o=>o.ref,n2],['Real',o=>o.rk,n2],['Δ',o=>o.rk==null||o.ref==null?null:o.rk-o.ref,v=>fmtSig(n2,v),v=>corV(v,false)],
    ['Impacto',o=>o.imp==null?null:o.imp/n,v=>fmtSig(nR,v),v=>corV(v,false)],['Situação',o=>o.sit||'—',null,(v,o)=>o.sit==='S/ Carência'?'cr':'',true],
    ['Carência',o=>carTxt(o),null,(v,o)=>o.sit==='S/ Carência'?'cr':'',true],
    ...(completo?[['Fonte',o=>o.nota?'nota VW':o.previa?'prévia':'planilha',null,null,true]]:[])];
  return ctPlTab(L,cols,'Fatura do contrato por placa, na vigência da cobrança (o km é do mês anterior). Valores em R$. Rem. = o R$/km que o Freightech paga de manutenção na placa; na placa inativa no FT ou em carência, a média das placas ativas da unidade e projeto (o que o mapa paga); zero só na S/ Carência; Real = custo do contrato ÷ km faturado; Impacto = Δ × km faturado (positivo = contra nós). Situação: Recebe = o FT paga; Inativa no FT = a placa está inativa no FT (não entra na média da unidade); C/ Carência = ativa e na carência do FT; S/ Carência = ativa, paga zero com a carência do FT vencida (puxa para baixo a média da unidade que o mapa paga). Carência = meses que faltam ou há quanto venceu, pelo cadastro do FT. Do maior impacto contra nós para o maior a favor.'+ctPorMes(n),null,o=>o.imp==null?null:o.imp/n,
    {g:o=>o.rk!=null&&o.ref!=null&&o.km/n>=300?o.rk-o.ref:null,v:o=>o.rk,r:o=>o.ref}); }
const ctPlContr=(vv,ff)=>ctPlContrDe(vv,ff,true), ctPlRkContr=(vv,ff)=>ctPlContrDe(vv,ff,false);
function ctPlCarta(vv,ff,ids,comFT){ const C=ctCarta(vv,ff,ids); if(!C) return {head:'',body:'',vazio:CT_ERR.carta?'Sem a leitura da Carta de Custos.':'Carregando a Carta de Custos…',pe:''};
  const n=vv.length, G={}; let sem=0;
  C.forEach(l=>{ if(!l.placa||!ctEhPlaca(l.placa)){ sem+=l.valor; return; } const k=ctMerc(l.placa)+'|'+l.uni, o=G[k]=G[k]||{placa:l.placa,uni:l.uni,op:l.op,n:0,v:0,g:{},f:{}}; o.n++; o.v+=l.valor; if(!o.op&&l.op) o.op=l.op;
    o.g[l.grupo]=(o.g[l.grupo]||0)+l.valor; o.f[l.forn]=(o.f[l.forn]||0)+l.valor; });
  const km={}; (ctPlCons(vv,(o,u)=>true)||[]).forEach(o=>{ const k=ctMerc(o.placa), x=km[k]=km[k]||{km:0,modelo:o.modelo}; x.km+=o.km; });
  const ft=comFT?ctPlFtMan(vv):{}, top=g=>{ const e=Object.entries(g).sort((a,b)=>b[1]-a[1])[0]; return e?e[0]:''; };
  const L=Object.values(G); L.forEach(o=>{ const k=ctMerc(o.placa), c=km[k]; if(c){ o.km=c.km; o.modelo=c.modelo; } const f=ft[k]; if(f&&f.c) o.ft=f.s/f.c; });
  const rk=o=>o.km>0?o.v/o.km:null, cols=[['Lançamentos',o=>o.n,fmtN],['Custo',o=>o.v/n,fmtR],['Grupo',o=>top(o.g),null,null,true],['Fornecedor',o=>top(o.f),null,null,true],['Km',o=>o.km==null?null:o.km/n,fmtN],['Real',rk,fR2]];
  if(comFT) cols.push(['Rem.',o=>o.ft,fR2],['Δ',o=>o.ft==null||rk(o)==null?null:rk(o)-o.ft,v=>fmtSig(fR2,v),v=>corV(v,false)],['Impacto',o=>o.ft==null||rk(o)==null?null:(rk(o)-o.ft)*o.km/n,v=>fmtSig(fmtR,v),v=>corV(v,false)]);
  return ctPlTab(L,cols,'Lançamentos da Carta de Custos com placa'+(sem?` (fora da tabela: ${fmtR(sem/n)} sem placa no lançamento)`:'')+'. Km rodado = o da placa no ERP (aba Km/L).'+(comFT?' R$/km pago = o campo de manutenção da placa no Freightech.':'')+(comFT?' Do maior gasto − pago (× km) contra nós para o maior a favor.':' Da placa que mais custou para a que menos custou.')+ctPorMes(n),o=>o.v,comFT?(o=>o.ft==null||rk(o)==null?null:(rk(o)-o.ft)*o.km/n):null,
    comFT?{g:o=>o.ft==null||rk(o)==null||!(o.km/n>=300)?null:rk(o)-o.ft,v:rk,r:o=>o.ft}:null); }
/* bottom por placa das contas miúdas da Carta (carroceria, lavação, materiais, personalização, contrato) nas duas leituras:
   modo 'km' = R$/km gasto da placa contra a referência; modo 'ativo' = R$ da placa no mês contra a referência por ativo.
   Referência = o que o FT paga na placa quando a conta tem campo no FT (carroceria R$/km, lavagem por km ou por mês);
   senão, a da conta na unidade e projeto da placa (o mesmo R$/km ou R$/ativo do nó). Renan, 03/12/2026: "Você tem o FT!" */
const CT_FTPL={CARR:e=>({rk:e.car>0?e.car:null,mes:null}),LAV:e=>({rk:e.lavKm>0?e.lavKm:null,mes:e.lavMes>0?e.lavMes:null})};
function ctPlConta(vv,ff,id,modo){ const n=vv.length, G={}; let sem=0;
  let C; if(id==='CONT'){ if(!CT.contr) return {head:'',body:'',vazio:CT_ERR.contr?'Sem a leitura dos contratos: '+CT_ERR.contr:'Carregando os contratos…',pe:''};
    C=CT.contr.filter(r=>vv.includes(r.vig)&&(r.op?ff(r.op,r.uni):OP_ORD.some(op=>ff(op,r.uni)))).map(r=>({placa:r.placa,uni:r.uni,op:r.op,valor:r.custo,grupo:r.tipo||'Contrato'})); }
  else { C=ctCarta(vv,ff,[id]); if(!C) return {head:'',body:'',vazio:CT_ERR.carta?'Sem a leitura da Carta de Custos.':'Carregando a Carta de Custos…',pe:''}; }
  C.forEach(l=>{ if(!l.placa||!ctEhPlaca(l.placa)){ sem+=l.valor; return; } const k=ctMerc(l.placa)+'|'+l.uni, o=G[k]=G[k]||{placa:l.placa,uni:l.uni,op:l.op,n:0,v:0,g:{}}; o.n++; o.v+=l.valor; if(!o.op&&l.op) o.op=l.op; o.g[l.grupo]=(o.g[l.grupo]||0)+l.valor; });
  const km={}; (ctPlCons(vv,(o,u)=>true)||[]).forEach(o=>{ const k=ctMerc(o.placa), x=km[k]=km[k]||{km:0,modelo:o.modelo,op:o.op}; x.km+=o.km; });
  const fq=CT_FTPL[id], ft={}; if(fq) vv.forEach(v=>(CAP[v]||[]).forEach(e=>{ if(!e.placa) return; const f=fq(e), k=ctMerc(e.placa), x=ft[k]=ft[k]||{rk:0,nr:0,mes:0,nm:0}; if(f.rk!=null){ x.rk+=f.rk; x.nr++; } if(f.mes!=null){ x.mes+=f.mes; x.nm++; } }));
  const RF={}, refConta=(op,u)=>{ const k=(op||'*')+'|'+u; if(k in RF) return RF[k]; const f=(o,uu)=>uu===u&&(op?o===op:true)&&ff(o,uu);
    let r=null; if(CT_CMP!=='ft'){ if(modo==='km'){ const K=ctKm(vv,f,[id]); r=K&&K.rem>0?K.cRef/K.rem:null; } else { const a=ctAtivos(vv,f), c=ctCusto(vv,f,[id]); r=a.at?c.ref/vv.length/a.at:null; } }
    return RF[k]=r!=null&&isFinite(r)?r:null; };
  const top=g=>{ const e=Object.entries(g).sort((a,b)=>b[1]-a[1])[0]; return e?e[0]:''; };
  const L=Object.values(G); L.forEach(o=>{ const k=ctMerc(o.placa), c=km[k]; if(c){ o.km=c.km; o.modelo=c.modelo; if(!o.op) o.op=c.op; }
    const f=ft[k]; let pago=null; // pago pelo FT no mês, na placa
    if(f){ const rk=f.nr?f.rk/f.nr:null, ms=f.nm?f.mes/f.nm:null; pago=ms!=null?ms:rk!=null&&o.km!=null?rk*o.km/n:null; }
    if(pago!=null){ o.fonte='FT da placa'; o.refMes=pago; }
    else { const r=refConta(o.op,o.uni); if(r!=null){ o.fonte=CT_REF_ROT()+' da conta'; o.refMes=modo==='km'?(o.km!=null?r*o.km/n:null):r; } }
    o.imp=o.refMes!=null?o.v/n-o.refMes:null;
    // R$/km de referência da placa (para o bottom de R$/km nas duas leituras): o FT da placa ou o da conta na unidade e projeto
    const fr=f&&f.nr?f.rk/f.nr:null; o.rkRef=fr!=null?fr:(CT_CMP==='ft'?null:(()=>{ const K=ctKm(vv,(oo,uu)=>uu===o.uni&&(o.op?oo===o.op:true)&&ff(oo,uu),[id]); return K&&K.rem>0?K.cRef/K.rem:null; })()); });
  const rk=o=>o.km>0?o.v/o.km:null, refRk=o=>o.refMes!=null&&o.km>0?o.refMes*n/o.km:null;
  const cols=modo==='km'
    ?[['Lançamentos',o=>o.n/n,v=>fmtN(v,n>1?1:0)],['Custo',o=>o.v/n,fmtR],['Grupo',o=>top(o.g),null,null,true],['Km',o=>o.km==null?null:o.km/n,fmtN],['Rem.',refRk,fR2],['Real',rk,fR2],['Referência',o=>o.fonte||'',null,null,true],['Impacto',o=>o.imp,v=>fmtSig(fmtR,v),v=>corV(v,false)]]
    :[['Lançamentos',o=>o.n/n,v=>fmtN(v,n>1?1:0)],['Grupo',o=>top(o.g),null,null,true],['Rem.',o=>o.refMes,fmtR],['Real',o=>o.v/n,fmtR],['Referência',o=>o.fonte||'',null,null,true],['Impacto',o=>o.imp,v=>fmtSig(fmtR,v),v=>corV(v,false)]];
  return ctPlTab(L,cols,(id==='CONT'?'Fatura do contrato do fabricante por placa.':'Lançamentos da Carta de Custos com placa'+(sem?` (fora da tabela: ${fmtR(sem/n)} sem placa no lançamento)`:'')+'.')
    +(modo==='km'?' Km rodado = o da placa no ERP (aba Km/L).':'')+' Referência = o que o FT paga na placa quando a conta tem campo no FT (carroceria R$/km, lavagem por km ou por mês); senão, a da conta na unidade e projeto da placa. Impacto = R$ da placa − referência (positivo = contra nós). Do maior impacto contra nós para o maior a favor.'+ctPorMes(n),null,o=>o.imp,
    {g:o=>o.rkRef!=null&&o.km/n>=300?rk(o)-o.rkRef:null,v:rk,r:o=>o.rkRef}); }
/* manutenção paga pelo FT, placa a placa: recebendo, em carência ou zero fora da carência */
function ctPlManFT(vv,ff,tipo){ const n=vv.length, G={};
  vv.forEach(v=>(CAP[v]||[]).forEach(e=>{ if(!ff(e.op,e.uni)||!e.ativo||e.man==null||!e.placa) return; const o=G[e.placa+'|'+e.uni+'|'+e.op]=G[e.placa+'|'+e.uni+'|'+e.op]||{placa:e.placa,uni:e.uni,op:e.op,s:0,c:0,vida:0,free:0,sit:''};
    o.s+=e.man; o.c++; o.vida=Math.max(o.vida,e.vida||0); o.free=Math.max(o.free,e.free||0); o.sit=e.man>0?'rec':e.free>0&&e.vida<=e.free?'car':'zero'; }));
  const km={}; (ctPlCons(vv,(o,u)=>true)||[]).forEach(o=>{ const k=ctMerc(o.placa), x=km[k]=km[k]||{km:0,modelo:o.modelo}; x.km+=o.km; });
  const car={}; (ctCarta(vv,(o,u)=>true,['MANV','CONT'])||[]).forEach(l=>{ if(l.placa) car[ctMerc(l.placa)]=(car[ctMerc(l.placa)]||0)+l.valor; });
  const ROT={rec:'Recebe',car:'Carência',zero:'Zero'};
  const L=Object.values(G).filter(o=>!tipo||o.sit===tipo); L.forEach(o=>{ const k=ctMerc(o.placa); if(km[k]){ o.km=km[k].km; o.modelo=km[k].modelo; } o.carta=car[k]||0; });
  return ctPlTab(L,[['Situação',o=>ROT[o.sit],null,(v,o)=>o.sit==='zero'?'cr':'',true],['R$/km FT',o=>o.c?o.s/o.c:null,fR2],['Vida',o=>o.vida,v=>fmtN(v,1)],['Carência',o=>o.free,fmtN],['Km rodado',o=>o.km==null?null:o.km/n,fmtN],
    ['Rem.',o=>o.km==null||!o.c?null:o.s/o.c*o.km/n,fmtR],['Real',o=>o.carta/n,fmtR],['Δ',o=>o.km==null||!o.c?null:(o.carta-o.s/o.c*o.km)/n,v=>fmtSig(fmtR,v),v=>corV(v,false)]],
    'Placas ativas no Freightech com o campo de manutenção. Pago FT = R$/km da placa × km rodado no ERP (estimativa: o FT paga pelo km remunerado). Gasto = manutenção e contrato lançados na Carta. Do maior gasto − pago para o menor.'+ctPorMes(n),
    null,o=>o.km==null||!o.c?null:(o.carta-o.s/o.c*o.km)/n); }

/* ═════ a árvore ═════ */
function ctNoConta(id,vigs,filtro,R){
  const d=ctDef(id), C=ctCusto(vigs,filtro,[id]); if(!C.real&&!C.ref) return null;
  const n=vigs.length, px='c:'+id, ids=[id];
  // o FT de algumas contas paga junto com outra (diesel + Arla; manutenção + contrato do fabricante): a diferença
  // compara o FT com as duas, e como referência o FT entra na proporção do real da conta
  const ftDe=(vv,ff,c)=>{ if(!d.ft) return {ft:null,ref:null,rFt:c.real}; const f=ctFT(vv,ff,d.ft); if(f==null) return {ft:null,ref:null,rFt:c.real};
    const rFt=d.fc?ctCusto(vv,ff,d.fc).real:c.real; return {ft:f,rFt,ref:d.fc&&rFt?f*c.real/rFt:f}; };
  const F0=ftDe(vigs,filtro,C), ref=ctRef(C,F0.ref);
  const base={id:px,t:d.nome,v:fmtR(C.real/n),kl:'conta',g:ctGapCusto(ref,C.real,n,R),rows:ctFtRows(F0.ft,F0.rFt,n,d.rotFt),
    abv:(vv,ff)=>{ const c=ctCusto(vv,ff,[id]), F=ftDe(vv,ff,c); return {ref:ctRef(c,F.ref),real:c.real,ft:F.ft,realFt:F.rFt,fmt:fmtR,bom:false,mes:true}; },
    abp:id==='CONT'?ctPlContr:d.q==='comb'?ctPlComb:d.q==='manut'?((vv,ff)=>ctPlCarta(vv,ff,['MANV','CONT'],true)):d.q==='pneu'?((vv,ff)=>ctPlCarta(vv,ff,['PNEU','RECAP'],false)):undefined};
  if(d.q==='imp'){ base.s='crédito de imposto sobre o diesel'; return ctNo(base); }
  const sKm=d.q==='mis'?'mista: por km e por ativo':d.q==='fix'?'fixa: R$/ativo × ativos':'variável: R$/km × km';
  base.s=sKm;
  return ctNo(base,()=>{
    const carta=['CONT','CARR','LAV','MAT','PERS'].includes(id), plAt=carta?((vv,ff)=>ctPlConta(vv,ff,id,'ativo')):null;
    if(d.q==='fix') return ctNoAtivo(px,vigs,filtro,[id],d.ft,plAt)||[{id:px+'|sem',t:'Sem ativos no FT',v:'—'}];
    if(d.q==='mis'){ const vk=ctNoKm(px+'|lk',vigs,filtro,[id],R,null,d.ft,id==='CONT'?ctPlRkContr:carta?((vv,ff)=>ctPlConta(vv,ff,id,'km')):null), va=ctNoAtivo(px+'|la',vigs,filtro,[id],d.ft,plAt);
      return [vk?ctNo({id:px+'|lk',t:'Leitura por km',v:'',s:'as duas leituras explicam o mesmo Δ (não somam)',kl:'lente'},()=>vk.kids):null,
        va?ctNo({id:px+'|la',t:'Leitura por ativo',v:'',s:'as duas leituras explicam o mesmo Δ (não somam)',kl:'lente'},()=>va):null]; }
    const taxa=d.q==='comb'?((K,p)=>ctCombKids(p,vigs,filtro,K,R)):d.q==='manut'?((K,p)=>ctManKids(p,vigs,filtro,['MANV','CONT'],K)):d.q==='pneu'?((K,p)=>ctPneuKids(p,vigs,filtro,['PNEU','RECAP'],K)):null;
    const vk=ctNoKm(px,vigs,filtro,ids,R,taxa,d.ft,d.q==='comb'?ctPlRkComb:d.q==='manut'?((vv,ff)=>ctPlCarta(vv,ff,['MANV','CONT'],true)):d.q==='pneu'?((vv,ff)=>ctPlCarta(vv,ff,['PNEU','RECAP'],false)):null); if(!vk) return [{id:px+'|semkm',t:'Sem km no recorte',v:'—',s:'Armazém ou mês sem a Dispersão de km'}];
    const fora=C.real-vk.K.cReal; const out=vk.kids;
    if(Math.abs(fora)>Math.max(1,Math.abs(C.real)*0.002)) out.push({id:px+'|fora',t:'Fora da abertura em km',v:fmtR(fora/n),s:'custo sem km rodado: Armazém ou fora da Dispersão de km'});
    return out; }); }
function ctNoPac(p,vigs,filtro,R){
  const ids=new Set(); Object.entries(FRC).forEach(([k,o])=>{ const [v,op,u]=k.split('|'); if(!vigs.includes(v)||!filtro(op,u)) return; Object.keys(o).forEach(c=>{ if(ctDef(c).pac===p) ids.add(c); }); });
  const L=[...ids], Cp=ctCusto(vigs,filtro,L), n=vigs.length, ft=ctFT(vigs,filtro,CT_PAC_FT[p]), ref=ctRef(Cp,ft); if(!Cp.real&&!Cp.ref) return null;
  return ctNo({id:'p:'+p,t:PAC_NOME[p],v:fmtR(Cp.real/n),kl:'pac',s:p==='C'?'diesel e Arla':p==='O'?'IPVA, seguros, ICMS e outras':undefined,g:ctGapCusto(ref,Cp.real,n,R),rows:ctFtRows(ft,Cp.real,n),
    abv:(vv,ff)=>{ const c=ctCusto(vv,ff,L), f=ctFT(vv,ff,CT_PAC_FT[p]); return {ref:ctRef(c,f),real:c.real,ft:f,fmt:fmtR,bom:false,mes:true}; },
    abp:p==='C'?ctPlComb:p==='M'?((vv,ff)=>ctPlCarta(vv,ff,['MANV','CONT'],true)):p==='P'?((vv,ff)=>ctPlCarta(vv,ff,['PNEU','RECAP'],false)):undefined},
    ()=>L.map(id=>({id,C:ctCusto(vigs,filtro,[id])})).sort((a,b)=>b.C.real-a.C.real).map(x=>ctNoConta(x.id,vigs,filtro,R))); }
function ctRaiz(vigs,filtro,R){
  const C=ctCusto(vigs,filtro,null), n=vigs.length, ftAll=Object.values(CT_PAC_FT).flat(), ft=ctFT(vigs,filtro,ftAll), ref=ctRef(C,ft);
  return ctNo({id:'tot',t:'Custo total da frota',v:fmtR(C.real/n),raiz:!CT_ROIC,kl:'tot',s:n>1?'média do mês':'no mês',g:ctGapCusto(ref,C.real,n,R),rows:ctFtRows(ft,C.real,n),
    abv:(vv,ff)=>{ const c=ctCusto(vv,ff,null), f=ctFT(vv,ff,ftAll); return {ref:ctRef(c,f),real:c.real,ft:f,fmt:fmtR,bom:false,mes:true}; }},
    ()=>['C','M','P','O'].map(p=>ctNoPac(p,vigs,filtro,R))); }
/* o caminho até o ROIC, recolhido numa faixa em cima; expandido, vira o começo da árvore */
function ctComRoic(raizCusto,R,vigs){ const n=R.n, g=id=>gapDe(id,R);
  return {raiz:true,t:'ROIC anualizado',v:fmtP(R.roic),cls:corV(R.roic,true),s:'NOPAT anual ÷ capital líquido',g:{ref:R.roicRef,real:R.roic,bom:true,pct:true,rot:CMP_ROT(),fmt:fmtP},
    kids:[{t:'Margem NOPAT',v:fmtP(R.margem),s:'NOPAT ÷ receita líquida',g:{ref:R.margemRef,real:R.margem,bom:true,pct:true,fmt:fmtP},kids:[
      {t:'Receita líquida',v:fmtR(R.rec/n),g:g('rec')},
      {t:'EBITDA ajustado',v:fmtR(R.ebd/n),s:'receita − custos',g:g('ebd'),kids:[raizCusto,{t:'Demais custos',v:fmtR(R.dem/n),s:'o que não é frota (pessoal, adm…)',g:g('dem')}]},
      {t:'Depreciação',v:fmtR(-R.dep/n),s:'DRE do ERP ou FT'}]},
      {t:'Giro do capital',v:R.giro==null?'—':br(R.giro,2)+'×',s:'receita anual ÷ capital',rows:[['Capital líquido',fmtR(R.cap)]]}]}; }

/* ═════ render ═════ */
async function renderCusto(){
  const vigs=vigsSel(); if(!vigs.length) return;
  const per=vigs.length>1?`${vigRot(vigs[0])} a ${vigRot(vigs[vigs.length-1])}`:vigRot(vigs[0]);
  const area=$('arv-custo'); document.querySelectorAll('#modo-custo [data-ccmp]').forEach(b=>b.classList.toggle('on',b.dataset.ccmp===CT_CMP));
  set('titSub',`${per} · DRE Frota, Dispersão de km, Freightech, consumo, Carta e Gerot`);
  // as leituras saem em paralelo; a árvore é desenhada com o que já chegou e se refaz a cada uma
  ctLeFT(); ctLeCons(); ctLeRsl(); ctLeGer(); ctLeCarta(); ctLeAnom(); ctLeCe(); ctLeContr();
  if(!KM){ area.innerHTML='<div class="vazio">Carregando a Dispersão de km…</div>'; }
  try{ await Promise.all([carregaKm(),...vigs.map(capMes)]); }catch(e){ console.warn('Árvore do Custo: Dispersão de km ou FT indisponível',e); }
  if(CT.bm===null&&!CT_P.bm) ctLeBM().then(()=>{ ctRecompoe(); ctRedesenha(); });
  else if(CT.bm&&!Object.keys(CT_BM).length) ctRecompoe();
  let rev={}; try{ const anos=[...new Set(vigs.map(v=>+v.slice(0,4)))]; (await Promise.all(anos.map(carregaRev))).forEach(o=>Object.assign(rev,o)); }catch(e){}
  if(VW!=='custo') return;
  // até o ROIC a Seara fica fora (sem capital no FT o ROIC dela não existe, e a conta não fecharia)
  const filtro=(op,uni)=>passa(op,uni)&&!(CT_ROIC&&op==='SEA');
  { const sea=ctSea(), temSea=sea&&filtro('SEA','ANG')&&Object.keys(sea.ft).some(k=>vigs.includes(k.split('|')[0])); CT_PAGO=!temSea?'FT':ctSoSea(filtro)?'Seara':'FT e Seara'; }
  CT_CTX={vigs,per,rev,filtro}; CT_YTD={vigs:ytdVigsDe(vigs),filtro};
  const cm=CMP; if(CT_CMP!=='ft') CMP=CT_CMP; const R=roicDe(vigs,filtro); CMP=cm;
  const raiz=EMB?ctNoPac('C',vigs,filtro,R):ctRaiz(vigs,filtro,R);
  if(!raiz){ area.innerHTML='<div class="vazio">Sem custo de combustível no recorte.</div>'; return; } if(EMB) raiz.raiz=true;
  const bc=$('ct-bc'); if(bc){ const C=ctCusto(vigs,filtro,null), n=R.n;
    bc.innerHTML=`<span class="bci" title="EBITDA ${esc(fmtR(R.ebd/n))} no mês">ROIC ${esc(fmtP(R.roic))}</span><span class="sep">›</span><span class="bci on">Custo ${esc(fmtR(C.real/n))}</span>`
      +`<button class="dimb${CT_ROIC?' on':''}" type="button" id="ct-roic">${CT_ROIC?'Recolher o ROIC':'Até o ROIC'}</button>`; }
  const pend=['cons','ft','ger','carta'].filter(k=>CT[k]==null&&!CT_ERR[k]);
  const NOME={cons:'consumo',rsl:'R$/L do FT',ft:'Freightech',ger:'indicadores',carta:'Carta',contr:'contratos',anom:'anomalias',ce:'DriverPro',bm:'balanço de massa',api:'APIs de abastecimento'};
  const err=Object.keys(CT_ERR).map(k=>NOME[k]||k), nm=k=>NOME[k]||k;
  set('titSub',`${per} · ${pend.length?'carregando '+pend.map(nm).join(', ')+'… · ':''}${err.length?'sem '+err.join(', ')+' · ':''}referência: ${CT_REF_NOME()}, com o FT ao lado${CT_ROIC&&passa('SEA','ANG')&&ctSea()?' · Seara fora do caminho até o ROIC (sem capital no FT)':''}`);
  const top=CT_ROIC?ctComRoic(raiz,R,vigs):raiz;
  arvore(area,top,(no,alvo)=>{
    if(alvo&&alvo.closest&&alvo.closest('.tn-tab')&&(no.abv||no.abp)){ ctAbre(no); return; }
    if(no.temKids){ if(CT_AB.has(no.id)) [...CT_AB].forEach(k=>{ if(k===no.id||k.startsWith(no.id+'|')) CT_AB.delete(k); }); else CT_AB.add(no.id); ctGuardaAb(); renderCusto(); return; }
    if(no.abv||no.abp) ctAbre(no); },{manter:true,extra:[['tudo','Abrir tudo','Abrir todos os nós da árvore'],['nada','Recolher',EMB?'Voltar ao custo de combustível':'Voltar ao custo total com os pacotes']],
    acao:async k=>{ area._mexeu=false;
      if(k==='tudo'){ CT_TUDO=true; try{ await renderCusto(); } finally{ CT_TUDO=false; } }
      else { CT_AB.clear(); CT_AB.add(EMB?'p:C':'tot'); renderCusto(); } }});
  if(AB_KIND==='custo'&&AB_N&&$('ab-ov').classList.contains('on')&&CT_AB_NO) ctAbre(CT_AB_NO);
}

/* ── abertura de um nó do custo: por unidade e projeto, unidade, projeto ou mês ── */
let CT_AB_NO=null;
function ctAbre(no){ if(!CT_CTX||!(no.abv||no.abp)) return; CT_AB_NO=no; AB_KIND='custo'; AB_N=no.id;
  // todo nó que tem dado por placa oferece a quebra Placa (Renan, 01/12/2026: a árvore é para chegar na causa raiz);
  // nó que só existe por placa (grupo da Carta, carência do FT…) abre direto nela, sem mudar a escolha das outras aberturas
  const soPl=!no.abv, q=soPl?'placa':AB_Q==='placa'&&!no.abp?'up':AB_Q; if(!soPl) AB_Q=q;
  const {vigs,per}=CT_CTX;
  $('ab-t').textContent=no.t;
  $('ab-q').innerHTML=QUEBRAS.filter(x=>soPl?x[0]==='placa':x[0]!=='placa'||no.abp).map(x=>`<button class="dimb${q===x[0]?' on':''}" data-q="${x[0]}">${x[1]}</button>`).join('');
  if(q==='placa'){ const r=no.abp(vigs,(o,u)=>passa(o,u))||{head:'',body:'',pe:'Sem dado por placa no recorte.'};
    $('ab-s').textContent=per+' · por placa';
    $('ab-tab').innerHTML=`<thead>${r.head}</thead><tbody>${r.body||`<tr><td class="conta" colspan="14">${r.vazio||'Sem dados no recorte.'}</td></tr>`}</tbody>`;
    $('ab-pe').innerHTML=r.pe||''; $('ab-ov').classList.add('on'); return; }
  $('ab-s').textContent=per+' · contra o '+CT_REF_NOME()+((no.abv(vigs,(o,u)=>passa(o,u))||{}).mes?' · por mês':'');
  const gr=[];
  if(AB_Q==='mes') vigs.forEach(v=>gr.push({lab:[vigRot(v)],vv:[v],f:(o,u)=>passa(o,u)}));
  else if(AB_Q==='uni') UNIS.forEach(u=>gr.push({lab:[u],vv:vigs,f:(o,uu)=>uu===u&&passa(o,uu)}));
  else if(AB_Q==='proj') OP_ORD.forEach(op=>gr.push({lab:[OPS[op]],vv:vigs,f:(o,u)=>o===op&&passa(o,u)}));
  else OP_ORD.forEach(op=>UNIS.forEach(u=>{ if(passa(op,u)) gr.push({lab:[u,OPS[op]],vv:vigs,f:(o,uu)=>o===op&&uu===u}); }));
  const L=gr.map(x=>({lab:x.lab,o:no.abv(x.vv,x.f),n:x.vv.length})).filter(x=>x.o&&(x.o.real||x.o.ref));
  const T={o:no.abv(vigs,(o,u)=>passa(o,u)),n:vigs.length};
  const div=(v,x)=>v==null?null:x.o.mes?v/x.n:v;
  const cls=(o,d)=>d==null||Math.abs(d)<1e-9?'':((d>0)===o.bom?'cg':'cr');
  const temFt=L.some(x=>x.o.ft!=null);
  const cols=[[x=>x.o.rotRef||(x.o.ind?'Meta':CT_REF_ROT()),x=>div(x.o.ref,x)],[x=>x.o.rotReal||'Real',x=>div(x.o.real,x)],
    ['Δ',x=>x.o.ref==null||x.o.real==null?null:div(x.o.real-x.o.ref,x),true],['Δ%',x=>x.o.ref?(x.o.real-x.o.ref)/Math.abs(x.o.ref):null,true,fmtPs]];
  if(temFt) cols.push(['Pago FT',x=>div(x.o.ft,x)],['Real − FT',x=>x.o.ft==null?null:div((x.o.realFt!=null?x.o.realFt:x.o.real)-x.o.ft,x),'ft']);
  const f=(T.o&&T.o.fmt)||fmtR, hl=AB_Q==='up'?['Unidade','Projeto']:[AB_Q==='uni'?'Unidade':AB_Q==='proj'?'Projeto':'Mês'];
  if(AB_Q!=='mes') L.sort((a,b)=>{ const da=a.o.ref==null?0:(a.o.real-a.o.ref)*(a.o.bom?1:-1)/(a.o.mes?a.n:1), db=b.o.ref==null?0:(b.o.real-b.o.ref)*(b.o.bom?1:-1)/(b.o.mes?b.n:1); return da-db; });
  const cel=(x,c)=>{ const v=c[1](x); const fm=c[3]||(c[2]?v2=>fmtSig(f,v2):f); const cl=c[2]==='ft'?(v==null?'':v>0?'cr':'cg'):c[2]?cls(x.o,c[0]==='Δ%'?(x.o.real-x.o.ref):v):'';
    return `<td class="num ${cl}">${esc(v==null?'—':fm(v))}</td>`; };
  const th=c=>typeof c[0]==='function'?c[0](T.o?T:L[0]||{o:{}}):c[0];
  $('ab-tab').innerHTML=`<thead><tr>${hl.map(h=>`<th>${h}</th>`).join('')}${cols.map(c=>`<th class="num">${esc(th(c))}</th>`).join('')}</tr></thead>`
    +`<tbody>${L.map(x=>`<tr>${x.lab.map(t=>`<td class="conta">${esc(t)}</td>`).join('')}${cols.map(c=>cel(x,c)).join('')}</tr>`).join('')||`<tr><td class="conta" colspan="12">Sem dados no recorte.</td></tr>`}</tbody>`
    +(T.o?`<tfoot><tr class="total"><td class="conta">Total</td>${hl.length>1?'<td></td>':''}${cols.map(c=>cel(T,c)).join('')}</tr></tfoot>`:'');
  $('ab-pe').innerHTML=(T.o&&T.o.mes?'Valores por mês. ':'')+'Do maior gap contra nós para o maior a favor.'+(temFt?' Pago FT = R$/km do FT × km remunerado da Dispersão (fixo: o valor do FT).':'');
  $('ab-ov').classList.add('on'); }

/* ── seletores do topo da visão ── */
$('modo-custo').addEventListener('click',e=>{
  const b=e.target.closest('[data-ccmp]'); if(b){ CT_CMP=b.dataset.ccmp; try{ localStorage.setItem('arvores_ct_cmp',CT_CMP); }catch(x){} renderCusto(); return; }
  if(e.target.closest('#ct-roic')){ CT_ROIC=!CT_ROIC; try{ localStorage.setItem('arvores_ct_roic',CT_ROIC?'1':'0'); }catch(x){} renderCusto(); } });
$('arv-custo')._top=36;
function ctLimpa(){ Object.keys(CT_P).forEach(k=>delete CT_P[k]); Object.keys(CT_ERR).forEach(k=>delete CT_ERR[k]); Object.keys(CT).forEach(k=>{ CT[k]=k==='api'?{}:null; }); CT_BM={}; _ctRedes=null; }
