# S1-a — ملكية المسارات، فلاتر CI، ومصدر اللوحة والمحرر

**الحالة:** منفَّذ على الفرع `claude/vigilant-ramanujan-ln566c` (إعدادات ملفات وCI فقط، بلا أي أثر حي).
**البناء على:** [`S0-SEPARATION-INVENTORY.md`](S0-SEPARATION-INVENTORY.md) و[`FULL-SEPARATION-PLAN.md`](FULL-SEPARATION-PLAN.md).
**قرارات المالك المعتمدة:** D1 البقاء مؤقتاً في المستودع بحدود صارمة ثم مستودع SABYOR مستقل؛ D2 مخطط/أدوار داخل Supabase الحالي (لا SQL الآن)؛ D3 ALYSSUM يبقى كما هو؛ D4 حساب Cloudflare الحالي برموز مقيّدة؛ D5 مصدر واحد للوحة والمحرر يصير ضمن مستودع SABYOR مع توزيع إصدار معتمد.

**لم يُنفَّذ (ممنوع في S1-a):** أي تغيير في Cloudflare/Pages/Workers/DNS، أي SQL أو DDL أو دور، أي نقل أو مستودع جديد، أي تغيير في Auth أو الأسرار، أي حذف أو إعادة تسمية، أي دمج أو نشر. **لم يُعدَّل أي ملف من ملفات اللوحة المجمَّدة** (`admin.html`، `admin-*.js`/`.css`، `pagebuilder*`).

## 1) الملفات المضافة والمعدَّلة
| الملف | الدور |
|---|---|
| `.github/ownership.json` (جديد) | مصدر الملكية الوحيد: ~130 قاعدة (آخر مطابِقة تفوز كـCODEOWNERS)، المراجعون، مصدر اللوحة، سياسة CI |
| `.github/CODEOWNERS` (جديد، مولَّد) | يُولَّد بـ`python3 scripts/ownership.py write`؛ يفحص CI أنه لم يُعدَّل يدوياً |
| `scripts/ownership.py` (جديد) | `check` / `write` / `classify` / `list <نطاق>` / `scope BASE HEAD` (بلا شبكة، قراءة فقط عدا `write`) |
| `scripts/test-ownership.py` (جديد) | 65 فحصاً: إيجابية وسلبية (§5) |
| `.github/workflows/scoped-ci.yml` (جديد) | فحوص بحسب النطاق + `scoped-gate` (§3) |
| `.github/workflows/tests.yml` (خطوة واحدة) | تشغيل `ownership.py check` و`test-ownership.py` ضمن `isolation-guards`؛ الباقي بلا تغيير |
| `docs/architecture/sabyor-gateway/S1A-…md` (هذا) و`S0-…md` (تصحيح ملاحظة) | توثيق |

## 2) خريطة الملكية النهائية (5,692 ملفاً متتبَّعاً، كلها لها مالك)
| النطاق | الملفات | أمثلة |
|---|---|---|
| **sabyor** | 1,340 | `scripts/sabyor/**` (الموقع العام + لوحة المدير العام + النشر)، `platform/sabyor-router`، `platform/tenancy`، `platform/verify`، `platform/d1-poc`، `platform/supabase/{tenancy*,portal*,web-kind*,experts,scout-tenants,service-orders,sabyor-apps,admin-console*,shared-settings*}`، `saas/**` (336 صفحة هبوط + أدوات المزوّد)، `lp/saber-digital-pro/**` (مخرجات قديمة)، `docs/architecture/sabyor-gateway/**`، `scripts/test-{web,saas,sabyor,tenan,portal,experts,scout,publish-site}*`، `.github/workflows/{sabyor-pages,publish-site}.yml` |
| **alyssum** | 1,267 | واجهة المتجر (`index/shop/account.html`، `p/**`، `produit/**`، `policy/**`، صفحات الجذر `/*/index.html`)، `assets/img/**` المرفوعة، بيانات المتجر الحي (`config.js`/`data.js`/`theme.json`/`coupons.json`/…)، الرقية (`ruqya*`) وصندوق المالك، `docs/dream-city/**` (IMAGINIA)، قالب أليسوم وكل `owner_only`، `CNAME`/`.nojekyll`، `social-publish`/`seo`/`backup` workflows |
| **shared** | 3,085 | **اللوحة والمحرر** (`admin.html`، `assets/js/admin-*.js`، `assets/css/admin-*.css`، `scripts/pagebuilder*`، `editor/**`)، `shared-files.json`، `make-template.py`/`release.py`/`build-admin-pb.py`، `platform/php-edition/**`، `releases/**` (قناة التحديث)، القوالب (`assets/pages/templates/**`)، الصور والملصقات العامة، `platform/{api,gateway,worker,supabase/schema…}` (platform-api والشحن)، `tests.yml` وبنية CI، `docs` العامة |

