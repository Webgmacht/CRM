import type { Metadata } from "next";
import Link from "next/link";
import { ArrowsClockwise, Check, Robot, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { requestReplySuggestion, setAutoReply, syncInstantlyNow, updateReply } from "@/app/pipeline-actions";
import { getPageClient } from "@/lib/auth";
import { formatDate } from "@/lib/crm";
import { REPLY_CATEGORIES } from "@/lib/leads";
import { Badge } from "@/components/badge";
import { AutoRefresh } from "@/components/auto-refresh";
import { buttonSecondary, card, input } from "@/components/ui";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Antworten" };

type Reply = {
  id: string;
  received_at: string | null;
  from_email: string | null;
  subject: string | null;
  body_text: string | null;
  category: string;
  suggestion: string | null;
  handled: boolean;
  auto_status: string | null;
  auto_text: string | null;
  auto_reason: string | null;
  company_id: string | null;
  companies: { name: string } | null;
};

const AUTO_STATUS: Record<string, { label: string; tone: string }> = {
  wartet: { label: "Agent schreibt...", tone: "bg-sky-50 text-sky-700 ring-sky-200" },
  gesendet: { label: "Automatisch beantwortet", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  uebersprungen: { label: "Agent: keine Antwort nötig", tone: "bg-zinc-100 text-zinc-600 ring-zinc-200" },
  braucht_mensch: { label: "Agent: bitte Sie übernehmen", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  fehler: { label: "Agent: Senden fehlgeschlagen", tone: "bg-red-50 text-red-700 ring-red-200" },
};

export default async function AntwortenPage({ searchParams }: PageProps<"/antworten">) {
  const params = await searchParams;
  const kategorie = typeof params.kategorie === "string" && REPLY_CATEGORIES[params.kategorie] ? params.kategorie : null;
  const offen = params.alle !== "1";
  const { supabase } = await getPageClient();

  let q = supabase
    .from("replies")
    .select("id, received_at, from_email, subject, body_text, category, suggestion, handled, auto_status, auto_text, auto_reason, company_id, companies(name)")
    .order("received_at", { ascending: false })
    .limit(200);
  if (kategorie) q = q.eq("category", kategorie);
  if (offen) q = q.eq("handled", false);
  const [{ data }, { data: jobs }, { data: setting }] = await Promise.all([
    q,
    supabase.from("jobs").select("id, type, payload").in("type", ["reply_suggestion", "instantly_sync", "auto_reply"]).in("status", ["queued", "running"]),
    supabase.from("crm_settings").select("value").eq("key", "auto_reply").maybeSingle(),
  ]);
  const autoOn = (setting?.value as { enabled?: boolean } | null)?.enabled === true;
  const autoBusy = (jobs ?? []).some((j) => j.type === "auto_reply");
  const replies = (data ?? []) as unknown as Reply[];
  const pendingSuggestions = new Set((jobs ?? []).filter((j) => j.type === "reply_suggestion").map((j) => (j.payload as { reply_id?: string }).reply_id));
  const syncing = (jobs ?? []).some((j) => j.type === "instantly_sync");

  const href = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const merged: Record<string, string | null> = { kategorie, alle: offen ? null : "1", ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/antworten?${s}` : "/antworten";
  };

  return (
    <div className="space-y-6">
      <AutoRefresh active={syncing || autoBusy || pendingSuggestions.size > 0} />
      <PageHeader
        title="Antworten"
        stepsOpen={replies.length === 0 && offen}
        intro="Antworten der Firmen auf Ihre Kampagnen-Mails. Sie werden alle 5 Minuten aus Instantly geholt und automatisch eingeordnet."
        steps={[
          <><strong className="text-ink">Interessiert</strong> zuerst bearbeiten: am besten anrufen, solange das Interesse frisch ist.</>,
          <>Mit «Antwortvorschlag» schreibt Claude einen Entwurf, den Sie in Instantly (Unibox) senden. Oder Sie schalten den Antwort-Agent ein.</>,
          <>Stimmt die Einordnung nicht, ändern Sie die Kategorie und klicken «Speichern».</>,
          <>Erledigte Antworten mit «Erledigt» abhaken: Sie verschwinden aus der Liste der offenen.</>,
        ]}
        actions={
          <form action={syncInstantlyNow}>
            <button type="submit" className={buttonSecondary} disabled={syncing} title="Holt sofort neue Antworten aus Instantly, statt auf den 5-Minuten-Abgleich zu warten">
              <ArrowsClockwise size={16} aria-hidden /> {syncing ? "Gleicht ab..." : "Jetzt abgleichen"}
            </button>
          </form>
        }
      />

      <section className={`${card} flex flex-wrap items-center gap-4 p-5 ${autoOn ? "ring-2 ring-emerald-500/40" : ""}`}>
        <div className={`grid size-10 place-items-center rounded-xl ${autoOn ? "bg-emerald-50 text-emerald-700" : "bg-bg text-muted"}`}>
          <Robot size={22} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            Antwort-Agent {autoOn ? <span className="text-emerald-700">ist eingeschaltet</span> : <span className="text-muted">ist ausgeschaltet</span>}
          </p>
          <p className="text-sm text-muted">
            Beantwortet neue Mails selbständig über Instantly: Fragen zu Paketen, Preisen und Ablauf, Interesse, &laquo;später&raquo;. Bei Abmeldungen,
            Absagen und Abwesenheitsnotizen schreibt er nie. Heikles (Beschwerden, Rabatte, Verträge, Unsicherheit) übergibt er Ihnen mit Vorschlag.
            Höchstens 3 automatische Antworten pro Verlauf.
          </p>
        </div>
        <form action={setAutoReply}>
          <input type="hidden" name="enabled" value={autoOn ? "false" : "true"} />
          <button
            type="submit"
            role="switch"
            aria-checked={autoOn}
            aria-label="Antwort-Agent ein- oder ausschalten"
            className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${autoOn ? "bg-emerald-600" : "bg-line"}`}
          >
            <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${autoOn ? "translate-x-6" : "translate-x-1"}`} />
          </button>
        </form>
      </section>

      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Filter">
        <Link href={href({ kategorie: null })} className={`rounded-full px-3 py-1 ring-1 ring-inset ${!kategorie ? "bg-ink text-white ring-ink" : "ring-line hover:bg-bg"}`}>
          Alle
        </Link>
        {Object.entries(REPLY_CATEGORIES).map(([k, v]) => (
          <Link key={k} href={href({ kategorie: k })} className={`rounded-full px-3 py-1 ring-1 ring-inset ${kategorie === k ? "bg-ink text-white ring-ink" : "ring-line hover:bg-bg"}`}>
            {v.label}
          </Link>
        ))}
        <Link href={href({ alle: offen ? "1" : null })} className="ml-auto px-2 py-1 text-muted hover:text-ink">
          {offen ? "Auch erledigte zeigen" : "Nur offene zeigen"}
        </Link>
      </nav>

      {replies.length === 0 ? (
        <div className={`${card} px-5 py-14 text-center text-sm text-muted`}>
          {offen ? "Keine offenen Antworten. " : "Noch keine Antworten. "}
          Sobald eine Firma auf eine Kampagnen-Mail antwortet, erscheint sie hier.
        </div>
      ) : (
        <ul className="space-y-4">
          {replies.map((r) => {
            const cat = REPLY_CATEGORIES[r.category];
            return (
              <li key={r.id} className={`${card} space-y-3 p-5 ${r.handled ? "opacity-70" : ""}`}>
                <div className="flex flex-wrap items-center gap-3">
                  {cat && <Badge label={cat.label} tone={cat.tone} />}
                  {r.auto_status && AUTO_STATUS[r.auto_status] && <Badge label={AUTO_STATUS[r.auto_status].label} tone={AUTO_STATUS[r.auto_status].tone} />}
                  {r.company_id ? (
                    <Link href={`/leads/${r.company_id}`} className="font-medium hover:text-brand">{r.companies?.name ?? r.from_email}</Link>
                  ) : (
                    <span className="font-medium">{r.from_email}</span>
                  )}
                  <span className="text-sm text-muted">{r.from_email}</span>
                  <span className="ml-auto text-sm text-muted tabular-nums">{r.received_at ? formatDate(r.received_at) : ""}</span>
                </div>
                <p className="text-sm font-medium">{r.subject}</p>
                <details>
                  <summary className="cursor-pointer text-sm text-muted hover:text-ink">Nachricht anzeigen</summary>
                  <p className="mt-2 max-h-80 overflow-auto rounded-lg bg-bg p-3 text-sm whitespace-pre-wrap">{r.body_text}</p>
                </details>
                {r.auto_reason && r.auto_status !== "wartet" && <p className="text-sm text-muted">Agent: {r.auto_reason}</p>}
                {r.auto_text && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-emerald-700">Gesendete Antwort des Agents</p>
                    <p className="max-h-64 overflow-auto rounded-lg bg-emerald-50/60 p-3 text-sm whitespace-pre-wrap">{r.auto_text}</p>
                  </div>
                )}
                {r.suggestion && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted">Antwortvorschlag (in Instantly Unibox kopieren und senden)</p>
                    <textarea readOnly defaultValue={r.suggestion} rows={8} className={`${input} font-sans`} />
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <form action={updateReply} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <select name="category" defaultValue={r.category} className={`${input} w-44 py-1.5`} aria-label="Kategorie">
                      {Object.entries(REPLY_CATEGORIES).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                    <button type="submit" className={`${buttonSecondary} px-3 py-1.5`}>Speichern</button>
                  </form>
                  <form action={requestReplySuggestion}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" disabled={pendingSuggestions.has(r.id)} className={`${buttonSecondary} px-3 py-1.5`}>
                      <Sparkle size={16} aria-hidden /> {pendingSuggestions.has(r.id) ? "Wird geschrieben..." : r.suggestion ? "Neuer Vorschlag" : "Antwortvorschlag"}
                    </button>
                  </form>
                  <form action={updateReply} className="ml-auto">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="handled" value={r.handled ? "false" : "true"} />
                    <button type="submit" className={`${buttonSecondary} px-3 py-1.5`}>
                      <Check size={16} aria-hidden /> {r.handled ? "Wieder öffnen" : "Erledigt"}
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
