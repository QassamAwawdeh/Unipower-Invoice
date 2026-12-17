يوني بور 2.0.0 — رفع التحديث الرسمي على GitHub
================================================
المستودع: QassamAwawdeh/Unipower-Invoice
البنية (نفس 1.x):
  .github/workflows/build-windows.yml   ← نفس الملف السابق (ما تغيّر)
  desktop/                               ← كل ملفات التطبيق 2.0.0

⚠️ لحظة الضغط على Publish بآخر خطوة = التحديث بيوصل لكل الأجهزة تلقائياً،
   وكل جهاز بيطلب تسجيل دخول. ما في رجوع تلقائي لنسخة أقدم.

قبل الرفع (لازم كلها):
  [ ] جرّبت التجريبية 5 على Supabase الحقيقي: قسام ومقداد بيدخلوا ✓
  [ ] Gmail SMTP + قالبي Confirm signup و Reset password فيهم {{ .Token }}
  [ ] جرّبت تسجيل موظف تجريبي ووصله الرمز على الإيميل ✓
  [ ] Sign-ups مفعّل + Confirm email مفعّل
  [ ] بعثت للموظفين: رمز الشركة + «سجّل حساب جديد واستنى الموافقة»

الخطوات (من موقع GitHub بدون أي برامج):
1) افتح المستودع ← زر الفرع (main) ← اكتب v2-cloud ← Create branch: v2-cloud from main.
2) وانت على فرع v2-cloud: افتح مجلد desktop ← Add file ← Upload files
   ← اسحب كل محتويات مجلد desktop من هذا الأرشيف (المجلدات والملفات) ← Commit changes.
   (إذا ملف .github/workflows/build-windows.yml مش موجود بالمستودع، ارفعه كمان من الأرشيف.)
3) تجربة البناء بدون نشر: Actions ← Build Windows installer ← Run workflow
   ← اختار Branch: v2-cloud ← Run. استنى ~10 دقائق لحد ما يصير ✓ أخضر،
   ولازم يطلع UniPower-Windows تحت Artifacts. إذا فشل، ابعثلي صورة الخطأ ولا تكمّل.
4) النشر: Releases ← Draft a new release
   ← Choose a tag: اكتب v2.0.0 ← Create new tag
   ← Target: v2-cloud   (مهم! مش main)
   ← العنوان: يوني بور 2.0.0 — الحسابات والصلاحيات
   ← Publish release.
5) Actions بيبني ويرفع UniPower-Setup-2.0.0.exe و latest.yml على نفس الـ Release
   خلال ~10 دقائق. بعدها الأجهزة بتلقط التحديث عند فتح البرنامج.
6) تأكد إنه الـ Release فيه: UniPower-Setup-2.0.0.exe + .blockmap + latest.yml
