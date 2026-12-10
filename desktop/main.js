const { app, BrowserWindow, Menu, ipcMain, shell } = require("electron");
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); }
const path = require("path");
const fs = require("fs");
const EXT = ".uinv";
function dir() {
  const d = path.join(app.getPath("documents"), "Unipower Invoices");
  fs.mkdirSync(d, { recursive: true });
  return d;
}
const safe = (id) => String(id).replace(/[\\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(0, 80) || "invoice";
const file = (id) => path.join(dir(), safe(id) + EXT);

ipcMain.handle("inv:list", () => {
  const out = [];
  for (const f of fs.readdirSync(dir())) {
    if (!f.endsWith(EXT)) continue;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(dir(), f), "utf8"));
      out.push({ id: j.id || f.slice(0, -EXT.length), meta: j.meta || {}, savedAt: j.savedAt || 0 });
    } catch (e) {}
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
});
ipcMain.handle("inv:save", (e, id, payload) => {
  const sid = safe(id);
  const body = { format: "unipower-invoice", version: 1, id: sid, savedAt: Date.now(), meta: payload.meta, data: payload.data };
  fs.writeFileSync(file(sid), JSON.stringify(body, null, 2), "utf8");
  return sid;
});
ipcMain.handle("inv:load", (e, id) => JSON.parse(fs.readFileSync(file(id), "utf8")));
ipcMain.handle("inv:remove", (e, id) => { fs.unlinkSync(file(id)); return true; });
const catFile = () => path.join(dir(), "_items.json");
ipcMain.handle("cat:get", () => { try { return JSON.parse(fs.readFileSync(catFile(), "utf8")); } catch (e) { return null; } });
ipcMain.handle("cat:set", (e, c) => { fs.writeFileSync(catFile(), JSON.stringify(c, null, 1), "utf8"); return true; });
const stampFile = () => path.join(dir(), "_stamp.json");
ipcMain.handle("stamp:get", () => { try { return JSON.parse(fs.readFileSync(stampFile(), "utf8")).data || ""; } catch (e) { return ""; } });
ipcMain.handle("stamp:set", (e, v) => { if (v) fs.writeFileSync(stampFile(), JSON.stringify({ data: v }), "utf8"); else { try { fs.unlinkSync(stampFile()); } catch (err) {} } return true; });
ipcMain.handle("inv:folder", () => shell.openPath(dir()));

let win = null;
const send = (d) => { try { if (win && !win.isDestroyed()) win.webContents.send("upd:state", d); } catch (e) {} };
let updater = null;
function setupUpdater() {
  if (!app.isPackaged) return;
  try {
    updater = require("electron-updater").autoUpdater;
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.on("checking-for-update", () => send({ state: "checking" }));
    updater.on("update-not-available", () => send({ state: "none" }));
    updater.on("update-available", (i) => send({ state: "available", version: i.version }));
    updater.on("download-progress", (p) => send({ state: "progress", percent: Math.round(p.percent) }));
    updater.on("update-downloaded", (i) => send({ state: "ready", version: i.version }));
    updater.on("error", () => send({ state: "error" }));
    setTimeout(() => updater.checkForUpdates().catch(() => {}), 4000);
  } catch (e) { updater = null; }
}
ipcMain.handle("app:version", () => app.getVersion());
ipcMain.handle("upd:check", async () => { if (!updater) return "dev"; try { await updater.checkForUpdates(); return "ok"; } catch (e) { send({ state: "error" }); return "error"; } });
ipcMain.handle("upd:install", () => { if (updater) updater.quitAndInstall(true, true); });

let splash = null, mainReady = false, splashAt = 0, shown = false;
const SPLASH_MS = 3600;
function revealMain() {
  if (shown || !win || win.isDestroyed()) return;
  shown = true;
  win.show();
  if (splash && !splash.isDestroyed()) splash.close();
  splash = null;
}
function tryReveal() {
  if (!mainReady || shown) return;
  const wait = Math.max(0, SPLASH_MS - (Date.now() - splashAt));
  setTimeout(revealMain, wait);
}
function createSplash() {
  splash = new BrowserWindow({
    width: 560, height: 380, frame: false, transparent: true, resizable: false, movable: false,
    show: false, alwaysOnTop: true, skipTaskbar: true, center: true, hasShadow: false,
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  splash.loadFile("splash.html", { query: { v: app.getVersion() } });
  splash.once("ready-to-show", () => { splashAt = Date.now(); splash.show(); tryReveal(); });
  splash.on("closed", () => { splash = null; });
}
function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 900, minHeight: 600, show: false,
    title: "يوني بور",
    icon: path.join(__dirname, "assets", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, "preload.js") }
  });
  Menu.setApplicationMenu(null);
  win.loadFile("index.html");
  win.once("ready-to-show", () => { mainReady = true; tryReveal(); });
  win.on("closed", () => { win = null; });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  setTimeout(() => { mainReady = true; if (!splashAt) splashAt = Date.now() - SPLASH_MS; tryReveal(); }, 15000);
}
app.on("second-instance", () => { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  if (!gotLock) return;
  createSplash();
  createWindow();
  setupUpdater();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) { shown = false; mainReady = false; createWindow(); } });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
