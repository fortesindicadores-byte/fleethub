-- ═══════════════════════════════════════════════════════════════════════════
-- Abastecimentos das APIs dos sistemas de abastecimento (Renan, 28/10/2026)
--   Pró-Frotas (postos), Gasola e SUMA (tanque interno) → uma tabela só.
--   Quem grava é o robô scripts/abast-api-robot.mjs (service role).
--   O CPF do motorista NÃO é gravado. O NOME é gravado (coluna motorista) desde
--   29/12/2026, para o ranking de erros de abastecimento por abastecedor.
--   Leitura: admin vê tudo; os demais só as unidades do próprio perfil.
--   Reexecutável.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.abast_api (
  sistema        text        not null,            -- PROFROTAS · GASOLA · SUMA
  id_origem      text        not null,            -- id do abastecimento no sistema
  item           int         not null default 1,  -- um abastecimento com Diesel e Arla = 2 itens
  data           timestamptz not null,            -- quando abasteceu
  dia            date        not null,            -- o dia em Brasília
  unidade        text,                            -- sigla do portal (CBA, MCC, ANG…)
  unidade_origem text,                            -- como o sistema escreve a unidade
  placa          text,                            -- chave Mercosul (para cruzar)
  placa_origem   text,                            -- como veio
  produto        text,                            -- DIESEL S10 · DIESEL S500 · ARLA 32 · …
  produto_origem text,
  litros         numeric,
  preco          numeric,                         -- R$/L
  valor          numeric,                         -- R$
  posto          text,
  cnpj_posto     text,                            -- só dígitos
  hodometro      numeric,
  valido         boolean     not null default true, -- autorizado (Pró-Frotas) / ativo (SUMA)
  status_origem  text,
  modo           text,                            -- SUMA: AUTOMATICO · MANUAL
  bomba          text,                            -- SUMA
  editado_origem timestamptz,                     -- última edição no sistema, quando ele informa
  coletado_em    timestamptz not null default now(),
  primary key (sistema, id_origem, item)
);
create index if not exists abast_api_dia_idx   on public.abast_api (dia);
create index if not exists abast_api_placa_idx on public.abast_api (placa, dia);

-- uma linha por sistema: o que a última carga trouxe (o painel mostra a hora e o erro)
create table if not exists public.abast_api_base (
  sistema      text primary key,
  carregado_em timestamptz,
  de           date,
  ate          date,
  linhas       int,
  erro         text,
  resumo       jsonb
);

alter table public.abast_api      enable row level security;
alter table public.abast_api_base enable row level security;

-- nome do motorista (Renan, 29/12/2026: painel Erros de Abastecimento, ranking por abastecedor)
alter table public.abast_api add column if not exists motorista text;

-- siglas das unidades do perfil de quem está logado (CBA T1, CBA T2 → CBA)
create or replace function public.abast_siglas() returns text[]
  language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct split_part(trim(x), ' ', 1)), '{}'::text[])
    from unnest(string_to_array(coalesce((select unidade from public.fca_profiles where user_id = auth.uid()), ''), ',')) as x
   where trim(x) <> '';
$$;
revoke all on function public.abast_siglas() from public, anon;
grant execute on function public.abast_siglas() to authenticated;

-- leitura por unidade: admin vê tudo; os demais, só as unidades do próprio perfil
-- (os (select …) fazem a conta uma vez por consulta, não uma vez por linha)
drop policy if exists abast_api_le      on public.abast_api;
drop policy if exists abast_api_base_le on public.abast_api_base;
create policy abast_api_le      on public.abast_api      for select to authenticated
  using ((select public.fca_is_admin()) or unidade in (select unnest(public.abast_siglas())));
create policy abast_api_base_le on public.abast_api_base for select to authenticated using (true);

grant select on public.abast_api, public.abast_api_base to authenticated;

-- conferência
select sistema, count(*) linhas, count(motorista) com_motorista, min(dia) de, max(dia) ate from public.abast_api group by 1 order by 1;
