'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('liveApi', {
  start: (instruction) => ipcRenderer.invoke('live:start', instruction),
  stop: () => ipcRenderer.invoke('live:stop'),
  clear: () => ipcRenderer.invoke('live:clear'),
  getConfig: () => ipcRenderer.invoke('live:getConfig'),
  setConfig: (patch) => ipcRenderer.invoke('live:setConfig', patch),
  voice: () => ipcRenderer.invoke('live:voice'),
  onEvent: (cb) => ipcRenderer.on('live:event', function (_e, data) { cb(data); })
});
