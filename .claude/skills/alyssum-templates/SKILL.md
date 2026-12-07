---
name: alyssum-templates
description: إنشاء وتعديل قوالب المتجر والصفحات في أليسوم: مولّدات gen-templates، نصوص وبيانات القوالب، صفحات المنتج والفئات لكل قالب، المعاينات المصغّرة، التثبيت، وقواعد الصور. استعمله عند إضافة قالب أو تعديل شكله أو نسخ قالب.
---
# القوالب

**التوليد:** لا تعدّل JSON يدوياً. `python3 scripts/gen-templates.py` يقرأ `gen-templates-contact|order|store|niche|alyssum.py` + `tpl-parts.json` ويكتب `assets/pages/templates/<id>.json` + `index.json`. قالب جديد = `reg(...)` في أحد الملفات ثم أعد التوليد.

## قالب متجر كامل (cat:"store") يحتاج
1. `reg(...)` بعناصر المطوّر (`PIC/PH/IMG` للصور المحلية `assets/img/tpl/*.webp`، تأثيرات كدوال تنتج `set.fxs`).
2. `PACKS[id]` في `gen-templates-copy.py` (نصوص/منتجات/فئات تجريبية؛ بلا رقم واتساب حقيقي).
3. `PPAL` + `_HID/_FID` في `gen-template-products.py`/`copy.py` (ألوان صفحة المنتج والفئات، تنويع الهيدر/الفوتر).
4. معاينات: `NODE_PATH=/opt/node-tools/node_modules node scripts/gen-template-thumbs.js [id]` ثم ارفع `V` في admin-nav.js.
5. الملفات في `shared-files.json`.

## التثبيت والتطبيق
- `AdminNav.tplInstall/tplInstallHome/tplInstallProductsUi` + `ShopPages` (يعيد كتابة shop/account بهوية الرئيسية). صفحات المنتج: `tplSkinProduct` (CSS مقيّد `.pb-sec:not(:has(header.pb-hd,.pb-sf,.pb-tp))`). التفكيك من الأصل `*.orig.html` عبر `PBConvert.edit(...,{fresh:true})`.
- أقسام لها `slot` للصور و`grp` (top/main/bot) لتتعرف عليها `alyLocalize`.
- وضع التجريب `page.demo=true` يعرض بيانات القالب لا بيانات المتجر ويُصفَّر عند النشر.

## نسخ القوالب (PBClone)
تحليل التأثيرات في `pagebuilder-clone-fx.js` (`REGISTRY`)، وطلبات ما لا يدعمه المطوّر في `assets/data/fx-requests.json` — **اقرأه في بداية أي مهمة نسخ** ونفّذ الأكثر تكراراً. كل تأثير جديد يمرّ بـ`pushItem` باسم عربي وإعدادات. إضافة كروم في `extension/` (أعد بناءها بـ`build-extension.py` بعد أي تعديل).

## قواعد الصور والمحتوى
بلا علامات مائية/شعارات/علامات تجارية، ولا نساء بلا خمار، ولا جزء عارٍ غير الوجه واليدين (القوالب بصور رجال/منتجات). راجع كل صورة بصرياً بحجم كبير قبل إضافتها واذكر المصدر في `assets/img/tpl/CREDITS.md`.

## فخاخ
`::before/::after` للقسم محجوزان للتأثيرات (لا تجمع blobs مع wave). أسماء `@keyframes` بادئتها `k`. لا تضع `%` داخل نص يُنسَّق بـ`%` بلا `%%`. اللون الفاتح يأتي من `set.bg` لا CSS. لا هوامش سالبة جانبية على الجوال.

## تصميم بطبقات يخرجه الذكاء (PBSpec، v1.89.326)
> **v1.89.1733:** حُذفت واجهة «تصميم بطبقات» (الزر والنافذة `PBSpec.open`) نهائياً بقرار صاحب المتجر؛ تبقى وحدة `PBSpec` محرّكاً داخلياً يستعمله «منشئ الصفحات» (`PagePilotHybrid`) وMagic Layers (validate/toPage/generate/fillImages) فلا تُحذف. وحُذف أيضاً زر وإدخال «قالب جاهز: عسل التركيز» من اللوحة (ملفات القالب تبقى `owner_only`).

