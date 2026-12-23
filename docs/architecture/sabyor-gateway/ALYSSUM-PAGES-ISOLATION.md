# عزل نشر alyssumdz.com عن SABYOR (2026-12-23)

> **تحديث (قرار الفصل المعماري):** استُبدلت قائمة الاستثناء `scripts/alyssum-pages-exclude.txt` بخريطة ملكية `scripts/ownership/ownership.json`؛ مخرجات ALYSSUM صارت **قائمة سماح** مشتقّة منها، وبطاقة Sabyor أُزيلت من `static-pages.json`. المرجع الحاكم الآن: `docs/architecture/ALYSSUM-SABYOR-SEPARATION.md`. ما يلي يبقى سجلاً لمسار النشر وخطوات التفعيل.

**القرار الملزم من المالك:** النشر والعمل على SABYOR يكونان على sabyor فقط؛ alyssumdz.com ينشر ALYSSUM فقط. لا rollback لـmain ولا إعادة كتابة تاريخ ولا force push ولا دمج أو دفع جديد إلى `main` قبل معالجة العزل.

## 1) المسار الدقيق الذي ينشر alyssumdz.com (مُثبَت بالأدلة)
| الدليل | الاستنتاج |
|---|---|
| تشغيلات Actions: `pages build and deployment`، `path = dynamic/pages/pages-build-deployment`، `event = dynamic` على كل دفع إلى main (بما فيها التزامات روبوت `seo-refresh`) | النشر **GitHub Pages المُدار من GitHub** (Deploy from a branch)، لا Cloudflare Pages |
| `.nojekyll` و`CNAME = alyssumdz.com` في جذر المستودع، وبلا `_config.yml` | يُنشَر **جذر الفرع main كما هو بلا بناء** (كل ملف متتبَّع يصير رابطاً عاماً) |
| لا `wrangler.toml` ولا `_headers` ولا `_redirects` للموقع في الجذر؛ ترويسة الردود `server: cloudflare` | Cloudflare **وسيط CDN/DNS فقط** أمام أصل GitHub Pages (خطأ 526 = شهادة الأصل) |
| لا workflow في المستودع ينشر الموقع (سياسة W1 تمنع ذلك) | لا أي خطوة بناء/استبعاد تفصل SABYOR قبل النشر |

لذلك كان كل ما يوجد في `main` منشوراً على alyssumdz.com: `lp/saber-digital-pro/**` (صفحات SABYOR المبنيّة، تُنشر تحت `/lp/saber-digital-pro/…` ومعها `apps/sabyor-verify/` بثلاث لغات)، ومعها مصادر SABYOR (`scripts/sabyor`, `platform/verify` بما فيه وثائق الأمان والتحليل، وسيطا Supabase…). وكان `scripts/seo.py` (الذي يشغّله روبوت seo-refresh) يضيف 15 رابطاً لصفحات SABYOR إلى `sitemap.xml` الخاص بأليسوم عبر `lp/*/seo-urls.txt`. **هذا الوضع سابق لعمل Verify:** صفحات SABYOR منشورة تحت `lp/` منذ 2026-12-13 (`fa9b531`) وروابطها في الخريطة منذ 2026-12-15 (`81ab4fd`)؛ ثم أُضيف مصدر Verify (2026-12-21، `a65b787`) وصفحة `apps/sabyor-verify/` (2026-12-22، `a21353a`) فاتّسع التسرّب.

