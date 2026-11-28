'use strict';
/**
 * FilamentLager Studio – Mac-App zur FilamentLager-Waage.
 * Hauptprozess: Einstellungen, Lager (SchichtLohn oder Home Assistant), Waage, AMS, Leerspulen, Etiketten.
 */
const { app, BrowserWindow, ipcMain, dialog, safeStorage, shell, nativeTheme } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');

const modell = require('./services/modell');
const { Gegenstelle, istSchichtLohn } = require('./services/gegenstelle');
const ams = require('./services/ams');
const { Waage } = require('./services/waage');
const { demoDrucker, demoAbbuchungen } = require('./services/demo');

const VERSION = require('./package.json').version;
const DEMO_FLAG = process.argv.includes('--demo');

// ------------------------------------------------------------------ Dateien
const daten = (name) => path.join(app.getPath('userData'), name);
function jsonLesen(datei, standard) {
  try { return JSON.parse(fs.readFileSync(datei, 'utf8')); } catch { return standard; }
}
function jsonSchreiben(datei, wert) {
  fs.mkdirSync(path.dirname(datei), { recursive: true });
  const tmp = datei + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(wert, null, 2));
  fs.renameSync(tmp, datei);
}
function ressource(...teile) {
  const k = [path.join(process.resourcesPath || '', ...teile), path.join(__dirname, '..', ...teile), path.join(__dirname, '..', 'pi', ...teile)];
  return k.find((p) => fs.existsSync(p)) || k[1];
}

// ------------------------------------------------------------------ Einstellungen
const STANDARD = {
  quelle: { art: 'schichtlohn', url: 'http://192.168.1.30:8093', todo: 'todo.filament', zertifikatPruefen: true },
  waage: { art: 'wlan', adresse: 'filamentwaage.local', port: 80, leerspule_g: 250, leer_bambu_g: 250, leer_bambu_ht_g: 216 },
  drucker: { namen: {}, ausgeblendet: [] },
  etikett: {
    bruecke: 'http://homeassistant.local:8123/api/m20_druckbruecke', drucker: '', format: 'classic',
    slots: ['duese', 'bett', 'trocknen', 'flowinfo'], rgb: 'text', qr: true, qr_basis: '', hochkant: false, dichte: 10, kopien: 1, eigene: '',
  },
  demo: false,
};
function mischen(a, b) {
  const o = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    o[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? mischen(a[k], v) : v;
  }
  return o;
}
function einstLaden() {
  const roh = jsonLesen(daten('einstellungen.json'), {});
  // Version 1: Home Assistant unter "ha", Waage über Pad 7 auf Port 8080
  if (roh.ha && !roh.quelle) {
    roh.quelle = { art: istSchichtLohn(roh.ha.url) ? 'schichtlohn' : 'homeassistant', ...roh.ha };
    delete roh.ha;
    if (roh.waage && roh.waage.art === 'pi') roh.waage.art = 'wlan';
    delete roh.etikett;
  }
  return mischen(STANDARD, roh);
}
let einst = einstLaden();

function token() {
  const t = einst.quelle.tokenVerschluesselt;
  if (t && safeStorage.isEncryptionAvailable()) {
    try { return safeStorage.decryptString(Buffer.from(t, 'base64')); } catch { return ''; }
  }
  return einst.quelle.tokenKlar || '';
}
function tokenSetzen(t) {
  delete einst.quelle.tokenVerschluesselt;
  delete einst.quelle.tokenKlar;
  if (!t) return;
  if (safeStorage.isEncryptionAvailable()) einst.quelle.tokenVerschluesselt = safeStorage.encryptString(t).toString('base64');
  else einst.quelle.tokenKlar = t;
}
const istSL = () => einst.quelle.art === 'schichtlohn';
const demoAktiv = () => DEMO_FLAG || einst.demo || !einst.quelle.url || (!istSL() && !token());
function einstFuerOberflaeche() {
  const e = JSON.parse(JSON.stringify(einst));
  delete e.quelle.tokenVerschluesselt;
  delete e.quelle.tokenKlar;
  e.quelle.tokenGesetzt = !!token();
  return e;
}
const neueGegenstelle = (q = einst.quelle, t = token()) => new Gegenstelle({
  url: q.url, token: t, todo: q.todo, zertifikatPruefen: q.zertifikatPruefen !== false,
});

