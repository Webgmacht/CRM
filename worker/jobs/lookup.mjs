import { cleanLeadInput } from "../../lib/leads.ts";
import { config, db } from "../lib/env.mjs";
import { runClaude } from "../lib/claude.mjs";

/**
 * Gezielte Firmensuche: findet eine bestimmte Firma (Name oder Website) im Web und liefert bis zu 5 Treffer.
 * Es wird nichts angelegt: Im CRM wählt man pro Treffer «Testlauf» oder «Normaler Prozess».
 * payload: { query, ort? }
 */

const SCHEMA = {
  type: "object",
  properties: {
    candidates: {
      type: "array",
      maxItems: 5,
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Offizieller Firmenname inkl. Rechtsform" },
          branche: { type: "string" },
          adresse: { type: "string" },
          plz: { type: "string" },
          ort: { type: "string" },
          kanton: { type: "string", description: "Kürzel, z.B. ZH" },
          website: { type: "string", description: "Eigene Website der Firma, leer wenn keine" },
          email: { type: "string" },
          telefon: { type: "string" },
          kontaktperson: { type: "string" },
          beschreibung: { type: "string", description: "1-2 Sätze: was die Firma anbietet" },
          sicherheit: { type: "string", enum: ["hoch", "mittel", "tief"], description: "Wie sicher dies die gesuchte Firma ist" },
        },
        required: ["name", "sicherheit"],
      },
    },
    hinweis: { type: "string", description: "Kurzer Hinweis, falls nichts oder nur Unsicheres gefunden wurde" },
  },
  required: ["candidates"],
};

const domainOf = (w) => {
  if (!w) return "";
  try {
    return new URL(/^[a-z]+:\/\//i.test(w) ? w : `https://${w}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

export async function companyLookup(job, progress, signal) {
  const query = String(job.payload?.query ?? "").trim();
  const ort = String(job.payload?.ort ?? "").trim();
  if (!query) throw new Error("Keine Firma angegeben.");
  progress.step(`Suche «${query}»${ort ? ` in ${ort}` : ""}`);

  const prompt = [
    `Finde diese Firma (Schweiz): «${query}»${ort ? `, Ort/Region: ${ort}` : ""}.`,
    `Ist eine Website oder Domain angegeben, öffne sie zuerst mit WebFetch (Startseite, Kontakt/Impressum).`,
    `Sonst suche mit WebSearch (Firmenname, ggf. Ort; auch local.ch, search.ch, Handelsregister/zefix.ch).`,
    `Liefere die gesuchte Firma mit vollständigen Kontaktdaten aus Impressum/Kontaktseite (Adresse, PLZ, Ort, Kanton, E-Mail, Telefon, Inhaber/Geschäftsführung).`,
    `Gibt es mehrere passende Firmen (gleicher Name an verschiedenen Orten), liefere bis zu 5 Treffer, den wahrscheinlichsten zuerst.`,
    `Erfinde nichts: unbekannte Felder leer lassen. Höchstens 8 Suchen und 8 Seitenaufrufe.`,
  ].join("\n");

  const { output, usage } = await runClaude({
    prompt,
    schema: SCHEMA,
    allowedTools: ["WebSearch", "WebFetch"],
    model: config.draftModel,
    maxTurns: 40,
    signal,
    onTool: (name, input) => {
      if (name === "WebSearch") progress.step(`Websuche: ${input.query ?? ""}`);
      else if (name === "WebFetch") progress.step(`Öffne ${domainOf(input.url) || input.url}`);
    },
  });

  const candidates = [];
  for (const raw of output.candidates ?? []) {
    const lead = cleanLeadInput(raw);
    if (!lead) continue;
    if (lead.kanton) lead.kanton = lead.kanton.toUpperCase().slice(0, 2);
    // Bereits im CRM? (gleiche Domain, sonst gleicher Name am gleichen Ort)
    const domain = domainOf(lead.website);
    let existing = null;
    if (domain) ({ data: existing } = await db.from("companies").select("id").eq("domain", domain).maybeSingle());
    const esc = (s) => String(s ?? "").replace(/[\\%_]/g, "\\$&");
    if (!existing) ({ data: existing } = await db.from("companies").select("id").ilike("name", esc(lead.name)).ilike("ort", esc(lead.ort)).limit(1).maybeSingle());
    candidates.push({ ...lead, sicherheit: raw.sicherheit ?? "mittel", existing_id: existing?.id ?? null });
  }
  progress.step(`${candidates.length} Treffer`);
  return { candidates, hinweis: output.hinweis || undefined, usage };
}
