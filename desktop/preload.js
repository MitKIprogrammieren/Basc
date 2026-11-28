'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const aufruf = (kanal) => async (d) => {
  const r = await ipcRenderer.invoke(kanal, d);
  if (!r.ok) throw new Error(r.fehler);
  return r.wert;
};
const KANAELE = [
  'app:start', 'einst:speichern', 'quelle:testen', 'lager:holen', 'lager:neu', 'lager:aendern',
  'leer:holen', 'leer:merken', 'leer:neu',
  'drucker:holen', 'drucker:neu', 'drucker:filament',
  'waage:tara', 'waage:kal', 'waage:holen',
  'logo:holen', 'bruecke:drucker', 'bruecke:drucken', 'bruecke:test', 'etikett:png', 'extern:oeffnen',
];
const api = {};
for (const k of KANAELE) api[k.replace(':', '_')] = aufruf(k);
api.auf = (kanal, fn) => {
  if (!['lager', 'drucker', 'waage', 'meldung', 'quelle-status', 'leerspulen'].includes(kanal)) return;
  ipcRenderer.on(kanal, (_e, d) => fn(d));
};
contextBridge.exposeInMainWorld('fl', api);
