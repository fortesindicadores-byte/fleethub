-- Renomear o repositório gestao-em-movimento → fleethub: troca o endereço do GitHub dentro de todas as
-- funções do banco que disparam robôs (Ginfo, Sheets, Freightech, Consumo, abastecimentos, App Robot,
-- DriverPro, botão "Atualizar agora"). Rodar DEPOIS de clicar em Rename. Pode rodar mais de uma vez.
do $$
declare r record; d text; n int := 0;
begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.prokind = 'f'
             and pg_get_functiondef(p.oid) like '%fortesindicadores-byte/gestao-em-movimento/%'
  loop
    d := replace(pg_get_functiondef(r.oid), 'fortesindicadores-byte/gestao-em-movimento/', 'fortesindicadores-byte/fleethub/');
    execute d; n := n + 1; raise notice 'trocada: %', r.proname;
  end loop;
  raise notice '% função(ões) trocada(s)', n;
end $$;

-- conferência: tem de voltar a lista das funções com o nome novo e NENHUMA com o antigo
select p.proname,
       pg_get_functiondef(p.oid) like '%/fleethub/%'            as nome_novo,
       pg_get_functiondef(p.oid) like '%/gestao-em-movimento/%' as nome_antigo
from pg_proc p join pg_namespace s on s.oid = p.pronamespace
where s.nspname = 'public' and p.prokind = 'f'
  and (pg_get_functiondef(p.oid) like '%/fleethub/%' or pg_get_functiondef(p.oid) like '%/gestao-em-movimento/%')
order by 1;
