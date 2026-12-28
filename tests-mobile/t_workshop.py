# UniPower 2.4 — اختبارات طلبية الورشة (كمبيوتر + هاتف أندرويد مُحاكى + مزامنة بين جهازين)
import sys, os, json, re
sys.path.insert(0, os.path.dirname(__file__))
from harness import *
from playwright.sync_api import sync_playwright
res = []
def T(n, ok, info=""):
    res.append(bool(ok)); print(("OK   " if ok else "FAIL ") + n + ((" — " + str(info)[:500]) if (info and not ok) else ""), flush=True)
def lines(q):
    return q.evaluate("uiWorkshop.state.r.lines.filter(l=>l.use).map(l=>({k:l.key,s:l.sec,n:l.n,q:l.q,p:l.p,t:l.tot}))")
def L(q, key):
    for l in lines(q):
        if l["k"] == key: return l
    return None
def setw(q, path, val):
    q.evaluate("""([p,v])=>{const e=document.querySelector('#wo-host [data-w="'+p+'"]');if(e.type==='checkbox'){e.checked=v;e.dispatchEvent(new Event('change',{bubbles:true}))}else{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}}""", [path, val]); q.wait_for_timeout(350)
def setl(q, key, f, val):
    q.evaluate("""([k,f,v])=>{const e=document.querySelector('#wo-host .wo-ln[data-k="'+CSS.escape(k)+'"] [data-l="'+f+'"]');if(e.type==='checkbox'){e.checked=v;e.dispatchEvent(new Event('change',{bubbles:true}))}else{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}}""", [key, f, val]); q.wait_for_timeout(350)
def act(q, sel):
    q.click("#wo-host " + sel); q.wait_for_timeout(500)
def open_wo(q, pid):
    q.evaluate("UNI.openProject('%s')" % pid); q.wait_for_timeout(700)
    q.click('#viewP [data-a="sec"][data-s="wo"]'); q.wait_for_selector("#wo-host .wo-bar", timeout=8000); q.wait_for_timeout(400)
