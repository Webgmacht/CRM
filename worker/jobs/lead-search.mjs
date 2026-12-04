import { cleanLeadInput } from "../../lib/leads.ts";
import { config, db } from "../lib/env.mjs";
import { runClaude } from "../lib/claude.mjs";

const LEAD_SCHEMA = {
  type: "object",
  properties: {
    companies: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          branche: { type: "string" },
          adresse: { type: "string" },
          plz: { type: "string" },
          ort: { type: "string" },
          kanton: { type: "string" },
          website: { type: "string", description: "Leer, wenn die Firma keine eigene Website hat" },
          email: { type: "string" },
          telefon: { type: "string" },
          kontaktperson: { type: "string" },
          beschreibung: { type: "string", description: "1-2 Sätze: Angebot und Eindruck der Website" },
        },
        required: ["name", "ort"],
      },
    },
    hinweis: { type: "string", description: "Kurzer Hinweis, falls weniger gefunden wurden als verlangt" },
  },
  required: ["companies"],
};

export async function leadSearch(job, progress, signal) {
  const { branche, region, anzahl = 20, hinweise = "", nurOhneWebsite = false } = job.payload ?? {};
  if (!branche || !region) throw new Error("Branche oder Region fehlt im Auftrag.");
  const suche = `${branche} in ${region}`;
  const quelle = `suche ${job.id.slice(0, 8)}: ${suche}`.slice(0, 200);

  // Bereits vorhandene Firmen der Branche mitgeben, damit Claude keine Duplikate sucht.
  const { data: existing } = await db
    .from("companies")
    .select("name, ort, domain")
    .ilike("branche", `%${String(branche).slice(0, 60)}%`)
    .limit(300);
  const known = (existing ?? []).map((c) => `${c.name}${c.ort ? ` (${c.ort})` : ""}${c.domain ? ` ${c.domain}` : ""}`);

  progress.step(`Suche gestartet: ${anzahl} × ${suche}`);

  const prompt = [
    `Du recherchierst Leads für webgmacht.ch, eine Schweizer Agentur, die KMU Websites zum Fixpreis baut.`,
    `Finde ${anzahl} echte, aktuell tätige Unternehmen der Branche "${branche}" in der Region "${region}" (Schweiz).`,
    nurOhneWebsite
      ? `Bevorzuge Unternehmen ohne eigene Website oder mit sichtbar veralteter, nicht mobilfreundlicher Website. Halte den Eindruck der Website in "beschreibung" fest.`
      : ``,
    hinweise ? `Zusätzliche Vorgaben: ${hinweise}` : ``,
    `Vorgehen: Nutze WebSearch (z.B. Branchenverzeichnisse, Kartendienste, Suchresultate) und WebFetch auf die Websites der Firmen, um Kontaktdaten zu prüfen.`,
    `Regeln:`,
    `- Nur Angaben, die du tatsächlich gefunden hast. Nichts erfinden; unbekannte Felder leer lassen.`,
    `- website = die eigene Website der Firma (keine Verzeichnis- oder Social-Media-Seite). Ohne eigene Website: leer.`,
    `- email und telefon von der Website oder dem Eintrag der Firma. Keine geratenen Adressen.`,
    `- kanton als Kürzel (z.B. ZH, BE). branche kurz, z.B. "${branche}".`,
    `- Keine Ketten oder Filialen grosser Konzerne, keine doppelten Einträge.`,
    known.length ? `- Diese Firmen sind bereits erfasst, liefere sie NICHT nochmals:\n${known.join("\n")}` : ``,
    `Gib am Ende alle gefundenen Unternehmen strukturiert zurück.`,
  ]
    .filter(Boolean)
    .join("\n");

  let searches = 0;
  let fetches = 0;
  const { output, usage } = await runClaude({
    prompt,
    schema: LEAD_SCHEMA,
    allowedTools: ["WebSearch", "WebFetch"],
    model: config.searchModel || undefined,
    signal,
    onTool(name, input) {
      if (name === "WebSearch") progress.step(`Sucht (${++searches}): ${input.query ?? ""}`);
      else if (name === "WebFetch") progress.step(`Prüft Website (${++fetches}): ${String(input.url ?? "").replace(/^https?:\/\//, "")}`);
      else if (name === "StructuredOutput") progress.step("Ergebnisse werden gespeichert");
    },
  });

  const raw = Array.isArray(output?.companies) ? output.companies : [];
  const leads = raw.map((c) => cleanLeadInput(c ?? {})).filter(Boolean).map((l) => ({ ...l, quelle, job_id: job.id }));

  let inserted = [];
  if (leads.length) {
    const { data, error } = await db
      .from("companies")
      .upsert(leads, { onConflict: "dedupe_key", ignoreDuplicates: true })
      .select("id");
    if (error) throw new Error(`Speichern fehlgeschlagen: ${error.message}`);
    inserted = data ?? [];
    if (inserted.length) {
      await db
        .from("activity_log")
        .insert(inserted.map((d) => ({ company_id: d.id, job_id: job.id, actor: "lead-agent", action: "found", details: { suche } })));
    }
  }

  const hinweis = String(output?.hinweis ?? "").slice(0, 500);
  progress.step(`Fertig: ${leads.length} gefunden, ${inserted.length} neu`);
  return { found: leads.length, inserted: inserted.length, skipped: leads.length - inserted.length, hinweis: hinweis || undefined, searches, fetches, usage };
}
