import { runClaude } from "../lib/claude.mjs";

/**
 * Auftrag: Abo-Auslastung auffrischen (nur auf Klick im CRM). Ein minimaler Aufruf mit dem kleinsten Modell;
 * Claude Code meldet dabei die aktuelle Auslastung, die runClaude speichert.
 */
export async function usageRefresh(job, progress, signal) {
  progress.step("Fragt die aktuelle Auslastung ab");
  const { usage } = await runClaude({
    prompt: "Antworte nur mit ok=true.",
    schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] },
    model: "haiku",
    maxTurns: 2,
    signal,
  });
  return { ok: true, usage };
}
