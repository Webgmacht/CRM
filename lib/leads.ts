export const LEAD_STATUSES = [
  { id: "neu", label: "Neu", tone: "bg-blue-50 text-blue-700 ring-blue-200" },
  { id: "qualifiziert", label: "Qualifiziert", tone: "bg-cyan-50 text-cyan-800 ring-cyan-200" },
  { id: "kontaktiert", label: "Kontaktiert", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  { id: "interessiert", label: "Interessiert", tone: "bg-violet-50 text-violet-700 ring-violet-200" },
  { id: "kunde", label: "Kunde", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  { id: "ausgeschlossen", label: "Ausgeschlossen", tone: "bg-zinc-100 text-zinc-600 ring-zinc-200" },
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number]["id"];

export const isLeadStatus = (v: unknown): v is LeadStatus => LEAD_STATUSES.some((s) => s.id === v);
export const leadStatusInfo = (id: string) => LEAD_STATUSES.find((s) => s.id === id) ?? LEAD_STATUSES[0];

/** Felder eines Leads, die per CSV importiert oder von der Lead-Suche befüllt werden können. */
export const LEAD_FIELDS = [
  { id: "name", label: "Firma", max: 300, required: true },
  { id: "branche", label: "Branche", max: 200 },
  { id: "website", label: "Website", max: 500 },
  { id: "email", label: "E-Mail", max: 320 },
  { id: "telefon", label: "Telefon", max: 50 },
  { id: "kontaktperson", label: "Kontaktperson", max: 200 },
  { id: "adresse", label: "Adresse", max: 300 },
  { id: "plz", label: "PLZ", max: 20 },
  { id: "ort", label: "Ort", max: 200 },
  { id: "kanton", label: "Kanton", max: 50 },
  { id: "beschreibung", label: "Beschreibung", max: 2000 },
] as const;

export type LeadField = (typeof LEAD_FIELDS)[number]["id"];
export type LeadInput = Partial<Record<LeadField, string>> & { name: string };

export type Company = Record<LeadField, string | null> & {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  status: LeadStatus;
  notes: string | null;
  quelle: string;
  job_id: string | null;
  domain: string | null;
  extra: Record<string, string>;
  website_score: number | null;
  potential: string | null;
  analyzed_at: string | null;
  preview_url: string | null;
  draft_at: string | null;
  outreach_status: string | null;
  is_test: boolean;
};

export const JOB_STATUSES = {
  queued: { label: "Wartet", tone: "bg-zinc-100 text-zinc-700 ring-zinc-200" },
  running: { label: "Läuft", tone: "bg-blue-50 text-blue-700 ring-blue-200" },
  done: { label: "Fertig", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  failed: { label: "Fehler", tone: "bg-red-50 text-red-700 ring-red-200" },
  canceled: { label: "Abgebrochen", tone: "bg-zinc-100 text-zinc-500 ring-zinc-200" },
} as const;

export type JobStatus = keyof typeof JOB_STATUSES;

export const JOB_TYPES: Record<string, string> = {
  lead_search: "Lead-Suche",
  company_lookup: "Firmensuche",
  analyze_website: "Website-Analyse",
  generate_draft: "Entwurf",
  write_outreach: "Mailtexte",
  push_instantly: "Übertragung Instantly",
  instantly_campaign: "Kampagne Instantly",
  instantly_sync: "Abgleich Instantly",
  reply_suggestion: "Antwortvorschlag",
  worker_restart: "Worker-Neustart",
  usage_refresh: "Abo-Auslastung",
  auto_reply: "Antwort-Agent",
};

export const POTENTIAL: Record<string, { label: string; tone: string }> = {
  hoch: { label: "Hoch", tone: "bg-rose-50 text-rose-700 ring-rose-200" },
  mittel: { label: "Mittel", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  tief: { label: "Tief", tone: "bg-zinc-100 text-zinc-600 ring-zinc-200" },
};

export const OUTREACH_STATUS: Record<string, { label: string; tone: string }> = {
  vorbereitet: { label: "Vorbereitet", tone: "bg-zinc-100 text-zinc-700 ring-zinc-200" },
  uebertragen: { label: "In Instantly", tone: "bg-blue-50 text-blue-700 ring-blue-200" },
  gesendet: { label: "Gesendet", tone: "bg-cyan-50 text-cyan-800 ring-cyan-200" },
  geantwortet: { label: "Geantwortet", tone: "bg-violet-50 text-violet-700 ring-violet-200" },
  interessiert: { label: "Interessiert", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  beauftragt: { label: "Beauftragt", tone: "bg-emerald-100 text-emerald-800 ring-emerald-300" },
  abgemeldet: { label: "Abgemeldet", tone: "bg-zinc-100 text-zinc-500 ring-zinc-200" },
  bounce: { label: "Unzustellbar", tone: "bg-red-50 text-red-700 ring-red-200" },
  fehler: { label: "Fehler", tone: "bg-red-50 text-red-700 ring-red-200" },
};

export const REPLY_CATEGORIES: Record<string, { label: string; tone: string }> = {
  interessiert: { label: "Interessiert", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  spaeter: { label: "Später", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  kein_interesse: { label: "Kein Interesse", tone: "bg-zinc-100 text-zinc-600 ring-zinc-200" },
  abmeldung: { label: "Abmeldung", tone: "bg-red-50 text-red-700 ring-red-200" },
  abwesenheit: { label: "Abwesenheit", tone: "bg-sky-50 text-sky-700 ring-sky-200" },
  sonstiges: { label: "Sonstiges", tone: "bg-zinc-100 text-zinc-700 ring-zinc-200" },
};

export const DRAFT_STATUS: Record<string, { label: string; tone: string }> = {
  bereit: { label: "Bereit", tone: "bg-blue-50 text-blue-700 ring-blue-200" },
  qa_fehler: { label: "QA-Hinweise", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  freigegeben: { label: "Freigegeben", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  verworfen: { label: "Verworfen", tone: "bg-zinc-100 text-zinc-500 ring-zinc-200" },
};

export type Campaign = {
  id: string;
  created_at: string;
  instantly_id: string | null;
  name: string;
  status: string;
  subject: string | null;
  body: string | null;
  followup_body: string | null;
  is_test: boolean;
  stats: Record<string, number | string>;
};

export type Job = {
  id: string;
  created_at: string;
  company_id: string | null;
  companies?: { name: string } | null;
  type: string;
  payload: Record<string, unknown>;
  status: JobStatus;
  progress: string | null;
  log: { at: string; text: string }[];
  result: Record<string, unknown> | null;
  error: string | null;
  cancel_requested: boolean;
  started_at: string | null;
  finished_at: string | null;
};

/** Treffer der gezielten Firmensuche (Ergebnis eines company_lookup-Auftrags). */
export type LookupCandidate = LeadInput & { sicherheit?: "hoch" | "mittel" | "tief"; existing_id?: string | null };

/** Domain einer Website wie in der Datenbank (normalize_domain): ohne Schema und www, klein. */
export function domainOf(website: string | null | undefined) {
  if (!website) return "";
  try {
    return new URL(/^[a-z]+:\/\//i.test(website) ? website : `https://${website}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

/** Worker gilt als online, wenn er sich in den letzten 90 Sekunden gemeldet hat. */
export const WORKER_ONLINE_MS = 90_000;

/** Bereinigt einen Lead: Text kürzen, leere Felder weglassen, Website mit https:// ergänzen. */
export function cleanLeadInput(raw: Record<string, unknown>): LeadInput | null {
  const out: Record<string, string> = {};
  for (const f of LEAD_FIELDS) {
    const v = raw[f.id];
    if (typeof v !== "string") continue;
    const t = v.replace(/\s+/g, " ").trim().slice(0, f.max);
    if (t) out[f.id] = t;
  }
  if (!out.name) return null;
  if (out.website && !/^[a-z]+:\/\//i.test(out.website)) out.website = `https://${out.website}`;
  if (out.email) out.email = out.email.toLowerCase();
  return out as LeadInput;
}

export function websiteHref(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export const campaignTone = (status: string) =>
  status === "aktiv"
    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
    : status === "pausiert" || status === "entwurf"
      ? "bg-zinc-100 text-zinc-700 ring-zinc-200"
      : status === "abgeschlossen"
        ? "bg-blue-50 text-blue-700 ring-blue-200"
        : "bg-amber-50 text-amber-800 ring-amber-200";

/** Kantone für die Lead-Suche (Kürzel → Name). "CH" = ganze Schweiz. */
export const KANTONE = [
  ["CH", "Ganze Schweiz"],
  ["AG", "Aargau"], ["AI", "Appenzell Innerrhoden"], ["AR", "Appenzell Ausserrhoden"], ["BE", "Bern"],
  ["BL", "Basel-Landschaft"], ["BS", "Basel-Stadt"], ["FR", "Freiburg"], ["GE", "Genf"], ["GL", "Glarus"],
  ["GR", "Graubünden"], ["JU", "Jura"], ["LU", "Luzern"], ["NE", "Neuenburg"], ["NW", "Nidwalden"],
  ["OW", "Obwalden"], ["SG", "St. Gallen"], ["SH", "Schaffhausen"], ["SO", "Solothurn"], ["SZ", "Schwyz"],
  ["TG", "Thurgau"], ["TI", "Tessin"], ["UR", "Uri"], ["VD", "Waadt"], ["VS", "Wallis"], ["ZG", "Zug"], ["ZH", "Zürich"],
] as const;
export type KantonCode = (typeof KANTONE)[number][0];
export const kantonName = (code: string) => KANTONE.find(([c]) => c === code)?.[1] ?? null;

/** Vorschläge für das Feld Branche (frei ergänzbar). */
export const BRANCHEN = [
  "Coiffeur", "Barbershop", "Kosmetikstudio", "Nagelstudio", "Massage", "Physiotherapie", "Osteopathie", "Zahnarzt",
  "Arztpraxis", "Tierarzt", "Psychotherapie", "Ernährungsberatung", "Fitnessstudio", "Yoga-Studio", "Personal Trainer",
  "Restaurant", "Café", "Bäckerei", "Metzgerei", "Catering", "Bar", "Hotel", "Ferienwohnung",
  "Schreinerei", "Zimmerei", "Malergeschäft", "Gipser", "Plattenleger", "Bodenleger", "Elektroinstallateur",
  "Sanitär", "Heizung", "Dachdecker", "Spenglerei", "Gartenbau", "Baugeschäft", "Metallbau", "Fensterbau",
  "Küchenbau", "Umzugsfirma", "Reinigungsfirma", "Hauswartung", "Schlüsseldienst",
  "Autogarage", "Carrosserie", "Fahrschule", "Velogeschäft", "Taxi",
  "Treuhand", "Steuerberatung", "Anwaltskanzlei", "Notariat", "Immobilien", "Versicherungsberatung", "Architekt",
  "Ingenieurbüro", "Fotograf", "Grafikdesign", "Eventagentur", "Musikschule", "Nachhilfe", "Kita",
  "Blumengeschäft", "Optiker", "Hörgeräte", "Boutique", "Schuhmacher", "Schneiderei", "Goldschmied",
  "Hundesalon", "Tierpension", "Apotheke", "Drogerie", "Weingut", "Hofladen",
] as const;
