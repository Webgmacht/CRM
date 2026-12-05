"use client";

import { useActionState, useEffect, useRef } from "react";
import { Crosshair } from "@phosphor-icons/react";
import { startCompanyLookup } from "@/app/leads-actions";
import { buttonPrimary, input } from "./ui";

export function CompanyLookupForm() {
  const [state, action, pending] = useActionState(startCompanyLookup, undefined);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1.4fr_1fr]">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Firma oder Website</span>
          <input name="query" required minLength={2} maxLength={200} autoComplete="off" placeholder="z.B. mrng.ch oder Schreinerei Muster" className={input} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            Ort <span className="font-normal text-muted">(optional)</span>
          </span>
          <input name="ort" maxLength={120} placeholder="z.B. Zürich" className={input} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonPrimary}>
          <Crosshair size={16} aria-hidden />
          {pending ? "Wird angelegt..." : "Firma suchen"}
        </button>
        <p role="status" className={`text-sm ${state?.error ? "text-red-700" : "text-emerald-700"}`}>
          {state?.error ?? (state?.ok ? "Suche läuft, Treffer erscheinen unten bei den Aufträgen" : "")}
        </p>
      </div>
    </form>
  );
}
