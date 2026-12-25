# S0 — جرد الفصل: Sabyor (المنصة) عن ALYSSUM (موقع)

**الحالة:** منجَز (جرد قراءة فقط). التاريخ: 2026-12-25 (UTC). الفرع: `claude/vigilant-ramanujan-ln566c`.
**الحدود المنفَّذة:** لا INSERT/UPDATE/DELETE ولا DDL ولا تغيير صلاحيات؛ لا إنشاء/حذف/تعديل موارد؛ لا Secrets ولا قيم مفاتيح في هذا التقرير (أسماء الأسرار فقط)؛ لا بيانات شخصية (إحصاءات وصفية فقط)؛ لا دمج ولا نشر. لم تبدأ S1.
**يكمل:** [`FULL-SEPARATION-PLAN.md`](FULL-SEPARATION-PLAN.md) (الذي صُحِّح فيه بند الاستضافة بعد هذا الجرد).

## 0) طريقة الجرد وحدودها
| المصدر | ما قرأتُه | ما لم أستطع قراءته (غير متحقَّق) |
|---|---|---|
| Cloudflare (GET فقط) | المناطق، DNS، Workers (إعدادات وربط، بلا قيم)، المسارات، مشاريع Pages وتهيئتها ونشراتها، D1، الأسماء المخصصة، تحليلات Workers (7 أيام) | تحليلات المناطق بحسب المضيف (لا صلاحية)، R2، إعدادات SSL غير `full`، الرموز نفسها |
| Supabase (SELECT/كتالوج فقط) | الجداول، المفاتيح الأجنبية، RLS والسياسات والصلاحيات، الدوال وتبعياتها، التراخيص، Realtime، Storage، Auth (إعدادات غير سرية)، قائمة دوال Edge، سجلات 24 ساعة | سجلات أقدم من 24 ساعة (حدّ الأداة)، مصدر الدوال `ai` و`saas-notify` و`rapid-worker` (غير موجود في المستودع)، أسرار الدوال |
| GitHub | سير العمل، الأحداث، تشغيلات CI، `shared-files.json`، الكود | قائمة أسرار المستودع ومتغيراته والـwebhooks وتهيئة Pages (الوسيط يمنع المسار 403) — اكتفيتُ بأسماء الأسرار الظاهرة في ملفات workflows |
| الكود | `grep` لكل استدعاء دالة Edge/Worker/RPC في المتجر واللوحة وSabyor والحزمة | استدعاءات تُبنى ديناميكياً بأسماء مركّبة |

**قاعدة التصنيف:** مستخدم فعلياً = دليل تشغيل (سجل/تحليلات) أو استدعاء مباشر في كود حي؛ قديم = بديل أحدث موثَّق وحركة ضعيفة؛ غير مستخدم = لا استدعاء ولا نشر حديث؛ غير متحقَّق = لا أستطيع إثبات أي من ذلك.

## 1) خريطة الأنظمة والموارد

```
                         GitHub: saberbalbouzi-ui/alyssumdz  (مستودع عام واحد، فرع main)
        ┌──────────────────────────┬─────────────────────────────────────────┐
        │ GitHub Pages             │ Cloudflare Pages «sabyor-site» (Git)     │
        │ alyssumdz.com (CNAME)    │ build: make-package.py ← scripts/sabyor  │
        │ المتجر + admin.html      │ sabyor.com + www  (production = main)    │
        └────────────┬─────────────┘                    │ preview: none (لا بناء) │
                     │                                   ▼
   ┌─────────────────┴────────────┐              Worker sabyor-router (*.sabyor.com)
   │ المتجر/اللوحة → Supabase      │                       │ RPC: tenancy_route / saas_site_*
   │ (REST rpc + Edge Functions)   │                       ▼
   └─────────────────┬────────────┘        ┌───────── Supabase qvdaiundlk… (مشروع واحد) ─────────┐
                     │                      │ Auth واحد (مستخدم 1) · 60 جدولاً · 22 دالة Edge      │
   Workers (حساب CF واحد):                  │ saas_* (13) + expert_* (5) + scout_tenants  = Sabyor  │
   alyssum-platform-api (D1)  ◄── store     │ orders/ruqya_*/customers/…   (42)         = ALYSSUM  │
   alyssum-shipping-gateway (D1) ◄── panel  │ hub_* (3)                                  = غير محسوم │
   alyssum-tenant-router  (قديم)            └──────────────────────────────────────────────────────┘
```

