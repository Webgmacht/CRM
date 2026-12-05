import { appendFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cleanLeadInput } from "../../lib/leads.ts";
import { config, db } from "../lib/env.mjs";
import { runClaude } from "../lib/claude.mjs";

/**
 * Lead-Suche mit mehreren Agents.
 * Ein Planer teilt die Region in Teilgebiete auf; mehrere Such-Agents arbeiten parallel je ein Teilgebiet ab.
 * Abstimmung lokal auf dem Mac: Alle Agents lesen die gemeinsame Datei bekannt.txt, die der Koordinator
 * nach jedem Fund sofort ergänzt. Funde werden laufend gespeichert und erscheinen direkt im CRM.
 */

const FREEMAIL = /^(gmail|googlemail|bluewin|hotmail|outlook|live|gmx|yahoo|icloud|me|mac|sunrise|swissonline|hispeed|quickline|green|vtxmail|bluemail|protonmail|proton|web|t-online|aol|msn|mail|datacomm|tele2|freesurf|netplus|ticino|swisscom)\./i;
const PRO_AGENT = 20; // Leads pro Such-Agent: so bleibt jede Suche gründlich
const PARALLEL = Math.max(1, Number(process.env.LEAD_PARALLEL || 3));

const LEAD_SCHEMA = {
  type: "object",
  properties: {
    companies: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          branche: { type: "string" },
          adresse: { type: "string" },
          plz: { type: "string" },
          ort: { type: "string" },
          kanton: { type: "string" },
          website: { type: "string", description: "Leer, wenn die Firma keine eigene Website hat" },
          email: { type: "string" },
          telefon: { type: "string" },
          kontaktperson: { type: "string" },
          beschreibung: { type: "string", description: "1-2 Sätze: Angebot und Eindruck der Website" },
        },
        required: ["name", "ort"],
      },
    },
    hinweis: { type: "string", description: "Kurzer Hinweis, falls weniger gefunden wurden als verlangt" },
  },
  required: ["companies"],
};

const PLAN_SCHEMA = {
  type: "object",
  properties: { gebiete: { type: "array", items: { type: "string" } } },
  required: ["gebiete"],
};

// ---------- Duplikat-Erkennung (Domain, Name+Ort ohne Rechtsform, E-Mail, Telefon) ----------

const RECHTSFORM = /\b(gmbh|ag|sa|sarl|klg|kg|inh|inhaber|inhaberin|einzelfirma|genossenschaft|co)\b/g;
export const normName = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(RECHTSFORM, " ")
    .replace(/\s+/g, " ")
    .trim();
