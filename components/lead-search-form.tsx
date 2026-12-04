"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { startLeadSearch } from "@/app/leads-actions";
import { BRANCHEN, KANTONE } from "@/lib/leads";
import { buttonPrimary, input } from "./ui";

export function LeadSearchForm() {
  const [state, action, pending] = useActionState(startLeadSearch, undefined);
  const [unbegrenzt, setUnbegrenzt] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} onReset={() => setUnbegrenzt(false)} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Branche</span>
          <input
            name="branche"
            required
            maxLength={120}
            list="branchen"
            autoComplete="off"
            placeholder="z.B. Coiffeur, Schreinerei"
            className={input}
          />
          <datalist id="branchen">
            {BRANCHEN.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Kanton</span>
          <select name="kanton" required defaultValue="" className={input}>
            <option value="" disabled>
              Kanton wählen
            </option>
            {KANTONE.map(([code, name]) => (
              <option key={code} value={code}>
                {code === "CH" ? name : `${name} (${code})`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            Ort oder Region <span className="font-normal text-muted">(optional)</span>
          </span>
          <input name="ort" maxLength={120} placeholder="z.B. Winterthur, Seeland" className={input} />
        </label>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[10rem_1fr] sm:items-end">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Anzahl Leads</span>
          <input
            name="anzahl"
            type="number"
            min={1}
            max={500}
            defaultValue={20}
            required={!unbegrenzt}
            disabled={unbegrenzt}
            className={`${input} disabled:opacity-50`}
          />
        </label>
        <div className="flex flex-col gap-2 pb-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              name="unbegrenzt"
              type="checkbox"
              checked={unbegrenzt}
              onChange={(e) => setUnbegrenzt(e.target.checked)}
              className="size-4 accent-[var(--brand)]"
            />
            Unbegrenzt: sucht weiter, bis Sie stoppen oder die Region ausgeschöpft ist (z.B. über Nacht)
          </label>
          <label className="flex items-center gap-2">
            <input name="ohne_website" type="checkbox" className="size-4 accent-[var(--brand)]" />
            Bevorzugt Firmen ohne Website oder mit veralteter Website
          </label>
        </div>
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
          {state?.error ??
            (state?.ok ? "Auftrag angelegt. Der Worker startet ihn in wenigen Sekunden. Stoppen können Sie ihn unten in der Liste." : "")}
        </p>
      </div>
    </form>
  );
}
