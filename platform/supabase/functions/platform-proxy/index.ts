// وسيط منصة API لموقع Supabase: يربط لوحة التاجر بالمنصة دون أن يصل مفتاح الخادم إلى المتصفح.
// آمن: لا يعمل إلا لمدير مسجّل الدخول (is_admin بتوكن جلسته)، ومسارات مسموحة فقط، والمفتاح سرّ في الخادم.
// الأسرار: PLATFORM_URL (https://api.alyssumhub.fyi) و PLATFORM_KEY (pk_live_… لهذا الموقع).
// النشر: functions/deploy?slug=platform-proxy مع إطفاء Verify JWT (الدالة تتحقق بنفسها).
import { claimsFromStaffMe, isLauraPath, signActor } from "./laura-actor.ts";
const URL_ = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const PF = (Deno.env.get("PLATFORM_URL") ?? "").replace(/\/+$/, "");
const KEY = Deno.env.get("PLATFORM_KEY") ?? "";
// LAURA: سرّ توقيع الهوية المشترك مع الـWorker (LAURA_ACTOR_SECRET في الطرفين) + رقم مستأجر هذا الموقع في المنصة.
const ASECRET = Deno.env.get("LAURA_ACTOR_SECRET") ?? "";
const TID = Number(Deno.env.get("PLATFORM_TENANT_ID") ?? "0");
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
// (طريقة، مسار) المسموحة للتاجر. مسارات الإدارة /admin/* وتخزين التكاملات ممنوعة هنا.
const ALLOW: [string, RegExp][] = [
  ["GET", /^\/v1\/carts(\/stats)?$/],
  ["PATCH", /^\/v1\/carts\/\d{1,12}$/],
  ["DELETE", /^\/v1\/carts\/phone\/[0-9+]{8,16}$/],
  ["POST", /^\/v1\/events$/],
  ["PUT", /^\/v1\/catalog\/(products|coupons|shipping)$/],
  ["GET", /^\/v1\/(catalog\/products|orders|orders\/stats)$/],
  ["POST", /^\/v1\/fraud\/check$/],
  ["POST", /^\/v1\/payments\/(checkouts|setup)$/],
  ["GET", /^\/v1\/payments\/checkouts\/[A-Za-z0-9._:-]{1,80}$/],
  // الهَب المركزي للمصادر (Shopify/WooCommerce/Google Sheets): الأسرار تُرسل من اللوحة مرة واحدة وتُشفَّر في المنصة
  ["GET", /^\/v1\/sources(\/orders|\/stats)?$/],
  ["PUT", /^\/v1\/sources$/],
  ["POST", /^\/v1\/sources\/\d{1,12}\/(sync|pause)$/],
  ["DELETE", /^\/v1\/sources\/\d{1,12}$/],
  ["POST", /^\/v1\/sources\/orders\/\d{1,12}\/imported$/],
  // ماسح المنتجات المربحة: جلب AliExpress المخفّض + سعر السوق الجزائري + التنبيهات (قراءة/إعدادات/فحص يدوي)
  ["GET", /^\/v1\/sourcing\/(status|config|feed|alerts|credits)$/],
  ["PUT", /^\/v1\/sourcing\/config$/],
  // استيراد منتج AliExpress ببحث/رابط + محفوظات التاجر وسجل نشاطه (عزل بمفتاح التاجر في الخادم)
  ["POST", /^\/v1\/sourcing\/(import|search)$/],
  ["GET", /^\/v1\/scout\/(saved|activity)$/],
  ["PUT", /^\/v1\/scout\/saved$/],
  ["DELETE", /^\/v1\/scout\/saved\/\d{1,12}$/],
  ["POST", /^\/v1\/scout\/activity$/],
  ["POST", /^\/v1\/sourcing\/(scan|check|alerts\/seen)$/],
  ["GET", /^\/v1\/deals\/(affiliate|suppliers)$/],
  ["POST", /^\/v1\/deals\/(affiliate\/\d+\/click|suppliers\/\d+\/lead)$/],
  // Product Packs (حزم دراسات تجارية مدفوعة): للتاجر فقط التصفح والشراء والمحتوى المشترى. إدارة الحزم /admin/packs/* ممنوعة هنا عمداً (تحتاج ADMIN_TOKEN ولا يُمرَّر لمدير متجر).
  ["GET", /^\/v1\/packs$/],
  ["GET", /^\/v1\/packs\/(mine|\d+)$/],
  ["GET", /^\/v1\/packs\/mine\/\d+$/],
  ["POST", /^\/v1\/packs\/\d+\/buy$/],
  ["GET", /^\/v1\/ads\/(accounts|spend)$/],
  ["PUT", /^\/v1\/ads\/accounts$/],
  ["POST", /^\/v1\/ads\/accounts\/\d{1,12}\/(sync|pause)$/],
  ["DELETE", /^\/v1\/ads\/accounts\/\d{1,12}$/],
  // ربط Facebook بنقرة واحدة (OAuth): البدء/القائمة/ربط حساب/فصل — الرد من Facebook (callback) يصل المنصة مباشرة بلا وسيط
  ["GET", /^\/v1\/ads\/oauth$/],
  ["POST", /^\/v1\/ads\/oauth\/meta\/start$/],
  ["POST", /^\/v1\/ads\/oauth\/\d{1,12}\/link$/],
  ["DELETE", /^\/v1\/ads\/oauth\/\d{1,12}$/],
  // المحفظة (دفتر القيد المزدوج في المنصة): قراءة الأرصدة والضمان والدفتر، طلب سحب/إلغاؤه، شراء رصيد إعلانات. مسارات /admin/wallet/* ممنوعة هنا
  ["GET", /^\/v1\/wallet(\/ledger|\/escrow|\/withdrawals|\/ads-quote)?$/],
  ["POST", /^\/v1\/wallet\/(withdrawals|ads-topup)$/],
  ["DELETE", /^\/v1\/wallet\/withdrawals\/\d{1,12}$/],
  // شحن المحفظة (Chargily على حساب المنصة / حوالة CCP بإثبات) — الإشعار العام والاعتماد خارج الوسيط
  ["GET", /^\/v1\/wallet\/deposits$/],
  ["POST", /^\/v1\/wallet\/deposits$/],
  // سوق التسويق بالعمولة (مورّد/أفلييت): مسارات /admin/marketplace/* ممنوعة هنا
  ["GET", /^\/v1\/marketplace\/(products|catalog|imports|orders|wallet)$/],
  ["POST", /^\/v1\/marketplace\/(products|imports)$/],
  ["PATCH", /^\/v1\/marketplace\/(products|imports)\/\d{1,12}$/],
  ["POST", /^\/v1\/marketplace\/orders\/\d{1,12}\/status$/],
  // خدمات التسويق بعلامة بيضاء: قائمة الخدمات وشراؤها بالمحفظة وطلباتي (رد الوكالة يصل المنصة مباشرة بتوقيع، لا عبر هذا الوسيط)
  ["GET", /^\/v1\/agency\/(services|orders)$/],
  ["GET", /^\/v1\/agency\/orders\/\d{1,12}$/],
  ["POST", /^\/v1\/agency\/orders$/],
  // متجر التطبيقات (للتاجر فقط): التصفح والتثبيت وإعادة الربط وإلغاء التثبيت. مسارات المطوّر /dev/* وOAuth وكل /admin/appstore/* ممنوعة هنا
  ["GET", /^\/v1\/appstore\/apps(\/\d{1,12})?$/],
  ["GET", /^\/v1\/appstore\/apps\/\d{1,12}\/reviews$/],
  ["POST", /^\/v1\/appstore\/apps\/\d{1,12}\/review$/],
  // SABYOR Verify (تطبيق رسمي داخل Apps): بطاقة التطبيق، كتالوج الباقات والأرصدة، الشراء بـBaridiMob، طلباتي واستحقاقاتي، وفتح الخدمة بـSSO. الـWebhook الموقَّع (/v1/verify/webhook) وكل /admin/verify/* ممنوعة هنا عمداً
  ["GET", /^\/v1\/verify\/(app|catalog|entitlements)$/],
  ["GET", /^\/v1\/verify\/orders(\/[A-Za-z0-9._:-]{1,80})?$/],
  ["POST", /^\/v1\/verify\/(checkout|launch)$/],
  // المنتجات الرقمية: مخزن المفاتيح، الطلبات الرقمية، وإثباتات الدفع اليدوي (BaridiMob/CCP). الرابط العام للتنزيل والمفاتيح العامة لا تمرّ هنا
  ["GET", /^\/v1\/digital\/(keys|orders|assets|wa)$/],
  ["POST", /^\/v1\/digital\/(keys|assets)$/],
  ["PUT", /^\/v1\/digital\/wa$/],
  ["DELETE", /^\/v1\/digital\/keys\/[A-Za-z0-9._-]{1,80}$/],
  ["GET", /^\/v1\/digital\/orders\/[A-Za-z0-9._:-]{1,80}$/],
  ["POST", /^\/v1\/digital\/orders\/[A-Za-z0-9._:-]{1,80}\/(deliver|sent)$/],
  ["GET", /^\/v1\/payments\/manual$/],
  ["GET", /^\/v1\/payments\/manual\/\d{1,12}\/proof$/],
  ["POST", /^\/v1\/payments\/manual\/\d{1,12}\/(approve|reject)$/],
  ["POST", /^\/v1\/payments\/manual\/orders\/[A-Za-z0-9._:-]{1,80}\/approve$/],
  // بوابة المطوّر (تبويب «بوابة المطوّر»): تطبيقاتي وأسرارها وسجلّ التسليمات وإيراداتي وتوثيق النطاق. تعمل لمستأجر مفعَّل كمطوّر فقط (يتحقق الخادم)
  ["GET", /^\/v1\/appstore\/dev\/(apps|deliveries|earnings)$/],
  ["POST", /^\/v1\/appstore\/dev\/apps$/],
  ["PUT", /^\/v1\/appstore\/dev\/apps\/\d{1,12}$/],
  ["POST", /^\/v1\/appstore\/dev\/apps\/\d{1,12}\/(submit|rotate-secrets|verify-domain)$/],
  ["POST", /^\/v1\/appstore\/dev\/deliveries\/\d{1,12}\/retry$/],
  ["POST", /^\/v1\/appstore\/installations\/\d{1,12}\/refund$/],
  ["POST", /^\/v1\/appstore\/apps\/\d{1,12}\/install$/],
  ["GET", /^\/v1\/appstore\/installations$/],
  ["POST", /^\/v1\/appstore\/installations\/\d{1,12}\/authorize$/],
  ["DELETE", /^\/v1\/appstore\/installations\/\d{1,12}$/],
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!PF || !KEY) return json({ error: "not_configured" }, 503);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const method = String(b.method ?? "GET").toUpperCase(), path = String(b.path ?? "");
  const q = b.query && typeof b.query === "object" ? new URLSearchParams(Object.entries(b.query).map(([k, v]) => [k, String(v)])).toString() : "";
  const lauraReq = isLauraPath(method, path);
  let actorHdr = "";
  if (lauraReq) {
    // LAURA: المالك أو موظف نشط بدور؛ الصلاحيات من staff_me على الخادم (لا من المتصفح) وتُوقَّع للـWorker
    if (!ASECRET || !(TID > 0)) return json({ error: "laura_not_configured" }, 503);
    const me = await fetch(`${URL_}/rest/v1/rpc/staff_me`, { method: "POST", headers: { apikey: ANON, Authorization: req.headers.get("Authorization") ?? "", "Content-Type": "application/json" }, body: "{}" });
    if (!me.ok) return json({ error: "unauthorized" }, 401);
    const claims = claimsFromStaffMe(await me.json().catch(() => null), TID, Math.floor(Date.now() / 1000));
    if (!claims) return json({ error: "unauthorized" }, 401);
    actorHdr = await signActor(ASECRET, claims);
  } else {
    const adm = await fetch(`${URL_}/rest/v1/rpc/is_admin`, { method: "POST", headers: { apikey: ANON, Authorization: req.headers.get("Authorization") ?? "", "Content-Type": "application/json" }, body: "{}" });
    if (!adm.ok || (await adm.json()) !== true) return json({ error: "unauthorized" }, 401);
    if (!ALLOW.some(([m, re]) => m === method && re.test(path))) return json({ error: "path_not_allowed" }, 400);
  }
  try {
    const h: Record<string, string> = { Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
    if (b.idempotencyKey) h["Idempotency-Key"] = String(b.idempotencyKey).slice(0, 120);
    if (actorHdr) h["X-Laura-Actor"] = actorHdr;
    const r = await fetch(PF + path + (q ? "?" + q : ""), { method, headers: h, body: method === "GET" || method === "DELETE" || b.body == null ? undefined : JSON.stringify(b.body), redirect: "manual", signal: AbortSignal.timeout(30000) });
    let data: unknown = null; const t = (await r.text()).slice(0, 500000); try { data = JSON.parse(t); } catch { data = t; }
    return json({ ok: true, status: r.status, data });
  } catch (e) { return json({ error: "upstream_failed", detail: String(e).slice(0, 120) }, 502); }
});
