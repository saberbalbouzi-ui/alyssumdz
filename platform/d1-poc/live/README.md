# sabyor-poc — تجربة D1 الحية الصغيرة (بيانات اصطناعية فقط)

Worker واحد (`sabyor-poc`) + قاعدة D1 واحدة (`sabyor-poc-d1`) لإثبات تشغيل محرك المتجر (SQLite → D1) فعلياً. يعيد استعمال الـadapter المختبر في `../src/pdo-d1.mjs` والاستعلامات الحرفية من `../test/scenarios.test.mjs`. التقييم الكامل: `docs/architecture/sabyor-gateway/D1-COMPATIBILITY.md`.

## المحتويات
- `src/worker.mjs` المسارات (كلها JSON وتتطلب `Authorization: Bearer <POC_TOKEN>` أو `?k=`؛ بلا رمز ⇒ 404 فارغ): `GET /ping` (بلا D1) · `GET /health` · `POST /order` · `GET /orders?limit=&status=&q=&before=` · `POST /order/status` · `POST /promo/apply` · `POST /stock/buy` · `POST /ratelimit` · `GET /stats` · `GET /race/state` · `POST /admin/{migrate,import,race-setup}` · `GET /admin/counts`. كل استجابة تحمل `X-D1-Meta` (rows_read/rows_written/duration/…).
- `migrations/0100_poc_live.sql` جداول التجربة (products، stock، promo_uses…) فوق هجرات `../migrations`؛ `src/migrations.gen.mjs` مولَّد (`node tools/build-migrations.mjs`).
- `seed/` المولّد (`gen-dataset.mjs` ≈19.9 ألف صف) و`import.mjs` (عبر `/admin/import`، دفعات ≤100، متغيرات مربوطة) و`route-a.sh` (المسار الرسمي A: `sqlite3 .dump` ← تنظيف ← `wrangler d1 execute --file`).
- `measure.mjs` عميل القياس · `selftest.mjs` فحوص وظيفية · `local-run.sh` تجربة محلية كاملة · `deploy.sh` / `teardown.sh`.

## المصادقة (بلا أسرار في المستودع)
wrangler يحتاج متغيراً غير فارغ `CLOUDFLARE_API_TOKEN`: في هذه البيئة نضبطه على `proxy-injected` ويستبدل الوكيل الوسيط الترويسة. الحساب: `CLOUDFLARE_ACCOUNT_ID=1dffae72b40ca6558da19b84eff8c864`. **POC_TOKEN** يُولَّد عشوائياً وقت النشر ويوضع كسرّ Worker ويُحفظ خارج المستودع في `~/.sabyor-poc/token` (صلاحية 600).

## تجربة محلية (لا اتصال بـCloudflare)
`D1POC_NODE_MODULES=<…/node_modules حيث ثُبِّت wrangler> bash local-run.sh` ← يشغّل `wrangler dev --local` ثم الهجرة والبذر والفحوص والقياس ويحفظ `results/local-*.txt`.

## النشر والتنظيف (بعد موافقة صريحة فقط)
`DRY_RUN=1 bash deploy.sh` يطبع الخطوات دون أي تنفيذ. `bash deploy.sh` ينشئ القاعدة ← ينشر الـWorker ← يضع السرّ ← يهاجر ← يبذر. `bash teardown.sh` يحذف الـWorker والقاعدة بالاسم فقط (يرفض أي اسم آخر).

## القياس من الجزائر (سطر واحد، Node 18+ بلا تبعيات)
```
BASE_URL=https://sabyor-poc.saber-balbouzi.workers.dev POC_TOKEN=$(cat ~/.sabyor-poc/token) node measure.mjs
```
(انسخ `measure.mjs` وحده إلى أي جهاز، واحصل على الرمز من صاحب المتجر بقناة آمنة.) يطبع p50/p95/p99 لكل نقطة، ثم اختبارات التزامن: 150 شراءً متوازياً على مخزون 100 ⇒ يجب قبول 100 بالضبط؛ تقييد معدّل؛ عدّاد رمز خصم؛ رمز لمرة واحدة. ويحفظ JSON/نص في `./results`. رمز الخروج 1 إن فشل فحص تزامن.

## تنبيهات الخطة المجانية
البذر الكامل ≈ 42.7 ألف `rows_written` (الفهارس تُحتسب) من حدّ 100 ألف يومياً؛ لا تكرّره في اليوم نفسه (`SCALE=0.5` يخفّضه). `GET /stats` يقرأ ≈ 65 ألف صف للطلب (عمداً لقياس rows_read).
