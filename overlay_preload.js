'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlayApi', {
  onShapes: (cb) => ipcRenderer.on('overlay:shapes', function (_e, shapes) { cb(shapes); }),
  onPrompt: (cb) => ipcRenderer.on('overlay:prompt', function (_e, view) { cb(view); })
});
