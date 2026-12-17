/* UniPower 2.0 — AuthService: الدخول، التسجيل، تأكيد البريد برمز، استعادة كلمة المرور، إعادة التحقق، تجديد الجلسة.
   لا تُحفظ كلمات المرور إطلاقاً. الجلسة تُحفظ في التخزين الآمن عند «تذكّرني»، وإلا تبقى لجلسة التشغيل الحالية فقط. */
(function(){
"use strict";
var C=window.UniCloud,S=null,refreshing=null;
var KEY="session";
function now(){return Math.floor(Date.now()/1000)}
function pick(j){return {access_token:j.access_token,refresh_token:j.refresh_token,expires_at:j.expires_at||now()+(j.expires_in||3600),
  user:{id:j.user&&j.user.id,email:j.user&&j.user.email,email_confirmed:!!(j.user&&j.user.email_confirmed_at),last_sign_in_at:j.user&&j.user.last_sign_in_at}}}
async function persist(remember){
 if(!S){await C.SEC.del(KEY);C.SES.del(KEY);return}
 var txt=JSON.stringify(S);
 if(remember){await C.SEC.set(KEY,txt);C.SES.del(KEY);C.LS.set("uni_remember",true)}
 else{C.SES.set(KEY,txt);await C.SEC.del(KEY);C.LS.set("uni_remember",false)}}
function remembered(){return C.LS.get("uni_remember",true)}
async function setSession(j,remember){S=pick(j);await persist(remember==null?remembered():remember);C.emit("session",S)}

async function authPost(path,body,token){var r=await C.raw("POST","/auth/v1/"+path,body,token);if(!r.ok)throw C.authError(r.json,r.status);return r.json}
function strong(p){p=String(p||"");return p.length>=10&&/[A-Za-z\u0600-\u06FF]/.test(p)&&/\d/.test(p)}

var Auth={
 init:async function(){
  var t=C.SES.get(KEY)||await C.SEC.get(KEY);
  if(t){try{S=JSON.parse(t)}catch(e){S=null}}
  return S},
 session:function(){return S},
 user:function(){return S&&S.user},
 strong:strong,
 signIn:async function(email,password,remember){
  var j=await authPost("token?grant_type=password",{email:String(email||"").trim().toLowerCase(),password:password});
  await setSession(j,remember);C.LS.set("uni_last_email",String(email||"").trim().toLowerCase());return S},
 signUp:async function(email,password,meta){
  if(!strong(password))throw C.CloudError("weak_password","كلمة المرور ضعيفة: 10 أحرف على الأقل وتحتوي حروفاً وأرقاماً.");
  var j=await authPost("signup",{email:String(email||"").trim().toLowerCase(),password:password,data:meta||{}});
  return {pendingVerification:!j.access_token,session:j.access_token?(await setSession(j,true),S):null}},
 verifyEmail:async function(email,code,remember){var j=await authPost("verify",{type:"email",email:String(email).trim().toLowerCase(),token:String(code).trim()});await setSession(j,remember);return S},
 resend:async function(email){await authPost("resend",{type:"signup",email:String(email).trim().toLowerCase()});return true},
 recover:async function(email){await authPost("recover",{email:String(email).trim().toLowerCase()});return true},
 verifyRecovery:async function(email,code){var j=await authPost("verify",{type:"recovery",email:String(email).trim().toLowerCase(),token:String(code).trim()});await setSession(j,remembered());return S},
 setPassword:async function(pw){
  if(!strong(pw))throw C.CloudError("weak_password","كلمة المرور ضعيفة: 10 أحرف على الأقل وتحتوي حروفاً وأرقاماً.");
  var r=await C.raw("PUT","/auth/v1/user",{password:pw},await Auth.token());if(!r.ok)throw C.authError(r.json,r.status);return true},
 /* إعادة التحقق بكلمة المرور قبل العمليات الحساسة (يحدّث وقت المصادقة في الجلسة) */
 reauth:async function(password){if(!S)throw C.CloudError("no_auth","يلزم تسجيل الدخول");return Auth.signIn(S.user.email,password,remembered())},
 changePassword:async function(current,next){await Auth.reauth(current);await Auth.setPassword(next);return true},
 token:async function(force){
  if(!S)throw C.CloudError("no_auth","يلزم تسجيل الدخول");
  if(!force&&S.expires_at-now()>60)return S.access_token;
  if(refreshing)return refreshing;
  refreshing=(async function(){
   try{var r=await C.raw("POST","/auth/v1/token?grant_type=refresh_token",{refresh_token:S.refresh_token});
    if(!r.ok){var e=C.authError(r.json,r.status);if(r.status===400||r.status===401||r.status===403){await Auth.clear();C.emit("signedout",{reason:"expired"});throw C.CloudError("session_expired","انتهت جلسة الدخول أو أُنهيت من الإدارة. سجّل الدخول مجدداً.",r.status)}throw e}
    var keepUser=S.user;S=pick(r.json);if(!S.user.id)S.user=keepUser;await persist(remembered());return S.access_token}
   finally{refreshing=null}})();
  return refreshing},
 signOut:async function(scope){
  try{if(S)await C.raw("POST","/auth/v1/logout"+(scope==="global"?"?scope=global":""),undefined,S.access_token)}catch(e){}
  await Auth.clear();C.emit("signedout",{reason:"logout"})},
 clear:async function(){S=null;await C.SEC.del(KEY);C.SES.del(KEY)},
 /* استدعاء دالة على الخادم (RPC) مع تجديد تلقائي للجلسة */
 rpc:async function(fn,args){
  var tok=await Auth.token(false),r=await C.raw("POST","/rest/v1/rpc/"+fn,args||{},tok);
  if(r.status===401){tok=await Auth.token(true);r=await C.raw("POST","/rest/v1/rpc/"+fn,args||{},tok)}
  if(!r.ok){var j=r.json||{};throw C.CloudError(j.hint||j.code||("http_"+r.status),j.message||"تعذّر تنفيذ العملية",r.status,j)}
  return r.json}
};
window.AuthService=Auth;
})();
