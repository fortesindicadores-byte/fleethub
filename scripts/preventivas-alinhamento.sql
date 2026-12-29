-- Preventivas Seara: libera o escopo "alinhamento" nos lançamentos (Renan, 29/12/2026:
-- "crie mais uma visão chamada Alinhamento. Vamos controlar a deles por lá").
-- Reexecutável. Só troca a regra da coluna escopo; nenhum lançamento é tocado.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.preventiva_lanc'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ilike '%escopo%' loop
    execute format('alter table public.preventiva_lanc drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.preventiva_lanc
  add constraint preventiva_lanc_escopo_check check (escopo in ('montadora','frio','alinhamento'));

-- conferência: lançamentos por escopo
select escopo, count(*) from public.preventiva_lanc group by 1 order by 1;
