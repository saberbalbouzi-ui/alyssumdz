---
name: alyssum-image-tools
description: تطوير أدوات الصور في مطوّر الصفحات: تبويب «تعديل الصورة»، بازل/ماسك/نزع الخلفية/الالتقاط/استوديو المنتج، مولّد الصور والنشر متعدد المنصات، وصور الأدوات قبل/بعد. استعمله عند أي عمل على الصور أو الإعلانات أو الدفعات (مرجعه platform/docs/photoroom-tools-report.md).
---
# أدوات الصور

**الملفات:** `scripts/pagebuilder-editor.js` (المحرّر `PBApp`)، `pagebuilder-studio.js` (`PBStudio`)، `pagebuilder-bgremove.js`، `-mask.js`، `-puzzle.js`، `-smart.js`، `assets/js/img-gen.js` (`ImgGen`)، `admin-imgbatch.js`، `img-upscale.js`. تُجمَّع في admin.html بـ`python3 scripts/build-admin-pb.py` (لا تعدّل admin.html مباشرة لهذه الأجزاء).

## البنية
- **تبويب «تعديل الصورة» اليساري** (`data-lt="img"`): `imgPane()` بطاقات `.pbx-tt` بصور `assets/img/tools/<id>.webp` (قبل/بعد) تُولَّد بـ`python3 scripts/gen-tool-thumbs.py`. النقر ← `imgPick(k)` يفتح اللوحة اليمنى `#pbx-ep` ويضبط `E.ept` (pz|mk|bg|cap|st). أداة جديدة: `IMG_TOOLS` + `EP_TABS` + `epBody` + صورة في المولّد + لون في admin-glass.css.
- **استوديو المنتج:** `compose(cut,bb,o)` نقية على Canvas؛ المعاينة الحية تبدّل `img.src` في الإطار فقط (`PBApp.stPreview`) وشريط `#pbx-epf` «تطبيق/إلغاء»؛ تعمل حتى قبل نزع الخلفية. أدواته الخمس من القائمة اليسرى (`PBStudio.setTab`).
- **نزع الخلفية:** `autoCut` — خلفية متجانسة ← `classic` أولاً (`uniformBg/floodBg`) وإلا `ai` (لا يُجرَّب في بيئة Claude).
- **شريط الصورة العلوي** `qbarHtml`: «تعديل» (أخضر بلون المظهر، أبيض عند الفتح) + رجوع/عودة عند فتح اللوحة.
- **لوحات الإعلان:** `page.ad={w,h,id,platform}`؛ `adResize` لتغيير المقاس؛ النشر على المنصات `ImgGen.pubPane/pubRun`.
- **الذكاء:** Gemini/fal عبر `ImgGen.quick` فقط (بمفتاح المستخدم، تأكيد تكلفة، سقف إنفاق)؛ باقي الأدوات بلا AI. المرحلة التالية من الخارطة في `platform/docs/photoroom-tools-report.md`.

## أدوات المرحلة 3 (v1.89.161)
- `scripts/pagebuilder-retouch.js` (`PBRetouch`، محلي بلا مفتاح: تحسين تلقائي/ضوضاء/منظور/تغيير لون بالنقر/قص/تعتيم/حبيبات؛ دوال نقية في `_t`) و`scripts/pagebuilder-ai.js` (`PBAI`: توسيع الخلفية + تعديل بالوصف عبر `ImgGen.edit`؛ التوسيع يلصق الأصل فوق الناتج بحافة مُنعَّمة فلا يمسّ المنتج). الأدوات الجديدة = أضفها لـ`EP_TABS`/`IMG_TOOLS`/`IMG_SM` في المحرّر + `epBody/epDraw` + صورة بطاقة في `gen-tool-thumbs.py`. الممحاة بالفرشاة (`PBSmart.eraser`) مفعَّلة (`ERASER_ON=true`) وتعمل محلياً. اختبار: `node scripts/test-imgtools.js` + حالات «الأدوات الذكية» في test-hand.