## 2) جدول الملكية والاستعمال (مع الدليل)

### 2.1 Cloudflare
| المورد | المالك | الحالة | الدليل |
|---|---|---|---|
| منطقة `sabyor.com` | Sabyor | مستخدم | تخدم الموقع والموزّع؛ SSL=full (ليس strict) |
| منطقة `alyssumdz.com` | ALYSSUM | مستخدم | A إلى GitHub Pages، CNAME `www`→github.io، MX وSPF لـHostinger، DKIM لـResend؛ لا Workers ولا Routes فيها |
| منطقة `alyssumhub.fyi` | منصة (تطوير) | مستخدم قليلاً | مسارات: `*/*`→`alyssum-tenant-router`، `shipping.`→gateway، `api.`→platform-api؛ AAAA `*` و`service.` (وكلاء) |
| Pages `sabyor-site` | Sabyor (مبني من مستودع ALYSSUM) | **مستخدم — الإنتاج لـsabyor.com** | مربوط بـ`alyssumdz` (main)، أمر البناء `python3 scripts/sabyor/deploy/make-package.py && verify-package.py`، نشرات إنتاج متكررة مع كل دمج في main (آخرها 2026-12-24 من «تحديث المنتجات/الأقسام عبر لوحة التحكم» و«تحديث SEO تلقائي»)، و**نشرات preview لكل دفعة على أي فرع** (رأيتُ نشرتي هذه الجلسة) |
| Pages `sabyor` | Sabyor | **قديم/غير مستخدم** | بلا مستودع ولا دومين مخصص (`sabyor.pages.dev` فقط)، 3 نشرات يدوية (12–13 ديسمبر)، الدومين الإنتاجي في `sabyor-site`. وثيقة النشر `deploy/README.md` ما زالت تسمّيه الهدف (انحراف توثيقي). حركته غير متحقَّقة (لا تحليلات) |
| Worker `sabyor-router` | Sabyor | **مستخدم** | 894 طلباً/7 أيام، 0 أخطاء؛ مسار `*.sabyor.com/*`؛ سجلات Supabase 24س: استدعاءات `tenancy_route` و`saas_site_by_host` و`saas_site_status` |
| Worker `alyssum-tenant-router` | منصة (نسخة أقدم من الموزّع) | **قديم، حركة ضعيفة** | 143 طلباً/7 أيام؛ آخر تعديل 2026-10-10؛ مسار `*/*` على `alyssumhub.fyi`؛ `PLATFORM_DOMAIN=alyssumhub.fyi`؛ حلّ محلّه `sabyor-router`. هو أيضاً «الأصل الاحتياطي» (`service.alyssumhub.fyi`) للأسماء المخصصة؛ اسم مخصص واحد أُنشئ يوماً (`test.alyssumdz.com`) حالته `deleted` (انتهت مهلة التحقق) |
| Worker `alyssum-platform-api` + D1 | مشترك (واجهة المتجر + اللوحة + Sabyor) | **مستخدم** | 20,392 طلباً/7 أيام (≈10,080 منها نبضات cron كل دقيقة)؛ مستهلكوه: صفحات المتجر (`app.js`, `abandoned-cart.js`, `tryon-shopper.js`, `platform-order.js`, `digital-checkout.js` عبر `PLATFORM_URL` ومفاتيح عامة)، اللوحة عبر دالة `platform-proxy` (10 مراجع)، Sabyor عبر `platform-admin` و`scout-proxy` (و`sabyor-apps-proxy` غير المنشورة) |
| Worker `alyssum-shipping-gateway` + D1 | ALYSSUM أساساً (لوحة المتجر) + إدارة المنصة | **مستخدم** | 10,267 طلباً/7 أيام (≈10,080 cron)؛ ربط خدمة بـ`platform-api`؛ مستهلكوه: `ship-gateway` (اللوحة) و`ship-admin` (مدير المنصة) |
| D1: `alyssum-platform-api`، `alyssum-shipping-gateway` | كما أعلاه | مستخدمان | ربط `DB` في الـWorkerين |
| KV / R2 | — | KV: لا شيء؛ R2: **غير متحقَّق** | استعلام KV فارغ؛ R2 رفض |
| DNS «ملحقات» | ALYSSUM | قديمة/خارج النطاق | `roqat.alyssumdz.com`→Vercel، `test.alyssumdz.com` (عنوانا IP)، `ftp.`: **غير متحقَّق** من استعمالها ولا تخص Sabyor |

