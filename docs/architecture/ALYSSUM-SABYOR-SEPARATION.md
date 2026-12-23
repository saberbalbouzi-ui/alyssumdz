# فصل ALYSSUM وSABYOR كمنتجين مستقلين (2026-12-23)

**القرار المعماري (صاحب المنتج):** alyssumdz.com موقع علامة ALYSSUM المستقل؛ sabyor.com مدخل منصة SaaS مستقلة (التجارة، Verify، Product Scout، Apps) بهوية وحساب موحّد واشتراكات وأرصدة وبنية بناء ونشر وأسرار خاصة. لا نشر ولا دمج إلى main ولا تغيير DNS/Cloudflare/GitHub Pages/قواعد البيانات/الأسرار ضمن هذا العمل: كله محلي على الفرع `claude/kind-volta-bm4uww`.

## 1) الحل: الملكية هي المصدر الوحيد
- `scripts/ownership/ownership.json`: كل ملف متتبَّع في Git له **مالك واحد** (`alyssum` | `engine` | `sabyor` | `repo` | `other`) وقائمة `publish_on` (أين يُنشَر اليوم). لا مالك افتراضي: ملف جديد بلا قاعدة **يُفشل الاختبار**.
- ترتيب القواعد: override ← المشتق من `shared-files.json` (`shared`→engine، `owner_only`→alyssum) ← أطول بادئة ← regex.
- كل ما يعتمد على الفصل **مشتق** من هذه الخريطة، لا قوائم يدوية: مخرجات ALYSSUM (`scripts/build-alyssum-site.py`، قائمة سماح)، فلاتر `paths` في الـworkflows (`workflow_paths.py`)، خريطة الموقع (`seo.py`)، واختبارات العزل.

| المالك | المعنى | ملفات | يُنشَر اليوم |
|---|---|---:|---|
| `alyssum` | علامة المتجر: صفحات، منتجات، صور، هبوط، رقية، إعدادات محلية | 2751 | alyssumdz.com (7 أدوات ولّادة لا تُنشَر) |
| `engine` | محرّك التجارة المشترك: متجر ولوحة ومطوّر صفحات وقوالب وحزم العملاء وتحديثها (علامته «Sabyor Builder/Studio/Form») | 953 | alyssumdz.com (قناة التحديث) — **انتقالي** |
| `sabyor` | المنصة: Apps، Verify، sabyor-router، Product Scout/Packs، API وبوابة الشحن، `saas/`، وسطاء Supabase الخاصة بها | 1244 | sabyor.com (476 ملفاً: مصدر الموقع) · 36 ملفاً ما زالت على alyssumdz.com (انتقالي) · الباقي بلا نشر ساكن (Workers/Edge) |
| `repo` | حوكمة وأدوات تطوير ووثائق وCI (لا تُنشَر) | 691 | — |
| `other` | IMAGINIA (`docs/dream-city`) | 23 | — |

## 2) ما فُصل فعلاً
1. **نشر ALYSSUM = قائمة سماح من الملكية** (3630 ملفاً)؛ حُذفت قائمة الاستثناء. ما يملكه SABYOR ولا يُنشَر على alyssum (1208 ملفاً) لا يصل المخرجات ولو أُضيف مستقبلاً.
2. **دورة اختبار SABYOR مستقلة** `sabyor-tests.yml` (المنصة، Verify، Scout، بوابة الشحن، حراسات البيئات، موقع sabyor.com) وانتقلت إليها خطوات المنصة من `tests.yml`. `sabyor-pages.yml` كان مبتوراً (8 أسطر بلا jobs؛ التزام fa9b531) فأُعيد كتابته: بناء + فحص + أرتيفاكت، يدوي.
3. **فلاتر `paths` مولَّدة** في `tests.yml` و`sabyor-tests.yml` و`alyssum-pages.yml`: تغيير ملف يملكه SABYOR وحده لا يُطلق اختبارات ALYSSUM ولا نشره، وتغيير ALYSSUM/المحرّك لا يُطلق اختبارات SABYOR. `seo-refresh` لا يُطلَق من صفحات SABYOR (`!lp/saber-digital-pro/**`) وسيو ALYSSUM يقرأ الملكية لاختيار صفحات الهبوط.
4. **بطاقة Sabyor أُزيلت من `assets/data/static-pages.json`** (قائمة صفحات لوحة ALYSSUM): كانت تشير إلى صورة لا تُنشَر بعد الفصل؛ الكود يتحمّل القائمة الفارغة (`Array.isArray(js) ? … : []`) ولا يمسّ ملفات اللوحة المجمَّدة.
5. **ماسح الحواف** `scripts/ownership/edges.py` + سجل `edges.json`: كل حافة بين المشروعين (172) لها قرار وسبب ومخرج؛ **حافة جديدة غير مسجَّلة تُفشل الاختبار** (اتجاهان).

