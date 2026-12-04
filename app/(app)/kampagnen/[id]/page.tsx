import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowsClockwise, CheckCircle, Circle, Pause, Play } from "@phosphor-icons/react/dist/ssr";
import { campaignAction } from "@/app/pipeline-actions";
import { getPageClient } from "@/lib/auth";
import { formatDate } from "@/lib/crm";
import { JOB_STATUSES, OUTREACH_STATUS, campaignTone, type Campaign } from "@/lib/leads";
import { Badge } from "@/components/badge";
import { AutoRefresh } from "@/components/auto-refresh";
import { buttonPrimary, buttonSecondary, card } from "@/components/ui";

export const metadata: Metadata = { title: "Kampagne" };

export default async function KampagnePage({ params }: PageProps<"/kampagnen/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await getPageClient();
  const [{ data }, { data: outreach }, { data: jobs }] = await Promise.all([
    supabase.from("campaigns").select("*").eq("id", id).maybeSingle(),
    supabase.from("outreach").select("id, email, status, is_test, error, pushed_at, company_id, companies(name)").eq("campaign_id", id).order("created_at", { ascending: false }),
    supabase
      .from("jobs")
      .select("id, type, status, progress, error, created_at")
      .in("type", ["instantly_campaign", "push_instantly", "instantly_sync", "write_outreach"])
      .contains("payload", { campaign_id: id })
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  if (!data) notFound();
  const c = data as Campaign;
  const open = (jobs ?? []).some((j) => j.status === "queued" || j.status === "running");
  const stats = [
    ["Leads", c.stats?.leads],
    ["Kontaktiert", c.stats?.kontaktiert],
    ["Gesendet", c.stats?.gesendet],
    ["Antworten", c.stats?.antworten],
    ["Bounces", c.stats?.bounces],
    ["Abmeldungen", c.stats?.abmeldungen],
  ];
  const action = (name: string, label: string, Icon: typeof Play, primary = false) => (
    <form action={campaignAction}>
      <input type="hidden" name="id" value={c.id} />
      <input type="hidden" name="action" value={name} />
      <button type="submit" disabled={!c.instantly_id || open} className={primary ? buttonPrimary : buttonSecondary}>
        <Icon size={16} aria-hidden /> {label}
      </button>
    </form>
  );

  return (
    <div className="space-y-6">
      <AutoRefresh active={open} />
      <Link href="/kampagnen" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={14} aria-hidden /> Alle Kampagnen
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{c.name}</h1>
        <Badge label={c.status} tone={campaignTone(c.status)} />
        {c.is_test && <Badge label="Test" tone="bg-zinc-100 text-zinc-600 ring-zinc-200" />}
      </div>

      {(() => {
        const n = outreach?.length ?? 0;
        const checklist = [
          { ok: Boolean(c.instantly_id), text: c.instantly_id ? "In Instantly angelegt" : "Wird in Instantly angelegt..." },
          {
            ok: n > 0,
            text: n > 0 ? `${n} Leads in der Kampagne` : (
              <>
                Leads hinzufügen: unter <Link href="/leads?entwurf=ja" className="text-brand hover:underline">Leads</Link> auswählen und «Zu Kampagne»
              </>
            ),
          },
          { ok: c.status === "aktiv" || c.status === "abgeschlossen", text: c.status === "aktiv" ? "Läuft: Mails werden verschickt" : "Starten, damit Mails verschickt werden" },
          { ok: Number(c.stats?.antworten ?? 0) > 0, text: <>Antworten erscheinen unter <Link href="/antworten" className="text-brand hover:underline">Antworten</Link></> },
        ];
        return (
          <ol className={`${card} grid gap-3 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4`} aria-label="Fortschritt">
            {checklist.map((st, i) => (
              <li key={i} className="flex items-start gap-2">
                {st.ok ? <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /> : <Circle size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />}
                <span className={st.ok ? "text-ink" : "text-muted"}>{st.text}</span>
              </li>
            ))}
          </ol>
        );
      })()}

      <div className="flex flex-wrap items-center gap-2">
        {c.status === "aktiv" ? action("pause", "Pausieren", Pause) : action("activate", "Starten", Play, true)}
        {action("sync", "Jetzt abgleichen", ArrowsClockwise)}
        {(outreach ?? []).some((o) => o.status === "vorbereitet") && action("push", "Vorbereitete übertragen", ArrowsClockwise)}
        <span className="text-xs text-muted">
          {c.status === "aktiv" ? "Pausieren stoppt den Versand sofort, Fortsetzen jederzeit möglich." : "Starten schickt die Mails nach Zeitplan (Mo–Fr, 8–17 Uhr)."} «Abgleichen» holt den neuesten Stand aus Instantly.
        </span>
      </div>

      {(jobs ?? []).length > 0 && (
        <ul className={`${card} divide-y divide-line text-sm`}>
          {jobs!.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <Badge label={JOB_STATUSES[j.status as keyof typeof JOB_STATUSES]?.label ?? j.status} tone={JOB_STATUSES[j.status as keyof typeof JOB_STATUSES]?.tone ?? ""} />
              <span className="text-muted">{j.error ?? j.progress ?? ""}</span>
              <span className="ml-auto text-xs text-muted tabular-nums">{formatDate(j.created_at)}</span>
            </li>
          ))}
        </ul>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Kennzahlen">
        {stats.map(([label, v]) => (
          <div key={label as string} className={`${card} p-4`}>
            <p className="text-xs text-muted">{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{v ?? "–"}</p>
          </div>
        ))}
      </section>
      {c.stats?.stand && <p className="text-xs text-muted">Stand Instantly: {formatDate(String(c.stats.stand))}</p>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className={`${card} overflow-x-auto`} aria-labelledby="empfaenger">
          <h2 id="empfaenger" className="border-b border-line px-5 py-4 text-sm font-semibold">Empfänger ({outreach?.length ?? 0})</h2>
          {!outreach?.length ? (
            <p className="px-5 py-8 text-sm text-muted">Noch keine Leads. Wählen Sie in der Leads-Liste Leads aus und klicken Sie «Zu Kampagne».</p>
          ) : (
            <table className="w-full text-left text-sm">
              <tbody className="divide-y divide-line">
                {outreach.map((o) => {
                  const st = OUTREACH_STATUS[o.status];
                  const company = o.companies as unknown as { name: string } | null;
                  return (
                    <tr key={o.id}>
                      <td className="px-5 py-3">
                        <Link href={`/leads/${o.company_id}`} className="font-medium hover:text-brand">{company?.name ?? "Lead"}</Link>
                        <p className="text-muted">{o.email}{o.is_test ? " (Test)" : ""}</p>
                        {o.error && <p className="text-red-700">{o.error}</p>}
                      </td>
                      <td className="px-5 py-3 text-right">{st && <Badge label={st.label} tone={st.tone} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
        <section className={`${card} space-y-3 p-5`} aria-labelledby="text">
          <h2 id="text" className="text-sm font-semibold">Mailtext</h2>
          <p className="text-sm"><span className="text-muted">Betreff:</span> {c.subject}</p>
          <pre className="rounded-lg bg-bg p-3 font-sans text-sm whitespace-pre-wrap">{c.body}</pre>
          {c.followup_body && (
            <>
              <h3 className="pt-2 text-sm font-semibold">Nachfass-Mail</h3>
              <pre className="rounded-lg bg-bg p-3 font-sans text-sm whitespace-pre-wrap">{c.followup_body}</pre>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
