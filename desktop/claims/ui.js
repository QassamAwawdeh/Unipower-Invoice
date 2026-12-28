/* UniPower — واجهة المطالبات المالية والأجهزة والكفالات
   القائمة (Dashboard) · المحرر (إدخال يمين + معاينة A4 يسار) · التحصيل والشيكات · سجل الأجهزة والبحث بالرقم التسلسلي · الإعدادات */
(function(){
"use strict";
var CC=window.ClaimsCore,CS=window.ClaimsStore,CD=window.ClaimsDoc;
function U(){return window.UNI}
function P(){return window.PermissionService}
function can(p){var x=P();return x&&x.can?x.can(p):true}
function $(id){return document.getElementById(id)}
function H(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function ic(n,c){return window.uIcon?window.uIcon(n,c||"sm"):""}
function toast(m,k,ms){if(window.uiToast)window.uiToast(m,k,ms)}
function dmy(s){return CD.dmy(s)}
function rid(){return "x"+Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function modal(t,b,ok,o){return window.uiAdmin.modal(t,b,ok,o)}
async function confirmBox(msg,ok,danger){return (await modal("تأكيد",'<p style="white-space:pre-wrap;line-height:1.8">'+H(msg)+'</p>',ok||"متابعة",{danger:!!danger}))===true}
async function askText(title,label,ph,req){var v=await modal(title,'<label class="g-f"><span>'+H(label)+'</span><textarea id="cl-ask" rows="3" placeholder="'+H(ph||"")+'"></textarea></label>',"متابعة",{onOk:function(d){var x=d.querySelector("#cl-ask").value.trim();if(req&&!x)throw new Error("هذا الحقل مطلوب");return x||" "}});return v===null?null:String(v).trim()}

var V={mode:"list",tab:"claims",id:null,q:"",fs:"",fc:"",from:"",to:"",sort:"date_desc",view:"table",cur:"",open:{basic:true,items:true},zoom:null,split:52,hidePv:false,mtab:"form",dirty:0,saveSt:"saved"};
try{var sv=JSON.parse(localStorage.getItem("uni_cl_ui")||"{}");["view","split","zoom","sort"].forEach(function(k){if(sv[k]!=null)V[k]=sv[k]})}catch(e){}
function keepUi(){try{localStorage.setItem("uni_cl_ui",JSON.stringify({view:V.view,split:V.split,zoom:V.zoom,sort:V.sort}))}catch(e){}}

/* ---------- سياق المشروع (من حسابات المشروع الحالية — لا تكرار للإيرادات) ---------- */
var DOCS=null,DOCS_T=0;
async function docs(force){if(!DOCS||force||Date.now()-DOCS_T>4000){DOCS=U()&&U().ready?await U().allDocs():[];DOCS_T=Date.now()}return DOCS}
function proj(id){var u=U();return id&&u?u.getP(id):null}
function claimPays(cl){var p=proj(cl.project),out=[];if(p)(p.pay||[]).forEach(function(x){if(x.claim===cl.id)out.push(x)});((cl.col||{}).payments||[]).forEach(function(x){out.push(x)});return out}
function ctxFor(cl,all,dd){var c=CC,cur=CC.curKey(cl.body&&cl.body.currency),d=CC.dec(cur),p=proj(cl.project),ctx={};
 var col=0;claimPays(cl).forEach(function(x){col+=CC.toMinor(x.a,d)});ctx.claimCollected=col;
 if(p&&dd){var s=U().stats(p,U().docsOf(p.id,dd));if(CC.curKey(p.cur)===cur){ctx.agreement=CC.toMinor(String(Math.round(s.sales*1000)/1000),d);ctx.collected=CC.toMinor(String(Math.round(s.received*1000)/1000),d)-(p.pay||[]).filter(function(x){return x.claim===cl.id}).reduce(function(t,x){return t+CC.toMinor(x.a,d)},0)}
  var other=0;(all||CS.all()).forEach(function(o){if(o.id===cl.id||o.project!==cl.project||o.deleted)return;if(o.status!=="approved"&&o.status!=="issued")return;if(o.id===cl.revOf)return;
   var oc=CC.calc(o,{claimCollected:sumPays(o,d)});other+=Math.max(0,oc.req-oc.collected)});ctx.otherOpen=other}
 return ctx}
function sumPays(cl,d){var s=0;claimPays(cl).forEach(function(x){s+=CC.toMinor(x.a,d)});return s}
function calcOf(cl,dd){return CC.calc(cl,ctxFor(cl,null,dd))}
function stBadge(st){var c={draft:"",pending:"warn",returned:"bad",approved:"info",issued:"ok",cancelled:"bad",superseded:"",archived:""}[st]||"";return '<span class="cl-st '+c+'">'+H(CC.DOC_ST[st]||st)+'</span>'}
function colBadge(k){if(!k)return "";var c={paid:"ok",partial:"info",unpaid:"",overdue:"bad",cheques:"warn"}[k];return '<span class="cl-st '+c+'">'+H(CC.COL_ST[k])+'</span>'}
function noTxt(cl){return cl.number?String(cl.number):"مسودة"}
function editable(cl){return cl.status==="draft"||cl.status==="returned"}
function finOk(){return can("claims.view_financial")}

/* ============================== القائمة ============================== */
async function renderList(){var host=$("viewClaims");if(!host)return;var dd=await docs(),all=CS.all().filter(function(c){return !c.deleted}),fin=finOk(),today=CC.today();
 var rows=all.map(function(cl){var c=calcOf(cl,dd),p=proj(cl.project);return {cl:cl,c:c,p:p,col:CC.collectionStatus(c,cl,today)}});
 // الإحصاءات لكل عملة — المسودات والملغاة والمستبدلة خارج الإجماليات الرسمية
 var by={};rows.forEach(function(r){var k=r.c.cur;var o=by[k]||(by[k]={n:0,issued:0,col:0,rem:0,over:0,pend:0,dec:r.c.dec});o.n++;
  if(r.cl.status==="pending")o.pend++;
  if(r.cl.status==="issued"||r.cl.status==="approved"){o.issued+=r.c.req;o.col+=r.c.collected;o.rem+=r.c.remaining;if(r.col==="overdue")o.over++}});
 var curs=Object.keys(by);if(curs.indexOf(V.cur)<0)V.cur=curs[0]||"₪";var A=by[V.cur]||{n:0,issued:0,col:0,rem:0,over:0,pend:0,dec:2};
 var h='<div class="u-ph"><div><h1>'+ic("file-badge","")+' المطالبات المالية</h1><p>Financial Claims — المطالبات والتحصيل والأجهزة والكفالات</p></div><div class="u-ph-a">'
  +(can("claims.create")||can("claims.create_independent")?'<button type="button" class="pri" data-cl="new">'+ic("plus")+' مطالبة جديدة</button>':'')+'</div></div>';
 h+='<div class="u-tabs cl-tabs">'+[["claims","المطالبات"],["equip","الأجهزة والكفالات"],["cheques","الشيكات والتحصيل"]].concat(can("claims.manage_numbering")||can("settings.manage")?[["settings","إعدادات المطالبات"]]:[])
  .filter(function(t){return t[0]!=="cheques"||fin}).filter(function(t){return t[0]!=="claims"||can("claims.view")}).filter(function(t){return t[0]!=="equip"||can("equipment.view")})
  .map(function(t){return '<button type="button" data-cltab="'+t[0]+'" class="'+(V.tab===t[0]?"on":"")+'">'+t[1]+'</button>'}).join("")+'</div>';
 if(V.tab==="equip"){host.innerHTML=h+equipHtml();bindIcons(host);return}
 if(V.tab==="settings"){host.innerHTML=h+'<div id="cl-set"></div>';bindIcons(host);renderSettings($("cl-set"));return}
 if(V.tab==="cheques"){host.innerHTML=h+chequesHtml(rows);bindIcons(host);return}
 if(curs.length>1)h+='<div class="u-curbar"><span>'+ic("banknote")+' الأرقام بعملة:</span><div class="u-seg">'+curs.map(function(c){return '<button type="button" data-clcur="'+H(c)+'" class="'+(c===V.cur?"on":"")+'">'+H(c)+'</button>'}).join("")+'</div><small class="u-muted">لا تُجمع العملات المختلفة معاً.</small></div>';
 function K(icn,t,v,cls){return '<div class="u-kpi"><div class="k-h"><span class="ki">'+ic(icn)+'</span>'+t+'</div><div class="k-v'+(cls?" "+cls:"")+'">'+v+'</div></div>'}
 var cc={dec:A.dec};h+='<div class="u-kpis cl-kpis">'+K("files","عدد المطالبات",String(rows.filter(function(r){return r.c.cur===V.cur}).length))
  +(fin?K("file-check","إجمالي المطالبات الصادرة",H(V.cur)+" "+CC.fmt(A.issued,A.dec))+K("circle-check","المبالغ المحصّلة",H(V.cur)+" "+CC.fmt(A.col,A.dec),"pos")+K("hourglass","المبالغ المتبقية",H(V.cur)+" "+CC.fmt(A.rem,A.dec)):"")
  +K("alarm-clock","المطالبات المتأخرة",String(A.over),A.over?"neg":"")+K("clock","بانتظار الاعتماد",String(A.pend))+'</div>';
 h+='<div class="cl-tb"><label class="cl-search">'+ic("search")+'<input id="cl-q" type="search" placeholder="رقم المطالبة، الزبون، الهاتف، المشروع، رقم الفاتورة أو عرض السعر، الرقم التسلسلي…" value="'+H(V.q)+'"></label>'
  +'<select id="cl-fs" aria-label="حالة المطالبة"><option value="">كل الحالات</option>'+Object.keys(CC.DOC_ST).map(function(k){return '<option value="'+k+'"'+(V.fs===k?" selected":"")+'>'+CC.DOC_ST[k]+'</option>'}).join("")+'</select>'
  +(fin?'<select id="cl-fc" aria-label="حالة التحصيل"><option value="">كل حالات التحصيل</option>'+Object.keys(CC.COL_ST).map(function(k){return '<option value="'+k+'"'+(V.fc===k?" selected":"")+'>'+CC.COL_ST[k]+'</option>'}).join("")+'</select>':'')
  +'<label class="cl-dt">من <input type="date" id="cl-from" value="'+H(V.from)+'"></label><label class="cl-dt">إلى <input type="date" id="cl-to" value="'+H(V.to)+'"></label>'
  +'<select id="cl-sort" aria-label="الفرز">'+[["date_desc","الأحدث أولاً"],["date_asc","الأقدم أولاً"],["no_desc","الرقم تنازلياً"],["amount_desc","الأعلى قيمة"],["due_asc","الاستحقاق الأقرب"]].filter(function(x){return fin||x[0]!=="amount_desc"}).map(function(x){return '<option value="'+x[0]+'"'+(V.sort===x[0]?" selected":"")+'>'+x[1]+'</option>'}).join("")+'</select>'
  +'<div class="u-seg"><button type="button" data-clview="table" class="'+(effView()==="table"?"on":"")+'" aria-label="جدول">'+ic("table")+'</button><button type="button" data-clview="cards" class="'+(effView()==="cards"?"on":"")+'" aria-label="بطاقات">'+ic("layout-grid")+'</button></div>'
  +(can("claims.export")?'<button type="button" data-cl="csv">'+ic("download")+' تصدير</button>':'')+'<button type="button" data-cl="refresh" aria-label="تحديث">'+ic("refresh-cw")+'</button></div>';
 // تصفية
 var q=V.q.trim().toLowerCase();
 var list=rows.filter(function(r){var cl=r.cl,b=cl.body||{};
  if(V.fs&&cl.status!==V.fs)return false;if(V.fc&&r.col!==V.fc)return false;
  if(V.from&&String(b.date||"")<V.from)return false;if(V.to&&String(b.date||"")>V.to)return false;
  if(curs.length>1&&r.c.cur!==V.cur&&!q)return false;
  if(!q)return true;var hay=[cl.number,b.customer&&b.customer.name,b.customer&&b.customer.phone,b.project&&b.project.name,b.project&&b.project.desc,r.p&&r.p.name,
   b.refs&&b.refs.quote&&b.refs.quote.no].concat((b.refs&&b.refs.invoices||[]).map(function(x){return x.no})).concat((b.annex&&b.annex.rows||[]).map(function(x){return x.serial})).join(" ").toLowerCase();
  return hay.indexOf(q)>=0});
 list.sort(function(a,b){switch(V.sort){case "date_asc":return String(a.cl.body.date).localeCompare(String(b.cl.body.date));case "no_desc":return (b.cl.number||0)-(a.cl.number||0);
  case "amount_desc":return b.c.req-a.c.req;case "due_asc":return String(a.cl.body.dueDate||"9").localeCompare(String(b.cl.body.dueDate||"9"));default:return String(b.cl.body.date).localeCompare(String(a.cl.body.date))||(b.cl.createdAt||0)-(a.cl.createdAt||0)}});
 if(!list.length)h+='<div class="u-empty">'+ic("file-badge","")+'<b>'+(rows.length?"لا توجد مطالبات مطابقة":"لا توجد مطالبات بعد")+'</b><span>'+(rows.length?"غيّر البحث أو الفلاتر.":"أنشئ أول مطالبة من مشروع أو عرض سعر أو فاتورة، أو مطالبة مستقلة.")+'</span></div>';
 else if(effView()==="cards")h+='<div class="cl-cards">'+list.map(function(r){var cl=r.cl,b=cl.body;return '<button type="button" class="cl-card" data-clopen="'+cl.id+'"><div class="t"><b>'+(cl.number?"مطالبة رقم "+cl.number:"مسودة")+'</b>'+stBadge(cl.status)+'</div><div>'+H(b.customer&&b.customer.name||"—")+'</div><small>'+H((r.p&&r.p.name)||(b.project&&b.project.name)||"مطالبة مستقلة")+' · '+dmy(b.date)+'</small>'
  +(fin?'<div class="a"><b>'+H(r.c.cur)+' '+CC.fmt(r.c.req,r.c.dec)+'</b>'+colBadge(r.col)+'</div>':'')+'</button>'}).join("")+'</div>';
 else h+='<div class="cl-tw"><table class="cl-tbl"><thead><tr><th>رقم المطالبة</th><th>التاريخ</th><th>الزبون</th><th>المشروع</th><th>المرجع</th>'+(fin?'<th class="n">القيمة</th><th class="n">المحصّل</th><th class="n">المتبقي</th>':'')+'<th>الاستحقاق</th><th>الحالة</th>'+(fin?'<th>التحصيل</th>':'')+'<th>المنشئ</th><th></th></tr></thead><tbody>'
  +list.map(function(r){var cl=r.cl,b=cl.body,ref=(b.refs&&b.refs.quote&&b.refs.quote.no)||((b.refs&&b.refs.invoices||[])[0]||{}).no||"";
   return '<tr data-clopen="'+cl.id+'"><td><b>'+H(noTxt(cl))+'</b>'+(cl.revision>1?' <small>م'+cl.revision+'</small>':'')+'</td><td dir="ltr">'+dmy(b.date)+'</td><td>'+H(b.customer&&b.customer.name||"—")+'</td><td>'+H((r.p&&r.p.name)||(cl.project?"":"مستقلة"))+'</td><td dir="ltr">'+H(ref)+'</td>'
   +(fin?'<td class="n">'+CC.fmt(r.c.req,r.c.dec)+'</td><td class="n pos">'+CC.fmt(r.c.collected,r.c.dec)+'</td><td class="n">'+CC.fmt(r.c.remaining,r.c.dec)+'</td>':'')
   +'<td dir="ltr">'+dmy(b.dueDate)+'</td><td>'+stBadge(cl.status)+'</td>'+(fin?'<td>'+colBadge(r.col)+'</td>':'')+'<td>'+H(cl.createdByName||cl.createdByLocal||"")+'</td><td><button type="button" class="icon ghost" data-clmenu="'+cl.id+'" aria-label="إجراءات">'+ic("ellipsis-vertical")+'</button></td></tr>'}).join("")+'</tbody></table></div>';
 if(fin)h+=upcomingHtml(rows);
 host.innerHTML=h;bindIcons(host)}
function effView(){return V.view==="cards"||(window.innerWidth<700&&!V.viewSet)?"cards":"table"}
function bindIcons(el){if(window.uIconize)window.uIconize(el)}
function upcomingHtml(rows){var t=CC.today(),lim=CC.addDur(t,Math.max.apply(null,(CS.settings().remind||[7,3,1]).concat([7])),"d"),items=[];
 rows.forEach(function(r){((r.cl.col||{}).cheques||[]).forEach(function(c){if(["received","due","agreed","deposited"].indexOf(c.status)<0||!c.due)return;if(c.due<=lim)items.push({r:r,c:c})})});
 if(!items.length)return "";items.sort(function(a,b){return a.c.due.localeCompare(b.c.due)});
 return '<div class="card cl-up"><h3>'+ic("bell")+' شيكات تستحق قريباً</h3>'+items.slice(0,12).map(function(x){var od=x.c.due<t;return '<div class="cl-upi'+(od?" od":"")+'" data-clopen="'+x.r.cl.id+'"><b dir="ltr">'+dmy(x.c.due)+'</b><span>'+H(x.r.cl.body.customer.name||"")+' · شيك '+H(x.c.no||"")+' · '+H(x.c.bank||"")+'</span><b>'+H(x.r.c.cur)+' '+CC.fmt(CC.toMinor(x.c.amount,x.r.c.dec),x.r.c.dec)+'</b>'+(od?'<span class="cl-st bad">متأخر</span>':'')+'</div>'}).join("")+'</div>'}
function chequesHtml(rows){var all=[];rows.forEach(function(r){((r.cl.col||{}).cheques||[]).forEach(function(c){all.push({r:r,c:c})})});all.sort(function(a,b){return String(a.c.due).localeCompare(String(b.c.due))});
 var t=CC.today(),sum={};all.forEach(function(x){var k=x.r.c.cur,o=sum[k]||(sum[k]={pend:0,col:0,bounced:0,dec:x.r.c.dec}),a=CC.toMinor(x.c.amount,x.r.c.dec);if(x.c.status==="collected")o.col+=a;else if(x.c.status==="bounced")o.bounced+=a;else if(["received","due","deposited"].indexOf(x.c.status)>=0)o.pend+=a});
 var h='<div class="u-kpis cl-kpis">'+Object.keys(sum).map(function(k){var o=sum[k];return '<div class="u-kpi"><div class="k-h">شيكات مستلمة غير محصّلة ('+H(k)+')</div><div class="k-v">'+CC.fmt(o.pend,o.dec)+'</div></div><div class="u-kpi"><div class="k-h">محصّلة ('+H(k)+')</div><div class="k-v pos">'+CC.fmt(o.col,o.dec)+'</div></div><div class="u-kpi"><div class="k-h">مرتجعة ('+H(k)+')</div><div class="k-v neg">'+CC.fmt(o.bounced,o.dec)+'</div></div>'}).join("")+'</div>';
 if(!all.length)return h+'<div class="u-empty"><b>لا توجد شيكات</b></div>';
 return h+'<div class="cl-tw"><table class="cl-tbl"><thead><tr><th>الاستحقاق</th><th>رقم الشيك</th><th>البنك</th><th>صاحب الشيك</th><th>المطالبة</th><th>الزبون</th><th class="n">القيمة</th><th>الحالة</th></tr></thead><tbody>'
  +all.map(function(x){var od=x.c.due&&x.c.due<t&&["received","due","agreed"].indexOf(x.c.status)>=0;return '<tr data-clopen="'+x.r.cl.id+'" class="'+(od?"od":"")+'"><td dir="ltr">'+dmy(x.c.due)+'</td><td dir="ltr">'+H(x.c.no||"")+'</td><td>'+H(x.c.bank||"")+'</td><td>'+H(x.c.holder||"")+'</td><td>'+H(noTxt(x.r.cl))+'</td><td>'+H(x.r.cl.body.customer.name||"")+'</td><td class="n">'+CC.fmt(CC.toMinor(x.c.amount,x.r.c.dec),x.r.c.dec)+'</td><td>'+H(CC.CHQ_ST[x.c.status]||"")+(od?' <span class="cl-st bad">متأخر</span>':'')+'</td></tr>'}).join("")+'</tbody></table></div>'}

/* ============================== الأجهزة والكفالات ============================== */
var EQ={q:"",res:null};
function equipHtml(){var q=EQ.q.trim().toLowerCase(),list=CS.eqAll().filter(function(e){return !e.deleted}),today=CC.today();
 var h='<div class="cl-tb"><label class="cl-search">'+ic("scan-search")+'<input id="cl-eqq" type="search" placeholder="ابحث برقم تسلسلي (Serial Number) أو اسم الجهاز أو الزبون" value="'+H(EQ.q)+'"></label></div>';
 var res=[];
 list.forEach(function(e){var p=proj(e.project),b=e.body||{};var hay=[e.serial,b.name,b.model,b.maker,p&&p.name].join(" ").toLowerCase();if(!q||hay.indexOf(q)>=0)res.push({e:e,p:p,src:"reg"})});
 // الأجهزة المذكورة في ملاحق المطالبات أيضاً
 if(q)CS.all().forEach(function(cl){if(cl.deleted)return;((cl.body.annex||{}).rows||[]).forEach(function(r){if(r.serial&&String(r.serial).toLowerCase().indexOf(q)>=0&&!res.some(function(x){return x.e.serial===r.serial}))res.push({e:{serial:r.serial,body:{name:r.n,model:r.model,warranties:r.warranties||[],installDate:r.installDate},project:cl.project},p:proj(cl.project),cl:cl,src:"claim"})})});
 if(!res.length)return h+'<div class="u-empty">'+ic("cpu","")+'<b>'+(q?"لا يوجد جهاز بهذا الرقم":"لا توجد أجهزة مسجّلة بعد")+'</b><span>تُضاف الأجهزة من تبويب «الأجهزة والكفالات» داخل المشروع، أو من ملحق المطالبة.</span></div>';
 return h+'<div class="cl-tw"><table class="cl-tbl"><thead><tr><th>الجهاز</th><th>الرقم التسلسلي</th><th>الزبون / المشروع</th><th>تاريخ التركيب</th><th>الكفالات</th><th>المطالبة</th></tr></thead><tbody>'
  +res.slice(0,300).map(function(x){var e=x.e,b=e.body||{},cl=x.cl||claimOfEq(e);
   var ws=(b.warranties||[]).map(function(w){var st=w.start||b.installDate,end=w.end||(st?CC.addDur(st,w.dur,w.unit):"");var s=CC.warrantyStatus({start:st,end:end,dur:w.dur,unit:w.unit,status:w.status},today);
    var left=end&&end>=today?daysBetween(today,end):0;return '<div class="cl-war '+s+'">'+H(CC.WAR_T[w.type]||"كفالة")+': '+H(CC.durText(w.dur,w.unit))+(end?' · حتى <span dir="ltr">'+dmy(end)+'</span>':'')+' · '+H(CC.WAR_ST[s])+(left?' ('+remainTxt(left)+')':'')+'</div>'}).join("")||"—";
   return '<tr><td><b>'+H(b.name||"")+'</b><br><small dir="ltr">'+H([b.maker,b.model].filter(Boolean).join(" · "))+'</small></td><td dir="ltr"><b>'+H(e.serial||"—")+'</b></td><td>'+H((x.p&&x.p.name)||"—")+'<br><small>'+H(x.p&&x.p.place||"")+'</small></td><td dir="ltr">'+dmy(b.installDate)+'</td><td>'+ws+'</td><td>'+(cl?'<button type="button" class="ghost" data-clopen="'+cl.id+'">'+H(noTxt(cl))+'</button>':'—')+'</td></tr>'}).join("")+'</tbody></table></div>'}
function claimOfEq(e){var found=null;if(!e.serial)return null;CS.all().forEach(function(cl){if(!found&&!cl.deleted&&((cl.body.annex||{}).rows||[]).some(function(r){return r.serial===e.serial}))found=cl});return found}
function daysBetween(a,b){return Math.round((Date.parse(b)-Date.parse(a))/864e5)}
function remainTxt(d){if(d>=365){var y=Math.floor(d/365),m=Math.floor((d%365)/30);return "متبقي "+y+" سنة"+(m?" و"+m+" شهر":"")}if(d>=30)return "متبقي "+Math.floor(d/30)+" شهر";return "متبقي "+d+" يوم"}

/* ============================== إنشاء مطالبة ============================== */
async function newDialog(preset){
 var opts=[["project","folder-kanban","من مشروع","يجلب الزبون والمشروع والمستندات والدفعات والأجهزة"],["qt","file-text","من عرض سعر","مع الحفاظ على رقمه وتاريخه كمرجع"],["inv","receipt","من فاتورة بيع",""],["ms","wrench","من فاتورة مصانعة",""],["manual","file-plus","مطالبة مستقلة يدوياً","بدون مشروع أو فاتورة"],["copy","copy","نسخ مطالبة سابقة","مسودة جديدة بدون اعتماد أو دفعات"]]
  .filter(function(o){if(o[0]==="manual")return can("claims.create_independent");return can("claims.create")||can("claims.create_independent")});
 var v=await modal("مطالبة مالية جديدة",'<div class="cl-new">'+opts.map(function(o){return '<button type="button" data-k="'+o[0]+'">'+ic(o[1],"")+'<b>'+o[2]+'</b><small>'+o[3]+'</small></button>'}).join("")+'</div>',null,{wide:true,cancel:"إلغاء",onClick:function(e,d){var b=e.target.closest("[data-k]");if(!b)return;d.dataset.pick=b.dataset.k;d.querySelector("[data-x]").click()},onOpen:function(d){window._clPickDlg=d}});
 var d=window._clPickDlg,k=d&&d.dataset.pick;if(!k)return;
 if(k==="manual")return openNew(CC.blank({body:defaultsBody()}));
 if(k==="project")return pickProject();
 if(k==="copy")return pickCopy();
 return pickDoc(k)}
function defaultsBody(){var s=CS.settings(),b={currency:s.currency||"₪",dueDate:s.dueDays?CC.addDur(CC.today(),s.dueDays,"d"):"",terms:s.defaultTerms||""};
 var me=(window.OrganizationService&&OrganizationService.context()&&OrganizationService.context().profile)||{};b.responsible=me.full_name||"";return b}
async function pickProject(pid){var u=U(),ps=(u.projects()||[]).slice().sort(function(a,b){return (b.created||0)-(a.created||0)});
 if(!pid){if(!ps.length){toast("لا توجد مشاريع","warn");return}
  var v=await modal("اختر المشروع",'<label class="g-f"><span>المشروع</span><select id="cl-pp">'+ps.map(function(p){return '<option value="'+H(p.id)+'">'+H(p.name)+(p.place?" — "+H(p.place):"")+'</option>'}).join("")+'</select></label>',"متابعة",{onOk:function(d){return d.querySelector("#cl-pp").value}});
  if(!v||v===true)return;pid=v}
 var p=u.getP(pid);if(!p)return;var dd=await docs(true),ds=u.docsOf(pid,dd).filter(function(x){return x.inc!==false&&!p.excl[x.id]});
 var s=u.stats(p,u.docsOf(pid,dd));
 // اختيار المستندات (لا جمع لعرض السعر مع فاتورته)
 var pick=ds;if(ds.length>1){
  var v2=await modal("المستندات التي تُبنى منها المطالبة",(s.both?'<div class="pwarn">⚠ في المشروع عرض سعر وفاتورة محسوبان معاً. إذا كانا لنفس عملية البيع اختر واحداً فقط — لن تُجمع قيمتاهما.</div>':'')
   +'<div class="cl-chk">'+ds.map(function(x){return '<label><input type="checkbox" value="'+H(x.id)+'" '+(s.both&&x.t==="qt"?"":"checked")+'> '+H(U().TL?U().TL[x.t]||x.t:x.t)+' <b dir="ltr">'+H(x.no||x.id)+'</b> · '+dmy(x.date)+' · '+H(x.cur)+' '+U().fmt(x.sales)+'</label>'}).join("")+'</div>',"إنشاء المطالبة",
   {onOk:function(d){var a=[].map.call(d.querySelectorAll("input:checked"),function(i){return i.value});if(!a.length)throw new Error("اختر مستنداً واحداً على الأقل");return a.join("|")}});
  if(!v2||v2===true)return;var ids=v2.split("|");pick=ds.filter(function(x){return ids.indexOf(x.id)>=0})}
 var cl=CC.blank({project:pid,body:Object.assign(defaultsBody(),{currency:p.cur||"₪",customer:{name:p.name,title:"",phone:p.phone||"",address:p.place||""}})});
 cl.body.project={name:p.name,desc:"",kw:"",kwh:"",installDate:""};
 await fillFromDocs(cl,pick,true);
 cl.fin.prevMode="project";
 openNew(cl)}
async function fillFromDocs(cl,list,short){var items=[],ann=[],quote=null,invs=[];
 for(var i=0;i<list.length;i++){var x=list[i],j=null;try{j=await window.store.load(x.id)}catch(e){}var d=j&&j.data||{};
  if(x.t==="qt"){quote=quote||{no:x.no,date:x.date,id:x.id}}else invs.push({no:x.no,date:x.date,id:x.id,t:x.t});
  cl.body.refs.sources.push({t:x.t,id:x.id,no:x.no,date:x.date});
  var label=x.t==="qt"?"توريد وتركيب نظام الطاقة الشمسية حسب عرض السعر":(x.t==="ms"?"أعمال حسب فاتورة المصانعة رقم "+x.no:"توريد وتركيب حسب الفاتورة رقم "+x.no);
  if(short||cl.fin.mode!=="detailed")items.push({id:rid(),n:label,a:String(Math.round(x.sales*1000)/1000),src:x.t,srcRef:x.no});
  else{var its=x.t==="ms"?[].concat((d.secs||{}).acc||[],(d.secs||{}).iron||[],(d.secs||{}).inst||[]):(d.items||[]);
   its.forEach(function(it){if(!it||!(it.n||it.p))return;items.push({id:rid(),n:it.n||"",q:String(it.q||"1"),p:String(it.p||""),unit:"",src:x.t,srcRef:x.no})});
   if(x.t!=="ms"&&+d.disc)cl.fin.disc={type:"amount",v:String(d.disc)};if(x.t!=="ms"&&+d.tax)cl.fin.tax={mode:"excl",rate:String(d.tax)}}
  // الأجهزة من بنود المستند (اسم/كمية/كفالة) — بدون أسعار شراء
  if(x.t!=="ms")(d.items||[]).forEach(function(it){if(!it||!it.n)return;var w=parseInt(it.w,10);if(!w&&!/[A-Za-z]{2,}|\d+\s*(W|kW|kWh|واط)/i.test(it.n))return;
   ann.push({id:rid(),n:it.n,qty:String(it.q||"1"),serial:"",cat:guessCat(it.n),warranties:w?[{type:"product",dur:w,unit:it.u==="m"?"m":"y"}]:[]})})}
 cl.fin.items=items;cl.body.refs.quote=quote;cl.body.refs.invoices=invs;
 if(!cl.body.annex.rows.length)cl.body.annex.rows=ann;
 if(cl.fin.terms.length===0){var st=CS.settings();if(Array.isArray(st.terms)&&st.terms.length)cl.fin.terms=JSON.parse(JSON.stringify(st.terms)).map(function(t){t.id=rid();return t})}}
function guessCat(n){n=String(n).toLowerCase();if(/لوح|panel|pv|w\b/.test(n))return "panels";if(/انفرتر|إنفرتر|إنفيرتر|inverter/.test(n))return "inverters";if(/بطاري|battery|lifepo/.test(n))return "batteries";if(/bms/.test(n))return "bms";if(/قاطع|حماية|breaker|spd/.test(n))return "protection";if(/عداد|meter/.test(n))return "meters";return "other"}
async function pickDoc(kind){var dd=await docs(true),list=dd.filter(function(x){return x.t===kind}).sort(function(a,b){return String(b.date).localeCompare(String(a.date))});
 if(!list.length){toast("لا توجد مستندات من هذا النوع","warn");return}
 var v=await modal("اختر المستند",'<label class="g-f"><span>'+(kind==="qt"?"عرض السعر":kind==="ms"?"فاتورة المصانعة":"فاتورة البيع")+'</span><select id="cl-pd">'+list.map(function(x){return '<option value="'+H(x.id)+'">'+H(x.no||x.id)+' — '+H(x.cust||"")+' · '+dmy(x.date)+' · '+H(x.cur)+' '+U().fmt(x.sales)+'</option>'}).join("")+'</select></label>'
  +'<label class="g-f"><span>طريقة العرض</span><select id="cl-pm"><option value="short">مختصرة (بند واحد حسب المستند)</option><option value="detailed">تفصيلية (استيراد البنود)</option></select></label>',"متابعة",{onOk:function(d){return d.querySelector("#cl-pd").value+"|"+d.querySelector("#cl-pm").value}});
 if(!v||v===true)return;var id=v.split("|")[0],mode=v.split("|")[1],x=list.filter(function(z){return z.id===id})[0];if(!x)return;
 var u=U(),pm=u.prGet().map[id],p=pm&&pm!=="-"?u.getP(pm):null;
 if(!p&&!can("claims.create_independent")){toast("المستند غير مرتبط بمشروع، وإنشاء مطالبة مستقلة يحتاج صلاحية","bad");return}
 var j=null;try{j=await window.store.load(id)}catch(e){}var d=j&&j.data||{};
 var cl=CC.blank({project:p?p.id:null,body:Object.assign(defaultsBody(),{currency:x.cur||"₪",customer:{name:x.cust||"",title:"",phone:(p&&p.phone)||"",address:d.addr||d.maddr||(p&&p.place)||""}}),fin:{mode:mode}});
 if(p)cl.body.project={name:p.name,desc:"",kw:"",kwh:"",installDate:""};
 await fillFromDocs(cl,[x],mode!=="detailed");openNew(cl)}
async function pickCopy(){var all=CS.all().filter(function(c){return !c.deleted}).sort(function(a,b){return (b.number||0)-(a.number||0)});if(!all.length){toast("لا توجد مطالبات سابقة","warn");return}
 var v=await modal("نسخ مطالبة سابقة",'<label class="g-f"><span>المطالبة</span><select id="cl-pc">'+all.map(function(c){return '<option value="'+c.id+'">'+H(noTxt(c))+' — '+H(c.body.customer.name||"")+' · '+dmy(c.body.date)+'</option>'}).join("")+'</select></label><label class="g-f cl-row"><input type="checkbox" id="cl-ps"> نسخ الأرقام التسلسلية أيضاً (لنفس المشروع فقط)</label>',"نسخ",{onOk:function(d){return d.querySelector("#cl-pc").value+"|"+(d.querySelector("#cl-ps").checked?1:0)}});
 if(!v||v===true)return;var src=CS.get(v.split("|")[0]);if(!src)return;var n=CC.copyOf(src,v.split("|")[1]==="1");n.createdByLocal=myName();openNew(n)}
function myName(){var c=window.OrganizationService&&OrganizationService.context();return (c&&c.profile&&c.profile.full_name)||""}
function openNew(cl){cl.createdByLocal=cl.createdByLocal||myName();CS.put(cl);V.id=cl.id;V.mode="edit";V.open={basic:true,items:true};show();toast("أُنشئت مسودة المطالبة","ok")}

/* ============================== المحرر ============================== */
function cur(){return V.id?CS.get(V.id):null}
function sec(id,title,icon,body,extra){var o=V.open[id];return '<section class="cl-sec'+(o?" open":"")+'" data-sec="'+id+'"><button type="button" class="cl-sh" data-tg="'+id+'" aria-expanded="'+(o?"true":"false")+'">'+ic(icon)+'<b>'+title+'</b>'+(extra||"")+ic("chevron-down")+'</button>'+(o?'<div class="cl-sb">'+body+'</div>':'')+'</section>'}
function inp(path,label,val,type,attrs,ro){return '<label class="g-f"><span>'+label+'</span><input data-p="'+path+'" type="'+(type||"text")+'" value="'+H(val==null?"":val)+'"'+(ro?" disabled":"")+(attrs?" "+attrs:"")+'></label>'}
function sel(path,label,val,opts,ro){return '<label class="g-f"><span>'+label+'</span><select data-p="'+path+'"'+(ro?" disabled":"")+'>'+opts.map(function(o){return '<option value="'+H(o[0])+'"'+(String(val)===String(o[0])?" selected":"")+'>'+H(o[1])+'</option>'}).join("")+'</select></label>'}
function area(path,label,val,ro,rows){return '<label class="g-f"><span>'+label+'</span><textarea data-p="'+path+'" rows="'+(rows||3)+'"'+(ro?" disabled":"")+'>'+H(val||"")+'</textarea></label>'}
function get(o,path){return path.split(".").reduce(function(a,k){return a==null?a:a[k]},o)}
function setP(o,path,v){var ks=path.split("."),x=o;for(var i=0;i<ks.length-1;i++){if(x[ks[i]]==null)x[ks[i]]={};x=x[ks[i]]}x[ks[ks.length-1]]=v}
async function renderEdit(){var cl=cur(),host=$("viewClaims");if(!cl||!host){V.mode="list";return renderList()}
 var dd=await docs(),c=calcOf(cl,dd),ed=editable(cl),fin=finOk(),edFin=ed&&fin&&(can("claims.edit_amounts")||can("claims.edit_discounts")||can("claims.edit_payment_terms")),edHdr=ed&&can("claims.edit"),edAnn=ed&&(can("claims.edit")||can("equipment.manage_serials"));
 var b=cl.body,f=cl.fin,p=proj(cl.project);
 var h='<div class="cl-ebar"><button type="button" data-cl="back">'+ic("arrow-right")+' المطالبات</button><h2>'+(cl.number?"مطالبة مالية رقم "+cl.number:"مطالبة مالية — مسودة")+(cl.revision>1?' <small>مراجعة '+cl.revision+'</small>':'')+'</h2>'+stBadge(cl.status)
  +(fin?colBadge(CC.collectionStatus(c,cl)):"")+'<span class="cl-save" id="cl-save">'+saveTxt()+'</span><span class="sp"></span>'+actionsHtml(cl,c)+'</div>';
 if(cl.reason&&(cl.status==="returned"||cl.status==="cancelled"))h+='<div class="pwarn">'+(cl.status==="returned"?"ملاحظة الإعادة للتعديل: ":"سبب الإلغاء: ")+H(cl.reason)+'</div>';
 if(!ed&&cl.status!=="cancelled")h+='<div class="cl-lock">'+ic("lock")+' هذه المطالبة '+H(CC.DOC_ST[cl.status])+' — المحتوى مقفل'+(cl.status==="issued"&&can("claims.revise")?'. للتعديل أنشئ «مراجعة جديدة».':'.')+'</div>';
 h+='<div class="cl-mtabs"><button type="button" data-mt="form" class="'+(V.mtab==="form"?"on":"")+'">الإدخال</button><button type="button" data-mt="pv" class="'+(V.mtab==="pv"?"on":"")+'">المعاينة</button></div>';
 h+='<div class="cl-ed m-'+V.mtab+(V.hidePv?" nopv":"")+'" style="--cl-split:'+V.split+'%"><div class="cl-form">';
 // 1 المعلومات الأساسية
 h+=sec("basic","المعلومات الأساسية","info",'<div class="cl-g2">'
  +'<label class="g-f"><span>رقم المطالبة</span><input value="'+H(cl.number?cl.number:"يُعطى من الخادم عند الإصدار")+'" disabled></label>'
  +inp("body.date","تاريخ المطالبة",b.date,"date","",!edHdr)+inp("body.issueDate","تاريخ الإصدار",cl.issuedAt?String(cl.issuedAt).slice(0,10):"","date","",true)+inp("body.dueDate","تاريخ الاستحقاق",b.dueDate,"date","",!edHdr)
  +sel("body.currency","العملة",CC.curKey(b.currency),[["₪","شيكل ₪"],["$","دولار $"],["€","يورو €"],["JD","دينار JD"]],!edHdr||!!cl.project)
  +inp("body.responsible","الموظف المسؤول",b.responsible,"text","",!edHdr)+'</div>'
  +'<div class="cl-g2">'+inp("body.refs.quote.no","مرجع عرض السعر",b.refs.quote&&b.refs.quote.no,"text",'dir="ltr"',!edHdr)+inp("body.refs.quote.date","تاريخ عرض السعر",b.refs.quote&&b.refs.quote.date,"date","",!edHdr)
  +inp("body.refs.invtxt","أرقام الفواتير المرتبطة",(b.refs.invoices||[]).map(function(x){return x.no}).join("، "),"text",'dir="ltr"',true)+inp("body.project.installDate","تاريخ التركيب",b.project.installDate,"date","",!edHdr)+'</div>'
  +area("body.internal","ملاحظات داخلية (لا تظهر للزبون)",b.internal,!edHdr,2)
  +'<div class="cl-link">'+ic("folder-kanban")+(p?'<span>مرتبطة بالمشروع: <b>'+H(p.name)+'</b>'+(p.settled?' <span class="cl-st warn">مصفّى</span>':'')+'</span>'+(ed&&can("claims.link_project")?'<button type="button" data-cl="unlink">فك الربط</button>':'')+'<button type="button" data-cl="goproj">فتح المشروع</button>'
   :'<span>مطالبة مستقلة (غير مرتبطة بمشروع)</span>'+(can("claims.link_project")&&cl.status!=="cancelled"?'<button type="button" data-cl="link">ربط بمشروع موجود</button>':'')+(can("claims.link_project")&&can("projects.create")?'<button type="button" data-cl="mkproj">إنشاء مشروع منها</button>':''))+'</div>');
 // 2 الزبون
 h+=sec("cust","بيانات الزبون","user",'<div class="cl-g2">'+inp("body.customer.title","اللقب",b.customer.title,"text",'placeholder="السيد / السيدة / الشركة"',!edHdr)+inp("body.customer.name","اسم الزبون",b.customer.name,"text","",!edHdr)
  +inp("body.customer.phone","رقم الهاتف",b.customer.phone,"tel",'dir="ltr"',!edHdr)+inp("body.customer.address","العنوان",b.customer.address,"text","",!edHdr)+'</div>');
 // 3 المشروع
 h+=sec("proj","بيانات المشروع","sun",'<div class="cl-g2">'+inp("body.project.name","اسم المشروع",b.project.name,"text","",!edHdr)+inp("body.project.desc","وصف المشروع (يظهر في المطالبة)",b.project.desc,"text",'placeholder="هايبرد 8 kW + تخزين 32 kWh"',!edHdr)
  +inp("body.project.kw","قدرة النظام kW",b.project.kw,"text",'dir="ltr" inputmode="decimal"',!edHdr)+inp("body.project.kwh","سعة التخزين kWh",b.project.kwh,"text",'dir="ltr" inputmode="decimal"',!edHdr)+'</div>'
  +(edHdr&&(b.project.kw||b.project.kwh)&&!b.project.desc?'<button type="button" data-cl="mkdesc">توليد الوصف من القدرة والسعة</button>':''));
 if(fin){
  // 4 البنود
  h+=sec("items","تفاصيل المطالبة","list",itemsHtml(cl,c,edFin&&can("claims.edit_amounts")),'<span class="cl-sum">'+H(c.cur)+' '+CC.fmt(c.total,c.dec)+'</span>');
  // 5 الدفعات السابقة والموقف المالي
  h+=sec("prev","الدفعات السابقة والموقف المالي","wallet",prevHtml(cl,c,edFin));
  // 6 الخصومات والضرائب ونوع المطالبة
  h+=sec("disc","الخصومات والضرائب ونوع المطالبة","percent",'<div class="cl-g2">'
   +sel("fin.disc.type","نوع الخصم",f.disc.type||"amount",[["amount","مبلغ ثابت"],["pct","نسبة مئوية %"]],!(ed&&can("claims.edit_discounts")))+inp("fin.disc.v","قيمة الخصم",f.disc.v,"text",'dir="ltr" inputmode="decimal"',!(ed&&can("claims.edit_discounts")))
   +sel("fin.tax.mode","الضريبة",f.tax.mode||"none",[["none","بدون احتساب ضريبة"],["excl","أسعار غير شاملة (تُضاف الضريبة)"],["incl","أسعار شاملة للضريبة"]],!edFin)+inp("fin.tax.rate","نسبة الضريبة %",f.tax.rate,"text",'dir="ltr" inputmode="decimal"',!edFin||f.tax.mode==="none")
   +sel("fin.type","نوع المطالبة",f.type||"full",[["full","بكامل المبلغ المستحق"],["partial","بجزء من المبلغ"],["pct","بنسبة من الاتفاق"],["final","مطالبة نهائية"],["stage","حسب مرحلة التنفيذ"]],!(ed&&can("claims.edit_amounts")))
   +(f.type==="partial"||f.type==="stage"?inp("fin.reqAmount","المبلغ المطلوب",f.reqAmount,"text",'dir="ltr" inputmode="decimal"',!(ed&&can("claims.edit_amounts"))):(f.type==="pct"?inp("fin.reqPct","النسبة من الاتفاق %",f.reqPct,"text",'dir="ltr" inputmode="decimal"',!(ed&&can("claims.edit_amounts"))):'<span></span>'))
   +(f.type==="stage"?inp("fin.stage","المرحلة",f.stage,"text",'placeholder="عند التركيب"',!(ed&&can("claims.edit_amounts"))):'')+'</div>'+discLimitWarn(cl,c));
  // 7 طريقة الدفع
  h+=sec("terms","طريقة الدفع","credit-card",termsHtml(cl,c,ed&&can("claims.edit_payment_terms")),c.termsOk?'':'<span class="cl-st bad">المجموع لا يساوي المطلوب</span>')}
 // 8 الأجهزة
 h+=sec("annex","الأجهزة والأرقام التسلسلية","cpu",annexHtml(cl,edAnn),'<span class="cl-sum">'+((b.annex.rows||[]).length)+' صنف</span>');
 // 9 الكفالات
 h+=sec("war","الكفالات","shield-check",warHtml(cl,ed&&(can("warranties.edit")||can("claims.edit"))));
 // 10 الشروط
 h+=sec("terms2","الشروط والملاحظات","notebook-text",area("body.terms","الشروط (تظهر في المطالبة)",b.terms,!edHdr,3)+area("body.notes","ملاحظات (تظهر في المطالبة)",b.notes,!edHdr,2));
 // 11 التوقيع والختم
 h+=sec("sign","التوقيع والختم","pen-line",signHtml(cl,edHdr));
 // 12 إعدادات الطباعة
 h+=sec("print","إعدادات الطباعة","printer",printHtml(cl));
 // التحصيل (بعد الاعتماد/الإصدار)
 if(fin&&(cl.status==="issued"||cl.status==="approved"||((cl.col||{}).cheques||[]).length))h+=sec("col","التحصيل والشيكات","banknote",collectHtml(cl,c),'<span class="cl-sum">محصّل '+CC.fmt(c.collected,c.dec)+'</span>');
 if(cl.revOf||(cl.files||[]).length)h+=sec("hist","المراجعات والملفات","history",histHtml(cl));
 h+='</div><div class="cl-split" data-cl="split" title="اسحب لتغيير العرض" aria-hidden="true"></div><div class="cl-pvw"><div class="cl-pvbar"><button type="button" data-z="-" aria-label="تصغير">'+ic("zoom-out")+'</button><span id="cl-zl"></span><button type="button" data-z="+" aria-label="تكبير">'+ic("zoom-in")+'</button><button type="button" data-z="fit">ملاءمة</button><span class="sp"></span><span id="cl-pgs"></span><button type="button" data-cl="fs" aria-label="ملء الشاشة">'+ic("maximize")+'</button><button type="button" data-cl="hidepv" aria-label="إخفاء المعاينة">'+ic("panel-left-close")+'</button></div><div class="cl-pv" id="cl-pv"><div class="cl-pages" id="cl-pages"></div></div></div></div>';
 if(V.hidePv)h+='<button type="button" class="cl-showpv" data-cl="showpv">'+ic("panel-left-open")+' إظهار المعاينة</button>';
 host.innerHTML=h;bindIcons(host);await renderPreview(cl,c)}
function saveTxt(){var us=window.UniSync&&UniSync.state?UniSync.state():null,m={saving:["loader","جاري الحفظ…"],saved:["hard-drive","محفوظ محلياً"],error:["circle-alert","تعذّر الحفظ"]}[V.saveSt]||["hard-drive","محفوظ محلياً"];
 if(V.saveSt==="saved"&&us&&us.ready){if(us.status==="ok"&&!us.pending)m=["cloud-check","متزامن سحابياً"];else if(us.status==="offline"||us.pending)m=["cloud-upload","بانتظار المزامنة"]}
 return ic(m[0])+m[1]}
function itemsHtml(cl,c,ed){var f=cl.fin,det=f.mode==="detailed";
 var h='<div class="cl-row"><div class="u-seg"><button type="button" data-cl="mode" data-v="short" class="'+(!det?"on":"")+'"'+(ed?"":" disabled")+'>مختصرة (# | البيان | المبلغ)</button><button type="button" data-cl="mode" data-v="detailed" class="'+(det?"on":"")+'"'+(ed?"":" disabled")+'>تفصيلية</button></div>'
  +(det?'<label class="cl-ck"><input type="checkbox" data-p="fin.hideUnit"'+(f.hideUnit?" checked":"")+(ed?"":" disabled")+'> إخفاء أسعار الوحدات عند الطباعة</label>':'')+'</div>';
 h+='<div class="cl-items" id="cl-items">'+(f.items||[]).map(function(it,i){var a=c.lines[i]?c.lines[i].a:0,k=it.kind||"item";
  if(k==="sub"||k==="note")return '<div class="cl-it '+k+'" draggable="'+(ed?"true":"false")+'" data-i="'+i+'"><span class="dh">'+ic("grip-vertical")+'</span><input data-ip="'+i+'.n" value="'+H(it.n)+'" placeholder="'+(k==="sub"?"عنوان فرعي":"ملاحظة")+'"'+(ed?"":" disabled")+'>'+(ed?itBtns(i):'')+'</div>';
  return '<div class="cl-it" draggable="'+(ed?"true":"false")+'" data-i="'+i+'"><span class="dh">'+ic("grip-vertical")+'</span><span class="no">'+(i+1)+'</span>'
   +'<div class="f"><input data-ip="'+i+'.n" value="'+H(it.n)+'" placeholder="البيان / الصنف" list="cl-cat"'+(ed?"":" disabled")+'>'+(det?'<input data-ip="'+i+'.desc" value="'+H(it.desc||"")+'" placeholder="الوصف" class="sm"'+(ed?"":" disabled")+'>':'')+'</div>'
   +(det?'<input data-ip="'+i+'.q" value="'+H(it.q||"")+'" placeholder="الكمية" class="q" dir="ltr" inputmode="decimal"'+(ed?"":" disabled")+'><input data-ip="'+i+'.unit" value="'+H(it.unit||"")+'" placeholder="الوحدة" class="u"'+(ed?"":" disabled")+'><input data-ip="'+i+'.p" value="'+H(it.p||"")+'" placeholder="سعر الوحدة" class="pr" dir="ltr" inputmode="decimal"'+(ed?"":" disabled")+'><b class="tot" dir="ltr">'+CC.fmt(a,c.dec)+'</b>'
       :'<input data-ip="'+i+'.a" value="'+H(it.a||"")+'" placeholder="المبلغ" class="pr" dir="ltr" inputmode="decimal"'+(ed?"":" disabled")+'>')
   +(it.src?'<span class="src" title="مصدر المبلغ">'+H({qt:"عرض سعر",inv:"فاتورة",ms:"مصانعة",extra:"إضافي",manual:"يدوي",catalog:"الأصناف"}[it.src]||it.src)+(it.srcRef?' '+H(it.srcRef):'')+'</span>':'')
   +(it.src==="extra"||it.src==="manual"?'<select data-ip="'+i+'.toProject" class="tp" title="أثر البند على قيمة المشروع"'+(ed?"":" disabled")+'><option value="">للمطالبة فقط</option><option value="requested"'+(it.toProject==="requested"?" selected":"")+'>طلب إضافته لقيمة المشروع</option>'+(it.toProject==="applied"?'<option value="applied" selected>أُضيف للمشروع</option>':'')+'</select>':'')
   +(ed?itBtns(i):'')+'<input data-ip="'+i+'.note" value="'+H(it.note||"")+'" placeholder="ملاحظة تحت البند (اختياري)" class="nt"'+(ed?"":" disabled")+'></div>'}).join("")+'</div>';
 if(ed)h+='<div class="cl-row cl-add"><button type="button" data-cl="additem">'+ic("plus")+' بند</button><button type="button" data-cl="addextra">'+ic("plus")+' عمل إضافي</button><button type="button" data-cl="addsub">'+ic("heading")+' عنوان فرعي</button><button type="button" data-cl="addnote">'+ic("message-square")+' ملاحظة</button>'
  +'<select data-cl="extra-preset" aria-label="أعمال إضافية جاهزة"><option value="">+ أعمال إضافية شائعة…</option>'+["أعمال حديد","تمديدات كهربائية","أعمال مدنية","نقل","رافعة / ونش","كوابل","قواطع","تعديلات على النظام","أجور إضافية","مواد أخرى"].map(function(x){return '<option>'+x+'</option>'}).join("")+'</select></div>';
 var cat=(U()&&U().catGet&&U().catGet())||[];h+='<datalist id="cl-cat">'+cat.slice(0,400).map(function(x){return '<option value="'+H(x.n)+'">'}).join("")+'</datalist>';
 h+='<div class="cl-tots"><div><span>مجموع البنود</span><b>'+CC.fmt(c.sub,c.dec)+'</b></div>'+(c.extras?'<div><span>منها أعمال إضافية</span><b>'+CC.fmt(c.extras,c.dec)+'</b></div>':'')+(c.disc?'<div class="neg"><span>الخصم</span><b>'+CC.fmt(c.disc,c.dec)+' -</b></div>':'')+(c.tax?'<div><span>الضريبة</span><b>'+CC.fmt(c.tax,c.dec)+'</b></div>':'')+'<div class="big"><span>إجمالي المطالبة</span><b>'+H(c.cur)+' '+CC.fmt(c.total,c.dec)+'</b></div></div>';
 if(cl.status==="approved"||cl.status==="issued"){var rq=(cl.fin.items||[]).filter(function(it){return it.toProject==="requested"&&!((cl.col||{}).applied||{})[it.id]});
  if(rq.length&&cl.project)h+='<div class="cl-note">'+ic("info")+' '+rq.length+' بند إضافي مطلوب إضافته لقيمة المشروع.'+(can("claims.update_project_value")?' <button type="button" data-cl="applyvalue">إضافتها للمشروع (بموافقة صريحة)</button>':' يحتاج صلاحية «تعديل قيمة المشروع من مطالبة».')+'</div>'}
 return h}
function itBtns(i){var n=((cur()||{}).fin||{}).items||[];return '<span class="ib">'+(i>0?'<button type="button" class="icon ghost" data-ia="up" data-i="'+i+'" aria-label="نقل البند للأعلى">'+ic("arrow-up")+'</button>':'')+(i<n.length-1?'<button type="button" class="icon ghost" data-ia="down" data-i="'+i+'" aria-label="نقل البند للأسفل">'+ic("arrow-down")+'</button>':'')+'<button type="button" class="icon ghost" data-ia="dup" data-i="'+i+'" aria-label="نسخ البند">'+ic("copy")+'</button><button type="button" class="icon ghost" data-ia="del" data-i="'+i+'" aria-label="حذف البند">'+ic("trash-2")+'</button></span>'}
function prevHtml(cl,c,ed){var f=cl.fin,p=proj(cl.project),h='<div class="cl-g2">'+sel("fin.prevMode","الدفعات السابقة في المطالبة",f.prevMode||"none",[["none","لا تُذكر"],["project","من حسابات المشروع (المحصّل فعلياً)"],["manual","إدخال يدوي"]].filter(function(x){return x[0]!=="project"||p}),!ed)
  +(f.prevMode==="manual"?inp("fin.prevPaid","قيمة الدفعات السابقة",f.prevPaid,"text",'dir="ltr" inputmode="decimal"',!ed):'<span></span>')+'</div>';
 var M=function(x){return x==null?"—":CC.fmt(x,c.dec)};
 h+='<div class="cl-fin">'+(c.agreement!=null?'<div><span>قيمة الاتفاق المعتمدة (من حسابات المشروع)</span><b>'+M(c.agreement)+'</b></div>':'<div><span>قيمة الاتفاق</span><b>'+(p?"عملة المشروع مختلفة":"مطالبة مستقلة")+'</b></div>')
  +'<div><span>قيمة الإضافات في هذه المطالبة</span><b>'+M(c.extras)+'</b></div><div><span>قيمة الخصومات</span><b>'+M(c.disc)+'</b></div><div><span>قيمة الضريبة</span><b>'+M(c.tax)+'</b></div><div><span>إجمالي المطالبة</span><b>'+M(c.total)+'</b></div>'
  +(c.agreement!=null?'<div><span>المحصّل فعلياً على المشروع</span><b class="pos">'+M(ctxFor(cl,null,DOCS).collected)+'</b></div><div><span>المطالبات السارية غير المحصّلة</span><b>'+M(ctxFor(cl,null,DOCS).otherOpen)+'</b></div><div><span>المتبقي على المشروع</span><b>'+M(c.projRemaining)+'</b></div><div><span>المتاح للمطالبة الجديدة</span><b class="'+(c.overAvailable?"neg":"")+'">'+M(c.available)+'</b></div>':'')
  +'<div class="big"><span>قيمة المطالبة الحالية</span><b>'+H(c.cur)+' '+M(c.req)+'</b></div>'+(c.afterThis!=null?'<div><span>المتبقي بعد تحصيلها</span><b>'+M(c.afterThis)+'</b></div>':'')+'</div>';
 if(c.overAvailable)h+='<div class="pwarn">⚠ قيمة المطالبة أكبر من المتاح على المشروع (بعد طرح المحصّل والمطالبات السارية). راجع المبالغ — المطالبة لا تُعتبر إيراداً جديداً.</div>';
 if(c.chequesPending>0&&c.uncovered<=0)h+='<div class="pwarn">المبلغ المتبقي مغطّى بشيكات سارية — لا تُصدر مطالبة إضافية على نفس المبلغ.</div>';
 h+='<p class="u-muted" style="font-size:12px">إنشاء المطالبة أو اعتمادها أو طباعتها لا يسجّل دفعة ولا يضيف مبيعات أو أرباحاً، ولا يغيّر قيمة المشروع أو التصفية.</p>';
 return h}
function discLimitWarn(cl,c){var lim=(CS.settings().maxDisc||{})[(P()&&P().role&&P().role())||""];if(lim==null||lim===""||!c.sub)return "";var pct=c.disc*100/c.sub;
 return pct>parseFloat(lim)+1e-9?'<div class="pwarn">⚠ الخصم ('+pct.toFixed(2)+'%) أعلى من الحد المسموح لدورك ('+H(lim)+'%) — لن يُسمح بالإرسال للاعتماد.</div>':''}
function termsHtml(cl,c,ed){var cur=c.cur,h='<div class="cl-terms">'+(cl.fin.terms||[]).map(function(t,i){var x=c.terms[i]||{a:0};
  return '<div class="cl-term"><select data-tp="'+i+'.m"'+(ed?"":" disabled")+'>'+Object.keys(CC.PAY_M).map(function(k){return '<option value="'+k+'"'+(t.m===k?" selected":"")+'>'+CC.PAY_M[k]+'</option>'}).join("")+'</select>'
   +'<label>%<input data-tp="'+i+'.pct" value="'+H(t.by==="pct"?t.pct:(c.req?(Math.round(x.a*10000/c.req)/100):""))+'" dir="ltr" inputmode="decimal"'+(ed?"":" disabled")+'></label>'
   +'<label>المبلغ<input data-tp="'+i+'.a" value="'+H(t.by==="pct"?CC.fromMinor(x.a,c.dec).replace(/\.0+$/,""):t.a)+'" dir="ltr" inputmode="decimal"'+(ed?"":" disabled")+'></label>'
   +'<input data-tp="'+i+'.note" value="'+H(t.note||"")+'" placeholder="الوصف الظاهر (مثال: شيكات لمدة 6 أشهر من تاريخ تركيب النظام)" class="nt"'+(ed?"":" disabled")+'>'
   +(ed?'<button type="button" class="icon ghost" data-ta="del" data-i="'+i+'" aria-label="حذف">'+ic("trash-2")+'</button>':'')
   +((t.m==="cheques"||t.m==="monthly")&&can("claims.manage_cheques")?'<button type="button" data-ta="sched" data-i="'+i+'">'+ic("calendar-range")+' جدول '+(t.m==="cheques"?"شيكات":"أقساط")+'</button>':'')+'</div>'}).join("")+'</div>';
 if(ed)h+='<div class="cl-row"><button type="button" data-cl="addterm">'+ic("plus")+' طريقة دفع</button><button type="button" data-cl="halves">50% / 50%</button><button type="button" data-cl="oneterm">دفعة واحدة 100%</button></div>';
 h+='<div class="cl-row"><span>مجموع طرق الدفع: <b dir="ltr">'+CC.fmt(c.termsSum,c.dec)+'</b> من <b dir="ltr">'+CC.fmt(c.req,c.dec)+'</b> '+(c.termsOk?'<span class="cl-st ok">مطابق</span>':'<span class="cl-st bad">غير مطابق</span>')+'</span></div>'
  +'<p class="u-muted" style="font-size:12px">شروط الدفع المتفق عليها ليست تحصيلاً. فرق التقريب يُضاف تلقائياً على آخر بند عند الإدخال بالنسب.</p>';
 return h}
function annexHtml(cl,ed){var a=cl.body.annex,rows=a.rows||[];
 var h='<div class="cl-ann">'+rows.map(function(r,i){return '<div class="cl-ar" data-i="'+i+'"><div class="cl-g3">'
  +'<label class="g-f"><span>التصنيف</span><select data-ap="'+i+'.cat"'+(ed?"":" disabled")+'>'+Object.keys(CC.EQ_CAT).map(function(k){return '<option value="'+k+'"'+(r.cat===k?" selected":"")+'>'+CC.EQ_CAT[k]+'</option>'}).join("")+'</select></label>'
  +'<label class="g-f wide"><span>الصنف</span><input data-ap="'+i+'.n" value="'+H(r.n||"")+'"'+(ed?"":" disabled")+'></label>'
  +'<label class="g-f"><span>الشركة المصنعة</span><input data-ap="'+i+'.maker" value="'+H(r.maker||"")+'" dir="ltr"'+(ed?"":" disabled")+'></label>'
  +'<label class="g-f"><span>الموديل</span><input data-ap="'+i+'.model" value="'+H(r.model||"")+'" dir="ltr"'+(ed?"":" disabled")+'></label>'
  +'<label class="g-f"><span>القدرة/السعة</span><input data-ap="'+i+'.power" value="'+H(r.power||"")+'" dir="ltr"'+(ed?"":" disabled")+'></label>'
  +'<label class="g-f"><span>المواصفات</span><input data-ap="'+i+'.specs" value="'+H(r.specs||"")+'" dir="ltr" placeholder="LiFePO4 · IP65 · 8000 دورة"'+(ed?"":" disabled")+'></label>'
  +'<label class="g-f"><span>الكمية</span><input data-ap="'+i+'.qty" value="'+H(r.qty||"1")+'" dir="ltr" inputmode="numeric"'+(ed?"":" disabled")+'></label>'
  +'<label class="g-f wide"><span>الرقم التسلسلي</span><input data-ap="'+i+'.serial" value="'+H(r.serial||"")+'" dir="ltr" class="mono" autocomplete="off" spellcheck="false"'+(ed?"":" disabled")+'></label>'
  +'<label class="g-f"><span>تاريخ التركيب</span><input type="date" data-ap="'+i+'.installDate" value="'+H(r.installDate||"")+'"'+(ed?"":" disabled")+'></label>'
  +'<label class="g-f wide"><span>ملاحظات</span><input data-ap="'+i+'.notes" value="'+H(r.notes||"")+'"'+(ed?"":" disabled")+'></label></div>'
  +(dupSerial(cl,r)?'<div class="pwarn">⚠ الرقم التسلسلي '+H(r.serial)+' مسجّل كتركيب نشط في مشروع آخر — يلزم نقل موثّق.</div>':'')
  +(ed?'<div class="cl-row"><button type="button" class="ghost" data-aa="dup" data-i="'+i+'">'+ic("copy")+' نسخ</button>'+(parseInt(r.qty,10)>1?'<button type="button" class="ghost" data-aa="split" data-i="'+i+'">'+ic("split")+' فصل لكل قطعة رقمها التسلسلي</button>':'')+'<button type="button" class="ghost" data-aa="del" data-i="'+i+'">'+ic("trash-2")+' حذف</button></div>':'')+'</div>'}).join("")+'</div>';
 if(ed)h+='<div class="cl-row cl-add"><button type="button" data-cl="addann">'+ic("plus")+' جهاز</button><button type="button" data-cl="paste">'+ic("clipboard-paste")+' لصق أرقام تسلسلية</button><button type="button" data-cl="importeq">'+ic("download")+' استيراد من</button>'
  +'<label class="btn">'+ic("file-spreadsheet")+' استيراد CSV/Excel<input type="file" accept=".csv,.txt,.xlsx" data-cl="csvimp" hidden></label></div>';
 if(cl.project&&(can("equipment.create")||can("equipment.manage_serials"))&&rows.length)h+='<div class="cl-row"><button type="button" data-cl="toreg">'+ic("database")+' حفظ الأجهزة في سجل أجهزة المشروع</button></div>';
 h+='<p class="u-muted" style="font-size:12px">الرقم التسلسلي يُحفظ كنص كما هو (لا تُحذف الأصفار في بدايته). كل بطارية بسطر ورقم مستقل حتى لو كانت من نفس الموديل؛ الألواح يمكن عرضها مجمّعة.</p>';
 return h}
function dupSerial(cl,r){if(!r.serial)return false;var s=String(r.serial).toLowerCase();return CS.eqAll().some(function(e){return !e.deleted&&e.active!==false&&String(e.serial||"").toLowerCase()===s&&e.project&&e.project!==cl.project})}
function warHtml(cl,ed){var rows=cl.body.annex.rows||[];if(!rows.length)return '<p class="u-muted">أضف الأجهزة أولاً في قسم «الأجهزة والأرقام التسلسلية».</p>';
 var h=rows.map(function(r,i){var ws=r.warranties||[];return '<div class="cl-wr"><b>'+H(r.n||("صنف "+(i+1)))+'</b>'+ws.map(function(w,j){return '<div class="cl-wl">'
   +'<select data-wp="'+i+'.'+j+'.type"'+(ed?"":" disabled")+'>'+Object.keys(CC.WAR_T).map(function(k){return '<option value="'+k+'"'+(w.type===k?" selected":"")+'>'+CC.WAR_T[k]+'</option>'}).join("")+'</select>'
   +'<input data-wp="'+i+'.'+j+'.dur" value="'+H(w.dur||"")+'" dir="ltr" inputmode="numeric" class="q" placeholder="المدة"'+(ed?"":" disabled")+'>'
   +'<select data-wp="'+i+'.'+j+'.unit"'+(ed?"":" disabled")+'><option value="y"'+(w.unit!=="m"&&w.unit!=="d"?" selected":"")+'>سنة</option><option value="m"'+(w.unit==="m"?" selected":"")+'>شهر</option><option value="d"'+(w.unit==="d"?" selected":"")+'>يوم</option></select>'
   +'<select data-wp="'+i+'.'+j+'.basis"'+(ed?"":" disabled")+'><option value="install">من تاريخ التركيب</option><option value="purchase"'+(w.basis==="purchase"?" selected":"")+'>من تاريخ الشراء</option><option value="delivery"'+(w.basis==="delivery"?" selected":"")+'>من تاريخ التسليم</option><option value="custom"'+(w.basis==="custom"?" selected":"")+'>تاريخ مخصص</option></select>'
   +(w.basis==="custom"?'<input type="date" data-wp="'+i+'.'+j+'.start" value="'+H(w.start||"")+'"'+(ed?"":" disabled")+'>':'')
   +'<input data-wp="'+i+'.'+j+'.party" value="'+H(w.party||"")+'" placeholder="الجهة المسؤولة"'+(ed?"":" disabled")+'>'
   +'<input data-wp="'+i+'.'+j+'.label" value="'+H(w.label||"")+'" placeholder="نص بديل في الملحق (مثل: على اللوح)"'+(ed?"":" disabled")+'>'
   +(ed?'<button type="button" class="icon ghost" data-wa="del" data-i="'+i+'" data-j="'+j+'" aria-label="حذف">'+ic("x")+'</button>':'')+'</div>'}).join("")
  +(ed?'<button type="button" class="ghost" data-wa="add" data-i="'+i+'">'+ic("plus")+' كفالة</button>':'')+'</div>'}).join("");
 h+=area("body.annex.note","ملاحظة في نهاية الملحق",cl.body.annex.note||CS.settings().warrantyNote||"تسري الكفالات حسب شروط الشركات المصنّعة، وتبدأ من تاريخ تركيب النظام.",!ed,2);
 h+='<p class="u-muted" style="font-size:12px">لا قيم ثابتة لكل المنتجات: الكفالة تُجلب من بيانات الصنف أو تُدخل يدوياً، ويمكن أكثر من كفالة للجهاز (منتج + إنتاج).</p>';
 return h}
function signHtml(cl,ed){var b=cl.body,s=b.sig||{},approved=cl.status==="approved"||cl.status==="issued";
 var h='<div class="cl-g2">'+inp("body.signer.name","اسم المفوّض بالتوقيع",b.signer.name,"text","",!ed)+inp("body.signer.title","صفته الوظيفية",b.signer.title,"text","",!ed)+'</div>';
 h+='<div class="cl-sigs"><div><b>توقيع الزبون</b>'+(s.customer?'<img src="'+H(s.customer)+'" alt="توقيع الزبون">':'<span class="u-muted">لا يوجد</span>')
  +'<div class="cl-row"><button type="button" data-cl="sigcust">'+ic("pen-line")+' توقيع بالإصبع/الماوس</button><label class="btn">'+ic("image")+' إرفاق نسخة موقّعة<input type="file" accept="image/*" data-cl="signed" hidden></label>'+(s.customer?'<button type="button" class="ghost" data-cl="sigcustdel">إزالة</button>':'')+'</div></div>'
  +'<div><b>توقيع الشركة</b>'+(s.company?'<img src="'+H(s.company)+'" alt="توقيع الشركة"><small>'+H(s.companyByName||"")+'</small>':'<span class="u-muted">'+(approved?"لم يوقّع المفوّض بعد":"يُضاف بعد الاعتماد فقط")+'</span>')
  +(approved&&can("claims.sign")&&!s.company?'<div class="cl-row"><button type="button" data-cl="sigcomp">'+ic("pen-line")+' أوقّع بنفسي كمفوّض</button></div>':'')+'</div></div>';
 h+='<p class="u-muted" style="font-size:12px">ختم الشركة وتوقيع المفوّض لا يظهران على المسودات، ويُضافان بعد الاعتماد فقط لمن يملك الصلاحية. لا يُستخدم توقيع محفوظ لشخص آخر.</p>';
 if((b.signedCopies||[]).length)h+='<div class="cl-row">نسخ موقّعة مرفقة: '+b.signedCopies.map(function(x,i){return '<button type="button" class="ghost" data-cl="viewsigned" data-i="'+i+'">'+ic("image")+' '+dmy(x.at)+'</button>'}).join("")+'</div>';
 return h}
function printHtml(cl){var pr=cl.body.print||{},o=[["words","المبلغ بالحروف"],["detailed","الأسعار التفصيلية"],["disc","الخصومات"],["prev","الدفعات السابقة"],["serials","الأرقام التسلسلية"],["warrantyNote","شروط الكفالة"],["due","تاريخ الاستحقاق"],["stamp","الختم (بعد الاعتماد)"],["sign","التوقيع (بعد الاعتماد)"]];
 return '<div class="cl-ckg">'+o.map(function(x){return '<label class="cl-ck"><input type="checkbox" data-pp="'+x[0]+'"'+(pr[x[0]]!==false?" checked":"")+'> '+x[1]+'</label>'}).join("")+'<label class="cl-ck"><input type="checkbox" disabled> رمز QR للتحقق <small>(يحتاج خدمة التحقق — غير مفعّلة)</small></label></div>'}
function collectHtml(cl,c){var cols=cl.col||{},ch=cols.cheques||[],pays=claimPays(cl),p=proj(cl.project),canPay=can("claims.record_payment")&&(!p||can("finance.add_payment"));
 var h='<div class="cl-fin"><div><span>المطلوب</span><b>'+CC.fmt(c.req,c.dec)+'</b></div><div><span>المحصّل فعلياً</span><b class="pos">'+CC.fmt(c.collected,c.dec)+'</b></div><div><span>شيكات مستلمة غير محصّلة</span><b>'+CC.fmt(c.chequesPending,c.dec)+'</b></div><div><span>غير مغطّى</span><b class="'+(c.uncovered?"neg":"")+'">'+CC.fmt(c.uncovered,c.dec)+'</b></div>'+(c.chequesBounced?'<div><span>شيكات مرتجعة</span><b class="neg">'+CC.fmt(c.chequesBounced,c.dec)+'</b></div>':'')+'</div>';
 h+='<h4>الدفعات المحصّلة</h4>'+(pays.length?'<div class="cl-tw"><table class="cl-tbl"><thead><tr><th>التاريخ</th><th>البيان</th><th class="n">المبلغ</th><th>تظهر في</th></tr></thead><tbody>'+pays.map(function(x){return '<tr><td dir="ltr">'+dmy(x.d)+'</td><td>'+H(x.n||"")+'</td><td class="n'+(+x.a<0?" neg":"")+'">'+CC.fmt(CC.toMinor(x.a,c.dec),c.dec)+'</td><td><small>'+(p?"دفعات المشروع · السجل المالي · حساب الزبون":"سجل المطالبة المستقلة")+'</small></td></tr>'}).join("")+'</tbody></table></div>':'<p class="u-muted">لا توجد دفعات بعد. إصدار المطالبة لا يعني التحصيل.</p>');
 if(canPay&&cl.status==="issued")h+='<div class="cl-row"><button type="button" class="pri" data-cl="pay">'+ic("plus")+' تسجيل تحصيل</button>'+(p&&p.settled?'<span class="cl-st warn">المشروع مصفّى — التسجيل يحتاج صلاحية إعادة فتح التصفية</span>':'')+'</div>';
 h+='<h4>الشيكات</h4>'+(ch.length?'<div class="cl-tw"><table class="cl-tbl"><thead><tr><th>رقم الشيك</th><th>البنك</th><th>صاحب الشيك</th><th>الاستلام</th><th>الاستحقاق</th><th class="n">القيمة</th><th>الحالة</th><th></th></tr></thead><tbody>'
  +ch.map(function(x,i){return '<tr><td><input data-cp="'+i+'.no" value="'+H(x.no||"")+'" dir="ltr" class="sm"></td><td><input data-cp="'+i+'.bank" value="'+H(x.bank||"")+'" class="sm"></td><td><input data-cp="'+i+'.holder" value="'+H(x.holder||"")+'" class="sm"></td><td><input type="date" data-cp="'+i+'.recv" value="'+H(x.recv||"")+'"></td><td><input type="date" data-cp="'+i+'.due" value="'+H(x.due||"")+'"></td>'
   +'<td class="n"><input data-cp="'+i+'.amount" value="'+H(x.amount||"")+'" dir="ltr" class="sm" inputmode="decimal"'+(x.status==="collected"?" disabled":"")+'></td><td><select data-cst="'+i+'">'+Object.keys(CC.CHQ_ST).map(function(k){return '<option value="'+k+'"'+(x.status===k?" selected":"")+'>'+CC.CHQ_ST[k]+'</option>'}).join("")+'</select></td>'
   +'<td>'+(x.img?'<button type="button" class="icon ghost" data-cl="chqimg" data-i="'+i+'" aria-label="صورة الشيك">'+ic("image")+'</button>':'<label class="btn icon ghost" title="صورة الشيك (اختيارية)">'+ic("camera")+'<input type="file" accept="image/*" data-chqimg="'+i+'" hidden></label>')+'</td></tr>'
   +(x.notes||x.status==="bounced"?'<tr class="note"><td colspan="8"><input data-cp="'+i+'.notes" value="'+H(x.notes||"")+'" placeholder="ملاحظات"></td></tr>':'')}).join("")+'</tbody></table></div>':'<p class="u-muted">لا توجد شيكات.</p>');
 if(can("claims.manage_cheques")&&cl.status!=="cancelled"&&cl.status!=="superseded")h+='<div class="cl-row"><button type="button" data-cl="addchq">'+ic("plus")+' شيك</button><button type="button" data-cl="sched">'+ic("calendar-range")+' توليد جدول شيكات/أقساط</button></div>';
 h+='<p class="u-muted" style="font-size:12px">استلام الشيك ليس تحصيلاً نهائياً. عند تغيير الحالة إلى «تم تحصيله» تُسجَّل دفعة واحدة على المشروع بنفس المعرّف (تظهر في الدفعات والسجل المالي والتقارير). الارتجاع بعد التحصيل يسجّل حركة تصحيح موثّقة.</p>';
 return h}
function histHtml(cl){var h="";if(cl.revOf){var o=CS.get(cl.revOf);h+='<p>مراجعة للمطالبة '+(o?'<button type="button" class="ghost" data-clopen="'+o.id+'">'+H(noTxt(o))+'</button>':'')+(cl.body.revReason?' — السبب: '+H(cl.body.revReason):'')+'</p>'}
 var nx=CS.all().filter(function(x){return x.revOf===cl.id});if(nx.length)h+='<p>مراجعات لاحقة: '+nx.map(function(x){return '<button type="button" class="ghost" data-clopen="'+x.id+'">'+H(noTxt(x))+' (م'+x.revision+')</button>'}).join(" ")+'</p>';
 if((cl.files||[]).length)h+='<p>ملفات محفوظة: '+cl.files.map(function(f){return '<span dir="ltr">'+H(f.name)+'</span> ('+dmy(new Date(f.at).toISOString().slice(0,10))+')'}).join("، ")+'</p>';
 return h}
function actionsHtml(cl,c){var b=[],st=cl.status;function B(k,t,cls,icn){b.push('<button type="button" class="'+(cls||"")+'" data-act="'+k+'">'+(icn?ic(icn):"")+t+'</button>')}
 if((st==="draft"||st==="returned")&&can("claims.submit"))B("submit","إرسال للاعتماد","pri","send");
 if(st==="pending"&&can("claims.approve"))B("approve","اعتماد","pri","badge-check");
 if(st==="pending"&&can("claims.return"))B("return","إعادة للتعديل","","undo-2");
 if(st==="pending"&&can("claims.edit"))B("todraft","سحب للتعديل","","pencil");
 if(st==="approved"&&can("claims.issue"))B("issue","إصدار رسمي","pri","stamp");
 if((st==="approved"||st==="issued")&&can("claims.cancel"))B("cancel","إلغاء","danger","ban");
 if(st==="issued"&&can("claims.revise"))B("revise","مراجعة جديدة","","git-branch");
 if((st==="issued"||st==="cancelled"||st==="superseded")&&can("claims.archive"))B("archive","أرشفة","","archive");
 if(st==="draft"&&!cl.number&&(can("claims.delete_draft")||cl.createdByLocal===myName()))B("delete","حذف المسودة","ghost","trash-2");
 if(can("claims.create")||can("claims.create_independent"))B("copy","نسخ","ghost","copy");
 if(can("claims.export")||can("claims.print"))B("export","تصدير / طباعة","","download");
 return '<span class="cl-acts">'+b.join("")+'</span>'}

/* ---------- المعاينة ---------- */
async function renderPreview(cl,c){var host=$("cl-pages");if(!host)return;CD.ensureCss();
 try{if(document.fonts&&document.fonts.ready)await document.fonts.ready}catch(e){}
 var o=docOpts(cl,{});var off=document.createElement("div");off.style.cssText="position:absolute;left:-20000px;top:0;width:794px";document.body.appendChild(off);var pages=CD.build(off,cl,c,o);host.textContent="";while(off.firstChild)host.appendChild(off.firstChild);off.remove();
 var pg=$("cl-pgs");if(pg)pg.textContent=pages.length+" صفحة";fitZoom()}
function docOpts(cl,x){var official=cl.status==="approved"||cl.status==="issued";
 var o={fin:finOk(),parts:x.parts||{claim:true,annex:(cl.body.annex.rows||[]).length>0||cl.body.annex.show!==false},official:official,
  watermark:official?(cl.status==="cancelled"?"ملغاة":null):(cl.status==="cancelled"?"ملغاة":(cl.status==="superseded"?"مستبدلة":"مسودة – غير معتمدة")),
  stamp:official&&can("claims.apply_stamp")&&U()&&U().stampGet?U().stampGet():null,payments:claimPays(cl)};
 if(cl.status==="cancelled")o.watermark="ملغاة";if(cl.status==="superseded")o.watermark="مستبدلة";
 if(x.noStamp)o.stamp=null;if(x.noSign)o.official=false;return o}
function fitZoom(){var pv=$("cl-pv"),pages=$("cl-pages");if(!pv||!pages)return;var w=pv.clientWidth-26,pw=794;var z=V.zoom||Math.min(1,Math.max(.3,w/pw));pages.style.zoom=z;pages.style.width=pw+"px";var zl=$("cl-zl");if(zl)zl.textContent=Math.round(z*100)+"%"}

/* ---------- تعديل الحقول ---------- */
var saveT=0,pvT=0;
function touch(cl,rerender){V.saveSt="saving";var s=$("cl-save");if(s)s.innerHTML=saveTxt();CS.put(cl);clearTimeout(saveT);saveT=setTimeout(function(){V.saveSt="saved";var s2=$("cl-save");if(s2)s2.innerHTML=saveTxt()},400);
 if(rerender){clearTimeout(pvT);pvT=setTimeout(function(){keepScroll(renderEdit)},rerender===2?0:350)}else{clearTimeout(pvT);pvT=setTimeout(async function(){var c=calcOf(cl,await docs());renderPreview(cl,c);updateSums(cl,c)},250)}}
function updateSums(cl,c){var t=document.querySelector('.cl-sec[data-sec="items"] .cl-sum');if(t)t.textContent=c.cur+" "+CC.fmt(c.total,c.dec)}
async function keepScroll(fn){var f=document.querySelector(".cl-form"),y=f?f.scrollTop:0,wy=window.scrollY,ae=document.activeElement,key=ae&&(ae.dataset.p||ae.dataset.ip||ae.dataset.tp||ae.dataset.ap||ae.dataset.wp||ae.dataset.cp),sel=null;try{sel=ae&&ae.selectionStart}catch(e){}
 await fn();var f2=document.querySelector(".cl-form");if(f2)f2.scrollTop=y;window.scrollTo(0,wy);
 if(key){var el=document.querySelector('[data-p="'+key+'"],[data-ip="'+key+'"],[data-tp="'+key+'"],[data-ap="'+key+'"],[data-wp="'+key+'"],[data-cp="'+key+'"]');if(el){el.focus();try{if(sel!=null)el.setSelectionRange(sel,sel)}catch(e){}}}}
function onInput(e){var t=e.target,cl=cur();if(!cl||V.mode!=="edit"||!t.closest||!t.closest("#viewClaims"))return;
 if(t.dataset.p){var v=t.type==="checkbox"?t.checked:t.value;
  if(t.dataset.p==="body.refs.quote.no"||t.dataset.p==="body.refs.quote.date"){cl.body.refs.quote=cl.body.refs.quote||{no:"",date:""}}
  setP(cl,t.dataset.p,v);if(t.dataset.p==="body.currency")cl.body.currency=CC.curKey(v);
  touch(cl,/^fin\.(type|tax\.mode|disc\.type|prevMode)$|^body\.currency$/.test(t.dataset.p)&&e.type==="change"?2:0);return}
 if(t.dataset.ip){var ps=t.dataset.ip.split("."),it=cl.fin.items[+ps[0]];if(!it)return;it[ps[1]]=t.value;touch(cl,ps[1]==="toProject"?2:0);return}
 if(t.dataset.tp){var q=t.dataset.tp.split("."),tm=cl.fin.terms[+q[0]];if(!tm)return;
  if(q[1]==="pct"){tm.by="pct";tm.pct=t.value}else if(q[1]==="a"){tm.by="amount";tm.a=t.value}else tm[q[1]]=t.value;
  touch(cl,e.type==="change"?2:0);return}
 if(t.dataset.ap){var a=t.dataset.ap.split("."),r=cl.body.annex.rows[+a[0]];if(!r)return;r[a[1]]=t.value;if(a[1]==="serial")r.serial=String(t.value).trim();touch(cl,a[1]==="qty"&&e.type==="change"?2:0);return}
 if(t.dataset.wp){var w=t.dataset.wp.split("."),rr=cl.body.annex.rows[+w[0]],ww=rr&&rr.warranties&&rr.warranties[+w[1]];if(!ww)return;ww[w[2]]=w[2]==="dur"?t.value:t.value;touch(cl,w[2]==="basis"&&e.type==="change"?2:0);return}
 if(t.dataset.pp){cl.body.print=cl.body.print||{};cl.body.print[t.dataset.pp]=t.checked;touch(cl);return}
 if(t.dataset.cp){if(!can("claims.manage_cheques"))return;var cq=t.dataset.cp.split("."),ch=cl.col.cheques[+cq[0]];if(!ch)return;ch[cq[1]]=t.value;touch(cl);return}}
document.addEventListener("input",onInput,true);document.addEventListener("change",function(e){var t=e.target;
 if(t.dataset&&t.dataset.cst!=null){chequeStatus(+t.dataset.cst,t.value);return}
 if(t.dataset&&t.dataset.chqimg!=null){readImg(t.files&&t.files[0],1400).then(function(d){var cl=cur();if(!d||!cl)return;cl.col.cheques[+t.dataset.chqimg].img=d;touch(cl,2)});return}
 if(t.dataset&&t.dataset.cl==="signed"){readImg(t.files&&t.files[0],1800).then(function(d){var cl=cur();if(!d||!cl)return;cl.body.signedCopies=(cl.body.signedCopies||[]).concat([{img:d,at:CC.today()}]);touch(cl,2);toast("أُرفقت النسخة الموقّعة","ok")});return}
 if(t.dataset&&t.dataset.cl==="csvimp"){importSerialsFile(t.files&&t.files[0]);t.value="";return}
 if(t.dataset&&t.dataset.cl==="extra-preset"&&t.value){var cl=cur();if(cl){cl.fin.items.push({id:rid(),n:t.value,a:"",src:"extra"});touch(cl,2)}t.value="";return}
 if(t.id==="cl-fs"){V.fs=t.value;renderList()}else if(t.id==="cl-fc"){V.fc=t.value;renderList()}else if(t.id==="cl-sort"){V.sort=t.value;keepUi();renderList()}else if(t.id==="cl-from"){V.from=t.value;renderList()}else if(t.id==="cl-to"){V.to=t.value;renderList()}
 else onInput(e)},true);
var qT=0;document.addEventListener("input",function(e){if(e.target.id==="cl-q"){V.q=e.target.value;clearTimeout(qT);qT=setTimeout(function(){var el=$("cl-q"),pos=el&&el.selectionStart;renderList().then(function(){var n=$("cl-q");if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(x){}}})},250)}
 if(e.target.id==="cl-eqq"){EQ.q=e.target.value;clearTimeout(qT);qT=setTimeout(function(){var el=$("cl-eqq"),pos=el&&el.selectionStart;renderList().then(function(){var n=$("cl-eqq");if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(x){}}})},250)}});
function readImg(f,max){return new Promise(function(res){if(!f)return res(null);var r=new FileReader();r.onload=function(){var im=new Image();im.onload=function(){var s=Math.min(1,max/Math.max(im.width,im.height)),cv=document.createElement("canvas");cv.width=Math.round(im.width*s);cv.height=Math.round(im.height*s);cv.getContext("2d").drawImage(im,0,0,cv.width,cv.height);res(cv.toDataURL("image/jpeg",.82))};im.onerror=function(){res(null)};im.src=r.result};r.readAsDataURL(f)})}

/* ---------- الأحداث ---------- */
document.addEventListener("click",async function(e){var t=e.target;if(!t.closest)return;
 var qa=t.closest("#viewH [data-qa='claim']");if(qa){go();newDialog();return}
 var pn=t.closest("[data-clnewp]");if(pn){go();pickProject(pn.dataset.clnewp);return}
 var fromEd=t.closest("[data-clfrom]");if(fromEd){fromEditor(fromEd.dataset.clfrom);return}
 var host=t.closest("#viewClaims,.uadm-dlg,#viewP");if(!host)return;
 var op=t.closest("[data-clopen]");if(op&&!t.closest("[data-clmenu]")){if(!t.closest("#viewClaims"))go();V.id=op.dataset.clopen;V.mode="edit";show();return}
 var tab=t.closest("[data-cltab]");if(tab){V.tab=tab.dataset.cltab;renderList();return}
 var cu=t.closest("[data-clcur]");if(cu){V.cur=cu.dataset.clcur;renderList();return}
 var vw=t.closest("[data-clview]");if(vw){V.view=vw.dataset.clview;V.viewSet=true;keepUi();renderList();return}
 var mn=t.closest("[data-clmenu]");if(mn){rowMenu(mn.dataset.clmenu,mn);return}
 var tg=t.closest("[data-tg]");if(tg){V.open[tg.dataset.tg]=!V.open[tg.dataset.tg];keepScroll(renderEdit);return}
 var mt=t.closest("[data-mt]");if(mt){V.mtab=mt.dataset.mt;if(V.mtab==="pv")V.hidePv=false;renderEdit();return}
 var z=t.closest("[data-z]");if(z){var cz=V.zoom||parseFloat(($("cl-pages")||{style:{}}).style.zoom)||.6;V.zoom=z.dataset.z==="fit"?null:Math.max(.3,Math.min(2,cz+(z.dataset.z==="+"?.1:-.1)));keepUi();fitZoom();return}
 var ac=t.closest("[data-act]");if(ac){action(ac.dataset.act);return}
 var ia=t.closest("[data-ia]");if(ia){var cl=cur();var i=+ia.dataset.i;if(ia.dataset.ia==="up"||ia.dataset.ia==="down"){/* بديل السحب للمس */var j=ia.dataset.ia==="up"?i-1:i+1;if(j<0||j>=cl.fin.items.length)return;var tmp=cl.fin.items[i];cl.fin.items[i]=cl.fin.items[j];cl.fin.items[j]=tmp;touch(cl,2);return}
  if(ia.dataset.ia==="del")cl.fin.items.splice(i,1);else{var cp=JSON.parse(JSON.stringify(cl.fin.items[i]));cp.id=rid();cl.fin.items.splice(i+1,0,cp)}touch(cl,2);return}
 var ta=t.closest("[data-ta]");if(ta){var cl2=cur();if(ta.dataset.ta==="del"){cl2.fin.terms.splice(+ta.dataset.i,1);touch(cl2,2)}else scheduleDlg(+ta.dataset.i);return}
 var aa=t.closest("[data-aa]");if(aa){annexAct(aa.dataset.aa,+aa.dataset.i);return}
 var wa=t.closest("[data-wa]");if(wa){var cl3=cur(),r=cl3.body.annex.rows[+wa.dataset.i];r.warranties=r.warranties||[];if(wa.dataset.wa==="add")r.warranties.push({type:r.warranties.length?"performance":"product",dur:"",unit:"y",basis:"install"});else r.warranties.splice(+wa.dataset.j,1);touch(cl3,2);return}
 var b=t.closest("[data-cl]");if(!b||b.tagName==="SELECT"||b.tagName==="INPUT")return;var a=b.dataset.cl,c=cur();
 switch(a){
  case "new":newDialog();break;case "back":V.mode="list";V.id=null;show();break;case "refresh":if(window.UniSync)await UniSync.now();DOCS=null;renderList();break;case "csv":exportCsv();break;
  case "mode":c.fin.mode=b.dataset.v;c.body.print.detailed=b.dataset.v==="detailed";touch(c,2);break;
  case "additem":c.fin.items.push({id:rid(),n:"",a:"",q:"1",p:"",src:"manual"});touch(c,2);break;
  case "addextra":c.fin.items.push({id:rid(),n:"",a:"",q:"1",p:"",src:"extra"});touch(c,2);break;
  case "addsub":c.fin.items.push({id:rid(),kind:"sub",n:""});touch(c,2);break;case "addnote":c.fin.items.push({id:rid(),kind:"note",n:""});touch(c,2);break;
  case "addterm":c.fin.terms.push({id:rid(),m:"cash",by:"pct",pct:"",note:""});touch(c,2);break;
  case "halves":c.fin.terms=[{id:rid(),m:"cash",by:"pct",pct:"50",note:"نقداً"},{id:rid(),m:"cheques",by:"pct",pct:"50",note:"شيكات لمدة 6 أشهر من تاريخ تركيب النظام"}];touch(c,2);break;
  case "oneterm":c.fin.terms=[{id:rid(),m:"cash",by:"pct",pct:"100",note:"نقداً"}];touch(c,2);break;
  case "mkdesc":var pj=c.body.project;pj.desc=["هايبرد",pj.kw?pj.kw+" kW":"",pj.kwh?"+ تخزين "+pj.kwh+" kWh":""].filter(Boolean).join(" ");touch(c,2);break;
  case "addann":c.body.annex.rows.push({id:rid(),n:"",qty:"1",serial:"",cat:"other",warranties:[]});touch(c,2);break;
  case "paste":pasteSerials();break;case "importeq":importEq();break;case "toreg":toRegistry();break;
  case "link":linkProject();break;case "unlink":if(await confirmBox("فك ربط المطالبة بالمشروع؟ ستصبح مطالبة مستقلة.","فك الربط")){c.project=null;touch(c,2)}break;
  case "mkproj":mkProject();break;case "goproj":U().openProject(c.project);break;
  case "pay":recordPay();break;case "addchq":c.col.cheques.push({id:rid(),no:"",bank:"",holder:c.body.customer.name||"",recv:CC.today(),due:"",amount:"",status:"received",notes:""});touch(c,2);break;
  case "sched":scheduleDlg(-1);break;case "chqimg":viewImg(c.col.cheques[+b.dataset.i].img);break;case "viewsigned":viewImg(c.body.signedCopies[+b.dataset.i].img);break;
  case "sigcust":var sg=await sigPad("توقيع الزبون");if(sg){c.body.sig.customer=sg;c.body.sig.customerDate=CC.today();touch(c,2)}break;
  case "sigcustdel":c.body.sig.customer=null;touch(c,2);break;
  case "sigcomp":var s2=await sigPad("توقيعك كمفوّض بالتوقيع");if(s2){c.body.sig.company=s2;c.body.sig.companyBy=(window.AuthService&&AuthService.user()||{}).id;c.body.sig.companyByName=myName();colTouch(c)}break;
  case "applyvalue":applyProjectValue();break;
  case "hidepv":V.hidePv=true;renderEdit();break;case "showpv":V.hidePv=false;renderEdit();break;
  case "fs":var pvw=document.querySelector(".cl-pvw");if(pvw){if(document.fullscreenElement)document.exitFullscreen();else if(pvw.requestFullscreen)pvw.requestFullscreen().then(function(){setTimeout(fitZoom,200)})}break;
 }},false);
document.addEventListener("fullscreenchange",function(){setTimeout(fitZoom,150)});
window.addEventListener("resize",function(){if(V.mode==="edit")fitZoom()});
// تعديل عرض اللوحتين بالسحب
document.addEventListener("pointerdown",function(e){var sp=e.target.closest&&e.target.closest(".cl-split");if(!sp)return;e.preventDefault();var ed=sp.parentNode,r=ed.getBoundingClientRect();
 function mv(ev){var x=ev.clientX-r.left,pct=Math.round((r.right-ev.clientX)/r.width*100);V.split=Math.max(30,Math.min(70,pct));ed.style.setProperty("--cl-split",V.split+"%");fitZoom()}
 function up(){document.removeEventListener("pointermove",mv);document.removeEventListener("pointerup",up);keepUi()}document.addEventListener("pointermove",mv);document.addEventListener("pointerup",up)});
// إعادة ترتيب البنود بالسحب
var dragI=null;document.addEventListener("dragstart",function(e){var it=e.target.closest&&e.target.closest(".cl-it");if(!it)return;dragI=+it.dataset.i;e.dataTransfer.effectAllowed="move";try{e.dataTransfer.setData("text/plain",String(dragI))}catch(x){}});
document.addEventListener("dragover",function(e){if(dragI==null)return;var it=e.target.closest&&e.target.closest(".cl-it");if(it){e.preventDefault();document.querySelectorAll(".cl-it.dov").forEach(function(x){x.classList.remove("dov")});it.classList.add("dov")}});
document.addEventListener("drop",function(e){if(dragI==null)return;var it=e.target.closest&&e.target.closest(".cl-it");if(!it)return;e.preventDefault();var to=+it.dataset.i,cl=cur();var m=cl.fin.items.splice(dragI,1)[0];cl.fin.items.splice(to,0,m);dragI=null;touch(cl,2)});
document.addEventListener("dragend",function(){dragI=null;document.querySelectorAll(".cl-it.dov").forEach(function(x){x.classList.remove("dov")})});

/* ---------- الإجراءات ---------- */
async function syncNow(){if(window.UniSync&&UniSync.state().ready)await UniSync.now()}
function online(){return window.UniCloud&&UniCloud.online()}
async function transition(cl,to,reason){
 if(!online()){toast("هذا الإجراء يحتاج اتصالاً بالخادم","warn");return false}
 var prev={status:cl.status,reason:cl.reason};cl.status=to;if(reason)cl.reason=reason;CS.put(cl);V.saveSt="saving";
 await syncNow();
 var rj=window.UniSync&&UniSync.rejectedFor?UniSync.rejectedFor("clm|"+cl.id):null;
 if(rj){toast(rj,"bad",6000);await UniSync.revert("clm|"+cl.id);cl=CS.get(cl.id)||cl;if(cl.status===to){cl.status=prev.status;cl.reason=prev.reason;CS.put(cl,true)}V.saveSt="saved";renderEdit();return false}
 V.saveSt="saved";renderEdit();return true}
async function action(k){var cl=cur();if(!cl)return;if(["submit","approve","return","todraft","issue","cancel","archive"].indexOf(k)>=0&&!online()){toast("هذا الإجراء يحتاج اتصالاً بالخادم — التعديلات محفوظة على الجهاز","warn");return}var c=calcOf(cl,await docs());
 if(k==="submit"){var errs=[];if(!cl.body.customer.name)errs.push("اسم الزبون");if(finOk()&&!c.req)errs.push("قيمة المطالبة");if(finOk()&&!c.termsOk)errs.push("مجموع طرق الدفع لا يساوي المبلغ المطلوب");
  var lim=(CS.settings().maxDisc||{})[(P()&&P().role&&P().role())||""];if(lim!=null&&lim!==""&&c.sub&&c.disc*100/c.sub>parseFloat(lim)+1e-9)errs.push("الخصم أعلى من الحد المسموح لدورك ("+lim+"%)");
  if(errs.length){toast("أكمل قبل الإرسال: "+errs.join("، "),"bad",6000);return}
  if(c.overAvailable&&!await confirmBox("قيمة المطالبة أكبر من المتاح على المشروع. متابعة الإرسال للاعتماد؟","إرسال"))return;
  if(await transition(cl,"pending"))toast("أُرسلت للاعتماد — وصل إشعار للمسؤولين","ok");return}
 if(k==="approve"){var lm=(CS.settings().maxApprove||{})[(window.AuthService&&AuthService.user()||{}).id];if(lm&&c.req>CC.toMinor(lm,c.dec)){toast("قيمة المطالبة أعلى من حد الاعتماد المسموح لك ("+lm+")","bad");return}
  if(!await confirmBox("اعتماد المطالبة؟ ستُحفظ نسخة ثابتة بكل البيانات والأجهزة والأسعار، ولن يُعدَّل المحتوى بعدها إلا بمراجعة جديدة.","اعتماد"))return;
  // الدفعات السابقة من المشروع تُثبَّت برقمها لحظة الاعتماد (لا تتغيّر المطالبة المعتمدة مع الدفعات اللاحقة)
  var fr=null;if(finOk()&&cl.fin.prevMode==="project"){fr=JSON.parse(JSON.stringify(cl.fin));cl.fin.prevMode="manual";cl.fin.prevPaid=CC.fromMinor(c.prev||0,c.dec).replace(/\.0+$/,"");cl.fin.prevFrozen=true}
  if(await transition(cl,"approved"))toast("تم الاعتماد ✓","ok");else if(fr){var cb=CS.get(cl.id);if(cb&&cb.status!=="approved"){cb.fin=fr;CS.put(cb,true)}}return}
 if(k==="return"){var r=await askText("إعادة للتعديل","ملاحظة لمنشئ المطالبة","",true);if(!r)return;await transition(cl,"returned",r);return}
 if(k==="todraft"){await transition(cl,"draft");return}
 if(k==="issue"){if(!await confirmBox("إصدار المطالبة رسمياً؟ سيُخصَّص لها الرقم الرسمي التالي من الخادم.","إصدار"))return;if(await transition(cl,"issued")){var n=CS.get(cl.id);toast(n&&n.number?"صدرت المطالبة رقم "+n.number+" ✓":"صدرت المطالبة ✓","ok");
   // المراجعة الصادرة تستبدل الأصل
   if(n&&n.revOf){var o=CS.get(n.revOf);if(o&&o.status==="issued"){await transition(o,"superseded");V.id=n.id;renderEdit()}}}return}
 if(k==="cancel"){var rs=await askText("إلغاء المطالبة","سبب الإلغاء (يُسجّل في سجل النشاطات)","",true);if(!rs)return;if(c.collected>0&&!await confirmBox("على المطالبة دفعات محصّلة. الإلغاء لا يحذفها من المشروع. متابعة؟","إلغاء المطالبة",true))return;await transition(cl,"cancelled",rs);return}
 if(k==="archive"){await transition(cl,"archived");return}
 if(k==="revise"){var why=await askText("مراجعة جديدة","سبب التعديل","",true);if(!why)return;var n2=CC.copyOf(cl,true);n2.project=cl.project;n2.revision=(cl.revision||1)+1;n2.revOf=cl.id;n2.body.revReason=why;n2.body.date=cl.body.date;n2.createdByLocal=myName();CS.put(n2);V.id=n2.id;renderEdit();toast("أُنشئت مراجعة جديدة (مسودة). عند إصدارها تُستبدل الأصلية ولا تُحتسب مرتين.","info",6000);return}
 if(k==="delete"){if(!await confirmBox("حذف المسودة نهائياً؟","حذف",true))return;CS.remove(cl.id);V.mode="list";V.id=null;show();return}
 if(k==="copy"){var cp=CC.copyOf(cl,false);cp.createdByLocal=myName();openNew(cp);return}
 if(k==="export")exportDlg(cl,c)}
function colTouch(cl){CS.put(cl);renderEdit()}

/* ---------- التحصيل ---------- */
async function recordPay(){var cl=cur(),c=calcOf(cl,await docs()),p=proj(cl.project);
 var v=await modal("تسجيل تحصيل",'<div class="cl-g2"><label class="g-f"><span>التاريخ</span><input type="date" id="cp-d" value="'+CC.today()+'"></label><label class="g-f"><span>المبلغ</span><input id="cp-a" dir="ltr" inputmode="decimal" value="'+H(CC.fromMinor(c.remaining,c.dec).replace(/\.0+$/,""))+'"></label>'
  +'<label class="g-f"><span>الطريقة</span><select id="cp-m"><option value="cash">نقداً</option><option value="transfer">حوالة بنكية</option><option value="other">أخرى</option></select></label><label class="g-f"><span>ملاحظة</span><input id="cp-n"></label></div>'
  +'<p class="u-muted" style="font-size:12px">'+(p?"تُسجَّل كحركة واحدة في دفعات المشروع «"+H(p.name)+"» مرتبطة بهذه المطالبة — لا نسخ مكررة.":"مطالبة مستقلة: تُسجَّل في سجلها، وعند ربطها بمشروع تنتقل دفعاتها إليه بنفس المعرّف.")+' للشيكات استخدم جدول الشيكات (الاستلام ليس تحصيلاً).</p>',"تسجيل",
  {onOk:function(d){var a=d.querySelector("#cp-a").value.trim();if(!(CC.toMinor(a,c.dec)>0))throw new Error("أدخل مبلغاً صحيحاً");return {d:d.querySelector("#cp-d").value,a:a,m:d.querySelector("#cp-m").value,n:d.querySelector("#cp-n").value}}});
 if(!v||v===true)return;addPayment(cl,{id:rid(),d:v.d,a:v.a,n:(v.n||("تحصيل "+(cl.number?"مطالبة رقم "+cl.number:"مطالبة")))+(v.m==="transfer"?" (حوالة)":""),m:v.m});toast("سُجّل التحصيل","ok")}
async function addPayment(cl,pay){var p=proj(cl.project);pay.claim=cl.id;
 if(p){if(p.pay.some(function(x){return x.id===pay.id}))return;p.pay.push(pay);await U().prCommit();if(window.UniSync)UniSync.soon()}
 else{cl.col.payments=cl.col.payments||[];if(cl.col.payments.some(function(x){return x.id===pay.id}))return;cl.col.payments.push(pay);CS.put(cl)}
 renderEdit()}
async function removePaymentId(cl,id){var p=proj(cl.project);if(p){p.pay=p.pay.filter(function(x){return x.id!==id});await U().prCommit()}else{cl.col.payments=(cl.col.payments||[]).filter(function(x){return x.id!==id});CS.put(cl)}}
async function chequeStatus(i,st){var cl=cur();if(!cl||!can("claims.manage_cheques"))return;var ch=cl.col.cheques[i],old=ch.status,c=calcOf(cl,await docs());if(old===st)return;
 if(st==="collected"){if(!can("claims.record_payment")){toast("تسجيل التحصيل يحتاج صلاحية «تسجيل تحصيل»","bad");renderEdit();return}
  if(!(CC.toMinor(ch.amount,c.dec)>0)){toast("أدخل قيمة الشيك أولاً","bad");renderEdit();return}
  ch.status=st;ch.collectedAt=CC.today();CS.put(cl);await addPayment(cl,{id:"chq-"+ch.id,d:CC.today(),a:ch.amount,n:"تحصيل شيك رقم "+(ch.no||"")+(ch.bank?" — "+ch.bank:""),m:"cheque"});return}
 if(old==="collected"&&st==="bounced"){var why=await askText("ارتجاع شيك محصّل","سبب الارتجاع (تُسجّل حركة تصحيح موثّقة بقيمة سالبة)","",true);if(!why){renderEdit();return}
  ch.status="bounced";ch.notes=(ch.notes?ch.notes+" · ":"")+"ارتجاع: "+why;CS.put(cl);await addPayment(cl,{id:"chq-"+ch.id+"-r",d:CC.today(),a:"-"+String(ch.amount).replace(/^-/,""),n:"ارتجاع شيك رقم "+(ch.no||"")+" — "+why,m:"cheque"});return}
 if(old==="collected"){toast("الشيك محصّل — لتصحيحه اختر «مرتجع» (حركة تصحيح موثّقة)","warn");renderEdit();return}
 ch.status=st;touch(cl,2)}
async function scheduleDlg(ti){var cl=cur(),c=calcOf(cl,await docs()),t=ti>=0?cl.fin.terms[ti]:null,amt=t?(c.terms[ti]||{}).a:c.uncovered;
 var v=await modal("توليد جدول شيكات / أقساط",'<div class="cl-g2"><label class="g-f"><span>إجمالي المبلغ</span><input id="sc-a" dir="ltr" value="'+H(CC.fromMinor(amt||0,c.dec).replace(/\.0+$/,""))+'"></label><label class="g-f"><span>عدد الشيكات/الأقساط</span><input id="sc-n" dir="ltr" inputmode="numeric" value="6"></label>'
  +'<label class="g-f"><span>تاريخ أول استحقاق</span><input type="date" id="sc-d" value="'+H(cl.body.project.installDate?CC.addDur(cl.body.project.installDate,1,"m"):CC.addDur(CC.today(),1,"m"))+'"></label><label class="g-f"><span>التكرار (أشهر)</span><input id="sc-s" dir="ltr" value="1"></label>'
  +'<label class="g-f"><span>البنك</span><input id="sc-b"></label><label class="g-f"><span>صاحب الشيك</span><input id="sc-h" value="'+H(cl.body.customer.name||"")+'"></label></div><p class="u-muted" style="font-size:12px">تاريخ التركيب ('+(cl.body.project.installDate?dmy(cl.body.project.installDate):"غير محدد")+') مرجع اختياري. فرق التقريب على آخر دفعة.</p>',"توليد",
  {onOk:function(d){return {a:d.querySelector("#sc-a").value,n:d.querySelector("#sc-n").value,d:d.querySelector("#sc-d").value,s:d.querySelector("#sc-s").value,b:d.querySelector("#sc-b").value,h:d.querySelector("#sc-h").value}}});
 if(!v||v===true)return;var sc=CC.schedule(CC.toMinor(v.a,c.dec),v.n,v.d,parseInt(v.s,10)||1);
 sc.forEach(function(x){cl.col.cheques.push({id:rid(),no:"",bank:v.b,holder:v.h,recv:"",due:x.due,amount:CC.fromMinor(x.a,c.dec).replace(/\.0+$/,""),status:"agreed",notes:""})});
 V.open.col=true;touch(cl,2);toast("أُضيفت "+sc.length+" دفعات بحالة «متفق عليه»","ok")}

/* ---------- الأجهزة ---------- */
function annexAct(k,i){var cl=cur(),rows=cl.body.annex.rows,r=rows[i];
 if(k==="del")rows.splice(i,1);
 else if(k==="dup"){var cp=JSON.parse(JSON.stringify(r));cp.id=rid();cp.serial="";rows.splice(i+1,0,cp)}
 else if(k==="split"){var n=parseInt(r.qty,10)||1,add=[];for(var j=0;j<n;j++){var x=JSON.parse(JSON.stringify(r));x.id=rid();x.qty="1";x.serial=j===0?r.serial:"";add.push(x)}rows.splice.apply(rows,[i,1].concat(add))}
 touch(cl,2)}
async function pasteSerials(){var cl=cur();var v=await modal("لصق مجموعة أرقام تسلسلية",'<label class="g-f"><span>رقم في كل سطر (أو مفصولة بفواصل)</span><textarea id="ps-t" rows="8" dir="ltr" class="mono"></textarea></label>'
  +'<label class="g-f"><span>الصنف</span><input id="ps-n" value="'+H((cl.body.annex.rows[0]||{}).n||"")+'"></label><label class="g-f"><span>التصنيف</span><select id="ps-c">'+Object.keys(CC.EQ_CAT).map(function(k){return '<option value="'+k+'">'+CC.EQ_CAT[k]+'</option>'}).join("")+'</select></label>',"إضافة",
  {onOk:function(d){return {t:d.querySelector("#ps-t").value,n:d.querySelector("#ps-n").value,c:d.querySelector("#ps-c").value}}});
 if(!v||v===true)return;var list=String(v.t).split(/[\r\n,;\t]+/).map(function(s){return s.trim()}).filter(Boolean);var dup=list.filter(function(s,i){return list.indexOf(s)!==i});
 var base=cl.body.annex.rows.filter(function(r){return r.n===v.n})[0];
 list.forEach(function(s){if(cl.body.annex.rows.some(function(r){return r.serial===s}))return;var x=base?JSON.parse(JSON.stringify(base)):{n:v.n,cat:v.c,warranties:[]};x.id=rid();x.qty="1";x.serial=s;cl.body.annex.rows.push(x)});
 if(base&&!base.serial&&parseInt(base.qty,10)<=1)cl.body.annex.rows.splice(cl.body.annex.rows.indexOf(base),1);
 touch(cl,2);toast("أُضيف "+list.length+" رقم"+(dup.length?" (تجاهلنا "+dup.length+" مكرر)":""),"ok")}
async function importSerialsFile(f){if(!f)return;var cl=cur();var txt="";
 if(/\.xlsx$/i.test(f.name)){if(!window.XLSX){toast("استيراد Excel غير متاح — احفظ الملف بصيغة CSV","warn");return}var wb=XLSX.read(await f.arrayBuffer(),{type:"array"});txt=XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]])}else txt=await f.text();
 var lines=txt.split(/\r?\n/).map(function(l){return l.split(/[,;\t]/).map(function(x){return x.replace(/^"|"$/g,"").trim()})}).filter(function(a){return a.join("")});
 var hdr=lines[0]||[],has=hdr.some(function(h){return /serial|تسلسل|الصنف|name/i.test(h)}),iS=0,iN=-1,iQ=-1,iM=-1;
 if(has){hdr.forEach(function(h,i){if(/serial|تسلسل/i.test(h))iS=i;else if(/name|الصنف|البيان/i.test(h))iN=i;else if(/qty|الكمية/i.test(h))iQ=i;else if(/model|الموديل/i.test(h))iM=i});lines=lines.slice(1)}
 var n=0;lines.forEach(function(a){var s=a[iS];if(!s)return;if(cl.body.annex.rows.some(function(r){return r.serial===s}))return;cl.body.annex.rows.push({id:rid(),n:iN>=0?a[iN]:"",qty:iQ>=0?(a[iQ]||"1"):"1",model:iM>=0?a[iM]:"",serial:s,cat:"other",warranties:[]});n++});
 touch(cl,2);toast("استوردنا "+n+" جهاز","ok")}
