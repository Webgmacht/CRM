import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { config } from "./env.mjs";

/** Grundgerüst der Preview-Site: Startseite ohne Inhalt, keine Indexierung durch Suchmaschinen. */
export function ensurePreviewRoot() {
  const dir = config.previewsDir;
  mkdirSync(dir, { recursive: true });
  const files = {
    "index.html": `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>webgmacht.ch Entwürfe</title><style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;color:#0a1530;background:#f5f7fb}a{color:#1e63ff}</style></head><body><p>Entwürfe von <a href="https://webgmacht.ch">webgmacht.ch</a></p></body></html>`,
    "robots.txt": "User-agent: *\nDisallow: /\n",
    "404.html": `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Entwurf nicht verfügbar</title><style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;color:#0a1530;background:#f5f7fb;text-align:center;padding:24px}a{color:#1e63ff}</style></head><body><div><h1 style="font-size:1.4rem">Dieser Entwurf ist nicht mehr verfügbar.</h1><p>Mehr über unsere Websites: <a href="https://webgmacht.ch">webgmacht.ch</a></p></div></body></html>`,
    // CSP: Entwürfe schreibt Claude selbst. Nur eigene Bilder, Google Fonts und die Karte; keine fremden Skripte,
    // keine Formulare, Verbindungen nur zum Kontakt-Endpunkt von webgmacht.ch (Offertformular der webgmacht-Ebene),
    // damit manipulierte Website-Inhalte nichts nach aussen senden können.
    _headers:
      "/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n" +
      "  Content-Security-Policy: default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "font-src https://fonts.gstatic.com; script-src 'unsafe-inline'; frame-src https://maps.google.com https://www.google.com; " +
      "connect-src https://webgmacht.ch; form-action 'none'; base-uri 'none'; frame-ancestors 'self'\n",
  };
  for (const [name, content] of Object.entries(files)) {
    const f = path.join(dir, name);
    if (!existsSync(f) || name === "_headers" || name === "404.html") writeFileSync(f, content);
  }
  return dir;
}

let chain = Promise.resolve();

/** Veröffentlicht den gesamten Preview-Ordner (Netlify lädt nur geänderte Dateien hoch). Läuft nacheinander. */
export function deployPreviews(message) {
  const run = () =>
    new Promise((resolve, reject) => {
      if (!config.previewSiteId || !config.netlifyToken) return reject(new Error("Preview-Site oder Netlify-Token fehlt."));
      const dir = ensurePreviewRoot();
      const child = spawn(
        "netlify",
        ["deploy", "--prod", "--no-build", "--json", "--dir", dir, "--site", config.previewSiteId, "--message", String(message).slice(0, 100)],
        // cwd = Preview-Ordner: sonst liest die CLI netlify.toml und Build-Reste des CRM und lädt dessen Funktionen mit hoch
        { cwd: dir, env: { ...process.env, NETLIFY_AUTH_TOKEN: config.netlifyToken }, stdio: ["ignore", "pipe", "pipe"] },
      );
      let out = "";
      let err = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err = (err + d).slice(-3000)));
      const timer = setTimeout(() => child.kill("SIGTERM"), 180_000);
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code !== 0) return reject(new Error(`Netlify-Deploy fehlgeschlagen: ${err.trim().slice(-400)}`));
        try {
          resolve(JSON.parse(out.slice(out.indexOf("{"))));
        } catch {
          resolve({});
        }
      });
    });
  const p = chain.then(run, run);
  chain = p.catch(() => {});
  return p;
}

export const previewUrl = (slug) => `${config.previewBaseUrl}/${slug}/`;
