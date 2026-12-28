# يشغّل الفحص على كل الشاشات والمقاسات ويكتب تقريراً JSON + ملخصاً
import json, sys, os, time
sys.path.insert(0, os.path.dirname(__file__))
from harness import *
from screens import SCREENS, close_dlgs
from playwright.sync_api import sync_playwright
sizes = [tuple(map(int, s.split("x"))) for s in sys.argv[1].split(",")] if len(sys.argv) > 1 else SIZES
only = sys.argv[2].split(",") if len(sys.argv) > 2 and sys.argv[2] else None
tag = os.environ.get("TAG", "audit")
srv = start_env(); errs = []; report = []
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=["--disable-web-security", "--allow-file-access-from-files"])
    setup_data(b, errs)
    M = new_page(b, 390, 844, errs=errs, name="M", dark=bool(os.environ.get("DARK"))); login(M); synced(M)
    for (vw, vh) in sizes:
        M.set_viewport_size({"width": vw, "height": vh}); M.wait_for_timeout(400)
        for name, opn, cls in SCREENS:
            if only and name not in only: continue
            try:
                opn(M); r = audit(M, name)
                if name == "solar":
                    fr = M.frame_locator("#solarFrame"); f = [x for x in M.frames if x.url.endswith("solar/index.html")]
                    if f: r["frame"] = audit(M, "solar-frame", f[0])
                r["size"] = "%dx%d" % (vw, vh)
                report.append(r)
                if os.environ.get("SHOT"):
                    try: M.screenshot(path="%s/%s_%dx%d_%s.png" % (OUT, tag, vw, vh, name), timeout=60000)
                    except Exception as e: print("shot-timeout", vw, vh, name)
                if cls: cls(M)
            except Exception as e:
                report.append({"screen": name, "size": "%dx%d" % (vw, vh), "error": str(e)[:300]}); close_dlgs(M)
finally:
    srv.terminate()
json.dump({"report": report, "errors": errs}, open("%s/%s.json" % (OUT, tag), "w", encoding="utf8"), ensure_ascii=False, indent=1)
# ملخص
bad = 0
for r in report:
    if "error" in r: print("ERR ", r["size"], r["screen"], r["error"][:150]); bad += 1; continue
    probs = []
    if r["docOver"] > 1: probs.append("docOver=%d" % r["docOver"])
    if r["out"]: probs.append("out=%d[%s +%d]" % (len(r["out"]), r["out"][0]["el"][-60:], r["out"][0]["over"]))
    if r["scrollers"]: probs.append("hscroll=%d[%s +%d]" % (len(r["scrollers"]), r["scrollers"][0]["el"][-50:], r["scrollers"][0]["over"]))
    if r["clipped"]: probs.append("clip=%d[%s]" % (len(r["clipped"]), r["clipped"][0]["el"][-50:]))
    for d in r["dialogs"]:
        if not d["inside"] or d["offscreenButtons"] or d["hOver"] > 2: probs.append("dlg %s inside=%s offBtns=%s hOver=%d" % (d["q"], d["inside"], d["offscreenButtons"][:3], d["hOver"]))
    fr = r.get("frame")
    if fr:
        if fr["docOver"] > 1: probs.append("FRAME docOver=%d" % fr["docOver"])
        if fr["out"]: probs.append("FRAME out=%d[%s +%d]" % (len(fr["out"]), fr["out"][0]["el"][-50:], fr["out"][0]["over"]))
        for d in fr["dialogs"]:
            if not d["inside"] or d["offscreenButtons"]: probs.append("FRAME dlg %s inside=%s" % (d["q"], d["inside"]))
    if probs: bad += 1; print("BAD ", r["size"], r["screen"], " | ".join(probs))
print("JS errors:", errs[:5]); print("states with problems: %d / %d" % (bad, len(report)))