// ------------------------------------------------------------------ Zustand
let gs = neueGegenstelle();
const waage = new Waage();
let fenster = null;
const lager = { sorten: [], version: 0, ok: false, grund: '', stand: 0 };
const verbindung = { ok: false, grund: '' };
const LEER_STD = [{ name: 'Bambu Lab Mehrwegspule', g: 250 }, { name: 'Bambu Lab HT-Spule (grau)', g: 216 },
  { name: 'Marswork Mehrwegspule', g: 200 }, { name: 'Polymaker Pappspule', g: 140 }];
// Leerspulen kommen von SchichtLohn; mit Home Assistant (kennt keine) merkt sich die App sie selbst
const leer = { liste: [], je: {}, ausSL: false };
const dr = { liste: [], abbuchungen: [], abbuchung_aktiv: false, stand: 0, grund: '' };
let auftraege = Promise.resolve();

function senden(kanal, wert) {
  if (fenster && !fenster.isDestroyed()) fenster.webContents.send(kanal, wert);
}
function meldung(text, ok = true) { senden('meldung', { text, fehler: !ok }); }
function verbindungSetzen(ok, grund = '') {
  if (ok === verbindung.ok && grund === verbindung.grund) return;
  verbindung.ok = ok;
  verbindung.grund = grund;
  senden('quelle-status', quelleStatus());
}
const quelleStatus = () => ({ verbunden: verbindung.ok, grund: verbindung.grund, demo: demoAktiv(), art: einst.quelle.art, name: istSL() ? 'SchichtLohn' : 'Home Assistant' });

// ------------------------------------------------------------------ Lager
const lagerFuerOberflaeche = () => ({ sorten: lager.sorten, version: lager.version, ok: lager.ok, grund: lager.grund, stand: lager.stand, demo: demoAktiv() });
function lagerSetzen(sorten) {
  const neu = JSON.stringify(sorten.map((s) => [s.uid, s.beschreibung, s.summary]));
  const alt = JSON.stringify(lager.sorten.map((s) => [s.uid, s.beschreibung, s.summary]));
  lager.ok = true;
  lager.grund = '';
  lager.stand = Date.now();
  if (neu !== alt) {
    lager.sorten = sorten;
    lager.version += 1;
  }
  senden('lager', lagerFuerOberflaeche());
}
function demoLager() {
  return modell.lagerAusAntwort(jsonLesen(ressource('testdaten', 'todo_filament.json'), {}), 'todo.filament');
}
async function lagerFrisch() {
  if (demoAktiv()) return lager.sorten.length ? lager.sorten : demoLager();
  return modell.lagerAusItems(await gs.todoItems());
}
async function lagerLaden(still = false) {
  try {
    lagerSetzen(await lagerFrisch());
    if (!demoAktiv()) verbindungSetzen(true);
  } catch (e) {
    const war = lager.ok;
    lager.ok = false;
    lager.grund = e.message;
    verbindungSetzen(false, e.message);
    senden('lager', lagerFuerOberflaeche());
    if (!still && (war || !lager.version)) meldung(e.message, false);
  }
  await leerspulenLaden();
}

/** Eine Sorte ändern: frischen Stand holen, Regel anwenden, zurückschreiben – wie die Waage. */
async function sorteAendern(uid, fn) {
  const frisch = await lagerFrisch();
  const s = modell.findeUid(frisch, uid);
  if (!s) throw new Error('Sorte nicht mehr im Lager');
  const a = fn(s.beschreibung);
  if (a.geaendert) {
    if (demoAktiv()) lager.sorten = frisch.map((x) => (x.uid === uid ? modell.sorteAusEintrag(x.uid, x.summary, a.beschreibung) : x));
    else await gs.beschreibungSetzen(uid, a.beschreibung);
  } else if (a.meldung && /nicht lesbar|ungültig|zu lang|Unbekannt/.test(a.meldung)) {
    throw new Error(a.meldung);
  }
  return a.meldung;
}

