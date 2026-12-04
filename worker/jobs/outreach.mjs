import { activity, config, db } from "../lib/env.mjs";
import { runClaude } from "../lib/claude.mjs";
import { pushOutreach } from "./instantly.mjs";

const SCHEMA = {
  type: "object",
  properties: {
    texts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", description: "die übergebene Lead-ID" },
          anrede: { type: "string", description: "z.B. 'Guten Tag Frau Muster' oder 'Guten Tag' wenn keine Person bekannt" },
          personalisierung: { type: "string", description: "2-3 Sätze, konkret zu dieser Firma" },
        },
        required: ["id", "anrede", "personalisierung"],
      },
    },
  },
  required: ["texts"],
};

/**
 * Auftrag: persönliche Einleitungen für Leads schreiben, Outreach anlegen und (optional) nach Instantly übertragen.
 * payload: { campaign_id, company_ids: [], test_email?, push?: true }
 */
export async function writeOutreach(job, progress, signal) {
  const { campaign_id, company_ids = [], test_email = null, push = true } = job.payload ?? {};
  const { data: camp } = await db.from("campaigns").select("*").eq("id", campaign_id).maybeSingle();
  if (!camp) throw new Error("Kampagne nicht gefunden.");
  const ids = company_ids.slice(0, 50);
  const { data: companies } = await db.from("companies").select("*").in("id", ids);
  const usable = (companies ?? []).filter((c) => test_email || c.email);
  const skipped = (companies ?? []).length - usable.length;
  if (!usable.length) throw new Error("Keiner der Leads hat eine E-Mail-Adresse.");

  const { data: analyses } = await db
    .from("website_analyses")
    .select("company_id, status, score, findings, created_at")
    .in("company_id", usable.map((c) => c.id))
    .order("created_at", { ascending: false });
  const latest = new Map();
  for (const a of analyses ?? []) if (!latest.has(a.company_id)) latest.set(a.company_id, a);

  const leads = usable.map((c) => {
    const a = latest.get(c.id);
    return {
      id: c.id,
      firma: c.name,
      branche: c.branche,
      ort: c.ort,
      kontaktperson: c.kontaktperson,
      website: c.website ?? "keine",
      website_befunde: a ? (a.status === "keine_website" ? ["keine eigene Website"] : (a.findings ?? []).slice(0, 4).map((f) => f.text)) : [],
      hat_entwurf: Boolean(c.preview_url),
    };
  });

  progress.step(`Schreibe ${leads.length} persönliche Einleitungen`);
  const { output, usage } = await runClaude({
    prompt: [
      `Du schreibst für webgmacht.ch (Websites zum Fixpreis für Schweizer KMU) kurze, persönliche Einleitungen für Kaltakquise-Mails.`,
      `Die Mail selbst lautet (Variablen in {{}}):\nBetreff: ${camp.subject}\n---\n${camp.body}\n---`,
      `Schreibe pro Lead "anrede" und "personalisierung" (wird als {{personalisierung}} eingesetzt).`,
      `Regeln: Schweizer Hochdeutsch (ss statt ß), Sie-Form, freundlich, konkret, ohne Übertreibung. 2-3 Sätze.`,
      `Beziehe dich auf einen echten Befund der Website (z.B. nicht mobilfreundlich, veraltet, langsam) oder darauf, dass keine Website existiert.`,
      `Wenn hat_entwurf=true: erwähne, dass wir bereits einen unverbindlichen Entwurf erstellt haben (der Link folgt in der Mail).`,
      `Nichts erfinden. Keine Kritik von oben herab, sondern als Chance formulieren.`,
      `Leads:\n${JSON.stringify(leads, null, 1)}`,
    ].join("\n"),
    schema: SCHEMA,
    model: config.draftModel,
    maxTurns: 4,
    signal,
  });

  const texts = new Map((output.texts ?? []).map((t) => [t.id, t]));
  const rows = usable.map((c) => ({
    company_id: c.id,
    campaign_id: camp.id,
    email: (test_email || c.email).toLowerCase(),
    is_test: Boolean(test_email),
    anrede: (texts.get(c.id)?.anrede ?? "Guten Tag").slice(0, 200),
    personalization: (texts.get(c.id)?.personalisierung ?? "").slice(0, 3000),
    status: "vorbereitet",
    error: null,
  }));
  // Bei Testläufen mit einer Adresse: pro Kampagne nur ein Eintrag je E-Mail möglich → nur den ersten Lead nehmen
  const unique = test_email ? rows.slice(0, 1) : rows;
  const { data: saved, error } = await db.from("outreach").upsert(unique, { onConflict: "campaign_id,email" }).select("id, company_id");
  if (error) throw new Error(`Outreach speichern fehlgeschlagen: ${error.message}`);
  for (const s of saved ?? []) await activity(s.company_id, "outreach", { status: "vorbereitet", kampagne: camp.name, test: Boolean(test_email) }, { jobId: job.id });
  progress.step(`${saved?.length ?? 0} Mails vorbereitet${skipped ? `, ${skipped} Leads ohne E-Mail übersprungen` : ""}`);

  let pushedResult = null;
  if (push) {
    if (!camp.instantly_id) progress.step("Kampagne ist noch nicht in Instantly angelegt: Übertragung folgt nach dem Anlegen");
    else pushedResult = await pushOutreach(camp.id, progress, { onlyIds: (saved ?? []).map((s) => s.id) });
  }
  return { prepared: saved?.length ?? 0, skipped, pushed: pushedResult?.pushed ?? 0, failed: pushedResult?.failed ?? 0, test: Boolean(test_email), usage };
}

