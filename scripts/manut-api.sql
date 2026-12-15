-- ============================================================
-- MANUTENÇÃO PELA API DA TI (Renan, 15/12/2026: "e manutenção, rodando?")
-- A planilha de Manutenção (sh_manutencao) é o razão das contas de manutenção da
-- frota e parou em set/26. O robô scripts/manut-api-robot.mjs lê o MESMO razão
-- pela API da TI (download-razao-dre, todas as filiais com lançamento no mês) e
-- grava aqui, de out/26 em diante:
--   manut_api_linha   uma linha por lançamento, já no formato da planilha
--   manut_api_carga   uma linha por mês (linhas, hora, erro)
-- manut_api_monta() monta ca_manutencao no MESMO layout da sh_manutencao:
--   • mês que a API carregou → as linhas da API
--   • os outros meses        → a planilha como está
-- e registra em consumo_auto_base, que é o que o assets/gviz-cache.js consulta
-- para servir a ca_manutencao ao painel Manutenção no lugar da sh_manutencao.
-- Conferido em set/26 (planilha × API, todas as filiais): as seis contas
-- gerenciais batem ao centavo, fora dois lançamentos feitos depois da colagem.
-- A API não traz a data do lançamento: a DATA é a emissão da nota (ou a
-- inclusão, quando não há nota), sempre dentro do mês do razão.
-- Reexecutável. Pré-requisitos: bases-manuais.sql e consumo-auto.sql já rodados.
-- ============================================================

-- ── 1) o razão do mês, no formato da planilha ─────────────────────────────
create table if not exists public.manut_api_linha (
  id               bigserial primary key,
  vigencia         text not null,          -- 'MM/AAAA'
  ano              int  not null,
  mes              int  not null check (mes between 1 and 12),
  handle_filial    int,
  nivel_3          text not null,          -- o projeto, como a planilha escreve
  estrutura        text,                   -- 4.1.02.02.xxx
  conta_contabil   text,
  conta_gerencial  text,
  fornecedor       text,
  historico        text,
  data             date,
  natureza         text,                   -- D ou C
  documento        text,
  desc_cc          text,                   -- centro de custo (a placa, na maioria)
  realizado        numeric,                -- débito negativo, como na planilha
  data_emissao     date,
  data_inclusao    date,
  carregado_em     timestamptz not null default now()
);
create index if not exists manut_api_linha_vig_ix on public.manut_api_linha (vigencia);
alter table public.manut_api_linha enable row level security;
drop policy if exists manut_api_linha_le on public.manut_api_linha;
create policy manut_api_linha_le on public.manut_api_linha for select to authenticated using (true);
grant select on public.manut_api_linha to authenticated;

create table if not exists public.manut_api_carga (
  vigencia      text primary key,          -- 'MM/AAAA'
  ano           int,
  mes           int,
  lancamentos   int,                       -- linhas do razão lidas (todas as contas e projetos pedidos)
  linhas        int,                       -- linhas gravadas (projetos do portal)
  carregado_em  timestamptz,
  tentado_em    timestamptz,
  erro          text,
  resumo        jsonb
);
alter table public.manut_api_carga enable row level security;
drop policy if exists manut_api_carga_le on public.manut_api_carga;
create policy manut_api_carga_le on public.manut_api_carga for select to authenticated using (true);
grant select on public.manut_api_carga to authenticated;

-- ── 2) a tabela que o painel passa a ler (mesmo layout da planilha) ───────
do $$
begin
  if to_regclass('public.ca_manutencao') is null then
    create table public.ca_manutencao (like public.sh_manutencao including all);
  end if;
end $$;
alter table public.ca_manutencao enable row level security;
drop policy if exists ca_manutencao_le on public.ca_manutencao;
create policy ca_manutencao_le on public.ca_manutencao for select to authenticated using (true);
grant select on public.ca_manutencao to authenticated;

create table if not exists public.consumo_auto_base (
  slug text primary key, tabela text not null, colunas jsonb, linhas int not null default 0,
  carregado_em timestamptz, erro text, resumo jsonb
);

-- ── 3) montar (o robô chama depois de cada carga) ─────────────────────────
create or replace function public.manut_api_monta() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_meses text[];
  n_aba int; n_api int; off int; cols jsonb; v_emp text;
