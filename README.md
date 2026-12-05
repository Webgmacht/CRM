# webgmacht.ch CRM

Internes CRM von [webgmacht.ch](https://webgmacht.ch): Anfragen aus dem Kontaktformular, Leads (CSV-Import und
Lead-Suche) und Agents, die ein Worker auf dem Mac mit Claude Code abarbeitet. Greift auf dieselbe Supabase-Datenbank
zu wie die Website.

Next.js 16 (App Router), Tailwind CSS v4, Supabase Auth und `@supabase/ssr`.

## Funktionen

- Anmeldung mit E-Mail und Passwort (Supabase Auth)
- Übersicht mit Kennzahlen, Pipeline-Wert und neuesten Anfragen
- Anfragenliste mit Status-Filter und Suche
- Detailansicht: Status ändern, interne Notizen, per E-Mail antworten, löschen

Pipeline: Neu, Kontaktiert, Offerte gesendet, Gewonnen, Verloren.

- **Leads** (`/leads`): Liste mit Status-Filter und Suche, Detailansicht mit Status, Notizen und Verlauf
- **CSV-Import** (`/leads/import`): Komma oder Semikolon, UTF-8 oder Excel (Windows-1252), Spalten werden automatisch
  zugeordnet und können angepasst werden; nicht zugeordnete Spalten landen als Zusatzfelder beim Lead. Duplikate
  (gleiche Website-Domain, sonst gleicher Name am gleichen Ort) werden übersprungen.
- **Agents** (`/agents`): Lead-Suche nach Branche und Region starten, Aufträge live verfolgen und abbrechen,
  Worker-Status (online/offline)

## Worker (Agents)

Aufträge landen in der Tabelle `jobs`. Der Worker auf dem Mac (`worker/worker.mjs`) holt sie ab und startet dafür
Claude Code mit dem Webgmacht-Profil (`~/.claude-zweitaccount`, Abo-Login). KI-Arbeit startet nur durch eine Aktion im
CRM, nie nach Zeitplan.

- Konfiguration: `~/.config/webgmacht/worker.env` mit `SUPABASE_URL` und `SUPABASE_SECRET_KEY` (nie ins Repo) sowie
  `WORKER_ID` (fester Name des Workers, sonst der Rechnername, der sich unter macOS ändern kann)
- Manuell starten: `npm run worker`
- Dauerbetrieb: `~/Library/LaunchAgents/ch.webgmacht.worker.plist`
  (`launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/ch.webgmacht.worker.plist`), Log in
  `~/Library/Logs/webgmacht-worker.log`
- Claude darf im Worker keine Shell und keine Dateien schreiben; gelesen werden nur Dateien im Arbeitsordner des
  Auftrags (z.B. die Bilder eines Entwurfs). Ergebnisse kommen als strukturiertes JSON zurück.
- Einrichtung: `cd worker && npm install && npx playwright install chromium`
- `worker.env` braucht zusätzlich `NETLIFY_PREVIEW_SITE_ID` und `PREVIEW_BASE_URL`; Netlify- und Instantly-Key liegen in
  `~/.config/webgmacht/netlify.key` bzw. `instantly.key`
- Previews nach Template-Änderungen neu rendern (ohne Claude): `cd worker && npm run rerender`

### Aufträge

| Typ | KI | Was passiert |
| --- | --- | --- |
| `lead_search` | ja | Firmen nach Branche/Region im Web suchen |
| `company_lookup` | ja | Eine bestimmte Firma (Name oder Website) suchen; pro Treffer im CRM «Testlauf» (Test-Lead, Analyse und immer Entwurf, nie an echte Kampagnen) oder «Normaler Prozess» |
| `analyze_website` | nein | Screenshots, Mobile-Check, Lighthouse, Score und Potenzial; optional danach Entwurf |
| `generate_draft` | ja | Inhalte und Bildauswahl durch Claude, Rendering mit `worker/template`, Deploy auf die Preview-Site, QA |
| `write_outreach` | ja | Persönliche Einleitung pro Lead, Outreach anlegen, nach Instantly übertragen |
| `instantly_campaign` / `push_instantly` / `instantly_sync` | nein | Kampagnen anlegen/starten/pausieren, Leads übertragen, Abgleich (zusätzlich alle 5 Min. automatisch) |
| `reply_suggestion` | ja | Antwortvorschlag auf eine eingegangene Antwort |

## Deploy

CRM: https://crm.webgmacht.ch (Netlify-Projekt `webgmacht-crm`). Deploy von diesem Ordner aus:

```bash
NETLIFY_AUTH_TOKEN=$(cat ~/.config/webgmacht/netlify.key) netlify deploy --build --prod --site webgmacht-crm
```

Previews: Netlify-Projekt `webgmacht-previews` (öffentlich, `noindex`), wird vom Worker veröffentlicht.

## Einrichtung

1. Im Website-Repo muss `supabase/migrations/20261204000000_contact_requests.sql` bereits ausgeführt sein.
2. `supabase/migrations/20261204010000_crm_access.sql` und danach `20261204020000_leads_agents.sql` im Supabase
   SQL-Editor ausführen.
3. In Supabase unter Authentication > Users einen Benutzer anlegen (E-Mail und Passwort).
4. Den Benutzer für das CRM freischalten:

   ```sql
   insert into public.crm_users (user_id)
   select id from auth.users where email = 'info@webgmacht.ch';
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
