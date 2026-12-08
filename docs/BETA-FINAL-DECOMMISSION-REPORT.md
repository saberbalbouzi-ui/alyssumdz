# التقرير النهائي لتفكيك Beta

> مراجعة واحدة ختامية. يحلّ هذا الملف محل `BETA-DECOMMISSION-REPORT.md` و`BETA-ISOLATION-CI-REPORT.md` (غير مُلتزَمَين)، ولا تُفتح بعده جولة تدقيق أخرى.
> الحدود التي التُزم بها: لا دمج، لا نشر، لا حذف خارجي، لا تعديل على Production. كل الفحوص الحية **قراءة فقط**، ولم تُقرأ أو تُنسخ قيم أسرار.

## 1) النتيجة والتوصية الواحدة

**أوصي بقبول إزالة Beta.** الفرع `audit/beta-isolation` عند `6b4d7b171db31a81e9e966ff4e56958e77d6dfb7` لا يعتمد على أي مورد Beta، وسلوك Production فيه مطابق للأساس `main` (`e75a79120`). كل موارد Beta الخارجية المحصاة (قسم 6) معزولة تماماً، ولا يوجد بينها مورد مشترك مع Production.

**أنصح بالموافقة على الأمرين معاً، بهذا الترتيب:** (1) دمج الفرع (يغيّر المستودع فقط ولا يغيّر Production المنشور حتى أول نشر لك)؛ (2) تنفيذ قائمة الحذف الخارجية في القسم 6.

**شرط واحد عند أول نشر لـProduction من هذا الكود** (ليس شرطاً للدمج): تأكد أن متغير `ENVIRONMENT` في Worker الإنتاج غير موجود أو قيمته `production`. الكود الجديد يرفض أي قيمة أخرى بـ503 (فشل مُغلَق)، وهذا بالضبط ما يحمي من تسرب إعداد Beta. تفاصيله في القسم 7.

## 2) ما فُحص

| المحور | الدليل | النتيجة |
|---|---|---|
| كود الفرع | `git grep` لمراجع مسارات محذوفة وأسماء Beta | لا مراجع معلّقة؛ ما بقي مبرَّر (قسم 5) |
| الاختبارات محلياً | كل `platform/api/test` (37) و`platform/gateway/test` (3) + اختبارات الجذر + نسخة نظيفة بـ`env -i` | ناجحة |
| CI على `6b4d7b171` (التشغيل 48047998720) | `isolation-guards` (7 خطوات) وكل NEXUS ناجحة | خمسة إخفاقات، كلها موجودة في `main` كما هي: `test-shipsup.js` وأربع خطوات `ui` (`test-hand`، `test-kind`، `test-edition-live`، `test-edition-real`). لا إخفاق جديد |
| سلوك Production | تشغيل Worker الأساس والجديد بلا `ENVIRONMENT` على 17 طلباً | ردود وكودات ورؤوس **متطابقة حرفياً**، الاتصالات الصادرة متطابقة |
| Supabase Production `ALYSSUMDZ` | قراءة فقط | سليم؛ 20 دالة، 42 جدولاً، 6 هجرات، بلا فروع؛ لا اسم أو مرجع لـBeta |
| دوال Edge Production | `platform-proxy` قُرئت بنفسي، والـ19 الباقية بفحص نصي (انظر أدناه) | الـ20 دالة كلها بلا أي ذكر لـBeta أو للمرجع `xhdnqnxmcmfhrgctlkzy` أو `contact-alyssumbio` أو `alyssum-beta` أو `workers.dev`. الظهوران الوحيدان لكلمة `beta` بريئان: مسار Gemini العام `v1beta` في `ai-video` و`ai`. (الـ19 فُحصت عبر وكيل فرعي قرأ كل شيفرة بنص كامل؛ لم يُنقل أي سر) |
| GitHub workflows | 9 workflows باقية | أسرارها `BACKUP_PASSPHRASE` و`META_*` و`SUPABASE_SERVICE_KEY` فقط؛ لا `BETA_*`؛ `backup.yml` يشير إلى Production؛ لا wrangler ولا نشر؛ قاعدة W9 تفشل CI عند أي مرجع لـBeta |
| Cloudflare (الحساب المرئي لي) | قائمة الموارد + `settings` لكل Worker، قراءة فقط | الحساب كله Beta (قسم 6). **كل ربط يشير إلى موارد Beta فقط** |