`scripts/pagebuilder-spec.js`: JSON بصيغة `alyssum-design/1` (أقسام ← طبقات text/heading/image/shape/button/icon/price/offers بمواضع بالبكسل المرجعي + shadow + effects) ← `validate` (تنظيف غير موثوق: ألوان/أرقام/روابط/مصادر صور) ← `toSections` (قسم قماش `scaled` وعناصر حرة `fx/fy/fwd/fh`، الظلال والتأثيرات في `set.fxs`) ← المطوّر. `PBSpec.prompt()` يبني تعليمات لأي نموذج. أي طبقة/تأثير جديد = أضفه في `cleanLayer` و`layerToWidget`/`effectFx` ثم `DOC` ثم `node scripts/test-spec.js`. فخاخ: `al` لا يعمل للعنصر الحر (استعمل fx `text-align`)، ومغلّف `.pb-fit` يقصّ الظل (`overflow:visible!important` عبر fx).

**v1.89.328 — تطوير PBSpec:** (1) `generate` مرحلتان: `planPrompt` ← `cleanPlan` (ألوان/أقسام/أصول) ثم `prompt(o,plan)`؛ فشل الخطة يعود لخطوة واحدة؛ `o.type` landing|banner و`o.colors`. (2) `autofix(spec)` يعمل داخل `validate` (إيقافه `validate(raw,{fix:false})`): حدود الصفحة، أدنى خط `ceil(11*dw/390)`، إنزال النص المتداخل (تقدير ارتفاع `estH`)، تكبير ارتفاع القسم؛ نتائجه `spec.fixes`. (3) `fillImages`: كاش `alyssum_spec_assets` بمفتاح `assetKey(وصف،مقاس،cutout)` (يُتحقق بـHEAD، `o.exists` للاختبار)، سجلّ `alyssum_spec_costlog` (بلا مبالغ في الواجهة)، `PBSpec.cancel()` وزر إلغاء، مهلة 150ث، محاولتان لكل صورة، والفشل محصور في الصورة. الصورة تحمل `set.aiPrompt/aiCut` لإعادة توليدها بعد إعادة الفتح. (4) طبقة `video` (src https mp4/webm، poster، autoplay) ← عنصر `video` (حقلا `poster` و`vauto` أُضيفا؛ التشغيل التلقائي `data-lz` يُحمَّل عند الظهور بـIntersectionObserver في RUNTIME_JS). (5) `group` ← `set.grp` مشترك داخل القسم، `locked` ← `set.locked`، `hidden` ← `hd/ht/hm`. (6) `page.specMeta` {format,v,at,plan,assets,fixes}. **لم يُبنَ:** وسيط خادمي لمفتاح Gemini (المفتاح في المتصفح)، تخطيط جوال مستقل (تصغير متناسب فقط)، تحويل عكسي صفحة ← مخطط.

## تأثيرات حركة الصفحة (مطوّر الصفحات)
- المحرّك في `scripts/pagebuilder.js`: قائمة `ANIMS` (21 حركة: ضبابية/قلب/كشف clip-path/قفزة/كلمة كلمة…)، مفاتيح العنصر `anim animDur animDelay animEase animTrig(load|repeat) animThr animSt`، تُنتج سمات `data-anim data-ae data-at data-thr` و`--ad --ade --st`؛ سكربت `RUNTIME_JS` يقسم النص كلمات (`pb-sw`، العربية كلمات فقط لئلا ينكسر الاتصال) ويراقب الظهور بـIntersectionObserver لكل عتبة، ويضيف `pb-done` بعد انتهاء حركات clip-path كي لا تُقصّ الظلال.
- اللوحة الجاهزة `scripts/pagebuilder-fx.js` (`PBFx`): أصناف `PRESETS` تعيّن حركة لكل دور (عنوان/نص/صورة/زر/بطاقة) وتتابعاً بين عناصر القسم، والقسم الأول `load`؛ لا تكتب فوق `ianim` الموجود؛ صنف «بدون» يمسح مفاتيح الحركة. ملف جديد = أضفه لقائمة `build-admin-pb.py`.
- قيود: `[data-anim]` لا يُطبَّق على الأقسام الحرة بـshape ولا html؛ لا تضع `filter`/`clip-path` عامة على `[data-anim].pb-in-view` (تكسر عناصر لها فلتر خاص) بل لكل حركة.

