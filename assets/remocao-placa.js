/* ============================================================================
   REMOÇÃO DE PLACA (Renan, 11/12/2026: "crie um remover placa, que a unidade
   solicita a remoção e os admins validam em algum lugar").

   A unidade pede a remoção de uma placa do cadastro do portal (ativos_manual)
   com o motivo; o admin aprova ou recusa em /remocao-placas/. Pedido feito por
   admin já sai aprovado. Tudo passa pelas funções do banco
   (scripts/ativo-remocao.sql), que decidem quem pode o quê.

   RemocaoPlaca.pendentes(sb)            → Map placa → solicitação pendente
   RemocaoPlaca.situacao(sb, placa)      → a solicitação mais recente da placa (ou null)
   RemocaoPlaca.abre({sb, placa, unidade, admin, aoTerminar})
                                         → caixa com o motivo e o botão
   ============================================================================ */
(function () {
  const norm = p => String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dt = s => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
  const semTabela = e => /does not exist|schema cache|ativo_remocao/i.test((e && e.message) || '');

  let css = false;
  function estilo() {
    if (css) return; css = true;
    const s = document.createElement('style');
    s.textContent = `
.rp-ov{position:fixed;inset:0;z-index:300;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(3,6,11,.55);}
.rp-ov.on{display:flex;}
.rp-cx{width:min(480px,100%);background:var(--pop,var(--card,#26262B));color:var(--txt,#EEF2FA);border:1px solid var(--card-brd,rgba(255,255,255,.1));
  padding:20px 22px;box-shadow:0 24px 60px rgba(0,0,0,.5);font-family:inherit;}
body.claro .rp-cx{background:#fff;color:#161D2B;}
.rp-cx h3{font-size:15px;font-weight:700;margin:0 0 4px;}
.rp-cx .rp-sub{font-size:11.5px;color:var(--txt3,#A9B1C0);margin-bottom:14px;line-height:1.45;}
.rp-cx label{display:block;font-size:10px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--txt2,#C9D0DD);margin-bottom:6px;}
.rp-cx textarea{width:100%;min-height:84px;resize:vertical;font-family:inherit;font-size:13px;line-height:1.45;padding:9px 11px;
  background:transparent;color:inherit;border:1px solid var(--card-brd,rgba(255,255,255,.14));outline:0;box-sizing:border-box;}
.rp-cx textarea:focus{border-color:var(--laranja,#F97316);}
.rp-cx .rp-st{font-size:12px;line-height:1.5;padding:10px 12px;border:1px solid var(--card-brd,rgba(255,255,255,.12));margin-bottom:12px;}
.rp-cx .rp-msg{font-size:11.5px;min-height:16px;margin-top:8px;color:var(--vermelho,#FF5252);}
.rp-cx .rp-pe{display:flex;justify-content:flex-end;gap:8px;margin-top:14px;}
.rp-cx button{font-family:inherit;font-size:12.5px;font-weight:700;padding:9px 15px;cursor:pointer;border:1px solid var(--card-brd,rgba(255,255,255,.14));background:transparent;color:inherit;}
.rp-cx button.rp-ok{background:var(--vermelho,#FF5252);border-color:transparent;color:#fff;}
.rp-cx button:disabled{opacity:.5;cursor:default;}`;
    document.head.appendChild(s);
  }

  async function pendentes(sb) {
    const m = new Map();
    const { data, error } = await sb.from('ativo_remocao').select('*').eq('status', 'pendente');
    if (error) return m;
    (data || []).forEach(r => m.set(norm(r.placa), r));
    return m;
  }
  async function situacao(sb, placa) {
    const { data, error } = await sb.from('ativo_remocao').select('*').eq('placa', norm(placa))
      .order('solicitado_em', { ascending: false }).limit(1);
    if (error) return { erro: error };
    return (data && data[0]) || null;
  }

  async function abre({ sb, placa, unidade, admin, aoTerminar }) {
    estilo();
    let ov = document.getElementById('rp-ov');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'rp-ov'; ov.className = 'rp-ov';
      ov.innerHTML = `<div class="rp-cx" role="dialog"><h3 id="rp-tit"></h3><div class="rp-sub" id="rp-sub"></div>
        <div id="rp-st"></div>
        <div id="rp-form"><label for="rp-mot">Motivo</label><textarea id="rp-mot" placeholder="ex.: veículo devolvido à locadora em 05/12"></textarea></div>
        <div class="rp-msg" id="rp-msg"></div>
        <div class="rp-pe"><button id="rp-x">Fechar</button><button id="rp-canc" style="display:none">Cancelar a solicitação</button><button class="rp-ok" id="rp-go"></button></div></div>`;
      document.body.appendChild(ov);
      ov.addEventListener('click', e => { if (e.target === ov) ov.classList.remove('on'); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov.classList.contains('on')) { e.stopPropagation(); ov.classList.remove('on'); } }, true);
      ov.querySelector('#rp-x').onclick = () => ov.classList.remove('on');
    }
    const $ = id => ov.querySelector('#' + id);
    const pl = norm(placa);
    $('rp-tit').textContent = (admin ? 'Remover placa · ' : 'Solicitar remoção · ') + pl;
    $('rp-sub').innerHTML = admin
      ? `Tira a placa do cadastro da ${esc(unidade)}. Fica registrado em Remoção de Placas, onde dá para desfazer.`
      : `O pedido vai para os administradores validarem. Enquanto isso a placa continua no cadastro da ${esc(unidade)}.`;
    $('rp-mot').value = ''; $('rp-msg').textContent = '';
    $('rp-go').textContent = admin ? 'Remover placa' : 'Solicitar remoção';
    $('rp-go').disabled = false; $('rp-form').style.display = ''; $('rp-go').style.display = ''; $('rp-canc').style.display = 'none';
    $('rp-st').innerHTML = '';
    ov.classList.add('on');
    setTimeout(() => $('rp-mot').focus(), 40);

    const s = await situacao(sb, pl);
    if (s && s.erro) {
      if (semTabela(s.erro)) { $('rp-msg').textContent = 'A remoção de placa ainda não está no banco: rode o scripts/ativo-remocao.sql no SQL Editor.'; $('rp-go').disabled = true; }
    } else if (s && s.status === 'pendente') {
      $('rp-st').innerHTML = `<div class="rp-st">Remoção solicitada em ${esc(dt(s.solicitado_em))} por ${esc(s.solicitado_nome || '—')}: <i>${esc(s.motivo || '')}</i>. Aguardando validação.</div>`;
      $('rp-form').style.display = 'none'; $('rp-go').style.display = 'none';
      $('rp-canc').style.display = '';
      $('rp-canc').onclick = async () => {
        $('rp-canc').disabled = true;
        const { error } = await sb.rpc('ativo_remocao_cancelar', { p_id: s.id });
        $('rp-canc').disabled = false;
        if (error) { $('rp-msg').textContent = error.message; return; }
        ov.classList.remove('on'); aoTerminar && aoTerminar({ status: 'cancelado' });
      };
    } else if (s && s.status === 'recusado') {
      $('rp-st').innerHTML = `<div class="rp-st">O último pedido (${esc(dt(s.solicitado_em))}) foi recusado por ${esc(s.decidido_nome || '—')}${s.obs_decisao ? ': <i>' + esc(s.obs_decisao) + '</i>' : ''}.</div>`;
    }

    $('rp-go').onclick = async () => {
      const motivo = $('rp-mot').value.trim();
      if (!motivo) { $('rp-msg').textContent = 'Escreva o motivo da remoção.'; $('rp-mot').focus(); return; }
      $('rp-go').disabled = true; $('rp-msg').textContent = '';
      const { data, error } = await sb.rpc('ativo_remocao_solicitar', { p_placa: pl, p_unidade: unidade, p_motivo: motivo });
      $('rp-go').disabled = false;
      if (error) { $('rp-msg').textContent = semTabela(error) ? 'Rode o scripts/ativo-remocao.sql no SQL Editor.' : error.message; return; }
      ov.classList.remove('on');
      aoTerminar && aoTerminar(data || {});
    };
  }

  window.RemocaoPlaca = { pendentes, situacao, abre, norm };
})();
