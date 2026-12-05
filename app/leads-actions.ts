"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCrmUser } from "@/lib/auth";
import { cleanLeadInput, domainOf, isLeadStatus, kantonName, type LookupCandidate } from "@/lib/leads";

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

// ---------- Gezielte Firmensuche ----------

/** Legt einen Auftrag "Firmensuche" an: der Worker sucht eine bestimmte Firma (Name oder Website). */
export async function startCompanyLookup(_prev: SearchState, formData: FormData): Promise<SearchState> {
  const { supabase } = await requireCrmUser();
  const query = String(formData.get("query") ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  const ort = String(formData.get("ort") ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (query.length < 2) return { error: "Bitte einen Firmennamen oder eine Website angeben." };
  const { error } = await supabase.from("jobs").insert({ type: "company_lookup", payload: { query, ort } });
  if (error) {
    console.error("Firmensuche anlegen fehlgeschlagen:", error.message);
    return { error: "Auftrag konnte nicht angelegt werden." };
  }
  revalidatePath("/agents");
  return { ok: true };
}

/**
 * Übernimmt einen Treffer der Firmensuche als Lead und startet die Analyse.
 * - test: Lead wird als Test markiert (nie an echte Kampagnen), Analyse und danach immer ein Entwurf
 * - normal: Lead wie jeder andere, Analyse, Entwurf bei Potenzial hoch
 * Ist die Firma schon im CRM, wird der bestehende Lead verwendet (ein echter Lead wird nicht zum Test-Lead).
 */
export async function takeLookupCandidate(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const jobId = String(formData.get("job_id") ?? "");
  const index = Number(formData.get("index"));
  const mode = formData.get("mode") === "test" ? "test" : "normal";
  if (!uuid.test(jobId) || !Number.isInteger(index) || index < 0 || index > 9) return;

  const { data: job } = await supabase.from("jobs").select("type, payload, result").eq("id", jobId).maybeSingle();
  const cand = (job?.type === "company_lookup" ? (job.result as { candidates?: LookupCandidate[] } | null)?.candidates?.[index] : null) ?? null;
  const lead = cand ? cleanLeadInput(cand as Record<string, unknown>) : null;
  if (!lead) return;

  // Bestehenden Lead suchen (gleiche Domain, sonst gleicher Name am gleichen Ort)
  const domain = domainOf(lead.website);
  let companyId: string | null = null;
  if (domain) {
    const { data } = await supabase.from("companies").select("id").eq("domain", domain).maybeSingle();
    companyId = data?.id ?? null;
  }
  if (!companyId && cand?.existing_id && uuid.test(cand.existing_id)) {
    const { data } = await supabase.from("companies").select("id").eq("id", cand.existing_id).maybeSingle();
    companyId = data?.id ?? null;
  }
  if (!companyId) {
    const query = String((job?.payload as { query?: string } | null)?.query ?? "").slice(0, 150);
    const quelle = `${mode === "test" ? "testlauf" : "firmensuche"}: ${query}`.slice(0, 200);
    const { data, error } = await supabase
      .from("companies")
      .insert({ ...lead, quelle, is_test: mode === "test", job_id: jobId })
      .select("id")
      .single();
    if (error || !data) {
      // Gleicher Name am gleichen Ort (dedupe_key) bereits vorhanden
      const esc = (v: string) => v.replace(/[\\%_]/g, "\\$&");
      const { data: dup } = await supabase.from("companies").select("id").ilike("name", esc(lead.name)).ilike("ort", esc(lead.ort ?? "")).limit(1).maybeSingle();
      if (!dup) {
        console.error("Treffer übernehmen fehlgeschlagen:", error?.message);
        return;
      }
      companyId = dup.id;
    } else {
      companyId = data.id;
      await supabase.from("activity_log").insert({ company_id: companyId, action: "import", details: { quelle } });
    }
  }

  await supabase.from("jobs").insert({
    type: "analyze_website",
    company_id: companyId,
    payload: { then_draft: mode === "test" ? "immer" : "hoch" },
  });
  revalidatePath("/agents");
  revalidatePath("/leads", "layout");
  redirect(`/leads/${companyId}`);
}

/** Test-Markierung eines Leads ein- oder ausschalten (Test-Leads gehen nie an echte Kampagnen). */
export async function setLeadTest(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  if (!uuid.test(id)) return;
  const isTest = formData.get("is_test") === "true";
  await supabase.from("companies").update({ is_test: isTest }).eq("id", id);
  revalidatePath("/leads", "layout");
}
