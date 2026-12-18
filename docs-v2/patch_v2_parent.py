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
open(P,'w',encoding='utf8').write(s)
print('v2 parent patch; missing:',miss)
