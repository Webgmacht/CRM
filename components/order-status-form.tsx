"use client";

import { useActionState } from "react";
import { setOrderStatus } from "@/app/order-actions";
import { buttonPrimary, buttonSecondary, input } from "./ui";

/** Nächster Schritt im Auftrag, je nach aktuellem Status. */
export function OrderStatusForm({ id, status, previewUrl, reviewUrl }: { id: string; status: string; previewUrl: string | null; reviewUrl: string | null }) {
  const [state, action, pending] = useActionState(setOrderStatus, undefined);

  const step = (target: string, label: string, primary = true) => (
    <button type="submit" name="status" value={target} disabled={pending} className={`${primary ? buttonPrimary : buttonSecondary} w-full`}>
      {pending ? "Speichern..." : label}
    </button>
  );

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {status === "beauftragt" && step("in_arbeit", "Umsetzung starten")}
      {(status === "beauftragt" || status === "in_arbeit") && (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs text-muted">URL der fertigen Website zur Prüfung</span>
            <input name="review_url" type="url" defaultValue={reviewUrl ?? previewUrl ?? ""} placeholder="https://preview.webgmacht.ch/…" className={input} />
          </label>
          {step("zur_freigabe", "Zur Freigabe senden", status === "in_arbeit")}
        </>
      )}
      {status === "zur_freigabe" && <p className="text-sm text-muted">Wartet auf die Freigabe des Kunden auf seiner Auftragsseite.</p>}
      {status === "freigegeben" && (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs text-muted">Adresse der aufgeschalteten Website</span>
            <input name="live_url" type="url" placeholder="https://www.firma.ch" className={input} />
          </label>
          {step("live", "Als online markieren")}
        </>
      )}
      {status === "zur_freigabe" && step("in_arbeit", "Zurück in Arbeit", false)}
      {status !== "storniert" && status !== "live" && (
        <button
          type="submit"
          name="status"
          value="storniert"
          disabled={pending}
          onClick={(e) => {
            if (!confirm("Auftrag wirklich stornieren?")) e.preventDefault();
          }}
          className="w-full text-center text-xs text-muted hover:text-red-700"
        >
          Auftrag stornieren
        </button>
      )}
      {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
    </form>
  );
}
