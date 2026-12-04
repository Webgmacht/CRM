import type { Metadata } from "next";
import Link from "next/link";
import { MagnifyingGlass, UploadSimple, Robot } from "@phosphor-icons/react/dist/ssr";
import { requireCrmUser } from "@/lib/auth";
import { LEAD_STATUSES, isLeadStatus } from "@/lib/leads";
import { LeadsTable, type LeadRow } from "@/components/leads-table";
import { buttonPrimary, buttonSecondary, card, input } from "@/components/ui";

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

  const { supabase } = await requireCrmUser();

  // Zählen in der Datenbank (eine Abfrage liefert höchstens 1000 Zeilen, das reicht nicht für grosse Importe).
  const countOf = async (s: string | null) => {
    let c = supabase.from("companies").select("id", { count: "exact", head: true });
    if (s) c = c.eq("status", s);
    return (await c).count ?? 0;
  };
  const [total, ...perStatus] = await Promise.all([countOf(null), ...LEAD_STATUSES.map((s) => countOf(s.id))]);
  const counts = new Map(LEAD_STATUSES.map((s, i) => [s.id as string, perStatus[i]]));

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
  const [{ data, error, count }, { data: campaigns }] = await Promise.all([
    query,
    supabase.from("campaigns").select("id, name, is_test").not("instantly_id", "is", null).order("created_at", { ascending: false }),
  ]);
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Leads</h1>
          <p className="mt-1 text-sm text-muted">Auswählen, um Websites zu analysieren, Entwürfe zu erstellen oder Leads einer Kampagne hinzuzufügen.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/leads/import" className={buttonSecondary}>
            <UploadSimple size={16} aria-hidden />
            CSV importieren
          </Link>
          <Link href="/agents" className={buttonPrimary}>
            <Robot size={16} aria-hidden />
            Leads suchen
          </Link>
        </div>
      </div>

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
          <span className="text-muted">Potenzial</span>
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
        <div className={`${card} px-5 py-14 text-center`}>
          <p className="font-medium">Keine Leads gefunden</p>
          <p className="mt-1 text-sm text-muted">
            {filtered ? "Passen Sie Suche oder Filter an." : "Importieren Sie eine CSV-Liste oder starten Sie eine Lead-Suche."}
          </p>
        </div>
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
