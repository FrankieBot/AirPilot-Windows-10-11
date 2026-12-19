'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('airpilot', {
  choose: (mode) => ipcRenderer.invoke('launcher:choose', mode)
});
