/* UniPower 2.0 — CloudCore: الإعدادات، الاتصال بـ Supabase، التخزين الآمن للجلسة، الأحداث، الأخطاء.
   المفتاح هنا هو المفتاح العام (publishable) فقط. لا مفاتيح إدارية داخل التطبيق إطلاقاً. */
(function(){
"use strict";
var CFG=Object.assign({
  url:"https://rzqlggacbtpztwpuhvra.supabase.co",
  key:"sb_publishable_D9Ad9s7RNx2ntaP0GcIFdg_7-CHE3fo",
  version:"2.1.0-alpha.1",timeout:20000
},window.UNI_CLOUD_CONFIG||{});
CFG.url=String(CFG.url).replace(/\/+$/,"").replace(/\/rest\/v1$/,"");

/* ---------- أحداث ---------- */
var EV={};
function on(e,f){(EV[e]=EV[e]||[]).push(f);return function(){EV[e]=(EV[e]||[]).filter(function(x){return x!==f})}}
function emit(e,d){(EV[e]||[]).slice().forEach(function(f){try{f(d)}catch(x){console.error(x)}})}

/* ---------- تخزين ---------- */
var LS={get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch(e){return d}},
 set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}},
 del:function(k){try{localStorage.removeItem(k)}catch(e){}}};
/* التخزين الآمن: على ويندوز يُشفَّر برمز النظام (Electron safeStorage)؛ وعلى غيره يُحفظ في تخزين التطبيق المعزول */
var SEC={
 kind:function(){return window.store&&window.store.secureSet?"os":"app"},
 get:async function(k){if(window.store&&window.store.secureGet){try{return await window.store.secureGet(k)}catch(e){return null}}try{return localStorage.getItem("unisec_"+k)}catch(e){return null}},
 set:async function(k,v){if(window.store&&window.store.secureSet){try{await window.store.secureSet(k,v);return true}catch(e){return false}}try{localStorage.setItem("unisec_"+k,v);return true}catch(e){return false}},
 del:async function(k){if(window.store&&window.store.secureDel){try{await window.store.secureDel(k)}catch(e){}}try{localStorage.removeItem("unisec_"+k)}catch(e){}}};
var SES={get:function(k){try{return sessionStorage.getItem("unises_"+k)}catch(e){return null}},set:function(k,v){try{sessionStorage.setItem("unises_"+k,v)}catch(e){}},del:function(k){try{sessionStorage.removeItem("unises_"+k)}catch(e){}}};

/* ---------- الجهاز ---------- */
var DEV=null;
async function device(){
 if(DEV)return DEV;var key=LS.get("uni_device_key",null);
 if(!key){key="dev-"+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2));LS.set("uni_device_key",key)}
 var info={};try{if(window.store&&window.store.deviceInfo)info=await window.store.deviceInfo()}catch(e){}
 var ua=navigator.userAgent||"",plat=info.platform||(/Android/i.test(ua)?"android":/Windows/i.test(ua)?"windows":/Mac/i.test(ua)?"mac":/Linux/i.test(ua)?"linux":"web");
 var name=info.hostname||(plat==="android"?((ua.match(/Android[^;]*;\s*([^;)]+)/)||[])[1]||"هاتف Android"):"متصفح");
 DEV={key:key,name:String(name).slice(0,100),platform:plat,version:CFG.version};return DEV}
function clientInfo(){var d=DEV||{},n=String(d.name||"");try{n=encodeURIComponent(n).replace(/%20/g," ")}catch(e){n=""}return ("unipower/"+CFG.version+"; "+(d.platform||"")+"; "+n).replace(/[^\x20-\x7E]/g,"").slice(0,200)}

