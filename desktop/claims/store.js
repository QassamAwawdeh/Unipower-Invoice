/* UniPower — تخزين المطالبات والأجهزة والكفالات على الجهاز (ملف _claims.json بجانب المشاريع، أو localStorage في وضع الويب/الهاتف)
   الشكل: { claims:{id:claim}, equipment:{id:eq}, settings:{} } — المزامنة السحابية تقرأ وتكتب عبر هذه الواجهة فقط. */
(function(){
"use strict";
var D={claims:{},equipment:{},settings:{}},loaded=false,T=null,subs=[],LSK="uni_claims";
async function load(){
 var t=null;try{if(window.store&&window.store.claimsGet)t=await window.store.claimsGet()}catch(e){}
 if(t==null){try{t=localStorage.getItem(LSK)}catch(e){}}
 try{var o=t?JSON.parse(t):null;if(o){D={claims:o.claims||{},equipment:o.equipment||{},settings:o.settings||{}}}}catch(e){console.warn("claims load",e)}
 loaded=true;return D}
async function saveNow(){clearTimeout(T);var t=JSON.stringify(D);
 try{if(window.store&&window.store.claimsSet){await window.store.claimsSet(t);return true}}catch(e){toast("تعذّر حفظ المطالبات على الجهاز","bad");return false}
 try{localStorage.setItem(LSK,t);return true}catch(e){toast("تعذّر حفظ المطالبات: ذاكرة الجهاز ممتلئة","bad");return false}}
function toast(m,k){if(window.uiToast)window.uiToast(m,k)}
function changed(quiet){clearTimeout(T);T=setTimeout(function(){saveNow().then(function(){if(!quiet&&window.UniSync)window.UniSync.soon()})},150);subs.forEach(function(f){try{f()}catch(e){}})}
var S={
 ready:function(){return loaded},load:load,saveNow:saveNow,
 data:function(){return D},
 all:function(){return Object.keys(D.claims).map(function(k){return D.claims[k]})},
 get:function(id){return D.claims[id]||null},
 put:function(c,quiet){c.updatedAt=Date.now();D.claims[c.id]=c;changed(quiet);return c},
 remove:function(id,quiet){delete D.claims[id];changed(quiet)},
 eqAll:function(){return Object.keys(D.equipment).map(function(k){return D.equipment[k]})},
 eq:function(id){return D.equipment[id]||null},
 eqPut:function(e,quiet){e.updatedAt=Date.now();D.equipment[e.id]=e;changed(quiet);return e},
 eqRemove:function(id,quiet){delete D.equipment[id];changed(quiet)},
 settings:function(){return D.settings||{}},
 setSettings:function(s,quiet){D.settings=s||{};changed(quiet)},
 // للمزامنة: كتابة جماعية بدون إعادة رفع
 replaceAll:function(o){D={claims:o.claims||{},equipment:o.equipment||{},settings:o.settings||{}};changed(true)},
 commit:function(){changed(true);return saveNow()},
 on:function(f){subs.push(f)},
 // استرجاع نسخة احتياطية: يضيف الناقص فقط، ولا يستبدل مطالبة موجودة بصمت (خصوصاً الرسمية)
 mergeBackup:function(o){var r={added:0,kept:0,eqAdded:0};if(!o)return r;
  Object.keys(o.claims||{}).forEach(function(k){var c=o.claims[k];if(!c||!c.id)return;if(D.claims[c.id]){if(JSON.stringify(D.claims[c.id])!==JSON.stringify(c))r.kept++;return}D.claims[c.id]=c;r.added++});
  Object.keys(o.equipment||{}).forEach(function(k){var e=o.equipment[k];if(!e||!e.id||D.equipment[e.id])return;D.equipment[e.id]=e;r.eqAdded++});
  if(o.settings&&!Object.keys(D.settings||{}).length)D.settings=o.settings;
  changed(false);return r}
};
window.ClaimsStore=S;
})();