### ربط Workers Beta (من Cloudflare مباشرة)

| Worker | ENVIRONMENT | D1 | الخدمات/KV | روابط خارجية |
|---|---|---|---|---|
| `alyssum-platform-api-beta` | `beta` | `d622d13e-…` (Beta) | لا | `PUBLIC_URL` على `*.contact-alyssumbio.workers.dev` |
| `alyssum-shipping-gateway-beta` | `beta` | `cc560f60-…` (Beta) | service ← `alyssum-platform-api-beta` | `PLATFORM_URL` على workers.dev الخاص بـBeta |
| `alyssum-beta-web` | `beta` | لا | KV `7d8e6e19…` | لا |
| `alyssum-beta-sync` | `beta` | `f32c8897-…` (Beta) | service ← `alyssum-beta-web`، KV `7d8e6e19…` | `BETA_SUPABASE_URL` = المرجع `xhdnqnxmcmfhrgctlkzy` (Beta)، يقرأ المستودع `main` للمزامنة فقط |

حساب Cloudflare المرئي (`cca391fbac088acd3d8e8e07945eb4ee`) هو الحساب الوحيد لهذا الرمز، **بلا أي zone**، أي لا يحوي `alyssumdz.com` ولا `alyssumhub.fyi`. R2 غير مفعّل أصلاً (لا بيانات هناك). Workers الإنتاج (`alyssum-platform-api` و`alyssum-shipping-gateway`) **ليست في هذا الحساب**، فهي في حساب آخر لا يصله رمز الجلسة (قسم 7).

## 3) مراجعة `isolation-guards`

الوظيفة المستقلة في `tests.yml` تشغّل سبع خطوات: تزامن سجل البيئات، `envguard`، الهجرات، `env-isolation`، `env-boot`، `test-deploy-guard`، سياسة الـworkflows. **لا شيء فيها يخص Beta وظيفياً بعد التفكيك**؛ هي تحمي حدود Production: الفشل المُغلَق عند إعداد خاطئ، منع اعتمادات حيّة خارج الإنتاج، رفض نشر بلا تأكيدَين، `--keep-existing`، ومنع أي workflow من حمل أسرار نشر. كلفتها نحو دقيقة ومستقلة عن إخفاقات `main` القديمة.

**التوصية: تبقى دائمة** (لا مؤقتة)، ويُترك اسمها كما هو. الأثر الوحيد المتبقي لـBeta فيها اسم تعليق وعبارة في اسم خطوة السياسة («بلا أثر لـBeta»)، وهو مقصود لأنه الحارس ضد عودته. إن أردت إزالتها يوماً فبقرار معلن، لا بحجة أنها «كانت لـBeta».

## 4) إثبات استقلال Production

1. **الكود:** Production بلا `ENVIRONMENT` ← `environment=null`، بلا حارس خروج، وهو السلوك السابق نفسه. وحدة `beta.js` لم تكن تُحمَّل في Production أصلاً.
2. **الفحص التفاضلي:** الأساس والجديد متطابقان في 17 طلباً، بما فيها `/v1/beta/*` ← 401 في الاثنين.
3. **الخدمات الحية:** لا دالة ولا جدول ولا هجرة في Supabase Production تذكر Beta؛ `platform-proxy` تعتمد أسراراً (`PLATFORM_URL`/`PLATFORM_KEY`) لا مرجعاً مكتوباً.
4. **لا مورد مشترك:** مرجع Supabase الخاص بـBeta (`xhdnqnxmcmfhrgctlkzy`) غير مرئي لحساب Production أصلاً، وكل ربط Cloudflare لـBeta يشير إلى مواردها فقط (قسم 2).

## 5) مراجع Beta المتبقية في الكود وسبب بقائها

