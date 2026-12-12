#!/usr/bin/env node
/* عميل قياس sabyor-poc — Node 18+ بلا تبعيات. يعمل من أي جهاز (مثلاً من الجزائر لقياس زمن الوصول الحقيقي).
   الاستعمال:  BASE_URL=https://sabyor-poc.saber-balbouzi.workers.dev POC_TOKEN=… node measure.mjs
   اختيارياً: OUT_DIR (افتراضي ./results)، LABEL (وسم للملف)، SKIP_RACE=1، PING_N=50 ORDER_N=30 …
   يقيس: /ping ×50 (زمن الوصول إلى الـWorker وحده)، /health، POST /order ×30، GET /orders ×30، /stats ×10، ثم اختبارات تزامن (سباق مخزون 150→100، تقييد معدّل، عدّاد رمز خصم، رمز لمرة واحدة).
   رمز الخروج 1 إن فشل أي فحص تزامن. الأزمنة بالميلي ثانية من جهة العميل (تشمل الشبكة)، مع أزمنة الـWorker وD1 المرجَعة من الترويسات. */
import fs from "node:fs"; import path from "node:path";
const BASE = (process.env.BASE_URL || "").replace(/\/+$/, ""), TOKEN = process.env.POC_TOKEN || "";
if (!/^https?:\/\//.test(BASE) || !TOKEN) { console.error("اضبط BASE_URL و POC_TOKEN (متغيرات بيئة)"); process.exit(2); }
const N = (k, d) => Math.max(1, Number(process.env[k] || d)), LABEL = process.env.LABEL || "run", OUT = process.env.OUT_DIR || "./results";
const H = { authorization: "Bearer " + TOKEN, "content-type": "application/json" }, RUN = Date.now().toString(36);
const now = () => performance.now();

async function call(method, p, body) {
  const t = now(); let r, text = "";
  try { r = await fetch(BASE + p, { method, headers: H, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000) }); text = await r.text(); }
  catch (e) { return { status: 0, ms: now() - t, error: String(e?.cause?.code || e?.message || e) }; }
  const ms = now() - t; let json = null; try { json = JSON.parse(text); } catch { }
  let meta = null; try { meta = JSON.parse(r.headers.get("x-d1-meta") || "null"); } catch { }
  return { status: r.status, ms, json, meta, workerMs: Number(r.headers.get("x-worker-ms")), colo: r.headers.get("x-worker-colo") || null, cfRay: r.headers.get("cf-ray") };
}
const pct = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil((q / 100) * s.length) - 1)]; };
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null), f = (v, d = 1) => (v == null || Number.isNaN(v) ? "-" : Number(v).toFixed(d));
const rows = [], races = [], seq = async (n, fn) => { const out = []; for (let i = 0; i < n; i++) out.push(await fn(i)); return out; };
function summarize(name, rs, okFn = (r) => r.status >= 200 && r.status < 300) {
  const ok = rs.filter(okFn), ms = ok.map((r) => r.ms), metas = ok.map((r) => r.meta).filter(Boolean);
  const o = { name, n: rs.length, ok: ok.length, p50: pct(ms, 50), p95: pct(ms, 95), p99: pct(ms, 99), min: Math.min(...ms), max: Math.max(...ms), mean: avg(ms), worker_p50: pct(ok.map((r) => r.workerMs).filter(Number.isFinite), 50), d1_p50: pct(metas.map((m) => m.duration), 50), q_avg: avg(metas.map((m) => m.q)), rows_read_avg: avg(metas.map((m) => m.rows_read)), rows_written_avg: avg(metas.map((m) => m.rows_written)), colo: ok.find((r) => r.colo)?.colo ?? null, d1_region: metas.find((m) => m.region)?.region ?? null, samples_ms: ms.map((x) => Math.round(x * 10) / 10) };
  rows.push(o); return o;
}
const par = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
const phone = (i) => "0500" + String(100000 + ((i * 7919) % 899999)).padStart(6, "0");
const check = (title, cond, detail) => { races.push({ title, ok: !!cond, detail }); console.log(`${cond ? "PASS" : "FAIL"}  ${title}${detail !== undefined ? "  " + JSON.stringify(detail) : ""}`); return !!cond; };

