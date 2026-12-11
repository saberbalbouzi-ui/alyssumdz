/* يبني ملف SQLite محلياً (node:sqlite، Node ≥ 22) بنفس هجرات الـWorker + مجموعة البيانات الاصطناعية — مدخل «المسار A الرسمي» (sqlite3 .dump → wrangler d1 execute --file).
   الاستعمال: SCALE=0.05 node seed/make-sqlite.mjs <out.db> */
import { DatabaseSync } from "node:sqlite"; import fs from "node:fs";
import MIGRATIONS from "../src/migrations.gen.mjs"; import { buildDataset, toStatements } from "./gen-dataset.mjs";
const out = process.argv[2]; if (!out) { console.error("usage: make-sqlite.mjs <out.db>"); process.exit(2); } fs.rmSync(out, { force: true });
const db = new DatabaseSync(out); db.exec("PRAGMA foreign_keys = ON");
for (const m of MIGRATIONS) db.exec(m.sql);
const ds = buildDataset(); db.exec("BEGIN");
for (const t of ds.tables) { const st = toStatements(t); const p = db.prepare(st[0][0]); for (const [, params] of st) p.run(...params); }
db.exec("COMMIT"); db.close(); console.log(`${out}: ${ds.total} صفاً (scale=${ds.scale})`);
