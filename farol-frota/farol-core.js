// ═══════════════════════════════════════════════════════════════════════════
// Farol Frota — núcleo (dados + render). Mapeamento por NOME de coluna,
// conforme o diagnóstico das abas (farol-frota/abas.html) de jul/2026.
// ═══════════════════════════════════════════════════════════════════════════

const SUPABASE_URL='https://lozwipoeacpvplgkrxkq.supabase.co';
const SUPABASE_KEY='sb_publishable_ggKEEebc5zjgQDVsF92Upw_6uoLmKe9';
const FAROL_SHEET_ID='1xOv7OJzErGV3vNCMOY_5O6px7vFvC990CW-1vGul5sY';
// Disponibilidade — mesma planilha do painel /disponibilidade/
const DISP_META=93, DISP_SONHO=97;   // <93 vermelho · 93–97 amarelo · ≥97 verde
// Pneus — mesmo Supabase (Conlog) do painel /pneus/
const PNEUS_SB_URL='https://lozwipoeacpvplgkrxkq.supabase.co';
const PNEUS_SB_KEY='sb_publishable_ggKEEebc5zjgQDVsF92Upw_6uoLmKe9';
// branch_id (Prolog) → código Farol (2550 ANG fora do escopo Farol)
const PNEUS_BRANCH={1676:'MCC T1',1677:'MCC T2',37:'CGR',1906:'CBA T1 WH',1907:'CBA T1',1878:'CBA T2',20:'FLP',30:'GRL',24:'BLC',2517:'NFR',26:'PLT',38:'PIR',2277:'RON',3607:'GNA'};

// ── unidades (código do portal → nome exibido) ──
// CBA e MCC são separadas por projeto/tier: cada recorte é uma unidade própria
// (dropdown, farol, ranking e média independentes).
const UNIDADES={
  'BLC':'Balneário Camboriú',
  'CBA T1':'Cuiabá — Empurrada (T1)','CBA T1 WH':'Cuiabá — Apoio/Empilhadeiras (T1 WH)','CBA T2':'Cuiabá — CDD (T2)',
  'CGR':'Campo Grande','FLP':'Florianópolis','GRL':'Guarulhos',
  'MCC T1':'Cachoeiras de Macacu — Empurrada (T1)','MCC T2':'Cachoeiras de Macacu — CDI (T2)',
  'NFR':'Nova Friburgo','PIR':'Piraí','PLT':'Pelotas','RON':'Rondonópolis','GNA':'Goiânia'
};
// nomes usados nas abas do Farol → código do portal (CDD/CDI, cidades e variações)
// Cuiabá/Macacu: o nome da filial já define o tier (CUIABA EMPURRADA=T1,
// CUIABA=Apoio/T1 WH, CDD CUIABA=T2; MACACU EMPURRADA=T1, CDI MACACU=T2).
const FAROL2COD={
  'CDD CAMBORIU':'BLC','BALNEARIO CAMBORIU':'BLC',
  'CDD CUIABA':'CBA T2','CUIABA':'CBA T1 WH','CUIABA EMPURRADA':'CBA T1',
  'CDD RIO DE JANEIRO':'CGR','CAMPO GRANDE':'CGR',
  'CDD FLORIANOPOLIS':'FLP','FLORIANOPOLIS':'FLP',
  'CDD GUARULHOS':'GRL','GUARULHOS':'GRL',
  'CDI MACACU':'MCC T2','MACACU EMPURRADA':'MCC T1','CACHOEIRAS DE MACACU':'MCC T2',
  'CDD NOVA FRIBURGO':'NFR','NOVA FRIBURGO':'NFR',
  'PIRAI EMPURRADA':'PIR','PIRAI':'PIR',
  'CDD PELOTAS':'PLT','PELOTAS':'PLT',
  'CDD RONDONOPOLIS':'RON','RONDONOPOLIS':'RON',
  'CDD GOIANIA':'GNA','GOIANIA':'GNA'
};

// ── helpers ──
const escF=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const _n=s=>String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/\s+/g,' ').trim();
const codDe=nome=>FAROL2COD[_n(nome)]||null;
// Refina o tier de CBA/MCC pelo PROJETO da linha (quando a aba traz projeto):
// EMPURRADA→T1 · APOIO/empilhadeira→T1 WH (só CBA) · ROTA/CDD/CDI→T2.
// Sem pista no projeto, mantém o tier derivado do nome da filial.
function refineCod(cod,proj){
  if(!cod)return cod;
  const p=_n(proj);
  if(cod.startsWith('CBA')){
    if(/EMPURRAD/.test(p))return 'CBA T1';
    if(/APOIO|EMPILHADEIRA|\bWH\b/.test(p))return 'CBA T1 WH';
    if(/ROTA|CDD|AUTO SERVICO/.test(p))return 'CBA T2';
    return cod;
  }
  if(cod.startsWith('MCC')){
    if(/EMPURRAD/.test(p))return 'MCC T1';
    if(/ROTA|CDI|CDD/.test(p))return 'MCC T2';
    return cod;
  }
  return cod;
}
function parseD(v){if(v==null)return null;const m=String(v).match(/Date\((\d+),(\d+),(\d+)/);return m?new Date(+m[1],+m[2],+m[3]):null;}
function parseAnyD(v){const d=parseD(v);if(d)return d;const p=String(v||'').trim().split(/[\/\-]/);if(p.length>=3){const dd=+p[0]>31?new Date(+p[0],+p[1]-1,+p[2]):new Date(+p[2],+p[1]-1,+p[0]);if(!isNaN(dd))return dd;}return null;}
// data de QUALQUER fonte: gviz "Date(...)", serial do Excel (xlsx do robô Ginfo)
// ou string "M/D/YYYY h:mm AM" (export PBI) / "D/M/YYYY" (pt-BR)
function parseFlex(v){
  if(v==null||v==='')return null;
  if(v instanceof Date)return v;
  if(typeof v==='number')return v>20000&&v<80000?new Date(Date.UTC(1899,11,30)+Math.round(v*864e5)):null;
  const d=parseD(v);if(d)return d;
  const s=String(v).trim();
  const m=s.match(/^(\d{1,4})[\/\-](\d{1,2})[\/\-](\d{1,4})/);
  if(!m)return null;
  const a=+m[1],b=+m[2],c=+m[3];
  if(a>31)return new Date(a,b-1,c);
  if(/AM|PM/i.test(s)||b>12)return new Date(c,a-1,b);
  return new Date(c,b-1,a);
}
const fmtD=d=>d?d.toLocaleDateString('pt-BR'):'—';
const num=v=>{if(v==null||v==='')return null;if(typeof v==='number')return v;const f=parseFloat(String(v).replace(/\./g,'').replace(',','.'));return isNaN(f)?null:f;};
// dinheiro no padrão do portal (REGRAS 9.12, Renan, 21/12/2026): 842 · 12,3 mil · 468 mil · 1,25 mi, sem "R$" e sem "k"
const brl=v=>{if(v==null||!isFinite(v))return '—';const a=Math.abs(v),s=v<0?'-':'';if(a>=1e9)return s+(a/1e9).toFixed(2).replace('.',',')+' bi';if(a>=1e6)return s+(a/1e6).toFixed(2).replace('.',',')+' mi';if(a>=1e5)return s+Math.round(a/1e3).toLocaleString('pt-BR')+' mil';if(a>=1e3)return s+(a/1e3).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+' mil';return s+Math.round(a).toLocaleString('pt-BR');};
// unidade e placa em DUAS colunas (REGRAS 8.9): cabeçalho e células; dentro de uma unidade só a placa
const thUP=(cod,pl,un)=>cod?[pl||'Placa']:[un||'Unidade',pl||'Placa'];
const tdUP=(cod,u,pl)=>cod?`<td><b>${escF(pl)}</b></td>`:`<td>${escF(u||'—')}</td><td>${escF(pl)}</td>`;
const brlFull=v=>v==null||!isFinite(v)?'—':(v<0?'-':'')+Math.round(Math.abs(v)).toLocaleString('pt-BR');
// ATINGIMENTOS SEM CASA DECIMAL (Renan, 22/08/2026): o pct1 arredonda para
// inteiro — o nome ficou pelo histórico de chamadas; pct0 é o mesmo formato.
const pct1=v=>v==null||!isFinite(v)?'—':Math.round(v).toLocaleString('pt-BR')+'%';
// variações (Δ %) sem casa decimal (Renan, 22/08/2026) — aderências seguem no pct1
const pct0=v=>v==null||!isFinite(v)?'—':Math.round(v).toLocaleString('pt-BR')+'%';
// Preventivas com 1 casa (Renan, 21/12/2026): com poucas vencidas em centenas de placas o inteiro arredondava para 100%
const pctD=v=>v==null||!isFinite(v)?'—':(Math.round(v*10)/10).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
const clsPctMeta=(p,g=99.95,y=95)=>p==null?'mut':p>=g?'cg':p>=y?'cy':'cr';
const avgA=a=>{const v=a.filter(x=>x!=null&&isFinite(x));return v.length?v.reduce((s,x)=>s+x,0)/v.length:null;};
const sumA=a=>a.reduce((s,x)=>s+(isFinite(x)?x:0),0);

function gvizAny(sheetId,sheet){
  return new Promise((res,rej)=>{
    const fn='_fv'+Math.floor(Math.random()*1e9);const s=document.createElement('script');
    const clr=()=>{try{delete window[fn];s.remove();}catch(e){}};
    window[fn]=r=>{clr();try{if(r.status!=='ok')throw 0;
      let cols=(r.table.cols||[]).map(c=>String((c&&(c.label||c.id))||'').trim());
      let rows=(r.table.rows||[]).map(x=>(x.c||[]).map(c=>c?c.v:null));
      if(cols.every(c=>!c)&&rows.length){cols=rows[0].map(v=>String(v==null?'':v));rows=rows.slice(1);}
      res({cols,rows});}catch(e){rej(e);}};
    s.onerror=()=>{clr();rej(0);};
    s.src=`https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?sheet=${encodeURIComponent(sheet)}&headers=1&tqx=out:json;responseHandler:${fn}`;
    document.head.appendChild(s);
    setTimeout(()=>{clr();rej('timeout');},20000);
  });
}
const gvizT=sheet=>gvizAny(FAROL_SHEET_ID,sheet);
function idxDe(cols,...names){const N=cols.map(_n);for(const nm of names){const i=N.indexOf(_n(nm));if(i>=0)return i;}for(const nm of names){const t=_n(nm);const i=N.findIndex(c=>c.includes(t));if(i>=0)return i;}return -1;}

// ── gate de admin ──
async function farolGate(){
  let sb;
  try{ sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY); }catch(e){ return {ok:false,msg:'Falha ao iniciar o Supabase.'}; }
  const {data:{session}}=await sb.auth.getSession();
  if(!session) return {ok:false,msg:'Entre pelo <b>hub</b> para acessar o Farol.'};
  const {data:prof}=await sb.from('fca_profiles').select('is_admin').eq('user_id',session.user.id).maybeSingle();
  if(!prof||!prof.is_admin) return {ok:false,msg:'O Farol é restrito aos administradores. As unidades recebem por e-mail (segunda, 14h).'};
  return {ok:true,sb,session};
}

