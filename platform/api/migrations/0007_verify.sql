-- SABYOR Verify × SABYOR Apps: محوّل الدفع ومنح الاستحقاقات (وحدة verify، بادئة pv_). إضافية (IF NOT EXISTS).
CREATE TABLE IF NOT EXISTS pv_catalog (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, price INTEGER NOT NULL, grants TEXT NOT NULL DEFAULT '{}', active INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pv_orders (
  id TEXT PRIMARY KEY, tenant_id INTEGER NOT NULL REFERENCES pf_tenants(id) ON DELETE CASCADE, item_id TEXT NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL,
  grants TEXT NOT NULL, state TEXT NOT NULL, verify_id TEXT UNIQUE, pay_url_enc TEXT, verify_state TEXT, proof_level TEXT, note TEXT, attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, confirmed_at INTEGER, granted_at INTEGER, processing_at INTEGER
);
CREATE INDEX IF NOT EXISTS ix_pv_orders_tenant ON pv_orders (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS ix_pv_orders_state ON pv_orders (state, updated_at);
CREATE TABLE IF NOT EXISTS pv_events (event_id TEXT PRIMARY KEY, type TEXT NOT NULL, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS pv_entitlements (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL UNIQUE, tenant_id INTEGER NOT NULL REFERENCES pf_tenants(id) ON DELETE CASCADE, kind TEXT NOT NULL, plan TEXT,
  units_total INTEGER, units_left INTEGER CHECK (units_left IS NULL OR units_left >= 0), expires_at INTEGER, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_pv_ent_tenant ON pv_entitlements (tenant_id, kind);
-- السجل المالي: إلحاق فقط (لا تعديل ولا حذف)، بلا مفتاح أجنبي ليبقى بعد حذف المستأجر
CREATE TABLE IF NOT EXISTS pv_fin_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, tenant_id INTEGER NOT NULL, order_id TEXT NOT NULL, event TEXT NOT NULL, amount INTEGER, detail TEXT
);
CREATE TABLE IF NOT EXISTS pv_links (tenant_id INTEGER PRIMARY KEY REFERENCES pf_tenants(id) ON DELETE CASCADE, sync_hash TEXT NOT NULL, synced_at INTEGER NOT NULL);   -- آخر لقطة اشتراك أُرسلت إلى Verify
CREATE INDEX IF NOT EXISTS ix_pv_fin_order ON pv_fin_log (order_id, id);
CREATE TRIGGER IF NOT EXISTS pv_fin_no_update BEFORE UPDATE ON pv_fin_log BEGIN SELECT RAISE(ABORT, 'pv_fin_log_immutable'); END;
CREATE TRIGGER IF NOT EXISTS pv_fin_no_delete BEFORE DELETE ON pv_fin_log BEGIN SELECT RAISE(ABORT, 'pv_fin_log_immutable'); END;