- توسيع الصورة بالذكاء: إطار `.pbx-box.xp` يُسحب للخارج فقط (`E.xp` في المحرّر؛ `drawXp/startXp/xpApply`، و`PBAI.xpChanged/frameFromRatio`)، يولّد **خيارين** بطلبين وتأكيد تكلفة واحد (`ImgGen.estimate`)، والتطبيق يكبّر إطار العنصر الحر بقدر الإطار. أداة جديدة تعتمد إطاراً تفاعلياً: اتبع النمط نفسه (حالة في `E`، رسم في `positionOverlay` قبل المقابض العادية، تصفير عند `epClose`/تغيير الأداة).
- أدوات v1.89.161 الإضافية: `PBFade/PBFrame/PBCollage/PBVideo` (`pagebuilder-more.js` + آخر `pagebuilder-retouch.js`) و`AdminImgQA` (جودة الأغلفة وتوحيد النمط، `assets/js/admin-imgqa.js`)؛ كل أداة جديدة: لوحة + دالة نقية في `_t` + بطاقة نصف/نصف + حالات في `test-imgtools.js` وtest-hand (وعدّل أعداد الأدوات في حالة «تبويب تعديل الصورة»).

## قواعد
- غير مدمّر: كل تعديل يمرّ بـ`afterEdit()`/`commitAfter` (يدخل سجلّ التراجع) والمعاينة لا تكتب في البيانات حتى «تطبيق».
- حقول الصورة: `fx/fwd` نسب %، `fy/fh/fs` بكسل تصميم؛ لا هوامش سالبة جانبية.
- لا تُظهر أسماء مزوّدي الذكاء في الواجهة.
- صور جديدة للأدوات/القوالب: بلا علامات مائية أو شعارات؛ لا نساء بلا خمار ولا أجزاء عارية.
- الاختبار: حالات «الاستوديو/تبويب تعديل الصورة/شريط الصورة» في test-hand.js (أوقف `AIVision` فيها).
- **المعاينة المباشرة الموحَّدة (v1.89.205):** كل أداة في «تعديل الصورة» تعرض نتيجتها على صورة الصفحة نفسها بـ`PBApp.liveCanvas(id, canvas, {tab, apply, cancel})` (أو `liveShow(id,url,h)`)، وتحتها زرّا «تنفيذ/إلغاء» (`#pbx-epf`، النوع `lv`)؛ `apply` يرفع ويثبّت ثم يستدعي `PBApp.liveClear(false)` قبل `commitAfter`، و`cancel` يصفّر حالة الأداة (الاستعادة تلقائية)؛ تُلغى تلقائياً عند تحديد عنصر آخر أو تبديل الأداة أو إغلاق اللوحة. **أداة جديدة = لا لوحة معاينة ولا زر «تطبيق» داخلها.** لمسات وتصحيح = خط معالجة من الأصل بمعاملات (لا تراكم). نزع الخلفية `PBBgRemove.live`.
- **أيقونات الأدوات (v1.89.253):** بطاقات تبويب «تعديل الصورة» صارت SVG من `assets/imgicons-new/` منسوخة إلى `assets/img/tools/<الاسم>.svg` (`IMG_TOOLS`/`IMG_SM` تحمل الاسم بامتداده، و`tile()` يضيف `.webp` فقط لما بلا امتداد كبطاقات `st_*`)؛ لا تعد مصغّرات «قبل/بعد».
- **مكتبة الأصول (v1.89.254):** تبويب `ast` في المطوّر (`scripts/pagebuilder-assets.js`): Pixabay (صور/فيديو، مفتاح المستخدم محلياً) + Iconify (SVG، ترخيص المجموعة ظاهر وفلتر «تراخيص حرة»)؛ ينزّل ولا يربط؛ Unsplash ممنوع (ترخيص). اختبار `scripts/test-assets.js`.
- **بطاقات الأدوات (v1.89.255):** من `assets/econes` إلى `assets/img/tools/*.webp` (280×325 شفاف)؛ الأدوات المحلية والذكية في شبكة واحدة (`.pbx-tt.card`)، لا قسم ذكي منفصل.
- **ثلاث قوائم (v1.89.256):** `imgPane` = إنشاء / تعديل / أتمتة وتوسّع؛ صفوف `data-imgx` (`rowBtn`/`imgRow`/`goAdmin`) وأداة `up` للتكبير (`ImgUpscale`). أداة جديدة تُدرج في `grp(...)` أو صفاً.
- **تحسين الجودة (`up`) واستوديو الأزياء (`fa`، v1.89.257):** `upPanel/upGo` في pagebuilder-editor.js (تكبير + `UP.dn/auto` عبر `PBRetouch._t.run`)؛ الأزياء في `PBAI` (`fashionPrompt` نقية، `FA_MODES`، `S.fa`)؛ أي وضع أزياء جديد = أضفه لـ`FA_MODES` وفرعاً في `fashionPrompt`، والتزم بقاعدة الاحتشام (بلا جلد مكشوف إلا الوجه واليدين، امرأة بخمار).
- **الهوية البصرية (`br`، `PBBrand`، v1.89.257):** `render` نقية؛ مفتاحا التخزين `pbx_brand_kit` و`pbx_brand_logo`؛ لون جديد في المجموعة = أضف اسمه في `SLOTS` ولوناً في `DEF.colors`.
- **أيقونات بلا كتابة + عناوين مترجمة (v1.89.263):** `assets/realistic_tool_icons_svg/` (مصدر، بلا نص داخل الصورة) ← webp في `assets/img/tools/ic/` ← `TT_ICON` في pagebuilder-editor.js؛ العناوين/الأوصاف في `assets/data/tool-titles.json` (ar/fr/en، لغة اللوحة `alyssum_ui_lang`). أداة جديدة: أيقونة بلا كتابة + مدخل JSON + `TT_ICON`؛ لا تضع نصاً داخل الصور.
- **كل الأدوات + صفحة تعريف المنصة (v1.89.264):** `assets/data/tools-catalog.json` (يولّده gen-tool-pages.py) يغذّي «التطبيقات ← كل الأدوات» (بحث، صفحة التعريف، الدليل، افتح في المحرّر)؛ صفحات التعريف في `saas/landing/<أداة>/` وتُربط بحقل `landing` في `saas/guide/tools.json`؛ اسم المنصة من `saas/brand.json`؛ لا اسم أليسوم ولا أسماء مزوّدين فيها.
- **صفحات التعريف المولَّدة (v1.89.265):** `scripts/gen-landing.py` ← `saas/landing/<slug>/` (مولّد الصور، الأزياء، تصوير المنتج)؛ صور من حزم `assets/alyssum_*_webp` بعد قصّ الشرائط المطبوعة، لا قصاصات واجهة فرنسية ولا نساء بلا خمار؛ لا تضع `data-brand` على `<html>`.

