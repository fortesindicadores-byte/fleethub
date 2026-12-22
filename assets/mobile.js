/* ============================================================
   Mobile app-like (compartilhado em TODAS as páginas do portal).
   Inclua 1 linha antes do </body> (ajuste ../ conforme a pasta):
     <script src="../assets/mobile.js"></script>

   1) TRAVA DE ZOOM — comportamento de app (Facebook/Instagram):
      sem pinça, sem duplo-toque; a página só se adapta à tela.
   2) TABELAS NO MOBILE — visão COMPACTA padronizada: rótulo +
      Meta (Rem/Orç) + Real + Δ% (fonte menor), nunca só o Real.
      O botão "+ Detalhar" abre a tabela COMPLETA (igual ao PC),
      com rolagem horizontal própria. Tabelas com células mescladas
      ou cabeçalho composto ficam inteiras atrás do botão.
      NADA muda no desktop (tudo escopado em @media ≤768px).
   3) "(INATIVO)" nunca aparece em nenhuma tela.
   ============================================================ */
(function(){
  var d=document;

  /* ── 1) trava de zoom ── */
  function lockZoom(){
    var m=d.querySelector('meta[name="viewport"]');
    if(!m){m=d.createElement('meta');m.setAttribute('name','viewport');(d.head||d.documentElement).appendChild(m);}
    m.setAttribute('content','width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
    var st=d.createElement('style');
    st.textContent=
      'html{touch-action:manipulation;-webkit-text-size-adjust:100%;}'+
      '.mt-detail-btn{display:inline-flex;align-items:center;gap:6px;margin:2px 0 10px;background:rgba(249,115,22,.12);border:1px solid rgba(249,115,22,.3);border-radius:4px;padding:6px 12px;font-family:Montserrat,sans-serif;font-size:10px;font-weight:700;color:#F97316;cursor:pointer;text-transform:uppercase;letter-spacing:.5px;}'+
      '@media(max-width:768px){'+
        'html,body{overflow-x:hidden;}'+
        /* tipografia de app: heros, cards, títulos e chips menores no mobile
           (classes compartilhadas por todos os painéis clonados do visão-financeira) */
        '.hero-value{font-size:30px!important;}'+
        '.hero-label{font-size:9px!important;letter-spacing:.6px!important;}'+
        '.hero-deltas{gap:8px 16px!important;flex-wrap:wrap!important;}'+
        '.hero-delta{font-size:8.5px!important;}'+
        '.hero-delta b{font-size:12px!important;}'+
        '.kpi-card{padding:9px 10px!important;}'+
        '.card-label{font-size:8px!important;}'+
        '.card-value{font-size:15px!important;}'+
        '.card-delta-v{font-size:13px!important;}'+
        '.card-delta-p,.card-meta,.card-imp{font-size:9px!important;}'+
        '.tbl-title{font-size:13px!important;}'+
        '.tbl-sub{font-size:9px!important;}'+
        '.chart-title{font-size:12px!important;padding-right:64px;}'+
        '.chart-leg{font-size:9px!important;}'+
        '.ref-toggle{font-size:9px!important;padding:3px 8px!important;}'+
        '.dim-btn,.seg-btn{font-size:9px!important;padding:4px 8px!important;}'+
        '[data-mt-wrap]{overflow-x:auto;max-width:100%;}'+
        '[data-mt-box] table{table-layout:auto!important;}'+
        /* compacta: só as colunas escolhidas, fonte menor, sem estouro */
        '[data-mt-box="compact"]:not(.mt-open) .mt-hide{display:none!important;}'+
        '[data-mt-box="compact"]:not(.mt-open) .mt-keep{display:table-cell!important;}'+
        '[data-mt-box="compact"]:not(.mt-open) table{min-width:0!important;width:100%;font-size:11px;}'+
        '[data-mt-box="compact"]:not(.mt-open) th,[data-mt-box="compact"]:not(.mt-open) td{padding:7px 5px!important;white-space:normal;}'+
        /* detalhada: TODAS as colunas (inclusive as escondidas pelo CSS da página), com rolagem */
        '[data-mt-box].mt-open .mt-hide,[data-mt-box].mt-open .mt-keep{display:table-cell!important;}'+
        '[data-mt-box].mt-open table{min-width:max-content;font-size:10px;}'+
        '[data-mt-box].mt-open th,[data-mt-box].mt-open td{white-space:nowrap;}'+
      '}';
    (d.head||d.documentElement).appendChild(st);
    ['gesturestart','gesturechange','gestureend'].forEach(function(ev){
      d.addEventListener(ev,function(e){e.preventDefault();},{passive:false});
    });
  }

  /* ── 3) "(INATIVO)" nunca aparece na tela ── */
  var RE_INAT=/\s*\(INATIVO\)/gi;
  function scrubInativo(){
    if(!d.body||d.body.textContent.indexOf('(INATIVO)')<0)return;
    var w=d.createTreeWalker(d.body,NodeFilter.SHOW_TEXT,null),n;
    while((n=w.nextNode())){
      if(n.nodeValue&&n.nodeValue.indexOf('(INATIVO)')>=0)
        n.nodeValue=n.nodeValue.replace(RE_INAT,'');
    }
  }

  /* ── 2) tabelas no mobile ── */
  var MQ=window.matchMedia('(max-width:768px)');
  var NORM=function(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/\s+/g,' ').trim();};
  function tooWide(t){return t.scrollWidth>d.documentElement.clientWidth+8;}
  function pageHidCols(t){var r=t.tHead&&t.tHead.rows[0];if(!r)return false;
    return [].some.call(r.cells,function(c){return getComputedStyle(c).display==='none';});}
  function isStacked(t){var td=t.querySelector('tbody td')||t.querySelector('td');
    return !!td&&getComputedStyle(td).display!=='table-cell';}

  /* Escolha das colunas da visão compacta:
     rótulo (1ª col; +2ª se a 1ª for '#') · Meta (Rem > Orç > Meta) · Real · Δ%
     (Δ% da mesma referência quando houver). Sem coluna Real: 3 primeiras + última. */
  function pickCols(t){
    var hr=t.tHead.rows[t.tHead.rows.length-1];
    var hs=[].map.call(hr.cells,function(c){return NORM(c.textContent);});
    var n=hs.length,keep={};
    keep[0]=1;
    if((hs[0]===''||hs[0]==='#')&&n>1)keep[1]=1;
    function find(re,not){for(var i=0;i<n;i++){if(keep[i])continue;var h=hs[i];if(re.test(h)&&(!not||!not.test(h)))return i;}return -1;}

    /* RANKING (Renan, 21/08/2026): tabela larga com um indicador por coluna
       mostra no celular só QUEM é a linha + a PONTUAÇÃO; os indicadores
       aparecem no "+ Detalhar". O bloco de identidade são as colunas de
       TEXTO do começo (ex.: # · Unidade · Tier) — sem elas duas linhas da
       mesma unidade em tiers diferentes ficariam iguais. */
    if(n>=6){
      var score=-1,ordem=[/PONTUA|SCORE|\bNOTA\b/,/M[EÉ]DIA/,/ADER[EÊ]NCIA TOTAL|\bTOTAL\b/];
      for(var o=0;o<ordem.length&&score<0;o++)score=find(ordem[o]);
      if(score>=0){
        var linha=t.tBodies[0]&&t.tBodies[0].rows[0];
        var ident=2;                                   /* sem corpo: rótulo (+#) */
        if(linha){
          ident=0;
          for(var c=0;c<Math.min(n,4);c++){
            var txt=NORM((linha.cells[c]||{}).textContent||'');
            if(hs[c]===''||hs[c]==='#'){ ident=c+1; continue; }   /* a coluna do ranking (#) é identidade */
            if(txt==='')  { ident=c+1; continue; }      /* célula vazia ainda é identidade */
            if(/[A-Z]/.test(txt)&&!/^[-+]?[\d.,]+\s*(%|PP|R\$)?$/.test(txt)){ ident=c+1; continue; }
            break;                                     /* achou número: acabou a identidade */
          }
          if(!ident)ident=1;
        }
        keep={}; for(var k=0;k<ident&&k<score;k++)keep[k]=1; keep[score]=1;
        return keep;
      }
    }
    var NOT_D=/Δ|DELTA|DESV|VAR|%/;
    var real=find(/REALIZAD|\bREAL\b/,NOT_D);
    if(real>=0){
      keep[real]=1;
      var metaKind='';
      var meta=find(/REMUNERAD|\bREM\b|\bREM\./,NOT_D); if(meta>=0)metaKind='REM';
      if(meta<0){meta=find(/ORCAD|\bORC\b|\bORC\./,NOT_D); if(meta>=0)metaKind='ORC';}
      if(meta<0){meta=find(/\bMETA\b|OBJETIVO/,NOT_D);}
      if(meta>=0)keep[meta]=1;
      var dq=-1;
      if(metaKind==='REM')dq=find(/(Δ|DELTA|DESV|VAR)[^%]*REM[^%]*%|REM[^%]*(Δ|DELTA)[^%]*%/);
      if(dq<0&&metaKind==='ORC')dq=find(/(Δ|DELTA|DESV|VAR)[^%]*OR[CÇ][^%]*%|OR[CÇ][^%]*(Δ|DELTA)[^%]*%/);
      if(dq<0)dq=find(/(Δ|DELTA|DESV|VAR|ATING|ADER)[^%]*%/);
      if(dq<0)dq=find(/%$/);
      if(dq>=0)keep[dq]=1;
    }else{
      for(var i=1;i<Math.min(3,n);i++)keep[i]=1;
      if(n>3)keep[n-1]=1;   /* última col costuma ser status/valor */
    }
    return keep;
  }
  function stamp(t,keep){
    [].forEach.call(t.rows,function(row){
      [].forEach.call(row.cells,function(c,i){
        if(c.classList.contains('mt-keep')||c.classList.contains('mt-hide'))return;
        c.classList.add(keep[i]?'mt-keep':'mt-hide');
      });
    });
  }
  function wrap(t,mode){
    var box=d.createElement('div');box.setAttribute('data-mt-box',mode);
    var btn=d.createElement('button');btn.type='button';btn.className='mt-detail-btn';btn.textContent='+ Detalhar';
    var wr=d.createElement('div');wr.setAttribute('data-mt-wrap','1');
    if(mode==='hide')wr.style.display='none';
    t.parentNode.insertBefore(box,t);
    wr.appendChild(t);box.appendChild(btn);box.appendChild(wr);
    btn.addEventListener('click',function(){
      var open=box.classList.toggle('mt-open');
      if(mode==='hide')wr.style.display=open?'':'none';
      btn.textContent=open?'− Ocultar detalhes':'+ Detalhar';
    });
    return box;
  }

  /* ── 2b) Chart.js no mobile: eixos/legendas menores (todas as páginas) ──
     Plugin global registrado antes dos gráficos serem criados (eles nascem
     depois do fetch). No desktop não interfere. */
  function setupChartMobile(){
    if(!window.Chart||!Chart.register||Chart._mtMobile)return;
    Chart._mtMobile=true;
    var shrinkF=function(o,key){var f=o[key];if(f&&typeof f!=='object')return;f=o[key]=f||{};f.size=Math.min(f.size||12,8);};
    Chart.register({id:'mtMobileFonts',beforeInit:function(c){
      if(!MQ.matches)return;
      try{
        var o=c.options||{};
        var sc=o.scales||{};
        Object.keys(sc).forEach(function(k){var s=sc[k]||{};if(s.ticks){shrinkF(s.ticks,'font');if(s.ticks.padding==null)s.ticks.padding=2;}});
        var pl=o.plugins||{};
        if(pl.legend&&pl.legend.labels){shrinkF(pl.legend.labels,'font');if(pl.legend.labels.boxWidth)pl.legend.labels.boxWidth=Math.min(pl.legend.labels.boxWidth,10);}
        if(pl.datalabels)shrinkF(pl.datalabels,'font');
        if(pl.title)shrinkF(pl.title,'font');
      }catch(e){}
    }});
  }

  var t0=null;
  function scan(){
    scrubInativo();
    if(!MQ.matches){ /* desktop / rotação: tudo aberto, botões escondidos */
      d.querySelectorAll('[data-mt-wrap]').forEach(function(w){w.style.display='';});
      d.querySelectorAll('.mt-detail-btn').forEach(function(b){b.style.display='none';});
      d.querySelectorAll('[data-mt-pbtn]').forEach(function(b){b.style.display='';b.removeAttribute('data-mt-pbtn');});
      return;
    }
    d.querySelectorAll('.mt-detail-btn').forEach(function(b){b.style.display='';});
    /* re-carimba linhas novas de tabelas compactas já tratadas (re-render de tbody) */
    d.querySelectorAll('[data-mt-box="compact"] table').forEach(function(t){if(t._mtKeep)stamp(t,t._mtKeep);});
    d.querySelectorAll('table').forEach(function(t){
      if(t.closest('[data-mt-wrap]'))return;                 /* já tratada */
      if(!t.offsetParent)return;                              /* invisível agora */
      if(t.closest('.ms-panel,.farol-panel,.kmodal'))return;  /* dropdowns/modais */
      if(isStacked(t))return;                                 /* página já vira cards no mobile */
      var simple=t.tHead&&t.tHead.rows.length===1&&t.tHead.rows[0].cells.length>=3&&!t.querySelector('[colspan],[rowspan]');
      if(simple&&(tooWide(t)||pageHidCols(t))){
        var keep=pickCols(t);t._mtKeep=keep;stamp(t,keep);wrap(t,'compact');
      }else if(tooWide(t)){
        wrap(t,'hide');                                       /* mesclada/complexa: inteira atrás do botão */
      }
    });
    /* botões de detalhe próprios das páginas viram redundantes no mobile */
    d.querySelectorAll('button').forEach(function(b){
      if(b.classList.contains('mt-detail-btn'))return;
      if(/^\s*[+−-]?\s*(ver detalhes|detalhar|ocultar detalhes)/i.test(b.textContent||'')){
        b.setAttribute('data-mt-pbtn','1');b.style.display='none';
      }
    });
  }
  function schedule(){clearTimeout(t0);t0=setTimeout(scan,250);}
  /* ── 4) siglas de unidade iguais às do FP&A (ANG → ANH, GNA → GOI), só na tela: assets/siglas.js ── */
  var _eu=d.currentScript&&d.currentScript.src;
  function carregaSiglas(){
    if(window.__siglas||!_eu) return;
    var s=d.createElement('script'); s.src=_eu.replace(/mobile\.js.*$/,'siglas.js?v=202611232300'); (d.head||d.documentElement).appendChild(s);
  }
  /* ── 5) marca Fleet Hub (Renan, 27/11/2026: "o símbolo do lado do nome do painel, girando de tempo em tempo… em todos"):
        o ícone da esquerda do .s-top (o nome do painel na lateral) vira o hexágono laranja, que dá uma volta a cada 9 s;
        e a aba do navegador ganha o símbolo como ícone ── */
  function marcaFleet(){
    if(!_eu) return; var base=_eu.replace(/mobile\.js.*$/,'img/fleethub/'), sim=base+'fleet-hub-simbolo.svg?v=202612010820';
    if(!d.querySelector('link[rel~="icon"]')){ var l=d.createElement('link'); l.rel='icon'; l.type='image/svg+xml'; l.href=sim; (d.head||d.documentElement).appendChild(l); }
    var st=d.createElement('style');
    st.textContent='.fh-gira{width:20px;height:20px;flex:0 0 20px;animation:fhGira 9s cubic-bezier(.65,0,.35,1) 1.2s infinite}'+
      '@keyframes fhGira{0%{transform:rotate(0)}12%{transform:rotate(360deg)}100%{transform:rotate(360deg)}}'+
      '@media (prefers-reduced-motion:reduce){.fh-gira{animation:none}}.mini .s-top>.fh-gira{display:none}';
    (d.head||d.documentElement).appendChild(st);
    [].forEach.call(d.querySelectorAll('.s-top'),function(t){
      var s=t.firstElementChild; if(!s||s.tagName.toLowerCase()!=='svg') return;
      var i=d.createElement('img'); i.className='fh-gira'; i.src=sim; i.alt=''; t.replaceChild(i,s);
    });
  }
  /* ── 5b) menu lateral dos painéis no desenho do menu do hub (Renan, 01/12/2026: "menus dentro dos painéis podem ter a
        mesma ideia do principal… o menu lateral em qualquer visão pode ser uns 5px mais largo"): ícones em laranja, letra e
        rótulo de seção como no hub, e 5 px a mais de largura. Só no computador (no celular a lateral vira fileira). ── */
  /* CÓPIA PARA O RENAN VER (21/12/2026: "Traga o fundo do menu lateral dessa cor azul escura das capas, um link cópia" → "Faça o contrário no menu azul. Faça o fundo azul"):
     ?menu=azul deixa o FUNDO DA PÁGINA no azul escuro das capas (#0B1116), no tema escuro; o menu lateral fica como é. Vale nesta aba (sessionStorage)
     enquanto se navega; ?menu=padrao desliga. Sem o parâmetro nada muda. No tema claro a página não muda (o texto é escuro). */
  function menuAzul(){
    var q=null; try{ q=new URLSearchParams(location.search).get('menu'); }catch(e){}
    /* ?menu=azul2 = a mesma cópia com as cores do menu e da área dos dados INVERTIDAS (Renan, 22/12/2026: "uma versão apenas desse painel, invertendo
       as cores do fundo do menu lateral com a parte dos dados"): menu #0B1116, fundo #070B0F. Vale só na página aberta com o parâmetro (não fica na aba). */
    var inv=q==='azul2';
    try{ if(q==='azul') sessionStorage.setItem('gem_menu','azul'); else if(q&&!inv) sessionStorage.removeItem('gem_menu'); }catch(e){}
    var on=q==='azul'||inv; if(!on&&!q){ try{ on=sessionStorage.getItem('gem_menu')==='azul'; }catch(e){} }
    if(!on||window.top!==window.self) return;
    d.documentElement.classList.add('fundo-azul');
    var st=d.createElement('style'); st.id='fundo-azul';
    st.textContent='@media(min-width:861px){'+
      'html.fundo-azul body:not(.claro){background:#0B1116!important;--dk-bg:#0B1116;--nv-bg:#0B1116;--fundo:#0B1116;--dk-side:#070B0F;--nv-side:#070B0F;--dk-cab:#1C2128;--cabec:#1C2128}'+
      /* cabeçalho e total das tabelas na cor do menu (Renan, 21/12/2026: "Fundo dos cabeçalhos em geral das tabelas do fundo escuro, mesma cor de fundo do menu lateral") */
      'html.fundo-azul.deck body:not(.claro){--cabec:#1C2128}html.fundo-azul body:not(.claro) .dr-t th,html.fundo-azul body:not(.claro) .pi-t thead th,html.fundo-azul body:not(.claro) .pi-t tr.score td{background:#1C2128!important}'+
      /* o menu é um azul mais escuro que o do fundo e o cabeçalho das tabelas um grafite azulado mais claro que os dois (Renan, 22/12/2026: cabeçalho no cinza do menu "ficou escuro demais"; menu: "um tom do azul mais escuro do que o azul do principal") */
      'html.fundo-azul body:not(.claro) .side,html.fundo-azul body:not(.claro) .hside,html.fundo-azul body:not(.claro) .adm-side{background:#070B0F!important}'+
    '}';
    var troca=function(t){ return inv?t.replace(/#0B1116/g,'#@@').replace(/#070B0F/g,'#0B1116').replace(/#@@/g,'#070B0F'):t; };
    st.textContent=troca(st.textContent);
    (d.head||d.documentElement).appendChild(st);
    /* o slide das reuniões (RPS, RPM, painel Gerot) e a árvore embutida moram num iframe com fundo próprio: sem isto o azul ficava só numa
       moldura fina em volta do slide (Renan, 21/12/2026: "Tá de sacanagem"). O documento do slide é refeito a cada desenho, por isso a conferência periódica. */
    var CSSF='body.escuro table.rps-mx tr.h2 th,body.escuro table.rps-mx tr.score td,body.escuro table.rps-ac th,body.escuro .cal .h{background:#1C2128!important;box-shadow:1px 0 0 #1C2128!important}body.escuro table.rps-mx tr.score,body.escuro table.rps-mx tr.h2{background:#1C2128!important}'+
      'body.escuro .cont{background:#0B1116!important}html.deck body:not(.claro){background:#0B1116!important;--dk-bg:#0B1116}body.escuro.painel-gerot,html.painel-gerot body.escuro{background:#0B1116!important}';
    CSSF=troca(CSSF);
    function pinta(){
      var fs=d.querySelectorAll('#tela iframe,#telaQ iframe,iframe[src*="arvores/"]');
      for(var i=0;i<fs.length;i++){ try{ var fd=fs[i].contentDocument; if(!fd||!fd.body||fd.getElementById('fundo-azul')) continue;
        var s2=fd.createElement('style'); s2.id='fundo-azul'; s2.textContent=CSSF; (fd.head||fd.body).appendChild(s2); }catch(e){} }
    }
    pinta(); setInterval(pinta,300);
  }
  function menuComoHub(){
    if(!d.querySelector('.side')) return;
    var st=d.createElement('style'); st.id='menu-como-hub';
    st.textContent='@media(min-width:861px){'+
      '.side:not(.mini){width:281px!important;flex-basis:281px!important}'+
      /* notebook: um pouco mais estreita (Renan, 03/12/2026: "No notebook, fora da tela, fica meio grande… bem pouquinho") */
      '}@media(min-width:861px) and (max-width:1680px){.side:not(.mini){width:262px!important;flex-basis:262px!important}}@media(min-width:861px){'+
      /* as cores do texto são as do menu do hub (os tokens de cada painel variam) */
      '.side .s-item,.side .s-sair{color:#B8B4AC}.side .s-item:hover,.side .s-item.on,.side .s-item.active{color:#F2EFE8}'+
      '.side .s-sec{color:#77736C}.side .s-top b{color:#F2EFE8}.side .s-user b{color:#F2EFE8}.side .s-user i{color:#77736C}'+
      'body.claro .side .s-item,body.claro .side .s-sair{color:#4F4C47}body.claro .side .s-item:hover,body.claro .side .s-item.on,body.claro .side .s-item.active{color:#1C1B19}'+
      'body.claro .side .s-sec{color:#9A968E}body.claro .side .s-top b,body.claro .side .s-user b{color:#1C1B19}body.claro .side .s-user i{color:#9A968E}'+
      '.side .s-item{gap:10px;padding:8px 10px;border-radius:8px;font-size:12.5px;font-weight:500}'+
      '.side .s-item.on,.side .s-item.active{font-weight:600}'+
      '.side .s-item>svg,.side .s-item>.s-ic svg,.side .s-sair>svg{color:var(--laranja)}'+
      '.side .s-sec{font-size:9px;font-weight:700;letter-spacing:1.2px}'+
      '.side.mini .s-item{padding:8px;justify-content:center}'+
      '#btApres .n{margin-left:0;font-size:inherit;color:inherit;font-weight:inherit}'+
      /* O MENU É UM SÓ EM TODO PAINEL (Renan, 21/12/2026: "Esse menu assim, deve ser regra também. E todos os menus devem ser assim. Todos!"):
         toda linha com a mesma distância (sem os 2 px a mais entre os dois Voltar), o botão de recolher no laranja dos ícones e,
         quando o menu não cabe na altura (notebook), as linhas encolhem juntas e a letra cai meio ponto ou um ponto (latCabe) */
      '.side .s-volta{gap:0}'+
      '.side .s-mini{color:var(--laranja)}'+
      '.side.lhp .s-item{height:var(--lhp)!important;min-height:0!important;padding-top:0!important;padding-bottom:0!important;flex-shrink:0!important}'+
      '.side.lt1 .s-item{font-size:12px!important}.side.lt2 .s-item{font-size:11.5px!important}'+
    '}';
    (d.head||d.documentElement).appendChild(st);
  }
  /* o menu que não cabe na altura encolhe as linhas por igual, em vez de rolar ou cortar (RPS e RPM têm o próprio, ajustaLat) */
  var _lcKey='';
  function latCabe(){
    var sd=d.querySelector('.side'); if(!sd||sd.querySelector('#seq')) return;
    var its=[].slice.call(sd.querySelectorAll('.s-item')).filter(function(e){ return e.offsetParent; });
    var key=window.innerWidth+'x'+window.innerHeight+'|'+its.length+'|'+sd.className.replace(/\s*\b(lhp|lt1|lt2)\b/g,'');
    var limpa=function(){ sd.classList.remove('lhp','lt1','lt2'); sd.style.removeProperty('--lhp'); };
    if(window.innerWidth<=860||!its.length){ limpa(); _lcKey=key; return; }
    var over=function(){ var o=sd.scrollHeight-sd.clientHeight, q=sd.querySelectorAll('*'); for(var i=0;i<q.length;i++){ var e=q[i]; if(e.scrollHeight-e.clientHeight>1&&e.clientHeight>40&&!e.classList.contains('s-item')){ var oy=getComputedStyle(e).overflowY; if(oy==='auto'||oy==='scroll') o=Math.max(o,e.scrollHeight-e.clientHeight); } } return o; };
    if(sd.classList.contains('lhp')){ if(key===_lcKey) return; limpa(); }
    _lcKey=key; if(over()<=1) return;
    var h=Math.round(its[0].getBoundingClientRect().height)||31; sd.classList.add('lhp');
    for(var k=0;k<10;k++){ sd.style.setProperty('--lhp',h+'px'); var o=over(); if(o<=1||h<=18) break; h=Math.max(18,h-Math.ceil(o/its.length)); }
    sd.style.setProperty('--lhp',h+'px'); sd.classList.toggle('lt1',h<28&&h>=23); sd.classList.toggle('lt2',h<23);
  }
  window.__latCabe=latCabe;
  /* ── 6) Assistente flutuante no canto direito (Renan, 27/11/2026): assets/assistente-flutuante.js decide quem vê ── */
  function carregaAssistente(){
    if(window.__assistenteFlut||!_eu) return; try{ if(window.top!==window) return; }catch(e){ return; }
    var s=d.createElement('script'); s.src=_eu.replace(/mobile\.js.*$/,'assistente-flutuante.js?v=202612011700'); (d.head||d.documentElement).appendChild(s);
  }
  /* ── 7) laranja do logo no tema claro (Renan, 02/12/2026): assets/laranja-claro.js ── */
  function carregaLaranja(){
    if(window.__laranjaClaro||!_eu) return;
    var s=d.createElement('script'); s.src=_eu.replace(/mobile\.js.*$/,'laranja-claro.js?v=202612022330'); (d.head||d.documentElement).appendChild(s);
  }
  /* ── 7b) mesmo vão entre as colunas das tabelas do layout novo (Renan, 03/12/2026): assets/tabela-vao.js ── */
  function carregaVao(){
    if(window.__tabelaVao||!_eu) return;
    var s=d.createElement('script'); s.src=_eu.replace(/mobile\.js.*$/,'tabela-vao.js?v=202612050400'); (d.head||d.documentElement).appendChild(s);
  }
  /* ── 7c) caixas que abrem por cima da tela no desenho do deck (Renan, 04/12/2026): assets/caixa-deck.js ── */
  function carregaCaixa(){
    if(window.__caixaDeck||!_eu) return;
    var s=d.createElement('script'); s.src=_eu.replace(/mobile\.js.*$/,'caixa-deck.js?v=202612180900'); (d.head||d.documentElement).appendChild(s);
  }
  /* ── 8) filtros do topo SEMPRE numa linha, ao lado do título (Renan, 02/12/2026: "quando olho no notebook os
     filtros descem pra baixo. Isso não pode acontecer em nenhum painel. Deve se adaptar aos tamanhos… Nunca").
     Acima de 860 px o .top não quebra linha; se não couber, aperta os botões em degraus (tc1: sem ícone e menos
     espaço; tc2: letra 11 px) e, por fim, reduz os filtros (zoom) e o título até caber. ── */
  /* FILTRO NO DESENHO DA VISÃO FINANCEIRA EM TODO PAINEL (Renan, 18/12/2026: "Valide todos filtros de todos os painéis se
     estão na porra do padrão… Visão financeira é nosso padrão máximo"): ícone de 13 px na frente, nome 12,5 px / 500 na
     cor secundária, sem fundo, sem borda, sem setinha, 4 px entre os filtros. Botão sem ícone ganha o do mesmo assunto. */
  var _fpCss=false, FP_SVG='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">';
  var FP_ICO=[[/^(ano|vig|m[eê]s|data|semestre|quinzena|semana|per[ií]odo|dia)/i,'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18M8 2v4M16 2v4"/>'],
    [/^(unidade|filial|geo|estado|regional|base|site)/i,'<path d="M3 21h18M5 21V7l7-4 7 4v14"/><path d="M10 21v-6h4v6"/>'],
    [/^(projeto|canal|opera|tier|origem|segmento)/i,'<path d="M4 6h16M6 12h12M9 18h6"/>'],
    [/^(status|situa|prazo|ativo|etapa|faixa)/i,'<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>'],
    [/^(respons|usu[aá]rio|motorista|pessoa|dono|gestor|perfil)/i,'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'],
    [/^(placa|equip|ve[ií]c|modelo|marca|tipo|frota|chassi)/i,'<rect x="1" y="5" width="14" height="11" rx="1"/><path d="M15 9h4l3 3v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>'],
    [/^(conta|pacote|grupo|indicador|categoria|kpi|fato|causa|a[cç][aã]o|assunto|contrato|fornecedor|posto|sistema|combust|rc|oc|nf)/i,'<path d="M21 16V8l-9-5-9 5v8l9 5z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>']];
  var FP_FUNIL='<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>';
  function filtroPadrao(){
    if(window.innerWidth<=860) return;
    if(!_fpCss){ _fpCss=true; var st=d.createElement('style'); st.id='filtro-padrao-css';
      st.textContent='@media(min-width:861px){.top .filtros{gap:4px!important}'+
        '.top .ms-btn{display:flex!important;align-items:center!important;gap:7px!important;background:transparent!important;border:0!important;border-radius:7px!important;'+
        'padding:6px 10px!important;color:var(--txt2)!important;font-family:inherit!important;font-size:12.5px!important;font-weight:500!important;text-transform:none!important;'+
        'letter-spacing:normal!important;white-space:nowrap!important;height:auto!important;min-height:0!important;min-width:0!important;box-shadow:none!important;line-height:normal!important}'+
        '.top .ms-btn:hover,.top .ms-wrap.ativo .ms-btn{background:var(--hover)!important;color:var(--txt)!important}'+
        '.top .ms-btn>svg:first-child{display:inline-block;width:13px;height:13px;flex:0 0 13px}.top .ms-btn>svg:not(:first-child){display:none!important}'+
        '.top .ms-btn .ms-lbl{font-weight:500!important;color:inherit!important;font-size:inherit!important;text-transform:none!important;letter-spacing:normal!important}'+
        '.top .hfilter>label{display:none!important}}';
      (d.head||d.documentElement).appendChild(st); }
    d.querySelectorAll('.top .ms-btn').forEach(function(b){
      var fc=b.firstElementChild; if(fc&&fc.tagName.toLowerCase()==='svg') return;
      var nome=(b.textContent||'').replace(/\s+/g,' ').trim(), ico=FP_FUNIL;
      for(var i=0;i<FP_ICO.length;i++){ if(FP_ICO[i][0].test(nome)){ ico=FP_ICO[i][1]; break; } }
      b.insertAdjacentHTML('afterbegin',FP_SVG+ico+'</svg>');
    });
  }
  var _tcCss=false, _tcAgenda=0, _tcMexendo=false;
  function topoCabe(){
    if(window.innerWidth<=860) return;
    try{ filtroPadrao(); }catch(e){}
    if(!_tcCss){ _tcCss=true; var st=d.createElement('style'); st.id='topo-cabe-css';
      st.textContent='@media(min-width:861px){.top.tc{flex-wrap:nowrap!important;row-gap:0!important}'+
        '.top.tc .filtros{flex-wrap:nowrap!important;flex:0 0 auto!important;margin-left:auto!important;min-width:0;row-gap:0!important}.top.tc .tit-wrap,.top.tc>h1{flex:0 0 auto!important;min-width:0}'+
        '.top.tc .ms-wrap,.top.tc .hfilter,.top.tc>button,.top.tc .acoes{flex-shrink:0}'+
        /* o aperto mantém o desenho da Visão Financeira (ícone + nome, 12,5 px): primeiro só menos espaço (tc1, tc2);
           tirar o ícone (tc3) e a letra menor (tc4) só em tela estreita, quando nada mais cabe (Renan, 18/12/2026) */
        '.top.tc1 .ms-btn{padding-left:7px!important;padding-right:7px!important;gap:5px!important}.top.tc1 .filtros{gap:2px!important}'+
        '.top.tc2 .ms-btn{padding-left:5px!important;padding-right:5px!important;gap:4px!important}.top.tc2 .filtros{gap:0!important}'+
        '.top.tc3 .ms-btn>svg:first-child{display:none!important}'+
        '.top.tcs .tit-wrap{flex:0 1 auto!important}.top.tcs .tit-wrap>:not(h1):not(h2){overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}'+
        '.top.tc4 .ms-btn{font-size:11.5px!important;letter-spacing:0!important}}';
      (d.head||d.documentElement).appendChild(st); }
    _tcMexendo=true;
    try{ encaixa(); }catch(e){}
    d.querySelectorAll('.top').forEach(function(top){
      if(!top.offsetParent) return;
      var tit=top.querySelector('h1,h2'); if(!tit||!tit.offsetParent) return;
      var fil=top.querySelector('.filtros'), grupo=fil?[fil]:[].slice.call(top.querySelectorAll(':scope>.hfilter,:scope>.ms-wrap'));
      if(!grupo.length) return;
      var tw=tit.closest('.tit-wrap')||tit;
      top.classList.add('tc'); top.classList.remove('tc1','tc2','tc3','tc4','tcs');
      grupo.forEach(function(g){ g.style.zoom=''; }); tw.style.zoom=''; tw.style.minWidth='';
      if(tit.dataset.tcFs!=null){ tit.style.removeProperty('font-size'); if(tit.dataset.tcFs) tit.style.setProperty('font-size',tit.dataset.tcFs); delete tit.dataset.tcFs; }
      var larg=function(e){ var r=d.createRange(); r.selectNodeContents(e); return Math.ceil(r.getBoundingClientRect().width/(parseFloat(tw.style.zoom)||1))+2; };
      var cabe=function(){
        var tr=top.getBoundingClientRect(), cs=getComputedStyle(top), lim=tr.right-parseFloat(cs.paddingRight)+1;
        if(top.scrollWidth>top.clientWidth+1) return false;
        if(fil&&fil.scrollWidth>fil.clientWidth+1) return false;
        /* o texto do título (e do subtítulo) não pode passar por baixo dos filtros (Renan, 03/12/2026, print da unidade: "É sério que não adapta ao tamanho da tela?") */
        var rg=d.createRange(); rg.selectNodeContents(top.classList.contains('tcs')?tit:tw); var trt=rg.getBoundingClientRect(), fl=Infinity;
        grupo.forEach(function(g){ (g.matches('.filtros')?[].slice.call(g.children):[g]).forEach(function(e){ var r=e.getBoundingClientRect(); if(r.width&&r.left<fl) fl=r.left; }); });
        if(trt.width&&fl<Infinity&&trt.right>fl-8) return false;
        var itens=top.querySelectorAll('.ms-wrap,.hfilter,:scope>button,:scope>a,.acoes>*');
        for(var i=0;i<itens.length;i++){ var r=itens[i].getBoundingClientRect(); if(r.width&&(r.right>lim||r.left<tr.left-1)) return false; }
        return true; };
      var outros=[].slice.call(top.children).filter(function(e){ return e!==tw&&e!==tit&&grupo.indexOf(e)<0&&!e.classList.contains('tit-wrap'); });
      outros.forEach(function(e){ if(e.dataset.tcMt!=null){ e.style.marginTop=e.dataset.tcMt; delete e.dataset.tcMt; } });
      (function(){
        if(cabe()) return;
        /* 0º o título por cima dos filtros diminui a letra, até 5 px; se ainda não couber, segue a regra abaixo
           (Renan, 18/12/2026: "Quando o título sobrepor filtros, diminua até 5px. Se mesmo assim não couber, mantenha a regra atual") */
        var fs0=parseFloat(getComputedStyle(tit).fontSize)||0;
        if(fs0>12){ tit.dataset.tcFs=tit.style.fontSize||'';
          for(var px=1;px<=5;px++){ tit.style.setProperty('font-size',(fs0-px)+'px','important'); if(cabe()) return; } }
        /* 1º o subtítulo corta com reticências (o título fica inteiro); depois só menos espaço entre os filtros; depois o
           título um pouco menor. O filtro só perde o ícone e a letra no fim, em tela estreita (Renan, 18/12/2026, FCA com
           os filtros miúdos: "Cara, existe a porra de um padrão… Visão financeira é nosso padrão máximo") */
        top.classList.add('tcs'); tw.style.minWidth=larg(tit)+'px'; tw.title=(tw.textContent||'').replace(/\s+/g,' ').trim(); if(cabe()) return;
        top.classList.add('tc1'); if(cabe()) return;
        top.classList.add('tc2'); if(cabe()) return;
        for(var t=.95;t>=.8;t-=.05){ tw.style.zoom=t.toFixed(2); tw.style.minWidth=larg(tit)+'px'; if(cabe()) return; }
        top.classList.add('tc3'); if(cabe()) return;
        top.classList.add('tc4'); if(cabe()) return;
        for(var z=.95;z>=.7;z-=.05){ grupo.forEach(function(g){ g.style.zoom=z.toFixed(2); }); if(cabe()) return; }
        for(var t2=.75;t2>=.6;t2-=.05){ tw.style.zoom=t2.toFixed(2); tw.style.minWidth=larg(tit)+'px'; if(cabe()) return; }
        for(var z2=.65;z2>=.5;z2-=.05){ grupo.forEach(function(g){ g.style.zoom=z2.toFixed(2); }); if(cabe()) return; }
      })();
      /* o que fica ao lado dos filtros (tema, ações) no mesmo centro deles (Renan, 02/12/2026: "Quando tiver filtros, alinhado aos filtros") */
      var bt=[]; grupo.forEach(function(g){ (g.matches('.filtros')?[].slice.call(g.querySelectorAll('.ms-btn,.hfilter,button')):[g]).forEach(function(e){ if(e.closest('.ms-panel,.farol-panel,[class*="-panel"],[role="listbox"]')) return; var r=e.getBoundingClientRect(); if(r.height) bt.push(r); }); });
      if(!bt.length) return;
      var cy=(Math.min.apply(null,bt.map(function(r){return r.top;}))+Math.max.apply(null,bt.map(function(r){return r.bottom;})))/2;
      outros.forEach(function(e){ var r=e.getBoundingClientRect(); if(!r.height||r.height>60) return;
        var dlt=Math.round(cy-(r.top+r.bottom)/2); if(Math.abs(dlt)<2||Math.abs(dlt)>40) return;   /* menu de filtro aberto não puxa o tema para baixo (Renan, 05/12/2026: "Que merda é essa?") */
        e.dataset.tcMt=e.style.marginTop||''; e.style.marginTop=(parseFloat(getComputedStyle(e).marginTop)||0)+dlt+'px'; });
    });
    setTimeout(function(){ _tcMexendo=false; },0);
  }
  /* unidade no subtítulo embaixo do título = a sigla (Renan, 03/12/2026: "unidades quando aparecerem abaixo dos títulos podem ser siglas (no exemplo CGR)… em todos painéis") */
  var SUB_UNI=[['BLC','(?:BALNE[AÁ]RIO\\s+)?CAMBORI[UÚ]|ITAJA[IÍ](?:\\s+SC)?'],['CGR','CAMPO\\s+GRANDE(?:\\s+RJ)?|RIO\\s+DE\\s+JANEIRO'],['FLP','FLORIAN[OÓ]POLIS|FLORIPA|PALHO[CÇ]A'],
    ['GRL','GUARULHOS'],['NFR','NOVA\\s+FRIBURGO'],['PLT','PELOTAS'],['RON','RONDON[OÓ]POLIS'],['MCC','MACACU'],['PIR','PIRA[IÍÌ]'],['CBA','CUIAB[AÁ]'],['GOI','GOI[AÂ]NIA'],['ANH','ANHANGUERA']]
    .map(function(x){ return [x[0],new RegExp('(?<![\\p{L}])(?:(?:CDD|CDI|CD)\\s+)?(?:'+x[1]+')(?![\\p{L}])','giu')]; });
  function siglaSub(){ d.querySelectorAll('.tit-sub,#titSub').forEach(function(el){
    var w=d.createTreeWalker(el,4), ns=[], x; while((x=w.nextNode())) ns.push(x); ns.forEach(function(n){ var t=n.nodeValue, o=t; SUB_UNI.forEach(function(x){ t=t.replace(x[1],x[0]); }); if(t!==o) n.nodeValue=t; }); }); }
  /* nada transborda a própria caixa (Renan, 03/12/2026: "Isso deve valer pra todos painéis, tudo (tabela, card, texto, menu etc)").
     Número grande de card que não cabe encolhe a letra; tabela com célula estourando aperta em degraus:
     menos espaço → letra menor → cabeçalho em duas linhas e texto comprido com reticências (o inteiro na dica). */
  var _ecCss=false;
  function vazaX(e){ return e.clientWidth>0&&e.scrollWidth>e.clientWidth+1; }
  function encaixa(){
    if(!_ecCss){ _ecCss=true; var st=d.createElement('style'); st.id='encaixa-css';
      st.textContent='@media(min-width:861px){table.ec1>*>tr>th,table.ec1>*>tr>td{padding-left:5px!important;padding-right:5px!important}'+
        'table.ec2{font-size:10.5px!important}table.ec2>*>tr>th{font-size:9.5px!important;letter-spacing:0!important}'+
        'table.ec3>*>tr>th{white-space:normal!important;overflow-wrap:anywhere}table.ec3>*>tr>td{overflow:hidden!important;text-overflow:ellipsis!important}}';
      (d.head||d.documentElement).appendChild(st); }
    d.querySelectorAll('[data-ec-fs]').forEach(function(e){ e.style.fontSize=e.dataset.ecFs; delete e.dataset.ecFs; });
    d.querySelectorAll('.kv,.hval,.hn,.hv,.sval,.dkc .c>.v,.kpi b,[id^="k-"],[id^="h-"]').forEach(function(e){
      if(!e.offsetParent||e.children.length>3||!vazaX(e)) return; var s=getComputedStyle(e); if(/(hidden|clip|auto|scroll)/.test(s.overflowX)) return;
      var f=parseFloat(s.fontSize)||0; if(!f) return; e.dataset.ecFs=e.style.fontSize||'';
      for(var k=.94;k>=.6&&vazaX(e);k-=.06) e.style.fontSize=(f*k).toFixed(1)+'px'; });
    d.querySelectorAll('table').forEach(function(t){
      if(t.closest('.ms-panel,svg,.tree-wrap')) return; t.classList.remove('ec1','ec2','ec3');
      if(!t.offsetParent||t.dataset.ec==='0') return;
      var cel=[].slice.call(t.querySelectorAll(':scope>*>tr>th,:scope>*>tr>td')).slice(0,1500);
      var vaza=function(){ for(var i=0;i<cel.length;i++){ var c=cel[i]; if(!c.offsetParent||!vazaX(c)) continue; var s=getComputedStyle(c); if(s.overflowX==='visible'&&s.textOverflow!=='ellipsis') return true; } return false; };
      if(!vaza()) return; t.classList.add('ec1'); if(!vaza()) return; t.classList.add('ec2'); if(!vaza()) return;
      t.classList.add('ec3'); cel.forEach(function(c){ if(c.tagName==='TD'&&vazaX(c)&&!c.title) c.title=(c.textContent||'').trim(); }); });
  }
  function agendaTopo(){ if(_tcMexendo) return; clearTimeout(_tcAgenda); _tcAgenda=setTimeout(function(){ try{ siglaSub(); }catch(e){} try{ topoCabe(); }catch(e){} try{ latCabe(); }catch(e){} },60); }
  function start(){
    try{ agendaTopo(); new MutationObserver(agendaTopo).observe(d.documentElement,{childList:true,subtree:true,characterData:true});
      window.addEventListener('resize',agendaTopo); window.addEventListener('load',agendaTopo);
      if(d.fonts&&d.fonts.ready) d.fonts.ready.then(agendaTopo);
      if(window.ResizeObserver){ var _ro=new ResizeObserver(agendaTopo); var _obs=function(){ d.querySelectorAll('.top').forEach(function(t){ _ro.observe(t); }); }; _obs(); setTimeout(_obs,1500); } }catch(e){}
    carregaSiglas();
    try{ carregaLaranja(); }catch(e){} try{ carregaVao(); }catch(e){} try{ carregaCaixa(); }catch(e){}
    try{ carregaAssistente(); }catch(e){}
    try{ marcaFleet(); }catch(e){} try{ menuComoHub(); }catch(e){}
    try{ menuAzul(); }catch(e){}
    lockZoom();
    setupChartMobile();
    new MutationObserver(schedule).observe(d.documentElement,{childList:true,subtree:true});
    window.addEventListener('resize',schedule);
    window.addEventListener('orientationchange',schedule);
    schedule();
  }
  if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start);else start();
})();