- **أسعار التوصيل لنموذج الطلب في صفحة هبوط:** خيار `fsc` في عنصر `orderorig` (ثاني خيار بعد المنتج) يكتب `oc.sc` في رابط الإطار (`zones`|`def`|`free`+`sh`/`ss`|مفتاح شركة) ويتجاوز `shipCo` للمنتج في هذه الصفحة فقط (`__OCSC`/`__OCPF` في app.js). اختبره بـ`scripts/test-ocship.js`. لا تعتمد على تعديل المنتج لصفحة بعينها: بيانات المنتج تصل بنشر منفصل وقد يتأخر.

## تحديث تركيب القوالب القديمة (تجربتا s-watches وs-tech، فرع feature/alyssum-theme-studio)
- التركيب الجديد (لا إعادة تلوين) يُكتب في `scripts/gen-templates-pilots.py` الذي يُنفَّذ **آخر** من `gen-templates.py` وبمولّد معرّفات معزول (`_pilot_begin/_pilot_end`): تعديله لا يبدّل معرّفات أي قالب آخر. عدّل القالب هناك لا في `gen-templates-wave2.py`.
- بمكوّنات المطوّر الأصلية فقط: أقسام `canvas` بعناصر حرة (`FR`) للهيرو، أقسام متدفقة بفصول متناوبة، منتجات `slider`/`tabs="cats"`، `progress`، `iconbox`؛ لا html/css مخصص ولا محرر بديل.
- `title()` في gen-templates-store يعيد **عموداً** (`C`)؛ داخل عمود آخر استعمل `*title(...)["widgets"]` وإلا نشأ عنصر بلا `type` (يفحصه `tests/pilot-editability.js` عبر `W.every(w => w.type)`).
- ترتيب مصفوفة `free` لا يحدّد الطبقة (يحددها `zi`)؛ ضع الكلمة المائية الكبيرة آخر القائمة كي يكون أول عنوان فيها هو العنوان الظاهر (تفترضه بطارية free-elements-qa T5/T13).
- عنصر أرفع من ~6px على الشاشة يغطي مقبض التحجيم مركزَه: يُحرَّك بأسهم لوحة المفاتيح لا بالسحب.
- لا تُحدَّث بقية القوالب القديمة قبل مراجعة صاحب المتجر للتجربتين.
- **الصور الأصلية مقدّسة:** لا تحذف ولا تستبدل صورة أصلية (ولا مرجعاً لها: منتج تجريبي، بلاطة فئة، خلفية) دون موافقة صريحة، ولا تُستبدل بصور أقل جودة أو غير ذات صلة. قبل تعديل أي مرجع صورة قارن الأصل (`git show <أصل>:…`) بالمقترح ووثّق السبب في `docs/pilots/IMAGE-AUDIT.md` (المسار، الأبعاد/الحجم، محتفَظ/مقصوص/مستبدَل، التدهور).
- **مرونة الاستبدال = حاويات لا تضحية بالصور:** `ratioframe(r)` (نسبة الإطار، **افتراضها نسبة الصورة الأصلية بلا قص**) + نقطة التركيز، و`cardratio("1/1")` لصور بطاقات المنتجات (1:1 كالأصل)؛ لا `crop` ولا ارتفاع ثابت يقصّ الصورة الأصلية. أي قص جديد يكون وسيطاً قابلاً للتعديل. تحقّق باستبدال كل الصور بأبعاد مختلفة ومقارنة ارتفاع الصفحة.
- الاختبار: `tests/pilot-editability.js` (تحديد/سحب/تحجيم/تدوير/تكرار/إخفاء/قفل بفأرة حقيقية، `PILOT_TPLS=...`) مع `tests/free-elements-qa.js` (`EQA_TPLS=...`).