// ═══════════════ CARGA E NORMALIZAÇÃO ═══════════════
const DATA={};
async function farolLoad(opts){
  // ── 1) bases do robô Ginfo (Supabase ginfo_snapshot) — fonte primária ──
  // O robô coleta todo dia 7h; a planilha Farol Semanal fica como FALLBACK
  // (se uma base estiver vazia/ausente, a aba correspondente vem do Sheets).
  let G={};
  try{
    const sbg=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
    const {data:gs}=await sbg.from('ginfo_snapshot').select('chave,data,updated_at');
    (gs||[]).forEach(r=>{if(Array.isArray(r.data)&&r.data.length)G[r.chave]=r;});
  }catch(e){console.error('ginfo_snapshot',e);}
  // fonte de cada seção (p/ mostrar "última exportação" nas tabelas do Farol)
  DATA.fonte={};
  // Custos = a Carta de Custos do mês corrente (Renan, 13/10/2026) — corre em
  // paralelo com o resto; ver loadCustosCarta
  const pCustos=loadCustosCarta().catch(e=>{console.error('custos (carta)',e);DATA.fonte.custos={src:'carta',erros:[String(e&&e.message||e)]};});
  const CHAVE_DE={stressV:'stress-test-frota',stressE:'stress-test-empilhadeira',cifv:'civf',prev:'preventivas',alinh:'alinhamentos',os:'os-em-aberto'};
  DATA.ginfoAtt=Object.values(G).reduce((mx,r)=>{const t=r.updated_at?new Date(r.updated_at).getTime():0;return t>mx?t:mx;},0)||null;
  const toT=arr=>{const cols=Object.keys(arr[0]);return {cols,rows:arr.map(o=>cols.map(k=>o[k]))};};
  // renomeia colunas do export p/ os nomes que os leitores já usam (= planilha)
  const ren=(arr,map)=>arr.map(o=>{const n={};for(const k in o)n[map[k]||k]=o[k];return n;});
  const hojeMs=Date.now();
  // Fórmulas que na planilha eram colunas calculadas (confirmadas 02/08/2026):
  //   Preventivas: Aderência = Status "Vencido" → 0, senão 1 · Projeto via base ativos
  //   CIFV:        Aderência = Desconto Total ≠ 0 → 0, senão 1
  //   OS:          Dias em Aberto = hoje − Data (mínimo 0)
  const GADAPT={
    stressV:()=>G['stress-test-frota']&&toT(ren(G['stress-test-frota'].data,{'Viagens':'Total Viagens'})),
    stressE:()=>G['stress-test-empilhadeira']&&toT(ren(G['stress-test-empilhadeira'].data,
      {'Parada?':'Parada 1Q?','Parada? ':'Parada 2Q?','Desconto':'Desconto 1Q','Desconto ':'Desconto 2Q'})),
    cifv:()=>G['civf']&&toT(G['civf'].data.map(o=>({...o,'Aderência':(num(o['Desconto Total'])||0)!==0?0:1}))),
    prev:()=>{
      if(!G['preventivas'])return null;
      const at={};(G['ativos']?G['ativos'].data:[]).forEach(o=>{const p=_n(o['Placa']);if(p)at[p]={fil:o['Filial'],proj:o['Projeto']};});
      return toT(G['preventivas'].data.map(o=>{
        const j=at[_n(o['Placa'])]||{};
        return {...o,'DIAS P/ Próxima':o['Dias Próxima'],'KM / HR P/ Próxima':o['Km/Hr Próxima_1'],'N° OS Aberta':o['OS Aberta'],
          'Unidade':o['Filial']||j.fil||'','Projeto':j.proj||'',
          'Aderência':/^VENCID/.test(_n(o['Status']))?0:1};   /* o Ginfo escreve "VENCIDA" (bug real, 21/12/2026: com 'VENCIDO' exato nenhuma preventiva contava como vencida e a aderência saía 100% em tudo) */
      }));
    },
    alinh:()=>G['alinhamentos']&&toT(G['alinhamentos'].data),
    os:()=>G['os-em-aberto']&&toT(G['os-em-aberto'].data.map(o=>{
      const d=parseFlex(o['Data']);
      return {...o,'Dias em Aberto':d?Math.max(0,(hojeMs-d.getTime())/864e5):null};
    })),
  };
  // ── 2) monta as tabelas: Ginfo primeiro, Sheets como fallback ──
  // a aba "Custos" saiu daqui (13/10/2026): o farol não pede mais essa aba ao Google
  const abas={stressV:'Stress Test Veículos',stressE:'Stress Test Empilhadeiras',cifv:'CIFV',prev:'Preventivas',alinh:'Alinhamentos',os:'OS em aberto'};
  const out=await Promise.all(Object.entries(abas).map(async([k,aba])=>{
    if(GADAPT[k]){
      try{
        const t=GADAPT[k]();
        if(t&&t.rows.length){
          const g=G[CHAVE_DE[k]];
          DATA.fonte[k]={src:'ginfo',att:g&&g.updated_at?new Date(g.updated_at):null};
          return [k,t];
        }
      }catch(e){console.error('ginfo adapt',k,e);}
    }
    try{const t=await gvizT(aba);if(GADAPT[k])DATA.fonte[k]={src:'sheets'};return [k,t];}catch(e){return [k,null];}
  }));
  const T={};out.forEach(([k,v])=>T[k]=v);

  // Stress Test Veículos: Período | Empresa | Filial Freightech | Placa Freightech | Freightech | Projeto | Pallets | Última Saída | Saída | Saída na FIlial | Total Viagens | Justificativa | Status | Desconto
  if(T.stressV){const c=T.stressV.cols;
    const i={per:idxDe(c,'Período','Periodo'),fil:idxDe(c,'Filial Freightech'),pla:idxDe(c,'Placa Freightech'),proj:idxDe(c,'Projeto'),sai:idxDe(c,'Saída','Saida'),saiF:idxDe(c,'Saída na FIlial','Saida na Filial'),via:idxDe(c,'Total Viagens'),jus:idxDe(c,'Justificativa'),des:idxDe(c,'Desconto'),ult:idxDe(c,'Última Saída','Ultima Saida')};
    let rs=T.stressV.rows.map(r=>({per:parseFlex(r[i.per]),cod:refineCod(codDe(r[i.fil]),r[i.proj]),fil:String(r[i.fil]||'').trim(),placa:String(r[i.pla]||'').trim(),proj:String(r[i.proj]||'').trim(),saida:_n(r[i.sai]),saidaF:String(r[i.saiF]||'').trim(),viagens:num(r[i.via]),ult:i.ult>=0?parseFlex(r[i.ult]):null,jus:String(r[i.jus]||'').trim(),desc:num(r[i.des])||0})).filter(r=>r.placa);
    const mx=Math.max(...rs.map(r=>r.per?r.per.getTime():0));
    DATA.stressV=rs.filter(r=>!r.per||r.per.getTime()===mx);
  }
  // Stress Test Empilhadeiras
  if(T.stressE){const c=T.stressE.cols;
    const i={fil:idxDe(c,'Filial GINFO','Filial FT'),pla:idxDe(c,'Placa Ginfo'),emp:idxDe(c,'Empresa FT'),ctr:idxDe(c,'Contratada'),p1:idxDe(c,'Parada 1Q?','Parada 1Q'),d1:idxDe(c,'Desconto 1Q'),p2:idxDe(c,'Parada 2Q?','Parada 2Q'),d2:idxDe(c,'Desconto 2Q'),dt:idxDe(c,'Desc. Total','Desc Total')};
    // empilhadeiras contratadas de Cuiabá são a operação Apoio/warehouse (T1 WH)
    const codEmp=v=>{const c=codDe(v);return c&&c.startsWith('CBA')?'CBA T1 WH':c;};
    DATA.stressE=T.stressE.rows.map(r=>({cod:codEmp(r[i.fil]),fil:String(r[i.fil]||'').trim(),placa:String(r[i.pla]||'').trim(),empresa:String(r[i.emp]||'').trim(),contratada:_n(r[i.ctr])==='SIM',d1:num(r[i.d1])||0,d2:num(r[i.d2])||0,dt:num(r[i.dt])||0})).filter(r=>r.placa);
  }
  // CIFV: Aderência | Filial Freightech | Veículo | Projeto | Data CIVF | Status | ... | Desconto Manutenção | Desconto Lavagem | Desconto Total
  if(T.cifv){const c=T.cifv.cols;
    const i={ad:idxDe(c,'Aderência','Aderencia'),fil:idxDe(c,'Filial Freightech'),vei:idxDe(c,'Veículo','Veiculo'),proj:idxDe(c,'Projeto'),st:idxDe(c,'Status'),dm:idxDe(c,'Desconto Manutenção','Desconto Manutencao'),dl:idxDe(c,'Desconto Lavagem'),dt:idxDe(c,'Desconto Total'),dc:idxDe(c,'Data CIVF')};
    DATA.cifv=T.cifv.rows.map(r=>({ad:num(r[i.ad]),cod:refineCod(codDe(r[i.fil]),r[i.proj]),fil:String(r[i.fil]||'').trim(),placa:String(r[i.vei]||'').trim(),proj:String(r[i.proj]||'').trim(),st:String(r[i.st]||'').trim(),dm:num(r[i.dm])||0,dl:num(r[i.dl])||0,dt:num(r[i.dt])||0,dcivf:i.dc>=0?parseFlex(r[i.dc]):null})).filter(r=>r.placa);
  }
  // Preventivas: Aderência | Placa Mercosul | Projeto | Unidade | Placa | Marca | Modelo | ... | DIAS P/ Próxima | KM/HR P/ Próxima | Status | N° OS Aberta
  if(T.prev){const c=T.prev.cols;
    const i={ad:idxDe(c,'Aderência','Aderencia'),uni:idxDe(c,'Unidade'),proj:idxDe(c,'Projeto'),pla:idxDe(c,'Placa'),mar:idxDe(c,'Marca'),mod:idxDe(c,'Modelo'),dias:idxDe(c,'DIAS P/ Próxima','DIAS P/ Proxima'),km:idxDe(c,'KM / HR P/ Próxima','KM/HR P/ Proxima'),st:idxDe(c,'Status'),os:idxDe(c,'N° OS Aberta','Nº OS Aberta','No OS Aberta'),ult:idxDe(c,'Última','Ultima')};
    DATA.prev=T.prev.rows.map(r=>({ad:num(r[i.ad]),cod:refineCod(codDe(r[i.uni]),r[i.proj]),fil:String(r[i.uni]||'').trim(),proj:String(r[i.proj]||'').trim(),placa:String(r[i.pla]||'').trim(),marca:String(r[i.mar]||'').trim(),modelo:String(r[i.mod]||'').trim(),dias:num(r[i.dias]),km:num(r[i.km]),ult:i.ult>=0?parseFlex(r[i.ult]):null,st:String(r[i.st]||'').trim(),os:String(r[i.os]||'').trim()})).filter(r=>r.placa);
  }
  // Alinhamentos: Filial | Placa | Próx. Evento | Status | Dias | Documento
  if(T.alinh){const c=T.alinh.cols;
    const i={fil:idxDe(c,'Filial'),pla:idxDe(c,'Placa'),ev:idxDe(c,'Próx. Evento','Prox. Evento'),st:idxDe(c,'Status'),dias:idxDe(c,'Dias'),doc:idxDe(c,'Documento')};
    DATA.alinh=T.alinh.rows.map(r=>({cod:codDe(r[i.fil]),fil:String(r[i.fil]||'').trim(),placa:String(r[i.pla]||'').trim(),ev:parseFlex(r[i.ev]),st:String(r[i.st]||'').trim(),dias:num(r[i.dias]),doc:String(r[i.doc]||'').trim()})).filter(r=>r.placa);
  }
  // OS em aberto: Dias em Aberto | N° OS | Data | Status | Filial | Origem | Tipo | Criticidade | ... | Segmento | Fornecedor | Mecânico | ... | Placa | ... | Observação
  if(T.os){const c=T.os.cols;
    const i={dias:idxDe(c,'Dias em Aberto'),os:idxDe(c,'N° OS','Nº OS','No OS'),fil:idxDe(c,'Filial'),ori:idxDe(c,'Origem'),tip:idxDe(c,'Tipo'),cri:idxDe(c,'Criticidade'),seg:idxDe(c,'Segmento'),forn:idxDe(c,'Fornecedor'),mec:idxDe(c,'Mecânico','Mecanico'),pla:idxDe(c,'Placa'),obs:idxDe(c,'Observação','Observacao')};
    DATA.os=T.os.rows.map(r=>({dias:num(r[i.dias]),os:String(r[i.os]||'').trim(),cod:codDe(r[i.fil]),fil:String(r[i.fil]||'').trim(),ori:String(r[i.ori]||'').trim(),tipo:String(r[i.tip]||'').trim(),crit:String(r[i.cri]||'').trim(),seg:_seg(r[i.seg]),forn:String(r[i.forn]||'').trim(),mec:String(r[i.mec]||'').trim(),placa:String(r[i.pla]||'').trim(),obs:String(r[i.obs]||'').trim()})).filter(r=>r.os);
  }
  // ── BLITZ DE SEGURANÇA (Ginfo → SEGURANÇA → BLITZ DE SEGURANÇA) ──
  /* Uma linha por CHECK, do drill "Detalhes Aderência" do card ADERÊNCIA OK,
     já filtrado no mês corrente (Renan, 10/09/2026). Colunas usadas: Filial ·
     Placa · Tipo · Status · Última Blitz · Limite Proxima Blitz · Tempo Medio.

     A primeira versão lia a tabela da página principal, que só tem as cinco
     contagens por placa — sem filial, sem data. Esta traz as duas coisas que
     faltavam: a unidade vem na própria linha (não precisa mais do join com a
     base de ativos) e o VENCIMENTO da próxima blitz, que é o que ordena a
     tela. Datas chegam como serial de xlsx.

     O leitor agrupa por placa e conta os status — a aderência continua sendo
     (Realizado Dentro Prazo + No Prazo) ÷ total, a mesma régua da tela. */
  if(G['blitz-seguranca']){
    const B={};
    /* O MÊS É ESCOLHIDO AQUI (10/11/2026): o painel novo do Ginfo não passa o
       Mês ao drill, então o robô exporta o ano e guarda as linhas do mês
       corrente e do anterior (coluna Período = 1º dia do mês, serial do xlsx).
       Vale o mês corrente; enquanto ele não tem blitz nenhuma (virada do mês),
       o último mês com linhas. O mês usado fica em DATA.fonte.blitz.mes. */
    const ymDe=o=>{const v=o['Período'],d=parseFlex(v);if(!d)return null;
      return typeof v==='number'?d.getUTCFullYear()*100+d.getUTCMonth()+1:d.getFullYear()*100+d.getMonth()+1;};
    const hoje0=new Date(), ymHoje=hoje0.getFullYear()*100+hoje0.getMonth()+1;
    const meses=[...new Set(G['blitz-seguranca'].data.map(ymDe).filter(Boolean))].sort((a,b)=>b-a);
    const ymUso=meses.includes(ymHoje)?ymHoje:(meses[0]||null);
    const linhasBlitz=ymUso?G['blitz-seguranca'].data.filter(o=>ymDe(o)===ymUso):G['blitz-seguranca'].data;
    linhasBlitz.forEach(o=>{
      const placa=String(o['Placa']||'').trim(); if(!placa) return;
      const fil=String(o['Filial']||'').trim(), tipo=String(o['Tipo']||'').trim();
      const k=_n(placa);
      const a=B[k]||(B[k]={placa,fil,tipo,cod:refineCod(codDe(fil),tipo),
        nunca:0,nao:0,fora:0,dentro:0,prazo:0,tot:0,lim:null,ult:null,tempo:''});
      const st=_n(o['Status']);
      if(st==='NUNCA REALIZADO')            a.nunca++;
      else if(st==='NAO REALIZADO')         a.nao++;
      else if(st==='REALIZADO FORA PRAZO')  a.fora++;
      else if(st==='REALIZADO DENTRO PRAZO')a.dentro++;
      else if(st==='NO PRAZO')              a.prazo++;
      else return;                       // status novo: não inventa contagem
      a.tot++;
      // a data limite é a mesma nas linhas da placa; fica a MAIS DISTANTE,
      // que é a que vale depois da última blitz feita
      const lm=parseFlex(o['Limite Proxima Blitz']); if(lm&&(!a.lim||lm>a.lim)) a.lim=lm;
      const ub=parseFlex(o['Última Blitz']);         if(ub&&(!a.ult||ub>a.ult)) a.ult=ub;
      if(!a.tempo) a.tempo=String(o['Tempo Medio']||o['Tempo Médio']||'').trim();
    });
    const hoje=new Date(); hoje.setHours(0,0,0,0);
    DATA.blitz=Object.values(B).map(a=>({...a,
      ad:a.tot?(a.dentro+a.prazo)/a.tot*100:null,
      dias:a.lim?Math.round((a.lim-hoje)/864e5):null}));
    const gb=G['blitz-seguranca'];
    DATA.fonte.blitz={src:'ginfo',att:gb.updated_at?new Date(gb.updated_at):null,mes:ymUso,meses};
  }
  // ── DOCUMENTOS (Ginfo → FROTA → 1.1 - DOCUMENTOS, 19/10/2026) ──
  /* Dois drills da página: "Detalhes Vencimento" (card VENCENDO 30 DIAS; o
     drill herda o filtro do card, então são só os que vencem em até 30 dias)
     e "Detalhes Documentos Pendentes" (card DOC. PENDENTE: documento que nem
     foi vinculado à placa). Colunas: Filial · Projeto · Documento · Placa ·
     Último Evento · Próximo Evento · Status / Filial · Projeto · Placa ·
     Tipo Veículo · Documento Não Vinculado. A data chega como serial de xlsx
     e vira data LOCAL (o parseFlex monta à meia-noite UTC, que no Brasil cai
     no dia anterior). */
  const dLocal=v=>typeof v==='number'&&v>20000&&v<80000?new Date(1899,11,30+Math.floor(v)):parseFlex(v);
  if(G['documentos-vencimento']){
    const hoje=new Date(); hoje.setHours(0,0,0,0);
    DATA.docs=G['documentos-vencimento'].data.map(o=>{
      const fil=String(o['Filial']||'').trim(), proj=String(o['Projeto']||'').trim();
      const prox=dLocal(o['Próximo Evento']);
      return {cod:refineCod(codDe(fil),proj),fil,proj,placa:String(o['Placa']||'').trim(),
        doc:String(o['Documento']||'').trim(),ult:dLocal(o['Último Evento']),prox,
        st:String(o['Status']||'').trim(),dias:prox?Math.round((prox-hoje)/864e5):null};
    }).filter(r=>r.placa);
    const g=G['documentos-vencimento'];
    DATA.fonte.docs={src:'ginfo',att:g.updated_at?new Date(g.updated_at):null};
  }
  if(G['documentos-pendentes']){
    DATA.docsPend=G['documentos-pendentes'].data.map(o=>{
      const fil=String(o['Filial']||'').trim(), proj=String(o['Projeto']||'').trim();
      return {cod:refineCod(codDe(fil),proj),fil,proj,placa:String(o['Placa']||'').trim(),
        tipo:String(o['Tipo Veículo']||o['Tipo Veiculo']||'').trim(),
        doc:String(o['Documento Não Vinculado']||o['Documento Nao Vinculado']||'').trim()};
    }).filter(r=>r.placa);
  }
  await loadDisp();
  // A carga de pneus (snapshot do Prolog + Km/L) é a mais pesada da abertura.
  // Quem passa {semPneus:true} (Gestão à Vista) busca sob demanda, ao abrir a
  // visão de Pneus — as páginas antigas chamam sem opção e nada muda.
  if(!(opts&&opts.semPneus)){ try{ await loadPneus(); }catch(e){ console.error('pneus load',e); } }
  try{ await loadChecklist(); }catch(e){ console.error('checklist load',e); }
  await pCustos;
  return DATA;
}

