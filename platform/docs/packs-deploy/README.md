# حزمة مراجعة نشر Product Packs على D1 الإنتاجية

**الحالة: للمراجعة فقط. لم يُطبَّق ترحيل، لم يُنشر Worker أو proxy، لم يُدمج شيء إلى `main`، ولم يُغيَّر أي إعداد أو بيانات إنتاجية.** المرجع: تقرير الجاهزية `docs/product-packs-readiness.md` (commit `ee9a2e2fa`). خطوات التنفيذ في `RUNBOOK.md`.

## ما الذي يتغيّر
**في المستودع (إضافات فقط، لا تعديل لملف موجود عدا سطر واحد في CI):**
- `platform/docs/packs-deploy/` — `README.md` (هذا) · `RUNBOOK.md` · `rollback-0005.sql` · `baseline.json` · `baseline-prod-ddl.sql` · `MANIFEST.sha256`
- `platform/api/tools/packs-package-verify.mjs` · `platform/api/tools/packs-fingerprint.mjs`
- `platform/api/test/packs-package.test.mjs`
- `.github/workflows/tests.yml` سطر 80: إضافة `packs-package` إلى حلقة اختبارات API (يمنع انجراف الحزمة لاحقاً).

**في الإنتاج عند التنفيذ (بعد موافقتك):** 6 جداول + 4 فهارس في D1 `alyssum-platform-api` فقط: `pk_studies`, `pk_study_versions`, `pk_packs`, `pk_pack_versions`, `pk_purchases`, `pk_entitlement_log`؛ و`ix_pk_studies`, `ix_pk_packs`, `ix_pk_purchases`, `ix_pk_entlog`. لا تغيير في أي جدول/فهرس موجود (77 جدولاً · 125 كائناً قبل ← 83 · 135 بعد)، ولا Worker ولا أسرار ولا proxy ولا بيانات.

## الهدف
Worker `alyssum-platform-api` (حساب `1dffae72b40ca6558da19b84eff8c864`، مضيف `api.alyssumhub.fyi`) · D1 `alyssum-platform-api` = `f13c16d3-1fe3-47b1-8bb6-0251a13043c8` (version `production`، أُنشئت 2026-10-12) · ربط `DB` في إعدادات الـWorker يشير إلى المعرّف نفسه. قُرئ حياً بقراءة فقط في `baseline.json` (`read_at`). سجل البيئات لا يعرّف إلا `production` و`local` (الأخيرة لا تُنشر إلى Cloudflare)، والنشر إلى الإنتاج يشترط `--production` و`ALLOW_PRODUCTION_DEPLOY=yes` معاً.

## بصمات SHA-256 (`sha256sum -c MANIFEST.sha256` من `platform/`)
| الملف | SHA-256 |
|---|---|
| `api/migrations/0005_product_packs.sql` | `186c4e70ca870de90dce0bee97a67e53a4308cab9e84c174e985cc34b91f2542` |
| `api/tools/migrate-plan.mjs` | `3d5cb6d9bce0874b9f810f7a1283cbaf1f06d72b7895e56577a99c13fc8d184c` |
| `docs/packs-deploy/rollback-0005.sql` | `00c4898d762c31e04c358c81155cdc8e2b0d9c87c966270e6d07d6adbb7a30dd` |
| `docs/packs-deploy/baseline-prod-ddl.sql` | `6fd061c5d0b307bfc66c37b897ca9cebb4285e6efb79f533bde6febe4c97c5ad` |
| `api/tools/packs-fingerprint.mjs` | `5ad1b5fd36de652eb137f0b5992c1e671d08c667f8ed0a8b62d0549dd34ec4d4` |

بصمة مخطط الإنتاج قبل الترحيل (`baseline.json`): `sha256_all = f4e20a9634e508e6cdd7b9046cd284fe7e14a2002b3e953f4b8de05b92bc0710` (77 جدولاً · 125 كائناً · 0 كائن `pk_` · `pf_meta` غير موجود · `wl_tx` = 0 صف).

