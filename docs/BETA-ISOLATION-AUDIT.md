# تدقيق Beta وعزلها عن المنصة الأساسية (2026-12-07)

الحالة عند التدقيق: Beta **متوقفة** (4 Workers بلا workers.dev ولا cron، كل روابطها 404)، لم يُحذف أي مورد. هذا التقرير للمراجعة؛ **لا حذف لمورد خارجي ولا نشر إنتاجي قبل موافقة صريحة**.
أساس الفحص: `main` عند `e75a79120`، 5047 ملفاً متتبَّعاً، 57 منها باسم يحوي beta.

## 1) الخلاصة

- **Production لا تعتمد على Beta في أي مسار تشغيل.** لا صفحة ولا Worker ولا workflow إنتاجي يستدعي مورداً من Beta (التتبّع بالاستدعاء الفعلي لا بالأسماء — القسم 2).
- ما يربط Beta بالنواة **ثلاثة أشياء فقط**: (أ) حارس البيئات `envguard` + سجل `env-registry` (عام، يحمي Production نفسها)؛ (ب) وحدة `modules/beta.js` تُحمَّل **فقط** حين `ENVIRONMENT != production`؛ (ج) جداول `beta_invites/beta_feedback/beta_usage` في المخطط والهجرة الأساسية.
- كانت حراسات عزل أمنية مهمة (`envguard`, `migrations`, `beta-isolation`, `beta-boot`, سياسة workflows) **لا تعمل إلا داخل workflows باسم Beta** بمرشّحات مسارات. نُقلت إلى `tests.yml` (يعمل على كل فرع) — هذا أهم مكسب أمني في التدقيق.
- اكتُشف فشل CI قائم قبل التدقيق: اختبار `scripts/test-beta-deploy.js` قديم بعد إضافة حارس LAURA الذي يشترط `--keep-existing` لنشر Worker الإنتاج. أُصلح الاختبار (الحارس نفسه لم يُمسّ وما زال يرفض بدونه — تُحقق منه).

## 2) خريطة الاعتماد (أسئلة المرحلة 2)

| # | السؤال | الجواب | الدليل |
|---|---|---|---|
| 1 | هل تعتمد صفحة/خدمة أساسية على Worker/D1/Supabase لـBeta؟ | **لا** | بحث بالمضيفات والمعرّفات (`alyssum-beta*`, `contact-alyssumbio`, `xhdnqnxmcmfhrgctlkzy`, `/v1/beta`, `beta-start`, `BETA_`) في `assets/ saas/ admin-preview/ *.html` = صفر؛ `config.js` يشير إلى `api.alyssumhub.fyi` فقط؛ بطاقة Beta سُحبت من saas في `8f133568` |
| 2 | هل يستدعي Spatial Core أي مورد Beta؟ | **لا** | صفر مضيفات؛ كلمة "Beta" في `admin-theme.js/.css` (`.atm-beta`) واختبار `holo-settings.js` شارة ميزة لا بيئة — **تبقى** |
| 3 | إعدادات/أسرار مشتركة؟ | **لا** (بالتصميم) | حساب Cloudflare Beta مستقل (`cca391fb…`)؛ Supabase `alyssum-beta` مستقل؛ أسرار `BETA_*` في بيئة GitHub `alyssumdz-beta` فقط، وW7 يمنع استعمالها خارج ملفات `beta-*`. ملاحظة: `environments.json` يحوي أسماء/مضيفات Production **كقائمة منع** لـBeta (لا أسرار) |
| 4 | وظائف/اختبارات لا تعمل إلا بوجود Beta حيّة؟ | **اثنان فقط** | `beta-supabase.integration.mjs` و`d1-beta.integration.mjs` (بلا `--local`) يحتاجان بيانات اعتماد Beta وتتخطّى بصدق دونها؛ والباقي يعمل محلياً |
| 5 | كود مكرّر؟ | نعم، **مقصود ومحروس** | `envguard.js` و`env-registry.js` منسوخان في `platform/api/src` و`platform/gateway/src` (اختبار envguard يتحقق من التطابق؛ `sync.mjs --check` من المصدر `environments.json`) |
| 6 | هل تعمل اختبارات API/UI/العزل بلا Beta حيّة؟ | **نعم** | القسم 5: كل اختبارات النواة (26) نجحت دون أي متغير `BETA_*` |
| 7 | هل تعتمد خدمة إنتاج أو مستخدم حقيقي على Beta؟ | **لا** | لا workflow إنتاجي يذكر Beta (0 من 9)؛ لا Worker إنتاجي يقرأ KV/D1 لـBeta؛ Beta خدمة تجارب بدعوات، وهي متوقفة الآن دون أثر على Production |

