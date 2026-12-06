#!/usr/bin/env node
/**
 * Rendert die neuesten Entwürfe aller Leads mit dem aktuellen Template neu (ohne Claude) und veröffentlicht sie.
 * Nutzen: nach Verbesserungen am Template. Aufruf im Ordner worker: npm run rerender
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { config, db, log } from "../lib/env.mjs";
import { deployPreviews, ensurePreviewRoot, previewUrl } from "../lib/previews.mjs";
import { renderSite } from "../template/render.mjs";
import { offerOverlay, withOffer } from "../template/offer.mjs";
import { paketFor } from "../lib/pakete.mjs";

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
  const dir = path.join(config.previewsDir, d.slug);
  if (!existsSync(dir)) continue;
  const overlay = offerOverlay({ company: d.companies, paket: await paketFor(d.company_id), previewUrl: previewUrl(d.slug) });
  // Individuell gestaltete Entwürfe stammen nicht aus dem Template: nur die webgmacht-Ebene austauschen
  if (d.template === "individuell") {
    const file = path.join(dir, "index.html");
    if (!existsSync(file)) continue;
    writeFileSync(file, withOffer(readFileSync(file, "utf8"), overlay));
    count++;
    continue;
  }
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
  writeFileSync(path.join(dir, "index.html"), withOffer(renderSite({ c: d.content, company: d.companies, img }), overlay));
  count++;
}
log(`${count} Entwürfe neu gerendert, veröffentliche...`);
await deployPreviews("Template-Update");
log("Fertig.");
