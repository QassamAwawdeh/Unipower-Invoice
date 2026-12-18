const { app, BrowserWindow, Menu, ipcMain, shell, safeStorage } = require("electron");
const os = require("os");
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); }
const path = require("path");
const fs = require("fs");
const PKG = require("./package.json");
const IS_TEST = PKG.channel === "test" || PKG.channel === "test3" || PKG.channel === "test4" || PKG.channel === "test5" || PKG.channel === "test6" || PKG.channel === "test7";
const IS_TEST5 = PKG.channel === "test5";
const IS_TEST6 = PKG.channel === "test6";
const IS_TEST7 = PKG.channel === "test7";
const IS_TEST3 = PKG.channel === "test3";
const IS_TEST4 = PKG.channel === "test4";
const EXT = ".uinv";
function dir() {
  const d = path.join(app.getPath("documents"), IS_TEST7 ? "UniPower Test7 Data" : IS_TEST6 ? "UniPower Test6 Data" : IS_TEST5 ? "UniPower Test5 Data" : IS_TEST4 ? "UniPower Test4 Data" : IS_TEST3 ? "UniPower Test3 Data" : IS_TEST ? "UniPower Test Data" : "Unipower Invoices");
  fs.mkdirSync(d, { recursive: true });
  return d;
}
const safe = (id) => String(id).replace(/[\\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(0, 80) || "invoice";
const file = (id) => path.join(dir(), safe(id) + EXT);

function scanInvoices() {
  const items = [], bad = [];
  for (const f of fs.readdirSync(dir())) {
    if (!f.endsWith(EXT)) continue;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(dir(), f), "utf8"));
      items.push({ id: f.slice(0, -EXT.length), meta: j.meta || {}, savedAt: j.savedAt || 0 });
    } catch (e) { bad.push(f); }
  }
  items.sort((a, b) => b.savedAt - a.savedAt);
  return { items, bad };
}
ipcMain.handle("inv:list", () => scanInvoices().items);
ipcMain.handle("inv:scan", () => scanInvoices());
// storage key: sanitized number; if another document already owns that file name, use a numbered suffix
function resolveKey(id) {
  const raw = String(id), base = safe(raw);
  for (let k = 1; k < 200; k++) {
    const s = k === 1 ? base : base + "-" + k, f = file(s);
    if (!fs.existsSync(f)) return s;
    try { const j = JSON.parse(fs.readFileSync(f, "utf8")); const src = j.srcId != null ? String(j.srcId) : String(j.id != null ? j.id : s); if (src === raw || (j.srcId == null && s === raw)) return s; } catch (e) {}
  }
  return base + "-" + Date.now();
}
function writeAtomic(f, text) { const tmp = f + ".tmp"; fs.writeFileSync(tmp, text, "utf8"); fs.renameSync(tmp, f); }
ipcMain.handle("inv:save", (e, id, payload, opts) => {
  const sid = opts && opts.key ? safe(opts.key) : resolveKey(id);
  const body = { format: "unipower-invoice", version: 1, id: sid, srcId: String(id), savedAt: Date.now(), meta: payload.meta, data: payload.data };
  writeAtomic(file(sid), JSON.stringify(body, null, 2));
  const back = JSON.parse(fs.readFileSync(file(sid), "utf8"));
  if (back.savedAt !== body.savedAt) throw new Error("verify failed");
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
// "" = no file yet (new install); throws on a real read error so the page does not start an empty store over real data
ipcMain.handle("solar:get", () => { if (!fs.existsSync(solarFile())) return ""; return fs.readFileSync(solarFile(), "utf8"); });
ipcMain.handle("solar:set", (e, t) => { const s = String(t); JSON.parse(s); writeAtomic(solarFile(), s); return true; });
ipcMain.handle("snap:save", (e, text) => { const d = path.join(dir(), "Restore-Backups"); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, "before-restore-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json"); fs.writeFileSync(f, String(text), "utf8"); return f; });
const projFile = () => path.join(dir(), "_projects.json");
ipcMain.handle("proj:get", () => { try { return fs.readFileSync(projFile(), "utf8"); } catch (e) { return null; } });
ipcMain.handle("proj:set", (e, t) => { writeAtomic(projFile(), String(t)); return true; });
// المطالبات المالية والأجهزة والكفالات (ملف واحد بجانب المشاريع)
const claimsFile = () => path.join(dir(), "_claims.json");
ipcMain.handle("claims:get", () => { try { return fs.readFileSync(claimsFile(), "utf8"); } catch (e) { return null; } });
ipcMain.handle("claims:set", (e, t) => { writeAtomic(claimsFile(), String(t)); return true; });
// PDF المطالبة: لا يستبدل ملفاً موجوداً إلا بتأكيد المستخدم
ipcMain.handle("claim:pdf", async (e, html, name, overwrite) => {
  const out = path.join(outDir(), cleanName(name) + ".pdf");
  if (fs.existsSync(out) && !overwrite) return { exists: true, path: out };
  const tmp = path.join(app.getPath("temp"), "unipower-claim-" + Date.now() + ".html");
  fs.writeFileSync(tmp, html, "utf8");
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  try {
    await w.loadFile(tmp);
    await w.webContents.executeJavaScript("document.fonts ? document.fonts.ready.then(() => true) : true");
    await new Promise((r) => setTimeout(r, 300));
    const pdf = await w.webContents.printToPDF({ pageSize: "A4", printBackground: true, preferCSSPageSize: true, margins: { marginType: "none" } });
    writeAtomicBuf(out, pdf);
    return { path: out };
  } finally { try { w.destroy(); } catch (x) {} try { fs.unlinkSync(tmp); } catch (x) {} }
});
ipcMain.handle("claim:wa", async (e, phone, text) => { const d = String(phone || "").replace(/\D/g, "").replace(/^0/, "970"); await shell.openExternal("https://wa.me/" + d + "?text=" + encodeURIComponent(String(text || "").slice(0, 1500))); return true; });
ipcMain.handle("claim:open", async (e, p) => { if (typeof p !== "string") return false; const r = path.resolve(p), base = path.resolve(outDir()) + path.sep; if (r.startsWith(base) && /\.(pdf|png)$/i.test(r) && fs.existsSync(r)) { await shell.openPath(r); return true; } return false; });
ipcMain.handle("claim:png", async (e, html, name, overwrite) => {
  const out = path.join(outDir(), cleanName(name) + ".png");
  if (fs.existsSync(out) && !overwrite) return { exists: true, path: out };
  const tmp = path.join(app.getPath("temp"), "unipower-claimpng-" + Date.now() + ".html");
  fs.writeFileSync(tmp, html, "utf8");
  const w = new BrowserWindow({ show: false, width: 794, height: 1123, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, zoomFactor: 1 } });
  try {
    await w.loadFile(tmp);
    await w.webContents.executeJavaScript("document.fonts ? document.fonts.ready.then(() => true) : true");
    await new Promise((r) => setTimeout(r, 300));
    const h = await w.webContents.executeJavaScript("document.querySelector('.cl-page') ? document.querySelector('.cl-page').getBoundingClientRect().height : 1123");
    w.setContentSize(794, Math.ceil(h));
    await new Promise((r) => setTimeout(r, 200));
    const img = await w.webContents.capturePage({ x: 0, y: 0, width: 794, height: Math.ceil(h) });
    fs.writeFileSync(out, img.toPNG());
    return { path: out };
  } finally { try { w.destroy(); } catch (x) {} try { fs.unlinkSync(tmp); } catch (x) {} }
});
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
// تخزين آمن لجلسة الدخول: مشفّر بمفتاح نظام التشغيل (DPAPI على ويندوز). لا تُحفظ كلمات المرور إطلاقاً.
const secDir = () => { const d = path.join(app.getPath("userData"), "secure"); fs.mkdirSync(d, { recursive: true }); return d; };
const secFile = (k) => path.join(secDir(), String(k).replace(/[^a-z0-9_-]/gi, "_").slice(0, 40) + ".bin");
ipcMain.handle("sec:get", (e, k) => { try { const b = fs.readFileSync(secFile(k)); return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : null; } catch (err) { return null; } });
ipcMain.handle("sec:set", (e, k, v) => { if (!safeStorage.isEncryptionAvailable()) throw new Error("secure storage unavailable"); writeAtomicBuf(secFile(k), safeStorage.encryptString(String(v))); return true; });
ipcMain.handle("sec:del", (e, k) => { try { fs.unlinkSync(secFile(k)); } catch (err) {} return true; });
ipcMain.handle("dev:info", () => ({ hostname: os.hostname(), platform: process.platform === "win32" ? "windows" : process.platform, version: app.getVersion(), channel: PKG.channel || "stable" }));
function writeAtomicBuf(f, buf) { const tmp = f + ".tmp"; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, f); }
ipcMain.handle("upd:check", async () => { if (!updater) return "dev"; try { await updater.checkForUpdates(); return "ok"; } catch (e) { send({ state: "error" }); return "error"; } });
ipcMain.handle("upd:install", () => { if (updater) updater.quitAndInstall(true, true); });

let splash = null, mainReady = false, splashAt = 0, shown = false;
const SPLASH_MS = 700;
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
    title: IS_TEST7 ? "يوني بور 2.2 — نسخة تجريبية 7 (المطالبات المالية)" : IS_TEST6 ? "يوني بور 2.1 — نسخة تجريبية 6 (البيانات على السحابة)" : IS_TEST5 ? "يوني بور 2.0 — نسخة تجريبية 5 (الحسابات والصلاحيات)" : IS_TEST4 ? "يوني بور — نسخة تجريبية 4 (سحابة)" : IS_TEST3 ? "يوني بور — نسخة تجريبية 3" : IS_TEST ? "يوني بور — نسخة تجريبية" : "يوني بور",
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
