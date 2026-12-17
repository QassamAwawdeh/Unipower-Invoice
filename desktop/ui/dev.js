/* UniPower 2.0 — أدوات المطوّر (تظهر فقط لحساب عليه علامة «مطوّر» على الخادم، تُمنح من SQL Editor فقط)
   - معاينة البرنامج بصلاحيات أي دور (تقلّل الصلاحيات في الواجهة فقط، وتُسجَّل في سجل النشاطات)
   - معلومات تقنية من الجهاز والخادم
   - محاكاة انقطاع الإنترنت وانتهاء مدة التفويض
   - إعادة تحقق فورية من الصلاحيات */
(function(){
"use strict";
var C=window.UniCloud,A=window.AuthService,O=window.OrganizationService,P=window.PermissionService;
function $(id){return document.getElementById(id)}
function ic(n,c){return window.uIcon?window.uIcon(n,c):""}
function esc(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function toast(t,k){if(window.uiToast)window.uiToast(t,k)}
function errText(x){return window.uiAdmin&&window.uiAdmin.errText?window.uiAdmin.errText(x):(x&&x.message)||"تعذّر"}
function fmt(ms){if(!ms||ms<0)return "—";var m=Math.round(ms/60000);return m<60?m+" دقيقة":(Math.floor(m/60)+" ساعة "+(m%60?m%60+" دقيقة":""))}
function dt(v){if(!v)return "—";var d=new Date(v);return isNaN(d)?String(v):d.toLocaleString("ar",{dateStyle:"medium",timeStyle:"short"})}
var DEVINFO=null;

/* ---------- الزر في الشريط العلوي ---------- */
function ensureBtn(){var b=$("u-dev");if(b)return b;var anchor=document.querySelector(".u-bellwrap")||$("u-user");if(!anchor)return null;
 b=document.createElement("button");b.type="button";b.id="u-dev";b.className="icon ghost u-devbtn";b.title="أدوات المطوّر";b.setAttribute("aria-label","أدوات المطوّر");b.innerHTML=ic("code-xml");b.hidden=true;
 anchor.parentNode.insertBefore(b,anchor);b.onclick=openPanel;return b}
function ensurePill(){var p=$("u-devpill");if(p)return p;p=document.createElement("div");p.id="u-devpill";p.className="u-devpill";p.setAttribute("role","status");p.hidden=true;document.body.appendChild(p);
 p.addEventListener("click",async function(e){var t=e.target.closest("button");if(!t)return;
  if(t.dataset.a==="end"){t.disabled=true;await P.endPreview();toast("انتهت المعاينة — رجعت لصلاحياتك الكاملة","ok")}
  else if(t.dataset.a==="sim"){C.sim.offline=false;C.emit("sim",false);toast("أُوقفت محاكاة الانقطاع","ok");if(window.uiGate)window.uiGate.recheck()}
  else if(t.dataset.a==="panel")openPanel()});return p}
function paint(){var dev=P.isDeveloper()&&window.uiGate&&window.uiGate.isUnlocked(),b=ensureBtn(),p=ensurePill(),pv=dev?P.preview():null,sim=dev&&C.sim.offline;
 if(b)b.hidden=!dev;document.body.classList.toggle("dev-preview",!!pv);
 if(!pv&&!sim){p.hidden=true;p.innerHTML="";return}
 p.innerHTML=(pv?'<span class="pv">'+ic("scan-eye","sm")+' معاينة كـ <b>'+esc(pv.name)+'</b></span><button type="button" data-a="end">إنهاء المعاينة</button>':'')
  +(sim?'<span class="pv">'+ic("wifi-off","sm")+' محاكاة بدون إنترنت</span><button type="button" data-a="sim">إيقاف</button>':'')
  +'<button type="button" class="ic" data-a="panel" aria-label="أدوات المطوّر">'+ic("code-xml","sm")+'</button>';p.hidden=false}

/* ---------- لوحة المطوّر ---------- */
function roleCards(){var pv=P.preview(),real=P.realRole(),rp=O.rolePerms(),perms=O.permissions();
 var has=function(rk,k){return (rp[rk]||[]).indexOf(k)>=0};
 return '<div class="dev-roles">'+O.roles().filter(function(r){return r.key!=="OWNER"}).map(function(r){var n=(rp[r.key]||[]).length,on=pv&&pv.role===r.key;
  var tags=[["finance.view","الحسابات"],["invoices.view","الفواتير"],["solar.view","المنصات"],["users.view","الإدارة"],["projects.view_all","كل المشاريع"]].map(function(x){return '<span class="'+(has(r.key,x[0])?"y":"n")+'">'+x[1]+'</span>'}).join("");
  return '<div class="dev-role'+(on?" on":"")+'"><div class="h"><b>'+esc(r.name)+'</b><small>'+n+' من '+perms.length+' صلاحية</small></div><div class="tags">'+tags+'</div>'
   +(on?'<button type="button" data-end="1">'+ic("x","sm")+' إنهاء المعاينة</button>':'<button type="button" class="pri" data-pv="'+r.key+'">'+ic("scan-eye","sm")+' عاين كـ'+esc(r.name)+'</button>')+'</div>'}).join("")+'</div>'
  +'<p class="u-muted dev-note">المعاينة تُخفي في البرنامج كل ما لا يملكه هذا الدور، وتقدر تشتغل فعلياً بحدوده (الحفظ حقيقي على بيانات هذا الجهاز). العمليات على الخادم (مثل الإدارة) تبقى بصلاحياتك الحقيقية كـ'+esc(roleName(real))+'. البيانات المحلية لا تُفلتر حسب المشاريع المعيّنة قبل المرحلة 2. كل بدء وإنهاء للمعاينة يُسجَّل في سجل النشاطات.</p>'}
function closeDlg(d){var x=d.querySelector("[data-x]");if(x)x.click();else d.remove()}
function roleName(k){var r=O.roles().filter(function(x){return x.key===k})[0];return r?r.name:k}
function row(k,v,cls){return '<tr><th>'+k+'</th><td'+(cls?' class="'+cls+'"':'')+' dir="auto">'+v+'</td></tr>'}
function infoTable(){var s=A.session()||{},u=A.user()||{},m=O.active()||{},c=O.cached()||{},d=DEVINFO||{},pv=P.preview();
 var cfg=C.cfg,rc=(window.UNI_CLOUD_CONFIG&&window.UNI_CLOUD_CONFIG.recheck)||300000;
 return '<table class="dev-tbl"><tbody>'
  +row("الإصدار",esc(cfg.version)+(d.version&&d.version!==cfg.version?' <small>(الحزمة '+esc(d.version)+')</small>':''))
  +row("القناة",esc(d.channel||(window.store?"—":"web")))
  +row("الخادم",'<code>'+esc(cfg.url)+'</code>')
  +row("الاتصال",C.sim.offline?'<span class="warn">محاكاة انقطاع</span>':(C.online()?'<span class="ok">متصل</span>':'<span class="bad">غير متصل</span>'))
  +row("المستخدم",esc(u.email||"—")+'<br><small><code>'+esc(u.id||"")+'</code></small>')
  +row("الدور الحقيقي",esc(roleName(P.realRole()))+(pv?' — <span class="warn">معاينة كـ'+esc(pv.name)+'</span>':''))
  +row("الشركة",esc(m.org_name||"—"))
  +row("الصلاحيات الفعّالة الآن",P.mine().length+' من '+((m.perms||[]).length)+' (الحقيقية)')
  +row("انتهاء رمز الجلسة",dt(s.expires_at?s.expires_at*1000:0))
  +row("حفظ الجلسة",s&&C.SEC&&C.SEC.kind?(C.SEC.kind()==="os"?"مشفّرة بنظام التشغيل":"تخزين التطبيق"):"—")
  +row("آخر تحقق من الخادم",dt(c.verified_at))
  +row("المتبقي من مدة العمل بدون اتصال",fmt(O.offlineLeft())+' <small>(المدة '+(m.offline_hours||24)+' ساعة)</small>')
  +row("إعادة التحقق الدوري","كل "+fmt(rc))
  +row("الجهاز",esc(d.hostname||"")+' · '+esc(d.platform||"")+'<br><small><code>'+esc((C.LS.get("uni_device_key","")||"").toString().slice(0,16))+'…</code></small>')
  +'</tbody></table><div class="dev-srv" id="dev-srv"><button type="button" data-diag="1">'+ic("refresh-cw","sm")+' فحص من الخادم</button></div>'}
async function serverDiag(box){box.innerHTML='<span class="u-spin sm"></span> جاري الفحص…';
 try{var d=await A.rpc("dev_diag"),m=(d.memberships||[]).filter(function(x){return x.status==="active"})[0]||{},sp=(m.server_perms||[]).slice().sort(),cp=((O.active()||{}).perms||[]).slice().sort();
  var same=JSON.stringify(sp)===JSON.stringify(cp);
  box.innerHTML='<table class="dev-tbl"><tbody>'
   +row("وقت الخادم",dt(d.server_time)+' <small>(فرق الساعة '+Math.round((Date.now()-new Date(d.server_time).getTime())/1000)+' ث)</small>')
   +row("قاعدة البيانات","Postgres "+esc(d.db_version))
   +row("رمز الجلسة ينتهي",dt(d.token_expires))
   +row("دخول حديث (آخر 10 دقائق)",d.recent_auth?'<span class="ok">نعم</span>':'لا — العمليات الحساسة ستطلب كلمة المرور')
   +row("الجلسات النشطة لحسابك",esc(d.active_sessions))
   +row("صلاحياتك على الخادم",sp.length+' — '+(same?'<span class="ok">مطابقة للبرنامج ✓</span>':'<span class="bad">غير مطابقة — اضغط «إعادة تحقق الآن»</span>'))
   +'</tbody></table>'}
 catch(x){box.innerHTML='<span class="bad">'+esc(errText(x))+'</span>'}}
function toolsHtml(){var sim=C.sim.offline;
 return '<div class="dev-tools">'
  +'<div class="dev-tool"><div><b>إعادة تحقق الآن</b><small>يجلب صلاحياتك وحالتك من الخادم فوراً بدل انتظار الدورة (كل 5 دقائق).</small></div><button type="button" data-t="recheck">'+ic("refresh-cw","sm")+' تحقق</button></div>'
  +'<div class="dev-tool"><div><b>محاكاة انقطاع الإنترنت</b><small>البرنامج يتصرف كأنه بدون اتصال (لهذه النافذة فقط). البيانات المحلية تبقى شغالة، وأي طلب للخادم يفشل كأنه بدون إنترنت.</small></div><button type="button" data-t="sim" class="'+(sim?"danger":"")+'">'+ic("wifi-off","sm")+(sim?' إيقاف المحاكاة':' ابدأ المحاكاة')+'</button></div>'
  +'<div class="dev-tool"><div><b>انتهاء مدة العمل بدون اتصال</b><small>يحاكي مرور أكثر من '+(((O.active()||{}).offline_hours)||24)+' ساعة بدون إنترنت، فيظهر قفل «يلزم الاتصال». يحتاج المحاكاة شغالة، ومن شاشة القفل في زر «إيقاف المحاكاة».</small></div><button type="button" data-t="expire"'+(sim?'':' disabled')+'>'+ic("clock","sm")+' حاكِ الانتهاء</button></div>'
  +'</div>'}
function body(){var pv=P.preview();
 return '<div class="dev-panel"><div class="dev-intro">'+ic("code-xml")+'<div><b>أدوات المطوّر</b><small>تظهر لحسابك فقط. لا يستطيع أي مالك أو مسؤول منحها من البرنامج.</small></div></div>'
  +'<h4>'+ic("scan-eye","sm")+' عاين البرنامج كـ…'+(pv?' <span class="tag warn">المعاينة الحالية: '+esc(pv.name)+'</span>':'')+'</h4>'+roleCards()
  +'<h4>'+ic("wrench","sm")+' أدوات</h4>'+toolsHtml()
  +'<h4>'+ic("info","sm")+' معلومات تقنية</h4><div id="dev-info">'+infoTable()+'</div></div>'}
async function openPanel(){if(!P.isDeveloper())return;var old=document.querySelector(".uadm-dlg.dev");if(old)old.remove();
 if(window.store&&window.store.deviceInfo&&!DEVINFO){try{DEVINFO=await window.store.deviceInfo()}catch(e){}}
 var refresh=function(d){var bd=d.querySelector(".bd");bd.innerHTML=body();if(window.uIconize)window.uIconize(bd)};
 window.uiAdmin.modal("أدوات المطوّر",body(),null,{wide:true,cancel:"إغلاق",onOpen:function(d){d.classList.add("dev")},onClick:async function(e,d){var t=e.target.closest("button");if(!t)return;
  try{
   if(t.dataset.pv){t.disabled=true;await P.startPreview(t.dataset.pv);toast("أنت الآن تعاين البرنامج كـ"+roleName(t.dataset.pv),"info");closeDlg(d);return}
   if(t.dataset.end){t.disabled=true;await P.endPreview();toast("انتهت المعاينة","ok");refresh(d);return}
   if(t.dataset.diag){await serverDiag($("dev-srv"));return}
   if(t.dataset.t==="recheck"){t.disabled=true;await window.uiGate.recheck();toast("تم التحقق من الخادم","ok");refresh(d);return}
   if(t.dataset.t==="sim"){if(!C.sim.offline){try{await A.rpc("dev_log",{p_org:O.orgId(),p_action:"dev.simulate_offline",p_detail:{on:true}})}catch(x){}C.sim.offline=true;C.emit("sim",true);toast("بدأت محاكاة انقطاع الإنترنت","warn")}
     else{C.sim.offline=false;C.emit("sim",false);toast("أُوقفت المحاكاة","ok");await window.uiGate.recheck()}refresh(d);return}
   if(t.dataset.t==="expire"){var k=Object.keys(localStorage).filter(function(x){return x.indexOf("uni_ctx_"+((A.user()||{}).id||"-"))===0})[0];
     if(k){var v=JSON.parse(localStorage.getItem(k));v.verified_at=Date.now()-((((O.active()||{}).offline_hours)||24)+1)*3600e3;localStorage.setItem(k,JSON.stringify(v))}
     closeDlg(d);await window.uiGate.recheck();return}
  }catch(x){toast(errText(x),"bad");t.disabled=false}}})}

C.on("unlocked",paint);C.on("locked",paint);C.on("context",function(){paint()});C.on("preview",paint);C.on("sim",paint);
window.uiDev={open:openPanel,paint:paint};
})();
