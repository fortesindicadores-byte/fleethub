-- ============================================================================
-- CARTA DE CUSTOS PELA API DA TI (Renan, 17/12/2026: "Agora vamos para a API Requisições")
--
-- req_api_item   : uma linha por item de RC de frota (GET /api/v1/benner/requisicoes-frota),
--                  gravada pelo robô scripts/req-api-robot.mjs. O mês (vigencia) é a data de
--                  ENTRADA DA NF (Renan, 17/12/2026: "Data de entrada da NF"); item ainda sem
--                  NF fica no mês da RC e não sobe para o Real.
-- req_api_ajuste : o que a unidade edita — o grupo, a descrição e o rateio do valor entre grupos na mesma placa.
-- req_api_carga  : uma linha por rodada do robô.
--
-- Leitura: admin ou quem tem a unidade (fca_has_unit). Escrita do item: só o robô (service_role).
-- Reexecutável.
-- ============================================================================

create table if not exists public.req_api_item (
  handle_req     bigint primary key,           -- o item da RC no Benner
  unidade        text not null,                -- código do portal com tier (CBA T2, MCC T1…)
  handle_filial  int,
  projeto        text,                         -- prefixo do Nível 3 (ROTA, EMPURRADA…)
  projeto_nv3    text,                         -- como veio ('ROTA - CBA')
  vigencia       text not null,                -- AAAA-MM da entrada da NF (sem NF: da RC)
  conta          text,                         -- conta gerencial da Carta
  conta_financ   text,                         -- como veio da API
  rc             text,
  data_rc        date,
  status_rc      text,
  status_item    text,
  placa          text,                         -- como veio
  placa_m        text,                         -- chave Mercosul
  conjunto       text,
  produto        text,
  familia        text,
  qtd            numeric,
  valor_req      numeric,
  oc             text,
  data_oc        date,
  status_oc      text,
  fornecedor     text,
  valor_oc       numeric,
  nf             text,
  data_nf        date,                         -- entrada da NF
  data_nf_emissao date,
  grupo_sug      text,                         -- grupo sugerido pelo robô (a unidade troca no ajuste)
  carregado_em   timestamptz not null default now()
);
create index if not exists req_api_item_uv on public.req_api_item (unidade, vigencia);
create index if not exists req_api_item_rc on public.req_api_item (unidade, rc);

create table if not exists public.req_api_ajuste (
  handle_req   bigint primary key,
  unidade      text not null,
  grupo        text,
  rateio       jsonb,                          -- [{"grupo":"Freios","valor":300}] = a parte de cada grupo a mais (o resto fica no grupo principal)
  updated_at   timestamptz not null default now(),
  updated_by   uuid references auth.users(id) on delete set null,
  updated_nome text
);

create table if not exists public.req_api_carga (
  id          bigserial primary key,
  em          timestamptz not null default now(),
  de          date,
  ate         date,
  filiais     int,
  itens       int,
  gravados    int,
  erro        text
);

-- quem alterou o ajuste
create or replace function public.req_api_ajuste_touch() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
    select coalesce(nullif(trim(a.name), ''), u.email) into new.updated_nome
      from auth.users u left join public.user_approvals a on a.user_id = u.id where u.id = auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists req_api_ajuste_touch on public.req_api_ajuste;
create trigger req_api_ajuste_touch before insert or update on public.req_api_ajuste
  for each row execute function public.req_api_ajuste_touch();

alter table public.req_api_item   enable row level security;
alter table public.req_api_ajuste enable row level security;
alter table public.req_api_carga  enable row level security;

drop policy if exists req_api_item_sel on public.req_api_item;
create policy req_api_item_sel on public.req_api_item for select to authenticated
  using (public.fca_is_admin() or public.fca_has_unit(unidade));

drop policy if exists req_api_ajuste_sel on public.req_api_ajuste;
create policy req_api_ajuste_sel on public.req_api_ajuste for select to authenticated
  using (public.fca_is_admin() or public.fca_has_unit(unidade));
drop policy if exists req_api_ajuste_ins on public.req_api_ajuste;
create policy req_api_ajuste_ins on public.req_api_ajuste for insert to authenticated
  with check (public.fca_is_admin() or public.fca_has_unit(unidade));
drop policy if exists req_api_ajuste_upd on public.req_api_ajuste;
create policy req_api_ajuste_upd on public.req_api_ajuste for update to authenticated
  using (public.fca_is_admin() or public.fca_has_unit(unidade))
  with check (public.fca_is_admin() or public.fca_has_unit(unidade));
drop policy if exists req_api_ajuste_del on public.req_api_ajuste;
create policy req_api_ajuste_del on public.req_api_ajuste for delete to authenticated
  using (public.fca_is_admin() or public.fca_has_unit(unidade));

drop policy if exists req_api_carga_sel on public.req_api_carga;
create policy req_api_carga_sel on public.req_api_carga for select to authenticated using (true);

grant select on public.req_api_item, public.req_api_carga to authenticated;
grant select, insert, update, delete on public.req_api_ajuste to authenticated;
grant all on public.req_api_item, public.req_api_ajuste, public.req_api_carga to service_role;
grant usage, select on sequence public.req_api_carga_id_seq to service_role;

-- ── 2ª parte (Renan, 17/12/2026) ──────────────────────────────────────────────
-- A unidade edita também a DESCRIÇÃO ("eles editam Grupo e Descrição").
alter table public.req_api_ajuste add column if not exists descricao text;

-- req_api_razao: o que não vem de RC ("Lavação e Recapagens acho que vem direto como OC e Pneus Novos
-- é baixa de estoque" → "Ferramentas, etc, também pode fazer isso. O que não vier de RC"), lido do razão contábil da API (download-razao-dre)
-- pelo scripts/manut-api-robot.mjs com MANUT_DESTINO=carta. Uma linha por lançamento, por placa.
-- O id é negativo (hash do lançamento) para não bater com o handle_req e servir de chave do ajuste.
create table if not exists public.req_api_razao (
  id            bigint primary key,
  vigencia      text not null,                 -- AAAA-MM do razão
  unidade       text not null,
  projeto       text,
  projeto_nv3   text,
  conta         text,                          -- conta da Carta (todas menos o contrato do fabricante)
  fornecedor    text,
  placa         text,
  placa_m       text,
  centro_custo  text,
  documento     text,                          -- documento contábil (CPA-…, MAT-…)
  num_documento text,                          -- número da nota
  data          date,
  valor         numeric,                       -- custo positivo (crédito negativo)
  historico     text,
  tipo          text,                          -- nota · baixa (baixa de estoque, sem NF)
  grupo_sug     text,
  rc            text,                          -- RC da API cuja nota casou (a Carta · API não mostra: a requisição já está)
  carregado_em  timestamptz not null default now()
);
alter table public.req_api_razao add column if not exists rc text;
create index if not exists req_api_razao_uv on public.req_api_razao (unidade, vigencia);
alter table public.req_api_razao enable row level security;
drop policy if exists req_api_razao_sel on public.req_api_razao;
create policy req_api_razao_sel on public.req_api_razao for select to authenticated
  using (public.fca_is_admin() or public.fca_has_unit(unidade));
grant select on public.req_api_razao to authenticated;
grant all on public.req_api_razao to service_role;
