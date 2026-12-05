"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { startLeadSearch } from "@/app/leads-actions";
import { BRANCHEN, KANTONE } from "@/lib/leads";
import { buttonPrimary, input } from "./ui";
import { InfoTip } from "./page-header";

export function LeadSearchForm() {
  const [state, action, pending] = useActionState(startLeadSearch, undefined);
  const [unbegrenzt, setUnbegrenzt] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} onReset={() => setUnbegrenzt(false)} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
          <span className="text-sm font-medium">
            Ort oder Region <span className="font-normal text-muted">(optional)</span>
          </span>
          <input name="ort" maxLength={120} placeholder="z.B. Winterthur, Seeland" className={input} />
        </label>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Kantone</legend>
        <div className="flex flex-wrap gap-1.5">
          {KANTONE.map(([code, name]) => (
            <label key={code} title={name} className="cursor-pointer">
              <input type="checkbox" name="kanton" value={code} className="peer sr-only" />
              <span
                className={`inline-flex items-center rounded-full px-3 py-1.5 text-sm ring-1 ring-inset ring-line transition select-none hover:bg-bg peer-checked:bg-ink peer-checked:text-white peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand ${code === "CH" ? "font-medium" : ""}`}
              >
                {code === "CH" ? name : code}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[10rem_1fr] sm:items-end">
        <label className="flex flex-col gap-1.5">
          <span className="flex items-center gap-1.5 text-sm font-medium">
            Anzahl Leads
            <InfoTip>Ein Agent findet ca. 20 Firmen in rund 3 Minuten, bis zu 3 arbeiten gleichzeitig. 100 Leads dauern etwa 10 Minuten.</InfoTip>
          </span>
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
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2">
            <input
              name="unbegrenzt"
              type="checkbox"
              checked={unbegrenzt}
              onChange={(e) => setUnbegrenzt(e.target.checked)}
              className="size-4 accent-[var(--brand)]"
            />
            Unbegrenzt
            </label>
            <InfoTip>Sucht weiter, bis Sie in der Auftragsliste «Stoppen» klicken oder die Region ausgeschöpft ist. Ideal über Nacht. Gefundene Leads bleiben beim Stoppen erhalten.</InfoTip>
          </div>
          <label className="flex items-center gap-2">
            <input name="ohne_website" type="checkbox" className="size-4 accent-[var(--brand)]" />
            Firmen ohne gute Website bevorzugen
          </label>
        </div>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Zusätzliche Vorgaben <span className="font-normal text-muted">(optional)</span>
        </span>
        <textarea
          name="hinweise"
          rows={1}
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
          {state?.error ?? (state?.ok ? "Gestartet" : "")}
        </p>
      </div>
    </form>
  );
}
