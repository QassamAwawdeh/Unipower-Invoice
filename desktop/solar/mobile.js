/* UniPower 2.3 — مصمم المنصات على الهاتف: تبديل الرسم/المدخلات + الرجوع داخل المصمم */
(function(){
"use strict";
var D=document,MQ=matchMedia("(max-width:900px)");
function setPane(p){D.body.setAttribute("data-mpane",p);D.querySelectorAll(".m-spane button").forEach(function(b){b.setAttribute("aria-selected",b.dataset.p===p?"true":"false")});
 try{sessionStorage.setItem("uni_solar_pane",p)}catch(e){}window.scrollTo(0,0);
 /* لوحة الرسم ترصد حجمها بـ ResizeObserver؛ لا نعيد إنشاء المشهد */}
function boot(){var app=D.querySelector(".app");if(!app||D.querySelector(".m-spane"))return;
 var bar=D.createElement("div");bar.className="m-spane";bar.setAttribute("role","tablist");
 bar.innerHTML='<button type="button" role="tab" data-p="stage" aria-selected="true">التصميم والنتائج</button><button type="button" role="tab" data-p="side" aria-selected="false">المدخلات والمقاسات</button>';
 bar.addEventListener("click",function(e){var b=e.target.closest("[data-p]");if(b)setPane(b.dataset.p)});app.parentNode.insertBefore(bar,app);
 var p="stage";try{p=sessionStorage.getItem("uni_solar_pane")||"stage"}catch(e){}setPane(p)}
/* زر الرجوع في أندرويد يمر من التطبيق إلى هنا: نغلق أعلى عنصر مفتوح داخل المصمم */
window.UniSolarBack=function(){
 if(D.fullscreenElement){try{D.exitFullscreen()}catch(e){}return true}
 var dl=[].slice.call(D.querySelectorAll("dialog[open]"));if(dl.length){var d=dl[dl.length-1];var c=d.querySelector("[data-close]");if(c)c.click();else d.close();return true}
 var m=D.querySelector("details.menu[open]");if(m){m.open=false;return true}
 var sim=D.getElementById("vSim");if(sim&&sim.getAttribute("aria-pressed")==="true"){sim.click();return true}
 if(MQ.matches&&D.body.getAttribute("data-mpane")==="side"){setPane("stage");return true}
 return false};
/* الإطار قد يكون من أصل مختلف (عند الاختبار)، فنبلغ التطبيق بحالة «يوجد ما يُغلق» عبر postMessage */
function hasOpen(){return !!(D.fullscreenElement||D.querySelector("dialog[open],details.menu[open]")||(MQ.matches&&D.body.getAttribute("data-mpane")==="side")||((D.getElementById("vSim")||{}).getAttribute&&D.getElementById("vSim").getAttribute("aria-pressed")==="true"))}
var lastS=null;function report(){var o=hasOpen();if(o===lastS)return;lastS=o;try{parent.postMessage({t:"m-state",open:o},"*")}catch(e){}}
new MutationObserver(report).observe(D.documentElement,{attributes:true,subtree:true,attributeFilter:["open","data-mpane","aria-pressed"]});
D.addEventListener("fullscreenchange",report);D.addEventListener("toggle",report,true);
window.addEventListener("message",function(e){var d=e.data;if(d&&d.t==="m-back"){window.UniSolarBack();setTimeout(report,0)}});
setTimeout(report,0);
/* إغلاق القوائم المنسدلة عند الضغط خارجها على اللمس */
D.addEventListener("click",function(e){D.querySelectorAll("details.menu[open]").forEach(function(m){if(!m.contains(e.target))m.open=false})},true);
if(D.readyState==="loading")D.addEventListener("DOMContentLoaded",boot);else boot();
})();
