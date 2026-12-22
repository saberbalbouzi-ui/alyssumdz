# خطة نشر SABYOR Verify داخل SABYOR Apps (مكتوبة، لم تُنفَّذ)

> لا شيء هنا نُفِّذ. كل خطوة تغيّر الإنتاج (D1، Workers، Pages، DNS، Email Routing، Supabase) تحتاج **موافقة مستقلة** وحساب Cloudflare الخاص بـSABYOR. المفتاح المحقون حالياً في جلسات التطوير يخص حساباً آخر فارغاً ولا يُستعمل لهذا.
> لا أسرار في المستودع ولا في المحادثات: القيم تُولَّد وتُضبط مباشرة في Cloudflare/Supabase.

## 0) ما يُنشر ومن أين

| المكوّن | الوجهة | المصدر |
|---|---|---|
| صفحات sabyor.com (مركز Apps + `/apps/sabyor-verify/`) | Cloudflare Pages، مشروع `sabyor` | `scripts/sabyor/deploy/make-package.py` ← `dist/sabyor-pages/site` |
| محرك Verify | Worker `sabyor-verify` + D1 `sabyor-verify` + R2 `sabyor-verify-proofs` + نطاق `verify.sabyor.com` + Email Worker `*@mail.sabyor.com` | `platform/verify` |
| وحدة `/v1/verify/*` في المنصة | Worker المنصة الحالي + D1 المنصة | `platform/api` + ترحيل `0007_verify.sql` |
| وسيط تجار SABYOR | Supabase Edge `sabyor-apps-proxy` + جداول `sabyor_app_keys` و`sabyor_app_audit` | `platform/supabase/functions/sabyor-apps-proxy` + `platform/supabase/sabyor-apps.sql` |
| وسيط Gemini المركزي | Supabase Edge `verify-vision` (نفس مفتاح Gemini المركزي، لا مفتاح جديد) | `platform/supabase/functions/verify-vision` |

لا تُفتح الدالة القديمة `platform-proxy` للتجار ولا تُعدَّل (وسيط أليسوم الإداري).

## 1) الصلاحيات المطلوبة (الحد الأدنى)

**رمز Cloudflare API على حساب SABYOR** (Account: `1dffae72b40ca6558da19b84eff8c864` كما في وثائق النشر الحالية؛ تأكد منه):
- Account → Workers Scripts: Edit (رفع `sabyor-verify` وتحديث Worker المنصة وأسراره)
- Account → D1: Edit (إنشاء `sabyor-verify` وتطبيق المخطط، وترحيل D1 المنصة)
- Account → Workers R2 Storage: Edit (الحاوية `sabyor-verify-proofs`)
- Account → Cloudflare Pages: Edit (مشروع `sabyor`)
- Zone `sabyor.com` → Workers Routes: Edit (نطاق مخصّص `verify.sabyor.com`)، DNS: Edit (سجلات MX/TXT التي يضيفها Email Routing)، Email Routing Rules: Edit، Zone: Read
- لا حاجة لـAccount Settings ولا Billing ولا أي نطاق آخر.

**Supabase** (مشروع `qvdaiundlkfbmjlummni`): نشر دالتين وتطبيق ملف SQL واحد وضبط أسرار الدوال — من لوحة Supabase أو `supabase` CLI بإذن صريح.

## 2) الأسرار والمتغيرات (الأسماء فقط)

**Worker `sabyor-verify` (wrangler secret put):** `HASH_KEY` `SEAL_KEY` `SSO_SECRET` `BOOTSTRAP_TOKEN` `TURNSTILE_SECRET` `OTP_TOKEN` `OCR_TOKEN` `VISION_SECRET` (يطابق `VERIFY_VISION_SECRET` في الدالة). المتغيرات العامة (vars): `TURNSTILE_SITE_KEY` `GOOGLE_CLIENT_ID` `PLATFORM_API_URL` `VISION_PROVIDER=central` `VISION_API_URL` (رابط دالة `verify-vision`) `APPS_URL` (يجب أن يكون صفحة Apps الرسمية `https://sabyor.com/apps/` لا نطاقاً فرعياً).
- `HASH_KEY` `SEAL_KEY` `SSO_SECRET` `BOOTSTRAP_TOKEN` تُولَّد عشوائياً (≥ 32 بايت) عند النشر.
- `SSO_SECRET` نفس قيمة `VERIFY_SSO_SECRET` في المنصة.

**Worker المنصة:** `VERIFY_API_URL` (= `https://verify.sabyor.com`) `VERIFY_API_KEY` (مفتاح خدمة من Verify) `VERIFY_WEBHOOK_SECRET` `VERIFY_SSO_SECRET` `VERIFY_PUBLIC_URL` `VERIFY_ACCEPT_LEVELS` `VERIFY_METHODS`، واختيارياً `SCOUT_ENFORCE` و`SCOUT_COST_*` لربط استهلاك Scout. تركها فارغة يعطّل التكامل فوراً (الرجوع).

**دالة `sabyor-apps-proxy`:** `PLATFORM_URL` `PLATFORM_ADMIN_KEY` (أو `PLATFORM_ADMIN_TOKEN`) `SABYOR_APPS_KEY_SECRET` (جديد، مستقل عن `SCOUT_KEY_SECRET`).

**دالة `verify-vision`:** `GEMINI_API_KEY` (**المفتاح المركزي نفسه** الموجود أصلاً لدالتي `ai` و`ai-video`) `VERIFY_VISION_SECRET` `VERIFY_VISION_MODELS` (اختياري).

