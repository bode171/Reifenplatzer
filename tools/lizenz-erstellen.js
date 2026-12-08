// TAGGO – Lizenz-Keys erstellen (nur für den Hersteller, wird NICHT mit dem Programm ausgeliefert)
// Braucht den privaten Schlüssel. Er liegt NICHT im Code-Ordner, sondern standardmäßig in
//   Dokumente\Reifenplatzer-Lizenz\privater-schluessel.pem
// (anderer Ort: Umgebungsvariable RP_LIZENZ_ORDNER setzen).
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { execSync } = require('child_process');
const { decodeKey, normDeviceCode } = require('../lizenz');

const DIR = process.env.RP_LIZENZ_ORDNER || path.join(os.homedir(), 'Documents', 'Reifenplatzer-Lizenz');
const PRIV = path.join(DIR, 'privater-schluessel.pem');
const LOG = path.join(DIR, 'ausgestellte-lizenzen.csv');

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function parseDate(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) { const d = new Date(+m[3], +m[2] - 1, +m[1]); if (d.getDate() === +m[1]) return d; }
  m = s.match(/^(\d{1,3})\s*m/i);                       // z. B. "12m" = 12 Monate
  if (m) { const d = new Date(); d.setMonth(d.getMonth() + +m[1]); return d; }
  m = s.match(/^(\d{1,4})\s*t/i);                       // z. B. "30t" = 30 Tage
  if (m) { const d = new Date(); d.setDate(d.getDate() + +m[1]); return d; }
  return null;
}

function makeKey(name, expires, device) {
  const priv = crypto.createPrivateKey(fs.readFileSync(PRIV));
  const data = { n: name, e: iso(expires), i: iso(new Date()), id: crypto.randomBytes(4).toString('hex'), d: device };
  const payload = b64url(JSON.stringify(data));
  const sig = crypto.sign(null, Buffer.from(payload, 'utf8'), priv);
  return { key: `RP1.${payload}.${b64url(sig)}`, data };
}

async function main() {
  if (!fs.existsSync(PRIV)) {
    console.log('\n  Der private Schlüssel wurde nicht gefunden:\n  ' + PRIV + '\n');
    console.log('  Ohne diese Datei können keine Keys erstellt werden.');
    console.log('  Bitte die Sicherungskopie (USB-Stick) in diesen Ordner zurückkopieren.\n');
    process.exitCode = 1;
    return;
  }
  // Direktaufruf ohne Fragen: node lizenz-erstellen.js "Name" 30.06.2027 K7QM-2XR0
  let [name, until, devArg] = process.argv.slice(2);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((r) => rl.question(q, r));
  console.log('\n  ===== TAGGO: Lizenz-Key erstellen =====\n');
  while (!name || !name.trim()) name = await ask('  Für wen ist der Key (Name / Verein)? ');
  let date = parseDate(until);
  while (!date) {
    const a = await ask('  Gültig bis (z. B. 30.06.2027, oder 12m = 12 Monate, 30t = 30 Tage)? ');
    date = parseDate(a);
    if (!date) console.log('  Das Datum habe ich nicht verstanden.');
  }
  let device = normDeviceCode(devArg);
  while (!device) {
    const a = await ask('  Geräte-Code des Kunden (steht in TAGGO auf der Lizenz-Seite, z. B. K7QM-2XR0)? ');
    device = normDeviceCode(a);
    if (!device) console.log('  Das ist kein gültiger Geräte-Code (8 Zeichen, z. B. K7QM-2XR0).');
  }
  rl.close();

  const { key, data } = makeKey(name.trim(), date, device);
  const check = decodeKey(key);
  if (!check.ok) { console.log('  FEHLER: Der erstellte Key lässt sich nicht prüfen. Passt der Schlüssel zum Programm?'); process.exitCode = 1; return; }

  // Liste der ausgestellten Keys (eine ältere Liste ohne Spalte "Gerät" bekommt sie dazu)
  const HEAD = '﻿Name;Gültig bis;Ausgestellt;ID;Key;Gerät\r\n';
  if (!fs.existsSync(LOG)) {
    fs.writeFileSync(LOG, HEAD, 'utf8');
  } else {
    const old = fs.readFileSync(LOG, 'utf8');
    const firstLine = old.split(/\r?\n/)[0];
    if (!firstLine.includes(';Gerät')) fs.writeFileSync(LOG, HEAD + old.slice(old.indexOf('\n') + 1), 'utf8');
  }
  fs.appendFileSync(LOG, `${data.n.replace(/;/g, ',')};${data.e};${data.i};${data.id};${key};${data.d}\r\n`, 'utf8');
  try { execSync('clip', { input: key }); } catch (e) { /* kein clip.exe */ }

  const [y, m, d] = data.e.split('-');
  console.log(`\n  Key für:     ${data.n}`);
  console.log(`  Gültig bis:  ${d}.${m}.${y}`);
  console.log(`  Gerät:       ${data.d}  (der Key funktioniert nur auf diesem Gerät)\n`);
  console.log('  ' + key + '\n');
  console.log('  Der Key ist schon in der Zwischenablage (einfach mit Strg + V einfügen, z. B. in eine E-Mail).');
  console.log('  Alle ausgestellten Keys stehen in: ' + LOG + '\n');
}

main().catch((e) => { console.error('  Fehler: ' + e.message); process.exitCode = 1; });
