/* بيئة اختبار معزولة لنسخة web (حزمة حقيقية + php -S محلي + Chromium) تشاركها مولّد القوالب واختبار القالب الكامل.
   لا شبكة خارجية ولا قواعد حية ولا أسرار. الاستعمال: const S = require("./lib/web-sandbox"); const W = await S.build("web", port, "", "", "tag"); … S.cleanup() */
const { spawn, spawnSync } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os"), http = require("http");
const root = path.join(__dirname, "..", ".."), PW = "TestPass12345", kids = [];
const H = (u, o = {}) => new Promise((res, rej) => { const q = http.request(u, { method: o.method || "GET", headers: o.headers || {} }, r => { const c = []; r.on("data", d => c.push(d)); r.on("end", () => { const body = Buffer.concat(c); res({ status: r.statusCode, headers: { get: k => r.headers[String(k).toLowerCase()] || null }, buf: body, text: async () => body.toString("utf8"), json: async () => JSON.parse(body.toString("utf8")) }); }); }); q.on("error", rej); if (o.body) q.write(o.body); q.end(); });   // عميل http بسيط: fetch في Node 22 ينهار (undici assert) مع خادم php -S بعد إغلاق اتصالات
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (args, o = {}) => spawnSync("python3", args, { cwd: root, encoding: "utf8", ...o });
const MAILDIR = fs.mkdtempSync(path.join(os.tmpdir(), "web-sbx-mail-")), MAILLOG = path.join(MAILDIR, "mail.log"), MAILCAP = path.join(MAILDIR, "cap.sh");
fs.writeFileSync(MAILCAP, '#!/bin/sh\n{ echo "=====MAIL====="; cat; } >> "' + MAILLOG + '"\n', { mode: 0o755 }); fs.writeFileSync(MAILLOG, "");
const mails = () => fs.readFileSync(MAILLOG, "utf8").split("=====MAIL=====").slice(1);
async function build(kind, port, channelUrl, pubPath, tag) {
  const outRel = "dist/_e2e-" + tag, out = path.join(root, outRel), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "e2e-" + tag + "-"));
  fs.rmSync(out, { recursive: true, force: true });
  const a = ["scripts/make-template.py", "--target", "php", "--out", outRel, "--name", "Mysite", "--wa", "213000000000", "--kind", kind];
  if (channelUrl) a.push("--channel", channelUrl, "--pubkey", pubPath);
  const b = run(a), code = (/([0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4})/.exec(b.stdout) || [])[1];
  if (!code) { console.log("تعذّر بناء حزمة", kind, b.stdout.slice(-300), b.stderr.slice(-300)); process.exit(2); }
  fs.cpSync(out, tmp, { recursive: true }); fs.rmSync(out, { recursive: true, force: true });
  const php = spawn("php", ["-d", "sendmail_path=" + MAILCAP, "-S", "127.0.0.1:" + port, "-t", tmp], { stdio: "ignore" });
  kids.push(() => { try { php.kill(); } catch (e) { } fs.rmSync(tmp, { recursive: true, force: true }); });
  await sleep(1500);
  const base = "http://127.0.0.1:" + port, inst = await (await H(base + "/install.php", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, pw: PW, pw2: PW, name: "Mysite", wa: "213000000000" }).toString() })).text();
  if (!/تم التثبيت/.test(inst)) { console.log("فشل التثبيت", kind); process.exit(2); }
  return { base, dir: tmp, inst };
}
async function login(browser, base, vp) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1280, height: 850 } }), p = await ctx.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  await p.goto(base + "/admin.html"); await p.waitForTimeout(1200);
  await p.evaluate(pw => { const e = document.getElementById("login-pass"); e.classList.remove("hidden"); e.value = pw; Admin.login(); }, PW);
  await p.waitForFunction(() => typeof Admin !== "undefined" && Admin.products && document.querySelector("#app .top"), null, { timeout: 25000 }); await p.waitForTimeout(3000);
  return { ctx, p };
}
const api = (p, route, method, body) => p.evaluate(async ([route, method, body]) => { const r = await fetch("api/index.php?r=" + route, { method, headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) { } return { status: r.status, j }; }, [route, method, body]);
const fileApi = (p, pathq, method, body) => p.evaluate(async ([pathq, method, body]) => { const r = await fetch("api/index.php?r=file" + (pathq ? "&path=" + encodeURIComponent(pathq) : ""), { method, headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) { } return { status: r.status, j }; }, [pathq, method, body]);
const cleanup = () => kids.forEach(k => { try { k(); } catch (e) { } });
process.on("exit", cleanup);
module.exports = { build, login, api, fileApi, H, mails, sleep, root, PW, kids, cleanup };
