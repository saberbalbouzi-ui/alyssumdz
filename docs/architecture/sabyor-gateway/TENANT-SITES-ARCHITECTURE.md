# SABYOR — معمارية التاجر والمواقع ودورة الحياة (المرحلتان 1 و2: فحص وتصميم)

> التاريخ: 2026-12-12 · الحالة: **فحص قراءة فقط + تصميم. لا SQL طُبِّق، لا Cloudflare، لا ملف لوحة عُدِّل.**
> الأدلة: ملفات المستودع على `main` (`031bd159`)، واستعلامات `SELECT`/`pg_get_functiondef` على مشروع ALYSSUMDZ (لم تُقرأ صفوف `orders` ولا بيانات زبائن).
> يبني على `docs/reports/SABYOR-ARCHITECTURE-AUDIT.md` و`D1-COMPATIBILITY.md` و`platform/docs/multitenant-plan.md`، ولا يعيد فتح قراراتها.

## 1. ما يوجد فعلاً (يُعاد استعماله ولا يُبنى من جديد)

| المتطلب | الموجود | الدليل |
|---|---|---|
| حساب التاجر | `saas_customers` + `owner_uid` (ترحيل `portal_core_v1` حي) + بوابة `portal_*` (8 دوال، `authenticated` فقط، لا `anon`) | `pg_proc` |
| موقع تابع | `saas_sites`: `customer_id, name, sub, host, domain_mode, domain, domain_status, cf_*, status, plan, last_seen, deletion_at, sub_ends_at, extended_until, closed_reason` | `information_schema` |
| تحديد الموقع من النطاق | `saas_site_by_host(p_host, p_sub)` + موزّع `platform/worker/tenant-router.js` | `schema.sql` §10 |
| منع تكرار النطاق | فهارس فريدة على `host` و`sub` (ترحيل §10) | `schema.sql` |
| باقات | `saas_plans(plan, label, inactive_days, period_days, credits, price, active)` | حي |
| دورة حياة + تنبيهات | `saas_lifecycle_run()` + `_saas_deadline()` + `_saas_queue()` + `saas_outbox` + قوالب `saas_settings.templates` + `warn_days [7,3,1]` و`delete_warn_days [7,1]` | `pg_get_functiondef` |
| لوحة واحدة لكل العملاء | `admin.html` + `assets/js/admin-*.js` تصل الجميع عبر `shared-files.json` (478 مشترك، 3+ملفات `owner_only`، 4 `local`) | `shared-files.json` |
| فصل هوية أليسوم عن العملاء | `owner_only` + `make-template.py` (قائمة `SCRUB` وفحص `bad` يفشل لو ظهر أثر للهوية) + `tests/package-audit.py` | `make-template.py` |
| لوحة بهوية متجر العميل | `CONFIG.SITE.name/panelName/domain` في `config.js` (محلي لكل موقع)، و`CONFIG.SELLER` يُحذف من حزم العملاء | `config.js` |
| نسخ اللوحة | `AdminEdition` (pro/basic/design/digital) | `admin-edition.js` |
| خلفية بديلة جاهزة | `CONFIG.BACKEND="php"` تُوجّه كل استدعاءات `API.*` إلى `api/index.php?r=…`؛ و`D1-COMPATIBILITY.md` أثبت أن SQL ينتقل إلى D1 | `api.js:156` |

**نتيجة:** «لوحة واحدة بهوية التاجر» لا تحتاج لوحة جديدة ولا نسخاً لكل متجر: الكود واحد، والفرق في `config.js` فقط. وهذا يطابق طلبك: صورة طبق الأصل من لوحة أليسوم بكل أقسامها وإعداداتها وشركات التوصيل والإضافات والقوالب، يتغيّر اسمها فقط، دون أي معلومة خاصة بأليسوم.

## 2. الفجوات الحقيقية بين المتطلبات والوضع الحالي

