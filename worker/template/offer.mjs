import { PAKETE } from "../lib/pakete.mjs";

/**
 * webgmacht-Ebene über jedem Entwurf: Leiste unten mit «Jetzt beauftragen» und ein Formular wie das Popup auf webgmacht.ch.
 * Paketübersicht, laufende Kosten (keine), Ablauf bis zur Freigabe, dann zwei Wege:
 *  - «Direkt beauftragen»: verbindlicher Auftrag mit Rechnungsadresse → https://webgmacht.ch/api/auftrag
 *    (CRM «Aufträge»; der Kunde landet auf seiner Statusseite webgmacht.ch/auftrag/<token> mit Online-Freigabe)
 *  - «Erst eine Frage stellen»: Anfrage → https://webgmacht.ch/api/kontakt (CRM «Anfragen», Quelle «entwurf»)
 * Angaben des Leads sind vorausgefüllt und bearbeitbar.
 * Alles mit Präfix wgm-, damit nichts mit dem Design des Entwurfs kollidiert. Zwischen Markern, damit
 * `npm run rerender` die Ebene in bestehenden Entwürfen austauschen kann.
 */

export const OFFER_START = "<!--wgm-offer-->";
export const OFFER_END = "<!--/wgm-offer-->";
export const CONTACT_URL = "https://webgmacht.ch/api/kontakt";
export const ORDER_URL = "https://webgmacht.ch/api/auftrag";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
// JSON sicher in <script> einbetten
const js = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/[\u2028\u2029]/g, " ");

/** Erste Kontaktperson («Tim Biedermann, Panat Ruangsri» → «Tim Biedermann»), ohne Klammerzusätze. */
const firstPerson = (s) =>
  String(s ?? "")
    .split(/[,;/]| und /)[0]
    .replace(/\(.*?\)/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);

const message = (company, previewUrl, paket) =>
  [
    "Guten Tag",
    "",
    `Uns gefällt der Entwurf für ${company.name}:`,
    previewUrl,
    "",
    `Wir interessieren uns für das Paket ${paket.name} (CHF ${paket.price}) und haben noch eine Frage:`,
    "",
  ].join("\n") + (company.telefon ? `\n\nSie erreichen uns auch unter ${company.telefon}.` : "");

const check = `<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M232.49 80.49l-128 128a12 12 0 0 1-17 0l-56-56a12 12 0 1 1 17-17L96 183 215.51 63.51a12 12 0 0 1 17 17Z"/></svg>`;
const bolt = `<svg width="13" height="13" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M215.79 118.17a8 8 0 0 0-5-5.66L153.18 90.9l14.66-73.33a8 8 0 0 0-13.69-7l-112 120a8 8 0 0 0 3 13l57.63 21.61-14.62 73.25a8 8 0 0 0 13.69 7l112-120a8 8 0 0 0 1.94-7.29Z"/></svg>`;

const cardIcon = `<svg width="18" height="18" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M128 24a104 104 0 1 0 104 104A104.11 104.11 0 0 0 128 24Zm45.66 85.66-56 56a8 8 0 0 1-11.32 0l-24-24a8 8 0 0 1 11.32-11.32L112 148.69l50.34-50.35a8 8 0 0 1 11.32 11.32Z"/></svg>`;

const STEPS = [
  ["Beauftragen", "hier online, verbindlich"],
  ["Rechnung", "kommt per E-Mail"],
  ["Umsetzung", "auf Basis dieses Entwurfs"],
  ["Freigabe", "Sie prüfen und geben online frei"],
  ["Aufschaltung", "auf Ihrer Domain"],
];

/** Slug des Entwurfs aus der Preview-URL (https://preview.webgmacht.ch/<slug>/) */
const slugOf = (url) => {
  try {
    return new URL(url).pathname.split("/").filter(Boolean)[0] ?? "";
  } catch {
    return "";
  }
};

