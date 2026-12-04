import { icon } from "./icons.mjs";

export const STYLES = {
  klar: {
    label: "Klar und modern",
    heading: "Plus Jakarta Sans",
    headingWeights: "600;700;800",
    headingWeight: 800,
    tracking: "-0.035em",
    radius: "20px",
    bg: "#f7f8fa",
    surface: "#ffffff",
    ink: "#0e1525",
    muted: "#5b6475",
    line: "#e6e8ee",
    primary: "#2557ff",
    accent: "#16a37f",
  },
  elegant: {
    label: "Elegant und warm",
    heading: "Fraunces",
    headingWeights: "400;500;600",
    headingWeight: 500,
    tracking: "-0.02em",
    radius: "4px",
    bg: "#f6f1ea",
    surface: "#fffdf9",
    ink: "#1f1a16",
    muted: "#6e6259",
    line: "#e7ddd0",
    primary: "#8a5a3b",
    accent: "#b08d57",
  },
  kraftvoll: {
    label: "Kraftvoll und solide",
    heading: "Archivo",
    headingWeights: "700;800;900",
    headingWeight: 800,
    tracking: "-0.03em",
    radius: "10px",
    bg: "#f3f4f6",
    surface: "#ffffff",
    ink: "#0b1220",
    muted: "#525b6b",
    line: "#e2e5ea",
    primary: "#f05a1a",
    accent: "#ffb020",
  },
};

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const inkOn = (hex) => (luminance(hex) > 0.42 ? "#0b1220" : "#ffffff");

