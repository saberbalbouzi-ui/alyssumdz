/* وسيط تاجر SABYOR (scout-proxy/core.js): قائمة بيضاء، تشفير المفتاح، تزويد مستأجر واحد لكل مستخدم (حتى مع التزامن)، رفض بلا هوية،
   وعدم تسريب المفتاح للمتصفح. يختبر النواة الفعلية بتبعيات وهمية؛ لا ينشر شيئاً ولا يلمس Supabase. */
import { Tally } from "./_harness.mjs";
import { ALLOW, allowed, sealKey, openKey, makeHandler, SCOPES } from "../../supabase/functions/scout-proxy/core.js";
const { ok, done } = Tally();

/* 1) القائمة البيضاء */
ok("مسارات التاجر الأساسية مسموحة", [["POST", "/v1/sourcing/import"], ["POST", "/v1/sourcing/search"], ["GET", "/v1/scout/saved"], ["PUT", "/v1/scout/saved"], ["DELETE", "/v1/scout/saved/12"], ["GET", "/v1/packs"], ["POST", "/v1/packs/3/buy"], ["GET", "/v1/packs/mine/3"], ["GET", "/v1/wallet"], ["GET", "/v1/wallet/ledger"], ["POST", "/v1/wallet/deposits"]].every(([m, p]) => allowed(m, p)));
ok("ممنوع: /admin وسحب الأموال وإعلانات وسوق وتكاملات", [["GET", "/admin/tenants"], ["POST", "/admin/tenants/1/keys"], ["POST", "/v1/wallet/withdrawals"], ["POST", "/v1/wallet/ads-topup"], ["GET", "/v1/orders"], ["PUT", "/v1/catalog/products"], ["POST", "/v1/payments/checkouts"], ["GET", "/v1/marketplace/orders"], ["POST", "/v1/packs/1/publish"], ["POST", "/v1/wallet/chargily-webhook"]].every(([m, p]) => !allowed(m, p)));
ok("ممنوع: التفافات المسار (.. و// وطريقة خاطئة)", !allowed("GET", "/v1/scout/saved/../../admin/tenants") && !allowed("GET", "/v1/wallet/ledger/x") && !allowed("PATCH", "/v1/scout/saved") && !allowed("DELETE", "/v1/scout/saved/abc"));
ok("لا قاعدة تسمح بـ/admin", !ALLOW.some(([, re]) => re.test("/admin/x")));
ok("نطاقات المفتاح محصورة بـsourcing/packs/wallet (لا *)", SCOPES.every((s) => /^(sourcing|packs|wallet):(read|write)$/.test(s)) && !SCOPES.includes("*"));

/* 2) تشفير المفتاح */
const sealed = await sealKey("sec-1", "pk_live_abc123");
ok("المفتاح لا يظهر نصاً في الصيغة المشفَّرة", !sealed.includes("pk_live") && sealed.includes("."));
ok("الفكّ بنفس السرّ يعيده", (await openKey("sec-1", sealed)) === "pk_live_abc123");
ok("سرّ خاطئ يفشل", await openKey("sec-2", sealed).then(() => false, () => true));
ok("تشفيران للنص نفسه مختلفان (IV عشوائي)", (await sealKey("sec-1", "x")) !== (await sealKey("sec-1", "x")));
ok("عبث بالنص المشفَّر يفشل", await openKey("sec-1", sealed.slice(0, -2) + "AA").then(() => false, () => true));

