import { activity, config, db, log } from "../lib/env.mjs";

const BASE = "https://api.instantly.ai/api/v2";

async function api(method, pathname, body) {
  if (!config.instantlyKey) throw new Error("Instantly-Key fehlt (~/.config/webgmacht/instantly.key).");
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(BASE + pathname, {
      method,
      headers: { Authorization: `Bearer ${config.instantlyKey}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) throw new Error(`Instantly ${method} ${pathname}: ${res.status} ${String(data.message ?? data.error ?? text).slice(0, 300)}`);
    return data;
  }
  throw new Error("Instantly: zu viele Anfragen, bitte später erneut versuchen.");
}

const STATUS = { 0: "entwurf", 1: "aktiv", 2: "pausiert", 3: "abgeschlossen", 4: "läuft an", [-1]: "konto_fehler", [-2]: "bounce_schutz", [-99]: "gesperrt" };

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Mailtext → HTML für Instantly: jede Zeile als eigenes <div>, Leerzeilen als <div><br /></div>.
 * Loser Text zwischen <br/> wird von Instantly entfernt (die Mail kam dann leer an).
 */
export const toHtml = (text) =>
  String(text ?? "")
    .split(/\r?\n/)
    .map((line) => (line.trim() ? `<div>${escapeHtml(line)}</div>` : "<div><br /></div>"))
    .join("");

/** Antwort im bestehenden Mail-Verlauf senden (über das Instantly-Konto, das die Mail empfangen hat). */
export async function sendReply({ eaccount, replyToId, subject, text }) {
  if (!eaccount || !replyToId) throw new Error("Absenderkonto oder Mail-ID fehlt.");
  const subj = /^(re|aw|antw):/i.test(subject ?? "") ? subject : `Re: ${subject ?? ""}`.trim();
  return api("POST", "/emails/reply", { eaccount, reply_to_uuid: replyToId, subject: subj, body: { text, html: toHtml(text) } });
}

/** Ist der Antwort-Agent eingeschaltet? */
export async function autoReplyEnabled() {
  const { data } = await db.from("crm_settings").select("value").eq("key", "auto_reply").maybeSingle();
  return data?.value?.enabled === true;
}

// Auf diese Kategorien antwortet der Agent nie (Abwesenheitsnotizen, Abmeldungen, klare Absagen)
const NO_AUTO = { abwesenheit: "Abwesenheitsnotiz", abmeldung: "Abmeldung: keine weitere Mail", kein_interesse: "Klare Absage: keine weitere Mail" };

/** Auftrag: Kampagne in Instantly anlegen, starten oder pausieren. */
export async function instantlyCampaign(job, progress) {
  const { campaign_id, action = "create" } = job.payload ?? {};
  const { data: camp } = await db.from("campaigns").select("*").eq("id", campaign_id).maybeSingle();
  if (!camp) throw new Error("Kampagne nicht gefunden.");

  if (action === "activate" || action === "pause") {
    if (!camp.instantly_id) throw new Error("Kampagne ist noch nicht in Instantly angelegt.");
    await api("POST", `/campaigns/${camp.instantly_id}/${action}`);
    await db.from("campaigns").update({ status: action === "activate" ? "aktiv" : "pausiert" }).eq("id", camp.id);
    progress.step(action === "activate" ? "Kampagne gestartet" : "Kampagne pausiert");
    return { status: action };
  }

  if (camp.instantly_id) return { instantly_id: camp.instantly_id, info: "bereits angelegt" };
  const { senders } = await createInInstantly(camp);
  progress.step(`In Instantly angelegt (${senders.length} Absender), pausiert`);
  // Bereits vorbereitete Mails dieser Kampagne gleich übertragen
  const pushed = await pushOutreach(camp.id, progress);
  const started = camp.is_test && pushed.pushed ? await startTestCampaign(camp.id, progress) : {};
  const { data: fresh } = await db.from("campaigns").select("instantly_id").eq("id", camp.id).single();
  return { instantly_id: fresh.instantly_id, senders: senders.length, pushed: pushed.pushed, ...started };
}

/** Legt eine CRM-Kampagne in Instantly an (pausiert) und speichert die Instantly-ID. */
async function createInInstantly(camp) {
  const accounts = await api("GET", "/accounts?limit=100");
  const senders = (accounts.items ?? []).filter((a) => a.status === 1).map((a) => a.email);
  if (!senders.length) throw new Error("Keine aktiven Absender-Konten in Instantly.");

  const allDays = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true };
  const workDays = { 0: false, 1: true, 2: true, 3: true, 4: true, 5: true, 6: false };
  const steps = [{ type: "email", delay: 3, delay_unit: "days", variants: [{ subject: camp.subject, body: toHtml(camp.body) }] }];
  if (camp.followup_body) steps.push({ type: "email", delay: 4, delay_unit: "days", variants: [{ subject: `Re: ${camp.subject}`, body: toHtml(camp.followup_body) }] });

  const created = await api("POST", "/campaigns", {
    name: camp.name,
    campaign_schedule: {
      schedules: [
        {
          name: camp.is_test ? "Test (immer)" : "Bürozeiten",
          timing: camp.is_test ? { from: "00:00", to: "23:30" } : { from: "08:00", to: "17:00" },
          days: camp.is_test ? allDays : workDays,
          timezone: "Europe/Belgrade", // gleiche Zeitzone wie Zürich (Europe/Zurich bietet Instantly nicht an)
        },
      ],
    },
    sequences: [{ steps }],
    email_list: senders,
    daily_limit: camp.is_test ? 10 : 30,
    email_gap: camp.is_test ? 1 : 10,
    stop_on_reply: true,
    stop_on_auto_reply: false,
    link_tracking: false,
    open_tracking: false,
    insert_unsubscribe_header: true,
    stop_for_company: true,
  });
  // Nur übernehmen, wenn nicht gleichzeitig ein anderer Auftrag die Kampagne angelegt hat; sonst die Doublette löschen
  const { data: won } = await db.from("campaigns").update({ instantly_id: created.id, status: "pausiert" }).eq("id", camp.id).is("instantly_id", null).select("id");
  if (!won?.length) {
    await api("DELETE", `/campaigns/${created.id}`).catch(() => {});
    const { data } = await db.from("campaigns").select("instantly_id").eq("id", camp.id).single();
    return { instantlyId: data.instantly_id, senders };
  }
  return { instantlyId: created.id, senders };
}

/**
 * Kampagne für einen Testlauf an `email`. Instantly merkt sich pro Kampagne, wer welchen Schritt schon bekommen hat
 * (auch nach Entfernen und erneutem Hinzufügen), und eine echte Kampagne darf für einen Test nicht gestartet werden.
 * Darum: dieselbe Kampagne nur, wenn sie eine Testkampagne ohne echte Firmen ist und an diese Adresse noch nichts ging;
 * sonst eine frische Testkopie («Name · Test 05.12. 21:30»), die sofort gestartet werden kann.
 */
export async function testCampaignFor(camp, email, progress) {
  if (camp.is_test) {
    const [{ count: real }, { count: sent }] = await Promise.all([
      db.from("outreach").select("id", { count: "exact", head: true }).eq("campaign_id", camp.id).eq("is_test", false),
      db.from("outreach").select("id", { count: "exact", head: true }).eq("campaign_id", camp.id).eq("email", email).not("pushed_at", "is", null),
    ]);
    if (!real && !sent) {
      if (!camp.instantly_id) await createInInstantly(camp);
      const { data } = await db.from("campaigns").select("*").eq("id", camp.id).single();
      return data;
    }
  }
  const stamp = new Date().toLocaleString("de-CH", { timeZone: "Europe/Zurich", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "");
  const base = camp.name.replace(/ · Test \d\d\.\d\d\. \d\d:\d\d$/, "");
  const { data: copy, error } = await db
    .from("campaigns")
    .insert({ name: `${base} · Test ${stamp}`.slice(0, 200), subject: camp.subject, body: camp.body, followup_body: camp.followup_body, is_test: true, status: "wird angelegt" })
    .select("*")
    .single();
  if (error) throw new Error(`Testkampagne anlegen fehlgeschlagen: ${error.message}`);
  await createInInstantly(copy);
  progress?.step(`Eigene Testkampagne angelegt: ${copy.name}`);
  const { data } = await db.from("campaigns").select("*").eq("id", copy.id).single();
  return data;
}

// Pakete von webgmacht.ch (wie lib/crm.ts PACKAGES)
const PAKETE = { starter: ["Starter", "CHF 990"], professional: ["Professional", "CHF 1'490"], premium: ["Premium", "CHF 1'990"] };

/**
 * Paketvorschlag für {{paketname}} und {{einmalpreis}}: nach Umfang der bestehenden Website
 * (Menüpunkte laut letzter Analyse). Keine Website oder bis 3 Seiten: Starter, bis 5: Professional, sonst Premium.
 */
async function paketFor(companyId) {
  const { data } = await db
    .from("website_analyses")
    .select("status, content")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data || data.status !== "ok") return PAKETE.starter;
  const seiten = new Set((data.content?.nav ?? []).map((l) => { try { return new URL(l.href).pathname.replace(/\/$/, ""); } catch { return null; } }).filter(Boolean)).size;
  return seiten > 5 ? PAKETE.premium : seiten > 3 ? PAKETE.professional : PAKETE.starter;
}

/** Überträgt vorbereitete Outreach-Einträge einer Kampagne nach Instantly. */
export async function pushOutreach(campaignId, progress, { onlyIds } = {}) {
  const { data: camp } = await db.from("campaigns").select("*").eq("id", campaignId).maybeSingle();
  if (!camp?.instantly_id) throw new Error("Kampagne ist noch nicht in Instantly angelegt.");
  let q = db.from("outreach").select("*, companies(name, website, telefon, ort, kontaktperson, preview_url)").eq("campaign_id", campaignId).eq("status", "vorbereitet");
  if (onlyIds?.length) q = q.in("id", onlyIds);
  const { data: rows } = await q;
  let pushed = 0;
  let failed = 0;
  for (const o of rows ?? []) {
    const c = o.companies ?? {};
    const [first, ...rest] = String(c.kontaktperson ?? "").split(" ");
    try {
      const [paketname, einmalpreis] = await paketFor(o.company_id);
      const res = await api("POST", "/leads", {
        campaign: camp.instantly_id,
        email: o.email,
        company_name: c.name,
        website: c.website ?? undefined,
        phone: c.telefon ?? undefined,
        first_name: first || undefined,
        last_name: rest.join(" ") || undefined,
        personalization: o.personalization ?? undefined,
        skip_if_in_workspace: !o.is_test,
        skip_if_in_campaign: true,
        custom_variables: {
          firma: c.name ?? "",
          ort: c.ort ?? "",
          anrede: o.anrede ?? "Guten Tag",
          personalisierung: o.personalization ?? "",
          preview_url: c.preview_url ?? "",
          paketname,
          einmalpreis,
        },
      });
      await db.from("outreach").update({ status: "uebertragen", instantly_lead_id: res.id ?? null, pushed_at: new Date().toISOString(), error: null }).eq("id", o.id);
      if (!o.is_test) await db.from("companies").update({ outreach_status: "uebertragen" }).eq("id", o.company_id);
      await activity(o.company_id, "outreach", { status: "uebertragen", kampagne: camp.name, test: o.is_test });
      pushed++;
    } catch (err) {
      failed++;
      await db.from("outreach").update({ status: "fehler", error: String(err.message).slice(0, 500) }).eq("id", o.id);
    }
    progress?.step(`Nach Instantly übertragen: ${pushed}${failed ? `, ${failed} Fehler` : ""}`);
  }
  return { pushed, failed };
}

/**
 * Testkampagne nach dem Übertragen starten, damit die Test-Mail sofort rausgeht.
 * Nur wenn die Kampagne als Test markiert ist und ausschliesslich Test-Einträge enthält (nie echte Firmen).
 * Liefert einen Hinweis, wenn die Kampagne nicht gestartet werden darf und die Mail deshalb wartet.
 */
export async function startTestCampaign(campaignId, progress) {
  const { data: camp } = await db.from("campaigns").select("id, instantly_id, is_test, status").eq("id", campaignId).maybeSingle();
  if (!camp?.instantly_id) return { hinweis: "Kampagne ist noch nicht in Instantly angelegt: Die Test-Mail geht erst nach dem Anlegen und Starten raus." };
  if (camp.status === "aktiv") return { started: false };
  if (!camp.is_test) {
    return { hinweis: "Die Kampagne ist nicht gestartet: Die Test-Mail geht erst raus, wenn Sie die Kampagne starten (dann auch an alle echten Leads darin)." };
  }
  const { count } = await db.from("outreach").select("id", { count: "exact", head: true }).eq("campaign_id", camp.id).eq("is_test", false);
  if (count) return { hinweis: "Die Testkampagne enthält echte Firmen und wird deshalb nicht automatisch gestartet. Bitte selbst starten." };
  await api("POST", `/campaigns/${camp.instantly_id}/activate`);
  await db.from("campaigns").update({ status: "aktiv" }).eq("id", camp.id);
  progress?.step("Testkampagne gestartet, Mail geht in wenigen Minuten raus");
  return { started: true };
}

export async function pushInstantly(job, progress) {
  return pushOutreach(job.payload?.campaign_id, progress);
}

const RULES = [
  ["abmeldung", /abmeld|austragen|unsubscribe|keine (weiteren )?(e-?mails|nachrichten)|nicht mehr kontaktieren|aus (ihrem|dem) verteiler|stop/i],
  ["kein_interesse", /kein(e|en)? (interesse|bedarf)|nicht interessiert|brauchen (wir )?(keine|nicht)|haben bereits|sind zufrieden|nein,? danke/i],
  ["spaeter", /später|nächste[nm]? (jahr|monat)|im moment nicht|derzeit nicht|zurzeit nicht|melden (uns|mich) (wieder|später)/i],
  ["interessiert", /interess|gerne|klingt gut|rufen sie|anrufen|termin|offerte|angebot|preis|kosten|wann|treffen|besprechen|mehr erfahren/i],
];

function categorize(email) {
  if (email.is_auto_reply === 1) return "abwesenheit";
  const s = email.i_status ?? email.ai_interest_value;
  if ([1, 2, 3, 4].includes(s)) return "interessiert";
  if (s === 0) return "abwesenheit";
  if ([-1, -3].includes(s)) return "kein_interesse";
  const text = `${email.subject ?? ""}\n${email.body?.text ?? email.content_preview ?? ""}`.split(/\n>|\nAm .* schrieb|\nOn .* wrote/)[0];
  for (const [cat, re] of RULES) if (re.test(text)) return cat;
  return "sonstiges";
}

/** Abgleich mit Instantly (ohne KI): Kampagnen-Status, gesendete Mails, Antworten. */
export async function syncInstantly(progress) {
  if (!config.instantlyKey) return { skipped: true };
  const { data: camps } = await db.from("campaigns").select("id, instantly_id, name").not("instantly_id", "is", null);
  if (!camps?.length) return { campaigns: 0 };

  // Kampagnen-Status und Kennzahlen
  const ids = camps.map((c) => c.instantly_id);
  const analytics = await api("GET", `/campaigns/analytics?${ids.map((id) => `ids=${id}`).join("&")}`).catch(() => []);
  for (const a of Array.isArray(analytics) ? analytics : []) {
    const camp = camps.find((c) => c.instantly_id === a.campaign_id);
    if (!camp) continue;
    await db
      .from("campaigns")
      .update({
        status: STATUS[a.campaign_status] ?? String(a.campaign_status),
        stats: {
          leads: a.leads_count,
          kontaktiert: a.contacted_count,
          gesendet: a.emails_sent_count,
          antworten: a.reply_count_unique,
          bounces: a.bounced_count,
          abmeldungen: a.unsubscribed_count,
          chancen: a.total_opportunities,
          stand: new Date().toISOString(),
        },
      })
      .eq("id", camp.id);
  }

  const byEmail = async (email) => {
    const { data } = await db.from("outreach").select("id, company_id, status, is_test").eq("email", String(email).toLowerCase()).order("created_at", { ascending: false }).limit(1);
    return data?.[0] ?? null;
  };

  // Gesendete Mails → Outreach "gesendet"
  const since = new Date(Date.now() - 3 * 86400_000).toISOString();
  const sent = await api("GET", `/emails?email_type=sent&limit=100&min_timestamp_created=${encodeURIComponent(since)}`).catch(() => ({ items: [] }));
  let sentCount = 0;
  for (const e of sent.items ?? []) {
    if (!e.lead) continue;
    const o = await byEmail(e.lead);
    if (o && o.status === "uebertragen") {
      await db.from("outreach").update({ status: "gesendet", last_event_at: e.timestamp_email ?? e.timestamp_created }).eq("id", o.id);
      if (!o.is_test) {
        await db.from("companies").update({ outreach_status: "gesendet" }).eq("id", o.company_id);
        await db.from("companies").update({ status: "kontaktiert" }).eq("id", o.company_id).in("status", ["neu", "qualifiziert"]);
      }
      await activity(o.company_id, "outreach", { status: "gesendet", test: o.is_test });
      sentCount++;
    }
  }

  // Antworten
  const { data: last } = await db.from("replies").select("received_at").order("received_at", { ascending: false }).limit(1);
  const from = last?.[0]?.received_at ?? new Date(Date.now() - 14 * 86400_000).toISOString();
  const received = await api("GET", `/emails?email_type=received&limit=100&mode=emode_all&min_timestamp_created=${encodeURIComponent(from)}`).catch((e) => {
    log("Antworten abrufen fehlgeschlagen:", e.message);
    return { items: [] };
  });
  let newReplies = 0;
  let autoOn = null;
  for (const e of received.items ?? []) {
    const leadEmail = e.lead ?? e.from_address_email;
    const o = leadEmail ? await byEmail(leadEmail) : null;
    if (!o) continue; // nur Antworten auf unsere Outreach-Mails
    const category = categorize(e);
    const { data: ins } = await db
      .from("replies")
      .upsert(
        {
          instantly_email_id: e.id,
          thread_id: e.thread_id,
          company_id: o.company_id,
          outreach_id: o.id,
          from_email: e.from_address_email,
          to_email: e.to_address_email_list,
          subject: String(e.subject ?? "").slice(0, 500),
          body_text: String(e.body?.text ?? e.content_preview ?? "").slice(0, 20000),
          received_at: e.timestamp_email ?? e.timestamp_created,
          category,
          eaccount: e.eaccount ?? null,
        },
        { onConflict: "instantly_email_id", ignoreDuplicates: true },
      )
      .select("id");
    if (!ins?.length) continue;
    newReplies++;
    const outreachStatus = category === "interessiert" ? "interessiert" : category === "abmeldung" ? "abgemeldet" : "geantwortet";
    await db.from("outreach").update({ status: outreachStatus, last_event_at: e.timestamp_email ?? new Date().toISOString() }).eq("id", o.id);
    if (!o.is_test) {
      await db.from("companies").update({ outreach_status: outreachStatus }).eq("id", o.company_id);
      if (category === "interessiert") await db.from("companies").update({ status: "interessiert" }).eq("id", o.company_id);
      if (category === "abmeldung") await db.from("companies").update({ status: "ausgeschlossen" }).eq("id", o.company_id);
    }
    await activity(o.company_id, "reply", { category, subject: e.subject ?? "" });

    // Antwort-Agent (nur wenn im CRM eingeschaltet)
    if (autoOn === null) autoOn = await autoReplyEnabled();
    if (autoOn) {
      if (NO_AUTO[category]) {
        await db.from("replies").update({ auto_status: "uebersprungen", auto_reason: NO_AUTO[category], auto_at: new Date().toISOString() }).eq("id", ins[0].id);
      } else {
        await db.from("replies").update({ auto_status: "wartet" }).eq("id", ins[0].id);
        await db.from("jobs").insert({ type: "auto_reply", company_id: o.company_id, payload: { reply_id: ins[0].id } });
      }
    }
  }
  progress?.step(`Abgleich: ${sentCount} gesendet, ${newReplies} neue Antworten`);
  return { campaigns: camps.length, sent: sentCount, replies: newReplies };
}

export async function instantlySync(job, progress) {
  return syncInstantly(progress);
}
