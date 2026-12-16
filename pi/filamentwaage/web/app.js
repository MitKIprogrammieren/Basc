// FilamentLager Waage – Web-Oberfläche für den Raspberry Pi (gleiche Logik wie ui.cpp der ESP32-Firmware)
"use strict";

const SPULE_DA_G = 20;
const MAX_ZEILEN = 80;
const FILTER = ["PLA", "PETG", "ABS·ASA", "Andere", "Alle"];

const S = {
  z: null,                // letzter Zustand vom Server
  sorten: [],
  lagerVersion: -1,
  seite: "wiegen",
  auswahlUid: "",         // per Hand gewählte Sorte für die Spule auf dem Teller
  leerspulen: [],         // Leerspulen zur Auswahl (vom SchichtLohn-Server, sonst LEERSPULEN_STD)
  spuleWahl: "",          // per Hand gewählte leere Spule (Name) – gilt, bis die Spule vom Teller kommt (Rollen ohne Chip)
  leerspulenTag: {},      // gemerkte Leerspule je NFC-Chip {UID: Name} – gilt bei jedem Auflegen
  spuleWarDa: false,
  auswahlModus: false,
  auswahlTag: "",
  detailUid: "",
  filter: 4,
  kalG: 1000,
  haupt: "nichts",
  aktiv: { sorte: null, tag: "", netto: 0 },
  karteSchluessel: "",
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const gramm = (g) => `${g} g`;
const spulenText = (n) => `${n} ${n === 1 ? "Spule" : "Spulen"}`;
const komma = (v, n) => Number(v).toFixed(n).replace(".", ",");

async function post(pfad, daten = {}) {
  try {
    await fetch(pfad, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(daten) });
  } catch (e) {
    meldung("Dienst nicht erreichbar", true);
  }
}

// ------------------------------------------------------------ Skalierung (Test im Browser)
// Textgröße gilt nur für diesen Browser (am Mac klein, am Pad 7 normal): größere virtuelle Fläche, dann skaliert
const TEXTGROESSEN = [["gross", "Groß", 1.15], ["normal", "Normal", 1], ["klein", "Klein", 0.85], ["sehrklein", "Sehr klein", 0.72]];
// Im Kiosk auf dem Pi (Adresse mit ?kiosk) liegt die Textgröße beim Dienst: der Browser startet dort
// jedes Mal mit leerem Profil. Ohne Wahl ist sie im Kiosk „Groß“ – das TFT ist klein.
const KIOSK = new URLSearchParams(location.search).has("kiosk");
function textGroesse() {
  if (KIOSK) return (typeof S !== "undefined" && S.e && S.e.textgroesse_kiosk) || "gross";
  try { return localStorage.getItem("fl_textgroesse") || "normal"; } catch (e) { return "normal"; }
}
function textFaktor() { return (TEXTGROESSEN.find((t) => t[0] === textGroesse()) || TEXTGROESSEN[1])[2]; }
const ZOOM = typeof CSS !== "undefined" && CSS.supports && CSS.supports("zoom", "2");
// Handy (nicht im Kiosk): echte Bildschirmbreite statt fester 800 px – im Hochformat ordnet sich alles untereinander an,
// im Querformat bleibt die gewohnte Ansicht wie am Waagen-Display
const HANDY = !KIOSK && typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches &&
  Math.min(screen.width, screen.height) < 600;
if (HANDY) {
  const m = document.querySelector('meta[name="viewport"]');
  if (m) m.content = "width=device-width, initial-scale=1, user-scalable=no, viewport-fit=cover";
}
function skalieren() {
  const hoch = HANDY && innerHeight > innerWidth;
  document.documentElement.classList.toggle("hochformat", hoch);
  if (hoch) {
    const app = $("app");
    app.classList.remove("eng");
    for (const k of ["width", "height", "zoom", "transform", "left"]) app.style[k] = "";
    return;
  }
  const t = textFaktor(), W = Math.round(800 / t), H = Math.round(480 / t);
  const f = Math.min(innerWidth / W, innerHeight / H);
  const app = $("app");
  app.style.width = `${W}px`;
  app.style.height = `${H}px`;
  app.classList.toggle("eng", W < 760);   // „Groß“: weniger Platz, die festen Maße rücken zusammen
  const skaliert = f > 1.01 || f < 0.99;
  // zoom statt transform: der Browser setzt Schrift und Bilder in der echten Größe – mit transform: scale()
  // vergrößert Safari das kleine Bild nur und alles wirkt unscharf. Ohne zoom-Unterstützung wie bisher.
  if (ZOOM) {
    app.style.transform = "";
    app.style.zoom = skaliert ? String(f) : "";
    app.style.left = skaliert ? `${(innerWidth - W * f) / 2 / f}px` : "0";
  } else {
    app.style.transform = skaliert ? `scale(${f})` : "";
    app.style.left = skaliert ? `${(innerWidth - W * f) / 2}px` : "0";
  }
}
addEventListener("resize", skalieren);
addEventListener("mousemove", () => document.body.classList.add("maus"), { once: true });

// ------------------------------------------------------------ Füllstand um die Spule (Einstellungen → Design → Füllstand)
// viewBox 120: die innere Fläche (.ring-innen) deckt den Kreis bis r = 50 ab, der Ring liegt zwischen 50 und 60.
const RINGE = [["wasser", "Wasserstand"], ["segmente", "Segmente"], ["tacho", "Tacho"], ["klassisch", "Klassisch"]];
let ringAlt = "";
function ringZeichnen(proz, farbe) {
  const art = (S.e && S.e.ring) || "wasser";
  const ring = $("ring");
  const sig = `${art}|${proz}|${farbe}`;
  if (sig === ringAlt) return;
  ringAlt = sig;
  ring.dataset.art = art;
  if (art === "klassisch") {
    ring.style.background = `conic-gradient(${farbe} 0 ${proz}%, var(--rand2) ${proz}% 100%)`;
    $("ring-svg").innerHTML = "";
    return;
  }
  ring.style.background = "none";
  let s = "";
  if (art === "segmente") {
    const n = 36, an = Math.round((proz / 100) * n);
    for (let i = 0; i < n; i++) {
      const w = ((i + 0.5) / n) * 2 * Math.PI - Math.PI / 2, c = Math.cos(w), si = Math.sin(w);
      s += `<line x1="${(60 + 52.5 * c).toFixed(2)}" y1="${(60 + 52.5 * si).toFixed(2)}" x2="${(60 + 58 * c).toFixed(2)}" y2="${(60 + 58 * si).toFixed(2)}" style="stroke:${i < an ? farbe : "var(--rand2)"}" stroke-width="3.6" stroke-linecap="round"/>`;
    }
  } else if (art === "tacho") {
    const U = 2 * Math.PI * 55, T = U * 0.75, L = (T * proz) / 100;
    s = `<circle cx="60" cy="60" r="55" fill="none" style="stroke:var(--rand2)" stroke-width="7" stroke-linecap="round" stroke-dasharray="${T.toFixed(1)} ${U.toFixed(1)}" transform="rotate(135 60 60)"/>`
      + (proz > 0 ? `<circle cx="60" cy="60" r="55" fill="none" style="stroke:${farbe}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${L.toFixed(1)} ${U.toFixed(1)}" transform="rotate(135 60 60)"/>` : "")
      + `<text x="60" y="117" text-anchor="middle" font-size="10" font-weight="700" style="fill:${proz > 0 ? farbe : "var(--sub)"}">${proz} %</text>`;
  } else {  // wasser: die Fläche hinter der Spule füllt sich von unten
    const top = 119 - 118 * (proz / 100);
    s = `<defs><clipPath id="ring-clip"><circle cx="60" cy="60" r="59"/></clipPath></defs>
      <circle cx="60" cy="60" r="59" style="fill:var(--panel)"/>
      <g clip-path="url(#ring-clip)"><path d="M-100 ${top.toFixed(1)} q15 -4 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V130 H-100Z" style="fill:${farbe}" opacity=".32" class="welle"/></g>
      <circle cx="60" cy="60" r="58.5" fill="none" style="stroke:${proz > 0 ? farbe : "var(--rand2)"}" stroke-width="1.5" opacity=".8"/>`;
  }
  $("ring-svg").innerHTML = s;
}

// ------------------------------------------------------------ Meldung
let toastTimer = 0;
function meldung(text, fehler = false) {
  const t = $("toast");
  t.textContent = text;
  t.classList.toggle("fehler", fehler);
  t.classList.remove("versteckt");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("versteckt"), 2800);
}

// ------------------------------------------------------------ Hilfen zur Sorte
// Anzeige-Name ohne Produktlinie („PLA Panchroma Matte Army Dark Green“ → „PLA Army Dark Green“);
// die Linie steht als eigenes Kästchen daneben (rollenName). Daten in SchichtLohn bleiben unverändert.
function kurzname(s) {
  const voll = vollname(s), l = linie(s);
  if (!l) return voll;
  const ohne = voll.replace(l + " ", "");
  return ohne !== voll ? ohne : voll;
}
function vollname(s) { return s.kurzname || s.summary; }
const linie = (s) => (s && S.linien && S.linien[s.uid]) || "";
// Produktlinie = Wortanfang der Farbe, den mindestens 3 Sorten desselben Herstellers und Materials teilen
function linienErmitteln(sorten) {
  const gruppen = {};
  for (const s of sorten) (gruppen[`${s.hersteller}|${s.material}`] ||= []).push(s);
  const out = {};
  for (const g of Object.values(gruppen)) {
    if (g.length < 3) continue;
    for (const s of g) {
      const w = (s.farbe || "").trim().split(/\s+/);
      for (let k = w.length - 1; k >= 1; k--) {
        const p = w.slice(0, k).join(" ");
        if (g.filter((x) => (x.farbe || "").startsWith(p + " ")).length >= 3) { out[s.uid] = p; break; }
      }
    }
  }
  return out;
}
function unterzeile(s) { return [s.hersteller, ...s.besonderheiten.slice(0, 2)].filter(Boolean).join(" · "); }
function restText(s) {
  if (s.spulen === 0) return "aufgebraucht";
  if (!s.reste.length) return s.refills ? `${s.refills} Refill` : "voll";
  if (s.reste.length === 1) return `Rest ${gramm(s.reste[0])}`;
  return `${s.reste.length} Reste`;
}
function passtFilter(s, f) {
  const m = (s.material || "").toLowerCase();
  const pla = m.startsWith("pla") || m.startsWith("apla");
  const petg = m.includes("pet") && !pla;
  const abs = m.startsWith("abs") || m.startsWith("asa") || m.startsWith("pcabs");
  return [pla, petg, abs, !pla && !petg && !abs, true][f];
}
const findeNfc = (tag) => (tag ? S.sorten.find((s) => s.nfc.includes(tag)) : undefined);
const findeUid = (uid) => S.sorten.find((s) => s.uid === uid);

// ------------------------------------------------------------ Seiten
function zeige(seite) {
  S.seite = seite;
  for (const n of ["wiegen", "lager", "detail", "einst"]) $(`seite-${n}`).classList.toggle("versteckt", n !== seite);
  const nav = seite === "detail" ? "lager" : seite;
  document.querySelectorAll(".nav-knopf").forEach((b) => b.classList.toggle("an", b.dataset.seite === nav));
  tastatur(false);
  if (seite === "wiegen") { $("kopf-sub").textContent = "Waage"; S.karteSchluessel = ""; wiegen(); }
  if (seite === "lager") { kopfLager(); liste(); reste(); }
  if (seite === "detail") { $("kopf-sub").textContent = "Sorte im Detail"; detail(); }
  if (seite === "einst") { $("kopf-sub").textContent = "Einstellungen"; einst(); }
}
function kopfLager() {
  $("kopf-sub").textContent = S.auswahlModus ? "Sorte für die Spule wählen" : `${S.sorten.length} Sorten`;
}

// ------------------------------------------------------------ Kopfzeile
function kopf() {
  const z = S.z;
  const aus = z.sensor_ok ? "" : "aus";
  // NFC: grün = Tag liegt auf, rot = Leser antwortet nicht (Sensorplatine ab 2.23), grau = kein Tag
  $("dot-l").className = "dot " + (z.tag_l ? "an" : z.nfc_l_ok === false ? "aus" : aus);
  $("dot-r").className = "dot " + (z.tag_r ? "an" : z.nfc_r_ok === false ? "aus" : aus);
  $("dot-ha").className = "dot " + (z.ha_ok ? "an" : "aus");
  if ($("ha-name") && $("ha-name").textContent !== serverName()) $("ha-name").textContent = serverName();
  // Waage: grün = misst und ist kalibriert, rot = Wägezelle antwortet nicht, grau = nicht kalibriert
  $("dot-waage").className = "dot " + (!z.sensor_ok ? "aus" : z.kalibriert ? "an" : "");
  // Drucker (nur Sensorplatine): grün = eingerichtet, rot = letzter Druck fehlgeschlagen, grau = keiner
  $("st-drucker").classList.toggle("versteckt", z.drucker === undefined);
  if (z.drucker !== undefined) $("dot-drucker").className = "dot " + (z.drucker === 2 ? "aus" : z.drucker === 1 ? "an" : "");
  $("wlan").classList.toggle("aus", !z.ip);
  $("wlan").classList.toggle("an", !!z.ip);
  // Pi am Netzwerkkabel: dort steht LAN statt WLAN (die Sensorplatine meldet kein "netz")
  if ($("wlan-text")) $("wlan-text").textContent = z.netz === "lan" ? "LAN" : "WLAN";
  $("uhr").textContent = z.uhrzeit || "--:--";
}

// ------------------------------------------------------------ Filamentrolle statt Farbquadrat (wie in SchichtLohn)
// Die Muster (Seide, Metallic, CF, GF, Glitzer, Transparent) liegen einmal im Dokument, jede Rolle verweist nur darauf.
function rollenMuster() {
  if (document.getElementById("rollen-muster")) return;
  const d = document.createElement("div");
  d.id = "rollen-muster";
  d.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  d.innerHTML = `<svg width="0" height="0" aria-hidden="true"><defs>
<linearGradient id="rlSh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>
<linearGradient id="rlShM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".02"/><stop offset=".6" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
<linearGradient id="rlSilk" x1="0" y1="0" x2="1" y2="1"><stop offset=".22" stop-color="#fff" stop-opacity="0"/><stop offset=".42" stop-color="#fff" stop-opacity=".62"/><stop offset=".5" stop-color="#fff" stop-opacity=".18"/><stop offset=".6" stop-color="#fff" stop-opacity=".45"/><stop offset=".78" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="rlMetal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".3" stop-color="#000" stop-opacity=".12"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset=".75" stop-color="#000" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity=".25"/></linearGradient>
<pattern id="rlCf" width="2.8" height="2.8" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M.1 .5h1.1M1.3 1.75h.8" stroke="#000" stroke-opacity=".26" stroke-width=".3"/><path d="M.6 1.15h.6" stroke="#fff" stroke-opacity=".1" stroke-width=".25"/></pattern>
<pattern id="rlGf" width="2.8" height="2.8" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)"><path d="M.1 .5h1.1M1.3 1.75h.8" stroke="#fff" stroke-opacity=".3" stroke-width=".26"/><path d="M.6 1.15h.5" stroke="#000" stroke-opacity=".08" stroke-width=".25"/></pattern>
<pattern id="rlChk" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#c9cdd3"/><rect width="1.5" height="1.5" fill="#868c94"/><rect x="1.5" y="1.5" width="1.5" height="1.5" fill="#868c94"/></pattern>
<pattern id="rlGlit" width="3.2" height="3.2" patternUnits="userSpaceOnUse"><circle cx=".7" cy=".8" r=".32" fill="#fff" fill-opacity=".95"/><circle cx="2.3" cy="2.2" r=".22" fill="#fff" fill-opacity=".75"/><circle cx="2.6" cy=".5" r=".16" fill="#ffe9a8" fill-opacity=".85"/></pattern>
</defs></svg>`;
  document.body.appendChild(d);
}
/** Filamentrolle als SVG. groesse: CSS-Klasse r22 / r30 / r34 / r64 */
function rolle(hex, bes, groesse = "r30") {
  rollenMuster();
  const c = /^#[0-9a-f]{6}/i.test(String(hex || "")) ? String(hex).slice(0, 7) : "#9e9e9e";
  const fl = (bes || []).map((x) => String(x).toLowerCase());
  const hat = (re) => fl.some((x) => re.test(x));
  const trans = hat(/^(transparent|klar|translucent)$/), matt = hat(/^matte?$/), seide = hat(/^(seide|silk)$/),
    cf = hat(/^cf$/), gf = hat(/^gf$/), glitzer = hat(/^(glitzer|sparkle|galaxy)$/), metal = hat(/^(metallic|metall)$/);
  const ov = [];
  if (seide) ov.push("url(#rlSilk)"); if (metal) ov.push("url(#rlMetal)"); if (cf) ov.push("url(#rlCf)");
  if (gf) ov.push("url(#rlGf)"); if (glitzer) ov.push("url(#rlGlit)");
  const BAND = "M18 6.4H27A8.3 15.6 0 0 1 27 37.6H18Z";
  const lag = (form) => ov.map((u) => form.replace("FILL", u)).join("");
  const op = trans ? ' fill-opacity=".58"' : "";
  return `<span class="rolle ${groesse}" role="img" aria-label="Filamentfarbe"><svg viewBox="0 0 44 44" aria-hidden="true"><g transform="rotate(-16 22 22)" stroke-linejoin="round">
<ellipse cx="27" cy="22" rx="9.4" ry="17.4" fill="#2b2f35" stroke="#7d8591" stroke-width="1"/>
${trans ? `<path d="${BAND}" fill="url(#rlChk)"/>` : ""}<path d="${BAND}" fill="${c}"${op}/>
<path d="${BAND}" fill="url(#${matt ? "rlShM" : "rlSh"})"/>${lag(`<path d="${BAND}" fill="FILL"/>`)}
<path d="M21.5 6.4A8.3 15.6 0 0 1 21.5 37.6M25 6.4A8.3 15.6 0 0 1 25 37.6" fill="none" stroke="#000" stroke-opacity=".1" stroke-width=".55"/>
<path d="M18 6.4H27A8.3 15.6 0 0 1 27 37.6H18" fill="none" stroke="#000" stroke-opacity=".45" stroke-width=".7" stroke-linecap="round"/>
<ellipse cx="18" cy="22" rx="9.4" ry="17.4" fill="#33373e" stroke="#a3abb6" stroke-width="1"/>
${trans ? `<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="url(#rlChk)"/>` : ""}<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="${c}"${op}/>
${matt ? `<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="#000" fill-opacity=".06"/>` : ""}${lag(`<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="FILL"/>`)}
<ellipse cx="18" cy="22" rx="6.9" ry="12.9" fill="none" stroke="#000" stroke-opacity=".14" stroke-width=".6"/>
<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="none" stroke="#000" stroke-opacity=".35" stroke-width=".7"/>
<ellipse cx="18" cy="22" rx="5.2" ry="9.6" fill="#4b5058" stroke="#000" stroke-opacity=".45" stroke-width=".8"/>
<ellipse cx="18" cy="22" rx="2.6" ry="4.8" fill="#1d2024" stroke="#a3abb6" stroke-width=".7"/>
<ellipse cx="18" cy="22" rx="1" ry="1.9" fill="#0b0c0e"/>
${matt ? "" : `<path d="M12.2 11.6c1.3-2.9 3.1-4.7 4.9-5.1" stroke="#fff" stroke-opacity="${seide || metal ? ".85" : ".5"}" stroke-width="${seide || metal ? "1.3" : ".9"}" fill="none" stroke-linecap="round"/>`}</g></svg></span>`;
}

/** Spule wie im SchichtLohn-Lager (slspule.js): Spulentyp je Marke (Polymaker = Pappspule …), Füllstand aus dem Rest.
 *  extra.reste: Füllstand vorgeben (z. B. gerade gewogen), extra.leer: Name der gewählten Leerspule bestimmt den Spulentyp. */
window.SL_SPULE_CFG = { spuleEffekte: "aus" };
function spuleSL(s, groesse, extra = {}) {
  if (!window.slSpule || !s) return rolle(s ? s.hex : "#9e9e9e", s ? s.besonderheiten : [], groesse);
  const e = { hersteller: s.hersteller || "", gewicht: s.gewicht || 1000, spulen: s.spulen ?? 1, reste: extra.reste || s.reste || [],
    refills: s.refills || 0, raw: { ausfuehrung: s.ausfuehrung || "", leer_spule: extra.leer || "" }, _spuleZeigen: !!extra.leer,
    // für die Bambu-Spule: dunkle HT-Spule bei heißer Trocknung, Beschriftungsfeld mit Material und Temperatur
    material: s.material || "", besonderheiten: s.besonderheiten || [], trocknen_c: s.trocknen_c > 0 ? s.trocknen_c : undefined,
    duese_min: s.duese_min > 0 ? s.duese_min : null, duese_max: s.duese_max > 0 ? s.duese_max : null };
  const html = slSpule(s.hex, `rolle ${groesse}`, s.besonderheiten || [], e);
  // Die große Spule beim Wiegen bleibt eine echte Grafik, alle kleinen werden zu Bildern (Lager mit vielen Sorten lädt sonst sehr lange)
  return groesse === "rgross" ? html : spuleBild(html, `rolle ${groesse}`);
}

/* Spule als Bild: jede Zeichnung wird einmal zu einer SVG-Datei im Speicher (nur mit den Vorlagen, die sie braucht)
   und danach überall wiederverwendet. Statt ~4 KB Grafik je Zeile steht dann nur noch ein <img> in der Seite. */
