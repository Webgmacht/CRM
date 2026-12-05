import { readFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

export const HOME = os.homedir();
const CONFIG_DIR = path.join(HOME, ".config/webgmacht");

function readEnvFile(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  );
}

const readKey = (name) => {
  const f = path.join(CONFIG_DIR, name);
  return existsSync(f) ? readFileSync(f, "utf8").trim() : "";
};

export const env = { ...readEnvFile(path.join(CONFIG_DIR, "worker.env")), ...process.env };

if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
  console.error(`SUPABASE_URL und SUPABASE_SECRET_KEY fehlen in ${path.join(CONFIG_DIR, "worker.env")}`);
  process.exit(1);
}

export const config = {
  // Fester Name aus worker.env: macOS hängt bei Namenskonflikten im Netz "-1" an den Rechnernamen,
  // dann würde der Worker nach einem Neustart seine eigenen laufenden Aufträge nicht wiedererkennen.
  workerId: env.WORKER_ID || os.hostname().split(".")[0],
  claudeBin: env.CLAUDE_BIN || "claude",
  claudeConfigDir: env.WEBGMACHT_CLAUDE_CONFIG_DIR || path.join(HOME, ".claude-zweitaccount"),
  /** Modell für Entwürfe/Texte: schnell. Lead-Suche nutzt das Standardmodell des Profils. */
  draftModel: env.CLAUDE_MODEL_DRAFT || "sonnet",
  // Individuelles Design: eigenes Modell einstellbar (z.B. "opus" für noch mehr Qualität, dauert länger)
  designModel: env.CLAUDE_MODEL_DESIGN || env.CLAUDE_MODEL_DRAFT || "sonnet",
  searchModel: env.CLAUDE_MODEL || "",
  dataDir: path.join(HOME, ".local/share/webgmacht-worker"),
  previewsDir: path.join(HOME, ".local/share/webgmacht-worker/previews"),
  previewSiteId: env.NETLIFY_PREVIEW_SITE_ID || "",
  previewBaseUrl: (env.PREVIEW_BASE_URL || "").replace(/\/$/, ""),
  netlifyToken: readKey("netlify.key"),
  instantlyKey: readKey("instantly.key"),
};

export const db = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const log = (...a) => console.log(new Date().toISOString(), ...a);

/** Eintrag im Verlauf eines Leads. */
export async function activity(companyId, action, details = {}, { jobId = null, actor = "agent" } = {}) {
  if (!companyId) return;
  await db.from("activity_log").insert({ company_id: companyId, job_id: jobId, actor, action, details });
}
