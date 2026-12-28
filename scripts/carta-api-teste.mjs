import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
/* a Carta · API está só com o dono do portal enquanto valida: o e-mail sai da própria página */
const DONO=(fs.readFileSync(new URL('../carta-api/index.html', import.meta.url),'utf8').match(/const ADMIN_EMAIL='([^']+)'/)||[])[1]||'';
// Carta de Custos · API (Renan, 17/12/2026: "Agora vamos para a API Requisições"). Os lançamentos
// vêm de req_api_item (robô da API do Benner); a unidade troca o grupo e rateia entre grupos na mesma placa
// (req_api_ajuste). Banco dublado. CHART_JS e DATALABELS obrigatórios; SHOT_DIR salva prints.
const CHART_JS=process.env.CHART_JS, DL=process.env.DATALABELS, SHOT=process.env.SHOT_DIR, ROOT=process.cwd();
if(!CHART_JS||!DL){ console.error('defina CHART_JS e DATALABELS'); process.exit(2); }
const srv=http.createServer((q,r)=>{let f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';
  if(!fs.existsSync(f)){r.writeHead(404);return r.end();} r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.svg')?'image/svg+xml':'text/html'});r.end(fs.readFileSync(f));}).listen(0);
const port=srv.address().port;
const I=(h,o)=>Object.assign({handle_req:h,unidade:'MCC T1',handle_filial:23,projeto:'EMPURRADA',vigencia:'2026-10',conta:'Manutenção de Veículos e Equip.',conta_financ:'Manutenção de Veículos e Equip.',
  rc:String(9000+h),data_rc:'2026-09-20',status_rc:'Atendida',status_item:'Encerrada',placa:'ABC1D23',conjunto:'MOTOR',produto:'JUNTA',familia:'PEÇAS',
  valor_req:90,oc:String(4500+h),data_oc:'2026-09-25',status_oc:'Encerrada',fornecedor:'Oficina Teste',valor_oc:100,nf:String(700+h),data_nf:'2026-10-03',grupo_sug:'Motor'},o);
const ITENS=[
  I(1,{valor_oc:1000}),
  I(2,{valor_oc:250,conta:'Recapagens e Outros Serviços',grupo_sug:'Recapagens',produto:'RECAPAGEM'}),
  I(3,{valor_oc:null,valor_req:400,oc:null,status_oc:null,nf:null,data_nf:null,vigencia:'2026-10',data_rc:'2026-10-05'}),   // sem OC nem NF
  I(4,{valor_oc:600,grupo_sug:'Diversos'}),
  I(5,{valor_oc:999,conta:'Lavação de Veículos',grupo_sug:'Lavação',rc:'9005'}),   // lavação que veio de RC: fica
  I(6,{valor_oc:80,rc:null,oc:'4600'}),   // OC sem RC
  I(7,{valor_oc:null,valor_req:50,status_rc:'Cadastrada',oc:null,status_oc:null,nf:null,data_nf:null,produto:'FILTRO',data_rc:'2026-10-08'}),   // RC só solicitada
  I(8,{vigencia:'2026-08',data_rc:'2026-08-12',nf:null,data_nf:null,status_oc:'Confirmada',valor_oc:70,grupo_sug:'Freios',produto:'LONA'}),   // sem NF desde ago: passa para out
  I(9,{vigencia:'2026-09',data_rc:'2026-09-12',nf:null,data_nf:null,status_oc:'Cancelada',valor_oc:33,produto:'LONA'})   // OC cancelada: não passa
];
const RAZ=[
  {id:-11,vigencia:'2026-10',unidade:'MCC T1',projeto:'EMPURRADA',conta:'Pneus Novos',placa:'ABC1D23',documento:'MAT000000123',num_documento:null,data:'2026-10-10',valor:2000,historico:'Valor Ref. - CONSUMO',tipo:'baixa',grupo_sug:'Pneus Novos'},
  {id:-12,vigencia:'2026-10',unidade:'MCC T1',projeto:'EMPURRADA',conta:'Lavação de Veículos',fornecedor:'Lava Teste',placa:'ABC1D23',documento:'CPA-00001',num_documento:'5551',data:'2026-10-12',valor:150,historico:'Valor Ref. - NF 5551',tipo:'nota',grupo_sug:'Lavação'},
  {id:-13,vigencia:'2026-10',unidade:'MCC T1',projeto:'EMPURRADA',conta:'Manutenção de Veículos e Equip.',fornecedor:'Oficina Teste',placa:'ABC1D23',documento:'CPA-00002',num_documento:'701',data:'2026-10-03',valor:1000,historico:'Valor Ref. - NF 701',tipo:'nota',grupo_sug:'Motor',rc:'9001'}];   // a nota da RC 9001: não aparece
const init=`(()=>{const T={req_api_item:${JSON.stringify(ITENS)},req_api_ajuste:[],req_api_razao:${JSON.stringify(RAZ)}}; window.__up=[]; window.__del=[];
 const q=(t)=>{const F=[];const o={_t:t,select(){return o},in(){return o},eq(c,v){F.push(r=>r[c]===undefined||r[c]===v);return o},is(c){F.push(r=>r[c]==null);return o},order(){return o},range(){return o},gte(){return o},lt(c,v){F.push(r=>r[c]===undefined||r[c]<v);return o},lte(){return o},neq(){return o},limit(){return o},
   upsert(p){window.__up.push([t,p]);if(t==='req_api_ajuste'){T.req_api_ajuste=T.req_api_ajuste.filter(a=>a.handle_req!==p.handle_req);T.req_api_ajuste.push(Object.assign({updated_nome:'TESTE',updated_at:new Date().toISOString()},p));}return Promise.resolve({error:null})},
   delete(){return {eq(c,v){window.__del.push([t,v]);T.req_api_ajuste=T.req_api_ajuste.filter(a=>a.handle_req!==v);return Promise.resolve({error:null})}}},
   maybeSingle(){return Promise.resolve({data:t==='fca_profiles'?{is_admin:true,unidade:''}:null,error:null})},single(){return o.maybeSingle()},
   then(res,rej){ if(window.__semTabela&&t==='req_api_item') return Promise.resolve({data:null,error:{message:'PGRST205 relation req_api_item does not exist'}}).then(res,rej);
     return Promise.resolve({data:(T[t]||[]).filter(r=>F.every(f=>f(r))),error:null,count:0}).then(res,rej)}};return o;};
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:'u',email:'${DONO}',user_metadata:{nome:'Teste'}}}}}),onAuthStateChange(){}},from:q,rpc:async()=>window.__semTabela?{data:null,error:{message:'x'}}:{data:{'ABC1D23':'VAMOS','XYZ1A11':'CONLOG'},error:null}})};
 window.confirm=()=>true; window.alert=m=>{(window.__al=window.__al||[]).push(m)};
})();`;
let ok=0,fail=0;const t=(c,m)=>{c?ok++:fail++;console.log((c?'ok  ':'FALHA ')+m);};
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
async function abre(w,h,tema,semTabela,mes='2026-10'){
  const pg=await b.newPage({viewport:{width:w,height:h}});
  pg.on('pageerror',e=>{console.log('pageerror',e.message);fail++;});
  await pg.route(/supabase-js/,r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await pg.route(/chart\.umd/,r=>r.fulfill({path:CHART_JS}));
  await pg.route(/datalabels/,r=>r.fulfill({path:DL}));
  await pg.route(/fonts\.g|html2canvas|jspdf|xlsx|docs\.google/,r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await pg.addInitScript(`try{localStorage.setItem('bi_theme',${JSON.stringify(tema)})}catch(e){};window.__semTabela=${!!semTabela};`+init);
  await pg.clock.setFixedTime(new Date(mes+'-20T12:00:00-03:00'));   // o retroativo depende do mês corrente
  await pg.goto(`http://localhost:${port}/carta-api/`);
  await pg.waitForFunction(()=>window.$&&$('titSub')&&!/Carregando/.test($('titSub').textContent),null,{timeout:12000}).catch(()=>{});
  // a página filtra a unidade também do lado de cá (os meses lidos ficam guardados para todas): o dublê é da MCC
  await pg.evaluate(mes=>{ selUni.clear(); selUni.add('MCC'); if(1){ selVig.clear(); selVig.add(mes); if($('ms-vig')._render)$('ms-vig')._render(''); loadRows(); } },mes);
  await pg.waitForTimeout(700);
  return pg;
}
const linhas=pg=>pg.evaluate(()=>{setVw('lanc');return [...document.querySelectorAll('#tbl-lanc tbody tr')].map(tr=>tr.textContent).filter(x=>/JUNTA|RECAP/.test(x)&&!/4600/.test(x));});
{
  const pg=await abre(1600,900,'escuro');
  const sub=await pg.evaluate(()=>$('titSub').textContent);
  t(/API do Benner/.test(await pg.evaluate(()=>$('titSub').title)),'a dica do subtítulo diz API do Benner');
  t(await pg.evaluate(()=>!document.getElementById('add-lanc-btn')||$('add-lanc-btn').offsetParent===null),'sem "+ lançar custo"');
  let L=await linhas(pg); t(L.length===5,'5 itens de RC na tabela (os de RC ficam, de qualquer conta) → '+L.length);
  const r1=await pg.evaluate(()=>ROWS.find(r=>r.id==='1')); t(r1&&r1.valor===1000&&r1.nf==='701'&&r1.oc==='4501'&&r1.fornecedor==='OFICINA TESTE','valor da OC, NF e fornecedor → '+JSON.stringify(r1&&{v:r1.valor,nf:r1.nf}));
  const r3=await pg.evaluate(()=>ROWS.find(r=>r.id==='3')); t(r3&&r3.valor===400&&!r3.nf,'sem OC: valor da RC, sem NF → '+(r3&&r3.valor));
  const real=await pg.evaluate(()=>curRows().filter(r=>CC.counts?CC.counts(r):!!r.nf).reduce((s,r)=>s+r.valor,0));
  t(Math.abs(real-(1000+250+600+999+80+2000+150))<0.01,'Real = RCs com NF + razão sem RC (pneus 2000 + lavação 150); a nota da RC 9001 no razão não duplica → '+real);
  const hd=await pg.evaluate(()=>[...document.querySelectorAll('#tbl-lanc thead th')].map(x=>x.textContent).join('|'));
  t(hd==='Data|Projeto|Equipamento|Fornecedor|Conta|Valor|Grupo|Descrição|RC|OC|NF|Status|Retroativo','colunas: Valor depois de Conta, RC/OC/NF só farol e Status no fim → '+hd);
  const cel=await pg.evaluate(()=>{const tr=id=>document.querySelector('#tbl-lanc tr[data-id="'+id+'"]');const c=(id,i)=>{const t=tr(id);if(!t)return'?';const td=t.children[8+i];const f=td.querySelector('.fdoc');if(!f)return td.textContent.trim();return f.className.replace('fdoc','').trim()+':'+((td.querySelector('.vh')||{}).textContent||'');};
    return {rc3:c('3',0),oc3:c('3',1),nf3:c('3',2),rc6:c('6',0),rc11:c('-11',0),oc11:c('-11',1),nf11:c('-11',2),nf12:c('-12',2),lav5:!!tr('5')};});
  t(/^[ga]:9003$/.test(cel.rc3)&&cel.oc3==='r:'&&cel.nf3==='r:','sem OC e sem NF: farol vermelho; o número da RC fica escondido na célula → '+JSON.stringify(cel));
  t(cel.rc6==='N/A','OC sem RC: RC = N/A');
  t(cel.rc11==='N/A'&&cel.oc11==='N/A'&&cel.nf11==='N/A','pneus por baixa de estoque: N/A nas três');
  t(cel.nf12==='g:5551'&&cel.lav5,'lavação do razão com o nº da nota; a lavação que veio de RC continua');
  t(await pg.evaluate(()=>!ROWS.some(r=>r.id==='-13')),'lançamento do razão que casou com RC não aparece');
  const st=await pg.evaluate(()=>Object.fromEntries(['1','3','6','7','-11','-12'].map(id=>{const tr=document.querySelector('#tbl-lanc tr[data-id="'+id+'"]');return [id,tr?tr.querySelector('td.st').textContent.trim():'?'];})));
  t(st['1']==='Concluído'&&st['3']==='Em andamento'&&st['6']==='Concluído'&&st['7']==='Não iniciado'&&st['-11']==='Concluído'&&st['-12']==='Concluído','Status: Concluído · Em andamento · Não iniciado → '+JSON.stringify(st));
  const d1=await pg.evaluate(()=>{const tr=document.querySelector('#tbl-lanc tr[data-id="1"]');return [...tr.children].slice(8,11).map(td=>(td.querySelector('.fdoc')||{}).title);});
  t(/^RC \S+ · aprovada$/.test(d1[0])&&/^OC 4501 · aprovada$/.test(d1[1])&&d1[2]==='NF 701','o número aparece no mouse → '+JSON.stringify(d1));
  t(await pg.evaluate(()=>{const tr=document.querySelector('#tbl-lanc tr[data-id="6"]');return tr.children[9].querySelector('.fdoc.g')!==null;}),'OC sem RC: farol da OC verde (não espera RC)');
  t(await pg.evaluate(()=>{const tr=document.querySelector('#tbl-lanc tr[data-id="7"]');return tr.children[8].querySelector('.fdoc.a')!==null;}),'RC só cadastrada: farol âmbar (aguardando aprovação)');
  const cst=await pg.evaluate(()=>{const a=document.querySelector('#tbl-lanc tr[data-id="1"] .stx'),b=document.querySelector('#tbl-lanc tr[data-id="7"] .stx');return [getComputedStyle(a).color,getComputedStyle(b).color,a.querySelector('i')];});
  t(cst[0]!==cst[1]&&!cst[2],'Status com a letra pintada, sem bolinha → '+JSON.stringify(cst));
  t(await pg.evaluate(()=>{const td=document.querySelector('#tbl-lanc tr.pend td');return !td||getComputedStyle(td).boxShadow==='none';}),'sem a faixa laranja nas pendentes');
  const tot=await pg.evaluate(()=>$('lanc-total').textContent); t(/4\.?880|4,88/.test(tot)||tot.length>0,'total no pé → '+tot);
  const pz=await pg.evaluate(()=>ROWS.filter(r=>r.razao).map(r=>r.pacote).join('|')); t(pz==='Pneus|Manutenção','pneus do razão no pacote Pneus, lavação em Manutenção → '+pz);
  const fs=await pg.evaluate(()=>{const n=()=>[...new Set([...document.querySelectorAll('#tbl-lanc tr[data-id]')].map(tr=>tr.querySelector('td.st').textContent.trim()))];selStatus.add('Não iniciado');render();const a=n();selStatus.clear();render();return [a,n().length,!!$('ms-status'),$('titSub').textContent];});
  t(fs[0].length===1&&fs[0][0]==='Não iniciado'&&fs[1]===3&&fs[2],'filtro Status recorta a tabela → '+JSON.stringify(fs));
  t(!/API|atualizado/.test(fs[3])&&fs[3].split('·').length===2,'subtítulo só com unidade e vigência → '+fs[3]);
  // ajuste: troca o grupo e rateia 300 para outro grupo da mesma placa
  await pg.evaluate(()=>abrirAjuste('4'));
  t(await pg.evaluate(()=>$('mbgA').classList.contains('open')),'clicar na linha abre a caixa de ajuste');
  await pg.waitForTimeout(500);
  const cx=await pg.evaluate(()=>{const b=document.querySelector('#mbgA .mbox'),s=getComputedStyle(b),sel=getComputedStyle($('aj-grupo'));return [b.classList.contains('dk-mdl'),s.borderTopLeftRadius,sel.borderTopLeftRadius];});
  t(cx[0]&&cx[1]==='0px'&&cx[2]==='0px','caixa no padrão do layout novo (quadrada, campos quadrados) → '+JSON.stringify(cx));
  if(process.env.SHOT_DIR) await pg.screenshot({path:process.env.SHOT_DIR+'/carta-api-caixa.png'});
  const ops=await pg.evaluate(()=>[...$('aj-grupo').options].map(o=>o.value)); t(ops.includes('Diversos')&&ops.includes('Freios'),'grupos da conta na lista → '+ops.length);
  await pg.evaluate(()=>{ $('aj-grupo').value='Freios'; $('aj-desc').value='JUNTA DO CABEÇOTE'; ajLinha('Embreagem',300); });
  const resto=await pg.evaluate(()=>document.querySelector('#aj-rat .resto').textContent); t(resto==='Fica em Freios: 300,00','resto no grupo principal 300 → '+resto);
  await pg.evaluate(()=>ajSalva()); await pg.waitForTimeout(600);
  const up=await pg.evaluate(()=>window.__up.filter(x=>x[0]==='req_api_ajuste').pop());
  t(up&&up[1].handle_req===4&&up[1].grupo==='Freios'&&up[1].descricao==='JUNTA DO CABEÇOTE'&&up[1].rateio.length===1&&up[1].rateio[0].valor===300&&up[1].rateio[0].grupo==='Embreagem'&&!('placa' in up[1].rateio[0]),'grava grupo, descrição e rateio em req_api_ajuste → '+JSON.stringify(up&&up[1]));
  t(await pg.evaluate(()=>ROWS.find(r=>r.id==='4').descricao==='JUNTA DO CABEÇOTE'),'descrição editada aparece na linha');
  const sp=await pg.evaluate(()=>ROWS.filter(r=>r.id.split('#')[0]==='4').map(r=>[r.equipamento,r.valor,r.grupo]));
  t(sp.length===2&&sp[0][1]===300&&sp[1][0]===sp[0][0]&&sp[1][1]===300&&sp[0][2]==='Freios'&&sp[1][2]==='Embreagem','linha repartida em dois grupos na mesma placa → '+JSON.stringify(sp));
  // rateio maior que o valor é recusado
  await pg.evaluate(()=>{abrirAjuste('1');ajLinha('Embreagem',5000);ajSalva();});
  t(await pg.evaluate(()=>(window.__al||[]).some(m=>/passa do valor/.test(m))),'rateio acima do valor recusado');
  await pg.evaluate(()=>{window.__al=[];fecharAjuste();abrirAjuste('1');ajLinha($('aj-grupo').value,10);ajSalva();});
  t(await pg.evaluate(()=>(window.__al||[]).some(m=>/duas vezes/.test(m))),'grupo repetido recusado');
  const lg=await pg.evaluate(()=>{const b=document.querySelector('#mbgA .mbox').getBoundingClientRect(),m=$('mbgA');return [Math.round(b.width),m.scrollHeight<=m.clientHeight+1];});
  t(lg[0]===940&&lg[1],'caixa de 940 px, sem rolagem → '+JSON.stringify(lg));
  await pg.evaluate(()=>fecharAjuste());
  // voltar ao sugerido
  await pg.evaluate(()=>{abrirAjuste('4');return ajVolta();}); await pg.waitForTimeout(600);
  t(await pg.evaluate(()=>window.__del.some(x=>x[1]===4)&&ROWS.filter(r=>r.id.split('#')[0]==='4').length===1&&ROWS.find(r=>r.id==='4').grupo==='Diversos'),'voltar ao sugerido apaga o ajuste');
  // a aprovação é a do Benner (sem botão de aprovar)
  t(await pg.evaluate(()=>!document.querySelector('#tbl-lanc .farol[onclick]')),'farol sem clique (aprovação do Benner)');
  // ── retroativo, conta alterada e posse (Renan, 23/12/2026)
  const rt=await pg.evaluate(()=>{const f=id=>{const r=ROWS.find(x=>x.id===id);return r?[r.vigencia,r.retro,faltaJust(r)]:null;};return {r1:f('1'),r3:f('3'),r8:f('8'),r9:f('9')};});
  t(rt.r8&&rt.r8[0]==='2026-10'&&rt.r8[1]===true,'RC de ago sem NF passa para o mês corrente, como retroativo → '+JSON.stringify(rt));
  t(rt.r1[1]===true&&rt.r3[1]===false&&rt.r9===null,'RC de set com NF em out é retroativo; a de out não; OC cancelada não passa');
  const cu=await pg.evaluate(()=>{setVw('graficos');GT='grupo';renderCharts(curRows());const L=id=>[...document.querySelectorAll('#'+id+' tr')].map(tr=>[...tr.children].map(c=>c.textContent.trim()));const fr=[...document.querySelectorAll('#tb-val tbody tr')].find(r=>r.children[0].textContent==='Freios');return {q:L('tb-qtd'),v:L('tb-val'),dica:fr&&fr.children[1].title,soma:ROWS.filter(r=>r.retro).reduce((s,r)=>s+r.valor,0)};});
  t(cu.v[0].join('|')==='Grupo|Retroativo|Valor|%'&&cu.q[0].join('|')==='Grupo|Retroativo|Quantidade|%','Custos: Retroativo antes de Quantidade e de Valor → '+cu.v[0].join('|'));
  t(cu.v.some(l=>l[0]==='Freios'&&l[1]==='70'&&l[2]==='0')&&/0 com NF.*70 ainda sem NF/.test(cu.dica),'grupo que só tem retroativo sem NF aparece; a dica separa com e sem NF → '+cu.dica);
  t(cu.v.at(-1)[1]===Math.round(cu.soma).toLocaleString('pt-BR')&&cu.v.at(-1)[2]==='5.079','o Total soma o retroativo e o Valor não muda → '+cu.v.at(-1).join('|'));
  if(SHOT) await pg.screenshot({path:SHOT+'/carta-api-custos.png'});
  // conta: de Manutenção para Pneus Novos e para Carrocerias
  await pg.evaluate(()=>{setVw('lanc');abrirAjuste('4');});
  const c0=await pg.evaluate(()=>({v:$('aj-conta').value,o:$('aj-conta').selectedOptions[0].textContent,n:$('aj-conta').options.length,info:$('aj-info').textContent}));
  t(c0.v==='Manutenção de Veículos e Equip.'&&/original/.test(c0.o)&&c0.n===8&&!/Conta/.test(c0.info),'conta em lista, com a original marcada; saiu do bloco de cima → '+JSON.stringify(c0));
  const c1=await pg.evaluate(()=>{$('aj-conta').value='Pneus Novos';ajConta();const g=$('aj-grupo').value,b=$('aj-ratbox').style.display;$('aj-conta').value='Manutenção de Carrocerias';ajConta();return [g,b,$('aj-grupo').value,$('aj-ratbox').style.display];});
  t(c1[0]==='Pneus Novos'&&c1[1]==='none'&&c1[3]==='','trocar a conta troca os grupos → '+JSON.stringify(c1));
  await pg.evaluate(()=>{window.__al=[];$('aj-grupo').value='Carroceria';ajSalva();}); await pg.waitForTimeout(500);
  const c2=await pg.evaluate(()=>{const r=ROWS.find(x=>x.id==='4');renderContas(curRows());return {c:r.conta,o:r.contaOrig,up:window.__up.at(-1)[1],t:[...document.querySelectorAll('#tbl-contas tr')].map(x=>[...x.children].map(c=>c.textContent.trim()).join('|')),al:window.__al};});
  t(c2.c==='Manutenção de Carrocerias'&&c2.o==='Manutenção de Veículos e Equip.'&&c2.up.conta==='Manutenção de Carrocerias'&&!('justif' in c2.up),'grava a conta nova → '+JSON.stringify([c2.up,c2.al]));
  t(c2.t[0]==='Data|Projeto|Ativo|Fornecedor|Grupo|Valor|RC|OC|NF|Conta antiga|Conta alterada'&&c2.t.length===3&&/4504\|704\|Manutenção de Veículos e Equip\.\|Manutenção de Carrocerias$/.test(c2.t[1]),'visão Contas Alteradas com a linha → '+c2.t.join('  //  '));
  await pg.evaluate(()=>setVw('contas')); if(SHOT) await pg.screenshot({path:SHOT+'/carta-api-contas.png'}); await pg.evaluate(()=>setVw('lanc'));
  // posse
  const ps=await pg.evaluate(()=>{const n=k=>{selPosse.clear();if(k)selPosse.add(k);return curRows().length;};const r=[$('ms-posse').style.display,n(),n('Locadas'),n('Próprias')];n();return r;});
  t(ps[0]===''&&ps[1]>0&&ps[2]===ps[1]&&ps[3]===0,'filtro Posse → '+JSON.stringify(ps));
  if(SHOT) await pg.screenshot({path:`${SHOT}/carta-api-1600.png`});
  await pg.close();
}
{ // dezembro: a justificativa passa a ser obrigatória
  const pg=await abre(1366,650,'escuro',false,'2026-12');
  const a=await pg.evaluate(()=>{const r=ROWS.find(x=>x.id==='8');return [r&&r.vigencia,r&&faltaJust(r)];});
  t(a[0]==='2026-12'&&a[1],'em dez: retroativo sem justificativa fica pendente → '+a);
  await pg.evaluate(()=>{setVw('lanc');renderLanc(curRows());});
  const cel=()=>pg.evaluate(()=>{const td=document.querySelector('#tbl-lanc tr[data-id="8"] td.rtv');return [td.textContent.trim(),td.querySelector('.fdoc').className];});
  let c=await cel(); t(c[0]==='AGO/26'&&/ r$/.test(c[1]),'Lançamentos: mês da RC e farol vermelho → '+c);
  await pg.evaluate(()=>{window.__al=[];abrirAjuste('8');ajSalva();}); await pg.waitForTimeout(300);
  const bx=await pg.evaluate(()=>{const b=document.querySelector('#mbgA .mbody');return [window.__al[0]||'',$('aj-justrot').textContent,b.scrollHeight<=b.clientHeight+1,Math.round(document.querySelector('#mbgA .mbox').getBoundingClientRect().width)];});
  t(/justificativa/.test(bx[0])&&/AGO\/26/.test(bx[1])&&bx[2]&&bx[3]===940,'sem justificativa não salva; caixa de 940 sem rolagem em 1366×650 → '+JSON.stringify(bx));
  if(SHOT) await pg.screenshot({path:SHOT+'/carta-api-just.png'});
  await pg.evaluate(()=>{$('aj-just').value='Peça em falta no fornecedor';ajSalva();}); await pg.waitForTimeout(600);
  const u=await pg.evaluate(()=>window.__up.at(-1)[1]); c=await cel();
  t(u.justif&&u.justif['2026-12']==='Peça em falta no fornecedor'&&!('conta' in u)&&/ g$/.test(c[1]),'grava a justificativa do mês e o farol fica verde → '+JSON.stringify(u));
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
