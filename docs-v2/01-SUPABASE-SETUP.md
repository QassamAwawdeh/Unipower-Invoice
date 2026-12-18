# يوني بور 2.0: تجهيز Supabase (المرحلة 1: الحسابات والصلاحيات)

التجهيز يتم مرة واحدة ويأخذ حوالي 20 دقيقة. **لا تضع أي مفتاح سري (secret / service_role) داخل البرنامج أو في أي رسالة.** البرنامج يحتاج فقط الرابط والمفتاح العام (publishable)، وهو آمن لأن كل الحماية في قاعدة البيانات (RLS + دوال تتحقق من الصلاحية).

> ⚠️ إذا لم تلغِ المفتاح السري الذي أُرسل في المحادثة سابقاً، ألغِه الآن من: Project Settings ← API Keys ← Secret keys ← Revoke، ثم أنشئ مفتاحاً جديداً إن احتجته لاحقاً للخادم فقط.

## 1) تشغيل قاعدة البيانات

1. افتح المشروع `rzqlggacbtpztwpuhvra` ← **SQL Editor** ← New query.
2. الصق محتوى `supabase/run-all.sql` كاملاً واضغط **Run**. الملف آمن لإعادة التشغيل، ويمكن بدلاً منه تشغيل ملفات `supabase/migrations` بالترتيب.
3. جداول نسخة 1.8 (`uni_*`) لا تتأثر، لكن نسخة 2.0 لا تستعملها. المزامنة البسيطة في 1.8 أُزيلت من 2.0 وستُستبدل بالمزامنة العلائقية في المرحلة 2.

## 2) إعدادات تسجيل الدخول (Authentication ← Sign In / Providers ← Email)

| الإعداد | القيمة |
|---|---|
| Allow new users to sign up | **مفعّل** (التسجيل من داخل البرنامج، والحساب الجديد لا يرى أي بيانات قبل موافقتكم) |
| Confirm email | **مفعّل** |
| Secure email change | مفعّل |
| Minimum password length | **10** |
| Password requirements | Letters and digits |
| Email OTP expiration | 3600 ثانية (ساعة) |

Authentication ← **Rate Limits**: ارفع «Rate limit for sending emails» إلى 30 بالساعة (هذا لا يعمل إلا بعد تفعيل SMTP الخاص).

## 3) إرسال البريد من Gmail الشركة (SMTP)

بريد Supabase الافتراضي يرسل لأعضاء فريق المشروع فقط، وبحد رسالتين بالساعة، لذلك لا يصلح للموظفين.

1. في حساب Gmail الشركة: myaccount.google.com ← Security ← فعّل **2-Step Verification**.
2. ثم **App passwords** ← أنشئ كلمة مرور تطبيق باسم «Supabase» وانسخ الـ16 حرفاً.
3. في Supabase: Project Settings ← Authentication ← **SMTP Settings** ← Enable custom SMTP:

| الحقل | القيمة |
|---|---|
| Sender email | بريد الشركة (نفس حساب Gmail) |
| Sender name | Unipower Renewable Energy |
| Host | `smtp.gmail.com` |
| Port | `465` |
| Username | بريد Gmail كاملاً |
| Password | كلمة مرور التطبيق (16 حرفاً) |

Gmail يسمح بحوالي 500 رسالة يومياً، وهذا أكثر من كافٍ للشركة.

## 4) قوالب الرسائل (Authentication ← Emails ← Templates)

البرنامج يطلب **رمزاً من 6 أرقام** بدل الرابط، لأن برنامج الكمبيوتر والهاتف لا يستقبل الروابط. عدّل قالبين:

**Confirm signup.** الموضوع: `رمز تأكيد حسابك في يوني بور`

```html
<div dir="rtl" style="font-family:Tahoma,Arial;font-size:15px">
<p>مرحباً،</p>
<p>رمز تأكيد بريدك في برنامج يوني بور:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
<p>اكتب الرمز في البرنامج. صالح لمدة ساعة. إذا لم تطلب ذلك تجاهل الرسالة.</p>
<p>Unipower Renewable Energy</p>
</div>
```

**Reset password.** الموضوع: `رمز استعادة كلمة المرور — يوني بور`. المحتوى نفسه مع تغيير الجملة إلى «رمز استعادة كلمة المرور».

(اختياري) **Magic link** و**Change email**: إن عدّلتهما ضع `{{ .Token }}` بنفس الطريقة.

## 5) إنشاء المالكَين (قسام ومقداد)

1. Authentication ← **Users** ← Add user ← Create new user: البريد وكلمة مرور قوية، مع تفعيل **Auto Confirm User**. كرّر للشخص الثاني.
2. افتح `supabase/owner-bootstrap.sql` وعدّل البريدين في آخر سطرين (`qassam@example.com` و`miqdad@example.com`) ثم شغّله في SQL Editor.
   - يُنشئ الشركة «Unipower Renewable Energy» إن لم تكن موجودة، مع رمز انضمام عشوائي.
   - يجعل الاثنين **مالكين نشطين**.
   - الدالة غير متاحة للبرنامج نهائياً، وتعمل فقط من SQL Editor.
3. سجّل الدخول من البرنامج بحساب المالك ← الإدارة ← إعدادات الشركة: انسخ **رمز الانضمام** وأعطه للموظفين، أو استعمل **الدعوات**.

## 5-ب) وضع المطوّر (لقسام فقط)

- **إذا كنت شغّلت قاعدة البيانات قبل نسخة alpha.2:** شغّل `supabase/update-alpha2-developer.sql` بعد ما تغيّر الإيميل في آخر سطر لإيميل قسام.
- **إعداد جديد من الصفر:** `run-all.sql` فيه كل شيء. بعده شغّل `supabase/developer-grant.sql` بعد تعديل الإيميل.
- لازم تطلع النتيجة «تم: … أصبح مطوّراً».
- لسحب الوضع لاحقاً: `select private.set_developer('الإيميل', false);`
- العلامة **ما بتنعطى ولا بتنشال من البرنامج نهائياً**، لا من مالك ولا من مسؤول، فقط من SQL Editor.

## 6) ربط البرنامج

الرابط والمفتاح العام مضمّنان في النسخة التجريبية 5 (انظر `env.example`). لا يلزم أي إعداد على أجهزة الموظفين.

## 7) قبل التشغيل الفعلي

- حوّل المشروع إلى **Pro** ($25/شهر). في الخطة المجانية يتوقف المشروع بعد أسبوع بدون نشاط ولا توجد نسخ احتياطية يومية.
- Authentication ← **Attack Protection**: فعّل CAPTCHA (اختياري) و«Leaked password protection» (متاحة في Pro).
- Database ← Backups: تأكد أن النسخ اليومية مفعّلة.
