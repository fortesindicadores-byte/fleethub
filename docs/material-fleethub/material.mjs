// ============================================================
// PADRÃO DE MATERIAL DO FLEET HUB (PDF e deck para mandar a alguém).
// É o desenho dos slides do Plano de Trabalho 2027 (plano-trabalho/index.html):
// folha 1920 × 1080, fundo #1B1B1B (claro #F3F2EE), kicker laranja espaçado, título 62 px,
// cards quadrados translúcidos com filete, tabela sem card com cabeçalho laranja espaçado,
// símbolo Fleethub de marca d'água à direita, logo Fleet Hub embaixo à esquerda e o número
// da página à direita. Montserrat. Sem cantos arredondados, sem traço colorido na lateral.
// Dinheiro sem "R$" (a unidade vai no cabeçalho ou no rótulo).
//
// Uso (o script com os DADOS fica fora do repositório quando tem valor real):
//   import { material } from '<repo>/docs/material-fleethub/material.mjs';
//   const m = material({ titulo: 'Programação de viagens 2027', claro: false });
//   m.capa({ kick: 'Frota · corporativo', h1: 'Programação de <em>viagens</em> 2027', obj: 'Uma frase.' });
//   m.slide({ kick: 'Calendário', tit: 'O ano em uma página', corpo: m.tabela({...}) });
//   m.write('saida.html');   →   node scripts/material-render.mjs saida.html saida.pdf
// ============================================================
import { readFileSync, writeFileSync } from 'node:fs';
const IMG = new URL('../../assets/img/fleethub/', import.meta.url);
const uri = f => 'data:image/svg+xml;base64,' + readFileSync(new URL(f, IMG)).toString('base64');
export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const num = v => v == null || !isFinite(v) ? '—' : Math.round(v).toLocaleString('pt-BR');