function lagerAuftrag(d) {
  const lauf = async () => {
    let text = '';
    if (d.op === 'rest') text = await sorteAendern(d.sorte, (b) => modell.restSpeichern(b, Math.round(d.netto), d.tag || ''));
    else if (d.op === 'spulen') text = await sorteAendern(d.sorte, (b) => modell.spulenAendern(b, Math.trunc(d.delta)));
    else if (d.op === 'restStreichen') text = await sorteAendern(d.sorte, (b) => modell.restStreichen(b, Math.round(d.gramm)));
    else if (d.op === 'leer') text = await sorteAendern(d.sorte, (b) => modell.leerSetzen(b, d.gramm));
    else if (d.op === 'feld') text = await sorteAendern(d.sorte, (b) => modell.feldSetzen(b, d.feld, d.wert));
    else if (d.op === 'tagEntfernen') text = await sorteAendern(d.sorte, (b) => modell.tagEntfernen(b, d.tag));
    else if (d.op === 'zuordnen') {
      const andere = lager.sorten.filter((s) => s.nfc.includes(d.tag) && s.uid !== d.sorte).map((s) => s.uid);
      for (const uid of andere) await sorteAendern(uid, (b) => modell.tagEntfernen(b, d.tag));
      text = await sorteAendern(d.sorte, (b) => modell.tagZuordnen(b, d.tag));
    } else throw new Error('unbekannte Änderung');
    if (demoAktiv()) lagerSetzen(lager.sorten);
    else await lagerLaden(true);
    return text;
  };
  const p = auftraege.then(lauf, lauf);
  auftraege = p.catch(() => {});
  return p;
}

// ------------------------------------------------------------------ Leerspulen
function leerSenden() {
  senden('leerspulen', { liste: leer.liste.length ? leer.liste : LEER_STD, je: leer.je, ausSL: leer.ausSL });
}
function leerLokal() {
  const l = jsonLesen(daten('leerspulen.json'), {});
  leer.liste = Array.isArray(l.liste) ? l.liste : [];
  leer.je = l.je && typeof l.je === 'object' ? l.je : {};
  leer.ausSL = false;
}
async function leerspulenLaden() {
  if (demoAktiv() || !istSL()) { leerLokal(); return leerSenden(); }
  try {
    const { liste, je } = await gs.leerspulen();
    leer.liste = liste;
    leer.je = je;
    leer.ausSL = true;
  } catch { leerLokal(); }
  leerSenden();
}
async function leerAendern(rumpf) {
  if (!demoAktiv() && istSL()) {
    const { liste, je } = await gs.leerspulen(rumpf);
    Object.assign(leer, { liste, je, ausSL: true });
  } else {
    leerLokal();
    if (rumpf.neu) leer.liste = [...(leer.liste.length ? leer.liste : LEER_STD).filter((x) => x.name.toLowerCase() !== rumpf.neu.name.toLowerCase()), rumpf.neu];
    if (rumpf.tag) {
      const k = String(rumpf.tag.uid).toUpperCase();
      if (rumpf.tag.name) leer.je[k] = rumpf.tag.name; else delete leer.je[k];
    }
    jsonSchreiben(daten('leerspulen.json'), { liste: leer.liste, je: leer.je });
  }
  leerSenden();
}

