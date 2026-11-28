'use strict';
/* Wiegen: Live-Gewicht von der Waage, Spule am NFC-Tag erkennen, leere Spule wählen, Rest ins Lager schreiben */

const W = { wahl: null, leerSeit: 0 };

const farbAbstand = (a, b) => {
  const n = (h) => parseInt(String(h || '#888888').slice(1, 7), 16) || 0;
  const x = n(a), y = n(b);
  return ((x >> 16) - (y >> 16)) ** 2 + (((x >> 8) & 255) - ((y >> 8) & 255)) ** 2 + ((x & 255) - (y & 255)) ** 2;
};
function amsSlotFuerTag(tag) {
  if (!tag) return null;
  const t = tag.toUpperCase();
  for (const d of S.drucker) for (const a of d.ams) for (const sl of a.slots) {
    const u = (sl.tag || '').toUpperCase();
    if (u && (u.startsWith(t.slice(0, 8)) || t.startsWith(u.slice(0, 8)))) return { drucker: d, ams: a, slot: sl };
  }
  return null;
}
/** Passende Sorte zu einem AMS-Slot: gleiche Bambu-ID, ähnlichste Farbe */
function vorschlagFuerSlot(sl) {
  if (!sl || !sl.filament_id) return null;
  const kand = S.sorten.filter((s) => s.bambu_id && s.bambu_id === sl.filament_id);
  if (!kand.length) return null;
  kand.sort((x, y) => farbAbstand(x.hex, sl.hex) - farbAbstand(y.hex, sl.hex));
  return farbAbstand(kand[0].hex, sl.hex) < 19200 ? kand[0] : null;
}
/** Vorschlag für einen Bambu-Lab-Tag, den die Waage selbst ausgelesen hat (Material, Farbe) */
function vorschlagFuerBambu(b) {
  if (!b) return null;
  const hex = '#' + String(b.farbe || '808080').slice(0, 6).toLowerCase();
  const typ = String(b.detail || b.typ || '').toUpperCase();
  const kand = S.sorten.filter((s) => /bambu/i.test(s.hersteller) && typ.startsWith(String(s.material || '').toUpperCase()) && s.material);
  if (!kand.length) return null;
  kand.sort((x, y) => farbAbstand(x.hex, hex) - farbAbstand(y.hex, hex));
  return farbAbstand(kand[0].hex, hex) < 19200 ? kand[0] : null;
}

function wiegenLage() {
  const w = S.waage;
  const tag = w.tagR || w.tagL;
  const bambu = w.tagR ? w.bambuR : w.tagL ? w.bambuL : (w.bambuR || w.bambuL);
  const bekannt = sorteFuerTag(tag);
  const sorte = bekannt || W.wahl;
  const spule = spuleGewaehlt(tag);
  const leer = spule ? spule.g : leerG(sorte, bambu);
  const netto = Math.max(0, Math.round(w.gramm - leer));
  const belegt = w.gramm > 30;
  return { w, tag, bambu, bekannt, sorte, spule, leer, netto, belegt };
}