## الدفعات (تحديث القوالب القديمة بعد التجربتين) — قواعد التنفيذ
- كل دفعة في ملف مولّد مستقل يُنفَّذ بعد `gen-templates-pilots.py` (الدفعة 1: `scripts/gen-templates-batch1.py`: s-jewelry s-cosmetics s-honey s-herbs s-fashion)، ويعيد استعمال `_pilot_begin/_pilot_reg/_pilot_demo/_pilot_end` و`FR/FT/FH/canvas/focus/ratioframe/cardratio/FRW`. لكل قالب مولّد معرّفات معزول فلا يتغيّر غيره.
- **المنصة تتجاهل `cols` على سطح المكتب** (`pagebuilder.js` يُلحق بعده قاعدة `auto-fill minmax(cardw)`): للتحكم بعدد أعمدة شبكة المنتجات استعمل `cardw` بحجم الحاوية (حاوية 1100px: 330 → 3 أعمدة، 250 → 4). ولا تستهدف `.pb-sc` في بلاطات الفئات (هو حاوية الشبكة) بل `.pb-sci` (البلاطة).
- قيم التابلت صريحة: `V(d, m, t)`؛ إن حُذف `t` ورث التابلت قيم سطح المكتب فيتداخل الهيرو الحرّ.
- **ثلاثية التمييز** (هيرو، عرض منتجات، سرد) لا تتكرر بين قالبين: watches (قوس+مواصفات | سلايدر | فصول نصية) · tech (هيرو مقسوم | شبكة+مقارنة | بطاقات مقارنة) · jewelry (كولاج دوائر | منتج مُبرَز + شبكة | هدايا بإطار مزدوج وميداليات) · cosmetics (صورة كاملة + بطاقة زجاجية | شبكة متدرّجة | روتين بخط متقطع) · honey (سداسي + شارات سداسية | رفوف عسل | مسار متعرّج) · herbs (لوحة نباتية بين عمودين | قوائم أفقية مرقّمة | بطاقات وصفات) · fashion (بوستر طباعي | فسيفساء 2×2 | لوك بوك غير متماثل).
- التحقق لكل دفعة: `tests/batch-image-audit.py <أصل> ids…` + `tests/pilot-editability.js` (`PILOT_TPLS`) + `tests/pilot-library-replace.js` (`LIB_TPLS`، مواصفاتها في `SPEC`) + `tests/free-elements-qa.js` (`EQA_TPLS`) + اختبار استبدال كل الصور بأبعاد مختلفة ومقارنة ارتفاع الصفحة.
- **الدفعة 3** (`scripts/gen-templates-batch3.py`: s-aurora s-gold s-fresh s-pop) تستعير الثيم الأصلي بـ`_store_chunk('k = "sa"')` من `gen-templates-store.py` وتنهي الصفحة بـ`tail3`. ثلاثيات التمييز: aurora (بيضاوي بمدارين + شرائح زجاج | رفّ نيون أفقي | لوح بنتو) · gold (بطاقة دعوة بإطار مزدوج وأشعة آرت ديكو | فتارين مرقّمة | فاصل ذهبي ومزايا بلا بطاقات) · fresh (كتلة عضوية متحوّلة + بطاقتا ميزة | بطاقات باستيل بصور دائرية | وصفة بحبّات) · pop (انفجار نجمي دوّار + تذكرة عدّاد | صفوف ملوّنة مرقّمة | شرائط خطوات).
- **فخاخ الدفعة 3:** غلاف العنصر الحر `overflow:hidden` فيقصّ حلقات `::before/::after` وظلالها ← أضف `selector{overflow:visible!important}`؛ عنصر مُدار بالدوران (`shape`) يُنتج تعدياً أفقياً على الجوال ← `overflow:hidden` على قسم القماش؛ استعمل `canvas3` (هامش علوي للجوال يتّسع لشعار الترويسة بسطرين)؛ بطاقة المنتج `.pb-pc` بـ`overflow:hidden` تقصّ شارات `::after` ← `overflow:visible`؛ نسبة صور بطاقات المنتجات تبقى 1:1 (يفحصها `batch-image-audit`).
- **قياس التعدي الأفقي على الجوال** يكون بـ`clientWidth` لا `innerWidth` (المحاكاة تُوسّع `innerWidth` فيظهر الصفر دائماً). قيم الأصل: s-watches 3px وs-cosmetics 4px (قائمتان في الأصل `c83b917`).
- جداول التدقيق: `python3 tests/batch-image-table.py <أصل> ids… > docs/batches/batchN/IMAGE-AUDIT.md`.
- **الدفعة 4 (أقسام c-/o-)** (`scripts/gen-templates-batch4.py`): أقسام لا متاجر؛ لا تُغيَّر وظيفة `contact`/`orderorig` (يفحصها `tests/batch4-image-audit.py` و`tests/batch4-sections.js`). المساعدات: `fld4` (حقول النموذج: الاسم/الهاتف/بريد اختياري/قوائم موضوع/الرسالة)، `chan_btn` (أزرار قنوات `tel:`/`wa.me`/`mailto:` حقيقية)، `faq4`، `sticky()` (عمود لاصق: يوضع على العمود **الأقصر** لا على عمود النموذج الطويل)، وزر الطلب الثابت `stk=True` على `orderorig`. الأرقام قيم نموذجية (PHONE/WA/MAIL أعلى الملف).
- **اختبار c-/o-:** `B4_DB=<store.db التجريبي> B4_NEW=1 node tests/batch4-sections.js` (تحقق النموذج وواتساب وطلب حقيقي عبر الإطار وظهوره في لوحة الإدارة وعدم التعدي بـ`clientWidth`)، و`PILOT_SEC=1` مع `pilot-editability.js` و`pilot-library-replace.js` (يفتحان القسم بـ«تعديل القالب»). الخادم يحدّ الطلبات بـ8/ساعة لكل IP (429 `rate_limited`) فيُصفَّر عدّاده في **قاعدة الاختبار المحلية فقط** عبر `B4_DB`؛ لا يُضعف هذا حدّ الإنتاج.
- **فخاخ:** `scrollIntoViewIfNeeded` يعلّق على عنصر بحركة دائمة (`animation` infinite على النموذج) فاستعمل `evaluate(scrollIntoView)` والنقر بـ`force`؛ حركة دائمة على نموذج الاتصال تُربك الكتابة فتجنّبها؛ iframe نموذج الطلب `loading=lazy` فانتظر ظهوره قبل الكتابة وتحقّق من قيمة الحقل.
- **قوالب البائع (`owner_only`):** `s-alyssum` و`p-focus-honey` (وصورهما وCSS جلد أليسوم ومعاينتاهما) خاصة بمتجر البائع: لا تدخل `shared` ولا حزم العملاء، وفهرس العميل يُصفّى منها، وعناصر `owner: true` في `LIB` تُحذف من كود العميل وتُخفى وقت التشغيل لغير `CONFIG.SELLER`. لا تضع في أي قالب عام اسم أليسوم أو رقم المالك (`library-audit.py` و`package-audit.py` يفحصان). ترويسة المطوّر على الجوال: فجوة `.5rem` تحت 480px (منعت تعدّياً أفقياً 3–4px مع الأسماء الطويلة).

