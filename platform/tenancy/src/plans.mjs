/* حدود الباقات: قابلة للتعديل من إعداد مركزي (saas_plans.max_sites لاحقاً) لا من الكود. null = حسب الاتفاق (يتطلب حداً مخصصاً صريحاً). */
export const DEFAULT_LIMITS = Object.freeze({ free: 1, starter: 3, pro: 10, business: 25, enterprise: null });

/* ما يُحتسب من الحصة: المسودة تُحتسب. لا يُحتسب: المحذوف نهائياً والمرفوض والملغى.
   المؤرشف يُحتسب حتى يُمحى نهائياً (قابل للاستعادة) فلا يُتحايل على الحد بالأرشفة ثم الاستعادة. */
export const COUNTED = Object.freeze(["draft", "requested", "provisioning", "active", "inactive_notice", "pending_deletion", "suspended", "archived"]);

export const countedSites = sites => sites.filter(s => COUNTED.includes(s.status));

/** الحد الفعلي: اشتراك منتهٍ ⇒ حد الباقة المجانية للإنشاء الجديد فقط (لا يُحذف شيء قائم). حدّ مخصص للحساب يتقدّم. */
export function effectiveLimit(account, limits = DEFAULT_LIMITS, now = Date.now()) {
  if (Number.isInteger(account.customLimit)) return account.customLimit;
  const sub = account.subscription || {};
  const expired = sub.endsAt != null && sub.endsAt <= now;
  const plan = expired || sub.active === false ? "free" : (account.plan || "free");
  if (!(plan in limits)) return limits.free;
  return limits[plan];                                    // null للمؤسسات بلا حد مخصص
}

/** قرار الإنشاء (يُنفَّذ في الخادم ولا تُعتمد الواجهة): ترقية تفتح، خفض أو انتهاء اشتراك يمنع الجديد فقط. */
export function canCreateSite(account, sites, limits = DEFAULT_LIMITS, now = Date.now()) {
  const limit = effectiveLimit(account, limits, now), used = countedSites(sites).length;
  if (limit === null) return { ok: false, error: "limit_not_configured", used, limit };
  if (used >= limit) return { ok: false, error: "site_limit_reached", used, limit };
  return { ok: true, used, limit };
}
