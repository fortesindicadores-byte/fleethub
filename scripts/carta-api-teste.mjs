import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
// Carta de Custos · API (Renan, 17/12/2026: "Agora vamos para a API Requisições"). Os lançamentos
// vêm de req_api_item (robô da API do Benner); a unidade só troca o grupo e rateia entre placas
// (req_api_ajuste). Banco dublado. CHART_JS e DATALABELS obrigatórios; SHOT_DIR salva prints.
const CHART_JS=process.env.CHART_JS, DL=process.env.DATALABELS, SHOT=process.env.SHOT_DIR, ROOT=process.cwd();
if(!CHART_JS||!DL){ console.error('defina CHART_JS e DATALABELS'); process.exit(2); }
const srv=http.createServer((q,r)=>{let f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';
  if(!fs.existsSync(f)){r.writeHead(404);return r.end();} r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.svg')?'image/svg+xml':'text/html'});r.end(fs.readFileSync(f));}).listen(0);
const port=srv.address().port;
const I=(h,o)=>Object.assign({handle_req:h,unidade:'MCC T1',handle_filial:23,projeto:'EMPURRADA',vigencia:'2026-10',conta:'Manutenção de Veículos e Equip.',
  rc:String(9000+h),data_rc:'2026-09-20',status_rc:'Atendida',status_item:'Encerrada',placa:'ABC1D23',conjunto:'MOTOR',produto:'JUNTA',familia:'PEÇAS',
  valor_req:90,oc:String(4500+h),data_oc:'2026-09-25',status_oc:'Encerrada',fornecedor:'Oficina Teste',valor_oc:100,nf:String(700+h),data_nf:'2026-10-03',grupo_sug:'Motor'},o);
const ITENS=[
  I(1,{valor_oc:1000}),
  I(2,{valor_oc:250,conta:'Recapagens e Outros Serviços',grupo_sug:'Recapagens',produto:'RECAPAGEM'}),
  I(3,{valor_oc:null,valor_req:400,oc:null,status_oc:null,nf:null,data_nf:null,vigencia:'2026-10',data_rc:'2026-10-05'}),   // sem OC nem NF
  I(4,{valor_oc:600,grupo_sug:'Diversos'})
];
const init=`(()=>{const T={req_api_item:${JSON.stringify(ITENS)},req_api_ajuste:[]}; window.__up=[]; window.__del=[];
 const q=(t)=>{const o={_t:t,select(){return o},in(){return o},eq(){return o},order(){return o},range(){return o},gte(){return o},lt(){return o},lte(){return o},neq(){return o},limit(){return o},
   upsert(p){window.__up.push([t,p]);if(t==='req_api_ajuste'){T.req_api_ajuste=T.req_api_ajuste.filter(a=>a.handle_req!==p.handle_req);T.req_api_ajuste.push(Object.assign({updated_nome:'TESTE',updated_at:new Date().toISOString()},p));}return Promise.resolve({error:null})},
   delete(){return {eq(c,v){window.__del.push([t,v]);T.req_api_ajuste=T.req_api_ajuste.filter(a=>a.handle_req!==v);return Promise.resolve({error:null})}}},
   maybeSingle(){return Promise.resolve({data:t==='fca_profiles'?{is_admin:true,unidade:''}:null,error:null})},single(){return o.maybeSingle()},
   then(res,rej){ if(window.__semTabela&&t==='req_api_item') return Promise.resolve({data:null,error:{message:'PGRST205 relation req_api_item does not exist'}}).then(res,rej);
     return Promise.resolve({data:T[t]||[],error:null,count:0}).then(res,rej)}};return o;};
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:'u',email:'x@y.z',user_metadata:{nome:'Teste'}}}}}),onAuthStateChange(){}},from:q})};
 window.confirm=()=>true; window.alert=m=>{(window.__al=window.__al||[]).push(m)};
})();`;
let ok=0,fail=0;const t=(c,m)=>{c?ok++:fail++;console.log((c?'ok  ':'FALHA ')+m);};
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
async function abre(w,h,tema,semTabela){
  const pg=await b.newPage({viewport:{width:w,height:h}});
  pg.on('pageerror',e=>{console.log('pageerror',e.message);fail++;});
  await pg.route(/supabase-js/,r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await pg.route(/chart\.umd/,r=>r.fulfill({path:CHART_JS}));
  await pg.route(/datalabels/,r=>r.fulfill({path:DL}));
  await pg.route(/fonts\.g|html2canvas|jspdf|xlsx|docs\.google/,r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await pg.addInitScript(`try{localStorage.setItem('bi_theme',${JSON.stringify(tema)})}catch(e){};window.__semTabela=${!!semTabela};`+init);
  await pg.goto(`http://localhost:${port}/carta-api/`);
  await pg.waitForFunction(()=>window.$&&$('titSub')&&!/Carregando/.test($('titSub').textContent),null,{timeout:12000}).catch(()=>{});
  await pg.evaluate(()=>{ if(!curVigs().includes('2026-10')){ selVig.clear(); selVig.add('2026-10'); if($('ms-vig')._render)$('ms-vig')._render(''); loadRows(); } });
  await pg.waitForTimeout(700);
  return pg;
}
const linhas=pg=>pg.evaluate(()=>{setVw('lanc');return [...document.querySelectorAll('#tbl-lanc tbody tr')].map(tr=>tr.textContent).filter(x=>/JUNTA|RECAP/.test(x));});
{
  const pg=await abre(1600,900,'escuro');
  const sub=await pg.evaluate(()=>$('titSub').textContent);
  t(/API do Benner/.test(sub),'subtítulo diz API do Benner → '+sub);
  t(await pg.evaluate(()=>!document.getElementById('add-lanc-btn')||$('add-lanc-btn').offsetParent===null),'sem "+ lançar custo"');
  let L=await linhas(pg); t(L.length===4,'4 itens da API na tabela → '+L.length);
  const r1=await pg.evaluate(()=>ROWS.find(r=>r.id==='1')); t(r1&&r1.valor===1000&&r1.nf==='701'&&r1.oc==='4501'&&r1.fornecedor==='OFICINA TESTE','valor da OC, NF e fornecedor → '+JSON.stringify(r1&&{v:r1.valor,nf:r1.nf}));
  const r3=await pg.evaluate(()=>ROWS.find(r=>r.id==='3')); t(r3&&r3.valor===400&&!r3.nf,'sem OC: valor da RC, sem NF → '+(r3&&r3.valor));
  const real=await pg.evaluate(()=>curRows().filter(r=>CC.counts?CC.counts(r):!!r.nf).reduce((s,r)=>s+r.valor,0));
  t(Math.abs(real-1850)<0.01,'Real = só com NF (1000+250+600) → '+real);
  const r2=await pg.evaluate(()=>ROWS.find(r=>r.id==='2')); t(r2&&r2.pacote==='Pneus','recapagem cai no pacote Pneus → '+(r2&&r2.pacote));
  // ajuste: troca o grupo e rateia 300 para outra placa
  await pg.evaluate(()=>abrirAjuste('4'));
  t(await pg.evaluate(()=>$('mbgA').classList.contains('open')),'clicar na linha abre a caixa de ajuste');
  const ops=await pg.evaluate(()=>[...$('aj-grupo').options].map(o=>o.value)); t(ops.includes('Diversos')&&ops.includes('Freios'),'grupos da conta na lista → '+ops.length);
  await pg.evaluate(()=>{ $('aj-grupo').value='Freios'; ajLinha('XYZ9A88',300); });
  const resto=await pg.evaluate(()=>document.querySelector('#aj-rat .resto').textContent); t(/300,00/.test(resto),'resto da placa original 300 → '+resto);
  await pg.evaluate(()=>ajSalva()); await pg.waitForTimeout(600);
  const up=await pg.evaluate(()=>window.__up.filter(x=>x[0]==='req_api_ajuste').pop());
  t(up&&up[1].handle_req===4&&up[1].grupo==='Freios'&&up[1].rateio.length===1&&up[1].rateio[0].valor===300,'grava grupo e rateio em req_api_ajuste → '+JSON.stringify(up&&up[1]));
  const sp=await pg.evaluate(()=>ROWS.filter(r=>r.id.split('#')[0]==='4').map(r=>[r.equipamento,r.valor,r.grupo]));
  t(sp.length===2&&sp[0][1]===300&&sp[1][0]==='XYZ9A88'&&sp[1][1]===300&&sp.every(x=>x[2]==='Freios'),'linha repartida em duas placas, grupo novo → '+JSON.stringify(sp));
  // rateio maior que o valor é recusado
  await pg.evaluate(()=>{abrirAjuste('1');ajLinha('XYZ9A88',5000);ajSalva();});
  t(await pg.evaluate(()=>(window.__al||[]).some(m=>/passa do valor/.test(m))),'rateio acima do valor recusado');
  await pg.evaluate(()=>fecharAjuste());
  // voltar ao sugerido
  await pg.evaluate(()=>{abrirAjuste('4');return ajVolta();}); await pg.waitForTimeout(600);
  t(await pg.evaluate(()=>window.__del.some(x=>x[1]===4)&&ROWS.filter(r=>r.id.split('#')[0]==='4').length===1&&ROWS.find(r=>r.id==='4').grupo==='Diversos'),'voltar ao sugerido apaga o ajuste');
  // a aprovação é a do Benner (sem botão de aprovar)
  t(await pg.evaluate(()=>!document.querySelector('#tbl-lanc .farol[onclick]')),'farol sem clique (aprovação do Benner)');
  if(SHOT) await pg.screenshot({path:`${SHOT}/carta-api-1600.png`});
  await pg.close();
}
{
  const pg=await abre(1366,768,'escuro',true);
  const sub=await pg.evaluate(()=>$('titSub').textContent);
  t(/req_api_item/.test(sub),'sem a tabela: aviso no subtítulo → '+sub);
  await pg.close();
}
for(const [w,h] of [[1366,768],[1920,1080]]) for(const tema of ['escuro','claro']){
  const pg=await abre(w,h,tema);
  const m=await pg.evaluate(()=>{setVw('lanc');const tw=document.querySelector('#tbl-lanc').closest('.twrap')||document.querySelector('#tbl-lanc').parentNode;return {pg:document.documentElement.scrollWidth<=innerWidth,tb:tw.scrollWidth<=tw.clientWidth+1};});
  t(m.pg&&m.tb,`${w}×${h} ${tema}: sem barra lateral → `+JSON.stringify(m));
  await pg.close();
}
await b.close(); srv.close();
console.log(`${ok} ok · ${fail} falha(s)`); process.exit(fail?1:0);
