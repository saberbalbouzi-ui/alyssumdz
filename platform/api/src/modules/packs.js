import { HttpError, ok } from "../core.js";
import { safeHttpsUrl } from "../util.js";

/**
 * Product Packs — حزم دراسات تجارية مدفوعة تبيعها SABYOR للتاجر (جداول pk_*، انظر migrations/0005_product_packs.sql).
 * الدراسة بحث موثّق عن منتج واحد؛ الحزمة مجموعة دراسات مستقلة بسعر واحد. ليست باقة منتجات للبيع ولا شراء مخزون ولا ضمان ربح.
 * الصدق: لكل قسم من الدراسة وسم confirmed|estimated|unavailable؛ unavailable ⇒ تُفرَّغ قيمه في الخادم (لا اختلاق)؛ الربح بلا افتراضات مكتوبة مرفوض.
 * الإصدارات: نسخ الدراسات والحزم مجمّدة؛ الشراء يثبّت نسخة الحزمة؛ الترقية فقط بقرار free_update عند النشر وتُسجَّل في pk_entitlement_log.
 * الأمان: القوائم لا تحوي أسماء المنتجات ولا مصادرها ولا أسعارها؛ المحتوى الكامل لمن اشترى فقط (نسخته المثبّتة)؛ الإدارة /admin/packs/* بـ ADMIN_TOKEN فقط.
 * المال: لا يُلمس هنا مباشرة — الخصم من available لصالح platform_fees عبر خدمة ctx.wallet.packBuy (دفتر القيد المزدوج، مرجع فريد لكل تاجر+حزمة)؛ الاسترداد مؤجَّل.
 */