// ------------------------------------------------------------------ Drucker und AMS
function druckerSenden() {
  const liste = dr.liste.map((d) => ({ ...d, name: einst.drucker.namen[d.id] || d.name }));
  senden('drucker', { liste, ausgeblendet: einst.drucker.ausgeblendet, abbuchungen: dr.abbuchungen,
    abbuchung_aktiv: dr.abbuchung_aktiv, stand: dr.stand, grund: dr.grund, steuern: !demoAktiv() && !istSL() });
}
async function amsLaden() {
  if (demoAktiv()) {
    if (!dr.liste.length) {
      const sorten = lager.sorten.length ? lager.sorten : demoLager();
      Object.assign(dr, { liste: demoDrucker(sorten), abbuchungen: demoAbbuchungen, abbuchung_aktiv: true, stand: Date.now(), grund: '' });
    }
    return druckerSenden();
  }
  try {
    const a = ams.amsAufbereiten(await gs.vorlage(ams.AMS_VORLAGE));
    dr.liste = a.drucker;
    dr.abbuchung_aktiv = a.abbuchung_aktiv;
    dr.stand = Date.now();
    dr.grund = '';
  } catch (e) {
    dr.grund = `AMS: ${e.message}`;
  }
  try {
    dr.abbuchungen = ams.abbuchungen(await gs.todoItems(`${einst.quelle.todo}_verbrauch`));
  } catch { dr.abbuchungen = []; }
  druckerSenden();
}

// ------------------------------------------------------------------ Waage
let waageTakt = 0;
waage.on('wert', (w) => {
  const jetzt = Date.now();
  if (jetzt - waageTakt < 90 && w.verbunden) return;
  waageTakt = jetzt;
  senden('waage', w);
});
waage.on('meldung', (m) => senden('meldung', m));

// ------------------------------------------------------------------ Konfiguration anwenden
let takte = [];
function anwenden() {
  for (const t of takte) clearInterval(t);
  gs = neueGegenstelle();
  Object.assign(dr, { liste: [], abbuchungen: [], stand: 0, grund: '' });
  Object.assign(lager, { sorten: [], ok: false, grund: demoAktiv() ? '' : `Verbinde mit ${gs.name} …` });
  verbindung.ok = false;
  verbindung.grund = '';
  senden('quelle-status', quelleStatus());
  senden('lager', lagerFuerOberflaeche());
  lagerLaden().then(amsLaden);
  takte = [
    setInterval(() => { if (!demoAktiv()) lagerLaden(true); }, istSL() ? 20000 : 60000),
    setInterval(() => { if (!demoAktiv()) amsLaden(); }, 30000),
  ];
  const w = einst.waage;
  const waageDemo = DEMO_FLAG || (demoAktiv() && !w.eingerichtet);
  waage.konfigurieren(waageDemo ? { art: 'demo' } : { art: w.art, adresse: w.adresse, port: w.port });
}

// ------------------------------------------------------------------ Druckbrücke (m20_druckbruecke in Home Assistant)
function bruecke(pfad, daten, methode = daten ? 'POST' : 'GET', timeoutMs = 25000) {
  let u;
  try { u = new URL(String(einst.etikett.bruecke || '').replace(/\/+$/, '') + pfad); } catch { return Promise.reject(new Error('Adresse der Druckbrücke fehlt')); }
  const body = daten ? Buffer.from(JSON.stringify(daten)) : null;
  return new Promise((ja, nein) => {
    const req = (u.protocol === 'https:' ? https : http).request(u, {
      method: methode, timeout: timeoutMs,
      headers: body ? { 'Content-Type': 'application/json', 'Content-Length': body.length } : {},
    }, (res) => {
      const teile = [];
      res.on('data', (c) => teile.push(c));
      res.on('end', () => {
        let a = {};
        try { a = JSON.parse(Buffer.concat(teile).toString('utf8') || '{}'); } catch { /* leer */ }
        if (res.statusCode === 404 && !a.text) return nein(new Error('Integration m20_druckbruecke fehlt in Home Assistant'));
        if (res.statusCode >= 400 || a.ok === false) return nein(new Error(a.text || `Druckbrücke meldet ${res.statusCode}`));
        ja(a);
      });
    });
    req.on('timeout', () => req.destroy(new Error('Druckbrücke antwortet nicht')));
    req.on('error', (e) => nein(new Error(e.message.startsWith('Druckbrücke') ? e.message : `Druckbrücke nicht erreichbar (${e.code || e.message})`)));
    if (body) req.write(body);
    req.end();
  });
}

// ------------------------------------------------------------------ Herstellerlogos (aus pi/hersteller, mitgeliefert)
const LOGOS = ressource('hersteller');
const logoCache = new Map();
const logoName = (name) => String(name || '').trim().toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
  .replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
