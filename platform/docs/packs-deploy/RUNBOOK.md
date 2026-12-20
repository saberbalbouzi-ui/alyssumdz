# Product Packs — خطوات تنفيذ ترحيل D1 (يدوية، بموافقة صريحة)

**الحالة: مُعَدّة للمراجعة فقط — لم يُنفَّذ أي شيء منها على الإنتاج.** لا تُنفَّذ أي خطوة من §5 قبل موافقة المالك الصريحة على *هذه الحزمة بهذا الـcommit*.

نطاق الحزمة: **قاعدة البيانات فقط** (6 جداول + 4 فهارس). لا نشر Worker، لا proxy، لا أسرار، لا دمج إلى `main`. الـWorker المنشور حالياً (22 وحدة) لا يقرأ جداول `pk_*` ولا يتأثر بها؛ تفعيل الوحدة نفسها (`/admin/packs`, `/v1/packs`) يحتاج نشر Worker بموافقة مستقلة لاحقة (§8).

## 0. متغيّرات (تُضبط في طرفية المنفِّذ؛ الرمز من حساب المالك ولا يُكتب في أي ملف)
```bash
export A=1dffae72b40ca6558da19b84eff8c864            # حساب Cloudflare (الإنتاج)
export D=f13c16d3-1fe3-47b1-8bb6-0251a13043c8        # D1: alyssum-platform-api
export CF=https://api.cloudflare.com/client/v4
export H="Authorization: Bearer $CF_API_TOKEN"      # رمز بصلاحية D1 Edit + Workers Scripts Read
cd <جذر المستودع>/platform
q() { curl -s -X POST "$CF/accounts/$A/d1/database/$D/query" -H "$H" -H "Content-Type: application/json" -d "$1"; }
SCHEMA_Q='{"sql":"SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE '"'"'sqlite_%'"'"' AND name NOT LIKE '"'"'_cf_%'"'"' ORDER BY type,name"}'
```

## 1. الهدف (يُتحقَّق منه قبل أي كتابة)
| العنصر | القيمة المتوقعة | مصدر التحقق |
|---|---|---|
| حساب Cloudflare | `1dffae72b40ca6558da19b84eff8c864` | `deploy.mjs` (`PROD_DEFAULT`) + §3.3 |
| Worker | `alyssum-platform-api` (مضيف `api.alyssumhub.fyi`) | `platform/env/environments.json` → `production.cf_worker` |
| D1 (الاسم) | `alyssum-platform-api` | `environments.json` → `production.cf_d1` |
| D1 (المعرّف) | `f13c16d3-1fe3-47b1-8bb6-0251a13043c8` | §3.3 (GET) + ربط `DB` في إعدادات الـWorker |
| البيئات الأخرى | `local` فقط (`*-local`، لا تُنشر إلى Cloudflare) | `envguard.deployPlan` يرفض غير الإنتاج |

## 2. محتويات الحزمة (الجذر `platform/`)
| الملف | الدور |
|---|---|
| `api/migrations/0005_product_packs.sql` | الترحيل: 6 `CREATE TABLE IF NOT EXISTS` + 4 `CREATE INDEX IF NOT EXISTS`، بادئة `pk_` |
| `docs/packs-deploy/rollback-0005.sql` | التراجع: 6 × `DROP TABLE IF EXISTS` بترتيب الأبناء قبل الآباء |
| `docs/packs-deploy/baseline.json` + `baseline-prod-ddl.sql` | بصمة ونسخة DDL (بلا بيانات) لمخطط الإنتاج قبل الترحيل (قراءة فقط) |
| `docs/packs-deploy/MANIFEST.sha256` | SHA-256 لملفات الحزمة |
| `api/tools/packs-package-verify.mjs` | التحقق الآلي (31+ فحصاً) والبروفة على نسخة DDL الإنتاج |
| `api/tools/packs-fingerprint.mjs` | يحسب بصمة المخطط من ردّ `sqlite_master` (يُستعمل في §3 و§6) |
| `api/test/packs-package.test.mjs` | اختبار CI: يمرّ على الحزمة الحالية ويرفض 18 انحرافاً |

