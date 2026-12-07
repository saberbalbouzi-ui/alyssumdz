# الوكيل 3 — بوابة العميل والمتاجر («مواقعي»)

> تحليل للقراءة فقط (لم يُعدَّل أي ملف خارج هذا التقرير، ولم يُشغَّل SQL ولا استُدعيت خدمة خارجية).
> الوسوم: **[مثبت بالكود]** قرئ في الملف المذكور، **[مقترح]** تصميم جديد لم يُنفَّذ، **[غير مُتحقَّق]** يحتاج اختباراً أو قراراً.
> المرجع: `docs/architecture/SDP-GATEWAY-ARCHITECTURE-STUDY.md` §1.3 §1.4 §2.4 §6.
> أرقام الأسطر تقريبية لحالة المستودع وقت القراءة (إصدار الحزمة المرجعية 1.89.1580 في `dist/adm-shot/version.json`).

---

## 0. الخلاصة التنفيذية

1. «إنشاء موقع» اليوم **ليس دورة**: هو إدخال محلي في `localStorage` + تذكرة `site_create` عبر RPC مفتوحة (`saas_submit`)، ثم **سلسلة خطوات يدوية كاملة عند المزوّد** (بناء حزمة، رفع، DNS، تسليم رمز التثبيت، ضبط `origin`، تفعيل). لا ربط بحساب Auth مطلقاً: `saas_customers` بلا عمود مستخدم.
2. التصميم المقترح **يعيد استعمال** `saas_customers` + `saas_sites` + `saas_tickets` + لوحة المزوّد كما هي، ويضيف **عموداً واحداً للملكية** (`saas_customers.user_id`) و**عموداً للتحقق** (`saas_tickets.user_id`) وأربع RPC. لا جداول جديدة، لا حالات جديدة، لا Auth جديد.
3. **تصحيحات للدراسة** (§1): `platform-admin` ليس مكان الموافقات؛ SSO بنموذج POST يصطدم ببوابة `X-Requested-With` وبـ`SameSite=Strict` وبغياب مسار `sso` وبأن `api/index.php` لا يصل المتاجر القائمة عبر التحديث عن بُعد؛ مشكلة V-01 «لم يُختبر» اختُبرت جزئياً.
4. المرحلة 4 (بلا SSO) تكفي: رابط «افتح اللوحة» إلى `origin` الذي يحدده الخادم + كلمة مرور المالك التي يضعها العميل بنفسه في `install.php`. المرحلة 5 (تصميم فقط): **توكين موقَّع قصير العمر يُتحقَّق منه محلياً** بمفتاح عام مثبّت، لا استرداد من الخادم.
5. العزل: ثماني نقاط إنفاذ (§8)، أهمها `auth.uid()` داخل كل RPC، ورد `not_found` موحّد، ومنع `saas_submit` من الكتابة فوق بيانات عميل مرتبط بمستخدم.

---

## 1. تصحيحات وتحقق من ادعاءات الدراسة

| ادعاء الدراسة | الحكم | الدليل |
|---|---|---|
| إجراء جديد في `platform-admin` للموافقة على موقع | **خاطئ** [مثبت بالكود] | `platform/supabase/functions/platform-admin/index.ts` وكيل بقائمة سماح للـPlatform API (محفظة/سوق/وكالة/متجر إضافات) ويتحقق من `is_saas_admin`؛ لا منطق مواقع ولا `service_role`. المزوّد أصلاً يحدّث `saas_sites` مباشرة تحت RLS (`saas/app.js:238-298`). الموافقة = حدث موجود (`prov`/`activate`)، والمطلوب RPC واحدة `SECURITY DEFINER` لربط المستخدم فقط |
| تمرير SSO عبر POST نموذج إلى المتجر | **غير قابل كما هو** [مثبت بالكود] | `php-edition/api/index.php:31` بوابة CSRF: كل غير-GET يتطلب `X-Requested-With: XMLHttpRequest` إلا `webhook/ship_webhook`؛ كوكي الجلسة `SameSite=Strict` (L21-23) فلا يُرسل في تنقل قادم من موقع آخر؛ لا مسار `sso` ولا سر استرداد لكل متجر |
| إضافة مسار `sso` إلى `api/index.php` تصل المتاجر | **مقيّد** [مثبت بالكود] | `make-template.py:80-85` (`if not a.remote:`) يستثني `api/index.php` من حزمة التحديث عن بُعد؛ `shared-files.json` لا يحوي `index.php`؛ رغم أن `updAllowed` (index.php:254-263) يسمح بـ`api/index.php` (L256) — فالمتاجر القائمة تحتاج **حزمة تحديث يدوية** (يناقض HANDOVER §8) |
| G1: عزل الحسابات «لم يُختبر» | **قديم جزئياً** [مثبت بالكود] | `docs/V-01-TENANT-ISOLATION-2026-10-31.md:59-70`: اختبار `SET LOCAL ROLE` أعطى 0 صفوف و`hub_my_sites()` فارغة لمستخدم عادي (محاكاة لا جلسة Auth حقيقية؛ `BETA-INTEGRATION-READINESS.md:189` يقرّ بعدم اختبار جلسة غير-مدير حقيقية) |
| `hub_my_sites()` تصلح لعرض كل مواقع العميل | **للمواقع المدعومة بـGitHub فقط** [مثبت بالكود] | `platform/supabase/hub.sql:6` قيد `backend in ('github','storage')`؛ `hub/index.ts:93` يُرجع `no_backend` إن لم يكن `github`؛ `/link` (L69) لا يتحقق من النوع |

