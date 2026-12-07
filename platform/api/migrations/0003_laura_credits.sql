
-- أرصدة LAURA (بيع للعميل: 1 رصيد = 0.01 USD): رصيد مستقل لكل متجر لا ينزل تحت الصفر، وسجل استهلاك/منح غير قابل للتكرار (UNIQUE tenant+req_id+kind) يحمل الرموز والتكلفة الفعلية.
CREATE TABLE IF NOT EXISTS lr_credits (
  tenant_id INTEGER PRIMARY KEY REFERENCES pf_tenants(id) ON DELETE CASCADE, balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0), updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS lr_credit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id INTEGER NOT NULL REFERENCES pf_tenants(id) ON DELETE CASCADE, req_id TEXT NOT NULL, kind TEXT NOT NULL, actor TEXT NOT NULL DEFAULT '',
  op_class TEXT NOT NULL DEFAULT '', credits INTEGER NOT NULL DEFAULT 0, credits_due INTEGER NOT NULL DEFAULT 0, balance_after INTEGER NOT NULL DEFAULT 0, model TEXT NOT NULL DEFAULT '', fell_back INTEGER NOT NULL DEFAULT 0,
  in_tokens INTEGER NOT NULL DEFAULT 0, out_tokens INTEGER NOT NULL DEFAULT 0, tool_calls INTEGER NOT NULL DEFAULT 0, cost_usd REAL NULL, status TEXT NOT NULL DEFAULT 'ok', reply TEXT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL,
  UNIQUE (tenant_id, req_id, kind)
);
CREATE INDEX IF NOT EXISTS ix_lr_credit_log ON lr_credit_log (tenant_id, created_at);