console.log(`# sabyor-poc measure  base=${BASE}  run=${RUN}  ${new Date().toISOString()}`);
const first = await call("GET", "/ping"); if (first.status !== 200) { console.error("فشل أول /ping:", first.status, first.error || JSON.stringify(first.json)); process.exit(3); }
console.log(`أول طلب (قد يشمل بدء Worker بارداً): ${f(first.ms)}ms  colo=${first.colo}`);

summarize("GET /ping (بلا D1)", await seq(N("PING_N", 50), () => call("GET", "/ping")));
const health = await seq(N("HEALTH_N", 20), () => call("GET", "/health")); summarize("GET /health", health);
const hj = health[0]?.json; if (hj) console.log(`schemaVersion=${hj.schemaVersion} tables=${hj.tables?.length}`);
summarize("POST /order", await seq(N("ORDER_N", 30), (i) => call("POST", "/order", { name: "عميل اصطناعي " + i, phone: phone(i), wilaya: "الجزائر", commune: "باب الزوار", dtype: i % 3 ? "home" : "stop", desk: i % 3 ? "" : "مكتب " + i, items: [{ id: "p-" + String((i % 20) + 1).padStart(3, "0"), q: 1 + (i % 2) }, { id: "p-" + String(((i + 7) % 20) + 1).padStart(3, "0"), q: 1 }] })), (r) => r.status === 201);
const ordQs = ["/orders?limit=25", "/orders?limit=25&status=nouvelle", "/orders?limit=10&q=SEED-001", "/orders?limit=25&q=" + encodeURIComponent("فاطمة")];
summarize("GET /orders", await seq(N("LIST_N", 30), (i) => call("GET", ordQs[i % ordQs.length])));
summarize("GET /stats", await seq(N("STATS_N", 10), () => call("GET", "/stats")));

/* ───── التزامن ───── */
if (!process.env.SKIP_RACE) {
  console.log("\n# اختبارات التزامن");
  /* 1) سباق مخزون: 150 شراءً متوازياً على مخزون 100 */
  const sku = "race-" + RUN; await call("POST", "/admin/race-setup", { sku, qty: 100 });
  let t = now(); const buys = await par(150, () => call("POST", "/stock/buy", { sku, n: 1 })); const wall = now() - t;
  const acc = buys.filter((r) => r.status === 200 && r.json?.accepted).length, rej = buys.filter((r) => r.status === 409).length, bad = buys.length - acc - rej;
  const st = (await call("GET", `/race/state?sku=${sku}`)).json;
  summarize("POST /stock/buy ×150 متوازياً", buys, (r) => r.status === 200 || r.status === 409);
  check("سباق المخزون: قُبل 100 بالضبط من 150", acc === 100, { accepted: acc, rejected: rej, errors: bad, wall_ms: Math.round(wall) });
  check("سباق المخزون: المخزون النهائي 0 وسجل الطلبات 100 (لا بيع زائد)", st?.stock?.qty === 0 && st?.stock_orders?.c === 100, st);
  /* 2) تقييد معدّل: 60 متوازياً بحد 10 */
  const key = "rl-" + RUN; await call("POST", "/admin/race-setup", { key });
  const rl = await par(60, () => call("POST", "/ratelimit", { key, limit: 10, window: 3600 })), allowed = rl.filter((r) => r.status === 200).length, limited = rl.filter((r) => r.status === 429).length;
  const rst = (await call("GET", `/race/state?key=${key}`)).json;
  check("تقييد المعدّل: سُمح بـ10 بالضبط من 60 (والباقي 429)", allowed === 10 && limited === 50 && rst?.rl?.c === 10, { allowed, limited, stored: rst?.rl?.c });
  /* 3) عدّاد رمز خصم: 100 متوازياً بحد 60 */
  const code = "PC" + RUN.toUpperCase(); await call("POST", "/admin/race-setup", { code, max: 60 });
  const pr = await par(100, (i) => call("POST", "/promo/apply", { code, ref: "r" + i })), pa = pr.filter((r) => r.status === 200 && r.json?.applied).length, pe = pr.filter((r) => r.status === 409).length;
  const pst = (await call("GET", `/race/state?code=${code}`)).json;
  summarize("POST /promo/apply ×100 متوازياً", pr, (r) => r.status === 200 || r.status === 409);
  check("رمز الخصم (عدّاد بحد 60): طُبِّق 60 بالضبط من 100 والعدّاد = 60", pa === 60 && pe === 40 && pst?.promo?.uses === 60 && pst?.redemptions?.c === 60, { applied: pa, exhausted: pe, counter: pst?.promo?.uses, redemptions: pst?.redemptions?.c });
  /* 4) رمز لمرة واحدة: 100 متوازياً ⇒ ناجح واحد */
  const otc = "OT" + RUN.toUpperCase(), ph = phone(4242); await call("POST", "/admin/race-setup", { otc, phone: ph });
  const ot = await par(100, (i) => call("POST", "/promo/apply", { code: otc, phone: ph, ref: "o" + i })), oa = ot.filter((r) => r.status === 200 && r.json?.applied).length;
  check("رمز الخصم لمرة واحدة (CAS): طُبِّق مرة واحدة فقط من 100", oa === 1 && ot.filter((r) => r.status === 409).length === 99, { applied: oa });
}

