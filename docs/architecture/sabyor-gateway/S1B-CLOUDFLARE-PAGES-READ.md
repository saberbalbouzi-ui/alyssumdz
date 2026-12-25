# S1-b (قراءة فقط) — إعدادات Cloudflare Pages لمشروع `sabyor-site`

**الحالة:** قراءة وتحليل فقط. **لم يُغيَّر أي إعداد في Cloudflare** (طلبات GET حصراً)، ولم يُمسّ Branch Protection ولا Workflows ولا `sabyor-pages.yml` ولا قناة التحديث ولا Production.
**التاريخ:** 2026-12-25 (UTC). الحساب `1dffae72…c8f`، المشروع `sabyor-site` (أُنشئ 2026-12-13).

## 1) الإعداد الحالي (من Cloudflare API)
| البند | القيمة الحالية |
|---|---|
| مصدر Git | GitHub: `saberbalbouzi-ui/alyssumdz` (مستودع ALYSSUM نفسه) |
| فرع الإنتاج | `main` · `production_deployments_enabled=true` · `deployments_enabled=true` |
| نشرات المعاينة (Preview) | `preview_deployment_setting = "none"` — مع `preview_branch_includes=["*"]` و`preview_branch_excludes=[]` (لا أثر لهما ما دام الإعداد none) |
| **Build watch paths** | **متاحة في API**: `path_includes=["*"]`، `path_excludes=[]` ← **كل ملف في المستودع يبني** |
| أمر البناء | `python3 scripts/sabyor/deploy/make-package.py && python3 scripts/sabyor/deploy/verify-package.py` |
| مجلد المخرجات / الجذر | `dist/sabyor-pages/site` / `""` |
| متغيرات البيئة | إنتاج: `PYTHON_VERSION` فقط؛ معاينة: لا شيء |
| النطاقات | `sabyor.com`، `www.sabyor.com`، `sabyor-site.pages.dev` |
| تعليقات PR | مُعطَّلة |

## 2) ما رأيتُه فعلاً في سجل النشرات (75 نشرة)
**الإنتاج: 15 نشرة (14 نجحت، 1 تخطّتها Cloudflare)، آخرها 2026-12-24 13:11.**
- **13 من 15 نشرة إنتاج جاءت من إيداعات لم تمسّ أي ملف يدخل بناء sabyor.com**: 7 «تحديث المنتجات/الأقسام عبر لوحة التحكم»، 4 «تحديث SEO تلقائي»، «أسعار شركات التوصيل»، ودمج لا يمسّ SABYOR. كل واحدة ملف واحد في نطاق ALYSSUM/المشترك.
- نشرتان فقط ضرورية فعلاً (دمج `main` الذي حمل تغييرات SABYOR: 85 و160 ملفاً).

**المعاينات: 60 نشرة، 0 بُنيت.** كلها بحالة `queued/idle` (مراحل clone_repo/build/deploy لم تبدأ) وعنوانها يعيد 404. أي أن **ادعاء S0 «معاينة لكل فرع تُبنى» كان خاطئاً** وصحّحتُه في S0 وS1-a: الإعداد `none` يمنع البناء ويُسجِّل نشرة فارغة لكل دفعة (ضجيج سجلات فقط، بلا دقائق بناء). الفروع المسجَّلة: فرعي الحالي (39)، `claude/kind-volta-bm4uww` (17)، `claude/product-scout-v2` (4).

## 3) ما الذي يجب أن يبني SABYOR؟ (بالقياس لا بالتخمين)
تتبّعتُ كل ملف يفتحه أمر البناء الحقيقي (تدقيق `open` على `make-package.py` + `build.py` + `verify-package.py`):
- **271 ملفاً مدخلاً، كلها في مسارين فقط:**
  - `scripts/sabyor/**` (المحتوى، القوالب، `css/js/img/data/demo`، لوحة المدير العام `dashboard`، النشر `deploy` بما فيه `_worker.js`، `build.py`).
  - `lp/saber-digital-pro/assets/**` (صور وخطوط وعلامة تُنسخ للحزمة؛ 138 ملفاً).
- **لا يقرأ البناء** أي ملف من: المتجر (`index.html`، `p/**`، `assets/**` العامة)، اللوحة (`admin*`)، `platform/**`، `docs/**`، `shared-files.json`، `VERSION`. وكذلك لا يقرأ بقية `lp/saber-digital-pro/` (مخرجات مولَّدة: ar/fr/demo… هي ناتج لا مدخل) — وتغييرها يرافقه دوماً تغيير في `scripts/sabyor`.
- **ما لا يُشغّل Pages ولا يجب:** `platform/sabyor-router/**` (Worker يُنشر يدوياً منفصلاً)، وثائق `docs/architecture/sabyor-gateway/**`، المتجر، الرقية، اللوحة المشتركة.
- **غير مدخل لكن يعيش داخل `scripts/sabyor/`** (يمكن استثناؤه اختيارياً): `dashboard/preview/*` (7)، `test*.js`، `mock-auth-server.js`، `make-*.py`، `*.md`.

