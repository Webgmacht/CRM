import type { LeadField } from "./leads";

/** Erkennt das Trennzeichen anhand der ersten Zeile (Excel CH exportiert meist mit Semikolon). */
function detectDelimiter(text: string) {
  const firstLine = text.slice(0, text.search(/\r?\n/) === -1 ? text.length : text.search(/\r?\n/));
  const counts = [";", ",", "\t", "|"].map((d) => ({ d, n: firstLine.split(d).length - 1 }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ",";
}

/** CSV nach RFC 4180 lesen: Anführungszeichen, verdoppelte Anführungszeichen und Zeilenumbrüche in Feldern. */
export function parseCsv(input: string): { headers: string[]; rows: string[][] } {
  const text = input.replace(/^﻿/, "");
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") {
      quoted = true;
    } else if (c === delimiter) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((v) => v.trim() !== ""));
  const [headerRow = [], ...data] = nonEmpty;
  const headers = headerRow.map((h, i) => h.trim() || `Spalte ${i + 1}`);
  return { headers, rows: data };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");

/** Typische Spaltennamen (normalisiert: klein, ohne Umlaute/Sonderzeichen). */
const SYNONYMS: Record<LeadField, string[]> = {
  name: ["firma", "firmenname", "unternehmen", "company", "companyname", "name", "betrieb", "geschaeft", "geschaft", "organisation", "kunde"],
  branche: ["branche", "industry", "kategorie", "category", "sektor", "taetigkeit", "tatigkeit", "rubrik"],
  website: ["website", "webseite", "homepage", "url", "web", "internet", "domain", "site"],
  email: ["email", "mail", "emailadresse", "e-mail", "mailadresse"],
  telefon: ["telefon", "tel", "phone", "telefonnummer", "phonenumber", "mobile", "natel", "handy"],
  kontaktperson: ["kontaktperson", "kontakt", "ansprechpartner", "ansprechperson", "inhaber", "contact", "contactname", "geschaeftsfuehrer", "vorname"],
  adresse: ["adresse", "strasse", "address", "street", "strassenr", "anschrift"],
  plz: ["plz", "postleitzahl", "zip", "zipcode", "postalcode", "postcode"],
  ort: ["ort", "stadt", "city", "gemeinde", "ortschaft", "town", "sitz"],
  kanton: ["kanton", "canton", "region", "state", "kt"],
  beschreibung: ["beschreibung", "description", "notiz", "bemerkung", "info", "zweck"],
};

/** Ordnet jeder Spalte ein Lead-Feld zu (oder null = nicht importieren). Jedes Feld höchstens einmal. */
export function guessMapping(headers: string[]): (LeadField | null)[] {
  const used = new Set<LeadField>();
  const result: (LeadField | null)[] = headers.map(() => null);
  // Erst exakte Treffer, dann Teiltreffer (z.B. "Firmen-Website" → website).
  for (const exact of [true, false]) {
    headers.forEach((h, i) => {
      if (result[i]) return;
      const n = norm(h);
      for (const [field, words] of Object.entries(SYNONYMS) as [LeadField, string[]][]) {
        if (used.has(field)) continue;
        const hit = exact ? words.includes(n) : words.some((w) => w.length > 3 && n.includes(w));
        if (hit) {
          result[i] = field;
          used.add(field);
          return;
        }
      }
    });
  }
  return result;
}
