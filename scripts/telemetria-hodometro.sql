-- Hodômetro da telemetria por placa e dia (Renan, 01/12/2026: consulta do km atual das placas,
-- coluna "Telemetria" da visão Hodômetro em /combustivel/postos/?vw=hodo).
-- Gravada pelo robô scripts/hodometro-telemetria.mjs (Geotab), uma linha por placa × dia.
-- Reexecutável.
create table if not exists public.telemetria_hodometro (
  placa        text        not null,                 -- chave Mercosul
  dia          date        not null,                 -- dia em Brasília
  fonte        text        not null default 'GEOTAB',
  placa_origem text,                                 -- como está no rastreador
  hodometro    numeric     not null,                 -- km no fim do dia
  lido_em      timestamptz,                          -- hora da leitura no rastreador
  updated_at   timestamptz not null default now(),
  primary key (placa, dia, fonte)
);
create index if not exists telemetria_hodometro_dia_idx on public.telemetria_hodometro (dia);

alter table public.telemetria_hodometro enable row level security;
drop policy if exists telemetria_hodometro_ler on public.telemetria_hodometro;
create policy telemetria_hodometro_ler on public.telemetria_hodometro
  for select to authenticated using (public.fca_is_admin());
grant select on public.telemetria_hodometro to authenticated;
-- escrita só da service_role (o robô), que não passa pela RLS

-- conferência
select count(*) as linhas, count(distinct placa) as placas, min(dia) as de, max(dia) as ate from public.telemetria_hodometro;