| # | المتطلب | الوضع | الفجوة |
|---|---|---|---|
| G1 | عزل بيانات التاجر (الطلبات والمنتجات…) | `orders` وبقية جداول المتجر **بلا `site_id`/`tenant_id`**؛ سياساتها كلها `is_admin()` | **حاسمة.** لا يمكن لتاجرين مشاركة هذه الجداول. لا يُفتح التسجيل قبل حسمها |
| G2 | `/dashboard` (انظر §2-ب) يفتح اللوحة نفسها مع تحديد الموقع | لا مسار `/dashboard` في الموزّع؛ اللوحة تقرأ `config.js` ثابتاً | الموزّع يقدّم `admin.html` المشتركة و`config.js` مولَّداً للموقع |
| G3 | نطاق افتراضي تلقائي `userNNNN.sabyor.com` | الاسم الفرعي يُدخله المستخدم عبر `portal_request_site`؛ لا مفتاح حساب ثابت للاسم | عمود `handle` فريد على `saas_customers` + مولّد وحل التعارض |
| G4 | حدود المواقع حسب الباقة | `saas_plans` فيها `public` و`owner` فقط، **بلا عمود حد مواقع** ولا Free/Starter/Pro/Business | `max_sites` في `saas_plans` + فرض في دالة الإنشاء (وليس في الواجهة) + صفوف الباقات الخمس |
| G5 | نشاط التاجر الحقيقي فقط | `last_seen` تحدّثه `saas_site_ping` وهي **تقبل `anon` وتأخذ `origin` فقط** ← أي أحد يعرف نطاق الموقع يستطيع تصفير العداد، وفتح صفحة الدخول يحسب نشاطاً | عمود `last_admin_activity_at` يُحدَّث بجلسة مصادَقة فقط، ويُلغى استعمال `last_seen` في الموعد النهائي |
| G6 | 30 يوماً ثم 14 يوماً | المحرك الحالي يُغلق (`suspended`) عند `inactive_days` ويحذف بطلب التاجر؛ لا مرحلة «مؤهل للحذف» ولا حذف تلقائي ولا إلغاء عند العودة | حالات جديدة: `inactive_notice` → `pending_deletion` → `archived` → `purged`، مع إلغاء تلقائي عند نشاط مؤهل |
| G7 | مجدول يشغّل ذلك | `saas_lifecycle_run` آخر تشغيل **2026-10-10**؛ `pg_cron` غير مثبَّتة (`cron.job` غير موجود)؛ السطر في `schema.sql:720` تعليق | مجدول فعلي (Worker Cron يستدعي RPC بمفتاح الخدمة، أو Edge Function + Actions) |
| G8 | سجل تدقيق | `audit_log` (3063 صفاً) خاص بمتجر أليسوم؛ لا سجل لأحداث المواقع | جدول `saas_site_events` |
| G9 | ربط نطاق مستقل | دالة `domains` غير منشورة، وCloudflare for SaaS غير مفعّل | تفعيل بإذنك وأسرار `CF_*` (لا تُلصق في المحادثة) |
| G10 | حماية الطلبات والسجلات المالية عند الحذف | لا منطق حذف أصلاً | قاعدة: أرشفة لا حذف إن وُجدت طلبات/عمليات معلقة؛ الطلبات لا تُحذف أبداً بحذف الموقع |

## 2-ب. خريطة العناوين النهائية (قرار صاحب المتجر 2026-12-12، تحلّ محل `/admin` في التكليف الأول)

| العنوان | الوظيفة | المصدر المقدَّم |
|---|---|---|
| `sabyor.com` | الموقع الرسمي | صفحات Sabyor الثابتة |
| `sabyor.com/dashboard` | إدارة SABYOR العليا (المالك) | اللوحة نفسها بـ`CONFIG.SELLER=true` وصلاحية المالك فقط |
| `user2102.sabyor.com` | مساحة التاجر الافتراضية (ليست متجراً) | صفحة حساب التاجر ومواقعه |
| `user2102.sabyor.com/dashboard` | لوحة التاجر المركزية | `admin.html` المشتركة + `config.js` للحساب |
| `boutique.sabyor.com` | واجهة المتجر | موقع المتجر (قالب + بيانات الموقع) |
| `boutique.sabyor.com/dashboard` | **لوحة تحكم التاجر بعد إنشاء المتجر** (توضيح صاحب المتجر) | `admin.html` المشتركة + `config.js` المولَّد لهذا الموقع |
| `boutique.com` | واجهة المتجر بعد ربط نطاق مستقل | نفس موقع المتجر |
| `boutique.com/dashboard` | مدخل بديل إلى اللوحة نفسها على نطاق التاجر | نفس لوحة `boutique.sabyor.com/dashboard` |

