"use client";

import { useActionState, useEffect, useRef } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { startLeadSearch } from "@/app/leads-actions";
import { buttonPrimary, input } from "./ui";

export function LeadSearchForm() {
  const [state, action, pending] = useActionState(startLeadSearch, undefined);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Branche</span>
          <input name="branche" required maxLength={120} placeholder="z.B. Coiffeur, Schreinerei, Physiotherapie" className={input} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Region</span>
          <input name="region" required maxLength={120} placeholder="z.B. Winterthur, Kanton Zug, Bern und Umgebung" className={input} />
        </label>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[10rem_1fr] sm:items-end">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Anzahl Leads</span>
          <input name="anzahl" type="number" min={1} max={100} defaultValue={20} required className={input} />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input name="ohne_website" type="checkbox" className="size-4 accent-[var(--brand)]" />
          Bevorzugt Firmen ohne Website oder mit veralteter Website
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Hinweise <span className="font-normal text-muted">(optional)</span>
        </span>
        <textarea
          name="hinweise"
          rows={2}
          maxLength={1000}
          placeholder="z.B. nur Einzelunternehmen, keine Ketten, mit Inhaber-Namen"
          className={`${input} resize-y`}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonPrimary}>
          <MagnifyingGlass size={16} aria-hidden />
          {pending ? "Wird angelegt..." : "Lead-Suche starten"}
        </button>
        <p role="status" className={`text-sm ${state?.error ? "text-red-700" : "text-emerald-700"}`}>
          {state?.error ?? (state?.ok ? "Auftrag angelegt. Der Worker startet ihn in wenigen Sekunden." : "")}
        </p>
      </div>
    </form>
  );
}
