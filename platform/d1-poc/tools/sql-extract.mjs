#!/usr/bin/env node
/* يستخرج كل استدعاءات SQL من ملفات PHP (->prepare / ->query / ->exec) مع رقم السطر ويصنّفها:
     static  = نص حرفي كامل (يمكن تشغيله/فحصه على D1 كما هو)
     dynamic = يحوي تركيباً بمتغيرات (يُسجَّل نصه مع علامة ‹…› مكان الجزء الديناميكي)
   ويكشف ميزات SQLite الخاصة (UPSERT، INSERT OR، فهارس جزئية، strftime، PRAGMA …).
   الاستعمال:  node sql-extract.mjs [جذر المستودع] > catalog.json   (قراءة فقط) */
import fs from "node:fs"; import path from "node:path";

const ROOT = path.resolve(process.argv[2] || path.join(import.meta.dirname, "../../.."));
const FILES = [
  "platform/php-edition/api/index.php", "platform/php-edition/install.php", "platform/php-edition/update.php",
  "platform/php-edition/shipping/integration.php", "platform/php-edition/shipping/bootstrap.php",
  "platform/php-edition/shipping/src/ConnectionRepository.php", "platform/php-edition/shipping/src/ShippingService.php",
  "platform/php-edition/shipping/gateway/bootstrap.php", "platform/php-edition/shipping/gateway/admin.php",
  "platform/php-edition/shipping/gateway/src/GatewayApp.php", "platform/php-edition/shipping/gateway/src/Tenants.php",
  "platform/php-edition/shipping/gateway/src/Limiter.php", "platform/php-edition/shipping/gateway/src/Dispatcher.php",
];
/* ما يُسلَّم فعلاً للزبون (make-template.py --target php): index.php + shipping/{src,integration.php,schema.sqlite.sql}؛ البوابة المستقلة (gateway/) ليست في حزمة الزبون */
const IN_PACKAGE = (f) => /php-edition\/(api\/index\.php|shipping\/(integration\.php|src\/))/.test(f);