- **المسار `/dashboard` هو اسم يقدّمه الموزّع فقط**؛ الملف يبقى `admin.html` ولا يُغيَّر اسمه ولا أي ملف لوحة.
- **لوحة واحدة، والاسم والعلامة فقط يتغيّران (توضيح صاحب المتجر):** `user2102.sabyor.com/dashboard` لم يُحدَّد له اسم متجر ولا علامة، فيبقى اسم اللوحة وشعارها الافتراضيين (SABYOR/المقبض). `boutique.sabyor.com/dashboard` له اسم متجر وعلامة، فتأخذ اللوحة اسمه وشعاره (`SITE.name` و`panelName` والشعار في `config.js` المولَّد من صف `saas_sites`). الأقسام والإعدادات وشركات التوصيل والإضافات والقوالب هي نفسها في الحالتين، وبياناتها لكل موقع على حدة.
- أليسوم خارج هذه الخريطة كلياً: تبقى على `alyssumdz.com/admin.html` بلا أي تغيير.
- **مخاطرة مقبولة بشروط:** اللوحة وواجهة المتجر على أصل واحد (كما في أليسوم اليوم، وكما في حزمة PHP). الحماية المقترحة: جلسة اللوحة كوكي `HttpOnly; Secure; SameSite=Strict` لمضيف واحد (بلا `Domain=.sabyor.com`)، لا مفتاح في `localStorage`؛ ترويسة CSP على `/dashboard`؛ فحص `Origin` على كل طلب كتابة؛ HTML المخصص لا يكتبه إلا المالك. لا تمنع هذه الإجراءات سكربتاً محقوناً من استعمال الجلسة من داخل الأصل نفسه، لكنها تمنع سرقتها وتقلّل السطح. الفصل الكامل بالأصل (لوحة على `user2102.*`) أقوى لكنه يخالف قرارك، فلا أعتمده.
- **أصل الحساب مقابل المتجر:** لوحة `user2102.*` أصل مستقل عن `boutique.*`، فجلسة مستوى الحساب لا تُكشف لكود المتجر.

## 3. القرار المعماري الذي يحتاج موافقتك (G1 + G2)

اللوحة اليوم تنادي Supabase مباشرة لأليسوم، وتنادي `api/index.php` لحزم العملاء. لتكون لوحة واحدة مركزية بعزل حقيقي يوجد مساران فقط:

- **أ (موصى به): الكود واحد، والبيانات معزولة لكل موقع بقاعدة D1 مستقلة، والخلفية تتكلّم بروتوكول نسخة PHP نفسه.** يقدّم الموزّع `admin.html` المشتركة من `<host>/admin` بـ`config.js` يولَّد لذلك الموقع (`BACKEND:"php"`، `PHP_API` نحو Worker المنصة، `SITE.name`، `panelName`). **اللوحة لا تتغير**، وبهذا تتحقق «صورة طبق الأصل». الكلفة: إعادة كتابة `api/index.php` (49 مساراً) كـWorker على D1 (2.5–4.5 أسبوع وفق تقدير D1، ±40%)، وبديل لحفظ ملفات الموقع (جدول `site_files` + R2)، وجلسات موقَّعة، وbcrypt. D1 لكل موقع يعزل البيانات بالبنية لا بالسياسة.
- **ب: إضافة `site_id` لكل جداول المتجر وسياسات RLS في Supabase.** يعني تغيير كل استدعاءات اللوحة المباشرة (`admin-*.js`) والمتجر و22+ Edge Function وتغيير `orders` الحي. خطر مرتفع على أليسوم، واللوحة مجمَّدة. **لا أنصح به.**

والبديل الحالي (حزمة PHP على استضافة لكل عميل) يخالف شرط «لا لوحة منفصلة لكل متجر»، لذلك لا يُعتمد للنموذج الجديد، ويبقى للعملاء القائمين فقط (لا يوجد منهم أحد اليوم).

## 4. نموذج البيانات المقترح (تعديلات على الموجود، لم يُطبَّق)

```sql
-- حساب التاجر: الهوية الثابتة = saas_customers.id (+ owner_uid). المقبض اسم عام لا هوية.
alter table saas_customers add column if not exists handle text;            -- user2102
create unique index if not exists saas_customers_handle_uq on saas_customers (lower(handle));

-- الباقات: حدود قابلة للتعديل من saas_plans لا من الكود
alter table saas_plans add column if not exists max_sites int;              -- null = حسب الاتفاق
-- صفوف: free 1 · starter 3 · pro 10 · business 25 · enterprise null

-- نشاط حقيقي ومحصَّن + حالات دورة الحياة
alter table saas_sites add column if not exists last_admin_activity_at timestamptz;
alter table saas_sites add column if not exists inactivity_notice_at  timestamptz;
alter table saas_sites add column if not exists delete_eligible_at   timestamptz;  -- notice + 14 يوماً
alter table saas_sites add column if not exists archived_at          timestamptz;
-- status: provisioning|active|inactive_notice|pending_deletion|suspended|archived|purged

create table if not exists saas_site_events (          -- تدقيق: تنبيه/أرشفة/حذف/استعادة/إلغاء
  id bigint generated always as identity primary key,
  site_id uuid, customer_id uuid, kind text not null, detail jsonb,
  actor text, created_at timestamptz not null default now());
```

قواعد الفرض (في الخادم، دالة `SECURITY DEFINER` بفحص الملكية `owner_uid = auth.uid()` لا `p_customer` من العميل):
- `portal_request_site` ترفض إذا `count(sites where customer_id=… and status not in ('purged')) >= max_sites` (المسودة تُحتسب، المقبض الافتراضي لا يُحتسب، النطاق المستقل لا يُحتسب).
- النطاق المستقل: فهرس فريد على `host` موجود؛ يضاف فحص `domain_status` قبل تحويله أساسياً.

