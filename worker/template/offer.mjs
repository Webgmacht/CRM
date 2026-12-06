import { PAKETE } from "../lib/pakete.mjs";

/**
 * webgmacht-Ebene über jedem Entwurf: Leiste unten mit «Offerte anfragen» und ein Formular wie das Popup auf webgmacht.ch
 * (Paketübersicht, Name, E-Mail, Firma, Nachricht). Angaben des Leads sind vorausgefüllt und bearbeitbar.
 * Die Anfrage geht an https://webgmacht.ch/api/kontakt (landet im CRM unter «Anfragen», Quelle «entwurf»).
 * Alles mit Präfix wgm-, damit nichts mit dem Design des Entwurfs kollidiert. Zwischen Markern, damit
 * `npm run rerender` die Ebene in bestehenden Entwürfen austauschen kann.
 */

export const OFFER_START = "<!--wgm-offer-->";
export const OFFER_END = "<!--/wgm-offer-->";
export const CONTACT_URL = "https://webgmacht.ch/api/kontakt";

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
    `Wir interessieren uns für das Paket ${paket.name} (CHF ${paket.price}). Bitte melden Sie sich bei uns.`,
  ].join("\n") + (company.telefon ? `\n\nSie erreichen uns auch unter ${company.telefon}.` : "");

const check = `<svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M232.49 80.49l-128 128a12 12 0 0 1-17 0l-56-56a12 12 0 1 1 17-17L96 183 215.51 63.51a12 12 0 0 1 17 17Z"/></svg>`;
const bolt = `<svg width="13" height="13" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M215.79 118.17a8 8 0 0 0-5-5.66L153.18 90.9l14.66-73.33a8 8 0 0 0-13.69-7l-112 120a8 8 0 0 0 3 13l57.63 21.61-14.62 73.25a8 8 0 0 0 13.69 7l112-120a8 8 0 0 0 1.94-7.29Z"/></svg>`;

