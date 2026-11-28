'use strict';
// Gegenstelle gegen eine nachgebaute REST-API: Lager lesen, Rest schreiben, AMS-Vorlage, Leerspulen (SchichtLohn)
const test = require('node:test');
const assert = require('node:assert/strict');
const { Gegenstelle, istSchichtLohn } = require('../services/gegenstelle');
const modell = require('../services/modell');
const ams = require('../services/ams');
const mock = require('./mock-ha');

test('Lager lesen, Rest zurückschreiben, AMS', async () => {
  const m = await mock.starten();
  const g = new Gegenstelle({ url: m.url, token: 'geheim' });
  const sorten = modell.lagerAusItems(await g.todoItems());
  assert.equal(sorten.length, 25);
  const bg = modell.findeNfc(sorten, '04C0FFEE112233');
  const a = modell.restSpeichern(bg.beschreibung, 540, '04C0FFEE112233');
  await g.beschreibungSetzen(bg.uid, a.beschreibung);
  const neu = modell.findeUid(modell.lagerAusItems(await g.todoItems()), bg.uid);
  assert.deepEqual(neu.reste, [540]);
  const d = ams.amsAufbereiten(await g.vorlage(ams.AMS_VORLAGE));
  assert.ok(d.drucker.length >= 1);
  await assert.rejects(g.beschreibungSetzen('gibtsnicht', '{}'), /Unable to find/);
  await assert.rejects(g.leerspulen(), /404/);
  m.schliessen();
});

test('falsches Token wird gemeldet', async () => {
  const m = await mock.starten();
  await assert.rejects(new Gegenstelle({ url: m.url, token: 'falsch' }).todoItems(), /Zugriff abgelehnt \(401\)/);
  m.schliessen();
});

test('SchichtLohn: Leerspulen, Schlüssel "schichtlohn"', async () => {
  const m = await mock.starten({ token: 'schichtlohn', sl: true });
  const url = m.url.replace(/:(\d+)$/, ':$1') + '/';
  const g = new Gegenstelle({ url });
  g.sl = true; g.token = 'schichtlohn';
  let l = await g.leerspulen();
  assert.equal(l.liste[0].g, 200);
  l = await g.leerspulen({ tag: { uid: '04AA', name: 'Marswork Mehrwegspule' } });
  assert.equal(l.je['04AA'], 'Marswork Mehrwegspule');
  assert.ok(istSchichtLohn('http://192.168.1.30:8093'));
  assert.ok(!istSchichtLohn('http://homeassistant.local:8123'));
  assert.equal(new Gegenstelle({ url: 'http://192.168.1.30:8093' }).token, 'schichtlohn');
  m.schliessen();
});

test('nicht erreichbar', async () => {
  await assert.rejects(new Gegenstelle({ url: 'http://127.0.0.1:9', timeoutMs: 2000 }).todoItems(), /nicht erreichbar/);
});
