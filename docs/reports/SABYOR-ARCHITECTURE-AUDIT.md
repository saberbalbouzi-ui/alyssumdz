# تدقيق معماري: فصل SABYOR (المنصة) عن ALYSSUM (المتجر)

**نوع الوثيقة:** تدقيق قراءة فقط. لم يُعدَّل أي شيء في Production أو Cloudflare أو Supabase أو DNS أو SSL.
**التاريخ:** 2026-12-11
**أُعدّ على:** الفرع المحلي `release-naht`، الـcommit `5d61f7a8e`، وهو مبني على `origin/main` عند `549c18f3a`.
**كيف جُمعت الأدلة:**
- الكود: قراءة ملفات المستودع.
- Supabase (المشروع `qvdaiundlkfbmjlummni`): قوائم المشاريع والجداول والدوال والترحيلات، واستعلامات `SELECT` على كتالوج PostgreSQL فقط (`pg_policies` و`information_schema` و`pg_proc` و`storage.buckets`)، وعدّ صفوف `auth.users` وعرض `sub|domain_mode|status|source` لجدول `saas_sites` (صفّان). لم تُقرأ صفوف `orders` ولا بيانات الزبائن.
- Cloudflare: قراءة (GET) عبر الرمز المحقون في الجلسة، وهو **محدود الصلاحيات** (انظر 5).

---

## 0) الخلاصة التنفيذية

1. **المنصة منفصلة جزئياً أصلاً، لا من الصفر.** لها نطاق وموارد خاصة: `alyssumhub.fyi` و`api.alyssumhub.fyi` و`shipping.alyssumhub.fyi`، وثلاثة Workers وقاعدتا D1، وموزّع مستأجرين يخدم الأسماء الفرعية والنطاقات المخصصة. لكنها **تتشارك مشروع Supabase واحداً مع متجر ALYSSUM** (`ALYSSUMDZ`): جداول المنصة `saas_*` بجانب `orders` و`customers` و`ruqya_*` في المخطط `public` نفسه.
2. **نموذج «المشترك» الحالي = نسخة مستقلة من الكود لكل عميل** (مستودع/استضافة PHP + قاعدته)، تتصل بالمنصة بمفاتيح، لا قاعدة مشتركة متعددة المستأجرين. دليل: لا يوجد عمود متجر/مستأجر في `orders`، وسياسات `saas_*` كلها `is_saas_admin()` فقط، ولا سياسة تقرأ `owner_uid`.
3. **التوصية المعمارية (قرار واحد):** اعتماد مسار **«فصل بالنطاق والهوية أولاً، لا بالبيانات»**: SABYOR علامة ونطاقات (`sabyor.com`، `app.`، `api.`) فوق **المنصة القائمة نفسها** بلا إعادة بناء، وتبقى ALYSSUM نشراً مستقلاً بنطاقها وبياناتها، تُسجَّل في سجل المنصة (`saas_sites`) كأول موقع كما هي مسجَّلة اليوم. فصل مشروع Supabase عن المتجر **لا يُنفَّذ الآن**، ويُدرس لاحقاً بعد إثبات الحاجة (انظر 8 و10).
4. **أكبر خطر ليس تقنياً بل تشغيلي:** المنصة والمتجر يتشاركان قاعدة بيانات وإدارة وجلسات؛ أي فصل يمسّ المصادقة (`admins` و`is_admin()`) والطلبات ويحتاج نافذة صيانة وخطة تراجع.

> ما لم يُتحقق منه مدوَّن في كل قسم بعلامة **[غير مؤكَّد]** ويُجمَع في 11.

---

## 1) ملخص البنية الحالية