قواعد الاتساق التي يفرضها الفحص (وليست توثيقاً فقط):
- لا ملف بلا مالك: ملف جديد في مسار غير مصنَّف **يكسر CI** حتى يُصنَّف (صفحات الجذر `/*/index.html` يولّدها مطوّر الصفحات فاستُثنيت بنمط واحد).
- كل ما في `shared-files.json` (قائمة `shared`) نطاقه **shared** — أي ما يُشحن لعملاء PHP لا يجوز أن يكون sabyor-only أو alyssum-only؛ وكل `owner_only` نطاقه **alyssum**.
- مصدر اللوحة والمحرر والتحديث (12 نمطاً في `panel_sources`) كله **shared**؛ يُستثنى وحدات اللوحة الخاصة بالبائع `admin-waqs*.js` (owner_only: تعيش في شجرة اللوحة ولا تُشحن).
- `CODEOWNERS` مولَّد؛ كل المراجعين اليوم حساب واحد (`@saberbalbouzi-ui`)، و**لا فرق وهمية** (CODEOWNERS يصبح غير صالح إن ذُكر فريق غير موجود). عند وجود مراجعَين فعليين يُعدَّل `reviewers` فقط ويُعاد التوليد؛ ومسارات shared تطلب مراجِعي النطاقين.

## 3) CI: فلاتر بالنطاق دون تجاوز الفحوص الإلزامية
**المشكلة:** `paths:` على مستوى المشغّل يجعل الفحص الإلزامي «معلَّقاً» (Pending) عند تجاوزه فتتعطل الدمجات أو — إن لم يكن إلزامياً — يمرّ التغيير دون اختباراته.
**الحل المطبَّق:**
1. **`tests.yml` يبقى الاختبار الشامل المشترك** (push على كل الفروع + pull_request، بلا أي فلتر).
2. **`scoped-ci.yml` الجديد** بلا `paths:` أبداً. وظيفة `scope` تحسب النطاق بـ`ownership.py scope` من فرق `base…HEAD`، ثم:
   - `sabyor`: بناء حزمة Pages بأمر Cloudflare نفسه (`make-package.py` + `verify-package.py` + `test-package.js`)، تطابق الموقع العام، الموزّع، ترجمة لوحة المدير العام (كلها محلية وسريعة: أقل من ثانيتين لكل بناء/فحص عند التجربة).
   - `alyssum`: المخزون والدفع وجدول الشحن وحزم المنتجات (محلي سريع).
   - `ownership`: فحص الملكية واختباراتها.
   - **`scoped-gate`**: يعمل دائماً (`if: always()`) ولا يمرّ إلا إن كانت **كل** الوظائف `success` — لا «skipped» ولا «cancelled».
3. التخطي **على مستوى الخطوة فقط** وبصيغة فشلها آمن: `if: needs.scope.outputs.sabyor != 'false'`؛ فإن فشل `scope` أو غاب خرجه أو لم يتوفر `base` ← **تشغيل الكل**. تغيير ملف مجهول المالك أو في المشترك ← يشغّل النطاقين.
4. `seo.yml` وحده يحمل `paths:` (يُودِع على `main` فقط ولا يعمل على PR) ومعفى **بنص صريح** في `ownership.json` لا بصمت.

**الفحص الإلزامي الموصى بتفعيله (إعداد GitHub لاحق بإذن S1-b؛ لم أغيّر حماية الفرع):** `scoped-gate` + وظائف `tests.yml` الحالية + `freeze` (panel-freeze). حالة حماية الفرع الحالية **غير متحقَّقة** (GitHub يرفض قراءتها عبر الوسيط، 403).

