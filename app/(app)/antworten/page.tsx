import type { Metadata } from "next";
import Link from "next/link";
import { ArrowsClockwise, Check, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { requestReplySuggestion, syncInstantlyNow, updateReply } from "@/app/pipeline-actions";
import { requireCrmUser } from "@/lib/auth";
import { formatDate } from "@/lib/crm";
import { REPLY_CATEGORIES } from "@/lib/leads";
import { Badge } from "@/components/badge";
import { AutoRefresh } from "@/components/auto-refresh";
import { buttonSecondary, card, input } from "@/components/ui";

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
  company_id: string | null;
  companies: { name: string } | null;
};

export default async function AntwortenPage({ searchParams }: PageProps<"/antworten">) {
  const params = await searchParams;
  const kategorie = typeof params.kategorie === "string" && REPLY_CATEGORIES[params.kategorie] ? params.kategorie : null;
  const offen = params.alle !== "1";
  const { supabase } = await requireCrmUser();

  let q = supabase
    .from("replies")
    .select("id, received_at, from_email, subject, body_text, category, suggestion, handled, company_id, companies(name)")
    .order("received_at", { ascending: false })
    .limit(200);
  if (kategorie) q = q.eq("category", kategorie);
  if (offen) q = q.eq("handled", false);
  const [{ data }, { data: jobs }] = await Promise.all([
    q,
    supabase.from("jobs").select("id, type, payload").in("type", ["reply_suggestion", "instantly_sync"]).in("status", ["queued", "running"]),
  ]);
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
      <AutoRefresh active={syncing || pendingSuggestions.size > 0} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Antworten</h1>
          <p className="mt-1 text-sm text-muted">Antworten auf Kampagnen-Mails. Der Worker gleicht alle 5 Minuten mit Instantly ab.</p>
        </div>
        <form action={syncInstantlyNow}>
          <button type="submit" className={buttonSecondary} disabled={syncing}>
            <ArrowsClockwise size={16} aria-hidden /> {syncing ? "Gleicht ab..." : "Jetzt abgleichen"}
          </button>
        </form>
      </div>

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
        <div className={`${card} px-5 py-14 text-center text-sm text-muted`}>Keine Antworten{offen ? " offen" : ""}.</div>
      ) : (
        <ul className="space-y-4">
          {replies.map((r) => {
            const cat = REPLY_CATEGORIES[r.category];
            return (
              <li key={r.id} className={`${card} space-y-3 p-5 ${r.handled ? "opacity-70" : ""}`}>
                <div className="flex flex-wrap items-center gap-3">
                  {cat && <Badge label={cat.label} tone={cat.tone} />}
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
