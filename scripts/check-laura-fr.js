/* فحص ترجمة واجهة LAURA الفرنسية: كل نص عربي يمرّ عبر t("…") في assets/js/laura.js (وLABEL لأسماء الأدوات) يجب أن يكون مفتاحاً في قاموس FR داخل الملف نفسه (واجهة LAURA مستثناة من مترجم اللوحة بـdata-i18n-skip).
   التشغيل: node scripts/check-laura-fr.js — يخرج 1 إن بقي نص بلا ترجمة. */
const fs = require("fs"), src = fs.readFileSync(__dirname + "/../assets/js/laura.js", "utf8");
const fr = new Function("return (" + /const FR = (\{[\s\S]*?\});\n/.exec(src)[1] + ")")(), label = new Function("return (" + /const LABEL = (\{[\s\S]*?\});\n/.exec(src)[1] + ")")();
const used = new Set(); for (const m of src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"\)/g)) used.add(JSON.parse('"' + m[1] + '"')); Object.values(label).forEach((v) => used.add(v));
for (const m of src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'\)/g)) used.add(m[1]);
const miss = [...used].filter((s) => /[؀-ۿ]/.test(s) && !(s in fr));
console.log(miss.length ? "⚠️ نصوص LAURA بلا ترجمة فرنسية (" + miss.length + " من " + used.size + "):\n" + miss.map((s) => " - " + s).join("\n") : "✓ كل نصوص LAURA (" + used.size + ") مترجمة للفرنسية");
process.exit(miss.length ? 1 : 0);