## 4) خريطة مصدر اللوحة والمحرر وكيف يستعملها كل جانب
### 4.1 المصدر (كله `shared`)
| المكوّن | المسار | ملاحظة |
|---|---|---|
| صفحة اللوحة | `admin.html` | مولَّدة من المصادر عبر `scripts/build-admin-pb.py` (`admin-pb.js` أيضاً)؛ مجمَّدة بـ`PANEL_FREEZE`/`panel-freeze` |
| منطق اللوحة | `assets/js/admin-*.js` (111 ملفاً) | منها `admin-waqs*.js` خاصة بالبائع (owner_only) |
| أنماط اللوحة | `assets/css/admin-*.css`، `assets/css/{style,laura}.css` | |
| مطوّر الصفحات | `scripts/pagebuilder*.js` (23 ملفاً) | يصل كل العملاء عبر `shared-files.json` |
| محرر التصميم | `editor/**` (24 ملفاً: core/ui/ai/vendor) | يُفتح من اللوحة |
| قوالب الصفحات | `assets/pages/templates/**` + `assets/img/tpl/**` | قالب أليسوم وهبوط العسل owner_only |
| قائمة ما يُشحن | `shared-files.json` (497 shared · 3 مجموعات owner_only · 4 local) | المصدر الوحيد لما يصل العميل وما يبقى محلياً |
| بناء الحزم | `scripts/make-template.py` (`--kind physical|digital|ask|web`، `--target github|php`، `--update --remote`) | يستبعد owner_only ويفحص تسرّب هوية البائع |
| الإصدارات | `scripts/release.py` → `releases/<الإصدار>/update.zip` + `latest.json` الموقَّع + `releases/pubkey.pem` | القناة: `https://raw.githubusercontent.com/saberbalbouzi-ui/alyssumdz/main/releases` |
| مستقبِل التحديث | `platform/php-edition/api/index.php` (مرآة shared-files، يتحقق من التوقيع) | لا يكتب إلا الملفات المشتركة |

### 4.2 من يستهلكه اليوم
| المستهلك | كيف | تبعية للمستودع |
|---|---|---|
| **ALYSSUM** (`alyssumdz.com/admin.html`) | يخدم المصدر نفسه من GitHub Pages؛ تحفظ اللوحة محتوى المتجر مباشرة في المستودع | مصدر وهدف في آن |
| **عملاء PHP** | حزمة `update.zip` موقَّعة تُجلب عبر القناة أعلاه | **تبعية صلبة على المسار `raw.githubusercontent.com/saberbalbouzi-ui/alyssumdz/main/releases`** (محفوظ في إعداد كل موقع) |
| **مواقع تجّار SABYOR المنشورة** | `publish-site.yml` ← `make-template.py --target php --kind <النوع من التذكرة>` ← `publish-site.py` | يبني من `main` في هذا المستودع |
| **لوحة المدير العام (`/dashboard`)** | كود مستقل في `scripts/sabyor/dashboard/**` (لا يستعمل لوحة المتجر) | لا تبعية على اللوحة المشتركة |
| **دخول مستأجر SABYOR** | `SABYOR_PANEL_URL=https://alyssumdz.com/admin.html` (3 مراجع في `scripts/sabyor`) | **تبعية على أصل ALYSSUM** |

## 5) تصميم التوزيع الموحَّد (مصدر واحد بلا نسخ مستقلة) — تصميم فقط، غير منفَّذ
**المبدأ:** اللوحة والمحرر يُبنيان **مرة واحدة** من مصدر واحد إلى **«حزمة لوحة» (Panel Bundle) مُرقَّمة وموقَّعة**، وكل المستهلكين يستهلكون الحزمة نفسها ولا يلمسون الشجرة.

1. **المخرج:** `panel-bundle-<x.y.z>/` + `manifest.json` (قائمة الملفات بـ`sha256`، النسخة، التوافق: `kinds` المدعومة web/physical/digital/ask، `min_php`) + توقيع بنفس مفتاح `releases/pubkey.pem` (لا مفتاح جديد). الحزمة الحالية `update.zip` هي أصلاً هذا المخرج؛ التصميم يوسّعه ليشمل ALYSSUM ومواقع SABYOR المنشورة لا عملاء PHP وحدهم.
2. **ALYSSUM:** يستهلك **إصداراً مثبَّتاً** من الحزمة (نسخة في المستودع تُحدَّث بأمر `sync-panel` يتحقق من `sha256`) بدل أن يكون هو المصدر؛ يبقى `owner_only` (واتساب/رقية/قالب أليسوم) إضافات محلية تُحمَّل فوق الحزمة.
3. **مواقع SABYOR المنشورة:** `make-template.py` يقرأ **الحزمة المثبَّتة** لا الشجرة، فلا يتغير موقع منشور إلا برفع إصدار الحزمة.
4. **عملاء PHP:** كما هم (قناة موقَّعة)، لكن **عنوان القناة يُفصل عن المستودع** (نطاق/مسار ثابت مثل `updates.sabyor.com`) قبل أي نقل.
5. **ممنوعات تفرضها الاختبارات (موجودة جزئياً الآن):** لا ملف sabyor-only في `shared-files.json` (فحص O2/N8)؛ لا تعديل يدوي لمخرجات مولَّدة؛ `panel-freeze` يبقى إلى أن يُرفع.
6. **التجميد:** تعديلات اللوحة تبقى بحاجة `[panel-ok]` + قرار المالك (القاعدة الحالية).

