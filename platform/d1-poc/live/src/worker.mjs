/* sabyor-poc: Worker أدنى لتجربة D1 الحية (بيانات اصطناعية فقط). ES module بلا إطار عمل.
   يعيد استعمال طبقة الـadapter المختبرة (../../src/pdo-d1.mjs) والاستعلامات الحرفية من سيناريوهات scenarios.test.mjs (index.php:572/566/211/485/866…).
   الحماية: كل مسار يتطلب POC_TOKEN (Worker secret) بترويسة Authorization: Bearer … أو معامل ?k= ؛ غير ذلك ⇒ 404 فارغ بلا تفاصيل.
   كل استجابة تحمل X-D1-Meta (مجموع rows_read/rows_written/duration لاستعلامات الطلب + المنطقة/المركز إن وُجدا) وX-Worker-Ms وX-Worker-Colo. */
import { PdoD1, PdoException, migrate } from "../../src/pdo-d1.mjs";
import MIGRATIONS from "./migrations.gen.mjs";

/* ───────── مساعدات ───────── */
const enc = new TextEncoder();
const sha256hex = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
async function tokenOk(env, req, url) {
  const want = String(env.POC_TOKEN || ""); if (want.length < 32) return false;                    // غير مضبوط/قصير ⇒ مغلق دائماً
  const h = req.headers.get("authorization") || ""; const got = h.startsWith("Bearer ") ? h.slice(7).trim() : (url.searchParams.get("k") || "");
  if (!got) return false;
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(got)), crypto.subtle.digest("SHA-256", enc.encode(want))]);
  return crypto.subtle.timingSafeEqual ? crypto.subtle.timingSafeEqual(a, b) : [...new Uint8Array(a)].every((v, i) => v === new Uint8Array(b)[i]);
}
/** يغلّف D1 فيجمع meta كل استعلام (prepare().bind().all() و batch()) دون تغيير واجهة PdoD1 */
function recordingD1(d1, acc) {
  const add = (m = {}) => { acc.q++; acc.rows_read += m.rows_read || 0; acc.rows_written += m.rows_written || 0; acc.duration += m.duration || 0; if (m.served_by_region) acc.region = m.served_by_region; if (m.served_by_colo) acc.colo = m.served_by_colo; if (m.served_by_primary !== undefined) acc.primary = m.served_by_primary; };
  return {
    prepare: (sql) => ({ bind: (...a) => { const st = d1.prepare(sql).bind(...a); return { _st: st, all: async () => { const r = await st.all(); add(r.meta); return r; } }; } }),
    batch: async (list) => { const r = await d1.batch(list.map((x) => x._st)); acc.batches++; r.forEach((x) => add(x.meta)); return r; },
  };
}
const newAcc = () => ({ q: 0, batches: 0, rows_read: 0, rows_written: 0, duration: 0, region: null, colo: null, primary: null });
const rid = (n = 5) => { const a = crypto.getRandomValues(new Uint8Array(n)); return [...a].map((b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join(""); };
const nowS = () => Math.floor(Date.now() / 1000);
class HttpError extends Error { constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; } }
async function body(req, max = 4_000_000) {
  const t = await req.text(); if (t.length > max) throw new HttpError(413, "too_large");
  if (!t) return {}; try { const j = JSON.parse(t); if (j === null || typeof j !== "object") throw 0; return j; } catch { throw new HttpError(400, "bad_json"); }
}
const int = (v, d, lo, hi) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const str = (v, max, req = false) => { const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v); if (req && !s) throw new HttpError(400, "missing_field"); return s.slice(0, max); };

