# webgmacht.ch CRM

Internes CRM für die Anfragen aus dem Kontaktformular von [webgmacht.ch](https://webgmacht.ch).
Greift auf dieselbe Supabase-Datenbank zu wie die Website.

Next.js 16 (App Router), Tailwind CSS v4, Supabase Auth und `@supabase/ssr`.

## Funktionen

- Anmeldung mit E-Mail und Passwort (Supabase Auth)
- Übersicht mit Kennzahlen, Pipeline-Wert und neuesten Anfragen
- Anfragenliste mit Status-Filter und Suche
- Detailansicht: Status ändern, interne Notizen, per E-Mail antworten, löschen

Pipeline: Neu, Kontaktiert, Offerte gesendet, Gewonnen, Verloren.

## Einrichtung

1. Im Website-Repo muss `supabase/migrations/20261204000000_contact_requests.sql` bereits ausgeführt sein.
2. `supabase/migrations/20261204010000_crm_access.sql` im Supabase SQL-Editor ausführen.
3. In Supabase unter Authentication > Users einen Benutzer anlegen (E-Mail und Passwort).
4. Den Benutzer für das CRM freischalten:

   ```sql
   insert into public.crm_users (user_id)
   select id from auth.users where email = 'test.panat@gmail.com';
   ```

5. `.env.local` ausfüllen (Vorlage: `.env.example`) und starten:

   ```bash
   npm install
   npm run dev
   ```

| Variable | Beschreibung |
| --- | --- |
| `SUPABASE_URL` | Project URL aus Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable bzw. anon Key (derselbe wie bei der Website) |

## Sicherheit

Der Zugriff wird in der Datenbank per Row Level Security geprüft: Nur Benutzer in `crm_users` können Anfragen lesen,
Status und Notizen ändern oder Anfragen löschen. Ein angemeldeter Benutzer ohne Freischaltung sieht nichts.
Empfehlung: In Supabase unter Authentication > Sign In / Providers die öffentliche Registrierung deaktivieren.

## Firmennetz / Proxy

`npm run dev` setzt `NODE_USE_ENV_PROXY=1` und `NODE_OPTIONS=--use-system-ca`. Damit nutzt Node.js (ab v24) den
Proxy aus `HTTPS_PROXY` und die Zertifikate aus dem macOS-Schlüsselbund. Ohne diese Einstellungen schlägt die
Verbindung zu Supabase hinter einem Firmen-Proxy mit `fetch failed` fehl. Ausserhalb eines Proxys hat das keine Wirkung.