## 3. التحقق قبل الترحيل (قراءة فقط — لا يغيّر شيئاً)
```bash
# 3.1 سلامة الملفات = المراجَعة
sha256sum -c docs/packs-deploy/MANIFEST.sha256                  # كل سطر OK
git rev-parse HEAD                                              # يطابق الـcommit الذي وافق عليه المالك

# 3.2 الفحص الآلي والاختبارات (محلي، بلا شبكة)
node --no-warnings api/tools/packs-package-verify.mjs           # كل الفحوص ✓
for t in packs packs-purchase staged-modules migrations packs-package; do node --no-warnings api/test/$t.test.mjs | tail -1; done

# 3.3 هوية الهدف الحية
curl -s "$CF/accounts/$A/d1/database/$D" -H "$H" | node -e 'const r=JSON.parse(require("fs").readFileSync(0)).result;console.log(r.name,r.uuid,r.version)'
#   المتوقع: alyssum-platform-api f13c16d3-1fe3-47b1-8bb6-0251a13043c8 production
curl -s "$CF/accounts/$A/workers/scripts/alyssum-platform-api/settings" -H "$H" | node -e 'const r=JSON.parse(require("fs").readFileSync(0)).result;console.log(r.bindings.filter(b=>b.type=="d1").map(b=>b.name+"="+b.id))'
#   المتوقع: [ 'DB=f13c16d3-1fe3-47b1-8bb6-0251a13043c8' ]

# 3.4 الحالة الراهنة: لا pk_* بعد
q '{"sql":"SELECT name FROM sqlite_master WHERE name LIKE '"'"'pk\\_%'"'"' ESCAPE '"'"'\\'"'"'"}'     # results: []

# 3.5 بصمة المخطط الحالية = baseline.json (لم يتغيّر الإنتاج منذ المراجعة)
q "$SCHEMA_Q" | node --no-warnings api/tools/packs-fingerprint.mjs
#   المتوقع: objects 125 · tables 77 · pk_objects 0 · sha256_all = baseline.json.sha256
#   إن اختلفت: أوقف — تغيّر الإنتاج بعد المراجعة؛ أعد توليد baseline وراجِع.

# 3.6 لا نشاط مالي مرتبط (للعلم): wl_tx
q '{"sql":"SELECT count(*) AS n FROM wl_tx"}'
```

## 4. نسخة احتياطية (قبل الكتابة مباشرة)
> الترحيل إضافي ولا يمسّ بيانات؛ النسخة احتياط ضد خطأ في التنفيذ لا ضد الترحيل نفسه.

**أ) نقطة Time Travel (إلزامية، قراءة فقط):**
```bash
curl -s "$CF/accounts/$A/d1/database/$D/time_travel/bookmark" -H "$H"      # سجّل result.bookmark وزمنه (UTC) في محضر التنفيذ
```
الاسترجاع إليها يعيد **القاعدة كلها** إلى تلك اللحظة (يفقد كل ما كُتب بعدها: طلبات/دفعات) — ملاذ أخير لتلف عام فقط، لا للتراجع عن هذا الترحيل (له ملف تراجع جراحي §7).

**ب) تصدير SQL كامل (موصى به):** عبر واجهة التصدير (`POST …/export` بـ`output_format:"polling"` ثم الاستطلاع حتى `signed_url`) أو لوحة Cloudflare → D1 → Export. يُحفَظ الملف خارج المستودع (يحوي بيانات تجار).

## 5. التنفيذ (بعد موافقة المالك الصريحة فقط)
شرط مسبق: §3 كله ناجح، §4 مسجَّلة، ولا نشر/تغيير آخر جارٍ على D1.

**الطريق المفضّل (أداة المستودع — تُطبّق الجمل الـ10 فقط، لا `pf_meta` ولا `schema.sql`):**
```bash
ALLOW_PRODUCTION_DEPLOY=yes CF_API_TOKEN=… node api/tools/deploy.mjs --env production --production migrate --migration 0005_product_packs
#   المتوقع: «ترحيل 0005_product_packs.sql · sha256 186c4e70ca87 · 6 جدول (…) · 4 فهرس · القاعدة f13c16d3-…»
#            ثم «طُبِّق ترحيل منفرد فقط»؛ ويفشل بخطأ إن ظهر جدول ناقص بعد التطبيق.
```
**بديل يدوي (نفس الجمل):** `node -e` يطبع الجمل من `planMigration` ثم تُرسَل كل واحدة بـ`q '{"sql":"…"}'` بالترتيب.

لا تشغّل `deploy.mjs db` ولا `all` (يطبّقان `schema.sql` كاملاً = 24 جدولاً غير مراجَعة).

