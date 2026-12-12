/* اختبارات 3-أ: منطق المستأجرين النقي (بلا قاعدة بيانات، بلا شبكة، بلا ملف لوحة). تواريخ مُحاكاة. */
import assert from "node:assert/strict";
import { formatHandle, parseHandle, makeSequence, allocateHandle } from "../src/handle.mjs";
import { validateAddress, suggestAddress, RESERVED } from "../src/address.mjs";
import { effectiveLimit, canCreateSite, DEFAULT_LIMITS } from "../src/plans.mjs";
import { DAY, DEFAULTS, evaluate } from "../src/lifecycle.mjs";
import { createRegistry } from "../src/registry.mjs";
import { resolveRequest } from "../src/hosts.mjs";
import { authorizeDashboard, authorizePlatformAdmin, buildConfig, assertNoOwnerIdentity, panelIdentity } from "../src/switch.mjs";

let total = 0, fails = 0;
const t = (name, fn) => { total++; try { fn(); } catch (e) { fails++; console.log("✗", name, "\n   ", String(e.message).split("\n")[0]); } };
const T0 = Date.parse("2027-01-01T00:00:00Z");
function world(opts = {}) { const c = { now: T0 }; const reg = createRegistry({ now: () => c.now, ...opts }); return { c, reg, day: n => { c.now = T0 + n * DAY; } }; }
const mk = (reg, uid, plan = "free") => { const a = reg.registerAccount({ uid, email: uid + "@x.test" }).account; a.plan = plan; return a; };
const act = (uid, kind = "site_edit", authenticated = true) => ({ uid, authenticated, kind });

/* ── المقبض ── */
t("المقبض يبدأ user001", () => assert.equal(formatHandle(1), "user001"));
t("المقبض 999 و1000", () => { assert.equal(formatHandle(999), "user999"); assert.equal(formatHandle(1000), "user1000"); });
t("رقم غير صالح يرفع خطأ", () => { assert.throws(() => formatHandle(0)); assert.throws(() => formatHandle(1.5)); assert.throws(() => formatHandle("a")); });
t("parseHandle", () => { assert.equal(parseHandle("user042"), 42); assert.equal(parseHandle("user12"), null); assert.equal(parseHandle("boutique"), null); });
t("200 تسجيلاً متتالياً: مقابض فريدة تبدأ user001", () => {
  const { reg } = world(); const hs = []; for (let i = 0; i < 200; i++) hs.push(mk(reg, "u" + i).handle);
  assert.equal(hs[0], "user001"); assert.equal(hs[199], "user200"); assert.equal(new Set(hs).size, 200);
});
t("تسجيل نفس المستخدم مرتين لا ينشئ حساباً ثانياً", () => { const { reg } = world(); const a = mk(reg, "u1"); const r = reg.registerAccount({ uid: "u1" }); assert.equal(r.existed, true); assert.equal(r.account.id, a.id); assert.equal(reg.accounts.length, 1); });
t("allocateHandle يتجاوز مقبضاً مأخوذاً", () => { const s = makeSequence(0); assert.equal(allocateHandle(s, h => h === "user001"), "user002"); });
t("الفجوات لا تُعاد: التسلسل لا يرجع للخلف", () => { const s = makeSequence(0); s.next(); s.next(); assert.equal(s.next(), 3); });

/* ── عنوان الموقع اللاتيني ── */
t("sook مقبول", () => assert.deepEqual(validateAddress("sook"), { ok: true, value: "sook" }));
t("العربية مرفوضة", () => assert.equal(validateAddress("سوق").error, "address_not_latin"));
t("خليط عربي ولاتيني مرفوض", () => assert.equal(validateAddress("sook-سوق").error, "address_not_latin"));
t("الحروف الكبيرة تُصغَّر", () => assert.equal(validateAddress("Sook").value, "sook"));
t("قصير جداً وطويل جداً", () => { assert.equal(validateAddress("ab").error, "address_length"); assert.equal(validateAddress("a".repeat(31)).error, "address_length"); assert.equal(validateAddress("a".repeat(30)).ok, true); });
t("شرطة في الطرفين أو مزدوجة", () => { assert.equal(validateAddress("-sook").error, "address_invalid"); assert.equal(validateAddress("sook-").error, "address_invalid"); assert.equal(validateAddress("so--ok").error, "address_double_hyphen"); });
t("نقطة وشرطة سفلية ومسافة مرفوضة", () => { for (const v of ["sook.shop", "so_ok", "so ok"]) assert.equal(validateAddress(v).ok, false, v); });
t("بادئة Punycode مرفوضة", () => assert.equal(validateAddress("xn--mgbg").error, "address_punycode"));
t("كل الكلمات المحجوزة مرفوضة", () => { for (const w of RESERVED) assert.ok(!validateAddress(w).ok, w); });
t("شكل المقبض الافتراضي محجوز", () => assert.equal(validateAddress("user005").error, "address_reserved"));
t("عنوان مأخوذ", () => assert.equal(validateAddress("sook", { isTaken: x => x === "sook" }).error, "address_taken"));
t("فارغ", () => { assert.equal(validateAddress("").error, "address_required"); assert.equal(validateAddress(null).error, "address_required"); });
t("اقتراح من الاسم العربي قابل للتعديل", () => { assert.equal(suggestAddress("سوق"), "soq"); assert.equal(validateAddress(suggestAddress("سوق")).ok, true); });
t("اقتراح من لاتيني", () => { assert.equal(suggestAddress("My Shop"), "my-shop"); assert.equal(suggestAddress("Sook"), "sook"); });
t("اقتراح قصير جداً يعيد فارغاً", () => assert.equal(suggestAddress("ab"), ""));
t("اقتراح من اسم عربي بتشكيل وأرقام", () => assert.equal(suggestAddress("مَتجَر ١٢"), "mtjr-12"));