| الطبقة | ما هي | الدليل |
|---|---|---|
| متجر ALYSSUM | موقع ثابت (GitHub Pages على `alyssumdz.com`) + لوحة `admin.html` + Supabase | `index.html`، `assets/js/app.js`، `admin.html` |
| لوحة الإدارة | نفس الكود يصل كل العملاء عبر سجل `shared-files.json` | `shared-files.json`: 478 ملفاً مشتركاً، 3 `owner_only`، 4 `local` |
| قاعدة البيانات | مشروع Supabase واحد `ALYSSUMDZ`، 42 جدولاً في `public`، كلها RLS مفعّل | 4.1 |
| API المنصة | Worker + D1، وحدات `pf_*` و`cm_*` و`wl_*` | `platform/api/src`، `platform/api/ARCHITECTURE.md` |
| بوابة الشحن | Worker + D1 مستقل | `platform/gateway/src`، `gw_tenants` |
| موزّع المستأجرين | Worker يحلّ الاسم الفرعي أو النطاق إلى موقع | `platform/worker/tenant-router.js` |
| صفحة SDP | مولّد ثابت يُنتج `lp/saber-digital-pro/` (127 ملفاً) على مسار فرعي من `alyssumdz.com` | `scripts/saber-digital-pro/` |
| نسخة الاستضافة | PHP + MySQL بديلة للعملاء | `platform/php-edition/` |

---

## 2) خريطة النطاقات

| النطاق | الحالة | الدليل |
|---|---|---|
| `alyssumdz.com` | منطقة Cloudflare نشطة (Free). متجر ALYSSUM + لوحته + **صفحة SDP تحت `/lp/saber-digital-pro/`** | REST: zone `25596d1a…`، `sdp/config.py` `BASE` |
| `alyssumhub.fyi` | منطقة Cloudflare نشطة (Free). نطاق المنصة: `api.` و`shipping.` والأسماء الفرعية للمشتركين | `platform/env/environments.json`، `wrangler.toml` `PLATFORM_DOMAIN` |
| `sabyor.com` | **مسجَّل لطرف آخر منذ 2003** وفق ما ظهر في فحص DNS (إرشادي). غير متاح كعلامة | فحص DNS-over-HTTPS هذه الجلسة |
| `sabyor.io` وغيره | يبدو حراً (DNS فقط، **ليس حجزاً**). **[غير مؤكَّد]** | فحص DNS |

> تنبيه حاسم: الهيكل المستهدف في الطلب يفترض `sabyor.com`. اسم العلامة المعتمد من صاحب المتجر هو **Sabyor** (وليس `sabyr`)؛ لم أتحقق من توفر `sabyor.com` على سجل نطاقات حقيقي في هذا التدقيق. يجب فحصه قبل أي قرار (انظر 10).

---

## 3) خريطة GitHub والكود