### 2.2 GitHub (مستودع واحد عام، 463MB)
| المورد | المالك | الحالة | الدليل |
|---|---|---|---|
| استضافة `alyssumdz.com` | ALYSSUM | **مستخدمة** | ملف `CNAME`، سجلات A لـGitHub Pages، تشغيل «pages build and deployment» (5 مرات في آخر 100 تشغيل). تحقّقتُ أن الاستضافة ليست على Cloudflare Pages (صُحِّح ذلك في الخطة) |
| `tests.yml` | مشترك | مستخدم | 39 تشغيلاً؛ يغطي الموزّع، الويب، الحزمة، اللوحة، الشحن… |
| `sabyor-pages.yml` | Sabyor | **فارغ (تصحيح S1-a)** | الملف اليوم مشغّل `workflow_dispatch` بلا `jobs` (أُزيلت مهمته بسياسة W1)؛ التشغيلات الـ39 تاريخية. بناء sabyor.com يتم داخل Cloudflare Pages؛ انظر `S1A-…md` §8 |
| `publish-site.yml` | Sabyor (نشر موقع عميل من تذكرة) | يدوي | يستعمل `SUPABASE_SERVICE_KEY`؛ `workflow_dispatch` فقط |
| `backup.yml` | ALYSSUM | **مستخدم — تغطية ضيقة** | أسبوعي؛ يصدّر **جدولي `orders` و`admin_kv` فقط**، يشفّر، احتفاظ 30 يوماً؛ لا `saas_*` ولا `ruqya_*` ولا `customers` |
| `social-publish.yml` | ALYSSUM | مستخدم | كل 15 دقيقة (9 تشغيلات)؛ أسرار META_* |
| `keepalive.yml` (Supabase) | مشترك | مستخدم | كل 3 أيام |
| `seo.yml` | ALYSSUM (يعمل على أصول المتجر) | مستخدم | يُودِع «تحديث SEO تلقائي» في main → يُعيد بناء sabyor.com |
| `panel-freeze`, `platform-ci`, `release`, `clone-page`, `speed-test`, `website-ci`, `smart-selection-*`, `sdp-xbrowser` | لوحة/منصة/أدوات | بعضها يدوي | تصنيفها بالاسم والمحتوى؛ لم أتتبع كل واحد |
| أسرار المستودع | — | **أسماء من الـworkflows فقط** | `SUPABASE_SERVICE_KEY` (backup+publish-site)، `BACKUP_PASSPHRASE`، `META_PAGE_TOKEN/META_PAGE_ID/META_IG_ID`؛ قائمة الأسرار الفعلية **غير متحقَّقة** (403) |

### 2.3 Supabase (مشروع واحد)
**الجداول (60):**
| المجموعة | الجداول | المالك | حجم/دليل |
|---|---|---|---|
| منصة (13) | `saas_admins/ai_usage/carrier_fixes/customers/messages/outbox/plans/service_orders/settings/site_events/site_labels/sites/tickets` | Sabyor | عملاء 1، مواقع 2، تذاكر 5 (إحصاءات) |
| شبكة الخبراء (5) | `expert_categories/contacts/reports/reviews`, `experts_profiles` | Sabyor | مفاتيح أجنبية نحو `saas_sites` |
| منصة (1) | `scout_tenants` | Sabyor (ماسح المنتجات) | بلا سياسات (وصول بدالة) |
| المتجر والتجارة (15) | `orders`(≈326), `customers`, `customer_fails/sessions`, `promo_codes/fails`, `visits`(≈4.1k), `presence`(≈3.4k), `track_fails`, `agent_questions`, `rate_hits`, `admin_kv`(46), `admins`(1), `staff`(0), `audit_log`(≈4.6k) | ALYSSUM | تُقرأ من المتجر واللوحة |
| الرقية (19) | `ruqya_*` (حجوزات≈1,926 وزيارات وبوابة المرضى وسير المتابعة) | ALYSSUM | بوابة المرضى تستعمل Supabase Auth |
| صندوق المالك (3) | `owner_inbox`, `owner_inbox_log`, `owner_inbox_tokens` | ALYSSUM | `owner_only` في `shared-files.json` (لا يصل عميلاً) |
| أدوات اللوحة (1) | `pixabay_cache` | لوحة (يستعملها من يملك جلسة اللوحة) | دالة `pixabay-proxy` |
| مركز المتاجر (3) | `hub_members/hub_secrets/hub_sites` | **غير محسوم** (أداة بائع في اللوحة `sources`، تحتاج الدالة `hub`) | لا سياسات؛ استعمالها الحالي غير متحقَّق |

