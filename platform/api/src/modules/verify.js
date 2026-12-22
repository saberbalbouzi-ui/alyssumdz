import { DB, HttpError, ok, paginate, clampLimit } from "../core.js";
import { hmacHex, randHex, safeEq } from "../util.js";

/**
 * SABYOR Verify × SABYOR Apps — محوّل الدفع (Payment Gateway Adapter) ومنح الاستحقاقات.
 *
 * يُحصّل المستأجر (عميل SABYOR) مستحقات المنصة عبر خدمة SABYOR Verify (التحقق الآلي من تحويل BaridiMob): باقات Product Scout، أرصدة المسح، اشتراك، وشحن المحفظة.
 * هذه الوحدة لا تعرف شيئاً عن البريد أو المطابقة: تُنشئ طلب دفع في Verify عبر API (Idempotency-Key = معرّف الطلب)، وتستقبل الحالة بـWebhook موقَّع
 * وباستعلام احتياطي دوري، ثم تمنح الاستحقاق مرة واحدة فقط.
 *
 * فصل الحالتين (قرار معماري): «حالة الدفع» (PAYMENT_*، TRANSFER_CONFIRMED) منفصلة عن «تنفيذ الاستحقاق» (ENTITLEMENT_*) وكل انتقال مسجَّل في pv_fin_log (غير قابل للتعديل).
 * TRANSFER_CONFIRMED هو الأساس: لا ينتظر المنح إشعار ECCP (SETTLEMENT_VERIFIED) ولا ظهور الرصيد.
 * الأمان: السعر والمنح من كتالوج الخادم؛ المستأجر يُشتق من الطلب المحفوظ لا من حمولة الـWebhook؛ المبلغ والعملة ومعرّف دفع Verify يجب أن تطابق الطلب؛
 * مستويات الإثبات المقبولة للمنح التلقائي قابلة للضبط (افتراضياً: transfer_email فقط؛ إيصال CCP المقروء يحتاج موافقة الإدارة).
 * الأموال: شحن المحفظة عبر ctx.wallet.topup (قيد مزدوج ext_deposits ← available، مرجع فريد `pv:<order>`)؛ لا محفظة موازية.
 */
export const STATES = ["PAYMENT_CREATED", "PAYMENT_PENDING", "TRANSFER_CONFIRMED", "ENTITLEMENT_PROCESSING", "ENTITLEMENT_GRANTED", "PAYMENT_REJECTED", "PAYMENT_EXPIRED", "ENTITLEMENT_FAILED"];
export const isVerifyPlan = (p) => /^verify/.test(String(p ?? ""));
export const KINDS = ["wallet_topup", "scout_credits", "scout_pack", "subscription"];
const MAX_ATTEMPTS = 10, LEASE_S = 300, POLL_AFTER_S = 120, TOL_S = 300;
const backoff = (n) => Math.min(3600, 30 * 2 ** Math.min(n, 7));

/** تحقق نقي من عنصر الكتالوج. السعر بالدينار صحيح، والمنح حسب النوع. */
export function validateItem(b) {
  const errors = {}, id = String(b.id ?? "").toLowerCase(); if (!/^[a-z0-9][a-z0-9_-]{2,39}$/.test(id)) errors.id = "3–40 حرفاً لاتينياً/أرقاماً/_/-";
  const title = String(b.title ?? "").replace(/[<>]/g, "").trim(); if (title.length < 2 || title.length > 80) errors.title = "العنوان 2–80 حرفاً";
  const kind = String(b.kind ?? ""); if (!KINDS.includes(kind)) errors.kind = KINDS.join("|");
  const price = Math.round(+b.price); if (!Number.isSafeInteger(price) || price < 100 || price > 5_000_000) errors.price = "السعر بالدينار بين 100 و5,000,000";
  const g = b.grants && typeof b.grants === "object" ? b.grants : {}, grants = {}, num = (k, lo, hi) => { const n = Math.round(+g[k]); if (!Number.isSafeInteger(n) || n < lo || n > hi) errors["grants." + k] = `${k}: ${lo}–${hi}`; else grants[k] = n; };
  if (kind === "wallet_topup") num("wallet_dzd", 100, 5_000_000);
  else if (kind === "scout_credits" || kind === "scout_pack") { num("credits", 1, 1_000_000); if (g.valid_days != null) num("valid_days", 1, 3650); }
  else if (kind === "subscription") { num("days", 1, 3650); grants.plan = String(g.plan ?? "scout").replace(/[^a-z0-9_-]/g, "").slice(0, 30) || "scout";
    if (grants.plan.startsWith("verify")) { num("ops_limit", 0, 10_000_000); grants.ccp = g.ccp ? 1 : 0; grants.sms_layer = g.sms_layer ? 1 : 0; } }      // باقات SABYOR Verify تحمل حدودها وميزاتها (تُرسل إلى الخدمة عند الدخول/المزامنة)
  return { errors, value: { id, title, kind, price, grants, active: b.active === false || b.active === 0 ? 0 : 1 } };
}
export async function verifySignature(secret, header, raw, nowS, tol = TOL_S) {
  const m = /^t=(\d{9,12}),v1=([0-9a-f]{64})$/.exec(String(header ?? "")); if (!secret || !m || Math.abs(nowS - +m[1]) > tol) return false;
  return safeEq(await hmacHex(secret, m[1] + "." + raw), m[2]);
}