export function offerOverlay({ company, paket, previewUrl, contactUrl = CONTACT_URL, orderUrl = ORDER_URL, agencyUrl = "https://webgmacht.ch" }) {
  const rec = PAKETE.find((p) => p.id === paket?.id) ?? PAKETE[0];
  const name = firstPerson(company.kontaktperson);
  const email = String(company.email ?? "").trim();
  const cards = PAKETE.map(
    (p) => `<label class="wgm-pkg${p.id === rec.id ? " wgm-sel" : ""}">
      <input type="radio" name="paket" value="${p.id}"${p.id === rec.id ? " checked" : ""}>
      <span class="wgm-pkg-top"><strong>${esc(p.name)}</strong>${p.id === rec.id ? `<em>Für Sie empfohlen</em>` : p.featured ? `<em class="wgm-pop">Beliebt</em>` : ""}</span>
      <span class="wgm-aud">${esc(p.audience)}</span>
      <span class="wgm-price"><small>CHF</small> ${esc(p.price)}</span>
      <span class="wgm-once">einmalig, Fixpreis</span>
      <span class="wgm-del">${bolt} Online in ${esc(p.delivery)}</span>
      <ul>${p.features.map((f) => `<li>${check}<span>${esc(f)}</span></li>`).join("")}</ul>
    </label>`,
  ).join("");

  const steps = STEPS.map(([t, d], i) => `<li><b>${i + 1}</b><span><strong>${t}</strong>${d}</span></li>`).join("");
  const f = (id, label, attrs, value = "", full = false) =>
    `<div class="wgm-f${full ? " wgm-full" : ""}"><label class="wgm-lbl" for="wgm-${id}">${label}</label><input id="wgm-${id}" ${attrs} value="${esc(value)}"><small></small></div>`;

  return `${OFFER_START}
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap">
<style>
.wgm-bar,.wgm-modal{--ws:#0b101b;--wi:#f2f5fa;--wm:#9ba7bc;--wl:rgb(255 255 255/.09);--wt:rgb(255 255 255/.035);--wbr:#2f7bff;--wbr2:#5b98ff;--wbs:rgb(47 123 255/.14);font-family:"Geist",ui-sans-serif,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;letter-spacing:normal;text-transform:none}
.wgm-bar *,.wgm-modal *{box-sizing:border-box;margin:0;padding:0;font-family:inherit}
.wgm-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483000;display:flex;align-items:center;gap:.6rem;background:rgba(5,7,13,.92);color:var(--wi);padding:.45rem .45rem .45rem 1.1rem;border-radius:999px;font-size:13.5px;line-height:1.3;box-shadow:0 18px 44px -14px rgba(0,0,0,.6),inset 0 1px 0 rgb(255 255 255/.08);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid var(--wl);max-width:calc(100% - 20px)}
.wgm-bar .wgm-note{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--wm)}
.wgm-bar .wgm-note b{color:var(--wi);font-weight:600}
.wgm-bar a.wgm-home{color:var(--wm);text-decoration:none;white-space:nowrap;font-weight:500}
.wgm-bar a.wgm-home:hover{color:var(--wi)}
.wgm-cta{display:inline-flex;align-items:center;gap:.45rem;border:0;cursor:pointer;background:var(--wbr);color:#fff;font-weight:600;font-size:14px;padding:.62rem 1.15rem;border-radius:999px;white-space:nowrap;box-shadow:0 8px 24px -8px rgb(47 123 255/.8);transition:transform .15s ease,background .15s ease;animation:wgm-pulse 2.6s ease-in-out 1.2s 3}
.wgm-cta:hover{background:#4a8cff;transform:translateY(-1px)}
.wgm-cta:focus-visible,.wgm-modal :focus-visible{outline:2px solid var(--wbr2);outline-offset:2px}
@keyframes wgm-pulse{0%,100%{box-shadow:0 8px 24px -8px rgb(47 123 255/.8)}50%{box-shadow:0 0 0 7px rgb(47 123 255/.22),0 8px 24px -8px rgb(47 123 255/.8)}}
.wgm-bar .wgm-s{display:none}
@media(max-width:640px){.wgm-bar{bottom:10px;padding:.35rem .35rem .35rem .85rem;font-size:12.5px;gap:.45rem}.wgm-bar .wgm-l{display:none}.wgm-bar .wgm-s{display:inline}.wgm-bar a.wgm-home{display:none}.wgm-cta{font-size:13px;padding:.55rem .9rem}}
.wgm-modal{position:fixed;inset:0;z-index:2147483001;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:16px;color:var(--wi);font-size:15px;line-height:1.5}
.wgm-modal.wgm-open{display:flex;animation:wgm-fade .2s ease}
@keyframes wgm-fade{from{opacity:0}to{opacity:1}}
@keyframes wgm-up{from{opacity:0;transform:translateY(18px) scale(.98)}to{opacity:1;transform:none}}
.wgm-box{position:relative;width:100%;max-width:900px;max-height:92vh;overflow-y:auto;background:linear-gradient(180deg,rgb(255 255 255/.05),rgb(255 255 255/.015)),var(--ws);border:1px solid var(--wl);border-radius:22px;box-shadow:0 40px 100px -30px rgba(0,0,0,.8),inset 0 1px 0 rgb(255 255 255/.08);animation:wgm-up .28s cubic-bezier(.2,.9,.3,1.2)}
.wgm-head{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;padding:22px 28px 18px;background:var(--ws);border-bottom:1px solid var(--wl)}
.wgm-head h2{font-size:clamp(22px,3vw,28px);font-weight:600;letter-spacing:-.02em;line-height:1.15;color:var(--wi)}
.wgm-head p{margin-top:6px;color:var(--wm);font-size:14px}
.wgm-x{flex:none;border:0;background:transparent;color:var(--wm);cursor:pointer;padding:8px;border-radius:10px;line-height:0}
.wgm-x:hover{background:var(--wt);color:var(--wi)}
.wgm-body{padding:24px 28px 28px}
.wgm-lbl{display:block;font-size:13.5px;font-weight:500;color:var(--wi);margin-bottom:8px}
.wgm-pkgs{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.wgm-pkg{position:relative;display:flex;flex-direction:column;cursor:pointer;border:1.5px solid var(--wl);background:var(--wt);border-radius:16px;padding:16px 16px 14px;transition:border-color .15s ease,background .15s ease}
.wgm-pkg:hover{border-color:rgb(47 123 255/.5)}
.wgm-pkg.wgm-sel{border-color:var(--wbr);background:var(--wbs)}
.wgm-pkg input{position:absolute;opacity:0;pointer-events:none}
.wgm-pkg-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
.wgm-pkg-top strong{font-size:17px;font-weight:600;color:var(--wi)}
.wgm-pkg-top em{font-style:normal;font-size:11px;font-weight:600;background:var(--wbr);color:#fff;border-radius:999px;padding:3px 9px;white-space:nowrap}
.wgm-pkg-top em.wgm-pop{background:transparent;color:var(--wbr2);border:1px solid rgb(91 152 255/.45)}
.wgm-aud{color:var(--wm);font-size:12.5px;margin-top:3px}
.wgm-price{margin-top:14px;font-size:30px;font-weight:600;letter-spacing:-.03em;color:var(--wi);font-variant-numeric:tabular-nums}
.wgm-price small{font-size:13px;font-weight:500;color:var(--wm);letter-spacing:0}
.wgm-once{font-size:11.5px;color:var(--wm)}
.wgm-del{display:inline-flex;align-items:center;gap:6px;width:fit-content;margin-top:10px;font-size:11.5px;font-weight:500;color:var(--wi);background:var(--wbs);border:1px solid rgb(47 123 255/.4);border-radius:999px;padding:3px 10px}
.wgm-del svg{color:var(--wbr2)}
.wgm-pkg ul{list-style:none;display:grid;gap:6px;margin-top:12px;padding-top:12px;border-top:1px solid var(--wl);font-size:12.5px;color:var(--wm)}
.wgm-pkg li{display:flex;gap:7px;align-items:flex-start}
.wgm-pkg li svg{flex:none;margin-top:1px;color:var(--wbr2)}
.wgm-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:22px}
.wgm-f{display:flex;flex-direction:column}
.wgm-f.wgm-full{grid-column:1/-1}
.wgm-f input,.wgm-f textarea{width:100%;border:1px solid var(--wl);background:var(--wt);color:var(--wi);border-radius:10px;padding:10px 12px;font-size:14.5px;line-height:1.45;transition:border-color .15s ease,box-shadow .15s ease}
.wgm-f textarea{resize:vertical;min-height:130px}
.wgm-f input::placeholder,.wgm-f textarea::placeholder{color:#6b778c}
.wgm-f input:focus,.wgm-f textarea:focus{outline:none;border-color:var(--wbr);box-shadow:0 0 0 3px rgb(47 123 255/.25)}
.wgm-f.wgm-err input,.wgm-f.wgm-err textarea{border-color:#f87171;background:rgb(239 68 68/.06)}
.wgm-f small{color:#fca5a5;font-size:12px;margin-top:4px}
.wgm-hint{margin-top:16px;font-size:12.5px;color:var(--wm)}
.wgm-alert{display:none;margin-top:16px;border:1px solid rgb(248 113 113/.3);background:rgb(239 68 68/.1);color:#fecaca;border-radius:10px;padding:10px 12px;font-size:13px}
.wgm-alert a{color:#fff;font-weight:600}
.wgm-send{margin-top:18px;width:100%;display:flex;align-items:center;justify-content:center;gap:8px;border:0;cursor:pointer;background:var(--wbr);color:#fff;font-weight:600;font-size:15px;padding:13px 18px;border-radius:12px;box-shadow:0 10px 30px -10px rgb(47 123 255/.8);transition:background .15s ease}
.wgm-send:hover{background:#4a8cff}
.wgm-send:disabled{opacity:.6;cursor:default}
.wgm-legal{margin-top:12px;text-align:center;font-size:12px;color:var(--wm)}
.wgm-legal a{color:var(--wbr2);text-decoration:none}
.wgm-done{display:none;text-align:center;padding:48px 28px 56px}
.wgm-done svg{color:var(--wbr2);margin:0 auto}
.wgm-done h3{margin-top:18px;font-size:28px;font-weight:600;letter-spacing:-.02em;color:var(--wi)}
.wgm-done p{margin:10px auto 0;max-width:48ch;color:var(--wm)}
.wgm-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;opacity:0}
@media(max-width:760px){.wgm-modal{align-items:flex-end;padding:0}.wgm-box{border-radius:20px 20px 0 0;max-height:94vh}.wgm-head{padding:18px 18px 14px}.wgm-body{padding:18px}.wgm-pkgs{grid-template-columns:1fr}.wgm-pkg ul{display:none}.wgm-pkg.wgm-sel ul{display:grid}.wgm-grid{grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){.wgm-cta,.wgm-modal.wgm-open,.wgm-box{animation:none}}
.wgm-costs{display:flex;gap:12px;align-items:flex-start;margin-top:16px;border:1px solid rgb(47 123 255/.35);background:var(--wbs);border-radius:14px;padding:13px 16px;font-size:13.5px;color:var(--wm)}
.wgm-costs svg{flex:none;color:var(--wbr2);margin-top:1px}
.wgm-costs strong{color:var(--wi);font-weight:600}
.wgm-steps{list-style:none;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:16px}
.wgm-steps li{display:flex;gap:8px;align-items:flex-start;font-size:12px;color:var(--wm);line-height:1.35}
.wgm-steps b{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:999px;background:var(--wt);border:1px solid var(--wl);color:var(--wi);font-size:11.5px;font-weight:600}
.wgm-steps strong{display:block;color:var(--wi);font-weight:600;font-size:12.5px}
.wgm-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:22px;padding:4px;border:1px solid var(--wl);background:var(--wt);border-radius:12px}
.wgm-tabs button{border:0;cursor:pointer;background:transparent;color:var(--wm);font-weight:600;font-size:14px;padding:9px 10px;border-radius:9px}
.wgm-tabs button[aria-selected=true]{background:var(--wbr);color:#fff}
.wgm-only-q{display:none}.wgm-q .wgm-only-q{display:flex}.wgm-q .wgm-only-o{display:none}
.wgm-chk{display:flex;gap:10px;align-items:flex-start;margin-top:16px;font-size:13.5px;color:var(--wi);cursor:pointer}
.wgm-chk input{flex:none;width:18px;height:18px;margin-top:1px;accent-color:var(--wbr)}
.wgm-chk.wgm-err{color:#fca5a5}
.wgm-done a.wgm-status{display:inline-flex;margin-top:22px;background:var(--wbr);color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px}
@media(max-width:760px){.wgm-steps{grid-template-columns:1fr;gap:6px}.wgm-steps li{align-items:center}.wgm-steps strong{display:inline;margin-right:5px}}
</style>
<div class="wgm-bar" role="region" aria-label="Hinweis von webgmacht.ch">
  <span class="wgm-note wgm-l">Unverbindlicher Entwurf für <b>${esc(company.name)}</b></span>
  <span class="wgm-note wgm-s">Entwurf</span>
  <a class="wgm-home" href="${esc(agencyUrl)}" target="_blank" rel="noopener">webgmacht.ch</a>
  <button type="button" class="wgm-cta" data-wgm-open><span class="wgm-l">Gefällt Ihnen der Entwurf? Jetzt beauftragen</span><span class="wgm-s">Jetzt beauftragen</span></button>
</div>
<div class="wgm-modal" id="wgm-offerte" role="dialog" aria-modal="true" aria-labelledby="wgm-title" hidden>
  <div class="wgm-box">
    <div class="wgm-head">
      <div><h2 id="wgm-title" tabindex="-1" style="outline:none">Website für ${esc(company.name)} beauftragen</h2><p>Fixpreis, keine laufenden Kosten, vollständig online. Ihre Angaben sind schon eingetragen, Sie können alles anpassen.</p></div>
      <button type="button" class="wgm-x" data-wgm-close aria-label="Schliessen"><svg width="22" height="22" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M208.49 191.51a12 12 0 0 1-17 17L128 145l-63.51 63.49a12 12 0 0 1-17-17L111 128 47.51 64.49a12 12 0 0 1 17-17L128 111l63.51-63.52a12 12 0 0 1 17 17L145 128Z"/></svg></button>
    </div>
    <form class="wgm-body" novalidate>
      <span class="wgm-lbl">Paket wählen *</span>
      <div class="wgm-pkgs" role="radiogroup" aria-label="Paket">${cards}</div>
      <div class="wgm-costs">${cardIcon}<span><strong>Keine laufenden Kosten.</strong> Hosting übernehmen wir ohne Abo. Ihre Domain bleibt bei Ihrem bisherigen Anbieter. Ihre bisherige Website bleibt bis zur Aufschaltung unverändert.</span></div>
      <ol class="wgm-steps" aria-label="Ablauf">${steps}</ol>
      <div class="wgm-tabs" role="tablist" aria-label="Wie möchten Sie weiter?">
        <button type="button" role="tab" aria-selected="true" data-wgm-mode="o">Direkt beauftragen</button>
        <button type="button" role="tab" aria-selected="false" data-wgm-mode="q">Erst eine Frage stellen</button>
      </div>
      <div class="wgm-grid">
        ${f("name", "Name *", 'name="name" autocomplete="name" maxlength="200" placeholder="Ihr Name"', name)}
        ${f("email", "E-Mail *", 'name="email" type="email" autocomplete="email" maxlength="320" placeholder="name@firma.ch"', email)}
        ${f("firma", "Firma *", 'name="firma" autocomplete="organization" maxlength="200"', company.name, true)}
        <div class="wgm-f wgm-full wgm-only-o"><label class="wgm-lbl" for="wgm-strasse">Strasse und Nr. *</label><input id="wgm-strasse" name="strasse" autocomplete="street-address" maxlength="200" value="${esc(company.adresse ?? "")}"><small></small></div>
        <div class="wgm-f wgm-only-o"><label class="wgm-lbl" for="wgm-plz">PLZ *</label><input id="wgm-plz" name="plz" inputmode="numeric" autocomplete="postal-code" maxlength="5" value="${esc(String(company.plz ?? "").replace(/\D/g, "").slice(0, 5))}"><small></small></div>
        <div class="wgm-f wgm-only-o"><label class="wgm-lbl" for="wgm-ort">Ort *</label><input id="wgm-ort" name="ort" autocomplete="address-level2" maxlength="100" value="${esc(company.ort ?? "")}"><small></small></div>
        <div class="wgm-f wgm-full wgm-only-o"><label class="wgm-lbl" for="wgm-wunsch">Wünsche zum Entwurf <span style="color:var(--wm);font-weight:400">(optional)</span></label><textarea id="wgm-wunsch" name="wunsch" rows="3" maxlength="5000" placeholder="z.B. andere Farbe, eigene Fotos, zusätzliche Seite"></textarea><small></small></div>
        <div class="wgm-f wgm-full wgm-only-q"><label class="wgm-lbl" for="wgm-msg">Ihre Frage *</label><textarea id="wgm-msg" name="nachricht" rows="6" maxlength="5000">${esc(message(company, previewUrl, rec))}</textarea><small></small></div>
      </div>
      <input class="wgm-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      <label class="wgm-chk wgm-only-o"><input type="checkbox" name="agb"><span>Ich beauftrage webgmacht.ch verbindlich mit dem Paket <b class="wgm-cur-pkg">${esc(rec.name)}</b> zum einmaligen Fixpreis von <b class="wgm-cur-price">CHF ${esc(rec.price)}</b>. Die Rechnung erhalte ich per E-Mail.</span></label>
      <p class="wgm-hint wgm-only-q">Unverbindlich. Wir antworten innert 1–2 Werktagen per E-Mail.</p>
      <div class="wgm-alert" role="alert"></div>
      <button type="submit" class="wgm-send"><span>Verbindlich beauftragen</span> <svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M231.4 44.34a16 16 0 0 0-19.74-11.12h-.11L19.64 91.5a16 16 0 0 0-2.49 29.8L102 161.44l40.14 84.85a15.85 15.85 0 0 0 14.38 9.14q.69 0 1.38-.06a15.88 15.88 0 0 0 14-11.51l58.3-191.91v-.11a16 16 0 0 0-.8-7.5Z"/></svg></button>
      <p class="wgm-legal">Mit dem Absenden akzeptieren Sie unsere <a href="${esc(agencyUrl)}/datenschutz" target="_blank" rel="noopener">Datenschutzbestimmungen</a>.</p>
    </form>
    <div class="wgm-done" role="status">
      <svg width="56" height="56" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M173.66 98.34a8 8 0 0 1 0 11.32l-56 56a8 8 0 0 1-11.32 0l-24-24a8 8 0 0 1 11.32-11.32L112 148.69l50.34-50.35a8 8 0 0 1 11.32 0ZM232 128A104 104 0 1 1 128 24a104.11 104.11 0 0 1 104 104Zm-16 0a88 88 0 1 0-88 88 88.1 88.1 0 0 0 88-88Z"/></svg>
      <h3>Vielen Dank!</h3>
      <p class="wgm-done-txt"></p>
      <a class="wgm-status" href="#" target="_blank" rel="noopener" hidden>Zu Ihrer Auftragsseite</a>
    </div>
  </div>
</div>
<script>
(function(){
var D=${js({ url: contactUrl, orderUrl, slug: slugOf(previewUrl), kontakt: `${agencyUrl}/kontakt`, pakete: PAKETE.map((p) => ({ id: p.id, name: p.name, price: p.price })), firma: company.name, preview: previewUrl, tel: company.telefon ?? "" })};
var modal=document.getElementById('wgm-offerte');if(!modal)return;
var form=modal.querySelector('form'),done=modal.querySelector('.wgm-done'),alertBox=modal.querySelector('.wgm-alert'),send=modal.querySelector('.wgm-send'),label=send.querySelector('span'),msg=form.elements.nachricht,last=null,edited=false,mode='o';
function pkg(){var r=form.querySelector('input[name=paket]:checked');return r?D.pakete.filter(function(p){return p.id===r.value})[0]:null}
function text(p){return ['Guten Tag','','Uns gefällt der Entwurf für '+D.firma+':',D.preview,'','Wir interessieren uns für das Paket '+p.name+' (CHF '+p.price+') und haben noch eine Frage:',''].join('\\n')+(D.tel?'\\n\\nSie erreichen uns auch unter '+D.tel+'.':'')}
function btn(){var p=pkg();label.textContent=mode==='o'?'Verbindlich beauftragen'+(p?' · CHF '+p.price:''):'Frage senden'}
function setMode(m){mode=m;form.classList.toggle('wgm-q',m==='q');modal.querySelectorAll('[data-wgm-mode]').forEach(function(b){b.setAttribute('aria-selected',String(b.getAttribute('data-wgm-mode')===m))});alertBox.style.display='none';btn()}
function open(){last=document.activeElement;modal.hidden=false;modal.classList.add('wgm-open');document.documentElement.style.overflow='hidden';var box=modal.querySelector('.wgm-box');box.scrollTop=0;setTimeout(function(){document.getElementById('wgm-title').focus({preventScroll:true});box.scrollTop=0},60)}
function close(){modal.classList.remove('wgm-open');modal.hidden=true;document.documentElement.style.overflow='';if(last&&last.focus)last.focus()}
document.querySelectorAll('[data-wgm-open]').forEach(function(b){b.addEventListener('click',open)});
modal.querySelectorAll('[data-wgm-close]').forEach(function(b){b.addEventListener('click',close)});
modal.querySelectorAll('[data-wgm-mode]').forEach(function(b){b.addEventListener('click',function(){setMode(b.getAttribute('data-wgm-mode'))})});
modal.addEventListener('click',function(e){if(e.target===modal)close()});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&modal.classList.contains('wgm-open'))close()});
msg.addEventListener('input',function(){edited=true});
form.querySelectorAll('input[name=paket]').forEach(function(r){r.addEventListener('change',function(){form.querySelectorAll('.wgm-pkg').forEach(function(l){l.classList.toggle('wgm-sel',l.querySelector('input').checked)});var p=pkg();if(p){form.querySelector('.wgm-cur-pkg').textContent=p.name;form.querySelector('.wgm-cur-price').textContent='CHF '+p.price;if(!edited)msg.value=text(p)}btn()})});
function err(name,t){var el=form.elements[name],f=el.closest('.wgm-f')||el.closest('.wgm-chk');f.classList.toggle('wgm-err',!!t);var s=f.querySelector('small');if(s)s.textContent=t||'';return !t}
function val(n){return form.elements[n].value.trim()}
function fail(t){alertBox.textContent=t+' ';var a=document.createElement('a');a.href=D.kontakt;a.target='_blank';a.rel='noopener';a.textContent='Stattdessen über webgmacht.ch/kontakt';alertBox.appendChild(a);alertBox.style.display='block'}
form.addEventListener('submit',function(e){
  e.preventDefault();alertBox.style.display='none';
  var p=pkg(),ok=true;
  ok=err('name',val('name')?'':'Bitte geben Sie Ihren Namen an.')&&ok;
  ok=err('email',/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$/.test(val('email'))?'':'Gültige E-Mail erforderlich.')&&ok;
  ok=err('firma',val('firma')?'':'Bitte geben Sie die Firma an.')&&ok;
  var body;
  if(mode==='o'){
    ok=err('strasse',val('strasse')?'':'Für die Rechnung erforderlich.')&&ok;
    ok=err('plz',/^\\d{4,5}$/.test(val('plz'))?'':'4-stellige PLZ.')&&ok;
    ok=err('ort',val('ort')?'':'Für die Rechnung erforderlich.')&&ok;
    ok=err('agb',form.elements.agb.checked?'':'x')&&ok;
    if(!form.elements.agb.checked){alertBox.textContent='Bitte bestätigen Sie den Auftrag mit dem Häkchen.';alertBox.style.display='block'}
    body={slug:D.slug,paket:p&&p.id,name:val('name'),email:val('email'),firma:val('firma'),strasse:val('strasse'),plz:val('plz'),ort:val('ort'),nachricht:val('wunsch'),agb:form.elements.agb.checked,website:form.elements.website.value};
  }else{
    ok=err('nachricht',val('nachricht').length>=10?'':'Mindestens 10 Zeichen.')&&ok;
    body={name:val('name'),email:val('email'),firma:val('firma'),paket:p&&p.id,nachricht:val('nachricht'),website:form.elements.website.value,quelle:'entwurf',slug:D.slug};
  }
  if(!p){alertBox.textContent='Bitte wählen Sie ein Paket.';alertBox.style.display='block';ok=false}
  if(!ok)return;
  send.disabled=true;label.textContent='Wird gesendet...';
  fetch(mode==='o'?D.orderUrl:D.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  .then(function(r){return r.json().catch(function(){return{}}).then(function(j){
    if(!r.ok)throw {m:r.status===429?'Zu viele Anfragen. Bitte versuchen Sie es in einigen Minuten erneut.':(j.error||'Das hat nicht geklappt.')};
    form.style.display='none';var t=done.querySelector('.wgm-done-txt'),a=done.querySelector('.wgm-status');
    if(mode==='o'){t.textContent='Ihr Auftrag für das Paket '+p.name+' (CHF '+p.price+') ist bei uns. Die Rechnung und den Link zu Ihrer Auftragsseite erhalten Sie per E-Mail. Dort geben Sie die fertige Website auch frei.';if(j.url){a.href=j.url;a.hidden=false}}
    else t.textContent='Wir haben Ihre Frage erhalten und antworten innert 1–2 Werktagen per E-Mail.';
    done.style.display='block';})})
  .catch(function(x){fail((x&&x.m)||'Verbindungsfehler. Bitte erneut versuchen.')})
  .then(function(){send.disabled=false;btn()});
});
btn();
if(location.hash==='#offerte'||location.hash==='#beauftragen')open();
})();
</script>
${OFFER_END}`;
}

/** Ebene in eine fertige Seite einsetzen oder ersetzen (auch ältere Entwurfs-Hinweise ohne Formular). */
export function withOffer(html, overlay) {
  let out = html;
  const a = out.indexOf(OFFER_START);
  const b = out.indexOf(OFFER_END);
  if (a !== -1 && b > a) out = out.slice(0, a) + out.slice(b + OFFER_END.length);
  out = out.replace(/\n?<style>\.wgm-draft[\s\S]*?<\/style>\s*<div class="wgm-draft"[\s\S]*?<\/div>/, "");
  out = out.replace(/\n?<div class="draft" role="note">[\s\S]*?<\/div>/, "");
  return /<\/body>/i.test(out) ? out.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${overlay}\n</body>`) : `${out}\n${overlay}`;
}