// ── "Pinta na hora" (Renan, 21/08/2026: "os faróis ainda demoram um pouco") ──
// O Farol baixa MBs a cada abertura (ginfo_snapshot inteiro + abas gviz).
// farolBoot pinta o último DATA guardado no IndexedDB (SwrCache preserva as
// datas via structured clone) e roda o farolLoad de sempre por trás,
// chamando render() de novo com o dado fresco. Sem SwrCache na página ou sem
// cache ainda, comporta-se exatamente como o fluxo antigo.
// render(quando, doCache): quando = Date do dado; doCache = true na pintura do cache.
async function farolBoot(render){
  let pintou=false;
  try{
    const h=(typeof SwrCache!=='undefined')&&await SwrCache.get('farol_data');
    if(h&&h.v){
      Object.keys(h.v).forEach(k=>{DATA[k]=h.v[k];});
      pintou=true;
      try{ render(new Date(h.t),true); }catch(e){ console.error('farol cache render',e); }
    }
  }catch(e){}
  try{
    await farolLoad();
    try{ if(typeof SwrCache!=='undefined') SwrCache.put('farol_data',Object.assign({},DATA)); }catch(e){}
    render(new Date(),false);
  }catch(e){
    if(!pintou) throw e;               // sem cache na tela: o erro segue p/ o tratamento da página
    console.error('farol refresh',e);  // com cache na tela: fica o último dado
  }
}
// ── CHECKLIST (norma FROTA-031120) — 1ª base lida do SUPABASE (robô Ginfo) ──
// ginfo_snapshot.chave='checklist-031120': export do relatório 1.3 - ADERÊNCIA
// FROTA - 031120 do Ginfo (Mapa | Data do mapa | Data OS | Início/Fim técnico |
// Problema | Nº OS | Tipo Checklist | Status | Filial | Motorista | Placa |
// Tipo Veículo | Projeto). Linhas = problemas críticos apontados no checklist.
async function loadChecklist(){
  DATA.chk=null;
  let sb;try{sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);}catch(e){return;}
  const {data:row}=await sb.from('ginfo_snapshot').select('data,updated_at').eq('chave','checklist-031120').maybeSingle();
  if(!row||!Array.isArray(row.data))return;
  // SNAPSHOT VAZIO É COLETA, NÃO FALTA DE COLETA (10/11/2026): o robô grava []
  // quando o mês não está na lista do Mês do Ginfo (= nenhuma saída com OS
  // crítica no mês). Zero linha vale como 0 saídas (100%), não "aguardando".
  if(!row.data.length){DATA.chk=[];DATA.chkAtt=row.updated_at?new Date(row.updated_at):null;return;}
  // acha a chave do JSON pelo nome normalizado (exato → depois "contém")
  const kDe=(o,...names)=>{const ks=Object.keys(o),N=ks.map(_n);for(const nm of names){const i=N.indexOf(_n(nm));if(i>=0)return ks[i];}for(const nm of names){const t=_n(nm);const i=N.findIndex(k=>k.includes(t));if(i>=0)return ks[i];}return null;};
  // datas do xlsx: serial do Excel (número) ou string "M/D/YYYY h:mm:ss AM" (export PBI)
  const parseX=v=>{
    if(v==null||v==='')return null;
    if(typeof v==='number')return v>20000&&v<80000?new Date(Date.UTC(1899,11,30)+Math.round(v*864e5)):null;
    const s=String(v).trim();
    const m=s.match(/^(\d{1,4})[\/\-](\d{1,2})[\/\-](\d{1,4})/);
    if(!m)return null;
    const a=+m[1],b=+m[2],c=+m[3];
    if(a>31)return new Date(a,b-1,c);                       // YYYY-M-D
    if(/AM|PM/i.test(s)||b>12)return new Date(c,a-1,b);     // M/D/YYYY
    return new Date(c,b-1,a);                               // D/M/YYYY
  };
  const smp=row.data[0];
  const K={dt:kDe(smp,'Data do mapa','Data'),prob:kDe(smp,'Problema'),os:kDe(smp,'Nº OS','N° OS','No OS'),tipo:kDe(smp,'Tipo Checklist','Tipo Checkli'),st:kDe(smp,'Status'),fil:kDe(smp,'Filial'),mot:kDe(smp,'Motorista'),pla:kDe(smp,'Placa'),tv:kDe(smp,'Tipo Veículo','Tipo Veicu'),proj:kDe(smp,'Projeto','Proje')};
  // snapshot ainda sem o relatório detalhado (o robô pegou outra tabela)? → segue "aguardando"
  if(!K.pla||!K.dt)return;
  DATA.chk=row.data.map(r=>({dt:parseX(r[K.dt]),prob:String(r[K.prob]||'').trim(),os:String(r[K.os]||'').trim(),tipo:String(r[K.tipo]||'').trim(),st:String(r[K.st]||'').trim(),cod:refineCod(codDe(r[K.fil]),r[K.proj]),fil:String(r[K.fil]||'').trim(),mot:String(r[K.mot]||'').trim(),placa:String(r[K.pla]||'').trim(),tv:String(r[K.tv]||'').trim(),proj:String(r[K.proj]||'').trim()})).filter(r=>r.placa||r.os);
  DATA.chkAtt=row.updated_at?new Date(row.updated_at):null;
}
const dispCls=p=>p==null?'mut':p>=DISP_SONHO?'cg':p>=DISP_META?'cy':'cr';

// ════════════════════════════════════════════════════════════════════
//  DISPONIBILIDADE — a fonte é o BANCO (sem reserva de planilha desde 24/09/2026)
//
//  O app das unidades (/disponibilidade-preenchimento/, tabela
//  `indisponibilidade`) entrou em 14/08/2026 e é onde elas lançam. Estas
//  funções liam as abas do Consolidado Geral (Apps Script) até 19/09/2026,
//  quando o coordenador do GRL apontou placas na tela que não estavam
//  lançadas e a falta de placas que estavam. Não era cruzamento de dado:
//  eram DUAS BASES — a tela mostrava uma e a unidade escrevia na outra.
//
//  Medido no dia (workflow Disp Fonte Check): 59 placas na planilha × 61
//  eventos abertos no banco, com SEIS em comum. As 12 unidades lançam no
//  app. A planilha também "mercosuliza" o identificador das empilhadeiras
//  (EMP0857 → EMP0I57, trocando o 5º caractere dígito→letra como se fosse
//  placa), então nem o mesmo veículo casava entre os dois lados.
//
//  Tabela vazia conta como FALHA (anon sem sessão do hub recebe [] em vez
//  de 401, e aí o painel abriria zerado).
//
//  A RESERVA DA PLANILHA SAIU (Renan, 24/09/2026): as abas Disponibilidade e
//  Indisponibilidade do Consolidado Geral estão congeladas desde que o Apps
//  Script foi desligado (19/09) e a cópia delas morava no MESMO banco — uma
//  reserva que nunca serviria. Banco mudo agora é dito na tela, não trocado
//  por dado velho.
// ════════════════════════════════════════════════════════════════════
async function loadDisp(){
  DATA.fonte=DATA.fonte||{};
  let motivo='sem resposta';
  try{ if(await loadDispBanco()) return; motivo='tabela vazia ou sem sessão'; }
  catch(e){ console.error('disponibilidade · banco',e); motivo=(e&&e.message)||'erro'; }
  console.warn('Disponibilidade: o banco não respondeu —',motivo);
  DATA.disp=null; DATA.dispInd=null; DATA.dispVig=0;
  DATA.fonte.disp={src:'erro',motivo};
}

// 'CBA T1 WH' → 'T1 WH' (o código já vem com o tier; a tela quebra por ele)
const tierDe=cod=>{const i=String(cod||'').indexOf(' ');return i<0?'':cod.slice(i+1);};

async function loadDispBanco(){
  let sb;try{sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);}catch(e){return false;}
  // 1) EVENTOS ABERTOS — é o que a unidade lança e o que a tela lista
  const {data:ev,error:e1}=await sb.from('indisponibilidade')
    .select('unidade,unidade_nome,projeto,placa,modelo,grupo,descricao_problema,local_manutencao,status,data_parada,previsao_retorno,updated_at')
    .is('data_retorno',null).limit(2000);
  if(e1){console.error('indisponibilidade',e1);return false;}
  if(!Array.isArray(ev))return false;
  // 2) ATIVOS — o denominador do hero, da foto diária (pg_cron cruza o robô
  //    Ginfo com os eventos abertos). Só os ATIVOS saem da foto; os
  //    indisponíveis são contados dos eventos de AGORA, senão o hero e a
  //    tabela logo abaixo dele mostrariam números diferentes.
  const {data:snap,error:e2}=await sb.from('disp_snapshot')
    .select('data,unidade,ativos').order('data',{ascending:false}).limit(800);
  if(e2){console.error('disp_snapshot',e2);return false;}
  const dias=[...new Set((snap||[]).map(r=>r.data))].sort().reverse();
  const d0=dias[0];
  const at={};
  (snap||[]).filter(r=>r.data===d0).forEach(r=>{at[r.unidade]=(at[r.unidade]||0)+(r.ativos||0);});
  // sem foto de ativos não há como dizer o percentual: é falha, não zero
  if(!d0||!Object.keys(at).length)return false;

  const hoje=new Date();hoje.setHours(0,0,0,0);
  const dD=s=>{if(!s)return null;const p=String(s).split('-');return p.length>=3?new Date(+p[0],+p[1]-1,+p[2]):null;};
  DATA.dispInd=ev.map(r=>{
    const par=dD(r.data_parada),pv=dD(r.previsao_retorno);
    return {dt:0,cod:r.unidade,tier:tierDe(r.unidade),
      placa:String(r.placa||'').trim(),
      proj:String(r.projeto||'').trim(),grupo:String(r.grupo||'').trim(),
      desc:String(r.descricao_problema||'').trim(),
      dPar:par?fmtD(par):'—',prev:pv?fmtD(pv):'—',
      st:String(r.status||'').trim(),
      dias:par?Math.max(0,Math.round((hoje-par)/864e5)):null};
  }).filter(r=>r.cod&&r.placa);

  const ind={};DATA.dispInd.forEach(r=>{ind[r.cod]=(ind[r.cod]||0)+1;});
  DATA.disp=[...new Set([...Object.keys(at),...Object.keys(ind)])].map(cod=>{
    const a=at[cod]||0,i=ind[cod]||0;
    return {cod,tier:tierDe(cod),ativos:a,indisp:i,pct:a>0?(a-i)/a*100:null};
  });
  const ult=ev.map(r=>r.updated_at).filter(Boolean).sort().pop();
  DATA.fonte.disp={src:'app',att:ult?new Date(ult):null,foto:d0};
  DATA.dispVig=d0?+String(d0).slice(0,4)*100+ +String(d0).slice(5,7):0;
  return true;
}

// ── PNEUS (Supabase Conlog) — foto atual, carga sob demanda ──
const PULL_POINT=3; // mm — ponto ideal de retirada p/ recape (igual ao painel /pneus/)
// PNEUS SEMPRE RELIDOS NA PÁGINA (bug real, 19/11/2026, Márcio de BLC: "já fiz as
// aferições e o Gestão à Vista não mostra"): o Gestão à Vista e os faróis guardam o
// DATA inteiro no IndexedDB (SwrCache) e o devolvem na abertura, com DATA.pneus junto.
// O `if(DATA.pneus) return` antigo via o pneu do cache e nunca relia o banco — e a
// página regravava o cache velho, então o navegador ficava preso na foto do Prolog
// do dia em que o cache nasceu. Agora o cache só pinta; a 1ª chamada da página relê.
let _pneusLidos=null;
async function loadPneus(){
  if(_pneusLidos)return _pneusLidos;
  return (_pneusLidos=_loadPneus().catch(e=>{_pneusLidos=null;throw e;}));
}
async function _loadPneus(){
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const bids=Object.keys(PNEUS_BRANCH);
  const merged={vehicles:[],tires:[],inspections:[]};let ult=0;
  const fetchB=bid=>fetch(`${PNEUS_SB_URL}/rest/v1/snapshot?branch_id=eq.${bid}&select=endpoint,branch_id,data,updated_at`,{headers:{apikey:PNEUS_SB_KEY,Authorization:'Bearer '+PNEUS_SB_KEY}}).then(r=>r.ok?r.json():null).catch(()=>null);
  for(let k=0;k<bids.length;k+=3){
    const batch=bids.slice(k,k+3);
    const res=await Promise.all(batch.map(async bid=>{for(let a=0;a<5;a++){const o=await fetchB(bid);if(o!==null)return o;await sleep(700);}return [];}));
    res.flat().forEach(r=>{const ct=PNEUS_BRANCH[r.branch_id];if(!ct||!merged[r.endpoint])return;if(r.updated_at)ult=Math.max(ult,new Date(r.updated_at).getTime());(Array.isArray(r.data)?r.data:[]).forEach(rec=>{rec._cod=ct;rec._tier='';merged[r.endpoint].push(rec);}); });
  }
  // banco mudo (nenhuma linha de nenhuma filial): fica o que já estava na tela (o cache)
  if(!merged.tires.length&&!merged.inspections.length&&DATA.pneus) return DATA.pneus;
  // reconstrói como no painel /pneus/: 1 linha por tireId (média das leituras),
  // junta o cadastro (status/nomePosicao), fica só com pneus EM USO e deduplica por veículo+posição.
  const statusAmigavel=x=>{const k=String(x||'').toUpperCase().trim();return ({INSTALLED:'Em uso',RODANDO:'Em uso',STOCK:'Estoque',ESTOQUE:'Estoque',SCRAP:'Sucata',SUCATA:'Sucata'})[k]||(k||'Sem status');};
  const cad={};merged.tires.forEach(t=>{if(t.id!=null)cad[t.id]=t;});
  const _avg=(arr,f)=>{const v=arr.map(f).filter(x=>typeof x==='number'&&!isNaN(x));return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;};
  const porPneu={};merged.inspections.forEach(i=>{if(i.tireId==null)return;(porPneu[i.tireId]=porPneu[i.tireId]||[]).push(i);});
  // CALIBRAGEM SÓ COM PRESSÃO MEDIDA (Renan, 28/11/2026: "empilhadeira não tem pressão").
  // A leitura só de sulco grava pressão 0, que o loader transforma em desvio de −100%,
  // e a média do pneu despencava para 0% em FLP, BLC, RON… Agora o desvio sai só das
  // leituras com pressão medida; empilhadeira e paleteira (maciço) ficam fora da calibragem.
  const _tipoV={};merged.vehicles.forEach(v=>{if(v&&v.id!=null)_tipoV[v.id]=_normP(v.tipo);});
  const _semPressao=(vid,placa)=>/EMPILHADEIRA|PALETEIRA/.test(_tipoV[vid]||'')||/^EMP\d/.test(_normP(placa).replace(/[^A-Z0-9]/g,''));
  let lista=Object.entries(porPneu).map(([tid,arr])=>{
    const c=cad[tid]||{},rec=arr.reduce((a,b)=>new Date(b.dataInspecao)>new Date(a.dataInspecao)?b:a);
    const arrP=_semPressao(rec.veiculoId??c.veiculoId,rec.placa||c.placa)?[]:arr.filter(i=>+i.pressaoMedida>0&&+i.pressaoIdeal>0);
    const menor=_avg(arr,i=>i.menorMM),st=menor==null?null:menor<2?'Bloquear':menor<=3?'Recapar':menor<=6?'Regular':'Bom';
    return {id:+tid,cod:c._cod||rec._cod,tier:c._tier||rec._tier||'',status:c.status||null,placa:rec.placa||c.placa||'',veiculoId:rec.veiculoId??c.veiculoId,posicao:rec.posicao??c.posicao,nomePosicao:c.nomePosicao||rec.nomePosicao||null,serial:rec.serial||c.serial||'',
      marca:c.marca||'',vida:c.cicloVida??null,bandaMarca:c.bandaMarca||'',banda:c.banda||'',
      mm1:_avg(arr,i=>i.mm1),mm2:_avg(arr,i=>i.mm2),mm3:_avg(arr,i=>i.mm3),mm4:_avg(arr,i=>i.mm4),amp:_avg(arr,i=>i.amplitude),
      menor,st,desv:_avg(arrP,i=>i.desvioPressao),pIdeal:_avg(arrP,i=>i.pressaoIdeal),pAtual:_avg(arrP,i=>i.pressaoMedida),prev:null,dt:rec.dataInspecao};
  });
  const inUse=lista.filter(t=>statusAmigavel(t.status)==='Em uso');
  if(inUse.length) lista=inUse;                 // guarda: se o cadastro não trouxe status, não zera o painel
  // PLACA INATIVA NÃO APARECE (Renan, 24/08/2026): o /vehicles do Prolog já vem
  // com includeInactive:false, mas as telas são montadas a partir dos PNEUS —
  // então veículo que saiu da operação continuava listado pelos pneus dele
  // (ex.: placas de PIRAI com aferição de janeiro). Vale para as três telas de
  // pneus e para a aderência. Guarda: se a base de veículos não veio, não filtra.
  const _vAtivo=new Set(merged.vehicles.map(v=>v.id).filter(x=>x!=null));
  const _plAtiva=new Set(merged.vehicles.map(v=>_normP(v.placa)).filter(Boolean));
  const ativo=(id,placa)=>id!=null ? _vAtivo.has(id) : _plAtiva.has(_normP(placa));
  if(_vAtivo.size){
    const so=lista.filter(t=>ativo(t.veiculoId,t.placa));
    if(so.length) lista=so;
  }
  // deduplica por veículo+posição (aferição mais recente) — descarta pneu trocado/removido
  const porPos={};lista.forEach(t=>{const k=(t.veiculoId==null||t.posicao==null)?('sem|'+(t.serial||t.dt)):(t.veiculoId+'|'+t.posicao);const cur=porPos[k];if(!cur||new Date(t.dt)>new Date(cur.dt))porPos[k]=t;});
  const tires=Object.values(porPos);
  // aferição por veículo (última data) p/ aderência
  const _plV={};merged.vehicles.forEach(v=>{if(v&&v.id!=null&&v.placa)_plV[v.id]=v.placa;});
  const veic={};merged.inspections.forEach(i=>{if(i.veiculoId==null)return;
    if(_vAtivo.size&&!_vAtivo.has(i.veiculoId))return;      // veículo fora da operação não conta na aderência
    const d=new Date(i.dataInspecao);const cur=veic[i.veiculoId];if(!cur||d>cur.dt)veic[i.veiculoId]={cod:i._cod,tier:i._tier||'',dt:d,veiculoId:i.veiculoId,placa:_plV[i.veiculoId]||i.placa||''};});
  // PREVISÃO DE TROCA — motor idêntico ao painel /pneus/ (km/dia da Km/L + cascata de taxa de desgaste)
  let KMDIA={placa:{},modelo:{},cidade:{}};
  try{ KMDIA=await loadKmDiaFarol(); }catch(e){ console.warn('Km/L não carregou — previsão usa km/dia do odômetro.',e); }
  try{ calcPrevisaoFarol(tires, merged.inspections, merged.vehicles, KMDIA); }catch(e){ console.error('previsão de troca',e); }
  DATA.pneus={tires,veic:Object.values(veic),ult:ult||Date.now()};
  return DATA.pneus;
}