/* ── حدود الباقات (تُفرَض في الخادم) ── */
const limitsOf = { free: 1, starter: 3, pro: 10, business: 25 };
for (const [plan, n] of Object.entries(limitsOf)) t(`باقة ${plan}: يسمح بـ${n} ويمنع التالي`, () => {
  const { reg } = world(); const a = mk(reg, "u1", plan); const ids = [];
  for (let i = 0; i < n; i++) { const r = reg.createSite("u1", { displayName: "s" + i, address: i === 0 ? "" : "shop" + i }); assert.ok(r.ok, JSON.stringify(r)); ids.push(r.site.id); }
  const over = reg.createSite("u1", { displayName: "x", address: "overflow" }); assert.equal(over.error, "site_limit_reached"); assert.equal(over.limit, n);
});
t("المسودة تُحتسب", () => { const { reg } = world(); mk(reg, "u1"); reg.createSite("u1", { displayName: "a" }); assert.equal(reg.counted("u1"), 1); assert.equal(reg.createSite("u1", { displayName: "b", address: "bbb" }).error, "site_limit_reached"); });
t("النطاق المستقل لا يستهلك حصة ولا ينشئ موقعاً", () => {
  const { reg } = world(); mk(reg, "u1"); const s = reg.createSite("u1", { displayName: "a" }).site; reg.attachCustomDomain("u1", s.id, "boutique.com");
  assert.equal(reg.counted("u1"), 1); assert.equal(reg.sites.length, 1);
});
t("الأرشفة تبقى محتسبة؛ المحو النهائي يحرّر الحصة", () => {
  const { reg, day } = world(); mk(reg, "u1"); const s = reg.createSite("u1", { displayName: "a" }).site; assert.ok(reg.archiveSite("u1", s.id).ok);
  assert.equal(reg.counted("u1"), 1); assert.equal(reg.createSite("u1", { displayName: "b", address: "bbb" }).error, "site_limit_reached");
  day(31); reg.runLifecycle(); assert.equal(s.status, "purged"); assert.equal(reg.counted("u1"), 0); assert.ok(reg.createSite("u1", { displayName: "b", address: "bbb" }).ok);
});
t("الترقية تفتح الحصة", () => { const { reg } = world(); const a = mk(reg, "u1"); reg.createSite("u1", { displayName: "a" }); assert.equal(reg.createSite("u1", { address: "bbb" }).error, "site_limit_reached"); a.plan = "starter"; assert.ok(reg.createSite("u1", { address: "bbb" }).ok); });
t("خفض الباقة لا يحذف القائم ويمنع الجديد فقط", () => { const { reg } = world(); const a = mk(reg, "u1", "starter"); reg.createSite("u1", {}); reg.createSite("u1", { address: "bbb" }); reg.createSite("u1", { address: "ccc" }); a.plan = "free"; assert.equal(reg.counted("u1"), 3); assert.equal(reg.createSite("u1", { address: "ddd" }).error, "site_limit_reached"); assert.equal(reg.listSites("u1").length, 3); });
t("اشتراك منتهٍ ⇒ حد المجاني للجديد فقط", () => { const { reg, c } = world(); const a = mk(reg, "u1", "pro"); a.subscription.endsAt = T0 - 1; assert.equal(effectiveLimit(a, DEFAULT_LIMITS, c.now), 1); reg.createSite("u1", {}); assert.equal(reg.createSite("u1", { address: "bbb" }).error, "site_limit_reached"); });
t("مؤسسات بلا حد مخصص ترفض (لا لانهائي ضمني)", () => { const { reg } = world(); mk(reg, "u1", "enterprise"); assert.equal(reg.createSite("u1", {}).error, "limit_not_configured"); });
t("حد مخصص للحساب يتقدّم على الباقة", () => { const { reg } = world(); const a = mk(reg, "u1", "enterprise"); a.customLimit = 2; assert.ok(reg.createSite("u1", {}).ok); assert.ok(reg.createSite("u1", { address: "bbb" }).ok); assert.equal(reg.createSite("u1", { address: "ccc" }).error, "site_limit_reached"); });
t("الحدود قابلة للتعديل بلا تغيير الكود", () => { const { reg } = world({ limits: { ...DEFAULT_LIMITS, free: 2 } }); mk(reg, "u1"); assert.ok(reg.createSite("u1", {}).ok); assert.ok(reg.createSite("u1", { address: "bbb" }).ok); assert.equal(reg.createSite("u1", { address: "ccc" }).error, "site_limit_reached"); });
t("canCreateSite يُرجع used وlimit", () => { const r = canCreateSite({ plan: "free", subscription: {} }, [], DEFAULT_LIMITS, T0); assert.deepEqual([r.ok, r.used, r.limit], [true, 0, 1]); });

