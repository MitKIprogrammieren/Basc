# FilamentLager Studio – Mac-App

Die Schreibtisch-App zur FilamentLager-Waage – aufgebaut wie Tiger Studio Manager, aber für dein
Lager **„Ernsthaft gelagert“** statt der TigerTag-Cloud. Hauptdatenbank ist der **SchichtLohn-Server** auf dem NUC
(wie für die Waage); Home Assistant geht weiterhin als zweite Quelle.

| Bereich | Was er kann |
|---|---|
| **Wiegen** | Live-Gewicht der WLAN-Waage, Spule am NFC-Tag erkennen, Rest mit einem Klick ins Lager schreiben, neue Tags zuordnen (Vorschlag aus dem AMS), leere Spule wählen – SchichtLohn merkt sie sich je NFC-Chip |
| **Lager** | alle Sorten aus `todo.filament`: Suche, Filter (auch „Trocknen fällig“ und Marke), Hersteller-Logos; Spulen ±, Reste streichen, Leerspulengewicht, Lagerort, „heute getrocknet“, NFC-Tags; Flow, MVS, TD und SchichtLohn-Nummer |
| **Drucker** | AMS-Belegung aller Bambu-Drucker (A1, A1 mini, H2C, H2S, X1C) mit Feuchte je AMS und den letzten Abbuchungen – über SchichtLohn nur lesend |
| **Etiketten** | dieselben Etiketten wie Waage und SchichtLohn (Classic, Kompakt, …) mit QR-Code zur Rolle; Druck über die Druckbrücke in Home Assistant auf M20 Pro, M110 oder M220, oder als PNG |

## Installieren

1. Unter **Actions → FilamentLager Studio (Mac)** den neuesten Lauf öffnen und `FilamentLager-Studio-mac` laden
   (oder unter *Releases*, sobald es einen Tag `studio-v…` gibt).
2. Die `.dmg` für deinen Mac öffnen (`arm64` = Apple Silicon, `x64` = Intel) und die App in *Programme* ziehen.
3. Erster Start: **Rechtsklick auf die App → Öffnen → Öffnen** (die App hat kein Apple-Entwicklerzertifikat).
   Sagt macOS „beschädigt“, einmal im Terminal: `xattr -cr "/Applications/FilamentLager Studio.app"`

## Einrichten

**Lager:** Einstellungen → *SchichtLohn* mit `http://192.168.1.30:8093` (Voreinstellung; unterwegs die Tailscale-Adresse).
Ein Schlüssel ist im Heimnetz nicht nötig. Alternativ *Home Assistant* mit Adresse und langlebigem Zugriffstoken
(liegt verschlüsselt im Schlüsselbund). Ohne Adresse läuft die App im Demo-Modus.

**Waage:** *Waage im WLAN* mit `filamentwaage.local`, Port 80 (Sensorplatine mit WLAN-Oberfläche oder SC01 Plus);
Pi/Pad 7 auf Port 8080. Die Waage bleibt dabei normal bedienbar. Der SC01 Plus ohne Sensorplatine lässt nur zwei
Zuhörer zu – einer davon ist SchichtLohn. *Sensorplatine direkt* (TCP 4711) nur für Platinen ohne WLAN-Oberfläche.
Leergewichte: allgemein 250 g, Bambu 250 g, Bambu HT (grau) 216 g für PA, PAHT, PPA, PPS, PC und PET-CF.

**Drucker:** kommen aus der AMS-Vorlage, die auch die Waage nutzt (SchichtLohn bzw. HA `/api/template`).
Sorte in einen Slot eintragen geht nur über Home Assistant mit laufender Bambu-Lab-Integration – der H2S nimmt mit
neuer Firmware (MQTT-Verschlüsselung) nur im LAN-Modus mit Entwicklermodus Befehle an. Namen und Ausblenden über ⋯.

**Etiketten:** braucht die Integration `m20_druckbruecke` in Home Assistant (Adresse
`http://homeassistant.local:8123/api/m20_druckbruecke`). Die App fragt dort die eingerichteten Drucker ab und schickt
fertige Bilder. Der QR-Code öffnet die Rolle in SchichtLohn (`/app/?rolle=…`). Immer möglich: *Als PNG sichern*.

## Was die App im Lager ändert

Dieselben Felder wie die Waage – `spulen`, `refills` (nur gekürzt), `reste`, `nfc`, `waage`, `leer_g`, `ort`,
`getrocknet` – nach denselben Regeln (siehe [../docs/LAGER.md](../docs/LAGER.md)). Vor jeder Änderung lädt die App den
aktuellen Stand. `services/modell.js` ist die JS-Fassung von `pi/filamentwaage/modell.py`; ein Vergleichstest mit
3000 Zufallsfällen läuft bei jedem `npm test` gegen die Python-Fassung.

## Entwickeln

```bash
cd desktop
npm install
npm start          # App starten
npm run demo       # mit Beispieldaten
npm test           # Datenmodell (gegen modell.py), AMS-Vorlage, SchichtLohn/HA-Anbindung, Waage
npm run vorschau   # Oberfläche im Browser ohne Electron: http://127.0.0.1:5173
npm run build:mac  # .dmg bauen
```

| Datei | Inhalt |
|---|---|
| `main.js` | Hauptprozess: Einstellungen, Lager, Leerspulen, AMS, Waage, Druckbrücke |
| `services/modell.js` | Regeln für todo.filament (wie modell.py, inkl. Druckprofilen) |
| `services/gegenstelle.js` | REST-Anbindung an SchichtLohn oder Home Assistant |
| `services/ams.js` | AMS-Vorlage (wie pi_system.py) und Abbuchungen |
| `services/waage.js` | Waage im WLAN (Ereignisstrom) oder direkt (TCP 4711) |
| `renderer/lib/etikett.js` | Etiketten-Zeichner, gleiche Datei wie in der Waage |
| `renderer/` | Oberfläche (HTML/CSS/JS ohne Framework, Schrift Montserrat) |

Angelehnt an [Tiger Studio Manager](https://github.com/TigerTag-Project/TigerTag-Studio-Manager) (MIT) – eigene, schlanke
App ohne Code daraus und ohne Verbindung zum TigerTag-Projekt; „TigerTag“ ist eine Marke des TigerTag-Projekts.
