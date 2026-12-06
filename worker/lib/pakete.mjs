import { db } from "./env.mjs";

/** Pakete von webgmacht.ch (wie webgmacht.ch lib/site.ts und CRM lib/crm.ts PACKAGES). */
export const PAKETE = [
  {
    id: "starter",
    name: "Starter",
    price: "990",
    preis: "CHF 990",
    audience: "Für kleine Unternehmen und Selbstständige",
    pages: 3,
    delivery: "48 Stunden",
    features: ["Bis zu 3 Inhaltsseiten", "Modernes, mobiloptimiertes Design", "Kontaktmöglichkeiten per Telefon und E-Mail", "SEO-Grundoptimierung"],
  },
  {
    id: "professional",
    name: "Professional",
    price: "1’490",
    preis: "CHF 1'490",
    audience: "Für einen professionellen Auftritt",
    pages: 5,
    delivery: "48 Stunden",
    featured: true,
    features: ["Bis zu 5 Inhaltsseiten", "Individuelles Design", "Kontaktformular", "Google Maps Einbindung", "Erweiterte Designanpassungen", "SEO-Grundoptimierung"],
  },
  {
    id: "premium",
    name: "Premium",
    price: "1’990",
    preis: "CHF 1'990",
    audience: "Für höhere Ansprüche",
    pages: 8,
    delivery: "1 Woche",
    features: ["Bis zu 8 Inhaltsseiten", "Individuelle Gestaltungselemente", "Kontaktformular und Google Maps", "Erweiterte Funktionen", "Umfassendere SEO-Grundlage"],
  },
];

/**
 * Paketvorschlag für einen Lead (Mail-Variablen {{paketname}}/{{einmalpreis}} und Offertformular im Entwurf):
 * nach Umfang der bestehenden Website (Menüpunkte laut letzter Analyse).
 * Keine Website oder bis 3 Seiten: Starter, bis 5: Professional, sonst Premium.
 */
export async function paketFor(companyId) {
  const { data } = await db
    .from("website_analyses")
    .select("status, content")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data || data.status !== "ok") return PAKETE[0];
  const pfade = (data.content?.nav ?? []).map((l) => {
    try {
      return new URL(l.href).pathname.replace(/\/$/, "");
    } catch {
      return null;
    }
  });
  const seiten = new Set(pfade.filter(Boolean)).size; // Startseite zählt nicht
  return seiten > 5 ? PAKETE[2] : seiten > 3 ? PAKETE[1] : PAKETE[0];
}
