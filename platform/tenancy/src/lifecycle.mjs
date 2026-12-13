/* سياسة عدم النشاط 30 + 14: منطق نقي بوقت مُحقَن. لا قاعدة ولا مجدول هنا. */
export const DAY = 86400000;
export const DEFAULTS = Object.freeze({ inactiveDays: 30, graceDays: 14, finalWarnDays: 3, retentionDays: 30 });

/* نشاط مؤهل: إجراء إداري فعلي من التاجر أو موظفه بجلسة مصادَقة. لا تُعدّ الزيارات ولا الروبوتات ولا الفحص الآلي
   ولا النبضة العامة ولا مجرد فتح صفحة الدخول. */
export const QUALIFYING = Object.freeze(["site_edit", "product_edit", "settings_edit", "admin_action"]);
export const NON_QUALIFYING = Object.freeze(["visit", "bot", "probe", "ping", "healthcheck", "login_only", "storefront_order"]);
export const isQualifying = (kind, authenticated) => !!authenticated && QUALIFYING.includes(kind);

/* حالات تخضع لسياسة عدم النشاط. الموقع المحمي (protected) والمعلّق للاشتراك والمؤرشف خارجها. */
const WATCHED = ["draft", "active", "inactive_notice", "pending_deletion"];

export const baseline = s => s.lastAdminActivityAt ?? s.createdAt;
export const hasBlockers = s => ["pendingOrders", "openDisputes", "unsettledPayments"].some(k => (s.blockers && s.blockers[k]) > 0);

/** يقيّم موقعاً ولا يغيّره: يعيد قائمة إجراءات حتمية وغير مكررة. last* تمنع تكرار التنبيه (idempotent). */
export function evaluate(site, now, cfg = DEFAULTS) {
  if (site.protected || !WATCHED.includes(site.status)) return [];
  const acts = [], idle = now - baseline(site);
  if (site.status === "draft" || site.status === "active") {
    if (idle >= cfg.inactiveDays * DAY) acts.push({ type: "notice", deleteEligibleAt: now + cfg.graceDays * DAY });
    return acts;
  }
  // inactive_notice | pending_deletion : المسار يعتمد على تاريخ التنبيه المخزَّن لا على now (ثابت عند تأخر المجدول)
  const eligible = site.deleteEligibleAt, warnAt = eligible - cfg.finalWarnDays * DAY;
  if (site.status === "inactive_notice") {
    if (!site.finalWarnAt) {                        // لا حذف قبل تنبيه أخير بثلاثة أيام على الأقل، حتى لو تأخر المجدول
      if (now >= warnAt) acts.push({ type: "final_warning", postponeTo: now >= eligible ? now + cfg.finalWarnDays * DAY : null });
      return acts;
    }
    if (now < eligible) return acts;
    acts.push({ type: "mark_pending" });
  }
  if (hasBlockers(site)) { if (!site.blockedNotified) acts.push({ type: "blocked" }); }
  else acts.push({ type: "archive" });
  return acts;
}
