import type { Metadata } from "next";
import Link from "next/link";
import { ArrowsClockwise, Power } from "@phosphor-icons/react/dist/ssr";
import { getPageClient } from "@/lib/auth";
import { formatDate } from "@/lib/crm";
import { JOB_STATUSES, JOB_TYPES, WORKER_ONLINE_MS, type Job } from "@/lib/leads";
import { cancelJob } from "@/app/leads-actions";
import { restartWorker, syncInstantlyNow } from "@/app/pipeline-actions";
import { Badge } from "@/components/badge";
import { AutoRefresh } from "@/components/auto-refresh";
import { LeadSearchForm } from "@/components/lead-search-form";
import { PipelineForm } from "@/components/pipeline-form";
import { buttonSecondary, card } from "@/components/ui";

export const metadata: Metadata = { title: "Agents" };

/** Serverseitig pro Aufruf gerendert: "jetzt" ist der Zeitpunkt der Anfrage. */
const isOnline = (lastSeen?: string) => Boolean(lastSeen && Date.now() - Date.parse(lastSeen) < WORKER_ONLINE_MS);
const since = (days: number) => new Date(Date.now() - days * 86400_000).toISOString();

const duration = (from: string, to: string | null) => {
  const s = Math.max(0, Math.round(((to ? Date.parse(to) : Date.now()) - Date.parse(from)) / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};

function summary(j: Job): { title: string; done: string; url?: string } {
  const p = j.payload as Record<string, unknown>;
  const r = (j.result ?? {}) as Record<string, unknown>;
  switch (j.type) {
    case "lead_search":
      return {
        title: `${p.branche} in ${p.region} · ${p.unbegrenzt ? "unbegrenzt" : p.anzahl}`,
        done: `${r.gestoppt ? "Gestoppt: " : r.erschoepft ? "Region ausgeschöpft: " : ""}${r.inserted ?? 0} neue Leads${r.skipped ? `, ${r.skipped} bereits vorhanden` : ""}`,
      };
    case "analyze_website":
      return {
        title: "",
        done:
          r.status === "ok"
            ? `Score ${r.score}, Potenzial ${r.potential}${r.draft_queued ? ", Entwurf eingeplant" : ""}`
            : r.status === "keine_website"
              ? `Keine Website, Potenzial hoch${r.draft_queued ? ", Entwurf eingeplant" : ""}`
              : "Website nicht erreichbar",
      };
    case "generate_draft":
      return {
        title: "",
        done: r.url ? `Fertig in ${Math.round(Number(r.duration_ms ?? 0) / 1000)} s${r.qa === false ? " (QA-Hinweise)" : ""}` : "",
        url: typeof r.url === "string" ? r.url : undefined,
      };
    case "write_outreach":
      return {
        title: `${(p.company_ids as string[] | undefined)?.length ?? 0} Leads${p.test_email ? ` · Test an ${p.test_email}` : ""}`,
        done: `${r.prepared ?? 0} vorbereitet, ${r.pushed ?? 0} übertragen${r.skipped ? `, ${r.skipped} ohne E-Mail` : ""}`,
      };
    case "instantly_sync":
      return { title: "", done: r.campaigns ? `${r.sent ?? 0} gesendet, ${r.replies ?? 0} neue Antworten` : "Keine Kampagnen" };
    default:
      return { title: "", done: "" };
  }
}

export default async function AgentsPage() {
  const { supabase } = await getPageClient();
  const [{ data: jobsData, error }, { data: workers }, { count: openLeads }, { data: week }] = await Promise.all([
    supabase.from("jobs").select("*, companies!jobs_company_id_fkey(name)").order("created_at", { ascending: false }).limit(50),
    supabase.from("workers").select("id, last_seen").order("last_seen", { ascending: false }).limit(1),
    supabase.from("companies").select("id", { count: "exact", head: true }).is("analyzed_at", null).in("status", ["neu", "qualifiziert"]),
    supabase.from("jobs").select("type, status, started_at, finished_at").gte("created_at", since(7)).limit(5000),
  ]);
  const jobs = (jobsData ?? []) as Job[];
  const worker = workers?.[0];
  const online = isOnline(worker?.last_seen);
  const busy = jobs.some((j) => j.status === "queued" || j.status === "running");
  const queued = jobs.filter((j) => j.status === "queued").length;

  // Nutzung der letzten 7 Tage
  const usage = new Map<string, { n: number; ok: number; secs: number }>();
  for (const j of week ?? []) {
    const u = usage.get(j.type) ?? { n: 0, ok: 0, secs: 0 };
    u.n++;
    if (j.status === "done") {
      u.ok++;
      if (j.started_at && j.finished_at) u.secs += (Date.parse(j.finished_at) - Date.parse(j.started_at)) / 1000;
    }
    usage.set(j.type, u);
  }

  return (
    <div className="space-y-8">
      <AutoRefresh active={busy} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Agents</h1>
          <p className="mt-1 text-sm text-muted">Aufträge starten und verfolgen. Der Worker auf dem Mac arbeitet sie ab, KI-Aufträge mit Claude Code.</p>
        </div>
        <div className="flex items-center gap-2 text-sm" title={worker ? `Zuletzt gemeldet: ${formatDate(worker.last_seen)}` : undefined}>
          <span className={`size-2.5 rounded-full ${online ? "bg-emerald-500" : "bg-zinc-300"}`} aria-hidden />
          {online ? (
            <span>Worker online{queued ? ` · ${queued} in der Warteschlange` : ""}</span>
          ) : (
            <span className="text-muted">Worker offline{worker ? ` (zuletzt ${formatDate(worker.last_seen)})` : ""}. Aufträge warten, bis er läuft.</span>
          )}
          <form action={restartWorker}>
            <button type="submit" title="Beendet den Worker, der Mac startet ihn sofort neu. Laufende Aufträge werden abgebrochen." className={`${buttonSecondary} px-3 py-1`}>
              <Power size={14} aria-hidden /> Neu starten
            </button>
          </form>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className={`${card} p-5`} aria-labelledby="suche">
          <h2 id="suche" className="text-sm font-semibold">1. Lead-Suche</h2>
          <p className="mt-1 mb-4 text-sm text-muted">Sucht Unternehmen einer Branche in einer Region im Web und legt sie als Leads an. Vorhandene Firmen werden übersprungen.</p>
          <LeadSearchForm />
        </section>
        <section className={`${card} space-y-6 p-5`} aria-labelledby="pipeline">
          <div>
            <h2 id="pipeline" className="text-sm font-semibold">2. Analyse und Entwürfe</h2>
            <p className="mt-1 mb-4 text-sm text-muted">
              Analysiert die nächsten Leads (Screenshots, Mobile, Tempo, SEO) und erstellt bei Bedarf automatisch einen Website-Entwurf. Einzelne Leads starten Sie in der{" "}
              <Link href="/leads" className="text-brand hover:underline">Leads-Liste</Link>.
            </p>
            <PipelineForm open={openLeads ?? 0} />
          </div>
          <div className="border-t border-line pt-5">
            <h2 className="text-sm font-semibold">3. Outreach</h2>
            <p className="mt-1 mb-3 text-sm text-muted">
              Leads in der Leads-Liste auswählen und «Zu Kampagne». Kampagnen unter <Link href="/kampagnen" className="text-brand hover:underline">Kampagnen</Link>, Antworten unter{" "}
              <Link href="/antworten" className="text-brand hover:underline">Antworten</Link>.
            </p>
            <form action={syncInstantlyNow}>
              <button type="submit" className={buttonSecondary}>
                <ArrowsClockwise size={16} aria-hidden /> Instantly jetzt abgleichen
              </button>
            </form>
          </div>
        </section>
      </div>

      {usage.size > 0 && (
        <section aria-labelledby="nutzung">
          <h2 id="nutzung" className="mb-3 text-sm font-semibold">Nutzung letzte 7 Tage</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[...usage].map(([type, u]) => (
              <div key={type} className={`${card} p-4`}>
                <p className="text-xs text-muted">{JOB_TYPES[type] ?? type}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{u.n}</p>
                <p className="text-xs text-muted">
                  {u.ok} erfolgreich{u.ok ? ` · Ø ${Math.round(u.secs / u.ok)} s` : ""}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="auftraege" className={card}>
        <h2 id="auftraege" className="border-b border-line px-5 py-4 text-sm font-semibold">Aufträge</h2>
        {error ? (
          <p className="px-5 py-6 text-sm text-red-700">Aufträge konnten nicht geladen werden: {error.message}</p>
        ) : jobs.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">Noch keine Aufträge.</p>
        ) : (
          <ul className="divide-y divide-line">
            {jobs.map((j) => {
              const st = JOB_STATUSES[j.status] ?? JOB_STATUSES.queued;
              const sum = summary(j);
              const open = j.status === "queued" || j.status === "running";
              const hinweis = (j.result as { hinweis?: string } | null)?.hinweis;
              const inserted = Number((j.result as { inserted?: number } | null)?.inserted ?? 0);
              return (
                <li key={j.id} className="space-y-1.5 px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <Badge label={j.cancel_requested && j.status === "running" ? "Wird abgebrochen" : st.label} tone={st.tone} />
                    <span className="font-medium">{JOB_TYPES[j.type] ?? j.type}</span>
                    {j.companies?.name && j.company_id && (
                      <Link href={`/leads/${j.company_id}`} className="text-sm hover:text-brand">
                        {j.companies.name}
                      </Link>
                    )}
                    {sum.title && <span className="text-sm text-muted">{sum.title}</span>}
                    <span className="ml-auto text-sm text-muted tabular-nums">
                      {formatDate(j.created_at)}
                      {j.started_at && ` · ${duration(j.started_at, j.finished_at)}`}
                    </span>
                    {open && !j.cancel_requested && (
                      <form action={cancelJob}>
                        <input type="hidden" name="id" value={j.id} />
                        <button type="submit" className={`${buttonSecondary} px-3 py-1`}>
                          {j.type === "lead_search" && j.status === "running" ? "Stoppen" : "Abbrechen"}
                        </button>
                      </form>
                    )}
                  </div>
                  {j.status === "running" && j.progress && <p className="text-sm text-muted">{j.progress}</p>}
                  {j.status === "done" && (sum.done || sum.url) && (
                    <p className="text-sm">
                      <span className="text-emerald-700">{sum.done}</span>
                      {sum.url && (
                        <>
                          {" · "}
                          <a href={sum.url} target="_blank" rel="noreferrer" className="text-brand hover:underline">Preview öffnen</a>
                        </>
                      )}
                      {j.type === "lead_search" && inserted > 0 && (
                        <>
                          {" · "}
                          <Link href={`/leads?q=${encodeURIComponent(`suche ${j.id.slice(0, 8)}`)}`} className="text-brand hover:underline">Leads ansehen</Link>
                        </>
                      )}
                    </p>
                  )}
                  {j.status === "done" && hinweis && <p className="text-sm text-muted">Hinweis des Agents: {hinweis}</p>}
                  {j.error && <p className="text-sm text-red-700">{j.error}</p>}
                  {j.log.length > 0 && (
                    <details className="text-sm">
                      <summary className="cursor-pointer text-muted hover:text-ink">Verlauf ({j.log.length})</summary>
                      <ol className="mt-2 space-y-1 border-l border-line pl-3">
                        {j.log.map((l, i) => (
                          <li key={i} className="text-muted">
                            <span className="tabular-nums">{new Date(l.at).toLocaleTimeString("de-CH", { timeZone: "Europe/Zurich" })}</span> {l.text}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