| المجال | الملفات/الوظائف الفعلية |
|---|---|
| صفحة SABER DIGITAL PRO | مولّد `scripts/saber-digital-pro/build.py` + حزمة `sdp/` (`config.py`، `components.py`، `account.py`، `sites.py`)، المحتوى `content/{ar,fr,en,account}.json`، المخرجات `lp/saber-digital-pro/**`، `build.py --check` يتحقق من المطابقة |
| لوحة الإدارة | `admin.html` + `assets/js/admin-*.js` + `assets/css/admin-*.css`؛ **مجمَّدة** بقرار صاحب المتجر (`PANEL_FREEZE`، `.github/workflows/panel-freeze.yml`، يمرّر `[panel-ok]`) |
| المصادقة والجلسات | Supabase Auth + جدول `admins` + دالة `is_admin()` (تشترط `_aal_ok()` أي MFA) + `has_perm()` للموظفين (`staff`) + `staff-admin` Edge Function؛ بديل PHP في `platform/php-edition/api/index.php`؛ واجهة `assets/js/admin-roles.js` |
| إنشاء المواقع والمشتركين | جداول `saas_customers`/`saas_sites`/`saas_tickets`؛ `hub` Edge Function + `hub_sites`/`hub_members`؛ `platform-admin`؛ واجهة `assets/js/admin-stores.js` (`domState()` يفحص DNS) |
| المطوّر/القوالب/الإضافات | `scripts/pagebuilder*.js`، `assets/pages/**` (قوالب)، `admin-addons.js`/`admin-appstore.js`/`admin-nav.js` (`APPS`) |
| الطلبات والمنتجات والمخزون | `assets/js/app.js` + جدول `orders` + نموذج الطلب (`order-embed`)؛ المخزون في `admin_kv`/لوحة التاجر (`ARCHITECTURE.md` الثغرة 4: «المخزون: مصدره لوحة التاجر») |
| شركات التوصيل | Edge Functions: `ship-gateway`، `ship-admin`، `carrier-relay`، `carrier-webhook`، `yalidine-webhook`، `zr-webhook`، `dhd-webhook`، `courier`؛ ومستقلاً `platform/gateway/` |
| تحديد المستأجر | `saas_site_by_host(p_host, p_sub)` (SQL) من موزّع المستأجرين؛ مفاتيح `pk_*` ← `pf_tenants` في API المنصة؛ `gw_tenants` في البوابة. **لا تحديد مستأجر في `orders`** (4.3) |
| روابط نطاق ALYSSUM في الكود | `platform/env/environments.json` (`app_host`) ومنه `env-registry.js` في `api` و`gateway`؛ `platform/sql/schema.sql` و`platform/supabase/apply-pending.sql` (بذرة `saas_sites` بأصل `https://alyssumdz.com`)؛ `platform/functions/saas-notify/index.ts` (`MAIL_FROM`)؛ `sdp/config.py` (`BASE`)؛ ~35 صفحة منتج وبيانات `assets/data/*.json`؛ `scripts/saber-digital-pro/sdp/config.py` `API_URL` يشير إلى مشروع Supabase نفسه |

---

## 4) خريطة Supabase

### 4.1 المشروع
- `ALYSSUMDZ` (`qvdaiundlkfbmjlummni`، eu-west-1، Postgres 17، نشط). هو مشروع متجر ALYSSUM **وهو نفسه** مشروع المنصة (الدليل: جداول `saas_*` في `public`، و`sdp/config.py`، و`SUPABASE_URL` في `wrangler.toml`).
- مشروع آخر `imaginia-staging` (`aikkxoghyuvbnmyurbcm`) غير نشط، **ليس من ALYSSUM** (منتج مختلف). لا يُلمس ولا يُحتسب.

### 4.2 الجداول (42 في `public`، RLS مفعّل على الكل)
- **متجر ALYSSUM:** `orders` (295 صفاً)، `customers`، `customer_sessions`، `customer_fails`، `track_fails`، `promo_codes`، `promo_fails`، `visits`، `presence`، `agent_questions`، `admin_kv` (46)، `audit_log` (3063)، `admins` (1)، `staff` (0)، `pixabay_cache`، `rate_hits`.
- **المنصة (`saas_*`):** `saas_customers` (1)، `saas_sites` (2)، `saas_tickets` (5)، `saas_messages`، `saas_settings`، `saas_plans`، `saas_ai_usage`، `saas_outbox`، `saas_admins`، `saas_carrier_fixes`.
- **المحور:** `hub_sites` (1)، `hub_members` (1)، `hub_secrets` (1).
- **أنشطة أخرى على القاعدة نفسها:** `ruqya_*` (حجوزات الرقية، 1934 حجزاً)، `expert_*`/`experts_profiles`، `owner_inbox*`.
- مخطط نسخة احتياطية `portal_bk_20261209` موجود (نسخ احتياطية لجداول `saas_*`).

