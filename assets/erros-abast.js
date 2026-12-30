/* ══════════════════════════════════════════════════════════════
   ERROS DE ABASTECIMENTO — o motor das regras (Renan, 29/12/2026: "criar
   uma visão para medir % de erro de abastecimento. Deve-se usar a lógica de
   capacidade de tanque, km/l muito baixo ou muito alto… colocou hodômetro
   110.000, e no próximo lançamento 109.000, ou 120.000").

   Entrada: os abastecimentos das APIs (tabela abast_api: Pró-Frotas, Gasola,
   SUMA), só DIESEL válido, e o cadastro da placa (modelo, ano, projeto).
   Cada abastecimento é conferido contra o anterior DA MESMA PLACA (os três
   sistemas juntos, em ordem de data) e contra o tanque do veículo.

   O TANQUE de cada placa (capacidade considerada):
     1. ficha do fabricante, nos modelos de tanque único conhecido (NOMINAL);
     2. senão, o histórico do modelo: o maior abastecimento habitual (P99 dos
        abastecimentos de todas as placas do modelo, arredondado para cima);
     3. placa que passa a abastecer, de forma repetida, acima do tanque do
        modelo = TANQUE MAIOR detectado, com a data do 1º abastecimento assim
        (tanque adicional ou tanque trocado); antes dessa data vale o modelo;
     4. placa sem modelo: o histórico da própria placa.

   O KM/L de referência é o histórico da placa (Σ km ÷ Σ litros dos trechos
   de 1 a 3.000 km); com menos de 5 abastecimentos, a mediana do modelo.

   OS QUATRO ERROS (um abastecimento com qualquer um deles conta 1 no %):
     seq    Hodômetro fora de sequência: menor que o do abastecimento
            anterior, ou igual ao anterior em outro dia. Quando o seguinte
            confirma o valor menor, o errado era o anterior (digitado acima
            do real) e é ele quem leva o erro.
     alto   Km/L muito alto: rodou mais do que o combustível que cabia no
            tanque permite (com o Km/L da placa 40% melhor que o histórico).
            Sem tanque conhecido, salto acima de 3.000 km. Quando o
            abastecimento seguinte confirma o hodômetro, não é erro de
            digitação: é LACUNA (abasteceu fora das APIs) e não conta.
     baixo  Km/L muito baixo: os litros não cabem no tanque, somando o que
            já tinha entrado e descontando o que o km rodado gastou (com o
            Km/L da placa 35% pior que o histórico).
     tanque Litros acima do tanque: o abastecimento sozinho passa da
            capacidade (10% de folga na ficha do fabricante, 25% no histórico).
   ══════════════════════════════════════════════════════════════ */