---

## 2. ما يحدث اليوم من «إنشاء موقع» إلى فتح لوحة المتجر

### 2.1 جانب العميل [مثبت بالكود]

1. `admin.html:387` زر القائمة `data-grp="gen"` → `Admin.tab('store')`؛ `admin.html:914` `#tab-store > #stores-app`. التبويب `store` **غير موجود** في `TAB_PERM` (`admin-roles.js:33-41`) فهو للمالك فقط افتراضياً.
2. `admin-stores.js:738` `addCard` (نوع physical/digital) ← فحص الاسم والنطاق الفرعي محلياً: `RESERVED` (L180)، `subAvail` (L183-190) يقرأ المواقع المحلية و`assets/data/platform-sites.json` (`{"taken":[]}`) ويجس DNS wildcard عبر DoH.
3. `createSite()` (L219-245): يُنشئ مدخلاً **محلياً** `{id,name,sub,url,kind,domain,pending}` في `localStorage["alyssum_stores"]` (L63). النطاق الأساسي `PLATFORM()` (L8) افتراضياً `alyssumdz.com`.
4. وضع `platform`: `live(url)` (L85-87) يجلب `origin + "/VERSION"` عبر المتصفح (عبر النطاقات) ويشترط `/^\s*\d+\.\d+/`. إن نجح: `location.href = url + "#kind=" + kd`. وإلا: `pending` + `notify('site_create', payload.new={name,sub,url,mode,kind})` (L238، L243).
5. `notify()` (L154-164) ← `SaasClient.send` (RPC `saas_submit`، `saas-client.js:19-28`، يرسل `origin: location.origin`)؛ عند الفشل: رابط `wa.me` بـ`CONFIG.SUPPORT_WA` أو نسخ للحافظة.
6. `open(id)` (L74-83): إن كان `pending` ولا يجيب `live(url)` ← toast «قيد التفعيل»؛ وإلا `location.href = s.url` (تنقل كامل، لا SSO).
7. الحذف: `delSite` (L339-351) مهلة `DEL_DAYS=14`؛ `purgeSite` (L353-361) يحذف من القائمة المحلية ويرسل تذكرة `site_delete` فقط.

### 2.2 جانب الخادم [مثبت بالكود]

`platform/sql/schema.sql`:
- `saas_submit` (L169-230) مستدعاة بـanon/authenticated (L280-281). المصدر `origin` يأتي من العميل. حد المعدل 12/ساعة لكل origin و**120/ساعة عامّة على كل `saas_tickets`** (L188-189) — فيمكن لمغرق واحد حجب الجميع.
- origin مجهول ← تُنشأ **تلقائياً** سجلات `saas_customers` + `saas_sites` بحالة `active` (L191-198).
- L199-203 تكتب فوق بريد/هاتف العميل القائم من بيانات التذكرة (ثغرة سلامة بين المستأجرين).
- `site_create` ← تُنشأ `saas_sites` بحالة `requested` (L207-218). `target_origin` قابل للتزوير (L219-222).
- `saas_sites.status` ∈ requested|provisioning|active|suspended|deleting|deleted (L46)؛ `origin` فريد (L41)؛ `saas_tickets.status` ∈ new|open|waiting|resolved|rejected (L60-80). RLS مغلقة إلا `is_saas_admin` (L97-109).
- `saas_site_status` (L616-629) يكشف الخطة والموعد والخدمات لمن يعرف الـorigin؛ `saas_lifecycle_run` (L570-601) تحذيرات فقط، **لا حذف تلقائي** عند `deletion_at`؛ `_saas_site_notify` (L556-565) بلا إشعار عند provisioning→active.

