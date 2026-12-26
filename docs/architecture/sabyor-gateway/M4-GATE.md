# بوابة M4 — شروط ما قبل تحويل الاتصال الحي (قرار المالك 2026-12-26)

**القرار:** `switch-supabase.py` أداة **مرشحة**؛ M4 غير مغلقة، ولا يُبدَّل أي اتصال حيّ قبل اجتياز هذه البوابة. السكربت نفسه يرفض `--apply` على الشجرة الحالية دون `--gate-passed` (مُختبَر).
الرموز: ✔ مُتحقَّق (بأدلة) · ◐ جزئي · ✖ غير منجز · ؟ لم يُفحَص ولا أستطيع فحصه.

| # | الشرط | الحالة | الدليل / الفجوة |
|---|---|---|---|
| G1 | الجداول والدوال المطلوبة في المشروع الجديد | ✔ | 23 جدولاً و97 دالة مطابقة ببصمات md5 للنصوص؛ **وكل RPC تستدعيها صفحات المنصة (29) موجودة**. دوال غير موجودة (`submit_order`, `track_order`, `track_ping`, `validate_promo`, `form_token`, `admin_analytics`, `admin_presence`, `public_viewers`, `is_admin`) تستدعيها **عرض المتجر التجريبي `demo/`** فقط ← **أُخرج من السكربت** ويبقى على ALYSSUMDZ. `staff_me` كُتب خصيصاً للمنصة (migration 12). |
| G2 | RLS وصلاحيات anon/authenticated | ✔ | RLS مفعّل على 23 جدولاً؛ صلاحيات الجداول (196) والدوال (217) مطابقة للمصدر؛ `get_advisors`: لا ERROR. **قرار المالك (2026-12-26):** سياستا `agent_questions` تعتمدان `is_saas_admin()` بعد مراجعة: الدالة تقرأ `saas_admins` في مشروع المنصة نفسه (لا مديري ALYSSUM) بلا EXECUTE لـanon؛ الجدول: authenticated SELECT/UPDATE فقط. طُبّقتا (migration 13، `platform/supabase/agent-questions-policies-platform.sql`): SELECT للمدير فقط، UPDATE بـUSING وWITH CHECK. **اختُبرتا** بصف مؤقت داخل معاملة تتراجع: مستخدم عادي قراءة 0 وتعديل 0، مدير SABYOR قراءة 1 وتعديل 1، anon مرفوض (قراءة وتعديل)؛ وعبر REST الحقيقي بمفتاح anon: 42501 للقراءة والتعديل. **لم يُجرَّب** مستخدم مصادَق عبر REST بجلسة حقيقية (يلزم دخول فعلي)، وملاحظة: `is_saas_admin()` تعتمد بريد الـJWT، فسلامتها مشروطة ببقاء «Confirm email» مفعّلاً. |
| G3 | إعداد Auth وإعادة التوجيه | ✔ | Google ✔ (فُحص التحويل إلى Google بعنوان الرجوع الصحيح؛ ودخل المالك فعلاً)، البريد ✔ مع تأكيد البريد. Site URL وRedirect URLs: **مُتحقَّق منها عبر Management API** (`site_url=https://sabyor.com`، القائمة: `sabyor.com/**` و`*.sabyor.com/**` و`www.sabyor.com/**`). **أُكمل بنفسي (رمز claude-sabyor-2):** SMTP (Resend، `Sabyor <noreply@sabyor.com>`) والقوالب الثلاثة وعناوينها وحدّ الإرسال 30/ساعة نُسخت من القديم بلا طباعة أي سرّ؛ ومقارنة الإعدادات غير السرية بين المشروعين: كل الفروق المتبقية هي قائمة Redirect (الجديد أوسع بالنجمات) فقط. SMTP في القديم: Resend (`smtp.resend.com:465`، المرسِل `Sabyor <noreply@sabyor.com>`) ← يُنسخ للجديد بمفتاح Resend الذي تدخله أنت. قوالب البريد وSMTP ✔ (انظر أعلاه). **لم يُجرَّب** إرسال بريد فعلي (يحتاج حساباً/تسجيلاً فعلياً). |
| G4 | Realtime وStorage وEdge Functions | ◐ | Realtime ✔ (النشر على `saas_sites/tickets/messages/outbox`) لكن لم يُختبر حياً بعد تبديل `schema`. Storage: في القديم bucket واحد `tenants` (عام)؛ **قرار المالك: يبقى في ALYSSUMDZ بلا نقل ولا حذف** (قد يُستعمل خارج كود المنصة). Edge Functions: 5 مُنشرة ACTIVE وردّت متوقعاً بلا أسرار (200/503/401)؛ `platform-proxy` متجر ويبقى هناك. |
| G5 | الأسرار وWorkers وأدوات النشر | ◐ | أسرار الدوال: **ضُبط** `PLATFORM_URL` و`HUB_KEY` و`SCOUT_KEY_SECRET` (الأخيران عشوائيان جديدان لم يُعرضا) عبر Management API وتحقّقتُ من الأسماء؛ `hub`/`saas-notify` تردّ 401 كما يُنتظر؛ **باقٍ** `PLATFORM_ADMIN_TOKEN` (تدوير M4) ولذا `platform-admin` و`scout-proxy` ما زالتا 503 `not_configured`، وأسرار البريد/واتساب عند تفعيلها؛ `SUPABASE_SERVICE_KEY` في GitHub (sabyor) لم يُحدَّث؛ Worker `sabyor-router` يُنشر بـ`wrangler.toml` الجديد بعد التبديل؛ **تبعية خفية:** Worker `alyssum-tenant-router` يقرأ `saas_sites` من القديم ← **لا يُحذف شيء من مخطط/views ALYSSUMDZ (M5) قبل تحويل ذلك الـWorker أو إثبات أنه لا يحتاجها**. `backup.yml` يبقى على ALYSSUMDZ. |
| G6 | خطة البيانات والمستخدمين | ✔ | **تجربة جافة نجحت 2026-12-26** (10 جداول مطابقة بالأعداد والبصمات، تراجع كامل؛ التفاصيل في ملف الترحيل، قسم M2). البيانات: 47 صفاً (`saas_*` 8 جداول + `expert_categories` 5 + `hub_*` 3 صفوف)، تُنسخ لحظة التحويل (توليد INSERT)، `hub_secrets` يُعاد إنشاؤه لا يُنسخ. المستخدمون: 1 (المالك) أُعيد تسجيله في الجديد ومُرتبط بـ`saas_admins`؛ **لا مستخدمو عملاء** في الجديد، فصفحات `/account/` لعملاء حاليين (إن وُجدوا) تحتاج إعادة تسجيل: **تأكيد المالك (2026-12-26): لا حسابات عملاء فعلية** ← لا مستخدمين يُنقلون ولا إعادة تسجيل مطلوبة سوى المالك (`saas_customers`: 1 صف بيانات). |

