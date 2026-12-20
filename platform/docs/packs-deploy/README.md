# حزمة مراجعة نشر Product Packs على D1 الإنتاجية

**الحالة: للمراجعة فقط. لم يُطبَّق ترحيل على الإنتاج، لم يُنشر Worker أو proxy، لم يُدمج شيء إلى `main`، ولم يُغيَّر أي إعداد أو بيانات إنتاجية.** المرجع: تقرير الجاهزية `docs/product-packs-readiness.md`. خطوات التنفيذ في `RUNBOOK.md`. موافقة مالك المنتج الحالية: §3 و§4 (تحضير وتحقق ونسخ احتياطية) فقط؛ **§5 غير مُوافَق عليها** وتحتاج موافقة مستقلة وصريحة.

## ما الذي يتغيّر
**في المستودع (إضافات، وتعديل `deploy.mjs` و`tests.yml` فقط):**
- `platform/docs/packs-deploy/` — `README.md` · `RUNBOOK.md` · `rollback-0005.sql` · `baseline.json` · `baseline-prod-ddl.sql` · `live-test-report.json` · `MANIFEST.sha256`
- `platform/api/tools/` — `migrate-core.mjs` (نواة الترحيل + حارس الهوية) · `migrate-live-test.mjs` (تجارب D1 الحقيقية) · `packs-package-verify.mjs` · `packs-fingerprint.mjs`
- `platform/api/test/` — `packs-package.test.mjs` · `migrate-core.test.mjs`
- **تعديل `platform/api/tools/deploy.mjs`:** خطوة `migrate` صارت تفوّض إلى `migrate-core.mjs` وتشترط `--expect-d1 <uuid>` (حارس جديد بطلبك)، وتطبّق الجمل في دفعة ذرّية، وتتحقق من النطاق بعد التطبيق. لا أثر على بقية خطوات `deploy.mjs`.
- `.github/workflows/tests.yml` سطر 80: إضافة `packs-package` و`migrate-core` إلى حلقة اختبارات API.

**في الإنتاج عند التنفيذ (بعد موافقتك المستقلة):** 6 جداول + 4 فهارس في D1 `alyssum-platform-api` فقط: `pk_studies`, `pk_study_versions`, `pk_packs`, `pk_pack_versions`, `pk_purchases`, `pk_entitlement_log`؛ و`ix_pk_studies`, `ix_pk_packs`, `ix_pk_purchases`, `ix_pk_entlog`. لا تغيير في أي كائن موجود (77 جدولاً · 125 كائناً قبل ← 83 · 135 بعد)، ولا Worker ولا أسرار ولا proxy ولا بيانات.

## الهدف
Worker `alyssum-platform-api` (حساب `1dffae72b40ca6558da19b84eff8c864`، مضيف `api.alyssumhub.fyi`) · D1 `alyssum-platform-api` = `f13c16d3-1fe3-47b1-8bb6-0251a13043c8` (version `production`، أُنشئت 2026-10-12) · ربط `DB` في الـWorker يشير إليه. سجل البيئات لا يعرّف إلا `production` و`local`، والنشر إلى الإنتاج يشترط `--production` و`ALLOW_PRODUCTION_DEPLOY=yes`. **حارس الهوية الجديد:** `migrate` لا يعمل بلا `--expect-d1 f13c16d3-…` مطابق لمعرّف القاعدة الموجودة بالاسم وللربط في الـWorker.

## بصمات SHA-256 (`sha256sum -c MANIFEST.sha256` من `platform/`)
| الملف | SHA-256 |
|---|---|
| `api/migrations/0005_product_packs.sql` | `186c4e70ca870de90dce0bee97a67e53a4308cab9e84c174e985cc34b91f2542` |
| `api/tools/migrate-plan.mjs` | `3d5cb6d9bce0874b9f810f7a1283cbaf1f06d72b7895e56577a99c13fc8d184c` |
| `docs/packs-deploy/rollback-0005.sql` | `00c4898d762c31e04c358c81155cdc8e2b0d9c87c966270e6d07d6adbb7a30dd` |
| `docs/packs-deploy/baseline-prod-ddl.sql` | `6fd061c5d0b307bfc66c37b897ca9cebb4285e6efb79f533bde6febe4c97c5ad` |
| `api/tools/packs-fingerprint.mjs` | `5ad1b5fd36de652eb137f0b5992c1e671d08c667f8ed0a8b62d0549dd34ec4d4` |
| `api/tools/migrate-core.mjs` | `15f4099ed2d96fd11c0ab1cd6222a29d70f81044684ab78c673573d4aa0261d9` |

