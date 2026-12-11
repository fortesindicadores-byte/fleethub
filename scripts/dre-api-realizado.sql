-- ============================================================
-- DRE: REALIZADO PELA API DA TI (Benner) + ORÇADO E REMUNERADO DO IMPORT
--
-- Renan, 11/12/2026: "Vamos colocar o DRE com endpoint da TI" e "Orçado e
-- remunerado colocarei via import mesmo. Import que já existe."
--
-- O robô scripts/dre-api-robot.mjs (workflow DRE API Robot) lê o
-- /api/v1/benner/lancamentos-dre (balancete por conta × projeto × mês), leva
-- para o recorte gerencial da Bússola (scripts/dre-api-mapa.mjs) e grava:
--   dre_api_gerencial  as linhas já no layout das abas (Frota, Receita, EBITDA)
--   dre_api_conta      o balancete contábil do mês, como veio (só admin)
--   dre_api_carga      uma linha por mês: quando carregou, quantos, erro
-- e chama dre_gerencial_monta(), que agora monta cada mês assim:
--   realizado  = API, nos meses que o robô carregou; senão Bússola; senão aba
--   orçado/rem = Bússola, nos meses importados; senão a aba do Sheets
-- O balanço de massa continua no remunerado do import (a API não tem).
-- Roda inteiro e de novo sem estragar nada. Pré-requisito: dre-gerencial.sql
-- e dre-api.sql já rodados.
-- ============================================================

create table if not exists public.dre_api_gerencial (
  vigencia        text not null,      -- MM/AAAA
  ano             int  not null,
  mes             int  not null,
  aba             text not null check (aba in ('dre_frota','dre_receita','dre_ebitda')),
  nivel_3         text not null,      -- ROTA - CGR (como as abas escrevem)
  unidade         text not null,
  cod_dre         text not null,
  conta_gerencial text not null,
  realizado       numeric not null,
  carregado_em    timestamptz not null default now(),
  primary key (vigencia, aba, nivel_3, cod_dre)
);
alter table public.dre_api_gerencial enable row level security;
drop policy if exists dre_api_gerencial_le on public.dre_api_gerencial;
create policy dre_api_gerencial_le on public.dre_api_gerencial for select to authenticated using (true);
grant select on public.dre_api_gerencial to authenticated;

create table if not exists public.dre_api_conta (
  id              bigserial primary key,
  vigencia        text not null,
  ano             int  not null,
  mes             int  not null,
  handle_empresa  text,
  handle_filial   text,
  handle_projeto  text,
  projeto         text,
  handle_conta    text,
  estrutura       text,
  conta           text,
  valor           numeric not null default 0,
  carregado_em    timestamptz not null default now()
);
create index if not exists dre_api_conta_vig_ix on public.dre_api_conta (vigencia);
create index if not exists dre_api_conta_est_ix on public.dre_api_conta (estrutura);
alter table public.dre_api_conta enable row level security;
drop policy if exists dre_api_conta_le on public.dre_api_conta;
create policy dre_api_conta_le on public.dre_api_conta for select to authenticated using (public.fca_is_admin());
grant select on public.dre_api_conta to authenticated;

create table if not exists public.dre_api_carga (
  vigencia     text primary key,
  ano          int,
  mes          int,
  lancamentos  int,
  linhas       int,
  carregado_em timestamptz,
  tentado_em   timestamptz,
  erro         text,
  resumo       jsonb
);
alter table public.dre_api_carga enable row level security;
drop policy if exists dre_api_carga_le on public.dre_api_carga;
create policy dre_api_carga_le on public.dre_api_carga for select to authenticated using (true);
grant select on public.dre_api_carga to authenticated;

