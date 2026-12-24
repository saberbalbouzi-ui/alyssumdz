-- Product Scout — مساحة عمل التاجر (محفوظاتي + سجل النشاط). إضافية فقط (IF NOT EXISTS): لا تمسّ 0003/0004/0005 ولا بيانات موجودة.
-- sc_saved: منتجات حفظها التاجر للمقارنة (لقطة بيانات مقيَّدة الحقول) · sc_activity: سجل عمليات التاجر الخاصة به. كلاهما مفتاحه tenant_id.
CREATE TABLE IF NOT EXISTS sc_saved (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id INTEGER NOT NULL REFERENCES pf_tenants(id) ON DELETE CASCADE, ref TEXT NOT NULL, title TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}', note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (tenant_id, ref)
);
CREATE INDEX IF NOT EXISTS ix_sc_saved ON sc_saved (tenant_id, updated_at);
CREATE TABLE IF NOT EXISTS sc_activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id INTEGER NOT NULL REFERENCES pf_tenants(id) ON DELETE CASCADE, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sc_activity ON sc_activity (tenant_id, created_at);
