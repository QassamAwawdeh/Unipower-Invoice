#!/usr/bin/env python3
"""يجهّز مشروع أندرويد المولّد من Capacitor قبل البناء:
- أيقونة التطبيق = نفس أيقونة نسخة الكمبيوتر (desktop/assets/icon.png) بكل المقاسات + الأيقونة التكيّفية
- شاشة البداية بشعار يوني بور بدل شعار Capacitor
- رقم الإصدار (versionName/versionCode) من وسم الإصدار
- التوقيع بالمفتاح الدائم من أسرار GitHub (إن وُجد)
- صلاحية فتح شاشة تثبيت التحديث (REQUEST_INSTALL_PACKAGES)
- windowSoftInputMode=adjustResize: لوحة المفاتيح لا تغطي الحقول
الاستعمال: python3 android-build/prepare_android.py 2.2.2"""
import os, re, sys, glob
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android/app/src/main/res")
ver = sys.argv[1].lstrip("v")
m = re.match(r"(\d+)\.(\d+)\.(\d+)", ver)
if not m: sys.exit("bad version: " + ver)
code = int(m.group(1)) * 10000 + int(m.group(2)) * 100 + int(m.group(3))
BG = (255, 255, 255, 255)
src = Image.open(os.path.join(ROOT, "desktop/assets/icon.png")).convert("RGBA")
logo = src.crop(src.getbbox())  # الشعار بدون الهوامش الشفافة

def place(size, frac, bg=None, shape=None):
    """الشعار في وسط مربع size، أكبر بعد = frac من المقاس"""
    c = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    if bg:
        mask = Image.new("L", (size * 4, size * 4), 0); d = ImageDraw.Draw(mask)
        if shape == "circle": d.ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
        else: d.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=size * 4 * 0.22, fill=255)
        c.paste(Image.new("RGBA", (size, size), bg), (0, 0), mask.resize((size, size), Image.LANCZOS))
    s = frac * size / max(logo.size)
    lg = logo.resize((max(1, round(logo.width * s)), max(1, round(logo.height * s))), Image.LANCZOS)
    c.alpha_composite(lg, ((size - lg.width) // 2, (size - lg.height) // 2))
    return c

dens = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
for dn, k in dens.items():
    d = os.path.join(RES, "mipmap-" + dn); os.makedirs(d, exist_ok=True)
    n = round(48 * k)
    place(n, 0.70, BG, "rect").save(os.path.join(d, "ic_launcher.png"))
    place(n, 0.62, BG, "circle").save(os.path.join(d, "ic_launcher_round.png"))
    # الأيقونة التكيّفية: 108dp والمنطقة الآمنة 66dp
    place(round(108 * k), 0.54).save(os.path.join(d, "ic_launcher_foreground.png"))
any_dir = os.path.join(RES, "mipmap-anydpi-v26"); os.makedirs(any_dir, exist_ok=True)
for n in ("ic_launcher", "ic_launcher_round"):
    open(os.path.join(any_dir, n + ".xml"), "w").write('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n')
os.makedirs(os.path.join(RES, "values"), exist_ok=True)
open(os.path.join(RES, "values/ic_launcher_background.xml"), "w").write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n')
# شاشة البداية
sp = glob.glob(os.path.join(RES, "drawable*/splash.png"))
for f in sp:
    w, h = Image.open(f).size
    c = Image.new("RGBA", (w, h), BG); n = round(min(w, h) * 0.30)
    c.alpha_composite(place(n, 1.0), ((w - n) // 2, (h - n) // 2)); c.convert("RGB").save(f)
# الإصدار والتوقيع
g = os.path.join(ROOT, "android/app/build.gradle"); s = open(g).read()
s = re.sub(r"versionCode \d+", "versionCode %d" % code, s)
s = re.sub(r'versionName "[^"]*"', 'versionName "%s"' % ver, s)
if os.environ.get("UNI_KS") and "signingConfigs" not in s:
    s = s.replace("    buildTypes {", """    signingConfigs {
        release {
            storeFile file(System.getenv("UNI_KS"))
            storePassword System.getenv("UNI_KS_PASS")
            keyAlias System.getenv("UNI_KEY_ALIAS")
            keyPassword System.getenv("UNI_KS_PASS")
        }
    }
    buildTypes {""", 1)
    s = re.sub(r"(release \{\n)(\s+minifyEnabled)", r"\1            signingConfig signingConfigs.release\n\2", s, count=1)
    assert "signingConfig signingConfigs.release" in s, "signing not applied"
open(g, "w").write(s)
# صلاحية شاشة التثبيت
mf = os.path.join(ROOT, "android/app/src/main/AndroidManifest.xml"); x = open(mf).read()
if "REQUEST_INSTALL_PACKAGES" not in x:
    x = x.replace("</manifest>", '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n</manifest>')
# لوحة المفاتيح تصغّر مساحة الصفحة بدل تغطية الحقول (الواجهة تقيس visualViewport وتتكيّف)
if "windowSoftInputMode" not in x:
    x = x.replace('android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:windowSoftInputMode="adjustResize"', 1)
open(mf, "w").write(x)
print("android prepared:", ver, code, "signed" if os.environ.get("UNI_KS") else "debug-signed", len(sp), "splash")
