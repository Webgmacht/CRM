import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";
import { activity, db } from "../lib/env.mjs";
import { chromiumPath, newContext, uploadImage } from "../lib/browser.mjs";

const CURRENT_YEAR = new Date().getFullYear();

/** Liest Inhalte, Kontaktdaten, Bilder und Technik einer Seite aus (läuft im Browser). */
const EXTRACT = () => {
  const txt = (s) => (s || "").replace(/\s+/g, " ").trim();
  const meta = (n) => document.querySelector(`meta[name="${n}" i],meta[property="${n}" i]`)?.getAttribute("content") || "";
  const abs = (u) => {
    try {
      return new URL(u, location.href).href;
    } catch {
      return null;
    }
  };
  const bodyText = txt(document.body?.innerText || "");
  const uniq = (a) => [...new Set(a)];

  const headings = [...document.querySelectorAll("h1,h2,h3")]
    .map((h) => ({ tag: h.tagName.toLowerCase(), text: txt(h.innerText).slice(0, 200) }))
    .filter((h) => h.text)
    .slice(0, 40);

  const blocks = uniq(
    [...document.querySelectorAll("p, li, blockquote, td")]
      .filter((e) => !e.closest("nav, footer, script, style, noscript"))
      .map((e) => txt(e.innerText))
      .filter((t) => t.length > 25 && t.length < 1500),
  );
  let text = "";
  for (const b of blocks) {
    if (text.length + b.length > 6000) break;
    text += b + "\n";
  }

  const anchors = [...document.querySelectorAll("a[href]")];
  const emails = uniq([
    ...anchors.filter((a) => a.href.startsWith("mailto:")).map((a) => a.href.slice(7).split("?")[0].toLowerCase()),
    ...(bodyText.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).map((e) => e.toLowerCase()),
  ]).filter((e) => !/\.(png|jpe?g|gif|webp|svg)$/.test(e) && !/example|sentry|wixpress/.test(e)).slice(0, 5);
  const phones = uniq([
    ...anchors.filter((a) => a.href.startsWith("tel:")).map((a) => decodeURIComponent(a.href.slice(4))),
    ...(bodyText.match(/(?:\+41|0041|0)\s?\(?\d{2}\)?[\s./-]?\d{3}[\s./-]?\d{2}[\s./-]?\d{2}/g) || []),
  ]).slice(0, 4);

  const host = location.hostname.replace(/^www\./, "");
  const nav = uniq(
    [...document.querySelectorAll("nav a[href], header a[href]")]
      .map((a) => JSON.stringify({ text: txt(a.innerText).slice(0, 60), href: abs(a.getAttribute("href")) }))
  )
    .map((s) => JSON.parse(s))
    .filter((l) => l.text && l.href && new URL(l.href).hostname.replace(/^www\./, "") === host)
    .slice(0, 25);

  // Fotos: <img> (grösste srcset-Variante, Lazy-Loading-Attribute) und CSS-Hintergrundbilder (Slider, Hero-Bereiche)
  const largestSrc = (i) => {
    const set = i.getAttribute("srcset") || i.getAttribute("data-srcset") || "";
    let best = null;
    let bestW = 0;
    for (const part of set.split(",")) {
      const [u, d] = part.trim().split(/\s+/);
      const w = parseInt(d, 10) || 0;
      if (u && w >= bestW) {
        best = u;
        bestW = w;
      }
    }
    return abs(best || i.getAttribute("data-src") || i.getAttribute("data-lazy-src") || i.currentSrc || i.src);
  };
  const imgs = [...document.images]
    .filter((i) => {
      const r = i.getBoundingClientRect();
      const w = Math.max(i.naturalWidth, r.width);
      const h = Math.max(i.naturalHeight, r.height);
      return w >= 400 && h >= 260 && !/logo|icon|sprite|badge|siegel|award/i.test(i.src + i.alt + i.className);
    })
    .map((i) => ({ src: largestSrc(i), w: Math.max(i.naturalWidth, Math.round(i.getBoundingClientRect().width)), h: Math.max(i.naturalHeight, Math.round(i.getBoundingClientRect().height)), alt: txt(i.alt).slice(0, 120) }));
  const bgs = [...document.querySelectorAll("section, div, header, figure, a, li, span")]
    .slice(0, 4000)
    .map((e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 400 || r.height < 260) return null;
      const m = getComputedStyle(e).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/);
      return m ? { src: abs(m[1]), w: Math.round(r.width), h: Math.round(r.height), alt: "" } : null;
    })
    .filter(Boolean);
  const imgSeen = new Set();
  const images = [...imgs, ...bgs]
    .filter((i) => i.src && /^https?:/.test(i.src) && !/\.svg(\?|$)/i.test(i.src) && !imgSeen.has(i.src) && imgSeen.add(i.src))
    .slice(0, 24);
  const ogImage = abs(meta("og:image")) || null;

  const logoEl =
    [...document.querySelectorAll("img")].find((i) => /logo/i.test(`${i.src} ${i.alt} ${i.className} ${i.id} ${i.parentElement?.className}`)) ||
    document.querySelector("header img");
  const logo = logoEl && /^https?:/.test(logoEl.currentSrc || logoEl.src) ? logoEl.currentSrc || logoEl.src : null;

  const social = uniq(anchors.map((a) => a.href).filter((h) => /facebook\.com|instagram\.com|linkedin\.com|tiktok\.com|youtube\.com/i.test(h))).slice(0, 6);

  const footerText = txt(document.querySelector("footer")?.innerText || bodyText.slice(-1500));
  const yearMatch = (footerText + " " + bodyText.slice(-3000)).match(/(?:©|copyright|\(c\))\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/i);
  const copyrightYear = yearMatch ? Number(yearMatch[1]) : null;

  const html = document.documentElement.outerHTML.slice(0, 400000);
  const cms =
    (/wp-content|wp-includes/.test(html) && "WordPress") ||
    (/wixstatic|wix\.com/.test(html) && "Wix") ||
    (/jimdo/.test(html) && "Jimdo") ||
    (/squarespace/.test(html) && "Squarespace") ||
    (/webflow/.test(html) && "Webflow") ||
    (/shopify/.test(html) && "Shopify") ||
    (/typo3/i.test(html) && "TYPO3") ||
    (/joomla/i.test(html) && "Joomla") ||
    (meta("generator") ? meta("generator").slice(0, 40) : null);

  let hours = null;
  const hoursEl = [...document.querySelectorAll("h1,h2,h3,h4,h5,strong,b,p,span,div")].find((e) =>
    /öffnungszeiten|opening hours|geöffnet/i.test(e.textContent || "") && (e.textContent || "").length < 60,
  );
  if (hoursEl) hours = txt((hoursEl.closest("section, div, footer") || hoursEl.parentElement).innerText).slice(0, 500);

  const colors = uniq(
    [...document.querySelectorAll("header, nav, h1, h2, button, a[class*=btn], a[class*=button], .button, .btn, footer")]
      .slice(0, 40)
      .flatMap((e) => {
        const cs = getComputedStyle(e);
        return [cs.backgroundColor, cs.color];
      })
      .filter((c) => c && !/rgba\(0, 0, 0, 0\)|rgb\(255, 255, 255\)|rgb\(0, 0, 0\)|transparent/.test(c)),
  ).slice(0, 8);

  const address = (bodyText.match(/[A-ZÄÖÜ][\wäöüéè.\- ]{2,40}(?:strasse|str\.|weg|gasse|platz|rain|ring|allee)\s*\d+[a-z]?,?\s*(?:CH-)?\d{4}\s+[A-ZÄÖÜ][\wäöüéè\- ]{1,30}/) || [null])[0];

  return {
    title: txt(document.title).slice(0, 200),
    description: meta("description").slice(0, 400),
    lang: document.documentElement.lang || null,
    viewport: meta("viewport") || null,
    headings,
    text,
    emails,
    phones,
    address,
    nav,
    images,
    ogImage,
    logo,
    social,
    copyrightYear,
    cms,
    hasForm: Boolean(document.querySelector("form textarea, form input[type=email]")),
    hasMap: Boolean(document.querySelector('iframe[src*="google.com/maps"], iframe[src*="maps.google"], iframe[src*="map.search.ch"]')),
    hours,
    colors,
    wordCount: bodyText.split(" ").length,
  };
};