function readString(src, i) { // يقرأ حرفياً PHP عند i (علامة اقتباس). يعيد {value, end, interpolated}
  const q = src[i]; let j = i + 1, out = "", interp = false;
  while (j < src.length) {
    const c = src[j];
    if (c === "\\") { const n = src[j + 1]; if (q === "'") { out += (n === "'" || n === "\\") ? n : "\\" + n; } else { out += n === "n" ? "\n" : n === "t" ? "\t" : n; if (n === "$") interp = interp; } j += 2; continue; }
    if (c === q) return { value: out, end: j + 1, interp };
    if (q === '"' && c === "$" && /[A-Za-z_{]/.test(src[j + 1] || "")) interp = true;
    if (q === '"' && c === "{" && src[j + 1] === "$") interp = true;
    out += c; j++;
  }
  return { value: out, end: j, interp };
}
function lineOf(src, idx) { let n = 1; for (let k = 0; k < idx; k++) if (src.charCodeAt(k) === 10) n++; return n; }

function parseArg(src, start) { // يقرأ وسيط الاستدعاء حتى القوس المغلق: قائمة أجزاء {lit}|{dyn}
  const parts = []; let depth = 0, j = start, dynBuf = "";
  const flushDyn = () => { if (dynBuf.trim()) parts.push({ dyn: dynBuf.trim() }); dynBuf = ""; };
  while (j < src.length) {
    const c = src[j];
    if (c === "'" || c === '"') { flushDyn(); const s = readString(src, j); parts.push(s.interp ? { lit: s.value, interp: true } : { lit: s.value }); j = s.end; continue; }
    if (c === "(" || c === "[") depth++;
    if (c === ")" || c === "]") { if (depth === 0) break; depth--; }
    if (c === "," && depth === 0) break;
    if (c === "." && depth === 0 && !/\d/.test(src[j + 1] || "")) { flushDyn(); j++; continue; }
    dynBuf += c; j++;
  }
  flushDyn(); return { parts, end: j };
}

const FEATURES = [
  ["upsert", /ON\s+CONFLICT/i], ["insert_or_ignore", /INSERT\s+OR\s+IGNORE/i], ["insert_or_replace", /INSERT\s+OR\s+REPLACE/i], ["pragma", /\bPRAGMA\b/i],
  ["partial_index", /CREATE\s+(UNIQUE\s+)?INDEX[^;]*\sWHERE\s/i], ["alter_add_column", /ALTER\s+TABLE\s+\w+\s+ADD\s+COLUMN/i], ["strftime", /strftime\s*\(/i],
  ["like_wildcard", /\bLIKE\b/i], ["string_concat_||", /\|\|/], ["autoincrement", /AUTOINCREMENT/i], ["group_by_ordinal", /GROUP\s+BY\s+\d/i], ["subquery_limit_in", /NOT\s+IN\s*\(\s*SELECT[^)]*LIMIT/i],
  ["fk_references", /REFERENCES\s/i], ["replace_fn", /\bREPLACE\s*\(/i], ["trim_fn", /\bTRIM\s*\(/i], ["case_when", /\bCASE\b/i], ["join", /\bJOIN\b/i],
  ["sqlite_master", /sqlite_master/i], ["count_star", /COUNT\s*\(\s*\*\s*\)/i], ["order_by_limit", /ORDER\s+BY[^;]*LIMIT/i], ["unixepoch_modifier", /'unixepoch'/i],
  ["create_table", /CREATE\s+TABLE/i], ["create_index", /CREATE\s+(UNIQUE\s+)?INDEX/i], ["delete", /^\s*DELETE\b/i], ["rowid_implicit", /\browid\b/i],
];
const verb = (s) => (/^\s*(\w+)/.exec(s)?.[1] || "?").toUpperCase();

const out = [];
for (const rel of FILES) {
  const p = path.join(ROOT, rel); if (!fs.existsSync(p)) continue;
  const src = fs.readFileSync(p, "utf8");
  const re = /(?:->(prepare|query|exec)|\$(map))\(/g; let m;
  while ((m = re.exec(src))) {
    const { parts } = parseArg(src, m.index + m[0].length);
    if (!parts.length) continue;
    const isStatic = parts.every((x) => x.lit !== undefined && !x.interp);
    const text = parts.map((x) => (x.lit !== undefined ? x.lit : "‹" + x.dyn.slice(0, 40) + "›")).join("");
    if (!/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|PRAGMA|WITH|REPLACE)/i.test(text) && !/^‹/.test(text)) continue;
    if (/^‹/.test(text) && !parts.some((x) => /\b(SELECT|INSERT|UPDATE|DELETE|CREATE|PRAGMA)\b/i.test(x.lit || ""))) continue;
    const sql = text.replace(/\s+/g, " ").trim();
    out.push({ file: rel, line: lineOf(src, m.index), api: m[1] || "closure", kind: isStatic ? "static" : "dynamic", verb: verb(sql), in_package: IN_PACKAGE(rel), params: (sql.match(/\?/g) || []).length,
      features: FEATURES.filter(([, rx]) => rx.test(sql)).map(([n]) => n), sql });
  }
}
/* ملفات SQL (مخططات) */
const SQLFILES = ["platform/php-edition/shipping/schema.sqlite.sql", "platform/php-edition/shipping/gateway/schema.sqlite.sql", "platform/php-edition/shipping/schema.sql"];
const summary = { total: out.length, static: out.filter((x) => x.kind === "static").length, dynamic: out.filter((x) => x.kind === "dynamic").length, in_package: out.filter((x) => x.in_package).length,
  by_verb: out.reduce((a, x) => ((a[x.verb] = (a[x.verb] || 0) + 1), a), {}), by_feature: {} };
for (const x of out) for (const f of x.features) summary.by_feature[f] = (summary.by_feature[f] || 0) + 1;
process.stdout.write(JSON.stringify({ generated_from: "git HEAD working tree", sqlfiles: SQLFILES, summary, statements: out }, null, 1));
