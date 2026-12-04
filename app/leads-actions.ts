"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCrmUser } from "@/lib/auth";
import { cleanLeadInput, isLeadStatus, kantonName } from "@/lib/leads";

const uuid = /^[0-9a-f-]{36}$/i;
const MAX_ROWS_PER_CALL = 500;

export type ImportResult = { ok: true; inserted: number; skipped: number; invalid: number } | { ok: false; error: string };

/**
 * Importiert einen Block Leads (der Browser schickt die CSV in Blöcken von max. 500 Zeilen).
 * Duplikate (gleiche Domain, sonst gleicher Name + Ort) werden übersprungen.
 */
export async function importLeads(
  rows: { lead: Record<string, unknown>; extra?: Record<string, unknown> }[],
  source: string,
): Promise<ImportResult> {
  const { supabase } = await requireCrmUser();
  if (!Array.isArray(rows) || rows.length === 0) return { ok: true, inserted: 0, skipped: 0, invalid: 0 };
  if (rows.length > MAX_ROWS_PER_CALL) return { ok: false, error: "Zu viele Zeilen in einem Block." };

  const quelle = `csv: ${String(source ?? "").trim().slice(0, 150) || "Import"}`;
  let invalid = 0;
  const records = [];

  // Duplikate (auch innerhalb des Blocks) erkennt die Datenbank über dedupe_key (ON CONFLICT DO NOTHING).
  for (const r of rows) {
    const lead = cleanLeadInput(r?.lead ?? {});
    if (!lead) {
      invalid++;
      continue;
    }
    const extra: Record<string, string> = {};
    for (const [k, v] of Object.entries(r.extra ?? {}).slice(0, 30)) {
      const val = typeof v === "string" ? v.trim().slice(0, 500) : "";
      if (val) extra[String(k).slice(0, 100)] = val;
    }
    records.push({ ...lead, quelle, extra });
  }

  if (records.length === 0) return { ok: true, inserted: 0, skipped: rows.length - invalid, invalid };

  const { data, error } = await supabase
    .from("companies")
    .upsert(records, { onConflict: "dedupe_key", ignoreDuplicates: true })
    .select("id");

  if (error) {
    console.error("CSV-Import fehlgeschlagen:", error.message);
    return { ok: false, error: `Import fehlgeschlagen: ${error.message}` };
  }

  const inserted = data?.length ?? 0;
  if (inserted > 0) {
    await supabase.from("activity_log").insert(
      data!.map((d) => ({ company_id: d.id, action: "import", details: { quelle } })),
    );
  }
  revalidatePath("/leads");
  return { ok: true, inserted, skipped: rows.length - invalid - inserted, invalid };
}

export async function updateLeadStatus(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  const status = formData.get("status");
  if (!uuid.test(id) || !isLeadStatus(status)) return;

  const { error } = await supabase.from("companies").update({ status }).eq("id", id);
  if (!error) {
    await supabase.from("activity_log").insert({ company_id: id, action: "status", details: { status } });
  }
  revalidatePath("/leads", "layout");
}

export type FormState = { error?: string; ok?: boolean } | undefined;

export async function saveLeadNotes(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();
  if (!uuid.test(id)) return { error: "Ungültiger Lead." };
  if (notes.length > 10000) return { error: "Notizen sind zu lang (max. 10'000 Zeichen)." };

  const { error } = await supabase.from("companies").update({ notes: notes || null }).eq("id", id);
  if (error) return { error: "Notizen konnten nicht gespeichert werden." };
  revalidatePath(`/leads/${id}`);
  return { ok: true };
}

export async function deleteLead(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  if (!uuid.test(id)) return;
  await supabase.from("companies").delete().eq("id", id);
  revalidatePath("/leads", "layout");
  redirect("/leads");
}

export type SearchState = { error?: string; ok?: boolean } | undefined;

/** Legt einen Auftrag "Lead-Suche" an. Der Worker auf dem Mac holt ihn ab. */
export async function startLeadSearch(_prev: SearchState, formData: FormData): Promise<SearchState> {
  const { supabase } = await requireCrmUser();
  const branche = String(formData.get("branche") ?? "").trim().slice(0, 120);
  const gewaehlt = formData.getAll("kanton").map(String).filter((k) => kantonName(k));
  const kantone = gewaehlt.includes("CH") ? ["CH"] : [...new Set(gewaehlt)];
  const ort = String(formData.get("ort") ?? "").trim().slice(0, 120);
  const hinweise = String(formData.get("hinweise") ?? "").trim().slice(0, 1000);
  const unbegrenzt = formData.get("unbegrenzt") === "on";
  const anzahl = unbegrenzt ? null : Math.round(Number(formData.get("anzahl") ?? 20));
  const nurOhneWebsite = formData.get("ohne_website") === "on";

  if (!branche) return { error: "Bitte eine Branche angeben." };
  if (!kantone.length) return { error: "Bitte mindestens einen Kanton wählen." };
  if (anzahl !== null && !(anzahl >= 1 && anzahl <= 500)) return { error: "Anzahl muss zwischen 1 und 500 liegen." };
  const namen = kantone.map((k) => kantonName(k) as string);
  const liste = namen.length > 1 ? `${namen.slice(0, -1).join(", ")} und ${namen.at(-1)}` : namen[0];
  const gebiet = kantone[0] === "CH" ? "Schweiz" : `${kantone.length > 1 ? "Kantone" : "Kanton"} ${liste}`;
  const region = (ort ? `${ort} (${gebiet})` : kantone[0] === "CH" ? "ganze Schweiz" : gebiet).slice(0, 400);

  const { error } = await supabase
    .from("jobs")
    .insert({ type: "lead_search", payload: { branche, region, kantone, ort, anzahl, unbegrenzt, hinweise, nurOhneWebsite } });
  if (error) {
    console.error("Auftrag anlegen fehlgeschlagen:", error.message);
    return { error: "Auftrag konnte nicht angelegt werden." };
  }
  revalidatePath("/agents");
  return { ok: true };
}

export async function cancelJob(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  if (!uuid.test(id)) return;
  await supabase.rpc("cancel_job", { p_id: id });
  revalidatePath("/agents");
}