### 2.3 جانب المزوّد (`saas/app.js`) [مثبت بالكود]

- `actHtml` (L217-228) لتذكرة `site_create`: أزرار `prov`, `mkcmd`, `activate`, `reject`.
- `quick()` (L239-273): `mkcmd` (L242) ينسخ `python3 scripts/make-template.py --target php --out dist/<sub> --name … --wa … --kind …` (بلا `--ai-token`)؛ `prov` (L243) ← الموقع `provisioning`؛ `activate` (L244) ← `active` **دون التحقق من وجود origin**؛ `reject` (L245) ← الموقع `deleted`؛ `delnow` (L265) يضع `deleted` فقط (لا تنظيف بيانات).
- `siteModal`/`saveSite` (L283-298): المزوّد يعدّل يدوياً `origin` و`customer_id` و`status`.
- Realtime على tickets/messages/sites (L92-94).

### 2.4 الحزمة والتثبيت [مثبت بالكود]

- `make-template.py`: `--kind physical|digital|ask` (L20)، `--target php` (L21، L271+)، رمز التثبيت يُطبع في stdout ولا يُحفظ (L283-305). `SCRUB` (L230-238) يستبدل `alyssumdz.com→example.com` ومرجع المشروع `→YOUR_PROJECT_REF` فيصل العميل `PLATFORM_DOMAIN="example.com"` و`SAAS_URL` معطّل (تأكيد: `dist/adm-shot/assets/js/config.js:12-13` فيه `SUPPORT_WA: "213550000000"` و`PLATFORM_DOMAIN: "example.com"`). `HUB_SITE` يُفرَّغ (L198)، `BACKEND` = `php` (L293). يكتب `version.json` لا `/VERSION` (L307).
- `install.php`: يتحقق من `INSTALL_CODE_HASH` بـ`password_verify` (L30)، **العميل** يضع كلمة مرور المالك ≥10 محارف (L31)، يكتب `config.php` بـ`admin_hash` (L53)، يحذف نفسه (L56) ويرفض إن وُجد `config.php` (L17). **المزوّد لا يعرف كلمة مرور المالك أبداً.**
- `api/index.php`: جلسة `store_admin` SameSite=Strict (L21-23)؛ دخول (L329-361) المالك بكلمة مرور فقط (`admin_hash`) والموظف مستخدم+كلمة مرور؛ حد 5/10 دقائق لكل IP؛ TOTP (L373+)؛ `session_regenerate_id` (L357). **لا مسار تغيير/استعادة كلمة مرور المالك** (`admin_hash` يُقرأ فقط).

### 2.5 السيناريو الكامل خطوة بخطوة

| # | الخطوة | المنفّذ | يدوي؟ |
|---|---|---|---|
| 1 | يضغط العميل «إنشاء موقع» ويعبّئ الاسم/النطاق/النوع | العميل | لا |
| 2 | مدخل محلي في `localStorage` + `live()` يفشل (لا `/VERSION` ولا CORS) | المتصفح | لا |
| 3 | `saas_submit` ← تذكرة `site_create` + موقع `requested` (+ عميل تلقائي إن لم يوجد origin) | الخادم | لا |
| 4 | المزوّد يرى التذكرة (realtime) ويراجعها | المزوّد | **نعم** |
| 5 | `prov` ← `provisioning` | المزوّد | **نعم** |
| 6 | `mkcmd` ثم تشغيل `make-template.py` محلياً، وقراءة رمز التثبيت من الطرفية | المزوّد | **نعم** |
| 7 | رفع الحزمة إلى استضافة/نطاق فرعي وضبط DNS/SSL | المزوّد | **نعم** |
| 8 | تسليم رمز التثبيت للعميل خارج النظام (واتساب/رسالة) | المزوّد | **نعم** |
| 9 | يفتح العميل `install.php` ويضع كلمة مرور المالك | العميل | لا |
| 10 | المزوّد يحرّر الموقع يدوياً: `origin` و`customer_id` ثم `activate` | المزوّد | **نعم** |
| 11 | العميل يضغط «فتح» ← تنقل كامل إلى `admin.html` ثم دخول بكلمة المرور | العميل | لا |

**خطوات المزوّد اليدوية:** مراجعة، `prov`، بناء، رفع، DNS/نطاق، تسليم رمز التثبيت، ضبط `origin`، `activate` (8 خطوات).

### 2.6 ثغرات مثبتة بالكود في الدورة الحالية

