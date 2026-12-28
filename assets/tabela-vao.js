/* Tabelas do layout novo com o MESMO vão entre as colunas (Renan, 03/12/2026: "esses espaços muito doidos das
   larguras das colunas, com dados longes… Dados das colunas com espaços coerentes, nada muito longe um do outro,
   bem distribuídos" → "Espaços das colunas, entre elas, ainda com distribuição errada. Não estão com mesmos espaços").
   Com a largura 100% e as colunas repartidas pelo navegador, o texto (à esquerda) e o número (à direita) de colunas
   vizinhas ficavam a centenas de px um do outro, e o vão mudava de coluna para coluna. Aqui cada coluna fica com a
   largura do seu maior dado + o MESMO vão (metade de cada lado), e a sobra da largura é repartida igual entre as
   colunas: o espaço entre um dado e o outro é o mesmo em toda a linha, qualquer que seja o alinhamento.
   A tabela ocupa a largura toda (sem teto de vão: com o teto, a tabela de poucas colunas ficava na metade da tela;
   Renan, 03/12/2026: "Tabela cortada na metade").
   Só no layout novo (html.deck), acima de 860 px e fora de iframe. Tabela que não cabe nem com vão mínimo fica como
   o painel desenhou; data-vao="0" na tabela desliga. Carregado pelo assets/mobile.js. */
