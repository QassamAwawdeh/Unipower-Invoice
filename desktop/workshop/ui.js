/* UniPower — طلبية الورشة: تبويب داخل المشروع
   الأجهزة من مستند المشروع، والحديد والمرابط من تصميم المنصة، والباقي من الإعدادات أو يدوياً.
   تُحفظ في المشروع (p.wo) وتتزامن معه. تصدير: PDF، نص واتساب، Excel. */
(function(){
"use strict";
var WC=window.WorkshopCore,L=WC.L;
function U(){return window.UNI}
function can(p){var x=window.PermissionService;return x&&x.can?x.can(p):true}
function H(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function ic(n){return window.uIcon?window.uIcon(n,"sm"):""}
function toast(m,k,ms){if(window.uiToast)window.uiToast(m,k,ms)}
function num(x){return WC.num(x)}
function fm(x){return WC.fmt(x)}
var canPrice=function(){return can("invoices.view")};
var canEdit=function(){return can("projects.edit")||can("project.create")||can("invoices.edit")||true};

var S={pid:null,ctx:null,r:null,saveT:null,st:"saved",docCache:{},seeded:false};
function proj(){var u=U();return S.pid&&u?u.getP(S.pid):null}
function wo(){var p=proj();if(!p)return null;if(!p.wo||!p.wo.v)p.wo=WC.norm(p.wo);return p.wo}

/* ---------- البيانات ---------- */
async function loadCtx(p){var u=U(),all=await u.allDocs(),docs=u.docsOf(p.id,all).filter(function(d){return d.t==="inv"||d.t==="qt"});
 docs.sort(function(a,b){return String(b.date||"").localeCompare(String(a.date||""))});
 var sols=u.solOf(p.id,await u.solarProjects());
 var w=wo();
 if(w.doc==null){var pick=docs.filter(function(d){return d.t==="inv"})[0]||docs[0];w.doc=pick?pick.id:"";}
 if(w.sol==null){w.sol=sols[0]?sols[0].id:"";}
 var devices=[],doc=docs.filter(function(d){return d.id===w.doc})[0]||null;
 if(doc){var c=S.docCache[doc.id];if(!c){try{var j=await window.store.load(doc.id);c=S.docCache[doc.id]=(j&&j.data&&j.data.items||[]).map(function(it){return {n:it.n,q:it.q,p:it.p}})}catch(e){c=[]}}devices=c}
 var sol=sols.filter(function(x){return x.id===w.sol})[0]||null;
 return {docs:docs,sols:sols,doc:doc,sol:sol,devices:devices,bom:sol&&sol.bom||null,cat:u.catGet()||[]}}
async function seed(){if(S.seeded)return;S.seeded=true;if(!(can("invoices.edit")||can("settings.manage")))return;var u=U(),cat=u.catGet();if(!Array.isArray(cat))return;
 var r=WC.seedCatalog(cat.slice());if(r.added){await u.catPut(r.cat);if(window.UniSync)window.UniSync.soon()}}

/* ---------- الحفظ ---------- */
function save(){var w=wo();if(!w)return;w.at=Date.now();setSt("saving");clearTimeout(S.saveT);S.saveT=setTimeout(async function(){try{await U().prSaveQuiet();setSt("saved")}catch(e){setSt("err")}},450)}
function setSt(s){S.st=s;var e=document.querySelector("#wo-host .wo-st");if(e){e.textContent=s==="saving"?"جارٍ الحفظ…":s==="err"?"تعذّر الحفظ":"محفوظ في المشروع ✓";e.className="wo-st "+s}}

/* ---------- العرض ---------- */
function opt(v,t,cur){return '<option value="'+H(v)+'"'+(String(v)===String(cur)?" selected":"")+'>'+H(t)+'</option>'}
function sel(path,list,cur,lab,fmtf){return '<label class="wo-f"><span>'+lab+'</span><select data-w="'+path+'">'+list.map(function(x){return Array.isArray(x)?opt(x[0],x[1],cur):opt(x,fmtf?fmtf(x):x,cur)}).join("")+'</select></label>'}
function inp(path,val,lab,o){o=o||{};return '<label class="wo-f'+(o.cls?" "+o.cls:"")+'"><span>'+lab+'</span><input data-w="'+path+'" type="number" inputmode="'+(o.dec?"decimal":"numeric")+'" min="0" step="'+(o.dec?"any":"1")+'" value="'+H(val)+'"'+(o.ph?' placeholder="'+H(o.ph)+'"':"")+'></label>'}
function chk(path,on,lab){return '<label class="wo-c"><input type="checkbox" data-w="'+path+'"'+(on?" checked":"")+'><span>'+lab+'</span></label>'}
function boxes(){return [["","بدون"]].concat(L.box.map(function(x){return [x,x]}))}
function amps(p){return +p===4?L.ac4:L.ac2}
var SRC={doc:"من المستند",sol:"من التصميم",str:"حسب السترنقات"};

function lineHtml(l,pr){var k=H(l.key);
 return '<div class="wo-ln'+(l.off?" off":"")+(l.auto?" auto":"")+(!(l.q>0)?" zero":"")+'" data-k="'+k+'">'
  +'<label class="wo-ck" title="تضمين بالطلبية"><input type="checkbox" data-l="use"'+(l.off?"":" checked")+' aria-label="تضمين"></label>'
  +'<div class="wo-nm">'+(l.auto?'<textarea class="wo-nt" data-l="n" rows="1" aria-label="الصنف">'+H(l.n)+'</textarea>':'<input data-l="n" value="'+H(l.n)+'" list="catdl" aria-label="الصنف" placeholder="اسم الصنف">')+(l.auto&&l.src?'<small>'+ic("sparkles")+SRC[l.src]+(l.edited?" — معدّل":"")+'</small>':'')+'</div>'
  +'<label class="wo-qq"><span>الكمية</span><input data-l="q" type="number" inputmode="decimal" min="0" step="any" value="'+H(l.q===0&&!l.edited?"":l.q)+'" placeholder="0" aria-label="الكمية"></label>'
  +'<span class="wo-u">'+H(l.u)+'</span>'
  +(pr?'<label class="wo-pp"><span>السعر</span><input data-l="p" type="number" inputmode="decimal" min="0" step="any" value="'+(l.pSrc==="own"?H(l.p):"")+'" placeholder="'+(l.pSrc==="cat"?H(fm(l.p)):"السعر")+'" aria-label="سعر الوحدة"></label><b class="wo-t">'+(l.tot!=null&&l.use?fm(l.tot):"—")+'</b>':'')
  +(l.auto?(l.edited||l.pSrc==="own"?'<button type="button" class="wo-x" data-l="reset" title="رجوع للقيمة التلقائية" aria-label="رجوع للقيمة التلقائية">'+ic("undo-2")+'</button>':'<span class="wo-x"></span>'):'<button type="button" class="wo-x" data-l="del" title="حذف" aria-label="حذف البند">'+ic("trash-2")+'</button>')
  +'</div>'}
function grow(root){(root||document).querySelectorAll("#wo-host textarea.wo-nt").forEach(function(t){t.style.height="0px";t.style.height=Math.max(42,t.scrollHeight+2)+"px"})}
function rowsOf(arr,fn){return (wo()[arr]||[]).map(fn).join("")}
function secOpts(sec,c){var w=wo(),h="";
 if(sec==="dev"){h+=c.doc?'<p class="wo-note">'+ic("file-text")+'البنود من '+H(U().TL[c.doc.t]||"")+' رقم <b>'+H(c.doc.no||"")+'</b>. غيّر المستند من الأعلى.</p>':'<p class="wo-note">'+(c.docs.length?"اختر مستنداً من الأعلى لتُسحب الأجهزة تلقائياً، أو أضفها يدوياً.":"لا يوجد عرض سعر أو فاتورة بالمشروع — أضف الأجهزة يدوياً.")+'</p>'}
 if(sec==="steel"){if(!c.sol)h+='<p class="wo-note">'+(c.sols.length?"اختر تصميم المنصة من الأعلى.":"لا يوجد تصميم منصة بالمشروع — أضف الحديد يدوياً.")+'</p>';
  else if(!c.bom)h+='<p class="wo-note warn">التصميم «'+H(c.sol.name||"")+'» محفوظ بنسخة قديمة. افتحه مرة ليُحسب الحديد تلقائياً. <button type="button" data-woa="opensol">'+ic("solar-panel")+'فتح التصميم</button></p>';
  else h+='<p class="wo-note">'+ic("solar-panel")+'من تصميم «'+H(c.sol.name||"")+'»: '+H(c.bom.n)+' لوح، '+H(fm(c.bom.kw))+' كيلوواط. البراغي والقواعد بتقدر تعدّل عددها.</p>'}
 if(sec==="pacc"&&c.bom&&c.bom.mount!=="clamp")h+='<p class="wo-note">التصميم مثبّت ببراغي الإطار بدل المرابط — أضف المرابط يدوياً إذا لزم.</p>';
 if(sec==="dc"){h+='<div class="wo-g">'+inp("str",w.str||"","عدد السترنقات",{cls:"big",ph:"0"})+sel("fuse",L.fuse,w.fuse,"تيار الفيوز",function(x){return x+"A"})+sel("dcb",L.dcb,w.dcb,"قاطع DC",function(x){return x+"A"})+inp("mc4",w.mc4,"MC4 لكل سترنق (زوج)")+'</div>'
   +'<div class="wo-cks"><span>مع كل سترنق:</span>'+chk("kit.fh",w.kit.fh,"بيت فيوز مجوز")+chk("kit.fuse",w.kit.fuse,"2 فيوز")+chk("kit.dcb",w.kit.dcb,"قاطع DC")+chk("kit.spd",w.kit.spd,"مانعة صواعق")+chk("kit.mc4",w.kit.mc4,"وصلات MC4")+'</div>'
   +'<div class="wo-g">'+sel("cond.s",L.cond,w.cond.s,"الشرشور",function(x){return x+" مم"})+inp("cond.q",w.cond.q,"عدد اللفات",{dec:true})+inp("dcEarth",w.dcEarth,"هولدر أرضي")+sel("dcBox",boxes(),w.dcBox,"خزانة DC")+'</div>'
   +'<div class="wo-g">'+chk("cable.on",w.cable.on,"إضافة كيبل DC")+(w.cable.on?sel("cable.s",L.dcCable,w.cable.s,"مقطع الكيبل",function(x){return x+" مم"})+inp("cable.red",w.cable.red||"","أحمر (متر)",{dec:true,ph:"0"})+inp("cable.black",w.cable.black||"","أسود (متر)",{dec:true,ph:"0"}):"")+'</div>'}
 if(sec==="ac"){
  h+='<div class="wo-sub"><b>القواطع</b>'+rowsOf("brk",function(b,i){return '<div class="wo-row">'+sel("brk."+i+".p",[[2,"2 بول"],[4,"4 بول"]],b.p,"البول")+sel("brk."+i+".a",amps(b.p),b.a,"التيار",function(x){return x+"A"})+inp("brk."+i+".q",b.q,"العدد")+'<button type="button" class="wo-x" data-woa="delrow" data-arr="brk" data-i="'+i+'" aria-label="حذف القاطع">'+ic("trash-2")+'</button></div>'})+'<button type="button" class="wo-add" data-woa="addrow" data-arr="brk">'+ic("plus")+'قاطع</button></div>';
  h+='<div class="wo-sub"><b>قواطع MCCB</b>'+rowsOf("mccb",function(b,i){return '<div class="wo-row">'+sel("mccb."+i+".p",[[2,"2 بول"],[4,"4 بول"]],b.p,"البول")+sel("mccb."+i+".a",L.mccb,b.a,"التيار",function(x){return x+"A"})+inp("mccb."+i+".q",b.q,"العدد")+'<button type="button" class="wo-x" data-woa="delrow" data-arr="mccb" data-i="'+i+'" aria-label="حذف">'+ic("trash-2")+'</button></div>'})+'<button type="button" class="wo-add" data-woa="addrow" data-arr="mccb">'+ic("plus")+'MCCB</button></div>';
  h+='<div class="wo-sub"><b>القلاب</b><div class="wo-row">'+sel("co.t",[["none","بدون"],["man","يدوي"],["auto","أوتوماتيك"]],w.co.t,"النوع")+(w.co.t!=="none"?sel("co.p",[[2,"2 بول"],[4,"4 بول"]],w.co.p,"البول")+sel("co.a",L.co,w.co.a,"التيار",function(x){return x+"A"})+inp("co.q",w.co.q,"العدد"):"")+'</div></div>';
  h+='<div class="wo-g">'+sel("acBox",boxes(),w.acBox,"خزانة AC")+inp("acEarth",w.acEarth,"هولدر أرضي")+inp("din",w.din,"جسر أمقا")+'</div>';
  h+='<div class="wo-sub"><b>الترنكات والسلال</b>'+rowsOf("trunk",function(t,i){return '<div class="wo-row">'+sel("trunk."+i+".t",L.trunk,t.t,"النوع")+inp("trunk."+i+".q",t.q,"الطول (متر)",{dec:true})+'<button type="button" class="wo-x" data-woa="delrow" data-arr="trunk" data-i="'+i+'" aria-label="حذف">'+ic("trash-2")+'</button></div>'})+'<button type="button" class="wo-add" data-woa="addrow" data-arr="trunk">'+ic("plus")+'ترنك</button></div>'}
 if(sec==="bat"){var auto=w.bat.on==null;h+='<div class="wo-g">'+sel("bat.on",[["auto","تلقائي ("+(WC.hasBattery(c.devices,c.cat)?"في المشروع بطاريات":"ما في بطاريات")+")"],["on","مضاف"],["off","بدون"]],auto?"auto":(w.bat.on?"on":"off"),"قسم البطاريات")+'</div>';
  if(S.r.batOn)h+='<div class="wo-g">'+inp("bat.bus",w.bat.bus,"باسبار 12 خزق")+sel("bat.s",L.batCable,w.bat.s,"مقطع الكيبل",function(x){return x+" مم"})+inp("bat.n",w.bat.n,"عدد القطع")+inp("bat.len",w.bat.len,"طول القطعة (سم)")+'</div>'}
 if(sec==="gen"){var g=w.gen;h+='<div class="wo-g">'+chk("gen.ties.on",g.ties.on,"مرابط بلاستك")+(g.ties.on?inp("gen.ties.q",g.ties.q,"كم كيس"):"")+chk("gen.sika.on",g.sika.on,"سيكا")+(g.sika.on?inp("gen.sika.q",g.sika.q,"العدد"):"")+chk("gen.ptrunk.on",g.ptrunk.on,"ترنك بلاستك")+(g.ptrunk.on?inp("gen.ptrunk.q",g.ptrunk.q,"متر",{dec:true}):"")+'</div>';
  h+='<div class="wo-sub"><b>كيبل شوز</b>'+rowsOf("lugs",function(x,i){return '<div class="wo-row">'+sel("lugs."+i+".s",L.lug,x.s,"المقاس",function(v){return v+" مم"})+inp("lugs."+i+".q",x.q,"العدد")+'<button type="button" class="wo-x" data-woa="delrow" data-arr="lugs" data-i="'+i+'" aria-label="حذف">'+ic("trash-2")+'</button></div>'})+'<button type="button" class="wo-add" data-woa="addrow" data-arr="lugs">'+ic("plus")+'كيبل شوز</button></div>';
  h+='<div class="wo-g">'+chk("slv.on",w.slv.on,"سليف")+(w.slv.on?sel("slv.s",L.slv,w.slv.s,"المقاس",function(v){return v+" مم"})+inp("slv.q",w.slv.q||"","الطول (متر)",{dec:true,ph:"0"}):"")+'</div>'}
 return h}

function html(){var p=proj(),w=wo(),c=S.ctx,r=S.r,pr=w.prices&&canPrice();
 var h='<div class="card wo-bar"><div class="wo-hd"><div><b>طلبية الورشة</b><small>البنود التلقائية من المشروع، وبتقدر تعدّل أي كمية أو تضيف يدوي.</small></div><span class="wo-st '+S.st+'">'+(S.st==="saving"?"جارٍ الحفظ…":"محفوظ في المشروع ✓")+'</span></div>'
  +'<div class="wo-g">'+(w.devOff?'':sel("doc",[["","بدون"]].concat(c.docs.map(function(d){return [d.id,(U().TL[d.t]||"")+" "+(d.no||"")+(d.date?" — "+d.date:"")]})),w.doc,"الأجهزة من"))
  +sel("sol",[["","بدون"]].concat(c.sols.map(function(x){return [x.id,(x.name||"منصة")+(x.n?" — "+x.n+" لوح":"")]})),w.sol,"الحديد والمرابط من")
  +'<label class="wo-c wo-main"><input type="checkbox" data-w="brand"'+(w.brand?" checked":"")+'><span>'+ic("building-2")+'باسم الشركة</span></label>'
  +'<label class="wo-c wo-main"><input type="checkbox" data-w="devOff"'+(w.devOff?" checked":"")+'><span>'+ic("package")+'اكسسوارات فقط (بدون الأجهزة)</span></label>'
  +(canPrice()?'<label class="wo-c wo-main"><input type="checkbox" data-w="prices"'+(w.prices?" checked":"")+'><span>'+ic("banknote")+'إظهار الأسعار</span></label>':'')+'</div>'
  +'<div class="wo-acts"><button type="button" class="pri" data-woa="pdf">'+ic("download")+'PDF</button><button type="button" data-woa="wa">'+ic("message-square")+'واتساب</button><button type="button" data-woa="xls">'+ic("file-spreadsheet")+'Excel</button><span class="sp"></span><button type="button" data-woa="reset">'+ic("undo-2")+'إعادة الضبط</button></div></div>';
 WC.SECS.forEach(function(s){var ls=r.bySec[s[0]],n=ls.filter(function(l){return l.use}).length;
  if(s[0]==="dev"&&w.devOff){h+='<section class="card wo-sec wo-min" data-sec="dev"><h3>'+H(s[1])+' <small>مستثناة</small></h3><p class="wo-note">الطلبية للاكسسوارات فقط. لإضافة الأجهزة شيل الصح عن «اكسسوارات فقط» بالأعلى.</p></section>';return}
  if(s[0]==="bat"&&!r.batOn&&!ls.length){h+='<section class="card wo-sec wo-min" data-sec="bat"><h3>'+H(s[1])+'</h3>'+secOpts("bat",c)+'</section>';return}
  var st=0;ls.forEach(function(l){if(l.use&&l.tot!=null)st+=l.tot});
  h+='<section class="card wo-sec" data-sec="'+s[0]+'"><h3>'+H(s[1])+' <small>'+n+' بند'+(pr&&st?' — '+fm(st):'')+'</small></h3>'+secOpts(s[0],c)
   +'<div class="wo-lines'+(pr?" pr":"")+'">'+ls.map(function(l){return lineHtml(l,pr)}).join("")+'</div>'
   +'<button type="button" class="wo-add" data-woa="add" data-sec="'+s[0]+'">'+ic("plus")+'صنف يدوي</button></section>'});
 h+='<section class="card wo-sec"><h3>ملاحظات</h3><textarea data-w="note" rows="2" placeholder="ملاحظات للورشة (تظهر بالطلبية)">'+H(w.note)+'</textarea></section>';
 if(pr)h+='<div class="wo-tot card"><span>المجموع</span><b>'+fm(r.total)+' '+H(p.cur||"")+'</b>'+(r.missing?'<small>'+r.missing+' بند بدون سعر</small>':'')+'</div>';
 return h}

async function render(pid){var host=document.getElementById("wo-host");if(!host)return;S.pid=pid||host.getAttribute("data-pid");var p=proj();if(!p){host.innerHTML="";return}
 await seed();S.ctx=await loadCtx(p);compute();host=document.getElementById("wo-host");if(!host)return;
 var y=window.scrollY;host.innerHTML=html();if(window.uIconsHydrate)window.uIconsHydrate(host);grow(host);window.scrollTo(0,y)}
function compute(){try{S.ctx.cat=U().catGet()||[]}catch(e){}S.r=WC.build(wo(),S.ctx);var p=proj();if(p)p.wo=S.r.wo;return S.r}
function rerender(){var host=document.getElementById("wo-host");if(!host)return;compute();var y=window.scrollY,f=focusInfo();host.innerHTML=html();grow(host);window.scrollTo(0,y);refocus(f)}
function rerenderIfNeeded(){compute();var host=document.getElementById("wo-host");if(!host)return;var dom=[].map.call(host.querySelectorAll(".wo-ln"),function(e){return e.getAttribute("data-k")}).join("|"),now=S.r.lines.map(function(l){return l.key}).join("|");if(dom!==now||!!host.querySelector('[data-sec="bat"] .wo-lines')!==S.r.batOn)rerender();else soft()}
function soft(){compute();var host=document.getElementById("wo-host");if(!host)return;var pr=wo().prices&&canPrice();
 S.r.lines.forEach(function(l){var el=host.querySelector('.wo-ln[data-k="'+CSS.escape(l.key)+'"]');if(!el)return;el.classList.toggle("off",!!l.off);el.classList.toggle("zero",!(l.q>0));var t=el.querySelector(".wo-t");if(t)t.textContent=l.tot!=null&&l.use?fm(l.tot):"—"});
 host.querySelectorAll(".wo-sec[data-sec]").forEach(function(s){var ls=S.r.bySec[s.getAttribute("data-sec")]||[],n=ls.filter(function(l){return l.use}).length,st=0;ls.forEach(function(l){if(l.use&&l.tot!=null)st+=l.tot});var sm=s.querySelector("h3 small");if(sm)sm.textContent=n+" بند"+(pr&&st?" — "+fm(st):"")});
 var tt=host.querySelector(".wo-tot b");if(tt)tt.textContent=fm(S.r.total)+" "+(proj().cur||"");var ms=host.querySelector(".wo-tot small");if(ms)ms.textContent=S.r.missing?S.r.missing+" بند بدون سعر":""}

/* ---------- التعديل ---------- */
function setPath(o,path,v){var ks=path.split("."),x=o;for(var i=0;i<ks.length-1;i++){x=x[ks[i]]}x[ks[ks.length-1]]=v}
function getPath(o,path){return path.split(".").reduce(function(x,k){return x==null?x:x[k]},o)}
function valOf(el){if(el.type==="checkbox")return el.checked;var v=el.value;if(el.type==="number")return v===""?"":num(v);var pth=el.getAttribute("data-w");if(/^-?\d+(\.\d+)?$/.test(v)&&el.tagName==="SELECT"&&!/\.s$|^(doc|sol)$/.test(pth))return +v;return v}
function onW(el,live){var w=wo(),path=el.getAttribute("data-w"),v=valOf(el);
 if(path==="bat.on"){w.bat.on=v==="auto"?null:v==="on";save();rerender();return}
 if(path==="doc"){Object.keys(w.over).forEach(function(k){if(k.indexOf("dev:")===0)delete w.over[k]});w.doc=v;save();render(S.pid);return}
 if(path==="sol"){w.sol=v;save();render(S.pid);return}
 setPath(w,path,v);
 var m=/^(brk|mccb)\.(\d+)\.p$/.exec(path);if(m&&m[1]==="brk"){var b=w.brk[+m[2]];if(amps(b.p).indexOf(+b.a)<0)b.a=amps(b.p)[amps(b.p).length-1]}
 save();if(live&&(el.type==="number"||el.tagName==="TEXTAREA")){soft();return}rerender()}
function lineOf(el){var row=el.closest(".wo-ln");if(!row)return null;var k=row.getAttribute("data-k");return S.r.lines.filter(function(l){return l.key===k})[0]||null}
function onL(el,live){var l=lineOf(el);if(!l)return;var w=wo(),f=el.getAttribute("data-l");
 if(f==="del"){w.extra=w.extra.filter(function(e){return e.id!==l.id});save();rerender();return}
 if(f==="reset"){delete w.over[l.key];save();rerender();return}
 if(l.auto){var o=w.over[l.key]||(w.over[l.key]={});
  if(f==="use")o.off=!el.checked;else if(f==="q")o.q=el.value===""?"":num(el.value);else if(f==="p")o.p=el.value===""?"":num(el.value);else if(f==="n")o.n=el.value.trim()&&el.value.trim()!==l.n0?el.value:"";
  Object.keys(o).forEach(function(k){if(o[k]===""||o[k]===false||o[k]==null)delete o[k]});if(!Object.keys(o).length)delete w.over[l.key]}
 else{var e=w.extra.filter(function(x){return x.id===l.id})[0];if(!e)return;if(f==="use")e.off=!el.checked;else if(f==="q")e.q=el.value===""?0:num(el.value);else if(f==="p")e.p=el.value===""?"":num(el.value);else if(f==="n")e.n=el.value}
 save();if(live){soft();return}if(f==="use"||f==="n")rerender();else soft()}
var ROWDEF={brk:function(){return {p:2,a:63,q:1}},mccb:function(){return {p:4,a:160,q:1}},trunk:function(){return {t:L.trunk[0],q:4}},lugs:function(){return {s:"50",q:4}}};
var ROWKEY={brk:"ac:b",mccb:"ac:m",trunk:"ac:t",lugs:"g:l"};
async function onA(el){var a=el.getAttribute("data-woa"),w=wo(),p=proj();
 if(a==="add"){var id=WC.rid();w.extra.push({id:id,sec:el.getAttribute("data-sec"),n:"",q:1,u:"عدد",p:""});save();rerender();var t=document.querySelector('#wo-host .wo-ln[data-k="x:'+id+'"] [data-l="n"]');if(t){t.focus();try{t.scrollIntoView({block:"center"})}catch(e){}}return}
 if(a==="addrow"){var arr=el.getAttribute("data-arr");w[arr].push(ROWDEF[arr]());save();rerender();return}
 if(a==="delrow"){var arr2=el.getAttribute("data-arr"),i=+el.getAttribute("data-i");w[arr2].splice(i,1);Object.keys(w.over).forEach(function(k){if(k.indexOf(ROWKEY[arr2])===0)delete w.over[k]});save();rerender();return}
 if(a==="reset"){if(!(window.uiConfirm?await window.uiConfirm("إرجاع طلبية الورشة للقيم التلقائية؟ ستُحذف التعديلات والبنود اليدوية."):true))return;var keep={doc:w.doc,sol:w.sol,prices:w.prices};p.wo=Object.assign(WC.defaults(),keep);save();rerender();toast("رجعت الطلبية للقيم التلقائية","ok");return}
 if(a==="opensol"){var u=U();if(S.ctx.sol&&u.solarCmd){if(u.setCur)u.setCur(S.pid);u.showView("s");if(u.solarCtx)u.solarCtx();u.solarCmd({op:"open",id:S.ctx.sol.id})}return}
 if(a==="pdf")return exportPdf(el);if(a==="wa")return shareText();if(a==="xls")return exportXls(el)}

/* ---------- التصدير ---------- */
function fname(){var p=proj();return ("طلبية_ورشة_"+String(p&&p.name||"مشروع")).replace(/[^\p{L}\p{N}_ -]+/gu,"").replace(/\s+/g,"_").slice(0,60)}
function today(){return U().todayStr?U().todayStr():new Date().toISOString().slice(0,10)}
function paper(){var p=proj(),r=S.r,c=S.ctx,pr=r.wo.prices&&canPrice(),cur=H(p.cur||"");
 var h='<div class="wo-paper"><div class="wo-ph"><div><h1>طلبية ورشة</h1><div class="wo-pm">'+H(p.name||"")+(p.place?' — '+H(p.place):'')+(p.phone?' — <span dir="ltr">'+H(p.phone)+'</span>':'')+'</div></div><div class="wo-pl">'+(r.wo.brand?'<b>UNIPOWER</b>':'')+'<span>'+H(today())+'</span></div></div>';
 var info=[];if(c.doc&&!r.wo.devOff)info.push((U().TL[c.doc.t]||"")+" "+(c.doc.no||""));if(c.bom)info.push(c.bom.n+" لوح — "+fm(c.bom.kw)+" كيلوواط");if(num(r.wo.str))info.push(num(r.wo.str)+" سترنق");
 if(info.length)h+='<div class="wo-pi">'+info.map(function(x){return '<bdi>'+H(x)+'</bdi>'}).join(" · ")+'</div>';
 WC.SECS.forEach(function(s){var ls=r.bySec[s[0]].filter(function(l){return l.use});if(!ls.length)return;
  h+='<table><thead><tr><th colspan="'+(pr?6:4)+'" class="wo-psec">'+H(s[1])+'</th></tr><tr><th class="c">#</th><th>الصنف</th><th class="c">الكمية</th><th class="c">الوحدة</th>'+(pr?'<th class="c">السعر</th><th class="c">المجموع</th>':'')+'</tr></thead><tbody>'
   +ls.map(function(l,i){return '<tr><td class="c">'+(i+1)+'</td><td>'+H(l.n)+'</td><td class="c"><b>'+fm(l.q)+'</b></td><td class="c">'+H(l.u)+'</td>'+(pr?'<td class="c">'+(l.p!=null?fm(l.p):"—")+'</td><td class="c">'+(l.tot!=null?fm(l.tot):"—")+'</td>':'')+'</tr>'}).join("")+'</tbody></table>'});
 if(pr)h+='<table class="wo-ptot"><tbody><tr><td>المجموع</td><td><b>'+fm(r.total)+' '+cur+'</b>'+(r.missing?' <small>('+r.missing+' بند بدون سعر)</small>':'')+'</td></tr></tbody></table>';
 if(r.wo.note)h+='<table class="wo-pnote"><tbody><tr><td><b>ملاحظات:</b> '+H(r.wo.note)+'</td></tr></tbody></table>';
 return h+'</div>'}
function empty(){if(!S.r.lines.some(function(l){return l.use})){toast("الطلبية فاضية — أضف بنود أولاً","warn");return true}return false}
async function busy(el,fn){if(el.disabled)return;el.disabled=true;try{await fn()}catch(e){console.error(e);toast("تعذّر التصدير: "+(e&&e.message||e),"err",6000)}finally{el.disabled=false}}
async function exportPdf(el){if(empty())return;await busy(el,async function(){var host=document.createElement("div");host.className="wo-phost";host.innerHTML=paper();document.body.appendChild(host);
 try{if(document.fonts&&document.fonts.ready)await document.fonts.ready;var blob=await U().makePdf([host.firstChild]);await U().deliver(blob,fname()+".pdf");toast("تم تجهيز PDF الطلبية","ok")}finally{host.remove();try{U().fit()}catch(e){}}})}
async function exportXls(el){if(empty())return;await busy(el,async function(){var X=await xlsx();var ws=X.utils.aoa_to_sheet(WC.rows(S.r,S.r.wo.prices&&canPrice(),{project:proj().name}));ws["!cols"]=[{wch:18},{wch:4},{wch:44},{wch:9},{wch:8},{wch:11},{wch:12}];
 var wb=X.utils.book_new();wb.Workbook={Views:[{RTL:true}]};X.utils.book_append_sheet(wb,ws,"طلبية الورشة");var out=X.write(wb,{bookType:"xlsx",type:"array"});
 await U().deliver(new Blob([out],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),fname()+".xlsx");toast("تم تجهيز ملف Excel","ok")})}
var _xl=null;function xlsx(){if(window.XLSX)return Promise.resolve(window.XLSX);if(_xl)return _xl;_xl=new Promise(function(res,rej){var s=document.createElement("script");s.src="solar/lib/xlsx.full.min.js";s.onload=function(){res(window.XLSX)};s.onerror=function(){_xl=null;rej(new Error("مكتبة Excel غير متوفرة"))};document.head.appendChild(s)});return _xl}
async function shareText(){if(empty())return;var p=proj(),t=WC.text(S.r,{project:p.name,place:p.place,date:today(),prices:S.r.wo.prices&&canPrice(),cur:p.cur});
 var C=window.Capacitor;if(C&&C.isNativePlatform&&C.isNativePlatform()&&C.Plugins&&C.Plugins.Share){try{await C.Plugins.Share.share({title:"طلبية الورشة",text:t,dialogTitle:"إرسال الطلبية"})}catch(e){}return}
 var copied=false;try{await navigator.clipboard.writeText(t);copied=true}catch(e){}
 if(t.length<=1500&&window.store&&window.store.claimWa){window.store.claimWa("",t);toast(copied?"فتحت واتساب — والطلبية منسوخة كمان":"فتحت واتساب","ok");return}
 if(t.length<=1800&&!(window.store&&window.store.claimWa)){try{window.open("https://wa.me/?text="+encodeURIComponent(t),"_blank")}catch(e){}}
 toast(copied?"نسخت الطلبية — الصقها بواتساب":"تعذّر النسخ","ok",5000)}

/* ---------- الربط ---------- */
document.addEventListener("input",function(e){var t=e.target;if(!t.closest||!t.closest("#wo-host"))return;if(t.classList.contains("wo-nt"))grow();if(t.hasAttribute("data-l")&&t.type!=="checkbox")onL(t,true);else if(t.hasAttribute("data-w")&&(t.type==="number"||t.tagName==="TEXTAREA"))onW(t,true)});
document.addEventListener("change",function(e){var t=e.target;if(!t.closest||!t.closest("#wo-host"))return;if(t.hasAttribute("data-l"))onL(t,false);else if(t.hasAttribute("data-w")){if(t.type==="number"||t.tagName==="TEXTAREA"){var p=t.getAttribute("data-w");if(t.tagName!=="TEXTAREA")rerenderIfNeeded();return}onW(t,false)}});
document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("#wo-host [data-woa],#wo-host button[data-l]");if(!b)return;e.preventDefault();if(b.hasAttribute("data-woa"))onA(b);else onL(b,false)});

function projectTabs(){return [["wo","طلبية الورشة"]]}
function focusInfo(){var ae=document.activeElement;if(!ae||!ae.closest||!ae.closest("#wo-host"))return null;var row=ae.closest(".wo-ln");return {key:row?row.getAttribute("data-k"):null,fld:ae.getAttribute("data-l")||ae.getAttribute("data-w")}}
function refocus(f){var host=document.getElementById("wo-host");if(!f||!f.fld||!host)return;var t=f.key?host.querySelector('.wo-ln[data-k="'+CSS.escape(f.key)+'"] [data-l="'+f.fld+'"]'):host.querySelector('[data-w="'+CSS.escape(f.fld)+'"]');if(t&&t.focus){try{t.focus({preventScroll:true})}catch(e){}}}
function projectTab(p){S.pid=p.id;var f=focusInfo();setTimeout(function(){render(p.id).then(function(){refocus(f)})},0);return '<div class="wo" id="wo-host" data-pid="'+H(p.id)+'"><div class="card wo-load">جارٍ تجهيز الطلبية…</div></div>'}
window.uiWorkshop={projectTabs:projectTabs,projectTab:projectTab,render:render,state:S,_paper:paper};
})();
