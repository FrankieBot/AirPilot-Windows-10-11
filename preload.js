'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('airpilot', {
  choose: (mode) => ipcRenderer.invoke('launcher:choose', mode),
  updateStatus: () => ipcRenderer.invoke('updates:status'),
  enableUpdates: enabled => ipcRenderer.invoke('updates:enabled', enabled),
  checkUpdates: () => ipcRenderer.invoke('updates:check'),
  onUpdate: callback => ipcRenderer.on('updates:state', (_event, status) => callback(status))
});