async function importEq(){var cl=cur(),opts=[];if(cl.project)opts.push(["reg","سجل أجهزة المشروع"]);opts.push(["docs","بنود الفواتير/عروض الأسعار المرتبطة"],["cat","قائمة الأصناف"]);
 var v=await modal("استيراد الأجهزة",'<label class="g-f"><span>المصدر</span><select id="ie-s">'+opts.map(function(o){return '<option value="'+o[0]+'">'+o[1]+'</option>'}).join("")+'</select></label><p class="u-muted" style="font-size:12px">تُضاف للمراجعة قبل الاعتماد — عدّل ما يلزم بعدها.</p>',"استيراد",{onOk:function(d){return d.querySelector("#ie-s").value}});
 if(!v||v===true)return;var n=0;
 if(v==="reg")CS.eqAll().filter(function(e){return !e.deleted&&e.project===cl.project}).forEach(function(e){if(e.serial&&cl.body.annex.rows.some(function(r){return r.serial===e.serial}))return;var b=e.body||{};cl.body.annex.rows.push({id:rid(),eq:e.id,n:b.name||"",maker:b.maker||"",model:b.model||"",power:b.power||"",specs:b.specs||"",qty:String(b.qty||1),serial:e.serial||"",cat:b.cat||"other",installDate:b.installDate||"",warranties:JSON.parse(JSON.stringify(b.warranties||[]))});n++});
 else if(v==="docs"){var tmp=CC.blank();await fillFromDocs(tmp,(await docs(true)).filter(function(d){return cl.body.refs.sources.some(function(s){return s.id===d.id})}),true);tmp.body.annex.rows.forEach(function(r){cl.body.annex.rows.push(r);n++})}
 else{var cat=(U().catGet()||[]);var pick=await modal("من قائمة الأصناف",'<div class="cl-chk">'+cat.slice(0,300).map(function(x,i){return '<label><input type="checkbox" value="'+i+'"> '+H(x.n)+'</label>'}).join("")+'</div>',"إضافة",{onOk:function(d){return [].map.call(d.querySelectorAll("input:checked"),function(i){return +i.value}).join(",")}});
  if(pick&&pick!==true)String(pick).split(",").filter(Boolean).forEach(function(i){var x=cat[+i];cl.body.annex.rows.push({id:rid(),n:x.n,qty:"1",serial:"",cat:guessCat(x.n),warranties:x.w?[{type:"product",dur:x.w,unit:"y"}]:[]});n++})}
 touch(cl,2);toast("أُضيف "+n+" صنف للمراجعة","ok")}