## عرض 360° وتحسين الجودة (v1.89.266)
- عنصر `view360` (إطارات `imgs` + سكربت `.pb-v360`) وأداة `PBAI` kind `v3` (ذكاء بالتتابع بموافقة واحدة، أو رفع صور قرص دوّار). أداة جديدة تنتج صوراً: مرّرها بـ`PBAI._t.polish` قبل الرفع، ولا تحسّن ألوان كل إطار على حدة في تسلسل دوران.
- `python3 scripts/enhance-images.py <مجلد> --min-w 700` لتحسين صور صفحات التعريف؛ لا يخترع تفاصيل فاطلب الأصل عالي الدقة.
- صور النساء بلا حجاب في `saas/landing/virtual-model` مؤقتة بأمر صاحب المتجر؛ لا تُستعمل في مخرجات الأدوات.

## ستوديو ديزاين (v1.89.267)
تبويب `studio` (`assets/js/admin-studio.js`) يعرض كل الأدوات من `assets/data/tools-catalog.json` وصفحة مستقلة لكل أداة (`#studio=<id>`). أداة جديدة = مدخل في `saas/guide/tools.json` ثم `python3 scripts/gen-tool-pages.py` (يملأ what/steps/tips/rel في الكتالوج) فتظهر تلقائياً.

## صفحات التعريف (v1.89.268)
تسع صفحات: نزع الخلفية (يدوية) + ثماني مولَّدة من `scripts/gen-landing.py` (image-generator، virtual-model، product-photography، virtual-tryon، video-maker، product-scenes، quality-resize، object-eraser). حزمة صور جديدة = انسخ المنتقى إلى `saas/landing/<slug>/img/` (بلا نص مطبوع، بلا نساء بلا خمار)، شغّل `enhance-images.py`، أضف قاموساً لـPAGES وحقل `landing` في tools.json ثم `gen-tool-pages.py`.
(v1.89.269) لا صفحات دليل ولا تطبيق «كل الأدوات»: صفحة كل أداة هي صفحة التعريف وتعرض كل صور حزمتها (`PACKS` في gen-landing.py)، و«ستوديو ديزاين» يضمّنها بإطار `?embed=1`.