function logo(hersteller) {
  const k = logoName(hersteller);
  if (!k) return null;
  if (logoCache.has(k)) return logoCache.get(k);
  let url = null;
  for (const [endung, typ] of [['png', 'image/png'], ['jpg', 'image/jpeg'], ['webp', 'image/webp']]) {
    const p = path.join(LOGOS, `${k}.${endung}`);
    if (fs.existsSync(p)) { url = `data:${typ};base64,${fs.readFileSync(p).toString('base64')}`; break; }
  }
  logoCache.set(k, url);
  return url;
}

// ------------------------------------------------------------------ IPC
const ok = (fn) => async (_e, d) => {
  try { return { ok: true, wert: await fn(d || {}) }; } catch (e) { return { ok: false, fehler: e.message }; }
};

ipcMain.handle('app:start', ok(() => ({ einst: einstFuerOberflaeche(), version: VERSION, demo: demoAktiv(), plattform: process.platform, quelle: quelleStatus() })));
ipcMain.handle('einst:speichern', ok((d) => {
  const vorher = JSON.stringify([einst.quelle, einst.waage, einst.demo, token()]);
  if (typeof d.token === 'string') tokenSetzen(d.token.trim());
  delete d.token;
  if (d.waage) d.waage.eingerichtet = true;
  einst = mischen(einst, d);
  if (d.drucker?.namen) einst.drucker.namen = d.drucker.namen; // gelöschte Namen nicht zurückmischen
  if (d.etikett?.slots) einst.etikett.slots = d.etikett.slots;
  jsonSchreiben(daten('einstellungen.json'), einst);
  if (JSON.stringify([einst.quelle, einst.waage, einst.demo, token()]) !== vorher) anwenden();
  else if (d.drucker) druckerSenden();
  return einstFuerOberflaeche();
}));
ipcMain.handle('quelle:testen', ok(async (d) => {
  const g = new Gegenstelle({ url: d.url, token: d.token || (d.art === einst.quelle.art ? token() : ''), todo: d.todo, zertifikatPruefen: d.zertifikatPruefen !== false });
  const n = modell.lagerAusItems(await g.todoItems()).length;
  let extra = '';
  if (g.sl) { try { extra = ` · ${(await g.leerspulen()).liste.length} Leerspulen`; } catch { /* egal */ } }
  try { extra += ` · ${ams.amsAufbereiten(await g.vorlage(ams.AMS_VORLAGE)).drucker.length} Drucker`; } catch { /* egal */ }
  return `Verbunden mit ${g.name} – ${n} Sorten${extra}`;
}));

ipcMain.handle('lager:holen', ok(() => lagerFuerOberflaeche()));
ipcMain.handle('lager:neu', ok(async () => { await lagerLaden(); await amsLaden(); return lagerFuerOberflaeche(); }));
ipcMain.handle('lager:aendern', ok((d) => lagerAuftrag(d)));

ipcMain.handle('leer:holen', ok(() => ({ liste: leer.liste.length ? leer.liste : LEER_STD, je: leer.je, ausSL: leer.ausSL })));
ipcMain.handle('leer:merken', ok(async (d) => {
  await leerAendern({ tag: { uid: String(d.tag).toUpperCase().slice(0, 32), name: String(d.name || '').slice(0, 40) } });
  return d.name ? `Leere Spule „${d.name}“ zum Chip gemerkt` : 'Leere Spule wieder automatisch';
}));
ipcMain.handle('leer:neu', ok(async (d) => {
  const name = String(d.name || '').trim().slice(0, 40);
  const g = Math.round(Number(d.g));
  if (!name || !(g > 0 && g < 1500)) throw new Error('Name und Gewicht der leeren Spule fehlen');
  await leerAendern({ neu: { name, g } });
  return `„${name}“ mit ${g} g gespeichert`;
}));