// ── PREVISÃO DE TROCA (portado 1:1 do painel /pneus/: calcPrevisao + kmDiaVeiculo + loadKmDia) ──
const KMDIA_SHEET_ID='1ZZdvG_RK5cTBLdPl3TWCbNeqw-Y4fTYwWsQV4w-e__A', KMDIA_TAB='Km/L', KMDIA_DIAS_VIG=25, KMDIA_EMPILHADEIRA=250;
const CIDADE_PNEUS={'CBA T1 WH':'CUIABA','CBA T1':'CUIABA','CBA T2':'CUIABA','MCC T1':'CACHOEIRAS DE MACACU','MCC T2':'CACHOEIRAS DE MACACU','CGR':'CAMPO GRANDE','BLC':'BALNEARIO CAMBORIU','FLP':'FLORIANOPOLIS','GRL':'GUARULHOS','NFR':'NOVA FRIBURGO','PLT':'PELOTAS','RON':'RONDONOPOLIS','PIR':'PIRAI','ANG':'ANHANGUERA','GNA':'GOIANIA'};
const _normP=s=>(s==null?'':String(s)).trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const _medP=a=>{const v=a.filter(x=>isFinite(x)).slice().sort((x,y)=>x-y);if(!v.length)return 0;const m=Math.floor(v.length/2);return v.length%2?v[m]:(v[m-1]+v[m])/2;};
async function loadKmDiaFarol(){
  const out={placa:{},modelo:{},cidade:{}};
  const T=await gvizAny(KMDIA_SHEET_ID,KMDIA_TAB);   // cols: 15 cidade · 16 placa · 19 modelo · 22 km rodado (como no /pneus/)
  const porPlaca={};
  (T.rows||[]).forEach(r=>{
    const placa=_normP(r[16]); const km=num(r[22]);
    if(!placa||!(km>0))return;
    const p=porPlaca[placa]||(porPlaca[placa]={soma:0,n:0,modelo:'',cidade:''});
    p.soma+=km/KMDIA_DIAS_VIG; p.n++;
    if(!p.modelo)p.modelo=_normP(r[19]); if(!p.cidade)p.cidade=_normP(r[15]);
  });
  const porModelo={},porCidade={};
  Object.entries(porPlaca).forEach(([pl,p])=>{ if(!p.n)return; const kd=p.soma/p.n; out.placa[pl]=kd;
    if(p.modelo)(porModelo[p.modelo]=porModelo[p.modelo]||[]).push(kd);
    if(p.cidade)(porCidade[p.cidade]=porCidade[p.cidade]||[]).push(kd); });
  const avgP=a=>{const v=a.filter(x=>x>0);return v.length?v.reduce((s2,x)=>s2+x,0)/v.length:0;};
  Object.entries(porModelo).forEach(([k,a])=>out.modelo[k]=avgP(a));
  Object.entries(porCidade).forEach(([k,a])=>out.cidade[k]=avgP(a));
  return out;
}
function calcPrevisaoFarol(tires,inspections,vehicles,KMDIA){
  const hist={};
  (inspections||[]).forEach(i=>{ if(!i.tireId||!(i.menorMM>0)||!(i.odometro>0))return; (hist[i.tireId]=hist[i.tireId]||[]).push(i); });
  Object.values(hist).forEach(a=>a.sort((x,y)=>new Date(x.dataInspecao)-new Date(y.dataInspecao)));
  const vehPl={};(vehicles||[]).forEach(v=>{const k=_normP(v.placa);if(k&&!vehPl[k])vehPl[k]=v;});
  const eixoDe=t=>{const nome=String(t.nomePosicao||'').toUpperCase().trim();if(!nome)return String(t.posicao||'')[0]||null;if(/ESTEPE|STEP|RESERV/.test(nome))return null;const m=nome.match(/^(\d+)/);return m?m[1]:(String(t.posicao||'')[0]||null);};
  const kmDiaVeic=t=>{
    const plN=_normP(t.placa),veh=vehPl[plN];
    if(_normP(veh&&veh.tipo).includes('EMPILHADEIRA'))return KMDIA_EMPILHADEIRA;
    if(plN&&KMDIA.placa[plN]>0)return KMDIA.placa[plN];
    const moN=_normP(veh&&veh.modelo); if(moN&&KMDIA.modelo[moN]>0)return KMDIA.modelo[moN];
    const key=(t.cod||'')+(t.tier?' '+t.tier:''); const ciN=_normP(CIDADE_PNEUS[key]||CIDADE_PNEUS[t.cod]||'');
    if(ciN&&KMDIA.cidade[ciN]>0)return KMDIA.cidade[ciN];
    return 0;
  };
  const alvo=tires.filter(t=>t.menor>0);
  const _pk=t=>_normP(t.placa)||'', _ek=t=>eixoDe(t)||'', _vk=t=>String(t.vida!=null?t.vida:''), _bk=t=>_normP(t.banda)||'', _mk=t=>_normP(t.marca)||'';
  // 1ª passada: taxa própria (regressão mm × km) + confiabilidade
  const calc=[];
  alvo.forEach(t=>{
    const h=hist[t.id]; let wearProprio=0,kmDiaOdo=0,confiavel=false;
    if(h&&h.length>=3){
      const pts=h.map(i=>({km:i.odometro,mm:i.menorMM}));
      const kmDist=new Set(pts.map(pp=>pp.km)).size;
      const a=h[0],b=h[h.length-1];
      const dKm=b.odometro-a.odometro, dDia=(new Date(b.dataInspecao)-new Date(a.dataInspecao))/864e5;
      kmDiaOdo=(dKm>0&&dDia>0)?dKm/dDia:0;
      if(kmDist>=3&&dKm>=2000){
        const n=pts.length,sx=pts.reduce((s2,pp)=>s2+pp.km,0),sy=pts.reduce((s2,pp)=>s2+pp.mm,0),sxx=pts.reduce((s2,pp)=>s2+pp.km*pp.km,0),sxy=pts.reduce((s2,pp)=>s2+pp.km*pp.mm,0);
        const den=n*sxx-sx*sx, slope=den!==0?(n*sxy-sx*sy)/den:0;   // mm por km
        if(slope<0){const w=-slope*1000; if(w<=2.5){wearProprio=w; const kd=kmDiaVeic(t)||kmDiaOdo; if(kd>0&&kd<=2000)confiavel=true;}}
      }
    }
    calc.push({t,wearProprio,kmDiaOdo,confiavel});
  });
  const pool=calc.filter(c=>c.confiavel&&c.wearProprio>0);
  const medianaFrota=_medP(pool.map(c=>c.wearProprio))||1.0;
  const taxaGrupo=pred=>{const g=pool.filter(c=>pred(c.t));if(g.length<3)return null;return _medP(g.map(c=>c.wearProprio));};
  const kmDiaFrota=_medP(calc.map(c=>kmDiaVeic(c.t)||c.kmDiaOdo).filter(v=>v>0&&v<=2000))||100;
  // 2ª passada: cascata (placa·similar → placa·eixo → placa → frota·similar → frota·eixo → mediana frota)
  calc.forEach(c=>{
    const t=c.t; let wear1000,proprio=false;
    if(c.confiavel){wear1000=c.wearProprio;proprio=true;}
    else{
      const tent=[
        cc=>_pk(cc)===_pk(t)&&_mk(cc)===_mk(t)&&_vk(cc)===_vk(t)&&_bk(cc)===_bk(t)&&_ek(cc)===_ek(t),
        cc=>_pk(cc)===_pk(t)&&_ek(cc)===_ek(t),
        cc=>_pk(cc)===_pk(t),
        cc=>_mk(cc)===_mk(t)&&_vk(cc)===_vk(t)&&_bk(cc)===_bk(t)&&_ek(cc)===_ek(t),
        cc=>_ek(cc)===_ek(t),
      ];
      let achou=null;
      for(const pred of tent){const tx=taxaGrupo(pred);if(tx!=null&&tx>0){achou=tx;break;}}
      wear1000=achou!=null?achou:medianaFrota;
    }
    let kmDia=kmDiaVeic(t)||c.kmDiaOdo; if(!(kmDia>0)||kmDia>2000)kmDia=kmDiaFrota; if(!(kmDia>0))kmDia=100;
    const kmAte=wear1000>0?Math.max(0,t.menor-PULL_POINT)/(wear1000/1000):Infinity;
    const dias=kmDia>0?kmAte/kmDia:Infinity;
    t.prev=isFinite(dias)?Math.round(dias):null;
    t.prevEst=!proprio;
  });
}
// normaliza segmento (MECANICA/MECÂNICA_, QUALIDADE_, etc.)
function _seg(v){return _n(v).replace(/_+$/,'').trim();}

// ═══════════════ COMPONENTES DE UI ═══════════════
function secBox(id,titulo,sub){return `<div class="tbl-section" id="sec-${id}"><div class="tbl-title">${titulo}</div><div class="tbl-sub">${sub||''}</div><div class="sec-body" id="body-${id}"></div></div>`;}
function heroAder(p,meta,extra,fmt){
  const cls=p==null?'mut':p>=meta?'cg':p>=meta-7?'cy':'cr';
  return `<div class="mini-hero"><div class="mh-label">ADERÊNCIA</div><div class="mh-val ${cls}">${(fmt||pct1)(p)}</div><div class="mh-meta">Meta: ${meta}%${extra||''}</div></div>`;
}
// aderência por projeto como deltas pequenos (rótulo + valor), padrão visão-financeira
function projDeltas(titulo,pairs,fmt){
  const ps=pairs.filter(x=>x&&x[1]!=null);
  if(!ps.length)return '';
  return `<div class="hero-deltas" style="margin:2px 0 16px;flex-wrap:wrap">`+
    ps.map(([lb,v])=>`<div class="hero-delta"><span>${escF(lb)}</span><b class="${clsPctMeta(v)}">${(fmt||pct1)(v)}</b></div>`).join('')+`</div>`;
}
let _chartSeq=0;
function mkBar(holder,labels,values,meta,fmt){
  const id='ch'+(++_chartSeq);
  holder.innerHTML=`<div class="chart-wrap"><canvas id="${id}"></canvas></div>`;
  const isL=document.body.classList.contains('light-mode');
  const grid={color:isL?'rgba(0,0,0,.08)':'rgba(255,255,255,.06)'};
  const tick={color:isL?'#444':'#94A3B8',font:{family:'Montserrat',size:10}};
  const bg=values.map(v=>v==null?'transparent':(v>=meta?'rgba(59,179,59,.8)':(v>=meta-7?'rgba(234,179,8,.85)':'rgba(255,102,102,.8)')));
  new Chart(document.getElementById(id),{
    data:{labels,datasets:[
      {type:'bar',data:values,backgroundColor:bg,borderRadius:4,maxBarThickness:70,
       datalabels:undefined},
      {type:'line',data:labels.map(()=>meta),borderColor:isL?'#333':'#F1F5F9',borderWidth:1.5,borderDash:[6,4],pointRadius:0,fill:false,label:'Meta'}
    ]},
    options:{responsive:true,maintainAspectRatio:false,
      plugins:{legend:{display:false},tooltip:{backgroundColor:'#141B26',titleColor:'#F97316',bodyColor:'#F1F5F9',borderColor:'#1E2D40',borderWidth:1,titleFont:{family:'Montserrat'},bodyFont:{family:'Montserrat'},callbacks:{label:c=>' '+(c.parsed.y==null?'—':(fmt?fmt(c.parsed.y):pct1(c.parsed.y)))}}},
      scales:{x:{grid,ticks:{...tick,autoSkip:false,maxRotation:0}},y:{grid,ticks:tick,beginAtZero:true}}}
  });
}
const th=(...hs)=>'<thead><tr>'+hs.map(h=>`<th${/R\$|Dias|Km|Viagens|%|Desc|1Q|2Q|Total|Orç|Rem|Real|Ativos|Indispon|Sulco|Desvio|Média|Ações|Conclu|Andamento|Iniciad|Vencidas|Aderência/i.test(h)?' class="num"':''}>${h}</th>`).join('')+'</tr></thead>';
function wrapT(html){return `<div style="overflow-x:auto">${html}</div>`;}

// ═══════════════ SEÇÕES ═══════════════
// filtro global do Farol Geral (Set de códigos selecionados; null = todas)
let FILT={uni:null,proj:null,placa:null};
const passU=cod=>!FILT.uni||FILT.uni.has(cod);
/* Filtros Projeto e Placa (Renan, 21/12/2026: "Unidade, Projeto, Placa pelo menos"): valem em toda linha que traz placa ou
   projeto; a base que não tem essa noção (custo por unidade, ativos por unidade) fica como está. O projeto da linha é o
   dela; sem ele, o do Nível 3 (custos por projeto) ou o da placa nas bases que trazem os dois. */
const plKey=p=>_n(p).replace(/[^A-Z0-9]/g,'');
let _plProj=null;
function plProjMap(){ if(_plProj) return _plProj; const m={};
  ['prev','stressV','cifv','dispInd','docs'].forEach(k=>(DATA[k]||[]).forEach(r=>{ const p=plKey(r.placa); if(p&&r.proj&&!m[p]) m[p]=_n(r.proj); }));
  return _plProj=m; }
const projDeRow=r=>r.proj?_n(r.proj):(r.n3?_n(String(r.n3).split(' - ')[0]):(r.placa?(plProjMap()[plKey(r.placa)]||''):null));
const passPP=r=>{
  if(FILT.placa&&r.placa!==undefined&&!FILT.placa.has(plKey(r.placa))) return false;
  if(FILT.proj){ const pj=projDeRow(r); if(pj!==null&&!FILT.proj.has(pj)) return false; }
  return true; };
// filtra pelas linhas da unidade (cod) ou, no geral, pelo filtro de unidades
const byCod=(rows,cod)=>{
  let r=rows||[];
  if(cod) r=r.filter(x=>x.cod===cod);
  else if(FILT.uni) r=r.filter(x=>x.cod&&FILT.uni.has(x.cod));
  if(FILT.proj||FILT.placa) r=r.filter(passPP);
  return r;
};
const codsFiltrados=()=>Object.keys(UNIDADES).filter(passU);

// ── CUSTOS ──
// Pacotes — MESMO mapa do visão financeira (PACOTES_MAP); conta fora do mapa cai em 'Outros'.
// Desde 13/10/2026 o Custos usa o pacote da Carta (r.pac); este mapa segue no
// De-Para de assunto do FCA (Gestão à Vista) e para linhas sem r.pac.
const FAROL_PACOTES={
  'Combustíveis Veiculos e Equipamentos':'Combustíveis','Combustíveis':'Combustíveis',
  'Estorno de ICMS não Aproveitado':'ICMS','Fluídos (Arla)':'Combustíveis',
  'Arla':'Combustíveis','ICMS Crédito Presumido':'ICMS',
  'Manutenção de Veículos e Equipamentos':'Manutenções','Manutenção de Veículos e Equip.':'Manutenções',
  'Materiais e Ferramentas de Oficina':'Manutenções','Lavação de Veículos':'Manutenções',
  'Manutenção de Carrocerias':'Manutenções','Personalização/Padronização de Veículos':'Manutenções',
  'Personalização/Padronização':'Manutenções','Personalização e Padronização de Veículos':'Manutenções',
  'Contratos de Manutenção Fabricante':'Manutenções','Consertos e Recapagens de Pneus':'Pneus',
  'Pneus e Camaras':'Pneus','Recapagens e Outros Serviços':'Pneus','Pneus Novos':'Pneus',
  'IPVA e Licenciamento de Veículos':'Seguros e licenças','IPVA e Licenciamento':'Seguros e licenças',
  'Seguro de Veículos e Equipamentos':'Seguros e licenças','Seguros':'Seguros e licenças',
};
const getPacF=conta=>FAROL_PACOTES[conta]||'Outros';
/* ── CUSTOS = A CARTA DE CUSTOS DO MÊS CORRENTE (Renan, 13/10/2026: "Farol
   semanal custos: deve ser substituída pela carta de custos" → "Pode trocar") ──
   Antes vinha da aba "Custos" da planilha Farol Semanal, colada à mão do DRE.
   Agora são os MESMOS números do Resumo Gerencial da Carta (carta-custos/), no
   MÊS CORRENTE (horário de Brasília) e só nos pacotes Combustíveis, Manutenção
   e Pneus: Orç e Rem (tend.) do DRE (aba Frota), Real = lançamentos com NF +
   prévia do contrato + combustível do ERP. A conta não é refeita aqui — é a
   CartaCalc.cartaMes (assets/carta-calc.js), a mesma que a Carta usa.
   DATA.custos     = uma linha por unidade × conta (a Carta com a unidade no filtro);
   DATA.custosProj = uma linha por unidade × projeto × conta (a Carta filtrada
   também no projeto). A soma dos projetos não precisa bater com a unidade: o
   Rem (tend.) usa a proporção rem ÷ orç de cada recorte, lançamento sem projeto
   só aparece na unidade e placa de contrato sem projeto entra em todo projeto. */
