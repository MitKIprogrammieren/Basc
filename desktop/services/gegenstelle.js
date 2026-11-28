'use strict';
/**
 * Gegenstelle für das Lager: SchichtLohn-Server (Port 8093) oder Home Assistant – beide über dieselbe REST-API,
 * genau wie die Waage (pi/filamentwaage/ha.py): todo.get_items, todo.update_item, /api/template (AMS),
 * /api/leerspulen (nur SchichtLohn).
 */
const http = require('node:http');
const https = require('node:https');

class Fehler extends Error {
  constructor(text, code = 0) { super(text); this.code = code; }
}

const istSchichtLohn = (url) => /:8093(\/|$)|schichtlohn/i.test(url || '');

class Gegenstelle {
  constructor({ url = '', token = '', todo = 'todo.filament', zertifikatPruefen = true, timeoutMs = 12000 } = {}) {
    this.url = String(url || '').trim().replace(/\/+$/, '');
    this.sl = istSchichtLohn(this.url);
    // SchichtLohn nimmt im Heimnetz jeden Schlüssel – die Waage schickt "schichtlohn"
    this.token = token || (this.sl ? 'schichtlohn' : '');
    this.todo = todo || 'todo.filament';
    this.zertifikatPruefen = zertifikatPruefen;
    this.timeoutMs = timeoutMs;
  }

  get name() { return this.sl ? 'SchichtLohn' : 'Home Assistant'; }

  anfrage(pfad, daten, methode = 'POST') {
    if (!this.url) return Promise.reject(new Fehler(`Keine Adresse für ${this.name} eingetragen`));
    let u;
    try { u = new URL(this.url + pfad); } catch { return Promise.reject(new Fehler('Adresse ungültig')); }
    const body = daten === undefined ? null : Buffer.from(JSON.stringify(daten));
    const modul = u.protocol === 'https:' ? https : http;
    return new Promise((ja, nein) => {
      const req = modul.request(u, {
        method: methode,
        headers: {
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json', 'Content-Length': body.length } : {}),
        },
        rejectUnauthorized: this.zertifikatPruefen,
        timeout: this.timeoutMs,
      }, (res) => {
        const teile = [];
        res.on('data', (c) => teile.push(c));
        res.on('end', () => {
          const text = Buffer.concat(teile).toString('utf8');
          if (res.statusCode === 401 || res.statusCode === 403) return nein(new Fehler(`${this.name}: Zugriff abgelehnt (${res.statusCode}) – Token prüfen`, res.statusCode));
          if (res.statusCode >= 400) {
            let t = '';
            try { t = JSON.parse(text).message || ''; } catch { t = text.slice(0, 120); }
            return nein(new Fehler(`${this.name} meldet ${res.statusCode}${t ? `: ${t}` : ''}`, res.statusCode));
          }
          if (!text.trim()) return ja(null);
          try { ja(JSON.parse(text)); } catch { ja(text); }
        });
      });
      req.on('timeout', () => req.destroy(new Fehler(`${this.name} antwortet nicht`)));
      req.on('error', (e) => nein(e instanceof Fehler ? e : new Fehler(`${this.name} nicht erreichbar (${e.code || e.message})`)));
      if (body) req.write(body);
      req.end();
    });
  }

  async todoItems(entity = this.todo) {
    const a = await this.anfrage('/api/services/todo/get_items?return_response', { entity_id: entity });
    const items = a?.service_response?.[entity]?.items ?? a?.[entity]?.items;
    if (!Array.isArray(items)) throw new Fehler(`Antwort nicht lesbar – gibt es ${entity}?`);
    return items;
  }

  beschreibungSetzen(uid, beschreibung) {
    return this.anfrage('/api/services/todo/update_item', { entity_id: this.todo, item: uid, description: beschreibung });
  }

  /** Leerspulen zur Auswahl beim Wiegen (nur SchichtLohn). rumpf: {} | {neu:{name,g}} | {tag:{uid,name}} */
  async leerspulen(rumpf = {}) {
    const a = await this.anfrage('/api/leerspulen', rumpf);
    if (!a || !Array.isArray(a.leerspulen)) throw new Fehler('Leerspulen-Liste nicht lesbar');
    const liste = a.leerspulen
      .filter((x) => x && x.name && Number(x.g) > 0 && Number(x.g) < 1500)
      .map((x) => ({ name: String(x.name).slice(0, 40), g: Math.trunc(Number(x.g)) }));
    const je = {};
    if (a.je_tag && typeof a.je_tag === 'object') for (const [k, v] of Object.entries(a.je_tag)) if (k && v) je[String(k).toUpperCase()] = String(v);
    return { liste, je };
  }

  /** Rendert ein Template (Home Assistant oder SchichtLohn); die Vorlagen hier geben JSON aus. */
  async vorlage(template) {
    const a = await this.anfrage('/api/template', { template });
    return typeof a === 'string' ? JSON.parse(a) : a;
  }

  dienst(domain, service, daten) { return this.anfrage(`/api/services/${domain}/${service}`, daten); }
}

module.exports = { Gegenstelle, Fehler, istSchichtLohn };