async function toRegistry(){var cl=cur();if(!cl.project)return;var n=0,skipped=0;
 cl.body.annex.rows.forEach(function(r){var e=r.eq?CS.eq(r.eq):null;if(!e&&r.serial)e=CS.eqAll().filter(function(x){return !x.deleted&&x.serial===r.serial})[0];
  if(e&&e.project&&e.project!==cl.project&&e.active!==false){skipped++;return}
  var body={name:r.n,maker:r.maker||"",model:r.model||"",power:r.power||"",specs:r.specs||"",qty:r.qty||"1",cat:r.cat||"other",installDate:r.installDate||cl.body.project.installDate||"",warranties:JSON.parse(JSON.stringify(r.warranties||[])),claim:cl.id};
  if(!e){e={id:CC.uid(),project:cl.project,serial:r.serial||"",active:true,body:body,history:[{at:Date.now(),t:"create",claim:cl.id}]}}else{e.body=Object.assign({},e.body,body);e.serial=r.serial||e.serial;e.project=cl.project}
  CS.eqPut(e);if(editable(cl))r.eq=e.id;n++});
 if(editable(cl))CS.put(cl);renderEdit();toast("حُفظ "+n+" جهاز في سجل المشروع"+(skipped?" — "+skipped+" مسجّل كتركيب نشط في مشروع آخر (يلزم نقل موثّق)":""),skipped?"warn":"ok",6000)}

