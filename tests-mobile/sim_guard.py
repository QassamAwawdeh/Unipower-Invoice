# محاكاة الحادثة والاسترجاع: جهاز أصلي، برنامج تجريبي بمجلد بيانات فاضي وسجل مزامنة مشترك، استرجاع SQL، ثم تعافي الجهاز الأصلي
import sys,os,json,subprocess,re
sys.path.insert(0,os.path.dirname(__file__))
from harness import *
from playwright.sync_api import sync_playwright
DATA_RE="^(uinv:|uni_projects$|uni_cat$|uni_claims$|unipower\\.solar|uni_stamp)"
def sql(q):
    return subprocess.run(["psql","-h","localhost","-p","55432","-U","postgres","-d","uni2","-At","-c",q],capture_output=True,text=True).stdout.strip()
def counts():
    return sql("select (select count(*) from projects where not deleted)||'/'||(select count(*) from documents where not deleted)||'/'||(select count(*) from payments where not deleted)||'/'||(select count(*) from documents)")
srv=start_env();errs=[]
try:
 with sync_playwright() as p:
  b=p.chromium.launch();A=setup_data(b,errs)
  A.evaluate("UniSync.now()");A.wait_for_timeout(3000)
  print("cloud before (proj/docs/pays/docs_all):",counts())
  local0=A.evaluate("(async()=>({p:UNI.PR.projects.length,d:(await window.store.list()).length}))()");print("local before",local0)
  snap=A.evaluate("JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter(k=>new RegExp(%s).test(k)).map(k=>[k,localStorage.getItem(k)])))"%json.dumps(DATA_RE))
  t0=sql("select now()")
  # البرنامج التجريبي: نفس سجل المزامنة والجلسة، مجلد بيانات فاضي
  A.evaluate("(()=>{UniSync.stop();Object.keys(localStorage).filter(k=>new RegExp(%s).test(k)).forEach(k=>localStorage.removeItem(k))})()"%json.dumps(DATA_RE))
  A.reload();A.wait_for_timeout(9000)
  try: A.evaluate("UniSync.now()")
  except Exception as e: print("sync err",e)
  A.wait_for_timeout(6000)
  print("cloud after test app:",counts())
  print("guard dialog:",A.evaluate("[...document.querySelectorAll('.uadm-dlg')].map(d=>d.innerText.slice(0,90))"))
  A.evaluate("(()=>{const b=[...document.querySelectorAll('.uadm-dlg button')].find(x=>x.textContent.includes('لا تحذف'));if(b)b.click()})()");A.wait_for_timeout(500)
  A.evaluate("UniSync.now()");A.wait_for_timeout(5000)
  print("cloud after 'no' + resync:",counts())
  raise SystemExit
  # الاسترجاع SQL
  s2=open("/home/claude/recovery/UniPower-Restore-Step2-Restore.sql").read().replace("timestamptz '2026-12-28 16:00:00+00'","timestamptz '%s'"%t0)
  open("/tmp/s2.sql","w").write(s2);print(subprocess.run(["psql","-h","localhost","-p","55432","-U","postgres","-d","uni2","-At","-f","/tmp/s2.sql"],capture_output=True,text=True).stdout.replace("\n"," "))
  print("cloud after restore:",counts())
  # الجهاز الأصلي: مجلد البيانات سليم، و AppData مُعاد تسميته (لا سجل مزامنة ولا جلسة)
  A.evaluate("(()=>{UniSync.stop();localStorage.clear();const s=%s;Object.keys(s).forEach(k=>localStorage.setItem(k,s[k]))})()"%snap)
  A.reload();A.wait_for_selector("#g-login",timeout=20000);login(A)
  A.wait_for_timeout(4000)
  dl=A.evaluate("[...document.querySelectorAll('.uadm-dlg')].map(d=>d.innerText.slice(0,300))")
  print("dialogs:",dl)
  btn=A.locator(".uadm-dlg button",has_text="احفظ نسخة واستبدل")
  print("replace btn:",btn.count())
  if btn.count(): btn.first.click()
  A.wait_for_timeout(12000);synced(A)
  local1=A.evaluate("(async()=>({p:UNI.PR.projects.length,d:(await window.store.list()).length,names:(await window.store.list()).map(r=>r.id).sort().join(',')}))()")
  print("local after recovery",local1)
  print("cloud after recovery:",counts())
  print("errs",errs[:3])
finally:srv.terminate()
