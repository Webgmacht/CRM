"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCrmUser } from "@/lib/auth";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const MAX_BATCH = 200;

export type ActionResult = { ok?: boolean; error?: string; message?: string } | undefined;

const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && uuid.test(x)).slice(0, MAX_BATCH) : []);
const thenDraftOf = (v: unknown) => (v === "hoch" || v === "mittel" || v === "immer" ? v : null);

/** Website-Analyse oder Entwurf für mehrere Leads einplanen (ein Auftrag pro Lead). */
export async function queueForLeads(
  type: "analyze_website" | "generate_draft",
  companyIds: string[],
  options: { thenDraft?: string | null } = {},
): Promise<ActionResult> {
  const { supabase } = await requireCrmUser();
  const list = ids(companyIds);
  if (!list.length) return { error: "Keine Leads ausgewählt." };
  if (type !== "analyze_website" && type !== "generate_draft") return { error: "Unbekannter Auftrag." };
  const batch = randomUUID();
  const payload = type === "analyze_website" ? { then_draft: thenDraftOf(options.thenDraft) } : {};
  const { error } = await supabase.from("jobs").insert(list.map((company_id) => ({ type, company_id, batch_id: batch, payload })));
  if (error) return { error: `Aufträge konnten nicht angelegt werden: ${error.message}` };
  revalidatePath("/agents");
  revalidatePath("/leads", "layout");
  return { ok: true, message: `${list.length} ${type === "analyze_website" ? "Analysen" : "Entwürfe"} eingeplant.` };
}

/** Formular-Variante für einen einzelnen Lead (Detailseite). */
export async function queueSingle(formData: FormData) {
  const type = String(formData.get("type"));
  const id = String(formData.get("company_id") ?? "");
  if (!uuid.test(id) || (type !== "analyze_website" && type !== "generate_draft")) return;
  await queueForLeads(type, [id], { thenDraft: String(formData.get("then_draft") ?? "") || null });
  revalidatePath(`/leads/${id}`);
}

/** Pipeline: die nächsten N Leads ohne Analyse analysieren, optional danach Entwurf. */
export async function startPipeline(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireCrmUser();
  const anzahl = Math.round(Number(formData.get("anzahl") ?? 10));
  if (!(anzahl >= 1 && anzahl <= MAX_BATCH)) return { error: `Anzahl muss zwischen 1 und ${MAX_BATCH} liegen.` };
  const thenDraft = thenDraftOf(formData.get("then_draft"));
  const { data } = await supabase
    .from("companies")
    .select("id")
    .is("analyzed_at", null)
    .in("status", ["neu", "qualifiziert"])
    .order("created_at", { ascending: true })
    .limit(anzahl);
  const list = (data ?? []).map((d) => d.id);
  if (!list.length) return { error: "Keine Leads ohne Analyse gefunden." };
  return queueForLeads("analyze_website", list, { thenDraft });
}

export async function setDraftStatus(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  const companyId = String(formData.get("company_id") ?? "");
  const status = String(formData.get("status"));
  if (!uuid.test(id) || !["bereit", "freigegeben", "verworfen"].includes(status)) return;
  await supabase.from("website_drafts").update({ status }).eq("id", id);
  if (uuid.test(companyId)) {
    await supabase.from("activity_log").insert({ company_id: companyId, action: "draft_status", details: { status } });
    revalidatePath(`/leads/${companyId}`);
  }
}

// ---------- Kampagnen ----------

export async function createCampaign(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireCrmUser();
  const name = String(formData.get("name") ?? "").trim().slice(0, 200);
  const subject = String(formData.get("subject") ?? "").trim().slice(0, 300);
  const body = String(formData.get("body") ?? "").trim().slice(0, 20000);
  const followup = String(formData.get("followup_body") ?? "").trim().slice(0, 20000);
  const isTest = formData.get("is_test") === "on";
  if (!name || !subject || !body) return { error: "Name, Betreff und Text sind Pflicht." };

  const { data, error } = await supabase
    .from("campaigns")
    .insert({ name, subject, body, followup_body: followup || null, is_test: isTest, status: "wird angelegt" })
    .select("id")
    .single();
  if (error) return { error: `Kampagne konnte nicht gespeichert werden: ${error.message}` };
  await supabase.from("jobs").insert({ type: "instantly_campaign", payload: { campaign_id: data.id, action: "create" } });
  revalidatePath("/kampagnen");
  redirect(`/kampagnen/${data.id}`);
}

