/* UniPower — تكامل أندرويد: رقم الإصدار + التحديث التلقائي من GitHub Releases
   يعمل فقط داخل تطبيق الأندرويد (Capacitor). على Windows/المتصفح لا يفعل شيئاً.
   المسار: فحص آخر إصدار ← تنزيل ملف APK بالخلفية ← شريط «نسخة جديدة جاهزة» ← شاشة التثبيت من أندرويد (ضغطة واحدة). */
(function(){
"use strict";
var REPO="QassamAwawdeh/Unipower-Invoice",EVERY=6*3600e3,LS_LAST="uni_and_upd_last";
function C(){return window.Capacitor}
function native(){var c=C();return !!(c&&c.isNativePlatform&&c.isNativePlatform()&&c.getPlatform&&c.getPlatform()==="android")}
function P(n){var c=C();return c&&c.Plugins?c.Plugins[n]:null}
var subs=[],ready=null,busy=false,verCache=null;
function emit(d){subs.forEach(function(f){try{f(d)}catch(e){}})}
async function appVersion(){if(verCache)return verCache;try{var i=await P("App").getInfo();verCache=String(i.version||"")}catch(e){verCache=""}return verCache}
function parse(v){var m=String(v||"").match(/(\d+)\.(\d+)\.(\d+)/);return m?[+m[1],+m[2],+m[3]]:null}
function newer(a,b){var x=parse(a),y=parse(b);if(!x||!y)return false;for(var i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i]}return false}
async function latest(){var r=await fetch("https://api.github.com/repos/"+REPO+"/releases/latest",{headers:{Accept:"application/vnd.github+json"},cache:"no-store"});
 if(!r.ok)throw new Error("http "+r.status);var j=await r.json();
 var a=(j.assets||[]).filter(function(x){return /\.apk$/i.test(x.name)&&/android/i.test(x.name)})[0];
 return {version:String(j.tag_name||"").replace(/^v/,""),apk:a?a.browser_download_url:null,size:a?a.size:0}}
async function download(info){var FS=P("Filesystem"),h=null;
 try{if(FS.addListener)h=await FS.addListener("progress",function(p){if(p&&p.contentLength>0)emit({state:"progress",percent:Math.round(p.bytes*100/p.contentLength)})})}catch(e){}
 try{var name="UniPower-"+info.version+".apk";
  try{await FS.deleteFile({path:name,directory:"CACHE"})}catch(e){}
  var r=await FS.downloadFile({url:info.apk,path:name,directory:"CACHE",progress:true,recursive:true});
  var path=r&&r.path;if(!path){var u=await FS.getUri({path:name,directory:"CACHE"});path=u.uri}
  return String(path).replace(/^file:\/\//,"")}
 finally{try{if(h&&h.remove)h.remove()}catch(e){}}}
async function check(manual){
 if(!native())return "dev";if(busy)return "busy";
 if(ready){emit({state:"ready",version:ready.version});return "ready"}
 busy=true;emit({state:"checking"});
 try{var cur=await appVersion(),info=await latest();
  try{localStorage.setItem(LS_LAST,String(Date.now()))}catch(e){}
  if(!info.apk||!newer(info.version,cur)){emit({state:"none"});return "none"}
  emit({state:"available",version:info.version});
  var path=await download(info);ready={version:info.version,path:path};
  emit({state:"ready",version:info.version});return "ready"}
 catch(e){emit({state:"error",error:String(e&&e.message||e)});if(manual)throw e;return "error"}
 finally{busy=false}}
async function install(){if(!ready)return false;
 try{await P("FileOpener").openFile({path:ready.path,mimeType:"application/vnd.android.package-archive"});return true}
 catch(e){if(window.uiToast)uiToast("تعذّر فتح شاشة التثبيت. اسمح للتطبيق بـ«تثبيت التطبيقات غير المعروفة» من إعدادات أندرويد ثم جرّب مرة ثانية.","bad",8000);return false}}
function due(){var t=0;try{t=+localStorage.getItem(LS_LAST)||0}catch(e){}return Date.now()-t>EVERY}
function boot(){if(!native())return;
 document.documentElement.classList.add("is-android");
 // شريط التحديث: نص الزر يناسب أندرويد
 subs.push(function(d){if(d.state==="ready"){var g=document.getElementById("updGo");if(g)g.textContent="تثبيت التحديث"}});
 setTimeout(function(){if(due())check(false)},6000);
 try{P("App").addListener("resume",function(){if(due())check(false)})}catch(e){}}
window.UniAndroid={native:native,store:{appVersion:appVersion,checkUpdate:function(){return check(true)},onUpdate:function(f){subs.push(f)},installUpdate:install},_newer:newer};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
