/* UniPower — المطالبات المالية: الحسابات والنموذج (بدون واجهة)
   كل المبالغ تُحسب بأصغر وحدة نقدية كعدد صحيح (أغورة/سنت/فلس) — لا أخطاء فاصلة عائمة.
   القيم المخزنة نصوص عشرية ("29500" أو "2500.50") كما يكتبها المستخدم. */
(function(root){
"use strict";
var DEC={"₪":2,"$":2,"€":2,"JD":3,"JD ":3};
var CURNAME={"₪":"شيكل","$":"دولار","€":"يورو","JD":"دينار","JD ":"دينار"};
function curKey(c){c=String(c==null?"₪":c);return c.trim()==="JD"?"JD":(c.trim()||"₪")}
function dec(c){var k=curKey(c);return DEC[k]!=null?DEC[k]:2}
function pow10(n){var p=1;for(var i=0;i<n;i++)p*=10;return p}

/* "1,234.567" → أصغر وحدة (تقريب نصف للأعلى) */
function toMinor(v,d){
 if(v==null||v==="")return 0;if(typeof v==="number"){v=String(v)}
 var s=String(v).replace(/[٠-٩]/g,function(x){return String(x.charCodeAt(0)-0x660)}).replace(/[,\s\u066C]/g,"").replace(/\u066B/g,".");
 var neg=false;if(s.charAt(0)==="-"){neg=true;s=s.slice(1)}else if(s.charAt(0)==="+")s=s.slice(1);
 if(!/^\d*\.?\d*$/.test(s)||s===""||s===".")return 0;
 var p=s.split("."),ip=p[0]||"0",fp=(p[1]||"");
 var keep=fp.slice(0,d),rest=fp.slice(d);while(keep.length<d)keep+="0";
 var n=parseInt(ip,10)*pow10(d)+(keep?parseInt(keep,10):0);
 if(rest&&parseInt(rest.charAt(0),10)>=5)n+=1;
 return neg?-n:n}
function fromMinor(n,d){var neg=n<0;n=Math.abs(Math.round(n));var p=pow10(d),ip=Math.floor(n/p),fp=n%p;
 return (neg?"-":"")+ip+(d?"."+String(fp).padStart(d,"0"):"")}
function fmt(n,d,always){var neg=n<0;n=Math.abs(Math.round(n));var p=pow10(d),ip=Math.floor(n/p),fp=n%p;
 var s=String(ip).replace(/\B(?=(\d{3})+(?!\d))/g,",");if(d&&(fp||always))s+="."+String(fp).padStart(d,"0");return (neg?"-":"")+s}
/* الكمية (قد تكون عشرية) × السعر بأصغر وحدة */
function mulQty(q,pMinor){var s=String(q==null||q===""?"1":q).replace(/[٠-٩]/g,function(x){return String(x.charCodeAt(0)-0x660)}).replace(/,/g,"");
 if(!/^-?\d*\.?\d*$/.test(s)||s===""||s==="."||s==="-")return 0;var neg=s.charAt(0)==="-";if(neg)s=s.slice(1);
 var p=s.split("."),qd=(p[1]||"").length,qi=parseInt((p[0]||"0")+(p[1]||""),10);
 var r=Math.round(qi*pMinor/pow10(qd));return neg?-r:r}
function pctOf(base,pct){var pm=toMinor(pct,4);return Math.round(base*pm/1000000)}   // pct بأربع منازل: 12.5% → 125000/1e6
function rnd(x){return Math.round(x)}

/* ---------- البنود ---------- */
function itemAmount(it,mode,d){
 if(!it||it.kind==="sub"||it.kind==="note")return 0;
 if(mode==="detailed"&&(it.q!=null&&it.q!==""||it.p!=null&&it.p!==""))return mulQty(it.q,toMinor(it.p,d));
 return toMinor(it.a,d)}

/* ---------- حساب المطالبة ----------
   ctx (اختياري، للمطالبات المرتبطة بمشروع):
     agreement   قيمة الاتفاق المعتمدة للمشروع (أصغر وحدة) — من حسابات المشروع (تستبعد عرض السعر المكرر)
     collected   المحصّل فعلياً على المشروع
     otherOpen   غير المحصّل في مطالبات سارية أخرى لنفس المشروع
     claimCollected  المحصّل على هذه المطالبة (دفعات مرتبطة بها)
     chequesPending  قيمة الشيكات المستلمة غير المحصّلة لهذه المطالبة */
function calc(cl,ctx){
 ctx=ctx||{};var fin=(cl&&cl.fin)||{},body=(cl&&cl.body)||{},cur=curKey(body.currency||fin.currency||"₪"),d=dec(cur),mode=fin.mode==="detailed"?"detailed":"short";
 var lines=[],sub=0,extras=0;
 (fin.items||[]).forEach(function(it,i){var a=itemAmount(it,mode,d);lines.push({it:it,a:a});sub+=a;if(it.src==="extra")extras+=a});
 var disc=0,dc=fin.disc||{};if(dc.type==="pct")disc=pctOf(sub,dc.v);else disc=toMinor(dc.v,d);
 if(disc>sub)disc=sub;if(disc<0)disc=0;
 var net=sub-disc,tax=0,total=net,tx=fin.tax||{},rate=tx.rate;
 if(tx.mode==="excl"){tax=pctOf(net,rate);total=net+tax}
 else if(tx.mode==="incl"){var rm=toMinor(rate,4);var base=rm?Math.round(net*1000000/(1000000+rm)):net;tax=net-base;total=net}
 var prev=0;if(fin.prevMode==="manual")prev=toMinor(fin.prevPaid,d);else if(fin.prevMode==="project"&&ctx.collected!=null)prev=ctx.collected;
 var due=Math.max(0,total-prev),req=due,type=fin.type||"full";
 if(type==="partial"||type==="stage")req=toMinor(fin.reqAmount,d);
 else if(type==="pct")req=pctOf(total,fin.reqPct);
 if(req<0)req=0;
 // شروط الدفع: النسبة ↔ المبلغ، والفرق الناتج عن التقريب على آخر بند
 var terms=(fin.terms||[]).map(function(t){return {t:t,a:t.by==="pct"?pctOf(req,t.pct):toMinor(t.a,d)}});
 if(terms.length&&terms.every(function(x){return x.t.by==="pct"})){var s=0;terms.forEach(function(x,i){if(i<terms.length-1)s+=x.a});var pt=0;terms.forEach(function(x){pt+=toMinor(x.t.pct,4)});if(pt===1000000)terms[terms.length-1].a=req-s}
 var termsSum=0;terms.forEach(function(x){termsSum+=x.a});
 // التحصيل
 var col=(cl&&cl.col)||{},chq=col.cheques||[],cPend=0,cColl=0,cBounce=0;
 chq.forEach(function(c){var a=toMinor(c.amount,d);if(c.status==="collected")cColl+=a;else if(c.status==="received"||c.status==="due"||c.status==="deposited")cPend+=a;else if(c.status==="bounced")cBounce+=a});
 var collected=ctx.claimCollected!=null?ctx.claimCollected:0;(col.payments||[]).forEach(function(p){if(ctx.claimCollected==null)collected+=toMinor(p.a,d)});
 var remaining=Math.max(0,req-collected),uncovered=Math.max(0,remaining-cPend);
 var agreement=ctx.agreement!=null?ctx.agreement:null,available=null,projRem=null;
 if(agreement!=null){projRem=agreement-(ctx.collected||0);available=projRem-(ctx.otherOpen||0)}
 return {cur:cur,dec:d,mode:mode,lines:lines,sub:sub,extras:extras,disc:disc,net:net,tax:tax,total:total,prev:prev,due:due,req:req,type:type,
  terms:terms,termsSum:termsSum,termsOk:!terms.length||termsSum===req,
  collected:collected,chequesPending:cPend,chequesCollected:cColl,chequesBounced:cBounce,remaining:remaining,uncovered:uncovered,afterThis:projRem!=null?projRem-req:null,
  agreement:agreement,projRemaining:projRem,available:available,overAvailable:available!=null&&req>available}}

/* ---------- حالة التحصيل ---------- */
function collectionStatus(c,cl,today){
 var st=(cl&&cl.status)||"draft";if(st==="draft"||st==="pending"||st==="returned"||st==="cancelled"||st==="superseded")return null;
 if(c.req>0&&c.collected>=c.req)return "paid";
 var due=cl.body&&cl.body.dueDate;today=today||new Date().toISOString().slice(0,10);
 if(c.collected<=0&&c.chequesPending<=0)return due&&due<today?"overdue":"unpaid";
 if(c.uncovered<=0&&c.chequesPending>0)return "cheques";
 return due&&due<today?"overdue":"partial"}
var DOC_ST={draft:"مسودة",pending:"بانتظار الاعتماد",returned:"معادة للتعديل",approved:"معتمدة",issued:"صادرة",cancelled:"ملغاة",superseded:"مستبدلة",archived:"مؤرشفة"};
var COL_ST={unpaid:"غير مسددة",partial:"مسددة جزئياً",paid:"مسددة بالكامل",overdue:"متأخرة",cheques:"بانتظار تحصيل الشيكات"};
var CHQ_ST={agreed:"متفق عليه",received:"مستلم",due:"مستحق",deposited:"تم إيداعه",collected:"تم تحصيله",bounced:"مرتجع",replaced:"مستبدل",cancelled:"ملغى"};
var PAY_M={cash:"نقداً",cheques:"شيكات",transfer:"حوالة بنكية",monthly:"أقساط شهرية",advance:"دفعة مقدمة",supply:"عند التوريد",install:"عند التركيب",run:"عند التشغيل",handover:"عند التسليم النهائي",custom:"طريقة مخصصة"};
var EQ_CAT={panels:"ألواح شمسية",inverters:"إنفيرترات",batteries:"بطاريات",bms:"BMS",protection:"قواطع وحمايات",meters:"عدادات",monitoring:"أجهزة مراقبة",comm:"أجهزة اتصال",other:"معدات أخرى"};
var WAR_T={product:"كفالة المنتج",performance:"كفالة الإنتاج",install:"كفالة التركيب",other:"كفالة أخرى"};
var WAR_U={d:["يوم","يومان","أيام"],m:["شهر","شهران","أشهر"],y:["سنة","سنتان","سنوات"]};

/* ---------- المبلغ بالحروف ----------
   نفس قواعد البرنامج (numWords) مع معالجة المعدود: واحد/اثنان/3–10 جمع/11–99 مفرد منصوب/مئة وألف مفرد مجرور،
   «مئتا ألف»، وتأنيث العدد مع «أغورة». */
var AU=["","واحد","اثنان","ثلاثة","أربعة","خمسة","ستة","سبعة","ثمانية","تسعة","عشرة","أحد عشر","اثنا عشر","ثلاثة عشر","أربعة عشر","خمسة عشر","ستة عشر","سبعة عشر","ثمانية عشر","تسعة عشر"];
var AUF=["","واحدة","اثنتان","ثلاث","أربع","خمس","ست","سبع","ثماني","تسع","عشر","إحدى عشرة","اثنتا عشرة","ثلاث عشرة","أربع عشرة","خمس عشرة","ست عشرة","سبع عشرة","ثماني عشرة","تسع عشرة"];
var AT=["","","عشرون","ثلاثون","أربعون","خمسون","ستون","سبعون","ثمانون","تسعون"];
var AH=["","مئة","مئتان","ثلاثمئة","أربعمئة","خمسمئة","ستمئة","سبعمئة","ثمانمئة","تسعمئة"];
function w999(n,fem){var U=fem?AUF:AU,h=Math.floor(n/100),r=n%100,p=[];if(h)p.push(AH[h]);
 if(r){if(r<20)p.push(U[r]);else{var u=r%10,t=Math.floor(r/10);p.push(u?U[u]+" و"+AT[t]:AT[t])}}return p.join(" و")}
function scaleWord(g,sg,du,pl,ac,last){if(g===1)return sg;if(g===2)return du;var r=g%100,w=w999(g);if(r>=3&&r<=10)return w+" "+pl;if(r===0)return w+" "+sg;return w+" "+(last?sg:ac)}
function numWords(n,fem){if(n===0)return "صفر";var parts=[],b=Math.floor(n/1e9),m=Math.floor(n/1e6)%1000,t=Math.floor(n/1000)%1000,r=n%1000;
 if(b)parts.push(scaleWord(b,"مليار","ملياران","مليارات","ملياراً",!(m||t||r)));if(m)parts.push(scaleWord(m,"مليون","مليونان","ملايين","مليوناً",!(t||r)));
 if(t)parts.push(scaleWord(t,"ألف","ألفان","آلاف","ألفاً",!r));if(r)parts.push(w999(r,fem));return parts.join(" و").replace(/مئتان (ألف|مليون|مليار)/g,"مئتا $1")}
// [مفرد، مثنى، جمع 3–10، مفرد منصوب 11–99، مؤنث؟]
var CW={"₪":[["شيكل","شيكلان","شواكل","شيكلاً",0],["أغورة","أغورتان","أغورات","أغورة",1]],"$":[["دولار","دولاران","دولارات","دولاراً",0],["سنت","سنتان","سنتات","سنتاً",0]],
 "€":[["يورو","يورو","يورو","يورو",0],["سنت","سنتان","سنتات","سنتاً",0]],"JD":[["دينار","ديناران","دنانير","ديناراً",0],["فلس","فلسان","فلوس","فلساً",0]]};
function counted(n,u){if(n===1)return u[0]+" "+(u[4]?"واحدة":"واحد");if(n===2)return u[1];var r=n%100,w=numWords(n,!!u[4]);
 if(r>=3&&r<=10)return w+" "+u[2];if(r>=11)return w+" "+u[3];return (w.replace(/مئتان$/,"مئتا"))+" "+u[0]}
function words(minor,cur){var k=curKey(cur),d=dec(k),u=CW[k]||CW["₪"];minor=Math.abs(Math.round(minor));if(!minor)return "";
 var p=pow10(d),ip=Math.floor(minor/p),fr=minor%p,out=[];
 if(ip>0)out.push(counted(ip,u[0]));if(fr>0)out.push(counted(fr,u[1]));
 return "فقط "+out.join(" و")+" لا غير"}

/* ---------- الكفالات ---------- */
function addDur(date,dur,unit){if(!date)return "";if(!dur)return String(date).slice(0,10);var p=String(date).split("-").map(Number);if(p.length<3||!p[0])return "";var dt=new Date(Date.UTC(p[0],p[1]-1,p[2]));var n=parseInt(dur,10)||0;
 if(unit==="d")dt.setUTCDate(dt.getUTCDate()+n);else if(unit==="m")dt.setUTCMonth(dt.getUTCMonth()+n);else dt.setUTCFullYear(dt.getUTCFullYear()+n);return dt.toISOString().slice(0,10)}
function durText(dur,unit){var n=parseInt(dur,10)||0,w=WAR_U[unit||"y"]||WAR_U.y;if(!n)return "";if(n===1)return w[0];if(n===2)return w[1];if(n>=3&&n<=10)return n+" "+w[2];return n+" "+w[0]}
function warrantyStatus(w,today){today=today||new Date().toISOString().slice(0,10);if(w.status==="replaced"||w.status==="cancelled")return w.status;
 if(!w.start)return "pending";var end=w.end||addDur(w.start,w.dur,w.unit);if(!end)return "active";if(end<today)return "expired";
 var soon=addDur(today,90,"d");return end<=soon?"expiring":"active"}
var WAR_ST={pending:"بانتظار التركيب",active:"سارية",expiring:"قاربت على الانتهاء",expired:"منتهية",replaced:"مستبدلة",cancelled:"ملغاة"};

/* ---------- جدول الشيكات/الأقساط ---------- */
function schedule(totalMinor,count,first,stepMonths){count=Math.max(1,parseInt(count,10)||1);var each=Math.floor(totalMinor/count),out=[];
 for(var i=0;i<count;i++){var a=i===count-1?totalMinor-each*(count-1):each;out.push({a:a,due:first?addDur(first,i*(stepMonths||1),"m"):""})}return out}

function uid(){if(root.crypto&&root.crypto.randomUUID)return root.crypto.randomUUID();return "c"+Date.now().toString(36)+Math.random().toString(36).slice(2,10)}
function today(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function blank(o){o=o||{};return {id:uid(),project:o.project||null,status:"draft",number:null,revision:1,revOf:null,
 body:Object.assign({date:today(),dueDate:"",currency:"₪",customer:{name:"",title:"",phone:"",address:""},project:{name:"",desc:"",kw:"",kwh:"",installDate:""},
  refs:{quote:null,invoices:[],sources:[]},responsible:"",internal:"",annex:{rows:[],note:"",show:true},terms:"",notes:"",signer:{name:"",title:""},
  sig:{customer:null,customerDate:"",company:null,companyBy:null},print:{stamp:true,sign:true,words:true,detailed:true,disc:true,prev:true,serials:true,warrantyNote:true,due:true}},o.body||{}),
 fin:Object.assign({mode:"short",items:[],disc:{type:"amount",v:""},tax:{mode:"none",rate:""},type:"full",prevMode:"none",prevPaid:"",reqAmount:"",reqPct:"",terms:[]},o.fin||{}),
 col:Object.assign({cheques:[],payments:[]},o.col||{}),createdAt:Date.now()}}
function copyOf(cl,keepSerials){var c=JSON.parse(JSON.stringify(cl)),n=blank();
 n.project=c.project;n.body=c.body;n.fin=c.fin;n.body.date=today();n.body.sig={customer:null,customerDate:"",company:null,companyBy:null};
 if(!keepSerials)(n.body.annex.rows||[]).forEach(function(r){r.serial="";delete r.eq});
 n.col={cheques:[],payments:[]};return n}

root.ClaimsCore={DEC:DEC,CURNAME:CURNAME,curKey:curKey,dec:dec,toMinor:toMinor,fromMinor:fromMinor,fmt:fmt,mulQty:mulQty,pctOf:pctOf,calc:calc,itemAmount:itemAmount,
 collectionStatus:collectionStatus,numWords:numWords,DOC_ST:DOC_ST,COL_ST:COL_ST,CHQ_ST:CHQ_ST,PAY_M:PAY_M,EQ_CAT:EQ_CAT,WAR_T:WAR_T,WAR_ST:WAR_ST,words:words,addDur:addDur,durText:durText,
 warrantyStatus:warrantyStatus,schedule:schedule,uid:uid,today:today,blank:blank,copyOf:copyOf};
})(typeof window!=="undefined"?window:globalThis);
