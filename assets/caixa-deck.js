/* ── Caixas que abrem por cima da tela no layout novo (Renan, 04/12/2026: "Esses menus que aparecem quando abro
   tabelas, em geral, deixe no nosso padrão novo"). Cada painel tem a sua caixa (Gerenciar Acessos, FCA, Carta,
   Planner, Indisponibilidade, Compra de Pneus, aberturas das Árvores…), com classes diferentes. Em vez de mexer em
   cada uma, este script acha o fundo escurecido (elemento fixo do tamanho da tela) quando ele aparece, marca a caixa
   de dentro (.dk-mdl) e aplica o desenho do deck: quadrada, filete de 1 px, sem cantos arredondados por dentro
   (bolinhas e avatares redondos ficam), botões de escolha do mesmo tamanho e o ativo laranja com texto escuro.
   Vale acima de 860 px, nos painéis no deck (html.deck) e no hub. Carregado pelo assets/mobile.js. ── */
(function(){
  if(window.__caixaDeck) return; window.__caixaDeck=1;
  var d=document, H=d.documentElement;
  function liga(){ return innerWidth>860 && (H.classList.contains('deck') || !!d.getElementById('hub-screen')); }
  var css=d.createElement('style'); css.id='caixa-deck-css';
  css.textContent=
    '.dk-mdl{border-radius:0!important;border:1px solid var(--card-brd,rgba(255,255,255,.10))!important;box-shadow:0 18px 48px rgba(0,0,0,.38)!important;}'+
    '.dk-mdl *:not(.dk-red):not(input[type=checkbox]):not(input[type=radio]){border-radius:0!important;}'+
    '.dk-mdl *:not(.dk-red)::before,.dk-mdl *:not(.dk-red)::after{border-radius:0!important;}'+
    '.dk-mdl :is(button,input,select,textarea):focus{outline:none!important;}'+
    '.dk-mdl :is(input,select,textarea):focus{border-color:var(--laranja,#F97316)!important;box-shadow:none!important;}'+
    /* grupo de botões de escolha: colunas iguais, da largura do maior rótulo */
    '.dk-mdl .dk-seg{display:inline-grid!important;grid-auto-flow:column;grid-auto-columns:1fr;gap:0!important;padding:0!important;background:transparent!important;border:0!important;}'+
    '.dk-mdl .dk-seg.dk-seg-q{grid-auto-flow:row;grid-template-columns:repeat(var(--dk-n,4),minmax(0,1fr));display:grid!important;}'+
    '.dk-mdl .dk-seg>button{justify-content:center;text-align:center;margin:0!important;background:var(--dk-card,rgba(255,255,255,.045))!important;'+
      'border:1px solid var(--card-brd,rgba(255,255,255,.10))!important;color:var(--txt2,#B8B4AC)!important;box-shadow:none!important;}'+
    '.dk-mdl .dk-seg>button+button{margin-left:-1px!important;}'+
    '.dk-mdl .dk-seg.dk-seg-q>button{margin:0 -1px -1px 0!important;}'+
    '.dk-mdl .dk-seg>button:hover{color:var(--txt,#F2EFE8)!important;}'+
    '.dk-mdl .dk-on,.dk-mdl .dk-seg>button.dk-on,body.claro .dk-mdl .dk-seg>button.dk-on{background:var(--laranja,#F97316)!important;background-clip:padding-box!important;color:#1C1B19!important;}'+
    'body.claro .dk-mdl .dk-seg>button{background:rgba(28,27,25,.045)!important;}';
  (d.head||H).appendChild(css);

  function rgb(c){ var m=/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c||''); return m?[+m[1],+m[2],+m[3],m[4]==null?1:+m[4]]:null; }
  function laranja(c){ var v=rgb(c); return v&&v[3]>.6&&v[0]>220&&v[1]>60&&v[1]<140&&v[2]<70; }
  function cobreTela(el){
    var cs=getComputedStyle(el); if(cs.position!=='fixed'||cs.display==='none'||cs.visibility==='hidden') return false;
    var r=el.getBoundingClientRect(); return r.width>=innerWidth-4&&r.height>=innerHeight-4;
  }
  function caixaDe(ov){
    var best=null, area=0;
    for(var i=0;i<ov.children.length;i++){ var c=ov.children[i], r=c.getBoundingClientRect();
      if(c.tagName==='STYLE'||c.tagName==='SCRIPT') continue;
      var a=r.width*r.height; if(a>area&&r.width<innerWidth-2){ area=a; best=c; } }
    return area>40000?best:null;   /* caixa de verdade, não um spinner */
  }
  function trata(box){
    /* mede os cantos SEM a classe (com ela, todo raio já é 0) e descarta os avisos que isso gera */
    var tinha=box.classList.contains('dk-mdl'); if(tinha) box.classList.remove('dk-mdl');
    /* o que é redondo de propósito (bolinha, avatar, botão ×) continua redondo */
    box.querySelectorAll('*').forEach(function(el){
      if(el.classList.contains('dk-red')) return;
      var cs=getComputedStyle(el), br=parseFloat(cs.borderTopLeftRadius)||0; if(!br) return;
      var r=el.getBoundingClientRect(), m=Math.min(r.width,r.height);
      if(m>0&&br>=m/2-1&&m<=46) el.classList.add('dk-red');
    });
    box.classList.add('dk-mdl');
    /* grupos de escolha: 2 ou mais botões irmãos, um deles laranja (o ativo) */
    var pais=new Set(); box.querySelectorAll('button').forEach(function(b){ if(b.parentElement) pais.add(b.parentElement); });
    pais.forEach(function(p){
      var bs=[].filter.call(p.children,function(x){ return x.tagName==='BUTTON'; });
      if(bs.length<2||bs.length!==p.children.length) return;
      /* escolha única: um ativo só; lista de marcar (caixinha de seleção dentro do botão) fica como está */
      if(bs.some(function(b){ return b.querySelector('input[type=checkbox],[class*="ck"],[class*="check"]'); })) return;
      var era=bs.map(function(b){ return b.classList.contains('dk-on'); });
      bs.forEach(function(b){ b.classList.remove('dk-on'); });   /* mede o laranja do painel, não o nosso */
      var porClasse=bs.map(function(b){ return /\b(on|active|ativo|sel|selected)\b/.test(b.className); });
      var ativos=porClasse.some(Boolean)?porClasse:bs.map(function(b){ return laranja(getComputedStyle(b).backgroundColor); });
      var n1=ativos.filter(Boolean).length;
      if(n1!==1&&!p.classList.contains('dk-seg')){ bs.forEach(function(b,k){ if(era[k]) b.classList.add('dk-on'); }); return; }
      if(!p.classList.contains('dk-seg')) p.classList.add('dk-seg');
      bs.forEach(function(b,k){ if(ativos[k]) b.classList.add('dk-on'); });
      /* grupo grande que quebra em mais de uma linha vira grade de colunas iguais */
      if(bs.length>4){ var n=Math.min(bs.length,Math.max(3,Math.floor(p.getBoundingClientRect().width/110))); p.style.setProperty('--dk-n',n); if(!p.classList.contains('dk-seg-q')) p.classList.add('dk-seg-q'); }
    });
    if(!box.__dkObs){ box.__dkObs=new MutationObserver(function(){ clearTimeout(box.__dkT); box.__dkT=setTimeout(function(){ trata(box); },40); });
      box.__dkObs.observe(box,{childList:true,subtree:true,attributes:true,attributeFilter:['class']}); }
    box.__dkObs.takeRecords();
  }
  var _ag;
  var SEL='[class*="mbg"],[id*="mbg"],:has(>[role="dialog"]),:has(>[aria-modal="true"]),[class*="ov"],[class*="mdl"],[class*="modal"],[class*="overlay"],[class*="fundo"],[class*="cx"],[class*="backdrop"],[id*="ov"],[id*="mdl"],[id*="modal"],[style*="fixed"]';
  function varre(){
    if(!liga()) return;
    var cand=d.querySelectorAll(SEL);
    for(var i=0;i<cand.length;i++){ var el=cand[i];
      if(!el.children.length||el.closest('.dk-mdl')) continue;
      if(!cobreTela(el)) continue;
      var box=caixaDe(el); if(box&&!box.classList.contains('dk-mdl')) trata(box);
    }
  }
  function agenda(){ clearTimeout(_ag); _ag=setTimeout(varre,60); }
  d.addEventListener('click',function(){ agenda(); setTimeout(varre,350); },true);
  d.addEventListener('dblclick',agenda,true);
  new MutationObserver(function(ms){
    for(var i=0;i<ms.length;i++){ var t=ms[i].target; if(t&&t.closest&&t.closest('.dk-mdl')) continue; agenda(); return; }
  }).observe(d.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class']});
  agenda();
})();
