'use strict';
/* Drucker: AMS-Belegung aller Bambu-Drucker (über SchichtLohn oder Home Assistant), dazu die letzten Abbuchungen */

const D = { alleZeigen: false };

function sorteImSlot(sl) {
  if (sl.leer) return null;
  if (sl.tag) {
    const t = sl.tag.toUpperCase();
    const s = S.sorten.find((x) => x.nfc.some((n) => n.toUpperCase().startsWith(t.slice(0, 8)) || t.startsWith(n.toUpperCase().slice(0, 8))));
    if (s) return s;
  }
  return vorschlagFuerSlot(sl);
}

function slotKachel(sl, a, d) {
  const s = sorteImSlot(sl);
  const unter = sl.leer ? 'leer' : s ? s.kurzname : 'nicht im Lager';
  return `<button class="slot${sl.leer ? ' leer' : ''}${sl.aktiv ? ' aktiv' : ''}" data-entity="${esc(sl.entity)}" data-drucker="${esc(d.id)}" title="${esc(sl.name || 'leer')}">
    <div class="reihe mitte gap8"><div class="spule-klein" style="background:${sl.leer ? 'transparent' : esc(sl.hex)}"></div>
      <b>${esc(a.kurz)}${sl.slot}${sl.aktiv ? ' · aktiv' : ''}</b></div>
    <small>${esc(sl.leer ? '—' : sl.name || sl.typ)}</small>
    <small class="${sl.leer ? '' : s ? 'treffer' : 'kein'}">${esc(unter)}${!sl.leer && sl.rest >= 0 ? ` · ${sl.rest} %` : ''}</small></button>`;
}

const feuchteKlasse = (f) => (f == null ? '' : f >= 40 ? 'r' : f >= 30 ? 'o' : 'g');

