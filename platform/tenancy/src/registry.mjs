/* نموذج مرجعي تنفيذي لمنطق المستأجرين (حساب ← مواقع ← نطاقات ← دورة حياة) في الذاكرة.
   هو «المواصفة القابلة للتشغيل» التي تُترجم لاحقاً إلى SQL/دوال خادم؛ لا قاعدة بيانات ولا شبكة هنا.
   كل عملية تتحقق من ملكية الفاعل في الخادم (لا اعتماد على الواجهة). */
import { allocateHandle, makeSequence } from "./handle.mjs";
import { validateAddress } from "./address.mjs";
import { canCreateSite, countedSites, COUNTED, DEFAULT_LIMITS } from "./plans.mjs";
import { DAY, DEFAULTS, evaluate, hasBlockers, isQualifying } from "./lifecycle.mjs";

export const RENAME_LIMIT = 3, RENAME_WINDOW_DAYS = 30, REDIRECT_DAYS = 90;
const err = (error, extra) => ({ ok: false, error, ...(extra || {}) });

export function createRegistry({ now = () => Date.now(), limits = DEFAULT_LIMITS, lifecycle = DEFAULTS, platformDomain = "sabyor.com" } = {}) {
  const accounts = [], sites = [], events = [], outbox = [], redirects = [];
  const seq = makeSequence(0); let ids = 0;
  const nid = p => p + "_" + (++ids);
  const ev = (kind, o) => events.push({ at: now(), kind, ...o });
  const queue = (dedupe, kind, site, vars) => { if (outbox.some(x => x.dedupe === dedupe)) return false; outbox.push({ dedupe, kind, siteId: site.id, accountId: site.accountId, vars, at: now() }); return true; };

  const accountOf = uid => accounts.find(a => a.ownerUid === uid || (a.staff || []).includes(uid));
  const siteOwned = (uid, id) => { const a = accountOf(uid); const s = a && sites.find(x => x.id === id && x.accountId === a.id); return s ? { a, s } : null; };
  const subTaken = label => sites.some(s => s.address === label && s.status !== "purged") || accounts.some(a => a.handle === label)
    || redirects.some(r => r.from === label && r.until > now());
  const iso = t => new Date(t).toISOString().slice(0, 10);

  function registerAccount({ uid, email }) {
    const ex = accounts.find(a => a.ownerUid === uid); if (ex) return { ok: true, account: ex, existed: true };
    const handle = allocateHandle(seq, h => subTaken(h));
    const account = { id: nid("acc"), ownerUid: uid, email, handle, plan: "free", subscription: { active: true, endsAt: null }, customLimit: null, staff: [], createdAt: now() };
    accounts.push(account); ev("account_created", { accountId: account.id, detail: { handle } });
    return { ok: true, account };
  }

  function createSite(uid, { displayName = "", address = "" } = {}) {
    const a = accountOf(uid); if (!a || a.ownerUid !== uid) return err("forbidden");
    const lim = canCreateSite(a, sites.filter(s => s.accountId === a.id), limits, now()); if (!lim.ok) return err(lim.error, { used: lim.used, limit: lim.limit });
    const usesHandle = sites.some(s => s.accountId === a.id && s.address == null && COUNTED.includes(s.status));
    const wantsAddress = String(address || "").trim() !== "";
    let addr = null;
    if (wantsAddress || usesHandle) {                                   // الموقع الأول بلا عنوان يأخذ المقبض؛ أي إضافي يتطلب عنواناً لاتينياً
      const v = validateAddress(address, { isTaken: subTaken }); if (!v.ok) return err(v.error);
      addr = v.value;
    }
    const t = now();
    const site = { id: nid("site"), accountId: a.id, displayName: String(displayName || "").trim(), address: addr, status: "draft", createdAt: t,
      lastAdminActivityAt: null, deleteEligibleAt: null, inactivityNoticeAt: null, finalWarnAt: null, blockedNotified: false, archivedAt: null,
      customDomain: null, renames: [], blockers: { pendingOrders: 0, openDisputes: 0, unsettledPayments: 0 }, retained: { orders: 0 } };
    sites.push(site); ev("site_created", { siteId: site.id, accountId: a.id, actor: uid });
    return { ok: true, site };
  }

  function publishSite(uid, id) { const o = siteOwned(uid, id); if (!o) return err("site_not_found"); if (o.s.status !== "draft") return err("bad_state"); o.s.status = "active"; o.s.lastAdminActivityAt = now(); ev("site_published", { siteId: id, accountId: o.a.id, actor: uid }); return { ok: true, site: o.s }; }

  function setAddress(uid, id, address) {
    const o = siteOwned(uid, id); if (!o || o.a.ownerUid !== uid) return err("site_not_found");
    const t = now(), recent = o.s.renames.filter(x => t - x < RENAME_WINDOW_DAYS * DAY).length;
    if (recent >= RENAME_LIMIT) return err("rename_limit");
    const v = validateAddress(address, { isTaken: l => l !== o.s.address && subTaken(l) }); if (!v.ok) return err(v.error);
    if (v.value === o.s.address) return err("unchanged");
    const from = o.s.address ?? o.a.handle;
    if (o.s.address != null) redirects.push({ from, siteId: o.s.id, until: t + REDIRECT_DAYS * DAY });   // العنوان القديم يحوّل 301 ويُحجز 90 يوماً (المقبض يبقى للحساب)
    else redirects.push({ from, siteId: o.s.id, until: t + REDIRECT_DAYS * DAY, handle: true });
    o.s.address = v.value; o.s.renames.push(t); ev("site_renamed", { siteId: id, accountId: o.a.id, actor: uid, detail: { from, to: v.value } });
    return { ok: true, site: o.s };
  }

  /* نطاق مستقل: لا يُنشئ موقعاً ولا يستهلك حصة؛ فريد عالمياً؛ جاهز فقط بعد DNS وSSL معاً */
  function attachCustomDomain(uid, id, host) {
    const o = siteOwned(uid, id); if (!o || o.a.ownerUid !== uid) return err("site_not_found");
    const h = String(host || "").trim().toLowerCase().replace(/\.$/, "");
    if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(h)) return err("domain_invalid");
    if (h === platformDomain || h.endsWith("." + platformDomain)) return err("domain_reserved");
    if (sites.some(s => s.customDomain && s.customDomain.host === h && s.status !== "purged")) return err("domain_taken");
    o.s.customDomain = { host: h, dns: false, ssl: false, status: "pending_dns" }; ev("domain_attached", { siteId: id, accountId: o.a.id, actor: uid, detail: { host: h } });
    return { ok: true, site: o.s };
  }
  function verifyDomain(id, { dns, ssl }) {
    const s = sites.find(x => x.id === id); if (!s || !s.customDomain) return err("no_domain");
    Object.assign(s.customDomain, { dns: !!dns, ssl: !!ssl }); s.customDomain.status = dns && ssl ? "connected" : (dns ? "pending_ssl" : "pending_dns");
    return { ok: true, status: s.customDomain.status };
  }

  /* نشاط التاجر: فقط إجراء إداري فعلي بجلسة مصادَقة من المالك/الموظف. يلغي أي حذف قيد الانتظار تلقائياً. */
  function recordActivity(actor, id, kind) {
    const o = actor && siteOwned(actor.uid, id); if (!o) return err("site_not_found");
    if (!isQualifying(kind, actor.authenticated)) return { ok: true, counted: false };
    const s = o.s; s.lastAdminActivityAt = now();
    if (s.status === "inactive_notice" || s.status === "pending_deletion") {
      s.status = "active"; Object.assign(s, { deleteEligibleAt: null, inactivityNoticeAt: null, finalWarnAt: null, blockedNotified: false });
      ev("deletion_cancelled", { siteId: s.id, accountId: o.a.id, actor: actor.uid, detail: { kind } });
    }
    return { ok: true, counted: true };
  }

  function archiveSite(uid, id) {
    const o = siteOwned(uid, id); if (!o || o.a.ownerUid !== uid) return err("site_not_found");
    if (hasBlockers(o.s)) return err("has_pending_obligations");
    return doArchive(o.s, o.a, uid) ? { ok: true, site: o.s } : err("bad_state");
  }
  function doArchive(s, a, actor) {
    if (!["draft", "active", "inactive_notice", "pending_deletion", "suspended"].includes(s.status)) return false;
    s.status = "archived"; s.archivedAt = now();
    if (s.customDomain) { ev("domain_detached", { siteId: s.id, accountId: a.id, detail: { host: s.customDomain.host } }); s.customDomain = null; }   // يُفصل الربط فقط، لا تُحذف ملكية النطاق
    ev("site_archived", { siteId: s.id, accountId: a.id, actor: actor || "lifecycle" });
    queue("archived:" + s.id + ":" + iso(s.archivedAt), "archived", s, { name: s.displayName || s.address || a.handle, purgeAfter: iso(s.archivedAt + lifecycle.retentionDays * DAY) });
    return true;
  }
  function restoreSite(uid, id) {
    const o = siteOwned(uid, id); if (!o || o.a.ownerUid !== uid) return err("site_not_found");
    if (o.s.status !== "archived") return err("bad_state");
    o.s.status = "active"; o.s.archivedAt = null; o.s.lastAdminActivityAt = now(); Object.assign(o.s, { deleteEligibleAt: null, inactivityNoticeAt: null, finalWarnAt: null, blockedNotified: false });
    ev("site_restored", { siteId: id, accountId: o.a.id, actor: uid }); return { ok: true, site: o.s };
  }

  /* المجدول: يُستدعى دورياً (آمن لإعادة التشغيل: التنبيهات بمفتاح dedupe والإجراءات تعتمد على الحالة المخزَّنة) */
  function runLifecycle() {
    const t = now(), out = { notices: 0, finalWarnings: 0, pending: 0, archived: 0, blocked: 0, purged: 0 };
    for (const s of sites) {
      const a = accounts.find(x => x.id === s.accountId), nm = () => s.displayName || s.address || a.handle;
      if (s.status === "archived" && t >= s.archivedAt + lifecycle.retentionDays * DAY) { s.status = "purged"; ev("site_purged", { siteId: s.id, accountId: a.id }); out.purged++; continue; }   // الطلبات والسجلات المالية تبقى (retained) ولا تُمحى
      for (const act of evaluate(s, t, lifecycle)) {
        if (act.type === "notice") { s.status = "inactive_notice"; s.inactivityNoticeAt = t; s.deleteEligibleAt = act.deleteEligibleAt; ev("inactivity_notice", { siteId: s.id, accountId: a.id, detail: { deleteEligibleAt: iso(act.deleteEligibleAt) } }); if (queue("notice:" + s.id + ":" + iso(t), "inactivity_notice", s, { name: nm(), deleteDate: iso(act.deleteEligibleAt) })) out.notices++; }
        else if (act.type === "final_warning") { s.finalWarnAt = t; if (act.postponeTo) s.deleteEligibleAt = act.postponeTo; ev("final_warning", { siteId: s.id, accountId: a.id, detail: { deleteEligibleAt: iso(s.deleteEligibleAt) } }); if (queue("final:" + s.id + ":" + iso(t), "final_warning", s, { name: nm(), deleteDate: iso(s.deleteEligibleAt) })) out.finalWarnings++; }
        else if (act.type === "mark_pending") { s.status = "pending_deletion"; out.pending++; ev("pending_deletion", { siteId: s.id, accountId: a.id }); }
        else if (act.type === "blocked") { s.blockedNotified = true; ev("deletion_blocked", { siteId: s.id, accountId: a.id, detail: { blockers: { ...s.blockers } } }); queue("blocked:" + s.id, "deletion_blocked", s, { name: nm() }); out.blocked++; }
        else if (act.type === "archive") { if (doArchive(s, a)) out.archived++; }
      }
    }
    return out;
  }

  const listSites = uid => { const a = accountOf(uid); return a ? sites.filter(s => s.accountId === a.id && s.status !== "purged") : []; };
  return {
    registerAccount, createSite, publishSite, setAddress, attachCustomDomain, verifyDomain, recordActivity, archiveSite, restoreSite, runLifecycle, listSites,
    accountOf, siteOwned, accounts, sites, events, outbox, redirects, limits, platformDomain,
    byHandle: h => accounts.find(a => a.handle === h) || null,
    byAddress: l => sites.find(s => s.address === l && s.status !== "purged") || null,
    byCustomHost: h => sites.find(s => s.customDomain && s.customDomain.host === h && s.customDomain.status === "connected" && s.status !== "purged") || null,
    handleSite: accId => sites.find(s => s.accountId === accId && s.address == null && s.status !== "purged") || null,
    redirectFor: l => redirects.find(r => r.from === l && r.until > now()) || null,
    quota: uid => { const a = accountOf(uid); return a ? canCreateSite(a, sites.filter(s => s.accountId === a.id), limits, now()) : null; },
    counted: uid => { const a = accountOf(uid); return a ? countedSites(sites.filter(s => s.accountId === a.id)).length : 0; }
  };
}
