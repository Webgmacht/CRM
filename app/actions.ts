"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireCrmUser } from "@/lib/auth";
import { isStatus } from "@/lib/crm";

export type FormState = { error?: string; ok?: boolean; email?: string } | undefined;

const uuid = /^[0-9a-f-]{36}$/i;

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Bitte E-Mail und Passwort eingeben.", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error("Login fehlgeschlagen:", error.code ?? error.status, error.message);
    if (error.code === "email_not_confirmed") {
      return {
        error:
          "Die E-Mail-Adresse ist noch nicht bestätigt. In Supabase unter Authentication > Users den Benutzer bestätigen.",
        email,
      };
    }
    if (error.code === "invalid_credentials") {
      return { error: "E-Mail oder Passwort ist falsch.", email };
    }
    return { error: `Anmeldung fehlgeschlagen: ${error.message}`, email };
  }

  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function updateStatus(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  const status = formData.get("status");
  if (!uuid.test(id) || !isStatus(status)) return;

  await supabase.from("contact_requests").update({ status }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function saveNotes(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();
  if (!uuid.test(id)) return { error: "Ungültige Anfrage." };
  if (notes.length > 10000) return { error: "Notizen sind zu lang (max. 10'000 Zeichen)." };

  const { error } = await supabase
    .from("contact_requests")
    .update({ notes: notes || null })
    .eq("id", id);
  if (error) return { error: "Notizen konnten nicht gespeichert werden." };

  revalidatePath(`/anfragen/${id}`);
  return { ok: true };
}

export async function deleteRequest(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  if (!uuid.test(id)) return;

  await supabase.from("contact_requests").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/anfragen");
}
