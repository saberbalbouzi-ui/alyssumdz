import { HttpError, ok } from "../core.js";
import { safeHttpsUrl } from "../util.js";

/**
 * Product Scout — عروض Affiliate وعروض الموردين (واجهة التاجر، قراءة وتتبّع فقط). جداول sd_* (انظر migrations/0004_scout_deals.sql).
 * فصل تام: aff = برامج Affiliate الخارجية (SABYOR تربح عمولة إحالة) · sup = موردون باتفاق مباشر. لكل نوع جداول ومسارات وإسقاط عام منفصل.
 * قاعدة الصدق: لا يُعرض شيء للتاجر إلا بعد اعتماد يدوي صريح من المالك: aff.verified=1 وstatus='active' ، sup.agreement='approved'.
 * الحقول الداخلية (program_ref، commission_*، note_internal، terms_internal، agreement_ref) لا تدخل أي استجابة (إسقاط بقائمة بيضاء).
 * إدارة العروض والشراكات والعمولات (الكتابة من المالك) مؤجَّلة لمرحلة الواجهة الداخلية؛ هنا فقط ما يحتاجه التاجر.
 * لا روابط إحالة وهمية: الرابط يُعرض كما خُزّن (https فقط) ولا يُنشأ هنا.
 */
const lim = (v, d, hi) => Math.min(hi, Math.max(1, Math.round(+v) || d));
const txt = (v, n) => String(v ?? "").replace(/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const https = (u) => (u && safeHttpsUrl(String(u)) ? String(u) : "");

/* الإسقاط العام (قائمة بيضاء): أي عمود جديد لا يظهر للتاجر ما لم يُضَف هنا عمداً */
export const pubAff = (r) => ({ kind: "affiliate", id: r.id, title: r.title, img: https(r.img), link: https(r.url), cat: r.cat, price: r.price, currency: r.currency, weight_g: r.weight_g, weight_src: r.weight_src, market_price: r.market_price || null, program: r.program, updated_at: r.source_at || r.updated_at, disclosure: true });
export const pubOffer = (o) => ({ id: o.id, title: o.title, img: https(o.img), cat: o.cat, price_special: o.price_special, price_regular: o.price_regular || null, weight_g: o.weight_g, min_qty: o.min_qty, stock: o.stock, regions: o.regions, payment_terms: o.payment_terms, lead_days: o.lead_days, discount_note: o.discount_note, updated_at: o.updated_at });
export const pubSupplier = (s, offers) => ({ kind: "supplier", id: s.id, name: s.name, about: s.about, city: s.city, regions: s.regions, contact_public: s.contact_public, verified_at: s.verified_at, offers: offers.map(pubOffer) });

export const scoutDeals = {
  id: "scout-deals",
  async routes(r, ctx) {
    const db = ctx.db;
    r.get("/v1/deals/affiliate", { scope: "sourcing:read", summary: "عروض Affiliate المعتمدة (verified + active فقط) بإسقاط عام بلا حقول داخلية؛ ?cat= و?limit≤100" }, async (req) => {
      const cat = txt(req.query.cat, 40), n = lim(req.query.limit, 50, 100);
      const rows = await db.all(`SELECT * FROM sd_aff_items WHERE verified=1 AND status='active'${cat ? " AND cat=?" : ""} ORDER BY updated_at DESC LIMIT ?`, ...(cat ? [cat, n] : [n]));
      const items = rows.filter((x) => https(x.url)).map(pubAff); /* عرض بلا رابط https صالح لا قيمة له: لا يُعرض */
      return ok({ items, count: items.length, empty_reason: items.length ? null : "no_approved_programs" });
    });
    r.post("/v1/deals/affiliate/:id/click", { scope: "sourcing:write", limit: { key: "sdclick", max: 120, win: 3600 }, summary: "يسجّل نقرة التاجر على عرض Affiliate معتمد ويعيد رابط الإحالة المخزَّن (لا يُنشئ رابطاً)" }, async (req) => {
      const it = await db.one("SELECT * FROM sd_aff_items WHERE id=? AND verified=1 AND status='active'", +req.params.id);
      if (!it || !https(it.url)) throw new HttpError(404, "not_found", "العرض غير متاح");
      if (req.mode === "live") await db.run("INSERT INTO sd_aff_clicks (item_id,tenant_id,at) VALUES (?,?,?)", it.id, req.tenant.id, ctx.nowS());
      return ok({ ok: true, link: https(it.url), sandbox: req.mode !== "live" || undefined });
    });
    r.get("/v1/deals/suppliers", { scope: "sourcing:read", summary: "الموردون المعتمدون (agreement=approved فقط) مع عروضهم النشطة بإسقاط عام؛ ?cat= و?limit≤50" }, async (req) => {
      const cat = txt(req.query.cat, 40), n = lim(req.query.limit, 30, 50);
      const sups = await db.all("SELECT * FROM sd_suppliers WHERE agreement='approved' ORDER BY verified_at DESC LIMIT ?", n), out = [];
      for (const s of sups) {
        const offers = await db.all(`SELECT * FROM sd_sup_offers WHERE supplier_id=? AND status='active'${cat ? " AND cat=?" : ""} ORDER BY updated_at DESC LIMIT 100`, ...(cat ? [s.id, cat] : [s.id]));
        if (offers.length || !cat) out.push(pubSupplier(s, offers));
      }
      return ok({ suppliers: out, count: out.length, empty_reason: out.length ? null : "no_approved_suppliers" });
    });
    r.post("/v1/deals/suppliers/:id/lead", { scope: "sourcing:write", limit: { key: "sdlead", max: 20, win: 3600 }, summary: "طلب تواصل/عرض سعر من مورد معتمد { offer_id?, message≤500 }؛ لا يُرسل للمورد هنا، يُسجَّل للمتابعة" }, async (req) => {
      const s = await db.one("SELECT id FROM sd_suppliers WHERE id=? AND agreement='approved'", +req.params.id); if (!s) throw new HttpError(404, "not_found", "المورد غير متاح");
      const b = req.json() ?? {}, offerId = b.offer_id == null ? null : Math.round(+b.offer_id);
      if (offerId != null && !(await db.one("SELECT id FROM sd_sup_offers WHERE id=? AND supplier_id=? AND status='active'", offerId, s.id))) throw new HttpError(422, "invalid_offer", "العرض غير تابع لهذا المورد أو غير نشط");
      if (req.mode !== "live") return ok({ ok: true, sandbox: true });
      const x = await db.run("INSERT INTO sd_sup_leads (supplier_id,offer_id,tenant_id,message,status,created_at) VALUES (?,?,?,?, 'new', ?)", s.id, offerId, req.tenant.id, txt(b.message, 500), ctx.nowS());
      return ok({ ok: true, id: x.id || null });
    });
  },
};