STUB = "(()=>{window.__del=[];UNI.deliver=async function(b,n){window.__del.push({n:n,size:b.size,type:b.type});window.__lastBlob=b}})()"
srv = start_env(); errs = []
try:
 with sync_playwright() as p:
    b = p.chromium.launch()
    A = setup_data(b, errs)
    pid = A.evaluate("UNI.PR.projects.find(p=>p.name==='أحمد الجعبري').id")
    # تصميم منصة للمشروع
    A.evaluate("UNI.openProject('%s')" % pid); A.wait_for_timeout(700)
    A.click('#viewP [data-a="nsol"]'); A.wait_for_timeout(4000)
    fr = [f for f in A.frames if 'solar' in f.url][0]
    fr.evaluate("[...document.querySelectorAll('#dlgType button')][1].click()"); fr.wait_for_timeout(300)
    fr.evaluate("[...document.querySelectorAll('#dlgType button')].find(b=>b.textContent.includes('ابدأ التصميم')).click()"); A.wait_for_timeout(3000)
    bom = A.evaluate("(async()=>{const s=UNI.solOf('%s',await UNI.solarProjects());return s[0]&&s[0].bom})()" % pid)
    T("المصمم يحفظ ملخص الطلبية مع التصميم (الحديد والقواعد والبراغي)", bom and len(bom["steel"]) >= 1 and bom["plates"]["n"] > 0 and bom["bolts"]["n"] > 0, bom)
    open_wo(A, pid)
    T("تبويب «طلبية الورشة» موجود ويفتح", A.locator('#viewP [data-s="wo"]').count() == 1 and A.locator("#wo-host .wo-sec").count() >= 7)
    T("الأجهزة تلقائياً من آخر فاتورة بالمشروع", A.evaluate("uiWorkshop.state.ctx.doc.no") == "UP-0011" and len([l for l in lines(A) if l["s"] == "dev"]) == A.evaluate("uiWorkshop.state.ctx.devices.filter(d=>d.n&&+d.q>0).length") > 0)
    st = [l for l in lines(A) if l["s"] == "steel"]
    T("الحديد تلقائياً من التصميم (قضبان كل مقطع)", all(any(l["q"] == r["bars"] and r["n"] in l["n"] for l in st) for r in bom["steel"]), st)
    T("القواعد والبراغي من التصميم", L(A, "st:plates")["q"] == bom["plates"]["n"] and L(A, "st:bolts")["q"] == bom["bolts"]["n"])
    T("براغي الألواح من التصميم (تثبيت بالإطار)", (L(A, "pa:pbolt") or {}).get("q") == bom["pbolt"] if bom["mount"] != "clamp" else L(A, "pa:end")["q"] == bom["end"])
    # DC: السترنقات
    setw(A, "str", "3")
    T("3 سترنق: بيت فيوز 3، فيوز 6، قاطع DC 3، مانعة 3، MC4 3",
      L(A, "dc:fh")["q"] == 3 and L(A, "dc:fuse")["q"] == 6 and L(A, "dc:dcb")["q"] == 3 and L(A, "dc:spd")["q"] == 3 and L(A, "dc:mc4")["q"] == 3, lines(A))
    setw(A, "fuse", "20"); setw(A, "dcb", "25")
    T("اختيار تيار الفيوز والقاطع من القائمة", L(A, "dc:fuse")["n"] == "فيوز DC 20A" and L(A, "dc:dcb")["n"] == "قاطع DC 25A")
    setw(A, "kit.spd", False)
    T("إلغاء مانعة الصواعق من عدة السترنق", L(A, "dc:spd") is None)
    setw(A, "kit.spd", True)
    setw(A, "cond.s", "21"); setw(A, "cond.q", "2")
    T("الشرشور: اختيار 21 مم وعدد اللفات", L(A, "dc:cond")["n"] == "شرشور 21 مم" and L(A, "dc:cond")["q"] == 2)
    setw(A, "cable.on", True); setw(A, "cable.red", "50"); setw(A, "cable.black", "50")
    T("كيبل DC اختياري بالأحمر والأسود", L(A, "dc:cr")["n"] == "كيبل DC 6 مم أحمر" and L(A, "dc:cb")["q"] == 50)
    setw(A, "dcBox", "خزانة حديد 30*40")
    T("خزانة DC من القائمة", L(A, "dc:box")["n"] == "خزانة حديد 30*40")
    # AC
    act(A, '[data-woa="addrow"][data-arr="brk"]'); setw(A, "brk.0.p", "4"); setw(A, "brk.0.a", "63"); setw(A, "brk.0.q", "4")
    T("قواطع AC: 4 بول 63A عدد 4", L(A, "ac:b0")["n"] == "قاطع 4 بول 63A" and L(A, "ac:b0")["q"] == 4)
    opts4 = A.evaluate("[...document.querySelectorAll('#wo-host [data-w=\"brk.0.a\"] option')].map(o=>+o.value)")
    setw(A, "brk.0.p", "2")
    opts2 = A.evaluate("[...document.querySelectorAll('#wo-host [data-w=\"brk.0.a\"] option')].map(o=>+o.value)")
    T("تيارات 2 بول 32–63 و4 بول حتى 110", opts2 == [32, 40, 50, 63] and max(opts4) == 110 and min(opts4) <= 25, [opts2, opts4])
    setw(A, "brk.0.p", "4"); setw(A, "brk.0.a", "63")
    act(A, '[data-woa="addrow"][data-arr="mccb"]'); setw(A, "mccb.0.a", "250")
    T("MCCB حتى 250A", L(A, "ac:m0")["n"] == "قاطع MCCB 4 بول 250A")
    setw(A, "co.t", "man"); setw(A, "co.p", "4"); setw(A, "co.a", "63")
    T("قلاب يدوي 4 بول 63A", L(A, "ac:co")["n"] == "قلاب يدوي 4 بول 63A")
    setw(A, "co.t", "auto")
    T("قلاب أوتوماتيك", L(A, "ac:co")["n"].startswith("قلاب أوتوماتيك"))
    setw(A, "acBox", "خزانة حديد 40*60")
    act(A, '[data-woa="addrow"][data-arr="trunk"]'); setw(A, "trunk.0.t", "ترنك 30*6 حديد"); setw(A, "trunk.0.q", "6")
    T("خزانة AC وترنك 30*6 حديد 6 متر", L(A, "ac:box")["n"] == "خزانة حديد 40*60" and L(A, "ac:t0")["n"] == "ترنك 30*6 حديد" and L(A, "ac:t0")["q"] == 6)
    # البطاريات
    T("البطاريات: تلقائي بدون بطاريات بالمشروع", L(A, "bt:bus") is None)
    setw(A, "bat.on", "on")
    T("البطاريات: إضافة يدوية = باسبار 2 + 4 قطع كيبل 50 مم 125 سم", L(A, "bt:bus")["q"] == 2 and L(A, "bt:cab")["n"] == "كيبل بطارية 50 مم — قطعة 125 سم" and L(A, "bt:cab")["q"] == 4)
    # عامة
    setw(A, "gen.ties.on", True); setw(A, "gen.sika.on", True); setw(A, "gen.sika.q", "4")
    act(A, '[data-woa="addrow"][data-arr="lugs"]'); setw(A, "lugs.0.s", "50"); setw(A, "lugs.0.q", "8")
    setw(A, "slv.on", True); setw(A, "slv.s", "25"); setw(A, "slv.q", "3")
    T("عامة: مرابط بلاستك، سيكا 4، كيبل شوز 50 عدد 8، سليف 25", L(A, "g:ties") and L(A, "g:sika")["q"] == 4 and L(A, "g:l0")["n"] == "كيبل شوز 50 مم" and L(A, "g:slv")["n"] == "سليف 25 مم")
    # تعديل بند تلقائي + بند يدوي
    setl(A, "st:bolts", "q", "130")
    T("تعديل عدد البراغي يدوياً", L(A, "st:bolts")["q"] == 130)
    setl(A, "st:weld1", "q", "1"); setl(A, "st:weld2", "q", "1")
    T("اللحام: اختيار البكيتات وعددها يدوياً", L(A, "st:weld1")["q"] == 1 and L(A, "st:weld2")["q"] == 1)
    act(A, '.wo-sec[data-sec="pacc"] [data-woa="add"]')
    k = A.evaluate("uiWorkshop.state.r.lines.filter(l=>!l.auto&&l.sec==='pacc').slice(-1)[0].key")
    setl(A, k, "n", "أومغا طرف برغيين حديد طاير"); setl(A, k, "q", "16")
    T("إضافة مرابط طرف يدوياً", L(A, k)["q"] == 16)
    setl(A, "dev:0:" + A.evaluate("uiWorkshop.state.r.lines.find(l=>l.sec==='dev').n0.slice(0,40)"), "use", False)
    T("استثناء بند من الأجهزة", len([l for l in lines(A) if l["s"] == "dev"]) == A.evaluate("uiWorkshop.state.ctx.devices.filter(d=>d.n&&+d.q>0).length") - 1)
    T("لا تجاوز أفقي على الكمبيوتر", A.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1"))
    # الأسعار
    T("الأصناف أُضيفت للكتالوج مرة وحدة لتُسعَّر", A.evaluate("UNI.catGet().filter(x=>x.wo).length") > 50 and A.evaluate("UNI.catGet().filter(x=>x.n==='مانعة صواعق DC').length") == 1)
    A.evaluate("UniSync.now()"); A.wait_for_timeout(3000)
    A.evaluate("(async()=>{const c=UNI.catGet().slice();c.find(x=>x.n==='مانعة صواعق DC').p='45';await UNI.catPut(c);await UniSync.now()})()"); A.wait_for_timeout(3000)
    setw(A, "prices", True)
    T("إظهار الأسعار: خيار رئيسي يظهر حقول السعر", A.locator("#wo-host .wo-lines.pr").count() >= 5 and A.locator("#wo-host .wo-tot").count() == 1)
    T("السعر من الكتالوج تلقائياً", L(A, "dc:spd")["p"] == 45 and L(A, "dc:spd")["t"] == 135)
    setl(A, "dc:spd", "p", "50")
    T("تعديل السعر بالطلبية", L(A, "dc:spd")["t"] == 150)
    tot = A.evaluate("uiWorkshop.state.r.total"); shown = A.inner_text("#wo-host .wo-tot b")
    T("المجموع يتحدث", tot > 0 and ("{:,.0f}".format(tot) in shown or str(tot) in shown), [tot, shown])
    # الحفظ بالمشروع
    A.wait_for_timeout(900)
    A.reload(); A.wait_for_selector("#g-login,#u-main", timeout=20000)
    if A.locator("#g-login").is_visible(): login(A)
    synced(A); open_wo(A, pid)
    T("بعد إعادة التشغيل: كل التعديلات محفوظة بالمشروع", L(A, "st:bolts")["q"] == 130 and L(A, "dc:fh")["q"] == 3 and L(A, "ac:b0")["q"] == 4 and L(A, k)["q"] == 16 and L(A, "dc:spd")["p"] == 50)
    # التصدير
    A.evaluate(STUB)
    act(A, '[data-woa="pdf"]'); A.wait_for_timeout(4000)
    d = A.evaluate("window.__del")
    T("PDF: ملف بالاسم الصحيح", len(d) == 1 and d[0]["type"] == "application/pdf" and d[0]["n"].startswith("طلبية_ورشة_") and d[0]["size"] > 20000, d)
    import base64
    b64 = A.evaluate("(async()=>{const b=new Uint8Array(await window.__lastBlob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return btoa(s)})()")
    open("out/wo_order.pdf", "wb").write(base64.b64decode(b64))
    A.screenshot(path="out/wo_desk.png", full_page=True)
    pdfb = A.evaluate("(async()=>{const b=new Uint8Array(await window.__lastBlob.arrayBuffer());let s='';for(const x of b.slice(0,2000000))s+=String.fromCharCode(x);return [(s.match(/\\/Type\\s*\\/Page[^s]/g)||[]).length]})()")
    T("PDF: صفحة واحدة أو أكثر A4", pdfb[0] >= 1, pdfb)
    paper = A.evaluate("(()=>{const d=document.createElement('div');d.innerHTML=uiWorkshop._paper();return d.innerText})()")
    T("PDF: الأقسام والأسعار والمجموع", all(x in paper for x in ["الحديد", "اكسسوارات DC", "اكسسوارات AC", "البطاريات", "المجموع", "مانعة صواعق DC", "150"]), paper[:300])
    act(A, '[data-woa="xls"]'); A.wait_for_timeout(2500)
    d = A.evaluate("window.__del")
    T("Excel: ملف xlsx", len(d) == 2 and d[1]["n"].endswith(".xlsx") and d[1]["size"] > 3000, d)
    rows = A.evaluate("(async()=>{const b=await window.__lastBlob.arrayBuffer();const wb=XLSX.read(b,{type:'array'});const ws=wb.Sheets[wb.SheetNames[0]];return XLSX.utils.sheet_to_json(ws,{header:1})})()")
    T("Excel: رؤوس وأسعار وبنود", rows[0][:5] == ["القسم", "#", "الصنف", "الكمية", "الوحدة"] and len(rows[0]) == 7 and any(r[2] == "مانعة صواعق DC" and r[5] == 50 for r in rows if len(r) > 5), rows[:3])
    txt = A.evaluate("WorkshopCore.text(uiWorkshop.state.r,{project:'أحمد الجعبري',prices:false})")
    T("نص واتساب: أقسام مرقّمة بدون أسعار", "…. الحديد …." in txt and "1. " in txt and " = " not in txt and "مانعة صواعق DC — 3 عدد" in txt, txt[:400])
    setw(A, "prices", False)
    T("إخفاء الأسعار", A.locator("#wo-host .wo-lines.pr").count() == 0 and A.locator("#wo-host .wo-tot").count() == 0)
    A.evaluate("UniSync.now()"); A.wait_for_timeout(3000)
    # ---------- الهاتف (جهاز ثاني) ----------
    M = new_page(b, 390, 844, errs=errs, name="M", android=True)
    M.add_init_script("window.__share=[];")
    login(M); synced(M); M.wait_for_timeout(1500)
    M.evaluate("(()=>{window.__share=[];window.Capacitor.Plugins.Share={share:async(o)=>{window.__share.push(o)}}})()")
    open_wo(M, pid)
    T("الهاتف: الطلبية متزامنة من الكمبيوتر", L(M, "st:bolts") and L(M, "st:bolts")["q"] == 130 and L(M, "ac:co") and L(M, k) and L(M, k)["q"] == 16, lines(M)[:5])
    a = audit(M, "wo-phone")
    T("الهاتف 390: لا تجاوز أفقي ولا عناصر خارج الشاشة ولا تمرير أفقي", a["docOver"] <= 1 and not a["out"] and not a["scrollers"] and not a["clipped"], {k: a[k] for k in ("docOver", "out", "scrollers", "clipped")})
    sw = M.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
    T("الهاتف: عرض الصفحة = عرض الشاشة", sw <= 1, sw)
    small = M.evaluate("[...document.querySelectorAll('#wo-host button,#wo-host input,#wo-host select')].filter(e=>e.getClientRects().length&&e.type!=='checkbox').map(e=>e.getBoundingClientRect()).filter(r=>r.height<38).length")
    T("الهاتف: أهداف اللمس 38px+", small == 0, small)
    act(M, '[data-woa="wa"]'); M.wait_for_timeout(600)
    sh = M.evaluate("window.__share")
    T("الهاتف: واتساب يفتح المشاركة بنص الطلبية", len(sh) == 1 and "طلبية الورشة" in sh[0].get("text", "") and "…. اكسسوارات DC …." in sh[0]["text"], sh)
    M.evaluate("document.querySelector('#wo-host [data-w=\"str\"]').scrollIntoView({block:'center'})"); M.wait_for_timeout(300)
    M.screenshot(path="out/wo_phone_dc.png")
    M.evaluate("window.scrollTo(0,0)"); M.wait_for_timeout(200); M.screenshot(path="out/wo_phone_top.png")
    M.evaluate("document.querySelector('#wo-host [data-sec=\"steel\"]').scrollIntoView()"); M.wait_for_timeout(200); M.screenshot(path="out/wo_phone_steel.png")
    for w, h in [(320, 568), (360, 800), (412, 915), (800, 360)]:
        M.set_viewport_size({"width": w, "height": h}); M.wait_for_timeout(500)
        sw = M.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
        out = M.evaluate("[...document.querySelectorAll('#wo-host *')].filter(e=>e.getClientRects().length&&!e.closest('.wo-phost')).map(e=>e.getBoundingClientRect()).filter(r=>r.left<-1||r.right>innerWidth+1).length")
        T("الهاتف %dx%d: بلا تجاوز" % (w, h), sw <= 1 and out == 0, [sw, out])
    M.set_viewport_size({"width": 390, "height": 844}); M.wait_for_timeout(300)
    M.evaluate("(()=>{const e=document.querySelector('#wo-host [data-w=\"prices\"]');e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))})()"); M.wait_for_timeout(500)
    M.evaluate("document.querySelector('#wo-host [data-sec=\"dc\"] .wo-lines').scrollIntoView({block:'center'})"); M.wait_for_timeout(300); M.screenshot(path="out/wo_phone_prices.png")
    sw = M.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
    T("الهاتف مع الأسعار: بلا تجاوز", sw <= 1, sw)
    M.evaluate("(()=>{const e=document.querySelector('#wo-host [data-w=\"prices\"]');e.checked=false;e.dispatchEvent(new Event('change',{bubbles:true}))})()"); M.wait_for_timeout(300)
    # صلاحية الأسعار: محاسب/فني بدون عرض الفواتير
    T("الأسعار مخفية لمن لا يملك عرض الفواتير", M.evaluate("(()=>{const o=PermissionService.can;PermissionService.can=p=>p==='invoices.view'?false:o.call(PermissionService,p);uiWorkshop.render();return new Promise(r=>setTimeout(()=>{const n=document.querySelectorAll('#wo-host [data-w=\"prices\"]').length;PermissionService.can=o;r(n)},800))})()") == 0)
    # إعادة الضبط
    M.evaluate("window.uiConfirm=()=>Promise.resolve(true)")
    act(M, '[data-woa="reset"]'); M.wait_for_timeout(600)
    T("إعادة الضبط ترجع القيم التلقائية", L(M, "dc:fh") is None and L(M, "st:bolts")["q"] == bom["bolts"]["n"])
    T("لا أخطاء JavaScript", not errs, errs[:5])
finally:
    srv.terminate()
print("%d/%d" % (sum(res), len(res)))