**مسار الإقلاع في Production:** `platform/api/src/index.js` → `boot()`: `validateEnvironment`، ثم `nonProd = (ENVIRONMENT != production)`؛ وحدة `beta` تُضاف **فقط** إذا `nonProd` (`modules: nonProd ? [...MODULES, beta] : MODULES`). Production بلا `ENVIRONMENT` تبقى بسلوكها القائم. `requestGate` (خطّاف حدود الاستخدام) = `null` إلا إذا ركّبته وحدة Beta. قيد المزوّد `provider_not_allowed_in_beta` يعمل في غير الإنتاج فقط.

## 3) التصنيف

### A — يبقى (لا يُمسّ)
| العنصر | الموقع | الوظيفة / الاعتماد | سبب البقاء | التحقق |
|---|---|---|---|---|
| منصة API وبوابة الشحن | `platform/api`, `platform/gateway` | النواة | Production | اختبارات 26 ناجحة |
| Spatial Core + LAURA | `admin-preview/spatial*`, `spatial-logs/`, `modules/laura.js`, `assets/js/laura*.js` | واجهة النواة | شرط صريح | صفر مراجع Beta؛ laura* (5) ناجحة |
| `envguard.js` + `env-registry.js` (نسختان) | `platform/{api,gateway}/src` | فشل مُغلَق: يمنع خلط الهوية بين البيئات ويحمي Production أيضاً (`checkIdentity`) | حماية متعددة البيئات حتى بلا Beta | `envguard.test` |
| `environments.json` + `sync.mjs` | `platform/env/` | مصدر السجل المولَّد | يغذّي envguard وأدوات النشر الإنتاجية (`deploy.mjs --env production`) | `sync.mjs --check` |
| أدوات النشر | `platform/{api,gateway}/tools/deploy.mjs`, `d1-migrate.mjs`, `migrate-lib.mjs` | نشر Production يدوياً (`--env production`) + حارس `--keep-existing` | نشر الإنتاج يمرّ بها | `test-beta-deploy.js` (40/40) |
| جداول `beta_*` في `schema.sql` و`0001_baseline.sql` | `platform/api/` | مخطط/هجرة مطبَّقان | تعديل هجرة مطبَّقة خطر؛ جداول فارغة غير ضارة | `migrations.test` |
| شارة "Beta" الميزة | `assets/js/admin-theme.*` | تسمية ميزة | ليست بيئة | — |
| إصلاحات مشتركة (`admin.html` ×4، `app.js` `#dg-box`، `make-template.py` payments) | | إصلاحات عامة | تخدم Production | tests.yml |
| اختبارات عزل المستأجرين | `isolation*.test.mjs`, `boundaries`, `hardening` | أمني | قاعدة 6 | ناجحة |

### B — نقل/دمج (نُفِّذ جزئياً)
| العنصر | الإجراء | الحالة |
|---|---|---|
| `envguard.test`, `migrations.test`, `beta-isolation.test`, `gateway/beta-boot.test`, `sync.mjs --check`, `test-workflow-policy.py` | كانت تعمل داخل `beta-static-tests.yml` بمرشّح مسارات فقط ← أُضيفت إلى `tests.yml` | **نُفِّذ** |
| `scripts/test-beta-deploy.js` (اختبار نشر Production dry-run قديم) | إصلاح الاختبار | **نُفِّذ** |
| 10 اختبارات منصة غير موصولة بأي CI: `laura*` (5)، `deposits`, `marketplace`, `suppliers`, `config-passthrough`, `deploy-diff` | كلها تنجح محلياً؛ يُقترح وصلها بـ`tests.yml` | مقترح (خارج نطاق Beta، لم يُنفَّذ) |
| إعادة تسمية `beta-isolation`/`beta-boot` إلى `env-isolation` | تجميلي، يمسّ مراجع workflows | مقترح |

