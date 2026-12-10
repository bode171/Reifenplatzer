// TAGGO-Keygen – Lizenz-Keys erzeugen (nur für den Hersteller, wird NICHT mit TAGGO ausgeliefert)
// Start: Lizenz-erstellen.bat oder Verknüpfung "TAGGO-Keygen" auf dem Desktop.
// Der private Schlüssel liegt im Lizenz-Ordner (Standard: Dokumente\Reifenplatzer-Lizenz), NIE im Code-Ordner.
'use strict';

const { app, BrowserWindow, ipcMain, dialog, clipboard, shell, Menu } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const L = require('../../lizenz');

app.setName('TAGGO-Keygen');
const CONFIG = () => path.join(app.getPath('userData'), 'einstellungen.json');
const KEYFILE = 'privater-schluessel.pem';
const DB = 'lizenzen.json';
const CSV = 'ausgestellte-lizenzen.csv';

let win = null;
let folder = null;
let priv = null;

const readJson = (f, fb) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return fb; } };
function writeJson(f, obj) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(f + '.tmp', f);
}

function defaultFolder() {
  return process.env.RP_LIZENZ_ORDNER || path.join(app.getPath('documents'), 'Reifenplatzer-Lizenz');
}
function loadFolder() {
  folder = readJson(CONFIG(), {}).ordner || defaultFolder();
  priv = null;
  try { priv = crypto.createPrivateKey(fs.readFileSync(path.join(folder, KEYFILE))); } catch (e) { priv = null; }
  if (priv) migrateCsv();
}
function setFolder(dir) {
  writeJson(CONFIG(), { ...readJson(CONFIG(), {}), ordner: dir });
  loadFolder();
}

// ---------- Liste der Lizenzen ----------
const dbFile = () => path.join(folder, DB);
const loadDb = () => readJson(dbFile(), []);

// Früher gab es nur die CSV-Datei: einmalig in die Liste übernehmen
function migrateCsv() {
  if (fs.existsSync(dbFile())) return;
  const rows = [];
  try {
    const lines = fs.readFileSync(path.join(folder, CSV), 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter(Boolean);
    for (const line of lines.slice(1)) {
      const [name, until, issued, , key, device] = line.split(';');
      if (!key) continue;
      rows.push({ name, device: device || '', until: until || '', issued: issued || '', key, format: 1 });
    }
  } catch (e) { /* keine alte Liste */ }
  writeJson(dbFile(), rows);
}

function writeCsv(rows, file) {
  const esc = (v) => String(v == null ? '' : v).replace(/[;\r\n]/g, ' ');
  const head = 'Name;Geräte-ID;Ausgestellt;Gültig bis;Status;Key';
  const body = rows.map((r) => [r.name, r.device || 'ohne Gerät', r.issued, r.until || 'unbegrenzt', statusOf(r), r.key].map(esc).join(';'));
  fs.writeFileSync(file, '﻿' + [head, ...body].join('\r\n') + '\r\n', 'utf8');
}

function statusOf(r) {
  if (!r.until) return 'aktiv';
  const [y, m, d] = r.until.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59).getTime() < Date.now() ? 'abgelaufen' : 'aktiv';
}

function state() {
  return { folder, hasKey: !!priv, rows: priv ? loadDb().map((r) => ({ ...r, status: statusOf(r) })) : [] };
}

// ---------- Fenster ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1100, height: 760, minWidth: 860, minHeight: 560,
    backgroundColor: '#0e1014', title: 'TAGGO-Keygen',
    icon: path.join(__dirname, '..', '..', 'src', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
  } else {
    Menu.setApplicationMenu(null);
  }
  win.loadFile(path.join(__dirname, 'index.html'));
}

ipcMain.handle('kg:state', () => state());

ipcMain.handle('kg:checkDevice', (e, text) => {
  const problem = L.deviceCodeProblem(text);
  return problem ? { ok: false, text: problem } : { ok: true, text: L.normDeviceCode(text) };
});

