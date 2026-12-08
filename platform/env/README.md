# إعدادات البيئات (Production / Local)

**المبدأ:** Production هي البيئة الوحيدة الحيّة. `local` للتطوير المحلي فقط، بلا اتصال خارجي إلا ما يُسمح به صراحةً. (بيئة Beta أُزيلت.)

| الملف | الدور |
|---|---|
| `environments.json` | أسماء Workers/D1/المضيفين/مرجع Supabase والأوضاع وسياسة الخروج، وقائمة «ما لا يخرج من الإنتاج». لا أسرار فيه. |
| `sync.mjs` | يولّد `platform/api/src/env-registry.js` و`platform/gateway/src/env-registry.js` (وحدتان يرفعهما deploy مع الـWorker). `node platform/env/sync.mjs --check` في CI. |
| `platform/api/src/envguard.js` | حارس نقي (يُنسخ طبق الأصل إلى `platform/gateway/src/`): التحقق من الإعدادات، سياسة الخروج، `guardFetch`، `deployPlan`. |
| `local.env.example` | أسماء المتغيرات للتطوير المحلي بقيم وهمية. |
| `test/no-network.mjs` | يقطع الشبكة في اختبارات أدوات النشر (dry-run). |

## كيف تُحدَّد البيئة
المتغير `ENVIRONMENT` (`production` | `local`). **غيابه = production ضمنياً** (توافقاً مع النشر القائم). أي قيمة أخرى (ومنها `beta`) ← `unknown_environment` والـWorker لا يقلع.

## ما يفرضه الحارس في `local` — رموز الأخطاء بلا قيم
`production_host_in_var` · `production_supabase_ref_in_var` · `production_public_key_in_var` · `live_credential_in_nonprod` · `payments_mode_not_test` · `public_url_host_mismatch` · `supabase_url_invalid` · `supabase_is_production` · `meta_credentials_in_nonprod` (ما لم `NONPROD_ALLOW_META=yes`) · `egress_extra_denied`. المزوّدون المسموحون خارج الإنتاج: chargily (الاختبار فقط) + `NONPROD_ALLOW_PROVIDERS`.

## هوية القاعدة
`pf_meta('environment')` تُكتب عند الهجرة المحلية/`deploy db`؛ Worker غير الإنتاج يرفض الإقلاع على قاعدة بلا هوية مطابقة، والإنتاج يرفض الهوية المخالفة (ويتسامح مع غيابها).

## الأسرار
**لا تُكتب في المستودع ولا في ملفات تصل المتصفح.**

## النشر
`node platform/api/tools/deploy.mjs --env production --production [--keep-existing] <خطوة>` مع `ALLOW_PRODUCTION_DEPLOY=yes`. يدوي فقط، بموافقة صريحة.