const normDomain = (w) => {
  if (!w) return "";
  try {
    return new URL(/^[a-z]+:\/\//i.test(w) ? w : `https://${w}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};
export const normPhone = (t) => {
  let d = String(t ?? "").replace(/\D/g, "");
  if (d.startsWith("0041")) d = d.slice(4);
  else if (d.startsWith("41") && d.length === 11) d = d.slice(2);
  d = d.replace(/^0/, "");
  return d.length >= 9 ? d : "";
};
export const keysOf = (c) =>
  [
    normDomain(c.website ?? c.domain) && `d:${normDomain(c.website ?? c.domain)}`,
    normName(c.name) && `n:${normName(c.name)}|${normName(c.ort)}`,
    c.email && `e:${String(c.email).toLowerCase().trim()}`,
    normPhone(c.telefon) && `t:${normPhone(c.telefon)}`,
  ].filter(Boolean);

async function loadExisting() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("companies").select("name, ort, domain, email, telefon, branche").range(from, from + 999);
    if (error) throw new Error(`Bestehende Leads konnten nicht geladen werden: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

const line = (c) => [c.name, c.ort, c.domain ?? normDomain(c.website), c.email, c.telefon].filter(Boolean).join(" | ");

// ---------- Ablauf ----------

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), reject(new Error(String(signal.reason ?? "abgebrochen")))), { once: true });
  });

const LIMIT_PAUSE_MS = 15 * 60_000;

export async function leadSearch(job, progress, signal) {
  const payload = job.payload ?? {};
  const { branche, region, anzahl = 20, hinweise = "", nurOhneWebsite = false, unbegrenzt = false } = payload;
  if (!branche || !region) throw new Error("Branche oder Region fehlt im Auftrag.");
  const suche = `${branche} in ${region}`;
  const quelle = `suche ${job.id.slice(0, 8)}: ${suche}`.slice(0, 200);

  // Nach einem Neustart (z.B. 03:00) nur noch den Rest suchen und bereits abgesuchte Gebiete überspringen.
  const { count: vorNeustart } = await db.from("companies").select("id", { count: "exact", head: true }).eq("job_id", job.id);
  const ziel = unbegrenzt ? Infinity : Math.max(0, anzahl - (vorNeustart ?? 0));
  const vergeben = Array.isArray(payload.vergeben) ? [...payload.vergeben] : [];

  const dir = path.join(config.dataDir, "suche", job.id);
  mkdirSync(dir, { recursive: true });
  const bekanntFile = path.join(dir, "bekannt.txt");

  const seen = new Set();
  const brancheLc = String(branche).toLowerCase();
  const sameBranch = [];
  for (const c of await loadExisting()) {
    for (const k of keysOf(c)) seen.add(k);
    if (String(c.branche ?? "").toLowerCase().includes(brancheLc)) sameBranch.push(line(c));
  }
  writeFileSync(bekanntFile, `# Bereits erfasste Firmen (wird laufend von allen Agents ergänzt)\n${sameBranch.join("\n")}\n`);

  let inserted = 0;
  let found = 0;
  let skipped = 0;
  let searches = 0;
  let fetches = 0;
  let agents = 0;
  const hinweisListe = [];
  const usage = { duration_ms: 0, turns: 0, cost_usd_equivalent: 0, models: new Set() };
  const addUsage = (u) => {
    usage.duration_ms += u?.duration_ms ?? 0;
    usage.turns += u?.turns ?? 0;
    usage.cost_usd_equivalent += u?.cost_usd_equivalent ?? 0;
    for (const m of u?.models ?? []) usage.models.add(m);
  };
  const gesamt = () => inserted + (vorNeustart ?? 0);

  /**
   * Claude-Aufruf mit Abo-Limit-Behandlung: Bei unbegrenzten Suchen wird bei erreichtem Limit gewartet
   * und danach weitergemacht (das Limit setzt sich nach einigen Stunden zurück), sonst abgebrochen.
   */
  async function claude(opts, tag) {
    for (;;) {
      try {
        return await runClaude({ ...opts, signal });
      } catch (e) {
        if (!unbegrenzt || !/Nutzungslimit/.test(e.message) || signal?.aborted) throw e;
        progress.step(`${tag}: Abo-Limit erreicht, wartet 15 Minuten und macht dann weiter (bisher ${gesamt()} Leads)`);
        await sleep(LIMIT_PAUSE_MS, signal);
      }
    }
  }

  /** Funde eines Agents prüfen, speichern und sofort allen anderen Agents bekannt machen. */
  async function save(raw) {
    const neu = [];
    for (const r of raw) {
      const l = cleanLeadInput(r ?? {});
      if (!l) continue;
      // Keine Website angegeben, aber Firmen-E-Mail: deren Domain ist fast immer die Website
      const domain = l.email?.split("@")[1];
      if (!l.website && domain && !FREEMAIL.test(domain)) l.website = `https://${domain}`;
      found++;
      const keys = keysOf(l);
      if (keys.some((k) => seen.has(k))) {
        skipped++;
        continue;
      }
      for (const k of keys) seen.add(k);
      neu.push({ ...l, quelle, job_id: job.id });
    }
    if (!neu.length) return;
    appendFileSync(bekanntFile, neu.map(line).join("\n") + "\n");
    const { data, error } = await db.from("companies").upsert(neu, { onConflict: "dedupe_key", ignoreDuplicates: true }).select("id");
    if (error) throw new Error(`Speichern fehlgeschlagen: ${error.message}`);
    const ids = data ?? [];
    inserted += ids.length;
    skipped += neu.length - ids.length;
    if (ids.length) {
      await db
        .from("activity_log")
        .insert(ids.map((d) => ({ company_id: d.id, job_id: job.id, actor: "lead-agent", action: "found", details: { suche } })));
    }
  }

  async function plan(n) {
    if (!unbegrenzt && n <= 1 && !vergeben.length) return [region];
    progress.step(`Plant ${n} ${vergeben.length ? "weitere " : ""}Teilgebiete für ${region}`);
    try {
      const { output, usage: u } = await claude(
        {
          prompt: [
            unbegrenzt
              ? `Nenne die nächsten ${n} Teilgebiete der Schweizer Region "${region}" für eine vollständige Firmensuche (Branche "${branche}").`
              : `Teile die Schweizer Region "${region}" für eine Firmensuche (Branche "${branche}") in ${n} Teilgebiete auf.`,
            unbegrenzt
              ? `Die Suche geht Gemeinde für Gemeinde durch die ganze Region. Jedes Teilgebiet ist EINE Gemeinde; grosse Städte (z.B. Bern, Basel, Biel, Thun) in einzelne Stadtteile oder Quartiere aufteilen; nur sehr kleine Nachbargemeinden (unter ca. 2000 Einwohner) zu höchstens 3 zusammenfassen. Niemals Bezirke, Verwaltungskreise oder Landesteile. Beginne mit den grössten Orten.`
              : `Teilgebiete = konkrete Gemeinden, Stadtkreise, Quartiere oder Gruppen benachbarter Gemeinden, die sich nicht überschneiden und zusammen die ganze Region abdecken. Grössere Orte eher einzeln, kleine Gemeinden zusammenfassen.`,
            (payload.kantone?.length ?? 0) > 1
              ? `Die Region umfasst mehrere Kantone: verteile die Teilgebiete über alle Kantone und nenne bei jedem Teilgebiet den Kanton (z.B. "Baden (AG)").`
              : ``,
            vergeben.length ? `Diese Teilgebiete wurden schon abgesucht. Wähle ausschliesslich Gemeinden oder Stadtteile, die darin nicht genannt sind:\n${vergeben.join("\n")}` : ``,
            unbegrenzt ? `Gib nur dann eine leere Liste zurück, wenn wirklich jede Gemeinde der Region in der obigen Liste steht.` : ``,
            `Gib nur die Liste der Teilgebiete zurück, jeweils kurz, z.B. "Winterthur Seen und Oberwinterthur".`,
          ]
            .filter(Boolean)
            .join("\n"),
          schema: PLAN_SCHEMA,
          model: config.searchModel || undefined,
          maxTurns: 4,
        },
        "Planer",
      );
      addUsage(u);
      const g = (output?.gebiete ?? []).map((s) => String(s).trim().slice(0, 150)).filter((s) => s && !vergeben.includes(s));
      if (g.length || unbegrenzt) return g.slice(0, n);
    } catch (e) {
      if (signal?.aborted || /Nutzungslimit/.test(e.message)) throw e;
      progress.step(`Planung fehlgeschlagen: ${e.message.slice(0, 120)}`);
      if (unbegrenzt) return [];
    }
    return Array.from({ length: n }, (_, i) => `${region} (Teil ${i + 1} von ${n}, wähle andere Orte als die übrigen Agents)`);
  }

  async function agent(nr, gebiet, soll, durchgang = 1) {
    agents++;
    const tag = `Agent ${nr} · ${gebiet.slice(0, 40)}${durchgang > 1 ? ` (Durchgang ${durchgang})` : ""}`;
    progress.step(`${tag}: gestartet (${soll} Leads)`);
    const prompt = [
      `Du bist einer von mehreren Recherche-Agents für webgmacht.ch, eine Schweizer Agentur, die KMU Websites zum Fixpreis baut.`,
      `Gesamtauftrag: Branche "${branche}" in "${region}". DEIN Teilgebiet: "${gebiet}".`,
      durchgang > 1
        ? `Dieses Teilgebiet wurde schon ${durchgang - 1}× abgesucht und hat noch mehr Firmen. Suche gezielt WEITERE (andere Suchbegriffe, Verzeichnis-Seiten 2, 3 usw., Nachbarquartiere des Gebiets).`
        : ``,
      unbegrenzt
        ? `Finde möglichst alle (bis ${soll}) echten, aktuell tätigen Unternehmen der Branche "${branche}" mit Sitz in deinem Teilgebiet.`
        : `Finde ${soll} echte, aktuell tätige Unternehmen der Branche "${branche}" mit Sitz in deinem Teilgebiet.`,
      nurOhneWebsite
        ? `Bevorzuge Unternehmen ohne eigene Website oder mit sichtbar veralteter, nicht mobilfreundlicher Website. Halte den Eindruck der Website in "beschreibung" fest.`
        : ``,
      hinweise ? `Zusätzliche Vorgaben: ${hinweise}` : ``,
      `Abstimmung mit den anderen Agents: Die Datei ./bekannt.txt enthält alle bereits erfassten Firmen und wird laufend ergänzt.`,
      `Lies sie mit Read zu Beginn und nochmals direkt vor deiner Antwort, und liefere keine Firma, die dort steht.`,
      `Vorgehen: Nutze WebSearch (z.B. Branchenverzeichnisse, Kartendienste, Suchresultate) und WebFetch auf die Websites der Firmen, um Kontaktdaten zu prüfen.`,
      `Regeln:`,
      `- Nur Angaben, die du tatsächlich gefunden hast. Nichts erfinden; unbekannte Felder leer lassen.`,
      `- website = die eigene Website der Firma (keine Verzeichnis- oder Social-Media-Seite). Ohne eigene Website: leer.`,
      `- email und telefon von der Website oder dem Eintrag der Firma. Keine geratenen Adressen.`,
      `- kanton als Kürzel (z.B. ZH, BE). branche kurz, z.B. "${branche}".`,
      `- Keine Ketten oder Filialen grosser Konzerne, keine doppelten Einträge.`,
      `Gib am Ende alle gefundenen Unternehmen strukturiert zurück.`,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      const { output, usage: u } = await claude(
        {
          prompt,
          schema: LEAD_SCHEMA,
          allowedTools: ["WebSearch", "WebFetch", "Read(./bekannt.txt)"],
          model: config.searchModel || undefined,
          cwd: dir,
          onTool(name, input) {
            if (name === "WebSearch") progress.step(`${tag}: sucht (${++searches}) ${input.query ?? ""}`);
            else if (name === "WebFetch") progress.step(`${tag}: prüft (${++fetches}) ${String(input.url ?? "").replace(/^https?:\/\//, "")}`);
            else if (name === "Read") progress.step(`${tag}: gleicht mit den anderen Agents ab`);
          },
        },
        tag,
      );
      addUsage(u);
      const raw = Array.isArray(output?.companies) ? output.companies : [];
      const vorher = inserted;
      await save(raw);
      progress.step(`${tag}: fertig, ${raw.length} gefunden, ${inserted - vorher} neu · gesamt ${gesamt()}${unbegrenzt ? "" : `/${anzahl}`}`);
      if (output?.hinweis && !unbegrenzt) hinweisListe.push(`${gebiet}: ${String(output.hinweis).slice(0, 200)}`);
      return inserted - vorher;
    } catch (e) {
      if (signal?.aborted) throw e;
      if (/Nutzungslimit/.test(e.message)) throw e;
      // Ein einzelner Agent darf scheitern, die anderen laufen weiter.
      progress.step(`${tag}: fehlgeschlagen (${e.message.slice(0, 150)})`);
      if (!unbegrenzt) hinweisListe.push(`${gebiet}: fehlgeschlagen`);
      return 0;
    }
  }

  let erschoepft = false;
  try {
    if (ziel === 0) {
      progress.step("Bereits vollständig (vor dem Neustart gefunden)");
    } else {
      progress.step(unbegrenzt ? `Unbegrenzte Suche gestartet: ${suche}` : `Suche gestartet: ${ziel} × ${suche}`);
      let nr = vergeben.length;
      if (unbegrenzt) {
        // Unbegrenzt: Gemeinde für Gemeinde. Ein Gebiet, das noch viele neue Firmen liefert, wird erneut abgesucht
        // (bis 4 Durchgänge). Ende erst, wenn der Planer keine Gemeinden mehr hat und nichts mehr offen ist,
        // oder drei Runden nacheinander nichts Neues bringen.
        const pending = [];
        const soll = PRO_AGENT + 5;
        let leereRunden = 0;
        for (let runde = 1; ; runde++) {
          if (pending.length < PARALLEL) {
            const gebiete = await plan(PARALLEL * 3);
            if (gebiete.length) {
              vergeben.push(...gebiete);
              // Abgesuchte Gebiete merken, damit ein Neustart (z.B. 03:00) nicht von vorn beginnt
              await db.from("jobs").update({ payload: { ...payload, vergeben } }).eq("id", job.id);
              pending.push(...gebiete.map((g) => ({ g, durchgang: 1 })));
            }
          }
          if (!pending.length) {
            erschoepft = true;
            break;
          }
          const batch = pending.splice(0, PARALLEL * 3);
          let neuInRunde = 0;
          await Promise.all(
            Array.from({ length: Math.min(PARALLEL, batch.length) }, async () => {
              while (batch.length) {
                if (signal?.aborted) throw new Error(String(signal.reason ?? "abgebrochen"));
                const item = batch.shift();
                const neu = await agent(++nr, item.g, soll, item.durchgang);
                neuInRunde += neu;
                if (neu >= soll * 0.6 && item.durchgang < 4) pending.push({ g: item.g, durchgang: item.durchgang + 1 });
              }
            }),
          );
          leereRunden = neuInRunde === 0 ? leereRunden + 1 : 0;
          if (leereRunden >= 3) {
            erschoepft = true;
            break;
          }
          progress.step(`Runde ${runde} fertig: bisher ${gesamt()} Leads, ${vergeben.length} Gebiete abgesucht.`);
        }
      } else {
        // Begrenzt: bis zu 3 Runden, bis die Anzahl erreicht ist.
        for (let runde = 1; runde <= 3 && inserted < ziel; runde++) {
          const gebiete = await plan(Math.ceil((ziel - inserted) / PRO_AGENT));
          if (!gebiete.length) break;
          vergeben.push(...gebiete);
          await db.from("jobs").update({ payload: { ...payload, vergeben } }).eq("id", job.id);
          const soll = Math.min(PRO_AGENT + 5, Math.ceil(((ziel - inserted) / gebiete.length) * 1.15));
          const queue = [...gebiete];
          await Promise.all(
            Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
              while (queue.length && inserted < ziel) {
                if (signal?.aborted) throw new Error(String(signal.reason ?? "abgebrochen"));
                await agent(++nr, queue.shift(), soll);
              }
            }),
          );
          if (inserted < ziel && runde < 3) progress.step(`Runde ${runde} fertig: ${inserted}/${ziel}. Sucht in weiteren Gebieten.`);
        }
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  progress.step(`Fertig: ${gesamt()} neue Leads von ${agents} Agents${erschoepft ? ", Region ausgeschöpft" : ""} (${skipped} Duplikate übersprungen)`);
  return {
    found,
    inserted: gesamt(),
    skipped,
    agents,
    erschoepft: erschoepft || undefined,
    hinweis: hinweisListe.join(" · ").slice(0, 1000) || undefined,
    searches,
    fetches,
    usage: { ...usage, models: [...usage.models] },
  };
}
