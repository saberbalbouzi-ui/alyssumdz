// موزّع Sabyor: يحدّد الحساب/الموقع من اسم المضيف عبر tenancy_route (دالة علنية تعيد النوع والحالة فقط).
// الحالة الراهنة بصدق: لا محتوى متجر ولا لوحة تاجر تُخدَم هنا بعد؛ المضيف المعروف يعرض صفحة «قيد الإعداد» والمجهول 404.
// الجذر وwww وorigin يمرّون إلى الأصل (Pages) دون لمس. أي فشل في البحث ⇒ 503 بلا تخزين (لا تخمين).
const TTL = 20_000, UNKNOWN_TTL = 8_000, MEMO_MAX = 500, memo = new Map();
const PASS = h => ["", "www", "origin"].includes(h);

const T = {
  ar: { dir: "rtl", setup: ["قيد الإعداد", "هذا العنوان محجوز لموقع تاجر على Sabyor وما زال قيد التجهيز."], dash: ["لوحة التاجر قيد التجهيز", "لوحة الإدارة الخاصة بهذا الموقع لم تُفعَّل بعد. يمكنك متابعة طلبك من حسابك على Sabyor."],
    nf: ["العنوان غير مسجّل", "لا يوجد موقع بهذا العنوان على Sabyor."], gone: ["تم إغلاق هذا الموقع", "أُغلق الموقع صاحب هذا العنوان."], arch: ["الموقع مؤرشف", "أُرشف هذا الموقع لعدم النشاط، ويمكن لصاحبه استعادته من حسابه."],
    err: ["تعذّر التحقق الآن", "حدث خلل مؤقت. أعد المحاولة بعد قليل."], cta: "الذهاب إلى Sabyor", acct: "حسابي ومواقعي" },
  fr: { dir: "ltr", setup: ["En cours de préparation", "Cette adresse est réservée à la boutique d'un marchand Sabyor, encore en préparation."], dash: ["Tableau de bord en préparation", "Le tableau de bord de ce site n'est pas encore activé. Suivez votre demande depuis votre compte Sabyor."],
    nf: ["Adresse inconnue", "Aucun site n'existe à cette adresse sur Sabyor."], gone: ["Site fermé", "Le site de cette adresse a été fermé."], arch: ["Site archivé", "Ce site a été archivé pour inactivité; son propriétaire peut le restaurer depuis son compte."],
    err: ["Vérification impossible", "Incident temporaire. Réessayez dans un instant."], cta: "Aller sur Sabyor", acct: "Mon compte et mes sites" },
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const langOf = req => /^\s*fr/i.test(req.headers.get("accept-language") || "") ? "fr" : "ar";

export function page(lang, key, status, official, extra = {}) {
  const t = T[lang], [h, p] = t[key];
  const acct = key === "dash" || key === "setup" ? `<a class="b2" href="${esc(official)}/${lang}/account/sites/">${t.acct}</a>` : "";
  const html = `<!doctype html><html lang="${lang}" dir="${t.dir}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">` +
    `<title>${esc(h)} — Sabyor</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0b;color:#f4f4f4;font:16px/1.6 system-ui,sans-serif;text-align:center;padding:24px}` +
    `main{max-width:420px}h1{font-size:24px;margin:0 0 10px}p{font-size:15px;opacity:.8;margin:0 0 22px}.b,.b2{display:inline-block;padding:12px 22px;border-radius:14px;font-size:15px;text-decoration:none;margin:4px}` +
    `.b{background:linear-gradient(#effe17,#e2fe17);color:#1f2123;font-weight:700}.b2{border:1px solid #444;color:#f4f4f4}small{display:block;margin-top:26px;font-size:13px;opacity:.5}</style>` +
    `<body><main><h1>${esc(h)}</h1><p>${esc(p)}</p><a class="b" href="${esc(official)}/${lang}/">${t.cta}</a>${acct}<small>Sabyor</small></main></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex",
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", "x-content-type-options": "nosniff", ...extra } });
}

export async function lookup(host, env, now = Date.now()) {
  const m = memo.get(host); if (m && now - m.t < m.ttl) { memo.delete(host); memo.set(host, m); return m.v; }
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/tenancy_route`, { method: "POST", headers: { apikey: env.SUPABASE_KEY, "content-type": "application/json" }, body: JSON.stringify({ p_host: host }) });
  if (!r.ok) throw new Error("lookup_" + r.status);
  const v = await r.json(); if (!v || typeof v.kind !== "string") throw new Error("lookup_shape");
  memo.set(host, { t: now, v, ttl: v.kind === "unknown" ? UNKNOWN_TTL : TTL });
  while (memo.size > MEMO_MAX) memo.delete(memo.keys().next().value);
  return v;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), host = url.hostname.toLowerCase(), pd = String(env.PLATFORM_DOMAIN || "sabyor.com").toLowerCase();
    const official = env.OFFICIAL_URL || `https://${pd}`, lang = langOf(req);
    if (host === pd) return fetch(req);
    if (host.endsWith("." + pd) && PASS(host.slice(0, -pd.length - 1))) return fetch(req);
    let r; try { r = await lookup(host, env); } catch (_) { return page(lang, "err", 503, official, { "retry-after": "30" }); }
    if (r.kind === "unknown") return page(lang, "nf", 404, official);
    if (r.kind === "gone") return page(lang, "gone", 410, official);
    if (r.kind === "redirect" && /^[a-z0-9-]{3,30}$/.test(r.to || "")) return Response.redirect(`https://${r.to}.${pd}${url.pathname}${url.search}`, 301);
    if (r.kind === "site" || r.kind === "account") {
      if (r.state === "archived") return page(lang, "arch", 410, official);
      if (r.state === "closed") return page(lang, "gone", 410, official);
      const dash = url.pathname === "/dashboard" || url.pathname.startsWith("/dashboard/");
      return page(lang, dash ? "dash" : "setup", 200, official);
    }
    return page(lang, "nf", 404, official);
  },
};
