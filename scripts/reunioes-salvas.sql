-- ============================================================
-- REUNIÕES SALVAS (Renan, 01/12/2026): o PDF da RPM e da RPS, por unidade e
-- período, guardado no portal. O Salvar das duas páginas manda o PDF ao bucket
-- `reunioes` (Storage) e grava a linha aqui; a página /reunioes/salvas/ lista.
-- Reexecutável. Colar inteiro no SQL Editor do Supabase.
-- ============================================================

-- 1) a tabela: uma linha por tipo × sigla × período (salvar de novo substitui)
create table if not exists public.reuniao_salva (
  id           uuid primary key default gen_random_uuid(),
  tipo         text not null check (tipo in ('RPM','RPS')),
  sigla        text not null,                       -- a unidade como a tela mostra (CGR, MCC…)
  unidade      text not null,                       -- o 1º código com tier do acesso de quem salvou (registro)
  periodo      text not null,                       -- RPM: AAAA-MM · RPS: o domingo da semana, AAAA-MM-DD
  titulo       text not null default '',
  caminho      text not null,                       -- TIPO/SIGLA/PERIODO.pdf no bucket
  paginas      int,
  tamanho      int,
  created_at   timestamptz not null default now(),
  created_by   uuid references auth.users(id) on delete set null,
  updated_at   timestamptz not null default now(),
  updated_by   uuid references auth.users(id) on delete set null,
  updated_nome text,
  unique (tipo, sigla, periodo)
);

-- 2) quem pode: admin, ou quem tem a sigla entre as unidades do perfil
--    (MCC T1 e MCC T2 são a mesma reunião: a RPM e a RPS são por sigla)
create or replace function public.reuniao_pode(s text) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.fca_is_admin() or coalesce(s = any (
           select split_part(trim(x), ' ', 1) from unnest(string_to_array(
             (select unidade from public.fca_profiles where user_id = auth.uid()), ',')) as x
         ), false);
$$;

-- 3) carimbo de quem salvou (o nome do login, para a lista)
create or replace function public.reuniao_salva_touch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
    if tg_op = 'INSERT' then new.created_by := auth.uid(); end if;
    select coalesce(nullif(u.raw_user_meta_data->>'name',''), split_part(u.email,'@',1))
      into new.updated_nome from auth.users u where u.id = auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists reuniao_salva_touch on public.reuniao_salva;
create trigger reuniao_salva_touch before insert or update on public.reuniao_salva
  for each row execute function public.reuniao_salva_touch();

-- 4) RLS
alter table public.reuniao_salva enable row level security;
drop policy if exists reuniao_salva_sel on public.reuniao_salva;
create policy reuniao_salva_sel on public.reuniao_salva for select to authenticated using (public.reuniao_pode(sigla));
drop policy if exists reuniao_salva_ins on public.reuniao_salva;
create policy reuniao_salva_ins on public.reuniao_salva for insert to authenticated with check (public.reuniao_pode(sigla));
drop policy if exists reuniao_salva_upd on public.reuniao_salva;
create policy reuniao_salva_upd on public.reuniao_salva for update to authenticated using (public.reuniao_pode(sigla)) with check (public.reuniao_pode(sigla));
drop policy if exists reuniao_salva_del on public.reuniao_salva;
create policy reuniao_salva_del on public.reuniao_salva for delete to authenticated using (public.reuniao_pode(sigla));
grant select, insert, update, delete on public.reuniao_salva to authenticated;

-- 5) o bucket dos PDFs (privado; o portal abre por endereço assinado) e as regras dele:
--    o caminho é TIPO/SIGLA/PERIODO.pdf, e a sigla do caminho decide quem pode
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('reunioes', 'reunioes', false, 52428800, array['application/pdf'])
  on conflict (id) do update set public = false, file_size_limit = 52428800, allowed_mime_types = array['application/pdf'];
drop policy if exists reunioes_sel on storage.objects;
create policy reunioes_sel on storage.objects for select to authenticated
  using (bucket_id = 'reunioes' and public.reuniao_pode(split_part(name, '/', 2)));
drop policy if exists reunioes_ins on storage.objects;
create policy reunioes_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'reunioes' and public.reuniao_pode(split_part(name, '/', 2)));
drop policy if exists reunioes_upd on storage.objects;
create policy reunioes_upd on storage.objects for update to authenticated
  using (bucket_id = 'reunioes' and public.reuniao_pode(split_part(name, '/', 2)))
  with check (bucket_id = 'reunioes' and public.reuniao_pode(split_part(name, '/', 2)));
drop policy if exists reunioes_del on storage.objects;
create policy reunioes_del on storage.objects for delete to authenticated
  using (bucket_id = 'reunioes' and public.reuniao_pode(split_part(name, '/', 2)));

-- conferência
select count(*) as reunioes_salvas from public.reuniao_salva;
select id, public, file_size_limit from storage.buckets where id = 'reunioes';
