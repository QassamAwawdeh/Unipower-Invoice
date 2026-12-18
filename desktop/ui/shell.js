/* UniPower 1.7.0 — طبقة الواجهة: التنقل، المظهر، الحوارات، الإشعارات، الرئيسية، الإعدادات، أدوات المحررات.
   لا تحتوي هذه الطبقة أي منطق مالي أو هندسي: كل الأرقام تأتي من دوال البرنامج الأصلية عبر window.UNI. */
(function(){
"use strict";
var $=function(i){return document.getElementById(i)};
var LS={get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:v}catch(e){return d}},
 set:function(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}},
 del:function(k){try{localStorage.removeItem(k)}catch(e){}}};
function ic(n,c){return window.uIcon?window.uIcon(n,c):""}
function esc(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function U(){return window.UNI}
var LOC="ar-PS-u-nu-latn";try{new Date().toLocaleDateString(LOC)}catch(e){LOC="ar-u-nu-latn"}

/* ---------- الأيقونات الثابتة في الهيكل ---------- */
function fillIcons(root){root=root||document;
 root.querySelectorAll("svg[data-i]").forEach(function(s){var n=s.getAttribute("data-i");if(s.__i===n)return;s.__i=n;s.innerHTML=(window.UICONS&&window.UICONS[n])||""});
 root.querySelectorAll('svg use[href^="#i-"]').forEach(function(u){var sv=u.parentNode,n=u.getAttribute("href").slice(3);sv.innerHTML=(window.UICONS&&window.UICONS[n])||""})}

/* ---------- المظهر (فاتح / داكن / حسب النظام) ---------- */
var mq=window.matchMedia?window.matchMedia("(prefers-color-scheme: dark)"):null;
function themeMode(){var m=LS.get("uni_theme","system");return m==="light"||m==="dark"?m:"system"}
function themeEff(){var m=themeMode();return m==="dark"||(m==="system"&&mq&&mq.matches)?"dark":"light"}
var TNAME={light:"فاتح",dark:"داكن",system:"حسب النظام"};
function postTheme(){var f=$("solarFrame");try{if(f&&f.contentWindow)f.contentWindow.postMessage({t:"uiTheme",theme:themeEff()},"*")}catch(e){}}
function applyTheme(){var t=themeEff(),m=themeMode();document.documentElement.setAttribute("data-theme",t);
 var b=$("u-theme");if(b){b.innerHTML=ic(m==="dark"?"moon":m==="light"?"sun":"monitor");b.title="المظهر: "+TNAME[m]+" — اضغط للتبديل";b.setAttribute("aria-label",b.title)}
 document.querySelectorAll(".u-theme[data-mode]").forEach(function(x){x.classList.toggle("on",x.dataset.mode===m);x.setAttribute("aria-pressed",x.dataset.mode===m?"true":"false")});
 postTheme()}
function setTheme(m){LS.set("uni_theme",m);applyTheme()}
window.uiSetTheme=setTheme;
if(mq){if(mq.addEventListener)mq.addEventListener("change",applyTheme);else if(mq.addListener)mq.addListener(applyTheme)}
window.addEventListener("message",function(e){var d=e.data||{};if(d&&d.t==="uiThemeReq")postTheme()});

/* ---------- الإشعارات ---------- */
function kindOf(t){t=String(t||"");
 if(/فشل|تعذّر|تعذر|خطأ|✕|✗|غير صالح/.test(t))return "bad";
 if(/⚠|تنبيه|تحذير|انتبه|لم يُ|لم ي/.test(t))return "warn";
 if(/^\s*✓|تم |تمّ|✔|حُفظ|نُسخ|نجح|جاهز/.test(t))return "ok";return "info"}
var TI={ok:"circle-check",bad:"circle-x",warn:"triangle-alert",info:"info"};
window.uiToast=function(t,k,ms){k=k||kindOf(t);var host=$("u-toasts");if(!host)return;
 var d=document.createElement("div");d.className="u-toast "+k;d.setAttribute("role",k==="bad"?"alert":"status");
 d.innerHTML=ic(TI[k]||"info")+'<div>'+esc(String(t).replace(/^[\s✓✔✕✗⚠️]+/,""))+'</div>';
 host.appendChild(d);while(host.children.length>4)host.removeChild(host.firstChild);
 setTimeout(function(){d.classList.add("out");setTimeout(function(){if(d.parentNode)d.parentNode.removeChild(d)},220)},ms||(k==="bad"?6500:3800))};
window.alert=function(m){window.uiToast(m)};

/* ---------- حوار التأكيد (بديل confirm) ---------- */
var dq=Promise.resolve();
window.uiConfirm=function(msg,o){o=o||{};
 var run=function(){return new Promise(function(res){
  var txt=String(msg==null?"":msg),ok=o.ok,cancel=o.cancel;
  var inl=txt.match(/موافق\s*=\s*([^،,\n]+?)\s*[،,]\s*إلغاء\s*=\s*([^\n]+?)\.?\s*$/);
  if(inl){ok=ok||inl[1].trim();cancel=cancel||inl[2].trim();txt=txt.slice(0,inl.index).trim()}
  txt=txt.split("\n").filter(function(l){var m=l.match(/^\s*موافق\s*[=:]\s*(.+)$/);if(m){ok=ok||m[1].trim();return false}m=l.match(/^\s*إلغاء\s*[=:]\s*(.+)$/);if(m){cancel=cancel||m[1].trim();return false}return true}).join("\n").trim();
  var danger=o.danger!=null?o.danger:/حذف|استبدال|ستستبدل|ستُفقد|يحذف|نهائي/.test(String(msg));
  var parts=txt.split("\n"),title=o.title,body=txt;
  if(!title){if(parts[0].length<=90){title=parts[0];body=parts.slice(1).join("\n").trim()}else{title="تأكيد";body=txt}}
  var D=$("u-dlg"),bo=$("u-dlg-o"),bc=$("u-dlg-c"),ib=$("u-dlg-i");
  if(!D){res(window.confirm(String(msg)));return}
  $("u-dlg-t").textContent=title;$("u-dlg-m").textContent=body;$("u-dlg-m").hidden=!body;
  ib.className="ib "+(danger?"bad":"warn");ib.innerHTML=ic(danger?"trash-2":"circle-alert","lg");
  bo.textContent=ok||(danger&&/حذف/.test(String(msg))?"حذف":"متابعة");bc.textContent=cancel||"إلغاء";
  bo.className=danger?"danger":"pri";
  var prev=document.activeElement;D.hidden=false;
  function done(v){D.hidden=true;bo.onclick=bc.onclick=null;D.onclick=null;document.removeEventListener("keydown",key,true);try{prev&&prev.focus&&prev.focus()}catch(e){}res(v)}
  function key(e){if(e.key==="Escape"){e.preventDefault();e.stopPropagation();done(false)}else if(e.key==="Tab"){var f=[bc,bo],i=f.indexOf(document.activeElement);e.preventDefault();f[(i+(e.shiftKey?-1:1)+2)%2].focus()}}
  bo.onclick=function(){done(true)};bc.onclick=function(){done(false)};D.onclick=function(e){if(e.target===D)done(false)};
  document.addEventListener("keydown",key,true);setTimeout(function(){(danger?bc:bo).focus()},30)})};
 var p=dq.then(run);dq=p.catch(function(){});return p};

/* ---------- مؤشر الانشغال ---------- */
window.uiBusy=function(t){var b=$("u-busy");if(!b)return;if(t===false){b.hidden=true;return}$("u-busy-t").textContent=t||"جاري العمل…";b.hidden=false};

/* ---------- التنقل ---------- */
var V2K={h:"home",p:"proj",l:"ledger",u:"sales",m:"ms",s:"solar",set:"settings",adm:"admin",me:"me",cl:"claims"};
var TT={cl:["المطالبات المالية","Financial Claims — التحصيل والأجهزة والكفالات"],h:["الرئيسية",""],p:["المشاريع","العملاء والمستندات والحسابات"],l:["السجل المالي","حصص الأرباح والمستردات والمقبوضات"],u:["فواتير البيع وعروض الأسعار","المدخلات يميناً والمعاينة يساراً"],m:["فواتير المصانعة","المدخلات يميناً والمعاينة يساراً"],s:["مصمم المنصات","تصميم ثلاثي الأبعاد وفحص إنشائي"],set:["الإعدادات",""],adm:["الإدارة","الموظفون والصلاحيات وسجل النشاطات"],me:["الملف الشخصي","حسابي وأجهزتي وصلاحياتي"]};
var MORE=["claims","ledger","ms","saved","cat","settings","about","admin","me"];
var curV="";
function openMore(){var m=$("u-more");if(m)m.hidden=false}
function closeMore(){var m=$("u-more");if(m)m.hidden=true}
function click(id){var b=$(id);if(b)b.click()}
function go(k){closeMore();var u=U();
 switch(k){case "home":if(u)u.showView("h");break;case "proj":click("tabP");break;case "ledger":click("tabL");break;
  case "sales":click("tabU");break;case "ms":click("tabM");break;case "solar":click("tabS");break;
  case "saved":click("bList");break;case "cat":click("bCat");break;
  case "settings":if(u){SETSEC=SETSEC==="about"?"theme":SETSEC;u.showView("set")}break;
  case "about":if(u){SETSEC="about";u.showView("set")}break;
  case "admin":if(u)u.showView("adm");break;
  case "claims":if(u)u.showView("cl");break;
  case "me":if(u)u.showView("me");break;
  case "cloud":if(u){SETSEC="cloud";u.showView("set");if(window.uiSync)window.uiSync.render($("sCloud"))}break;case "more":openMore();break}}
window.uiGo=go;
window.uiOnView=function(v){curV=v;var k=V2K[v]||"";
 document.querySelectorAll("#u-sidebar [data-go],#u-bot [data-go],#u-more [data-go]").forEach(function(b){var on=b.dataset.go===k||(v==="set"&&SETSEC==="about"&&b.dataset.go==="about"&&false);
  if(b.dataset.go==="more"&&b.closest("#u-bot"))on=MORE.indexOf(k)>=0;
  b.classList.toggle("on",on);if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});
 var t=TT[v]||["",""];$("u-ttl").textContent=t[0];$("u-sub").textContent=t[1];document.body.setAttribute("data-view",v);
 var el={h:"viewH",p:"viewP",l:"viewL",u:"viewU",m:"viewM",s:"viewS",set:"viewSet",adm:"viewAdm",me:"viewMe",cl:"viewClaims"}[v];el=el&&$(el);
 if(el&&!matchMedia("(prefers-reduced-motion: reduce)").matches){el.classList.remove("u-anim");void el.offsetWidth;el.classList.add("u-anim")}
 var mv=$("u-view");if(mv)mv.scrollTop=0;
 if(v==="h")renderHome();if(v==="set")renderSettings();if(v==="u"||v==="m")setTimeout(updSum,0);
 if(v==="s")setTimeout(postTheme,50);
 /* مساحة أكبر للمصمم: طي القائمة مؤقتاً على الشاشات المتوسطة دون حفظ التفضيل */
 var B=document.body;if(v==="s"&&window.innerWidth<1700&&!B.classList.contains("sb-mini")){B.classList.add("sb-mini");B.__autoMini=true}
 else if(v!=="s"&&B.__autoMini){B.classList.remove("sb-mini");B.__autoMini=false}};
function tick(){var d=new Date(),el=$("u-clock");
 var ds=d.toLocaleDateString(LOC,{weekday:"long",day:"numeric",month:"long",year:"numeric"}),ts=d.toLocaleTimeString(LOC,{hour:"numeric",minute:"2-digit"});
 if(el)el.innerHTML=ic("calendar","sm")+'<span>'+esc(ds)+'</span><b>'+esc(ts)+'</b>';
 var bt=document.querySelector(".u-banner .bn-time");if(bt)bt.textContent=ds+" · "+ts;
 var g=document.querySelector(".u-banner h1");if(g)g.textContent=greet()}
function greet(){return new Date().getHours()<12?"صباح الخير":"مساء الخير"}

/* ---------- أدوات الرسم البياني (SVG محلي) ---------- */
var tip=null;
function tipShow(e,html){if(!tip){tip=document.createElement("div");tip.className="u-ctip";document.body.appendChild(tip)}tip.innerHTML=html;tip.hidden=false;
 var x=e.clientX,y=e.clientY,w=tip.offsetWidth,h=tip.offsetHeight;x=Math.min(window.innerWidth-w-8,Math.max(8,x-w/2));y=y-h-14;if(y<8)y=e.clientY+18;tip.style.left=x+"px";tip.style.top=y+"px"}
function tipHide(){if(tip)tip.hidden=true}
function bindTips(root){root.querySelectorAll("[data-tip-h]").forEach(function(n){n.addEventListener("mousemove",function(e){tipShow(e,n.getAttribute("data-tip-h"))});n.addEventListener("mouseleave",tipHide);
 n.addEventListener("focus",function(){var r=n.getBoundingClientRect();tipShow({clientX:r.left+r.width/2,clientY:r.top},n.getAttribute("data-tip-h"))});n.addEventListener("blur",tipHide)})}
function nice(m){if(m<=0)return 1;var p=Math.pow(10,Math.floor(Math.log10(m))),f=m/p;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p}
function short(v){var a=Math.abs(v);if(a>=1e6)return (v/1e6).toFixed(a>=1e7?0:1)+"M";if(a>=1e3)return (v/1e3).toFixed(a>=1e4?0:1)+"K";return String(Math.round(v))}
function barPath(x,y0,w,y1,r){/* عمود بحافة علوية مستديرة مثبّت على خط الأساس */
 var h=Math.abs(y1-y0);r=Math.min(r,h,w/2);if(h<0.5)return "";
 if(y1<y0)return "M"+x+","+y0+"V"+(y1+r)+"Q"+x+","+y1+" "+(x+r)+","+y1+"H"+(x+w-r)+"Q"+(x+w)+","+y1+" "+(x+w)+","+(y1+r)+"V"+y0+"Z";
 return "M"+x+","+y0+"V"+(y1-r)+"Q"+x+","+y1+" "+(x+r)+","+y1+"H"+(x+w-r)+"Q"+(x+w)+","+y1+" "+(x+w)+","+(y1-r)+"V"+y0+"Z"}
function monthsBack(n){var a=[],d=new Date();d.setDate(1);for(var i=n-1;i>=0;i--){var x=new Date(d.getFullYear(),d.getMonth()-i,1);a.push({k:x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0"),l:x.toLocaleDateString(LOC,{month:"short"}),ll:x.toLocaleDateString(LOC,{month:"long",year:"numeric"})})}return a}
function chartMonthly(ms,data,cur,fmt,W){/* أعمدة مجمّعة: المبيعات والربح — محور واحد وعملة واحدة */
 W=Math.max(280,Math.round(W||640));var Hh=W<520?200:240,L=4,R=46,T=12,B=28,pw=W-L-R,ph=Hh-T-B,narrow=W<520;
 var mx=0,mn=0;ms.forEach(function(m){var d=data[m.k]||{s:0,p:0};mx=Math.max(mx,d.s,d.p);mn=Math.min(mn,d.p)});
 var st=nice((Math.max(mx,-mn)||1)/4),top=Math.ceil((mx||st)/st)*st,bot=mn<0?-Math.ceil(-mn/st)*st:0,rng=top-bot,Y=function(v){return T+ph*(top-v)/rng};
 var g='<svg class="u-chart" width="'+W+'" height="'+Hh+'" viewBox="0 0 '+W+' '+Hh+'" role="img" aria-label="المبيعات والربح الشهري بعملة '+esc(cur)+'">';
 for(var v=bot;v<=top+st/2;v+=st){var y=Y(v);g+='<line class="'+(Math.abs(v)<1e-9?"base":"grid")+'" x1="'+L+'" x2="'+(L+pw)+'" y1="'+y+'" y2="'+y+'"/><text x="'+(W-4)+'" y="'+(y+4)+'" text-anchor="end">'+short(v)+'</text>'}
 if(bot<0){var y0=Y(0);g+='<line class="base" x1="'+L+'" x2="'+(L+pw)+'" y1="'+y0+'" y2="'+y0+'"/>'}
 var n=ms.length,cw=pw/n,bw=Math.max(4,Math.min(16,cw*0.3)),gap=2;
 ms.forEach(function(m,i){var d=data[m.k]||{s:0,p:0},cx=L+pw-(i+0.5)*cw,z=Y(0);/* الزمن من اليمين لليسار (RTL) */
  g+='<g class="cb"><path class="m" style="fill:var(--u-chart1)" d="'+barPath(cx-bw-gap/2,z,bw,Y(Math.max(0,d.s)),4)+'"/><path class="m" style="fill:var(--u-chart2)" d="'+barPath(cx+gap/2,z,bw,Y(d.p),4)+'"/>';
  g+='<rect class="hit" tabindex="0" x="'+(cx-cw/2)+'" y="'+T+'" width="'+cw+'" height="'+ph+'" data-tip-h="'+esc('<b>'+m.ll+'</b>المبيعات: '+cur+fmt(d.s)+'<br>الربح: '+cur+fmt(d.p))+'"/></g>';
  if(!narrow||i%2===0)g+='<text x="'+cx+'" y="'+(Hh-8)+'" text-anchor="middle">'+esc(m.l)+'</text>'});
 return g+'</svg>'}
function hbars(rows,opt){/* أشرطة أفقية: صف = تسمية + شريط + قيمة نصية */
 var mx=0;rows.forEach(function(r){mx=Math.max(mx,r.v)});var h='<div class="u-hb">';
 rows.forEach(function(r){var w=mx>0?Math.max(r.v>0?1.5:0,r.v/mx*100):0;
  h+='<div class="hb-r" tabindex="0" data-tip-h="'+esc('<b>'+r.t+'</b>'+r.vt)+'"><div class="hb-l">'+(r.i?ic(r.i,"sm"):"")+'<span>'+esc(r.t)+'</span></div><div class="hb-t"><i style="width:'+w.toFixed(1)+'%;background:'+(r.c||"var(--u-chart1)")+'"></i></div><div class="hb-v">'+esc(r.vt)+'</div></div>'});
 return h+'</div>'}
function tview(head,rows){return '<details class="u-tview"><summary>'+ic("list","sm")+' عرض كجدول</summary><table class="ptb"><thead><tr>'+head.map(function(x,i){return '<th'+(i?' class="n"':'')+'>'+esc(x)+'</th>'}).join("")+'</tr></thead><tbody>'+rows.map(function(r){return '<tr>'+r.map(function(x,i){return '<td'+(i?' class="n"':'')+'>'+esc(x)+'</td>'}).join("")+'</tr>'}).join("")+'</tbody></table></details>'}

/* ---------- الصفحة الرئيسية ---------- */
var homeTk=0;
function bannerSrc(){return LS.get("uni_banner","")||"assets/banner.jpg"}
function logoSrc(){var i=document.querySelector("#inv img");return i?i.src:"assets/icon.png"}
function applyBannerVars(el){var k=+LS.get("uni_logoK","100")/100,a=+LS.get("uni_logoA","100")/100;el.style.setProperty("--logoK",k);el.style.setProperty("--logoA",a)}
function bannerHtml(){var show=LS.get("uni_logoShow","1")!=="0";
 return '<div class="u-banner" style="background-image:url(\''+esc(bannerSrc()).replace(/'/g,"%27")+'\')"><div class="bn-in">'+(show?'<div class="bn-logo"><img alt="شعار يوني بور" src="'+esc(logoSrc())+'"></div>':'')+'<div><h1>'+greet()+'</h1><p>يوني بور للطاقة المتجددة — Unipower Renewable Energy</p><p class="bn-time"></p></div></div></div>'}
async function renderHome(){var host=$("viewH");if(!host)return;var u=U(),tk=++homeTk;
 if(!u){host.innerHTML=bannerHtml()+'<div class="u-empty"><span class="u-spin"></span><span>جاري التحميل…</span></div>';applyBannerVars(host.querySelector(".u-banner"));tick();return}
 if(!host.firstChild)host.innerHTML=bannerHtml()+'<div class="u-empty"><span class="u-spin"></span><span>جاري تجهيز الأرقام…</span></div>';
 var docs=[],sol=[];try{docs=await u.allDocs();sol=await u.solarProjects()}catch(e){console.error(e)}
 if(tk!==homeTk)return;
 var fmt=u.fmt,num=u.num,P=u.projects(),by={},stc={},both=0,mism=0;
 var rows=P.map(function(p){var d=u.docsOf(p.id,docs),s=u.stats(p,d),st=u.pState(p,s,d.length);stc[st.k]=stc[st.k]||{n:0,st:st};stc[st.k].n++;if(s.both)both++;if(s.mism)mism+=s.mism;return {p:p,d:d,s:s,st:st}});
 rows.forEach(function(r){var c=String(r.p.cur||"").trim()||"—",a=by[c]||(by[c]={cur:c,n:0,sales:0,received:0,rem:0,over:0,costs:0,cost:0,profit:0,ek:{s:0,w:0,o:0},mon:{}});
  a.n++;a.sales+=r.s.sales;a.received+=r.s.received;if(r.s.rem>0.005)a.rem+=r.s.rem;else if(r.s.rem<-0.005)a.over+=-r.s.rem;a.costs+=r.s.costs;a.cost+=r.s.cost;a.profit+=r.s.profit;
  var k=u.costKinds(r.p);a.ek.s+=k.s||0;a.ek.w+=k.w||0;a.ek.o+=k.o||0;
  r.d.forEach(function(d){if(!d.inc||!d.ok)return;var m=String(d.date||"").slice(0,7);if(!/^\d{4}-\d{2}$/.test(m))return;var o=a.mon[m]||(a.mon[m]={s:0,p:0});o.s+=d.sales;o.p+=d.sales-d.cost});
  r.p.exp.forEach(function(x){var m=String(x.d||"").slice(0,7);if(!/^\d{4}-\d{2}$/.test(m))return;var o=a.mon[m]||(a.mon[m]={s:0,p:0});o.p-=num(x.a)})});
 var curs=Object.keys(by).sort(function(x,y){return by[y].n-by[x].n}),sel=LS.get("uni_dcur","");if(curs.indexOf(sel)<0)sel=curs[0]||"";var A=by[sel];
 var h=bannerHtml();
 h+='<div class="u-qa">'+[["pri","pnew","folder-plus","مشروع جديد"],["","inv","receipt","فاتورة بيع"],["","qt","file-pen-line","عرض سعر"],["","ms","hammer","فاتورة مصانعة"],["","sol","solar-panel","تصميم منصة"]].concat(window.uiClaims?[["","claim","file-badge","مطالبة مالية"]]:[]).map(function(x){return '<button type="button" class="'+x[0]+'" data-qa="'+x[1]+'">'+ic("plus","sm")+ic(x[2])+x[3]+'</button>'}).join("")+'</div>';
 if(curs.length>1)h+='<div class="u-curbar"><span>'+ic("banknote","sm")+' الأرقام بعملة:</span><div class="u-seg" role="group" aria-label="اختيار العملة">'+curs.map(function(c){return '<button type="button" data-cur="'+esc(c)+'" class="'+(c===sel?"on":"")+'">'+esc(c)+' <small>('+by[c].n+')</small></button>'}).join("")+'</div><small class="u-muted">لا تُجمع العملات المختلفة معاً.</small></div>';
 var cs=esc(sel);
 function K(icon,t,v,sub,o,cls){return '<div class="u-kpi"><div class="k-h"><span class="ki'+(o?" o":"")+'">'+ic(icon,"sm")+'</span>'+t+'</div><div class="k-v'+(cls?" "+cls:"")+'">'+v+'</div><div class="k-s">'+(sub||"&nbsp;")+'</div></div>'}
 h+='<div class="u-kpis">';
 h+=K("folder-kanban","المشاريع",P.length,curs.length>1?esc(sel)+": "+(A?A.n:0)+" مشروع":"إجمالي المشاريع المسجّلة");
 h+=K("trending-up","المبيعات",A?cs+esc(fmt(A.sales)):"—","حسب المستندات المضمّنة في المشاريع");
 h+=K("circle-dollar-sign","صافي الربح",A?'<span class="'+(A.profit<-0.005?"u-neg":"")+'">'+(A.profit<-0.005?ic("trending-down","sm")+" ":"")+cs+esc(fmt(A.profit))+'</span>':"—",A&&A.profit<-0.005?"خسارة":"المبيعات − التكاليف",true);
 h+=K("clock","المتبقي للتحصيل",A?cs+esc(fmt(A.rem)):"—",A&&A.over>0.005?"دفعات زائدة: "+cs+esc(fmt(A.over)):"على العملاء");
 h+=K("wallet","المصاريف والتكاليف",A?cs+esc(fmt(A.costs)):"—","تكلفة البنود + مصاريف المشاريع",true);
 h+=K("solar-panel","المنصات المصمّمة",sol.length,"من مصمم المنصات");
 h+='</div>';
 if(both||mism)h+='<div class="pwarn u-note">'+ic("triangle-alert","sm")+' '+(both?both+' مشروع يحتوي عرض سعر وفاتورة معاً ضمن الحساب — راجع تضمين المستندات داخل المشروع لتجنّب العدّ المزدوج. ':'')+(mism?mism+' مستند بعملة مختلفة عن عملة مشروعه غير محسوب.':'')+'</div>';
 if(!P.length){h+='<div class="u-empty"><div class="ei">'+ic("layout-dashboard","xl")+'</div><b>لا توجد بيانات بعد</b><span>ابدأ بإنشاء مشروع أو فاتورة — ستظهر الأرقام والرسوم هنا تلقائياً.</span></div>'}
 else{
  var ms=monthsBack(12),mon=A?A.mon:{},anyM=ms.some(function(m){return mon[m.k]});
  h+='<div class="u-panel" style="margin-bottom:16px"><div class="p-h">'+ic("chart-column")+'<h3>المبيعات والربح الشهري</h3><span class="sp"></span><small>آخر 12 شهراً · '+cs+'</small></div>';
  CH={ms:ms,mon:mon,cur:sel,fmt:fmt};h+=anyM?'<div class="u-chost" id="u-chM"></div>'+'<div class="u-legend"><span><i style="background:var(--u-chart1)"></i>المبيعات</span><span><i style="background:var(--u-chart2)"></i>الربح (المبيعات − التكاليف − المصاريف)</span></div>'+tview(["الشهر","المبيعات","الربح"],ms.map(function(m){var d=mon[m.k]||{s:0,p:0};return [m.ll,sel+fmt(d.s),sel+fmt(d.p)]}))
   :'<div class="u-empty sm"><b>لا توجد مستندات مؤرّخة خلال آخر 12 شهراً</b></div>';
  h+='</div><div class="u-grid3">';
  var ex=A?[{t:"تكلفة البنود",i:"package",v:A.cost},{t:"موردون",i:"building-2",v:A.ek.s},{t:"عمال",i:"users",v:A.ek.w},{t:"أخرى",i:"ellipsis",v:A.ek.o}]:[],et=0;ex.forEach(function(r){et+=r.v});
  ex.forEach(function(r){r.vt=sel+fmt(r.v)+(et>0?"  ("+Math.round(r.v/et*100)+"%)":"")});
  h+='<div class="u-panel"><div class="p-h">'+ic("chart-pie")+'<h3>توزيع المصاريف</h3><span class="sp"></span><small>'+cs+'</small></div>'+(et>0?hbars(ex)+tview(["البند","المبلغ"],ex.map(function(r){return [r.t,r.vt]})):'<div class="u-empty sm"><b>لا توجد تكاليف مسجّلة</b></div>')+'</div>';
  var ORD=[["due","var(--u-warn)"],["open","var(--u-blue)"],["paid","var(--u-ok)"],["settled","var(--u-ok)"],["empty","var(--u-text3,#94A3B8)"]];
  var sr=ORD.filter(function(o){return stc[o[0]]}).map(function(o){var x=stc[o[0]];return {t:x.st.t,i:x.st.i,v:x.n,vt:x.n+" مشروع",c:o[1]}});
  h+='<div class="u-panel"><div class="p-h">'+ic("folder-kanban")+'<h3>حالة المشاريع</h3><span class="sp"></span><small>كل العملات</small></div>'+hbars(sr)+tview(["الحالة","العدد"],sr.map(function(r){return [r.t,r.v]}))+'</div>';
  var col=A?A.received:0,rem=A?A.rem:0,tt=col+rem,pc=tt>0?col/tt*100:0;
  h+='<div class="u-panel"><div class="p-h">'+ic("banknote")+'<h3>المحصّل مقابل المتبقي</h3><span class="sp"></span><small>'+cs+'</small></div>';
  h+=tt>0?'<div class="u-meter" tabindex="0" data-tip-h="'+esc('<b>نسبة التحصيل '+Math.round(pc)+'%</b>المحصّل: '+sel+fmt(col)+'<br>المتبقي: '+sel+fmt(rem))+'"><i style="width:'+pc.toFixed(1)+'%"></i></div><div class="u-mrow"><div><span><i style="background:var(--u-chart1)"></i>المحصّل</span><b>'+cs+esc(fmt(col))+'</b><small>'+Math.round(pc)+'%</small></div><div><span><i style="background:var(--u-track)"></i>المتبقي</span><b>'+cs+esc(fmt(rem))+'</b><small>'+(100-Math.round(pc))+'%</small></div></div>'+(A.over>0.005?'<small class="u-muted">'+ic("info","sm")+' توجد دفعات زائدة بقيمة '+cs+esc(fmt(A.over))+' غير محسوبة في الشريط.</small>':'')
   :'<div class="u-empty sm"><b>لا توجد مبيعات بهذه العملة</b></div>';
  h+='</div></div>';
  var rp=rows.slice().sort(function(a,b){return (b.p.created||0)-(a.p.created||0)}).slice(0,5);
  var rd=docs.slice().sort(function(a,b){return String(b.date||"").localeCompare(String(a.date||""))||String(b.id).localeCompare(String(a.id))}).slice(0,6);
  var DI={inv:"receipt",qt:"file-pen-line",ms:"hammer"};
  h+='<div class="u-grid2"><div class="u-panel"><div class="p-h">'+ic("folder-open")+'<h3>آخر المشاريع</h3><span class="sp"></span><button type="button" class="ghost sm" data-goto="proj">عرض الكل</button></div><div class="u-list">'+rp.map(function(r){return '<div class="li" role="button" tabindex="0" data-op="'+esc(r.p.id)+'"><span class="av">'+ic("folder-kanban","sm")+'</span><span class="t"><b>'+esc(r.p.name)+'</b><span>'+esc([r.p.place,r.p.phone].filter(Boolean).join(" · ")||r.p.cur)+'</span></span><span class="u-badge '+r.st.c+'">'+ic(r.st.i,"sm")+r.st.t+'</span><span class="v">'+esc(u.mc(r.s.sales,r.p))+'</span></div>'}).join("")+'</div></div>';
  h+='<div class="u-panel"><div class="p-h">'+ic("receipt-text")+'<h3>آخر المستندات</h3><span class="sp"></span><button type="button" class="ghost sm" data-goto="saved">كل المحفوظات</button></div><div class="u-list">'+(rd.length?rd.map(function(d){return '<div class="li" role="button" tabindex="0" data-od="'+esc(d.id)+'"><span class="av">'+ic(DI[d.t]||"file-text","sm")+'</span><span class="t"><b>'+esc(d.cust||"—")+'</b><span>'+esc(u.TL[d.t]||"")+' · '+esc(d.no||d.id)+' · '+esc(d.date||"")+'</span></span><span class="v">'+esc(d.cur)+esc(fmt(d.sales))+'</span></div>'}).join(""):'<div class="u-empty sm"><b>لا توجد مستندات محفوظة</b></div>')+'</div></div></div>';
 }
 host.innerHTML=h;applyBannerVars(host.querySelector(".u-banner"));drawCharts();bindTips(host);tick()}
var CH=null;function drawCharts(){var c=$("u-chM");if(!c||!CH)return;var w=c.clientWidth;if(!w)return;if(c.__w===w)return;c.__w=w;c.innerHTML=chartMonthly(CH.ms,CH.mon,CH.cur,CH.fmt,w);bindTips(c)}
var rzT=0;window.addEventListener("resize",function(){clearTimeout(rzT);rzT=setTimeout(drawCharts,120)});
document.addEventListener("click",async function(e){var t=e.target;if(!t.closest)return;var u=U();
 var q=t.closest("#viewH [data-qa]");if(q&&u){var a=q.dataset.qa;
  if(a==="pnew")u.newProjDlg();
  else if(a==="inv"||a==="qt"){if(await editorBusy("u"))u.freshU(a)}
  else if(a==="ms"){if(await editorBusy("m"))u.freshM()}
  else if(a==="sol"){click("tabS");u.solarCmd({op:"new"})}return}
 var c=t.closest("#viewH [data-cur]");if(c){LS.set("uni_dcur",c.dataset.cur);renderHome();return}
 var g=t.closest("#viewH [data-goto]");if(g){go(g.dataset.goto);return}
 var op=t.closest("#viewH [data-op]");if(op&&u){u.openProject(op.dataset.op);return}
 var od=t.closest("#viewH [data-od]");if(od&&u){try{await u.openDoc(od.dataset.od)}catch(x){window.uiToast("تعذّر فتح المستند","bad")}return}});
document.addEventListener("keydown",function(e){if((e.key==="Enter"||e.key===" ")&&e.target.matches&&e.target.matches("#viewH .li")){e.preventDefault();e.target.click()}});
async function editorBusy(k){/* لا نفقد تعديلات غير محفوظة: نسأل إذا كان في المحرر محتوى */
 var has=false;
 if(k==="u"){has=!!($("cust")&&$("cust").value.trim());document.querySelectorAll("#items .nm").forEach(function(i){if(i.value.trim())has=true})}
 else{has=!!($("mcust")&&$("mcust").value.trim())}
 if(!has)return true;return window.uiConfirm(k==="u"?"فتح مستند جديد؟\nفي المحرر مستند مفتوح؛ ستُفقد أي تغييرات غير محفوظة عليه.":"فتح فاتورة مصانعة جديدة؟\nستُفقد أي تغييرات غير محفوظة على الفاتورة المفتوحة.",{ok:"فتح جديد"})}

/* ---------- الإعدادات ---------- */
var SETSEC="theme",setBuilt=false;
var SECS=[["theme","palette","المظهر والثيم"]].concat(window.uiSync?[["cloud","cloud","الحساب والمزامنة"]]:[]).concat([["bg","image","الخلفية"],["company","building-2","بيانات الشركة"],["docs","file-text","الفواتير والختم"],["backup","archive","النسخ الاحتياطي والاسترجاع"],["upd","refresh-cw","التحديثات"],["about","info","حول البرنامج"]]);
function buildSettings(){var host=$("viewSet");if(!host)return;setBuilt=true;
 var h='<div class="u-ph"><div><h1>الإعدادات</h1><p>تفضيلات العرض والبيانات العامة للبرنامج</p></div></div><div class="u-set"><nav aria-label="أقسام الإعدادات">'+SECS.map(function(s){return '<button type="button" data-sec="'+s[0]+'">'+ic(s[1],"sm")+s[2]+'</button>'}).join("")+'</nav><div>';
 h+='<section data-s="theme"><div class="card"><h3>المظهر</h3><p>يُطبَّق فوراً على كل الصفحات ومصمم المنصات، ويُحفظ لهذا الجهاز.</p><div class="u-themes">'+[["light","t-light","فاتح"],["dark","t-dark","داكن"],["system","t-sys","حسب النظام"]].map(function(x){return '<button type="button" class="u-theme '+x[1]+'" data-mode="'+x[0]+'"><span class="pv"><span class="s"></span><span class="m"><i></i><i></i><i style="width:60%"></i></span></span><span>'+ic(x[0]==="light"?"sun":x[0]==="dark"?"moon":"monitor","sm")+' '+x[2]+'</span></button>'}).join("")+'</div></div></section>';
 h+='<section data-s="cloud"><div id="sCloud"></div></section>';
 h+='<section data-s="bg"><div class="card"><h3>خلفية الصفحة الرئيسية</h3><p>صورة الشريط أعلى الرئيسية فقط — لا تظهر خلف الجداول أو المستندات.</p><div class="u-bgprev u-banner" id="sBgPrev"></div><div class="setrow"><label class="btn" for="sBgIn">'+ic("upload","sm")+'تغيير الصورة</label><button type="button" id="sBgDef">'+ic("undo-2","sm")+'استعادة الخلفية الافتراضية</button></div><input type="file" id="sBgIn" accept="image/*" hidden></div>';
 h+='<div class="card"><h3>الشعار فوق الخلفية</h3><p>الشعار الرسمي نفسه المستخدم في المستندات — يُعرض فقط ولا يُعدَّل.</p><label class="u-chk"><input type="checkbox" id="sLogoShow"> إظهار الشعار على الشريط</label><div class="u-rng"><label for="sLogoK">حجم الشعار</label><input type="range" id="sLogoK" min="60" max="160" step="5"><output id="sLogoKo"></output></div><div class="u-rng"><label for="sLogoA">شفافية الشعار</label><input type="range" id="sLogoA" min="40" max="100" step="5"><output id="sLogoAo"></output></div></div></section>';
 h+='<section data-s="company"><div class="card"><h3>بيانات الشركة</h3><p>تظهر على المستندات الرسمية كما هي — لم يغيّرها تحديث التصميم.</p><div class="u-kv"><span>الشعار</span><span><img id="sLogo" alt="" style="height:54px;background:#fff;border-radius:8px;padding:6px"></span><span>الاسم</span><b>يوني بور للطاقة المتجددة</b><span>بالإنجليزية</span><b dir="ltr" style="text-align:right">Unipower Renewable Energy</b><span>التواصل</span><span>المهندس قسام عواوده · 0597394873<br>المهندس مقداد عمايرة · 0598781241</span></div></div></section>';
 h+='<section data-s="docs"><div class="card" id="sDocs"><h3>الفواتير والختم</h3><p>الختم أو التوقيع الذي يظهر أسفل الفواتير.</p></div></section>';
 h+='<section data-s="backup"><div class="card" id="sBackup"><h3>النسخ الاحتياطي والاسترجاع</h3><p>يُصدِّر الفواتير وقائمة الأصناف والختم والمشاريع وتصاميم المنصات في ملف واحد. قبل أي استرجاع تُحفظ نسخة من بياناتك الحالية تلقائياً.</p></div></section>';
 h+='<section data-s="upd"><div class="card" id="sUpd"><h3>التحديثات</h3><p>التحديث التلقائي يعمل في النسخة الرسمية المثبّتة فقط.</p><div class="u-kv"><span>الإصدار الحالي</span><b id="sVer">—</b></div><div class="setrow" id="sUpdRow" style="margin-top:12px"></div></div></section>';
 h+='<section data-s="about"><div class="card" id="sAbout"><h3>حول البرنامج</h3></div></section>';
 h+='</div></div>';host.innerHTML=h;
 /* نقل عناصر الإعدادات الأصلية كما هي (بنفس المعرّفات والمعالجات) */
 var secs=document.querySelectorAll("#setmodal .setsec");if(secs[0]){secs[0].querySelector("h4")&&secs[0].querySelector("h4").remove();$("sDocs").appendChild(secs[0])}
 if(secs[1]){secs[1].querySelector("h4")&&secs[1].querySelector("h4").remove();$("sBackup").appendChild(secs[1])}
 if($("setMsg"))$("sBackup").appendChild($("setMsg"));
 var abt=document.querySelector("#amodal .abt");if(abt)$("sAbout").appendChild(abt);
 if($("aChk"))$("sUpdRow").appendChild($("aChk"));if($("aStat"))$("sUpdRow").appendChild($("aStat"));
 fillIcons(host);if(window.uIconize)window.uIconize(host);
 $("sLogoK").value=LS.get("uni_logoK","100");$("sLogoA").value=LS.get("uni_logoA","100");$("sLogoShow").checked=LS.get("uni_logoShow","1")!=="0";
 function rngOut(){$("sLogoKo").textContent=$("sLogoK").value+"%";$("sLogoAo").textContent=$("sLogoA").value+"%"}rngOut();
 $("sLogoK").oninput=function(){LS.set("uni_logoK",this.value);rngOut();bgPrev()};$("sLogoA").oninput=function(){LS.set("uni_logoA",this.value);rngOut();bgPrev()};
 $("sLogoShow").onchange=function(){LS.set("uni_logoShow",this.checked?"1":"0");bgPrev()};
 $("sBgDef").onclick=function(){LS.del("uni_banner");bgPrev();window.uiToast("تمت استعادة الخلفية الافتراضية","ok")};
 $("sBgIn").onchange=function(){var f=this.files&&this.files[0];this.value="";if(!f)return;var fr=new FileReader();
  fr.onload=function(){var im=new Image();im.onload=function(){var mw=2560,k=Math.min(1,mw/im.width),c=document.createElement("canvas");c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext("2d").drawImage(im,0,0,c.width,c.height);
    var q=0.86,d=c.toDataURL("image/jpeg",q);while(d.length>2400000&&q>0.5){q-=0.08;d=c.toDataURL("image/jpeg",q)}
    if(!LS.set("uni_banner",d)){window.uiToast("تعذّر حفظ الصورة: مساحة التخزين لا تكفي. جرّب صورة أصغر.","bad");return}bgPrev();window.uiToast("تم تغيير الخلفية","ok")};
   im.onerror=function(){window.uiToast("الملف ليس صورة صالحة","bad")};im.src=fr.result};fr.readAsDataURL(f)}}
function bgPrev(){var p=$("sBgPrev");if(!p)return;p.outerHTML=bannerHtml().replace('class="u-banner"','class="u-bgprev u-banner" id="sBgPrev"');var n=$("sBgPrev");applyBannerVars(n);tick()}
async function renderSettings(){if(!setBuilt)buildSettings();
 document.querySelectorAll("#viewSet [data-sec]").forEach(function(b){b.classList.toggle("on",b.dataset.sec===SETSEC)});
 document.querySelectorAll("#viewSet section[data-s]").forEach(function(s){s.classList.toggle("on",s.dataset.s===SETSEC)});
 if(SETSEC==="cloud"&&window.uiSync)window.uiSync.render($("sCloud"));
 applyTheme();bgPrev();var lg=$("sLogo");if(lg)lg.src=logoSrc();if($("aLogo"))$("aLogo").src=logoSrc();
 var v=(window.UniCloud&&window.UniCloud.cfg.version)||"2.0.0";try{if(window.store&&window.store.appVersion)v=await window.store.appVersion()}catch(e){}
 if($("sVer"))$("sVer").textContent=v;if($("aVer"))$("aVer").textContent="الإصدار "+v;
 if($("aChk"))$("aChk").style.display=window.store&&window.store.checkUpdate?"":"none";
 if($("sUpdRow")&&!(window.store&&window.store.checkUpdate)&&!$("sUpdNa")){var s=document.createElement("small");s.id="sUpdNa";s.className="u-muted";s.textContent="فحص التحديثات غير متاح في هذه النسخة.";$("sUpdRow").appendChild(s)}}
document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("#viewSet [data-sec]");if(b){SETSEC=b.dataset.sec;renderSettings();window.uiOnView&&curV==="set"&&document.querySelectorAll("#u-sidebar [data-go]").forEach(function(x){x.classList.toggle("on",x.dataset.go===(SETSEC==="about"?"about":"settings"))});return}
 var t=e.target.closest&&e.target.closest("#viewSet .u-theme[data-mode]");if(t){setTheme(t.dataset.mode);return}});

/* ---------- أدوات المحررات: تقسيم قابل للسحب، تكبير المعاينة، المجاميع ---------- */
function initSplit(){var fw=+LS.get("uni_formW","0");if(fw>=320)document.documentElement.style.setProperty("--formW",fw+"px");
 document.querySelectorAll(".u-split").forEach(function(sp){sp.setAttribute("role","separator");sp.setAttribute("aria-orientation","vertical");sp.tabIndex=0;
  sp.addEventListener("pointerdown",function(e){e.preventDefault();var wrap=sp.parentNode,r=wrap.getBoundingClientRect();sp.classList.add("drag");sp.setPointerCapture(e.pointerId);
   function mv(ev){var w=Math.round(r.right-ev.clientX-6);w=Math.max(340,Math.min(Math.min(820,r.width-420),w));document.documentElement.style.setProperty("--formW",w+"px");fw=w;var u=U();if(u)u.fit()}
   function up(){sp.classList.remove("drag");sp.removeEventListener("pointermove",mv);sp.removeEventListener("pointerup",up);LS.set("uni_formW",String(fw));var u=U();if(u)u.fit()}
   sp.addEventListener("pointermove",mv);sp.addEventListener("pointerup",up)});
  sp.addEventListener("keydown",function(e){if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;e.preventDefault();var cur=parseInt(getComputedStyle(document.documentElement).getPropertyValue("--formW"))||460;cur+=e.key==="ArrowLeft"?20:-20;cur=Math.max(340,Math.min(820,cur));document.documentElement.style.setProperty("--formW",cur+"px");LS.set("uni_formW",String(cur));var u=U();if(u)u.fit()})})}
var ZS=[0.5,0.6,0.75,0.9,1,1.1,1.25,1.5];
document.addEventListener("click",function(e){var z=e.target.closest&&e.target.closest("[data-zoom]");if(!z)return;var u=U(),a=z.dataset.zoom,c=window.__pvZ;
 if(a==="fit")window.__pvZ=undefined;else{var w=document.querySelector(curV==="m"?"#mpvw":"#pvw"),k=c||Math.min(1,((w&&w.clientWidth)||794)/794),i;
  if(a==="+"){i=ZS.findIndex(function(s){return s>k+0.001});window.__pvZ=ZS[i<0?ZS.length-1:i]}else{for(i=ZS.length-1;i>=0;i--)if(ZS[i]<k-0.001)break;window.__pvZ=ZS[Math.max(0,i)]}}
 if(u)u.fit()});
document.addEventListener("click",function(e){var t=e.target;if(!t.closest)return;
 var m=t.closest("[data-umenu]");if(m){var p=$(m.dataset.umenu);var was=p&&p.hidden;document.querySelectorAll(".u-pop").forEach(function(x){x.hidden=true});if(p)p.hidden=!was;return}
 if(t.closest(".u-pop button")&&!t.closest("#viewP")){document.querySelectorAll(".u-pop").forEach(function(x){x.hidden=true});return}
 if(!t.closest(".u-pop")&&!t.closest('[data-a="pmenu"]'))document.querySelectorAll(".u-pop").forEach(function(x){x.hidden=true})},true);
var sumT=0;
function updSum(){var u=U();if(!u)return;try{
 if(curV==="u"){var t=u.totU(),c=t.cur;$("u-sSub").textContent=c+u.fmt(t.sub);$("u-sDisc").textContent=t.disc?"− "+c+u.fmt(t.disc):"—";$("u-sTax").textContent=t.tax?c+u.fmt(t.tax):"—";$("u-sTot").textContent=c+u.fmt(t.tot)}
 else if(curV==="m"){var m=u.totM(),mc=m.cur,b=$("u-sumM");if(b)b.innerHTML='<span>المجموع</span><b>'+esc(mc+u.fmt(m.sub))+'</b><span>الخصم</span><b>'+(m.disc>0.005?"− "+esc(mc+u.fmt(m.disc)):"—")+'</b><span>الصافي</span><b>'+esc(mc+u.fmt(m.tot))+'</b><span>المدفوع</span><b>'+esc(mc+u.fmt(m.paid))+'</b><span>المتبقي</span><b class="g">'+esc(mc+u.fmt(m.rem))+'</b>'}}catch(e){}}
function sumSoon(){clearTimeout(sumT);sumT=setTimeout(updSum,80)}

/* ---------- الإقلاع ---------- */
function boot(){
 fillIcons(document);applyTheme();tick();setInterval(tick,20000);
 var mini=LS.get("uni_sbmini","0")==="1";document.body.classList.toggle("sb-mini",mini);
 $("u-sbcol").addEventListener("click",function(){if(window.innerWidth<=1180){document.body.classList.toggle("sb-open");return}var m=!document.body.classList.contains("sb-mini");document.body.classList.toggle("sb-mini",m);document.body.__autoMini=false;LS.set("uni_sbmini",m?"1":"0");setTimeout(function(){var u=U();if(u)u.fit()},260)});
 document.querySelectorAll("[data-go]").forEach(function(b){b.addEventListener("click",function(){if(b.closest("#u-sidebar"))document.body.classList.remove("sb-open");go(b.dataset.go)})});
 $("u-more").addEventListener("click",function(e){if(e.target===$("u-more"))closeMore()});
 document.addEventListener("keydown",function(e){if(e.key==="Escape"){closeMore();document.querySelectorAll(".u-pop").forEach(function(x){x.hidden=true});document.body.classList.remove("sb-open")}});
 $("u-theme").addEventListener("click",function(){var m=themeMode(),nx=m==="light"?"dark":m==="dark"?"system":"light";setTheme(nx);window.uiToast("المظهر: "+TNAME[nx],"info",1800)});
 var sf=$("solarFrame");if(sf)sf.addEventListener("load",function(){setTimeout(postTheme,30);setTimeout(postTheme,400)});
 if($("bSet"))$("bSet").onclick=function(){go("settings")};
 if($("bAbout"))$("bAbout").onclick=function(){go("about")};
 (async function(){var v="";try{if(window.store&&window.store.appVersion)v=await window.store.appVersion()}catch(e){}$("u-ver").textContent="الإصدار "+(v||(window.UniCloud&&window.UniCloud.cfg.version)||"2.0.0")})();
 initSplit();
 ["viewU","viewM"].forEach(function(id){var v=$(id);if(v){v.addEventListener("input",sumSoon);v.addEventListener("change",sumSoon);v.addEventListener("click",sumSoon)}});
 ["pv","mpv"].forEach(function(id){var p=$(id);if(p&&window.MutationObserver)new MutationObserver(sumSoon).observe(p,{childList:true,subtree:true,characterData:true})});
 window.addEventListener("resize",function(){if(window.innerWidth>1180)document.body.classList.remove("sb-open")});
 var VS={viewH:"h",viewP:"p",viewL:"l",viewU:"u",viewM:"m",viewS:"s",viewSet:"set",viewAdm:"adm",viewMe:"me",viewClaims:"cl"},vis=null;Object.keys(VS).forEach(function(id){var e=$(id);if(e&&!e.hidden&&!vis)vis=VS[id]});
 if(U()&&vis)window.uiOnView(vis);else if(!U())renderHome();
 var tries=0,iv=setInterval(function(){if(U()||++tries>100){clearInterval(iv);if(U()&&!$("viewH").hidden)window.uiOnView("h")}},50);
 if(window.uIconize)window.uIconize(document.body)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