## 3) ترتيب التنفيذ (بعد الموافقة)

1. **حساب SABYOR:** ثبّت أن الرمز يصل إلى الحساب الصحيح (`GET /accounts` يعرض `1dffae72…`، و`GET /zones?name=sabyor.com` يعيد النطاق). إن لم يظهر فلا تتابع.
2. **قراءة فقط أولاً:** `node platform/api/tools/deploy.mjs --env production diff` (يقارن المنشور بالمحلي) ثم `--dry-run` لكل خطوة لطباعة الطلبات المخطَّطة دون إرسال.
3. **D1 لمحرك Verify:** `wrangler d1 create sabyor-verify` ← ضع `database_id` في `wrangler.toml` ← `wrangler d1 execute sabyor-verify --remote --file=schema.sql` (المخطط الكامل لقاعدة جديدة يشمل `0002` و`0003` و`0004`؛ ملفات `migrations/` تُستعمل فقط لقاعدة قديمة).
4. **R2:** `wrangler r2 bucket create sabyor-verify-proofs`.
5. **الأسرار** (القسم 2) ثم `wrangler deploy` لـ`sabyor-verify`؛ أنشئ المدير الأول بـ`X-Bootstrap-Token` ثم احذف السرّ `BOOTSTRAP_TOKEN`.
6. **Email Routing لـ`mail.sabyor.com`:** فعّل Email Routing على النطاق/النطاق الفرعي (يضيف MX وSPF)، قاعدة catch-all → Email Worker `sabyor-verify`. لا تُرسَل رسائل حقيقية قبل الموافقة.
7. **ترحيل المنصة (D1 المنصة، إضافي فقط):** `node platform/api/tools/deploy.mjs --env production migrate --migration 0007_verify --expect-d1 <uuid>` — الأداة ترفض أي ترحيل غير إضافي وتتحقق من هوية القاعدة، وتسمح الآن بمُشغِّلَي «سجلّ لا يُعدَّل» فقط. وحدة `verify` مرحلية: لا تُسجَّل في Worker إلا بعد وجود جداولها، فنشر الكود قبل الترحيل آمن.
8. **Supabase:** طبّق `platform/supabase/sabyor-apps.sql` (جدولان مغلقان بـRLS بلا سياسات)، انشر **أولاً** `scout-proxy` المحدَّث (يعالج صفّ `scout_tenants` ذا `key_enc` الفارغ الذي يسجّله وسيط Apps لمستخدم استعمل Verify قبل Scout؛ بدونه يعيد 500 `key_unreadable`)، ثم `verify-vision` ثم `sabyor-apps-proxy`، مع إطفاء Verify JWT (الدوال تتحقق بنفسها).
9. **المنصة:** اضبط متغيرات `VERIFY_*` ثم أنشئ كتالوج الباقات من الإدارة.
10. **صفحات sabyor.com:** `python3 scripts/sabyor/deploy/make-package.py` ثم `python3 scripts/sabyor/deploy/verify-package.py dist/sabyor-pages/site` ثم `npx wrangler pages deploy dist/sabyor-pages/site --project-name sabyor --branch main` (أو `scripts/sabyor/deploy/deploy.sh`). وبعد النشر: `/` 200، و`www` 301، و`/apps/` و`/apps/sabyor-verify/` 200، و`/apps/sabyour-verify` 301.
11. **أفرغ كاش Cloudflare** مرة واحدة بعد آخر خطوة.

## 4) التحقق بعد النشر (قراءة/حسابات اختبار فقط)

- `GET https://verify.sabyor.com/health` ← 200.
- من حساب SABYOR اختباري: `/apps/` ← بطاقة Verify ← «افتح» ← يصل إلى Verify بـSSO، `GET /v1/verify/app` يرجع الحالة.
- إنشاء طلب BaridiMob اختباري ومتابعته؛ رسالة اختبار إلى العنوان المؤقت فقط بعد موافقتك.
- مستأجران مختلفان: لا يرى أحدهما طلبات الآخر عبر الوسيط (اختبار العزل المحلي موجود؛ كرّره على الحي بحسابين اختباريين).
- كاميرا CCP على هاتف حقيقي (لا يُختبر هنا).

## 5) الرجوع

- المنصة: أفرغ `VERIFY_API_URL` ← يتوقف التكامل فوراً دون مسّ بقية المنصة. حذف جداول `pv_*` ممكن لأن الوحدة مرحلية.
- Pages: النشر السابق من لوحة Pages (Rollback).
- Worker `sabyor-verify`: `wrangler rollback` أو إزالة المسار `verify.sabyor.com`.
- Supabase: احذف الدالتين؛ الجدولان `sabyor_app_*` لا يؤثران على غيرهما.

## 6) ما لا يعمل قبل توفر الخارج

| يحتاج | يعطّل |
|---|---|
| وصول Cloudflare لحساب SABYOR | كل ما في القسم 3 عدا 8 |
| `GEMINI_API_KEY` المركزي في Supabase (موجود لـ`ai`) + `VERIFY_VISION_SECRET` | قراءة إيصال CCP الآلية (بدونها تبقى مراجعة يدوية) |
| Turnstile (موقع/سرّ)، Google OAuth، خدمة OTP | تسجيل دخول Verify المستقل (غير لازم في دخول SSO من Apps) |
| رسائل BaridiMob حقيقية | ضبط `trusted_sender_domains` بصيغ التوقيع الفعلية |
| هاتف حقيقي | كاميرا CCP بثلاثة إطارات |