## مرحلة قبول القوالب (المحتوى النموذجي)
- **تبقى** الآراء/الإحصائيات/عبارات الثقة كمحتوى نموذجي قابل للتعديل؛ `reg()` في `gen-templates.py` يضيف `sample:1` لكل قالب عدا `s-alyssum`/`p-focus-honey`، والمطوّر يعرض شريط `pbx-sample` غير مانع وتنبيهاً عند النشر (`pubWarn`).
- **تُشحن معطّلة:** `W("countdown", mode="date", on=False, end="")` و`W("coupon", on=False, cpcode="YOURCODE")` و`W("progress", on=False, pl="تم بيع …")` و`W("stock", smode="product")`. العنصر المعطّل يُصيَّر في المطوّر باهتاً وفي المنشور يختفي بغلافه (`.pb-offw` + `:has`)، والعدّاد `date` بلا تاريخ لا يعود يومياً.
- **التواصل:** رابط `wa.me/213555000000` في `BTN()` يتحوّل لزر `kind=whatsapp` (رقم المتجر)، و`tel:05XXXXXXXX` لزر `call` بحقل phone؛ لا `0555…` ولا `example.com`. لا تُضف قيماً وهمية تبدو حقيقية.
- بعد تعديل المولّدات: `python3 scripts/gen-templates.py` ثم معاينات `node scripts/gen-template-thumbs.js <ids>` (يلزم `python3 -m http.server 8765`) ثم `python3 tests/library-audit.py` (يسوّي حقول هذه المرحلة فقط خارج الدفعات).
- اختبارها: `node tests/template-sample-content.js` (يبني متجره بنفسه) و`tests/library-experience-review.js` (مقاييس 1360/390 بما فيها إطارات نموذج الطلب).

