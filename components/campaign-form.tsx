"use client";

import { useActionState } from "react";
import { createCampaign } from "@/app/pipeline-actions";
import { buttonPrimary, input } from "./ui";
import { InfoTip } from "./page-header";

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
          <span className="text-sm font-medium">Name</span>
          <input name="name" required maxLength={200} placeholder="z.B. Coiffeure Winterthur Dezember" className={input} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Betreff</span>
          <input name="subject" required maxLength={300} defaultValue="Ein Website-Entwurf für {{firma}}" className={input} />
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="flex items-center gap-1.5 text-sm font-medium">
          Erste Mail
          <InfoTip align="left" wide>
            Platzhalter werden pro Firma ersetzt:
            <span className="mt-1 block"><code>{"{{anrede}}"}</code> «Guten Tag Frau Muster» oder «Guten Tag»</span>
            <span className="block"><code>{"{{personalisierung}}"}</code> 2–3 Sätze, von Claude pro Firma geschrieben</span>
            <span className="block"><code>{"{{firma}}"}</code>, <code>{"{{ort}}"}</code> Name und Ort</span>
            <span className="block"><code>{"{{paketname}}"}</code>, <code>{"{{einmalpreis}}"}</code> vorgeschlagenes Paket nach Umfang der heutigen Website (z.B. «Professional», «CHF 1&apos;490»)</span>
            <span className="block"><code>{"{{preview_url}}"}</code> Link zum Entwurf</span>
          </InfoTip>
        </span>
        <textarea name="body" required rows={13} defaultValue={BODY} className={`${input} resize-y font-mono text-[13px]`} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Nachfass-Mail nach 3 Tagen <span className="font-normal text-muted">(optional)</span>
        </span>
        <textarea name="followup_body" rows={9} defaultValue={FOLLOWUP} className={`${input} resize-y font-mono text-[13px]`} />
      </label>
      <div className="flex items-center gap-2 text-sm">
      <label className="flex items-center gap-2">
        <input name="is_test" type="checkbox" className="size-4 accent-[var(--brand)]" />
        <span className="font-medium">Testkampagne</span>
      </label>
      <InfoTip>Versand rund um die Uhr, max. 10 Mails pro Tag. Ideal für einen Testlauf an Ihre eigene Adresse.</InfoTip>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={buttonPrimary}>
          {pending ? "Wird angelegt..." : "Kampagne anlegen"}
        </button>
        <InfoTip>Wird pausiert angelegt, es geht noch nichts raus. Sie starten sie selbst, sobald Leads drin sind.</InfoTip>
        {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      </div>
    </form>
  );
}
