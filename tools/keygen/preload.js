'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('kg', {
  state: call('kg:state'),
  checkDevice: call('kg:checkDevice'),
  issue: call('kg:issue'),
  copy: call('kg:copy'),
  csv: call('kg:csv'),
  backup: call('kg:backup'),
  loadBackup: call('kg:loadBackup'),
  chooseFolder: call('kg:chooseFolder'),
  openFolder: call('kg:openFolder')
});