const txt = (v, n) => String(v ?? "").replace(/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const https = (u) => (u && safeHttpsUrl(String(u)) ? String(u) : "");
const nn = (v) => { const n = +v; return Number.isFinite(n) && n > 0 ? n : 0; };
const int = (v) => Math.round(nn(v));
const lvl = (v) => (["high", "medium", "low"].includes(v) ? v : "unknown");
export const SECTIONS = ["buy", "shipping", "landed", "market", "sell", "profit", "demand", "competition"];
export const STATUSES = ["confirmed", "estimated", "unavailable"];
const DAY = 86400, FRESH = 30 * DAY, AGING = 90 * DAY;
export const freshness = (verifiedAt, now) => (!(verifiedAt > 0) ? "unknown" : now - verifiedAt <= FRESH ? "fresh" : now - verifiedAt <= AGING ? "aging" : "stale");
const WORST = { unknown: 3, stale: 2, aging: 1, fresh: 0 };

/** ينقّي دراسة ويطبّق قواعد الصدق. يرمي HttpError(400) عند مخالفة. لا يختلق قيمة: غير المتوفر يُفرَّغ. */
export function cleanStudy(input) {
  const b = input && typeof input === "object" ? input : {};
  const ds = {}; SECTIONS.forEach((s) => { const v = b.data_status && b.data_status[s]; ds[s] = STATUSES.includes(v) ? v : "unavailable"; });
  const sup = (b.source && b.source.supplier) || {};
  const out = {
    name: txt(b.name, 160), category: txt(b.category, 40), summary: txt(b.summary, 600),
    images: (Array.isArray(b.images) ? b.images : []).map(https).filter(Boolean).slice(0, 6),
    specs: (Array.isArray(b.specs) ? b.specs : []).slice(0, 20).map((x) => ({ k: txt(x && x.k, 60), v: txt(x && x.v, 160) })).filter((x) => x.k && x.v),
    source: { market: txt(b.source && b.source.market, 80), url: https(b.source && b.source.url), supplier: { name: txt(sup.name, 120), url: https(sup.url), verified: sup.verified ? 1 : 0, verified_at: int(sup.verified_at), note: txt(sup.note, 300) } },
    data_status: ds,
    buy: {}, shipping: {}, landed: {}, market: {}, sell: {}, profit: {}, demand: {}, competition: {},
    audience: txt(b.audience, 400), marketing_idea: txt(b.marketing_idea, 600),
    risks: { supply: txt(b.risks && b.risks.supply, 400), shipping: txt(b.risks && b.risks.shipping, 400), quality: txt(b.risks && b.risks.quality, 400) },
    confidence: { level: lvl(b.confidence && b.confidence.level), note: txt(b.confidence && b.confidence.note, 300) },
    verified_at: int(b.verified_at),
    scout_ref: b.scout_ref && typeof b.scout_ref === "object" ? { decision: txt(b.scout_ref.decision, 12), status: txt(b.scout_ref.status, 16), confidence: nn(b.scout_ref.confidence), evaluated_at: int(b.scout_ref.evaluated_at), rules: (Array.isArray(b.scout_ref.rules) ? b.scout_ref.rules : []).slice(0, 12).map((r) => ({ id: txt(r && r.id, 24), state: txt(r && r.state, 10) })) } : null
  };
  if (ds.buy !== "unavailable") {
    const x = b.buy || {}; out.buy = { price: nn(x.price), currency: ["USD", "EUR", "AED", "DZD"].includes(x.currency) ? x.currency : "USD", at: int(x.at) };
    if (!(out.buy.price > 0) || !(out.buy.at > 0)) throw new HttpError(400, "buy_incomplete", "سعر الشراء وتاريخ الحصول عليه مطلوبان (أو اجعل القسم غير متوفر)");
  }
  if (ds.shipping !== "unavailable") { const x = b.shipping || {}; out.shipping = { cost_dzd: nn(x.cost_dzd), method: txt(x.method, 80) }; }
  if (ds.landed !== "unavailable") out.landed = { dzd: nn(b.landed && b.landed.dzd) };
  if (ds.market !== "unavailable") out.market = { compare: (Array.isArray(b.market && b.market.compare) ? b.market.compare : []).slice(0, 8).map((c) => ({ source: txt(c && c.source, 80), price_dzd: nn(c && c.price_dzd), url: https(c && c.url), at: int(c && c.at) })).filter((c) => c.source && c.price_dzd > 0) };
  if (ds.sell !== "unavailable") out.sell = { suggested_dzd: nn(b.sell && b.sell.suggested_dzd) };
  if (ds.profit !== "unavailable") {
    const x = b.profit || {}; out.profit = { net_dzd: Number.isFinite(+x.net_dzd) ? Math.round(+x.net_dzd) : 0, margin_pct: Number.isFinite(+x.margin_pct) ? Math.round(+x.margin_pct * 10) / 10 : 0, assumptions: (Array.isArray(x.assumptions) ? x.assumptions : []).map((a) => txt(a, 200)).filter(Boolean).slice(0, 12) };
    if (!out.profit.assumptions.length) throw new HttpError(400, "assumptions_required", "الربح المتوقع يتطلب افتراضات مكتوبة (أو اجعل القسم غير متوفر)");
  }
  if (ds.demand !== "unavailable") out.demand = { level: lvl(b.demand && b.demand.level), note: txt(b.demand && b.demand.note, 400) };
  if (ds.competition !== "unavailable") out.competition = { level: lvl(b.competition && b.competition.level), note: txt(b.competition && b.competition.note, 400) };
  if (!out.name) throw new HttpError(400, "name_required", "اسم المنتج مطلوب");
  return out;
}
/** نواقص «جاهزة للنشر»: اسم + مصدر + سعر شراء مؤكَّد/تقديري + تاريخ تحقق */
export const readiness = (s) => { const m = []; if (!s.name) m.push("name"); if (!s.source || !s.source.market) m.push("source"); if (!s.data_status || s.data_status.buy === "unavailable") m.push("buy"); if (!(s.verified_at > 0)) m.push("verified_at"); return m; };

const parse = (t, d) => { try { return JSON.parse(t); } catch { return d; } };
/** وصف الحزمة قبل الشراء: عدد المنتجات والتصنيفات وما تغطيه الدراسات من أقسام — بلا أسماء ولا مصادر ولا أرقام */
function outline(studies) {
  const o = {}; SECTIONS.forEach((s) => { o[s] = studies.filter((x) => x.data_status && x.data_status[s] && x.data_status[s] !== "unavailable").length; });
  return o;
}
const worstFresh = (studies, now) => studies.map((x) => freshness(x.verified_at, now)).sort((a, b) => WORST[b] - WORST[a])[0] || "unknown";

export const packs = {
  id: "packs",
  async routes(r, ctx) {
    const db = ctx.db, now = () => ctx.nowS();
    const needWallet = () => { if (!ctx.wallet || !ctx.wallet.packBuy) throw new HttpError(503, "wallet_unavailable", "المحفظة غير مفعّلة على الخادم"); return ctx.wallet; };
    const pinned = async (items) => { const out = []; for (const it of items) { const v = await db.one("SELECT study_id,version,title,category,verified_at,body FROM pk_study_versions WHERE study_id=? AND version=?", it.study_id, it.study_version); if (v) out.push({ id: v.study_id, version: v.version, ...parse(v.body, {}), verified_at: v.verified_at }); } return out; };
    const packVersion = (id, v) => db.one("SELECT * FROM pk_pack_versions WHERE pack_id=? AND version=?", id, v);
    /** إسقاط عام للحزمة (القائمة/التفاصيل قبل الشراء): بلا محتوى الدراسات */
    const listing = async (p, pv, own) => {
      const studies = await pinned(parse(pv.items, [])), t = now(), expired = p.valid_until > 0 && p.valid_until < t;
      return { id: p.id, title: pv.title, category: pv.category, description: pv.description, price: pv.price, version: pv.version, count: studies.length, categories: [...new Set(studies.map((s) => s.category).filter(Boolean))],
        outline: outline(studies), freshness: worstFresh(studies, t), verified_at: Math.min(...studies.map((s) => s.verified_at || 0).filter(Boolean), Infinity) === Infinity ? 0 : Math.min(...studies.map((s) => s.verified_at || 0).filter(Boolean)),
        valid_until: p.valid_until || null, expired, reviewed_at: p.reviewed_at || null, updated_at: pv.created_at, owned: !!own, purchased_version: own ? own.version : null, update_available: !!own && own.version < p.version };
    };

    /* ═════════ التاجر ═════════ */
    r.get("/v1/packs/mine", { scope: "packs:read", summary: "مشترياتي: الحزم المشتراة ونسخها وحالة الصلاحية والطراوة (بلا محتوى الدراسات)" }, async (req) => {
      const rows = await db.all("SELECT u.*, p.status pstatus, p.version latest, p.valid_until FROM pk_purchases u JOIN pk_packs p ON p.id=u.pack_id WHERE u.tenant_id=? AND u.status='paid' ORDER BY u.created_at DESC", req.tenant.id), t = now(), out = [];
      for (const u of rows) { const pv = await packVersion(u.pack_id, u.version), studies = await pinned(parse(pv.items, []));
        out.push({ pack_id: u.pack_id, title: pv.title, category: pv.category, version: u.version, latest_version: u.latest, update_available: u.version < u.latest, price_paid: u.price, purchased_at: u.created_at, count: studies.length, freshness: worstFresh(studies, t), expired: u.valid_until > 0 && u.valid_until < t, pack_status: u.pstatus }); }
      return ok({ purchases: out, count: out.length });
    });
    r.get("/v1/packs/mine/:id", { scope: "packs:read", summary: "محتوى الدراسات الكامل لحزمة اشتراها التاجر (نسخته المثبّتة فقط)" }, async (req) => {
      const id = +req.params.id, u = await db.one("SELECT * FROM pk_purchases WHERE tenant_id=? AND pack_id=? AND status='paid'", req.tenant.id, id);
      if (!u) throw new HttpError(403, "not_purchased", "لم تشترِ هذه الحزمة");
      const p = await db.one("SELECT * FROM pk_packs WHERE id=?", id), pv = await packVersion(id, u.version), studies = await pinned(parse(pv.items, [])), t = now(), latest = await packVersion(id, p.version);
      return ok({ pack: { id, title: pv.title, category: pv.category, description: pv.description, version: u.version, latest_version: p.version, update_available: u.version < p.version, update_note: u.version < p.version ? (latest && latest.note) || "" : "", expired: p.valid_until > 0 && p.valid_until < t, valid_until: p.valid_until || null, pack_status: p.status },
        studies: studies.map((s) => ({ ...s, freshness: freshness(s.verified_at, t) })), disclaimer: "دراسة معلومات وتحليل؛ لا تضمن مبيعات ولا أرباحاً. الأرقام تعتمد افتراضاتها المعلنة وتاريخ تحققها." });
    });
    r.get("/v1/packs", { scope: "packs:read", summary: "الحزم المنشورة (وصف وعدد وتصنيفات وما تغطيه الدراسات، بلا أسماء المنتجات ولا مصادرها)" }, async (req) => {
      const ps = await db.all("SELECT * FROM pk_packs WHERE status='published' OR id IN (SELECT pack_id FROM pk_purchases WHERE tenant_id=? AND status='paid') ORDER BY updated_at DESC LIMIT 100", req.tenant.id), t = now(), out = [];
      const mine = new Map((await db.all("SELECT * FROM pk_purchases WHERE tenant_id=? AND status='paid'", req.tenant.id)).map((u) => [u.pack_id, u]));
      for (const p of ps) { const own = mine.get(p.id); if (p.version < 1) continue; if (!own && (p.status !== "published" || (p.valid_until > 0 && p.valid_until < t))) continue; out.push(await listing(p, await packVersion(p.id, p.version), own)); }
      return ok({ packs: out, count: out.length, empty_reason: out.length ? undefined : "no_published_packs" });
    });
    r.get("/v1/packs/:id", { scope: "packs:read", summary: "تفاصيل حزمة قبل الشراء (وصف المحتوى وما تغطيه الدراسات؛ بلا محتوى الدراسات)" }, async (req) => {
      const p = await db.one("SELECT * FROM pk_packs WHERE id=?", +req.params.id), own = p && await db.one("SELECT * FROM pk_purchases WHERE tenant_id=? AND pack_id=? AND status='paid'", req.tenant.id, p.id);
      if (!p || p.version < 1 || (!own && (p.status !== "published" || (p.valid_until > 0 && p.valid_until < now())))) throw new HttpError(404, "pack_not_found", "الحزمة غير موجودة");
      return ok({ pack: await listing(p, await packVersion(p.id, p.version), own) });
    });
    r.post("/v1/packs/:id/buy", { scope: "packs:write", idem: true, limit: { key: "packbuy", max: 20, win: 3600 }, summary: "شراء حزمة من رصيد المحفظة (دج) ← حق وصول لنسختها الحالية" }, async (req) => {
      const tid = req.tenant.id, p = await db.one("SELECT * FROM pk_packs WHERE id=?", +req.params.id);
      if (!p || p.version < 1) throw new HttpError(404, "pack_not_found", "الحزمة غير موجودة");
      const have = await db.one("SELECT * FROM pk_purchases WHERE tenant_id=? AND pack_id=?", tid, p.id), ref = `pack:${tid}:${p.id}`;
      if (have && have.status === "paid") throw new HttpError(409, "already_owned", "اشتريت هذه الحزمة من قبل");
      /* بعد الاسترداد لا يُعاد الشراء آلياً: المرجع نفسه مقيَّد في الدفتر فكان سيُسلَّم المحتوى بلا خصم (لا تسليم بلا دفع) */
      if (have && have.status === "refunded") throw new HttpError(409, "purchase_refunded", "استُردّ ثمن هذه الحزمة؛ تواصل مع الدعم لإعادة الشراء");
      /* إكمال شراء انقطع: صف pending أقدم من 120ث = بدأه التاجر والحزمة منشورة، وقد يكون الدفتر قيّده. يكتمل بنسخته وسعره المثبَّتين وقت البدء
         (لا بسعر/نسخة اليوم) ولو أُوقفت الحزمة بعده؛ مرجع القيد فريد فلا خصم ثانٍ. */
      const recovering = !!have && have.status === "pending";
      if (!recovering && (p.status !== "published" || (p.valid_until > 0 && p.valid_until < now()))) throw new HttpError(409, "pack_unavailable", "الحزمة غير متاحة للشراء الآن");
      if (req.mode !== "live") { const pv0 = await packVersion(p.id, p.version); return ok({ ok: true, sandbox: true, price: pv0.price, version: pv0.version }); }
      const w = needWallet();
      let claim;
      if (recovering) {
        if (now() - have.updated_at < 120) throw new HttpError(409, "purchase_in_progress", "عملية شراء قيد التنفيذ");
        /* استحواذ ذرّي: مُكمِل واحد فقط ينجح بتحديث الطابع من قيمته القديمة؛ الباقون 409 */
        const t = await db.run("UPDATE pk_purchases SET updated_at=? WHERE id=? AND status='pending' AND updated_at=?", now(), have.id, have.updated_at);
        if (!t.changes) throw new HttpError(409, "purchase_in_progress", "عملية شراء قيد التنفيذ");
        claim = { id: have.id, version: have.version, price: have.price };
      } else {
        const pv = await packVersion(p.id, p.version);
        try { const c = await db.run("INSERT INTO pk_purchases (tenant_id,pack_id,version,price,ledger_ref,status,created_at,updated_at) VALUES (?,?,?,?,?,'pending',?,?)", tid, p.id, pv.version, pv.price, ref, now(), now()); claim = { id: c.id, version: pv.version, price: pv.price }; }
        catch (e) { throw new HttpError(409, "purchase_in_progress", "عملية شراء قيد التنفيذ"); }
      }
      const cv = await packVersion(p.id, claim.version);
      try { await w.packBuy(tid, { ref, amount: claim.price, memo: cv.title.slice(0, 80) }); }
      catch (e) { await db.run("DELETE FROM pk_purchases WHERE id=? AND status='pending'", claim.id); throw e; }
      /* الإنهاء شرطي: الصف يصير paid مرة واحدة فقط، فسجل الصلاحيات والحدث لا يتكرران عند تزاحم مُكمِلَين */
      const fin = await db.run("UPDATE pk_purchases SET status='paid', updated_at=? WHERE id=? AND status='pending'", now(), claim.id);
      if (fin.changes) {
        await db.run("INSERT INTO pk_entitlement_log (purchase_id,tenant_id,pack_id,event,from_version,to_version,actor,note,created_at) VALUES (?,?,?,?,?,?,?,?,?)", claim.id, tid, p.id, recovering ? "purchased_recovered" : "purchased", 0, claim.version, "tenant:" + tid, "", now());
        try { await ctx.emit(tid, "packs.purchased", { pack_id: p.id, version: claim.version, price: claim.price }, `pk:buy:${p.id}`); } catch { /* فشل الإشعار لا يُبطل شراءً أُنجز */ }
      }
      return ok({ ok: true, pack_id: p.id, version: claim.version, price: claim.price }, 201);
    });

    /* ═════════ إدارة SABYOR (ADMIN_TOKEN) ═════════ */
    const audit = (req, a, d) => ctx.audit(req.actor, "packs." + a, d.id ?? null, d);
    const studyRow = async (id) => { const s = await db.one("SELECT * FROM pk_studies WHERE id=?", id); if (!s) throw new HttpError(404, "study_not_found", "الدراسة غير موجودة"); return s; };
    const studyOut = (s) => ({ id: s.id, title: s.title, category: s.category, status: s.status, version: s.version, verified_at: s.verified_at || null, freshness: freshness(s.verified_at, now()), updated_at: s.updated_at, body: parse(s.body, {}) });
    r.get("/admin/packs/studies", { auth: "admin", summary: "كل الدراسات (?status=draft|ready|retired)" }, async (req) => {
      const st = ["draft", "ready", "retired"].includes(req.query.status) ? req.query.status : null, rows = await db.all(`SELECT * FROM pk_studies ${st ? "WHERE status=?" : ""} ORDER BY updated_at DESC LIMIT 300`, ...(st ? [st] : []));
      return ok({ studies: rows.map((s) => ({ ...studyOut(s), body: undefined, missing: readiness({ ...parse(s.body, {}), verified_at: s.verified_at }) })), count: rows.length });
    });
    r.get("/admin/packs/studies/:id", { auth: "admin", summary: "دراسة كاملة مع قائمة نسخها" }, async (req) => { const s = await studyRow(+req.params.id); return ok({ study: studyOut(s), versions: await db.all("SELECT version,verified_at,actor,created_at FROM pk_study_versions WHERE study_id=? ORDER BY version DESC", s.id), missing: readiness({ ...parse(s.body, {}), verified_at: s.verified_at }) }); });
    r.post("/admin/packs/studies", { auth: "admin", summary: "إنشاء دراسة (مسودة): المحتوى بحسب cleanStudy" }, async (req) => {
      const b = cleanStudy(req.json()), t = now(), x = await db.run("INSERT INTO pk_studies (title,category,status,version,verified_at,body,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)", b.name, b.category, "draft", 1, b.verified_at, JSON.stringify(b), t, t);
      await db.run("INSERT INTO pk_study_versions (study_id,version,title,category,verified_at,body,actor,created_at) VALUES (?,?,?,?,?,?,?,?)", x.id, 1, b.name, b.category, b.verified_at, JSON.stringify(b), String(req.actor || ""), t);
      await audit(req, "study.create", { id: x.id }); return ok({ ok: true, id: x.id, version: 1 }, 201);
    });
    r.put("/admin/packs/studies/:id", { auth: "admin", summary: "تعديل دراسة: نسخة جديدة مجمّدة إن تغيّر المحتوى (الحزم المنشورة لا تتأثر)" }, async (req) => {
      const s = await studyRow(+req.params.id), b = cleanStudy(req.json()), js = JSON.stringify(b), t = now();
      if (js === s.body) return ok({ ok: true, version: s.version, changed: false });
      const v = s.version + 1;
      await db.run("INSERT INTO pk_study_versions (study_id,version,title,category,verified_at,body,actor,created_at) VALUES (?,?,?,?,?,?,?,?)", s.id, v, b.name, b.category, b.verified_at, js, String(req.actor || ""), t);
      await db.run("UPDATE pk_studies SET title=?,category=?,verified_at=?,body=?,version=?,updated_at=? WHERE id=?", b.name, b.category, b.verified_at, js, v, t, s.id);
      await audit(req, "study.update", { id: s.id, version: v }); return ok({ ok: true, version: v, changed: true });
    });
    r.post("/admin/packs/studies/:id/status", { auth: "admin", summary: "حالة الدراسة: draft|ready|retired (ready تتطلب اسماً ومصدراً وسعر شراء وتاريخ تحقق)" }, async (req) => {
      const s = await studyRow(+req.params.id), st = req.json().status; if (!["draft", "ready", "retired"].includes(st)) throw new HttpError(400, "bad_status", "حالة غير صالحة");
      if (st === "ready") { const m = readiness({ ...parse(s.body, {}), verified_at: s.verified_at }); if (m.length) throw new HttpError(409, "study_incomplete", "الدراسة ناقصة: " + m.join(",")); }
      await db.run("UPDATE pk_studies SET status=?,updated_at=? WHERE id=?", st, now(), s.id); await audit(req, "study.status", { id: s.id, status: st }); return ok({ ok: true });
    });

    const packRow = async (id) => { const p = await db.one("SELECT * FROM pk_packs WHERE id=?", id); if (!p) throw new HttpError(404, "pack_not_found", "الحزمة غير موجودة"); return p; };
    const packAdmin = async (p) => ({ id: p.id, title: p.title, category: p.category, description: p.description, price: p.price, status: p.status, version: p.version, items: parse(p.draft_items, []), valid_until: p.valid_until || null, reviewed_at: p.reviewed_at || null, created_at: p.created_at, updated_at: p.updated_at, sold: (await db.one("SELECT COUNT(*) n FROM pk_purchases WHERE pack_id=? AND status='paid'", p.id)).n });
    const cleanItems = (v) => { const a = (Array.isArray(v) ? v : []).map((x) => Math.round(+(x && typeof x === "object" ? x.study_id : x))).filter((n) => n > 0); return [...new Set(a)].slice(0, 20); };
    r.get("/admin/packs", { auth: "admin", summary: "كل الحزم" }, async () => { const ps = await db.all("SELECT * FROM pk_packs ORDER BY updated_at DESC LIMIT 200"); return ok({ packs: await Promise.all(ps.map(packAdmin)), count: ps.length }); });
    r.post("/admin/packs", { auth: "admin", summary: "إنشاء حزمة (مسودة): { title, category, description, price, items:[study_id], valid_until }" }, async (req) => {
      const b = req.json(), title = txt(b.title, 120); if (!title) throw new HttpError(400, "title_required", "اسم الحزمة مطلوب");
      const t = now(), x = await db.run("INSERT INTO pk_packs (title,category,description,price,status,version,draft_items,valid_until,reviewed_at,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", title, txt(b.category, 40), txt(b.description, 1200), int(b.price), "draft", 0, JSON.stringify(cleanItems(b.items)), int(b.valid_until), 0, String(req.actor || ""), t, t);
      await audit(req, "pack.create", { id: x.id }); return ok({ ok: true, id: x.id }, 201);
    });
    r.get("/admin/packs/:id", { auth: "admin", summary: "حزمة مع نسخها ومشتريها" }, async (req) => { const p = await packRow(+req.params.id); return ok({ pack: await packAdmin(p), versions: await db.all("SELECT version,title,price,note,free_update,actor,created_at FROM pk_pack_versions WHERE pack_id=? ORDER BY version DESC", p.id) }); });
    r.put("/admin/packs/:id", { auth: "admin", summary: "تعديل المسودة: الحقول المرسَلة فقط؛ لا يغيّر النسخة المنشورة حتى النشر" }, async (req) => {
      const p = await packRow(+req.params.id), b = req.json(), n = { title: "title" in b ? txt(b.title, 120) : p.title, category: "category" in b ? txt(b.category, 40) : p.category, description: "description" in b ? txt(b.description, 1200) : p.description, price: "price" in b ? int(b.price) : p.price, items: "items" in b ? JSON.stringify(cleanItems(b.items)) : p.draft_items, valid_until: "valid_until" in b ? int(b.valid_until) : p.valid_until, reviewed_at: "reviewed_at" in b ? int(b.reviewed_at) : p.reviewed_at };
      if (!n.title) throw new HttpError(400, "title_required", "اسم الحزمة مطلوب");
      await db.run("UPDATE pk_packs SET title=?,category=?,description=?,price=?,draft_items=?,valid_until=?,reviewed_at=?,updated_at=? WHERE id=?", n.title, n.category, n.description, n.price, n.items, n.valid_until, n.reviewed_at, now(), p.id); await audit(req, "pack.update", { id: p.id }); return ok({ ok: true });
    });
    /** يبني نسخة حزمة من المسودة بتجميد نسخ الدراسات الحالية؛ أخطاء التحقق تُعاد كما هي للمعاينة والنشر معاً */
    const freeze = async (p) => {
      const ids = parse(p.draft_items, []); if (!ids.length) throw new HttpError(409, "pack_empty", "أضف دراسة واحدة على الأقل");
      if (!(p.price >= 100 && p.price <= 1_000_000)) throw new HttpError(409, "bad_price", "السعر يجب أن يكون بين 100 و1,000,000 دج");
      if (String(p.description).length < 10) throw new HttpError(409, "description_required", "وصف المحتوى مطلوب (10 أحرف على الأقل)");
      const items = []; for (const id of ids) { const s = await db.one("SELECT * FROM pk_studies WHERE id=?", id); if (!s) throw new HttpError(409, "study_missing", "دراسة غير موجودة: " + id); if (s.status !== "ready") throw new HttpError(409, "study_not_ready", "الدراسة " + id + " ليست جاهزة"); items.push({ study_id: s.id, study_version: s.version }); }
      return items;
    };
    r.post("/admin/packs/:id/publish", { auth: "admin", summary: "نشر نسخة جديدة مجمّدة: { note, free_update } — free_update=1 يرقّي المشترين الحاليين مع تسجيل" }, async (req) => {
      const p = await packRow(+req.params.id), b = req.json(); if (p.status === "retired") throw new HttpError(409, "pack_retired", "الحزمة مسحوبة");
      const items = await freeze(p), v = p.version + 1, t = now(), fu = b.free_update ? 1 : 0;
      await db.run("INSERT INTO pk_pack_versions (pack_id,version,title,category,description,price,items,note,free_update,actor,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", p.id, v, p.title, p.category, p.description, p.price, JSON.stringify(items), txt(b.note, 400), fu, String(req.actor || ""), t);
      await db.run("UPDATE pk_packs SET version=?, status='published', reviewed_at=?, updated_at=? WHERE id=?", v, t, t, p.id);
      let upgraded = 0;
      if (fu && p.version > 0) { const ows = await db.all("SELECT * FROM pk_purchases WHERE pack_id=? AND status='paid' AND version<?", p.id, v); for (const u of ows) { await db.run("UPDATE pk_purchases SET version=?, updated_at=? WHERE id=?", v, t, u.id); await db.run("INSERT INTO pk_entitlement_log (purchase_id,tenant_id,pack_id,event,from_version,to_version,actor,note,created_at) VALUES (?,?,?,?,?,?,?,?,?)", u.id, u.tenant_id, p.id, "upgraded", u.version, v, String(req.actor || ""), txt(b.note, 400), t); upgraded++; } }
      await audit(req, "pack.publish", { id: p.id, version: v, free_update: fu, upgraded }); return ok({ ok: true, version: v, upgraded }, 201);
    });
    const move = (name, from, to) => r.post(`/admin/packs/:id/${name}`, { auth: "admin", summary: `${name}: ${from.join("|")} ← ${to}` }, async (req) => {
      const p = await packRow(+req.params.id); if (!from.includes(p.status)) throw new HttpError(409, "bad_state", `لا يمكن ${name} من حالة ${p.status}`);
      await db.run("UPDATE pk_packs SET status=?, updated_at=? WHERE id=?", to, now(), p.id); await audit(req, "pack." + name, { id: p.id }); return ok({ ok: true, status: to });
    });
    move("pause", ["published"], "paused"); move("resume", ["paused"], "published"); move("retire", ["draft", "published", "paused"], "retired");
    r.get("/admin/packs/:id/preview", { auth: "admin", summary: "معاينة كما يراها التاجر: ?mode=listing (قبل الشراء) | content (بعد الشراء) للمسودة الحالية دون نشر" }, async (req) => {
      const p = await packRow(+req.params.id), items = await freeze(p), studies = await pinned(items), t = now();
      const pv = { title: p.title, category: p.category, description: p.description, price: p.price, version: p.version + 1, items: JSON.stringify(items), created_at: t };
      const l = await listing({ ...p, version: p.version + 1 }, pv, null);
      return ok({ listing: l, content: req.query.mode === "content" ? { studies: studies.map((s) => ({ ...s, freshness: freshness(s.verified_at, t) })) } : undefined, draft: true });
    });
    /* استرداد/تحرير شراء (إدارة): paid ← يُعاكَس القيد ويُسحب الوصول؛ pending قيَّده الدفتر ← يُعاكَس كذلك؛ pending لم يُقيَّد ← يُحرَّر الصف فقط (لا نرد مالاً لم يُؤخذ). idempotent: القيد المعاكس مرجعه فريد. */
    r.post("/admin/packs/:id/refund", { auth: "admin", summary: "استرداد شراء حزمة لتاجر: { tenant_id, reason } — يعاكس قيد الدفتر ويسحب الوصول؛ الصف المعلّق بلا قيد يُحرَّر دون مال" }, async (req) => {
      const p = await packRow(+req.params.id), b = req.json(), tid = +b.tenant_id; if (!(tid > 0)) throw new HttpError(400, "tenant_required", "tenant_id مطلوب");
      const u = await db.one("SELECT * FROM pk_purchases WHERE tenant_id=? AND pack_id=?", tid, p.id); if (!u) throw new HttpError(404, "purchase_not_found", "لا شراء لهذا التاجر");
      if (u.status === "refunded") throw new HttpError(409, "already_refunded", "استُردّ مسبقاً");
      const w = needWallet(), ref = `pack:${tid}:${p.id}`, charged = await w.hasRef(tid, ref);
      if (!charged && u.status === "paid") throw new HttpError(409, "ledger_missing", "شراء مدفوع بلا قيد في الدفتر — يلزم فحص يدوي");
      if (!charged) { await db.run("DELETE FROM pk_purchases WHERE id=? AND status='pending'", u.id); await audit(req, "release", { id: p.id, tenant_id: tid }); return ok({ ok: true, refunded: false, released: true, amount: 0 }); }
      await w.packRefund(tid, { ref: `packrefund:${tid}:${p.id}`, amount: u.price, memo: ("استرداد: " + txt(b.reason, 60)).slice(0, 80) });
      const m = await db.run("UPDATE pk_purchases SET status='refunded', updated_at=? WHERE id=? AND status IN ('paid','pending')", now(), u.id);
      if (m.changes) await db.run("INSERT INTO pk_entitlement_log (purchase_id,tenant_id,pack_id,event,from_version,to_version,actor,note,created_at) VALUES (?,?,?,?,?,?,?,?,?)", u.id, tid, p.id, "refunded", u.version, 0, String(req.actor || "admin").slice(0, 80), txt(b.reason, 200), now());
      await audit(req, "refund", { id: p.id, tenant_id: tid, amount: u.price });
      return ok({ ok: true, refunded: true, released: false, amount: u.price });
    });
    r.get("/admin/packs/:id/purchases", { auth: "admin", summary: "من اشترى الحزمة ونسخته وسجل الترقيات" }, async (req) => {
      const p = await packRow(+req.params.id); return ok({ purchases: await db.all("SELECT id,tenant_id,version,price,status,created_at FROM pk_purchases WHERE pack_id=? ORDER BY created_at DESC LIMIT 500", p.id), log: await db.all("SELECT purchase_id,tenant_id,event,from_version,to_version,actor,note,created_at FROM pk_entitlement_log WHERE pack_id=? ORDER BY id DESC LIMIT 500", p.id) });
    });
  }
};