**العلاقات (الدليل: كتالوج `pg_constraint` و`pg_proc`):**
- **34** مفتاحاً أجنبياً في `public`. المفاتيح التي تمس `saas_*`: بين جداول `saas_*` نفسها؛ و`saas_customers.owner_uid` و`saas_tickets.opened_by` → `auth.users`؛ و`expert_contacts/reports/reviews.site_id` → `saas_sites`. **لا مفتاح أجنبي واحد بين `saas_*` وأي جدول من جداول ALYSSUM.**
- الدوال (**191** في `public`): 14 `portal_*` + 2 `tenancy_*` (+ مساعدات `_tenancy_*`/`_portal_*`/`_ex_site`) كلها تلمس `saas_*` فقط. دوال الرقية (48) لا تلمس `saas_*`. الدالة الوحيدة التي اشتبه فيها الفحص النصي (`saas_stats`←«customers») **مفتاح JSON وليست جدول ALYSSUM** (راجعتُ نصها). `expert_get` تلمس جداول الخبراء و`saas_sites` (كلها Sabyor). `is_saas_admin()` يستعملها `platform-admin` و`ship-admin`.
- **لا تبعية دالة أو مفتاح من ALYSSUM إلى `saas_*` ولا العكس.** التقاء الجانبين محصور في: Auth، الدالة `is_admin()` (جدول `admins` لمالك المتجر)، مفتاح الخدمة، Edge/Workers، والمستخدم الوحيد نفسه.
- **الصلاحيات:** RLS مفعّل على كل الجداول؛ `anon` بلا SELECT/INSERT على أي جدول (الوصول عبر RPC)؛ `authenticated` له سياسات على الجانبين. الخطر البنيوي: دور `authenticated` واحد لـ(مالك المتجر، مرضى بوابة الرقية، وأي تاجر Sabyor مستقبلاً) والعزل يعتمد على السياسات فقط. `expert_get` قابلة للتنفيذ من `anon` (مقصود لصفحة الخبير العامة).
- **Realtime:** 4 جداول `saas_*` فقط. **Storage:** حاوية `tenants` عامة وفارغة (0 كائن). **امتدادات:** `pg_stat_statements, pgcrypto, supabase_vault, uuid-ossp` (لا `pg_cron`؛ الجدولة كلها في GitHub/Workers). **Auth:** مستخدم واحد (مزوّد email)؛ `site_url=sabyor.com`؛ قائمة إعادة التوجيه تضم روابط sabyor.com **ومسار بوابة المرضى** `alyssumdz.com/ruqya-patient/**`؛ Google مفعّل؛ SMTP عبر Resend (`noreply@sabyor.com`)؛ التسجيل غير معطّل؛ حماية كلمات المرور المسرَّبة معطّلة.
- **النسخ الاحتياطي:** PITR معطّل؛ النسخ الأسبوعي يغطي `orders` و`admin_kv` فقط.

**دوال Edge (22 حية) — التتبع إلى المستهلكين:**
| الدالة | المالك | الدليل على الاستعمال |
|---|---|---|
| `platform-proxy` | اللوحة (ALYSSUM) | 10 مراجع في `admin-*.js` (`is_admin`, `staff_me`) → Worker platform-api |
| `ship-gateway`, `courier`, `staff-admin`, `page-fetch`, `bg-remove`, `pixabay-proxy` | اللوحة (ALYSSUM) | مراجع في ملفات اللوحة (1–2 لكل منها)، تتحقق بـ`is_admin` |
| `yalidine-webhook`, `zr-webhook`, `dhd-webhook`, `ecom-webhook`, `carrier-webhook`, `carrier-relay` | ALYSSUM (شحن/طلبات) | Webhooks خارجية؛ **الوحيدة التي سُجِّل لها استدعاء خلال 24 س: `carrier-webhook` (4 POST)** |
| `platform-admin`, `ship-admin`, `scout-proxy` | Sabyor (إدارة المنصة) | تتحقق بـ`is_saas_admin` أو تخدم الماسح؛ لا مراجع في المتجر |
| `hub` | غير محسوم | تستدعي `hub_my_sites`؛ لا مراجع في كود حي |
| `saas-notify` (verify_jwt) | Sabyor على الأرجح | مرجع واحد في `scripts/sabyor`؛ مصدرها غير موجود في المستودع (**غير متحقَّق**) |
| `ai`, `ai-video` | **غير متحقَّق** | `ai-video` له مصدر وتستعمل جدول `admins`؛ `ai` بلا مصدر في المستودع؛ لا مرجع واضح في المتجر |
| `rapid-worker` (verify_jwt) | **غير متحقَّق** | بلا مصدر في المستودع ولا مراجع |
| `sabyor-apps-proxy`, `supplier-proxy`, `verify-vision` | — | **مصدر فقط في المستودع، غير منشورة في المشروع الحي**. `scripts/sabyor` يستدعي `sabyor-apps-proxy` (7 مراجع): **استدعاء لدالة غير منشورة** — خلل قائم قبل الفصل |

