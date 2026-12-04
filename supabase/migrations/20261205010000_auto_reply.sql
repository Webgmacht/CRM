-- Antwort-Agent: Einstellungen, Status pro Antwort, neuer Auftragstyp

create table if not exists public.crm_settings (
  key text primary key check (key ~ '^[a-z_]{1,40}$'),
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.crm_settings enable row level security;
revoke all on public.crm_settings from anon, authenticated;
grant select, insert, update (key, value) on public.crm_settings to authenticated;
drop policy if exists "CRM verwaltet Einstellungen" on public.crm_settings;
create policy "CRM verwaltet Einstellungen" on public.crm_settings for all to authenticated
  using (public.is_crm_user()) with check (public.is_crm_user());
drop trigger if exists crm_settings_set_updated_at on public.crm_settings;
create trigger crm_settings_set_updated_at before update on public.crm_settings
  for each row execute function public.set_updated_at();
insert into public.crm_settings (key, value) values ('auto_reply', '{"enabled": false}') on conflict do nothing;

alter table public.replies
  add column if not exists eaccount text,
  add column if not exists auto_status text check (auto_status in ('wartet', 'gesendet', 'uebersprungen', 'braucht_mensch', 'fehler')),
  add column if not exists auto_text text,
  add column if not exists auto_reason text,
  add column if not exists auto_at timestamptz;

alter table public.jobs drop constraint if exists jobs_type_check;
alter table public.jobs add constraint jobs_type_check check (type in (
  'lead_search', 'analyze_website', 'generate_draft', 'write_outreach', 'push_instantly',
  'instantly_campaign', 'instantly_sync', 'reply_suggestion', 'auto_reply', 'worker_restart'
));

notify pgrst, 'reload schema';