## 6. التحقق بعد الترحيل
```bash
q '{"sql":"SELECT count(*) AS tables FROM sqlite_master WHERE type='"'"'table'"'"' AND name NOT LIKE '"'"'sqlite_%'"'"' AND name NOT LIKE '"'"'_cf_%'"'"'"}'   # 83 (=77+6)
q '{"sql":"SELECT type,name FROM sqlite_master WHERE name LIKE '"'"'pk\\_%'"'"' ESCAPE '"'"'\\'"'"' OR name LIKE '"'"'ix\\_pk\\_%'"'"' ESCAPE '"'"'\\'"'"' ORDER BY type,name"}'   # 6 جداول + 4 فهارس بالأسماء الواردة في §2
q "$SCHEMA_Q" | node --no-warnings api/tools/packs-fingerprint.mjs
#   المتوقع: objects 135 · tables 83 · pk_objects 10 · sha256_without_pk = baseline.json.sha256  (لا كائن موجود تغيّر)
q '{"sql":"PRAGMA foreign_key_check"}'                                                  # results: []
q '{"sql":"SELECT (SELECT count(*) FROM pk_studies)+(SELECT count(*) FROM pk_packs)+(SELECT count(*) FROM pk_purchases)+(SELECT count(*) FROM pk_entitlement_log) AS n"}'   # 0
q '{"sql":"SELECT count(*) AS n FROM sqlite_master WHERE name='"'"'pf_meta'"'"'"}'          # 0 (لم يُنشأ)
curl -s https://api.alyssumhub.fyi/health | node -e 'const h=JSON.parse(require("fs").readFileSync(0));console.log((h.modules||[]).length)'   # 22 (الـWorker لم يتغيّر)
curl -s "$CF/accounts/$A/workers/scripts/alyssum-platform-api/settings" -H "$H" | node -e 'console.log(JSON.parse(require("fs").readFileSync(0)).result.bindings.length)'   # نفس العدد قبل/بعد
```
أي انحراف ← انتقل إلى §7 فوراً.

## 7. التراجع
**شرط مسبق إلزامي (قبل أي DROP):**
```bash
q '{"sql":"SELECT (SELECT count(*) FROM pk_purchases) AS purchases, (SELECT count(*) FROM pk_entitlement_log) AS log, (SELECT count(*) FROM wl_tx WHERE ref LIKE '"'"'pack%'"'"') AS ledger"}'
```
- الثلاثة = 0 ← آمن: نفّذ الملف.
- `purchases` أو `ledger` > 0 ← **توقف**: حذف الجداول يمحو سجل الاستحقاق بينما الرصيد مخصوم. استرد أولاً (مسار `/admin/packs/:id/refund` يتطلب Worker منشوراً) أو صدّر البيانات ثم قرّر مع المالك.

التنفيذ (6 جمل بالترتيب، واحدة تلو الأخرى؛ يتوقف عند أول خطأ):
```bash
node -e 'for (const s of require("fs").readFileSync("docs/packs-deploy/rollback-0005.sql","utf8").replace(/--[^\n]*/g,"").split(";")) if (s.trim()) console.log(JSON.stringify({sql:s.trim()}))' | while read -r body; do q "$body"; done
```
الترتيب: `pk_entitlement_log → pk_purchases → pk_pack_versions → pk_packs → pk_study_versions → pk_studies`. D1 تفرض المفاتيح الأجنبية: حذف الأب قبل الابن مع وجود صفوف يُرفض (مُختبَر محلياً). حذف الجدول يحذف فهارسه الأربعة.

تحقق بعد التراجع: `q "$SCHEMA_Q" | node --no-warnings api/tools/packs-fingerprint.mjs` ← `objects 125 · tables 77 · pk_objects 0 · sha256_all = baseline.json.sha256`.

## 8. خارج هذه الحزمة (موافقات مستقلة لاحقة)
1. نشر Worker (`deploy.mjs worker`): يفعّل وحدة packs (23 وحدة) **فقط** بعد وجود جداولها؛ لم أراجع في هذه الحزمة فرق الشيفرة الكامل بين المنشور والفرع (`deploy.mjs diff` يحتاج اتصالاً).
2. قواعد الـproxy (4 قواعد packs) ونشرها.
3. بيانات أولية (دراسات/حزم) عبر `/admin/packs/*` بـ`ADMIN_TOKEN`.
