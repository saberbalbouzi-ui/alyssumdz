# قائمة إجراءات المالك قبل اجتياز بوابة M4 (G3 وG5 وG4 وG2)

كلها من لوحات المشاريع بيدك؛ لا مفاتيح في المحادثة أو المستودع. المشروع الجديد: `qsbhblhzhjbyufnzqhqo` (اسمه sabyor). **لا تلمس ALYSSUMDZ.**

## G3 — Auth (Supabase الجديد → Authentication)
1. **URL Configuration:** Site URL = `https://sabyor.com`. Redirect URLs تضم: `https://sabyor.com/**` و`https://www.sabyor.com/**` و`https://*.sabyor.com/**`.
2. **Email Templates — إلزامي (وإلا يتعطل إدخال الرمز في صفحة التحقق):** القوالب المخصصة تعرض `{{ .Token }}` (رمز من 6 أرقام) وتُبقي `{{ .ConfirmationURL }}`، والافتراضي رابط فقط.
   - Confirm signup ← ألصق `platform/supabase/auth-templates/confirmation.html`، العنوان: `{{ .Token }} — Confirmation / تأكيد / Confirmation`.
   - Magic Link ← `magic-link.html`، العنوان: `{{ .Token }} — Sign-in code / رمز الدخول / Code de connexion`.
   - Reset Password ← `recovery.html` (أبقِ العنوان كما في القديم إن وُجد).
   - (بديل آلي: `SUPABASE_ACCESS_TOKEN=… SABYOR_PROJECT_REF=qsbhblhzhjbyufnzqhqo bash platform/supabase/auth-templates/apply-confirmation-template.sh --apply` برمز وصول شخصي يغطي المشروع الجديد؛ يحفظ نسخة احتياطية ويمكن `--restore`.)
3. **SMTP (Authentication → Emails → SMTP Settings):** انسخ إعداد SMTP المستعمل في القديم (المزوّد والمرسِل) لكن بمرسِل `no-reply@sabyor.com` (لا نطاق أليسوم). بدونه الإرسال الافتراضي محدود جداً.
4. **Providers:** Email مفعّل مع Confirm email ✔؛ Google ✔ (تم). Apple لاحقاً. تأكّد أن **Redirect URI** `https://qsbhblhzhjbyufnzqhqo.supabase.co/auth/v1/callback` مضاف في عميل Google ✔ (تم).
5. **اختبر:** أنشئ حساباً ببريد جديد من `/account/register/` لكن **على المشروع القديم لا يزال** الرابط؛ لذا الاختبار الحقيقي يتم بعد التحويل. قبله يكفي: فتح `https://qsbhblhzhjbyufnzqhqo.supabase.co/auth/v1/authorize?provider=google&redirect_to=https://sabyor.com/` والعودة إلى sabyor.com ✔ (تم سابقاً).

## G5 — الأسرار والنشر
1. **Edge Functions → Secrets (المشروع الجديد):** `PLATFORM_URL` = `https://api.alyssumhub.fyi`. أما `PLATFORM_ADMIN_TOKEN` فمؤجَّل لتدوير M4 (ثلاثة أماكن بقيمة واحدة: Worker `ADMIN_TOKEN` + ALYSSUMDZ + sabyor). `HUB_KEY`/`SCOUT_KEY_SECRET`/البريد/واتساب عند تفعيل ميزاتها.
2. **GitHub → مستودع `sabyor` → Settings → Secrets → Actions:** `SUPABASE_SERVICE_KEY` = مفتاح **service_role** للمشروع الجديد (Project Settings → API Keys)، لا القديم. *يُفعَّل مع الخطوة 4 من الدليل لا قبلها.*
3. **Cloudflare:** لا شيء الآن. (Worker `sabyor-router` يُنشر بعد التبديل بالإذن؛ Worker `alyssum-tenant-router` وملف `platform/worker/wrangler.toml` يقرآن ALYSSUMDZ ولا يُمسّان.)
4. **لا تحذف** من ALYSSUMDZ أي مخطط `sabyor` أو views `saas_*` قبل أن نثبت أن `alyssum-tenant-router` لا يحتاجها.

## G4 — قرار واحد
- bucket **`tenants`** (عام) في ALYSSUMDZ: لا مرجع له في كود المنصة. هل تعرف من يستعمله (ملفات مواقع التجار/صور)؟ إن لم يكن للمنصة يبقى هناك بلا نقل. اكتب لي «يبقى» أو «ينتقل».

## G2 — قرار واحد
- `agent_questions`: أقترح سياستين `admin read/update` تعتمدان `is_saas_admin()` بدل `is_admin()`. وافق أو ارفض.

## بعدها (يقوم به Claude)
اختبار anon فعلياً عبر REST على المشروع الجديد، وإقرار G2–G5 في `M4-GATE.md`، ثم ننتظر إذنك الصريح لتنفيذ الخطوات السبع.