/** Welche leere Spule steckt unter dem Filament? Mit Chip wird die Wahl gemerkt (bei SchichtLohn für alle Waagen). */
function leerDialog(modus = 'liste') {
  const l = wiegenLage();
  if (modus === 'neu') {
    const box = dialog(`<h3>Leere Spule speichern</h3>
      <span class="hinweis">Leere Spule auflegen und warten, bis die Waage ruhig ist. Liegt gerade: <b id="ld-g">${gramm(Math.max(0, l.w.gramm))}</b></span>
      <div class="feld"><label>Name</label><input id="ld-name" maxlength="40" placeholder="z. B. Sunlu Kunststoffspule" autocomplete="off"></div>
      <div class="fuss"><button class="knopf rahmen" id="ld-zurueck">Zurück</button><button class="knopf primaer" id="ld-ok">Speichern</button></div>`);
    $('#ld-zurueck', box).onclick = () => leerDialog('liste');
    $('#ld-ok', box).onclick = async () => {
      const name = $('#ld-name', box).value.trim();
      const w = S.waage;
      if (!name) return toast('Gib der Spule einen Namen', true);
      if (!w.verbunden || !w.stabil || w.gramm < 20) return toast('Leere Spule auflegen und warten, bis die Waage ruhig ist', true);
      const ok = await aktion(() => window.fl.leer_neu({ name, g: Math.round(w.gramm) }));
      if (ok) leerDialog('liste');
    };
    $('#ld-name', box).focus();
    return;
  }
  const wahl = spuleName(l.tag);
  const auto = (l.bekannt || W.wahl) ? leerG(l.sorte, l.bambu) : leerG(null, l.bambu);
  const zeile = (wert, text, g, an) => `<div class="wahl${an ? ' an' : ''}" data-n="${esc(wert)}"><span class="haken"></span>
    <span class="wachsen ellipse" style="font-weight:600">${text}</span><b>${gramm(g)}</b></div>`;
  const box = dialog(`<h3>Welche leere Spule?</h3>
    <span class="hinweis">${l.tag ? `Wird zum NFC-Chip <b>${esc(l.tag)}</b> gemerkt – beim nächsten Auflegen automatisch.` : 'Gilt, bis der Teller wieder leer ist.'}
      ${S.leer.ausSL ? 'Die Liste kommt aus SchichtLohn.' : 'Die Liste liegt auf diesem Mac (mit SchichtLohn gilt sie für alle Waagen).'}</span>
    <div class="liste" id="ld-liste">${zeile('', 'Automatisch <span class="sub12">(Sorte / Hersteller)</span>', auto, !wahl)}
      ${leerListe().map((x) => zeile(x.name, esc(x.name), x.g, wahl === x.name)).join('')}</div>
    <div class="fuss"><button class="knopf rahmen" id="ld-neu" style="margin-right:auto">${icon('plus', 15)}Leere Spule wiegen</button>
      <button class="knopf primaer" id="ld-zu">Fertig</button></div>`);
  $('#ld-zu', box).onclick = dialogZu;
  $('#ld-neu', box).onclick = () => leerDialog('neu');
  $('#ld-liste', box).addEventListener('click', async (e) => {
    const z = e.target.closest('.wahl'); if (!z) return;
    const name = z.dataset.n;
    if (l.tag) {
      const k = l.tag.toUpperCase();
      S.leer.je = { ...S.leer.je };
      if (name) S.leer.je[k] = name; else delete S.leer.je[k];
      aktion(() => window.fl.leer_merken({ tag: k, name }), false);
    } else S.spuleWahl = name;
    dialogZu();
    SEITEN.wiegen.aktualisieren('waage');
  });
}

