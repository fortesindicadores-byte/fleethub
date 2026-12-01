/* Layout novo ("deck"): nenhum número fora de card (Renan, 01/12/2026: "sem cards fora. deve estar em card com os deltas,
   de forma objetiva"). Troca o número grande solto (.fin-hero) e a fileira de cards (.kpis) de uma visão por UMA fileira de
   cards no desenho da Visão Financeira: título, valor, uma linha pequena e os ▲ embaixo.
   Os cards só ESPELHAM o que o render do painel já escreve nos ids (MutationObserver): nada é recalculado, e os ids e o
   layout antigo (?estilo=classico) continuam como eram.

   DeckCards.monta('vw-resumo', [
     {t:'Km realizado', v:'hero-val', s:['Rem.','hero-rem'], d:['d-rem-abs','d-rem-pct']},
     {t:'Impacto', v:'d-imp', s:['YTD','d-ytd-imp'], dpre:'YTD', d:['d-ytd-abs','d-ytd-pct']},
     {kpi:'hero-kmfrota'},          // reaproveita o .kpi que contém esse id (vai para a fileira, com o mesmo desenho)
   ]);
   s: [rótulo, id] ou texto fixo · d: ids que viram ▲/▼ coloridos pela classe/cor da origem · nota: id cujo texto entra no
   lugar da linha d quando casar com nota_re (avisos como "sem resposta do banco"). */
(function(){
  const $=id=>document.getElementById(id);
  function liga(src,dst,cor,obs){
    if(!src){ dst.textContent='—'; return; }
    const f=()=>{
      const tx=(src.textContent||'').trim();
      dst.textContent=cor?tx.replace(/^\+\s*/,'▲ ').replace(/^[-−]\s*/,'▼ '):tx;
      if(cor){ const sc=src.style.color||'', cl=src.className||'';
        dst.className=(/vermelho/.test(sc)||/\bcr\b/.test(cl))?'cr':(/verde/.test(sc)||/\bcg\b/.test(cl))?'cg':''; }
    };
    const o=new MutationObserver(f); o.observe(src,{childList:true,characterData:true,subtree:true,attributes:true}); obs.push(o); f();
  }
  function card(c,obs){
    const el=document.createElement('div'); el.className='c';
    const t=document.createElement('div'); t.className='t'; t.textContent=c.t; el.appendChild(t);
    const v=document.createElement('div'); v.className='v'; const vs=document.createElement('span'); v.appendChild(vs); liga($(c.v),vs,false,obs); el.appendChild(v);
    if(c.s){ const sd=document.createElement('div'); sd.className='s';
      if(typeof c.s==='string') sd.textContent=c.s;
      else { sd.append(c.s[0]+' '); const b=document.createElement('b'); sd.appendChild(b); liga($(c.s[1]),b,false,obs); }
      el.appendChild(sd); }
    const d=document.createElement('div'); d.className='d';
    if(c.dpre){ const p=document.createElement('i'); p.textContent=c.dpre+' '; d.appendChild(p); }
    (c.d||[]).forEach((id,k)=>{ if(k) d.append(' · '); const sp=document.createElement('span'); d.appendChild(sp); liga($(id),sp,true,obs); });
    if(c.dtxt){ const sp=document.createElement('span'); sp.className='dt'; d.appendChild(sp); liga($(c.dtxt[0]),sp,false,obs);
      if(c.dtxt[1]) d.append(' '+c.dtxt[1]); }
    el.appendChild(d);
    if(c.nota){ const n=$(c.nota), re=c.nota_re||/^(sem resposta|fora)/i;
      if(n){ const nd=document.createElement('div'); nd.className='d nota';
        const f=()=>{ const tx=(n.textContent||'').trim(), ok=re.test(tx); nd.textContent=ok?tx:''; nd.style.display=ok?'':'none'; d.style.display=ok?'none':''; nd.title=n.title||''; nd.classList.toggle('cr',/\bcr\b/.test(n.className)); };
        const o=new MutationObserver(f); o.observe(n,{childList:true,characterData:true,subtree:true,attributes:true}); obs.push(o); f();
        el.appendChild(nd); } }
    return el;
  }
  function monta(secId,cards){
    if(!document.documentElement.classList.contains('deck')) return null;
    const sec=$(secId); if(!sec) return null;
    const obs=[], g=document.createElement('div'); g.className='dkc'; g.style.gridTemplateColumns='repeat('+cards.length+',minmax(0,1fr))';
    cards.forEach(c=>{
      if(c.kpi){ const k=$(c.kpi); const box=k&&k.closest('.kpi'); if(box){ box.classList.add('c'); g.appendChild(box); } }
      else g.appendChild(card(c,obs));
    });
    const hero=sec.querySelector(':scope > .fin-hero'), kp=sec.querySelector(':scope > .kpis');
    (hero||kp||sec.firstElementChild).before(g);
    if(hero) hero.classList.add('dk-fora');
    if(kp) kp.classList.add('dk-fora');
    return g;
  }
  window.DeckCards={monta};
})();