/* ── الموقع الأول والأسماء ── */
t("الموقع الأول بلا اسم ولا عنوان يأخذ المقبض", () => { const { reg } = world(); const a = mk(reg, "u1"); const s = reg.createSite("u1", {}).site; assert.equal(s.address, null); assert.equal(s.displayName, ""); assert.equal(reg.handleSite(a.id).id, s.id); });
t("موقع إضافي بلا عنوان يرفض address_required", () => { const { reg } = world(); const a = mk(reg, "u1", "pro"); reg.createSite("u1", {}); assert.equal(reg.createSite("u1", { displayName: "ثاني" }).error, "address_required"); });
t("الاسم الظاهر بأي لغة، والعنوان لاتيني", () => { const { reg } = world(); mk(reg, "u1", "pro"); reg.createSite("u1", {}); const r = reg.createSite("u1", { displayName: "سوق الجزائر 🛍", address: "sook" }); assert.ok(r.ok); assert.equal(r.site.displayName, "سوق الجزائر 🛍"); assert.equal(r.site.address, "sook"); });
t("عنوان عربي يُرفض عند الإنشاء", () => { const { reg } = world(); mk(reg, "u1", "pro"); reg.createSite("u1", {}); assert.equal(reg.createSite("u1", { displayName: "سوق", address: "سوق" }).error, "address_not_latin"); });
t("عنوان مأخوذ من تاجر آخر يُرفض", () => { const { reg } = world(); mk(reg, "u1"); mk(reg, "u2"); reg.createSite("u1", { address: "sook" }); assert.equal(reg.createSite("u2", { address: "sook" }).error, "address_taken"); });
t("عنوان يطابق مقبض تاجر آخر يُرفض", () => { const { reg } = world(); const a = mk(reg, "u1"); mk(reg, "u2"); assert.equal(reg.createSite("u2", { address: a.handle }).error, "address_reserved"); });
t("غير المسجَّل لا ينشئ موقعاً", () => { const { reg } = world(); assert.equal(reg.createSite("ghost", {}).error, "forbidden"); });
t("الموظف لا ينشئ مواقع (المالك فقط)", () => { const { reg } = world(); const a = mk(reg, "u1"); a.staff.push("s1"); assert.equal(reg.createSite("s1", {}).error, "forbidden"); });

/* ── إعادة التسمية ── */
t("إعادة التسمية: الجديد يعمل والقديم يحوّل 301", () => {
  const { reg } = world(); mk(reg, "u1"); const s = reg.createSite("u1", { address: "oldname" }).site; reg.publishSite("u1", s.id);
  assert.ok(reg.setAddress("u1", s.id, "newname").ok);
  assert.equal(resolveRequest(reg, { host: "newname.sabyor.com", path: "/" }).surface, "storefront");
  const r = resolveRequest(reg, { host: "oldname.sabyor.com", path: "/dashboard" }); assert.deepEqual([r.status, r.location], [301, "https://newname.sabyor.com/dashboard"]);
});
t("العنوان القديم محجوز 90 يوماً ثم يتحرر", () => { const { reg, day } = world(); mk(reg, "u1"); mk(reg, "u2"); const s = reg.createSite("u1", { address: "oldname" }).site; reg.setAddress("u1", s.id, "newname"); assert.equal(reg.createSite("u2", { address: "oldname" }).error, "address_taken"); day(91); assert.ok(reg.createSite("u2", { address: "oldname" }).ok); });
t("حدّ 3 تغييرات لكل 30 يوماً", () => { const { reg } = world(); mk(reg, "u1"); const s = reg.createSite("u1", { address: "name0" }).site; for (let i = 1; i <= 3; i++) assert.ok(reg.setAddress("u1", s.id, "name" + i).ok); assert.equal(reg.setAddress("u1", s.id, "name9").error, "rename_limit"); });
t("الموقع الأول يأخذ عنواناً لاحقاً والمقبض يبقى للحساب", () => {
  const { reg } = world(); const a = mk(reg, "u1"); const s = reg.createSite("u1", {}).site; reg.publishSite("u1", s.id);
  assert.ok(reg.setAddress("u1", s.id, "boutique").ok); assert.equal(reg.byHandle(a.handle).id, a.id);
  assert.equal(resolveRequest(reg, { host: "boutique.sabyor.com", path: "/" }).surface, "storefront");
  assert.equal(resolveRequest(reg, { host: a.handle + ".sabyor.com", path: "/dashboard" }).surface, "merchant_dashboard");
});
t("إعادة تسمية بعنوان عربي أو محجوز أو غير مملوك", () => { const { reg } = world(); mk(reg, "u1"); mk(reg, "u2"); const s = reg.createSite("u1", { address: "sook" }).site; assert.equal(reg.setAddress("u1", s.id, "سوق").error, "address_not_latin"); assert.equal(reg.setAddress("u1", s.id, "api").error, "address_reserved"); assert.equal(reg.setAddress("u2", s.id, "other").error, "site_not_found"); });

/* ── النطاق المستقل ── */
t("نطاق مستقل فريد عالمياً", () => { const { reg } = world(); mk(reg, "u1"); mk(reg, "u2"); const a = reg.createSite("u1", { address: "aaa" }).site, b = reg.createSite("u2", { address: "bbb" }).site; assert.ok(reg.attachCustomDomain("u1", a.id, "Boutique.com").ok); assert.equal(reg.attachCustomDomain("u2", b.id, "boutique.com").error, "domain_taken"); });
t("نطاقات المنصة ومدخلات غير صالحة مرفوضة", () => { const { reg } = world(); mk(reg, "u1"); const s = reg.createSite("u1", {}).site; for (const h of ["sabyor.com", "x.sabyor.com", "nodot", "bad domain.com", ""]) assert.ok(!reg.attachCustomDomain("u1", s.id, h).ok, h); });
t("النطاق لا يعمل قبل DNS وSSL معاً", () => {
  const { reg } = world(); mk(reg, "u1"); const s = reg.createSite("u1", {}).site; reg.publishSite("u1", s.id); reg.attachCustomDomain("u1", s.id, "boutique.com");
  assert.equal(resolveRequest(reg, { host: "boutique.com", path: "/" }).status, 404);
  assert.equal(reg.verifyDomain(s.id, { dns: true, ssl: false }).status, "pending_ssl"); assert.equal(resolveRequest(reg, { host: "boutique.com", path: "/" }).status, 404);
  assert.equal(reg.verifyDomain(s.id, { dns: true, ssl: true }).status, "connected"); assert.equal(resolveRequest(reg, { host: "boutique.com", path: "/" }).surface, "storefront");
});
t("تغيير النطاق لا ينشئ متجراً ولا يفقد بياناته", () => { const { reg } = world(); mk(reg, "u1"); const s = reg.createSite("u1", {}).site; s.retained.orders = 7; reg.attachCustomDomain("u1", s.id, "a-shop.com"); reg.attachCustomDomain("u1", s.id, "b-shop.com"); assert.equal(reg.sites.length, 1); assert.equal(s.retained.orders, 7); });

