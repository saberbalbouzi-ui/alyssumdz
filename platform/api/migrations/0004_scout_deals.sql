-- Product Scout — عروض Affiliate وعروض الموردين (Scout Deals، بادئة sd_). إضافية فقط (IF NOT EXISTS): لا تمسّ 0003 ولا بيانات موجودة.
-- الفصل تام بين النوعين: sd_aff_* برامج Affiliate الخارجية (SABYOR تربح عمولة الإحالة)، وsd_sup_* موردون باتفاق مباشر.
-- ملاحظة تسمية: وحدة marketplace تستعمل كلمة affiliate لمتجر يعيد بيع منتج مورّد داخل المنصة؛ ذلك غير هذه الجداول.
-- لا تُعرض أي صفوف للتاجر إلا بعد: aff: verified=1 وstatus='active' ؛ sup: agreement='approved'. الحقول الداخلية (program_ref وcommission_* وnote_internal وterms_internal) لا تظهر في أي استجابة للتاجر.
CREATE TABLE IF NOT EXISTS sd_aff_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, pid TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, img TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', cat TEXT NOT NULL DEFAULT '',
  price REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'USD', weight_g INTEGER NOT NULL DEFAULT 0, weight_src TEXT NOT NULL DEFAULT 'unknown', market_price INTEGER NOT NULL DEFAULT 0,
  program TEXT NOT NULL DEFAULT '', program_ref TEXT NOT NULL DEFAULT '', verified INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft',
  commission_pct REAL NOT NULL DEFAULT 0, note_internal TEXT NOT NULL DEFAULT '', source_at INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sd_aff_items ON sd_aff_items (status, verified, cat);
CREATE TABLE IF NOT EXISTS sd_aff_clicks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER NOT NULL REFERENCES sd_aff_items(id) ON DELETE CASCADE, tenant_id INTEGER NOT NULL REFERENCES pf_tenants(id) ON DELETE CASCADE, at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sd_aff_clicks ON sd_aff_clicks (item_id, at);
CREATE TABLE IF NOT EXISTS sd_aff_conversions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER NOT NULL REFERENCES sd_aff_items(id) ON DELETE CASCADE, order_ref TEXT NOT NULL DEFAULT '', amount REAL NOT NULL DEFAULT 0,
  commission_expected REAL NOT NULL DEFAULT 0, commission_approved REAL NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'expected', reason TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sd_aff_conv ON sd_aff_conversions (item_id, state);
CREATE TABLE IF NOT EXISTS sd_suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, about TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', regions TEXT NOT NULL DEFAULT '', contact_public TEXT NOT NULL DEFAULT '',
  agreement TEXT NOT NULL DEFAULT 'none', agreement_ref TEXT NOT NULL DEFAULT '', verified_at INTEGER NOT NULL DEFAULT 0, terms_internal TEXT NOT NULL DEFAULT '', commission_terms_internal TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sd_suppliers ON sd_suppliers (agreement);
CREATE TABLE IF NOT EXISTS sd_sup_offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, supplier_id INTEGER NOT NULL REFERENCES sd_suppliers(id) ON DELETE CASCADE, title TEXT NOT NULL, img TEXT NOT NULL DEFAULT '', cat TEXT NOT NULL DEFAULT '',
  price_special REAL NOT NULL DEFAULT 0, price_regular REAL NOT NULL DEFAULT 0, weight_g INTEGER NOT NULL DEFAULT 0, min_qty INTEGER NOT NULL DEFAULT 1, stock INTEGER NULL, regions TEXT NOT NULL DEFAULT '',
  payment_terms TEXT NOT NULL DEFAULT '', lead_days INTEGER NOT NULL DEFAULT 0, discount_note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sd_sup_offers ON sd_sup_offers (supplier_id, status);
CREATE TABLE IF NOT EXISTS sd_sup_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT, supplier_id INTEGER NOT NULL REFERENCES sd_suppliers(id) ON DELETE CASCADE, offer_id INTEGER NULL, tenant_id INTEGER NOT NULL REFERENCES pf_tenants(id) ON DELETE CASCADE,
  message TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new', created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sd_sup_leads ON sd_sup_leads (supplier_id, status, created_at);
CREATE TABLE IF NOT EXISTS sd_sup_commissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, supplier_id INTEGER NOT NULL REFERENCES sd_suppliers(id) ON DELETE CASCADE, offer_id INTEGER NULL, tenant_id INTEGER NULL, order_ref TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL DEFAULT 0, commission REAL NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'expected', reason TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sd_sup_comm ON sd_sup_commissions (supplier_id, state);
