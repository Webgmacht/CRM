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

export async function requireCrmUser() {
  const session = await getSession();
  if (!session.authorized) redirect("/kein-zugriff");
  return session;
}
