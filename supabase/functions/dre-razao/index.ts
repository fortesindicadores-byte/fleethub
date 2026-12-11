// Ponte para arquivos da API da TI (o razão do DRE vem em Excel).
// A external-api da Conlog só responde para dentro do Brasil e o banco só guarda
// texto, então o Excel passa por aqui. O robô chama com o cabeçalho
// x-region: sa-east-1 (a função roda em São Paulo) e x-ponte = o segredo
// 'dre_ponte_token' de portal_segredo. Usuário e senha da API também ficam lá.
// No Supabase: Edge Functions → Deploy a new function → nome dre-razao,
// colar este arquivo e DESLIGAR "Verify JWT" (a conferência é o x-ponte).
const BASE = 'https://operacionalms.conlogsa.com.br/external-api';
const SB = Deno.env.get('SUPABASE_URL')!;
const SVC = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

async function segredos(): Promise<Record<string, string>> {
  const r = await fetch(`${SB}/rest/v1/portal_segredo?select=chave,valor&chave=in.(dre_api_user,dre_api_pass,dre_ponte_token)`, {
    headers: { apikey: SVC, Authorization: `Bearer ${SVC}` },
  });
  if (!r.ok) throw new Error(`portal_segredo HTTP ${r.status}`);
  const o: Record<string, string> = {};
  for (const x of await r.json()) o[x.chave] = x.valor;
  return o;
}

let token: { v: string; ate: number } | null = null;

Deno.serve(async (req) => {
  try {
    const s = await segredos();
    if (!s.dre_ponte_token || req.headers.get('x-ponte') !== s.dre_ponte_token) {
      return new Response('não autorizado', { status: 401 });
    }
    const { caminho } = await req.json();
    if (typeof caminho !== 'string' || !caminho.startsWith('/api/v1/') || caminho.includes('..') || /\s/.test(caminho)) {
      return new Response('caminho inválido', { status: 400 });
    }
    if (!token || token.ate < Date.now()) {
      const l = await fetch(`${BASE}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: s.dre_api_user, password: s.dre_api_pass }),
      });
      if (!l.ok) return new Response(`login da API HTTP ${l.status}`, { status: 502 });
      token = { v: (await l.json()).access_token, ate: Date.now() + 10 * 60 * 1000 };
    }
    const r = await fetch(BASE + caminho, { headers: { Authorization: `Bearer ${token.v}` } });
    return new Response(r.body, {
      status: r.status,
      headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' },
    });
  } catch (e) {
    return new Response(`erro na ponte: ${(e as Error).message}`, { status: 500 });
  }
});