/* ---------- ربط المشروع ---------- */
async function linkProject(){var cl=cur(),ps=U().projects();var v=await modal("ربط المطالبة بمشروع موجود",'<label class="g-f"><span>المشروع</span><select id="lp">'+ps.map(function(p){return '<option value="'+H(p.id)+'">'+H(p.name)+'</option>'}).join("")+'</select></label><p class="u-muted" style="font-size:12px">دفعات المطالبة المستقلة تنتقل إلى دفعات المشروع بنفس المعرّف — بدون تكرار.</p>',"ربط",{onOk:function(d){return d.querySelector("#lp").value}});
 if(!v||v===true)return;var p=U().getP(v);if(!p)return;
 if(CC.curKey(p.cur)!==CC.curKey(cl.body.currency)&&!await confirmBox("عملة المشروع ("+p.cur+") تختلف عن عملة المطالبة ("+cl.body.currency+"). متابعة؟","ربط"))return;
 var moved=0;(cl.col.payments||[]).forEach(function(x){if(!p.pay.some(function(y){return y.id===x.id})){p.pay.push(Object.assign({},x,{claim:cl.id}));moved++}});cl.col.payments=[];
 var prevPays=JSON.parse(JSON.stringify(cl.col.payments||[]));cl.project=v;if(editable(cl)&&!cl.body.project.name)cl.body.project.name=p.name;await U().prCommit();CS.put(cl);
 if(online()){await syncNow();var rj=window.UniSync&&UniSync.rejectedFor?UniSync.rejectedFor("clm|"+cl.id):null;
  if(rj){p.pay=p.pay.filter(function(x){return x.claim!==cl.id||prevPays.every(function(y){return y.id!==x.id})});var c2=CS.get(cl.id);c2.project=null;c2.col.payments=prevPays;CS.put(c2);await U().prCommit();await UniSync.revert("clm|"+cl.id);toast(rj,"bad",6000);renderEdit();return}}
 renderEdit();toast("رُبطت بالمشروع"+(moved?" ونُقلت "+moved+" دفعة إليه":""),"ok")}