ipcMain.handle('kg:issue', (e, { name, device, mode, until }) => {
  if (!priv) return { ok: false, text: 'Der private Schlüssel fehlt.' };
  name = String(name || '').trim();
  if (!name) return { ok: false, text: 'Bitte einen Namen eingeben.' };
  const problem = L.deviceCodeProblem(device);
  if (problem) return { ok: false, text: problem };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let end = null;
  if (mode === 'year') { end = new Date(today); end.setFullYear(end.getFullYear() + 1); }
  if (mode === 'date') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(until || '');
    if (!m) return { ok: false, text: 'Bitte ein Ablaufdatum wählen.' };
    end = new Date(+m[1], +m[2] - 1, +m[3]);
    if (end < today) return { ok: false, text: 'Das Ablaufdatum liegt in der Vergangenheit.' };
  }
  const key = L.makeKeyV2(priv, { name, device, until: end, issued: today });
  const check = L.decodeKey(key);
  if (!check.ok) return { ok: false, text: 'Der Key lässt sich nicht prüfen – passt der Schlüssel zu TAGGO?' };
  const row = { name, device: check.device, issued: check.issuedText, until: check.expiresText, key, format: 2 };
  const rows = loadDb();
  rows.push(row);
  writeJson(dbFile(), rows);
  try { writeCsv(rows, path.join(folder, CSV)); } catch (e) { /* CSV ist in Excel geöffnet – egal, die Liste ist gespeichert */ }
  clipboard.writeText(key);
  return { ok: true, row: { ...row, status: statusOf(row) } };
});

ipcMain.handle('kg:copy', (e, text) => { clipboard.writeText(String(text || '')); return true; });

ipcMain.handle('kg:csv', async () => {
  const r = await dialog.showSaveDialog(win, { title: 'Als CSV exportieren', defaultPath: path.join(app.getPath('documents'), 'TAGGO-Lizenzen.csv'), filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (r.canceled || !r.filePath) return null;
  writeCsv(loadDb(), r.filePath);
  return r.filePath;
});

ipcMain.handle('kg:backup', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Ordner für die Sicherung wählen (z. B. USB-Stick)', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const target = path.join(r.filePaths[0], 'TAGGO-Lizenz-Sicherung');
  fs.mkdirSync(target, { recursive: true });
  for (const f of [KEYFILE, DB, CSV, 'oeffentlicher-schluessel.pem']) {
    if (fs.existsSync(path.join(folder, f))) fs.copyFileSync(path.join(folder, f), path.join(target, f));
  }
  return target;
});

// Sicherung (privater-schluessel.pem) laden: in den Lizenz-Ordner kopieren
ipcMain.handle('kg:loadBackup', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Sicherung laden: privater-schluessel.pem auswählen', filters: [{ name: 'Schlüssel', extensions: ['pem'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return state();
  const src = r.filePaths[0];
  try { crypto.createPrivateKey(fs.readFileSync(src)); } catch (e) { return { ...state(), error: 'In dieser Datei ist kein gültiger Schlüssel.' }; }
  fs.mkdirSync(folder, { recursive: true });
  const dir = path.dirname(src);
  if (path.resolve(dir) !== path.resolve(folder)) {
    fs.copyFileSync(src, path.join(folder, KEYFILE));
    for (const f of [DB, CSV]) {
      if (fs.existsSync(path.join(dir, f)) && !fs.existsSync(path.join(folder, f))) fs.copyFileSync(path.join(dir, f), path.join(folder, f));
    }
  }
  loadFolder();
  return state();
});

ipcMain.handle('kg:chooseFolder', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Lizenz-Ordner wählen (dort liegt privater-schluessel.pem)', defaultPath: folder, properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return state();
  const dir = r.filePaths[0];
  if (!fs.existsSync(path.join(dir, KEYFILE))) return { ...state(), error: `In diesem Ordner liegt keine Datei „${KEYFILE}“.` };
  setFolder(dir);
  return state();
});

ipcMain.handle('kg:openFolder', () => { shell.openPath(folder); return true; });

app.whenReady().then(() => { loadFolder(); createWindow(); });
app.on('window-all-closed', () => app.quit());