/** Cookie-Banner wegklicken, damit Screenshots die eigentliche Website zeigen. */
async function dismissCookieBanner(page) {
  const label = /^(alle )?(akzeptieren|zustimmen|annehmen|accept( all)?|alle zulassen|zulassen|einverstanden|ok|verstanden|ich stimme zu)$/i;
  try {
    const buttons = page.locator("button, a[role=button], [role=button], input[type=button]");
    const n = Math.min(await buttons.count(), 60);
    for (let i = 0; i < n; i++) {
      const b = buttons.nth(i);
      const t = ((await b.innerText({ timeout: 300 }).catch(() => "")) || (await b.getAttribute("value").catch(() => "")) || "").trim();
      if (label.test(t) && (await b.isVisible().catch(() => false))) {
        await b.click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(400);
        return true;
      }
    }
  } catch {
    // kein Banner
  }
  return false;
}

const SUBPAGE_HINT = /leistung|angebot|dienst|service|preise|preis|behandlung|produkte|über|ueber|about|team|wir|portrait|galerie|gallery|bilder|referenz|projekt|arbeiten|impression|portfolio/i;
const PHOTO_PAGE = /galerie|gallery|bilder|referenz|projekt|arbeiten|impression|portfolio|team/i;

async function runLighthouse(url) {
  const chrome = await chromeLauncher.launch({
    chromePath: chromiumPath(),
    chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"],
  });
  try {
    const run = await Promise.race([
      lighthouse(url, {
        port: chrome.port,
        output: "json",
        logLevel: "error",
        onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      }),
      new Promise((_, rej) => setTimeout(() => rej(new Error("Lighthouse Zeitlimit")), 90_000)),
    ]);
    const lhr = run.lhr;
    const pct = (k) => (lhr.categories[k]?.score == null ? null : Math.round(lhr.categories[k].score * 100));
    const num = (k) => lhr.audits[k]?.numericValue ?? null;
    return {
      performance: pct("performance"),
      accessibility: pct("accessibility"),
      best_practices: pct("best-practices"),
      seo: pct("seo"),
      lcp_ms: num("largest-contentful-paint") && Math.round(num("largest-contentful-paint")),
      cls: num("cumulative-layout-shift") != null ? Math.round(num("cumulative-layout-shift") * 1000) / 1000 : null,
      total_kb: num("total-byte-weight") && Math.round(num("total-byte-weight") / 1024),
    };
  } finally {
    await chrome.kill();
  }
}