const _MES_CU=['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'];
async function loadCustosCarta(){
  if(typeof CartaCalc==='undefined'){
    DATA.custos=null; DATA.custosProj=null;
    DATA.fonte.custos={src:'carta',erros:['assets/carta-calc.js não carregado nesta página']};
    return;
  }
  const vig=CartaCalc.mesCorrenteBR();
  const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
  // o universo da planilha do contrato é o da Carta (o fixo do mês anterior é
  // por placa, de qualquer unidade); o banco corta pelo acesso de quem olha
  const r=await CartaCalc.cartaMes(sb,{units:Object.keys(UNIDADES),vig,planUnits:Object.keys(CartaCalc.DEPARA)});
  const linhas=(cod,n3,blocos)=>blocos.flatMap(b=>b.contas.map(c=>({cod,uni:cod,n3,pac:b.pac,conta:c.conta,orc:c.orc||0,rem:c.rem||0,rea:c.real||0})));
  DATA.custos=Object.keys(r.porUnidade).flatMap(u=>linhas(u,'',r.porUnidade[u]));
  DATA.custosProj=Object.keys(r.porProjeto).flatMap(u=>Object.keys(r.porProjeto[u]).flatMap(p=>linhas(u,p,r.porProjeto[u][p])));
  const [a,m]=vig.split('-').map(Number);
  DATA.custosVig=new Date(a,m-1,1);
  DATA.custosVigTxt=_MES_CU[m-1]+'/'+String(a).slice(2);
  DATA.fonte.custos={src:'carta',vig,erros:r.erros};
}
// subtítulo da visão Custos (farol antigo e Gestão à Vista)
function custosSub(cod){
  const v=DATA.custosVigTxt;
  return 'Realizado × Remunerado × Orçado — '+(cod?'por projeto':'por unidade')+' · Carta de Custos, mês corrente'+(v?' ('+v+')':'');
}
function renderCustos(el,cod){
  const rs=byCod(DATA.custos,cod);
  const f=DATA.fonte&&DATA.fonte.custos, erros=(f&&f.erros)||[];
  const aviso=erros.length?`<div class="tbl-sub" style="margin-top:8px">Fonte com falha agora: ${escF(erros.join(' · '))}</div>`:'';
  if(!rs.length){el.innerHTML='<div class="loading">Sem dados de custos na Carta de Custos para o recorte.</div>'+aviso;return;}
  const tot={orc:sumA(rs.map(r=>r.orc)),rem:sumA(rs.map(r=>r.rem)),rea:sumA(rs.map(r=>r.rea))};
  const dOrc=Math.abs(tot.rea)-Math.abs(tot.orc), dRem=Math.abs(tot.rea)-Math.abs(tot.rem);
  const pOrc=Math.abs(tot.orc)>0?dOrc/Math.abs(tot.orc)*100:null, pRem=Math.abs(tot.rem)>0?dRem/Math.abs(tot.rem)*100:null;
  const dcls=v=>v==null?'mut':v>0?'cr':'cg';
  const vigTx=DATA.custosVigTxt?' · '+DATA.custosVigTxt:'';
  /* sem cards em cima: o total do recorte é a linha totalizadora no pé da tabela (Renan, 21/12/2026: "Tire os cards e
     deixe a linha totalizadora na tabela") */
  let h='';
  // tabela agrupada: geral → por UNIDADE; unidade → por PROJETO (a Carta
  // filtrada em cada projeto)
  const base=cod?byCod(DATA.custosProj,cod):rs, key=cod?'n3':'cod';
  const ordPac=p=>{const i=(typeof CartaCalc!=='undefined'?CartaCalc.PACOTES:[]).indexOf(p);return i<0?99:i;};
  const grupos={};base.forEach(r=>{(grupos[r[key]]=grupos[r[key]]||[]).push(r);});
  h+='<table>'+th(cod?'Projeto':'Unidade','Pacote','Orç.','Rem','Real','Δ Orç.','Δ Rem','Δ Orç %','Δ Rem %')+'<tbody>';
  Object.keys(grupos).sort().forEach(g=>{
    // soma por PACOTE dentro do grupo (os pacotes da Carta, na ordem dela)
    const byPac={};grupos[g].forEach(r=>{const pk=r.pac||getPacF(r.conta);const a=byPac[pk]=byPac[pk]||{conta:pk,orc:0,rem:0,rea:0};a.orc+=r.orc;a.rem+=r.rem;a.rea+=r.rea;});
    const rows=Object.values(byPac).sort((a,b)=>ordPac(a.conta)-ordPac(b.conta));
    rows.forEach((r,i)=>{
      const dO=Math.abs(r.rea)-Math.abs(r.orc), dR=Math.abs(r.rea)-Math.abs(r.rem);
      const pO=Math.abs(r.orc)>0?dO/Math.abs(r.orc)*100:null, pR=Math.abs(r.rem)>0?dR/Math.abs(r.rem)*100:null;
      h+=`<tr><td>${i===0?`<b>${escF(g)}</b>`:''}</td>
        <td>${escF(r.conta)}</td><td class="num">${brlFull(r.orc)}</td><td class="num">${brlFull(r.rem)}</td><td class="num">${brlFull(r.rea)}</td>
        <td class="num ${dcls(dO)}">${brlFull(dO)}</td><td class="num ${dcls(dR)}">${brlFull(dR)}</td>
        <td class="num ${dcls(dO)}">${pct0(pO)}</td><td class="num ${dcls(dR)}">${pct0(pR)}</td></tr>`;
    });
    const t={orc:sumA(rows.map(r=>r.orc)),rem:sumA(rows.map(r=>r.rem)),rea:sumA(rows.map(r=>r.rea))};
    const dO=Math.abs(t.rea)-Math.abs(t.orc), dR=Math.abs(t.rea)-Math.abs(t.rem);
    h+=`<tr class="tot-row"><td></td><td>Total</td><td class="num">${brlFull(t.orc)}</td><td class="num">${brlFull(t.rem)}</td><td class="num">${brlFull(t.rea)}</td>
      <td class="num ${dcls(dO)}">${brlFull(dO)}</td><td class="num ${dcls(dR)}">${brlFull(dR)}</td>
      <td class="num ${dcls(dO)}">${pct0(Math.abs(t.orc)>0?dO/Math.abs(t.orc)*100:null)}</td><td class="num ${dcls(dR)}">${pct0(Math.abs(t.rem)>0?dR/Math.abs(t.rem)*100:null)}</td></tr>`;
  });
  h+=`<tr class="tot-row tot-geral"><td><b>${cod?'Total da unidade':'Total geral'}</b></td><td></td><td class="num">${brlFull(tot.orc)}</td><td class="num">${brlFull(tot.rem)}</td><td class="num">${brlFull(tot.rea)}</td>
      <td class="num ${dcls(dOrc)}">${brlFull(dOrc)}</td><td class="num ${dcls(dRem)}">${brlFull(dRem)}</td>
      <td class="num ${dcls(dOrc)}">${pct0(pOrc)}</td><td class="num ${dcls(dRem)}">${pct0(pRem)}</td></tr>`;
  h+='</tbody></table>';
  if(cod) h+='<div class="tbl-sub" style="margin-top:8px">Cada projeto é a Carta de Custos filtrada no projeto; o Total da unidade é a unidade inteira. A soma dos projetos pode não bater com ela: o Rem (tend.) usa a proporção de cada recorte.</div>';
  el.innerHTML=wrapT(h+aviso);
}

// ── STRESS TEST VEÍCULOS ──
// aderência do Stress Test = SEM DESCONTO (desconto 0 → 1, senão 0) — regra da
// coluna Aderência da planilha, confirmada 02/08/2026
function stressVPct(rows){if(!rows.length)return null;return rows.filter(r=>!(r.desc>0)).length/rows.length*100;}
function renderStressV(el,cod){
  const rs=byCod(DATA.stressV,cod);
  if(!rs.length){el.innerHTML='<div class="loading">Sem dados para o recorte.</div>';return;}
  const p=stressVPct(rs);
  const projs=[...new Set(rs.map(r=>r.proj))].filter(Boolean).sort();
  const desc=rs.filter(r=>r.desc>0).sort((a,b)=>b.desc-a.desc);
  const totDesc=sumA(desc.map(r=>r.desc));
  // filtro Saída (Com saída · Sem saída): recorta só a TABELA; a aderência dos cards é a do recorte inteiro
  const fSai=getMsValues('ms-saida'), saiDe=r=>r.saida==='COM SAIDA'?'Com saída':'Sem saída';
  const tab=fSai.length?rs.filter(r=>fSai.includes(saiDe(r))):rs;
  let h=heroAder(p,100)+projDeltas('Aderência por projeto',projs.map(pj=>[pj,stressVPct(rs.filter(r=>r.proj===pj))]));
  h+=`<div class="blk-t">Descontos Stress Test ${totDesc>0?`<span class="cr">· ${brl(totDesc)}</span>`:''}</div>`+
      wrapT('<table>'+th(...thUP(cod),'Projeto','Saída','Saída na Filial','Viagens','Desconto R$')+'<tbody>'+
        tab.slice().sort((a,b)=>b.desc-a.desc||String(a.placa).localeCompare(b.placa)).map(r=>
          `<tr>${tdUP(cod,r.cod||r.fil,r.placa)}<td>${escF(r.proj)}</td>
           <td class="${r.saida==='COM SAIDA'?'cg':'cr'}">${escF(r.saida==='COM SAIDA'?'Com saída':'Sem saída')}</td>
           <td>${escF(r.saidaF||'—')}</td><td class="num">${r.viagens==null?'—':r.viagens}</td>
           <td class="num ${r.desc>0?'cr':'mut'}">${r.desc>0?brlFull(r.desc):'—'}</td></tr>`).join('')+
        (tab.length?'':'<tr><td colspan="${cod?6:7}" class="mut">Nenhuma placa com essa situação de saída no recorte.</td></tr>')+'</tbody></table>');
  el.innerHTML=h;
}

// ── STRESS TEST EMPILHADEIRAS ──
function renderStressE(el,cod){
  const all=byCod(DATA.stressE,cod).filter(r=>r.contratada);
  if(!all.length){el.innerHTML='<div class="loading">Sem equipamentos contratados no recorte.</div>';return;}
  const a1=all.filter(r=>!(r.d1>0)).length/all.length*100;
  const a2=all.filter(r=>!(r.d2>0)).length/all.length*100;
  const at=(a1+a2)/2;
  const desc=all.slice().sort((a,b)=>b.dt-a.dt);
  const tot=sumA(all.map(r=>r.dt)), t1=sumA(all.map(r=>r.d1||0)), t2=sumA(all.map(r=>r.d2||0));
  /* quatro cards no padrão (Renan, 02/12/2026: "Coloque cards no nosso padrão se for pra colocar. Aderência, Desconto 1Q, 2Q e TT") */
  const dc=v=>v>0?'cr':'cg';
  let h=`<div class="custos-hero">${_pnCard('Aderência',pct1(at),clsPctMeta(at),`Meta: 100% · 1ª Q ${pct1(a1)} · 2ª Q ${pct1(a2)}`)}`+
    `${_pnCard('Desconto 1Q',brl(t1),dc(t1),all.filter(r=>r.d1>0).length+' equipamentos')}`+
    `${_pnCard('Desconto 2Q',brl(t2),dc(t2),all.filter(r=>r.d2>0).length+' equipamentos')}`+
    `${_pnCard('Desconto total',brl(tot),dc(tot),all.filter(r=>r.dt>0).length+' equipamentos')}</div>`;
  h+=`<div class="blk-t">Descontos por Equipamento ${tot>0?`<span class="cr">· ${brl(tot)}</span>`:''}</div>`+
    wrapT('<table>'+th(...thUP(cod,'Placa Ginfo'),'Empresa','Desconto 1Q','Desconto 2Q','Desc. Total')+'<tbody>'+
    desc.map(r=>`<tr>${tdUP(cod,r.cod||r.fil,r.placa)}<td>${escF(r.empresa)}</td>
      <td class="num ${r.d1>0?'cr':'mut'}">${r.d1>0?brlFull(r.d1):'—'}</td>
      <td class="num ${r.d2>0?'cr':'mut'}">${r.d2>0?brlFull(r.d2):'—'}</td>
      <td class="num ${r.dt>0?'cr':'mut'}">${r.dt>0?brlFull(r.dt):'—'}</td></tr>`).join('')+'</tbody></table>');
  el.innerHTML=h;
}

// ── CIFV ──
function renderCIFV(el,cod){
  const rs=byCod(DATA.cifv,cod);
  if(!rs.length){
    // sem registro no recorte = sem desconto = aderência 100% (só mostra 'sem dados' se a aba nem carregou)
    el.innerHTML=(DATA.cifv&&DATA.cifv.length)
      ? heroAder(100,100)+'<div class="tbl-sub" style="margin-top:8px">Sem descontos no recorte — aderência 100%.</div>'
      : '<div class="loading">Sem dados para o recorte.</div>';
    return;
  }
  const p=avgA(rs.map(r=>r.ad))*100;
  const projs=[...new Set(rs.map(r=>r.proj))].filter(Boolean).sort();
  const nc=rs.filter(r=>r.dt>0||r.ad===0).sort((a,b)=>b.dt-a.dt);
  const tot=sumA(rs.map(r=>r.dt));
  // ao lado da aderência por projeto: Não realizadas · Rejeitadas · os três
  // descontos (Renan, 19/11/2026)
  const nNao=rs.filter(r=>_n(r.st)==='NAO REALIZADO').length, nRej=rs.filter(r=>_n(r.st).startsWith('REJEITAD')).length;
  const dM=sumA(rs.map(r=>r.dm)), dL=sumA(rs.map(r=>r.dl));
  const cnt=(lb,v,txt)=>`<div class="hero-delta"><span>${lb}</span><b class="${v>0?'cr':'mut'}">${txt}</b></div>`;
  const extra=cnt('Não realizadas',nNao,String(nNao))+cnt('Rejeitadas',nRej,String(nRej))+
    cnt('Desconto Manutenção',dM,dM>0?brl(dM):'—')+cnt('Desconto Lavagem',dL,dL>0?brl(dL):'—')+cnt('Desconto Total',tot,tot>0?brl(tot):'—');
  /* sem os cards por projeto: Aderência e os cinco contadores lado a lado, numa linha (Renan, 21/12/2026: "Tire esses cards, e
     deixe o restante um do lado do outro") */
  const pd=`<div class="hero-deltas" style="margin:2px 0 16px;flex-wrap:wrap">${extra}</div>`;
  let h=heroAder(p,100)+pd;
  h+=`<div class="blk-t">Descontos ${tot>0?`<span class="cr">· ${brl(tot)}</span>`:''}</div>`+
      wrapT('<table>'+th(...thUP(cod,'Veículo'),'Projeto','Status','Manutenção R$','Lavagem R$','Total R$')+'<tbody>'+
        (nc.length?nc:rs.slice(0,20)).map(r=>
        `<tr>${tdUP(cod,r.cod||r.fil,r.placa)}<td>${escF(r.proj)}</td>
         <td class="${r.ad===1?'cg':'cr'}">${escF(r.st||'—')}</td>
         <td class="num ${r.dm>0?'cr':'mut'}">${r.dm>0?brlFull(r.dm):'—'}</td>
         <td class="num ${r.dl>0?'cr':'mut'}">${r.dl>0?brlFull(r.dl):'—'}</td>
         <td class="num ${r.dt>0?'cr':'mut'}">${r.dt>0?brlFull(r.dt):'—'}</td></tr>`).join('')+'</tbody></table>');
  el.innerHTML=h;
}

