"use client";

import { useActionState } from "react";
import { saveNotes } from "@/app/actions";
import { buttonPrimary, input } from "./ui";

export function NotesForm({ id, notes }: { id: string; notes: string | null }) {
  const [state, action, pending] = useActionState(saveNotes, undefined);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="notes" className="sr-only">
        Interne Notizen
      </label>
      <textarea
        id="notes"
        name="notes"
        rows={6}
        defaultValue={notes ?? ""}
        placeholder="z.B. Telefonat am Montag, Offerte für Professional gesendet"
        className={`${input} resize-y`}
      />
      <div className="flex items-center justify-between gap-3">
        <p role="status" className={`text-sm ${state?.error ? "text-red-700" : "text-emerald-700"}`}>
          {state?.error ?? (state?.ok && !pending ? "Gespeichert" : "")}
        </p>
        <button type="submit" disabled={pending} className={buttonPrimary}>
          {pending ? "Speichern..." : "Notizen speichern"}
        </button>
      </div>
    </form>
  );
}
