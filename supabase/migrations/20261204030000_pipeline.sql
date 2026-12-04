-- Pipeline: Website-Analyse, Entwürfe/Previews, Kampagnen, Outreach, Antworten
-- Voraussetzung: 20261204020000_leads_agents.sql

begin;

-- 1) Aufträge: neue Typen, Bezug zu einem Lead, Stapel
alter table public.jobs drop constraint if exists jobs_type_check;
alter table public.jobs add constraint jobs_type_check check (type in (
  'lead_search', 'analyze_website', 'generate_draft', 'write_outreach', 'push_instantly',
  'instantly_campaign', 'instantly_sync', 'reply_suggestion'
));
alter table public.jobs
  add column if not exists company_id uuid references public.companies (id) on delete cascade,
  add column if not exists batch_id uuid;
create index if not exists jobs_company_idx on public.jobs (company_id, created_at desc);
grant insert (type, payload, company_id, batch_id) on public.jobs to authenticated;

-- 2) Kennzahlen direkt am Lead (für Liste und Filter)
alter table public.companies
  add column if not exists website_score int check (website_score is null or website_score between 0 and 100),
  add column if not exists potential text check (potential is null or potential in ('hoch', 'mittel', 'tief')),
  add column if not exists analyzed_at timestamptz,
  add column if not exists preview_url text check (preview_url is null or char_length(preview_url) <= 500),
  add column if not exists draft_at timestamptz,
  add column if not exists outreach_status text check (outreach_status is null or char_length(outreach_status) <= 50);

-- 3) Website-Analysen
create table if not exists public.website_analyses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  company_id uuid not null references public.companies (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete set null,
  url text,
  final_url text,
  status text not null check (status in ('ok', 'fehler', 'keine_website')),
  error text,
  score int check (score is null or score between 0 and 100),
  potential text check (potential is null or potential in ('hoch', 'mittel', 'tief')),
  lighthouse jsonb not null default '{}'::jsonb,
  checks jsonb not null default '{}'::jsonb,
  findings jsonb not null default '[]'::jsonb,
  content jsonb not null default '{}'::jsonb,
  screenshot_desktop text,
  screenshot_mobile text,
  duration_ms int
);
create index if not exists website_analyses_company_idx on public.website_analyses (company_id, created_at desc);

-- 4) Entwürfe und Previews
create table if not exists public.website_drafts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  company_id uuid not null references public.companies (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete set null,
  version int not null default 1,
  template text,
  content jsonb not null default '{}'::jsonb,
  slug text unique,
  preview_url text,
  status text not null default 'bereit' check (status in ('bereit', 'qa_fehler', 'freigegeben', 'verworfen')),
  qa jsonb not null default '{}'::jsonb,
  screenshot_desktop text,
  screenshot_mobile text,
  duration_ms int
);
create index if not exists website_drafts_company_idx on public.website_drafts (company_id, created_at desc);

-- 5) Kampagnen (gespiegelt aus Instantly)
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  instantly_id text unique,
  name text not null check (char_length(name) between 1 and 200),
  status text not null default 'entwurf' check (char_length(status) <= 50),
  subject text check (subject is null or char_length(subject) <= 300),
  body text check (body is null or char_length(body) <= 20000),
  followup_body text check (followup_body is null or char_length(followup_body) <= 20000),
  is_test boolean not null default false,
  stats jsonb not null default '{}'::jsonb
);

-- 6) Outreach pro Lead
create table if not exists public.outreach (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  company_id uuid not null references public.companies (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  email text not null check (char_length(email) <= 320),
  is_test boolean not null default false,
  personalization text check (personalization is null or char_length(personalization) <= 3000),
  subject_hint text check (subject_hint is null or char_length(subject_hint) <= 300),
  status text not null default 'vorbereitet'
    check (status in ('vorbereitet', 'uebertragen', 'gesendet', 'geantwortet', 'interessiert', 'abgemeldet', 'bounce', 'fehler')),
  instantly_lead_id text,
  error text,
  pushed_at timestamptz,
  last_event_at timestamptz
);
create index if not exists outreach_company_idx on public.outreach (company_id, created_at desc);
create unique index if not exists outreach_campaign_email_key on public.outreach (campaign_id, email);

-- 7) Antworten
create table if not exists public.replies (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  company_id uuid references public.companies (id) on delete set null,
  outreach_id uuid references public.outreach (id) on delete set null,
  instantly_email_id text unique,
  thread_id text,
  from_email text,
  to_email text,
  subject text,
  body_text text,
  received_at timestamptz,
  category text not null default 'sonstiges'
    check (category in ('interessiert', 'spaeter', 'kein_interesse', 'abmeldung', 'abwesenheit', 'sonstiges')),
  suggestion text,
  handled boolean not null default false
);
create index if not exists replies_received_idx on public.replies (received_at desc);

-- updated_at
drop trigger if exists website_drafts_set_updated_at on public.website_drafts;
create trigger website_drafts_set_updated_at before update on public.website_drafts
  for each row execute function public.set_updated_at();
drop trigger if exists campaigns_set_updated_at on public.campaigns;
create trigger campaigns_set_updated_at before update on public.campaigns
  for each row execute function public.set_updated_at();
drop trigger if exists outreach_set_updated_at on public.outreach;
create trigger outreach_set_updated_at before update on public.outreach
  for each row execute function public.set_updated_at();

-- 8) Rechte: CRM-Benutzer über RLS, Worker über Secret Key
alter table public.website_analyses enable row level security;
alter table public.website_drafts enable row level security;
alter table public.campaigns enable row level security;
alter table public.outreach enable row level security;
alter table public.replies enable row level security;

revoke all on public.website_analyses, public.website_drafts, public.campaigns, public.outreach, public.replies
  from anon, authenticated;

grant select on public.website_analyses to authenticated;
grant select, update (status) on public.website_drafts to authenticated;
grant select, insert, update (name, subject, body, followup_body) on public.campaigns to authenticated;
grant select on public.outreach to authenticated;
grant select, update (category, handled) on public.replies to authenticated;

drop policy if exists "CRM lesen Analysen" on public.website_analyses;
create policy "CRM lesen Analysen" on public.website_analyses for select to authenticated using ((select public.is_crm_user()));

drop policy if exists "CRM verwalten Entwürfe" on public.website_drafts;
create policy "CRM verwalten Entwürfe" on public.website_drafts for all to authenticated
  using ((select public.is_crm_user())) with check ((select public.is_crm_user()));

drop policy if exists "CRM verwalten Kampagnen" on public.campaigns;
create policy "CRM verwalten Kampagnen" on public.campaigns for all to authenticated
  using ((select public.is_crm_user())) with check ((select public.is_crm_user()));

drop policy if exists "CRM lesen Outreach" on public.outreach;
create policy "CRM lesen Outreach" on public.outreach for select to authenticated using ((select public.is_crm_user()));

drop policy if exists "CRM verwalten Antworten" on public.replies;
create policy "CRM verwalten Antworten" on public.replies for all to authenticated
  using ((select public.is_crm_user())) with check ((select public.is_crm_user()));

-- 9) Privater Speicher für Screenshots (CRM liest über signierte URLs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "CRM lesen Medien" on storage.objects;
create policy "CRM lesen Medien" on storage.objects for select to authenticated
  using (bucket_id = 'media' and (select public.is_crm_user()));

commit;