/* الجداول المسموح لـ/admin/import (كل جداول المخطط عدا _migrations/poc_assert) */
const IMPORT_TABLES = new Set(["visits", "presence", "questions", "orders", "customers", "customer_sessions", "customer_fails", "admin_kv", "webhook_log", "promo_codes", "staff", "audit_log", "rl", "user_carriers", "shipments", "shipment_events", "carrier_profiles", "products", "stock", "stock_orders", "promo_uses", "promo_redemptions"]);
const INSERT_RE = /^\s*INSERT\s+(?:OR\s+(?:REPLACE|IGNORE)\s+)?INTO\s+"?([a-z_]+)"?\s*\(/i;
const STATUSES = new Set(["nouvelle", "confirmee", "expediee", "livree", "annulee", "retour"]);

/* ───────── المسارات ───────── */
const routes = {
  /* لا يلمس D1 إطلاقاً (لقياس زمن الوصول إلى الـWorker وحده) */
  "GET /ping": async (c) => c.json({ ok: true, t: Date.now(), colo: c.req.cf?.colo ?? null }),

  "GET /health": async (c) => {
    const [tabs, now] = await c.pdo.batch([["SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name", []], ["SELECT unixepoch() AS t", []]]);
    const names = tabs.rows.map((r) => r.name); let schemaVersion = null;
    if (names.includes("_migrations")) schemaVersion = (await c.pdo.query("SELECT id FROM _migrations ORDER BY id DESC LIMIT 1")).fetchColumn() || null;
    return c.json({ ok: true, schemaVersion, tables: names, now: now.rows[0]?.t ?? null, workerNow: nowS() });
  },

  /* تسجيل طلب اصطناعي: SELECT أسعار ثم batch ذرّي = خصم مخزون (UPDATE…WHERE stock>=?) + فحص changes() + INSERT الطلب (572) + audit (211) [+ استهلاك رمز 566]
     فشل أي فحص ⇒ إدراج NULL في poc_assert.x (NOT NULL) فيُلغى كل الـbatch (لا خصم ولا طلب). */
  "POST /order": async (c) => {
    const b = await body(c.req); const t0 = Date.now();
    const items = Array.isArray(b.items) ? b.items.slice(0, 6) : []; if (!items.length) throw new HttpError(400, "no_items");
    const want = new Map(); for (const it of items) { const id = str(it.id, 40, true); const q = int(it.q, 1, 1, 9); want.set(id, (want.get(id) || 0) + q); }
    const ids = [...want.keys()];
    const prods = (await c.pdo.query(`SELECT id, name, price FROM products WHERE active = 1 AND id IN (${ids.map(() => "?").join(",")})`, ids)).fetchAll();
    if (prods.length !== ids.length) throw new HttpError(404, "unknown_product");
    const name = str(b.name, 80, true), phone = str(b.phone, 20, true), wilaya = str(b.wilaya, 40), commune = str(b.commune, 60), dtype = b.dtype === "stop" ? "stop" : "home", desk = dtype === "stop" ? str(b.desk, 60) : "";
    let subtotal = 0; const lines = prods.map((p) => { const q = want.get(p.id); subtotal += p.price * q; return { id: p.id, n: p.name, q, p: p.price }; });
    const fee = 400, coupon = str(b.coupon, 40), at = nowS(); let discount = 0;
    if (coupon) {
      const pc = (await c.pdo.query("SELECT type, value, min_order, expires, used_order FROM promo_codes WHERE code = ? AND phone = ?", [coupon, phone])).fetch();
      if (!pc || pc.used_order || pc.expires <= at || subtotal < pc.min_order) throw new HttpError(409, "coupon_invalid");
      discount = pc.type === "pct" ? Math.round(subtotal * pc.value) / 100 : Math.min(subtotal, pc.value);
    }
    const id = `P${new Date(at * 1000).toISOString().slice(2, 10).replace(/-/g, "")}-${rid(5)}`, total = subtotal + fee - discount;
    const ip = await sha256hex((c.req.headers.get("cf-connecting-ip") || "local") + "|poc"), ASSERT = "INSERT INTO poc_assert (x) SELECT NULL WHERE changes() = 0";
    const st = [];
    for (const [pid, q] of want) { st.push(["UPDATE products SET stock = stock - ?, updated = ? WHERE id = ? AND stock >= ?", [q, at, pid, q]]); st.push([ASSERT, []]); }
    if (coupon) { st.push(["UPDATE promo_codes SET used_order = ?, used_at = ? WHERE code = ? AND used_order IS NULL AND expires > ? AND phone = ?", [id, at, coupon, at, phone]]); st.push([ASSERT, []]); }
    st.push(["INSERT INTO orders (id, created_at, name, phone, wilaya, commune, dtype, desk, items_text, items, subtotal, fee, total, coupon, discount, extra, customer_id, ip_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      [id, at, name, phone, wilaya, commune, dtype, desk, lines.map((l) => `${l.n} ×${l.q}`).join("، "), JSON.stringify(lines), subtotal, fee, total, coupon, discount, JSON.stringify({ src: "poc" }), null, ip.slice(0, 16)]]);
    st.push(["INSERT INTO audit_log (at, actor, role, action, ref, detail) VALUES (?,?,?,?,?,?)", [at, "poc", "system", "order.create", id, JSON.stringify({ total })]]);
    try { await c.pdo.batch(st); }
    catch (e) { if (e instanceof PdoException && /poc_assert/.test(e.message)) throw new HttpError(409, coupon ? "out_of_stock_or_coupon" : "out_of_stock"); throw e; }
    return c.json({ ok: true, id, total, items: lines.length, ms: Date.now() - t0 }, 201);
  },

  /* تصفح/فلترة: ?limit=25&status=…&q=…&before=<created_at>:<id> (keyset) */
  "GET /orders": async (c) => {
    const u = c.url.searchParams, limit = int(u.get("limit"), 25, 1, 100), status = str(u.get("status"), 20), q = str(u.get("q"), 40), before = str(u.get("before"), 60);
    const w = [], p = []; if (status) { w.push("status = ?"); p.push(status); } if (q) { w.push("(name LIKE ? OR id LIKE ?)"); p.push(`%${q}%`, `%${q}%`); }
    if (before) { const [bt, ...bid] = before.split(":"); const t = Number(bt); if (!Number.isFinite(t)) throw new HttpError(400, "bad_before"); w.push("(created_at < ? OR (created_at = ? AND id < ?))"); p.push(t, t, bid.join(":")); }
    const rows = (await c.pdo.query(`SELECT id, created_at, name, phone, wilaya, status, total FROM orders ${w.length ? "WHERE " + w.join(" AND ") : ""} ORDER BY created_at DESC, id DESC LIMIT ?`, [...p, limit])).fetchAll();
    const last = rows.at(-1); return c.json({ ok: true, count: rows.length, rows, next: rows.length === limit && last ? `${last.created_at}:${last.id}` : null });
  },

  /* تعديل الحالة (822/835/211): UPDATE ثم audit فقط إن changes()>0 في batch واحد */
  "POST /order/status": async (c) => {
    const b = await body(c.req), id = str(b.id, 60, true), status = str(b.status, 20, true); if (!STATUSES.has(status)) throw new HttpError(400, "bad_status");
    const at = nowS(), [r] = await c.pdo.batch([["UPDATE orders SET status = ?, note = ? WHERE id = ?", [status, str(b.note, 200), id]], ["INSERT INTO audit_log (at, actor, role, action, ref, detail) SELECT ?,?,?,?,?,? WHERE changes() > 0", [at, "poc", "system", "order.status", id, JSON.stringify({ to: status })]]]);
    if (!r.changes) throw new HttpError(404, "no_such_order"); return c.json({ ok: true, id, status });
  },

  /* رمز خصم: عدّاد (promo_uses: uses<max_uses ذرّياً) وإلا رمز لمرة واحدة (566: CAS على used_order) */
  "POST /promo/apply": async (c) => {
    const b = await body(c.req), code = str(b.code, 40, true), ref = str(b.ref, 60) || rid(8), at = nowS();
    const [u] = await c.pdo.batch([["UPDATE promo_uses SET uses = uses + 1 WHERE code = ? AND uses < max_uses", [code]], ["INSERT INTO promo_redemptions (id, code, ref, at) SELECT ?,?,?,? WHERE changes() > 0", [crypto.randomUUID(), code, ref, at]]]);
    if (u.changes === 1) return c.json({ ok: true, applied: true, mode: "counter" });
    const exists = (await c.pdo.query("SELECT uses, max_uses FROM promo_uses WHERE code = ?", [code])).fetch();
    if (exists) return c.json({ ok: false, applied: false, error: "exhausted", uses: exists.uses, max: exists.max_uses }, 409);
    const phone = str(b.phone, 20); if (!phone) return c.json({ ok: false, applied: false, error: "unknown_code" }, 404);
    const ok = await c.pdo.casUpdate("UPDATE promo_codes SET used_order = ?, used_at = ? WHERE code = ? AND used_order IS NULL AND expires > ? AND phone = ?", [ref, at, code, at, phone]);
    return ok ? c.json({ ok: true, applied: true, mode: "one-time" }) : c.json({ ok: false, applied: false, error: "not_applicable" }, 409);
  },

  /* شراء ذرّي لاختبار السباق: batch(خصم مشروط + INSERT … WHERE changes()>0) ثم فحص changes */
  "POST /stock/buy": async (c) => {
    const b = await body(c.req), sku = str(b.sku, 40, true), n = int(b.n, 1, 1, 50), id = crypto.randomUUID();
    const r = await c.pdo.batch([["UPDATE stock SET qty = qty - ? WHERE sku = ? AND qty >= ?", [n, sku, n]], ["INSERT INTO stock_orders (id, sku, n) SELECT ?,?,? WHERE changes() > 0", [id, sku, n]]]);
    return r[1].changes === 1 ? c.json({ ok: true, accepted: true, id }) : c.json({ ok: false, accepted: false, error: "sold_out" }, 409);
  },

  /* تقييد معدّل ذرّي: INSERT … SELECT … WHERE (SELECT COUNT)<N */
  "POST /ratelimit": async (c) => {
    const b = await body(c.req), key = str(b.key, 60, true), limit = int(b.limit, 10, 1, 1000), win = int(b.window, 3600, 1, 86400), t = nowS();
    const s = await c.pdo.query("INSERT INTO rl (k, t) SELECT ?, ? WHERE (SELECT COUNT(*) FROM rl WHERE k = ? AND t > ?) < ?", [key, t, key, t - win, limit]);
    return s.changes === 1 ? c.json({ ok: true, allowed: true }) : c.json({ ok: false, allowed: false, error: "rate_limited" }, 429);
  },

  /* حالة سباق للتحقق بعد الاختبار: ?sku=&code=&otc=&key= */
  "GET /race/state": async (c) => {
    const u = c.url.searchParams, sku = str(u.get("sku"), 40), code = str(u.get("code"), 40), otc = str(u.get("otc"), 40), key = str(u.get("key"), 60), out = {};
    const L = [], tag = [];
    if (sku) { L.push(["SELECT qty FROM stock WHERE sku = ?", [sku]], ["SELECT COUNT(*) c, COALESCE(SUM(n),0) n FROM stock_orders WHERE sku = ?", [sku]]); tag.push("stock", "stock_orders"); }
    if (code) { L.push(["SELECT uses, max_uses FROM promo_uses WHERE code = ?", [code]], ["SELECT COUNT(*) c FROM promo_redemptions WHERE code = ?", [code]]); tag.push("promo", "redemptions"); }
    if (otc) { L.push(["SELECT used_order FROM promo_codes WHERE code = ?", [otc]]); tag.push("onetime"); }
    if (key) { L.push(["SELECT COUNT(*) c FROM rl WHERE k = ?", [key]]); tag.push("rl"); }
    if (L.length) (await c.pdo.batch(L)).forEach((r, i) => { out[tag[i]] = r.rows[0] ?? null; });
    return c.json({ ok: true, ...out });
  },

  /* تجميع (COUNT/SUM/GROUP BY) على الطلبات والزيارات لقياس rows_read (866/863/864) */
  "GET /stats": async (c) => {
    const r = await c.pdo.batch([
      ["SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS total FROM orders", []], ["SELECT status AS k, COUNT(*) AS c FROM orders GROUP BY status", []],
      ["SELECT COUNT(*) AS n FROM visits", []], ["SELECT COUNT(*) AS n FROM visits WHERE is_new = 1", []], ["SELECT page AS k, COUNT(*) AS c FROM visits GROUP BY page", []]]);
    return c.json({ ok: true, orders: r[0].rows[0], byStatus: r[1].rows, visits: r[2].rows[0].n, newVisitors: r[3].rows[0].n, byPage: r[4].rows });
  },

  /* هجرات مضمَّنة (idempotent عبر _migrations) */
  "POST /admin/migrate": async (c) => { const applied = await migrate(c.pdo, MIGRATIONS); return c.json({ ok: true, applied, total: MIGRATIONS.length }); },

  /* استيراد دفعات: {"stmts":[[sql, params],…]} ≤100 عبارة، INSERT فقط في جداول معروفة، متغيرات مربوطة، تُنفَّذ batch ذرّياً */
  "POST /admin/import": async (c) => {
    const b = await body(c.req, 3_900_000), s = b.stmts; if (!Array.isArray(s) || !s.length || s.length > 100) throw new HttpError(400, "stmts_1_to_100");
    const list = s.map((x) => {
      if (!Array.isArray(x) || typeof x[0] !== "string") throw new HttpError(400, "bad_stmt");
      const m = INSERT_RE.exec(x[0]); if (!m || !IMPORT_TABLES.has(m[1].toLowerCase()) || /;\s*\S/.test(x[0])) throw new HttpError(400, "stmt_not_allowed", { table: m?.[1] ?? null });
      const p = x[1] ?? []; if (!Array.isArray(p) || p.length > 100) throw new HttpError(400, "bad_params"); return [x[0], p];
    });
    const r = await c.pdo.batch(list); return c.json({ ok: true, stmts: list.length, changes: r.reduce((a, x) => a + x.changes, 0) });
  },

  /* تهيئة سباق: {sku,qty,code,max,otc,phone,key} (كلها اختيارية) — تضبط المخزون/العدّاد/الرمز/المعدّل من الصفر */
  "POST /admin/race-setup": async (c) => {
    const b = await body(c.req), L = [], at = nowS();
    if (b.sku) L.push(["INSERT INTO stock (sku, qty) VALUES (?,?) ON CONFLICT(sku) DO UPDATE SET qty = excluded.qty", [str(b.sku, 40), int(b.qty, 100, 0, 1_000_000)]], ["DELETE FROM stock_orders WHERE sku = ?", [str(b.sku, 40)]]);
    if (b.code) L.push(["INSERT INTO promo_uses (code, max_uses, uses) VALUES (?,?,0) ON CONFLICT(code) DO UPDATE SET max_uses = excluded.max_uses, uses = 0", [str(b.code, 40), int(b.max, 10, 0, 1_000_000)]], ["DELETE FROM promo_redemptions WHERE code = ?", [str(b.code, 40)]]);
    if (b.otc) L.push(["INSERT OR REPLACE INTO promo_codes (code, phone, type, value, min_order, expires, used_order, used_at, created) VALUES (?,?,?,?,?,?,NULL,NULL,?)", [str(b.otc, 40), str(b.phone, 20) || "0550000000", "fixed", 100, 0, at + 86400, at]]);
    if (b.key) L.push(["DELETE FROM rl WHERE k = ?", [str(b.key, 60)]]);
    if (!L.length) throw new HttpError(400, "nothing_to_setup"); await c.pdo.batch(L); return c.json({ ok: true, ops: L.length });
  },

  /* عدد الصفوف في كل جدول (للتحقق من الاستيراد) */
  "GET /admin/counts": async (c) => {
    const names = [...IMPORT_TABLES].sort();      // حدّ D1: 5 حدود فقط في SELECT مركّب ← batch من عبارات مفردة بدل UNION ALL
    const res = await c.pdo.batch(names.map((n) => [`SELECT COUNT(*) AS c FROM ${n}`, []])), r = names.map((n, i) => ({ t: n, c: res[i].rows[0].c }));
    const counts = Object.fromEntries(r.map((x) => [x.t, x.c])); return c.json({ ok: true, counts, total: r.reduce((a, x) => a + x.c, 0) });
  },
};

/* ───────── المدخل ───────── */
const NOT_FOUND = () => new Response(null, { status: 404 });
export default {
  async fetch(req, env) {
    const url = new URL(req.url), t0 = Date.now();
    if (!(await tokenOk(env, req, url))) return NOT_FOUND();
    const handler = routes[`${req.method} ${url.pathname.replace(/\/+$/, "") || "/"}`]; if (!handler) return NOT_FOUND();
    const acc = newAcc(); const pdo = new PdoD1(recordingD1(env.DB, acc));
    const reply = (data, status = 200) => {
      const h = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-worker-ms": String(Date.now() - t0), "x-worker-colo": String(req.cf?.colo ?? "") };
      if (acc.q) h["x-d1-meta"] = JSON.stringify({ q: acc.q, rows_read: acc.rows_read, rows_written: acc.rows_written, duration: Math.round(acc.duration * 100) / 100, region: acc.region, colo: acc.colo, primary: acc.primary });
      return new Response(JSON.stringify(data), { status, headers: h });
    };
    try { return await handler({ req, env, url, pdo, json: reply }); }
    catch (e) {
      if (e instanceof HttpError) return reply({ ok: false, error: e.code, ...(e.extra || {}) }, e.status);
      return reply({ ok: false, error: "internal", detail: String(e?.message || e).slice(0, 300) }, 500);
    }
  },
};
