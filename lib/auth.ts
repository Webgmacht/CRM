import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Login-Prüfung pro Anfrage (einmal, dank cache()).
 * getClaims prüft das Login-Token lokal mit dem öffentlichen ES256-Schlüssel von Supabase,
 * statt bei jedem Seitenaufruf den Auth-Server zu fragen. Das spart einen Weg zur Datenbank.
 */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const user = { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined };

  const { data: crmUser } = await supabase.from("crm_users").select("user_id").eq("user_id", user.id).maybeSingle();

  return { supabase, user, authorized: Boolean(crmUser) };
});

/**
 * Für Seiten (nur lesen): kein zusätzlicher Datenbank-Weg für die Berechtigung.
 * Das Layout prüft die CRM-Berechtigung (requireCrmUser) und leitet sonst um;
 * die Daten selbst schützt RLS, ein Nicht-CRM-Benutzer bekäme ohnehin leere Ergebnisse.
 * So laufen Berechtigungsprüfung und Seitenabfragen gleichzeitig statt nacheinander.
 */
export const getPageClient = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  return { supabase };
});

export async function requireCrmUser() {
  const session = await getSession();
  if (!session.authorized) redirect("/kein-zugriff");
  return session;
}
