/* ============================================================
   Laranja do logo no tema claro (Renan, 02/12/2026: "Só os laranjas, na visão clara, de todos os painéis, deixe o
   laranja original da logo" · "Só na visão clara").
   O laranja do portal é #F97316; o do logo Fleet Hub feito no Canva é #FF551F. Com body.claro (ou body.light-mode),
   todo #F97316 / rgb(249,115,22) / rgba(249,115,22,a) vira #FF551F / rgba(255,85,31,a):
     1) nas folhas de estilo da página (inclusive as variáveis --laranja, --orange…), trocando a regra no lugar;
     2) nos estilos inline e nos atributos fill/stroke de SVG escritos pelo JS;
     3) nas cores dos gráficos do Chart.js (datasets e rótulos), antes de cada desenho;
     4) no símbolo do Fleet Hub (img), que passa a usar a cópia com o laranja do logo.
   Ao voltar para o tema escuro, tudo volta ao valor de antes. Carregado pelo assets/mobile.js.
   ============================================================ */
(function(){
  if(window.__laranjaClaro) return; window.__laranjaClaro=true;
  var d=document, NOVO='#FF551F';
  /* #F97316, #F97316A6 (com transparência, comum nas barras do Chart.js), rgb() e rgba() */
  var TESTA=/rgba?\(\s*249\s*,\s*115\s*,\s*22\s*(?:,\s*[\d.]+\s*)?\)|#f97316(?:[0-9a-f]{2})?\b/i;
  function troca(v){
    return String(v).replace(/rgba?\(\s*249\s*,\s*115\s*,\s*22\s*(,\s*[\d.]+\s*)?\)|#f97316([0-9a-f]{2})?\b/gi,function(m,a,h){
      return m.charAt(0)==='#'?NOVO+(h||''):(a?'rgba(255, 85, 31'+a+')':'rgb(255, 85, 31)'); });
  }
  function claro(){ var b=d.body; return !!b&&(b.classList.contains('claro')||b.classList.contains('light-mode')); }
  var ON=false;

  /* 1) folhas de estilo: guarda o valor original de cada declaração trocada */
  var SALVO=[];                     // [{st, p, v, pri}]
  var VISTA=new WeakSet();          // declarações já trocadas enquanto ON
  function percorre(rs){
    for(var i=0;i<rs.length;i++){
      var r=rs[i];
      if(r.cssRules&&r.cssRules.length) percorre(r.cssRules);
      var st=r.style; if(!st||VISTA.has(st)) continue;
      var achou=false;
      for(var k=0;k<st.length;k++){
        var p=st[k], v=st.getPropertyValue(p);
        if(v&&TESTA.test(v)){ var pri=st.getPropertyPriority(p); SALVO.push({st:st,p:p,v:v,pri:pri}); st.setProperty(p,troca(v),pri); achou=true; }
      }
      if(achou) VISTA.add(st);
    }
  }
  function folhas(){
    for(var i=0;i<d.styleSheets.length;i++){ var rs; try{ rs=d.styleSheets[i].cssRules; }catch(e){ continue; } if(rs) percorre(rs); }
  }
  function voltaFolhas(){
    SALVO.forEach(function(x){ try{ x.st.setProperty(x.p,x.v,x.pri); }catch(e){} });
    SALVO=[]; VISTA=new WeakSet();
  }

  /* 2) estilo inline e fill/stroke */
  var ATR=['style','fill','stroke','stop-color','color'];
  var ORIG=new WeakMap();          // el -> {atributo: [original, trocado]}
  function elementos(){
    var sel='[style],[fill],[stroke],[stop-color]', els=d.querySelectorAll(sel);
    for(var i=0;i<els.length;i++){
      var el=els[i];
      for(var j=0;j<ATR.length;j++){
        var a=ATR[j], v=el.getAttribute(a); if(!v||!TESTA.test(v)) continue;
        var o=ORIG.get(el)||{}; var n=troca(v); o[a]=[v,n]; ORIG.set(el,o); el.setAttribute(a,n);
      }
    }
    var ims=d.querySelectorAll('img[src*="fleet-hub-simbolo.svg"]');
    for(var k=0;k<ims.length;k++){ var im=ims[k], s=im.getAttribute('src');
      var o2=ORIG.get(im)||{}; var n2=s.replace('fleet-hub-simbolo.svg','fleet-hub-simbolo-logo.svg'); o2.src=[s,n2]; ORIG.set(im,o2); im.setAttribute('src',n2); }
  }
  var MEXIDOS=[];
  function voltaElementos(){
    var els=d.querySelectorAll('[style],[fill],[stroke],[stop-color],img');
    for(var i=0;i<els.length;i++){
      var el=els[i], o=ORIG.get(el); if(!o) continue;
      for(var a in o){ if(el.getAttribute(a)===o[a][1]) el.setAttribute(a,o[a][0]); }
      ORIG.delete(el);
    }
  }

  /* 3) Chart.js: troca as cores antes de cada desenho, e devolve quando o tema volta ao escuro */
  var CHAVES=['backgroundColor','borderColor','pointBackgroundColor','pointBorderColor','hoverBackgroundColor','hoverBorderColor','color','fill'];
  function trocaObj(o,ida){
    if(!o||typeof o!=='object') return;
    CHAVES.forEach(function(k){
      if(!(k in o)) return; var v=o[k];
      if(ida){
        if(typeof v==='string'&&TESTA.test(v)){ o['__lc_'+k]=v; o[k]=troca(v); }
        else if(Array.isArray(v)&&v.some(function(x){return typeof x==='string'&&TESTA.test(x);})){ o['__lc_'+k]=v.slice(); o[k]=v.map(function(x){return typeof x==='string'?troca(x):x;}); }
        /* cor calculada por função (barra em foco, cor por faixa): troca o que a função devolver */
        else if(typeof v==='function'&&!v.__lc){ var f=v, g=function(){ var r=f.apply(this,arguments); return (ON&&typeof r==='string')?troca(r):r; }; g.__lc=1; o['__lc_'+k]=f; o[k]=g; }
      } else if(o['__lc_'+k]!==undefined){ o[k]=o['__lc_'+k]; delete o['__lc_'+k]; }
    });
    if(o.datalabels) trocaObj(o.datalabels,ida);
  }
  var plug={id:'laranjaClaro',beforeUpdate:function(ch){
    try{ var ds=(ch.config&&ch.config.data&&ch.config.data.datasets)||[]; ds.forEach(function(x){ trocaObj(x,ON); }); }catch(e){}
  }};
  var registrado=false;
  function registraChart(){
    if(registrado||!window.Chart||!window.Chart.register) return; try{ window.Chart.register(plug); registrado=true; }catch(e){}
  }
  function redesenha(){
    if(!window.Chart||!window.Chart.instances) return;
    var ins=window.Chart.instances; Object.keys(ins).forEach(function(k){ try{ ins[k].update(); }catch(e){} });
  }

  /* liga e desliga com o tema */
  var tmr=0;
  function aplica(){
    tmr=0; registraChart();
    var c=claro();
    if(c){ folhas(); elementos(); if(!ON){ ON=true; redesenha(); } }
    else if(ON){ ON=false; voltaFolhas(); voltaElementos(); redesenha(); }
  }
  function agenda(){ if(!tmr) tmr=setTimeout(aplica,60); }
  function liga(){
    aplica();
    new MutationObserver(agenda).observe(d.body,{attributes:true,attributeFilter:['class']});
    /* folha nova (deck.css, estilos injetados) e telas desenhadas depois pelo JS */
    new MutationObserver(function(){ if(claro()) agenda(); }).observe(d.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['style','fill','stroke','src']});
    window.addEventListener('load',agenda);
  }
  if(d.body) liga(); else d.addEventListener('DOMContentLoaded',liga);
})();
