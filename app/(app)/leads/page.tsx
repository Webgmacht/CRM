import type { Metadata } from "next";
import Link from "next/link";
import { MagnifyingGlass, UploadSimple, Robot } from "@phosphor-icons/react/dist/ssr";
import { getPageClient } from "@/lib/auth";
import { LEAD_STATUSES, isLeadStatus } from "@/lib/leads";
import { LeadsTable, type LeadRow } from "@/components/leads-table";
import { buttonPrimary, buttonSecondary, input } from "@/components/ui";
import { EmptyState, PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Leads" };

const LIMIT = 500;
const POTENTIALS = ["hoch", "mittel", "tief", "offen"] as const;

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const params = await searchParams;
  const status = isLeadStatus(params.status) ? params.status : null;
  const potenzial = POTENTIALS.find((p) => p === params.potenzial) ?? null;
  const entwurf = params.entwurf === "ja" || params.entwurf === "nein" ? params.entwurf : null;
  // Zeichen entfernen, die in der PostgREST-Filtersyntax eine Bedeutung haben.
  const q = typeof params.q === "string" ? params.q.replace(/[,()%*\\]/g, " ").trim().slice(0, 100) : "";

  const { supabase } = await getPageClient();

  let query = supabase
    .from("companies")
    .select(
      "id, created_at, name, branche, ort, domain, email, status, website_score, potential, analyzed_at, preview_url, outreach_status",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (status) query = query.eq("status", status);
  if (potenzial === "offen") query = query.is("analyzed_at", null);
  else if (potenzial) query = query.eq("potential", potenzial);
  if (entwurf === "ja") query = query.not("preview_url", "is", null);
  if (entwurf === "nein") query = query.is("preview_url", null);
  if (q) {
    query = query.or(
      `name.ilike.%${q}%,ort.ilike.%${q}%,branche.ilike.%${q}%,email.ilike.%${q}%,domain.ilike.%${q}%,quelle.ilike.%${q}%`,
    );
  }
  // Eine Runde zur Datenbank: Liste, Zähler (eine Funktion statt 8 Abfragen) und Kampagnen parallel
  const [{ data, error, count }, { data: campaigns }, { data: countData }] = await Promise.all([
    query,
    supabase.from("campaigns").select("id, name, is_test").not("instantly_id", "is", null).order("created_at", { ascending: false }),
    supabase.rpc("crm_counts"),
  ]);
  const k = (countData ?? {}) as { leads?: number; per_status?: Record<string, number> };
  const total = k.leads ?? 0;
  const counts = new Map(Object.entries(k.per_status ?? {}));
  const rows = (data ?? []) as LeadRow[];

  const href = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const merged = { status, potenzial, entwurf, q: q || null, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const str = p.toString();
    return str ? `/leads?${str}` : "/leads";
  };

  const tabs = [
    { id: null, label: "Alle", count: total },
    ...LEAD_STATUSES.map((s) => ({ id: s.id, label: s.label, count: counts.get(s.id) ?? 0 })),
  ];
  const filtered = Boolean(q || status || potenzial || entwurf);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        stepsOpen={total === 0}
        intro="Alle gefundenen und importierten Firmen. Hier wählen Sie aus, welche analysiert, mit einem Entwurf versehen oder angeschrieben werden."
        steps={[
          <>Kästchen links anklicken, um einen oder mehrere Leads auszuwählen. Oben erscheinen dann die Aktionen.</>,
          <><strong className="text-ink">Analysieren</strong> bewertet die bestehende Website und setzt das Potenzial (Hoch = gute Verkaufschance).</>,
          <><strong className="text-ink">Entwürfe erstellen</strong> baut für jede Firma eine eigene Vorschau-Website mit ihren echten Fotos (ca. 3–4 Min.).</>,
          <><strong className="text-ink">Zu Kampagne</strong> schickt den Leads eine persönliche Mail mit dem Link zu ihrem Entwurf.</>,
        ]}
        actions={
          <>
            <Link href="/leads/import" className={buttonSecondary}>
              <UploadSimple size={16} aria-hidden />
              CSV importieren
            </Link>
            <Link href="/agents" className={buttonPrimary}>
              <Robot size={16} aria-hidden />
              Leads suchen
            </Link>
          </>
        }
      />

      <nav aria-label="Status-Filter" className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t) => {
          const active = t.id === status;
          return (
            <Link
              key={t.label}
              href={href({ status: t.id })}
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

      <form action="/leads" className="flex flex-wrap items-end gap-2">
        {status && <input type="hidden" name="status" value={status} />}
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">Suche</span>
          <input name="q" defaultValue={q} placeholder="Firma, Ort, Branche, E-Mail, Quelle" className={`${input} w-72`} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted" title="Wie sehr die bestehende Website eine Erneuerung braucht. Hoch = gute Verkaufschance.">Potenzial</span>
          <select name="potenzial" defaultValue={potenzial ?? ""} className={`${input} w-40`}>
            <option value="">Alle</option>
            <option value="hoch">Hoch</option>
            <option value="mittel">Mittel</option>
            <option value="tief">Tief</option>
            <option value="offen">Nicht analysiert</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">Entwurf</span>
          <select name="entwurf" defaultValue={entwurf ?? ""} className={`${input} w-36`}>
            <option value="">Alle</option>
            <option value="ja">Vorhanden</option>
            <option value="nein">Keiner</option>
          </select>
        </label>
        <button type="submit" className={buttonSecondary}>
          <MagnifyingGlass size={16} aria-hidden /> Filtern
        </button>
        {filtered && (
          <Link href="/leads" className="px-2 py-2 text-sm text-muted hover:text-ink">
            Zurücksetzen
          </Link>
        )}
      </form>

      {error ? (
        <p className="text-sm text-red-700">Leads konnten nicht geladen werden: {error.message}</p>
      ) : rows.length === 0 ? (
        filtered ? (
          <EmptyState title="Keine Leads gefunden" text="Mit diesen Filtern gibt es keine Treffer. Passen Sie Suche oder Filter an." action={<Link href="/leads" className={buttonSecondary}>Filter zurücksetzen</Link>} />
        ) : (
          <EmptyState
            icon={<MagnifyingGlass size={24} aria-hidden />}
            title="Noch keine Leads"
            text="Lassen Sie Agents passende Firmen suchen, oder importieren Sie eine bestehende Liste als CSV-Datei."
            action={
              <>
                <Link href="/agents" className={buttonPrimary}><Robot size={16} aria-hidden /> Lead-Suche starten</Link>
                <Link href="/leads/import" className={buttonSecondary}><UploadSimple size={16} aria-hidden /> CSV importieren</Link>
              </>
            }
          />
        )
      ) : (
        <>
          <LeadsTable rows={rows} campaigns={campaigns ?? []} />
          {(count ?? 0) > LIMIT && (
            <p className="text-sm text-muted">
              Angezeigt werden die neuesten {LIMIT} von {count} Leads. Grenzen Sie die Liste mit Suche oder Filter ein.
            </p>
          )}
        </>
      )}
    </div>
  );
}