// ── PREVENTIVAS ──
const clsDias=d=>d==null?'mut':d<0?'cr':d<=30?'cy':'cg';
const clsKm=k=>k==null?'mut':k<=0?'cr':k<=2000?'cy':'cg';
function renderPrev(el,cod){
  const rs=byCod(DATA.prev,cod);
  if(!rs.length){el.innerHTML='<div class="loading">Sem dados para o recorte.</div>';return;}
  const p=avgA(rs.map(r=>r.ad))*100;
  const projs=[...new Set(rs.map(r=>r.proj))].filter(Boolean).sort();
  const ord={'VENCIDA':0,'EM ATENCAO':1,'EM ATENÇÃO':1,'NO PRAZO':2};
  const worst=rs.slice().sort((a,b)=>(ord[_n(a.st)]??3)-(ord[_n(b.st)]??3)||(a.dias??999)-(b.dias??999));
  let h=heroAder(p,100,'',pctD)+projDeltas('Aderência por projeto',projs.map(pj=>{const q=rs.filter(r=>r.proj===pj);return [pj,avgA(q.map(r=>r.ad))*100];}),pctD);
  h+=`<div class="blk-t">Bottom | Placas</div>`+
      wrapT('<table>'+th(...thUP(cod),'Projeto','Marca','Modelo','OS','Status','Dias','Km')+'<tbody>'+
        worst.map(r=>{
          const sc=_n(r.st)==='VENCIDA'?'cr':_n(r.st).startsWith('EM ATEN')?'cy':'cg';
          return `<tr>${tdUP(cod,r.cod||r.fil,r.placa)}<td>${escF(r.proj)}</td><td>${escF(r.marca)}</td><td>${escF(r.modelo)}</td>
          <td>${escF(r.os||'—')}</td><td class="${sc}">${escF(r.st||'—')}</td>
          <td class="num ${clsDias(r.dias)}">${r.dias==null?'—':Math.round(r.dias)}</td>
          <td class="num ${clsKm(r.km)}">${r.km==null?'—':Math.round(r.km).toLocaleString('pt-BR')}</td></tr>`;}).join('')+'</tbody></table>');
  el.innerHTML=h;
}

// ── ALINHAMENTO ──
function renderAlinh(el,cod){
  const rs=byCod(DATA.alinh,cod);
  if(!rs.length){el.innerHTML='<div class="loading">Sem dados para o recorte.</div>';return;}
  const noPrazo=rs.filter(r=>_n(r.st)!=='VENCIDO').length;
  const p=noPrazo/rs.length*100;
  const venc=rs.length-noPrazo;
  let h=heroAder(p,80,` · <b class="cg">${noPrazo} no prazo</b> · <b class="${venc?'cr':'mut'}">${venc} vencido(s)</b>`);
  const worst=rs.slice().sort((a,b)=>(a.dias??999)-(b.dias??999));
  h+=`<div class="blk-t">Bottom | Placas</div>`+
    wrapT('<table>'+th(...thUP(cod),'Próx. Evento','Status','Dias')+'<tbody>'+
    worst.map(r=>`<tr>${tdUP(cod,r.cod||r.fil,r.placa)}
      <td>${fmtD(r.ev)}</td><td class="${_n(r.st)==='VENCIDO'?'cr':'cg'}">${escF(r.st||'—')}</td>
      <td class="num ${clsDias(r.dias)}">${r.dias==null?'—':Math.round(r.dias)}</td></tr>`).join('')+'</tbody></table>');
  el.innerHTML=h;
}

// ── GESTÃO DE OS ──
const OS_META=8;
function renderOS(el,cod){
  const rs=byCod(DATA.os,cod);
  if(!rs.length){el.innerHTML='<div class="loading">Sem OSs em aberto no recorte. ✓</div>';return;}
  const noPrazo=rs.filter(r=>(r.dias??0)<=OS_META).length;
  const p=noPrazo/rs.length*100;
  const cls=p>=90?'cg':p>=70?'cy':'cr';
  let h=`<div class="mini-hero"><div class="mh-label">OSs no prazo (≤ ${OS_META} dias)</div><div class="mh-val ${cls}">${pct1(p)}</div>
    <div class="mh-meta">${document.documentElement.classList.contains('deck')?'Meta: até '+OS_META+' dias':`<b>${rs.length}</b> OSs · <b class="cg">${noPrazo}</b> no prazo · <b class="${rs.length-noPrazo?'cr':'mut'}">${rs.length-noPrazo}</b> fora do prazo`}</div></div>`+
    /* layout novo: os números da linha pequena também viram cards (Renan, 02/12/2026: "Coloque cards no nosso padrão") */
    (document.documentElement.classList.contains('deck')?`<div class="custos-hero">${_pnCard('OSs em aberto',String(rs.length),'mut','')}${_pnCard('No prazo',String(noPrazo),'cg','até '+OS_META+' dias')}${_pnCard('Fora do prazo',String(rs.length-noPrazo),rs.length-noPrazo?'cr':'cg','mais de '+OS_META+' dias')}</div>`:'');
  const worst=rs.slice().sort((a,b)=>(b.dias??0)-(a.dias??0));
  const dCls=d=>d==null?'mut':d<OS_META?'cg':d<=OS_META+2?'cy':'cr';
  if(!cod){
    // geral: média de dias por filial + bottom segmentos/fornecedores
    const gp=(key)=>{const m={};rs.forEach(r=>{const k=r[key]||'—';(m[k]=m[k]||[]).push(r.dias||0);});return Object.entries(m).map(([k,a])=>({k,v:avgA(a)})).sort((a,b)=>b.v-a.v);};
    const mini=(tit,list)=>`<div><div class="blk-t">${tit}</div>${wrapT('<table>'+th('','Média dias')+'<tbody>'+list.slice(0,12).map(o=>`<tr><td>${escF(o.k)}</td><td class="num ${dCls(o.v)}">${o.v==null?'—':(Math.round(o.v*10)/10).toLocaleString('pt-BR')}</td></tr>`).join('')+'</tbody></table>')}</div>`;
    h+=`<div class="tri">${mini('Por unidade',gp('fil'))}${mini('Bottom | Segmentos',gp('seg'))}${mini('Bottom | Fornecedores',gp('forn'))}</div>`;
  }
  h+=`<div class="blk-t">OSs em aberto</div>`+
    wrapT('<table>'+th('Nº OS','Tipo','Placa',cod?'Origem':'Filial','Segmento','Fornecedor','Mecânico','Observação','Dias em Aberto')+'<tbody>'+
    worst.map(r=>`<tr><td><b>${escF(r.os)}</b></td><td>${escF(r.tipo)}</td><td>${escF(r.placa||'—')}</td>
      <td>${escF(cod?r.ori:r.fil)}</td><td>${escF(r.seg||'—')}</td><td>${escF(r.forn||'—')}</td><td>${escF(r.mec||'—')}</td>
      <td style="white-space:normal;max-width:260px">${escF((r.obs||'—').slice(0,90))}</td>
      <td class="num ${dCls(r.dias)}">${r.dias==null?'—':(Math.round(r.dias*10)/10).toLocaleString('pt-BR')}</td></tr>`).join('')+'</tbody></table>');
  el.innerHTML=h;
}

// ── CHECKLIST (Saída com OS Crítica — norma FROTA-031120) ──
// O relatório traz o ano todo; o farol mostra SÓ as Saídas do MÊS ATUAL
// (Tipo Checklist = "Saída" → o veículo saiu com OS crítica apontada).
// até o 3º dia ÚTIL do mês (seg–sex)? — corte do Checklist/OS crítica (Renan, 03/08/2026)
function ateTerceiroDiaUtil(d){let u=0;for(let i=1;i<=d.getDate();i++){const w=new Date(d.getFullYear(),d.getMonth(),i).getDay();if(w>=1&&w<=5)u++;}return u<=3;}
function renderChk(el,cod){
  if(!DATA.chk){el.innerHTML='<div class="loading">Aguardando a primeira coleta do robô Ginfo (base <b>checklist-031120</b> no Supabase).</div>';return;}
  // mês de referência = regra do robô: até o 3º dia útil, mês anterior; depois, mês atual
  const hoje=new Date();
  const ref=ateTerceiroDiaUtil(hoje)?new Date(hoje.getFullYear(),hoje.getMonth()-1,1):hoje;
  const m0=ref.getMonth(),a0=ref.getFullYear();
  const rs=byCod(DATA.chk,cod).filter(r=>_n(r.tipo).includes('SAIDA')&&r.dt&&r.dt.getMonth()===m0&&r.dt.getFullYear()===a0);
  const att=DATA.chkAtt?' · última exportação do Ginfo: '+DATA.chkAtt.toLocaleDateString('pt-BR')+' '+DATA.chkAtt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
  let h=`<div class="mini-hero"><div class="mh-label">SAÍDA COM OS CRÍTICA — ${ref.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}).toUpperCase()}</div>
    <div class="mh-val ${rs.length?'cr':'cg'}">${rs.length}</div><div class="mh-meta">saída(s) com OS crítica no mês${att}</div></div>`+
    (document.documentElement.classList.contains('deck')?`<div class="custos-hero">${_pnCard('Placas',String(new Set(rs.map(r=>r.placa)).size),rs.length?'cr':'cg','com saída com OS crítica')}</div>`:'');
  if(!rs.length){el.innerHTML=h+'<div class="loading">Nenhuma saída com OS crítica no mês. ✓</div>';return;}
  const ord=rs.slice().sort((a,b)=>(b.dt?b.dt.getTime():0)-(a.dt?a.dt.getTime():0));
  h+=`<div class="blk-t">Saídas com OS crítica</div>`+
    wrapT('<table>'+th('Data','Motorista',...thUP(cod),'Tipo Veículo','Projeto','Tipo Checklist','Status','Problema')+'<tbody>'+
    ord.map(r=>`<tr><td>${fmtD(r.dt)}</td><td>${escF(r.mot||'—')}</td>${tdUP(cod,r.cod||r.fil,r.placa)}
      <td>${escF(r.tv||'—')}</td><td>${escF(r.proj||'—')}</td><td>${escF(r.tipo||'—')}</td><td>${escF(r.st||'—')}</td>
      <td style="white-space:normal;max-width:280px">${escF(r.prob||'—')}</td></tr>`).join('')+'</tbody></table>');
  el.innerHTML=h;
}

// ── RANKING DE UNIDADES (geral) ──
// pneus por unidade (da API/Supabase) — mesmas fórmulas da seção Pneus
function pneusStats(cod){
  const P=DATA.pneus; if(!P) return {af:null,mm:null,ca:null};
  const tires=P.tires.filter(t=>cod?t.cod===cod:true);
  const veic=P.veic.filter(v=>cod?v.cod===cod:true);
  const ref=P.ult;
  const af=veic.length?veic.filter(v=>(ref-v.dt.getTime())<=30*864e5).length/veic.length*100:null;
  const cnt={Bloquear:0,Recapar:0,Regular:0,Bom:0}; tires.forEach(t=>{if(t.st)cnt[t.st]++;});
  const totMM=tires.filter(t=>t.st).length, crit=cnt.Bloquear+cnt.Recapar;
  const mm=totMM?(totMM-crit)/totMM*100:null;
  const comP=tires.filter(t=>t.pIdeal>0&&t.desv!=null);
  const ca=comP.length?comP.filter(t=>Math.abs(t.desv)<=10).length/comP.length*100:null;
  return {af,mm,ca};
}
function unitStats(cod){
  const sv=stressVPct(byCod(DATA.stressV,cod));
  const se=(()=>{const a=byCod(DATA.stressE,cod).filter(r=>r.contratada);if(!a.length)return null;return ((a.filter(r=>!(r.d1>0)).length+a.filter(r=>!(r.d2>0)).length)/(2*a.length))*100;})();
  const cf=(()=>{const a=byCod(DATA.cifv,cod);if(a.length)return avgA(a.map(r=>r.ad))*100;return (DATA.cifv&&DATA.cifv.length)?100:null;})();  // sem registro = sem desconto = 100%
  const pv=(()=>{const a=byCod(DATA.prev,cod);return a.length?avgA(a.map(r=>r.ad))*100:null;})();
  const al=(()=>{const a=byCod(DATA.alinh,cod);return a.length?a.filter(r=>_n(r.st)!=='VENCIDO').length/a.length*100:null;})();
  const os=(()=>{const a=byCod(DATA.os,cod);return a.length?a.filter(r=>(r.dias??0)<=OS_META).length/a.length*100:100;})();
  const cu=(()=>{const a=byCod(DATA.custos,cod);if(!a.length)return null;const o=sumA(a.map(r=>r.orc)),re=sumA(a.map(r=>r.rea));return Math.abs(o)>0?(Math.abs(re)-Math.abs(o))/Math.abs(o)*100:null;})();
  const dp=(()=>{const a=(DATA.disp||[]).filter(r=>r.cod===cod);if(!a.length)return null;const at=sumA(a.map(r=>r.ativos)),ind=sumA(a.map(r=>r.indisp));return at>0?(at-ind)/at*100:null;})();
  // Checklist (Saída com OS Crítica) — binário: 0 saídas críticas no mês de referência = 100, alguma = 0
  const ck=(()=>{
    if(!DATA.chk)return null;
    const hoje=new Date();
    const ref=ateTerceiroDiaUtil(hoje)?new Date(hoje.getFullYear(),hoje.getMonth()-1,1):hoje;
    const n=byCod(DATA.chk,cod).filter(r=>_n(r.tipo).includes('SAIDA')&&r.dt&&r.dt.getMonth()===ref.getMonth()&&r.dt.getFullYear()===ref.getFullYear()).length;
    return n?0:100;
  })();
  const _ps=pneusStats(cod);
  return {sv,se,cf,pv,al,os,cu,dp,ck,af:_ps.af,mm:_ps.mm,ca:_ps.ca};
}
// extras (opcional, usado pelo Gestão à Vista): colunas a mais no fim da
// tabela — cada uma {lb, corte, of(cod)→{v,cls}}. Informativas, fora da média.
function renderRanking(el,extras){
  extras=extras||[];
  const list=codsFiltrados().map(cod=>{
    const s=unitStats(cod);
    const score=avgA([s.sv,s.se,s.cf,s.pv,s.al,s.os,s.dp,s.af,s.mm,s.ca]);
    return {cod,...s,score};
  }).sort((a,b)=>(b.score??-1)-(a.score??-1));
  const cell=(v,cls)=>`<td class="num ${cls}">${pct1(v)}</td>`;
  const cCu=v=>v==null?'mut':v<=0?'cg':v<=5?'cy':'cr';
  // Cortes de cor de cada coluna — a MESMA fonte alimenta o tooltip do cabeçalho
  // e a legenda abaixo da tabela, para os dois nunca divergirem do código.
  const RK_CORTES={
    'Média':`≥ 90% verde · 80–89,9% amarelo · < 80% vermelho`,
    'Stress Veíc.':'100% verde · 95–99,9% amarelo · < 95% vermelho',
    'Stress Emp.':'100% verde · 95–99,9% amarelo · < 95% vermelho',
    'CIFV':'100% verde · 95–99,9% amarelo · < 95% vermelho',
    'Preventivas':'100% verde · 95–99,9% amarelo · < 95% vermelho',
    'Alinhamento':'≥ 80% verde · < 80% vermelho (não tem faixa amarela)',
    'OS no prazo':'≥ 90% verde · 70–89,9% amarelo · < 70% vermelho',
    'Saída OS Crít.':'binária: 100% verde (nenhuma saída crítica) · 0% vermelho',
    'Disponib.':`≥ ${DISP_SONHO}% verde (sonho) · ${DISP_META}–${String(DISP_SONHO-0.1).replace('.',',')}% amarelo (meta) · < ${DISP_META}% vermelho`,
    'Aferições':'≥ 95% verde · 85–94,9% amarelo · < 85% vermelho',
    'Milimetr.':'≥ 90% verde · 75–89,9% amarelo · < 75% vermelho',
    'Calibr.':'≥ 90% verde · 75–89,9% amarelo · < 75% vermelho',
    'Custos Δ Orç %':'≤ 0% verde (dentro do orçado) · até +5% amarelo · > +5% vermelho',
  };
  extras.forEach(x=>{if(x.corte)RK_CORTES[x.lb]=x.corte;});
  const rkHead='<thead><tr>'+['#','Unidade','Média','Stress Veíc.','Stress Emp.','CIFV','Preventivas','Alinhamento','OS no prazo','Saída OS Crít.','Disponib.','Aferições','Milimetr.','Calibr.','Custos Δ Orç %'].concat(extras.map(x=>x.lb)).map((h,i)=>{
    const t=RK_CORTES[h];
    return `<th${i>=2?' class="num"':''}${t?` title="${escF(h)}: ${escF(t)}"`:''}>${h}</th>`;
  }).join('')+'</tr></thead>';
  const legenda=`<div class="rk-leg">
    <div class="rk-leg-cores">
      <span><i class="dot g"></i> No alvo</span>
      <span><i class="dot y"></i> Atenção</span>
      <span><i class="dot r"></i> Fora</span>
      <span><i class="dot m"></i> Sem dado no período</span>
      <span class="rk-leg-nota">passe o mouse no cabeçalho para ver o corte da coluna</span>
    </div>
    <div class="rk-leg-cortes">${Object.entries(RK_CORTES).map(([k,v])=>`<span><b>${escF(k)}</b> ${escF(v)}</span>`).join('')}</div>
  </div>`;
  el.innerHTML=wrapT('<table>'+rkHead+'<tbody>'+
    list.map((u,i)=>{
      // faixas da Média (Renan, 21/10/2026): 90–100 verde · 80–89,9 amarelo · < 80 vermelho
      const sc=u.score==null?'mut':u.score>=90?'#3BB33B':u.score>=80?'#EAB308':'#FF6666';
      return `<tr><td class="mut">${i+1}</td><td><b>${u.cod}</b></td>
      <td class="num">${u.score==null?'—':`<span class="pill" style="background:${sc};--c:${u.score>=90?'var(--verde,#3BB33B)':u.score>=80?'var(--ambar,#EAB308)':'var(--vermelho,#FF6666)'}">${pct1(u.score)}</span>`}</td>
      ${cell(u.sv,clsPctMeta(u.sv))}${cell(u.se,clsPctMeta(u.se))}${cell(u.cf,clsPctMeta(u.cf))}${cell(u.pv,clsPctMeta(u.pv))}
      ${cell(u.al,u.al==null?'mut':u.al>=80?'cg':'cr')}${cell(u.os,u.os==null?'mut':u.os>=90?'cg':u.os>=70?'cy':'cr')}${cell(u.ck,u.ck==null?'mut':u.ck>=100?'cg':'cr')}${cell(u.dp,dispCls(u.dp))}${cell(u.af,clsPctMeta(u.af,95,85))}${cell(u.mm,clsPctMeta(u.mm,90,75))}${cell(u.ca,clsPctMeta(u.ca,90,75))}
      <td class="num ${cCu(u.cu)}">${u.cu==null?'—':(u.cu>0?'+':'')+pct0(u.cu)}</td>${extras.map(x=>{const r=x.of(u.cod);return `<td class="num ${r.cls}">${r.v}</td>`;}).join('')}</tr>`;}).join('')+'</tbody></table>')+legenda+
    '<div class="tbl-sub rk-sub" style="margin-top:8px">Média = aderências (Stress V/E, CIFV, Preventivas, Alinhamento, OS no prazo, Disponibilidade, Aferições, Milimetragem e Calibragem). Saída OS Crít. é binária (Checklist do mês de referência: 100% sem saída crítica, 0% com) e Custos é informativo (Δ Real vs Orç do mês) — os dois fora da média. Aferições/Milimetragem/Calibragem vêm da API (foto Prolog); detalhe na seção Pneus abaixo.</div>';
}