SEITEN.drucker = {
  titel: 'Drucker',
  zeichnen(el) {
    $('#kopf-rechts').innerHTML = `<span class="sub12" id="d-stand"></span><button class="knopf rahmen klein" id="d-alle"></button>
      <button class="knopf rahmen klein" id="d-neu">${icon('neu', 15)}Neu laden</button>`;
    $('#d-neu').onclick = () => aktion(() => window.fl.drucker_neu());
    $('#d-alle').onclick = () => { D.alleZeigen = !D.alleZeigen; this.aktualisieren(); };
    el.innerHTML = `<div class="drucker-seite"><div class="drucker-raster" id="d-raster"></div>
      <aside class="panel karte abbuchungen" id="d-abbuchungen"></aside></div>`;
    $('#d-raster').addEventListener('click', (e) => {
      const sl = e.target.closest('.slot[data-entity]');
      if (sl) return slotMenue(sl.dataset.drucker, sl.dataset.entity);
      const m = e.target.closest('[data-menue]');
      if (m) druckerMenue(m.dataset.menue);
    });
    this.aktualisieren();
  },
  aktualisieren(art) {
    if (art === 'waage') return;
    const raster = $('#d-raster'); if (!raster) return;
    $('#titel-sub').textContent = `AMS-Belegung über ${S.quelle.name}${S.steuern ? '' : ' · nur lesen'}`;
    $('#d-stand').textContent = S.druckerStand ? `Stand ${new Date(S.druckerStand).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : '';
    const versteckt = S.drucker.filter((d) => S.ausgeblendet.includes(d.id)).length;
    $('#d-alle').textContent = D.alleZeigen ? 'Ausgeblendete verbergen' : `Ausgeblendete zeigen${versteckt ? ` (${versteckt})` : ''}`;
    $('#d-alle').classList.toggle('versteckt', !versteckt);
    const liste = S.drucker.filter((d) => D.alleZeigen || !S.ausgeblendet.includes(d.id));
    if (!liste.length) {
      raster.innerHTML = `<div class="panel pad leer-hinweis" style="grid-column:1/-1">${esc(S.druckerGrund || (S.demo || S.quelle.verbunden
        ? `${S.quelle.name} meldet keine Bambu-Drucker.`
        : `${S.quelle.name} ist nicht verbunden – die Drucker kommen von dort.`))}</div>`;
    } else {
      raster.innerHTML = liste.map((d) => {
        const belegt = d.ams.reduce((n, a) => n + a.slots.filter((s) => !s.leer).length, 0);
        return `<section class="panel drucker${d.online ? '' : ' offline'}${S.ausgeblendet.includes(d.id) ? ' offline' : ''}">
          <div class="drucker-kopf">
            <div class="drucker-bild">${icon('drucker', 30)}</div>
            <div class="spalte gap4 wachsen minw0"><div class="reihe mitte gap8"><span class="name17 ellipse">${esc(d.name)}</span>
              <span class="status-pill ${d.online ? 'ok' : 'aus'}">${d.online ? 'online' : 'offline'}</span></div>
              <span class="sub12 ellipse">${esc(d.modell)} · …${esc(d.id.slice(-4).toUpperCase())} · ${belegt} Spule${belegt === 1 ? '' : 'n'} eingelegt</span></div>
            <button class="knopf icon rahmen" data-menue="${esc(d.id)}" title="Name und Anzeige">⋯</button>
          </div>
          ${d.ams.map((a) => `<div class="ams-block"><div class="ams-kopf"><b>${esc(a.name)}</b>
              ${a.feuchte != null ? `<span class="chip ${feuchteKlasse(a.feuchte)}">${a.feuchte} % Feuchte</span>` : ''}</div>
            <div class="ams${a.slots.length === 1 ? ' eins' : ''}">${a.slots.map((sl) => slotKachel(sl, a, d)).join('')}</div></div>`).join('')
            || '<span class="sub13">Kein AMS und keine externe Spule eingelegt</span>'}
        </section>`;
      }).join('');
    }
    const ab = $('#d-abbuchungen');
    ab.innerHTML = `<span class="ueber">Zuletzt abgebucht</span>
      ${S.abbuchungen.length ? S.abbuchungen.map((a) => `<div class="p-zeile"><span class="p-zeit" style="width:92px;white-space:nowrap">${esc(a.zeit)}</span>
        <span class="spalte minw0"><b>${a.gramm != null ? gramm(a.gramm) : ''}</b><span class="sub12 ellipse">${esc([a.sorte, a.ort].filter(Boolean).join(' · '))}</span></span></div>`).join('')
        : '<span class="sub13">Noch keine Abbuchung</span>'}
      <span class="hinweis">${S.abbuchungAktiv ? 'Drucke werden nach dem Druckende automatisch abgebucht.' : 'Automatische Abbuchung ist aus oder läuft in SchichtLohn.'}</span>`;
  },
};

function slotFinden(dId, entity) {
  const d = S.drucker.find((x) => x.id === dId);
  for (const a of d?.ams || []) for (const sl of a.slots) if (sl.entity === entity) return { d, a, sl };
  return null;
}

function slotMenue(dId, entity) {
  const f = slotFinden(dId, entity); if (!f) return;
  const { d, a, sl } = f;
  const s = sorteImSlot(sl);
  const box = dialog(`<h3>${esc(d.name)} · ${esc(a.name)}${a.slots.length > 1 ? ` · Slot ${sl.slot}` : ''}</h3>
    <div class="reihe gap12 mitte"><div class="swatch s44" style="background:${sl.leer ? 'var(--rand)' : esc(sl.hex)}"></div>
      <div class="spalte gap4 minw0"><span class="name17">${esc(sl.leer ? 'Leer' : sl.name || sl.typ)}</span>
      <span class="sub13">${sl.leer ? 'Kein Filament im Slot' : [sl.filament_id, sl.rest >= 0 ? `${sl.rest} % laut AMS` : '', sl.tag ? `Tag ${sl.tag}` : ''].filter(Boolean).map(esc).join(' · ')}</span></div></div>
    ${s ? `<div class="panel karte" style="padding:12px 14px"><span class="ueber">Im Lager</span><div class="reihe gap10 mitte">${sorteZeile(s)}</div></div>`
      : sl.leer ? '' : '<span class="hinweis">Zu diesem Slot gibt es keine passende Sorte im Lager.</span>'}
    ${S.steuern ? '' : `<span class="hinweis">${esc(S.quelle.name)} liest die AMS-Belegung nur. Eintragen geht am Drucker, in Bambu Studio oder in SchichtLohn.</span>`}
    <div class="fuss">${s ? '<button class="knopf rahmen" id="m-lager">Im Lager zeigen</button><button class="knopf rahmen" id="m-etikett">Etikett</button>' : ''}
      ${S.steuern ? '<button class="knopf primaer" id="m-setzen">Sorte eintragen …</button>' : '<button class="knopf primaer" id="m-zu">Schließen</button>'}</div>`);
  if ($('#m-zu', box)) $('#m-zu', box).onclick = dialogZu;
  if ($('#m-lager', box)) $('#m-lager', box).onclick = () => { dialogZu(); L.auswahl = s.uid; zeigen('lager'); };
  if ($('#m-etikett', box)) $('#m-etikett', box).onclick = () => { dialogZu(); E.auswahl = new Set([s.uid]); zeigen('etiketten'); };
  if ($('#m-setzen', box)) $('#m-setzen', box).onclick = async () => {
    dialogZu();
    const neu = await sorteWaehlen({ titel: `Sorte für ${a.name}${a.slots.length > 1 ? ` Slot ${sl.slot}` : ''}`, hinweis: 'Material, Farbe und Düsentemperaturen werden im Slot gesetzt.', vorschlag: s || null, knopf: 'Eintragen' });
    if (neu) aktion(() => window.fl.drucker_filament({ entity, sorte: neu.uid }));
  };
}

function druckerMenue(id) {
  const d = S.drucker.find((x) => x.id === id); if (!d) return;
  const versteckt = S.ausgeblendet.includes(id);
  const box = dialog(`<h3>${esc(d.modell)} …${esc(id.slice(-4).toUpperCase())}</h3>
    <div class="feld"><label>Name in der App</label><input id="dm-name" value="${esc(S.einst.drucker.namen[id] || '')}" placeholder="${esc(d.name)}"></div>
    <div class="e-zeile"><span class="wachsen">In der Übersicht ausblenden</span><button class="schalter${versteckt ? ' an' : ''}" id="dm-aus" aria-label="Ausblenden"></button></div>
    <span class="hinweis">Kennung ${esc(id)}</span>
    <div class="fuss"><button class="knopf rahmen" id="dm-ab">Abbrechen</button><button class="knopf primaer" id="dm-ok">Speichern</button></div>`);
  $('#dm-aus', box).onclick = (e) => e.currentTarget.classList.toggle('an');
  $('#dm-ab', box).onclick = dialogZu;
  $('#dm-ok', box).onclick = async () => {
    const namen = { ...S.einst.drucker.namen };
    const n = $('#dm-name', box).value.trim();
    if (n) namen[id] = n; else delete namen[id];
    const aus = new Set(S.ausgeblendet);
    if ($('#dm-aus', box).classList.contains('an')) aus.add(id); else aus.delete(id);
    dialogZu();
    const e = await aktion(() => window.fl.einst_speichern({ drucker: { namen, ausgeblendet: [...aus] } }), 'Gespeichert');
    if (e) S.einst = e;
  };
}