/** Baukasten- und Verzeichnis-Plattformen: keine eigene Domain, meist Mini-Seiten. */
const PLATFORMS = [
  [/digitalone\.site$|localsearch|localcities/i, "localsearch"],
  [/jimdosite\.com$|jimdofree\.com$|jimdo\.com$/i, "Jimdo"],
  [/wixsite\.com$/i, "Wix"],
  [/business\.site$|sites\.google\.com$/i, "Google"],
  [/webnode\.|weebly\.com$|site123\.me$|godaddysites\.com$|mystrikingly\.com$|ueniweb\.com$|simplesite\.com$|wordpress\.com$|squarespace\.com$|one\.page$/i, "Baukasten"],
];

function scoreAndFindings({ checks, content, lh }) {
  const findings = [];
  let points = 100;
  const add = (level, text, minus) => {
    findings.push({ level, text });
    points -= minus;
  };

  const platform = PLATFORMS.find(([re]) => re.test(checks.host ?? ""));
  if (platform) add("kritisch", `Keine eigene Domain: Mini-Seite auf einer Plattform (${platform[1]}).`, 30);
  if (content.wordCount < 250) add("mittel", "Sehr wenig Inhalt, das Angebot wird kaum erklärt.", 8);
  if ((content.nav?.length ?? 0) <= 2) add("info", "Kaum Unterseiten (Angebot, Über uns, Kontakt fehlen).", 4);

  if (!checks.https) add("kritisch", "Keine verschlüsselte Verbindung (HTTPS). Browser zeigen «Nicht sicher» an.", 15);
  if (!content.viewport) add("kritisch", "Nicht für Smartphones optimiert (kein Viewport).", 15);
  if (checks.mobileOverflow) add("kritisch", "Auf dem Smartphone ist die Seite breiter als der Bildschirm (seitliches Scrollen).", 10);
  if (lh?.performance != null && lh.performance < 30) add("kritisch", `Sehr langsam auf Mobilgeräten (Performance ${lh.performance}/100).`, 15);
  else if (lh?.performance != null && lh.performance < 50) add("mittel", `Langsam auf Mobilgeräten (Performance ${lh.performance}/100).`, 10);
  if (lh?.lcp_ms && lh.lcp_ms > 4000) add("mittel", `Hauptinhalt erscheint erst nach ${(lh.lcp_ms / 1000).toFixed(1)} s.`, 5);
  if (lh?.seo != null && lh.seo < 80) add("mittel", `SEO-Grundlagen lückenhaft (SEO ${lh.seo}/100).`, 5);
  if (!content.title) add("mittel", "Kein Seitentitel für Google.", 5);
  if (!content.description) add("mittel", "Keine Meta-Beschreibung für Google-Suchresultate.", 5);
  if (content.copyrightYear && content.copyrightYear < CURRENT_YEAR - 4) {
    add("kritisch", `Seite wirkt veraltet (Copyright ${content.copyrightYear}).`, 15);
  } else if (content.copyrightYear && content.copyrightYear < CURRENT_YEAR - 1) {
    add("mittel", `Copyright-Jahr nicht aktuell (${content.copyrightYear}).`, 5);
  }
  if (checks.consoleErrors > 0) add("info", `${checks.consoleErrors} technische Fehler beim Laden (Konsole).`, 3);
  if (!content.emails.length && !content.phones.length && !content.hasForm) add("mittel", "Keine Kontaktmöglichkeit gefunden.", 5);
  if (!content.hasForm) add("info", "Kein Kontaktformular.", 2);
  if (checks.loadMs > 5000) add("mittel", `Lange Ladezeit (${(checks.loadMs / 1000).toFixed(1)} s).`, 5);
  if (lh?.accessibility != null && lh.accessibility < 70) add("info", `Barrierefreiheit schwach (${lh.accessibility}/100).`, 2);

  points = Math.max(0, Math.min(100, points));
  const lhValues = lh ? [lh.performance, lh.accessibility, lh.best_practices, lh.seo].filter((v) => v != null) : [];
  const lhAvg = lhValues.length ? lhValues.reduce((a, b) => a + b, 0) / lhValues.length : null;
  // Inhaltliche Mängel zählen stärker als die Technik: eine schnelle, aber dürftige Seite ist trotzdem ein guter Lead
  const score = Math.round(lhAvg == null ? points : 0.75 * points + 0.25 * lhAvg);
  const potential = score < 55 ? "hoch" : score < 75 ? "mittel" : "tief";
  if (!findings.length) findings.push({ level: "info", text: "Solide Website ohne grobe Mängel." });
  return { score, potential, findings };
}

