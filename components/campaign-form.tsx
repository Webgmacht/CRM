"use client";

import { useActionState } from "react";
import { createCampaign } from "@/app/pipeline-actions";
import { buttonPrimary, input } from "./ui";

const BODY = `{{anrede}}

{{personalisierung}}

Wir haben uns erlaubt, einen unverbindlichen Entwurf für eine neue Website zu gestalten:
{{preview_url}}

webgmacht.ch baut moderne Websites für KMU zum Fixpreis ab CHF 990, online in 48 Stunden.

Hätten Sie diese Woche 10 Minuten für ein kurzes Telefonat?

Freundliche Grüsse
Ihr Team von webgmacht.ch`;

const FOLLOWUP = `{{anrede}}

ich wollte kurz nachfragen, ob Sie den Entwurf für {{firma}} schon ansehen konnten:
{{preview_url}}

Falls das Thema gerade nicht passt, genügt eine kurze Antwort. Dann melden wir uns nicht mehr.

Freundliche Grüsse
Ihr Team von webgmacht.ch`;

export function CampaignForm() {
  const [state, action, pending] = useActionState(createCampaign, undefined);
  return (
    <form action={action} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Name <span className="font-normal text-muted">(nur für Sie)</span></span>
          <input name="name" required maxLength={200} placeholder="z.B. Coiffeure Winterthur Dezember" className={input} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Betreff</span>
          <input name="subject" required maxLength={300} defaultValue="Ein Website-Entwurf für {{firma}}" className={input} />
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Erste Mail</span>
        <span className="text-xs text-muted">Wörter in {"{{ }}"} werden pro Firma automatisch ersetzt. Am besten so lassen und nur den Ton anpassen.</span>
        <textarea name="body" required rows={13} defaultValue={BODY} className={`${input} resize-y font-mono text-[13px]`} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Nachfass-Mail nach 3 Tagen <span className="font-normal text-muted">(optional)</span>
        </span>
        <textarea name="followup_body" rows={9} defaultValue={FOLLOWUP} className={`${input} resize-y font-mono text-[13px]`} />
      </label>
      <details className="rounded-xl bg-bg px-4 py-3 text-sm">
        <summary className="cursor-pointer font-medium">Was bedeuten die Platzhalter?</summary>
        <dl className="mt-2 grid gap-x-4 gap-y-1 text-muted sm:grid-cols-[auto_1fr]">
          <dt className="font-mono text-ink">{"{{anrede}}"}</dt><dd>z.B. «Guten Tag Frau Muster», sonst «Guten Tag»</dd>
          <dt className="font-mono text-ink">{"{{personalisierung}}"}</dt><dd>2–3 Sätze, die Claude pro Firma schreibt (was auffällt, was besser ginge)</dd>
          <dt className="font-mono text-ink">{"{{firma}}"}</dt><dd>Firmenname</dd>
          <dt className="font-mono text-ink">{"{{ort}}"}</dt><dd>Ort der Firma</dd>
          <dt className="font-mono text-ink">{"{{preview_url}}"}</dt><dd>Link zum Website-Entwurf dieser Firma</dd>
        </dl>
      </details>
      <label className="flex items-start gap-2 text-sm">
        <input name="is_test" type="checkbox" className="mt-0.5 size-4 accent-[var(--brand)]" />
        <span>
          <span className="font-medium">Testkampagne</span>
          <span className="block text-muted">Versand rund um die Uhr, max. 10 Mails pro Tag. Ideal für Testläufe an die eigene Adresse.</span>
        </span>
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={buttonPrimary}>
          {pending ? "Wird angelegt..." : "Kampagne anlegen"}
        </button>
        {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      </div>
      <p className="text-xs text-muted">Die Kampagne wird pausiert angelegt, es geht also noch nichts raus. Sie starten sie selbst, sobald Leads drin sind.</p>
    </form>
  );
}