export const verify = {
  id: "verify",
  routes(r, ctx) {
    const { db } = ctx, cfg = () => ctx.config ?? {}, accepted = () => String(cfg().VERIFY_ACCEPT_LEVELS || "transfer_email").split(",").map((x) => x.trim()).filter(Boolean);
    const configured = () => !!(cfg().VERIFY_API_URL && cfg().VERIFY_API_KEY && cfg().VERIFY_WEBHOOK_SECRET);
    const need = () => { if (!configured()) throw new HttpError(503, "verify_unavailable", "خدمة الدفع غير مضبوطة على الخادم"); if (!ctx.vault) throw new HttpError(503, "vault_unavailable", "تخزين الأسرار غير مضبوط في الخادم"); };
    const fin = (tid, orderId, event, amount, detail = null) => db.run("INSERT INTO pv_fin_log (at,tenant_id,order_id,event,amount,detail) VALUES (?,?,?,?,?,?)", ctx.nowS(), tid, orderId, event, amount ?? null, detail == null ? null : JSON.stringify(detail).slice(0, 600));
    const pub = (o) => ({ id: o.id, item_id: o.item_id, title: o.title, kind: o.kind, amount: o.amount, currency: "DZD", state: o.state, proof_level: o.proof_level, note: o.note, created_at: o.created_at, confirmed_at: o.confirmed_at, granted_at: o.granted_at });
    const aadOf = (id) => `pv:${id}:url`;

    /* ───────── عميل Verify (HTTP) ───────── */
    async function vcall(method, path, body = null, idem = null) {
      const base = String(cfg().VERIFY_API_URL).replace(/\/+$/, ""); if (!/^https:\/\//.test(base)) throw new HttpError(503, "verify_unavailable", "VERIFY_API_URL يجب أن يكون https");
      const ctl = typeof AbortController !== "undefined" ? new AbortController() : null, timer = ctl ? setTimeout(() => ctl.abort(), 8000) : null;
      try {
        const res = await ctx.fetchFn(base + path, { method, headers: { authorization: "Bearer " + cfg().VERIFY_API_KEY, "content-type": "application/json", ...(idem ? { "idempotency-key": idem } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: ctl?.signal, redirect: "manual" });
        const text = await res.text(); let j = null; try { j = JSON.parse(text); } catch { /* غير JSON */ } return { status: res.status, json: j };
      } catch (e) { return { status: 0, json: null, error: String(e?.message ?? e).slice(0, 80) }; } finally { if (timer) clearTimeout(timer); }
    }
    /** ينشئ طلب الدفع في Verify إن لم يُنشأ بعد (آمن للتكرار: نفس Idempotency-Key). يحفظ الرابط مشفّراً. */
    async function ensureRemote(o) {
      if (o.verify_id) return o; const t = await db.val("SELECT name FROM pf_tenants WHERE id=?", o.tenant_id);
      const methods = String(cfg().VERIFY_METHODS || "baridimob").split(",").map((x) => x.trim()).filter((x) => ["baridimob", "ccp"].includes(x));
      const res = await vcall("POST", "/v1/payments", { title: `SABYOR · ${o.title}`.slice(0, 120), buyer_label: o.title.slice(0, 60), category: "digital", amount_dzd: o.amount.toFixed(2), external_ref: o.id, methods: methods.length ? methods : ["baridimob"], metadata: { source: "sabyor-apps", tenant: String(o.tenant_id), item: o.item_id } }, "pv-" + o.id);
      if (res.status !== 201 && res.status !== 200 || !res.json?.id || !res.json?.pay_url) { await db.run("UPDATE pv_orders SET last_error=?, updated_at=? WHERE id=?", `create_${res.status}`, ctx.nowS(), o.id); throw new HttpError(502, "verify_unavailable", "تعذّر إنشاء جلسة الدفع الآن، أعد المحاولة"); }
      const upd = await db.run("UPDATE pv_orders SET verify_id=?, pay_url_enc=?, state='PAYMENT_PENDING', last_error=NULL, updated_at=? WHERE id=? AND verify_id IS NULL AND state='PAYMENT_CREATED'", String(res.json.id), await ctx.vault.encrypt(String(res.json.pay_url), aadOf(o.id)), ctx.nowS(), o.id);
      if (upd.changes) await fin(o.tenant_id, o.id, "payment_pending", o.amount, { verify_id: res.json.id });
      return await db.one("SELECT * FROM pv_orders WHERE id=?", o.id);
    }

    /* ───────── منح الاستحقاق (مرة واحدة، قابل لإعادة المحاولة) ───────── */
    async function grant(orderId, source) {
      const now = ctx.nowS(), claim = await db.run("UPDATE pv_orders SET state='ENTITLEMENT_PROCESSING', processing_at=?, attempts=attempts+1, updated_at=? WHERE id=? AND (state IN ('TRANSFER_CONFIRMED','ENTITLEMENT_FAILED') OR (state='ENTITLEMENT_PROCESSING' AND processing_at<?))", now, now, orderId, now - LEASE_S);
      if (!claim.changes) return { claimed: false };
      const o = await db.one("SELECT * FROM pv_orders WHERE id=?", orderId), g = JSON.parse(o.grants);
      try {
        if (o.kind === "wallet_topup") {
          if (!ctx.wallet?.topup) throw new Error("wallet_unavailable");
          await ctx.wallet.topup(o.tenant_id, { ref: `pv:${o.id}`, amount: g.wallet_dzd, memo: `SABYOR Verify ${o.id}` });        // مرجع فريد: التكرار لا يقيّد مرتين
        } else {
          const days = o.kind === "subscription" ? g.days : g.valid_days ?? null;
          let exp = days ? now + days * 86400 : null;
          if (o.kind === "subscription") { const cur = await db.val("SELECT MAX(expires_at) FROM pv_entitlements WHERE tenant_id=? AND kind='subscription' AND expires_at>?", o.tenant_id, now); if (cur) exp = cur + days * 86400; }       // التجديد يمدّ من نهاية الحالي
          await db.run("INSERT OR IGNORE INTO pv_entitlements (order_id,tenant_id,kind,plan,units_total,units_left,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?)", o.id, o.tenant_id, o.kind, g.plan ?? null, g.credits ?? null, g.credits ?? null, exp, now);
        }
        const done = await db.run("UPDATE pv_orders SET state='ENTITLEMENT_GRANTED', granted_at=?, last_error=NULL, updated_at=? WHERE id=? AND state='ENTITLEMENT_PROCESSING'", ctx.nowS(), ctx.nowS(), o.id);
        if (done.changes) { await fin(o.tenant_id, o.id, "entitlement_granted", o.amount, { kind: o.kind, grants: g, source }); try { await ctx.emit(o.tenant_id, "verify.entitlement_granted", { order_id: o.id, kind: o.kind, item_id: o.item_id }, `pv:granted:${o.id}`); } catch { /* غير حرِج */ } if (o.kind === "subscription" && isVerifyPlan(g.plan)) { try { await syncTenant(o.tenant_id); } catch { /* يُعاد من cron */ } } }
        return { claimed: true, granted: true };
      } catch (e) {
        await db.run("UPDATE pv_orders SET state='ENTITLEMENT_FAILED', last_error=?, updated_at=? WHERE id=? AND state='ENTITLEMENT_PROCESSING'", String(e?.message ?? e).slice(0, 120), ctx.nowS(), o.id);
        await fin(o.tenant_id, o.id, "entitlement_failed", o.amount, { error: String(e?.message ?? e).slice(0, 120), attempt: o.attempts + 0 }); return { claimed: true, granted: false };
      }
    }

    /** يطبّق حالة قادمة من Verify (Webhook أو استعلام) على الطلب المحفوظ. التحقق من الربط والمبلغ أولاً. */
    async function applyRemote(v, source) {
      const ref = String(v.external_ref ?? ""), o = /^pvo_[0-9a-f]{20}$/.test(ref) ? await db.one("SELECT * FROM pv_orders WHERE id=?", ref) : null; if (!o) return { ignored: "unknown_order" };
      if (o.verify_id && String(v.payment_id) !== o.verify_id) { await fin(o.tenant_id, o.id, "rejected_binding", null, { got: String(v.payment_id).slice(0, 40) }); return { ignored: "payment_id_mismatch" }; }
      if (!o.verify_id) { if (!v.payment_id) return { ignored: "no_payment_id" }; await db.run("UPDATE pv_orders SET verify_id=? WHERE id=? AND verify_id IS NULL", String(v.payment_id), o.id); }
      if (+v.amount_minor !== o.amount * 100 || v.currency !== "DZD") { await fin(o.tenant_id, o.id, "mismatch", null, { amount_minor: v.amount_minor, currency: v.currency }); return { ignored: "amount_mismatch" }; }
      const level = v.proof_level ?? null, st = String(v.state ?? "");
      await db.run("UPDATE pv_orders SET proof_level=COALESCE(?,proof_level), updated_at=? WHERE id=?", level, ctx.nowS(), o.id);
      if (st === "TRANSFER_CONFIRMED" || st === "SETTLEMENT_VERIFIED") {
        if (!accepted().includes(level)) { await db.run("UPDATE pv_orders SET note=? WHERE id=? AND state IN ('PAYMENT_PENDING','PAYMENT_CREATED','PAYMENT_EXPIRED')", "awaiting_admin_approval", o.id); await fin(o.tenant_id, o.id, "proof_level_needs_approval", o.amount, { level }); return { held: "proof_level" }; }
        const c = await db.run("UPDATE pv_orders SET state='TRANSFER_CONFIRMED', confirmed_at=COALESCE(confirmed_at,?), note=NULL, updated_at=? WHERE id=? AND state IN ('PAYMENT_CREATED','PAYMENT_PENDING','PAYMENT_EXPIRED')", ctx.nowS(), ctx.nowS(), o.id);
        if (c.changes) await fin(o.tenant_id, o.id, "transfer_confirmed", o.amount, { level, source, verify_state: st });
        if (st === "SETTLEMENT_VERIFIED") await db.run("UPDATE pv_orders SET verify_state='SETTLEMENT_VERIFIED' WHERE id=?", o.id);
        const cur = await db.one("SELECT state FROM pv_orders WHERE id=?", o.id);
        if (["TRANSFER_CONFIRMED", "ENTITLEMENT_FAILED", "ENTITLEMENT_PROCESSING"].includes(cur.state)) return { confirmed: true, ...(await grant(o.id, source)) };
        return { confirmed: true, already: cur.state };
      }
      if (st === "REJECTED") { const c = await db.run("UPDATE pv_orders SET state='PAYMENT_REJECTED', updated_at=? WHERE id=? AND state IN ('PAYMENT_CREATED','PAYMENT_PENDING')", ctx.nowS(), o.id); if (c.changes) await fin(o.tenant_id, o.id, "payment_rejected", o.amount, { source }); return { rejected: !!c.changes }; }
      if (st === "EXPIRED") { const c = await db.run("UPDATE pv_orders SET state='PAYMENT_EXPIRED', updated_at=? WHERE id=? AND state IN ('PAYMENT_CREATED','PAYMENT_PENDING')", ctx.nowS(), o.id); if (c.changes) await fin(o.tenant_id, o.id, "payment_expired", o.amount, { source }); return { expired: !!c.changes }; }
      return { noop: st };
    }
    async function poll(o) {
      if (!o.verify_id) return null; const res = await vcall("GET", `/v1/payments/${encodeURIComponent(o.verify_id)}`); if (res.status !== 200 || !res.json) return null;
      return applyRemote({ payment_id: res.json.id, external_ref: res.json.external_ref, state: res.json.state, proof_level: res.json.proof_level, amount_minor: res.json.amount_minor, currency: res.json.currency ?? "DZD" }, "poll");
    }

    /* ───────── SABYOR Verify كتطبيق رسمي داخل SABYOR Apps ─────────
     * الهوية: حساب المنصة الموحّد (المستأجر) ← تأكيد SSO موقَّع يفتح جلسة في الخدمة (لا تسجيل ولا كلمة مرور منفصلة).
     * الاشتراك والحدود والفوترة: مصدرها المنصة وحدها (باقة verify_* في pv_entitlements المشتراة بالكتالوج المركزي)؛ الخدمة تتلقى «لقطة» موقَّعة ولا تُنشئ اشتراكات. */
    const hasSso = () => !!(cfg().VERIFY_SSO_SECRET && /^https:\/\//.test(String(cfg().VERIFY_PUBLIC_URL || cfg().VERIFY_API_URL || "")));
    const publicUrl = () => String(cfg().VERIFY_PUBLIC_URL || cfg().VERIFY_API_URL || "").replace(/\/+$/, "");
    const b64u = (str) => btoa(unescape(encodeURIComponent(str))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    /** الباقة الجارية للمستأجر (التي تغطي «الآن»)، أو null */
    async function planOf(tid) {
      const now = ctx.nowS();
      for (const e of await db.all("SELECT e.plan, e.expires_at, o.grants FROM pv_entitlements e JOIN pv_orders o ON o.id=e.order_id WHERE e.tenant_id=? AND e.kind='subscription' AND e.plan LIKE 'verify%' AND e.expires_at>? ORDER BY e.expires_at", tid, now)) {
        const g = JSON.parse(e.grants), start = e.expires_at - (g.days ?? 0) * 86400; if (start > now) continue;
        return { id: e.plan, name: (await db.val("SELECT title FROM pv_catalog WHERE kind='subscription' AND grants LIKE ? LIMIT 1", `%"plan":"${e.plan}"%`)) || e.plan, ops_limit: g.ops_limit ?? 0, ccp: g.ccp ? 1 : 0, sms_layer: g.sms_layer ? 1 : 0, period_start: start, period_end: e.expires_at };
      }
      return null;
    }
    async function snapshot(tid) { const t = await db.one("SELECT name,status FROM pf_tenants WHERE id=?", tid); if (!t) return null; return { sub: "t" + tid, name: String(t.name).slice(0, 80), status: t.status === "active" ? "active" : "suspended", as_of: ctx.nowS(), plan: await planOf(tid) }; }
    const snapHash = async (snap) => hmacHex("pv-snap", JSON.stringify([snap.status, snap.name, snap.plan]));
    /** يرسل لقطة الاشتراك إلى الخدمة (موقَّعة)؛ يسجّل ما أُرسل ليُعاد عند التغيّر فقط */
    async function syncTenant(tid) {
      if (!hasSso() || !cfg().VERIFY_API_URL) return { skipped: "not_configured" }; const snap = await snapshot(tid); if (!snap) return { skipped: "no_tenant" };
      const body = JSON.stringify(snap), t = ctx.nowS(), sig = `t=${t},v1=${await hmacHex(cfg().VERIFY_SSO_SECRET, t + "." + body)}`;
      let st = 0; try { const res = await ctx.fetchFn(String(cfg().VERIFY_API_URL).replace(/\/+$/, "") + "/v1/platform/sync", { method: "POST", headers: { "content-type": "application/json", "x-sabyor-signature": sig }, body, redirect: "manual" }); st = res.status; } catch { st = 0; }
      if (st !== 200) return { ok: false, status: st }; await db.run("INSERT INTO pv_links (tenant_id,sync_hash,synced_at) VALUES (?,?,?) ON CONFLICT(tenant_id) DO UPDATE SET sync_hash=excluded.sync_hash, synced_at=excluded.synced_at", tid, await snapHash(snap), t); return { ok: true };
    }
    const subPlans = async () => (await db.all("SELECT id,title,price,grants FROM pv_catalog WHERE active=1 AND kind='subscription' ORDER BY price")).map((x) => ({ ...x, grants: JSON.parse(x.grants) })).filter((x) => isVerifyPlan(x.grants.plan)).map((x) => ({ item_id: x.id, title: x.title, price: x.price, currency: "DZD", days: x.grants.days, plan: x.grants.plan, ops_limit: x.grants.ops_limit ?? 0, ccp: !!x.grants.ccp, sms_layer: !!x.grants.sms_layer }));
    const APP = { slug: "sabyor-verify", first_party: true, name: "SABYOR Verify", description: "تحقق آلي من تحويلات BaridiMob وCCP وحماية من النصب الثلاثي: رابط دفع، مطابقة الصفقة، تأكيد التحويل دون انتظار إشعار البنك.", icon: "shield-check", capabilities: ["payment_links", "baridimob_email_verification", "ccp_receipts", "anti_scam", "eccp_sms_optional"] };
    async function appView(tid) { const plan = await planOf(tid); return { ...APP, available: configured() && hasSso(), entitled: !!plan, plan, plans: await subPlans(), billing: "central" }; }
    (ctx.firstPartyApps ??= []).push((req) => appView(req.tenant.id));
    r.get("/v1/verify/app", { scope: "verify:read", summary: "SABYOR Verify داخل SABYOR Apps: حالة الاشتراك المركزي والباقات المتاحة (الشراء عبر /v1/verify/checkout)" }, async (req) => ok(await appView(req.tenant.id)));
    r.post("/v1/verify/launch", { scope: "verify:write", limit: { key: "vflaunch", max: 30, win: 600 }, summary: "فتح SABYOR Verify بحساب SABYOR الحالي: يعيد launch_url بتأكيد SSO قصير الأجل (10 دقائق ≤، استعمال واحد) يحمل لقطة الاشتراك" }, async (req) => {
      if (!configured() || !hasSso()) throw new HttpError(503, "verify_unavailable", "الخدمة غير مفعّلة على الخادم");
      if (req.mode !== "live") return ok({ sandbox: true, launch_url: null });
      const snap = await snapshot(req.tenant.id); if (!snap) throw new HttpError(404, "not_found", "المستأجر غير موجود"); const now = ctx.nowS();
      const p = b64u(JSON.stringify({ aud: "sabyor-verify", ...snap, iat: now, exp: now + 120, jti: "ln_" + randHex(12) })), sig = await hmacHex(cfg().VERIFY_SSO_SECRET, p);
      return ok({ launch_url: `${publicUrl()}/merchant/#sso=${p}.${sig}`, entitled: !!snap.plan, expires_in: 120 });
    });

    ctx.verifyInternal = { grant, poll, ensureRemote, syncTenant, planOf, snapshotOf: snapshot, hashOf: snapHash };
    /* ───────── خدمة الاستحقاقات للوحدات الأخرى (استثناء موثّق كـctx.wallet) ───────── */
    ctx.entitlements = {
      /** يخصم وحدات من أرصدة المستأجر الصالحة (الأقدم انتهاءً أولاً). كل خصم شرطي (units_left>=); عند أي فشل وسط الطريق يُعاد ما خُصم فلا خصم جزئي. يرجع false إن لم يكفِ الرصيد. */
      async consume(tid, kind, n = 1) {
        n = Math.floor(+n); if (!(n >= 1) || !["scout_credits", "scout_pack"].includes(kind)) return false; const now = ctx.nowS();
        const rows = await db.all("SELECT id,units_left FROM pv_entitlements WHERE tenant_id=? AND kind IN ('scout_credits','scout_pack') AND units_left>0 AND (expires_at IS NULL OR expires_at>?) ORDER BY COALESCE(expires_at, 9e15), id", tid, now);
        if (rows.reduce((a2, x) => a2 + x.units_left, 0) < n) return false; let left = n; const taken = [];
        for (const x of rows) { if (!left) break; const take = Math.min(x.units_left, left), c = await db.run("UPDATE pv_entitlements SET units_left=units_left-? WHERE id=? AND units_left>=?", take, x.id, take); if (c.changes) { taken.push([x.id, take]); left -= take; } }
        if (left > 0) { for (const [id, take] of taken) await db.run("UPDATE pv_entitlements SET units_left=units_left+? WHERE id=?", take, id); return false; }
        return true;
      },
      /** رصيد Scout الصالح الآن (مجموع الوحدات غير المنتهية) */
      async balance(tid) { return +(await db.val("SELECT COALESCE(SUM(units_left),0) FROM pv_entitlements WHERE tenant_id=? AND kind IN ('scout_credits','scout_pack') AND units_left>0 AND (expires_at IS NULL OR expires_at>?)", tid, ctx.nowS())) || 0; },
      /** يعيد وحدات خُصمت لعملية فشلت (مرجع فريد: لا يُعاد مرتين). تُسجَّل كاستحقاق برصيد بلا انتهاء ومرجع refund:<ref> ويظهر في السجل المالي. */
      async refund(tid, n, ref) {
        n = Math.floor(+n); if (!(n >= 1) || !/^[A-Za-z0-9:_-]{6,80}$/.test(String(ref))) return false;
        const c = await db.run("INSERT OR IGNORE INTO pv_entitlements (order_id,tenant_id,kind,plan,units_total,units_left,expires_at,created_at) VALUES (?,?,?,?,?,?,NULL,?)", "refund:" + ref, tid, "scout_credits", null, n, n, ctx.nowS());
        if (c.changes) await fin(tid, "refund:" + ref, "scout_refund", n); return !!c.changes;
      },
      /** active: بلا options = أي استحقاق من النوع؛ {scoutOnly:true} للاشتراك يستثني باقات verify_* (اشتراك Scout وحده يُعفي من الخصم) */
      async active(tid, kind, o = {}) { return !!(await db.val(`SELECT 1 FROM pv_entitlements WHERE tenant_id=? AND kind=? ${o.scoutOnly ? "AND COALESCE(plan,'') NOT LIKE 'verify%'" : ""} AND (expires_at IS NULL OR expires_at>?) LIMIT 1`, tid, kind, ctx.nowS())); },
    };

    /* ───────── واجهة المستأجر ───────── */
    r.get("/v1/verify/catalog", { scope: "verify:read", summary: "كتالوج ما يمكن شراؤه عبر SABYOR Verify (الأسعار من الخادم)" }, async () => ok({ items: (await db.all("SELECT id,title,kind,price,grants FROM pv_catalog WHERE active=1 ORDER BY price")).map((x) => ({ ...x, grants: JSON.parse(x.grants), currency: "DZD" })) }));
    r.post("/v1/verify/checkout", { scope: "verify:write", idem: true, limit: { key: "vfco", max: 20, win: 3600 }, summary: "بدء شراء: { item_id } ← طلب دفع في SABYOR Verify؛ يعيد pay_url. السعر والمنح من الكتالوج لا من الطلب" }, async (req) => {
      const itemId = String(req.json().item_id ?? ""), item = await db.one("SELECT * FROM pv_catalog WHERE id=? AND active=1", itemId); if (!item) throw new HttpError(404, "not_found", "العنصر غير متاح");
      if (req.mode !== "live") return ok({ sandbox: true, item_id: item.id, amount: item.price }, 201); need();
      const dup = await db.one("SELECT * FROM pv_orders WHERE tenant_id=? AND item_id=? AND state IN ('PAYMENT_CREATED','PAYMENT_PENDING') AND created_at>? ORDER BY created_at DESC LIMIT 1", req.tenant.id, item.id, ctx.nowS() - 1800);
      let o = dup; if (!o) { const id = "pvo_" + randHex(10), now = ctx.nowS(); await db.run("INSERT INTO pv_orders (id,tenant_id,item_id,title,kind,amount,grants,state,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)", id, req.tenant.id, item.id, item.title, item.kind, item.price, item.grants, "PAYMENT_CREATED", now, now); await fin(req.tenant.id, id, "payment_created", item.price, { item: item.id }); o = await db.one("SELECT * FROM pv_orders WHERE id=?", id); }
      o = await ensureRemote(o); return ok({ ...pub(o), pay_url: await ctx.vault.decrypt(o.pay_url_enc, aadOf(o.id)) }, 201);
    });
    r.get("/v1/verify/orders", { scope: "verify:read", summary: "مشترياتك وحالاتها" }, async (req) => { const lim = clampLimit(req.query.limit), after = req.query.after ? String(req.query.after) : null; const rows = await db.all(`SELECT * FROM pv_orders WHERE tenant_id=? ${after ? "AND created_at<=(SELECT created_at FROM pv_orders WHERE id=? AND tenant_id=?) AND id<>?" : ""} ORDER BY created_at DESC, id DESC LIMIT ?`, req.tenant.id, ...(after ? [after, req.tenant.id, after] : []), lim + 1); const pg = paginate(rows, lim); return ok({ orders: pg.items.map(pub), next: pg.next }); });
    r.get("/v1/verify/orders/:id", { scope: "verify:read", summary: "حالة طلب شراء؛ ?refresh=1 يستعلم Verify فوراً" }, async (req) => {
      let o = await db.one("SELECT * FROM pv_orders WHERE id=? AND tenant_id=?", String(req.params.id), req.tenant.id); if (!o) throw new HttpError(404, "not_found", "غير موجود");
      if (req.query.refresh === "1" && configured()) { try { if (!o.verify_id && o.state === "PAYMENT_CREATED") need(), o = await ensureRemote(o); else if (["PAYMENT_PENDING", "PAYMENT_EXPIRED"].includes(o.state)) await poll(o); } catch (e) { if (!(e instanceof HttpError)) throw e; } o = await db.one("SELECT * FROM pv_orders WHERE id=?", o.id); }
      const out = pub(o); if (["PAYMENT_PENDING", "PAYMENT_CREATED"].includes(o.state) && o.pay_url_enc && ctx.vault) out.pay_url = await ctx.vault.decrypt(o.pay_url_enc, aadOf(o.id)); return ok(out);
    });
    r.get("/v1/verify/entitlements", { scope: "verify:read", summary: "استحقاقاتك: أرصدة المسح، الباقات، الاشتراك" }, async (req) => ok({ entitlements: await db.all("SELECT order_id,kind,plan,units_total,units_left,expires_at,created_at FROM pv_entitlements WHERE tenant_id=? ORDER BY id DESC LIMIT 100", req.tenant.id) }));

    /* ───────── Webhook من Verify (عام، موقَّع) ───────── */
    r.post("/v1/verify/webhook", { auth: "public", limit: { key: "vfhook", max: 600, win: 60 }, summary: "(داخلي) أحداث SABYOR Verify: توقيع HMAC + طابع زمني + معرّف حدث فريد" }, async (req) => {
      if (!(await verifySignature(cfg().VERIFY_WEBHOOK_SECRET, req.headers["x-sabyor-signature"], req.raw, ctx.nowS()))) throw new HttpError(401, "bad_signature", "توقيع غير صالح");
      const ev = req.json(), eid = String(ev.id ?? ""); if (!/^evt_[0-9a-f]{8,40}$/.test(eid) || !ev.data) throw new HttpError(400, "bad_request", "حدث غير صالح");
      const ins = await db.run("INSERT OR IGNORE INTO pv_events (event_id,type,at,done) VALUES (?,?,?,0)", eid, String(ev.type ?? "").slice(0, 60), ctx.nowS());
      if (!ins.changes) { const e = await db.one("SELECT done FROM pv_events WHERE event_id=?", eid); if (e?.done) return ok({ ok: true, duplicate: true }); }          // لم يكتمل سابقاً: يُعاد (العمليات متماثلة)
      const out = await applyRemote(ev.data, "webhook"); await db.run("UPDATE pv_events SET done=1 WHERE event_id=?", eid); return ok({ ok: true, ...out });
    });

    /* ───────── استهلاك Verify (وحدة واحدة لكل طلب CCP متحقَّق منه) من الرصيد المركزي نفسه ─────────
       يرسله محرك Verify موقَّعاً بسرّ SSO بعد وصول الطلب إلى TRANSFER_CONFIRMED فقط. idempotent بمعرّف chg_<order>: الإعادة أو التكرار لا يخصم ثانية.
       الترتيب: ضمن حد الباقة الجارية (الفترة الحالية) ← وإلا رصيد scout_credits/scout_pack ← وإلا يُسجَّل «غير مدفوع» في السجل المالي (الإيصال سبق تحققه ولا يُلغى بأثر رجعي). لا محفظة ولا نظام فوترة موازٍ. */
    r.post("/v1/verify/usage", { auth: "public", limit: { key: "vfuse", max: 600, win: 60 }, summary: "(داخلي) خصم وحدة Verify الواحدة لكل طلب CCP متحقَّق منه: توقيع HMAC + معرّف chg_ فريد" }, async (req) => {
      if (!(await verifySignature(cfg().VERIFY_SSO_SECRET, req.headers["x-sabyor-signature"], req.raw, ctx.nowS()))) throw new HttpError(401, "bad_signature", "توقيع غير صالح");
      const b = req.json(), eid = String(b.event_id ?? ""), oid = String(b.order_id ?? ""), sub = String(b.sub ?? "");
      if (!/^chg_[A-Za-z0-9_-]{6,80}$/.test(eid) || eid !== "chg_" + oid || !/^t\d{1,12}$/.test(sub) || b.units !== 1 || b.feature !== "ccp_receipt_verified") throw new HttpError(400, "bad_request", "حدث غير صالح");
      const tid = +sub.slice(1); if (!(await db.val("SELECT 1 FROM pf_tenants WHERE id=?", tid))) throw new HttpError(404, "not_found", "المستأجر غير موجود");
      const ins = await db.run("INSERT OR IGNORE INTO pv_events (event_id,type,at,done) VALUES (?,?,?,0)", eid, "usage.ccp", ctx.nowS());
      if (!ins.changes) { const e = await db.one("SELECT done FROM pv_events WHERE event_id=?", eid); if (e?.done) return ok({ ok: true, duplicate: true }); }
      const ref = "usage:" + oid, prior = await db.val("SELECT event FROM pv_fin_log WHERE order_id=? AND event IN ('verify_unit_charged','verify_unit_included','verify_unit_unpaid') LIMIT 1", ref);   // انقطاع بين الخصم وعلامة الإنجاز: لا خصم ثانٍ
      let result = prior ? String(prior).replace("verify_unit_", "") : null;
      if (!result) {
        const plan = await planOf(tid);
        if (plan && plan.ops_limit > 0) { const used = +(await db.val("SELECT COUNT(*) FROM pv_fin_log WHERE tenant_id=? AND event='verify_unit_included' AND at>=? AND at<=?", tid, plan.period_start, plan.period_end)) || 0; if (used < plan.ops_limit) { await fin(tid, ref, "verify_unit_included", 1, plan.id); result = "included"; } }
        if (!result) { if (await ctx.entitlements.consume(tid, "scout_credits", 1)) { await fin(tid, ref, "verify_unit_charged", 1); result = "charged"; } else { await fin(tid, ref, "verify_unit_unpaid", 1); result = "unpaid"; } }
      }
      await db.run("UPDATE pv_events SET done=1 WHERE event_id=?", eid); return ok({ ok: true, result });
    });

    /* ───────── الإدارة ───────── */
    r.get("/admin/verify/catalog", { auth: "admin" }, async () => ok({ items: await db.all("SELECT * FROM pv_catalog ORDER BY price") }));
    r.put("/admin/verify/catalog/:id", { auth: "admin" }, async (req) => {
      const { errors, value } = validateItem({ ...req.json(), id: req.params.id }); if (Object.keys(errors).length) throw new HttpError(400, "validation_error", Object.values(errors)[0], errors);
      await db.run("INSERT INTO pv_catalog (id,title,kind,price,grants,active,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, kind=excluded.kind, price=excluded.price, grants=excluded.grants, active=excluded.active, updated_at=excluded.updated_at", value.id, value.title, value.kind, value.price, JSON.stringify(value.grants), value.active, ctx.nowS());
      await ctx.audit(req.actor, "verify.catalog.put", value.id, { price: value.price, kind: value.kind }); return ok({ ok: true, id: value.id });   // تغيير السعر لا يمس الطلبات القائمة (لقطة وقت الإنشاء)
    });
    r.get("/admin/verify/orders", { auth: "admin" }, async (req) => { const st = STATES.includes(req.query.state) ? req.query.state : null; return ok({ orders: await db.all(`SELECT * FROM pv_orders ${st ? "WHERE state=?" : ""} ORDER BY created_at DESC LIMIT 200`, ...(st ? [st] : [])) }); });
    r.get("/admin/verify/fin-log", { auth: "admin" }, async (req) => ok({ entries: await db.all(`SELECT * FROM pv_fin_log ${req.query.order ? "WHERE order_id=?" : ""} ORDER BY id DESC LIMIT 300`, ...(req.query.order ? [String(req.query.order)] : [])) }));
    r.post("/admin/verify/orders/:id/retry", { auth: "admin" }, async (req) => { const o = await db.one("SELECT * FROM pv_orders WHERE id=?", String(req.params.id)); if (!o) throw new HttpError(404, "not_found", "غير موجود"); await db.run("UPDATE pv_orders SET attempts=0 WHERE id=? AND state='ENTITLEMENT_FAILED'", o.id); const g = await grant(o.id, "admin"); await ctx.audit(req.actor, "verify.retry", o.id, g); return ok(g); });
    r.post("/admin/verify/orders/:id/approve", { auth: "admin" }, async (req) => {
      const o = await db.one("SELECT * FROM pv_orders WHERE id=?", String(req.params.id)); if (!o) throw new HttpError(404, "not_found", "غير موجود"); if (o.note !== "awaiting_admin_approval" || !o.proof_level) throw new HttpError(409, "not_waiting", "الطلب لا ينتظر موافقة");
      const c = await db.run("UPDATE pv_orders SET state='TRANSFER_CONFIRMED', confirmed_at=?, note=NULL, updated_at=? WHERE id=? AND state IN ('PAYMENT_PENDING','PAYMENT_CREATED','PAYMENT_EXPIRED') AND note='awaiting_admin_approval'", ctx.nowS(), ctx.nowS(), o.id); if (!c.changes) throw new HttpError(409, "conflict", "تغيّرت حالة الطلب");
      await fin(o.tenant_id, o.id, "admin_approved", o.amount, { level: o.proof_level, by: req.actor }); await ctx.audit(req.actor, "verify.approve", o.id, { level: o.proof_level }); return ok(await grant(o.id, "admin"));
    });
  },

  /** كل نبضة: (1) إعادة منح الاستحقاقات الفاشلة/العالقة (2) استعلام Verify عن الطلبات المعلّقة (يعوّض Webhook فائتاً أو انقطاعاً) (3) إتمام جلسات لم يكتمل إنشاؤها. */
  async cron(ctx) {
    const vi = ctx.verifyInternal; if (!vi || !(ctx.config?.VERIFY_API_URL && ctx.config?.VERIFY_API_KEY && ctx.vault)) return { skipped: "not_configured" };
    const out = { regrant: 0, polled: 0, created: 0, errors: 0 }, now = ctx.nowS(), { db } = ctx;
    for (const o of await db.all("SELECT id,attempts,updated_at FROM pv_orders WHERE (state IN ('TRANSFER_CONFIRMED','ENTITLEMENT_FAILED') OR (state='ENTITLEMENT_PROCESSING' AND processing_at<?)) AND attempts<? LIMIT 50", now - LEASE_S, MAX_ATTEMPTS)) { if (o.attempts > 0 && o.updated_at + backoff(o.attempts) > now) continue; try { await vi.grant(o.id, "cron"); out.regrant++; } catch { out.errors++; } }
    for (const o of await db.all("SELECT * FROM pv_orders WHERE verify_id IS NOT NULL AND ((state='PAYMENT_PENDING' AND created_at>? AND updated_at<?) OR (state='PAYMENT_EXPIRED' AND created_at>?)) ORDER BY updated_at LIMIT 30", now - 7 * 86400, now - POLL_AFTER_S, now - 3 * 86400)) { try { await vi.poll(o); await db.run("UPDATE pv_orders SET updated_at=? WHERE id=? AND state IN ('PAYMENT_PENDING','PAYMENT_EXPIRED')", ctx.nowS(), o.id); out.polled++; } catch { out.errors++; } }
    for (const o of await db.all("SELECT * FROM pv_orders WHERE state='PAYMENT_CREATED' AND verify_id IS NULL AND created_at<? AND created_at>? LIMIT 20", now - 60, now - 86400)) { try { await vi.ensureRemote(o); out.created++; } catch { out.errors++; } }
    /* مزامنة الاشتراك إلى Verify عند التغيّر (شراء/انتهاء/إيقاف) — بلا انتظار دخول التاجر */
    out.synced = 0; if (ctx.config?.VERIFY_SSO_SECRET) for (const x of await db.all("SELECT DISTINCT tenant_id FROM (SELECT tenant_id FROM pv_links UNION SELECT tenant_id FROM pv_entitlements WHERE kind='subscription' AND plan LIKE 'verify%') LIMIT 200")) {
      try { const snap = await vi.snapshotOf?.(x.tenant_id); if (!snap) continue; const h = await vi.hashOf(snap), cur = await db.val("SELECT sync_hash FROM pv_links WHERE tenant_id=?", x.tenant_id); if (cur !== h) { const r2 = await vi.syncTenant(x.tenant_id); if (r2?.ok) out.synced++; } } catch { out.errors++; } }
    return out;
  },
};
