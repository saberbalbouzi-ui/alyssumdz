/* توجيه الأدوات بحسب نيّة المستخدم: يحدّد أي تعريفات أدوات تُرسل للنموذج في هذا الطلب (لا حذف لأي أداة ولا تغيير للصلاحيات: التنفيذ والتحقق من الصلاحية يبقيان على الأدوات المتاحة كلها).
   النيّة بكلمات مفتاحية متعددة اللغات (فصحى/دارجة عربية ولاتينية/فرنسية/إنجليزية). الأسئلة المركّبة = اتحاد المجموعات. بلا تطابق: مجموعة أساسية صغيرة.
   شبكة الأمان: أداة request_tools تتيح للنموذج طلب مجموعات إضافية في الجولة التالية إن أخطأ التوجيه (جولة إضافية فقط عند الخطأ). */
export const GROUPS = {
  sales: ["sales_summary", "sales_compare", "top_products", "orders_stats", "customers_top"],
  products: ["products_list", "top_products", "product_set_stock", "product_set_price", "product_set_offer", "product_set_free_shipping"],
  orders: ["orders_list", "orders_stats", "order_confirm", "order_cancel"],
  customers: ["customers_top", "orders_list"],
  carts: ["carts_summary", "carts_list", "cart_set_status"],
  payments: ["payments_pending", "payment_approve", "payment_reject", "payment_overview", "payment_method_set", "wallet_summary", "wallet_withdrawals", "withdrawal_cancel"],
  shipping: ["shipping_overview", "shipping_fee_set", "shipping_zone_set", "orders_list"],
  ads: ["ads_spend", "ads_accounts", "ads_sync_toggle", "sms_balance"],
  settings: ["store_settings", "settings_overview", "apps_installed", "maintenance_set", "announcement_set"],
  dashboard: ["platform_stats", "sales_summary"],
  other: ["sources_stats", "digital_orders", "marketplace_stats", "agency_orders"],
};
const CORE = ["sales_summary", "orders_stats", "products_list"];
/* تطبيع: حروف صغيرة، إزالة التشكيل، توحيد الألف والياء والتاء المربوطة، أرقام عربية→لاتينية */
export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[ً-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/[ىئ]/g, "ي").replace(/ؤ/g, "و").replace(/ة/g, "ه").replace(/[̀-ͯ]/g, "").replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c));
const W = (...ws) => new RegExp(ws.join("|"), "i");
const KW = {
  sales: W("مبيع", "ايراد", "دخل", "ارباح", "ربح", "تحليل", "اداء", "مقارن", "تراجع", "انخفض", "ارتفع", "ملخص", "احصاء", "احصائ", "اسبوع", "شهر", "ماضي", "فات", "ventes?", "vendu", "chiffre", "revenu", "\\bca\\b", "compar", "semaine", "mois", "perform", "bilan", "benefice", "marge", "sales", "revenue", "trend", "profit", "perf", "bi3", "mabi3", "rb7", "rbah", "yebi3", "ybi3", "tbi3"),
  products: W("منتج", "مخزون", "نفاد", "سعر", "اسعار", "عرض ", "عروض", "تخفيض", "بضاع", "stock", "produit", "prix", "rupture", "offre", "promo", "price", "inventor", "montaj", "mountaj", "stok", "tarif", "reduction", "remise"),
  orders: W("طلب", "طلبيه", "تاكيد", "اكد", "الغ", "commande", "\\border", "confirm", "annul", "cancel", "komand", "commandes"),
  customers: W("زبون", "زبايي", "زبائ", "زباي", "عميل", "عملاء", "client", "customer", "zboun", "zebayen", "zbayen"),
  carts: W("سله", "سلال", "متروك", "panier", "abandon", "\\bcarts?\\b"),
  payments: W("دفع", "دفعه", "اثبات", "محفظ", "سحب", "رصيد", "paiement", "virement", "portefeuille", "wallet", "retrait", "payment", "ccp", "baridi", "chargily", "solde"),
  shipping: W("شحن", "توصيل", "ولايه", "ياليدين", "livraison", "expedi", "shipping", "delivery", "yalidine", "noest", "carrier", "transporteur", "wilaya", "frais"),
  ads: W("اعلان", "حمله", "حملات", "ميتا", "فيسبوك", "تيك", "رساله", "رسائل", "sms", "publicit", "campagne", "\\bads?\\b", "facebook", "tiktok", "message", "meta ads"),
  settings: W("اعداد", "صيانه", "شريط", "تطبيق", "وحده", "وحدات", "ميزه", "param", "reglage", "maintenance", "annonce", "module", "setting", "\\bapps?\\b"),
  dashboard: W("ارسل", "المرسل", "مرسل", "نسب التسليم", "نسبه التسليم", "لوحه التحكم", "رئيسي", "لقطه", "ربح", "ارباح", "accueil", "snapshot", "benefice", "profit", "dashboard", "tableau de bord", "envoy", "taux de livraison", "taux livraison", "expediees?"),
  other: W("مصدر", "مصادر", "shopify", "woocommerce", "رقمي", "وكاله", "سوق", "marketplace", "agency", "digital", "numerique", "source"),
};
/** المجموعات المطابقة لنص (مرتبة بظهورها في KW). */
export function intents(text) { const t = norm(text); return Object.keys(KW).filter((g) => KW[g].test(t)); }
/** يعيد {groups, names(Set), reason}: names = أسماء الأدوات المقترحة (قبل التقاطع مع المتاح). prevText: آخر رسالة سابقة للمستخدم (للمتابعات القصيرة). */
export function route(text, prevText = "") {
  let gs = intents(text), reason = "match";
  if (!gs.length && prevText && norm(text).length <= 40) { gs = intents(prevText); reason = gs.length ? "followup" : "core"; }
  if (!gs.length) { return { groups: [], names: new Set(CORE), reason: "core" }; }
  const names = new Set(); for (const g of gs) for (const n of GROUPS[g]) names.add(n);
  return { groups: gs, names, reason };
}
/* أداة وصفية صغيرة: طلب مجموعات إضافية عند الحاجة */
export const META = { name: "request_tools", description: "Request extra tool groups if the tool you need is not in your list (groups: " + Object.keys(GROUPS).join(", ") + "). Call once, then use the new tools.", parameters: { type: "object", properties: { groups: { type: "array", items: { type: "string", enum: Object.keys(GROUPS) } } }, required: ["groups"] } };
