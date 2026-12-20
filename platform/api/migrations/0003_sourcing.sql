-- ماسح المنتجات المربحة (sourcing): كاش عام للمنتجات وأسعار السوق + إعدادات وتنبيهات لكل مستأجر. إضافية (IF NOT EXISTS).
-- sc_items وsc_market وsc_runs عامة بلا بيانات مستأجر (منتجات AliExpress المعلنة وأسعار إعلانات عامة)؛ sc_cfg وsc_alerts مفتاحها tenant_id.
CREATE TABLE IF NOT EXISTS sc_items (
  pid TEXT PRIMARY KEY, title TEXT NOT NULL, img TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', cat TEXT NOT NULL DEFAULT '',
  price REAL NOT NULL, orig REAL NOT NULL DEFAULT 0, discount REAL NOT NULL DEFAULT 0, rating REAL NOT NULL DEFAULT 0, volume INTEGER NOT NULL DEFAULT 0,
  w_g INTEGER NOT NULL DEFAULT 0, w_src TEXT NOT NULL DEFAULT 'unknown', hist TEXT NOT NULL DEFAULT '[]', q TEXT NOT NULL DEFAULT '', qkey TEXT NOT NULL DEFAULT '',
  first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sc_items_seen ON sc_items (last_seen);
CREATE INDEX IF NOT EXISTS ix_sc_items_qkey ON sc_items (qkey);
CREATE TABLE IF NOT EXISTS sc_market (
  qkey TEXT PRIMARY KEY, q TEXT NOT NULL, avg3 INTEGER NOT NULL DEFAULT 0, n INTEGER NOT NULL DEFAULT 0, min INTEGER NOT NULL DEFAULT 0,
  samples TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL, checked_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sc_runs (day TEXT PRIMARY KEY, ok INTEGER NOT NULL DEFAULT 0, n INTEGER NOT NULL DEFAULT 0, err TEXT NULL, at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sc_cfg (
  tenant_id INTEGER PRIMARY KEY REFERENCES pf_tenants(id) ON DELETE CASCADE, cfg TEXT NOT NULL DEFAULT '{}', updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sc_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id INTEGER NOT NULL REFERENCES pf_tenants(id) ON DELETE CASCADE, pid TEXT NOT NULL, profit INTEGER NOT NULL,
  created_at INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, UNIQUE (tenant_id, pid)
);
CREATE INDEX IF NOT EXISTS ix_sc_alerts ON sc_alerts (tenant_id, seen, created_at);
