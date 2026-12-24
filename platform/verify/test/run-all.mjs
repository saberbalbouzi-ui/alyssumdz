/* يشغّل كل ملفات الاختبار تتابعاً ويطبع ملخصاً بالأعداد. أي فشل → رمز خروج غير صفري. */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
const files = readdirSync(new URL(".", import.meta.url)).filter((f) => f.endsWith(".test.mjs")).sort(); let bad = 0, total = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, ["--no-warnings", new URL(f, import.meta.url).pathname], { encoding: "utf8" }), out = (r.stdout + r.stderr).trim(), m = /(\d+) فحصاً ناجحاً/.exec(out);
  if (r.status === 0) { total += m ? +m[1] : 0; console.log(out.split("\n").pop()); } else { bad++; console.log(`✗ ${f}\n${out.split("\n").slice(0, 12).join("\n")}`); }
}
console.log(bad ? `✗ ${bad} من ${files.length} ملفات فشلت` : `✓ كل الملفات (${files.length}) نجحت — مجموع الفحوص ${total}`); process.exit(bad ? 1 : 0);
