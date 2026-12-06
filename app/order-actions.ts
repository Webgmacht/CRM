"use server";

import { revalidatePath } from "next/cache";
import { requireCrmUser } from "@/lib/auth";
import { isOrderStatus } from "@/lib/crm";

const uuid = /^[0-9a-f-]{36}$/i;
export type OrderFormState = { error?: string; ok?: boolean } | undefined;

const httpsUrl = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  if (!s) return null;
  try {
    const u = new URL(s.startsWith("http") ? s : `https://${s}`);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
};

function done(id: string) {
  revalidatePath(`/auftraege/${id}`);
  revalidatePath("/auftraege");
}

/** Status setzen. Zur Freigabe braucht eine Prüf-URL, Online eine Live-URL. Der Worker mailt den Kunden. */
export async function setOrderStatus(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  const status = formData.get("status");
  if (!uuid.test(id) || !isOrderStatus(status)) return { error: "Ungültige Anfrage." };

  // Für jede neue Freigabe-Runde / Aufschaltung wieder eine Mail an den Kunden
  const patch: Record<string, unknown> = { status, ...(status === "zur_freigabe" || status === "live" ? { notified_status: null, notify_error: null } : {}) };
  if (status === "zur_freigabe") {
    const url = httpsUrl(formData.get("review_url"));
    if (!url) return { error: "Bitte die URL der fertigen Website angeben (https://…)." };
    patch.review_url = url;
    patch.approved_at = null;
  }
  if (status === "live") {
    const url = httpsUrl(formData.get("live_url"));
    if (!url) return { error: "Bitte die Adresse der aufgeschalteten Website angeben." };
    patch.live_url = url;
  }
  const { error } = await supabase.from("orders").update(patch).eq("id", id);
  if (error) return { error: `Speichern fehlgeschlagen: ${error.message}` };
  if (status === "live") {
    const { data } = await supabase.from("orders").select("company_id, is_test").eq("id", id).maybeSingle();
    if (data?.company_id && !data.is_test) await supabase.from("companies").update({ status: "kunde" }).eq("id", data.company_id);
  }
  done(id);
  return { ok: true };
}

export async function toggleOrderDate(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  const field = String(formData.get("field") ?? "");
  if (!uuid.test(id) || !["invoice_sent_at", "paid_at"].includes(field)) return;
  const on = formData.get("on") === "1";
  await supabase.from("orders").update({ [field]: on ? new Date().toISOString() : null }).eq("id", id);
  done(id);
}

export async function saveOrderNotes(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();
  if (!uuid.test(id) || notes.length > 10000) return { error: "Ungültige Notizen." };
  const { error } = await supabase.from("orders").update({ notes: notes || null }).eq("id", id);
  if (error) return { error: "Notizen konnten nicht gespeichert werden." };
  done(id);
  return { ok: true };
}

/** Kunde erneut benachrichtigen (z.B. nach einem Fehler): der Worker sendet beim nächsten Abgleich. */
export async function renotifyOrder(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  if (!uuid.test(id)) return;
  await supabase.from("orders").update({ notified_status: null, notify_error: null }).eq("id", id);
  done(id);
}
