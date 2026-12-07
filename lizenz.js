// Reifenplatzer – Lizenzprüfung (läuft im Hauptprozess, offline)
// Ein Key sieht so aus: RP1.<Daten>.<Signatur>
//   Daten    = Base64url von JSON { n: Name, e: Ablaufdatum "JJJJ-MM-TT", i: Ausstellungsdatum, id }
//   Signatur = Ed25519-Signatur über den Daten-Teil, erstellt mit dem privaten Schlüssel (nur beim Hersteller)
// Hier steckt nur der öffentliche Schlüssel: damit lassen sich Keys prüfen, aber keine neuen erstellen.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PUBLIC_KEY = crypto.createPublicKey(`-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAW7PTeL1zSeoLimWZof3TVKhOa7x7rl/Zpzxti6sj4N8=
-----END PUBLIC KEY-----`);

const DAY = 24 * 3600 * 1000;
const CLOCK_TOLERANCE = 2 * DAY;   // so weit darf die Uhr zurückgehen (Zeitzonen, Sommerzeit, Reisen)

function b64urlDecode(s) {
  return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

// Prüft nur Echtheit und Format eines Keys (ohne Datum)
function decodeKey(key) {
  const clean = String(key || '').replace(/\s+/g, '');
  const parts = clean.split('.');
  if (parts.length !== 3 || parts[0] !== 'RP1') return { ok: false, reason: 'Das ist kein gültiger Reifenplatzer-Key.' };
  let data;
  try {
    const sig = b64urlDecode(parts[2]);
    if (!crypto.verify(null, Buffer.from(parts[1], 'utf8'), PUBLIC_KEY, sig)) return { ok: false, reason: 'Der Key ist ungültig oder wurde verändert.' };
    data = JSON.parse(b64urlDecode(parts[1]).toString('utf8'));
  } catch (e) {
    return { ok: false, reason: 'Der Key ist ungültig oder unvollständig kopiert.' };
  }
  if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data.e || '')) return { ok: false, reason: 'Der Key ist beschädigt.' };
  // gilt bis einschließlich Ablauftag (23:59:59 Ortszeit)
  const [y, m, d] = data.e.split('-').map(Number);
  const expires = new Date(y, m - 1, d, 23, 59, 59).getTime();
  return { ok: true, key: clean, name: data.n || '', expiresText: data.e, expires, id: data.id || '' };
}

function createLicense(dataDir) {
  const file = path.join(dataDir, 'lizenz.json');
  const clockFile = path.join(dataDir, '.rp-uhr');

  const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
  const lastSeen = () => Math.max((readJson(file) || {}).lastSeen || 0, (readJson(clockFile) || {}).t || 0);
  const remember = (t) => {
    const cur = readJson(file) || {};
    cur.lastSeen = Math.max(cur.lastSeen || 0, t);
    try { fs.writeFileSync(file, JSON.stringify(cur, null, 2), 'utf8'); } catch (e) { /* egal */ }
    try { fs.writeFileSync(clockFile, JSON.stringify({ t: cur.lastSeen }), 'utf8'); } catch (e) { /* egal */ }
  };

  function check(key, now = Date.now()) {
    const d = decodeKey(key);
    if (!d.ok) return d;
    const daysLeft = Math.floor((d.expires - now) / DAY);
    if (now > d.expires) return { ...d, ok: false, expired: true, daysLeft, reason: `Die Lizenz ist am ${fmtDate(d.expiresText)} abgelaufen. Bitte einen neuen Key eingeben.` };
    const seen = lastSeen();
    if (seen && now < seen - CLOCK_TOLERANCE) return { ...d, ok: false, clock: true, reason: 'Das Datum des Computers stimmt nicht (es wurde zurückgestellt). Bitte Datum und Uhrzeit von Windows richtig einstellen.' };
    return { ...d, ok: true, daysLeft };
  }

  return {
    // aktueller Stand der gespeicherten Lizenz
    status() {
      const saved = readJson(file);
      if (!saved || !saved.key) return { ok: false, none: true, reason: 'Bitte einen Lizenz-Key eingeben.' };
      const r = check(saved.key);
      if (r.ok) remember(Date.now());
      return r;
    },
    // neuen Key prüfen und speichern
    activate(key) {
      const r = check(key);
      if (!r.ok) return r;
      const cur = readJson(file) || {};
      cur.key = r.key;
      cur.activated = new Date().toISOString();
      fs.writeFileSync(file, JSON.stringify(cur, null, 2), 'utf8');
      remember(Date.now());
      return r;
    }
  };
}

function fmtDate(iso) {
  const [y, m, d] = String(iso).split('-');
  return `${d}.${m}.${y}`;
}

module.exports = { createLicense, decodeKey, fmtDate };