### 4.3 العزل والمستأجرون (النتيجة الحاسمة)
- `orders`: الأعمدة `id, created_at, name, phone, wilaya, commune, dtype, desk, items, items_text, subtotal, fee, total, coupon, discount, extra, status, note, source, customer_id, ip_hash, ship_raw, ship_at`. **لا `site_id` ولا `tenant_id` ولا `store_id`.** حقل `source` وصفي للمصدر لا للمستأجر **[اعتمدتُ اسم العمود فقط، لم أقرأ قيمه]**.
- سياسات `orders`: 8 سياسات كلها على `is_admin()` أو `has_perm('orders…')`؛ لا سياسة بحسب مستأجر.
- سياسات `saas_customers` و`saas_sites` و`saas_tickets`: سياسة واحدة لكل جدول `ALL … is_saas_admin()`. أي أن **المشترك العادي لا يقرأ أي شيء من هذه الجداول مباشرة**.
- `saas_customers.owner_uid` و`saas_tickets.opened_by` موجودان فعلاً (ترحيل `portal_core_v1` بتاريخ 2026-12-09 مطبَّق على الحي، **لم أطبّقه أنا**)، لكن **لا سياسة تستعملهما** في الكتالوج الحالي؛ الوصول المحتمل عبر دوال RPC **[غير مؤكَّد: لم أفحص تعريف دوال البوابة]**.
- `saas_site_by_host`: `SECURITY DEFINER`، تحلّ المضيف إلى `status/source/name` بشرط `domain_status in ('dns_ready','connected')` للنطاقات المخصصة، وتقبل `p_sub` للاسم الفرعي.
- **الحكم:** البنية **لا تدعم multi-tenancy بيانات** داخل مشروع Supabase واحد لـ`orders` والمتجر. التعدد قائم على مستوى **السجل** (`saas_sites`) والـAPI (`pf_tenants`)، لا عزل صفوف.

### 4.4 المصادقة
- `auth.users`: مستخدم واحد، المزوّد `email` فقط (لا Google/Apple فعّلياً).
- المدير `admins`: بريد في جدول؛ `is_admin()` تفحص البريد من JWT مع `_aal_ok()`. مدير المنصة `saas_admins` و`is_saas_admin()` **بلا فحص MFA** (على عكس `is_admin()`) **[ملاحظة تشغيلية]**.
- المشترك: لا حساب Auth مرتبط بعد إلا عبر `owner_uid` الجديد.

### 4.5 Edge Functions المنشورة (21)
`yalidine-webhook`، `page-fetch`، `ai-video`، `rapid-worker`، `zr-webhook`، `platform-admin`، `pixabay-proxy`، `carrier-relay`، `bg-remove`، `courier`، `ecom-webhook`، `ai`، `hub`، `ship-admin`، `staff-admin`، `dhd-webhook`، `ship-gateway`، `platform-proxy`، `carrier-webhook`، `saas-notify`، وغيرها.
- **غير منشورة رغم وجودها في المستودع:** `domains` (ربط النطاقات المخصصة عبر Cloudflare for SaaS) — أي أن **ربط نطاقات العملاء الخاصة غير مفعَّل حياً**.
- `verify_jwt=false` على معظمها (الدوال تتحقق بنفسها) **[لم أراجع كل دالة]**.

### 4.6 Storage
- حاوية واحدة `tenants` (عامة، **0 ملف**). أي أن مصدر `sb:<id>` في موزّع المستأجرين **غير مستعمل فعلياً**.

### 4.7 تنبيهات الأمان (`get_advisors`، قراءة)
- 40 دالة `SECURITY DEFINER` قابلة للتنفيذ من `anon`، و89 من `authenticated`.
- `function_search_path_mutable`: 20.
- `auth_leaked_password_protection` معطّلة.
- `rls_enabled_no_policy` (INFO): 20، بينها جداول المخطط الاحتياطي و`public.admins`.
- هذه ملاحظات قائمة قبل أي فصل، ولا تُعالَج في هذا التدقيق.

---

## 5) خريطة Cloudflare

الحساب `1dffae72b40ca6558da19b84eff8c864`.

