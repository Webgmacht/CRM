import type { Metadata } from "next";
import Link from "next/link";
import { getPageClient } from "@/lib/auth";
import { ORDER_STATUSES, PACKAGES, formatChf, formatDate, isOrderStatus, orderStatusInfo, type Order } from "@/lib/crm";
import { Badge } from "@/components/badge";
import { buttonSecondary, card } from "@/components/ui";
import { InfoTip } from "@/components/page-header";

export const metadata: Metadata = { title: "Aufträge" };

type Row = Pick<Order, "id" | "created_at" | "name" | "email" | "company" | "package" | "price_chf" | "status" | "invoice_sent_at" | "paid_at" | "is_test" | "notify_error">;

export default async function AuftraegePage({ searchParams }: PageProps<"/auftraege">) {
  const params = await searchParams;
  const status = isOrderStatus(params.status) ? params.status : null;
  const { supabase } = await getPageClient();

  const { data: all } = await supabase.from("orders").select("status");
  const counts = new Map<string, number>();
  (all ?? []).forEach((r) => counts.set(r.status, (counts.get(r.status) ?? 0) + 1));

  let query = supabase
    .from("orders")
    .select("id, created_at, name, email, company, package, price_chf, status, invoice_sent_at, paid_at, is_test, notify_error")
    .order("created_at", { ascending: false })
    .limit(500);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  const rows = (data ?? []) as Row[];

  const tabs = [{ id: null, label: "Alle", count: all?.length ?? 0 }, ...ORDER_STATUSES.map((s) => ({ id: s.id, label: s.label, count: counts.get(s.id) ?? 0 }))];

  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
        Aufträge
        <InfoTip align="left" wide>
          Firmen, die direkt im Entwurf beauftragt haben. Ablauf: Rechnung senden, Website bauen, zur Freigabe senden, Kunde gibt auf seiner Auftragsseite frei,
          aufschalten. Bestätigung, Freigabe-Link und «online»-Mail schickt der Worker automatisch im Mail-Verlauf der Kampagne.
        </InfoTip>
      </h1>

      <nav aria-label="Status-Filter" className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t) => {
          const active = t.id === status;
          return (
            <Link
              key={t.label}
              href={t.id ? `/auftraege?status=${t.id}` : "/auftraege"}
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
        <p className="text-sm text-red-700">Aufträge konnten nicht geladen werden: {error.message}</p>
      ) : rows.length === 0 ? (
        <div className={`${card} px-5 py-14 text-center`}>
          <p className="font-medium">Noch keine Aufträge</p>
          <p className="mt-1 text-sm text-muted">Sobald eine Firma im Entwurf auf «Jetzt beauftragen» klickt, erscheint sie hier.</p>
          {status && (
            <Link href="/auftraege" className={`${buttonSecondary} mt-4`}>
              Filter zurücksetzen
            </Link>
          )}
        </div>
      ) : (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">Firma</th>
                <th scope="col" className="px-5 py-3 font-medium">Paket</th>
                <th scope="col" className="px-5 py-3 font-medium">Status</th>
                <th scope="col" className="px-5 py-3 font-medium">Rechnung</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Eingang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const s = orderStatusInfo(r.status);
                return (
                  <tr key={r.id} className="group relative hover:bg-bg">
                    <td className="px-5 py-3.5">
                      <Link href={`/auftraege/${r.id}`} className="font-medium text-ink after:absolute after:inset-0">
                        {r.company}
                      </Link>
                      {r.is_test && <Badge label="Test" tone="ml-2 bg-amber-50 text-amber-800 ring-amber-200" />}
                      {r.notify_error && <Badge label="Mail prüfen" tone="ml-2 bg-red-50 text-red-700 ring-red-200" />}
                      <p className="text-muted">
                        {r.name}, {r.email}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-muted">
                      {PACKAGES[r.package]?.label ?? r.package} · {formatChf(r.price_chf)}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge label={s.label} tone={s.tone} />
                    </td>
                    <td className="px-5 py-3.5 text-muted">{r.paid_at ? "Bezahlt" : r.invoice_sent_at ? "Versendet" : <span className="font-medium text-red-700">Offen</span>}</td>
                    <td className="px-5 py-3.5 text-right text-muted tabular-nums">{formatDate(r.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
