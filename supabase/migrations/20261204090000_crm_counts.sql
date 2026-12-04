-- Tempo: alle Zähler für Übersicht und Leads-Liste in einer Abfrage (RLS gilt, security invoker)
create or replace function public.crm_counts()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'leads', (select count(*) from public.companies),
    'per_status', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from public.companies group by status) s), '{}'::jsonb),
    'analysiert', (select count(*) from public.companies where analyzed_at is not null),
    'entwuerfe', (select count(*) from public.companies where preview_url is not null),
    'outreach', (select count(*) from public.companies where outreach_status in ('uebertragen', 'gesendet', 'geantwortet', 'interessiert', 'abgemeldet')),
    'interessiert', (select count(*) from public.companies where status = 'interessiert'),
    'offene_antworten', (select count(*) from public.replies where not handled)
  );
$$;

revoke execute on function public.crm_counts() from public, anon;
grant execute on function public.crm_counts() to authenticated;
notify pgrst, 'reload schema';