| المورد | الاسم | الوظيفة | الارتباط | إعادة الاستعمال لـSABYOR |
|---|---|---|---|---|
| Zone | `alyssumdz.com` (`25596d1a…`) | متجر ALYSSUM + لوحته + صفحة SDP | ALYSSUM | **لا** يُغيَّر؛ يبقى للمتجر |
| Zone | `alyssumhub.fyi` (`2c1b59d3…`) | نطاق المنصة (`api.`، `shipping.`، أسماء فرعية) | **المنصة** | **نعم** كأساس، أو يُنسخ نمطه إلى نطاق SABYOR |
| Worker | `alyssum-platform-api` | API المنصة (D1 + أسرار) | المنصة | نعم (إعادة تسمية/مسار جديد دون نشر جديد) |
| Worker | `alyssum-shipping-gateway` | بوابة الشحن (D1 + ربط خدمة بـAPI المنصة) | المنصة | نعم |
| Worker | `alyssum-tenant-router` | حلّ الاسم الفرعي/النطاق المخصص ← موقع | المنصة | نعم؛ `PLATFORM_DOMAIN` يقبل عدة نطاقات بفواصل ← **يدعم الانتقال بلا انقطاع** (تعليق الكود) |
| D1 | `alyssum-platform-api` (`f13c16d3…`، ~47.6 MB) | بيانات API | المنصة | نعم |
| D1 | `alyssum-shipping-gateway` (`c39686ff…`، ~152 KB) | بيانات البوابة | المنصة | نعم |
| Workers.dev | معطَّل للثلاثة | — | — | — |
| KV / R2 / Pages | لم يُتحقق | — | — | **[غير مؤكَّد]** |
| DNS Records / Routes / Custom Domains / SSL-TLS | لم يُتحقق | — | — | **[غير مؤكَّد]** |

**حدود التدقيق (الصلاحيات):** الرمز المحقون رفض (Authentication error / No access) كل من: سجلات DNS، Pages، KV، R2، مسارات Worker في المنطقة، إعدادات SSL/TLS، Custom Hostnames. وأداة Cloudflare MCP كانت مرتبطة بحساب فارغ (0 Workers/D1/KV) فلم تُعتمد. لذلك **جدول DNS والمسارات والشهادات غير موثَّق هنا** ويلزم تدقيق بصلاحية قراءة إضافية (انظر 10).
**ملاحظة:** `wrangler.toml` لموزّع المستأجرين يُبقي `routes` معلَّقة (تعليق) ← لا يمكن الجزم من المستودع بأن المسار `*/*` على `alyssumhub.fyi` مفعّل حياً.

---

## 6) مقارنة الوضع الحالي بالبنية المستهدفة

| العنصر المستهدف | الموجود اليوم | الفجوة |
|---|---|---|
| `sabyor.com` الموقع الرسمي | صفحة SDP على `alyssumdz.com/lp/saber-digital-pro/` + اسم Sabyor مطبَّق على الصفحة (غير منشور) | نطاق جديد + قرار توفر النطاق + إعادة توجيه من المسار القديم |
| `app.sabyor.com` دخول المشتركين | صفحات الحساب داخل مولّد SDP (`account.py`) وتعتمد Supabase Auth للمشروع نفسه | نطاق جديد فقط إن بقيت الخلفية؛ ولا حاجة لنظام Auth جديد |
| `admin.sabyor.com` | لوحة واحدة على `alyssumdz.com/admin` مشتركة | **قرار:** هل يلزم نطاق مستقل؟ اللوحة مجمَّدة، ونقلها لنطاق يعني تعديل `CONFIG`/الأصل |
| `api.sabyor.com` | `api.alyssumhub.fyi` | سجل DNS ونقطة Worker جديدة فقط (إعداد، لا كود) |
| `*.sabyor.com` | `*.alyssumhub.fyi` عبر `tenant-router` | إضافة `sabyor.com` إلى `PLATFORM_DOMAIN` (بفواصل) + مسار Worker على المنطقة الجديدة |
| نطاقات العملاء | `domains` Edge Function جاهزة في المستودع | **غير منشورة**؛ تحتاج Cloudflare for SaaS وتفعيل `Fallback Origin` وأسرار |
| `alyssumdz.com` مستقل | ما زالت تحمل صفحة SDP وتشارك قاعدة المنصة | فصل صفحة SDP عن مسار `alyssumdz.com`، وفصل بيانات المنصة لاحقاً |

