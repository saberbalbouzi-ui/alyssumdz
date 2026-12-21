import { HttpError, ok } from "../core.js";

/**
 * Product Scout — مساحة عمل التاجر: «محفوظاتي» (لقطات منتجات للمقارنة) و«سجل النشاط». جداول sc_saved وsc_activity (ترحيل 0006).
 * كل صف مفتاحه tenant_id من مفتاح الطلب (لا يُقبل tenant من الجسم). الحقول المحفوظة بقائمة بيضاء ونصوصها تُنقّى؛ السقف 200 منتجاً لكل تاجر.
 * سجل النشاط يخص التاجر وحده؛ أنواعه محصورة، وأي نوع آخر يُرفض. لا بيانات مالية هنا (الدفتر في /v1/wallet/ledger).
 */
const MAX_SAVED = 200, MAX_DATA = 4000, KINDS = new Set(["analyzed", "compared", "imported", "searched", "market_checked", "supplier_contacted", "exported"]);
const txt = (v, n) => String(v ?? "").replace(/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const num = (v, lo = 0, hi = 1e9) => { const n = +v; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 0; };
const https = (u) => { try { const x = new URL(String(u ?? "")); return x.protocol === "https:" ? x.toString().slice(0, 500) : ""; } catch { return ""; } };
const SRC = new Set(["aliexpress", "manual", "affiliate", "supplier"]), VERD = new Set(["", "q", "n", "r"]);

/* لقطة المنتج المحفوظ: قائمة بيضاء (أي حقل آخر يسقط) */
export function cleanSaved(d = {}) {
  return {
    pid: txt(d.pid, 40).replace(/\D/g, ""), img: https(d.img), url: https(d.url), cat: txt(d.cat, 60), currency: ["USD", "EUR", "AED", "DZD"].includes(d.currency) ? d.currency : "USD",
    price: num(d.price, 0, 1e7), orig: num(d.orig, 0, 1e7), weight_g: Math.round(num(d.weight_g, 0, 1e6)), w_src: ["title", "cat", "unknown", "entered"].includes(d.w_src) ? d.w_src : "unknown",
    sell: num(d.sell, 0, 1e8), market_avg3: Math.round(num(d.market_avg3, 0, 1e8)), market_status: ["ok", "few", "none", "blocked", "error", "entered", ""].includes(d.market_status) ? d.market_status : "",
    landed: Math.round(num(d.landed, 0, 1e8)), net: Math.round(num(d.net, -1e8, 1e8)), margin: Math.round(num(d.margin, -1000, 1000) * 10) / 10, verdict: VERD.has(d.verdict) ? d.verdict : "",
    source: SRC.has(d.source) ? d.source : "manual", rating: Math.round(num(d.rating, 0, 5) * 100) / 100, volume: Math.round(num(d.volume, 0, 1e9)),
  };
}
const pubSaved = (r) => { let d = {}; try { d = JSON.parse(r.data || "{}"); } catch { /* فارغ */ } return { id: r.id, ref: r.ref, title: r.title, note: r.note, data: d, created_at: r.created_at, updated_at: r.updated_at }; };

export const scoutWs = {
  id: "scout-ws",
  async routes(r, ctx) {
    const db = ctx.db;
    r.get("/v1/scout/saved", { scope: "sourcing:read", summary: "منتجاتي المحفوظة للمقارنة (لهذا التاجر فقط، الأحدث أولاً)" }, async (req) => {
      const rows = await db.all("SELECT * FROM sc_saved WHERE tenant_id=? ORDER BY updated_at DESC, id DESC LIMIT ?", req.tenant.id, MAX_SAVED);
      return ok({ items: rows.map(pubSaved), count: rows.length, max: MAX_SAVED });
    });
    r.put("/v1/scout/saved", { scope: "sourcing:write", limit: { key: "scsave", max: 120, win: 3600 }, summary: "حفظ/تحديث منتج {ref,title,data,note}؛ ref فريد لكل تاجر (إعادة الحفظ تحدّثه)" }, async (req) => {
      const b = req.json() ?? {}, ref = txt(b.ref, 80), title = txt(b.title, 200);
      if (!ref || !title) throw new HttpError(400, "validation_error", "المرجع والاسم مطلوبان");
      const data = JSON.stringify(cleanSaved(b.data ?? {})); if (data.length > MAX_DATA) throw new HttpError(400, "validation_error", "بيانات كبيرة");
      if (req.mode !== "live") return ok({ ok: true, sandbox: true });
      const ex = await db.one("SELECT id FROM sc_saved WHERE tenant_id=? AND ref=?", req.tenant.id, ref), now = ctx.nowS();
      if (!ex) { const n = (await db.one("SELECT COUNT(*) n FROM sc_saved WHERE tenant_id=?", req.tenant.id)).n; if (n >= MAX_SAVED) throw new HttpError(409, "saved_limit", "بلغت الحد الأقصى للمحفوظات (" + MAX_SAVED + ")"); }
      await db.run("INSERT INTO sc_saved (tenant_id,ref,title,data,note,created_at,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(tenant_id,ref) DO UPDATE SET title=excluded.title,data=excluded.data,note=excluded.note,updated_at=excluded.updated_at",
        req.tenant.id, ref, title, data, txt(b.note, 500), now, now);
      const row = await db.one("SELECT * FROM sc_saved WHERE tenant_id=? AND ref=?", req.tenant.id, ref);
      return ok({ ok: true, item: pubSaved(row), created: !ex });
    });
    r.delete("/v1/scout/saved/:id", { scope: "sourcing:write", summary: "حذف منتج محفوظ (يخص هذا التاجر فقط)" }, async (req) => {
      if (req.mode !== "live") return ok({ ok: true, sandbox: true });
      const x = await db.run("DELETE FROM sc_saved WHERE id=? AND tenant_id=?", +req.params.id, req.tenant.id);
      if (!x.changes) throw new HttpError(404, "not_found", "غير موجود"); return ok({ ok: true });
    });
    r.get("/v1/scout/activity", { scope: "sourcing:read", summary: "سجل نشاطي في الأداة (الأحدث أولاً، ?limit≤100)" }, async (req) => {
      const lim = Math.min(100, Math.max(1, Math.round(+req.query.limit) || 50));
      const rows = await db.all("SELECT id,kind,ref,data,created_at FROM sc_activity WHERE tenant_id=? ORDER BY created_at DESC, id DESC LIMIT ?", req.tenant.id, lim);
      return ok({ events: rows.map((x) => { let d = {}; try { d = JSON.parse(x.data || "{}"); } catch { /* فارغ */ } return { id: x.id, kind: x.kind, ref: x.ref, data: d, at: x.created_at }; }) });
    });
    r.post("/v1/scout/activity", { scope: "sourcing:write", limit: { key: "scact", max: 300, win: 3600 }, summary: "تسجيل حدث في سجلي {kind, ref?, data?}؛ الأنواع محصورة" }, async (req) => {
      const b = req.json() ?? {}, kind = String(b.kind ?? ""); if (!KINDS.has(kind)) throw new HttpError(400, "validation_error", "نوع حدث غير مدعوم");
      if (req.mode !== "live") return ok({ ok: true, sandbox: true });
      const d = {}; for (const [k, v] of Object.entries(b.data && typeof b.data === "object" ? b.data : {}).slice(0, 8)) d[txt(k, 30)] = typeof v === "number" ? num(v, -1e9, 1e9) : txt(v, 160);
      await db.run("INSERT INTO sc_activity (tenant_id,kind,ref,data,created_at) VALUES (?,?,?,?,?)", req.tenant.id, kind, txt(b.ref, 80), JSON.stringify(d), ctx.nowS());
      await db.run("DELETE FROM sc_activity WHERE tenant_id=? AND id NOT IN (SELECT id FROM sc_activity WHERE tenant_id=? ORDER BY created_at DESC, id DESC LIMIT 500)", req.tenant.id, req.tenant.id);
      return ok({ ok: true });
    });
  },
};
