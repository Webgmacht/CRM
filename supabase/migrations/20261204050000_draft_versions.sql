-- Ein Entwurf behält pro Firma denselben Link; neue Versionen überschreiben die Preview.
alter table public.website_drafts drop constraint if exists website_drafts_slug_key;
create unique index if not exists website_drafts_slug_version_key on public.website_drafts (slug, version);