/* ── عزل تاجرين ── */
function two() { const w = world(); const A = mk(w.reg, "uA", "pro"), B = mk(w.reg, "uB", "pro"); const a1 = w.reg.createSite("uA", { displayName: "A1", address: "alpha" }).site, b1 = w.reg.createSite("uB", { displayName: "B1", address: "bravo" }).site; w.reg.publishSite("uA", a1.id); w.reg.publishSite("uB", b1.id); return { ...w, A, B, a1, b1 }; }
t("كل تاجر يرى مواقعه فقط", () => { const { reg, a1, b1 } = two(); assert.deepEqual(reg.listSites("uA").map(s => s.id), [a1.id]); assert.deepEqual(reg.listSites("uB").map(s => s.id), [b1.id]); });
t("لوحة تاجر B على مضيف A ⇒ forbidden", () => { const { reg, A } = two(); assert.equal(authorizeDashboard(reg, { actor: act("uB"), host: A.handle + ".sabyor.com" }).error, "forbidden"); });
t("?site= لموقع تاجر آخر = site_not_found (كالمجهول)", () => { const { reg, B, a1 } = two(); const x = authorizeDashboard(reg, { actor: act("uB"), host: B.handle + ".sabyor.com", siteParam: a1.id }), y = authorizeDashboard(reg, { actor: act("uB"), host: B.handle + ".sabyor.com", siteParam: "site_999" }); assert.deepEqual([x.error, y.error], ["site_not_found", "site_not_found"]); });
t("?site= بالعنوان لموقع تاجر آخر مرفوض", () => { const { reg, B } = two(); assert.equal(authorizeDashboard(reg, { actor: act("uB"), host: B.handle + ".sabyor.com", siteParam: "alpha" }).error, "site_not_found"); });
t("لا دخول بلا مصادقة", () => { const { reg, A } = two(); assert.equal(authorizeDashboard(reg, { actor: null, host: A.handle + ".sabyor.com" }).error, "unauthenticated"); assert.equal(authorizeDashboard(reg, { actor: act("uA", "x", false), host: A.handle + ".sabyor.com" }).error, "unauthenticated"); });
t("المالك يُسمح له ويرى مواقعه فقط", () => { const { reg, A, a1 } = two(); const r = authorizeDashboard(reg, { actor: act("uA"), host: A.handle + ".sabyor.com" }); assert.ok(r.ok); assert.deepEqual(r.sites.map(s => s.id), [a1.id]); assert.equal(r.selected.id, a1.id); });
t("موظف الحساب مسموح، موظف حساب آخر ممنوع", () => { const { reg, A, B } = two(); A.staff.push("sA"); B.staff.push("sB"); assert.ok(authorizeDashboard(reg, { actor: act("sA"), host: A.handle + ".sabyor.com" }).ok); assert.equal(authorizeDashboard(reg, { actor: act("sB"), host: A.handle + ".sabyor.com" }).error, "forbidden"); });
t("عمليات كتابة عبر الحسابات مرفوضة", () => { const { reg, a1, b1 } = two(); assert.equal(reg.setAddress("uB", a1.id, "hijack").error, "site_not_found"); assert.equal(reg.attachCustomDomain("uB", a1.id, "evil.com").error, "site_not_found"); assert.equal(reg.archiveSite("uB", a1.id).error, "site_not_found"); assert.equal(reg.publishSite("uB", a1.id).error, "site_not_found"); assert.equal(reg.recordActivity(act("uB"), a1.id, "site_edit").error, "site_not_found"); assert.equal(a1.address, "alpha"); assert.equal(a1.status, "active"); assert.equal(b1.address, "bravo"); });
t("الموظف لا يغيّر العنوان ولا النطاق ولا يؤرشف ولا يستعيد (المالك فقط)", () => {
  const { reg, A, a1 } = two(); A.staff.push("sA");
  assert.equal(reg.setAddress("sA", a1.id, "hijack").error, "site_not_found"); assert.equal(reg.attachCustomDomain("sA", a1.id, "x-shop.com").error, "site_not_found");
  assert.equal(reg.archiveSite("sA", a1.id).error, "site_not_found"); reg.archiveSite("uA", a1.id); assert.equal(reg.restoreSite("sA", a1.id).error, "site_not_found");
  assert.equal(a1.address, "alpha");
});
t("نشاط B لا يغيّر عدّاد A", () => { const { reg, day, a1 } = two(); day(5); reg.recordActivity(act("uB"), reg.listSites("uB")[0].id, "site_edit"); assert.equal(a1.lastAdminActivityAt, T0); });
t("حذف/أرشفة موقع A لا تمسّ B ولا تفتح حصته", () => { const { reg, a1, b1 } = two(); reg.archiveSite("uA", a1.id); assert.equal(b1.status, "active"); assert.equal(reg.counted("uB"), 1); });
t("نطاق A لا يُحَل إلى موقع B", () => { const { reg, a1, b1 } = two(); reg.attachCustomDomain("uA", a1.id, "alpha.com"); reg.verifyDomain(a1.id, { dns: true, ssl: true }); assert.equal(resolveRequest(reg, { host: "alpha.com", path: "/" }).siteId, a1.id); assert.notEqual(resolveRequest(reg, { host: "alpha.com", path: "/" }).siteId, b1.id); });
t("تبديل الموقع: عدّة مواقع بلا تحديد ⇒ مستوى الحساب، وبالتحديد ⇒ الموقع", () => {
  const { reg, A } = two(); const a2 = reg.createSite("uA", { displayName: "ثاني", address: "alpha2" }).site;
  let r = authorizeDashboard(reg, { actor: act("uA"), host: A.handle + ".sabyor.com" }); assert.equal(r.selected, null); assert.equal(r.identity.level, "account");
  r = authorizeDashboard(reg, { actor: act("uA"), host: A.handle + ".sabyor.com", siteParam: "alpha2" }); assert.equal(r.selected.id, a2.id); assert.equal(r.identity.level, "site");
});

