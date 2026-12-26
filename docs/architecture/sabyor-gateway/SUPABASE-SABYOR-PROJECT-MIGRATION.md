# نقل قاعدة منصة SABYOR إلى مشروع Supabase مستقل (قرار المالك 2026-12-26)

**القرار:** أنشأ المالك مشروعاً جديداً (`qsbhblhzhjbyufnzqhqo`) وأكّد أنه **قاعدة منصة SABYOR المستقلة** (يلغي قرار «لا مشروع جديد»؛ المالك هو صاحب القرار). ALYSSUMDZ (`qvdaiundlkfbmjlummni`) يبقى لمتجر أليسوم وحده.
**الحالة (2026-12-26): M0 وM1 منجزان ومُتحقَّق منهما.** المشروع `sabyor` (eu-central-1، Postgres 17.12، المنظمة نفسها) ظهر بعد ربط الموصّل. رمز الـManagement API لا يراه (يرى ALYSSUMDZ فقط)، فالعمل عبر موصّل MCP.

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

## نتيجة M1 (مخطط المنصة في المشروع الجديد)
نفّذها وكيل فرعي بـ11 migration (`sabyor_m1_01..11`) بقراءة فقط من المصدر؛ وتحقّقتُ بنفسي من الأرقام. **الجداول 23 كلها في `public` بأسمائها الأصلية (بلا مخطط sabyor ولا views)**، 231 عموداً، 129 قيداً (بما فيها FK و`auth.users`)، 58 فهرساً، 7 مشغّلات، RLS على 23 جدولاً، **97 دالة بنصوص مطابقة حرفياً** (83 + 14 مساعدة `_ex_*`/`_portal_*` تحتاجها)، صلاحيات الجداول (196) والدوال (217) مطابقة، 10 تسلسلات، Realtime على الجداول الأربعة. `get_advisors`: لا ERROR (تحذيرات SECURITY DEFINER المطابقة للمصدر). **صفر صفوف** منسوخة.
**فرق معلوم:** السياستان `admin read/update questions` على `agent_questions` لم تُنسخا لأنهما تستعملان `is_admin()` (دالة المتجر)؛ الجدول الآن للـservice_role فقط حتى يُقرَّر مكافئ المنصة (`is_saas_admin()` مقترح).
## قبل M2/M3/M4 (قرارات/إجراءات)
1. **Auth الجديد:** `saas_customers` و`saas_tickets` مرتبطان بـ`auth.users` (المشروع الجديد 0 مستخدمين). يُنسخ الصف بـuser_id=NULL ثم يُربط بعد أول دخول للمالك عبر `saas_admin_link_owner`. يلزم ضبط مزوّدي الدخول (Google/Apple/رابط بريد) وعناوين إعادة التوجيه وSMTP من لوحة المشروع الجديد (بيدك).
2. **`hub_secrets` (1 صف):** لا أمرّره عبر المحادثة؛ يُعاد إنشاؤه أو يُنسخ بطريقة لا تمرّ بي.
3. **الدالة `staff_me`** التي تستدعيها لوحة المدير: مكافئ منصة يقرأ `saas_admins`.
4. **Edge Functions (`platform-proxy`, `platform-admin`, `scout-proxy`, `hub`, `saas-notify`)** + أسرارها تُنشر في الجديد.
5. المزامنة الأخيرة للبيانات (48 صفاً) تُجرى **لحظة التحويل M4** لا قبلها، كي لا تفوت التغييرات.

## تحديث (2026-12-26): الدخول والمدير في المشروع الجديد
- **Auth:** Google مفعّل (فُحص: `authorize` يحوّل إلى Google بعنوان الرجوع الصحيح) والبريد مفعّل مع تأكيد البريد؛ دخل المالك بنجاح، فالمشروع فيه مستخدم واحد (مزوّد google).
- **المدير:** أُدخل صف المالك في `saas_admins` (من `auth.users` بلا قراءة البريد من القديم). اختُبرت بهويته داخل معاملات: `is_saas_admin()=true`، `saas_admin_list()` يعيد صفاً، `saas_stats()` يعمل؛ ولغريب: `is_saas_admin()=false` و`staff_me().role=null`.
- **`staff_me` للمنصة** (migration `sabyor_m1_12` و`platform/supabase/staff-me-platform.sql`): المدير = `is_saas_admin()`؛ أبقت الشكل نفسه الذي تقرؤه `portal-account/auth/sites`.
- **المتبقي:** Site URL وRedirect URLs (بيدك؛ لم أستطع فحصهما) · M2 بقية البيانات (47 صفاً؛ `hub_secrets` لا يمر بي) · M3 الدوال الطرفية وأسرارها · M4 تبديل رابط/مفتاح anon في 26 صفحة (`account/*`, `dashboard`, `apps/sabyor-verify` بثلاث لغات) و`sabyor-router/wrangler.toml` و`env-registry.js` و`publish-site.yml` · `backup.yml` يبقى على ALYSSUMDZ.