(function(){
  var d=document, MIN=14, NID=0;
  if(window.__tabelaVao) return; window.__tabelaVao=true;
  function liga(){ return d.documentElement.classList.contains('deck') && window.innerWidth>860 && window.top===window.self; }
  var st=d.createElement('style'); st.id='tabela-vao-css';
  st.textContent='@media(min-width:861px){'+
    'html.deck table.dk-mede{width:max-content!important;min-width:0!important;max-width:none!important;table-layout:auto!important}'+
    'html.deck table.dk-mede>*>tr>th,html.deck table.dk-mede>*>tr>td{padding-left:0!important;padding-right:0!important;width:auto!important;min-width:0!important;max-width:none!important}'+
    'html.deck table.dk-vao{min-width:0!important;max-width:none!important;table-layout:fixed!important}'+
    'html.deck table.dk-vao>*>tr>th,html.deck table.dk-vao>*>tr>td{width:auto!important;min-width:0!important;max-width:none!important}}';
  (d.head||d.documentElement).appendChild(st);

  function nCols(t){ var m=0; for(var i=0;i<t.rows.length;i++){ var s=0, c=t.rows[i].cells; for(var j=0;j<c.length;j++) s+=c[j].colSpan||1; if(s>m) m=s; } return m; }
  function linhaRef(t,n){
    var cand=[].slice.call(t.tBodies.length?t.tBodies[0].rows:[]);
    for(var b=1;b<t.tBodies.length;b++) cand=cand.concat([].slice.call(t.tBodies[b].rows));
    if(t.tHead) cand=cand.concat([].slice.call(t.tHead.rows).reverse());
    if(t.tFoot) cand=cand.concat([].slice.call(t.tFoot.rows));
    for(var i=0;i<cand.length;i++){ var r=cand[i]; if(r.cells.length!==n||!r.offsetParent) continue; var ok=true;
      for(var j=0;j<n;j++){ if((r.cells[j].colSpan||1)!==1){ ok=false; break; } } if(ok) return r; }
    return null;
  }
  function desfaz(t){
    if(!t._dkVao) return;
    var o=t._dkVao; t.classList.remove('dk-vao'); t.style.width=o.w; t.style.tableLayout=o.l; t.style.removeProperty('--dkv'); if(o.st) o.st.remove(); t.removeAttribute('data-dkv');
    var nossa=t.querySelector(':scope>colgroup[data-dkv]'); if(nossa) nossa.remove();
    o.cols.forEach(function(c){ t.insertBefore(c, t.firstChild); });
    t._dkVao=null;
  }
  // a coluna tem fundo próprio quando alguma célula dela é pintada de um jeito diferente da vizinha (linha Total ou
  // linha inteira pintada não conta: ali a cor vai até a borda da tabela, como o cabeçalho)
  function fundo(t,j){ var tb=t.tBodies[0]; if(!tb) return false; var n=Math.min(tb.rows.length,40);
    var bg=function(c){ var cs=getComputedStyle(c); if(cs.backgroundImage&&cs.backgroundImage!=='none') return cs.backgroundImage;
      var b=cs.backgroundColor||'', m=b.match(/rgba?\(([^)]+)\)/); if(!m) return ''; var a=m[1].split(/[,\s/]+/).filter(Boolean); return (a.length<4||parseFloat(a[3])>0.02)?b:''; };
    for(var i=0;i<n;i++){ var r=tb.rows[i], c=r.cells[j]; if(!c) continue; var v=bg(c); if(!v) continue;
      var nb=r.cells[j>0?j-1:j+1]; if(!nb||bg(nb)!==v) return true; }
    return false; }
  function assin(t){ var p=t.parentElement; return (p?p.clientWidth:0)+'|'+t.rows.length+'|'+(t.textContent||'').length; }
  function aplica(t){
    if(t.dataset.vao==='0'||t.closest('.ms-panel,.dkc,svg,.tree-wrap,.kpi-card,.tw,.tn,.ab-box')) return;
    if(!t.offsetParent||!t.rows.length) return;
    var sig=assin(t); if(t._dkSig===sig) return;
    desfaz(t);
    var n=nCols(t); if(n<2){ t._dkSig=sig; return; }
    var ref=linhaRef(t,n); if(!ref){ t._dkSig=sig; return; }
    var p=t.parentElement, cs=getComputedStyle(p), W=Math.max(t.offsetWidth, p.clientWidth-parseFloat(cs.paddingLeft||0)-parseFloat(cs.paddingRight||0));
    t.classList.add('dk-mede');
    var w=[]; for(var j=0;j<n;j++) w.push(Math.ceil(ref.cells[j].getBoundingClientRect().width)+1);
    // o cabeçalho também cabe na coluna (Layout Check, 03/12/2026: cabeçalho maior que o dado passava por cima do vizinho)
    var hr0=t.tHead&&t.tHead.rows.length?t.tHead.rows[t.tHead.rows.length-1]:null;
    if(hr0&&hr0!==ref&&hr0.cells.length===n) for(var jh=0;jh<n;jh++){ if((hr0.cells[jh].colSpan||1)!==1) continue; var hw=Math.ceil(hr0.cells[jh].getBoundingClientRect().width)+1; if(hw>w[jh]) w[jh]=hw; }
    t.classList.remove('dk-mede');
    // colunas que têm de ficar com a MESMA largura: data-vao-iguais="2,3" (índices a partir de 0) → cada uma leva a média
    // das larguras medidas, e a soma da tabela não muda (Renan, 28/12/2026, Painel de Metas: Descrição e Regra iguais)
    var ig=(t.getAttribute('data-vao-iguais')||'').split(',').filter(function(x){return x.trim()!=='';}).map(Number).filter(function(x){return x>=0&&x<n;});
    if(ig.length>1){ var sm=0; ig.forEach(function(j){ sm+=w[j]; }); var md=Math.ceil(sm/ig.length); ig.forEach(function(j){ w[j]=md; }); }
    // o vão fica SÓ entre as colunas: a 1ª coluna encosta na esquerda e a última na direita (Renan, 03/12/2026:
    // "Porque não está que nem todas as tabelas, primeira coluna a esquerda?"), e coluna vazia (faixa de cor, #
    // sem número) não ganha vão nenhum
    var S=w.reduce(function(a,b){return a+b;},0), R=[]; for(var j2=0;j2<n;j2++) if(w[j2]>3) R.push(j2);
    if(R.length<2){ t._dkSig=sig; return; }
    // a coluna da posição (#) fica colada no nome ao lado, com um vão curto fixo (Renan, 03/12/2026: "Unidade mais pra esquerda")
    var fr=R[0], lr=R[R.length-1], hr=t.tHead&&t.tHead.rows.length?t.tHead.rows[t.tHead.rows.length-1]:null;
    var pos=R.length>2&&hr&&hr.cells.length===n&&/^#$|^pos\.?$/i.test((hr.cells[fr].textContent||'').trim()), PG=12;
    var G=pos?Math.floor((W-S-PG)/(R.length-2)):Math.floor((W-S)/(R.length-1));
    if(!(G>=MIN)){ t._dkSig=sig; return; }
    var cols=[].slice.call(t.querySelectorAll(':scope>colgroup'));
    var id='v'+(++NID); t.setAttribute('data-dkv',id);
    var css='', tot=0;
    t._dkVao={w:t.style.width, l:t.style.tableLayout, cols:cols, st:null};
    cols.forEach(function(c){ c.remove(); });
    var cg=d.createElement('colgroup'); cg.setAttribute('data-dkv','');
    var seg=R.length>1?R[1]:-1;
    // a ponta só encosta na borda quando a coluna não tem fundo pintado: com fundo (coluna Total, calor da matriz), o número
    // colado na borda da cor parecia cortado (Renan, 04/12/2026: "Sério que ainda tem coisa cortando?")
    // cabeçalho com fundo pintado: as pontas ganham folga, senão o "#" e o último número colam na borda da faixa
    // (Renan, 05/12/2026: "Muito colado, parece que tá comendo a lateral")
    var hp=false; if(hr&&hr.cells[fr]){ var hb=getComputedStyle(hr.cells[fr]).backgroundColor||'', hm=hb.match(/rgba?\(([^)]+)\)/);
      if(hm){ var ha=hm[1].split(/[,\s/]+/).filter(Boolean); hp=ha.length<4||parseFloat(ha[3])>0.02; } }
    var PF=12, bF=(hp||fundo(t,fr))?PF:0, bL=(hp||fundo(t,lr))?PF:0;
    if(bF||bL){ var G2=pos?Math.floor((W-S-PG-bF-bL)/(R.length-2)):Math.floor((W-S-bF-bL)/(R.length-1)); if(G2>=MIN) G=G2; else bF=bL=0; }
    w.forEach(function(x,j){ var real=x>3, pl=real&&j>fr?(pos&&j===seg?PG/2:G/2):(real&&j===fr?bF:0), pr=real&&j<lr?(pos&&j===fr?PG/2:G/2):(real&&j===lr?bL:0), c=d.createElement('col');
      c.style.width=(x+pl+pr)+'px'; tot+=x+pl+pr; cg.appendChild(c);
      css+='html.deck table[data-dkv="'+id+'"]>*>tr>*:nth-child('+(j+1)+'){padding-left:'+pl+'px!important;padding-right:'+pr+'px!important}'; });
    t.insertBefore(cg, t.firstChild);
    var st2=d.createElement('style'); st2.setAttribute('data-dkv',id); st2.textContent='@media(min-width:861px){'+css+'}'; (d.head||d.documentElement).appendChild(st2); t._dkVao.st=st2;
    t.style.width=tot+'px'; t.style.tableLayout='fixed'; t.classList.add('dk-vao');
    t._dkSig=assin(t);
  }
  var ag=0, obs=null;
  function roda(){
    ag=0; if(!liga()){ d.querySelectorAll('table.dk-vao').forEach(function(t){ desfaz(t); t._dkSig=null; }); return; }
    d.querySelectorAll('table').forEach(function(t){ try{ aplica(t); }catch(e){} });
    if(obs) obs.takeRecords();
  }
  function agenda(){ if(ag) return; ag=setTimeout(roda,120); }
  window.TabelaVao={roda:function(){ d.querySelectorAll('table').forEach(function(t){ t._dkSig=null; }); roda(); }};
  function start(){
    obs=new MutationObserver(agenda);
    obs.observe(d.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});
    window.addEventListener('resize',agenda); window.addEventListener('load',agenda);
    if(d.fonts&&d.fonts.ready) d.fonts.ready.then(agenda);
    agenda();
  }
  if(d.readyState==='loading') d.addEventListener('DOMContentLoaded',start); else start();
})();
