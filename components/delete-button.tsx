"use client";

import { Trash } from "@phosphor-icons/react";
import { deleteRequest } from "@/app/actions";
import { buttonDanger } from "./ui";

export function DeleteButton({ id }: { id: string }) {
  return (
    <form
      action={deleteRequest}
      onSubmit={(e) => {
        if (!confirm("Diese Anfrage endgültig löschen?")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={`${buttonDanger} w-full`}>
        <Trash size={16} aria-hidden />
        Anfrage löschen
      </button>
    </form>
  );
}
