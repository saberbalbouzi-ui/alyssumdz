# TASK 01 — فصل «النواة الويب» عن التجارة (تقرير التنفيذ)

> **تصريح استثنائي (صاحب المتجر):** رُفع تجميد اللوحة جزئياً لهذه المهمة فقط، لنقاط الربط الضرورية في `admin.html` و`admin-*.js`؛ التجميد قائم لكل عمل آخر. رسائل الإيداع التي تمس اللوحة تحمل `[panel-ok]`.
>
> النطاق: فصل الاعتماد الإجباري فقط، بلا ميزات ولا تغيير تصميم. الفرع `claude/vigilant-ramanujan-ln566c`، **لم يُدمج في main ولم يُنشر ولم تُطبَّق أي migration ولم تُغيَّر إعدادات Cloudflare/Supabase.**
>
> **ملاحظة المرجعية:** المستند `docs/architecture/ALYSSUM-SABYOR-SEPARATION.md` المذكور في التكليف **غير موجود** في المستودع ولا في تاريخه (`git log --all` فارغ). اعتُمدت بدلاً منه وثائق `docs/architecture/sabyor-gateway/` (TENANT-SITES-ARCHITECTURE، MY-WORKSPACE، SHARED-SETTINGS-AND-DEMO-STORE).

## 1. تعريف «موقع ويب بلا تجارة» (ما نفّذناه)

مفتاحان اختياريان، **غيابهما = السلوك القديم حرفياً**:

| المفتاح | أين | معناه |
|---|---|---|
| `store.json: edition = "design"` + `kindAsk = false` | بيانات الموقع | نسخة اللوحة «إنفوغراف ديزاين» (مطوّر الصفحات والستوديو… بلا المتجر) ويمنع سؤال «ماذا ستبيع؟» |
| `config.js: COMMERCE: false` | إعدادات الموقع | الواجهة العامة لا تحمّل سكربتات التجارة ولا تعريفة الشحن |

تُزرع القيمتان عند التوليد بـ `make-template.py --kind web`. تفعيل التجارة لاحقاً = حذف سطر `COMMERCE` وتغيير النسخة من «إعدادات الموقع» (لا إعادة إنشاء ولا فقد محتوى: الصفحات في `assets/pages` و`lp/` لا تُمسّ).

## 2. خريطة الاعتماديات

| الاعتماد | قبل | بعد | الحالة |
|---|---|---|---|
| توليد حزمة موقع | كل حزمة = متجر (`p/demo` + منتج تجريبي في `data.js` + سؤال النوع) | `--kind web`: بلا صفحة منتج، `PRODUCTS=[]`، `edition:"design"`، `kindAsk:false`، `COMMERCE:false`. الافتراضي كما كان | **مفصول** (`make-template.py`) |
| سكربتات الواجهة العامة (`platform-order`, `upsell`, `addmore`, `abandoned-cart`, `tryon-shopper`, `digital-checkout`, `geo-pin`) | تُحمَّل على كل صفحة تحمّل `app.js` | لا تُحمَّل إن `COMMERCE === false` | **مفصول** (`app.js: __lazyLoad`) |
| جلب `ship-co.json` على كل صفحة | دائماً | لا يُجلب إن `COMMERCE === false` | **مفصول** (`app.js: loadShipCo`) |
| `seo.py` يقرأ `PRODUCTS` من `data.js` | يسقط إن غاب `data.js` أو المصفوفة | يمرّ بمنتجات فارغة | **مفصول** |
| نشر موقع (`publish-site.yml`) | لا خيار نوع | مدخل `kind` (ask/physical/digital/web)، الافتراضي `ask` | **مفصول** |
| صفحات المحرر المنشورة (`lp/<slug>/`) | مستقلة أصلاً (لا `app.js`/`data.js`) | بلا تغيير | كانت مستقلة |
| `admin.html` (`load0`): `PRODUCTS/CATEGORIES/WILAYAS` إلزامية | ReferenceError بغيابها | `typeof` + قيمة فارغة بديلة | **مفصول** |
| `admin.html` (`load0`): جلب الطلبات والنسخة المنشورة مبكراً + `startAlerts`/`startShipAutoSync`/`coBgRefresh` | يعمل في كل نسخة | لا يعمل إن `CONFIG.COMMERCE === false` | **مفصول** |
| `admin-platform-sync.js` / `admin-delivery-alerts.js` / `admin-confirm-svc.js` / `admin-carts.js` (دورات 90ث/60ث/5د/2.5ث) | تعمل دائماً | `init()` يخرج مبكراً بلا تجارة | **مفصول** |
| `admin-pack.js` `count()` (عدّاد التجهيز، يطلب `pack_orders`) | يعمل | يعيد `null` بلا تجارة | **مفصول** |
| `admin-kind.js`: نافذة مادي/رقمي | تظهر إن `kindAsk && !kind` | لا تظهر بلا تجارة (إضافةً إلى `kindAsk:false` المزروع) | **مفصول** |
| `admin-edition.js`: إخفاء قائمة التجارة بـCSS وحارس `Admin.tab` | كما هو | **بلا تغيير** (نسخة design تؤدي الغرض؛ لا حاجة لتعديل) | لم يُمسّ |
| `portal_request_site` يقبل physical/digital/ask فقط | — | **لم يُلمس** | **مؤجَّل — SQL حي** |

