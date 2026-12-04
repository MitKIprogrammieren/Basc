#!/usr/bin/env python3
"""Spulen-Zeichnung aus SchichtLohn übernehmen: schneidet den Spulen-Teil aus app/index.html des
SchichtLohn-Repos und legt ihn als pi/filamentwaage/web/slspule.js ab (gleiche Spulen wie im SL-Lager).

Aufruf: python3 tools/slspule_uebernehmen.py /pfad/zu/schichtlohn/app/index.html
"""
import pathlib
import sys

KOPF = '''/* Filamentspule aus SchichtLohn (app/index.html), übernommen für die Waage – gleiche Zeichnung wie im SL-Lager.
   Erzeugt mit tools/slspule_uebernehmen.py, nicht von Hand ändern. */
(() => {
const S = { get cfg() { return window.SL_SPULE_CFG || {}; } };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function leerspuleArt(n) { n = String(n || "").toLowerCase(); return /polymaker|panchroma|pappe/.test(n) ? "pappe" : /bambu/.test(n) ? (/ht|grau|dunkel/.test(n) ? "bambu_dunkel" : ((S.cfg || {}).spuleBambu || "bambu_weiss")) : /marswork/.test(n) ? "marswork" : /sunlu/.test(n) ? "lochplatte" : /tinmorry/.test(n) ? "schlitz" : /filaxix/.test(n) ? "zweifarbig" : ""; }
'''
FUSS = '''
window.slSpule = spool;
window.slSpulenArt = spMarkeArt;
window.slSpuleDefs = SP_DEFS_ALT + FXDEFS + NEUDEFS;  // für Spulen als Bild (app.js: spuleBild)
})();
'''


def main():
    quelle = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "../schichtlohn/app/index.html")
    t = quelle.read_text(encoding="utf-8")
    a = t.index("const FXDEFS=")
    e = t.index("const SORTS=", a)
    code = t[a:e].rstrip() + "\n"
    # Druckerstatus gibt es an der Waage nicht: keine Spule „druckt gerade“
    code = code[:code.index("let _spA=")] + "function spoolAktiv(){return new Set()}\n" + code[code.index("function spoolInfo("):]
    ziel = pathlib.Path(__file__).resolve().parent.parent / "pi" / "filamentwaage" / "web" / "slspule.js"
    ziel.write_text(KOPF + code + FUSS, encoding="utf-8")
    print(f"{ziel} geschrieben ({ziel.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