**استدعاءات REST/RPC خلال 24 س (دليل جزئي):** `track_hit/track_ping` (المتجر)، `form_token`، `ruqya_*` (ALYSSUM)؛ `saas_site_status`, `saas_site_by_host`, `tenancy_route` (الموزّع Sabyor)؛ `portal_*` (401 بلا جلسة).

## 3) خريطة الاعتماديات العابرة بين المشروعين
| # | الاعتماد | الاتجاه | الشدة | الدليل |
|---|---|---|---|---|
| X1 | **نشر sabyor.com الإنتاجي يعاد بناؤه مع كل دمج في `main`**، بما فيه التعديلات اليومية للمتجر (منتجات/SEO عبر اللوحة) | ALYSSUM ⇒ Sabyor | **حرجة** | مشروع Pages `sabyor-site` مربوط بالمستودع؛ نشرات الإنتاج في 22–24 ديسمبر سببها كلها إيداعات المتجر |
| X2 | **تصحيح (S1-b):** المعاينات لا تُبنى — `preview_deployment_setting=none`؛ تُسجَّل نشرات «idle» فقط (60 من 60 لم تبنِ) | المستودع ⇒ Sabyor | منخفضة (ضجيج سجلات) | قراءة API في `S1B-CLOUDFLARE-PAGES-READ.md` |
| X3 | استضافة `alyssumdz.com` عبر GitHub Pages من المستودع نفسه | ALYSSUM ⇒ المستودع | حرجة لـALYSSUM | CNAME وDNS |
| X4 | اللوحة `admin.html` المصدر الوحيد، وSabyor يحيل المستأجر إليها (`SABYOR_PANEL_URL=https://alyssumdz.com/admin.html`، 3 مراجع) | Sabyor ⇒ ALYSSUM | **حرجة** | `deploy/README.md` و`scripts/sabyor` |
| X5 | 487 رابطاً من صفحات Sabyor إلى `alyssumdz.com/lp/...` (مخرجات قديمة قبل النقل) | Sabyor ⇒ ALYSSUM | متوسطة | خطة النقل P4.3 غير منفَّذة |
| X6 | مشروع Supabase واحد + Auth واحد + المستخدم الوحيد هو مالك الاثنين (`saas_customers.owner_uid` لعميل ALYSSUM) | مشتركة | حرجة | الجرد أعلاه |
| X7 | بوابة المرضى (`alyssumdz.com/ruqya-patient`) تعتمد Auth وقائمة إعادة التوجيه المشتركة؛ `site_url` الآن sabyor.com | ALYSSUM ⇒ Sabyor | **عالية** (تغيير Auth للمنصة قد يكسر رسائل المرضى) | إعدادات Auth |
| X8 | `platform-api` وD1 يخدمان المتجر والمنصة معاً؛ مفاتيحه العامة في `config.js` | مشتركة | عالية | §2.1 |
| X9 | مفتاح الخدمة `SUPABASE_SERVICE_KEY` في GitHub يستعمله النسخ الاحتياطي (ALYSSUM) و`publish-site` (Sabyor) | مشتركة | عالية | workflows |
| X10 | `alyssum-tenant-router` القديم مسار `*/*` على `alyssumhub.fyi` يقرأ نفس مفاتيح Supabase | منصة قديمة | منخفضة | §2.1 |
| X11 | بريد: Resend لكلا النطاقين، SMTP Auth باسم المنصة | مشتركة | منخفضة | DNS وAuth |
| X12 | اختبارات CI مشتركة: `tests.yml` يفحص الجانبين، وأي فشل يمنع الدمج للاثنين | مشتركة | متوسطة | تشغيلات |

