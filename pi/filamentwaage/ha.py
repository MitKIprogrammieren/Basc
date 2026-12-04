"""Home Assistant über die REST-API (nur Standardbibliothek)."""
from __future__ import annotations

import json
import re
import ssl
import urllib.error
import urllib.request

from . import modell


class HaFehler(Exception):
    pass


class HaClient:
    def __init__(self, url, token, todo, zertifikat_pruefen=True, timeout=10):
        self.url = url.rstrip("/")
        self.spule_bambu = ""  # Spulenart für helle Bambu-Spulen aus den SchichtLohn-Einstellungen
        self.token = token
        self.todo = todo
        self.timeout = timeout
        self.ssl = None
        if self.url.startswith("https://") and not zertifikat_pruefen:
            self.ssl = ssl.create_default_context()
            self.ssl.check_hostname = False
            self.ssl.verify_mode = ssl.CERT_NONE

    def _post(self, pfad, daten):
        req = urllib.request.Request(
            self.url + pfad,
            data=json.dumps(daten).encode(),
            headers={"Authorization": f"Bearer {self.token}", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout, context=self.ssl) as r:
                return json.loads(r.read().decode() or "null")
        except urllib.error.HTTPError as e:
            if e.code == 401:
                raise HaFehler("Token abgelehnt (401)") from e
            raise HaFehler(f"Home Assistant meldet {e.code}") from e
        except (urllib.error.URLError, OSError) as e:
            raise HaFehler(f"Home Assistant nicht erreichbar ({getattr(e, 'reason', e)})") from e

    def lager_laden(self):
        antwort = self._post("/api/services/todo/get_items?return_response", {"entity_id": self.todo})
        try:
            return modell.lager_aus_antwort(antwort, self.todo)
        except (ValueError, AttributeError) as e:
            raise HaFehler(f"Antwort nicht lesbar – gibt es {self.todo}?") from e

    def leerspulen(self, neu=None, tag=None):
        """Leerspulen zur Auswahl beim Wiegen – gibt es nur beim SchichtLohn-Server (Home Assistant kennt sie nicht).
        Mit neu={"name": …, "g": …} wird eine Spule dort gespeichert, mit tag={"uid": …, "name": …} die Spule
        zu einem NFC-Chip gemerkt. Liefert (Liste, {Chip-Nummer: Spulenname})."""
        rumpf = {}
        if neu:
            rumpf["neu"] = neu
        if tag:
            rumpf["tag"] = tag
        antwort = self._post("/api/leerspulen", rumpf)
        liste = (antwort or {}).get("leerspulen") if isinstance(antwort, dict) else None
        if not isinstance(liste, list):
            raise HaFehler("Leerspulen-Liste nicht lesbar")
        je = antwort.get("je_tag") if isinstance(antwort.get("je_tag"), dict) else {}
        sb = antwort.get("spule_bambu")
        self.spule_bambu = sb if isinstance(sb, str) and re.fullmatch(r"[a-z_]{0,20}", sb) else ""
        return ([{"name": str(x.get("name", ""))[:40], "g": int(x.get("g") or 0)} for x in liste
                 if isinstance(x, dict) and x.get("name") and 0 < int(x.get("g") or 0) < 1500],
                {str(k).upper(): str(v) for k, v in je.items() if k and v})

    def bambu_chip(self, tag, bambu):
        """Rolle mit Bambu-Lab-Chip beim SchichtLohn-Server anlegen oder einer vorhandenen Sorte zuordnen.
        Home Assistant kennt das nicht (404). Liefert den Antworttext des Servers."""
        antwort = self._post("/api/bambu_chip", {"tag": tag, "bambu": bambu})
        return str((antwort or {}).get("text") or "") if isinstance(antwort, dict) else ""

    def einkauf_merken(self, uid, an=True):
        """SchichtLohn-Server: Sorte auf die Einkaufsliste setzen (an=False: wieder davon nehmen)."""
        antwort = self._post("/api/einkauf_merken", {"uid": uid, "an": bool(an)})
        return antwort.get("text", "") if isinstance(antwort, dict) else ""

    def beschreibung_setzen(self, item_uid, beschreibung):
        self._post("/api/services/todo/update_item",
                   {"entity_id": self.todo, "item": item_uid, "description": beschreibung})

    def vorlage(self, template):
        """Rendert ein Template in Home Assistant; die Vorlagen hier geben JSON aus."""
        return self._post("/api/template", {"template": template})

    def verbrauch(self):
        """Einträge der Verbrauchsliste von „Ernsthaft gelagert“ (todo.filament_verbrauch)."""
        liste = self.todo + "_verbrauch"
        return liste, self._post("/api/services/todo/get_items?return_response", {"entity_id": liste})
