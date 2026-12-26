# نقل قاعدة منصة SABYOR إلى مشروع Supabase مستقل (قرار المالك 2026-12-26)

**القرار:** أنشأ المالك مشروعاً جديداً (`qsbhblhzhjbyufnzqhqo`) وأكّد أنه **قاعدة منصة SABYOR المستقلة** (يلغي قرار «لا مشروع جديد»؛ المالك هو صاحب القرار). ALYSSUMDZ (`qvdaiundlkfbmjlummni`) يبقى لمتجر أليسوم وحده.
**الحالة:** مخطَّط فقط. **لا أصل إلى المشروع الجديد**: غير ظاهر في اتصال Supabase الذي أملكه (مشروعان فقط) ولا في رمز الـManagement API (مشروع واحد)؛ يردّ 401 بلا مفتاح فهو يعمل.

## ما ينتقل (من الجرد الحي للقراءة فقط)
- **23 جدولاً:** `saas_*` (13: admins, ai_usage, carrier_fixes, customers, messages, outbox, plans, service_orders, settings, site_events, site_labels, sites, tickets) + `expert_*` (categories, contacts, reports, reviews) + `experts_profiles` + `hub_{members,secrets,sites}` + `scout_tenants` + `agent_questions`.
- **~83 دالة** (`portal_*`, `tenancy_*`, `saas_*`, `_saas_*`, `is_saas_admin`, `expert*`, `hub_*`, `scout*`, `agent_*`): **لا تمسّ أي جدول خارج المنصة** (الفحص أظهر فقط 4 دوال `owner_inbox_*` وهي من ALYSSUM ولا تنتقل). 25 دالة منها تعتمد على `auth.*`.
- **Edge Functions المنصّة:** `platform-proxy`, `platform-admin`, `scout-proxy`, `hub`, `saas-notify` (+ يُراجع `ai`/`ai-video`/`bg-remove`/`page-fetch`: مشتركة مع المتجر؟).
- **Realtime:** نشر `saas_sites/tickets/messages/outbox`. **Extensions:** pgcrypto، uuid-ossp، supabase_vault.
- **Auth:** مستخدم واحد (المالك) → يُعاد تسجيل الدخول بنفس البريد؛ `saas_admins` تُنقل بالبريد (لا ربط بـuid).

## ما يتغيّر في الخارج (يُحدَّث بعد النقل)
Worker `sabyor-router` (`tenancy_route` عبر REST) · `platform-api` · `/dashboard` و`/saas` و`/account` (رابط ومفتاح anon) · `publish-site.yml` (سرّ `SUPABASE_SERVICE_KEY` يصير مفتاح المشروع **الجديد**) · `saas-notify` وإيميلاته · بوابة التاجر `portal_*` · مفاتيح JWT.
**نقطة اعتماد:** الدالة `staff_me` التي تستدعيها لوحة المدير هي دالة المتجر (جدول staff) ← تُستبدل في المنصة بدالة تقرأ `saas_admins`.

## مراحل مقترحة (توسيع ← ترحيل ← تقليص، كل مرحلة بفحص صحة وتراجع)
| # | الخطوة | الأثر الحي |
|---|---|---|
| M0 | **ربط المشروع بأدواتي** (انظر المتطلب) + فحص إصدار Postgres والـextensions | لا شيء |
| M1 | إنشاء المخطط والدوال والسياسات والصلاحيات والمشغّلات في الجديد (من ملفات `platform/supabase/*.sql` + استخراج حيّ للفروق) واختبارها بصفوف مؤقتة | لا شيء |
| M2 | نسخ البيانات (≈45 صفاً) + التحقق بعدّ وتجزئة | لا شيء |
| M3 | نشر Edge Functions + الأسرار + Realtime + Auth (مواقع التحويل، SMTP) | لا شيء |
| M4 | **التحويل:** إعدادات Worker/اللوحة/المحرك إلى المشروع الجديد، مع إبقاء القديم احتياطاً أسبوعاً | **نقطة التحويل (بإذنك)** |
| M5 | تقليص: حذف مخطط `sabyor` وviews `saas_*` من ALYSSUMDZ بعد أسبوع استقرار | حذف بيانات (بإذنك) |

## المتطلب منك (M0) — أحد خيارين
1. **الأفضل:** اربط موصّل Supabase في claude.ai بالمنظمة التي فيها المشروع الجديد (Settings → Connectors → Supabase → إعادة الاتصال واختيار المنظمة/المشاريع). عندها يظهر المشروع في قائمتي.
2. أو أنشئ رمز وصول شخصي (Supabase → Account → Access Tokens) وأحفظه عبر نموذج الأمان لـ`api.supabase.com` (تنبيه: قد يحلّ محلّ الرمز الحالي لهذا المضيف؛ يجب أن يغطي المنظمتين).
**لا مفاتيح في المحادثة أو المستودع.**