- v1.89.271: صفحات التعريف كلها (14، ومنها remove-background) تُولَّد من `PAGES` في gen-landing.py؛ `CAP[slug]` = عناوين عربية بحسب ترتيب الصور حين لا يطابق اسم الملف محتواها. حزمة نزع الخلفية القديمة `remove_webp_and_template` حُذفت وحلّت محلها `alyssum_suppression_de_fond_webp`.
- v1.89.272: صفحة التعريف الخامسة عشرة `object-capture` (أداة cap) من حزمة `alyssum_capture_magique_webp`؛ الأوصاف صادقة (نماذج محلية متفاوتة الدقة، ترميم محلي للمكان).
- v1.89.273: حزمة أداة جديدة = `prep-pack-images.py <slug>` (قصّ الشرائح الدخيلة + رفع الدقة إلى `saas/landing/<slug>/gal/`) ثم `gen-landing.py`؛ لا تقصّ بقايا الأسهم بعتبة بيضاء.
- v1.89.275: نزع الخلفية: متجانسة ← محلي، معقدة + مفتاح ← `key` (allowKey من `live` فقط)؛ الالتقاط بالمفتاح `keyCapture` (مستطيل + طلبان بموافقة واحدة)؛ لا تُمرّر `allowKey` من مسارات الدفعات. تدقيق الأدوات الـ15 وما بقي منه في CLAUDE.md.
- **Pixabay مدمج (v1.89.277):** دالة Supabase `pixabay-proxy` (`platform/supabase/functions/pixabay-proxy`، Verify JWT مطفأ، سرّ `PIXABAY_KEY` في الخادم لا في المستودع) تنفّذ `op:"search"` و`op:"dl"` (مقصور على نطاقات pixabay.com، ≤14MB) لمدير مسجَّل فقط؛ `PBAssets` يفضّلها (بحث + تنزيل مباشر بلا CORS) ويعود لمفتاح `alyssum_pixabay_key`/`CONFIG.PIXABAY_KEY` إن غابت (404/503/401). تدوير المفتاح: `POST /v1/projects/<ref>/secrets` باسم `PIXABAY_KEY`. اختبار: test-assets (25).

## v1.89.284 — إضافات (مقارنة بفوتوروم)
- **فيديو بالذكاء منفصل عن التحريك المجاني:** `ImgGen.video` + `PBVGen` (`scripts/pagebuilder-vgen.js`، تبويب `vg`)؛ «تحريك الصورة» = `PBVideo` (`vd`) مجاني بلا ذكاء. صفحتا تعريف: `saas/landing/ai-video/` و`video-maker/`. النموذج/السعر/المدة قابلة للضبط (`alyssum_vg_*`) وغير مثبَّتة؛ اختبار `scripts/test-vgen.js`.
- **تقييم صفحة المنتج:** `assets/js/admin-pagerater.js` (`PageRater.score` نقية)؛ يقيس أبعاد الصور فقط ولا يحكم على الإضاءة/الحدّة؛ اتساق العلامة لمنتجات المتجر فقط.
- **استوديو الأزياء:** هيئة العارض + عارضون محفوظون (`alyssum_fa_models`) + إطلالة بعدة قطع؛ قاعدة الاحتشام ثابتة (امرأة بخمار، وجه ويدان فقط). المشهد الذكي = `PBAI.stage()` يخرج خيارين.
- **أيقونة بالذكاء** في منشئ الشعار (`iconPrompt`). **«جرّب عليك» للزبائن:** `tryon-shopper.js` + وحدة المنصة `tryon.js` (الصور لا تُخزَّن؛ حصة يومية؛ تفعيل بمفتاح عام `tryon:render`).


