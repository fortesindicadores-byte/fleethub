import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path'; import http from 'http';
// Painel de Metas da Diretoria: o Resultado Operacional sai SEM o Corporativo (aba-fonte Ebitda por unidade). CHART_JS = chart.umd.js
const CH=process.env.CHART_JS; const root=process.cwd();
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'text/html'});r.end(fs.readFileSync(f));}).listen(0);
const port=srv.address().port;
const D=(y,m)=>`Date(${y},${m},1)`;
const tab=(rows)=>({status:'ok',table:{cols:[],rows:rows.map(r=>({c:r.map(v=>v==null?null:{v})}))}});
const regras=[[1,'Getrans',0.25,'d','1',null,null,null,'r'],[2,'Resultado Operacional',0.2,'d','R$ MM',null,null,null,'r'],[3,'Gente',0.15,'d','QTDE',null,null,null,'r'],[4,'SSMAQ',0.2,'d','QTDE',null,null,null,'r'],[5,'Perdas',0.2,'d','%',null,null,null,'r']];
// jul: 350 total 900 (corp -100 → sem corp 1000), rem 1000 ; ago: 499 total 1100 (corp -50 → 1150), rem 1000 ; set: aba não casa
// out: o banco tem a 350 sem Corporativo (1030 ÷ 1000) e vence a aba; nov: o banco ainda está na 499 e não vence
const ind2=[[D(2026,6),1000,900],[D(2026,7),1000,1100],[D(2026,8),1000,777],[D(2026,9),1000,1200],[D(2026,10),1000,1210]];
const eb=[]; const L=(m,cod,u,rem,real)=>eb.push([D(2026,m),cod,u,'P - X',null,null,null,null,rem,real]);
L(6,350,'PIRAI',600,700);L(6,350,'CUIABA',400,300);L(6,350,'CORPORATIVO AMBEV',0,-100);L(6,499,'PIRAI',600,720);L(6,499,'CORPORATIVO AMBEV',0,-90);
L(7,350,'PIRAI',1000,1000);L(7,350,'CORPORATIVO AMBEV',0,-60);L(7,499,'PIRAI',1000,1150);L(7,499,'Corporativo Ambev',0,-50);
L(8,499,'PIRAI',1000,600);
L(9,499,'PIRAI',1000,1250);L(9,499,'CORPORATIVO AMBEV',0,-50);L(10,499,'PIRAI',1000,1260);L(10,499,'CORPORATIVO AMBEV',0,-50);
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1600,height:900},serviceWorkers:'block'}); const pg=await ctx.newPage();
const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
await pg.addInitScript(()=>{try{sessionStorage.setItem('gem_hub','1');}catch(e){}});
await pg.route('**/*',async rt=>{const u=rt.request().url();
  if(u.startsWith('http://localhost'))return rt.continue();
  if(u.includes('docs.google.com')){const U=new URL(u);const fn=(U.searchParams.get('tqx')||'').match(/responseHandler:([\w$]+)/);const gid=U.searchParams.get('gid'),sh=U.searchParams.get('sheet');
    let t=gid==='0'?tab(regras):gid==='1055877945'?tab(ind2):sh==='Ebitda'?tab(eb):tab([]);
    const body=fn?`${fn[1]}(${JSON.stringify(t)});`:`/*O_o*/\ngoogle.visualization.Query.setResponse(${JSON.stringify(t)});`;
    return rt.fulfill({status:200,contentType:'text/javascript',body});}
  if(u.includes('chart.js')||u.includes('chart.umd'))return rt.fulfill({status:200,contentType:'text/javascript',body:CH?fs.readFileSync(CH):''});
  if(u.includes('dre_api_indicador'))return rt.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify([{ano:2026,mes:10,indicador:'ebitda',cod_dre:'350',realizado:1030,remunerado:1000},{ano:2026,mes:11,indicador:'ebitda',cod_dre:'499',realizado:999,remunerado:1000}])});
  if(u.includes('supabase.co'))return rt.fulfill({status:200,contentType:'application/json',body:'[]'});
  return rt.fulfill({status:200,contentType:u.includes('.css')||u.includes('fonts')?'text/css':'text/javascript',body:''});});
await pg.goto(`http://localhost:${port}/painel-metas-diretor/index.html`);
await pg.waitForFunction(()=>typeof ALL!=='undefined'&&ALL.length>0,{timeout:30000}).catch(()=>{});
const r=await pg.evaluate(()=>({all:ALL.filter(o=>o.no===2).map(o=>({v:o.vig,meta:o.meta,real:o.real,atg:o.atg})),comCorp:COM_CORP,na499:NA_499,banco:DO_BANCO,tip:document.getElementById('status').title,status:document.getElementById('status').textContent,href:location.href}));
console.log(JSON.stringify(r,null,1)); console.log('erros',errs);
let ok=0,f=0; const T=(c,m)=>{c?ok++:f++;console.log((c?'ok   ':'FALHA ')+m);};
const g=v=>r.all.find(x=>x.v.startsWith(v))||{};
T(g('jul').real===1000&&g('jul').meta===1000,'jul: 350 da aba-fonte, Corporativo fora (900 → 1000)');
T(g('ago').real===1000,'ago: a aba-fonte tem a 350 (940 com Corporativo → 1000 sem), vale ela e não a 499 do indicador');
T(g('out').real===1030&&g('out').meta===1000,'out: o banco na 350 vence a aba');
T(g('nov').real===1260&&/nov/.test(r.tip),'nov: banco ainda na 499 não vence; aba 499 sem Corporativo, avisado na dica');
T(g('set').real===777&&r.comCorp.length===1,'set: não casa com a aba-fonte, fica como está e é avisado');
T(/sem o Corporativo/.test(r.tip),'dica do selo diz sem o Corporativo');
T(!errs.length,'sem erro de página');
console.log(ok+' ok · '+f+' falha(s)');
await b.close(); srv.close();
