import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/env";

/**
 * Öffentlicher Gesundheitsstatus für die Überwachung (GitHub Actions).
 * Liefert nur Kennzahlen, keine Daten. HTTP 503, wenn der Worker länger als 10 Minuten schweigt
 * oder ein Auftrag hängt.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const { url, key } = supabaseEnv();
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.rpc("worker_health");
  if (error || !data) {
    return Response.json({ ok: false, error: "Datenbank nicht erreichbar" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const h = data as { worker_last_seen_s: number | null; queued: number; running: number; stuck: number; failed_last_hour: number };
  const workerOnline = h.worker_last_seen_s !== null && h.worker_last_seen_s < 600;
  const ok = workerOnline && h.stuck === 0;
  return Response.json({ ok, worker_online: workerOnline, ...h }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
