'use strict';
// Vergleicht services/modell.js mit pi/filamentwaage/modell.py: viele Zufallsfälle, beide müssen gleich rechnen.
// Läuft nur, wenn python3 da ist (auf dem Mac-Build-Rechner wird er übersprungen, wenn nicht).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const m = require('../services/modell');

const PI = path.join(__dirname, '..', '..', 'pi');
const PY = `
import json, sys
sys.path.insert(0, ${JSON.stringify(PI)})
from filamentwaage import modell as m
aus = []
for c in json.load(sys.stdin):
    op = c["op"]
    if op == "sorte":
        s = m.sorte_aus_eintrag("u", "Zusammenfassung", c["b"])
        aus.append(None if s is None else {k: v for k, v in s.als_dict().items() if k not in ("uid", "summary", "beschreibung")})
        continue
    if op == "rest": a = m.rest_speichern(c["b"], c["arg"], c["tag"])
    elif op == "zu": a = m.tag_zuordnen(c["b"], c["tag"])
    elif op == "weg": a = m.tag_entfernen(c["b"], c["tag"])
    elif op == "spulen": a = m.spulen_aendern(c["b"], c["arg"])
    else: a = m.feld_setzen(c["b"], c["feld"], c["arg"])
    aus.append([a.geaendert, a.beschreibung, a.meldung])
json.dump(aus, sys.stdout)
`;

function zufall(seed) {
  return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
}

function faelle() {
  const r = zufall(7);
  const wahl = (l) => l[Math.floor(r() * l.length)];
  const out = [];
  for (let n = 0; n < 3000; n++) {
    const d = {
      v: 2, hersteller: wahl(['Bambu Lab', 'eSUN', '']), material: wahl(['PLA', 'ABS', 'PETG', 'PA6-CF', '']),
      farbe: wahl(['Schwarz', 'Ash Gray', '']), besonderheiten: wahl([[], ['GF'], ['Matt', 'CF'], ['cf10'], ['HF']]),
      gewicht: wahl([1000, 750, 0, '1000']), spulen: wahl([0, 1, 2, 5, '2', null]),
      refills: wahl([0, 1, 3, '2']), reste: wahl([[], [300], [560, 120], [999, -4, '230']]),
      bett_min: wahl([null, 55, '60']), flow: wahl([null, 0.98, '0,95', 'x', true]), td: wahl([undefined, 4.5, '3']),
      ort: wahl([undefined, 'Regal 1', '']), getrocknet: wahl([undefined, '2026-11-20']),
      mvs: wahl([undefined, 21, '', 'ja']), sl_id: wahl([undefined, 'SL-0042']), ams: wahl([undefined, true, false]),
    };
    if (r() < 0.4) d.waage = { '04AA': wahl([300, 560, 5]) };
    if (r() < 0.3) d.nfc = ['04AA'];
    if (r() < 0.05) d.typ = 'einstellungen';
    const b = JSON.stringify(d);
    const op = wahl(['sorte', 'sorte', 'rest', 'rest', 'zu', 'weg', 'spulen', 'feld']);
    const c = { b, op, tag: wahl(['04AA', '04BB', '']) };
    if (op === 'rest') c.arg = wahl([0, 3, 11, 250, 305, 540, 560, 985, 1000]);
    if (op === 'spulen') c.arg = wahl([-1, 1]);
    if (op === 'feld') { c.feld = wahl(['ort', 'getrocknet', 'farbe']); c.arg = wahl(['', 'Regal 2', '2026-11-28', '28.11.2026', 'x'.repeat(70)]); }
    out.push(c);
  }
  return out;
}

function js(c) {
  if (c.op === 'sorte') {
    const s = m.sorteAusEintrag('u', 'Zusammenfassung', c.b);
    if (!s) return null;
    const o = { ...s };
    for (const k of ['uid', 'summary', 'beschreibung', 'waage']) delete o[k];
    return o;
  }
  let a;
  if (c.op === 'rest') a = m.restSpeichern(c.b, c.arg, c.tag);
  else if (c.op === 'zu') a = m.tagZuordnen(c.b, c.tag);
  else if (c.op === 'weg') a = m.tagEntfernen(c.b, c.tag);
  else if (c.op === 'spulen') a = m.spulenAendern(c.b, c.arg);
  else a = m.feldSetzen(c.b, c.feld, c.arg);
  return [a.geaendert, a.beschreibung, a.meldung];
}

// Python schreibt JSON mit ", " – zum Vergleich beide Seiten gleich serialisieren
const gleich = (x) => JSON.stringify(x, (k, v) => (typeof v === 'string' && v.startsWith('{') ? JSON.stringify(JSON.parse(v)) : v));
const sortiert = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])) : o);

const py = spawnSync('python3', ['-c', 'import sys; print(sys.version_info >= (3, 9))'], { encoding: 'utf8' });
test('gleiches Ergebnis wie modell.py', { skip: py.status !== 0 ? 'kein python3' : false }, () => {
  const f = faelle();
  const r = spawnSync('python3', ['-I', '-c', PY], { input: JSON.stringify(f), encoding: 'utf8', maxBuffer: 64 << 20 });
  assert.equal(r.status, 0, r.stderr);
  const erwartet = JSON.parse(r.stdout);
  let fehler = 0;
  f.forEach((c, i) => {
    const a = gleich(sortiert(js(c))), b = gleich(sortiert(erwartet[i]));
    if (a !== b && fehler++ < 3) console.log(c, '\nJS:', a, '\nPY:', b);
  });
  assert.equal(fehler, 0, `${fehler} Abweichungen von ${f.length}`);
});
