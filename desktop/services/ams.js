'use strict';
/**
 * AMS-Belegung der Bambu-Drucker – gleiche Abfrage und Aufbereitung wie die Waage
 * (pi/filamentwaage/pi_system.py: AMS_VORLAGE, ams_aufbereiten, abbuchungen).
 * Die Vorlage läuft in Home Assistant oder im SchichtLohn-Server (/api/template).
 */

const AMS_VORLAGE = (
  '{% set ns = namespace(s=[], d=[]) %}'
  + "{% for s in states.sensor if s.entity_id is search('_(ams_\\d+_slot_\\d+|externalspool\\d*_externe_spule)$')"
  + " or s.entity_id is search('_ams_\\d+_(luftfeuchtigkeit|index_der_luftfeuchtigkeit)(_\\d+)?$') %}"
  + '{% set a = s.attributes %}'
  + "{% set ns.s = ns.s + [{'e': s.entity_id, 's': s.state, 'name': a.get('name'), 'color': a.get('color'),"
  + " 'fid': a.get('filament_id'), 'empty': a.get('empty'), 'active': a.get('active'), 'remain': a.get('remain'),"
  + " 'tag': a.get('tag_uid'), 'type': a.get('type')}] %}{% endfor %}"
  + "{% for s in states.sensor if s.entity_id is search('^sensor\\.[^_]+_[^_]+_druckstatus$') %}"
  + "{% set ns.d = ns.d + [{'p': s.entity_id[7:-12], 'name': device_attr(device_id(s.entity_id), 'name_by_user')"
  + " or '', 'online': s.state not in ['unavailable', 'unknown']}] %}{% endfor %}"
  + "{{ {'slots': ns.s, 'drucker': ns.d,"
  + " 'abbuchung': states('automation.ernsthaft_gelagert_abbuchung_nach_druckende')} | to_json }}"
);

const SLOT = /^sensor\.(.+?)_ams_(\d+)_slot_(\d+)$/;
const EXT = /^sensor\.(.+?)_externalspool(\d*)_externe_spule$/;
const FEUCHTE = /^sensor\.(.+?)_ams_(\d+)_(luftfeuchtigkeit|index_der_luftfeuchtigkeit)(_\d+)?$/;
const MODELLE = { h2c: 'H2C', h2s: 'H2S', h2d: 'H2D', x1c: 'X1C', x1e: 'X1E', p1s: 'P1S', p1p: 'P1P', p2s: 'P2S', a1: 'A1', a1mini: 'A1 mini' };

/** Modell_Seriennummer – auch bei doppeltem Präfix wie „h2c_h2c_31b8…“ */
const druckerId = (teil) => teil.split('_').slice(-2).join('_');
const amsKurz = (nr) => (nr >= 128 ? `HT${nr - 127}` : nr >= 1 && nr <= 8 ? 'ABCDEFGH'[nr - 1] : String(nr));

/** Template-Antwort → {drucker: [{id, name, modell, online, ams: [{name, kurz, feuchte, slots: [...]}]}], abbuchung_aktiv} */
function amsAufbereiten(daten) {
  const drucker = new Map();
  for (const d of (daten && daten.drucker) || []) {
    drucker.set(d.p, { id: d.p, name: d.name || '', online: !!d.online, ams: new Map() });
  }
  const gleiche = {};
  for (const p of [...drucker.keys()].sort()) (gleiche[p.split('_')[0]] ||= []).push(p);
  for (const [p, d] of drucker) {
    if (!d.name) {
      const m = p.split('_')[0];
      const liste = gleiche[m] || [];
      d.name = (MODELLE[m] || m.toUpperCase()) + (liste.length > 1 ? ` ${liste.indexOf(p) + 1}` : '');
    }
  }

  const feuchte = new Map();
  for (const s of (daten && daten.slots) || []) {
    const m = FEUCHTE.exec(s.e || '');
    if (!m) continue;
    const v = Number(s.s);
    if (s.s === null || s.s === '' || !Number.isFinite(v)) continue;
    const k = `${druckerId(m[1])}|${Number(m[2])}`;
    if (m[3] === 'luftfeuchtigkeit' || !feuchte.has(k)) feuchte.set(k, Math.round(v));
  }

  for (const s of (daten && daten.slots) || []) {
    const m = SLOT.exec(s.e || ''), x = EXT.exec(s.e || '');
    if (!m && !x) continue;
    const p = druckerId((m || x)[1]);
    const zustand = String(s.s ?? '').toLowerCase();
    const leer = s.empty === true || ['empty', 'leer', 'unavailable', 'unknown', '', '?'].includes(zustand);
    if (x && leer) continue; // leere externe Spulen nur zeigen, wenn etwas eingelegt ist
    if (!drucker.has(p)) drucker.set(p, { id: p, name: p, online: false, ams: new Map() });
    const d = drucker.get(p);
    let a, slot, fach = 0;
    if (m) {
      const nr = Number(m[2]);
      fach = Number(m[3]);
      if (!d.ams.has(nr)) d.ams.set(nr, { name: nr >= 128 ? `AMS HT ${nr - 127}` : `AMS ${amsKurz(nr)}`, kurz: amsKurz(nr), feuchte: feuchte.get(`${p}|${nr}`) ?? null, slots: [] });
      a = d.ams.get(nr);
      slot = nr >= 128 ? '' : fach;
    } else {
      if (!d.ams.has(999)) d.ams.set(999, { name: 'Externe Spule', kurz: 'Ext', feuchte: null, slots: [] });
      a = d.ams.get(999);
      slot = x[2] || '';
    }
    const farbe = String(s.color || '#888888');
    const tag = String(s.tag || '');
    a.slots.push({
      slot, leer, entity: s.e,
      hex: (farbe.startsWith('#') ? farbe.slice(0, 7) : '#' + farbe.slice(0, 6)).toLowerCase(),
      name: s.name || s.type || '', typ: s.type || '',
      rest: typeof s.remain === 'number' ? s.remain : -1,
      aktiv: !!s.active, tag: tag.replace(/0/g, '') ? tag : '', filament_id: s.fid || '', _f: fach,
    });
  }

  const aus = [];
  for (const d of [...drucker.values()].sort((x, y) => x.name.toLowerCase().localeCompare(y.name.toLowerCase()))) {
    const ams = [...d.ams.keys()].sort((x, y) => x - y).map((nr) => {
      const a = d.ams.get(nr);
      a.slots.sort((x, y) => x._f - y._f);
      for (const sl of a.slots) delete sl._f;
      return a;
    });
    aus.push({ id: d.id, name: d.name, modell: MODELLE[d.id.split('_')[0]] || d.id.split('_')[0].toUpperCase(), online: d.online, ams });
  }
  return { drucker: aus, abbuchung_aktiv: daten && daten.abbuchung === 'on' };
}

