# النسخة التجريبية المحلية: بدون دخول ولا سحابة
import sys,os,json
sys.path.insert(0,os.path.dirname(__file__))
from harness import *
from playwright.sync_api import sync_playwright
res=[]
def T(n,ok,info=""):
    res.append(bool(ok));print(("OK   " if ok else "FAIL ")+n+((" — "+str(info)[:300]) if info and not ok else ""),flush=True)
errs=[];reqs=[]
with sync_playwright() as p:
  b=p.chromium.launch()
  for w,h,mob in [(1366,860,False),(390,844,True)]:
    kw=dict(viewport={'width':w,'height':h})
    if mob: kw.update(is_mobile=True,has_touch=True,device_scale_factor=2.625)
    c=b.new_context(**kw);q=c.new_page();q.add_init_script("window.UNI_LOCAL_ONLY=true;")
    q.on("pageerror",lambda e:errs.append(str(e)));q.on("request",lambda r:reqs.append(r.url) if ("supabase" in r.url or "54322" in r.url) else None)
    q.goto(URL);q.wait_for_timeout(3500)
    T("%d: لا شاشة دخول"%w, not q.evaluate("!!document.querySelector('#g-login')") and not q.evaluate("document.body.classList.contains('g-locked')"))
    T("%d: الرئيسية ظاهرة"%w, q.evaluate("!!document.querySelector('#viewH')&&!document.querySelector('#viewH').hidden"))
    q.evaluate("UNI.newProjDlg&&0");
    pid=q.evaluate("(()=>{const P=UNI.PR;const id='pT'+Date.now();P.projects.push({id:id,name:'مشروع محلي',phone:'',place:'',cur:'₪',notes:'',created:Date.now(),pay:[],exp:[],excl:{},settled:'',split:[]});UNI.prCommit();return id})()")
    q.wait_for_timeout(600);q.evaluate("UNI.openProject('%s')"%pid);q.wait_for_timeout(800)
    q.click('#viewP [data-a="sec"][data-s="wo"]');q.wait_for_selector("#wo-host .wo-bar",timeout=8000)
    q.evaluate("(()=>{const e=document.querySelector('#wo-host [data-w=\"str\"]');e.value='2';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()");q.wait_for_timeout(500)
    T("%d: طلبية الورشة تشتغل محلياً"%w, q.evaluate("uiWorkshop.state.r.lines.some(l=>l.key==='dc:fh'&&l.q===2)"))
    q.wait_for_timeout(1500)
    T("%d: الحفظ محلي"%w, "dc:fh" in json.dumps(q.evaluate("JSON.parse(localStorage.getItem('uni_projects'))")) or q.evaluate("JSON.stringify(UNI.PR).includes('\"str\":2')"))
    T("%d: الإدارة والملف الشخصي مخفية"%w, not q.evaluate("PermissionService.can('member.approve')") and q.evaluate("PermissionService.can('invoices.edit')"))
    q.wait_for_timeout(2000)
  T("ولا طلب للسحابة", not reqs, reqs[:5])
  T("لا أخطاء JavaScript", not errs, errs[:5])
print("%d/%d"%(sum(res),len(res)))