**لا اعتماد من الصنف:** مفاتيح أجنبية أو دوال متبادلة بين `saas_*` وجداول ALYSSUM (مثبَت بكتالوج Postgres). هذا هو أقوى مكسب للفصل.

## 4) مصدر اللوحة والمحرر وكيف يستعملهما كل نظام
- **المصدر الوحيد:** مستودع `alyssumdz`: `admin.html` + 111 ملف `assets/js/admin-*.js` + `scripts/pagebuilder*.js` + CSS اللوحة؛ يُبنى `admin-pb.js` بـ`scripts/build-admin-pb.py`؛ مجمَّد بـ`PANEL_FREEZE`/`panel-freeze` (CI).
- **التوزيع:** `shared-files.json` = 497 ملفاً «مشتركاً» تصل كل العملاء، 3 مجموعات `owner_only` (واتساب/باقات/قوالب أليسوم/رقية) لا تصل عميلاً، 4 مجموعات `local` (هوية العميل وبياناته) لا تُستبدل عند التحديث؛ `make-template.py` يبني حزم العملاء ويفشل إن تسرّب أثر للبائع.
- **من يستعملها:** (1) ALYSSUM: `alyssumdz.com/admin.html` بجلسة Supabase، ويحفظ المحتوى بالكتابة المباشرة في المستودع (19 ملفاً من ملفات اللوحة تستدعي `GH.putFile`)؛ (2) عملاء نسخة PHP: حزمة مستقلة بقاعدة SQLite وقناة تحديث، **بلا أي اتصال بـSupabase ALYSSUM** (لا مراجع في `php-edition`)؛ (3) Sabyor: لا يستعمل لوحة المنصة للوحة المدير (`/dashboard` كود مستقل في `scripts/sabyor/dashboard`)، لكنه يحيل المستأجر إلى `alyssumdz.com/admin.html` ويختبر نسخة web بها.
- **النتيجة:** اللوحة «منتَج» يتبع المنصة منطقياً لكنه **مسكون في مستودع المتجر**، وكل تعديل على المتجر وعلى اللوحة يمر عبر الفرع نفسه.

## 5) المخاطر ونقاط الفصل الحرجة
1. **X1/X3:** مستودع واحد يحرّك موقعين إنتاجيين؛ خطأ في مجلد `scripts/sabyor` أو `assets` يطال الاثنين، وفشل بناء sabyor-site لا يمنع نشر المتجر لكن يعطّل sabyor.com.
2. **X6/X7:** Auth واحد: إعدادات Site URL/Redirect/SMTP تخص المنصة لكنها تحكم رسائل مرضى المتجر.
3. **لا نسخ احتياطي للمنصة:** لا PITR، والنسخ الأسبوعي يشمل جدولين فقط؛ أي ترحيل حي (S1/S2) يتطلب `pg_dump` يدوياً أولاً.
4. **عزل صلاحيات ضعيف بنيوياً:** دور `authenticated` واحد؛ مرضى ومستأجرون وصاحب المتجر معاً.
5. **دوال غير موثّقة/غير منشورة:** `sabyor-apps-proxy` (يستدعيها كود Sabyor وغير منشورة)، و`ai`/`saas-notify`/`rapid-worker` بلا مصدر في المستودع: لا يمكن إعادة نشرها من المستودع عند الفصل.
6. **مفتاح خدمة واحد** في GitHub يصل إلى كل البيانات (X9).
7. **مستودع عام:** المصدر مكشوف (لا أسرار فيه بحسب القواعد) لكن الوثائق والبنية علنية.
8. **غير متحقَّق:** حركة Pages `sabyor`، حركة `alyssum-tenant-router` بحسب المضيف، R2، استعمال `hub_*` و`ai`/`rapid-worker`، أسرار GitHub الفعلية، وصلاحيات رموز Cloudflare لإنشاء رموز مقيّدة.

