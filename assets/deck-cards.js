/* Layout novo ("deck"): nenhum número fora de card (Renan, 01/12/2026: "sem cards fora. deve estar em card com os deltas,
   de forma objetiva"). Troca o número grande solto (.fin-hero) e a fileira de cards (.kpis) de uma visão por UMA fileira de
   cards no desenho da Visão Financeira: título, valor, uma linha pequena e os Δ embaixo.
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
  /* Automático, para os painéis que não têm uma lista feita à mão: cada bloco do número grande (.hlbl + .hval + .hdel)
     vira um card (título · valor · os itens do .hdel embaixo, rótulo à esquerda e valor à direita), e a fileira .kpis
     logo depois entra na MESMA fileira. Toggles e outras peças do .fin-hero vão para uma barra à direita, acima dos cards.
     Cards sem tabela (.card que não é de tabela nem de gráfico: calendário, listas, textos) ganham o fundo de card. */
  function cardHero(bl0,semLista,hero,idx){
    const el=document.createElement('div'); el.className='c ch';
    const pinta=()=>{
      const bl=hero?(blocosDe(hero)[idx]||bl0):bl0;   /* o painel pode reescrever o número grande inteiro (innerHTML) */
      const lb=bl.querySelector('.hlbl'), vl=bl.querySelector('.hval'), dl=bl.querySelector('.hdel,.hgrid');
      let h='<div class="t">'+(lb?lb.innerHTML:'')+'</div>';
      h+='<div class="v'+(vl&&/\b(cr|cg|cy|ca)\b/.test(vl.className)?' '+vl.className.match(/\b(cr|cg|cy|ca)\b/)[1]:'')+'"'+(vl&&vl.getAttribute('style')?' style="'+vl.getAttribute('style').replace(/"/g,'&quot;')+'"':'')+' title="'+(vl?vl.textContent.trim().replace(/"/g,'&quot;'):'')+'">'+(vl?vl.innerHTML:'—')+'</div>';
      const sb=!dl&&bl.querySelector('.hero-sub,.hsub'); if(sb) h+='<div class="s">'+sb.innerHTML+'</div>';
      const its=dl?[...dl.children].filter(x=>x.style.display!=='none'&&(x.textContent||'').trim()):[];
      const txt=n=>{ if(n.nodeType!==1) return n.textContent; const c=n.cloneNode(true); c.querySelectorAll('i').forEach(i=>i.remove()); return c.textContent; };   /* o <i> do .hgrid é a explicação do rótulo: vai para a dica */
      if(its.length&&!semLista){
        const linha=(it,tira)=>{
          const b=it.querySelector('b'); let rot=b?[...it.childNodes].filter(n=>n!==b).map(txt).join('').trim():''; const dica=[...it.querySelectorAll('i')].map(i=>i.textContent).join(' ');
          if(tira) rot=rot.replace(/^(Impacto)\s+YTD$/i,'$1');
          return '<div'+(dica?' title="'+dica.replace(/"/g,'&quot;')+'"':'')+'><span>'+(b?rot:it.innerHTML)+'</span>'+(b?b.outerHTML:'')+'</div>'; };
        /* mês e YTD lado a lado, com um filete entre eles (Renan, 03/12/2026: "separe esses dois, deixe um do lado") */
        const ehY=it=>/\bYTD\b/i.test(it.textContent||''), ytd=its.filter(ehY), mes=its.filter(it=>!ehY(it));
        if(ytd.length&&mes.length) h+='<div class="li par"><div class="col">'+mes.map(it=>linha(it)).join('')+'</div><div class="col">'+ytd.map(it=>linha(it,true)).join('')+'</div></div>';
        else h+='<div class="li">'+its.map(it=>linha(it)).join('')+'</div>';
      }
      h=h.replace(/\s(id|data-adv)="[^"]*"/g,'');   /* cópia sem id: senão o getElementById do painel acha a cópia (que vem antes) e não o original */
      if(el._h!==h){ el._h=h; el.innerHTML=h; requestAnimationFrame(()=>cabe(el)); }
    };
    new MutationObserver(pinta).observe(hero||bl0,{childList:true,characterData:true,subtree:true,attributes:true}); pinta();
    return el;
  }
  /* a lista do card não cabe na altura da fileira: a fileira inteira cresce o necessário */
  function cabe(el){
    const g=el.parentElement; if(!g||!g.classList.contains('dkc')) return;
    g.style.removeProperty('--dk-card-h');
    let need=0; g.querySelectorAll(':scope > .c.ch').forEach(c=>{ if(c.scrollHeight>c.clientHeight+1) need=Math.max(need,c.scrollHeight); });
    if(need) g.style.setProperty('--dk-card-h',need+'px');
  }
  window.addEventListener('resize',()=>document.querySelectorAll('.dkc > .c.ch').forEach(cabe));
  const blocosDe=hero=>[...hero.children].filter(x=>x.querySelector(':scope > .hval')||x.classList.contains('hval'));
  function cardItem(it){
    const el=document.createElement('div'); el.className='c ch';
    const pinta=()=>{ const b=it.querySelector('b'); const rot=b?[...it.childNodes].filter(n=>n!==b).map(n=>n.textContent).join('').trim():it.textContent;
      const h='<div class="t">'+rot+'</div><div class="v'+(b&&/\b(cr|cg|cy|ca)\b/.test(b.className)?' '+b.className.match(/\b(cr|cg|cy|ca)\b/)[1]:'')+'"'+(b&&b.getAttribute('style')?' style="'+b.getAttribute('style').replace(/"/g,'&quot;')+'"':'')+(b&&b.title?' title="'+b.title.replace(/"/g,'&quot;')+'"':'')+'>'+(b?b.innerHTML:'—')+'</div>';
      const hh=h.replace(/\s(id|data-adv)="[^"]*"/g,''); if(el._h!==hh){ el._h=hh; el.innerHTML=hh; } el.style.display=it.style.display==='none'?'none':''; };
    new MutationObserver(pinta).observe(it,{childList:true,characterData:true,subtree:true,attributes:true}); pinta();
    return el;
  }
  function auto(raiz){
    if(!document.documentElement.classList.contains('deck')) return;
    (raiz||document).querySelectorAll('.fin-hero').forEach(function um(hero){
      if(hero.dataset.dk) return;
      const blocos=blocosDe(hero);
      /* número grande que o painel só escreve depois de ler os dados: espera ele aparecer */
      if(!blocos.length){ if(!hero._dkEsp){ hero._dkEsp=new MutationObserver(()=>{ if(hero.querySelector('.hval')){ hero._dkEsp.disconnect(); um(hero); } }); hero._dkEsp.observe(hero,{childList:true,subtree:true}); } return; }
      hero.dataset.dk='1';
      const g=document.createElement('div'); g.className='dkc';
      let kp=hero.nextElementSibling; const comKpis=kp&&kp.classList.contains('kpis')&&!kp.dataset.dkFica;
      /* número grande sozinho (sem fileira de cards depois) e com 3+ itens: cada item vira o seu card */
      const itens=(!comKpis&&blocos.length===1)?[...(blocos[0].querySelector('.hdel')||{children:[]}).children].filter(x=>x.querySelector('b')):[];
      const separa=itens.length>=3;
      const larg=0;   /* o card do número grande tem a MESMA largura dos outros, com a lista numa coluna; se a lista não couber, a
         fileira cresce (cabe()). Antes, com mais de 3 itens, ocupava a largura de dois com a lista em duas colunas (Renan, 03/12/2026,
         Mix da Frota, Ativação por Modelo e R$/L: "Isso aqui tá ridículo" · "Mesma coisa") */
      blocos.forEach((bl,i)=>{ const c=cardHero(bl,separa,hero,i); const dl=bl.querySelector('.hdel,.hgrid');
        const n=dl?[...dl.children].filter(x=>(x.textContent||'').trim()).length:0;
        g.appendChild(c); });
      if(separa) itens.forEach(it=>g.appendChild(cardItem(it)));
      const cols=()=>{ g.style.gridTemplateColumns='repeat('+Math.max(g.children.length+larg,4)+',minmax(0,1fr))'; g.classList.toggle('muitos',g.children.length+larg>5); };
      if(comKpis){
        /* a fileira .kpis que o painel escreve DEPOIS (por innerHTML, a cada redesenho) entra na mesma fileira de cards:
           sem isso ela ficava escondida e vazia (Remuneração: "devem ter mais cards") */
        const puxa=()=>{ const novos=[...kp.children].filter(k=>k.classList.contains('kpi')); if(!novos.length) return;
          g.querySelectorAll(':scope > .kpi.dk-kp').forEach(k=>k.remove());
          novos.forEach(k=>{ k.classList.add('c','dk-kp'); g.appendChild(k); }); cols(); };
        puxa(); kp.classList.add('dk-fora');
        new MutationObserver(puxa).observe(kp,{childList:true});
      }
      cols();
      const resto=[...hero.children].filter(x=>!blocos.includes(x));
      hero.before(g);
      requestAnimationFrame(()=>g.querySelectorAll(':scope > .c.ch').forEach(cabe)); if(document.fonts&&document.fonts.ready) document.fonts.ready.then(()=>g.querySelectorAll(':scope > .c.ch').forEach(cabe));
      if(resto.length){ const bar=document.createElement('div'); bar.className='dk-bar'; resto.forEach(x=>bar.appendChild(x)); g.before(bar); }
      hero.classList.add('dk-fora');
    });
    document.documentElement.classList.add('dk-auto');
    /* painel que monta a tela por innerHTML depois de carregar (Conferência de Locação): o número grande novo também vira card */
    if(!raiz&&!auto._obs){ let t=0; auto._obs=new MutationObserver(()=>{ if(t) return; t=setTimeout(()=>{ t=0; if(document.querySelector('.fin-hero:not([data-dk])')) auto(document); },0); });
      auto._obs.observe(document.body,{childList:true,subtree:true}); }
  }

  /* Vivo: para telas que redesenham por innerHTML (Gestão à Vista, farol-core): .mini-hero (aderência), .hero-main
     (custos) e .hero-deltas soltos viram UMA fileira de cards, o número principal à esquerda e cada delta num card;
     com mais de 5 deltas eles ficam em duas linhas de cards baixos, na mesma altura da fileira. Um observador refaz
     a cada redesenho. */
  const SEM_ID=h=>h.replace(/\sid="[^"]*"/g,'');
  const suave=t=>{ t=(t||'').trim(); return (t.length>3&&t===t.toUpperCase()&&/[A-ZÀ-Ú]/.test(t))?t.charAt(0)+t.slice(1).toLowerCase():t; };
  const corDe=el=>{ const m=el&&el.className&&String(el.className).match(/\b(cr|cg|cy|ca|mut)\b/); return m?' '+m[1]:''; };
  function cMain(t,vEl,sHtml){ return '<div class="c ch"><div class="t">'+SEM_ID(t)+'</div><div class="v'+corDe(vEl)+'">'+SEM_ID(vEl?vEl.innerHTML:'—')+'</div>'+(sHtml?'<div class="s">'+SEM_ID(sHtml)+'</div>':'')+'</div>'; }
  function cDelta(d){ const sp=d.querySelector('span'), b=d.querySelector('b'); if(!b&&!sp) return ''; if(!(d.textContent||'').trim()) return '';
    const sm=d.querySelector('small');
    /* o <small> é a linha pequena do card: sai do valor (dentro do <b> ele aparecia duas vezes, ao lado do número e embaixo) */
    let vh=b?b.innerHTML:'—'; if(sm&&b&&b.contains(sm)){ const c=b.cloneNode(true); c.querySelectorAll('small').forEach(x=>x.remove()); vh=c.innerHTML.trim(); }
    return '<div class="c ch dd"><div class="t">'+SEM_ID(sp?sp.innerHTML:'')+'</div><div class="v'+corDe(b)+'">'+SEM_ID(vh)+'</div>'+(sm?'<div class="s">'+SEM_ID(sm.innerHTML)+'</div>':'')+'</div>'; }
  /* TODOS os cards da fileira do mesmo tamanho (REGRAS 7.4; Renan, 21/12/2026: "Tudo fora de padrão"): colunas iguais numa
     linha só; com mais de 8 cards, o número principal ocupa a altura de duas linhas (como a pontuação do Scorecard) e os
     outros ficam ao lado em duas linhas, todos com a mesma largura. Menos de 4 cards: largura de 1/4, à esquerda. */
  function linha(main,deltas){
    const ds=deltas.map(cDelta).filter(Boolean), n=ds.length, tot=n+(main?1:0), dois=!!main&&tot>8, cols=dois?1+Math.ceil(n/2):Math.max(tot,4);
    const g=document.createElement('div'); g.className='dkc dkv'+(dois?' dois':'')+(!dois&&tot>5?' muitos':'');
    g.style.gridTemplateColumns='repeat('+cols+',minmax(0,1fr))';
    g.innerHTML=(main||'')+ds.join('');
    return g;
  }
  /* Fileira: troca os blocos soltos de um container (o .vw-hero do Gestão à Vista, que o farol-core redesenha a cada
     filtro) por UMA fileira de cards: .mini-hero / .hero-main = o número principal, e cada .ch-min e .hero-delta vira um card. */
  function fileira(box){
    if(!box||!document.documentElement.classList.contains('deck')) return;
    document.documentElement.classList.add('dk-auto');
    let main=null; const ds=[];
    [...box.children].forEach(el=>{
      if(el.classList.contains('mini-hero')) main=main||cMain(suave(el.querySelector('.mh-label')?.textContent),el.querySelector('.mh-val'),el.querySelector('.mh-meta')?.innerHTML);
      else if(el.classList.contains('hero')||el.classList.contains('hero-main')){ const m=el.classList.contains('hero-main')?el:el.querySelector('.hero-main');
        if(m){ main=main||cMain(suave(m.querySelector('.hero-label')?.textContent),m.querySelector('.hero-value'),''); m.querySelectorAll('.hero-delta').forEach(d=>ds.push(d)); } }
      else el.querySelectorAll(':scope > .ch-min, :scope > .hero-delta, :scope > div > .hero-delta').forEach(d=>ds.push(d));
    });
    if(!main&&!ds.length) return;
    if(!main&&ds.length){ const d0=ds.shift(); const sp=d0.querySelector('span'), b=d0.querySelector('b'), sm=d0.querySelector('small'); main=cMain(sp?sp.innerHTML:'',b,sm?sm.innerHTML:''); }
    const g=linha(main,ds); box.innerHTML=''; box.appendChild(g);
  }
  /* Farol nos cards (Renan, 03/12/2026: "em qualquer card, farol com cor, não fonte"): o número grande de todo card do
     layout novo fica na cor do texto, e a cor que o painel deu a ele vira uma bolinha ao lado. */
  function farois(){
    if(!document.documentElement.classList.contains('deck')) return;
    document.querySelectorAll('.dkc .c > .v, .dkc .kpi > .kv, .kpis .kpi > .kv, .kpis.k4 .kpi .kv').forEach(el=>{
      el.classList.remove('dk-far');
      const m=getComputedStyle(el).color.match(/\d+(\.\d+)?/g); if(!m) return;
      const [r,g,b]=m.map(Number), sat=Math.max(r,g,b)-Math.min(r,g,b);
      if(sat>70&&!(r>200&&g>90&&g<160&&b<60)){ el.style.setProperty('--far','rgb('+r+','+g+','+b+')'); el.classList.add('dk-far'); }   /* laranja da marca não é farol */
    });
  }
  /* Deltas nos cards no padrão (Renan, 03/12/2026: "▲ e ▼ pintados, número etc"): todo número com sinal e cor dentro de um
     card vira "▲ 0,13" / "▼ 5,0%", só a seta pintada e o número na cor do texto; "k" vira "mil" e o ponto decimal vira vírgula. */
  function numBR(t){
    return t.replace(/(\d+)\.(\d+)\s*k\b/g,(m,a,b)=>{ const n=parseFloat(a+'.'+b); return (n>=100?Math.round(n).toLocaleString('pt-BR'):n.toLocaleString('pt-BR',{maximumFractionDigits:1}))+' mil'; })
            .replace(/(\d+)k\b/g,'$1 mil')
            .replace(/(\d)\.(\d{1,2})(?=\s*(%|mi\b|bi\b|pp\b|$))/g,'$1,$2');
  }
  function setas(){
    document.querySelectorAll('.dkc .c *, .dkc .kpi *, .kpis .kpi *').forEach(el=>{
      if(el.children.length||el.classList.contains('dk-seta')||el.closest('.v.dk-far,.kv.dk-far')&&!el.closest('.kvn')) return;
      const tx=(el.textContent||'').trim(); if(el._dkSeta===tx) return;
      const m=tx.match(/^([▲▼+\-−])\s*(\d[\s\S]*)$/)||(/\b(cr|cg)\b/.test(el.className)&&tx.match(/^()(\d[\d.,]*\s*(%|k|mi|pp|mil)?)$/));
      if(!m) return;
      const c=getComputedStyle(el).color.match(/\d+(\.\d+)?/g); if(!c) return;
      const [r,g,b]=c.map(Number); if(Math.max(r,g,b)-Math.min(r,g,b)<40) return;   /* sem cor = não é delta */
      const ruim=r>g, bom=g>r&&g>b;
      const dir=m[1]==='▼'||m[1]==='-'||m[1]==='−'?'▼':'▲';
      el.innerHTML='<i class="dk-seta" style="color:'+(ruim?'var(--dk-ruim)':bom?'var(--dk-bom)':'rgb('+r+','+g+','+b+')')+'">'+dir+'</i> '+numBR(m[2]);
      el.classList.add('dk-num'); el._dkSeta=el.textContent.trim();
    });
  }
  let _fAg=0, _fObs=null;
  function agendaFarol(){ if(_fAg) return; _fAg=setTimeout(()=>{ _fAg=0; if(_fObs) _fObs.disconnect(); try{ farois(); }catch(e){} try{ setas(); }catch(e){} if(_fObs){ _fObs.takeRecords(); _fObs.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style']}); } },150); }
  function ligaFarol(){
    if(!document.documentElement.classList.contains('deck')||_fObs) return;
    const st=document.createElement('style'); st.textContent='html.deck .dk-far{color:var(--dk-txt)!important;-webkit-text-fill-color:var(--dk-txt);}'+
      'html.deck .dk-num{color:var(--dk-txt)!important;-webkit-text-fill-color:var(--dk-txt);font-style:normal;}html.deck .dk-num .dk-seta{font-style:normal;-webkit-text-fill-color:currentColor;line-height:1;font-size:1em;font-family:Arial,Helvetica,sans-serif;margin-right:.1em;}'+
      'html.deck .dk-far::after{content:"";display:inline-block;width:.3em;height:.3em;min-width:9px;min-height:9px;border-radius:50%;background:var(--far);margin-left:.3em;vertical-align:.18em;}';
    document.head.appendChild(st);
    _fObs=new MutationObserver(agendaFarol); agendaFarol();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',ligaFarol); else ligaFarol();
  /* MoM · YTD · Evol. no pé dos cards ficam SEMPRE lado a lado, numa linha (Renan, 21/12/2026: "Deve ser do lado"): se a
     linha não cabe na largura do card, a letra dela encolhe, a mesma em todos os cards do grupo (seletor). */
  function linhaCabe(sel,min){
    const els=[...document.querySelectorAll(sel)].filter(e=>e.offsetParent); if(!els.length) return;
    els.forEach(e=>{ e.style.fontSize=''; });
    let fs=parseFloat(getComputedStyle(els[0]).fontSize)||10.5; min=min||8.5;
    const sobra=()=>els.some(e=>e.scrollWidth>e.clientWidth+0.5);
    while(sobra()&&fs>min){ fs=Math.round((fs-0.25)*100)/100; els.forEach(e=>{ e.style.fontSize=fs+'px'; }); }
  }
  window.DeckCards={monta,auto,fileira,farois,linhaCabe};
})();
