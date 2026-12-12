// TAGGO – Test der Lizenzprüfung:  node tools/lizenz-test.js
// Wichtigste Regel: Jede neue Version muss ALLE früher ausgestellten Keys weiter annehmen.
// Die Beispiel-Keys hier sind entweder abgelaufen oder an ein Gerät gebunden, das es nicht gibt.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const L = require('../lizenz');

// Format 1 (bis 1.6.0), abgelaufen am 01.12.2026
const OLD_V1 = 'RP1.eyJuIjoiQWx0IFZlcmVpbiIsImUiOiIyMDI2LTEyLTAxIiwiaSI6IjIwMjYtMTItMDciLCJpZCI6IjZlNzMzMzRmIn0.ZQiBrZ2pCR7mGc3rfx5-Kma0wT0PpTFhXPIwoi2TgxVkVYfORumreM1jMFPXiSh-HH2zNRw1zogvpkgjA6lhDw';
// Format 2 (ab 1.7.0) für das Test-Gerät HMY7-9PYZ-BXHD
const DEV = 'HMY7-9PYZ-BXHD';
const V2 = '0944T-P9Q75-85JPJ-2B144-83QS1-7KH6G-K5D5S-Q0TB5-DGG58-SBKEH-KPAWP-3MHT4-7D7F8-1FR9F-FY0Z7-D1DCR-X64DD-TZ1D0-QQ3Z4-7Q531-98C9W-XFHV3-17EQC-9MY4M-CQZFX-WW0YW-8BGN3-FG58E-69PSQ-0NHZX-Q0A81-WTF1W-1G';
const V2_FOREVER = '0944T-P9Q75-85JPJ-2B144-9ZZZ1-7KGYN-BEC9J-PEWK5-DSX78-82MCN-SQ9AR-KDPX7-76Z98-SWA18-058CJ-DP7FJ-NZVN6-H2DAR-8R737-47BK7-W57KN-T84CF-8F9FV-RPT5W-74GRD-RRGHF-JHEJM-QCJTV-772F3-HHX18-M10W2-G';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  ok  ' + name); };

t('alter Key (Format 1) wird erkannt', () => {
  const d = L.decodeKey(OLD_V1);
  assert.ok(d.ok); assert.strictEqual(d.name, 'Alt Verein'); assert.strictEqual(d.expiresText, '2026-12-01');
});
t('alter Key mit Zeilenumbrüchen, Anführungszeichen, Text drumherum', () => {
  const messy = 'Hier dein Key:\n„' + OLD_V1.slice(0, 50) + '\r\n' + OLD_V1.slice(50, 120) + ' ' + OLD_V1.slice(120) + '“ Gruß';
  assert.ok(L.decodeKey(messy).ok);
});
t('alter Key mit langen Strichen (Word/Outlook) statt -', () => {
  assert.ok(L.decodeKey(OLD_V1.replace(/-/g, '–')).ok);
});
t('veränderter alter Key wird abgelehnt', () => {
  assert.ok(!L.decodeKey(OLD_V1.replace('ZQiB', 'ZQiC')).ok);
  assert.ok(!L.decodeKey(OLD_V1.replace('-', '')).ok);   // ein Zeichen fehlt (z. B. von WhatsApp verschluckt)
});
t('neuer Key (Format 2) wird erkannt', () => {
  const d = L.decodeKey(V2);
  assert.ok(d.ok); assert.strictEqual(d.name, 'Beispiel Testgerät'); assert.strictEqual(d.expiresText, '2030-06-30'); assert.strictEqual(d.device, DEV);
});
t('neuer Key: klein geschrieben, Leerzeichen, O statt 0, Text drumherum', () => {
  assert.ok(L.decodeKey(V2.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o')).ok);
  assert.ok(L.decodeKey('Dein Key:\n' + V2.replace(/-/g, '\n') + '\nViel Spaß!').ok);
});
t('neuer Key unbegrenzt', () => {
  const d = L.decodeKey(V2_FOREVER);
  assert.ok(d.ok); assert.strictEqual(d.expiresText, ''); assert.strictEqual(d.expires, Infinity);
});
t('neuer Key mit Tippfehler oder unvollständig wird abgelehnt', () => {
  assert.ok(!L.decodeKey(V2.replace('P9Q75', 'P9Q76')).ok);
  assert.ok(!L.decodeKey(V2.slice(0, -4)).ok);
});
t('Geräte-ID: Prüfzeichen erkennt Tippfehler', () => {
  assert.strictEqual(L.normDeviceCode('hmy7 9pyz bxhd'), DEV);
  assert.strictEqual(L.normDeviceCode('HMY7-9PYZ-BXHE'), null);
  assert.ok(L.deviceCodeProblem('HMY7-9PYZ'));
});

// Lizenz im Programm: Gerät, Ablauf, Sicherung
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taggo-lizenztest-'));
const dataDir = path.join(tmp, 'daten');
const backupDir = path.join(tmp, 'sicherung');
fs.mkdirSync(dataDir);
try {
  const lic = L.createLicense(dataDir, backupDir);
  const mine = lic.deviceCode();
  t('Geräte-ID dieses Computers ist gültig und bleibt gleich', () => {
    assert.strictEqual(L.normDeviceCode(mine), mine);
    assert.strictEqual(L.createLicense(dataDir, backupDir).deviceCode(), mine);
  });
  t('Key für ein anderes Gerät wird abgelehnt', () => {
    if (mine === DEV) return;
    const r = lic.activate(V2);
    assert.ok(!r.ok && r.wrongDevice);
  });
  t('abgelaufener alter Key wird als abgelaufen gemeldet (nicht als ungültig)', () => {
    const r = lic.activate(OLD_V1);
    assert.ok(!r.ok && r.expired);
  });
  const priv = (() => {
    const f = path.join(process.env.RP_LIZENZ_ORDNER || path.join(os.homedir(), 'Documents', 'Reifenplatzer-Lizenz'), 'privater-schluessel.pem');
    try { return require('crypto').createPrivateKey(fs.readFileSync(f)); } catch (e) { return null; }
  })();
  if (priv) {
    t('neuer Key für dieses Gerät: freischalten, Update, Neuinstallation', () => {
      const key = L.makeKeyV2(priv, { name: 'Test', device: mine, until: new Date(Date.now() + 30 * 864e5) });
      assert.ok(lic.activate(key).ok);
      assert.ok(L.createLicense(dataDir, backupDir).status().ok, 'nach Neustart/Update');
      fs.rmSync(dataDir, { recursive: true }); fs.mkdirSync(dataDir);
      assert.ok(L.createLicense(dataDir, backupDir).status().ok, 'nach Deinstallieren (Sicherung)');
      const id = L.keyId(L.decodeKey(key).key);
      assert.ok(L.createLicense(dataDir, backupDir).applyBlocklist([id]).blocked, 'gesperrt');
      assert.ok(L.createLicense(dataDir, backupDir).status().blocked, 'gesperrt nach Neustart');
      assert.ok(!L.createLicense(dataDir, backupDir).activate(key).ok, 'gesperrten Key nicht neu annehmen');
      assert.ok(L.createLicense(dataDir, backupDir).applyBlocklist(['0000000000000000']).ok, 'entsperrt');
    });
  } else {
    console.log('  --  Test mit eigenem Key übersprungen (kein privater Schlüssel auf diesem PC)');
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`\n  ${n} Tests bestanden.`);
