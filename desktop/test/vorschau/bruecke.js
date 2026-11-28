'use strict';
/* Nachbildung von window.fl (preload.js) für die Browser-Vorschau – nutzt das echte Datenmodell */
(function () {
  const m = window.__m.modell;
  const demo = window.__m.demo;
  const hoerer = {};
  const melden = (k, d) => (hoerer[k] || []).forEach((f) => f(d));
  let sorten = m.lagerAusAntwort(window.__testdaten, 'todo.filament');
  const drucker = demo.demoDrucker(sorten);
  let einst = {
    quelle: { art: 'schichtlohn', url: 'http://192.168.1.30:8093', todo: 'todo.filament', zertifikatPruefen: true, tokenGesetzt: false },
    waage: { art: 'wlan', adresse: 'filamentwaage.local', port: 80, leerspule_g: 250, leer_bambu_g: 250, leer_bambu_ht_g: 216 },
    drucker: { namen: {}, ausgeblendet: [] },
    etikett: { bruecke: 'http://homeassistant.local:8123/api/m20_druckbruecke', drucker: '', format: 'classic', slots: ['duese', 'bett', 'trocknen', 'flowinfo'],
      rgb: 'text', qr: true, qr_basis: '', hochkant: false, dichte: 10, kopien: 1, eigene: '' },
    demo: true,
  };
  const quelle = { verbunden: false, grund: '', demo: true, art: 'schichtlohn', name: 'SchichtLohn' };
  const leer = { liste: [{ name: 'Bambu Lab Mehrwegspule', g: 250 }, { name: 'Bambu Lab HT-Spule (grau)', g: 216 },
    { name: 'Marswork Mehrwegspule', g: 200 }, { name: 'Polymaker Pappspule', g: 140 }], je: { '04C0FFEE112233': 'Bambu Lab Mehrwegspule' }, ausSL: true };
  const lager = () => ({ sorten, version: 1, ok: true, grund: '', stand: Date.now(), demo: true });
  const druckerDaten = () => ({ liste: drucker, ausgeblendet: einst.drucker.ausgeblendet, abbuchungen: demo.demoAbbuchungen,
    abbuchung_aktiv: true, stand: Date.now(), grund: '', steuern: false });
  // Waage: feste Szene über ?szene=leer|bekannt|unbekannt, sonst Wechsel alle 6 s
  const szene = new URLSearchParams(location.search).get('szene');
  const SZ = { leer: { g: 0, R: '' }, bekannt: { g: 812.4, R: '04C0FFEE112233' }, unbekannt: { g: 1130, R: '04DEADBEEF0001' } };
  let w = { gramm: 0, stabil: true, kalibriert: true, tagL: '', tagR: '', verbunden: true, ueberWlan: true };
  setInterval(() => {
    const sz = SZ[szene] || [SZ.leer, SZ.bekannt, SZ.unbekannt][Math.floor(Date.now() / 6000) % 3];
    w = { ...w, gramm: sz.g, tagR: sz.R, stabil: true };
    melden('waage', w);
  }, 300);
  const aendern = (uid, fn) => {
    const s = sorten.find((x) => x.uid === uid);
    const a = fn(s.beschreibung);
    if (a.geaendert) sorten = sorten.map((x) => (x.uid === uid ? m.sorteAusEintrag(x.uid, x.summary, a.beschreibung) : x));
    setTimeout(() => melden('lager', lager()), 50);
    return a.meldung;
  };
  const logoName = (n) => String(n || '').trim().toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const logos = window.__logos || [];
  window.fl = {
    app_start: async () => ({ einst, version: '2.0.0', demo: true, plattform: 'darwin', quelle }),
    einst_speichern: async (d) => {
      einst = { ...einst, ...d, quelle: { ...einst.quelle, ...(d.quelle || {}) } };
      if (d.drucker) melden('drucker', druckerDaten());
      return einst;
    },
    quelle_testen: async () => { throw new Error('In der Vorschau gibt es keinen Server'); },
    lager_holen: async () => lager(),
    lager_neu: async () => lager(),
    lager_aendern: async (d) => {
      if (d.op === 'rest') return aendern(d.sorte, (b) => m.restSpeichern(b, Math.round(d.netto), d.tag || ''));
      if (d.op === 'spulen') return aendern(d.sorte, (b) => m.spulenAendern(b, d.delta));
      if (d.op === 'restStreichen') return aendern(d.sorte, (b) => m.restStreichen(b, d.gramm));
      if (d.op === 'leer') return aendern(d.sorte, (b) => m.leerSetzen(b, d.gramm));
      if (d.op === 'feld') return aendern(d.sorte, (b) => m.feldSetzen(b, d.feld, d.wert));
      if (d.op === 'tagEntfernen') return aendern(d.sorte, (b) => m.tagEntfernen(b, d.tag));
      if (d.op === 'zuordnen') return aendern(d.sorte, (b) => m.tagZuordnen(b, d.tag));
      throw new Error('unbekannt');
    },
    leer_holen: async () => leer,
    leer_merken: async (d) => { if (d.name) leer.je[d.tag] = d.name; else delete leer.je[d.tag]; melden('leerspulen', leer); return 'Gemerkt'; },
    leer_neu: async (d) => { leer.liste.push({ name: d.name, g: d.g }); melden('leerspulen', leer); return 'Gespeichert'; },
    drucker_holen: async () => druckerDaten(),
    drucker_neu: async () => {},
    drucker_filament: async () => { throw new Error('Nur mit Home Assistant'); },
    waage_tara: async () => melden('meldung', { text: 'Tara gesetzt', fehler: false }),
    waage_kal: async () => {},
    waage_holen: async () => w,
    logo_holen: async (d) => (logos.includes(logoName(d.hersteller)) ? `/hersteller/${logoName(d.hersteller)}.png` : null),
    bruecke_drucker: async () => [{ id: 'm20', name: 'M20 Pro', modell: 'M20 Pro', erreichbar: true, kopf_mm: 48, dpi: 203, standard: true },
      { id: 'm110', name: 'M110', modell: 'M110', erreichbar: true, kopf_mm: 48, dpi: 203 }, { id: 'm220', name: 'M220', modell: 'M220', erreichbar: false, kopf_mm: 72, dpi: 203 }],
    bruecke_drucken: async () => 'An M20 Pro geschickt',
    bruecke_test: async () => 'Testdruck geschickt',
    etikett_png: async () => true,
    extern_oeffnen: async () => {},
    auf: (k, f) => { (hoerer[k] = hoerer[k] || []).push(f); },
  };
})();
