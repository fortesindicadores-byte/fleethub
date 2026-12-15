-- ============================================================
-- RPS de Frota: o que a unidade escreve na reunião (Renan, 15/12/2026)
--   tor              a TOR (termos de referência) e os participantes
--   chamada|<semana> a chamada da semana (presente, ausente, justificado)
--   ind              indicadores personalizados (os do portal que aparecem e os da unidade)
--   manual|<mês>     valores lançados à mão no Gerot (quando a leitura não veio)
--   plano|<semana>   plano de manutenção semanal (preventivas e corretivas)
--   dto              cronograma de DTO da frota
-- Uma linha por reunião (sigla: BLC, MCC, CBA T1, CBA T2…) × chave, com o conteúdo em JSON.
-- Quem lê e grava: admin ou quem tem a unidade no perfil. Pode rodar mais de uma vez.
-- ============================================================
create table if not exists public.rps_dado (
  sigla        text        not null,
  chave        text        not null,
  dados        jsonb       not null default '{}'::jsonb,
  updated_at   timestamptz not null default now(),
  updated_by   uuid        references auth.users(id) on delete set null,
  updated_nome text,
  primary key (sigla, chave)
);

-- quem pode: admin, ou a sigla da reunião entre as unidades do perfil
-- (Cuiabá tem duas reuniões: CBA T2 = CDD; CBA T1 = Empurrada e Armazém)
create or replace function public.rps_pode(s text) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.fca_is_admin() or exists (
    select 1
      from unnest(string_to_array(upper(coalesce(
             (select unidade from public.fca_profiles where user_id = auth.uid()), '')), ',')) as x
     where trim(x) <> ''
       and case when trim(s) like 'CBA %'
                then (case when trim(x) = 'CBA T2' then 'CBA T2'
                           when trim(x) like 'CBA %' then 'CBA T1' else '' end) = trim(s)
                else split_part(trim(x), ' ', 1) = trim(s) end);
$$;
revoke all on function public.rps_pode(text) from public;
grant execute on function public.rps_pode(text) to authenticated;

-- carimbo de quem gravou (não carimba quando só a autoria muda, na remoção do usuário)
create or replace function public.rps_dado_touch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.dados is not distinct from old.dados then return new; end if;
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
    select coalesce(nullif(u.raw_user_meta_data->>'name',''), split_part(u.email,'@',1))
      into new.updated_nome from auth.users u where u.id = auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists rps_dado_touch on public.rps_dado;
create trigger rps_dado_touch before insert or update on public.rps_dado
  for each row execute function public.rps_dado_touch();

alter table public.rps_dado enable row level security;
drop policy if exists rps_dado_sel on public.rps_dado;
create policy rps_dado_sel on public.rps_dado for select to authenticated using (public.rps_pode(sigla));
drop policy if exists rps_dado_ins on public.rps_dado;
create policy rps_dado_ins on public.rps_dado for insert to authenticated with check (public.rps_pode(sigla));
drop policy if exists rps_dado_upd on public.rps_dado;
create policy rps_dado_upd on public.rps_dado for update to authenticated using (public.rps_pode(sigla)) with check (public.rps_pode(sigla));
drop policy if exists rps_dado_del on public.rps_dado;
create policy rps_dado_del on public.rps_dado for delete to authenticated using (public.rps_pode(sigla));
grant select, insert, update, delete on public.rps_dado to authenticated;

-- conferência
select count(*) as linhas, count(distinct sigla) as reunioes from public.rps_dado;
