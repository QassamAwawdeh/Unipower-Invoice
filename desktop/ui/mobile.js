/* =====================================================================
   UniPower 2.3 — سلوك الهاتف (Mobile Experience)
   - مقاسات الشاشة الفعلية: ارتفاع الهيدر، visualViewport، لوحة المفاتيح
   - زر الرجوع في أندرويد: مدير مركزي واحد بترتيب أولوية ثابت
   - قفل تمرير الخلفية أثناء النوافذ + منع إغلاق نموذج معدّل بالخطأ
   - تبويبا «إدخال البيانات / معاينة المستند» في المحررات
   - قائمة «⋮ المزيد» لأشرطة إجراءات المحرر (تستدعي الأزرار الأصلية نفسها)
   - تسميات حقول البنود والدفعات + إجمالي البند (عرض فقط)
   - تسميات أعمدة الجداول لعرضها كبطاقات على الهاتف
   لا يغيّر أي حساب أو بيانات أو صلاحية: كل الإجراءات تمر عبر أزرار البرنامج الأصلية.
   ===================================================================== */
(function(){
"use strict";
if(window.UniMobile)return;
var D=document,root=D.documentElement;
function $(id){return D.getElementById(id)}
function ic(n,c){return window.uIcon?window.uIcon(n,c||"sm"):""}
function shown(el){if(!el||el.hidden)return false;if(el.closest&&el.closest("[hidden]"))return false;return !!el.getClientRects().length&&getComputedStyle(el).visibility!=="hidden"}
function editable(el){return !!el&&el.nodeType===1&&(el.tagName==="TEXTAREA"||el.isContentEditable||(el.tagName==="INPUT"&&!/^(button|submit|reset|checkbox|radio|range|color|file|image|hidden)$/i.test(el.type))||el.tagName==="SELECT")}
var MQ={phone:matchMedia("(max-width:760px)"),onecol:matchMedia("(max-width:900px)")};
function raf(fn){var p=false;return function(){if(p)return;p=true;requestAnimationFrame(function(){p=false;fn()})}}
function toast(m,k,ms){if(window.uiToast)window.uiToast(m,k||"info",ms)}

/* ---------- 1) المقاسات الفعلية ---------- */
var base={p:0,l:0},kbOpen=false;
function orient(){return innerWidth>innerHeight?"l":"p"}
var measure=raf(function(){
 var vv=window.visualViewport,h=vv?vv.height:innerHeight,o=orient(),foc=editable(D.activeElement);
 if(!foc||!base[o]||innerHeight>base[o])base[o]=Math.max(innerHeight,foc?0:h);
 var kb=foc&&base[o]&&(base[o]-h)>120;
 root.style.setProperty("--mobile-viewport-height",Math.round(h)+"px");
 root.style.setProperty("--mobile-keyboard-height",kb?Math.round(base[o]-h)+"px":"0px");
 if(kb!==kbOpen){kbOpen=kb;root.classList.toggle("m-kb",kb);if(kb)keepFocusVisible()}
});
/* نقيس الهيدر للهاتف فقط؛ متغيّر --u-hdr الخاص بالكمبيوتر يبقى كما هو */
function hdr(){var h=$("u-hdr");if(!h)return;var v=Math.ceil(h.getBoundingClientRect().height)||56;
 root.style.setProperty("--mobile-header-height",v+"px")}
window.addEventListener("resize",measure,{passive:true});
if(window.visualViewport){visualViewport.addEventListener("resize",measure,{passive:true});visualViewport.addEventListener("scroll",measure,{passive:true})}
window.addEventListener("orientationchange",function(){base={p:0,l:0};measure()});
D.addEventListener("focusin",function(e){var t=e.target;if(editable(t)){inputHints(t);measure()}},true);
D.addEventListener("focusout",function(){setTimeout(measure,0)},true);
/* إظهار الحقل المحدد بعد ظهور لوحة المفاتيح: حركة واحدة لأقرب حاوية تمرير فقط */
function keepFocusVisible(){var el=D.activeElement;if(!editable(el))return;requestAnimationFrame(function(){
 var vv=window.visualViewport,top=vv?vv.offsetTop:0,h=vv?vv.height:innerHeight,r=el.getBoundingClientRect(),hh=parseFloat(getComputedStyle(root).getPropertyValue("--mobile-header-height"))||56;
 var inDlg=el.closest(".uadm-dlg,.mbox,#pmbox,#u-dlg,.m-sheet"),minTop=top+(inDlg?8:hh+8),maxBot=top+h-12;
 if(r.top>=minTop&&r.bottom<=maxBot)return;
 try{el.scrollIntoView({block:"center",inline:"nearest"})}catch(x){}})}
/* لوحة المفاتيح المناسبة لنوع القيمة (لا يغيّر النوع ولا التحقق) */
function inputHints(el){if(el.tagName!=="INPUT"||el.hasAttribute("inputmode"))return;
 if(el.type==="number"){el.setAttribute("inputmode",(el.min!==""&&+el.min>=0&&el.step&&el.step!=="any"&&+el.step>=1)?"numeric":"decimal");return}
 if(el.type==="text"||!el.getAttribute("type")){var hint=(el.placeholder||"")+" "+(el.id||"")+" "+((el.closest("label")||{}).textContent||"")+" "+(prevLabel(el)||"");
  if(/هاتف|جوال|phone|tel\b/i.test(hint))el.setAttribute("inputmode","tel")}}
function prevLabel(el){var p=el.previousElementSibling;return p&&p.tagName==="LABEL"?p.textContent:""}

/* ---------- 2) النوافذ: قفل الخلفية + حماية النماذج المعدّلة ---------- */
var OVER=["#u-more","#u-dlg","#u-busy","#modal","#cmodal","#smodal","#amodal","#setmodal","#pmodal",".m-sheet"];
function openOverlays(){var a=[];OVER.forEach(function(q){D.querySelectorAll(q).forEach(function(e){if(!e.hidden&&e.getClientRects().length)a.push(e)})});D.querySelectorAll(".uadm-dlg").forEach(function(e){a.push(e)});return a}
var locked=false,lastFocus=null;
var updLock=raf(function(){var on=openOverlays().length>0;if(on===locked)return;locked=on;root.classList.toggle("m-lock",on&&MQ.phone.matches);
 if(on)lastFocus=D.activeElement;else if(lastFocus&&(D.activeElement===D.body||!D.activeElement)){try{if(D.contains(lastFocus))lastFocus.focus({preventScroll:true})}catch(e){}lastFocus=null}});
/* تعديلات داخل نافذة: نعلّمها حتى لا تُغلق بالخطأ (زر الرجوع أو الضغط خارجها) */
D.addEventListener("input",function(e){var d=e.target.closest&&e.target.closest(".uadm-dlg,.pm,#modal,#cmodal,#smodal,#setmodal");if(d)d.__mDirty=true},true);
D.addEventListener("click",function(e){var d=e.target;if(!d||!d.classList||!d.classList.contains("uadm-dlg")||!d.__mDirty)return;
 e.stopImmediatePropagation();e.preventDefault();askDiscard(d)},true);
var asking=false;
function askDiscard(d){if(asking)return;asking=true;var go=window.uiConfirm?window.uiConfirm("تجاهل التعديلات؟\nأدخلت بيانات في هذه النافذة ولم تحفظها بعد.",{ok:"تجاهل التعديلات",cancel:"متابعة التعديل",danger:false}):Promise.resolve(confirm("تجاهل التعديلات؟"));
 go.then(function(y){asking=false;if(y){d.__mDirty=false;var x=d.querySelector("[data-x]");if(x)x.click()}})}

/* ---------- 3) التنقل: سجل الشاشات وموضع التمرير ---------- */
var hist=[],cur=null,back=false,scrolls={};
function vkey(v){v=v||cur;if(v==="p")return D.querySelector('#viewP [data-a="back"]')?"p:d":"p:l";if(v==="cl"){var s=window.uiClaims&&uiClaims.state;return "cl:"+(s?s.mode+":"+s.tab:"")}return v}
window.addEventListener("scroll",raf(function(){if(cur&&!locked)scrolls[vkey()]=window.scrollY}),{passive:true});
function hookView(){var orig=window.uiOnView;if(!orig||orig.__m)return;
 var w=function(v){var prev=cur;if(prev&&prev!==v&&!back){hist.push(prev);if(hist.length>40)hist.shift()}
  cur=v;var r=orig.apply(this,arguments);placeProjbar();
  if(back){var y=scrolls[vkey(v)]||0;requestAnimationFrame(function(){window.scrollTo(0,y)})}
  back=false;D.body.classList.toggle("m-ed",v==="u"||v==="m");setTimeout(hdr,0);return r};
 w.__m=true;window.uiOnView=w}
function showView(v){var u=window.UNI;if(u&&u.showView){back=true;u.showView(v);back=false;return true}return false}
function restoreScroll(k){var y=scrolls[k]||0;requestAnimationFrame(function(){requestAnimationFrame(function(){window.scrollTo(0,y)})})}

/* ---------- 4) زر الرجوع: مدير واحد بترتيب أولوية ---------- */
var lastBack=0;
function clickIf(el){if(el&&shown(el)){el.click();return true}return false}
var solarOpen=false;window.addEventListener("message",function(e){var d=e.data,f=$("solarFrame");if(d&&d.t==="m-state"&&f&&e.source===f.contentWindow)solarOpen=!!d.open});
function solarWin(){var f=$("solarFrame");try{return f&&f.contentWindow}catch(e){return null}}
function handleBack(){
 // 1) ملء الشاشة (في التطبيق أو داخل المصمم)
 if(D.fullscreenElement){try{D.exitFullscreen()}catch(e){}return true}
 // 2) الانتظار: لا نقاطع عملية جارية
 if(shown($("u-busy")))return true;
 // 3) نافذة التأكيد (إلغاء آمن)
 if(shown($("u-dlg"))){clickIf($("u-dlg-c"));return true}
 // 4) نوافذ الإدارة/الإدخال: الأعلى أولاً، مع حماية التعديلات
 var dl=D.querySelectorAll(".uadm-dlg");if(dl.length){var d=dl[dl.length-1];if(d.__mDirty){askDiscard(d);return true}var x=d.querySelector("[data-x]");if(x)x.click();else d.remove();return true}
 // 5) القوائم المنبثقة
 var pops=[].filter.call(D.querySelectorAll(".u-pop"),function(p){return !p.hidden});if(pops.length){pops.forEach(function(p){p.hidden=true});return true}
 var bp=$("u-bellpop");if(bp&&!bp.hidden){bp.hidden=true;return true}
 // 6) قوائم الهاتف السفلية
 var ms=D.querySelector(".m-sheet:not([hidden])");if(ms){closeSheet();return true}
 var more=$("u-more");if(more&&!more.hidden){more.hidden=true;return true}
 // 7) النوافذ القديمة: زر الإغلاق الخاص بكل منها
 var legacy=[["pmodal",'#pmodal [data-a="mclose"]'],["setmodal","#setClose"],["amodal","#aClose"],["smodal","#saClose"],["cmodal","#cClose"],["modal","#bClose"]];
 for(var i=0;i<legacy.length;i++){var m=$(legacy[i][0]);if(m&&!m.hidden){var c=D.querySelector(legacy[i][1]);if(m.__mDirty&&legacy[i][0]==="pmodal"){var dd=m;askLegacy(dd,c);return true}if(c)c.click();else m.hidden=true;return true}}
 // 8) المصمم: نوافذه وقوائمه الداخلية
 if(cur==="s"&&solarOpen){var sw=solarWin();try{sw.postMessage({t:"m-back"},"*")}catch(e){}return true}
 // 9) المحرر: من المعاينة إلى الإدخال
 var ev=cur==="u"?$("viewU"):cur==="m"?$("viewM"):null;
 if(ev&&MQ.onecol.matches&&ev.getAttribute("data-mpane")==="pv"){setPane(ev,"form");return true}
 // 10) المطالبات: المعاينة ← الإدخال ← القائمة
 if(cur==="cl"&&window.uiClaims){var st=uiClaims.state;
  if(st.mode==="edit"&&st.mtab==="pv"&&MQ.onecol.matches){var t=D.querySelector('#viewClaims [data-mt="form"]');if(clickIf(t))return true}
  if(st.mode==="edit"){var b=D.querySelector('#viewClaims [data-cl="back"]');if(clickIf(b)){restoreScroll("cl:list:"+st.tab);return true}}
  if(st.tab!=="claims"){var tb=D.querySelector('#viewClaims [data-cltab="claims"]');if(clickIf(tb))return true}}
 // 11) تفاصيل المشروع ← قائمة المشاريع (بنفس موضع التمرير)
 if(cur==="p"){var pb=D.querySelector('#viewP [data-a="back"]');if(clickIf(pb)){restoreScroll("p:l");return true}}
 // 12) الشاشة السابقة الفعلية (مع احترام الصلاحيات عبر showView)
 while(hist.length){var v=hist.pop();if(v&&v!==cur){if(showView(v))return true}}
 // 13) الرئيسية: الضغط مرتين للخروج
 if(cur!=="h"){showView("h");return true}
 var now=Date.now();if(now-lastBack<2000){exitApp();return true}
 lastBack=now;toast("اضغط رجوع مرة ثانية للخروج من التطبيق","info",2000);return true}
function askLegacy(m,closeBtn){window.uiConfirm&&uiConfirm("تجاهل التعديلات؟\nأدخلت بيانات في هذه النافذة ولم تحفظها بعد.",{ok:"تجاهل التعديلات",cancel:"متابعة التعديل",danger:false}).then(function(y){if(y){m.__mDirty=false;if(closeBtn)closeBtn.click();else m.hidden=true}})}
function exitApp(){var c=window.Capacitor,A=c&&c.Plugins&&c.Plugins.App;if(A&&A.exitApp)A.exitApp();else if(A&&A.minimizeApp)A.minimizeApp()}
function bindBack(){var c=window.Capacitor;if(!(c&&c.isNativePlatform&&c.isNativePlatform()))return;var A=c.Plugins&&c.Plugins.App;if(!A||!A.addListener)return;
 /* مستمع واحد فقط لكل التطبيق */
 try{A.addListener("backButton",function(){try{handleBack()}catch(e){console.error(e)}})}catch(e){}}
/* إغلاق نافذة المشروع القديمة يمسح علامة التعديل */
new MutationObserver(function(){var m=$("pmodal");if(m&&m.hidden)m.__mDirty=false}).observe($("pmodal")||D.body,{attributes:true,attributeFilter:["hidden"]});
D.addEventListener("input",function(e){var m=e.target.closest&&e.target.closest("#pmodal");if(m)m.__mDirty=true},true);

/* ---------- 5) قائمة «المزيد»: Bottom Sheet مقسّمة ---------- */
var GROUPS=[["الأعمال",["ledger","ms","saved","cat","claims"]],["الحساب والإدارة",["me","admin"]],["النظام",["settings","about"]]];
function buildMore(){var m=$("u-more"),sh=m&&m.querySelector(".sheet");if(!sh||sh.__m)return;sh.__m=true;
 sh.setAttribute("role","dialog");sh.setAttribute("aria-modal","true");sh.setAttribute("aria-label","المزيد");
 var head=D.createElement("div");head.className="m-sh";head.innerHTML='<b>المزيد</b><button type="button" class="m-x" aria-label="إغلاق">'+ic("x")+'</button>';
 var body=D.createElement("div");body.className="m-sb";
 GROUPS.forEach(function(g){var s=D.createElement("div");s.className="m-gs";s.innerHTML='<div class="m-gt">'+g[0]+'</div>';var box=D.createElement("div");box.className="m-g";
  g[1].forEach(function(k){var b=sh.querySelector('[data-go="'+k+'"]');if(b)box.appendChild(b)});s.appendChild(box);body.appendChild(s)});
 /* أي زر إضافي لم نصنّفه يبقى ظاهراً في آخر القائمة */
 [].slice.call(sh.querySelectorAll(":scope>[data-go]")).forEach(function(b){body.lastChild.querySelector(".m-g").appendChild(b)});
 var grab=sh.querySelector(".grab");sh.textContent="";if(grab)sh.appendChild(grab);sh.appendChild(head);sh.appendChild(body);
 head.querySelector(".m-x").addEventListener("click",function(){m.hidden=true});
 /* مجموعة كل أزرارها مخفية بالصلاحيات تختفي عنوانها أيضاً */
 var sync=function(){body.querySelectorAll(".m-gs").forEach(function(s){var any=[].some.call(s.querySelectorAll("[data-go]"),function(b){return !b.hidden});s.hidden=!any})};
 new MutationObserver(sync).observe(body,{attributes:true,subtree:true,attributeFilter:["hidden"]});sync();
 /* المزامنة وأدوات المطوّر: من الهيدر إلى «المزيد» على الهاتف */
 var sys=[].slice.call(body.querySelectorAll(".m-gs")).pop(),sbox=sys&&sys.querySelector(".m-g");
 if(sbox){[["sync","u-sync","cloud","المزامنة السحابية"],["dev","u-dev","code-xml","أدوات المطوّر"]].forEach(function(x){
   var b=D.createElement("button");b.type="button";b.className="m-mx";b.setAttribute("data-mx",x[0]);b.innerHTML=ic(x[2])+'<span>'+x[3]+'</span>';b.hidden=true;
   b.addEventListener("click",function(){m.hidden=true;var src=$(x[1]);if(src)setTimeout(function(){src.click()},60)});sbox.insertBefore(b,sbox.firstChild)});
  var mirror=function(){[["sync","u-sync"],["dev","u-dev"]].forEach(function(x){var src=$(x[1]),b=sbox.querySelector('[data-mx="'+x[0]+'"]');if(!b)return;b.hidden=!src||src.hidden;
    var dot=src&&src.querySelector(".dot");var d=b.querySelector(".dot");if(dot&&!d){d=D.createElement("span");d.className="dot";b.appendChild(d)}if(d){if(dot)d.textContent=dot.textContent;else d.remove()}});
   var nav=D.querySelector('#u-bot [data-go="more"]'),src2=$("u-sync"),att=!!(src2&&!src2.hidden&&src2.querySelector(".dot:not(.p)"));if(nav)nav.classList.toggle("m-att",att)};
  var hdr=$("u-hdr");if(hdr)new MutationObserver(mirror).observe(hdr,{attributes:true,childList:true,subtree:true,attributeFilter:["hidden","class"]});mirror()}}

/* ---------- 6) المحرر: تبويبان + قائمة الإجراءات ---------- */
var paneY={};
function setPane(view,p,opt){opt=opt||{};var old=view.getAttribute("data-mpane")||"form";if(old===p)return;paneY[view.id+old]=window.scrollY;
 view.setAttribute("data-mpane",p);view.querySelectorAll(".m-etabs button").forEach(function(b){var on=b.dataset.pane===p;b.classList.toggle("on",on);b.setAttribute("aria-selected",on)});
 /* إعادة ملاءمة المعاينة لعرض الحاوية بعد ظهورها (دالة fit الموجودة تستمع لتغيّر الحجم) */
 if(p==="pv"&&!opt.noFit)requestAnimationFrame(function(){window.dispatchEvent(new Event("resize"))});
 var y=paneY[view.id+p];var top=view.getBoundingClientRect().top+window.scrollY-(parseFloat(getComputedStyle(root).getPropertyValue("--mobile-header-height"))||56)-8;
 if(!opt.noScroll)requestAnimationFrame(function(){window.scrollTo(0,y!=null?y:Math.max(0,top))})}
function buildEditor(id,prim){var v=$(id);if(!v||v.__m)return;v.__m=true;v.setAttribute("data-mpane","form");
 var t=D.createElement("div");t.className="m-etabs";t.setAttribute("role","tablist");
 t.innerHTML='<button type="button" role="tab" data-pane="form" class="on" aria-selected="true">'+ic("file-pen-line")+'إدخال البيانات</button><button type="button" role="tab" data-pane="pv" aria-selected="false">'+ic("eye")+'معاينة المستند</button>';
 t.addEventListener("click",function(e){var b=e.target.closest("[data-pane]");if(b)setPane(v,b.dataset.pane)});v.insertBefore(t,v.firstChild);
 var tb=v.querySelector(".u-etb");if(!tb)return;
 var sec=[];[].slice.call(tb.querySelectorAll("button,span.more")).forEach(function(el){if(el.closest(".u-pop"))return;if(el.tagName==="BUTTON"&&el.closest("span.more"))return;if(prim.indexOf(el.id)>=0)return;el.classList.add("m-sec");sec.push(el)});
 var mb=D.createElement("button");mb.type="button";mb.className="m-more-btn";mb.setAttribute("aria-haspopup","dialog");mb.setAttribute("aria-label","إجراءات أخرى");mb.innerHTML=ic("ellipsis-vertical")+"المزيد";tb.appendChild(mb);
 mb.addEventListener("click",function(){openActions(tb,sec)})}
function avail(el){/* نزيل صنف الإخفاء الخاص بالهاتف لحظياً لنعرف هل الزر متاح أصلاً (صلاحيات/حالة المستند) */
 var had=el.classList.contains("m-sec");if(had)el.classList.remove("m-sec");var ok=!el.hidden&&getComputedStyle(el).display!=="none"&&!el.disabled;if(had)el.classList.add("m-sec");return ok}
function label(el){return (el.textContent||el.title||el.getAttribute("aria-label")||"").replace(/\s+/g," ").trim()}
var sheetEl=null;
function sheet(title,items){closeSheet();var s=D.createElement("div");s.className="m-sheet";s.innerHTML='<div class="sheet" role="dialog" aria-modal="true" aria-label="'+title+'"><div class="grab"></div><div class="m-sh"><b>'+title+'</b><button type="button" class="m-x" aria-label="إغلاق">'+ic("x")+'</button></div><div class="m-sb"></div></div>';
 var sb=s.querySelector(".m-sb");items.forEach(function(it){var b=D.createElement("button");b.type="button";b.textContent=it.t;b.addEventListener("click",function(){closeSheet();setTimeout(it.run,0)});sb.appendChild(b)});
 s.addEventListener("click",function(e){if(e.target===s||e.target.closest(".m-x"))closeSheet()});
 D.body.appendChild(s);sheetEl=s;var f=sb.querySelector("button");if(f)setTimeout(function(){try{f.focus({preventScroll:true})}catch(x){}},30)}
function closeSheet(){if(sheetEl){sheetEl.remove();sheetEl=null}}
function openActions(tb,sec){var items=[];
 sec.forEach(function(el){if(el.tagName==="SPAN"){/* قائمة فرعية (مثل التصدير كصورة): نعرض عناصرها مباشرة */
   var tog=el.querySelector("button");if(!tog||!avail(el))return;el.querySelectorAll(".u-pop button").forEach(function(b){if(!b.hidden&&b.style.display!=="none")items.push({t:label(b),run:function(){b.click()}})});return}
  if(!avail(el))return;items.push({t:label(el),run:function(){el.click()}})});
 sheet("إجراءات المستند",items)}

/* شريط «المشروع الحالي»: على الهاتف يُنقل من الهيدر الثابت إلى أعلى المحرر حتى لا يأكل ارتفاع الشاشة */
var pbHome=null;
function placeProjbar(){var pb=$("projbar"),h=$("u-hdr");if(!pb||!h)return;if(!pbHome)pbHome={p:pb.parentNode,n:pb.nextSibling};
 var v=cur==="m"?$("viewM"):$("viewU");
 if(MQ.phone.matches&&v){var t=v.querySelector(".m-etabs");var at=t?t.nextSibling:v.firstChild;if(pb.parentNode!==v||pb.nextSibling!==at)v.insertBefore(pb,at)}
 else if(pb.parentNode!==pbHome.p){pbHome.p.insertBefore(pb,pbHome.n&&pbHome.n.parentNode===pbHome.p?pbHome.n:null)}
 setTimeout(hdr,0)}
/* التصدير يعتمد على تخطيط المعاينة الفعلي (html2canvas). إن كان المستخدم في تبويب الإدخال نعرض المعاينة
   أثناء التصدير ثم نعيد التبويب نفسه عند انتهاء العملية (نجاحاً أو فشلاً: الزر يعود مفعّلاً في الحالتين) */
var EXP=["dl","prn","dlImg","dlImgW","mdl","mprn","mdlImg"];
D.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("button");if(!b||EXP.indexOf(b.id)<0||!MQ.onecol.matches)return;
 var v=b.closest("#viewU,#viewM");if(!v||v.getAttribute("data-mpane")!=="form")return;
 /* بدون إعادة ملاءمة: دالة التصدير نفسها تلغي التصغير ثم تعيده بعد الانتهاء */
 setPane(v,"pv",{noFit:true,noScroll:true});var done=false,mo=new MutationObserver(function(){if(!b.disabled&&!done){done=true;mo.disconnect();clearTimeout(t);setTimeout(function(){setPane(v,"form",{noScroll:true})},50)}});
 mo.observe(b,{attributes:true,attributeFilter:["disabled"]});var t=setTimeout(function(){mo.disconnect()},180000)},true);
