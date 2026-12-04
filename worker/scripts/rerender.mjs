#!/usr/bin/env node
/**
 * Rendert die neuesten Entwürfe aller Leads mit dem aktuellen Template neu (ohne Claude) und veröffentlicht sie.
 * Nutzen: nach Verbesserungen am Template. Aufruf im Ordner worker: npm run rerender
 */
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { config, db, log } from "../lib/env.mjs";
import { deployPreviews, ensurePreviewRoot } from "../lib/previews.mjs";
import { renderSite } from "../template/render.mjs";

const { data: drafts, error } = await db
  .from("website_drafts")
  .select("company_id, slug, version, template, content, companies(*)")
  .order("created_at", { ascending: false });
if (error) throw error;

const seen = new Set();
let count = 0;
ensurePreviewRoot();
for (const d of drafts) {
  if (seen.has(d.company_id)) continue;
  seen.add(d.company_id);
  // Individuell gestaltete Entwürfe stammen nicht aus dem Template und bleiben unverändert
  if (d.template === "individuell") continue;
  const dir = path.join(config.previewsDir, d.slug);
  if (!existsSync(dir)) continue;
  const files = existsSync(path.join(dir, "img")) ? readdirSync(path.join(dir, "img")).map((f) => `img/${f}`) : [];
  const has = (f) => (f && files.includes(f) ? f : null);
  const logo = files.find((f) => f.startsWith("img/logo.")) ?? null;
  const ch = d.content.images ?? {};
  const img = {
    hero: has(ch.hero),
    about: has(ch.about),
    gallery: (ch.gallery ?? []).map(has).filter(Boolean),
    logo: logo && ch.logo_lesbar !== false ? logo : null,
  };
  writeFileSync(path.join(dir, "index.html"), renderSite({ c: d.content, company: d.companies, img }));
  count++;
}
log(`${count} Entwürfe neu gerendert, veröffentliche...`);
await deployPreviews("Template-Update");
log("Fertig.");
