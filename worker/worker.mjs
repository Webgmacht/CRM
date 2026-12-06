#!/usr/bin/env node
/**
 * Webgmacht Worker: holt Aufträge aus der Supabase-Tabelle `jobs` und arbeitet sie ab.
 *
 * - KI-Aufträge (Lead-Suche, Entwürfe, Mailtexte, Antwortvorschläge) laufen über Claude Code mit dem
 *   Webgmacht-Profil (Abo-Login). Sie entstehen nur durch eine Aktion im CRM, nie nach Zeitplan.
 * - Übrige Aufträge (Website-Analyse, Instantly) laufen ohne KI.
 * - Ohne KI gleicht der Worker alle 5 Minuten Instantly ab (gesendete Mails, Antworten).
 *
 * Start: npm start (im Ordner worker)  ·  Konfiguration: ~/.config/webgmacht/worker.env
 */
import { config, db, log } from "./lib/env.mjs";
import { progressWriter } from "./lib/progress.mjs";
import { closeBrowser } from "./lib/browser.mjs";
import { leadSearch } from "./jobs/lead-search.mjs";
import { analyzeWebsite } from "./jobs/analyze.mjs";
import { generateDraft } from "./jobs/draft.mjs";
import { replySuggestion, autoReply, writeOutreach } from "./jobs/outreach.mjs";
import { usageRefresh } from "./jobs/usage.mjs";
import { companyLookup } from "./jobs/lookup.mjs";
import { instantlyCampaign, instantlySync, pushInstantly, syncInstantly } from "./jobs/instantly.mjs";
import { syncOrders } from "./jobs/orders.mjs";

/** Neustart aus dem CRM: Auftrag abschliessen, dann beenden; launchd startet den Worker neu. */
async function workerRestart() {
  setTimeout(() => {
    log("Neustart auf Wunsch aus dem CRM");
    process.kill(process.pid, "SIGTERM");
  }, 1500);
  return { ok: true, info: "Worker startet neu" };
}

const HANDLERS = {
  worker_restart: workerRestart,
  lead_search: leadSearch,
  company_lookup: companyLookup,
  generate_draft: generateDraft,
  write_outreach: writeOutreach,
  reply_suggestion: replySuggestion,
  auto_reply: autoReply,
  usage_refresh: usageRefresh,
  analyze_website: analyzeWebsite,
  instantly_campaign: instantlyCampaign,
  push_instantly: pushInstantly,
  instantly_sync: instantlySync,
};

/** Arbeitsplätze: KI-Aufträge (Claude) und Aufträge ohne KI laufen getrennt und teilweise parallel. */
const SLOTS = [
  { name: "ki", types: ["lead_search", "generate_draft", "write_outreach", "reply_suggestion"], size: Number(process.env.AI_SLOTS || 2) },
  // Gezielte Firmensuche: kurz, wartet nie hinter langen Lead-Suchen
  { name: "firmensuche", types: ["company_lookup"], size: 1 },
  // Eigener Platz für den Antwort-Agent: Antworten warten nie hinter einer langen Lead-Suche
  { name: "antworten", types: ["auto_reply"], size: 1 },
  { name: "analyse", types: ["analyze_website"], size: Number(process.env.ANALYSIS_SLOTS || 2) },
  { name: "instantly", types: ["instantly_campaign", "push_instantly", "instantly_sync"], size: 1 },
  { name: "system", types: ["worker_restart", "usage_refresh"], size: 1 },
];

const POLL_MS = 4_000;
const HEARTBEAT_MS = 30_000;
const SYNC_MS = 5 * 60_000;
const JOB_TIMEOUT_MS = 30 * 60_000;

const running = new Map(); // jobId → slot name
let stopping = false;

async function heartbeat() {
  const { error } = await db.rpc("worker_heartbeat", {
    p_id: config.workerId,
    p_info: { pid: process.pid, laufend: [...running.keys()], slots: Object.fromEntries(SLOTS.map((s) => [s.name, s.size])) },
  });
  if (error) log("Heartbeat fehlgeschlagen:", error.message);
}

/** Endzeit setzt die Datenbank (Trigger), damit eine falsch gehende Mac-Uhr nichts verfälscht. */
async function finish(jobId, fields) {
  await db.from("jobs").update(fields).eq("id", jobId);
}