## NEXUS COMMERCE (القالب الافتراضي الجديد، فرع claude/beautiful-curie-42qedq)
- المولّدات: `scripts/gen-templates-nexus-data.py` (بيانات 5 مجالات: `NX_NICHES` + `PACKS` + ألوان/خطوط/صور/ترتيب/أسلوب هيرو `hero_style`: collage/wide/arch/circle) و`scripts/gen-templates-nexus.py` (أقسام الرئيسية + 9 قوالب صفحات `p-nexus-*`)؛ يُنفَّذان من `gen-templates-copy.py`/`gen-templates.py` بمولّد عشوائي معزول لكل قالب (لا يتغيّر ناتج غيره). `s-nexus*` تتصدّر الفهرس؛ جلد المنتج `prod-s-nexus*.json` يُبنى من `PPAL` المحسوبة من بيانات كل مجال داخل `build_product_skins`.
- أنواع الصفحة: كل المجال = قالب متجر (`cat:store`) ويُثبَّت على الرئيسية وصفحات المنتجات؛ الصفحات التسع `cat:page` تُنشر كصفحات `/lp/<slug>/` (روابط متجرية نسبية مثل `account.html` تُكتب `../../account.html`).
- **المنصة تحقن عند تثبيت أي قالب على الرئيسية قسماً «كل منتجاتنا» بـ`#chips/#grid`** (لازم لسكربت الرئيسية و`goToCategory`) ويُكسى بنمط المتجر الافتراضي المعتم؛ لذا يحمل كل قالب NEXUS `page.css` (`nx_css`) بمحدِّدات `body #grid .card`/`body #products{background:transparent!important}` وإلا ظهر قسم داكن بأزرار ليمونية. لا تسمِّ مرساة في قالب `products` (معرّف يخصّ القسم المحقون).
- عدّاد/إحصاءات: لا أرقام أو مخزون وهمي في NEXUS؛ الآراء نموذجية (`sample`)، والعدّ التنازلي وكود الخصم `on:false`. فسيفساء الفئات `_nx_bento` وشبكة المنتجات المتدرّجة `_nx_stagger` تتكيّفان مع أي عدد (1–6+) بلا فراغات. المقدمة لا تذكر أسماء فئات تجريبية (شريط الماركي عام).
- عنصر المنتجات: خيارات `tsrch/tsort/tpage/tmore` (بحث/فرز/تحميل تدريجي) في `productsHtml` + المنطق المشترك `__pbUpd` في RUNTIME_JS؛ الفرز بـ`data-p/data-n/data-i` على البطاقة. وعناصر المنتجات التجريبية تقبل `g` (وسوم) لتظهر تبويبات التجميعات في المعاينة.
- `productCardHTML` (app.js): منتج بلا صورة يُرسم بمربع بديل بدل أن ينهار تحميل كل البطاقات (كان خطأ حقيقياً).
- الاختبار: `tests/nexus-commerce.js` (G1 مكتبة ومطوّر، G2/G3 تحرير+تثبيت+نشر+إعادة تحميل+فحص المتجر 3 أعراض، G4 صفحة منتج+عروض+توصيل+سلة+طلب حقيقي بنمطي الطلب، G5 صفحة المجموعة+9 صفحات+الروابط، G6 المجالات الخمسة وسيناريوهات few/nocats/none، G7 النشر والاسترجاع): `NX_GROUPS=G3,G4 EQA_BASE=… EQA_STORE=… node tests/nexus-commerce.js`؛ + `pilot-editability`/`free-elements-qa`/`library-review` بمعرّفات NEXUS. الطلب بـ`uniqPhone()` (الخادم يرفض تكرار الهاتف+المنتج) و`resetRate()` لقاعدة الاختبار فقط.

