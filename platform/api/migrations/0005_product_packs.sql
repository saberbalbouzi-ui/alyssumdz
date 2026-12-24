-- Product Packs — حزم دراسات تجارية مدفوعة تبيعها SABYOR للتاجر (بادئة pk_). إضافية فقط (IF NOT EXISTS).
-- الدراسة (study) بحث موثّق عن منتج واحد، والحزمة (pack) مجموعة دراسات مستقلة يشتريها التاجر معاً بسعر واحد؛ ليست باقة منتجات للبيع ولا شراء مخزون.
-- الإصدارات مجمّدة: pk_study_versions وpk_pack_versions لا تُعدَّل؛ حق الوصول (pk_purchases) يثبّت نسخة الحزمة المشتراة، وكل ترقية تُسجَّل في pk_entitlement_log.
-- الدراسات والحزم ملك المنصة (لا tenant_id)؛ التاجر لا يقرأها إلا عبر مسارات /v1/packs/* بعد الشراء، والإدارة بـ ADMIN_TOKEN فقط (/admin/packs/*).
CREATE TABLE IF NOT EXISTS pk_studies (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft',
  version INTEGER NOT NULL DEFAULT 1, verified_at INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_pk_studies ON pk_studies (status, category);
CREATE TABLE IF NOT EXISTS pk_study_versions (
  study_id INTEGER NOT NULL REFERENCES pk_studies(id) ON DELETE CASCADE, version INTEGER NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT '',
  verified_at INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, actor TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, PRIMARY KEY (study_id, version)
);
CREATE TABLE IF NOT EXISTS pk_packs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft', version INTEGER NOT NULL DEFAULT 0, draft_items TEXT NOT NULL DEFAULT '[]', valid_until INTEGER NOT NULL DEFAULT 0,
  reviewed_at INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_pk_packs ON pk_packs (status);
CREATE TABLE IF NOT EXISTS pk_pack_versions (
  pack_id INTEGER NOT NULL REFERENCES pk_packs(id) ON DELETE CASCADE, version INTEGER NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0, items TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', free_update INTEGER NOT NULL DEFAULT 0,
  actor TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, PRIMARY KEY (pack_id, version)
);
CREATE TABLE IF NOT EXISTS pk_purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id INTEGER NOT NULL, pack_id INTEGER NOT NULL REFERENCES pk_packs(id), version INTEGER NOT NULL, price INTEGER NOT NULL,
  ledger_ref TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (tenant_id, pack_id)
);
CREATE INDEX IF NOT EXISTS ix_pk_purchases ON pk_purchases (tenant_id, status);
CREATE TABLE IF NOT EXISTS pk_entitlement_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_id INTEGER NOT NULL REFERENCES pk_purchases(id) ON DELETE CASCADE, tenant_id INTEGER NOT NULL, pack_id INTEGER NOT NULL,
  event TEXT NOT NULL, from_version INTEGER NOT NULL DEFAULT 0, to_version INTEGER NOT NULL DEFAULT 0, actor TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_pk_entlog ON pk_entitlement_log (purchase_id);
