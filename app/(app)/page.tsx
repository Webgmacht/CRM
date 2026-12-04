import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChatsCircle, CheckCircle, MagicWand, MagnifyingGlass, PaperPlaneTilt } from "@phosphor-icons/react/dist/ssr";
import { getPageClient } from "@/lib/auth";
import { PACKAGES, STATUSES, formatChf, formatDate, type ContactRequest } from "@/lib/crm";
import { StatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/components/page-header";
import { buttonPrimary, buttonSecondary, card } from "@/components/ui";
import { WORKER_ONLINE_MS } from "@/lib/leads";

const isOnline = (lastSeen?: string) => Boolean(lastSeen && Date.now() - Date.parse(lastSeen) < WORKER_ONLINE_MS);

export const metadata: Metadata = { title: "Übersicht" };

type Row = Pick<ContactRequest, "id" | "created_at" | "name" | "company" | "package" | "status">;

const OPEN = new Set(["neu", "kontaktiert", "offerte"]);
const value = (r: Row) => (r.package ? (PACKAGES[r.package]?.price ?? 0) : 0);

export default async function OverviewPage() {
  const { supabase } = await getPageClient();
  // Eine Runde zur Datenbank: Anfragen und alle Zähler parallel
  const [{ data, error }, { data: counts }, { data: workers }, { count: running }] = await Promise.all([
    supabase.from("contact_requests").select("id, created_at, name, company, package, status").order("created_at", { ascending: false }),
    supabase.rpc("crm_counts"),
    supabase.from("workers").select("last_seen").order("last_seen", { ascending: false }).limit(1),
    supabase.from("jobs").select("id", { count: "exact", head: true }).in("status", ["queued", "running"]),
  ]);
  const online = isOnline(workers?.[0]?.last_seen);

  if (error) {
    return <p className="text-sm text-red-700">Anfragen konnten nicht geladen werden: {error.message}</p>;
  }

  const rows = (data ?? []) as Row[];
  const k = (counts ?? {}) as Record<string, number>;
  const [leads, analysiert, entwuerfe, outreach, interessiert, antworten] = [k.leads, k.analysiert, k.entwuerfe, k.outreach, k.interessiert, k.offene_antworten].map((v) => v ?? 0);
  const steps = [
    {
      icon: MagnifyingGlass,
      title: "Leads finden",
      text: "Branche und Kantone wählen: Agents suchen passende Firmen im Web. Oder eine Liste als CSV importieren.",
      metric: `${leads} Leads`,
      done: leads > 0,
      cta: { href: "/agents", label: "Lead-Suche starten" },
    },
    {
      icon: MagicWand,
      title: "Analysieren und Entwurf",
      text: "Leads auswählen: Die bestehende Website wird bewertet, und für jede Firma entsteht ein individueller Website-Entwurf.",
      metric: `${analysiert} analysiert · ${entwuerfe} Entwürfe`,
      done: entwuerfe > 0,
      cta: { href: leads ? "/leads?entwurf=nein" : "/leads", label: "Leads auswählen" },
    },
    {
      icon: PaperPlaneTilt,
      title: "Kampagne senden",
      text: "Leads mit Entwurf einer Kampagne hinzufügen. Jede Firma bekommt eine persönliche Mail mit dem Link zu ihrem Entwurf.",
      metric: `${outreach} in Kampagnen`,
      done: outreach > 0,
      cta: { href: "/kampagnen", label: "Zu den Kampagnen" },
    },
    {
      icon: ChatsCircle,
      title: "Antworten bearbeiten",
      text: "Antworten werden automatisch eingeordnet. Interessierte anrufen, oder den Antwort-Agent antworten lassen.",
      metric: `${antworten} offen · ${interessiert} interessiert`,
      done: outreach > 0 && antworten === 0,
      cta: { href: "/antworten", label: "Antworten ansehen" },
    },
  ];
  // Nächster Schritt: offene Antworten haben Vorrang, sonst der erste unerledigte Schritt
  const next = antworten > 0 ? 3 : Math.max(0, steps.findIndex((st) => !st.done));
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
      <PageHeader
        title="Übersicht"
        intro="So gewinnen Sie neue Kunden: vier Schritte von der Lead-Suche bis zur Antwort. Der hervorgehobene Schritt ist Ihr nächster."
        actions={
          <Link
            href="/agents"
            title="Der Worker ist das Programm auf Ihrem Mac, das Suchen, Analysen und Entwürfe ausführt."
            className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-sm ring-1 ring-line hover:bg-bg"
          >
            <span className={`size-2 rounded-full ${online ? "bg-emerald-500" : "bg-rose-500"}`} aria-hidden />
            {online ? (running ? `${running} Aufträge in Arbeit` : "System bereit") : "Worker offline"}
          </Link>
        }
      />

      <ol className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4" aria-label="Ablauf">
        {steps.map((st, i) => {
          const Icon = st.icon;
          const isNext = i === next;
          return (
            <li
              key={st.title}
              className={`${card} relative flex flex-col p-5 ${isNext ? "ring-2 ring-brand shadow-lg shadow-brand/10" : ""}`}
            >
              {isNext && (
                <span className="absolute -top-2.5 left-5 rounded-full bg-brand px-2.5 py-0.5 text-xs font-medium text-white">Nächster Schritt</span>
              )}
              <div className="flex items-center gap-3">
                <span className={`grid size-9 place-items-center rounded-xl ${st.done ? "bg-emerald-50 text-emerald-700" : "bg-brand-soft text-brand-strong"}`}>
                  {st.done && !isNext ? <CheckCircle size={20} weight="fill" aria-hidden /> : <Icon size={20} aria-hidden />}
                </span>
                <span className="text-xs font-medium text-muted">Schritt {i + 1}</span>
              </div>
              <h2 className="mt-3 font-semibold">{st.title}</h2>
              <p className="mt-1 flex-1 text-sm text-muted">{st.text}</p>
              <p className="mt-3 text-sm font-medium tabular-nums">{st.metric}</p>
              <Link href={st.cta.href} className={`mt-4 justify-center ${isNext ? buttonPrimary : buttonSecondary}`}>
                {st.cta.label} <ArrowRight size={14} weight="bold" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ol>

      <div className="border-t border-line pt-8">
        <h2 className="text-lg font-semibold tracking-tight">Anfragen über webgmacht.ch</h2>
        <p className="mt-1 text-sm text-muted">Firmen, die selbst das Kontaktformular auf Ihrer Website ausgefüllt haben. Wert = gewähltes Paket.</p>
      </div>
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