**المخاطر:** (أ) أي تغيير على مسار القناة يقطع تحديث كل عملاء PHP؛ (ب) ALYSSUM يعتمد على اللوحة المباشرة اليوم (يحفظ إلى المستودع) فأي عزل يحتاج بديلاً لحفظ المحتوى؛ (ج) `shared-files.json` يمزج «ما يُشحن» و«ما يُستثنى» فيحتاج مخطط إصدار منفصلاً لاحقاً.

## 6) مسار انتقال المصدر إلى مستودع SABYOR (توثيق فقط — لا نقل الآن)
**الشروط المسبقة (كلها بإذن مستقل):** نتيجة S1-b؛ تثبيت عنوان قناة التحديث خارج `raw.githubusercontent…/alyssumdz`؛ نسخة احتياطية كاملة؛ فترة تجميد أعلنها المالك؛ قرار اسم المستودع والملكية.
| المرحلة | العمل | تراجع |
|---|---|---|
| M0 | `python3 scripts/ownership.py list sabyor` و`list shared` ← قائمة المسارات الموثَّقة؛ اختبار أن بناء Pages والحزمة يعملان من مجموعة (sabyor + مصدر اللوحة) وحدها في نسخة مؤقتة | لا أثر |
| M1 | إنشاء مستودع SABYOR وتفريغ `git filter-repo --paths-from-file` (يحفظ التاريخ) لمسارات sabyor + مصدر اللوحة والمحرر (D5) | حذف المستودع الجديد |
| M2 | في المستودع الجديد: CI الخاص (`scoped-ci` بنطاق sabyor + shared فقط)، `CODEOWNERS`، أسرار جديدة بدل المشتركة | — |
| M3 | ALYSSUM يصير مستهلك الحزمة (§5.2) بدل أن يكون المصدر؛ يُحذف منه كود sabyor بعد التحقق | إعادة المسارات من التاريخ |
| M4 | تحويل Pages `sabyor-site` إلى المستودع الجديد (وقيد مسارات البناء)؛ وقناة التحديث إلى العنوان الثابت | إرجاع ربط Git القديم |
| M5 | تحديث `SABYOR_PANEL_URL` ومراجع `alyssumdz.com/lp/...` (487 رابطاً) | إعادة الروابط |
| M6 | مراقبة أسبوعين ثم أرشفة المسارات القديمة | — |

**ما يُحتفظ به ولا ينتقل:** صفحات المتجر الحي وبياناته (alyssum)، `CNAME` وGitHub Pages لـalyssumdz.com.

## 7) اختبارات الحماية ونتائجها
**CI على GitHub Actions: 18/18 أخضر على الإيداع `45782e294`** (tests.yml كاملة بما فيها NEXUS وUI والـweb، و`scoped-ci`: scope · ownership · sabyor · alyssum · scoped-gate). اكتشف CI أول مرة خطأين في إعدادي وأُصلحا: (1) `test-package.js` يحتاج Playwright (كان يعمل محلياً فقط)، (2) `ubuntu-latest` صار 26.04 ولا يدعمه Playwright 1.56 فثُبِّتت الوظيفة على `ubuntu-24.04` كوظائف المتصفح في tests.yml. ثغرة قديمة أُغلقت: **اختبار حزمة Pages في متصفح حقيقي لم يكن يعمل في أي workflow** وأصبح يعمل على كل دفعة.
`scripts/test-ownership.py` = **65/65**. أهم الاختبارات السلبية:
| الاختبار | ما يثبته |
|---|---|
| N1 ملف بلا مالك | ملف جديد غير مصنَّف يكسر CI |
| N2 CODEOWNERS يدوي | تعديل يدوي يُرفض |
| N3/N4 نقل `admin.html`/`admin-*.js` إلى نطاق آخر | مصدر اللوحة لا يخرج من shared |
| N6/N7/N8 shared-files | لا ملف sabyor/alyssum-only يُشحن للعملاء، ولا owner_only يصير shared |
| N10/N11 `paths:` في tests.yml | إضافة فلتر يُرفض، ومع الفلتر كان تغيير ALYSSUM **سيتخطى** الشامل (يثبت ضرورة المنع) |
| N12 `if` على مستوى job | تخطي الفحص بالاسم يُرفض |
| N15 `scoped-gate` ناقص | غياب وظيفة من البوابة يُكشف |
| N16 كل workflows | لا `paths:` على push/PR إلا `seo.yml` المعفى صراحةً |
| S1–S7 النطاق | تغيير sabyor وحده لا يُشغّل alyssum (لكن tests.yml الشامل يعمل دائماً)؛ تغيير اللوحة يشغّل الاثنين؛ مجهول المالك أو base مفقود = تشغيل كامل |
| P4 | أي تغيير (sabyor/alyssum/مشترك) يشغّل `tests.yml` و`panel-freeze` و`scoped-ci` |

