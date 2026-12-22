/** يقرأ من stdin ردّ واجهة Cloudflare لاستعلام sqlite_master (type,name,sql) ويطبع بصمة المخطط. قراءة فقط، بلا شبكة.
 *  الاستعمال (RUNBOOK §3/§6):  curl … /query -d '{"sql":"SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE \'sqlite_%\' AND name NOT LIKE \'_cf_%\' ORDER BY type,name"}' | node tools/packs-fingerprint.mjs
 *  الوسيط no-pk: يستثني كائنات pk_ وix_pk_ فتُقارَن البصمة بعد الترحيل مع baseline.json. */
import { readFileSync } from "node:fs";
import { fingerprint } from "./packs-package-verify.mjs";
const rows = JSON.parse(readFileSync(0, "utf8")).result[0].results, pk = (r) => /^(pk_|ix_pk_)/.test(r.name);
console.log(JSON.stringify({ objects: rows.length, tables: rows.filter((r) => r.type === "table").length, pk_objects: rows.filter(pk).length, sha256_all: fingerprint(rows), sha256_without_pk: fingerprint(rows.filter((r) => !pk(r))) }));
