# TASK 01 — فصل «النواة الويب» عن التجارة (تقرير التنفيذ)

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
| `admin.html`: `PRODUCTS/CATEGORIES/WILAYAS` متغيرات عامة إلزامية | إلزامي | **يُرضيها `data.js` فارغ** (`PRODUCTS=[]`) دون لمس الملف | تحايل مشروع بلا تعديل مجمّد |
| `admin.html`: `API.orders`/`API.questions` عند الإقلاع وكل 60ث + `PlatformSync` + `delivery-alerts` + `confirm-svc` + `carts` | تعمل في design أيضاً | **بلا تغيير** (3 طلبات تجارة عند الإقلاع في الاختبار) | **عائق — ملف مجمّد** |
| `admin-kind.js`: نافذة مادي/رقمي بلا فحص edition | تظهر إن `kindAsk && !kind` | لا تظهر لأن `kindAsk=false` يُزرع عند التوليد | تحايل مشروع بلا تعديل مجمّد |
| `admin-edition.js`: إخفاء القائمة بـCSS وحارس `Admin.tab` فقط | كما هو | كما هو | **عائق — مجمّد** |
| `portal_request_site` يقبل physical/digital/ask فقط | — | **لم يُلمس** | **مؤجَّل — SQL حي** |

## 3. الملفات المعدّلة وسببها

| الملف | التعديل | لماذا |
|---|---|---|
| `scripts/make-template.py` | `--kind web` (5 مواضع، افتراضي بلا تغيير) | الفصل عند التوليد |
| `assets/js/app.js` | سطران محروسان بـ`CONFIG.COMMERCE === false` | الفصل في تشغيل الواجهة العامة. ملف مشترك: التغيير خامل بدون المفتاح |
| `scripts/seo.py` | حراسة غياب `data.js`/`PRODUCTS` | موقع بلا تجارة لا يُسقط أداة SEO |
| `.github/workflows/publish-site.yml` | مدخل `kind` مع تحقق من القيمة | نشر موقع ويب |
| `scripts/test-web-only.js` (جديد) | اختبار قبول A/B/C على حزمتين حقيقيتين | إثبات الفصل وعدم الانحدار |

لا يوجد أي ملف ضمن مجموعة التجميد (`admin.html`، `admin-*.js/css`، `pagebuilder*.js`) ولا `VERSION` ولا `shared-files.json`. لم تُغيَّر قاعدة بيانات ولا سجل تجارة ولا وحدة شحن.

## 4. نتائج الاختبارات الفعلية

| الاختبار | النتيجة |
|---|---|
| `scripts/test-web-only.js` (جديد: حزمتان حقيقيتان web وphysical على PHP محلي مع تثبيت ودخول حقيقيين) | **21/21** |
| `test-edition.js` / `test-edition-live.js` / `test-kind.js` / `test-roles.js` | 19 / 6 / 18 / 1 — كلها ناجحة |
| `tests/package-audit.py` | **25/25 PASS** (لا تسرّب هوية، لا ملف owner_only) |
| `scripts/sabyor/build.py --check` | OK: 143 ملفاً مطابقاً |
| `test-stock.js` / `test-digital-checkout.js` / `test-upsell.js` / `test-payments.js` | 13 / 24 / 29 / 23 — كلها ناجحة |
| مقارنة ثنائية لحزمة الافتراضي (`--kind ask`) من HEAD النظيف ومن التعديل | **الفرق الوحيد `assets/js/app.js`** |
| `test-hand.js` (لوحة كاملة على حزمة physical) | **160 ✓ / 1 ✗ ثم يتوقف عن التقدم، وبالنتيجة نفسها بالضبط على HEAD النظيف** (الفحص الفاشل: «بريكة بلدية تابعة لباتنة» في شركة ياليدين الافتراضية؛ بيانات ولايات/توصيل لا صلة لها بالفصل). لم يكتمل إلى آخره في أي من النسختين |