-- ── montar as abas: API (realizado) + Bússola (orçado, remunerado) + aba ────
create or replace function public.dre_gerencial_monta() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_bus text[];   -- meses do import da Bússola
  v_api text[];   -- meses com o realizado da API
  v_meses text[];
  v_out jsonb := '{}'::jsonb;
  s text; n int; n_aba int; off int; cols jsonb;
  meses_pt constant text[] := array['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
begin
  if auth.uid() is not null and not public.fca_is_admin() then
    raise exception 'só administradores montam as abas do DRE';
  end if;
  select coalesce(array_agg(distinct to_char(mes, 'FM00') || '/' || ano), '{}') into v_bus from public.dre_gerencial;
  select coalesce(array_agg(distinct vigencia), '{}') into v_api from public.dre_api_gerencial;
  select coalesce(array_agg(distinct x), '{}') into v_meses from unnest(v_bus || v_api) x;

  -- o export da Bússola no layout das abas (unidade como a aba escreve)
  create temp table if not exists _dre_src on commit drop as
  select ano, mes, cod_dre, nivel, estrutura,
         upper(projeto) as nivel_3,
         case upper(unidade) when 'RONDONOPOLIS' then 'RONDONÓPOLIS' when 'CUIABA' then 'CUIABÁ'
              when 'PIRAI' then 'PIRAÍ' when 'GOIANIA' then 'GOIÂNIA' else upper(coalesce(unidade, '')) end as unidade,
         realizado, orcado, remunerado
  from public.dre_gerencial;

  create temp table if not exists _lay (
    vigencia text, vigencia_orig date, unidade text, nivel_3 text, conta_gerencial text,
    mes text, ano numeric, orcado numeric, remunerado numeric, realizado numeric, fonte text
  ) on commit drop;

  foreach s in array array['dre_frota','dre_receita','dre_ebitda'] loop
    truncate table _lay;
    execute format('truncate table public.ca_%I', s);
    -- (a) meses que nem a Bússola nem a API têm: a aba do Sheets, como está
    execute format($q$
      insert into public.ca_%1$I select * from public.sh_%1$I where not (vigencia = any($1))
    $q$, s) using v_meses;
    get diagnostics n_aba = row_count;
    execute format('select coalesce(max(linha), 0) from public.ca_%I', s) into off;
    -- (a2) meses só da API: orçado e remunerado da aba, o realizado vem em (c)
    execute format($q$
      insert into _lay
      select vigencia, vigencia_orig, unidade, nivel_3, conta_gerencial, mes, ano, orcado, remunerado, null, 'aba'
      from public.sh_%1$I where vigencia = any($2) and not (vigencia = any($1))
    $q$, s) using v_bus, v_api;
    -- (b) meses do import da Bússola (o realizado sai se a API tem o mês)
    if s = 'dre_frota' then
      insert into _lay
      select to_char(mes, 'FM00') || '/' || ano, make_date(ano, mes, 1), unidade, nivel_3, estrutura, meses_pt[mes], ano,
             orcado, remunerado, case when (to_char(mes, 'FM00') || '/' || ano) = any(v_api) then null else realizado end, 'bussola'
      from _dre_src
      where nivel = 4 and cod_dre in ('170','171','173','174','176','177','178','180','181','183','185','186','398','572');
    elsif s = 'dre_receita' then
      insert into _lay
      select to_char(mes, 'FM00') || '/' || ano, make_date(ano, mes, 1), unidade, nivel_3, '( = ) Receita Líquida', meses_pt[mes], ano,
             orcado, remunerado, case when (to_char(mes, 'FM00') || '/' || ano) = any(v_api) then null else realizado end, 'bussola'
      from _dre_src where cod_dre = '31';
    else
      insert into _lay
      select to_char(mes, 'FM00') || '/' || ano, make_date(ano, mes, 1), unidade, nivel_3, '( = ) EBITDA', meses_pt[mes], ano,
             orcado, remunerado, case when (to_char(mes, 'FM00') || '/' || ano) = any(v_api) then null else realizado end, 'bussola'
      from _dre_src where cod_dre = '350';
    end if;
    -- (c) o realizado da API
    insert into _lay
    select vigencia, make_date(ano, mes, 1), unidade, nivel_3, conta_gerencial, meses_pt[mes], ano, null, null, realizado, 'api'
    from public.dre_api_gerencial where aba = s;

    -- uma linha por mês × unidade × projeto × conta (linha provisória depois das da aba)
    execute format($q$
      insert into public.ca_%1$I (linha, vigencia, atualizado_em, vigencia_orig, d_orc_brl, d_rem_brl, unidade, nivel_3,
                                  conta_gerencial, mes, ano, orcado, remunerado, realizado)
      select $1 + row_number() over (), vigencia, now(), vigencia_orig,
             coalesce(sum(orcado), 0) - coalesce(sum(realizado), 0), coalesce(sum(remunerado), 0) - coalesce(sum(realizado), 0),
             unidade, nivel_3, conta_gerencial, mes, ano, sum(orcado), sum(remunerado), sum(realizado)
      from _lay
      group by vigencia, vigencia_orig, unidade, nivel_3, conta_gerencial, mes, ano
      having coalesce(sum(orcado), 0) <> 0 or coalesce(sum(remunerado), 0) <> 0 or coalesce(sum(realizado), 0) <> 0
    $q$, s) using off;
    get diagnostics n = row_count;
    -- `linha` é a ordem de leitura do shim: renumera por vigência (dois passos, pelo negativo:
    -- `linha` é chave primária e a troca direta colidiria com a vizinha)
    execute format($q$
      with o as (select ctid as c, row_number() over (order by vigencia_orig, nivel_3, conta_gerencial, unidade) as k from public.ca_%1$I)
      update public.ca_%1$I t set linha = -o.k from o where t.ctid = o.c
    $q$, s);
    execute format('update public.ca_%I set linha = -linha where linha < 0', s);
    select colunas into cols from public.sh_base where slug = s;
    insert into public.consumo_auto_base (slug, tabela, colunas, linhas, carregado_em, erro, resumo)
    values (s, 'ca_' || s, cols, n + n_aba, now(), null,
            jsonb_build_object('fonte', 'dre_gerencial + dre_api', 'meses_erp', to_jsonb(v_bus), 'meses_api', to_jsonb(v_api),
                               'linhas_erp', n, 'linhas_aba', n_aba))
    on conflict (slug) do update set tabela = excluded.tabela, colunas = excluded.colunas, linhas = excluded.linhas,
      carregado_em = excluded.carregado_em, erro = null, resumo = excluded.resumo;
    v_out := v_out || jsonb_build_object(s, jsonb_build_object('erp', n, 'aba', n_aba));
  end loop;
  drop table if exists _dre_src;
  drop table if exists _lay;
  return v_out || jsonb_build_object('meses', to_jsonb(v_meses), 'meses_bussola', to_jsonb(v_bus), 'meses_api', to_jsonb(v_api));
end $$;
revoke all on function public.dre_gerencial_monta() from public;
grant execute on function public.dre_gerencial_monta() to authenticated, service_role;

-- ── o relógio: pg_cron dispara o robô 2× por dia (o agendador do GitHub atrasa) ─
-- O workflow_dispatch aplica os DEFAULTS dos inputs, e o default do modo é
-- "ensaio": o corpo TEM de mandar modo = gravar.
create or replace function public.dre_api_robot_dispara()
returns void language plpgsql security definer
set search_path = public, net, extensions as $$
declare tok text;
begin
  select valor into tok from public.portal_segredo where chave = 'github_token';
  if tok is null or length(tok) < 30 then
    raise notice 'sem token em portal_segredo - nada disparado';
    return;
  end if;
  perform net.http_post(
    url     := 'https://api.github.com/repos/fortesindicadores-byte/fleethub/actions/workflows/dre-api-robot.yml/dispatches',
    headers := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json',
                                  'X-GitHub-Api-Version', '2022-11-28', 'Content-Type', 'application/json',
                                  'User-Agent', 'fleethub'),
    body    := jsonb_build_object('ref', 'main', 'inputs', jsonb_build_object('modo', 'gravar')));
end $$;
revoke all on function public.dre_api_robot_dispara() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job where jobname in ('dre-api-6h', 'dre-api-13h');
    perform cron.schedule('dre-api-6h',  '20 9 * * *',  'select public.dre_api_robot_dispara()');   -- 06:20 BRT
    perform cron.schedule('dre-api-13h', '20 16 * * *', 'select public.dre_api_robot_dispara()');   -- 13:20 BRT
  end if;
end $$;

-- ── conferir ────────────────────────────────────────────────────────────────
-- select * from public.dre_api_carga order by vigencia;
-- select vigencia, aba, count(*), sum(realizado) from public.dre_api_gerencial group by 1,2 order by 1,2;
-- select slug, linhas, resumo from public.consumo_auto_base where slug like 'dre_%';
