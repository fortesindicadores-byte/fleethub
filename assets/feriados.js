/* Feriados nacionais (Renan, 28/12/2026: "Feriados não podem contar!!!!! Nem domingos!!!").
   Dia útil do portal = segunda a sexta, fora feriado nacional. Usado onde se conta dia de preenchimento
   (Aderência da Indisponibilidade e Aderência ao Processo).
   Lista: 01/01 · Sexta-feira Santa · 21/04 · 01/05 · 07/09 · 12/10 · 02/11 · 15/11 · 20/11 · 25/12.
   Carnaval, Corpus Christi e feriado estadual/municipal não entram (não são feriado nacional). */
(function(G){
  var FIXOS=['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25'];
  var memo={};
  function p2(n){return (n<10?'0':'')+n;}
  // domingo de Páscoa (algoritmo de Meeus/Jones/Butcher)
  function pascoa(a){
    var x=a%19,b=Math.floor(a/100),c=a%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),
        g=Math.floor((b-f+1)/3),h=(19*x+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,
        l=(32+2*e+2*i-h-k)%7,m=Math.floor((x+11*h+22*l)/451),
        mes=Math.floor((h+l-7*m+114)/31),dia=((h+l-7*m+114)%31)+1;
    return new Date(Date.UTC(a,mes-1,dia));
  }
  function doAno(a){
    if(memo[a]) return memo[a];
    var s={}; FIXOS.forEach(function(x){s[a+'-'+x]=1;});
    var sx=pascoa(a); sx.setUTCDate(sx.getUTCDate()-2);            // Sexta-feira Santa
    s[sx.getUTCFullYear()+'-'+p2(sx.getUTCMonth()+1)+'-'+p2(sx.getUTCDate())]=1;
    return memo[a]=s;
  }
  function eh(iso){ iso=String(iso||'').slice(0,10); var a=+iso.slice(0,4); return !!(a&&doAno(a)[iso]); }
  // dia útil: segunda a sexta e não feriado (iso = AAAA-MM-DD)
  function util(iso){ iso=String(iso||'').slice(0,10); var w=new Date(iso+'T12:00:00Z').getUTCDay(); return w>=1&&w<=5&&!eh(iso); }
  G.Feriados={eh:eh,util:util,doAno:function(a){return Object.keys(doAno(a)).sort();}};
})(typeof window!=='undefined'?window:globalThis);