### C — إزالة من المستودع (مقترح، **لم يُنفَّذ**، ينتظر الموافقة)
لا شيء منها مستورد من كود Production (تحقق: بحث `import`/مسارات).
| العنصر | الموقع | الوظيفة | الاعتماد | ملاحظة |
|---|---|---|---|---|
| وحدة Beta + ربطها | `modules/beta.js`، `import`/`modules: nonProd ? […, beta]` في `index.js`، `requestGate` في `core.js`، CORS `/v1/beta/*` | تسجيل بدعوات | تُحمَّل في non-prod فقط | **يمسّ ملفات Worker الإنتاج** ← يتطلب نشراً لاحقاً؛ يُنصح به بعد إعادة تقييم Beta |
| `platform/release/` (228K) | خط إصدار Beta | يعتمد على adapters Cloudflare Beta | workflow `beta-release.yml` | + اختباراته |
| `platform/beta-sync/` (184K) | محرك المزامنة (Worker متوقف) | | | 88 اختباراً |
| `platform/env/beta/`, `beta-content/`, `scripts/build-beta.py`, `supabase-beta-*.mjs`, `test-beta-*.js` | بناء/نشر الواجهة الساكنة | | `beta-*` workflows | |
| workflows: `beta-integration.yml`, `beta-release.yml`, `beta-static-tests.yml` | | | `test-workflow-policy.py` يفترض وجودها (W0b) ← يلزم تعديله معها | |
| `platform/supabase/tests/beta/`, `platform/api/test/beta-module.test.mjs`, `integration/d1-beta`, `integration/chargily-sandbox` | | | | احتفظ بـ`beta-no-fallback`/`beta-bundle` ما دام Supabase Beta قائماً |
| وثائق: `docs/BETA-*.md` (8 ملفات)، `.gitignore: beta-release/` | | | | |
| فروع/وسوم Git (القسم 4-D) | | | | |

**سبب عدم التنفيذ الآن:** إزالة C حذف واسع لا رجعة سهلة فيه إن عادت Beta (وإن كان التاريخ يحفظها)، ويمسّ ملفات تُنشر إلى Worker الإنتاج (index/core) ← قرارك. أقترح مرحلتين: (1) حذف الكتل المستقلة (release, beta-sync, env/beta, workflows, docs) بلا أي مسّ لكود Production؛ (2) لاحقاً إزالة وحدة Beta من الـWorker مع نشر إنتاجي مُوافَق عليه.

