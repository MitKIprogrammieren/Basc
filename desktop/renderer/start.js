'use strict';
/* Start: Daten holen, Live-Ereignisse verbinden, erste Seite zeigen */
(async function start() {
  const st = await window.fl.app_start();
  S.einst = st.einst; S.version = st.version; S.demo = st.demo; S.plattform = st.plattform;
  if (st.quelle) S.quelle = st.quelle;
  if (st.plattform === 'darwin') document.body.classList.add('mac');
  const [lager, drucker, waage, leer] = await Promise.all([window.fl.lager_holen(), window.fl.drucker_holen(), window.fl.waage_holen(), window.fl.leer_holen()]);
  const lagerSetzen = (l) => { S.sorten = l.sorten; S.lagerOk = l.ok; S.lagerGrund = l.grund; S.lagerStand = l.stand; S.demo = l.demo; };
  const druckerSetzen = (d) => {
    S.drucker = d.liste || []; S.ausgeblendet = d.ausgeblendet || [];
    S.abbuchungen = d.abbuchungen || []; S.abbuchungAktiv = !!d.abbuchung_aktiv;
    S.steuern = !!d.steuern; S.druckerGrund = d.grund || ''; S.druckerStand = d.stand || 0;
  };
  const logosNachladen = async () => { if (await logosLaden()) neuZeichnen('logos'); };
  lagerSetzen(lager);
  druckerSetzen(drucker);
  S.waage = waage;
  S.leer = leer;

  window.fl.auf('lager', (l) => { lagerSetzen(l); neuZeichnen('lager'); logosNachladen(); });
  window.fl.auf('drucker', (d) => { druckerSetzen(d); neuZeichnen('drucker'); });
  window.fl.auf('waage', (w) => {
    const vorher = S.waage;
    S.waage = w;
    if (vorher.verbunden !== w.verbunden || vorher.tagL !== w.tagL || vorher.tagR !== w.tagR) statusZeichnen();
    if (S.seite === 'wiegen') SEITEN.wiegen.aktualisieren('waage');
  });
  window.fl.auf('leerspulen', (l) => { S.leer = l; if (S.seite === 'wiegen') SEITEN.wiegen.aktualisieren('leer'); });
  window.fl.auf('meldung', (m) => toast(m.text, m.fehler));
  window.fl.auf('quelle-status', (q) => { S.quelle = q; S.demo = q.demo; neuZeichnen('quelle'); });

  zeigen('wiegen');
  statusZeichnen();
  logosNachladen();
})();