async function mkProject(){var cl=cur();if(!await confirmBox("إنشاء مشروع جديد باسم «"+(cl.body.customer.name||"زبون")+"» وربط المطالبة به؟","إنشاء"))return;
 var PR=U().prGet(),split=Object.keys(PR.defs||{}).map(function(k){return {n:k,pc:PR.defs[k]}});
 var p={id:"p"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:cl.body.customer.name||"زبون",phone:cl.body.customer.phone||"",place:cl.body.customer.address||"",cur:CC.curKey(cl.body.currency),notes:"",created:Date.now(),pay:[],exp:[],excl:{},settled:"",split:split};
 PR.projects.push(p);(cl.col.payments||[]).forEach(function(x){p.pay.push(Object.assign({},x,{claim:cl.id}))});cl.col.payments=[];cl.project=p.id;await U().prCommit();CS.put(cl);renderEdit();toast("أُنشئ المشروع وربطت المطالبة","ok")}
async function applyProjectValue(){var cl=cur(),p=proj(cl.project);if(!p||!can("claims.update_project_value"))return;var applied=(cl.col.applied=cl.col.applied||{});
 var its=(cl.fin.items||[]).filter(function(it){return it.toProject==="requested"&&!applied[it.id]});if(!its.length)return;var c=calcOf(cl,await docs()),d=c.dec;
 var tot=0;its.forEach(function(it){tot+=CC.itemAmount(it,c.mode,d)});
 if(!await confirmBox("إضافة "+its.length+" بند إضافي بقيمة "+CC.fmt(tot,d)+" "+c.cur+" إلى قيمة مشروع «"+p.name+"»؟\nسيُنشأ لها فاتورة بيع ملحقة مرتبطة بالمشروع (مرة واحدة فقط لكل بند).","إضافة لقيمة المشروع"))return;
 var no=await (U().nextNo?U().nextNo("UP"):Promise.resolve("UP-"+Date.now().toString(36)));
 var data={dtype:"inv",cust:p.name,addr:p.place||"",no:no,date:CC.today(),cur:p.cur,tax:"0",disc:"",notes:"إضافات معتمدة من المطالبة المالية "+(cl.number?"رقم "+cl.number:""),wstart:CC.today(),incl:"",terms:"",noteOn:true,
  items:its.map(function(it){return {n:it.n,q:c.mode==="detailed"?(it.q||"1"):"1",p:c.mode==="detailed"?it.p:it.a,w:"",u:"y"}})};
 var key=await window.store.save(no,{meta:{kind:"u",doc:"inv",no:no,cust:p.name,date:data.date,total:CC.fromMinor(tot,d),fromClaim:cl.id},data:data});U().prGet().map[key]=p.id;await U().prCommit();
 its.forEach(function(it){applied[it.id]=no});CS.put(cl);DOCS=null;renderEdit();toast("أُضيفت لقيمة المشروع بالفاتورة "+no,"ok",6000)}