export async function campaignAction(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  const action = String(formData.get("action"));
  if (!uuid.test(id)) return;
  if (action === "activate" || action === "pause") {
    await supabase.from("jobs").insert({ type: "instantly_campaign", payload: { campaign_id: id, action } });
  } else if (action === "push") {
    await supabase.from("jobs").insert({ type: "push_instantly", payload: { campaign_id: id } });
  } else if (action === "sync") {
    await supabase.from("jobs").insert({ type: "instantly_sync", payload: {} });
  }
  revalidatePath(`/kampagnen/${id}`);
}

export async function syncInstantlyNow() {
  const { supabase } = await requireCrmUser();
  await supabase.from("jobs").insert({ type: "instantly_sync", payload: {} });
  revalidatePath("/antworten");
  revalidatePath("/agents");
}

/** Leads einer Kampagne hinzufügen: Claude schreibt die persönliche Einleitung, danach Übertragung nach Instantly. */
export async function addToCampaign(companyIds: string[], campaignId: string, testEmail?: string): Promise<ActionResult> {
  const { supabase } = await requireCrmUser();
  const list = ids(companyIds);
  if (!list.length) return { error: "Keine Leads ausgewählt." };
  if (!uuid.test(campaignId)) return { error: "Bitte eine Kampagne wählen." };
  const test = String(testEmail ?? "").trim().toLowerCase();
  if (test && !EMAIL.test(test)) return { error: "Test-E-Mail ist ungültig." };

  // Pro Auftrag höchstens 25 Leads (ein Claude-Aufruf)
  const chunks = [];
  for (let i = 0; i < list.length; i += 25) chunks.push(list.slice(i, i + 25));
  const batch = randomUUID();
  const { error } = await supabase.from("jobs").insert(
    chunks.map((c) => ({
      type: "write_outreach",
      batch_id: batch,
      company_id: c.length === 1 ? c[0] : null,
      payload: { campaign_id: campaignId, company_ids: c, test_email: test || null, push: true },
    })),
  );
  if (error) return { error: `Auftrag konnte nicht angelegt werden: ${error.message}` };
  revalidatePath("/agents");
  return { ok: true, message: test ? `Testlauf eingeplant: Die Mail geht an ${test}.` : `${list.length} Leads werden vorbereitet und übertragen.` };
}

// ---------- Antworten ----------

const CATEGORIES = ["interessiert", "spaeter", "kein_interesse", "abmeldung", "abwesenheit", "sonstiges"];

export async function updateReply(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  if (!uuid.test(id)) return;
  const patch: { category?: string; handled?: boolean } = {};
  const category = formData.get("category");
  if (typeof category === "string" && CATEGORIES.includes(category)) patch.category = category;
  const handled = formData.get("handled");
  if (handled === "true" || handled === "false") patch.handled = handled === "true";
  if (Object.keys(patch).length) await supabase.from("replies").update(patch).eq("id", id);
  revalidatePath("/antworten");
}

export async function requestReplySuggestion(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const id = String(formData.get("id") ?? "");
  if (!uuid.test(id)) return;
  await supabase.from("jobs").insert({ type: "reply_suggestion", payload: { reply_id: id } });
  revalidatePath("/antworten");
}

/** Antwort-Agent ein- oder ausschalten. */
export async function setAutoReply(formData: FormData) {
  const { supabase } = await requireCrmUser();
  const enabled = formData.get("enabled") === "true";
  await supabase.from("crm_settings").upsert({ key: "auto_reply", value: { enabled } });
  revalidatePath("/antworten");
}

/** Abo-Auslastung von Claude neu abfragen (kleiner Aufruf über den Worker). */
export async function refreshUsage() {
  const { supabase } = await requireCrmUser();
  const { count } = await supabase.from("jobs").select("id", { count: "exact", head: true }).eq("type", "usage_refresh").in("status", ["queued", "running"]);
  if (!count) await supabase.from("jobs").insert({ type: "usage_refresh", payload: {} });
  revalidatePath("/", "layout");
}

/** Worker auf dem Mac neu starten (beendet sich, launchd startet ihn sofort neu). */
export async function restartWorker() {
  const { supabase } = await requireCrmUser();
  await supabase.from("jobs").insert({ type: "worker_restart", payload: {} });
  revalidatePath("/agents");
}
