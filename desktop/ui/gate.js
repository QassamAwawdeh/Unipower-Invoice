/* UniPower 2.0 — بوابة الدخول: تسجيل الدخول، إنشاء حساب، تأكيد البريد، نسيت كلمة المرور، رمز الدعوة، حالات العضوية.
   لا يُفتح البرنامج قبل التحقق من الحساب والعضوية على الخادم (أو ضمن مدة العمل بدون اتصال التي تحددها الإدارة). */
(function(){
"use strict";
var C=window.UniCloud,A=window.AuthService,O=window.OrganizationService;
var $=function(i){return document.getElementById(i)};
function ic(n,c){return window.uIcon?window.uIcon(n,c):""}
function esc(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function fmtDate(t){if(!t)return "—";var d=new Date(t);return d.toLocaleDateString("ar-PS-u-nu-latn",{day:"numeric",month:"long",year:"numeric"})+" "+d.toLocaleTimeString("ar-PS-u-nu-latn",{hour:"numeric",minute:"2-digit"})}
var STATUS_AR={pending:"بانتظار الموافقة",active:"نشط",rejected:"مرفوض",suspended:"معلّق",disabled:"معطّل",archived:"مؤرشف"};
var G=null,state={screen:"loading"},unlocked=false,timer=0;

function shell(inner,wide){
 return '<div class="g-wrap"><aside class="g-hero"><div class="g-hero-in"><div class="g-logo"><img src="assets/icon.png" alt=""><span><b>UniPower</b><small>RENEWABLE ENERGY</small></span></div>'
  +'<h2>يوني بور للطاقة المتجددة</h2><p>منصة الشركة لإدارة المشاريع والفواتير والحسابات وتصميم المنصات — على الكمبيوتر والهاتف.</p></div></aside>'
  +'<main class="g-main"><div class="g-card'+(wide?" wide":"")+'">'+inner+'</div><div class="g-foot"><span class="g-net" id="g-net"></span><span>الإصدار '+esc(C.cfg.version)+'</span></div></main></div>'}
function netBadge(){var n=$("g-net");if(!n)return;var on=C.online();n.className="g-net "+(on?"on":"off");n.innerHTML=ic(on?"cloud-check":"cloud-off","sm")+(on?" متصل بالإنترنت":" غير متصل")}
function field(id,label,type,attrs){return '<label class="g-f"><span>'+label+'</span><input id="'+id+'" type="'+(type||"text")+'" '+(attrs||"")+'></label>'}
function pwField(id,label,ac){return '<label class="g-f"><span>'+label+'</span><span class="g-pw"><input id="'+id+'" type="password" autocomplete="'+(ac||"current-password")+'" dir="ltr" required><button type="button" class="g-eye" data-eye="'+id+'" aria-label="إظهار كلمة المرور" title="إظهار/إخفاء">'+ic("eye","sm")+'</button></span></label>'}
function errBox(){return '<div class="g-err" id="g-err" role="alert"></div>'}
function setErr(t,kind){var e=$("g-err");if(!e)return;e.className="g-err"+(kind?" "+kind:"");e.textContent=t||""}
function busy(btn,on,label){if(!btn)return;btn.disabled=on;if(on){btn.__t=btn.innerHTML;btn.innerHTML='<span class="u-spin sm"></span> '+(label||"جاري…")}else if(btn.__t)btn.innerHTML=btn.__t}
function msgOf(e){return (e&&e.message)||"تعذّر إتمام العملية."}

/* ---------- الشاشات ---------- */
var R={};
R.loading=function(){return shell('<div class="g-center"><span class="u-spin"></span><p>جاري التحقق من الحساب…</p></div>')};
R.login=function(){var lf=C.LS.get("uni_login_fail",{n:0,until:0});
 return shell('<h1>تسجيل الدخول</h1><p class="g-sub">ادخل بحساب الشركة.</p>'+(state.note?'<div class="g-note">'+ic("info","sm")+' '+esc(state.note)+'</div>':'')
  +'<form id="g-login" autocomplete="on">'+field("g-email","البريد الإلكتروني","email",'autocomplete="username" dir="ltr" required value="'+esc(C.cleanEmail(C.LS.get("uni_last_email","")))+'"')
  +pwField("g-pw","كلمة المرور")
  +'<div class="g-row"><label class="g-chk"><input type="checkbox" id="g-rem"'+(C.LS.get("uni_remember",true)?" checked":"")+'> تذكّر تسجيل الدخول على هذا الجهاز</label><button type="button" class="g-link" data-go="forgot">نسيت كلمة المرور؟</button></div>'
  +errBox()+'<button class="pri g-btn" type="submit" id="g-go">'+ic("log-in","sm")+' تسجيل الدخول</button></form>'
  +'<div class="g-alt"><button type="button" class="g-link" data-go="register">'+ic("user-round","sm")+' إنشاء حساب جديد</button><button type="button" class="g-link" data-go="register-invite">'+ic("key-round","sm")+' لدي رمز دعوة</button></div>')};
R.register=function(){var inv=state.mode==="invite";
 return shell('<h1>إنشاء حساب جديد</h1><p class="g-sub">بعد تأكيد بريدك يُرسل طلب انضمامك للإدارة، ولا يُفتح أي من بيانات الشركة قبل الموافقة.</p>'
  +'<form id="g-reg" autocomplete="on"><div class="g-grid">'+field("r-name","الاسم الكامل","text",'required autocomplete="name"')+field("r-email","البريد الإلكتروني","email",'required dir="ltr" autocomplete="email"')
  +field("r-phone","رقم الهاتف","tel",'dir="ltr" autocomplete="tel"')+field("r-job","المسمى الوظيفي المطلوب","text",'placeholder="مهندس، محاسب، فني…"')+'</div>'
  +'<div class="u-seg g-seg" role="group"><button type="button" data-mode="code" class="'+(inv?"":"on")+'">رمز الشركة</button><button type="button" data-mode="invite" class="'+(inv?"on":"")+'">رمز دعوة</button></div>'
  +(inv?field("r-code","رمز الدعوة","text",'required dir="ltr" placeholder="UPI-…"'):field("r-code","رمز الشركة","text",'required dir="ltr" placeholder="مثال: K7Q2M9XP"'))
  +'<div class="g-grid">'+pwField("r-pw","كلمة المرور","new-password")+pwField("r-pw2","تأكيد كلمة المرور","new-password")+'</div>'
  +'<p class="g-hint">10 أحرف على الأقل، وتحتوي حروفاً وأرقاماً.</p>'
  +'<label class="g-f"><span>سبب طلب الانضمام (اختياري)</span><textarea id="r-note" rows="2" maxlength="1000"></textarea></label>'
  +'<label class="g-f"><span>صورة شخصية (اختياري)</span><span class="g-file"><input id="r-avatar" type="file" accept="image/*" hidden><button type="button" data-act="pickav">'+ic("image","sm")+' اختيار صورة</button><small id="r-avname">لم تُختر صورة</small></span></label>'
  +errBox()+'<button class="pri g-btn" type="submit" id="r-go">'+ic("user-round","sm")+' إنشاء الحساب</button></form>'
  +'<div class="g-alt"><button type="button" class="g-link" data-go="login">لدي حساب — تسجيل الدخول</button></div>',true)};
R.verify=function(){var rec=state.purpose==="recovery";
 return shell('<h1>'+(rec?"رمز استعادة كلمة المرور":"تأكيد البريد الإلكتروني")+'</h1><p class="g-sub">أرسلنا رمزاً من 6 أرقام إلى <b dir="ltr">'+esc(state.email)+'</b>. أدخله هنا.</p>'
  +'<form id="g-ver">'+field("v-code","الرمز","text",'data-otp="1" inputmode="numeric" autocomplete="one-time-code" maxlength="10" dir="ltr" required class="g-otp"')
  +(rec?'<div class="g-grid">'+pwField("v-pw","كلمة المرور الجديدة","new-password")+pwField("v-pw2","تأكيد كلمة المرور","new-password")+'</div><p class="g-hint">10 أحرف على الأقل، وتحتوي حروفاً وأرقاماً.</p>':'')
  +errBox()+'<button class="pri g-btn" type="submit" id="v-go">'+ic("circle-check","sm")+' '+(rec?"تغيير كلمة المرور والدخول":"تأكيد")+'</button></form>'
  +'<div class="g-alt"><button type="button" class="g-link" id="v-resend">إعادة إرسال الرمز</button><button type="button" class="g-link" data-go="login">رجوع لتسجيل الدخول</button></div>'
  +'<p class="g-hint">إذا كان البريد مسجلاً مسبقاً فلن يصلك رمز جديد؛ سجّل الدخول مباشرة أو استخدم «نسيت كلمة المرور».</p>')};
R.forgot=function(){return shell('<h1>نسيت كلمة المرور</h1><p class="g-sub">أدخل بريدك وسيصلك رمز لاستعادة كلمة المرور إن كان الحساب موجوداً.</p>'
  +'<form id="g-fg">'+field("f-email","البريد الإلكتروني","email",'dir="ltr" required value="'+esc(C.cleanEmail(C.LS.get("uni_last_email","")))+'"')+errBox()
  +'<button class="pri g-btn" type="submit" id="f-go">'+ic("key-round","sm")+' إرسال الرمز</button></form><div class="g-alt"><button type="button" class="g-link" data-go="login">رجوع</button></div>')};
R.join=function(){var u=A.user()||{},inv=state.mode==="invite",pr=Object.assign({},(O.context()&&O.context().profile)||{},state.prefill||{});
 return shell('<h1>الانضمام إلى الشركة</h1><p class="g-sub">حسابك مؤكد (<b dir="ltr">'+esc(u.email)+'</b>) لكنه غير مرتبط بأي شركة بعد.</p>'
  +'<form id="g-join"><div class="u-seg g-seg" role="group"><button type="button" data-mode="code" class="'+(inv?"":"on")+'">رمز الشركة</button><button type="button" data-mode="invite" class="'+(inv?"on":"")+'">رمز دعوة</button></div>'
  +field("j-code",inv?"رمز الدعوة":"رمز الشركة","text",'required dir="ltr" value="'+esc((state.prefill&&state.prefill.code)||"")+'"')
  +'<div class="g-grid">'+field("j-name","الاسم الكامل","text",'required value="'+esc(pr.full_name||"")+'"')+field("j-phone","رقم الهاتف","tel",'dir="ltr" value="'+esc(pr.phone||"")+'"')+'</div>'
  +field("j-job","المسمى الوظيفي المطلوب","text",'value="'+esc(pr.job_title||"")+'"')
  +'<label class="g-f"><span>سبب طلب الانضمام (اختياري)</span><textarea id="j-note" rows="2" maxlength="1000">'+esc(pr.note||"")+'</textarea></label>'
  +errBox()+'<button class="pri g-btn" type="submit" id="j-go">إرسال الطلب</button></form><div class="g-alt"><button type="button" class="g-link" data-act="logout">'+ic("log-out","sm")+' تسجيل الخروج</button></div>',true)};
R.pending=function(){var m=O.latest()||{},rq=m.request||{},pr=(O.context()&&O.context().profile)||{};
 return shell('<div class="g-state"><div class="g-ico warn">'+ic("clock","xl")+'</div><h1>طلبك بانتظار موافقة الإدارة</h1><p class="g-sub">سيتم تفعيل حسابك بعد موافقة شخص مخوّل. لن يظهر أي من بيانات الشركة قبل ذلك.</p>'
  +'<div class="u-kv g-kv"><span>الاسم</span><b>'+esc(rq.full_name||pr.full_name||"")+'</b><span>الشركة</span><b>'+esc(m.org_name||"")+'</b><span>تاريخ الطلب</span><b>'+fmtDate(rq.created_at||m.joined_at)+'</b><span>الحالة</span><b><span class="u-badge warn">'+ic("clock","sm")+' '+STATUS_AR.pending+'</span></b></div>'
  +(state.edit?'<form id="g-edit">'+field("e-name","الاسم الكامل","text",'required value="'+esc(rq.full_name||"")+'"')+'<div class="g-grid">'+field("e-phone","الهاتف","tel",'dir="ltr" value="'+esc(rq.phone||"")+'"')+field("e-job","المسمى الوظيفي","text",'value="'+esc(rq.job_title||"")+'"')+'</div>'
     +'<label class="g-f"><span>ملاحظة</span><textarea id="e-note" rows="2">'+esc(rq.note||"")+'</textarea></label>'+errBox()+'<button class="pri g-btn" type="submit">حفظ التعديل</button></form>'
   :errBox()+'<div class="g-actions"><button type="button" class="pri" data-act="refresh">'+ic("refresh-cw","sm")+' تحديث حالة الطلب</button>'+(rq.id&&rq.status==="pending"?'<button type="button" data-act="edit">'+ic("file-pen-line","sm")+' تعديل بيانات الطلب</button>':'')+'<button type="button" data-act="logout">'+ic("log-out","sm")+' تسجيل الخروج</button></div>')+'</div>',true)};
R.rejected=function(){var m=O.latest()||{};
 return shell('<div class="g-state"><div class="g-ico bad">'+ic("circle-x","xl")+'</div><h1>تم رفض طلب الانضمام</h1><p class="g-sub">الشركة: <b>'+esc(m.org_name||"")+'</b></p>'
  +(m.status_reason?'<div class="g-note">'+ic("info","sm")+' سبب الرفض: '+esc(m.status_reason)+'</div>':'')
  +'<div class="g-actions"><button type="button" class="pri" data-act="rejoin">تقديم طلب جديد</button><button type="button" data-act="logout">'+ic("log-out","sm")+' تسجيل الخروج</button></div></div>')};
R.blocked=function(){var m=O.latest()||{};
 return shell('<div class="g-state"><div class="g-ico bad">'+ic("lock","xl")+'</div><h1>العضوية '+esc(STATUS_AR[m.status]||m.status||"")+'</h1><p class="g-sub">لا يمكنك الوصول إلى بيانات الشركة حالياً. تواصل مع إدارة الشركة.</p>'
  +(m.status_reason?'<div class="g-note">'+ic("info","sm")+' '+esc(m.status_reason)+'</div>':'')
  +'<div class="g-actions"><button type="button" class="pri" data-act="refresh">'+ic("refresh-cw","sm")+' إعادة التحقق</button><button type="button" data-act="logout">'+ic("log-out","sm")+' تسجيل الخروج</button></div></div>')};
R.offline=function(){return shell('<div class="g-state"><div class="g-ico warn">'+ic("cloud-off","xl")+'</div><h1>يلزم الاتصال بالإنترنت</h1>'
  +'<p class="g-sub">'+(state.first?"تسجيل الدخول لأول مرة يحتاج إنترنت.":"انتهت مدة العمل بدون اتصال المسموح بها، ويجب التحقق من حسابك وصلاحياتك من جديد.")+'</p>'
  +(C.sim.offline?'<p class="g-note warn">'+ic("code-xml","sm")+' هذا الانقطاع محاكاة من أدوات المطوّر.</p>':'')
  +'<div class="g-actions"><button type="button" class="pri" data-act="refresh">'+ic("refresh-cw","sm")+' إعادة المحاولة</button>'+(C.sim.offline?'<button type="button" data-act="stopsim">'+ic("wifi-off","sm")+' إيقاف المحاكاة</button>':'')+'<button type="button" data-act="logout">'+ic("log-out","sm")+' تسجيل الخروج</button></div></div>')};
R.revoked=function(){return shell('<div class="g-state"><div class="g-ico bad">'+ic("lock","xl")+'</div><h1>أُنهيت جلسة هذا الجهاز</h1><p class="g-sub">تم إنهاء جلسة هذا الجهاز. سجّل الدخول من جديد بكلمة المرور للمتابعة.</p>'
  +'<div class="g-actions"><button type="button" class="pri" data-act="relogin">'+ic("log-in","sm")+' تسجيل الدخول</button></div></div>')};
R.error=function(){return shell('<div class="g-state"><div class="g-ico bad">'+ic("circle-alert","xl")+'</div><h1>تعذّر التحقق</h1><p class="g-sub">'+esc(state.msg||"")+'</p><div class="g-actions"><button type="button" class="pri" data-act="refresh">إعادة المحاولة</button><button type="button" data-act="logout">تسجيل الخروج</button></div></div>')};

function show(screen,extra){state=Object.assign({},extra||{},{screen:screen});if(unlocked)lock();G.innerHTML=R[screen]();G.hidden=false;document.body.classList.add("g-locked");if(window.uIconize)window.uIconize(G);netBadge();
 var f=G.querySelector("input:not([type=checkbox]):not([type=file])");if(f&&!f.value)setTimeout(function(){try{f.focus()}catch(e){}},50);else{var p=$("g-pw");if(p)setTimeout(function(){p.focus()},50)}}
function lock(){unlocked=false;document.body.classList.add("g-locked");C.emit("locked",{})}

/* ---------- تدفق التحقق ---------- */
var fresh=false;
async function route(){
 var ctx=O.context(),act=O.active();
 if(act){
  try{var d=await O.registerDevice();if(d&&d.revoked){var re=false;if(fresh){fresh=false;try{await O.reactivateDevice();re=true}catch(x){}}if(!re){await A.clear();O.clear();show("revoked");return}}if(d&&d.new){try{await O.refresh()}catch(x){}}}catch(e){if(e.code!=="offline")console.warn(e)}
  return unlock(false)}
 var m=O.latest();
 if(!m){var pend=C.LS.get("uni_pending_reg",null);if(pend&&pend.code){return finishJoin(pend)}return show("join",{mode:"code"})}
 if(m.status==="pending")return show("pending");
 if(m.status==="rejected")return show("rejected");
 return show("blocked")}
async function check(){
 if(!A.session())return show("login");
 try{await O.refresh();C.LS.set("uni_last_online_ok",Date.now());return route()}
 catch(e){
  if(e.code==="offline"){if(O.offlineAllowed()){O.useCached();return unlock(true)}return show("offline",{first:!O.cached()})}
  if(e.code==="session_expired"||e.status===401){O.clear();return show("login",{note:"انتهت جلسة الدخول. سجّل الدخول مجدداً."})}
  return show("error",{msg:msgOf(e)})}}
function unlock(offline){
 G.hidden=true;G.innerHTML="";document.body.classList.remove("g-locked");var first=!unlocked;unlocked=true;
 C.emit("unlocked",{offline:!!offline,context:O.context(),first:first});
 if(offline&&window.uiToast)window.uiToast("تعمل بدون اتصال — صلاحيات آخر تحقق سارية لمدة "+Math.ceil(O.offlineLeft()/3600e3)+" ساعة","warn",6000)}
async function finishJoin(p){
 try{var r=p.mode==="invite"?await O.acceptInvite(p.code,p):await O.submitJoin(p.code,p);
  if(p.avatar){try{await window.ProfileService.update({full_name:p.full_name,phone:p.phone,job_title:p.job_title,avatar:p.avatar})}catch(e){}}
  C.LS.del("uni_pending_reg");await O.refresh();return route()}
 catch(e){C.LS.del("uni_pending_reg");show("join",{mode:p.mode,prefill:p});setErr(msgOf(e))}}

/* ---------- الأحداث ---------- */
function bind(){
 G.addEventListener("change",function(e){if(e.target.id==="r-avatar"){var f=e.target.files&&e.target.files[0],n=$("r-avname");if(n)n.textContent=f?f.name:"لم تُختر صورة"}});
 G.addEventListener("click",async function(e){var t=e.target.closest("button");if(!t)return;if(t.dataset.act==="stopsim"){C.sim.offline=false;C.emit("sim",false);busy(t,true);await check();return}if(t.dataset.act==="pickav"){$("r-avatar").click();return}
  if(t.dataset.eye){var i=$(t.dataset.eye);var sh=i.type==="password";i.type=sh?"text":"password";t.innerHTML=ic(sh?"eye-off":"eye","sm");t.setAttribute("aria-label",sh?"إخفاء كلمة المرور":"إظهار كلمة المرور");return}
  if(t.dataset.go==="register-invite")return show("register",{mode:"invite"});
  if(t.dataset.go)return show(t.dataset.go,{mode:"code"});
  if(t.dataset.mode){var scr=state.screen;var keep={};G.querySelectorAll("input:not([type=file])").forEach(function(x){keep[x.id]=x.value});show(scr,{mode:t.dataset.mode});Object.keys(keep).forEach(function(k){var x=$(k);if(x&&k!=="r-code"&&k!=="j-code")x.value=keep[k]});return}
  var a=t.dataset.act;if(!a)return;
  if(a==="logout"){await A.signOut();O.clear();C.LS.del("uni_pending_reg");return show("login")}
  if(a==="relogin"){return show("login")}
  if(a==="refresh"){busy(t,true);await check();return}
  if(a==="edit"){return show("pending",{edit:true})}
  if(a==="rejoin"){return show("join",{mode:"code"})}
  if(t.id==="v-resend"){busy(t,true,"جاري الإرسال…");try{state.purpose==="recovery"?await A.recover(state.email):await A.resend(state.email);setErr("تم إرسال رمز جديد إن كان ذلك متاحاً.","ok")}catch(x){setErr(msgOf(x))}busy(t,false);t.disabled=true;setTimeout(function(){t.disabled=false},60000)}});
 G.addEventListener("submit",async function(e){e.preventDefault();var f=e.target,b=f.querySelector("button[type=submit]");setErr("");
  try{
   if(f.id==="g-login"){
    var lf=C.LS.get("uni_login_fail",{n:0,until:0});if(lf.until>Date.now())return setErr("محاولات كثيرة. انتظر "+Math.ceil((lf.until-Date.now())/1000)+" ثانية.");
    busy(b,true,"جاري الدخول…");var em=$("g-email").value.trim();
    try{await A.signIn(em,$("g-pw").value,$("g-rem").checked);fresh=true;C.LS.set("uni_login_fail",{n:0,until:0})}
    catch(x){if(x.code==="email_not_confirmed"){try{await A.resend(em)}catch(y){}return show("verify",{email:em,purpose:"signup"})}
     if(x.code==="invalid_credentials"){lf.n++;if(lf.n>=5)lf.until=Date.now()+Math.min(600e3,30e3*Math.pow(2,lf.n-5));C.LS.set("uni_login_fail",lf)}throw x}
    return check()}
   if(f.id==="g-reg"){
    var p1=$("r-pw").value,p2=$("r-pw2").value,em2=$("r-email").value.trim().toLowerCase();
    if($("r-name").value.trim().length<2)return setErr("الاسم الكامل مطلوب.");
    if(p1!==p2)return setErr("كلمتا المرور غير متطابقتين.");
    if(!A.strong(p1))return setErr("كلمة المرور ضعيفة: 10 أحرف على الأقل وتحتوي حروفاً وأرقاماً.");
    if(!$("r-code").value.trim())return setErr(state.mode==="invite"?"أدخل رمز الدعوة.":"أدخل رمز الشركة.");
    busy(b,true,"جاري إنشاء الحساب…");
    var av=null,fl=$("r-avatar").files&&$("r-avatar").files[0];if(fl){try{av=await resizeImg(fl,256)}catch(x){}}
    var info={mode:state.mode==="invite"?"invite":"code",code:$("r-code").value.trim(),full_name:$("r-name").value.trim(),phone:$("r-phone").value.trim(),job_title:$("r-job").value.trim(),note:$("r-note").value.trim(),avatar:av,email:em2};
    C.LS.set("uni_pending_reg",info);
    var r=await A.signUp(em2,p1,{full_name:info.full_name,phone:info.phone,job_title:info.job_title});
    if(r.session)return check();
    return show("verify",{email:em2,purpose:"signup"})}
   if(f.id==="g-ver"){
    busy(b,true,"جاري التحقق…");
    if(state.purpose==="recovery"){var n1=$("v-pw").value;if(n1!==$("v-pw2").value){busy(b,false);return setErr("كلمتا المرور غير متطابقتين.")}
     if(!A.strong(n1)){busy(b,false);return setErr("كلمة المرور ضعيفة: 10 أحرف على الأقل وتحتوي حروفاً وأرقاماً.")}
     await A.verifyRecovery(state.email,$("v-code").value);await A.setPassword(n1);if(window.uiToast)window.uiToast("تم تغيير كلمة المرور ✓","ok");return check()}
    await A.verifyEmail(state.email,$("v-code").value,true);return check()}
   if(f.id==="g-fg"){busy(b,true,"جاري الإرسال…");var fe=$("f-email").value.trim();await A.recover(fe);return show("verify",{email:fe,purpose:"recovery"})}
   if(f.id==="g-join"){if($("j-name").value.trim().length<2)return setErr("الاسم الكامل مطلوب.");busy(b,true,"جاري الإرسال…");
    var d={mode:state.mode==="invite"?"invite":"code",code:$("j-code").value.trim(),full_name:$("j-name").value.trim(),phone:$("j-phone").value.trim(),job_title:$("j-job").value.trim(),note:$("j-note").value.trim()};
    if(d.mode==="invite")await O.acceptInvite(d.code,d);else await O.submitJoin(d.code,d);await O.refresh();return route()}
   if(f.id==="g-edit"){busy(b,true);var rq=(O.latest()||{}).request||{};await O.updateRequest(rq.id,{full_name:$("e-name").value.trim(),phone:$("e-phone").value.trim(),job_title:$("e-job").value.trim(),note:$("e-note").value.trim()});await O.refresh();show("pending");setErr("تم حفظ التعديل ✓","ok");return}
  }catch(x){busy(b,false);setErr(msgOf(x))}finally{if(b&&document.body.contains(b))busy(b,false)}});
 window.addEventListener("online",function(){netBadge();if(!unlocked&&A.session()&&(state.screen==="offline"))check();else if(unlocked)check()});
 window.addEventListener("offline",netBadge);
 C.on("signedout",function(d){O.clear();if(d&&d.reason==="expired")show("login",{note:"انتهت جلسة الدخول أو أُنهيت من الإدارة. سجّل الدخول مجدداً."})});
}
function resizeImg(file,max){return new Promise(function(res,rej){var fr=new FileReader();fr.onload=function(){var im=new Image();im.onload=function(){var k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext("2d").drawImage(im,0,0,c.width,c.height);res(c.toDataURL("image/jpeg",0.82))};im.onerror=rej;im.src=fr.result};fr.onerror=rej;fr.readAsDataURL(file)})}

/* إعادة التحقق الدوري أثناء الاستخدام: تُطبَّق تغييرات الصلاحيات والتعليق دون إعادة تشغيل */
async function periodic(){if(!unlocked||!A.session())return;if(!C.online()){if(!O.offlineAllowed())show("offline",{first:false});return}
 try{var real=function(){var a=O.active();return JSON.stringify(a&&[a.status,a.role,a.perms])},snap=function(){var P=window.PermissionService,c=O.context()||{};return real()+JSON.stringify([P.role(),P.mine(),!!c.is_developer])};var before=snap(),rb=real();await O.refresh();C.LS.set("uni_last_online_ok",Date.now());
  var act=O.active();if(!act)return route();
  var after=snap();if(before!==after){C.emit("unlocked",{context:O.context(),changed:true});if(window.uiToast&&rb!==real())window.uiToast("تم تحديث صلاحياتك من الإدارة","info")}
  try{var d=await O.registerDevice();if(d&&d.revoked){await A.clear();O.clear();show("revoked")}}catch(e){}}
 catch(e){if(e.code==="session_expired")return;if(e.code==="offline"){if(!O.offlineAllowed())show("offline",{first:false});return}console.warn(e)}}

window.uiGate={check:check,show:show,lock:lock,isUnlocked:function(){return unlocked},state:function(){return unlocked?"unlocked":state.screen},recheck:periodic,resizeImg:resizeImg};
/* النسخة التجريبية: محلي فقط — بدون دخول ولا سحابة ولا مزامنة (بياناتها بمجلد منفصل على الجهاز) */
var LOCAL_DENY=/^(member\.|organization\.|invitation\.|join_request\.|owner\.|device\.|audit\.|dev\.)/;
function bootLocal(){G=document.createElement("div");G.id="ugate";G.hidden=true;document.body.appendChild(G);
 var P=window.PermissionService;if(P){P.can=function(p){return !LOCAL_DENY.test(String(p||""))}}
 window.UniSync&&window.UniSync.stop&&window.UniSync.stop();
 unlocked=true;document.body.classList.add("u-local-only");
 try{C.emit("unlocked",{offline:true,local:true,context:null,first:true})}catch(e){console.warn(e)}
 setTimeout(function(){if(window.uiToast)window.uiToast("نسخة تجريبية — تعمل على هذا الجهاز فقط، بدون سحابة","info",6000)},1200)}
function boot(){if(window.UNI_LOCAL_ONLY)return bootLocal();G=document.createElement("div");G.id="ugate";G.setAttribute("role","dialog");G.setAttribute("aria-modal","true");document.body.appendChild(G);document.body.classList.add("g-locked");
 bind();show("loading");A.init().then(check);
 timer=setInterval(periodic,(window.UNI_CLOUD_CONFIG&&window.UNI_CLOUD_CONFIG.recheck)||300000);
 document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")periodic()})}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