| الموضع | السبب |
|---|---|
| جداول `beta_invites/feedback/usage` في `schema.sql` وهجرة `0001_baseline.sql` | هجرة مطبَّقة لا تُعدَّل؛ قاعدة Production لا تُمسّ. موسومة `LEGACY` في اختبار الحدود. إسقاطها لاحقاً بهجرة جديدة وقرار مستقل |
| `scripts/test-workflow-policy.py` (قاعدة W9) | حارس يمنع عودة Beta |
| `envguard.test.mjs` و`test-deploy-guard.js` | اختبارات انحدار: `beta` بيئة مجهولة و`--env beta` مرفوض |
| `tests.yml` (تعليق واسم خطوة)، `platform/env/README.md`، `platform/docs/changelog.md`، `LAURA-ACTIVATION.md`، `LAURA-REPORT.md` | توثيق وتاريخ |
| `docs/BETA-ISOLATION-AUDIT.md` | سجل التدقيق |
| `admin.html:2924` تعليق | ملف مولَّد |
| ليست بيئة Beta | شارة Spatial Core، روابط Gemini `v1beta`، متغير `beta` في كود الصور، اسم اختبار في `test-ecotrack-desks.js` |

لا أسرار ولا متغيرات ولا workflows ولا اختبارات Beta متبقية في المستودع. مصير كل workflow: `beta-integration` و`beta-release` و`beta-static-tests` **حُذفت**؛ `tests` **بقيت** (مع `isolation-guards`)؛ والباقية (`backup`، `clone-page`، `keepalive`، `publish-site`، `release`، `seo`، `social-publish`، `speed-test`) **لم تُمسّ** ولا تعتمد على Beta.

## 6) قائمة الحذف الخارجية النهائية (لم يُحذف شيء)

