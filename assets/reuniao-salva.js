/* ══════════════════════════════════════════════════════════════
   REUNIÕES SALVAS (Renan, 01/12/2026: "as reuniões RPM e RPS seria legal ter um
   Salvar, e um local onde ele pudessem pegar esses arquivos… ela fica lá com
   título e semana em PDF. Se ele entrar de novo, e modificar, fica lá salva.
   Depois que virar a semana ele pode ir lá consultar").
   O Salvar da RPM e da RPS gera o PDF do deck (o mesmo do Gerar PDF), manda ao
   Storage do Supabase (bucket `reunioes`, caminho TIPO/SIGLA/PERIODO.pdf) e
   grava a linha em `reuniao_salva` (scripts/reunioes-salvas.sql). Salvar de
   novo a mesma reunião substitui o arquivo e a linha. A página
   /reunioes/salvas/ lista, abre, baixa e apaga.
   ══════════════════════════════════════════════════════════════ */
window.ReuniaoSalva = (function () {
  const BUCKET = 'reunioes';
  const caminhoDe = (tipo, sigla, periodo) => `${tipo}/${sigla}/${periodo}.pdf`;
  const erroDe = e => { const m = (e && e.message) || String(e); return /bucket not found|reuniao_salva|schema cache|does not exist/i.test(m) ? m + ' (rode o scripts/reunioes-salvas.sql no SQL Editor)' : m; };

  // gera o PDF do deck e grava no portal; devolve a linha gravada
  async function salvar(o) {
    const aviso = o.aviso || (() => {});
    const r = await ApresBase.pdf(o.doc, o.nome || 'reuniao.pdf', aviso, { blob: true });
    aviso('Enviando ao portal…');
    const caminho = caminhoDe(o.tipo, o.sigla, o.periodo);
    const up = await o.sb.storage.from(BUCKET).upload(caminho, r.blob, { upsert: true, contentType: 'application/pdf' });
    if (up.error) throw new Error(erroDe(up.error));
    const linha = { tipo: o.tipo, sigla: o.sigla, unidade: o.unidade || o.sigla, periodo: o.periodo, titulo: o.titulo || '', caminho, paginas: r.n, tamanho: r.blob.size };
    const { data, error } = await o.sb.from('reuniao_salva').upsert(linha, { onConflict: 'tipo,sigla,periodo' }).select('id,updated_at,updated_nome');
    if (error) throw new Error(erroDe(error));
    return Object.assign(linha, (data && data[0]) || {});
  }
  // a linha já salva desta reunião (null se não há)
  async function existente(o) {
    const { data, error } = await o.sb.from('reuniao_salva').select('id,titulo,paginas,tamanho,updated_at,updated_nome,caminho').eq('tipo', o.tipo).eq('sigla', o.sigla).eq('periodo', o.periodo).maybeSingle();
    if (error) throw new Error(erroDe(error));
    return data || null;
  }
  async function listar(o) {
    const { data, error } = await o.sb.from('reuniao_salva').select('*').order('updated_at', { ascending: false });
    if (error) throw new Error(erroDe(error));
    return data || [];
  }
  // endereço temporário para abrir o PDF no navegador
  async function link(sb, caminho, seg) {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(caminho, seg || 300);
    if (error) throw new Error(erroDe(error));
    return data.signedUrl;
  }
  async function baixar(sb, linha) {
    const { data, error } = await sb.storage.from(BUCKET).download(linha.caminho);
    if (error) throw new Error(erroDe(error));
    const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = nomeArquivo(linha); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function apagar(sb, linha) {
    const rm = await sb.storage.from(BUCKET).remove([linha.caminho]); if (rm.error) throw new Error(erroDe(rm.error));
    const { error } = await sb.from('reuniao_salva').delete().eq('id', linha.id); if (error) throw new Error(erroDe(error));
  }
  async function renomear(sb, linha, titulo) {
    const { error } = await sb.from('reuniao_salva').update({ titulo }).eq('id', linha.id); if (error) throw new Error(erroDe(error));
  }
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const dISO = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  // rótulo do período: RPM = mês (out/26); RPS = semana (S48 · 22/11 a 28/11/2026)
  function periodoTxt(linha) {
    const p = String(linha.periodo || '');
    if (linha.tipo === 'RPS' && /^\d{4}-\d{2}-\d{2}$/.test(p)) {
      const d0 = new Date(p + 'T12:00:00'), d1 = new Date(d0); d1.setDate(d1.getDate() + 6);
      const j1 = new Date(d0.getFullYear(), 0, 1); j1.setDate(j1.getDate() - j1.getDay()); const n = Math.floor((d0 - j1) / (7 * 864e5)) + 1;   // a mesma conta do semN da RPS
      const dm = d => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
      return `S${n} · ${dm(d0)} a ${dm(d1)}/${d1.getFullYear()}`;
    }
    const m = p.match(/^(\d{4})-(\d{2})/); return m ? MES[+m[2] - 1] + '/' + m[1].slice(2) : p;
  }
  const nomeArquivo = linha => `${linha.tipo === 'RPS' ? 'RPQ' : linha.tipo}_${linha.sigla}_${linha.periodo}.pdf`;   // o tipo gravado segue 'RPS'; a reunião chama-se RPQ
  return { BUCKET, caminhoDe, salvar, existente, listar, link, baixar, apagar, renomear, periodoTxt, nomeArquivo, dISO };
})();
