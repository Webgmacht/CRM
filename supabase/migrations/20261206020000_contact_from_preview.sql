-- Anfragen aus einem Entwurf: welcher Entwurf (Slug), damit der Worker die Firma zuordnet
-- und die Nachfass-Mail in Instantly stoppt.
alter table public.contact_requests
  add column if not exists preview_slug text check (preview_slug is null or char_length(preview_slug) <= 200),
  add column if not exists company_id uuid references public.companies (id) on delete set null,
  add column if not exists handled_by_worker timestamptz;

grant insert (preview_slug) on public.contact_requests to anon;

-- Ältere Anfragen nicht mehr verarbeiten
update public.contact_requests set handled_by_worker = now() where handled_by_worker is null;