## 3) التبعيات: ما أُزيل وما بقي (172 حافة)
| النوع | العدد | القرار | السبب والمخرج |
|---|---:|---|---|
| إزالة | — | بطاقة Sabyor في قائمة صفحات اللوحة؛ قائمة الاستثناء اليدوية؛ تشغيل اختبارات المنصة من دورة المحرّك؛ نشر صفحات SABYOR تحت alyssumdz.com (عند التفعيل) | تقدّمت إلى الملكية |
| PUB: ملك sabyor منشور على alyssum (36) | 23 `D-PUB-SAAS` + 13 `D-PUB-SCOUT` | **انتقالي** | أدوات المزوّد `saas/*.js` وواجهات scout/packs تحمّلها لوحة المحرّك من alyssumdz.com؛ تخرج بتغيير `publish_on` فقط حين تُخدَم من sabyor.com (P3 في MIGRATION-SABYOR-COM) |
| A-in-S: ملف sabyor يذكر ALYSSUM (112) | 63 `D-SITE-PANEL` · 25 `D-PLATFORM-TENANT` · 23 `D-SITE-TEXT` · 1 اختبار | `SITE-PANEL` انتقالي | صفحات SABYOR تحيل إلى لوحة التجارة على alyssumdz.com (`SABYOR_PANEL_URL`) إلى أن تُخدَم اللوحة من نطاق sabyor؛ باقي الحواف تهيئة مستأجر/نص |
| S-in-A: ملف ALYSSUM/المحرّك يذكر SABYOR (12) | 8 حوكمة · 2 `D-SCOUT-PANEL` · 2 نص | مقبولة | لوحة المحرّك تفتح Product Scout (واجهة SABYOR) وتشحنها `shared-files.json`؛ الباقي أدوات الفصل نفسها ومقالات المساعدة |
| DEP-A: متجر ALYSSUM يستدعي المنصة (12) | `D-STORE-PLATFORM`، `D-TEST-FIXTURE` | **اختيارية** | `abandoned-cart/platform-order/tryon-shopper/digital-checkout` تعمل **فقط** إن ضُبط `PLATFORM_URL` والمفتاح؛ ثبت بالتشغيل أنها لا تستدعي المنصة ولا تخطئ بإعداد فارغ. لا حساب ولا رصيد ولا قاعدة SABYOR في واجهة المتجر |

علامة «Sabyor Builder/Studio/Form/Page Builder» في اللوحة اسم تجاري للمحرّك (`D-BRAND`)، لا اعتماد تشغيلي.

