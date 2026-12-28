# بيئة اختبار الموبايل: Postgres حقيقي + خادم محاكاة + بيانات تجريبية معزولة (لا تلمس الإنتاج)
import json, subprocess, time, sys, os, psycopg2
sys.path.insert(0, "/home/claude/ui17")
from seed import seed
URL = os.environ.get("UNI_URL", "file:///home/claude/app/index.html")
CFG = "window.UNI_CLOUD_CONFIG={url:'http://localhost:54322',key:'sb_publishable_TEST',recheck:600000,syncEvery:600000};"
AUDIT = open(os.path.join(os.path.dirname(__file__), "audit.js"), encoding="utf8").read()
OUT = os.path.join(os.path.dirname(__file__), "out"); os.makedirs(OUT, exist_ok=True)
SIZES = [(320,568),(360,640),(360,740),(360,800),(375,667),(390,844),(393,873),(412,915),(430,932),(480,960),(600,960),(768,1024),(800,360),(915,412),(1024,768),(1366,768),(1920,1080)]
def start_env():
    subprocess.run(["bash", "/home/claude/pgup.sh"], capture_output=True)
    subprocess.run(["python3", "/home/claude/v2/tests/reset_db.py"], capture_output=True)
    subprocess.run("pkill -f mock_supabase_v2.cjs", shell=True); time.sleep(.3)
    srv = subprocess.Popen(["node", "mock_supabase_v2.cjs"], cwd="/home/claude/v2/tests", stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.2)
    return srv
def db():
    c = psycopg2.connect("host=/tmp port=55432 user=postgres dbname=uni2"); c.autocommit = True; return c
def new_page(b, w=390, h=844, mobile=True, dark=False, errs=None, name="M", android=False):
    kw = dict(viewport={'width': w, 'height': h}, color_scheme="dark" if dark else "light")
    if mobile: kw.update(is_mobile=True, has_touch=True, device_scale_factor=2.625)
    c = b.new_context(**kw); q = c.new_page(); q.add_init_script(CFG)
    if android: q.add_init_script(ANDROID_MOCK)
    if errs is not None: q.on("pageerror", lambda e: errs.append(name + ": " + str(e) + ((" @" + (e.stack or "").split("\n")[1].strip()) if os.environ.get("ESTACK") and e.stack else "")))
    q.goto(URL); q.wait_for_selector("#g-login", timeout=20000); return q
ANDROID_MOCK = """window.__back=[];window.__exitApp=0;window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android',Plugins:{
 App:{getInfo:async()=>({version:'2.3.0'}),addListener:(ev,f)=>{(window.__capL=window.__capL||{})[ev]=f;return Promise.resolve({remove(){}})},exitApp:()=>{window.__exitApp++},minimizeApp:()=>{window.__exitApp++}},
 Filesystem:{addListener:async()=>({remove(){}})},FileOpener:{}}};window.__pressBack=function(){var f=window.__capL&&window.__capL.backButton;if(f)f({canGoBack:false});return !!f};"""
def login(q, e="qassam@uni.test", pw="Owner12345pw"):
    q.fill("#g-email", e); q.fill("#g-pw", pw); q.click("#g-go"); q.wait_for_function("document.getElementById('ugate').hidden", timeout=20000); q.wait_for_timeout(700)
def ok_dlg(q, ms=500):
    q.click(".uadm-dlg [data-ok]"); q.wait_for_timeout(ms)
def synced(q):
    q.wait_for_function("window.UniSync && !window.UniSync.state().busy && window.UniSync.state().last>0", timeout=90000); q.wait_for_timeout(600)
EXTRA_DATA = r"""(async()=>{
 const items=[];for(let i=0;i<18;i++)items.push({n:'صنف تجريبي رقم '+(i+1)+(i%5==0?' — ألواح شمسية أحادية البلورة عالية الكفاءة بإطار ألمنيوم':''),q:String(1+i%4),p:String(120+i*37.5),w:String(i%3?5:12),u:'y',c:String(80+i*20)});
 const no='UP-7001';await store.save(no,{meta:{kind:'u',doc:'qt',no:no,cust:'شركة الأفق الواسع للطاقة المتجددة والمقاولات العامة — فرع الخليل',date:'2026-12-20',total:'123,456,789.50'},
  data:{dtype:'qt',no:no,cust:'شركة الأفق الواسع للطاقة المتجددة والمقاولات العامة — فرع الخليل',addr:'الخليل — شارع عين سارة — بناية الريان الطابق الثالث',date:'2026-12-20',cur:'₪',tax:'16',disc:'1250.75',items:items,
   notes:'ملاحظة طويلة جداً لاختبار الالتفاف: '+'يشمل السعر التوريد والتركيب والتشغيل والفحص النهائي وتسليم النظام وتدريب المستخدم على المتابعة اليومية. '.repeat(4)}});
 const PR=UNI.prGet();const p={id:'pLong1',name:'مشروع منظومة هايبرد ضخمة لمصنع الألبان والأجبان الحديث في المنطقة الصناعية الجنوبية — المرحلة الثانية',phone:'0599123456',place:'الخليل — المنطقة الصناعية',cur:'₪',notes:'',created:Date.now(),pay:[{id:'py1',d:'2026-12-01',a:'12500000.75',n:'دفعة أولى كبيرة جداً'}],exp:[{id:'ex1',d:'2026-12-02',a:'350000',n:'مصروف نقل ورافعة'}],excl:{},settled:'',split:[]};
 PR.projects.push(p);PR.map[no]=p.id;await UNI.prCommit();return true})()"""
def setup_data(b, errs):
    A = new_page(b, 1366, 900, mobile=False, errs=errs, name="A"); login(A)
    A.evaluate("UniSync.stop()"); seed(A); A.evaluate(EXTRA_DATA); A.reload(); A.wait_for_selector("#g-login"); login(A)
    A.wait_for_selector(".uadm-dlg", timeout=20000); ok_dlg(A, 1500); synced(A)
    # مطالبة فيها بنود وأجهزة
    A.evaluate("""(()=>{const cl=ClaimsCore.blank({});cl.project='pLong1';cl.body.customer={title:'السيد',name:'عبد الرحمن محمد عبد الله الجعبري',phone:'0599000000',address:'الخليل'};
     cl.body.project.desc='هايبرد 30 kW + تخزين 64 kWh';for(let i=0;i<8;i++)cl.fin.items.push({id:'i'+i,n:'بند مطالبة رقم '+(i+1),a:String(1500*(i+1))});
     cl.fin.terms=[{id:'t1',m:'cash',by:'pct',pct:'50',note:'نقداً'},{id:'t2',m:'cheques',by:'pct',pct:'50',note:'شيكات لمدة 6 أشهر'}];
     for(let i=0;i<5;i++)cl.body.annex.rows.push({id:'r'+i,n:'بطارية ليثيوم 16 كيلوواط ساعة',serial:'TS022A0302263406'+i,qty:'1',cat:'batteries',warranties:[{type:'product',dur:'10',unit:'y'}]});
     ClaimsStore.put(cl);return cl.id})()""")
    A.evaluate("UniSync.now()"); A.wait_for_timeout(2500)
    return A
def audit(q, name, frame=None):
    tgt = frame or q
    return tgt.evaluate(AUDIT + "(%s)" % json.dumps(name))
