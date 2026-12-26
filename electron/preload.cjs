const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopApi', {
  isDesktop: true,
  getSavesDir: () => ipcRenderer.invoke('desktop:getSavesDir'),
  saveSlot: (slot, rawJson) => ipcRenderer.invoke('desktop:saveSlot', slot, rawJson),
  loadSlot: (slot) => ipcRenderer.invoke('desktop:loadSlot', slot),
  listSlots: () => ipcRenderer.invoke('desktop:listSlots'),
  clearAllSlots: () => ipcRenderer.invoke('desktop:clearAllSlots'),
  quitApp: () => ipcRenderer.invoke('desktop:quit'),
});
