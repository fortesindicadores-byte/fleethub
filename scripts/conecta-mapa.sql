-- ============================================================
-- Mapas da frota própria pela API da TI (Conecta · 2art), gravados pelo
-- robô scripts/conecta-mapas.mjs (Renan, 18/12/2026: "comece com o 2art").
--
-- Uma linha por MAPA: dia, unidade, entrega (ROTA/AS), carga atual, tipo
-- (prim = Roteiriz/Extra · mkt = MKT/Recolha · rec = recarga · not = noturna ·
-- outro = sem carga), placa, km previsto do Roadshow, horários, caixas, HL,
-- peso e o valor faturado. NÃO guarda CPF nem matrícula (a API manda; o robô
-- descarta). Cada rodada apaga e regrava o mês × unidade que a API respondeu.
-- Hoje a API só traz a frota PADRÃO (sem as Vans, frota FIXO) e não tem Macacu.
-- Leitura e escrita só admin (tem valor de remuneração). Reexecutável.
-- ============================================================
create table if not exists public.conecta_mapa (
  unidade        text    not null,          -- código do portal (BLC, CBA, CGR…)
  mapa           text    not null,
  dia            date    not null,
  vigencia       text    not null,          -- AAAA-MM
  quinzena       int     not null,
  entrega        text,                      -- ROTA ou AS
  carga          text,                      -- ROTERIZ, EXTRA, RECARGA, NOTURNA, MKT, RECOLHA
  tipo           text    not null check (tipo in ('prim','mkt','rec','not','outro')),
  frota          text,                      -- PADRAO (a API ainda não traz FIXO)
  classificacao  text,                      -- classificação do Roadshow
  placa          text,                      -- chave Mercosul
  placa_origem   text,
  entregas       numeric,
  cx_carreg      numeric,
  cx_entreg      numeric,
  ocupacao       numeric,
  hl_carreg      numeric,
  hl_entreg      numeric,
  peso_kg        numeric,
  km_previsto    numeric,                   -- km previsto do Roadshow
  valor_faturado numeric,
  hr_sai         timestamp,                 -- hora local, sem fuso
  hr_entr        timestamp,
  virado         boolean not null default false,
  carregado_em   timestamptz not null default now(),
  primary key (unidade, mapa)
);
create index if not exists conecta_mapa_vig_idx   on public.conecta_mapa (vigencia, unidade);
create index if not exists conecta_mapa_placa_idx on public.conecta_mapa (placa, dia);

create table if not exists public.conecta_mapa_carga (
  id         bigint generated always as identity primary key,
  vigencia   text not null,
  unidade    text not null,
  mapas      int,
  erro       text,
  carregado_em timestamptz not null default now()
);

alter table public.conecta_mapa enable row level security;
alter table public.conecta_mapa_carga enable row level security;
drop policy if exists conecta_mapa_le on public.conecta_mapa;
drop policy if exists conecta_mapa_carga_le on public.conecta_mapa_carga;
create policy conecta_mapa_le       on public.conecta_mapa       for select to authenticated using (public.fca_is_admin());
create policy conecta_mapa_carga_le on public.conecta_mapa_carga for select to authenticated using (public.fca_is_admin());
grant select on public.conecta_mapa, public.conecta_mapa_carga to authenticated;

-- conferência
select vigencia, unidade, count(*) mapas from public.conecta_mapa group by 1,2 order by 1,2;