SEITEN.wiegen = {
  titel: 'Wiegen',
  zeichnen(el) {
    $('#titel-sub').textContent = 'Spule auflegen – die Waage erkennt sie am NFC-Tag';
    el.innerHTML = `
      <div class="wiegen">
        <div class="spalte gap20 minw0">
          <section class="panel gruen wiegen-karte" id="w-karte">
            <div class="ring" id="w-ring"><div class="ring-innen"><div class="spule" id="w-spule"><div class="nabe"></div></div></div></div>
            <div class="spalte gap8 minw0">
              <span class="ueber">Filament übrig</span>
              <div class="zahl-zeile"><span class="zahl" id="w-zahl">0</span><span class="einheit">g</span></div>
              <span class="sub13" id="w-proz" style="font-size:15px">Spule auflegen</span>
              <div class="chips" style="margin-top:10px"><span class="chip" id="w-brutto">Brutto 0 g</span>
                <button class="chip knopf-chip" id="w-leer" title="Leere Spule wählen">Leerspule 250 g</button><span class="chip" id="w-ruhig"></span></div>
              <span class="chip o versteckt" id="w-achtung" style="align-self:flex-start">Achtung: ±10 g möglich – Rolle fast leer</span>
            </div>
          </section>
          <div class="kacheln" id="w-kacheln"></div>
        </div>
        <aside class="aktion-spalte">
          <div class="panel gruen karte" id="w-sorte"></div>
          <button class="knopf primaer gross" id="w-haupt" disabled>Rest speichern</button>
          <div class="reihe gap10"><button class="knopf rahmen wachsen" id="w-tara">Tara</button><button class="knopf rahmen wachsen" id="w-wahl">Sorte wählen</button></div>
          <div class="panel karte protokoll"><span class="ueber">Zuletzt</span><div id="w-protokoll"></div></div>
        </aside>
      </div>`;
    $('#w-tara').onclick = () => aktion(() => window.fl.waage_tara(), false);
    $('#w-leer').onclick = () => leerDialog('liste');
    $('#w-wahl').onclick = async () => {
      const l = wiegenLage();
      const ams = amsSlotFuerTag(l.tag);
      const s = await sorteWaehlen({
        titel: l.tag && !l.bekannt ? 'Zu welcher Sorte gehört diese Spule?' : 'Sorte für diese Spule',
        hinweis: l.tag && !l.bekannt ? `Neuer Tag <b>${esc(l.tag)}</b> – er wird der gewählten Sorte zugeordnet.` : 'Ohne Tag gilt die Wahl, bis der Teller wieder leer ist.',
        vorschlag: (ams && vorschlagFuerSlot(ams.slot)) || vorschlagFuerBambu(l.bambu) || l.sorte,
        knopf: l.tag && !l.bekannt ? 'Zuordnen' : 'Übernehmen',
      });
      if (!s) return;
      if (l.tag && !l.bekannt) await lagerAendern({ op: 'zuordnen', sorte: s.uid, tag: l.tag });
      else W.wahl = s;
      this.aktualisieren('waage');
    };
    $('#w-haupt').onclick = async () => {
      const l = wiegenLage();
      if (l.tag && !l.bekannt) return $('#w-wahl').click();
      if (!l.sorte || !l.w.stabil) return;
      const knopf = $('#w-haupt');
      knopf.disabled = true;
      await lagerAendern({ op: 'rest', sorte: l.sorte.uid, netto: l.netto, tag: l.bekannt ? l.tag : '' });
      knopf.disabled = false;
    };
    this.kacheln();
    this.protokoll();
    this.aktualisieren('waage');
  },
  kacheln() {
    const k = $('#w-kacheln'); if (!k) return;
    const sorten = S.sorten;
    const spulen = sorten.reduce((a, s) => a + s.spulen, 0);
    const angebrochen = sorten.reduce((a, s) => a + s.reste.length, 0);
    const bestand = sorten.reduce((a, s) => a + s.bestand_g, 0);
    const heute = S.abbuchungen.filter((a) => a.zeit.startsWith(new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + '.'))
      .reduce((x, a) => x + (a.gramm || 0), 0);
    k.innerHTML = [[kg(bestand), 'Filament im Lager'], [spulen, `Spulen in ${sorten.length} Sorten`], [angebrochen, 'angebrochene Spulen'],
      [S.abbuchungAktiv || S.abbuchungen.length ? gramm(heute) : sorten.filter((s) => s.nfc.length).length,
        S.abbuchungAktiv || S.abbuchungen.length ? 'heute verdruckt' : 'Sorten mit NFC-Tag']]
      .map(([b, t]) => `<div class="kachel"><b>${b}</b><span>${t}</span></div>`).join('');
  },
  protokoll() {
    const p = $('#w-protokoll'); if (!p) return;
    p.innerHTML = S.protokoll.slice(0, 7).map((m) => `<div class="p-zeile${m.fehler ? ' fehler' : ''}"><span class="p-zeit">${m.zeit}</span><span>${esc(m.text)}</span></div>`).join('') ||
      '<div class="sub13" style="padding:8px 0">Noch nichts gewogen</div>';
  },
  aktualisieren(art) {
    if (art === 'lager' || art === 'drucker') this.kacheln();
    if (!$('#w-karte')) return;
    const l = wiegenLage();
    const { w, tag, bekannt, sorte } = l;
    if (!l.belegt) {
      if ((W.wahl || S.spuleWahl) && W.leerSeit && Date.now() - W.leerSeit > 1500) { W.wahl = null; S.spuleWahl = ''; }
      if (!W.leerSeit) W.leerSeit = Date.now();
    } else W.leerSeit = 0;

    const ziel = sorte?.gewicht || 1000;
    const proz = sorte && l.belegt ? Math.max(0, Math.min(100, Math.round((l.netto / ziel) * 100))) : 0;
    const farbe = sorte?.hex || (l.bambu ? '#' + String(l.bambu.farbe || '').slice(0, 6) : '') || '#3a4048';
    $('#w-zahl').textContent = l.belegt ? l.netto.toLocaleString('de-DE') : '0';
    $('#w-karte').classList.toggle('unruhig', l.belegt && !w.stabil);
    $('#w-ring').style.background = `conic-gradient(${sorte ? 'var(--gruen)' : 'var(--rand)'} 0 ${proz}%, var(--rand2) ${proz}% 100%)`;
    $('#w-spule').style.background = l.belegt ? farbe : 'var(--rand)';
    $('#w-proz').textContent = !w.verbunden ? (S.einst?.waage?.art === 'aus' ? 'Keine Waage eingerichtet' : 'Waage nicht verbunden')
      : !l.belegt ? 'Spule auflegen' : sorte ? `${proz} % von ${gramm(ziel)}` : 'Sorte unbekannt';
    $('#w-brutto').textContent = `Brutto ${gramm(Math.max(0, w.gramm))}`;
    $('#w-leer').textContent = l.spule ? `${spuleKurz(l.spule.name)} ${gramm(l.leer)}` : `Leerspule ${gramm(l.leer)}`;
    $('#w-leer').classList.toggle('b', !!l.spule);
    $('#w-achtung').classList.toggle('versteckt', !(l.belegt && sorte && l.netto > 0 && l.netto <= 30));
    const ruhig = $('#w-ruhig');
    ruhig.textContent = !w.verbunden ? 'getrennt' : !w.kalibriert ? 'nicht kalibriert' : w.stabil ? 'ruhig' : 'schwankt …';
    ruhig.className = 'chip ' + (!w.verbunden || !w.kalibriert ? 'r' : w.stabil ? 'g' : 'o');

    const ams = amsSlotFuerTag(tag);
    let kopf, name, unter;
    const chips = [];
    if (bekannt) {
      kopf = 'Erkannt am NFC-Tag'; name = bekannt.kurzname; unter = bekannt.hersteller;
      chips.push(`<span class="chip g">${esc(tag)}</span>`);
    } else if (tag) {
      kopf = l.bambu ? 'Bambu-Lab-Spule, neu' : 'Neuer NFC-Tag';
      name = l.bambu ? `${l.bambu.detail || l.bambu.typ || 'Bambu Lab'}` : 'Unbekannte Spule';
      unter = 'Einmal zuordnen, dann erkennt die Waage sie';
      chips.push(`<span class="chip o">${esc(tag)}</span>`);
      const v = (ams && vorschlagFuerSlot(ams.slot)) || vorschlagFuerBambu(l.bambu);
      if (v) chips.push(`<span class="chip b">Vorschlag: ${esc(v.kurzname)}</span>`);
    } else if (W.wahl && l.belegt) {
      kopf = 'Von Hand gewählt'; name = W.wahl.kurzname; unter = W.wahl.hersteller;
    } else {
      kopf = 'Keine Spule erkannt'; name = l.belegt ? 'Spule ohne Tag' : 'Waage ist leer'; unter = l.belegt ? 'Sorte von Hand wählen' : 'Spule mit Tag auflegen';
    }
    if (ams) chips.push(`<span class="chip b">${esc(ams.drucker.name)} · ${esc(ams.ams.kurz)}${ams.slot.slot}${ams.slot.rest >= 0 ? ` · ${ams.slot.rest} %` : ''}</span>`);
    if (sorte) {
      if (sorte.reste.length) chips.push(`<span class="chip o">Reste ${sorte.reste.map(gramm).join(', ')}</span>`);
      chips.push(`<span class="chip">${sorte.spulen} Spule${sorte.spulen === 1 ? '' : 'n'}</span>`);
      if (sorte.ort) chips.push(`<span class="chip">${esc(sorte.ort)}</span>`);
    }
    const herst = sorte?.hersteller || (l.bambu ? 'Bambu Lab' : '');
    $('#w-sorte').innerHTML = `<div class="reihe mitte gap8"><span class="ueber ellipse wachsen">${esc(kopf)}</span>${herst && S.logos[herst] ? marke(herst, 16) : ''}</div>
      <div class="reihe gap12 mitte"><div class="swatch s44" style="background:${sorte ? esc(sorte.hex) : l.bambu ? esc(farbe) : 'var(--rand)'}"></div>
        <div class="spalte gap4 minw0"><span class="name17 ellipse">${esc(name)}</span><span class="sub13 ellipse">${esc(unter)}</span></div></div>
      <div class="chips">${chips.join('')}</div>`;

    const haupt = $('#w-haupt');
    if (tag && !bekannt) { haupt.textContent = 'Sorte zuordnen'; haupt.disabled = !S.sorten.length; }
    else {
      haupt.textContent = l.netto <= 10 && l.belegt ? 'Spule leer – ausbuchen' : 'Rest speichern';
      haupt.disabled = !(sorte && l.belegt && w.stabil && w.verbunden);
    }
    $('#w-wahl').textContent = tag && !bekannt ? 'Sorte suchen' : 'Sorte wählen';
  },
};