/* ── حل المضيف والمسارات المعتمدة ── */
function hostsWorld() {
  const w = world(); const A = mk(w.reg, "uA", "pro"); const first = w.reg.createSite("uA", {}).site; const b = w.reg.createSite("uA", { displayName: "بوتيك", address: "boutique" }).site;
  w.reg.publishSite("uA", first.id); w.reg.publishSite("uA", b.id); w.reg.attachCustomDomain("uA", b.id, "boutique.com"); w.reg.verifyDomain(b.id, { dns: true, ssl: true }); return { ...w, A, first, b };
}
t("sabyor.com ⇒ الموقع الرسمي", () => assert.equal(resolveRequest(hostsWorld().reg, { host: "sabyor.com", path: "/" }).surface, "marketing"));
t("www.sabyor.com ⇒ الموقع الرسمي", () => assert.equal(resolveRequest(hostsWorld().reg, { host: "www.sabyor.com", path: "/ar/" }).surface, "marketing"));
t("sabyor.com/dashboard ⇒ إدارة المنصة", () => { const r = resolveRequest(hostsWorld().reg, { host: "sabyor.com", path: "/dashboard" }); assert.deepEqual([r.surface, r.requires], ["platform_admin", "platform_admin"]); });
t("user001.sabyor.com ⇒ واجهة الموقع الأول", () => { const { reg, A, first } = hostsWorld(); const r = resolveRequest(reg, { host: A.handle + ".sabyor.com", path: "/" }); assert.deepEqual([r.surface, r.siteId], ["storefront", first.id]); });
t("user001.sabyor.com/dashboard ⇒ لوحة التاجر المركزية", () => { const { reg, A } = hostsWorld(); const r = resolveRequest(reg, { host: A.handle + ".sabyor.com", path: "/dashboard" }); assert.deepEqual([r.surface, r.accountId], ["merchant_dashboard", A.id]); });
t("boutique.sabyor.com ⇒ واجهة الموقع", () => { const { reg, b } = hostsWorld(); const r = resolveRequest(reg, { host: "boutique.sabyor.com", path: "/" }); assert.deepEqual([r.surface, r.siteId], ["storefront", b.id]); });
t("boutique.sabyor.com/dashboard ⇒ تحويل إلى لوحة الحساب مع تحديد الموقع (لا لوحة مستقلة)", () => { const { reg, A } = hostsWorld(); const r = resolveRequest(reg, { host: "boutique.sabyor.com", path: "/dashboard" }); assert.deepEqual([r.status, r.location], [302, `https://${A.handle}.sabyor.com/dashboard?site=boutique`]); });
t("boutique.com ⇒ واجهة الموقع", () => { const { reg, b } = hostsWorld(); const r = resolveRequest(reg, { host: "boutique.com", path: "/" }); assert.deepEqual([r.surface, r.siteId], ["storefront", b.id]); });
t("boutique.com/dashboard ⇒ مدخل بديل إلى لوحة الحساب مع تحديد الموقع", () => { const { reg, A } = hostsWorld(); const r = resolveRequest(reg, { host: "boutique.com", path: "/dashboard/orders" }); assert.deepEqual([r.status, r.location], [302, `https://${A.handle}.sabyor.com/dashboard?site=boutique`]); });
t("الموقع الأول: boutique يُحدَّد بالمعرّف عند غياب العنوان", () => { const { reg, A, first } = hostsWorld(); reg.attachCustomDomain("uA", first.id, "first.com"); reg.verifyDomain(first.id, { dns: true, ssl: true }); const r = resolveRequest(reg, { host: "first.com", path: "/dashboard" }); assert.equal(r.location, `https://${A.handle}.sabyor.com/dashboard?site=${first.id}`); });
t("api.sabyor.com محجوز ولا يُحَل كمتجر", () => assert.equal(resolveRequest(hostsWorld().reg, { host: "api.sabyor.com", path: "/" }).surface, "reserved"));
t("مضيف مجهول و/dashboardx و a.b.sabyor.com", () => { const { reg } = hostsWorld(); assert.equal(resolveRequest(reg, { host: "nobody.sabyor.com", path: "/" }).status, 404); assert.equal(resolveRequest(reg, { host: "evil.com", path: "/" }).status, 404); assert.equal(resolveRequest(reg, { host: "boutique.sabyor.com", path: "/dashboardx" }).surface, "storefront"); assert.equal(resolveRequest(reg, { host: "a.b.sabyor.com", path: "/" }).surface, "reserved"); });
t("تطبيع المضيف: حروف كبيرة ومنفذ ونقطة أخيرة", () => assert.equal(resolveRequest(hostsWorld().reg, { host: "BOUTIQUE.Sabyor.com.:443", path: "/" }).surface, "storefront"));
t("مسودة ⇒ 404 غير منشور، معلّق ⇒ 503، مؤرشف ⇒ 410", () => { const { reg, b } = hostsWorld(); b.status = "draft"; assert.equal(resolveRequest(reg, { host: "boutique.sabyor.com", path: "/" }).status, 404); b.status = "suspended"; assert.equal(resolveRequest(reg, { host: "boutique.sabyor.com", path: "/" }).status, 503); b.status = "archived"; assert.equal(resolveRequest(reg, { host: "boutique.sabyor.com", path: "/" }).status, 410); });
t("النطاق المستقل لا يعمل بعد الأرشفة (فُصل الربط)", () => { const { reg, b } = hostsWorld(); reg.archiveSite("uA", b.id); assert.equal(b.customDomain, null); assert.equal(resolveRequest(reg, { host: "boutique.com", path: "/" }).status, 404); });
t("حساب بلا موقع ⇒ صفحة المساحة", () => { const { reg } = world(); const a = mk(reg, "u1"); assert.equal(resolveRequest(reg, { host: a.handle + ".sabyor.com", path: "/" }).surface, "workspace_home"); });

