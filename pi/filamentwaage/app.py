"""FilamentLager-Waage auf dem Raspberry Pi: Dienst mit Web-Oberfläche.

Start:  python3 -m filamentwaage [config.toml]
Die Oberfläche läuft unter http://localhost:8080 im Chromium-Kiosk auf dem TFT50.
Nur Standardbibliothek plus pyserial (USB/NFC) bzw. lgpio (HX711 am Pi).
"""
from __future__ import annotations

import json
import logging
import mimetypes
import os
import re
import queue
import sys
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

try:
    import tomllib
except ModuleNotFoundError:  # Python < 3.11 (z. B. Debian 11 auf dem BTT CB1)
    try:
        import tomli as tomllib
    except ModuleNotFoundError:
        tomllib = None

from . import modell, pi_system
from .etiketten import EtikettDienst
from .ha import HaClient, HaFehler
from .sensoren import SensorDemo, SensorGpio, SensorUsb, SensorWlan

def _version():
    """Die Version der Waage, dieselbe Nummer wie die Firmware der Sensorplatine.

    install.sh legt sie als Datei VERSION neben das Paket; im Repo steht sie in
    firmware/sensor-s3zero/include/config.h.
    """
    hier = os.path.dirname(os.path.abspath(__file__))
    for pfad in (os.path.join(hier, "..", "VERSION"),
                 os.path.join(hier, "..", "..", "firmware", "sensor-s3zero", "include", "config.h")):
        try:
            with open(pfad, encoding="utf-8") as f:
                text = f.read()
        except OSError:
            continue
        m = re.search(r'FW_VERSION\s+"([^"]+)"', text) or re.match(r"\s*([0-9][0-9.]*\S*)", text)
        if m:
            return m.group(1)
    return "?"


VERSION = _version()
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
log = logging.getLogger("waage")

STANDARD = {
    "home_assistant": {"url": "http://homeassistant.local:8123", "token": "", "todo": "todo.filament",
                       "zertifikat_pruefen": True},
    "sensor": {"art": "usb", "usb_port": "/dev/ttyACM0", "wlan_adresse": "filamentwaage.local", "wlan_port": 4711, "hx711_dout": 23, "hx711_sck": 24,
               "nfc_links": "/dev/ttyAMA3", "nfc_rechts": "/dev/ttyAMA4",
               "kalibrierung": "/var/lib/filamentwaage/kalibrierung.json"},
    "waage": {"leerspule_g": 250, "lager_neu_laden_s": 60},
    "server": {"adresse": "127.0.0.1", "port": 8080},
    "etikett": {"verbindung": "ble", "adresse": "", "bruecke": "", "qr": "", "kanal": 1, "kopf_px": 384, "dichte": 10,
                "format": "expanded", "ordner": "/var/lib/filamentwaage", "datei": ""},
}


def config_laden(pfad):
    cfg = json.loads(json.dumps(STANDARD))
    if pfad and os.path.exists(pfad):
        if tomllib is None:
            raise SystemExit("Python 3.11 oder neuer nötig – oder Paket python3-tomli installieren")
        with open(pfad, "rb") as f:
            eigene = tomllib.load(f)
        for abschnitt, werte in eigene.items():
            cfg.setdefault(abschnitt, {}).update(werte)
    return cfg