1. `live()` يفشل دائماً مع حزم PHP (لا `/VERSION`، ولا CORS) ← الموقع يبقى «قيد التفعيل» عند العميل إلى الأبد ولو فُعّل. **إصلاح عام صغير:** تجربة `/version.json` أيضاً في `admin-stores.js` (ملف مشترك).
2. المتجر المُسلَّم يحمل `PLATFORM_DOMAIN=example.com` و`SAAS_URL` فارغاً ← `SaasClient` معطّل والدعم يمرّ إلى واتساب برقم وهمي ما لم يُعدَّل `config.js` يدوياً.
3. `mkcmd` بلا `--ai-token`.
4. الحذف النهائي محاسبي فقط.
5. خطر تكرار الموقع/العميل إن أرسل المتجر ping/تذكرة قبل ضبط `origin` (إنشاء تلقائي `active`).
6. لا استعادة لكلمة مرور المالك في PHP.
7. الخطوات 6-8 تُولّد سراً (رمز تثبيت) لا يُحفظ ولا ينتهي.

---

## 3. أنواع المواقع المناسبة لـ«مواقعي من الحساب»

| النوع | يظهر في البوابة؟ | عبر | معنى hub | الفتح |
|---|---|---|---|---|
| **alyssum** (Supabase + GitHub) | نعم | `hub_my_sites()` (مطابقة `lower(email)`) | هو الحالة الأصلية لـhub (`hub.sql:28-37`، البذرة L40-43 تنسخ الأعضاء من `admins` مرة واحدة ← خطر انجراف) | رابط عادي؛ نفس مشروع Auth لكن الجلسات مرتبطة بالـorigin وMFA aal2 مفروض؛ SSO غير لازم |
| **حزمة PHP** (SQLite + جلسة PHP) | نعم | `saas_sites.customer_id → saas_customers.user_id` [مقترح] | **غير ذي صلة**: `HUB_SITE` يُفرَّغ و`BACKEND=php`، ولا GitHub | رابط إلى `origin` + كلمة مرور المالك |
| قالب GitHub على Supabase العميل نفسه | [غير مُتحقَّق] هل يوجد عملاء كهؤلاء | hub إن سُجّل | hub مناسب | رابط |
| مواقع tenant-router/storage المستقبلية | لاحقاً | hub (`backend='storage'`) | مناسب | `multitenant-plan.md`: الموزّع غير منشور و`PLATFORM_DOMAIN` placeholder، مكان الاستضافة غير محسوم |

**الربط بحساب البوابة بلا SSO في المرحلة 1 (حزمة PHP):** [مقترح] رابط إلى `origin` (يحدده الخادم من `saas_sites.origin`، لا من العميل) + كلمة مرور المالك التي اختارها العميل في `install.php`. لا تُنقل أي كلمة مرور عبر البوابة. رمز التثبيت يصل للعميل **من داخل البوابة** (تذكرة/رسالة `saas_messages` مرتبطة بالموقع، تظهر لمالكه فقط، وتفضَّل مهلة صلاحية) بدل واتساب؛ وهو بديل أضعف من التوليد في المتصفح لكنه أقوى من القناة غير المصادَق عليها اليوم [مقترح؛ تفاصيل الأمان في الأسئلة المفتوحة].

---

## 4. تصميم الدورة: طلب ← موافقة ← تجهيز ← «مواقعي» ← فتح اللوحة

### 4.1 قرار الملكية (موصى به): عمود واحد على `saas_customers`

**[مقترح]** `saas_customers.user_id uuid unique references auth.users(id)` ← `saas_sites.customer_id` هو **مصدر الحقيقة الوحيد** لملكية المواقع المدارة. السبب: المزوّد يحرّر `customer_id` أصلاً (`saas/app.js:283-298`)، والجدولان مغلقتان بـRLS، ولا حاجة لتوسيع `hub_members` (قيد الـbackend، وتكرار الحقيقة).

| البديل | الإيجابيات | السلبيات | الحكم |
|---|---|---|---|
| **S (الموصى به)**: `saas_customers.user_id` | عمود واحد، يعيد استعمال كل شيء، تحرير المزوّد قائم | مواقع hub/alyssum تبقى عبر `hub_my_sites` (اتحاد في RPC) | اعتماد |
| H: `hub_members.user_id` + `hub_sites.saas_site_id` + backend `php` | توحيد القائمة | يتطلب تغيير قيد `backend`؛ `/link` لا يتحقق من النوع؛ **حقيقتان** (`customer_id` و`hub_members`) | رفض |

