#!/usr/bin/env node
// أدوات نشر Cloudflare (platform/api + platform/gateway) تحت حارس البيئات: بلا شبكة (dry-run + fetch معطَّل). يتحقق من: --env إلزامي ويقبل production فقط،
// تأكيدان صريحان منفصلان للنشر، حارس --keep-existing للـAPI، بيانات الإصدار (ENVIRONMENT/GIT_SHA)، التراجع للـWorker نفسه، وعدم طباعة أسرار.
const { spawnSync } = require("child_process"); const path = require("path"); const ROOT = path.resolve(__dirname, ".."); let pass = 0, fail = 0;
const ok = (m, c, x) => { c ? pass++ : fail++; console.log((c ? "✓ " : "✗ ") + m + (c || x === undefined ? "" : "  " + String(x).slice(0, 300))); };
const NN = path.join(ROOT, "platform/env/test/no-network.mjs"), TOOL = { api: "platform/api/tools/deploy.mjs", gateway: "platform/gateway/tools/deploy.mjs" };
const run = (kind, args, env = {}) => { const r = spawnSync(process.execPath, ["--import", NN, TOOL[kind], ...args], { cwd: ROOT, encoding: "utf8", env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env } }); return { code: r.status, out: (r.stdout || "") + (r.stderr || "") }; };
const B = { CF_ACCOUNT_ID: "acct-test", CF_ZONE_ID: "zone-test", GIT_SHA: "0123456789abcdef0123456789abcdef01234567" };
for (const k of ["api", "gateway"]) {
  { const r = run(k, ["--dry-run", "all"], B); ok(`[${k}] بلا --env ← رفض (rc=2)`, r.code === 2 && /--env/.test(r.out), r.out); }
  for (const e of ["staging", "beta", "local"]) { const r = run(k, ["--env", e, "--dry-run", "all"], B); ok(`[${k}] --env ${e} ← رفض (لا يُنشر إلا production)`, r.code === 2, r.out); }
  { const r = run(k, ["--env", "production", "--dry-run", "all"], B); ok(`[${k}] production بلا تأكيد ← رفض`, r.code === 2 && /production/.test(r.out), r.out); }
  { const r = run(k, ["--env", "production", "--production", "--dry-run", "all"], B); ok(`[${k}] production مع --production فقط ← رفض`, r.code === 2, r.out); }
  { const r = run(k, ["--env", "production", "--dry-run", "all"], { ...B, ALLOW_PRODUCTION_DEPLOY: "yes" }); ok(`[${k}] production مع المتغير فقط (بلا --production) ← رفض`, r.code === 2, r.out); }
  { const r = run(k, ["--env", "production", "--production", "--dry-run", "worker", ...(k === "api" ? ["--keep-existing"] : [])], { ...B, ALLOW_PRODUCTION_DEPLOY: "yes" }); ok(`[${k}] production بالتأكيدين: dry-run يخطّط بأسماء Production (لا شبكة)`, r.code === 0 && /DRY PUT/.test(r.out) && /"name":"ENVIRONMENT","text":"production"/.test(r.out), r.out.slice(-200)); }
  { const r = run(k, ["--env", "production", "--production", "--dry-run", "rollback"], { ...B, ALLOW_PRODUCTION_DEPLOY: "yes" }); ok(`[${k}] rollback (production): يطلب نشرات Worker الإنتاج نفسه فقط (الكود فقط)`, r.code === 0 && /DRY GET [^\n]*scripts\/alyssum-(platform-api|shipping-gateway)\/deployments/.test(r.out), r.out.slice(-300)); }
  { const r = run(k, ["--env", "production", "--production", "--dry-run", "status"], { ...B, ALLOW_PRODUCTION_DEPLOY: "yes" }); ok(`[${k}] status يعرض آخر النشرات وpf_meta`, r.code === 0 && /pf_meta/.test(r.out), r.out.slice(-300)); }
  { const r = run(k, ["--env", "production", "--production", "--dry-run", "worker", ...(k === "api" ? ["--keep-existing"] : [])], { ...B, ALLOW_PRODUCTION_DEPLOY: "yes" }); ok(`[${k}] لا أسرار في المخرجات (القيم محجوبة في dry-run)`, !/[0-9a-f]{64}/.test(r.out.replace(/0123456789abcdef0123456789abcdef01234567/g, ""))); }
}
{ const r = run("api", ["--env", "production", "--production", "--dry-run", "worker"], { ...B, ALLOW_PRODUCTION_DEPLOY: "yes" }); ok("[api] نشر Worker الإنتاج بلا --keep-existing ← رفض (يُشغَّل diff أولاً)", r.code !== 0 && /keep-existing/.test(r.out), r.out.slice(-200)); }
console.log(`\nالنتيجة: ${pass} ناجح، ${fail} فاشل`); process.exit(fail ? 1 : 0);
