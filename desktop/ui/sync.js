/* UniPower — المزامنة السحابية (Supabase).
   المبدأ: الجهاز هو الأساس دائماً (يعمل بدون إنترنت)، والسحابة نسخة مشتركة بين أعضاء الشركة.
   كل فاتورة/مشروع/حركة/منصة… سجل مستقل برقم نسخة (rev). يُرفع التعديل فقط إذا بُني على آخر نسخة،
   وعند التعارض تُعتمد نسخة السحابة وتُحفظ نسخة الجهاز في «التعارضات» لاستعادتها بضغطة — لا شيء يُمسح بصمت.
   المفتاح المستخدم هو المفتاح العام (publishable) فقط؛ الحماية بصلاحيات الجداول (RLS) على الخادم. */
(function(){
"use strict";
var CFG=Object.assign({url:"https://rzqlggacbtpztwpuhvra.supabase.co",key:"sb_publishable_D9Ad9s7RNx2ntaP0GcIFdg_7-CHE3fo",interval:45000},window.UNI_SYNC_CONFIG||{});
CFG.url=String(CFG.url).replace(/\/+$/,"").replace(/\/rest\/v1$/,"");
var $=function(i){return document.getElementById(i)};
var LS={get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch(e){return d}},set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}},del:function(k){try{localStorage.removeItem(k)}catch(e){}}};
function ic(n,c){return window.uIcon?window.uIcon(n,c):""}
function esc(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function U(){return window.UNI}
function toast(t,k,ms){if(window.uiToast)window.uiToast(t,k,ms)}

/* ---------- أدوات ---------- */
function canon(v){if(v===null||v===undefined||typeof v!=="object")return JSON.stringify(v===undefined?null:v);if(Array.isArray(v))return "["+v.map(canon).join(",")+"]";
 return "{"+Object.keys(v).filter(function(k){return v[k]!==undefined}).sort().map(function(k){return JSON.stringify(k)+":"+canon(v[k])}).join(",")+"}"}
function hash(v){var s=canon(v),a=0x811c9dc5,b=0x1b873593;for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,0x5bd1e995);b^=b>>>13}return (a>>>0).toString(36)+"."+(b>>>0).toString(36)+"."+s.length.toString(36)}
function clone(v){return v==null?v:JSON.parse(JSON.stringify(v))}
function nk(k){return String(k).replace(/[\\\/:*?"<>|\u0000-\u001f]/g,"_").trim().slice(0,80)||"invoice"} /* نفس تسمية ملفات ويندوز */
var KINDS_DEL={inv:1,prj:1,pmap:1,psmap:1,led:1,sol:1}; /* أنواع يُسمح بمزامنة حذفها؛ القوائم المفردة لا تُحذف أبداً تلقائياً */
var SOLK={sol:1,solset:1,soltpl:1};
var KLABEL={inv:"مستند",prj:"مشروع",pmap:"ربط مستند بمشروع",psmap:"ربط منصة بمشروع",led:"حركة في السجل المالي",pdefs:"نسب الأرباح الافتراضية",cat:"قائمة الأصناف",stamp:"الختم",sol:"تصميم منصة",solset:"إعدادات المصمم",soltpl:"قوالب المصمم"};

/* ---------- الحالة ---------- */
var S={sess:LS.get("uni_sb_session",null),org:LS.get("uni_sync_org",null),status:"signedout",msg:"",busy:false,last:LS.get("uni_sync_last",0),timer:0,soon:0,err:""};
function bkey(){return S.org?"uni_sync_base_"+S.org.id:"uni_sync_base_x"}
function skey(){return S.org?"uni_sync_seq_"+S.org.id:"uni_sync_seq_x"}
function pkey(){return S.org?"uni_sync_pend_"+S.org.id:"uni_sync_pend_x"}
function conflicts(){return LS.get("uni_sync_conf",[])}
function setStatus(st,msg){S.status=st;S.msg=msg||"";paint()}

/* ---------- الاتصال ---------- */
function netErr(e){return e&&(e.name==="TypeError"||e.offline)}
async function authCall(path,body){
 var r;try{r=await fetch(CFG.url+"/auth/v1/"+path,{method:"POST",headers:{apikey:CFG.key,"Content-Type":"application/json"},body:JSON.stringify(body)})}catch(e){e.offline=true;throw e}
 var j={};try{j=await r.json()}catch(e){}
 if(!r.ok){var m=j.error_description||j.msg||j.message||j.error||("HTTP "+r.status);var er=new Error(m);er.status=r.status;er.auth=true;throw er}
 return j}
function saveSess(j){S.sess={access_token:j.access_token,refresh_token:j.refresh_token,expires_at:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),user:{id:j.user&&j.user.id,email:j.user&&j.user.email}};LS.set("uni_sb_session",S.sess)}
async function token(force){
 if(!S.sess)throw Object.assign(new Error("signedout"),{signedout:true});
 if(force||S.sess.expires_at-Date.now()/1000<90){
  try{var j=await authCall("token?grant_type=refresh_token",{refresh_token:S.sess.refresh_token});saveSess(j)}
  catch(e){if(e.auth&&(e.status===400||e.status===401)){S.sess=null;LS.del("uni_sb_session");throw Object.assign(new Error("expired"),{signedout:true,expired:true})}throw e}}
 return S.sess.access_token}
async function rest(method,path,body,retried){
 var t=await token(false),r;
 try{r=await fetch(CFG.url+path,{method:method,headers:{apikey:CFG.key,Authorization:"Bearer "+t,"Content-Type":"application/json",Accept:"application/json"},body:body?JSON.stringify(body):undefined})}catch(e){e.offline=true;throw e}
 if(r.status===401&&!retried){await token(true);return rest(method,path,body,true)}
 var j=null;try{j=await r.json()}catch(e){}
 if(!r.ok){var er=new Error((j&&(j.message||j.hint))||("HTTP "+r.status));er.status=r.status;throw er}
 return j}
async function loadOrg(){
 var rows=await rest("GET","/rest/v1/uni_members?select=org_id,role,uni_orgs(name)&user_id=eq."+encodeURIComponent(S.sess.user.id));
 if(!rows||!rows.length)return null;var r=rows[0];return {id:r.org_id,role:r.role,name:(r.uni_orgs&&r.uni_orgs.name)||""}}

/* ---------- قراءة بيانات الجهاز كسجلات ---------- */
async function collect(base){
 var u=U(),L={},invMap={},solar=null;
 function add(kind,key,val){if(val===undefined||val===null)return;key=String(key);var k=kind+"|"+key;L[k]={kind:kind,key:key,val:val,h:hash(val)}}
 var list=await window.store.list();
 for(var i=0;i<list.length;i++){var r=list[i],key=nk(r.id),k="inv|"+key,b=base[k];invMap[key]=r.id;
  if(b&&b.sa===r.savedAt&&b.h){L[k]={kind:"inv",key:key,h:b.h,sa:r.savedAt,lazy:r.id};continue}
  var j;try{j=await window.store.load(r.id)}catch(e){continue}
  if(!j||!j.data)continue;
  var val={srcId:j.srcId!=null?String(j.srcId):String(r.id),meta:j.meta||{},data:j.data};L[k]={kind:"inv",key:key,val:val,h:hash(val),sa:r.savedAt}}
 var PR=u.prGet();
 (PR.projects||[]).forEach(function(p){if(p&&p.id)add("prj",p.id,p)});
 Object.keys(PR.map||{}).forEach(function(k){add("pmap",nk(k),PR.map[k])});
 Object.keys(PR.smap||{}).forEach(function(k){add("psmap",k,PR.smap[k])});
 (PR.led||[]).forEach(function(l){if(l)add("led",l.id||("h"+hash(l)),l)});
 if(PR.defs)add("pdefs","_",PR.defs);
 var cat=u.catGet();if(Array.isArray(cat)&&cat.length)add("cat","_",cat);
 var st=u.stampGet();if(st)add("stamp","_",st);
 var t=null;try{t=await u.solarRead()}catch(e){}
 try{solar=t?JSON.parse(t):null}catch(e){solar=null}
 if(solar&&solar.projects&&typeof solar.projects==="object"){Object.keys(solar.projects).forEach(function(id){add("sol",id,solar.projects[id])});
  if(solar.settings)add("solset","_",solar.settings);if(Array.isArray(solar.tpl)&&solar.tpl.length)add("soltpl","_",solar.tpl)}
 return {L:L,invMap:invMap,solar:solar,solarOk:(t==="")||(t!=null&&solar!=null)}}

/* ---------- كتابة سجلات السحابة على الجهاز ---------- */
async function applyLocal(recs,ctx){
 var u=U(),PR=u.prGet(),prCh=false,solCh=false,sol=ctx.solar&&ctx.solar.projects?ctx.solar:{settings:null,projects:{},last:null,tpl:[],hist:{}};
 if(!sol.projects)sol.projects={};
 for(var i=0;i<recs.length;i++){var r=recs[i],d=r.deleted?null:r.data;
  switch(r.kind){
   case "inv":{var lid=ctx.invMap[r.key]||r.key;
    if(r.deleted){try{await window.store.remove(lid)}catch(e){}delete ctx.invMap[r.key]}
    else{var sid=await window.store.save(d.srcId||r.key,{meta:d.meta,data:d.data},{key:lid});ctx.invMap[r.key]=sid||lid}
    break}
   case "prj":{var ix=-1;PR.projects.forEach(function(p,j){if(p.id===r.key)ix=j});
    if(r.deleted){if(ix>=0)PR.projects.splice(ix,1)}else if(ix>=0)PR.projects[ix]=d;else PR.projects.push(d);prCh=true;break}
   case "pmap":{var mk=ctx.invMap[r.key]||r.key;if(r.deleted)delete PR.map[mk];else PR.map[mk]=d;prCh=true;break}
   case "psmap":{if(r.deleted)delete PR.smap[r.key];else PR.smap[r.key]=d;prCh=true;break}
   case "led":{PR.led=(PR.led||[]).filter(function(l){return (l.id||("h"+hash(l)))!==r.key});if(!r.deleted)PR.led.push(d);prCh=true;break}
   case "pdefs":{if(!r.deleted&&d){PR.defs=d;prCh=true}break}
   case "cat":{if(!r.deleted&&Array.isArray(d))await u.catPut(d);break}
   case "stamp":{if(!r.deleted)await u.stampPut(d);break}
   case "sol":{if(r.deleted)delete sol.projects[r.key];else sol.projects[r.key]=d;solCh=true;break}
   case "solset":{if(!r.deleted&&d){sol.settings=d;solCh=true}break}
   case "soltpl":{if(!r.deleted&&Array.isArray(d)){sol.tpl=d;solCh=true}break}
  }}
 if(prCh){PR.projects.sort(function(a,b){return (a.created||0)-(b.created||0)});await u.prCommit()}
 if(solCh){if(!(await u.solarWrite(JSON.stringify(sol))))throw new Error("solar-write");ctx.solar=sol;u.solarReload()}}

/* ---------- المزامنة ---------- */
function labelOf(c){var v=c.val||{};if(c.kind==="inv")return (v.meta&&v.meta.kind==="ms"?"فاتورة مصانعة ":(v.meta&&v.meta.doc==="qt"?"عرض سعر ":"فاتورة "))+(v.srcId||c.key)+(v.meta&&v.meta.cust?" — "+v.meta.cust:"");
 if(c.kind==="prj")return "مشروع: "+(v.name||c.key);if(c.kind==="sol")return "منصة: "+(v.name||c.key);if(c.kind==="led")return "حركة: "+(v.who||"")+" "+(v.a||"");return KLABEL[c.kind]||c.kind}
function keepConflict(kind,key,val,why){if(val==null)return;var a=conflicts();var c={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),kind:kind,key:key,val:val,at:Date.now(),why:why||""};c.label=labelOf(c);a.unshift(c);
 while(a.length>40)a.pop();if(!LS.set("uni_sync_conf",a)){a.length=Math.min(a.length,10);LS.set("uni_sync_conf",a)}return c}
async function pullAll(){var seq=LS.get(skey(),0),since=Math.max(0,seq-50),all=[],maxSeq=seq;
 for(var guard=0;guard<400;guard++){var rows=await rest("GET","/rest/v1/uni_records?select=kind,key,data,deleted,rev,seq&org_id=eq."+S.org.id+"&seq=gt."+since+"&order=seq.asc&limit=500");
  rows.forEach(function(r){all.push(r);if(+r.seq>maxSeq)maxSeq=+r.seq});if(rows.length<500)break;since=+rows[rows.length-1].seq}
 var last={};all.forEach(function(r){last[r.kind+"|"+r.key]=r});return {recs:Object.keys(last).map(function(k){return last[k]}),maxSeq:maxSeq}}
async function loadVal(e){if(e.val!==undefined)return e.val;var j=await window.store.load(e.lazy);e.val={srcId:j.srcId!=null?String(j.srcId):String(e.lazy),meta:j.meta||{},data:j.data};return e.val}

async function syncOnce(opt){opt=opt||{};
 var u=U();if(!u||!u.ready||!S.sess)return;if(S.busy){S.again=true;return}
 S.busy=true;setStatus("syncing");var nConf=0,nIn=0,nOut=0;
 try{
  if(!S.org){S.org=await loadOrg();if(!S.org)throw Object.assign(new Error("هذا الحساب غير مضاف كعضو في الشركة على السحابة."),{noorg:true});LS.set("uni_sync_org",S.org)}
  var base=LS.get(bkey(),{});var first=!Object.keys(base).length;
  var ctx=await collect(base);
  if(first&&Object.keys(ctx.L).length&&u.snapshot&&!LS.get("uni_sync_snap_"+S.org.id,false)){try{var f=await u.snapshot();if(f)LS.set("uni_sync_snap_"+S.org.id,f)}catch(e){}}
  /* 1) سحب تغييرات السحابة */
  var P=await pullAll(),solarBusy=u.solarActive(),pend=LS.get(pkey(),[]),apply=[],newBase={};
  var inc0=P.recs.concat(solarBusy?[]:pend),incM={};inc0.forEach(function(r){var k=r.kind+"|"+r.key;if(!incM[k]||r.rev>incM[k].rev)incM[k]=r});var incoming=Object.keys(incM).map(function(k){return incM[k]});if(!solarBusy&&pend.length)LS.set(pkey(),[]);
  var stillPend=solarBusy?pend.slice():[];
  incoming.forEach(function(r){var k=r.kind+"|"+r.key,b=base[k],l=ctx.L[k];
   if(b&&r.rev<=b.rev&&!r.__pend)return;
   if(SOLK[r.kind]&&solarBusy){r.__pend=1;stillPend=stillPend.filter(function(x){return x.kind+"|"+x.key!==k});stillPend.push(r);return}
   var rh=r.deleted?null:hash(r.data);
   var localChanged=l?(!b||l.h!==b.h):(!!b&&b.h!==null&&!!KINDS_DEL[r.kind]);
   if(l&&rh!==null&&l.h===rh){newBase[k]={rev:r.rev,h:rh,sa:l.sa};return}
   if(!l&&r.deleted){newBase[k]={rev:r.rev,h:null};return}
   if(localChanged&&l&&!(r.deleted&&!KINDS_DEL[r.kind])){nConf++;keepConflict(r.kind,r.key,l.val!==undefined?l.val:null,r.deleted?"حُذف على جهاز آخر":"عُدّل على جهاز آخر");if(l.val===undefined&&l.lazy){r.__lazy=l}}
   if(r.deleted&&!KINDS_DEL[r.kind]){newBase[k]={rev:r.rev,h:l?l.h:null};return}
   apply.push(r);newBase[k]={rev:r.rev,h:rh}});
  /* نسخ نسخة الجهاز الكاملة للتعارضات المؤجلة التحميل */
  for(var i=0;i<apply.length;i++){var a=apply[i];if(a.__lazy){try{var v=await loadVal(a.__lazy);var cs=conflicts();if(cs[0]&&cs[0].key===a.key&&cs[0].val==null){cs[0].val=v;cs[0].label=labelOf(cs[0]);LS.set("uni_sync_conf",cs)}else keepConflict(a.kind,a.key,v,"عُدّل على جهاز آخر")}catch(e){}}}
  if(apply.length){await applyLocal(apply,ctx);nIn=apply.length}
  Object.keys(newBase).forEach(function(k){base[k]=newBase[k]});
  LS.set(pkey(),stillPend);LS.set(bkey(),base);LS.set(skey(),P.maxSeq);
  /* 2) رفع تغييرات الجهاز */
  ctx=await collect(base);var out=[],dels=0,invDels=0,invBase=0;
  Object.keys(base).forEach(function(k){if(k.indexOf("inv|")===0&&base[k].h)invBase++});
  Object.keys(ctx.L).forEach(function(k){var e=ctx.L[k],b=base[k];if(e.sa&&b&&b.h===e.h&&b.sa!==e.sa){b.sa=e.sa}
   if(SOLK[e.kind]&&stillPend.some(function(x){return x.kind+"|"+x.key===k}))return;
   if(!b||b.h!==e.h)out.push({k:k,e:e,rev:b?b.rev:0})});
  Object.keys(base).forEach(function(k){var b=base[k];if(ctx.L[k]||!b.h)return;var kind=k.split("|")[0];if(!KINDS_DEL[kind])return;
   if(SOLK[kind]&&(solarBusy||!ctx.solarOk))return;
   out.push({k:k,del:true,kind:kind,key:k.slice(kind.length+1),rev:b.rev});dels++;if(kind==="inv")invDels++});
  if(invDels>5&&invDels>invBase*0.3&&!opt.allowMassDelete){
   var ok=window.uiConfirm?await window.uiConfirm("حذف "+invDels+" مستند من السحابة؟\nهذه المستندات غير موجودة على هذا الجهاز. إذا لم تحذفها أنت عمداً فاضغط «إلغاء» — ستبقى في السحابة وتُعاد لهذا الجهاز.",{ok:"نعم، احذفها من السحابة",cancel:"إلغاء — أعدها للجهاز",danger:true}):false;
   if(!ok){out=out.filter(function(x){return !(x.del&&x.kind==="inv")});Object.keys(base).forEach(function(k){if(k.indexOf("inv|")===0&&!ctx.L[k]&&base[k].h){base[k].rev=0;base[k].h="~restore"}});LS.set(skey(),0)}}
  var items=[];for(var j=0;j<out.length;j++){var o=out[j];
   if(o.del)items.push({kind:o.kind,key:o.key,deleted:true,rev:o.rev,__k:o.k});
   else{var val=await loadVal(o.e);items.push({kind:o.e.kind,key:o.e.key,data:val,rev:o.rev,__k:o.k,__h:o.e.h,__sa:o.e.sa})}}
  var conflictApply=[];
  for(var c=0;c<items.length;c+=50){var chunk=items.slice(c,c+50);
   var res=await rest("POST","/rest/v1/rpc/uni_push_many",{p_org:S.org.id,p_items:chunk.map(function(x){return {kind:x.kind,key:x.key,data:x.data===undefined?null:x.data,deleted:!!x.deleted,rev:x.rev}})});
   (res||[]).forEach(function(r,ix){var x=chunk[ix];if(!x)return;
    if(r.ok){base[x.__k]={rev:r.rev,h:x.deleted?null:x.__h,sa:x.__sa};nOut++}
    else if(r.conflict){nConf++;if(!x.deleted)keepConflict(x.kind,x.key,x.data,r.deleted?"حُذف على جهاز آخر":"عُدّل على جهاز آخر في نفس الوقت");
     conflictApply.push({kind:x.kind,key:x.key,data:r.data,deleted:r.deleted,rev:r.rev});base[x.__k]={rev:r.rev,h:r.deleted?null:hash(r.data)}}});
   LS.set(bkey(),base)}
  if(conflictApply.length){var ctx2=await collect(base);await applyLocal(conflictApply.filter(function(r){return !(r.deleted&&!KINDS_DEL[r.kind])}),ctx2)}
  LS.set(bkey(),base);S.last=Date.now();LS.set("uni_sync_last",S.last);S.err="";
  setStatus("ok");
  if(nConf)toast("تعارض في "+nConf+" "+(nConf===1?"عنصر":"عناصر")+": اعتمدنا نسخة السحابة، ونسختك محفوظة في الإعدادات ← الحساب والمزامنة.","warn",8000);
  else if(opt.manual&&!first)toast("تمت المزامنة ✓"+(nIn||nOut?" — استلام "+nIn+"، إرسال "+nOut:""),"ok");
  if(first&&opt.manual!==false&&(nIn||nOut))toast("اكتملت أول مزامنة: استلام "+nIn+"، إرسال "+nOut,"ok",6000);
 }catch(e){
  if(e.signedout){setStatus("signedout",e.expired?"انتهت جلسة الدخول — سجّل الدخول مرة ثانية.":"")}
  else if(netErr(e)||(navigator.onLine===false)){setStatus("offline")}
  else{S.err=e.message||String(e);setStatus("error",S.err);if(opt.manual)toast("تعذّرت المزامنة: "+S.err,"bad")}
  if(!netErr(e))try{console.warn("sync",e)}catch(x){}
 }finally{S.busy=false;if(S.again){S.again=false;syncSoon(1500)}if(window.uiSync&&S.panel)render(S.panel)}}
function syncSoon(ms){clearTimeout(S.soon);S.soon=setTimeout(function(){syncOnce({})},ms==null?2500:ms)}

/* ---------- الدخول والخروج ---------- */
async function login(email,pw){
 var j=await authCall("token?grant_type=password",{email:String(email||"").trim(),password:pw});saveSess(j);
 var org=await loadOrg();if(!org){S.sess=null;LS.del("uni_sb_session");throw new Error("تم الدخول، لكن هذا الحساب غير مضاف كعضو في الشركة. أضفه من Supabase (الدالة uni_add_member).")}
 if(S.org&&S.org.id!==org.id){LS.del(skey());}
 S.org=org;LS.set("uni_sync_org",org);setStatus("syncing");await syncOnce({manual:true});start()}
async function logout(){try{if(S.sess)await fetch(CFG.url+"/auth/v1/logout",{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+S.sess.access_token}})}catch(e){}
 S.sess=null;LS.del("uni_sb_session");setStatus("signedout");stop()}