## Alyssum 3D Pack Studio و Box Designer (v1.89.293–294)
- `assets/js/pack3d.js` (three.js محلي في `assets/js/vendor/`) و`assets/js/box-designer.js`؛ أداتان في «ستوديو ديزاين» (`pack3d`، `boxdesigner`). اختبار WebGL بـSwiftShader: `node scripts/test-pack3d.js` و`test-boxdesigner.js`. التفاصيل والحدود في CLAUDE.md. أي نوع علبة جديد: هندسة في `geom` وطيّ في `buildFold`.


## تكافؤ فوتوروم (v1.89.297)
- المرجع `platform/docs/photoroom-parity.md`. أدوات `rl|tr|uc|bf` في `PBAI` بجدول `FXT` (لوحة موحّدة، `fxPrompt`)، ودرجة الجودة `PBAI.qa` والإعادة التلقائية (حد 70)، و`PBBgRemove.confidence`، وخيارات الإخراج في «أدوات تعديل الصور» (`AdminNav.itShow/imgDl`)، وظل الاستوديو (`shI/shB/shX/shY`). كل أداة ذكية جديدة: مدخل `FXT` أو kind مستقل + `saas/guide/tools.json` + `DEEP_NAME` + مقال في `admin-help.json` + اختبار في test-imgtools. نصوص الواجهة بلا أسماء مزوّدين وبلا مبالغ.

## ستوديو ديزاين: نافذة الأداة والأيقونات (v1.89.440)
- كل أداة صور تُفتح من «ابدأ الآن» عبر `ToolWin` (assets/js/admin-toolwin.js) ← `PBApp.toolSession(blobs, id, name)`؛ جدول `TS_KEY` في pagebuilder-editor.js يربط معرّف الأداة بلوحتها. الأدوات ذات النافذة الخاصة في `OWN`.
- أداة جديدة: `tools.json` + `gen-tool-pages.py` + أيقونة (قصّ من لوحة الأيقونات `assets/Grille d’outils créatifs aux néons verts.png` إلى `assets/img/tools/ic/n-<id>.webp`) + عنوان ar/fr/en في `tool-titles.json` + `TS_KEY`/`OWN`، ثم `node scripts/test-toolwin.js`.
- لا كلمة «ذكاء/ذكي» في واجهة الأدوات (اسم الخدمة Alyssum API فقط)، ولا خيار «مجاني» ولا إعادة محاولة تلقائية ولا «خياران» في أدوات الاستهلاك: طلب واحد ونتيجة واحدة.


## v1.89.441 — أدوات AI فقط بمسحة واحدة
- نزع الخلفية (`PBBgRemove.autoCut` بلا `methods`)، التقاط العناصر (`AICapture.detectAll` + `cutout` من القناع الجاهز + `fillBg`)، الممحاة (فور رفع اليد ← `fillBg`)، تحسين الجودة (`ImgGen.edit`)، تغيير المقاس = توسيع: كلها Alyssum API بطلب واحد ونتيجة واحدة بلا بدائل محلية ولا تأكيد. الطرق المحلية تبقى فقط عند تمرير `methods` صريحة لخطوات داخلية.
- أداة صور جديدة بالـAPI: ردّها يُصقل محلياً من بكسلات الأصل، `needs:"ai"` في tools.json، ولا نافذة تأكيد.

## صور متجاوبة عند النشر (v1.89.1591)
- `PBApp.optimizeImages` (في `pagebuilder-editor.js`) يولّد عند «حفظ ونشر» نسخاً `name-w480|720|960|1280.webp` (بلا نقطتين: خادم PHP يرفض الأسماء متعددة النقاط) ويسجّلها في `page.imv[path]={v:1,ow,oh,w:[…]}`؛ `PB.imgR` يكتب `srcset`/`sizes`/`width`/`height` وأول صورة `fetchpriority=high` فقط حين يوجد السجلّ ولا `ctx.edit` ولا `page.noImgOpt`، وإلا فالمخرج مطابق بايتاً لما قبل (يُثبته `scripts/test-pb-imgopt.js`).
- إيقاف: خانة الصفحة «تحسين الصور عند النشر» (`noImgOpt`) أو `localStorage alyssum_pb_imgopt="0"`. AVIF غير ممكن داخل المتصفح (canvas لا يشفّره).
- فشل تجهيز صورة لا يُفشل النشر (تبقى بلا سجلّ). الصفحات المنشورة سابقاً لا تتغيّر حتى إعادة نشرها.

