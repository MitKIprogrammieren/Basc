'use strict';
/** Beispieldrucker für den Demo-Modus – gleiche Form wie amsAufbereiten() */

let n = 0;
function slot(nr, sorte, extra = {}) {
  n += 1;
  if (!sorte) return { slot: nr, leer: true, entity: `sensor.demo_slot_${n}`, hex: '#888888', name: '', typ: '', rest: -1, aktiv: false, tag: '', filament_id: '' };
  return {
    slot: nr, leer: false, entity: `sensor.demo_slot_${n}`, hex: sorte.hex,
    name: `${sorte.material} ${sorte.besonderheiten[0] || ''}`.trim(), typ: sorte.material,
    rest: 30 + ((n * 37) % 70), aktiv: false, tag: sorte.hersteller === 'Bambu Lab' ? (sorte.nfc[0] || '').slice(0, 8) + '00000000' : '',
    filament_id: sorte.bambu_id, ...extra,
  };
}

function demoDrucker(sorten) {
  n = 0;
  const s = (i) => sorten[i % sorten.length];
  const ams = (name, kurz, belegt, feuchte = 22) => ({ name, kurz, feuchte, slots: belegt.map((x, i) => slot(kurz.startsWith('HT') ? '' : i + 1, x)) });
  const ext = (x, nr = '') => ({ name: 'Externe Spule', kurz: 'Ext', feuchte: null, slots: [slot(nr, x)] });
  const liste = [
    { id: 'a1_039e1a1b2300456', name: 'A1', modell: 'A1', online: true, ams: [ams('AMS A', 'A', [s(19), s(20), s(21), s(0)])] },
    { id: 'a1mini_0309da422600899', name: 'A1 mini 1', modell: 'A1 mini', online: true, ams: [ams('AMS HT 1', 'HT1', [s(9)], 18)] },
    { id: 'a1mini_0309da441000322', name: 'A1 mini 2', modell: 'A1 mini', online: false, ams: [ext(s(23))] },
    { id: 'h2c_31b8bk631200165', name: 'H2C', modell: 'H2C', online: true,
      ams: [ams('AMS A', 'A', [s(1), s(0), s(4), s(7)]), ams('AMS HT 1', 'HT1', [s(9)], 19), ams('AMS HT 2', 'HT2', [s(10)], 21)] },
    { id: 'h2s_0938bc562600392', name: 'H2S', modell: 'H2S', online: true,
      ams: [ams('AMS HT 1', 'HT1', [s(11)], 29), ams('AMS HT 2', 'HT2', [s(12)], 39), ams('AMS HT 3', 'HT3', [s(13)], 34)] },
    { id: 'x1c_00m00a2b0805993', name: 'X1C 1', modell: 'X1C', online: true,
      ams: [ams('AMS A', 'A', [s(3), s(6), s(8), s(1)], 31), ams('AMS B', 'B', [s(12), s(13), null, s(14)], 29)] },
    { id: 'x1c_00m09a320701003', name: 'X1C 2', modell: 'X1C', online: true, ams: [ams('AMS A', 'A', [s(15), s(16), s(17), s(18)])] },
  ];
  liste[3].ams[0].slots[1].aktiv = true;
  liste[6].ams[0].slots[2].aktiv = true;
  return liste;
}

const demoAbbuchungen = [
  { zeit: '28.11. 18:42', gramm: 41.2, sorte: 'PLA Ash Gray', ort: 'H2C', text: '41,2 g · PLA Ash Gray · H2C' },
  { zeit: '28.11. 14:05', gramm: 12.8, sorte: 'PETG HF Cream', ort: 'H2S', text: '12,8 g · PETG HF Cream · H2S' },
  { zeit: '27.11. 21:30', gramm: 96.0, sorte: 'ABS-GF Schwarz', ort: 'X1C 2', text: '96,0 g · ABS-GF Schwarz · X1C 2' },
];

module.exports = { demoDrucker, demoAbbuchungen };
