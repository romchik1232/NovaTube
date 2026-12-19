const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  cmd: (name, arg) => ipcRenderer.send('cmd', name, arg),
  onState: cb => ipcRenderer.on('state', (_, s) => cb(s))
});