/* ── هوية اللوحة ── */
t("بلا اسم/علامة ⇒ هوية افتراضية SABYOR", () => { const { reg } = world(); const a = mk(reg, "u1"); const i = panelIdentity(a, null); assert.deepEqual([i.name, i.panelName, i.level], ["SABYOR", "SABYOR", "account"]); });
t("باسم المتجر ⇒ اللوحة تأخذ اسمه (عربي) وعنوانه اللاتيني", () => { const { reg } = world(); const a = mk(reg, "u1"); const s = reg.createSite("u1", { displayName: "سوق", address: "sook" }).site; const c = buildConfig(a, s); assert.deepEqual([c.SITE.name, c.SITE.panelName, c.SITE.domain, c.LEVEL], ["sook", "سوق", "sook.sabyor.com", "site"]); });
t("نطاق مستقل متصل يظهر في config.domain", () => { const { reg } = world(); const a = mk(reg, "u1"); const s = reg.createSite("u1", { displayName: "سوق", address: "sook" }).site; reg.attachCustomDomain("u1", s.id, "sook.com"); reg.verifyDomain(s.id, { dns: true, ssl: true }); assert.equal(buildConfig(a, s).SITE.domain, "sook.com"); });
t("config لا يحمل هوية أليسوم ولا SELLER", () => { const { reg } = world(); const a = mk(reg, "u1"); const c = buildConfig(a, null); assert.equal(c.SELLER, false); assert.ok(assertNoOwnerIdentity(c)); });
t("اسم ظاهر يحمل علامة أليسوم يُمنع من التسرب إلى config", () => { const { reg } = world(); const a = mk(reg, "u1"); const s = reg.createSite("u1", { displayName: "ALYSSUM shop", address: "shop1" }).site; assert.throws(() => buildConfig(a, s), /owner_identity_leak/); });
t("اسم المتجر بأي لغة ينتقل كما هو", () => { const { reg } = world(); const a = mk(reg, "u1"); const s = reg.createSite("u1", { displayName: "Boutique 衣服 متجر", address: "bout" }).site; assert.equal(buildConfig(a, s).SITE.panelName, "Boutique 衣服 متجر"); });
t("مدير المنصة فقط", () => { assert.equal(authorizePlatformAdmin(act("root"), ["root"]), true); assert.equal(authorizePlatformAdmin(act("uA"), ["root"]), false); assert.equal(authorizePlatformAdmin(act("root", "x", false), ["root"]), false); assert.equal(authorizePlatformAdmin(null, ["root"]), false); });

