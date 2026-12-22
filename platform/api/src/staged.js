/**
 * وحدات مرحلية: موجودة في الكود لكنها لا تُسجَّل في Worker إلا إذا وُجدت **كل** جداولها في القاعدة المربوطة.
 * الغاية: نشر الكود لا يفرض ترحيل جداول وحدة لم يُوافَق عليها بعد؛ كل وحدة تُفعَّل بترحيل جداولها وحده (انظر tools/deploy.mjs migrate).
 * فشل الفحص ← لا وحدات مرحلية (فشل مُغلَق) والباقي يعمل كما هو. الجداول المذكورة هنا يطابقها test/staged-modules.test.mjs بـschema.sql.
 */
export const STAGED = {
  sourcing: ["sc_items", "sc_market", "sc_runs", "sc_cfg", "sc_alerts"],
  "scout-deals": ["sd_aff_items", "sd_aff_clicks", "sd_aff_conversions", "sd_suppliers", "sd_sup_offers", "sd_sup_leads", "sd_sup_commissions"],
  "scout-ws": ["sc_saved", "sc_activity"],
  packs: ["pk_studies", "pk_study_versions", "pk_packs", "pk_pack_versions", "pk_purchases", "pk_entitlement_log"],
  laura: ["lr_pending", "lr_conv"],
  verify: ["pv_catalog", "pv_orders", "pv_events", "pv_entitlements", "pv_fin_log", "pv_links"],
};
const TTL_MS = 60_000, cache = new WeakMap();

/** يعيد معرّفات الوحدات المرحلية الجاهزة. d1 = ربط D1 الخام (prepare/bind/all). لا يرمي أبداً. */
export async function readyStaged(d1, now = Date.now()) {
  const hit = d1 && typeof d1 === "object" ? cache.get(d1) : null; if (hit && now - hit.t < TTL_MS) return hit.ready;
  let ready = new Set();
  try {
    const names = Object.values(STAGED).flat(), r = await d1.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name IN (${names.map(() => "?").join(",")})`).bind(...names).all();
    const have = new Set((r?.results ?? []).map((x) => x.name)); ready = new Set(Object.keys(STAGED).filter((id) => STAGED[id].every((t) => have.has(t))));
  } catch { ready = new Set(); }
  if (d1 && typeof d1 === "object") cache.set(d1, { t: now, ready });
  return ready;
}