## 3. الملفات المعدّلة وسببها

| الملف | التعديل | لماذا |
|---|---|---|
| `scripts/make-template.py` | `--kind web` (5 مواضع، افتراضي بلا تغيير) | الفصل عند التوليد |
| `assets/js/app.js` | سطران محروسان بـ`CONFIG.COMMERCE === false` | الفصل في تشغيل الواجهة العامة. ملف مشترك: التغيير خامل بدون المفتاح |
| `scripts/seo.py` | حراسة غياب `data.js`/`PRODUCTS` | موقع بلا تجارة لا يُسقط أداة SEO |
| `.github/workflows/publish-site.yml` | مدخل `kind` مع تحقق من القيمة | نشر موقع ويب |
| `scripts/test-web-only.js` (جديد) | اختبار قبول A/B/C على حزمتين حقيقيتين | إثبات الفصل وعدم الانحدار |

| `admin.html` **[panel-ok]** | `NOCOM` في `load0` + 3 `typeof` | نقاط ربط الإقلاع |
| `assets/js/admin-platform-sync.js`، `admin-delivery-alerts.js`, `admin-confirm-svc.js`, `admin-carts.js`, `admin-pack.js`, `admin-kind.js` **[panel-ok]** | سطر واحد في كلٍّ (خروج مبكر بلا تجارة) | إيقاف الدورات التجارية |

لم يُعدَّل `admin-pb.js` ولا `pagebuilder*.js` ولا `admin-edition.js` ولا أي CSS للوحة، ولا `VERSION` ولا `shared-files.json`. لم تُغيَّر قاعدة بيانات ولا سجل تجارة ولا وحدة شحن.

## 4. نتائج الاختبارات الفعلية

| الاختبار | النتيجة |
|---|---|
| `scripts/test-web-only.js` (جديد: حزمتان حقيقيتان web وphysical على PHP محلي مع تثبيت ودخول حقيقيين) | **22/22** — منها «لا أي طلب تجارة أثناء إقلاع لوحة الويب» |
| `test-edition.js` / `test-edition-live.js` / `test-kind.js` / `test-roles.js` / `test-edition-real.js` | 19 / 6 / 18 / 1 / 11 — كلها ناجحة (بعد تعديلات اللوحة أيضاً) |
| `tests/package-audit.py` | **25/25 PASS** (لا تسرّب هوية، لا ملف owner_only) |
| `scripts/sabyor/build.py --check` | OK: 143 ملفاً مطابقاً |
| `test-stock.js` / `test-digital-checkout.js` / `test-upsell.js` / `test-payments.js` | 13 / 24 / 29 / 23 — كلها ناجحة |
| مقارنة ثنائية لحزمة الافتراضي (`--kind ask`) من HEAD النظيف ومن التعديل | **الفرق الوحيد `assets/js/app.js`** |
| `test-hand.js` (لوحة كاملة على حزمة physical) | **160 ✓ / 1 ✗ ثم يتوقف عن التقدم، وبالنتيجة نفسها بالضبط على HEAD النظيف** (الفحص الفاشل: «بريكة بلدية تابعة لباتنة» في شركة ياليدين الافتراضية؛ بيانات ولايات/توصيل لا صلة لها بالفصل). لم يكتمل إلى آخره في أي من النسختين |

ما أثبته `test-web-only.js` تحديداً:
- **A (Web Only):** حزمة web تُنشأ وتُثبَّت، تفتح لوحتها بلا أخطاء JS وبلا منتجات وبلا أي طلب تجارة، نسخة design فعّالة، لا نافذة مادي/رقمي، قائمة ≤10 أزرار، قسم المحرر يفتح، **صفحة جديدة تُحفظ وتُنشر وتُعرض (HTTP 200) بلا `app.js`/`data.js` وبلا أخطاء**.
- **B (متجر قائم):** حزمة physical تحتفظ بمنتجها التجريبي وبلا `COMMERCE`، لوحتها pro كاملة، وصفحتها العامة تحمّل سكربتات التجارة وتجلب `ship-co.json` كما كانت.
- **C (توافق):** الصفحة العامة لموقع الويب لا تحمّل أيّاً من سكربتات التجارة ولا `ship-co.json`.

## 5. ما لم يُجرَّب

