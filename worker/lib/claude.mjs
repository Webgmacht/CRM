import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import readline from "node:readline";
import { config, db } from "./env.mjs";

/**
 * Abo-Auslastung aus den offiziellen rate_limit_event-Meldungen von Claude Code speichern
 * (5-Stunden-Fenster und Wochenlimit). Höchstens alle 20 s ein Schreibvorgang.
 */
let lastUsageWrite = 0;
async function saveUsage(info) {
  const w = info?.unifiedWindows;
  if (!w) return;
  if (Date.now() - lastUsageWrite < 20_000) return;
  lastUsageWrite = Date.now();
  const pick = (x) => (x ? { utilization: x.utilization ?? null, resetsAt: x.resetsAt ?? null, status: x.status ?? null } : null);
  const value = { five_hour: pick(w.five_hour), seven_day: pick(w.seven_day), status: info.status ?? null, at: new Date().toISOString() };
  await db.from("crm_settings").upsert({ key: "claude_usage", value }).then(
    () => {},
    () => {},
  );
}

/**
 * Startet Claude Code (Webgmacht-Profil, Abo-Login) im Druckmodus und liefert das strukturierte Ergebnis.
 * Claude darf nur die übergebenen Werkzeuge nutzen (keine Shell). Schreiben nur, wenn `writable` Dateien nennt,
 * und dann ausschliesslich diese Dateien im Arbeitsordner (andere Pfade lehnt Claude Code im Druckmodus ab).
 */
export function runClaude({ prompt, schema, allowedTools = [], writable = [], model, maxTurns = 120, onTool, signal, cwd }) {
  return new Promise((resolve, reject) => {
    mkdirSync(config.dataDir, { recursive: true });
    const childEnv = { ...process.env, CLAUDE_CONFIG_DIR: config.claudeConfigDir };
    for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_OAUTH_TOKEN", "SUPABASE_SECRET_KEY"]) {
      delete childEnv[k];
    }

    const args = [
      "-p", prompt,
      "--output-format", "stream-json", "--verbose",
      "--json-schema", JSON.stringify(schema),
      "--disallowedTools", "Bash", "NotebookEdit", "Task", ...(writable.length ? [] : ["Edit", "Write"]),
      "--strict-mcp-config",
      "--no-session-persistence",
      "--max-turns", String(maxTurns),
    ];
    const allowed = [...allowedTools, ...writable.flatMap((f) => [`Write(./${f})`, `Edit(./${f})`])];
    if (allowed.length) args.push("--allowedTools", ...allowed);
    if (model) args.push("--model", model);

    const child = spawn(config.claudeBin, args, { cwd: cwd ?? config.dataDir, env: childEnv, stdio: ["ignore", "pipe", "pipe"] });
    let result = null;
    let stderr = "";
    child.stderr.on("data", (d) => (stderr = (stderr + d).slice(-4000)));
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      let e;
      try {
        e = JSON.parse(line);
      } catch {
        return;
      }
      if (e.type === "assistant") {
        for (const b of e.message?.content ?? []) if (b.type === "tool_use") onTool?.(b.name, b.input ?? {});
      } else if (e.type === "rate_limit_event") {
        saveUsage(e.rate_limit_info);
      } else if (e.type === "result") {
        result = e;
      }
    });
    const abort = () => child.kill("SIGTERM");
    signal?.addEventListener("abort", abort, { once: true });
    child.on("error", reject);
    child.on("close", (code) => {
      signal?.removeEventListener("abort", abort);
      if (signal?.aborted) return reject(new Error(String(signal.reason ?? "abgebrochen")));
      if (!result) return reject(new Error(`Claude Code beendet (Code ${code}) ohne Ergebnis. ${stderr.trim().slice(-500)}`));
      if (result.is_error || !result.structured_output) {
        const msg = String(result.result ?? result.subtype ?? "unbekannter Fehler");
        return reject(new Error(/limit/i.test(msg) ? `Nutzungslimit des Claude-Abos erreicht: ${msg}` : `Claude Code: ${msg}`));
      }
      resolve({
        output: result.structured_output,
        usage: {
          duration_ms: result.duration_ms,
          turns: result.num_turns,
          cost_usd_equivalent: result.total_cost_usd,
          models: Object.keys(result.modelUsage ?? {}),
        },
      });
    });
  });
}