## 5. دورة الحياة 30 + 14 (تطبيق على المحرك الحالي)

```
active ──(30 يوماً بلا نشاط إداري)──▶ inactive_notice  (تنبيه: اسم الموقع + تاريخ الحذف = +14)
inactive_notice ──(نشاط مؤهل)──▶ active            (إلغاء تلقائي + حدث تدقيق)
inactive_notice ──(14 يوماً)──▶ pending_deletion   (قبله بـ3 أيام: تنبيه أخير)
pending_deletion ──(لا التزامات معلقة)──▶ archived ──(مهلة استرجاع)──▶ purged
pending_deletion ──(طلبات/عمليات/نزاعات معلقة)──▶ يبقى مؤهلاً ولا يُحذف + تنبيه للمنصة
```
- **النشاط المؤهل:** دالة `saas_touch_activity(site)` تُستدعى من لوحة مصادَقة عند إجراء كتابة فعلي (حفظ موقع/منتج/إعداد) أو دخول مصادَق؛ لا من زيارات الزبائن ولا من `saas_site_ping` العامة.
- يُعاد استعمال `_saas_queue` و`saas_outbox` و`saas_settings.templates`، ويضاف مفتاح `lifecycle.inactive_days=30` و`grace_days=14` و`final_warn_days=3` قابلة للتعديل المركزي.
- لا حذف حساب ولا مقبض افتراضي ولا نطاق العميل، ولا طلبات ولا سجلات مالية (تُحفظ أو تُؤرشف).
- الاختبار بتاريخ مُحاكى: الدالة تأخذ `p_now` (افتراضي `now()`) فتختبر 30 و44 يوماً دون انتظار.

## 6. ما يجب إصلاحه قبل فتح التسجيل (ليس اختيارياً)

1. حسم G1 (المسار أ) وبرهنة عزل تاجرين على قاعدتين مستقلتين.
2. `saas_site_ping`: تقييدها أو إلغاء أثرها على الموعد النهائي (G5).
3. `is_saas_admin()` بلا MFA مقابل `is_admin()` بها (R3 في التدقيق السابق).
4. حماية كلمات المرور المسرَّبة وقوالب البريد وSMTP (شرطك السابق)، وإيقاف «السماح بتسجيل مستخدمين جدد» حتى ذلك.
5. المجدول (G7)، وإلا لن تُرسل أي تنبيهات ولن تُنفَّذ أي سياسة.

## 7. المراحل المقترحة

| المرحلة | المحتوى | يحتاج موافقة |
|---|---|---|
| 3-أ | منطق دورة الحياة والحصص كوحدات نقية + اختبارات بتواريخ مُحاكاة (بلا قاعدة) | لا |
| 3-ب | ترحيل SQL أعلاه على فرع Supabase تجريبي/نسخة محلية PostgreSQL 16 أولاً، ثم الحي | **نعم** (كتابة حية) |
| 3-ج | Worker المحرك: بروتوكول PHP على D1 لكل موقع (يبدأ بالطلبات والمنتجات وشركات التوصيل ثم الباقي) | **نعم** (نشر Cloudflare، ورمز Workers Scripts:Edit) |
| 3-د | الموزّع: `/dashboard` و`config.js` مولَّد، وإنشاء D1 للموقع عند الإنشاء | نعم |
| 3-هـ | `domains` وCloudflare for SaaS | نعم + أسرار |
| 3-و | تبديل الموقع داخل «مواقعي» بدل صفحة بوابة منفصلة | **رفع تجميد اللوحة** (`[panel-ok]`) |

الاختبارات المطلوبة (من تكليفك) تُنفَّذ بهذا الترتيب: حصص الباقات من API مباشرة، عزل تاجرين (قراءة وكتابة عبر الموقعين المتقاطعين)، `/dashboard` يحدد الموقع الصحيح، 30/44 يوماً بتواريخ مُحاكاة، الإلغاء عند العودة، حماية الطلبات المعلقة، وبقاء أليسوم بلا فرق (مقارنة `sha1` للملفات الحية قبل وبعد).

## 8. ما لم يُتحقق منه

- DNS والمسارات والشهادات الحية على Cloudflare (صلاحيات الرمز ناقصة).
- عدد قواعد D1 المسموح بها في خطتك (يحكم خيار «D1 لكل موقع» مقابل قاعدة مشتركة بـ`site_id`).
- أداء Worker المحرك تحت الحمل، وتكلفة bcrypt على CPU Workers.
- وصول البريد/واتساب للتنبيهات، وتشغيل المجدول فعلياً.
