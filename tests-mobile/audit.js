/* UniPower — فحص تجاوز العرض والنوافذ (أداة تطوير فقط؛ لا تُحمَّل في التطبيق)
   يرجع: تجاوز الصفحة، العناصر الخارجة عن الشاشة (السبب الأول في كل سلسلة)، التمرير الأفقي الداخلي،
   القص، النوافذ المفتوحة وأزرارها، وأهداف اللمس الصغيرة. */
(function(name){
 var de=document.documentElement,vw=de.clientWidth,vh=window.innerHeight;var se=document.scrollingElement||de;var keepY=se.scrollTop;se.scrollLeft=0;window.scrollTo(0,keepY);
 var ALLOW=["#pv","#pvw","#mpv","#mpvw",".paper",".cl-pv","#cl-pages",".cl-page","canvas",".view3d","#solarFrame",".u-chart","svg",".cl-pad",".adm-scroll-ok",".dv-pre"];
 function allowed(el){for(var i=0;i<ALLOW.length;i++){try{if(el.closest(ALLOW[i]))return true}catch(e){}}return false}
 function visible(el){if(!el.getClientRects().length)return false;var cs=getComputedStyle(el);if(cs.visibility==="hidden"||cs.display==="none"||+cs.opacity===0)return false;
  var r=el.getBoundingClientRect();if(r.width<1||r.height<1)return false;if(r.right<-5000||r.left>vw+5000)return false;/* نسخ التصدير المؤقتة */
  if(el.closest("[hidden]"))return false;return true}
 function sel(el){var s=el.tagName.toLowerCase();if(el.id)s+="#"+el.id;if(el.classList&&el.classList.length)s+="."+[].slice.call(el.classList,0,3).join(".");
  var p=el.parentElement,path=[];for(var i=0;i<3&&p&&p!==document.body;i++){path.unshift(p.id?"#"+p.id:(p.classList[0]?"."+p.classList[0]:p.tagName.toLowerCase()));p=p.parentElement}
  return path.join(" > ")+" > "+s}
 function clipAnc(el){for(var a=el.parentElement;a&&a!==document.body&&a!==de;a=a.parentElement){var cs=getComputedStyle(a);if(cs.overflowX!=="visible")return {a:a,ov:cs.overflowX}}return null}
 var all=document.body.querySelectorAll("*"),out=[],clip=[],scrollers=[],small=[];
 for(var i=0;i<all.length;i++){var el=all[i];if(el.tagName==="SCRIPT"||el.tagName==="STYLE"||el.tagName==="OPTION")continue;if(!visible(el))continue;
  var r=el.getBoundingClientRect();var cs=getComputedStyle(el);
  if(/(auto|scroll)/.test(cs.overflowX)&&el.scrollWidth>el.clientWidth+2&&!allowed(el)&&el.clientWidth>0)scrollers.push({el:sel(el),client:el.clientWidth,scroll:el.scrollWidth,over:el.scrollWidth-el.clientWidth});
  var ca=clipAnc(el);
  if(ca){var ar=ca.a.getBoundingClientRect();if(/(auto|scroll)/.test(ca.ov))continue;/* داخل حاوية تمرير: تُحسب الحاوية نفسها */
   if((r.right>ar.right+2||r.left<ar.left-2)&&!allowed(el)&&el.textContent.trim()&&r.width<=ar.width*3){var pe=el.parentElement,pr=pe.getBoundingClientRect();
    if(!(pr.right>ar.right+2||pr.left<ar.left-2))clip.push({el:sel(el),by:sel(ca.a),over:Math.round(Math.max(r.right-ar.right,ar.left-r.left))})}
   if(ar.right<=vw+1&&ar.left>=-1)continue}
  if((r.right>vw+1||r.left<-1)&&!allowed(el)){var p=el.parentElement,pr2=p.getBoundingClientRect();
   if(!(pr2.right>vw+1||pr2.left<-1)||p===document.body)out.push({el:sel(el),w:Math.round(r.width),left:Math.round(r.left),right:Math.round(r.right),over:Math.round(Math.max(r.right-vw,-r.left)),
    minw:cs.minWidth,width:cs.width,ws:cs.whiteSpace,pos:cs.position})}
  if((el.tagName==="BUTTON"||el.getAttribute("role")==="button"||(el.tagName==="A"&&el.getAttribute("href")))&&!allowed(el)){if(r.height<36||r.width<32)small.push(sel(el)+" "+Math.round(r.width)+"x"+Math.round(r.height))}}
 // النوافذ
 var dl=[],DQ=["#u-dlg .box",".uadm-dlg .box","#u-more .sheet","#pmodal .mbox","#modal .mbox","#cmodal .mbox","#smodal .mbox","#amodal .mbox","#setmodal .mbox",".u-bellpop",".u-pop","#u-busy .box","dialog[open]",".mpop"];
 DQ.forEach(function(q){document.querySelectorAll(q).forEach(function(b){if(!visible(b))return;var r=b.getBoundingClientRect();
  function reach(x){/* ظاهر، أو داخل حاوية تمرير عمودي ضمن الشاشة يمكن الوصول إليه بالتمرير */
   var s=x.getBoundingClientRect();if(s.top>=-1&&s.bottom<=vh+1&&s.left>=-1&&s.right<=vw+1)return true;if(s.left<-1||s.right>vw+1)return false;
   for(var a=x.parentElement;a&&a!==document.body;a=a.parentElement){var cs=getComputedStyle(a);if(/(auto|scroll)/.test(cs.overflowY)&&a.scrollHeight>a.clientHeight+1){var ar=a.getBoundingClientRect();if(ar.top>=-1&&ar.bottom<=vh+1)return true}}
   return false}
  var btns=[].filter.call(b.querySelectorAll("button"),visible).map(function(x){return {t:(x.textContent||x.getAttribute("aria-label")||"").trim().slice(0,18),inView:reach(x)}});
  var hidden=btns.filter(function(x){return !x.inView});
  var scrollable=b.scrollHeight>b.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(b).overflowY);
  dl.push({q:q,rect:[Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)],inside:r.left>=-1&&r.top>=-1&&r.right<=vw+1&&r.bottom<=vh+1,buttons:btns.length,offscreenButtons:hidden.map(function(x){return x.t}),scrollable:scrollable,hOver:b.scrollWidth-b.clientWidth})})});
 // ترتيب: الأكبر أولاً + إزالة التكرار
 function uniq(a,k){var s={};return a.filter(function(x){var key=x[k];if(s[key])return false;s[key]=1;return true})}
 out.sort(function(a,b){return b.over-a.over});scrollers.sort(function(a,b){return b.over-a.over});
 return {screen:name,vw:vw,vh:vh,docOver:de.scrollWidth-vw,out:uniq(out,"el").slice(0,25),scrollers:uniq(scrollers,"el").slice(0,15),clipped:uniq(clip,"el").slice(0,15),dialogs:dl,smallTargets:small.length,smallSample:small.slice(0,8)};
})