/** Abgedunkelte Variante für Text auf hellem Grund, falls die Markenfarbe zu hell ist. */
function readable(hex) {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  let guard = 0;
  while (luminance(`#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`) > 0.28 && guard++ < 20) {
    [r, g, b] = [r, g, b].map((v) => Math.round(v * 0.88));
  }
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const telHref = (t) => `tel:${String(t).replace(/[^+\d]/g, "")}`;

/**
 * Baut die komplette Preview-Seite als statisches HTML.
 * c = Inhalte von Claude, company = Lead aus der Datenbank, img = lokale Bildpfade.
 */
export function renderSite({ c, company, img, agencyUrl = "https://webgmacht.ch" }) {
  const style = STYLES[c.style] ? c.style : "klar";
  const S = STYLES[style];
  const primary = isHex(c.palette?.primary) ? c.palette.primary : S.primary;
  const accent = isHex(c.palette?.accent) ? c.palette.accent : S.accent;
  // Button-Farbe im dunklen Hero: die Hauptfarbe nur, wenn sie sich vom Dunkel abhebt
  const heroBtn = luminance(primary) > 0.12 ? primary : luminance(accent) > 0.12 ? accent : "#ffffff";
  const name = c.brand?.name || company.name;
  const phone = company.telefon;
  const email = company.email;
  const address = [company.adresse, [company.plz, company.ort].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const mapQuery = address || `${company.name} ${company.ort ?? ""}`.trim();
  const year = new Date().getFullYear();
  const services = (c.services ?? []).slice(0, 6);
  const gallery = (img.gallery ?? []).slice(0, 6);
  const hours = (c.hours ?? []).filter((h) => h.days && h.time).slice(0, 8);
  const faq = (c.faq ?? []).filter((f) => f.q && f.a).slice(0, 5);
  const steps = (c.process?.steps ?? []).filter((s) => s.title).slice(0, 4);
  const highlights = (c.highlights ?? []).filter((h) => h.value && h.label).slice(0, 4);
  const points = (c.about?.points ?? []).filter(Boolean).slice(0, 5);
  const aboutText = Array.isArray(c.about?.text) ? c.about.text : [c.about?.text].filter(Boolean);

  const primaryCta = phone
    ? `<a class="btn btn-primary" href="${telHref(phone)}">${icon("phone", 18)}<span>${esc(c.hero?.cta_primary || "Jetzt anrufen")}</span></a>`
    : email
      ? `<a class="btn btn-primary" href="mailto:${esc(email)}">${icon("mail", 18)}<span>${esc(c.hero?.cta_primary || "Kontakt aufnehmen")}</span></a>`
      : `<a class="btn btn-primary" href="#kontakt">${esc(c.hero?.cta_primary || "Kontakt")}</a>`;
  const secondaryCta = `<a class="btn btn-ghost" href="#leistungen"><span>${esc(c.hero?.cta_secondary || "Unser Angebot")}</span>${icon("arrow", 18)}</a>`;

  const logo = img.logo
    ? `<img class="logo-img" src="${esc(img.logo)}" alt="${esc(name)}">`
    : `<span class="wordmark">${esc(name)}</span>`;

  const heroMedia = img.hero
    ? `<img src="${esc(img.hero)}" alt="" fetchpriority="high">`
    : `<div class="hero-art" aria-hidden="true"><div class="orb o1"></div><div class="orb o2"></div><div class="hero-icon">${icon(services[0]?.icon || "sparkles", 96)}</div></div>`;

  const heroInner = `
      <p class="eyebrow">${esc(c.hero?.eyebrow || [company.branche, company.ort].filter(Boolean).join(" in "))}</p>
      <h1>${esc(c.hero?.headline || name)}</h1>
      <p class="lead">${esc(c.hero?.subline || "")}</p>
      <div class="cta-row">${primaryCta}${secondaryCta}</div>`;

  const hero =
    style === "elegant"
      ? `<section class="hero hero-elegant">
    <div class="hero-bg">${heroMedia}</div>
    <div class="wrap hero-center reveal">${heroInner}</div>
  </section>`
      : `<section class="hero hero-split ${style === "kraftvoll" ? "hero-dark" : ""}">
    <div class="wrap hero-grid">
      <div class="hero-copy reveal">${heroInner}</div>
      <div class="hero-media reveal">${heroMedia}
        ${
          phone || hours.length
            ? `<div class="float-card">${
                hours.length
                  ? `${icon("clock", 20)}<div><strong>${esc(hours[0].days)}</strong><span>${esc(hours[0].time)}</span></div>`
                  : `${icon("phone", 20)}<div><strong>Direkt erreichbar</strong><span>${esc(phone)}</span></div>`
              }</div>`
            : ""
        }
      </div>
    </div>
  </section>`;

  const highlightBar = highlights.length
    ? `<section class="highlights"><div class="wrap hl-grid">${highlights
        .map((h) => `<div class="hl reveal"><strong>${esc(h.value)}</strong><span>${esc(h.label)}</span></div>`)
        .join("")}</div></section>`
    : "";

  const servicesSection = services.length
    ? `<section id="leistungen" class="section">
    <div class="wrap">
      <div class="section-head reveal">
        <p class="kicker">${esc(c.services_intro?.kicker || "Leistungen")}</p>
        <h2>${esc(c.services_intro?.title || "Was wir für Sie tun")}</h2>
        ${c.services_intro?.text ? `<p class="sub">${esc(c.services_intro.text)}</p>` : ""}
      </div>
      <div class="cards">${services
        .map(
          (s, i) => `<article class="card reveal" style="--d:${i * 60}ms">
          <div class="card-icon">${icon(s.icon, 26)}</div>
          <h3>${esc(s.title)}</h3>
          <p>${esc(s.text)}</p>
        </article>`,
        )
        .join("")}</div>
    </div>
  </section>`
    : "";

  const aboutSection = `<section id="ueber-uns" class="section section-alt">
    <div class="wrap about-grid ${img.about ? "" : "no-img"}">
      ${img.about ? `<div class="about-media reveal"><img src="${esc(img.about)}" alt="" loading="lazy"></div>` : ""}
      <div class="about-copy reveal">
        <p class="kicker">${esc(c.about?.kicker || "Über uns")}</p>
        <h2>${esc(c.about?.title || `Willkommen bei ${name}`)}</h2>
        ${aboutText.map((p) => `<p>${esc(p)}</p>`).join("")}
        ${points.length ? `<ul class="points">${points.map((p) => `<li>${icon("check", 18)}<span>${esc(p)}</span></li>`).join("")}</ul>` : ""}
      </div>
    </div>
  </section>`;

  const processSection = steps.length
    ? `<section class="section">
    <div class="wrap">
      <div class="section-head reveal"><p class="kicker">Ablauf</p><h2>${esc(c.process?.title || "So einfach geht's")}</h2></div>
      <ol class="steps">${steps
        .map((s, i) => `<li class="step reveal" style="--d:${i * 80}ms"><span class="num">${String(i + 1).padStart(2, "0")}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`)
        .join("")}</ol>
    </div>
  </section>`
    : "";

  const gallerySection =
    gallery.length >= 3
      ? `<section class="section section-alt">
    <div class="wrap">
      <div class="section-head reveal"><p class="kicker">Einblicke</p><h2>${esc(c.gallery_title || "Ein Blick hinter die Kulissen")}</h2></div>
      <div class="gallery gallery-${gallery.length}">${gallery.map((g, i) => `<figure class="reveal g${i}"><img src="${esc(g)}" alt="" loading="lazy"></figure>`).join("")}</div>
    </div>
  </section>`
      : "";

  const faqSection = faq.length
    ? `<section class="section">
    <div class="wrap narrow">
      <div class="section-head reveal"><p class="kicker">Häufige Fragen</p><h2>Gut zu wissen</h2></div>
      <div class="faq">${faq.map((f) => `<details class="reveal"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</div>
    </div>
  </section>`
    : "";

  const ctaBand = `<section class="cta-band">
    <div class="wrap cta-inner reveal">
      <div><h2>${esc(c.cta?.title || "Wir freuen uns auf Sie")}</h2><p>${esc(c.cta?.text || "")}</p></div>
      ${primaryCta.replace("btn-primary", "btn-light")}
    </div>
  </section>`;

  const contactItems = [
    address && `<li>${icon("pin", 20)}<div><strong>Adresse</strong><span>${esc(address)}</span></div></li>`,
    phone && `<li>${icon("phone", 20)}<div><strong>Telefon</strong><a href="${telHref(phone)}">${esc(phone)}</a></div></li>`,
    email && `<li>${icon("mail", 20)}<div><strong>E-Mail</strong><a href="mailto:${esc(email)}">${esc(email)}</a></div></li>`,
  ].filter(Boolean);

  const contactSection = `<section id="kontakt" class="section">
    <div class="wrap contact-grid">
      <div class="contact-card reveal">
        <p class="kicker">Kontakt</p>
        <h2>${esc(c.contact?.title || "So erreichen Sie uns")}</h2>
        ${c.contact?.text ? `<p class="sub">${esc(c.contact.text)}</p>` : ""}
        <ul class="contact-list">${contactItems.join("")}</ul>
        ${
          hours.length
            ? `<div class="hours"><h3>${icon("clock", 18)} Öffnungszeiten</h3><dl>${hours
                .map((h) => `<div><dt>${esc(h.days)}</dt><dd>${esc(h.time)}</dd></div>`)
                .join("")}</dl></div>`
            : ""
        }
      </div>
      <div class="map reveal">
        <iframe title="Karte" loading="lazy" referrerpolicy="no-referrer-when-downgrade"
          src="https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&output=embed"></iframe>
      </div>
    </div>
  </section>`;

  const fontUrl = `https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=${encodeURIComponent(S.heading).replace(/%20/g, "+")}:wght@${S.headingWeights}&display=swap`;

  return `<!doctype html>
<html lang="de-CH">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(c.seo?.title || name)}</title>
<meta name="description" content="${esc(c.seo?.description || "")}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${fontUrl}">
<style>
:root{--primary:${primary};--primary-ink:${inkOn(primary)};--primary-text:${readable(primary)};--accent:${accent};
--bg:${S.bg};--surface:${S.surface};--ink:${S.ink};--muted:${S.muted};--line:${S.line};--r:${S.radius};
--hero-btn:${heroBtn};--hero-btn-ink:${inkOn(heroBtn)};
--fh:"${S.heading}",ui-serif,Georgia,serif;--fb:"Inter",ui-sans-serif,system-ui,sans-serif;--hw:${S.headingWeight};--tr:${S.tracking}}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{font-family:var(--fb);color:var(--ink);background:var(--bg);line-height:1.65;font-size:17px;-webkit-font-smoothing:antialiased;padding-bottom:64px}
img{display:block;max-width:100%}
a{color:inherit}
.wrap{width:min(1180px,100% - 48px);margin-inline:auto}
.narrow{width:min(820px,100% - 48px)}
h1,h2,h3{font-family:var(--fh);font-weight:var(--hw);letter-spacing:var(--tr);line-height:1.08;text-wrap:balance}
h1{font-size:clamp(2.5rem,5.4vw,4.6rem)}
h2{font-size:clamp(2rem,3.6vw,3rem)}
h3{font-size:1.25rem;line-height:1.25;letter-spacing:-.01em}
p{text-wrap:pretty}
.eyebrow,.kicker{font-size:.8rem;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--primary-text)}
.lead{font-size:clamp(1.08rem,1.5vw,1.25rem);color:var(--muted);max-width:38ch;margin-top:1.25rem}
.btn{display:inline-flex;align-items:center;gap:.6rem;padding:.95rem 1.5rem;border-radius:999px;font-weight:600;font-size:1rem;text-decoration:none;transition:transform .2s ease,box-shadow .2s ease,background .2s ease}
.btn:hover{transform:translateY(-2px)}
.btn-primary{background:var(--primary);color:var(--primary-ink);box-shadow:0 10px 30px -10px color-mix(in srgb,var(--primary) 70%,transparent)}
.btn-ghost{color:var(--ink);border:1.5px solid var(--line);background:color-mix(in srgb,var(--surface) 70%,transparent)}
.btn-light{background:#fff;color:#0b1220}
.cta-row{display:flex;flex-wrap:wrap;gap:.8rem;margin-top:2.2rem}
/* Header */
.top{position:sticky;top:0;z-index:30;background:color-mix(in srgb,var(--bg) 82%,transparent);backdrop-filter:saturate(160%) blur(14px);border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}
.top .wrap{display:flex;align-items:center;gap:2rem;height:76px}
.logo-img{height:44px;width:auto;max-width:210px;object-fit:contain}
.wordmark{font-family:var(--fh);font-weight:var(--hw);font-size:1.35rem;letter-spacing:var(--tr)}
.nav{display:flex;gap:1.8rem;margin-left:auto;font-size:.95rem;font-weight:500}
.nav a{text-decoration:none;color:var(--muted);transition:color .2s}
.nav a:hover{color:var(--ink)}
.top .btn{padding:.65rem 1.1rem;font-size:.92rem}
.top .short{display:none}
@media(max-width:860px){.nav{display:none}.top .btn{margin-left:auto;white-space:nowrap}}
@media(max-width:520px){.top .long{display:none}.top .short{display:inline}.wordmark{font-size:1.15rem}}
/* Hero split */
.hero-split{padding:clamp(3rem,7vw,6rem) 0;position:relative;overflow:hidden}
.hero-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(2rem,5vw,4.5rem);align-items:center}
.hero-media{position:relative;aspect-ratio:4/4.4;border-radius:calc(var(--r) * 1.6);overflow:visible}
.hero-media>img,.hero-media>.hero-art{width:100%;height:100%;object-fit:cover;border-radius:calc(var(--r) * 1.6);box-shadow:0 40px 80px -40px rgba(15,23,42,.45)}
.hero-art{position:relative;background:linear-gradient(145deg,color-mix(in srgb,var(--primary) 22%,var(--surface)),color-mix(in srgb,var(--accent) 26%,var(--surface)));overflow:hidden;display:grid;place-items:center}
.orb{position:absolute;border-radius:50%;filter:blur(40px);opacity:.75}
.o1{width:60%;height:60%;background:var(--primary);top:-10%;left:-10%;opacity:.35}
.o2{width:55%;height:55%;background:var(--accent);bottom:-12%;right:-8%;opacity:.4}
.hero-icon{position:relative;color:color-mix(in srgb,var(--primary) 80%,#000);opacity:.85}
.float-card{position:absolute;left:-28px;bottom:32px;display:flex;gap:.8rem;align-items:center;background:var(--surface);padding:1rem 1.2rem;border-radius:16px;box-shadow:0 20px 50px -20px rgba(15,23,42,.35);color:var(--primary-text);max-width:80%}
.float-card div{display:flex;flex-direction:column;line-height:1.3}
.float-card strong{color:var(--ink);font-size:.95rem}
.float-card span{color:var(--muted);font-size:.88rem}
.hero-dark{background:radial-gradient(1200px 600px at 85% -10%,color-mix(in srgb,var(--primary) 28%,transparent),transparent 60%),#0b1220;color:#f5f7fb}
.hero-dark .lead{color:#b5bdcb}
.hero-dark .btn-ghost{color:#fff;border-color:rgba(255,255,255,.22);background:rgba(255,255,255,.04)}
.hero-dark .eyebrow{color:var(--accent)}
.hero-dark .btn-primary{background:var(--hero-btn);color:var(--hero-btn-ink);box-shadow:0 10px 30px -12px color-mix(in srgb,var(--hero-btn) 60%,transparent)}
.hero-dark h1{text-transform:none}
@media(max-width:900px){.hero-grid{grid-template-columns:1fr}.hero-media{aspect-ratio:4/3}.float-card{left:16px;bottom:16px}}
/* Hero elegant */
.hero-elegant{position:relative;min-height:min(88vh,820px);display:grid;place-items:center;text-align:center;color:#fff;overflow:hidden}
.hero-bg{position:absolute;inset:0}
.hero-bg img,.hero-bg .hero-art{width:100%;height:100%;object-fit:cover}
.hero-bg::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,14,10,.35),rgba(20,14,10,.62))}
.hero-center{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;padding:6rem 0}
.hero-center .lead{color:rgba(255,255,255,.86);max-width:44ch}
.hero-center .eyebrow{color:#f1dcc0}
.hero-elegant h1{font-size:clamp(2.8rem,6.5vw,5.6rem);font-weight:400;max-width:16ch}
.hero-center .btn-ghost{color:#fff;border-color:rgba(255,255,255,.45);background:rgba(255,255,255,.06)}
.hero-center .cta-row{justify-content:center}
/* Highlights */
.highlights{border-block:1px solid var(--line);background:var(--surface)}
.hl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1.5rem;padding:2rem 0}
.hl{display:flex;flex-direction:column}
.hl strong{font-family:var(--fh);font-weight:var(--hw);font-size:2rem;letter-spacing:var(--tr);color:var(--primary-text);line-height:1.1}
.hl span{color:var(--muted);font-size:.95rem}
/* Sections */
.section{padding:clamp(4.5rem,9vw,7.5rem) 0}
.section-alt{background:var(--surface)}
.section-head{max-width:720px;margin-bottom:3rem}
.section-head h2{margin-top:.6rem}
.sub{color:var(--muted);margin-top:1rem;font-size:1.1rem}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:1.25rem}
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:2rem;transition:transform .3s ease,box-shadow .3s ease,border-color .3s}
.section-alt .card{background:var(--bg)}
.card:hover{transform:translateY(-4px);box-shadow:0 24px 50px -28px rgba(15,23,42,.35);border-color:color-mix(in srgb,var(--primary) 35%,var(--line))}
.card-icon{width:52px;height:52px;border-radius:calc(var(--r) * .7);display:grid;place-items:center;background:color-mix(in srgb,var(--primary) 12%,var(--surface));color:var(--primary-text);margin-bottom:1.4rem}
.card p{color:var(--muted);margin-top:.6rem;font-size:.98rem}
.about-grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(2rem,6vw,5rem);align-items:center}
.about-grid.no-img{grid-template-columns:1fr;max-width:820px}
.about-media img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:calc(var(--r) * 1.4)}
.about-copy h2{margin:.6rem 0 1.2rem}
.about-copy p{color:var(--muted);margin-bottom:1rem}
.points{list-style:none;display:grid;gap:.75rem;margin-top:1.6rem}
.points li{display:flex;gap:.7rem;align-items:flex-start;font-weight:500}
.points svg{flex:none;color:var(--primary-ink);background:var(--primary);border-radius:50%;padding:3px;width:24px;height:24px;margin-top:1px}
@media(max-width:860px){.about-grid{grid-template-columns:1fr}}
.steps{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1.25rem;counter-reset:s}
.step{border-top:2px solid var(--primary);padding-top:1.4rem}
.step .num{font-family:var(--fh);font-weight:var(--hw);color:var(--primary-text);font-size:1rem;letter-spacing:.08em}
.step h3{margin:.5rem 0}
.step p{color:var(--muted);font-size:.98rem}
.gallery{display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:220px;gap:12px}
.gallery figure{overflow:hidden;border-radius:var(--r)}
.gallery img{width:100%;height:100%;object-fit:cover;transition:transform .6s ease}
.gallery figure:hover img{transform:scale(1.05)}
.gallery .g0{grid-column:span 2;grid-row:span 2}
.gallery .g3{grid-column:span 2}
.gallery-3{grid-template-columns:repeat(3,1fr);grid-auto-rows:320px}
.gallery-3 .g0{grid-column:auto;grid-row:auto}
.gallery-4{grid-template-columns:repeat(2,1fr);grid-auto-rows:300px}
.gallery-4 .g0,.gallery-4 .g3{grid-column:auto;grid-row:auto}
.gallery-5 .g3{grid-column:auto}
.gallery-6{grid-template-columns:repeat(3,1fr);grid-auto-rows:260px}
.gallery-6 .g0,.gallery-6 .g3{grid-column:auto;grid-row:auto}
@media(max-width:760px){.gallery{grid-template-columns:repeat(2,1fr);grid-auto-rows:160px}.gallery .g3{grid-column:span 1}.gallery-3{grid-template-columns:1fr;grid-auto-rows:220px}.gallery-4{grid-auto-rows:180px}}
.faq details{border-bottom:1px solid var(--line);padding:1.3rem 0}
.faq summary{cursor:pointer;font-weight:600;font-size:1.08rem;list-style:none;display:flex;justify-content:space-between;gap:1rem}
.faq summary::after{content:"+";color:var(--primary-text);font-size:1.4rem;line-height:1}
.faq details[open] summary::after{content:"–"}
.faq p{color:var(--muted);margin-top:.8rem}
.cta-band{background:linear-gradient(120deg,var(--primary),color-mix(in srgb,var(--primary) 55%,var(--accent)));color:var(--primary-ink)}
.cta-inner{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:2rem;padding:clamp(3rem,6vw,4.5rem) 0}
.cta-inner p{opacity:.88;margin-top:.6rem;max-width:52ch}
.contact-grid{display:grid;grid-template-columns:1fr 1.1fr;gap:1.5rem;align-items:stretch}
.contact-card{background:var(--surface);border:1px solid var(--line);border-radius:calc(var(--r) * 1.2);padding:clamp(1.8rem,4vw,3rem)}
.contact-card h2{margin:.6rem 0 .2rem}
.contact-list{list-style:none;display:grid;gap:1.1rem;margin-top:2rem}
.contact-list li{display:flex;gap:.9rem;align-items:flex-start}
.contact-list svg{color:var(--primary-text);flex:none;margin-top:3px}
.contact-list div{display:flex;flex-direction:column}
.contact-list strong{font-size:.85rem;color:var(--muted);font-weight:500}
.contact-list a{text-decoration:none;font-weight:600}
.hours{margin-top:2rem;padding-top:1.6rem;border-top:1px solid var(--line)}
.hours h3{display:flex;align-items:center;gap:.5rem;font-family:var(--fb);font-size:1rem;font-weight:600;letter-spacing:0;color:var(--ink)}
.hours dl{display:grid;gap:.45rem;margin-top:.9rem}
.hours dl div{display:flex;justify-content:space-between;gap:1rem;font-size:.97rem}
.hours dt{color:var(--muted)}
.hours dd{font-weight:500;text-align:right}
.map{border-radius:calc(var(--r) * 1.2);overflow:hidden;min-height:420px;border:1px solid var(--line);background:var(--surface)}
.map iframe{width:100%;height:100%;min-height:420px;border:0;filter:saturate(.85)}
@media(max-width:900px){.contact-grid{grid-template-columns:1fr}}
footer{background:#0b1220;color:#aab3c2;padding:3.5rem 0 2.5rem;font-size:.95rem}
.foot{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2rem}
.foot .wordmark{color:#fff}
.foot p{margin-top:.6rem;max-width:40ch}
.foot nav{display:flex;flex-direction:column;gap:.4rem}
.foot a{text-decoration:none}
.foot a:hover{color:#fff}
.legal{border-top:1px solid rgba(255,255,255,.08);margin-top:2.5rem;padding-top:1.5rem;font-size:.85rem;display:flex;justify-content:space-between;flex-wrap:wrap;gap:1rem}
/* Entwurfs-Hinweis */
.draft{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:50;display:flex;align-items:center;gap:.75rem;background:rgba(11,18,32,.92);color:#fff;padding:.6rem .7rem .6rem 1.1rem;border-radius:999px;font-size:.85rem;box-shadow:0 18px 40px -16px rgba(0,0,0,.5);backdrop-filter:blur(8px);max-width:calc(100% - 24px)}
.draft span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.draft a{background:#fff;color:#0b1220;text-decoration:none;font-weight:600;padding:.4rem .85rem;border-radius:999px;white-space:nowrap}
.draft .short{display:none}
@media(max-width:640px){.draft{font-size:.78rem;bottom:10px;padding:.45rem .5rem .45rem .9rem}.draft .long{display:none}.draft .short{display:inline}.draft a{padding:.32rem .7rem}}
/* Animation */
.reveal{opacity:0;transform:translateY(18px);transition:opacity .7s ease var(--d,0ms),transform .7s ease var(--d,0ms)}
.reveal.in{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){.reveal{opacity:1;transform:none;transition:none}html{scroll-behavior:auto}}
</style>
</head>
<body class="style-${style}">
<header class="top">
  <div class="wrap">
    <a href="#" aria-label="${esc(name)}" style="text-decoration:none">${logo}</a>
    <nav class="nav" aria-label="Hauptnavigation">
      ${services.length ? `<a href="#leistungen">Leistungen</a>` : ""}
      <a href="#ueber-uns">Über uns</a>
      <a href="#kontakt">Kontakt</a>
    </nav>
    ${phone ? `<a class="btn btn-primary" href="${telHref(phone)}">${icon("phone", 16)}<span class="long">${esc(phone)}</span><span class="short">Anrufen</span></a>` : `<a class="btn btn-primary" href="#kontakt">Kontakt</a>`}
  </div>
</header>
<main>
  ${hero}
  ${highlightBar}
  ${servicesSection}
  ${aboutSection}
  ${processSection}
  ${gallerySection}
  ${faqSection}
  ${ctaBand}
  ${contactSection}
</main>
<footer>
  <div class="wrap">
    <div class="foot">
      <div><span class="wordmark">${esc(name)}</span><p>${esc(c.brand?.tagline || "")}</p></div>
      <nav aria-label="Fusszeile">
        ${services.length ? `<a href="#leistungen">Leistungen</a>` : ""}<a href="#ueber-uns">Über uns</a><a href="#kontakt">Kontakt</a>
      </nav>
      <div>${address ? `${esc(address)}<br>` : ""}${phone ? `<a href="${telHref(phone)}">${esc(phone)}</a><br>` : ""}${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : ""}</div>
    </div>
    <div class="legal"><span>© ${year} ${esc(name)}</span><span>Impressum · Datenschutz</span></div>
  </div>
</footer>
<div class="draft" role="note"><span class="long">Unverbindlicher Entwurf für ${esc(company.name)}</span><span class="short">Entwurf</span><a href="${esc(agencyUrl)}" target="_blank" rel="noopener">webgmacht.ch</a></div>
<script>
(function(){var els=document.querySelectorAll('.reveal');if(!('IntersectionObserver' in window)){els.forEach(function(e){e.classList.add('in')});return}
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px'});
els.forEach(function(e){io.observe(e)});
setTimeout(function(){els.forEach(function(e){e.classList.add('in')})},2500);})();
</script>
</body>
</html>`;
}
