-- Zeitstempel kommen von der Datenbank, nicht von der (evtl. falsch gehenden) Uhr des Worker-Rechners.

create or replace function public.jobs_set_finished_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('done', 'failed', 'canceled') and old.status is distinct from new.status then
    new.finished_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_set_finished_at on public.jobs;
create trigger jobs_set_finished_at before update on public.jobs
  for each row execute function public.jobs_set_finished_at();

-- Lebenszeichen des Workers mit Serverzeit
create or replace function public.worker_heartbeat(p_id text, p_info jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.workers (id, last_seen, info) values (p_id, now(), coalesce(p_info, '{}'::jsonb))
  on conflict (id) do update set last_seen = now(), info = excluded.info;
$$;

revoke execute on function public.worker_heartbeat(text, jsonb) from public, anon, authenticated;
grant execute on function public.worker_heartbeat(text, jsonb) to service_role;
