// ============================================================
// gviz-cache — NENHUM PAINEL LÊ O GOOGLE SHEETS (Renan, 18/09/2026:
// "NÃO QUERO MAIS A MERDA DE NENHUM PAINEL LENDO DO GOOGLE SHEETS!!!")
//
// Intercepta TODO pedido ao gviz do Google Sheets — fetch e JSONP — e responde
// a partir do BANCO: as tabelas sh_<slug> que o robô do Sheets (sheets-robot)
// mantém no Supabase, uma por aba, com as linhas tipadas. O payload do gviz é
// RECONSTRUÍDO a partir delas (cols com label/type, rows com {v}), então o
// painel recebe exatamente o que receberia do Google e não precisa mudar uma
// linha. A conferência de que a reconstrução é idêntica ao gviz, célula a
// célula, é o workflow Sheets Gviz Check (scripts/sheets-gviz-check.mjs).
//
// Ordem de resposta:
//   1. BANCO   — sh_<slug> (a aba em tabela; é a fonte oficial)
//   2. SNAPSHOT — gviz_snapshot (a foto crua do gviz-robot), só se a aba ainda
//                 não tem tabela ou a leitura do banco falhou
//   3. GOOGLE  — só se nem o snapshot existir. É o caminho que NÃO deveria
//                 acontecer: fica contado em GvizCache.google e no console.
//
// Não há mais a janela de 15s: o botão "Atualizar dados" e os setInterval
// também leem do banco. O dado do banco é o da última carga do robô (de hora
// em hora) — quem colou agora na aba usa "Atualizar agora" no hub.
//
// window.GvizCache.fontes[chave] diz de onde cada aba veio nesta página.
// ============================================================
(function () {
  'use strict';
  var SUPA = 'https://lozwipoeacpvplgkrxkq.supabase.co';
  var KEY = 'sb_publishable_ggKEEebc5zjgQDVsF92Upw_6uoLmKe9';
  var MAX_IDADE = 12 * 60 * 60 * 1000;   // idade máxima do SNAPSHOT (o banco não tem teto)
  // Pedimos até PAG_MAX linhas por leitura; o PostgREST devolve no máximo o
  // "Max rows" da API do projeto (1.000 por padrão) e a página se adapta ao que
  // voltou. Com o Max rows em 10.000 a Visão Financeira cai de 36 leituras
  // para 4 — sem mexer aqui de novo (24/09/2026, o banco caiu sob leitura).
  var PAG_MAX = 10000;
  var fetchOrig = window.fetch ? window.fetch.bind(window) : null;
  // MEMÓRIA DA PÁGINA-MÃE (Check de Metas): cada slide abre o painel num
  // iframe novo e relia o banco inteiro — 46 slides eram ~mil leituras de
  // tabela grande em vinte minutos, e foi durante isso que o Nano parou de
  // responder (24/09/2026). A mãe expõe window.__gvizMem = {} e os iframes,
  // na mesma origem, guardam e reaproveitam ali tudo que já leram: as abas
  // reconstruídas (por chave gviz) e os GETs ao REST (por URL + cabeçalhos).
  var MEM = (function () {
    try { var p = window.parent; if (p && p !== window && p.__gvizMem && typeof p.__gvizMem === 'object') return p.__gvizMem; } catch (e) { /* origem diferente */ }
    return null;
  })();
  function memConta(campo) { if (!MEM) return; MEM.__n = MEM.__n || { hit: 0, miss: 0 }; MEM.__n[campo]++; }

  // NO DECK, O PAINEL NÃO ABRE DO PRÓPRIO CACHE DO NAVEGADOR (Renan, 22/10/2026: o
  // slide R$/Km Pacotes Frota saiu com R$/km 15× maior em set/26). Os painéis pintam o
  // cache do localStorage na hora e relêem em segundo plano; o Check de Metas fotografa
  // quando a tela para de mudar — o cache — e fecha o iframe antes da releitura. Um cache
  // de antes de set/26 entrar na Dispersão trazia o custo de setembro com o km só da
  // Seara. Dentro do deck, as chaves de cache dos painéis voltam vazias e cada painel lê
  // o dado do momento (o banco é lido uma vez só, pela memória da mãe).
  // E NÃO GRAVA O SEU CACHE (07/11/2026, o app do celular): o localStorage é um só por origem
  // (5 MB no telefone), e os painéis abertos no iframe do app o enchiam com os próprios caches
  // (a DRE inteira, o Scorecard, o balanço); o setItem vira no-op para as mesmas chaves.
  var CACHE_PAINEL = /^(bi_cache_|bipneus_cache|pm_cache_|fca_cache|sc_|re_|bm_banco_|cc_frota_)/;
  if (MEM) {
    try {
      var giOrig = Storage.prototype.getItem, siOrig = Storage.prototype.setItem;
      Storage.prototype.getItem = function (k) {
        if (this === window.localStorage && CACHE_PAINEL.test(String(k))) return null;
        return giOrig.call(this, k);
      };
      Storage.prototype.setItem = function (k, v) {
        if (this === window.localStorage && CACHE_PAINEL.test(String(k))) return;
        return siOrig.call(this, k, v);
      };
    } catch (e) { /* sem Storage: nada a fazer */ }
  }

  // ── reconstrução do payload gviz a partir das linhas tipadas ────────────
  // Exposta em window.GvizRebuild porque o Sheets Gviz Check roda ESTE mesmo
  // código em node:vm contra o banco real — conferir com outra cópia mediria
  // a diferença entre duas cópias, não entre o banco e o gviz.
  function letra(i) { var s = ''; i = i + 1; while (i > 0) { var r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; }
  function cel(v, tipo) {
    if (v == null || v === '') return null;
    var m;
    if (tipo === 'date') {
      m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (!m) return null;
      return { v: 'Date(' + (+m[1]) + ',' + (+m[2] - 1) + ',' + (+m[3]) + ')', f: m[3] + '/' + m[2] + '/' + m[1] };
    }
    if (tipo === 'datetime') {
      m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/);
      if (!m) return null;
      return { v: 'Date(' + (+m[1]) + ',' + (+m[2] - 1) + ',' + (+m[3]) + ',' + (+m[4]) + ',' + (+m[5]) + ',' + (+m[6]) + ')',
               f: m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5] + ':' + m[6] };
    }
    if (tipo === 'timeofday') { var p = String(v).split(':').map(Number); return { v: [p[0] || 0, p[1] || 0, p[2] || 0, 0] }; }
    if (tipo === 'number') { var n = typeof v === 'number' ? v : +v; return isFinite(n) ? { v: n } : null; }
    if (tipo === 'boolean') return { v: v === true || v === 'true' };
    return { v: String(v) };
  }
  // colunas = sh_base.colunas [{i,label,col,tipo}] · linhas = as linhas de sh_<slug>, em ordem
  function tabela(colunas, linhas) {
    var cols = colunas.slice().sort(function (a, b) { return a.i - b.i; });
    return {
      cols: cols.map(function (c) { return { id: letra(c.i), label: c.label || '', type: c.tipo || 'string' }; }),
      rows: linhas.map(function (l) { return { c: cols.map(function (c) { return cel(l[c.col], c.tipo); }) }; })
    };
  }
  function payload(colunas, linhas) { return { version: '0.6', reqId: '0', status: 'ok', sig: 'banco', table: tabela(colunas, linhas) }; }
  // o prefixo tem 47 caracteres, como o do Google — há painel que faz substr(47)
  function corpo(obj) { return '/*O_o*/\ngoogle.visualization.Query.setResponse(' + JSON.stringify(obj) + ');'; }
  window.GvizRebuild = { cel: cel, tabela: tabela, payload: payload, corpo: corpo, letra: letra };

  if (!fetchOrig) return;
  window.GvizCache = { hits: 0, misses: 0, banco: 0, snapshot: 0, google: 0, fontes: {} };

  // A MESMA aba é pedida por endereços diferentes (por gid e por nome, ou com
  // headers=1 e sem) e tem UMA tabela — é o `apelidos` do
  // scripts/sheets-bases.mjs. A chave do apelido aponta para a principal, que
  // é a que está em sh_base.gviz_chave.
  // ⚠️ Esta lista TEM de espelhar os apelidos do sheets-bases.mjs: apelido que
  // falta aqui faz o painel não achar a tabela e ir ao Google em silêncio (foi
  // o que aconteceu com a Árvore da Seara e o rs-por-km). O
  // scripts/gviz-banco-teste.mjs reprova quando as duas listas divergem.
  var RPM = '1xGl1Xrk2sPS9zWghEuecFMNBHwmeLiZ02U-QpO8cDPY';
  var APELIDOS = {
    // Base RPM: o Gerot pede pelo nome, o fca-preenchimento pelo gid 0
    '1xGl1Xrk2sPS9zWghEuecFMNBHwmeLiZ02U-QpO8cDPY|s=|g=0|q=|h=': RPM + '|s=Base RPM|g=|q=|h=1',
    // FCA Total: o /fca/ pede pelo nome, o fca-migracao pelo gid
    '1oW3mss0pXVI6gaDU2z5cDAKvW40LWHCQXpanqSvb12o|s=|g=216663799|q=|h=': '1oW3mss0pXVI6gaDU2z5cDAKvW40LWHCQXpanqSvb12o|s=FCA Total|g=|q=|h=1',
    // DRE Frota: a Árvore da Seara pede com headers=1 (o cabeçalho é a 1ª linha)
    '1qcTy2ppLCGBKKqZCxCYWCTL9kTAuWfHBMyBfWJOyih8|s=Frota|g=|q=|h=1': '1qcTy2ppLCGBKKqZCxCYWCTL9kTAuWfHBMyBfWJOyih8|s=Frota|g=|q=|h=',
    // Seara Remunerado Σkm por vigência: o rs-por-km pede com headers=1
    '1Rlwc0MZiupQI38gSN8VyBq_zMADgX9R_ZbfygNP-OXE|s=Remunerado|g=|q=select A, sum(D) group by A|h=1': '1Rlwc0MZiupQI38gSN8VyBq_zMADgX9R_ZbfygNP-OXE|s=Remunerado|g=|q=select A, sum(D) group by A|h='
  };

  // chave normalizada — TEM de bater com a do scripts/sheets-bases.mjs
  function chaveDe(url) {
    try {
      var u = new URL(url, location.href);
      if (u.hostname !== 'docs.google.com') return null;
      var m = u.pathname.match(/^\/spreadsheets\/d\/([^/]+)\/gviz\/tq$/);
      if (!m) return null;
      var p = u.searchParams;
      return m[1] + '|s=' + (p.get('sheet') || '') + '|g=' + (p.get('gid') || '') +
             '|q=' + (p.get('tq') || '') + '|h=' + (p.get('headers') || '');
    } catch (e) { return null; }
  }

  // ── /export?format=csv — o OUTRO caminho para a mesma planilha ────────────
  // Scorecard, Diagnóstico e Resumo Executivo leem a Base RPM como CSV, e não
  // pelo gviz ("porque o gviz trunca abas grandes"). Isso não é /gviz/tq, então
  // passava batido pelo shim e ia ao Google — achado pelo gviz-banco-teste.
  // A chave equivalente é a do gid, e a resposta tem de ser CSV de verdade:
  // linha 1 com os rótulos, uma linha por registro.
  function chaveCsv(url) {
    try {
      var u = new URL(url, location.href);
      if (u.hostname !== 'docs.google.com') return null;
      var m = u.pathname.match(/^\/spreadsheets\/d\/([^/]+)\/export$/);
      if (!m) return null;
      if ((u.searchParams.get('format') || '') !== 'csv') return null;
      return m[1] + '|s=' + (u.searchParams.get('sheet') || '') + '|g=' + (u.searchParams.get('gid') || '') + '|q=|h=';
    } catch (e) { return null; }
  }
  function csvCampo(v) {
    if (v == null) return '';
    var s = String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csvDe(colunas, linhas) {
    var cols = colunas.slice().sort(function (a, b) { return a.i - b.i; });
    var out = [cols.map(function (c) { return csvCampo(c.label || ''); }).join(',')];
    linhas.forEach(function (l) {
      out.push(cols.map(function (c) {
        var v = l[c.col];
        if (v == null || v === '') return '';
        // data fica em AAAA-MM-DD: é um dos formatos que os leitores da Base
        // RPM já entendem (rpmVigYMD), junto de Date(...) e jan/2026
        if (c.tipo === 'date') return String(v).slice(0, 10);
        return csvCampo(v);
      }).join(','));
    });
    return out.join('\n');
  }
  window.GvizRebuild.csvDe = csvDe;

  // As sh_* têm leitura para `authenticated`: manda o JWT do login do hub
  // (supabase-js guarda a sessão no localStorage desta mesma origem). Sem
  // sessão válida vai a chave pública — serve se a policy de anon existir.
  function auth() {
    try {
      var raw = localStorage.getItem('sb-lozwipoeacpvplgkrxkq-auth-token');
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now() + 30000)) return s.access_token;
      }
    } catch (e) { /* sem sessão */ }
    return KEY;
  }
  // SESSÃO VENCIDA É RENOVADA ANTES DE LER (Renan, 11/12/2026: o Painel KM perdeu setembro e o
  // impacto de novembro). O JWT do hub vence em 1 h e só o supabase-js do hub o renovava; com
  // ele vencido ia a chave pública, a RLS `to authenticated` devolvia lista VAZIA sem erro e o
  // painel caía na aba (sem set/26) e no DRE do Sheets (nov/26 sem remunerado). Aqui a sessão
  // guardada é renovada pelo refresh_token e gravada de volta no mesmo lugar, uma vez só por vez.
  var STO = 'sb-lozwipoeacpvplgkrxkq-auth-token', _renova = null;
  function renova() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(STO) || 'null'); } catch (e) { s = null; }
    if (!s || !s.refresh_token) return Promise.resolve(false);
    if (s.access_token && s.expires_at && s.expires_at * 1000 > Date.now() + 60000) return Promise.resolve(true);
    if (_renova) return _renova;
    _renova = fetchOrig(SUPA + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.access_token) return false;
      var atual = null; try { atual = JSON.parse(localStorage.getItem(STO) || 'null'); } catch (e) {}
      // o hub pode ter renovado no meio do caminho: vale a sessão mais nova
      if (atual && atual.expires_at && atual.expires_at * 1000 > Date.now() + 60000) return true;
      var n = Object.assign({}, s, j);
      if (!n.expires_at && j.expires_in) n.expires_at = Math.floor(Date.now() / 1000) + j.expires_in;
      try { localStorage.setItem(STO, JSON.stringify(n)); } catch (e) {}
      return true;
    }).catch(function () { return false; }).then(function (ok) { _renova = null; return ok; });
    return _renova;
  }
  window.GvizCache.renova = renova;
  function rest(path, extra) {
    return renova().then(function () {
      var h = { apikey: KEY, Authorization: 'Bearer ' + auth() };
      if (extra) for (var k in extra) h[k] = extra[k];
      return fetchOrig(SUPA + '/rest/v1/' + path, { headers: h });
    });
  }

  // ── 1) banco ───────────────────────────────────────────────
  // ⚠️ BASE COM ERRO DE CARGA NÃO É SERVIDA. É o próprio banco que avisa:
  // `sh_base.erro` começando com 'FALHOU:' quer dizer que a última carga nem
  // aconteceu e a tabela pode estar VELHA em relação à aba. Foi o caso real do
  // term_wh_t2_acum: a aba passou de 26 para 29 colunas, a carga morreu com
  // PGRST204 (a tabela só tinha até col_25), a tabela congelou e o banco servia
  // Total Pontos 71 onde a planilha já dizia 73 — número errado com cara de
  // certo, que é pior do que ler o Sheets.
  // 'RECUSADA:' é diferente e CONTINUA sendo servida: ali a carga foi barrada
  // de propósito (aba filtrada no Sheets) e a tabela guarda o último bom, que é
  // exatamente o que queremos mostrar em vez do dado filtrado do Google.
  function confiavel(b) { return !(b.erro && /^FALHOU/.test(b.erro)); }
  var basesP = null;
  function bases() {
    if (!basesP) {
      if (MEM && MEM.__bases) { memConta('hit'); basesP = Promise.resolve(MEM.__bases); return basesP; }
      basesP = rest('sh_base?select=slug,gviz_chave,colunas,linhas,erro,carregado_em')
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (rows) {
          var m = {};
          (rows || []).forEach(function (b) {
            if (b.gviz_chave && b.colunas && b.linhas > 0 && confiavel(b)) m[b.gviz_chave] = b;
            else if (b.gviz_chave && b.erro) { try { console.warn('gviz-cache: base', b.slug, 'fora do banco —', b.erro.slice(0, 120)); } catch (_) {} }
          });
          return consumoAuto(rows || [], m);
        })
        .then(function (m) {
          if (MEM && Object.keys(m).length) { memConta('miss'); MEM.__bases = m; }
          return m;
        })
        .catch(function () { return {}; });
    }
    return basesP;
  }
  // ── CONSUMO AUTOMÁTICO (Renan, 27/10/2026: "automatiza tudo daí") ──────
  // As abas Km/L, R$/L e Base Remunerado Modelo (Consumo) e Combustível / Base
  // Remunerado (Seara) também existem montadas pelo robô scripts/consumo-auto.mjs
  // (ERP + Freightech), em ca_<slug>, no MESMO layout das sh_<slug>. O automático
  // É O PADRÃO (Renan, 27/10/2026: "Não sei se precisa ter ligar"): a chave do
  // gviz dessas abas aponta para a ca_* sempre que o registro consumo_auto_base
  // tem a base sem erro e com linhas — o painel recebe o mesmo payload e não
  // sabe a diferença. Base automática com erro de carga (ou ainda não gravada)
  // cai na sh_* de sempre. window.__consumoAuto = false desliga (testes).
  function consumoAuto(rows, m) {
    if (window.__consumoAuto === false) return Promise.resolve(m);
    return rest('consumo_auto_base?select=slug,tabela,colunas,linhas,erro,carregado_em')
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (cs) {
        (cs || []).forEach(function (c) {
          var base = rows.filter(function (b) { return b.slug === c.slug; })[0];
          if (!base || !base.gviz_chave) return;
          if (c.erro || !(c.linhas > 0) || !c.colunas) { try { console.warn('gviz-cache: consumo automático', c.slug, 'fora —', c.erro || 'sem linhas'); } catch (_) {} return; }
          m[base.gviz_chave] = { slug: c.slug, gviz_chave: base.gviz_chave, colunas: c.colunas, linhas: c.linhas, tabela: c.tabela || ('ca_' + c.slug), auto: true, carregado_em: c.carregado_em };
        });
        return m;
      })
      .catch(function () { return m; });
  }
  // Quem lê a aba Km/L DIRETO do banco (sem o gviz: o complemento da Dispersão de km
  // aqui embaixo, Painel KM, Árvore, Painel de Metas, FCA Automático, importação da
  // Dispersão) pergunta a tabela por aqui: ca_<slug> quando o consumo automático está
  // sem erro e com linhas, senão sh_<slug> (Renan, 28/10/2026: "Macacu pode substituir
  // pelo automático"). Mesmas colunas nas duas.
  var tabP = {};
  function tabelaConsumo(slug) {
    var sh = 'sh_' + slug;
    if (window.__consumoAuto === false) return Promise.resolve(sh);
    if (!tabP[slug]) tabP[slug] = rest('consumo_auto_base?select=tabela,linhas,erro&slug=eq.' + encodeURIComponent(slug))
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (cs) { var c = cs && cs[0]; return (c && !c.erro && c.linhas > 0) ? (c.tabela || ('ca_' + slug)) : sh; })
      .catch(function () { return sh; });
    return tabP[slug];
  }
  window.GvizCache.tabelaConsumo = tabelaConsumo;
  // Estado de uma base do consumo automático: { auto, dados_ate, carregado_em, resumo }.
  // O KM · Seara usa para proporcionalizar o remunerado do mês em aberto (17/11/2026).
  var infoP = {};
  function consumoInfo(slug) {
    var fora = { auto: false, dados_ate: null, carregado_em: null, resumo: null };
    if (window.__consumoAuto === false) return Promise.resolve(fora);
    if (!infoP[slug]) infoP[slug] = rest('consumo_auto_base?select=linhas,erro,carregado_em,resumo&slug=eq.' + encodeURIComponent(slug))
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (cs) { var c = cs && cs[0]; if (!c || c.erro || !(c.linhas > 0)) return fora;
        return { auto: true, dados_ate: (c.resumo && c.resumo.dados_ate) || null, carregado_em: c.carregado_em || null, resumo: c.resumo || null }; })
      .catch(function () { return fora; });
    return infoP[slug];
  }
  window.GvizCache.consumoInfo = consumoInfo;
  function pagina(b, de, ate) {
    return rest((b.tabela || ('sh_' + b.slug)) + '?select=*&order=linha.asc', { Range: de + '-' + ate })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  // as linhas de sh_<slug>, em ordem. A 1ª leitura pede PAG_MAX; o tamanho do
  // que voltou é o teto do servidor e vira o passo das leituras seguintes, que
  // saem em paralelo (há aba com 57 mil linhas).
  function linhasDa(b) {
    return pagina(b, 0, PAG_MAX - 1).then(function (p0) {
      // tabela vazia conta como FALHA: anon sem sessão do hub recebe [] em vez
      // de 401, e sem isso o painel abriria zerado em vez de cair para o gviz
      if (!p0 || !p0.length) return null;
      var pag = p0.length;
      if (pag >= b.linhas) return p0;                       // coube numa leitura
      var ps = [];
      for (var de = pag; de < b.linhas; de += pag) ps.push(pagina(b, de, de + pag - 1));
      return Promise.all(ps).then(function (pp) { return p0.concat([].concat.apply([], pp)); });
    });
  }

  // ── 2) snapshot cru (reserva) ──────────────────────────────
  function buscaSnapshot(key) {
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, 1500);
    return fetchOrig(SUPA + '/rest/v1/gviz_snapshot?key=eq.' + encodeURIComponent(key) + '&select=body,updated_at', {
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY },
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) return null;
      return r.json();
    }).then(function (rows) {
      var row = rows && rows[0];
      if (!row || !row.body) return null;
      if (Date.now() - new Date(row.updated_at).getTime() > MAX_IDADE) return null;
      return row.body;
    }).catch(function () { if (timer) clearTimeout(timer); return null; });
  }
  // Extrai o objeto entre o 1º "(" e o último ")" da resposta gviz crua.
  function parseGviz(body) {
    var a = body.indexOf('('), b = body.lastIndexOf(')');
    if (a < 0 || b <= a) return null;
    return JSON.parse(body.slice(a + 1, b));
  }

  // do payload gviz de volta para CSV — serve a reserva do snapshot no caminho
  // /export?format=csv, para ele também não precisar do Google
  function csvDoGviz(obj) {
    var t = obj && obj.table; if (!t) return null;
    var out = [(t.cols || []).map(function (c) { return csvCampo((c && c.label) || ''); }).join(',')];
    (t.rows || []).forEach(function (r) {
      out.push((r.c || []).map(function (c) {
        var v = c && c.v; if (v == null || v === '') return '';
        var m = String(v).match(/^Date\((\d+),(\d+),(\d+)/);
        if (m) return m[1] + '-' + ('0' + (+m[2] + 1)).slice(-2) + '-' + ('0' + (+m[3])).slice(-2);
        return csvCampo(c.f != null ? c.f : v);
      }).join(','));
    });
    return out.join('\n');
  }

  // ── DISPERSÃO DE KM: OS MESES QUE A ABA NÃO TEM VÊM DO BANCO (Renan, 20/10/2026:
  // "Porra cara. Sempre precisa estar atualizado", vendo a Ativação de Frota parada em
  // ago/26). A aba Dispersão de km do Sheets acabou em ago/26; de set/26 em diante a
  // 01-BD mora na tabela dispersao_km (importada em /painel-km/dispersao/), com o km
  // rodado completado pela aba Km/L placa a placa (assets/dispersao-km.js). Só o Painel
  // KM e a Árvore de Combustível juntavam o banco — os outros leitores da aba (Ativação,
  // Scorecard, Resumo Executivo, R$/KM, Árvore da Frota, Correlações…) paravam em agosto.
  // Aqui a aba reconstruída GANHA, no formato dela (mesmas colunas, pelo rótulo), as linhas
  // do banco dos meses que ela não tem — e todo painel que a lê enxerga o mês novo sem
  // mudar uma linha. Quem já junta o banco por conta própria (Painel KM, Árvore de
  // Combustível, FCA · Admin, FCA Automático, Painel de Metas) desliga isto com
  // window.__gvizDispBanco = false antes de ler, senão o mês entraria duas vezes ou
  // perderia o detalhe por placa que esses painéis montam.
  var DISP_KEY = '1wCoRGsvOgmIvfLW4F9Sxr-5AX9Go-aFlRVjrQ_B2ilM|s=Dispersão de km|g=|q=|h=';
  var DISP_PROJ = { 'Rota': 'ROTA', 'Auto Serviço': 'AUTO SERVIÇO', 'Van': 'ROTA (VAN)',
    'Empurrada - 28 Palets': 'EMPURRADA', 'Empurrada - 42 Palets': 'EMPURRADA', 'Empurrada - Insumos': 'EMPURRADA' };
  var SELF = (function () { try { return (document.currentScript && document.currentScript.src) || ''; } catch (e) { return ''; } })();
  function dispLigado(key) { return key === DISP_KEY && window.__gvizDispBanco !== false && window.__dispBanco !== false; }
  // o motor do km rodado (assets/dispersao-km.js): carregado na hora se a página não o incluiu
  var motorP = null;
  function motor() {
    if (window.DispersaoKm) return Promise.resolve(window.DispersaoKm);
    if (!SELF || !/gviz-cache\.js/.test(SELF)) return Promise.resolve(null);
    if (!motorP) motorP = new Promise(function (res) {
      var s = document.createElement('script');
      s.src = SELF.replace(/gviz-cache\.js[^/]*$/, 'dispersao-km.js?v=202610201800');
      s.onload = function () { res(window.DispersaoKm || null); };
      s.onerror = function () { res(null); };
      appendOrig.call(document.head || document.documentElement, s);
    });
    return motorP;
  }
  // lê uma tabela inteira do REST, em páginas do tamanho que o servidor devolve
  function todas(path) {
    var out = [];
    function pag(de) {
      return rest(path, { Range: de + '-' + (de + PAG_MAX - 1) }).then(function (r) {
        if (!r.ok) throw new Error(path.split('?')[0] + ' HTTP ' + r.status);
        return r.json();
      }).then(function (rows) {
        rows = rows || []; out = out.concat(rows);
        return rows.length && rows.length >= 1000 ? pag(de + rows.length) : out;
      });
    }
    return pag(0);
  }
  function diasUteis(ano, mes) { var n = 0, d = new Date(ano, mes - 1, 1); while (d.getMonth() === mes - 1) { if (d.getDay() !== 0) n++; d.setDate(d.getDate() + 1); } return n; }
  function nrm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }
  // acrescenta ao obj (payload reconstruído) as linhas do banco; devolve o obj
  function complementaDisp(b, linhas, obj) {
    var cols = b.colunas.slice().sort(function (x, y) { return x.i - y.i; });
    var c0 = cols[0] && cols[0].col;
    var mesesAba = {};
    linhas.forEach(function (l) { var m = String(l[c0] || '').match(/^(\d{4})-(\d{2})/); if (m) mesesAba[m[1] + '-' + m[2]] = 1; });
    var porRot = {}; cols.forEach(function (c) { var k = nrm(c.label); if (!(k in porRot)) porRot[k] = c; });
    var porIdx = {}; cols.forEach(function (c) { porIdx[c.i] = c; });
    function pos(rotulo, idx) { return porRot[nrm(rotulo)] || porIdx[idx] || null; }
    var info = { vigs: [], sem: [] };
    return Promise.all([motor(), todas('dispersao_km?select=*'),
      todas('dispersao_placa?select=vigencia,unidade,projeto,placa,placa_origem,km_rem'),
      tabelaConsumo('consumo_km_litro').then(function (t) { return todas(t + '?select=vigencia,projeto,placa,km_rodado_horas_trabalhadas'); })
    ]).then(function (r) {
      var D = r[0], bd = r[1], placas = r[2], kml = r[3];
      if (!bd.length) { obj.__dispFalhou = true; try { console.info('gviz-cache: dispersao_km vazia — a Dispersão de km fica só com a aba'); } catch (_) {} return obj; }
      var finais;
      if (D) {
        var kmlRows = kml.map(function (x) { var m = String(x.vigencia || '').match(/^(\d{2})\/(\d{4})$/);
          return { vigencia: m ? m[2] + '-' + m[1] : '', projeto: x.projeto, placa: x.placa, km: +x.km_rodado_horas_trabalhadas || 0 }; })
          .filter(function (x) { return x.vigencia >= D.INICIO; });
        finais = D.monta(bd, D.kmRodado(placas, kmlRows));
      } else {
        try { console.warn('gviz-cache: assets/dispersao-km.js não carregou — só o km rodado que a planilha trouxe'); } catch (_) {}
        finais = bd.map(function (l) { return Object.assign({}, l, { km_rodado: l.km_real != null ? +l.km_real : null }); });
      }
      var ini = (D && D.INICIO) || '2026-09';
      // de out/26 em diante o mês importado (2artd + CT-e) vence a aba (Renan, 18/11/2026): as linhas da aba
      // desses meses saem e entram as do banco
      var mb = D && D.mesesBanco ? D.mesesBanco(bd) : null;
      if (mb && mb.size) {
        var vigDe = function (row) { var c = row && row.c && row.c[0], v = c && c.v; var m = String(v == null ? '' : v).match(/Date\((\d{4}),\s*(\d{1,2})/);
          if (m) return m[1] + '-' + ('0' + (+m[2] + 1)).slice(-2); m = String(v == null ? '' : v).match(/^(\d{4})-(\d{2})/); return m ? m[1] + '-' + m[2] : ''; };
        obj.table.rows = obj.table.rows.filter(function (row) { return !mb.has(vigDe(row)); });
        mb.forEach(function (v) { delete mesesAba[v]; });
        info.banco = Array.from(mb);
      }
      finais.forEach(function (l) {
        var vig = String(l.vigencia || ''); if (!/^\d{4}-\d{2}$/.test(vig) || vig < ini || mesesAba[vig]) return;
        if (l.km_rodado == null) { info.sem.push(l.unidade + ' ' + l.projeto + ' ' + vig); return; }
        var ano = +vig.slice(0, 4), mes = +vig.slice(5), du = diasUteis(ano, mes);
        var rem = +l.km_rem || 0, real = +l.km_rodado || 0, frota = +l.frota_ativa || 0, fator = +l.fator_rskm || 0;
        var vp = +l.viagens_prim || 0, vr = +l.viagens_rec || 0, vn = +l.viagens_not || 0, vm = +l.viagens_mapa_aberto || 0;
        var vTot = vp + vr + vn + vm, dk = real - rem;
        var projCod = (DISP_PROJ[l.projeto] || String(l.projeto || '').toUpperCase()) + ' - ' + l.unidade;
        var vals = [
          [pos('Vigência', 0), vig + '-01'], [pos('Ano', 1), ano], [pos('Dias Úteis', 2), du],
          [pos('Km/Frota Ativa Rem.', 4), frota ? rem / frota : null], [pos('Km/Frota Ativa Real', 5), frota ? real / frota : null],
          [pos('Δ (km/Frota Ativa)', 6), frota ? dk / frota : null],
          [pos('UNID.', 13), l.unidade], [pos('PROJ.', 14), projCod], [pos('Unidade', 17), l.unidade_orig || l.unidade], [pos('Projeto', 19), l.projeto],
          [pos('Frota Ativa', 21), frota], [pos('Viagens - Real', 22), vTot], [pos('Km/Viagem Real', 23), vTot ? real / vTot : null],
          [pos('Km Rem. Mês', 24), l.km_rem_prim != null ? +l.km_rem_prim : null], [pos('Viagens Rec. Real', 25), vr],
          [pos('Km Rec. Mês Real', 27), l.km_rem_rec != null ? +l.km_rem_rec : null], [pos('Viagens Noturnas Real', 28), vn],
          [pos('Km Rem. Noturna', 30), l.km_rem_not != null ? +l.km_rem_not : null],
          [pos('Km Rem. TT', 31), rem], [pos('Km Rodado TT', 32), real], [pos('Δ (km)', 33), dk], [pos('%', 34), rem ? dk / rem : null],
          [pos('R$/km', 35), fator || null], [pos('Impacto (BRL)', 36), fator ? dk * fator : null],
          [pos('Impacto (BRL / Frota Ativa', 37), fator && frota ? dk * fator / frota : null], [pos('Viagens Mapa Aberto', 38), vm]
        ];
        var row = { c: cols.map(function () { return null; }) };
        vals.forEach(function (p) { var c = p[0]; if (!c) return; var j = cols.indexOf(c); if (j >= 0) row.c[j] = cel(p[1], c.tipo); });
        obj.table.rows.push(row);
        if (info.vigs.indexOf(vig) < 0) info.vigs.push(vig);
      });
      info.vigs.sort();
      window.GvizCache.dispBanco = info;
      try {
        if (info.vigs.length) console.info('gviz-cache: Dispersão de km + banco (dispersao_km):', info.vigs.join(', '));
        if (info.sem.length) console.warn('gviz-cache: Dispersão de km do banco sem km rodado (nem na planilha, nem na aba Km/L) — fora:', info.sem);
      } catch (_) {}
      return obj;
    }).catch(function (e) {
      try { console.warn('gviz-cache: complemento da Dispersão de km pelo banco falhou —', e && e.message); } catch (_) {}
      obj.__dispFalhou = true;
      return obj;
    });
  }

  // ── SEARA · KM REMUNERADO IMPORTADO (Renan, 15/12/2026: "Quero importar, mais fácil") ──
  // A aba `Remunerado` da planilha da Seara (vigência · placa · CT-e · km) é lida pelos
  // painéis em três consultas do gviz. As planilhas VariavelDeFrete_PorPlaca sobem por
  // /combustivel/seara/remunerado/ para a tabela `seara_remunerado`; o mês que está lá
  // SUBSTITUI o mês da aba inteiro, e o mês que só a aba tem continua valendo. Tabela
  // ausente, vazia ou sem login = a aba como está. window.__searaRemBanco = false desliga.
  var SEARA_WB = '1Rlwc0MZiupQI38gSN8VyBq_zMADgX9R_ZbfygNP-OXE';
  var SEARA_REM = {};
  SEARA_REM[SEARA_WB + '|s=Remunerado|g=|q=select A, B, D|h=1'] = 'placa';
  SEARA_REM[SEARA_WB + '|s=Remunerado|g=|q=select A, sum(D) group by A|h='] = 'km';
  SEARA_REM[SEARA_WB + '|s=Remunerado|g=|q=select A, sum(C) group by A|h='] = 'cte';
  function searaTipo(key) { return window.__searaRemBanco === false ? null : (SEARA_REM[APELIDOS[key] || key] || null); }
  var searaP = null;
  function searaImport() {
    if (!searaP) searaP = todas('seara_remunerado?select=vigencia,placa,placa_origem,cte,km&unidade=eq.ANG&order=vigencia,placa')
      .catch(function () { return []; });
    return searaP;
  }
  function vigDaCel(c) {
    var v = c && c.v, m;
    if (v == null) return '';
    m = String(v).match(/Date\((\d{4}),\s*(\d{1,2})/); if (m) return m[1] + '-' + ('0' + (+m[2] + 1)).slice(-2);
    m = String(v).match(/^(\d{1,2})\/(\d{4})$/); if (m) return m[2] + '-' + ('0' + m[1]).slice(-2);
    m = String(v).match(/^(\d{4})-(\d{2})/); if (m) return m[1] + '-' + m[2];
    m = String(v).match(/^\d{1,2}\/(\d{1,2})\/(\d{4})/); if (m) return m[2] + '-' + ('0' + m[1]).slice(-2);
    return '';
  }
  function complementaSeara(tipo, b, obj) {
    return searaImport().then(function (imp) {
      imp = (imp || []).filter(function (l) { return /^\d{4}-\d{2}$/.test(String(l.vigencia || '')); });
      if (!imp.length) return obj;
      var cols = b.colunas.slice().sort(function (x, y) { return x.i - y.i; });
      var meses = {}; imp.forEach(function (l) { meses[l.vigencia] = 1; });
      obj.table.rows = obj.table.rows.filter(function (row) { return !meses[vigDaCel(row && row.c && row.c[0])]; });
      function celVig(vig) { var t = cols[0].tipo; return t === 'date' || t === 'datetime' ? cel(vig + '-01', 'date') : cel(vig.slice(5) + '/' + vig.slice(0, 4), 'string'); }
      if (tipo === 'placa') {
        imp.forEach(function (l) {
          obj.table.rows.push({ c: [celVig(l.vigencia), cel(l.placa_origem || l.placa, (cols[1] && cols[1].tipo) || 'string'), cel(+l.km || 0, 'number')] });
        });
      } else {
        var soma = {};
        imp.forEach(function (l) { soma[l.vigencia] = (soma[l.vigencia] || 0) + (+l[tipo] || 0); });
        Object.keys(soma).sort().forEach(function (vig) { obj.table.rows.push({ c: [celVig(vig), cel(soma[vig], 'number')] }); });
      }
      window.GvizCache.searaRem = Object.keys(meses).sort();
      return obj;
    }).catch(function () { return obj; });
  }

  // devolve {obj, corpo} ou null; anota a fonte. csv=true responde texto CSV.
  // Na memória da mãe fica só o CORPO (texto): o obj é reconstruído a cada
  // hit, porque o painel recebe o objeto por referência (JSONP) e pode mexer nele.
  function resolve(key, csv) {
    var mk = key + (csv ? '|csv' : '') + (dispLigado(key) ? '|+banco' : '');
    if (MEM && MEM[mk]) {
      var g = MEM[mk]; memConta('hit');
      window.GvizCache.hits++; window.GvizCache.fontes[key] = g.fonte + ' (memória)';
      return Promise.resolve(csv ? { corpo: g.corpo } : { obj: parseGviz(g.corpo), corpo: g.corpo });
    }
    return resolveBanco(key, csv).then(function (r) {
      // complemento do banco que falhou NÃO vai para a memória: os slides seguintes
      // relêem, em vez de herdar uma Dispersão sem o mês do banco
      if (r && MEM && !r.parcial) { memConta('miss'); MEM[mk] = { corpo: r.corpo, fonte: window.GvizCache.fontes[key] }; }
      return r;
    });
  }
  function resolveBanco(key, csv) {
    return bases().then(function (m) {
      var b = m[APELIDOS[key] || key];
      if (!b) return null;
      return linhasDa(b).then(function (linhas) {
        if (!linhas) return null;
        if (csv) return { corpo: csvDe(b.colunas, linhas) };
        var obj = payload(b.colunas, linhas);
        var st = searaTipo(key);
        var p = dispLigado(key) ? complementaDisp(b, linhas, obj) : (st ? complementaSeara(st, b, obj) : Promise.resolve(obj));
        return p.then(function (o) { var falhou = !!o.__dispFalhou; delete o.__dispFalhou;
          return { obj: o, corpo: corpo(o), disp: dispLigado(key), parcial: falhou, auto: !!b.auto, seara: !!st }; });
      });
    }).catch(function (e) {
      try { console.warn('gviz-cache: banco falhou p/', key, e && e.message); } catch (_) {}
      return null;
    }).then(function (r) {
      if (r) {
        window.GvizCache.hits++; window.GvizCache.banco++;
        var d = r.disp && window.GvizCache.dispBanco;
        var sr = r.seara && window.GvizCache.searaRem;
        window.GvizCache.fontes[key] = d && d.vigs.length ? 'banco + dispersao_km (' + d.vigs.join(', ') + ')'
          : (sr && sr.length ? 'banco + importação (' + sr.join(', ') + ')' : (r.auto ? 'banco (consumo automático)' : 'banco'));
        return r;
      }
      return buscaSnapshot(key).then(function (body) {
        if (body != null) {
          var o = null; try { o = parseGviz(body); } catch (e) { o = null; }
          if (o) {
            window.GvizCache.hits++; window.GvizCache.snapshot++; window.GvizCache.fontes[key] = 'snapshot';
            return csv ? { corpo: csvDoGviz(o) } : { obj: o, corpo: body };
          }
        }
        window.GvizCache.misses++; window.GvizCache.google++; window.GvizCache.fontes[key] = 'google';
        try { console.warn('gviz-cache: SEM TABELA NO BANCO — indo ao Google Sheets:', key); } catch (_) {}
        return null;
      });
    });
  }

  // ── GET ao REST do Supabase dentro do Check de Metas: memória por URL ────
  // Vale para o que o painel lê por supabase-js (elite_snapshot, fca,
  // custo_vigencia_mv…). Só GET, só /rest/v1/, só com a mãe presente. A chave
  // leva os cabeçalhos que mudam a resposta (Range, Prefer, Accept).
  var CAB = ['range', 'range-unit', 'prefer', 'accept', 'accept-profile'];
  function chaveRest(input, init) {
    if (!MEM) return null;
    try {
      var url = (typeof input === 'string') ? input : (input && input.url);
      if (!url || url.indexOf(SUPA + '/rest/v1/') !== 0) return null;
      var met = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      if (met !== 'GET') return null;
      var h = new Headers((init && init.headers) || (input && input.headers) || {});
      return 'rest|' + url + '|' + CAB.map(function (c) { return c + '=' + (h.get(c) || ''); }).join('&');
    } catch (e) { return null; }
  }
  function guardaRest(mk, r) {
    if (!r || !r.ok) return Promise.resolve(r);
    var ct = r.headers.get('content-type') || 'application/json', cr = r.headers.get('content-range');
    return r.clone().text().then(function (t) {
      MEM[mk] = { texto: t, status: r.status, ct: ct, cr: cr }; memConta('miss');
      return r;
    }).catch(function () { return r; });
  }
  function daMemoria(mk) {
    var g = MEM[mk]; memConta('hit');
    var h = { 'Content-Type': g.ct }; if (g.cr) h['Content-Range'] = g.cr;
    return Promise.resolve(new Response(g.texto, { status: g.status, headers: h }));
  }

  // ── fetch ──────────────────────────────────────────────────
  window.fetch = function (input, init) {
    try {
      var url = (typeof input === 'string') ? input : (input && input.url);
      var mk = chaveRest(input, init);
      if (mk) return MEM[mk] ? daMemoria(mk) : fetchOrig(input, init).then(function (r) { return guardaRest(mk, r); });
      if (url) {
        var key = chaveDe(url);
        if (key) {
          return resolve(key, false).then(function (r) {
            if (r) return new Response(r.corpo, { status: 200, headers: { 'Content-Type': 'text/plain' } });
            return fetchOrig(input, init);
          });
        }
        var kcsv = chaveCsv(url);
        if (kcsv) {
          return resolve(kcsv, true).then(function (r) {
            if (r && r.corpo != null) return new Response(r.corpo, { status: 200, headers: { 'Content-Type': 'text/csv' } });
            return fetchOrig(input, init);
          });
        }
      }
    } catch (e) { /* segue o fluxo normal */ }
    return fetchOrig(input, init);
  };

  // ── JSONP (script com responseHandler) ─────────────────────
  var appendOrig = Element.prototype.appendChild;
  Element.prototype.appendChild = function (node) {
    try {
      if (node && node.tagName === 'SCRIPT' && node.src) {
        var key = chaveDe(node.src);
        var fnm = (node.src.match(/responseHandler:([A-Za-z0-9_$]+)/) || [])[1];
        if (key && fnm) {
          var el = this;
          resolve(key, false).then(function (r) {
            if (r && typeof window[fnm] === 'function') { window[fnm](r.obj); return; }
            appendOrig.call(el, node);      // sem banco nem snapshot: JSONP normal
          });
          return node;                       // contrato do appendChild
        }
      }
    } catch (e) { /* segue o fluxo normal */ }
    return appendOrig.call(this, node);
  };
})();
