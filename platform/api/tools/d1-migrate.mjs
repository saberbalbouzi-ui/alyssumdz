// تطبيق هجرات platform/api/migrations على قاعدة **محلية** (node:sqlite) فقط.  لا يعمل على production إطلاقاً.
//   node tools/d1-migrate.mjs --env local --local-db /path/file.db [--status] [--dry-run]
import { loadMigrations, migrate } from "./migrate-lib.mjs";
const args = process.argv.slice(2), flag = (n) => args.includes(n), opt = (n) => (flag(n) ? args[args.indexOf(n) + 1] : null), env = opt("--env"), DRY = flag("--dry-run") || flag("--status");
if (env !== "local") { console.error("✖ --env local مطلوب (production محظور على هذه الأداة)"); process.exit(2); }
const migrations = loadMigrations(new URL("../migrations/", import.meta.url));
const path = opt("--local-db"); if (!path) { console.error("✖ --local-db <ملف> مطلوب مع --env local"); process.exit(2); }
const { DatabaseSync } = await import("node:sqlite"); const db = new DatabaseSync(path); const label = "sqlite:" + path;
const exec = async (sql, p = []) => { const st = db.prepare(sql); if (/^\s*(select|pragma|explain)/i.test(sql)) return { results: st.all(...p), changes: 0 }; const r = st.run(...p); return { results: [], changes: Number(r.changes) }; };
try { const r = await migrate({ exec, env, migrations, dryRun: DRY, log: (...a) => console.log(...a) }); console.log(`[${label}] ${DRY ? "(dry) " : ""}مُطبَّقة سابقاً: ${r.skipped.length} · جديدة: ${r.applied.length} ${r.applied.join(",")} · الهوية: ${r.environment}`); }
catch (e) { console.error("✖ " + e.message); process.exit(1); }
