-- ─────────────────────────────────────────────────────────────────────────────
-- Saude Robot 4× por dia — quem dá a hora é o pg_cron, não o GitHub
--
-- O cron do saude-robot.yml é '40 0,6,12,18 * * *' UTC, mas o agendador do
-- GitHub roda só 2 vezes por dia e com horas de atraso (26/11 a 01/12/2026:
-- ~09:00 e ~21:00 UTC; nada depois de 01/12 03:05 UTC). O painel /saude/ dizia
-- "A coleta está com 22 h" (Renan, 02/12/2026). O workflow_dispatch é imediato,
-- então o pg_cron vira o relógio e o cron do YAML fica como rede.
--
-- Pré-requisito: o token do GitHub em public.portal_segredo (chave 'github_token').
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.saude_dispara()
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
    url     := 'https://api.github.com/repos/fortesindicadores-byte/fleethub/actions/workflows/saude-robot.yml/dispatches',
    headers := jsonb_build_object(
                 'Authorization',        'Bearer ' || tok,
                 'Accept',               'application/vnd.github+json',
                 'X-GitHub-Api-Version', '2022-11-28',
                 'Content-Type',         'application/json',
                 'User-Agent',           'fleethub'),
    body    := jsonb_build_object('ref', 'main',
                                  'inputs', jsonb_build_object('dias', '3', 'seco', '0')));
end $$;

-- 00:40, 06:40, 12:40 e 18:40 UTC (21:40, 03:40, 09:40 e 15:40 em Brasília)
select cron.unschedule('saude-robot-6h') where exists (select 1 from cron.job where jobname = 'saude-robot-6h');
select cron.schedule('saude-robot-6h', '40 0,6,12,18 * * *', $$select public.saude_dispara()$$);

-- Conferir:
--   select jobname, schedule, active from cron.job where jobname = 'saude-robot-6h';
--   select * from net._http_response order by id desc limit 5;   -- 204 = disparou
