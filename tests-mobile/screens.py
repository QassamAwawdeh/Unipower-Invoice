# الشاشات والنوافذ التي يمر عليها الفحص — كل شاشة: (الاسم، دالة الفتح، دالة الإغلاق)
import json
def w(q, ms=500): q.wait_for_timeout(ms)
def go(k):
    def f(q): q.evaluate("uiGo(%s)" % json.dumps(k)); w(q, 700)
    return f
def js(code, ms=600):
    def f(q): q.evaluate(code); w(q, ms)
    return f
def close_dlgs(q):
    q.evaluate("""(()=>{document.querySelectorAll('.uadm-dlg [data-x]').forEach(b=>b.click());
     ['modal','cmodal','smodal','amodal','setmodal','pmodal'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true});
     const m=document.getElementById('u-more');if(m&&!m.hidden&&window.uiGo)document.querySelector('#u-more [data-x],#u-more .close')?.click();
     const bp=document.getElementById('u-bellpop');if(bp)bp.hidden=true})()"""); w(q, 300)
def open_proj(q):
    q.evaluate("uiGo('proj')"); w(q, 500); q.evaluate("UNI.openProject('pLong1')"); w(q, 800)
def proj_sec(sec):
    def f(q):
        open_proj(q); q.evaluate("(()=>{const b=document.querySelector('#viewP [data-a=sec][data-s=%s],#viewP [data-sec=%s]');if(b)b.click()})()" % (sec, sec)); w(q, 600)
    return f
def editor_u(q):
    q.evaluate("uiGo('sales')"); w(q, 500)
    q.evaluate("(async()=>{if(window.UNI&&UNI.openDoc)return UNI.openDoc('UP-7001');})()"); w(q, 900)
def claims_edit(q):
    q.evaluate("uiGo('claims')"); w(q, 600); q.evaluate("uiClaims.open(ClaimsStore.all()[0].id)"); w(q, 1200)
def claims_pv(q):
    claims_edit(q); q.evaluate("(()=>{const b=document.querySelector('[data-mt=pv]');if(b&&b.offsetParent)b.click()})()"); w(q, 900)
def admin_tab(t):
    def f(q): q.evaluate("uiGo('admin')"); w(q, 900); q.evaluate("(()=>{const b=document.querySelector('#viewAdm .u-tabs [data-tab=%s]');if(b)b.click()})()" % t); w(q, 1200)
    return f
def settings_sec(s):
    def f(q): q.evaluate("uiGo('settings')"); w(q, 500); q.evaluate("(()=>{const b=document.querySelector('#viewSet [data-sec=%s]');if(b)b.click()})()" % s); w(q, 600)
    return f
SCREENS = [
 ("home", go("home"), None),
 ("more", go("more"), close_dlgs),
 ("bell", js("document.getElementById('u-bell')&&document.getElementById('u-bell').click()", 900), close_dlgs),
 ("projects", go("proj"), None),
 ("project-detail", open_proj, None),
 ("project-new-modal", js("uiGo('proj');setTimeout(()=>{const b=document.querySelector('#viewP [data-a=new],#viewP #pNew,#viewP .u-ph .pri');b&&b.click()},300)", 1200), close_dlgs),
 ("ledger", go("ledger"), None),
 ("sales-editor", editor_u, None),
 ("sales-preview", js("uiGo('sales');setTimeout(()=>{const t=document.querySelector('#viewU .m-etabs [data-pane=pv]');t&&t.offsetParent&&t.click()},300)", 1400), js("(()=>{const t=document.querySelector('#viewU .m-etabs [data-pane=form]');t&&t.offsetParent&&t.click()})()",300)),
 ("ms-editor", go("ms"), None),
 ("saved-modal", go("saved"), close_dlgs),
 ("catalog-modal", go("cat"), close_dlgs),
 ("saveas-modal", js("uiGo('sales');setTimeout(()=>document.getElementById('bAs')&&document.getElementById('bAs').click(),300)", 1200), close_dlgs),
 ("settings-theme", settings_sec("theme"), None),
 ("settings-cloud", settings_sec("cloud"), None),
 ("settings-company", settings_sec("company"), None),
 ("settings-docs", settings_sec("docs"), None),
 ("settings-backup", settings_sec("backup"), None),
 ("settings-about", settings_sec("about"), None),
 ("admin-overview", admin_tab("overview"), None),
 ("admin-members", admin_tab("members"), None),
 ("admin-roles", admin_tab("roles"), None),
 ("admin-audit", admin_tab("audit"), None),
 ("admin-org", admin_tab("org"), None),
 ("me", go("me"), None),
 ("claims-list", go("claims"), None),
 ("claims-editor", claims_edit, None),
 ("claims-preview", claims_pv, None),
 ("claims-equip", js("uiGo('claims');setTimeout(()=>{document.querySelector('[data-cltab=equip]')?.click()},500)", 1200), None),
 ("claims-new-dialog", js("uiGo('claims');setTimeout(()=>{document.querySelector('[data-cl=new]')?.click()},500)", 1300), close_dlgs),
 ("solar", go("solar"), None),
]