const REPLY_SCHEMA = {
  type: "object",
  properties: { antwort: { type: "string", description: "Antwortmail, nur Text" } },
  required: ["antwort"],
};

/** Auftrag: Antwortvorschlag für eine eingegangene Antwort. payload: { reply_id } */
export async function replySuggestion(job, progress, signal) {
  const { data: r } = await db.from("replies").select("*, companies(name, ort, branche, preview_url, kontaktperson)").eq("id", job.payload?.reply_id).maybeSingle();
  if (!r) throw new Error("Antwort nicht gefunden.");
  progress.step(`Antwortvorschlag für ${r.companies?.name ?? r.from_email}`);
  const { output, usage } = await runClaude({
    prompt: [
      `Du antwortest für webgmacht.ch (Websites zum Fixpreis für Schweizer KMU: Starter CHF 990, Professional CHF 1'490, Premium CHF 1'990; Lieferung Starter/Professional in 48 Stunden, Premium in 1 Woche).`,
      `Ein Lead hat auf unsere Mail geantwortet. Schreibe einen Antwortvorschlag: Schweizer Hochdeutsch, Sie-Form, kurz, freundlich, mit klarem nächstem Schritt (z.B. kurzes Telefonat vorschlagen).`,
      `Bei Abmeldung oder klarem Nein: kurz bedanken und bestätigen, dass wir nicht mehr schreiben.`,
      `Firma: ${r.companies?.name ?? "unbekannt"}${r.companies?.preview_url ? `\nUnser Entwurf: ${r.companies.preview_url}` : ""}`,
      `Kategorie: ${r.category}`,
      `Betreff: ${r.subject}\nNachricht:\n${String(r.body_text ?? "").slice(0, 6000)}`,
      `Unterschreibe mit "Freundliche Grüsse\nIhr Team von webgmacht.ch".`,
    ].join("\n"),
    schema: REPLY_SCHEMA,
    model: config.draftModel,
    maxTurns: 3,
    signal,
  });
  await db.from("replies").update({ suggestion: String(output.antwort).slice(0, 10000) }).eq("id", r.id);
  progress.step("Antwortvorschlag gespeichert");
  return { ok: true, usage };
}