/* ---------- أخطاء ---------- */
function CloudError(code,message,status,detail){var e=new Error(message||code);e.name="CloudError";e.code=code;e.status=status||0;e.detail=detail;return e}
var AUTH_MSG={
 invalid_credentials:"البريد الإلكتروني أو كلمة المرور غير صحيحة.",
 email_not_confirmed:"لم يتم تأكيد البريد الإلكتروني بعد.",
 weak_password:"كلمة المرور ضعيفة: 10 أحرف على الأقل وتحتوي حروفاً وأرقاماً.",
 over_email_send_rate_limit:"تم تجاوز حد إرسال الرسائل. انتظر قليلاً ثم حاول.",
 over_request_rate_limit:"محاولات كثيرة. انتظر قليلاً ثم حاول.",
 otp_expired:"الرمز غير صحيح أو انتهت صلاحيته.",
 validation_failed:"البيانات المدخلة غير صالحة.",
 user_already_exists:"تعذّر إنشاء الحساب بهذه البيانات.",
 refresh_token_not_found:"انتهت جلسة الدخول.",session_not_found:"انتهت جلسة الدخول."};
function authError(j,status){var code=(j&&(j.error_code||j.code||j.error))||("http_"+status);if(typeof code==="number")code="http_"+code;
 var m=AUTH_MSG[code]||(status===429?AUTH_MSG.over_request_rate_limit:null)||(j&&(j.msg||j.error_description||j.message))||"تعذّر إتمام العملية.";return CloudError(code,m,status,j)}

/* ---------- الاتصال ---------- */
/* محاكاة انقطاع الاتصال (أداة المطوّر): تُحفظ للنافذة الحالية فقط */
var SIM={get offline(){try{return sessionStorage.getItem("uni_sim_offline")==="1"}catch(e){return false}},set offline(v){try{if(v)sessionStorage.setItem("uni_sim_offline","1");else sessionStorage.removeItem("uni_sim_offline")}catch(e){}}};
async function raw(method,path,body,token,extra){
 await device();
 if(SIM.offline)throw CloudError("offline","لا يوجد اتصال بالإنترنت (محاكاة من أدوات المطوّر).",0);
 var ctl=typeof AbortController!=="undefined"?new AbortController():null,t=ctl?setTimeout(function(){ctl.abort()},CFG.timeout):0,r;
 var h=Object.assign({apikey:CFG.key,"Content-Type":"application/json",Accept:"application/json","x-client-info":clientInfo()},extra||{});
 if(token)h.Authorization="Bearer "+token;
 try{r=await fetch(CFG.url+path,{method:method,headers:h,body:body===undefined?undefined:JSON.stringify(body),signal:ctl?ctl.signal:undefined})}
 catch(e){throw CloudError("offline","لا يوجد اتصال بالإنترنت أو تعذّر الوصول للخادم.",0)}
 finally{if(t)clearTimeout(t)}
 var j=null;if(r.status!==204){try{j=await r.json()}catch(e){}}
 return {ok:r.ok,status:r.status,json:j}}

/* تنظيف الإيميل والرموز: علامات الاتجاه المخفية (LRM/RLM…) التي يضيفها ويندوز عند تبديل لغة لوحة المفاتيح أو النسخ،
   والأرقام العربية-الهندية في رموز التأكيد */
var HIDDEN=/[\s\u00AD\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
function strip(v){return String(v==null?"":v).replace(HIDDEN,"")}
function cleanEmail(v){return String(v==null?"":v).replace(HIDDEN,"").toLowerCase()}
function cleanCode(v){return String(v==null?"":v).replace(/[\u0660-\u0669]/g,function(d){return String(d.charCodeAt(0)-0x660)}).replace(/[\u06F0-\u06F9]/g,function(d){return String(d.charCodeAt(0)-0x6F0)}).replace(/\D/g,"")}
if(typeof document!=="undefined")document.addEventListener("input",function(e){var t=e.target;if(!t||t.tagName!=="INPUT")return;
 var em=t.type==="email",cd=t.dataset&&t.dataset.otp==="1";if(!em&&!cd)return;var v=t.value,c=em?String(v).replace(HIDDEN,""):cleanCode(v);if(c!==v){t.value=c}},true);
function online(){return !SIM.offline&&navigator.onLine!==false}

window.UniCloud={cfg:CFG,on:on,emit:emit,LS:LS,SEC:SEC,SES:SES,device:device,clientInfo:clientInfo,raw:raw,CloudError:CloudError,authError:authError,online:online,sim:SIM,cleanEmail:cleanEmail,cleanCode:cleanCode,strip:strip};
})();