// ── RESUMO EXECUTIVO (geral) ──
function renderResumo(el){
  const stats=codsFiltrados().map(cod=>({cod,...unitStats(cod)}));
  const pos=[],neg=[],aten=[],acao=[];
  // "Pior unidade" só compara quando há mais de uma unidade no recorte, e só
  // aponta quem está abaixo de 100% — na visão de UMA unidade (ex.: GRL) virava
  // "Preventivas: pior unidade GRL (100%)" (Renan, 24/09/2026).
  const worstBy=(k,label,fmt)=>{if(stats.length<2)return null;const w=stats.filter(s=>s[k]!=null).sort((a,b)=>a[k]-b[k])[0];if(w&&w[k]<100)return `${label}: pior unidade <b>${w.cod}</b> (${fmt(w[k])})`;return null;};
  // Contagens e descontos pelo MESMO recorte de unidade das outras visões (byCod):
  // antes somavam a rede inteira e a unidade via o total de todo mundo.
  const descV=sumA(byCod(DATA.stressV).map(r=>r.desc));
  const descE=sumA(byCod(DATA.stressE).filter(r=>r.contratada).map(r=>r.dt));
  const descC=sumA(byCod(DATA.cifv).map(r=>r.dt));
  const totDesc=descV+descE+descC;
  const vencPrev=byCod(DATA.prev).filter(r=>_n(r.st)==='VENCIDA').length;
  const vencAl=byCod(DATA.alinh).filter(r=>_n(r.st)==='VENCIDO').length;
  const osFora=byCod(DATA.os).filter(r=>(r.dias??0)>OS_META).length;
  stats.forEach(s=>{[['sv','Stress Veíc.'],['cf','CIFV'],['pv','Preventivas']].forEach(([k,lb])=>{if(s[k]!=null&&s[k]>=100)pos.push(`<b>${s.cod}</b> — ${lb} 100%`);});});
  if(totDesc>0)neg.push(`Descontos da semana somam <b class="cr">${brl(totDesc)}</b> (Stress V ${brl(descV)} · Emp. ${brl(descE)} · CIFV ${brl(descC)})`);
  if(vencPrev)neg.push(`<b class="cr">${vencPrev}</b> preventiva(s) VENCIDA(S)`);
  if(vencAl)neg.push(`<b class="cr">${vencAl}</b> alinhamento(s) vencido(s)`);
  if(osFora)aten.push(`<b class="cy">${osFora}</b> OS(s) acima de ${OS_META} dias em aberto`);
  [ ['sv','Stress Veíc.'],['cf','CIFV'],['pv','Preventivas'],['al','Alinhamento'] ].forEach(([k,lb])=>{const w=worstBy(k,lb,pct1);if(w)aten.push(w);});
  if(totDesc>0)acao.push('Unidades com desconto: tratar placas SEM SAÍDA / não conformes antes da próxima janela.');
  if(vencPrev)acao.push('Programar as preventivas vencidas (tabela Preventivas · piores primeiro).');
  if(osFora)acao.push('Cobrar fornecedores das OSs mais antigas (tabela Gestão de OS).');
  const quad=(t,items,cls)=>`<div class="quad ${cls}"><div class="quad-t">${t}</div>${items.length?'<ul>'+items.slice(0,6).map(i=>`<li>${i}</li>`).join('')+'</ul>':'<div class="mut" style="font-size:11px">—</div>'}</div>`;
  el.innerHTML=`<div class="quads">${quad('<i class="dot g"></i> Positivos',pos.slice(0,6),'q-pos')}${quad('<i class="dot r"></i> Críticos',neg,'q-neg')}${quad('<i class="dot y"></i> Atenção',aten,'q-at')}${quad('Próximos passos',acao,'q-ac')}</div>`;
}

// ── DISPONIBILIDADE (foto da última vigência) ──
function renderDisp(el,cod,soPlacas){
  const rs=(DATA.disp||[]).filter(r=>cod?r.cod===cod:passU(r.cod));
  if(!rs.length){el.innerHTML='<div class="loading">Sem dados de disponibilidade para o recorte.</div>'+dispFonteTxt();return;}
  const at=sumA(rs.map(r=>r.ativos)),ind=sumA(rs.map(r=>r.indisp));
  const p=at>0?(at-ind)/at*100:null;
  let h=`<div class="mini-hero"><div class="mh-label">DISPONIBILIDADE</div><div class="mh-val ${dispCls(p)}">${pct1(p)}</div>
    <div class="mh-meta">Meta ${DISP_META}% · Sonho ${DISP_SONHO}%${document.documentElement.classList.contains('deck')?'':` · <b>${Math.round(at)}</b> ativos · <b class="${ind?'cr':'mut'}">${Math.round(ind)}</b> indisponíveis`}</div></div>`+
    (document.documentElement.classList.contains('deck')?`<div class="custos-hero">${_pnCard('Ativos',String(Math.round(at)),'mut','')}${_pnCard('Indisponíveis',String(Math.round(ind)),ind?'cr':'cg','')}</div>`:'');
  // tabela por unidade (geral) ou por tier (unidade) — no Gestão à Vista essa
  // comparação vive na visão Ranking (soPlacas=true pula direto para as placas)
  if(!soPlacas){
  const g={};rs.forEach(r=>{const k=(cod?(r.tier||'—'):r.cod);(g[k]=g[k]||{ativos:0,indisp:0}).ativos+=r.ativos;g[k].indisp+=r.indisp;});
  h+=wrapT('<table>'+th(cod?'Tier':'Unidade','Ativos','Indisponíveis','Disponib. %')+'<tbody>'+
    Object.keys(g).sort().map(k=>{const o=g[k];const pc=o.ativos>0?(o.ativos-o.indisp)/o.ativos*100:null;
      return `<tr><td><b>${cod?escF(k):escF(k)+' <span class="mut">'+escF(UNIDADES[k]||'')+'</span>'}</b></td>
        <td class="num">${Math.round(o.ativos)}</td><td class="num ${o.indisp?'cr':'mut'}">${Math.round(o.indisp)}</td>
        <td class="num ${dispCls(pc)}">${pct1(pc)}</td></tr>`;}).join('')+'</tbody></table>');
  }
  // placas indisponíveis
  const indL=(DATA.dispInd||[]).filter(r=>cod?r.cod===cod:passU(r.cod)).filter(passPP).sort((a,b)=>(b.dias??0)-(a.dias??0));
  if(indL.length){
    const dCls=d=>d==null?'mut':d>7?'cr':d>3?'cy':'cg';
    h+=`<div class="blk-t" style="margin-top:14px">Placas indisponíveis <span class="cr">· ${indL.length}</span></div>`+
      wrapT('<table>'+th(...thUP(cod),'Projeto','Grupo','Problema','Status','Parada em','Previsão','Dias parado')+'<tbody>'+
      indL.map(r=>`<tr>${tdUP(cod,r.cod,r.placa)}
        <td>${escF(r.proj||'—')}</td><td>${escF(r.grupo||'—')}</td>
        <td style="white-space:normal;max-width:280px">${escF((r.desc||'—').slice(0,110))}</td>
        <td>${escF(r.st||'—')}</td><td>${escF(r.dPar||'—')}</td><td>${escF(r.prev||'—')}</td>
        <td class="num ${dCls(r.dias)}">${r.dias==null?'—':Math.round(r.dias)}</td></tr>`).join('')+'</tbody></table>');
  }else if(DATA.dispInd){
    h+=`<div class="tbl-sub" style="margin-top:12px">Nenhuma placa indisponível no recorte. ✓</div>`;
  }
  // DE QUAL BASE isso saiu. Ficou sem legenda por 36 dias e foi assim que a
  // tela pôde mostrar a planilha do Apps Script enquanto as unidades lançavam
  // no app, sem nada na tela denunciando a diferença.
  h+=dispFonteTxt();
  el.innerHTML=h;
}
// legenda da fonte (usada na visão Disponibilidade e no Ranking)
function dispFonteTxt(){
  const f=(DATA.fonte||{}).disp;
  if(!f)return '';
  if(f.src==='app'){
    const q=f.att?` · último lançamento ${f.att.toLocaleDateString('pt-BR')} ${f.att.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`:'';
    const fo=f.foto?` · ativos da foto de ${String(f.foto).slice(8,10)}/${String(f.foto).slice(5,7)}`:'';
    return `<div class="tbl-sub" style="margin-top:10px">Fonte: <b>app de Indisponibilidade</b> — eventos abertos agora${q}${fo}.</div>`;
  }
  return `<div class="tbl-sub" style="margin-top:10px"><b class="cr">Banco de dados sem resposta</b> (${f.motivo||'erro'}) — sem os eventos do app de Indisponibilidade não há o que mostrar. Recarregue em instantes; se persistir, o banco está fora do ar.</div>`;
}
// ── PNEUS (foto Prolog — 3 blocos: Aferições · Milimetragem · Calibragem, como no painel /pneus/) ──
const COR_ST={Bloquear:'#FF6666',Recapar:'#F97316',Regular:'#EAB308',Bom:'#3BB33B'};
const _pnDot=c=>`<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${c};margin-right:6px"></span>`;
const _pnCard=(lb,val,cls,sub)=>`<div class="ch-min"><span>${lb}</span><b class="${cls}">${val}</b>${sub?`<small class="mut">${sub}</small>`:''}</div>`;
const _pnTh=cols=>'<thead><tr>'+cols.map(c=>Array.isArray(c)?`<th class="ctr">${c[0]}</th>`:`<th>${c}</th>`).join('')+'</tr></thead>';
async function _pneusBase(el,cod){
  el.innerHTML='<div class="loading">Lendo a base de Pneus (Prolog/Conlog)…</div>';
  let P;try{P=await loadPneus();}catch(e){el.innerHTML='<div class="loading">Não consegui ler a base de Pneus agora. Tente atualizar.</div>';return null;}
  const tires=P.tires.filter(t=>cod?t.cod===cod:true).filter(passPP);
  if(!tires.length){el.innerHTML='<div class="loading">Sem pneus no recorte.</div>';return null;}
  return {P,tires};
}
const _pnFoot=(P,extra)=>{const dt=new Date(P.ult);return `<div class="tbl-sub" style="margin-top:8px">Foto Prolog de ${dt.toLocaleDateString('pt-BR')} ${dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})} · só pneus em uso · 1 leitura por posição (aferição mais recente).${extra||''}</div>`;};
const _pnPl=(t,cod)=>(cod?'':escF(t.cod)+(t.tier?' '+escF(t.tier):'')+'</td><td>')+escF(t.placa);
const _pnPos=t=>escF(String(t.nomePosicao||t.posicao||'—'));
const _pnData=d=>d?new Date(d).toLocaleDateString('pt-BR'):'—';
const _pnF1=v=>v==null?'—':(Math.round(v*100)/100).toLocaleString('pt-BR');

// 1) AFERIÇÕES — ranking de placas (última aferição · dias · situação)
async function renderPneusAfer(el,cod){
  const B=await _pneusBase(el,cod);if(!B)return;const {P,tires}=B;
  const veic=P.veic.filter(v=>cod?v.cod===cod:true);
  const afer=veic.length?veic.filter(v=>(P.ult-v.dt.getTime())<=30*864e5).length/veic.length*100:null;
  const byPl={};tires.forEach(t=>{if(!t.placa)return;const c=byPl[t.placa];if(!c||new Date(t.dt)>new Date(c.dt))byPl[t.placa]={placa:t.placa,cod:t.cod,tier:t.tier,dt:t.dt};});
  const placas=Object.values(byPl).map(p=>({...p,dias:Math.round((P.ult-new Date(p.dt).getTime())/864e5)})).sort((a,b)=>b.dias-a.dias);
  /* mais cards (Renan, 21/12/2026: "Aqui não faria sentido ter mais cards?"): os veículos pela idade da última aferição */
  const dv=v=>(P.ult-v.dt.getTime())/864e5, nDia=veic.filter(v=>dv(v)<=20).length, nAt=veic.filter(v=>dv(v)>20&&dv(v)<=30).length, nVen=veic.filter(v=>dv(v)>30).length;
  let h=`<div class="custos-hero">${_pnCard('Aferições (30d)',pct1(afer),clsPctMeta(afer,95,85),veic.length+' veículos')}
    ${_pnCard('Em dia',String(nDia),'cg','até 20 dias')}
    ${_pnCard('Atenção',String(nAt),nAt?'cy':'cg','21 a 30 dias')}
    ${_pnCard('Vencidas',String(nVen),nVen?'cr':'cg','mais de 30 dias')}</div>`;
  h+=wrapT('<table>'+_pnTh([...thUP(cod),['Última aferição'],['Dias'],['Situação']])+'<tbody>'+
    placas.map(p=>`<tr>${tdUP(cod,p.cod+(p.tier?' '+p.tier:''),p.placa)}
      <td class="ctr">${_pnData(p.dt)}</td>
      <td class="ctr ${p.dias<=30?'cg':'cr'}">${p.dias}</td>
      <td class="ctr ${p.dias<=30?'cg':'cr'}">${p.dias<=30?'Em dia':'Aferir'}</td></tr>`).join('')+'</tbody></table>');
  el.innerHTML=h+_pnFoot(P);
}

