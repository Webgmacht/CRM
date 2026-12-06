-- Online-Beauftragung aus dem Entwurf (preview.webgmacht.ch) und digitale Freigabe.
-- Ablauf: beauftragt → in_arbeit → zur_freigabe → freigegeben → live (oder storniert).
-- Kunden haben keinen Tabellenzugriff: sie bestellen und geben frei über die Funktionen unten,
-- die nur mit dem geheimen Token des Auftrags funktionieren (Statusseite webgmacht.ch/auftrag/<token>).

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  token uuid not null unique default gen_random_uuid(),
  company_id uuid references public.companies (id) on delete set null,
  preview_slug text check (preview_slug is null or char_length(preview_slug) <= 200),
  package text not null check (package in ('starter', 'professional', 'premium')),
  price_chf integer not null check (price_chf > 0),
  name text not null check (char_length(name) between 1 and 200),
  email text not null check (char_length(email) between 3 and 320),
  company text not null check (char_length(company) between 1 and 200),
  street text not null check (char_length(street) between 1 and 200),
  postal_code text not null check (char_length(postal_code) between 4 and 10),
  city text not null check (char_length(city) between 1 and 100),
  message text check (message is null or char_length(message) <= 5000),
  status text not null default 'beauftragt'
    check (status in ('beauftragt', 'in_arbeit', 'zur_freigabe', 'freigegeben', 'live', 'storniert')),
  invoice_sent_at timestamptz,
  paid_at timestamptz,
  review_url text check (review_url is null or review_url ~ '^https://'),
  approved_at timestamptz,
  change_request text check (change_request is null or char_length(change_request) <= 5000),
  change_requested_at timestamptz,
  live_url text check (live_url is null or live_url ~ '^https://'),
  notified_status text,
  notify_error text,
  notes text check (notes is null or char_length(notes) <= 10000),
  is_test boolean not null default false
);

create index if not exists orders_company_idx on public.orders (company_id);
create index if not exists orders_status_idx on public.orders (status, created_at desc);

drop trigger if exists orders_updated_at on public.orders;
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.orders enable row level security;

drop policy if exists "CRM-Benutzer verwalten Aufträge" on public.orders;
create policy "CRM-Benutzer verwalten Aufträge" on public.orders
  for all to authenticated
  using ((select public.is_crm_user()))
  with check ((select public.is_crm_user()));

-- Bestellung aus dem Entwurf. Preis kommt aus dem Paket, nicht vom Browser.
create or replace function public.place_order(
  p_slug text, p_package text, p_name text, p_email text, p_company text,
  p_street text, p_postal_code text, p_city text, p_message text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_price integer;
  v_company uuid;
  v_test boolean := false;
  v_token uuid;
begin
  v_price := case p_package when 'starter' then 990 when 'professional' then 1490 when 'premium' then 1990 end;
  if v_price is null then raise exception 'Ungültiges Paket'; end if;
  if p_email !~ '^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' then raise exception 'Ungültige E-Mail'; end if;

  if p_slug is not null then
    select d.company_id, c.is_test into v_company, v_test
      from public.website_drafts d join public.companies c on c.id = d.company_id
      where d.slug = p_slug limit 1;
  end if;

  -- Doppelklick / erneutes Absenden: offenen Auftrag derselben Firma zurückgeben
  if v_company is not null then
    select o.token into v_token from public.orders o
      where o.company_id = v_company and o.status <> 'storniert' and o.created_at > now() - interval '1 day'
      order by o.created_at desc limit 1;
    if v_token is not null then return v_token; end if;
  end if;

  insert into public.orders (company_id, preview_slug, package, price_chf, name, email, company, street, postal_code, city, message, is_test)
  values (v_company, nullif(trim(p_slug), ''), p_package, v_price, trim(p_name), lower(trim(p_email)), trim(p_company),
          trim(p_street), trim(p_postal_code), trim(p_city), nullif(trim(coalesce(p_message, '')), ''), coalesce(v_test, false))
  returning token into v_token;

  if v_company is not null and not coalesce(v_test, false) then
    update public.companies set status = 'kunde', outreach_status = 'beauftragt' where id = v_company;
  end if;
  if v_company is not null then
    insert into public.activity_log (company_id, actor, action, details)
    values (v_company, 'kunde', 'auftrag', jsonb_build_object('paket', p_package, 'preis', v_price, 'test', coalesce(v_test, false)));
  end if;
  return v_token;
end $$;

-- Statusseite: nur die Angaben, die der Kunde ohnehin kennt
create or replace function public.order_by_token(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'created_at', o.created_at, 'package', o.package, 'price_chf', o.price_chf,
    'name', o.name, 'email', o.email, 'company', o.company,
    'street', o.street, 'postal_code', o.postal_code, 'city', o.city,
    'status', o.status, 'invoice_sent_at', o.invoice_sent_at, 'paid_at', o.paid_at,
    'review_url', case when o.status in ('zur_freigabe', 'freigegeben', 'live') then o.review_url end,
    'preview_url', case when o.preview_slug is not null then 'https://preview.webgmacht.ch/' || o.preview_slug || '/' end,
    'approved_at', o.approved_at, 'change_request', o.change_request, 'change_requested_at', o.change_requested_at,
    'live_url', o.live_url)
  from public.orders o where o.token = p_token;
$$;

-- Freigabe oder Änderungswunsch, nur solange der Auftrag zur Freigabe steht
create or replace function public.review_order(p_token uuid, p_approve boolean, p_changes text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where token = p_token for update;
  if not found then raise exception 'Auftrag nicht gefunden'; end if;
  if v_order.status <> 'zur_freigabe' then return v_order.status; end if;

  if p_approve then
    update public.orders set status = 'freigegeben', approved_at = now() where id = v_order.id;
    if v_order.company_id is not null then
      insert into public.activity_log (company_id, actor, action, details) values (v_order.company_id, 'kunde', 'auftrag', jsonb_build_object('status', 'freigegeben'));
    end if;
    return 'freigegeben';
  end if;

  if char_length(trim(coalesce(p_changes, ''))) < 5 or char_length(p_changes) > 5000 then raise exception 'Bitte beschreiben Sie die Änderungen'; end if;
  update public.orders set status = 'in_arbeit', change_request = trim(p_changes), change_requested_at = now() where id = v_order.id;
  if v_order.company_id is not null then
    insert into public.activity_log (company_id, actor, action, details) values (v_order.company_id, 'kunde', 'auftrag', jsonb_build_object('status', 'aenderungen'));
  end if;
  return 'in_arbeit';
end $$;

revoke all on function public.place_order(text, text, text, text, text, text, text, text, text) from public;
revoke all on function public.order_by_token(uuid) from public;
revoke all on function public.review_order(uuid, boolean, text) from public;
grant execute on function public.place_order(text, text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.order_by_token(uuid) to anon, authenticated;
grant execute on function public.review_order(uuid, boolean, text) to anon, authenticated;
