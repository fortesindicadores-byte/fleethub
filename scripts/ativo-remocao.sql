-- ============================================================================
--  Remoção de placa: a unidade solicita, o admin valida (Renan, 11/12/2026:
--  "crie um remover placa, que a unidade solicita a remoção e os admins
--  validam em algum lugar").
--
--  Vale para o cadastro que o PORTAL mantém (ativos_manual: hoje a Anhanguera,
--  que não está no Ginfo). A placa do Ginfo sai pelo próprio Ginfo.
--
--  ativo_remocao        uma linha por solicitação (pendente → aprovado/recusado/
--                       cancelado; aprovado → desfeito). Guarda a cópia da linha
--                       do cadastro na aprovação, para poder desfazer.
--  ativo_remocao_solicitar(placa, unidade, motivo)
--                       a unidade pede; se quem pede é admin, já aprova.
--  ativo_remocao_decidir(id, aprovar, obs)   só admin; aprovar apaga do cadastro.
--  ativo_remocao_cancelar(id)                quem pediu (ou admin), enquanto pendente.
--  ativo_remocao_desfazer(id)                só admin; devolve a linha ao cadastro.
--
--  E a regra do cadastro muda: apagar de ativos_manual passa a ser SÓ admin
--  (antes a unidade apagava direto). Rodar no SQL Editor; roda mais de uma vez.
-- ============================================================================

create table if not exists public.ativo_remocao (
  id              uuid primary key default gen_random_uuid(),
  placa           text not null,                 -- normalizada (sem espaço, caixa alta)
  unidade         text not null,                 -- código do portal (ANG…)
  motivo          text,
  status          text not null default 'pendente'
                  check (status in ('pendente','aprovado','recusado','cancelado','desfeito')),
  dados           jsonb,                          -- a linha de ativos_manual apagada (para desfazer)
  solicitado_por  uuid references auth.users(id) on delete set null,
  solicitado_nome text,
  solicitado_em   timestamptz not null default now(),
  decidido_por    uuid references auth.users(id) on delete set null,
  decidido_nome   text,
  decidido_em     timestamptz,
  obs_decisao     text
);
create unique index if not exists ativo_remocao_pend_uk on public.ativo_remocao (placa) where status = 'pendente';
create index if not exists ativo_remocao_status_idx on public.ativo_remocao (status, solicitado_em desc);

alter table public.ativo_remocao enable row level security;
drop policy if exists ativo_remocao_sel on public.ativo_remocao;
create policy ativo_remocao_sel on public.ativo_remocao for select to authenticated
  using (public.fca_is_admin() or public.fca_has_unit(unidade));
-- escrita só pelas funções abaixo (sem policy de insert/update/delete)

-- nome de quem está logado (o mesmo critério do reuniao_salva)
create or replace function public._ativo_remocao_quem() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(fp.nome,''), nullif(u.raw_user_meta_data->>'name',''), split_part(u.email,'@',1))
    from auth.users u left join public.fca_profiles fp on fp.user_id = u.id
   where u.id = auth.uid();
$$;
revoke all on function public._ativo_remocao_quem() from public, anon;

create or replace function public.ativo_remocao_decidir(p_id uuid, p_aprovar boolean, p_obs text default null)
returns public.ativo_remocao
language plpgsql security definer set search_path = public as $$
declare v public.ativo_remocao; d jsonb;
begin
  if auth.uid() is null or not public.fca_is_admin() then raise exception 'só administrador valida a remoção'; end if;
  select * into v from public.ativo_remocao where id = p_id for update;
  if not found then raise exception 'solicitação não encontrada'; end if;
  if v.status <> 'pendente' then raise exception 'esta solicitação já foi %', v.status; end if;
  if p_aprovar then
    select to_jsonb(a) into d from public.ativos_manual a
     where upper(regexp_replace(a.placa,'[^A-Za-z0-9]','','g')) = v.placa limit 1;
    delete from public.ativos_manual a where upper(regexp_replace(a.placa,'[^A-Za-z0-9]','','g')) = v.placa;
  end if;
  update public.ativo_remocao
     set status = case when p_aprovar then 'aprovado' else 'recusado' end,
         dados = d, decidido_por = auth.uid(), decidido_nome = public._ativo_remocao_quem(),
         decidido_em = now(), obs_decisao = nullif(trim(coalesce(p_obs,'')),'')
   where id = p_id returning * into v;
  return v;