async function runJob(job) {
  log(`Auftrag ${job.id} (${job.type}) gestartet`);
  const progress = progressWriter(job.id);
  const controller = new AbortController();
  // Lead-Suchen laufen länger (unbegrenzte Suchen ohne Zeitlimit, bis sie gestoppt werden)
  const limitMs = job.type === "lead_search" ? (job.payload?.unbegrenzt ? 0 : 6 * 3600_000) : JOB_TIMEOUT_MS;
  const timeout = limitMs ? setTimeout(() => controller.abort(`Zeitlimit von ${Math.round(limitMs / 60_000)} Minuten überschritten`), limitMs) : null;
  const cancelPoll = setInterval(async () => {
    const { data } = await db.from("jobs").select("cancel_requested").eq("id", job.id).maybeSingle();
    if (data?.cancel_requested) controller.abort("canceled");
  }, 4000);

  try {
    const handler = HANDLERS[job.type];
    if (!handler) throw new Error(`Unbekannter Auftragstyp: ${job.type}`);
    const result = await Promise.race([
      handler(job, progress, controller.signal),
      new Promise((_, rej) => controller.signal.addEventListener("abort", () => rej(new Error(String(controller.signal.reason))), { once: true })),
    ]);
    await progress.done();
    await finish(job.id, { status: "done", result, progress: "Fertig" });
    log(`Auftrag ${job.id} fertig`);
  } catch (err) {
    await progress.done();
    if (controller.signal.reason === "canceled" && job.type === "lead_search") {
      // Gestoppte Lead-Suche: bereits gespeicherte Leads bleiben, Auftrag gilt als erledigt
      const { count } = await db.from("companies").select("id", { count: "exact", head: true }).eq("job_id", job.id);
      await finish(job.id, { status: "done", result: { inserted: count ?? 0, gestoppt: true }, progress: "Gestoppt" });
      log(`Lead-Suche ${job.id} gestoppt (${count ?? 0} Leads)`);
    } else if (controller.signal.reason === "canceled") {
      await finish(job.id, { status: "canceled", progress: "Abgebrochen" });
      log(`Auftrag ${job.id} abgebrochen`);
    } else {
      const message = String(err?.message ?? err).slice(0, 2000);
      await finish(job.id, { status: "failed", error: message, progress: "Fehler" });
      log(`Auftrag ${job.id} fehlgeschlagen:`, message);
    }
  } finally {
    if (timeout) clearTimeout(timeout);
    clearInterval(cancelPoll);
    running.delete(job.id);
  }
}

/**
 * Aufträge, die beim letzten Beenden dieses Workers liefen (z.B. nächtlicher Neustart um 03:00),
 * wieder einplanen. Nach 3 Versuchen gelten sie als fehlgeschlagen.
 */
async function recoverStale() {
  const { data } = await db.from("jobs").select("id, attempts, type, payload").eq("status", "running").eq("worker", config.workerId);
  let requeued = 0;
  let failed = 0;
  for (const j of data ?? []) {
    // Unbegrenzte Lead-Suchen laufen über mehrere Nächte (Neustart um 03:00): immer fortsetzen
    if ((j.attempts ?? 0) < 3 || (j.type === "lead_search" && j.payload?.unbegrenzt)) {
      await db.from("jobs").update({ status: "queued", worker: null, started_at: null, progress: "Nach Neustart erneut eingeplant" }).eq("id", j.id);
      requeued++;
    } else {
      await db.from("jobs").update({ status: "failed", error: "Mehrfach unterbrochen (Neustart), abgebrochen." }).eq("id", j.id);
      failed++;
    }
  }
  if (requeued || failed) log(`Nach Neustart: ${requeued} Aufträge erneut eingeplant, ${failed} abgebrochen`);
}

async function fillSlots() {
  for (const slot of SLOTS) {
    const busy = [...running.values()].filter((s) => s === slot.name).length;
    for (let i = busy; i < slot.size && !stopping; i++) {
      const { data, error } = await db.rpc("claim_job", { p_worker: config.workerId, p_types: slot.types });
      if (error) {
        log("Auftrag abholen fehlgeschlagen:", error.message);
        break;
      }
      const job = data?.[0];
      if (!job) break;
      running.set(job.id, slot.name);
      runJob(job);
    }
  }
}

async function loop() {
  while (!stopping) {
    await fillSlots().catch((e) => log("Fehler in der Schleife:", e?.message ?? e));
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    if (stopping) process.exit(1);
    stopping = true;
    log(`Beende Worker${running.size ? `, warte auf ${running.size} laufende Aufträge (max. 60 s)` : ""}...`);
    setTimeout(() => process.exit(0), 60_000);
    const wait = setInterval(async () => {
      if (running.size === 0) {
        clearInterval(wait);
        await closeBrowser();
        process.exit(0);
      }
    }, 500);
  });
}

log(`Webgmacht Worker ${config.workerId} gestartet (Claude-Profil: ${config.claudeConfigDir.replace(process.env.HOME, "~")})`);
await recoverStale();
await heartbeat();
setInterval(heartbeat, HEARTBEAT_MS);
setInterval(() => syncInstantly().catch((e) => log("Instantly-Abgleich fehlgeschlagen:", e.message)), SYNC_MS);
// Aufträge/Anfragen aus Entwürfen: Nachfass stoppen, Kunde informieren (alle 2 Minuten)
const ordersTick = () =>
  syncOrders()
    .then((r) => (r.notified || r.stopped) && log(`Aufträge: ${r.notified} Mails, ${r.stopped} Nachfass gestoppt`))
    .catch((e) => log("Auftrags-Abgleich fehlgeschlagen:", e.message));
ordersTick();
setInterval(ordersTick, 2 * 60_000);
// CRM warm halten: Netlify-Funktionen schlafen nach einigen Minuten ein, der erste Aufruf danach dauert sonst 2-3 s
const keepWarm = () => fetch(`${process.env.CRM_URL || "https://crm.webgmacht.ch"}/api/health`, { signal: AbortSignal.timeout(15_000) }).catch(() => {});
keepWarm();
setInterval(keepWarm, 4 * 60_000);
await loop();
