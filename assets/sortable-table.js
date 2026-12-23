// ============================================================
// Sortable tables — clique no cabeçalho para ordenar por qualquer coluna.
// Roda automaticamente em TODAS as <table> da página (exceto as que já
// têm sort próprio — th com onclick ou class="sortable" — ou que tenham
// o atributo data-no-sort na <table>).
//
// Sobrevive a re-render: cada painel troca thead/tbody via innerHTML ao
// atualizar dados/filtros/toggles — um MutationObserver por tabela
// reconecta os cabeçalhos e reaplica a ordenação ativa automaticamente.
// ============================================================
(function(){
  'use strict';

  const MESES = {jan:0,fev:1,mar:2,abr:3,mai:4,jun:5,jul:6,ago:7,set:8,out:9,nov:10,dez:11};

  function normTxt(s){
    return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  }

  // devolve {type:'num'|'date'|'str', value} ou {type:'str', value:null} p/ vazio
  function parseKey(raw){
    let s = String(raw==null?'':raw).trim();
    if(!s || s==='—' || s==='-' || s==='–' || /^sem dados$/i.test(s)) return {type:'str', value:null};

    // data dd/mm/yyyy ou dd/mm/yy, com ou sem a hora ("23/12/2026 09:15", "23/12 09:15")
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[ ,]+(\d{1,2}):(\d{2})(?::\d{2})?)?$/);
    if(m){
      let y = +m[3]; if(y < 100) y += 2000;
      const d = new Date(y, +m[2]-1, +m[1], +(m[4]||0), +(m[5]||0));
      if(!isNaN(d)) return {type:'date', value:d.getTime()};
    }
    // posição do ranking: 1º, 2º…
    m = s.match(/^(\d+)[ºª°]$/);
    if(m) return {type:'num', value:+m[1]};
    // mês/ano tipo "jun/26", "Jun/2026"
    m = s.match(/^([a-zçã]{3})[a-zçã]*\/(\d{2,4})$/i);
    if(m && MESES[normTxt(m[1]).slice(0,3)]!=null){
      let y = +m[2]; if(y < 100) y += 2000;
      return {type:'date', value:new Date(y, MESES[normTxt(m[1]).slice(0,3)], 1).getTime()};
    }
    // mm/yyyy
    m = s.match(/^(\d{1,2})\/(\d{4})$/);
    if(m) return {type:'date', value:new Date(+m[2], +m[1]-1, 1).getTime()};

    // número (aceita R$, %, pp, anos/dias, ▲▼, parênteses p/ negativo)
    let t = s.replace(/^[▲▼\s]+/,'').replace(/^R\$\s*/i,'').trim();
    t = t.replace(/\s*(pp|anos?|dias?|km\/l|km|(?<!mi)l|%)\s*$/i,'').trim();
    t = t.replace(/^\u2212/,'-');                       // sinal de menos tipográfico
    const neg = /^-/.test(t) || /^\(.*\)$/.test(t);
    t = t.replace(/^[-+]\s*/,'').replace(/^\(|\)$/g,'').trim();
    let num = null;
    // número abreviado do portal: 158.10k · 468k · 1,25 mi · 1.09 mi · 2 bi
    // (bug real, 11/12/2026: "158.10k" virava texto e a coluna Δ BRL ordenava
    // misturando número e texto). Com sufixo, ponto ou vírgula é decimal.
    const ab = t.match(/^(\d+(?:[.,]\d+)?)\s*(k|mil|mi|bi)$/i);
    if(ab){
      const mult = {k:1e3, mil:1e3, mi:1e6, bi:1e9}[ab[2].toLowerCase()];
      num = parseFloat(ab[1].replace(',','.')) * mult;
    }
    else if(/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) num = parseFloat(t.replace(/\./g,'').replace(',','.'));
    else if(/^\d+,\d+$/.test(t)) num = parseFloat(t.replace(',','.'));
    else if(/^\d{1,3}(\.\d{3})+$/.test(t)) num = parseFloat(t.replace(/\./g,''));
    else if(/^\d+\.\d{1,2}$/.test(t)) num = parseFloat(t);
    else if(/^\d+$/.test(t)) num = parseFloat(t);
    if(num!=null && isFinite(num)) return {type:'num', value: neg ? -num : num};

    return {type:'str', value: normTxt(s)};
  }

  function compareForSort(a,b,dir){
    const aNull = a.value==null, bNull = b.value==null;
    if(aNull && bNull) return 0;
    if(aNull) return 1;    // vazio sempre por último, nas duas direções
    if(bNull) return -1;
    let c;
    if(a.type==='num' && b.type==='num') c = a.value - b.value;
    else if(a.type==='date' && b.type==='date') c = a.value - b.value;
    else c = String(a.value).localeCompare(String(b.value), 'pt-BR', {sensitivity:'base', numeric:true});
    return c * dir;
  }

  // grade de um grupo de linhas: para cada linha, a célula que ocupa cada coluna (respeita rowspan e colspan)
  function grade(rows){
    const g = [];
    Array.from(rows).forEach((tr,i)=>{
      g[i] = g[i] || [];
      let c = 0;
      Array.from(tr.cells).forEach(cel=>{
        while(g[i][c]) c++;
        const rs = cel.rowSpan||1, cs = cel.colSpan||1;
        for(let y=0;y<rs && i+y<rows.length;y++){ g[i+y] = g[i+y] || []; for(let x=0;x<cs;x++) g[i+y][c+x] = cel; }
        c += cs;
      });
    });
    return g;
  }

  function headerColIndex(th){
    const thead = th.closest('thead');
    if(thead && thead.rows.length>1){
      const g = grade(thead.rows), i = (g[g.length-1]||[]).indexOf(th);
      if(i>=0) return i;
    }
    let idx = 0, sib = th.previousElementSibling;
    while(sib){ idx += parseInt(sib.getAttribute('colspan')||'1',10); sib = sib.previousElementSibling; }
    return idx;
  }

  // todo <th> que chega à última linha do cabeçalho: inclui o que vem de cima com rowspan (Unid. e Projeto sobre os meses)
  function headerCells(table){
    const hr = getHeaderRow(table); if(!hr) return [];
    if(table.tHead && table.tHead.rows.length>1){
      const g = grade(table.tHead.rows), ult = g[g.length-1]||[];
      return Array.from(new Set(ult)).filter(c=>c && c.tagName==='TH');
    }
    return Array.from(hr.children).filter(c=>c.tagName==='TH');
  }

  // linha de cabeçalho "de verdade": última <tr> do <thead>, ou — se não
  // houver <thead> — a 1ª linha do corpo, caso ela só tenha <th>.
  function getHeaderRow(table){
    if(table.tHead){
      const trs = table.tHead.rows;
      return trs.length ? trs[trs.length-1] : null;
    }
    const tbody = table.tBodies[0];
    if(tbody && tbody.rows.length){
      const first = tbody.rows[0];
      if(first.querySelector('th') && !first.querySelector('td')) return first;
    }
    return null;
  }

  function isExcludedRow(tr){
    if(/\btotal\b|\bsubtotal\b/i.test(tr.className)) return true;
    const cells = tr.children;
    if(cells.length===1 && cells[0].hasAttribute('colspan')) return true; // placeholder "Sem dados"
    return false;
  }

  function chaveDe(cell){
    return parseKey(cell ? (cell.dataset && cell.dataset.sort!=null ? cell.dataset.sort : cell.textContent) : '');
  }

  // tabela em blocos (FCA: um <tbody class="fg"> por fato, com células mescladas): o BLOCO anda inteiro.
  // A chave do bloco é o menor valor da coluna (crescente) ou o maior (decrescente) entre as linhas dele.
  function emBlocos(table){
    const bs = Array.from(table.tBodies);
    return bs.length>0 && bs.every(b=>b.classList.contains('fg'));
  }
  function applySortBlocos(table, colIdx, dir){
    const bs = Array.from(table.tBodies).map(b=>{
      const cels = Array.from(new Set(grade(b.rows).map(l=>l[colIdx]).filter(Boolean)));
      const ks = cels.map(chaveDe).sort((x,y)=>compareForSort(x,y,dir));
      return {b, key: ks[0] || {type:'str', value:null}};
    });
    bs.sort((x,y)=>compareForSort(x.key,y.key,dir));
    table.__stSorting = true;
    const frag = document.createDocumentFragment();
    bs.forEach(x=>frag.appendChild(x.b));
    table.appendChild(frag);
    queueMicrotask(()=>{ table.__stSorting = false; });
  }

  function applySort(table, colIdx, dir){
    if(emBlocos(table)) return applySortBlocos(table, colIdx, dir);
    const tbody = table.tBodies[table.tBodies.length-1];
    if(!tbody) return;
    const headerRow = getHeaderRow(table);
    const allRows = Array.from(tbody.rows);
    const skip = new Set();
    allRows.forEach(r=>{ if(r===headerRow || isExcludedRow(r)) skip.add(r); });
    const totalRows = allRows.filter(r=>skip.has(r) && r!==headerRow && /\btotal\b|\bsubtotal\b/i.test(r.className));
    const placeholderRows = allRows.filter(r=>skip.has(r) && r!==headerRow && !/\btotal\b|\bsubtotal\b/i.test(r.className));
    const dataRows = allRows.filter(r=>!skip.has(r));

    // data-sort na célula manda no lugar do texto: serve para colunas cujo
    // rótulo não ordena sozinho — "Vencida · 12d" (ordena por dias de atraso)
    // ou um chip de etapa (ordena pelo fluxo, não pelo alfabeto).
    const ordena = rs => rs.map(r=>({r, key: chaveDe(r.children[colIdx])}))
      .sort((a,b)=>compareForSort(a.key,b.key,dir)).map(x=>x.r);

    table.__stSorting = true;
    const frag = document.createDocumentFragment();
    // linha de título no meio do corpo (mês, área): ordena DENTRO de cada grupo, sem tirar o título do lugar
    const primeira = allRows.find(r=>r!==headerRow);
    if(dataRows.length && placeholderRows.length && primeira===placeholderRows[0]){
      let grp = [];
      const solta = ()=>{ ordena(grp).forEach(r=>frag.appendChild(r)); grp = []; };
      allRows.forEach(r=>{
        if(r===headerRow || totalRows.includes(r)) return;
        if(placeholderRows.includes(r)){ solta(); frag.appendChild(r); } else grp.push(r);
      });
      solta();
    } else {
      ordena(dataRows).forEach(r=>frag.appendChild(r));
      placeholderRows.forEach(r=>frag.appendChild(r));
    }
    totalRows.forEach(r=>frag.appendChild(r));
    tbody.appendChild(frag);
    queueMicrotask(()=>{ table.__stSorting = false; });
  }

  // A ordem escolhida sobrevive quando o painel recria a <table> inteira (salvar uma ação, trocar filtro):
  // fica guardada pela assinatura dela (id + rótulos do cabeçalho + posição entre as iguais).
  const GUARDA = {};
  function assinatura(table){
    const de = t => (t.id||'')+'|'+headerCells(t).map(c=>c.textContent.trim()).join('|');
    const s = de(table);
    const iguais = Array.from(document.querySelectorAll('table')).filter(t=>t===table || (t.className===table.className && de(t)===s));
    return s+'#'+iguais.indexOf(table);
  }

  function clearActive(table, exceptTh){
    headerCells(table).forEach(c=>{
      if(c!==exceptTh) c.classList.remove('st-active','st-asc','st-desc');
    });
  }

  function onHeaderClick(table, th){
    const wasAsc = th.classList.contains('st-active') && th.classList.contains('st-asc');
    const dir = wasAsc ? -1 : 1;
    clearActive(table, th);
    th.classList.add('st-active');
    th.classList.toggle('st-asc', dir===1);
    th.classList.toggle('st-desc', dir===-1);
    const colIdx = headerColIndex(th);
    table.__stActive = {colIdx, dir, text: th.textContent.trim()};
    GUARDA[assinatura(table)] = {colIdx, dir};
    applySort(table, colIdx, dir);
  }

  function wireHeader(table, th){
    if(th.dataset.stWired) return;
    if(th.hasAttribute('onclick') || th.classList.contains('sortable')) return; // já tem sort próprio
    if(parseInt(th.getAttribute('colspan')||'1',10) > 1) return; // não mapeia 1:1 pra uma coluna
    if(!th.textContent.trim()) return; // coluna de ação/ícone sem rótulo
    th.dataset.stWired = '1';
    th.classList.add('st-th');
    th.addEventListener('click', ()=>onHeaderClick(table, th));
  }

  /* ── CABEÇALHO ALINHADO COM O CONTEÚDO (Renan, cobrado várias vezes) ──
     A casca alinha todo `th` a um lado só, mas cada coluna alinha o seu
     conteúdo do jeito dela — texto à esquerda, número à direita — e o rótulo
     fica solto do dado, dando a impressão de coluna torta. Em vez de acertar
     tabela por tabela (dezenas de páginas, e cada tela nova repetindo o erro),
     o alinhamento do cabeçalho SEGUE o da própria coluna: o `th` copia o
     text-align das células dela. Roda em toda tabela, inclusive nas que têm
     sort próprio, e refaz depois de cada re-render.

     COLSPAN NÃO PODE FAZER A FUNÇÃO DESISTIR (bug real, 04/09/2026): a versão
     anterior abortava a tabela inteira quando QUALQUER th tinha colspan — e é
     exatamente o caso das tabelas do portal, que agrupam colunas no cabeçalho
     e têm linhas de total/seção com célula esticada. Resultado: a correção
     nunca chegava onde mais aparecia. Agora as colunas são contadas com o
     colspan; th agrupador (colspan > 1) fica como está, porque cobre colunas
     de alinhamentos diferentes, e os demais seguem a coluna que ocupam.    */
  function mapaColunas(row){
    // devolve, para cada coluna real, a célula que a ocupa
    const out = [];
    for(const cel of row.cells){
      const n = parseInt(cel.getAttribute('colspan')||'1',10) || 1;
      for(let i=0;i<n;i++) out.push({cel, span:n});
    }
    return out;
  }
  function alinhaCabecalhos(table){
    const hr = getHeaderRow(table); if(!hr) return;
    const tb = table.tBodies && table.tBodies[0]; if(!tb || !tb.rows.length) return;
    const cols = mapaColunas(hr);
    if(!cols.length) return;
    const corpo = Array.from(tb.rows).map(mapaColunas).filter(m=>m.length===cols.length);
    if(!corpo.length) return;
    const amostra = corpo.slice(0, 8);
    const vistos = new Set();
    const dirDaColuna = (i)=>{
      const votos = {};
      for(const linha of amostra){
        const alvo = linha[i]; if(!alvo || alvo.span > 1) continue;   // célula esticada não vota
        const ta = getComputedStyle(alvo.cel).textAlign;
        const dir = (ta==='right'||ta==='end') ? 'right' : (ta==='center' ? 'center' : 'left');
        votos[dir] = (votos[dir]||0) + 1;
      }
      return Object.keys(votos).sort((a,b)=>votos[b]-votos[a])[0] || null;
    };
    cols.forEach((c, i)=>{
      const th = c.cel;
      if(th.tagName!=='TH') return;
      if(vistos.has(th)) return; vistos.add(th);
      /* Agrupador (colspan > 1) só é alinhado quando TODAS as colunas que ele
         cobre concordam — "Conta" sobre duas colunas de texto vai para a
         esquerda; um agrupador sobre texto + número fica onde está, porque
         não existe lado certo para ele. */
      const dirs = [];
      for(let k = i; k < i + c.span; k++){ const d = dirDaColuna(k); if(d) dirs.push(d); }
      if(!dirs.length) return;
      const dir = dirs.every(d=>d===dirs[0]) ? dirs[0] : null;
      if(!dir || th.dataset.stAlin===dir) return;
      th.dataset.stAlin = dir;
      th.style.textAlign = dir;
    });
  }

  function initTable(table){
    alinhaCabecalhos(table);                        // vale mesmo com data-no-sort
    if(table.dataset.noSort!=null){ observaAlinhamento(table); return; }
    /* O OBSERVADOR É INSTALADO ANTES DE OLHAR O CABEÇALHO (bug real,
       04/09/2026). Painel que monta a tabela só depois de responder o banco tem
       a <table> VAZIA no boot: o `return` por falta de header saía sem observar
       nada, e quando o thead chegava não havia mais quem religasse os cliques —
       a tabela nascia sem ordenação, calada. O observador do <body> também não
       pegava, porque `innerHTML` acrescenta thead/tbody, não uma <table> nova.
       Instalado primeiro, ele mesmo faz o wire assim que o cabeçalho aparece. */
    if(!table.__stObserved){
      table.__stObserved = true;
      const obs = new MutationObserver(()=>{
        if(table.__stSorting) return;
        alinhaCabecalhos(table);
        headerCells(table).forEach(th=>wireHeader(table, th));
        if(table.__stActive){
          const cells = headerCells(table);
          let target = cells.find(c=>headerColIndex(c)===table.__stActive.colIdx);
          if(!target || target.textContent.trim()!==table.__stActive.text){
            target = cells.find(c=>c.textContent.trim()===table.__stActive.text);
          }
          if(target){
            clearActive(table, target);
            target.classList.add('st-active', table.__stActive.dir===1?'st-asc':'st-desc');
            applySort(table, headerColIndex(target), table.__stActive.dir);
          } else {
            table.__stActive = null;
          }
        }
      });
      obs.observe(table, {childList:true, subtree:true});
    }
    const headerRow = getHeaderRow(table);
    if(!headerRow) return;                // sem cabeçalho ainda: o observador religa
    table.classList.add('st-enabled');
    headerCells(table).forEach(th=>wireHeader(table, th));
    if(!table.__stActive && Object.keys(GUARDA).length){
      const g = GUARDA[assinatura(table)];
      const th = g && headerCells(table).find(c=>headerColIndex(c)===g.colIdx);
      if(th && th.dataset.stWired){
        table.__stActive = {colIdx:g.colIdx, dir:g.dir, text:th.textContent.trim()};
        th.classList.add('st-active', g.dir===1?'st-asc':'st-desc');
        applySort(table, g.colIdx, g.dir);
      }
    }
  }

  // volta à ordem do painel (quem arrasta linhas à mão chama antes de redesenhar)
  function limpa(table){
    if(!table) return;
    delete GUARDA[assinatura(table)];
    table.__stActive = null;
    clearActive(table, null);
  }

  // tabela sem sort também precisa realinhar depois do re-render
  function observaAlinhamento(table){
    if(table.__stAlinObs) return;
    table.__stAlinObs = true;
    new MutationObserver(()=>alinhaCabecalhos(table)).observe(table, {childList:true, subtree:true});
  }

  function scan(root){
    (root||document).querySelectorAll('table').forEach(initTable);
  }

  const style = document.createElement('style');
  style.textContent = `
    .st-th{cursor:pointer;user-select:none;}
    .st-th::after{content:'';font-size:.82em;opacity:0;transition:opacity .12s;}
    .st-th:hover::after{content:'↕';margin-left:5px;opacity:.45;}
    .st-th.st-active::after{margin-left:5px;opacity:1;color:#F97316;}
    .st-th.st-active.st-asc::after{content:'▲';}
    .st-th.st-active.st-desc::after{content:'▼';}
  `;
  document.head.appendChild(style);

  function boot(){
    scan(document);
    const bodyObs = new MutationObserver(muts=>{
      for(const m of muts){
        m.addedNodes.forEach(n=>{
          if(n.nodeType!==1) return;
          if(n.tagName==='TABLE') initTable(n);
          else if(n.querySelectorAll) n.querySelectorAll('table').forEach(initTable);
        });
      }
    });
    bodyObs.observe(document.body, {childList:true, subtree:true});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.SortableTables = { scan, limpa };
})();