## التراجع ليس استعادة ملفات فقط
بعد التبديل تُكتب بيانات جديدة في المشروع الجديد (تذاكر، مواقع، رسائل، دخول). لذا للتراجع:
1. **تجميد** الكتابة (إيقاف التسجيل وفتح التذاكر) قبل أي تراجع، وعدّ صفوف الجداول في الجديد.
2. إن وُجدت صفوف جديدة بعد وقت التحويل: **مزامنة عكسية** (توليد INSERT من الجديد إلى القديم) قبل تبديل الروابط، وإلا تضيع.
3. **ثم** `--rollback --old-key` للملفات (أو git revert)، وإعادة نشر Pages وWorker السابقين، وإعادة `SUPABASE_SERVICE_KEY` القديم.
4. **الأسرار:** تدوير `PLATFORM_ADMIN_TOKEN` يُعاد بالقيمة القديمة إن حُفظت (وإلا تُدوَّر ثانية في الأماكن الثلاثة).
5. **الجلسات:** دخول المالك يُعاد في القديم (جلسات Auth لا تنتقل في الاتجاهين).
6. يبقى القديم **أسبوعاً سليماً** (لا حذف) ليكون نقطة العودة.

## قبل أن تُدرَّج M4 «مغلقة»
G3 (Site URL وRedirect + قالب البريد) وG5 (أسرار وسرّ النشر) وG4 (اختبار Realtime الحي) تُغلَق، وG2 (سياسة `agent_questions` + اختبار anon) وG6 ✔ (حُسم: لا حسابات عملاء)، ثم تُنفَّذ الخطوات السبع بإذن صريح.