## 2) ما نُفِّذ (محلياً على الفرع، لا على main ولا على الإنتاج)
| الملف | الدور |
|---|---|
| ~~`scripts/alyssum-pages-exclude.txt`~~ | حُذفت: حلّت محلّها `scripts/ownership/ownership.json` (الملفات **كلها باقية في Git**) |
| `scripts/build-alyssum-site.py` | يبني مخرجات ALYSSUM = كل الملفات المتتبَّعة − المستثنى، نسخاً حرفياً (4820 ملفاً) |
| `scripts/test-alyssum-isolation.py` | يثبت العزل (قواعد حيّة، حارس أسماء جديدة، مجموعة الملفات، مطابقة بايتية لـGit، الخريطة، محتوى الويب، خادم حقيقي: صفحات SABYOR → 404 وصفحات ALYSSUM → 200). يعمل في CI (`tests.yml`) وقبل أي نشر |
| `scripts/seo.py` | لا يضيف `lp/<slug>/seo-urls.txt` لمسارات SABYOR إلى خريطة أليسوم (يقرأ القائمة نفسها) |
| `sitemap.xml` | حُذفت منه 15 سطراً لـSABYOR فقط (طابقتُ نتيجة `seo.py` الحقيقي في نسخة عمل معزولة: مجموعة الروابط متطابقة، ولا ملف آخر تغيّر) |
| `.github/workflows/alyssum-pages.yml` | نشر Pages من المخرجات المبنيّة فقط. **غير مفعّل** حتى يُضبط المتغيّر `ALYSSUM_PAGES_ACTIONS=true` ويُحوَّل مصدر Pages |

## 3) ما لم يتغيّر
ملفات المتجر ولوحة الإدارة وبياناتهما (مطابقة بايتية لـGit: 138 ملف لوحة)، تقريباً كل `platform/` (عدا مسارات SABYOR أعلاه)، `static-pages.json`، ملفات Product Scout. النشر الحي الحالي ما زال كما هو إلى أن يُنفَّذ §4.

## 4) خطوات التفعيل (إجراء إنتاجي: يحتاج موافقة المالك، لم تُنفَّذ)
1. دمج فرع العزل إلى `main` (دفع إلى main: ممنوع حالياً دون موافقة مستقلة).
2. GitHub ← Settings ← Secrets and variables ← Actions ← Variables: أنشئ `ALYSSUM_PAGES_ACTIONS` = `true`.
3. GitHub ← Settings ← Pages ← **Source = GitHub Actions** (بدل Deploy from a branch).
4. شغّل workflow `alyssum-pages` يدوياً (أو ادفع أي تعديل)؛ أول نشر يستبدل الموقع الحي بمخرجات ALYSSUM فقط.
5. تحقق: `/lp/saber-digital-pro/`، `/lp/saber-digital-pro/apps/sabyor-verify/` (والنسختان `ar/` و`fr/`)، `/platform/verify/README.md` ترجع 404؛ والصفحة الرئيسية و`/admin.html` و`/VERSION` تعمل. ثم أفرغ كاش Cloudflare لنطاق alyssumdz.com (الكاش قد يبقي الصفحات القديمة).
6. اختياري (خطة P4.3 في MIGRATION-SABYOR-COM.md): قاعدة Redirect 301 في منطقة alyssumdz.com من `/lp/saber-digital-pro/*` إلى `https://sabyor.com/$1` لتبقى الروابط القديمة صالحة.

**التراجع:** إعادة Settings ← Pages ← Source إلى «Deploy from a branch: main / (root)» تعيد السلوك السابق فوراً (والمتغيّر يعطّل workflow الجديد).

## 5) غير مُجرَّب / قرارات معلّقة
- لم يُشغَّل workflow `alyssum-pages` على GitHub فعلياً (لا يمكن من الجلسة): سلوك `upload-pages-artifact@v3` مع الملفات التي أسماؤها تبدأ بنقطة (`.htaccess`, `.gitignore`…)، وإطلاق `workflow_run` بعد `seo-refresh`، يُتحقَّق منه عند أول تشغيل.
- بطاقة Sabyor في `assets/data/static-pages.json` (قائمة صفحات لوحة أليسوم) تشير إلى `lp/saber-digital-pro/assets/og-en.jpg` الذي لن يُنشَر على alyssumdz.com بعد العزل: **قرار المالك** (إبقاؤها بصورة مكسورة أو إزالتها، وهي ملف بيانات لا ملف لوحة).
- ملفات Product Scout (`assets/tools/scout-workspace.html`, `platform/supabase/functions/scout-proxy`, …) سابقة ومتداخلة مع أليسوم ولم تُستثنَ: قرار المالك.
- المستودع ينشر **كل** ملفاته المتتبَّعة (`platform/` وسكربتات و`docs/` و`.claude/`…) وهذا نمط سابق؛ لو أُريد نشر ALYSSUM بقائمة سماح بدل قائمة استثناء فهذا تغيير أكبر يُناقَش لاحقاً.