الربط بـ`auth.uid()`: يُكتب **داخل RPC** فقط (`user_id = auth.uid()`)، لا من معامل العميل. للمتاجر القائمة: RPC إدارية للمزوّد تربط بالبريد (§4.3).

### 4.2 جدول الحالات (لا قيم `status` جديدة)

«موافَق عليه» = `provisioning`. الحالات المعروضة للعميل مشتقّة من الزوج (حالة الموقع، حالة التذكرة):

| حالة العميل (عرض) | `saas_sites.status` | `saas_tickets.status` | المحرِّك | ملاحظة |
|---|---|---|---|---|
| قيد المراجعة | `requested` | `new` | `portal_request_site` | العميل قابل للإلغاء |
| تم الاستلام | `requested` | `open` | المزوّد يفتح التذكرة | |
| بانتظار معلومات منك | `requested` | `waiting` | المزوّد يطلب إيضاحاً | رسالة عبر `saas_messages` |
| موافَق عليه — قيد التجهيز | `provisioning` | `open` | زر `prov` (قائم) | |
| جاهز | `active` (+ `origin` معبّأ) | `resolved` | زر `activate` (قائم) | ظهور زر «افتح اللوحة» مشروط بـ`origin is not null` |
| مرفوض | `deleted` | `rejected` | زر `reject` (قائم) | |
| ملغى من العميل | `deleted` | `resolved` | `portal_cancel_request` | مسموح فقط في `requested` |
| معلّق / قيد الحذف | `suspended` / `deleting` | — | تدفقات قائمة | |

`activate` اليوم لا يتحقق من الـorigin [مثبت بالكود: `saas/app.js:244`] — **[مقترح]** دفاع في `portal_my_sites` (لا يُرجع رابط فتح عندما `origin` فارغ) بدل تعديل زر المزوّد.

### 4.3 أقل تغييرات مخطط [مقترح، SQL تخطيطي غير منفَّذ]

```sql
-- 1) الملكية والتحقق
alter table saas_customers add column if not exists user_id uuid unique references auth.users(id);
alter table saas_sites     add column if not exists kind text check (kind in ('physical','digital','ask'));  -- اختياري
alter table saas_tickets   add column if not exists user_id uuid;   -- تذاكر موثّقة + فصل سطل المعدل

-- 2) حماية المصدر القائم: saas_submit لا يكتب فوق بريد/هاتف عميل له user_id
--    (تعديل شرط L199-203: ... where id = v_cust and user_id is null)

-- 3) RPCs (SECURITY DEFINER، set search_path = public، revoke from public/anon، grant authenticated)
-- portal_request_site(p_name text, p_sub text, p_kind text, p_mode text)
--    يشترط auth.uid() وبريداً مؤكداً (auth.users.email_confirmed_at)
--    يتحقق من sub (نمط + RESERVED + عدم وجود saas_sites.origin/host) على الخادم
--    يحد: ≤ N طلبات مفتوحة و≤ M/يوم لكل user_id (سطل منفصل عن 120/ساعة العامّ)
--    ينشئ/يجد customer بـuser_id=auth.uid() + saas_sites(status='requested')
--    + saas_tickets(kind='site_create', user_id=auth.uid(), payload.new = نفس بنية admin-stores.js:238)
--    ← أزرار المزوّد (prov/mkcmd/activate/reject) تعمل دون تغيير
-- portal_my_sites() returns table(id, name, status, ticket_status, origin, kind, plan, deadline, source)
--    where customer.user_id = auth.uid()   -- المواقع المدارة
--    union all  hub_my_sites() semantics    -- مواقع GitHub (alyssum وأمثالها)
-- portal_cancel_request(p_site uuid)
--    تحديث مشروط: site.status='requested' and customer.user_id = auth.uid()
-- (اختياري) portal_my_tickets()
-- saas_customer_link_user(p_customer uuid, p_email text)   -- للمزوّد فقط (is_saas_admin)
--    يربط عميلاً قائماً بمستخدم Auth بمطابقة البريد المؤكد (مطالبة المتاجر القائمة)
```

تغييرات hub (اختيارية، تحصين): `member()` في `hub/index.ts:47` بمطابقة `user_id` مع احتياط البريد؛ و`/link` (L69) يرفض غير `github`.

**لا جداول جديدة. لا حالات جديدة. لا نظام Auth ثانٍ.**

### 4.4 ملاءمة الواجهة

- الطلب من البوابة يُنتج `payload.new` مطابقاً لما تنتجه `admin-stores.js:238` فيعمل سطح المزوّد دون تغيير.
- «مواقعي» المحلية تبقى **قائمة مفضّلات** لا سلطة (§8)؛ البوابة تتفوّق عليها عند الاختلاف.