## 4) الإعداد المقترح (غير مطبَّق)
**مسارات المراقبة** — صيغة Pages (`*` يطابق أي محارف بما فيها `/`، المستثنى يُقيَّم أولاً، ثم يبني إن طابق أي مسار متبقٍّ تضمينٌ):
```
path_includes = ["scripts/sabyor/*", "lp/saber-digital-pro/assets/*"]
path_excludes = []          # الخيار الأمان (موصى به)
```
خيار أضيق (يتخطى بناء الأدوات والاختبارات): `path_excludes = ["scripts/sabyor/dashboard/preview/*", "scripts/sabyor/test*", "scripts/sabyor/mock-auth-server.js", "scripts/sabyor/*.md"]` — أوفّر بناءات قليلة لكن يخاطر إن صار ملف بهذه الأسماء مدخلاً يوماً.
**المعاينة:** يبقى `preview_deployment_setting="none"` (لا تغيير). **لا** أنصح بـ`custom` مع `sabyor/*` الآن: لا يوجد فرع بهذا النمط، وتفعيله يبدأ بناء المعاينات (استهلاك حصة 500 بناء/شهر في الخطة المجانية).
**فرع الإنتاج:** `main` (لا تغيير).
**للتطبيق لاحقاً (بإذن) — جسم PATCH مقترح:** يجب إرسال كائن `source.config` **كاملاً** (لا الحقول المعدَّلة وحدها) لتفادي إعادة ضبط الباقي:
```json
{"source":{"type":"github","config":{"owner":"saberbalbouzi-ui","repo_name":"alyssumdz","production_branch":"main",
  "pr_comments_enabled":false,"deployments_enabled":true,"production_deployments_enabled":true,
  "preview_deployment_setting":"none","preview_branch_includes":["*"],"preview_branch_excludes":[],
  "path_includes":["scripts/sabyor/*","lp/saber-digital-pro/assets/*"],"path_excludes":[]}}}
```
**التراجع:** نفس الجسم مع `path_includes=["*"]` و`path_excludes=[]` (فوري). يمكن تطبيقه من لوحة Cloudflare: Workers & Pages ← `sabyor-site` ← Settings ← Build ← Build watch paths.

## 5) الفروقات: الحالي مقابل المقترح
| السيناريو | الآن | بعد المقترح |
|---|---|---|
| تعديل منتجات/أقسام من لوحة المتجر | يبني sabyor.com | **يُتخطّى** |
| «تحديث SEO تلقائي» (يومي على main) | يبني | **يُتخطّى** |
| تعديل اللوحة/المحرر/الرقية/المتجر | يبني | **يُتخطّى** |
| تعديل `scripts/sabyor/**` (الموقع العام، لوحة المدير، النشر) | يبني | **يبني** |
| تعديل صور/خطوط `lp/saber-digital-pro/assets/**` | يبني | **يبني** |
| وثائق `docs/**` و`platform/**` | يبني | يُتخطّى |
| دمج كبير (≥20 إيداعاً أو ≥3000 ملف) | يبني | يبني (Pages تتجاوز الفلتر في هذه الحالة) |
| دفعة فارغة (0 ملفات) | يبني | يبني |
| معاينات الفروع | لا تبني (none) | لا تبني (none) |

**اختبار رجعي على السجل الفعلي:** مرّرتُ ملفات الإيداعات الـ15 للإنتاج على القاعدة المقترحة (دلالة `*` كما في توثيق Cloudflare): **تبني 2 (الدمجان الحاملان لتغييرات SABYOR) وتُتخطّى 13.** تقدير: الاختبار على الإيداع لا على الـpush (Pages تقيّم الـpush كله)، فقد تختلف دفعات متعددة الإيداعات قليلاً.

## 6) المخاطر
1. **عدم بناء ما يلزم:** إن اعتمد البناء يوماً على ملف خارج المسارين (مثلاً دمج حزمة اللوحة المقرَّرة في D5 داخل موقع SABYOR، أو قراءة `platform/…`) فلن يبني Pages عند تغييره. **تخفيف مقترح (بإذن لاحق، تعديل CI):** اختبار في المستودع يشغّل التتبع أعلاه ويفشل إن قرأ البناء ملفاً خارج `path_includes` (يمنع الانجراف). حالياً لا يوجد؛ **لم أضفه لأنك استثنيت تعديل Workflows**.
2. **تأخّر ظهور تعديل لـSABYOR** إن أُودع على فرع غير `main`: لا يُنشر أصلاً إلا من `main`؛ لا تغيير في هذا السلوك.
3. **الدمجات الكبيرة** (≥20 إيداعاً/3000 ملف) تتجاوز الفلتر وتبني: سلوك Pages، مقبول.
4. **`PATCH` يعيد ضبط الحقول غير المرسلة** إن أُرسل جزء من `source.config`؛ لذا الجسم أعلاه كامل. يُنصح بتطبيقه من لوحة Cloudflare (أقل خطراً) ثم قراءة الإعداد للتأكد.
5. **قاعدة «تُتخطّى» لا تُلغي نشرة الإنتاج الحالية:** الموقع الحي يبقى على آخر بناء ناجح (24 ديسمبر)؛ لا نشر جديد يحدث بتطبيق الإعداد.
6. **سجل «idle»:** نشرات المعاينة الفارغة (60) ستستمر بالتراكم؛ تنظيفها يحتاج حذفاً (لا أنصح به الآن).
7. **لم يُجرَّب:** تطبيق الإعداد فعلياً (ممنوع)، فسلوك التخطي الحي غير مُثبَت إلا بتوثيق Cloudflare والاختبار الرجعي؛ ولا يُعرف إن كانت نشرة «skipped» الوحيدة (`5d39c7cd`، SEO) نتجت عن فلتر أو عن تراكم دفعات.

## 7) توصية
طبّق **path_includes فقط** (الخيار الآمن، بلا استثناءات) من لوحة Cloudflare بإذنك، ثم راقب: (أ) دفعة تلمس `index.html` ← يجب أن تُسجَّل نشرة `skipped`؛ (ب) دفعة تلمس `scripts/sabyor/…` بعد دمجها في `main` ← تبني وتنجح. أمر حماية الانجراف (§6.1) يُنفَّذ كاختبار بعد رفع الاستثناء عن Workflows.
