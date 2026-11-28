'use strict';
/* Etiketten: gleiche Formate und Zeichnung wie Waage und SchichtLohn (lib/etikett.js),
   gedruckt über die Druckbrücke in Home Assistant (m20_druckbruecke: M20 Pro, M110, M220 …) oder als PNG. */

const E = { auswahl: new Set(), q: '', drucker: null, druckerFehler: '', speichernTimer: null };

const eo = () => S.einst.etikett;
function eoSetzen(teil) {
  Object.assign(S.einst.etikett, teil);
  clearTimeout(E.speichernTimer);
  E.speichernTimer = setTimeout(() => window.fl.einst_speichern({ etikett: { ...S.einst.etikett } }).catch(() => {}), 500);
}

/** QR-Code wie in SchichtLohn: Adresse + /app/?rolle=<SL-Nummer oder Strichcode> */
function etQr(sorte) {
  if (!eo().qr || !sorte) return '';
  const basis = String(eo().qr_basis || (S.quelle.art === 'schichtlohn' ? S.einst.quelle.url : '') || '').trim();
  const code = sorte.sl_id || (sorte.codes || [])[0];
  if (!basis || !code) return '';
  let b = /^https?:\/\//i.test(basis) ? basis : 'https://' + basis;
  try { const u = new URL(b); if (u.pathname === '/' || !u.pathname) u.pathname = '/app/'; b = u.origin + u.pathname + u.search; } catch { /* so lassen */ }
  return b + (b.includes('?') ? '&' : '?') + 'rolle=' + encodeURIComponent(code);
}
function gewaehlterDrucker() {
  const l = E.drucker || [];
  return l.find((d) => d.id === eo().drucker) || l.find((d) => d.standard) || l[0] || null;
}
function zeichenOpt(sorte, extra = {}) {
  const o = eo();
  const d = gewaehlterDrucker();
  return {
    format: o.format, slots: o.slots, rgb: o.rgb, qr: etQr(sorte), id: sorte.sl_id || '', eigene: o.eigene,
    rest: sorte.reste.length ? sorte.reste[0] : 0, leerStandard: leerG(Object.assign({}, sorte, { leer_g: -1 })),
    hochkant: !!o.hochkant, bildVersion: 1, dpi: d && d.dpi === 300 ? 300 : 203, ...extra,
  };
}

async function druckerLaden() {
  try {
    E.drucker = await window.fl.bruecke_drucker();
    E.druckerFehler = '';
  } catch (e) {
    E.drucker = [];
    E.druckerFehler = e.message;
  }
  if (S.seite === 'etiketten') SEITEN.etiketten.optionen();
}

