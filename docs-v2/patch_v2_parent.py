# UniPower 2.0 — يُطبَّق بعد patch_parent.py (1.7/1.8): يضيف بوابة الدخول، الخدمات، الإدارة، الملف الشخصي، الجرس.
# يزيل مزامنة 1.8 (سجلات عامة) لأن 2.0 تستبدلها بقاعدة بيانات علائقية وصلاحيات حقيقية (المرحلة 2).
import sys
P=sys.argv[1]
s=open(P,encoding='utf8').read()
miss=[]
def R(a,b,cnt=1):
    global s
    if a not in s: miss.append(a[:90]); return
    s=s.replace(a,b,cnt)
R('<script src="ui/sync.js" defer></script>',
  '<script src="services/core.js" defer></script>\n<script src="services/auth.js" defer></script>\n<script src="services/org.js" defer></script>\n<script src="ui/gate.js" defer></script>\n<script src="ui/admin.js" defer></script>\n<script src="ui/dev.js" defer></script>')
R('<button type="button" class="icon ghost u-cloudbtn" id="u-cloud" title="المزامنة السحابية" aria-label="المزامنة السحابية"><svg class="u-ic" viewBox="0 0 24 24" data-i="cloud-off"></svg><i class="cdot" hidden></i></button>',
  '<span class="u-bellwrap"><button type="button" class="icon ghost u-bell" id="u-bell" hidden aria-label="الإشعارات"></button><div id="u-bellpop" class="u-bellpop" hidden></div></span><button type="button" class="icon ghost u-userbtn" id="u-user" hidden aria-label="الملف الشخصي"></button>')
R('<div class="wrap" id="viewSet" hidden></div>','<div class="wrap" id="viewSet" hidden></div><div class="wrap" id="viewAdm" hidden></div><div class="wrap" id="viewMe" hidden></div>')
R('function showView(v){\n','function showView(v){\n if(window.uiCanView&&!window.uiCanView(v))return;\n')
R('hv=v==="h",sv2=v==="set";$("viewH").hidden=!hv;$("viewSet").hidden=!sv2;','hv=v==="h",sv2=v==="set",av=v==="adm"||v==="me";$("viewH").hidden=!hv;$("viewSet").hidden=!sv2;$("viewAdm").hidden=v!=="adm";$("viewMe").hidden=v!=="me";')
R('$("viewU").hidden=m||s||pv||lv||hv||sv2;','$("viewU").hidden=m||s||pv||lv||hv||sv2||av;')
# بند «الإدارة» في القائمة الجانبية وقائمة «المزيد»
R('<span class="sb-t">إدارة الأصناف</span></button></nav>','<span class="sb-t">إدارة الأصناف</span></button><button class="sb-i" type="button" data-go="admin" title="الإدارة" hidden><svg class="u-ic" viewBox="0 0 24 24" aria-hidden="true" data-i="shield-check"></svg><span class="sb-t">الإدارة</span></button></nav>')
R('<button type="button" data-go="settings"><svg class="u-ic" viewBox="0 0 24 24" data-i="settings"></svg>الإعدادات</button>','<button type="button" data-go="admin" hidden><svg class="u-ic" viewBox="0 0 24 24" data-i="shield-check"></svg>الإدارة</button><button type="button" data-go="me"><svg class="u-ic" viewBox="0 0 24 24" data-i="user-round"></svg>الملف الشخصي</button><button type="button" data-go="settings"><svg class="u-ic" viewBox="0 0 24 24" data-i="settings"></svg>الإعدادات</button>')

# ---------- المرحلة 2: ربط البيانات المحلية بالمزامنة السحابية ----------
R('<script src="ui/dev.js" defer></script>','<script src="ui/dev.js" defer></script>\n<script src="services/sync.js" defer></script>')
# أي حفظ محلي يطلب مزامنة قريبة
R(' return await window.store.save(no,payload,opts);}',' var __k=await window.store.save(no,payload,opts);if(window.UniSync)window.UniSync.soon();return __k;}')
R('var prT=null;function prSave(){clearTimeout(prT);prT=setTimeout(prSaveNow,150)}','var prT=null;function prSave(){clearTimeout(prT);prT=setTimeout(function(){prSaveNow().then(function(){if(window.UniSync)window.UniSync.soon()})},150)}')
R('else if(d.op==="set"){reply({ok:await solarSet(d.data)})}','else if(d.op==="set"){reply({ok:await solarSet(d.data)});if(window.UniSync)window.UniSync.soon()}')
R('function catSave(){clearTimeout(catT);catT=setTimeout(function(){window.store.catSet(CAT).catch(function(){})},300)}','function catSave(){clearTimeout(catT);catT=setTimeout(function(){window.store.catSet(CAT).then(function(){if(window.UniSync)window.UniSync.soon()}).catch(function(){})},300)}')
# الترقيم: من الخادم عند تفعيل السحابة، ورقم مؤقت بدون اتصال
R(' pre=pre||"UP";var mx=0,re=new RegExp("^"+pre+"-(\\\\d+)$","i");\n try{(await window.store.list()).forEach(function(r){var m=re.exec(r.id);if(m)mx=Math.max(mx,parseInt(m[1],10))})}catch(e){}\n return pre+"-"+String(mx+1).padStart(4,"0");',
  ' pre=pre||"UP";var mx=0,re=new RegExp("^"+pre+"-(\\\\d+)$","i");\n try{(await window.store.list()).forEach(function(r){var m=re.exec(r.id);if(m)mx=Math.max(mx,parseInt(m[1],10))})}catch(e){}\n if(window.UniSync&&window.UniSync.active()){try{return await window.UniSync.nextNo(pre,mx)}catch(e){}}\n return pre+"-"+String(mx+1).padStart(4,"0");')
