/* UniPower — طلبية الورشة: توليد البنود (بدون واجهة، قابل للاختبار)
   البنود التلقائية تُبنى من: مستند المشروع (الأجهزة) + تصميم المنصة (الحديد والمرابط) + إعدادات الطلبية (DC/AC/البطاريات).
   تعديلات المستخدم على البنود التلقائية تُحفظ في wo.over[key] ولا تُفقد عند إعادة التوليد. */
(function(root){
"use strict";
var SECS=[["dev","الأجهزة"],["steel","الحديد"],["pacc","اكسسوارات الألواح"],["dc","اكسسوارات DC"],["ac","اكسسوارات AC"],["bat","البطاريات"],["gen","اكسسوارات عامة"]];
var L={
 fuse:[10,12,15,20,25,30,32],
 dcb:[16,20,25,32,40,50,63],
 cond:["16","21"],
 dcCable:["4","6","10"],
 ac2:[32,40,50,63],
 ac4:[25,32,40,50,63,80,100,110],
 mccb:[63,80,100,125,160,200,250],
 co:[32,40,63,80,100,125],
 lug:["6","10","16","25","35","50","70","95"],
 slv:["6","10","16","25"],
 batCable:["25","35","50","70","95"],
 box:["خزانة حديد 30*40","خزانة حديد 40*60","خزانة حديد 60*80","تابلو 12","تابلو 24","خزانة بلاستك 30*40","خزانة بلاستك 40*60","خزانة بلاستك 60*80"],
 trunk:["ترنك 12*6 بلاستك","ترنك 10*6 حديد","ترنك 30*6 حديد","سلة 30*6","سلة حديد 10*6"]
};
var N={
 fh:"بيت فيوز مجوز DC",fuse:function(a){return "فيوز DC "+a+"A"},dcb:function(a){return "قاطع DC "+a+"A"},spd:"مانعة صواعق DC",mc4:"وصلة MC4 (زوج)",
 cond:function(s){return "شرشور "+s+" مم"},cable:function(s,c){return "كيبل DC "+s+" مم "+c},earth:"هولدر أرضي",
 ac:function(p,a){return "قاطع "+p+" بول "+a+"A"},mccb:function(p,a){return "قاطع MCCB "+p+" بول "+a+"A"},
 co:function(t,p,a){return (t==="auto"?"قلاب أوتوماتيك ":"قلاب يدوي ")+p+" بول "+a+"A"},din:"جسر أمقا للخزانات",
 lug:function(s){return "كيبل شوز "+s+" مم"},slv:function(s){return "سليف "+s+" مم"},
 bus:"باسبار بطارية 12 خزق",batCable:function(s,len){return "كيبل بطارية "+s+" مم — قطعة "+len+" سم"},
 endC:"أومغا طرف برغيين حديد طاير",midC:"أومغا وسط عادي",midC2:"أومغا وسط برغيين حديد طاير",
 weld1:"لحام 3.25 مم",weld2:"لحام 2.5 مم",spray:"رش سلفر",sika:"سيكا",ties:"مرابط بلاستك",ptrunk:"ترنك بلاستك"
};
function num(x){var v=parseFloat(String(x==null?"":x).replace(/,/g,""));return isFinite(v)?v:0}
function int(x,d){var v=Math.round(num(x));return v>0?v:(d||0)}
function clone(o){return JSON.parse(JSON.stringify(o))}
function rid(){return "w"+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}

function defaults(){return {v:1,at:0,prices:false,brand:true,devOff:true,doc:null,sol:null,note:"",
 str:0,fuse:15,dcb:20,mc4:1,kit:{fh:true,fuse:true,dcb:true,spd:true,mc4:true},
 cond:{s:"16",q:1},cable:{on:false,s:"6",red:0,black:0},dcEarth:1,dcBox:L.box[0],
 brk:[],mccb:[],co:{t:"none",p:4,a:63,q:1},acBox:L.box[1],acEarth:1,din:1,trunk:[],
 bat:{on:null,bus:2,s:"50",n:4,len:125},
 gen:{ties:{on:false,q:1},sika:{on:false,q:1},ptrunk:{on:false,q:1}},
 lugs:[],slv:{on:false,s:"16",q:0},
 over:{},extra:[]}}
function norm(wo){var d=defaults();if(!wo||typeof wo!=="object")return d;var o=clone(wo);
 Object.keys(d).forEach(function(k){if(o[k]==null)o[k]=d[k];else if(d[k]&&typeof d[k]==="object"&&!Array.isArray(d[k])&&typeof o[k]==="object"&&!Array.isArray(o[k])){Object.keys(d[k]).forEach(function(j){if(o[k][j]==null)o[k][j]=d[k][j]})}});
 ["brk","mccb","trunk","lugs","extra"].forEach(function(k){if(!Array.isArray(o[k]))o[k]=[]});if(!o.over||typeof o.over!=="object")o.over={};return o}

/* هل في المشروع بطاريات؟ (من أسماء بنود المستند أو تصنيفها بالكتالوج) */
var BAT_RE=/بطار|battery|lifepo|lithium|\bESS\b|kwh|\d\s*ah\b/i;
function hasBattery(devs,cat){return (devs||[]).some(function(d){if(BAT_RE.test(d.n||""))return true;var c=catFind(cat,d.n);return !!(c&&/بطار/.test(c.c||""))})}
function catFind(cat,n){n=String(n||"").trim().toLowerCase();if(!n||!cat)return null;for(var i=0;i<cat.length;i++)if(String(cat[i].n||"").trim().toLowerCase()===n)return cat[i];return null}

/* البنود التلقائية */
function autoLines(wo,ctx){var out=[],dev=ctx.devices||[],bom=ctx.bom||null,s=int(wo.str);
 function add(sec,key,n,q,u,src){out.push({key:key,sec:sec,n:n,q:q,u:u||"عدد",auto:true,src:src||""})}
 // الأجهزة من المستند
 dev.forEach(function(d,i){if(String(d.n||"").trim()&&num(d.q)>0)add("dev","dev:"+i+":"+String(d.n).trim().slice(0,40),String(d.n).trim(),num(d.q),"عدد","doc")});
 // الحديد من التصميم
 if(bom){(bom.steel||[]).forEach(function(r){add("steel","st:"+r.n,r.n+(r.bar?" (قضيب "+r.bar+" م)":""),int(r.bars),"قضيب","sol")});
  if(bom.plates&&int(bom.plates.n))add("steel","st:plates",bom.plates.lbl||"قاعدة",int(bom.plates.n),"عدد","sol");
  if(bom.bolts&&int(bom.bolts.n))add("steel","st:bolts",bom.bolts.lbl||"براغي تثبيت",int(bom.bolts.n),"عدد","sol");}
 add("steel","st:weld1",N.weld1,0,"بكيت");add("steel","st:weld2",N.weld2,0,"بكيت");add("steel","st:spray",N.spray,0,"عدد");
 // اكسسوارات الألواح
 if(bom){if(int(bom.end))add("pacc","pa:end",N.endC,int(bom.end),"عدد","sol");if(int(bom.mid))add("pacc","pa:mid",N.midC,int(bom.mid),"عدد","sol");
  if(int(bom.pbolt))add("pacc","pa:pbolt","براغي تثبيت الألواح M8 مع صامولة",int(bom.pbolt),"عدد","sol")}
 else{add("pacc","pa:end",N.endC,0,"عدد");add("pacc","pa:mid",N.midC,0,"عدد")}
 add("pacc","pa:mid2",N.midC2,0,"عدد");add("pacc","pa:mc4x","وصلة MC4 إضافية (زوج)",0,"زوج");
 // DC لكل سترنق
 if(s>0){var k=wo.kit||{};
  if(k.fh)add("dc","dc:fh",N.fh,s,"عدد","str");
  if(k.fuse)add("dc","dc:fuse",N.fuse(wo.fuse),2*s,"عدد","str");
  if(k.dcb)add("dc","dc:dcb",N.dcb(wo.dcb),s,"عدد","str");
  if(k.spd)add("dc","dc:spd",N.spd,s,"عدد","str");
  if(k.mc4&&int(wo.mc4))add("dc","dc:mc4",N.mc4,s*int(wo.mc4),"زوج","str")}
 if(wo.cond&&num(wo.cond.q)>0)add("dc","dc:cond",N.cond(wo.cond.s),num(wo.cond.q),"لفة");
 if(wo.cable&&wo.cable.on){if(num(wo.cable.red)>0)add("dc","dc:cr",N.cable(wo.cable.s,"أحمر"),num(wo.cable.red),"م");if(num(wo.cable.black)>0)add("dc","dc:cb",N.cable(wo.cable.s,"أسود"),num(wo.cable.black),"م")}
 if(int(wo.dcEarth))add("dc","dc:earth",N.earth,int(wo.dcEarth),"عدد");
 if(wo.dcBox)add("dc","dc:box",wo.dcBox,1,"عدد");
 // AC
 (wo.brk||[]).forEach(function(b,i){if(int(b.q))add("ac","ac:b"+i,N.ac(b.p,b.a),int(b.q),"عدد")});
 (wo.mccb||[]).forEach(function(b,i){if(int(b.q))add("ac","ac:m"+i,N.mccb(b.p,b.a),int(b.q),"عدد")});
 if(wo.co&&wo.co.t!=="none"&&int(wo.co.q))add("ac","ac:co",N.co(wo.co.t,wo.co.p,wo.co.a),int(wo.co.q),"عدد");
 if(wo.acBox)add("ac","ac:box",wo.acBox,1,"عدد");
 if(int(wo.acEarth))add("ac","ac:earth",N.earth,int(wo.acEarth),"عدد");
 if(int(wo.din))add("ac","ac:din",N.din,int(wo.din),"عدد");
 (wo.trunk||[]).forEach(function(t,i){if(num(t.q)>0)add("ac","ac:t"+i,t.t,num(t.q),"م")});
 // البطاريات
 var batOn=wo.bat&&(wo.bat.on==null?hasBattery(dev,ctx.cat):!!wo.bat.on);
 if(batOn){if(int(wo.bat.bus))add("bat","bt:bus",N.bus,int(wo.bat.bus),"عدد");if(int(wo.bat.n))add("bat","bt:cab",N.batCable(wo.bat.s,int(wo.bat.len,125)),int(wo.bat.n),"قطعة")}
 // عامة
 var g=wo.gen||{};if(g.ties&&g.ties.on)add("gen","g:ties",N.ties,num(g.ties.q)||1,"كيس");if(g.sika&&g.sika.on)add("gen","g:sika",N.sika,num(g.sika.q)||1,"عدد");if(g.ptrunk&&g.ptrunk.on)add("gen","g:pt",N.ptrunk,num(g.ptrunk.q)||1,"م");
 (wo.lugs||[]).forEach(function(x,i){if(int(x.q))add("gen","g:l"+i,N.lug(x.s),int(x.q),"عدد")});
 if(wo.slv&&wo.slv.on&&num(wo.slv.q)>0)add("gen","g:slv",N.slv(wo.slv.s),num(wo.slv.q),"م");
 return {lines:out,batOn:batOn}}

/* كل البنود بعد تطبيق التعديلات والأسعار */
function build(wo,ctx){wo=norm(wo);ctx=ctx||{};var a=autoLines(wo,ctx),lines=[];
 a.lines.forEach(function(l){var o=wo.over[l.key]||{};var x=Object.assign({},l);x.q0=l.q;x.n0=l.n;
  if(o.q!=null&&o.q!=="")x.q=num(o.q);if(o.n)x.n=o.n;x.off=!!o.off;x.p=o.p!=null&&o.p!==""?num(o.p):null;x.edited=(o.q!=null&&o.q!==""&&num(o.q)!==l.q)||!!o.n;lines.push(x)});
 wo.extra.forEach(function(e){lines.push({key:"x:"+e.id,id:e.id,sec:e.sec||"gen",n:e.n||"",q:num(e.q),u:e.u||"عدد",p:e.p!=null&&e.p!==""?num(e.p):null,auto:false,off:!!e.off})});
 lines.forEach(function(l){if(l.p==null){var c=catFind(ctx.cat,l.n);l.p=c&&c.p!==""&&c.p!=null?num(c.p):(l.sec==="dev"&&ctx.devices?devPrice(ctx.devices,l):null);l.pSrc=l.p!=null?"cat":""}else l.pSrc="own";
  l.tot=l.p!=null?Math.round(l.p*l.q*100)/100:null;l.use=!l.off&&l.q>0&&String(l.n).trim()!==""&&!(l.sec==="dev"&&wo.devOff)});
 var bySec={};SECS.forEach(function(s){bySec[s[0]]=[]});lines.forEach(function(l){(bySec[l.sec]||bySec.gen).push(l)});
 var total=0,missing=0;lines.forEach(function(l){if(!l.use)return;if(l.tot!=null)total+=l.tot;else missing++});
 return {wo:wo,lines:lines,bySec:bySec,total:Math.round(total*100)/100,missing:missing,batOn:a.batOn}}
function devPrice(devs,l){var m=/^dev:(\d+):/.exec(l.key);if(!m)return null;var d=devs[+m[1]];return d&&d.p!==""&&d.p!=null&&num(d.p)?num(d.p):null}

function fmt(x){var v=Math.round(num(x)*100)/100;return v.toLocaleString("en-US",{maximumFractionDigits:2})}
/* نص للمشاركة (واتساب) — مرتّب ومريح للقراءة: عناوين بخط عريض، رمز لكل قسم، الكميات بخط عريض */
var ICO={dev:"📦",steel:"🔩",pacc:"☀️",dc:"⚡",ac:"🔌",bat:"🔋",gen:"🧰"};
function text(r,o){o=o||{};var t=[],LINE="━━━━━━━━━━━━━━";
 if(r.wo.brand)t.push("*UNIPOWER*");
 t.push("*🧾 طلبية الورشة*");
 if(o.project)t.push("👤 "+o.project+(o.place?" — "+o.place:""));
 if(o.date)t.push("📅 "+o.date);
 var n=0;SECS.forEach(function(s){var ls=r.bySec[s[0]].filter(function(l){return l.use});if(!ls.length)return;
  t.push(LINE);var ex=s[0]==="dc"&&num(r.wo.str)?" _("+num(r.wo.str)+" سترنق)_":"";
  t.push(ICO[s[0]]+" *"+s[1]+"*"+ex);
  ls.forEach(function(l){n++;var q="*"+fmt(l.q)+"*"+(l.u&&l.u!=="عدد"?" "+l.u:"");var line="▫️ "+l.n+" : "+q;
   if(o.prices&&l.p!=null)line+="  ×  "+fmt(l.p)+"  =  "+fmt(l.tot);t.push(line)})});
 t.push(LINE);
 if(o.prices)t.push("💰 *المجموع: "+fmt(r.total)+(o.cur?" "+o.cur:"")+"*"+(r.missing?" _(+"+r.missing+" بند بدون سعر)_":""));
 t.push("_عدد البنود: "+n+"_");
 if(r.wo.note){t.push("");t.push("📝 *ملاحظات:* "+r.wo.note)}
 return t.join("\n")}
/* جدول (Excel) */
function rows(r,prices,o){o=o||{};var out=[];if(r.wo.brand)out.push(["UNIPOWER","","طلبية الورشة"+(o.project?" — "+o.project:"")]);else out.push(["","","طلبية الورشة"+(o.project?" — "+o.project:"")]);out.push([]);
 out.push(["القسم","#","الصنف","الكمية","الوحدة"].concat(prices?["سعر الوحدة","المجموع"]:[]));
 SECS.forEach(function(s){r.bySec[s[0]].filter(function(l){return l.use}).forEach(function(l,i){out.push([s[1],i+1,l.n,l.q,l.u].concat(prices?[l.p==null?"":l.p,l.tot==null?"":l.tot]:[]))})});
 if(prices)out.push(["","","المجموع","","","",r.total]);return out}

/* أصناف الكتالوج الخاصة بالطلبية (تُضاف مرة واحدة حتى تُسعَّر من «إدارة الأصناف») */
function seedItems(){var o=[],C1="ورشة — اكسسوارات DC",C2="ورشة — اكسسوارات AC",C3="ورشة — خزائن وترنكات",C4="ورشة — كوابل وتوصيل",C5="ورشة — حديد وتركيب";
 function a(c,n){o.push({c:c,n:n,p:"",wo:1})}
 a(C1,N.fh);L.fuse.forEach(function(x){a(C1,N.fuse(x))});L.dcb.forEach(function(x){a(C1,N.dcb(x))});a(C1,N.spd);a(C1,N.mc4);a(C1,N.earth);
 L.ac2.forEach(function(x){a(C2,N.ac(2,x))});L.ac4.forEach(function(x){a(C2,N.ac(4,x))});[2,4].forEach(function(p){L.mccb.forEach(function(x){a(C2,N.mccb(p,x))})});
 ["man","auto"].forEach(function(t){[2,4].forEach(function(p){L.co.forEach(function(x){a(C2,N.co(t,p,x))})})});a(C2,N.din);
 L.box.forEach(function(x){a(C3,x)});L.trunk.forEach(function(x){a(C3,x)});a(C3,N.ptrunk);
 L.cond.forEach(function(x){a(C4,N.cond(x))});L.dcCable.forEach(function(s){a(C4,N.cable(s,"أحمر"));a(C4,N.cable(s,"أسود"))});L.lug.forEach(function(x){a(C4,N.lug(x))});L.slv.forEach(function(x){a(C4,N.slv(x))});a(C4,N.bus);
 [N.endC,N.midC,N.midC2,N.weld1,N.weld2,N.spray,N.sika,N.ties].forEach(function(x){a(C5,x)});return o}
function seedCatalog(cat){if(!Array.isArray(cat))return {cat:cat,added:0};if(cat.some(function(x){return x&&x.wo}))return {cat:cat,added:0};
 var have={};cat.forEach(function(x){if(x&&x.n)have[String(x.n).trim().toLowerCase()]=1});var add=seedItems().filter(function(x){return !have[x.n.toLowerCase()]});
 if(!add.length&&cat.length){cat[0].wo=1}return {cat:cat.concat(add),added:add.length}}

var API={SECS:SECS,L:L,N:N,defaults:defaults,norm:norm,build:build,autoLines:autoLines,text:text,rows:rows,fmt:fmt,num:num,rid:rid,hasBattery:hasBattery,seedCatalog:seedCatalog,seedItems:seedItems,catFind:catFind};
if(typeof module!=="undefined"&&module.exports)module.exports=API;else root.WorkshopCore=API;
})(typeof window!=="undefined"?window:this);