/* ── دورة الحياة 30 + 14 بتواريخ مُحاكاة ── */
function lifeWorld(opts) { const w = world(opts); const a = mk(w.reg, "u1", "pro"); const s = w.reg.createSite("u1", { displayName: "متجر", address: "myshop" }).site; w.reg.publishSite("u1", s.id); w.reg.attachCustomDomain("u1", s.id, "shop.com"); w.reg.verifyDomain(s.id, { dns: true, ssl: true }); s.retained.orders = 12; return { ...w, a, s }; }
t("قبل 30 يوماً لا شيء", () => { const { reg, s, day } = lifeWorld(); day(29); reg.runLifecycle(); assert.equal(s.status, "active"); assert.equal(reg.outbox.length, 0); });
t("اليوم 30: تنبيه واحد بتاريخ الحذف المتوقع (اليوم 44)", () => { const { reg, s, day } = lifeWorld(); day(30); const r = reg.runLifecycle(); assert.equal(r.notices, 1); assert.equal(s.status, "inactive_notice"); assert.equal(s.deleteEligibleAt, T0 + 44 * DAY); const n = reg.outbox[0]; assert.deepEqual([n.kind, n.vars.name, n.vars.deleteDate], ["inactivity_notice", "متجر", "2027-02-14"]); });
t("إعادة التشغيل في اليوم نفسه لا تكرّر التنبيه", () => { const { reg, day } = lifeWorld(); day(30); reg.runLifecycle(); reg.runLifecycle(); reg.runLifecycle(); assert.equal(reg.outbox.length, 1); assert.equal(reg.events.filter(e => e.kind === "inactivity_notice").length, 1); });
t("تنبيه أخير قبل الحذف بثلاثة أيام (اليوم 41) مرة واحدة", () => { const { reg, s, day } = lifeWorld(); day(30); reg.runLifecycle(); day(40); reg.runLifecycle(); assert.equal(reg.outbox.length, 1); day(41); reg.runLifecycle(); reg.runLifecycle(); assert.equal(reg.outbox.filter(x => x.kind === "final_warning").length, 1); assert.equal(s.status, "inactive_notice"); });
t("اليوم 43 لا حذف، واليوم 44 أرشفة", () => { const { reg, s, day } = lifeWorld(); for (const d of [30, 41, 43]) { day(d); reg.runLifecycle(); } assert.equal(s.status, "inactive_notice"); day(44); const r = reg.runLifecycle(); assert.equal(r.archived, 1); assert.equal(s.status, "archived"); });
t("الأرشفة: النطاق المستقل يُفصل ولا تُحذف ملكيته، والحساب والمقبض والطلبات باقية", () => { const { reg, s, a, day } = lifeWorld(); for (const d of [30, 41, 44]) { day(d); reg.runLifecycle(); } assert.equal(s.customDomain, null); assert.ok(reg.events.some(e => e.kind === "domain_detached" && e.detail.host === "shop.com")); assert.ok(reg.byHandle(a.handle)); assert.equal(reg.accounts.length, 1); assert.equal(s.retained.orders, 12); });
t("عودة النشاط خلال المهلة تلغي الحذف وتعيد النشاط", () => { const { reg, s, day } = lifeWorld(); day(30); reg.runLifecycle(); day(35); assert.deepEqual(reg.recordActivity(act("u1", "product_edit"), s.id, "product_edit"), { ok: true, counted: true }); assert.equal(s.status, "active"); assert.equal(s.deleteEligibleAt, null); assert.ok(reg.events.some(e => e.kind === "deletion_cancelled")); day(64); reg.runLifecycle(); assert.equal(s.status, "active"); day(65); reg.runLifecycle(); assert.equal(s.status, "inactive_notice"); });
t("عودة النشاط بعد التنبيه الأخير تلغي كل شيء ويعاد العدّ من جديد", () => { const { reg, s, day } = lifeWorld(); for (const d of [30, 41]) { day(d); reg.runLifecycle(); } day(42); reg.recordActivity(act("u1", "settings_edit"), s.id, "settings_edit"); assert.equal(s.finalWarnAt, null); day(44); reg.runLifecycle(); assert.equal(s.status, "active"); });
for (const kind of ["visit", "bot", "probe", "ping", "healthcheck", "login_only", "storefront_order"]) t(`«${kind}» لا يُعدّ نشاطاً`, () => { const { reg, s, day } = lifeWorld(); day(20); assert.equal(reg.recordActivity(act("u1", kind), s.id, kind).counted, false); day(30); reg.runLifecycle(); assert.equal(s.status, "inactive_notice"); });
t("إجراء إداري بلا مصادقة لا يُعدّ نشاطاً", () => { const { reg, s, day } = lifeWorld(); day(20); assert.equal(reg.recordActivity(act("u1", "admin_action", false), s.id, "admin_action").counted, false); day(30); reg.runLifecycle(); assert.equal(s.status, "inactive_notice"); });
t("نشاط من غير المالك/الموظف مرفوض ولا يُجدّد العدّاد", () => { const { reg, s, day } = lifeWorld(); mk(reg, "stranger"); day(20); assert.equal(reg.recordActivity(act("stranger"), s.id, "site_edit").error, "site_not_found"); day(30); reg.runLifecycle(); assert.equal(s.status, "inactive_notice"); });
t("موظف الحساب نشاطه يُحتسب", () => { const { reg, s, a, day } = lifeWorld(); a.staff.push("st1"); day(20); assert.equal(reg.recordActivity(act("st1"), s.id, "site_edit").counted, true); day(49); reg.runLifecycle(); assert.equal(s.status, "active"); });
t("تأخر المجدول 100 يوماً: تنبيه أولاً ولا حذف فوري", () => { const { reg, s, day } = lifeWorld(); day(100); reg.runLifecycle(); assert.equal(s.status, "inactive_notice"); assert.equal(s.deleteEligibleAt, T0 + 114 * DAY); });
t("لا حذف دون تنبيه أخير ولو تأخر المجدول حتى بعد الموعد", () => { const { reg, s, day } = lifeWorld(); day(100); reg.runLifecycle(); day(114); reg.runLifecycle(); assert.equal(s.status, "inactive_notice"); assert.equal(s.deleteEligibleAt, T0 + 117 * DAY); assert.ok(s.finalWarnAt); day(116); reg.runLifecycle(); assert.equal(s.status, "inactive_notice"); day(117); reg.runLifecycle(); assert.equal(s.status, "archived"); });
t("مسودة بلا نشاط تخضع للسياسة وتتحرر حصتها", () => { const { reg, day } = world(); mk(reg, "u1"); const s = reg.createSite("u1", {}).site; day(30); reg.runLifecycle(); assert.equal(s.status, "inactive_notice"); });
t("الموقع المحمي والمعلّق والمؤرشف خارج السياسة", () => { const { reg, s, day } = lifeWorld(); s.protected = true; day(500); assert.equal(reg.runLifecycle().notices, 0); s.protected = false; s.status = "suspended"; assert.deepEqual(evaluate(s, T0 + 500 * DAY, DEFAULTS), []); });
t("طلبات معلّقة تمنع الأرشفة (يبقى مؤهلاً مع تنبيه واحد للمنصة)", () => { const { reg, s, day } = lifeWorld(); s.blockers.pendingOrders = 2; for (const d of [30, 41, 44, 45, 50]) { day(d); reg.runLifecycle(); } assert.equal(s.status, "pending_deletion"); assert.equal(reg.events.filter(e => e.kind === "deletion_blocked").length, 1); assert.equal(reg.outbox.filter(x => x.kind === "deletion_blocked").length, 1); });
t("نزاع مفتوح أو دفعة غير مسوّاة يمنع الحذف أيضاً", () => { for (const k of ["openDisputes", "unsettledPayments"]) { const { reg, s, day } = lifeWorld(); s.blockers[k] = 1; for (const d of [30, 41, 44]) { day(d); reg.runLifecycle(); } assert.equal(s.status, "pending_deletion", k); } });
t("زوال العوائق يُكمل الأرشفة في التشغيل التالي", () => { const { reg, s, day } = lifeWorld(); s.blockers.pendingOrders = 1; for (const d of [30, 41, 44]) { day(d); reg.runLifecycle(); } s.blockers.pendingOrders = 0; day(46); reg.runLifecycle(); assert.equal(s.status, "archived"); });
t("عودة النشاط تلغي حالة pending_deletion المحجوبة", () => { const { reg, s, day } = lifeWorld(); s.blockers.pendingOrders = 1; for (const d of [30, 41, 44]) { day(d); reg.runLifecycle(); } reg.recordActivity(act("u1"), s.id, "site_edit"); assert.equal(s.status, "active"); assert.equal(s.blockedNotified, false); });
t("المحو النهائي بعد مهلة الاحتفاظ؛ الطلبات والحساب باقيان", () => { const { reg, s, a, day } = lifeWorld(); for (const d of [30, 41, 44]) { day(d); reg.runLifecycle(); } day(73); reg.runLifecycle(); assert.equal(s.status, "archived"); day(74); const r = reg.runLifecycle(); assert.equal(r.purged, 1); assert.equal(s.status, "purged"); assert.equal(s.retained.orders, 12); assert.ok(reg.byHandle(a.handle)); });
t("استعادة المؤرشف خلال المهلة", () => { const { reg, s, day } = lifeWorld(); for (const d of [30, 41, 44]) { day(d); reg.runLifecycle(); } day(50); assert.ok(reg.restoreSite("u1", s.id).ok); assert.equal(s.status, "active"); day(75); reg.runLifecycle(); assert.equal(s.status, "active"); });
t("لا استعادة لموقع محوّ أو لغير المالك", () => { const { reg, s, day } = lifeWorld(); mk(reg, "other"); for (const d of [30, 41, 44]) { day(d); reg.runLifecycle(); } assert.equal(reg.restoreSite("other", s.id).error, "site_not_found"); day(80); reg.runLifecycle(); assert.equal(reg.restoreSite("u1", s.id).error, "bad_state"); });
t("أرشفة التاجر نفسه محجوبة بالالتزامات المعلّقة", () => { const { reg, s } = lifeWorld(); s.blockers.openDisputes = 1; assert.equal(reg.archiveSite("u1", s.id).error, "has_pending_obligations"); assert.equal(s.status, "active"); });
t("تشغيل المجدول ثلاث مرات متتالية ينتج السجلات نفسها (إعادة محاولة آمنة)", () => { const a = lifeWorld(), b = lifeWorld(); for (const d of [30, 41, 44]) { a.day(d); a.reg.runLifecycle(); b.day(d); b.reg.runLifecycle(); b.reg.runLifecycle(); b.reg.runLifecycle(); } assert.deepEqual(a.reg.events.map(e => e.kind), b.reg.events.map(e => e.kind)); assert.equal(a.reg.outbox.length, b.reg.outbox.length); });
t("المهل قابلة للتعديل مركزياً (10 + 5 أيام)", () => { const { reg, s, day } = lifeWorld({ lifecycle: { inactiveDays: 10, graceDays: 5, finalWarnDays: 1, retentionDays: 7 } }); day(10); reg.runLifecycle(); assert.equal(s.deleteEligibleAt, T0 + 15 * DAY); day(14); reg.runLifecycle(); assert.ok(s.finalWarnAt); day(15); reg.runLifecycle(); assert.equal(s.status, "archived"); });
t("حساب نشط وحساب خامل لا يتداخلان", () => { const { reg, s, day } = lifeWorld(); mk(reg, "u2", "pro"); const s2 = reg.createSite("u2", { address: "other" }).site; reg.publishSite("u2", s2.id); day(20); reg.recordActivity(act("u2"), s2.id, "site_edit"); day(30); reg.runLifecycle(); assert.equal(s.status, "inactive_notice"); assert.equal(s2.status, "active"); });
t("سجل التدقيق يغطي التنبيه والأرشفة والاستعادة والإلغاء", () => { const { reg, s, day } = lifeWorld(); day(30); reg.runLifecycle(); reg.recordActivity(act("u1"), s.id, "site_edit"); day(70); reg.runLifecycle(); day(100); reg.runLifecycle(); day(111); reg.runLifecycle(); day(114); reg.runLifecycle(); reg.restoreSite("u1", s.id); const k = new Set(reg.events.map(e => e.kind)); for (const x of ["inactivity_notice", "deletion_cancelled", "final_warning", "site_archived", "site_restored"]) assert.ok(k.has(x), x); });

console.log(`\n${fails ? "فشل" : "نجح"} ${total - fails} من ${total}`);
process.exit(fails ? 1 : 0);
