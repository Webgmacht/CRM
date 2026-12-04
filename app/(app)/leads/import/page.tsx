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
        intro="Eine bestehende Liste von Firmen (z.B. aus Excel) als Leads übernehmen."
        stepsOpen
        steps={[
          <>In Excel oder Numbers «Speichern unter» → <strong className="text-ink">CSV</strong>. Pro Zeile eine Firma, erste Zeile mit Spaltennamen.</>,
          <>Datei unten auswählen. Die Spalten werden automatisch zugeordnet; prüfen Sie die Zuordnung kurz.</>,
          <>Nur «Firma» ist Pflicht. Website und E-Mail sind wichtig für Analyse und Mails.</>,
          <>Importieren. Firmen, die schon im CRM sind, werden automatisch übersprungen.</>,
        ]}
      />
      <CsvImport />
    </div>
  );
}
