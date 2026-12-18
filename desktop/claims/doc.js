/* UniPower — مستند المطالبة المالية الرسمي (A4) + ملحق الأجهزة + كشف الدفعات + جدول الشيكات
   يُبنى بنص حقيقي (ليس صورة) ويُقسَّم على صفحات بالقياس الفعلي: تكرار رأس الجدول، عدم تقطيع الصف، تذييل ثابت، ترقيم صفحات. */
(function(){
"use strict";
var CC=window.ClaimsCore;
function H(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function dmy(s){if(!s)return "";var p=String(s).slice(0,10).split("-");return p.length===3?p[2]+"/"+p[1]+"/"+p[0]:String(s)}
function ltr(t){return '<span dir="ltr" class="ltr">'+H(t)+'</span>'}
function M(n,c){return CC.fmt(n,c.dec)}
var ICON={mail:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
 phone:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>'};

var CSS=[
'.cl-page{width:210mm;height:297mm;position:relative;background:#fff;color:#0f1f3d;font-family:Cairo,"Segoe UI",Tahoma,sans-serif;direction:rtl;overflow:hidden;box-sizing:border-box;display:flex;flex-direction:column;-webkit-print-color-adjust:exact;print-color-adjust:exact}',
'.cl-page *{box-sizing:border-box}',
'.cl-page .topbar{height:5mm;background:linear-gradient(90deg,#2f7de1,#0b2a5b);flex:none}',
'.cl-page .hd{display:flex;align-items:flex-start;justify-content:space-between;padding:7mm 12mm 4mm;flex:none}',
'.cl-page .hd img{height:17mm;max-width:85mm;object-fit:contain}',
'.cl-page .ttl{text-align:left}.cl-page .ttl h1{margin:0;font-size:21pt;font-weight:700;color:#0b2a5b;line-height:1.2}',
'.cl-page .ttl .no{display:inline-block;margin-top:2mm;background:#0b2a5b;color:#fff;border-radius:99px;padding:1.2mm 6mm;font-size:10.5pt;font-weight:600}',
'.cl-page .ttl .no.tmp{background:#94a3b8}',
'.cl-page .sep{height:.4mm;background:#e3e8f1;margin:0 12mm;flex:none}',
'.cl-page .flow{flex:1;padding:5mm 12mm 0;overflow:hidden;min-height:0}',
'.cl-page .cards{display:grid;grid-template-columns:1fr 1fr;gap:3.2mm;margin-bottom:5mm}',
'.cl-page .card{background:#f4f7fc;border-radius:2.5mm;border-left:1.3mm solid #2f6fde;padding:2.6mm 4mm}',
'.cl-page .card small{display:block;font-size:7.5pt;color:#6b7a93;margin-bottom:.6mm}.cl-page .card b{font-size:10.5pt;color:#0b2a5b}',
'.cl-page h2{font-size:12pt;margin:0 0 2.5mm;color:#0b2a5b;display:flex;align-items:center;gap:2mm}.cl-page h2::before{content:"";width:1.2mm;height:4.6mm;border-radius:1mm;background:#2f6fde}',
'.cl-page table{width:100%;border-collapse:separate;border-spacing:0;font-size:9.5pt;margin-bottom:4mm;border:.3mm solid #e3e8f1;border-radius:2.5mm;overflow:hidden}',
'.cl-page th{background:#0b2a5b;color:#fff;font-weight:600;padding:2.6mm 3mm;text-align:right;font-size:9pt}',
'.cl-page td{padding:2.4mm 3mm;border-top:.3mm solid #e9edf4;vertical-align:middle}',
'.cl-page td.n,.cl-page th.n{text-align:left;white-space:nowrap}.cl-page td.c,.cl-page th.c{text-align:center}.cl-page td.i{width:9mm;color:#6b7a93}',
'.cl-page tr.subt td{background:#f6f8fc;color:#55647d}.cl-page tr.disc td{color:#d93b3b}.cl-page tr.prev td{color:#1e7f4f}',
'.cl-page tr.tot td{background:#0b2a5b;color:#fff;font-weight:700;font-size:11pt;padding:3mm}',
'.cl-page tr.sec td{background:#eef3fb;font-weight:700;color:#0b2a5b}.cl-page tr.note td{font-size:8pt;color:#6b7a93;border-top:0;padding-top:0}',
'.cl-page .itm b{display:block;font-weight:700;font-size:9.5pt}.cl-page .itm small{display:block;color:#6b7a93;font-size:7.5pt;direction:ltr;text-align:right}',
'.cl-page .words{border:.35mm dashed #b7c3d8;border-radius:2.5mm;padding:2.8mm 4mm;font-size:9.5pt;margin-bottom:2mm}.cl-page .words b{color:#0b2a5b}',
'.cl-page .taxn,.cl-page .duen{font-size:8pt;color:#6b7a93;margin:0 0 4mm}',
'.cl-page .pays{display:grid;grid-template-columns:repeat(2,1fr);gap:3.5mm;margin-bottom:5mm}.cl-page .pays.n1{grid-template-columns:1fr}.cl-page .pays.n3{grid-template-columns:repeat(3,1fr)}',
'.cl-page .pay{background:#f4f7fc;border-radius:2.5mm;border-top:1mm solid #2f6fde;text-align:center;padding:3mm 2mm}',
'.cl-page .pay .p{font-size:14pt;font-weight:700;color:#0b2a5b}.cl-page .pay .a{font-size:10.5pt;font-weight:600}.cl-page .pay .m{font-size:8pt;color:#6b7a93;margin-top:1mm}',
'.cl-page .txt{font-size:8.5pt;color:#334;white-space:pre-wrap;margin-bottom:4mm;line-height:1.7}',
'.cl-page .sigs{display:flex;justify-content:space-between;gap:20mm;padding:6mm 6mm 0}.cl-page .sig{flex:1;text-align:center;font-size:8.5pt;color:#55647d;position:relative;min-height:22mm;display:flex;flex-direction:column;justify-content:flex-end}',
'.cl-page .sig .ln{border-top:.3mm solid #8a96ab;padding-top:1.6mm}.cl-page .sig img.s{max-height:16mm;max-width:50mm;margin:0 auto -2mm;display:block;object-fit:contain}',
'.cl-page .sig img.stamp{position:absolute;left:50%;top:-8mm;transform:translateX(-50%) rotate(-6deg);max-height:28mm;max-width:42mm;opacity:.9}',
'.cl-page .sig .who{font-size:8pt;color:#0b2a5b}',
'.cl-page .ft{height:15mm;flex:none;position:relative;background:#0b2a5b;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 12mm;font-size:9pt}',
'.cl-page .ft::before{content:"";position:absolute;top:-1.2mm;left:0;right:0;height:1.2mm;background:#2f7de1}',
'.cl-page .ft span{display:flex;align-items:center;gap:2.5mm;direction:ltr}.cl-page .ft i{width:7mm;height:7mm;border-radius:50%;background:rgba(255,255,255,.15);display:flex;align-items:center;justify-content:center}.cl-page .ft i svg{width:3.6mm;height:3.6mm}',
'.cl-page .ft .pg{position:absolute;left:50%;transform:translateX(-50%);opacity:.75;font-size:8pt;direction:rtl}',
'.cl-page .wm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:5}.cl-page .wm b{transform:rotate(-30deg);font-size:46pt;color:rgba(217,59,59,.13);white-space:nowrap;font-weight:700;border:2mm solid rgba(217,59,59,.13);padding:2mm 10mm;border-radius:6mm}',
'.cl-page .cont{font-size:8pt;color:#6b7a93;margin:-1.5mm 0 2mm}',
'.cl-page .ltr{direction:ltr;unicode-bidi:isolate}',
'.cl-page .wnote{font-size:8.5pt;color:#55647d;margin-top:1mm}'
].join("\n");

function settings(){return (window.ClaimsStore&&window.ClaimsStore.settings())||{}}
function logo(){var im=document.querySelector("#inv img");return im?im.src:""}

/* ---------- كتل الصفحة الأولى ---------- */
function partClaim(cl,c,o){var b=cl.body||{},f=cl.fin||{},pr=b.print||{},st=settings(),blocks=[],cur=c.cur;
 var curName=CC.CURNAME[cur]||cur;
 var ref=b.refs&&b.refs.quote&&b.refs.quote.no?ltr(b.refs.quote.no)+(b.refs.quote.date?" · "+dmy(b.refs.quote.date):""):((b.refs&&b.refs.invoices||[]).map(function(x){return ltr(x.no)}).join("، "));
 var cust=[b.customer&&b.customer.title,b.customer&&b.customer.name].filter(Boolean).join(" ")+(b.customer&&b.customer.address?" – "+b.customer.address:"");
 var pdesc=(b.project&&(b.project.desc||b.project.name))||"";
 var cards=[["تاريخ المطالبة",dmy(b.date)]];if(ref)cards.push([b.refs&&b.refs.quote&&b.refs.quote.no?"مرجع عرض السعر":"مرجع الفاتورة",ref]);
 cards.push(["المطلوب من",H(cust)]);if(pdesc)cards.push(["المشروع",H(pdesc)]);
 blocks.push({html:'<div class="cards">'+cards.map(function(x){return '<div class="card"><small>'+x[0]+'</small><b>'+(x[0]==="تاريخ المطالبة"?ltr(x[1]):x[1])+'</b></div>'}).join("")+'</div>'});
 if(o.fin){
  blocks.push({html:'<h2>تفاصيل المطالبة</h2>',keepNext:true});
  var det=c.mode==="detailed"&&pr.detailed!==false,hideU=f.hideUnit,hasD=c.lines.some(function(x){return x.it&&x.it.desc}),hasU=c.lines.some(function(x){return x.it&&x.it.unit});
  var head=det?'<tr><th class="i">#</th><th>الصنف</th>'+(hasD?'<th>الوصف</th>':'')+'<th class="c">الكمية</th>'+(hasU?'<th class="c">الوحدة</th>':'')+(hideU?'':'<th class="n">سعر الوحدة</th>')+'<th class="n">الإجمالي ('+curName+')</th></tr>'
             :'<tr><th class="i">#</th><th>البيان</th><th class="n">المبلغ ('+curName+')</th></tr>';
  var cols=det?(4+(hasD?1:0)+(hasU?1:0)+(hideU?0:1)):3,rows=[],n=0;
  c.lines.forEach(function(x){var it=x.it;
   if(it.kind==="sub"){rows.push('<tr class="sec"><td colspan="'+cols+'">'+H(it.n)+'</td></tr>');return}
   if(it.kind==="note"){rows.push('<tr class="note"><td></td><td colspan="'+(cols-1)+'">'+H(it.n)+'</td></tr>');return}
   n++;
   if(det)rows.push('<tr><td class="i">'+n+'</td><td>'+H(it.n)+'</td>'+(hasD?'<td>'+H(it.desc||"")+'</td>':'')+'<td class="c">'+H(it.q||"")+'</td>'+(hasU?'<td class="c">'+H(it.unit||"")+'</td>':'')+(hideU?'':'<td class="n">'+(it.p!==""&&it.p!=null?M(CC.toMinor(it.p,c.dec),c):"")+'</td>')+'<td class="n">'+M(x.a,c)+'</td></tr>');
   else rows.push('<tr><td class="i">'+n+'</td><td>'+H(it.n)+(it.desc?'<div style="font-size:8pt;color:#6b7a93">'+H(it.desc)+'</div>':'')+'</td><td class="n">'+M(x.a,c)+'</td></tr>');
   if(it.note)rows.push('<tr class="note"><td></td><td colspan="'+(cols-1)+'">'+H(it.note)+'</td></tr>')});
  var foot=[],lc=cols-1;
  if(c.disc&&pr.disc!==false){foot.push('<tr class="subt"><td colspan="'+lc+'">المجموع قبل الخصم</td><td class="n">'+M(c.sub,c)+'</td></tr>');foot.push('<tr class="disc"><td colspan="'+lc+'">خصم</td><td class="n">'+M(c.disc,c)+' -</td></tr>')}
  if(c.tax&&f.tax&&f.tax.mode==="excl"){foot.push('<tr class="subt"><td colspan="'+lc+'">الصافي</td><td class="n">'+M(c.net,c)+'</td></tr>');foot.push('<tr class="subt"><td colspan="'+lc+'">ضريبة القيمة المضافة ('+H(f.tax.rate)+'%)</td><td class="n">'+M(c.tax,c)+'</td></tr>')}
  var partial=c.req!==c.total;
  if(partial||(c.prev&&pr.prev!==false)){
   foot.push('<tr class="subt"><td colspan="'+lc+'">'+(c.tax&&f.tax.mode==="excl"?"الإجمالي شامل الضريبة":"إجمالي الاتفاق")+'</td><td class="n">'+M(c.total,c)+'</td></tr>');
   if(c.prev&&pr.prev!==false)foot.push('<tr class="prev"><td colspan="'+lc+'">الدفعات السابقة</td><td class="n">'+M(c.prev,c)+' -</td></tr>');
   if(partial&&c.type!=="final"&&c.type!=="full"&&c.due!==c.req)foot.push('<tr class="subt"><td colspan="'+lc+'">المتبقي قبل هذه المطالبة</td><td class="n">'+M(c.due,c)+'</td></tr>');
   foot.push('<tr class="tot"><td colspan="'+lc+'">'+(c.type==="stage"&&f.stage?"المطلوب — "+H(f.stage):"المبلغ المطلوب في هذه المطالبة")+'</td><td class="n">'+M(c.req,c)+'</td></tr>')}
  else foot.push('<tr class="tot"><td colspan="'+lc+'">الإجمالي المطلوب</td><td class="n">'+M(c.req,c)+'</td></tr>');
  blocks.push({table:true,head:head,rows:rows,foot:foot});
  if(pr.words!==false)blocks.push({html:'<div class="words">المبلغ كتابةً: <b>'+H(CC.words(c.req,cur))+'.</b></div>'});
  var tn=f.tax&&f.tax.mode==="excl"?"المبلغ يشمل ضريبة القيمة المضافة بنسبة "+H(f.tax.rate)+"%.":(f.tax&&f.tax.mode==="incl"?"الأسعار شاملة ضريبة القيمة المضافة ("+H(f.tax.rate)+"%).":(st.taxNote||"المبلغ لا يشمل ضريبة القيمة المضافة."));
  blocks.push({html:'<p class="taxn">'+tn+(pr.due!==false&&b.dueDate?' &nbsp;·&nbsp; تاريخ الاستحقاق: '+ltr(dmy(b.dueDate)):'')+'</p>'});
  if(c.terms.length){var nc=c.terms.length===1?"n1":(c.terms.length===3?"n3":"");
   blocks.push({html:'<h2>طريقة الدفع</h2>',keepNext:true});
   for(var i=0;i<c.terms.length;i+=(nc==="n3"?3:2)){var grp=c.terms.slice(i,i+(nc==="n3"?3:2));
    blocks.push({html:'<div class="pays '+(grp.length===1&&c.terms.length===1?"n1":nc)+'">'+grp.map(function(x){var t=x.t,pc=c.req?Math.round(x.a*10000/c.req)/100:0;
     var pcTxt=t.by==="pct"&&t.pct?String(t.pct).replace(/\.0+$/,""):String(pc).replace(/\.0+$/,"");
     return '<div class="pay"><div class="p">'+ltr(pcTxt+"%")+'</div><div class="a">'+M(x.a,c)+' '+curName+'</div><div class="m">'+H(t.note||CC.PAY_M[t.m]||"")+'</div></div>'}).join("")+'</div>'})}}
 }
 if(b.terms)blocks.push({html:'<h2>الشروط</h2><div class="txt">'+H(b.terms)+'</div>'});
 if(b.notes)blocks.push({html:'<div class="txt">'+H(b.notes)+'</div>'});
 blocks.push({html:sigs(cl,o),sig:true});
 return {cards:"",blocks:blocks}}
function sigs(cl,o){var b=cl.body||{},s=b.sig||{},pr=b.print||{};
 var cust='<div class="sig">'+(s.customer?'<img class="s" src="'+H(s.customer)+'" alt="">':'')+'<div class="ln">توقيع الزبون'+(s.customerDate?' · '+ltr(dmy(s.customerDate)):'')+'</div></div>';
 var comp='<div class="sig">'+(o.stamp&&pr.stamp!==false?'<img class="stamp" src="'+H(o.stamp)+'" alt="">':'')+(o.official&&s.company&&pr.sign!==false?'<img class="s" src="'+H(s.company)+'" alt="">':'')
  +'<div class="ln">التوقيع والختم – UNIPOWER'+(b.signer&&b.signer.name?'<div class="who">'+H(b.signer.name)+(b.signer.title?' — '+H(b.signer.title):'')+'</div>':'')+'</div></div>';
 return '<div class="sigs">'+cust+comp+'</div>'}

/* ---------- الملحق ---------- */
function partAnnex(cl,c,o){var b=cl.body||{},a=b.annex||{},pr=b.print||{},blocks=[];
 var cust=[b.customer&&b.customer.title,b.customer&&b.customer.name].filter(Boolean).join(" ")+(b.customer&&b.customer.address?" – "+b.customer.address:"");
 var refTxt=(cl.number?"مطالبة رقم "+cl.number:"مطالبة (مسودة)")+" · "+dmy(b.date);
 var cards=[["مرجع المطالبة",refTxt],["الزبون",H(cust)]];if(o.annexProject&&b.project&&(b.project.desc||b.project.name))cards.push(["المشروع",H(b.project.desc||b.project.name)]);
 blocks.push({html:'<div class="cards">'+cards.map(function(x){return '<div class="card"><small>'+x[0]+'</small><b>'+x[1]+'</b></div>'}).join("")+'</div>'});
 blocks.push({html:'<h2>ملحق: الأجهزة والأرقام التسلسلية والكفالات</h2>',keepNext:true});
 var showS=pr.serials!==false;
 var head='<tr><th class="i">#</th><th>الصنف</th><th class="c">الكمية</th>'+(showS?'<th class="c">الرقم التسلسلي (Serial No)</th>':'')+'<th class="c">الكفالة</th></tr>',rows=[];
 (a.rows||[]).forEach(function(r,i){var spec=[r.model,r.specs].filter(Boolean).join(" · ");
  var war=(r.warranties&&r.warranties.length?r.warranties.map(function(w){if(w.label)return H(w.label);return H((CC.durText(w.dur,w.unit)||"")+(w.type==="performance"?" على الإنتاج":(r.warranties.length>1&&w.type==="product"?(r.cat==="panels"?" على اللوح":" على المنتج"):"")))}).join("<br>"):H(r.war||"—"));
  rows.push('<tr><td class="i">'+(i+1)+'</td><td class="itm"><b>'+H(r.n||"")+'</b>'+(spec?'<small>'+H(spec)+'</small>':'')+(r.notes?'<small style="direction:rtl">'+H(r.notes)+'</small>':'')+'</td><td class="c">'+H(r.qty||"1")+'</td>'
   +(showS?'<td class="c">'+(r.serial?ltr(r.serial):"—")+'</td>':'')+'<td class="c">'+war+'</td></tr>')});
 if(!rows.length)rows.push('<tr><td colspan="'+(showS?5:4)+'" class="c" style="color:#6b7a93">لا توجد أجهزة مدرجة</td></tr>');
 blocks.push({table:true,head:head,rows:rows,foot:[]});
 if(pr.warrantyNote!==false)blocks.push({html:'<div class="wnote">'+H(a.note||settings().warrantyNote||"تسري الكفالات حسب شروط الشركات المصنّعة، وتبدأ من تاريخ تركيب النظام.")+'</div>'});
 return {blocks:blocks}}

/* ---------- كشف الدفعات / جدول الشيكات ---------- */
function partPayments(cl,c,o){var rows=(o.payments||[]).map(function(p,i){return '<tr><td class="i">'+(i+1)+'</td><td>'+ltr(dmy(p.d))+'</td><td>'+H(p.n||"")+'</td><td class="n">'+M(CC.toMinor(p.a,c.dec),c)+'</td></tr>'});
 if(!rows.length)rows.push('<tr><td colspan="4" class="c" style="color:#6b7a93">لا توجد دفعات محصّلة بعد</td></tr>');
 return {blocks:[{html:'<h2>كشف الدفعات المحصّلة</h2>',keepNext:true},{table:true,head:'<tr><th class="i">#</th><th>التاريخ</th><th>البيان</th><th class="n">المبلغ</th></tr>',rows:rows,
  foot:['<tr class="subt"><td colspan="3">المبلغ المطلوب</td><td class="n">'+M(c.req,c)+'</td></tr>','<tr class="prev"><td colspan="3">المحصّل فعلياً</td><td class="n">'+M(c.collected,c)+'</td></tr>','<tr class="tot"><td colspan="3">المتبقي</td><td class="n">'+M(c.remaining,c)+'</td></tr>']}]}}
function partCheques(cl,c,o){var ch=((cl.col||{}).cheques||[]).filter(function(x){return x.status!=="cancelled"&&x.status!=="replaced"});
 var rows=ch.map(function(x,i){return '<tr><td class="i">'+(i+1)+'</td><td>'+ltr(x.no||"—")+'</td><td>'+H(x.bank||"")+'</td><td>'+H(x.holder||"")+'</td><td class="c">'+ltr(dmy(x.due))+'</td><td class="n">'+M(CC.toMinor(x.amount,c.dec),c)+'</td><td class="c">'+H(CC.CHQ_ST[x.status]||"")+'</td></tr>'});
 if(!rows.length)rows.push('<tr><td colspan="7" class="c" style="color:#6b7a93">لا توجد شيكات</td></tr>');
 var tot=0;ch.forEach(function(x){tot+=CC.toMinor(x.amount,c.dec)});
 return {blocks:[{html:'<h2>جدول الشيكات</h2>',keepNext:true},{table:true,head:'<tr><th class="i">#</th><th>رقم الشيك</th><th>البنك</th><th>صاحب الشيك</th><th class="c">الاستحقاق</th><th class="n">القيمة</th><th class="c">الحالة</th></tr>',rows:rows,
  foot:['<tr class="tot"><td colspan="5">المجموع</td><td class="n">'+M(tot,c)+'</td><td></td></tr>']}]}}

/* ---------- الهيكل والتقسيم على الصفحات ---------- */
function pageShell(cl,o){var st=settings(),ct0=st.contacts||{},ct={phone:ct0.phone!=null&&ct0.phone!==""?ct0.phone:"0598781241",email:ct0.email!=null&&ct0.email!==""?ct0.email:"unipower.ps@gmail.com"},no=cl.number?"رقم "+cl.number:(cl.status==="draft"||!cl.number?"مسودة":"");
 return '<div class="cl-page"><div class="topbar"></div><div class="hd"><img src="'+H(o.logo||logo())+'" alt="UNIPOWER"><div class="ttl"><h1>'+H(o.title||"مطالبة مالية")+'</h1><div class="no'+(cl.number?'':' tmp')+'">'+H(no)+(cl.revision>1?' · مراجعة '+cl.revision:'')+'</div></div></div><div class="sep"></div><div class="flow"></div>'
  +'<div class="ft">'+(ct.phone?'<span><i>'+ICON.phone+'</i>'+H(ct.phone)+'</span>':'<span></span>')+'<span class="pg"></span>'+(ct.email?'<span>'+H(ct.email)+'<i>'+ICON.mail+'</i></span>':'<span></span>')+'</div>'
  +(o.watermark?'<div class="wm"><b>'+H(o.watermark)+'</b></div>':'')+'</div>'}
function fits(flow){return flow.scrollHeight<=flow.clientHeight+1}
function paginate(host,cl,parts,o){host.innerHTML="";var pages=[];
 function newPage(){var w=document.createElement("div");w.innerHTML=pageShell(cl,o);var p=w.firstChild;host.appendChild(p);pages.push(p);return p.querySelector(".flow")}
 parts.forEach(function(part){var flow=newPage();
  for(var i=0;i<part.blocks.length;i++){var bl=part.blocks[i];
   if(bl.table){
    var tbl=document.createElement("table");tbl.innerHTML='<thead>'+bl.head+'</thead><tbody></tbody>';flow.appendChild(tbl);var tb=tbl.tBodies[0],cont=false;
    if(!fits(flow)){flow.removeChild(tbl);flow=newPage();flow.appendChild(tbl)}
    var all=bl.rows.concat(bl.foot.map(function(f){return {foot:f}}));
    for(var r=0;r<all.length;r++){var x=all[r],tr=document.createElement("tbody");tr.innerHTML=x.foot||x;var rowEl=tr.firstChild;tb.appendChild(rowEl);
     if(!fits(flow)){tb.removeChild(rowEl);
      // صف واحد لا يُقطع بين صفحتين: صفحة جديدة + تكرار رأس الجدول
      if(!tb.children.length)flow.removeChild(tbl);
      flow=newPage();var cap=document.createElement("div");cap.className="cont";cap.textContent="تابع — "+(o.title||"مطالبة مالية");flow.appendChild(cap);
      tbl=document.createElement("table");tbl.innerHTML='<thead>'+bl.head+'</thead><tbody></tbody>';flow.appendChild(tbl);tb=tbl.tBodies[0];tb.appendChild(rowEl)}}
    continue}
   var d=document.createElement("div");d.innerHTML=bl.html;var el=d.firstChild?d:d;var nodes=[].slice.call(d.childNodes);nodes.forEach(function(n){flow.appendChild(n)});
   var ok=fits(flow);
   if(ok&&bl.keepNext&&part.blocks[i+1]){ // العنوان يبقى مع ما بعده
    var nx=part.blocks[i+1],probe=document.createElement("div");probe.style.height="22mm";flow.appendChild(probe);ok=fits(flow);flow.removeChild(probe)}
   if(!ok){nodes.forEach(function(n){if(n.parentNode===flow)flow.removeChild(n)});flow=newPage();nodes.forEach(function(n){flow.appendChild(n)})}}});
 pages.forEach(function(p,i){var pg=p.querySelector(".pg");if(pg)pg.textContent="صفحة "+(i+1)+" من "+pages.length});
 return pages}

/* o: {fin:bool, parts:{claim,annex,payments,cheques}, watermark, stamp, official, payments:[...] } */
function build(host,cl,calc,o){o=o||{};var parts=[],P=o.parts||{claim:true,annex:true};
 if(P.claim)parts.push(partClaim(cl,calc,o));
 if(P.annex)parts.push(partAnnex(cl,calc,o));
 if(P.payments&&o.fin)parts.push(partPayments(cl,calc,o));
 if(P.cheques&&o.fin)parts.push(partCheques(cl,calc,o));
 if(!parts.length)parts.push(partClaim(cl,calc,o));
 return paginate(host,cl,parts,o)}
function fontFaces(){var base=location.href.replace(/[#?].*$/,"").replace(/[^\/]*$/,"");
 return [["arabic","U+0600-06FF,U+0750-077F,U+0870-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FEFC"],["latin","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD,U+20AA"]].map(function(x){
  return [400,600,700].map(function(w){return '@font-face{font-family:Cairo;font-weight:'+w+';src:url('+base+'fonts/cairo-'+x[0]+'-'+w+'-normal.woff2) format("woff2");unicode-range:'+x[1]+'}'}).join("\n")}).join("\n")}
function fullHtml(pages,title){return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>'+H(title||"مطالبة مالية")+'</title><style>'+fontFaces()+'\n@page{size:A4;margin:0}html,body{margin:0;padding:0;background:#fff}.cl-page{page-break-after:always;break-after:page}.cl-page:last-child{page-break-after:auto;break-after:auto}\n'+CSS+'</style></head><body>'+pages.map(function(p){return p.outerHTML}).join("")+'</body></html>'}
function ensureCss(){if(document.getElementById("cl-doc-css"))return;var s=document.createElement("style");s.id="cl-doc-css";s.textContent=CSS.replace(/\.cl-page/g,".cl-page:not(#_cl)");/* أولوية أعلى من أنماط البرنامج (الوضع الداكن مثلاً) داخل المعاينة */document.head.appendChild(s)}
window.ClaimsDoc={build:build,fullHtml:fullHtml,ensureCss:ensureCss,CSS:CSS,dmy:dmy};
})();