end $$;

create or replace function public.ativo_remocao_solicitar(p_placa text, p_unidade text, p_motivo text)
returns public.ativo_remocao
language plpgsql security definer set search_path = public as $$
declare v public.ativo_remocao; pl text := upper(regexp_replace(coalesce(p_placa,''),'[^A-Za-z0-9]','','g'));
begin
  if auth.uid() is null then raise exception 'entre pelo hub para solicitar'; end if;
  if pl = '' then raise exception 'informe a placa'; end if;
  if not (public.fca_is_admin() or public.fca_has_unit(p_unidade)) then raise exception 'sem acesso à unidade %', p_unidade; end if;
  if nullif(trim(coalesce(p_motivo,'')),'') is null then raise exception 'informe o motivo da remoção'; end if;
  if exists (select 1 from public.ativo_remocao where placa = pl and status = 'pendente') then
    raise exception 'a placa % já tem uma solicitação aguardando validação', pl;
  end if;
  insert into public.ativo_remocao (placa, unidade, motivo, solicitado_por, solicitado_nome)
  values (pl, p_unidade, trim(p_motivo), auth.uid(), public._ativo_remocao_quem())
  returning * into v;
  if public.fca_is_admin() then v := public.ativo_remocao_decidir(v.id, true, 'removida por administrador'); end if;
  return v;
end $$;

create or replace function public.ativo_remocao_cancelar(p_id uuid)
returns public.ativo_remocao
language plpgsql security definer set search_path = public as $$
declare v public.ativo_remocao;
begin
  select * into v from public.ativo_remocao where id = p_id for update;
  if not found then raise exception 'solicitação não encontrada'; end if;
  if not (public.fca_is_admin() or v.solicitado_por = auth.uid()) then raise exception 'só quem pediu cancela'; end if;
  if v.status <> 'pendente' then raise exception 'esta solicitação já foi %', v.status; end if;
  update public.ativo_remocao set status = 'cancelado', decidido_por = auth.uid(),
         decidido_nome = public._ativo_remocao_quem(), decidido_em = now()
   where id = p_id returning * into v;
  return v;
end $$;

create or replace function public.ativo_remocao_desfazer(p_id uuid)
returns public.ativo_remocao
language plpgsql security definer set search_path = public as $$
declare v public.ativo_remocao;
begin
  if auth.uid() is null or not public.fca_is_admin() then raise exception 'só administrador desfaz'; end if;
  select * into v from public.ativo_remocao where id = p_id for update;
  if not found then raise exception 'solicitação não encontrada'; end if;
  if v.status <> 'aprovado' then raise exception 'só desfaz remoção aprovada'; end if;
  if v.dados is not null then
    insert into public.ativos_manual select * from jsonb_populate_record(null::public.ativos_manual, v.dados)
    on conflict (placa) do nothing;
  end if;
  update public.ativo_remocao set status = 'desfeito', decidido_por = auth.uid(),
         decidido_nome = public._ativo_remocao_quem(), decidido_em = now()
   where id = p_id returning * into v;
  return v;
end $$;

revoke all on function public.ativo_remocao_decidir(uuid, boolean, text) from public, anon;
revoke all on function public.ativo_remocao_solicitar(text, text, text) from public, anon;
revoke all on function public.ativo_remocao_cancelar(uuid) from public, anon;
revoke all on function public.ativo_remocao_desfazer(uuid) from public, anon;
grant execute on function public.ativo_remocao_decidir(uuid, boolean, text) to authenticated;
grant execute on function public.ativo_remocao_solicitar(text, text, text) to authenticated;
grant execute on function public.ativo_remocao_cancelar(uuid) to authenticated;
grant execute on function public.ativo_remocao_desfazer(uuid) to authenticated;
grant select on public.ativo_remocao to authenticated;

-- o cadastro manual: apagar passa a ser só admin (a unidade solicita a remoção)
drop policy if exists ativos_manual_delete on public.ativos_manual;
create policy ativos_manual_delete on public.ativos_manual for delete
  using (public.fca_is_admin());
