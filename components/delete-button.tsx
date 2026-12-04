"use client";

import { Trash } from "@phosphor-icons/react";
import { deleteRequest } from "@/app/actions";
import { buttonDanger } from "./ui";

export function DeleteButton({
  id,
  action = deleteRequest,
  label = "Anfrage löschen",
  confirmText = "Diese Anfrage endgültig löschen?",
}: {
  id: string;
  action?: (formData: FormData) => Promise<void>;
  label?: string;
  confirmText?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(confirmText)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={`${buttonDanger} w-full`}>
        <Trash size={16} aria-hidden />
        {label}
      </button>
    </form>
  );
}
