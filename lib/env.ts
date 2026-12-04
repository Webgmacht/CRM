export function supabaseEnv() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL und SUPABASE_PUBLISHABLE_KEY müssen in .env.local gesetzt sein.");
  }
  return { url, key };
}
