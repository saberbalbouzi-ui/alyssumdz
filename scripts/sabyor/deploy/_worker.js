// _worker.js (Cloudflare Pages، الوضع المتقدّم): يُنسخ إلى جذر حزمة sabyor.com. لا يغيّر المحتوى؛ فقط:
//  1) www.sabyor.com ← 301 إلى sabyor.com (مع المسار والاستعلام)
//  1ب) /apps/sabyour-verify (كتابة بديلة شائعة لاسم التطبيق) بالثلاث لغات وبأي شرطة طرفية ← 301 إلى /apps/sabyor-verify/ (الأساسي)
//  2) رؤوس أمان وتخزين مؤقت موحَّدة على كل استجابة (بدل _headers كي لا يختلف السلوك بين رفع الزِّب ورفع wrangler)
export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    if (u.hostname === "www.sabyor.com") { u.hostname = "sabyor.com"; return Response.redirect(u.toString(), 301); }
    const alias = /^\/((?:fr|ar)\/)?apps\/sabyour-verify\/?$/i.exec(u.pathname);
    if (alias) { u.pathname = "/" + (alias[1] ? alias[1].toLowerCase() : "") + "apps/sabyor-verify/"; return Response.redirect(u.toString(), 301); }
    const res = await env.ASSETS.fetch(request);
    const h = new Headers(res.headers);
    h.set("x-content-type-options", "nosniff");
    h.set("referrer-policy", "strict-origin-when-cross-origin");
    h.set("permissions-policy", "camera=(), microphone=(), geolocation=(), payment=()");
    const p = u.pathname;
    // frame-ancestors لا يعمل داخل meta؛ لا سياسة أخرى هنا (الصفحات تحمل سكربتات/أنماطاً مضمَّنة). المنع الكامل للتضمين إلا معاينات /demo/ فتُضمَّن من نطاق الموقع نفسه فقط (إطارا نموذج الطلب وصفحة الهبوط في /ecommerce/)
    h.set("content-security-policy", /^\/demo\//.test(p) ? "frame-ancestors 'self'" : "frame-ancestors 'none'");
    const ct = h.get("content-type") || "";
    if (p.startsWith("/assets/") || p.startsWith("/demo/assets/")) h.set("cache-control", "public, max-age=604800");
    else if (ct.includes("text/html")) h.set("cache-control", "public, max-age=300, must-revalidate");
    if (/^\/(dashboard|demo)(\/|$)|^\/(fr\/|ar\/)?account(\/|$)/.test(p)) h.set("x-robots-tag", "noindex, nofollow");
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  }
};
