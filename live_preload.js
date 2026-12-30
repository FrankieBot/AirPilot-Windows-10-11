'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('liveApi', {
  start: (instruction, from, heard, turn) => ipcRenderer.invoke('live:start', instruction, from, heard, turn),
  stop: () => ipcRenderer.invoke('live:stop'),
  clear: () => ipcRenderer.invoke('live:clear'),
  getConfig: () => ipcRenderer.invoke('live:getConfig'),
  setConfig: (patch) => ipcRenderer.invoke('live:setConfig', patch),
  voice: () => ipcRenderer.invoke('live:voice'),
  voiceCheck: () => ipcRenderer.invoke('live:voiceCheck'),
  listen: (on) => ipcRenderer.invoke('live:listen', on),
  audio: (bytes, session) => ipcRenderer.invoke('live:audio', bytes, session),
  confirm: (reply) => ipcRenderer.invoke('live:confirm', reply),
  usage: () => ipcRenderer.invoke('live:usage'),
  screens: () => ipcRenderer.invoke('live:screens'),
  onEvent: (cb) => ipcRenderer.on('live:event', function (_e, data) { cb(data); })
});