function start(){stop();S.timer=setInterval(function(){if(document.visibilityState!=="hidden")syncOnce({})},CFG.interval)}
function stop(){clearInterval(S.timer);S.timer=0}

/* ---------- الواجهة ---------- */
var ST={signedout:["cloud-off","المزامنة غير مفعّلة"],ok:["cloud-check","متزامن"],syncing:["refresh-cw","جاري المزامنة…"],offline:["cloud-off","بدون إنترنت — التغييرات محفوظة على الجهاز وتُرفع لاحقاً"],error:["cloud-alert","تعذّرت المزامنة"]};
function tm(t){if(!t)return "—";var d=new Date(t);return d.toLocaleDateString("ar-PS-u-nu-latn",{day:"numeric",month:"short"})+" "+d.toLocaleTimeString("ar-PS-u-nu-latn",{hour:"numeric",minute:"2-digit"})}
function paint(){var b=$("u-cloud");if(!b)return;var s=ST[S.status]||ST.error,nc=conflicts().length;
 b.innerHTML=ic(s[0],S.status==="syncing"?"u-spin-ic":"")+'<i class="cdot '+(nc?"warn":S.status)+'"'+(nc||S.status==="error"||S.status==="offline"?"":" hidden")+'></i>';
 b.title=s[1]+(S.status==="ok"?" — آخر مزامنة "+tm(S.last):"")+(nc?" — "+nc+" تعارض بحاجة لمراجعة":"")+(S.msg&&S.status!=="ok"?"\n"+S.msg:"");b.setAttribute("aria-label",b.title);
 b.dataset.st=S.status}
