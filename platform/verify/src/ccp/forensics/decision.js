/* محرك القرار المركزي لوصل CCP — لا يعتمد على نتيجة واحدة ولا على مجموع نقاط.
 * كل شرط إلزامي يُقيَّم مستقلاً ويُنتج مرشّح قرار؛ يُختار الأعلى أولوية: DUPLICATE > TAMPERING > THIRD_PARTY > MISMATCH > RECAPTURE > REVIEW > VERIFIED.
 * قاعدة «القراءة المؤكَّدة»: لا يُرفض وصل على حقل إلا إذا أكّده قارئ ثانٍ (Vision) أو تكرّر القرار نفسه في إثباتين مستقلين لنفس الطلب،
 * وإلا فالقرار إعادة تصوير (خطأ OCR لا يجوز أن يرفض زبوناً صادقاً نهائياً). VERIFIED ليس تأكيداً مصرفياً لوصول المال. */
import { compareNames } from "./names.js";

export const VERDICTS = ["VERIFIED", "REJECTED_THIRD_PARTY", "REJECTED_MISMATCH", "REJECTED_TAMPERING", "REJECTED_DUPLICATE", "RECAPTURE_REQUIRED", "REVIEW_REQUIRED"];
const PRI = { REJECTED_DUPLICATE: 6, REJECTED_TAMPERING: 5, REJECTED_THIRD_PARTY: 4, REJECTED_MISMATCH: 3, RECAPTURE_REQUIRED: 2, REVIEW_REQUIRED: 1, VERIFIED: 0 };
const RECAPTURE_ONLY = new Set(["screen_recapture"]);
/** مراجعة سببها سياسة أو غياب قارئ ثانٍ فقط: قرار التاجر. أي دليل فحص جنائي = لا يقرّره إلا مشغّل المنصة */
const POLICY_ONLY = new Set(["visual_check_unavailable", "merchant_policy_review"]);

