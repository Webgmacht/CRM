-- CRM für webgmacht.ch
-- Voraussetzung: Migration 20261204000000_contact_requests.sql aus dem Website-Repo ist ausgeführt.

-- 1) Pipeline-Status, Notizen und Änderungszeitpunkt
alter table public.contact_requests drop constraint if exists contact_requests_status_check;

update public.contact_requests set status = 'kontaktiert' where status = 'in_bearbeitung';
update public.contact_requests set status = 'gewonnen' where status = 'erledigt';

alter table public.contact_requests
  add constraint contact_requests_status_check
  check (status in ('neu', 'kontaktiert', 'offerte', 'gewonnen', 'verloren'));

alter table public.contact_requests
  add column if not exists notes text check (notes is null or char_length(notes) <= 10000),
  add column if not exists updated_at timestamptz not null default now();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists contact_requests_set_updated_at on public.contact_requests;
create trigger contact_requests_set_updated_at
  before update on public.contact_requests
  for each row execute function public.set_updated_at();

-- 2) Freigabeliste: nur diese Benutzer dürfen das CRM nutzen
create table if not exists public.crm_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.crm_users enable row level security;
revoke all on public.crm_users from anon, authenticated;
grant select on public.crm_users to authenticated;

drop policy if exists "CRM-Benutzer sehen den eigenen Eintrag" on public.crm_users;
create policy "CRM-Benutzer sehen den eigenen Eintrag"
  on public.crm_users
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.is_crm_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.crm_users where user_id = (select auth.uid()));
$$;

revoke execute on function public.is_crm_user() from public, anon;
grant execute on function public.is_crm_user() to authenticated;

-- 3) Rechte für angemeldete CRM-Benutzer auf die Anfragen
grant select, delete on public.contact_requests to authenticated;
grant update (status, notes) on public.contact_requests to authenticated;

drop policy if exists "CRM-Benutzer lesen Anfragen" on public.contact_requests;
create policy "CRM-Benutzer lesen Anfragen"
  on public.contact_requests
  for select
  to authenticated
  using ((select public.is_crm_user()));

drop policy if exists "CRM-Benutzer bearbeiten Anfragen" on public.contact_requests;
create policy "CRM-Benutzer bearbeiten Anfragen"
  on public.contact_requests
  for update
  to authenticated
  using ((select public.is_crm_user()))
  with check ((select public.is_crm_user()));

drop policy if exists "CRM-Benutzer löschen Anfragen" on public.contact_requests;
create policy "CRM-Benutzer löschen Anfragen"
  on public.contact_requests
  for delete
  to authenticated
  using ((select public.is_crm_user()));

-- Benutzer freischalten (nachdem er unter Authentication > Users angelegt wurde):
-- insert into public.crm_users (user_id)
-- select id from auth.users where email = 'test.panat@gmail.com';
