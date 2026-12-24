# Sabyor — صفحة هبوط ثلاثية اللغة داخل موقع أليسوم

المخرجات (ملفات ثابتة تُلتزم كما هي، بلا خطوة بناء في المتصفح):

| الرابط | الملف |
|---|---|
| `/lp/saber-digital-pro/` (EN، الافتراضية) | `lp/saber-digital-pro/index.html` |
| `/lp/saber-digital-pro/fr/` | `lp/saber-digital-pro/fr/index.html` |
| `/lp/saber-digital-pro/ar/` (RTL كامل) | `lp/saber-digital-pro/ar/index.html` |
| `/lp/saber-digital-pro/apps/` (+`fr/` `ar/`) | مركز **SABYOR APPS** (`core/apps.py`، قالب خاص `a-hdr`؛ `pages.json` id=`apps`)، كتالوجه `content/apps-catalog.json` ونصوصه `content/apps.json`. مرتبط من ترويسة الموقع العام (سطح المكتب + قائمة الجوال) ومن عمود «الاستوديو» في التذييل (قرار صاحب المنتج؛ مفتاح `nav.apps` و`footer.apps` في `content/{en,fr,ar}.json`، المسار من `rel_to` في `core/components.py::apps_link`)؛ وأول رابط في ترويسة المركز «الموقع» (`apps.json ← nav.site`) يعود إلى رئيسية الموقع العام بينما يبقى الشعار رابط المركز. |
| `/lp/saber-digital-pro/apps/product-scout/` و`/apps/account/` | صفحتا Product Scout وتطبيقاتي (noindex) داخل المركز نفسه |
| `/lp/saber-digital-pro/apps/sabyor-verify/` (+`fr/` `ar/`) | تطبيق **SABYOR Verify** الثاني في المركز بنفس آلية Product Scout (`pages.json` id=`apps_verify`، أقسام `verify_*` في `core/apps.py`، نصوصها `content/apps.json` ← `pages.verify` وبطاقة الكتالوج `items.sabyor-verify`). حالتها الصادقة: وصول مبكر (beta)؛ بريدي موب فحص آلي؛ CCP قيد التجربة بمراجعة يدوية (لا تأكيد آلي مفعَّل بعد)؛ لا أسعار ولا أرقام استخدام ولا لقطة شاشة. زر «افتح» الحي = بطاقة SSO (انظر أدناه)؛ زر الطلب = واتساب. |

الأصول: `lp/saber-digital-pro/assets/` (`css/site.css`، `js/site.js`، `img/` صور WebP/AVIF، خطوط woff2 محلية OFL، `og-*.jpg`، `favicon.svg`). لا مكتبات ولا طلبات لطرف ثالث.