## لغة الموقع الفرنسية (واجهة الزبون والقوالب)
- عند ضبط «لغة الموقع» = Français (`assets/data/store.json` `lang:"fr"`) يترجم `assets/js/site-i18n.js` الصفحة وقت التشغيل من القاموس `assets/data/site-i18n-fr.json` (نص عربي بالضبط ← فرنسي + أنماط للأرقام/«دج»/الساعات) ويضبط `lang=fr dir=ltr` والصنف `site-fr`؛ `?lang=fr|ar` للمعاينة. الوسم محقون في `index/shop/account/order-embed/p/_template`، في `scripts/template/index.html` (مصدر صفحات حزمة العميل!) وفي `PB.fullHtml` (الصفحات المنشورة). ما كتبه التاجر (أسماء المنتجات ووصفها) لا يُترجَم.
- **القاموس يُولَّد ولا يُحرَّر:** أضف الأزواج في `scripts/site-i18n/pairs-templates.json` (نصوص القوالب؛ يُستخرج مرشّحها بـ`scripts/site-i18n-extract.py`) أو `pairs-storefront.json` (السلة/النموذج/الحساب/رسائل الخطأ/ساعات العمل) ثم `python3 scripts/gen-site-i18n-fr.py` (و`--check` يعدّ ما لا ترجمة له). **قالب جديد أو نص جديد = ترجمته هنا**، وإلا بقي عربياً في الفرنسية. لا تضع اسم متجرك في القاموس (يتسرّب للحزمة): استعمل نمطاً `(.+)` كما في «مزيج …».
- الأقسام ذات التخطيط الحر تُعكس في LTR بـ`scale:-1 1` على `.pb-fz` وأبنائها (يبقى النص غير مقلوب)، وعناوينها `zoom:.86` لأن الفرنسية أطول؛ النصوص الطويلة قد تحتاج تعديل يدوي. أسماء الولايات والبلديات لاتينية أصلاً.
- اختبار: `EQA_BASE=… node tests/site-i18n.js` (كل القوالب بالعربية والفرنسية: LTR، نصوص عربية متبقية ≤3، بلا أخطاء JS، بلا تمرير أفقي على الهاتف) — لا تشغّل `store.sh` أثناءه. اللغات الأخرى في القائمة (EN/ES/DE/TR) بلا قاموس بعد.
- **زر لغة الزائر «ع | FR»** (في `site-i18n.js`، يظهر في كل صفحات المتجر والقوالب المنشورة): مقبض ثابت على حافة نهاية السطر (يسار بالعربية/يمين بالفرنسية) يختار موضعه الرأسي الأقل تغطية للنص ويعيد الاختيار عند التمرير؛ اختيار الزائر في `localStorage` (`site_lang_user`، بلا بادئة alyssum_ لأن مولّد الحزمة يبدّل البادئة في ملفات دون أخرى) يتقدّم على `store.json` `lang`؛ يُخفى داخل الإطارات وفي المطوّر والطباعة وعند `?embed=1|preview=1` أو `langSwitch:false` (خانة في الإعدادات). `app.js` يسأل `SiteI18n.user()` عن اختيار الزائر ليضبط `html lang`. الاختبار: `tests/site-i18n-btn.js`.

- **لا ترجمة بالذكاء لنصوص التاجر (قرار صاحب المتجر):** النص الذي يعدّله التاجر أو يضيفه يبقى كما كتبه (عربياً إن لم يكن في قاموس `site-i18n-fr.json`)؛ لا يُعاد إدخال مترجم ذكي أو طلب لخدمة الذكاء من صفحات الزبون.
- **قاعدة (قرار صاحب المتجر):** كل تعديل في نص القوالب/المتجر يُرفَق بترجمته الفرنسية في `scripts/site-i18n/pairs-*.json` ثم يُولَّد `site-i18n-fr.json`؛ خطوة «الفرنسية» في `tests.yml` تفشل إن بقي نص بلا ترجمة أو لم يُرفَق القاموس المولَّد. (ملف قديم لأليسوم/العسل خارجها.)
- **صفحة SABER DIGITAL PRO (`lp/saber-digital-pro/`):** صفحة هبوط يدوية ثلاثية اللغة خارج نظام المطوّر والقوالب (مولَّدة بـ`scripts/saber-digital-pro/build.py` من `content/*.json`؛ راجع README هناك). تُعدَّل اختيارياً في المطوّر عبر أزرار «تعديل» في بطاقتها (`PBAdmin.editStatic` ← `PBConvert.edit("static",…)`: أقسام HTML خام داخل غلاف `.pb-st-wrap`، حفظ مباشر في الملف مع نسخة `assets/pages/_conv/st-<slug>_<lang>.orig.html` وزر استرجاع؛ التسجيل في `assets/data/static-pages.json`؛ **إعادة تشغيل `build.py` تستبدل التعديلات المحفوظة**). ولا تُدرج في `assets/pages/index.json` (فإدراجها هناك يجعل `seo.py` ينشئ لها نسخة جذرية ويعرضها خياراً لصفحات المنتجات) ولا في حزمة العميل؛ وتظهر في تبويب «الصفحات» (ضمن المنتجات) كبطاقة «صفحة ثابتة» بمعاينة EN/FR/AR ونسخ الرابط عبر `assets/data/static-pages.json` (مسجَّل owner_only ومستبعَد من حزم العميل في `make-template.py`؛ يقرؤه `PBAdmin.refresh` في `scripts/pagebuilder-editor.js` بكود عام)؛ خريطتها عبر `seo-urls.txt` في `scripts/seo.py`. الأقسام (إعادة تصميم بصرية): هيرو، خدمات (٩ بطاقات بمشهد صوري WebP/AVIF لكل خدمة — الصور تُنتَج بـ`make-images.py` من أصول خام خارج المستودع، ولا حاجة لأسماء دول/مدن في أي نص)، `#work` (٤ مشاهد أجهزة بشارة «نموذج توضيحي» — لا تُسمَّ «دراسات حالة» ولا تُضف شعارات/اقتباسات/نتائج)، منهج، لماذا نحن، أسئلة، تواصل (حُذف قسم «المخرجات والإثباتات» وكل نص دفاعي)؛ والنموذج يجهّز رسالة فقط ولا يُظهر نجاحاً يوحي بالاستلام. أي تغيير في المحتوى يُحدَّث في الملفات الثلاثة (يفحص `test.js` تطابق المخطط).

