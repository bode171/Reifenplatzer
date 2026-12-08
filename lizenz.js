// TAGGO – Lizenzprüfung (läuft im Hauptprozess, offline)
// Ein Key sieht so aus: RP1.<Daten>.<Signatur>
//   Daten    = Base64url von JSON { n: Name, e: Ablaufdatum "JJJJ-MM-TT", i: Ausstellungsdatum, id, d: Geräte-Code }
//   Mit d gilt der Key nur auf dem Gerät mit diesem Geräte-Code (ein Key pro Gerät).
//   Ältere Keys ohne d (vor Version 1.6 ausgestellt) gelten weiter ohne Gerätebindung.
//   Signatur = Ed25519-Signatur über den Daten-Teil, erstellt mit dem privaten Schlüssel (nur beim Hersteller)
// Hier steckt nur der öffentliche Schlüssel: damit lassen sich Keys prüfen, aber keine neuen erstellen.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const PUBLIC_KEY = crypto.createPublicKey(`-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAW7PTeL1zSeoLimWZof3TVKhOa7x7rl/Zpzxti6sj4N8=
-----END PUBLIC KEY-----`);

const DAY = 24 * 3600 * 1000;
const CLOCK_TOLERANCE = 2 * DAY;   // so weit darf die Uhr zurückgehen (Zeitzonen, Sommerzeit, Reisen)

// ---------- Geräte-Code ----------
// Aus einer festen Kennung des Computers (Windows: MachineGuid, Mac: Hardware-UUID) wird ein kurzer
// Code wie "K7QM-2XRA" berechnet. Er ändert sich nicht durch Updates oder Neuinstallation von TAGGO.
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';   // Crockford: ohne I, L, O, U (Verwechslungsgefahr)

function machineId(dataDir) {
  try {
    if (process.platform === 'win32') {
      const out = execSync('reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid', { encoding: 'utf8', windowsHide: true, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
      const m = out.match(/MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]{20,})/);
      if (m) return 'win:' + m[1].toLowerCase();
    } else if (process.platform === 'darwin') {
      const out = execSync('ioreg -rd1 -c IOPlatformExpertDevice', { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
      const m = out.match(/"IOPlatformUUID"\s*=\s*"([0-9A-Fa-f-]{20,})"/);
      if (m) return 'mac:' + m[1].toLowerCase();
    } else {
      const id = fs.readFileSync('/etc/machine-id', 'utf8').trim();
      if (id) return 'linux:' + id;
    }
  } catch (e) { /* Rückfall unten */ }
  // Rückfall: einmal zufällig erzeugen und merken
  const f = path.join(dataDir || '.', '.geraet');
  try { const id = fs.readFileSync(f, 'utf8').trim(); if (id) return 'rnd:' + id; } catch (e) { /* neu */ }
  const id = crypto.randomBytes(16).toString('hex');
  try { fs.writeFileSync(f, id, 'utf8'); } catch (e) { /* egal */ }
  return 'rnd:' + id;
}

function deviceCode(dataDir) {
  const h = crypto.createHash('sha256').update('TAGGO-Geraet|' + machineId(dataDir)).digest();
  let bits = 0, val = 0, out = '';
  for (let i = 0; out.length < 8; ) {
    if (bits < 5) { val = (val << 8) | h[i++]; bits += 8; }
    out += B32[(val >> (bits - 5)) & 31];
    bits -= 5;
  }
  return out.slice(0, 4) + '-' + out.slice(4);
}

// Eingetippten Code vereinheitlichen (Groß-/Kleinschreibung egal, Strich und Leerzeichen egal, O statt 0 usw.)
function normDeviceCode(s) {
  const c = String(s || '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (c.length !== 8 || [...c].some((ch) => !B32.includes(ch))) return null;
  return c.slice(0, 4) + '-' + c.slice(4);
}

function b64urlDecode(s) {
  return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

// Prüft nur Echtheit und Format eines Keys (ohne Datum)
function decodeKey(key) {
  const clean = String(key || '').replace(/\s+/g, '');
  const parts = clean.split('.');
  if (parts.length !== 3 || parts[0] !== 'RP1') return { ok: false, reason: 'Das ist kein gültiger TAGGO-Key.' };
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
  return { ok: true, key: clean, name: data.n || '', expiresText: data.e, expires, id: data.id || '', device: data.d || '' };
}

function createLicense(dataDir) {
  const file = path.join(dataDir, 'lizenz.json');
  const clockFile = path.join(dataDir, '.rp-uhr');
  let myDevice = null;
  const device = () => (myDevice = myDevice || deviceCode(dataDir));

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
    if (d.device && normDeviceCode(d.device) !== device()) {
      return { ...d, ok: false, wrongDevice: true, reason: `Dieser Key gehört zu einem anderen Gerät (${d.device}). Der Geräte-Code dieses Geräts ist ${device()}. Bitte beim Hersteller einen Key für dieses Gerät anfordern.` };
    }
    const daysLeft = Math.floor((d.expires - now) / DAY);
    if (now > d.expires) return { ...d, ok: false, expired: true, daysLeft, reason: `Die Lizenz ist am ${fmtDate(d.expiresText)} abgelaufen. Bitte einen neuen Key eingeben.` };
    const seen = lastSeen();
    if (seen && now < seen - CLOCK_TOLERANCE) return { ...d, ok: false, clock: true, reason: 'Das Datum des Computers stimmt nicht (es wurde zurückgestellt). Bitte Datum und Uhrzeit des Computers richtig einstellen.' };
    return { ...d, ok: true, daysLeft };
  }

  return {
    deviceCode: device,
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

module.exports = { createLicense, decodeKey, fmtDate, deviceCode, normDeviceCode };
