# M4 — تحويل المنصة إلى مشروع Supabase المستقل (دليل التنفيذ، لم يُنفَّذ)

**الحالة (2026-12-26):** أداة مرشحة على فرع TASK01 فقط؛ **M4 غير مغلقة ولا يُبدَّل أي اتصال حي قبل اجتياز `M4-GATE.md`** (السكربت يرفض `--apply` على الشجرة الحالية بلا `--gate-passed`). لا نشر ولا تغيير حي. التنفيذ بإذن صريح منك.
**الأداة:** `scripts/sabyor/m4/switch-supabase.py` (+ `test-switch.py` 7/7). تُبدّل المرجع والمفتاح العلني في **32 ملف منصة** فقط (صفحات `lp/saber-digital-pro/**` بالثلاث لغات، `saas/config.js`، `platform/sabyor-router/wrangler.toml`، `platform/tools/{publish-site,resolve-site-kind}.py`، `portal-core-postcheck.sh`، `scripts/sabyor/core/config.py`؛ و**عرض المتجر التجريبي `demo/` مُستثنى** لأنه يستدعي دوال المتجر). جُرّبت على نسخة: apply ثم idempotent ثم rollback = **بايتات مطابقة**.
**لا تُبدَّل آلياً (73 ملفاً تُسرد في التقرير):** المتجر (`assets/js/*`, `rdv`, `ruqya-*`), `platform/worker/wrangler.toml`, سجلّ البيئات (`platform/env/environments.json` ومولّداته `env-registry.js`)، اختبارات العزل، `backup.yml` (نسخ ALYSSUMDZ)، `switch.mjs` (تعبير هوية المالك). قرار البيئات معماري ويُحسم بعد التحويل.

## قبل البدء (بوابة الصحة)
1. المستودع `sabyor`: CI أخضر على main؛ `alyssumdz.com` و`sabyor.com` و`/dashboard/` يردّون 200.
2. مشروع sabyor الجديد: Auth (Google) ✔، Site URL وRedirect URLs ✔ (بيدك)، الدوال الخمس ACTIVE ✔.
3. أسرار الدوال: `PLATFORM_URL` + (بعد التدوير) `PLATFORM_ADMIN_TOKEN` كما في وثيقة النقل.

## التسلسل (نافذة واحدة قصيرة؛ ALYSSUM لا تتأثر)
| # | الخطوة | تراجع |
|---|---|---|
| 1 | **مزامنة البيانات (M2):** نسخ صفوف الجداول الـ23 الحالية (≈47) إلى sabyor بتوليد INSERT من القديم (بلا `hub_secrets`)؛ ثم مطابقة العدّ والبصمات. لا قراءة للأسرار | `truncate` على الجديد (لم يُوجَّه إليه شيء بعد) |
| 2 | تدوير `PLATFORM_ADMIN_TOKEN` (ثلاثة أماكن بقيمة واحدة) إن رغبتَ باستعمال صفحات المحفظة/الوكالة فور التحويل | إعادة القيمة القديمة إن حُفظت، وإلا تُدوَّر ثانية |
| 3 | في مستودع `sabyor`: `python3 scripts/sabyor/m4/switch-supabase.py --apply` ثم CI | `git revert` أو `--rollback --old-key` |
| 4 | تحديث `SUPABASE_SERVICE_KEY` (سرّ GitHub في `sabyor`) إلى مفتاح المشروع **الجديد**، و`SUPABASE_URL` إن استُعمل في `publish-site.yml` | إعادة المفتاح القديم |
| 5 | نشر Pages (`sabyor-web`) + Worker `sabyor-router` (`wrangler.toml` الجديد) | إعادة نشر الإصدار السابق (Pages: rollback للنشر السابق) |
| 6 | **فحص بعد التحويل:** دخول المالك عبر `/dashboard/` (Google)، فتح `#/team`، قائمة التجار، `tenancy_route` لموقع حيّ عبر `sabyor-router`، `/account/login/` يحوّل Google بعنوان الرجوع الصحيح | إن فشل شيء: التراجع **الكامل** (انظر «التراجع ليس استعادة ملفات فقط» في `M4-GATE.md`: تجميد ← مزامنة عكسية ← ملفات/نشر/أسرار) |
| 7 | إبقاء ALYSSUMDZ (مخطط `sabyor` وviews) أسبوعاً احتياطاً ثم M5 بإذنك | — |

## مخاطر معروفة
- **جلسة الدخول:** المستخدمون والجلسات لا تُنقل؛ المالك يعيد الدخول (حساب واحد).
- **حساب المالك في الجديد** موجود ومرتبط في `saas_admins` ✔.
- **مواقع التجار القائمة** (`saas_sites`: 2 صفاً) يحلّها `sabyor-router` عبر `tenancy_route`؛ تُنسخ في الخطوة 1 قبل تبديل Worker.
- **Realtime:** `saas/app.js` يقرأ `schema: "sabyor"` من القديم؛ في الجديد الجداول في `public` ← السكربت يعدّل الاشتراكات الثلاثة ضمن الخطوة 3 (مُجهَّز الآن في السكربت: `saas/app.js` يُبدَّل `schema: "sabyor"` إلى `"public"` ويُعكس في التراجع؛ يُختبر Realtime فعلياً في الخطوة 6).
