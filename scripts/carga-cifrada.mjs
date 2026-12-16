// ============================================================================
// Carga Cifrada (16/12/2026): grava no banco linhas que não podem ficar legíveis
// num repositório público (o book do DPO/VPO, planos de ação com nomes). O
// arquivo chega CIFRADO (X25519 + HKDF + AES-256-GCM) num commit do branch de
// trabalho; a chave privada é derivada da service key, que só o Actions tem.
//   MODO=chave   imprime a chave PÚBLICA (com ela se cifra o arquivo)
//   MODO=ensaio  decifra e confere (tabelas permitidas, linhas), sem gravar
//   MODO=gravar  apaga o conteúdo das tabelas do arquivo e grava de novo
// O arquivo decifrado é { tabela: [linhas] }. Só as tabelas de PERMITIDAS.
// O log só leva contagens.
// ============================================================================
import crypto from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';
const SB_URL = process.env.SB_URL || 'https://lozwipoeacpvplgkrxkq.supabase.co';
const KEY = process.env.GEM_SUPABASE_SERVICE_KEY;
if (!KEY) { console.error('GEM_SUPABASE_SERVICE_KEY ausente'); process.exit(1); }
const MODO = (process.env.MODO || 'chave').trim();
const ARQ = process.env.CARGA_ARQ || '/tmp/carga.enc';
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
/* tabela → coluna que nunca é nula (para o "apaga tudo" do PostgREST, que exige um filtro) */
const PERMITIDAS = { dpo_book: 'cod', dpo_avaliacao: 'cod', dpo_acao: 'acao', dpo_gerot_modelo: 'ordem' };

const seed = crypto.createHash('sha256').update('gem-carga-cifrada-v1|' + KEY).digest();
const priv = crypto.createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), seed]), format: 'der', type: 'pkcs8' });
const pubRaw = crypto.createPublicKey(priv).export({ format: 'der', type: 'spki' }).subarray(-32);
if (MODO === 'chave') { console.log('CHAVE PUBLICA: ' + pubRaw.toString('base64')); process.exit(0); }
if (MODO !== 'ensaio' && MODO !== 'gravar') { console.error('MODO inválido: ' + MODO); process.exit(1); }

const env = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const epk = crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b656e032100', 'hex'), Buffer.from(env.epk, 'base64')]), format: 'der', type: 'spki' });
const seg = crypto.diffieHellman({ privateKey: priv, publicKey: epk });
const k = Buffer.from(crypto.hkdfSync('sha256', seg, Buffer.from(env.epk, 'base64'), Buffer.from('gem-carga-cifrada'), 32));
const dec = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(env.iv, 'base64'));
dec.setAuthTag(Buffer.from(env.tag, 'base64'));
const dados = JSON.parse(zlib.gunzipSync(Buffer.concat([dec.update(Buffer.from(env.ct, 'base64')), dec.final()])).toString('utf8'));

let erro = 0;
for (const [tab, linhas] of Object.entries(dados)) {
  if (!PERMITIDAS[tab]) { console.log(`::error::tabela ${tab} não está na lista permitida`); erro++; continue; }
  if (!Array.isArray(linhas)) { console.log(`::error::${tab}: o conteúdo não é uma lista`); erro++; continue; }
  /* o PostgREST exige as mesmas chaves em todas as linhas do lote */
  const chaves = [...new Set(linhas.flatMap(l => Object.keys(l)))];
  const lote = linhas.map(l => Object.fromEntries(chaves.map(c => [c, l[c] === undefined ? null : l[c]])));
  const r0 = await fetch(`${SB_URL}/rest/v1/${tab}?select=${PERMITIDAS[tab]}&limit=1`, { headers: H });
  console.log(`${tab}: ${lote.length} linha(s) · ${chaves.length} coluna(s) · tabela no banco: ${r0.ok ? 'existe' : 'NÃO EXISTE (' + r0.status + ')'}`);
  if (!r0.ok) { erro++; continue; }
  if (MODO !== 'gravar') continue;
  const del = await fetch(`${SB_URL}/rest/v1/${tab}?${PERMITIDAS[tab]}=not.is.null`, { method: 'DELETE', headers: H });
  if (!del.ok) { console.log(`::error::${tab}: não apagou (${del.status})`); erro++; continue; }
  let grav = 0;
  for (let i = 0; i < lote.length; i += 200) {
    const w = await fetch(`${SB_URL}/rest/v1/${tab}`, { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify(lote.slice(i, i + 200)) });
    if (!w.ok) { console.log(`::error::${tab}: não gravou o lote ${i} (${w.status}) ${(await w.text()).slice(0, 160).replace(/"[^"]{12,}"/g, '"…"')}`); erro++; break; }
    grav += Math.min(200, lote.length - i);
  }
  console.log(`${tab}: gravadas ${grav}`);
}
if (MODO !== 'gravar') console.log('ENSAIO: nada gravado.');
process.exit(erro ? 1 : 0);