---

## 5. الرحلة الكاملة بعد التصميم (من يفعل ماذا)

| # | الخطوة | المنفّذ | آلي/يدوي | الأثر |
|---|---|---|---|---|
| 1 | يدخل العميل البوابة بحسابه (Auth قائم، بريد مؤكد) | العميل | آلي | `auth.uid()` |
| 2 | يعبّئ طلب متجر (اسم/نطاق/نوع) | العميل | آلي | `portal_request_site` ← موقع `requested` + تذكرة `new` |
| 3 | يرى الحالة «قيد المراجعة» | البوابة | آلي | `portal_my_sites` |
| 4 | يراجع المزوّد التذكرة ويوافق (`prov`) | المزوّد | **يدوي** | `provisioning` |
| 5 | بناء الحزمة (`mkcmd`، رمز التثبيت يظهر في الطرفية) | المزوّد | **يدوي** (مرشّح للأتمتة لاحقاً) | |
| 6 | رفع + DNS | المزوّد | **يدوي** (الاستضافة غير محسومة) | |
| 7 | تسليم رمز التثبيت للعميل (تذكرة داخل البوابة، لا واتساب) | المزوّد | يدوي | مهلة صلاحية مقترحة |
| 8 | يفتح العميل `install.php` ويضع كلمة مرور المالك | العميل | آلي | كلمة المرور لا يراها أحد |
| 9 | المزوّد يضبط `origin` ويضغط `activate` | المزوّد | يدوي (ويوصى بأن يشترط زر `activate` الأصل) | `active` + `resolved` |
| 10 | يظهر الموقع «جاهز» في «مواقعي» تحت حساب العميل | البوابة | آلي | `customer.user_id = uid` |
| 11 | يضغط «افتح اللوحة» ← رابط إلى `origin` (rel="noopener noreferrer") ثم دخول بكلمة المرور | العميل | آلي | بلا SSO |

أتمتة 5-7 (CI يبني ويرفع ويضبط DNS ويعيد الرمز) خارج نطاق هذا التقرير ومحكومة بقرار الاستضافة [غير مُتحقَّق].

---

## 6. الانتقال من البوابة إلى لوحة المتجر

### 6.1 المرحلة 4 — بلا SSO [مقترح]

- الرابط يُبنى من `origin` الذي ترجعه `portal_my_sites` فقط (لا من `localStorage`).
- لا بيانات اعتماد تمر عبر البوابة. المالك يدخل بكلمة مروره (PHP session، CSRF/Strict كما هي).
- تحسين: `live()` يجرّب `/version.json` أيضاً (إصلاح مشترك).
- حدود: كلمة مرور مفقودة = لا استعادة (يحتاج مساراً مستقلاً لاحقاً أو إعادة تثبيت يدوية) [مثبت بالكود: غياب مسار الاستعادة].

### 6.2 المرحلة 5 — رمز لمرة واحدة (تصميم فقط)

بدلاً من الاسترداد من الخادم الذي اقترحته الدراسة (يتطلب سراً مشتركاً لكل متجر وتبعية دائمة للبوابة)، يُوصى بـ**توكين موقَّع يُتحقَّق منه محلياً**:

1. البوابة (دالة طرفية بمفتاح خاص **منفصل عن مفتاح الإصدار**) تُصدر توكين ES256 قصير الأجل (TTL ≤ 60 ث) بالمطالبات: `aud=origin`، `site_id`، `sub=user_id`، `role=owner`، `jti`، `iat/exp`. تصدره فقط بعد التحقق: `customer.user_id = auth.uid()` وحالة `active`.
2. المتجر يتحقق دون اتصال بمفتاح عام مثبّت (ملف مثل `update-key.pem`)، ويفرض `aud` و`site_id` المخزنين في `config.php`، ويرفض `jti` مكرراً (جدول SQLite صغير بمهلة)، ويستدعي `session_regenerate_id` ويسجّل تدقيقاً.
3. التسليم: مسار `sso` جديد في `api/index.php` **مُستثنى من بوابة `X-Requested-With`** (مثل `webhook`، L31). بسبب `SameSite=Strict` يردّ المسار 200 + تنقل JS (لا 302) كي تُضبط الكوكي على تنقل same-site؛ سلوك كل متصفح [غير مُتحقَّق]. احتياط: `postMessage` عبر `window.opener`.
4. المتجر يحتفظ بـTOTP للمالك إن كان مفعّلاً (SSO لا يتخطّى العامل الثاني).
5. **ما يحتاجه `php-edition/api/index.php`:** مسار `sso`، قراءة المفتاح العام و`site_id` من `config.php` (يكتبهما `install.php` أو حزمة البناء)، جدول `sso_jti`، تعديل بوابة CSRF، حد معدل. وبما أن `api/index.php` خارج التحديث عن بُعد، يلزم **حزمة يدوية** للمتاجر القائمة.

