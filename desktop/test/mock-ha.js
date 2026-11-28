'use strict';
/** Nachgebaute Gegenstelle (REST wie Home Assistant bzw. SchichtLohn-Server) für Tests – ohne Fremdpakete. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

function starten({ token = 'geheim', sl = false } = {}) {
  const roh = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'testdaten', 'todo_filament.json'), 'utf8'));
  const items = roh.service_response['todo.filament'].items.map((x) => ({ ...x }));
  const ams = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'testdaten', 'ams_vorlage.json'), 'utf8'));
  const leer = { leerspulen: [{ name: 'Marswork Mehrwegspule', g: 200 }], je_tag: {} };
  const aufrufe = [];
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const antwort = (code, d) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(d === undefined ? '' : JSON.stringify(d)); };
      if (req.headers.authorization !== `Bearer ${token}`) return antwort(401, { message: 'Unauthorized' });
      let d = {};
      try { d = JSON.parse(body || '{}'); } catch { return antwort(400, { message: 'kein JSON' }); }
      aufrufe.push({ pfad: req.url, d });
      if (req.url === '/api/services/todo/get_items?return_response') {
        if (d.entity_id !== 'todo.filament') return antwort(400, { message: `Entity ${d.entity_id} gibt es nicht` });
        return antwort(200, { changed_states: [], service_response: { 'todo.filament': { items } } });
      }
      if (req.url === '/api/services/todo/update_item') {
        const it = items.find((x) => x.uid === d.item);
        if (!it) return antwort(500, { message: 'Unable to find to-do list item' });
        it.description = d.description;
        return antwort(200, []);
      }
      if (req.url === '/api/template') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end(JSON.stringify(ams)); }
      if (req.url === '/api/leerspulen' && sl) {
        if (d.neu) leer.leerspulen.push(d.neu);
        if (d.tag) { if (d.tag.name) leer.je_tag[d.tag.uid] = d.tag.name; else delete leer.je_tag[d.tag.uid]; }
        return antwort(200, leer);
      }
      if (req.url.startsWith('/api/services/')) return antwort(200, []);
      return antwort(404, { message: 'nicht gefunden' });
    });
  });
  return new Promise((ja) => srv.listen(0, '127.0.0.1', () => ja({ url: `http://127.0.0.1:${srv.address().port}`, items, aufrufe, schliessen: () => srv.close() })));
}

module.exports = { starten };