ما أثبته `test-web-only.js` تحديداً:
- **A (Web Only):** حزمة web تُنشأ وتُثبَّت، تفتح لوحتها بلا أخطاء JS وبلا منتجات، نسخة design فعّالة، لا نافذة مادي/رقمي، قائمة ≤10 أزرار، قسم المحرر يفتح، **صفحة جديدة تُحفظ وتُنشر وتُعرض (HTTP 200) بلا `app.js`/`data.js` وبلا أخطاء**.
- **B (متجر قائم):** حزمة physical تحتفظ بمنتجها التجريبي وبلا `COMMERCE`، لوحتها pro كاملة، وصفحتها العامة تحمّل سكربتات التجارة وتجلب `ship-co.json` كما كانت.
- **C (توافق):** الصفحة العامة لموقع الويب لا تحمّل أيّاً من سكربتات التجارة ولا `ship-co.json`.

## 5. ما لم يُجرَّب

- **لا موقع ويب حي على sabyor.com:** مرحلة 3-ج (Worker/D1) غير منفَّذة، والنشر يتجاهل `api/*.php`؛ فلا حفظ حياً لموقع مستأجر. الاختبارات على حزمة PHP محلية.
- بوابة SABYOR لا تعرض خيار «موقع ويب»: الخادم الحي يرفض `kind` غير الثلاثة (`bad_kind`).
- محاكاة الجوال، حزمة GitHub edition الفعلية (بُنيت وفُحصت ملفاتها لا شُغّلت)، وبقية `test-hand.js` بعد نقطة التوقف القديمة (يتوقف عند الفحص 161 على HEAD النظيف أيضاً).

## 6. عوائق تمنع اعتبار الفصل مكتملاً

1. **لوحة الإدارة (مجمّدة بـ`PANEL_FREEZE`):** تحتاج `[panel-ok]` من صاحب المتجر لـ:
   - إيقاف دورات الشبكة التجارية في موقع design (`admin.html:2931, 2859`، `PlatformSync`، `delivery-alerts`، `confirm-svc`، `carts`).
   - إزالة اشتراط `PRODUCTS/CATEGORIES/WILAYAS` العامة بدل التحايل بمصفوفة فارغة.
   - فحص edition في `admin-kind.js` (يعتمد اليوم على `kindAsk=false`).
   - جعل `edition()` يعود لـ design قبل وصول `store.json` (وميض pro في أول ثانية).
   - تحميل شرطي لسكربتات التجارة في `admin.html` بدل الإخفاء بـCSS.
2. **SQL حي مؤجَّل (ممنوع الآن):** قيمة `web` في `portal_request_site` (`tenancy-core.sql:205`) وعمود `kind`/`edition` على `saas_sites`، و`site_id` على جداول التجارة.
3. **قالب الصفحة الرئيسية** لحزمة web ما زال بتصميم المتجر (`scripts/template/index.html`)، وكذلك `shop.html`/`account.html`/`cart.html` تُولَّد دائماً؛ تغيير القوالب خارج النطاق.
4. **وقت تشغيل المستأجر** (3-ج) غير موجود، وهو شرط لموقع ويب حي بلا خلفية PHP.

## 7. مشكلات قديمة اكتُشفت ولم تُعالَج (تسجيل فقط)

- `make-template.py` يضمّ `platform/supabase/tenancy-test/base-live.sql` إلى الحزمة فيُبلِّغ فحص التسرّب «1 أثر» حتى على HEAD النظيف.
- بناء الحزمة من شجرة عمل فيها ملفات محلية مُتجاهَلة (`platform/supabase/auth-templates/auth-config-backup-*.json`، `*/out`) يضمّها للحزمة (65 أثراً في نسختي المحلية). يُبنى من نسخة نظيفة فقط.
- وثيقة الفصل المذكورة في التكليف غير موجودة.
- `test-hand.js`: يفشل فحص «بريكة بلدية تابعة لباتنة» ويتوقف بعد الفحص 160 على HEAD النظيف (قبل أي تعديل مني).
