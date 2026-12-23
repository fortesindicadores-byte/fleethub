-- ============================================================================
-- CARTA DE CUSTOS · API, 3ª parte (Renan, 23/12/2026): conta alterada pela unidade, justificativa do custo
-- retroativo e placa locada × própria. Reexecutável. Não apaga nem altera lançamento nenhum.
-- ============================================================================

-- 1) a conta que a unidade trocou e a justificativa do retroativo, uma por mês: {"2026-12":"texto"}
alter table public.req_api_ajuste add column if not exists conta  text;
alter table public.req_api_ajuste add column if not exists justif jsonb;

-- 2) locada × própria pelo cadastro do Freightech (campo Empresa locadora; CONLOG ou vazio = própria), e da Seara
--    pela Base Remunerado. Vale o cadastro mais recente da placa nos últimos 12 meses. O Freightech só abre para
--    admin: a função devolve só placa e locadora. Um objeto só: {"ABC1D23":"VAMOS","XYZ2E34":"CONLOG"}.
create or replace function public.placa_posse() returns jsonb
language sql stable security definer set search_path = public as $$
  with lay as (
    select distinct on (l.canal, l.tabela, l.ano, l.mes) l.canal, l.tabela, l.vigencia, l.ano, l.mes,
      (select (o.n - 1)::int from jsonb_array_elements_text(l.colunas) with ordinality o(c, n) where o.c ~* '^empresa ?locadora$' order by o.n limit 1) as il,
      (select (o.n - 1)::int from jsonb_array_elements_text(l.colunas) with ordinality o(c, n) where o.c ~* '^placa$' order by o.n limit 1) as ip,
      (select (o.n - 1)::int from jsonb_array_elements_text(l.colunas) with ordinality o(c, n) where o.c ~* '^chassis?$' order by o.n limit 1) as ic
    from ft_layout l
    where l.tabela in ('Caminhao','Van','CaminhaoAS','CavaloEmpurrada','CarretaEmpurrada','CavaloInsumos','CarretaInsumos','EmpilhadeiraApoio')
      and l.ano * 12 + l.mes > extract(year from now())::int * 12 + extract(month from now())::int - 12
    order by l.canal, l.tabela, l.ano, l.mes, l.quinzena desc
  ), x as (
    select k.k, r.dados ->> y.il as loc, y.ano * 12 + y.mes as ord
    from lay y join ft_linha r on r.canal = y.canal and r.tabela = y.tabela and r.vigencia = y.vigencia
    cross join lateral (values (coalesce(r.placa, r.dados ->> y.ip)), (r.dados ->> y.ic)) k(k)
    where y.il is not null
    union all
    select s.placa, s.empresalocadora, right(s.vigencia, 4)::int * 12 + left(s.vigencia, 2)::int
    from ca_seara_remunerado s where s.vigencia ~ '^\d{2}/\d{4}$'
  ), y as (
    select upper(regexp_replace(k, '[^A-Za-z0-9]', '', 'g')) as k,
           coalesce(nullif(upper(trim(regexp_replace(coalesce(loc, ''), '^[^:]*:\s*', ''))), ''), 'CONLOG') as loc, ord
    from x where k is not null
  ), z as (
    select distinct on (k) k, loc from y where length(k) >= 5 order by k, ord desc
  )
  select coalesce(jsonb_object_agg(k, loc), '{}'::jsonb) from z;
$$;
revoke all on function public.placa_posse() from public, anon;
grant execute on function public.placa_posse() to authenticated, service_role;

-- conferência: placas no cadastro e quantas são locadas
select count(*) as placas, count(*) filter (where value !~* 'CONLOG') as locadas from jsonb_each_text(public.placa_posse());
