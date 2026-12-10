const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("store", {
  list: () => ipcRenderer.invoke("inv:list"),
  save: (id, payload) => ipcRenderer.invoke("inv:save", id, payload),
  load: (id) => ipcRenderer.invoke("inv:load", id),
  remove: (id) => ipcRenderer.invoke("inv:remove", id),
  catGet: () => ipcRenderer.invoke("cat:get"),
  catSet: (c) => ipcRenderer.invoke("cat:set", c),
  stampGet: () => ipcRenderer.invoke("stamp:get"),
  stampSet: (v) => ipcRenderer.invoke("stamp:set", v),
  openFolder: () => ipcRenderer.invoke("inv:folder"),
  appVersion: () => ipcRenderer.invoke("app:version"),
  checkUpdate: () => ipcRenderer.invoke("upd:check"),
  installUpdate: () => ipcRenderer.invoke("upd:install"),
  onUpdate: (cb) => ipcRenderer.on("upd:state", (e, d) => cb(d))
});