ipcMain.handle('drucker:holen', ok(() => { druckerSenden(); return true; }));
ipcMain.handle('drucker:neu', ok(async () => { await amsLaden(); return 'Drucker neu geladen'; }));
ipcMain.handle('drucker:filament', ok(async (d) => {
  const s = modell.findeUid(lager.sorten, d.sorte);
  if (!s) throw new Error('Sorte nicht gefunden');
  const f = ams.filamentFuerSlot(s);
  if (demoAktiv()) {
    for (const p of dr.liste) for (const a of p.ams) for (const sl of a.slots) if (sl.entity === d.entity) {
      Object.assign(sl, { leer: false, name: s.kurzname, typ: f.tray_type, hex: s.hex, filament_id: f.tray_info_idx, rest: -1 });
    }
    druckerSenden();
    return `${s.kurzname} im Slot eingetragen (${f.tray_info_idx})`;
  }
  if (istSL()) throw new Error('Slots eintragen geht nur über Home Assistant – SchichtLohn liest die AMS-Belegung nur');
  try {
    await new Gegenstelle({ url: einst.quelle.url, token: token(), zertifikatPruefen: einst.quelle.zertifikatPruefen !== false, timeoutMs: 25000 })
      .dienst('bambu_lab', 'set_filament', { entity_id: d.entity, ...f });
  } catch (e) {
    if (/antwortet nicht|500/.test(e.message)) {
      throw new Error('Der Drucker nimmt keine Befehle an – mit neuer Firmware nur im LAN-Modus mit Entwicklermodus');
    }
    throw e;
  }
  setTimeout(amsLaden, 2500);
  return `${s.kurzname} im Slot eingetragen (${f.tray_info_idx})`;
}));

ipcMain.handle('waage:tara', ok(() => waage.tara()));
ipcMain.handle('waage:kal', ok((d) => waage.kalibrieren(d.g || 1000)));
ipcMain.handle('waage:holen', ok(() => waage.wert));

ipcMain.handle('logo:holen', ok((d) => logo(d.hersteller)));
ipcMain.handle('bruecke:drucker', ok(async () => (await bruecke('/drucker', null, 'GET', 6000)).drucker || []));
ipcMain.handle('bruecke:drucken', ok(async (d) => {
  for (const e of d.etiketten || []) {
    await bruecke('/drucken', { breite: e.breite, hoehe: e.hoehe, daten: e.daten, dpi: e.dpi, kopien: d.kopien || 1,
      dichte: d.dichte || 10, titel: e.titel || 'Etikett', drucker: d.drucker || '' });
  }
  const n = (d.etiketten || []).length;
  return `${n} Etikett${n === 1 ? '' : 'en'} an ${d.druckerName || 'den Drucker'} geschickt`;
}));
ipcMain.handle('bruecke:test', ok(async (d) => {
  await bruecke(`/test?drucker=${encodeURIComponent(d.drucker || '')}`, {}, 'POST');
  return 'Testdruck geschickt';
}));
ipcMain.handle('etikett:png', ok(async (d) => {
  const r = await dialog.showSaveDialog(fenster, { defaultPath: d.name || 'etikett.png', filters: [{ name: 'PNG', extensions: ['png'] }] });
  if (r.canceled) return false;
  fs.writeFileSync(r.filePath, Buffer.from(d.dataUrl.split(',')[1], 'base64'));
  return true;
}));

ipcMain.handle('extern:oeffnen', ok((d) => {
  if (/^https?:\/\//.test(d.url)) shell.openExternal(d.url);
}));

// ------------------------------------------------------------------ Fenster
function fensterOeffnen() {
  nativeTheme.themeSource = 'dark';
  fenster = new BrowserWindow({
    width: 1360, height: 880, minWidth: 1080, minHeight: 700,
    backgroundColor: '#0d0f12', title: 'FilamentLager Studio',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 18 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  fenster.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  fenster.webContents.on('will-navigate', (e) => e.preventDefault());
  fenster.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  fenster.on('closed', () => { fenster = null; });
}

app.whenReady().then(() => {
  fensterOeffnen();
  anwenden();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) fensterOeffnen(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { waage.konfigurieren({ art: 'aus' }); });
