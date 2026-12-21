import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path';
const RAIZ=process.cwd();
const arqs=fs.readFileSync(0,'utf8').split('\n').map(s=>s.trim()).filter(Boolean);
const b=await chromium.launch({executablePath:process.env.PW_CHROME||'/opt/pw-browsers/chromium'});
const SIZES=(process.env.SIZES||'1525x734,1934x940').split(',').map(s=>s.split('x').map(Number));
for(const f of arqs){ for(const [W,H] of SIZES){
  const pg=await b.newPage({viewport:{width:W,height:H}});
  await pg.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.fulfill({status:404,body:''}));
  await pg.addInitScript(()=>{ try{ sessionStorage.setItem('gem_hub','1'); }catch(e){} });
  try{ await pg.goto('file://'+path.join(RAIZ,f),{waitUntil:'domcontentloaded'}); }catch(e){ console.log(f,'ERRO goto'); await pg.close(); continue; }
  await pg.waitForTimeout(700);
  const r=await pg.evaluate(()=>{ const app=document.querySelector('.app'), sd=document.querySelector('aside.side,.side'); if(!sd) return null;
    for(const el of [app,sd]) if(el&&!el.getBoundingClientRect().width) el.style.display='flex';
    if(typeof window.__latCabe==='function') window.__latCabe();
    const its=[...sd.querySelectorAll('.s-item')].filter(e=>e.getBoundingClientRect().height>0);
    const hs={}, fsz={}; its.forEach(e=>{ const h=Math.round(e.getBoundingClientRect().height); hs[h]=(hs[h]||0)+1; const z=getComputedStyle(e).fontSize; fsz[z]=(fsz[z]||0)+1; });
    const gaps={}; for(let i=1;i<its.length;i++){ if(its[i].parentElement!==its[i-1].parentElement) continue; const g=Math.round(its[i].getBoundingClientRect().top-its[i-1].getBoundingClientRect().top); gaps[g]=(gaps[g]||0)+1; }
    const u=sd.querySelector('.s-user'), ub=u&&u.getBoundingClientRect(), sb=sd.getBoundingClientRect();
    const roladores=[sd,...sd.querySelectorAll('*')].filter(e=>e.scrollHeight>e.clientHeight+1&&/(auto|scroll)/.test(getComputedStyle(e).overflowY)).map(e=>(e.className||e.tagName)+':'+(e.scrollHeight-e.clientHeight));
    const mini=sd.querySelector('.s-mini'); 
    return {n:its.length,hs,gaps,fsz,over:sd.scrollHeight-sd.clientHeight,fora:ub?Math.round(ub.bottom-sb.bottom):null,rol:roladores,cls:sd.className,mini:mini?getComputedStyle(mini).color:null}; });
  console.log(f.replace('/index.html','')+' '+W+'x'+H+' '+JSON.stringify(r));
  await pg.close(); } }
await b.close();
