/* UniPower 2.0 — المزامنة السحابية (المرحلة 2)
   ─────────────────────────────────────────────
   الجهاز يعمل دائماً على نسخته المحلية (بدون إنترنت أيضاً)، والخادم هو المرجع المشترك:
   - كل نوع بيانات له جدول على الخادم: مشروع، حسابات مشروع، دفعة، مصروف، دفعة شريك، مستند، تصميم، إعدادات.
   - «الأساس» (base) يحفظ آخر نسخة متفق عليها مع الخادم لكل عنصر (rev + بصمة). أي اختلاف بين الجهاز والأساس = تعديل محلي يُرفع.
   - الرفع بعمليات لها معرّف ثابت (op_id) حتى لا تتكرر الدفعة لو انقطع الاتصال في منتصفها.
   - تعارض = الخادم تغيّر منذ آخر مزامنة: لا شيء يُمسح بصمت؛ نسخة الجهاز تُحفظ في «التعارضات» وتُعرض للاختيار.
   - الخادم لا يرسل لكل موظف إلا ما يحق له (المهندس لا يستلم دفعات ولا تكاليف أصلاً).
   - أرقام المستندات من الخادم؛ المستند الجديد بدون اتصال يأخذ رقماً مؤقتاً ثم رقمه الرسمي عند الرفع. */
