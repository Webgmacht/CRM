-- Leads, Agent-Aufträge, Aktivitäten und Worker-Status
-- Voraussetzung: 20261204010000_crm_access.sql (crm_users, is_crm_user, set_updated_at)

begin;

-- Domain aus einer URL: ohne Protokoll, ohne www, ohne Pfad. Dient der Duplikaterkennung.
create or replace function public.normalize_domain(url text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    lower(regexp_replace(regexp_replace(btrim(coalesce(url, '')), '^([a-z]+://)?(www\.)?', '', 'i'), '[/?#:].*$', '')),
    ''
  );
$$;

-- 1) Aufträge für die Agents (Job Queue). Angelegt im CRM, abgearbeitet vom Worker auf dem Mac.
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  type text not null check (type in ('lead_search')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'canceled')),
  progress text check (progress is null or char_length(progress) <= 500),
  log jsonb not null default '[]'::jsonb,
  result jsonb,
  error text check (error is null or char_length(error) <= 5000),
  attempts int not null default 0,
  worker text,
  cancel_requested boolean not null default false,
  started_at timestamptz,
  finished_at timestamptz
);

create index if not exists jobs_status_created_idx on public.jobs (status, created_at);
create index if not exists jobs_created_at_idx on public.jobs (created_at desc);

-- 2) Unternehmen / Leads
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 300),
  branche text check (branche is null or char_length(branche) <= 200),
  adresse text check (adresse is null or char_length(adresse) <= 300),
  plz text check (plz is null or char_length(plz) <= 20),
  ort text check (ort is null or char_length(ort) <= 200),
  kanton text check (kanton is null or char_length(kanton) <= 50),
  website text check (website is null or char_length(website) <= 500),
  email text check (email is null or char_length(email) <= 320),
  telefon text check (telefon is null or char_length(telefon) <= 50),
  kontaktperson text check (kontaktperson is null or char_length(kontaktperson) <= 200),
  beschreibung text check (beschreibung is null or char_length(beschreibung) <= 2000),
  status text not null default 'neu'
    check (status in ('neu', 'qualifiziert', 'kontaktiert', 'interessiert', 'kunde', 'ausgeschlossen')),
  notes text check (notes is null or char_length(notes) <= 10000),
  quelle text not null default 'manuell' check (char_length(quelle) <= 200),
  job_id uuid references public.jobs (id) on delete set null,
  extra jsonb not null default '{}'::jsonb,
  domain text generated always as (public.normalize_domain(website)) stored,
  dedupe_key text generated always as (
    coalesce(
      public.normalize_domain(website),
      'n:' || lower(btrim(name)) || '|' || lower(btrim(coalesce(ort, '')))
    )
  ) stored,
  constraint companies_dedupe_key_key unique (dedupe_key)
);

comment on table public.companies is 'Leads und Unternehmen (CSV-Import, Lead-Suche, manuell).';

create index if not exists companies_created_at_idx on public.companies (created_at desc);
create index if not exists companies_status_idx on public.companies (status);

-- 3) Aktivitäten (Timeline pro Lead, Nachvollziehbarkeit aller Agents)
create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  company_id uuid references public.companies (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete set null,
  actor text not null default 'crm' check (char_length(actor) <= 100),
  action text not null check (char_length(action) <= 100),
  details jsonb not null default '{}'::jsonb
);

create index if not exists activity_log_company_idx on public.activity_log (company_id, created_at desc);

-- 4) Worker-Status (Lebenszeichen des Workers auf dem Mac)
create table if not exists public.workers (
  id text primary key check (char_length(id) <= 100),
  last_seen timestamptz not null default now(),
  info jsonb not null default '{}'::jsonb
);

-- updated_at automatisch setzen
drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at before update on public.jobs
  for each row execute function public.set_updated_at();

drop trigger if exists companies_set_updated_at on public.companies;
create trigger companies_set_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

-- 5) Rechte: CRM-Benutzer (Login + crm_users) über RLS, der Worker über den Secret Key (umgeht RLS)
alter table public.jobs enable row level security;
alter table public.companies enable row level security;
alter table public.activity_log enable row level security;
alter table public.workers enable row level security;

revoke all on public.jobs, public.companies, public.activity_log, public.workers from anon, authenticated;

grant select on public.jobs to authenticated;
grant insert (type, payload) on public.jobs to authenticated;

grant select, insert, update, delete on public.companies to authenticated;
grant select, insert on public.activity_log to authenticated;
grant select on public.workers to authenticated;

drop policy if exists "CRM-Benutzer lesen Aufträge" on public.jobs;
create policy "CRM-Benutzer lesen Aufträge" on public.jobs
  for select to authenticated using ((select public.is_crm_user()));

drop policy if exists "CRM-Benutzer erstellen Aufträge" on public.jobs;
create policy "CRM-Benutzer erstellen Aufträge" on public.jobs
  for insert to authenticated
  with check ((select public.is_crm_user()) and status = 'queued' and created_by = (select auth.uid()));

drop policy if exists "CRM-Benutzer verwalten Leads" on public.companies;
create policy "CRM-Benutzer verwalten Leads" on public.companies
  for all to authenticated
  using ((select public.is_crm_user()))
  with check ((select public.is_crm_user()));

drop policy if exists "CRM-Benutzer lesen Aktivitäten" on public.activity_log;
create policy "CRM-Benutzer lesen Aktivitäten" on public.activity_log
  for select to authenticated using ((select public.is_crm_user()));

drop policy if exists "CRM-Benutzer schreiben Aktivitäten" on public.activity_log;
create policy "CRM-Benutzer schreiben Aktivitäten" on public.activity_log
  for insert to authenticated with check ((select public.is_crm_user()) and actor = 'crm');

drop policy if exists "CRM-Benutzer sehen Worker" on public.workers;
create policy "CRM-Benutzer sehen Worker" on public.workers
  for select to authenticated using ((select public.is_crm_user()));

-- 6) Auftrag abbrechen (aus dem CRM): wartend → sofort abgebrochen, laufend → Abbruch anfordern
create or replace function public.cancel_job(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_crm_user() then
    raise exception 'Kein Zugriff';
  end if;
  update public.jobs set status = 'canceled', finished_at = now(), progress = 'Abgebrochen'
    where id = p_id and status = 'queued';
  update public.jobs set cancel_requested = true
    where id = p_id and status = 'running';
end;
$$;

revoke execute on function public.cancel_job(uuid) from public, anon;
grant execute on function public.cancel_job(uuid) to authenticated;

-- 7) Nächsten Auftrag atomar übernehmen (nur Worker, kein Auftrag läuft doppelt)
create or replace function public.claim_job(p_worker text, p_types text[])
returns setof public.jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.jobs j
     set status = 'running', worker = p_worker, started_at = now(), attempts = j.attempts + 1, progress = 'Gestartet'
   where j.id = (
     select q.id from public.jobs q
      where q.status = 'queued' and q.type = any (p_types)
      order by q.created_at
      for update skip locked
      limit 1
   )
  returning j.*;
end;
$$;

revoke execute on function public.claim_job(text, text[]) from public, anon, authenticated;
grant execute on function public.claim_job(text, text[]) to service_role;

commit;