- **لا موقع ويب حي على sabyor.com:** مرحلة 3-ج (Worker/D1) غير منفَّذة، والنشر يتجاهل `api/*.php`؛ فلا حفظ حياً لموقع مستأجر. الاختبارات على حزمة PHP محلية.
- بوابة SABYOR لا تعرض خيار «موقع ويب»: الخادم الحي يرفض `kind` غير الثلاثة (`bad_kind`).
- محاكاة الجوال، حزمة GitHub edition الفعلية (بُنيت وفُحصت ملفاتها لا شُغّلت)، وبقية `test-hand.js` بعد نقطة التوقف القديمة (يتوقف عند الفحص 161 على HEAD النظيف أيضاً).

## 6. عوائق تمنع اعتبار الفصل مكتملاً

1. **SQL حي مؤجَّل (ممنوع الآن):** قيمة `web` في `portal_request_site` (`tenancy-core.sql:205`) وعمود `kind`/`edition` على `saas_sites`، و`site_id` على جداول التجارة؛ وبوابة SABYOR لا تعرض خيار «موقع ويب» حتى ذلك.
2. **وقت تشغيل المستأجر** (3-ج) غير موجود: لا موقع ويب حي بلا خلفية PHP على sabyor.com.
3. **قالب الصفحة الرئيسية** لحزمة web ما زال بتصميم المتجر (`scripts/template/index.html`) و`shop/account/cart` تُولَّد دائماً؛ تغيير القوالب خارج النطاق.
4. **وميض نسخة pro قبل وصول `store.json`** (`edition()` يعيد pro حتى التحميل) لم يُعالَج: يحتاج تغييراً في سلوك `admin-edition.js` لا يلزم للفصل الوظيفي.
5. **لم يُدمج ولم يُنشر:** حزم العملاء القائمة لا تأخذ التعديل حتى الإصدار (رفع VERSION ودمج بقرارك لاحقاً).

## 7. مشكلات قديمة اكتُشفت ولم تُعالَج (تسجيل فقط)

- `make-template.py` يضمّ `platform/supabase/tenancy-test/base-live.sql` إلى الحزمة فيُبلِّغ فحص التسرّب «1 أثر» حتى على HEAD النظيف.
- بناء الحزمة من شجرة عمل فيها ملفات محلية مُتجاهَلة (`platform/supabase/auth-templates/auth-config-backup-*.json`، `*/out`) يضمّها للحزمة (65 أثراً في نسختي المحلية). يُبنى من نسخة نظيفة فقط.
- وثيقة الفصل المذكورة في التكليف غير موجودة.
- `test-hand.js`: يفشل فحص «بريكة بلدية تابعة لباتنة» ويتوقف بعد الفحص 160 على HEAD النظيف (قبل أي تعديل مني)، وبعد تعديلات اللوحة بالنتيجة نفسها (160 ✓ / 1 ✗).
- اختبارا `test-hand.js` و`test-edition-real.js` يبنيان في المجلد نفسه `dist/hand-test`، فلا يُشغَّلان معاً.

## 8. استثناء لاحق محدود (بتصريح صاحب المتجر، تابع لهذه المهمة وليس رفعاً جديداً للتجميد)
اكتُشف عند مراقبة كل استدعاءات الإقلاع (TASK 02) أن `admin-shipagg.js` يطلب `ship_carriers` مرتين عند فتح لوحة web. صُرِّح بتعديل **سطر واحد**:

| الملف | قبل | بعد |
|---|---|---|
| `assets/js/admin-shipagg.js` (السطر 53، `load()`) **[panel-ok]** | `if (!mode()) return false;` | `if (!mode() \|\| (typeof CONFIG !== "undefined" && CONFIG.COMMERCE === false)) return false;` |

- لا إعادة تنسيق ولا أي سطر آخر (`git diff`: سطر مُضاف وسطر محذوف فقط)؛ غياب `COMMERCE:false` = السلوك القديم حرفياً.
- **الدليل:** `test-web-only.js` (26/26): موقع web لا يرسل `ship_carriers` ولا أي مسار تجارة محجوب؛ مسارات إقلاعه الآن `file, kv, login, me, update_check` فقط. والمتجر القائم (physical) **ما زال يرسل `ship_carriers`** (فحص B3). `test-shipagg.js` 37 فحصاً ناجحاً (كما قبل التعديل)، و`test-ship-own` 2/2، و`test-edition*` و`test-kind` و`test-roles` و`test-edition-real` و`test-web-server-gate` (23/23) و`package-audit` (25/25) ناجحة.
- `test-shipco-throttle.js` يفشل فحصاً واحداً («تغيّر + نُشر قبل يوم ← لا commit») **بالنتيجة نفسها على النسخة النظيفة** — إخفاق قديم لا صلة له.
- لم يُدمج ولم يُنشر ولم يُرفع `VERSION`.