`live-test-report.json` (دليل التجارب الحقيقية، غير مفروض بالمانيفست): `b8a98766962a23f6bd2dee39b185cd8740f1de4daf54e249932dd5942e64b402`. بصمة مخطط الإنتاج قبل الترحيل (`baseline.json`): `f4e20a9634e508e6cdd7b9046cd284fe7e14a2002b3e953f4b8de05b92bc0710` (77 جدولاً · 125 كائناً · 0 `pk_` · لا `pf_meta` · `wl_tx` = 0).

## تجارب حقيقية على D1 اختبارية (Cloudflare الفعلية — لا محاكاة) — `44/44 ✓`
نُفِّذت بـ`node tools/migrate-live-test.mjs` بتاريخ 2026-12-20: أُنشئت **7 قواعد D1 اختبارية** بنسخة DDL الإنتاج (بصمتها = `baseline.json`) وبيانات اصطناعية، 194 طلباً إلى واجهة Cloudflare في 57 ثانية، ثم حُذفت كلها (تحقق: لا قواعد `migtest` متبقية). **الإنتاج: قراءة فقط** — حارس داخل الأداة يرفض أي طلب غير SELECT/GET إلى معرّف الإنتاج قبل إرساله؛ وبصمة مخطط الإنتاج بعد التجارب = `baseline.json`.
| التجربة | النتيجة الفعلية على D1 |
|---|---|
| E1 حارس المعرّف (10 حالات: بلا معرّف، معرّف مشوّه، معرّف الإنتاج، معرّف عشوائي، اسم غير موجود، اسم الإنتاج بمعرّف الاختبار، ربط Worker الإنتاج الحقيقي، ترحيل بـDROP/ALTER/DELETE) | كلها تُرفض **قبل أي كتابة**؛ مخطط وبيانات القاعدة لم يتغيرا |
| E2 تنفيذ `migrateOnce` (الذرّي) | +10 كائنات بالضبط (6 جداول + 4 فهارس)؛ بصمة غير `pk_` = baseline؛ صفوف الجداول الـ77 وبيانات `wl_*` لم تتغيّر؛ `foreign_key_check` فارغ؛ لا `pf_meta` |
| E3 إعادة التنفيذ | idempotent: لا إضافة، ولا مسّ ببيانات `pk_` الموجودة |
| E4 فشل جزئي (فهرس معطوب كجملة أخيرة) | **تسلسلي:** يفشل بعد 10/11 ويترك حالة جزئية (10 كائنات) ثم تُكمله إعادة التشغيل الصحيحة؛ **ذرّي (المعتمد):** `0/11` — لا أثر؛ تعارض اسم يُكتشف قبل الكتابة؛ D1 نفسها ترفض الدفعة المتعارضة كاملة |
| E5 تراجع | شرط `pk_purchases=0` مُجرَّب: `(0,0,0)` ⇒ آمن، وبعد شراء `(1,1,1)` ⇒ ممنوع؛ حذف الأب أولاً يُرفض (`FOREIGN KEY constraint failed`)؛ `rollback-0005.sql` بالترتيب ينجح مع بيانات ويعيد المخطط = baseline؛ بيانات `wl_*` سليمة؛ إعادة الترحيل بعده تعيد الحالة نفسها |
| E6 استرجاع النسخ | **Time Travel:** استرجاع إلى نقطة ما قبل الترحيل أزال `pk_*` والكتابات اللاحقة وأعاد المخطط والبيانات، وردّ `previous_bookmark`؛ **تصدير SQL ← استيراد في قاعدة جديدة:** المخطط (135 كائناً) والبيانات مطابقان بالبصمة |

## الفحص الآلي والاختبارات المحلية (CI)
- `node --no-warnings platform/api/tools/packs-package-verify.mjs` = **34/34**: الترحيل CREATE…IF NOT EXISTS فقط، 6 جداول + 4 فهارس بأسمائها، كلها `pk_`/`ix_pk_`، بلا DROP/ALTER/DELETE/UPDATE/INSERT/PRAGMA/ATTACH/TRIGGER/VIEW/SELECT بعد حذف التعليقات (الاستثناء الوحيد `ON DELETE CASCADE` ×3 كقيد مفتاح أجنبي لا أمر)، ترتيب التراجع، سجل البيئات، وجود الحارس في `deploy.mjs` والنواة، بصمات المانيفست، وبروفة SQLite المحلية.
- اختبارات: `packs-package` 21 · `migrate-core` 17 (عميل Cloudflare وهمي — **محاكاة**، لذلك أُضيفت التجارب الحقيقية أعلاه) · `packs` 76 · `packs-purchase` 41 · `staged-modules` 26 · `migrations` 16 · `sourcing` 53 · `scout-deals` 27 · `boundaries` 328 · `envguard` 39 · `env-isolation` 33.

