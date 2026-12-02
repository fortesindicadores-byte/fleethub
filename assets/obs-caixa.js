/* ============================================================
   Caixa de Observações nos painéis (Renan, 02/12/2026: "Nos cenários, deve ter aquela caixa de observações igual da RPS").
   O mesmo desenho e o mesmo comportamento da caixa dos slides da RPM/RPS (assets/apres-slides.js): texto livre, linha que
   começa com "-" vira tópico e "1." vira item numerado enquanto se digita.
   Guarda na tabela obs_painel (scripts/obs-painel.sql), uma linha por chave (painel|visão|período); sem a tabela no banco,
   guarda neste navegador.
     ObsCaixa.monta(elemento, chave, {sb: () => cliente supabase, dica: 'texto pequeno ao lado do título'})
   ============================================================ */
(function(){
  if(window.ObsCaixa) return;
  var d=document;
  function esc(x){ return String(x==null?'':x).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  /* igual ao obsFmt do apres-slides.js */
  function fmt(t){
    if(!String(t||'').trim()) return '';
    return String(t||'').replace(/\r/g,'').split('\n').map(function(l){
      var m=l.match(/^(\s*[-•*–](?:\s+|(?=[A-Za-zÀ-ÿ])))(.*)$/); if(m) return '<div class="ob-l"><span class="ob-m"><span class="ob-raw">'+esc(m[1])+'</span></span><span class="ob-t">'+esc(m[2])+'</span></div>';
      m=l.match(/^(\s*\d{1,2}[.)])(\s*)(.*)$/); if(m&&(m[2]||/^[A-Za-zÀ-ÿ]/.test(m[3]))) return '<div class="ob-l n"><span class="ob-m n">'+esc(m[1].trim())+'<span class="ob-raw">'+esc(m[1].match(/^\s*/)[0]+m[2])+'</span></span><span class="ob-t">'+esc(m[3])+'</span></div>';
      return l.replace(//g,'').trim()?'<div class="ob-p">'+esc(l)+'</div>':'<div class="ob-v">'+esc(l)+'<br></div>';
    }).join('');
  }
  function le(c){ var L=[],cur=null,nl=function(){cur={t:''};L.push(cur);};
    var rec=function(n){ for(var k=n.firstChild;k;k=k.nextSibling){ if(k.nodeType===3){ if(!cur) nl(); cur.t+=k.data; } else if(k.nodeName==='BR'){ if(!cur) nl(); if(k.nextSibling) nl(); } else if(k.nodeType===1) rec(k); } };
    var bloco=false;
    for(var k=c.firstChild;k;k=k.nextSibling){
      if(k.nodeType===1&&/^(DIV|P)$/.test(k.nodeName)){ nl(); rec(k); bloco=true; }
      else if(k.nodeName==='BR'){ if(!cur) nl(); if(k.nextSibling) nl(); bloco=false; }
      else { if(!cur||bloco) nl(); if(k.nodeType===3) cur.t+=k.data; else rec(k); bloco=false; } }
    return L.map(function(x){ return x.t.replace(/ /g,' '); }).join('\n').replace(/\n+$/,''); }
  function redesenha(c,sel){ var t=le(c); c.innerHTML=fmt(t);
    var w=d.createTreeWalker(c,NodeFilter.SHOW_TEXT),n,i;
    while((n=w.nextNode())){ i=n.data.indexOf(''); if(i>=0){ n.data=n.data.slice(0,i)+n.data.slice(i+1); var nr=d.createRange(); nr.setStart(n,i); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); break; } } }
  function cursor(c){ var sel=window.getSelection(); if(!sel.rangeCount) return null; var r=sel.getRangeAt(0); if(!c.contains(r.startContainer)) return null; return {sel:sel,r:r}; }
  var alvo=function(e){ return e.target.closest&&e.target.closest('.obc-caixa'); };
  d.addEventListener('input',function(e){ var c=alvo(e); if(!c||e.isComposing) return;
    var k=cursor(c); if(k){ k.r.collapse(true); k.r.insertNode(d.createTextNode('')); redesenha(c,k.sel); }
    if(c._salva) c._salva(); },true);
  d.addEventListener('keydown',function(e){ var c=alvo(e); if(!c||e.isComposing) return;
    var k=cursor(c); if(!k) return;
    if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); k.r.deleteContents(); k.r.collapse(true); k.r.insertNode(d.createTextNode('\n')); redesenha(c,k.sel); if(c._salva) c._salva(); return; }
    if(e.key==='Backspace'&&k.r.collapsed){ var t=k.r.startContainer.nodeType===3?k.r.startContainer.parentNode:k.r.startContainer, ot=t.closest&&t.closest('.ob-t');
      if(!ot) return; var pre=d.createRange(); pre.selectNodeContents(ot); pre.setEnd(k.r.startContainer,k.r.startOffset); if(pre.toString().length) return;
      e.preventDefault(); var m=ot.parentNode.querySelector('.ob-m'); if(m) m.remove(); k.r.insertNode(d.createTextNode('')); redesenha(c,k.sel); if(c._salva) c._salva(); } });
  d.addEventListener('focusout',function(e){ var c=alvo(e); if(!c) return; c.innerHTML=fmt(le(c).replace(//g,'')); if(c._agora) c._agora(); });

  /* estilo (o da caixa dos slides, nas cores do painel) */
  var st=d.createElement('style');
  /* o desenho da caixa da RPS (versão final, sem card): título, a dica embaixo e a caixa tracejada, cantos retos */
  st.textContent='.obc{display:flex;flex-direction:column;min-height:140px;background:none;border:0;padding:0}'+
    '.obc-cab{display:flex;align-items:baseline;gap:10px}.obc-cab h3{margin:0;font-size:14px;font-weight:800;color:var(--dk-txt,var(--txt))}'+
    '.obc-st{margin-left:auto;font-size:10.5px;color:var(--dk-txt3,var(--txt3))}'+
    '.obc-dica{font-size:10.5px;font-weight:600;color:var(--dk-txt3,var(--txt3));margin-top:3px}.obc-dica:empty{display:none}'+
    '.obc-caixa{flex:1;min-height:0;overflow:auto;margin-top:12px;border:1.5px dashed rgba(15,23,42,.18);border-radius:0;padding:12px 14px;font-size:14px;line-height:1.6;color:var(--dk-txt,var(--txt));white-space:pre-wrap;outline:none}'+
    'body:not(.claro) .obc-caixa{border-color:rgba(255,255,255,.18)}'+
    '.obc-caixa:empty::before{content:attr(data-ph);color:var(--dk-txt3,var(--txt3));font-style:italic}'+
    '.obc-caixa .ob-l{position:relative;padding-left:1.25em}.obc-caixa .ob-l.n{padding-left:1.9em}.obc-caixa .ob-m{position:absolute;left:0;top:0;color:var(--laranja,#F97316);font-weight:800;white-space:nowrap}.obc-caixa .ob-m:not(.n)::before{content:"•"}.obc-caixa .ob-raw{font-size:0;white-space:pre}.obc-caixa .ob-t{white-space:pre-wrap}.obc-caixa .ob-p{white-space:pre-wrap}.obc-caixa .ob-v{min-height:.7em}';
  (d.head||d.documentElement).appendChild(st);

  var SEM_TABELA=false;
  function local(k,v){ try{ if(v===undefined) return localStorage.getItem('obs_'+k)||''; localStorage.setItem('obs_'+k,v); }catch(e){ return ''; } }
  function monta(el,chave,op){
    op=op||{}; if(!el) return;
    if(el._chave===chave) return; el._chave=chave;
    el.classList.add('obc');
    el.innerHTML='<div class="obc-cab"><h3>Observações</h3><span class="obc-st"></span></div><div class="obc-dica">'+esc(op.dica||'')+'</div>'+
      '<div class="obc-caixa" contenteditable="true" data-ph="Escreva aqui a leitura do cenário. Comece a linha com - para tópico ou 1. para numerar."></div>';
    var c=el.querySelector('.obc-caixa'), stEl=el.querySelector('.obc-st'), sb=op.sb&&op.sb();
    var ultimo=null, tmr=0;
    function grava(){
      tmr=0; var t=le(c).replace(//g,''); if(t===ultimo) return; ultimo=t;
      local(chave,t);
      if(!sb||SEM_TABELA){ stEl.textContent='Guardado neste navegador'; return; }
      stEl.textContent='Salvando…';
      sb.from('obs_painel').upsert({chave:chave,texto:t},{onConflict:'chave'}).then(function(r){
        if(el._chave!==chave) return;
        if(r.error){ if(/obs_painel|PGRST205|42P01/.test(r.error.message+r.error.code)){ SEM_TABELA=true; stEl.textContent='Guardado neste navegador'; }
          else stEl.textContent='Não salvou: '+r.error.message; return; }
        stEl.textContent='Salvo';
      });
    }
    c._salva=function(){ clearTimeout(tmr); tmr=setTimeout(grava,900); };
    c._agora=function(){ clearTimeout(tmr); grava(); };
    var poe=function(t){ ultimo=t; c.innerHTML=fmt(t); };
    el._texto=function(){ return le(c).replace(/\uE000/g,''); };
    el._poe=function(t){ c.innerHTML=fmt(t||''); c._agora(); };
    poe(local(chave));
    if(sb&&!SEM_TABELA) sb.from('obs_painel').select('texto,updated_at,updated_nome').eq('chave',chave).maybeSingle().then(function(r){
      if(el._chave!==chave||d.activeElement===c) return;
      if(r.error){ if(/obs_painel|PGRST205|42P01/.test(r.error.message+r.error.code)){ SEM_TABELA=true; stEl.textContent='Guardado neste navegador'; } return; }
      if(r.data){ poe(r.data.texto||''); local(chave,r.data.texto||'');
        var q=r.data.updated_at?new Date(r.data.updated_at):null;
        stEl.textContent=q?'Salvo em '+q.toLocaleDateString('pt-BR')+' '+q.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+(r.data.updated_nome?' por '+r.data.updated_nome:''):''; }
    });
  }
  /* texto da caixa e trocar o texto (grava em seguida): o Forecast leva o texto junto do cenário salvo */
  function texto(el){ return el&&el._texto?el._texto():''; }
  function poe(el,t){ if(el&&el._poe) el._poe(t); }
  window.ObsCaixa={monta:monta,fmt:fmt,texto:texto,poe:poe};
})();