---

## 7) الإجابة عن الأسئلة السبعة (بالأدلة)

1. **هل يعمل SABYOR على نطاق مستقل بإعادة استعمال الكود؟** نعم من حيث الكود: المولّد يقبل `SDP_BASE` (`sdp/config.py`) فيُنتج الصفحة لأي أصل، وتحقّقتُ سابقاً (في أعمال هذه الجلسة) أن مخرجات `SDP_BASE` مخصّصة سليمة. **[غير مؤكَّد]** لم أنشر ولم أختبر على نطاق حي.
2. **هل تتحول لوحة الإدارة الحالية إلى لوحة SABYOR بلا لوحة جديدة؟** نعم، فهي أصلاً مشتركة لكل العملاء (`shared-files.json`) وقابلة لتبديل الهوية عبر `CONFIG`/`store.json`. لكن **مجمَّدة**؛ أي تعديل يحتاج إذناً صريحاً. ولوحة «المنصة» (مالك فقط) موجودة (`CONFIG.SELLER`، `owner_only`).
3. **هل تكون ALYSSUM أول متجر ضمن المنظومة بهويتها ونطاقها؟** نعم، وهي مسجَّلة فعلاً كموقع في `saas_sites` (البذرة في `platform/sql/schema.sql`). الصف الحي الأول: `sub=demo`، `source=gh:saberbalbouzi-ui/alyssumdz`.
4. **هل النطاقات الفرعية تلقائية؟** **جزئياً.** `tenant-router` + `saas_site_by_host(p_sub)` يخدمان `sub.<PLATFORM_DOMAIN>` تلقائياً، لكن **سجلّ الأسماء الفرعية يُنشأ يدوياً** كصفّ في `saas_sites` (عمود `sub`)، ولا يوجد تجهيز آلي كامل. والـDNS لـ`*.` يحتاج سجل wildcard **[غير مؤكَّد حياً]**.
5. **هل تُربط نطاقات العملاء الخاصة؟** بالتصميم نعم (`platform/functions/domains/index.ts`: `add/status/remove/fallback` عبر Custom Hostnames) لكنها **غير منشورة حياً** (غائبة عن قائمة الدوال) وتتطلب Cloudflare for SaaS وأسرار `CF_API_TOKEN` و`CF_ZONE_ID` و`FALLBACK_ORIGIN`. حالياً يستطيع العميل فحص DNS (`domState()`)، لا ربطاً آلياً.
6. **ما الذي يُفصل وما الذي يُشارك؟**
   - يُفصل (على الأقل عن نطاق ALYSSUM): صفحة SDP، ونطاقات المنصة، وبريد المنصة (`MAIL_FROM` الحالي بنطاق ALYSSUM).
   - يُشارك مؤقتاً: مشروع Supabase، موزّع المستأجرين، الـWorkers، اللوحة.
   - يُفصل **لاحقاً وبشرط**: بيانات المنصة (`saas_*`, `hub_*`) عن بيانات المتجر (`orders`, `customers`).
   - لا يُفصل أبداً بلا خطة: `admins`/`is_admin()` (يكسر تسجيل دخول المالك).
7. **المخاطر:** انظر 8.

---

## 8) الفجوات والمخاطر

