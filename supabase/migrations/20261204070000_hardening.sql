-- Security-Audit 04.12.2026: kleine Härtungen

-- Supabase-Hilfsfunktion (Event-Trigger) nicht per API aufrufbar machen
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- Kampagnen: CRM-Benutzer setzen nur Inhalte, Instantly-ID und Kennzahlen setzt der Worker
revoke insert on public.campaigns from authenticated;
grant insert (name, subject, body, followup_body, is_test, status) on public.campaigns to authenticated;
