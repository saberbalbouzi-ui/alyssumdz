# d1-poc — نموذج أولي لتقييم توافق SQLite مع Cloudflare D1

تقييم فقط (لا نشر، لا لمس للإنتاج، كل شيء محلي). التقرير الكامل: `docs/architecture/sabyor-gateway/D1-COMPATIBILITY.md`.
لا يعدّل أي ملف في `platform/php-edition/` (قراءة فقط)، ولا يحمل بيانات حقيقية (كل بيانات الاختبار اصطناعية).

## التشغيل
1. تثبيت الأدوات خارج المستودع: `mkdir $TMP/tools && cd $TMP/tools && npm i wrangler@4` ثم `export D1POC_NODE_MODULES=$TMP/tools/node_modules`.
   يلزم Node ≥ 22 (node:sqlite)، و`php` (pdo_sqlite) و`sqlite3` CLI.
2. متجر PHP حقيقي مُقلَع من الحزمة + بيانات اصطناعية: `bash seed/make-php-store.sh $TMP/store 8765 && php seed/seed-store.php $TMP/store typical 8765` ثم `export D1POC_PHP_SITE=$TMP/store D1POC_PHP_URL=http://127.0.0.1:8765`.
3. `bash run-all.sh <مجلد_نتائج>` يشغّل كل الاختبارات ويحفظ مخرجاتها.
4. إيقاف خادم PHP: `kill $(cat $TMP/store/server.pid)` (بالـpid فقط).

## المحتويات
- `src/pdo-d1.mjs` طبقة الـDatabase Adapter (PDO-like فوق D1): prepare/execute/fetch/fetchAll/fetchColumn/rowCount/lastInsertId/query/exec/batch/transaction/casUpdate + migrate/addColumnIfMissing.
- `src/` أدوات: D1 المحلي (`d1-local`)، shim على node:sqlite، مقسّم SQL، بصمة المخطط ومجموع التحقق، نسخ الجداول بمتغيرات مربوطة.
- `tools/` استخراج كل عبارات SQL من PHP (`sql-extract.mjs` ← `inventory/sql-catalog.json`)، توليد الهجرات، تصدير `.dump` المتوافق مع D1، قياس القاعدة، المسار A، ترقية PHP، نموذج التكلفة.
- `migrations/` المخطط مستخرَج من الكود (13 جدولاً للمتجر + 4 للشحن).
- `test/` الاختبارات (التفاصيل في التقرير). `seed/` مولّد المتجر والبيانات الاصطناعية.

> ملاحظة: كلمة المرور `TestPass12345` وقيم `secret*`/`SEEDSECRET` في seed/test بيانات اصطناعية لمتجر محلي مؤقت، ليست أسراراً.

> `live/`: التجربة الحية الصغيرة على Cloudflare (Worker `sabyor-poc` + قاعدة `sabyor-poc-d1`، بيانات اصطناعية) — انظر `live/README.md`.
