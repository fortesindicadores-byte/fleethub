-- Plano de Trabalho (governança anual do time de frota) — /plano-trabalho/
-- Uma linha por bloco editável, chave "<ano>|<bloco>" (texto em HTML simples ou tabela em JSON).
-- Leitura e escrita só de admin. Reexecutável.
create table if not exists public.plano_trabalho(
  chave        text primary key,
  valor        text,
  updated_by   uuid references auth.users(id) on delete set null,
  updated_nome text,
  updated_at   timestamptz not null default now()
);
alter table public.plano_trabalho enable row level security;

drop policy if exists plano_trabalho_sel on public.plano_trabalho;
drop policy if exists plano_trabalho_ins on public.plano_trabalho;
drop policy if exists plano_trabalho_upd on public.plano_trabalho;
drop policy if exists plano_trabalho_del on public.plano_trabalho;
create policy plano_trabalho_sel on public.plano_trabalho for select to authenticated using (public.fca_is_admin());
create policy plano_trabalho_ins on public.plano_trabalho for insert to authenticated with check (public.fca_is_admin());
create policy plano_trabalho_upd on public.plano_trabalho for update to authenticated using (public.fca_is_admin()) with check (public.fca_is_admin());
create policy plano_trabalho_del on public.plano_trabalho for delete to authenticated using (public.fca_is_admin());

create or replace function public.plano_trabalho_touch() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is not null then
    new.updated_by := auth.uid();
    select coalesce(nullif(u.raw_user_meta_data->>'name',''), split_part(u.email,'@',1))
      into new.updated_nome from auth.users u where u.id = auth.uid();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists plano_trabalho_touch on public.plano_trabalho;
create trigger plano_trabalho_touch before insert or update on public.plano_trabalho
  for each row execute function public.plano_trabalho_touch();

grant select, insert, update, delete on public.plano_trabalho to authenticated;
