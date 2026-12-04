"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { PaperPlaneTilt } from "@phosphor-icons/react";
import { addToCampaign, type ActionResult } from "@/app/pipeline-actions";
import { buttonPrimary, input } from "./ui";

export function AddToCampaign({ companyId, campaigns, hasEmail }: { companyId: string; campaigns: { id: string; name: string; is_test: boolean }[]; hasEmail: boolean }) {
  const [campaign, setCampaign] = useState(campaigns[0]?.id ?? "");
  const [testEmail, setTestEmail] = useState("");
  const [result, setResult] = useState<ActionResult>(undefined);
  const [pending, start] = useTransition();

  if (!campaigns.length) {
    return (
      <p className="text-sm text-muted">
        Noch keine Kampagne in Instantly. <Link href="/kampagnen" className="text-brand hover:underline">Kampagne anlegen</Link>
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Kampagne</span>
        <select value={campaign} onChange={(e) => setCampaign(e.target.value)} className={input}>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.is_test ? " (Test)" : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">
          Testlauf an <span className="font-normal text-muted">(optional)</span>
        </span>
        <input type="email" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="ihre@adresse.ch" className={input} />
      </label>
      {!hasEmail && !testEmail && <p className="text-sm text-amber-800">Dieser Lead hat keine E-Mail-Adresse. Nur ein Testlauf ist möglich.</p>}
      <button
        type="button"
        disabled={pending || !campaign || (!hasEmail && !testEmail)}
        className={`${buttonPrimary} w-full`}
        onClick={() => start(async () => setResult(await addToCampaign([companyId], campaign, testEmail)))}
      >
        <PaperPlaneTilt size={16} aria-hidden />
        {testEmail ? "Testmail vorbereiten" : "Mail vorbereiten und übertragen"}
      </button>
      {result && <p role="status" className={`text-sm ${result.error ? "text-red-700" : "text-emerald-700"}`}>{result.error ?? result.message}</p>}
    </div>
  );
}
