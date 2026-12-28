# UniPower 2.3 — تصدير PDF من الهاتف يطابق تصدير الكمبيوتر (نفس عدد الصفحات ومقاس A4 والمحتوى المرئي)
import sys, os, json, subprocess
sys.path.insert(0, os.path.dirname(__file__))
from harness import *
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops, ImageStat
res = []
def T(n, ok, info=""):
    res.append(bool(ok)); print(("OK   " if ok else "FAIL ") + n + ((" — " + str(info)[:300]) if (info and not ok) else ""), flush=True)
def export(q, tag):
    q.evaluate("uiGo('sales')"); q.wait_for_timeout(500)
    q.evaluate("UNI.openDoc('UP-7001')"); q.wait_for_timeout(1500)
    pane0 = q.evaluate("document.getElementById('viewU').dataset.mpane")
    with q.expect_download(timeout=120000) as dl:
        q.evaluate("document.getElementById('dl').click()")
    path = os.path.join(OUT, "pdf_%s.pdf" % tag); dl.value.save_as(path); q.wait_for_timeout(800)
    pane1 = q.evaluate("document.getElementById('viewU').dataset.mpane")
    info = subprocess.run(["pdfinfo", path], capture_output=True, text=True).stdout
    pages = int([l for l in info.splitlines() if l.startswith("Pages:")][0].split()[1])
    size = [l for l in info.splitlines() if l.startswith("Page size:")][0]
    subprocess.run(["pdftoppm", "-r", "60", "-png", "-f", "1", "-l", "1", path, os.path.join(OUT, "pdf_%s" % tag)])
    return {"pages": pages, "size": size, "pane0": pane0, "pane1": pane1, "png": os.path.join(OUT, "pdf_%s-1.png" % tag)}
srv = start_env(); errs = []
try:
 with sync_playwright() as p:
    b = p.chromium.launch(); setup_data(b, errs)
    Dk = new_page(b, 1366, 900, mobile=False, errs=errs, name="Desk"); login(Dk); synced(Dk)
    d = export(Dk, "desktop")
    M = new_page(b, 390, 844, errs=errs, name="M"); login(M); synced(M)
    m = export(M, "mobile")
    T("نفس عدد الصفحات (%d)" % d["pages"], d["pages"] == m["pages"], (d["pages"], m["pages"]))
    T("مقاس A4 في الحالتين", "595" in d["size"] and d["size"] == m["size"], (d["size"], m["size"]))
    T("التصدير من تبويب الإدخال على الهاتف يعيد المستخدم لنفس التبويب", m["pane0"] == "form" and m["pane1"] == "form", (m["pane0"], m["pane1"]))
    a = Image.open(d["png"]).convert("L"); c = Image.open(m["png"]).convert("L").resize(a.size)
    diff = ImageStat.Stat(ImageChops.difference(a, c)).mean[0]
    T("الصفحة الأولى مطابقة بصرياً لنسخة الكمبيوتر (فرق متوسط %.2f من 255)" % diff, diff < 3, diff)
    blank = ImageStat.Stat(c).mean[0]
    T("الصفحة ليست فارغة", blank < 245, blank)
    T("لا أخطاء JavaScript", not errs, errs[:3])
finally:
    srv.terminate()
print("\n%d/%d" % (sum(res), len(res)))