/* ---------- 7) البنود والدفعات: تسميات + إجمالي البند ---------- */
var FIELDS={item:[["nm","اسم الصنف"],["q","الكمية"],["p","السعر"],["w","مدة الكفالة"],["u","الوحدة"],["del",""],["cs","تكلفتنا للوحدة (داخلي — لا يظهر للعميل)"]],
 mrow:[["nm","اسم البند"],["q","العدد"],["p","السعر"],["lt",""],["del",""],["cs","تكلفتنا للوحدة (داخلي — لا يظهر للعميل)"]],
 prow:[["d","تاريخ الدفعة"],["a","مبلغ الدفعة"],["del",""],["nt","ملاحظة"]]};
function fmt(x){return (Math.round(x*100)/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}
function num(v){var n=parseFloat(String(v==null?"":v).replace(/,/g,""));return isFinite(n)?n:0}
function annotate(row,kind,idx){var f=FIELDS[kind];if(!f)return;var kids=[].filter.call(row.children,function(c){return !c.classList.contains("m-lbl")&&!c.classList.contains("m-hd")&&!c.classList.contains("m-ltot")});
 if(row.__mN===kids.length&&row.__mI===idx)return;row.__mN=kids.length;row.__mI=idx;
 row.querySelectorAll(".m-lbl,.m-hd,.m-ltot").forEach(function(x){x.remove()});
 var hd=D.createElement("span");hd.className="m-hd";hd.textContent=(kind==="prow"?"الدفعة رقم ":"البند رقم ")+(idx+1);row.appendChild(hd);
 kids.forEach(function(el,i){var d=f[i];if(!d)return;el.setAttribute("data-f",d[0]);
  if(d[0]==="del"){if(!el.getAttribute("aria-label"))el.setAttribute("aria-label",(kind==="prow"?"حذف الدفعة ":"حذف البند ")+(idx+1));return}
  if(!d[1])return;var l=D.createElement("label");l.className="m-lbl m-l-"+d[0];l.textContent=d[1];
  if(!el.id)el.id="m"+kind+"_"+Math.random().toString(36).slice(2,9);l.htmlFor=el.id;if(!el.getAttribute("aria-label"))el.setAttribute("aria-label",d[1]+" — "+(idx+1));row.insertBefore(l,el)});
 if(kind!=="prow"){var t=D.createElement("div");t.className="m-ltot";t.innerHTML="<span>إجمالي البند</span><b></b>";row.appendChild(t);lineTotal(row)}}
function lineTotal(row){var t=row.querySelector(".m-ltot b");if(!t)return;var q=row.querySelector('[data-f="q"]'),p=row.querySelector('[data-f="p"]');
 var cur=row.closest("#viewM")?$("mcur"):$("cur");t.textContent=(cur?cur.value.trim()+" ":"")+fmt(num(q&&q.value)*num(p&&p.value))}
function scanRows(){[["items","item"],["mPays","prow"]].forEach(function(x){var b=$(x[0]);if(b)[].forEach.call(b.querySelectorAll(":scope>."+x[1]),function(r,i){annotate(r,x[1],i)})});
 D.querySelectorAll("#viewM .mrow").forEach(function(r){var box=r.parentNode,i=[].indexOf.call(box.querySelectorAll(":scope>.mrow"),r);annotate(r,"mrow",i)})}
D.addEventListener("input",function(e){var r=e.target.closest&&e.target.closest(".item,.mrow");if(r)lineTotal(r)},true);
D.addEventListener("change",function(e){if(e.target&&(e.target.id==="cur"||e.target.id==="mcur"))D.querySelectorAll(".item,.mrow").forEach(lineTotal)},true);

/* ---------- 8) الجداول: تسميات الأعمدة لعرض البطاقات ---------- */
var SKIP=".paper,.cl-page,#printArea,#pv,#mpv,.u-chart,.m-nocard";
function cardify(t){if(t.closest(SKIP))return;var hs=[];var hr=t.tHead&&t.tHead.rows[0];if(!hr)return;
 [].forEach.call(hr.cells,function(c){var n=c.colSpan||1;for(var k=0;k<n;k++)hs.push((c.textContent||"").replace(/\s+/g," ").trim())});
 var sig=hs.join("|")+"#"+t.rows.length;if(t.__mSig===sig)return;t.__mSig=sig;t.classList.add("m-cardify");
 [].forEach.call(t.tBodies,lab);if(t.tFoot)lab(t.tFoot);
 function lab(sec){[].forEach.call(sec.rows,function(r){var ci=0,first=true;[].forEach.call(r.cells,function(c){var l=hs[ci]||"";ci+=c.colSpan||1;
   var onlyCtl=c.querySelector("button,a,select,input,label.btn")&&!(c.textContent||"").replace(/\s+/g,"").length;
   var onlyBtns=c.querySelector("button")&&![].some.call(c.childNodes,function(n){return n.nodeType===3?n.textContent.trim():(n.nodeType===1&&!n.matches("button,.adm-acts,span.sp"))});
   if(onlyBtns){c.classList.add("m-acts");c.removeAttribute("data-label");return}
   if(first&&(c.textContent||"").trim()&&!c.querySelector("input,select,textarea")&&!onlyCtl&&c.colSpan<2){c.classList.add("m-first");first=false}else if(first)first=false;
   if(l)c.setAttribute("data-label",l);else c.removeAttribute("data-label")})})}}
function scanTables(){D.querySelectorAll("#u-main table,.uadm-dlg table,.mbox table").forEach(cardify)}

/* ---------- 9) مراقبة المحتوى المولّد ديناميكياً ---------- */
var scan=raf(function(){scanRows();scanTables();updLock()});
function boot(){
 hookView();buildMore();buildEditor("viewU",["bSave","dl"]);buildEditor("viewM",["mSave","mdl"]);bindBack();
 var h=$("u-hdr");if(h&&window.ResizeObserver)new ResizeObserver(hdr).observe(h);hdr();measure();
 new MutationObserver(scan).observe(D.body,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});scan();
 var v=D.body.getAttribute("data-view");if(v)cur=v;
 MQ.onecol.addEventListener&&MQ.onecol.addEventListener("change",function(){window.dispatchEvent(new Event("resize"))});
 MQ.phone.addEventListener&&MQ.phone.addEventListener("change",function(){locked=!locked;updLock();placeProjbar()});placeProjbar()}
if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",boot);else boot();
window.UniMobile={back:handleBack,setPane:setPane,state:function(){return {cur:cur,hist:hist.slice(),kb:kbOpen,locked:locked}},scan:scan};
})();
