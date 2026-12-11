/* يولّد src/migrations.gen.mjs: هجرات d1-poc (0001..0006، مستخرَجة من api/index.php) + هجرة التجربة الحية (0100) كنصوص مضمَّنة في الـWorker.
   الاستعمال: node tools/build-migrations.mjs [--check]   (--check يفشل إن اختلف الملف المولَّد عن المصادر) */
import fs from "node:fs"; import path from "node:path";
const HERE = import.meta.dirname, dirs = [path.join(HERE, "../../migrations"), path.join(HERE, "../migrations")];
const list = dirs.flatMap((d) => fs.readdirSync(d).filter((f) => /^\d+.*\.sql$/.test(f)).map((f) => ({ id: f.replace(/\.sql$/, ""), sql: fs.readFileSync(path.join(d, f), "utf8") }))).sort((a, b) => a.id.localeCompare(b.id));
const out = `/* مولَّد آلياً بـ tools/build-migrations.mjs — لا تعدّله يدوياً */\nexport default ${JSON.stringify(list, null, 1)};\n`;
const target = path.join(HERE, "../src/migrations.gen.mjs");
if (process.argv.includes("--check")) { const cur = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : ""; if (cur !== out) { console.error("migrations.gen.mjs قديم: شغّل node tools/build-migrations.mjs"); process.exit(1); } console.log("migrations.gen.mjs محدَّث (" + list.length + " هجرة)"); }
else { fs.writeFileSync(target, out); console.log("كُتب " + target + " (" + list.length + " هجرة: " + list.map((m) => m.id).join(", ") + ")"); }