## مراجعة البوابة (2026-12-26) — الحكم: **لم تُجتَز بعد؛ التحويل غير مأذون**
**فُحص حياً في هذه المراجعة:** اختبارات السكربت (10/10) ✔؛ `--apply` بلا `--gate-passed` يخرج 3 ✔؛ `get_advisors` على الجديد: لا ERROR (INFO: 5 جداول RLS بلا سياسات = مغلقة على anon/authenticated عمداً؛ WARN: دوال SECURITY DEFINER قابلة للتنفيذ من anon/authenticated = مطابقة للمصدر ومحمية داخلياً)؛ **حراسة دوال الإدارة المنفَّذة من authenticated:** 21 دالة تستدعي `is_saas_admin()` وداخلياً دالتا `saas_admin_set/remove` تستدعيان `_saas_is_owner()` ودالة `saas_touch_activity` تستعمل هوية الجلسة ✔؛ طول رمز التحقق 8 خانات في المشروعين وصفحة التحقق تقبل 8 ✔؛ الـWorker `alyssum-platform-api` يستعمل `SUPABASE_URL` للتحقق من النمط فقط (`envguard.js`) فلا يقرأ جداول المنصة ✔.
**بلا أثر على ALYSSUM:** كل ما نُفِّذ حتى الآن قراءة من القديم أو كتابة في الجديد؛ لم يُغيَّر أي اتصال حي.

**المانعات المتبقية قبل `--apply --gate-passed`:**
1. G5: تدوير `PLATFORM_ADMIN_TOKEN` في **4** أماكن معاً (Worker `alyssum-platform-api` `ADMIN_TOKEN` + Worker `alyssum-shipping-gateway` `PLATFORM_ADMIN_TOKEN` + ALYSSUMDZ + sabyor) — تصحيح لقولنا «3»؛ الخطة في `M4-TOKEN-ROTATION-PLAN.md` (لم تُنفَّذ)؛ وسرّ GitHub `SUPABASE_SERVICE_KEY` في مستودع sabyor يتبدّل مع الخطوة 4 من الدليل.
2. G4: اختبار Realtime الحي بعد التبديل (لا يمكن قبله).
3. قرار: `platform/worker/wrangler.toml` و`env-registry` و`backup.yml` تبقى على ALYSSUMDZ (متجر) ← لا تُمسّ.
4. M5 (أي حذف من القديم) ممنوع قبل تحويل `alyssum-tenant-router`.
**ملاحظات بلا مانع:** Leaked Password Protection معطّل (ميزة مدفوعة؛ لا يوجد دخول بكلمة مرور حالياً: Google وبريد برمز)؛ 14 دالة مساعدة `_ex_*/_saas_*` بلا `search_path` ثابت (مطابقة للمصدر، تُثبَّت لاحقاً كتحسين).

## تنفيذ تدوير PLATFORM_ADMIN_TOKEN (2026-12-26، بإذن المالك الصريح)
- **نُفِّذ** في الأماكن الأربعة بقيمة عشوائية جديدة (64 خانة) لم تُعرض ولم تُحفظ (الملفات المؤقتة أُتلفت): Worker `alyssum-platform-api` (`ADMIN_TOKEN`) 200، Worker `alyssum-shipping-gateway` (`PLATFORM_ADMIN_TOKEN`) 200، ALYSSUMDZ 201، sabyor 201.
- **بوابة الصحة قبل وبعد:** `alyssumdz.com` و`/admin.html` و`sabyor.com` و`sabyor.com/dashboard/` و`api.alyssumhub.fyi/health` كلها 200؛ `/admin/appstore/settings` بلا رمز 401 (حارس سليم).
- **أثر ظاهر:** `platform-admin` و`scout-proxy` في sabyor كانتا 503 `not_configured` وصارتا 401 `unauthorized` (أي مضبوطتان وتطلبان جلسة مدير) ✔.
- **لم يُجرَّب:** قبول الـWorker للرمز الجديد (لا أحتفظ بالقيمة) ← يتأكد المالك بفتح `/dashboard` (المحفظة/الوكالة)؛ وتشغيل مهمة الشحن المجدولة التالية. لا تراجع ممكن إلا بتدوير ثانٍ في الأماكن الأربعة (الأسرار للكتابة فقط).
- بذلك G5 باقٍ منها: `SUPABASE_SERVICE_KEY` (مع الخطوة 4 من الدليل) و`alyssum-tenant-router`.
