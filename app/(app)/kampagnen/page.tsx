import type { Metadata } from "next";
import Link from "next/link";
import { getPageClient } from "@/lib/auth";
import { formatDate } from "@/lib/crm";
import { campaignTone, type Campaign } from "@/lib/leads";
import { Badge } from "@/components/badge";
import { CampaignForm } from "@/components/campaign-form";
import { card } from "@/components/ui";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Kampagnen" };

export default async function KampagnenPage() {
  const { supabase } = await getPageClient();
  const { data } = await supabase.from("campaigns").select("*").order("created_at", { ascending: false });
  const campaigns = (data ?? []) as Campaign[];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Kampagnen"
        info="Mail-Serie über Instantly: erste Mail mit Link zum Entwurf, nach 3 Tagen eine kurze Nachfass-Mail. Versand Mo–Fr, 8–17 Uhr, verteilt über Ihre Absender."
      />

      {campaigns.length > 0 && (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">Kampagne</th>
                <th scope="col" className="px-5 py-3 font-medium">Status</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Leads</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Gesendet</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Antworten</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Erstellt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {campaigns.map((c) => (
                <tr key={c.id} className="relative hover:bg-bg">
                  <td className="px-5 py-3.5">
                    <Link href={`/kampagnen/${c.id}`} className="font-medium after:absolute after:inset-0">{c.name}</Link>
                    {c.is_test && <span className="ml-2 text-xs text-muted">Test</span>}
                  </td>
                  <td className="px-5 py-3.5"><Badge label={c.status} tone={campaignTone(c.status)} /></td>
                  <td className="px-5 py-3.5 text-right tabular-nums">{c.stats?.leads ?? "–"}</td>
                  <td className="px-5 py-3.5 text-right tabular-nums">{c.stats?.gesendet ?? "–"}</td>
                  <td className="px-5 py-3.5 text-right tabular-nums">{c.stats?.antworten ?? "–"}</td>
                  <td className="px-5 py-3.5 text-right text-muted tabular-nums">{formatDate(c.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className={`${card} p-5`} aria-labelledby="neu">
        <h2 id="neu" className="mb-4 font-semibold">Neue Kampagne</h2>
        <CampaignForm />
      </section>
    </div>
  );
}
