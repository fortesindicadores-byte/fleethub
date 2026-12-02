-- Observações dos painéis (Renan, 02/12/2026: "Nos cenários, deve ter aquela caixa de observações igual da RPS").
-- Uma linha por chave = painel|visão|período (ex.: vf|fct1|OUT/26). Lida por assets/obs-caixa.js.
-- Leitura: todo logado. Escrita: administradores. Reexecutável.
create table if not exists public.obs_painel (
  chave        text primary key,
  texto        text not null default '',
  updated_at   timestamptz not null default now(),
  updated_by   uuid references auth.users(id) on delete set null,
  updated_nome text
);
alter table public.obs_painel enable row level security;

create or replace function public.obs_painel_touch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
    select coalesce(nullif(u.raw_user_meta_data->>'name',''), u.email) into new.updated_nome
      from auth.users u where u.id = auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists obs_painel_touch on public.obs_painel;
create trigger obs_painel_touch before insert or update on public.obs_painel
  for each row execute function public.obs_painel_touch();

drop policy if exists obs_painel_ler on public.obs_painel;
create policy obs_painel_ler on public.obs_painel for select to authenticated using (true);
drop policy if exists obs_painel_gravar on public.obs_painel;
create policy obs_painel_gravar on public.obs_painel for insert to authenticated with check (public.fca_is_admin());
drop policy if exists obs_painel_mudar on public.obs_painel;
create policy obs_painel_mudar on public.obs_painel for update to authenticated using (public.fca_is_admin()) with check (public.fca_is_admin());
grant select, insert, update on public.obs_painel to authenticated;