| # | الخطر | الأثر | الدليل |
|---|---|---|---|
| R1 | قاعدة واحدة لمتجر ALYSSUM والمنصة | أي ترحيل أو خلل في `saas_*` يمسّ المتجر؛ ونسخ احتياطي واحد | 4.1–4.2 |
| R2 | `orders` بلا مستأجر | لا يمكن ضمّ متجر ثانٍ إلى القاعدة نفسها بعزل صفوف دون ترحيل جوهري | 4.3 |
| R3 | `is_saas_admin()` بلا MFA، `is_admin()` بالـMFA | تباين صلاحيات مدير المنصة | 4.4 |
| R4 | 40 دالة `SECURITY DEFINER` تنفّذها `anon` | سطح هجوم قائم مستقل عن الفصل | 4.7 |
| R5 | `domains` غير منشورة | وعد «نطاقك الخاص» غير قابل للتنفيذ حالياً | 4.5 |
| R6 | بريد الإشعارات بنطاق ALYSSUM | هوية علامة SABYOR غير متسقة | `saas-notify` |
| R7 | لوحة مجمَّدة | أي عمل في الواجهة يحتاج رفع التجميد | `PANEL_FREEZE` |
| R8 | ترحيل `portal_core_v1` طُبِّق حياً خارج هذا التدقيق | الحالة الحية قد تتقدم على المستودع (فرع الدراسة السابق) | list_migrations |
| R9 | صلاحيات Cloudflare ناقصة للتدقيق | DNS/المسارات/SSL غير موثَّقة | 5 |
| R10 | توفر `sabyor.com` غير معروف | العلامة قد لا تملك `.com` | 2 |

---

## 9) خطة فصل مرحلية مقترحة (لم تُنفَّذ)

- **المرحلة 0 — استكمال الأدلة (قراءة فقط):** صلاحية قراءة إضافية لرمز Cloudflare (DNS، Routes، SSL، KV، R2، Pages) وتدقيق دوال بوابة المشتركين الحية؛ فحص النطاق عند مسجِّل حقيقي.
- **المرحلة 1 — الهوية دون بنية:** نشر صفحة Sabyor على مسارها الحالي، ثم نطاق العلامة مع إعادة توجيه 301 من `alyssumdz.com/lp/saber-digital-pro/`. بلا مساس بقواعد البيانات.
- **المرحلة 2 — نطاقات المنصة:** إضافة نطاق SABYOR إلى `PLATFORM_DOMAIN` (قيمة بفواصل) ومسار Worker على المنطقة الجديدة، و`api.` كاسم إضافي. لا نقل بيانات.
- **المرحلة 3 — النطاقات المخصصة:** نشر `domains` بعد تفعيل Cloudflare for SaaS في بيئة تجريبية.
- **المرحلة 4 — بريد المنصة:** نطاق مرسِل خاص بالعلامة (SPF/DKIM).
- **المرحلة 5 (مشروطة) — فصل البيانات:** مشروع Supabase مستقل للمنصة (`saas_*`, `hub_*`) مع ترحيل مخطّط ونافذة صيانة، **فقط إن ثبتت الحاجة** بعد R1.

---

## 10) قرارات تحتاج موافقة قبل أي تنفيذ

1. هل الاسم النهائي **Sabyor** وهل `sabyor.com` متاح أو يُعتمد نطاق بديل (`.io`/`.app`)؟
2. هل صفحة SDP تغادر `alyssumdz.com` فوراً أم تبقى مع إعادة توجيه؟
3. هل يُرفَع تجميد اللوحة لتغييرات الهوية (إن لزم)؟
4. هل تُنشر `domains` وتُفعَّل Cloudflare for SaaS؟
5. هل يُفصل مشروع Supabase للمنصة؟ (توصيتي: لا، حتى إثبات الحاجة.)
6. تفويض رمز Cloudflare بصلاحيات قراءة إضافية لاستكمال التدقيق.
7. توحيد MFA لمدير المنصة (R3).

## 11) ما لم يُتحقق منه

- سجلات DNS، مسارات Workers الحية، شهادات/SSL، KV، R2، Pages (صلاحيات).
- دوال RPC لبوابة المشتركين على Supabase الحي وتعريفاتها.
- قيم عمود `orders.source`.
- توفر `sabyor.com` فعلياً.
- أي سلوك حي بعد النشر.

## 12) ما نُفِّذ في هذا التدقيق

ملف التقرير هذا فقط. لا تعديل على Production أو Cloudflare أو Supabase أو DNS/SSL. لم يُنشأ مستودع ولا مورد.