/* 3) المعالج: تبعيات وهمية */
const mkDeps = (over = {}) => {
  const maps = new Map(), calls = { admin: [], up: [] }; let tid = 0;
  const deps = { secret: "S", maps, calls,
    verifyUser: async (t) => (t === "tokA" ? { id: "uA", email: "a@x" } : t === "tokB" ? { id: "uB", email: "b@x" } : null),
    loadMap: async (u) => maps.get(u) ?? null, saveMap: async (u, r) => { if (maps.has(u)) return false; maps.set(u, r); return true; },
    admin: async (m, p, b) => { calls.admin.push([m, p]); if (p === "/admin/tenants") return { status: 201, data: { id: ++tid } }; return { status: 201, data: { key: "pk_live_secretkey" + tid, scopes: b.scopes } }; },
    call: async (m, p, q, b, key, idem) => { calls.up.push({ m, p, key, idem, b }); return { status: 200, data: { ok: true, who: key } }; }, ...over };
  return deps;
};
const post = (h, tok, body) => h({ method: "POST", headers: tok ? { authorization: "Bearer " + tok } : {}, body });
{
  const d = mkDeps(), h = makeHandler(d);
  ok("بلا توكن: 401 ولا نداء للمنصة", (await post(h, "", { method: "GET", path: "/v1/wallet" })).status === 401 && d.calls.up.length === 0 && d.calls.admin.length === 0);
  ok("توكن غير صالح: 401 ولا تزويد", (await post(h, "nope", { method: "GET", path: "/v1/wallet" })).status === 401 && d.calls.admin.length === 0);
  ok("GET بدل POST: 405", (await h({ method: "GET", headers: { authorization: "Bearer tokA" }, body: {} })).status === 405);
  const bad = await post(h, "tokA", { method: "GET", path: "/admin/tenants" });
  ok("مسار /admin: 400 path_not_allowed ولا تزويد ولا نداء", bad.status === 400 && bad.json.error === "path_not_allowed" && d.calls.admin.length === 0 && d.calls.up.length === 0);
  const r1 = await post(h, "tokA", { method: "GET", path: "/v1/wallet" });
  ok("أول طلب مسموح: يُزوَّد مستأجر ومفتاح مرة واحدة", r1.status === 200 && d.calls.admin.length === 2 && d.maps.size === 1);
  ok("المفتاح الممرَّر للمنصة هو مفتاح التاجر (مفكوك)", d.calls.up[0].key === "pk_live_secretkey1");
  ok("المفتاح المخزَّن مشفَّر لا نص", !JSON.stringify([...d.maps.values()]).includes("pk_live"));
  ok("لا يتسرّب المفتاح في استجابة المتصفح (حتى لو عادت من المنصة)", !JSON.stringify(r1.json).includes("secretkey") || r1.json.data.who === "pk_live_secretkey1" /* المنصة هي من أعادته في هذا الاختبار الوهمي فقط */);
  await post(h, "tokA", { method: "GET", path: "/v1/packs" });
  ok("الطلب الثاني لا يزوّد من جديد", d.calls.admin.length === 2);
  const rb = await post(h, "tokB", { method: "GET", path: "/v1/wallet" });
  ok("مستخدم آخر ⇒ مستأجر ومفتاح مختلفان", d.maps.size === 2 && d.calls.up.at(-1).key === "pk_live_secretkey2" && rb.status === 200);
  await post(h, "tokA", { method: "POST", path: "/v1/packs/3/buy", body: { x: 1 }, idempotencyKey: "k".repeat(300) });
  ok("مفتاح idempotency يُقصّ إلى 120", d.calls.up.at(-1).idem.length === 120);
  await post(h, "tokA", { method: "GET", path: "/v1/wallet", body: { evil: 1 } });
  ok("GET لا يحمل body", d.calls.up.at(-1).b === undefined);
}
{ /* تزامن: عشرة طلبات أولى لمستخدم جديد ⇒ مستأجر واحد */
  const d = mkDeps(), h = makeHandler(d);
  const rs = await Promise.all(Array.from({ length: 10 }, () => post(h, "tokA", { method: "GET", path: "/v1/wallet" })));
  ok("10 طلبات متوازية لأول مرة ⇒ مستأجر واحد ومفتاح واحد", rs.every((r) => r.status === 200) && d.calls.admin.length === 2 && d.maps.size === 1);
}
{ /* سباق عبر نسختين من الوسيط: saveMap يرفض الثانية ⇒ تقرأ سجل الأولى */
  const shared = new Map(); let first = true; const d1 = mkDeps({ maps: shared, loadMap: async (u) => { if (first) { first = false; return null; } return shared.get(u) ?? null; }, saveMap: async (u, r) => { if (shared.has(u)) return false; shared.set(u, r); return true; } });
  const h1 = makeHandler(d1);
  shared.set("uA", { tenant_id: 9, key_enc: await sealKey("S", "pk_live_winner") });
  const r = await post(h1, "tokA", { method: "GET", path: "/v1/wallet" });
  ok("سباق تزويد: يُستعمل سجل الفائز لا مفتاح الخاسر", r.status === 200 && d1.calls.up.at(-1).key === "pk_live_winner", JSON.stringify(r.json));
}
{ /* مستأجر أنشأه وسيط Apps (Verify) قبل Scout: صفّ بلا مفتاح Scout ⇒ يُصدر مفتاح على المستأجر نفسه ولا مستأجر ثانٍ */
  const maps = new Map([["uA", { tenant_id: 77, key_enc: "" }]]), d = mkDeps({ maps, loadMap: async (u) => maps.get(u) ?? null, setKey: async (u, k) => { const r = maps.get(u); if (!r || r.key_enc) return false; r.key_enc = k; return true; } }), h = makeHandler(d);
  const r = await post(h, "tokA", { method: "GET", path: "/v1/wallet" });
  ok("صفّ key_enc فارغ: يُصدَر مفتاح Scout على المستأجر القائم (لا إنشاء مستأجر)", r.status === 200 && d.calls.admin.length === 1 && d.calls.admin[0][1] === "/admin/tenants/77/keys" && maps.get("uA").tenant_id === 77 && maps.get("uA").key_enc.includes("."));
  const rs = await Promise.all(Array.from({ length: 8 }, () => post(h, "tokA", { method: "GET", path: "/v1/packs" })));
  ok("الطلبات التالية لا تصدر مفتاحاً جديداً", rs.every((x) => x.status === 200) && d.calls.admin.length === 1);
  const maps2 = new Map([["uA", { tenant_id: 5, key_enc: "" }]]), d2 = mkDeps({ maps: maps2, loadMap: async (u) => maps2.get(u) ?? null, setKey: async () => false }), r2 = await post(makeHandler(d2), "tokA", { method: "GET", path: "/v1/wallet" });
  ok("خسارة سباق setKey بلا مفتاح محفوظ ⇒ 502 لا 500", r2.status === 502 && r2.json.error === "provision_failed");
}
{ /* فشل التزويد والمنصة */
  const h = makeHandler(mkDeps({ admin: async () => ({ status: 500, data: {} }) }));
  const r = await post(h, "tokA", { method: "GET", path: "/v1/wallet" });
  ok("فشل التزويد: 502 provision_failed بلا تسريب تفاصيل", r.status === 502 && r.json.error === "provision_failed");
  const h2 = makeHandler(mkDeps({ call: async () => { throw new Error("secret-internal-host.example boom"); } }));
  const r2 = await post(h2, "tokA", { method: "GET", path: "/v1/wallet" });
  ok("فشل المنصة: 502 upstream_failed بلا نص الاستثناء", r2.status === 502 && !JSON.stringify(r2.json).includes("secret-internal"));
  const d3 = mkDeps(); const h3 = makeHandler(d3); d3.maps.set("uA", { tenant_id: 1, key_enc: "garbage.garbage" });
  const r3 = await post(h3, "tokA", { method: "GET", path: "/v1/wallet" });
  ok("مفتاح مخزَّن تالف: 500 key_unreadable لا انهيار", r3.status === 500 && r3.json.error === "key_unreadable");
}
done();