SEITEN.etiketten = {
  titel: 'Etiketten',
  zeichnen(el) {
    $('#titel-sub').textContent = 'gleiche Etiketten wie Waage und SchichtLohn';
    el.style.overflow = 'hidden';
    el.innerHTML = `<div class="etiketten">
      <div class="panel karte" style="min-height:0">
        <span class="ueber">Sorten</span>
        <label class="suche">${icon('suche', 16)}<input id="e-q" placeholder="Suchen …" value="${esc(E.q)}" autocomplete="off"></label>
        <div class="reihe mitte gap8"><span class="sub12 wachsen" id="e-zahl"></span><button class="knopf rahmen klein" id="e-keine">Keine</button></div>
        <div class="wahl-liste" id="e-liste"></div>
      </div>
      <div class="etikett-rechts">
        <div class="vorschau-flaeche" id="e-vorschau"></div>
        <span class="sub12" id="e-weg"></span>
        <div class="panel pad spalte gap14" id="e-optionen"></div>
      </div></div>`;
    $('#e-q').addEventListener('input', (e) => { E.q = e.target.value; this.liste(); });
    $('#e-keine').onclick = () => { E.auswahl.clear(); this.liste(); this.vorschau(); };
    $('#e-liste').addEventListener('click', (e) => {
      const z = e.target.closest('[data-uid]'); if (!z) return;
      if (E.auswahl.has(z.dataset.uid)) E.auswahl.delete(z.dataset.uid); else E.auswahl.add(z.dataset.uid);
      this.liste(); this.vorschau();
    });
    this.liste();
    this.optionen();
    this.vorschau();
    if (E.drucker === null) druckerLaden();
  },
  verlassen() { $('#seite').style.overflow = ''; },
  aktualisieren(art) { if (art === 'lager') { this.liste(); this.vorschau(); } },
  liste() {
    const el = $('#e-liste'); if (!el) return;
    const l = S.sorten.filter((s) => treffer(s, E.q));
    l.sort((a, b) => Number(E.auswahl.has(b.uid)) - Number(E.auswahl.has(a.uid)) || a.kurzname.localeCompare(b.kurzname, 'de'));
    $('#e-zahl').textContent = `${E.auswahl.size} ausgewählt`;
    el.innerHTML = l.slice(0, 300).map((s) => `<div class="wahl${E.auswahl.has(s.uid) ? ' an' : ''}" data-uid="${esc(s.uid)}"><span class="haken"></span>
      <div class="swatch s22" style="background:${esc(s.hex)}"></div><div class="spalte minw0 wachsen"><span class="ellipse" style="font-weight:600;font-size:13px">${esc(s.kurzname)}</span>
      <span class="sub12 ellipse">${esc(s.hersteller)}</span></div></div>`).join('');
  },
  optionen() {
    const el = $('#e-optionen'); if (!el) return;
    const o = eo();
    const f = Etikett.formatVon(o.format) || Etikett.FORMATE.classic;
    const d = gewaehlterDrucker();
    const felder = [['keine', '—'], ...Etikett.FELDER];
    const slots = Array.from({ length: Math.max(1, f.werte || 0) }, (_, i) => (o.slots || [])[i] || 'keine');
    el.innerHTML = `
      <div class="raster3">
        <div class="feld"><label>Format</label><select class="eingabe" id="e-format">${Object.entries(Etikett.FORMATE).map(([k, v]) =>
          `<option value="${k}" ${k === o.format ? 'selected' : ''}>${esc(v.name)} · ${v.d ? `Ø${v.d}` : `${v.b}×${v.h}`} mm</option>`).join('')}</select></div>
        <div class="feld"><label>Drucker</label><select class="eingabe" id="e-drucker">${(E.drucker || []).map((x) =>
          `<option value="${esc(x.id)}" ${d && x.id === d.id ? 'selected' : ''}>${esc(x.name)}${x.erreichbar === false ? ' (nicht erreichbar)' : ''}</option>`).join('')
          || `<option value="">${E.drucker === null ? 'suche …' : 'keine Druckbrücke'}</option>`}</select></div>
        <div class="feld"><label>Kopien</label><input type="number" id="e-kopien" min="1" max="20" value="${o.kopien || 1}"></div>
      </div>
      ${f.werte ? `<div class="feld"><label>Angaben auf dem Etikett</label><div class="raster${Math.min(4, slots.length)}">${slots.map((v, i) =>
        `<select class="eingabe" data-slot="${i}">${felder.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`).join('')}</div></div>` : ''}
      <div class="reihe gap16 mitte" style="flex-wrap:wrap">
        <label class="e-zeile"><button class="schalter${o.qr ? ' an' : ''}" data-an="qr" aria-label="QR-Code"></button>QR-Code</label>
        <label class="e-zeile"><button class="schalter${o.rgb !== 'aus' ? ' an' : ''}" data-an="rgb" aria-label="Farbcode"></button>Farbcode</label>
        ${f.b > f.h && f.art !== 'rund' ? `<label class="e-zeile"><button class="schalter${o.hochkant ? ' an' : ''}" data-an="hochkant" aria-label="Hochkant"></button>Hochkant auf der Rolle</label>` : ''}
        <div class="feld wachsen" style="min-width:180px"><input id="e-eigene" maxlength="40" placeholder="Eigene Zeile (Angabe „Eigene Zeile“)" value="${esc(o.eigene || '')}"></div>
      </div>
      <div class="trenner"></div>
      <div class="reihe gap10" style="flex-wrap:wrap">
        <button class="knopf primaer" id="e-drucken">Drucken</button>
        <button class="knopf rahmen" id="e-png">Als PNG sichern</button>
        <button class="knopf rahmen" id="e-test">Testdruck</button>
        <span class="sub12 rechtsb" style="align-self:center">${d ? `${esc(d.name)} · ${d.dpi || 203} dpi · Kopf ${d.kopf_mm || 48} mm` : esc(E.druckerFehler || '')}</span>
      </div>
      <span class="hinweis">Gedruckt wird über die Druckbrücke in Home Assistant (${esc(o.bruecke)}). Der QR-Code öffnet die Rolle in SchichtLohn – dafür braucht die Sorte eine SchichtLohn-Nummer oder einen Strichcode.</span>`;
    $('#e-format').onchange = (e) => { eoSetzen({ format: e.target.value }); this.optionen(); this.vorschau(); };
    $('#e-drucker').onchange = (e) => { eoSetzen({ drucker: e.target.value }); this.optionen(); this.vorschau(); };
    $('#e-kopien').onchange = (e) => eoSetzen({ kopien: Math.max(1, Math.min(20, Number(e.target.value) || 1)) });
    $$('[data-slot]', el).forEach((s) => { s.onchange = () => {
      const sl = $$('[data-slot]', el).map((x) => x.value);
      eoSetzen({ slots: sl });
      this.vorschau();
    }; });
    $$('[data-an]', el).forEach((b) => { b.onclick = () => {
      b.classList.toggle('an');
      const an = b.classList.contains('an');
      eoSetzen(b.dataset.an === 'rgb' ? { rgb: an ? 'text' : 'aus' } : { [b.dataset.an]: an });
      this.vorschau();
    }; });
    $('#e-eigene').oninput = (e) => { eoSetzen({ eigene: e.target.value }); this.vorschau(); };
    const gewaehlt = () => {
      const l = [...E.auswahl].map(sorteNach).filter(Boolean);
      if (!l.length) toast('Erst links Sorten auswählen', true);
      return l;
    };
    $('#e-drucken').onclick = async () => {
      const l = gewaehlt(); if (!l.length) return;
      const dr = gewaehlterDrucker();
      if (!dr) return toast(E.druckerFehler || 'Keine Druckbrücke gefunden – Adresse unter Einstellungen prüfen', true);
      const knopf = $('#e-drucken');
      knopf.disabled = true;
      const etiketten = [];
      for (const s of l) {
        const c = document.createElement('canvas');
        await Etikett.zeichnen(c, s, zeichenOpt(s, { skala: 1 }));
        etiketten.push({ ...Etikett.raster(c), titel: s.kurzname });
      }
      await aktion(() => window.fl.bruecke_drucken({ etiketten, drucker: dr.id, druckerName: dr.name, kopien: eo().kopien || 1, dichte: eo().dichte || 10 }));
      knopf.disabled = false;
    };
    $('#e-png').onclick = async () => {
      const l = gewaehlt(); if (!l.length) return;
      for (const s of l) {
        const c = document.createElement('canvas');
        await Etikett.zeichnen(c, s, zeichenOpt(s, { skala: 1, dpi: 300 }));
        const blob = await Etikett.png(c, 1);
        const dataUrl = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
        const ok = await aktion(() => window.fl.etikett_png({ dataUrl, name: `etikett-${s.kurzname.replace(/[^\wäöüÄÖÜß-]+/g, '-')}.png` }), false);
        if (ok === false) break;
      }
    };
    $('#e-test').onclick = () => {
      const dr = gewaehlterDrucker();
      if (!dr) return toast(E.druckerFehler || 'Keine Druckbrücke gefunden', true);
      aktion(() => window.fl.bruecke_test({ drucker: dr.id }));
    };
  },
  async vorschau() {
    const el = $('#e-vorschau'); if (!el) return;
    const l = [...E.auswahl].map(sorteNach).filter(Boolean);
    const beispiel = l.length ? l : S.sorten.slice(0, 1);
    const nr = (E.vorschauNr = (E.vorschauNr || 0) + 1);
    const leinwaende = [];
    let weg = [];
    for (const s of beispiel.slice(0, 8)) {
      const c = document.createElement('canvas');
      const erg = await Etikett.zeichnen(c, s, zeichenOpt(s, { skala: 3, dpi: 203 }));
      if (erg && erg.weg) weg = weg.concat(erg.weg);
      if (!l.length) c.style.opacity = '.45';
      leinwaende.push(c);
    }
    if (nr !== E.vorschauNr) return;  // schon wieder neu gezeichnet
    el.innerHTML = '';
    for (const c of leinwaende) {
      const breite = Math.min(360, c.width / 3 * 1.9);
      c.style.width = `${breite}px`;
      c.style.height = `${breite * c.height / c.width}px`;
      el.appendChild(c);
    }
    if (!l.length) el.insertAdjacentHTML('beforeend', '<span class="sub13" style="align-self:center">Vorschau – links Sorten auswählen</span>');
    if (l.length > 8) el.insertAdjacentHTML('beforeend', `<span class="sub13" style="align-self:center">+ ${l.length - 8} weitere</span>`);
    $('#e-weg').textContent = weg.length ? `Passt nicht mehr drauf: ${[...new Set(weg)].join(', ')}` : '';
  },
};