(function(G){
  const K_MELHOR=1.4, K_PIOR=0.65, TOL_FAB=1.10, TOL_HIST=1.25, SALTO=3000, KM_MAX_TRECHO=3000;
  const TIPOS=['seq','alto','baixo','tanque'];
  const NOME={seq:'Hodômetro inválido',alto:'Km/L muito alto',baixo:'Km/L muito baixo',tanque:'Litros acima do tanque'};
  const DICA={
    seq:'Hodômetro menor que o do abastecimento anterior da placa, ou repetido em outro dia.',
    alto:'Hodômetro saltou: rodou mais km do que o combustível que cabia no tanque permite. Todo salto conta como erro.',
    baixo:'Os litros não cabem no tanque, somando o que já tinha entrado e descontando o que o km rodado gastou.',
    tanque:'O abastecimento sozinho passa da capacidade do tanque do veículo.'};
  /* ficha do fabricante: só modelos de tanque único conhecido. Cavalos (Actros, FH, Meteor, TGX) saem com
     combinações de tanque diferentes por chassi e ficam pelo histórico. */
  const NOMINAL=[
    [/DELIVERY\s*EXPRESS/, 80],
    [/\b(9\.?170|11\.?180|13\.?180|13\.?160)\b/, 150],
    [/\b(17\.?190|17\.?230|18\.?210|18\.?310|23\.?230|24\.?280|26\.?260|30\.?280|30\.?320)\b/, 275],
    [/ATEGO\s*(1719|1726)|ATRON\s*1719/, 210],
    [/ATEGO\s*(2426|2430|3026|3030)/, 300],
    [/ACCELO/, 150],
    [/MASTER/, 105]
  ];
  const up=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ').trim();
  const nominalDe=m=>{ const t=up(m); if(!t) return null; for(const [re,l] of NOMINAL) if(re.test(t)) return l; return null; };
  const pct=(xs,p)=>{ if(!xs.length) return null; const s=xs.slice().sort((a,b)=>a-b); return s[Math.min(s.length-1,Math.floor(p*s.length))]; };
  const med=xs=>pct(xs,.5);
  const teto10=v=>Math.ceil(v/10)*10;
  const ehDiesel=p=>/DIESEL/.test(up(p));

  /* linhas: [{sistema,id_origem,item,data,dia,unidade,placa,produto,litros,hodometro,motorista}]
     cad: {placa:{modelo,ano,projeto}} */
  function calcula(linhas, cad){
    cad=cad||{};
    const P={};
    (linhas||[]).forEach(r=>{ if(!r||!r.placa||!ehDiesel(r.produto)||!(+r.litros>0)) return;
      (P[r.placa]=P[r.placa]||[]).push({sistema:r.sistema,id:r.id_origem,data:String(r.data||r.dia||''),dia:String(r.dia||'').slice(0,10),unidade:r.unidade||null,placa:r.placa,
        litros:+r.litros,h:+r.hodometro>0?+r.hodometro:null,motorista:r.motorista?up(r.motorista):null,err:[]}); });
    for(const pl in P) P[pl].sort((a,b)=>a.data<b.data?-1:a.data>b.data?1:String(a.id)<String(b.id)?-1:1);

    /* Km/L de referência */
    const kmlPl={}, porMod={}, modDe=pl=>(cad[pl]&&up(cad[pl].modelo))||'';
    for(const pl in P){ const a=P[pl]; let km=0,lit=0,n=0;
      for(let i=1;i<a.length;i++){ if(a[i].h==null||a[i-1].h==null) continue; const d=a[i].h-a[i-1].h; if(d>=1&&d<=KM_MAX_TRECHO){ km+=d; lit+=a[i].litros; n++; } }
      if(n>=5&&lit>0) kmlPl[pl]=km/lit;
      const m=modDe(pl); if(m){ const o=porMod[m]=porMod[m]||{l:[],k:[],pl:0}; o.pl++; a.forEach(f=>o.l.push(f.litros)); if(kmlPl[pl]) o.k.push(kmlPl[pl]); } }
    const kmlGeral=med(Object.values(kmlPl))||3;
    const kmlDe=pl=>kmlPl[pl]||(porMod[modDe(pl)]&&med(porMod[modDe(pl)].k))||kmlGeral;

    /* tanque do modelo e da placa */
    const tqMod={};
    for(const m in porMod){ const nom=nominalDe(m), o=porMod[m];
      tqMod[m]=nom?{cap:nom,fonte:'fabricante'}:(o.l.length>=30?{cap:teto10(pct(o.l,.99)),fonte:'modelo'}:null); }
    const tanques={};
    for(const pl in P){ const a=P[pl], m=modDe(pl), tm=m?tqMod[m]:null, ls=a.map(f=>f.litros);
      const t={placa:pl,modelo:(cad[pl]&&cad[pl].modelo)||null,ano:(cad[pl]&&cad[pl].ano)||null,projeto:(cad[pl]&&cad[pl].projeto)||null,unidade:a[a.length-1].unidade,
        abast:a.length,habitual:Math.round(pct(ls,.99)),capModelo:tm?tm.cap:null,fonteModelo:tm?tm.fonte:null,cap:tm?tm.cap:null,fonte:tm?tm.fonte:null,desde:null,nAcima:0,kml:kmlDe(pl),kmlProprio:!!kmlPl[pl]};
      if(tm){ const lim=tm.cap*(tm.fonte==='fabricante'?1.05:1.12), ac=a.filter(f=>f.litros>lim);
        if(ac.length>=5){ const i0=a.indexOf(ac[0]), desde=a.slice(i0); if(ac.length/desde.length>=0.2){ t.capMaior=teto10(pct(desde.map(f=>f.litros),.99)); t.desde=ac[0].dia; t.nAcima=ac.length; } } }
      else if(a.length>=10){ t.cap=teto10(pct(ls,.99)); t.fonte='placa'; }
      t.autonomia=t.cap?Math.round((t.capMaior||t.cap)*t.kml):null;
      tanques[pl]=t; }
    const capDe=(pl,dia)=>{ const t=tanques[pl]; if(!t) return null; if(t.capMaior&&dia>=t.desde) return {cap:t.capMaior,tol:TOL_HIST}; return t.cap?{cap:t.cap,tol:t.fonte==='fabricante'?TOL_FAB:TOL_HIST}:null; };

    /* a caminhada: hodômetro contra o anterior aceito e o tanque simulado (faixa lo…hi de litros no tanque) */
    const todos=[];
    for(const pl in P){ const a=P[pl], kml=kmlDe(pl); let ref=null, ant=null, lo=0, hi=null, capAnt=null;
      const prox=i=>{ for(let j=i+1;j<a.length;j++) if(a[j].h!=null) return a[j]; return null; };
      for(let i=0;i<a.length;i++){ const f=a[i], c=capDe(pl,f.dia), cap=c?c.cap:null, tol=c?c.tol:TOL_HIST; todos.push(f);
        if(cap!==capAnt){ hi=cap; if(cap) lo=Math.min(lo,cap); capAnt=cap; }      // tanque trocado: a faixa recomeça
        if(cap&&f.litros>cap*tol) f.err.push('tanque');
        const zera=()=>{ lo=0; hi=cap; };
        const entra=()=>{ lo=Math.min(lo+f.litros,cap?cap:Infinity); if(cap) hi=Math.min((hi==null?cap:hi)+f.litros,cap); };
        if(f.h==null){ f.err.push('seq'); f.motivo='sem hodômetro'; entra(); continue; }
        const aceita=()=>{ ant=ref; ref=f; };
        if(!ref){ ref=f; entra(); continue; }
        const d=f.h-ref.h, aut=cap?cap*kml*K_MELHOR:SALTO, n=prox(i);
        if(d<0){
          /* quem errou: este (digitou menor) ou o anterior (digitou acima do real)? Se o seguinte só fecha com este, foi o
             anterior; se fecha com os dois, vale a hipótese em que o Km/L dos trechos fica mais perto do da placa */
          let culpaAnt=false;
          if(n&&n.h>=f.h&&n.h-f.h<=Math.max(aut,SALTO/2)){
            if(!(n.h>=ref.h&&n.h-ref.h<=aut)) culpaAnt=true;
            else if(ant&&f.h>ant.h){ const custo=ps=>ps.reduce((x,p)=>x+(p[0]>0&&p[1]>0?Math.abs(Math.log(p[0]/p[1]/kml)):3),0);
              const A=custo([[ref.h-ant.h,ref.litros],[n.h-ref.h,f.litros+n.litros]]), B=custo([[f.h-ant.h,ref.litros+f.litros],[n.h-f.h,n.litros]]);
              culpaAnt=B<A*0.8; } }
          if(culpaAnt){
            if(ref.err.indexOf('seq')<0){ ref.err.push('seq'); ref.motivo='acima do real (o seguinte voltou)'; }
            ref=f; zera(); entra(); }
          else { f.err.push('seq'); f.motivo='menor que o anterior'; entra(); }      // o diesel entrou no tanque mesmo com o hodômetro errado
          continue; }
        /* quanto dava para rodar com o que estava no tanque */
        const disp=cap?(hi==null?cap:hi):null, alcance=cap?Math.max(disp,0)*kml*K_MELHOR+cap*0.10*kml:SALTO;
        if(d>alcance){
          /* salto de hodômetro é SEMPRE erro (Renan, 30/12/2026: "Isso é erro"). Quando o abastecimento seguinte continua
             do valor alto, a sequência passa a seguir dele (senão todos os seguintes sairiam como erro também). */
          f.err.push('alto'); f.km=d;
          if(n&&n.h>=f.h&&n.h-f.h<=aut){ f.salto=true; f.motivo='salto que o seguinte manteve'; aceita(); zera(); entra(); }
          else { f.motivo='salto que o seguinte não manteve'; entra(); }
          continue; }
        if(d===0&&f.dia!==ref.dia){ f.err.push('seq'); f.motivo='repetido em outro dia'; }
        f.km=d;
        if(cap){ const gastoMax=d/(kml*K_PIOR), gastoMin=d/(kml*K_MELHOR);
          lo=Math.max(0,lo-gastoMax); hi=Math.max(0,(hi==null?cap:hi)-gastoMin);
          if(lo+f.litros>cap*tol&&f.err.indexOf('tanque')<0) f.err.push('baixo');
          if(f.err.indexOf('baixo')>=0||f.err.indexOf('tanque')>=0){ aceita(); zera(); lo=Math.min(f.litros,cap); hi=cap; continue; } }
        aceita(); entra();
      } }
    return {abast:todos,tanques,TIPOS,NOME,DICA};
  }
  G.ErrosAbast={calcula,nominalDe,TIPOS,NOME,DICA,K_MELHOR,K_PIOR};
})(typeof window!=='undefined'?window:globalThis);