export function material({ titulo = 'Fleet Hub', claro = false } = {}) {
  const S = []; let N = 0;
  const WM = `<img class="wm" src="${uri(claro ? 'fleet-hub-simbolo-marca-claro.svg' : 'fleet-hub-simbolo-marca.svg')}" alt="">`;
  const LOGO = uri(claro ? 'fleet-hub-preto.svg' : 'fleet-hub-branco.svg');
  const pe = () => `<img class="pe-logo" src="${LOGO}" alt=""><span class="pe-n">${String(++N).padStart(2, '0')}</span>`;
  return {
    // capa: kicker, título grande (<em> = laranja), uma frase e, se quiser, pares rótulo/valor embaixo
    capa: ({ kick = '', h1, obj = '', quem = [] }) => { N++; S.push(`<section class="sl capa">${WM}<div class="kick">${kick}</div><h1>${h1}</h1>${obj ? `<p class="obj">${obj}</p>` : ''}${quem.length ? `<div class="quem">${quem.map(q => `<div><div class="r">${q.r}</div><div class="v">${q.v}</div></div>`).join('')}</div>` : ''}<img class="logo" src="${LOGO}" alt=""></section>`); },
    // slide de conteúdo: kicker + título + corpo (grade; `g` = colunas da grade, padrão uma)
    slide: ({ kick = '', tit, corpo, g = '1fr' }) => S.push(`<section class="sl">${WM}<div class="kick">${kick}</div><div class="tt">${tit}</div><div class="corpo" style="grid-template-columns:${g}">${corpo}</div>${pe()}</section>`),
    // card de texto: rótulo laranja, título e texto
    card: ({ ck = '', h3 = '', tx = '' }) => `<div class="cd">${ck ? `<div class="ck">${ck}</div>` : ''}${h3 ? `<h3>${h3}</h3>` : ''}${tx ? `<div class="tx">${tx}</div>` : ''}</div>`,
    // fileira de cards de número: [{ck: rótulo, n: valor, tx: linha pequena}], todos do mesmo tamanho
    numeros: itens => `<div class="nums" style="grid-template-columns:repeat(${itens.length},minmax(0,1fr))">${itens.map(c => `<div class="cd"><div class="ck">${c.ck}</div><div class="nv">${c.n}</div>${c.tx ? `<div class="tx">${c.tx}</div>` : ''}</div>`).join('')}</div>`,
    // tabela solta: cols [{t, n: número à direita, w: largura}], rows [[…]], tot [...]; lb = rótulo em cima
    tabela: ({ cols, rows, tot, lb = '', cls = '' }) => `<div class="tbw">${lb ? `<div class="lb">${lb}</div>` : ''}<table class="et ${cls}"><colgroup>${cols.map(c => `<col${c.w ? ` style="width:${c.w}"` : ''}>`).join('')}</colgroup><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}">${c.t}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map((v, i) => `<td class="${i ? '' : 'c0'}${cols[i] && cols[i].n ? ' n' : ''}">${v}</td>`).join('')}</tr>`).join('')}${tot ? `<tr class="tot">${tot.map((v, i) => `<td class="${cols[i] && cols[i].n ? 'n' : ''}">${v}</td>`).join('')}</tr>` : ''}</table></div>`,
    nota: t => `<p class="nota">${t}</p>`,
    write: out => { writeFileSync(out, `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${esc(titulo)}</title><style>${CSS}</style></head><body class="${claro ? 'claro' : ''}">${S.join('\n')}<script>${AJUSTE}</script></body></html>`); return S.length; },
  };
}

// o texto que não cabe encolhe pela --k do slide (a mesma ideia do Plano de Trabalho)
const AJUSTE = `document.fonts.ready.then(function(){document.querySelectorAll('.sl').forEach(function(s){var c=s.querySelector('.corpo');if(!c)return;for(var k=1;k>=.6;k-=.03){s.style.setProperty('--k',k.toFixed(2));if(c.scrollHeight<=c.clientHeight+1&&c.scrollWidth<=c.clientWidth+1)break;}});window.__pronto=true;});`;

const CSS = `@import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#1B1B1B;--card:rgba(255,255,255,.045);--brd:rgba(255,255,255,.08);--fil:rgba(255,255,255,.10);--fil2:rgba(255,255,255,.16);--t1:#F2EFE8;--t2:#B8B4AC;--t3:#77736C;--lar:#F97316;--cab:#2A2A2A}
body.claro{--bg:#F3F2EE;--card:rgba(28,27,25,.045);--brd:rgba(28,27,25,.10);--fil:rgba(28,27,25,.11);--fil2:rgba(28,27,25,.20);--t1:#1C1B19;--t2:#4F4C47;--t3:#86827A;--lar:#FF551F;--cab:#E1DFD9}
@page{size:1920px 1080px;margin:0}
html,body{background:var(--bg);color:var(--t1);font-family:'Montserrat',sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sl{position:relative;width:1920px;height:1080px;background:var(--bg);overflow:hidden;--k:1;display:flex;flex-direction:column;padding:100px 128px 150px;page-break-after:always;break-after:page}
.sl .wm{position:absolute;right:-110px;top:96px;height:820px;pointer-events:none}
.sl>*:not(.wm){position:relative}
.kick{font-size:21px;font-weight:600;letter-spacing:6px;text-transform:uppercase;color:var(--lar);margin-bottom:22px}
.tt{font-size:62px;font-weight:600;letter-spacing:-.6px;line-height:1.12;color:var(--t1);margin-bottom:calc(46px*var(--k));max-width:1640px}
.tt em{font-style:normal;color:var(--lar)}
.corpo{flex:1;min-height:0;display:grid;gap:calc(26px*var(--k));align-content:start;overflow:hidden}
.pe-logo{position:absolute!important;left:128px;bottom:50px;height:58px}
.pe-n{position:absolute!important;right:128px;bottom:58px;font-size:22px;letter-spacing:4px;color:var(--t3)}
.cd{background:var(--card);border:1px solid var(--brd);padding:calc(36px*var(--k)) calc(36px*var(--k)) calc(32px*var(--k));min-width:0;display:flex;flex-direction:column}
.ck{font-size:calc(17px*var(--k));font-weight:600;letter-spacing:4px;text-transform:uppercase;color:var(--lar);margin-bottom:calc(16px*var(--k))}
.cd h3{font-size:calc(31px*var(--k));font-weight:600;color:var(--t1);line-height:1.25;margin-bottom:calc(14px*var(--k))}
.tx{font-size:calc(22px*var(--k));line-height:1.5;color:var(--t2)} .tx b{color:var(--t1);font-weight:600}
.tx ul{padding-left:1.1em} .tx li{margin:0 0 calc(10px*var(--k))} .tx li::marker{color:var(--lar)}
.nums{display:grid;gap:calc(26px*var(--k))} .nums .ck{color:var(--t2);letter-spacing:3px;font-size:calc(16px*var(--k))}
.nv{font-size:calc(64px*var(--k));font-weight:700;letter-spacing:-1px;line-height:1.05;color:var(--t1);margin-bottom:calc(12px*var(--k));white-space:nowrap}
.nums .tx{font-size:calc(20px*var(--k));margin-top:auto}
.lb{font-size:calc(17px*var(--k));font-weight:600;letter-spacing:4px;text-transform:uppercase;color:var(--lar);margin-bottom:calc(12px*var(--k))}
table.et{width:100%;border-collapse:collapse;table-layout:fixed}
table.et th{font-size:calc(16px*var(--k));font-weight:600;letter-spacing:3px;text-transform:uppercase;color:var(--lar);text-align:left;padding:0 calc(20px*var(--k)) calc(18px*var(--k));border-bottom:1px solid var(--fil2);vertical-align:bottom}
table.et td{font-size:calc(22px*var(--k));line-height:1.45;color:var(--t2);padding:calc(16px*var(--k)) calc(20px*var(--k));border-bottom:1px solid var(--fil);vertical-align:top;overflow-wrap:anywhere}
table.et td.c0{color:var(--t1);font-weight:600}
table.et th.n,table.et td.n{text-align:right;white-space:nowrap} table.et td.n{color:var(--t1);font-variant-numeric:tabular-nums}
table.et tr.tot td{background:var(--cab);color:var(--t1);font-weight:700;border-bottom:0}
.nota{font-size:calc(18px*var(--k));line-height:1.5;color:var(--t3)}
.capa{padding:100px 128px;justify-content:center}
.capa .logo{position:absolute!important;right:128px;bottom:84px;height:92px}
.capa h1{font-size:124px;font-weight:700;line-height:1.02;letter-spacing:-2px;color:var(--t1)} .capa h1 em{font-style:normal;color:var(--lar)}
.capa .obj{font-size:31px;line-height:1.55;color:var(--t2);max-width:1080px;margin-top:36px} .capa .obj b{color:var(--t1);font-weight:600}
.capa .quem{display:flex;gap:70px;margin-top:44px} .capa .quem .v{font-size:22px;font-weight:500;color:var(--t1);line-height:1.45} .capa .quem .r{font-size:17px;color:var(--t3);margin-bottom:8px}
/* calendário de 12 meses: m.calendario não existe de propósito; a grade abaixo é reutilizável (table.et.cal + span.b) */
table.et.cal th.c,table.et.cal td.c{text-align:center;padding-left:0;padding-right:0}
table.et.cal td{vertical-align:middle;padding-top:calc(13px*var(--k));padding-bottom:calc(13px*var(--k))}
table.et.cal td.c{border-left:1px solid var(--fil)}
/* linha de total do calendário: sem a grade dos meses por cima do fundo, e o total de cada mês cabendo na coluna */
table.et.cal tr.tot td.c{border-left:0;font-size:calc(15px*var(--k));white-space:nowrap}
table.et.cal td.c0 small{display:block;font-size:calc(15px*var(--k));font-weight:500;color:var(--t3)}
.b{display:block;height:calc(26px*var(--k));margin:0 4px} .b.e{margin-left:0} .b.d{margin-right:0}
.b.ok{background:var(--lar)} .b.prop{background:repeating-linear-gradient(135deg,var(--lar) 0 6px,transparent 6px 12px);box-shadow:inset 0 0 0 1.5px var(--lar)}
.b.fora{box-shadow:inset 0 0 0 1.5px var(--t3)}
.leg{display:flex;gap:44px;font-size:calc(18px*var(--k));color:var(--t2);font-weight:500} .leg span{display:flex;align-items:center;gap:12px} .leg i.b{width:44px;margin:0;display:inline-block}
`;
