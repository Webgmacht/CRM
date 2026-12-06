import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowSquareOut, EnvelopeSimple } from "@phosphor-icons/react/dist/ssr";
import { getPageClient } from "@/lib/auth";
import { ORDER_STATUSES, PACKAGES, formatChf, formatDate, orderStatusInfo, orderStatusUrl, type Order } from "@/lib/crm";
import { renotifyOrder, saveOrderNotes, toggleOrderDate } from "@/app/order-actions";
import { Badge } from "@/components/badge";
import { NotesForm } from "@/components/notes-form";
import { OrderStatusForm } from "@/components/order-status-form";
import { buttonSecondary, card } from "@/components/ui";

export const metadata: Metadata = { title: "Auftrag" };

export default async function AuftragPage({ params }: PageProps<"/auftraege/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await getPageClient();
  const { data } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const o = data as Order;
  const s = orderStatusInfo(o.status);
  const previewUrl = o.preview_slug ? `https://preview.webgmacht.ch/${o.preview_slug}/` : null;
  const statusLink = orderStatusUrl(o.token);
  const current = ORDER_STATUSES.findIndex((x) => x.id === o.status);

  const mailto = `mailto:${o.email}?subject=${encodeURIComponent(`Ihr Auftrag bei webgmacht.ch`)}&body=${encodeURIComponent(
    `Guten Tag ${o.name}\n\nDen aktuellen Stand Ihres Auftrags sehen Sie hier:\n${statusLink}\n\nFreundliche Grüsse\nIhr Team von webgmacht.ch`,
  )}`;

  const details = [
    { label: "Kontakt", value: `${o.name}, ${o.email}` },
    { label: "Paket", value: `${PACKAGES[o.package]?.label ?? o.package} · ${formatChf(o.price_chf)}` },
    { label: "Rechnungsadresse", value: `${o.company}, ${o.street}, ${o.postal_code} ${o.city}` },
    { label: "Eingang", value: formatDate(o.created_at) },
  ];

  const dateToggle = (field: "invoice_sent_at" | "paid_at", label: string, value: string | null) => (
    <form action={toggleOrderDate} className="flex items-center justify-between gap-3 text-sm">
      <input type="hidden" name="id" value={o.id} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="on" value={value ? "0" : "1"} />
      <span>
        {label}
        <span className="block text-xs text-muted">{value ? formatDate(value) : "noch nicht"}</span>
      </span>
      <button type="submit" className={buttonSecondary}>
        {value ? "Zurücksetzen" : "Erledigt"}
      </button>
    </form>
  );

  return (
    <div className="space-y-6">
      <Link href="/auftraege" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={14} aria-hidden />
        Alle Aufträge
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{o.company}</h1>
        <Badge label={s.label} tone={s.tone} />
        {o.is_test && <Badge label="Test" tone="bg-amber-50 text-amber-800 ring-amber-200" />}
        {o.company_id && (
          <Link href={`/leads/${o.company_id}`} className="text-sm text-brand hover:underline">
            Zum Lead
          </Link>
        )}
      </div>

      <ol className="flex flex-wrap gap-2 text-xs" aria-label="Ablauf">
        {ORDER_STATUSES.filter((x) => x.id !== "storniert").map((x, i) => (
          <li
            key={x.id}
            className={`rounded-full px-3 py-1 ring-1 ring-inset ${
              x.id === o.status ? "bg-brand text-white ring-brand" : i < current && o.status !== "storniert" ? "bg-brand-soft text-brand-strong ring-brand/30" : "text-muted ring-line"
            }`}
          >
            {i + 1}. {x.label}
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          {o.notify_error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p className="font-medium">Kunde wurde nicht automatisch informiert</p>
              <p className="mt-1">{o.notify_error}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={mailto} className={buttonSecondary}>
                  <EnvelopeSimple size={16} aria-hidden /> Mail selbst senden
                </a>
                <form action={renotifyOrder}>
                  <input type="hidden" name="id" value={o.id} />
                  <button type="submit" className={buttonSecondary}>
                    Erneut versuchen
                  </button>
                </form>
              </div>
            </div>
          )}

          <section className={`${card} p-5`} aria-labelledby="details">
            <h2 id="details" className="mb-4 text-sm font-semibold">
              Auftrag
            </h2>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              {details.map((d) => (
                <div key={d.label}>
                  <dt className="text-xs text-muted">{d.label}</dt>
                  <dd className="mt-0.5 text-sm">{d.value}</dd>
                </div>
              ))}
            </dl>
            {o.message && (
              <div className="mt-5">
                <p className="text-xs text-muted">Wünsche zum Entwurf</p>
                <p className="mt-1 text-sm whitespace-pre-wrap">{o.message}</p>
              </div>
            )}
            {o.change_request && (
              <div className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                <p className="text-xs font-medium">Änderungswünsche bei der Freigabe ({o.change_requested_at ? formatDate(o.change_requested_at) : ""})</p>
                <p className="mt-1 whitespace-pre-wrap">{o.change_request}</p>
              </div>
            )}
            {o.approved_at && <p className="mt-5 text-sm text-emerald-700">Vom Kunden freigegeben am {formatDate(o.approved_at)}</p>}
            <div className="mt-5 flex flex-wrap gap-2">
              <a href={statusLink} target="_blank" rel="noopener" className={buttonSecondary}>
                Auftragsseite des Kunden <ArrowSquareOut size={14} aria-hidden />
              </a>
              {previewUrl && (
                <a href={previewUrl} target="_blank" rel="noopener" className={buttonSecondary}>
                  Entwurf <ArrowSquareOut size={14} aria-hidden />
                </a>
              )}
              {o.review_url && (
                <a href={o.review_url} target="_blank" rel="noopener" className={buttonSecondary}>
                  Fertige Website <ArrowSquareOut size={14} aria-hidden />
                </a>
              )}
              {o.live_url && (
                <a href={o.live_url} target="_blank" rel="noopener" className={buttonSecondary}>
                  Online <ArrowSquareOut size={14} aria-hidden />
                </a>
              )}
            </div>
          </section>

          <section className={`${card} p-5`} aria-labelledby="notizen">
            <h2 id="notizen" className="mb-3 text-sm font-semibold">
              Interne Notizen
            </h2>
            <NotesForm id={o.id} notes={o.notes} save={saveOrderNotes} />
          </section>
        </div>

        <aside className="space-y-6">
          <section className={`${card} p-5`} aria-labelledby="weiter">
            <h2 id="weiter" className="text-sm font-semibold">
              Nächster Schritt
            </h2>
            {s.hint && <p className="mt-1 mb-4 text-sm text-muted">{s.hint}</p>}
            <OrderStatusForm id={o.id} status={o.status} previewUrl={previewUrl} reviewUrl={o.review_url} />
          </section>

          <section className={`${card} space-y-4 p-5`} aria-labelledby="rechnung">
            <h2 id="rechnung" className="text-sm font-semibold">
              Rechnung über {formatChf(o.price_chf)}
            </h2>
            {dateToggle("invoice_sent_at", "Rechnung versendet", o.invoice_sent_at)}
            {dateToggle("paid_at", "Bezahlt", o.paid_at)}
          </section>

          <section className={`${card} p-5 text-sm`} aria-labelledby="mails">
            <h2 id="mails" className="mb-2 text-sm font-semibold">
              Mails an den Kunden
            </h2>
            <p className="text-muted">
              Automatisch im Mail-Verlauf der Kampagne: Auftragsbestätigung, «bereit zur Freigabe», «online». Zuletzt gesendet:{" "}
              <span className="text-ink">{o.notified_status ? orderStatusInfo(o.notified_status).label : "noch keine"}</span>
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