**حدود التهديد:** جذر ثقة واحد (مفتاح البوابة الخاص) — اختراقه يفتح كل المتاجر؛ التخفيف: ربط `site_id` لكل متجر + دوران المفتاح + TTL قصير + `jti` وحيد الاستعمال. سرقة التوكين خلال 60 ث تتطلب وصولاً لمتصفح العميل؛ `aud` يمنع إعادة الاستعمال على متجر آخر. لا يصلح لإعادة تعيين كلمة المرور (دور `owner` فقط للدخول).

**متجر أليسوم (Supabase):** لا يحتاج SSO ولا يُنصح به؛ الجلسة مرتبطة بالـorigin وفيها MFA aal2؛ نفس الحساب يكفي وفتحه رابط عادي. أي ربط جلسة بين origins مختلفة على Supabase يتطلب إعدادات Redirect/SMTP [غير مُتحقَّق].

---

## 7. الامتثال لـ CLAUDE.md لأي تعديل في اللوحة

| البند | الإجراء |
|---|---|
| المطوّر/اللوحة للمنصة كلها | `admin-stores.js` و`saas-client.js` مسجّلان أصلاً في `shared-files.json`؛ لا يوضع فيهما شيء خاص بأليسوم؛ رابط البوابة يُحقن عبر `config.js`/التغليف **لا حرفياً** (`_leak_scan` يفشل على "alyssum"، وSCRUB يستبدل النطاق) |
| قسم/أداة جديدة | لا تبويب جديد في المرحلة 1 (تعديل «مواقعي» القائم). إن أُضيف قسم: `data-grp` + `Admin.tab` + أيقونة + `TAB_PERM`/`OWNER_ONLY` + `PHYS` + مقال اسألني + البحث؛ والأدوار مكرّرة في `admin-roles.js` و`staff-admin` و`php-edition/api/index.php` و`roles.sql` (`test-roles.js`) |
| صفحة تُفتح خارج القائمة | تُسجَّل في `TITLES` بـ`admin-pagehead.js` مع زر رجوع؛ لا حاجة اليوم |
| الترجمة الفرنسية | أي نص جديد: `scripts/i18n-fr-miss.json` + `gen-i18n-fr.py` + `admin-help.fr.json` + `AdminI18n.t` للـ`confirm/alert` + `node scripts/check-i18n-new.js`؛ علماً أنه لا يفحص `saas/` ولا `saas-client.js` [مثبت]. هل يلزم FR للوحة المزوّد `saas/`؟ [غير مُتحقَّق] |
| نصوص الواجهة | لا ذكر لـSupabase/PHP/GitHub/مسارات؛ «إضافات» لا «تطبيقات»؛ بلا إيموجي جديدة |
| الأزرار | ليمونية في `admin-lime.css` (أضف المُحدِّد للقوائم الخمس) |
| JS/CSS | `typeof X !== "undefined"` لـ`Admin/CONFIG/API`؛ `String(e.key||"")`؛ لا `#fff`؛ أسطح عائمة بخلفية معتمة |
| المهارات والمساعدة | حدّث `alyssum-saas-platform` ومقال `admin-help.json` وفقرة `platform/docs/changelog.md` |
| قبل الإصدار | `python3 tests/package-audit.py`؛ `VERSION` + `build-admin-pb.py` |
| البوابة نفسها | تكافؤ اللغات الثلاث تحت اختبارات SDP |
| الأمان | لا أسرار في المستودع؛ لا تعديل `orders` الإنتاج؛ هرّب نص الزبون |

---

## 8. العزل: A لا يصل إلى B — نقاط الإنفاذ

