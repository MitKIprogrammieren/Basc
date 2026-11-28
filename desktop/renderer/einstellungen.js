'use strict';
/* Einstellungen: Lager (SchichtLohn oder Home Assistant), Waage, Leerspulen, Etiketten, Demo */

const WAAGE_ARTEN = [['wlan', 'Waage im WLAN'], ['tcp', 'Sensorplatine direkt'], ['demo', 'Demo'], ['aus', 'Keine']];
const QUELLEN = [['schichtlohn', 'SchichtLohn'], ['homeassistant', 'Home Assistant']];
const QUELLE_STD = { schichtlohn: 'http://192.168.1.30:8093', homeassistant: 'http://homeassistant.local:8123' };

SEITEN.einst = {
  titel: 'Einstellungen',
  zeichnen(el) {
    const e = S.einst;
    $('#titel-sub').textContent = `Version ${S.version}`;
    el.innerHTML = `<div class="einst">
      <section class="panel"><h2><span class="dot ${S.demo ? 'warn' : S.quelle.verbunden ? 'an' : 'aus'}"></span>Lager</h2>
        <div class="seg" id="q-art">${QUELLEN.map(([id, n]) => `<button data-art="${id}" class="${e.quelle.art === id ? 'an' : ''}">${n}</button>`).join('')}</div>
        <div class="feld"><label>Adresse</label><input id="q-url" value="${esc(e.quelle.url)}"></div>
        <div class="feld" id="q-token-feld"><label id="q-token-label"></label><input id="q-token" type="password" autocomplete="off"
          placeholder="${e.quelle.tokenGesetzt ? '•••••••• gespeichert – zum Ändern neu einfügen' : ''}"></div>
        <div class="raster2"><div class="feld"><label>Filamentlager (Todo-Liste)</label><input id="q-todo" value="${esc(e.quelle.todo)}"></div>
          <div class="e-zeile" style="align-self:end;height:40px"><span class="wachsen">Zertifikat prüfen</span><button class="schalter${e.quelle.zertifikatPruefen ? ' an' : ''}" id="q-zert" aria-label="Zertifikat prüfen"></button></div></div>
        <span class="hinweis" id="q-hinweis"></span>
        <div class="reihe gap8"><button class="knopf rahmen" id="q-test">Verbindung testen</button><button class="knopf primaer" id="q-ok">Speichern</button>
          ${e.quelle.tokenGesetzt ? '<button class="knopf rahmen rot rechtsb" id="q-weg">Token löschen</button>' : ''}</div>
      </section>

      <section class="panel"><h2><span class="dot ${S.waage.verbunden ? 'an' : e.waage.art === 'aus' ? '' : 'aus'}"></span>Waage</h2>
        <div class="seg" id="w-art">${WAAGE_ARTEN.map(([id, n]) => `<button data-art="${id}" class="${e.waage.art === id ? 'an' : ''}">${n}</button>`).join('')}</div>
        <div class="raster2" id="w-adr"><div class="feld"><label>Adresse der Waage</label><input id="w-adresse" value="${esc(e.waage.adresse)}" placeholder="filamentwaage.local"></div>
          <div class="feld"><label>Port</label><input id="w-port" type="number" value="${esc(e.waage.port)}"></div></div>
        <span class="hinweis" id="w-hinweis"></span>
        <div class="raster3"><div class="feld"><label>Leere Spule allgemein</label><input id="w-leer" type="number" min="0" max="1000" value="${esc(e.waage.leerspule_g)}"></div>
          <div class="feld"><label>Bambu Lab</label><input id="w-leer-b" type="number" min="0" max="1000" value="${esc(e.waage.leer_bambu_g)}"></div>
          <div class="feld"><label>Bambu HT (grau)</label><input id="w-leer-ht" type="number" min="0" max="1000" value="${esc(e.waage.leer_bambu_ht_g)}"></div></div>
        <span class="hinweis">Gilt, wenn die Sorte kein eigenes Leergewicht hat und beim Wiegen keine leere Spule gewählt ist. Bambu HT: PA, PAHT, PPA, PPS, PC, PET-CF.</span>
        <div class="feld"><label>Prüfgewicht zum Kalibrieren (g)</label><input id="w-kalg" type="number" value="1000" style="max-width:160px"></div>
        <div class="reihe gap8"><button class="knopf primaer" id="w-ok">Speichern</button><button class="knopf rahmen" id="w-tara2">Tara</button><button class="knopf rahmen" id="w-kal">Kalibrieren</button></div>
      </section>

      <section class="panel"><h2>Leere Spulen</h2>
        <span class="hinweis">${S.leer.ausSL ? 'Die Liste kommt aus SchichtLohn und gilt für alle Waagen. Neue Spulen legst du beim Wiegen an (Chip „Leerspule“ → Leere Spule wiegen).'
          : 'Ohne SchichtLohn liegt die Liste auf diesem Mac. Neue Spulen legst du beim Wiegen an (Chip „Leerspule“ → Leere Spule wiegen).'}</span>
        <div class="info-liste">${leerListe().map((x) => `<div class="info-zeile"><span>${esc(x.name)}</span><span>${gramm(x.g)}</span></div>`).join('')}</div>
        <span class="sub12">${Object.keys(S.leer.je || {}).length} NFC-Chips mit gemerkter Spule</span>
      </section>

      <section class="panel"><h2>Etiketten</h2>
        <div class="feld"><label>Druckbrücke (Integration m20_druckbruecke in Home Assistant)</label><input id="p-bruecke" value="${esc(e.etikett.bruecke)}"></div>
        <div class="feld"><label>Adresse für den QR-Code</label><input id="p-qr" value="${esc(e.etikett.qr_basis || '')}" placeholder="${esc(S.quelle.art === 'schichtlohn' ? e.quelle.url : 'z. B. https://schichtlohn.tail293912.ts.net')}"></div>
        <div class="raster2"><div class="feld"><label>Dichte (1–15)</label><input id="p-dichte" type="number" min="1" max="15" value="${esc(e.etikett.dichte)}"></div></div>
        <span class="hinweis">Der QR-Code öffnet die Rolle in SchichtLohn (/app/?rolle=…). Leer lassen = Adresse des SchichtLohn-Servers von oben.
          Für unterwegs die Tailscale-Adresse eintragen.</span>
        <div class="reihe gap8"><button class="knopf primaer" id="p-ok">Speichern</button><button class="knopf rahmen" id="p-test">Drucker suchen</button></div>
      </section>

      <section class="panel"><h2>Demo und Info</h2>
        <div class="e-zeile"><span class="wachsen">Demo-Modus mit Beispieldaten<br><span class="sub12">Ohne Adresse läuft die App immer im Demo-Modus.</span></span><button class="schalter${e.demo ? ' an' : ''}" id="i-demo" aria-label="Demo-Modus"></button></div>
        <div class="info-liste">
          <div class="info-zeile"><span>Version</span><span>${esc(S.version)}</span></div>
          <div class="info-zeile"><span>Lager</span><span>${S.sorten.length} Sorten${S.demo ? ' (Beispiel)' : ` aus ${esc(S.quelle.name)}`}</span></div>
          <div class="info-zeile"><span>Drucker</span><span>${S.drucker.length}</span></div>
        </div>
        <span class="hinweis">Teil des Projekts bambu-scale. Aufbau angelehnt an Tiger Studio Manager (TigerTag-Projekt, MIT) – eigene App, nicht mit TigerTag verbunden.</span>
      </section></div>`;

    const quelleHinweis = () => {
      const art = $('#q-art .an')?.dataset.art;
      const sl = art === 'schichtlohn';
      $('#q-token-label').textContent = sl ? 'Schlüssel (meist leer lassen)' : 'Langlebiges Zugriffstoken';
      if (!e.quelle.tokenGesetzt) $('#q-token').placeholder = sl ? 'im Heimnetz nicht nötig' : 'HA → Profil → Sicherheit → Langlebige Zugriffstokens';
      $('#q-hinweis').innerHTML = sl
        ? 'Der SchichtLohn-Server auf dem NUC (Port 8093) ist die Hauptdatenbank – genau wie für die Waage. Er liefert Lager, Leerspulen und AMS-Belegung. Von unterwegs geht die Tailscale-Adresse.'
        : 'Home Assistant mit dem Lager <code>todo.filament</code> („Ernsthaft gelagert“). AMS-Slots lassen sich dann auch eintragen, wenn die Bambu-Lab-Integration läuft.';
    };
    quelleHinweis();
    $('#q-art').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-art]'); if (!b) return;
      $$('#q-art button').forEach((x) => x.classList.toggle('an', x === b));
      const url = $('#q-url').value.trim();
      if (!url || Object.values(QUELLE_STD).includes(url)) $('#q-url').value = QUELLE_STD[b.dataset.art];
      quelleHinweis();
    });
    const artHinweis = () => {
      const art = $('#w-art .an')?.dataset.art;
      $('#w-adr').classList.toggle('versteckt', art === 'demo' || art === 'aus');
      $('#w-hinweis').innerHTML = art === 'wlan'
        ? 'Sensorplatine (<code>filamentwaage.local</code>, Port 80), SC01 Plus ohne Sensorplatine (Port 80) oder Pi/Pad 7 (Port 8080). Die Waage bleibt dabei ganz normal bedienbar. Der SC01 Plus ohne Sensorplatine lässt nur zwei Zuhörer zu – einer ist SchichtLohn.'
        : art === 'tcp' ? 'Direkt zur Sensorplatine (Port 4711) – nur für Platinen ohne WLAN-Oberfläche.'
          : art === 'demo' ? 'Beispielszenen ohne Hardware.' : 'Ohne Waage – Lager, Drucker und Etiketten gehen trotzdem.';
    };
    artHinweis();
    $('#w-art').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-art]'); if (!b) return;
      $$('#w-art button').forEach((x) => x.classList.toggle('an', x === b));
      if (b.dataset.art === 'wlan' && Number($('#w-port').value) === 4711) $('#w-port').value = 80;
      if (b.dataset.art === 'tcp') $('#w-port').value = 4711;
      artHinweis();
    });
    $('#q-zert').onclick = (ev) => ev.currentTarget.classList.toggle('an');
    $('#i-demo').onclick = async (ev) => {
      ev.currentTarget.classList.toggle('an');
      await this.speichern({ demo: ev.currentTarget.classList.contains('an') }, 'Gespeichert');
    };
    const qDaten = () => ({ art: $('#q-art .an').dataset.art, url: $('#q-url').value.trim().replace(/\/+$/, ''),
      todo: $('#q-todo').value.trim() || 'todo.filament', zertifikatPruefen: $('#q-zert').classList.contains('an') });
    $('#q-test').onclick = () => aktion(() => window.fl.quelle_testen({ ...qDaten(), token: $('#q-token').value.trim() }));
    $('#q-ok').onclick = () => {
      const t = $('#q-token').value.trim();
      const q = qDaten();
      this.speichern({ quelle: q, demo: false, ...(t ? { token: t } : {}) }, `${q.art === 'schichtlohn' ? 'SchichtLohn' : 'Home Assistant'} gespeichert`);
    };
    if ($('#q-weg')) $('#q-weg').onclick = async () => {
      if (await bestaetigen('Token löschen?', 'Mit Home Assistant läuft die App ohne Token im Demo-Modus.', 'Löschen', true)) this.speichern({ token: '' }, 'Token gelöscht');
    };
    $('#w-ok').onclick = () => this.speichern({ waage: { art: $('#w-art .an').dataset.art, adresse: $('#w-adresse').value.trim() || 'filamentwaage.local',
      port: Number($('#w-port').value) || 80, leerspule_g: Math.max(0, Number($('#w-leer').value) || 250),
      leer_bambu_g: Math.max(0, Number($('#w-leer-b').value) || 250), leer_bambu_ht_g: Math.max(0, Number($('#w-leer-ht').value) || 216) } }, 'Waage gespeichert');
    $('#w-tara2').onclick = () => aktion(() => window.fl.waage_tara(), false);
    $('#w-kal').onclick = async () => {
      const g = Number($('#w-kalg').value) || 1000;
      if (await bestaetigen('Kalibrieren', `Teller leer? Dann zuerst <b>Tara</b>. Jetzt genau <b>${g} g</b> auflegen und bestätigen.`, 'Kalibrieren')) aktion(() => window.fl.waage_kal({ g }), `Kalibriere mit ${g} g …`);
    };
    $('#p-ok').onclick = async () => {
      await this.speichern({ etikett: { ...e.etikett, bruecke: $('#p-bruecke').value.trim().replace(/\/+$/, ''), qr_basis: $('#p-qr').value.trim(),
        dichte: Math.max(1, Math.min(15, Number($('#p-dichte').value) || 10)) } }, 'Gespeichert');
      E.drucker = null;
    };
    $('#p-test').onclick = async () => {
      await druckerLaden();
      if (E.druckerFehler) toast(E.druckerFehler, true);
      else toast(E.drucker.length ? `Gefunden: ${E.drucker.map((d) => d.name).join(', ')}` : 'Druckbrücke erreichbar, aber kein Drucker eingerichtet', !E.drucker.length);
    };
  },
  async speichern(teil, text) {
    const e = await aktion(() => window.fl.einst_speichern(teil), text);
    if (!e) return;
    S.einst = e;
    const st = await window.fl.app_start();
    S.demo = st.demo;
    S.quelle = st.quelle;
    neuZeichnen();
    this.zeichnen($('#seite'));
  },
  aktualisieren() { /* Eingaben nicht überschreiben – Status steht in der Seitenleiste */ },
};
