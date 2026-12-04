"use client";

import { useActionState } from "react";
import { Lightning } from "@phosphor-icons/react";
import { startPipeline } from "@/app/pipeline-actions";
import { buttonPrimary, input } from "./ui";

export function PipelineForm({ open }: { open: number }) {
  const [state, action, pending] = useActionState(startPipeline, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Wie viele Leads</span>
        <input name="anzahl" type="number" min={1} max={200} defaultValue={Math.min(20, Math.max(1, open))} className={`${input} w-32`} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Danach Website-Entwurf erstellen</span>
        <select name="then_draft" defaultValue="hoch" className={`${input} w-60`}>
          <option value="hoch">bei Potenzial hoch</option>
          <option value="mittel">bei Potenzial hoch oder mittel</option>
          <option value="">nein, nur analysieren</option>
        </select>
      </label>
      <button type="submit" disabled={pending || open === 0} className={buttonPrimary}>
        <Lightning size={16} aria-hidden /> {pending ? "Wird eingeplant..." : "Analyse starten"}
      </button>
      <p role="status" className={`w-full text-sm ${state?.error ? "text-red-700" : "text-emerald-700"}`}>
        {state?.error ?? state?.message ?? (open ? `${open} Leads sind noch nicht analysiert.` : "Alle Leads sind analysiert.")}
      </p>
    </form>
  );
}