**الحساب التابع لها كلها:** Cloudflare `cca391fbac088acd3d8e8e07945eb4ee` («Contact.alyssumbio@gmail.com's Account»). كل ما فيه Beta، **ولا يُحذف الحساب نفسه**. تُحذف الموارد التالية فقط، بهذا الترتيب (يراعي الاعتماد بين الخدمات):

| # | المورد | المعرّف | ملاحظة |
|---|---|---|---|
| 0 | تصدير D1 `alyssum-platform-api-beta` | `d622d13e-6f66-4fe4-b39f-c5afabab766e` | **قبل أي حذف**، نسخة احتياطية (2.56 MB) |
| 1 | Worker `alyssum-beta-sync` | `3d309f30dab5499f968a625c8b87a509` | موقوف؛ يعتمد على `alyssum-beta-web` |
| 2 | Worker `alyssum-beta-web` | `cc8273324b664057b28a2adce2e10ca1` | موقوف |
| 3 | Worker `alyssum-shipping-gateway-beta` | `fb63b96b6e134a728730fb470dc6c705` | موقوف؛ يعتمد على platform-api-beta |
| 4 | Worker `alyssum-platform-api-beta` | `33cf3a1365f944cc9ca532a7cf43042a` | موقوف |
| 5 | D1 `alyssum-beta-sync` | `f32c8897-3a0a-4763-8d74-af1572a36cd9` | 1.9 MB |
| 6 | D1 `alyssum-shipping-gateway-beta` | `cc560f60-9a77-4b75-8841-76b55e4572da` | 135 KB |
| 7 | D1 `alyssum-platform-api-beta` | `d622d13e-6f66-4fe4-b39f-c5afabab766e` | بعد خطوة 0 |
| 8 | KV `alyssum-beta-web-files` | `7d8e6e19c6c247f99364ba8d90383872` | يستعمله Workers 1 و2 فقط |

**Supabase:** مشروع `alyssum-beta`، المرجع `xhdnqnxmcmfhrgctlkzy` (أكّدته أنت)، ويشمل قاعدته ودوال Edge فيه (ومنها نسخة `platform-proxy` الخاصة به). غير مرئي لأدواتي، فلم أفحص محتواه. يُحذف **بعد** أن تتأكد في لوحة Supabase أن الاسم والمرجع يتطابقان، ولا يُخلط بـ`ALYSSUMDZ` (`qvdaiundlkfbmjlummni`).

**GitHub** (المستودع `alyssumdz` يبقى):
- بيئة `alyssumdz-beta` وأسرارها `BETA_*` (غير مستعملة من أي workflow).
- الفروع (كلها على الخادم الآن):

| الفرع | SHA | الحالة |
|---|---|---|
| `beta/launch-local` | 8fbbe75b | مدمج في `main` |
| `beta/worker-runtime-isolation` | 3aaef710 | مدمج في `main` |
| `beta/sync-pipeline` | 69a1829c | مدمج في `main` |
| `beta/supabase-isolation` | b953af00 | **غير مدمج**: commitان فقط (تنظيف كائنات الرقية من `alyssum-beta` واختبار)، كلاهما خاص بـBeta |
| `beta/sync-fixture` | 064ac5f4 | **غير مدمج**: 117 commit بتاريخ منفصل تماماً (لا أصل مشترك مع `main`)، fixture لاختبار المزامنة |

- الوسوم `beta-approved/47e35756` و`beta-approved/dfa56e89` و`beta-approved/f523dfd9`: كلها داخل تاريخ `main` (حذفها لا يمسّ شيئاً).

الفرعان غير المدمجين يحملان عملاً لا يوجد في أي مكان آخر. إن أردت نسخة احتياطية قبل حذفهما فيكفي `git bundle` واحد؛ وإلا فيُحذفان مع الباقي (مسجَّلة SHAs أعلاه للاسترجاع القصير الأجل من GitHub).

**أخرى:**
- Chargily Sandbox: تعطّله أنت من حسابك.
- أي رمز وصول أُنشئ لـBeta (Cloudflare API token، رمز Supabase الشخصي، رمز GitHub لمزامنة المصدر): يُسحب من لوحة كل خدمة، فلا أستطيع رؤيتها.
- نطاق `contact-alyssumbio.workers.dev` يتبع الحساب، ويُقرَّر مصيره مع قرار الحساب بعد الجرد (الحساب بعد الحذف أعلاه فارغ تقريباً، عدا ما لا يراه رمزي).

**ما لا يُحذف أبداً في هذه العملية (قائمة حماية):** Supabase `ALYSSUMDZ` `qvdaiundlkfbmjlummni`؛ مشروع `imaginia-staging` `aikkxoghyuvbnmyurbcm` (ليس من Beta)؛ Workers الإنتاج و`alyssumdz.com` و`alyssumhub.fyi`؛ فرع `main` وبقية الفروع غير `beta/*`؛ المستودع نفسه؛ أسرار `BACKUP_PASSPHRASE` و`META_*` و`SUPABASE_SERVICE_KEY`.

## 7) استثناءات لا يمكن حسمها من جهتي

1. **Workers الإنتاج على Cloudflare:** حسابها غير مرئي لرمز الجلسة، فلم أرَ متغيراتها. **الحد من الخطر قائم في الكود:** لو كان `ENVIRONMENT` فيها غير `production`، لكان الأساس نفسه (الحالي) يعمل بوضع غير إنتاجي (حارس خروج يعطّل الدفع الحي)، وهذا لم يُلاحَظ. والكود الجديد يرفض أي قيمة غير `production`/`local` بـ503 عند الإقلاع. لذلك لا خطر قبل النشر، وعند أول نشر يكفي أن تتحقق من غياب `ENVIRONMENT` أو أنه `production` (دقيقة في لوحة Cloudflare).
2. **مشروع Supabase `alyssum-beta`:** غير مرئي لأدواتي؛ لم يُفحص محتواه ولا أسراره.
3. **أسرار وبيئات GitHub:** الوكيل يحجب مسارها؛ أثبتّ فقط أن الـworkflows لا تستعملها.
4. **R2:** غير مفعّل في الحساب (لا بيانات). Pages: لا مشاريع.

لا أرى في هذه الاستثناءات ما يمنع القرار؛ الأول وحده نقطة تحقق عند النشر.

## 8) خارج نطاق التفكيك (مهام منفصلة، لا تعطل إغلاق Beta)

- `test-shipsup.js` وأربع خطوات `ui` تفشل في `main` نفسه.
- عشرة اختبارات منصة غير موصولة بأي CI (تنجح محلياً).
- تحذيرات Supabase الأمنية الخمسة (مهمة مستقلة اعتمدتَها بشرط عدم تغيير RLS أو صلاحيات الدوال قبل مراجعة الاعتماديات).
- تلاعب الأسعار قبل أي دفع إلكتروني حي.

## 9) بعد موافقتك

لا أنفّذ شيئاً قبل موافقتك الصريحة على هذه القائمة. عندها: أدمج الفرع (إن وافقت على الدمج)، وأنفّذ الحذف الخارجي بالترتيب أعلاه مع تسجيل ناتج كل خطوة، أو أسلّمك أوامر الحذف لتنفّذها بنفسك حيث لا تصل صلاحياتي (Supabase، أسرار GitHub، الرموز).