begin
  if auth.uid() is not null and not public.fca_is_admin() then
    raise exception 'só administradores montam a base de manutenção';
  end if;
  select coalesce(array_agg(c.vigencia), '{}') into v_meses
    from public.manut_api_carga c
   where c.erro is null and coalesce(c.linhas, 0) > 0
     and exists (select 1 from public.manut_api_linha l where l.vigencia = c.vigencia);
  select empresa into v_emp from public.sh_manutencao where empresa is not null order by linha desc limit 1;
  select coalesce(max(linha), 0) into off from public.sh_manutencao;

  delete from public.ca_manutencao where linha is not null;   -- o Supabase exige WHERE

  insert into public.ca_manutencao (linha, vigencia, atualizado_em, empresa, nivel_1, nivel_2, cod_red_projeto, nivel_3,
         conta_gerencial, cod_red_conta_contabil, conta_contabil, fornecedor, historico, data, natureza, documento,
         cod_cc, desc_cc, realizado, remunerado)
  select linha, vigencia, atualizado_em, empresa, nivel_1, nivel_2, cod_red_projeto, nivel_3,
         conta_gerencial, cod_red_conta_contabil, conta_contabil, fornecedor, historico, data, natureza, documento,
         cod_cc, desc_cc, realizado, remunerado
    from public.sh_manutencao
   where vigencia is null or not (vigencia = any (v_meses));
  get diagnostics n_aba = row_count;

  -- o que a API não traz (níveis 1 e 2, códigos reduzidos) vem da última linha da planilha
  -- com o mesmo projeto, a mesma conta ou o mesmo centro de custo
  with p as (select distinct on (upper(nivel_3)) upper(nivel_3) k, empresa, nivel_1, nivel_2, cod_red_projeto
               from public.sh_manutencao where nivel_3 is not null order by upper(nivel_3), linha desc),
       k as (select distinct on (upper(conta_contabil)) upper(conta_contabil) k, cod_red_conta_contabil cod
               from public.sh_manutencao where conta_contabil is not null and cod_red_conta_contabil is not null
              order by upper(conta_contabil), linha desc),
       c as (select distinct on (upper(desc_cc)) upper(desc_cc) k, cod_cc
               from public.sh_manutencao where desc_cc is not null and cod_cc is not null order by upper(desc_cc), linha desc)
  insert into public.ca_manutencao (linha, vigencia, atualizado_em, empresa, nivel_1, nivel_2, cod_red_projeto, nivel_3,
         conta_gerencial, cod_red_conta_contabil, conta_contabil, fornecedor, historico, data, natureza, documento,
         cod_cc, desc_cc, realizado, remunerado)
  select off + row_number() over (order by l.ano, l.mes, l.id), l.vigencia, l.carregado_em,
         coalesce(p.empresa, v_emp), p.nivel_1, p.nivel_2, p.cod_red_projeto, l.nivel_3,
         l.conta_gerencial, k.cod, l.conta_contabil, coalesce(nullif(l.fornecedor, ''), '-'), l.historico, l.data,
         l.natureza, l.documento, c.cod_cc, l.desc_cc, l.realizado, 0
    from public.manut_api_linha l
    left join p on p.k = upper(l.nivel_3)
    left join k on k.k = upper(l.conta_contabil)
    left join c on c.k = upper(l.desc_cc)
   where l.vigencia = any (v_meses);
  get diagnostics n_api = row_count;

  select colunas into cols from public.sh_base where slug = 'manutencao';
  insert into public.consumo_auto_base (slug, tabela, colunas, linhas, carregado_em, erro, resumo)
  values ('manutencao', 'ca_manutencao', cols, n_aba + n_api, now(), null,
          jsonb_build_object('fonte', 'api da TI (razão)', 'meses_api', to_jsonb(v_meses), 'linhas_api', n_api, 'linhas_aba', n_aba))
  on conflict (slug) do update set tabela = excluded.tabela, colunas = excluded.colunas, linhas = excluded.linhas,
    carregado_em = excluded.carregado_em, erro = null, resumo = excluded.resumo;
  return jsonb_build_object('meses_api', to_jsonb(v_meses), 'linhas_api', n_api, 'linhas_aba', n_aba);
end $$;
revoke all on function public.manut_api_monta() from public;
grant execute on function public.manut_api_monta() to authenticated, service_role;

-- ── 4) conferência ────────────────────────────────────────────────────────
-- select vigencia, linhas, carregado_em, erro from public.manut_api_carga order by ano, mes;
-- select slug, tabela, linhas, carregado_em, resumo from public.consumo_auto_base where slug = 'manutencao';
-- select vigencia, count(*), round(sum(realizado)) from public.ca_manutencao group by 1 order by right(vigencia,4), left(vigencia,2);