انحدار محلي: `test-workflow-policy.py` 26/26، `package-audit` 25/25، `test-deploy-guard` 23/23، `test-publish-site-kind` 87/0، `test-web-server-gate` 23/23، وبناء/فحص حزمة Pages (`verify-package` 42/0، `test-package` 99/0)، الموزّع، ترجمة اللوحة (1067/0 مشاكل)، المخزون/الدفع/الشحن.

## 8) تصحيحات على S0 اكتُشفت أثناء S1-a
- `.github/workflows/sabyor-pages.yml` **ملف فارغ بلا مهام** (8 أسطر: مشغّل `workflow_dispatch` بلا `jobs`) منذ إزالة مهمة النشر (سياسة W1). التشغيلات الـ39 المذكورة في S0 تاريخية؛ **بناء sabyor.com يتم داخل Cloudflare Pages** بأمر البناء فقط، لا في GitHub. وقد سدّت وظيفة `sabyor` في `scoped-ci.yml` هذه الفجوة (نفس أمر البناء يُجرَّب على كل دفعة). **لم أحذف الملف** (ممنوع في S1-a)؛ أقترح حذفه في S1-b.
- لا يوجد `sabyor-tests.yml` (ذُكر خطأً في بعض ملاحظات سابقة).

## 9) المخاطر المتبقية
1. **X1 ما زال قائماً:** Pages `sabyor-site` يُعاد بناؤه مع كل دفعة على `main` ولكل فرع؛ علاجه تغيير إعداد Cloudflare (S1-b) وليس ملفات.
2. **حماية الفرع غير متحقَّقة** ولا تغيَّرت؛ ما لم تُضَف `scoped-gate` وفحوص `tests.yml` كـrequired فالفحوص استشارية.
3. **المراجِع واحد:** CODEOWNERS لا يحقق فصل المراجعة فعلياً قبل وجود مراجعَين.
4. **`/assets/js/**` و`/assets/data/**` افتراضيهما shared** (تقدير متحفظ: يطلب مراجِعي النطاقين)؛ بعض ملفات المتجر فيهما (مثل `app.js`) لم تُفرَز لـalyssum لعدم وضوح استعمال العملاء لها.
5. **قناة تحديث PHP مرتبطة بالمستودع الحالي** (§4.2) — شرط أول لأي نقل.
6. **`platform/worker/tenant-router.js`** (الموزّع القديم) مصنَّف shared بانتظار قرار حذفه.
7. **لم يُجرَّب:** سلوك CODEOWNERS الفعلي (لا يُتحقَّق منه إلا بـPR مع حماية فرع تطلب مراجعة المالك).

## 10) توصية S1-b (بإذن مستقل لكل خطوة حية)
1. **Cloudflare Pages `sabyor-site` (أعلى أثر) — تصحيح بعد قراءة S1-b: المعاينات معطَّلة أصلاً (`none`)، فالمطلوب مسارات المراقبة وحدها؛ التفاصيل في `S1B-CLOUDFLARE-PAGES-READ.md`.** الصيغة الأصلية: تعطيل بناء المعاينة لكل الفروع (أو تقييده بـ`sabyor/*`) وتحديد **Build watch paths** (`scripts/sabyor/**`, `lp/saber-digital-pro/**`, `platform/sabyor-router/**` وملفات الحزمة) كي لا تعيد تعديلات المتجر اليومية بناء sabyor.com. قراءة الإعداد الحالي ثم تغييره بإذنك.
2. **حماية الفرع `main`:** إضافة `scoped-gate` والفحوص الإلزامية الحالية، وتفعيل مراجعة CODEOWNERS عند توفر مراجِعَين.
3. **حذف** `sabyor-pages.yml` الفارغ (مستودع فقط).
4. **اختبار قناة التحديث:** إثبات أن تثبيت عنوان القناة خارج `raw.githubusercontent…/alyssumdz` لا يقطع عملاء PHP (بيئة اختبار فقط).
5. **تقدير تصنيف الملفات الافتراضي shared** (§9.4) على ملفات `assets/js` وبياناتها بعد مراجعتك.
