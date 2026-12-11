#!/usr/bin/env node
/* يولّد ملفات الهجرة (migrations/*.sql) من مصدر الحقيقة: عبارات DDL الحرفية داخل db() في api/index.php (كما يستخرجها sql-extract) + schema.sqlite.sql للشحن.
   لا ننسخ يدوياً: أي تغيير في PHP يظهر هنا بإعادة التوليد، واختبار schema-parity يقارن النتيجة بقاعدة PHP الحقيقية بعد الإقلاع. */
import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
const HERE = import.meta.dirname, ROOT = path.resolve(HERE, "../../..");
const cat = JSON.parse(execFileSync("node", [path.join(HERE, "sql-extract.mjs"), ROOT], { maxBuffer: 1 << 26 }).toString());
const idx = cat.statements.filter((s) => s.file.endsWith("php-edition/api/index.php") && s.line >= 40 && s.line <= 80 && s.kind === "static" && /^(CREATE|ALTER)/i.test(s.sql));
const split = (s) => s.split(/;\s*(?=CREATE|ALTER)/).map((x) => x.replace(/;\s*$/, "").trim()).filter(Boolean);
const at = (line, rx) => idx.filter((s) => s.line === line && rx.test(s.sql)).map((s) => s.sql);
const base = idx.find((s) => s.line === 49).sql;                                             // exec(" CREATE TABLE … ") متعدد العبارات
const files = {
  "0001_store_base.sql": ["-- من api/index.php:49 (db()) — الجداول والفهارس الأصلية", ...split(base).map((x) => x + ";")],
  "0002_orders_customer_id.sql": ["-- api/index.php:74", ...at(74, /ALTER/).map((x) => x + ";")],
  "0003_promo_gifts.sql": ["-- api/index.php:76", ...at(76, /.*/).map((x) => x + ";")],
  "0004_orders_ip_hash.sql": ["-- api/index.php:77", ...at(77, /.*/).map((x) => x + ";")],
  "0005_orders_ship_raw.sql": ["-- api/index.php:78", ...at(78, /.*/).map((x) => x + ";")],
};
const ship = fs.readFileSync(path.join(ROOT, "platform/php-edition/shipping/schema.sqlite.sql"), "utf8").split("\n").filter((l) => !/^\s*PRAGMA/i.test(l) && !/^\s*--/.test(l)).join("\n").trim();
files["0006_shipping.sql"] = "-- من shipping/schema.sqlite.sql (قاعدة shipping.sqlite منفصلة في PHP؛ في D1 تُدمج بنفس القاعدة: لا تصادم أسماء)\n" + ship + "\n";
fs.mkdirSync(path.join(HERE, "../migrations"), { recursive: true });
for (const [f, body] of Object.entries(files)) { const text = Array.isArray(body) ? body.join("\n") + "\n" : body; fs.writeFileSync(path.join(HERE, "../migrations", f), text); console.log("wrote", f, text.length, "bytes"); }