/* ---------- التصدير والطباعة والمشاركة ---------- */
async function exportDlg(cl,c){if(!can("claims.export")&&!can("claims.print"))return;var hasChq=((cl.col||{}).cheques||[]).length>0,hasAnn=(cl.body.annex.rows||[]).length>0;
 var parts=[["claim","المطالبة المالية فقط"],["claim+annex","المطالبة مع ملحق الأجهزة"],["annex","ملحق الأجهزة فقط"],["claim+payments","المطالبة مع كشف الدفعات"],["claim+cheques","المطالبة مع جدول الشيكات"],["all","جميع الصفحات والملاحق"]].filter(function(x){return (hasAnn||x[0].indexOf("annex")<0)&&(hasChq||x[0].indexOf("cheques")<0)&&(finOk()||x[0]==="annex")});
 var pr=cl.body.print||{};
 var v=await modal("تصدير المطالبة",'<label class="g-f"><span>المحتوى</span><select id="ex-p">'+parts.map(function(x){return '<option value="'+x[0]+'"'+(x[0]===(hasAnn?"claim+annex":"claim")?" selected":"")+'>'+x[1]+'</option>'}).join("")+'</select></label>'
  +'<label class="g-f"><span>صفحات محددة (اختياري)</span><input id="ex-pg" dir="ltr" placeholder="مثال: 1,3-4"></label>'
  +'<div class="cl-ckg">'+printHtml(cl).replace(/data-pp=/g,"data-xp=")+'</div>'
  +'<label class="g-f"><span>الصيغة</span><select id="ex-f">'+(window.store&&window.store.claimPdf?'<option value="pdf">PDF (نص حقيقي قابل للبحث والنسخ)</option><option value="png">صورة PNG (الصفحة الأولى)</option>':'')+'<option value="print">طباعة مباشرة</option>'+(navigator.share?'<option value="share">مشاركة…</option>':'')+(window.store&&window.store.claimWa&&can("claims.share")?'<option value="wa">PDF + فتح واتساب الزبون</option>':'')+'</select></label>'
  +(cl.status!=="approved"&&cl.status!=="issued"?'<div class="pwarn">النسخة غير معتمدة: تحمل علامة «مسودة – غير معتمدة» وبدون ختم أو توقيع الشركة.</div>':''),"تصدير",
  {wide:true,onOk:function(d){var o={p:d.querySelector("#ex-p").value,pg:d.querySelector("#ex-pg").value,f:d.querySelector("#ex-f").value,pr:{}};d.querySelectorAll("[data-xp]").forEach(function(i){o.pr[i.dataset.xp]=i.checked});return o}});
 if(!v||v===true)return;
 var P2={claim:v.p.indexOf("claim")>=0||v.p==="all",annex:v.p.indexOf("annex")>=0||v.p==="all",payments:v.p.indexOf("payments")>=0||v.p==="all",cheques:v.p.indexOf("cheques")>=0||(v.p==="all"&&hasChq)};
 var tmp=JSON.parse(JSON.stringify(cl));tmp.body.print=Object.assign({},tmp.body.print,v.pr);
 var host=document.createElement("div");host.style.cssText="position:absolute;left:-20000px;top:0;";document.body.appendChild(host);CD.ensureCss();
 var pages=CD.build(host,tmp,c,docOpts(tmp,{parts:P2}));
 if(v.pg){var want=parsePages(v.pg,pages.length);pages=pages.filter(function(p,i){return want.indexOf(i+1)>=0})}
 var name=["مطالبة_مالية",cl.number||"مسودة",(cl.body.customer.name||"").replace(/\s+/g,"_"),P2.annex&&P2.claim?"مع_الملحق":(P2.annex?"ملحق":"")].filter(Boolean).join("_");
 var html=CD.fullHtml(pages,name);host.remove();
 if(v.f==="print"){printHtml2(html);return}
 if(v.f==="share"&&navigator.share){try{var blob=new Blob([html],{type:"text/html"});await navigator.share({title:name,files:[new File([blob],name+".html",{type:"text/html"})]})}catch(e){}return}
 var fn=v.f==="png"?"claimPng":"claimPdf";var r=await window.store[fn](html,name,false);
 if(r&&r.exists){if(!await confirmBox("يوجد ملف بنفس الاسم:\n"+r.path+"\nاستبداله؟","استبدال"))return;r=await window.store[fn](html,name,true)}
 if(r&&r.path){cl.files=(cl.files||[]).concat([{name:r.path.split(/[\\\/]/).pop(),path:r.path,at:Date.now()}]);CS.put(cl,true);
  toast("حُفظ الملف: "+r.path.split(/[\\\/]/).pop(),"ok",5000);if(window.store.claimOpen)window.store.claimOpen(r.path);
  if(v.f==="wa")window.store.claimWa(cl.body.customer.phone||"","مرحباً "+(cl.body.customer.name||"")+"، مرفق لكم المطالبة المالية "+(cl.number?"رقم "+cl.number:"")+" بقيمة "+CC.fmt(c.req,c.dec)+" "+(CC.CURNAME[c.cur]||c.cur)+". — UNIPOWER")}}
