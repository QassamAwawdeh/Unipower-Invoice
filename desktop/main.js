const { app, BrowserWindow, Menu, ipcMain, shell } = require("electron");
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); }
const path = require("path");
const fs = require("fs");
const PKG = require("./package.json");
const IS_TEST = PKG.channel === "test";
const EXT = ".uinv";
function dir() {
  const d = path.join(app.getPath("documents"), IS_TEST ? "UniPower Test Data" : "Unipower Invoices");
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
const solarFile = () => path.join(dir(), "_solar.json");
ipcMain.handle("solar:get", () => { try { return fs.readFileSync(solarFile(), "utf8"); } catch (e) { return null; } });
ipcMain.handle("solar:set", (e, t) => { fs.writeFileSync(solarFile(), String(t), "utf8"); return true; });
const projFile = () => path.join(dir(), "_projects.json");
ipcMain.handle("proj:get", () => { try { return fs.readFileSync(projFile(), "utf8"); } catch (e) { return null; } });
ipcMain.handle("proj:set", (e, t) => { fs.writeFileSync(projFile(), String(t), "utf8"); return true; });
const outDir = () => { const d = path.join(dir(), "Exports"); fs.mkdirSync(d, { recursive: true }); return d; };
const cleanName = (n) => String(n || "file").replace(/[\\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(0, 100) || "file";
ipcMain.handle("file:save", async (e, name, bytes, open) => {
  const p = path.join(outDir(), cleanName(name));
  fs.writeFileSync(p, Buffer.from(bytes));
  if (open) await shell.openPath(p);
  return p;
});
ipcMain.handle("report:pdf", async (e, html, name) => {
  const tmp = path.join(app.getPath("temp"), "unipower-report-" + Date.now() + ".html");
  fs.writeFileSync(tmp, html, "utf8");
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  try {
    await w.loadFile(tmp);
    await new Promise((r) => setTimeout(r, 900));
    const pdf = await w.webContents.printToPDF({ pageSize: "A4", printBackground: true, preferCSSPageSize: true });
    const out = path.join(outDir(), cleanName(name.charAt(0) === "@" ? name.slice(1) : "تقرير " + name) + ".pdf");
    fs.writeFileSync(out, pdf);
    await shell.openPath(out);
    return out;
  } finally { try { w.destroy(); } catch (x) {} try { fs.unlinkSync(tmp); } catch (x) {} }
});

let win = null;
const send = (d) => { try { if (win && !win.isDestroyed()) win.webContents.send("upd:state", d); } catch (e) {} };
let updater = null;
function setupUpdater() {
  if (!app.isPackaged || IS_TEST) return;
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
  splash.loadFile("splash.html", { query: { v: app.getVersion(), t: IS_TEST ? "1" : "" } });
  splash.once("ready-to-show", () => { splashAt = Date.now(); splash.show(); tryReveal(); });
  splash.on("closed", () => { splash = null; });
}
function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 900, minHeight: 600, show: false,
    title: IS_TEST ? "يوني بور — نسخة تجريبية" : "يوني بور",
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
