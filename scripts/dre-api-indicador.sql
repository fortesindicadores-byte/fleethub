-- ============================================================
-- Painel de Metas da Diretoria: realizado de EBITDA e de Perdas pela API da TI
-- (Renan, 22/12/2026: "O realizado painel de metas do diretor, falando de Ebitda e
--  Perdas, pode automatizar também. Restante está tudo lá no sheets")
--
-- Uma linha por mês e indicador, gravada pelo DRE API Robot (06:20 e 13:20):
--   ebitda = ( = ) EBITDA (estrutura 499), total do recorte das abas
--   perdas = ( - ) Perdas Operacionais (estrutura 237), total do recorte das abas
--   remunerado = o da Bússola no mês importado (é a META do EBITDA no painel)
-- Roda inteiro e de novo sem estragar nada.
-- ============================================================
create table if not exists public.dre_api_indicador (
  vigencia     text not null,                 -- MM/AAAA
  ano          int  not null,
  mes          int  not null,
  indicador    text not null check (indicador in ('ebitda','perdas')),
  cod_dre      text not null,
  realizado    numeric not null,
  remunerado   numeric,
  projetos     int,
  carregado_em timestamptz not null default now(),
  primary key (ano, mes, indicador)
);
alter table public.dre_api_indicador enable row level security;
drop policy if exists dre_api_indicador_le on public.dre_api_indicador;
create policy dre_api_indicador_le on public.dre_api_indicador for select to authenticated using (true);
grant select on public.dre_api_indicador to authenticated;
grant all on public.dre_api_indicador to service_role;

-- conferência
-- select vigencia, indicador, cod_dre, projetos, carregado_em from public.dre_api_indicador order by ano, mes, indicador;