(function(){
"use strict";
var C=window.UniCloud,A=window.AuthService,O=window.OrganizationService,P=window.PermissionService;
if(!C||!A||!O)return;
var LS=C.LS;
function U(){return window.UNI}
function ic(n,c){return window.uIcon?window.uIcon(n,c):""}
function esc(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function toast(t,k,ms){if(window.uiToast)window.uiToast(t,k,ms)}
function canon(v){if(v===null||v===undefined||typeof v!=="object")return JSON.stringify(v===undefined?null:v);if(Array.isArray(v))return "["+v.map(canon).join(",")+"]";
 return "{"+Object.keys(v).filter(function(k){return v[k]!==undefined}).sort().map(function(k){return JSON.stringify(k)+":"+canon(v[k])}).join(",")+"}"}
function hash(v){var s=canon(v),a=0x811c9dc5,b=0x1b873593;for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,0x5bd1e995);b^=b>>>13}return (a>>>0).toString(36)+"."+(b>>>0).toString(36)+"."+s.length.toString(36)}
function clone(v){return v==null?v:JSON.parse(JSON.stringify(v))}
function uuid(){if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();var b=new Uint8Array(16);crypto.getRandomValues(b);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;var h=[].map.call(b,function(x){return (x+256).toString(16).slice(1)}).join("");return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20)}
function rid(){return "s"+Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function nk(k){return String(k).replace(/[\\\/:*?"<>|\u0000-\u001f]/g,"_").trim().slice(0,80)||"invoice"}
function can(p){return P&&P.realCan?P.realCan(p):false}

var ORDER={org:0,prj:1,pfin:2,pay:3,exp:4,led:5,doc:6,dpriv:7,sol:8,clm:9,eqp:10};
var DELETABLE={prj:1,pay:1,exp:1,led:1,doc:1,sol:1,clm:1,eqp:1};
var LABEL={clm:"مطالبة مالية",eqp:"جهاز",prj:"مشروع",pfin:"حسابات مشروع",pay:"دفعة",exp:"مصروف",led:"دفعة شريك",doc:"مستند",sol:"تصميم منصة",org:"إعداد"};
var ORGLABEL={claims_settings:"إعدادات المطالبات",catalog:"قائمة الأصناف",stamp:"الختم",solar_settings:"إعدادات المنصات",solar_templates:"قوالب المنصات",project_defs:"نسب الشركاء الافتراضية"};
var PRJ_FIN=["pay","exp","split","settled","settleSnap","excl"],PRJ_BASE=["id","name","phone","place","cur","notes","created"];

/* ---------- الحالة ---------- */
var S={busy:false,again:false,status:"off",msg:"",last:0,timer:0,soon:0,pending:0,started:false,offlineSince:0};
function uid(){var u=A.user();return u?u.id:"-"}
function org(){return O.orgId?O.orgId():null}
function K(n){return "uni_s2_"+n+"_"+(org()||"x")+"_"+uid()}
function base(){return LS.get(K("base"),{})}
function setBase(b){LS.set(K("base"),b)}
function conflicts(){return LS.get(K("conf"),[])}
function setConflicts(a){LS.set(K("conf"),a.slice(0,200))}
function rejected(){return LS.get(K("rej"),{})}
function setRejected(r){LS.set(K("rej"),r)}
function active(){return !!(org()&&A.session()&&window.uiGate&&window.uiGate.isUnlocked()&&LS.get(K("ready"),false))}
var listeners=[];function emit(){listeners.forEach(function(f){try{f(state())}catch(e){}});paint()}
function state(){return {status:S.status,msg:S.msg,last:S.last||LS.get(K("last"),0),pending:S.pending,conflicts:conflicts().length,rejected:Object.keys(rejected()).length,busy:S.busy,ready:!!LS.get(K("ready"),false)}}

/* ---------- تكاليف البنود: تُفصل عن نص المستند ---------- */
function splitCosts(data){var costs=[];
 function walkArr(v,path){if(Array.isArray(v))return v.map(function(x,i){var p=path+"."+i;if(x&&typeof x==="object"&&!Array.isArray(x)){var o={};Object.keys(x).forEach(function(k){if(k==="c"){if(x.c!==undefined&&x.c!==null&&x.c!=="")costs.push({p:p,c:x.c})}else o[k]=walkArr(x[k],p+"."+k)});return o}return walkArr(x,p)});
  if(v&&typeof v==="object"){var o={};Object.keys(v).forEach(function(k){o[k]=walkArr(v[k],path?path+"."+k:k)});return o}return v}
 var body=walkArr(clone(data)||{},"");return {body:body,costs:costs}}
function mergeCosts(body,costs){var d=clone(body)||{};(costs||[]).forEach(function(x){var parts=String(x.p||"").split(".").filter(function(s){return s!==""}),o=d;
  for(var i=0;i<parts.length;i++){if(o==null)return;o=o[parts[i]]}if(o&&typeof o==="object")o.c=x.c});return d}

/* ---------- قراءة بيانات الجهاز كعناصر ---------- */
async function collect(b){
 var u=U(),L={},PR=u.prGet(),fixed=false;
 function add(t,key,val,extra){var k=t+"|"+key,o={t:t,key:String(key),val:val,h:hash(val)};if(extra)Object.assign(o,extra);L[k]=o}
 (PR.projects||[]).forEach(function(p){if(!p||!p.id)return;
  var ex={};Object.keys(p).forEach(function(k){if(PRJ_BASE.indexOf(k)<0&&PRJ_FIN.indexOf(k)<0)ex[k]=p[k]});
  add("prj",p.id,{name:p.name||"",phone:p.phone||"",place:p.place||"",cur:p.cur||"",notes:p.notes||"",created:p.created||null,extra:ex});
  if(can("finance.view"))add("pfin",p.id,{split:p.split||[],settled:p.settled||"",settleSnap:p.settleSnap||null,excl:p.excl||{},extra:{}});
  if(can("finance.view"))(p.pay||[]).forEach(function(x){if(!x.id){x.id=rid();fixed=true}var v=Object.assign({},x,{project:p.id});delete v.id;add("pay",x.id,v)});
  if(can("finance.view_costs"))(p.exp||[]).forEach(function(x){if(!x.id){x.id=rid();fixed=true}var v=Object.assign({},x,{project:p.id});delete v.id;add("exp",x.id,v)});
 });
 if(can("finance.view_profit"))(PR.led||[]).forEach(function(l){if(!l)return;if(!l.id){l.id=rid();fixed=true}var v=Object.assign({},l);delete v.id;add("led",l.id,v)});
 if(can("finance.manage_shares")&&PR.defs)add("org","project_defs",PR.defs);
 if(fixed)await u.prCommit();
 // المستندات (القراءة الكاملة فقط لما تغيّر منذ آخر مزامنة)
 if(can("invoices.view")){var list=[];try{list=await window.store.list()}catch(e){}
  for(var i=0;i<list.length;i++){var r=list[i],k="doc|"+r.id,bb=b[k];
   if(bb&&bb.sa===r.savedAt&&bb.h){L[k]={t:"doc",key:r.id,h:bb.h,sa:r.savedAt,lazy:true,id:bb.id};continue}
   var j;try{j=await window.store.load(r.id)}catch(e){continue}if(!j||!j.data)continue;
   L[k]=docEntity(r.id,j,PR,r.savedAt)}}
 // الكتالوج والختم
 if(can("invoices.edit")||can("settings.manage")){var cat=u.catGet();if(Array.isArray(cat)&&cat.length)add("org","catalog",cat)}
 if(can("settings.manage")){var st=u.stampGet();if(st)add("org","stamp",{img:st})}
 // المنصات
 var solar=null,t=null;if(can("solar.view")){try{t=await u.solarRead()}catch(e){}try{solar=t?JSON.parse(t):null}catch(e){solar=null}}
 if(solar&&solar.projects&&typeof solar.projects==="object"){Object.keys(solar.projects).forEach(function(id){var d=solar.projects[id],pm=PR.smap[id];
   add("sol",id,{project:pm&&pm!=="-"?pm:null,name:(d&&(d.name||d.client))||"",body:d,pmark:pm==="-"?"-":null})});
  if(solar.settings&&can("solar.manage_settings"))add("org","solar_settings",solar.settings);if(Array.isArray(solar.tpl)&&solar.tpl.length&&(can("solar.edit")||can("solar.manage_settings")))add("org","solar_templates",solar.tpl)}
 // المطالبات المالية والأجهزة والكفالات
 var CS=window.ClaimsStore;if(CS&&CS.ready()){
  if(can("claims.view"))CS.all().forEach(function(c){if(!c||!c.id)return;add("clm",c.id,clmVal(c))});
  if(can("equipment.view"))CS.eqAll().forEach(function(e){if(!e||!e.id)return;add("eqp",e.id,eqpVal(e))});
  var cst=CS.settings();if((can("claims.manage_numbering")||can("settings.manage"))&&cst&&Object.keys(cst).length)add("org","claims_settings",cst)}
 return {L:L,solar:solar,solarOk:!can("solar.view")||t===""||(t!=null&&solar!=null)}}
function docEntity(key,j,PR,sa){var data=j.data||{},meta=j.meta||{},pm=PR.map[key];
 var no=String(meta.no||data.no||data.mno||key);var sp=splitCosts(data),pays=null;
 if(sp.body&&Array.isArray(sp.body.pays)&&(meta.kind==="ms"||data.kind==="ms")){pays=sp.body.pays;delete sp.body.pays}
 var v={project:pm&&pm!=="-"?pm:null,pmark:pm==="-"?"-":null,no:no,meta:meta,body:sp.body};
 if(can("finance.view_costs"))v.costs=sp.costs;if(pays&&can("finance.view"))v.pays=pays;
 return {t:"doc",key:key,val:v,h:hash(v),sa:sa}}

/* ---------- الاتصال ---------- */
async function rpc(fn,args){return A.rpc(fn,args)}

/* ---------- الرفع ---------- */
function prefixOf(no,meta){var t=/^TMP-([A-Za-z]{2,4})-/.exec(no||"");if(t)return t[1].toUpperCase();var m=/^([A-Za-z]{2,4})-/.exec(no||"");if(m)return m[1].toUpperCase();return meta&&meta.kind==="ms"?"MS":(meta&&meta.doc==="qt"?"QT":"UP")}
async function buildOps(ctx,b){
 var out=LS.get(K("out"),{}),rej=rejected(),ops=[],keep={};
 function opFor(k,e,del){var bb=b[k]||null,brev=bb?bb.rev:0,h=del?"~del":e.h,o=out[k];
  if(rej[k]&&rej[k].h===h)return;                                  // رفضه الخادم سابقاً ولم يتغيّر
  if(!o||o.h!==h||o.base!==brev)o={op_id:uuid(),h:h,base:brev};out[k]=o;keep[k]=1;
  var t=k.split("|")[0],key=k.slice(t.length+1);
  var data=del?null:e.val;
  if(t==="doc"&&data){data=Object.assign({},data);if(data.pmark){data.meta=Object.assign({},data.meta,{_pm:"-"})}delete data.pmark;if(!bb)data.prefix=prefixOf(data.no,data.meta)}
  if(t==="sol"&&data){data=Object.assign({},data);if(data.pmark)data.body=Object.assign({},data.body);delete data.pmark}
  ops.push({k:k,t:t,op:{op_id:o.op_id,t:t,key:t==="doc"?(bb&&bb.id?bb.id:null):key,base_rev:brev,del:!!del,data:data}})}
 for(var k in ctx.L){var e=ctx.L[k],bb=b[k];if(bb&&bb.h===e.h)continue;
  if(e.lazy){var j;try{j=await window.store.load(e.key)}catch(x){continue}e=ctx.L[k]=docEntity(e.key,j,U().prGet(),e.sa);if(bb&&bb.h===e.h){bb.sa=e.sa;continue}}
  opFor(k,e,false)}
 for(var k2 in b){if(ctx.L[k2]||!b[k2].h)continue;var t2=k2.split("|")[0];if(!DELETABLE[t2])continue;
  if(t2==="sol"&&!ctx.solarOk)continue;
  opFor(k2,null,true)}
 Object.keys(out).forEach(function(k){if(!keep[k])delete out[k]});LS.set(K("out"),out);
 ops.sort(function(a,c){return (ORDER[a.t]-ORDER[c.t])||(a.op.del-c.op.del)});
 return ops}
async function pushAll(ctx,b,report){
 var ops=await buildOps(ctx,b);S.pending=ops.length;if(!ops.length)return {n:0};
 /* حماية: حذف جماعي (أكثر من 3 عناصر بمرة) لا يُرفع قبل موافقة صريحة — يمنع تكرار حادثة مسح السحابة من جهاز بياناته ناقصة */
 var dels=ops.filter(function(x){return x.op.del});
 if(dels.length>DEL_LIMIT){var sig=dels.map(function(x){return x.k}).sort().join("|");
  if(S.delOk!==sig){ops=ops.filter(function(x){return !x.op.del});S.delHeld=dels.length;report.delHeld=dels.length;
   if(!S.delAsking){S.delAsking=true;setTimeout(function(){askMassDelete(dels.length,sig)},50)}
   if(!ops.length)return {n:0}}}
 else S.delHeld=0;
 var rej=rejected(),out=LS.get(K("out"),{}),applyBack=[],n=0,renum=[],force=[];
 for(var i=0;i<ops.length;i+=100){var chunk=ops.slice(i,i+100);
  var res=await rpc("sync_push",{p_org:org(),p_ops:chunk.map(function(x){return x.op})});
  chunk.forEach(function(x,j){var r=res[j]||{status:"error"},k=x.k,e=ctx.L[k];
   if(r.status==="ok"){n++;delete out[k];delete rej[k];
    if(x.op.del){delete b[k];return}
    var bb={rev:r.rev,h:e.h};if(e.sa)bb.sa=e.sa;if(x.t==="doc"){bb.id=r.id||(b[k]&&b[k].id);if(r.no&&r.no!==x.op.data.no)renum.push({key:e.key,no:r.no,old:x.op.data.no,renumbered:r.renumbered})}
    b[k]=bb}
   else if(r.status==="conflict"&&x.t==="org"&&LS.get(K("upload"),false)&&!x.op.del){delete out[k];force.push({k:k,t:x.t,op:Object.assign({},x.op,{op_id:uuid(),base_rev:r.server.rev})})}
   else if(r.status==="conflict"){delete out[k];report.conf++;
    keepConflict(x.t,x.op.key||e&&e.key,x.op.del?null:(e?e.val:null),x.op.del?"حذفته على هذا الجهاز وعُدّل على جهاز آخر":"عُدّل على جهاز آخر في نفس الوقت",k);
    applyBack.push({t:x.t,key:x.t==="doc"?(b[k]&&b[k].id||x.op.key):x.op.key,rev:r.server.rev,del:r.server.del,no:r.server.no,data:r.server.data,__local:k})}
   else if(r.status==="denied"){delete out[k];rej[k]={h:x.op.del?"~del":e.h,msg:r.msg||"رفض الخادم",t:x.t,label:labelOf(x.t,x.op.key||(e&&e.key),e?e.val:null),at:Date.now()};report.denied++}
   else{report.errors.push(r.msg||"خطأ")}});
  LS.set(K("out"),out);setRejected(rej);setBase(b)}
 // الرفع الأول من الجهاز الأساسي: إعداداته هي المرجع (تستبدل ما رفعه جهاز آخر قبله)
 if(force.length){var fr=await rpc("sync_push",{p_org:org(),p_ops:force.map(function(x){return x.op})});force.forEach(function(x,j){if(fr[j]&&fr[j].status==="ok"){b[x.k]={rev:fr[j].rev,h:ctx.L[x.k].h};n++}})}
 // إعادة الترقيم من الخادم
 for(var r2=0;r2<renum.length;r2++)await rekeyDoc(renum[r2],b,report);
 if(applyBack.length)await applyRows(applyBack,b,ctx,{fromConflict:true});
 setBase(b);return {n:n}}
async function rekeyDoc(x,b,report){
 var oldK=x.key,j;try{j=await window.store.load(oldK)}catch(e){return}if(!j)return;
 var data=j.data||{},meta=Object.assign({},j.meta||{},{no:x.no});if("mno" in data)data.mno=x.no;else data.no=x.no;
 var nkey=await window.store.save(x.no,{meta:meta,data:data},{key:await freeKey(x.no,oldK)});if(nkey!==oldK){try{await window.store.remove(oldK)}catch(e){}}
 var bb=b["doc|"+oldK];delete b["doc|"+oldK];
 var PR=U().prGet();if(U().onRenumber)U().onRenumber(oldK,nkey,x.no);else if(PR.map[oldK]!==undefined){PR.map[nkey]=PR.map[oldK];delete PR.map[oldK]}
 await U().prCommit();
 var nj=await window.store.load(nkey),e=docEntity(nkey,nj,U().prGet(),nj.savedAt);
 if(bb){bb.h=e.h;bb.sa=nj.savedAt;b["doc|"+nkey]=bb}
 report.renum.push({from:x.old,to:x.no})}

async function freeKey(no,except){var want=nk(no),keys={};try{(await window.store.list()).forEach(function(r){keys[r.id]=1})}catch(e){}
 if(!keys[want]||want===except)return want;for(var i=2;i<500;i++){var c=want+"-"+i;if(!keys[c]||c===except)return c}return want+"-"+Date.now()}
/* ---------- السحب وتطبيقه على الجهاز ---------- */
async function pullAll(since,fn){var rows=[],next=since,vis=null,guard=0;
 while(guard++<200){var r=await rpc(fn||"sync_pull",{p_org:org(),p_since:next,p_limit:500});rows=rows.concat(r.rows||[]);next=r.next;vis=r.vis;if(!r.more)break}
 return {rows:rows,next:next,vis:vis}}
function claimsOn(){return can("claims.view")||can("equipment.view")}
function findProj(PR,id){for(var i=0;i<PR.projects.length;i++)if(PR.projects[i].id===id)return PR.projects[i];return null}
function blankProj(id){return {id:id,name:"",phone:"",place:"",cur:"₪",notes:"",created:Date.now(),pay:[],exp:[],excl:{},settled:"",split:[]}}
function clmVal(c){var v={project:c.project||null,status:c.status||"draft",reason:c.reason||null,revision:c.revision||1,revOf:c.revOf||null,body:c.body||{}};
 if(can("claims.view_financial")){v.fin=c.fin||{};v.col=c.col||{}}return v}
function eqpVal(e){return {project:e.project||null,serial:e.serial||"",active:e.active!==false,body:Object.assign({},e.body||{},{history:e.history||[]})}}
// تعديل محلي حصل أثناء دورة المزامنة (بعد الجمع): لا نكتب فوقه صدى ما رفعناه نحن
function newerLocal(t,key,r,b,ctx){var k=t+"|"+key,CS=window.ClaimsStore;if(!CS||!b[k]||r.rev!==b[k].rev||r.del)return false;
 var cur=t==="clm"?CS.get(key):CS.eq(key);if(!cur)return false;var h=hash(t==="clm"?clmVal(cur):eqpVal(cur));return h!==b[k].h}
var ECHO_SKIP={prj:1,pfin:1,pay:1,exp:1,led:1};
var DEL_LIMIT=3;
async function askMassDelete(n,sig){try{
  var msg="هذا الجهاز بدو يحذف "+n+" عنصر من السحابة (مشاريع أو مستندات أو دفعات).\n\nإذا انت ما حذفتهم بنفسك، اكبس «لا تحذف» وراجع بيانات هذا الجهاز — الحذف ما رح يصير.";
  var ok=window.uiAdmin&&window.uiAdmin.modal?(await window.uiAdmin.modal("تأكيد حذف من السحابة",'<p style="white-space:pre-wrap;line-height:1.8">'+msg.replace(/[&<>]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;"}[c]})+'</p>',"نعم، احذفهم",{danger:true,cancel:"لا تحذف"}))===true:false;
  if(ok){S.delOk=sig;if(window.UniSync)window.UniSync.soon()}else if(window.uiToast)window.uiToast("ما انحذف إشي من السحابة. الحذف معلّق لحد ما توافق.","warn",7000)}
 catch(e){console.warn(e)}finally{S.delAsking=false}}
async function applyRows(rows,b,ctx,opt){
 opt=opt||{};var u=U(),PR=u.prGet(),prCh=false,solCh=false,docCh=false,clmCh=false,open=u.openKeys?u.openKeys():{};
 var sol=ctx.solar&&ctx.solar.projects?ctx.solar:{settings:null,projects:{},last:null,tpl:[],hist:{}};if(!sol.projects)sol.projects={};
 var solarBusy=u.solarActive&&u.solarActive();var deferred=LS.get(K("defer"),[]);
 rows=rows.slice().sort(function(a,c){return (ORDER[a.t]-ORDER[c.t])});
 // ربط معرّف المستند على الخادم بمفتاحه على الجهاز
 var byId={};Object.keys(b).forEach(function(k){if(k.indexOf("doc|")===0&&b[k].id)byId[b[k].id]=k.slice(4)});
 for(var i=0;i<rows.length;i++){var r=rows[i],d=r.del?null:r.data,k;
  if(r.t==="doc"||r.t==="dpriv")k="doc|"+(byId[r.key]||"");else k=r.t+"|"+r.key;
  // صدى تعديل رفعه هذا الجهاز نفسه (نفس المراجعة): البيانات عندنا أصلاً — لا نعيد تطبيقها حتى لا تُمسح تعديلات أحدث أو تُعاد رسم الشاشة
  if(ECHO_SKIP[r.t]&&!opt.full&&!opt.fromConflict&&!r.del&&b[k]&&b[k].h&&b[k].rev===r.rev)continue;
  // تعديل محلي لم يُرفع بعد على نفس العنصر = تعارض (لا يُمسح)
  if(!opt.fromConflict&&!opt.full&&ctx.L[k]&&b[k]&&ctx.L[k].h!==b[k].h&&r.rev!==b[k].rev&&r.t!=="dpriv"){keepConflict(r.t,r.key,ctx.L[k].val||null,"عُدّل على جهاز آخر وعلى هذا الجهاز",k)}
  switch(r.t){
   case "prj":{var p=findProj(PR,r.key);
    if(r.del){if(p){PR.projects.splice(PR.projects.indexOf(p),1);Object.keys(PR.map).forEach(function(x){if(PR.map[x]===r.key)PR.map[x]="-"});Object.keys(PR.smap).forEach(function(x){if(PR.smap[x]===r.key)PR.smap[x]="-"})}delete b[k];prCh=true;break}
    if(!p){p=blankProj(r.key);PR.projects.push(p)}
    Object.keys(p).forEach(function(x){if(PRJ_BASE.indexOf(x)<0&&PRJ_FIN.indexOf(x)<0)delete p[x]});
    Object.assign(p,d.extra||{},{name:d.name||"",phone:d.phone||"",place:d.place||"",cur:d.cur||"₪",notes:d.notes||"",created:d.created||p.created});
    if(!Array.isArray(p.pay))p.pay=[];if(!Array.isArray(p.exp))p.exp=[];if(!p.excl)p.excl={};if(!Array.isArray(p.split))p.split=[];if(p.settled==null)p.settled="";
    b[k]={rev:r.rev,h:null};prCh=true;break}
   case "pfin":{var pf=findProj(PR,r.key);if(!pf){pf=blankProj(r.key);PR.projects.push(pf)}
    pf.split=d.split||[];pf.settled=d.settled||"";if(d.settleSnap)pf.settleSnap=d.settleSnap;else delete pf.settleSnap;pf.excl=d.excl||{};
    b[k]={rev:r.rev,h:null};prCh=true;break}
   case "pay":case "exp":{var arr=r.t==="pay"?"pay":"exp";
    PR.projects.forEach(function(pp){var before=(pp[arr]||[]).length;pp[arr]=(pp[arr]||[]).filter(function(x){return x.id!==r.key});if(pp[arr].length!==before)prCh=true});
    if(r.del){delete b[k];prCh=true;break}
    var pj=findProj(PR,d.project);if(!pj){pj=blankProj(d.project);PR.projects.push(pj)}
    var it=Object.assign({},d.extra||{},{id:r.key,d:d.d||"",a:d.a==null?"":String(+d.a),n:d.n||""});if(arr==="exp")it.k=d.k||"o";
    pj[arr].push(it);pj[arr].sort(function(a,c){return String(a.d).localeCompare(String(c.d))});
    b[k]={rev:r.rev,h:null};prCh=true;break}
   case "led":{PR.led=(PR.led||[]).filter(function(l){return l.id!==r.key});
    if(r.del){delete b[k];prCh=true;break}
    PR.led.push(Object.assign({},d.extra||{},{id:r.key,d:d.d||"",who:d.who||"",a:d.a==null?"":String(+d.a),cur:d.cur||"₪",n:d.n||""}));
    b[k]={rev:r.rev,h:null};prCh=true;break}
   case "doc":{var lk=byId[r.key];
    if(lk&&(open.u===lk||open.m===lk)&&!opt.fromConflict){deferred.push(r);break}       // مفتوح في المحرر: يُطبَّق بعد إغلاقه
    if(r.del){if(lk){try{await window.store.remove(lk)}catch(e){}delete PR.map[lk];delete b["doc|"+lk];delete byId[r.key];prCh=true;docCh=true}break}
    var meta=Object.assign({},d.meta||{}),pmark=meta._pm;delete meta._pm;
    var prev=null;if(lk){try{prev=await window.store.load(lk)}catch(e){}}
    var body=clone(d.body)||{};
    if(prev&&prev.data){var old=splitCosts(prev.data);body=mergeCosts(body,old.costs);if(Array.isArray(prev.data.pays)&&!("pays" in body))body.pays=prev.data.pays}
    var no=r.no||meta.no||lk;meta.no=no;if(meta.kind==="ms"||"mno" in body)body.mno=no;else body.no=no;
    var nkey,prevNo=prev&&prev.meta?String(prev.meta.no||""):"";
    if(lk&&prevNo&&prevNo!==no){nkey=await window.store.save(no,{meta:meta,data:body},{key:await freeKey(no,lk)});if(nkey!==lk){try{await window.store.remove(lk)}catch(e){}if(PR.map[lk]!==undefined){PR.map[nkey]=PR.map[lk];delete PR.map[lk]}delete b["doc|"+lk];if(U().onRenumber)U().onRenumber(lk,nkey,no)}}
    else nkey=await window.store.save(no,{meta:meta,data:body},{key:lk||await freeKey(no)});
    if(d.project)PR.map[nkey]=d.project;else if(pmark==="-")PR.map[nkey]="-";else delete PR.map[nkey];
    byId[r.key]=nkey;b["doc|"+nkey]=Object.assign({},b["doc|"+nkey]||{},{id:r.key,rev:r.rev,h:null,sa:null});prCh=true;docCh=true;break}
   case "dpriv":{var lk2=byId[r.key];if(!lk2)break;if((open.u===lk2||open.m===lk2)&&!opt.fromConflict){deferred.push(r);break}
    var j2;try{j2=await window.store.load(lk2)}catch(e){break}if(!j2)break;
    var cur=splitCosts(j2.data||{}).body;var nd=d&&d.costs?mergeCosts(cur,d.costs):mergeCosts(cur,splitCosts(j2.data||{}).costs);
    if(d&&Array.isArray(d.pays))nd.pays=d.pays;else if(Array.isArray((j2.data||{}).pays))nd.pays=j2.data.pays;
    await window.store.save(j2.srcId||lk2,{meta:j2.meta,data:nd},{key:lk2});
    var bd=b["doc|"+lk2];if(bd){bd.h=null;bd.sa=null}docCh=true;break}
   case "sol":{if(solarBusy&&!opt.fromConflict){deferred.push(r);break}
    if(r.del){delete sol.projects[r.key];delete PR.smap[r.key];delete b[k];solCh=true;prCh=true;break}
    sol.projects[r.key]=d.body||{};if(d.project)PR.smap[r.key]=d.project;else delete PR.smap[r.key];
    b[k]={rev:r.rev,h:null};solCh=true;prCh=true;break}
   case "clm":{var CS1=window.ClaimsStore;if(!CS1)break;if(newerLocal("clm",r.key,r,b,ctx)){if(d&&d.number){var lc=CS1.get(r.key);if(lc&&!lc.number){lc.number=d.number;CS1.put(lc,true)}}clmCh=true;break}
    if(r.del){CS1.remove(r.key,true);delete b[k];clmCh=true;break}
    var ex=CS1.get(r.key)||{id:r.key,createdAt:Date.now()},nc=Object.assign({},ex,{project:d.project||null,status:d.status,reason:d.reason||null,revision:d.revision||1,revOf:d.revOf||null,number:d.number||null,
     body:d.body||{},snapshot:d.snapshot||null,createdBy:d.createdBy,createdByName:d.createdByName||ex.createdByName,approvedBy:d.approvedBy,approvedByName:d.approvedByName,approvedAt:d.approvedAt,issuedAt:d.issuedAt});
    if(d.hasFin){nc.fin=d.fin||{};nc.col=d.col||{}}else{nc.fin={};nc.col={}}
    if(window.ClaimsCore){var bl=ClaimsCore.blank();nc.body=Object.assign({},bl.body,nc.body);if(d.hasFin)nc.fin=Object.assign({},bl.fin,nc.fin);nc.col=Object.assign({cheques:[],payments:[]},nc.col)}
    CS1.put(nc,true);b[k]={rev:r.rev,h:null};clmCh=true;break}
   case "eqp":{var CS2=window.ClaimsStore;if(!CS2)break;if(newerLocal("eqp",r.key,r,b,ctx))break;
    if(r.del){CS2.eqRemove(r.key,true);delete b[k];clmCh=true;break}
    var bd=Object.assign({},d.body||{}),hist=bd.history||[];delete bd.history;
    CS2.eqPut(Object.assign({},CS2.eq(r.key)||{},{id:r.key,project:d.project||null,serial:d.serial||"",active:d.active!==false,body:bd,history:hist}),true);b[k]={rev:r.rev,h:null};clmCh=true;break}
   case "org":{if(r.key==="claims_settings"){if(window.ClaimsStore){window.ClaimsStore.setSettings(d||{},true);clmCh=true}b[k]={rev:r.rev,h:null};break}
    if(r.key==="catalog"&&Array.isArray(d))await u.catPut(d);
    else if(r.key==="stamp")await u.stampPut(d&&d.img||null);
    else if(r.key==="project_defs"&&d){PR.defs=d;prCh=true}
    else if(r.key==="solar_settings"){if(solarBusy&&!opt.fromConflict){deferred.push(r);break}sol.settings=d;solCh=true}
    else if(r.key==="solar_templates"){if(solarBusy&&!opt.fromConflict){deferred.push(r);break}sol.tpl=Array.isArray(d)?d:[];solCh=true}
    b[k]={rev:r.rev,h:null};break}
  }}
 LS.set(K("defer"),deferred.slice(-500));
 if(clmCh&&window.ClaimsStore)await window.ClaimsStore.commit();
 if(prCh){PR.projects.sort(function(a,c){return (a.created||0)-(c.created||0)});await u.prCommit()}
 if(solCh){if(!(await u.solarWrite(JSON.stringify(sol))))throw new Error("تعذّر حفظ تصاميم المنصات على الجهاز");ctx.solar=sol;u.solarReload()}
 // البصمات الجديدة للأساس = تمثيل الجهاز بعد التطبيق
 var after=await collect(b);Object.keys(b).forEach(function(kk){if(b[kk].h===null){var e=after.L[kk];if(e){if(e.lazy){b[kk].h=e.h;b[kk].sa=e.sa}else{b[kk].h=e.h;if(e.sa)b[kk].sa=e.sa}}else if(kk.indexOf("pfin|")===0||kk.indexOf("org|")===0){b[kk].h="~"}}});
 if(docCh&&window.UNI&&U().curView==="p"&&U().prRender)try{U().prRender()}catch(e){}
 return after}
function labelOf(t,key,val){var v=val||{};
 if(t==="doc")return (v.meta&&v.meta.kind==="ms"?"فاتورة مصانعة ":(v.meta&&v.meta.doc==="qt"?"عرض سعر ":"فاتورة "))+(v.no||key||"")+(v.meta&&v.meta.cust?" — "+v.meta.cust:"");
 if(t==="prj")return "مشروع: "+(v.name||key);if(t==="pay")return "دفعة "+(v.a||"")+" — "+(v.d||"");if(t==="exp")return "مصروف "+(v.a||"")+" — "+(v.n||"");
 if(t==="led")return "دفعة شريك: "+(v.who||"")+" "+(v.a||"");if(t==="sol")return "تصميم: "+(v.name||key);if(t==="org")return ORGLABEL[key]||key;return (LABEL[t]||t)+" "+key}
function keepConflict(t,key,val,why,k){var a=conflicts();a.unshift({id:rid(),t:t,key:key,k:k,val:clone(val),why:why,at:Date.now(),label:labelOf(t,key,val)});setConflicts(a)}

/* ---------- الدورة الكاملة ---------- */
async function cycle(reason){
 if(S.busy){S.again=true;return}
 if(!active())return;
 if(!C.online()){setStatus("offline","بدون اتصال — التعديلات محفوظة على الجهاز وستُرفع لاحقاً");return}
 S.busy=true;paint();var report={conf:0,denied:0,errors:[],renum:[],pulled:0};
 try{
  var b=base(),ctx=await collect(b),full=false;
  if(LS.get(K("pullfirst"),false)){var p0=await pullAll(0);ctx=await applyRows(p0.rows,b,ctx,{full:true});setBase(b);LS.set(K("cur"),p0.next);LS.set(K("vis"),p0.vis);
   if(claimsOn()){var c0=await pullAll(0,"claims_pull");ctx=await applyRows(c0.rows,b,ctx,{full:true});setBase(b);LS.set(K("ccur"),c0.next);LS.set(K("cvis"),c0.vis)}
   LS.set(K("pullfirst"),false);ctx=await collect(b)}
  await pushAll(ctx,b,report);
  ctx=await collect(b);
  var since=LS.get(K("cur"),0),visOld=LS.get(K("vis"),null);
  var pl=await pullAll(since);
  if(visOld&&pl.vis!==visOld&&since>0){full=true;pl=await pullAll(0)}             // تغيّرت الصلاحيات أو المشاريع المكلّف بها
  report.pulled=pl.rows.length;
  if(pl.rows.length)ctx=await applyRows(pl.rows,b,ctx,{full:full});
  if(full)await dropInvisible(pl.rows,b,ctx,{clm:1,eqp:1});
  // المطالبات المالية والأجهزة (مؤشر وبصمة منفصلان)
  if(claimsOn()){var cs=LS.get(K("ccur"),0),cv=LS.get(K("cvis"),null),cp=await pullAll(cs,"claims_pull"),cfull=false;
   if(cv&&cp.vis!==cv&&cs>0){cfull=true;cp=await pullAll(0,"claims_pull")}
   report.pulled+=cp.rows.length;if(cp.rows.length)ctx=await applyRows(cp.rows,b,ctx,{full:cfull});
   if(cfull)await dropInvisible(cp.rows,b,ctx,null,{clm:1,eqp:1});
   setBase(b);LS.set(K("ccur"),cp.next);LS.set(K("cvis"),cp.vis)}
  // ما أُجِّل لأنه كان مفتوحاً
  var df=LS.get(K("defer"),[]);if(df.length){LS.set(K("defer"),[]);await applyRows(df,b,ctx,{})}
  setBase(b);LS.set(K("cur"),pl.next);LS.set(K("vis"),pl.vis);
  var left=(await buildOps(await collect(b),b)).length;S.pending=left;
  S.last=Date.now();LS.set(K("last"),S.last);
  if(report.renum.length)toast(report.renum.map(function(x){return "المستند "+x.from+" أخذ الرقم الرسمي "+x.to}).join("\n"),"info",6000);
  if(report.conf)toast("تعارض في "+report.conf+" عنصر — احتفظنا بنسختك، راجع «المزامنة»","warn",6000);
  if(report.denied)toast("رفض الخادم "+report.denied+" تعديل لعدم وجود صلاحية — راجع «المزامنة»","warn",6000);
  if(LS.get(K("upload"),false)&&!left&&!report.errors.length)LS.set(K("upload"),false);
  if(report.errors.length)setStatus("error",report.errors[0]);else setStatus(conflicts().length||Object.keys(rejected()).length?"attention":(left?"pending":"ok"),"");
 }catch(e){
  if(e&&e.code==="offline")setStatus("offline","بدون اتصال — التعديلات محفوظة على الجهاز وستُرفع لاحقاً");
  else{console.warn("sync",e);setStatus("error",(e&&e.message)||"تعذّرت المزامنة")}
 }finally{S.busy=false;paint();if(S.again){S.again=false;soon(800)}}}
async function dropInvisible(rows,b,ctx,skip,only){
 // مزامنة كاملة بعد تغيّر الصلاحيات: ما لم يعد ظاهراً يُزال من الجهاز (فقط العناصر التي جاءت من السحابة سابقاً)
 var seen={};rows.forEach(function(r){if(r.t==="doc"||r.t==="dpriv")seen["docid|"+r.key]=1;else seen[r.t+"|"+r.key]=1});
 var gone=[];Object.keys(b).forEach(function(k){var t=k.split("|")[0];if(only&&!only[t])return;if(t==="doc"){if(b[k].id&&!seen["docid|"+b[k].id])gone.push({t:"doc",key:b[k].id,del:true})}
  else if(DELETABLE[t]&&!seen[k]&&!(skip&&skip[t])&&(!only||only[t]))gone.push({t:t,key:k.slice(t.length+1),del:true})
  else if(t==="pfin"&&!seen[k])delete b[k]});
 if(gone.length)await applyRows(gone,b,ctx,{full:true})}
function setStatus(st,msg){S.status=st;S.msg=msg||"";emit()}
function soon(ms){clearTimeout(S.soon);S.soon=setTimeout(function(){cycle("soon")},ms==null?1500:ms)}
function schedule(){clearInterval(S.timer);S.timer=setInterval(function(){if(document.visibilityState!=="hidden")cycle("timer")},(window.UNI_CLOUD_CONFIG&&window.UNI_CLOUD_CONFIG.syncEvery)||20000)}

/* ---------- أول تشغيل على هذا الجهاز ---------- */
async function localCounts(){var u=U(),PR=u.prGet(),n={projects:(PR.projects||[]).length,docs:0,designs:0,pays:0};
 try{n.docs=(await window.store.list()).length}catch(e){}
 try{var t=await u.solarRead(),s=t?JSON.parse(t):null;n.designs=s&&s.projects?Object.keys(s.projects).length:0}catch(e){}
 (PR.projects||[]).forEach(function(p){n.pays+=(p.pay||[]).length});return n}
async function wipeLocal(){var u=U(),PR=u.prGet();
 var list=[];try{list=await window.store.list()}catch(e){}for(var i=0;i<list.length;i++){try{await window.store.remove(list[i].id)}catch(e){}}
 PR.projects.length=0;Object.keys(PR.map).forEach(function(k){delete PR.map[k]});Object.keys(PR.smap).forEach(function(k){delete PR.smap[k]});PR.led=[];await u.prCommit();
 try{var t=await u.solarRead(),s=t?JSON.parse(t):null;if(s&&s.projects){s.projects={};s.hist={};await u.solarWrite(JSON.stringify(s));u.solarReload()}}catch(e){}}
async function firstRun(){
 if(LS.get(K("ready"),false))return true;
 var st=await rpc("org_data_status",{p_org:org()}),n=await localCounts(),hasLocal=n.projects+n.docs+n.designs>0;
 var M=window.uiAdmin&&window.uiAdmin.modal;
 if(!hasLocal){LS.set(K("pullfirst"),true);LS.set(K("ready"),true);return true}
 if(!st.has_data&&st.can_upload){
  // الجهاز الأساسي: رفع البيانات لأول مرة
  var ok=(await M("رفع بيانات هذا الجهاز إلى السحابة",
   '<div class="s2-intro">'+ic("cloud-upload")+'<div><b>السحابة فارغة، وهذا الجهاز فيه بيانات.</b><small>بعد الرفع تصبح هذه البيانات مشتركة لكل الموظفين حسب صلاحياتهم، وأي جهاز آخر ينزّلها من السحابة.</small></div></div>'
   +'<div class="s2-counts"><div><b>'+n.projects+'</b><small>مشروع</small></div><div><b>'+n.docs+'</b><small>مستند</small></div><div><b>'+n.pays+'</b><small>دفعة</small></div><div><b>'+n.designs+'</b><small>تصميم</small></div></div>'
   +'<p class="u-muted">قبل الرفع تُحفظ نسخة احتياطية كاملة على هذا الجهاز. ارفع من <b>الجهاز الأساسي فقط</b> (اللي عليه كل البيانات).</p>',
   "ارفع البيانات الآن",{cancel:"لاحقاً"}))===true;
  if(!ok){setStatus("setup","بانتظار رفع بيانات الجهاز");return false}
  try{if(U().snapshot)await U().snapshot()}catch(e){}
  LS.set(K("upload"),true);LS.set(K("ready"),true);toast("جاري رفع البيانات… لا تغلق البرنامج","info",5000);return true}
 // السحابة فارغة وهذا المستخدم لا يرفع: لا نمسح شيئاً، ننتظر رفع الجهاز الأساسي
 if(!st.has_data){setStatus("setup","بانتظار رفع بيانات الشركة من الجهاز الأساسي — بياناتك على هذا الجهاز لم تُمس");S.waitMain=true;return false}
 // جهاز آخر: نسخة احتياطية ثم استبدال بنسخة السحابة
 var ok2=(await M("تنزيل بيانات الشركة من السحابة",
  '<div class="s2-intro">'+ic("cloud-download")+'<div><b>'+(st.has_data?"بيانات الشركة موجودة على السحابة.":"بيانات الشركة تُرفع من الجهاز الأساسي.")+'</b><small>هذا الجهاز فيه بيانات محلية قديمة ('+n.projects+' مشروع، '+n.docs+' مستند). سنحفظ منها نسخة احتياطية كاملة على هذا الجهاز، ثم نستبدلها ببيانات السحابة حسب صلاحياتك.</small></div></div>'
  +'<p class="u-muted">النسخة الاحتياطية تبقى في مجلد البيانات، ويمكن للمالك استرجاعها لاحقاً من الإعدادات ← النسخ الاحتياطي.</p>',
  "احفظ نسخة واستبدل",{cancel:"لاحقاً"}))===true;
 if(!ok2){setStatus("setup","بانتظار تنزيل بيانات السحابة");return false}
 var snap=null;try{snap=U().snapshot?await U().snapshot():null}catch(e){}
 if(U().snapshot&&!snap&&window.store&&window.store.snapSave){toast("تعذّر حفظ النسخة الاحتياطية — لم يُستبدل شيء","bad");return false}
 await wipeLocal();setBase({});LS.set(K("cur"),0);LS.set(K("pullfirst"),true);LS.set(K("ready"),true);return true}

/* ---------- واجهة: أيقونة الحالة + لوحة المزامنة ---------- */
var STI={ok:["cloud-check","متزامن"],pending:["cloud-upload","بانتظار الرفع"],offline:["cloud-off","بدون اتصال"],error:["cloud-alert","خطأ في المزامنة"],attention:["cloud-alert","يحتاج مراجعة"],setup:["cloud","بانتظار الإعداد"],off:["cloud","السحابة"],sync:["refresh-cw","جاري المزامنة…"]};
function ensureBtn(){var b=document.getElementById("u-sync");if(b)return b;var anchor=document.querySelector(".u-bellwrap")||document.getElementById("u-user");if(!anchor)return null;
 b=document.createElement("button");b.type="button";b.id="u-sync";b.className="icon ghost u-syncbtn";b.hidden=true;anchor.parentNode.insertBefore(b,anchor);b.onclick=openPanel;return b}
function paint(){var b=ensureBtn();if(!b)return;var on=!!(org()&&window.uiGate&&window.uiGate.isUnlocked());b.hidden=!on;if(!on)return;
 var st=S.busy?"sync":S.status,x=STI[st]||STI.off,n=conflicts().length+Object.keys(rejected()).length;
 b.className="icon ghost u-syncbtn s-"+st;b.innerHTML=ic(x[0])+(n?'<span class="dot">'+n+'</span>':(S.pending&&!S.busy?'<span class="dot p">'+S.pending+'</span>':''));
 b.title=x[1]+(S.msg?" — "+S.msg:"");b.setAttribute("aria-label",b.title);
 var pnl=document.querySelector(".uadm-dlg.s2 .bd");if(pnl&&!pnl.contains(document.activeElement))pnl.innerHTML=panelHtml()}
function ago(t){if(!t)return "لم تتم بعد";var s=Math.round((Date.now()-t)/1000);if(s<60)return "قبل "+s+" ث";if(s<3600)return "قبل "+Math.round(s/60)+" د";return new Date(t).toLocaleString("ar",{dateStyle:"short",timeStyle:"short"})}
function panelHtml(){var st=state(),x=STI[S.busy?"sync":S.status]||STI.off,cf=conflicts(),rj=rejected();
 var h='<div class="s2-head s-'+(S.busy?"sync":S.status)+'">'+ic(x[0])+'<div><b>'+x[1]+'</b><small>'+esc(S.msg||("آخر مزامنة: "+ago(st.last)))+'</small></div><button type="button" class="pri" data-s2="now"'+(S.busy?" disabled":"")+'>'+ic("refresh-cw","sm")+' زامن الآن</button></div>'
  +'<div class="s2-counts"><div><b>'+(st.pending||0)+'</b><small>بانتظار الرفع</small></div><div><b>'+cf.length+'</b><small>تعارض</small></div><div><b>'+Object.keys(rj).length+'</b><small>رفضه الخادم</small></div></div>';
 if(cf.length){h+='<h4>'+ic("git-compare","sm")+' التعارضات</h4><p class="u-muted">في كل تعارض اعتمدنا نسخة الخادم، ونسختك محفوظة هنا. «استعادة نسختي» تعيدها على الجهاز وترفعها كتعديل جديد.</p><div class="s2-list">'
  +cf.map(function(c){return '<div class="s2-it"><div><b>'+esc(c.label)+'</b><small>'+esc(c.why)+' · '+ago(c.at)+'</small></div>'+(c.val?'<button type="button" data-s2="restore" data-id="'+c.id+'">استعادة نسختي</button>':'')+'<button type="button" class="ghost" data-s2="drop" data-id="'+c.id+'">تجاهل</button></div>'}).join("")+'</div>'}
 var rk=Object.keys(rj);if(rk.length){h+='<h4>'+ic("shield-x","sm")+' تعديلات رفضها الخادم</h4><p class="u-muted">غالباً بسبب الصلاحيات. «إرجاع نسخة الخادم» يلغي تعديلك على هذا الجهاز.</p><div class="s2-list">'
  +rk.map(function(k){var r=rj[k];return '<div class="s2-it"><div><b>'+esc(r.label)+'</b><small>'+esc(r.msg)+'</small></div><button type="button" data-s2="revert" data-k="'+esc(k)+'">إرجاع نسخة الخادم</button></div>'}).join("")+'</div>'}
 if(st.ready&&can("settings.manage"))h+='<h4>'+ic("hash","sm")+' ترقيم المستندات</h4><div id="s2-nums" class="s2-nums"><button type="button" data-s2="nums">عرض وتعديل آخر رقم مستعمل</button></div>';
 if(!st.ready)h+='<div class="s2-setup"><button type="button" class="pri" data-s2="setup">إعداد المزامنة على هذا الجهاز</button></div>';
 return h}
async function openPanel(){var M=window.uiAdmin&&window.uiAdmin.modal;if(!M)return;var old=document.querySelector(".uadm-dlg.s2");if(old)old.remove();
 M("المزامنة السحابية",panelHtml(),null,{wide:true,cancel:"إغلاق",onOpen:function(d){d.classList.add("s2")},onClick:async function(e,d){var t=e.target.closest("button[data-s2]");if(!t)return;var a=t.dataset.s2,bd=d.querySelector(".bd");
  if(a==="now"){t.disabled=true;await cycle("manual");bd.innerHTML=panelHtml();return}
  if(a==="setup"){var ok=await firstRun();if(ok){start(true)}bd.innerHTML=panelHtml();return}
  if(a==="drop"){setConflicts(conflicts().filter(function(c){return c.id!==t.dataset.id}));bd.innerHTML=panelHtml();paint();return}
  if(a==="restore"){var c=conflicts().filter(function(x){return x.id===t.dataset.id})[0];if(c){await restoreLocal(c);setConflicts(conflicts().filter(function(x){return x.id!==c.id}));soon(300)}bd.innerHTML=panelHtml();paint();return}
  if(a==="revert"){var rj=rejected(),k=t.dataset.k;delete rj[k];setRejected(rj);await revertToServer(k);bd.innerHTML=panelHtml();paint();return}
  if(a==="nums"){await numbersUi(d.querySelector("#s2-nums"));return}
  if(a==="savenum"){var inp=d.querySelector('#s2-nums input[data-p="'+t.dataset.p+'"]');try{var r=await rpc("set_number_start",{p_org:org(),p_prefix:t.dataset.p,p_last:parseInt(inp.value,10)||0});toast("التالي: "+r.next,"ok");await numbersUi(d.querySelector("#s2-nums"))}catch(x){toast(x.message||"تعذّر","bad")}return}
 }})}
async function numbersUi(box){box.innerHTML='<span class="u-spin sm"></span>';try{var l=await rpc("list_number_seqs",{p_org:org()});var nm={UP:"فواتير البيع",QT:"عروض الأسعار",MS:"فواتير المصانعة"};
 box.innerHTML='<table class="dev-tbl"><tbody>'+l.map(function(x){return '<tr><th>'+nm[x.prefix]+' ('+x.prefix+')</th><td>آخر رقم مستعمل <input type="number" min="'+x.max_used+'" value="'+Math.max(x.last,x.max_used)+'" data-p="'+x.prefix+'" dir="ltr" style="width:90px"> <button type="button" data-s2="savenum" data-p="'+x.prefix+'">حفظ</button><br><small>التالي: <b dir="ltr">'+esc(x.next)+'</b> · أعلى رقم مستعمل: '+x.max_used+'</small></td></tr>'}).join("")+'</tbody></table>'}
 catch(x){box.textContent=x.message||"تعذّر"}}
async function restoreLocal(c){var u=U(),PR=u.prGet(),v=c.val;if(!v)return;
 if(c.t==="prj"){var p=findProj(PR,c.key)||blankProj(c.key);if(PR.projects.indexOf(p)<0)PR.projects.push(p);Object.assign(p,v.extra||{},{name:v.name,phone:v.phone,place:v.place,cur:v.cur,notes:v.notes});await u.prCommit()}
 else if(c.t==="pfin"){var pf=findProj(PR,c.key);if(pf){pf.split=v.split;pf.settled=v.settled;pf.excl=v.excl;if(v.settleSnap)pf.settleSnap=v.settleSnap;await u.prCommit()}}
 else if(c.t==="pay"||c.t==="exp"){var arr=c.t,pj=findProj(PR,v.project);if(pj){pj[arr]=(pj[arr]||[]).filter(function(x){return x.id!==c.key});var it=Object.assign({},v,{id:c.key});delete it.project;pj[arr].push(it);await u.prCommit()}}
 else if(c.t==="led"){PR.led=(PR.led||[]).filter(function(l){return l.id!==c.key});PR.led.push(Object.assign({},v,{id:c.key}));await u.prCommit()}
 else if(c.t==="doc"){var data=mergeCosts(v.body,v.costs||[]);if(v.pays)data.pays=v.pays;var lk=c.k&&c.k.indexOf("doc|")===0?c.k.slice(4):null;var key=await window.store.save(v.no,{meta:v.meta,data:data},{key:lk||await freeKey(v.no)});if(v.project)PR.map[key]=v.project;await u.prCommit()}
 else if(c.t==="sol"){try{var t=await u.solarRead(),s=t?JSON.parse(t):{projects:{}};s.projects=s.projects||{};s.projects[c.key]=v.body;await u.solarWrite(JSON.stringify(s));u.solarReload()}catch(e){}}
 else if(c.t==="clm"&&window.ClaimsStore){var ex=window.ClaimsStore.get(c.key)||{id:c.key};window.ClaimsStore.put(Object.assign({},ex,{project:v.project,status:v.status,body:v.body,fin:v.fin||ex.fin,col:v.col||ex.col}))}
 else if(c.t==="eqp"&&window.ClaimsStore){var b2=Object.assign({},v.body||{}),h2=b2.history||[];delete b2.history;window.ClaimsStore.eqPut({id:c.key,project:v.project,serial:v.serial,active:v.active,body:b2,history:h2})}
 else if(c.t==="org"){if(c.key==="claims_settings"&&window.ClaimsStore)window.ClaimsStore.setSettings(v);else if(c.key==="catalog")await u.catPut(v);else if(c.key==="stamp")await u.stampPut(v&&v.img);else if(c.key==="project_defs"){PR.defs=v;await u.prCommit()}}
 toast("أُعيدت نسختك وستُرفع كتعديل جديد","ok")}
async function revertToServer(k){var b=base();delete b[k];setBase(b);LS.set(K("cur"),0);LS.set(K("ccur"),0);LS.set(K("vis"),null);LS.set(K("cvis"),null);LS.set(K("pullfirst"),true);soon(100)}

/* ---------- الترقيم ---------- */
async function nextNo(pre,localMax){
 if(C.online()){try{var n=await rpc("peek_number",{p_org:org(),p_prefix:pre});var m=/-(\d+)$/.exec(n),srv=m?parseInt(m[1],10):1;return pre+"-"+String(Math.max(srv,(localMax||0)+1)).padStart(4,"0")}catch(e){if(e.code!=="offline")console.warn(e)}}
 return "TMP-"+pre+"-"+Date.now().toString(36).slice(-4).toUpperCase()}

/* ---------- التشغيل ---------- */
async function start(force){
 if(!org()||!(window.UNI&&window.UNI.ready))return;
 if(window.UNI_CLOUD_CONFIG&&window.UNI_CLOUD_CONFIG.sync===false)return;           // للاختبارات المحلية فقط
 if(S.started&&!force)return;S.started=true;
 if(!LS.get(K("ready"),false)){try{S.waitMain=false;var ok=await firstRun();if(!ok){paint();if(S.waitMain){clearTimeout(S.retry);S.retry=setTimeout(function(){if(S.started){S.started=false;start()}},60000)}return}}catch(e){if(e.code==="offline"){setStatus("offline","بدون اتصال");return}setStatus("error",e.message);return}}
 schedule();cycle("start")}
function stop(){clearInterval(S.timer);clearTimeout(S.soon);clearTimeout(S.retry);S.started=false;paint()}
C.on("unlocked",function(){if(window.UNI&&window.UNI.ready)start();else window.addEventListener("uni-ready",function(){start()},{once:true});paint()});
C.on("locked",stop);C.on("signedout",stop);
window.addEventListener("focus",function(){if(S.started)soon(500)});
window.addEventListener("online",function(){if(S.started)soon(300)});
document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible"&&S.started)soon(500)});

window.UniSync={rejectedFor:function(k){var r=rejected()[k];return r?r.msg:null},revert:async function(k){var rj=rejected();delete rj[k];setRejected(rj);var b=base();delete b[k];setBase(b);LS.set(K("cur"),0);LS.set(K("ccur"),0);LS.set(K("pullfirst"),true);await cycle("revert")},
 active:active,soon:function(){if(S.started)soon()},now:function(){return cycle("api")},state:state,open:openPanel,nextNo:nextNo,start:start,stop:stop,
 on:function(f){listeners.push(f)},_k:K,_splitCosts:splitCosts,_mergeCosts:mergeCosts};
})();
