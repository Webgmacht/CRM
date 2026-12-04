import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowSquareOut,
  ChartBar,
  CheckCircle,
  EnvelopeSimple,
  MagicWand,
  Phone,
  WarningCircle,
  Info,
  Signpost,
} from "@phosphor-icons/react/dist/ssr";
import { deleteLead, saveLeadNotes, updateLeadStatus } from "@/app/leads-actions";
import { queueSingle, setDraftStatus } from "@/app/pipeline-actions";
import { getPageClient } from "@/lib/auth";
import { formatDate } from "@/lib/crm";
import {
  DRAFT_STATUS,
  JOB_STATUSES,
  JOB_TYPES,
  LEAD_FIELDS,
  LEAD_STATUSES,
  OUTREACH_STATUS,
  POTENTIAL,
  REPLY_CATEGORIES,
  leadStatusInfo,
  websiteHref,
  type Company,
  type Job,
} from "@/lib/leads";
import { Badge } from "@/components/badge";
import { NotesForm } from "@/components/notes-form";
import { DeleteButton } from "@/components/delete-button";
import { AutoRefresh } from "@/components/auto-refresh";
import { AddToCampaign } from "@/components/add-to-campaign";
import { buttonPrimary, buttonSecondary, card } from "@/components/ui";

export const metadata: Metadata = { title: "Lead" };

type Activity = { id: number; created_at: string; actor: string; action: string; details: Record<string, unknown> };
type Analysis = {
  id: string;
  created_at: string;
  status: string;
  url: string | null;
  final_url: string | null;
  error: string | null;
  score: number | null;
  potential: string | null;
  lighthouse: Record<string, number | null>;
  checks: Record<string, unknown>;
  findings: { level: string; text: string }[];
  screenshot_desktop: string | null;
  screenshot_mobile: string | null;
  duration_ms: number | null;
};
type Draft = {
  id: string;
  created_at: string;
  version: number;
  template: string | null;
  preview_url: string | null;
  status: string;
  qa: { ok?: boolean; checks?: { name: string; ok: boolean; detail: string }[] };
  screenshot_desktop: string | null;
  screenshot_mobile: string | null;
  duration_ms: number | null;
};

const ACTIONS: Record<string, (d: Record<string, unknown>) => string> = {
  import: (d) => `Importiert (${String(d.quelle ?? "CSV")})`,
  status: (d) => `Status geändert: ${leadStatusInfo(String(d.status ?? "")).label}`,
  found: (d) => `Gefunden durch Lead-Suche${d.suche ? ` „${String(d.suche)}“` : ""}`,
  analysis: (d) =>
    d.status === "ok"
      ? `Website analysiert: Score ${String(d.score)}, Potenzial ${String(d.potential)}`
      : d.status === "keine_website"
        ? "Analyse: keine Website"
        : "Analyse: Website nicht erreichbar",
  draft: (d) => `Entwurf v${String(d.version)} erstellt${d.qa === false ? " (QA-Hinweise)" : ""}`,
  draft_status: (d) => `Entwurf: ${DRAFT_STATUS[String(d.status)]?.label ?? String(d.status)}`,
  outreach: (d) => `Outreach: ${OUTREACH_STATUS[String(d.status)]?.label ?? String(d.status)}${d.kampagne ? ` («${String(d.kampagne)}»)` : ""}${d.test ? " (Test)" : ""}`,
  reply: (d) => `Antwort erhalten: ${REPLY_CATEGORIES[String(d.category)]?.label ?? String(d.category)}`,
};

const LH = [
  { key: "performance", label: "Tempo" },
  { key: "seo", label: "SEO" },
  { key: "accessibility", label: "Barrierefreiheit" },
  { key: "best_practices", label: "Technik" },
];

const STATUS_HELP: Record<string, string> = {
  neu: "Gerade gefunden oder importiert",
  qualifiziert: "Passt als Kunde, noch nicht angeschrieben",
  kontaktiert: "Mail ist verschickt",
  interessiert: "Hat positiv geantwortet",
  kunde: "Hat bestellt",
  ausgeschlossen: "Nicht mehr anschreiben (wird bei Suchen übersprungen)",
};

