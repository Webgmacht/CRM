-- Claude-Abo-Auslastung (vom Worker aus den offiziellen rate_limit_event-Meldungen von Claude Code gespeichert)
alter table public.jobs drop constraint if exists jobs_type_check;
alter table public.jobs add constraint jobs_type_check check (type in (
  'lead_search', 'analyze_website', 'generate_draft', 'write_outreach', 'push_instantly',
  'instantly_campaign', 'instantly_sync', 'reply_suggestion', 'auto_reply', 'usage_refresh', 'worker_restart'
));
insert into public.crm_settings (key, value) values ('claude_usage', '{}') on conflict do nothing;
notify pgrst, 'reload schema';