function render(el){S.panel=el;if(!el)return;var h="",nc=conflicts();
 if(!S.sess){
  h='<div class="card"><h3>'+ic("cloud","sm")+' الحساب والمزامنة السحابية</h3><p>سجّل الدخول بحساب الشركة على Supabase لمزامنة الفواتير والمشاريع والسجل المالي والمنصات والأصناف والختم بين أجهزتكم. البرنامج يبقى يعمل بدون إنترنت، والتغييرات تُرفع تلقائياً عند الاتصال.</p>'
   +(S.msg?'<div class="pwarn">'+ic("triangle-alert","sm")+' '+esc(S.msg)+'</div>':'')
   +'<form id="sbLogin" class="u-login" autocomplete="on"><label>الإيميل<input id="sbEmail" type="email" autocomplete="username" required dir="ltr" value="'+esc(LS.get("uni_sb_email",""))+'"></label><label>كلمة السر<input id="sbPw" type="password" autocomplete="current-password" required dir="ltr"></label><div class="setrow"><button class="pri" type="submit" id="sbGo">'+ic("log-in","sm")+'تسجيل الدخول وبدء المزامنة</button></div><div id="sbErr" class="u-err" role="alert">'+esc(S.loginErr||"")+'</div></form>'
   +'<p class="u-muted" style="margin-top:12px">'+ic("info","sm")+' الحسابات تُنشأ من لوحة Supabase فقط (التسجيل العام مغلق). أول مزامنة ترفع بيانات هذا الجهاز وتستلم بيانات الأجهزة الأخرى، مع نسخة احتياطية تلقائية قبلها على الكمبيوتر.</p></div>'}
 else{var s=ST[S.status]||ST.error;
  h='<div class="card"><h3>'+ic("cloud-check","sm")+' الحساب والمزامنة السحابية</h3><div class="u-kv"><span>الحساب</span><b dir="ltr" style="text-align:right">'+esc(S.sess.user.email||"")+'</b><span>الشركة</span><b>'+esc(S.org?S.org.name:"—")+'</b><span>الحالة</span><b class="u-sst '+S.status+'">'+ic(s[0],"sm"+(S.status==="syncing"?" u-spin-ic":""))+' '+esc(s[1])+'</b><span>آخر مزامنة</span><b>'+tm(S.last)+'</b></div>'
   +(S.status==="error"&&S.err?'<div class="pwarn" style="margin-top:10px">'+ic("triangle-alert","sm")+' '+esc(S.err)+'</div>':'')
   +'<div class="setrow" style="margin-top:14px"><button class="pri" type="button" id="sbNow"'+(S.busy?" disabled":"")+'>'+ic("refresh-cw","sm")+'مزامنة الآن</button><button type="button" id="sbOut">'+ic("log-out","sm")+'تسجيل الخروج</button></div>'
   +'<p class="u-muted" style="margin-top:10px">المزامنة تلقائية كل دقيقة تقريباً وعند رجوع الإنترنت. تسجيل الخروج لا يحذف أي بيانات من الجهاز.</p></div>'}
 h+='<div class="card"><h3>'+ic("history","sm")+' التعارضات '+(nc.length?'<span class="u-badge warn">'+nc.length+'</span>':'')+'</h3><p>إذا عدّل جهازان نفس العنصر قبل المزامنة، تُعتمد نسخة السحابة وتُحفظ نسخة هذا الجهاز هنا. «استعادة نسختي» تجعلها النسخة المعتمدة للجميع.</p>'
  +(nc.length?'<div class="u-list">'+nc.map(function(c){return '<div class="li" style="cursor:default"><span class="av">'+ic(c.kind==="inv"?"receipt":c.kind==="prj"?"folder-kanban":c.kind==="sol"?"solar-panel":"history","sm")+'</span><span class="t"><b>'+esc(c.label||c.kind)+'</b><span>'+esc(c.why||"")+' · '+tm(c.at)+'</span></span><button type="button" class="sm" data-cres="'+esc(c.id)+'">'+ic("undo-2","sm")+'استعادة نسختي</button><button type="button" class="sm ghost" data-cdel="'+esc(c.id)+'" title="إزالة من القائمة">'+ic("x","sm")+'</button></div>'}).join("")+'</div>':'<div class="u-empty sm"><b>لا توجد تعارضات</b></div>')+'</div>';
 el.innerHTML=h;
 var f=$("sbLogin");if(f)f.onsubmit=async function(ev){ev.preventDefault();var b=$("sbGo"),er=$("sbErr");b.disabled=true;er.textContent="";S.loginErr="";LS.set("uni_sb_email",$("sbEmail").value.trim());S.msg="";
  try{await login($("sbEmail").value,$("sbPw").value)}catch(e){S.loginErr=/Invalid login credentials|invalid_grant/i.test(e.message)?"الإيميل أو كلمة السر غير صحيحة.":(netErr(e)?"لا يوجد اتصال بالإنترنت أو تعذّر الوصول للسحابة.":e.message)}
  finally{b.disabled=false;render(el)}};
 var n=$("sbNow");if(n)n.onclick=function(){syncOnce({manual:true})};
 var o=$("sbOut");if(o)o.onclick=async function(){if(window.uiConfirm&&!(await window.uiConfirm("تسجيل الخروج من المزامنة؟\nتبقى كل البيانات على هذا الجهاز، وتتوقف المزامنة حتى تسجّل الدخول مرة ثانية.",{ok:"تسجيل الخروج",danger:false})))return;await logout();render(el)};
 el.querySelectorAll("[data-cres]").forEach(function(bt){bt.onclick=async function(){var a=conflicts(),c=a.filter(function(x){return x.id===bt.dataset.cres})[0];if(!c)return;
  if(window.uiConfirm&&!(await window.uiConfirm("استعادة نسختك من «"+(c.label||c.kind)+"»؟\nستصبح هي النسخة المعتمدة على كل الأجهزة.",{ok:"استعادة نسختي"})))return;
  try{var base=LS.get(bkey(),{}),ctx=await collect(base);await applyLocal([{kind:c.kind,key:c.key,data:c.val,deleted:false}],ctx);
   LS.set("uni_sync_conf",a.filter(function(x){return x.id!==c.id}));toast("تمت استعادة نسختك وستُرفع للسحابة","ok");syncSoon(500)}catch(e){toast("تعذّرت الاستعادة: "+e.message,"bad")}render(el)}});
 el.querySelectorAll("[data-cdel]").forEach(function(bt){bt.onclick=function(){LS.set("uni_sync_conf",conflicts().filter(function(x){return x.id!==bt.dataset.cdel}));render(el);paint()}});
 paint()}

window.uiSync={render:render,syncNow:function(){return syncOnce({manual:true})},state:function(){return {status:S.status,last:S.last,user:S.sess&&S.sess.user,org:S.org,conflicts:conflicts().length,busy:S.busy}},_sync:syncOnce,_cfg:CFG};

/* ---------- الإقلاع ---------- */
function boot(){
 var b=$("u-cloud");if(b){b.hidden=false;b.onclick=function(){if(window.uiGo)window.uiGo("cloud")}}
 setStatus(S.sess?(navigator.onLine===false?"offline":"ok"):"signedout");
 window.addEventListener("online",function(){if(S.sess)syncSoon(800)});
 window.addEventListener("offline",function(){if(S.sess)setStatus("offline")});
 document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible"&&S.sess)syncSoon(1200)});
 var go=function(){if(S.sess){syncSoon(1200);start()}};
 if(U()&&U().ready)go();else window.addEventListener("uni-ready",go,{once:true});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
