/* تبديل الموقع داخل لوحة التاجر المركزية، خارج الواجهة: التحقق من الملكية في الخادم وبناء هوية اللوحة.
   ?site= قيمة غير موثوقة: تُحَل فقط بين مواقع الحساب نفسه؛ والمفقود والمملوك لغيره يعطيان الخطأ نفسه (منعاً للتعداد). */
import { normHost } from "./hosts.mjs";

export const DEFAULT_IDENTITY = Object.freeze({ name: "SABYOR", panelName: "SABYOR" });
const OWNER_IDENTITY_RE = /alyssum|أليسوم|saberbalbouzi|qvdaiundlkfbmjlummni/i;

export function panelIdentity(account, site, platformDomain = "sabyor.com") {
  if (!site) return { ...DEFAULT_IDENTITY, level: "account", domain: `${account.handle}.${platformDomain}`, site: null };
  const name = site.address || account.handle;
  return { name, panelName: site.displayName || name, level: "site", domain: `${name}.${platformDomain}`, site: site.id };
}
/** يولّد الجزء الخاص بالهوية من config.js (لا شيء من أليسوم ولا أسرار). SELLER دائماً false خارج لوحة المنصة. */
export function buildConfig(account, site, platformDomain = "sabyor.com") {
  const i = panelIdentity(account, site, platformDomain), custom = site && site.customDomain && site.customDomain.status === "connected" ? site.customDomain.host : null;
  const cfg = { SELLER: false, SITE: { name: i.name, panelName: i.panelName, domain: custom || i.domain }, LEVEL: i.level, SITE_ID: i.site };
  assertNoOwnerIdentity(cfg); return cfg;
}
export function assertNoOwnerIdentity(obj) { const s = JSON.stringify(obj); if (OWNER_IDENTITY_RE.test(s)) throw new Error("owner_identity_leak"); return true; }

/** لوحة التاجر المركزية: الفاعل = مالك الحساب أو موظفه بجلسة مصادَقة، والمضيف مقبض الحساب. */
export function authorizeDashboard(reg, { actor, host, siteParam }) {
  const label = normHost(host).replace("." + reg.platformDomain, "");
  const acc = reg.byHandle(label); if (!acc) return { ok: false, error: "not_found" };
  if (!actor || !actor.authenticated) return { ok: false, error: "unauthenticated" };
  if (actor.uid !== acc.ownerUid && !(acc.staff || []).includes(actor.uid)) return { ok: false, error: "forbidden" };
  const own = reg.sites.filter(s => s.accountId === acc.id && s.status !== "purged");
  let sel = null;
  if (siteParam) { sel = own.find(s => s.id === siteParam || s.address === siteParam) || null; if (!sel) return { ok: false, error: "site_not_found" }; }
  else if (own.length === 1) sel = own[0];                                // موقع واحد ⇒ يُحدَّد تلقائياً
  return { ok: true, account: { id: acc.id, handle: acc.handle }, selected: sel, sites: own.map(s => ({ id: s.id, address: s.address, displayName: s.displayName, status: s.status })), identity: panelIdentity(acc, sel, reg.platformDomain), config: buildConfig(acc, sel, reg.platformDomain) };
}
/** لوحة المنصة: sabyor.com/dashboard لمدير المنصة فقط. */
export const authorizePlatformAdmin = (actor, platformAdmins) => !!(actor && actor.authenticated && platformAdmins.includes(actor.uid));
