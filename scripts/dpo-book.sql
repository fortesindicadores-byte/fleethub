-- ============================================================================
-- DPO / VPO · pilar Frota (Renan, 16/12/2026: "Estudo DPO, VPO e gerot… guarde
-- tudo no banco"). O book (requisitos por bloco, processo e nível de maturidade,
-- com o guia de como fazer), a autoavaliação de cada unidade, os planos de ação
-- de auditoria e o Gerot de referência (IC e IVs por item do book).
-- O conteúdo entra pelo workflow Carga Cifrada (o repositório é público).
-- Reexecutável.
-- ============================================================================
create table if not exists public.dpo_book (
  versao         text    not null check (versao in ('DPO','VPO')),
  cod            text    not null,            -- 1.4.2 = bloco 1 · processo 4 · requisito 2
  bloco_ordem    int     not null,
  bloco          text    not null,
  processo_ordem int     not null,
  processo       text    not null,
  item           text    not null,            -- 1.4 (o "item do book" do Gerot)
  nivel          int     not null check (nivel between 0 and 4),   -- 0 mandatório · 1 básico · 2 intermediário · 3 sustentável · 4 top performance
  requisito      text    not null,
  guia           text,
  updated_at     timestamptz not null default now(),
  primary key (versao, cod)
);
create table if not exists public.dpo_avaliacao (
  versao        text not null check (versao in ('DPO','VPO')),
  unidade       text not null,
  ciclo         text not null,
  cod           text not null,
  resp_armazem  text check (resp_armazem  in ('S','N','NA')),
  resp_entrega  text check (resp_entrega  in ('S','N','NA')),
  plano_armazem text check (plano_armazem in ('S','N','NA')),   -- a resposta contando o plano de ação
  plano_entrega text check (plano_entrega in ('S','N','NA')),
  plano_acao    text,
  como          text,
  prazo         text,
  dono          text,
  mentor        text,
  updated_at    timestamptz not null default now(),
  primary key (versao, unidade, ciclo, cod)
);
create table if not exists public.dpo_acao (
  id          bigint generated always as identity primary key,
  versao      text not null check (versao in ('DPO','VPO')),
  unidade     text not null,
  ciclo       text not null,
  fase        text not null,                  -- PRE (pré-auditoria) · POS (ação do auditor) · ACOES
  n           int  not null,
  item        text,
  processo    text,
  acao        text not null,
  comentario  text,
  responsavel text,
  prazo       text,
  status      text,
  updated_at  timestamptz not null default now(),
  unique (versao, unidade, ciclo, fase, n)
);
create table if not exists public.dpo_gerot_modelo (
  ordem   int  primary key,
  bloco   text not null,
  item    text not null,
  tipo    text not null check (tipo in ('IC','IV')),
  nome    text,
  un      text,
  periodo text,
  meta    numeric,
  updated_at timestamptz not null default now()
);
alter table public.dpo_book         enable row level security;
alter table public.dpo_avaliacao    enable row level security;
alter table public.dpo_acao         enable row level security;
alter table public.dpo_gerot_modelo enable row level security;
drop policy if exists dpo_book_sel on public.dpo_book;
create policy dpo_book_sel on public.dpo_book for select to authenticated using (true);
drop policy if exists dpo_gerot_modelo_sel on public.dpo_gerot_modelo;
create policy dpo_gerot_modelo_sel on public.dpo_gerot_modelo for select to authenticated using (true);
drop policy if exists dpo_avaliacao_sel on public.dpo_avaliacao;
create policy dpo_avaliacao_sel on public.dpo_avaliacao for select to authenticated using (public.fca_is_admin() or public.fca_has_unit(unidade) or public.fca_has_unit(unidade || ' T1') or public.fca_has_unit(unidade || ' T2'));
drop policy if exists dpo_acao_sel on public.dpo_acao;
create policy dpo_acao_sel on public.dpo_acao for select to authenticated using (public.fca_is_admin() or public.fca_has_unit(unidade) or public.fca_has_unit(unidade || ' T1') or public.fca_has_unit(unidade || ' T2'));
grant select on public.dpo_book, public.dpo_avaliacao, public.dpo_acao, public.dpo_gerot_modelo to authenticated;
select 'dpo_book' as tabela, count(*) from public.dpo_book union all select 'dpo_avaliacao', count(*) from public.dpo_avaliacao union all select 'dpo_acao', count(*) from public.dpo_acao union all select 'dpo_gerot_modelo', count(*) from public.dpo_gerot_modelo;