## البنية
- `content/{en,fr,ar}.json` — كل النصوص (البنية متطابقة تماماً ويفحصها `test.js` كاختبار «parity»؛ `*كلمة*` في العناوين = إبراز بلون الحملة). أقسام الصفحة (تصميم بصري مختصر للهاتف أولاً): هيرو (الرسالة + صورة استوديو سينمائية + CTA)، الخدمات (٩ بطاقات بمشهد صوري لكل خدمة في ٣ مجالات، ٤ بشارة «الأكثر طلباً»، تفاصيل كل خدمة داخل `<details>` وزر يختارها في النموذج)، الحلول (٤ مشاهد أجهزة توضيحية: عقارات، عيادة، متجر، لوحة تحكم؛ وسم «نموذج توضيحي» + تعليق زجاجي من `mock` على كل صورة)، منهج العمل (شريط صوري بأربعة عناصر مرقّمة + ٤ مراحل بنقطة اعتماد)، لماذا Sabyor (صورة تحريرية + ٦ + عيّنة اللغات + القطاعات)، الأسئلة الشائعة، التواصل. الصور: ١٦ مشهداً سينمائياً بهوية واحدة (غرافيت داكن + لمسة ليمونية، بلا نصوص ولا أشخاص ولا شعارات) تُحوَّل بـ `make-images.py` إلى WebP + AVIF بعدة عروض في `lp/…/assets/img/` ويقرؤها `build.py` من `images.json` لتوليد `<picture>` مع srcset وأبعاد صريحة؛ الهيرو eager (`fetchpriority=high`) وغيره lazy. الأصول الخام خارج المستودع. نصوص `alt` في ملفات المحتوى الثلاثة (`hero.visual.label`، `services.list[].alt`، `work.cases[].alt`، `approach.visual.alt`، `why.visual.alt`).
- **ترويسة تتكيّف:** `js/site.js` (`fit()`) يضيف `html.hmin` حين لا يتسع صف الترويسة لروابطه (لغة أطول، رابط Apps، حساب مسجَّل «مواقعي/حسابي») فتُطوى القائمة إلى زر القائمة (قواعد `html.hmin` في `css/site.css` مطابقة لقواعد ≤1080) بدل التفاف/تداخل مشوّه؛ على 1600 تظهر قائمة سطح المكتب بكل اللغات، وعلى الأضيق (≈1280 في en/fr) زر القائمة. عرض الترويسة الأقصى 1400px وروابطها `nowrap`.
- `css/site.css` — نظام التصميم (خصائص منطقية فقط: يعمل LTR وRTL من ملف واحد).
- `js/site.js` — تفاعلات بلا مكتبات (قائمة الجوال، كشف عند التمرير، مبدّل اللغة الذي يحفظ القسم، التحقق من النموذج).
- `build.py` — نقطة الدخول (CLI فقط): يولّد الصفحات الثلاث (+ `seo-urls.txt` لخريطة الموقع، يلتقطه `scripts/seo.py`). `python3 scripts/sabyor/build.py --check` يبني في الذاكرة ويقارن مع الملتزم بايتاً ببايت (خروج 0 مطابق / 1 مع قائمة الفروق).
- `pages.json` — سجلّ الصفحات (`id`، `path` فارغ للرئيسية، `indexable`، `sections`)؛ اليوم `home` فقط. إضافة صفحة لاحقاً = مدخل هنا + دوال أقسامها في `core/sections.py` (`SECTIONS`) دون لمس منطق الكتابة.
- `core/` — المنطق (إعادة هيكلة P0 بمخرجات مطابقة بايتاً ببايت للنسخة السابقة): `config.py` (مسارات/ثوابت/محمِّل المحتوى/روابط الصفحات)، `components.py` (رموز، head/JSON-LD، ترويسة، تذييل، `pic`)، `sections.py` (أقسام الصفحة)، `render.py` (بناء `{مسار: بايتات}` ثم كتابة/مقارنة).
- `make-tools.py` — يولّد `content/tools.json` (إضافات المتجر + أدوات ستوديو Design بثلاث لغات) من `assets/data/tools-catalog.json` لقسم «الأدوات» في `/ecommerce/`؛ أي أداة جديدة في الكتالوج تحتاج اسماً إنجليزياً في القاموس داخله وإلا يفشل.
- `make-landing-demo.py` (+ `make-landing.js` و`demo-src/`) — يولّد صفحة الهبوط التجريبية الحقيقية `demo/landing-{ar,fr}.html` بمُصيِّر مطوّر الصفحات نفسه (`PB.fullHtml`) مع نموذج الطلب الحقيقي داخلها (إطار إلى `demo/form-*.html`)؛ يلزم قبله `make-demo.py` وخادم من جذر المستودع على 8766. لقطتا الهاتف `img/ecom/landing*.webp` تُلتقطان من هذه الصفحة نفسها. تصميم `demo-src/landing.json` مأخوذ من أفضل صفحة هبوط في المنصة (قسم الهيرو بعنوان كبير وشارة عائمة وشريط المزايا والعدّادات وقسم الطلب) بمحتوى محايد لمنتج تجريبي بلا أي أثر لأليسوم؛ صورة الهيرو `demo-src/hero-serum.webp` مركّبة من القصّ المحايد `demo-src/serum-cutout.webp`.
- `make-images.py` — يحوّل الأصول الخام إلى WebP/AVIF (`python3 scripts/sabyor/make-images.py <مجلد-الأصول>`) ويكتب `images.json`.
- `og.js` — صور المشاركة 1200×630 (صورة الهيرو خلفية) بنفس الخطوط (تُضمَّن كـ data: URL لأن `setContent` لا يقرأ file://). `test.js` — اختبارات القبول (Playwright + axe).
- `social.json` — روابط التواصل الاجتماعي للتذييل `{"LinkedIn": "https://…"}`؛ فارغ الآن فلا يظهر شيء (لا روابط وهمية).

## التعديل
```
# عدّل content/*.json أو css/site.css أو js/site.js ثم:
python3 scripts/sabyor/build.py
NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/og.js     # إن تغيّر العنوان/الوسوم
```
تغيير النطاق (canonical/hreflang/OG/JSON-LD): `SABYOR_BASE=https://نطاقك/مسار python3 scripts/sabyor/build.py`.

## الاختبار
```
python3 -m http.server 8765        # من جذر المستودع
NODE_PATH=/opt/node-tools/node_modules SABYOR_AXE=/path/to/axe.min.js node scripts/sabyor/test.js
```
يغطي: تطابق مخطط ملفات المحتوى الثلاثة، SEO وhreflang وJSON-LD، «لا إثباتات مختلقة» (أعداد/تقييمات/جوائز/شهادات) وإفصاح العيّنات، بنية الأقسام وعدّ العناصر، عرض الهاتف 360/390/430 (خط ≥ 16px، لا قص، عمود واحد)، الصور (١٦ بـ picture/AVIF+WebP وأبعاد وalt بلغة الصفحة؛ الهيرو فقط eager)، حياد جغرافي (لا اسم دولة/مدينة/منطقة في أي نص أو alt أو بيانات منظّمة)، ميزانية الأداء (الهيرو + ≤ 6 صور قريبة من الشاشة ≤ 120KB، ≤ 12 طلباً، ≤ 450KB، إزاحة التخطيط ≈ 0)، الروابط والمراسي، عدم وجود تمرير أفقي من 320 إلى 1920، RTL، لوحة المفاتيح، مبدّل اللغة، النموذج بحالاته (٤ حقول مطلوبة وحقلان اختياريان، حالة «جاهز — لم يُرسَل بعد»، لا إرسال تلقائي، ٩ أزرار خدمة تختار خدمتها)، عرض الجوال (هيرو داخل أول شاشة، بلا تجاوز عند 390 و320، أهداف لمس ≥ 36px)، قائمة الجوال، تقليل الحركة، بلا JavaScript، وaxe (WCAG 2.2 AA).

## SABYOR Apps: بطاقة التطبيق الحيّة والمسارات
- **إضافة تطبيق جديد:** مدخل في `content/apps-catalog.json` + `items.<id>` بثلاث لغات في `content/apps.json` (`validate()` في `core/apps.py` يفحص تطابق المفاتيح) + صفحة في `pages.json` وأقسامها في `APPS_SECTIONS`/`CTX` بـ`core/apps.py`؛ لا كتالوج موازٍ في `core/sections.py`.
- **البطاقة** (`js/apps-card.js`، تُشحن كـ`assets/js/apps-card.js` ضمن `ASSETS` في `core/account.py`) في قسم `verify_app` من صفحة `apps_verify` فقط: تستعمل جلسة `sabyor_session` عبر `window.SabyorAuth` (`portal-auth.js`؛ لا منطق جلسة ثانياً) وتنادي وسيط المنصة `POST <api>/functions/v1/sabyor-apps-proxy {method,path,body,idempotencyKey}` ← `{ok,status,data}` للمسارات `GET /v1/verify/app` و`POST /v1/verify/launch` و`POST /v1/verify/checkout` فقط. تعرض الاشتراك والباقات من النظام المركزي (لا محفظة ولا اشتراك موازٍ). حالات `data-state`: `signedout|loading|ready|disabled|error`. غياب الوسيط/الصلاحية (404/401/403/503 أو `path_not_allowed`) ⇒ «الخدمة غير مفعّلة على حسابك» + واتساب؛ انقطاع الشبكة/5xx ⇒ رسالة + «حاول مجدداً». الروابط https أو `http://localhost` المطلقة فقط. نصوصها من `pages.verify.card` وتُدمج كـJSON وقت البناء. CSS البطاقة (`.appcard`, `.ac-*`) في `css/apps.css`.
- **الحقن:** `core/render.py` يستدعي `account.inject_apps` لصفحة `apps_verify` وحدها وحين `SABYOR_ACCOUNT=1` فقط (ميتا `sabyor-api/key/lang` + `portal-auth.js` + `apps-card.js`)؛ بقية صفحات المركز (`/apps` و`/apps/product-scout` و`/apps/account`) لا تحقن حساباً فتبقى مخرجاتها كما في main. بلا حساب مفعَّل: محتوى الاحتياط رابط واتساب بلا سكربتات.
- **الدخول والعودة:** زر الدخول في البطاقة يحمل `?returnTo=appverify`؛ المفتاح في القائمة البيضاء `RT_KEYS` بـ`portal-auth.js`، وميتا `sabyor-url-appverify` في `render_account_page` تشير إلى `/apps/sabyor-verify/`.
- **حالة CCP في مكان واحد:** `apps.json` ← `pages.verify.ccp` = `{chip, st, d}` (رقاقة هيرو الصفحة وشارة قسم «طرق الدفع» ووصفها)؛ الرمز `@ccp` في رقائق البطاقة يُستبدل بـ`chip`. يفحص `test-verify-page.js` ألا يُكتب نص الحالة صلباً في غيره.
- **الاسم البديل `/apps/sabyour-verify`:** `deploy/_worker.js` يحوّله بـ301 إلى `/apps/sabyor-verify/` (الثلاث لغات، بأي شرطة طرفية، مع الاستعلام).
- **الاختبار:** `NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/test-apps-nav.js` (رابط Apps في كل صفحة عامة وبثلاث لغات وأربعة أحجام، الفتح المباشر لـ/apps/ و/apps/sabyor-verify/، بطاقة Verify، بلا تمرير أفقي ولا روابط ميتة؛ يبني إلى مجلد مؤقت ويشغّل المحاكاة) و`... test-apps.js` (اختبار main للمركز وProduct Scout وتطبيقاتي) و`... test-verify-page.js [مجلد_لقطات]` (صفحة Verify والبطاقة وبطاقة الكتالوج والتحويل؛ يبني إلى مجلد مؤقت ويشغّل `mock-auth-server.js` مع معالج وسيط محاكى؛ لا يلمس أي خدمة حيّة). أما الوسيط والـSSO وVerify الحيّة فلم تُختبر (غير منشورة).

## النموذج
نموذج من مرحلتين بلا خادم: (١) الحقول المطلوبة أربعة فقط — الاسم والبريد والخدمة وملخّص المشروع — أما الشركة والموقع فاختياريان داخل «أضف…»؛ (٢) بعد التحقق تُعرَض رسالة جاهزة بلغة الصفحة بعنوان «طلبك جاهز — لم يُرسَل بعد» ويختار الزائر بنفسه واتساب (`wa.me/213697236128`) أو البريد (`mailto:<EMAIL>` (من `core/config.py`)) أو النسخ؛ لا يُفتح شيء تلقائياً ولا تظهر علامة نجاح توحي بالاستلام. نص مساعد تحت الزر وقائمة «ماذا يحدث بعد ذلك» يشرحان ذلك. بلا JavaScript يعمل `action="mailto:…"` احتياطاً. لإرسال مباشر من الصفحة يلزم نقطة نهاية خادم (لم تُحدَّد).

الخط: Cairo المتغيّر (عربي + لاتيني، ملفان فقط ~65KB) (رخصة OFL في `assets/fonts/LICENSES.txt`).

## التعديل في المطوّر (اختياري)
تظهر الصفحة في «الصفحات» بوسم «صفحة ثابتة» (`assets/data/static-pages.json`) مع زر «تعديل» لكل لغة يفتحها في المطوّر بأقسامها الأصلية؛ «حفظ ونشر» يكتب `lp/saber-digital-pro/<lang>/index.html` مباشرة مع نسخة احتياطية `assets/pages/_conv/st-saber-digital-pro_<lang>.orig.html` (زر «استرجاع» يعيدها). **تحذير:** ملفات `lp/` مولَّدة من `build.py` — إعادة تشغيله تستبدل أي تعديل أُجري في المطوّر، فانقل التعديل الدائم إلى `content/*.json`.

## الإعدادات المركزية
- مسار المخرجات والرابط العام: `out.json` (`out_dir`, `public_base`) — يقرؤهما `core/config.py` وتقرؤهما الأدوات والاختبارات عبر `cfg.js`. يُغيَّران في مكان واحد عند نقل الصفحات إلى sabyor.com.
- بريد التواصل ورقم واتساب: `core/config.py` (`EMAIL`, `WA`)؛ الاختبارات تقرؤهما من `cfg.js` لا نصاً مكرراً.
- متغيرات البيئة: `SABYOR_ACCOUNT`, `SABYOR_SIGNUP_OPEN`, `SABYOR_SOCIAL`, `SABYOR_API_URL`, `SABYOR_API_KEY`, `SABYOR_BASE`, `SABYOR_TERMS_URL`, `SABYOR_PRIVACY_URL`, `SABYOR_PANEL_URL`؛ وللاختبارات `SABYOR_BASE_URL`, `SABYOR_AXE`, `SABYOR_BROWSER`. جلسة المتصفح: `sabyor_session`.
