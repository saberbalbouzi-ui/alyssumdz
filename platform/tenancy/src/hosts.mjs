/* حل الطلب (مضيف + مسار) إلى «سطح» دون لمس أي ملف لوحة. الخريطة المعتمدة:
   sabyor.com → الموقع الرسمي ؛ sabyor.com/dashboard → إدارة المنصة ؛ user001.sabyor.com → مساحة/واجهة الموقع الأول ؛
   user001.sabyor.com/dashboard → لوحة التاجر المركزية ؛ boutique.sabyor.com → واجهة الموقع ؛
   boutique.com → واجهة الموقع بنطاق مستقل ؛ boutique.com/dashboard → مدخل بديل إلى لوحة التاجر المركزية مع تحديد الموقع. */
import { RESERVED } from "./address.mjs";

export const normHost = h => String(h || "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
export const isDash = p => /^\/dashboard(\/|$)/.test(String(p || "/").split("?")[0]);

function storefront(s) {
  if (s.status === "archived" || s.status === "purged") return { surface: "gone", status: 410 };
  if (s.status === "suspended") return { surface: "storefront", siteId: s.id, available: false, reason: "suspended", status: 503 };
  if (s.status === "draft" || s.status === "provisioning" || s.status === "requested") return { surface: "storefront", siteId: s.id, available: false, reason: "not_published", status: 404 };
  return { surface: "storefront", siteId: s.id, available: true, status: 200 };
}
const siteRef = s => s.address || s.id;

export function resolveRequest(reg, { host, path = "/" }) {
  const h = normHost(host), D = reg.platformDomain;
  if (h === D || h === "www." + D) return isDash(path) && h === D ? { surface: "platform_admin", requires: "platform_admin", status: 200 } : { surface: "marketing", status: 200 };
  if (h.endsWith("." + D)) {
    const label = h.slice(0, -(D.length + 1));
    if (label.includes(".") || RESERVED.includes(label)) return { surface: "reserved", status: 404 };
    const acc = reg.byHandle(label);
    if (acc) {
      if (isDash(path)) return { surface: "merchant_dashboard", accountId: acc.id, status: 200 };
      const hs = reg.handleSite(acc.id); return hs ? storefront(hs) : { surface: "workspace_home", accountId: acc.id, status: 200 };
    }
    const site = reg.byAddress(label);
    if (site) {
      const owner = reg.accounts.find(a => a.id === site.accountId);
      return isDash(path) ? { surface: "redirect", status: 302, location: `https://${owner.handle}.${D}/dashboard?site=${siteRef(site)}` } : storefront(site);
    }
    const rd = reg.redirectFor(label);                                   // عنوان قديم بعد إعادة التسمية: 301 إلى الجديد
    if (rd) { const s = reg.sites.find(x => x.id === rd.siteId); if (s && s.address && s.status !== "purged") return { surface: "redirect", status: 301, location: `https://${s.address}.${D}${isDash(path) ? "/dashboard" : ""}` }; }
    return { surface: "unknown", status: 404 };
  }
  const cs = reg.byCustomHost(h);                                        // نطاق مستقل: فقط بعد نجاح DNS وSSL
  if (cs) {
    const owner = reg.accounts.find(a => a.id === cs.accountId);
    return isDash(path) ? { surface: "redirect", status: 302, location: `https://${owner.handle}.${D}/dashboard?site=${siteRef(cs)}` } : storefront(cs);
  }
  return { surface: "unknown", status: 404 };
}
