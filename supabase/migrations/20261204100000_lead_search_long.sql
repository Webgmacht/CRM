-- Lead-Suchen mit mehreren Agents dürfen länger laufen (bis 500 Leads); erst nach 4 h als hängend melden.
create or replace function public.worker_health()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'worker_last_seen_s', (select extract(epoch from now() - max(last_seen))::int from public.workers),
    'queued', (select count(*) from public.jobs where status = 'queued'),
    'running', (select count(*) from public.jobs where status = 'running'),
    'stuck', (select count(*) from public.jobs where status = 'running'
              and started_at < now() - case when type = 'lead_search' then interval '4 hours' else interval '40 minutes' end),
    'failed_last_hour', (select count(*) from public.jobs where status = 'failed' and finished_at > now() - interval '1 hour')
  );
$$;
