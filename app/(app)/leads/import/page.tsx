import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { getPageClient } from "@/lib/auth";
import { CsvImport } from "@/components/csv-import";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "CSV importieren" };

export default async function ImportPage() {
  await getPageClient();
  return (
    <div className="space-y-6">
      <Link href="/leads" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={14} aria-hidden />
        Alle Leads
      </Link>
      <PageHeader
        title="CSV importieren"
        info="Liste aus Excel oder Numbers als CSV speichern (eine Firma pro Zeile, erste Zeile mit Spaltennamen). Spalten werden automatisch zugeordnet, nur «Firma» ist Pflicht. Bereits vorhandene Firmen werden übersprungen."
      />
      <CsvImport />
    </div>
  );
}