/**
 * Analysiert die Website eines Leads. Speichert Analyse, Screenshots und Kennzahlen am Lead.
 * options.lighthouse=false überspringt Lighthouse (schneller, z.B. vor einem Entwurf).
 */
export async function analyzeCompany(company, { jobId = null, progress, lighthouse: withLighthouse = true } = {}) {
  const started = Date.now();
  const step = (t) => progress?.step(t);

  if (!company.website) {
    const { data } = await db
      .from("website_analyses")
      .insert({
        company_id: company.id,
        job_id: jobId,
        status: "keine_website",
        potential: "hoch",
        findings: [{ level: "kritisch", text: "Keine eigene Website gefunden." }],
        duration_ms: 0,
      })
      .select("id")
      .single();
    await db.from("companies").update({ website_score: null, potential: "hoch", analyzed_at: new Date().toISOString() }).eq("id", company.id);
    await activity(company.id, "analysis", { status: "keine_website" }, { jobId });
    step("Keine Website: Potenzial hoch");
    return { analysisId: data?.id, status: "keine_website", potential: "hoch" };
  }

  const url = /^https?:\/\//i.test(company.website) ? company.website : `https://${company.website}`;
  const desktop = await newContext("desktop");
  const mobile = await newContext("mobile");
  let analysis;
  try {
    step(`Öffne ${url.replace(/^https?:\/\//, "")}`);
    const page = await desktop.newPage();
    let consoleErrors = 0;
    page.on("console", (m) => m.type() === "error" && consoleErrors++);
    page.on("pageerror", () => consoleErrors++);
    const t0 = Date.now();
    let response;
    try {
      response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
    } catch (err) {
      const message = String(err.message || err).split("\n")[0].slice(0, 300);
      const { data } = await db
        .from("website_analyses")
        .insert({
          company_id: company.id,
          job_id: jobId,
          url,
          status: "fehler",
          error: message,
          potential: "mittel",
          findings: [{ level: "kritisch", text: "Website nicht erreichbar." }],
          duration_ms: Date.now() - started,
        })
        .select("id")
        .single();
      await db.from("companies").update({ potential: "mittel", analyzed_at: new Date().toISOString() }).eq("id", company.id);
      await activity(company.id, "analysis", { status: "fehler", error: message }, { jobId });
      step(`Website nicht erreichbar: ${message}`);
      return { analysisId: data?.id, status: "fehler", potential: "mittel" };
    }
    const loadMs = Date.now() - t0;
    await dismissCookieBanner(page);
    // Lazy-Loading-Bilder anstossen
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight && y < 8000; y += 700) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
      window.scrollTo(0, 0);
    }).catch(() => {});
    await page.waitForTimeout(500);

    const content = await page.evaluate(EXTRACT);
    const finalUrl = page.url();
    step("Inhalte und Kontaktdaten gelesen");
    const shotDesktop = await page.screenshot({ type: "jpeg", quality: 70 });

    // Unterseiten (Angebot, Über uns) für die Entwurfs-Texte
    const subpages = [];
    // Text-Unterseiten (Angebot, Über uns) und Bilder-Unterseiten (Galerie, Referenzen, Team)
    const candidates = content.nav.filter((n) => SUBPAGE_HINT.test(n.text) && n.href.split("#")[0] !== finalUrl.split("#")[0]);
    const picks = [...candidates.filter((n) => !PHOTO_PAGE.test(n.text)).slice(0, 3), ...candidates.filter((n) => PHOTO_PAGE.test(n.text)).slice(0, 2)];
    for (const l of picks) {
      try {
        await page.goto(l.href, { waitUntil: "domcontentloaded", timeout: 15_000 });
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight && y < 6000; y += 800) {
            window.scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 100));
          }
        }).catch(() => {});
        await page.waitForTimeout(300);
        const sub = await page.evaluate(EXTRACT);
        subpages.push({ title: l.text, url: l.href, text: sub.text.slice(0, 2000), images: sub.images.slice(0, PHOTO_PAGE.test(l.text) ? 14 : 6) });
        if (!content.hours && sub.hours) content.hours = sub.hours;
        for (const e of sub.emails) if (!content.emails.includes(e)) content.emails.push(e);
        for (const p of sub.phones) if (!content.phones.includes(p)) content.phones.push(p);
      } catch {
        // Unterseite nicht erreichbar: ignorieren
      }
    }
    if (subpages.length) step(`${subpages.length} Unterseiten gelesen`);

    // Mobile
    const mpage = await mobile.newPage();
    await mpage.goto(finalUrl, { waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => {});
    await mpage.waitForLoadState("networkidle", { timeout: 6_000 }).catch(() => {});
    await dismissCookieBanner(mpage);
    const mobileOverflow = await mpage
      .evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 8)
      .catch(() => false);
    const shotMobile = await mpage.screenshot({ type: "jpeg", quality: 70 }).catch(() => null);
    step("Mobile-Ansicht geprüft");

    let lh = null;
    if (withLighthouse) {
      step("Lighthouse läuft (Tempo, SEO, Barrierefreiheit)");
      lh = await runLighthouse(finalUrl).catch((e) => {
        step(`Lighthouse übersprungen: ${String(e.message).slice(0, 120)}`);
        return null;
      });
    }

    const checks = {
      https: finalUrl.startsWith("https://"),
      status: response?.status() ?? null,
      loadMs,
      consoleErrors,
      mobileOverflow,
      cms: content.cms,
      host: new URL(finalUrl).hostname.replace(/^www\./, ""),
    };
    const { score, potential, findings } = scoreAndFindings({ checks, content, lh });
    analysis = { checks, content: { ...content, subpages }, lh, score, potential, findings, finalUrl, shotDesktop, shotMobile };
  } finally {
    await desktop.close().catch(() => {});
    await mobile.close().catch(() => {});
  }

  const { data: row, error } = await db
    .from("website_analyses")
    .insert({
      company_id: company.id,
      job_id: jobId,
      url,
      final_url: analysis.finalUrl,
      status: "ok",
      score: analysis.score,
      potential: analysis.potential,
      lighthouse: analysis.lh ?? {},
      checks: analysis.checks,
      findings: analysis.findings,
      content: analysis.content,
      duration_ms: Date.now() - started,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Analyse speichern fehlgeschlagen: ${error.message}`);

  const base = `analyses/${company.id}/${row.id}`;
  const desktopPath = await uploadImage(`${base}-desktop.jpg`, analysis.shotDesktop);
  const mobilePath = analysis.shotMobile ? await uploadImage(`${base}-mobile.jpg`, analysis.shotMobile) : null;
  await db.from("website_analyses").update({ screenshot_desktop: desktopPath, screenshot_mobile: mobilePath }).eq("id", row.id);

  // Kennzahlen und fehlende Kontaktdaten am Lead ergänzen
  const patch = { website_score: analysis.score, potential: analysis.potential, analyzed_at: new Date().toISOString() };
  if (!company.email && analysis.content.emails[0]) patch.email = analysis.content.emails[0];
  if (!company.telefon && analysis.content.phones[0]) patch.telefon = analysis.content.phones[0].slice(0, 50);
  await db.from("companies").update(patch).eq("id", company.id);
  await activity(company.id, "analysis", { status: "ok", score: analysis.score, potential: analysis.potential }, { jobId });
  step(`Score ${analysis.score}/100, Potenzial ${analysis.potential}`);
  return { analysisId: row.id, status: "ok", score: analysis.score, potential: analysis.potential };
}

/** Auftrag: Website eines Leads analysieren, optional danach Entwurf anstossen. */
export async function analyzeWebsite(job, progress) {
  const companyId = job.company_id ?? job.payload?.company_id;
  const { data: company } = await db.from("companies").select("*").eq("id", companyId).maybeSingle();
  if (!company) throw new Error("Lead nicht gefunden.");
  progress.step(`Analyse: ${company.name}`);
  const res = await analyzeCompany(company, { jobId: job.id, progress });

  // Kette: Entwurf automatisch, wenn das Potenzial der Vorgabe entspricht
  // 'immer' (Testlauf): Entwurf unabhängig vom Potenzial
  const thenDraft = job.payload?.then_draft; // 'immer' | 'hoch' | 'mittel' | null
  const levels = thenDraft === "mittel" ? ["hoch", "mittel"] : thenDraft === "hoch" ? ["hoch"] : [];
  if (thenDraft === "immer" || levels.includes(res.potential)) {
    await db.from("jobs").insert({ type: "generate_draft", company_id: company.id, batch_id: job.batch_id, payload: { from_job: job.id } });
    progress.step("Entwurf eingeplant");
    res.draft_queued = true;
  }
  return res;
}

/**
 * Öffnet fremde Seiten über eine Firma (Verzeichniseinträge, Social-Media-Profile, Presseartikel)
 * und liefert die grossen Bilder darauf. Für Entwürfe von Firmen ohne eigene Fotos.
 */
export async function pageImages(urls, { perPage = 10 } = {}) {
  const ctx = await newContext("desktop");
  const out = [];
  try {
    const page = await ctx.newPage();
    for (const url of urls) {
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15_000 });
        await dismissCookieBanner(page);
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight && y < 5000; y += 800) {
            window.scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 120));
          }
        }).catch(() => {});
        await page.waitForTimeout(600);
        const c = await page.evaluate(EXTRACT);
        out.push(...c.images.slice(0, perPage).map((i) => ({ ...i, page: url })));
      } catch {
        // Seite nicht ladbar: überspringen
      }
    }
  } finally {
    await ctx.close().catch(() => {});
  }
  return out;
}