function parsePages(s,n){var out=[];String(s).split(",").forEach(function(x){var m=x.trim().match(/^(\d+)(?:-(\d+))?$/);if(!m)return;var a=+m[1],b=m[2]?+m[2]:a;for(var i=a;i<=b&&i<=n;i++)if(out.indexOf(i)<0)out.push(i)});return out.length?out:[1]}
function printHtml2(html){var f=document.createElement("iframe");f.style.cssText="position:fixed;width:0;height:0;border:0;left:-9999px";document.body.appendChild(f);f.contentDocument.open();f.contentDocument.write(html);f.contentDocument.close();
 setTimeout(function(){try{f.contentWindow.focus();f.contentWindow.print()}catch(e){}setTimeout(function(){f.remove()},2000)},700)}
function exportCsv(){var dd=DOCS||[],rows=CS.all().filter(function(c){return !c.deleted}),fin=finOk();
 var out=[["رقم المطالبة","التاريخ","الزبون","الهاتف","المشروع","عرض السعر","الحالة","العملة"].concat(fin?["القيمة","المحصل","المتبقي","التحصيل"]:[]).concat(["الاستحقاق"])];
 rows.forEach(function(cl){var c=calcOf(cl,dd),p=proj(cl.project);out.push([cl.number||"مسودة",cl.body.date,cl.body.customer.name,cl.body.customer.phone,p?p.name:"مستقلة",cl.body.refs.quote&&cl.body.refs.quote.no||"",CC.DOC_ST[cl.status],c.cur].concat(fin?[CC.fromMinor(c.req,c.dec),CC.fromMinor(c.collected,c.dec),CC.fromMinor(c.remaining,c.dec),CC.COL_ST[CC.collectionStatus(c,cl)]||""]:[]).concat([cl.body.dueDate||""]))});
 var csv="\ufeff"+out.map(function(r){return r.map(function(x){x=String(x==null?"":x);return /[",\n]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x}).join(",")}).join("\r\n");
 var bytes=new TextEncoder().encode(csv);if(window.store&&window.store.fileSave)window.store.fileSave("تقرير_المطالبات_"+CC.today()+".csv",bytes,true).then(function(){toast("صُدّر التقرير","ok")});
 else{var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([bytes],{type:"text/csv"}));a.download="claims-"+CC.today()+".csv";a.click()}}
async function viewImg(src){if(src)await modal("صورة",'<img src="'+H(src)+'" style="max-width:100%;border-radius:8px">',null,{wide:true,cancel:"إغلاق"})}

/* ---------- لوحة التوقيع ---------- */
function sigPad(title){return new Promise(function(res){var data=null;
 modal(title,'<div class="cl-pad"><canvas width="900" height="300" id="sig-cv"></canvas></div><div class="cl-row"><button type="button" data-sc="clear">مسح</button><span class="u-muted">وقّع بالإصبع أو الماوس داخل المربع</span></div>',"اعتماد التوقيع",
  {wide:true,onOpen:function(d){var cv=d.querySelector("#sig-cv"),x=cv.getContext("2d"),dn=false,any=false;x.lineWidth=3.2;x.lineCap="round";x.strokeStyle="#0b2a5b";
   function pt(e){var r=cv.getBoundingClientRect();return [(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]}
   cv.addEventListener("pointerdown",function(e){dn=true;any=true;cv.setPointerCapture(e.pointerId);var p=pt(e);x.beginPath();x.moveTo(p[0],p[1])});
   cv.addEventListener("pointermove",function(e){if(!dn)return;var p=pt(e);x.lineTo(p[0],p[1]);x.stroke()});cv.addEventListener("pointerup",function(){dn=false});
   d.addEventListener("click",function(e){if(e.target.closest("[data-sc=clear]")){x.clearRect(0,0,cv.width,cv.height);any=false}});d._sig=function(){return any?cv.toDataURL("image/png"):null}},
   onOk:function(d){data=d._sig();if(!data)throw new Error("لم يتم التوقيع");return true}}).then(function(){res(data)})})}

/* ---------- من المحررات والمشاريع ---------- */
async function fromEditor(kind){var u=U();if(!u||!u.getEdit)return;var s=u.getEdit(kind);if(!s||!s.key){toast("احفظ المستند أولاً","warn");return}
 var dd=await docs(true),x=dd.filter(function(z){return z.id===s.key})[0];if(!x){toast("احفظ المستند أولاً","warn");return}
 go();var pm=u.prGet().map[x.id],p=pm&&pm!=="-"?u.getP(pm):null;
 var cl=CC.blank({project:p?p.id:null,body:Object.assign(defaultsBody(),{currency:x.cur||"₪",customer:{name:x.cust||"",title:"",phone:(p&&p.phone)||"",address:(p&&p.place)||""}})});
 if(p)cl.body.project={name:p.name,desc:"",kw:"",kwh:"",installDate:""};
 if(!p&&!can("claims.create_independent")){toast("المستند غير مرتبط بمشروع، وإنشاء مطالبة مستقلة يحتاج صلاحية","bad");return}
 await fillFromDocs(cl,[x],true);openNew(cl)}
function projectTabs(){var o=[];if(can("claims.view"))o.push(["claims","المطالبات المالية"]);if(can("equipment.view"))o.push(["equip","الأجهزة والكفالات"]);return o}
function projectBtn(pid){return can("claims.create")?'<button type="button" data-clnewp="'+H(pid)+'">'+ic("file-badge")+' مطالبة مالية</button>':''}
function projectTab(p,s){var cls=CS.all().filter(function(c){return !c.deleted&&c.project===p.id}),fin=finOk(),d=CC.dec(p.cur),dd=DOCS||[];
 var tot=0,col=0,pend=0,open=0;cls.forEach(function(cl){var c=calcOf(cl,dd);if(cl.status==="issued"||cl.status==="approved"){tot+=c.req;col+=c.collected;pend+=c.chequesPending;open+=c.remaining}});
 var agreement=CC.toMinor(String(Math.round(s.sales*1000)/1000),d),rec=CC.toMinor(String(Math.round(s.received*1000)/1000),d),last=cls.filter(function(c){return c.number}).sort(function(a,b){return b.number-a.number})[0];
 var h='<div class="cl-ptab"><div class="cl-row">'+projectBtn(p.id)+'</div>';
 if(fin)h+='<div class="cl-fin"><div><span>إجمالي الاتفاق</span><b>'+CC.fmt(agreement,d)+'</b></div><div><span>المطالبات الصادرة</span><b>'+CC.fmt(tot,d)+'</b></div><div><span>المبالغ المحصّلة (كل المشروع)</span><b class="pos">'+CC.fmt(rec,d)+'</b></div><div><span>الشيكات المعلقة</span><b>'+CC.fmt(pend,d)+'</b></div>'
  +'<div><span>الرصيد المتبقي</span><b>'+CC.fmt(agreement-rec,d)+'</b></div><div><span>الرصيد غير المطالب به</span><b>'+CC.fmt(Math.max(0,agreement-rec-open),d)+'</b></div><div><span>آخر مطالبة</span><b>'+(last?"رقم "+last.number+" · "+dmy(last.body.date):"—")+'</b></div></div>';
 h+=cls.length?'<div class="cl-tw"><table class="cl-tbl"><thead><tr><th>الرقم</th><th>التاريخ</th>'+(fin?'<th class="n">القيمة</th><th class="n">المحصّل</th>':'')+'<th>الحالة</th>'+(fin?'<th>التحصيل</th>':'')+'</tr></thead><tbody>'+cls.sort(function(a,b){return String(b.body.date).localeCompare(String(a.body.date))}).map(function(cl){var c=calcOf(cl,dd);
  return '<tr data-clopen="'+cl.id+'"><td><b>'+H(noTxt(cl))+'</b></td><td dir="ltr">'+dmy(cl.body.date)+'</td>'+(fin?'<td class="n">'+CC.fmt(c.req,c.dec)+'</td><td class="n pos">'+CC.fmt(c.collected,c.dec)+'</td>':'')+'<td>'+stBadge(cl.status)+'</td>'+(fin?'<td>'+colBadge(CC.collectionStatus(c,cl))+'</td>':'')+'</tr>'}).join("")+'</tbody></table></div>':'<p class="u-muted">لا توجد مطالبات لهذا المشروع.</p>';
 return h+'</div>'}
function projectEquip(p){var list=CS.eqAll().filter(function(e){return !e.deleted&&e.project===p.id}),today=CC.today(),ed=can("equipment.create")||can("equipment.manage_serials");
 var h='<div class="cl-ptab">'+(ed?'<div class="cl-row"><button type="button" data-eqadd="'+H(p.id)+'">'+ic("plus")+' جهاز</button></div>':'');
 if(!list.length)return h+'<p class="u-muted">لا توجد أجهزة مسجّلة. أضفها هنا أو احفظها من ملحق مطالبة.</p></div>';
 return h+'<div class="cl-tw"><table class="cl-tbl"><thead><tr><th>التصنيف</th><th>الجهاز</th><th>الكمية</th><th>الرقم التسلسلي</th><th>التركيب</th><th>الكفالات</th><th></th></tr></thead><tbody>'+list.map(function(e){var b=e.body||{};
  return '<tr><td>'+H(CC.EQ_CAT[b.cat]||"")+'</td><td><b>'+H(b.name||"")+'</b><br><small dir="ltr">'+H([b.maker,b.model].filter(Boolean).join(" · "))+'</small></td><td>'+H(b.qty||1)+'</td><td dir="ltr"><b>'+H(e.serial||"—")+'</b></td><td dir="ltr">'+dmy(b.installDate)+'</td><td>'+(b.warranties||[]).map(function(w){var st=w.start||b.installDate,end=w.end||(st?CC.addDur(st,w.dur,w.unit):"");var s=CC.warrantyStatus({start:st,end:end,status:w.status},today);return '<div class="cl-war '+s+'">'+H(CC.WAR_T[w.type]||"")+' '+H(CC.durText(w.dur,w.unit))+(end?' → <span dir="ltr">'+dmy(end)+'</span>':'')+' · '+H(CC.WAR_ST[s])+'</div>'}).join("")+'</td>'
  +'<td>'+(ed?'<button type="button" class="icon ghost" data-eqed="'+H(e.id)+'" aria-label="تعديل">'+ic("pencil")+'</button>':'')+'</td></tr>'}).join("")+'</tbody></table></div></div>'}
document.addEventListener("click",async function(e){var a=e.target.closest&&e.target.closest("[data-eqadd],[data-eqed]");if(!a)return;var pid=a.dataset.eqadd,e0=a.dataset.eqed?CS.eq(a.dataset.eqed):null;if(e0)pid=e0.project;
 var b=e0?e0.body:{cat:"other",qty:"1",warranties:[]};var full=can("equipment.edit")||!e0;
 var v=await modal(e0?"تعديل جهاز":"إضافة جهاز",'<div class="cl-g2"><label class="g-f"><span>التصنيف</span><select id="eq-c"'+(full?"":" disabled")+'>'+Object.keys(CC.EQ_CAT).map(function(k){return '<option value="'+k+'"'+(b.cat===k?" selected":"")+'>'+CC.EQ_CAT[k]+'</option>'}).join("")+'</select></label>'
  +'<label class="g-f"><span>اسم الجهاز</span><input id="eq-n" value="'+H(b.name||"")+'"'+(full?"":" disabled")+'></label><label class="g-f"><span>الشركة المصنعة</span><input id="eq-m" dir="ltr" value="'+H(b.maker||"")+'"'+(full?"":" disabled")+'></label><label class="g-f"><span>الموديل</span><input id="eq-o" dir="ltr" value="'+H(b.model||"")+'"'+(full?"":" disabled")+'></label>'
  +'<label class="g-f"><span>القدرة / السعة</span><input id="eq-p" dir="ltr" value="'+H(b.power||"")+'"'+(full?"":" disabled")+'></label><label class="g-f"><span>الكمية</span><input id="eq-q" dir="ltr" value="'+H(b.qty||"1")+'"'+(full?"":" disabled")+'></label>'
  +'<label class="g-f"><span>الرقم التسلسلي</span><input id="eq-s" dir="ltr" class="mono" value="'+H(e0&&e0.serial||"")+'"></label><label class="g-f"><span>تاريخ التركيب</span><input type="date" id="eq-d" value="'+H(b.installDate||"")+'"></label>'
  +'<label class="g-f"><span>كفالة المنتج (سنوات)</span><input id="eq-w1" dir="ltr" value="'+H(((b.warranties||[]).filter(function(w){return w.type==="product"})[0]||{}).dur||"")+'"'+(can("warranties.edit")||can("warranties.create")?"":" disabled")+'></label><label class="g-f"><span>كفالة الإنتاج (سنوات)</span><input id="eq-w2" dir="ltr" value="'+H(((b.warranties||[]).filter(function(w){return w.type==="performance"})[0]||{}).dur||"")+'"'+(can("warranties.edit")||can("warranties.create")?"":" disabled")+'></label>'
  +'<label class="g-f" style="grid-column:1/-1"><span>ملاحظات</span><input id="eq-x" value="'+H(b.notes||"")+'"'+(full?"":" disabled")+'></label></div>',"حفظ",{wide:true,onOk:function(d){var g=function(i){return d.querySelector(i).value.trim()};
   var s=g("#eq-s");if(s&&CS.eqAll().some(function(x){return !x.deleted&&x.active!==false&&x.id!==(e0&&e0.id)&&String(x.serial).toLowerCase()===s.toLowerCase()&&x.project!==pid}))throw new Error("الرقم التسلسلي مسجّل كتركيب نشط في مشروع آخر — يلزم نقل موثّق");
   var ws=[];if(g("#eq-w1"))ws.push({type:"product",dur:g("#eq-w1"),unit:"y",basis:"install"});if(g("#eq-w2"))ws.push({type:"performance",dur:g("#eq-w2"),unit:"y",basis:"install"});
   return {cat:g("#eq-c"),name:g("#eq-n"),maker:g("#eq-m"),model:g("#eq-o"),power:g("#eq-p"),qty:g("#eq-q")||"1",serial:s,installDate:g("#eq-d"),notes:g("#eq-x"),warranties:ws}}});
 if(!v||v===true)return;var ent=e0||{id:CC.uid(),project:pid,active:true,history:[]};ent.serial=v.serial;delete v.serial;ent.body=Object.assign({},ent.body||{},v);(ent.history=ent.history||[]).push({at:Date.now(),t:e0?"edit":"create"});CS.eqPut(ent);
 if(U().curView==="p"&&U().prRender)U().prRender();else renderList()});

/* ---------- الإعدادات ---------- */
async function renderSettings(box){var s=JSON.parse(JSON.stringify(CS.settings())),edit=can("claims.manage_numbering")||can("settings.manage");s.contacts=s.contacts||{};
 var roles=["ADMIN","MANAGER","ACCOUNTANT"],rn={ADMIN:"مسؤول",MANAGER:"مدير مشاريع",ACCOUNTANT:"محاسب"};
 var h='<div class="card"><h3>'+ic("hash")+' ترقيم المطالبات</h3><p>ترقيم مستقل عن الفواتير وعروض الأسعار. الرقم الرسمي يعطيه الخادم عند الإصدار فقط، والمسودات بلا رقم. رقم المطالبة الملغاة لا يُعاد استخدامه.</p><div id="cl-numbox"><span class="u-spin sm"></span></div></div>';
 h+='<div class="card"><h3>'+ic("settings")+' القيم الافتراضية</h3><div class="cl-g2">'
  +'<label class="g-f"><span>العملة الافتراضية</span><select id="cs-cur">'+[["₪","شيكل ₪"],["$","دولار $"],["€","يورو €"],["JD","دينار JD"]].map(function(x){return '<option value="'+x[0]+'"'+((s.currency||"₪")===x[0]?" selected":"")+'>'+x[1]+'</option>'}).join("")+'</select></label>'
  +'<label class="g-f"><span>مهلة الاستحقاق الافتراضية (أيام)</span><input id="cs-due" dir="ltr" value="'+H(s.dueDays||"")+'" placeholder="بدون"></label>'
  +'<label class="g-f"><span>هاتف التذييل</span><input id="cs-ph" dir="ltr" value="'+H(s.contacts.phone||"0598781241")+'"></label><label class="g-f"><span>بريد التذييل</span><input id="cs-em" dir="ltr" value="'+H(s.contacts.email||"unipower.ps@gmail.com")+'"></label>'
  +'<label class="g-f" style="grid-column:1/-1"><span>نص الضريبة (عند عدم احتسابها)</span><input id="cs-tax" value="'+H(s.taxNote||"المبلغ لا يشمل ضريبة القيمة المضافة.")+'"></label>'
  +'<label class="g-f" style="grid-column:1/-1"><span>ملاحظة الكفالات في نهاية الملحق</span><input id="cs-war" value="'+H(s.warrantyNote||"تسري الكفالات حسب شروط الشركات المصنّعة، وتبدأ من تاريخ تركيب النظام.")+'"></label>'
  +'<label class="g-f" style="grid-column:1/-1"><span>الشروط الافتراضية</span><textarea id="cs-terms" rows="2">'+H(s.defaultTerms||"")+'</textarea></label>'
  +'<label class="g-f"><span>تنبيهات الشيكات قبل الاستحقاق (أيام)</span><input id="cs-rem" dir="ltr" value="'+H((s.remind||[7,3,1]).join(","))+'"></label>'
  +'<label class="g-f"><span>رمز QR للتحقق</span><select disabled><option>غير مفعّل — يحتاج خدمة تحقق منشورة</option></select></label></div></div>';
 h+='<div class="card"><h3>'+ic("shield")+' حدود وصلاحيات</h3><p>لا قيم مفروضة: اتركها فارغة إن لم ترد حداً.</p><div class="cl-g2">'+roles.map(function(r){return '<label class="g-f"><span>الحد الأعلى للخصم — '+rn[r]+' (%)</span><input data-md="'+r+'" dir="ltr" value="'+H((s.maxDisc||{})[r]||"")+'"></label>'}).join("")+'</div>'
  +'<p class="u-muted" style="font-size:12px">المسؤولون المخوّلون بالاعتماد والإصدار يُحددون من الإدارة ← الموظفون (صلاحيات «اعتماد المطالبات» و«الإصدار الرسمي»). منشئ المطالبة لا يعتمدها بنفسه (إلا المالك).</p></div>';
 if(edit)h+='<div class="cl-row"><button type="button" class="pri" id="cs-save">'+ic("save")+' حفظ الإعدادات</button></div>';
 box.innerHTML=h;bindIcons(box);if(!edit)box.querySelectorAll("input,select,textarea").forEach(function(i){i.disabled=true});
 var sb=$("cs-save");if(sb)sb.onclick=function(){var g=function(i){return $(i).value.trim()};s.currency=g("cs-cur");s.dueDays=g("cs-due");s.contacts={phone:g("cs-ph"),email:g("cs-em")};s.taxNote=g("cs-tax");s.warrantyNote=g("cs-war");s.defaultTerms=g("cs-terms");
  s.remind=g("cs-rem").split(/[,\s]+/).map(function(x){return parseInt(x,10)}).filter(function(x){return x>0});s.maxDisc={};box.querySelectorAll("[data-md]").forEach(function(i){if(i.value.trim())s.maxDisc[i.dataset.md]=i.value.trim()});
  CS.setSettings(s);toast("حُفظت إعدادات المطالبات","ok")};
 numberingUi($("cl-numbox"))}
async function numberingUi(box){if(!box)return;if(!online()||!window.AuthService||!AuthService.session()){box.innerHTML='<p class="u-muted">الترقيم يحتاج اتصالاً بالخادم.</p>';return}
 try{var org=OrganizationService.orgId(),n=await AuthService.rpc("claim_numbering",{p_org:org});
  box.innerHTML='<div class="u-kv"><span>آخر رقم مستعمل</span><b dir="ltr">'+(n.configured?n.last:"غير محدد بعد")+'</b><span>أعلى رقم صادر من النظام</span><b dir="ltr">'+(n.max_used||"—")+'</b><span>الرقم التالي</span><b dir="ltr">'+(Math.max(n.last,n.max_used)+1)+'</b></div>'
   +(can("claims.manage_numbering")?'<div class="cl-row"><label class="g-f"><span>آخر رقم مطالبة فعلي قبل بدء النظام</span><input id="cn-v" dir="ltr" inputmode="numeric" placeholder="مثال: 34" style="width:140px"></label><button type="button" id="cn-s">تأكيد بكلمة المرور</button></div><p class="u-muted" style="font-size:12px">لا نفترض أي رقم: أدخل آخر رقم فعلي (مثلاً 34) ليبدأ الترقيم من التالي بعد تأكيدك.</p>':'');
  var bt=$("cn-s");if(bt)bt.onclick=async function(){var v=parseInt($("cn-v").value,10);if(!(v>=0)){toast("أدخل رقماً صحيحاً","bad");return}
   if(!await confirmBox("تأكيد: آخر مطالبة فعلية هي رقم "+v+"، والمطالبة التالية ستأخذ الرقم "+(v+1)+".","تأكيد"))return;
   try{if(window.uiAdmin&&uiAdmin.reauth){var ok=await uiAdmin.reauth();if(!ok)return}var r=await AuthService.rpc("set_claim_number_start",{p_org:org,p_last:v});toast("المطالبة التالية: رقم "+r.next,"ok");numberingUi(box)}catch(e){toast(e.message||"تعذّر","bad")}}}
 catch(e){box.innerHTML='<p class="u-muted">'+H(e.message||"تعذّر جلب الترقيم")+'</p>'}}

/* ---------- قائمة الإجراءات ---------- */
async function rowMenu(id){V.id=id;V.mode="edit";show()}

/* ---------- العرض ---------- */
function go(){var u=U();if(u)u.showView("cl")}
async function show(){if(!CS.ready())await CS.load();if(V.mode==="edit")await renderEdit();else await renderList()}
var remindDone=false;
async function reminders(){if(remindDone||!finOk())return;remindDone=true;var key="uni_cl_rem_"+CC.today();try{if(localStorage.getItem(key))return;localStorage.setItem(key,"1")}catch(e){}
 var days=CS.settings().remind||[7,3,1],t=CC.today(),hits=[];CS.all().forEach(function(cl){((cl.col||{}).cheques||[]).forEach(function(c){if(!c.due||["received","due","agreed","deposited"].indexOf(c.status)<0)return;var d=daysBetween(t,c.due);if(days.indexOf(d)>=0||d===0||d<0)hits.push({cl:cl,c:c,d:d})})});
 if(hits.length)toast(hits.length+" شيك "+(hits.some(function(h){return h.d<0})?"متأخر أو ":"")+"يستحق قريباً — راجع «المطالبات المالية ← الشيكات»","warn",8000)}
window.uiClaims={show:show,go:go,newDialog:newDialog,projectTabs:projectTabs,projectTab:projectTab,projectEquip:projectEquip,projectBtn:projectBtn,state:V,
 open:function(id){V.id=id;V.mode="edit";go()},_calc:calcOf,_docs:docs};
CS.on(function(){var vc=$("viewClaims");if(vc&&!vc.hidden&&V.mode==="list"){clearTimeout(CS._rt);CS._rt=setTimeout(function(){var v2=$("viewClaims");if(V.mode==="list"&&v2&&!v2.hidden&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest(".cl-tb")))renderList()},300)}});
CS.load().then(function(){setTimeout(reminders,4000)});
if(window.UniCloud)UniCloud.on("unlocked",function(){var vc=$("viewClaims");if(vc&&!vc.hidden)show()});
})();
