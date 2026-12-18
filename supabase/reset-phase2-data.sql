-- يوني بور 2.1 — حذف بيانات تجربة المرحلة 2 من السحابة (قبل اعتماد النسخة الرسمية)
-- يحذف: المستندات، الدفعات، المصاريف، دفعات الشركاء، التصاميم، إعدادات الشركة المرفوعة، الترقيم، والمشاريع المرفوعة من الأجهزة.
-- يبقي: الحسابات، الأعضاء، الصلاحيات، سجل النشاطات، والمشاريع التي أُنشئت من لوحة الإدارة.
-- ⚠️ لا رجعة فيه. شغّله فقط إذا كانت البيانات على السحابة بيانات تجربة.
begin;
delete from public.document_private;
delete from public.documents;
delete from public.payments;
delete from public.expenses;
delete from public.ledger;
delete from public.solar_designs;
delete from public.org_docs;
delete from public.number_seqs;
delete from public.sync_ops;
delete from public.projects where legacy_id not like 'c-%';
update public.project_finance set split = '[]', settled = '', settle_snap = null, excl = '{}', rev = rev + 1;
commit;
select 'تم حذف بيانات التجربة. احذف النسخة التجريبية 6 من الأجهزة التي جرّبتها (فيها نسخة محلية من بيانات التجربة).' as result;
