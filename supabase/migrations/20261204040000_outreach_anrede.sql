-- Anrede pro Outreach (z.B. "Guten Tag Frau Muster"), für die Instantly-Variable {{anrede}}
alter table public.outreach
  add column if not exists anrede text check (anrede is null or char_length(anrede) <= 200);