/** i: مدخلات نقية (انظر index.js). prior: أسباب قرارات الإثباتات السابقة لنفس الطلب. */
export function decideForensic(i) {
  const cands = [], checks = [], c = (id, ok, detail) => checks.push({ id, ok: !!ok, ...(detail != null ? { detail } : {}) }), add = (v, reason, extra) => cands.push({ v, reason, ...extra });
  const prior = new Set((i.prior ?? []).flatMap((p) => p.reasons ?? []));
  const hasVision = !!i.cross?.available;
  // مُساعد: رفض مشروط بتأكيد القراءة وإلا إعادة تصوير. persistKey يُسجَّل ضمن reasons ليُرى في المحاولة التالية.
  const rejectOrRecapture = (verdict, reason, field) => { const pk = `${reason}`; if (hasVision ? i.cross.fields[field] === "agree" : prior.has(pk)) add(verdict, reason); else if (hasVision && i.cross.fields[field] === "disagree") add("RECAPTURE_REQUIRED", "readers_disagree", { field }); else add("RECAPTURE_REQUIRED", reason + "_unconfirmed", { persist: pk }); };

  // ── 0) تكرار (يُحسم قبل كل شيء) ──
  if (i.replay?.exact) add("REJECTED_DUPLICATE", i.replay.exact);
  else if (i.replay?.content_near) add("REJECTED_DUPLICATE", "near_duplicate_same_content");
  else if (i.replay?.near_only) add("REVIEW_REQUIRED", "near_duplicate_image");
  c("not_duplicate", !i.replay?.exact && !i.replay?.content_near, i.replay ? { near: i.replay.near_count ?? 0 } : null);

  // ── 1) قابلية القراءة ──
  const q = (i.ocr.confidence ?? 0) >= i.sys.ocr_min_confidence && (i.ocr.text ?? "").length >= 20;
  c("image_decodable", !i.img.error, i.img.error ?? null); c("ocr_quality", q, { confidence: i.ocr.confidence ?? null });
  if (i.img.error) add("RECAPTURE_REQUIRED", i.img.error.startsWith("too_large") ? "image_too_large" : "image_unreadable");
  if (i.img.flags?.includes("png_screenshot_like")) add("RECAPTURE_REQUIRED", "screenshot_not_accepted");
  if (i.img.flags?.includes("low_resolution")) add("RECAPTURE_REQUIRED", "low_resolution");
  if (!q) add("RECAPTURE_REQUIRED", "ocr_inconclusive");

  // ── 2) تلاعب: بكسلات + ملف + بنية ──
  const sig = [...(i.tamper?.signals ?? []), ...(i.meta?.signals ?? [])];
  // غياب الختم ليس دليلاً: كاشف الختم يخطئ على الأختام المتقطعة الباهتة في الصور الحقيقية، والختم اختياري في بعض المكاتب
  if (i.img.exif_at != null && i.img.exif_at < i.startAt - 3600) sig.push({ id: "photo_older_than_session", level: "moderate", score: 1 });
  if (i.stamp?.box) for (const s of sig) if (s.box && ["noise_clean_region", "copy_move", "jpeg_grid_misaligned"].includes(s.id) && overlaps(s.box, i.stamp.box)) { s.on = "stamp"; if (s.level !== "strong") s.level = s.level === "weak" ? "moderate" : "strong"; }
  // إعادة تصوير شاشة تُنتج بطبيعتها اختلال شبكة JPEG وضجيجاً وبهتاناً موضعياً: لا تُعدّ هذه إشارات تلاعب (النتيجة إعادة تصوير فقط)
  const screen = sig.some((s) => s.id === "screen_recapture"), PIXEL_NOISY = new Set(["jpeg_grid_misaligned", "local_blur", "noise_excess_region", "noise_clean_region", "ink_too_uniform"]), pool = screen ? sig.filter((s) => !PIXEL_NOISY.has(s.id)) : sig;
  const strong = pool.filter((s) => s.level === "strong" && !RECAPTURE_ONLY.has(s.id)), moder = pool.filter((s) => s.level === "moderate" && !RECAPTURE_ONLY.has(s.id)), weak = pool.filter((s) => s.level === "weak");
  c("tamper_signals", strong.length === 0 && moder.length === 0, { strong: strong.map((s) => s.id), moderate: moder.map((s) => s.id), weak: weak.length });
  if (sig.some((s) => s.id === "screen_recapture")) add("RECAPTURE_REQUIRED", "screen_recapture");
  // رفض نهائي بتلاعب يلزمه دليل حتمي (تعارض الصورة المصغّرة) أو كاشفان قويان مختلفان؛ إشارة بكسلات قوية واحدة = مراجعة مقيَّدة.
  // السبب (قياس على وصولات حقيقية معاد ضغطها): إشارة واحدة أخطأت في وصل أصلي من كل عشرة، والرفض الخاطئ أغلى من التحويل إلى مشغّل.
  const DETERMINISTIC = new Set(["exif_thumbnail_mismatch"]), strongIds = [...new Set(strong.map((s) => s.id))];
  if (strong.some((s) => DETERMINISTIC.has(s.id)) || strongIds.length >= 2) add("REJECTED_TAMPERING", strong[0].id, { ids: strongIds });
  else if (strong.length) add("REVIEW_REQUIRED", "forensic_" + strong[0].id, { ids: strongIds });
  else if (moder.length >= 2) add("REVIEW_REQUIRED", "forensic_multiple_moderate", { ids: moder.map((s) => s.id) });
  else if (moder.length === 1) add("REVIEW_REQUIRED", "forensic_" + moder[0].id);
  else if (new Set(weak.filter((s) => s.id !== "ink_too_uniform" && !s.ignored).map((s) => s.id)).size >= 3) add("REVIEW_REQUIRED", "forensic_weak_cluster");
  // اتساق بنية الوثيقة: تناقض بين حقول مرتبطة (بقراءتين متفقتين أو تكرار) = تلاعب
  for (const inc of i.structure?.inconsistencies ?? []) { const key = "structure_" + inc.kind, both = hasVision ? inc.fields.every((f) => (i.cross.fields[f] ?? "agree") !== "disagree") && (i.cross.agree.length > 0) : prior.has(key); if (both) add("REJECTED_TAMPERING", key); else add("RECAPTURE_REQUIRED", key + "_unconfirmed", { persist: key }); }
  c("structure", (i.structure?.inconsistencies ?? []).length === 0, { template: i.structure?.template ?? false, score: i.structure?.score ?? null });

  // ── 2ب) الإثبات الحي: ثلاثة إطارات من جلسة كاميرا واحدة. اسم الجهاز إشارة مخاطر لا يرفض وحده؛ يُجمع مع ثبات الإطارات فقط ──
  if (i.live) {
    const L = i.live, X = L.cross ?? {}, virt = L.device?.risk === "virtual_label";
    c("live_frames", L.frames === 3, { frames: L.frames }); c("live_device", true, { risk: L.device?.risk ?? "unknown" });
    if (L.frames !== 3) add("RECAPTURE_REQUIRED", "frames_incomplete");
    c("live_angle_changed", !!X.angle_changed, X.pairs?.["1-2"] ?? null);
    if (X.static && virt) add("REVIEW_REQUIRED", "live_virtual_camera_static"); else if (!X.angle_changed) add("RECAPTURE_REQUIRED", "angle_not_changed");
    c("live_detail_closer", !!X.detail_closer, X.pairs?.["1-3"] ?? null); if (!X.detail_closer) add("RECAPTURE_REQUIRED", "detail_not_closer");
    c("live_same_document", X.same_document !== false, X.same_document == null ? "unknown" : null);
    if (X.same_document === false) add(prior.has("frames_unrelated") ? "REVIEW_REQUIRED" : "RECAPTURE_REQUIRED", "frames_unrelated", { persist: "frames_unrelated" });
    c("live_field_conflicts", !(X.conflicts?.length), X.conflicts ?? []);
    if (X.conflicts?.length) add(prior.has("frames_field_conflict") ? "REVIEW_REQUIRED" : "RECAPTURE_REQUIRED", "frames_field_conflict", { persist: "frames_field_conflict" });
    c("live_code_frames", (L.code_frames ?? []).length > 0, L.code_frames ?? []);
    if (i.codeMatch.level === "exact" && !(L.code_frames ?? []).some((n) => n === 1 || n === 3)) add("RECAPTURE_REQUIRED", "code_frame_mismatch");
  }
  if (i.structure?.kind === "withdrawal") add("RECAPTURE_REQUIRED", "receipt_type_not_deposit");
  // ── 3) الطرف الثالث: اسم المودع = اسم صاحب الطلب، تطابقاً شكلياً صارماً ──
  const p = i.parsed;
  if (q) {
    if (!i.expectedName) add("REVIEW_REQUIRED", "name_unverifiable");
    else if (!i.donor) add("RECAPTURE_REQUIRED", "donor_missing");
    else { const cmp = compareNames(i.expectedName, i.donor); c("donor_matches_owner", cmp.level === "exact", { level: cmp.level, reason: cmp.reason ?? null });
      if (cmp.level === "exact") { if (hasVision && i.cross.fields.donor === "disagree") add("RECAPTURE_REQUIRED", "readers_disagree", { field: "donor" }); }
      else if (cmp.level === "near" || cmp.level === "unknown") add("RECAPTURE_REQUIRED", cmp.level === "near" ? "donor_unclear" : "donor_unverifiable", { persist: null });
      else rejectOrRecapture("REJECTED_THIRD_PARTY", "third_party_donor", "donor"); }
  }
  /* الدافع والمستفيد شخص واحد: مرفوض (تاجر يدفع لحسابه ليختلق عملية، أو قريب منه). تُقارَن قراءة المودِع باسم صاحب حساب المنصة المخزَّن وباسم المستفيد المطبوع على الوصل؛ «شبه مطابق» يُعدّ نفس الشخص لأن تهجئة الحساب في البريد تختلف غالباً عن تهجئة البطاقة. */
  if (q && i.donor) { const same = (n) => !!n && ["exact", "near"].includes(compareNames(n, i.donor).level), against = [].concat(i.holderName ?? []).some(same) ? "platform_holder" : same(i.structure?.benef_name) ? "receipt_beneficiary" : null;
    c("payer_is_not_payee", !against, { against }); if (against) rejectOrRecapture("REJECTED_MISMATCH", "self_deposit", "donor"); }
  // ── 4) تطابق العملية مع الطلب ──
  if (q) {
    const amt = p.amount_minor; c("amount", amt === i.order.amount_minor, amt == null ? null : amt < i.order.amount_minor ? "less" : amt > i.order.amount_minor ? "greater" : "equal");
    if (amt == null) add("RECAPTURE_REQUIRED", "amount_unreadable"); else if (amt !== i.order.amount_minor) rejectOrRecapture("REJECTED_MISMATCH", amt < i.order.amount_minor ? "amount_less" : "amount_greater", "amount");
    c("beneficiary", p.ccp_number_found && p.ccp_key_ok !== false, { number: p.ccp_number_found, key: p.ccp_key_ok });
    if (!p.ccp_number_found) add("RECAPTURE_REQUIRED", "beneficiary_unclear"); else if (p.ccp_key_ok === false) rejectOrRecapture("REJECTED_MISMATCH", "beneficiary_key_mismatch", "ccp_number");
    const dateKnown = p.date_at != null, before = dateKnown && p.date_at < i.startAt - 600, future = dateKnown && p.date_at > i.now + 3600; c("date", dateKnown && !before && !future, !dateKnown ? "missing" : before ? "before_order" : future ? "future" : null);
    if (!dateKnown) add("RECAPTURE_REQUIRED", "date_missing"); else if (before) rejectOrRecapture("REJECTED_MISMATCH", "receipt_predates_order", "date"); else if (future) rejectOrRecapture("REJECTED_MISMATCH", "date_in_future", "date");
    c("operation_reference", !!p.op_ref, p.op_ref ? "present" : "missing"); if (!p.op_ref) add("RECAPTURE_REQUIRED", "reference_missing");
    c("order_code", i.codeMatch.level === "exact", i.codeMatch.level);
    if (i.codeMatch.level === "fuzzy") add("RECAPTURE_REQUIRED", "code_unclear"); else if (i.codeMatch.level === "wrong") rejectOrRecapture("REJECTED_MISMATCH", "order_code_wrong", "code"); else if (i.codeMatch.level === "none") add("RECAPTURE_REQUIRED", "code_missing");
    if (i.code_region_clean) add("REJECTED_TAMPERING", "code_added_digitally");
  }
  // ── 5) القارئ الثاني ──
  c("visual_crosscheck", hasVision ? i.cross.disagree.length === 0 : null, hasVision ? { agree: i.cross.agree, disagree: i.cross.disagree } : "unavailable");
  if (hasVision && i.cross.disagree.some((f) => ["amount", "donor", "ccp_number", "date", "code"].includes(f))) add(prior.has("readers_disagree") ? "REVIEW_REQUIRED" : "RECAPTURE_REQUIRED", "readers_disagree", { fields: i.cross.disagree });
  if (!hasVision && i.sys.require_visual) add("REVIEW_REQUIRED", "visual_check_unavailable");
  if (i.policy === "review") add("REVIEW_REQUIRED", "merchant_policy_review");

  // ── اختيار القرار ──
  let top = "VERIFIED"; for (const k of cands) if (PRI[k.v] > PRI[top]) top = k.v;
  const chosen = cands.filter((k) => k.v === top), reasons = [...new Set(chosen.map((k) => k.reason))], persist = cands.filter((k) => k.persist).map((k) => k.persist);
  // أي رفض بسبب إلزامي لا يتحوّل إلى VERIFIED أبداً؛ المرجّحات غير المحسومة لا تؤكد الدفع
  return { verdict: top, reasons, checks, persist, signals: sig.map((s) => ({ id: s.id, level: s.level, score: s.score ?? null, box: s.box ?? null, on: s.on ?? null })), restricted: top.startsWith("REJECTED_") || (top === "REVIEW_REQUIRED" && reasons.some((r) => !POLICY_ONLY.has(r))) };
}
const overlaps = (a, b) => Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y);