/** Die letzten Einträge der Verbrauchsliste ("typ": "verbrauch") */
function abbuchungen(items, anzahl = 8) {
  const liste = [];
  for (const it of items || []) {
    let d;
    try { d = JSON.parse(it.description || '{}'); } catch { continue; }
    if (!d || d.typ !== 'verbrauch') continue;
    const z = String(d.zeit || '');
    const zeit = z.length >= 16 ? `${z.slice(8, 10)}.${z.slice(5, 7)}. ${z.slice(11, 16)}` : z;
    const gtext = typeof d.gramm === 'number' ? d.gramm.toFixed(1).replace('.', ',') + ' g' : '';
    liste.push({ _z: z, zeit, gramm: typeof d.gramm === 'number' ? d.gramm : null, sorte: d.sorte || '', ort: d.ort || '',
      text: [gtext, d.sorte || '', d.ort || ''].filter(Boolean).join(' · ') });
  }
  liste.sort((a, b) => (a._z < b._z ? 1 : a._z > b._z ? -1 : 0));
  return liste.slice(0, anzahl).map(({ _z, ...r }) => r);
}

// ------------------------------------------------------------ Sorte ↔ Slot
// Allgemeine Bambu-Filament-IDs, wenn die Sorte keine eigene bambu_id hat
const GENERISCH = [
  [/silk/i, 'GFL96'], [/pla.*cf|pla-cf/i, 'GFL98'], [/pla.*(hs|high speed)/i, 'GFL95'], [/^pla/i, 'GFL99'],
  [/petg.*hf/i, 'GFG96'], [/petg.*cf/i, 'GFG98'], [/pctg/i, 'GFG97'], [/petg|pet/i, 'GFG99'],
  [/asa/i, 'GFB98'], [/abs/i, 'GFB99'], [/tpu/i, 'GFU99'], [/pa.*cf|pa-cf|paht/i, 'GFN98'], [/^pa|nylon/i, 'GFN99'],
  [/^pc/i, 'GFC99'], [/pva/i, 'GFS99'], [/hips/i, 'GFS98'], [/^pp\b/i, 'GFP97'],
];
const TEMP_STANDARD = { PLA: [190, 230], PETG: [230, 260], ABS: [240, 270], ASA: [240, 270], TPU: [200, 240], PA: [260, 290], PC: [260, 290] };

/** Daten für bambu_lab.set_filament aus einer Sorte (nur mit Home Assistant) */
function filamentFuerSlot(sorte) {
  const material = sorte.material || 'PLA';
  let idx = /^GF[A-Z0-9]{3}$/i.test(sorte.bambu_id) ? sorte.bambu_id.toUpperCase() : '';
  if (!idx) {
    const t = `${material} ${sorte.besonderheiten.join(' ')}`;
    idx = (GENERISCH.find(([re]) => re.test(t)) || [null, 'GFL99'])[1];
  }
  const basis = Object.keys(TEMP_STANDARD).find((k) => material.toUpperCase().startsWith(k)) || 'PLA';
  const [tmin, tmax] = TEMP_STANDARD[basis];
  const klemm = (v) => Math.max(160, Math.min(300, v));
  return {
    tray_info_idx: idx,
    tray_color: sorte.hex.replace('#', '').toUpperCase() + 'FF',
    tray_type: material.split(/[\s+]/)[0].toUpperCase(),
    nozzle_temp_min: klemm(sorte.duese_min > 0 ? sorte.duese_min : tmin),
    nozzle_temp_max: klemm(sorte.duese_max > 0 ? sorte.duese_max : tmax),
  };
}

module.exports = { AMS_VORLAGE, amsAufbereiten, abbuchungen, filamentFuerSlot };
