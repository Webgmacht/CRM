-- Gezielte Firmensuche (Firma oder Website eingeben, Treffer übernehmen) und Test-Leads
begin;

alter table public.jobs drop constraint if exists jobs_type_check;
alter table public.jobs add constraint jobs_type_check check (type in (
  'lead_search', 'analyze_website', 'generate_draft', 'write_outreach', 'push_instantly',
  'instantly_campaign', 'instantly_sync', 'reply_suggestion', 'auto_reply', 'usage_refresh', 'worker_restart',
  'company_lookup'
));

-- Test-Leads durchlaufen Analyse und Entwurf, werden aber nie an echte Kampagnen übertragen
alter table public.companies add column if not exists is_test boolean not null default false;

commit;
