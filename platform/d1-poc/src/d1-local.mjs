/* يفتح D1 محلياً (workerd عبر wrangler getPlatformProxy) — لا اتصال بـCloudflare أبداً (محلي فقط، بلا --remote).
   المتطلبات: wrangler مثبَّت في مجلد مؤقت خارج المستودع، ويُمرَّر مساره في D1POC_NODE_MODULES (…/node_modules).
   كل فتح يستعمل مجلد حالة مؤقتاً جديداً (أو persist صريحاً) فتبقى الاختبارات معزولة. */
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";

export function nodeModulesDir() {
  const d = process.env.D1POC_NODE_MODULES; if (!d) throw new Error("اضبط D1POC_NODE_MODULES=<مسار node_modules الذي ثُبِّت فيه wrangler> (انظر README)");
  return d;
}
/** @returns {Promise<{d1:any, dir:string, close:()=>Promise<void>}>} d1 = كائن D1Database الحقيقي (prepare/batch/exec/dump) فوق D1 المحلي */
export async function openLocalD1({ persist = null, name = "poc", statePath = null } = {}) {
  process.env.WRANGLER_SEND_METRICS = "false"; process.env.CI ||= "1";
  const req = createRequire(path.join(nodeModulesDir(), "x.js"));
  const { getPlatformProxy } = await import(pathToFileURL(req.resolve("wrangler")).href);
  const dir = persist || fs.mkdtempSync(path.join(os.tmpdir(), "d1poc-"));
  const cfg = path.join(dir, "wrangler.toml");
  fs.writeFileSync(cfg, `name = "${name}"\nmain = "x.js"\ncompatibility_date = "2026-01-01"\n[[d1_databases]]\nbinding = "DB"\ndatabase_name = "${name}"\ndatabase_id = "00000000-0000-0000-0000-000000000000"\n`);
  fs.writeFileSync(path.join(dir, "x.js"), "export default {}");
  const { env, dispose } = await getPlatformProxy({ configPath: cfg, persist: { path: statePath || path.join(dir, "state") } });
  return { d1: env.DB, dir, close: async () => { await dispose(); if (!persist) fs.rmSync(dir, { recursive: true, force: true }); } };
}