const SPULEN_BILDER = new Map();
let SPULEN_VORLAGEN = null;
function spulenVorlagen() {
  if (SPULEN_VORLAGEN) return SPULEN_VORLAGEN;
  SPULEN_VORLAGEN = new Map();
  try {
    const d = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg"><defs>${window.slSpuleDefs || ""}</defs></svg>`, "image/svg+xml");
    for (const el of d.querySelectorAll("defs > [id]")) SPULEN_VORLAGEN.set(el.id, new XMLSerializer().serializeToString(el));
  } catch (e) { /* ohne Vorlagen: Spule ohne Schattierung */ }
  return SPULEN_VORLAGEN;
}
function spuleBild(html, cls) {
  let url = SPULEN_BILDER.get(html);
  if (!url) {
    const m = html.match(/<svg[\s\S]*<\/svg>/);
    if (!m || !window.Blob || !window.URL) return html;
    let svg = m[0];
    const v = spulenVorlagen(), noetig = new Set(), offen = [...svg.matchAll(/url\(#([\w-]+)\)|href="#([\w-]+)"/g)].map((x) => x[1] || x[2]);
    while (offen.length) {  // Vorlagen können selbst wieder Vorlagen benutzen
      const id = offen.pop();
      if (noetig.has(id) || !v.has(id)) continue;
      noetig.add(id);
      for (const x of v.get(id).matchAll(/url\(#([\w-]+)\)|href="#([\w-]+)"/g)) offen.push(x[1] || x[2]);
    }
    const defs = [...noetig].map((id) => v.get(id)).join("");
    svg = svg.replace(/^<svg\b([^>]*)>/, (_, a) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="44" height="44"${a.replace(/\saria-hidden="true"/, "")}>${defs ? `<defs>${defs}</defs>` : ""}`);
    url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    SPULEN_BILDER.set(html, url);
  }
  return `<span class="${cls} slb"><img src="${url}" alt="" decoding="async" draggable="false"></span>`;
}
/** Kleines Schildchen mit dem Namen auf der Rolle (z. B. „PolyTerra“ bei Panchroma Matte) */
const rollenName = (s) => (linie(s) ? ` <span class="rn" title="Produktlinie">${esc(linie(s))}</span>` : "")
  + (s && s.rolle_name ? ` <span class="rn" title="So steht es auf der Rolle">${esc(s.rolle_name)}</span>` : "");

// ------------------------------------------------------------ Wiegen
function karteChips(chips) {
  $("k-chips").innerHTML = chips.map(([t, a]) => `<span class="chip ${a}">${esc(t)}</span>`).join("");
}

function wiegen() {
  const z = S.z;
  if (!z) return;
  const tag = z.tag_r || z.tag_l;
  const leser = z.tag_r ? "rechts" : "links";
  // Inhalt eines Bambu-Lab-Tags (Sensorplatine ab 2.23): Material, Farbe, Gewicht
  const bambuRoh = z.tag_r ? z.bambu_r : z.bambu_l;
  const bambu = bambuRoh && bambuRoh.uid === tag ? bambuRoh : null;
  const da = z.brutto_g >= SPULE_DA_G;
  if (S.spuleWarDa && !da) { S.auswahlUid = ""; S.spuleWahl = ""; }
  S.spuleWarDa = da;
  let sorte = findeNfc(tag);
  if (!sorte && S.auswahlUid) sorte = findeUid(S.auswahlUid);
  let tagOk = tag;
  if (S.inv) {  // Inventur: es zählt die Sorte, die gerade dran ist; ein fremder Chip wird nicht mitgespeichert
    const soll = findeUid(S.inv.liste[S.inv.i]);
    if (soll) { if (!sorte || sorte.uid !== soll.uid) tagOk = ""; sorte = soll; }
  }
  const gewaehlt = spuleGewaehlt(tag) || spuleAuto(sorte);
  const leer = gewaehlt ? gewaehlt.g : leerFuer(sorte, bambu, z);
  S.leerAutoSpule = spuleAuto(sorte);
  S.leerAuto = S.leerAutoSpule ? S.leerAutoSpule.g : leerFuer(sorte, bambu, z);
  const brutto = Math.round(z.brutto_g);
  const netto = Math.max(0, brutto - leer);
  const soll = sorte ? sorte.gewicht : (bambu && bambu.gewicht) || 1000;
  const proz = da ? Math.min(100, Math.floor((netto * 100) / Math.max(1, soll))) : 0;
  S.aktiv = { sorte, tag: tagOk, netto, da, bambu };

  const farbe = proz < 15 && da ? "var(--rot)" : "var(--gruen)";
  ringZeichnen(proz, farbe);
  // Füllstand in 25-g-Schritten, damit die Spule beim Messen nicht ständig neu gezeichnet wird
  const fuell = da && netto > 0 ? [Math.max(25, Math.round(netto / 25) * 25)] : null;
  const leerName = gewaehlt ? gewaehlt.name : "";
  const rk = (sorte ? sorte.uid : bambu ? "bambu" + bambu.farbe : "") + "|" + (fuell ? fuell[0] : "") + "|" + leerName;
  if ($("spule").dataset.k !== rk || !$("spule").firstChild) {  // nur neu zeichnen, wenn sich Sorte, Füllstand oder Leerspule ändern
    $("spule").dataset.k = rk;
    $("spule").innerHTML = sorte ? spuleSL(sorte, "rgross", { reste: fuell, leer: leerName })
      : bambu ? spuleSL({ hex: bambuHex(bambu), hersteller: "Bambu Lab", gewicht: bambu.gewicht || 1000, spulen: 1, reste: [], besonderheiten: [] }, "rgross", { reste: fuell, leer: leerName })
      : rolle("#3a4048", ["matt"], "rgross leer");
  }
  $("zahl").textContent = da ? netto : 0;
  $("zahl").classList.toggle("vierstellig", da && netto >= 1000);
  // fast leer (≤ 30 g): Leerspulen weichen je nach Papphülse um bis ~10 g ab → Hinweis in Orange
  const fastLeer = z.sensor_ok && da && netto <= 30;
  $("proz").textContent = !z.sensor_ok ? "Sensor antwortet nicht"
    : !da ? "Spule auflegen" : fastLeer ? "Achtung: ±10 g möglich" : `${proz} % von ${gramm(soll)}${z.stabil ? "" : " · misst …"}`;
  const knapp = z.sensor_ok && da && netto < (window.KNAPP_G || 100);
  if (knapp && !fastLeer) $("proz").textContent = `${proz} % von ${gramm(soll)} · fast leer${z.stabil ? "" : " · misst …"}`;
  $("proz").style.color = fastLeer || knapp ? "var(--orange-t)" : "";
  karteExtra(sorte, netto, da, z);
  $("chip-brutto").textContent = `Brutto ${gramm(brutto)}`;
  $("chip-leer").textContent = gewaehlt ? `${spuleKurz(gewaehlt.name)} ${gramm(leer)} ▾` : `Leerspule ${gramm(leer)} ▾`;
  $("chip-leer").classList.toggle("g", !!gewaehlt);
  $("chip-leer").classList.toggle("auto", !!(gewaehlt && gewaehlt.auto));
  $("chip-leer").title = gewaehlt && gewaehlt.auto ? "Automatisch nach Hersteller gewählt – antippen zum Ändern" : "";

  const schluessel = [sorte ? sorte.uid + JSON.stringify(sorte) : "", tag, da, bambu ? JSON.stringify(bambu) : ""].join("|");
  if (schluessel === S.karteSchluessel) return;
  S.karteSchluessel = schluessel;

  const haupt = $("btn-haupt");
  if (sorte) {
    $("k-titel").textContent = tag ? `Erkannt · NFC ${leser}` : "Gewählte Sorte";
    $("k-swatch").className = "k-rolle";
    $("k-swatch").style.background = "";
    $("k-swatch").innerHTML = spuleSL(sorte, "r34");
    $("k-name").textContent = kurzname(sorte);
    $("k-name").title = kurzname(sorte);
    nameEinpassen();
    $("k-sub").innerHTML = esc(sorte.hersteller) + rollenName(sorte);
    const c = sorte.besonderheiten.slice(0, 2).map((b) => [b, ""]);
    c.push([`${spulenText(sorte.spulen)} im Lager`, "g"]);
    if (sorte.reste.length) c.push([`Rest bisher ${gramm(sorte.reste[sorte.reste.length - 1])}`, "o"]);
    const ams = amsSlotFuerTag(tag);
    if (ams) c.push([`${ams.drucker.name} · ${ams.ams.kurz}${ams.slot.slot}${ams.slot.rest >= 0 ? ` · ${ams.slot.rest} %` : ""}`, "ams"]);
    karteChips(c);
    S.haupt = da ? "speichern" : "nichts";
    haupt.textContent = S.inv ? "✓  Speichern & weiter" : "✓  Rest speichern";
    $("btn-wahl").textContent = S.inv ? "Nicht da" : "Andere Sorte";
    if (S.inv) $("k-titel").textContent = `Inventur · ${S.inv.i + 1} von ${S.inv.liste.length}${S.inv.titel ? " · " + S.inv.titel : ""}`;
  } else if (tag && bambu) {
    // Bambu-Lab-Spule, die noch keiner Sorte zugeordnet ist: Inhalt vom Tag zeigen und passende Sorte vorschlagen
    $("k-titel").textContent = `Bambu-Tag · NFC ${leser}`;
    $("k-swatch").className = "k-rolle";
    $("k-swatch").style.background = "";
    $("k-swatch").innerHTML = spuleSL({ hex: bambuHex(bambu), hersteller: "Bambu Lab", gewicht: bambu.gewicht || 1000, spulen: 1, reste: [], besonderheiten: [] }, "r34");
    $("k-name").textContent = bambu.detail || bambu.typ || "Bambu Lab";
    nameEinpassen();
    $("k-sub").textContent = ["Bambu Lab", bambu.material_id, bambu.variante].filter(Boolean).join(" · ");
    S.vorschlag = vorschlagFuerSlot({ filament_id: bambu.material_id, hex: bambuHex(bambu) });
    const c = [[bambuHex(bambu).toUpperCase(), ""]];
    if (bambu.gewicht) c.push([gramm(bambu.gewicht), ""]);
    c.push(S.vorschlag ? [`Vorschlag: ${kurzname(S.vorschlag)}`, "g"] : ["Nicht im Lager", "o"]);
    karteChips(c);
    // keine passende Sorte: aus den Chip-Daten anlegen (der SchichtLohn-Server ordnet sie zu, falls es sie doch gibt)
    S.haupt = S.vorschlag ? "zuordnen" : "anlegen";
    haupt.textContent = S.vorschlag ? `Als ${kurzname(S.vorschlag)} speichern` : "+  Aus dem Chip anlegen";
    $("btn-wahl").textContent = "Sorte wählen";
  } else if (tag) {
    $("k-titel").textContent = `Neuer Tag · NFC ${leser}`;
    $("k-swatch").className = "swatch s34";
    $("k-swatch").innerHTML = "";
    $("k-swatch").style.background = "var(--rand)";
    $("k-name").textContent = "Neue Spule";
    nameEinpassen();
    $("k-sub").textContent = `UID ${tag}`;
    const ams = amsSlotFuerTag(tag);
    S.vorschlag = ams ? vorschlagFuerSlot(ams.slot) : null;
    karteChips(ams ? [[`${ams.drucker.name} · ${ams.ams.kurz}${ams.slot.slot}`, "ams"], [S.vorschlag ? `Vorschlag: ${kurzname(S.vorschlag)}` : ams.slot.name, "g"]]
      : [["Keiner Sorte zugeordnet", "o"]]);
    S.haupt = "zuordnen";
    haupt.textContent = S.vorschlag ? `Als ${kurzname(S.vorschlag)} speichern` : "Sorte zuordnen";
    $("btn-wahl").textContent = "Sorte wählen";
  } else {
    $("k-titel").textContent = "Keine Spule erkannt";
    $("k-swatch").className = "swatch s34";
    $("k-swatch").innerHTML = "";
    $("k-swatch").style.background = "var(--rand2)";
    $("k-name").textContent = da ? "Ohne NFC-Tag" : "Waage ist leer";
    nameEinpassen();
    $("k-sub").textContent = da ? "Sorte aus dem Lager wählen" : "Spule mit Tag auflegen";
    karteChips([]);
    S.haupt = da ? "waehlen" : "nichts";
    haupt.textContent = da ? "Sorte wählen" : "✓  Rest speichern";
    $("btn-wahl").textContent = "Sorte wählen";
  }
  haupt.disabled = S.haupt === "nichts";
  $("btn-etikett").disabled = !sorte && !bambu;  // Bambu-Tag: Etikett auch ohne Lager-Eintrag
}

function auswahlStarten() {
  S.auswahlModus = true;
  if (!S.aktiv.tag) S.vorschlag = null;
  S.auswahlTag = S.aktiv.tag;
  zeige("lager");
}

// Ohne NFC-Chip weiß die Waage nicht, welche Rolle aufliegt. Passen mehrere (ein größerer Rest, eine volle Rolle,
// eine zusätzliche Rolle), wird gefragt statt geraten – sonst überschreibt das Wiegen mehrerer Rollen nacheinander
// immer denselben Rest. Liefert die Auswahl oder null (eindeutig, Server entscheidet wie bisher).
const MESS_TOLERANZ_G = 5, LEER_GRENZE_G = 10, VOLL_TOLERANZ_G = 15;
function rollenAuswahl(sorte, netto, tag) {
  if (tag || !sorte || !Array.isArray(sorte.reste)) return null;
  if (netto <= LEER_GRENZE_G || netto >= (sorte.gewicht || 1000) - VOLL_TOLERANZ_G) return null;
  if (sorte.reste.some((r) => Math.abs(r - netto) <= MESS_TOLERANZ_G)) return null;  // dieselbe Rolle nochmal gewogen
  const opts = sorte.reste.map((r, i) => ({ ziel: i, r })).filter((o) => o.r >= netto - MESS_TOLERANZ_G).sort((x, y) => x.r - y.r);
  const voll = Math.max(0, (sorte.spulen || 0) - sorte.reste.length);
  opts.push(voll ? { ziel: -1, voll } : { ziel: -2 });
  return opts.length > 1 ? opts : null;
}
function rollenDialog(sorte, netto, opts) {
  S.rollenWahl = { sorte: sorte.uid, netto, tag: S.aktiv.tag };
  $("leer-dlg").classList.remove("oben");
  const zeile = (o) => o.ziel >= 0
    ? `<button class="leer-zeile" data-rw="${o.ziel}"><span class="ellipse">Angebrochene Rolle</span><b>${gramm(o.r)} → ${gramm(netto)}</b></button>`
    : o.ziel === -1
      ? `<button class="leer-zeile" data-rw="-1"><span class="ellipse">Volle Rolle neu angebrochen</span><b>${o.voll} voll</b></button>`
      : `<button class="leer-zeile" data-rw="-2"><span class="ellipse">Weitere Rolle, noch nicht im Lager</span><b>+1</b></button>`;
  $("leer-box").innerHTML = `<span class="name20">Welche Rolle liegt auf?</span>
    <span class="sub14">Ohne NFC-Chip weiß die Waage das nicht. Gewogen: <b>${gramm(netto)}</b> Filament</span>
    <div class="leer-liste">${opts.map(zeile).join("")}</div>
    <div class="reihe gap10"><button class="knopf rahmen h50 wachsen" data-lw="zu">Abbrechen</button></div>`;
  $("leer-dlg").classList.remove("versteckt");
}

$("btn-haupt").onclick = () => {
  if (S.haupt === "speichern" && S.aktiv.sorte) {
    const opts = rollenAuswahl(S.aktiv.sorte, S.aktiv.netto, S.aktiv.tag);
    if (opts) { if (S.inv) S.inv.warten = true; return rollenDialog(S.aktiv.sorte, S.aktiv.netto, opts); }
    post("/api/rest", { sorte: S.aktiv.sorte.uid, netto: S.aktiv.netto, tag: S.aktiv.tag });
    if (S.inv) inventurWeiter("ok");
  } else if (S.haupt === "zuordnen" && S.vorschlag) {
    S.auswahlUid = S.vorschlag.uid;
    post("/api/zuordnen", { sorte: S.vorschlag.uid, tag: S.aktiv.tag });
    S.karteSchluessel = "";
  } else if (S.haupt === "anlegen" && S.aktiv.bambu) {
    post("/api/bambu_anlegen", { tag: S.aktiv.tag, bambu: S.aktiv.bambu });
    S.karteSchluessel = "";
  } else if (S.haupt === "zuordnen" || S.haupt === "waehlen") {
    auswahlStarten();
  }
};
$("btn-tara").onclick = () => post("/api/tara");
$("btn-wahl").onclick = () => (S.inv ? inventurWeiter("fehlt") : auswahlStarten());
$("btn-etikett").onclick = () => {
  const a = S.aktiv;
  const rest = a.da && S.z && S.z.stabil ? a.netto : 0;
  if (a.sorte) etikettOeffnen(a.sorte, rest);
  else if (a.bambu) etikettOeffnen(tagSorte(a.bambu), rest);
};
// Etikett direkt vom Bambu-Tag, ohne Lager-Eintrag: Werte vom Tag, Farbname vom Vorschlag (sonst nur Hex), kein QR-Code
function tagSorte(b) {
  const v = vorschlagFuerSlot({ filament_id: b.material_id, hex: bambuHex(b) });
  const typ = b.typ || "";
  const detail = String(b.detail || "").trim();
  const zusatz = typ && detail.toUpperCase().startsWith(typ.toUpperCase()) ? detail.slice(typ.length).trim() : (typ ? "" : detail);
  const s = {
    ausTag: true, hersteller: "Bambu Lab", material: typ || detail || "Filament", besonderheiten: zusatz ? [zusatz] : [],
    farbe: v ? v.farbe || "" : "", fcode: "", hex: bambuHex(b).toUpperCase(),
    duese_min: b.duese_min || -1, duese_max: b.duese_max || -1, bett_min: b.bett || -1, bett_max: b.bett || -1,
    trocknen_c: b.trocknen_c || -1, trocknen_h: b.trocknen_h || -1, gewicht: b.gewicht || 0, durchmesser: b.durchmesser || 1.75,
    flow: -1, mvs: -1, td: -1,
  };
  s.kurzname = [detail || typ, s.farbe].filter(Boolean).join(" ") || "Bambu-Tag";
  return s;
}

// ------------------------------------------------------------ Lager
// Herstellerlogo aus Home Assistant (config/www/hersteller → /local/hersteller), über die Waage geholt.
// Fehlt das Bild, bleibt der Name stehen.
function herstellerLogo(name, frage) {
  if (!name) return "";
  const v = S.et && S.et.bilder ? S.et.bilder[name] || 0 : 0;
  const fertig = logoGemerkt(name, v);  // schon einmal aufbereitet: sofort zeigen, ohne die Waage zu fragen
  if (fertig) return `<span class="hlogo bereit"><img src="${fertig}" alt="" data-fertig="1"><span class="hname">${frage ? markiere(name, frage) : esc(name)}</span></span>`;
  return `<span class="hlogo" data-name="${esc(name)}" data-v="${v}"><img src="/api/hersteller_bild?name=${encodeURIComponent(name)}${v ? `&v=${v}` : ""}" alt="" loading="lazy"
    onload="logoFaerben(this)" onerror="this.parentNode.classList.add('fehlt')"><span class="hname">${frage ? markiere(name, frage) : esc(name)}</span></span>`;
}
const logosAn = () => S.lager.logos !== false;

// Logo in Originalfarben, aber ohne weißen Hintergrund (durchsichtig).
const LOGO_FARBIG = new Map();
// Fertig aufbereitete Logos bleiben im Browser gespeichert (je Name, Bild-Version und Schriftfarbe),
// damit das Lager beim nächsten Öffnen nicht wieder jedes Logo über die Waage holen muss.
let LOGO_SPEICHER = null;
const logoSchrift = () => getComputedStyle(document.body).color;
function logoSpeicher() {
  if (LOGO_SPEICHER) return LOGO_SPEICHER;
  try { LOGO_SPEICHER = JSON.parse(localStorage.getItem("fl_logos") || "{}") || {}; } catch (e) { LOGO_SPEICHER = {}; }
  return LOGO_SPEICHER;
}
function logoGemerkt(name, v) { return logoSpeicher()[`${name}|${v}|${logoSchrift()}`] || ""; }
function logoMerken(name, v, farbe, url) {
  const m = logoSpeicher();
  for (const k of Object.keys(m)) if (k.startsWith(name + "|")) delete m[k];  // ältere Fassungen raus
  m[`${name}|${v}|${farbe}`] = url;
  try { localStorage.setItem("fl_logos", JSON.stringify(m)); } catch (e) { /* Speicher voll: nur bis zum Neuladen */ }
}
function logoFaerben(img) {
  const box = img.parentNode;
  if (!img.naturalWidth) { box.classList.add("fehlt"); return; }
  if (img.dataset.fertig) return;
  const farbe = getComputedStyle(box).color;
  const schluessel = img.src + "|" + farbe;
  const fertig = (url) => { img.dataset.fertig = "1"; img.src = url; box.classList.add("bereit"); };
  if (LOGO_FARBIG.has(schluessel)) { fertig(LOGO_FARBIG.get(schluessel)); return; }
  try {
    const sk = Math.min(1, 240 / img.naturalHeight, 600 / img.naturalWidth);
    const w = Math.max(1, Math.round(img.naturalWidth * sk)), h = Math.max(1, Math.round(img.naturalHeight * sk));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h), p = d.data;
    // Weißen/hellen Hintergrund vom Rand her entfernen (Flutfüllung) – Farben des Logos bleiben original.
    const hell = (i) => {
      const r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2];
      return p[i * 4 + 3] > 0 && Math.min(r, g, b) > 200 && Math.max(r, g, b) - Math.min(r, g, b) < 30;
    };
    const weg = new Uint8Array(w * h), stapel = [];
    for (let i = 0; i < w; i++) stapel.push(i, (h - 1) * w + i);
    for (let j = 0; j < h; j++) stapel.push(j * w, j * w + w - 1);
    while (stapel.length) {
      const i = stapel.pop();
      if (weg[i] || !(p[i * 4 + 3] < 30 || hell(i))) continue;
      weg[i] = 1;
      const xx = i % w, yy = (i - xx) / w;
      if (xx > 0) stapel.push(i - 1); if (xx < w - 1) stapel.push(i + 1);
      if (yy > 0) stapel.push(i - w); if (yy < h - 1) stapel.push(i + w);
    }
    // Kantenglättung: Pixel neben dem Hintergrund je nach Helligkeit teilweise durchsichtig
    for (let i = 0; i < w * h; i++) {
      if (weg[i]) { p[i * 4 + 3] = 0; continue; }
      const xx = i % w, yy = (i - xx) / w;
      const rand = (xx > 0 && weg[i - 1]) || (xx < w - 1 && weg[i + 1]) || (yy > 0 && weg[i - w]) || (yy < h - 1 && weg[i + w]);
      if (rand) {
        const lum = (0.299 * p[i * 4] + 0.587 * p[i * 4 + 1] + 0.114 * p[i * 4 + 2]) / 255;
        p[i * 4 + 3] = Math.round(p[i * 4 + 3] * Math.min(1, Math.max(0, (1 - lum) / 0.25)));
      }
    }
    // Schwarze/dunkelgraue Logos wären auf dem dunklen Hintergrund unsichtbar:
    // nur unbunte dunkle Pixel in Schriftfarbe aufhellen, bunte Teile bleiben wie sie sind.
    let dunkel = 0, sichtbar = 0;
    for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 128) {
      sichtbar++;
      if (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2] < 90) dunkel++;
    }
    if (sichtbar && dunkel / sichtbar > 0.5) {
      const m = farbe.match(/\d+(\.\d+)?/g) || ["230", "230", "230"];
      const [fr, fg, fb] = m.map(Number);
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i], g = p[i + 1], b = p[i + 2];
        if (Math.max(r, g, b) - Math.min(r, g, b) < 40 && 0.299 * r + 0.587 * g + 0.114 * b < 140) { p[i] = fr; p[i + 1] = fg; p[i + 2] = fb; }
      }
    }
    x.putImageData(d, 0, 0);
    const url = c.toDataURL("image/png");
    LOGO_FARBIG.set(schluessel, url);
    if (box.dataset.name) logoMerken(box.dataset.name, box.dataset.v || "0", logoSchrift(), url);
    fertig(url);
  } catch (e) { box.classList.add("bereit"); }
}

// ------------------------------------------------------------ Lager: Suche, Filter, Sortierung
// Einstellungen je Gerät: Stil der Filter (Auswahlliste oder Knöpfe wie früher) und Sortierung
function lagerOpt() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem("fl_lager") || "null"); } catch (e) { /* ohne Speicher */ }
  o = o && typeof o === "object" ? o : {};
  if (!["liste", "knoepfe"].includes(o.stil)) o.stil = "liste";
  if (!["treffer", "name", "hersteller", "bestand", "farbe"].includes(o.sort)) o.sort = "name";
  if (typeof o.mat !== "string") o.mat = "alle";
  // seit 2.20: „Nach …“ und Filter wie in SchichtLohn – frühere Wahl übernehmen
  if (!["material", "hersteller", "farbe", "besonderheit", "bestand"].includes(o.gruppe))
    o.gruppe = "hersteller"; // Start: nach Marke, ohne Filter, alles zugeklappt
  if (!o.fl || typeof o.fl !== "object") o.fl = {};
  if (!Array.isArray(o.auf)) o.auf = []; // aufgeklappte Gruppen – alle anderen sind zu
  return o;
}
S.lager = lagerOpt();
function lagerOptSpeichern() { try { localStorage.setItem("fl_lager", JSON.stringify(S.lager)); } catch (e) { /* nur bis zum Neuladen */ } }

const normal = (t) => String(t || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9#+]+/g, " ").trim();
// Farben und Begriffe deutsch ↔ englisch – jede Gruppe gilt als gleichwertig
const SYNONYME = [["schwarz", "black", "noir"], ["weiss", "white", "weis"], ["grau", "gray", "grey"], ["rot", "red"],
  ["blau", "blue"], ["gruen", "green"], ["gelb", "yellow"], ["orange"], ["lila", "violett", "purple", "violet"],
  ["rosa", "pink", "magenta"], ["braun", "brown"], ["silber", "silver"], ["gold", "golden"], ["beige", "creme", "cream", "ivory", "elfenbein"],
  ["transparent", "klar", "clear", "translucent", "durchsichtig"], ["natur", "natural", "naturel"], ["holz", "wood"],
  ["seide", "silk"], ["matt", "matte"], ["glitzer", "sparkle", "galaxy", "glitter"], ["metall", "metallic", "metal"],
  ["carbon", "cf", "kohlefaser"], ["glas", "gf", "glasfaser"], ["leuchtend", "glow", "nachtleuchtend"], ["marmor", "marble"]];
const SYN = new Map();
for (const g of SYNONYME) for (const w of g) SYN.set(w, g);
const STICHWORTE = { angebrochen: (s) => s.reste.length > 0, rest: (s) => s.reste.length > 0, reste: (s) => s.reste.length > 0,
  leer: (s) => s.spulen === 0, aufgebraucht: (s) => s.spulen === 0, voll: (s) => s.spulen > 0 && !s.reste.length,
  nfc: (s) => s.nfc.length > 0 };

function suchIndex(s) {
  if (s._idx) return s._idx;
  const felder = [[s.hersteller, 3], [s.material, 3], [s.farbe, 3], [(s.besonderheiten || []).join(" "), 2], [s.summary, 1],
    [s.fcode, 2], [s.bambu_id, 1], [(s.codes || []).join(" "), 1], [s.ort, 2], [(s.nfc || []).join(" "), 1]];
  const tok = [];
  for (const [t, g] of felder) for (const w of normal(t).split(" ")) if (w) tok.push([w, g]);
  return (s._idx = tok);
}
function abstand(a, b, max) {  // Levenshtein mit frühem Abbruch
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    let klein = i;
    for (let j = 1; j <= b.length; j++) {
      n[j] = Math.min(v[j] + 1, n[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      klein = Math.min(klein, n[j]);
    }
    if (klein > max) return max + 1;
    v = n;
  }
  return v[b.length];
}
function synonymGruppe(wort) {
  if (SYN.has(wort)) return SYN.get(wort);
  if (wort.length < 4) return null;
  const grenze = wort.length >= 7 ? 2 : 1;  // Tippfehler: „schwraz“ → schwarz/black
  for (const [k, g] of SYN) if (k.length >= 4 && abstand(wort, k, grenze) <= grenze) return [wort, ...g];
  return null;
}
function wortPunkte(idx, wort) {
  const varianten = synonymGruppe(wort) || [wort];
  let best = 0;
  for (const [t, g] of idx) {
    for (const w of varianten) {
      let p = 0;
      if (t === w) p = 10;
      else if (t.startsWith(w)) p = 6;
      else if (w.length >= 3 && t.includes(w)) p = 3;
      else if (w.length >= 4 && abstand(w, t.slice(0, w.length + 1), w.length >= 7 ? 2 : 1) <= (w.length >= 7 ? 2 : 1)) p = 2;
      best = Math.max(best, p * g);
    }
  }
  return best;
}
/** Treffer mit Punktzahl oder null. Stichwörter (angebrochen, leer, voll, nfc, „ohne nfc“) filtern direkt. */
function suchTreffer(s, frage) {
  const woerter = normal(frage).split(" ").filter(Boolean);
  let punkte = 0;
  for (let i = 0; i < woerter.length; i++) {
    const w = woerter[i];
    if (w === "ohne" && woerter[i + 1] === "nfc") { if (s.nfc.length) return null; i++; continue; }
    if (STICHWORTE[w]) { if (!STICHWORTE[w](s)) return null; punkte += 5; continue; }
    const p = wortPunkte(suchIndex(s), w);
    if (!p) return null;
    punkte += p;
  }
  return punkte;
}
function markiere(text, frage) {
  let h = esc(text);
  const woerter = normal(frage).split(" ").filter((w) => w.length >= 2 && !STICHWORTE[w] && w !== "ohne");
  const alle = [...new Set(woerter.flatMap((w) => synonymGruppe(w) || [w]))].sort((a, b) => b.length - a.length);
  if (!alle.length) return h;
  const muster = alle.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ae/g, "(?:ae|ä)").replace(/oe/g, "(?:oe|ö)")
    .replace(/ue/g, "(?:ue|ü)").replace(/ss/g, "(?:ss|ß)")).join("|");
  return h.replace(new RegExp(`(${muster})`, "gi"), "<mark>$1</mark>");
}
function farbton(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex || "");
  if (!m) return [9, 0];
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  if (d < 0.08) return [8, 1 - l];  // Grautöne ans Ende, hell nach dunkel
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.floor(((h * 60 + 360) % 360) / 30), l];
}
const materialName = (s) => (s.material || "Ohne Material").trim().toUpperCase();
function materialListe() {
  const z = new Map();
  for (const s of S.sorten) z.set(materialName(s), (z.get(materialName(s)) || 0) + 1);
  return [...z.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
// Lager wie in SchichtLohn: Suche, „Nach …“ (Gruppen), Filter (Material, Marke, Farbe, Bestand), Gruppen einklappbar
const GRUPPEN = [["material", "Material"], ["hersteller", "Marke"], ["farbe", "Farbe"], ["besonderheit", "Besonderheit"], ["bestand", "Bestand"]];
const FAM = ["Schwarz", "Grau", "Weiß", "Braun", "Beige", "Rot", "Orange", "Gelb", "Grün", "Türkis", "Blau", "Lila", "Pink"];
const FAM_HEX = { Schwarz: "#111111", Grau: "#8a8a8a", Weiß: "#f2f2f2", Braun: "#6d4c41", Beige: "#d8c3a0", Rot: "#d32f2f", Orange: "#f57c00",
  Gelb: "#fdd835", Grün: "#43a047", Türkis: "#26a69a", Blau: "#1e63c8", Lila: "#7b3fb0", Pink: "#ec5f9a" };
// Farbfamilie wie in SchichtLohn
function familie(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex || "");
  if (!m) return "Grau";
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let hue = 0;
  if (d) hue = (mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  hue = (hue + 360) % 360;
  if (l < 0.13) return "Schwarz";
  if (l > 0.9 && s < 0.5) return "Weiß";
  if (s < 0.15) return l > 0.82 ? "Weiß" : "Grau";
  if (hue >= 10 && hue < 45 && (l < 0.4 || (l < 0.5 && s < 0.6))) return "Braun";
  if (hue >= 20 && hue < 55 && l >= 0.55 && (s < 0.5 || l > 0.75)) return "Beige";
  if (hue < 15 || hue >= 345) return "Rot";
  if (hue < 40) return "Orange";
  if (hue < 70) return "Gelb";
  if (hue < 165) return "Grün";
  if (hue < 195) return "Türkis";
  if (hue < 255) return "Blau";
  if (hue < 300) return "Lila";
  return "Pink";
}
const ORTE = [["angebrochen", "Angebrochen"], ["voll", "Nur volle"], ["leer", "Aufgebraucht"]];
function lagerFilter() { if (!S.lager.fl || typeof S.lager.fl !== "object") S.lager.fl = {}; return S.lager.fl; }
function passtMaterial(s) {
  if (S.lager.stil === "knoepfe") return passtFilter(s, S.filter);
  const fl = lagerFilter();
  if (fl.material && materialName(s) !== fl.material) return false;
  if (fl.hersteller && (s.hersteller || "Ohne Marke") !== fl.hersteller) return false;
  if (fl.farbe && familie(s.hex) !== fl.farbe) return false;
  if (fl.ort === "angebrochen" && !s.reste.length) return false;
  if (fl.ort === "voll" && (s.reste.length || !s.spulen)) return false;
  if (fl.ort === "leer" && s.spulen > 0) return false;
  return true;
}
// Gruppe einer Sorte für „Nach …“ – Name und Reihenfolge
function gruppeVon(s, art) {
  if (art === "hersteller") return s.hersteller || "Ohne Marke";
  if (art === "farbe") return familie(s.hex);
  if (art === "besonderheit") return s.besonderheiten[0] || "Ohne Besonderheit";
  return materialName(s);
}
function gruppenOrdnung(art, a, b) {
  if (art === "farbe") return FAM.indexOf(a) - FAM.indexOf(b);
  const ohne = (x) => /^Ohne /.test(x);
  return ohne(a) - ohne(b) || a.localeCompare(b, "de", { sensitivity: "base" });
}
function sortieren(liste, frage) {
  const art = frage ? "treffer" : S.lager.stil === "knoepfe" ? "keine" : S.lager.gruppe === "bestand" ? "bestand" : "name";
  const nach = (f) => (a, b) => String(f(a.s)).localeCompare(String(f(b.s)), "de", { numeric: true, sensitivity: "base" });
  const vgl = {
    treffer: (a, b) => b.p - a.p || nach(kurzname)(a, b),
    name: nach((s) => `${kurzname(s)} ${s.hersteller}`),
    bestand: (a, b) => (a.s.spulen === 0) - (b.s.spulen === 0) || a.s.bestand_g - b.s.bestand_g || nach(kurzname)(a, b),
  }[art] || (() => 0);
  return liste.sort(vgl);
}
let ddOffen = "";
const DD_ICON = {
  runter: '<path d="m6 9 6 6 6-6"/>', hoch: '<path d="m6 15 6-6 6 6"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  zu: '<path d="m7 15 5-5 5 5"/><path d="m7 20 5-5 5 5" opacity=".45"/>', auf: '<path d="m7 9 5 5 5-5"/><path d="m7 4 5 5 5-5" opacity=".45"/>',
};
const ddIcon = (n) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DD_ICON[n]}</svg>`;
const gruppeName = () => (GRUPPEN.find(([k]) => k === S.lager.gruppe) || GRUPPEN[0])[1];
// Auswahl für einen Filter: [Wert, Text, Anzahl]
function filterWerte(k) {
  const z = new Map();
  const zaehl = (v) => z.set(v, (z.get(v) || 0) + 1);
  for (const s of S.sorten) {
    if (k === "material") zaehl(materialName(s));
    else if (k === "hersteller") zaehl(s.hersteller || "Ohne Marke");
    else if (k === "farbe") zaehl(familie(s.hex));
  }
  if (k === "ort") return ORTE.map(([v, t]) => [v, t, S.sorten.filter((s) => (v === "angebrochen" ? s.reste.length : v === "leer" ? !s.spulen : s.spulen && !s.reste.length)).length]);
  const liste = [...z.entries()].map(([v, n]) => [v, v, n]);
  return k === "farbe" ? liste.sort((a, b) => FAM.indexOf(a[0]) - FAM.indexOf(b[0])) : liste.sort((a, b) => gruppenOrdnung(k, a[0], b[0]));
}
const FILTER_NAMEN = { material: ["Material", "Alle Materialien"], hersteller: ["Marke", "Alle Marken"], farbe: ["Farbe", "Alle Farben"], ort: ["Bestand", "Überall"] };
function filterLeiste() {
  const f = $("filter");
  f.className = S.lager.stil === "knoepfe" ? "reihe gap8" : "reihe gap8 dd-reihe";
  if (S.lager.stil === "knoepfe") {
    f.innerHTML = FILTER.map((x, i) => `<button class="filter${i === S.filter ? " an" : ""}" data-f="${i}">${x}</button>`).join("");
    $("filterzeile").innerHTML = "";
    $("filterzeile").classList.add("versteckt");
    return;
  }
  const fl = lagerFilter();
  const nF = Object.values(fl).filter(Boolean).length;
  const alleZu = S.lager.gruppe !== "bestand" && !(S.lager.auf || []).length;
  f.innerHTML = `<div class="dd-halter"><button class="dd${ddOffen === "gruppe" ? " auf" : ""}" data-dd="gruppe"><b>Nach ${gruppeName()}</b>${ddIcon(ddOffen === "gruppe" ? "hoch" : "runter")}</button>${ddOffen === "gruppe" ? ddPanel("gruppe") : ""}</div>
    <button class="dd${S.lager.filterAuf || nF ? " an" : ""}" data-filterauf="1" aria-expanded="${!!S.lager.filterAuf}">${ddIcon("filter")}<b>Filter</b>${nF ? `<span class="dd-zahl">${nF}</span>` : ""}</button>
    ${S.lager.gruppe !== "bestand" ? `<button class="dd quadrat" data-allezu="1" aria-label="${alleZu ? "Alle aufklappen" : "Alle einklappen"}" title="${alleZu ? "Alle aufklappen" : "Alle einklappen"}">${ddIcon(alleZu ? "auf" : "zu")}</button>` : ""}`;
  const z = $("filterzeile");
  z.classList.toggle("versteckt", !S.lager.filterAuf);
  if (!S.lager.filterAuf) { z.innerHTML = ""; return; }
  z.innerHTML = Object.entries(FILTER_NAMEN).map(([k, [titel, alle]]) => {
    const w = fl[k];
    const text = !w ? titel : k === "ort" ? (ORTE.find(([v]) => v === w) || [0, w])[1] : w;
    return `<div class="dd-halter wachsen"><button class="dd breit${w ? " an" : ""}${ddOffen === "f-" + k ? " auf" : ""}" data-dd="f-${k}" aria-label="${titel}: ${esc(text)}"><b class="ellipse">${esc(text)}</b>${ddIcon(ddOffen === "f-" + k ? "hoch" : "runter")}</button>${ddOffen === "f-" + k ? ddPanel("f-" + k) : ""}</div>`;
  }).join("") + (nF ? `<button class="dd quadrat" data-zuruecksetzen="1" aria-label="Filter zurücksetzen" title="Filter zurücksetzen"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>` : "");
}
function ddPanel(art) {
  if (art === "gruppe") return `<div class="dd-panel">${GRUPPEN.map(([k, t]) =>
    `<button class="dd-o${S.lager.gruppe === k ? " an" : ""}" data-gruppe="${k}"><span>Nach ${t}</span><small>${k === "bestand" ? "wenig zuerst" : ""}</small></button>`).join("")}</div>`;
  const k = art.slice(2);
  const fl = lagerFilter();
  return `<div class="dd-panel${k === "ort" ? " rechts" : ""}"><button class="dd-o${!fl[k] ? " an" : ""}" data-fk="${k}" data-fv=""><span>${FILTER_NAMEN[k][1]}</span><small>${S.sorten.length}</small></button><div class="dd-trenner"></div>
    ${filterWerte(k).map(([v, t, n]) => `<button class="dd-o${fl[k] === v ? " an" : ""}" data-fk="${k}" data-fv="${esc(v)}"><span>${k === "farbe" ? `<i class="fpunkt" style="background:${FAM_HEX[v] || "#888"}"></i>` : ""}${esc(t)}</span><small>${n}</small></button>`).join("")}</div>`;
}
function filterKlick(e) {
  const d = e.target.closest("[data-dd]"), g = e.target.closest("[data-gruppe]"), fk = e.target.closest("[data-fk]"), b = e.target.closest("[data-f]");
  if (d) { ddOffen = ddOffen === d.dataset.dd ? "" : d.dataset.dd; filterLeiste(); return; }
  if (g) { S.lager.gruppe = g.dataset.gruppe; S.lager.auf = []; ddOffen = ""; lagerOptSpeichern(); return liste(); }
  if (fk) { lagerFilter()[fk.dataset.fk] = fk.dataset.fv; ddOffen = ""; lagerOptSpeichern(); return liste(); }
  if (e.target.closest("[data-filterauf]")) { S.lager.filterAuf = !S.lager.filterAuf; ddOffen = ""; lagerOptSpeichern(); return liste(); }
  if (e.target.closest("[data-zuruecksetzen]")) { S.lager.fl = {}; ddOffen = ""; lagerOptSpeichern(); return liste(); }
  if (e.target.closest("[data-allezu]")) {
    const alle = [...new Set(S.sorten.map((s) => gruppeVon(s, S.lager.gruppe)))];
    S.lager.auf = (S.lager.auf || []).length ? [] : alle;
    lagerOptSpeichern();
    return liste();
  }
  if (b) { S.filter = Number(b.dataset.f); liste(); }
}
$("filter").onclick = filterKlick;
$("filterzeile").onclick = filterKlick;
document.addEventListener("click", (e) => {
  // composedPath statt closest: das angeklickte Element ist nach dem Neuzeichnen schon aus dem Dokument
  const pfad = e.composedPath();
  if (ddOffen && !pfad.includes($("filter")) && !pfad.includes($("filterzeile"))) { ddOffen = ""; filterLeiste(); }
});

function zeileHtml(s, q, vorschlag) {
  return `<div class="zeile${s === vorschlag ? " vorschlag" : ""}" data-uid="${esc(s.uid)}">
      ${spuleSL(s, "r30")}
      <div class="spalte gap2 wachsen minw0"><span class="ellipse" style="font-weight:600;font-size:15px">${markiere(kurzname(s), q)}${rollenName(s)}</span>
        <span class="sub14 ellipse unterzeile">${logosAn() && s.hersteller ? herstellerLogo(s.hersteller, q) + markiere([...s.besonderheiten.slice(0, 2), s.ort].filter(Boolean).map((x) => ` · ${x}`).join(""), q)
          : markiere(unterzeile(s) + (s.ort ? ` · ${s.ort}` : ""), q)}</span></div>
      ${s === vorschlag ? '<span class="chip ams">Vorschlag aus AMS</span>' : s.nfc.length ? '<span class="chip b">NFC</span>' : ""}
      <div class="rechts"><div class="anz${s.spulen ? "" : " leer"}">${spulenText(s.spulen)}</div>
        <div class="sub14">${esc(restText(s))}</div></div></div>`;
}
const kgText = (g) => g >= 1000 ? `${String(Math.round(g / 100) / 10).replace(".", ",")} kg` : `${Math.round(g)} g`;
function gruppenKopf(name, art, liste, zu) {
  const g = liste.reduce((a, s) => a + (s.bestand_g || 0), 0);
  const marke = art === "material" ? `<span class="g-mat">${esc(name)}</span>`
    : art === "hersteller" && logosAn() && !/^Ohne /.test(name) ? `<span class="g-marke">${herstellerLogo(name)}</span>`
    : art === "farbe" ? `<span class="g-name"><i class="fpunkt" style="background:${FAM_HEX[name] || "#888"}"></i>${esc(name)}</span>`
    : `<span class="g-name">${esc(name)}</span>`;
  return `<div class="g-kopf${zu ? " zu" : ""}" data-g="${esc(name)}"><span class="g-pfeil">${ddIcon(zu ? "runter" : "hoch")}</span>${marke}
    <span class="g-anz">${liste.length} ${liste.length === 1 ? "Sorte" : "Sorten"}</span><b class="g-kg">${kgText(g)}</b></div>`;
}

function liste() {
  filterLeiste();
  const q = $("suche").value.trim();
  let n = 0, weitere = 0;
  const html = [];
  const vorschlag = S.auswahlModus && S.vorschlag ? S.vorschlag : null;
  const treffer = [];
  for (const s of S.sorten) {
    if (s === vorschlag) continue;
    if (!passtMaterial(s)) continue;
    const p = q ? suchTreffer(s, q) : 0;
    if (p === null) continue;
    treffer.push({ s, p });
  }
  sortieren(treffer, q);
  const art = S.lager.gruppe;
  const gruppiert = !q && !vorschlag && S.lager.stil !== "knoepfe" && art !== "bestand";
  if (vorschlag) { html.push(zeileHtml(vorschlag, q, vorschlag)); n++; }
  if (gruppiert) {
    const gruppen = new Map();
    for (const { s } of treffer) {
      const k = gruppeVon(s, art);
      if (!gruppen.has(k)) gruppen.set(k, []);
      gruppen.get(k).push(s);
    }
    const auf = new Set(S.lager.auf || []);
    for (const k of [...gruppen.keys()].sort((a, b) => gruppenOrdnung(art, a, b))) {
      const liste = gruppen.get(k);
      html.push(gruppenKopf(k, art, liste, !auf.has(k)));
      if (!auf.has(k)) continue;
      for (const s of liste) {
        if (n >= MAX_ZEILEN) { weitere++; continue; }
        n++;
        html.push(zeileHtml(s, q, vorschlag));
      }
    }
  } else {
    for (const { s } of treffer) {
      if (n >= MAX_ZEILEN) { weitere++; continue; }
      n++;
      html.push(zeileHtml(s, q, vorschlag));
    }
  }
  if (q) $("suche-n").textContent = `${treffer.length} Treffer`; else $("suche-n").textContent = "";
  if (!treffer.length && !vorschlag) html.push(`<div class="leer-hinweis">${S.sorten.length ? "Keine passende Sorte" : "Lager wird geladen …"}</div>`);
  if (weitere) html.push(`<div class="leer-hinweis">… und ${weitere} weitere – Suche verwenden</div>`);
  $("liste").innerHTML = html.join("");
}

$("liste").onclick = (e) => {
  const gk = e.target.closest(".g-kopf");
  if (gk) {
    const auf = new Set(S.lager.auf || []);
    auf.has(gk.dataset.g) ? auf.delete(gk.dataset.g) : auf.add(gk.dataset.g);
    S.lager.auf = [...auf];
    lagerOptSpeichern();
    return liste();
  }
  const z = e.target.closest(".zeile");
  if (!z) return;
  const s = findeUid(z.dataset.uid);
  if (!s) return;
  if (S.auswahlModus) {
    S.auswahlModus = false;
    S.auswahlUid = s.uid;
    if (S.auswahlTag && !s.nfc.includes(S.auswahlTag)) post("/api/zuordnen", { sorte: s.uid, tag: S.auswahlTag });
    zeige("wiegen");
  } else {
    S.detailUid = s.uid;
    zeige("detail");
  }
};

function reste() {
  const alle = [];
  for (const s of S.sorten) for (const g of s.reste) alle.push([s, g]);
  alle.sort((a, b) => b[1] - a[1]);
  $("reste").innerHTML = alle.length ? alle.slice(0, 7).map(([s, g]) => `<div class="rest-zeile">
      ${spuleSL(s, "r22", { reste: [g] })}
      <div class="wachsen minw0"><div class="ellipse" style="font-size:13px;font-weight:600">${esc(kurzname(s))}</div>
        <div class="balken"><div style="width:${Math.max(2, (g * 100) / s.gewicht)}%;background:${g < 250 ? "var(--rot)" : "var(--orange)"}"></div></div></div>
      <span style="font-size:13px;font-weight:700;min-width:50px;text-align:right;white-space:nowrap;flex:0 0 auto">${gramm(g)}</span></div>`).join("")
    : '<span class="sub14">Keine angebrochenen Rollen</span>';
}

// ------------------------------------------------------------ Bildschirmtastatur (Suche und Eingabefelder)
const TASTEN = ["1234567890", "QWERTZUIOPÜ", "ASDFGHJKLÖÄ", "YXCVBNM-"];
const TASTEN_SONDER = ["1234567890", "qwertzuiop", "asdfghjkl.", "yxcvbnm:/_"];
let tastaturZiel = null;
let gross = false;
function tastaturZeichnen() {
  const reihen = tastaturZiel && tastaturZiel.dataset.tastatur === "frei" ? (gross ? TASTEN : TASTEN_SONDER) : TASTEN;
  $("tastatur").innerHTML = reihen.map((r) => `<div class="t-reihe">${[...r].map((k) => `<button data-k="${esc(k)}">${esc(k)}</button>`).join("")}</div>`).join("")
    + `<div class="t-reihe">${tastaturZiel && tastaturZiel.dataset.tastatur === "frei" ? '<button class="breit" data-k="⇧">⇧ Groß</button>' : ""}
       <button class="breit" data-k="⌫">⌫ Löschen</button><button class="breit" data-k=" ">Leerzeichen</button>
       <button class="breit" data-k="leeren">Leeren</button><button class="breit ok" data-k="ok">Fertig</button></div>`;
}
function tastatur(an, ziel) {
  if (an) { tastaturZiel = ziel || $("suche"); gross = false; tastaturZeichnen(); }
  $("tastatur").classList.toggle("versteckt", !an);
  $("e-inhalt").style.paddingBottom = an && tastaturZiel && tastaturZiel.id !== "suche" ? "220px" : "";
  if (!an && tastaturZiel) { tastaturZiel.blur(); tastaturZiel = null; }
}
document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (el.matches && (el.id === "suche" || el.matches("input[data-tastatur]"))) {
    tastatur(true, el);
    if (el.id !== "suche") setTimeout(() => el.scrollIntoView({ block: "start", behavior: "smooth" }), 0);
  }
});
$("tastatur").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b || !tastaturZiel) return;
  const i = tastaturZiel;
  const k = b.dataset.k;
  if (k === "ok") { tastatur(false); return; }
  if (k === "⇧") { gross = !gross; tastaturZeichnen(); return; }
  if (k === "⌫") i.value = i.value.slice(0, -1);
  else if (k === "leeren") i.value = "";
  else i.value += i.id === "suche" ? k.toLowerCase() : k;
  i.dispatchEvent(new Event("input", { bubbles: true }));
};
$("suche").addEventListener("input", () => liste());

// ------------------------------------------------------------ Detail
function bereich(a, b, e) {
  if (a < 0 && b < 0) return "–";
  if (a < 0 || a === b) return `${b}${e}`;
  if (b < 0) return `${a}${e}`;
  return `${a}–${b}${e}`;
}
function detail() {
  const s = findeUid(S.detailUid);
  const ziel = $("seite-detail");
  if (!s) { ziel.innerHTML = ""; return; }
  const chips = [s.material ? `<span class="chip">${esc(s.material)}</span>` : "",
    ...s.besonderheiten.slice(0, 2).map((b) => `<span class="chip b">${esc(b)}</span>`)].join("");
  const tw = Etikett.trocknen(s);
  let trocknen = tw ? `${tw.richtwert ? "~" : ""}${tw.c} °C${tw.h > 0 ? ` · ${tw.h} h` : ""}` : "–";
  const getr = Etikett.datum(s.getrocknet);
  const heute = new Date();
  const heuteIso = `${heute.getFullYear()}-${String(heute.getMonth() + 1).padStart(2, "0")}-${String(heute.getDate()).padStart(2, "0")}`;
  const zeile = (n, w) => `<div class="info-zeile"><span>${n}</span><span>${esc(w || "–")}</span></div>`;
  ziel.innerHTML = `
    <section class="panel gruen links300">
      <div class="reihe gap10 mitte"><button class="knopf rahmen zurueck" id="d-zurueck" aria-label="Zurück zum Lager">‹</button>
        <div class="spalte minw0"><span class="name20 ellipse">${esc(kurzname(s))}${rollenName(s)}</span><span class="sub14">${logosAn() ? herstellerLogo(s.hersteller) : esc(s.hersteller)}</span></div></div>
      <div class="reihe gap12 mitte">${spuleSL(s, "r64")}
        <div class="spalte gap6"><div class="chips">${chips}</div><span class="sub14">${komma(s.durchmesser, 2)} mm · ${gramm(s.gewicht)}</span></div></div>
      <div class="reihe gap10"><div class="kachel"><b>${s.spulen}</b><span>Spulen</span></div>
        <div class="kachel"><b>${s.reste.length}</b><span>angebrochen</span></div></div>
      <div class="reihe gap8">
        <button class="knopf rahmen quadrat" data-d="-1" aria-label="Eine Spule weniger">−</button>
        <button class="knopf primaer wachsen" id="d-wiegen" style="height:52px;font-size:15px">Spule wiegen</button>
        <button class="knopf rahmen quadrat" data-d="1" aria-label="Eine Spule mehr">+</button></div>
    </section>
    <section class="spalte gap10 wachsen minw0">
      <div class="reihe gap10"><div class="wert-kachel"><span class="ueber">Düse</span><b>${bereich(s.duese_min, s.duese_max, " °C")}</b></div>
        <div class="wert-kachel"><span class="ueber">Trocknen${tw && tw.richtwert ? " (Richtwert)" : ""}</span><b>${trocknen}</b></div></div>

      <div class="info-liste">
        <div class="info-zeile mitte"><span>Zuletzt getrocknet</span><span class="reihe gap8 mitte">${getr || "–"}
          <button class="mini-knopf" id="d-getrocknet"${s.getrocknet === heuteIso ? " disabled" : ""}>Heute</button></span></div>
        <div class="info-zeile mitte"><span>Lagerort</span>${S.ortBearbeiten === s.uid
          ? `<span class="reihe gap6 mitte wachsen" style="justify-content:flex-end"><input id="d-ort" class="et-eigene klein" data-tastatur="frei" maxlength="40" placeholder="z. B. Regal 2 oben" value="${esc(s.ort || "")}" aria-label="Lagerort"><button class="mini-knopf" id="d-ort-ok">OK</button></span>`
          : `<span class="reihe gap8 mitte">${esc(s.ort || "–")}<button class="mini-knopf" id="d-ort-an">Ändern</button></span>`}</div>
        <div class="info-zeile mitte"><span>Leere Spule</span><span class="reihe gap8 mitte">${s.leer_g > 0 ? gramm(s.leer_g) : `${gramm(leerFuer(s, null, S.z || {}))} <span class="sub14">Standard</span>`}
          ${s.leer_g > 0 ? '<button class="mini-knopf" id="d-leer-weg">Standard</button>' : ""}
          <button class="mini-knopf" id="d-leer" title="Leere Spule auflegen, dann tippen">Jetzt wiegen</button></span></div>
        ${zeile("Reste", s.reste.map(gramm).join(", "))}${zeile("Bambu-ID", s.bambu_id)}${zeile("Farbcode", s.fcode)}
        ${zeile("EAN", s.codes[0])}${zeile("NFC-Tags", s.nfc.length ? `${s.nfc.length} zugeordnet` : "")}</div>
      <button class="knopf rahmen h50" id="d-etikett">${icon("etikett")}Etikett drucken</button>
    </section>`;
  $("d-zurueck").onclick = () => zeige("lager");
  $("d-getrocknet").onclick = () => post("/api/feld", { sorte: s.uid, feld: "getrocknet", wert: heuteIso });
  if ($("d-ort-an")) $("d-ort-an").onclick = () => { S.ortBearbeiten = s.uid; detail(); $("d-ort").focus(); };
  if ($("d-ort-ok")) {
    $("d-ort-ok").onclick = () => {
      S.ortBearbeiten = null;
      tastatur(false);
      post("/api/feld", { sorte: s.uid, feld: "ort", wert: $("d-ort").value.trim() });
      detail();
    };
    $("d-ort").onkeydown = (e) => { if (e.key === "Enter") $("d-ort-ok").click(); };
  }
  $("d-wiegen").onclick = () => { S.auswahlUid = s.uid; zeige("wiegen"); };
  $("d-leer").onclick = () => {
    if (!leerWiegbar()) return meldung("Leere Spule auflegen und warten, bis die Waage ruhig ist", true);
    post("/api/feld", { sorte: s.uid, feld: "leer_g", wert: String(Math.round(S.z.brutto_g)) });
  };
  if ($("d-leer-weg")) $("d-leer-weg").onclick = () => post("/api/feld", { sorte: s.uid, feld: "leer_g", wert: "" });
  $("d-etikett").onclick = () => {
    const a = S.aktiv;
    etikettOeffnen(s, a.sorte && a.sorte.uid === s.uid && a.da && S.z && S.z.stabil ? a.netto : 0);
  };
  ziel.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => post("/api/spulen", { sorte: s.uid, delta: Number(b.dataset.d) })));
}

// ------------------------------------------------------------ Einstellungen
const AKZENTE = ["#4caf50", "#26c6da", "#2196f3", "#3f51b5", "#9c27b0", "#e91e63", "#f44336", "#ff9800", "#fbc02d", "#8bc34a"];
const AKZENT_NAMEN = ["Grün", "Türkis", "Blau", "Indigo", "Lila", "Pink", "Rot", "Orange", "Gelb", "Hellgrün"];
const ICONS = {
  design: '<path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.6 0-1-.8-1.4-.8-2.4 0-.9.7-1.5 1.6-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  wlan: '<path d="M2 8.8a15 15 0 0 1 20 0"/><path d="M5.5 12.5a10 10 0 0 1 13 0"/><path d="M9 16.2a5 5 0 0 1 6 0"/><circle cx="12" cy="19.5" r=".8"/>',
  ha: '<path d="M3 11 12 4l9 7v9H3z"/><path d="M9 20v-6h6v6"/>',
  bambu: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 8.5h16"/><path d="M10.2 8.5v2.2h3.6V8.5"/><path d="M7.5 16.5h9"/>',
  waage: '<path d="M4 20h16"/><path d="M6 20l2-9h8l2 9"/><path d="M12 11V5"/><path d="M8 5h8"/>',
  etikett: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  bruecke: '<path d="M2 18h20"/><path d="M4 18v-6a8 8 0 0 1 16 0v6"/><path d="M8 18v-5M12 18v-6M16 18v-5"/>',
  system: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h6v6H9z"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3"/>',
};
// Ist der SchichtLohn-Server eingetragen (Port 8093), heißt die Gegenstelle überall „SchichtLohn“, sonst „Home Assistant“
const istSL = () => /:8093(\/|$)/.test(((S.e || {}).ha || {}).url || "");
const serverName = () => (istSL() ? "SchichtLohn" : "Home Assistant");
const MENUE = [
  ["design", "Design"], ["wlan", "WLAN"], ["ha", "Home Assistant"], ["bambu", "Bambu Lab"], ["waage", "Waage"], ["etikett", "Etiketten"], ["bruecke", "Drucker"], ["system", "System"],
];
// Die Druckbrücke steht nur im Menü, wenn unter Etiketten eine eingetragen ist
const menueListe = () => MENUE.filter(([n]) => n !== "bruecke" || (S.et && S.et.bruecke)).map(([n, t]) => [n, n === "ha" ? serverName() : t]);
S.e = null;          // Einstellungen vom Dienst
S.eSeite = "design";
S.ams = { drucker: [], abbuchungen: [] };
S.amsDrucker = "";
S.netze = null;
S.wlanWahl = "";
S.resetFrage = false;

const icon = (n) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const schalter = (an, key) => `<button class="schalter${an ? " an" : ""}" data-schalter="${key}" role="switch" aria-checked="${!!an}" aria-label="${key}"></button>`;
const seg = (key, wert, optionen) => `<div class="seg">${optionen.map(([v, t]) =>
  `<button class="${String(v) === String(wert) ? "an" : ""}" data-seg="${key}" data-v="${v}">${t}</button>`).join("")}</div>`;
const pill = (ok, t) => `<span class="status-pill ${ok === null ? "grau" : ok ? "ok" : "aus"}">${esc(t)}</span>`;

async function einstLaden() {
  try {
    S.e = await (await fetch("/api/einstellungen")).json();
    designAnwenden();
    if (KIOSK) skalieren();
    if (S.seite === "einst") einst();
  } catch (e) { /* Dienst noch nicht bereit */ }
}
async function einstSetzen(teil) {
  Object.assign(S.e, teil);
  designAnwenden();
  try {
    const r = await fetch("/api/einstellungen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(teil) });
    S.e = await r.json();
  } catch (e) { meldung("Speichern fehlgeschlagen", true); }
  designAnwenden();
  einst();
}

function mischen(hex, ziel, anteil) {
  const a = hex.match(/\w\w/g).map((x) => parseInt(x, 16)), b = ziel.match(/\w\w/g).map((x) => parseInt(x, 16));
  return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * anteil).toString(16).padStart(2, "0")).join("");
}
function designAnwenden() {
  if (!S.e) return;
  const app = $("app"), f = S.e.akzent || "#4caf50";
  app.style.setProperty("--gruen", f);
  app.style.setProperty("--gruen-t", mischen(f, "#ffffff", 0.5));
  app.style.setProperty("--nav-akt", mischen(f, "#0d0f12", 0.84));
  app.style.setProperty("--chip-g", mischen(f, "#15181c", 0.82));
  app.style.filter = S.e.helligkeit < 100 ? `brightness(${0.35 + 0.65 * S.e.helligkeit / 100})` : "";
  $("liste").classList.toggle("kompakt-liste", !!S.e.kompakt);
  logoSetzen(f);
}
// Logo und Favicon: eine Filamentrolle in der Akzentfarbe
function logoSetzen(farbe) {
  const l = document.querySelector(".kopf .logo");
  if (l && l.dataset.f !== farbe) { l.dataset.f = farbe; l.innerHTML = rolle(farbe, [], "rlogo"); }
  let fav = document.querySelector('link[rel="icon"]');
  if (!fav) { fav = document.createElement("link"); fav.rel = "icon"; fav.type = "image/svg+xml"; document.head.appendChild(fav); }
  fav.href = "data:image/svg+xml," + encodeURIComponent(favicon(farbe));
}
function favicon(c) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><g transform="rotate(-16 22 22)">
<ellipse cx="27" cy="22" rx="9.4" ry="17.4" fill="#2b2f35" stroke="#7d8591" stroke-width="1.4"/>
<path d="M18 6.4H27A8.3 15.6 0 0 1 27 37.6H18Z" fill="${c}"/>
<path d="M18 6.4H27A8.3 15.6 0 0 1 27 37.6H18" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="1"/>
<ellipse cx="18" cy="22" rx="9.4" ry="17.4" fill="#33373e" stroke="#a3abb6" stroke-width="1.4"/>
<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="${c}"/>
<ellipse cx="18" cy="22" rx="5.2" ry="9.6" fill="#4b5058" stroke="#000" stroke-opacity=".45"/>
<ellipse cx="18" cy="22" rx="2.6" ry="4.8" fill="#1d2024" stroke="#a3abb6" stroke-width=".9"/></g></svg>`;
}

function menueText(n) {
  const e = S.e || {}, z = S.z || {};
  if (n === "design") return `${AKZENT_NAMEN[AKZENTE.indexOf(e.akzent)] || "Eigene Farbe"} · ${e.helligkeit ?? 100} %`;
  if (n === "wlan") return e.wlan?.ssid ? `${e.wlan.ssid}` : "nicht verbunden";
  if (n === "ha") return z.ha_ok ? (istSL() ? "verbunden · Lager" : `verbunden · ${e.ha?.todo || ""}`) : "keine Verbindung";
  if (n === "bambu") { const n2 = (S.ams.drucker || []).filter((d) => (e.drucker || []).includes(d.id)).length; return `${n2} Drucker über ${serverName()}`; }
  if (n === "etikett") {
    if (!S.et) return "wird geladen …";
    const f = (Etikett.FORMATE[S.et.format] || {}).name || "";
    return `${S.et.bruecke ? "über Home Assistant" : S.et.adresse ? S.et.name || S.et.adresse : "kein Drucker"} · ${f}`;
  }
  if (n === "bruecke") {
    const b = S.br;
    if (!b) return "wird geladen …";
    if (b.fehler) return "nicht erreichbar";
    return (b.alle || []).map(({ d, st }) => `${d.name} ${st && st.verbunden ? "bereit" : "aus"}`).join(" · ");
  }
  if (n === "waage") return `Leerspule ${e.leerspule_g ?? 250} g · NFC Stufe ${e.nfc_stufe ?? 3}`;
  return `Version ${z.version || ""}`;
}
function einstMenue() {
  $("e-menue").innerHTML = menueListe().map(([n, t]) => `<button class="m-zeile${S.eSeite === n ? " an" : ""}" data-m="${n}">
    <span class="m-icon">${icon(n)}</span><span class="m-text"><b>${t}</b><small>${esc(menueText(n))}</small></span>
    <span class="pfeil" aria-hidden="true">›</span></button>`).join("");
}
$("e-menue").onclick = (e) => {
  const b = e.target.closest(".m-zeile");
  if (!b) return;
  S.eSeite = b.dataset.m;
  S.resetFrage = false;
  tastatur(false);
  if (S.eSeite === "wlan" && !S.netze) wlanSuchen();
  if (S.eSeite === "bambu") amsLaden();
  if (S.eSeite === "etikett") etLaden();
  if (S.eSeite === "bruecke") brLaden();
  einst();
};

// ------------------------------------------------------------ System-Info (Temperatur, Leistung, Speicher)
S.sys = null;
let sysTimer = null;
async function sysLaden() {
  if (S.seite !== "einst" || S.eSeite !== "system") { clearInterval(sysTimer); sysTimer = null; return; }
  try {
    const r = await fetch("/api/system/info", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    S.sys = await r.json();
  } catch (e) { S.sys = S.sys || { fehlt: true }; }
  const z = $("sys-info");
  if (z) z.outerHTML = sysInfoHtml();
}
function sysBeobachten() {
  if (S.seite === "einst" && S.eSeite === "system" && !sysTimer) { sysLaden(); sysTimer = setInterval(sysLaden, 3000); }
}
const groesse = (b) => (b >= 1073741824 ? `${komma(b / 1073741824, 1)} GB` : b >= 1048576 ? `${komma(b / 1048576, b >= 10485760 ? 0 : 2)} MB` : `${Math.round(b / 1024)} KB`);
function dauer(s) {
  const t = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return t ? `${t} T ${h} Std` : h ? `${h} Std ${m} Min` : `${m} Min`;
}
function sysBalken(p, warn = 75, alarm = 90) {
  const f = p >= alarm ? "var(--rot)" : p >= warn ? "var(--orange)" : "var(--gruen)";
  return `<div class="sys-bar"><i style="width:${Math.max(2, Math.min(100, p))}%;background:${f}"></i></div>`;
}
function sysInfoHtml() {
  const d = S.sys;
  if (!d) return '<div id="sys-info" class="sub14">Systemwerte werden geladen …</div>';
  if (d.fehlt) return '<div id="sys-info" class="sub14">Systemwerte gibt es ab Firmware 2.11.</div>';
  const k = [];
  if (d.temperatur_c != null) {
    const t = d.temperatur_c, txt = t >= 80 ? "sehr heiß" : t >= 65 ? "warm" : "normal";
    k.push(`<div class="sys-k"><span class="ueber">Temp.</span><b>${komma(t, 0)} °C</b><small>${txt}</small>${sysBalken(t, 65, 80)}</div>`);
  }
  if (d.cpu_mhz) {
    const unter = d.last != null ? `Last ${d.last} %` : d.schleife_pro_s != null ? `${d.schleife_pro_s}/s` : `${d.kerne || 1} Kerne`;
    k.push(`<div class="sys-k"><span class="ueber">Leistung</span><b>${d.cpu_mhz} MHz</b><small>${unter}</small>${d.last != null ? sysBalken(d.last) : ""}</div>`);
  }
  if (d.wlan_rssi != null) {
    const r = d.wlan_rssi, q = r >= -55 ? "sehr gut" : r >= -67 ? "gut" : r >= -75 ? "mäßig" : "schwach";
    k.push(`<div class="sys-k"><span class="ueber">WLAN</span><b>${r} dBm</b><small>${q}</small>${sysBalken(Math.max(0, Math.min(100, (r + 90) * 2.5)), 101, 101)}</div>`);
  }
  // Speicher als kompakte Liste: Name links, frei rechts, darunter Balken und eine kleine Zeile
  const kurz = (n) => (/PSRAM/i.test(n) ? "PSRAM" : String(n).replace(/\s*\([^)]*\)\s*$/, ""));
  const sp = (d.speicher || []).map((x) => {
    const p = x.gesamt ? Math.round(x.belegt * 100 / x.gesamt) : 0;
    return `<div class="sys-z"><div class="sys-zk"><span>${esc(kurz(x.name))}</span><b>${groesse(x.gesamt - x.belegt)} frei</b></div>${/^Oberfläche/.test(x.name) ? sysBalken(p, 101, 101) : sysBalken(p)}
      <small>von ${groesse(x.gesamt)} · ${p} %${x.text ? ` · ${esc(x.text)}` : ""}</small></div>`;
  }).join("");
  const zeilen = [d.laufzeit_s != null ? ["Läuft seit", dauer(d.laufzeit_s)] : null, d.neustart_grund ? ["Letzter Neustart", d.neustart_grund] : null,
    d.board ? ["Board", d.board] : null].filter(Boolean)
    .map(([n, w]) => `<div class="sys-z"><div class="sys-zk"><span>${n}</span><b>${esc(w)}</b></div></div>`).join("");
  return `<div id="sys-info" class="spalte gap6">
    <span class="ueber">${esc(d.geraet || "Gerät")}</span><div class="sys-kacheln">${k.join("")}</div>
    ${sp ? `<span class="ueber">Speicher</span><div class="sys-liste">${sp}</div>` : ""}
    ${zeilen ? `<div class="sys-liste">${zeilen}</div>` : ""}</div>`;
}

function einst() {
  einstMenue();
  const e = S.e;
  const z = S.z || {};
  const ziel = $("e-inhalt");
  if (S.eSeite === "etikett") { ziel.innerHTML = etEinstHtml(); return; }
  if (S.eSeite === "bruecke") { ziel.innerHTML = brEinstHtml(); return; }
  if (!e) { ziel.innerHTML = '<span class="sub14">Einstellungen werden geladen …</span>'; return; }
  let h = "";
  if (S.eSeite === "design") {
    h = `<span class="e-titel">Design</span>
      <div class="e-block"><span class="ueber">Akzentfarbe</span>
        <div class="farben">${AKZENTE.map((f) => `<button class="farbe${f === e.akzent ? " an" : ""}" data-akzent="${f}" style="background:${f}" aria-label="Farbe ${f}"></button>`).join("")}</div></div>
      <div class="e-block"><span class="ueber">Helligkeit</span>
        <div class="e-zeile"><input type="range" class="regler" id="e-hell" min="10" max="100" step="5" value="${e.helligkeit}" aria-label="Helligkeit"><span class="e-wert" id="e-hell-w">${e.helligkeit} %</span></div></div>
      <div class="e-block"><span class="ueber">Füllstand</span><div class="seg">${RINGE.map(([k, t]) =>
        `<button class="${k === (e.ring || "wasser") ? "an" : ""}" data-ring="${k}">${t}</button>`).join("")}</div></div>
      <div class="e-block"><span class="ueber">Display ausschalten</span>${seg("display_aus_min", e.display_aus_min, [[0, "Nie"], [5, "5 min"], [15, "15 min"], [30, "30 min"]])}</div>
      <div class="e-block"><span class="ueber gross-ss">TEXTGRÖẞE</span><div class="seg">${TEXTGROESSEN.map(([k, t]) =>
        `<button class="${k === textGroesse() ? "an" : ""}" data-text="${k}">${t}</button>`).join("")}</div>
        <span class="hinweis">Kleiner zeigt mehr auf einmal – praktisch im Browser am Mac. Gilt nur für dieses Gerät.</span></div>
      <div class="e-block"><span class="ueber">Lagerliste</span>${seg("kompakt", e.kompakt, [[false, "Normal"], [true, "Kompakt"]])}</div>
      <div class="e-block"><span class="ueber">Filter im Lager</span><div class="seg">${[["liste", "Auswahlliste"], ["knoepfe", "Knöpfe (wie bisher)"]].map(([k, t]) =>
        `<button class="${S.lager.stil === k ? "an" : ""}" data-lagerstil="${k}">${t}</button>`).join("")}</div>
        <span class="hinweis">Auswahlliste zeigt alle Materialien aus deinem Lager. Gilt nur für dieses Gerät.</span></div>
      <div class="e-block"><span class="ueber">Herstellerlogos im Lager</span><div class="seg">${[[true, "Logo"], [false, "Nur Name"]].map(([k, t]) =>
        `<button class="${logosAn() === k ? "an" : ""}" data-logos="${k}">${t}</button>`).join("")}</div>
        <span class="hinweis">Logos kommen aus SchichtLohn bzw. Home Assistant (Ordner config/www/hersteller). Fehlt eins, steht der Name da.</span></div>`;
  } else if (S.eSeite === "wlan") {
    const w = e.wlan || {};
    h = `<div class="e-zeile"><span class="e-titel wachsen">WLAN</span>${pill(!!w.ssid, w.ssid ? "verbunden" : "getrennt")}</div>
      ${w.ssid ? `<div class="info-liste" style="flex:0 0 auto"><div class="info-zeile"><span>Netzwerk</span><span>${esc(w.ssid)}</span></div>
        <div class="info-zeile"><span>IP-Adresse</span><span>${esc(w.ip || "–")}</span></div>
        <div class="info-zeile"><span>Signal</span><span>${w.signal ?? "–"} %</span></div></div>` : ""}
      <div class="e-zeile"><span class="ueber wachsen">Netzwerke in der Nähe</span><button class="knopf rahmen" style="height:38px;padding:0 12px;font-size:13px" id="e-scan">Neu suchen</button></div>
      <div>${S.netze === null ? '<span class="sub14">Suche …</span>' : S.netze.map((n) => `<div class="netz" data-ssid="${esc(n.ssid)}">
        <span class="balken-wlan" aria-label="Signal ${n.signal} %">${[25, 50, 75, 90].map((g, i) => `<i class="${n.signal >= g ? "an" : ""}" style="height:${4 + i * 3}px"></i>`).join("")}</span>
        <span class="wachsen">${esc(n.ssid)}</span>${n.ssid === w.ssid ? pill(true, "aktiv") : n.gesichert ? '<span class="sub14">🔒</span>' : ""}</div>
        ${S.wlanWahl === n.ssid ? `<div class="e-zeile" style="padding:8px 0">
          ${n.gesichert ? `<div class="feld wachsen"><input id="e-wlan-pw" type="password" data-tastatur="frei" inputmode="none" autocomplete="off" placeholder="Passwort" aria-label="WLAN-Passwort"></div>` : '<span class="sub14 wachsen">Offenes Netzwerk</span>'}
          <button class="knopf primaer" style="height:42px;padding:0 16px;font-size:14px" id="e-wlan-ok">Verbinden</button></div>` : ""}`).join("")}</div>`;
  } else if (S.eSeite === "ha") {
    const ha = e.ha || {};
    const sl = istSL();
    h = `<div class="e-zeile"><span class="e-titel wachsen">${serverName()}</span>${pill(z.ha_ok, z.ha_ok ? "verbunden" : "keine Verbindung")}</div>
      <div class="feld"><label for="e-ha-url">Adresse</label><input id="e-ha-url" data-tastatur="frei" inputmode="none" autocomplete="off" value="${esc(ha.url || "")}" placeholder="http://192.168.1.66:8093"></div>
      <div class="feld${sl ? " versteckt" : ""}"><label for="e-ha-todo">Filamentliste</label><input id="e-ha-todo" data-tastatur="frei" inputmode="none" autocomplete="off" value="${esc(ha.todo || "todo.filament")}"></div>
      <div class="feld"><label for="e-ha-token">${sl ? "Schlüssel" : "Zugriffstoken"}</label><input id="e-ha-token" data-tastatur="frei" inputmode="none" autocomplete="off" placeholder="${ha.token_gesetzt ? `gespeichert · endet auf …${esc(ha.token_ende || "")}` : sl ? "beliebig, außer im Server ist einer gesetzt" : "noch kein Token"}"></div>
      <div class="e-zeile">
        <button class="knopf rahmen h50 wachsen" id="e-ha-test">Verbindung testen</button>
        <button class="knopf primaer h50 wachsen" id="e-ha-ok" style="font-size:15px">Speichern</button></div>
      ${sl ? `<span class="hinweis">Lager, Drucker und AMS kommen vom SchichtLohn-Server. Die Werte der Waage reicht er an Home Assistant weiter.</span>`
        : `<button class="knopf rahmen h50" id="e-qr">Token am Handy eingeben</button>
      <span class="hinweis">Ein Token ist über 180 Zeichen lang. Am bequemsten fügst du es am Handy ein: Code scannen, Token einfügen, fertig. Mit dem SchichtLohn-Server: Adresse http://&lt;Server&gt;:8093, Token beliebig.</span>`}`;
  } else if (S.eSeite === "bambu") {
    const dr = S.ams.drucker || [];
    if (!S.amsDrucker && dr.length) S.amsDrucker = (dr.find((d) => (e.drucker || []).includes(d.id)) || dr[0]).id;
    const d = dr.find((x) => x.id === S.amsDrucker);
    h = `<span class="e-titel">Bambu Lab</span>
      <span class="hinweis">Die Drucker kommen von SchichtLohn (bzw. aus Home Assistant, wenn dort eingetragen). Hier wählst du, welche die Waage kennen soll.</span>
      <div class="e-block"><span class="ueber">Drucker</span>
        ${dr.length ? dr.map((x) => `<div class="e-zeile"><span class="e-name">${esc(x.name)}</span>${pill(x.online, x.online ? "online" : "aus")}${schalter((e.drucker || []).includes(x.id), "drucker:" + x.id)}</div>`).join("")
          : '<span class="sub14">Keine Drucker gefunden</span>'}</div>
      <div class="e-block"><div class="e-zeile"><span class="e-name"><b>Spule im AMS erkennen</b><br><span class="sub14">Zeigt beim Wiegen, in welchem Slot eine Bambu-Spule zuletzt steckte, und schlägt bei neuen Tags die Sorte vor.</span></span>${schalter(e.ams_suche, "ams_suche")}</div></div>
      ${d ? `<div class="e-block"><span class="ueber">AMS-Belegung</span>
        <div class="tabs">${dr.filter((x) => (e.drucker || []).includes(x.id)).map((x) => `<button class="${x.id === S.amsDrucker ? "an" : ""}" data-drucker="${x.id}">${esc(x.name)}</button>`).join("")}</div>
        ${(d.ams || []).map((a) => `<div class="e-zeile"><span class="sub14 wachsen">${esc(a.name)}</span>${a.feuchte != null ? `<span class="sub14">${a.feuchte} % Feuchte</span>` : ""}</div>
          <div class="ams">${a.slots.map((sl) => `<div class="slot${sl.leer ? " leer" : ""}">${sl.leer ? '<div class="spule-klein"></div>' : rolle(sl.hex, [], "r30")}
            <b>${esc(a.kurz)}${sl.slot}${sl.aktiv ? " · aktiv" : ""}</b><small>${sl.leer ? "leer" : esc(sl.name)}</small>${sl.leer ? "" : `<small>${sl.rest >= 0 ? sl.rest + " % laut AMS" : ""}</small>`}</div>`).join("")}</div>`).join("") || '<span class="sub14">Kein AMS</span>'}</div>` : ""}
      <div class="e-block"><span class="ueber">Abbuchen nach dem Druck</span>
        <div class="e-zeile"><span class="e-name">Verbrauch wird nach jedem Druck automatisch abgezogen</span>${pill(e.abbuchung_aktiv, e.abbuchung_aktiv ? "aktiv" : "aus")}</div>
        <span class="hinweis">Das erledigt der SchichtLohn-Server. Die Waage zeigt die letzten Abbuchungen und korrigiert Reste, wenn du eine Spule nachwiegst.</span>
        ${(S.ams.abbuchungen || []).slice(0, 4).map((x) => `<div class="e-zeile"><span class="sub14" style="width:86px">${esc(x.zeit)}</span><span class="e-name">${esc(x.text)}</span></div>`).join("")}</div>`;
  } else if (S.eSeite === "waage") {
    h = `<span class="e-titel">Waage</span>
      <div class="e-block"><span class="ueber">Tara und Kalibrieren</span>
        <span class="hinweis">Teller leer machen und Tara drücken. Dann das Kalibriergewicht auflegen und Kalibrieren drücken.</span>
        <div class="e-zeile">
          <button class="knopf rahmen quadrat" style="font-size:15px" data-kal="-100" aria-label="100 g weniger">−100</button>
          <button class="knopf rahmen quadrat" style="font-size:15px" data-kal="-5" aria-label="5 g weniger">−5</button>
          <div class="feld wachsen" style="margin:0;min-width:0"><input id="kal-wert" data-tastatur="frei" inputmode="numeric" autocomplete="off"
            style="text-align:center;width:100%;min-width:0" value="${S.kalG}" aria-label="Kalibriergewicht in Gramm"></div>
          <span class="sub14">g</span>
          <button class="knopf rahmen quadrat" style="font-size:15px" data-kal="5" aria-label="5 g mehr">+5</button>
          <button class="knopf rahmen quadrat" style="font-size:15px" data-kal="100" aria-label="100 g mehr">+100</button></div>
        <span class="hinweis">In 5-g-Schritten oder genau eintippen, ab 20 g. Je schwerer das Gewicht, desto genauer die Waage.</span>
        <div class="e-zeile"><button class="knopf rahmen h54 wachsen" id="e-tara">Tara</button>
          <button class="knopf primaer h54 wachsen" id="e-kal">Kalibrieren</button></div></div>
      <div class="e-block"><span class="ueber">Leere Spule</span>
        <span class="hinweis">Gilt, wenn die Sorte im Lager kein eigenes Spulengewicht hat.</span>
        ${[["leerspule_g", "Allgemein"], ...(e.leer_bambu_g !== undefined ? [["leer_bambu_g", "Bambu Lab"], ["leer_bambu_ht_g", "Bambu Lab Hochtemperatur<br><span class=\"sub14\">PA, PAHT, PPA, PPS, PC, PET-CF – graue Spule</span>"]] : [])]
          .map(([k, t]) => `<div class="e-zeile"><span class="e-name">${t}</span>
          <button class="knopf rahmen quadrat" data-leer="-5" data-leerk="${k}" aria-label="5 g weniger">−</button><span class="e-wert" style="width:64px;text-align:center">${gramm(e[k])}</span>
          <button class="knopf rahmen quadrat" data-leer="5" data-leerk="${k}" aria-label="5 g mehr">+</button></div>`).join("")}</div>
      ${e.nullpunkt_auto !== undefined ? `<div class="e-block"><div class="e-zeile"><span class="e-name"><b>Nullpunkt automatisch nachführen</b><br><span class="sub14">Liegt nichts auf (unter 10 g, kein Tag), zieht die Waage die Anzeige langsam auf 0 – gegen Wegdriften über Stunden.</span></span>${schalter(e.nullpunkt_auto, "nullpunkt_auto")}</div></div>` : ""}
      <div class="e-block"><span class="ueber">Empfindlichkeit der NFC-Leser</span>${seg("nfc_stufe", e.nfc_stufe, [[1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"]])}
        <span class="hinweis">Höher liest Tags aus größerem Abstand. Liest ein Leser den Tag des anderen, eine Stufe herunter.</span></div>`;
  } else {
    h = `<span class="e-titel">System</span>
      ${sysInfoHtml()}
      <div class="info-liste" style="flex:0 0 auto">
        <div class="info-zeile"><span>Version</span><span>${esc(z.version || "")}</span></div>
        <div class="info-zeile"><span>Sensor</span><span>${z.sensor_ok ? "verbunden" : "antwortet nicht"}</span></div>
        <div class="info-zeile"><span>Sorten im Lager</span><span>${S.sorten.length}</span></div>
        <div class="info-zeile"><span>IP-Adresse</span><span>${esc(z.ip || "–")}</span></div></div>
      ${e.name !== undefined ? `<div class="e-block"><span class="ueber">Name im Netzwerk</span>
        <div class="e-zeile"><div class="feld wachsen" style="margin:0;min-width:0"><input id="e-name" data-tastatur="frei" autocomplete="off" autocapitalize="off"
          style="width:100%;min-width:0" value="${esc(e.name)}" aria-label="Name der Waage"></div>
          <button class="knopf primaer h50" id="e-name-ok" style="padding:0 18px;font-size:15px">Speichern</button></div>
        <span class="hinweis">Für eine zweite Waage einen eigenen Namen, z. B. „waage2“: erreichbar unter ${esc(e.name)}.local, eigenes Setup-WLAN und eigene Sensoren in Home Assistant. Speichern startet die Waage neu.</span></div>` : ""}
      ${e.update ? `<button class="knopf primaer h50" data-system="online">Nach Update suchen</button>
        <span class="hinweis">Holt die neueste Version über den SchichtLohn-Server von GitHub – ohne Datei und ohne USB.</span>
        <button class="knopf rahmen h50" data-system="einspielen">Update aus Datei …</button>
        <input type="file" id="e-update" hidden>
        <span class="hinweis">Datei FilamentLager-Webflasher.html wählen – die Waage nimmt sich Firmware und Oberfläche daraus und startet neu. Kalibrierung, WLAN und Einstellungen bleiben.</span>
        ${S.update ? `<div class="balken"><div style="width:${S.update.p}%;background:var(--gruen)"></div></div><span class="sub14">${esc(S.update.text)}</span>` : ""}` : ""}
      <div class="e-zeile"><button class="knopf rahmen h50 wachsen" data-system="neu_laden">Lager neu laden</button>
        ${e.update ? "" : '<button class="knopf rahmen h50 wachsen" data-system="update">Nach Update suchen</button>'}</div>
      <button class="knopf rahmen h50" data-system="neustart">Neu starten</button>
      <button class="knopf rahmen rot h50" data-system="werk">${S.resetFrage ? "Wirklich alles zurücksetzen? Nochmal tippen" : "Werkseinstellungen"}</button>`;
  }
  ziel.innerHTML = h;
  sysBeobachten();
}

$("e-inhalt").addEventListener("input", (e) => {
  if (e.target.id === "e-hell") {
    $("e-hell-w").textContent = `${e.target.value} %`;
    S.e.helligkeit = Number(e.target.value);
    designAnwenden();
  }
});
$("e-inhalt").addEventListener("change", (e) => {
  if (e.target.dataset.hersteller !== undefined) return bildHochladen(e.target);
  if (e.target.id === "e-update" && e.target.files[0]) return updateEinspielen(e.target.files[0]);
  if (e.target.id === "e-hell") einstSetzen({ helligkeit: Number(e.target.value) });
});
$("e-inhalt").onclick = async (e) => {
  const b = e.target.closest("button, .netz");
  if (!b) return;
  const d = b.dataset;
  if (d.et) return etEinstKlick(d);
  if (d.br) return brAktion(d.br, b);
  if (d.akzent) return einstSetzen({ akzent: d.akzent });
  if (d.ring) { ringAlt = ""; return einstSetzen({ ring: d.ring }); }
  if (d.logos) { S.lager.logos = d.logos === "true"; lagerOptSpeichern(); return einst(); }
  if (d.lagerstil) { S.lager.stil = d.lagerstil; lagerOptSpeichern(); return einst(); }
  if (d.text) {
    if (KIOSK) { await einstSetzen({ textgroesse_kiosk: d.text }); skalieren(); return einst(); }
    try { localStorage.setItem("fl_textgroesse", d.text); } catch (e) { /* ohne Speicher nur bis zum Neuladen */ }
    skalieren(); return einst();
  }
  if (d.seg) { let v = d.v; v = v === "true" ? true : v === "false" ? false : isNaN(Number(v)) ? v : Number(v); return einstSetzen({ [d.seg]: v }); }
  if (d.schalter) {
    if (d.schalter.startsWith("drucker:")) {
      const id = d.schalter.slice(8), liste = new Set(S.e.drucker || []);
      liste.has(id) ? liste.delete(id) : liste.add(id);
      return einstSetzen({ drucker: [...liste] });
    }
    return einstSetzen({ [d.schalter]: !S.e[d.schalter] });
  }
  if (d.drucker) { S.amsDrucker = d.drucker; return einst(); }
  if (d.kal) { kalWert(); S.kalG = Math.max(20, Math.min(5000, S.kalG + Number(d.kal))); $("kal-wert").value = S.kalG; return; }
  if (d.leer) { const k = d.leerk || "leerspule_g"; return einstSetzen({ [k]: Math.max(0, Math.min(1000, (S.e[k] || 0) + Number(d.leer))) }); }
  if (d.ssid !== undefined && b.classList.contains("netz")) { S.wlanWahl = S.wlanWahl === d.ssid ? "" : d.ssid; einst(); $("e-wlan-pw")?.focus(); return; }
  if (d.system) {
    if (d.system === "werk" && !S.resetFrage) { S.resetFrage = true; return einst(); }
    S.resetFrage = false;
    if (d.system === "neu_laden") return post("/api/neu_laden");
    if (d.system === "einspielen") return $("e-update").click();
    if (d.system === "online") return updateOnline();
    post("/api/system", { aktion: d.system });
    return einst();
  }
  switch (b.id) {
    case "e-tara": return post("/api/tara");
    case "e-name-ok": return post("/api/system", { aktion: "name", name: $("e-name").value.trim() });
    case "e-kal": kalWert(); $("kal-wert").value = S.kalG; return post("/api/kalibrieren", { g: S.kalG });
    case "e-scan": return wlanSuchen();
    case "e-wlan-ok": {
      tastatur(false);
      const pw = $("e-wlan-pw") ? $("e-wlan-pw").value : "";
      meldung(`Verbinde mit ${S.wlanWahl} …`);
      const r = await (await fetch("/api/wlan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ssid: S.wlanWahl, passwort: pw }) })).json();
      meldung(r.text, !r.ok);
      if (r.ok) { S.wlanWahl = ""; await einstLaden(); }
      return;
    }
    case "e-ha-test":
    case "e-ha-ok": {
      tastatur(false);
      const daten = { url: $("e-ha-url").value.trim(), todo: $("e-ha-todo").value.trim() };
      if ($("e-ha-token").value.trim()) daten.token = $("e-ha-token").value.trim();
      const r = await (await fetch(b.id === "e-ha-test" ? "/api/ha/test" : "/api/ha", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(daten) })).json();
      meldung(r.text, !r.ok);
      if (r.ok && b.id === "e-ha-ok") await einstLaden();
      return;
    }
    case "e-qr": return qrZeigen();
  }
};

async function wlanSuchen() {
  S.netze = null;
  if (S.seite === "einst" && S.eSeite === "wlan") einst();
  try {
    // Die Sensorplatine sucht im Hintergrund und meldet {laeuft: true}, bis die Liste fertig ist
    for (let i = 0; i < 20; i++) {
      const r = await (await fetch("/api/wlan/netze")).json();
      if (Array.isArray(r)) { S.netze = r; break; }
      await new Promise((ok) => setTimeout(ok, 700));
    }
    if (!S.netze) S.netze = [];
  } catch (e) { S.netze = []; }
  if (S.seite === "einst" && S.eSeite === "wlan") einst();
}

function qrZeigen() {
  const url = (S.e && S.e.einrichten_url) || `http://${(S.z && S.z.ip) || "waage.local"}:8080/einrichten`;
  $("qr-url").textContent = url;
  $("qr-code").innerHTML = "";
  if (window.QRCode) new QRCode($("qr-code"), { text: url, width: 168, height: 168, correctLevel: QRCode.CorrectLevel.M });
  $("qr").classList.remove("versteckt");
}
$("qr-zu").onclick = () => $("qr").classList.add("versteckt");

// ------------------------------------------------------------ AMS (über Home Assistant)
async function amsLaden() {
  try {
    S.ams = await (await fetch("/api/ams")).json();
    S.karteSchluessel = "";
    if (S.seite === "einst" && S.eSeite === "bambu") einst();
  } catch (e) { /* ohne AMS weiter */ }
}
function amsSlotFuerTag(tag) {
  if (!tag || !S.e || !S.e.ams_suche) return null;
  const t = tag.toUpperCase();
  for (const d of S.ams.drucker || []) {
    if (!(S.e.drucker || []).includes(d.id)) continue;
    for (const a of d.ams || []) for (const sl of a.slots) {
      if (sl.tag && sl.tag.toUpperCase().startsWith(t.slice(0, 8))) return { drucker: d, ams: a, slot: sl };
    }
  }
  return null;
}
function farbAbstand(a, b) {
  const x = a.match(/\w\w/g).map((v) => parseInt(v, 16)), y = b.match(/\w\w/g).map((v) => parseInt(v, 16));
  return x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0);
}
// Farbe vom Bambu-Tag („RRGGBBAA“) als #RRGGBB
// Kalibriergewicht aus dem Eingabefeld übernehmen (eingetippt oder per Knopf), 20–5000 g
function kalWert() {
  const f = $("kal-wert");
  const g = f ? parseInt(String(f.value).replace(/[^0-9]/g, ""), 10) : NaN;
  if (g > 0) S.kalG = Math.max(20, Math.min(5000, g));
}
// „Leere Spule wiegen“: nur bei ruhiger Waage und einem Gewicht, das nach leerer Spule aussieht (20–600 g)
function leerWiegbar() { const z = S.z; return !!(z && z.stabil && z.kalibriert && z.brutto_g >= 20 && z.brutto_g <= 600); }
// Gewicht der leeren Spule: eigener Wert der Sorte, sonst bei Bambu-Lab-Spulen der Bambu-Wert
// (Hochtemperatur-Materialien kommen auf der leichteren grauen Spule), sonst der allgemeine Standard.
// Werte gewogen von Nutzern im Bambu-Forum: Mehrwegspule ca. 250 g, graue HT-Spule ca. 216 g.
const BAMBU_HT = /^(PA\d*|PAHT|PPA|PPS|PC)(-|\s|$)|^PET-CF/i;
function leerFuer(sorte, bambu, z) {
  if (sorte && sorte.leer_g > 0) return sorte.leer_g;
  const istBambu = !!bambu || !!(sorte && (sorte.bambu_id || /bambu/i.test(sorte.hersteller || "")));
  if (istBambu && z.leer_bambu_g > 0) {
    const mat = String((bambu && (bambu.detail || bambu.typ)) || (sorte && sorte.material) || "").trim();
    return BAMBU_HT.test(mat) && z.leer_bambu_ht_g > 0 ? z.leer_bambu_ht_g : z.leer_bambu_g;
  }
  return z.leer_standard_g;
}
// ------------------------------------------------------------ Leere Spule wählen
// Welche leere Spule unter dem Filament steckt, wählt man beim Wiegen aus einer Liste (z. B. Refill mal auf der
// Marswork-, mal auf der Bambu-Spule). Die Liste pflegt SchichtLohn; ohne SchichtLohn gilt diese Standardliste.
const LEERSPULEN_STD = [{ name: "Bambu Lab Mehrwegspule", g: 250 }, { name: "Bambu Lab HT-Spule (grau)", g: 216 },
  { name: "Marswork Mehrwegspule", g: 200 }, { name: "Polymaker Pappspule", g: 140 }];
function leerspulen() { return S.leerspulen && S.leerspulen.length ? S.leerspulen : LEERSPULEN_STD; }
// Kurzname für den Chip unter der Zahl: „Marswork Mehrwegspule“ → „Marswork“, „Bambu Lab HT-Spule (grau)“ → „Bambu HT-Spule“
function spuleKurz(n) {
  const k = String(n).split(/\s+/).filter((w) => !/^(lab|\(.*\)|(mehrweg|papp|kunststoff|leer)?spule)$/i.test(w)).join(" ");
  return (k || n).length > 16 ? (k || n).slice(0, 15) + "…" : k || n;
}
// Rolle mit Chip: die zu diesem Chip gemerkte Spule; ohne Chip: die per Hand gewählte
function spuleName(tag) { return tag ? (S.leerspulenTag || {})[String(tag).toUpperCase()] || "" : S.spuleWahl; }
function spuleGewaehlt(tag) { const n = spuleName(tag); return n ? leerspulen().find((x) => x.name === n) || null : null; }
// Ohne eigene Wahl: Leerspule passend zum Hersteller (z. B. Polymaker → „Polymaker Pappspule“). Nicht bei Refills
// (die stecken auf irgendeiner Mehrwegspule), nicht bei Bambu (eigene Werte) und nicht, wenn die Sorte ein Leergewicht hat.
const _nk = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "");
function spuleAuto(sorte) {
  if (!sorte || sorte.leer_g > 0 || sorte.ausfuehrung === "refill" || /bambu/i.test(sorte.hersteller || "")) return null;
  const h = _nk(sorte.hersteller);
  const x = h ? leerspulen().find((l) => _nk(l.name).startsWith(h)) : null;
  return x ? Object.assign({ auto: true }, x) : null;
}
function leerDialog(modus) {
  S.leerModus = modus || "liste";
  const z = S.z || {};
  const neu = S.leerModus === "neu";
  $("leer-dlg").classList.toggle("oben", neu);
  if (neu) {
    $("leer-box").innerHTML = `<span class="name20">Leere Spule speichern</span>
      <span class="sub14">Liegt gerade: <b id="leer-neu-g">${gramm(Math.round(z.brutto_g || 0))}</b>${z.stabil ? "" : " · misst …"}</span>
      <div class="feld"><input id="leer-name" data-tastatur="frei" inputmode="none" maxlength="40" autocomplete="off" placeholder="Name, z. B. Sunlu Kunststoffspule" aria-label="Name der Spule"></div>
      <div class="reihe gap10"><button class="knopf rahmen h50 wachsen" data-lw="liste">Zurück</button><button class="knopf primaer h50 wachsen" data-lw="speichern">Speichern</button></div>`;
    setTimeout(() => $("leer-name") && $("leer-name").focus(), 0);
  } else {
    const auto = S.leerAuto ?? z.leer_standard_g ?? 250;
    const tag = S.aktiv && S.aktiv.tag;
    const wahl = spuleName(tag);
    const zeile = (wert, text, g, an) => `<button class="leer-zeile${an ? " an" : ""}" data-lw="w" data-n="${esc(wert)}"><span class="ellipse">${an ? "✓ " : ""}${text}</span><b>${gramm(g)}</b></button>`;
    $("leer-box").innerHTML = `<span class="name20">Welche leere Spule?</span>
      ${tag ? '<span class="sub14">Wird zu diesem NFC-Chip gemerkt – beim nächsten Auflegen automatisch.</span>' : ""}
      <div class="leer-liste">${zeile("", `Automatisch <span class="sub14">(${S.leerAutoSpule ? esc(S.leerAutoSpule.name) : "Sorte / Hersteller"})</span>`, auto, !wahl)}
        ${leerspulen().map((x) => zeile(x.name, esc(x.name), x.g, wahl === x.name)).join("")}</div>
      <div class="reihe gap10"><button class="knopf rahmen h50 wachsen" data-lw="neu">+ Leere Spule wiegen</button><button class="knopf primaer h50 wachsen" data-lw="zu">Fertig</button></div>`;
  }
  $("leer-dlg").classList.remove("versteckt");
}
function leerZu() { tastatur(false); $("leer-dlg").classList.add("versteckt"); }
$("chip-leer").onclick = () => leerDialog("liste");
$("leer-dlg").onclick = async (e) => {
  if (e.target === $("leer-dlg")) return leerZu();
  const rw = e.target.closest("[data-rw]");
  if (rw && S.rollenWahl) {  // Rolle ohne Chip gewählt
    const r = S.rollenWahl; S.rollenWahl = null;
    post("/api/rest", { sorte: r.sorte, netto: r.netto, tag: r.tag, ziel: Number(rw.dataset.rw) });
    leerZu();
    if (S.inv && S.inv.warten) { S.inv.warten = false; inventurWeiter("ok"); }
    return;
  }
  const b = e.target.closest("[data-lw]");
  if (!b) return;
  const w = b.dataset.lw;
  if (w === "zu") { if (S.inv) S.inv.warten = false; return leerZu(); }
  if (w === "inv") return inventurStarten(b.dataset.art);
  if (w === "inv-ende") { S.inv = null; S.karteSchluessel = ""; leerZu(); return zeige("lager"); }
  if (w === "liste") { tastatur(false); return leerDialog("liste"); }
  if (w === "w") {
    const tag = S.aktiv && S.aktiv.tag;
    if (tag) {  // zum Chip merken (SchichtLohn), sofort hier übernehmen
      const k = String(tag).toUpperCase();
      S.leerspulenTag = Object.assign({}, S.leerspulenTag);
      if (b.dataset.n) S.leerspulenTag[k] = b.dataset.n; else delete S.leerspulenTag[k];
      post("/api/leerspule", { tag: k, name: b.dataset.n });
    } else S.spuleWahl = b.dataset.n;
    S.karteSchluessel = ""; wiegen(); return leerZu();
  }
  if (w === "neu") {
    if (!leerWiegbar()) return meldung("Leere Spule auflegen und warten, bis die Waage ruhig ist", true);
    return leerDialog("neu");
  }
  if (w === "speichern") {
    const name = ($("leer-name").value || "").trim();
    if (!name) return meldung("Gib der Spule einen Namen", true);
    if (!leerWiegbar()) return meldung("Leere Spule auflegen und warten, bis die Waage ruhig ist", true);
    const g = Math.round(S.z.brutto_g);
    await post("/api/leerspule", { name, g });
    S.leerspulen = [...leerspulen().filter((x) => x.name.toLowerCase() !== name.toLowerCase()), { name, g }];
    leerZu();
  }
};
function bambuHex(b) { return "#" + String(b.farbe || "808080").slice(0, 6).toLowerCase(); }
function vorschlagFuerSlot(sl) {
  if (!sl || !sl.filament_id) return null;
  const kand = S.sorten.filter((s) => s.bambu_id === sl.filament_id);
  if (!kand.length) return null;
  kand.sort((a, b) => farbAbstand(a.hex, sl.hex.slice(0, 7)) - farbAbstand(b.hex, sl.hex.slice(0, 7)));
  return farbAbstand(kand[0].hex, sl.hex.slice(0, 7)) < 19200 ? kand[0] : null;
}

document.querySelectorAll(".nav-knopf").forEach((b) => (b.onclick = () => { S.auswahlModus = false; zeige(b.dataset.seite); }));

// ------------------------------------------------------------ Etiketten (Phomemo)
S.et = null;          // Etiketten-Einstellungen vom Dienst
S.etDialog = null;    // { sorte, rest, format }
S.etGeraete = null;   // gefundene Bluetooth-Geräte
S.etSucht = false;

// ------------------------------------------------------------ Druckbrücke (Phomemo M20 Pro)
// Die Oberfläche fragt die Brücke direkt (sie erlaubt das per CORS) – so geht es auf dem Pi und auf der Sensorplatine.
S.br = null;
let brTimer = 0;
// Drucker und Druckprotokoll: Zustand jedes Druckers in Home Assistant (M20 Pro, M110 …)
async function brLaden() {
  clearTimeout(brTimer);
  const basis = S.et && S.et.bruecke;
  if (!basis) return;
  const holen = async (id) => {
    const ab = new AbortController(), t = setTimeout(() => ab.abort(), 4000);
    try { return await (await fetch(basis + "/status" + (id ? "?drucker=" + encodeURIComponent(id) : ""), { cache: "no-store", signal: ab.signal })).json(); }
    finally { clearTimeout(t); }
  };
  try {
    const liste = S.drListe.length ? S.drListe : [{ id: "", name: "" }];
    const alle = await Promise.all(liste.map(async (d) => {
      let st = null;
      try { st = await holen(d.id); } catch (e) { st = null; }
      return { d: { id: d.id, name: d.name || (st && (st.name || (st.geraet || {}).typ)) || "Drucker" }, st };
    }));
    S.br = alle.every((x) => !x.st) ? { fehler: true } : { alle };
  } catch (e) { S.br = { fehler: true }; }
  if (S.seite === "einst") { if (S.eSeite === "bruecke") einst(); else einstMenue(); }
  if (S.seite === "einst" && S.eSeite === "bruecke") brTimer = setTimeout(brLaden, 5000);
}
function brEinstHtml() {
  const b = S.br, basis = (S.et && S.et.bruecke) || "";
  if (!b) return '<div class="e-zeile"><span class="e-titel wachsen">Drucker</span>' + pill(null, "lädt …") + "</div>";
  if (b.fehler) return `<div class="e-zeile"><span class="e-titel wachsen">Drucker</span>${pill(false, "nicht erreichbar")}</div>
    <span class="hinweis">Home Assistant (${esc(basis)}) antwortet nicht. Läuft Home Assistant, und stimmt die Adresse unter Etiketten?</span>`;
  // je Drucker eine kompakte Zeile – darunter ist Platz für das Protokoll
  const drucker = '<div class="info-liste br-liste">' + b.alle.map(({ d, st }) => {
    const r = (st && st.rolle) || {}, sg = (st && st.signal) || {}, dr = (st && st.drucke) || {};
    const teile = st ? [r.rest != null ? `Rolle ${r.rest}${r.gesamt ? "/" + r.gesamt : ""}` : "", sg.text && sg.text !== "–" ? `Signal ${sg.text}` : "",
      `${dr.heute ?? 0} heute · ${dr.gesamt ?? 0} insgesamt`].filter(Boolean) : ["Home Assistant meldet nichts"];
    const zustand = !st ? pill(false, "nicht erreichbar") : st.verbindet ? pill(null, "druckt …") : pill(!!st.verbunden, st.verbunden ? "bereit" : "aus");
    return `<div class="info-zeile br-druckerzeile"><span class="br-was"><b>${esc(d.name)}</b><small>${esc(teile.join(" · "))}</small></span>
      ${zustand}<button class="mini-knopf" data-br="test" data-dr="${esc(d.id)}">Testdruck</button></div>`;
  }).join("") + "</div>";
  // ein gemeinsames Protokoll, neueste zuerst
  const prot = [];
  b.alle.forEach(({ d, st }) => ((st && st.drucke && st.drucke.letzte) || []).forEach((e) => prot.push(Object.assign({ drucker: d.name }, e))));
  prot.sort((x, y) => String(y.zeit).localeCompare(String(x.zeit)));
  const zeit = (z) => { const m = /^\d{4}-(\d{2})-(\d{2}) (\d{2}:\d{2})/.exec(z || ""); return m ? `${m[2]}.${m[1]}. ${m[3]}` : esc(z || ""); };
  const status = (e) => !e.ok ? `<span class="br-fehler">${esc(e.text || "Fehler")}</span>`
    : e.text === "gesendet" ? '<span class="br-gesendet" title="Der M110 meldet nicht zurück, ob er wirklich gedruckt hat">gesendet</span>' : '<span class="br-ok">gedruckt</span>';
  const zeilen = prot.slice(0, 15).map((e) => `<div class="info-zeile br-zeile"><span class="br-wann">${zeit(e.zeit)}<small>${esc(e.drucker)}</small></span>
    <span class="br-was"><b>${esc(e.titel)}</b>${e.info ? `<small>${esc(e.info)}</small>` : ""}</span>${status(e)}</div>`).join("");
  return `<div class="e-block"><span class="ueber">Drucker</span>${drucker}</div><div class="e-block"><span class="ueber">Druckprotokoll</span>
    <div class="info-liste br-protokoll">${zeilen || '<div class="info-zeile"><span>noch nichts gedruckt</span><span></span></div>'}</div></div>`;
}
async function brAktion(was, knopf) {
  const basis = S.et && S.et.bruecke;
  if (!basis) return;
  if (knopf) knopf.disabled = true;
  const id = knopf && knopf.dataset.dr;
  let text = "", ok = false;
  try {
    const r = await fetch(basis + "/" + was + (id ? "?drucker=" + encodeURIComponent(id) : ""), { method: "POST" });
    const d = await r.json().catch(() => ({}));
    ok = r.ok && d.ok !== false;
    text = d.text || (ok ? (was === "test" ? "Testdruck geschickt" : "Erledigt") : `Home Assistant meldet ${r.status}`);
  } catch (e) { text = "Home Assistant nicht erreichbar"; }
  meldung(text, !ok);
  if (knopf) knopf.disabled = false;
  setTimeout(brLaden, 1500);
}

async function etLaden() {
  try {
    S.et = await (await fetch("/api/etikett/einstellungen")).json();
    if (S.seite === "einst") einst();
  } catch (e) { /* Dienst noch nicht bereit */ }
  drListeLaden();
}
// Etikettendrucker in Home Assistant (M20 Pro, M110 …) – bei mehreren wählt man beim Drucken
S.drListe = [];
async function drListeLaden() {
  const basis = S.et && S.et.bruecke;
  if (!basis) { S.drListe = []; return; }
  try {
    const ab = new AbortController(), t = setTimeout(() => ab.abort(), 4000);
    const j = await (await fetch(basis + "/drucker", { cache: "no-store", signal: ab.signal })).json();
    clearTimeout(t);
    S.drListe = Array.isArray(j.drucker) ? j.drucker : [];
  } catch (e) { /* ältere Version in Home Assistant: nur ein Drucker */ }
  if (S.etDialog) etikettZeichnen();
}
function drWahl() {
  const l = S.drListe;
  if (!l.length) return "";
  let w = "";
  try { w = localStorage.getItem("fl_drucker") || ""; } catch (e) { w = S.drGewaehlt || ""; }
  if (!l.some((d) => d.id === w)) w = (l.find((d) => d.standard) || l[0]).id;
  return w;
}
function drWaehlen(id) {
  S.drGewaehlt = id;
  try { localStorage.setItem("fl_drucker", id); } catch (e) { /* ohne Speicher nur bis zum Neuladen */ }
}
const drName = (id) => ((S.drListe.find((d) => d.id === id) || {}).name || "");
// Auflösung des gewählten Druckers: der M20 Pro bekommt das Etikett direkt in 300 dpi (nicht hochgerechnet)
const drDpi = () => ((S.drListe.find((d) => d.id === drWahl()) || {}).dpi === 300 ? 300 : 203);
async function etSetzen(teil) {
  try {
    const r = await fetch("/api/etikett/einstellungen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(teil) });
    S.et = await r.json();
  } catch (e) { meldung("Speichern fehlgeschlagen", true); }
  if (S.seite === "einst") einst();
}

// Etikett-Optionen: welche Angaben, eigene Zeile, hochkant – je Browser gemerkt
function etOptionen() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem("fl_etikett") || "null"); } catch (e) { /* ohne Speicher */ }
  o = o && typeof o === "object" ? o : {};
  if (!Array.isArray(o.felder)) o.felder = Etikett.STANDARD_FELDER.slice();
  if (o.v !== 2) { o.felder = o.felder.filter((k) => k !== "rest"); o.v = 2; }  // Rest ist seit 2.8.2 aus
  // Zeile 1–4 wie in SchichtLohn; ältere Auswahl („felder“) wird übernommen
  if (!Array.isArray(o.slots)) {
    const alt = o.felder.filter((k) => Etikett.FELDER.some(([x]) => x === k));
    o.slots = (alt.length ? alt : Etikett.STANDARD_SLOTS).slice(0, 4);
  }
  while (o.slots.length < 4) o.slots.push("keine");
  o.slots = o.slots.slice(0, 4);
  o.rgb = o.rgb === "aus" ? "aus" : "text";
  o.eigene = typeof o.eigene === "string" ? o.eigene : "";
  o.hochkant = !!o.hochkant;
  o.formate = Array.isArray(o.formate) ? o.formate.filter((k) => Etikett.formatVon(k)) : [];
  o.sortierung = ["klein", "gross"].includes(o.sortierung) ? o.sortierung : "standard";
  return o;
}
function etOptionenSpeichern(o) {
  try { localStorage.setItem("fl_etikett", JSON.stringify(o)); } catch (e) { /* nur bis zum Neuladen */ }
}

function etikettOeffnen(sorte, rest) {
  const opt = etOptionen();
  const format = Etikett.formatVon(opt.format) ? opt.format : (S.et && S.et.format) || "expanded";
  S.etDialog = { sorte, rest: rest || 0, format, opt, eigenOffen: false };
  $("etikett").classList.remove("versteckt");
  etikettZeichnen();
}
function etOptionenHtml(d) {
  const f = Etikett.formatVon(d.format) || Etikett.FORMATE.expanded;
  const o = d.opt;
  const quer = f.b > f.h;
  const aus = quer ? `<div class="spalte gap6"><span class="ueber">Ausrichtung</span>${seg("et-hoch", o.hochkant ? 1 : 0, [[0, "Quer"], [1, "Hochkant"]])}</div>` : "";
  const wo = { rest: d.rest, eigene: o.eigene, leerStandard: S.z ? S.z.leer_standard_g : 0 };
  const da = (k) => k === "eigene" || k === "rest" || k === "id" || Etikett.hatWert(d.sorte, k, wo);
  const zeilen = o.slots.map((sl, i) => `<label class="et-zeile"><span class="ueber">Zeile ${i + 1}</span><select class="et-wahl" data-zeile="${i}">
      ${Etikett.FELDER.map(([k, n]) => `<option value="${k}"${k === sl ? " selected" : ""}>${esc(n)}${da(k) ? "" : " – nicht eingetragen"}</option>`).join("")}
      <option value="keine"${sl === "keine" ? " selected" : ""}>Keine</option></select></label>`).join("");
  const rgb = `<label class="et-zeile"><span class="ueber">RGB</span><select class="et-wahl" data-rgb="1">
      <option value="text"${o.rgb !== "aus" ? " selected" : ""}>Hex-Wert anzeigen</option><option value="aus"${o.rgb === "aus" ? " selected" : ""}>Aus</option></select></label>`;
  const eigene = o.slots.includes("eigene")
    ? `<input id="et-eigene" class="et-eigene" data-tastatur="frei" maxlength="40" placeholder="Eigener Text, z. B. Für Halloween-Deko" value="${esc(o.eigene)}">` : "";
  const drk = S.drListe.length > 1 ? `<div class="spalte gap6"><span class="ueber">Drucker</span>${seg("et-drucker", drWahl(),
    S.drListe.map((x) => [x.id, x.erreichbar === false ? `${x.name} (aus)` : x.name]))}</div>` : "";
  return `${drk}${aus}<div class="spalte gap6"><span class="ueber">Angaben auf dem Etikett</span><div class="et-zeilen">${zeilen}${rgb}</div>${eigene}<span id="et-weg" class="sub14 et-weg"></span></div>`;
}
async function etikettZeichnen(nurVorschau) {
  const d = S.etDialog;
  if (!d) return;
  const f = Etikett.formatVon(d.format) || Etikett.FORMATE.expanded;
  if (!nurVorschau) {
    $("et-titel").textContent = d.sorte === Etikett.TEST ? "Testdruck" : vollname(d.sorte);
    const hoch = d.opt.hochkant && f.b > f.h;
    $("et-info").textContent = [`${f.b} × ${f.h} mm${hoch ? " · hochkant" : ""}`, d.sorte.ausTag ? "vom Bambu-Tag · ohne QR" : "", d.rest ? `Rest ${gramm(d.rest)}` : "",
      !S.et ? "" : S.et.bruecke ? drName(drWahl()) || "über Home Assistant" : S.et.verbindung === "datei" ? "Testmodus ohne Drucker" : S.et.adresse ? S.et.name || S.et.adresse : "kein Drucker eingestellt"].filter(Boolean).join(" · ");
    const liste = [...Object.keys(Etikett.FORMATE), ...d.opt.formate].map((k) => [k, Etikett.formatVon(k)]);
    if (d.opt.sortierung !== "standard") {
      const r = d.opt.sortierung === "klein" ? 1 : -1;
      liste.sort(([, a], [, b]) => r * (a.b * a.h - b.b * b.h || a.b - b.b));
    }
    const pfeil = (auf) => `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${auf ? '<path d="M7 20V4M3 8l4-4 4 4M14 8h7M14 13h5M14 18h3"/>' : '<path d="M7 4v16M3 16l4 4 4-4M14 6h3M14 11h5M14 16h7"/>'}</svg>`;
    $("et-sort").innerHTML = [["standard", "Standard"], ["klein", `${pfeil(true)}Klein`], ["gross", `${pfeil(false)}Groß`]].map(([k, t]) =>
      `<button class="${d.opt.sortierung === k ? "an" : ""}" data-sort="${k}" aria-pressed="${d.opt.sortierung === k}">${t}</button>`).join("");
    $("et-formate").innerHTML = liste.map(([k, v]) =>
      `<button class="et-format${k === d.format ? " an" : ""}${v.eigen ? " eigen" : ""}" data-format="${k}"><b>${v.name}</b><small>${v.b} × ${v.h} mm</small>${v.eigen ? `<span class="et-x" data-weg="${k}" aria-label="Größe löschen">×</span>` : ""}</button>`).join("")
      + `<button class="et-format neu" data-eigen="1">+ Eigene Maße</button>`;
    $("et-eigen-form").innerHTML = d.eigenOffen ? `<div class="et-eigen-box spalte gap6">
        <span class="ueber gross-ss">EIGENE MAẞE</span>
        <div class="reihe gap6 mitte"><input id="et-mb" class="et-eigene klein mass" data-tastatur="frei" inputmode="decimal" value="${f.eigen ? f.b : 40}" aria-label="Breite in mm">
          <span>×</span><input id="et-mh" class="et-eigene klein mass" data-tastatur="frei" inputmode="decimal" value="${f.eigen ? f.h : 30}" aria-label="Höhe in mm"><span>mm</span>
          <button class="mini-knopf" id="et-mok" style="margin-left:auto">Übernehmen</button></div>
        <span id="et-mfehler" class="sub14" style="font-size:12px">Breite 15–${Etikett.KOPF_MM} mm (Druckkopf), Höhe 10–100 mm</span></div>` : "";
    if (d.eigenOffen) $("et-mok").onclick = () => {
      const b = Number(String($("et-mb").value).replace(",", ".")), h = Number(String($("et-mh").value).replace(",", "."));
      const k = `eigen-${Math.round(b)}x${Math.round(h)}`;
      if (!Etikett.formatVon(k)) {
        $("et-mfehler").textContent = `Geht nicht: Breite 15–${Etikett.KOPF_MM} mm, Höhe 10–100 mm`;
        $("et-mfehler").style.color = "var(--rot, #f44336)";
        return;
      }
      if (!d.opt.formate.includes(k)) d.opt.formate.push(k);
      d.format = d.opt.format = k;
      d.eigenOffen = false;
      tastatur(false);
      etOptionenSpeichern(d.opt);
      etikettZeichnen();
    };
    $("et-optionen").innerHTML = etOptionenHtml(d);
    const ein = $("et-eigene");
    if (ein) ein.oninput = () => { d.opt.eigene = ein.value; etOptionenSpeichern(d.opt); etikettZeichnen(true); };
  }
  const erg = await Etikett.zeichnen($("et-canvas"), d.sorte, Object.assign(etZeichenOpt(d), { skala: 2 }));
  const weg = $("et-weg");
  if (weg) weg.textContent = erg && erg.weg && erg.weg.length ? `Passt nicht mehr drauf: ${erg.weg.join(", ")}` : "";
}
// QR-Code: mit eingetragener SchichtLohn-Adresse ein Link auf genau diese Rolle (SL-Nummer, sonst Strichcode) –
// sonst wie bisher die Lager-Liste in Home Assistant
function etQr(sorte) {
  if (sorte && sorte.ausTag) return "";  // nicht im Lager – der QR-Code hätte kein Ziel
  const basis = String((S.et && S.et.qr) || "").trim();
  const code = sorte && (sorte.sl_id || (sorte.codes || [])[0]);
  if (!basis || !code) return S.et ? S.et.lager_url || "" : "";
  let b = /^https?:\/\//i.test(basis) ? basis : "https://" + basis;
  try { const u = new URL(b); if (u.pathname === "/" || !u.pathname) u.pathname = "/app/"; b = u.origin + u.pathname + u.search; } catch (e) { /* so lassen */ }
  return b + (b.includes("?") ? "&" : "?") + "rolle=" + encodeURIComponent(code);
}
// Optionen fürs Zeichnen – Vorschau mit skala 2, Druck in Originalauflösung
function etZeichenOpt(d) {
  return {
    format: d.format, rest: d.rest, qr: etQr(d.sorte),
    bildVersion: S.et && S.et.bilder ? S.et.bilder[d.sorte.hersteller] || 0 : 0,
    slots: d.sorte.ausTag ? tagSlots(d) : d.opt.slots, rgb: d.opt.rgb, eigene: d.opt.eigene, hochkant: d.opt.hochkant,
    leerStandard: S.z ? S.z.leer_standard_g : 0,
  };
}
// Tag-Etikett: gewählte Zeilen, die der Tag nicht kennt (z. B. Flow), durch Werte vom Tag ersetzen
function tagSlots(d) {
  const wo = { rest: d.rest, eigene: d.opt.eigene };
  const sl = d.opt.slots.filter((k) => k !== "keine" && (k === "eigene" || Etikett.hatWert(d.sorte, k, wo)));
  for (const k of ["duese", "bett", "trocknen", "netto"]) if (sl.length < 4 && !sl.includes(k) && Etikett.hatWert(d.sorte, k, wo)) sl.push(k);
  return sl;
}
$("et-formate").onclick = (e) => {
  const d = S.etDialog;
  if (!d) return;
  const weg = e.target.closest("[data-weg]");
  if (weg) {
    d.opt.formate = d.opt.formate.filter((k) => k !== weg.dataset.weg);
    if (d.format === weg.dataset.weg) d.format = (S.et && S.et.format) || "expanded";
    d.opt.format = d.format;
    etOptionenSpeichern(d.opt);
    return etikettZeichnen();
  }
  if (e.target.closest("[data-eigen]")) { d.eigenOffen = !d.eigenOffen; return etikettZeichnen(); }
  const b = e.target.closest("[data-format]");
  if (!b) return;
  d.format = d.opt.format = b.dataset.format;
  etOptionenSpeichern(d.opt);
  etikettZeichnen();
};
$("et-sort").onclick = (e) => {
  const d = S.etDialog;
  const b = e.target.closest("[data-sort]");
  if (!d || !b) return;
  d.opt.sortierung = b.dataset.sort;
  etOptionenSpeichern(d.opt);
  etikettZeichnen();
};
$("et-optionen").onclick = (e) => {
  const d = S.etDialog;
  if (!d) return;
  const dr = e.target.closest('[data-seg="et-drucker"]');
  if (dr) { drWaehlen(dr.dataset.v); return etikettZeichnen(); }
  const h = e.target.closest('[data-seg="et-hoch"]');
  if (h) d.opt.hochkant = h.dataset.v === "1";
  else return;
  etOptionenSpeichern(d.opt);
  etikettZeichnen();
};
$("et-optionen").onchange = (e) => {
  const d = S.etDialog;
  const w = e.target.closest("select.et-wahl");
  if (!d || !w) return;
  if (w.dataset.rgb) d.opt.rgb = w.value;
  else d.opt.slots[Number(w.dataset.zeile)] = w.value;
  etOptionenSpeichern(d.opt);
  etikettZeichnen();
};
$("et-zu").onclick = () => { $("etikett").classList.add("versteckt"); S.etDialog = null; };
$("et-druck").onclick = async () => {
  if (!S.etDialog) return;
  const cv = document.createElement("canvas");
  await Etikett.zeichnen(cv, S.etDialog.sorte, Object.assign(etZeichenOpt(S.etDialog), { dpi: S.et && S.et.bruecke ? drDpi() : 203 }));
  const r = Etikett.raster(cv);
  const so = S.etDialog.sorte;
  if (S.drListe.length) r.drucker = drWahl();
  r.titel = so === Etikett.TEST ? "Testdruck" : [vollname(so), so.hersteller && `(${so.hersteller})`].filter(Boolean).join(" ");
  try {
    const a = await fetch("/api/etikett/drucken", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r) });
    const j = await a.json();
    if (!j.ok) meldung(j.text || "Druck fehlgeschlagen", true);
  } catch (e) { meldung("Dienst nicht erreichbar", true); }
};

