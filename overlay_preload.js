'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlayApi', {
  onShapes: (cb) => ipcRenderer.on('overlay:shapes', function (_e, shapes) { cb(shapes); }),
  onPanels: (cb) => ipcRenderer.on('overlay:panels', function (_e, view) { cb(view); }),
  onPrompt: (cb) => ipcRenderer.on('overlay:prompt', function (_e, view) { cb(view); })
});
