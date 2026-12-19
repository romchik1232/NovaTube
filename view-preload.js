const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__ntNative', {
  click: (x, y) => ipcRenderer.send('native-click', Math.round(x), Math.round(y)),
  sidebarWidth: w => ipcRenderer.send('sidebar-width', Math.max(0, Math.round(w)))
});
