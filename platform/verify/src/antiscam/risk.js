/* تقدير المخاطر: دالة نقية للتسجيل + استعلامات القائمة والملاحظات. القائمة ليست حظراً مطلقاً: لكل إدخال مصدر وتاريخ وانتهاء ومسار اعتراض. */
export function scoreRisk(s) {
  let score = 0; const sig = [];
  const add = (n, id) => { score += n; sig.push(id); };
  if (s.watchHit) add(3, "risk_list_watch");
  if (s.phoneOrders24h >= 8) add(4, "phone_many_sessions"); else if (s.phoneOrders24h >= 4) add(2, "phone_repeated_sessions");
  if (s.phoneOpenOther >= 2) add(2, "phone_concurrent_sessions"); else if (s.phoneOpenOther === 1) add(1, "phone_other_open_session");
  if (s.deviceDistinctPhones24h >= 3) add(3, "device_many_phones");
  if (s.phoneChallengeFails24h >= 2) add(3, "phone_challenge_failures"); else if (s.phoneChallengeFails24h === 1) add(1, "phone_challenge_failure");
  if (s.turnstile === "failed") add(4, "turnstile_failed");
  if (!s.googleOk && s.googleRequired) add(2, "google_missing");
  if (s.amountMinor >= 50_000_000) add(1, "high_amount");
  return { score, level: score >= 5 ? "high" : score >= 2 ? "medium" : "low", signals: sig };
}
export const otpRequired = (level, mode) => (mode === "always" ? true : mode === "never" ? level === "high" : level !== "low");     // never: لا OTP إلا عند الخطر العالي (لا يُلغى الأمان كلياً)

export async function riskListHit(ctx, kind, valueHash) {
  const now = ctx.now(); return ctx.db.all("SELECT * FROM vf_risk_list WHERE kind=? AND value_hash=? AND status='active' AND expires_at>? ORDER BY severity DESC", kind, valueHash, now);
}
export async function observe(ctx, order, kind, valueHash) { if (valueHash) await ctx.db.run("INSERT INTO vf_buyer_obs (kind,value_hash,order_id,merchant_id,at) VALUES (?,?,?,?,?)", kind, valueHash, order.id, order.merchant_id, ctx.now()); }
export async function gatherSignals(ctx, order, { phoneHash, fpHash }) {
  const since = ctx.now() - 86400, open = ctx.now() - 1800;
  const phoneOrders24h = phoneHash ? await ctx.db.val("SELECT COUNT(DISTINCT order_id) FROM vf_buyer_obs WHERE kind='phone' AND value_hash=? AND at>? AND order_id<>?", phoneHash, since, order.id) : 0;
  const phoneOpenOther = phoneHash ? await ctx.db.val("SELECT COUNT(DISTINCT o.id) FROM vf_orders o JOIN vf_buyer_obs b ON b.order_id=o.id AND b.kind='phone' AND b.value_hash=? WHERE o.id<>? AND o.state IN ('CREATED','IDENTITY_CHECKED','DEAL_MATCHED','PAYMENT_PENDING') AND o.created_at>?", phoneHash, order.id, open) : 0;
  const deviceDistinctPhones24h = fpHash ? await ctx.db.val("SELECT COUNT(DISTINCT p.value_hash) FROM vf_buyer_obs d JOIN vf_buyer_obs p ON p.order_id=d.order_id AND p.kind='phone' WHERE d.kind='device' AND d.value_hash=? AND d.at>?", fpHash, since) : 0;
  const phoneChallengeFails24h = phoneHash ? await ctx.db.val("SELECT COUNT(*) FROM vf_buyer_obs WHERE kind='challenge_fail' AND value_hash=? AND at>?", phoneHash, since) : 0;
  return { phoneOrders24h, phoneOpenOther, deviceDistinctPhones24h, phoneChallengeFails24h };
}
