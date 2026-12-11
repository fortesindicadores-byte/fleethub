-- DRE pela API da TI (Benner) — a ponte mora DENTRO do banco.
-- A external-api da Conlog só responde para dentro do Brasil: o GitHub (EUA) não
-- alcança, o Supabase alcança (testado em 11/12/2026, pedido 737 → HTTP 200).
-- O robô do GitHub chama public.dre_api(...) com a service key; quem faz o pedido
-- de verdade é o banco. Usuário e senha ficam em portal_segredo e nunca saem daqui:
-- o robô manda {{USER}}, {{PASS}} ou {{BASIC}} e a função troca na hora.
-- Reexecutável.

create extension if not exists http with schema extensions;

insert into public.portal_segredo (chave, valor) values
  ('dre_api_user', 'fleethub'),
  ('dre_api_pass', 'COLE_A_SENHA_AQUI')
on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();

create or replace function public.dre_api(
  p_metodo     text,
  p_caminho    text,                  -- ex.: /api/v1/benner/lancamentos_dre?ano=2026
  p_cabecalhos jsonb default '{}',
  p_corpo      text  default null,
  p_tipo       text  default null     -- content-type do corpo
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  base  constant text := 'https://operacionalms.conlogsa.com.br/external-api';
  u     text;
  s     text;
  basic text;
  hs    extensions.http_header[] := array[]::extensions.http_header[];
  k     text;
  v     text;
  corpo text := p_corpo;
  r     extensions.http_response;
  cab   jsonb := '{}';
  h     extensions.http_header;
begin
  if upper(p_metodo) not in ('GET','POST') then raise exception 'método não permitido'; end if;
  if p_caminho !~ '^/' or p_caminho ~ '\.\.' or p_caminho ~ '[[:space:]]' then
    raise exception 'caminho inválido';
  end if;

  select valor into u from portal_segredo where chave = 'dre_api_user';
  select valor into s from portal_segredo where chave = 'dre_api_pass';
  basic := replace(encode(convert_to(coalesce(u,'') || ':' || coalesce(s,''), 'UTF8'), 'base64'), E'\n', '');

  if corpo is not null then
    corpo := replace(replace(corpo, '{{USER}}', coalesce(u,'')), '{{PASS}}', coalesce(s,''));
  end if;
  for k, v in select * from jsonb_each_text(coalesce(p_cabecalhos, '{}')) loop
    v := replace(replace(replace(v, '{{BASIC}}', basic), '{{USER}}', coalesce(u,'')), '{{PASS}}', coalesce(s,''));
    hs := hs || extensions.http_header(k, v);
  end loop;

  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '240');
  r := extensions.http((upper(p_metodo), base || p_caminho, hs, p_tipo, corpo)::extensions.http_request);

  foreach h in array coalesce(r.headers, array[]::extensions.http_header[]) loop
    cab := cab || jsonb_build_object(lower(h.field), h.value);
  end loop;
  return jsonb_build_object('status', r.status, 'tipo', r.content_type, 'cab', cab, 'corpo', r.content);
end;
$$;

revoke all on function public.dre_api(text, text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.dre_api(text, text, jsonb, text, text) to service_role;

-- conferência: tem de voltar status 200 e o começo da documentação
select (public.dre_api('GET', '/openapi.json'))->>'status' as status,
       left((public.dre_api('GET', '/openapi.json'))->>'corpo', 80) as inicio;

-- ── pedido demorado: o banco pede pelo pg_net (sem o limite de tempo do comando)
--    e o robô busca a resposta depois. Só a service_role chama.
create or replace function public.dre_api_pede(p_caminho text, p_token text, p_timeout_ms int default 600000)
returns bigint
language plpgsql
security definer
set search_path = public, net
as $$
begin
  if p_caminho !~ '^/' or p_caminho ~ '\.\.' or p_caminho ~ '[[:space:]]' then
    raise exception 'caminho inválido';
  end if;
  return net.http_get(
    url := 'https://operacionalms.conlogsa.com.br/external-api' || p_caminho,
    headers := jsonb_build_object('Authorization', 'Bearer ' || p_token),
    timeout_milliseconds := least(greatest(p_timeout_ms, 5000), 900000)
  );
end;
$$;

create or replace function public.dre_api_resposta(p_id bigint)
returns jsonb
language sql
security definer
set search_path = public, net
as $$
  select jsonb_build_object('status', status_code, 'timed_out', timed_out, 'erro', error_msg,
                            'tipo', coalesce(headers->>'content-type', headers->>'Content-Type'), 'corpo', content)
  from net._http_response where id = p_id
$$;

revoke all on function public.dre_api_pede(text, text, int) from public, anon, authenticated;
revoke all on function public.dre_api_resposta(bigint) from public, anon, authenticated;
grant execute on function public.dre_api_pede(text, text, int) to service_role;
grant execute on function public.dre_api_resposta(bigint) to service_role;

-- ── ponte dos arquivos (Excel do razão): a Edge Function dre-razao confere este segredo
insert into public.portal_segredo (chave, valor)
values ('dre_ponte_token', encode(extensions.gen_random_bytes(24), 'hex'))
on conflict (chave) do nothing;
