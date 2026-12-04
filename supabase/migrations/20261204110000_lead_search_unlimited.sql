-- Unbegrenzte Lead-Suchen laufen stunden- oder nächtelang. Als hängend gilt eine Lead-Suche erst,
-- wenn sie 40 Minuten keinen Fortschritt mehr meldet (updated_at), nicht nach fester Laufzeit.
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
    'stuck', (select count(*) from public.jobs where status = 'running' and (
                (type = 'lead_search' and updated_at < now() - interval '40 minutes')
                or (type <> 'lead_search' and started_at < now() - interval '40 minutes'))),
    'failed_last_hour', (select count(*) from public.jobs where status = 'failed' and finished_at > now() - interval '1 hour')
  );
$$;
