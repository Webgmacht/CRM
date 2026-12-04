import { chromium, devices } from "playwright";
import { db } from "./env.mjs";

let browserPromise = null;

/** Ein gemeinsamer Chromium für alle Aufträge (jeder Auftrag bekommt einen eigenen Kontext). */
export async function getBrowser() {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    if (b?.isConnected()) return b;
  }
  browserPromise = chromium.launch({ headless: true });
  return browserPromise;
}

export async function closeBrowser() {
  const b = await browserPromise?.catch(() => null);
  await b?.close().catch(() => {});
  browserPromise = null;
}

export const chromiumPath = () => chromium.executablePath();

export const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
export const MOBILE = { ...devices["iPhone 13"] };

const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export async function newContext(kind = "desktop") {
  const browser = await getBrowser();
  const opts = kind === "mobile" ? MOBILE : { ...DESKTOP, userAgent: DESKTOP_UA };
  return browser.newContext({ ...opts, locale: "de-CH", ignoreHTTPSErrors: true });
}

/** Bild in den privaten Speicher laden, liefert den Pfad (oder null). */
export async function uploadImage(pathInBucket, buffer, contentType = "image/jpeg") {
  const { error } = await db.storage.from("media").upload(pathInBucket, buffer, { contentType, upsert: true });
  if (error) {
    console.error("Upload fehlgeschlagen:", pathInBucket, error.message);
    return null;
  }
  return pathInBucket;
}