const scoreTone = (v: number | null | undefined) =>
  v == null ? "bg-zinc-200" : v >= 80 ? "bg-emerald-500" : v >= 50 ? "bg-amber-500" : "bg-rose-500";

export default async function LeadPage({ params }: PageProps<"/leads/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { supabase } = await getPageClient();
  const [{ data }, { data: activity }, { data: analyses }, { data: drafts }, { data: outreach }, { data: replies }, { data: jobs }, { data: campaigns }] =
    await Promise.all([
      supabase.from("companies").select("*").eq("id", id).maybeSingle(),
      supabase.from("activity_log").select("id, created_at, actor, action, details").eq("company_id", id).order("created_at", { ascending: false }).limit(50),
      supabase.from("website_analyses").select("*").eq("company_id", id).order("created_at", { ascending: false }).limit(1),
      supabase.from("website_drafts").select("*").eq("company_id", id).order("created_at", { ascending: false }).limit(1),
      supabase.from("outreach").select("*, campaigns(name)").eq("company_id", id).order("created_at", { ascending: false }),
      supabase.from("replies").select("id, received_at, subject, category, body_text, handled").eq("company_id", id).order("received_at", { ascending: false }),
      supabase.from("jobs").select("id, type, status, progress, created_at").eq("company_id", id).in("status", ["queued", "running"]).order("created_at"),
      supabase.from("campaigns").select("id, name, is_test").not("instantly_id", "is", null).order("created_at", { ascending: false }),
    ]);
  if (!data) notFound();
  const c = data as Company;
  const s = leadStatusInfo(c.status);
  const analysis = (analyses?.[0] ?? null) as Analysis | null;
  const draft = (drafts?.[0] ?? null) as Draft | null;
  const openJobs = (jobs ?? []) as Pick<Job, "id" | "type" | "status" | "progress" | "created_at">[];

  // Screenshots aus dem privaten Speicher (signierte Links, 1 Stunde gültig)
  const paths = [analysis?.screenshot_desktop, analysis?.screenshot_mobile, draft?.screenshot_desktop, draft?.screenshot_mobile].filter(Boolean) as string[];
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data: urls } = await supabase.storage.from("media").createSignedUrls(paths, 3600);
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
  }
  const img = (p: string | null | undefined) => (p ? signed.get(p) : undefined);

  const details = LEAD_FIELDS.filter((f) => f.id !== "name" && f.id !== "beschreibung" && c[f.id]).map((f) => ({
    label: f.label,
    value:
      f.id === "website" ? (
        <a href={websiteHref(c.website!)} target="_blank" rel="noreferrer" className="text-brand hover:underline">
          {c.domain ?? c.website}
        </a>
      ) : f.id === "email" ? (
        <a href={`mailto:${c.email}`} className="text-brand hover:underline">{c.email}</a>
      ) : f.id === "telefon" ? (
        <a href={`tel:${c.telefon!.replace(/[^+\d]/g, "")}`} className="text-brand hover:underline">{c.telefon}</a>
      ) : (
        c[f.id]
      ),
  }));
  const extra = Object.entries(c.extra ?? {});
  const pot = c.potential ? POTENTIAL[c.potential] : null;
  const recommend = (outreach?.length ?? 0) > 0 || draft || ["kunde", "ausgeschlossen"].includes(c.status) ? null : !analysis && c.website ? "analyse" : "draft";

  return (
    <div className="space-y-6">
      <AutoRefresh active={openJobs.length > 0} />
      <Link href="/leads" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={14} aria-hidden />
        Alle Leads
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{c.name}</h1>
        <Badge label={s.label} tone={s.tone} />
        {pot && <Badge label={`Potenzial ${pot.label.toLowerCase()}`} tone={pot.tone} />}
      </div>

      <div className="flex flex-wrap gap-2">
        <form action={queueSingle}>
          <input type="hidden" name="type" value="analyze_website" />
          <input type="hidden" name="company_id" value={c.id} />
          <button type="submit" className={recommend === "analyse" ? buttonPrimary : buttonSecondary}>
            <ChartBar size={16} aria-hidden /> {analysis ? "Neu analysieren" : "Website analysieren"}
          </button>
        </form>
        <form action={queueSingle}>
          <input type="hidden" name="type" value="generate_draft" />
          <input type="hidden" name="company_id" value={c.id} />
          <button type="submit" className={recommend === "draft" ? buttonPrimary : buttonSecondary}>
            <MagicWand size={16} aria-hidden /> {draft ? "Entwurf neu erstellen" : "Entwurf erstellen"}
          </button>
        </form>
        {c.preview_url && (
          <a href={c.preview_url} target="_blank" rel="noreferrer" className={buttonSecondary}>
            <ArrowSquareOut size={16} aria-hidden /> Preview öffnen
          </a>
        )}
      </div>

      {(() => {
        // Nächster sinnvoller Schritt für diesen Lead, in einfachen Worten
        const inCampaign = (outreach?.length ?? 0) > 0;
        const hasReply = (replies?.length ?? 0) > 0;
        const step = openJobs.length
          ? { title: "Agents arbeiten gerade an diesem Lead", text: "Die Seite aktualisiert sich automatisch, sobald es fertig ist." }
          : c.status === "kunde"
            ? { title: "Kunde gewonnen", text: "Gratulation! Notizen helfen beim Projekt." }
            : c.status === "ausgeschlossen"
              ? { title: "Ausgeschlossen", text: "Dieser Lead wird nicht mehr angeschrieben und bei neuen Suchen übersprungen." }
              : hasReply
                ? { title: "Antwort bearbeiten", text: "Die Firma hat geantwortet. Lesen Sie die Antwort unten oder unter «Antworten» und melden Sie sich.", href: "/antworten", cta: "Zu den Antworten" }
                : inCampaign
                  ? { title: "Auf Antwort warten", text: "Der Lead ist in einer Kampagne. Antworten erscheinen automatisch unter «Antworten»." }
                  : draft
                    ? {
                        title: "Entwurf prüfen und Lead anschreiben",
                        text: "Öffnen Sie den Entwurf. Gefällt er Ihnen, fügen Sie den Lead rechts einer Kampagne hinzu. Sonst «Entwurf neu erstellen».",
                      }
                    : analysis && c.potential === "tief"
                      ? { title: "Website ist bereits gut", text: "Geringe Verkaufschance. Sie können den Lead ausschliessen oder trotzdem einen Entwurf erstellen." }
                      : analysis || !c.website
                        ? { title: "Entwurf erstellen", text: "Klicken Sie oben auf «Entwurf erstellen»: In ca. 3–4 Minuten entsteht eine eigene Vorschau-Website für diese Firma." }
                        : { title: "Website analysieren", text: "Klicken Sie oben auf «Website analysieren»: Die Analyse bewertet die bestehende Website in ca. 20 Sekunden." };
        return (
          <div className={`${card} flex flex-wrap items-center gap-4 border-l-4 border-l-brand p-4`}>
            <span className="grid size-9 place-items-center rounded-xl bg-brand-soft text-brand-strong">
              <Signpost size={20} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium tracking-wide text-brand-strong uppercase">Nächster Schritt</p>
              <p className="font-medium">{step.title}</p>
              <p className="text-sm text-muted">{step.text}</p>
            </div>
            {"href" in step && step.href && (
              <Link href={step.href} className={buttonSecondary}>
                {step.cta}
              </Link>
            )}
          </div>
        );
      })()}

      {openJobs.length > 0 && (
        <div className={`${card} space-y-2 border-brand/30 bg-brand-soft/40 p-4`}>
          {openJobs.map((j) => (
            <div key={j.id} className="flex flex-wrap items-center gap-3 text-sm">
              <Badge label={JOB_STATUSES[j.status].label} tone={JOB_STATUSES[j.status].tone} />
              <span className="font-medium">{JOB_TYPES[j.type] ?? j.type}</span>
              <span className="text-muted">{j.progress ?? "wartet auf den Worker"}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          {/* Entwurf */}
          <section className={`${card} p-5`} aria-labelledby="entwurf">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 id="entwurf" className="text-sm font-semibold">Website-Entwurf</h2>
              {draft && <Badge label={DRAFT_STATUS[draft.status]?.label ?? draft.status} tone={DRAFT_STATUS[draft.status]?.tone ?? ""} />}
              {draft && (
                <span className="text-xs text-muted">
                  v{draft.version} · {formatDate(draft.created_at)}
                  {draft.duration_ms ? ` · ${Math.round(draft.duration_ms / 1000)} s` : ""}
                </span>
              )}
            </div>
            {!draft ? (
              <p className="text-sm text-muted">Noch kein Entwurf. «Entwurf erstellen» baut in ca. 3–4 Minuten eine eigene Vorschau-Website mit den echten Fotos der Firma.</p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-[1fr_auto] items-start gap-3">
                  {img(draft.screenshot_desktop) ? (
                    <a href={draft.preview_url ?? "#"} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img(draft.screenshot_desktop)} alt="Entwurf Desktop" className="w-full" />
                    </a>
                  ) : (
                    <div />
                  )}
                  {img(draft.screenshot_mobile) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img(draft.screenshot_mobile)} alt="Entwurf Mobile" className="w-28 rounded-xl border border-line" />
                  )}
                </div>
                {draft.preview_url && (
                  <a href={draft.preview_url} target="_blank" rel="noreferrer" className="block truncate text-sm text-brand hover:underline">
                    {draft.preview_url}
                  </a>
                )}
                {draft.qa?.checks && (
                  <ul className="grid gap-1 text-sm sm:grid-cols-2">
                    {draft.qa.checks.map((q) => (
                      <li key={q.name} className="flex items-center gap-2">
                        {q.ok ? <CheckCircle size={16} className="text-emerald-600" aria-hidden /> : <WarningCircle size={16} className="text-amber-600" aria-hidden />}
                        <span>{q.name}</span>
                        {!q.ok && <span className="text-muted">({q.detail})</span>}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {(["freigegeben", "verworfen"] as const).map((st) => (
                    <form key={st} action={setDraftStatus}>
                      <input type="hidden" name="id" value={draft.id} />
                      <input type="hidden" name="company_id" value={c.id} />
                      <input type="hidden" name="status" value={st} />
                      <button type="submit" disabled={draft.status === st} className={buttonSecondary}>
                        {st === "freigegeben" ? "Freigeben" : "Verwerfen"}
                      </button>
                    </form>
                  ))}
                  <span className="text-xs text-muted">Ihre Markierung: Freigeben = gut genug zum Verschicken. Gefällt er nicht: «Entwurf neu erstellen».</span>
                </div>
              </div>
            )}
          </section>

          {/* Analyse */}
          <section className={`${card} p-5`} aria-labelledby="analyse">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 id="analyse" className="text-sm font-semibold">Website-Analyse</h2>
              {analysis && <span className="text-xs text-muted">{formatDate(analysis.created_at)}</span>}
            </div>
            {!analysis ? (
              <p className="text-sm text-muted">Noch nicht analysiert. «Website analysieren» bewertet Design, Handy-Darstellung, Tempo und Google-Auffindbarkeit.</p>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <p className="text-xs text-muted" title="Gesamtnote der bestehenden Website. Unter 55 = Potenzial hoch">Note</p>
                    <p className="text-3xl font-semibold tabular-nums">{analysis.score ?? "–"}<span className="text-base text-muted">/100</span></p>
                  </div>
                  {analysis.status === "ok" && (
                    <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                      {LH.map((l) => {
                        const v = analysis.lighthouse?.[l.key] ?? null;
                        return (
                          <div key={l.key}>
                            <div className="flex justify-between text-xs">
                              <span className="text-muted">{l.label}</span>
                              <span className="tabular-nums">{v ?? "–"}</span>
                            </div>
                            <div className="mt-1 h-1.5 rounded-full bg-bg">
                              <div className={`h-full rounded-full ${scoreTone(v)}`} style={{ width: `${v ?? 0}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <ul className="space-y-1.5 text-sm">
                  {analysis.findings.map((f, i) => (
                    <li key={i} className="flex items-start gap-2">
                      {f.level === "kritisch" ? (
                        <WarningCircle size={18} className="mt-0.5 shrink-0 text-rose-600" aria-hidden />
                      ) : f.level === "mittel" ? (
                        <WarningCircle size={18} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
                      ) : (
                        <Info size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                      )}
                      <span>{f.text}</span>
                    </li>
                  ))}
                </ul>
                {(img(analysis.screenshot_desktop) || img(analysis.screenshot_mobile)) && (
                  <div className="grid grid-cols-[1fr_auto] items-start gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {img(analysis.screenshot_desktop) ? <img src={img(analysis.screenshot_desktop)} alt="Bestehende Website Desktop" className="w-full rounded-xl border border-line" /> : <div />}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {img(analysis.screenshot_mobile) && <img src={img(analysis.screenshot_mobile)} alt="Bestehende Website Mobile" className="w-28 rounded-xl border border-line" />}
                  </div>
                )}
                {typeof analysis.checks?.cms === "string" && <p className="text-xs text-muted">System: {analysis.checks.cms}</p>}
              </div>
            )}
          </section>

          {/* Outreach und Antworten */}
          <section className={`${card} p-5`} aria-labelledby="outreach">
            <h2 id="outreach" className="mb-3 text-sm font-semibold">E-Mails und Antworten</h2>
            {!outreach?.length ? (
              <p className="text-sm text-muted">Noch keiner Kampagne zugeordnet. Rechts unter «Zu Kampagne hinzufügen» anschreiben.</p>
            ) : (
              <ul className="space-y-3">
                {outreach.map((o) => {
                  const st = OUTREACH_STATUS[o.status];
                  return (
                    <li key={o.id} className="space-y-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{o.campaigns?.name ?? "Kampagne"}</span>
                        {st && <Badge label={st.label} tone={st.tone} />}
                        {o.is_test && <Badge label="Test" tone="bg-zinc-100 text-zinc-600 ring-zinc-200" />}
                        <span className="text-muted">an {o.email}</span>
                      </div>
                      {o.personalization && <p className="rounded-lg bg-bg p-3 whitespace-pre-wrap text-muted">{o.anrede ? `${o.anrede}\n\n` : ""}{o.personalization}</p>}
                      {o.error && <p className="text-red-700">{o.error}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
            {(replies?.length ?? 0) > 0 && (
              <div className="mt-5 border-t border-line pt-4">
                <h3 className="mb-2 text-sm font-semibold">Antworten</h3>
                <ul className="space-y-3">
                  {replies!.map((r) => {
                    const cat = REPLY_CATEGORIES[r.category];
                    return (
                      <li key={r.id} className="text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          {cat && <Badge label={cat.label} tone={cat.tone} />}
                          <span className="font-medium">{r.subject}</span>
                          <span className="text-muted">{r.received_at ? formatDate(r.received_at) : ""}</span>
                        </div>
                        <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-muted">{r.body_text}</p>
                      </li>
                    );
                  })}
                </ul>
                <Link href="/antworten" className="mt-2 inline-block text-sm text-brand hover:underline">Zu den Antworten</Link>
              </div>
            )}
          </section>

          <section className={`${card} p-5`} aria-labelledby="details">
            <h2 id="details" className="mb-4 text-sm font-semibold">Unternehmen</h2>
            {details.length === 0 ? (
              <p className="text-sm text-muted">Keine weiteren Angaben.</p>
            ) : (
              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                {details.map((d) => (
                  <div key={d.label}>
                    <dt className="text-xs text-muted">{d.label}</dt>
                    <dd className="mt-0.5 text-sm break-words">{d.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {c.beschreibung && <p className="mt-4 text-sm leading-relaxed whitespace-pre-wrap">{c.beschreibung}</p>}
            {extra.length > 0 && (
              <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-4 border-t border-line pt-4 sm:grid-cols-2">
                {extra.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted">{k}</dt>
                    <dd className="mt-0.5 text-sm break-words">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section className={`${card} p-5`} aria-labelledby="notizen">
            <h2 id="notizen" className="mb-3 text-sm font-semibold">Interne Notizen</h2>
            <NotesForm id={c.id} notes={c.notes} save={saveLeadNotes} />
          </section>

          <section className={`${card} p-5`} aria-labelledby="verlauf">
            <h2 id="verlauf" className="mb-3 text-sm font-semibold">Verlauf</h2>
            <ol className="space-y-3">
              {((activity ?? []) as Activity[]).map((a) => (
                <li key={a.id} className="flex gap-3 text-sm">
                  <span className="w-36 shrink-0 text-muted tabular-nums">{formatDate(a.created_at)}</span>
                  <span>
                    {ACTIONS[a.action]?.(a.details) ?? a.action}
                    {a.actor !== "crm" && <span className="text-muted"> · {a.actor}</span>}
                  </span>
                </li>
              ))}
              <li className="flex gap-3 text-sm">
                <span className="w-36 shrink-0 text-muted tabular-nums">{formatDate(c.created_at)}</span>
                <span>Erfasst · Quelle: {c.quelle}</span>
              </li>
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          <section className={`${card} p-5`} aria-labelledby="kampagne">
            <h2 id="kampagne" className="text-sm font-semibold">Zu Kampagne hinzufügen</h2>
            <p className="mt-1 mb-3 text-xs text-muted">Die Firma erhält eine persönliche Mail mit dem Link zu ihrem Entwurf.</p>
            <AddToCampaign companyId={c.id} campaigns={campaigns ?? []} hasEmail={Boolean(c.email)} />
          </section>

          <section className={`${card} p-5`} aria-labelledby="status">
            <h2 id="status" className="text-sm font-semibold">Status im Verkauf</h2>
            <p className="mt-1 mb-3 text-xs text-muted">Wird bei Mails und Antworten automatisch angepasst. Hier können Sie ihn selbst ändern.</p>
            <div className="grid gap-1.5">
              {LEAD_STATUSES.map((st) => {
                const active = st.id === c.status;
                return (
                  <form key={st.id} action={updateLeadStatus}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="status" value={st.id} />
                    <button
                      type="submit"
                      disabled={active}
                      aria-pressed={active}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm transition ${
                        active ? "border-brand bg-brand-soft font-medium text-brand-strong" : "border-line text-ink hover:bg-bg"
                      }`}
                    >
                      <span className="flex flex-col items-start text-left">
                        {st.label}
                        <span className={`text-xs ${active ? "text-brand-strong/80" : "text-muted"}`}>{STATUS_HELP[st.id]}</span>
                      </span>
                      {active && <span className="text-xs">Aktuell</span>}
                    </button>
                  </form>
                );
              })}
            </div>
          </section>

          <section className={`${card} space-y-2 p-5`} aria-label="Aktionen">
            {c.website && (
              <a href={websiteHref(c.website)} target="_blank" rel="noreferrer" className={`${buttonSecondary} w-full`}>
                <ArrowSquareOut size={16} aria-hidden />
                Website öffnen
              </a>
            )}
            {c.email && (
              <a href={`mailto:${c.email}`} className={`${buttonSecondary} w-full`}>
                <EnvelopeSimple size={16} aria-hidden />
                E-Mail schreiben
              </a>
            )}
            {c.telefon && (
              <a href={`tel:${c.telefon.replace(/[^+\d]/g, "")}`} className={`${buttonSecondary} w-full`}>
                <Phone size={16} aria-hidden />
                Anrufen
              </a>
            )}
            <DeleteButton id={c.id} action={deleteLead} label="Lead löschen" confirmText="Diesen Lead endgültig löschen?" />
          </section>
        </aside>
      </div>
    </div>
  );
}
