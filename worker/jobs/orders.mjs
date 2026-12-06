import { activity, db, log } from "../lib/env.mjs";
import { PAKETE } from "../lib/pakete.mjs";
import { instantlyApi, sendReply } from "./instantly.mjs";

/**
 * Aufträge und Anfragen aus den Entwürfen nachbearbeiten (läuft mit dem Instantly-Abgleich):
 *  1. Nachfass-Mail stoppen: der Lead wird aus der Instantly-Kampagne entfernt, sobald die Firma
 *     im Entwurf beauftragt oder eine Frage gestellt hat.
 *  2. Kunde informieren: Auftragsbestätigung, «bereit zur Freigabe» und «online» gehen als Antwort im
 *     bestehenden Mail-Verlauf raus (gleicher Absender wie die Kampagnen-Mail), mit Link zur Statusseite.
 *     Gibt es keinen Verlauf (z.B. Bestellung ohne Kampagne), steht im CRM ein Hinweis, die Mail selbst zu senden.
 */

export const statusUrl = (token) => `https://webgmacht.ch/auftrag/${token}`;
const chf = (n) => `CHF ${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "'")}`;

const MAILS = {
  beauftragt: (o) => ({
    text: [
      `Guten Tag ${o.name}`,
      "",
      `vielen Dank für Ihren Auftrag. Wir haben ihn erhalten:`,
      "",
      `Paket ${PAKETE.find((p) => p.id === o.package)?.name ?? o.package}, einmaliger Fixpreis ${chf(o.price_chf)}`,
      "Laufende Kosten: keine. Hosting übernehmen wir ohne Abo, Ihre Domain bleibt bei Ihrem bisherigen Anbieter.",
      "",
      "Die Rechnung senden wir Ihnen separat per E-Mail. Den aktuellen Stand Ihres Auftrags sehen Sie jederzeit hier:",
      statusUrl(o.token),
      "",
      "Wenn Sie eigene Texte, Fotos oder Ihr Logo verwenden möchten, antworten Sie einfach auf diese E-Mail und hängen Sie sie an. Sobald die Website fertig ist, geben Sie sie auf der Seite oben online frei.",
      "",
      "Freundliche Grüsse",
      "Ihr Team von webgmacht.ch",
    ].join("\n"),
  }),
  zur_freigabe: (o) => ({
    text: [
      `Guten Tag ${o.name}`,
      "",
      `Ihre neue Website für ${o.company} ist fertig und wartet auf Ihre Freigabe:`,
      statusUrl(o.token),
      "",
      "Dort sehen Sie die fertige Website und können sie mit einem Klick freigeben oder uns Ihre Änderungswünsche schicken.",
      "",
      "Freundliche Grüsse",
      "Ihr Team von webgmacht.ch",
    ].join("\n"),
  }),
  live: (o) => ({
    text: [
      `Guten Tag ${o.name}`,
      "",
      `Ihre neue Website ist online${o.live_url ? `: ${o.live_url}` : "."}`,
      "",
      "Vielen Dank für Ihr Vertrauen. Wenn Sie später etwas ändern möchten, antworten Sie einfach auf diese E-Mail.",
      "",
      "Freundliche Grüsse",
      "Ihr Team von webgmacht.ch",
    ].join("\n"),
  }),
};

async function companyBySlug(slug) {
  if (!slug) return null;
  const { data } = await db.from("website_drafts").select("company_id").eq("slug", slug).limit(1).maybeSingle();
  return data?.company_id ?? null;
}

async function outreachOf(companyId) {
  if (!companyId) return [];
  const { data } = await db.from("outreach").select("id, email, instantly_lead_id, status, is_test").eq("company_id", companyId).order("created_at", { ascending: false });
  return data ?? [];
}

/** Letzte Kampagnen-Mail an diese Adresse (für die Antwort im gleichen Verlauf). */
async function lastSent(emails) {
  for (const email of emails) {
    const r = await instantlyApi("GET", `/emails?email_type=sent&limit=1&lead=${encodeURIComponent(email)}`).catch(() => null);
    if (r?.items?.[0]) return r.items[0];
  }
  return null;
}

/** Lead aus der Kampagne nehmen, damit keine Nachfass-Mail mehr kommt. */
async function stopSequence(companyId, why) {
  let stopped = 0;
  for (const o of await outreachOf(companyId)) {
    if (!o.instantly_lead_id || !["uebertragen", "gesendet"].includes(o.status)) continue;
    try {
      await instantlyApi("DELETE", `/leads/${o.instantly_lead_id}`);
    } catch (e) {
      if (!/404/.test(e.message)) throw e;
    }
    await db.from("outreach").update({ status: "interessiert", last_event_at: new Date().toISOString() }).eq("id", o.id);
    stopped++;
  }
  if (stopped) await activity(companyId, "outreach", { status: "gestoppt", grund: why });
  return stopped;
}

export async function syncOrders() {
  let notified = 0;
  let stopped = 0;

  // Anfragen aus dem Entwurf: Nachfass stoppen
  const { data: requests } = await db.from("contact_requests").select("id, preview_slug").eq("source", "entwurf").is("handled_by_worker", null).limit(50);
  for (const r of requests ?? []) {
    const companyId = await companyBySlug(r.preview_slug);
    if (companyId) {
      stopped += await stopSequence(companyId, "Frage im Entwurf");
      await db.from("companies").update({ status: "interessiert" }).eq("id", companyId).in("status", ["neu", "qualifiziert", "kontaktiert"]);
    }
    await db.from("contact_requests").update({ handled_by_worker: new Date().toISOString(), company_id: companyId }).eq("id", r.id);
  }

  // Aufträge: Nachfass stoppen und Kunde informieren
  const { data: orders } = await db.from("orders").select("*").in("status", ["beauftragt", "zur_freigabe", "live"]);
  for (const o of orders ?? []) {
    if (o.notified_status === o.status) continue;
    if (o.status === "zur_freigabe" && !o.review_url) continue;
    try {
      if (o.status === "beauftragt") stopped += await stopSequence(o.company_id, "Auftrag im Entwurf");
      const leads = (await outreachOf(o.company_id)).map((x) => x.email);
      const mail = await lastSent([...new Set([...leads, o.email])]);
      if (!mail) {
        await db.from("orders").update({ notified_status: o.status, notify_error: "Kein Mail-Verlauf in Instantly. Bitte den Link zur Auftragsseite selbst senden." }).eq("id", o.id);
        continue;
      }
      await sendReply({ eaccount: mail.eaccount, replyToId: mail.id, subject: mail.subject, text: MAILS[o.status](o).text });
      await db.from("orders").update({ notified_status: o.status, notify_error: null }).eq("id", o.id);
      await activity(o.company_id, "auftrag", { mail: o.status, an: mail.lead });
      notified++;
    } catch (e) {
      log("Auftrag", o.id, "Benachrichtigung fehlgeschlagen:", e.message);
      await db.from("orders").update({ notify_error: String(e.message).slice(0, 500) }).eq("id", o.id);
    }
  }
  return { notified, stopped };
}
