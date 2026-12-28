/* UniPower 2.0 — لوحة الإدارة، الملف الشخصي، الإشعارات، وإظهار الأقسام حسب الصلاحيات.
   ملاحظة: إخفاء الأزرار هنا للتجربة فقط؛ الحماية الحقيقية على الخادم (كل دالة تتحقق من الصلاحية). */
(function(){
"use strict";
var C=window.UniCloud,A=window.AuthService,O=window.OrganizationService,P=window.PermissionService,AD=window.AdminService,AU=window.AuditService,N=window.NotificationService,PF=window.ProfileService;
var $=function(i){return document.getElementById(i)};
function ic(n,c){return window.uIcon?window.uIcon(n,c):""}
function esc(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function toast(t,k){if(window.uiToast)window.uiToast(t,k)}
function dt(t,short){if(!t)return "—";var d=new Date(t);return short?d.toLocaleDateString("ar-PS-u-nu-latn",{day:"numeric",month:"short",year:"numeric"}):d.toLocaleDateString("ar-PS-u-nu-latn",{day:"numeric",month:"short"})+" "+d.toLocaleTimeString("ar-PS-u-nu-latn",{hour:"numeric",minute:"2-digit"})}
function initials(n){n=String(n||"?").trim();return n?n.split(/\s+/).slice(0,2).map(function(w){return w[0]}).join(""):"?"}
function avatar(m,cls){return m&&m.avatar?'<img class="u-av '+(cls||"")+'" src="'+esc(m.avatar)+'" alt="">':'<span class="u-av '+(cls||"")+'">'+esc(initials(m&&m.full_name||m&&m.email))+'</span>'}
var ST={active:["ok","circle-check","نشط"],pending:["warn","clock","بانتظار الموافقة"],rejected:["bad","circle-x","مرفوض"],suspended:["bad","lock","معلّق"],disabled:["bad","lock","معطّل"],archived:["","archive","مؤرشف"]};
function stBadge(s){var x=ST[s]||["","info",s];return '<span class="u-badge '+x[0]+'">'+ic(x[1],"sm")+x[2]+'</span>'}
function errText(e){return (e&&e.message)||"تعذّرت العملية"}

/* ---------- إظهار الأقسام حسب الصلاحيات ---------- */
var NAVPERM={proj:["projects.view"],ledger:["finance.view"],sales:["invoices.view"],ms:["invoices.view"],solar:["solar.view"],saved:["invoices.view"],cat:["invoices.edit","settings.manage"],admin:["users.view","audit.view","organization.manage","users.invite"],claims:["claims.view","equipment.view"]};
var VIEWKEY={p:"proj",l:"ledger",u:"sales",m:"ms",s:"solar",adm:"admin",cl:"claims"};
function allowed(k){var ps=NAVPERM[k];if(!ps)return true;if(!O.active()&&!window.UNI_LOCAL_ONLY)return false;return P.any(ps)}
window.uiCanView=function(v){if(!window.uiGate||!window.uiGate.isUnlocked())return true;var k=VIEWKEY[v];if(k&&!allowed(k)){toast("ليست لديك صلاحية لهذا القسم","warn");return false}return true};
function applyPerms(){
 document.querySelectorAll("[data-go]").forEach(function(b){var k=b.dataset.go;if(NAVPERM[k])b.hidden=!allowed(k)});
 var B=document.body;B.classList.toggle("perm-no-finance",!P.can("finance.view"));B.classList.toggle("perm-no-profit",!P.can("finance.view_profit"));
 B.classList.toggle("perm-no-costs",!P.can("finance.view_costs"));B.classList.toggle("perm-no-invoices",!P.can("invoices.view"));
 ["invoices.create","projects.create","solar.create","settings.manage","backup.create","backup.restore","claims.create"].forEach(function(k){B.classList.toggle("perm-no-"+k.replace(".","-"),!P.can(k))});
 B.classList.toggle("perm-no-backup",!P.any(["backup.create","backup.restore"]));fixSetSec();
 var cur=window.UNI&&window.UNI.curView;if(cur&&VIEWKEY[cur]&&!allowed(VIEWKEY[cur])&&window.uiGo)window.uiGo("home");
 paintUser()}

/* أقسام الإعدادات المحمية: الختم (إعدادات النظام)، التصدير (نسخ احتياطي)، الاسترجاع (استرجاع نسخة) */
function fixSetSec(){var on=document.querySelector("#viewSet section[data-s].on");if(on&&getComputedStyle(on).display==="none"){var t=document.querySelector('#viewSet [data-sec="theme"]');if(t)t.click()}}
var GUARD=[["#stIn,label[for=stIn],#stDel","settings.manage"],["#bkOut","backup.create"],["#bkIn,label[for=bkIn]","backup.restore"]];
function guard(e){if(!window.uiGate||!window.uiGate.isUnlocked())return;var t=e.target;if(!t||!t.closest)return;
 for(var i=0;i<GUARD.length;i++){if(t.closest(GUARD[i][0])&&!P.can(GUARD[i][1])){e.preventDefault();e.stopImmediatePropagation();if(e.type==="click")toast("ليست لديك صلاحية لهذا الإجراء","warn");if(t.value)try{t.value=""}catch(x){}return}}}
document.addEventListener("click",guard,true);document.addEventListener("change",guard,true);

/* ---------- الشريط العلوي: المستخدم والإشعارات ---------- */
function paintUser(){var b=$("u-user");if(!b)return;var ctx=O.context()||{},pr=ctx.profile||{},m=O.active()||{};
 b.innerHTML=avatar({avatar:pr.avatar,full_name:pr.full_name||(ctx.user&&ctx.user.email)},"sm");b.title=(pr.full_name||"")+" — "+(m.role_name||"");b.hidden=false}
var bellN=0,bellT=0;
async function pollBell(){if(!window.uiGate||!window.uiGate.isUnlocked()||!C.online())return;try{var r=await N.list(30);bellN=r.unread||0;paintBell(r)}catch(e){}}
function paintBell(r){var b=$("u-bell");if(!b)return;b.hidden=false;b.innerHTML=ic("bell")+(bellN?'<i class="bdot">'+(bellN>9?"9+":bellN)+'</i>':"");b.title="الإشعارات"+(bellN?" ("+bellN+" غير مقروء)":"");
 var p=$("u-bellpop");if(p&&!p.hidden&&r)renderBellList(r)}
function renderBellList(r){var p=$("u-bellpop");p.innerHTML='<div class="bp-h"><b>الإشعارات</b><span class="sp"></span>'+(r.unread?'<button type="button" class="sm ghost" data-bell="readall">تعليم الكل كمقروء</button>':'')+'</div>'
 +(r.items.length?'<div class="bp-list">'+r.items.map(function(n){return '<div class="bp-i'+(n.read_at?"":" unread")+'"><span class="bp-ic">'+ic(NICON[n.kind]||"bell","sm")+'</span><span><b>'+esc(n.title)+'</b><small>'+esc(n.body)+'</small><time>'+dt(n.created_at)+'</time></span></div>'}).join("")+'</div>':'<div class="u-empty sm"><b>لا توجد إشعارات</b></div>')}
var NICON={join_request:"user-round",approved:"circle-check",rejected:"circle-x",access_changed:"key-round",status:"lock",project_assigned:"folder-kanban",project_created:"folder-plus",new_device:"monitor",invite_used:"user-round"};

/* ---------- حوارات مساعدة ---------- */
function modal(title,body,okLabel,opts){opts=opts||{};return new Promise(function(res){
 var d=document.createElement("div");d.className="uadm-dlg";d.innerHTML='<div class="box'+(opts.wide?" wide":"")+'" role="dialog" aria-modal="true"><div class="hd"><h3>'+title+'</h3><button type="button" class="icon ghost" data-x="1" aria-label="إغلاق">'+ic("x")+'</button></div><div class="bd">'+body+'</div><div class="ft"><span class="m-err" role="alert"></span><span class="sp"></span><button type="button" data-x="1">'+(opts.cancel||"إلغاء")+'</button>'+(okLabel?'<button type="button" class="'+(opts.danger?"danger":"pri")+'" data-ok="1">'+okLabel+'</button>':'')+'</div></div>';
 document.body.appendChild(d);if(window.uIconize)window.uIconize(d);
 function close(v){d.remove();document.removeEventListener("keydown",key,true);res(v)}
 function key(e){if(e.key==="Escape"){e.stopPropagation();close(null)}}
 document.addEventListener("keydown",key,true);
 d.addEventListener("click",async function(e){var t=e.target.closest("button");if(e.target===d)return close(null);if(!t)return;if(t.dataset.x)return close(null);
  if(t.dataset.ok){if(opts.onOk){t.disabled=true;var er=d.querySelector(".m-err");er.textContent="";try{var v=await opts.onOk(d);if(v!==false)close(v===undefined?true:v)}catch(x){er.textContent=errText(x)}finally{t.disabled=false}}else close(true)}
  else if(opts.onClick)opts.onClick(e,d)});
 var f=d.querySelector("input,select,textarea");if(f)setTimeout(function(){f.focus()},40);if(opts.onOpen)opts.onOpen(d)})}
function promptText(title,label,ph,opts){return modal(title,'<label class="g-f"><span>'+label+'</span><textarea id="pm-t" rows="3" placeholder="'+esc(ph||"")+'"></textarea></label>',(opts&&opts.ok)||"تأكيد",{danger:opts&&opts.danger,onOk:function(d){return d.querySelector("#pm-t").value.trim()}})}
function reauth(why){return modal("تأكيد هويتك",'<p>'+esc(why)+'</p><label class="g-f"><span>كلمة المرور</span><input id="pm-pw" type="password" autocomplete="current-password" dir="ltr"></label>',"تأكيد",{onOk:async function(d){await A.reauth(d.querySelector("#pm-pw").value);return true}})}

/* ---------- لوحة الإدارة ---------- */
var TABS=[["overview","layout-dashboard","نظرة عامة",["users.view"]],["members","users","الموظفون",["users.view"]],["requests","user-round","طلبات الانضمام",["users.approve","users.view"]],
 ["invites","key-round","الدعوات",["users.invite"]],["roles","shield-check","الأدوار والصلاحيات",["users.view"]],["audit","history","سجل النشاطات",["audit.view"]],["org","building-2","إعدادات الشركة",["organization.manage","users.invite"]]];
var TAB="overview",CACHE={};
function tabs(){return TABS.filter(function(t){return P.any(t[3])})}
async function renderAdmin(){var host=$("viewAdm");if(!host)return;var ts=tabs();if(!ts.some(function(t){return t[0]===TAB}))TAB=ts[0]?ts[0][0]:"overview";
 host.innerHTML='<div class="u-ph"><div><h1>الإدارة</h1><p>'+esc((O.active()||{}).org_name||"")+' — '+esc((O.active()||{}).role_name||"")+'</p></div></div><div class="u-tabs" role="tablist">'
  +ts.map(function(t){return '<button type="button" role="tab" data-tab="'+t[0]+'" class="'+(t[0]===TAB?"on":"")+'" aria-selected="'+(t[0]===TAB)+'">'+ic(t[1],"sm")+t[2]+(t[0]==="requests"?'<i class="tcount" id="adm-rq-n" hidden></i>':'')+'</button>'}).join("")+'</div><div id="adm-body"><div class="u-empty"><span class="u-spin"></span></div></div>';
 if(window.uIconize)window.uIconize(host);
 try{await (VIEW[TAB]||VIEW.overview)($("adm-body"))}catch(e){$("adm-body").innerHTML='<div class="pwarn">'+ic("triangle-alert","sm")+' '+esc(errText(e))+'</div>'}
 if(P.any(["users.approve","users.view"]))AD.requests("pending").then(function(r){var n=$("adm-rq-n");if(n){n.textContent=r.length;n.hidden=!r.length}}).catch(function(){})}
var VIEW={};
VIEW.overview=async function(el){var o=await AD.overview();
 function K(i,t,v,s){return '<div class="u-kpi"><div class="k-h"><span class="ki">'+ic(i,"sm")+'</span>'+t+'</div><div class="k-v">'+v+'</div><div class="k-s">'+(s||"&nbsp;")+'</div></div>'}
 el.innerHTML='<div class="u-kpis">'+K("users","الموظفون",o.members,"كل العضويات")+K("circle-check","الحسابات النشطة",o.active)+K("lock","المعلّقة والمعطّلة",o.suspended)
  +K("user-round","طلبات جديدة",o.pending_requests,o.pending_requests?'<button type="button" class="ghost sm" data-tab="requests">مراجعة الطلبات</button>':'')+K("key-round","دعوات مفتوحة",o.open_invitations)+K("folder-kanban","المشاريع على السحابة",o.projects,"تُرفع بالكامل في المرحلة 2")+'</div>'
  +'<div class="u-panel"><div class="p-h">'+ic("history")+'<h3>آخر نشاط</h3><span class="sp"></span><small>'+dt(o.last_activity)+'</small></div><p class="u-muted">مساحة التخزين، آخر مزامنة للبيانات، وآخر نسخة احتياطية تظهر هنا مع المرحلتين 2 و4.</p></div>'};
VIEW.members=async function(el){var ms=await AD.members();CACHE.members=ms;var q=CACHE.mq||"";
 var rows=ms.filter(function(m){return !q||(m.full_name+" "+m.email+" "+m.phone).toLowerCase().indexOf(q.toLowerCase())>=0});
 el.innerHTML='<div class="u-tools"><div class="srch">'+ic("search","sm")+'<input id="adm-mq" placeholder="بحث بالاسم أو البريد أو الهاتف" value="'+esc(q)+'"></div><span class="sp" style="flex:1"></span>'+(P.can("users.invite")?'<button type="button" class="pri" data-tab="invites">'+ic("plus","sm")+' دعوة موظف</button>':'')+'</div>'
  +'<div class="adm-table"><table class="ptb"><thead><tr><th>الموظف</th><th>الدور</th><th>الحالة</th><th>المشاريع</th><th>آخر دخول</th><th>الانضمام</th><th>وافق عليه</th><th></th></tr></thead><tbody>'
  +rows.map(function(m){return '<tr><td><div class="adm-who">'+avatar(m)+'<span><b>'+esc(m.full_name||"—")+'</b><small dir="ltr">'+esc(m.email)+'</small>'+(m.phone?'<small dir="ltr">'+esc(m.phone)+'</small>':'')+'</span></div></td>'
   +'<td><span class="u-badge info">'+esc(m.role_name||"—")+'</span></td><td>'+stBadge(m.status)+'</td><td>'+(m.projects.length||"—")+'</td><td>'+dt(m.last_sign_in_at)+'</td><td>'+dt(m.joined_at,1)+'</td><td>'+esc(m.approved_by_name||"—")+'</td>'
   +'<td><button type="button" class="sm" data-mem="'+m.member_id+'">'+ic("sliders-horizontal","sm")+' إدارة</button></td></tr>'}).join("")+'</tbody></table></div>'
  +(rows.length?'':'<div class="u-empty sm"><b>لا نتائج</b></div>');
 var s=$("adm-mq");s.oninput=function(){CACHE.mq=s.value;clearTimeout(s.__t);s.__t=setTimeout(function(){VIEW.members(el).then(function(){var x=$("adm-mq");x.focus();x.setSelectionRange(x.value.length,x.value.length)})},250)}};
VIEW.requests=async function(el){var st=CACHE.rqst||"pending",rs=await AD.requests(st);
 el.innerHTML='<div class="u-tools"><div class="u-seg"><button type="button" data-rqst="pending" class="'+(st==="pending"?"on":"")+'">المعلّقة</button><button type="button" data-rqst="all" class="'+(st==="all"?"on":"")+'">كل الطلبات</button></div></div>'
  +(rs.length?'<div class="adm-cards">'+rs.map(function(r){return '<div class="u-panel adm-rq"><div class="adm-who">'+avatar(r)+'<span><b>'+esc(r.full_name||"—")+'</b><small dir="ltr">'+esc(r.email)+'</small></span><span class="sp"></span>'+(r.status==="pending"?stBadge("pending"):stBadge(r.status==="approved"?"active":r.status==="rejected"?"rejected":"archived"))+'</div>'
   +'<div class="u-kv"><span>الهاتف</span><b dir="ltr">'+esc(r.phone||"—")+'</b><span>المسمى المطلوب</span><b>'+esc(r.job_title||"—")+'</b><span>تاريخ الطلب</span><b>'+dt(r.created_at)+'</b><span>البريد</span><b>'+(r.email_confirmed?'<span class="u-pos">'+ic("circle-check","sm")+' مؤكد</span>':'<span class="u-neg">'+ic("circle-alert","sm")+' غير مؤكد</span>')+'</b>'
   +(r.invitation?'<span>دعوة</span><b>من '+esc(r.invitation.by||"")+' — دور مقترح: '+esc(roleName(r.invitation.role))+'</b>':'')+(r.reason?'<span>سبب الرفض</span><b>'+esc(r.reason)+'</b>':'')+(r.reviewed_by_name?'<span>راجعه</span><b>'+esc(r.reviewed_by_name)+' — '+dt(r.reviewed_at)+'</b>':'')+'</div>'
   +(r.note?'<p class="adm-note">'+ic("file-text","sm")+' '+esc(r.note)+'</p>':'')
   +(r.status==="pending"?'<div class="setrow">'+(P.can("users.approve")?'<button type="button" class="pri" data-approve="'+r.id+'">'+ic("circle-check","sm")+' موافقة وتحديد الصلاحيات</button>':'')+(P.can("users.reject")?'<button type="button" class="danger-o" data-reject="'+r.id+'">'+ic("circle-x","sm")+' رفض</button>':'')+'</div>':'')+'</div>'}).join("")+'</div>':'<div class="u-empty"><div class="ei">'+ic("user-round","xl")+'</div><b>لا توجد طلبات '+(st==="pending"?"معلّقة":"")+'</b></div>');
 CACHE.requests=rs};
VIEW.invites=async function(el){var inv=await AD.invitations(),projs=[];try{projs=await AD.projects()}catch(e){}
 el.innerHTML='<div class="u-grid2"><div class="u-panel"><div class="p-h">'+ic("plus")+'<h3>دعوة موظف</h3></div><form id="adm-inv" class="adm-form">'
  +'<label class="g-f"><span>البريد الإلكتروني للمدعو</span><input id="iv-email" type="email" dir="ltr" required></label>'
  +'<label class="g-f"><span>الدور المقترح</span><select id="iv-role">'+grantableRoles().map(function(r){return '<option value="'+r.key+'">'+esc(r.name)+'</option>'}).join("")+'</select></label>'
  +'<label class="g-f"><span>صلاحية الدعوة (أيام)</span><input id="iv-days" type="number" min="1" max="60" value="7"></label>'
  +(projs.length?'<div class="g-f"><span>المشاريع المسموح بها</span><div class="adm-checks">'+projs.map(function(p){return '<label class="u-chk"><input type="checkbox" name="iv-proj" value="'+p.id+'"> '+esc(p.name)+'</label>'}).join("")+'</div></div>':'')
  +(P.can("users.approve")?'<label class="u-chk"><input type="checkbox" id="iv-pre"> موافقة مسبقة (يُفعَّل الحساب مباشرة بعد تأكيد بريده)</label>':'')
  +'<div class="g-err" id="iv-err"></div><button class="pri" type="submit">'+ic("key-round","sm")+' إنشاء رمز الدعوة</button></form><div id="iv-out"></div></div>'
  +'<div class="u-panel"><div class="p-h">'+ic("history")+'<h3>الدعوات</h3></div>'+(inv.length?'<div class="u-list">'+inv.map(function(i){var s={open:["info","مفتوحة"],used:["ok","مستخدمة"],revoked:["","ملغاة"],expired:["warn","منتهية"]}[i.status];
   return '<div class="li" style="cursor:default"><span class="av">'+ic("key-round","sm")+'</span><span class="t"><b dir="ltr" style="text-align:right">'+esc(i.email)+'</b><span>'+esc(i.role_name)+(i.preapproved?' · موافقة مسبقة':'')+' · تنتهي '+dt(i.expires_at,1)+' · من '+esc(i.created_by_name||"")+'</span></span><span class="u-badge '+s[0]+'">'+s[1]+'</span>'
    +(i.status==="open"?'<button type="button" class="sm ghost" data-revinv="'+i.id+'">إلغاء</button>':'')+'</div>'}).join("")+'</div>':'<div class="u-empty sm"><b>لا توجد دعوات</b></div>')+'</div></div>';
 $("adm-inv").onsubmit=async function(e){e.preventDefault();var b=e.target.querySelector("[type=submit]"),er=$("iv-err");er.textContent="";b.disabled=true;
  try{var r=await AD.invite({email:$("iv-email").value,role:$("iv-role").value,days:+$("iv-days").value||7,preapproved:$("iv-pre")&&$("iv-pre").checked,projects:[].map.call(document.querySelectorAll("[name=iv-proj]:checked"),function(x){return x.value})});
   var org=(O.active()||{}).org_name||"";var msg="دعوة للانضمام إلى «"+org+"» في برنامج يوني بور.\n1) ثبّت البرنامج وافتح «إنشاء حساب جديد» ← «رمز دعوة».\n2) سجّل بنفس البريد: "+$("iv-email").value.trim()+"\n3) رمز الدعوة: "+r.token+"\nالرمز صالح حتى "+dt(r.expires_at,1)+" ولمرة واحدة.";
   $("iv-out").innerHTML='<div class="adm-token"><b>'+ic("key-round","sm")+' رمز الدعوة (يظهر مرة واحدة فقط):</b><code dir="ltr">'+esc(r.token)+'</code><textarea readonly rows="5" id="iv-msg">'+esc(msg)+'</textarea><button type="button" class="pri" id="iv-copy">'+ic("copy","sm")+' نسخ رسالة الدعوة</button></div>';
   $("iv-copy").onclick=function(){copy(msg)};toast("تم إنشاء الدعوة","ok");e.target.reset()}catch(x){er.textContent=errText(x)}finally{b.disabled=false}}};
VIEW.roles=async function(el){var roles=O.roles(),perms=O.permissions(),rp=O.rolePerms(),grp=null,h="";
 h='<p class="u-muted">الصلاحيات الافتراضية لكل دور. يمكن تخصيصها لكل موظف من «الموظفون ← إدارة» (منح إضافي أو سحب)، ولكل مشروع على حدة. لا يمكن لأي مسؤول منح صلاحية لا يملكها، ولا تعديل المالك.</p><div class="adm-table"><table class="ptb adm-matrix"><thead><tr><th>الصلاحية</th>'+roles.map(function(r){return '<th>'+esc(r.name)+'</th>'}).join("")+'</tr></thead><tbody>';
 perms.forEach(function(p){if(p.grp!==grp){grp=p.grp;h+='<tr class="grp"><td colspan="'+(roles.length+1)+'">'+esc(grp)+'</td></tr>'}
  h+='<tr><td>'+esc(p.name)+'<small dir="ltr">'+esc(p.key)+'</small></td>'+roles.map(function(r){var on=(rp[r.key]||[]).indexOf(p.key)>=0;return '<td class="c">'+(on?'<span class="u-pos" title="ممنوحة">'+ic("check","sm")+'<span class="vh">نعم</span></span>':'<span class="u-muted" title="غير ممنوحة">—</span>')+'</td>'}).join("")+'</tr>'});
 el.innerHTML=h+'</tbody></table></div>'};
var ACT={"member.approve":"موافقة على عضو","member.reject":"رفض طلب","member.status":"تغيير حالة عضوية","member.access_change":"تعديل الدور/الصلاحيات","member.projects":"تعيين مشاريع","member.sessions_revoke":"إنهاء جلسات",
 "join_request.submit":"طلب انضمام","join_request.update":"تعديل طلب انضمام","invitation.create":"إنشاء دعوة","invitation.revoke":"إلغاء دعوة","invitation.accept":"قبول دعوة","invitation.accept_preapproved":"قبول دعوة بموافقة مسبقة",
 "owner.add":"إضافة مالك","owner.remove":"إزالة مالك","owner.bootstrap":"إنشاء مالك (إعداد أولي)","dev.preview_start":"بدء معاينة كدور (مطوّر)","dev.preview_end":"إنهاء المعاينة (مطوّر)","dev.simulate_offline":"محاكاة انقطاع الاتصال (مطوّر)","organization.update":"تعديل إعدادات الشركة","organization.join_code":"تجديد رمز الشركة","project.create":"إنشاء مشروع","project.member_perms":"صلاحيات مشروع","device.new":"جهاز جديد","device.revoke":"إنهاء جلسة جهاز"};
VIEW.audit=async function(el){var f=CACHE.af||{},ms=CACHE.members;if(!ms&&P.can("users.view")){try{ms=CACHE.members=await AD.members()}catch(e){ms=[]}}ms=ms||[];
 var rows=await AU.list({actor:f.actor||null,action:f.action||null,from:f.from?new Date(f.from).toISOString():null,to:f.to?new Date(new Date(f.to).getTime()+864e5).toISOString():null,limit:200});
 el.innerHTML='<div class="u-tools adm-filters"><select id="af-actor"><option value="">كل المستخدمين</option>'+ms.map(function(m){return '<option value="'+m.user_id+'"'+(f.actor===m.user_id?" selected":"")+'>'+esc(m.full_name||m.email)+'</option>'}).join("")+'</select>'
  +'<select id="af-action"><option value="">كل العمليات</option>'+[["member","الموظفون"],["join_request","طلبات الانضمام"],["invitation","الدعوات"],["owner","المالكون"],["organization","الشركة"],["project","المشاريع"],["device","الأجهزة"],["dev.","وضع المطوّر"]].map(function(x){return '<option value="'+x[0]+'"'+(f.action===x[0]?" selected":"")+'>'+x[1]+'</option>'}).join("")+'</select>'
  +'<label class="adm-date">من<input type="date" id="af-from" value="'+esc(f.from||"")+'"></label><label class="adm-date">إلى<input type="date" id="af-to" value="'+esc(f.to||"")+'"></label></div>'
  +(rows.length?'<div class="adm-table"><table class="ptb"><thead><tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>التفاصيل</th><th>الجهاز</th><th>النتيجة</th></tr></thead><tbody>'
  +rows.map(function(a){return '<tr><td>'+dt(a.created_at)+'</td><td>'+esc(a.actor_name||(a.actor_id?"—":"النظام"))+'</td><td>'+esc(ACT[a.action]||a.action)+'</td><td class="adm-det">'+detail(a)+'</td><td><small dir="ltr">'+esc(decDev(a.device))+'</small></td><td>'+(a.result==="success"?'<span class="u-pos">'+ic("check","sm")+' نجحت</span>':esc(a.result))+'</td></tr>'}).join("")+'</tbody></table></div>':'<div class="u-empty sm"><b>لا توجد سجلات مطابقة</b></div>');
 ["af-actor","af-action","af-from","af-to"].forEach(function(id){$(id).onchange=function(){CACHE.af={actor:$("af-actor").value,action:$("af-action").value,from:$("af-from").value,to:$("af-to").value};VIEW.audit(el)}})};
function detail(a){var n=a.new_value||{},o=a.old_value||{},bits=[];
 if(n.name)bits.push(n.name);if(n.full_name)bits.push(n.full_name);if(n.email)bits.push(n.email);
 if(n.role)bits.push((o.role&&o.role!==n.role?roleName(o.role)+" ← ":"")+roleName(n.role));
 if(n.status)bits.push((o.status?(ST[o.status]||[0,0,o.status])[2]+" ← ":"")+((ST[n.status]||[0,0,n.status])[2]));
 if(n.reason)bits.push("السبب: "+n.reason);if(n.perms&&o.perms){var add=n.perms.filter(function(x){return o.perms.indexOf(x)<0}),rem=o.perms.filter(function(x){return n.perms.indexOf(x)<0});if(add.length)bits.push("+ "+add.map(permName).join("، "));if(rem.length)bits.push("− "+rem.map(permName).join("، "))}
 if(n.sessions_revoked)bits.push("أُنهيت "+n.sessions_revoked+" جلسة");if(n.offline_hours)bits.push("العمل بدون اتصال: "+n.offline_hours+" ساعة");
 return esc(bits.join(" · ")||"—")}
VIEW.org=async function(el){var m=O.active()||{};
 el.innerHTML='<div class="u-grid2">'+(P.can("organization.manage")?'<div class="u-panel"><div class="p-h">'+ic("building-2")+'<h3>بيانات الشركة</h3></div><form id="adm-org" class="adm-form"><label class="g-f"><span>اسم الشركة</span><input id="og-name" required value="'+esc(m.org_name||"")+'"></label>'
  +'<label class="g-f"><span>مدة العمل بدون اتصال (ساعات)</span><input id="og-off" type="number" min="1" max="720" value="'+esc(m.offline_hours||24)+'"></label><p class="u-muted">بعدها يلزم الاتصال للتحقق من الحساب والصلاحيات. إلغاء الصلاحيات عن بُعد لا يصل لجهاز غير متصل إلا عند اتصاله.</p>'
  +'<div class="g-err" id="og-err"></div><button class="pri" type="submit">حفظ</button></form></div>':'')
  +(P.can("users.invite")?'<div class="u-panel"><div class="p-h">'+ic("key-round")+'<h3>رمز الانضمام للشركة</h3></div><p class="u-muted">يستخدمه الموظف عند إنشاء حسابه لطلب الانضمام. الطلب لا يفتح أي بيانات قبل موافقة مخوّل.</p><div class="adm-code"><code dir="ltr" id="og-code">'+esc(m.join_code||"—")+'</code><button type="button" id="og-copy">'+ic("copy","sm")+' نسخ</button><button type="button" id="og-regen">'+ic("refresh-cw","sm")+' تجديد الرمز</button></div><p class="u-muted">التجديد يُبطل الرمز القديم فوراً.</p></div>':'')+'</div>';
 var f=$("adm-org");if(f)f.onsubmit=async function(e){e.preventDefault();$("og-err").textContent="";try{await AD.updateOrg($("og-name").value.trim(),+$("og-off").value);await O.refresh();toast("تم حفظ إعدادات الشركة","ok")}catch(x){$("og-err").textContent=errText(x)}};
 var c=$("og-copy");if(c)c.onclick=function(){copy($("og-code").textContent)};
 var g=$("og-regen");if(g)g.onclick=async function(){if(!(await window.uiConfirm("تجديد رمز الانضمام؟\nالرمز الحالي سيتوقف عن العمل فوراً.",{ok:"تجديد"})))return;try{var r=await AD.regenCode();await O.refresh();$("og-code").textContent=r.join_code;toast("تم تجديد الرمز","ok")}catch(x){toast(errText(x),"bad")}}};
function copy(t){try{navigator.clipboard.writeText(t).then(function(){toast("تم النسخ","ok")},function(){fallback()})}catch(e){fallback()}
 function fallback(){var a=document.createElement("textarea");a.value=t;document.body.appendChild(a);a.select();try{document.execCommand("copy");toast("تم النسخ","ok")}catch(x){}a.remove()}}
function decDev(v){v=String(v||"").replace(/^unipower\/[^;]*;\s*/,"");try{return decodeURIComponent(v)}catch(e){return v}}
function roleName(k){var r=O.roles().filter(function(x){return x.key===k})[0];return r?r.name:k}
function permName(k){var p=O.permissions().filter(function(x){return x.key===k})[0];return p?p.name:k}
function grantableRoles(){var my=P.rank();return O.roles().filter(function(r){return r.key!=="OWNER"&&r.rank<my})}

/* صلاحيات مجمعة كمفاتيح تشغيل؛ ما لا يملكه المانح يظهر معطّلاً */
function permEditor(role,effective,id){var mine=P.mine(),grp=null,h='<div class="adm-perms" id="'+id+'">';
 O.permissions().forEach(function(p){if(p.grp!==grp){if(grp!==null)h+='</div>';grp=p.grp;h+='<div class="pg"><b>'+esc(grp)+'</b>'}
  var on=effective.indexOf(p.key)>=0,can=mine.indexOf(p.key)>=0;
  h+='<label class="sw'+(can||on?"":" dis")+'" title="'+esc(p.key)+(can?"":" — لا تملكها فلا يمكنك منحها")+'"><input type="checkbox" data-perm="'+p.key+'"'+(on?" checked":"")+(can||on?"":" disabled")+'><i></i><span>'+esc(p.name)+'</span></label>'});
 return h+'</div></div>'}
function readPerms(d,id,role){var rp=O.rolePerms()[role]||[],sel=[].filter.call(d.querySelectorAll("#"+id+" [data-perm]"),function(x){return x.checked}).map(function(x){return x.dataset.perm});
 return {grants:sel.filter(function(x){return rp.indexOf(x)<0}),revokes:rp.filter(function(x){return sel.indexOf(x)<0})}}
function syncRole(d,id,sel){var rp=O.rolePerms()[sel.value]||[],mine=P.mine();d.querySelectorAll("#"+id+" [data-perm]").forEach(function(x){x.checked=rp.indexOf(x.dataset.perm)>=0;x.disabled=!(mine.indexOf(x.dataset.perm)>=0||x.checked)})}

async function approveDlg(id){var r=(CACHE.requests||[]).filter(function(x){return x.id===id})[0];if(!r)return;var projs=[];try{projs=await AD.projects()}catch(e){}
 var roles=grantableRoles(),def=(r.invitation&&r.invitation.role)||"VIEWER";if(!roles.some(function(x){return x.key===def}))def=roles.length?roles[roles.length-1].key:"VIEWER";
 var pre=(r.invitation&&r.invitation.projects)||[];
 var body='<div class="adm-who">'+avatar(r)+'<span><b>'+esc(r.full_name)+'</b><small dir="ltr">'+esc(r.email)+'</small></span></div>'
  +'<label class="g-f"><span>الدور</span><select id="ap-role">'+roles.map(function(x){return '<option value="'+x.key+'"'+(x.key===def?" selected":"")+'>'+esc(x.name)+'</option>'}).join("")+'</select></label>'
  +(projs.length&&P.can("projects.assign")?'<div class="g-f"><span>المشاريع المكلّف بها</span><div class="adm-checks">'+projs.map(function(p){return '<label class="u-chk"><input type="checkbox" name="ap-proj" value="'+p.id+'"'+(pre.indexOf(p.id)>=0?" checked":"")+'> '+esc(p.name)+'</label>'}).join("")+'</div></div>':'')
  +(P.can("users.manage_permissions")?'<details class="adm-more"><summary>تخصيص الصلاحيات (اختياري)</summary>'+permEditor(def,O.rolePerms()[def]||[],"ap-perms")+'</details>':'');
 var ok=await modal("الموافقة على طلب الانضمام",body,"موافقة وتفعيل",{wide:true,onOpen:function(d){var s=d.querySelector("#ap-role");s.onchange=function(){if(d.querySelector("#ap-perms"))syncRole(d,"ap-perms",s)}},
  onOk:async function(d){var role=d.querySelector("#ap-role").value,pp=d.querySelector("#ap-perms")?readPerms(d,"ap-perms",role):{grants:[],revokes:[]};
   await AD.approve(id,role,pp.grants,pp.revokes,[].map.call(d.querySelectorAll("[name=ap-proj]:checked"),function(x){return x.value}));return true}});
 if(ok){toast("تمت الموافقة وتفعيل الحساب","ok");renderAdmin()}}
async function rejectDlg(id){var reason=await promptText("رفض طلب الانضمام","سبب الرفض (يظهر لصاحب الطلب)","مثال: لا يوجد شاغر حالياً",{ok:"رفض الطلب",danger:true});if(reason===null)return;
 try{await AD.reject(id,reason);toast("تم رفض الطلب","ok");renderAdmin()}catch(e){toast(errText(e),"bad")}}

async function memberDlg(mid){var m=(CACHE.members||[]).filter(function(x){return x.member_id===mid})[0];if(!m)return;var me=O.active()||{},projs=[];try{projs=await AD.projects()}catch(e){}
 var isOwner=m.role==="OWNER",self=m.member_id===me.member_id,canManage=!self&&!isOwner&&m.rank<P.rank();
 var roles=grantableRoles(),mp=m.projects.map(function(p){return p.id});
 var body='<div class="adm-head">'+avatar(m,"lg")+'<span><b>'+esc(m.full_name||"—")+'</b><small dir="ltr">'+esc(m.email)+'</small><small>'+esc(m.job_title||"")+(m.phone?' · <span dir="ltr">'+esc(m.phone)+'</span>':'')+'</small></span><span class="sp"></span>'+stBadge(m.status)+'</div>'
  +(m.status_reason?'<div class="g-note">'+ic("info","sm")+' '+esc(m.status_reason)+'</div>':'')
  +'<div class="u-kv"><span>الدور</span><b>'+esc(m.role_name||"—")+'</b><span>آخر دخول</span><b>'+dt(m.last_sign_in_at)+'</b><span>الانضمام</span><b>'+dt(m.joined_at)+'</b><span>وافق عليه</span><b>'+esc(m.approved_by_name||"—")+'</b></div>'
  +(canManage?'<h4>الدور والصلاحيات</h4>'+(P.can("users.manage_roles")?'<label class="g-f"><span>الدور</span><select id="md-role">'+roles.map(function(x){return '<option value="'+x.key+'"'+(x.key===m.role?" selected":"")+'>'+esc(x.name)+'</option>'}).join("")+'</select></label>':'<input type="hidden" id="md-role" value="'+esc(m.role)+'">')
   +(P.can("users.manage_permissions")?permEditor(m.role,m.perms,"md-perms"):'')
   +(projs.length&&P.can("projects.assign")?'<h4>المشاريع المكلّف بها</h4><div class="adm-checks">'+projs.map(function(p){return '<label class="u-chk"><input type="checkbox" name="md-proj" value="'+p.id+'"'+(mp.indexOf(p.id)>=0?" checked":"")+'> '+esc(p.name)+'</label>'}).join("")+'</div>':'')
   :'<p class="u-muted">'+(self?"لا يمكنك تعديل عضويتك أو صلاحياتك بنفسك.":isOwner?"المالك محمي: لا يمكن لأي مسؤول تعديل صلاحياته أو تعليقه.":"دور هذا الموظف مساوٍ لدورك أو أعلى، فلا يمكنك إدارته.")+'</p><div class="adm-perm-list">'+m.perms.map(function(p){return '<span class="u-badge">'+esc(permName(p))+'</span>'}).join("")+'</div>')
  +'<h4>الأجهزة</h4>'+(m.devices.length?'<div class="u-list">'+m.devices.map(function(d){return '<div class="li" style="cursor:default"><span class="av">'+ic(d.platform==="android"?"phone":"monitor","sm")+'</span><span class="t"><b>'+esc(d.name||"جهاز")+'</b><span>'+esc(d.platform)+' · '+esc(d.app_version)+' · آخر ظهور '+dt(d.last_seen_at)+'</span></span>'+(d.revoked?'<span class="u-badge">أُنهيت</span>':'')+'</div>'}).join("")+'</div>':'<p class="u-muted">لا أجهزة مسجلة.</p>')
  +'<h4>إجراءات</h4><div class="setrow adm-acts">'
  +(canManage&&P.can("users.suspend")?(m.status==="active"?'<button type="button" data-st="suspended">'+ic("lock","sm")+' تعليق</button><button type="button" data-st="disabled">'+ic("lock","sm")+' تعطيل</button><button type="button" data-st="archived">'+ic("archive","sm")+' أرشفة</button>':'<button type="button" data-st="active">'+ic("circle-check","sm")+' إعادة التفعيل</button>')
    +'<button type="button" data-sess="1">'+ic("log-out","sm")+' تسجيل الخروج من كل الأجهزة</button>':'')
  +(P.can("users.manage_permissions")||P.can("users.suspend")?'<button type="button" data-reset="1">'+ic("key-round","sm")+' إرسال رمز إعادة تعيين كلمة المرور</button>':'')
  +(P.isOwner()&&!self&&m.status==="active"?(isOwner?'<button type="button" class="danger-o" data-own="remove">إزالة من المالكين</button>':'<button type="button" data-own="add">جعله مالكاً للشركة</button>'):'')+'</div>'
  +'<p class="u-muted">لا يمكن لأي مسؤول رؤية كلمة مرور الموظف؛ إعادة التعيين ترسل رمزاً إلى بريده فقط.</p>';
 var res=await modal("إدارة الموظف",body,canManage?"حفظ التغييرات":null,{wide:true,
  onOpen:function(d){var s=d.querySelector("select#md-role");if(s&&d.querySelector("#md-perms"))s.onchange=function(){syncRole(d,"md-perms",s)}},
  onClick:async function(e,d){var t=e.target.closest("button");if(!t)return;
   try{
    if(t.dataset.st){var st=t.dataset.st,reason="";if(st!=="active"){reason=await promptText(st==="suspended"?"تعليق العضوية":st==="disabled"?"تعطيل العضوية":"أرشفة العضوية","السبب (يظهر للموظف)","",{ok:"تأكيد",danger:true});if(reason===null)return}
     var r=await AD.setStatus(mid,st,reason);toast(st==="active"?"أُعيد التفعيل":"تم — أُنهيت "+(r.sessions_revoked||0)+" جلسة","ok");d.remove();renderAdmin()}
    else if(t.dataset.sess){if(!(await window.uiConfirm("تسجيل خروج الموظف من كل الأجهزة؟",{ok:"تسجيل الخروج"})))return;var r2=await AD.revokeSessions(mid);toast("أُنهيت "+r2.sessions_revoked+" جلسة","ok")}
    else if(t.dataset.reset){await AD.sendPasswordReset(m.email);toast("تم إرسال رمز إعادة التعيين إلى بريد الموظف","ok")}
    else if(t.dataset.own){var add=t.dataset.own==="add";
     if(!(await window.uiConfirm(add?"جعل «"+(m.full_name||m.email)+"» مالكاً للشركة؟\nسيحصل على كل الصلاحيات ولا يمكن للمسؤولين تعديله.":"إزالة «"+(m.full_name||m.email)+"» من المالكين وتحويله إلى مسؤول؟",{ok:add?"جعله مالكاً":"إزالة",danger:!add})))return;
     if(!(await reauth("هذه عملية حساسة. أدخل كلمة المرور للتأكيد.")))return;
     add?await AD.addOwner(mid):await AD.removeOwner(mid,"ADMIN");toast("تم","ok");d.remove();renderAdmin()}
   }catch(x){toast(errText(x),"bad")}},
  onOk:async function(d){var role=d.querySelector("#md-role").value,pp=d.querySelector("#md-perms")?readPerms(d,"md-perms",role):{grants:m.grants,revokes:m.revokes};
   var curP=m.perms.slice().sort().join(),roleCh=role!==m.role;
   if(roleCh||d.querySelector("#md-perms"))await AD.setAccess(mid,role,pp.grants,pp.revokes);
   var sel=[].map.call(d.querySelectorAll("[name=md-proj]:checked"),function(x){return x.value});
   if(d.querySelector("[name=md-proj]")&&sel.slice().sort().join()!==mp.slice().sort().join())await AD.assignProjects(mid,sel);
   return true}});
 if(res===true){toast("تم حفظ التغييرات","ok");renderAdmin()}}

/* ---------- الملف الشخصي ---------- */
async function renderMe(){var host=$("viewMe");if(!host)return;var ctx=O.context()||{},pr=ctx.profile||{},u=ctx.user||{},m=O.active()||{},grp=null,perms=O.permissions();
 var pl='';perms.forEach(function(p){if(m.perms&&m.perms.indexOf(p.key)>=0){if(p.grp!==grp){grp=p.grp;pl+='<b class="pgh">'+esc(grp)+'</b>'}pl+='<span class="u-badge ok">'+ic("check","sm")+esc(p.name)+'</span>'}});
 var prefs=C.LS.get("uni_notif_mute",[]);
 host.innerHTML='<div class="u-ph"><div><h1>الملف الشخصي</h1><p>'+esc(m.org_name||"")+'</p></div></div><div class="u-grid2">'
  +'<div class="u-panel"><div class="adm-head">'+avatar({avatar:pr.avatar,full_name:pr.full_name},"xl")+'<span><b>'+esc(pr.full_name||"—")+'</b><small dir="ltr">'+esc(u.email)+'</small><small>'+esc(m.role_name||"")+' — '+esc(m.org_name||"")+'</small></span></div>'
  +'<form id="me-form" class="adm-form"><label class="g-f"><span>الاسم الكامل</span><input id="me-name" required value="'+esc(pr.full_name||"")+'"></label><div class="g-grid"><label class="g-f"><span>الهاتف</span><input id="me-phone" dir="ltr" value="'+esc(pr.phone||"")+'"></label><label class="g-f"><span>المسمى الوظيفي</span><input id="me-job" value="'+esc(pr.job_title||"")+'"></label></div>'
  +'<div class="setrow"><label class="btn" for="me-av">'+ic("image","sm")+' تغيير الصورة</label>'+(pr.avatar?'<button type="button" id="me-avdel">إزالة الصورة</button>':'')+'<input type="file" id="me-av" accept="image/*" hidden></div><div class="g-err" id="me-err"></div><button class="pri" type="submit">حفظ</button></form>'
  +'<div class="u-kv" style="margin-top:14px"><span>آخر تسجيل دخول</span><b>'+dt(u.last_sign_in_at)+'</b><span>حالة الحساب</span><b>'+stBadge(m.status)+'</b><span>تخزين الجلسة</span><b>'+(C.SEC.kind()==="os"?"مشفّر بنظام التشغيل":"تخزين التطبيق المعزول")+'</b></div></div>'
  +'<div class="u-panel"><div class="p-h">'+ic("key-round")+'<h3>كلمة المرور</h3></div><form id="me-pw" class="adm-form"><label class="g-f"><span>كلمة المرور الحالية</span><input type="password" id="pw-cur" autocomplete="current-password" dir="ltr" required></label><div class="g-grid"><label class="g-f"><span>الجديدة</span><input type="password" id="pw-new" autocomplete="new-password" dir="ltr" required></label><label class="g-f"><span>تأكيدها</span><input type="password" id="pw-new2" autocomplete="new-password" dir="ltr" required></label></div><p class="g-hint">10 أحرف على الأقل، وتحتوي حروفاً وأرقاماً.</p><div class="g-err" id="pw-err"></div><button class="pri" type="submit">تغيير كلمة المرور</button></form>'
  +'<div class="p-h" style="margin-top:18px">'+ic("shield-check")+'<h3>المصادقة الثنائية (MFA)</h3></div><p class="u-muted">تُضاف في المرحلة 4، وستكون إلزامية للمالكين والمسؤولين.</p></div>'
  +'<div class="u-panel"><div class="p-h">'+ic("monitor")+'<h3>الأجهزة المتصلة</h3></div>'+(m.devices&&m.devices.length?'<div class="u-list">'+m.devices.map(function(d){return '<div class="li" style="cursor:default"><span class="av">'+ic(d.platform==="android"?"phone":"monitor","sm")+'</span><span class="t"><b>'+esc(d.name||"جهاز")+'</b><span>'+esc(d.platform)+' · '+esc(d.app_version)+' · آخر ظهور '+dt(d.last_seen_at)+'</span></span>'+(d.revoked?'<span class="u-badge">أُنهيت</span>':'<button type="button" class="sm" data-devrev="'+d.id+'">إنهاء الجلسة</button>')+'</div>'}).join("")+'</div>':'<p class="u-muted">لا أجهزة.</p>')
  +'<div class="setrow" style="margin-top:12px"><button type="button" id="me-out">'+ic("log-out","sm")+' تسجيل الخروج</button><button type="button" id="me-outall" class="danger-o">'+ic("log-out","sm")+' الخروج من كل الأجهزة</button></div></div>'
  +'<div class="u-panel"><div class="p-h">'+ic("folder-kanban")+'<h3>المشاريع المكلّف بها</h3></div>'+(m.projects&&m.projects.length?'<div class="adm-perm-list">'+m.projects.map(function(p){return '<span class="u-badge info">'+esc(p.name)+'</span>'}).join("")+'</div>':'<p class="u-muted">'+(P.can("projects.view_all")?"تملك صلاحية مشاهدة كل المشاريع.":"لا توجد مشاريع مكلّف بها.")+'</p>')
  +'<div class="p-h" style="margin-top:18px">'+ic("bell")+'<h3>الإشعارات التي أستقبلها</h3></div><div class="adm-checks">'+[["join_request","طلبات الانضمام"],["project_created","مشاريع جديدة"],["project_assigned","تعييني لمشاريع"],["access_changed","تغيير صلاحياتي"],["new_device","دخول من جهاز جديد"]].map(function(x){return '<label class="u-chk"><input type="checkbox" data-nk="'+x[0]+'"'+(prefs.indexOf(x[0])<0?" checked":"")+'> '+x[1]+'</label>'}).join("")+'</div></div>'
  +'<div class="u-panel u-wide"><div class="p-h">'+ic("shield-check")+'<h3>الصلاحيات الممنوحة لي</h3></div><div class="adm-perm-list">'+(pl||'<span class="u-muted">لا صلاحيات</span>')+'</div></div></div>';
 if(window.uIconize)window.uIconize(host);
 $("me-form").onsubmit=async function(e){e.preventDefault();$("me-err").textContent="";try{await PF.update({full_name:$("me-name").value.trim(),phone:$("me-phone").value.trim(),job_title:$("me-job").value.trim()});await O.refresh();toast("تم حفظ الملف الشخصي","ok");renderMe();paintUser()}catch(x){$("me-err").textContent=errText(x)}};
 $("me-av").onchange=async function(){var f=this.files&&this.files[0];if(!f)return;try{var av=await window.uiGate.resizeImg(f,256);await PF.update({full_name:pr.full_name,phone:pr.phone,job_title:pr.job_title,avatar:av});await O.refresh();renderMe();paintUser()}catch(x){toast(errText(x),"bad")}};
 var dl=$("me-avdel");if(dl)dl.onclick=async function(){try{await PF.update({full_name:pr.full_name,phone:pr.phone,job_title:pr.job_title,clear_avatar:true});await O.refresh();renderMe();paintUser()}catch(x){toast(errText(x),"bad")}};
 $("me-pw").onsubmit=async function(e){e.preventDefault();var er=$("pw-err");er.textContent="";if($("pw-new").value!==$("pw-new2").value)return er.textContent="كلمتا المرور غير متطابقتين.";
  try{await A.changePassword($("pw-cur").value,$("pw-new").value);e.target.reset();toast("تم تغيير كلمة المرور","ok")}catch(x){er.textContent=x.code==="invalid_credentials"?"كلمة المرور الحالية غير صحيحة.":errText(x)}};
 host.querySelectorAll("[data-devrev]").forEach(function(b){b.onclick=async function(){if(!(await window.uiConfirm("إنهاء جلسة هذا الجهاز؟\nسيُطلب منه تسجيل الدخول عند اتصاله التالي.",{ok:"إنهاء الجلسة"})))return;try{await PF.revokeDevice(b.dataset.devrev);await O.refresh();renderMe()}catch(x){toast(errText(x),"bad")}}});
 $("me-out").onclick=async function(){if(!(await window.uiConfirm("تسجيل الخروج؟",{ok:"تسجيل الخروج"})))return;await A.signOut();O.clear();window.uiGate.show("login")};
 $("me-outall").onclick=async function(){if(!(await window.uiConfirm("الخروج من كل الأجهزة؟\nسيُطلب تسجيل الدخول على كل أجهزتك.",{ok:"الخروج من الكل",danger:true})))return;await A.signOut("global");O.clear();window.uiGate.show("login")};
 host.querySelectorAll("[data-nk]").forEach(function(c){c.onchange=async function(){var mute=[].filter.call(host.querySelectorAll("[data-nk]"),function(x){return !x.checked}).map(function(x){return x.dataset.nk});C.LS.set("uni_notif_mute",mute);try{await N.setPrefs({mute:mute})}catch(x){toast(errText(x),"bad")}}})}

/* ---------- الربط ---------- */
document.addEventListener("click",function(e){var t=e.target.closest&&e.target.closest("button");
 var pop=$("u-bellpop");if(pop&&!pop.hidden&&!e.target.closest("#u-bellpop")&&!e.target.closest("#u-bell"))pop.hidden=true;
 if(!t)return;
 if(t.id==="u-bell"){var p=$("u-bellpop");p.hidden=!p.hidden;if(!p.hidden){p.innerHTML='<div class="u-empty sm"><span class="u-spin"></span></div>';N.list(30).then(function(r){bellN=r.unread;renderBellList(r);paintBell()}).catch(function(x){p.innerHTML='<div class="pwarn">'+esc(errText(x))+'</div>'})}return}
 if(t.dataset.bell==="readall"){N.read(null).then(function(){bellN=0;pollBell()});return}
 if(t.id==="u-user"){if(window.uiGo)window.uiGo("me");return}
 if(!t.closest("#viewAdm")&&!t.closest(".uadm-dlg"))return;
 if(t.dataset.tab&&t.closest("#viewAdm")){TAB=t.dataset.tab;renderAdmin();return}
 if(t.dataset.rqst){CACHE.rqst=t.dataset.rqst;VIEW.requests($("adm-body"));return}
 if(t.dataset.mem){memberDlg(t.dataset.mem);return}
 if(t.dataset.approve){approveDlg(t.dataset.approve);return}
 if(t.dataset.reject){rejectDlg(t.dataset.reject);return}
 if(t.dataset.revinv){window.uiConfirm("إلغاء هذه الدعوة؟",{ok:"إلغاء الدعوة",danger:true}).then(function(ok){if(ok)AD.revokeInvite(t.dataset.revinv).then(function(){toast("أُلغيت الدعوة","ok");renderAdmin()},function(x){toast(errText(x),"bad")})});return}});
var hooked=false;
C.on("unlocked",function(d){applyPerms();pollBell();if(!bellT)bellT=setInterval(pollBell,60000);
 if(!hooked){hooked=true;var prev=window.uiOnView;window.uiOnView=function(v){if(prev)prev(v);if(v==="adm")renderAdmin();if(v==="me")renderMe();if(v==="set")setTimeout(fixSetSec,0);if(v==="cl"&&window.uiClaims)window.uiClaims.show()}}
 var cv=window.UNI&&window.UNI.curView;if(cv==="adm"&&d&&d.changed)renderAdmin();if(cv==="me"&&d&&d.changed)renderMe()});
C.on("locked",function(){var b=$("u-bell");if(b)b.hidden=true;var u=$("u-user");if(u)u.hidden=true});
window.uiAdmin={render:renderAdmin,renderMe:renderMe,applyPerms:applyPerms,modal:modal,errText:errText,reauth:function(){return reauth("أعد إدخال كلمة المرور لتأكيد هذا الإجراء")}};
})();
