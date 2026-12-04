-- Fernbetrieb: Neustart-Auftrag und Gesundheitsstatus ohne Login (nur Kennzahlen, keine Daten)

alter table public.jobs drop constraint if exists jobs_type_check;
alter table public.jobs add constraint jobs_type_check check (type in (
  'lead_search', 'analyze_website', 'generate_draft', 'write_outreach', 'push_instantly',
  'instantly_campaign', 'instantly_sync', 'reply_suggestion', 'worker_restart'
));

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
    'stuck', (select count(*) from public.jobs where status = 'running' and started_at < now() - interval '40 minutes'),
    'failed_last_hour', (select count(*) from public.jobs where status = 'failed' and finished_at > now() - interval '1 hour')
  );
$$;

revoke execute on function public.worker_health() from public;
grant execute on function public.worker_health() to anon, authenticated, service_role;