## الفحص الآلي (`node --no-warnings platform/api/tools/packs-package-verify.mjs` = 32/32)
- الترحيل: `planMigration` يقبله (CREATE … IF NOT EXISTS فقط)؛ 6 جداول و4 فهارس بالأسماء المحددة؛ كلها `pk_`/`ix_pk_`؛ المفاتيح الأجنبية داخل `pk_*` فقط؛ بلا DROP/ALTER/DELETE/UPDATE/INSERT/REPLACE/PRAGMA/ATTACH/TRIGGER/VIEW/SELECT بعد حذف التعليقات. **ملاحظة:** كلمة DELETE تظهر 3 مرات فقط ضمن قيد المفتاح الأجنبي `ON DELETE CASCADE` (ليست أمراً)؛ الفحص يستثني هذه العبارة بعينها ويتحقق أن عددها 3.
- التراجع: `DROP TABLE IF EXISTS` للجداول الستة نفسها بالترتيب `pk_entitlement_log → pk_purchases → pk_pack_versions → pk_packs → pk_study_versions → pk_studies`، ويُتحقَّق آلياً أن كل ابن يسبق أباه.
- الهدف: سجل البيئات + `deploy.mjs` (الأسماء من السجل لا نصوص ثابتة، حساب الإنتاج الوحيد، `migrate` لا يُنشئ قاعدة ولا يكتب `pf_meta` ولا يستعمل `schema.sql`).
- البروفة على نسخة DDL الإنتاج (`node:sqlite`، المفاتيح الأجنبية ON): بصمة النسخة = `baseline.json`؛ +10 كائنات؛ لا كائن موجود تغيّر؛ idempotent؛ `foreign_key_check` فارغ؛ حذف الأب قبل الأبناء مع بيانات يُرفض؛ التراجع مع بيانات ينجح ويعيد المخطط **مطابقاً بايتاً ببايت**.

## الاختبارات المرتبطة (محلياً على هذا الـcommit)
`packs` 76 · `packs-purchase` 41 · `staged-modules` 26 · `migrations` 16 · `sourcing` 53 · `scout-deals` 27 · `boundaries` 328 · `envguard` 39 · `env-isolation` 33 · **`packs-package` 19** (يرفض ALTER/DROP/DELETE/UPDATE/INSERT/PRAGMA، جدول من وحدة أخرى، فهرساً على `orders`، جدولاً سابعاً، ترتيب تراجع خاطئاً، تعديل بايت، بيئة/حساب/baseline مخالف). كل ملفات `platform/api/test/*.test.mjs` (43) تنجح. CI على الفرع يُقرأ من check-runs لهذا الـcommit.

## مُتحقَّق منه محلياً ✔ / لم يُختبر على Cloudflare ✘
**✔ محلياً (بلا كتابة على الإنتاج):** كل ما سبق، وبصمة المخطط الحية = baseline (قراءة)، وأوامر RUNBOOK §3 (3.3–3.6) و`/health` (22 وحدة) جُرِّبت فعلاً على الإنتاج **قراءةً فقط**، ونقطة Time Travel (`GET …/time_travel/bookmark`) تردّ 200.
**✘ لم يُجرَّب على Cloudflare:** تطبيق الترحيل نفسه (`deploy.mjs migrate` لم يُشغَّل على الشبكة)؛ سلوك D1 الحية مع `CREATE … IF NOT EXISTS` والمفاتيح الأجنبية (البروفة على SQLite محلي لا على محرك D1)؛ تصدير SQL (`POST …/export`) واسترجاع Time Travel؛ أوامر RUNBOOK §6–§7؛ زمن/قفل D1 أثناء التطبيق؛ نشر الـWorker وتحميل وحدة packs فعلياً مع القاعدة الحية؛ فرق شيفرة الـWorker المنشور مقابل الفرع (`deploy.mjs diff`).

## المخاطر المتبقية
1. **محاكاة لا محرك D1:** البروفة على `node:sqlite`؛ فروق دقيقة محتملة (يخفّفها أن الجمل بسيطة ومعروفة وإضافية).
2. **تراجع يفقد سجل الاستحقاق إن وُجدت مشتريات** (الرصيد مخصوم في `wl_tx`): شرط §7 المسبق إلزامي؛ لا ينفع بعد أول عملية شراء إلا بالاسترداد أولاً.
3. **Time Travel يعيد القاعدة كلها:** ملاذ أخير لا بديل للتراجع الجراحي.
4. **`deploy.mjs migrate` لا يتحقق من معرّف D1:** يبحث بالاسم؛ لذا التحقق من الهوية في §3.3 يدوي (لم أضف حارساً جديداً التزاماً بنطاق «بلا ميزات جديدة»).
5. **الـWorker لاحقاً:** تفعيل الوحدة يحتاج نشراً بموافقة مستقلة؛ لم يُراجَع فرق الشيفرة الكامل (§8).
6. **مهمة المتصفح في CI** تبلغ سقف 6 ساعات (`test-hand.js`، قديمة وليست من الحزمة) فلا يوجد إثبات متصفح كامل لأي إيداع من هذا الفرع.

## خطوات التنفيذ المقترحة (بعد موافقتك الصريحة على هذا الـcommit)
§3 تحقق (هوية، `sha256sum -c`، بصمة = baseline) ← §4 نقطة Time Travel + تصدير ← §5 `deploy.mjs migrate --migration 0005_product_packs` ← §6 تحقق (83 جدولاً، 10 كائنات `pk_`، بصمة بدونها = baseline، `foreign_key_check` فارغ، `/health` ما زال 22) ← عند أي انحراف §7 (بعد شرط `pk_purchases = 0`). نشر الـWorker والـproxy خطوات منفصلة بموافقات منفصلة.