- v1.89.1703: ترويسة أليسوم على الهاتف: شعار وسطاً وقائمة يميناً عبر fx بوسم `/*mob-hd*/` في ترويسة `s-alyssum` ومُحقَن في الصفحات المنشورة (`.pb-w.x-gj8ewld`)؛ صفحة جديدة تُنشأ من القالب تحمله تلقائياً.


## دورة حياة القالب (تثبيت/تبديل/عودة)
- لا نموذج «قالب مفعَّل» منفصل: التثبيت على الرئيسية = استبدال أقسام الرئيسية في المطوّر (`tplInstallHome`) ولا ينشر قبل «حفظ ونشر»؛ «التعطيل» = `PBConvert.restore('home','home')` (يعيد الأصل ويُبقي المصدر).
- عند التبديل تُحفظ نسخة القالب السابق بتعديلاتك في `P.tplSaved[skin]` (حتى 4) داخل `assets/pages/_conv/home.json`، وتُعرض للاستعادة عند إعادة تثبيته. لا تحفظ حالة القالب في أي ملف جديد ولا تمسّ بيانات المتجر (`data.js`، `assets/data/*.json`، `assets/img/pages`، قاعدة الطلبات).
- الاختبار: `NODE_PATH=/opt/node-tools/node_modules node tests/template-lifecycle.js` (مقارنة قبل/بعد لكل الملفات وجداول SQLite).

## الإنجليزية (لغة ثالثة لواجهة الزبون)
- لغات المتجر الآن ar/fr/en: `site-i18n.js` يحمّل `assets/data/site-i18n-<lang>.json` ويضع على `<html>` الصنف `site-fr` (صفحة LTR مترجمة، فيبقى عكس الأقسام الحرة) + `site-en`/`site-fr` للغة؛ زر الزائر «ع | FR | EN»؛ إعداد «لغة الموقع» في `admin-stores.js` (`LANGS`) يضم English.
- المصدر: `scripts/site-i18n/pairs-en.json` (عربي ← إنجليزي) يغطي كل مفاتيح الفرنسية؛ `python3 scripts/gen-site-i18n-fr.py` يولّد القاموسين، و`--check` يفشل إن نقصت الفرنسية أو الإنجليزية. أي نص جديد يُضاف في ملفات الفرنسية **و** `pairs-en.json`.
- الاختبار: `EQA_BASE=http://localhost:8765 node tests/site-i18n-en.js`، وقسم «اللغات الثلاث» في `tests/template-lifecycle.js`.
- **محتوى التاجر لا يُترجَم بالقاموس:** `site-i18n.js` يتخطّى النص المطابق تماماً لاسم منتج/فئة من `PRODUCTS`/`CATEGORIES` خارج الهيكل (nav/header/footer)؛ و`tests/site-i18n-store.js` يفصل فحصين: (أ) واجهة النظام مترجمة بلا عربي متبقٍ، (ب) أسماء التاجر محفوظة حرفياً. **أسماء العلامات النموذجية** (سوق مفتوح، ذهب الخلية، عبق، العطّار…) تُكتب بصيغة لاتينية مُحوَّلة (Souk Maftouh، Dhahab Al-Khaliyah، Abaq) في `pairs-en.json` و`pairs-templates.json` لا ترجمة حرفية.
- **حدّ القوالب المحفوظة بتعديلاتك (4):** `tplInstallHome` لا يحذف الأقدم بصمت؛ يسأل بـ`confirm` ويوقف التثبيت بلا أي تغيير إن رُفض (اختبار L8 في `tests/template-lifecycle.js`). المحرر: `admin-update.js › restoreState` لا يستبدل صفحة فتحها المستخدم بعد التحميل (كان يُضيّع تعديلات أول ثوانٍ؛ اختبار G7 في `nexus-commerce.js`).