// 2) MILIMETRAGEM — previsão de troca (desgaste real → 3mm) + menor sulco; lista só Bloquear/Recapar/Regular
async function renderPneusMM(el,cod){
  const B=await _pneusBase(el,cod);if(!B)return;const {P,tires}=B;
  const cnt={Bloquear:0,Recapar:0,Regular:0,Bom:0};tires.forEach(t=>{if(t.st)cnt[t.st]++;});
  const totMM=tires.filter(t=>t.st).length,crit=cnt.Bloquear+cnt.Recapar;
  const mmOk=totMM?(totMM-crit)/totMM*100:null;
  let h=`<div class="custos-hero">
    ${_pnCard('Milimetragem OK',pct1(mmOk),clsPctMeta(mmOk,90,75),totMM+' pneus')}
    ${_pnCard('Críticos',String(crit),crit?'cr':'cg','bloquear + recapar')}
    ${_pnCard('Bloquear',String(cnt.Bloquear),cnt.Bloquear?'cr':'cg','sulco abaixo de 2 mm')}
    ${_pnCard('Recapar',String(cnt.Recapar),cnt.Recapar?'cy':'cg','até 3 mm')}
    ${_pnCard('Regular',String(cnt.Regular),'','3 a 6 mm')}
    ${_pnCard('Bom',String(cnt.Bom),'cg','acima de 6 mm')}
  </div>`;
  const lista=tires.filter(t=>t.menor!=null&&t.st&&t.st!=='Bom')
    .sort((a,b)=>{const pa=a.prev==null?1e9:a.prev,pb=b.prev==null?1e9:b.prev;return pa-pb||a.menor-b.menor;});
  const ampC=v=>v==null?'':v>5?'cr':v>3?'cy':'cg';
  const prevTxt=t=>t.prev==null?'—':t.prev<=0?'Imediata':(t.prevEst?'≈ ':'')+_pnData(Date.now()+t.prev*864e5);
  const prevCor=d=>d==null?'':d<=30?'#FF6666':d<=60?'#F97316':d<=90?'#EAB308':'#3BB33B';
  h+=wrapT('<table>'+_pnTh(['Nº de Fogo',...thUP(cod),['Posição'],['Marca'],['Vida'],['Marca Banda'],['Banda'],['mm1'],['mm2'],['mm3'],['mm4'],['Amplitude'],['Menor MM'],['Status'],['Prev. troca'],['Última afer.']])+'<tbody>'+
    lista.map(t=>{const c=COR_ST[t.st]||'#94A3B8';
      return `<tr><td><b>${escF(t.serial||'—')}</b></td><td>${_pnPl(t,cod)}</td><td class="ctr">${_pnPos(t)}</td>
      <td class="ctr">${escF(t.marca||'—')}</td><td class="ctr">${t.vida?('V'+t.vida):'—'}</td>
      <td class="ctr">${t.vida>1?escF(t.bandaMarca||'—'):'—'}</td><td class="ctr">${t.vida>1?escF(t.banda||'—'):'—'}</td>
      <td class="ctr">${_pnF1(t.mm1)}</td><td class="ctr">${_pnF1(t.mm2)}</td><td class="ctr">${_pnF1(t.mm3)}</td><td class="ctr">${_pnF1(t.mm4)}</td>
      <td class="ctr ${ampC(t.amp)}" style="font-weight:700">${_pnF1(t.amp)}</td>
      <td class="ctr" style="color:${c};font-weight:700">${_pnF1(t.menor)}</td>
      <td class="ctr" style="white-space:nowrap">${_pnDot(c)}${escF(t.st)}</td>
      <td class="ctr" style="color:${prevCor(t.prev)};font-weight:700">${prevTxt(t)}</td>
      <td class="ctr">${_pnData(t.dt)}</td></tr>`;}).join('')+'</tbody></table>');
  el.innerHTML=h+_pnFoot(P,' Milimetragem: &lt;2 Bloquear · ≤3 Recapar · ≤6 Regular · &gt;6 Bom. Amplitude: &gt;5 vermelho · &gt;3 amarelo · senão verde. Prev. troca = data em que o pneu chega a '+PULL_POINT+'mm — mesmo motor do painel Pneus (taxa de desgaste real por regressão + km/dia do combustível, com cascata de fallbacks; ≈ = taxa estimada por grupo).');
}

// 3) CALIBRAGEM — pressão ideal × real, ranking pelo maior desvio
async function renderPneusCal(el,cod){
  const B=await _pneusBase(el,cod);if(!B)return;const {P,tires}=B;
  const comP=tires.filter(t=>t.pIdeal>0&&t.desv!=null);
  const calOk=comP.length?comP.filter(t=>Math.abs(t.desv)<=10).length/comP.length*100:null;
  const nAlta=comP.filter(t=>t.desv>10).length, nBaixa=comP.filter(t=>t.desv<-10).length, nOk=comP.length-nAlta-nBaixa;
  let h=`<div class="custos-hero">${_pnCard('Calibragem OK',pct1(calOk),clsPctMeta(calOk,98,85),comP.length+' pneus · ±10% da ideal')}
    ${_pnCard('Dentro da faixa',String(nOk),'cg','até 10% de desvio')}
    ${_pnCard('Baixa pressão',String(nBaixa),nBaixa?'cr':'cg','mais de 10% abaixo')}
    ${_pnCard('Alta pressão',String(nAlta),nAlta?'cr':'cg','mais de 10% acima')}</div>`;
  const lista=comP.slice().sort((a,b)=>Math.abs(b.desv)-Math.abs(a.desv));
  h+=wrapT('<table>'+_pnTh(['#','Nº de Fogo',...thUP(cod),['Posição'],['Marca'],['Vida'],['Pressão Ideal'],['Pressão Atual'],['Desvio'],['Status']])+'<tbody>'+
    lista.map((t,i)=>{const st=t.desv>10?'Alta Pressão':t.desv<-10?'Baixa Pressão':'OK';
      // pneu a pneu: dentro de ±10% verde, fora vermelho (Renan, 22/08/2026)
      const cor=st==='OK'?'#3BB33B':'#FF6666';
      return `<tr><td class="mut">${i+1}</td><td><b>${escF(t.serial||'—')}</b></td><td>${_pnPl(t,cod)}</td><td class="ctr">${_pnPos(t)}</td>
      <td class="ctr">${escF(t.marca||'—')}</td><td class="ctr">${t.vida?('V'+t.vida):'—'}</td>
      <td class="ctr">${_pnF1(t.pIdeal)} PSI</td><td class="ctr">${_pnF1(t.pAtual)} PSI</td>
      <td class="ctr" style="color:${cor};font-weight:700">${(t.desv>0?'+':'')+pct0(t.desv)}</td>
      <td class="ctr" style="white-space:nowrap">${_pnDot(cor)}${st}</td></tr>`;}).join('')+'</tbody></table>');
  el.innerHTML=h+_pnFoot(P,' Calibragem OK = ±10% da pressão ideal (pneu a pneu: dentro verde, fora vermelho). Meta do %: ≥98% verde · 85–98% amarelo · &lt;85% vermelho.');
}

// ═══════════════ MONTAGEM DAS PÁGINAS ═══════════════
function renderFarol(el,cod){
  // "última exportação" do robô Ginfo na legenda de cada tabela (pedido 03/08/2026)
  const fx=k=>{
    const f=DATA.fonte&&DATA.fonte[k];
    if(!f)return '';
    if(f.src==='ginfo')return f.att?` · <b>última exportação do Ginfo: ${f.att.toLocaleDateString('pt-BR')} ${f.att.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</b>`:' · fonte: robô Ginfo';
    return ' · fonte: planilha Farol Semanal (fallback)';
  };
  const S=[];
  if(!cod){S.push(['resumo','Resumo Executivo','Leitura automática do farol da semana']);S.push(['ranking','Ranking das Unidades','Aderências por indicador — melhor → pior']);}
  S.push(['custos','Custos',custosSub(cod)]);
  S.push(['stressv','Stress Test — Veículos','Aderência (sem desconto) vs meta 100% · descontos por placa'+fx('stressV')]);
  const temEmp=byCod(DATA.stressE,cod).filter(r=>r.contratada).length>0;
  if(temEmp) S.push(['stresse','Stress Test — Empilhadeiras','Aderência 1ª/2ª quinzena · descontos por equipamento'+fx('stressE')]);
  S.push(['prev','Preventivas','Aderência vs 100% · placas por status, dias e km'+fx('prev')]);
  S.push(['cifv','CIFV','Aderência das fotos da frota vs 100% · descontos por veículo'+fx('cifv')]);
  S.push(['alinh','Alinhamento','No prazo vs vencidos · placas por próximo evento'+fx('alinh')]);
  S.push(['os','Gestão de OS','% no prazo (≤8 dias) · OSs em aberto'+fx('os')]);
  // a regra do mês de referência (até o 3º dia útil = mês anterior) fica só no
  // código; na tela o próprio card já diz de qual mês é o número
  S.push(['chk','Checklist','Saída com OS Crítica — norma 031120']);
  S.push(['disp','Disponibilidade','Foto da última vigência — veículos disponíveis da frota']);
  S.push(['pneus-afer','Pneus','<i>Aferições</i>']);
  S.push(['pneus-mm','Pneus','<i>Milimetragem</i>']);
  S.push(['pneus-cal','Pneus','<i>Calibragem</i>']);
  el.innerHTML=S.map(([id,t,sub])=>secBox(id,t,sub)).join('');
  const put=(id,fn)=>{const b=document.getElementById('body-'+id);try{fn(b,cod);}catch(e){console.error(id,e);b.innerHTML='<div class="loading">Erro ao montar esta seção.</div>';}};
  if(!cod){put('resumo',el2=>renderResumo(el2));put('ranking',el2=>renderRanking(el2));}
  put('custos',renderCustos);put('stressv',renderStressV);if(temEmp)put('stresse',renderStressE);
  put('prev',renderPrev);put('cifv',renderCIFV);put('alinh',renderAlinh);put('os',renderOS);put('chk',renderChk);
  put('disp',renderDisp);
  renderPneusAfer(document.getElementById('body-pneus-afer'),cod).catch(e=>{console.error('pneus-afer',e);});
  renderPneusMM(document.getElementById('body-pneus-mm'),cod).catch(e=>{console.error('pneus-mm',e);});
  renderPneusCal(document.getElementById('body-pneus-cal'),cod).catch(e=>{console.error('pneus-cal',e);});
}

// hero da página: dots por indicador
function renderHeroDots(el,cod){
  const stats=cod?unitStats(cod):(()=>{ // geral = média das unidades (respeita o filtro)
    const all=codsFiltrados().map(unitStats);
    const m=k=>avgA(all.map(a=>a[k]));
    return {sv:m('sv'),se:m('se'),cf:m('cf'),pv:m('pv'),al:m('al'),os:m('os'),cu:m('cu'),dp:m('dp'),ck:m('ck'),af:m('af'),mm:m('mm'),ca:m('ca')};
  })();
  const dot=(v,cls)=>`<span class="dot ${cls==='cg'?'g':cls==='cy'?'y':cls==='cr'?'r':''}" style="${cls==='mut'?'background:#475569':''}"></span>`;
  const item=(lb,v,cls)=>`<div class="hero-delta"><span>${lb}</span><b class="${cls}">${pct1(v)} ${dot(v,cls)}</b></div>`;
  const _temEmpH=!cod||byCod(DATA.stressE,cod).filter(r=>r.contratada).length>0;
  el.innerHTML=
    item('Stress Veíc.',stats.sv,clsPctMeta(stats.sv))+
    (_temEmpH?item('Stress Emp.',stats.se,clsPctMeta(stats.se)):'')+
    item('CIFV',stats.cf,clsPctMeta(stats.cf))+
    item('Preventivas',stats.pv,clsPctMeta(stats.pv))+
    item('Alinhamento',stats.al,stats.al==null?'mut':stats.al>=80?'cg':'cr')+
    item('OS no prazo',stats.os,stats.os==null?'mut':stats.os>=90?'cg':stats.os>=70?'cy':'cr')+
    item('Saída OS Crítica',stats.ck,stats.ck==null?'mut':stats.ck>=100?'cg':'cr')+
    item('Disponib.',stats.dp,dispCls(stats.dp))+
    item('Aferições',stats.af,clsPctMeta(stats.af,95,85))+
    item('Milimetragem',stats.mm,clsPctMeta(stats.mm,90,75))+
    item('Calibragem',stats.ca,clsPctMeta(stats.ca,90,75))+
    `<div class="hero-delta"><span>Custos Δ Orç</span><b class="${stats.cu==null?'mut':stats.cu<=0?'cg':stats.cu<=5?'cy':'cr'}">${stats.cu==null?'—':(stats.cu>0?'+':'')+pct1(stats.cu)}</b></div>`;
  return stats;
}

// ═══════════════ FILTRO MULTI-SELECT (idêntico ao visão-financeira) ═══════════════
// wrap._sel = Set; VAZIO = "Todas". _farolRepaint() é definido pela página.
let _farolRepaint=()=>{};
function syncBadge(wrap){const cnt=wrap.querySelector('.ms-cnt'),n=wrap._sel?wrap._sel.size:0;if(cnt){cnt.textContent=n;cnt.style.display=n?'inline-block':'none';}}
function toggleMs(id){
  document.querySelectorAll('.ms-panel.open').forEach(p=>{if(p.closest('.ms-wrap').id!==id)p.classList.remove('open');});
  const panel=document.querySelector(`#${id} .ms-panel`);panel.classList.toggle('open');
  if(panel.classList.contains('open')){const inp=panel.querySelector('input[type=text]');if(inp)setTimeout(()=>inp.focus(),50);}
}
function getMsValues(id){const wrap=document.getElementById(id);return wrap&&wrap._sel?[...wrap._sel]:[];}
function _buildMs(wrap,renderFn,getAll){
  if(!(wrap._sel instanceof Set))wrap._sel=new Set();
  const sel=wrap._sel,list=wrap.querySelector('.ms-list'),srch=wrap.querySelector('.ms-search input');
  const render=q=>{renderFn(list,sel,q!==undefined?q:(srch.value||''));syncBadge(wrap);};
  wrap._render=render;
  if(!wrap._wired){
    wrap._wired=true;
    list.addEventListener('change',e=>{
      const box=e.target;
      if(box.classList.contains('ms-all')){sel.clear();}
      else if(sel.size===0){if(!box.checked){const all=getAll?getAll():[];all.forEach(v=>{if(v!==box.dataset.v)sel.add(v);});}}
      else{if(box.checked)sel.add(box.dataset.v);else sel.delete(box.dataset.v);if(getAll){const all=getAll();if(all.length>0&&all.every(v=>sel.has(v)))sel.clear();}}
      render(srch.value);_farolRepaint(wrap.id);
    });
    list.addEventListener('click',e=>{const only=e.target.closest('.ms-only');if(!only)return;e.preventDefault();e.stopPropagation();sel.clear();sel.add(only.dataset.v);render(srch.value);_farolRepaint(wrap.id);});
    srch.addEventListener('input',()=>render(srch.value));
    srch.addEventListener('click',e=>e.stopPropagation());
  }
  render();
}
function buildMsFilter(id,items){
  const wrap=document.getElementById(id);if(!wrap)return;wrap._items=items;
  _buildMs(wrap,(list,sel,q)=>{
    const it=wrap._items||[],f=q.toLowerCase(),shown=it.filter(v=>v.toLowerCase().includes(f)),allChk=sel.size===0;
    list.innerHTML=(!q?`<label class="ms-opt all-opt"><input type="checkbox" class="ms-all" ${allChk?'checked':''}> Todas</label>`:'')+
      shown.map(v=>`<label class="ms-opt"><input type="checkbox" data-v="${escF(v)}" ${allChk||sel.has(v)?'checked':''}> ${escF(v)}<span class="ms-only" data-v="${escF(v)}">só</span></label>`).join('');
  },()=>wrap._items||[]);
}
document.addEventListener('click',e=>{if(!e.target.closest('.ms-wrap'))document.querySelectorAll('.ms-panel.open').forEach(p=>p.classList.remove('open'));});