export function offerOverlay({ company, paket, previewUrl, contactUrl = CONTACT_URL, agencyUrl = "https://webgmacht.ch" }) {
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
</style>
<div class="wgm-bar" role="region" aria-label="Hinweis von webgmacht.ch">
  <span class="wgm-note wgm-l">Unverbindlicher Entwurf für <b>${esc(company.name)}</b></span>
  <span class="wgm-note wgm-s">Entwurf</span>
  <a class="wgm-home" href="${esc(agencyUrl)}" target="_blank" rel="noopener">webgmacht.ch</a>
  <button type="button" class="wgm-cta" data-wgm-open><span class="wgm-l">Gefällt Ihnen der Entwurf? Offerte anfragen</span><span class="wgm-s">Offerte anfragen</span></button>
</div>
<div class="wgm-modal" id="wgm-offerte" role="dialog" aria-modal="true" aria-labelledby="wgm-title" hidden>
  <div class="wgm-box">
    <div class="wgm-head">
      <div><h2 id="wgm-title" tabindex="-1" style="outline:none">Offerte anfragen</h2><p>Wir haben Ihre Angaben schon eingetragen. Sie können alles anpassen.</p></div>
      <button type="button" class="wgm-x" data-wgm-close aria-label="Schliessen"><svg width="22" height="22" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M208.49 191.51a12 12 0 0 1-17 17L128 145l-63.51 63.49a12 12 0 0 1-17-17L111 128 47.51 64.49a12 12 0 0 1 17-17L128 111l63.51-63.52a12 12 0 0 1 17 17L145 128Z"/></svg></button>
    </div>
    <form class="wgm-body" novalidate>
      <span class="wgm-lbl">Paket wählen *</span>
      <div class="wgm-pkgs" role="radiogroup" aria-label="Paket">${cards}</div>
      <div class="wgm-grid">
        <div class="wgm-f"><label class="wgm-lbl" for="wgm-name">Name *</label><input id="wgm-name" name="name" autocomplete="name" maxlength="200" placeholder="Ihr Name" value="${esc(name)}"><small></small></div>
        <div class="wgm-f"><label class="wgm-lbl" for="wgm-email">E-Mail *</label><input id="wgm-email" name="email" type="email" autocomplete="email" maxlength="320" placeholder="name@firma.ch" value="${esc(email)}"><small></small></div>
        <div class="wgm-f wgm-full"><label class="wgm-lbl" for="wgm-firma">Firma</label><input id="wgm-firma" name="firma" autocomplete="organization" maxlength="200" value="${esc(company.name)}"><small></small></div>
        <div class="wgm-f wgm-full"><label class="wgm-lbl" for="wgm-msg">Nachricht *</label><textarea id="wgm-msg" name="nachricht" rows="6" maxlength="5000">${esc(message(company, previewUrl, rec))}</textarea><small></small></div>
      </div>
      <input class="wgm-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      <p class="wgm-hint">Unverbindlich. Wir melden uns innert 1–2 Werktagen mit einer verbindlichen Offerte zum Fixpreis.</p>
      <div class="wgm-alert" role="alert"></div>
      <button type="submit" class="wgm-send"><span>Anfrage absenden</span> <svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M231.4 44.34a16 16 0 0 0-19.74-11.12h-.11L19.64 91.5a16 16 0 0 0-2.49 29.8L102 161.44l40.14 84.85a15.85 15.85 0 0 0 14.38 9.14q.69 0 1.38-.06a15.88 15.88 0 0 0 14-11.51l58.3-191.91v-.11a16 16 0 0 0-.8-7.5Z"/></svg></button>
      <p class="wgm-legal">Mit dem Absenden akzeptieren Sie unsere <a href="${esc(agencyUrl)}/datenschutz" target="_blank" rel="noopener">Datenschutzbestimmungen</a>.</p>
    </form>
    <div class="wgm-done" role="status">
      <svg width="56" height="56" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M173.66 98.34a8 8 0 0 1 0 11.32l-56 56a8 8 0 0 1-11.32 0l-24-24a8 8 0 0 1 11.32-11.32L112 148.69l50.34-50.35a8 8 0 0 1 11.32 0ZM232 128A104 104 0 1 1 128 24a104.11 104.11 0 0 1 104 104Zm-16 0a88 88 0 1 0-88 88 88.1 88.1 0 0 0 88-88Z"/></svg>
      <h3>Vielen Dank!</h3>
      <p>Wir haben Ihre Anfrage für das <strong class="wgm-done-pkg"></strong> erhalten und melden uns innert 1–2 Werktagen.</p>
    </div>
  </div>
</div>
<script>
(function(){
var D=${js({ url: contactUrl, kontakt: `${agencyUrl}/kontakt`, pakete: PAKETE.map((p) => ({ id: p.id, name: p.name, price: p.price })), firma: company.name, preview: previewUrl, tel: company.telefon ?? "" })};
var modal=document.getElementById('wgm-offerte');if(!modal)return;
var form=modal.querySelector('form'),done=modal.querySelector('.wgm-done'),alertBox=modal.querySelector('.wgm-alert'),send=modal.querySelector('.wgm-send'),label=send.querySelector('span'),msg=form.elements.nachricht,last=null,edited=false;
function pkg(){var r=form.querySelector('input[name=paket]:checked');return r?D.pakete.filter(function(p){return p.id===r.value})[0]:null}
function text(p){return ['Guten Tag','','Uns gefällt der Entwurf für '+D.firma+':',D.preview,'','Wir interessieren uns für das Paket '+p.name+' (CHF '+p.price+'). Bitte melden Sie sich bei uns.'].join('\\n')+(D.tel?'\\n\\nSie erreichen uns auch unter '+D.tel+'.':'')}
function open(){last=document.activeElement;modal.hidden=false;modal.classList.add('wgm-open');document.documentElement.style.overflow='hidden';var box=modal.querySelector('.wgm-box');box.scrollTop=0;setTimeout(function(){document.getElementById('wgm-title').focus({preventScroll:true});box.scrollTop=0},60)}
function close(){modal.classList.remove('wgm-open');modal.hidden=true;document.documentElement.style.overflow='';if(last&&last.focus)last.focus()}
document.querySelectorAll('[data-wgm-open]').forEach(function(b){b.addEventListener('click',open)});
modal.querySelectorAll('[data-wgm-close]').forEach(function(b){b.addEventListener('click',close)});
modal.addEventListener('click',function(e){if(e.target===modal)close()});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&modal.classList.contains('wgm-open'))close()});
msg.addEventListener('input',function(){edited=true});
form.querySelectorAll('input[name=paket]').forEach(function(r){r.addEventListener('change',function(){form.querySelectorAll('.wgm-pkg').forEach(function(l){l.classList.toggle('wgm-sel',l.querySelector('input').checked)});if(!edited){var p=pkg();if(p)msg.value=text(p)}})});
function err(name,t){var f=form.elements[name].closest('.wgm-f');f.classList.toggle('wgm-err',!!t);f.querySelector('small').textContent=t||''}
form.addEventListener('submit',function(e){
  e.preventDefault();alertBox.style.display='none';
  var p=pkg(),v={name:form.elements.name.value.trim(),email:form.elements.email.value.trim(),firma:form.elements.firma.value.trim(),nachricht:msg.value.trim()},ok=true;
  err('name',v.name?'':'Bitte geben Sie Ihren Namen an.');if(!v.name)ok=false;
  var em=/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$/.test(v.email);err('email',em?'':'Gültige E-Mail erforderlich.');if(!em)ok=false;
  err('nachricht',v.nachricht.length>=10?'':'Mindestens 10 Zeichen.');if(v.nachricht.length<10)ok=false;
  if(!p){alertBox.textContent='Bitte wählen Sie ein Paket.';alertBox.style.display='block';ok=false}
  if(!ok)return;
  send.disabled=true;label.textContent='Wird gesendet...';
  fetch(D.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:v.name,email:v.email,firma:v.firma,paket:p.id,nachricht:v.nachricht,website:form.elements.website.value,quelle:'entwurf'})})
  .then(function(r){if(r.ok){form.style.display='none';done.querySelector('.wgm-done-pkg').textContent=p.name+'-Paket';done.style.display='block';return}
    return r.json().catch(function(){return{}}).then(function(j){throw {m:r.status===429?'Zu viele Anfragen. Bitte versuchen Sie es in einigen Minuten erneut.':(j.error||'Die Anfrage konnte nicht gesendet werden.')}})})
  .catch(function(x){alertBox.textContent=((x&&x.m)||'Verbindungsfehler. Bitte erneut versuchen.')+' ';var a=document.createElement('a');a.href=D.kontakt;a.target='_blank';a.rel='noopener';a.textContent='Stattdessen über webgmacht.ch/kontakt';alertBox.appendChild(a);alertBox.style.display='block'})
  .then(function(){send.disabled=false;label.textContent='Anfrage absenden'});
});
if(location.hash==='#offerte')open();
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
