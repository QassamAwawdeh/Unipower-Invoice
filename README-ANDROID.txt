Unipower Invoice - Android
==========================

الطريقة 1 (الأسهل، بدون ما تثبّت شي على الكمبيوتر): GitHub Actions
1. اعمل حساب مجاني على github.com وأنشئ Repository جديد (Private).
2. ارفع كل محتويات هذا المجلد للـ Repository (فك الضغط أول، ثم Upload files). لازم يرفع معه مجلد .github.
3. افتح تبويب Actions ← Build Android APK ← Run workflow.
4. بعد حوالي 5 دقائق افتح التشغيل الناجح ونزّل الملف Unipower-Invoice-APK. جواته app-debug.apk.
5. انقل الملف للتلفون وافتحه وثبّته (فعّل "التثبيت من مصادر غير معروفة" إذا طلب).

الطريقة 2: Android Studio
1. ثبّت Node.js و Android Studio.
2. بهذا المجلد:  npm install  ثم  npx cap add android  ثم  npx cap sync android
3. npx cap open android  ← من Android Studio: Build > Build APK(s).

ملاحظات
- الفواتير والأصناف والمشاريع بتنحفظ داخل التطبيق على التلفون.
- هذا الإصدار 1.5.0: المشاريع والحسابات والسجل المالي ومصمم المنصات والأيقونة الجديدة.
- للتحديث فوق نسخة قديمة: ارفع الملفات فوق القديمة بنفس الـ Repository وشغّل Build، وثبّت الـ APK الجديد فوق القديم (بتنحفظ بياناتك).
- زر "تحميل PDF" بيفتح نافذة المشاركة (حفظ بالملفات، واتساب، إلخ).