/* ───── التقرير ───── */
const hdr = ["نقطة", "n", "ok", "p50", "p95", "p99", "max", "worker50", "d1_50", "rows_read", "rows_wr", "q"];
const line = (c) => c.map((x, i) => String(x).padEnd(i === 0 ? 34 : 10)).join("");
const out = [`# sabyor-poc ${LABEL} ${new Date().toISOString()}  base=${BASE}  colo=${rows.find((r) => r.colo)?.colo ?? "-"}  d1_region=${rows.find((r) => r.d1_region)?.d1_region ?? "-"}`, "(الأزمنة بالميلي ثانية من جهة العميل؛ worker50=وسيط زمن الـWorker الداخلي، d1_50=وسيط مدة D1 المرجَعة، rows_*=متوسط لكل طلب)", "", line(hdr)];
for (const r of rows) out.push(line([r.name, r.n, r.ok, f(r.p50), f(r.p95), f(r.p99), f(r.max), f(r.worker_p50, 0), f(r.d1_p50, 1), f(r.rows_read_avg, 0), f(r.rows_written_avg, 1), f(r.q_avg, 1)]));
out.push("", "# فحوص التزامن"); for (const c of races) out.push(`${c.ok ? "PASS" : "FAIL"}  ${c.title}  ${c.detail === undefined ? "" : JSON.stringify(c.detail)}`);
const failed = races.filter((c) => !c.ok).length; out.push("", `الخلاصة: فحوص التزامن ${races.length - failed}/${races.length} ناجحة`);
console.log("\n" + out.join("\n"));
fs.mkdirSync(OUT, { recursive: true }); const stamp = new Date().toISOString().replace(/[:.]/g, "-"), base = path.join(OUT, `${LABEL}-${stamp}`);
fs.writeFileSync(base + ".txt", out.join("\n") + "\n"); fs.writeFileSync(base + ".json", JSON.stringify({ base: BASE, label: LABEL, at: new Date().toISOString(), first_request_ms: first.ms, rows, races }, null, 1));
console.log(`\nحُفظ: ${base}.txt و ${base}.json`); process.exit(failed ? 1 : 0);
