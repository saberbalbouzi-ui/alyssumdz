/** آلة الحالات المركزية. لا انتقال خارج هذا الجدول، وكل انتقال مشروط بالحالة السابقة ذرّياً (انظر orders.transition). */
export const STATES = ["CREATED", "IDENTITY_CHECKED", "DEAL_MATCHED", "PAYMENT_PENDING", "PROOF_RECEIVED", "VERIFYING", "TRANSFER_CONFIRMED", "SETTLEMENT_VERIFIED", "REJECTED", "EXPIRED", "REVIEW_REQUIRED"];
export const TRANSITIONS = {
  CREATED: ["IDENTITY_CHECKED", "EXPIRED", "REJECTED"],
  IDENTITY_CHECKED: ["DEAL_MATCHED", "EXPIRED", "REJECTED"],
  DEAL_MATCHED: ["PAYMENT_PENDING", "EXPIRED", "REJECTED"],
  PAYMENT_PENDING: ["PROOF_RECEIVED", "EXPIRED", "REJECTED"],
  PROOF_RECEIVED: ["VERIFYING", "REVIEW_REQUIRED", "REJECTED"],
  VERIFYING: ["TRANSFER_CONFIRMED", "REJECTED", "REVIEW_REQUIRED", "PAYMENT_PENDING"],      // PAYMENT_PENDING: فشل مرن (محاولة أخرى ضمن المهلة)
  REVIEW_REQUIRED: ["TRANSFER_CONFIRMED", "REJECTED", "PAYMENT_PENDING"],
  TRANSFER_CONFIRMED: ["SETTLEMENT_VERIFIED"],
  SETTLEMENT_VERIFIED: [], REJECTED: [],
  EXPIRED: ["PROOF_RECEIVED"],                                                              // فقط لإثبات أُرسل قبل المهلة ووصل متأخراً (التوقيع يغطي Date) — انظر engine/email.js
};
/** حالات لا تنتهي مهلتها بانتهاء الجلسة: تلقّينا الإثبات فلا نُلغي عملية قيد التحقق */
export const EXPIRY_EXEMPT = ["PROOF_RECEIVED", "VERIFYING", "REVIEW_REQUIRED", "TRANSFER_CONFIRMED", "SETTLEMENT_VERIFIED", "REJECTED", "EXPIRED"];
export const TERMINAL = ["SETTLEMENT_VERIFIED", "REJECTED", "EXPIRED"];
export const canTransition = (from, to) => (TRANSITIONS[from] ?? []).includes(to);
/** وصف دقيق لما تحقق منه النظام (لا «وصل المال بالتأكيد» في الحالة الأساسية) */
export const STATE_LABEL_AR = {
  CREATED: "تم إنشاء الطلب", IDENTITY_CHECKED: "تم فحص هوية المشتري التقنية", DEAL_MATCHED: "تمت مطابقة الصفقة", PAYMENT_PENDING: "بانتظار إثبات الدفع", PROOF_RECEIVED: "استُلم الإثبات",
  VERIFYING: "قيد التحقق", TRANSFER_CONFIRMED: "تم التحقق من إثبات التحويل وبيانات العملية", SETTLEMENT_VERIFIED: "تأكيد إضافي: طُوبق إشعار دخول الأموال", REJECTED: "مرفوض", EXPIRED: "منتهي", REVIEW_REQUIRED: "يحتاج مراجعة استثنائية",
};
export const PROOF_LEVELS = { transfer_email: "transfer_verified", receipt_ocr: "receipt_read", receipt_forensic: "receipt_forensic", manual_review: "manual" };
export const assuranceOf = (state, level) => (state === "SETTLEMENT_VERIFIED" ? "settlement_verified" : PROOF_LEVELS[level] ?? null);