| # | المسار | نقطة الإنفاذ | الحالة |
|---|---|---|---|
| 1 | جداول `saas_*` | RLS مغلقة إلا `is_saas_admin` (`schema.sql:97-109`)؛ لا grants للمستخدم العادي | [مثبت] |
| 2 | RPC البوابة | `SECURITY DEFINER` + `auth.uid()` مطلوب + شرط ملكية داخل كل استعلام + `revoke ... from public, anon` | [مقترح] |
| 3 | غياب/ملكية الغير | ردّ `not_found` موحّد (بلا oracle للتمييز بين غير موجود ومملوك لغيرك) | [مقترح] |
| 4 | hub `/gh` | `member()` بـ`user_id` مع احتياط البريد؛ `/link` لـ`github` فقط؛ تذكير: دور `editor` ما زال يكتب `admin.html` و`assets/js/*` (`BLOCKED_PATH` L30) | [مثبت للنقص]/[مقترح للإصلاح] |
| 5 | لوحة المزوّد | تبقى تحت `is_saas_admin()` دون تغيير؛ `platform-admin` يتحقق منه | [مثبت] |
| 6 | «مواقعي» المحلية | قائمة مفضّلات فقط؛ لا سلطة؛ الرابط يأتي من الخادم | [مقترح] |
| 7 | معدلات الإساءة | سطل لكل `user_id` منفصل عن سطل 120/ساعة العام لـ`saas_submit` (وإلا حجب شامل بإغراق واحد) | [مقترح] |
| 8 | تذاكر مدمّرة (`site_delete`، `domain_*`) لمواقع البوابة | وسم «غير موثّق» ما لم تأت من مالك مصادَق (`saas_tickets.user_id`) | [مقترح] |

نقاط ضعف قائمة تُوثَّق ولا تُعالَج هنا: `target_origin` و`origin` قابلان للتزوير في `saas_submit` (L219-222)، و`saas_site_status`/`saas_site_ping` بالـorigin (L616-629)، والكتابة فوق بيانات العميل (L199-203، مقترح إصلاحها).

**الاختبارات المقترحة** (على Beta أولاً، بنمط `platform/supabase/tests/v01-rls-test.sql` عبر `SET LOCAL ROLE` + `request.jwt.claims`): ملف `portal-isolation-test.sql` بمصفوفة A/B: كل RPC تُرجع لـA بياناته فقط؛ B يحاول إلغاء/قراءة موقع A ← `not_found`؛ anon مرفوض؛ `saas_submit` لا يكتب فوق عميل بـ`user_id`؛ تمديد `scripts/test-hub.js` (Deno وهمي) لـ`member()` بالمعرّف. وتبقى فجوة: **جلسة Auth حقيقية** لم تُختبر (V-01 محاكاة) [غير مُتحقَّق].

---

## 9. أسئلة مفتوحة

1. **مكان الاستضافة** ومن يدير DNS/SSL (`multitenant-plan.md`) — يحدد إمكان أتمتة الخطوات 5-7.
2. **تسليم رمز التثبيت**: تذكرة داخل البوابة (أقوى من واتساب) أم رابط توليد من جهة العميل؟ وهل يُضاف انتهاء صلاحية للرمز في `install.php`؟
3. **مطالبة المتاجر القائمة**: بالبريد (`saas_customer_link_user`) أم برمز يظهر في اللوحة؟ وماذا عن عملاء `saas_customers` المنشأين تلقائياً بلا بريد؟
4. هل يوجد عملاء **على قالب GitHub بمشروع Supabase خاص** (لتحديد دور hub الفعلي)؟
5. هل يلزم **FR للوحة المزوّد `saas/`** (خارج `check-i18n-new.js`)؟
6. **SMTP/Redirect URLs** لروابط البريد في Supabase إن اعتُمد SSO لأليسوم (لا يُنصح).
7. سلوك `SameSite=Strict` مع ردّ 200+JS في المتصفحات المستهدفة (يحتاج اختباراً).
8. **استعادة كلمة مرور المالك** في PHP: مسار مستقل مطلوب قبل الاعتماد الجماهيري.
9. هل يُلغى `activate` دون `origin` في لوحة المزوّد أم يكفي دفاع البوابة؟
10. تأثير تعديل `saas_submit` (شرط `user_id is null`) على مسار المتاجر القائمة التي تعتمد على الكتابة فوق البيانات.

---

## 10. ترتيب التنفيذ المقترح

1. (مشترك، صغير) `live()` يجرّب `/version.json`؛ إصلاح `mkcmd` بـ`--ai-token`؛ حقن `SAAS_URL`/`PLATFORM_DOMAIN` في حزمة PHP.
2. ترحيل SQL على Beta: العمودان + تعديل `saas_submit` + RPC الأربع + `saas_customer_link_user` + اختبار العزل.
3. صفحة «مواقعي» في البوابة (قراءة + طلب + إلغاء).
4. ربط المتاجر القائمة وتحصين hub.
5. المرحلة 5 (SSO) بعد قرار الاستضافة وحزمة تحديث يدوية لـ`api/index.php`.