class Anwendung:
    def __init__(self, cfg, pfad=None):
        self.cfg = cfg
        self.pfad = pfad
        ha = cfg["home_assistant"]
        self.ha = HaClient(ha["url"], ha["token"], ha["todo"], ha.get("zertifikat_pruefen", True))
        s = cfg["sensor"]
        art = s["art"]
        if art == "gpio":
            self.sensor = SensorGpio(s["hx711_dout"], s["hx711_sck"], s.get("nfc_links"), s.get("nfc_rechts"),
                                     s["kalibrierung"])
        elif art == "demo":
            self.sensor = SensorDemo()
        elif art == "wlan":
            self.sensor = SensorWlan(s["wlan_adresse"], s["wlan_port"])
        else:
            self.sensor = SensorUsb(s["usb_port"])
        self.sensor.rueckmeldung = lambda ok, text: self.meldung(text, ok)
        self.demo_ohne_ha = art == "demo" and not ha["token"]

        self.lock = threading.Lock()
        self.sorten: list[modell.Sorte] = []
        self.lager_version = 0
        self.leerspulen: list[dict] = []  # Auswahl beim Wiegen, kommt vom SchichtLohn-Server
        self.leerspulen_tag: dict = {}    # gemerkte Leerspule je NFC-Chip {UID: Name}
        self.spule_bambu = ""             # helle Bambu-Spule wie in SchichtLohn eingestellt (bambu_weiss/bambu_klar)
        self.ha_ok = False
        self.meldungen = deque(maxlen=20)
        self.meldung_id = 0
        self.auftraege: queue.Queue = queue.Queue()
        self.etikett = EtikettDienst(cfg["etikett"], self.meldung)
        self.einst = pi_system.Einstellungen(self.etikett.ordner, cfg["waage"]["leerspule_g"])
        self.ams_cache = {"drucker": [], "abbuchungen": []}
        self.ams_abbuchung = False

    # ------------------------------------------------------------ Meldungen
    def meldung(self, text, ok=True):
        with self.lock:
            self.meldung_id += 1
            self.meldungen.append({"id": self.meldung_id, "text": text, "fehler": not ok})

    # ------------------------------------------------------------ Lager
    def _lager_setzen(self, sorten):
        with self.lock:
            self.sorten = sorten
            self.lager_version += 1
            self.ha_ok = True

    def _laden(self):
        if self.demo_ohne_ha:
            hier = os.path.dirname(os.path.abspath(__file__))
            kandidaten = [os.path.join(hier, "..", "testdaten", "todo_filament.json"),        # /opt/filamentwaage
                          os.path.join(hier, "..", "..", "testdaten", "todo_filament.json")]  # Repository
            pfad = next((k for k in kandidaten if os.path.exists(k)), kandidaten[-1])
            with open(pfad, encoding="utf-8") as f:
                self._lager_setzen(modell.lager_aus_antwort(json.load(f), "todo.filament"))
            return
        self._lager_setzen(self.ha.lager_laden())
        try:
            liste, je = self.ha.leerspulen()
        except HaFehler:
            liste, je = None, None  # Home Assistant statt SchichtLohn: die Oberfläche nimmt ihre Standardliste
        sb = getattr(self.ha, "spule_bambu", "") if liste is not None else self.spule_bambu
        if liste is not None and (liste != self.leerspulen or je != self.leerspulen_tag or sb != self.spule_bambu):
            with self.lock:
                self.leerspulen, self.leerspulen_tag, self.spule_bambu = liste, je, sb
                self.lager_version += 1

    def _aendern(self, sorte_uid, funktion):
        if self.demo_ohne_ha:
            with self.lock:
                s = modell.finde_uid(self.sorten, sorte_uid)
            if not s:
                raise HaFehler("Sorte nicht mehr im Lager")
            a = funktion(s.beschreibung)
            if a.geaendert:
                with self.lock:
                    neu = [modell.sorte_aus_eintrag(x.uid, x.summary, a.beschreibung) if x.uid == sorte_uid else x
                           for x in self.sorten]
                self._lager_setzen(neu)
            return a.meldung
        frisch = self.ha.lager_laden()
        s = modell.finde_uid(frisch, sorte_uid)
        if not s:
            raise HaFehler("Sorte nicht mehr im Lager")
        a = funktion(s.beschreibung)
        if a.geaendert:
            self.ha.beschreibung_setzen(sorte_uid, a.beschreibung)
        return a.meldung

    def auftrag(self, art, **daten):
        self.auftraege.put((art, daten))

    def _arbeiter(self):
        while True:
            art, d = self.auftraege.get()
            try:
                text = ""
                if art == "rest":
                    text = self._aendern(d["sorte"], lambda b: modell.gewogen_merken(modell.rest_speichern(b, int(d["netto"]), d.get("tag", ""), d.get("ziel")), int(d["netto"])))
                elif art == "spulen":
                    text = self._aendern(d["sorte"], lambda b: modell.spulen_aendern(b, int(d["delta"])))
                elif art == "feld":
                    text = self._aendern(d["sorte"], lambda b: modell.feld_setzen(b, d["feld"], d.get("wert", "")))
                elif art == "einkauf":
                    if self.demo_ohne_ha:
                        raise HaFehler("Einkaufsliste geht nur mit dem SchichtLohn-Server")
                    try:
                        text = self.ha.einkauf_merken(d["sorte"], d.get("an", True)) or "Auf die Einkaufsliste gesetzt"
                    except HaFehler as e:
                        if "404" in str(e):
                            raise HaFehler("Einkaufsliste geht nur mit dem SchichtLohn-Server (ab 3.40)") from e
                        raise
                elif art == "zuordnen":
                    tag = d["tag"]
                    with self.lock:
                        andere = [s.uid for s in self.sorten if tag in s.nfc and s.uid != d["sorte"]]
                    for uid in andere:
                        self._aendern(uid, lambda b: modell.tag_entfernen(b, tag))
                    text = self._aendern(d["sorte"], lambda b: modell.tag_zuordnen(b, tag))
                elif art == "bambu":
                    if self.demo_ohne_ha:
                        raise HaFehler("Anlegen aus dem Chip geht nur mit dem SchichtLohn-Server")
                    try:
                        text = self.ha.bambu_chip(d["tag"], d["bambu"]) or "Rolle angelegt"
                    except HaFehler as e:
                        if "404" in str(e):
                            raise HaFehler("Anlegen aus dem Chip geht nur mit dem SchichtLohn-Server") from e
                        raise
                if art == "leerspule":
                    if self.demo_ohne_ha:
                        raise HaFehler("Leerspulen speichern geht nur mit dem SchichtLohn-Server")
                    if d.get("tag"):
                        liste, je = self.ha.leerspulen(tag={"uid": d["tag"], "name": d["name"]})
                        text = ""
                    else:
                        liste, je = self.ha.leerspulen({"name": d["name"], "g": int(d["g"])})
                        text = f"{d['name']} ({int(d['g'])} g) gespeichert"
                    with self.lock:
                        self.leerspulen, self.leerspulen_tag = liste, je
                        self.lager_version += 1
                elif art == "laden":
                    if not (self.demo_ohne_ha and self.sorten):
                        self._laden()
                elif not self.demo_ohne_ha:
                    self._laden()
                if text:
                    self.meldung(text)
            except HaFehler as e:
                with self.lock:
                    war_ok = self.ha_ok
                    self.ha_ok = False
                # beim regelmäßigen Laden nur den ersten Ausfall melden
                if art != "laden" or war_ok or self.lager_version == 0:
                    self.meldung(str(e), ok=False)
            except Exception as e:  # noqa: BLE001 – Dienst soll weiterlaufen
                log.exception("Auftrag %s fehlgeschlagen", art)
                self.meldung(f"Fehler: {e}", ok=False)

    def _zyklisch_laden(self):
        while True:
            self.auftrag("laden")
            time.sleep(max(10, int(self.cfg["waage"]["lager_neu_laden_s"])))

    def start(self):
        self.sensor.start()
        threading.Thread(target=self._arbeiter, daemon=True, name="ha").start()
        threading.Thread(target=self._zyklisch_laden, daemon=True, name="laden").start()
        self.etikett.start()

    def etikett_einstellungen(self):
        with self.lock:
            hersteller = sorted({s.hersteller for s in self.sorten if s.hersteller}, key=str.lower)
        w = self.etikett.einstellungen(hersteller)
        w["hersteller"] = hersteller
        ha = self.cfg["home_assistant"]
        w["lager_url"] = f"{ha['url'].rstrip('/')}/todo?entity_id={ha['todo']}"
        return w

    # ------------------------------------------------------------ Zustand für die Oberfläche
    def zustand(self):
        w = self.sensor.wert()
        with self.lock:
            return {
                "brutto_g": w.gramm, "stabil": w.stabil, "kalibriert": w.kalibriert,
                "tag_l": w.tag_l, "tag_r": w.tag_r, "sensor_ok": w.verbunden,
                "ha_ok": self.ha_ok, "lager_version": self.lager_version,
                "uhrzeit": time.strftime("%H:%M"), "leer_standard_g": int(self.einst.werte.get("leerspule_g", 250)),
                "version": VERSION, "ip": _ip(), "netz": _netz(), "drucker": self.etikett.stand(),
            }

    # ------------------------------------------------------------ Einstellungen, WLAN, HA, AMS
    def einstellungen(self):
        e = self.einst.alle()
        e["abbuchung_aktiv"] = self.ams_abbuchung
        e["wlan"] = pi_system.wlan_status()
        ha = self.cfg["home_assistant"]
        tok = ha.get("token") or ""
        e["ha"] = {"url": ha["url"], "todo": ha["todo"], "token_gesetzt": bool(tok), "token_ende": tok[-4:] if len(tok) > 4 else ""}
        e["update"] = False
        return e

    def ha_werte(self, d):
        ha = dict(self.cfg["home_assistant"])
        for k in ("url", "todo", "token"):
            v = str(d.get(k) or "").strip()
            if v:
                ha[k] = v.rstrip("/") if k == "url" else v
        return ha

    def ha_testen(self, ha):
        def lauf():
            try:
                n = len(HaClient(ha["url"], ha["token"], ha["todo"], ha.get("zertifikat_pruefen", True)).lager_laden())
                self.meldung(f"Verbindung klappt – {n} Sorten im Lager")
            except HaFehler as e:
                self.meldung(str(e), ok=False)
        threading.Thread(target=lauf, daemon=True).start()

    def ha_speichern(self, ha):
        self.cfg["home_assistant"].update(ha)
        if self.pfad and os.path.exists(self.pfad):
            pi_system.toml_setzen(self.pfad, "home_assistant", {"url": ha["url"], "todo": ha["todo"], "token": ha["token"]})
        self.ha = HaClient(ha["url"], ha["token"], ha["todo"], ha.get("zertifikat_pruefen", True))
        self.demo_ohne_ha = self.cfg["sensor"]["art"] == "demo" and not ha["token"]
        self.auftrag("laden")

    def ams(self):
        if self.demo_ohne_ha:
            return self.ams_cache
        try:
            a = pi_system.ams_aufbereiten(self.ha.vorlage(pi_system.AMS_VORLAGE))
            self.ams_abbuchung = a.pop("abbuchung_aktiv", False)
            try:
                liste, antwort = self.ha.verbrauch()
                a["abbuchungen"] = pi_system.abbuchungen(antwort, liste)
            except HaFehler:
                a["abbuchungen"] = []
            self.ams_cache = a
        except (HaFehler, ValueError, TypeError, KeyError) as e:
            log.warning("AMS nicht lesbar: %s", e)
        return self.ams_cache

    def system(self, aktion):
        if aktion in ("neustart", "werk"):
            if aktion == "werk":
                self.einst.zuruecksetzen()
                try:
                    os.remove(self.etikett.zustand_pfad)
                except OSError:
                    pass
            self.meldung("Waage startet neu …")
            # systemd startet den Dienst wieder (Restart=always), die Oberfläche verbindet sich neu
            threading.Timer(0.8, lambda: os._exit(0)).start()
        elif aktion == "update":
            self.meldung("Update am Pi: cd ~/bambu-scale && git pull && cd pi && ./install.sh --wlan")

    def lager(self):
        with self.lock:
            return {"version": self.lager_version, "sorten": [s.als_dict() for s in self.sorten], "leerspulen": list(self.leerspulen),
                    "leerspulen_tag": dict(self.leerspulen_tag), "spule_bambu": self.spule_bambu}