## M3 — الدوال الطرفية (2026-12-26)
نُشرت في المشروع الجديد (ACTIVE) وجُرّبت بلا مفاتيح (OPTIONS=200؛ POST فارغ=503 `not_configured` أو 401 كما يُنتظر). لم يُنشأ أي سرّ ولم يُرسل أي إشعار.
| الدالة | موقعها الصحيح | أسرارها (أسماء فقط) |
|---|---|---|
| `platform-admin` | منصة (SABYOR) | `PLATFORM_URL`, `PLATFORM_ADMIN_TOKEN` |
| `scout-proxy` | منصة | `PLATFORM_URL`, `PLATFORM_ADMIN_KEY` (أو `PLATFORM_ADMIN_TOKEN`), `SCOUT_KEY_SECRET` |
| `hub` | منصة | `HUB_KEY` |
| `saas-notify` (verify_jwt=true) | منصة | `RESEND_API_KEY`, `MAIL_FROM`, `WA_TOKEN`, `WA_PHONE_ID` (+ `WA_TEMPLATE`, `WA_LANG` اختيارية) |
| **`platform-proxy`** | **المتجر (ALYSSUMDZ) لا المنصة** | `PLATFORM_URL`, `PLATFORM_KEY` |
**تصحيح:** `platform-proxy` يتحقق بـ`is_admin` (مدير المتجر) ثم يمرّر لوحة التاجر إلى `api.alyssumhub.fyi`، فهو دالة متجر؛ يبقى حياً في ALYSSUMDZ، والنسخة في المشروع الجديد خاملة (بلا أسرار ← 503، و`is_admin` غير موجودة هناك). لا أداة حذف دوال عندي؛ تُحذف من لوحة Supabase عند الرغبة.
**تحذير تشفير:** `HUB_KEY` و`SCOUT_KEY_SECRET` تشفّران `hub_secrets` و`scout_tenants.key_enc`؛ أسرار Supabase لا تُعرض قيمها، فإن لم تكن القيمتان القديمتان محفوظتين عندك يُعاد إنشاء `hub_secrets` (صف واحد) و`scout_tenants` (0 صفوف) بدل نسخهما.

## قرار (2026-12-26): أسرار الدوال الطرفية
- `PLATFORM_URL` = `https://api.alyssumhub.fyi` (يطابق `PUBLIC_URL` في Worker `alyssum-platform-api`).
- `PLATFORM_ADMIN_TOKEN` يساوي سرّ `ADMIN_TOKEN` في ذلك Worker (قيمته مشفّرة لا تُعرض). **التدوير مؤجَّل إلى M4**: قيمة جديدة واحدة تُوضع في ثلاثة أماكن بجلسة واحدة (Worker `ADMIN_TOKEN` + `PLATFORM_ADMIN_TOKEN` في ALYSSUMDZ + `PLATFORM_ADMIN_TOKEN` في sabyor)، وإلا 401 في صفحات المحفظة/الوكالة/متجر التطبيقات.
- أداة حفظ الأسرار عبر Supabase موقوفة من جهتهم؛ الضبط يدوي من لوحة المشروع. لا مفاتيح في المحادثة أو المستودع.
- `HUB_KEY` و`SCOUT_KEY_SECRET` وأسرار البريد/واتساب تُضبط عند تفعيل ميزاتها؛ `PLATFORM_KEY` يبقى في ALYSSUMDZ لـ`platform-proxy`.

## M2 — تجربة جافة لنسخ البيانات (2026-12-26، بلا COMMIT)
- **النتيجة:** 10 جداول مطابقة بالأعداد والبصمات (47 صفاً): `saas_plans` 7، `saas_settings` 4، `saas_customers` 1، `saas_sites` 2، `saas_ai_usage` 15، `saas_tickets` 5، `saas_messages` 5، `expert_categories` 5، `hub_sites` 1، `hub_members` 1. `saas_admins`: الإيميل والدور متطابقان والاسم يختلف (صف المالك في الجديد أُنشئ يدوياً). 11 جدولاً فارغاً في المصدر. `hub_secrets` مستثنى.
- **ترتيب الإدخال:** `saas_admins`، `saas_plans`، `saas_settings`، `expert_categories`، `hub_sites`، `hub_members`، `saas_customers`، `saas_sites`، `saas_ai_usage`، `saas_tickets`، `saas_messages`.
- **تنظيف إلزامي:** `saas_customers.owner_uid` و`saas_tickets.opened_by` (مفاتيح أجنبية إلى `auth.users`) تُجعل NULL أثناء النسخ، ثم يُعاد ربط `owner_uid` لعميل أليسوم بعد أول دخول للمالك.
- **لا UPDATE بعد الإدخال** (مشغّلات `*_touch/*_bu` تغيّر `updated_at`)؛ `setval` للتسلسلات: `saas_tickets.num`، `saas_ai_usage.id`، `saas_messages.id`.
- **`saas_admins`:** `on conflict (email) do update set name=excluded.name`.
- **حساس:** `saas_sites.api_token` ينتقل مع النسخ. التجميد: لا كتابة في المصدر بين الاستخراج والتبديل.
- **ملاحظة:** التسلسلات لا تتراجع بـROLLBACK؛ بقي `saas_tickets_num_seq` و`saas_messages_id_seq` على 5 في الجديد (بلا أثر، فالنسخ الحقيقي يضبطهما على القيم نفسها).