## ما اختُبر فعلاً وما لم يُختبر
**✔ على Cloudflare فعلياً (D1 اختبارية):** الحارس، الترحيل الذرّي، إعادة التنفيذ، الفشل الجزئي والذرّية، تعارض الأسماء، شرط `pk_purchases`، فرض المفاتيح الأجنبية، التراجع بالترتيب، Time Travel (bookmark + restore)، تصدير SQL واستيراده؛ وقراءة فقط على الإنتاج (الهوية، الربط، البصمة، `/health` = 22).
**✘ لم يُختبر:**
1. **`deploy.mjs migrate` نفسه على الشبكة:** غير ممكن بلا استهداف الإنتاج — `envguard` يمنع النشر إلى غير `production`؛ اختُبرت النواة `migrate-core.mjs` التي يستدعيها حرفياً، أما السطور الرابطة (قراءة المعطيات والتمرير) فاختُبرت بفحوص نصية (`migrate-core.test.mjs` و`packs-package-verify.mjs`) لا بتشغيل حي.
2. الجانب الإيجابي لحارس ربط الـWorker (أي ربط مطابق) لم يُشغَّل حياً لأنه يستلزم هدف الإنتاج؛ جُرِّب سلبياً حياً (يُرفض حين لا يطابق)، وإيجابياً بعميل وهمي، وبقراءة ربط الـWorker الحية (§3.3: `DB=f13c16d3-…`).
3. الترحيل على قاعدة الإنتاج الفعلية (حجمها ~55 MB و77 جدولاً، حركة حية)، وزمن/قفل D1 معها.
4. نشر الـWorker وتحميل وحدة packs فعلياً، وفرق شيفرة الـWorker المنشور مقابل الفرع.
5. تصدير/استرجاع قاعدة الإنتاج نفسها (جُرِّب الآليتان على قواعد اختبارية؛ تُنفَّذان على الإنتاج في §4 عند الموافقة).
6. مهمة المتصفح في CI تبلغ سقف 6 ساعات (`test-hand.js`، ليست من الحزمة).

## المخاطر المتبقية
1. **اختبار بالنواة لا بالأمر الإنتاجي الكامل** (البند 1 أعلاه) — يخفّفه أن الأمر طبقة رقيقة وقابل للمراجعة سطراً بسطر (`deploy.mjs` 5 أسطر).
2. **التراجع يمحو سجل الاستحقاق إن وُجدت مشتريات** (الرصيد مخصوم في `wl_tx`): الشرط المسبق في RUNBOOK §7 إلزامي ومُجرَّب؛ بعد أول عملية شراء يتطلب الاسترداد أولاً.
3. **Time Travel يعيد القاعدة كلها** (يفقد كل ما بعد النقطة): ملاذ أخير لا بديل للتراجع الجراحي.
4. **حجم الإنتاج وحركته** لم يُحاكيا (القواعد الاختبارية صغيرة)؛ الترحيل إضافي وفوري عادةً لكن لم يُقَس زمنه على 55 MB.
5. **الـWorker لاحقاً:** تفعيل الوحدة يحتاج نشراً بموافقة مستقلة (RUNBOOK §8).

## خطوات التنفيذ المقترحة (بعد موافقة مستقلة وصريحة على §5)
§3 تحقق (هوية، `sha256sum -c`، بصمة = baseline) ← §4 نقطة Time Travel + تصدير SQL ← §5 `deploy.mjs migrate --migration 0005_product_packs --expect-d1 f13c16d3-1fe3-47b1-8bb6-0251a13043c8` ← §6 تحقق (83 جدولاً · 135 كائناً · بصمة بدون `pk_` = baseline · `foreign_key_check` فارغ · `/health` ما زال 22) ← عند أي انحراف §7 (بعد شرط `pk_purchases = 0`). نشر الـWorker والـproxy خطوتان منفصلتان بموافقتين منفصلتين.