_IP = {"t": 0, "ip": ""}


_NETZ = {"t": 0, "art": ""}


def _netz():
    if time.monotonic() - _NETZ["t"] > 30:
        _NETZ["art"] = pi_system.netz_art()
        _NETZ["t"] = time.monotonic()
    return _NETZ["art"]


def _ip():
    if time.monotonic() - _IP["t"] > 30:
        import socket

        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(("10.255.255.255", 1))
                _IP["ip"] = s.getsockname()[0]
        except OSError:
            _IP["ip"] = ""
        _IP["t"] = time.monotonic()
    return _IP["ip"]


def handler_fuer(app: Anwendung):
    class Handler(BaseHTTPRequestHandler):
        server_version = "FilamentWaage/" + VERSION

        def log_message(self, fmt, *args):
            log.debug(fmt, *args)

        def _json(self, daten, code=200):
            body = json.dumps(daten, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _datei(self, pfad):
            voll = os.path.realpath(os.path.join(WEB, pfad))
            if not voll.startswith(os.path.realpath(WEB) + os.sep) or not os.path.isfile(voll):
                self.send_error(404)
                return
            typ = mimetypes.guess_type(voll)[0] or "application/octet-stream"
            with open(voll, "rb") as f:
                body = f.read()
            self.send_response(200)
            self.send_header("Content-Type", typ + ("; charset=utf-8" if typ.startswith("text/") or typ.endswith("javascript") else ""))
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            pfad = urlparse(self.path).path
            if pfad in ("/", "/index.html"):
                return self._datei("index.html")
            if pfad.startswith("/static/"):
                return self._datei(pfad[len("/static/"):])
            if pfad == "/api/zustand":
                return self._json(app.zustand())
            if pfad == "/api/lager":
                return self._json(app.lager())
            if pfad == "/api/ereignisse":
                return self._ereignisse()
            if pfad == "/api/etikett/einstellungen":
                return self._json(app.etikett_einstellungen())
            if pfad == "/api/einstellungen":
                return self._json(app.einstellungen())
            if pfad == "/api/ams":
                return self._json(app.ams())
            if pfad == "/api/wlan/netze":
                return self._json(pi_system.wlan_netze())
            if pfad == "/api/system/info":
                return self._json(pi_system.system_info(app))
            if pfad == "/api/diagnose":
                return self._json({"version": VERSION, "zustand": app.zustand(), "ha_url": app.cfg["home_assistant"]["url"],
                                   "sensor": app.cfg["sensor"]["art"], "netz": _netz()})
            if pfad == "/api/etikett/suchen":
                try:
                    return self._json({"ok": True, "geraete": app.etikett.suchen()})
                except Exception as e:  # noqa: BLE001
                    return self._json({"ok": False, "text": str(e), "geraete": []})
            if pfad == "/api/hersteller_bild":
                name = parse_qs(urlparse(self.path).query).get("name", [""])[0]
                bild = app.etikett.bild_pfad(name)
                if not bild:
                    return self.send_error(404)
                with open(bild, "rb") as f:
                    body = f.read()
                self.send_response(200)
                self.send_header("Content-Type", mimetypes.guess_type(bild)[0] or "application/octet-stream")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-cache")
                self.end_headers()
                self.wfile.write(body)
                return
            self.send_error(404)

        def _ereignisse(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            with app.lock:
                gesehen = app.meldung_id
            try:
                while True:
                    self.wfile.write(f"event: zustand\ndata: {json.dumps(app.zustand())}\n\n".encode())
                    with app.lock:
                        neu = [m for m in app.meldungen if m["id"] > gesehen]
                    for m in neu:
                        self.wfile.write(f"event: meldung\ndata: {json.dumps(m, ensure_ascii=False)}\n\n".encode())
                        gesehen = m["id"]
                    self.wfile.flush()
                    time.sleep(0.15)
            except (BrokenPipeError, ConnectionResetError):
                return

        def do_POST(self):
            pfad = urlparse(self.path).path
            laenge = int(self.headers.get("Content-Length") or 0)
            if pfad == "/api/hersteller_bild":
                name = parse_qs(urlparse(self.path).query).get("name", [""])[0]
                if laenge > 4 * 1024 * 1024:
                    return self._json({"ok": False, "text": "Bild ist größer als 4 MB"}, 413)
                try:
                    app.etikett.bild_speichern(name, self.rfile.read(laenge))
                except ValueError as e:
                    return self._json({"ok": False, "text": str(e)}, 400)
                return self._json({"ok": True, "text": f"Bild für {name} gespeichert"})
            try:
                d = json.loads(self.rfile.read(laenge) or b"{}")
            except ValueError:
                return self._json({"ok": False, "fehler": "JSON ungültig"}, 400)
            w = app.sensor.wert()
            if pfad == "/api/tara":
                app.sensor.tara()
            elif pfad == "/api/kalibrieren":
                app.sensor.kalibrieren(int(d.get("g", 1000)))
                app.meldung(f"Kalibriere mit {int(d.get('g', 1000))} g …")
            elif pfad == "/api/rest":
                if not w.stabil:
                    app.meldung("Gewicht noch unruhig – kurz warten", ok=False)
                    return self._json({"ok": False})
                app.meldung("Speichere …")
                ziel = d.get("ziel")
                app.auftrag("rest", sorte=d["sorte"], netto=int(d["netto"]), tag=d.get("tag", ""),
                            ziel=int(ziel) if isinstance(ziel, (int, float)) else None)
            elif pfad == "/api/zuordnen":
                app.meldung("Ordne Tag zu …")
                app.auftrag("zuordnen", sorte=d["sorte"], tag=d["tag"])
            elif pfad == "/api/bambu_anlegen":
                if not d.get("tag") or not isinstance(d.get("bambu"), dict):
                    return self._json({"ok": False, "text": "Chip-Daten fehlen"}, 400)
                app.meldung("Lege Rolle aus dem Chip an …")
                app.auftrag("bambu", tag=str(d["tag"]).upper()[:32], bambu=d["bambu"])
            elif pfad == "/api/spulen":
                app.auftrag("spulen", sorte=d["sorte"], delta=int(d["delta"]))
            elif pfad == "/api/einkauf":
                app.auftrag("einkauf", sorte=str(d.get("sorte", "")), an=d.get("an", True) is not False)
            elif pfad == "/api/feld":
                app.auftrag("feld", sorte=d["sorte"], feld=str(d.get("feld", "")), wert=str(d.get("wert", "")))
            elif pfad == "/api/leerspule" and d.get("tag"):
                # Leerspule zu diesem NFC-Chip merken (name "" = wieder automatisch)
                app.auftrag("leerspule", tag=str(d["tag"]).upper()[:32], name=str(d.get("name", "")).strip()[:40], g=0)
            elif pfad == "/api/leerspule":
                name, g = str(d.get("name", "")).strip()[:40], int(d.get("g") or 0)
                if not name or not 0 < g < 1500:
                    return self._json({"ok": False, "text": "Name und Gewicht (1–1499 g) angeben"}, 400)
                app.meldung("Speichere Leerspule …")
                app.auftrag("leerspule", name=name, g=g)
            elif pfad == "/api/etikett/drucken":
                try:
                    app.etikett.drucken(d)
                except (KeyError, ValueError, TypeError) as e:
                    return self._json({"ok": False, "text": f"Etikett ungültig ({e})"}, 400)
            elif pfad == "/api/etikett/einstellungen":
                app.etikett.setzen(d)
                return self._json(app.etikett_einstellungen())
            elif pfad == "/api/hersteller_bild/loeschen":
                app.etikett.bild_loeschen(str(d.get("name", "")))
                return self._json({"ok": True, "text": "Bild entfernt"})
            elif pfad == "/api/einstellungen":
                app.einst.setzen(d)
                return self._json(app.einstellungen())
            elif pfad == "/api/wlan":
                ssid, pw = str(d.get("ssid", "")), str(d.get("passwort", ""))
                if not ssid or len(ssid) > 32 or len(pw) > 63:
                    return self._json({"ok": False, "text": "WLAN-Name oder Passwort ungültig"})
                ok, text = pi_system.wlan_verbinden(ssid, pw)
                return self._json({"ok": ok, "text": text})
            elif pfad in ("/api/ha", "/api/ha/test"):
                ha = app.ha_werte(d)
                if not re.match(r"^https?://", ha["url"]):
                    return self._json({"ok": False, "text": "Adresse muss mit http:// oder https:// beginnen"})
                if pfad == "/api/ha/test":
                    app.ha_testen(ha)
                    return self._json({"ok": True, "text": "Teste Verbindung …"})
                try:
                    app.ha_speichern(ha)
                except OSError as e:
                    return self._json({"ok": False, "text": f"Nicht gespeichert: {e}"})
                return self._json({"ok": True, "text": "Gespeichert – lade Lager …" if ha["token"] else "Gespeichert – es fehlt noch das Token"})
            elif pfad == "/api/system":
                app.system(str(d.get("aktion", "")))
            elif pfad == "/api/etikett/trennen":
                app.etikett.setzen({"adresse": "", "name": ""})
                return self._json({"ok": True, "text": "Drucker entfernt – über „Drucker suchen“ neu einrichten"})
            elif pfad == "/api/neu_laden":
                app.meldung("Lade Lager …")
                app.auftrag("laden")
            else:
                return self.send_error(404)
            return self._json({"ok": True}, 202)

    return Handler


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s: %(message)s")
    pfad = argv[0] if argv else os.environ.get("FILAMENTWAAGE_CONFIG", "/etc/filamentwaage/config.toml")
    cfg = config_laden(pfad)
    if not cfg["home_assistant"]["token"] and cfg["sensor"]["art"] != "demo":
        log.warning("Kein Home-Assistant-Token in %s – Lager bleibt leer", pfad)
    app = Anwendung(cfg, pfad)
    app.start()
    srv = ThreadingHTTPServer((cfg["server"]["adresse"], int(cfg["server"]["port"])), handler_fuer(app))
    srv.daemon_threads = True
    log.info("Oberfläche: http://%s:%s", cfg["server"]["adresse"], cfg["server"]["port"])
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
