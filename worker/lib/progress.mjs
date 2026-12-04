import { db } from "./env.mjs";

/** Schreibt Fortschritt gebündelt (höchstens alle 2 s) in den Auftrag. */
export function progressWriter(jobId) {
  const entries = [];
  let progress = null;
  let timer = null;
  let closed = false;
  const flush = async () => {
    timer = null;
    await db.from("jobs").update({ progress, log: entries.slice(-80) }).eq("id", jobId);
  };
  return {
    step(text) {
      if (closed) return; // nach Abschluss (z.B. gestoppte Suche) keine späten Meldungen mehr
      const t = String(text).slice(0, 300);
      progress = t;
      entries.push({ at: new Date().toISOString(), text: t });
      if (!timer) timer = setTimeout(flush, 2000);
    },
    async done() {
      closed = true;
      if (timer) clearTimeout(timer);
      await flush();
    },
  };
}
