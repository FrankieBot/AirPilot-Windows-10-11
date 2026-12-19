'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('airpilot', {
  info: () => ipcRenderer.invoke('app:info'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (patch) => ipcRenderer.invoke('config:set', patch),
  checkSession: (provider) => ipcRenderer.invoke('session:check', provider),
  send: (messages) => ipcRenderer.invoke('chat:send', { messages }),
  abort: () => ipcRenderer.invoke('chat:abort')
});
