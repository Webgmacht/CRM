import type { Metadata } from "next";
import Link from "next/link";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import { getPageClient } from "@/lib/auth";
import { PACKAGES, STATUSES, formatDate, isStatus, type ContactRequest } from "@/lib/crm";
import { StatusBadge } from "@/components/status-badge";
import { buttonSecondary, card, input } from "@/components/ui";

export const metadata: Metadata = { title: "Anfragen" };

type Row = Pick<ContactRequest, "id" | "created_at" | "name" | "email" | "company" | "package" | "status">;

export default async function AnfragenPage({ searchParams }: PageProps<"/anfragen">) {
  const params = await searchParams;
  const status = isStatus(params.status) ? params.status : null;
  // Strip characters that have meaning in PostgREST filter syntax.
  const q = typeof params.q === "string" ? params.q.replace(/[,()%*\\]/g, " ").trim().slice(0, 100) : "";

  const { supabase } = await getPageClient();

  const { data: all } = await supabase.from("contact_requests").select("status");
  const counts = new Map<string, number>();
  (all ?? []).forEach((r) => counts.set(r.status, (counts.get(r.status) ?? 0) + 1));

  let query = supabase
    .from("contact_requests")
    .select("id, created_at, name, email, company, package, status")
    .order("created_at", { ascending: false })
    .limit(500);
  if (status) query = query.eq("status", status);
  if (q) query = query.or(`name.ilike.%${q}%,email.ilike.%${q}%,company.ilike.%${q}%`);
  const { data, error } = await query;
  const rows = (data ?? []) as Row[];

  const tabHref = (s: string | null) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (q) p.set("q", q);
    const str = p.toString();
    return str ? `/anfragen?${str}` : "/anfragen";
  };

  const tabs = [{ id: null, label: "Alle", count: all?.length ?? 0 }, ...STATUSES.map((s) => ({ id: s.id, label: s.label, count: counts.get(s.id) ?? 0 }))];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Anfragen</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted">Firmen, die selbst das Kontaktformular auf webgmacht.ch ausgefüllt haben (getrennt von den Leads der Akquise). Klicken Sie auf eine Anfrage, um Details zu sehen und den Stand von «Neu» bis «Gewonnen» nachzuführen.</p>
        </div>
        <form action="/anfragen" className="flex w-full gap-2 sm:w-auto">
          {status && <input type="hidden" name="status" value={status} />}
          <label htmlFor="q" className="sr-only">
            Suchen
          </label>
          <input id="q" name="q" defaultValue={q} placeholder="Name, E-Mail oder Firma" className={`${input} sm:w-64`} />
          <button type="submit" className={buttonSecondary} aria-label="Suchen">
            <MagnifyingGlass size={16} aria-hidden />
          </button>
        </form>
      </div>

      <nav aria-label="Status-Filter" className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t) => {
          const active = t.id === status;
          return (
            <Link
              key={t.label}
              href={tabHref(t.id)}
              aria-current={active ? "page" : undefined}
              className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                active ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {t.label}
              <span className="rounded-full bg-bg px-1.5 text-xs tabular-nums text-muted">{t.count}</span>
            </Link>
          );
        })}
      </nav>

      {error ? (
        <p className="text-sm text-red-700">Anfragen konnten nicht geladen werden: {error.message}</p>
      ) : rows.length === 0 ? (
        <div className={`${card} px-5 py-14 text-center`}>
          <p className="font-medium">Keine Anfragen gefunden</p>
          <p className="mt-1 text-sm text-muted">
            {q || status ? "Passen Sie Suche oder Filter an." : "Neue Anfragen aus dem Kontaktformular erscheinen hier."}
          </p>
          {(q || status) && (
            <Link href="/anfragen" className={`${buttonSecondary} mt-4`}>
              Filter zurücksetzen
            </Link>
          )}
        </div>
      ) : (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">Kontakt</th>
                <th scope="col" className="px-5 py-3 font-medium">Paket</th>
                <th scope="col" className="px-5 py-3 font-medium">Status</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Eingang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className="group relative hover:bg-bg">
                  <td className="px-5 py-3.5">
                    <Link href={`/anfragen/${r.id}`} className="font-medium text-ink after:absolute after:inset-0">
                      {r.name}
                    </Link>
                    <p className="text-muted">{r.company ? `${r.company}, ${r.email}` : r.email}</p>
                  </td>
                  <td className="px-5 py-3.5 text-muted">{r.package ? PACKAGES[r.package]?.label : "Kein Paket"}</td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-5 py-3.5 text-right text-muted tabular-nums">{formatDate(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
