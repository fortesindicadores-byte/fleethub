-- ============================================================
-- Frota de Elite · isenções por placa (Renan, 18/12/2026, pleito de Pelotas: placas que saíram da unidade no
-- xadrez da Ambev e não puderam fazer o CIVF). A placa listada conta SEM desconto no indicador, nas vigências
-- de 'de' até 'ate' (AAAA-MM; ate vazio = sem fim). Lida pelo assets/gerot-base.js (Frota de Elite, Gerot,
-- Scorecard). As placas ficam no banco, nunca no repositório. Reexecutável.
-- ============================================================
create table if not exists public.elite_isencao (
  id_isencao  bigint generated always as identity primary key,
  indicador   text not null check (indicador in ('civf','stress-test-frota','stress-test-empilhadeira')),
  id          text not null,               -- placa ou chassi, como o Ginfo escreve (casa pela placa Mercosul)
  unidade     text,                        -- só para leitura humana; o casamento é pela placa
  de          text not null check (de ~ '^\d{4}-\d{2}$'),
  ate         text check (ate is null or ate ~ '^\d{4}-\d{2}$'),
  motivo      text,
  criado_por  uuid default auth.uid() references auth.users(id) on delete set null,
  criado_em   timestamptz not null default now()
);
alter table public.elite_isencao enable row level security;
drop policy if exists elite_isencao_sel on public.elite_isencao;
create policy elite_isencao_sel on public.elite_isencao for select to authenticated using (true);
drop policy if exists elite_isencao_ins on public.elite_isencao;
create policy elite_isencao_ins on public.elite_isencao for insert to authenticated with check (public.fca_is_admin());
drop policy if exists elite_isencao_upd on public.elite_isencao;
create policy elite_isencao_upd on public.elite_isencao for update to authenticated using (public.fca_is_admin()) with check (public.fca_is_admin());
drop policy if exists elite_isencao_del on public.elite_isencao;
create policy elite_isencao_del on public.elite_isencao for delete to authenticated using (public.fca_is_admin());
grant select on public.elite_isencao to authenticated;
