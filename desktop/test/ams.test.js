'use strict';
// AMS: gleiche Vorlage und gleiche Aufbereitung wie pi/filamentwaage/pi_system.py
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const ams = require('../services/ams');

const DATEN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'testdaten', 'ams_vorlage.json'), 'utf8'));
const PI = path.join(__dirname, '..', '..', 'pi');
const py = spawnSync('python3', ['--version']);

test('Vorlage und Aufbereitung wie die Pi-Variante', { skip: py.status !== 0 ? 'kein python3' : false }, () => {
  const r = spawnSync('python3', ['-I', '-c', `
import json, sys
sys.path.insert(0, ${JSON.stringify(PI)})
from filamentwaage import pi_system as p
d = json.load(sys.stdin)
print(json.dumps({"vorlage": p.AMS_VORLAGE, "aus": p.ams_aufbereiten(d)}))`], { input: JSON.stringify(DATEN), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  // die Mac-App schreibt Farben klein (#5b6579) – sonst identisch
  const erwartet = JSON.parse(r.stdout, (k, v) => (k === 'hex' ? v.toLowerCase() : v));
  assert.equal(ams.AMS_VORLAGE, erwartet.vorlage);
  const js = ams.amsAufbereiten(DATEN);
  // Die Mac-App ergänzt je Drucker das Modell und je Slot entity und typ
  const ohne = JSON.parse(JSON.stringify(js), (k, v) => (['modell', 'entity', 'typ'].includes(k) ? undefined : v));
  assert.deepEqual(ohne, erwartet.aus);
  assert.ok(js.drucker.length > 0);
});

test('Abbuchungen', () => {
  const items = [
    { description: JSON.stringify({ typ: 'verbrauch', zeit: '2026-11-27T20:15:00', gramm: 12.34, sorte: 'PLA Schwarz', ort: 'H2S' }) },
    { description: JSON.stringify({ typ: 'verbrauch', zeit: '2026-11-28T08:01:00', gramm: 3, sorte: 'PETG Weiß' }) },
    { description: '{"v":2}' }, { description: 'kaputt' },
  ];
  const a = ams.abbuchungen(items);
  assert.equal(a.length, 2);
  assert.equal(a[0].zeit, '28.11. 08:01');
  assert.equal(a[1].text, '12,3 g · PLA Schwarz · H2S');
});
