import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { requireCrmUser } from "@/lib/auth";
import { CsvImport } from "@/components/csv-import";

export const metadata: Metadata = { title: "CSV importieren" };

export default async function ImportPage() {
  await requireCrmUser();
  return (
    <div className="space-y-6">
      <Link href="/leads" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={14} aria-hidden />
        Alle Leads
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">CSV importieren</h1>
        <p className="mt-1 text-sm text-muted">Eine Liste von Unternehmen als Leads übernehmen.</p>
      </div>
      <CsvImport />
    </div>
  );
}
