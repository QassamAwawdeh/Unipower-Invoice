/* UniPower 2.0 — OrganizationService, PermissionService, AdminService, AuditService, NotificationService, ProfileService
   الصلاحيات تُطبَّق على الخادم (RLS + دوال)، وما هنا يستخدمها لإظهار ما يحق للمستخدم فقط. */
(function(){
"use strict";
var C=window.UniCloud,A=window.AuthService;
var CTX=null,ORG=null;
function ctxKey(){var u=A.user();return u?"uni_ctx_"+u.id:null}
function pickActive(ctx){var ms=(ctx&&ctx.memberships)||[];return ms.filter(function(m){return m.status==="active"})[0]||null}
function latest(ctx){var ms=(ctx&&ctx.memberships)||[];return ms.slice().sort(function(a,b){return String(b.joined_at).localeCompare(String(a.joined_at))})[0]||null}

var Org={
 /* يجلب السياق من الخادم ويحفظ نسخة للعمل بدون إنترنت ضمن المدة التي تحددها الإدارة */
 refresh:async function(){
  var ctx=await A.rpc("my_context");CTX=ctx;ORG=pickActive(ctx);
  C.LS.set(ctxKey(),{ctx:ctx,verified_at:Date.now()});C.emit("context",ctx);return ctx},
 cached:function(){var k=ctxKey();return k?C.LS.get(k,null):null},
 useCached:function(){var c=Org.cached();if(!c)return null;CTX=c.ctx;ORG=pickActive(CTX);return CTX},
 /* هل يُسمح بالعمل بدون اتصال الآن؟ */
 offlineAllowed:function(){var c=Org.cached();if(!c||!c.ctx)return false;var m=pickActive(c.ctx);if(!m)return false;
  var hrs=m.offline_hours||24;return Date.now()-c.verified_at<hrs*3600e3},
 offlineLeft:function(){var c=Org.cached();if(!c)return 0;var m=pickActive(c.ctx);var hrs=(m&&m.offline_hours)||24;return Math.max(0,c.verified_at+hrs*3600e3-Date.now())},
 context:function(){return CTX},active:function(){return ORG},latest:function(){return latest(CTX)},
 orgId:function(){return ORG&&ORG.org_id},
 clear:function(){CTX=null;ORG=null},
 roles:function(){return (CTX&&CTX.roles)||[]},permissions:function(){return (CTX&&CTX.permissions)||[]},rolePerms:function(){return (CTX&&CTX.role_permissions)||{}},
 submitJoin:function(code,d){return A.rpc("submit_join_request",{p_join_code:C.strip(code).toUpperCase(),p_full_name:d.full_name,p_phone:d.phone||"",p_job_title:d.job_title||"",p_note:d.note||""})},
 acceptInvite:function(token,d){return A.rpc("accept_invitation",{p_token:C.strip(token),p_full_name:d.full_name,p_phone:d.phone||"",p_job_title:d.job_title||"",p_note:d.note||""})},
 updateRequest:function(id,d){return A.rpc("update_my_join_request",{p_request:id,p_full_name:d.full_name,p_phone:d.phone||"",p_job_title:d.job_title||"",p_note:d.note||""})},
 registerDevice:async function(){var d=await C.device();return A.rpc("register_device",{p_device_key:d.key,p_name:d.name,p_platform:d.platform,p_app_version:d.version})},
 reactivateDevice:async function(){var d=await C.device();return A.rpc("reactivate_my_device",{p_device_key:d.key})}
};

/* المعاينة (للمطوّر فقط): تعرض البرنامج بصلاحيات دور آخر. تقلّل فقط ولا تضيف، والخادم يبقى يحاسب بالصلاحيات الحقيقية */
function pvGet(){var p=null,u=A.user();try{p=JSON.parse(C.SES.get("uni_preview")||"null")}catch(e){}if(!p||!u||p.uid!==u.id||!(CTX&&CTX.is_developer))return null;
 var r=Org.roles().filter(function(x){return x.key===p.role})[0];if(!r||r.key==="OWNER")return null;return {role:r.key,name:r.name,rank:r.rank,perms:(CTX.role_permissions||{})[r.key]||[]}}
function realCan(p){return !!(ORG&&ORG.perms&&ORG.perms.indexOf(p)>=0)}
var Perm={
 can:function(p){if(!realCan(p))return false;var pv=pvGet();return !pv||pv.perms.indexOf(p)>=0},
 any:function(list){return list.some(Perm.can)},
 all:function(list){return list.every(Perm.can)},
 role:function(){var pv=pvGet();return pv?pv.role:(ORG&&ORG.role)},rank:function(){var pv=pvGet();return pv?pv.rank:((ORG&&ORG.rank)||0)},
 isOwner:function(){return Perm.role()==="OWNER"},
 mine:function(){return ((ORG&&ORG.perms)||[]).filter(Perm.can)},
 realRole:function(){return ORG&&ORG.role},realCan:realCan,
 isDeveloper:function(){return !!(CTX&&CTX.is_developer)},
 preview:function(){return pvGet()},
 startPreview:async function(role){if(!Perm.isDeveloper())throw C.CloudError("forbidden","هذه الأداة للمطوّر فقط");
  var r=Org.roles().filter(function(x){return x.key===role})[0];if(!r||role==="OWNER")throw C.CloudError("bad_role","دور غير صالح للمعاينة");
  var old=pvGet();C.SES.set("uni_preview",JSON.stringify({role:role,uid:A.user().id}));
  try{if(old)await A.rpc("dev_log",{p_org:Org.orgId(),p_action:"dev.preview_end",p_detail:{role:old.role}});await A.rpc("dev_log",{p_org:Org.orgId(),p_action:"dev.preview_start",p_detail:{role:role}})}catch(e){if(e.code!=="offline")console.warn(e)}
  C.emit("preview",pvGet());C.emit("unlocked",{context:CTX,changed:true})},
 endPreview:async function(){var old=pvGet();C.SES.del("uni_preview");
  if(old){try{await A.rpc("dev_log",{p_org:Org.orgId(),p_action:"dev.preview_end",p_detail:{role:old.role}})}catch(e){if(e.code!=="offline")console.warn(e)}}
  C.emit("preview",null);C.emit("unlocked",{context:CTX,changed:true})}
};

function oid(){var o=Org.orgId();if(!o)throw C.CloudError("not_member","لست عضواً نشطاً");return o}
var Admin={
 overview:function(){return A.rpc("admin_overview",{p_org:oid()})},
 members:function(){return A.rpc("admin_list_members",{p_org:oid()})},
 requests:function(st){return A.rpc("admin_list_requests",{p_org:oid(),p_status:st||"pending"})},
 approve:function(id,role,grants,revokes,projects){return A.rpc("approve_join_request",{p_request:id,p_role:role,p_grants:grants||[],p_revokes:revokes||[],p_projects:projects||[]})},
 reject:function(id,reason){return A.rpc("reject_join_request",{p_request:id,p_reason:reason||""})},
 setAccess:function(mid,role,grants,revokes){return A.rpc("set_member_access",{p_member:mid,p_role:role,p_grants:grants||[],p_revokes:revokes||[]})},
 setStatus:function(mid,st,reason){return A.rpc("set_member_status",{p_member:mid,p_status:st,p_reason:reason||""})},
 revokeSessions:function(mid){return A.rpc("revoke_member_sessions",{p_member:mid})},
 projects:function(){return A.rpc("admin_list_projects",{p_org:oid()})},
 createProject:function(name){return A.rpc("create_project_basic",{p_org:oid(),p_name:name})},
 assignProjects:function(mid,ids,role){return A.rpc("assign_member_projects",{p_member:mid,p_projects:ids||[],p_project_role:role||"member"})},
 invite:function(o){return A.rpc("create_invitation",{p_org:oid(),p_email:C.cleanEmail(o.email),p_role:o.role,p_grants:o.grants||[],p_projects:o.projects||[],p_days:o.days||7,p_preapproved:!!o.preapproved})},
 invitations:function(){return A.rpc("list_invitations",{p_org:oid()})},
 revokeInvite:function(id){return A.rpc("revoke_invitation",{p_id:id})},
 updateOrg:function(name,hours){return A.rpc("update_organization",{p_org:oid(),p_name:name,p_offline_hours:hours})},
 regenCode:function(){return A.rpc("regenerate_join_code",{p_org:oid()})},
 addOwner:function(mid){return A.rpc("add_owner",{p_member:mid})},
 removeOwner:function(mid,role){return A.rpc("remove_owner",{p_member:mid,p_new_role:role})},
 sendPasswordReset:function(email){return A.recover(email)}
};
var Audit={list:function(f){f=f||{};return A.rpc("list_audit",{p_org:oid(),p_actor:f.actor||null,p_action:f.action||null,p_from:f.from||null,p_to:f.to||null,p_project:f.project||null,p_limit:f.limit||100,p_before:f.before||null})}};
var Notif={
 list:function(n){return A.rpc("my_notifications",{p_limit:n||50})},
 read:function(ids){return A.rpc("mark_notifications_read",{p_ids:ids||null})},
 setPrefs:function(p){return A.rpc("set_my_preferences",{p_prefs:p})}
};
var Profile={
 update:function(d){return A.rpc("update_my_profile",{p_full_name:d.full_name,p_phone:d.phone||"",p_job_title:d.job_title||"",p_avatar:d.avatar||null,p_clear_avatar:!!d.clear_avatar})},
 revokeDevice:function(id){return A.rpc("revoke_my_device",{p_device:id})}
};
window.OrganizationService=Org;window.PermissionService=Perm;window.AdminService=Admin;window.AuditService=Audit;window.NotificationService=Notif;window.ProfileService=Profile;
})();
