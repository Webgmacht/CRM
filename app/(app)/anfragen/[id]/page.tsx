import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, EnvelopeSimple } from "@phosphor-icons/react/dist/ssr";
import { updateStatus } from "@/app/actions";
import { getPageClient } from "@/lib/auth";
import { PACKAGES, STATUSES, formatChf, formatDate, type ContactRequest } from "@/lib/crm";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/badge";
import { NotesForm } from "@/components/notes-form";
import { DeleteButton } from "@/components/delete-button";
import { buttonPrimary, card } from "@/components/ui";

export const metadata: Metadata = { title: "Anfrage" };

export default async function AnfragePage({ params }: PageProps<"/anfragen/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { supabase } = await getPageClient();
  const { data } = await supabase.from("contact_requests").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const r = data as ContactRequest;
  const pkg = r.package ? PACKAGES[r.package] : null;

  const mailto = `mailto:${r.email}?subject=${encodeURIComponent("Ihre Anfrage bei webgmacht.ch")}&body=${encodeURIComponent(
    `Guten Tag ${r.name}\n\nVielen Dank für Ihre Anfrage.\n\n`,
  )}`;

  const details = [
    { label: "E-Mail", value: <a href={`mailto:${r.email}`} className="text-brand hover:underline">{r.email}</a> },
    { label: "Firma", value: r.company || "Keine Angabe" },
    { label: "Paket", value: pkg ? `${pkg.label} (${formatChf(pkg.price)})` : "Noch unsicher" },
    { label: "Eingang", value: formatDate(r.created_at) },
    { label: "Zuletzt geändert", value: formatDate(r.updated_at) },
  ];

  return (
    <div className="space-y-6">
      <Link href="/anfragen" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={14} aria-hidden />
        Alle Anfragen
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{r.name}</h1>
        <StatusBadge status={r.status} />
        {r.source === "entwurf" && <Badge label="Aus Entwurf" tone="bg-blue-50 text-blue-700 ring-blue-200" />}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <section className={`${card} p-5`} aria-labelledby="details">
            <h2 id="details" className="mb-4 text-sm font-semibold">
              Kontakt
            </h2>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              {details.map((d) => (
                <div key={d.label}>
                  <dt className="text-xs text-muted">{d.label}</dt>
                  <dd className="mt-0.5 text-sm">{d.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className={`${card} p-5`} aria-labelledby="nachricht">
            <h2 id="nachricht" className="mb-3 text-sm font-semibold">
              Nachricht
            </h2>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{r.message}</p>
          </section>

          <section className={`${card} p-5`} aria-labelledby="notizen">
            <h2 id="notizen" className="mb-3 text-sm font-semibold">
              Interne Notizen
            </h2>
            <NotesForm id={r.id} notes={r.notes} />
          </section>
        </div>

        <aside className="space-y-6">
          <section className={`${card} p-5`} aria-labelledby="status">
            <h2 id="status" className="mb-3 text-sm font-semibold">
              Status
            </h2>
            <div className="grid gap-1.5">
              {STATUSES.map((s) => {
                const active = s.id === r.status;
                return (
                  <form key={s.id} action={updateStatus}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="status" value={s.id} />
                    <button
                      type="submit"
                      disabled={active}
                      aria-pressed={active}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm transition ${
                        active
                          ? "border-brand bg-brand-soft font-medium text-brand-strong"
                          : "border-line text-ink hover:bg-bg"
                      }`}
                    >
                      {s.label}
                      {active && <span className="text-xs">Aktuell</span>}
                    </button>
                  </form>
                );
              })}
            </div>
          </section>

          <section className={`${card} space-y-2 p-5`} aria-label="Aktionen">
            <a href={mailto} className={`${buttonPrimary} w-full`}>
              <EnvelopeSimple size={16} aria-hidden />
              Per E-Mail antworten
            </a>
            <DeleteButton id={r.id} />
          </section>
        </aside>
      </div>
    </div>
  );
}
