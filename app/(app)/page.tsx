import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { requireCrmUser } from "@/lib/auth";
import { PACKAGES, STATUSES, formatChf, formatDate, type ContactRequest } from "@/lib/crm";
import { StatusBadge } from "@/components/status-badge";
import { card } from "@/components/ui";

export const metadata: Metadata = { title: "Übersicht" };

type Row = Pick<ContactRequest, "id" | "created_at" | "name" | "company" | "package" | "status">;

const OPEN = new Set(["neu", "kontaktiert", "offerte"]);
const value = (r: Row) => (r.package ? (PACKAGES[r.package]?.price ?? 0) : 0);

export default async function OverviewPage() {
  const { supabase } = await requireCrmUser();
  const { data, error } = await supabase
    .from("contact_requests")
    .select("id, created_at, name, company, package, status")
    .order("created_at", { ascending: false });

  if (error) {
    return <p className="text-sm text-red-700">Anfragen konnten nicht geladen werden: {error.message}</p>;
  }

  const rows = (data ?? []) as Row[];

  // Akquise-Trichter (Leads → Analyse → Entwurf → Outreach → Antworten)
  const count = async (build: (q: ReturnType<typeof base>) => ReturnType<typeof base>) => (await build(base())).count ?? 0;
  const base = () => supabase.from("companies").select("id", { count: "exact", head: true });
  const [leads, analysiert, entwuerfe, outreach, interessiert, antworten] = await Promise.all([
    count((q) => q),
    count((q) => q.not("analyzed_at", "is", null)),
    count((q) => q.not("preview_url", "is", null)),
    count((q) => q.in("outreach_status", ["uebertragen", "gesendet", "geantwortet", "interessiert", "abgemeldet"])),
    count((q) => q.eq("status", "interessiert")),
    supabase.from("replies").select("id", { count: "exact", head: true }).eq("handled", false).then((r) => r.count ?? 0),
  ]);
  const funnel = [
    { label: "Leads", value: leads, href: "/leads" },
    { label: "Analysiert", value: analysiert, href: "/leads?potenzial=hoch" },
    { label: "Mit Entwurf", value: entwuerfe, href: "/leads?entwurf=ja" },
    { label: "In Kampagnen", value: outreach, href: "/kampagnen" },
    { label: "Offene Antworten", value: antworten, href: "/antworten" },
    { label: "Interessiert", value: interessiert, href: "/leads?status=interessiert" },
  ];
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const stats = [
    { label: "Neue Anfragen", value: String(rows.filter((r) => r.status === "neu").length), href: "/anfragen?status=neu" },
    {
      label: "Offene Pipeline",
      value: formatChf(rows.filter((r) => OPEN.has(r.status)).reduce((s, r) => s + value(r), 0)),
      href: "/anfragen",
    },
    {
      label: "Gewonnen",
      value: formatChf(rows.filter((r) => r.status === "gewonnen").reduce((s, r) => s + value(r), 0)),
      href: "/anfragen?status=gewonnen",
    },
    {
      label: "Anfragen diesen Monat",
      value: String(rows.filter((r) => new Date(r.created_at) >= monthStart).length),
      href: "/anfragen",
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Übersicht</h1>
        <p className="mt-1 text-sm text-muted">Akquise-Pipeline und Anfragen aus dem Kontaktformular auf webgmacht.ch.</p>
      </div>

      <section aria-labelledby="akquise">
        <h2 id="akquise" className="mb-3 text-sm font-semibold text-ink">Akquise</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {funnel.map((f) => (
            <Link key={f.label} href={f.href} className={`${card} p-4 transition hover:border-brand/40`}>
              <p className="text-xs text-muted">{f.label}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{f.value}</p>
            </Link>
          ))}
        </div>
      </section>

      <h2 className="-mb-5 text-sm font-semibold text-ink">Anfragen über die Website</h2>
      <section aria-label="Kennzahlen" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className={`${card} p-5 transition hover:border-brand/40`}>
            <p className="text-sm text-muted">{s.label}</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{s.value}</p>
          </Link>
        ))}
      </section>

      <section aria-labelledby="pipeline">
        <h2 id="pipeline" className="mb-3 text-sm font-semibold text-ink">
          Pipeline
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {STATUSES.map((s) => {
            const items = rows.filter((r) => r.status === s.id);
            return (
              <div key={s.id} className={`${card} flex flex-col p-4`}>
                <div className="flex items-center justify-between">
                  <StatusBadge status={s.id} />
                  <span className="text-sm font-semibold tabular-nums text-muted">{items.length}</span>
                </div>
                <ul className="mt-3 space-y-1.5">
                  {items.slice(0, 4).map((r) => (
                    <li key={r.id}>
                      <Link
                        href={`/anfragen/${r.id}`}
                        className="block truncate rounded-md px-2 py-1 text-sm text-ink hover:bg-bg"
                      >
                        {r.company || r.name}
                      </Link>
                    </li>
                  ))}
                  {items.length === 0 && <li className="px-2 py-1 text-sm text-muted">Keine</li>}
                </ul>
                {items.length > 4 && (
                  <Link href={`/anfragen?status=${s.id}`} className="mt-2 px-2 text-xs font-medium text-brand">
                    Alle {items.length} anzeigen
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="neueste" className={card}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="neueste" className="text-sm font-semibold">
            Neueste Anfragen
          </h2>
          <Link href="/anfragen" className="inline-flex items-center gap-1 text-sm font-medium text-brand">
            Alle Anfragen <ArrowRight size={14} weight="bold" aria-hidden />
          </Link>
        </div>
        {rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">
            Noch keine Anfragen. Sobald jemand das Kontaktformular ausfüllt, erscheint die Anfrage hier.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.slice(0, 5).map((r) => (
              <li key={r.id}>
                <Link
                  href={`/anfragen/${r.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-bg"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {r.name}
                    {r.company && <span className="font-normal text-muted"> · {r.company}</span>}
                  </span>
                  <span className="text-sm text-muted">{r.package ? PACKAGES[r.package]?.label : "Kein Paket"}</span>
                  <StatusBadge status={r.status} />
                  <span className="w-36 text-right text-sm text-muted tabular-nums">{formatDate(r.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