function etEinstHtml() {
  const et = S.et;
  if (!et) return '<span class="sub14">Etiketten werden geladen …</span>';
  const verb = { ble: "Bluetooth LE", rfcomm: "Bluetooth (klassisch)", datei: "Datei (ohne Drucker)" }[et.verbindung] || et.verbindung;
  const geraete = S.etGeraete === null ? "" : S.etGeraete.length ? S.etGeraete.map((g) => `<div class="netz" data-et="waehlen" data-adresse="${esc(g.adresse)}" data-name="${esc(g.name)}">
      <span class="wachsen">${esc(g.name)}<br><span class="sub14">${esc(g.adresse)}</span></span>
      ${g.adresse === et.adresse ? pill(true, "gewählt") : g.phomemo ? pill(null, "Phomemo?") : ""}</div>`).join("")
    : '<span class="sub14">Kein Gerät gefunden – Drucker einschalten und nochmal suchen.</span>';
  const her = et.hersteller || [];
  return `<div class="e-zeile"><span class="e-titel wachsen">Etiketten</span>${et.verbunden ? pill(true, "mit der Waage verbunden") : pill(et.bruecke || et.adresse || et.verbindung === "datei" ? true : null, et.bruecke ? "über Home Assistant" : et.adresse || et.verbindung === "datei" ? "eingerichtet" : "kein Drucker")}</div>
    <div class="e-block"><span class="ueber">Drucker</span>
      <div class="info-liste" style="flex:0 0 auto">
        <div class="info-zeile"><span>Drucker</span><span>${esc(et.name || (et.adresse ? "Phomemo" : "–"))}</span></div>
        <div class="info-zeile"><span>Adresse</span><span>${esc(et.adresse || "–")}</span></div>
        <div class="info-zeile"><span>Verbindung</span><span>${esc(verb)}</span></div></div>
      <div class="e-zeile"><button class="knopf rahmen h50 wachsen" data-et="suchen">${S.etSucht ? "Suche …" : "Drucker suchen"}</button>
        ${et.verbunden !== undefined ? `<button class="knopf rahmen rot h50 wachsen" data-et="trennen" aria-label="Verbindung zum Drucker trennen"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 12l5 5-1.5 1.5a3.5 3.5 0 0 1-5-5z"/><path d="M17 12l-5-5 1.5-1.5a3.5 3.5 0 0 1 5 5z"/><path d="M3 21l2.5-2.5M18.5 5.5L21 3M10 11l-2 2M13 14l-2 2"/></svg>Trennen</button>` : ""}
        <button class="knopf primaer h50 wachsen" data-et="test" style="font-size:15px">Testdruck</button></div>
      <div>${geraete}</div></div>
    ${et.bruecke !== undefined ? `<div class="e-block"><span class="ueber">Druckbrücke</span>
      <span class="hinweis">Für Drucker, die nur über klassisches Bluetooth drucken (Phomemo M20 Pro): Adresse des Druckdienstes auf dem Raspberry Pi. Leer lassen, wenn die Waage direkt druckt.</span>
      <div class="e-zeile"><div class="feld wachsen"><input id="et-bruecke" data-tastatur="frei" inputmode="none" autocomplete="off" value="${esc(et.bruecke)}" placeholder="http://192.168.1.250:8765" aria-label="Adresse der Druckbrücke"></div>
        <button class="knopf primaer" style="height:42px;padding:0 16px;font-size:14px" data-et="bruecke">Speichern</button></div></div>` : ""}
    <div class="e-block"><span class="ueber">QR-Code auf dem Etikett</span>
      <span class="hinweis">Adresse von SchichtLohn, am besten über Tailscale (z. B. https://schichtlohn.dein-tailnet.ts.net). Dann öffnet der QR-Code mit der Handy-Kamera genau diese Rolle. Leer = kein Link auf die Rolle.</span>
      <div class="e-zeile"><div class="feld wachsen"><input id="et-qr" data-tastatur="frei" inputmode="none" autocomplete="off" value="${esc(et.qr || "")}" placeholder="https://….ts.net" aria-label="Adresse für den QR-Code"></div>
        <button class="knopf primaer" style="height:42px;padding:0 16px;font-size:14px" data-et="qr">Speichern</button></div></div>
    <div class="e-block"><span class="ueber">Standardformat</span>
      <div class="seg">${Object.entries(Etikett.FORMATE).map(([k, v]) => `<button class="${k === et.format ? "an" : ""}" data-et="format" data-v="${k}">${v.name}</button>`).join("")}</div></div>
    <div class="e-block"><span class="ueber">Schwärzung</span>
      <div class="seg">${[[6, "Hell"], [10, "Normal"], [14, "Dunkel"]].map(([v, t]) => `<button class="${v === et.dichte ? "an" : ""}" data-et="dichte" data-v="${v}">${t}</button>`).join("")}</div></div>
    <div class="e-block"><span class="ueber">Herstellerbilder</span>
      ${et.bild_quelle === undefined
        ? '<span class="hinweis">Statt des Namens druckt das Etikett oben ein Bild, das du pro Hersteller hinterlegst (PNG, JPG oder WebP). Am bequemsten am Handy oder Mac: Oberfläche im Heimnetz öffnen und hier das Bild wählen – oder im Repository unter pi/hersteller ablegen.</span>'
        : `<span class="hinweis">Die Waage lädt ein Logo erst, wenn ein Etikett es braucht. Dateiname wie der Hersteller: Bambu Lab → bambu-lab.png. Leer lassen für den Ordner www/hersteller in Home Assistant.</span>
      <div class="feld"><label for="et-quelle">Bildquelle</label><div class="e-zeile"><input id="et-quelle" class="wachsen" data-tastatur="frei" inputmode="none" autocomplete="off" value="${esc(et.bild_quelle)}" placeholder="${esc(et.bild_quelle_standard || "")}">
        <button class="knopf primaer" style="height:42px;padding:0 16px;font-size:14px" data-et="quelle">Speichern</button></div></div>`}
      <div>${her.length ? her.map((h) => {
        const v = (et.bilder || {})[h];
        const st = (et.bild_status || {})[h];
        return `<div class="hersteller-zeile"><div class="h-bild">${v ? `<img src="/api/hersteller_bild?name=${encodeURIComponent(h)}&v=${v}" alt="">` : "<span>nur Name</span>"}</div>
          <span class="e-name ellipse">${esc(h)}</span>
          ${st ? `<span class="sub14">${esc(st)}</span>` : ""}
          ${et.bild_hochladen === false ? "" : `<label class="knopf rahmen klein">${v ? "Ändern" : "Bild wählen"}<input type="file" accept="image/png,image/jpeg,image/webp" data-hersteller="${esc(h)}" aria-label="Bild für ${esc(h)}"></label>`}
          ${(et.bilder_eigen || []).includes(h) ? `<button class="knopf rahmen rot klein" data-et="bild_weg" data-name="${esc(h)}">Entfernen</button>` : ""}</div>`;
      }).join("") : '<span class="sub14">Noch keine Hersteller im Lager</span>'}</div></div>`;
}

async function etEinstKlick(d) {
  if (d.et === "format") return etSetzen({ format: d.v });
  if (d.et === "quelle") { tastatur(false); await etSetzen({ bild_quelle: $("et-quelle").value.trim() }); return meldung("Bildquelle gespeichert"); }
  if (d.et === "dichte") return etSetzen({ dichte: Number(d.v) });
  if (d.et === "waehlen") { await etSetzen({ adresse: d.adresse, name: d.name }); return meldung(`${d.name} gewählt`); }
  if (d.et === "test") return etikettOeffnen(Etikett.TEST, 0);
  if (d.et === "qr") { tastatur(false); await etSetzen({ qr: $("et-qr").value.trim() }); return meldung($("et-qr").value.trim() ? "QR-Adresse gespeichert" : "QR-Code zeigt wieder die Lager-Liste"); }
  if (d.et === "bruecke") { tastatur(false); await etSetzen({ bruecke: $("et-bruecke").value.trim() }); return meldung($("et-bruecke").value.trim() ? "Druckbrücke gespeichert" : "Druckbrücke entfernt"); }
  if (d.et === "trennen") {
    try {
      const j = await (await fetch("/api/etikett/trennen", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).json();
      meldung(j.text || "Getrennt", !j.ok);
    } catch (e) { meldung("Waage nicht erreichbar", true); }
    S.etGeraete = null;
    return etLaden();
  }
  if (d.et === "bild_weg") {
    await post("/api/hersteller_bild/loeschen", { name: d.name });
    return etLaden();
  }
  if (d.et === "suchen" && !S.etSucht) {
    S.etSucht = true;
    einst();
    try {
      // Die Sensorplatine sucht im Hintergrund und meldet {laeuft: true}, bis die Liste fertig ist
      let r = { laeuft: true };
      for (let i = 0; i < 25 && r.laeuft; i++) {
        if (i) await new Promise((ok) => setTimeout(ok, 700));
        r = await (await fetch("/api/etikett/suchen")).json();
      }
      S.etGeraete = r.geraete || [];
      if (!r.ok) meldung(r.text, true);
    } catch (e) { S.etGeraete = []; meldung("Suche fehlgeschlagen", true); }
    S.etSucht = false;
    if (S.seite === "einst") einst();
  }
}

async function bildHochladen(input) {
  const datei = input.files && input.files[0];
  if (!datei) return;
  const name = input.dataset.hersteller;
  try {
    const r = await fetch(`/api/hersteller_bild?name=${encodeURIComponent(name)}`, { method: "POST", headers: { "Content-Type": datei.type || "application/octet-stream" }, body: datei });
    const j = await r.json();
    meldung(j.text, !j.ok);
  } catch (e) { meldung("Hochladen fehlgeschlagen", true); }
  etLaden();
}

// ------------------------------------------------------------ Update über WLAN (Sensorplatine)
// Nimmt Firmware und Oberfläche aus der Webflasher-Datei und lädt sie auf die Waage – kein USB nötig.
S.update = null;
function updateStand(p, text) { S.update = { p, text }; if (S.seite === "einst" && S.eSeite === "system") einst(); }
function hochladen(ziel, teil, von, bis) {
  return new Promise((ok, fehl) => {
    const bin = atob(teil.b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const fd = new FormData();
    fd.append("datei", new Blob([u], { type: "application/octet-stream" }), teil.name);
    const x = new XMLHttpRequest();
    x.open("POST", `/api/update?ziel=${ziel}`);
    x.upload.onprogress = (e) => {
      if (e.lengthComputable) updateStand(Math.round(von + (bis - von) * e.loaded / e.total),
        `${ziel === "firmware" ? "Übertrage Firmware" : "Übertrage Oberfläche"} … ${Math.round(e.loaded / e.total * 100)} %`);
    };
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch (e) { /* leer */ } x.status < 300 && j.ok ? ok(j) : fehl(new Error(j.text || `Fehler ${x.status}`)); };
    x.onerror = () => fehl(new Error("Verbindung zur Waage abgebrochen"));
    x.send(fd);
  });
}
// „Nach Update suchen“: die Waage holt sich die neue Version selbst (über SchichtLohn von GitHub)
async function updateOnline() {
  if (S.update && S.update.laeuft) return;
  try {
    await fetch("/api/update/online", { method: "POST" });
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 1000));
      let j;
      try { j = await (await fetch("/api/update/online")).json(); } catch (e) {
        updateStand(100, "Waage startet neu – die Seite lädt gleich neu"); setTimeout(() => location.reload(), 12000); return;
      }
      const p = Number((j.text.match(/(\d+) %/) || [])[1] || 0), fw = /Firmware/.test(j.text);
      S.update = { p: /Oberfläche/.test(j.text) ? Math.round(p * 0.3) : fw ? 30 + Math.round(p * 0.7) : /neu/.test(j.text) ? 100 : 0, text: j.text, laeuft: j.laeuft };
      if (S.seite === "einst" && S.eSeite === "system") einst();
      if (/starte neu/.test(j.text)) { setTimeout(() => location.reload(), 15000); return; }
      if (!j.laeuft) { meldung(j.text, j.fehler); S.update = j.fehler ? S.update : null; if (S.seite === "einst") einst(); return; }
    }
  } catch (e) { meldung("Update: " + e.message, true); }
}

async function updateEinspielen(datei) {
  $("e-update").value = "";
  try {
    updateStand(0, "Lese Datei …");
    const text = await datei.text();
    // ältere Webflasher: „const TEILE = [“, neuere (seit dem Installer mit Geräteauswahl): „let TEILE = [“
    const m = /(?:const|let) TEILE = \[/.exec(text);
    if (!m) throw new Error("Das ist keine FilamentLager-Webflasher.html");
    const start = m.index + m[0].length - 1, ende = text.indexOf("];", start) + 1;
    const teile = JSON.parse(text.slice(start, ende));
    const version = (text.match(/FW ([0-9][0-9.]*)/) || [])[1] || "?";
    const fw = teile.find((t) => t.name === "firmware.bin"), fs = teile.find((t) => t.name.startsWith("littlefs"));
    const info = await (await fetch("/api/update/info")).json();
    if (!fw) throw new Error("In der Datei fehlt die Firmware");
    if (!info.ota) throw new Error("Diese Waage kann sich noch nicht selbst aktualisieren – einmal per USB mit dem Webflasher flashen");
    if (fs && fs.adresse !== info.fs_offset) throw new Error(`Version ${version} teilt den Speicher anders auf – bitte einmal per USB mit dem Webflasher flashen`);
    if (fw.b64.length * 3 / 4 > info.app_max) throw new Error("Die Firmware ist zu groß für diese Waage");
    meldung(`Spiele Version ${version} ein …`);
    if (fs) await hochladen("oberflaeche", fs, 0, 30);
    await hochladen("firmware", fw, fs ? 30 : 0, 100);
    updateStand(100, `Version ${version} eingespielt – die Waage startet neu, die Seite lädt gleich neu`);
    setTimeout(() => location.reload(), 15000);
  } catch (e) {
    S.update = null;
    meldung(e.message, true);
    if (S.seite === "einst") einst();
  }
}

// ------------------------------------------------------------ Daten vom Dienst
async function lagerLaden() {
  let d;
  try {
    const r = await fetch("/api/lager", { signal: AbortSignal.timeout(20000) });
    d = await r.json();
  } catch (e) {
    // nochmal versuchen: zustand() lädt neu, sobald die Version nicht mehr passt
    setTimeout(() => { S.lagerVersion = -1; }, 3000);
    return;
  }
  S.sorten = d.sorten;
  S.linien = linienErmitteln(d.sorten);
  if (Array.isArray(d.leerspulen)) S.leerspulen = d.leerspulen;
  if (d.leerspulen_tag && typeof d.leerspulen_tag === "object") S.leerspulenTag = d.leerspulen_tag;
  // helle Bambu-Spule (weiß/transparent) wie in den SchichtLohn-Einstellungen
  window.SL_SPULE_CFG.spuleBambu = typeof d.spule_bambu === "string" && /^[a-z_]{3,20}$/.test(d.spule_bambu) ? d.spule_bambu : undefined;
  S.lagerVersion = d.version;
  S.karteSchluessel = "";
  etLaden();
  if (S.seite === "lager") { kopfLager(); liste(); reste(); }
  else if (S.seite === "detail") detail();
  else if (S.seite === "wiegen") { S.karteSchluessel = ""; wiegen(); }  // Vorschlag für einen neuen Tag braucht das Lager
}

function zustand(z) {
  S.z = z;
  kopf();
  if (z.lager_version !== S.lagerVersion) {
    S.lagerVersion = z.lager_version;
    lagerLaden();
  }
  if (S.seite === "wiegen") wiegen();
  else if (S.seite === "einst") einstMenue();
  if ($("leer-neu-g")) $("leer-neu-g").textContent = gramm(Math.round(z.brutto_g || 0)) + (z.stabil ? "" : " …");
}

function verbinden() {
  const es = new EventSource("/api/ereignisse");
  es.addEventListener("zustand", (e) => zustand(JSON.parse(e.data)));
  es.addEventListener("meldung", (e) => { const m = JSON.parse(e.data); meldung(m.text, m.fehler); });
  es.onerror = () => { es.close(); setTimeout(verbinden, 2000); };
}

skalieren();
filterLeiste();
zeige("wiegen");
verbinden();
einstLaden();
etLaden();
amsLaden();
setInterval(amsLaden, 30000);

logoSetzen("#4caf50");  // bis die Einstellungen da sind

// ------------------------------------------------------------ Karte: Prüf-Vermerk, fast leer, zuletzt gewogen
var KNAPP_G = 100;  // ab hier „fast leer“ und Angebot für die Einkaufsliste
function vorZeit(t) {
  const s = Date.now() / 1000 - t;
  if (s < 90) return "gerade eben";
  if (s < 3600) return `vor ${Math.round(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.round(s / 3600)} Std.`;
  const tage = Math.round(s / 86400);
  return tage === 1 ? "gestern" : tage < 60 ? `vor ${tage} Tagen` : new Date(t * 1000).toLocaleDateString("de-DE");
}
function karteExtra(sorte, netto, da, z) {
  const box = $("k-extra");
  if (!box) return;
  let h = "";
  if (sorte) {
    const gw = sorte.gewogen;
    if (gw && gw.t > 0) {
      const diff = da && z.stabil && gw.g > 0 ? gw.g - netto : 0;
      h += `<div class="kx-zeile" title="${gw.g > 0 ? `Damals ${gramm(gw.g)}` : ""}">Gewogen ${esc(vorZeit(gw.t))}${
        diff >= 5 ? ` · <b>seitdem −${gramm(diff)}</b>` : gw.g > 0 ? ` · ${gramm(gw.g)}` : ""}</div>`;
    }
    // Platz ist knapp: nur den wichtigsten Hinweis zeigen, nach „Erledigt“ rückt der nächste nach
    const hinweise = notizenFuer(sorte.uid).map((n) => `<div class="kx-pruef kx-notiz" title="${esc(n.text)}"><span>Notiz: ${esc(n.text)}</span>
        <button class="knopf rahmen kx-knopf" data-kx="notiz" data-id="${esc(n.id)}">✓ Erledigt</button></div>`);
    if (sorte.pruefen) hinweise.push(`<div class="kx-pruef" title="${esc(sorte.pruefen)}"><span>Bitte prüfen</span>
        <button class="knopf rahmen kx-knopf" data-kx="geprueft">✓ Geprüft</button></div>`);
    if (hinweise.length) h += hinweise.length > 1 ? hinweise[0].replace("<span>", `<span><i class="kx-mehr">1/${hinweise.length}</i> `) : hinweise[0];
    if (da && netto < KNAPP_G && istSL()) {
      h += (S.einkaufGesetzt ||= {})[sorte.uid] ? `<div class="kx-zeile"><span class="chip g">Auf der Einkaufsliste ✓</span></div>`
        : `<div class="kx-knapp"><span>Fast leer</span><button class="knopf rahmen kx-knopf" data-kx="einkauf">+ Einkaufsliste</button></div>`;
    }
  }
  if (S.inv) h += `<div class="kx-inv"><button class="knopf rahmen kx-knopf" data-kx="inv-skip">Überspringen</button><button class="knopf rahmen kx-knopf" data-kx="inv-ende">Inventur beenden</button></div>`;
  if (box.dataset.h !== h) { box.dataset.h = h; box.innerHTML = h; }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-kx]");
  const s = S.aktiv && S.aktiv.sorte;
  if (!b || !s) return;
  if (b.dataset.kx === "geprueft") {
    post("/api/feld", { sorte: s.uid, feld: "pruefen", wert: "" });
    s.pruefen = "";
  } else if (b.dataset.kx === "inv-skip") {
    return inventurWeiter("uebersprungen");
  } else if (b.dataset.kx === "inv-ende") {
    return inventurFertig();
  } else if (b.dataset.kx === "notiz") {
    notizErledigt(b.dataset.id);
  } else if (b.dataset.kx === "einkauf") {
    post("/api/einkauf", { sorte: s.uid, an: true });
    (S.einkaufGesetzt ||= {})[s.uid] = true;
  }
  if (S.z) karteExtra(s, S.aktiv.netto, S.aktiv.da, S.z);
});

// ------------------------------------------------------------ Notizen aus SchichtLohn (direkt vom SL-Server)
const slBasis = () => String(((S.e || {}).ha || {}).url || "").replace(/\/+$/, "");
S.notizen = S.notizen || [];
async function notizenHolen() {
  if (!istSL() || !slBasis()) return;
  try {
    const r = await fetch(slBasis() + "/api/daten/notizen", { cache: "no-store" });
    if (!r.ok) return;
    const d = ((await r.json()) || {}).wert || {};
    S.notizen = Array.isArray(d.liste) ? d.liste : [];
    S.karteSchluessel = "";
  } catch (e) { /* SL nicht erreichbar: ohne Notizen weiter */ }
}
const notizenFuer = (uid) => (S.notizen || []).filter((n) => n.sorte === uid && !n.erledigt);
async function notizenAendern(f) {  // frisch lesen, ändern, zurückschreiben – so geht nichts verloren, was SL gerade geändert hat
  const r = await fetch(slBasis() + "/api/daten/notizen", { cache: "no-store" });
  const d = r.ok ? ((await r.json()) || {}).wert || {} : {};
  d.v = d.v || 1; d.liste = Array.isArray(d.liste) ? d.liste : [];
  f(d.liste);
  const w = await fetch(slBasis() + "/api/daten/notizen", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ wert: d, quelle: "waage" }) });
  if (!w.ok) throw new Error("HTTP " + w.status);
  S.notizen = d.liste;
}
async function notizErledigt(id) {
  try {
    await notizenAendern((l) => { const n = l.find((x) => x.id === id); if (n) { n.erledigt = true; n.erledigt_zeit = Date.now(); } });
    meldung("Notiz erledigt");
  } catch (e) { meldung("Notiz nicht gespeichert – SchichtLohn nicht erreichbar", true); }
  if (S.z && S.aktiv) karteExtra(S.aktiv.sorte, S.aktiv.netto, S.aktiv.da, S.z);
}
setTimeout(notizenHolen, 1500);
setInterval(() => { if (!document.hidden) notizenHolen(); }, 60000);

// ------------------------------------------------------------ Inventur: Rolle für Rolle durchwiegen
const INV_ALT_TAGE = 90;
const invZuletzt = (s) => (s.gewogen && s.gewogen.t > 0 ? s.gewogen.t : 0);
function inventurSorten(art) {
  const q = $("suche").value.trim();
  const mitRollen = S.sorten.filter((s) => (s.spulen || 0) > 0);
  const l = art === "alt"
    ? mitRollen.filter((s) => Date.now() / 1000 - invZuletzt(s) > INV_ALT_TAGE * 86400)
    : mitRollen.filter((s) => passtMaterial(s) && (!q || suchTreffer(s, q) !== null));
  return l.sort((a, b) => (a.hersteller || "").localeCompare(b.hersteller || "", "de") || kurzname(a).localeCompare(kurzname(b), "de"));
}
function inventurDialog() {
  const ansicht = inventurSorten("ansicht"), alt = inventurSorten("alt");
  const q = $("suche").value.trim();
  $("leer-dlg").classList.remove("oben");
  $("leer-box").innerHTML = `<span class="name20">Inventur</span>
    <span class="sub14">Die Waage führt dich Sorte für Sorte durch: auflegen, „Speichern & weiter“ – oder „Nicht da“.</span>
    <div class="leer-liste">
      <button class="leer-zeile" data-lw="inv" data-art="ansicht"${ansicht.length ? "" : " disabled"}><span class="ellipse">${q ? `Suche „${esc(q)}“` : "Alle Sorten im Lager"}${S.lager && S.lager.material ? " · gefiltert" : ""}</span><b>${ansicht.length}</b></button>
      <button class="leer-zeile" data-lw="inv" data-art="alt"${alt.length ? "" : " disabled"}><span class="ellipse">Seit über 3 Monaten nicht gewogen</span><b class="orange-t">${alt.length}</b></button>
    </div>
    <div class="reihe gap10"><button class="knopf rahmen h50 wachsen" data-lw="zu">Abbrechen</button></div>`;
  $("leer-dlg").classList.remove("versteckt");
}
function inventurStarten(art) {
  const l = inventurSorten(art);
  if (!l.length) return;
  const q = $("suche").value.trim();
  S.inv = { liste: l.map((s) => s.uid), i: 0, erg: {}, titel: art === "alt" ? "lange nicht gewogen" : q };
  S.karteSchluessel = "";
  leerZu();
  zeige("wiegen");
}
async function inventurWeiter(status) {
  if (!S.inv) return;
  const uid = S.inv.liste[S.inv.i];
  S.inv.erg[uid] = status;
  if (status === "fehlt") {  // als Notiz in SchichtLohn merken, damit es nicht verloren geht
    const s = findeUid(uid);
    const text = `Inventur ${new Date().toLocaleDateString("de-DE")}: nicht gefunden`;
    if (istSL()) notizenAendern((l) => l.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, sorte: uid, zeit: Date.now(), erledigt: false }))
      .catch(() => { if (S.inv) S.inv.notizFehler = true; meldung("Notiz nicht gespeichert – SchichtLohn nicht erreichbar", true); });
    meldung(`${s ? kurzname(s) : "Sorte"}: nicht da`);
  }
  S.inv.i++;
  S.auswahlUid = ""; S.spuleWahl = "";
  S.karteSchluessel = "";
  if (S.inv.i >= S.inv.liste.length) return inventurFertig();
  wiegen();
}
function inventurFertig() {
  const e = S.inv.erg, alle = Object.keys(e);
  const ok = alle.filter((u) => e[u] === "ok"), fehlt = alle.filter((u) => e[u] === "fehlt"), ueber = alle.filter((u) => e[u] === "uebersprungen").length;
  const offen = S.inv.liste.length - alle.length, gemerkt = fehlt.length && istSL() && !S.inv.notizFehler;
  $("leer-dlg").classList.remove("oben");
  $("leer-box").innerHTML = `<span class="name20">Inventur fertig</span>
    <span class="sub14">${ok.length} gewogen · ${fehlt.length} nicht da${ueber ? ` · ${ueber} übersprungen` : ""}${offen ? ` · ${offen} nicht mehr drangekommen` : ""}${gemerkt ? " – „nicht da“ steht als Notiz in SchichtLohn" : ""}</span>
    ${fehlt.length ? `<div class="leer-liste">${fehlt.map((u) => { const s = findeUid(u); return `<div class="leer-zeile"><span class="ellipse">${esc(s ? kurzname(s) : u)}</span><b class="orange-t">nicht da</b></div>`; }).join("")}</div>` : ""}
    <div class="reihe gap10"><button class="knopf primaer h50 wachsen" data-lw="inv-ende">Fertig</button></div>`;
  $("leer-dlg").classList.remove("versteckt");
}
$("btn-inventur").onclick = inventurDialog;

// Langer Sortenname (z. B. „PLA Panchroma Matte Army Dark Green“): Schrift so weit
// verkleinern, dass er in höchstens drei Zeilen ganz lesbar ist – nicht abschneiden.
function nameEinpassen() {
  const el = $("k-name");
  if (!el) return;
  requestAnimationFrame(() => {
    for (const px of [17, 16, 15, 14, 13]) {
      el.style.fontSize = px + "px";
      if (el.scrollHeight <= el.clientHeight + 1) break;
    }
  });
}
