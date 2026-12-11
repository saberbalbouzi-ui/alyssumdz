/* يحمّل هجرات المتجر (migrations/*.sql) كقائمة للـadapter */
import fs from "node:fs"; import path from "node:path";
export const MIGRATIONS_DIR = path.join(import.meta.dirname, "../migrations");
export function loadMigrations(dir = MIGRATIONS_DIR) { return fs.readdirSync(dir).filter((f) => /^\d+.*\.sql$/.test(f)).sort().map((f) => ({ id: f.replace(/\.sql$/, ""), sql: fs.readFileSync(path.join(dir, f), "utf8") })); }