## 6) القرارات D1–D4 مع التوصية المبنية على الجرد
| القرار | التوصية | السبب (من الجرد) |
|---|---|---|
| **D1 المستودع** | **(ب) الآن، ثم (أ) بعد S1**: الحدود داخل المستودع أولاً (CODEOWNERS، CI منفصل بمسارات، فصل مشروع `sabyor-site` عن إيداعات المتجر بقيد مسارات البناء/`Build watch paths`)، ثم نقل Sabyor | X1 هو الخطر الأكبر ويُعالَج بإعدادات Pages **دون نقل مستودع**؛ اللوحة (X4) لا بد من حسم مصدرها قبل أي نقل |
| **D2 Supabase** | **محسوم بقرار المالك (2026-12-25): لا مشروع جديد؛ المشروع الحالي هو Sabyor الرئيسي وALYSSUM مستأجر فيه** (الخيار ب) | لا توجد أي تبعية دوال/مفاتيح بين الجانبين فالعزل المنطقي سهل؛ مستخدم واحد وعميل واحد فلا ضغط؛ الترحيل إلى مشروع جديد لا يضيف أماناً قبل إصلاح الصلاحيات والنسخ الاحتياطي، ويكسر X7 |
| **D3 مصير ALYSSUM** | يبقى كما هو (GitHub Pages + Supabase) | يعتمد على الاثنين فعلياً (X3)، وبوابة المرضى (X7)، و`orders`/`ruqya_*` حيّة؛ نقله لنسخة PHP مشروع مستقل لاحق |
| **D4 Cloudflare** | **(أ)** الحساب نفسه برموز مقيّدة بالمنطقة | الموارد قليلة (3 مناطق، 4 Workers، مشروعا Pages)؛ حساب جديد لا يعطي عزلاً حقيقياً قبل فصل المستودع؛ يُحذف/يُؤرشف لاحقاً `alyssum-tenant-router` وPages `sabyor` بعد تأكيد عدم الاستعمال |

## 7) ما يمكن تنفيذه في S1 بالتحديد (كلها بإذن مستقل لكل خطوة حيّة)
**S1-a (بلا أثر على الإنتاج، مستودع/CI):**
1. إضافة `CODEOWNERS` وتقسيم المسارات (Sabyor: `scripts/sabyor/**`, `lp/**`, `platform/{gateway,sabyor-router,supabase/tenancy*,portal*,...}`؛ ALYSSUM: بقية الجذر).
2. فصل CI بمسارات `paths:` لتقليل التشغيل المتبادل؛ إبقاء `tests.yml` شبكة أمان.
3. توثيق قائمة الملفات المشتركة النهائية (اللوحة) وتحديد مصدرها (D5).

**S1-b (إعدادات Cloudflare، بإذن):**
4. في Pages `sabyor-site`: تحديد **مسارات المراقبة** (`scripts/sabyor/**`, `platform/**` المتصلة، أصول الموقع) كي لا تُعيد إيداعات المتجر بناء sabyor.com؛ وتقييد preview بفروع `sabyor/*` أو تعطيله.
5. فحص وأرشفة Pages `sabyor` و`alyssum-tenant-router` بعد قياس الحركة (يلزم صلاحية التحليلات).

**S1-c (Supabase، SQL حي بإذن ونسخة `pg_dump` قبلها):**
6. نسخة منطقية لكل جداول `saas_*` و`expert_*` و`scout_tenants`.
7. إنشاء مخطط `saas` وأدوار `sabyor_api`/`alyssum_app` ومنح/سحب صلاحيات، مع عروض توافق بالأسماء القديمة (ترحيل قابل للتراجع)، واختبار عزل آلي.
8. تعزيز سياسات `authenticated` (فصل مرضى/تجار/مالك) وإضافة جداول `saas_*` وغيرها إلى النسخ الاحتياطي.
9. معالجة `sabyor-apps-proxy` (نشرها من المصدر أو إزالة الاستدعاء) وتوثيق مصدر `ai`/`saas-notify`/`rapid-worker`.

**ما لا يدخل S1:** مشروع Supabase جديد، مستودع جديد، نقل أليسوم، حذف أي مورد، تغيير Auth أو DNS.

## 8) ما لم يُتحقَّق منه (للتكرار)
حركة Pages `sabyor` و`alyssum-tenant-router` بحسب المضيف؛ R2؛ أسرار GitHub الفعلية ومتغيراته؛ تهيئة GitHub Pages؛ استعمال `hub_*`/`ai`/`rapid-worker`/`ai-video`؛ مصدر `saas-notify`؛ أي سجل Supabase أقدم من 24 ساعة؛ استعمال `roqat.`/`test.`/`ftp.alyssumdz.com`؛ أسباب كون `sabyor-site` يبني على كل فرع (إعداد Pages لم أغيّره).