### D — موارد خارجية (**لا حذف قبل موافقة صريحة**)
| المورد | المعرّف | الحساب | الوظيفة | يعتمد عليه | التحقق قبل الحذف |
|---|---|---|---|---|---|
| Worker `alyssum-beta-sync` | id `alyssum-beta-sync` | CF `cca391fbac088acd3d8e8e07945eb4ee` | مزامنة Legacy→Beta (متوقف، بلا cron) | D1 `alyssum-beta-sync`، KV `alyssum-beta-web-files` | حالة `enabled=false` تحقّقت |
| Worker `alyssum-beta-web` | id `alyssum-beta-web` | نفسه | يخدم الواجهة من KV (متوقف) | KV | 404 على الرابط |
| Worker `alyssum-platform-api-beta` | id `alyssum-platform-api-beta` | نفسه | API Beta (متوقف) | D1 `alyssum-platform-api-beta` | |
| Worker `alyssum-shipping-gateway-beta` | id `alyssum-shipping-gateway-beta` | نفسه | بوابة شحن Beta (متوقف) | D1 `alyssum-shipping-gateway-beta` | |
| D1 `alyssum-beta-sync` | `f32c8897-3a0a-4763-8d74-af1572a36cd9` (1.9MB) | نفسه | حالة المزامنة | | |
| D1 `alyssum-platform-api-beta` | `d622d13e-6f66-4fe4-b39f-c5afabab766e` (2.5MB) | نفسه | بيانات Beta (دعوات/متاجر تجريبية) | | **تصدير قبل الحذف** |
| D1 `alyssum-shipping-gateway-beta` | `cc560f60-9a77-4b75-8841-76b55e4572da` (135KB) | نفسه | | | |
| KV `alyssum-beta-web-files` | `7d8e6e19c6c247f99364ba8d90383872` | نفسه | ملفات الواجهة الساكنة | | |
| الحساب نفسه | `cca391fb…` ("Contact.alyssumbio@gmail.com's Account") | | حساب Beta | | **لا يُحذف الحساب**؛ يحوي فقط الموارد أعلاه (R2/Pages: لا شيء أو بلا صلاحية قراءة) ويُحتفظ به ما لم تقرّر غير ذلك |
| مشروع Supabase `alyssum-beta` | ref `xhdnqnxmcmfhrgctlkzy` | حساب Supabase لـBeta | قاعدة/مصادقة/Edge Functions (`platform-proxy`…) Beta | | **غير مرئي** لأداة Supabase في هذه الجلسة (ترى فقط `ALYSSUMDZ` و`imaginia-staging`) ← لم أفحص وظائفه؛ يلزم تأكيد منك أن المشروع المقصود هو هذا المرجع بالذات قبل أي حذف |
| بيئة GitHub `alyssumdz-beta` + أسرار `BETA_*` | | repo | | workflows `beta-*` | واجهة GitHub لهذه البيئة محجوبة عني ← تحقّق يدوي |
| فروع: `beta/launch-local` (8fbbe75b), `beta/supabase-isolation` (b953af00), `beta/sync-fixture` (064ac5f4), `beta/sync-pipeline` (69a1829c، مدموج في main), `beta/worker-runtime-isolation` (3aaef710) | | repo | | | تُحذف بعد التأكد أنها مدموجة/غير لازمة |
| وسوم: `beta-approved/47e35756`, `/dfa56e89`, `/f523dfd9` | | repo | | | حذف الوسم يوقف أي نشر مرتبط به |
| موارد `-beta` قديمة محتملة في حساب Cloudflare الإنتاجي (BETA-LIVE: "تُحذف يدوياً") | | **حساب Production** | | | **لم أفحصها ولن ألمسها** (التوكن لا يرى إلا حساب Beta)؛ تُفحص بمعرفتك |

**ترتيب الحذف المقترح عند الموافقة:** (1) تصدير D1 `platform-api-beta` احتياطياً؛ (2) حذف Workers الأربعة؛ (3) حذف D1 الثلاثة وKV؛ (4) Supabase Beta بعد التأكد من المرجع؛ (5) بيئة GitHub/الأسرار؛ (6) الفروع والوسوم. كل خطوة بتأكيد منفصل.

## 4) المخاطر ونقاط مفتوحة
1. `beta-static-tests.yml` كان فاشلاً على آخر 5 دفعات (السبب المحدّد أعلاه وأُصلح هنا؛ لم يُتحقق منه على CI بعد لأن الفرع محلي).
2. Supabase `alyssum-beta` وبيئة GitHub غير قابلين للفحص من هذه الجلسة.
3. وجود جداول `beta_*` في D1 الإنتاج (من الهجرة الأساسية) لم يُتحقق منه حياً (لا لمس لـProduction)؛ وهي فارغة غالباً وغير ضارة.
4. إزالة وحدة Beta من Worker الإنتاج تعني نشراً إنتاجياً لاحقاً — مؤجَّلة.
5. تلاعب الأسعار في Beta/Production: مؤجَّل ويجب إصلاحه قبل أي دفع إلكتروني حي (قرار سابق).
6. 10 اختبارات منصة غير موصولة بأي CI (laura وغيرها).