# المستندات المفتوحة في المحرر + تحديثها عند إعادة الترقيم من الخادم
R('get curProj(){return curProj}};','get curProj(){return curProj},openKeys:function(){return {u:curId,m:curIdM}},onRenumber:function(oldK,newK,no){if(curId===oldK){curId=newK;curNo=no;$("no").value=no;preview()}if(curIdM===oldK){curIdM=newK;curNoM=no;$("mno").value=no;previewM()}if(PR.map[oldK]!==undefined){PR.map[newK]=PR.map[oldK];delete PR.map[oldK]}}};')

# ---------- المطالبات المالية والأجهزة والكفالات ----------
R('<script src="services/sync.js" defer></script>','<script src="services/sync.js" defer></script>\n<script src="claims/core.js" defer></script>\n<script src="claims/store.js" defer></script>\n<script src="claims/doc.js" defer></script>\n<script src="claims/ui.js" defer></script>')
R('<div class="wrap" id="viewMe" hidden></div>','<div class="wrap" id="viewMe" hidden></div><div class="wrap cl-wrap" id="viewClaims" hidden></div>')
R('av=v==="adm"||v==="me";$("viewH").hidden=!hv;$("viewSet").hidden=!sv2;$("viewAdm").hidden=v!=="adm";$("viewMe").hidden=v!=="me";','av=v==="adm"||v==="me"||v==="cl";$("viewH").hidden=!hv;$("viewSet").hidden=!sv2;$("viewAdm").hidden=v!=="adm";$("viewMe").hidden=v!=="me";$("viewClaims").hidden=v!=="cl";')
# القائمة الجانبية: بعد المشاريع
R('<span class="sb-t">إدارة الأصناف</span></button><button class="sb-i" type="button" data-go="admin"','<span class="sb-t">إدارة الأصناف</span></button><button class="sb-i" type="button" data-go="claims" title="المطالبات المالية" aria-label="المطالبات المالية"><svg class="u-ic" viewBox="0 0 24 24" data-i="file-badge"></svg><span class="sb-t">المطالبات المالية</span></button><button class="sb-i" type="button" data-go="admin"')
R('<button type="button" data-go="admin" hidden><svg class="u-ic"','<button type="button" data-go="claims"><svg class="u-ic" viewBox="0 0 24 24" data-i="file-badge"></svg>المطالبات المالية</button><button type="button" data-go="admin" hidden><svg class="u-ic"')
# المشروع: زر وتبويبان
R('<button data-a="nsol">☀️ منصة</button>\')+\'</div>\';','<button data-a="nsol">☀️ منصة</button>\'+(window.uiClaims?window.uiClaims.projectBtn(pid):""))+\'</div>\';')
R('["set","تصفية الحساب"]];','["set","تصفية الحساب"]].concat(window.uiClaims?window.uiClaims.projectTabs():[]);')
R('else h+=secSet(p,d,s);','else if(sec==="claims")h+=(window.uiClaims?window.uiClaims.projectTab(p,s):"");else if(sec==="equip")h+=(window.uiClaims?window.uiClaims.projectEquip(p):"");else h+=secSet(p,d,s);')
# محررات الفواتير: زر «مطالبة مالية»
R('<button id="toInv" type="button" style="display:none">🔁 تحويل عرض السعر إلى فاتورة</button>','<button id="toInv" type="button" style="display:none">🔁 تحويل عرض السعر إلى فاتورة</button><button type="button" data-clfrom="u" title="إنشاء مطالبة مالية من هذا المستند">🧾 مطالبة مالية</button>')
R('<button id="mdlImg" type="button">🖼 تحميل الفاتورة كصورة</button></div>','<button id="mdlImg" type="button">🖼 تحميل الفاتورة كصورة</button><button type="button" data-clfrom="m" title="إنشاء مطالبة مالية من هذه الفاتورة">🧾 مطالبة مالية</button></div>')
R('openKeys:function(){return {u:curId,m:curIdM}},','openKeys:function(){return {u:curId,m:curIdM}},getEdit:function(k){return k==="m"?{key:curIdM,no:$("mno").value}:{key:curId,no:$("no").value}},nextNo:nextNo,amountWords:amountWords,')
# النسخ الاحتياطي يشمل المطالبات والأجهزة والكفالات
R('var pack={format:"unipower-backup",version:2,exportedAt:new Date().toISOString(),invoices:inv,items:CAT,stamp:STAMP,projects:PR,solar:solar};','var pack={format:"unipower-backup",version:2,exportedAt:new Date().toISOString(),invoices:inv,items:CAT,stamp:STAMP,projects:PR,solar:solar,claims:window.ClaimsStore&&window.ClaimsStore.ready()?window.ClaimsStore.data():null};')
R(' var addP=0;if(pm){',' var clR=window.ClaimsStore&&pack.claims?window.ClaimsStore.mergeBackup(pack.claims):null;if(clR&&(clR.added||clR.kept))setTimeout(function(){if(window.uiToast)window.uiToast("المطالبات: أُضيف "+clR.added+(clR.kept?" — وأُبقيت "+clR.kept+" مطالبة محلية كما هي (لا استبدال صامت)":""),"info",7000)},800);\n var addP=0;if(pm){')
open(P,'w',encoding='utf8').write(s)
print('v2 parent patch; missing:',miss)
