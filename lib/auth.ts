import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const getSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: crmUser } = await supabase
    .from("crm_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  return { supabase, user, authorized: Boolean(crmUser) };
});

export async function requireCrmUser() {
  const session = await getSession();
  if (!session.authorized) redirect("/kein-zugriff");
  return session;
}