## 4) إثبات الاستقلال (نتائج فعلية، `python3 scripts/ownership/test-independence.py`: 39 ناجح / 0 فاشل)
- **بناء ALYSSUM:** في شجرة مؤقتة تُشوَّه (أو تُحذف) كل ملفات SABYOR غير المنشورة (1208) → المخرجات (3630 ملفاً) **متطابقة بايتاً** مع البناء الأصلي.
- **بناء SABYOR:** في شجرة تُشوَّه (أو تُحذف) فيها كل ملفات ALYSSUM والمحرّك والحوكمة → `build.py --check` وحزمة sabyor.com (295 ملفاً) وفحص `verify-package` تنجح و**متطابقة بايتاً** مع المرجع؛ و`test-package.js` ينجح (PASS=99).
- **CI:** على 1208 ملف SABYOR-وحده لا يُطلق أي منها اختبارات ALYSSUM ولا نشره؛ وعلى 3704 ملف ALYSSUM/محرّك لا يُطلق أي منها اختبارات SABYOR (تقييم بدلالة GitHub: الأخير المطابق يحسم، `!` ينفي). لا workflow دفع/PR بلا فلتر ملكية إلا `panel-freeze` (حارس تجميد خفيف).
- **اختبارات سلبية (mutation):** جعل `platform/verify` منشوراً على alyssum ← 3 إخفاقات؛ ملف جديد بلا مالك ← إخفاق؛ العبث بفلتر `tests.yml` ← إخفاقان؛ ذكر SABYOR في ملف ALYSSUM أو ALYSSUM في كود SABYOR ← حافة جديدة تُكشَف.
- بقية الحراس: `test-alyssum-isolation.py` (خادم حقيقي على المخرجات: 22 رابط SABYOR → 404، 11 رابط ALYSSUM → 200، مطابقة blob لـ138 ملف لوحة)، `test-workflow-policy.py` (W1–W9 على كل الـworkflows بما فيها الجديد).

## 5) خطة الانتقال إلى فصل كامل (لم تُنفَّذ؛ كلها تحتاج قراراً/إذناً)
| م | الخطوة | يحتاج |
|---|---|---|
| M1 | تفعيل نشر ALYSSUM من المخرجات (`alyssum-pages`: متغيّر `ALYSSUM_PAGES_ACTIONS` + مصدر Pages = GitHub Actions) | دمج إلى main + إعدادات GitHub |
| M2 | تحويل 301 من `alyssumdz.com/lp/saber-digital-pro/*` إلى sabyor.com | Cloudflare (حساب ALYSSUM) |
| M3 | نشر موقع sabyor.com الكامل (`dist/sabyor-site.zip`) | Cloudflare Pages (حساب SABYOR) |
| M4 | نقل `saas/` وواجهات Scout/Packs إلى sabyor.com ثم تغيير `publish_on` فقط | M3 |
| M5 | نطاق للوحة التجارة تحت sabyor ثم تبديل `SABYOR_PANEL_URL` | قرار نطاق + M3 |
| M6 | تحويل `platform/` وSABYOR إلى مستودع مستقل (`git subtree split --prefix=platform` + مجلدات SABYOR) مع ownership.json مصدراً لقائمة النقل | قرار المالك؛ `engine` يُحسم مالكه (الهدف المقترح: sabyor كمنتج SABYOR Commerce، وALYSSUM مستأجر) |
| M7 | فصل مشروع Supabase لـSABYOR (اليوم مشروع واحد مشترك: `orders` بلا عمود مستأجر؛ `admins/is_admin()` مشتركة) وأسرار الوسطاء، ونقل نطاق المنصة `alyssumhub.fyi` إلى نطاق SABYOR | قرار إنتاجي منفصل + ترحيل بيانات |
| M8 | مصدر قناة تحديث العملاء (اليوم `alyssumdz.com/shared-files.json` وحزم `releases/`) | يتبع قرار `engine` |

## 6) قرارات مطلوبة منك وما لم يُجرَّب
1. **مالك `engine`** (متجر+لوحة+قوالب+قناة التحديث): الاقتراح sabyor (هو SABYOR Commerce) مع بقاء ALYSSUM عميلاً أول. إلى أن يُحسم يبقى منشوراً على alyssumdz.com ولا يُغيَّر شيء.
2. تفعيل M1 ثم M2/M3 (إجراءات إنتاج مستقلة).
3. **لم يُجرَّب:** تشغيل الـworkflows الجديدة على GitHub فعلياً (دلالة `paths` مع `!` قيست محلياً بمحاكٍ لقواعد GitHub لا على الخادم)، وسلوك `upload-pages-artifact@v3` مع الملفات المخفية، وأي شيء على Cloudflare/Supabase الحيّين. وملاحظة: فلاتر المسارات قد تجعل فحصاً مطلوباً في حماية الفرع «معلّقاً» إن وُجدت حماية بفحوص إلزامية (لم أطّلع على إعداداتها).
4. ملاحظة نظافة: `scripts/__pycache__/*.pyc` متتبَّعة في Git (تبقى ملكية repo، بلا نشر في الفصل الجديد).
